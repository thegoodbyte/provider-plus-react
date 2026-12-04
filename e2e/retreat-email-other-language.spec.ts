import { test, expect } from '@playwright/test';
import path from 'node:path';
for(const width of [1440,390]) test(`Other recipient requires explicit fallback and keeps localized deliveries at ${width}px`, async({page}, info)=>{
 test.skip(!process.env.TEST_API_CHECKOUT || !process.env.TEST_MONGO_URL,'Requires actual API/Mongo');
 process.env.APP_ENV='production';process.env.OUTBOUND_EMAIL_ENABLED='true';
 const f=await require(path.join(path.resolve(process.env.TEST_API_CHECKOUT!),'test/retreat-email-language.fixture.cjs')).createFixture();
 try {
  await f.app.listen(0,'127.0.0.1');const url='http://127.0.0.1:'+f.app.getHttpServer().address().port;
  const profiles=await f.models.Client.find().sort({_id:1}).lean();
  await page.setViewportSize({width,height:1000});
  await page.addInitScript(token=>{localStorage.setItem('token',token);localStorage.setItem('user',JSON.stringify({role:'admin',email:'synthetic@example.invalid'}));},f.tokens.admin);
  await page.route('**/*',async route=>{
   const q=route.request(),u=new URL(q.url());if(!['xhr','fetch'].includes(q.resourceType()))return route.continue();
   if(['/communications','/bookings','/retreats'].some(p=>u.pathname===p||u.pathname.startsWith(p+'/'))) return route.fulfill({response:await route.fetch({url:url+u.pathname+u.search})});
   expect(q.method()).toBe('GET');return route.fulfill({json:u.pathname==='/environment/status'?{environment:'local',production:false}:[]});
  });
  await page.goto('/admin/retreats/'+f.ids.retreat);
  await page.getByRole('button',{name:'Email retreat clients (4)'}).click();
  const d=page.getByRole('dialog',{name:/Email retreat clients/});
  await d.getByLabel('Template',{exact:true}).fill('No Caffeine en');await page.getByText('No Caffeine en · EN',{exact:true}).click();
  await expect(d.getByText('Other → Choose fallback',{exact:true})).toBeVisible();
  await d.getByRole('button',{name:'Send to 4',exact:true}).click();
  await expect(d.getByText('Choose a language for the recipients marked Other or unspecified.')).toBeVisible();
  expect(await f.models.SentEmail.countDocuments()).toBe(0);
  await d.getByRole('combobox',{name:'Fallback for Other / unspecified recipients',exact:true}).click();
  await page.locator('.ant-select-dropdown:visible').getByText('English',{exact:true}).click();
  await expect(d.getByText('Other → en',{exact:true})).toBeVisible();
  await d.getByRole('combobox',{name:'Fallback for Other / unspecified recipients',exact:true}).press('Escape');
  await d.screenshot({path:info.outputPath('fallback-preview.png')});
  await d.getByRole('button',{name:'Send to 4',exact:true}).click();
  await expect(d).not.toBeVisible();
  const emails=await f.models.SentEmail.find().lean();expect(emails).toHaveLength(4);
  expect(emails.find((e:any)=>e.to.includes('recipient41@example.invalid')).subject).toBe('No caffeine en');
  expect(emails.find((e:any)=>e.to.includes('recipient42@example.invalid')).subject).toBe('No caffeine pl');
  expect(await f.models.Client.find().sort({_id:1}).lean()).toEqual(profiles);
  await page.reload();expect(await f.models.SentEmail.countDocuments()).toBe(4);
 } finally {await page.unrouteAll({behavior:'wait'});await page.close();f.app.getHttpServer().closeIdleConnections?.();await f.close();}
});
