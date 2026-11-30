import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Paperclip, Download, Trash2 } from 'lucide-react';
import { mailAttachments, type StoredMailAttachment } from '@/lib/mail-threads';
import { toast } from 'sonner';
type HistoryMail = {id:string;message_id?:string|null;direction:string;subject:string|null;from_email:string;from_name:string|null;to_email:string|null;received_at:string;body_html:string|null;body_text:string|null;attachments:unknown;sent_synced:boolean};
function HistoryAttachment({attachment}:{attachment:StoredMailAttachment}) {
  const [url,setUrl]=useState('');
  const [preview,setPreview]=useState(false);
  async function open(showPreview:boolean) {
    const {data,error}=await supabase.storage.from('resources').createSignedUrl(attachment.storagePath,3600,{download:!showPreview ? attachment.filename : false});
    if(error || !data) {toast.error('Impossible de charger la pièce jointe.');return;}
    setUrl(data.signedUrl);
    if(showPreview) setPreview(true);
    else {const link=document.createElement('a');link.href=data.signedUrl;link.download=attachment.filename;link.click();}
  }
  const previewable=attachment.contentType.startsWith('image/') || attachment.contentType==='application/pdf';
  return <div className="min-w-0">
    <div className="flex items-center gap-2 flex-wrap">
      <Button size="sm" variant="outline" className="max-w-full min-w-0" onClick={()=>void open(previewable)}><Paperclip className="size-4 shrink-0"/><span className="truncate">{attachment.filename}</span></Button>
      <span className="text-xs text-muted-foreground">{Math.ceil(attachment.size/1024)} Ko</span>
      <Button variant="ghost" size="icon" title="Télécharger la pièce jointe" aria-label={`Télécharger ${attachment.filename}`} onClick={()=>void open(false)}><Download className="size-4"/></Button>
    </div>
    {preview && url && <div className="mt-2">
      {attachment.contentType.startsWith('image/') ? <img src={url} alt={attachment.filename} className="max-h-80 max-w-full object-contain"/> : <iframe title={attachment.filename} src={url} className="w-full h-80 border-0"/>}
      <Button variant="ghost" size="sm" onClick={()=>setPreview(false)}>Fermer l’aperçu</Button>
    </div>}
  </div>;
}
function HistoryMessage({mail,last,onDelete}:{mail:HistoryMail;last:boolean;onDelete:(mail:HistoryMail)=>void}) {
  const [html,setHtml]=useState(mail.body_html??'');
  useEffect(()=>{
    let active=true;
    void (async()=>{
      let body=mail.body_html??'';
      for(const a of mailAttachments(mail.attachments)) {
        if(!a.contentId) continue;
        const {data}=await supabase.storage.from('resources').createSignedUrl(a.storagePath,3600);
        if(data) body=body.split(`cid:${a.contentId.replace(/^<|>$/g,'')}`).join(data.signedUrl);
      }
      if(active) setHtml(body);
    })();
    return ()=>{active=false;};
  },[mail.body_html,mail.attachments]);
  return <details open={last} className="border-b border-border py-3 min-w-0">
    <summary className="cursor-pointer text-sm min-w-0">
      <span className="inline-flex flex-wrap gap-2 items-center max-w-full"><Badge variant={mail.direction==='outbound'?'secondary':'outline'}>{mail.direction==='outbound'?'Envoyé':'Reçu'}</Badge>
      <span className="break-all">{mail.direction==='outbound'?`À ${mail.to_email}`:mail.from_name || mail.from_email}</span>
      <span className="text-xs text-muted-foreground">{new Date(mail.received_at).toLocaleString('fr-FR')}</span>
      {mailAttachments(mail.attachments).length>0 && <Paperclip aria-label="Pièces jointes" className="size-3"/>}
      {mail.direction==='outbound' && !mail.sent_synced && <Badge variant="outline">Copie Infomaniak en attente</Badge>}</span>
    </summary>
    <div className="pt-3 space-y-3 min-w-0">
      {html ? <iframe title={`Contenu ${mail.subject??'email'} ${mail.id}`} sandbox="" referrerPolicy="no-referrer" srcDoc={html} className="w-full h-64 border-0 bg-background"/> : <div className="whitespace-pre-wrap break-words text-sm">{mail.body_text || '(aucun contenu texte)'}</div>}
      {mail.message_id?.startsWith('legacy-app:') && <p className="text-xs text-muted-foreground">Ancien envoi récupéré depuis l’app ; les pièces jointes de cet envoi n’avaient pas été conservées.</p>}
      <div className="space-y-2">{mailAttachments(mail.attachments).map(a=><HistoryAttachment key={a.storagePath} attachment={a}/>)}</div>
      {!mail.message_id?.startsWith("legacy-app:") && <Button variant="ghost" size="sm" className="text-destructive" onClick={()=>onDelete(mail)}><Trash2 className="size-3"/> Supprimer ce message</Button>}
    </div>
  </details>;
}
export function MailThreadHistory({mails,onDelete}:{mails:HistoryMail[];onDelete:(mail:HistoryMail)=>void}) {
  return <section aria-label="Historique de la conversation" className="border-t border-border pt-3 min-w-0">
    <h2 className="text-sm font-medium">Historique · {mails.length} message{mails.length>1?'s':''}</h2>
    {mails.map((mail,i)=><HistoryMessage key={mail.id} mail={mail} last={i===mails.length-1} onDelete={onDelete}/>)}
  </section>;
}
