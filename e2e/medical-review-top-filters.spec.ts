import { test, expect } from '@playwright/test';

for (const width of [1440, 390]) {
  test(`top filters combine type, status and method at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/*', route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (!['xhr', 'fetch'].includes(request.resourceType())) return route.continue();
      expect(request.method()).toBe('GET');
      if (path.endsWith('/workspace-index')) {
        return route.fulfill({ json: [
          { _id: 'ekg1', display_id: 1001, status: 'pending', requestType: 'ekg', advisorDeliveryStatus: 'unsent', reviewMethod: 'whatsapp' },
          { _id: 'ekg2', display_id: 1002, status: 'pending', requestType: 'ekg', advisorDeliveryStatus: 'sent', reviewMethod: 'review_link', advisorAnswer: { decision: 'OK' } },
          { _id: 'liver1', display_id: 1003, status: 'pending', requestType: 'liver', reviewMethod: 'whatsapp' },
        ] });
      }
      return route.fulfill({ json: path === '/environment/status' ? { environment: 'local', production: false } : [] });
    });
    await page.goto('/admin/medical-review-requests');
    const types = page.getByRole('group', { name: 'Review types' });
    const statuses = page.getByRole('group', { name: 'Review outcomes' });
    const methods = page.getByRole('group', { name: 'Review methods' });
    await expect(page.getByText('Showing 3 · newest first')).toBeVisible();
    await types.getByRole('button', { name: 'EKG', exact: true }).click();
    await expect(statuses.getByRole('button', { name: 'Pending 2' })).toBeVisible();
    await statuses.getByRole('button', { name: 'Not sent yet 1' }).click();
    await methods.getByRole('button', { name: 'WhatsApp', exact: true }).click();
    await expect(page.getByText('Showing 1 · newest first')).toBeVisible();
    await expect(methods.getByRole('button', { name: 'WhatsApp', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(statuses.getByRole('button', { name: 'Not sent yet 1' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Showing 1 · newest first')).toBeVisible();
    await expect(statuses.getByRole('button', { name: 'Advisor replied · confirm 0' })).toBeVisible();
    await methods.getByRole('button', { name: 'Review link', exact: true }).click();
    await statuses.getByRole('button', { name: 'Advisor replied · confirm 1' }).click();
    await expect(page.getByText('Showing 1 · newest first')).toBeVisible();
    await expect(page.getByText('Advisor replied · confirm', { exact: true }).last()).toBeVisible();
    await page.reload();
    await expect(statuses.getByRole('button', { name: 'Advisor replied · confirm 1' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Showing 1 · newest first')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width < 768) {
      const target = await types.getByRole('button', { name: 'EKG', exact: true }).boundingBox();
      expect(target!.height).toBeGreaterThanOrEqual(44);
    }
    await page.locator('.mr-filter-panel').screenshot({ path: info.outputPath('filters.png') });
  });
}
