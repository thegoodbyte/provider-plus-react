import { test, expect } from "@playwright/test";
import fs from "node:fs";
const file = process.env.PAID_BOOKING_FIXTURE;
const f = file ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
test.skip(
  !file,
  "Use scripts/run-paid-request-booking-e2e.cjs for the required no-skip real Mongo/API journey.",
);
test.describe.configure({ mode: "serial" });
// This real API/Mongo journey includes two bookings, multiple page loads and teardown.
test.setTimeout(90_000);
test.use({ timezoneId: "America/Los_Angeles" });
for (const width of [1440, 390])
  for (const entry of ["request", "scratchpad"])
    test(`${entry} prefills and persists retreat dates at ${width}px`, async ({
      page,
      request,
    }) => {
      const reset = await request.post(f.url + "/fixture/paid-reset");
      expect(reset.ok()).toBe(true);
      const { ids } = await reset.json();
      const snapshot = async () =>
        (await request.get(f.url + "/fixture/edit-snapshot")).json();
      const before = await snapshot();
      await page.setViewportSize({ width, height: 1000 });
      await page.addInitScript((token) => {
        localStorage.setItem("token", token);
        localStorage.setItem(
          "user",
          JSON.stringify({ role: "admin", email: "synthetic@example.invalid" }),
        );
      }, f.tokens.admin);
      const writes: string[] = [];
      const goto = async (url: string) => {
        // Finish current proxy reads before replacing their document/context.
        if (page.url() !== "about:blank")
          await page.waitForLoadState("networkidle");
        await page.goto(url);
      };
      await page.route("**/*", async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (!["xhr", "fetch"].includes(req.resourceType()))
          return route.continue();
        if (req.method() !== "GET")
          writes.push(req.method() + " " + url.pathname);
        if (
          url.pathname.startsWith("/payment-scratchpad") ||
          url.pathname.startsWith("/payment-requests") ||
          url.pathname === "/bookings" ||
          /^\/bookings\/[a-f\d]{24}$/.test(url.pathname) ||
          url.pathname === "/bookings/next-booking-number" ||
          url.pathname === "/bookings/booking-number-available" ||
          url.pathname === "/clients" ||
          url.pathname === "/clients/booking-options" ||
          /^\/clients\/[a-f\d]{24}$/.test(url.pathname) ||
          url.pathname === "/retreats" ||
          /^\/retreats\/[a-f\d]{24}$/.test(url.pathname)
        ) {
          const response = await route.fetch({
            url: f.url + url.pathname + url.search,
          });
          try {
            return await route.fulfill({ response });
          } catch (error) {
            console.error(
              "BOOKING_PROXY_DIAGNOSTIC",
              JSON.stringify({
                url: url.pathname,
                method: req.method(),
                failure: req.failure(),
                pageClosed: page.isClosed(),
              }),
            );
            throw error;
          }
        }
        if (req.method() !== "GET") return route.abort();
        if (url.pathname === "/room-inventory/options")
          return route.fulfill({
            json: [
              {
                key: "shared",
                legacyRoomType: "shared",
                labels: { en: "Shared room" },
                occupancy: "shared",
                active: true,
              },
              {
                key: "private",
                legacyRoomType: "private",
                labels: { en: "Private room" },
                occupancy: "private",
                active: true,
              },
            ],
          });
        if (url.pathname === "/environment/status")
          return route.fulfill({
            json: { environment: "local", production: false, enabledJobs: [] },
          });
        if (
          url.pathname.includes("config-summary") ||
          url.pathname.includes("settings")
        )
          return route.fulfill({ json: {} });
        return route.fulfill({ json: [] });
      });
      await goto("/admin/payments/scratchpad/" + ids.receipts[0] + "?match=1");
      await expect(
        page.getByRole("button", { name: "Confirm payment from scratchpad" }),
      ).toBeEnabled();
      await page
        .getByRole("button", { name: "Confirm payment from scratchpad" })
        .click();
      const next = page.getByRole("region", { name: "Next booking step" });
      await expect(next).toBeVisible();
      await expect(
        next.getByRole("link", { name: "Create booking", exact: true }),
      ).toBeVisible();
      await expect(page).toHaveURL(
        new RegExp("/scratchpad/" + ids.receipts[0]),
      );
      let saved = await snapshot();
      expect(saved.bookings).toHaveLength(0);
      expect(saved.payments).toHaveLength(before.payments.length + 1);
      expect(saved.requests).toHaveLength(before.requests.length);
      await page.waitForLoadState("networkidle");
      await page.reload();
      await expect(
        next.getByRole("link", { name: "Create booking", exact: true }),
      ).toBeVisible();
      await next.screenshot({
        path: `${process.env.PAID_BOOKING_ARTIFACT_DIR || "test-results"}/next-${width}.png`,
      });
      if (entry === "request") {
        await goto("/admin/payment-requests/" + ids.requests[0]);
        await page
          .getByRole("link", { name: "Create booking", exact: true })
          .click();
      } else
        await next
          .getByRole("link", { name: "Create booking", exact: true })
          .click();
      await expect(page).toHaveURL(/\/bookings\/new\?/);
      expect(new URL(page.url()).searchParams.has("paymentPlanEnabled")).toBe(
        false,
      );
      expect(new URL(page.url()).searchParams.get("totalAmount")).toBe("2500");
      expect(new URL(page.url()).searchParams.has("amountPaid")).toBe(false);
      await expect(
        page.getByRole("button", { name: /^Add booking$/i, exact: true }),
      ).toBeVisible();
      await expect(page.getByLabel("Arrival", { exact: true })).toHaveValue(
        "2099-01-01T00:00",
      );
      await expect(page.getByLabel("Departure", { exact: true })).toHaveValue(
        "2099-01-07T00:00",
      );
      const expectedDates = await page.evaluate(() => ({
        start: new Date("2099-01-01T00:00").toISOString(),
        end: new Date("2099-01-07T00:00").toISOString(),
      }));
      await page.getByRole("button",{name:"Change dates",exact:true}).click();
      await page
        .getByLabel("Arrival", { exact: true })
        .evaluate((element) =>
          element.scrollIntoView({ block: "center", behavior: "instant" }),
        );
      await page.screenshot({
        path: `${process.env.PAID_BOOKING_ARTIFACT_DIR || "test-results"}/dates-${entry}-${width}.png`,
      });
      await page.waitForLoadState("networkidle");
      const room = page.getByRole("radio", { name: /^Shared room/ });
      await expect(room).toBeChecked();
      if (width === 390) await page.getByRole("radio", {name:/^Private room/}).check();
      await page
        .getByRole("button", { name: /^Add booking$/i, exact: true })
        .click();
      await expect.poll(async () => (await snapshot()).bookings.length).toBe(1);
      await expect(page).toHaveURL(/bookings\/[a-f\d]{24}$/);
      saved = await snapshot();
      let booking = saved.bookings[0];
      await expect(
        page.getByRole("heading", {
          name: `Booking #${booking.bookingNumber}`,
          exact: true,
        }),
      ).toBeVisible();
      expect(booking.roomType).toBe(width === 390 ? "private" : "shared");
      expect(booking.totalAmount).toBe(2500);
      expect(booking.checkInDate).toBe(expectedDates.start);
      expect(booking.checkOutDate).toBe(expectedDates.end);
      const persisted = await (
        await request.get(f.url + "/bookings/" + booking._id)
      ).json();
      expect(persisted.checkInDate).toBe(expectedDates.start);
      expect(persisted.checkOutDate).toBe(expectedDates.end);
      expect(booking.amountPaid).toBe(1000);
      expect(booking.paymentPlanEnabled).toBe(true);
      await expect
        .poll(async () => (await snapshot()).requests.length)
        .toBe(before.requests.length + 1);
      saved = await snapshot();
      booking = saved.bookings.find((b: any) => b._id === booking._id);
      const balance = saved.requests.find(
        (r: any) => r.requestType === "balance",
      );
      expect(balance.bookingId).toBe(booking._id);
      expect(balance.requestedAmount).toBe(1500);
      expect(saved.payments).toHaveLength(before.payments.length + 1);
      expect(
        saved.requests.find((r: any) => r._id === ids.requests[0]).bookingId,
      ).toBe(booking._id);
      expect(
        saved.payments
          .filter((p: any) => p.paymentRequestId === ids.requests[0])
          .every((p: any) => p.bookingId === booking._id),
      ).toBe(true);
      expect(saved.emails).toEqual([]);
      await expect(page).toHaveURL(
        new RegExp("/bookings/" + booking._id + "$"),
      );
      await goto("/admin/payments/scratchpad/" + ids.receipts[0]);
      await expect(
        next.getByRole("link", { name: "Open booking", exact: true }),
      ).toHaveAttribute("href", "/admin/bookings/" + booking._id);
      await expect(
        next.getByRole("link", { name: "Create booking", exact: true }),
      ).toHaveCount(0);
      await next.screenshot({
        path: `${process.env.PAID_BOOKING_ARTIFACT_DIR || "test-results"}/linked-${width}.png`,
      });
      // A sibling booking must retain its independent stay and not rewrite the first.
      const siblingQuery = new URLSearchParams({
        clientId: ids.clients[1],
        retreatId: ids.retreat,
        paymentRequestId: ids.requests[1],
        currency: "PLN",
        totalAmount: "2500",
        paymentPlanEnabled: "false",
      });
      await goto("/admin/bookings/new?" + siblingQuery);
      await expect(page.getByLabel("Arrival", { exact: true })).toHaveValue(
        "2099-01-01T00:00",
      );
      await page.locator('input[type="number"][value="9500"]').fill("9501");
      await page.getByRole("button",{name:"Change dates",exact:true}).click();
      await page
        .getByLabel("Departure", { exact: true })
        .fill("2099-01-08T10:00");
      await expect(
        page.getByRole("radio", { name: /^Shared room/ }),
      ).toBeChecked();
      await page
        .getByRole("button", { name: /^Add booking$/i, exact: true })
        .click();
      await expect.poll(async () => (await snapshot()).bookings.length).toBe(2);
      const siblings = await snapshot();
      expect(siblings.bookings.find((b: any) => b._id === booking._id)).toEqual(
        booking,
      );
      expect(
        siblings.bookings.find((b: any) => b.clientId === ids.clients[1])
          .checkOutDate,
      ).toBe(
        await page.evaluate(() => new Date("2099-01-08T10:00").toISOString()),
      );
      expect(siblings.payments.length).toBe(saved.payments.length);
      expect(siblings.emails).toEqual([]);
      expect(writes.filter((v) => v === "POST /bookings")).toHaveLength(2);
      expect(writes.filter((v) => /^POST \/payments/.test(v))).toHaveLength(0);
      await expect(page).toHaveURL(/bookings\/[a-f\d]{24}$/);
      await page.waitForLoadState("networkidle");
    });

// Drain real API proxy requests before Playwright disposes its HTTP context.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "wait" });
  await page.close();
});
