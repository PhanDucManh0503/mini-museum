import { expect, test } from "@playwright/test";
import { openRoom } from "./support";

test.describe.configure({ timeout: 180_000 });
// Smaller than a laptop screen: CI draws the room without a GPU, and fewer pixels mean more frames a second.
test.use({ viewport: { width: 960, height: 540 } });

test("the audio tour narrates with subtitles, pauses, and stops when the visitor walks", async ({ page }) => {
  // A browser whose speech fails at once, as headless Chromium on CI does (no voices installed): the same here
  // as on CI, and the subtitles must still stay up long enough to read.
  await page.addInitScript(() => {
    window.speechSynthesis.speak = (utterance) => {
      setTimeout(() =>
        utterance.dispatchEvent(new SpeechSynthesisErrorEvent("error", { utterance, error: "synthesis-failed" })),
      );
    };
  });
  const errors = await openRoom(page);
  const card = page.getByText(/Tour có thuyết minh · \d+\/\d+/);
  const subtitle = page.locator("p[aria-live=polite]");

  const tourButton = page.getByRole("button", { name: "Tour có thuyết minh", exact: true });
  await tourButton.click();
  await expect(card).toContainText("· 1/");
  // The tour walks to the first work before it speaks: slow without a GPU, as on CI.
  await expect(subtitle).not.toBeEmpty({ timeout: 90_000 });

  await page.getByRole("button", { name: "Tạm dừng" }).click();
  await expect(card).toContainText("Đang tạm dừng");
  const held = await subtitle.textContent();
  await page.waitForTimeout(2000);
  await expect(subtitle).toHaveText(held!);
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await expect(card).not.toContainText("Đang tạm dừng");

  // Without a voice the subtitles carry on.
  await page.getByRole("button", { name: "Tắt giọng đọc" }).click();
  await expect(subtitle).not.toBeEmpty();

  // Walking takes the visitor out of the tour.
  await page.keyboard.down("w");
  await page.waitForTimeout(400);
  await page.keyboard.up("w");
  await expect(card).toHaveCount(0);

  await tourButton.click();
  await expect(card).toBeVisible();
  await page.getByRole("button", { name: "Dừng tour" }).click();
  await expect(card).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the audio tour waits after each work, then ends with a thank-you screen", async ({ page }) => {
  const errors = await openRoom(page);
  // On a fresh room, "previous" from the first work goes round to the last one.
  await page.getByRole("button", { name: "Tranh trước" }).click();
  await page.getByRole("button", { name: "Tour có thuyết minh", exact: true }).click();
  // Once the narration is over the tour stays at the work until the visitor goes on.
  const end = page.getByRole("button", { name: "Kết thúc tour" });
  await expect(end).toBeVisible({ timeout: 150_000 });
  await expect(page.getByText(/· Đã nghe xong/)).toBeVisible();
  await page.waitForTimeout(3000);
  await expect(page.getByText("Cảm ơn bạn đã tham quan!")).toHaveCount(0);
  await end.click();
  await expect(page.getByText("Cảm ơn bạn đã tham quan!")).toBeVisible();
  expect(errors).toEqual([]);
});

test("standing at a work, the visitor can choose to hear its narration, which stops when they turn away", async ({
  page,
}) => {
  // The work with a description and drawing steps: its narration is long enough to still be playing below.
  const errors = await openRoom(page, "?tranh=n6c2go");
  const subtitle = page.locator("p[aria-live=polite]");
  await page.getByRole("complementary", { name: "Thông tin tác phẩm" }).getByRole("button", { name: "Đóng" }).click();

  const card = page.getByText("Trước mặt bạn").locator("..");
  await expect(card).toContainText("Go Beyond", { timeout: 90_000 });
  await expect(subtitle).toHaveCount(0);
  await card.getByRole("button", { name: "Nghe thuyết minh" }).click();
  await expect(subtitle).not.toBeEmpty();
  await expect(card.getByRole("button", { name: "Dừng nghe" })).toBeVisible();

  await page.keyboard.down("ArrowLeft");
  await expect(card).toHaveCount(0, { timeout: 30_000 });
  await page.keyboard.up("ArrowLeft");
  await expect(subtitle).toHaveCount(0);
  expect(errors).toEqual([]);
});
