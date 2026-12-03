import { test, expect } from '@playwright/test';
import path from 'node:path';
for (const width of [1440,390]) test(`admin MRR restores safe client message save, translation and explicit email at ${width}px`, async ({ page, request }, info) => {
  test.skip(!process.env.TEST_API_CHECKOUT || !process.env.TEST_MONGO_URL, 'Requires actual local API/Mongo');
  const f = await require('./mrr-client-message.fixture.cjs')(path.resolve(process.env.TEST_API_CHECKOUT!));
  try {
    await page.setViewportSize({ width, height: 1000 });
    await page.addInitScript(token => { localStorage.setItem('token',token); localStorage.setItem('user',JSON.stringify({role:'admin',email:'admin@example.invalid'})); }, f.tokens.admin);
    await page.route('**/*', async route => {
      const q=route.request(),u=new URL(q.url()); if(!['xhr','fetch'].includes(q.resourceType())) return route.continue();
      if(u.pathname.startsWith('/medical-review-requests')) return route.fulfill({ response: await route.fetch({url:f.url+u.pathname+u.search}) });
      return route.fulfill({json:u.pathname==='/environment/status'?{environment:'local',production:false}:[]});
    });
    await page.goto('/admin/medical-review-requests/'+f.requestId);
    const composer=page.getByRole('region',{name:'Message to client'}),input=composer.getByRole('textbox');
    await expect(input).toHaveValue('');
    await expect(page.getByText('Stop all PRIVATE ADVISOR',{exact:true})).toBeVisible();
    await input.fill('Client-safe explanation');
    await composer.getByRole('button',{name:'Save message',exact:true}).click();
    await expect(composer.getByText('Client message saved. No email was sent.')).toBeVisible();
    expect(await f.models.SentEmail.countDocuments()).toBe(0);
    await page.reload(); await expect(input).toHaveValue('Client-safe explanation');
    await input.fill('Updated client-safe explanation');
    await composer.getByRole('button',{name:'Translate for client',exact:true}).click();
    await expect(composer.getByText('Wyjaśnienie dla klienta',{exact:true})).toBeVisible();
    await expect(input).toHaveValue('Updated client-safe explanation');
    expect(await f.models.SentEmail.countDocuments()).toBe(0);
    await composer.screenshot({path:info.outputPath('client-composer.png')});
    await composer.getByRole('button',{name:'Save & email client',exact:true}).click();
    await expect.poll(()=>f.models.SentEmail.countDocuments()).toBe(1);
    const sent=await f.models.SentEmail.findOne().lean(); expect(sent.bodyText).toContain('Wyjaśnienie dla klienta'); expect(sent.bodyText).not.toContain('PRIVATE');
    const saved=await f.models.MedicalReviewRequest.findById(f.requestId).lean(); expect(saved.clientVisibleAdminNote).toBe('Updated client-safe explanation'); expect(saved.medicalStaffNotes).toBe('PRIVATE CLINICAL');
    expect((await f.models.MedicalReviewRequest.findById(f.sibling).lean()).clientVisibleAdminNote).toBe('Sibling message');
    for(const role of ['medical_staff','medical_advisor','user']) {
      const denied=await request.patch(f.url+'/medical-review-requests/'+f.requestId+'/client-visible-admin-note',{headers:{Authorization:'Bearer '+f.tokens[role]},data:{note:'Forbidden'}});expect(denied.status()).toBe(403);
      for(const action of ['translate','email']) expect((await request.post(f.url+'/medical-review-requests/'+f.requestId+'/client-visible-admin-note/'+action,{headers:{Authorization:'Bearer '+f.tokens[role]},data:{language:'pl'}})).status()).toBe(403);
    }
    await page.reload(); await expect(input).toHaveValue('Updated client-safe explanation');
    expect(await f.models.SentEmail.countDocuments()).toBe(1);
  } finally { await page.unrouteAll({behavior:'wait'}); await page.close(); await f.close(); }
});
