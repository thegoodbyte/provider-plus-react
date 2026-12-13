import { test, expect } from './fixtures/retreat-read-workspace';

for (const width of [1440, 390]) {
  test(`compare retreats and open a preselected payment request editor at ${width}px`, async ({ page, retreatRead }, info) => {
    const first = retreatRead.retreat;
    const second = { ...first, _id: '000000000000000000000099', name: 'February call retreat', code: 'CALL-FEB', retreatCode: 'CALL-FEB', capacity: 1, startDate: '2099-02-01', endDate: '2099-02-08' };
    const bookings = [...retreatRead.bookings, { ...retreatRead.bookings[0], _id: '000000000000000000000098', retreatId: second }];
    await page.setViewportSize({ width, height: 1000 });
    await page.route(url => ['/retreats', '/api/retreats'].includes(url.pathname), route => route.fulfill({ json: [first, second] }));
    await page.route('**/bookings', route => route.fulfill({ json: bookings }));
    await page.route('**/bookings/client/*', route => route.fulfill({ json: [retreatRead.bookings[0]] }));
    await page.route('**/room-inventory/payment-accommodation/*', route => route.fulfill({ json: {
      retreatId: second._id, options: [], rooms: [], configured: false, houseChanged: false,
      house: null, unallocatedConfirmed: 0, checkedAt: '2099-01-01T00:00:00Z',
    } }));
    let failed = true;
    const reads: string[] = [];
    await page.route('**/payment-requests?*', route => {
      expect(route.request().method()).toBe('GET');
      const id = new URL(route.request().url()).searchParams.get('retreatId');
      reads.push(id || '');
      if (id === first._id) return route.fulfill({ json: [
        { _id: 'paid-pr', display_id: 1401, status: 'paid', requestedAmount: 1000, currency: 'PLN', bookingId: retreatRead.bookings[0], clientId: retreatRead.clients[0] },
        { _id: 'open-pr', display_id: 1402, status: 'sent', requestedAmount: 1500, currency: 'PLN', clientId: retreatRead.clients[1] },
      ] });
      if (id === second._id && failed) return route.fulfill({ status: 503, json: { message: 'Synthetic list failure' } });
      expect(id).toBe(second._id);
      return route.fulfill({ json: [{ _id: 'second-pr', display_id: 1403, status: 'overdue', requestedAmount: 500, currency: 'EUR', clientId: retreatRead.clients[0] }] });
    });
    await page.goto('/admin/retreats?view=holistic');
    const a = page.locator('.holistic-group').filter({ has: page.getByText(first.code, { exact: true }) });
    const b = page.locator('.holistic-group').filter({ has: page.getByText(second.code, { exact: true }) });
    await expect(a).toContainText('8 places open');
    await expect(b).toContainText('Full · no places open');
    await expect(a.getByRole('link', { name: 'PR #1402' })).toBeVisible();
    await expect(a.getByRole('listitem').first()).toContainText('No booking linked');
    await expect(a.getByRole('listitem').last()).toContainText('Paid');
    await expect(b.getByRole('alert')).toContainText('Could not load');
    failed = false;
    await b.getByRole('button', { name: 'Refresh requests' }).click();
    await expect(b.getByRole('link', { name: 'PR #1403' })).toHaveAttribute('href', '/admin/payment-requests/second-pr');
    await expect(a.getByRole('link', { name: 'PR #1403' })).toHaveCount(0);
    await a.locator('header').getByRole('button').first().click();
    await expect(a.getByRole('link', { name: 'PR #1402' })).toBeVisible();
    await page.getByRole('button', { name: 'Requirements', exact: true }).click();
    await expect(a.getByRole('link', { name: 'PR #1402' })).toBeVisible();
    await expect(b.getByRole('link', { name: 'PR #1403' })).toBeVisible();
    await expect(b.getByRole('link', { name: 'Create payment request' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Dismiss loading message', exact: true }).click();
    await page.locator('.holistic-groups').screenshot({ path: info.outputPath('multi-retreat-payments.png') });
    await b.getByRole('link', { name: 'Create payment request' }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/payment-requests/new\\?retreatId=${second._id}$`));
    await expect(page.getByPlaceholder('Search retreat by name or location')).toHaveValue(`${second.name} - ${second.location}`);
    await expect(page.getByPlaceholder('Search client by display number, name, or email')).toHaveValue('');
    await page.getByPlaceholder('Search client by display number, name, or email').fill('Ewa');
    await page.getByText('Ewa Coverage', { exact: true }).click();
    await expect(page.getByText('No active booking found for this client.')).toBeVisible();
    await expect(page.getByPlaceholder('Search retreat by name or location')).toHaveValue(`${second.name} - ${second.location}`);
    expect(reads).toContain(first._id);
    expect(reads).toContain(second._id);
    expect(retreatRead.writes()).toBe(0);
  });
}
