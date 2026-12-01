import { test, expect } from './fixtures/retreat-read-workspace';

for (const width of [1440, 390]) {
  test(`retreat tabs show open first requests and paid booking history at ${width}px`, async ({ page, retreatRead }, info) => {
    const { retreat, bookings } = retreatRead;
    await page.setViewportSize({ width, height: 900 });
    let reads = 0;
    let updated = false;
    await page.route('**/payment-requests?*', route => {
      const request = route.request();
      expect(request.method()).toBe('GET');
      expect(new URL(request.url()).searchParams.get('retreatId')).toBe(retreat._id);
      reads++;
      return route.fulfill({ json: [
        { _id: 'paid-request', display_id: 1401, status: 'paid', requestedAmount: 1000, currency: 'PLN',
          bookingId: bookings[0], clientId: bookings[0].clientId },
        { _id: 'open-request', display_id: 1402, status: updated ? 'overdue' : 'sent', requestedAmount: 1500, currency: 'PLN',
          clientId: { firstName: 'New', lastName: 'Guest' } },
      ] });
    });
    await page.goto('/admin/retreats/' + retreat._id);
    await page.getByRole('tab', { name: 'Retreat Readiness', exact: true }).click();
    const panel = page.getByRole('region', { name: 'Retreat payment requests' });
    const rows = panel.getByRole('listitem');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('Awaiting payment');
    await expect(rows.nth(0)).toContainText('New Guest');
    await expect(rows.nth(0)).toContainText('No booking linked');
    await expect(rows.nth(0).getByRole('link')).toHaveAttribute('href', '/admin/payment-requests/open-request');
    await expect(rows.nth(1)).toContainText('Paid');
    await expect(rows.nth(1)).toContainText('Booking #2836');
    await page.getByRole('tab', { name: 'Payments', exact: true }).click();
    await expect(panel).toBeVisible();
    const readsBeforeRefresh = reads;
    updated = true;
    await panel.getByRole('button', { name: 'Refresh requests' }).click();
    await expect(rows.nth(0)).toContainText('Overdue');
    expect(reads).toBeGreaterThan(readsBeforeRefresh);
    await expect(rows).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await panel.screenshot({ path: info.outputPath('payment-requests.png') });
  });
}
