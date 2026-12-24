import { describe, expect, it } from "vitest";
import { STATS, waiting, work } from "@/lib/admin/stats/fixture";
import type { DbStats } from "@/lib/admin/stats/read";
import { assistantData, assistantRequest, groundedAnswer, sourcesOf } from "./data";

const works = [work("aaaaa1", { medium: "chi-mau" }), work("aaaaa2"), work("bbbbb1", { theme: "game" })];
const period = (days: number, extra: Partial<DbStats> = {}): DbStats => ({ ...STATS, days, ...extra });
const byPeriod = (extra: Partial<DbStats> = {}) => ({
  7: period(7, extra),
  30: period(30, extra),
  90: period(90, extra),
});
const data = assistantData(byPeriod(), works, 5);
const section = (id: string) => data.sections.find((s) => s.id === id)!;

describe("what the admin assistant reads", () => {
  it("has what is waiting, each period of the statistics page, works on show, statuses, months and the guide", () => {
    expect(data.today).toBe("2026-12-13");
    expect(data.sections.map((s) => [s.id, s.href])).toEqual([
      ["waiting", "/admin#todo"],
      ["period-7", "/admin?ky=7"],
      ["period-30", "/admin?ky=30"],
      ["period-90", "/admin?ky=90"],
      ["shown", "/admin/artworks"],
      ["statuses", "/admin?xem=trien-lam"],
      ["months", "/admin?xem=duyet"],
      ["guide", "/admin"],
    ]);
  });

  it("writes each period's numbers the way the statistics page does, most viewed works by their public title", () => {
    expect(section("period-7").title).toBe("7 ngày qua, từ 2026-12-11 đến 2026-12-13");
    expect(section("period-7").lines).toEqual([
      "Lượt xem: 5; 7 ngày trước đó: 2, dưới 10 nên không so.",
      "Học sinh gửi 4 tranh, 3 tranh được duyệt; 7 ngày trước đó: gửi 2, duyệt 1.",
      "Quyết định của admin: Duyệt 3, Yêu cầu sửa 0, Từ chối 0.",
      "Thời gian từ lúc gửi tới lúc có quyết định (2 tranh): trung vị 16 giờ; 100% có quyết định trong 48 giờ.",
      "Khu Anime: 7 lượt xem cho 2 tranh, −65.0% so với 7 ngày trước đó.",
      "Khu Game: 0 lượt xem cho 1 tranh.",
      "Xem nhiều thứ 1: “Tranh aaaaa2” (mã aaaaa2, khu Anime), 5 lượt.",
      "Xem nhiều thứ 2: “Tranh aaaaa1” (mã aaaaa1, khu Anime), 2 lượt.",
      "Tranh chưa có lượt xem nào: 1 trên 3 tranh đang triển lãm.",
    ]);
  });

  it("says how long the oldest work and account have waited", () => {
    const stats = waiting(
      { count: 3, oldest: "2026-12-10T07:00:00Z", over_24h: 2, over_48h: 1, flagged: 1 },
      { accounts: { count: 1, oldest: "2026-12-13T05:00:00Z" }, profiles: 2 },
    );
    const lines = assistantData({ 7: stats, 30: stats, 90: stats }, works, 5).sections[0].lines;
    expect(lines).toEqual([
      "Tranh chờ duyệt: 3; trong đó quá 24 giờ: 2, quá 48 giờ: 1, AI gắn cờ cần xem kỹ: 1.",
      "Tranh chờ lâu nhất được gửi lúc 2026-12-10 14:00, đã chờ 3 ngày.",
      "Mục tiêu: trả lời tranh học sinh gửi trong 48 giờ.",
      "Tài khoản học sinh chờ xác nhận: 1.",
      "Hồ sơ (tên hiển thị, lời giới thiệu) chờ duyệt: 2.",
      "Tài khoản chờ lâu nhất đăng ký lúc 2026-12-13 12:00, đã chờ 2 giờ.",
    ]);
  });

  it("counts the reports, edits, removals and admin requests waiting too, and says which it could not read", () => {
    const stats = waiting({}, { admin_requests: { count: 1, oldest: "2026-12-13T05:00:00Z" } });
    const other = { reports: { works: 2, serious: 1, oldest: null }, edits: { count: 3, oldest: null }, removals: null };
    const lines = assistantData({ 7: stats, 30: stats, 90: stats }, works, 5, other).sections[0].lines;
    expect(lines.slice(-5)).toEqual([
      "Hồ sơ (tên hiển thị, lời giới thiệu) chờ duyệt: 0.",
      "Tranh bị báo cáo: 2; cần xem ngay: 1.",
      "Bản sửa tranh đang trưng bày chờ duyệt: 3.",
      "Giáo viên xin quyền quản trị: 1.",
      "Chưa đọc được danh sách yêu cầu gỡ tranh: không biết có việc chờ hay không.",
    ]);
  });

  it("counts the works on show, statuses, and every month with the AI budget", () => {
    expect(section("shown").lines).toEqual([
      "Đang triển lãm 3 tranh, kể cả tranh nhập từ Google Drive.",
      "Theo khu: Anime 2, Game 1.",
      "Theo chất liệu: Chì màu 1, Không rõ 2.",
    ]);
    expect(section("statuses").lines[1]).toBe("Tài khoản: Đang hoạt động 3, Chờ xác nhận 0, Đang khoá 0.");
    const months = section("months").lines;
    expect(months).toHaveLength(14);
    expect(months[0]).toBe("Tháng 2026-12: học sinh gửi 0 tranh, duyệt 0; gọi AI 4 lần, chi phí 0.0012 USD.");
    expect(months[1]).toBe("Tháng 2026-11: học sinh gửi 3 tranh, duyệt 1; gọi AI 0 lần, chi phí 0.00 USD.");
    expect(months[12]).toBe(
      "Ngân sách AI (đặt ở trang Cài đặt): 5 USD mỗi tháng; tháng này đã dùng 0.0012 USD, 0% ngân sách 5 USD.",
    );
  });

  it("names no student: only titles of works on show", () => {
    const text = JSON.stringify(data);
    expect(text).not.toContain("Minh Anh");
    expect(text).not.toContain("gone01");
  });
});

