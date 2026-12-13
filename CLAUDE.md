# Mini Museum: quy ước dự án

Đọc cho cả người và AI agent. Cách chạy và cấu trúc thư mục: [README.md](README.md). Code chia lớp thế nào và
đặt code mới ở đâu: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Việc cần làm: [docs/PLAN.md](docs/PLAN.md).

## Ngôn ngữ

- Chữ trên giao diện, tài liệu trong `docs/`: tiếng Việt.
- Giao diện có thêm tiếng Anh (nút EN/VI, P1.13): chữ mới trên giao diện viết cả hai thứ tiếng bằng
  `<T vi="…" en="…" />`; `aria-label`, `placeholder` và chữ vẽ trên canvas dùng `useT()`.
- Comment trong code, tên biến, commit message: tiếng Anh.

## Viết code

- Không có Prettier. Giữ dòng khoảng 120 ký tự như code đang có, và đừng chạy công cụ format lại cả file: diff sẽ lẫn
  thay đổi thật với đổi định dạng.
- Trang và API lấy dữ liệu tranh qua `src/lib/artworks/repository.ts`, không đọc thẳng `catalog.json`. Khi chuyển
  sang Supabase (DB.5) chỉ file đó đổi. Hàm đọc dữ liệu công khai dùng `"use cache"` với
  `cacheTag(ARTWORKS_CACHE_TAG)`; dữ liệu riêng của một người (vd. `listMyArtworks`) thì không cache.
- Mã tranh hay bước tour sai phải trả 404 thật. Với Cache Components, `notFound()` trong trang chạy sau khi trang đã
  gửi 200, nên `src/proxy.ts` kiểm tra mã trước (qua `artworkPageExists`, `tourStepExists` trong repository). Thêm
  route động mới mà mã sai phải 404 thì thêm nó vào `matcher` của proxy.
- **Mã tác phẩm (6 ký tự) không bao giờ đổi:** nó nằm trong mã QR đã in. Đổi tên, ảnh hay trạng thái thì giữ mã.
- `next/image` chỉ dùng các chiều rộng trong `next.config.ts` (mỗi cặp ảnh và chiều rộng là một lần tính phí trên
  Vercel). Cần thêm cỡ thì nói lý do trong PR.
- Phòng 3D: thứ gì đổi theo từng khung hình (vị trí, bản đồ nhỏ, người xem khác) cập nhật qua `ref` trong
  `useFrame` hoặc `requestAnimationFrame`, không qua state của React. Thử nhiều tranh bằng `/gallery/3d?demo=300`
  (chỉ có trên bản dev).
- Ảnh và dữ liệu tranh do `npm run import:drive` và `npm run images` tạo; sửa tay `catalog.json` được (tên, người
  vẽ, mô tả, `rotate`, `status`), script không ghi đè các trường đó.

## Trẻ em và dữ liệu

- Người vẽ là học sinh: chỉ hiện tên hiển thị, không lưu lớp, trường, địa chỉ, số điện thoại.
- Người xem phòng 3D là ẩn danh: không thu thập gì, tên và nhân vật tạo từ id ngẫu nhiên, biểu cảm là danh sách cố
  định. Không thêm chỗ nào cho người xem tự gõ chữ mà người khác thấy được.
- Lượt xem (P3.9) chỉ là một con số cho mỗi tranh mỗi ngày: không thêm cookie, địa chỉ IP hay mã người xem vào thống kê.
- Không commit khóa. `.env.local` đã nằm trong `.gitignore`. `SUPABASE_SECRET_KEY` chỉ dùng qua
  `src/lib/supabase/admin.ts` (có `server-only`), trong Server Action đã kiểm tra người gọi và quyền của họ.

## Trước khi push

- `npm run lint -- --max-warnings=0`, `npm run typecheck`, `npm test`, `npm run test:check`, `npm run test:e2e`.
  CI chạy lại các bước này và build.
- Test theo [docs/TESTING.md](docs/TESTING.md): logic thuần thì unit test cạnh file; luồng người xem thì e2e trong file
  của luồng đó (`e2e/flows.json`). Không tạo file e2e ngoài sổ luồng, không skip test mà không ghi `(until <mã việc>)`.
- Xong một việc trong `docs/PLAN.md` thì đánh dấu `[x]` trong cùng commit hoặc PR, ghi ngắn đã làm gì.
- Đổi cách chạy, lệnh, biến môi trường hay cấu trúc thư mục thì sửa README.md và tài liệu liên quan cùng lúc.

