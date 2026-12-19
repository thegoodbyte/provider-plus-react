import { test, expect } from "@playwright/test";
import fs from "node:fs";
const file = process.env.REQUEST_BOOKING_STATE_FIXTURE;
test.skip(!file, "Requires real request-booking-state API/Mongo fixture");
test.describe.configure({ mode: "serial" });
for (const width of [390, 834, 1440])
  test(
    "duplicate invoice is visible and correctable at " + width,
    async ({ page, request }, info) => {
      const f = JSON.parse(fs.readFileSync(file!, "utf8"));
      expect(
        (await request.post(f.url + "/fixture/unbooked-client-reset")).ok(),
      ).toBe(true);
      const snapshot = async () =>
        await (await request.get(f.url + "/fixture/edit-snapshot")).json();
      const initial = await snapshot(),
        writes: string[] = [];
      await page.setViewportSize({ width, height: width === 390 ? 844 : 950 });
      await page.addInitScript((token) => {
        localStorage.setItem("token", token);
        localStorage.setItem(
          "user",
          JSON.stringify({ role: "admin", email: "synthetic@example.invalid" }),
        );
      }, f.tokens.admin);
      await page.route("**/*", async (r) => {
        const q = r.request(),
          u = new URL(q.url()),
          p = u.pathname;
        if (!["xhr", "fetch"].includes(q.resourceType())) return r.continue();
        if (q.method() !== "GET") writes.push(q.method() + " " + p);
        if (/^\/(payment-requests|clients|bookings|retreats)(\/|$)/.test(p)) {
          return r.fulfill({
            response: await r.fetch({ url: f.url + p + u.search }),
          });
        }
        return r.fulfill({
          json:
            p === "/payment-request-types"
              ? ["deposit", "balance", "payment"].map((key) => ({
                  key,
                  label: key,
                  active: true,
                  system: true,
                }))
              : p.includes("accommodation")
                ? { options: [], rooms: [], configured: false }
                : p.includes("settings") ||
                    p.includes("permissions") ||
                    p.includes("environment")
                  ? {}
                  : [],
        });
      });
      await page.goto("/admin/payment-requests/new");
      const invoice = page.getByLabel("Invoice Number", { exact: true }),
        save = page.getByRole("button", {
          name: "Create Request",
          exact: true,
        });
      await expect(invoice).not.toHaveValue("");
      for (const [match, term] of [
        [/Search client by/, "1311"],
        [/Search retreat/, ""],
      ] as const) {
        const input = page.getByPlaceholder(match);
        await input.click();
        if (term) await input.fill(term);
        await input.press("ArrowDown");
        await input.press("Enter");
      }
      await invoice.fill("3100");
      await page.locator("#fullPriceQuote").fill("2500");
      const amount = page.locator("#requestedAmount"),
        due = page.locator("#dueDate");
      await amount.fill("975");
      await due.fill("2031-02-28");
      await save.click();
      const alert = page
        .getByRole("alert")
        .filter({ hasText: /Invoice number 3100 already exists/ });
      await expect(invoice).toBeFocused();
      await expect(invoice).toHaveAccessibleDescription(
        /Invoice number 3100 already exists/,
      );
      await expect(invoice).toHaveAttribute("aria-invalid", "true");
      await expect(invoice).toBeInViewport({ ratio: 1 });
      await expect(alert).toBeInViewport({ ratio: 1 });
      const box = (await invoice.boundingBox())!,
        error = (await alert.boundingBox())!;
      expect(Math.abs(error.y - box.y - box.height)).toBeLessThan(20);
      await page.screenshot({ path: info.outputPath("duplicate.png") });
      expect(writes).toEqual([]);
      expect(await snapshot()).toEqual(initial);
      await invoice.fill("NEW-" + width);
      await expect(alert).toHaveCount(0);
      await expect(invoice).toHaveAttribute("aria-invalid", "false");
      await expect(amount).toHaveValue("975");
      await expect(due).toHaveValue("2031-02-28");
      await save.click();
      await expect(page).toHaveURL(/payment-requests$/);
      const after = await snapshot();
      expect(after.requests).toHaveLength(initial.requests.length + 1);
      for (const original of initial.requests)
        expect(after.requests.find((x: any) => x._id === original._id)).toEqual(
          original,
        );
      for (const key of ["payments", "emails", "bookings"])
        expect(after[key]).toEqual(initial[key]);
      expect(writes).toEqual(["POST /payment-requests"]);
      const created = after.requests.find(
        (x: any) => x.invoiceNumber === "NEW-" + width,
      );
      await page.goto("/admin/payment-requests/" + created._id + "/edit");
      await expect(invoice).toHaveValue("NEW-" + width);
      await page.reload();
      await expect(amount).toHaveValue("975");
      await expect(due).toHaveValue("2031-02-28");
    },
  );
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "wait" });
});
