import { test, expect } from "@playwright/test";
import fs from "node:fs";
const file = process.env.MEDICAL_HANDOFF_FIXTURE,
  f = file ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
test.skip(
  !file,
  "Requires fresh real API/Mongo medical advisor fixture from coverage runner",
);
test.describe.configure({ mode: "serial" });
for (const width of [1440, 1366, 390])
  test(`medical workspace filters, B confirmation, direct and reload at ${width}px`, async ({
    page,
    request,
  }, info) => {
    test.setTimeout(90000);
    const seed = await (
      await request.post(f.url + "/fixture/workspace-seed")
    ).json();
    await page.setViewportSize({ width, height: 1000 });
    await page.addInitScript((token) => {
      localStorage.setItem("token", token);
      localStorage.setItem(
        "user",
        JSON.stringify({ role: "admin", email: "admin@example.invalid" }),
      );
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text) => {
            (window as any).__workspaceClipboard = text;
          },
        },
      });
    }, f.tokens.admin);
    await page.route("**/*", async (route) => {
      const q = route.request(),
        u = new URL(q.url());
      if (!["xhr", "fetch"].includes(q.resourceType())) return route.continue();
      // The business endpoints and all writes are actual Nest/Mongo. Stub only app-shell metadata and document storage delivery.
      if (
        u.pathname.startsWith("/medical-review-requests/") &&
        !u.pathname.endsWith("/booking-link") &&
        !u.pathname.includes("/client-messages")
      )
        return route.fulfill({
          response: await route.fetch({ url: f.url + u.pathname + u.search }),
        });
      if (
        u.pathname.startsWith("/medical-artifacts/") &&
        u.pathname.includes("/file")
      )
        return route.fulfill({
          response: await route.fetch({ url: f.url + "/fixture/artifact" }),
        });
      if (u.pathname === "/users")
        return route.fulfill({
          json: [
            {
              _id: f.advisorId,
              firstName: "Real",
              lastName: "Advisor",
              role: "medical_advisor",
              email: "advisor@example.invalid",
              isActive: true,
            },
          ],
        });
      if (u.pathname.endsWith("/booking-link"))
        return route.fulfill({ json: { bookings: [], documents: [] } });
      if (u.pathname.endsWith("/client-messages"))
        return route.fulfill({
          json: { messages: [], skippedNotifications: [] },
        });
      if (q.method() !== "GET")
        throw Error("Unexpected mutation " + u.pathname);
      return route.fulfill({
        json:
          u.pathname === "/environment/status"
            ? { environment: "local", production: false, enabledJobs: [] }
            : u.pathname.includes("config-summary") ||
                u.pathname.includes("navigation-permissions")
              ? {}
              : [],
      });
    });
    try {
      await page.goto("/admin/medical-review-requests");
      const outcomes = page.getByRole("group", { name: "Review outcomes" }),
        methods = page.getByRole("group", { name: "Review methods" });
      await expect(
        page.getByRole("heading", { name: "Medical reviews", exact: true }),
      ).toBeVisible();
      await expect(page.getByText("Showing 8 · newest first")).toBeVisible();
      await outcomes.getByRole("button", { name: /Pending/ }).click();
      await methods.getByRole("button", { name: /WhatsApp/ }).click();
      await expect(page.getByText("Showing 1 · newest first")).toBeVisible();
      await methods.getByRole("button", { name: /Review link/ }).click();
      await expect(page.getByText("Showing 0 · newest first")).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "No matching reviews" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Clear filters" }).click();
      await expect(page.getByText("Showing 8 · newest first")).toBeVisible();
      await page.screenshot({
        path: info.outputPath("queue.png"),
        fullPage: true,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page
        .getByRole("button", {
          name: "Actions for MRR " + seed.alpha.display_id,
          exact: true,
        })
        .filter({ visible: true })
        .click();
      await page
        .getByRole("menuitem", { name: "Flag for follow-up", exact: true })
        .click();
      await expect(
        page
          .getByText("Follow-up updated.", { exact: true })
          .filter({ visible: true }),
      ).toBeVisible();
      await page
        .getByRole("button", {
          name: "Actions for MRR " + seed.alpha.display_id,
          exact: true,
        })
        .filter({ visible: true })
        .click();
      await page
        .getByRole("menuitem", { name: "Send to medical advisor", exact: true })
        .click();
      const popup = page.getByRole("dialog", {
        name: "Send to medical advisor",
        exact: true,
      });
      await expect(
        popup.getByRole("button", { name: "Mark sent to advisor" }),
      ).toBeDisabled();
      await expect(
        popup.getByText("Synthetic Client · Client #330"),
      ).toBeVisible();
      await popup.getByRole("button", { name: "Close modal" }).click();
      const open = page.getByRole("button", {
        name: "Open MRR " + seed.alpha.display_id,
        exact: true,
      });
      await open.filter({ visible: true }).click();
      const detail = page.getByRole("article", {
        name: "MRR " + seed.alpha.display_id,
      });
      await expect(
        detail.getByRole("link", { name: "Client #330", exact: true }),
      ).toBeVisible();
      await expect(
        detail.getByText("Not sent yet", { exact: true }),
      ).toBeVisible();
      await detail.getByRole("button", { name: /B Review link/ }).click();
      await detail.getByRole("button", { name: "Save review method" }).click();
      await expect(
        detail.getByText("Review method saved. No message was sent."),
      ).toBeVisible();
      const handoff = detail.getByRole("region", {
        name: "Send to medical advisor",
      });
      await handoff
        .getByRole("button", { name: /Generate (another )?review link/ })
        .click();
      await handoff.getByRole("button", { name: "Copy review link" }).click();
      await expect
        .poll(() => page.evaluate(() => (window as any).__workspaceClipboard))
        .toContain("mrr-" + seed.alpha.display_id + "/");
      let state = await (
        await request.get(f.url + "/fixture/quick-state")
      ).json();
      expect(
        state.reviews.find((r: any) => r._id === seed.alpha._id)
          .advisorDeliveryStatus,
      ).not.toBe("sent");
      await handoff
        .getByRole("button", { name: "Mark sent to advisor" })
        .click();
      await expect(
        detail.getByText("Awaiting advisor", { exact: true }),
      ).toBeVisible();
      const image = detail.getByRole("img", {
        name: "result.svg",
        exact: true,
      });
      await expect(image).toBeVisible();
      await expect
        .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
      await detail
        .getByRole("combobox", { name: "Document version" })
        .selectOption("english");
      await expect(
        detail.getByRole("img", { name: "english-result.svg", exact: true }),
      ).toBeVisible();
      await detail
        .getByRole("combobox", { name: "Document version" })
        .selectOption("original");
      await expect(image).toBeVisible();
      await detail.getByRole("button", { name: "Open full screen" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Close modal" })
        .click();
      await detail.locator(".mr-detail-header").scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath("single-review.png") });
      await detail
        .getByRole("heading", { name: "Final approval" })
        .scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath("decision-controls.png") });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await request
        .post(
          f.url +
            "/medical-review-quick-access/mrr-" +
            seed.alpha.display_id +
            "/" +
            seed.token +
            "/decision",
          {
            data: {
              reviewDecision: "OK",
              reviewNotes: "Synthetic advisor result",
            },
          },
        )
        .then((r) => expect(r.status()).toBe(201));
      await page.reload();
      await expect(detail.getByText("Advisor replied · confirm")).toBeVisible();
      await expect(
        detail.getByRole("button", { name: "Save decision" }),
      ).toBeDisabled();
      state = await (await request.get(f.url + "/fixture/quick-state")).json();
      expect(
        state.reviews.find((r: any) => r._id === seed.alpha._id).reviewDecision,
      ).toBeUndefined();
      await detail.getByRole("button", { name: "Use advisor answer" }).click();
      await detail.getByRole("button", { name: "Save decision" }).click();
      await expect(detail.getByText("Final decision saved.")).toBeVisible();
      await page.reload();
      await expect(
        detail.getByText("OK", { exact: true }).first(),
      ).toBeVisible();
      await detail
        .getByRole("link", { name: "‹ Reviews", exact: true })
        .click();
      await outcomes.getByRole("button", { name: /Approved/ }).click();
      await methods.getByRole("button", { name: /Review link/ }).click();
      await expect(page.getByText("Showing 2 · newest first")).toBeVisible();
      state = await (await request.get(f.url + "/fixture/quick-state")).json();
      const row = state.reviews.find((r: any) => r._id === seed.alpha._id);
      expect(row.reviewMethod).toBe("review_link");
      expect(row.status).toBe("approved");
      expect(row.advisorAnswer.decision).toBe("OK");
      expect(row.decisionHistory).toHaveLength(1);
      expect(
        state.reviews.find((r: any) => r._id === seed.beta._id).status,
      ).toBe("sent");
      const historicalSent = state.reviews.find(
        (r: any) => r._id === seed.beta._id,
      ).advisorSentAt;
      await page.goto("/admin/medical-review-requests/" + seed.beta._id);
      const direct = page.getByRole("article", {
        name: "MRR " + seed.beta.display_id,
      });
      await direct.getByRole("button", { name: /C Direct/ }).click();
      await direct.getByRole("button", { name: "Save review method" }).click();
      await expect(
        direct.getByText("Review method saved. No message was sent."),
      ).toBeVisible();
      await direct
        .getByRole("button", { name: "OK with caution", exact: true })
        .click();
      await direct
        .getByRole("textbox", { name: "Review notes · private" })
        .fill("Synthetic direct decision");
      await direct.getByRole("button", { name: "Save decision" }).click();
      await expect(direct.getByText("Final decision saved.")).toBeVisible();
      await page.reload();
      state = await (await request.get(f.url + "/fixture/quick-state")).json();
      const directRow = state.reviews.find((r: any) => r._id === seed.beta._id);
      expect(directRow.reviewMethod).toBe("direct");
      expect(directRow.status).toBe("caution");
      expect(directRow.advisorSentAt).toBe(historicalSent);
    } finally {
      await page.unrouteAll({ behavior: "wait" });
    }
  });
