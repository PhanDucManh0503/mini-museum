/**
 * The rules a person accepts at the welcome step. A short draft until the full rules page (P2.2) exists.
 * Change RULES_VERSION whenever the text changes: each profile records which version its owner accepted.
 */
export const RULES_VERSION = "2026-12-11-draft";

export const RULES = [
  "Chỉ đăng tranh do chính em vẽ.",
  "Tên hiển thị là biệt danh, không ghi họ tên đầy đủ, lớp, trường hay số điện thoại.",
  "Không đăng nội dung bạo lực, phản cảm hoặc chế giễu người khác.",
  "Tranh được giáo viên duyệt trước khi hiện công khai; tài khoản mới cũng cần giáo viên xác nhận.",
  "Em có thể nhờ giáo viên xoá tài khoản và tranh của mình bất cứ lúc nào.",
] as const;
