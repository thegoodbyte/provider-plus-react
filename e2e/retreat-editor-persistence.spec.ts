import { test, expect } from "@playwright/test";
import path from "node:path";

for (const width of [390, 834, 1440])
  test(
    "retreat editor validates, cancels and persists at " + width,
    async ({ page }, info) => {
      const fixture = require(
        path.resolve(
          process.env.TEST_API_CHECKOUT || "../api",
          "test/database/disabled-retreat-fixture.cjs",
        ),
      );
      let cleanup!: () => Promise<void>;
      try {
        const f = await fixture({
          after: (fn: () => Promise<void>) => {
            cleanup = fn;
          },
        });
        const siblings = () =>
          f.Retreat.find({ _id: { $ne: f.retreat._id } })
            .sort({ _id: 1 })
            .lean();
        const before = await siblings(),
          booking = await f.Booking.findById(f.booking.id).lean();
        const detail = "/admin/retreats/" + f.retreat.id;
        await page.setViewportSize({ width, height: 900 });
        await page.route("**/*", async (route) => {
          const req = route.request(),
            u = new URL(req.url());
          if (!["fetch", "xhr"].includes(req.resourceType()))
            return route.continue();
          if (u.pathname === "/retreats/" + f.retreat.id) {
            const response = await route.fetch({
              url: f.url + u.pathname,
              headers: { ...req.headers(), "x-test-role": "admin" },
            });
            if (!response.ok()) throw Error(await response.text());
            return route.fulfill({ response });
          }
          if (req.method() !== "GET")
            throw Error("Unexpected write " + u.pathname);
          return route.fulfill({
            json:
              u.pathname === "/environment/status"
                ? { environment: "local", production: false, enabledJobs: [] }
                : u.pathname.includes("permissions")
                  ? {}
                  : [],
          });
        });
        const name = page.getByLabel(/^Name \*/);
        const save = page.getByRole("button", {
          name: "Save changes",
          exact: true,
        });
        await page.goto(detail + "/edit");
        await expect(name).toHaveValue("Spring");
        await name.fill("Discard");
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(page).toHaveURL(new RegExp(detail + "$"));
        await page.goto(detail + "/edit");
        await expect(name).toHaveValue("Spring");
        await name.fill("");
        await save.click();
        await expect(
          page.getByRole("alert").filter({ hasText: /Name, code/ }),
        ).toBeInViewport();
        expect((await f.Retreat.findById(f.retreat.id)).name).toBe("Spring");
        await expect(name).toBeFocused();
        await expect(name).toHaveAccessibleDescription(/Name, code/);
        await name.fill("Spring revised");
        await expect(
          page.getByRole("alert").filter({ hasText: /Name, code/ }),
        ).toHaveCount(0);
        await page.getByLabel("Show on website").uncheck();
        await page.screenshot({ path: info.outputPath("editor.png") });
        await save.click();
        await expect(page).toHaveURL(new RegExp(detail + "$"));
        await page.goto(detail + "/edit");
        await expect(name).toHaveValue("Spring revised");
        await page.reload();
        await expect(name).toHaveValue("Spring revised");
        expect(await siblings()).toEqual(before);
        expect(await f.Booking.findById(f.booking.id).lean()).toEqual(booking);
        expect(await f.Retreat.findById(f.retreat.id).lean()).toMatchObject({
          name: "Spring revised",
          capacity: 8,
          code: "SPRING",
          disabled: false,
          showOnSite: false,
          startDate: f.retreat.startDate,
          endDate: f.retreat.endDate,
        });
      } finally {
        await page.unrouteAll({ behavior: "wait" });
        await page.close();
        await cleanup?.();
      }
    },
  );
