# Thử nghiệm với một lớp (P5)

Kịch bản cho buổi thử nghiệm đầu tiên (P5.2) và câu hỏi phiếu góp ý (P5.3). Dùng khi nhà trường đã đồng ý và chọn lớp
(M10, P5.1). Kết quả buổi thử ghi vào P5.4 (lỗi, GitHub Issues) và P5.5 (tổng kết).

Mỗi bước có "Xong khi": điều người thử nhìn thấy trên màn hình. Không thấy đúng như vậy thì bước đó **chưa xong**: ghi
số bước và điều thấy được vào bảng ghi lỗi (cuối trang), rồi đi tiếp bước sau nếu được.

## Chuẩn bị (người tổ chức, trước buổi 1–2 ngày)

| #  | Việc | Xong khi |
|----|------|----------|
| C1 | Giáo viên đăng nhập `https://trien-lam-tranh-thcs.vercel.app/login` bằng Gmail, chọn **Giáo viên, cán bộ nhà trường**; người giữ quyền cao nhất vào `/admin/accounts` → **Cấp quyền admin**. | Giáo viên mở được `/admin`, thấy **Khu quản trị**. |
| C2 | In một trang nhãn từ `/admin/labels` (**In nhãn**) với 3–5 tranh đã duyệt; dán lên tường hoặc bàn. | Quét một nhãn bằng camera điện thoại mở đúng trang tranh. |
| C3 | Mỗi học sinh có một Gmail dùng được trên điện thoại (của em hoặc do trường cấp) và một bức tranh vẽ tay để chụp. | Danh sách đủ máy; không cần ghi tên thật của học sinh. |
| C4 | Wi-Fi của lớp vào được trang web; có 4G dự phòng. | Mở trang chủ trên 2 máy trong lớp. |
| C5 | Mở phiếu góp ý (link ở mục Phiếu góp ý), rút gọn link hoặc in mã QR của phiếu. | Mở được phiếu trên điện thoại, chưa đăng nhập Google. |
| C6 | Nhắc học sinh: tên hiển thị là biệt danh, **không ghi họ tên đầy đủ, lớp hay trường**. | Giáo viên đã đọc lại câu nhắc này trước lớp. |
| C7 | Phát [giấy đồng ý của phụ huynh](PARENT-CONSENT.md) trước buổi thử ít nhất một tuần, thu lại và đánh dấu vào danh sách lớp. | Mỗi em tham gia có giấy đã ký, chọn **Đồng ý** ở phần A. Em chưa có giấy thì chỉ xem triển lãm, không đăng tranh. |

Thời lượng gợi ý: 45 phút (10 phút đăng nhập, 15 phút đăng tranh, 10 phút xem triển lãm và tour, 10 phút phiếu góp ý).

## Kịch bản học sinh

| #   | Em làm | Xong khi |
|-----|--------|----------|
| H1  | Mở link hoặc quét mã QR giáo viên đưa. Trên trang chủ bấm **Đăng nhập**, chọn Gmail của em. | Hiện trang **Chào mừng đến Mini Museum**. |
| H2  | Gõ **Tên hiển thị** (biệt danh), chọn **Học sinh**, đánh dấu ô đồng ý quy định, bấm **Bắt đầu**. | Vào **Góc của em**, trạng thái tài khoản là **Chờ giáo viên xác nhận**. |
| H3  | Chờ giáo viên xác nhận (bước G2), rồi bấm **Kiểm tra lại**. | Trạng thái là **Đang hoạt động**. |
| H4  | Bấm **Đăng tranh**. Chụp bức tranh của em; nếu ảnh bị nghiêng thì bấm **Căn ảnh**, rồi **Dùng ảnh đã căn**. | Ảnh xem trước thẳng, thấy hết mép giấy. |
| H5  | Điền tên tranh và các ô còn lại. Nếu có ảnh chụp lúc đang vẽ, bấm **Thêm ảnh quá trình** (không bắt buộc). | Ảnh quá trình hiện dưới ảnh tranh. |
| H6  | Ở **Lời giới thiệu bằng giọng em** (không bắt buộc), bấm **Bắt đầu thu**, nói vài câu về tranh, bấm **Dừng thu**, nghe lại rồi **Giữ bản thu**. | Có dòng bản thu âm và nghe lại được. |
| H7  | Đánh dấu ô "Em là người vẽ bức tranh này…", bấm **Gửi tranh**. | Hiện **Đã gửi tranh, đang chờ giáo viên duyệt** và một mã tranh 6 ký tự. |
| H8  | Bấm **Xem tranh của em**. | Tranh vừa gửi có nhãn **Chờ duyệt**. |
| H9  | Sau khi giáo viên duyệt (bước G4), tải lại trang. | Nhãn đổi thành **Đã duyệt**. Nếu giáo viên **Yêu cầu sửa**, thấy nhãn **Cần sửa** và lời nhắn của giáo viên. |
| H10 | Vào trang chủ, bấm **Xem tất cả tác phẩm**, tìm tranh của em. | Tranh của em có trong triển lãm, đúng tên hiển thị. |
| H11 | Mở tranh, bấm **Xem trong phòng 3D**, đi lại trong phòng (kéo hoặc dùng nút trên màn hình), chạm vào một bức tranh. | Mở được tranh trong phòng 3D, nghe được giọng đọc nếu có. |
| H12 | Dùng camera quét một nhãn QR dán trong lớp. | Mở đúng trang của tranh trên nhãn. |
| H13 | Khi giáo viên dẫn nhóm (bước G6): trong phòng 3D, ở **Tham quan theo nhóm**, gõ **Mã nhóm** giáo viên đọc, bấm **Vào nhóm**. | Màn hình của em đi theo giáo viên. |
| H14 | Mở phiếu góp ý, trả lời. | Hiện trang cảm ơn của Google Form. |

