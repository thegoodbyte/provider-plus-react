import { test, expect } from "@playwright/test";
import fs from "node:fs";
const file = process.env.MEDICAL_HANDOFF_FIXTURE;
const fixture = file ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
test.skip(!file, "Requires a local medical handoff API with MongoDB");
test.describe.configure({ mode: "serial" });
for (const width of [1440, 390])
  test(
    "pending clients preview and private send at " + width,
    async ({ page, request }, info) => {
      await request.post(fixture.url + "/fixture/quick-reset");
      await page.setViewportSize({ width, height: 850 });
      await page.addInitScript((token) => {
        localStorage.setItem("token", token);
        localStorage.setItem(
          "user",
          JSON.stringify({ role: "admin", email: "admin@example.invalid" }),
        );
      }, fixture.tokens.admin);
      await page.route("**/*", async (route) => {
        const q = route.request(),
          u = new URL(q.url());
        if (!["xhr", "fetch"].includes(q.resourceType()))
          return route.continue();
        const path = u.pathname.replace(/^\/api\//, "/");
        if (path.startsWith("/medical-review-requests/"))
          return route.fulfill({
            response: await route.fetch({ url: fixture.url + path + u.search }),
          });
        if (q.method() !== "GET") return route.abort();
        return route.fulfill({
          json:
            path === "/environment/status"
              ? { environment: "local", production: false }
              : [],
        });
      });
      const sent = async () =>
        await (await request.get(fixture.url + "/fixture/pending-mail")).json();
      const count = (await sent()).length;
      await page.goto("/admin/medical-review-requests");
      await page.getByRole("button", { name: "Email pending clients" }).click();
      const modal = page.getByRole("dialog", { name: "Email pending clients" });
      await modal.getByLabel("Subject").fill("Review update");
      await modal
        .getByLabel("Message", { exact: true })
        .fill("Thank you for waiting.");
      await modal.getByRole("checkbox").check();
      await page.screenshot({ path: info.outputPath("compose.png") });
      await modal.getByText("Preview email").click();
      await expect(
        page.getByText("1 recipient across all retreats"),
      ).toBeVisible();
      await expect(page.getByText(/No active language recorded/)).toBeVisible();
      expect(await sent()).toHaveLength(count);
      await page.screenshot({ path: info.outputPath("preview.png") });
      await page.getByRole("button", { name: "Send 1 to test inbox" }).click();
      await expect(
        page.getByText("1 redirected", { exact: true }),
      ).toBeVisible();
      await page.getByText("Done", { exact: true }).last().click();
      await page.reload();
      const history = await sent();
      expect(history).toHaveLength(count + 1);
      expect(history.at(-1)).toMatchObject({
        subject: "Review update",
        bodyText: "Thank you for waiting.",
        to: ["synthetic@example.invalid"],
        cc: [],
        bcc: [],
      });
    },
  );
