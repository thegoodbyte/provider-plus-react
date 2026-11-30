import { test, expect } from "@playwright/test";
import fs from "node:fs";
const fixturePath = process.env.MEDICAL_WORK_FIXTURE;
const f: any = fixturePath
  ? JSON.parse(fs.readFileSync(fixturePath, "utf8"))
  : {};
test.skip(!fixturePath, "Requires disposable medical-work fixture");
test.describe.configure({ mode: "serial" });
const oid = (n: number) => n.toString(16).padStart(24, "0");
for (const width of [1440, 390])
  test(`complete persisted medical A/B/C at ${width}px`, async ({
    page,
    request,
  }) => {
    await request.post(f.url + "/fixture/reset");
    await page.setViewportSize({ width, height: 980 });
    await page.addInitScript((token) => {
      localStorage.setItem("token", token);
      localStorage.setItem(
        "user",
        JSON.stringify({
          id: "000000000000000000000385",
          email: "admin@example.invalid",
          role: "admin",
          firstName: "Synthetic",
        }),
      );
    }, f.tokens.admin);
    await page.route("**/*", async (route) => {
      const req = route.request();
      if (!["xhr", "fetch"].includes(req.resourceType()))
        return route.continue();
      const url = new URL(req.url());
      if (
        url.pathname.startsWith("/work-modes") ||
        url.pathname.startsWith("/medical-review-requests")
      ) {
        const response = await route.fetch({
          url: f.url + url.pathname + url.search,
        });
        return route.fulfill({ response });
      }
      if (url.pathname === "/environment/status")
        return route.fulfill({
          json: { environment: "local", production: false, enabledJobs: [] },
        });
      return route.fulfill({ json: [] });
    });
    const snapshot = async () =>
      await (await request.get(f.url + "/fixture/snapshot")).json();
    const count = (label: string) =>
      page
        .locator(".wm-counts div")
        .filter({ has: page.locator("dt", { hasText: label }) })
        .locator("dd");
    await page.goto("/admin/work-modes");
    await expect(
      page.getByRole("heading", { name: "Current queues" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Enter focused navigation" })
      .click();
    await page
      .getByRole("checkbox", { name: "Select Artifact #8001", exact: true })
      .check();
    await page
      .getByRole("checkbox", { name: "Select Artifact #8002", exact: true })
      .check();
    await page.getByRole("button", { name: "Start selected (2)" }).click();
    await expect(
      page.getByRole("heading", { name: "Current item · Artifact #8001" }),
    ).toBeVisible();
    await expect(page.getByText(/Booking #2836/)).toBeVisible();
    await page
      .getByLabel("Assigned medical advisor", { exact: true })
      .selectOption(f.advisorId);
    await page
      .getByRole("button", { name: "Create or reuse MRR", exact: true })
      .click();
    await expect(count("Completed by you")).toHaveText("1");
    await expect(
      page.getByRole("heading", { name: "Current item · Artifact #8002" }),
    ).toBeVisible();
    await page
      .getByLabel("Existing pending MRR", { exact: true })
      .selectOption(f.existingRequestId);
    await page
      .getByRole("button", { name: "Attach artifact to selected MRR" })
      .click();
    await expect(count("Completed by you")).toHaveText("2");
    await page.reload();
    await expect(count("Completed by you")).toHaveText("2");
    let snap = await snapshot();
    const review = snap.requests.find((r: any) =>
      (r.artifactIds || []).includes(oid(1)),
    );
    expect(review).toBeTruthy();
    expect(
      snap.requests.filter((r: any) => (r.artifactIds || []).includes(oid(2))),
    ).toHaveLength(1);
    await page
      .getByRole("checkbox", {
        name: `B · Review #${review.display_id}`,
        exact: true,
      })
      .check();
    await page
      .getByRole("button", { name: "Add selected arrivals (1)" })
      .click();
    await page.getByRole("button", { name: /^B\. Send to advisors/ }).click();
    await expect(
      page.getByRole("button", { name: "Download review documents" }),
    ).toBeVisible();
    await request.post(f.url + "/fixture/fail-download");
    await page
      .getByRole("button", { name: "Download review documents" })
      .click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Nothing has been marked sent" }),
    ).toBeVisible();
    await expect(count("Completed by you")).toHaveText("2");
    const download = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download review documents" })
      .click();
    const file = await download;
    expect(
      fs
        .readFileSync((await file.path())!)
        .subarray(0, 2)
        .toString(),
    ).toBe("PK");
    snap = await snapshot();
    expect(snap.requests.find((r: any) => r._id === review._id).status).toBe(
      "not_sent",
    );
    expect(
      snap.requests.find((r: any) => r._id === review._id).whatsappSentAt,
    ).toBeFalsy();
    await page.reload();
    await expect(count("Remaining")).toHaveText("1");
    await page
      .getByRole("button", { name: "Record sent via WhatsApp" })
      .click();
    await page.getByLabel("Date sent", { exact: true }).fill("2026-10-18");
    await page
      .getByRole("button", { name: "Record sent", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(count("Completed by you")).toHaveText("3");
    await page.reload();
    await expect(count("Completed by you")).toHaveText("3");
    await page.getByRole("button", { name: /Continue to step C/ }).click();
    await page
      .getByRole("button", {
        name: `Add to batch and record reply for Review #${review.display_id}`,
        exact: true,
      })
      .click();
    await expect(count("Waiting")).toHaveText("1");
    await page
      .getByRole("button", { name: "Record advisor reply", exact: true })
      .click();
    await page.getByLabel("Date answered", { exact: true }).fill("2026-10-19");
    await page
      .getByLabel("Advisor result", { exact: true })
      .selectOption("more_info_needed");
    await page
      .getByRole("textbox", { name: "What did the advisor say?", exact: true })
      .fill("Synthetic advisor requested a clearer EKG");
    await page
      .getByRole("textbox", {
        name: "Reason for recording on behalf of the advisor",
        exact: true,
      })
      .fill("Transcribed the actual WhatsApp response");
    await page.getByLabel("Follow-up required", { exact: true }).check();
    await request.post(f.url + "/fixture/fail-save");
    await page
      .getByRole("button", { name: "Save advisor reply", exact: true })
      .click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Save could not be confirmed" }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", {
        name: "What did the advisor say?",
        exact: true,
      }),
    ).toHaveValue("Synthetic advisor requested a clearer EKG");
    await expect(count("Completed by you")).toHaveText("3");
    await page
      .getByRole("button", { name: "Save advisor reply", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(count("Completed by you")).toHaveText("4");
    await expect(count("Waiting")).toHaveText("0");
    await page.reload();
    await expect(count("Completed by you")).toHaveText("4");
    snap = await snapshot();
    const final = snap.requests.find((r: any) => r._id === review._id);
    expect(final.status).toBe("needs_resubmission");
    expect(final.whatsappStatus).toBe("responded");
    expect(final.followUpRequired).toBe(true);
    expect(final.decisionHistory).toHaveLength(1);
    expect(final.decisionHistory[0].onBehalfOfUserId).toBe(f.advisorId);
    expect(snap.notifications).toEqual(["client-decision"]);
    expect(JSON.stringify(snap.sessions)).not.toContain(
      "Synthetic advisor requested a clearer EKG",
    );
    await expect(
      page.getByRole("heading", { name: "Saved medical actions" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Open the saved review for the advisor’s result and any required follow-up.",
      ),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page
      .locator("#workspace-content")
      .evaluate((el) => el.scrollTo(0, 0));
    await page.screenshot({
      path: `../ppvc-836-validation/medical-${width}.png`,
      fullPage: true,
    });
    const exit = page.getByRole("button", { name: "Exit work mode" });
    await exit.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Active work mode")).toHaveCount(0);
  });

// Drain real API proxy requests before Playwright disposes its HTTP context.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "wait" });
});
