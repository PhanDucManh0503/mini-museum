# Kiến trúc code

Code chia lớp ra sao, code mới đặt ở đâu. Cách chạy, sơ đồ thư mục: [README.md](../README.md). Bảng, hàm cơ sở dữ
liệu: [DATABASE.md](DATABASE.md).

## Các lớp

```
Trình duyệt ──► src/app/ (trang, Server Action, route handler)
                   │  chỉ đọc tham số, gọi lib, vẽ giao diện
                   ▼
                src/lib/<miền>/ (logic, đọc và ghi dữ liệu)
                   │  hàm thuần có unit test; đọc và ghi qua client Supabase được truyền vào
                   ▼
                Supabase: supabase/schema.sql (bảng, RLS, hàm security definer)
                   chốt chặn cuối: kiểm tra lại quyền và trạng thái ở mọi lần đọc và ghi
```

- **`src/app/`**: mỗi thư mục một đường dẫn. `page.tsx` (Server Component) kiểm tra quyền, gọi `src/lib`, vẽ. Phần
  tương tác (form, nút, biểu đồ có chú thích): Client Component cạnh trang dùng nó. Thành phần chỉ một khu dùng để
  trong khu đó (vd. `src/app/admin/dashboard/`), nhiều khu dùng thì lên `src/components/`.
- **Hai khung giao diện:** trang cho người xem và học sinh nằm trong nhóm `src/app/(site)/` (thư mục trong ngoặc không
  thành đường dẫn), dùng chung header, footer của triển lãm (`(site)/layout.tsx`); trang của học sinh (`/account`) có
  thêm thanh "Góc của em". Khu quản trị `src/app/admin/` có khung riêng: thanh bên tối màu, không có header triển lãm
  (`admin/layout.tsx`). Trang 404 (`src/app/not-found.tsx`) nằm ngoài hai nhóm nên tự mang header, footer; trang trong
  `(site)` tự gọi `notFound()` thì dùng `(site)/not-found.tsx`. Trang hỏng: `error.tsx` của từng nhóm (P1.15). Trang
  mới cho người xem hay học sinh thì đặt trong `(site)/`; trang quản trị mới thì đặt trong `admin/` và thêm một dòng
  vào menu `admin/admin-sidebar.tsx`.
- **Quyền vào `/admin`:** `src/proxy.ts` chặn trước khi vẽ (chưa đăng nhập thì sang `/login`, không phải admin thì 404
  thật), trang kiểm lại bằng `requireAdmin`, cơ sở dữ liệu kiểm lần ba. Phiên admin hết hạn sau 2 giờ không dùng hoặc
  8 giờ từ lúc đăng nhập (`src/lib/auth/admin-session.ts`): proxy đăng xuất và chuyển sang `/login?error=expired`;
  Server Action và API của admin kiểm lại trong `currentAdmin()`. Học sinh không bị giới hạn. Đăng nhập xong mà không có trang nào đang chờ
  thì admin vào `/admin`, người khác vào `/account`; trang đang chờ là trang quản trị mà người đó chưa có quyền thì cũng
  về `/account` (`landingFor` trong `src/lib/auth/roles.ts`). Các trang `/account` dùng `requireStudentCorner`: admin
  chuyển sang `/admin`, giáo viên đang chờ quyền quản trị (P3.12) chỉ có trang chờ ở `/account`.
- **`src/lib/<miền>/`** (`artworks`, `admin`, `ai`, `auth`, `profile`, `gallery-3d`, `i18n`, `process`, `supabase`):
  logic, không vẽ. `searchParams` do trang đọc rồi truyền vào; cookie phiên chỉ đọc qua `src/lib/supabase/server.ts`.
- **Cơ sở dữ liệu**: luật quan trọng (ai được làm gì, chuyển trạng thái nào hợp lệ) kiểm tra lại trong SQL; trang hay
  action quên kiểm tra vẫn bị từ chối.

## Một việc thay đổi dữ liệu đi qua những file nào

Mỗi việc admin (`src/lib/admin/review`, `works`, `accounts`, `tour`, `narration`, `edits`, `themes`) gồm bốn file;
việc mới cùng kiểu theo khuôn này:

