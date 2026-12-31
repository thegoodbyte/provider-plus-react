import { test, expect } from '@playwright/test';
import path from 'node:path';

for (const width of [1440, 390])
  test(
    'booking EKG assignment and unassigned review recovery at ' + width,
    async ({ page }, info) => {
      test.setTimeout(60000);
      const api = path.resolve(process.env.TEST_API_CHECKOUT || '../api');
      const f = await require(
        path.join(api, 'test/medical-advisor-handoff.fixture.cjs'),
      ).createFixture();
      try {
        const { MedicalReviewRequest: reviews, MedicalArtifact: artifacts } =
          f.models;
        const { MedicalReviewArtifactService } = require(
          path.join(
            api,
            'dist/medical-review-requests/medical-review-artifact.service',
          ),
        );
        f.domain.artifactService = new MedicalReviewArtifactService(
          reviews,
          f.models.MedicalReviewGroup,
          artifacts,
          f.models.RetreatClient,
          f.models.AuditLog,
          f.domain.s3Service,
        );
        const bookingId = String(f.oid(800));
        const { alpha, beta } = f.ids;
        const advisor = String(f.otherAdvisorId);
        const sibling = await reviews.findById(alpha._id).lean();
        await reviews.updateOne(
          { _id: beta._id },
          {
            $unset: { assignedToUserId: 1 },
            $set: { requestType: 'ekg_review' },
          },
        );
        const deliveries: string[] = [];
        f.domain.notifyAssignedMedicalUser = async (item: any) =>
          deliveries.push(String(item.assignedToUserId));
        await page.setViewportSize({ width, height: 960 });
        await page.addInitScript((token) => {
          localStorage.setItem('token', token);
          localStorage.setItem(
            'user',
            JSON.stringify({ role: 'admin', email: 'admin@example.invalid' }),
          );
        }, f.tokens.admin);
        const failures: string[] = [];
        page.on('response', (r) => {
          if (r.status() >= 400) failures.push(new URL(r.url()).pathname);
        });
        let doc: any;
        await page.route('**/*', async (route) => {
          const q = route.request(),
            u = new URL(q.url()),
            p = u.pathname;
          if (!['xhr', 'fetch'].includes(q.resourceType()))
            return route.continue();
          const json = (data: any) => route.fulfill({ json: data });
          if (p === '/users')
            return json(
              await f.models.User.find({ role: 'medical_advisor' }).lean(),
            );
          if (p === '/bookings/' + bookingId)
            return json({
              _id: bookingId,
              bookingNumber: 123,
              status: 'confirmed',
              clientId: { _id: alpha.clientId, firstName: 'Synthetic' },
              retreatId: { _id: alpha.retreatId, name: 'Synthetic retreat' },
            });
          // Supply the uploaded document without external file storage. All review
          // creation, assignment and reloads go through Nest and Mongo.
          if (p === '/medical-artifacts' && q.method() === 'POST') {
            expect(doc).toBeUndefined();
            doc = {
              ...q.postDataJSON(),
              _id: f.oid(777),
              display_id: 777,
              clientId: alpha.clientId,
              retreatId: alpha.retreatId,
              bookingId: f.oid(800),
            };
            return json(doc);
          }
          if (p === '/medical-artifacts/' + doc?._id + '/upload-files') {
            doc.files = [{ fileName: 'synthetic.pdf', s3Key: 'synthetic' }];
            await artifacts.collection.insertOne({ ...doc });
            return json({ artifact: doc });
          }
          if (p === '/medical-artifacts/booking/' + bookingId)
            return json(doc?.files ? [doc] : []);
          if (p.endsWith('/booking-link'))
            return json({ bookings: [], documents: [] });
          if (p.endsWith('/client-messages'))
            return json({ messages: [], skippedNotifications: [] });
          if (p.startsWith('/medical-review-requests'))
            return route.fulfill({
              response: await route.fetch({ url: f.url + p + u.search }),
            });
          if (q.method() !== 'GET' && !p.startsWith('/booking-flow'))
            throw Error('Unexpected mutation ' + p);
          return json(
            p === '/environment/status'
              ? { environment: 'local', production: false, enabledJobs: [] }
              : [],
          );
        });
        await page.goto('/admin/bookings/' + bookingId);
        await page.getByRole('tab', { name: 'Medical', exact: true }).click();
        await page
          .getByRole('button', { name: 'Upload file', exact: true })
          .first()
          .click();
        const modal = page.getByRole('dialog', {
          name: 'Upload medical artifact',
        });
        await modal
          .getByLabel('Files', { exact: true })
          .setInputFiles({
            name: 'synthetic.pdf',
            mimeType: 'application/pdf',
            buffer: Buffer.from('fixture'),
          });
        const upload = modal.getByRole('button', {
          name: 'Upload',
          exact: true,
        });
        await upload.click();
        await expect(
          modal.getByText(/Select an active medical advisor/),
        ).toBeVisible();
        expect(doc).toBeUndefined();
        await modal
          .getByLabel('Medical advisor (required)')
          .selectOption(advisor);
        await page.screenshot({ path: info.outputPath('upload.png') });
        await upload.click();
        await expect(modal).toHaveCount(0);
        const saved = await reviews.find({ artifactIds: f.oid(777) }).lean();
        expect(saved).toHaveLength(1);
        expect(String(saved[0].assignedToUserId)).toBe(advisor);
        expect(deliveries).toEqual([advisor]);
        await artifacts.collection.insertOne({
          ...doc,
          _id: f.oid(778),
          display_id: 778,
        });
        await reviews.updateOne(
          { _id: beta._id },
          { $set: { artifactIds: [f.oid(778)] } },
        );
        await page.goto('/admin/medical-review-requests/' + beta._id);
        await page
          .getByLabel('Medical advisor', { exact: true })
          .selectOption(advisor);
        await page.screenshot({ path: info.outputPath('assign.png') });
        await page
          .getByRole('button', { name: 'Assign advisor', exact: true })
          .click();
        const assigned = page
          .locator('.mr-metadata')
          .getByText('Other Advisor', { exact: true });
        await expect(assigned).toBeVisible();
        await page.reload();
        await expect(assigned).toBeVisible();
        await expect(
          page.getByRole('button', { name: 'Assign advisor', exact: true }),
        ).toHaveCount(0);
        expect(failures).toEqual([]);
        expect(String((await reviews.findById(beta._id)).artifactIds[0])).toBe(
          String(f.oid(778)),
        );
        expect(await reviews.findById(alpha._id).lean()).toEqual(sibling);
        expect(deliveries).toEqual([advisor]);
      } finally {
        if (!page.isClosed()) await page.unrouteAll({ behavior: 'wait' });
        await f.close();
      }
    },
  );
