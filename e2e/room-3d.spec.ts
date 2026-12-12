import { expect, test } from "@playwright/test";
import { openRoom } from "./support";

test.describe.configure({ timeout: 120_000 });

test("a QR link opens the 3D room in front of that work", async ({ page }) => {
  const errors = await openRoom(page, "?tranh=n6c2go");
  await expect(page.getByRole("heading", { name: "Go Beyond" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the exhibition map shows where you are and takes you to another section", async ({ page }) => {
  const errors = await openRoom(page);
  await page.getByRole("button", { name: /Mở sơ đồ triển lãm/ }).click();
  const map = page.getByRole("dialog", { name: "Sơ đồ triển lãm" });
  await expect(map).toBeVisible();
  await expect(map.getByText("Bạn ở đây")).toBeVisible();

  await map.getByRole("button", { name: /Khu Game/ }).click();
  await expect(map).toHaveCount(0);
  await expect(page.locator("select")).toHaveValue("game");

  // The M key opens it and Esc closes it again.
  await page.keyboard.press("m");
  await expect(map).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(map).toHaveCount(0);
  expect(errors).toEqual([]);
});
