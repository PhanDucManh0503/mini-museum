# Mini Museum

Phòng tranh trực tuyến của học sinh: xem tranh theo khu, tour có thuyết minh, quét mã QR trên nhãn để mở trang tranh,
dạo phòng tranh 3D cùng người khác.

Bản đang chạy: https://trien-lam-tranh-thcs.vercel.app · Kế hoạch và phân việc: [docs/PLAN.md](docs/PLAN.md)

## Kiến trúc

![Kiến trúc Mini Museum: trình duyệt, Next.js trên Vercel, Supabase và dịch vụ AI (đang tắt)](docs/figures/architecture.png)

- Mọi trang gọi `src/lib` trên máy chủ để kiểm quyền; Postgres kiểm lại lần nữa (RLS).
- Trình duyệt chỉ nối thẳng Supabase bằng khoá công khai: đăng nhập, tải ảnh, Realtime. Khoá bí mật và khoá AI chỉ ở
  máy chủ.
- Máy chủ Vercel chạy ở Singapore (`sin1` trong `vercel.json`), cùng vùng với Supabase, để mỗi lần đọc dữ liệu không
  phải đi vòng qua Mỹ (P3.13).
- **AI đang tắt** (P4.9): điều khoản Gemini API không cho dùng ở trang có người dưới 18 tuổi. Code còn, chỉ chạy khi
  `AI_ENABLED=1` và có khoá (Gemini trước, rồi Claude).
- Có Supabase thì trang chỉ đọc cơ sở dữ liệu: tranh học sinh gửi, 37 tranh đầu đã chép bằng
  `npm run import:supabase` và tranh mới trong thư mục Drive nhập bằng `npm run import:drive` (DB.6). Không có
  Supabase (máy mới clone, CI) thì trang hiện triển lãm mẫu trong repo (`sample.json`); hai nguồn không bao giờ trộn.

Chi tiết: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Sửa hình:
[docs/figures/architecture.tex](docs/figures/architecture.tex).

## Chạy trên máy

Cần Node.js 24 (như CI) và npm.

```bash
npm ci
cp .env.example .env.local   # không bắt buộc, xem bên dưới
npm run dev                  # http://localhost:3000
```

Biến trong `.env.local` đều không bắt buộc: thiếu biến nào thì web vẫn chạy, chỉ mất phần dưới đây.

| Biến | Bật phần |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Đọc tranh, tour, tài khoản từ cơ sở dữ liệu thay cho triển lãm mẫu; đăng nhập; "Tham quan cùng mọi người" trong phòng 3D |
| `SUPABASE_SECRET_KEY` (cùng hai biến trên) | Đăng tranh (`/account/artworks/new`). Chỉ dùng ở máy chủ, trong `src/lib/supabase/admin.ts` |
| `AI_ENABLED` | Công tắc AI, **để trống** (P4.9). Khác `1` thì không gọi AI, kể cả khi có khoá |
| `GEMINI_API_KEY` (dùng trước) hoặc `ANTHROPIC_API_KEY` | Chỉ có tác dụng khi `AI_ENABLED=1`. AI: gợi ý chủ đề, gắn cờ "cần xem kỹ", tóm tắt trang thống kê, trợ lý admin. Giọng đọc `/admin/narration` (3D.8) chỉ chạy với `GEMINI_API_KEY` |

Xin khóa qua tin nhắn riêng, đừng dán vào repo hay nhóm chat. Khóa AI chỉ ở máy chủ, không có tiền tố `NEXT_PUBLIC_`.

Điện thoại cùng Wi-Fi: mở `http://<IP máy tính>:3000`; mã QR tạo trên máy dev trỏ về địa chỉ đó.

## Các lệnh

