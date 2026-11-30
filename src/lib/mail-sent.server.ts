import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { SendMailInput } from './mailer.server';
import { saveMailAttachments } from './mail-attachments.server';

export function imapMailboxOptions() {
  const host = process.env['INFOMANIAK_IMAP_HOST'];
  const user = process.env['INFOMANIAK_SMTP_USER'];
  const pass = process.env['INFOMANIAK_SMTP_PASSWORD'];
  if (!host || !user || !pass) throw new Error('Boîte principale non configurée.');
  return {host, port:Number(process.env['INFOMANIAK_IMAP_PORT'] ?? 993), user, pass};
}
export function workerRuntime() { return typeof navigator !== 'undefined' && navigator.userAgent.includes('Cloudflare-Workers'); }
export function specialFolder(lines: {line:string}[], flag: string): string | null {
  const row=lines.find(r => r.line.includes(flag));
  const match=row?.line.match(/\)\s+(?:NIL|"(?:[^"\\]|\\.)*")\s+(?:"((?:[^"\\]|\\.)*)"|(\S+))$/);
  return match?.[1]?.replace(/\\([\\"])/g,'$1') || match?.[2] || null;
}
export async function appendSentCopy(messageId: string, source: Uint8Array): Promise<string> {
  const opts=imapMailboxOptions();
  if(workerRuntime()) {
    const {connectImapWorker}=await import('./imap-worker.server');
    const session=await connectImapWorker(opts);
    try {
      const folder=specialFolder(await session.cmd('LIST "" "*"'), '\\Sent');
      if(!folder) throw new Error('Dossier Envoyés Infomaniak introuvable.');
      await session.cmd(`SELECT ${session.quote(folder)}`);
      const existing=await session.cmd(`UID SEARCH HEADER Message-ID ${session.quote(messageId)}`);
      if(!existing.some(r=>/^\* SEARCH\s+\d/.test(r.line))) await session.append(folder,source);
      return folder;
    } finally {await session.close();}
  }
  const {ImapFlow}=await import('imapflow');
  const client=new ImapFlow({...opts, secure:opts.port===993, auth:{user:opts.user,pass:opts.pass},logger:false});
  try {
    await client.connect();
    const folder=(await client.list()).find(f=>f.specialUse==='\\Sent')?.path;
    if(!folder) throw new Error('Dossier Envoyés Infomaniak introuvable.');
    await client.mailboxOpen(folder);
    const existing=await client.search({header:{'Message-ID':messageId}},{uid:true});
    if(!existing || !existing.length) {
      if(!await client.append(folder,Buffer.from(source),['\\Seen'])) throw new Error('Copie dans Envoyés refusée.');
    }
    return folder;
  } finally {await client.logout().catch(()=>{});}
}
export async function recordSentMail(input: SendMailInput, user: string, messageId: string, raw: Uint8Array) {
  const {supabaseAdmin:client}=await import('@/integrations/supabase/client.server');
  const id=crypto.randomUUID();
  let historySaved=false, sentSynced=false;
  // Never throw after SMTP success: a retry must not send the same message twice.
  try {
    const rawPath=`mail/${id}/message.eml`;
    const {error:rawError}=await client.storage.from('resources').upload(rawPath,raw,{contentType:'message/rfc822'});
    if(rawError) throw rawError;
    const attachments=await saveMailAttachments(client,id,(input.attachments??[]).map(a=>({filename:a.filename,contentType:a.contentType??'application/octet-stream',content:new Uint8Array(Buffer.from(a.contentBase64,'base64'))})));
    const {error}=await client.from('inbound_emails').insert({id, direction:'outbound',message_id:messageId,
      from_email:user,from_name:input.fromName??'Studio Gaglain',to_email:Array.isArray(input.to)?input.to.join(', '):input.to,
      subject:input.subject,body_html:input.html??null,body_text:input.text??null,received_at:new Date().toISOString(),
      is_read:true,client_id:input.clientId??null,project_id:input.projectId??null,
      in_reply_to:input.inReplyTo??null,reference_ids:input.references??[],attachments,raw_storage_path:rawPath,
      sent_synced:false,mailbox_folder:'',
    });
    if(error) throw error;
    historySaved=true;
  } catch { console.error('Sent email history could not be saved'); }
  try {
    const folder=await appendSentCopy(messageId,raw);
    sentSynced=true;
    if(historySaved) await client.from('inbound_emails').update({sent_synced:true,mailbox_folder:folder}).eq('id',id);
  } catch { console.error('Sent mailbox copy pending; SMTP already succeeded'); }
  return {historySaved,sentSynced,messageId};
}
export async function retryPendingSentCopies(client: SupabaseClient<Database>) {
  const {data,error}=await client.from('inbound_emails').select('id,message_id,raw_storage_path').eq('direction','outbound').eq('sent_synced',false).is('deleted_at',null).order('received_at').limit(10);
  if(error) throw error;
  for(const mail of data??[]) {
    if(!mail.message_id || !mail.raw_storage_path) continue;
    const {data:raw,error:loadError}=await client.storage.from('resources').download(mail.raw_storage_path);
    if(loadError || !raw) continue;
    const folder=await appendSentCopy(mail.message_id,new Uint8Array(await raw.arrayBuffer()));
    const {error:saveError}=await client.from('inbound_emails').update({sent_synced:true,mailbox_folder:folder}).eq('id',mail.id);
    if(saveError) throw saveError;
  }
}
