import { dayTime, int, pct, signedPct, usd, waited } from "@/lib/admin/format";
import { aiSpentThisMonth, monthRows, periodViews, PERIODS, type DbStats, type Period } from "@/lib/admin/stats/read";
import { countShown, DECISIONS, reviewTime, themeRows, worksWithViews } from "@/lib/admin/stats/report";
import { dashboardHref } from "@/lib/admin/stats/views";
import { onlyNumbersFrom } from "@/lib/admin/grounded";
import { unreadLists, type OtherWaiting } from "@/lib/admin/stats/alerts";
import { budgetUse, MIN_BASE, WAIT_HOURS } from "@/lib/admin/stats/thresholds";
import { ACCOUNT_STATUSES } from "@/lib/admin/accounts/read";
import { WORK_STATUSES } from "@/lib/admin/works/read";
import { type PublicArtwork } from "@/lib/artworks/schema";

/**
 * What the admin assistant may read (P4.7), worked out here from the dashboard's own numbers: the same functions as
 * /admin, so an answer never disagrees with the page. Nothing here writes anything, and nothing is about one
 * student: counts, percentages, section names and the titles of works on show (public already).
 *
 * The AI gets these sections and the question, and nothing else (src/lib/ai/admin-assistant.ts). An answer with a
 * number that is in neither is thrown away (`groundedAnswer`): it may quote, never count.
 */

/** One part of the data: what it is about, the admin page that shows it, and the facts as sentences. */
export type DataSection = { id: string; title: string; href: string; lines: string[] };
export type AssistantData = { today: string; sections: DataSection[] };

/** How many of the most viewed works each period lists. */
const TOP_WORKS = 5;

/**
 * `byPeriod` is admin_stats() for each period of the statistics page; works are those on show. `budgetUsd`: the monthly
 * AI budget the admins set (/admin/settings). `other`: the lists that wait outside admin_stats().
 */
export function assistantData(
  byPeriod: Record<Period, DbStats>,
  works: PublicArtwork[],
  budgetUsd: number,
  other: OtherWaiting = {},
): AssistantData {
  const stats = byPeriod[30];
  return {
    today: stats.today,
    sections: [
      waitingSection(stats, other),
      ...PERIODS.map((p) => periodSection(byPeriod[p], works)),
      shownSection(works),
      statusSection(stats),
      monthSection(stats, budgetUsd),
      GUIDE,
    ],
  };
}

function waitingSection(stats: DbStats, other: OtherWaiting): DataSection {
  const { works, accounts, admin_requests: adminRequests, profiles } = stats.waiting;
  const { reports, edits, removals } = other;
  const since = (at: string) => `${dayTime(at)}, đã chờ ${waited((Date.parse(stats.now) - Date.parse(at)) / 36e5)}`;
  const lines = [
    `Tranh chờ duyệt: ${int(works.count)}; trong đó quá ${WAIT_HOURS.mid} giờ: ${int(works.over_24h)}, quá ` +
      `${WAIT_HOURS.bad} giờ: ${int(works.over_48h)}, AI gắn cờ cần xem kỹ: ${int(works.flagged)}.`,
    `Mục tiêu: trả lời tranh học sinh gửi trong ${WAIT_HOURS.bad} giờ.`,
    `Tài khoản học sinh chờ xác nhận: ${int(accounts.count)}.`,
    `Hồ sơ (tên hiển thị, lời giới thiệu) chờ duyệt: ${int(profiles)}.`,
  ];
  if (works.oldest) lines.splice(1, 0, `Tranh chờ lâu nhất được gửi lúc ${since(works.oldest)}.`);
  if (accounts.oldest) lines.push(`Tài khoản chờ lâu nhất đăng ký lúc ${since(accounts.oldest)}.`);
  if (reports) lines.push(`Tranh bị báo cáo: ${int(reports.works)}; cần xem ngay: ${int(reports.serious)}.`);
  if (edits) lines.push(`Bản sửa tranh đang trưng bày chờ duyệt: ${int(edits.count)}.`);
  if (removals) lines.push(`Tranh học sinh xin gỡ: ${int(removals.count)}.`);
  if (adminRequests) lines.push(`Giáo viên xin quyền quản trị: ${int(adminRequests.count)}.`);
  const unread = unreadLists(other);
  if (unread.length > 0) lines.push(`Chưa đọc được danh sách ${unread.join(", ")}: không biết có việc chờ hay không.`);
  return { id: "waiting", title: "Việc đang chờ admin", href: "/admin#todo", lines };
}