| Lệnh | Làm gì |
|---|---|
| `npm run dev` | Chạy bản dev |
| `npm run lint` | ESLint |
| `npm run typecheck` | `next typegen` (kiểu cho route) rồi `tsc` |
| `npm run build` · `npm run start` | Build production và chạy |
| `npm test` | Unit test (Vitest); `*.test.ts` nằm cạnh file được test |
| `npm run test:e2e` | Playwright trong `e2e/`, dùng lại bản dev ở cổng 3000 nếu có. Lần đầu: `npx playwright install chromium` |
| `npm run test:check` | Bắt test lỗi thời, skip quá hạn, test mở trang đã xóa ([quy tắc](docs/TESTING.md)) |
| `npm run test:db` | Test quyền truy cập của cơ sở dữ liệu (`supabase/tests/`) trên một Postgres tạm. Cần `initdb`, `pg_ctl`, `psql` và pgvector (vd. `brew install postgresql@18 pgvector`) |
| `npm run import:drive` | Nhập tranh mới của thư mục Google Drive thẳng vào Supabase: dòng `artworks` đã duyệt và ảnh trong kho, giữ mã QR ([chi tiết](docs/IMAGE-STORAGE.md#nhập-tranh-mới-từ-drive-db6-bước-2-npm-run-importdrive)). Tranh mới tên "Chưa đặt tên". Cần `SUPABASE_SECRET_KEY`; chạy lại thì bỏ qua file đã nhập. `-- --dry-run` chỉ liệt kê; `-- --rotate <mã>=90` xoay ảnh tranh đã nhập |
| `npm run import:supabase` | Project mới: chép tranh của `sample.json` chưa có trong Supabase vào bảng `artworks` và kho ảnh, giữ mã QR (DB.6). Cần `SUPABASE_SECRET_KEY`; chạy lại thì bỏ qua tranh đã có. `-- --dry-run` chỉ liệt kê |
| `npm run images` | Tạo ảnh xem trước khi chia sẻ link và favicon từ ảnh đã có |
| `npm run translate` | Dịch sang tiếng Anh mô tả và thuyết minh của tranh đã duyệt chưa có bản dịch, ghi vào `sample.json` (Gemini, khóa trong `.env.local`; cần `AI_ENABLED=1`); tranh đã chép vào Supabase thì không ăn theo. `-- --dry-run` chỉ liệt kê; `-- <mã>` chỉ dịch tranh đó |
| `npm run embed:missing` | Tạo embedding cho tranh đang trưng bày chưa có hoặc đã cũ, cho mục "Tranh tương tự" (P4.8). Cần `AI_ENABLED=1`, `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`; trang web tự làm việc này sau mỗi thay đổi và mỗi ngày. Bỏ qua tranh của học sinh chưa đồng ý quy định hiện tại; dừng khi Gemini từ chối tài khoản |
| `npm run ai:eval` | AI đoán khu và chất liệu của tranh đã duyệt, in tỉ lệ đúng và chi phí (P4.4). Cần `AI_ENABLED=1`, khóa trong `.env.local`; `-- claude` để dùng Claude |
| `npm run backup:storage` | Tải mọi file trong 3 kho Storage về `storage-backup/` (hoặc `-- <thư mục>`), kèm `manifest.json`. Cần `SUPABASE_SECRET_KEY`; chỉ đọc kho. Thư mục có ảnh và giọng học sinh chưa duyệt: không commit, xoá khi xong ([chi tiết](docs/DATABASE.md#sao-lưu-db7)) |
| `npm run restore:storage -- <thư mục>` | Chép bản sao lưu ở trên vào kho của project trong `.env.local`, bỏ qua file đã có và file của tranh đã gỡ, tài khoản đã xoá. Không có `--yes` thì chỉ in sẽ chép gì |

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) chạy khi push lên `main` hay mở PR: lint, typecheck, unit
test, `test:check`, build, rồi Playwright trên bản build. Nên chạy lint, typecheck, `npm test` trên máy trước khi push.

## Cấu trúc

```
src/app/                  Trang (App Router)
  (site)/                 Trang cho người xem và học sinh, chung header và footer của triển lãm (thư mục trong
                          ngoặc không thành đường dẫn)
    page.tsx              Trang chủ
    gallery/              Triển lãm: lọc theo khu, chất liệu, bộ sưu tập; gallery/3d là phòng tranh 3D
    artworks/[code]/      Trang một bức tranh (trang mã QR mở ra)
    tour/                 Tour có thuyết minh, từng bước
    account/              "Góc của em" của học sinh: trang của em, tác phẩm, đăng tranh, hồ sơ
    lab/process/          Công cụ căn ảnh chụp từng bước vẽ (thử nghiệm)
  admin/                  Quản trị (chỉ admin), khung riêng có thanh bên: admin là trang Tổng quan (việc cần làm,
                          số liệu, biểu đồ); admin/review duyệt tranh và bản sửa; admin/artworks tranh đã đăng,
                          admin/reports báo cáo của người xem, admin/accounts tài khoản,
                          admin/themes khu trưng bày, admin/mediums chất liệu, admin/tour sửa tour,
                          admin/narration thuyết minh,
                          admin/labels in nhãn có mã QR, admin/assistant trợ lý hỏi đáp, admin/history lịch sử
                          thao tác, admin/settings cài đặt trang; admin/dashboard phần dùng chung của dashboard (thẻ số, biểu đồ, bảng sắp xếp
                          được, chú thích khi rê chuột)
  api/artworks/[code]/qr  Ảnh mã QR của một bức tranh
  api/keep-alive          Gọi hằng ngày (vercel.json) để Supabase không tự tạm dừng
  api/clean-drafts        Gọi hằng ngày: xoá tranh bỏ dở (chưa tải xong ảnh sau 24 giờ), file sót của tranh đã gỡ và của bản sửa gửi dở
  api/admin/ai-check      AI xem một tranh trong hàng chờ duyệt (chỉ admin)
  api/admin/stats-xlsx    Thống kê dạng file Excel (chỉ admin)
  api/views               Đếm lượt mở trang một bức tranh (chỉ bản Production)
src/components/           Thành phần giao diện; gallery-3d/ là phòng 3D (three.js qua React Three Fiber), mỗi phần
                          một file: phòng, tranh, nhân vật, camera (docs/ARCHITECTURE.md)
src/lib/artworks/         Dữ liệu tranh
  sample.json             Triển lãm mẫu khi không có Supabase, nguồn của import:supabase (sửa tay được)
  schema.ts               Kiểu dữ liệu và kiểm tra (zod)
  repository.ts           Mọi trang đọc dữ liệu qua đây
  tours.ts                Tour admin đã lưu (bảng tours); chưa có thì dùng tour trong sample.json
  narrations.ts           Thuyết minh admin đặt (bảng narrations), thay thuyết minh gốc
  published.ts            Tranh học sinh đăng đã duyệt, đọc từ Supabase
  collections.ts          Chia khu lớn thành phòng nhỏ theo bộ sưu tập
src/lib/admin/            Quản trị: access.ts kiểm quyền, format.ts cách viết số và ngày; mỗi việc một thư mục
  review/                 Duyệt tranh, AI gắn cờ (actions, form, apply, read: docs/ARCHITECTURE.md)
  works/ accounts/ tour/  Tranh đã đăng, tài khoản, tour (cùng bốn file như trên)
  narration/              Thuyết minh từng tranh: lời và file ghi âm (cùng bốn file như trên)
  themes/                 Khu trưng bày: lưu cả danh sách, chuyển tranh, xoá khu trống (cùng bốn file như trên)
  mediums/ settings/      Chất liệu, cài đặt trang (nhận tranh, lời báo, giới hạn, ngân sách AI) (cùng bốn file)
  history/                Lịch sử thao tác: đọc audit_log, tên tiếng Việt của từng thao tác
  pictures/               Tạo ảnh công khai từ ảnh gốc khi duyệt hoặc hiện lại tranh
  stats/                  Số liệu dashboard, việc cần làm, ngưỡng tô màu, file Excel, tóm tắt bằng lời
  assistant/              Số liệu trợ lý hỏi đáp được đọc, kiểm tra câu trả lời của AI
src/lib/ai/               Gọi AI ở máy chủ (Gemini hoặc Claude): gợi ý khu, chất liệu, tên tranh, gắn cờ cần xem kỹ,
                          sửa chính tả và gợi ý câu giới thiệu, tóm tắt thống kê, trả lời admin; đọc thuyết minh (Gemini)
src/lib/settings/         Cài đặt trang (bảng site_settings): kiểu, giá trị mặc định, đọc mới cho máy chủ
src/lib/gallery-3d/       Bố trí phòng 3D (sảnh, khu, phòng nhỏ, lối vòm)
src/lib/i18n/             Giao diện tiếng Việt / tiếng Anh; <T>, useT() và nút đổi ngôn ngữ ở src/components/i18n/
public/artworks/          Ảnh tranh: <mã>.webp (hiển thị), tex/ (phòng 3D), share/ (xem trước khi chia sẻ link)
public/models/            Mô hình 3D; nguồn và giấy phép trong CREDITS.md
scripts/                  import-drive.mts, build-images.mjs, check-tests.mjs, ai-eval.mts
e2e/                      Test Playwright, mỗi luồng một file; flows.json là sổ luồng
docs/                     Kế hoạch, lưu trữ ảnh, hướng dẫn deploy
```

Mỗi tranh có **mã 6 ký tự** (vd. `n6c2go`) trong link và mã QR đã in. Mã không bao giờ đổi, kể cả khi đổi tên tranh.

## Tài liệu

- [docs/PLAN.md](docs/PLAN.md): việc cần làm, ai đang làm, việc chờ quyết định.
- [docs/DATABASE.md](docs/DATABASE.md): bảng, quyền (RLS), hàm và kho ảnh trong Supabase.
- [docs/IMAGE-STORAGE.md](docs/IMAGE-STORAGE.md): ảnh tranh lưu ở đâu, nhập từ Google Drive thế nào.
- [docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md): deploy lên Vercel, đặt biến môi trường.
- [docs/TESTING.md](docs/TESTING.md): viết test gì, để ở đâu, quy tắc CI tự kiểm tra.
- [docs/PARENT-CONSENT.md](docs/PARENT-CONSENT.md): mẫu giấy đồng ý của phụ huynh (bản nháp, D5).
- [docs/PILOT.md](docs/PILOT.md): kịch bản buổi thử với một lớp và câu hỏi phiếu góp ý (P5).
- [docs/TEACHER-GUIDE.md](docs/TEACHER-GUIDE.md), [docs/STUDENT-CARD.md](docs/STUDENT-CARD.md): hướng dẫn bàn giao cho
  giáo viên quản trị và thẻ A5 cho học sinh (P5.7, bản nháp).
- [CLAUDE.md](CLAUDE.md): quy ước viết code.
