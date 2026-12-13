import { expect, test } from "@playwright/test";
import { shown } from "./support";

// Sending a report writes to Supabase, which CI does not have: saving is checked by hand (docs/PLAN.md P2.8). Here:
// the button, the fixed list of reasons (no text box), and that a reason is required.
test("a visitor opens the report dialog, must pick a reason, and can cancel", async ({ page }) => {
  await page.goto(`/artworks/${shown[0].code}`);
  await expect(async () => {
    await page.getByRole("button", { name: "Báo cáo" }).click();
    await expect(page.getByRole("dialog", { name: "Báo cáo tranh này" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  const dialog = page.getByRole("dialog", { name: "Báo cáo tranh này" });
  await expect(dialog.getByRole("radio")).toHaveCount(5);
  await expect(dialog.getByRole("textbox")).toHaveCount(0);

  await dialog.getByRole("button", { name: "Gửi báo cáo" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Bạn hãy chọn một lý do.");

  await dialog.getByRole("button", { name: "Thôi" }).click();
  await expect(dialog).toBeHidden();
});
