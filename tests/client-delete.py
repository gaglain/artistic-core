"""Client deletion: confirmation, cancellation, deletion and preservation of linked records."""
import asyncio, json, os, uuid
from playwright.async_api import async_playwright

async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  page=await browser.new_page()
  await page.goto('http://localhost:8080')
  with open(os.path.expanduser('~/.cache/lovable-auth/session.json')) as f: auth=json.load(f)
  await page.evaluate('([k,v])=>localStorage.setItem(k,v)',[auth['storage_key'],json.dumps(auth['session'])])
  await page.goto('http://localhost:8080/crm')
  await page.get_by_role('heading',name='Clients & opportunités').wait_for()
  name='Test suppression client '+uuid.uuid4().hex[:8]
  fixture=await page.evaluate('''async(name)=>{
   const {supabase:db}=await import('/src/integrations/supabase/client.ts');
   const {data:client,error}=await db.from('clients').insert({name}).select('id').single();if(error)throw Error(error.message);
   const {data:project,error:pe}=await db.from('projects').insert({title:name,client_id:client.id}).select('id').single();if(pe)throw Error(pe.message);
   const {data:message,error:me}=await db.from('messages').insert({body:name,client_id:client.id,project_id:project.id}).select('id').single();if(me)throw Error(me.message);
   return {client:client.id,project:project.id,message:message.id};
  }''',name)
  try:
   await page.reload()
   await page.get_by_role('button',name='Supprimer la fiche client '+name,exact=True).click()
   await page.get_by_role('alertdialog').wait_for()
   await page.get_by_role('button',name='Annuler',exact=True).click()
   await page.wait_for_timeout(350)
   assert await page.get_by_role('link',name=name).count()==1
   await page.get_by_role('link',name=name).click()
   await page.wait_for_url('**/clients/'+fixture['client'])
   await page.wait_for_timeout(500)
   await page.get_by_role('button',name='Supprimer la fiche client '+name,exact=True).click()
   await page.get_by_role('alertdialog').screenshot(path='/tmp/browser/client-delete/confirmation.png')
   await page.get_by_role('button',name='Confirmer la suppression',exact=True).click()
   await page.wait_for_url('**/crm')
   await page.wait_for_timeout(800)
   assert await page.get_by_role('link',name=name).count()==0
   result=await page.evaluate('''async(f)=>{const {supabase:db}=await import('/src/integrations/supabase/client.ts');const c=await db.from('clients').select('id').eq('id',f.client);const p=await db.from('projects').select('client_id').eq('id',f.project).single();const m=await db.from('messages').select('client_id').eq('id',f.message).single();return {clients:c.data?.length,project:p.data,message:m.data};}''',fixture)
   assert result['clients']==0,result
   assert result['project']=={'client_id':None},result
   assert result['message']=={'client_id':None},result
   print('PASS: cancellation keeps client; confirmation deletes client; project and exchange preserved; returned to CRM')
  finally:
   await page.evaluate('''async(f)=>{const {supabase:db}=await import('/src/integrations/supabase/client.ts');await db.from('messages').delete().eq('id',f.message);await db.from('projects').delete().eq('id',f.project);await db.from('clients').delete().eq('id',f.client);}''',fixture)
  await browser.close()
asyncio.run(main())
