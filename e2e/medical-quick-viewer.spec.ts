import {test,expect} from '@playwright/test';
// Read-only UI boundary: real persistence/security is exercised separately in
// medical-review-quick-access.spec.ts against the production API and MongoDB.
for(const [width,height] of [[390,844],[834,1194],[1194,834]])test(`advisor document carousel and layout at ${width}px`,async({page},info)=>{
 const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#eff6ff"/><path d="M0 200h180l20-90 25 180 20-90h355" stroke="#166534" fill="none" stroke-width="3"/></svg>');
 const files=[{fileName:'ekg-1.svg',mimeType:'image/svg+xml',url:image},{fileName:'ekg-2.svg',mimeType:'image/svg+xml',url:image},{fileName:'report.pdf',mimeType:'application/pdf',url:'https://files.example.invalid/report.pdf'}];
 await page.setViewportSize({width,height});await page.addInitScript(()=>{localStorage.clear();sessionStorage.clear()});let writes=0;
 await page.route('**/*',async route=>{const q=route.request(),u=new URL(q.url());if(!['xhr','fetch'].includes(q.resourceType()))return route.continue();if(q.method()!=='GET'){writes++;return route.abort();}if(u.pathname.startsWith('/medical-review-quick-access/'))return route.fulfill({json:{request:{_id:'synthetic',display_id:1088,status:'pending',requestType:'ekg_review',clientId:{firstName:'Synthetic',lastName:'Advisor Client'},retreatId:{code:'TEST-26'}},artifacts:[{_id:'artifact-1',title:'Entry EKG',files}]}});return route.fulfill({json:u.pathname==='/environment/status'?{environment:'local',production:false}:[]})});
 try{
  await page.goto('/medical-reviews/mrr-1088/synthetic-viewer-token');await expect(page.getByRole('heading',{name:'Synthetic Advisor Client'})).toBeVisible();
  await expect(page.getByRole('img',{name:'ekg-1.svg',exact:true})).toBeVisible();await page.getByRole('button',{name:'Next file'}).click();await expect(page.getByRole('img',{name:'ekg-2.svg',exact:true})).toBeVisible();await page.getByRole('button',{name:'Previous file'}).click();await page.getByRole('button',{name:'Show report.pdf'}).click();await expect(page.getByRole('link',{name:'Open file',exact:true})).toHaveAttribute('href','https://files.example.invalid/report.pdf');
  await page.getByRole('button',{name:'Show ekg-2.svg'}).click();await page.getByRole('button',{name:'Tap to enlarge',exact:true}).click();await expect(page.getByRole('dialog').getByRole('img',{name:'ekg-2.svg'})).toBeVisible();await page.getByRole('button',{name:'Close enlarged image'}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'Will not do Pass to another advisor',exact:true}).click();await expect(page.getByLabel('Why are you passing this along?')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath('advisor-viewer.png'),fullPage:true});expect(writes).toBe(0);
 }finally{await page.unrouteAll({behavior:'wait'})}
});
