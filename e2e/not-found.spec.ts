import { expect, test } from "@playwright/test";

// A work taken off display shows a notice instead: e2e/reviewing.spec.ts hides one and opens its old link (P3.10).

test("a mistyped code is a real 404, the very first time it is asked for", async ({ page, request }) => {
  // A code the server has never seen: the first answer is the one that used to come back 200 (src/proxy.ts).
  const code = `z${Date.now().toString(36).slice(-5)}`;
  expect((await request.get(`/artworks/${code}`)).status()).toBe(404);
  expect((await request.get(`/api/artworks/${code}/qr`)).status()).toBe(404);
  expect((await request.get("/tour/999")).status()).toBe(404);
  // A full stop in the address is part of the mistyped id, not a file's name.
  for (const path of ["/artworks/n6c2go.", "/artworks/n6c2go.png", "/tour/2.0", "/tour/1.png"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  // The notice for a work off display is reached only through that work's link (src/proxy.ts).
  expect((await request.get("/khong-trung-bay/hidden")).status()).toBe(404);
  await page.goto(`/artworks/${code}`);
  await expect(page.getByRole("heading", { level: 1, name: "Không tìm thấy trang này" })).toBeVisible();
});
