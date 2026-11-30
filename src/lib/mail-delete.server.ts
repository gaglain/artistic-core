import { deletionMessageId, uniqueMessageUid } from './mail-delete-rules';

export async function moveMailToTrash(messageId: string, mailboxFolder = "INBOX") {
  const id = deletionMessageId(messageId);
  const host = process.env['INFOMANIAK_IMAP_HOST'];
  const port = Number(process.env['INFOMANIAK_IMAP_PORT'] ?? 993);
  const user = process.env['INFOMANIAK_SMTP_USER'];
  const pass = process.env['INFOMANIAK_SMTP_PASSWORD'];
  if (!host || !user || !pass) throw new Error('Boîte principale non configurée.');
  const workers = typeof navigator !== 'undefined' && navigator.userAgent.includes('Cloudflare-Workers');
  if (workers) {
    const { connectImapWorker } = await import('./imap-worker.server');
    const session = await connectImapWorker({ host, port, user, pass });
    try {
      const capabilities = await session.cmd('CAPABILITY');
      if (!capabilities.some((r) => /\bMOVE\b/i.test(r.line))) throw new Error('La boîte ne prend pas en charge le déplacement sécurisé.');
      const folders = await session.cmd('LIST "" "*"');
      const trashRow = folders.find((r) => /\\Trash\b/i.test(r.line));
      const match = trashRow?.line.match(/\)\s+(?:NIL|"(?:[^"\\]|\\.)*")\s+(?:"((?:[^"\\]|\\.)*)"|(\S+))$/);
      const trash = match?.[1]?.replace(/\\([\\"])/g, '$1') || match?.[2];
      if (!trash) throw new Error('Corbeille introuvable dans la boîte principale.');
      const searchUid = async () => {
        const result = await session.cmd(`UID SEARCH HEADER Message-ID ${session.quote(id)}`);
        return uniqueMessageUid(result.flatMap((r) => r.line.startsWith('* SEARCH') ? r.line.slice(8).trim().split(/\s+/).filter(Boolean).map(Number) : []));
      };
      await session.cmd(`SELECT ${session.quote(mailboxFolder || "INBOX")}`);
      const uid = await searchUid();
      if (uid !== null) {
        // MOVE affects only this message; never issue a mailbox-wide EXPUNGE.
        await session.cmd(`UID MOVE ${uid} ${session.quote(trash)}`);
      } else {
        await session.cmd(`SELECT ${session.quote(trash)}`);
        if (await searchUid() === null) throw new Error('Email introuvable dans la réception et la corbeille. Aucune suppression locale effectuée.');
      }
    } finally { await session.close(); }
  } else {
    const { ImapFlow } = await import('imapflow');
    const client = new ImapFlow({ host, port, secure: port === 993, auth: { user, pass }, logger: false });
    try {
      await client.connect();
      // Avoid fallback COPY/EXPUNGE implementations on servers without MOVE.
      if (!client.capabilities.has('MOVE')) throw new Error('La boîte ne prend pas en charge le déplacement sécurisé.');
      const folders = await client.list();
      const trash = folders.find((f) => f.specialUse === '\\Trash')?.path;
      if (!trash) throw new Error('Corbeille introuvable dans la boîte principale.');
      await client.mailboxOpen(mailboxFolder || 'INBOX');
      const uid = uniqueMessageUid((await client.search({ header: { 'Message-ID': id } }, { uid: true })) || []);
      if (uid !== null) {
        const moved = await client.messageMove(String(uid), trash, { uid: true });
        if (!moved) throw new Error('Le déplacement du message a échoué.');
      } else {
        await client.mailboxOpen(trash);
        const previous = uniqueMessageUid((await client.search({ header: { 'Message-ID': id } }, { uid: true })) || []);
        if (previous === null) throw new Error('Email introuvable dans la réception et la corbeille. Aucune suppression locale effectuée.');
      }
    } finally { await client.logout().catch(() => {}); }
  }
}
