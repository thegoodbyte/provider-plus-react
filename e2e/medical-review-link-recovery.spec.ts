import { test, expect } from "@playwright/test";
import path from "node:path";

test("expired EKG link requires independent sign-in to the assigned pending queue", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90000);
  const root = path.resolve(process.env.TEST_API_CHECKOUT || "../api");
  const f = await require(
    path.join(root, "test/medical-advisor-handoff.fixture.cjs"),
  ).createFixture();
  try {
    const { alpha, beta, token, linkId } = f.ids;
    // The isolated handoff fixture issues its role-specific JWTs to user 901.
    const advisor = f.oid(901);
    await f.models.User.collection.insertOne({
      _id: advisor,
      firstName: "Test",
      lastName: "Reviewer",
      role: "medical_advisor",
      email: "advisor901@example.invalid",
      isActive: true,
    });
    await f.models.MedicalReviewRequest.updateOne(
      { _id: alpha._id },
      {
        $set: {
          status: "pending",
          assignedToUserId: advisor,
          requestType: "ekg_review",
          reviewMethod: "review_link",
        },
      },
    );
    await f.models.MedicalReviewRequest.updateOne(
      { _id: beta._id },
      {
        $set: {
          status: "sent",
          assignedToUserId: advisor,
          reviewMethod: "review_link",
        },
      },
    );
    const other = await f.createRequest();
    await f.models.MedicalReviewRequest.updateOne(
      { _id: other._id },
      { $set: { status: "pending" } },
    );
    await f.models.MedicalReviewAccessLink.updateOne(
      { _id: linkId },
      { $set: { reviewerUserId: advisor, expiresAt: new Date(0) } },
    );
    const link =
      "/medical-review-quick-access/mrr-" + alpha.display_id + "/" + token;
    expect((await request.get(f.url + link + "/pending")).status()).toBe(404);
    await page.addInitScript(() => localStorage.clear());
    await page.route("**/*", async (route) => {
      const req = route.request(),
        p = new URL(req.url()).pathname;
      if (!["xhr", "fetch"].includes(req.resourceType()))
        return route.continue();
      if (p === link || p === "/medical-review-requests/queue")
        return route.fulfill({
          response: await route.fetch({ url: f.url + p }),
        });
      if (p === "/auth/login")
        return route.fulfill({
          json: {
            access_token: f.tokens.medical_advisor,
            user: {
              role: "medical_advisor",
              email: "advisor901@example.invalid",
              id: String(advisor),
            },
          },
        });
      return route.fulfill({
        json:
          p === "/environment/status"
            ? { environment: "local", production: false }
            : [],
      });
    });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      await page.goto(
        "/medical-reviews/ekg/mrr-" + alpha.display_id + "/" + token,
      );
      await expect(page.getByText("This link can't be opened")).toBeVisible();
      await expect(
        page.getByText("Synthetic Client", { exact: true }),
      ).toHaveCount(0);
      await page.screenshot({
        path: info.outputPath("expired-" + width + ".png"),
      });
      await page.getByRole("link", { name: "Open my pending reviews" }).click();
      await expect(page).toHaveURL(/\/medical\/medical-dashboard$/);
      await expect(
        page.getByText("Synthetic Client", { exact: true }),
      ).toHaveCount(0);
      await page
        .locator("input[type=email]")
        .fill("advisor901@example.invalid");
      await page.locator("input[type=password]").fill("fixture-only");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(
        page.getByText("#" + alpha.display_id, { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText("#" + beta.display_id, { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText("#" + other.display_id, { exact: true }),
      ).toHaveCount(0);
      await page.screenshot({
        path: info.outputPath("queue-" + width + ".png"),
      });
    }
    expect(
      (await f.models.MedicalReviewAccessLink.findById(linkId)).accessCount,
    ).toBe(0);
  } finally {
    await page.unrouteAll({ behavior: "wait" });
    await page.close();
    await request.dispose();
    f.app.getHttpServer().closeAllConnections();
    await f.close();
  }
});
