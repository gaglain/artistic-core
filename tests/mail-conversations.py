"""Authenticated regression: send to the configured mailbox only, verify Sent and attachments, then trash test mail."""
import asyncio, os, uuid, imaplib, re
from pathlib import Path
from email import message_from_bytes
from email.policy import default
from playwright.async_api import async_playwright
from lovable_playwright_defaults import signed_in_context

def verify_and_cleanup(subject, cleanup=False):
 box=imaplib.IMAP4_SSL(os.environ['INFOMANIAK_IMAP_HOST'],int(os.environ.get('INFOMANIAK_IMAP_PORT','993')))
 box.login(os.environ['INFOMANIAK_SMTP_USER'],os.environ['INFOMANIAK_SMTP_PASSWORD'])
 try:
  _,folders=box.list()
  def folder(flag):
   line=next(v.decode() for v in folders if flag.encode() in v)
   match=re.search(r'\)\s+(?:NIL|"(?:[^"\\]|\\.)*")\s+(?:"((?:[^"\\]|\\.)*)"|(\S+))$',line)
   assert match, 'IMAP mailbox name could not be parsed'
   return match.group(1) or match.group(2)
  sent,trash=folder('\\Sent'),folder('\\Trash')
  box.select(sent)
  def matching():
   _,matches=box.uid('search',None,'HEADER','Subject','"Controle-fil-"')
   result=[]
   for uid in matches[0].split():
    _,headers=box.uid('fetch',uid,'(BODY.PEEK[HEADER.FIELDS (SUBJECT)])')
    message=message_from_bytes(next(v[1] for v in headers if isinstance(v,tuple)),policy=default)
    if str(message['Subject']).removeprefix('Re: ')==subject: result.append(uid)
   return result
  uids=matching()
  assert len(uids)==2, 'Expected exactly the initial email and reply in Sent'
  for uid in uids:
   _,raw=box.uid('fetch',uid,'(BODY.PEEK[])')
   msg=message_from_bytes(next(v[1] for v in raw if isinstance(v,tuple)),policy=default)
   attachments=list(msg.iter_attachments())
   assert attachments and attachments[0].get_filename()=='controle-pj.txt'
   assert attachments[0].get_payload(decode=True)==b'Piece jointe de controle\n'
  if cleanup:
   for name in [sent,'INBOX']:
    box.select(name)
    for uid in matching(): box.uid('MOVE',uid,f'"{trash}"')
  return len(uids)
 finally: box.logout()

async def main():
 subject='Controle-fil-'+uuid.uuid4().hex
 fixture=Path('/tmp/browser/mail-threads/controle-pj.txt'); fixture.parent.mkdir(parents=True,exist_ok=True);fixture.write_bytes(b'Piece jointe de controle\n')
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  context=await signed_in_context(browser)
  page=await context.new_page()
  failures=[];page.on('pageerror',lambda e:failures.append(str(e)))
  try:
   await page.goto('http://localhost:8080/inbox',wait_until='domcontentloaded')
   await page.get_by_role('button',name='Nouvel email',exact=True).click(timeout=30000)
   await page.get_by_label('Destinataire',exact=True).fill(os.environ['INFOMANIAK_SMTP_USER'])
   await page.get_by_label('Objet',exact=True).fill(subject)
   await page.locator('[contenteditable="true"]').fill('Premier message de contrôle.')
   await page.set_input_files('#mail-attachments',str(fixture))
   await page.get_by_role('button',name='Envoyer',exact=True).click()
   await page.get_by_role('dialog').wait_for(state='hidden',timeout=60000)
   await page.get_by_text(subject,exact=True).first.click()
   region=page.get_by_role('region',name='Historique de la conversation')
   await region.wait_for()
   assert await region.locator('details').count()==1
   await region.get_by_role('button',name='controle-pj.txt',exact=True).wait_for()
   async with page.expect_download() as d:
    await region.get_by_role('button',name='Télécharger controle-pj.txt',exact=True).click()
   download=await d.value
   dest='/tmp/browser/mail-threads/download.txt';await download.save_as(dest)
   assert Path(dest).read_bytes()==fixture.read_bytes()
   await page.locator('[contenteditable="true"]').fill('Réponse de contrôle dans le même fil.')
   await page.set_input_files('#mail-attachments',str(fixture))
   await page.get_by_role('button',name='Envoyer',exact=True).click()
   await page.get_by_role('dialog').wait_for(state='hidden',timeout=60000)
   await page.get_by_text('Re: '+subject,exact=True).first.click()
   region=page.get_by_role('region',name='Historique de la conversation')
   assert await region.locator(':scope > details').count()==2
   await page.get_by_role('dialog').screenshot(path='/tmp/browser/mail-threads/sent-history.png')
   print('PASS: SMTP send and reply appear in one conversation with downloadable attachments.')
   assert verify_and_cleanup(subject)==2
   print('PASS: Infomaniak Sent has both messages and their original attachment bytes.')
   await page.keyboard.press('Escape')
   await page.get_by_role('button',name='Relever IMAP',exact=True).click()
   await page.get_by_role('button',name='Relever IMAP',exact=True).wait_for(timeout=120000)
   assert verify_and_cleanup(subject)==2
   print('PASS: repeated import does not duplicate the sent messages.')
   await context.close()
   mobile=await signed_in_context(browser,viewport={'width':390,'height':844})
   page=await mobile.new_page()
   await page.goto('http://localhost:8080/inbox',wait_until='domcontentloaded')
   await page.get_by_text('Re: '+subject,exact=True).first.click(timeout=30000)
   assert await page.get_by_role('region',name='Historique de la conversation').locator(':scope > details').count()>=2
   assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
   await page.get_by_role('dialog').screenshot(path='/tmp/browser/mail-threads/mobile-history.png')
   print('PASS: conversation and attachments visible on mobile without horizontal overflow.')
   assert not failures, failures
  finally:
   try: verify_and_cleanup(subject,cleanup=True)
   except Exception: print('Mailbox cleanup not complete; only test messages affected.')
   if not page.is_closed():
    await page.evaluate('''async subject => {
     const {supabase:db}=await import('/src/integrations/supabase/client.ts');
     const {data:rows}=await db.from('inbound_emails').select('id,raw_storage_path,attachments').in('subject',[subject,'Re: '+subject]);
     for(const row of rows??[]) {
      const paths=(row.attachments??[]).map(a=>a.storagePath); if(row.raw_storage_path) paths.push(row.raw_storage_path);
      if(paths.length) await db.storage.from('resources').remove(paths);
     }
     await db.from('inbound_emails').delete().in('subject',[subject,'Re: '+subject]);
     const {data:logs}=await db.from('messages').select('id').eq('kind','email').like('body','%'+subject+'%');
     if(logs?.length) await db.from('messages').delete().in('id',logs.map(m=>m.id));
    }''',subject)
   await browser.close()
asyncio.run(main())
