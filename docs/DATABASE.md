# Cơ sở dữ liệu

Bảng trong Supabase (Postgres). File chạy thật: [`supabase/schema.sql`](../supabase/schema.sql); đây giải thích vì sao
bảng như vậy. Liên quan: DB.2–DB.5 trong [PLAN.md](PLAN.md), luồng ảnh trong [IMAGE-STORAGE.md](IMAGE-STORAGE.md).

- Đã có, xem mục dưới: `artworks` (P2.4), `audit_log` (P3.3), `artwork_checks` (P4.3), `artwork_views` (P3.9),
  `tours` (P3.6), `narrations` (P3.7), `reports` (P2.8, P3.8), `artwork_edits` (P2.11), `artwork_embeddings`
  (P4.8). `profiles` (P2.1–P2.3): chú
  thích trong `schema.sql`.

## Cập nhật schema tự động (DB.10)

`.github/workflows/schema.yml` chạy cả `schema.sql` lên project thật sau mỗi lần CI trên `main` xanh, trong một
transaction: lỗi ở đâu thì database giữ nguyên như trước. Project đã có đúng bản này (sha256 ở comment của bảng
`profiles`) thì bỏ qua. Cần secret `SUPABASE_DB_URL` của repo: chuỗi kết nối **Session pooler** (Supabase → Connect),
vì kết nối thẳng của gói miễn phí chỉ có IPv6 mà máy của GitHub không vào được. Chạy tay: Actions → Database schema →
Run workflow.

Vercel deploy không chờ CI, nên khi CI của commit mới nhất trên `main` đỏ, hay bước chạy `schema.sql` lỗi, trang có thể
chạy code mới trên cơ sở dữ liệu cũ: workflow mở issue "schema.sql chưa lên cơ sở dữ liệu thật" (hoặc thêm vào issue
đang mở).

Vì cả file chạy lại mỗi lần, mọi thay đổi phải chạy lại được (`if not exists`, `create or replace`, `drop … if
exists`). Vercel deploy code cùng lúc, nên đổi tên hay xoá cột thì làm hai bước: thêm cái mới và deploy, rồi mới bỏ cái
cũ. `npm run test:db` (CI chạy trước) bắt lỗi quyền trước khi lên project thật.

## Sao lưu (DB.7)

Gói Free của Supabase không có bản sao lưu tải về được. `.github/workflows/backup.yml` chạy 2 giờ sáng mỗi ngày (giờ
Việt Nam): `pg_dump` dữ liệu các bảng `public` cùng `auth.users`, `auth.identities` (bảng `profiles` trỏ tới), nén, mã
hoá bằng gpg rồi lưu thành artifact `supabase-backup-<ngày>`, giữ 90 ngày. Chạy tay: Actions → Database backup → Run
workflow.

- Chỉ có dữ liệu: cấu trúc bảng lấy từ `schema.sql`. File trong Storage sao lưu ở job riêng (dưới đây).
- Phải mã hoá vì repo công khai: ai đăng nhập GitHub cũng tải được artifact, mà bản dump có email và tài khoản học
  sinh.
- Cần 2 secret của repo: `SUPABASE_DB_URL` (như mục trên) và `BACKUP_PASSPHRASE` (chuỗi ngẫu nhiên dài, vd.
  `openssl rand -base64 32`). Mất mật khẩu này thì không mở được bản nào: cất thêm một bản ngoài GitHub. Thiếu một trong
  hai thì workflow bỏ qua.
- Chạy theo lịch mà một job lỗi thì workflow mở issue "Sao lưu hằng đêm bị lỗi" (hoặc thêm vào issue đang mở). Sửa xong,
  chạy tay cho xanh rồi đóng issue.

Khôi phục vào một project trống: chạy `schema.sql` trước, rồi

```sh
gpg -d backup.sql.gz.gpg | gunzip > backup.sql
psql "<chuỗi Session pooler của project mới>" -v ON_ERROR_STOP=1 -c "set session_replication_role = replica" \
  -c "delete from public.themes" -c "delete from public.palettes" -c "delete from public.mediums" \
  -c "delete from public.site_settings" -f backup.sql
```

`session_replication_role = replica` tắt trigger và khoá ngoại trong lúc chép, để thứ tự bảng không làm lỗi.
Các lệnh `delete` bỏ 4 khu, 10 bộ màu, 5 chất liệu và dòng cài đặt `schema.sql` vừa tạo, vì bản sao lưu đã có cả
(DB.11, DB.12, P3.14); không dùng `truncate … cascade`, lệnh này xoá theo cả `artworks`. Đã thử cả
vòng (dump, mã hoá, giải mã, khôi phục vào database mới) trên Postgres tạm dựng từ `schema.sql`; còn thử một lần với
project thật.

### File trong Storage (M13)

Cùng workflow, job "Back up Storage files" tải mọi file của mọi kho (`originals`, `artworks`, `narrations`,
`sections`) bằng `scripts/backup-storage.mts`, nén, mã hoá gpg bằng cùng `BACKUP_PASSPHRASE`, lưu thành artifact
`supabase-storage-<ngày>`, giữ 30 ngày (khoảng 60 MB mỗi bản lúc 12/2026). Kho riêng có ảnh chưa duyệt và giọng học
sinh nên cũng phải mã hoá.

- Cần thêm 2 secret của repo: `SUPABASE_URL` (vd. `https://<mã>.supabase.co`) và `SUPABASE_SECRET_KEY`. Khoá này ghi
  được, nhưng job chỉ liệt kê và tải xuống. Thiếu secret thì job bỏ qua.
