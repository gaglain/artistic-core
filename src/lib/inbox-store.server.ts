import { normalizeMessageId } from './inbox-identity';
import type { SupabaseClient } from '@supabase/supabase-js';
import { saveMailAttachments, type BinaryMailAttachment } from './mail-attachments.server';
import type { Database } from '@/integrations/supabase/types';
export type IncomingMail = {
  message_id?: string | null;
  from_email: string;
  from_name: string | null;
  to_email: string | null;
  subject: string | null;
  body_text: string | null;
  body_html: string | null;
  received_at: string;
  direction?: string;
  in_reply_to?: string | null;
  reference_ids?: string[];
  mailbox_folder?: string;
  files?: BinaryMailAttachment[];
};
export async function storeIncomingMail(client: SupabaseClient<Database>, mail: IncomingMail) {
  const messageId = normalizeMessageId(mail.message_id);
  const sender = mail.from_email.trim().toLowerCase();
  if (messageId) {
    const { data, error } = await client.from('inbound_emails').select('id, deleted_at, attachments, direction').eq('message_id', messageId).limit(1);
    if (error) throw new Error(error.message);
    const existing = data?.[0];
    if (existing) {
      if (!existing.deleted_at && mail.files?.length && Array.isArray(existing.attachments) && existing.attachments.length === 0) {
        const attachments = await saveMailAttachments(client, existing.id, mail.files);
        const {error:saveError} = await client.from('inbound_emails').update({attachments}).eq('id',existing.id);
        if(saveError) throw saveError;
      }
      return false;
    }
  }
  // Old imports have no Message-ID: match the exact date, never a whole subject thread.
  let legacy = client.from('inbound_emails').select('id').eq('from_email', sender).eq('received_at', mail.received_at).is('message_id', null);
  legacy = mail.subject === null ? legacy.is('subject', null) : legacy.eq('subject', mail.subject);
  const { data: old, error: oldError } = await legacy.limit(1);
  if (oldError) throw new Error(oldError.message);
  const existing = old?.[0];
  if (existing) {
    if (messageId) {
      const { error } = await client.from('inbound_emails').update({ message_id: messageId, ...(mail.files?.length ? {attachments:await saveMailAttachments(client,existing.id,mail.files)} : {}) }).eq('id', existing.id);
      if (error && error.code !== '23505') throw new Error(error.message);
    }
    return false;
  }
  const id = crypto.randomUUID();
  const {files, ...fields} = mail;
  const attachments = files?.length ? await saveMailAttachments(client,id,files) : [];
  const { error } = await client.from('inbound_emails').insert({ ...fields, id, attachments, is_read:mail.direction === 'outbound', from_email: sender, message_id: messageId });
  if (error?.code === '23505') return false;
  if (error) throw new Error(error.message);
  return true;
}
