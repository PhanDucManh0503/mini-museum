# Cơ sở dữ liệu

Sơ đồ bảng trong Supabase (Postgres). File chạy thật là [`supabase/schema.sql`](../supabase/schema.sql); tài liệu này giải thích vì sao các bảng như vậy. Liên quan: DB.2–DB.5 trong [PLAN.md](PLAN.md), luồng ảnh trong [IMAGE-STORAGE.md](IMAGE-STORAGE.md).

- `profiles`: đã có (P2.1, P2.2, P2.3), xem chú thích trong `schema.sql`.
- `artworks`: đã có (P2.4), mục dưới. Là phần `artworks` của DB.2.
- `audit_log`: đã có (P3.3), mục "Khu quản trị" dưới.
- `tours`, `tour_stops`, `reports`, `artwork_views`, `artwork_process_frames`: chưa làm (DB.2, QV.4).

## Bảng `artworks` (P2.4)

Một dòng cho mỗi bức tranh: tranh học sinh đăng (P2.4) và, sau DB.6, 37 tranh đang nằm trong `catalog.json`. Các cột theo `ArtworkSchema` trong `src/lib/artworks/schema.ts` và sơ đồ ảnh trong IMAGE-STORAGE.md, để DB.5 đổi `repository.ts` sang đọc bảng này mà trang và phòng 3D không phải sửa.

| Cột | Kiểu | Ghi chú | Ứng với `Artwork` |
|---|---|---|---|
| `id` | uuid, khoá chính | id nội bộ, dùng trong đường dẫn kho `originals/{owner_id}/{id}/` | (không có) |
| `code` | text, duy nhất, `^[a-z0-9]{6}$` | mã cố định trong link và QR, **không bao giờ đổi** | `code` |
| `owner_id` | uuid → `profiles.id`, có thể trống | người đăng. Trống với tranh nhập từ Drive (DB.6). Xoá tài khoản thì xoá tranh (`on delete cascade`), đúng như trang quy định đã hứa | (không có) |
| `artist_name` | text, có thể trống | chỉ cho tranh không có chủ (nhập từ Drive): "Ẩn danh" hoặc tên đã được đồng ý (D3). Tranh có chủ lấy tên hiển thị hiện tại của chủ, không chép vào đây, để đổi tên là đổi ở mọi tranh | `artistName` = tên của chủ, nếu không thì `artist_name`, nếu không thì "Ẩn danh" |
| `title` | text, 1–120 ký tự | | `title` |
| `theme` | text: `anime` `manga` `game` `chan-dung` | khu trưng bày | `theme` |
| `medium` | text, có thể trống: 5 chất liệu đang có | | `medium` |
| `fandom` | text, có thể trống, ≤ 80 | "nhân vật từ" (Genshin Impact…), để gom bộ sưu tập | `fandom` |
| `description` | text, có thể trống, ≤ 2000 | lời giới thiệu của học sinh | `description` |
| `narration`, `audio_path` | text, có thể trống | lời thuyết minh học sinh viết; `audio_path` để dành cho bản học sinh tự thu âm (3D.7). Thuyết minh admin sửa nằm ở bảng `narrations` (P3.7) | `narration` |
| `status` | text, mặc định `pending` | `pending` `changes_requested` `approved` `rejected` `hidden` `removed`. **Thêm `changes_requested`** so với Zod hiện tại (vòng đời trong IMAGE-STORAGE.md) | `status` |
| `review_note` | text, có thể trống, ≤ 300 | lý do từ chối hoặc lời nhắn khi yêu cầu sửa, học sinh thấy ở P2.5 | (không có) |
| `original_path` | text, có thể trống | đường dẫn ảnh gốc trong `originals`. **Trống = học sinh chưa tải ảnh xong** (tranh bỏ dở) | (không có) |
| `image_width`, `image_height` | int, có thể trống | kích thước ảnh gốc, máy chủ đọc từ chính file | `imageWidth`, `imageHeight` |
| `image_version` | int, mặc định 0 | `n` trong `artworks/{code}/v{n}/`, tăng mỗi lần thay ảnh (IMAGE-STORAGE.md) | (không có) |
| `display_path`, `texture_path`, `share_path` | text, có thể trống | ảnh công khai, chỉ có khi `approved` (tạo lúc duyệt, P3.3) | `imageUrl`, `textureUrl`, `shareImageUrl` qua `publicImageUrl()` |
| `removal_requested_at` | timestamptz, có thể trống | học sinh xin gỡ tranh đang trưng bày hoặc đang ẩn (P2.7); admin gỡ ở `/admin/artworks` | (không có) |
| `created_at` | timestamptz | lúc tạo dòng (bước 1 của luồng đăng) | |
| `submitted_at` | timestamptz, có thể trống | lúc tải ảnh xong; giới hạn 10 tranh/ngày đếm theo cột này | |
| `approved_at`, `approved_by` | timestamptz, uuid → `profiles.id` | | `createdAt` (trang công khai dùng `approved_at`) |

