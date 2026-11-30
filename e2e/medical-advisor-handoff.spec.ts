import {test,expect}from '@playwright/test';import fs from 'node:fs';
const file=process.env.MEDICAL_HANDOFF_FIXTURE,f=file?JSON.parse(fs.readFileSync(file,'utf8')):{};test.skip(!file,'Requires fresh real API/Mongo fixture from no-skip coverage runner');test.describe.configure({mode:'serial'});
for(const width of [1440,390])test(`advisor handoff link, manual send and canonical result at ${width}px`,async({page,request},info)=>{
 test.setTimeout(90000);const seed=await(await request.post(f.url+'/fixture/quick-reset')).json();
 await page.setViewportSize({width,height:1100});await page.addInitScript(token=>{localStorage.setItem('token',token);localStorage.setItem('user',JSON.stringify({role:'admin',email:'admin@example.invalid'}));Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>{if((window as any).__denyHandoffClipboard)throw Error('Clipboard blocked');(window as any).__handoffClipboard=s}}})},f.tokens.admin);
 let failSave=false;
 await page.route('**/*',async route=>{const q=route.request(),u=new URL(q.url());if(!['xhr','fetch'].includes(q.resourceType()))return route.continue();
 if(failSave&&u.pathname.endsWith('/advisor-handoff')){failSave=false;return route.fulfill({status:503,json:{message:'Synthetic save failure'}})}
 if(u.pathname.startsWith('/medical-review-quick-access/')||u.pathname.startsWith('/medical-review-requests/')&&!u.pathname.endsWith('/context')&&!u.pathname.includes('/client-messages')&&!u.pathname.includes('/client-visible-admin-note'))return route.fulfill({response:await route.fetch({url:f.url+u.pathname+u.search})});
 if(q.method()!=='GET')return route.abort();
 if(u.pathname.endsWith('/context'))return route.fulfill({json:{client:{firstName:'Synthetic',lastName:'Client'},bookings:[],screenings:[],artifacts:{all:[]},medicalRecords:[],medications:[],questionnaires:[],reviewHistory:[]}});
 if(u.pathname==='/users')return route.fulfill({json:[{_id:f.advisorId,firstName:'Real',lastName:'Advisor',role:'medical_advisor',email:'advisor@example.invalid',isActive:true}]});
 return route.fulfill({json:u.pathname==='/environment/status'?{environment:'local',production:false,enabledJobs:[]}:u.pathname.includes('config-summary')||u.pathname.includes('navigation-permissions')?{}:[]})});
 await page.goto('/admin/medical-review-requests/'+seed.alpha._id+'?view=tools');const section=page.getByRole('region',{name:'Send to medical advisor'});
 await expect(section.getByRole('combobox',{name:'Expected response method'})).toBeVisible();await section.getByRole('combobox').selectOption('review_link');await section.getByRole('button',{name:'Save response method'}).click();await expect(section.getByRole('button',{name:'Save response method'})).toBeDisabled();
 await section.getByRole('button',{name:/Generate (another )?review link/}).click();await section.getByRole('button',{name:'Copy review link'}).click();await expect.poll(()=>page.evaluate(()=>(window as any).__handoffClipboard)).toContain('mrr-'+seed.alpha.display_id+'/');
 const rawUrl=await page.evaluate(()=>(window as any).__handoffClipboard);
 const beforeCopy=await(await request.get(f.url+'/fixture/quick-state')).json();
 const text=`MRR-${seed.alpha.display_id}_LIVER_Synthetic.Client\n${rawUrl}`;
 await section.getByRole('button',{name:'Copy WhatsApp message',exact:true}).click();await expect.poll(()=>page.evaluate(()=>(window as any).__handoffClipboard)).toBe(text);
 await expect(section.getByLabel('WhatsApp message',{exact:true})).toHaveValue(text);await expect(section.getByRole('link',{name:'Share via WhatsApp'})).toHaveAttribute('href','https://wa.me/?text='+encodeURIComponent(text));
 await page.evaluate(()=>{(window as any).__denyHandoffClipboard=true});await section.getByRole('button',{name:'Copy WhatsApp message',exact:true}).click();await expect(section.getByRole('alert')).toContainText('Clipboard unavailable');await expect(section.getByLabel('WhatsApp message',{exact:true})).toBeFocused();await page.evaluate(()=>{(window as any).__denyHandoffClipboard=false});await section.getByRole('button',{name:'Copy WhatsApp message',exact:true}).click();await expect(section.getByRole('alert')).toHaveCount(0);
 const afterCopy=await(await request.get(f.url+'/fixture/quick-state')).json();expect(afterCopy.reviews).toEqual(beforeCopy.reviews);expect(afterCopy.messages).toEqual(beforeCopy.messages);await section.scrollIntoViewIfNeeded();await section.screenshot({path:info.outputPath('copy-whatsapp-message.png')});
 let state=afterCopy;expect(state.reviews.find((x:any)=>x._id===seed.alpha._id).status).toBe('not_sent');expect(state.reviews.find((x:any)=>x._id===seed.alpha._id).advisorDeliveryStatus).not.toBe('sent');
 failSave=true;await section.getByRole('button',{name:'Mark sent to advisor'}).click();await expect(section.getByRole('alert')).toContainText('Handoff could not be saved. Refresh and retry.');await expect(section.getByText('Created / Ready to send')).toBeVisible();
 await section.getByRole('button',{name:'Mark sent to advisor'}).click();await expect(section.getByText('Waiting for advisor — link response')).toBeVisible();await page.reload();await expect(section.getByText('Waiting for advisor — link response')).toBeVisible();
 let delivery=await(await request.get(f.url+'/fixture/quick-state')).json();expect(delivery.reviews.find((x:any)=>x._id===seed.alpha._id).status).toBe('sent');
 await request.get(f.url+'/medical-review-quick-access/mrr-'+seed.alpha.display_id+'/'+seed.token);delivery=await(await request.get(f.url+'/fixture/quick-state')).json();expect(delivery.reviews.find((x:any)=>x._id===seed.alpha._id).status).toBe('pending');
 const decision=await request.post(f.url+'/medical-review-quick-access/mrr-'+seed.alpha.display_id+'/'+seed.token+'/decision',{data:{reviewDecision:'caution',reviewNotes:'Synthetic caution result'}});expect(decision.status()).toBe(201);
 await page.reload();await expect(section.getByText('Advisor replied — awaiting final confirmation')).toBeVisible();await expect(section.getByRole('combobox')).toBeDisabled();
 await section.scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('advisor-handoff.png'),fullPage:true});state=await(await request.get(f.url+'/fixture/quick-state')).json();expect(state.reviews.find((x:any)=>x._id===seed.beta._id).status).toBe('not_sent');await page.unrouteAll({behavior:'wait'});
});

