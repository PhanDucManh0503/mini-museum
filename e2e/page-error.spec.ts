import { expect, test } from "@playwright/test";
import { accessibilityProblems, shown } from "./support";

// What a visitor sees when a page breaks (P1.15). src/proxy.test.ts covers a scanned code while the database is down.

test("a page that breaks says so inside the site's frame, in the visitor's language, and opens again on retry", async ({
  page,
}) => {
  // Breaks a work's page the only way a test can from outside: its view counter throws until the test lets it work.
  await page.addInitScript(() => {
    const real = window.fetch;
    const w = window as unknown as { broken: boolean };
    w.broken = true;
    window.fetch = (input, init) => {
      if (w.broken && input === "/api/views") throw new Error("broken on purpose");
      return real(input, init);
    };
  });
  await page.goto(`/artworks/${shown[0].code}`);
  await expect(page.getByRole("heading", { level: 1, name: "Trang này đang gặp trục trặc" })).toBeVisible();
  await expect(page.getByRole("banner")).toHaveCount(1);
  expect(await accessibilityProblems(page)).toEqual([]);

  await page.evaluate(() => localStorage.setItem("lang", "en"));
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Something went wrong on this page" })).toBeVisible();

  await page.evaluate(() => void ((window as unknown as { broken: boolean }).broken = false));
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1, name: shown[0].title })).toBeVisible();
});

test("no other site can put a page in a frame, and files are only what they say they are", async ({ request }) => {
  for (const path of ["/", `/artworks/${shown[0].code}`, "/login", shown[0].imageUrl]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    // Students record their introduction with it (3D.7).
    expect(headers["permissions-policy"], path).toContain("microphone=(self)");
  }
});