Ảnh quá trình vẽ nằm ở bảng riêng `artwork_process_frames` (QV.4), không thuộc P2.4.

### Ai đọc, ai ghi

Theo IMAGE-STORAGE.md: **mọi thay đổi đi qua máy chủ Next.js**, nơi kiểm tra đăng nhập, vai trò và giới hạn.

- **Học sinh không có quyền ghi thẳng vào bảng này**, kể cả tạo tranh. Server Action của P2.4 kiểm tra (đã đăng nhập, tài khoản `active`, Zod, dưới 10 tranh/ngày) rồi mới ghi bằng khoá bí mật `SUPABASE_SECRET_KEY` (chỉ ở máy chủ). Lý do: các cột `code`, `original_path`, kích thước ảnh, `status` phải do máy chủ đặt; nếu học sinh được ghi thì phải chặn từng cột, dễ sót.
- **Học sinh đọc được tranh của chính mình** (RLS `owner_id = auth.uid()`), cho P2.5 "Tác phẩm của tôi".
- **Người xem chỉ thấy tranh `approved`**, qua `repository.ts` (DB.5). Cách đọc (khoá bí mật trên máy chủ, hay một hàm như `get_public_profile`) để người làm DB.5 chọn; điều kiện bắt buộc: tranh `pending`, `changes_requested`, `rejected` không bao giờ lọt ra.
- **Kho `originals`:** học sinh không đọc, không ghi tự do. Máy chủ cấp **link tải lên cho đúng một đường dẫn** (Supabase cho link này hạn 2 giờ, không đổi được) `originals/{owner_id}/{id}/original.<đuôi>`; học sinh chỉ tải được đúng file đó. Không cần luật RLS cho học sinh trên kho.

### Mã 6 ký tự

Máy chủ tạo mã ngẫu nhiên và thử lại nếu trùng, với **cả bảng `artworks` lẫn 37 mã trong `catalog.json`**: các tranh đó chưa vào bảng (DB.6) nhưng QR của chúng có thể đã được in.

### Đã chốt (duyệt cùng PR #2)

1. Danh sách cột ở trên, gồm `artist_name` (chỉ cho tranh không có chủ) và trạng thái `changes_requested`.
2. Xoá tài khoản thì xoá tranh của người đó (`on delete cascade`). File ảnh trong kho không tự xoá theo: xoá tài khoản ở `/admin/accounts` (P3.5) xoá cả file.
3. Học sinh không ghi thẳng vào bảng, mọi ghi đi qua máy chủ bằng khoá bí mật.

## Khu quản trị (P3.1–P3.3)

Admin làm mọi việc **bằng phiên đăng nhập của chính mình**, không qua khoá bí mật, để cơ sở dữ liệu tự kiểm tra quyền
một lần nữa: trang hay Server Action có quên kiểm tra thì học sinh vẫn bị chặn.

- `is_admin()`: đúng khi người gọi có `role` là `admin` hoặc `super_admin` **và** `status = 'active'` (admin bị khoá
  mất quyền ngay). Dùng trong các luật dưới.
- Luật đọc thêm cho admin: mọi dòng của `profiles`, `artworks`, `audit_log`; ảnh gốc trong kho `originals`.
- `review_artwork(artwork_id, decision, note, version, display_path, texture_path, share_path)`: quyết định của admin
  với một tranh đang `pending` đã có ảnh. `approve` → `approved` (kèm đường dẫn ảnh công khai, `approved_at`,
  `approved_by`); `request_changes` → `changes_requested`; `reject` → `rejected`; hai cái sau bắt buộc có lời nhắn,
  lưu vào `review_note`. Ghi một dòng `audit_log` trong cùng bước. Tranh không còn `pending` thì báo lỗi, nên bấm hai
  lần chỉ có hiệu lực một lần.
