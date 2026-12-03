import { test, expect } from '@playwright/test';

for (const width of [1440, 1366, 390]) {
  test(`compact review identity, documents and sent timestamps at ${width}px`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 1000 });
    const records = [
      { _id: 'liver-review', display_id: 2003, requestType: 'liver', status: 'sent', reviewMethod: 'review_link', advisorSentAt: '2026-12-02T21:23:00Z', assignedToUserId: { firstName: 'Saeeda', lastName: 'Lakhani' }, artifactIds: [{ title: 'Entry Liver Panel', artifactType: 'liver_panel', files: [{ key: 'synthetic' }] }] },
      { _id: 'med-review', display_id: 2002, requestType: 'medications', status: 'not_sent', assignedToUserId: { firstName: 'Martin', lastName: 'Halla' }, artifactIds: [{ title: 'Medication and substance intake' }] },
      { _id: 'combined-review', display_id: 2001, requestType: 'both', status: 'not_sent', artifactIds: [{ title: 'EKG and liver panel' }] },
    ];
    await page.route('**/*', route => {
      const request = route.request(), path = new URL(request.url()).pathname;
      if (!['xhr', 'fetch'].includes(request.resourceType())) return route.continue();
      expect(request.method()).toBe('GET');
      if (path.endsWith('/workspace-index')) return route.fulfill({ json: records });
      if (path.endsWith('/liver-review')) return route.fulfill({ json: records[0] });
      return route.fulfill({ json: path === '/environment/status' ? { environment: 'local', production: false } : [] });
    });
    await page.goto('/admin/medical-review-requests');
    const queue = page.locator(width < 768 ? '.mr-review-cards' : '.mr-table');
    await expect(queue.getByRole('img', { name: 'Saeeda Lakhani', exact: true })).toHaveText('SL');
    await expect(queue.getByRole('img', { name: 'Martin Halla', exact: true })).toHaveText('MH');
    await expect(queue.getByRole('img', { name: 'Unassigned', exact: true })).toBeVisible();
    const sent = queue.locator('time');
    await expect(sent).toHaveAttribute('datetime', '2026-12-02T21:23:00.000Z');
    const expected = await page.evaluate(() => {
      const date = new Date('2026-12-02T21:23:00Z'), pad = (n: number) => String(n).padStart(2, '0');
      return `${pad(date.getMonth() + 1)}.${pad(date.getDate())}.${String(date.getFullYear()).slice(-2)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    });
    expect((await sent.innerText()).replace(/\s+/g, ' ')).toBe(expected);
    const avatar = await queue.getByRole('img', { name: 'Saeeda Lakhani', exact: true }).boundingBox();
    expect(avatar!.width).toBe(avatar!.height);
    if (width >= 768) {
      const liver = queue.getByRole('button', { name: 'Open document: Entry Liver Panel', exact: true });
      await expect(liver.getByRole('img', { name: 'Liver panel', exact: true })).toBeVisible();
      await expect(liver).not.toContainText('Entry Liver Panel');
      await expect(queue.getByRole('img', { name: 'Medications', exact: true })).toBeVisible();
      const combined = queue.getByRole('button', { name: 'Open document: EKG and liver panel', exact: true });
      await expect(combined.getByRole('img')).toHaveCount(2);
      await liver.hover();
      await expect(liver).toHaveAttribute('title', 'Entry Liver Panel');
      await queue.screenshot({ path: info.outputPath('compact-grid.png') });
      await liver.click();
      await expect(page).toHaveURL(/review=liver-review/);
    } else {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await queue.screenshot({ path: info.outputPath('compact-cards.png') });
    }
  });
}
