# Kiến trúc code

Code chia theo lớp như thế nào, mỗi thứ nằm ở đâu, và khi thêm tính năng thì đặt code vào chỗ nào. Cách chạy và sơ đồ
thư mục: [README.md](../README.md). Bảng và hàm trong cơ sở dữ liệu: [DATABASE.md](DATABASE.md).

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

- **`src/app/`**: mỗi thư mục là một đường dẫn. `page.tsx` là Server Component: kiểm tra quyền, gọi `src/lib`, vẽ.
  Phần cần tương tác (form, nút, biểu đồ có chú thích) là Client Component nằm cạnh trang dùng nó. Thành phần chỉ
  một khu dùng thì để trong khu đó (vd. `src/app/admin/dashboard/`); nhiều khu dùng thì đưa lên `src/components/`.
- **`src/lib/<miền>/`**: logic, không vẽ giao diện; tham số của trang (`searchParams`) được trang đọc rồi truyền vào,
  cookie phiên chỉ đọc qua `src/lib/supabase/server.ts`. Mỗi miền một thư mục:
  `artworks`, `admin`, `ai`, `auth`, `profile`, `gallery-3d`, `i18n`, `process`, `supabase`.
- **Cơ sở dữ liệu**: luật quan trọng (ai được làm gì, chuyển trạng thái nào hợp lệ) viết trong SQL và được kiểm tra
  lại ở đó, nên một trang hay action quên kiểm tra vẫn bị từ chối.

## Một việc thay đổi dữ liệu đi qua những file nào

Mỗi việc của admin (`src/lib/admin/review`, `works`, `accounts`, `tour`, `narration`) chia cùng bốn file, để biết
ngay một lỗi nằm ở đâu:

| File | Làm gì | Có unit test |
|---|---|---|
| `actions.ts` | Server Action (`"use server"`): kiểm tra người gọi (`currentAdmin()`), đọc form, gọi `apply`, làm mới trang | không (e2e) |
| `form.ts` | Đọc và kiểm tra form bằng zod; câu báo lỗi cho người dùng | có |
| `apply.ts` | Thực hiện thay đổi với client Supabase được truyền vào (ghi DB, ảnh, `audit_log`) | có, với client giả |
| `read.ts` | Đọc danh sách cho trang (hàng chờ, tranh, tài khoản) theo phiên của admin; lọc và đếm | phần lọc, đếm |

Việc mới cùng kiểu thì theo đúng khuôn này. `apply.ts` nhận client làm tham số thay vì tự tạo, nên test thay được
client giả và action chọn được client đúng (phiên của admin, hay khoá bí mật khi thật sự cần).

## Client Supabase: dùng cái nào

| Client | File | Quyền | Dùng khi |
|---|---|---|---|
| Trình duyệt | `src/lib/supabase/browser.ts` | khoá công khai + phiên người dùng | Tải ảnh lên; xem cùng nhau ở phòng 3D (Realtime) |
| Máy chủ, theo phiên | `src/lib/supabase/server.ts` | như người đang đăng nhập, RLS áp dụng | Mặc định cho trang và action |
| Khoá bí mật | `src/lib/supabase/admin.ts` (`server-only`) | bỏ qua RLS | Chỉ sau khi đã kiểm tra người gọi: xoá tài khoản, lịch dọn dẹp, đếm lượt xem |

Admin duyệt, ẩn, sửa tranh bằng phiên của chính họ: cơ sở dữ liệu kiểm tra `is_admin()` mỗi lần.

## Dữ liệu tranh và bộ nhớ đệm

- Trang đọc tranh qua `src/lib/artworks/repository.ts` (cả 37 tranh của `catalog.json` lẫn tranh học sinh đã được
  duyệt), và tour cũng vậy: tour admin đã lưu (`tours.ts`), chưa có thì tour viết sẵn trong `catalog.ts`. Thuyết minh
  admin đặt (`narrations.ts`) thay thuyết minh gốc của tranh ngay trong `repository.ts`. Hàm đọc dùng `"use cache"` với
  `cacheTag(ARTWORKS_CACHE_TAG)`; action duyệt, ẩn hay sửa tranh gọi
  `updateTag(ARTWORKS_CACHE_TAG)` để trang công khai đọc lại.
- Trang của admin và học sinh đọc theo phiên nên không dùng bộ nhớ đệm.
- Mã tranh sai phải trả 404 thật: `src/proxy.ts` kiểm tra trước khi trang chạy (xem CLAUDE.md).

## Thống kê (P3.9)

