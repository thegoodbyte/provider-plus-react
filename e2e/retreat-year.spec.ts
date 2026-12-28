import { test, expect } from "./fixtures/retreat-read-workspace";
for (const width of [1440, 390])
  test(
    "year calendar shows actual breaks at " + width + "px",
    async ({ page, retreatRead }, info) => {
      await page.setViewportSize({ width, height: 960 });
      await page.route("**/retreats?*", (route) =>
        route.request().resourceType() === "document"
          ? route.fallback()
          : route.fulfill({
              json: [
                retreatRead.retreat,
                {
                  ...retreatRead.retreat,
                  _id: "4",
                  code: "DISABLED",
                  disabled: true,
                  endDate: "2099-01-12",
                },
                {
                  ...retreatRead.retreat,
                  _id: "2",
                  code: "SPRING",
                  startDate: "2099-01-15",
                  endDate: "2099-01-22",
                },
                {
                  ...retreatRead.retreat,
                  _id: "3",
                  code: "SUMMER",
                  startDate: "2099-06-28",
                  endDate: "2099-07-04",
                },
              ],
            }),
      );
      await page.goto("/admin/retreats?year=2099");
      await expect(
        page.getByText("DISABLED", { exact: true }).first(),
      ).toBeVisible();
      await page.getByPlaceholder("Find retreat or code").fill("SPRING");
      await page.getByRole("button", { name: "Year calendar" }).click();
      const calendar = page.getByRole("region", { name: "Year calendar" });
      await expect(calendar.locator(".ry-month")).toHaveCount(12);
      await expect(calendar.getByText("DISABLED", { exact: true })).toHaveCount(
        0,
      );
      await expect(calendar.getByText("3 retreats")).toBeVisible();
      await expect(calendar.getByText("342 days free")).toBeVisible();
      const free = page.getByRole("complementary", { name: "Free time" });
      await expect(free.getByText("9 Jan – 14 Jan")).toBeVisible();
      await expect(free.getByText("6 days", { exact: true })).toBeVisible();
      await expect(
        calendar.getByRole("link", { name: "COV-2099", exact: true }),
      ).toHaveAttribute("href", "/admin/retreats/" + retreatRead.retreat._id);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.mouse.move(0, 0);
      await calendar.screenshot({ path: info.outputPath("calendar.png") });
      await page.getByRole("button", { name: "Next year" }).click();
      await expect(free.getByText("365 days")).toBeVisible();
      await expect(page.getByText(/current or upcoming retreats/)).toHaveCount(
        0,
      );
      await page.reload();
      await expect(
        calendar.getByRole("heading", { name: "2100" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Previous year" }).click();
      await calendar
        .getByRole("link", { name: "1 Jan · COV-2099", exact: true })
        .click();
      await expect(page).toHaveURL(
        "/admin/retreats/" + retreatRead.retreat._id,
      );
    },
  );

test("missing retreat data is not an empty year", async ({
  page,
  retreatRead,
}) => {
  expect(retreatRead.retreat._id).toBeTruthy();
  await page.route("**/retreats?*", (route) =>
    route.request().resourceType() === "document"
      ? route.fallback()
      : route.fulfill({ status: 503, json: { message: "Unavailable" } }),
  );
  await page.goto("/admin/retreats?view=year&year=2099");
  await expect(
    page.getByText(/Couldn’t load the retreat calendar/),
  ).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "Free time" }),
  ).toHaveCount(0);
});
