import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { StoredMailAttachment } from './mail-threads';
export type BinaryMailAttachment = { filename: string; contentType: string; content: Uint8Array; contentId?: string };
export async function saveMailAttachments(client: SupabaseClient<Database>, mailId: string, files: BinaryMailAttachment[]): Promise<StoredMailAttachment[]> {
  const result: StoredMailAttachment[] = [];
  for (const [index, file] of files.entries()) {
    const storagePath = `mail/${mailId}/${index}`;
    const { error } = await client.storage.from('resources').upload(storagePath, file.content, { contentType: file.contentType, upsert: true });
    if (error) throw new Error(`Pièce jointe ${file.filename} : ${error.message}`);
    result.push({filename:file.filename, contentType:file.contentType, size:file.content.byteLength, storagePath, ...(file.contentId ? {contentId:file.contentId} : {})});
  }
  return result;
}