`src/lib/admin/stats/`: `read.ts` đọc số liệu của `admin_stats()` và xếp theo ngày, tháng; `alerts.ts` nói việc gì đang
chờ; `report.ts` dựng từng phần của trang thống kê; `sheets.ts` dựng file Excel (`xlsx.ts` ghi file); `thresholds.ts`
giữ mọi ngưỡng tô màu cùng chú giải; `summary.ts` rút các ý chính thành câu. Các hàm này là hàm thuần của hai nguồn
(số liệu từ cơ sở dữ liệu, tranh đang triển lãm), nên thẻ số, bảng, file Excel và phần tóm tắt luôn khớp nhau.
`written.ts` nhờ AI viết các ý chính thành một đoạn và bỏ đoạn nào có con số không nằm trong các ý. Phần vẽ nằm ở
`src/app/admin/dashboard/`.

## Gọi AI

`src/lib/ai/`: mọi lần gọi AI đều chỉ ở máy chủ và trả JSON. Mỗi tính năng là một task (`jsonTask` trong `task.ts`):
prompt, hình dạng câu trả lời, giới hạn token và thời gian. `geminiJson` (`gemini.ts`) và `claudeJson` (`claude.ts`)
chạy task trên từng dịch vụ và đọc câu trả lời giống nhau: bị từ chối, bị cắt hay sai hình dạng thì không dùng, chi
phí vẫn ghi. `index.ts` (`server-only`) chọn dịch vụ theo khoá có trên máy chủ, giới hạn số lần gọi và ghi log chi
phí. Thêm tính năng AI mới: viết prompt và task, gọi qua `geminiJson`/`claudeJson`, thêm một hàm trong `index.ts`.
Chữ AI viết ra cho admin có con số thì kiểm tra bằng `onlyNumbersFrom` (`src/lib/admin/grounded.ts`): số nào không có
trong dữ liệu đã gửi thì không hiện. Riêng giọng đọc (`voice.ts`, 3D.8) không trả JSON: gọi model đọc thành tiếng của
Gemini qua Interactions API, nhận file MP3, và chỉ chạy khi có `GEMINI_API_KEY`.

## Trợ lý của admin (P4.7)

`src/lib/admin/assistant/`: trợ lý không có công cụ hay quyền gì trên cơ sở dữ liệu. `read.ts` đọc số liệu bằng vài
truy vấn cố định (`admin_stats()` cho kỳ 7, 30 và 90 ngày theo phiên của admin, tranh đang triển lãm); `data.ts` viết
chúng thành các phần, mỗi phần là vài câu, bằng chính các hàm của trang thống kê, kèm phần hướng dẫn các trang quản trị.
AI (`src/lib/ai/admin-assistant.ts`) chỉ nhận câu hỏi và các phần đó, trả lời kèm tên các phần đã dùng; câu trả lời có
con số không nằm trong số liệu hay câu hỏi thì không hiện (`groundedAnswer`). Action ở `actions.ts`, trang ở
`src/app/admin/assistant/`.

## Phòng tranh 3D

`src/lib/gallery-3d/` tính bố trí (phòng, cửa, vị trí tranh và đồ vật, va chạm): hàm thuần, có unit test.
`src/components/gallery-3d/` vẽ bằng React Three Fiber:

| File | Phần |
|---|---|
| `gallery-3d.tsx` | Trang phòng 3D: trạng thái, thanh điều khiển, thuyết minh, bản đồ |
| `scene.tsx` | Một phòng và mọi thứ trong đó |
| `room.tsx`, `painting.tsx`, `figures.tsx` | Tường, sàn, cửa, đồ đạc; tranh trên tường; nhân vật, người xem khác và nhân vật của chính mình |
| `camera-rig.tsx` | Mắt người xem: đi, nhìn, phóng to, qua cửa; hoặc nhìn từ sau lưng (vị trí camera tính ở `src/lib/gallery-3d/follow-camera.ts`) |
| `avatar-preview.tsx` | Nhân vật xoay tròn trong bảng chọn nhân vật |
| `palettes.ts`, `canvas-textures.ts`, `pointer.ts` | Màu từng phòng; chữ và hình vẽ lên canvas; phân biệt chạm với kéo |
| `scene-types.ts` | Những gì trang gửi cho cảnh (đi tới đâu, xuất hiện ở đâu, người xem khác) |
| `live-panel.tsx`, `controls.tsx`, `narration-script.ts` | Bảng xem cùng nhau; các nút; lời thuyết minh |
| `live-visitors.ts`, `group-tour.ts`, `narrator.ts` | Người xem khác (Supabase Realtime); đi theo nhóm; đọc thuyết minh |

Thứ đổi theo từng khung hình cập nhật qua `ref` trong `useFrame`, không qua state của React (CLAUDE.md).
