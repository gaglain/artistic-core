import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const pushMeetingFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { meetingId: string }) => d)
  .handler(async ({ data, context }) => {
    const { pushMeetingToGoogle } = await import("./gcal.server");
    return await pushMeetingToGoogle(context.supabase, data.meetingId);
  });

export const deleteMeetingGoogleFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { eventId: string; calendarId?: string }) => d)
  .handler(async ({ data }) => {
    const { deleteMeetingFromGoogle } = await import("./gcal.server");
    await deleteMeetingFromGoogle(data.eventId, data.calendarId);
    return { ok: true };
  });

export const pullGoogleFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { pullGoogleEvents } = await import("./gcal.server");
    return await pullGoogleEvents(context.supabase);
  });