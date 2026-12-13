/**
 * Why a visitor reports a work (P2.8): a fixed list, no free text. The ids must match the check on reports.reason in
 * supabase/schema.sql (reasons.test.ts keeps them in step). Wording follows the rules page, "Những điều không được
 * làm".
 */
export const REPORT_REASONS = [
  {
    id: "personal_info",
    vi: "Lộ thông tin cá nhân (họ tên đầy đủ, lớp, trường, số điện thoại…)",
    en: "Shows personal details (full name, class, school, phone…)",
  },
  {
    id: "not_own_work",
    vi: "Không phải tranh của bạn ấy vẽ, hoặc chép tranh người khác",
    en: "Not drawn by this student, or copied from someone else",
  },
  {
    id: "inappropriate",
    vi: "Bạo lực, phản cảm hoặc không phù hợp với học sinh",
    en: "Violent, offensive or not suitable for students",
  },
  {
    id: "bullying",
    vi: "Chế giễu, bắt nạt người khác",
    en: "Mocks or bullies someone",
  },
  {
    id: "other",
    vi: "Lý do khác (giáo viên sẽ xem lại)",
    en: "Something else (a teacher will take a look)",
  },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["id"];

export function isReportReason(value: unknown): value is ReportReason {
  return REPORT_REASONS.some((r) => r.id === value);
}
