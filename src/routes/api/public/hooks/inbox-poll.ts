import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/hooks/inbox-poll")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization")?.replace("Bearer ", "");
        const apikey = request.headers.get("apikey") ?? auth;
        if (!apikey || apikey !== process.env.SUPABASE_PUBLISHABLE_KEY) {
          return new Response("Unauthorized", { status: 401 });
        }

        const host = process.env.INFOMANIAK_IMAP_HOST;
        const port = Number(process.env.INFOMANIAK_IMAP_PORT ?? 993);
        const user = process.env.INFOMANIAK_SMTP_USER;
        const pass = process.env.INFOMANIAK_SMTP_PASSWORD;
        if (!host || !user || !pass) {
          return new Response("IMAP non configuré", { status: 500 });
        }

        const { ImapFlow } = await import("imapflow");
        const { simpleParser } = await import("mailparser");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const client = new ImapFlow({
          host,
          port,
          secure: port === 993,
          auth: { user, pass },
          logger: false,
        });

        let fetched = 0;
        let inserted = 0;
        let skipped = 0;
        const errors: string[] = [];
        try {
          await client.connect();
          const lock = await client.getMailboxLock("INBOX");
          try {
            // Fetch UNSEEN messages and mark seen only after a successful insert or dedupe.
            const processedUids: number[] = [];
            for await (const msg of client.fetch({ seen: false }, { uid: true, source: true, envelope: true })) {
              fetched++;
              try {
                const parsed = await simpleParser(msg.source as Buffer);
                const fromAddr = parsed.from?.value?.[0];
                if (!fromAddr?.address) {
                  skipped++;
                  continue;
                }

                const { data: existing, error: lookupError } = await supabaseAdmin
                  .from("inbound_emails")
                  .select("id")
                  .eq("subject", parsed.subject ?? "")
                  .eq("from_email", fromAddr.address)
                  .gte("received_at", new Date(Date.now() - 30 * 86400000).toISOString())
                  .limit(1);
                if (lookupError) {
                  errors.push(`Recherche doublon uid ${msg.uid}: ${lookupError.message}`);
                  continue;
                }
                if (existing && existing.length > 0) {
                  skipped++;
                  processedUids.push(msg.uid);
                  continue;
                }

                const { error: insertError } = await supabaseAdmin.from("inbound_emails").insert({
                  from_email: fromAddr.address,
                  from_name: fromAddr.name || null,
                  to_email: Array.isArray(parsed.to)
                    ? parsed.to[0]?.value?.[0]?.address ?? null
                    : parsed.to?.value?.[0]?.address ?? null,
                  subject: parsed.subject ?? null,
                  body_text: parsed.text ?? null,
                  body_html: parsed.html || null,
                  received_at: (parsed.date ?? new Date()).toISOString(),
                });
                if (insertError) {
                  errors.push(`Insertion uid ${msg.uid}: ${insertError.message}`);
                  continue;
                }
                inserted++;
                processedUids.push(msg.uid);
              } catch (e) {
                console.error("Parse failed for uid", msg.uid, e);
                errors.push(`Lecture uid ${msg.uid}: ${e instanceof Error ? e.message : "erreur inconnue"}`);
              }
            }
            if (processedUids.length > 0) {
              await client.messageFlagsAdd(processedUids, ["\\Seen"], { uid: true });
            }
          } finally {
            lock.release();
          }
        } finally {
          await client.logout().catch(() => {});
        }

        if (errors.length > 0) {
          return Response.json({ fetched, inserted, skipped, errors }, { status: inserted > 0 ? 207 : 500 });
        }

        return Response.json({ fetched, inserted, skipped });
      },
    },
  },
});
