/**
 * What each line of audit_log means, in words for /admin/history (P3.14), grouped by the job it belongs to. Every
 * action the `audit_log_action_check` list in supabase/schema.sql allows has a name here (labels.test.ts checks it):
 * a new action needs its line in both places.
 */
export const ACTION_GROUPS = [
  {
    id: "duyet",
    label: "Duyệt tranh",
    actions: {
      approve: "Duyệt tranh",
      request_changes: "Yêu cầu sửa tranh",
      reject: "Từ chối tranh",
      approve_edit: "Nhận bản sửa",
      reject_edit: "Không nhận bản sửa",
    },
  },
  {
    id: "tranh",
    label: "Tranh",
    actions: {
      hide: "Ẩn tranh",
      show: "Hiện lại tranh",
      remove: "Gỡ hẳn tranh",
      edit_artwork: "Sửa thông tin tranh",
      resolve_reports: "Đóng báo cáo",
      import: "Nhập tranh từ Drive",
    },
  },
  {
    id: "tai-khoan",
    label: "Tài khoản",
    actions: {
      confirm_account: "Xác nhận tài khoản",
      lock_account: "Khoá tài khoản",
      unlock_account: "Mở khoá tài khoản",
      rename_account: "Đổi tên hiển thị",
      approve_profile: "Duyệt hồ sơ",
      reject_profile: "Không duyệt hồ sơ",
      set_role: "Đổi quyền",
      delete_account: "Xoá tài khoản",
    },
  },
  {
    id: "trien-lam",
    label: "Triển lãm",
    actions: {
      save_tour: "Lưu tour",
      save_narration: "Lưu thuyết minh",
      save_themes: "Lưu các khu",
      save_theme: "Sửa một khu",
      move_theme_works: "Chuyển hết tranh của khu",
      move_work: "Chuyển tranh sang khu khác",
      delete_theme: "Xoá khu",
      save_palette: "Lưu bộ màu",
      delete_palette: "Xoá bộ màu",
      save_mediums: "Lưu các chất liệu",
      delete_medium: "Xoá chất liệu",
    },
  },
  {
    id: "cai-dat",
    label: "Cài đặt",
    actions: {
      save_settings: "Đổi cài đặt trang",
    },
  },
  {
    id: "hoc-sinh",
    label: "Học sinh tự làm",
    actions: {
      request_removal: "Xin gỡ tranh",
      cancel_removal: "Huỷ xin gỡ tranh",
      delete_own_work: "Xoá tranh chưa trưng bày",
      accept_rules: "Đồng ý quy định mới",
    },
  },
] as const;

export type ActionGroup = (typeof ACTION_GROUPS)[number];
export type GroupId = ActionGroup["id"];

const LABELS: Record<string, string> = Object.assign({}, ...ACTION_GROUPS.map((g) => g.actions));

/** Every action audit_log may hold. */
export const ACTIONS: string[] = Object.keys(LABELS);

/** An action's name; the code itself for one this page does not know yet. */
export function actionLabel(action: string): string {
  return Object.hasOwn(LABELS, action) ? LABELS[action] : action;
}

/** The actions of a group, for the filter. */
export function groupActions(id: GroupId): string[] {
  return Object.keys(ACTION_GROUPS.find((g) => g.id === id)?.actions ?? {});
}

/** The settings admin_save_settings() names in its note, in words. */
const SETTING_NAMES: Record<string, string> = {
  accepting: "nhận tranh",
  notice: "lời báo",
  notice_en: "lời báo tiếng Anh",
  submissions_per_day: "số tranh mỗi ngày",
  ai_budget_usd: "ngân sách AI",
};

/**
 * The note as the admin reads it. Most notes are already words (a lock's reason, a message to the student); a role
 * change keeps the new role's code, a settings change the settings' column names, accepting the rules the version.
 */
export function noteText(action: string, note: string | null): string | null {
  if (!note) return null;
  if (action === "set_role") {
    return note === "admin" ? "Cấp quyền admin" : note === "student" ? "Thu quyền admin" : note;
  }
  if (action === "accept_rules") return `Quy định phiên bản ${note}`;
  if (action === "save_settings") {
    return note
      .split(",")
      .map((key) => (Object.hasOwn(SETTING_NAMES, key) ? SETTING_NAMES[key] : key))
      .join(", ");
  }
  return note;
}
