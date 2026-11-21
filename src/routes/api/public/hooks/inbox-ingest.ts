import { createFileRoute } from "@tanstack/react-router";
import { mailReceivedAt } from "@/lib/inbox-identity";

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

        const { storeIncomingMail } = await import("@/lib/inbox-store.server");
        let inserted = 0;
        let skipped = 0;
        const errors: string[] = [];
        for (const e of emails) {
          if (!e?.from_email) {
            skipped++;
            continue;
          }
          try {
            const created = await storeIncomingMail(supabaseAdmin, {
              message_id: e.message_id ?? null,
              from_email: e.from_email,
              from_name: e.from_name ?? null,
              to_email: e.to_email ?? null,
              subject: e.subject ?? null,
              body_text: e.body_text ?? null,
              body_html: e.body_html ?? null,
              received_at: mailReceivedAt(e.received_at),
            });
            if (created) inserted++; else skipped++;
          } catch (error) {
            errors.push(error instanceof Error ? error.message : "Import impossible");
          }
        }

        if (errors.length > 0) {
          return Response.json({ inserted, skipped, received: emails.length, errors }, { status: inserted > 0 ? 207 : 500 });
        }

        return Response.json({ inserted, skipped, received: emails.length });
      },
    },
  },
});