for(const width of [1440,390])test(`grid advisor popup saves method, generates link and records explicit sent at ${width}px`,async({page,request},info)=>{
 test.setTimeout(90000);const seed=await(await request.post(f.url+'/fixture/quick-reset')).json();
 const before=await(await request.get(f.url+'/fixture/quick-state')).json();const sibling=before.reviews.find((x:any)=>x._id===seed.alpha._id);
 await page.setViewportSize({width,height:1000});await page.addInitScript(token=>{localStorage.setItem('token',token);localStorage.setItem('user',JSON.stringify({role:'admin',email:'admin@example.invalid'}));Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>{(window as any).__gridHandoffCopy=s}}})},f.tokens.admin);
 let failGenerate=true;
 await page.route('**/*',async route=>{
  const q=route.request(),u=new URL(q.url());if(!['xhr','fetch'].includes(q.resourceType()))return route.continue();
  if(u.pathname.endsWith('/access-links')&&q.method()==='POST'&&failGenerate){failGenerate=false;return route.fulfill({status:503,json:{message:'Synthetic generation failure'}})}
  if(u.pathname==='/medical-review-requests'||u.pathname.startsWith('/medical-review-requests/')&&!u.pathname.includes('/groups'))return route.fulfill({response:await route.fetch({url:f.url+u.pathname+u.search})});
  if(q.method()!=='GET')return route.abort();
  if(u.pathname==='/users')return route.fulfill({json:[{_id:f.advisorId,firstName:'Real',lastName:'Advisor',role:'medical_advisor',isActive:true}]});
  return route.fulfill({json:u.pathname==='/environment/status'?{environment:'local',production:false,enabledJobs:[]}:u.pathname.includes('config-summary')||u.pathname.includes('navigation-permissions')?{}:[]});
 });
 await page.goto('/admin/medical-review-requests?view=tools');
 const row=page.getByRole('row').filter({has:page.getByRole('button',{name:'#'+seed.beta.display_id,exact:true})});
 await expect(row).toBeVisible();await expect(row.getByRole('button',{name:'Mark sent',exact:true})).toHaveCount(0);
 await row.getByRole('button',{name:'Send to medical advisor',exact:true}).click();
 let dialog=page.getByRole('dialog',{name:'Send to medical advisor'});await expect(dialog.getByText('Synthetic Client · Client #330')).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Mark sent to advisor'})).toBeDisabled();
 await dialog.getByRole('combobox',{name:'Expected response method'}).selectOption('whatsapp_reply');await dialog.getByRole('button',{name:'Save response method'}).click();await expect(dialog.getByText('Response method saved.',{exact:true})).toBeVisible();
 await dialog.getByRole('button',{name:'Close modal'}).click();await row.getByRole('button',{name:'Send to medical advisor',exact:true}).click();dialog=page.getByRole('dialog',{name:'Send to medical advisor'});
 await expect(dialog.getByRole('combobox')).toHaveValue('whatsapp_reply');await expect(dialog.getByRole('button',{name:'Mark sent to advisor'})).toBeDisabled();
 await dialog.getByRole('button',{name:'Generate review link',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('Could not generate the review link');await expect(dialog.getByRole('button',{name:'Mark sent to advisor'})).toBeDisabled();
 await dialog.getByRole('button',{name:'Generate review link',exact:true}).click();await expect(dialog.getByRole('button',{name:'Mark sent to advisor'})).toBeEnabled();
 await dialog.getByRole('button',{name:'Copy WhatsApp message',exact:true}).click();await expect.poll(()=>page.evaluate(()=>(window as any).__gridHandoffCopy)).toContain(`MRR-${seed.beta.display_id}_LIVER_Synthetic.Client\n`);
 let state=await(await request.get(f.url+'/fixture/quick-state')).json();expect(state.reviews.find((x:any)=>x._id===seed.beta._id).advisorDeliveryStatus).not.toBe('sent');
 await dialog.screenshot({path:info.outputPath('grid-advisor-popup.png')});
 await dialog.getByRole('button',{name:'Mark sent to advisor'}).click();await expect(dialog.getByText('Waiting for advisor — WhatsApp reply')).toBeVisible();await dialog.getByRole('button',{name:'Close modal'}).click();await expect(row.getByText('Sent',{exact:true})).toBeVisible();
 await page.reload();const reloadedRow=page.getByRole('row').filter({has:page.getByRole('button',{name:'#'+seed.beta.display_id,exact:true})});await reloadedRow.getByRole('button',{name:'Send to medical advisor',exact:true}).click();await expect(page.getByRole('dialog').getByText('Waiting for advisor — WhatsApp reply')).toBeVisible();await expect(page.getByRole('dialog').getByRole('button',{name:'Copy WhatsApp message'})).toBeVisible();
 state=await(await request.get(f.url+'/fixture/quick-state')).json();const target=state.reviews.find((x:any)=>x._id===seed.beta._id);expect(target.advisorResponseMethod).toBe('whatsapp_reply');expect(target.status).toBe('sent');expect(target.reviewDecision).toBeUndefined();expect(state.reviews.find((x:any)=>x._id===seed.alpha._id)).toEqual(sibling);await page.unrouteAll({behavior:'wait'});
});
