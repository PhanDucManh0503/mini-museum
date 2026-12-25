# Mini Museum: quy ước dự án

Cho cả người và AI agent. Cách chạy, cấu trúc thư mục: [README.md](README.md). Chia lớp, đặt code mới ở đâu:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Việc cần làm: [docs/PLAN.md](docs/PLAN.md).

## Ngôn ngữ

- Chữ trên giao diện, tài liệu trong `docs/`: tiếng Việt. Comment, tên biến, commit message: tiếng Anh.
- Giao diện có thêm tiếng Anh (nút EN/VI, P1.13): chữ mới viết cả hai thứ tiếng bằng `<T vi="…" en="…" />`;
  `aria-label`, `placeholder`, chữ vẽ trên canvas dùng `useT()`. Chưa có bản dịch thì truyền chữ Việt vào `en` kèm
  `enLang="vi"`. Tên người vẽ hiện qua `<ArtistName>`.

## Viết code

- Không có Prettier. Dòng khoảng 120 ký tự; không format lại cả file (diff lẫn thay đổi thật với đổi định dạng).
- Trang và API lấy dữ liệu tranh qua `src/lib/artworks/repository.ts`, không đọc thẳng `sample.json` hay Supabase
  (DB.5). Hàm đọc dữ liệu công khai dùng `"use cache"` với `cacheTag(ARTWORKS_CACHE_TAG)`; dữ liệu
  riêng một người (vd. `listMyArtworks`) không cache. Server Action làm đổi trang công khai thì gọi
  `publicPagesChanged()` (`src/lib/artworks/public-pages.ts`), không gọi `updateTag` thẳng: hàm này xoá cache thêm
  một lần sau vài giây, để `/gallery`, tour, phòng 3D không giữ bản render xong ngay sau thay đổi.
- Mã tranh hay bước tour sai phải trả 404 thật. Với Cache Components, `notFound()` chạy sau khi trang đã gửi 200, nên
  `src/proxy.ts` kiểm tra trước (`artworkPageStatus`, `tourStepExists` trong repository). Route động mới cần 404 khi
  mã sai thì thêm kiểm tra vào `pageFor` của proxy (`matcher` đã gồm mọi trang).
- Tranh đã ẩn hay gỡ: proxy đọc trạng thái trong cơ sở dữ liệu ở mỗi request và chuyển link sang
  `/khong-trung-bay/<lý do>` (trang không đọc dữ liệu), không dựa vào trang tranh đã cache: Next có thể giữ một bản
  render xong ngay sau khi admin ẩn tranh (`src/lib/artworks/page-status.ts`).
- Khu trưng bày do admin quản lý trong bảng `themes` (DB.11): không viết cứng id hay tên khu trong code. Trang cần
  danh sách thì gọi `listSections()`; hiện khu của một tranh thì dùng `artwork.section` (tên, chữ cái, bộ màu).
- Chất liệu cũng do admin quản lý, trong bảng `mediums` (P3.14): không viết cứng id hay tên chất liệu. Trang cần danh
  sách thì gọi `listMediums()`; hiện chất liệu của một tranh thì dùng `artwork.mediumName`.
- **Mã tác phẩm (6 ký tự) không bao giờ đổi** (nằm trong mã QR đã in): đổi tên, ảnh hay trạng thái vẫn giữ mã.
- `next/image` chỉ dùng chiều rộng có trong `next.config.ts` (mỗi cặp ảnh và chiều rộng tính phí một lần trên Vercel).
  Thêm cỡ thì nêu lý do trong PR.
- Phòng 3D: thứ đổi theo từng khung hình (vị trí, bản đồ nhỏ, người xem khác) cập nhật qua `ref` trong `useFrame` hoặc
  `requestAnimationFrame`, không qua state React. Thử nhiều tranh: `/gallery/3d?demo=300` (chỉ bản dev).
- Có Supabase thì trang chỉ đọc cơ sở dữ liệu; không có (máy mới clone, e2e thường của CI) thì chỉ đọc triển lãm mẫu
  `src/lib/artworks/sample.json` (`sources.ts`), không bao giờ trộn hai nguồn. Sửa tranh trên bản thật ở
  `/admin/artworks`; sửa `sample.json` chỉ đổi bản mẫu. Tranh mới từ Drive: `npm run import:drive` ghi thẳng vào
  Supabase (không sửa `sample.json`); `npm run import:supabase` chỉ để chép bản mẫu vào project mới.

## Trẻ em và dữ liệu

- Người vẽ là học sinh: chỉ hiện tên hiển thị; không lưu lớp, trường, địa chỉ, số điện thoại.
- Giọng học sinh tự thu (3D.7) là dữ liệu cá nhân: nằm trong kho riêng tư tới khi giáo viên nghe và duyệt; không đưa
  cho AI. Thêm chỗ lưu hay hiện thông tin mới của học sinh thì sửa `src/lib/auth/rules.ts`, đổi `RULES_VERSION` và
  viết lại `RULES_CHANGES`: học sinh đã đồng ý bản cũ sẽ được hỏi đồng ý lại (P2.2). Sửa chữ không đổi ý thì giữ
  phiên bản.
- AI đang tắt (P4.9): không gửi tranh hay chữ của học sinh cho dịch vụ AI nào. Code gọi AI lấy khoá qua
  `src/lib/ai/switch.ts`; không đặt `AI_ENABLED=1` khi chưa có dịch vụ cho phép dùng với người dưới 18 tuổi.
- Người xem phòng 3D ẩn danh: không thu thập gì; tên và nhân vật tạo từ id ngẫu nhiên; biểu cảm là danh sách cố định.
  Không thêm chỗ cho người xem tự gõ chữ mà người khác thấy.
- Lượt xem (P3.9): một con số mỗi tranh mỗi ngày; không thêm cookie, địa chỉ IP hay mã người xem vào thống kê. Địa chỉ
  mạng chỉ dùng để giới hạn số lần (`src/lib/limits.ts`): băm, giữ trong bộ nhớ, không lưu hay ghi log.
- Không commit khóa (`.env.local` đã trong `.gitignore`). `SUPABASE_SECRET_KEY` chỉ dùng qua
  `src/lib/supabase/admin.ts` (có `server-only`), trong Server Action đã kiểm tra người gọi và quyền của họ.

## Trước khi push

- Chạy `npm run lint -- --max-warnings=0`, `npm run typecheck`, `npm test`, `npm run test:check`, `npm run test:e2e`;
  sửa `supabase/schema.sql` thì chạy thêm `npm run test:db`.
  CI chạy lại các bước này và build.
- Test theo [docs/TESTING.md](docs/TESTING.md): logic thuần thì unit test cạnh file; luồng người xem thì e2e trong file
  của luồng đó (`e2e/flows.json`). Không tạo file e2e ngoài sổ luồng; không skip test thiếu `(until <mã việc>)`.
- Xong một việc trong `docs/PLAN.md`: đánh `[x]` trong cùng commit hoặc PR, ghi ngắn đã làm gì.
- Đổi cách chạy, lệnh, biến môi trường hay cấu trúc thư mục: sửa README.md và tài liệu liên quan cùng lúc.
