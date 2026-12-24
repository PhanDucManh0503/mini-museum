import { describe, expect, it } from "vitest";
import { STATS, waiting, work } from "./fixture";
import { groundedIn, summaryFacts, summaryInput } from "./summary";

const works = [work("aaaaa1"), work("aaaaa2"), work("bbbbb1", { theme: "game" })];

describe("the statistics in words", () => {
  it("states the page's main numbers as sentences, each written the way the page writes it", () => {
    expect(summaryFacts(STATS, works, 5).map((f) => f.text)).toEqual([
      "Lượt xem 3 ngày: 5; kỳ trước có 2 lượt, dưới 10 nên chưa so được.",
      "Học sinh gửi 4 tranh, 3 tranh được duyệt (kỳ trước: gửi 2, duyệt 1).",
      "2 tranh có quyết định; chờ trung vị 16 giờ, 100% được trả lời trong 48 giờ (mục tiêu).",
      "Không có việc nào đang chờ admin.",
      "Khu xem nhiều nhất: Anime, 7 lượt cho 2 tranh.",
      "Khu giảm nhiều nhất: Anime, −65.0% lượt xem.",
      "Tranh xem nhiều nhất: “Tranh aaaaa2”, 5 lượt.",
      "1/3 tranh chưa có lượt xem nào trong kỳ.",
      "Chi phí AI tháng này: 0.0012 USD, 0% ngân sách 5 USD.",
    ]);
  });

  it("compares views once the period before had enough, and names the sections that moved most", () => {
    const stats = {
      ...STATS,
      views_prev: 10,
      views_by_code: [
        { code: "aaaaa1", recent: 30, prev: 20, total: 50 },
        { code: "bbbbb1", recent: 5, prev: 20, total: 25 },
      ],
    };
    const texts = summaryFacts(stats, works, 5).map((f) => f.text);
    expect(texts[0]).toBe("Lượt xem 3 ngày: 5, −50.0% so với 3 ngày trước đó (10).");
    expect(texts).toContain("Khu tăng nhiều nhất: Anime, +50.0% lượt xem.");
    expect(texts).toContain("Khu giảm nhiều nhất: Game, −75.0% lượt xem.");
  });

  it("lists what is waiting for an admin in one sentence", () => {
    const stats = waiting(
      { count: 3, oldest: "2026-12-10T07:00:00Z", over_48h: 1, flagged: 1 },
      { accounts: { count: 1, oldest: "2026-12-13T05:00:00Z" }, profiles: 2 },
    );
    expect(summaryFacts(stats, works, 5).find((f) => f.id === "waiting")?.text).toBe(
      "Đang chờ admin: 3 tranh chờ duyệt (1 tranh quá 48 giờ), 1 tranh AI gắn cờ cần xem kỹ, " +
        "1 tài khoản chờ xác nhận, 2 hồ sơ chờ duyệt.",
    );
  });

  it("never says nothing waits while a report, an edit, a removal or an admin request does, or could not be read", () => {
    const said = (other: Parameters<typeof summaryFacts>[3], stats = STATS) =>
      summaryFacts(stats, works, 5, other).find((f) => f.id === "waiting")?.text;
    const none = { count: 0, oldest: null };
    const read = { reports: { works: 0, serious: 0, oldest: null }, edits: none, removals: none };
    expect(said(read)).toBe("Không có việc nào đang chờ admin.");
    expect(said({ ...read, reports: { works: 1, serious: 0, oldest: null } })).toBe("Đang chờ admin: 1 tranh bị báo cáo.");
    expect(said({ ...read, edits: { count: 2, oldest: null }, removals: { count: 1, oldest: null } })).toBe(
      "Đang chờ admin: 2 bản sửa chờ duyệt, 1 tranh học sinh xin gỡ.",
    );
    expect(said(read, waiting({}, { admin_requests: { count: 1, oldest: null } }))).toBe(
      "Đang chờ admin: 1 giáo viên xin quyền quản trị.",
    );
    expect(said({ ...read, reports: null })).toBe("Chưa đọc được danh sách báo cáo.");
    expect(said({ reports: null, edits: { count: 1, oldest: null }, removals: null })).toBe(
      "Đang chờ admin: 1 bản sửa chờ duyệt. Chưa đọc được danh sách báo cáo, yêu cầu gỡ tranh.",
    );
  });

  it("leaves out what did not happen: no decisions, no views, no AI spending", () => {
    const quiet = { ...STATS, review_hours: [], views_by_day: [], views_by_code: [], ai_by_month: [] };
    expect(summaryFacts(quiet, works, 5).map((f) => f.id)).toEqual(["views", "works", "waiting", "unseen"]);
  });

  it("trusts a paragraph only when every number in it comes from the facts", () => {
    const input = summaryInput(STATS, summaryFacts(STATS, works, 5));
    expect(input.period).toBe("3 ngày, từ 2026-12-11 đến 2026-12-13");
    expect(groundedIn("Trong 3 ngày có 5 lượt xem; 2 tranh có quyết định, chờ trung vị 16 giờ.", input)).toBe(true);
    // Rounded, added up or made up: not in the facts.
    expect(groundedIn("Có khoảng 6 lượt xem.", input)).toBe(false);
    expect(groundedIn("Khu Anime giảm 65% lượt xem.", input)).toBe(false);
    expect(groundedIn("Mọi tranh đều được trả lời kịp thời.", input)).toBe(true);
  });
});
