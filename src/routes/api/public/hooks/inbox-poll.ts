import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { mailReceivedAt, recentMailSince } from "@/lib/inbox-identity";

type Parsed = {
  message_id: string | null;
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
        const token = request.headers.get("authorization")?.replace(/^Bearer /i, "");
        if (!token) return new Response("Unauthorized", { status: 401 });
        const url = process.env['SUPABASE_URL'];
        const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
        if (!url || !key) return Response.json({ errors: ["Connexion non configurée"] }, { status: 500 });
        const caller = createClient<Database>(url, key, {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: `Bearer ${token}` } },
        });
        const { data: auth, error: authError } = await caller.auth.getUser(token);
        if (authError || !auth.user) return new Response("Unauthorized", { status: 401 });
        const { data: roles } = await caller.from("user_roles").select("role")
          .eq("user_id", auth.user.id).in("role", ["admin", "collaborator", "accountant"]).limit(1);
        if (!roles?.length) return new Response("Forbidden", { status: 403 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const host = process.env['INFOMANIAK_IMAP_HOST'];
        const port = Number(process.env['INFOMANIAK_IMAP_PORT'] ?? 993);
        const user = process.env['INFOMANIAK_SMTP_USER'];
        const pass = process.env['INFOMANIAK_SMTP_PASSWORD'];
        if (!host || !user || !pass) {
          return Response.json({ errors: ["IMAP non configuré"] }, { status: 500 });
        }
        const { storeIncomingMail } = await import("@/lib/inbox-store.server");
        let fetched = 0, inserted = 0, skipped = 0;
        const errors: string[] = [];

        async function store(uid: number, p: Parsed): Promise<void> {
          if (!p.from_email) { skipped++; return; }
          try {
            if (await storeIncomingMail(supabaseAdmin, { ...p, from_email: p.from_email })) inserted++;
            else skipped++;
          } catch (error) {
            errors.push(`Import uid ${uid}: ${error instanceof Error ? error.message : "erreur"}`);
          }
        }

        try {
          if (isWorkersRuntime()) {
            const { fetchUnseenWorker } = await import("@/lib/imap-worker.server");
            const PostalMime = (await import("postal-mime")).default;
            const session = await fetchUnseenWorker({ host, port, user, pass });
            try {
              for (const m of session.mails) {
                fetched++;
                try {
                  const e = await PostalMime.parse(m.source);
                  await store(m.uid, {
                    message_id: e.messageId ?? null,
                    from_email: e.from?.address ?? null,
                    from_name: e.from?.name || null,
                    to_email: e.to?.[0]?.address ?? null,
                    subject: e.subject ?? null,
                    body_text: e.text ?? null,
                    body_html: e.html || null,
                    received_at: mailReceivedAt(e.date),
                  });
                } catch (err) {
                  errors.push(`Lecture uid ${m.uid}: ${err instanceof Error ? err.message : "erreur"}`);
                }
              }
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
                const uids = await client.search({ since: recentMailSince() }, { uid: true });
                if (uids && uids.length) for await (const msg of client.fetch(uids.slice(-100).join(","), { uid: true, source: true }, { uid: true })) {
                  fetched++;
                  try {
                    const parsed = await simpleParser(msg.source as Buffer);
                    const from = parsed.from?.value?.[0];
                    await store(msg.uid, {
                      message_id: parsed.messageId ?? null,
                      from_email: from?.address ?? null,
                      from_name: from?.name || null,
                      to_email: Array.isArray(parsed.to) ? parsed.to[0]?.value?.[0]?.address ?? null : parsed.to?.value?.[0]?.address ?? null,
                      subject: parsed.subject ?? null,
                      body_text: parsed.text ?? null,
                      body_html: parsed.html || null,
                      received_at: mailReceivedAt(parsed.date),
                    });
                  } catch (err) {
                    errors.push(`Lecture uid ${msg.uid}: ${err instanceof Error ? err.message : "erreur"}`);
                  }
                }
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