- Job báo lỗi khi thiếu kho `artworks` hay `originals`, một trong hai rỗng, hoặc có file tải không được (đã thử hai
  lần): bản sao lưu thiếu thì phải thấy ngay. File vừa bị xoá trong lúc sao lưu thì bỏ qua; `manifest.json` chỉ ghi
  file có trong bản sao lưu.
- Chạy trên máy: `npm run backup:storage` (ghi vào `storage-backup/`, đã có trong `.gitignore`).

Khôi phục, **sau khi** đã khôi phục dữ liệu ở trên (đường dẫn file có id của tranh và tài khoản): tải artifact, giải
nén zip, rồi

```sh
gpg -d storage-backup.tar.gz.gpg | tar -xzf -          # ra thư mục storage-backup/
npm run restore:storage -- storage-backup              # chỉ in project đích và số file, chưa chép
npm run restore:storage -- storage-backup --yes        # chép thật
```

`restore:storage` chép vào project của `NEXT_PUBLIC_SUPABASE_URL` trong `.env.local` (kiểm tra kỹ project ở dòng đầu khi
chạy thử), cần các kho đã có (`schema.sql` tạo), không ghi đè file đã có nên chạy lại được. Chỉ chép file mà cơ sở
dữ liệu còn dùng: bỏ qua tranh đã gỡ, tài khoản đã xoá; cơ sở dữ liệu trống thì dừng. Khôi phục cả dữ liệu từ bản cũ
thì việc gỡ, xoá làm sau ngày sao lưu cũng mất: phải gỡ, xoá lại trước khi chép file. Xong thì xoá
`storage-backup/` và file giải mã. Đã thử trên máy: tải 218 file từ project thật, mã hoá, giải mã, so lại giống hệt,
chạy thử khôi phục; còn chép thật vào project trống (cùng M6).

## Bảng `artworks` (P2.4)

