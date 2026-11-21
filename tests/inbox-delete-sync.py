import asyncio,os,imaplib,email.utils,uuid,json
from email.message import EmailMessage
from playwright.async_api import async_playwright
from pathlib import Path

Path('/tmp/browser/mail-delete').mkdir(parents=True, exist_ok=True)

def connect():
 c=imaplib.IMAP4_SSL(os.environ['INFOMANIAK_IMAP_HOST'],int(os.environ.get('INFOMANIAK_IMAP_PORT','993')))
 c.login(os.environ['INFOMANIAK_SMTP_USER'],os.environ['INFOMANIAK_SMTP_PASSWORD'])
 return c
async def main():
 mid=email.utils.make_msgid(domain='example.test'); subject='Test suppression synchronisée '+uuid.uuid4().hex[:8]
 msg=EmailMessage();msg['From']=os.environ['INFOMANIAK_SMTP_USER'];msg['To']=os.environ['INFOMANIAK_SMTP_USER'];msg['Subject']=subject;msg['Message-ID']=mid;msg['Date']=email.utils.formatdate(localtime=False);msg.set_content('Email technique de vérification. Aucun véritable échange supprimé.')
 c=connect();assert c.append('INBOX',None,None,msg.as_bytes())[0]=='OK';c.logout()
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True);context=await b.new_context(viewport={'width':899,'height':763});page=await context.new_page()
  await page.goto('http://localhost:8080');await page.evaluate('([k,v])=>localStorage.setItem(k,v)',[os.environ['LOVABLE_BROWSER_SUPABASE_STORAGE_KEY'],os.environ['LOVABLE_BROWSER_SUPABASE_SESSION_JSON']])
  await page.goto('http://localhost:8080/inbox');await page.get_by_role('button',name='Nouvel email',exact=True).wait_for()
  await page.get_by_text(subject,exact=True).wait_for(timeout=45000)
  await page.get_by_role('button',name='Supprimer '+subject,exact=True).click()
  await page.get_by_role('button',name='Annuler',exact=True).click()
  assert await page.get_by_text(subject,exact=True).is_visible()
  await page.get_by_role('button',name='Supprimer '+subject,exact=True).click()
  await page.screenshot(path='/tmp/browser/mail-delete/confirm.png')
  await page.get_by_role('button',name='Déplacer dans la corbeille',exact=True).click()
  await page.get_by_text(subject,exact=True).wait_for(state='hidden',timeout=30000)
  result=await page.evaluate('''async(mid)=>{const {supabase}=await import('/src/integrations/supabase/client.ts'); const {data,error}=await supabase.from('inbound_emails').select('deleted_at').eq('message_id',mid).single(); if(error)throw Error(error.message);return !!data.deleted_at;}''',mid)
  assert result
  await page.get_by_role('button',name='Relever IMAP',exact=True).click();await page.wait_for_timeout(2500)
  assert await page.get_by_text(subject,exact=True).count()==0
  await page.screenshot(path='/tmp/browser/mail-delete/after.png')
  await b.close()
 c=connect();c.select('INBOX');status,rows=c.uid('search',None,'HEADER','Message-ID','"'+mid+'"');assert status=='OK' and not rows[0]
 status,folders=c.list();trash=None
 for row in folders:
  if b'\\Trash' in row:
   trash=row.rsplit(b' ',1)[-1].decode().strip('"');break
 assert trash
 c.select(trash);status,rows=c.uid('search',None,'HEADER','Message-ID','"'+mid+'"');assert status=='OK' and rows[0]
 c.logout()
 print('PASS: cancel preserves email; confirm moves test email into Infomaniak Trash; app hides it and polling does not reimport it.')
asyncio.run(main())
