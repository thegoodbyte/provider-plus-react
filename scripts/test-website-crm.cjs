const { chromium, expect } = require('@playwright/test');
// Requires built API, loopback TEST_MONGO_URL and a locally served admin build.
const path = require('node:path');
const fixture = require(
  path.resolve(
    process.env.TEST_API_CHECKOUT,
    'test/website-content.fixture.cjs',
  ),
);
const origin = new URL(process.env.PLAYWRIGHT_BASE_URL);
if (!['localhost', '127.0.0.1'].includes(origin.hostname))
  throw Error('Use a local admin build');
const capture = (page, name) =>
  process.env.SCREENSHOT_DIR &&
  page.screenshot({
    path: path.resolve(process.env.SCREENSHOT_DIR, name + '.png'),
  });
(async () => {
  const f = await fixture();
  let browser;
  try {
    await f.app.listen(0, '127.0.0.1');
    const url = await f.app.getUrl();
    browser = await chromium.launch();
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.setDefaultTimeout(10000);
      page.on('pageerror', (e) => console.log(e.message));
      await page.addInitScript((token) => {
        localStorage.setItem('token', token);
        localStorage.setItem(
          'user',
          JSON.stringify({ role: 'admin', email: 'admin@example.invalid' }),
        );
      }, f.tokens.admin);
      await page.route('**/*', async (r) => {
        const q = r.request(),
          u = new URL(q.url());
        if (!['xhr', 'fetch'].includes(q.resourceType()))
          return u.origin === origin.origin ? r.continue() : r.abort();
        if (u.pathname.startsWith('/website-content/'))
          return r.fulfill({
            response: await r.fetch({ url: url + u.pathname }),
          });
        return r.fulfill({
          json:
            u.pathname.includes('config-summary') ||
            u.pathname.includes('permissions')
              ? {}
              : u.pathname === '/environment/status'
                ? { production: true }
                : [],
        });
      });
      await page.goto(origin.origin + '/admin/website-crm');
      const btn = (name) => page.getByRole('button', { name, exact: true });

      try {
        await expect(
          page.getByText('homepage-preparation', { exact: true }),
        ).toBeVisible();
        await capture(page, 'admin-' + width);
        await btn('Edit').click();
        const text = 'Polish message ' + width;
        await page
          .getByRole('textbox', { name: 'Message', exact: true })
          .fill(text);
        await btn('Save and publish').click();
        await expect(page.locator('article')).toContainText(text);
        await page.reload();
        await expect(page.locator('article')).toContainText(text);
        await expect(
          (
            await page.request.get(
              url + '/public/website-content/pl/homepage-preparation',
            )
          ).json(),
        ).resolves.toMatchObject({ body: text });
        await btn('CZ').click();
        await btn('New node').click();
        await page.getByLabel(/API key/).fill('example');
        await page.getByLabel('Title', { exact: true }).fill('CZ example');
        await page
          .getByRole('textbox', { name: 'Message', exact: true })
          .fill('Draft');
        await btn('Save draft').click();
        await expect(page.locator('article')).toContainText('CZ example');
        await page.reload();
        await btn('CZ').click();
        page.once('dialog', (d) => d.accept());
        await btn('Delete').click();
        await expect(page.getByText('No content yet')).toBeVisible();
        console.log(width, 'passed');
      } catch (e) {
        console.log((await page.locator('body').innerText()).slice(-800));
        await capture(page, 'admin-error');
        throw e;
      }
      await page.close();
    }
  } finally {
    await browser?.close();
    await f.close();
  }
})();
