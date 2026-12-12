import { expect, test } from "@playwright/test";
import { openRoom } from "./support";

test.describe.configure({ timeout: 180_000 });
// Smaller than a laptop screen: CI draws the room without a GPU, and fewer pixels mean more frames a second.
test.use({ viewport: { width: 960, height: 540 } });

test("at a work, the visitor chooses to hear its narration, with subtitles, and it stops when they turn away", async ({
  page,
}) => {
  // A browser whose speech fails at once, as headless Chromium on CI does (no voices installed): the same here
  // as on CI, and the subtitles must still stay up long enough to read.
  await page.addInitScript(() => {
    window.speechSynthesis.speak = (utterance) => {
      setTimeout(() =>
        utterance.dispatchEvent(new SpeechSynthesisErrorEvent("error", { utterance, error: "synthesis-failed" })),
      );
    };
  });
  // The work with a description and drawing steps: its narration is long enough to still be playing below.
  const errors = await openRoom(page, "?tranh=n6c2go");
  const subtitle = page.locator("p[aria-live=polite]");
  // Nothing plays by itself, and there is no guided tour to start.
  await expect(page.getByRole("button", { name: /tour/i })).toHaveCount(0);

  const panel = page.getByRole("complementary", { name: "Thông tin tác phẩm" });
  await panel.getByRole("button", { name: "Nghe thuyết minh" }).click();
  await expect(subtitle).not.toBeEmpty();

  // Closing the panel keeps it playing; the card for the work in front can stop it there.
  await panel.getByRole("button", { name: "Đóng" }).click();
  const card = page.getByText("Trước mặt bạn").locator("xpath=ancestor::div[1]");
  await expect(card).toContainText("Go Beyond", { timeout: 90_000 });
  await expect(card.getByRole("button", { name: "Dừng nghe" })).toBeVisible();

  // Without a voice the subtitles carry on.
  await page.getByRole("button", { name: "Tắt giọng đọc" }).click();
  await expect(subtitle).not.toBeEmpty();

  await page.keyboard.down("ArrowLeft");
  await expect(card).toHaveCount(0, { timeout: 30_000 });
  await page.keyboard.up("ArrowLeft");
  await expect(subtitle).toHaveCount(0);
  expect(errors).toEqual([]);
});
