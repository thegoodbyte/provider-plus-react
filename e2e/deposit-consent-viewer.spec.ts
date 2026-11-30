import {test,expect}from '@playwright/test';import fs from 'node:fs';
const file=process.env.DEPOSIT_CONSENT_FIXTURE,f=file?JSON.parse(fs.readFileSync(file,'utf8')):{};test.skip(!file,'Requires production-schema consent API fixture');test.describe.configure({mode:'serial'});
for(const width of [1440,390])test(`admin views original signed consent and unsigned sibling at ${width}px`,async({page,request},info)=>{
 await request.post(f.url+'/fixture/deposit-view-reset');const before=await(await request.get(f.url+'/fixture/consent-snapshot')).json();let writes=0;
 await page.setViewportSize({width,height:1000});await page.addInitScript(token=>{localStorage.setItem('token',token);localStorage.setItem('user',JSON.stringify({role:'admin',email:'admin@example.invalid'}))},f.tokens.admin);
 await page.route('**/*',async route=>{const q=route.request(),u=new URL(q.url());if(!['xhr','fetch'].includes(q.resourceType()))return route.continue();if(q.method()!=='GET'){writes++;return route.abort()}
 if(u.pathname.startsWith('/payment-requests')||['/clients','/clients/booking-options','/retreats','/bookings'].includes(u.pathname))return route.fulfill({response:await route.fetch({url:f.url+u.pathname+u.search})});
 return route.fulfill({json:u.pathname==='/environment/status'?{environment:'local',production:false,enabledJobs:[]}:u.pathname.includes('config-summary')||u.pathname.includes('navigation-permissions')?{}:[]})});
 try{
  await page.goto('/admin/payment-requests');await page.getByRole('button',{name:'More actions for request 1967',exact:true}).click();await page.getByRole('menuitem',{name:'View signed consent'}).click();const dialog=page.getByRole('dialog',{name:'Signed deposit consent'});await expect(dialog.getByText(/Ewa Synthetic/)).toBeVisible();await expect(dialog.getByText(/ewa@example.invalid/)).toBeVisible();await expect(dialog.getByRole('button',{name:'Open signed document'})).toBeVisible();await dialog.screenshot({path:info.outputPath('signed-consent.png')});await dialog.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:'More actions for request 1968',exact:true}).click();await page.getByRole('menuitem',{name:'View signed consent'}).click();await expect(page.getByRole('dialog').getByText('No deposit consent has been signed for this payment request yet.')).toBeVisible();await expect(page.getByRole('dialog').getByRole('button',{name:'Open signed document'})).toHaveCount(0);
  expect(writes).toBe(0);const after=await(await request.get(f.url+'/fixture/consent-snapshot')).json();expect(after).toEqual(before);
 }finally{await page.unrouteAll({behavior:'wait'})}
});
