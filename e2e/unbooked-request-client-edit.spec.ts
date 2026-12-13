import {test,expect} from '@playwright/test';
import fs from 'node:fs';
const file=process.env.REQUEST_BOOKING_STATE_FIXTURE;
const fixture=file?JSON.parse(fs.readFileSync(file,'utf8')):null;
test.skip(!fixture,'Requires isolated real request-booking API/Mongo fixture');
test.describe.configure({mode:'serial'});
for(const width of [1440,834,390]) test(`correct unbooked balance client 1311 to 1333 and reload at ${width}px`,async({page,request},info)=>{
  const reset=await request.post(fixture.url+'/fixture/unbooked-client-reset');expect(reset.ok()).toBe(true);
  const {ids}=await reset.json();
  const snapshot=async()=>(await request.get(fixture.url+'/fixture/edit-snapshot')).json();
  const before=await snapshot(), original=before.requests.find((r:any)=>r._id===ids.requests[0]), sibling=before.requests.find((r:any)=>r._id===ids.requests[1]);
  await page.setViewportSize({width,height:1000});
  await page.addInitScript(token=>{localStorage.setItem('token',token);localStorage.setItem('user',JSON.stringify({role:'admin',email:'synthetic@example.invalid'}));},fixture.tokens.admin);
  const writes:string[]=[];
  const browserErrors:string[]=[];
  page.on('pageerror',error=>browserErrors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')browserErrors.push(message.text());});
  await page.route('**/*',async route=>{
    const r=route.request(),u=new URL(r.url());if(!['xhr','fetch'].includes(r.resourceType()))return route.continue();
    if(['/payment-requests','/clients','/retreats','/bookings'].some(p=>u.pathname===p||u.pathname.startsWith(p+'/'))){
      if(r.method()!=='GET')writes.push(r.method()+' '+u.pathname);
      const response=await request.fetch(fixture.url+u.pathname+u.search,{method:r.method(),headers:r.headers(),data:r.postData()||undefined});return route.fulfill({response});
    }
    if(r.method()!=='GET')return route.abort();
    if(u.pathname==='/payment-request-types')return route.fulfill({json:['deposit','balance','payment'].map(key=>({key,label:key,active:true,system:true}))});
    if(u.pathname==='/room-inventory/options')return route.fulfill({json:[{key:'shared',legacyRoomType:'shared',labels:{en:'Shared room'},occupancy:'shared',active:true}]});
    if(u.pathname.includes('payment-accommodation'))return route.fulfill({json:{options:[],rooms:[],configured:false,house:null}});
    return route.fulfill({json:u.pathname==='/environment/status'?{environment:'local',production:false}:u.pathname.includes('settings')||u.pathname.includes('config-summary')?{}:[]});
  });
  try{
    await page.goto(`/admin/payment-requests/${ids.requests[0]}/edit`);
    const client=page.getByPlaceholder('Search client by display number, name, or email');
    await expect(client).toHaveValue(/1311/);await client.fill('1333');await client.press('ArrowDown');await client.press('Enter');
    await expect(client).toHaveValue(/1333/);
    const save = page.getByRole('button', {name:'Update Request',exact:true});
    await expect(save).toBeInViewport();
    await expect(page.getByRole('region', {name:'Client & booking'})).toBeVisible();
    if (width < 1200) {
      const review = page.getByRole('button', {name:'Review request summary'});
      await review.focus();
      await review.press('Enter');
      await expect(page.getByRole('dialog')).toContainText(original.currency);
      await page.keyboard.press('Escape');
      await expect(review).toBeFocused();
    } else {
      await expect(page.getByRole('complementary', {name:'Payment request summary'})).toContainText(original.currency);
    }
    await expect(page.locator('.booking-editor-layout')).toHaveJSProperty('scrollLeft', 0);
    await page.screenshot({path:info.outputPath('payment-request-editor.png')});
    await page.getByRole('button',{name:'Update Request',exact:true}).click();
    await expect(page).toHaveURL(/\/admin\/payment-requests$/);
    await page.waitForLoadState('networkidle');
    await page.goto(`/admin/payment-requests/${ids.requests[0]}/edit`);await page.reload();
    await expect(client).toHaveValue(/1333/);
    await expect(page.getByLabel('Request Type')).toHaveValue('balance');
    await expect(page.getByLabel('Requested Amount *')).toHaveValue(String(original.requestedAmount));
    const after=await snapshot(),saved=after.requests.find((r:any)=>r._id===original._id);
    expect(saved.clientId).toBe(ids.clients[1]);expect(saved.bookingId).toBeNull();
    for(const key of ['requestedAmount','fullPrice','currency','requestType','publicHash','invoiceNumber'])expect(saved[key]).toEqual(original[key]);
    expect(after.requests.find((r:any)=>r._id===sibling._id)).toEqual(sibling);
    expect(after.bookings).toHaveLength(0);expect(after.payments).toHaveLength(0);expect(after.emails).toHaveLength(0);
    expect(writes).toEqual(['PUT /payment-requests/'+original._id]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.screenshot({path:info.outputPath('corrected-client.png'),fullPage:true});
  }catch(error){console.log(browserErrors);throw error;}finally{await page.unrouteAll({behavior:'wait'});}
});
