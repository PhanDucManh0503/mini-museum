import { expect, test } from "@playwright/test";
import QRCode from "qrcode";
import { shown } from "./support";

test("scanning a work's QR code opens that work", async ({ page, request, baseURL }) => {
  const work = shown[0];
  const res = await request.get(`/api/artworks/${work.code}/qr`);
  expect(res.ok()).toBe(true);
  // The QR library is deterministic: the same address gives the same code, so this checks what the code holds.
  const expected = `${baseURL}/artworks/${work.code}`;
  expect(await res.text()).toBe(await QRCode.toString(expected, { type: "svg", margin: 2, errorCorrectionLevel: "M" }));

  await page.goto(expected);
  await expect(page.getByRole("heading", { level: 1, name: work.title })).toBeVisible();
  await expect(page.getByRole("link", { name: /Xem trong phòng 3D/ })).toHaveAttribute(
    "href",
    `/gallery/3d?tranh=${work.code}`,
  );
});
