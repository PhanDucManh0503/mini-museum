import { expect, test } from "@playwright/test";

test("the tour goes from the first stop to the last", async ({ page, isMobile }) => {
  await page.goto("/tour");
  await page.getByRole("link", { name: "Bắt đầu tour" }).click();
  await expect(page).toHaveURL(/\/tour\/1$/);

  const tourNav = page.getByRole("navigation", { name: "Điều hướng tour" });
  const next = tourNav.getByRole("link", { name: isMobile ? "Tiếp theo" : "Tranh tiếp theo" });
  let step = 1;
  while (await next.isVisible()) {
    await next.click();
    step++;
    await expect(page).toHaveURL(new RegExp(`/tour/${step}$`));
  }
  expect(step).toBeGreaterThan(1);
  await tourNav.getByRole("link", { name: /Kết thúc tour/ }).click();
  await expect(page).toHaveURL(/\/gallery$/);
});
