import { test, expect } from "@playwright/test";
import path from "node:path";
import { bookingProxy } from "./fixtures/booking-proxy";

for (const width of [1440, 390])
  test(
    "returning client can request another retreat at " + width + "px",
    async ({ page, request }, info) => {
      test.setTimeout(60000);
      const root = path.resolve(process.env.TEST_API_CHECKOUT || "../api");
      const f = await require(
        path.join(root, "test/deferred-balance.fixture.cjs"),
      ).createFixture();
      try {
        await f.app.listen(0, "127.0.0.1");
        const url = await f.app.getUrl(),
          clientId = f.ids.clients[0];
        await f.models.Retreat.updateOne(
          { _id: f.ids.retreat },
          {
            $set: {
              startDate: new Date("2020-01-01"),
              endDate: new Date("2020-01-08"),
            },
          },
        );
        const retreat = await f.models.Retreat.create({
          name: "Return visit",
          code: "NEW-2099",
          location: "Synthetic location",
          capacity: 20,
          startDate: new Date("2099-05-01"),
          endDate: new Date("2099-05-08"),
        });
        const retreatId = String(retreat._id);
        const snapshot = async () =>
          (await request.get(url + "/fixture/edit-snapshot")).json();
        const before = await snapshot();
        await page.setViewportSize({ width, height: 940 });
        await page.addInitScript((token) => {
          localStorage.setItem("token", token);
          localStorage.setItem(
            "user",
            JSON.stringify({ role: "admin", email: "admin@example.invalid" }),
          );
        }, f.tokens.admin);
        const posts: any[] = [];
        const proxy = bookingProxy();
        await page.route("**/*", async (route) => {
          const q = route.request(),
            u = new URL(q.url()),
            p = u.pathname;
          if (!["xhr", "fetch"].includes(q.resourceType()))
            return route.continue();
          if (q.method() !== "GET") {
            if (p !== "/payment-requests" || q.method() !== "POST")
              throw Error("Unexpected write " + p);
            posts.push(q.postDataJSON());
          }
          if (
            /^\/(payment-requests|payments|clients|retreats|bookings)(\/|$)/.test(
              p,
            )
          )
            return proxy.forward(route, url + p + u.search);
          const option = {
            key: "shared",
            legacyRoomType: "shared",
            labels: { en: "Shared room" },
            occupancy: "shared",
            active: true,
            supported: true,
            availableUnits: null,
            unit: "beds",
          };
          if (p.startsWith("/room-inventory/payment-accommodation/"))
            return route.fulfill({
              json: {
                options: [option],
                rooms: [],
                configured: false,
                house: null,
              },
            });
          if (p === "/room-inventory/options")
            return route.fulfill({ json: [option] });
          if (p.startsWith("/room-inventory/preference/"))
            return route.fulfill({ json: { key: "shared" } });
          if (p === "/payment-request-types")
            return route.fulfill({
              json: [
                {
                  key: "deposit",
                  label: "Deposit",
                  active: true,
                  system: true,
                },
                {
                  key: "balance",
                  label: "Balance",
                  active: true,
                  system: true,
                },
              ],
            });
          return route.fulfill({
            json:
              p === "/environment/status"
                ? { environment: "local", production: false, enabledJobs: [] }
                : p.includes("config-summary")
                  ? {}
                  : [],
          });
        });
        // Desktop starts with the client alone. Mobile starts at the old, explicitly linked booking.
        const link =
          width === 390
            ? "&retreatId=" + f.ids.retreat + "&bookingId=" + f.ids.bookings[0]
            : "";
        await page.goto(
          "/admin/payment-requests/new?clientId=" +
            clientId +
            link,
        );
        await expect(
          page.getByText(
            width === 390
              ? /Active booking defaults loaded/
              : /No active booking found/,
          ),
        ).toBeVisible();
        await page
          .getByPlaceholder("Search retreat by name or location")
          .click();
        await page.getByRole("option", { name: /Return visit/ }).click();
        await expect(page.getByText(/No active booking found/)).toBeVisible();
        await expect(
          page.getByRole("combobox", { name: "Search and select booking" }),
        ).toHaveValue("");
        await page.getByLabel("Base Booking Price *").fill("4000");
        await page
          .getByRole("combobox", { name: /^Accommodation/ })
          .selectOption("shared");
        await expect(page.getByLabel("Requested Amount *")).toHaveValue("1600");
        await expect(page.getByLabel("Request Type", { exact: true })).toHaveValue("deposit");
        await expect(page.getByLabel("Final balance plan")).toContainText("2,400");
        if (width === 390) {
          await page.getByLabel("Itemize this payment request").check();
          await page.getByRole("button", { name: "+ Discount" }).click();
          await page.getByLabel("Item 1 description").fill("Return visit discount");
          await page.getByPlaceholder("%", { exact: true }).fill("10");
          await expect(page.getByLabel("Requested Amount *")).toHaveValue("1440");
          await expect(page.getByLabel("Final balance plan")).toContainText("2,160");
        }
        await page.screenshot({ path: info.outputPath("return.png") });
        await page
          .getByRole("button", { name: "Create Request", exact: true })
          .click();
        await expect(page).toHaveURL(/\/admin\/payment-requests$/);
        expect(posts).toHaveLength(1);
        expect(posts[0].bookingId).toBeUndefined();
        expect(posts[0].fullPriceQuote).toBe(width === 390 ? 3600 : 4000);
        const after = await snapshot();
        const created = after.requests.filter(
          (r: any) => !before.requests.some((x: any) => x._id === r._id),
        );
        expect(created).toHaveLength(1);
        expect(created[0]).toMatchObject({
          clientId,
          retreatId,
          requestedAmount: width === 390 ? 1440 : 1600,
          requestType: "deposit",
        });
        expect(created[0].bookingId).toBeFalsy();
        const savedRequest = await f.models.PaymentRequest.findById(created[0]._id).lean();
        expect(savedRequest.fullPrice).toBe(width === 390 ? 3600 : 4000);
        if (width === 390) {
          expect(savedRequest.lineItems[0]).toMatchObject({
            amount: -400,
            discountPercent: 10,
          });
        }
        const headers = { Authorization: "Bearer " + f.tokens.admin };
        const invalid = await request.post(url + "/payment-requests", {
          headers,
          data: {
            ...posts[0],
            invoiceNumber: "970001",
            display_id: 970001,
            bookingId: f.ids.bookings[0],
          },
        });
        expect(invalid.status()).toBe(400);
        expect((await invalid.json()).message).toContain(
          "different client or retreat",
        );
        const retry = await request.post(url + "/payment-requests", {
          headers,
          data: posts[0],
        });
        expect([400, 409]).toContain(retry.status());
        const saved = await snapshot();
        expect(saved.requests).toEqual(after.requests);
        expect(
          saved.requests.filter((r: any) => r._id !== created[0]._id),
        ).toEqual(before.requests);
        for (const field of ["bookings", "payments", "emails", "pdf"])
          expect(saved[field]).toEqual(before[field]);
        await proxy.drain();
      } finally {
        await page.unrouteAll({ behavior: "wait" });
        await f.close();
      }
    },
  );
