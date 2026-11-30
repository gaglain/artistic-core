export type ThreadMail = {
  id: string; subject: string | null; from_email: string; to_email: string | null;
  direction: string; message_id: string | null; in_reply_to: string | null;
  reference_ids: string[]; received_at: string; is_read: boolean; is_archived: boolean;
  project_id: string | null; client_id?: string | null;
};
export function normalizedSubject(subject: string | null): string {
  return (subject ?? '').replace(/^(?:(?:re|fw|fwd|tr|rép)\s*:\s*)+/i, '').trim().replace(/\s+/g, ' ').toLowerCase();
}
export function correspondent(mail: Pick<ThreadMail, 'direction' | 'from_email' | 'to_email'>): string {
  return (mail.direction === 'outbound' ? mail.to_email ?? '' : mail.from_email).trim().toLowerCase();
}
export function groupMailThreads<T extends ThreadMail>(mails: T[]): T[][] {
  const parent = mails.map((_, i) => i);
  const root = (i: number): number => { const p = parent[i]; return p === undefined || p === i ? i : root(p); };
  const join = (a: number, b: number) => { parent[root(a)] = root(b); };
  const identities = new Map<string, number>();
  const subjects = new Map<string, number>();
  const clientsByAddress = new Map<string, string>();
  for(const mail of mails) if(mail.client_id) clientsByAddress.set(correspondent(mail),mail.client_id);
  mails.forEach((mail, i) => {
    const clientId = mail.client_id ?? clientsByAddress.get(correspondent(mail));
    const peer = clientId ? `client:${clientId}` : correspondent(mail);
    // Empty subjects never combine unrelated messages; references still connect replies.
    const subject = normalizedSubject(mail.subject);
    if (subject && subject !== '(sans sujet)') {
      const key = `${peer}\n${subject}`;
      const previous = subjects.get(key);
      if (previous !== undefined) join(i, previous);
      subjects.set(key, i);
    }
    for (const id of [mail.message_id, mail.in_reply_to, ...mail.reference_ids]) {
      if (!id) continue;
      const key = `${peer}\n${id.trim()}`;
      const previous = identities.get(key);
      if (previous !== undefined) join(i, previous);
      identities.set(key, i);
    }
  });
  const groups = new Map<number, T[]>();
  mails.forEach((mail, i) => { const key = root(i); const group = groups.get(key) ?? []; group.push(mail); groups.set(key, group); });
  return [...groups.values()].map(group => group.sort((a, b) => a.received_at.localeCompare(b.received_at)))
    .sort((a, b) => (b.at(-1)?.received_at ?? '').localeCompare(a.at(-1)?.received_at ?? ''));
}
export type StoredMailAttachment = { filename: string; contentType: string; size: number; storagePath: string; contentId?: string };
export function mailAttachments(value: unknown): StoredMailAttachment[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is StoredMailAttachment => item !== null && typeof item === 'object'
    && typeof item.filename === 'string' && typeof item.storagePath === 'string' && typeof item.contentType === 'string' && typeof item.size === 'number');
}
export function unstuffSmtpMime(value: string): string {
  return value.replace(/\r\n\.\r\n$/, '').replace(/(^|\r\n)\.\./g, '$1.');
}
