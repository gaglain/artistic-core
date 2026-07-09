import { createFileRoute } from "@tanstack/react-router";

type IngestEmail = {
  message_id?: string | null;
  from_email: string;
  from_name?: string | null;
  to_email?: string | null;
  subject?: string | null;
  body_text?: string | null;
  body_html?: string | null;
  received_at?: string | null;
};

export const Route = createFileRoute("/api/public/hooks/inbox-ingest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = request.headers.get("x-ingest-secret");
        const expected = process.env.INBOX_INGEST_SECRET;
        if (!expected || !secret || secret !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }

        let payload: { emails?: IngestEmail[] };
        try {
          payload = (await request.json()) as { emails?: IngestEmail[] };
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }
        const emails = Array.isArray(payload.emails) ? payload.emails : [];
        if (emails.length === 0) return Response.json({ inserted: 0 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        let inserted = 0;
        for (const e of emails) {
          if (!e?.from_email) continue;
          // Dedupe (subject + from + 30j)
          const { data: existing } = await supabaseAdmin
            .from("inbound_emails")
            .select("id")
            .eq("subject", e.subject ?? "")
            .eq("from_email", e.from_email)
            .gte("received_at", new Date(Date.now() - 30 * 86400000).toISOString())
            .limit(1);
          if (existing && existing.length > 0) continue;

          const { error } = await supabaseAdmin.from("inbound_emails").insert({
            from_email: e.from_email,
            from_name: e.from_name ?? null,
            to_email: e.to_email ?? null,
            subject: e.subject ?? null,
            body_text: e.body_text ?? null,
            body_html: e.body_html ?? null,
            received_at: e.received_at ?? new Date().toISOString(),
          });
          if (!error) inserted++;
        }

        return Response.json({ inserted, received: emails.length });
      },
    },
  },
});