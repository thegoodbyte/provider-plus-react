import { test, expect } from "./fixtures/client-workspace";

for (const width of [390, 834, 1440]) {
  test(
    "full-page client create, correct and edit at " + width,
    async ({ page, clientWorkspace: f }, info) => {
      await page.setViewportSize({ width, height: 900 });
      const Client = f.models.Client;
      const siblings = () =>
        Client.find({ _id: { $in: [f.ids.client, f.ids.sibling] } })
          .sort({ _id: 1 })
          .lean();
      const original = await siblings();
      const id = page.getByLabel("Client ID", { exact: true });
      const first = page.getByLabel(/^First Name/);
      const last = page.getByLabel(/^Last Name/);
      const email = page.getByLabel("Email", { exact: true });
      const cancel = page.getByRole("button", { name: "Cancel", exact: true });
      const save = page.getByRole("button", {
        name: "Save Client",
        exact: true,
      });
      const summary = page.locator(
        width >= 1200 ? ".booking-editor-summary" : ".booking-editor-bottom",
      );
      const capture = async (name: string) => {
        await expect(summary).toBeVisible();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        await page.screenshot({
          path: info.outputPath(name + ".png"),
          fullPage: true,
        });
      };
      await page.goto("/admin/clients/add");
      await expect(id).toHaveValue("9793");
      await capture("add");
      await save.click();
      const required = page
        .getByRole("alert")
        .filter({ hasText: /first name, last name, and phone are required/i });
      await expect(required).toBeFocused();
      await expect(required).toBeInViewport({ ratio: 1 });
      await expect(
        page.locator("label").filter({ hasText: "Upload Photo" }),
      ).toHaveCSS("color", "rgb(255, 255, 255)");
      await first.fill("Discard");
      await cancel.click();
      await expect(page).toHaveURL(/\/admin\/clients$/);
      await page.goto("/admin/clients/add");
      await expect(id).toHaveValue("9793");
      await first.fill("Synthetic");
      await first.press("Tab");
      await expect(last).toBeFocused();
      await last.fill("LongSurname".repeat(6));
      await expect(summary).toContainText("Synthetic LongSurname");
      await capture("long");
      await last.fill("Example");
      await page
        .getByPlaceholder("Enter full number with country code")
        .fill("+420777123456");
      await email.fill("ewa@example.invalid");
      await save.click();
      await expect(
        page.getByRole("alert").filter({ hasText: /already registered/i }),
      ).toBeVisible();
      await expect(email).toBeFocused();
      await expect(email).toHaveAccessibleDescription(/already registered/i);
      await expect(
        page.getByRole("alert").filter({ hasText: /already registered/i }),
      ).toBeInViewport({ ratio: 1 });
      await capture("duplicate-email");
      expect(await Client.countDocuments()).toBe(2);
      await email.fill("synthetic@example.invalid");
      // Hold the real request until we can inspect the in-flight form.
      let resume!: () => void;
      const gate = new Promise<void>((resolve) => {
        resume = resolve;
      });
      await page.route("**/clients", async (route) => {
        if (route.request().method() === "POST") await gate;
        await route.fallback();
      });
      try {
        await save.click();
        await expect(
          page.getByRole("button", { name: /Saving/ }),
        ).toBeDisabled();
        await expect(cancel).toBeDisabled();
      } finally {
        resume();
      }
      await expect(page).toHaveURL(/\/admin\/clients$/);
      const saved = await Client.findOne({ display_id: 9793 }).lean();
      expect(saved).toMatchObject({
        firstName: "Synthetic",
        lastName: "Example",
        email: "synthetic@example.invalid",
      });
      const detail = "/admin/clients/" + saved._id;
      await page.goto(detail + "/edit");
      await expect(first).toHaveValue("Synthetic");
      await capture("edit");
      await expect(
        page.locator("label").filter({ hasText: "Upload Photo" }),
      ).toHaveCSS("color", "rgb(255, 255, 255)");
      await last.fill("Discard");
      await cancel.click();
      await expect(page).toHaveURL(new RegExp(detail + "$"));
      await page.goto(detail + "/edit");
      await expect(last).toHaveValue("Example");
      await last.fill("Corrected");
      const emergency = page.getByLabel("Emergency Contact Name", {
        exact: true,
      });
      await emergency.fill("Private Person");
      await expect(summary).toContainText("Synthetic Corrected");
      await expect(summary).not.toContainText(/Private Person|@|777123456/);
      const update = page.getByRole("button", {
        name: "Save Changes",
        exact: true,
      });
      await id.fill("9792");
      await update.click();
      await expect(
        page.getByText(/Display ID 9792 already exists/i).first(),
      ).toBeVisible();
      await expect(id).toBeFocused();
      await expect(id).toHaveAccessibleDescription(
        /Display ID 9792 already exists/i,
      );
      await expect(
        page.getByRole("alert").filter({ hasText: /Display ID 9792/ }),
      ).toBeInViewport({ ratio: 1 });
      await capture("duplicate-id");
      expect((await Client.findById(saved._id).lean()).lastName).toBe(
        "Example",
      );
      await id.fill("9793");
      await update.click();
      await expect(page).toHaveURL(new RegExp(detail + "$"));
      await page.goto(detail + "/edit");
      await page.reload();
      await expect(last).toHaveValue("Corrected");
      await expect(emergency).toHaveValue("Private Person");
      await expect(email).toHaveValue("synthetic@example.invalid");
      expect(await Client.countDocuments()).toBe(3);
      expect(await siblings()).toEqual(original);
    },
  );
}
