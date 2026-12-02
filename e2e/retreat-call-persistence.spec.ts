import { test, expect } from '@playwright/test';
import { spawn, ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
test.skip(!process.env.TEST_API_CHECKOUT || !process.env.TEST_MONGO_URL, 'Requires production API build and disposable loopback Mongo');
test.describe.configure({ mode: 'serial' });
let child: ChildProcess, folder: string, f: any;
test.beforeAll(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'retreat-call-'));
  const file = path.join(folder, 'fixture.json');
  const log = fs.openSync(path.join(folder, 'fixture.log'), 'w');
  child = spawn(process.execPath, ['scripts/retreat-call-fixture.cjs'], { env: {...process.env, TEST_FIXTURE_OUTPUT: file}, stdio: ['ignore', log, log] });
  fs.closeSync(log);
  await expect.poll(() => {
    if (child.exitCode !== null) throw Error('Fixture exited: ' + fs.readFileSync(path.join(folder, 'fixture.log'), 'utf8'));
    return fs.existsSync(file);
  }, { timeout: 60000 }).toBe(true);
  f = JSON.parse(fs.readFileSync(file, 'utf8'));
});
test.afterAll(async () => {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise<void>(resolve => child.once('exit', () => resolve()));
  }
});
for (const width of [1440, 390]) test(`retreat call creates only the chosen retreat request and reloads at ${width}px`, async ({page, request}, info) => {
  test.setTimeout(60000);
  const snapshot = async () => (await request.get(f.url + '/fixture/edit-snapshot')).json();
  const before = await snapshot();
  await page.setViewportSize({width, height: 1000});
  await page.addInitScript(token => { localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify({role:'admin', email:'synthetic@example.invalid'})); }, f.tokens.admin);
  await page.route('**/*', async route => {
    const q = route.request(), u = new URL(q.url());
    if (!['xhr','fetch'].includes(q.resourceType())) return route.continue();
    if (['/payment-requests','/clients','/retreats','/bookings'].some(p => u.pathname === p || u.pathname.startsWith(p + '/'))) {
      const response = await request.fetch(f.url + u.pathname + u.search, {method: q.method(), headers: q.headers(), data: q.postData() || undefined});
      return route.fulfill({response});
    }
    if (q.method() !== 'GET') throw Error('Unexpected delivery/write: ' + q.method() + ' ' + u.pathname);
    if (u.pathname.includes('payment-accommodation')) return route.fulfill({json: {options:[{key:'shared',legacyRoomType:'shared',labels:{en:'Shared room'},occupancy:'shared',bathroom:'any',active:true,prices:{},supported:true,availableUnits:4,unit:'beds'}],rooms:[],house:null,configured:false,houseChanged:false}});
    if (u.pathname === '/room-inventory/options') return route.fulfill({json:[{key:'shared',legacyRoomType:'shared',labels:{en:'Shared room'},occupancy:'shared',active:true}]});
    if (u.pathname === '/payment-request-types') return route.fulfill({json:[{key:'deposit',label:'Deposit',active:true,system:true}]});
    if (u.pathname.includes('plan-settings')) return route.fulfill({json:{depositPercentage:40,balanceDueDaysBeforeRetreat:30}});
    return route.fulfill({json: u.pathname === '/environment/status' ? {environment:'local',production:false} : u.pathname.includes('settings') || u.pathname.includes('config-summary') ? {} : []});
  });
  try {
    await page.goto('/admin/retreats?view=holistic');
    const group = page.locator('.holistic-group').filter({has:page.getByText('CALL-FEB', {exact:true})});
    await expect(group).toContainText('4 places open');
    if (width === 390) {
      await page.locator('.holistic-group').filter({has:page.getByText('GUIDE-949', {exact:true})}).getByRole('link', {name:'Create payment request'}).click();
      const retreatPicker = page.getByPlaceholder('Search retreat by name or location');
      await expect(retreatPicker).toHaveValue('Synthetic guided retreat - Synthetic location');
      await retreatPicker.fill('February');
      await page.getByText('February call retreat (CALL-FEB)', {exact:true}).click();
    } else await group.getByRole('link', {name:'Create payment request'}).click();
    await expect(page.getByPlaceholder('Search retreat by name or location')).toHaveValue('February call retreat - Synthetic location');
    const client = page.getByPlaceholder('Search client by display number, name, or email');
    await client.fill('Anna'); await client.press('ArrowDown'); await client.press('Enter');
    await expect(page.getByText('No active booking found for this client.')).toBeVisible();
    await expect(page.getByPlaceholder('Search retreat by name or location')).toHaveValue('February call retreat - Synthetic location');
    await page.getByLabel('Base Booking Price *', {exact:true}).fill('1000');
    await page.getByLabel('Currency *', {exact:true}).selectOption('PLN');
    await page.getByRole('region', {name:'Retreat accommodation'}).getByRole('combobox').selectOption('shared');
    await page.getByRole('button', {name:'Create Request', exact:true}).click();
    await expect(page).toHaveURL(/\/admin\/payment-requests$/);
    const after = await snapshot();
    expect(after.requests).toHaveLength(before.requests.length + 1);
    const saved = after.requests.find((r: any) => !before.requests.some((old: any) => old._id === r._id));
    expect(saved).toMatchObject({clientId:f.ids.clients[0],retreatId:f.ids.second,requestType:'deposit',requestedAmount:400,currency:'PLN',status:'pending'});
    expect(saved.bookingId || null).toBeNull();
    for (const old of before.requests) expect(after.requests.find((r:any) => r._id === old._id)).toEqual(old);
    expect(after.payments).toEqual(before.payments); expect(after.bookings).toEqual(before.bookings); expect(after.emails).toEqual(before.emails);
    await page.waitForLoadState('networkidle');
    await page.goto(`/admin/payment-requests/${saved._id}/edit`); await page.reload();
    await expect(client).toHaveValue(/Anna/);
    await expect(page.getByPlaceholder('Search retreat by name or location')).toHaveValue('February call retreat - Synthetic location');
    expect((await snapshot()).requests).toEqual(after.requests);
    await page.screenshot({path:info.outputPath('saved-call-request.png'),fullPage:true});
  } finally { await page.unrouteAll({behavior:'wait'}); }
});
