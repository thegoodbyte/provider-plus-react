import { test, expect } from '@playwright/test';

for (const width of [1440, 390])
  test(`medical grid distinguishes missing and existing reviews at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 980 });
    const retreat = {
      _id: 'r1',
      name: 'Synthetic Retreat',
      retreatCode: 'TEST',
      status: 'scheduled',
      startDate: '2099-01-01',
      endDate: '2099-01-07',
    };
    const client = { _id: 'c1', firstName: 'Synthetic', lastName: 'Guest' };
    const responses: Record<string, unknown> = {
      '/environment/status': {
        environment: 'local',
        production: false,
        enabledJobs: [],
      },
      '/retreats/r1': retreat,
      '/retreats': [retreat],
      '/bookings/retreat/r1/with-details': [
        {
          _id: 'b1',
          bookingNumber: 1001,
          clientId: client,
          retreatId: retreat,
          status: 'confirmed',
        },
      ],
      '/medical-artifacts': [
        {
          _id: 'a1',
          display_id: 301,
          clientId: 'c1',
          bookingId: 'b1',
          retreatId: 'r1',
          artifactType: 'ekg',
          documentType: 'EKG',
          documentStage: 'entry',
          files: [{ fileName: 'sample.pdf' }],
        },
      ],
      '/medical-review-requests': [
        {
          _id: 'm1',
          display_id: 201,
          clientId: 'c1',
          requestType: 'liver_panel_review',
          status: 'pending',
        },
      ],
    };
    await page.route('**/*', (route) => {
      const req = route.request();
      if (!['xhr', 'fetch'].includes(req.resourceType()))
        return route.continue();
      if (req.method() !== 'GET') throw Error('Unexpected write');
      return route.fulfill({
        json:
          responses[new URL(req.url()).pathname.replace(/^\/api(?=\/)/, '')] ??
          [],
      });
    });
    await page.goto('/admin/retreats/r1/tracking');
    const grid = page.locator('.retreat-medical-grid');
    const create = grid
      .getByRole('link', { name: /Create MRR for/ })
      .filter({ visible: true });
    const open = grid
      .getByRole('link', { name: 'MRR #201', exact: true })
      .filter({ visible: true });
    await expect(create).toHaveAttribute(
      'href',
      '/admin/medical-review-requests/new?artifactId=a1',
    );
    await expect(open).toHaveAttribute(
      'href',
      '/admin/medical-review-requests/m1',
    );
    await expect(create).toHaveCSS('background-color', 'rgb(252, 211, 77)');
    await expect(open).toHaveCSS('background-color', 'rgb(219, 234, 254)');
    await create.focus();
    await expect(create).toBeFocused();
    await page.screenshot({
      path: info.outputPath('medical-grid.png'),
      fullPage: true,
    });
  });