Mỗi tranh một dòng: tranh học sinh đăng (P2.4) và 37 tranh của `sample.json` khi đã chạy `npm run import:supabase`
(DB.6: không chủ, ảnh gốc ở `originals/catalog/<mã>/`,
[IMAGE-STORAGE.md](IMAGE-STORAGE.md#chép-sang-supabase-db6-bước-1-npm-run-importsupabase)). Cột khớp `ArtworkSchema`
(`src/lib/artworks/schema.ts`) và sơ đồ ảnh trong IMAGE-STORAGE.md, để DB.5 đổi `repository.ts` sang đọc bảng này mà
trang và phòng 3D không phải sửa. Kiểu có `?`: có thể trống.

| Cột | Kiểu | Ghi chú | Ứng với `Artwork` |
|---|---|---|---|
| `id` | uuid, khoá chính | id nội bộ, trong đường dẫn kho `originals/{owner_id}/{id}/` | (không có) |
| `code` | text, duy nhất, `^[a-z0-9]{6}$` | mã cố định trong link và QR, **không bao giờ đổi** | `code` |
| `owner_id` | uuid? → `profiles.id` | người đăng; trống với tranh nhập từ Drive (DB.6). Xoá tài khoản thì xoá tranh (`on delete cascade`), như trang quy định đã hứa | (không có) |
| `artist_name` | text? | chỉ cho tranh không chủ (nhập từ Drive): "Ẩn danh" hoặc tên đã được đồng ý (D3). Tranh có chủ lấy tên hiển thị hiện tại của chủ, không chép vào đây (đổi tên là đổi ở mọi tranh) | `artistName` = tên của chủ, không thì `artist_name`, không thì "Ẩn danh" |
| `title` | text, 1–120 ký tự | | `title` |
| `theme` | text → `themes.id` | khu trưng bày (DB.11); khu còn tranh thì không xoá được | `theme` |
| `medium` | text? → `mediums.id` | chất liệu (P3.14); chất liệu còn tranh thì không xoá được | `medium` |
| `fandom` | text?, ≤ 80 | "nhân vật từ" (Genshin Impact…), để gom bộ sưu tập | `fandom` |
| `description` | text?, ≤ 2000 | lời giới thiệu của học sinh | `description` |
| `description_en` | text?, ≤ 2000 | lời giới thiệu tiếng Anh; hiện chỉ tranh chép từ `sample.json` có (DB.6) | `descriptionEn` |
| `process_steps` | smallint 0–5, mặc định 0 | số ảnh quá trình vẽ (QV.4); ảnh nằm theo quy ước đường dẫn, không lưu đường dẫn ([IMAGE-STORAGE.md](IMAGE-STORAGE.md#sắp-xếp-file-trong-storage)) | `processFrames` |
| `narration` | text? | thuyết minh học sinh viết. Thuyết minh admin sửa: bảng `narrations` (P3.7) | `narration` |
| `audio_path` | text? | bản học sinh tự thu âm giới thiệu tranh (3D.7), riêng tư trong `originals`: `{owner}/{id}/voice.{webm,m4a,ogg}` (ràng buộc kiểm đúng dạng). Người xem chỉ nhận đuôi file (`voice_ext` của `list_public_artworks()`, tranh đang trưng bày) | `audioUrl` (bản công khai cạnh `display.webp`); thuyết minh admin đặt thì thay |
| `status` | text, mặc định `pending` | `pending` `changes_requested` `approved` `rejected` `hidden` `removed`. **Thêm `changes_requested`** so với Zod hiện tại (vòng đời: IMAGE-STORAGE.md) | `status` |
| `review_note` | text?, ≤ 300 | lý do từ chối hoặc lời nhắn yêu cầu sửa; học sinh thấy ở P2.5 | (không có) |
| `original_path` | text? | ảnh gốc trong `originals`. **Trống = học sinh chưa tải ảnh xong** (tranh bỏ dở) | (không có) |
| `image_width`, `image_height` | int? | kích thước ảnh gốc, máy chủ đọc từ chính file | `imageWidth`, `imageHeight` |
| `image_version` | int, mặc định 0 | `n` trong `artworks/{code}/v{n}/`, tăng mỗi lần thay ảnh (IMAGE-STORAGE.md) | (không có) |
| `display_path`, `texture_path`, `share_path` | text? | ảnh công khai, chỉ có khi `approved` (tạo lúc duyệt, P3.3) | `imageUrl`, `textureUrl`, `shareImageUrl` qua `publicImageUrl()` |
| `removal_requested_at` | timestamptz? | học sinh xin gỡ tranh đang trưng bày hoặc đang ẩn (P2.7); admin gỡ ở `/admin/artworks` | (không có) |
| `created_at` | timestamptz | lúc tạo dòng (bước 1 luồng đăng) | |
| `submitted_at` | timestamptz? | lúc tải ảnh xong; giới hạn số tranh mỗi ngày đếm theo cột này | |
| `approved_at`, `approved_by` | timestamptz, uuid → `profiles.id` | | `createdAt` (trang công khai dùng `approved_at`) |

Ảnh quá trình vẽ (QV.4): chỉ một cột đếm `process_steps`, không có bảng riêng. Ảnh đã nắn trên trình duyệt, cùng khung
với ảnh tranh, nên không cần lưu góc hay kích thước từng bước; thứ tự là số trong tên file. `list_public_artworks()` trả
`process_steps` của tranh đang trưng bày (tranh ẩn: 0). Học sinh thay ảnh tranh (P2.6) hoặc admin nhận bản sửa có ảnh
mới (P2.11) thì `process_steps` về 0 và ảnh quá trình cũ bị xoá: chúng được căn theo ảnh cũ.

### Ai đọc, ai ghi

**Mọi thay đổi đi qua máy chủ Next.js** (kiểm tra đăng nhập, vai trò, giới hạn), theo IMAGE-STORAGE.md.

- **Học sinh không ghi thẳng vào bảng**, kể cả tạo tranh: Server Action P2.4 kiểm tra (đã đăng nhập, tài khoản
  `active`, đang nhận tranh, Zod, dưới số tranh mỗi ngày) rồi ghi bằng khoá bí mật `SUPABASE_SECRET_KEY` (chỉ ở máy chủ). Lý do: `code`,
  `original_path`, kích thước ảnh, `status` phải do máy chủ đặt; cho học sinh ghi thì phải chặn từng cột, dễ sót.
- **Học sinh đọc được tranh của mình** (RLS `owner_id = auth.uid()`), cho P2.5 "Tác phẩm của tôi".
- **Người xem chỉ thấy tranh `approved`**, qua `repository.ts` (DB.5). Cách đọc (khoá bí mật trên máy chủ, hay hàm như
  `get_public_profile`) do người làm DB.5 chọn; bắt buộc: tranh `pending`, `changes_requested`, `rejected` không bao
  giờ lọt ra.
- **Kho `originals`**: học sinh không đọc, không ghi tự do. Máy chủ cấp **link tải lên cho đúng một đường dẫn**
  `originals/{owner_id}/{id}/original.<đuôi>` (Supabase đặt hạn 2 giờ, không đổi được; link không ghi đè được
  file đã có, nên file đã kiểm tra thì không tráo được). Không cần RLS cho học sinh
  trên kho.

### Mã 6 ký tự

Máy chủ tạo ngẫu nhiên, trùng thì thử lại (ràng buộc unique của bảng `artworks`). 37 mã của triển lãm đầu đã nằm
trong bảng (DB.6), nên không cần giữ riêng.

### Đã chốt (duyệt cùng PR #2)

1. Danh sách cột trên, gồm `artist_name` và trạng thái `changes_requested`.
2. Xoá tài khoản thì xoá tranh (`on delete cascade`), không tự xoá file ảnh trong kho; xoá tài khoản ở `/admin/accounts`
   (P3.5) khoá tài khoản, xoá file, xoá tài khoản, rồi dọn file tới muộn; dừng giữa chừng thì bấm xoá lại (P1.25).
3. Học sinh không ghi thẳng vào bảng; mọi ghi qua máy chủ bằng khoá bí mật.

## Khu quản trị (P3.1–P3.3)

Admin dùng **phiên của chính mình**, không khoá bí mật, để cơ sở dữ liệu kiểm tra quyền lần nữa: trang hay Server
Action quên kiểm tra thì học sinh vẫn bị chặn.

- `is_admin()`: `role` là `admin` hoặc `super_admin` **và** `status = 'active'` (admin bị khoá mất quyền ngay). Dùng
  trong các luật dưới.
- Admin đọc thêm: mọi dòng `profiles`, `artworks`, `audit_log`; ảnh gốc trong kho `originals`.
- `review_artwork(artwork_id, decision, note, version, display_path, texture_path, share_path)`: cho tranh `pending`
  đã có ảnh. `approve` → `approved` (kèm đường dẫn ảnh công khai, `approved_at`, `approved_by`); `request_changes` →
  `changes_requested`; `reject` → `rejected`; hai cái sau bắt buộc lời nhắn, lưu vào `review_note`. Ghi `audit_log`
  cùng bước. Tranh hết `pending` thì báo lỗi, nên bấm hai lần chỉ có hiệu lực một lần.
- `audit_log`: `actor_id` (→ `profiles`, `on delete set null`), `action` (`approve` `request_changes` `reject`; ẩn,
  hiện lại, gỡ, sửa ở P3.4), `artwork_id`, `note`, `at`. Không ai sửa, xoá được từ web. Admin đọc ở `/admin/history`
  (P3.14), mới nhất trước, lọc theo loại việc, người làm, khoảng ngày (index `audit_log_at`, `audit_log_actor_at`).
  Thêm thao tác mới vào `audit_log_action_check` thì thêm tên của nó ở `src/lib/admin/history/labels.ts`.
  `waiting_since` (P1.21): với một lần duyệt, lúc tranh được gửi; với tranh học sinh tự xoá
  (`delete_own_work`, P1.25), cũng vậy, để xoá tranh không trả lại lượt đăng trong 24 giờ. Trống ở việc khác và ở dòng
  cũ không còn biết.
- `list_public_artworks()`: phần người xem thấy của `artworks` (DB.5, phần đầu), gọi bằng khoá công khai. Tranh
  `approved`: đủ cột trang cần, tên người vẽ = tên hiển thị hiện tại của chủ, mã hồ sơ công khai. Tranh `hidden`,
  `removed`: chỉ mã và trạng thái. Tranh của tài khoản không `active` không hiện, như trang hồ sơ. Mỗi lần gọi trả tối
  đa 1000 dòng, nên code đọc theo trang (`readAll`, `src/lib/supabase/read-all.ts`), xếp theo mã.
- `public_artwork_statuses(codes)` (P1.23): trạng thái của vài mã, cùng điều kiện hiện với `list_public_artworks()`; đổi
  điều kiện thì đổi cả hai (`rls.sql` so hai hàm). Proxy gọi ở mỗi lần mở link tranh.
- Kho `artworks` (công khai): `<mã>/v<n>/display.webp`, `texture.webp`, `share.jpg`; chỉ admin ghi.

## Quản lý tranh (P3.4)

- `audit_log` thêm việc `hide`, `show`, `remove`, `edit_artwork`.
- `admin_set_artwork_status(artwork_id, new_status, note, version, display_path, texture_path, share_path)`:
  `approved` → `hidden` (ẩn); `approved`/`hidden` → `removed` (gỡ, không quay lại được); `hidden` → `approved` (hiện
  lại, kèm đường dẫn ảnh công khai mới; phải còn ảnh gốc). Ẩn, gỡ: xoá đường dẫn ảnh công khai, lưu lý do vào
  `review_note`. Trạng thái đã đổi thì báo lỗi (bấm hai lần chỉ có hiệu lực một lần).
- `admin_edit_artwork(artwork_id, title, theme, medium, fandom, description)`: sửa thông tin tranh chưa gỡ.
- Kho `artworks`: admin xoá được file (ẩn, gỡ xoá ảnh công khai, trong `src/lib/admin/works/apply.ts`).
- Gỡ (P1.17) còn xoá thuyết minh, bản sửa đang chờ, embedding, điểm dừng trong tour, và đặt `files_due_at` để
  `/api/clean-drafts` xoá file thêm lần nữa ([IMAGE-STORAGE.md](IMAGE-STORAGE.md#vòng-đời-của-một-bức-tranh)).
- Tranh bỏ dở (DB.9): `/api/clean-drafts` dùng khoá bí mật xoá tranh chưa có ảnh gốc sau 24 giờ
  (`src/lib/artworks/drafts.ts`), và file của bản sửa tranh gửi dở
  ([IMAGE-STORAGE.md](IMAGE-STORAGE.md#vòng-đời-của-một-bức-tranh)).

## Báo cáo (P2.8, P3.8)

- `reports`: một dòng cho mỗi cặp (mã tranh, lý do) đang mở, có `count`; không lưu gì về người gửi. Cột và lý do: chú
  thích trong `schema.sql`. Ghi bằng `report_artwork()` (chỉ khoá bí mật, P2.8); admin đọc thẳng.
- `admin_resolve_reports(work_code, seen_until)`: admin đóng các báo cáo đang mở của một tranh (`resolved`,
  `resolved_at`, `resolved_by`) có `last_at` không sau `seen_until` (bỏ trống: đóng hết), trả số dòng đã đóng; không
  còn dòng mở thì lỗi P0002, chỉ còn dòng mới hơn `seen_until` thì lỗi P0004. Ghi một dòng `audit_log` `resolve_reports`,
  mã tranh ở `note` (37 tranh nhập từ Drive chưa có dòng trong `artworks`). Báo lại sau đó thì mở dòng mới.
- Trang `/admin/reports` (`src/lib/admin/reports/`): ẩn tranh (nếu chọn) bằng `admin_set_artwork_status` như P3.4,
  rồi mới đóng báo cáo.

## Sửa tranh đang trưng bày (P2.11)

Học sinh sửa tranh `approved` thì bản sửa chờ admin, tranh đang hiện (và QR đã in) giữ nguyên, như tên và giới thiệu
ở P2.3. Bảng riêng thay vì thêm cột `pending_*` vào `artworks`: bản sửa có đủ năm thông tin và có thể kèm ảnh mới,
`artworks` giữ đúng bản đang trưng bày, và học sinh đọc được bản sửa của mình mà không thêm quyền gì trên `artworks`.

- `artwork_edits`: một dòng cho mỗi tranh (khoá `artwork_id` → `artworks`, xoá tranh thì xoá theo). `title`, `theme`,
  `medium`, `fandom`, `description` như `artworks`; `original_path`, `image_width`, `image_height` khi có ảnh mới
  (trống = giữ ảnh); `status` `pending` hoặc `rejected`; `review_note` (lý do không nhận, ≤ 300); `submitted_at`.
- **Ghi:** máy chủ bằng khoá bí mật (form sửa tranh, `src/lib/artworks/edit-actions.ts`), như `artworks`. Bản sửa mới
  thay bản đang chờ và đưa bản bị từ chối về `pending`. Không tính vào giới hạn số tranh mỗi ngày (mỗi tranh chỉ một dòng).
  Học sinh huỷ bản đang chờ thì máy chủ xoá dòng (`cancelEdit`).
- **Đọc:** chủ tranh (RLS qua `artworks.owner_id`) và admin. Người xem không đọc được.
- `review_artwork_edit(artwork_id, submitted_at, accept, note, version, display_path, texture_path, share_path)`: admin
  nhận hoặc không nhận bản sửa đang chờ, gọi tên bằng `submitted_at`, nên bản học sinh vừa thay không bị duyệt nhầm.
  Nhận: chép thông tin vào `artworks`, có ảnh mới thì kèm đường dẫn ảnh công khai `v{n+1}` máy chủ vừa tạo; xoá dòng.
  Không nhận: bắt buộc lời nhắn, `status = 'rejected'`, bỏ đường dẫn ảnh mới. Ghi `audit_log` `approve_edit` /
  `reject_edit`. Tranh đã ẩn hay gỡ thì bản sửa không duyệt được (P0002).
- `admin_list_edits()`: bản sửa đang chờ của tranh còn trưng bày, cũ nhất trước, kèm bản đang hiện và người vẽ; mục
  "Bản sửa tranh đang trưng bày" ở `/admin/review` (`src/lib/admin/edits/`).

## AI hỗ trợ duyệt (P4.3)

AI đang tắt (P4.9): bảng còn, không có dòng mới.

- `artwork_checks`: mỗi tranh chờ duyệt (hoặc ảnh mới của bản sửa chờ duyệt, P2.11) AI đã xem một dòng:
  `original_path` (ảnh đã xem; ảnh mới thì xem lại),
  `outcome` (`ok`; `refused`: bộ lọc an toàn không chịu xem; `unusable`: không đọc được câu trả lời), `needs_review`,
  `reason`, `suggestion` (khu, chất liệu, tên, nhân vật AI đoán), `provider`, `cost_usd` (lần xem này), `checked_at`. Xoá tranh thì
  xoá theo. Chỉ admin đọc; học sinh không đọc được, kể cả tranh của mình.
- `admin_save_artwork_check()`: admin lưu kết quả cho tranh còn `pending` với đúng ảnh đó, hoặc cho ảnh mới của bản
  sửa còn chờ của tranh đang trưng bày; ghi đè lần trước.

## Tranh tương tự (P4.8)

AI đang tắt (P4.9): các vector cũ còn trong bảng nhưng trang web không đọc, không tạo thêm.

- `artwork_embeddings (code, model, source_hash, embedding, embedded_at)`: mỗi tranh đang trưng bày một vector 768
  chiều (`extensions.vector`, pgvector), làm từ ảnh và chữ của tranh (`src/lib/artworks/embeddings.ts`).
  Tranh của học sinh chỉ gửi cho AI khi chủ tranh đã đồng ý bản quy định hiện tại (`consentedCodes`).
  `source_hash` là dấu của model, ảnh và chữ: khác thì tạo lại. Xoá tranh thì xoá theo. Chỉ máy chủ (khoá bí mật) đọc
  ghi; khách, học sinh, admin đều không đọc thẳng.
- `similar_artworks(work_code, how_many)`: tranh đang trưng bày gần nhất (cosine) với một tranh đang trưng bày, cùng
  model, tối đa 12; bỏ tranh của tài khoản không còn hoạt động. Chưa cần index: vài trăm tranh so hết vẫn nhanh.
- `test:db` cần pgvector: CI dùng ảnh `pgvector/pgvector:pg17`; trên máy cần pgvector cho Postgres đang dùng.

## Thống kê (P3.9)

- `artwork_views (code, day, views)`: lượt mở trang mỗi tranh mỗi ngày (giờ Việt Nam); không cột nào về người xem. Theo
  mã, không nối `artworks`, để lượt xem của tranh đã xoá vẫn còn. Chỉ admin đọc.
- `count_artwork_view(code)`: cộng một lượt; chỉ khoá bí mật gọi được (route `/api/views`), vì với khoá công khai ai
  cũng thêm được mã bịa.
- `ai_spend (month, task, calls, cost_usd)` (P1.24): tổng chi phí AI mỗi tháng (giờ Việt Nam) theo loại việc; không cột
  nào về tranh hay người. `count_ai_calls(task, cost_usd, calls)` cộng vào, chỉ khoá bí mật gọi được
  (`src/lib/ai/spend.ts`); admin đọc qua `admin_stats()`.
- `admin_stats(days)`: mọi con số của hai dashboard admin trong một lần gọi; chỉ admin gọi. `days` 1–366, ngày theo giờ
  Việt Nam; "kỳ trước" là `days` ngày ngay trước đó. Trả về: tranh theo trạng thái, theo tháng; tranh gửi và được
  duyệt trong kỳ và kỳ trước (`period`); việc đang chờ (`waiting`: tranh chờ duyệt, cái cũ nhất, số tranh chờ quá 24 /
  48 giờ, số tranh AI gắn cờ; tài khoản chờ xác nhận; hồ sơ chờ duyệt); quyết định trong kỳ theo loại (`decisions`) và
  số giờ từ lúc gửi tới quyết định (`review_hours`, từ `audit_log.waiting_since`); lượt xem theo ngày, kỳ trước, theo tranh, theo tranh từng ngày;
  chi phí AI theo tháng (`ai_spend`); tài khoản theo trạng thái. Tranh không có `owner_id` (nhập từ Drive) không tính ở số theo
  trạng thái, theo tháng, theo kỳ (P1.21).

## Tài khoản (P3.5)

- `audit_log` thêm `account_id` (→ `profiles`, `on delete set null`) và việc `confirm_account`, `lock_account`,
  `unlock_account`, `rename_account`, `approve_profile`, `reject_profile`, `set_role`, `delete_account`.
- `can_manage_account(target)`: admin đổi được tài khoản học sinh; tài khoản admin chỉ `super_admin` đổi; không ai tự
  đổi tài khoản mình; tài khoản `super_admin` chỉ đổi trong SQL Editor.
- `admin_list_accounts()`: mọi tài khoản kèm email, tên Google (từ `auth.users`); chỉ admin gọi.
- `admin_set_account_status`, `admin_rename_account`, `admin_review_profile`, `set_role`: mỗi hàm đổi một tài khoản,
  ghi `audit_log` cùng bước. `set_role` chỉ `super_admin` gọi.
- P3.12: `profiles.wants_admin` (mặc định `false`) bật khi người mới chọn "Giáo viên, cán bộ nhà trường" ở
  `/welcome`; chỉ ghi được lúc tạo hồ sơ, chủ tài khoản không tự đổi. `set_role(..., 'admin')` cấp cho tài khoản đã
  xác nhận, hoặc cho tài khoản chờ đã xin quyền (xác nhận luôn trong cùng bước); `set_role(..., 'student')` thu quyền
  admin hoặc từ chối yêu cầu (tài khoản thành học sinh chờ xác nhận). `admin_list_accounts()` trả thêm `wants_admin`,
  `admin_stats()` đếm riêng `waiting.admin_requests`, không gộp vào tài khoản học sinh chờ xác nhận.
- `admin_account_for_deletion()`: kiểm tra có được xoá, trả mã các tranh để máy chủ xoá ảnh công khai. Xoá (ảnh, tài
  khoản đăng nhập, rồi hồ sơ và tranh theo `on delete cascade`) dùng khoá bí mật, ở `src/lib/admin/accounts/apply.ts`.
- P2.2: `profiles.rules_version`, `rules_accepted_at`: bản quy định người đó đồng ý sau cùng và lúc đồng ý (ghi khi tạo
  hồ sơ ở `/welcome`). Khác `RULES_VERSION` (`src/lib/auth/rules.ts`) thì học sinh phải đồng ý bản mới ở
  `/rules/accept` trước khi đăng tranh, sửa tranh, đổi hồ sơ (`needsRulesConsent`); admin không bị hỏi. Chủ tài khoản
  không ghi thẳng hai cột này: `accept_rules(version)` ghi cho chính mình (22023 khi phiên bản sai dạng, P0002 khi
  chưa có hồ sơ) và một dòng `audit_log` `accept_rules` kèm phiên bản; đồng ý lại đúng bản đang có thì không ghi gì.

## Khu trưng bày (DB.11)

- `themes`: mỗi khu một dòng: `id` (chữ thường, gạch nối, không được là `lobby`: id sảnh 3D), tên Việt và Anh,
  `description` (≤ 300 ký tự: cho học sinh chọn khu và gợi ý AI), `letter` (một chữ hoa, duy nhất: mã phòng 3D "G.2";
  ràng buộc `deferrable` để một lần lưu đổi chéo chữ của hai khu được), `palette` (khoá ngoại tới `palettes.id`, DB.12),
  `position` (thứ tự hiện), `accepting` (tắt: không chọn được khi đăng tranh mới, tranh cũ vẫn trưng bày). DB.12 thêm
  `intro`, `intro_en` (giới thiệu cho người xem, ≤ 500 ký tự) và ảnh đại diện: `cover_code` (khoá ngoại tới
  `artworks.code`, `on delete set null`; phải là tranh đang trưng bày của khu) hoặc `cover_path` (ảnh tải lên kho
  `sections`), không bao giờ cả hai; không có thì trang lấy tranh đầu của khu. Ai cũng đọc, trừ `updated_by`.
- `artworks.theme`, `artwork_edits.theme` là khoá ngoại tới `themes.id`: không có khu lạ, khu còn tranh thì không xoá
  được. Thay cho `check (theme in (...))` cũ, nên thêm khu không cần sửa schema.
- `schema.sql` chỉ tạo 4 khu đầu (anime, manga, game, chan-dung) khi bảng trống: chạy lại file (DB.10) không đem lại
  khu đã xoá hay ghi đè tên đã sửa. `npm run test:db` chạy `schema.sql` hai lần để giữ điều này.
- Trang đọc danh sách qua `listSections()` (`src/lib/artworks/repository.ts`, cache như tranh); mỗi tranh mang sẵn tên,
  chữ cái, bộ màu của khu mình (`section`), nên thẻ tranh, nhãn in, phòng 3D không cần danh sách. Không có Supabase thì
  danh sách là `sections` trong `sample.json`.
- Admin sửa ở `/admin/themes` (`src/lib/admin/themes/`), qua ba hàm, mỗi hàm một dòng `audit_log` (id khu trong
  `note`):
  - `admin_save_themes(rows, base)`: lưu cả danh sách theo thứ tự (tên, mô tả, chữ cái, bộ màu, nhận tranh), tối đa
    26 khu. Khu thêm mới có `new: true`; mọi khu đang có phải có mặt, id không đổi, không xoá khu ở đây. `base` là
    `updated_at` mới nhất lúc mở trang: có người lưu, thêm hay xoá khu từ đó thì không ghi gì (40001). Phải còn ít nhất
    một khu nhận tranh (22023). Chỉ dòng đổi mới có `updated_at` mới; `audit_log` `save_themes` ghi các id đã đổi.
  - `admin_move_theme_works(from_id, to_id)`: chuyển mọi tranh và bản sửa của học sinh sang khu khác, trả số tranh
    (`move_theme_works`, `note` "from -> to (n)").
  - `admin_delete_theme(theme_id)`: chỉ khu không còn tranh hay bản sửa (23503, như khoá ngoại khi học sinh vừa đăng
    vào); không xoá khu nhận tranh duy nhất (P0001) (`delete_theme`).
  Lưu và xoá khoá bảng `themes` với nhau, nên hai admin không chen nhau. Mỗi thay đổi gọi `publicPagesChanged()`.
  `admin_delete_theme` trả đường dẫn ảnh tải lên của khu (nếu có) để máy chủ xoá file.

### Bộ màu, giới thiệu, ảnh đại diện (DB.12)

- `palettes`: bộ màu phòng 3D, mỗi bộ 11 màu `#rrggbb` (tường, tường nhấn, sàn, …, chữ tên khu). 10 bộ có sẵn
  (`builtin`) định nghĩa ở `src/lib/artworks/palettes.ts`; `schema.sql` chép lại mỗi lần chạy (chỉ dòng còn `builtin`),
  test `palettes.test.ts` giữ hai nơi giống nhau. Admin tự tạo thêm; bộ có sẵn không sửa, không xoá được (P0001), bộ
  khu nào đang dùng không xoá được (23503). Ai cũng đọc, trừ `updated_by`. Trang đọc qua `listPalettes()`; chưa có bảng
  (vài phút sau deploy, trước khi CI chạy `schema.sql`) thì dùng 10 bộ có sẵn và cột cũ của `themes`.
- Kho `sections`: ảnh đại diện tải lên, công khai, ≤ 2 MB, chỉ WebP. Tên `{id khu}/{ngẫu nhiên}.webp`; chỉ admin tải
  lên, xoá.
- Hàm (mỗi hàm một dòng `audit_log`):
  - `admin_save_theme(theme_id, label, label_en, description, intro, intro_en, letter, palette, accepting, cover_code,
    cover_path, base)`: lưu một khu từ trang riêng của nó (`save_theme`). `base` là `updated_at` của khu đó (40001).
    Ảnh phải là tranh đang trưng bày của khu (22023) hoặc file đã có trong kho (P0002); tranh bìa đã lưu mà không còn
    trưng bày ở khu thì được bỏ, không báo lỗi (P1.21). Trả `{saved_at,
    replaced_picture}`: ảnh tải lên không còn dùng để máy chủ xoá.
  - `admin_move_works(codes, to_id)`: chuyển 1–200 tranh (và bản sửa của chúng) sang khu khác, trả số tranh đã chuyển;
    mỗi tranh một dòng `move_work` (`note` "from -> to"). Tranh đang là ảnh đại diện của khu cũ thì khu đó bỏ ảnh.
  - `admin_save_palette(palette_id, label, colours, base)`: tạo (base null) hay sửa bộ tự tạo (`save_palette`).
  - `admin_delete_palette(palette_id)` (`delete_palette`).

## Chất liệu và cài đặt trang (P3.14)

- `mediums`: mỗi chất liệu một dòng: `id` (chữ thường, gạch nối, không bao giờ đổi, không được là `khac`: câu trả lời
  "không rõ" của AI), `label`, `label_en`, `ai_hint` (≤ 200 ký tự, tiếng Anh: tả cho AI gợi ý chất liệu), `looking`,
  `looking_en` (≤ 400 ký tự, có thể trống: gợi ý cách ngắm tranh ở trang tranh), `position`, `accepting` (tắt: không
  chọn được cho tranh mới hay bản sửa, tranh cũ giữ nguyên). Ai cũng đọc, trừ `updated_by`.
- `artworks.medium`, `artwork_edits.medium` là khoá ngoại tới `mediums.id`, thay cho `check (medium in (...))` cũ.
- `schema.sql` tạo 5 chất liệu đầu chỉ lúc tạo bảng, nên chạy lại file không đem lại chất liệu đã xoá (kể cả khi xoá
  hết) hay ghi đè chỗ đã sửa. 5 chất liệu này cũng là `DEFAULT_MEDIUMS` (`src/lib/artworks/mediums.ts`): danh sách khi
  không có Supabase; `mediums.test.ts` giữ hai nơi giống nhau.
- Trang đọc danh sách qua `listMediums()` (`src/lib/artworks/repository.ts`, cache như tranh); mỗi tranh mang sẵn tên
  chất liệu (`mediumName`), nên thẻ tranh, nhãn in, phòng 3D không cần danh sách. Bộ lọc ở `/gallery` chỉ hiện chất
  liệu đang có tranh. Form đăng, sửa tranh chỉ cho chọn chất liệu đang nhận tranh (cộng chất liệu tranh đang có); máy
  chủ kiểm lại (`mayChooseMedium`). AI gợi ý chất liệu theo `ai_hint`. Admin sửa danh sách ở `/admin/mediums`
  (`src/lib/admin/mediums/`); mỗi thay đổi gọi `publicPagesChanged()`.
- `site_settings`: đúng một dòng (khoá chính `id` chỉ nhận `true`): `accepting` (có nhận tranh mới và bản sửa không),
  `notice`, `notice_en` (lời báo cho học sinh ở chỗ đăng tranh, ≤ 300 ký tự, có thể trống), `submissions_per_day`
  (1–100, mặc định 10), `ai_budget_usd` (0–100, mặc định 5). Mặc định bằng giá trị code dùng trước đây; chạy lại
  `schema.sql` không đặt lại. Ai cũng đọc, trừ `updated_by`.
- Hàm (mỗi hàm một dòng `audit_log`):
  - `admin_save_mediums(rows, base)`: lưu cả danh sách theo thứ tự, như `admin_save_themes` (tối đa 30; `new: true`
    cho chất liệu thêm mới; 40001 khi có người đổi từ lúc mở trang; 22023 khi dữ liệu sai dạng; 23514 khi chữ quá
    dài hay trống). `save_mediums` ghi các id đã đổi.
  - `admin_delete_medium(medium_id)`: chỉ chất liệu không tranh hay bản sửa nào dùng (23503: tắt `accepting` thay
    vào đó); P0002 nếu không có (`delete_medium`).
  - `admin_save_settings(settings, base)`: lưu cả 5 giá trị (22023 khi thiếu hay sai kiểu, 23514 khi ngoài khoảng,
    40001 khi có người lưu từ lúc mở trang). `save_settings` ghi tên các giá trị đã đổi; không đổi gì thì không ghi.
- Trang đọc cài đặt qua `getSiteSettings()` (repository, cache như tranh): trang đăng tranh và trang sửa tranh hiện
  lời báo, ẩn form khi `accepting` tắt; `/admin` so chi phí AI với `ai_budget_usd`. Máy chủ đọc lại mới mỗi lần
  (`fetchSiteSettings()`, `src/lib/settings/read.ts`), đọc lỗi thì từ chối: khi tắt, chặn `startSubmission`,
  `startEdit`, `saveEdit` và AI gợi ý (`postingRefusal()`); vẫn cho tranh đang tải lên gửi xong, huỷ bản sửa, xoá tranh,
  xin gỡ tranh. `checkSubmissionLimit` dùng `submissions_per_day`. Admin sửa ở `/admin/settings`
  (`src/lib/admin/settings/`); lưu xong gọi `publicPagesChanged()`.

## Tour (P3.6)

- `tours`: mỗi tour một dòng (trang có một tour, `id = 'main'`): tên, lời giới thiệu (Việt, Anh), `stops` (mảng JSON
  `[{code, note, note_en}]` theo thứ tự). Không tách `tour_stops` như dự kiến ở DB.2: tour luôn đọc, lưu nguyên khối,
  nên lưu thứ tự mới là một lần ghi, không dừng ở danh sách đổi dở. Mã không nối `artworks` (lý do như
  `artwork_views`); điểm dừng có tranh không còn triển lãm thì trang bỏ qua. Ai cũng đọc (nội dung `/tour`), trừ
  `updated_by`. Chưa có dòng thì dùng tour của `src/lib/artworks/sample.json`.
- `admin_save_tour(tour_id, title, intro, title_en, intro_en, stops, base)`: chỉ admin; kiểm tra từng điểm dừng (mã 6
  ký tự, lời dẫn ≤ 500 ký tự, mỗi tranh một lần, 1–60 điểm dừng), ghi cả tour và một dòng `audit_log` (`save_tour`).
  `base` = `updated_at` lúc admin mở trang: có người lưu sau đó thì không ghi gì (lỗi 40001), để hai người không ghi
  đè nhau.

## Thuyết minh (P3.7)

- `narrations`: thuyết minh admin đặt ở `/admin/narration`, mỗi tranh một dòng theo `code`: lời Việt, Anh, đường dẫn
  file âm thanh trong kho `narrations`. Một dòng thay nguyên lời gốc (của tranh đã chép hoặc học sinh viết); ô trống là
  không có; không có dòng thì dùng thuyết minh gốc. Giọng học sinh tự thu (3D.7) vẫn phát khi dòng không có file, trừ
  khi admin bỏ nó (`drops_own_audio`, P1.19). Mã không nối `artworks` (lý do như `tours`). Ai cũng đọc,
  trừ `updated_by`.
- Kho `narrations`: công khai, ≤ 10 MB mỗi file, chỉ file âm thanh. Tên `{code}/{ngẫu nhiên}.{đuôi}`: mỗi lần tải lên
  một tên mới, file đã lưu không bị ghi đè. Chỉ admin thêm, đọc danh sách, xoá; admin tải lên qua link ký sẵn do máy
  chủ tạo bằng phiên của chính admin đó.
- `admin_save_narration(work_code, narration, narration_en, audio_path, base, reset, drop_own_audio)`: chỉ admin. File mới phải đã có
  trong kho (chưa có: lỗi P0002); ghi một dòng `audit_log` (`save_narration`). `base` chống ghi đè như tour; `reset`
  xoá dòng để về thuyết minh gốc. Trả `{saved_at, replaced_audio}`: file lần lưu này bỏ đi, để máy chủ xoá khỏi kho.
- Giọng đọc AI (3D.8) cũng là file trong kho này: máy chủ nhận MP3 từ Gemini, tự tải lên (phiên admin) vào một tên mới
  của tranh; admin nghe thử, bấm lưu thì đường dẫn qua `admin_save_narration` như file tự tải lên. Không cần bảng hay
  cột mới.

## Tour nhóm trong phòng 3D (3D.13)

- Không có bảng: tour nhóm chạy trên kênh Supabase Realtime riêng tư `museum:group:<mã 5 chữ số>`. Kênh riêng tư thì
  Realtime kiểm chính sách trên `realtime.messages` cho từng người: ai cũng được theo (nhận tin, và có mặt trong
  presence để người dẫn thấy bao nhiêu người theo), kể cả khách chưa đăng nhập; chỉ giáo viên (admin đang hoạt động,
  `is_admin()`) được gửi trạng thái tour. Học sinh không dẫn được nhóm, kể cả khi tự gửi tin lên kênh.
- Người theo chọn người dẫn theo ai gửi tin (chỉ giáo viên gửi được), không theo presence, vì presence ai cũng khai
  được. Kênh "N người ở khu này" (3D.12) vẫn là kênh công khai, không bị các chính sách này ảnh hưởng.
- Tin chỉ có mã phòng, mã tranh và ba cờ (đang nghe, tạm dừng, đã nghe hết); máy người theo tự tra trong triển lãm của
  mình (`src/lib/gallery-3d/group.ts`), không hiện chữ nào người khác gửi.
- Trình duyệt dùng phiên đăng nhập trong cookie (`src/lib/supabase/browser.ts`), nên kết nối Realtime của giáo viên
  mang tài khoản của họ.
