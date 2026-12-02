import {test,expect} from '@playwright/test';
import fs from 'node:fs';
const fixture=process.env.ADMIN_IMPERSONATION_FIXTURE;
for(const width of [1440,390])test(`admin login-as loads target menus, survives reload and returns at ${width}px`,async({page,request,baseURL},info)=>{
  test.skip(!fixture,'Start test/admin-impersonation.fixture.cjs with disposable MongoDB');
  const f=JSON.parse(fs.readFileSync(fixture!,'utf8'));
  await page.setViewportSize({width,height:1000});
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin===new URL(baseURL!).origin&&!u.pathname.startsWith('/api/'))return route.continue();
    const p=u.pathname.replace(/^\/api(?=\/)/,'');
    if(p.startsWith('/auth/')||p==='/users'||p==='/users/profile'||p==='/work-modes'||p==='/work-modes/context')return route.fulfill({response:await route.fetch({url:f.url+p+u.search})});
    let data:any=[];
    if(p==='/health')data={status:'ok'};
    if(p==='/environment/status')data={production:true};
    if(p.includes('navigation-permissions')||p==='/config-summary')data={};
    if(p.includes('unread-count'))data={count:0};
    return route.fulfill({json:data});
  });
  try{
    await page.goto('/');
    await page.getByLabel('Email address').fill('owner@example.invalid');
    await page.getByLabel('Password',{exact:true}).fill(f.password);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(page.getByLabel('Email address')).toHaveCount(0);
    await page.goto('/admin/users');
    page.on('dialog',d=>d.accept());
    const row=page.getByRole('row').filter({hasText:'partner@example.invalid'});
    await row.getByRole('button',{name:'Login as partner'}).click();
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('user')||'{}').id)).toBe(f.ids.partner);
    await expect(page.getByLabel('Active work mode')).toBeVisible();
    await page.reload();await expect(page.getByLabel('Active work mode')).toBeVisible();
    await expect(page.getByRole('button',{name:'Return to Admin',exact:true}).first()).toBeVisible();
    await page.getByRole('button',{name:'Exit work mode',exact:true}).click();
    await expect(page.getByLabel('Active work mode')).toHaveCount(0);
    await page.goto('/admin/users');
    await expect(page.getByRole('button',{name:/^Login as/})).toHaveCount(0);
    let nav=page.getByRole('navigation',{name:'Main navigation'});
    if(width<768)await page.getByRole('button',{name:'Toggle menu',exact:true}).click();
    await expect(nav.getByText('Settings & Setup',{exact:true})).toHaveCount(0);
    await expect(nav.locator('ul').first().locator(':scope > li > button')).toHaveText(['Home','Bookings','Clients','Retreat Operations','Medical','Payments']);
    await page.screenshot({path:info.outputPath('target-simple-menu.png')});
    if(width<768)await nav.getByRole('button',{name:'Close menu',exact:true}).click();
    await page.getByRole('button',{name:'Return to Admin',exact:true}).first().click();
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('user')||'{}').id)).toBe(f.ids.owner);
    await page.goto('/admin/users');
    await expect(row.getByRole('button',{name:'Login as partner'})).toBeVisible();
    if(width<768)await page.getByRole('button',{name:'Toggle menu',exact:true}).click();
    await expect(page.getByRole('navigation',{name:'Main navigation'}).getByText('Settings & Setup',{exact:true})).toBeVisible();
    expect(await page.evaluate(()=>localStorage.getItem('originalToken'))).toBeNull();
    const state=await (await request.get(f.url+'/fixture/state')).json();
    expect(state.audits.some((a:any)=>a.adminUserId===f.ids.owner&&a.impersonatedUserId===f.ids.partner)).toBe(true);
    expect(state.users.find((u:any)=>u._id===f.ids.owner).navPreference).toBe('full');
    expect(state.users.find((u:any)=>u._id===f.ids.partner).navPreference).toBe('simple');
    // Reset only this fixture's target workspace for the next viewport.
    expect((await request.post(f.url+'/work-modes/context',{headers:{Authorization:'Bearer '+f.tokens.partner},data:{action:'enter',mode:'medical'}})).status()).toBe(201);
  }finally{await page.unrouteAll({behavior:'wait'});}
});
