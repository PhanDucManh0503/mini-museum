# Hướng dẫn cho giáo viên quản trị Mini Museum

**Bản nháp (P5.7).** Sửa lại sau buổi thử với lớp (P5.5) và khi nhà trường duyệt quy định (M10). Bản này viết cho
giáo viên dùng trang web, không cần biết về code. In ra hoặc gửi file PDF cho giáo viên.

Trang web: `https://trien-lam-tranh-thcs.vercel.app` · Khu quản trị: `/admin`

## 1. Vào khu quản trị

1. Mở trang web, bấm **Đăng nhập**, chọn Gmail của thầy cô.
2. Lần đầu: gõ tên hiển thị, chọn **Giáo viên, cán bộ nhà trường**, đánh dấu đồng ý quy định, bấm **Bắt đầu**.
3. Chờ người giữ quyền cao nhất (`super_admin`) cấp quyền. Có quyền rồi thì mở `/admin`, thấy **Khu quản trị**.

Khu quản trị tự đăng xuất khi để yên lâu. Dùng máy của trường hay máy chung thì bấm **Đăng xuất** khi xong.

## 2. Việc hằng tuần

| Việc | Ở đâu | Làm thế nào |
|------|-------|-------------|
| Xác nhận học sinh mới | **Tài khoản** → tab **Chờ xác nhận** | Chỉ bấm **Xác nhận** khi đã nhận [giấy đồng ý của phụ huynh](PARENT-CONSENT.md) và tên, email Google khớp danh sách lớp. Chưa xác nhận thì em chưa đăng tranh được. Không nhận ra là ai thì để chờ, đừng xác nhận. |
| Duyệt tranh mới | **Duyệt tranh** | Xem ảnh, ảnh quá trình, nghe **Lời giới thiệu em tự thu âm**, đọc tên tranh và lời giới thiệu. Rồi chọn **Duyệt**, **Yêu cầu sửa** hoặc **Từ chối** (hai nút sau cần lời nhắn; em thấy lời nhắn ở trang của em). |
| Duyệt bản sửa | **Duyệt tranh**, phần bản sửa | Xem bảng Trước/Sau, rồi duyệt hoặc không nhận. Tranh cũ vẫn trưng bày tới khi bản sửa được duyệt. |
| Xử lý báo cáo | **Báo cáo** | Người xem báo một tranh: xem tranh, ẩn nếu cần, rồi **Đánh dấu đã xử lý**. |

Không có AI xem trước giúp (đã tắt), nên thầy cô tự nhìn kỹ trước khi duyệt:

- Trong ảnh có họ tên thật, lớp, trường, số điện thoại, chữ ký hay khuôn mặt chụp thật không.
- Có hình ảnh hay lời lẽ bạo lực, nhạy cảm, xúc phạm ai không.
- Khu và chất liệu em chọn có đúng với tranh không.

## 3. Ẩn hay gỡ một tranh

Ở **Tranh**, mở tranh cần đổi:

- **Ẩn khỏi triển lãm**: tranh rời triển lãm, link và mã QR hiện "không còn trưng bày". **Hiện lại** được bất cứ lúc
  nào. Chưa chắc chắn thì luôn chọn Ẩn.
- **Gỡ hẳn**: chỉ dùng khi học sinh hay phụ huynh xin gỡ, hoặc tranh vi phạm quy định. Mọi file của tranh bị xoá (ảnh
  gốc, ảnh quá trình, bản thu âm, thuyết minh). **Không hoàn tác được**, kể cả nhóm kỹ thuật cũng không lấy lại được.

Mã tranh 6 ký tự (in trên nhãn QR) không bao giờ đổi, kể cả khi sửa tên hay ảnh.

## 4. Việc thỉnh thoảng

| Việc | Ở đâu |
|------|-------|
| Đổi tên hiển thị lộ họ tên thật, khoá hay xoá tài khoản | **Tài khoản** → mở tài khoản → **Đổi tên hiển thị**, **Khoá tài khoản**, **Xoá tài khoản** |
| In nhãn QR dán cạnh tranh | **In nhãn** |
| Khu trưng bày, chất liệu | **Khu trưng bày**, **Chất liệu** |
| Tour tham quan và thuyết minh | **Tour**, **Thuyết minh** |
| Tạm dừng nhận tranh (vd. hết đợt triển lãm) | **Cài đặt** → **Nhận tranh và bản sửa** |
| Xem ai đã làm gì | **Lịch sử thao tác** |
| Dẫn cả lớp tham quan | Phòng 3D → **Tham quan theo nhóm** → **Dẫn nhóm**, đọc mã cho lớp, xong bấm **Kết thúc nhóm** |

Chỉ người giữ quyền cao nhất cấp hay thu quyền admin của giáo viên khác.

## 5. Giữ an toàn thông tin học sinh

- Trên trang web học sinh chỉ có **tên hiển thị**. Tên lộ họ tên đầy đủ, lớp hay trường thì đổi trước khi xác nhận.
- Bản thu giọng của học sinh chỉ người quản trị nghe được tới khi thầy cô duyệt tranh. Chỉ duyệt khi đã nghe hết.
- Không chụp màn hình khu quản trị gửi lên nhóm chat; cần báo lỗi thì che tên và Gmail trước.
- Giữ giấy đồng ý của phụ huynh theo cách nhà trường quy định. Trang web không lưu giấy này.
- Phụ huynh xin gỡ tranh: **Gỡ hẳn** (mục 3), ghi lý do nếu cần.

## 6. Gặp lỗi

Ghi lại: trang nào (địa chỉ trên thanh trình duyệt), bấm gì, chữ báo lỗi hiện ra, mã tranh 6 ký tự nếu có. Chụp màn
hình (che tên, Gmail) rồi gửi cho: _(điền người liên hệ sau M10, `CONTACT_EMAIL`)_.

Nhóm kỹ thuật giữ phần chạy hệ thống (máy chủ, cơ sở dữ liệu, sao lưu hằng đêm); thầy cô không cần làm gì ở phần đó.
