import {test,expect} from '@playwright/test';
import { jsPDF } from 'jspdf';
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
  await page.getByRole('button',{name:'Tap to enlarge',exact:true}).click();await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'Tap to enlarge',exact:true}).click();await page.getByRole('dialog').getByRole('img',{name:'ekg-2.svg'}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'Tap to enlarge',exact:true}).click();await page.getByRole('dialog').click({position:{x:2,y:2}});await expect(page.getByRole('dialog')).toHaveCount(0);
  const choice=page.getByRole('button',{name:'Will not do Pass to another advisor',exact:true});await choice.click();await page.getByLabel('Why are you passing this along?').selectOption('other');await page.getByLabel('Explain why this will not be done').fill('Synthetic draft only');await page.getByLabel('Notes (optional)',{exact:true}).fill('Draft notes');await choice.click();await expect(page.getByText('No decision yet',{exact:true})).toBeVisible();await expect(page.getByLabel('Why are you passing this along?')).toHaveCount(0);
  await choice.click();await expect(page.getByLabel('Why are you passing this along?')).toHaveValue('');await page.getByLabel('Why are you passing this along?').selectOption('other');await expect(page.getByLabel('Explain why this will not be done')).toHaveValue('');await page.getByRole('button',{name:'Reset selection',exact:true}).click();await expect(page.getByText('No decision yet',{exact:true})).toBeVisible();await expect(page.getByLabel('Notes',{exact:true})).toHaveValue('');
  if(width<1024){await page.getByRole('button',{name:/Back to images/}).click();await expect(page.getByRole('img',{name:'ekg-2.svg',exact:true})).toBeInViewport();}else await expect(page.getByRole('button',{name:/Back to images/})).toBeHidden();
  await page.getByRole('button',{name:'Will not do Pass to another advisor',exact:true}).click();await expect(page.getByLabel('Why are you passing this along?')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath('advisor-viewer.png'),fullPage:true});expect(writes).toBe(0);
 }finally{await page.unrouteAll({behavior:'wait'})}
});

test('full-screen PDF pages preserve the advisor draft on close', async ({ page }, info) => {
 const pdf = new jsPDF();
 pdf.text('Synthetic translation, first page', 15, 20);
 pdf.addPage();
 pdf.text('Synthetic translation, second page', 15, 20);
 const fileUrl = 'https://files.example.invalid/translation.pdf';
 await page.setViewportSize({ width: info.project.name === 'mobile' ? 390 : 1280, height: 660 });
 await page.route('**/*', async route => {
  const request = route.request();
  const url = new URL(request.url());
  if (request.url() === fileUrl) return route.fulfill({
   contentType: 'application/pdf',
   headers: { 'access-control-allow-origin': '*' },
   body: Buffer.from(pdf.output('arraybuffer')),
  });
  // WebKit can classify the module worker as a fetch rather than a script.
  if (url.pathname.includes('pdf.worker')) return route.continue();
  if (!['xhr', 'fetch'].includes(request.resourceType())) return route.continue();
  if (url.pathname.startsWith('/medical-review-quick-access/')) {
   expect(request.method()).toBe('GET');
   return route.fulfill({ json: {
    request: { _id: 'synthetic', display_id: 1096, status: 'pending', requestType: 'ekg_review', clientId: { firstName: 'Synthetic', lastName: 'Client' } },
    artifacts: [{ _id: 'artifact-pdf', title: 'Translation', files: [{ fileName: 'translation.pdf', mimeType: 'application/pdf', url: fileUrl }] }],
   } });
  }
  return route.fulfill({ json: url.pathname === '/environment/status' ? { environment: 'local', production: false } : [] });
 });
 await page.goto('/medical-reviews/mrr-1096/synthetic-viewer-token');
 await page.getByRole('button', { name: 'OK Approved — clear to proceed', exact: true }).click();
 await page.getByRole('button', { name: 'Add notes' }).click();
 const notes = page.getByRole('textbox', { name: 'Notes', exact: true });
 await notes.fill('Synthetic draft');
 await notes.blur();
 await page.getByRole('button', { name: 'Preview PDF full screen' }).click();
 const viewer = page.getByRole('dialog', { name: /PDF preview/ });
 await expect(viewer.getByRole('img', { name: 'PDF page 1' })).toBeVisible();
 await viewer.getByRole('button', { name: 'Next PDF page' }).click();
 await expect(viewer.getByRole('img', { name: 'PDF page 2' })).toBeVisible();
 await expect(viewer.getByText('Page 2 of 2')).toBeVisible();
 await page.screenshot({ path: info.outputPath('pdf-preview.png') });
 await viewer.getByRole('button', { name: 'Close PDF preview' }).click();
 await expect(viewer).toHaveCount(0);
 await expect(notes).toHaveValue('Synthetic draft');
 await expect(page.getByRole('button', { name: 'Submit review' })).toBeEnabled();
});
