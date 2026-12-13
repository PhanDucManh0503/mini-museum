# Mini Museum

Phòng tranh trực tuyến của học sinh: xem tranh theo khu, đi tour có thuyết minh, quét mã QR trên nhãn tranh để mở
trang của bức tranh, và dạo phòng tranh 3D cùng người khác.

Bản đang chạy: https://trien-lam-tranh-thcs.vercel.app · Kế hoạch và phân việc: [docs/PLAN.md](docs/PLAN.md)

## Kiến trúc

![Kiến trúc Mini Museum: trình duyệt, Next.js trên Vercel, Supabase và dịch vụ AI](docs/figures/architecture.png)

- **Trình duyệt → Next.js trên Vercel.** Trang công khai, tài khoản học sinh và khu quản trị đều gọi `src/lib`; quyền
  được kiểm ở đây trước khi đọc hay ghi.
- **Supabase** giữ dữ liệu (Postgres), ảnh (Storage), đăng nhập Google (Auth) và kênh xem cùng nhau trong phòng 3D
  (Realtime). Postgres kiểm lại quyền ở mọi lần đọc và ghi (RLS, `is_admin()`), nên một trang quên kiểm tra vẫn bị
  từ chối.
- **Trình duyệt nối thẳng tới Supabase** chỉ bằng khoá công khai, cho ba việc: đăng nhập, tải ảnh lên bằng link do máy
  chủ ký, và Realtime. Khoá bí mật chỉ nằm ở máy chủ.
- **37 tranh đầu tiên** nằm trong repo (`catalog.json` và `public/artworks/`), nhập từ Google Drive; tranh học sinh
  gửi nằm trong Supabase. Trang đọc cả hai qua `src/lib/artworks/repository.ts`.
- **AI** (Gemini hoặc Claude) chỉ được gọi từ máy chủ. **Vercel Cron** chạy mỗi ngày để giữ Supabase không tự tạm dừng
  và dọn tranh gửi dở.

Code chia lớp thế nào và đặt code mới ở đâu: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Sửa hình: file nguồn
[docs/figures/architecture.tex](docs/figures/architecture.tex) (TikZ), lệnh tạo lại ảnh ghi ở đầu file.

## Chạy trên máy

Cần Node.js 24 (CI dùng bản này) và npm.

```bash
npm ci
cp .env.example .env.local   # không bắt buộc, xem bên dưới
npm run dev                  # http://localhost:3000
```

Không có `.env.local` thì web vẫn chạy đủ, chỉ mất nút "Tham quan cùng mọi người" trong phòng 3D. Muốn bật nút đó,
điền `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (xin khóa qua tin nhắn riêng, đừng dán vào
repo hay nhóm chat). Đăng tranh (`/account/artworks/new`) cần thêm `SUPABASE_SECRET_KEY`: khóa này chỉ dùng ở máy
chủ, trong `src/lib/supabase/admin.ts`.

Phần AI (gợi ý chủ đề, gắn cờ "cần xem kỹ", đoạn tóm tắt trên trang thống kê, trợ lý của admin) chỉ bật khi có
`GEMINI_API_KEY` (dùng trước, có gói miễn phí) hoặc `ANTHROPIC_API_KEY`. Khóa chỉ nằm ở máy chủ, không có tiền tố
`NEXT_PUBLIC_`; không có khóa thì web chạy như cũ, chỉ không có gợi ý, đoạn tóm tắt và trợ lý. Giọng đọc AI ở
`/admin/narration` (3D.8) chỉ chạy với `GEMINI_API_KEY`: Claude không đọc thành tiếng.

Mở bằng điện thoại cùng Wi-Fi: `http://<IP máy tính>:3000`. Mã QR tạo trên máy dev trỏ về đúng địa chỉ đó.

## Các lệnh

| Lệnh | Làm gì |
|---|---|
| `npm run dev` | Chạy bản dev |
| `npm run lint` | ESLint |
| `npm run typecheck` | Sinh kiểu cho route (`next typegen`) rồi chạy `tsc` |
| `npm run build` · `npm run start` | Build bản production và chạy nó |
| `npm test` | Unit test (Vitest), file `*.test.ts` nằm cạnh file được test |
| `npm run test:e2e` | Test Playwright trong `e2e/` (dùng lại bản dev đang chạy ở cổng 3000 nếu có). Lần đầu cài trình duyệt: `npx playwright install chromium` |
| `npm run test:check` | Kiểm tra bộ test còn đúng chỗ: test lỗi thời, skip quá hạn, test mở trang đã xóa ([quy tắc](docs/TESTING.md)) |
| `npm run import:drive` | Lấy tranh mới từ thư mục Google Drive, tạo ảnh ([chi tiết](docs/IMAGE-STORAGE.md)) |
| `npm run images` | Tạo ảnh xem trước khi chia sẻ link và favicon từ ảnh đã có |
| `npm run translate` | Dịch sang tiếng Anh mô tả và lời thuyết minh của tranh đã duyệt chưa có bản dịch, ghi vào `catalog.json` (Gemini, khóa trong `.env.local`). `-- --dry-run` chỉ liệt kê; `-- <mã>` chỉ dịch tranh đó |
| `npm run ai:eval` | Cho AI đoán khu và chất liệu của các tranh đã duyệt, in tỉ lệ đúng và chi phí (P4.4). Đọc khóa trong `.env.local`; `-- claude` để dùng Claude |

