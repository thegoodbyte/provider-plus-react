import { test, expect } from '@playwright/test';

for (const width of [1440, 390]) {
  test(`opens the source artifact from the MRR at ${width}px`, async ({ page }, info) => {
    const artifact = { _id: 'artifact-a', display_id: 1402, title: 'Synthetic liver panel', artifactType: 'liver_panel', files: [], status: 'received' };
    const review = { _id: 'review-a', display_id: 1401, requestType: 'liver_panel_review', status: 'pending', artifactIds: [artifact] };
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/*', route => {
      const req = route.request();
      if (!['xhr', 'fetch'].includes(req.resourceType())) return route.continue();
      expect(req.method()).toBe('GET');
      const path = new URL(req.url()).pathname;
      if (path.endsWith('/workspace-index')) return route.fulfill({ json: [review] });
      if (path.endsWith('/medical-review-requests/review-a')) return route.fulfill({ json: review });
      if (path.endsWith('/medical-artifacts/artifact-a')) return route.fulfill({ json: artifact });
      return route.fulfill({ json: path === '/environment/status' ? { environment: 'local', production: false } : [] });
    });

    await page.goto('/admin/medical-review-requests?review=review-a');
    const source = page.getByRole('link', { name: 'Original artifact · Synthetic liver panel' });
    await expect(source).toBeVisible();
    await source.screenshot({ path: info.outputPath('source-link.png') });
    await source.click();
    await expect(page).toHaveURL(/\/admin\/medical-artifacts\/artifact-a$/);
    await expect(page.getByRole('heading', { name: 'Medical Artifact #1402', exact: true })).toBeVisible();
    await page.goBack();
    await expect(source).toBeVisible();

    await page.goto('/admin/medical-review-requests/review-a');
    await expect(source).toHaveAttribute('href', '/admin/medical-artifacts/artifact-a');
  });
}
