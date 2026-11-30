import {test,expect} from '@playwright/test';
import fs from 'node:fs';
const file=process.env.MEDICAL_QUICK_FIXTURE;
const fixture:any=file?JSON.parse(fs.readFileSync(file,'utf8')):null;
test.skip(!fixture,'Requires the isolated production-service quick review fixture');
test.describe.configure({mode:'serial'});
for(const width of [390,834,1194,1440])test(`single-record medical quick review persists with no session at ${width}px`,async({page,request},info)=>{
 const seed=await(await request.post(fixture.url+'/fixture/quick-reset')).json();
 await page.setViewportSize({width,height:width===390?660:1100});
 await page.addInitScript(()=>{localStorage.clear();sessionStorage.clear()});
 await page.route('**/*',async route=>{
  const r=route.request(),url=new URL(r.url());
  if(!['xhr','fetch'].includes(r.resourceType()))return route.continue();
  if(url.pathname.startsWith('/medical-review-quick-access/')){
   expect(r.headers().authorization).toBeUndefined();
   const response=await request.fetch(fixture.url+url.pathname,{method:r.method(),headers:{...r.headers(),'X-Client-Timezone':'Europe/Warsaw'},data:r.postData()||undefined});return route.fulfill({response});
  }
  return route.fulfill({json:url.pathname==='/environment/status'?{environment:'local',production:false}:[]});
 });
 try{
  await page.goto(`/medical-reviews/liver/mrr-${seed.alpha.display_id}/${seed.token}`);
  await expect(page.getByText('Synthetic Client',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Choose a decision',exact:true})).toBeEnabled();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByText('Liver Panel Review',{exact:true})).toBeVisible();
  await page.goto(`/medical-reviews/ekg/mrr-${seed.alpha.display_id}/${seed.token}`);await expect(page.getByText('Liver Panel Review',{exact:true})).toBeVisible();
  const image=page.getByRole('img',{name:'result.svg',exact:true});await expect(image).toBeVisible();await expect(image).toHaveAttribute('src',fixture.url+'/fixture/artifact');await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Tap to enlarge',exact:true}).click();const dialog=page.getByRole('dialog');await expect(dialog.getByRole('img',{name:'result.svg',exact:true})).toBeVisible();await dialog.getByRole('button',{name:'Close enlarged image'}).click();await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath('quick-review.png'),fullPage:true});
  expect(await page.evaluate(()=>localStorage.getItem('token'))).toBeNull();
  await page.evaluate(()=>localStorage.setItem('token','expired-unrelated-session'));
  const passing=width===834;
  await page.getByRole('button',{name:passing?'Will not do Pass to another advisor':'OK Approved — clear to proceed',exact:true}).click();await expect(page.getByRole('button',{name:'Submit review',exact:true})).toBeDisabled();
  if(passing){await page.getByLabel('Why are you passing this along?',{exact:true}).selectOption('other');await expect(page.getByRole('button',{name:'Submit review',exact:true})).toBeDisabled();await page.getByLabel('Explain why this will not be done').fill('Synthetic request needs another advisor');}
  else {
   const notes=page.getByLabel('Notes',{exact:true});
   const addNotes=page.getByRole('button',{name:'Add notes',exact:true});
   if(info.project.name==='mobile') await addNotes.tap();
   else await addNotes.click();
   await expect(notes).toBeFocused();
   await expect(notes).toBeInViewport();
   await notes.fill('Synthetic medical review accepted');
   await notes.blur();
   if(width===390) await page.screenshot({path:info.outputPath('quick-review-notes.png')});
  }
  await page.getByRole('button',{name:'Submit review',exact:true}).click();await expect(page.getByRole('heading',{name:/Thank you/i})).toBeVisible();
  let state=await(await request.get(fixture.url+'/fixture/quick-state')).json();const saved=state.reviews.find((x:any)=>x._id===seed.alpha._id);expect(saved.reviewDecision).toBeUndefined();expect(saved.status).toBe('pending');expect(saved.advisorAnswer.decision).toBe(passing?'WONT_DO':'OK');if(passing){expect(saved.advisorAnswer.wontDoReason).toBe('other');expect(saved.advisorAnswer.wontDoNote).toBe('Synthetic request needs another advisor');}expect(saved.advisorAnswerHistory.at(-1).timezone).toBe('Europe/Warsaw');expect(saved.advisorAnswerHistory.at(-1).accessType).toBe('medical_review_quick_link');expect(state.reviews.find((x:any)=>x._id===seed.beta._id).status).toBe('not_sent');
  expect(await page.evaluate(()=>localStorage.getItem('token'))).toBe('expired-unrelated-session');
  await page.goto(`/medical-reviews/mrr-${seed.alpha.display_id}/${seed.token}`);await expect(page.getByText('Synthetic Client',{exact:true})).toBeVisible();
  await page.goto(`/medical-reviews/liver/mrr-${seed.beta.display_id}/${seed.token}`);await expect(page.getByRole('heading',{name:"This link can't be opened"})).toBeVisible();await expect(page.getByText('Synthetic Client',{exact:true})).toHaveCount(0);
 }finally{await page.unrouteAll({behavior:'wait'})}
});