Mỗi lần push lên `main` hay mở PR, GitHub Actions chạy lint, typecheck, unit test, `test:check`, build rồi test
Playwright trên bản build ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). Chạy lint, typecheck và `npm test`
trên máy trước khi push cho đỡ mất công.

## Cấu trúc

```
src/app/                  Trang (App Router)
  page.tsx                Trang chủ
  gallery/                Triển lãm: lọc theo khu, chất liệu, bộ sưu tập; gallery/3d là phòng tranh 3D
  artworks/[code]/        Trang của một bức tranh, là trang mã QR mở ra
  tour/                   Tour có thuyết minh, từng bước một
  lab/process/            Công cụ căn ảnh chụp từng bước vẽ (thử nghiệm)
  admin/                  Khu quản trị (chỉ tài khoản admin): duyệt tranh; admin/artworks quản lý tranh đã đăng,
                          admin/accounts quản lý tài khoản, admin/tour sửa tour, admin/narration thuyết minh,
                          admin/labels in nhãn tranh có mã QR, admin/stats thống kê,
                          admin/assistant trợ lý hỏi đáp;
                          admin/dashboard là các phần dùng chung của hai dashboard (thẻ số, biểu đồ, bảng sắp xếp
                          được, chú thích khi rê chuột)
  api/artworks/[code]/qr  Ảnh mã QR của một bức tranh
  api/keep-alive          Lịch gọi hằng ngày (vercel.json) để Supabase không tự tạm dừng
  api/clean-drafts        Lịch gọi hằng ngày: xoá tranh bỏ dở (chưa tải xong ảnh sau 24 giờ)
  api/admin/ai-check      AI xem một tranh trong hàng chờ duyệt (chỉ admin)
  api/admin/stats-xlsx    Thống kê dạng file Excel (chỉ admin)
  api/views               Đếm lượt mở trang một bức tranh (chỉ trên bản Production)
src/components/           Thành phần giao diện; gallery-3d/ là phòng 3D (three.js qua React Three Fiber), mỗi phần
                          một file: phòng, tranh, nhân vật, camera (docs/ARCHITECTURE.md)
src/lib/artworks/         Dữ liệu tranh
  catalog.json            Danh sách tranh (sửa tay được: tên, người vẽ, mô tả…)
  schema.ts               Kiểu dữ liệu và kiểm tra (zod)
  repository.ts           Mọi trang đọc dữ liệu qua đây
  tours.ts                Tour admin đã lưu (bảng tours); chưa có thì dùng tour trong catalog.ts
  narrations.ts           Thuyết minh admin đặt (bảng narrations), thay thuyết minh gốc của tranh
  published.ts            Tranh học sinh đăng đã được duyệt, đọc từ Supabase
  collections.ts          Chia khu lớn thành phòng nhỏ theo bộ sưu tập
src/lib/admin/            Khu quản trị: access.ts kiểm tra quyền, format.ts cách viết số và ngày; mỗi việc một thư mục
  review/                 Duyệt tranh, AI gắn cờ (actions, form, apply, read: docs/ARCHITECTURE.md)
  works/ accounts/ tour/  Quản lý tranh đã đăng, tài khoản, tour (cùng bốn file như trên)
  narration/              Thuyết minh của từng tranh: lời và file ghi âm (cùng bốn file như trên)
  pictures/               Tạo ảnh công khai từ ảnh gốc khi duyệt hoặc hiện lại tranh
  stats/                  Số liệu dashboard, việc cần làm, ngưỡng tô màu, file Excel, tóm tắt bằng lời
  assistant/              Số liệu trợ lý hỏi đáp được đọc, và kiểm tra câu trả lời của AI
src/lib/ai/                Gọi AI ở máy chủ: gợi ý khu, chất liệu, tên tranh, gắn cờ cần xem kỹ, tóm tắt thống kê, trả
                          lời câu hỏi của admin (Gemini hoặc Claude); đọc thuyết minh thành giọng nói (Gemini)
src/lib/gallery-3d/       Bố trí phòng 3D (sảnh, khu, phòng nhỏ, lối vòm)
src/lib/i18n/             Giao diện tiếng Việt / tiếng Anh; <T>, useT() và nút đổi ngôn ngữ ở src/components/i18n/
public/artworks/          Ảnh tranh: <mã>.webp (hiển thị), tex/ (phòng 3D), share/ (xem trước khi chia sẻ link)
public/models/            Mô hình 3D, kèm nguồn và giấy phép trong CREDITS.md
scripts/                  import-drive.mjs, build-images.mjs, check-tests.mjs, ai-eval.mts
e2e/                      Test Playwright, mỗi luồng một file; flows.json là sổ luồng
docs/                     Kế hoạch, lưu trữ ảnh, hướng dẫn deploy
```

Mỗi bức tranh có một **mã 6 ký tự** (vd. `n6c2go`) nằm trong link và trong mã QR đã in. Mã không bao giờ đổi, kể cả
khi sửa tên tranh.

## Tài liệu

- [docs/PLAN.md](docs/PLAN.md): việc cần làm, ai đang làm, việc nào chờ quyết định.
- [docs/IMAGE-STORAGE.md](docs/IMAGE-STORAGE.md): ảnh tranh lưu ở đâu, nhập từ Google Drive thế nào.
- [docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md): deploy lên Vercel và đặt biến môi trường.
- [docs/TESTING.md](docs/TESTING.md): viết test gì, để ở đâu, và các quy tắc CI tự kiểm tra.
- [CLAUDE.md](CLAUDE.md): quy ước viết code của dự án.