function periodSection(stats: DbStats, works: PublicArtwork[]): DataSection {
  const ky = `${stats.days} ngày`;
  const { views, change } = periodViews(stats);
  const { sent, sent_prev, approved, approved_prev } = stats.period;
  const lines = [
    change === null
      ? `Lượt xem: ${int(views)}; ${ky} trước đó: ${int(stats.views_prev)}, dưới ${MIN_BASE} nên không so.`
      : `Lượt xem: ${int(views)}; ${ky} trước đó: ${int(stats.views_prev)}; thay đổi ${signedPct(change)}.`,
    `Học sinh gửi ${int(sent)} tranh, ${int(approved)} tranh được duyệt; ${ky} trước đó: gửi ${int(sent_prev)}, ` +
      `duyệt ${int(approved_prev)}.`,
  ];

  const decisions = DECISIONS.map((d) => `${d.label} ${int(stats.decisions[d.id] ?? 0)}`).join(", ");
  lines.push(`Quyết định của admin: ${decisions}.`);
  const review = reviewTime(stats.review_hours);
  if (review.medianHours !== null && review.onTime !== null) {
    lines.push(
      `Thời gian từ lúc gửi tới lúc có quyết định (${int(review.decided)} tranh): trung vị ` +
        `${waited(review.medianHours)}; ${pct(review.onTime)} có quyết định trong ${WAIT_HOURS.bad} giờ.`,
    );
  }

  for (const r of themeRows(works, stats).filter((r) => r.works > 0)) {
    const moved = r.change === null ? "" : `, ${signedPct(r.change)} so với ${ky} trước đó`;
    lines.push(`Khu ${r.label}: ${int(r.views)} lượt xem cho ${int(r.works)} tranh${moved}.`);
  }

  const viewed = worksWithViews(works, stats.views_by_code);
  const top = viewed.filter((w) => w.recent > 0).slice(0, TOP_WORKS);
  top.forEach((w, i) => {
    const where = `mã ${w.code}, khu ${w.section}`;
    lines.push(`Xem nhiều thứ ${i + 1}: “${w.title}” (${where}), ${int(w.recent)} lượt.`);
  });
  const unseen = viewed.filter((w) => w.recent === 0).length;
  lines.push(`Tranh chưa có lượt xem nào: ${int(unseen)} trên ${int(works.length)} tranh đang triển lãm.`);

  return {
    id: `period-${stats.days}`,
    title: `${ky} qua, từ ${stats.since} đến ${stats.today}`,
    href: `/admin?ky=${stats.days}`,
    lines,
  };
}

function shownSection(works: PublicArtwork[]): DataSection {
  const { byTheme, byMedium } = countShown(works);
  const list = (counts: { label: string; count: number }[]) =>
    counts
      .filter((c) => c.count > 0)
      .map((c) => `${c.label} ${int(c.count)}`)
      .join(", ");
  return {
    id: "shown",
    title: "Tranh đang triển lãm",
    href: "/admin/artworks",
    lines: [
      `Đang triển lãm ${int(works.length)} tranh, kể cả tranh nhập từ Google Drive.`,
      `Theo khu: ${list(byTheme) || "chưa có"}.`,
      `Theo chất liệu: ${list(byMedium) || "chưa có"}.`,
    ],
  };
}

function statusSection(stats: DbStats): DataSection {
  const list = (statuses: readonly { id: string; label: string }[], counts: Record<string, number>) =>
    statuses.map((s) => `${s.label} ${int(counts[s.id] ?? 0)}`).join(", ");
  return {
    id: "statuses",
    title: "Tranh và tài khoản theo trạng thái",
    href: dashboardHref({ view: "trien-lam", period: 30, theme: null }),
    lines: [
      `Tranh học sinh gửi qua web (không tính tranh nhập từ Google Drive): ` +
        `${list(WORK_STATUSES, stats.works_by_status)}.`,
      `Tài khoản: ${list(ACCOUNT_STATUSES, stats.accounts_by_status)}.`,
    ],
  };
}

