import {test,expect}from '@playwright/test';import fs from 'node:fs';
const file=process.env.MEDICAL_HANDOFF_FIXTURE,f=file?JSON.parse(fs.readFileSync(file,'utf8')):{};test.skip(!file,'Requires fresh real API/Mongo fixture from no-skip coverage runner');test.describe.configure({mode:'serial'});
for(const width of [1440,390])test(`advisor handoff link, manual send and canonical result at ${width}px`,async({page,request},info)=>{
 test.setTimeout(90000);const seed=await(await request.post(f.url+'/fixture/quick-reset')).json();
 await page.setViewportSize({width,height:1100});await page.addInitScript(token=>{localStorage.setItem('token',token);localStorage.setItem('user',JSON.stringify({role:'admin',email:'admin@example.invalid'}));Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>{(window as any).__handoffClipboard=s}}})},f.tokens.admin);
 let failSave=false;
 await page.route('**/*',async route=>{const q=route.request(),u=new URL(q.url());if(!['xhr','fetch'].includes(q.resourceType()))return route.continue();
 if(failSave&&u.pathname.endsWith('/advisor-handoff')){failSave=false;return route.fulfill({status:503,json:{message:'Synthetic save failure'}})}
 if(u.pathname.startsWith('/medical-review-quick-access/')||u.pathname.startsWith('/medical-review-requests/')&&!u.pathname.endsWith('/context')&&!u.pathname.includes('/client-messages')&&!u.pathname.includes('/client-visible-admin-note'))return route.fulfill({response:await route.fetch({url:f.url+u.pathname+u.search})});
 if(q.method()!=='GET')return route.abort();
 if(u.pathname.endsWith('/context'))return route.fulfill({json:{client:{firstName:'Synthetic',lastName:'Client'},bookings:[],screenings:[],artifacts:{all:[]},medicalRecords:[],medications:[],questionnaires:[],reviewHistory:[]}});
 if(u.pathname==='/users')return route.fulfill({json:[{_id:f.advisorId,firstName:'Real',lastName:'Advisor',role:'medical_advisor',email:'advisor@example.invalid',isActive:true}]});
 return route.fulfill({json:u.pathname==='/environment/status'?{environment:'local',production:false,enabledJobs:[]}:u.pathname.includes('config-summary')||u.pathname.includes('navigation-permissions')?{}:[]})});
 await page.goto('/admin/medical-review-requests/'+seed.alpha._id);const section=page.getByRole('region',{name:'Send to medical advisor'});
 await expect(section.getByRole('combobox',{name:'Expected response method'})).toBeVisible();await section.getByRole('combobox').selectOption('review_link');await section.getByRole('button',{name:'Save response method'}).click();await expect(section.getByRole('button',{name:'Save response method'})).toBeDisabled();
 await section.getByRole('button',{name:'Generate review link'}).click();await section.getByRole('button',{name:'Copy review link'}).click();await expect.poll(()=>page.evaluate(()=>(window as any).__handoffClipboard)).toContain('mrr-'+seed.alpha.display_id+'/');
 let state=await(await request.get(f.url+'/fixture/quick-state')).json();expect(state.reviews.find((x:any)=>x._id===seed.alpha._id).advisorDeliveryStatus).not.toBe('sent');
 failSave=true;await section.getByRole('button',{name:'Mark sent to advisor'}).click();await expect(section.getByRole('alert')).toContainText('Handoff could not be saved. Refresh and retry.');await expect(section.getByText('Created / Ready to send')).toBeVisible();
 await section.getByRole('button',{name:'Mark sent to advisor'}).click();await expect(section.getByText('Waiting for advisor — link response')).toBeVisible();await page.reload();await expect(section.getByText('Waiting for advisor — link response')).toBeVisible();
 const decision=await request.post(f.url+'/medical-review-quick-access/mrr-'+seed.alpha.display_id+'/'+seed.token+'/decision',{data:{reviewDecision:'caution',reviewNotes:'Synthetic caution result'}});expect(decision.status()).toBe(201);
 await page.reload();await expect(section.getByText('Result received — caution')).toBeVisible();await expect(section.getByRole('combobox')).toBeDisabled();
 await section.scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('advisor-handoff.png'),fullPage:true});state=await(await request.get(f.url+'/fixture/quick-state')).json();expect(state.reviews.find((x:any)=>x._id===seed.beta._id).status).toBe('pending');await page.unrouteAll({behavior:'wait'});
});
