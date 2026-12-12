import { expect, test } from "@playwright/test";
import { RULE_SECTIONS } from "../src/lib/auth/rules";

const section = (id: string) => RULE_SECTIONS.find((s) => s.id === id)!;

test("the rules are one click away from any page, and say how to report and how to ask for deletion", async ({ page }) => {
  await page.goto("/gallery");
  // A click that lands while the page is still hydrating can be dropped: click again until it navigates.
  const footerLink = page.getByRole("contentinfo").getByRole("link", { name: "Quy định sử dụng" });
  await expect(async () => {
    if (!page.url().endsWith("/rules")) await footerLink.click();
    await expect(page).toHaveURL(/\/rules$/, { timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Quy định sử dụng và bảo vệ trẻ em" })).toBeVisible();

  // /account links straight to the deletion section, and a future "Report" button to the reporting one.
  for (const id of ["bao-cao", "xoa-du-lieu", "phu-huynh"]) {
    await page.getByRole("navigation", { name: "Mục lục" }).getByRole("link", { name: section(id).title }).click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(page.getByRole("heading", { level: 2, name: section(id).title })).toBeInViewport();
  }
});
