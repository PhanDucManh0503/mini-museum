import { usd, waited } from "@/lib/admin/format";
import type { OpenReports } from "@/lib/admin/reports/group";
import { aiSpentThisMonth, type DbStats } from "./read";
import { budgetTone, budgetUse, TONE_ORDER, WAIT_HOURS, waitTone, type Tone } from "./thresholds";

// ─── what needs doing: at the top of /admin ──────────────────────────────────────────────────────────────────────

export type Alert = {
  id: string;
  tone: Tone;
  /** What is wrong, with its number. */
  title: string;
  /** How bad, against which target. */
  detail: string;
  /** Where to deal with it. */
  href: string;
  action: string;
};

/** Removal requests still waiting (P2.7), read apart from the statistics: see readRemovalRequests. */
export type RemovalRequests = { count: number; oldest: string | null } | null;

/** Edits of works on show waiting for an admin (P2.11): see readWaitingEdits. */
export type WaitingEdits = { count: number; oldest: string | null } | null;

/** What waits outside admin_stats(), each read on its own; null when it could not be read. */
export type OtherWaiting = { removals?: RemovalRequests; reports?: OpenReports | null; edits?: WaitingEdits };

/** The lists of `other` that were asked for and could not be read: nothing may be called empty because of them. */
export function unreadLists(other: OtherWaiting): string[] {
  const names = { reports: "báo cáo", edits: "bản sửa", removals: "yêu cầu gỡ tranh" } as const;
  return (Object.keys(names) as (keyof typeof names)[]).filter((k) => other[k] === null).map((k) => names[k]);
}

/**
 * What an admin should deal with, worst first. Empty when nothing is waiting. `budgetUsd`: the monthly AI budget
 * (/admin/settings).
 */
export function alerts(
  stats: DbStats,
  budgetUsd: number,
  { removals = null, reports = null, edits = null }: OtherWaiting = {},
): Alert[] {
  const list: Alert[] = [];
  const { works, accounts, admin_requests: adminRequests, profiles } = stats.waiting;

  if (works.count > 0) {
    const oldest = hoursSince(works.oldest, stats.now);
    const late = works.over_48h;
    list.push({
      id: "works",
      tone: waitTone(oldest),
      title:
        late > 0 ? `${late}/${works.count} tranh chờ duyệt quá ${WAIT_HOURS.bad} giờ` : `${works.count} tranh chờ duyệt`,
      detail: `Tranh chờ lâu nhất: ${waited(oldest ?? 0)}. Mục tiêu: trả lời trong 2 ngày.`,
      href: "/admin/review#queue",
      action: "Duyệt tranh",
    });
  }
  if (works.flagged > 0) {
    list.push({
      id: "flagged",
      tone: "mid",
      title: `${works.flagged} tranh AI gắn cờ cần xem kỹ`,
      detail: "Trong số tranh đang chờ duyệt; lý do ghi ở từng tranh.",
      href: "/admin/review#queue",
      action: "Xem tranh",
    });
  }
  if (reports && reports.works > 0) {
    const oldest = hoursSince(reports.oldest, stats.now);
    list.push({
      id: "reports",
      // A child's details, bullying or unsuitable content: the same day, whatever the wait.
      tone: reports.serious > 0 ? "bad" : waitTone(oldest),
      title:
        reports.serious > 0
          ? `${reports.works} tranh bị báo cáo, ${reports.serious} cần xem ngay`
          : `${reports.works} tranh bị báo cáo`,
      detail:
        reports.serious > 0
          ? "Có báo cáo về thông tin cá nhân, bắt nạt hoặc nội dung không phù hợp."
          : `Báo cáo cũ nhất: ${waited(oldest ?? 0)}.`,
      href: "/admin/reports",
      action: "Xem báo cáo",
    });
  }
  if (edits && edits.count > 0) {
    const oldest = hoursSince(edits.oldest, stats.now);
    list.push({
      id: "edits",
      tone: waitTone(oldest),
      title: `${edits.count} bản sửa tranh đang trưng bày chờ duyệt`,
      detail: `Chờ lâu nhất: ${waited(oldest ?? 0)}. Triển lãm vẫn hiện bản cũ tới khi duyệt.`,
      href: "/admin/review#edits",
      action: "Xem bản sửa",
    });
  }
  if (removals && removals.count > 0) {
    const oldest = hoursSince(removals.oldest, stats.now);
    list.push({
      id: "removals",
      tone: waitTone(oldest),
      title: `${removals.count} tranh học sinh xin gỡ`,
      detail: `Xin lâu nhất: ${waited(oldest ?? 0)}. Tranh vẫn trưng bày tới khi admin gỡ.`,
      href: "/admin/artworks?trang_thai=xin_go",
      action: "Gỡ tranh",
    });
  }
  if (accounts.count > 0) {
    const oldest = hoursSince(accounts.oldest, stats.now);
    list.push({
      id: "accounts",
      tone: waitTone(oldest),
      title: `${accounts.count} tài khoản chờ xác nhận`,
      detail: `Chờ lâu nhất: ${waited(oldest ?? 0)}. Chưa xác nhận thì học sinh chưa đăng tranh được.`,
      href: "/admin/accounts?xem=cho-xac-nhan",
      action: "Xác nhận",
    });
  }
  if (adminRequests && adminRequests.count > 0) {
    const oldest = hoursSince(adminRequests.oldest, stats.now);
    list.push({
      id: "admin_requests",
      tone: waitTone(oldest),
      title: `${adminRequests.count} giáo viên xin quyền quản trị`,
      detail: `Chờ lâu nhất: ${waited(oldest ?? 0)}. Chỉ người giữ quyền cao nhất cấp được quyền này.`,
      href: "/admin/accounts?xem=xin-quyen",
      action: "Xem",
    });
  }
  if (profiles > 0) {
    list.push({
      id: "profiles",
      tone: "mid",
      title: `${profiles} tên hoặc giới thiệu mới chờ duyệt`,
      detail: "Trong lúc chờ, trang hồ sơ vẫn hiện tên và giới thiệu cũ.",
      href: "/admin/accounts?xem=cho-duyet-ho-so",
      action: "Duyệt",
    });
  }
  const spent = aiSpentThisMonth(stats);
  const tone = budgetTone(spent, budgetUsd);
  if (tone !== "good") {
    list.push({
      id: "ai-budget",
      tone,
      title: `Chi phí AI tháng này ${usd(spent)}`,
      detail: `${budgetUse(spent, budgetUsd)}/tháng.`,
      href: "/admin#numbers",
      action: "Xem chi phí",
    });
  }
  return list.sort((a, b) => TONE_ORDER.indexOf(a.tone) - TONE_ORDER.indexOf(b.tone));
}

function hoursSince(from: string | null, now: string): number | null {
  return from ? (new Date(now).getTime() - new Date(from).getTime()) / 3_600_000 : null;
}
