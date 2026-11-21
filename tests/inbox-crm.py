"""Authenticated regression: unknown sender creates one prospect/opportunity, known sender reuses it."""
import asyncio, os
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page()
        await page.goto('http://localhost:8080')
        await page.evaluate('([k,v])=>localStorage.setItem(k,v)', [os.environ['LOVABLE_BROWSER_SUPABASE_STORAGE_KEY'], os.environ['LOVABLE_BROWSER_SUPABASE_SESSION_JSON']])
        await page.goto('http://localhost:8080/inbox')
        await page.get_by_role('button', name='Nouvel email', exact=True).wait_for()
        result = await page.evaluate('''async () => {
          const { supabase: db } = await import('/src/integrations/supabase/client.ts');
          const email = `inbox-regression-${crypto.randomUUID()}@example.test`;
          let clientId = null;
          try {
            const first = await db.from('inbound_emails').insert({from_email: email, from_name: 'Regression inbox', subject: 'Regression opportunity'}).select('id,client_id').single();
            if (first.error) throw Error(first.error.message);
            clientId = first.data.client_id;
            const client = await db.from('clients').select('status').eq('id', clientId).single();
            const second = await db.from('inbound_emails').insert({from_email: email, subject: 'Second email'}).select('client_id').single();
            const opp = await db.from('opportunities').select('id,stage').eq('client_id', clientId);
            return {status: client.data?.status, linked: Boolean(clientId), reused: second.data?.client_id === clientId, opportunities: opp.data?.length, stage: opp.data?.[0]?.stage};
          } finally {
            await db.from('inbound_emails').delete().eq('from_email',email);
            if (clientId) {
              await db.from('opportunities').delete().eq('client_id',clientId);
              await db.from('contacts').delete().eq('client_id',clientId);
              await db.from('clients').delete().eq('id',clientId);
            }
          }
        }''')
        assert result['status'] == 'prospect', result
        assert result['linked'] is True, result
        assert result['reused'] is True, result
        assert result['opportunities'] == 1, result
        assert result['stage'] == 'lead', result
        print('PASS: unknown sender creates a prospect and a lead opportunity; repeat email reuses the client.')
        await browser.close()

asyncio.run(main())