describe("what is sent and what is shown", () => {
  it("sends the question and the sections without their links", () => {
    const request = assistantRequest("Tuần này bao nhiêu lượt xem?", data);
    expect(request.question).toBe("Tuần này bao nhiêu lượt xem?");
    expect(request.today).toBe("2026-12-13");
    expect(request.sections).toHaveLength(data.sections.length);
    expect(request.sections[1]).toEqual({ id: "period-7", title: section("period-7").title, lines: expect.any(Array) });
    expect(JSON.stringify(request)).not.toContain("href");
  });

  it.each([
    ["numbers quoted from the data", "Tuần này có 5 lượt xem; khu Anime giảm 65.0%."],
    ["a number written without its thousands comma", "Có 1234 lượt xem."],
    ["a number from the question", "Tranh 6 tuổi? Không có dữ liệu về tuổi."],
    ["no number at all", "Dữ liệu không có thông tin này."],
  ])("shows an answer with %s", (_, answer) => {
    const withBig = assistantData(byPeriod({ views_prev: 1234 }), works, 5);
    expect(groundedAnswer(answer, "Tranh 6 tuổi?", withBig)).toBe(true);
  });

  it.each([
    ["a sum the data does not give", "Cộng ba kỳ lại là 15 lượt xem."],
    ["a rounded number", "Khu Anime giảm khoảng 65%."],
    ["a guessed number", "Có lẽ khoảng 250 người đã xem."],
  ])("drops an answer with %s", (_, answer) => {
    expect(groundedAnswer(answer, "Bao nhiêu lượt xem?", data)).toBe(false);
  });

  it("links the sections an answer used, in the data's order, and ignores ids it does not know", () => {
    expect(sourcesOf(["months", "nope", "waiting", "months"], data)).toEqual([
      { title: "Việc đang chờ admin", href: "/admin#todo" },
      { title: "Theo tháng, 12 tháng gần nhất", href: "/admin?xem=duyet" },
    ]);
  });
});