function monthSection(stats: DbStats, budgetUsd: number): DataSection {
  const spent = aiSpentThisMonth(stats);
  return {
    id: "months",
    title: "Theo tháng, 12 tháng gần nhất",
    href: dashboardHref({ view: "duyet", period: 30, theme: null }),
    lines: [
      ...monthRows(stats).map(
        (m) =>
          `Tháng ${m.month}: học sinh gửi ${int(m.sent)} tranh, duyệt ${int(m.approved)}; gọi AI ` +
          `${int(m.aiChecks)} lần, chi phí ${usd(m.aiCostUsd)}.`,
      ),
      `Ngân sách AI (đặt ở trang Cài đặt): ${budgetUsd} USD mỗi tháng; tháng này đã dùng ${usd(spent)}, ` +
        `${budgetUse(spent, budgetUsd)}.`,
      "Chi phí AI ở đây là mọi lần gọi AI: xem tranh, gợi ý cho học sinh, giọng đọc, tranh tương tự, tóm tắt, trợ lý.",
    ],
  };
}

/** What each admin page does, so the assistant can say where to go and what to press. */
const GUIDE: DataSection = {
  id: "guide",
  title: "Các trang quản trị và cách làm",
  href: "/admin",
  lines: [
    "Trang Tổng quan (/admin): trang đầu của khu quản trị: việc cần làm, số liệu 7, 30 hoặc 90 ngày, tóm tắt bằng " +
      "lời, nút Tải file Excel.",
    "Trang Duyệt tranh (/admin/review): xem từng tranh chờ duyệt rồi bấm Duyệt, Yêu cầu sửa (kèm lời nhắn cho " +
      "học sinh) hoặc Từ chối. Ô AI cho biết tranh nào cần xem kỹ và vì sao; AI không tự duyệt hay từ chối.",
    "Trang Tranh (/admin/artworks): tìm tranh theo tên hoặc mã; sửa tên, khu, chất liệu, mô tả; mục \"Ẩn khỏi " +
      "triển lãm\" (hiện lại được bất cứ lúc nào); mục \"Gỡ hẳn\" khi học sinh xin gỡ hoặc tranh vi phạm (không " +
      "hiện lại được, ảnh công khai bị xoá). Mã tranh và mã QR không bao giờ đổi; số trên nhãn thì " +
      "có: ẩn, hiện lại hay gỡ tranh thì in lại nhãn của các tranh phía sau. Tranh mới duyệt nhận số cuối.",
    "Trang Báo cáo (/admin/reports): tranh bị người xem báo cáo, kèm lý do và số lần; đánh dấu đã xử lý, " +
      "ẩn tranh luôn nếu cần.",
    "Trang In nhãn (/admin/labels): in nhãn có số, tên tranh, người vẽ và mã QR để dán cạnh tranh.",
    "Trang Thuyết minh (/admin/narration): viết lời thuyết minh cho từng tranh, tải lên file ghi âm hoặc tạo giọng " +
      "đọc AI, giữ hay bỏ bản thu của học sinh, rồi bấm Lưu.",
    "Tranh nhập từ Google Drive sửa ở trang Tranh như tranh khác.",
    "Trang Tài khoản (/admin/accounts): xác nhận tài khoản học sinh khi trường đã có phiếu đồng ý của phụ huynh; " +
      "khoá và mở khoá; đổi tên hiển thị; duyệt tên và lời giới thiệu học sinh sửa; xoá tài khoản. Chỉ " +
      "super_admin cấp hoặc thu quyền admin.",
    "Trang Tour (/admin/tour): thêm, bớt điểm dừng, kéo thả hoặc bấm lên, xuống để đổi thứ tự, sửa lời dẫn, rồi " +
      "bấm Lưu. Thứ tự tour cũng là số trên nhãn in và thứ tự tranh trong phòng 3D: đổi thì in lại nhãn.",
    "Trang Khu trưng bày (/admin/themes): danh sách khu (ảnh, tên, chữ cái, màu, số tranh); đổi thứ tự, thêm khu " +
      "rồi bấm \"Lưu các khu\"; chuyển hết tranh của một khu sang khu khác; chỉ xoá được khu không còn tranh. Bấm " +
      "\"Sửa\" để mở trang của khu: sửa tên, mô tả, lời giới thiệu (Việt, Anh), chữ cái mã phòng 3D, màu phòng, " +
      "\"Nhận tranh mới\" (bỏ chọn thì học sinh không chọn khu đó cho tranh mới, tranh cũ vẫn trưng bày), ảnh của " +
      "khu (tranh đang trưng bày của khu hoặc ảnh tải lên), rồi bấm \"Lưu khu\"; chọn vài tranh để chuyển sang khu " +
      "khác, hoặc lấy tranh từ khu khác về. Mục \"Bộ màu phòng 3D\": tạo bộ màu từ ba màu (tường, màu nhấn, sàn) " +
      "hoặc chỉnh cả 11 màu, sửa, xoá bộ màu tự tạo chưa khu nào dùng. Đổi chữ cái hay chuyển tranh thì mã phòng 3D " +
      "đổi: in lại nhãn.",
    "Trang Chất liệu (/admin/mediums): danh sách chất liệu tranh (bút bi, chì màu, màu nước…) theo thứ tự trong form " +
      "đăng tranh và bộ lọc; mỗi chất liệu có mã (chỉ đặt khi thêm, không đổi được), tên tiếng Việt và tiếng Anh, " +
      "gợi ý cho AI (tiếng Anh, tả tranh vẽ bằng chất liệu đó trông ra sao), cách xem tranh (Việt, Anh, không bắt " +
      "buộc, hiện ở trang tranh), \"Nhận tranh mới\" (bỏ chọn thì học sinh không chọn được cho tranh mới, tranh cũ " +
      "vẫn giữ) và số tranh đang dùng. Đổi thứ tự, sửa, bấm \"Thêm chất liệu\", rồi bấm \"Lưu các chất liệu\"; chỉ " +
      "xoá được chất liệu chưa tranh nào dùng.",
    "Trang Lịch sử thao tác (/admin/history): ai đã làm gì, lúc nào, với tranh hay tài khoản nào; lọc theo loại " +
      "việc, người làm, khoảng ngày. Chỉ xem, không sửa hay xoá được.",
    "Trang Cài đặt (/admin/settings): \"Nhận tranh và bản sửa\" (bỏ chọn thì học sinh không gửi được tranh mới, " +
      "bản sửa hay nhờ AI gợi ý; tranh đang tải lên vẫn gửi xong, học sinh vẫn huỷ bản sửa, xoá tranh và xin gỡ " +
      "tranh được), lời báo cho học sinh (Việt, Anh, tối đa 300 ký tự, hiện ở trang đăng tranh và trang sửa tranh), " +
      "số tranh mỗi học sinh gửi được trong 24 giờ (1–100) và ngân sách AI mỗi tháng (0–100 USD, trang Tổng quan " +
      "so chi phí AI với số này); bấm \"Lưu cài đặt\".",
    "Trợ lý (/admin/assistant) chỉ đọc số liệu; nó không duyệt, sửa, xoá hay đổi quyền được.",
  ],
};

/** The question and the data, as the AI gets them: the links stay on the server. */
export function assistantRequest(question: string, data: AssistantData) {
  return {
    question,
    today: data.today,
    sections: data.sections.map(({ id, title, lines }) => ({ id, title, lines })),
  };
}

/** Whether every number in the answer is in the data or the question: the AI quoted, it did not add up or guess. */
export function groundedAnswer(answer: string, question: string, data: AssistantData): boolean {
  return onlyNumbersFrom(answer, [question, data.today, ...data.sections.flatMap((s) => [s.title, ...s.lines])]);
}

/** The sections an answer says it used, as links; unknown ids are dropped, each section listed once. */
export function sourcesOf(ids: string[], data: AssistantData): { title: string; href: string }[] {
  const wanted = new Set(ids);
  return data.sections.filter((s) => wanted.has(s.id)).map(({ title, href }) => ({ title, href }));
}