| File | Làm gì | Unit test |
|---|---|---|
| `actions.ts` | Server Action (`"use server"`): kiểm tra người gọi (`currentAdmin()`), đọc form, gọi `apply`, làm mới trang | không (e2e) |
| `form.ts` | Đọc, kiểm tra form bằng zod; câu báo lỗi cho người dùng | có |
| `apply.ts` | Ghi (DB, ảnh, `audit_log`) qua client Supabase được truyền vào | có, client giả |
| `read.ts` | Danh sách cho trang (hàng chờ, tranh, tài khoản) theo phiên admin; lọc, đếm | phần lọc, đếm |

`apply.ts` không tự tạo client: test truyền client giả, action chọn phiên admin hay khoá bí mật (khi thật sự cần).

## Client Supabase: dùng cái nào

| Client | File | Quyền | Dùng khi |
|---|---|---|---|
| Trình duyệt | `src/lib/supabase/browser.ts` | khoá công khai + phiên người dùng | Tải ảnh lên; xem cùng nhau ở phòng 3D (Realtime) |
| Máy chủ, theo phiên | `src/lib/supabase/server.ts` | như người đang đăng nhập, RLS áp dụng | Mặc định cho trang và action |
| Khoá bí mật | `src/lib/supabase/admin.ts` (`server-only`) | bỏ qua RLS | Chỉ sau khi đã kiểm tra người gọi: xoá tài khoản, lịch dọn dẹp, đếm lượt xem |

Admin duyệt, ẩn, sửa tranh bằng phiên của mình; cơ sở dữ liệu kiểm tra `is_admin()` mỗi lần.

## Dữ liệu tranh và bộ nhớ đệm

- Trang đọc qua `src/lib/artworks/repository.ts`: tranh (có Supabase: chỉ cơ sở dữ liệu, gồm tranh học sinh đã
  duyệt và tranh đã chép từ `sample.json`; không có: chỉ `sample.json`, `sources.ts`), tour (tour admin đã lưu,
  `tours.ts`; chưa có thì tour của `sample.json`), thuyết minh admin đặt (`narrations.ts`, thay
  thuyết minh gốc), các khu trưng bày (`listSections()`: bảng `themes` qua `themes.ts`, không có Supabase thì
  `sections` của `sample.json`; DB.11).
- Hàm đọc dùng `"use cache"` + `cacheTag(ARTWORKS_CACHE_TAG)`; action duyệt, ẩn, sửa tranh gọi
  `publicPagesChanged()` (`public-pages.ts`) để trang công khai đọc lại, không gọi `updateTag` thẳng (CLAUDE.md). Trang admin, học sinh đọc theo phiên, không cache.
- Mã tranh sai phải trả 404 thật: `src/proxy.ts` kiểm tra trước khi trang chạy (CLAUDE.md). Link của tranh đã ẩn
  hay gỡ cũng do proxy quyết, theo cơ sở dữ liệu ở mỗi request: chuyển sang trang thông báo `/khong-trung-bay`.
  Có cơ sở dữ liệu thì proxy cũng đóng file ảnh mẫu `/artworks/*.webp|jpg`.
- Đọc cả bảng hay cả danh sách thì qua `readAll()` (`src/lib/supabase/read-all.ts`): Supabase chỉ trả 1000 dòng một
  lần và không báo là còn.
- Thứ tự treo (số trên nhãn, "Tranh tiếp", phòng 3D) chỉ tính ở `getExhibitionOrder()`: tour trước, rồi tranh cũ trước.

## Thống kê (P3.9)

`src/lib/admin/stats/`: `read.ts` đọc `admin_stats()`, xếp theo ngày, tháng; `alerts.ts` việc đang chờ; `report.ts`
từng phần trang thống kê; `sheets.ts` file Excel (`xlsx.ts` ghi file); `thresholds.ts` mọi ngưỡng tô màu kèm chú giải;
`summary.ts` ý chính thành câu. Đều là hàm thuần của số liệu cơ sở dữ liệu và tranh đang triển lãm, nên thẻ số, bảng,
Excel, tóm tắt luôn khớp. `written.ts`: AI viết ý chính thành một đoạn, bỏ đoạn có số không nằm trong các ý. Phần vẽ:
`src/app/admin/dashboard/`.

## Gọi AI

**Đang tắt (P4.9).** `switch.ts` là công tắc chung: `AI_ENABLED` khác `1` thì `aiProvider()` trả `null`, không khoá nào
được dùng, "Tranh tương tự" nhường chỗ cho "Cùng khu", `ai:eval`, `translate`, `embed:missing` dừng ngay. Code mới gọi AI
phải lấy khoá qua `switch.ts`, không đọc `process.env` thẳng.

`src/lib/ai/`, chỉ chạy ở máy chủ, trả JSON:

