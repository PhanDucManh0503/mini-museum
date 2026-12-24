/**
 * The site's rules (P2.2): one source for the full page (/rules) and the short list at the welcome step.
 *
 * The text must say what the site really does. When the site starts collecting or showing something new
 * (profile pictures in P2.3, AI in P4…), update it here, change RULES_VERSION and rewrite RULES_CHANGES: each profile
 * records the version its owner accepted, and students who accepted an earlier one must accept the new one before
 * they post, edit or change their profile again (rules-consent.ts, /rules/accept). A fix that changes nothing a
 * student agrees to (spelling, wording) keeps the version, so nobody is asked again for nothing.
 */
export const RULES_VERSION = "2026-12-21-draft-7";

/** What RULES_VERSION changed, in a few lines for a student who accepted an earlier version (/rules/accept). */
export const RULES_CHANGES = [
  "Khi tranh của em đã được duyệt và trưng bày, ảnh tranh cùng tên tranh, khu, chất liệu, nhân vật và lời giới thiệu được gửi cho AI Gemini của Google để tìm những tranh giống nhau, hiện ở mục \"Tranh tương tự\" dưới mỗi tranh.",
  "Tên người vẽ và tài khoản của em không được gửi. Như các phần AI khác, Google có thể dùng ảnh và chữ này để cải thiện sản phẩm của Google.",
] as const;

/** True until a teacher has approved the text (docs/PLAN.md P2.2): the page then says it is a draft. */
export const RULES_DRAFT = true;

/**
 * Where to report content and ask for data to be deleted: the super_admin account (D5).
 * Null until that account exists; the page then says the address is coming.
 */
export const CONTACT_EMAIL: string | null = null;

/** Shown at the welcome step, with a link to the full rules. */
export const RULES_SUMMARY = [
  "Chỉ đăng tranh do chính em vẽ.",
  "Tên hiển thị là biệt danh, không ghi họ tên đầy đủ, lớp, trường hay số điện thoại.",
  "Không đăng nội dung bạo lực, phản cảm hoặc chế giễu người khác.",
  "Bố mẹ em cần ký giấy đồng ý; giáo viên xác nhận tài khoản và duyệt tranh trước khi hiện công khai.",
  "Em có thể xin xoá tài khoản và tranh của mình bất cứ lúc nào.",
] as const;

/** A paragraph, or a list when it is an array. */
export type RuleBlock = string | readonly string[];

export type RuleSection = {
  /** Anchor on /rules, e.g. /rules#bao-cao. Other pages link to these: keep them stable. */
  id: string;
  title: string;
  blocks: readonly RuleBlock[];
};

