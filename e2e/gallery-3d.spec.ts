import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

/** Opens the 3D room and waits until it has finished loading, with the help panel closed. */
async function openRoom(page: Page, query = "") {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`/gallery/3d${query}`);
  await expect(page.getByText("Đang mở cửa phòng tranh")).toHaveCount(0, { timeout: 90_000 });
  const help = page.getByRole("button", { name: "Cách tham quan" });
  if ((await help.getAttribute("aria-expanded")) === "true") await help.click();
  return errors;
}

test("a QR link opens the 3D room in front of that work", async ({ page }) => {
  const errors = await openRoom(page, "?tranh=n6c2go");
  await expect(page.getByRole("heading", { name: "Go Beyond" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the exhibition map shows where you are and takes you to another section", async ({ page }) => {
  const errors = await openRoom(page);
  const room = page.locator("select");

  await page.getByRole("button", { name: /Mở sơ đồ triển lãm/ }).click();
  const map = page.getByRole("dialog", { name: "Sơ đồ triển lãm" });
  await expect(map).toBeVisible();
  await expect(map.getByText("Bạn ở đây")).toBeVisible();

  await map.getByRole("button", { name: /Khu Game/ }).click();
  await expect(map).toHaveCount(0);
  await expect(room).toHaveValue("game");

  // The M key opens and Esc closes it again.
  await page.keyboard.press("m");
  await expect(map).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(map).toHaveCount(0);
  expect(errors).toEqual([]);
});