- `audit_log`: `actor_id` (→ `profiles`, `on delete set null`), `action` (`approve` `request_changes` `reject`; ẩn,
  hiện lại, gỡ, sửa ở P3.4), `artwork_id`, `note`, `at`. Không ai sửa hay xoá được từ web.
- `list_public_artworks()`: thứ người xem thấy của bảng `artworks` (DB.5, phần đầu), gọi bằng khoá công khai. Tranh
  `approved` có đủ cột trang cần, tên người vẽ là tên hiển thị hiện tại của chủ và mã hồ sơ công khai; tranh `hidden`,
  `removed` chỉ có mã và trạng thái. Tranh của tài khoản không `active` không hiện, giống trang hồ sơ.
- Kho `artworks` (công khai): `<mã>/v<n>/display.webp`, `texture.webp`, `share.jpg`; chỉ admin ghi được.

## Quản lý tranh (P3.4)

- `audit_log` có thêm các việc `hide`, `show`, `remove`, `edit_artwork`.
- `admin_set_artwork_status(artwork_id, new_status, note, version, display_path, texture_path, share_path)`:
  `approved` → `hidden` (ẩn), `approved` hoặc `hidden` → `removed` (gỡ, không quay lại được), `hidden` → `approved`
  (hiện lại, kèm đường dẫn ảnh công khai mới; tranh phải còn ảnh gốc). Ẩn và gỡ xoá đường dẫn ảnh công khai và lưu lý
  do vào `review_note`. Trạng thái đã đổi thì báo lỗi, nên bấm hai lần chỉ có hiệu lực một lần.
- `admin_edit_artwork(artwork_id, title, theme, medium, fandom, description)`: sửa thông tin tranh chưa gỡ.
- Kho `artworks`: admin xoá được file (ẩn và gỡ xoá ảnh công khai, trong `src/lib/admin/works/apply.ts`).
- Tranh bỏ dở (DB.9): `/api/clean-drafts` dùng khoá bí mật xoá tranh chưa có ảnh gốc sau 24 giờ, xem
  `src/lib/artworks/drafts.ts`.

## AI hỗ trợ duyệt (P4.3)

- `artwork_checks`: một dòng cho mỗi tranh chờ duyệt mà AI đã xem: `original_path` (ảnh đã xem; ảnh mới thì xem lại),
  `outcome` (`ok`, `refused`: bộ lọc an toàn không chịu xem, `unusable`: không đọc được câu trả lời), `needs_review`,
  `reason`, `suggestion` (khu, chất liệu, tên, nhân vật AI đoán), `provider`, `cost_usd`, `checked_at`. Xoá tranh thì
  xoá theo. Chỉ admin đọc; học sinh không đọc được, kể cả tranh của mình.
- `admin_save_artwork_check()`: admin lưu kết quả cho tranh còn `pending` với đúng ảnh đó; ghi đè lần trước.

## Thống kê (P3.9)

- `artwork_views (code, day, views)`: số lượt mở trang mỗi tranh mỗi ngày (giờ Việt Nam). Không có cột nào về người
  xem. Theo mã chứ không nối với `artworks`, vì 37 tranh nhập từ Drive còn ở `catalog.json` tới DB.6. Chỉ admin đọc.
- `count_artwork_view(code)`: cộng một lượt; chỉ khoá bí mật gọi được (route `/api/views`), vì với khoá công khai ai
  cũng có thể thêm mã bịa.
- `admin_stats(days)`: mọi con số của hai dashboard admin trong một lần gọi; chỉ admin gọi được. `days` từ 1 đến 366,
  ngày tính theo giờ Việt Nam; "kỳ trước" là `days` ngày ngay trước đó. Trả về: tranh theo trạng thái và theo tháng;
  tranh gửi và được duyệt trong kỳ và kỳ trước (`period`); việc đang chờ (`waiting`: tranh chờ duyệt, cái cũ nhất, số
  tranh chờ quá 24 / 48 giờ, số tranh AI gắn cờ; tài khoản chờ xác nhận; hồ sơ chờ duyệt); quyết định trong kỳ theo
  loại (`decisions`) và số giờ từ lúc gửi tới quyết định (`review_hours`); lượt xem theo ngày, kỳ trước, theo tranh,
  theo tranh từng ngày; chi phí AI theo tháng; tài khoản theo trạng thái.

## Tài khoản (P3.5)

- `audit_log` có thêm `account_id` (→ `profiles`, `on delete set null`) và các việc `confirm_account`,
  `lock_account`, `unlock_account`, `rename_account`, `approve_profile`, `reject_profile`, `set_role`,
  `delete_account`.