- `task.ts` (`jsonTask`): mỗi tính năng một task gồm prompt, hình dạng câu trả lời, giới hạn token và thời gian.
- `gemini.ts` (`geminiJson`), `claude.ts` (`claudeJson`): chạy task, đọc câu trả lời cùng một cách; bị từ chối, bị cắt
  hay sai hình dạng thì không dùng, chi phí vẫn ghi.
- `index.ts` (`server-only`): chọn dịch vụ theo công tắc và khoá có trên máy chủ (`switch.ts`), giới hạn số lần gọi, ghi log chi phí.
- Tính năng mới: viết prompt và task, gọi qua `geminiJson`/`claudeJson`, thêm một hàm trong `index.ts`.
- Chữ AI viết cho admin có con số: lọc bằng `onlyNumbersFrom` (`src/lib/admin/grounded.ts`), số không có trong dữ liệu
  đã gửi thì không hiện.
- AI trong form của học sinh (P4.2, P4.5): Server Action `src/lib/artworks/ai-actions.ts` kiểm tra tài khoản như khi
  đăng tranh rồi mới gọi; chỉ trả gợi ý, không lưu gì.
  Form (`src/app/(site)/account/artworks/ai-help.tsx`) chỉ điền khi học
  sinh bấm "Dùng". Bản sửa chính tả khác chữ gốc quá nhiều (không tính dấu) thì bỏ (`keepsTheirWords`).
- `voice.ts` (giọng đọc, 3D.8) không trả JSON: model đọc thành tiếng của Gemini qua Interactions API trả MP3; chỉ chạy
  khi AI bật và có `GEMINI_API_KEY`.

## Trợ lý của admin (P4.7)

`src/lib/admin/assistant/`; trợ lý không có công cụ hay quyền nào trên cơ sở dữ liệu. `read.ts` đọc bằng vài truy vấn
cố định (`admin_stats()` kỳ 7, 30, 90 ngày theo phiên admin; tranh đang triển lãm). `data.ts` viết số liệu thành các
phần vài câu bằng hàm của trang thống kê, thêm phần hướng dẫn các trang quản trị. AI (`src/lib/ai/admin-assistant.ts`)
chỉ nhận câu hỏi và các phần đó, trả lời kèm tên phần đã dùng; câu trả lời có số không nằm trong số liệu hay câu hỏi
thì không hiện (`groundedAnswer`). Action: `actions.ts`; trang: `src/app/admin/assistant/`.

## Phòng tranh 3D

`src/lib/gallery-3d/`: tính bố trí (phòng, cửa, vị trí tranh và đồ vật, va chạm), hàm thuần có unit test.
`src/components/gallery-3d/`: vẽ bằng React Three Fiber:

| File | Phần |
|---|---|
| `gallery-3d.tsx` | Trang phòng 3D: trạng thái, thanh điều khiển, thuyết minh, bản đồ |
| `scene.tsx` | Một phòng và mọi thứ trong đó |
| `room.tsx`, `painting.tsx`, `figures.tsx` | Tường, sàn, cửa, đồ đạc; tranh trên tường; nhân vật, người xem khác, nhân vật của mình |
| `camera-rig.tsx` | Mắt người xem: đi, nhìn, phóng to, qua cửa; hoặc nhìn từ sau lưng (vị trí camera: `src/lib/gallery-3d/follow-camera.ts`) |
| `avatar-preview.tsx` | Nhân vật xoay tròn trong bảng chọn nhân vật |
| `palettes.ts`, `canvas-textures.ts`, `pointer.ts` | Màu từng phòng; chữ và hình vẽ lên canvas; phân biệt chạm với kéo |
| `scene-types.ts` | Trang gửi gì cho cảnh (đi tới đâu, xuất hiện ở đâu, người xem khác) |
| `load-boundary.tsx` | Ảnh hay mô hình tải lỗi thì chỉ chỗ đó trống và thử lại; thứ gì tải file (`useTexture`, `useGLTF`) đều bọc trong nó |
| `live-panel.tsx`, `controls.tsx`, `room-select.tsx`, `narration-script.ts` | Bảng xem cùng nhau; các nút; ô chọn khu; lời thuyết minh |
| `live-visitors.ts`, `group-tour.ts`, `narrator.ts` | Người xem khác (Supabase Realtime); đi theo nhóm; đọc thuyết minh |

Thứ đổi theo từng khung hình cập nhật qua `ref` trong `useFrame`, không qua state React (CLAUDE.md).