## Kịch bản giáo viên

| #  | Thầy cô làm | Xong khi |
|----|-------------|----------|
| G1 | Mở `/admin` trên máy tính hoặc điện thoại. | Thấy **Tổng quan** và số tài khoản đang chờ. |
| G2 | Vào **Tài khoản**, tab chờ xác nhận: với mỗi học sinh trong lớp **đã có giấy đồng ý** (C7), bấm **Xác nhận**. Tên nào lộ họ tên thật thì **Đổi tên hiển thị** trước. | Danh sách chờ chỉ còn em chưa có giấy; học sinh bấm **Kiểm tra lại** thì thấy **Đang hoạt động**. |
| G3 | Vào **Duyệt tranh**. Với mỗi tranh: xem ảnh, ảnh quá trình, nghe **Lời giới thiệu em tự thu âm** và xem trong ảnh có họ tên thật, lớp, trường không. | Mở được đủ ảnh và bản thu của tranh. |
| G4 | Bấm **Duyệt**. Tranh cần sửa: ghi lời nhắn rồi **Yêu cầu sửa**. Tranh không trưng bày được: ghi lời nhắn rồi **Từ chối**. | Tranh rời danh sách chờ; tranh đã duyệt có trong `/gallery` và phòng 3D sau vài giây. |
| G5 | Mở **Báo cáo** (nếu có người xem báo tranh): đọc lý do, xử lý rồi đóng báo cáo. | Danh sách báo cáo trống. |
| G6 | Mở phòng 3D bằng tài khoản giáo viên, ở **Tham quan theo nhóm** bấm **Dẫn nhóm**, đọc mã cho cả lớp, đi qua 3–4 bức tranh, xong bấm **Kết thúc nhóm**. | Học sinh đã vào nhóm thấy màn hình đi theo; sau khi kết thúc thì thấy **Nhóm đã kết thúc**. |
| G7 | Sau buổi: ghi số học sinh đã xong từng bước (H1–H14) vào bảng tổng kết. | Bảng có đủ số để làm P5.5. |

## Ghi lỗi trong buổi

Một người (không phải giáo viên đứng lớp) giữ bảng này. Không ghi tên học sinh; ghi số thứ tự máy (Máy 1, Máy 2…).

| Máy | Loại máy, trình duyệt | Bước | Thấy gì (chép đúng chữ báo lỗi, chụp màn hình nếu được) |
|-----|-----------------------|------|---------------------------------------------------------|
|     |                       |      |                                                         |

Sau buổi: mỗi lỗi thành một GitHub Issue (P5.4), ảnh chụp màn hình che tên hiển thị và Gmail.

## Bảng tổng kết

| Bước | Số em làm | Số em xong | Ghi chú |
|------|-----------|------------|---------|
| H1–H3 đăng nhập, được xác nhận | | | |
| H4–H8 đăng tranh | | | |
| H9–H10 thấy tranh trong triển lãm | | | |
| H11 phòng 3D | | | |
| H12 quét QR | | | |
| H13 tour nhóm | | | |
| H14 phiếu góp ý | | | |

## Phiếu góp ý (Google Form)

Phiếu đã tạo (24/12/2026): <https://docs.google.com/forms/d/e/1FAIpQLSfSHqHMQpbFjZsDT2Fcbj-Y8pdxtYL5TNbeP72h56h9sINkLg/viewform>. Mạnh giữ quyền sửa; ai có link đều trả lời được, không cần đăng nhập.

Phiếu không đăng nhập, không thu email (Google Form → Cài đặt → Câu trả lời: tắt "Thu thập địa chỉ email" và "Giới hạn
1 câu trả lời"). **Không hỏi** họ tên, lớp, trường, số điện thoại hay Gmail. Giới thiệu đầu phiếu: "Phiếu này không hỏi
tên em. Em trả lời thật lòng để nhóm làm trang web dễ dùng hơn."

| # | Câu hỏi | Kiểu trả lời |
|---|---------|--------------|
| 1 | Em là | Một lựa chọn: Học sinh / Giáo viên |
| 2 | Em dùng máy gì? | Một lựa chọn: Điện thoại Android / iPhone / Máy tính bảng / Máy tính |
| 3 | Đăng một bức tranh lên Mini Museum có dễ không? | Thang 1–5 (1 rất khó, 5 rất dễ) |
| 4 | Bước nào làm em lúng túng nhất? | Nhiều lựa chọn: Đăng nhập Gmail / Điền tên và đồng ý quy định / Chụp và căn ảnh / Thu giọng giới thiệu / Gửi tranh / Tìm tranh trong triển lãm / Phòng 3D / Quét mã QR / Vào nhóm tham quan / Không có bước nào |
| 5 | Em có gặp lỗi không? Nếu có, lỗi đó hiện ra lúc nào và trên màn hình ghi gì? | Đoạn văn ngắn (không bắt buộc) |
| 6 | Em thích phần nào nhất? | Một lựa chọn: Triển lãm tranh / Phòng 3D / Tour tham quan / Tham quan theo nhóm / Nghe giọng giới thiệu / Khác |
| 7 | Em có muốn đăng thêm tranh lên Mini Museum không? | Một lựa chọn: Có / Có thể / Không |
| 8 | Em muốn nhóm sửa hay thêm gì? | Đoạn văn ngắn (không bắt buộc) |

Câu 5 và 8 là chữ tự do: trước khi chép vào Issue, bỏ mọi tên người, lớp, trường nếu học sinh lỡ ghi.