- `can_manage_account(target)`: admin đổi được tài khoản học sinh; tài khoản admin chỉ `super_admin` đổi được; không ai
  tự đổi tài khoản của mình; tài khoản `super_admin` chỉ đổi trong SQL Editor.
- `admin_list_accounts()`: mọi tài khoản kèm email và tên Google (đọc từ `auth.users`, chỉ admin gọi được).
- `admin_set_account_status`, `admin_rename_account`, `admin_review_profile`, `set_role`: mỗi hàm đổi một tài khoản và
  ghi `audit_log` trong cùng bước. `set_role` chỉ `super_admin` gọi được.
- `admin_account_for_deletion()`: kiểm tra có được xoá và trả mã các tranh, để máy chủ xoá ảnh công khai; việc xoá
  (ảnh, tài khoản đăng nhập, rồi hồ sơ và tranh theo `on delete cascade`) dùng khoá bí mật, trong
  `src/lib/admin/accounts/apply.ts`.


## Tour (P3.6)

- `tours`: mỗi tour một dòng (trang web có một tour, `id = 'main'`): tên, lời giới thiệu (tiếng Việt và tiếng Anh) và
  `stops`, một mảng JSON `[{code, note, note_en}]` theo thứ tự. Không tách bảng `tour_stops` như dự kiến ở DB.2: tour
  luôn được đọc và lưu nguyên khối, nên lưu thứ tự mới là một lần ghi, không bao giờ dừng ở danh sách đổi dở. Mã tranh
  không nối với `artworks` vì 37 tranh nhập từ Drive còn ở `catalog.json` tới DB.6; điểm dừng nào mà tranh không còn
  triển lãm thì trang web bỏ qua. Ai cũng đọc được (đó là nội dung trang `/tour`), trừ cột `updated_by`. Chưa có dòng
  nào thì trang web dùng tour viết sẵn trong `src/lib/artworks/catalog.ts`.
- `admin_save_tour(tour_id, title, intro, title_en, intro_en, stops, base)`: chỉ admin gọi được; kiểm tra từng điểm dừng
  (mã 6 ký tự, lời dẫn tối đa 500 ký tự, mỗi tranh một lần, 1–60 điểm dừng), ghi cả tour và một dòng `audit_log`
  (`save_tour`). `base` là `updated_at` lúc admin mở trang: ai đó đã lưu từ lúc đó thì không ghi gì (lỗi 40001), để hai
  người không ghi đè nhau.

## Thuyết minh (P3.7)

- `narrations`: thuyết minh admin đặt ở `/admin/narration`, mỗi tranh một dòng theo mã (`code`): lời tiếng Việt, tiếng
  Anh và đường dẫn file âm thanh trong kho `narrations`. Một dòng thay nguyên thuyết minh gốc của tranh (`catalog.json`
  hoặc học sinh viết); ô trống là không có. Không có dòng thì tranh dùng thuyết minh gốc. Mã không nối với `artworks`,
  cùng lý do với `tours`. Ai cũng đọc được, trừ cột `updated_by`.
- Kho `narrations` công khai, tối đa 10 MB mỗi file, chỉ nhận file âm thanh. File tên `{code}/{ngẫu nhiên}.{đuôi}`:
  mỗi lần tải lên là một tên mới, nên file đã lưu không bao giờ bị ghi đè. Chỉ admin thêm, đọc danh sách và xoá file;
  admin tải lên qua link ký sẵn do máy chủ tạo bằng phiên của chính admin đó.
- `admin_save_narration(work_code, narration, narration_en, audio_path, base, reset)`: chỉ admin gọi được. File mới phải
  đã có trong kho (lỗi P0002 nếu chưa), ghi một dòng `audit_log` (`save_narration`). `base` chống ghi đè như tour;
  `reset` xoá dòng để dùng lại thuyết minh gốc. Trả về `{saved_at, replaced_audio}`: file mà lần lưu này bỏ đi, để máy
  chủ xoá khỏi kho.
- Giọng đọc AI (3D.8) cũng là một file trong kho này: máy chủ nhận MP3 từ Gemini rồi tự tải lên (bằng phiên của admin)
  vào một tên mới của tranh, admin nghe thử, bấm lưu thì đường dẫn đi qua `admin_save_narration` như file tự tải lên.
  Không cần bảng hay cột mới.
