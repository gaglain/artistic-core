import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { mailReceivedAt, recentMailSince } from "@/lib/inbox-identity";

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

        const {workerRuntime, specialFolder, retryPendingSentCopies} = await import('@/lib/mail-sent.server');
        const PostalMime = (await import('postal-mime')).default;
        async function store(uid: number, source: Uint8Array, folder: string, outbound: boolean) {
          fetched++;
          try {
            const e = await PostalMime.parse(source);
            if (!e.from?.address) { skipped++; return; }
            const created = await storeIncomingMail(supabaseAdmin, {
              message_id:e.messageId ?? null,from_email:e.from.address,from_name:e.from.name || null,
              to_email:e.to?.[0]?.address ?? null,subject:e.subject ?? null,body_text:e.text ?? null,
              body_html:e.html || null,received_at:mailReceivedAt(e.date),direction:outbound?'outbound':'inbound',
              mailbox_folder:folder,in_reply_to:e.inReplyTo ?? null,reference_ids:e.references?.match(/<[^>]+>/g) ?? [],
              files:e.attachments.map(a=>({filename:a.filename || 'fichier',contentType:a.mimeType,
                content:new Uint8Array(a.content as ArrayBuffer), ...(a.contentId ? {contentId:a.contentId} : {})})),
            });
            if(created) inserted++; else skipped++;
          } catch(error) { errors.push(`Import uid ${uid} : ${error instanceof Error?error.message:'erreur'}`); }
        }
        try {
          try { await retryPendingSentCopies(supabaseAdmin); }
          catch { errors.push('Une copie envoyée reste à synchroniser avec Infomaniak ; aucun email n’a été renvoyé.'); }
          if(workerRuntime()) {
            const {connectImapWorker,fetchUnseenWorker}=await import('@/lib/imap-worker.server');
            const discovery=await connectImapWorker({host,port,user,pass});
            let sent: string | null;
            try { sent=specialFolder(await discovery.cmd('LIST "" "*"'), '\\Sent'); }
            finally { await discovery.close(); }
            if(!sent) errors.push('Dossier Envoyés Infomaniak introuvable.');
            for(const folder of ['INBOX',...(sent?[sent]:[])]) {
              const session=await fetchUnseenWorker({host,port,user,pass,folder});
              try { for(const mail of session.mails) await store(mail.uid,mail.source,folder,folder!=='INBOX'); }
              finally {await session.close();}
            }
          } else {
            const {ImapFlow}=await import('imapflow');
            const client=new ImapFlow({host,port,secure:port===993,auth:{user,pass},logger:false});
            try {
              await client.connect();
              const sent=(await client.list()).find(f=>f.specialUse==='\\Sent')?.path;
              if(!sent) errors.push('Dossier Envoyés Infomaniak introuvable.');
              for(const folder of ['INBOX',...(sent?[sent]:[])]) {
                const lock=await client.getMailboxLock(folder);
                try {
                  const uids=await client.search({since:recentMailSince()},{uid:true});
                  if(uids && uids.length) for await(const mail of client.fetch(uids.slice(-100).join(','),{uid:true,source:true},{uid:true})) {
                    if(mail.source) await store(mail.uid,new Uint8Array(mail.source),folder,folder!=='INBOX');
                  }
                } finally {lock.release();}
              }
            } finally {await client.logout().catch(()=>{});}
          }
        } catch(error) {
          return Response.json({fetched,inserted,skipped,errors:[...errors,`Connexion à la boîte impossible : ${error instanceof Error?error.message:'erreur'}`]}, {status:500});
        }

        if (errors.length > 0) {
          return Response.json({ fetched, inserted, skipped, errors }, { status: inserted > 0 ? 207 : 500 });
        }
        return Response.json({ fetched, inserted, skipped });
      },
    },
  },
});
