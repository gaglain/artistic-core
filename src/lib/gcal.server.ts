import type { SupabaseClient } from "@supabase/supabase-js";

const GATEWAY = "https://connector-gateway.lovable.dev/google_calendar/calendar/v3";

function headers() {
  const lov = process.env.LOVABLE_API_KEY;
  const gcal = process.env.GOOGLE_CALENDAR_API_KEY;
  if (!lov || !gcal) throw new Error("Google Calendar non configuré (clés manquantes).");
  return {
    Authorization: `Bearer ${lov}`,
    "X-Connection-Api-Key": gcal,
    "Content-Type": "application/json",
  };
}

type MeetingRow = {
  id: string;
  title: string;
  scheduled_at: string | null;
  end_at: string | null;
  meeting_url: string | null;
  summary: string | null;
  location: string | null;
  attendees: string[] | null;
  google_event_id: string | null;
  google_calendar_id: string | null;
};

function toEvent(m: MeetingRow) {
  const start = m.scheduled_at ? new Date(m.scheduled_at) : new Date();
  const end = m.end_at ? new Date(m.end_at) : new Date(start.getTime() + 60 * 60 * 1000);
  const desc = [m.summary, m.meeting_url ? `\nLien : ${m.meeting_url}` : ""].filter(Boolean).join("");
  return {
    summary: m.title,
    description: desc || undefined,
    location: m.location || undefined,
    start: { dateTime: start.toISOString() },
    end: { dateTime: end.toISOString() },
    attendees: (m.attendees ?? []).filter((e) => e && e.includes("@")).map((email) => ({ email })),
  };
}

export async function pushMeetingToGoogle(supabase: SupabaseClient, meetingId: string) {
  const { data: m, error } = await supabase
    .from("meetings")
    .select("id,title,scheduled_at,end_at,meeting_url,summary,location,attendees,google_event_id,google_calendar_id")
    .eq("id", meetingId)
    .single();
  if (error || !m) throw new Error(error?.message ?? "Réunion introuvable");
  if (!m.scheduled_at) throw new Error("Date de la réunion requise pour synchroniser.");

  const calId = encodeURIComponent(m.google_calendar_id ?? "primary");
  const body = toEvent(m as MeetingRow);
  let res: Response;
  if (m.google_event_id) {
    res = await fetch(`${GATEWAY}/calendars/${calId}/events/${m.google_event_id}`, {
      method: "PATCH", headers: headers(), body: JSON.stringify(body),
    });
  } else {
    res = await fetch(`${GATEWAY}/calendars/${calId}/events`, {
      method: "POST", headers: headers(), body: JSON.stringify(body),
    });
  }
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Google Calendar ${res.status}: ${t}`);
  }
  const ev = await res.json() as { id: string; htmlLink?: string };
  await supabase.from("meetings").update({
    google_event_id: ev.id,
    google_calendar_id: m.google_calendar_id ?? "primary",
    last_synced_at: new Date().toISOString(),
  }).eq("id", meetingId);
  return { id: ev.id, htmlLink: ev.htmlLink };
}

export async function deleteMeetingFromGoogle(eventId: string, calendarId = "primary") {
  const calId = encodeURIComponent(calendarId);
  const res = await fetch(`${GATEWAY}/calendars/${calId}/events/${eventId}`, {
    method: "DELETE", headers: headers(),
  });
  if (!res.ok && res.status !== 404 && res.status !== 410) {
    throw new Error(`Google Calendar ${res.status}: ${await res.text()}`);
  }
}

export async function pullGoogleEvents(supabase: SupabaseClient) {
  const { data: state } = await supabase.from("google_calendar_sync").select("*").eq("id", true).single();
  const calendarId = state?.calendar_id ?? "primary";
  const calId = encodeURIComponent(calendarId);

  let pageToken: string | undefined;
  let syncToken: string | undefined = state?.sync_token ?? undefined;
  let newSyncToken: string | undefined;
  let imported = 0, updated = 0, removed = 0;

  do {
    const params = new URLSearchParams();
    params.set("singleEvents", "true");
    params.set("maxResults", "250");
    if (pageToken) params.set("pageToken", pageToken);
    if (syncToken) {
      params.set("syncToken", syncToken);
    } else {
      // initial sync: fetch from 30 days ago onward
      params.set("timeMin", new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString());
      params.set("showDeleted", "false");
    }

    const res = await fetch(`${GATEWAY}/calendars/${calId}/events?${params.toString()}`, { headers: headers() });
    if (res.status === 410) {
      // sync token invalid → reset for full resync
      await supabase.from("google_calendar_sync").update({ sync_token: null, updated_at: new Date().toISOString() }).eq("id", true);
      syncToken = undefined;
      pageToken = undefined;
      continue;
    }
    if (!res.ok) throw new Error(`Google Calendar ${res.status}: ${await res.text()}`);
    const json = await res.json() as {
      items?: Array<{
        id: string;
        status?: string;
        summary?: string;
        description?: string;
        location?: string;
        hangoutLink?: string;
        htmlLink?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
        attendees?: Array<{ email: string }>;
      }>;
      nextPageToken?: string;
      nextSyncToken?: string;
    };

    for (const ev of json.items ?? []) {
      if (ev.status === "cancelled") {
        const { data: existing } = await supabase.from("meetings").select("id").eq("google_event_id", ev.id).maybeSingle();
        if (existing) {
          await supabase.from("meetings").delete().eq("id", existing.id);
          removed++;
        }
        continue;
      }
      const start = ev.start?.dateTime ?? ev.start?.date ?? null;
      const end = ev.end?.dateTime ?? ev.end?.date ?? null;
      const attendees = (ev.attendees ?? []).map((a) => a.email).filter(Boolean);
      const { data: existing } = await supabase.from("meetings").select("id").eq("google_event_id", ev.id).maybeSingle();
      const payload = {
        title: ev.summary ?? "(sans titre)",
        scheduled_at: start,
        end_at: end,
        location: ev.location ?? null,
        meeting_url: ev.hangoutLink ?? ev.htmlLink ?? null,
        summary: ev.description ?? null,
        attendees: attendees.length ? attendees : null,
        google_event_id: ev.id,
        google_calendar_id: calendarId,
        last_synced_at: new Date().toISOString(),
      };
      if (existing) {
        await supabase.from("meetings").update(payload).eq("id", existing.id);
        updated++;
      } else {
        await supabase.from("meetings").insert(payload);
        imported++;
      }
    }

    pageToken = json.nextPageToken;
    if (json.nextSyncToken) newSyncToken = json.nextSyncToken;
  } while (pageToken);

  await supabase.from("google_calendar_sync").update({
    sync_token: newSyncToken ?? null,
    last_full_sync_at: syncToken ? state?.last_full_sync_at : new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", true);

  return { imported, updated, removed };
}