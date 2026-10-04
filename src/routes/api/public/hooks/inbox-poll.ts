import { createFileRoute } from "@tanstack/react-router";

type Parsed = {
  from_email: string | null;
  from_name: string | null;
  to_email: string | null;
  subject: string | null;
  body_text: string | null;
  body_html: string | null;
  received_at: string;
};

function isWorkersRuntime(): boolean {
  return typeof navigator !== "undefined" && String((navigator as any).userAgent ?? "").includes("Cloudflare-Workers");
}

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
          return Response.json({ errors: ["IMAP non configuré"] }, { status: 500 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        let fetched = 0, inserted = 0, skipped = 0;
        const errors: string[] = [];

        // Returns true when the message can be marked as seen.
        async function store(uid: number, p: Parsed): Promise<boolean> {
          if (!p.from_email) { skipped++; return false; }
          const { data: existing, error: lookupError } = await supabaseAdmin
            .from("inbound_emails").select("id")
            .eq("subject", p.subject ?? "").eq("from_email", p.from_email)
            .gte("received_at", new Date(Date.now() - 30 * 86400000).toISOString())
            .limit(1);
          if (lookupError) { errors.push(`Recherche doublon uid ${uid}: ${lookupError.message}`); return false; }
          if (existing && existing.length > 0) { skipped++; return true; }
          const { error } = await supabaseAdmin.from("inbound_emails").insert({ ...p, from_email: p.from_email });
          if (error) { errors.push(`Insertion uid ${uid}: ${error.message}`); return false; }
          inserted++;
          return true;
        }

        try {
          if (isWorkersRuntime()) {
            const { fetchUnseenWorker } = await import("@/lib/imap-worker.server");
            const PostalMime = (await import("postal-mime")).default;
            const session = await fetchUnseenWorker({ host, port, user, pass });
            const seen: number[] = [];
            try {
              for (const m of session.mails) {
                fetched++;
                try {
                  const e = await PostalMime.parse(m.source);
                  const ok = await store(m.uid, {
                    from_email: e.from?.address ?? null,
                    from_name: e.from?.name || null,
                    to_email: e.to?.[0]?.address ?? null,
                    subject: e.subject ?? null,
                    body_text: e.text ?? null,
                    body_html: e.html || null,
                    received_at: e.date ? new Date(e.date).toISOString() : new Date().toISOString(),
                  });
                  if (ok) seen.push(m.uid);
                } catch (err) {
                  errors.push(`Lecture uid ${m.uid}: ${err instanceof Error ? err.message : "erreur"}`);
                }
              }
              await session.markSeen(seen);
            } finally {
              await session.close();
            }
          } else {
            const { ImapFlow } = await import("imapflow");
            const { simpleParser } = await import("mailparser");
            const client = new ImapFlow({ host, port, secure: port === 993, auth: { user, pass }, logger: false });
            try {
              await client.connect();
              const lock = await client.getMailboxLock("INBOX");
              try {
                const seen: number[] = [];
                for await (const msg of client.fetch({ seen: false }, { uid: true, source: true })) {
                  fetched++;
                  try {
                    const parsed = await simpleParser(msg.source as Buffer);
                    const from = parsed.from?.value?.[0];
                    const ok = await store(msg.uid, {
                      from_email: from?.address ?? null,
                      from_name: from?.name || null,
                      to_email: Array.isArray(parsed.to) ? parsed.to[0]?.value?.[0]?.address ?? null : parsed.to?.value?.[0]?.address ?? null,
                      subject: parsed.subject ?? null,
                      body_text: parsed.text ?? null,
                      body_html: parsed.html || null,
                      received_at: (parsed.date ?? new Date()).toISOString(),
                    });
                    if (ok) seen.push(msg.uid);
                  } catch (err) {
                    errors.push(`Lecture uid ${msg.uid}: ${err instanceof Error ? err.message : "erreur"}`);
                  }
                }
                if (seen.length) await client.messageFlagsAdd(seen, ["\\Seen"], { uid: true });
              } finally {
                lock.release();
              }
            } finally {
              await client.logout().catch(() => {});
            }
          }
        } catch (err) {
          console.error("inbox-poll failed", err);
          return Response.json(
            { fetched, inserted, skipped, errors: [`Connexion à la boîte impossible : ${err instanceof Error ? err.message : "erreur"}`] },
            { status: 500 },
          );
        }

        if (errors.length > 0) {
          return Response.json({ fetched, inserted, skipped, errors }, { status: inserted > 0 ? 207 : 500 });
        }
        return Response.json({ fetched, inserted, skipped });
      },
    },
  },
});
