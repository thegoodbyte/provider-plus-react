import { test, expect } from '@playwright/test';

for (const width of [1440,390]) test(`waive and restore one booking EKG at ${width}px`, async ({page}) => {
  await page.setViewportSize({width,height:950});
  const retreat = {_id:'r1', name:'Synthetic Retreat', retreatCode:'TEST', status:'scheduled', startDate:'2099-01-01', endDate:'2099-01-07'};
  const client = {_id:'c1',firstName:'Synthetic',lastName:'Guest'};
  const item = {_id:'step',key:'ekg_received',bookingId:'b1',status:'pending',medicalException:{reason:''}};
  await page.route('**/*',async route=>{
    const req = route.request();
    if (!['xhr','fetch'].includes(req.resourceType())) return route.continue();
    const path = new URL(req.url()).pathname.replace(/^\/api(?=\/)/,'');
    if (req.method()==='PATCH' && path==='/booking-flow/bookings/b1/items/step/medical-requirement') {
      const {required,reason}=req.postDataJSON();
      item.status=required?'pending':'waived';
      item.medicalException.reason=reason;
      return route.fulfill({json:{status:item.status}});
    }
    if (req.method()!=='GET') return route.abort();
    if (path==='/environment/status') return route.fulfill({json:{environment:'local',production:false,enabledJobs:[]}});
    if (path.startsWith('/bookings/retreat/')) return route.fulfill({json:[{_id:'b1',bookingNumber:1001,clientId:client,retreatId:retreat,status:'confirmed'}]});
    if (path==='/booking-flow/items') return route.fulfill({json:[item]});
    if (path==='/retreats/r1') return route.fulfill({json:retreat});
    if (path==='/retreats') return route.fulfill({json:[retreat]});
    return route.fulfill({json:[]});
  });
  await page.goto('/admin/retreats/r1/tracking');
  const mark=page.getByRole('button',{name:'Mark not required'});
  await mark.click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toContainText('Booking #1001');
  await expect(dialog.getByText('Save exception')).toBeDisabled();
  await dialog.getByLabel('Reason for this booking').fill('Returning for second retreat');
  await dialog.getByText('Save exception').click();
  const restore=page.getByRole('button',{name:'Require again'});
  await expect(restore).toBeVisible();
  await page.reload();
  await expect(page.getByText('Returning for second retreat',{exact:true}).filter({visible:true})).toBeVisible();
  await restore.click();
  await dialog.getByText('Restore requirement').click();
  await expect(mark).toBeVisible();
});
