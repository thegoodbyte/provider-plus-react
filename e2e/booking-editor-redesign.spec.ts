import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import {bookingRoomOptions} from './fixtures/booking-room';
const file=process.env.PPVC902_FIXTURE,f=file?JSON.parse(fs.readFileSync(file,'utf8')):{};
test.skip(!file,'Requires the real Mongo/API payment-booking-integrity fixture from full coverage runner');
test.describe.configure({mode:'serial'});
for(const viewport of [{width:1440,height:900},{width:834,height:1194},{width:440,height:956}])test(`responsive booking create/edit/unlink persists at ${viewport.width}px`,async({page,request},info)=>{
 test.setTimeout(120000);await request.post(f.url+'/fixture/reset',{data:{}});
 page.on('response',response=>{if(response.status()>=400&&['xhr','fetch'].includes(response.request().resourceType()))console.warn('EDITOR_BROWSER_HTTP_ERROR',response.request().method(),new URL(response.url()).pathname,response.status());});
 const snapshot=async()=>(await request.get(f.url+'/fixture/snapshot')).json();const before=await snapshot();
 const client={_id:f.client,display_id:1899,firstName:'Synthetic',lastName:'Client'};
 const retreats=[{_id:f.retreat,name:'Synthetic Retreat',code:'SYN902',startDate:'2099-01-01',endDate:'2099-01-07',type:'regular'},{_id:f.targetRetreat,name:'New Synthetic Retreat',code:'SYN902-NEW',startDate:'2099-02-01',endDate:'2099-02-07',type:'regular'}];
 await page.setViewportSize(viewport);await page.addInitScript(token=>{localStorage.setItem('token',token);localStorage.setItem('user',JSON.stringify({role:'admin',email:'admin@example.invalid'}));},f.tokens.admin);
 await page.route('**/*',async route=>{const q=route.request(),u=new URL(q.url());if(!['xhr','fetch'].includes(q.resourceType()))return route.continue();
  // The fixture wires canonical single-booking writers/readers; list-page
  // collaborators are outside this editor journey. Supply its persisted rows.
  if(u.pathname==='/bookings'&&q.method()==='GET'){const state=await snapshot();return route.fulfill({json:state.bookings.map((b:any)=>({...b,clientId:client,retreatId:retreats.find(r=>r._id===b.retreatId)}))});}
  if(u.pathname==='/bookings'||/^\/bookings\/[a-f0-9]{24}$/.test(u.pathname)||['/bookings/next-booking-number','/bookings/booking-number-available'].includes(u.pathname)||u.pathname==='/payment-requests'||/^\/payment-requests\/[a-f0-9]{24}$/.test(u.pathname)){const response=await route.fetch({url:f.url+u.pathname+u.search});if(response.status()>=400)console.warn('EDITOR_FIXTURE_HTTP_ERROR',q.method(),u.pathname,response.status());if(q.failure()?.errorText==='net::ERR_ABORTED'||page.isClosed())return;
    try { return await route.fulfill({response}); }
    catch (error) {
      // Navigation can cancel the browser request after the fixture response arrives.
      // Accept only a proven cancellation; real API/routing failures still fail.
      if (!(error instanceof Error) || !error.message.includes('Route is already handled')) throw error;
      await expect.poll(() => q.failure()?.errorText).toBe('net::ERR_ABORTED');
    }
}
  if(q.method()!=='GET')return route.abort();
  if(u.pathname==='/clients'||u.pathname==='/clients/booking-options')return route.fulfill({json:[client]});
  if(u.pathname.startsWith('/clients/'))return route.fulfill({json:client});
  if(u.pathname==='/retreats')return route.fulfill({json:retreats});
  if(u.pathname.startsWith('/retreats/'))return route.fulfill({json:retreats.find(r=>r._id===u.pathname.split('/')[2]) || {}});
  return route.fulfill({json:u.pathname==='/environment/status'?{environment:'local',production:false,enabledJobs:[]}:u.pathname.includes('config-summary')||u.pathname.includes('settings')||u.pathname.includes('permissions')?{}:[]});
 });await bookingRoomOptions(page);
 const goto=async(url:string)=>{if(page.url()!=='about:blank')await page.waitForLoadState('networkidle');await page.goto(url);};
 await goto('/admin/bookings/new?'+new URLSearchParams({clientId:f.client,retreatId:f.targetRetreat,totalAmount:'11000',currency:'PLN',amountPaid:'9999',paymentPlanEnabled:'false'}));
 await expect(page.getByRole('heading',{name:'Add booking',exact:true})).toBeVisible();await expect(page.getByText('Client #1899',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Change client',exact:true}).click();
 const clientPicker=page.getByPlaceholder('Search and select a client...');await clientPicker.fill('1899');await clientPicker.press('ArrowDown');await clientPicker.press('Enter');
 await expect(page.getByText('Client #1899',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Change retreat',exact:true}).click();const retreatPicker=page.getByPlaceholder('Search and select a retreat...');await retreatPicker.click();await retreatPicker.fill('New Synthetic Retreat');await page.getByText('New Synthetic Retreat (SYN902-NEW)',{exact:true}).click();
 await expect(page.getByLabel('Agreed price for this booking',{exact:true})).toHaveValue('11000');
 const shared=page.getByRole('radio',{name:/^Shared room/});await expect(shared).not.toBeChecked();await shared.check();
 const main=page.locator('.booking-editor-main');await expect(main.getByRole('combobox').filter({has:page.locator('option[value="confirmed"]')})).toHaveValue('pending');
 if(viewport.width>=1200)await expect(page.locator('.booking-editor-summary')).toBeVisible();else await expect(page.locator('.booking-editor-summary')).toBeHidden();
 const submit=page.getByRole('button',{name:'Add booking',exact:true}).filter({visible:true});await expect(submit).toBeVisible();
 await expect(submit).toHaveCSS('background-color','rgb(44, 102, 87)');
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await main.evaluate(e=>e.scrollTop=0);await page.locator('.booking-editor-layout').evaluate(e=>e.scrollTop=0);await page.screenshot({path:info.outputPath('add-booking.png')});await submit.click();
 await expect.poll(async()=>(await snapshot()).bookings.length).toBe(before.bookings.length+1);await page.waitForURL(/\/admin\/bookings$/);
 let state=await snapshot(),created=state.bookings.find((b:any)=>b.retreatId===f.targetRetreat);expect(created).toMatchObject({clientId:f.client,totalAmount:11000,amountPaid:0,currency:'PLN',roomType:'shared',status:'pending'});expect(state.bookings.find((b:any)=>b._id===f.booking)).toEqual(before.bookings.find((b:any)=>b._id===f.booking));
 await goto('/admin/bookings/'+created._id+'/edit');await expect(page.getByRole('heading',{name:'Edit booking',exact:true})).toBeVisible();await expect(page.getByRole('radio',{name:/^Shared room/})).toBeChecked();await expect(page.getByRole('button',{name:'Change retreat',exact:true})).toHaveCount(0);
 await page.getByRole('radio',{name:/^Private room/}).check();await page.getByRole('button',{name:'Change dates',exact:true}).click();await page.getByLabel('Departure',{exact:true}).fill('2099-02-08T09:00');
 await main.evaluate(e=>e.scrollTop=0);await page.locator('.booking-editor-layout').evaluate(e=>e.scrollTop=0);await page.screenshot({path:info.outputPath('edit-booking.png')});await page.getByRole('button',{name:'Save changes',exact:true}).filter({visible:true}).click();await page.waitForURL(/\/admin\/bookings$/);
 state=await snapshot();created=state.bookings.find((b:any)=>b._id===created._id);expect(created.roomType).toBe('private');expect(created.totalAmount).toBe(11000);expect(created.checkOutDate).toBe(await page.evaluate(()=>new Date('2099-02-08T09:00').toISOString()));
 await goto('/admin/bookings/'+created._id+'/edit');await expect(page.getByRole('radio',{name:/^Private room/})).toBeChecked();await expect(page.getByLabel('Departure',{exact:true})).toHaveValue('2099-02-08T09:00');
 // Primary-request unlink remains a relationship edit, never deletes issued financial history.
 await goto('/admin/bookings/'+f.booking+'/edit');await page.getByRole('button',{name:'Unlink',exact:true}).click();await page.getByRole('radio',{name:/^Shared room/}).check();await page.getByRole('button',{name:'Save changes',exact:true}).filter({visible:true}).click();await page.waitForURL(/\/admin\/bookings$/);
 state=await snapshot();expect(state.requests).toEqual(before.requests);expect(state.payments).toEqual(before.payments);expect(state.bookings.find((b:any)=>b._id===created._id)).toEqual(created);expect(state.bookings.find((b:any)=>b._id===f.booking).paymentRequestId).toBeNull();
 await page.unrouteAll({behavior:'wait'});
});