export const RULE_SECTIONS: readonly RuleSection[] = [
  {
    id: "gioi-thieu",
    title: "Mini Museum là gì",
    blocks: [
      "Mini Museum là phòng tranh trực tuyến của học sinh. Ai cũng xem tranh, đi tour và quét mã QR được mà không cần tài khoản.",
      "Tài khoản chỉ dành cho học sinh muốn đăng tranh của mình. Em đăng nhập bằng tài khoản Google; Mini Museum không biết và không lưu mật khẩu của em.",
    ],
  },
  {
    id: "dong-y",
    title: "Trước khi em đăng tranh",
    blocks: [
      'Trước khi em đăng tranh, nhà trường cần bố mẹ em ký giấy đồng ý. Giáo viên chỉ xác nhận tài khoản khi đã nhận được giấy này. Nếu tài khoản của em đang "chờ xác nhận", em hãy hỏi giáo viên mỹ thuật.',
      "Lần đầu đăng nhập, em chọn một tên hiển thị và đồng ý với quy định này.",
    ],
  },
  {
    id: "cong-khai",
    title: "Thông tin nào được hiển thị",
    blocks: [
      "Mọi người chỉ thấy:",
      [
        "tên hiển thị em đã chọn;",
        "hình đại diện: một con vật em chọn từ bộ hình có sẵn, không phải ảnh chụp;",
        "lời giới thiệu ngắn về em, nếu em viết;",
        "những bức tranh của em đã được giáo viên duyệt, kèm tên tranh và lời giới thiệu em viết;",
        "giọng em, nếu em tự thu âm lời giới thiệu cho tranh: người xem nghe được ở trang tranh và trong phòng tranh 3D.",
      ],
      "Các thông tin này nằm ở trang hồ sơ của em, chỉ khi tài khoản đã được giáo viên xác nhận. Tên và lời giới thiệu mới chỉ hiện sau khi giáo viên duyệt. Trang hồ sơ không được đưa lên các công cụ tìm kiếm như Google.",
      "Mini Museum không bao giờ hiện email, họ tên thật, lớp, trường hay số điện thoại của em.",
    ],
  },
  {
    id: "du-lieu",
    title: "Mini Museum lưu gì về em",
    blocks: [
      [
        "Khi em đăng nhập, Google gửi cho Mini Museum email, họ tên và ảnh đại diện Google của em. Các thông tin này nằm trong hệ thống đăng nhập, không hiện ra ở đâu; chỉ thầy cô quản trị xem được, để biết tài khoản là của học sinh nào.",
        "Tên hiển thị, hình đại diện, lời giới thiệu (cả bản em mới sửa đang chờ duyệt), trạng thái tài khoản (chờ xác nhận, đang hoạt động, bị khoá) và ngày em đồng ý quy định.",
        "Tranh em đăng, tên tranh và lời giới thiệu, cùng ảnh quá trình vẽ và bản thu âm giọng em nếu em gửi. Bản thu âm chỉ giáo viên nghe được cho tới khi tranh được duyệt; xoá tranh thì bản thu âm cũng bị xoá.",
      ],
      "Mỗi đêm Mini Museum sao lưu các thông tin trên, cả ảnh và bản thu âm, để khôi phục được khi có sự cố. Bản sao lưu được mã hoá, chỉ người quản lý trang web mở được, và tự xoá sau tối đa 90 ngày: thông tin em đã xoá vẫn có thể còn trong bản sao lưu cho tới lúc đó, nhưng không hiện ra ở đâu.",
      "Người xem không có tài khoản thì Mini Museum không lưu gì về họ. Trong phòng tranh 3D, mỗi người chỉ là một nhân vật với tên ngẫu nhiên; vị trí và biểu cảm chỉ được gửi cho những người cùng khu lúc đó, không được lưu lại, và không có ô trò chuyện.",
      "Trang web chỉ dùng cookie để giữ em đăng nhập.",
    ],
  },
  {
    id: "cam",
    title: "Những điều không được làm",
    blocks: [
      [
        "Đăng tranh không phải do em vẽ, hoặc chép tranh của người khác rồi nhận là của mình.",
        "Ghi thông tin cá nhân của em hay của người khác (họ tên đầy đủ, lớp, trường, địa chỉ, số điện thoại, ảnh chụp mặt) vào tên hiển thị, tên tranh, lời giới thiệu hay bản thu âm.",
        "Đăng nội dung bạo lực, phản cảm, khiêu dâm, hoặc chế giễu, bắt nạt người khác.",
        "Dùng nhiều tài khoản, hoặc dùng tài khoản của người khác.",
      ],
      "Nếu vi phạm, tranh có thể bị gỡ và tài khoản có thể bị khoá. Khi tài khoản bị khoá, em thấy lý do ở trang Tài khoản.",
    ],
  },
  {
    id: "duyet",
    title: "Tranh được duyệt thế nào",
    blocks: [
      "Mọi bức tranh đều được giáo viên xem trước khi hiện công khai. Giáo viên có thể duyệt, nhờ em sửa lại, hoặc từ chối kèm lý do.",
      "Mini Museum dùng trí tuệ nhân tạo (AI) Gemini của Google để gợi ý, không để quyết định. Khi em bấm \"Nhờ AI gợi ý\" dưới ảnh trong form đăng tranh, một bản thu nhỏ của ảnh được gửi cho AI để gợi ý tên tranh, khu và chất liệu. Khi em bấm nút AI dưới ô giới thiệu, phần chữ em đã điền được gửi cho AI để sửa chính tả hoặc gợi ý câu mở đầu. Gợi ý chỉ vào form khi em bấm \"Dùng\", và em vẫn sửa được trước khi gửi.",
      "Giáo viên cũng có thể nhờ AI xem trước tranh đang chờ duyệt để biết chỗ nào cần xem kỹ. AI không tự duyệt hay từ chối tranh nào. Tên, email và tài khoản của em không được gửi cho AI.",
      "Mini Museum đang dùng gói miễn phí của Gemini: theo điều khoản của gói này, Google có thể dùng ảnh và chữ gửi lên để cải thiện sản phẩm của Google. Các nút AI trong form không bắt buộc: không bấm thì ảnh và chữ của em không được gửi cho AI lúc đăng tranh. Khi duyệt, giáo viên vẫn có thể nhờ AI xem tranh như ở trên.",
      "Khi tranh đã được duyệt và trưng bày, ảnh tranh cùng tên tranh, khu, chất liệu, nhân vật và lời giới thiệu được gửi cho AI để tìm những tranh giống nhau, hiện ở mục \"Tranh tương tự\" dưới mỗi tranh. Tên người vẽ và tài khoản của em không được gửi.",
    ],
  },
  {
    id: "bao-cao",
    title: "Báo cáo nội dung không phù hợp",
    blocks: [
      "Dưới mỗi bức tranh có nút \"Báo cáo\": chọn lý do rồi gửi, không cần đăng nhập. Báo cáo không ghi tên hay thông tin gì của người gửi.",
      "Nếu em thấy một tên hiển thị không phù hợp, hoặc thấy thông tin cá nhân của ai đó, em cũng có thể báo cho giáo viên mỹ thuật hoặc gửi email tới địa chỉ liên hệ bên dưới, kèm đường dẫn tới trang đó. Thầy cô sẽ xem và ẩn nội dung nếu cần.",
    ],
  },
  {
    id: "xoa-du-lieu",
    title: "Xin xoá tài khoản và tranh",
    blocks: [
      "Em hoặc bố mẹ em có thể xin xoá tranh, hoặc xoá cả tài khoản, bất cứ lúc nào: báo cho giáo viên mỹ thuật hoặc gửi email tới địa chỉ liên hệ bên dưới.",
      "Với từng bức tranh, em tự làm được ở trang \"Tác phẩm của tôi\": tranh chưa được trưng bày thì em xoá ngay; tranh đang trưng bày thì em bấm \"Xin gỡ tranh\" và giáo viên sẽ gỡ. Không cần nói lý do. Tài khoản bị khoá vẫn làm được.",
      "Khi tranh bị xoá hay gỡ, ảnh gốc, ảnh quá trình vẽ và bản thu âm của tranh cũng bị xoá; bản sao lưu cũ tự xoá sau tối đa 90 ngày. Máy của người đã xem tranh có thể còn giữ ảnh trong bộ nhớ tạm một thời gian.",
      "Khi tài khoản bị xoá, tên hiển thị, thông tin đăng nhập và tranh của em cũng bị xoá khỏi Mini Museum; bản sao lưu cũ tự xoá sau tối đa 90 ngày. Mã QR đã in của tranh sẽ không còn mở ra tranh đó.",
    ],
  },
  {
    id: "dich-vu",
    title: "Dịch vụ Mini Museum sử dụng",
    blocks: [
      [
        "Google: để em đăng nhập; Gemini của Google: AI gợi ý khi đăng tranh, giúp giáo viên duyệt tranh và tìm tranh tương tự.",
        "Supabase: nơi lưu tài khoản và tranh.",
        "GitHub: nơi giữ bản sao lưu đã mã hoá.",
        "Vercel: nơi chạy trang web; như mọi trang web, máy chủ ghi lại nhật ký truy cập trong thời gian ngắn để xử lý lỗi.",
      ],
    ],
  },
  {
    id: "phu-huynh",
    title: "Dành cho phụ huynh",
    blocks: [
      "Theo Luật Bảo vệ dữ liệu cá nhân (91/2025/QH15), việc đăng thông tin của trẻ từ 7 tuổi cần cả trẻ và cha mẹ hoặc người giám hộ đồng ý. Vì vậy tài khoản của học sinh chỉ được giáo viên xác nhận khi nhà trường đã nhận giấy đồng ý của phụ huynh; học sinh cũng tự đồng ý với quy định này khi đăng nhập lần đầu.",
      "Phụ huynh có thể hỏi những thông tin Mini Museum đang lưu về con, xin sửa hoặc xoá, hoặc rút lại đồng ý bất cứ lúc nào, qua giáo viên mỹ thuật hoặc địa chỉ liên hệ bên dưới.",
    ],
  },
  {
    id: "thay-doi",
    title: "Khi quy định thay đổi",
    blocks: [
      "Nếu Mini Museum bắt đầu lưu hoặc hiển thị thêm thông tin, quy định này sẽ được cập nhật trước, và em sẽ được hỏi đồng ý lại.",
    ],
  },
];
