import { test, expect } from '@playwright/test';
import path from 'node:path';
test.skip(!process.env.TEST_API_CHECKOUT || !process.env.TEST_MONGO_URL, 'Requires current production API build and disposable MongoDB');
test.describe.configure({ mode: 'serial' });
for (const width of [1440, 390]) test(`admin queue views and real bucket creation persist at ${width}px`, async ({ page, request }, info) => {
  test.setTimeout(90000);
  const api = path.resolve(process.env.TEST_API_CHECKOUT!);
  const f = await require(path.join(api, 'test/medical-review-quick-access.fixture.cjs')).createFixture({ staffHandoff: true });
  const Groups = require(path.join(api, 'dist/medical-review-requests/medical-review-groups.service')).MedicalReviewGroupsService;
  const Controller = require(path.join(api, 'dist/medical-review-requests/medical-review-requests.controller')).MedicalReviewRequestsController;
  // Wire the actual production group service into the actual authenticated controller.
  f.app.get(Controller).groupsService = new Groups(f.models.MedicalReviewGroup, f.models.MedicalReviewRequest, f.models.User, f.models.AuditLog);
  const seed = await f.seed(), writes: string[] = [];
  await f.models.MedicalReviewRequest.updateOne({ _id: seed.beta._id }, { $set: { reviewMethod: 'whatsapp', reviewChannel: 'internal' } });
  await f.models.MedicalReviewRequest.updateOne({ _id: seed.alpha._id }, { $set: { reviewMethod: 'review_link', reviewChannel: 'whatsapp' } });
  try {
    await page.setViewportSize({ width, height: 1000 });
    await page.addInitScript(token => { localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify({ role: 'admin', email: 'admin@example.invalid' })); }, f.tokens.admin);
    await page.route('**/*', async route => {
      const q = route.request(), u = new URL(q.url());
      if (!['xhr', 'fetch'].includes(q.resourceType())) return route.continue();
      if (u.pathname.startsWith('/medical-review-requests')) {
        if (q.method() !== 'GET') writes.push(q.method() + ' ' + u.pathname);
        return route.fulfill({ response: await route.fetch({ url: f.url + u.pathname + u.search }) });
      }
      if (u.pathname === '/users') return route.fulfill({ json: await f.models.User.find().lean() });
      if (u.pathname === '/clients') return route.fulfill({ json: await f.models.Client.find().lean() });
      expect(q.method()).toBe('GET');
      return route.fulfill({ json: u.pathname === '/environment/status' ? { environment: 'local', production: false } : [] });
    });
    await page.goto('/admin/medical-review-requests');
    const views = () => page.getByRole('group', { name: 'Medical review views' });
    await views().getByRole('button', { name: 'Grouped', exact: true }).click();
    await expect(page).toHaveURL(/queue=grouped/);
    await expect(page.getByText('Grouped reviews', { exact: true })).toBeVisible();
    await page.reload();
    await expect(views().getByRole('button', { name: 'Grouped', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await views().getByRole('button', { name: 'WhatsApp handled', exact: true }).click();
    await expect(page).toHaveURL(/queue=whatsapp/);
    await expect(views().getByRole('button', { name: 'WhatsApp handled', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: '#' + seed.beta.display_id, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '#' + seed.alpha.display_id, exact: true })).toHaveCount(0);
    await views().getByRole('button', { name: 'All', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Medical reviews', exact: true })).toBeVisible();
    expect(writes).toHaveLength(0);
    await page.getByRole('button', { name: 'Create bucket', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Create Grouped Review Link' })).toBeVisible();
    const modal = page.locator('.fixed').filter({ has: page.getByRole('heading', { name: 'Create Grouped Review Link' }) }).last();
    await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    expect(await f.models.MedicalReviewGroup.countDocuments()).toBe(0);
    const create = async (title: string) => {
      await page.goto('/admin/medical-review-requests');
      await page.getByRole('button', { name: 'Create bucket', exact: true }).click();
      await page.getByLabel('Title', { exact: true }).fill(title);
      await page.getByLabel(/^Group type/).selectOption('custom');
      await page.getByLabel(/^Medical advisor/).selectOption(String(f.advisorId));
      await page.getByLabel(/^Packet end date/).fill('2099-12-31');
      await page.getByRole('button', { name: 'Create Link', exact: true }).click();
      await expect(page).toHaveURL(/\/admin\/medical-review-groups\//);
      await page.reload();
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
      return await f.models.MedicalReviewGroup.findOne({ title }).lean();
    };
    const alpha = await create('Synthetic bucket A'), beta = await create('Synthetic bucket B');
    expect(String(alpha._id)).not.toBe(String(beta._id));
    await page.goto('/admin/medical-review-groups/' + alpha._id);
    await page.getByRole('button', { name: 'Add MRR to packet', exact: true }).click();
    await page.getByRole('checkbox').filter({ visible: true }).first().check();
    await page.getByRole('button', { name: 'Add 1 request', exact: true }).click();
    await expect.poll(async () => (await f.models.MedicalReviewGroup.findById(alpha._id).lean()).reviewRequestIds.length).toBe(1);
    await page.reload();
    const attached = (await f.models.MedicalReviewGroup.findById(alpha._id).lean()).reviewRequestIds[0];
    expect(String((await f.models.MedicalReviewRequest.findById(attached).lean()).medicalReviewGroupId)).toBe(String(alpha._id));
    const retry = await request.post(f.url + '/medical-review-requests/groups/' + alpha._id + '/requests', {
      headers: { Authorization: 'Bearer ' + f.tokens.admin }, data: { reviewRequestIds: [String(attached)] },
    });
    expect(retry.status()).toBe(201);
    expect((await f.models.MedicalReviewGroup.findById(alpha._id).lean()).reviewRequestIds).toHaveLength(1);
    expect((await f.models.MedicalReviewGroup.findById(beta._id).lean()).reviewRequestIds).toHaveLength(0);
    expect((await f.models.MedicalReviewRequest.findById(seed.alpha._id).lean()).status).toBe('not_sent');
    const denied = await request.post(f.url + '/medical-review-requests/groups', { headers: { Authorization: 'Bearer ' + f.tokens.medical_advisor }, data: { title: 'Denied', groupType: 'custom', endDate: '2099-12-31', reviewerUserId: String(f.advisorId) } });
    expect(denied.status()).toBe(403);
    expect(await f.models.MedicalReviewGroup.countDocuments()).toBe(2);
    await page.goto('/admin/medical-review-requests?queue=grouped');
    await page.screenshot({ path: info.outputPath('grouped-buckets.png'), fullPage: true });
  } finally {
    await page.unrouteAll({ behavior: 'wait' }); await page.close(); f.app.getHttpServer().closeIdleConnections?.(); await f.close();
  }
});
