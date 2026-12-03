import { test, expect } from '@playwright/test';
import path from 'node:path';

for (const width of [1440, 390]) test(`future retreats filter combines, reloads and spans queue views at ${width}px`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 1000 });
  await page.clock.setFixedTime(new Date('2026-12-03T11:00:00Z'));
  let rescheduled = false;
  const client = { _id: 'client', firstName: 'Synthetic', lastName: 'Client', display_id: 330 };
  const retreats = () => [
    { _id: 'past', code: 'PAST', endDate: rescheduled ? '2027-01-01' : '2026-12-02' },
    { _id: 'future', code: 'FUTURE', startDate: '2027-01-01', endDate: '2027-01-08' },
    { _id: 'today', code: 'TODAY', startDate: '2026-12-01', endDate: '2026-12-03T00:00:00Z' },
  ];
  const rows = () => [...retreats(), undefined].map((retreat, i) => ({ _id: 'r' + i, display_id: 8100 + i, clientId: client,
    retreatId: retreat, requestType: 'ekg', status: 'not_sent', reviewMethod: 'whatsapp', reviewChannel: 'whatsapp',
    createdAt: i === 1 ? '2020-01-01' : '2026-12-03' }));
  await page.route('**/*', route => {
    const q = route.request(), p = new URL(q.url()).pathname;
    if (!['xhr', 'fetch'].includes(q.resourceType())) return route.continue();
    expect(q.method()).toBe('GET');
    if (p.endsWith('/workspace-index') || p === '/medical-review-requests') return route.fulfill({ json: rows() });
    if (p === '/medical-review-requests/groups') return route.fulfill({ json: retreats().map((retreat, i) => ({ _id: 'g' + i, title: retreat.code + ' bucket', groupType: 'retreat', retreatId: retreat, endDate: '2099-12-31', reviewRequestIds: ['r' + i], requests: [rows()[i]] })) });
    if (p === '/clients') return route.fulfill({ json: [client] });
    if (p === '/retreats') return route.fulfill({ json: retreats() });
    return route.fulfill({ json: p === '/environment/status' ? { environment: 'local', production: false } : [] });
  });
  await page.goto('/admin/medical-review-requests');
  const checkbox = () => page.getByRole('checkbox', { name: 'Future retreats only' });
  const row = (id: number) => page.getByRole('button', { name: 'Open MRR ' + id, exact: true });
  await expect(page.getByText('Showing 4 · newest first')).toBeVisible();
  await checkbox().check();
  await expect(page).toHaveURL(/futureOnly=1/);
  await expect(page.getByText('Showing 3 · newest first')).toBeVisible();
  await expect(row(8100)).toHaveCount(0);
  await expect(row(8101)).toBeVisible();
  await expect(row(8102)).toBeVisible();
  await expect(row(8103)).toBeVisible();
  await page.getByRole('group', { name: 'Review types' }).getByRole('button', { name: 'EKG', exact: true }).click();
  await page.reload();
  await expect(checkbox()).toBeChecked();
  await expect(page.getByText('Showing 3 · newest first')).toBeVisible();
  await page.getByRole('group', { name: 'Medical review views' }).getByRole('button', { name: 'Grouped', exact: true }).click();
  await expect(checkbox()).toBeChecked();
  await expect(page.getByText('FUTURE bucket', { exact: true })).toBeVisible();
  await expect(page.getByText('PAST bucket', { exact: true })).toHaveCount(0);
  await page.getByRole('group', { name: 'Medical review views' }).getByRole('button', { name: 'WhatsApp handled', exact: true }).click();
  await expect(page.getByRole('button', { name: '#8100', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '#8101', exact: true })).toBeVisible();
  await page.getByRole('group', { name: 'Medical review views' }).getByRole('button', { name: 'All', exact: true }).click();
  await expect(checkbox()).toBeChecked();
  rescheduled = true;
  await page.reload();
  await expect(row(8100)).toBeVisible();
  await page.screenshot({ path: info.outputPath('future-filter.png'), fullPage: true });
  await checkbox().uncheck();
  await expect(page).not.toHaveURL(/futureOnly=/);
});

test('future filter uses real populated API dates and reloads after retreat rescheduling', async ({ page }) => {
  test.skip(!process.env.TEST_API_CHECKOUT || !process.env.TEST_MONGO_URL, 'Requires actual local API/Mongo fixtures');
  const api = path.resolve(process.env.TEST_API_CHECKOUT!);
  const f = await require(path.join(api, 'test/medical-review-quick-access.fixture.cjs')).createFixture({ staffHandoff: true });
  try {
    const seed = await f.seed();
    await f.models.Retreat.collection.insertOne({ _id: seed.alpha.retreatId, name: 'Synthetic dated retreat', code: 'SYN-DATED', location: 'Synthetic', capacity: 10, startDate: new Date('2020-01-01'), endDate: new Date('2020-01-08') });
    await page.addInitScript(token => { localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify({ role: 'admin', email: 'admin@example.invalid' })); }, f.tokens.admin);
    await page.route('**/*', async route => {
      const q = route.request(), u = new URL(q.url());
      if (!['xhr', 'fetch'].includes(q.resourceType())) return route.continue();
      expect(q.method()).toBe('GET');
      if (u.pathname.startsWith('/medical-review-requests')) return route.fulfill({ response: await route.fetch({ url: f.url + u.pathname + u.search }) });
      return route.fulfill({ json: u.pathname === '/environment/status' ? { environment: 'local', production: false } : [] });
    });
    await page.goto('/admin/medical-review-requests');
    await expect(page.getByText('Showing 2 · newest first')).toBeVisible();
    await page.getByRole('checkbox', { name: 'Future retreats only' }).check();
    await expect(page.getByText('Showing 0 · newest first')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Future retreats only' })).not.toBeChecked();
    await expect(page.getByText('Showing 2 · newest first')).toBeVisible();
    await page.getByRole('checkbox', { name: 'Future retreats only' }).check();
    await f.models.Retreat.updateOne({ _id: seed.alpha.retreatId }, { $set: { endDate: new Date('2099-12-31') } });
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Future retreats only' })).toBeChecked();
    await expect(page.getByText('Showing 2 · newest first')).toBeVisible();
    await f.models.Retreat.updateOne({ _id: seed.alpha.retreatId }, { $unset: { endDate: '' } });
    await page.reload();
    await expect(page.getByText('Showing 2 · newest first')).toBeVisible();
    expect(await f.models.MedicalReviewRequest.countDocuments({ status: 'not_sent' })).toBe(2);
  } finally { await page.unrouteAll({ behavior: 'wait' }); await page.close(); f.app.getHttpServer().closeIdleConnections?.(); await f.close(); }
});
