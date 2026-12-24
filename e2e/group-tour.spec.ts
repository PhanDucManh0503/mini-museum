import { expect, test, type Browser, type Page } from "@playwright/test";
import { openRoom } from "./support";
import { secretClient, signedInAccount, visitorClient } from "./supabase";

// Touring the 3D room as a group (3D.13): only a teacher may lead; anyone with the code follows the teacher; someone
// who is not a teacher cannot steer the group, even by sending on its channel directly. Runs only against a local
// Supabase with Realtime (E2E_SUPABASE=1, started by CI's "Posting and reviewing with Supabase" job).

const viewport = { width: 960, height: 540 };

async function newPage(browser: Browser, cookies: { name: string; value: string; url: string }[] = []) {
  const context = await browser.newContext({ locale: "vi-VN", viewport });
  await context.addCookies(cookies);
  return context.newPage();
}

/** Opens the "visiting together" panel once the room is connected to the others. */
async function openLivePanel(page: Page) {
  await page.getByRole("button", { name: /xem khu này/ }).click({ timeout: 30_000 });
  await expect(page.getByText("Tham quan theo nhóm")).toBeVisible();
}

test("only a teacher leads a group tour; a visitor with the code follows into another section", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(300_000);
  const db = secretClient();
  const teacher = await signedInAccount(db, baseURL!, { role: "admin", displayName: "Cô Dẫn Nhóm" });
  const student = await signedInAccount(db, baseURL!);

  // A student can join a group with a code, but has no button to lead one.
  const studentPage = await newPage(browser, student.cookies);
  const errors = await openRoom(studentPage);
  const asked = studentPage.waitForResponse((r) => r.url().includes("/rest/v1/rpc/is_admin"));
  await openLivePanel(studentPage);
  expect(await (await asked).json()).toBe(false);
  await expect(studentPage.getByRole("textbox", { name: "Mã nhóm" })).toBeVisible();
  await expect(studentPage.getByRole("button", { name: "Dẫn nhóm" })).toHaveCount(0);
  await studentPage.context().close();

  // The teacher leads and reads out the code.
  const teacherPage = await newPage(browser, teacher.cookies);
  errors.push(...(await openRoom(teacherPage)));
  await openLivePanel(teacherPage);
  await teacherPage.getByRole("button", { name: "Dẫn nhóm" }).click();
  const code = (await teacherPage.getByText(/^\d{5}$/).textContent())!.trim();

  // A visitor without an account types it in and hears the teacher.
  const visitor = await newPage(browser);
  errors.push(...(await openRoom(visitor)));
  await openLivePanel(visitor);
  await visitor.getByRole("textbox", { name: "Mã nhóm" }).fill(code);
  await visitor.getByRole("button", { name: "Vào nhóm" }).click();
  await expect(visitor.getByRole("button", { name: `Đang theo nhóm ${code}` })).toBeVisible({ timeout: 30_000 });
  await expect(teacherPage.getByRole("button", { name: `Nhóm ${code} · 1 người theo` })).toBeVisible({
    timeout: 30_000,
  });

  // The teacher goes to another section; the visitor goes too.
  await teacherPage.getByRole("button", { name: `Nhóm ${code} · 1 người theo` }).click();
  await teacherPage.getByRole("button", { name: /Mở sơ đồ triển lãm/ }).click();
  await teacherPage.getByRole("dialog", { name: "Sơ đồ triển lãm" }).getByRole("button", { name: /Khu Game/ }).click();
  await expect(teacherPage.locator("select")).toHaveValue("game");
  await expect(visitor.locator("select")).toHaveValue("game", { timeout: 30_000 });

  // The visitor goes off by themselves: the page says so, and one button brings them back.
  await visitor.locator("select").selectOption("anime");
  await expect(visitor.locator("select")).toHaveValue("anime");
  await expect(visitor.getByRole("button", { name: "Đang xem riêng" })).toBeVisible();
  await visitor.getByRole("button", { name: "Quay lại nhóm" }).click();
  await expect(visitor.locator("select")).toHaveValue("game");
  await expect(visitor.getByRole("button", { name: `Đang theo nhóm ${code}` })).toBeVisible();

  // Someone who is not a teacher sends on the group's channel as a leader would, with an id every follower would
  // pick before the teacher's: the channel refuses it, so the visitor stays with the teacher.
  const intruder = visitorClient();
  const channel = intruder.channel(`museum:group:${code}`, { config: { private: true } });
  await new Promise<void>((resolve, reject) =>
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") resolve();
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(new Error(status));
    }),
  );
  for (let i = 0; i < 5; i++) {
    await channel.send({
      type: "broadcast",
      event: "state",
      payload: { id: "0", room: "manga", painting: null, narrating: false, paused: false, finished: false },
    });
    await visitor.waitForTimeout(1000);
  }
  await expect(visitor.locator("select")).toHaveValue("game");
  await expect(visitor.getByRole("button", { name: `Đang theo nhóm ${code}` })).toBeVisible();
  await intruder.removeChannel(channel);

  expect(errors).toEqual([]);
});
