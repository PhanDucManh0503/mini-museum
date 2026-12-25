# Lưu trữ và quản lý ảnh

Thiết kế phần ảnh: học sinh tải tranh lên, admin duyệt, người xem xem tranh (2D, phòng 3D, quá trình vẽ), nhập ảnh
có sẵn từ Google Drive. Việc liên quan trong [PLAN.md](PLAN.md): DB.2–DB.4, DB.6, P2.4–P2.7, P3.3–P3.4, 3D.3, QV.3–QV.4.

## Tóm tắt quyết định

- **Ảnh lưu ở Supabase Storage**, cạnh đăng nhập và cơ sở dữ liệu; quyền truy cập ảnh viết bằng RLS như quyền của bảng.
- **Google Drive chỉ là chỗ thầy cô gom và scan tranh gốc.** Script nhập ảnh sang Storage một lần; web không đọc ảnh
  thẳng từ Drive ([lý do](#vì-sao-không-đọc-ảnh-thẳng-từ-google-drive)).
- **Kho (bucket):** `originals` riêng tư (ảnh gốc, ảnh chờ duyệt); `artworks` công khai (chỉ ảnh đã duyệt, cả ảnh quá
  trình vẽ);
  thêm `narrations` công khai cho file thuyết minh admin tải lên (P3.7, xem [DATABASE.md](DATABASE.md)).
- **Học sinh tải ảnh thẳng lên Storage** bằng link tải lên máy chủ cấp, không qua Vercel (Vercel giới hạn dữ liệu gửi
  lên khoảng 4,5 MB mỗi request).
- **Ảnh công khai tạo một lần lúc admin duyệt** (WebP, hai cỡ), không tạo lại mỗi lượt xem.
- **Cơ sở dữ liệu chỉ lưu đường dẫn trong kho** (vd. `artworks/n6c2go/v1/display.webp`), không lưu link đầy đủ; đổi
  dịch vụ (vd. Cloudflare R2) chỉ sửa một hàm tạo link.

## Kiến trúc tổng quan

```mermaid
flowchart TB
  V([Người xem])
  S([Học sinh])
  A([Admin])
  GD[Google Drive<br/>tranh gốc thầy cô gom]

  subgraph vercel[Vercel]
    APP[Next.js<br/>trang, Server Actions]
    IMG[next/image<br/>thu nhỏ ảnh + cache CDN]
  end
  IMP[Script nhập ảnh<br/>chạy một lần]

  subgraph supabase[Supabase]
    AUTH[Đăng nhập Google]
    DB[(Postgres)]
    ORI[originals<br/>riêng tư]
    PUB[artworks<br/>công khai]
  end

  V --> APP
  V -- ảnh 2D --> IMG --> PUB
  V -- phòng 3D, quá trình vẽ --> PUB
  S --> APP
  S -- tải ảnh lên --> ORI
  A --> APP
  APP --> AUTH & DB
  APP -- cấp link tải lên, link xem tạm --> ORI
  APP -- lúc duyệt: tạo WebP --> PUB
  GD --> IMP --> ORI & PUB & DB
```

- Người xem không bao giờ chạm `originals`; học sinh chỉ ghi vào đó bằng link máy chủ cấp, không đọc trực tiếp.
- Mọi thay đổi (duyệt, ẩn, gỡ) qua Next.js trên máy chủ: kiểm tra vai trò admin, ghi `audit_log`.
- Giai đoạn 4 (đang tắt, P4.9): AI kiểm duyệt (Gemini) đọc ảnh chờ duyệt bằng link xem tạm máy chủ cấp, không có quyền vào kho.

## Sắp xếp file trong Storage

```text
originals/                     riêng tư: chỉ chủ tranh (qua máy chủ) và admin
  {owner_id}/{artwork_id}/
    original.jpg               ảnh học sinh tải lên (đã nén trên máy, cạnh dài ≤ 3000 px)
    original-<ngẫu nhiên>.jpg  ảnh học sinh thay khi sửa tranh (P2.6); ảnh cũ bị xoá
    thumb.webp                 ảnh nhỏ (cạnh dài 480 px) cho trang "Tác phẩm của tôi" (P2.5), tạo lúc gửi
    process-1.jpg … -5.jpg     ảnh quá trình vẽ đã nắn trên trình duyệt, cùng khung với ảnh tranh (nếu có, QV.4)
    voice.webm|m4a|ogg         bản học sinh tự thu âm giới thiệu tranh (nếu có, 3D.7), ≤ 90 giây
    process-k-<ngẫu nhiên>.jpg, voice-<ngẫu nhiên>.<đuôi>
                               ảnh quá trình, bản thu mới khi sửa tranh: chờ tới khi lưu xong rồi đổi sang tên trên

artworks/                      công khai: chỉ tranh đã duyệt
  {code}/v{n}/
    display.webp               cạnh dài 2000 px: trang tác phẩm, lưới tranh (qua next/image)
    texture.webp               cạnh dài 1024 px: phòng 3D (texture không đi qua next/image)
    share.jpg                  ảnh xem trước khi dán link (Zalo, Facebook)
    process-1.webp … -N.webp   ảnh quá trình vẽ, cạnh dài 2000 px như display.webp; N = artworks.process_steps
    voice.webm|m4a|ogg         bản thu âm của học sinh, chép nguyên từ originals (máy chủ đã kiểm lúc gửi)
```

- **Ảnh quá trình vẽ và bản thu âm không có kho hay bảng riêng** (QV.4, 3D.7): nằm cạnh ảnh tranh, cùng thư mục phiên bản, nên ẩn tranh
  (xoá `{code}/`), thay ảnh (`v{n+1}`) hay gỡ tranh (xoá thư mục của tranh trong `originals`) đều kéo theo chúng. Cơ sở
  dữ liệu chỉ đếm số bước (`process_steps`); đường dẫn tính từ `display_path` (`src/lib/artworks/process.ts`).
- `{code}`: mã 6 ký tự cố định của tranh (như trong link và mã QR); `{artwork_id}`: id nội bộ.
- **`v{n}` là phiên bản ảnh:** admin thay ảnh thì tăng `n`, ghi file mới, không ghi đè. File công khai không bao giờ đổi
  nội dung nên CDN và trình duyệt giữ lâu được (`Cache-Control: max-age=31536000, immutable`).
- File trong `originals` không bao giờ công khai, kể cả sau khi duyệt: đó là bản để in hoặc tạo lại ảnh công khai.

### Ai được làm gì

| | `originals` | `artworks` |
|---|---|---|
| Người xem | không | đọc |
| Học sinh | tải lên **một lần** vào đúng chỗ máy chủ cấp; không đọc trực tiếp | đọc |
| Admin (qua máy chủ) | đọc bằng link xem tạm (10 phút), xoá | ghi, xoá |
| Máy chủ (khóa service role, chỉ ở server) | đọc, ghi, xoá | ghi, xoá |

RLS trên `storage.objects`: `originals` không có luật cho học sinh hay người xem, chỉ máy chủ (khoá bí mật) đọc, ghi;
học sinh xem ảnh nhỏ tranh mình bằng link xem tạm máy chủ ký (P2.5). `artworks`: đọc công khai; ghi, xoá là phiên của
admin đang hoạt động (`is_admin()`, `storage.objects` trong `schema.sql`) và máy chủ.

## Dữ liệu liên quan tới ảnh

Chỉ các cột về ảnh, bổ sung cho các bảng ở DB.2:

```mermaid
erDiagram
  profiles ||--o{ artworks : "vẽ"
  artworks ||--o{ audit_log : "được ghi"

  profiles {
    uuid id PK "= tài khoản đăng nhập"
    text display_name
    text role "student | admin"
  }
  artworks {
    uuid id PK
    text code UK "6 ký tự, dùng trong link và QR"
    uuid owner_id FK
    text status "pending | changes_requested | approved | rejected | hidden | removed"
    text original_path "originals/..."
    int image_version "n trong v{n}"
    text display_path "artworks/{code}/v{n}/display.webp"
    text texture_path "artworks/{code}/v{n}/texture.webp"
    smallint process_steps "0..5 ảnh quá trình vẽ, cạnh display_path"
    int image_width
    int image_height
    timestamptz submitted_at
    timestamptz approved_at
    uuid approved_by FK
  }
  audit_log {
    uuid actor_id
    text action "approve | reject | hide | remove | replace_image | import"
    uuid artwork_id
    timestamptz at
  }
```

`repository.ts` đổi đường dẫn thành link bằng một hàm duy nhất (vd. `publicImageUrl(path)`): `PublicArtwork` giữ
`imageUrl`, `processFrames` như hiện tại, trang và phòng 3D không phải sửa.

Trạng thái `changes_requested` ("cần sửa", P2.5) chưa có trong `ArtworkStatusSchema`; thêm khi viết DB.2.

## Vòng đời của một bức tranh

```mermaid
stateDiagram-v2
  [*] --> pending: học sinh gửi tranh
  pending --> approved: admin duyệt
  pending --> changes_requested: admin yêu cầu sửa
  changes_requested --> pending: học sinh gửi lại
  pending --> rejected: admin từ chối
  approved --> approved: học sinh sửa, admin duyệt bản sửa (P2.11)
  approved --> hidden: admin ẩn
  hidden --> approved: admin hiện lại
  approved --> removed: admin gỡ
  hidden --> removed
  rejected --> [*]: học sinh tự xoá (P2.7)
  removed --> [*]: xoá mọi file ngay (P1.17)
```

- **Ảnh công khai chỉ tồn tại khi tranh `approved`.** Duyệt: tạo ảnh trong `artworks` (cả ảnh quá trình vẽ). Ẩn hoặc gỡ: xoá chúng
  (link ảnh cũ trả 404), trang tác phẩm và mã QR vẫn hiện thông báo như hiện tại. Hiện lại: tạo lại ảnh từ bản gốc.
- Gỡ (`removed`) gồm cả khi admin xử lý yêu cầu xoá của học sinh (P2.7, P3.4). Máy chủ (khoá bí mật) xoá ngay cả thư
  mục của tranh trong `originals` và `narrations`; `/api/clean-drafts` xoá lần nữa sau 3 giờ
  (`src/lib/artworks/removed-files.ts`, cột `files_due_at`).
- **Khoá tài khoản:** ảnh công khai của tranh đang trưng bày bị xoá, dòng `artworks` giữ nguyên; mở khoá tạo lại ảnh ở
  đúng đường dẫn cũ (`src/lib/admin/accounts/pictures.ts`).
- **Cache:** xoá ảnh công khai thì xoá cả bản thu nhỏ của `next/image` trên Vercel (`src/lib/artworks/image-cache.ts`).
  Trình duyệt của người đã xem vẫn có thể giữ ảnh, máy chủ không xoá được.
- **Học sinh sửa tranh (P2.6):** chỉ tranh `pending`, `changes_requested` (gửi lại thành `pending`). Ảnh mới tải lên tên
  mới `original-<ngẫu nhiên>.<đuôi>`; kiểm tra xong mới thay `original_path` và xoá ảnh cũ. AI (P4.3) và link xem tạm
  của admin gắn với đường dẫn nên nhận ra ảnh mới. Duyệt xong mới tạo `v{n+1}` như mọi lần duyệt. Ảnh quá trình vẽ và
  bản thu âm làm lại khi sửa tải lên tên tạm (`process-k-<ngẫu nhiên>.jpg`, `voice-<ngẫu nhiên>.<đuôi>`); lưu được thì
  máy chủ xoá bản cũ rồi đổi sang tên thật. Đổi ảnh tranh mà không làm lại ảnh quá trình thì ảnh quá trình cũ bị xoá.
  Sửa dở rồi thoát thì file tên tạm nằm lại: `/api/clean-drafts` xoá sau một ngày, trừ ảnh tranh hay bản sửa đang dùng
  (`src/lib/artworks/unfinished-edits.ts`).
- **Sửa tranh đã duyệt (P2.11):** bản sửa chờ trong bảng `artwork_edits`
  ([DATABASE.md](DATABASE.md#sửa-tranh-đang-trưng-bày-p211)), tranh vẫn `approved`, bản đang hiện và QR đã in giữ
  nguyên. Ảnh mới tải lên tên mới `original-<ngẫu nhiên>` cạnh ảnh gốc; ảnh nhỏ `thumb.webp` và ảnh gốc chưa đổi. Admin
  duyệt bản sửa có ảnh mới: tạo `v{n+1}` từ ảnh mới, ghi vào tranh, rồi xoá ảnh công khai `v{n}`; máy chủ (khoá bí mật)
  tạo lại `thumb.webp` và xoá ảnh gốc cũ. Không nhận: xoá ảnh mới, tranh giữ nguyên. Học sinh gửi bản sửa khác: bản mới
  thay bản đang chờ, ảnh mới cũ bị xoá. Học sinh huỷ bản sửa: xoá dòng và ảnh mới của nó.

## Luồng: học sinh đăng tranh

```mermaid
sequenceDiagram
  autonumber
  actor HS as Học sinh
  participant B as Trình duyệt
  participant APP as Next.js (Server Action)
  participant DB as Postgres
  participant ST as Storage (originals)

  HS->>B: chọn ảnh, nhập tên tranh, chủ đề, tick "Em là người vẽ"
  B->>B: kiểm tra JPG/PNG/WebP, xoay đúng chiều,<br/>nén cạnh dài ≤ 3000 px
  opt có ảnh quá trình vẽ (QV.3, tối đa 5)
    B->>B: tự tìm tờ giấy, căn khớp với ảnh tranh, nắn<br/>(src/lib/process); lệch thì học sinh kéo 4 góc
  end
  B->>APP: xin chỗ tải lên (thông tin tranh, số ảnh)
  APP->>APP: kiểm tra đăng nhập, Zod, giới hạn đăng tranh (P2.9)
  APP->>DB: tạo artwork status = pending, mã 6 ký tự
  APP->>ST: tạo link tải lên cho từng file<br/>originals/{owner_id}/{artwork_id}/...
  APP-->>B: các link tải lên (hết hạn sau ít phút)
  B->>ST: tải thẳng từng file lên (không qua Vercel)
  B->>APP: báo đã tải xong
  APP->>ST: kiểm tra file có thật, đúng loại, đúng dung lượng<br/>(ảnh quá trình: JPEG, cùng tỉ lệ với ảnh tranh)
  APP->>DB: ghi original_path, kích thước ảnh, process_steps, submitted_at
  APP-->>B: "Đã gửi, đang chờ duyệt"
```

- Tranh `pending` sau 24 giờ vẫn chưa có file (học sinh bỏ dở) thì lịch dọn dẹp xoá (Vercel Cron hoặc `pg_cron`). Gửi lại từ
  chính form đó thì dùng tiếp bản bỏ dở; tab khác tạo bản riêng, chỉ lấy bản cũ hơn 3 giờ (P1.18).
- Trình duyệt tự nén ảnh để điện thoại 4G tải lên nhanh; máy chủ vẫn kiểm tra lại, không tin trình duyệt.

## Luồng: admin duyệt tranh

```mermaid
sequenceDiagram
  autonumber
  actor AD as Admin
  participant B as Trình duyệt
  participant APP as Next.js (Server Action)
  participant DB as Postgres
  participant ORI as Storage originals
  participant PUB as Storage artworks

  AD->>B: mở hàng chờ duyệt (/admin/review)
  B->>APP: danh sách tranh pending
  APP->>DB: kiểm tra vai trò admin, lấy tranh pending
  APP->>ORI: tạo link xem tạm 10 phút cho từng ảnh
  APP-->>B: thông tin tranh + link xem tạm
  AD->>B: bấm "Duyệt"
  B->>APP: approve(artwork_id)
  APP->>ORI: tải ảnh gốc (và ảnh quá trình vẽ)
  APP->>APP: sharp: display.webp 2000 px, texture.webp 1024 px,<br/>share.jpg, process-k.webp
  APP->>PUB: ghi vào artworks/{code}/v{n}/
  APP->>DB: status = approved, đường dẫn ảnh,<br/>approved_at, approved_by, ghi audit_log
  APP->>APP: publicPagesChanged()
  APP-->>B: tranh hiện ngay ở /gallery, phòng 3D, tour
```

- Server Action làm đổi trang công khai thì gọi `publicPagesChanged()` (`src/lib/artworks/public-pages.ts`), không gọi
  `updateTag` thẳng: hàm này xoá cache thêm một lần sau vài giây.
- Tạo ảnh lỗi giữa chừng thì không đổi trạng thái: tranh vẫn `pending`, admin bấm lại được.
- Từ chối / yêu cầu sửa: chỉ đổi trạng thái, ghi lý do và `audit_log`; không đụng ảnh.

## Luồng: người xem tải ảnh

```mermaid
sequenceDiagram
  autonumber
  actor NX as Người xem
  participant P as Trang (Vercel, đã cache)
  participant IMG as next/image + CDN Vercel
  participant PUB as Storage công khai (CDN Supabase)

  NX->>P: mở /gallery hoặc quét mã QR
  P-->>NX: HTML, link ảnh qua next/image
  NX->>IMG: ảnh cỡ vừa màn hình (vd. 640 px WebP)
  alt lần đầu có người xin cỡ này
    IMG->>PUB: lấy display.webp
    IMG->>IMG: thu nhỏ, lưu cache
  end
  IMG-->>NX: ảnh từ cache CDN
  NX->>PUB: phòng 3D: texture.webp, quá trình vẽ: process-k.webp
  PUB-->>NX: ảnh (cho phép đọc pixel: CORS, cần cho WebGL và canvas)
```

Ảnh 2D qua `next/image` nên Supabase chỉ gửi mỗi ảnh một lần cho mỗi cỡ; phần lớn lượt xem lấy từ cache Vercel. Thêm
tên miền ảnh Supabase vào `images.remotePatterns` trong `next.config.ts`.

## Luồng: nhập tranh có sẵn từ Google Drive

```mermaid
flowchart TD
  T[Thầy cô gom tranh vào một thư mục Drive<br/>một file ảnh = một tranh, kèm bảng tính tên tranh, chủ đề, tên hiển thị] --> C{Đã có đồng ý<br/>của học sinh, phụ huynh? D3}
  C -- chưa --> W[Chưa nhập]
  C -- rồi --> S[Script scripts/import-drive.mts<br/>chạy trên máy, đọc thư mục Drive công khai]
  S --> D[Tải từng ảnh, xoay đúng chiều,<br/>bỏ thông tin EXIF như vị trí GPS]
  D --> O[Ghi bản gốc vào originals]
  D --> G[Tạo display.webp, texture.webp<br/>ghi vào artworks]
  O & G --> R[Tạo dòng artworks status = approved<br/>ghi audit_log: import]
  R --> K[Kiểm tra trên /gallery rồi mới in mã QR]
```

Script chạy lại được: bỏ qua ảnh đã nhập, nhận ra nhờ id file Drive lưu trong `audit_log`.

### Nhập tranh mới từ Drive (DB.6, bước 2): `npm run import:drive`

`scripts/import-drive.mts` (logic trong `src/lib/artworks/drive-import.ts`) đọc thư mục Drive rồi ghi thẳng vào
Supabase, không sửa `sample.json` hay `public/artworks/`:

- **Đọc thư mục Drive công khai** (ai có link xem được) qua trang xem thư mục của Drive, không cần API key; mặc định là
  thư mục ghi trong `sample.json` (`source.folderId`), `-- --folder <id>` để đổi.
- **Phân loại theo đường dẫn thư mục:** `2D/anime|manga|game/…` và `Chân dung/…` thành khu trưng bày; thư mục con là
  chất liệu (bút bi xanh, chì màu…) hoặc tên game. Khu hay chất liệu không còn trong bảng `themes`, `mediums` thì
  bỏ qua file đó và báo lý do. Tranh mới nào cũng tên "Chưa đặt tên": tên file có thể là tên thật của học sinh, mà
  tranh nhập xong là công khai ngay.
- **Mã 6 ký tự tính từ id file Drive** (như 36/37 tranh đầu), tránh mọi mã đã có trong bảng `artworks`.
- **Ảnh như một lần duyệt:** bản gốc xoay theo EXIF, bỏ toàn bộ EXIF (kể cả GPS), lưu ở
  `originals/catalog/<mã>/original.jpg`; từ đó `makePublicImages` (cùng hàm của luồng duyệt) tạo
  `artworks/<mã>/v1/display.webp`, `texture.webp`, `share.jpg`. Tải ảnh lên trước, ghi dòng sau.
- **Dòng** `artworks`: đã duyệt, không chủ, người vẽ "Ẩn danh"; một dòng `audit_log` `import` ghi `drive:<id file>`.
  Không ghi được dòng tranh thì xoá các file vừa tải lên. Ghi được dòng tranh mà thiếu dòng log thì lần chạy sau nhận
  ra tranh nhờ mã, chỉ ghi thêm dòng log, không nhập trùng.
- **Chạy lại** bỏ qua file đã có dòng `import` (cả tranh admin đã gỡ), file của 37 tranh trong `sample.json` (việc của
  `import:supabase`) và file trong `ignored` của `sample.json` (vd. ảnh chụp trùng). File bị xoá khỏi Drive: script
  chỉ cảnh báo. Cuối script kiểm tranh vừa nhập có trong `list_public_artworks()` với ảnh.
- **Sau khi nhập:** đặt tên, người vẽ, ẩn tranh trùng ở `/admin/artworks`. Trang hiện tranh mới khi cache hết hạn
  (trong vòng 1 giờ) hoặc sau lần sửa tiếp theo của admin. Ảnh chụp ngang: `npm run import:drive -- --rotate <mã>=90`
  (hoặc 180, 270, theo chiều kim đồng hồ) xoay bản gốc và tạo ảnh công khai phiên bản mới; không dùng cho tranh học
  sinh hay tranh có ảnh quá trình vẽ. Tranh vừa bị admin ẩn, gỡ hay đổi ảnh trong lúc xoay thì giữ nguyên, báo lỗi.
- `-- --dry-run` liệt kê tranh sẽ nhập, không ghi gì. Tham số lạ, thiếu giá trị, hay quên `--` ở giữa thì dừng, không
  nhập. Cần `NEXT_PUBLIC_SUPABASE_URL` và `SUPABASE_SECRET_KEY`.

Trước DB.6 bước 2 (12/2026), 37 tranh đầu được nhập vào `sample.json` và `public/artworks/` rồi chép lên bằng
`import:supabase` (dưới đây); `sample.json` giữ làm bản mẫu cho máy không có Supabase và e2e.

### Chép sang Supabase (DB.6, bước 1): `npm run import:supabase`

`scripts/import-catalog.mjs` chép tranh của `sample.json` chưa có trong bảng `artworks` sang Supabase, giữ nguyên mã:

- **Ảnh** lấy từ `public/artworks/` (bản `import:drive` đã làm): `artworks/<mã>/v1/display|texture|share.<đuôi>` như một
  lần duyệt; ảnh hiển thị được giữ làm ảnh gốc ở `originals/catalog/<mã>/original.<đuôi>`, để "Hiện lại" sau khi ẩn
  tạo lại được ảnh công khai. Ảnh quá trình vẽ (`processFrames`, trừ ảnh tranh ở cuối) thành
  `originals/catalog/<mã>/process-k.jpg` và `artworks/<mã>/v1/process-k.webp`, ghi `process_steps`. Tải ảnh lên trước,
  ghi dòng sau: lỗi giữa chừng không để lại dòng trỏ tới ảnh thiếu.
- **Dòng** `artworks`: không chủ (`owner_id` trống), `artist_name` và trạng thái như `sample.json`,
  `approved_at` = `createdAt`, thêm `description_en`; một dòng `audit_log` `import` ghi id file Drive.
- **Chạy lại** bỏ qua mã đã có, không ghi đè: sau khi chép, admin sửa, ẩn, hiện lại tranh ở `/admin/artworks`.
  Cuối script kiểm mọi tranh của `sample.json` có trong `list_public_artworks()`, tranh vừa chép có ảnh và đủ số bước
  quá trình vẽ.
- **Tour:** project chưa lưu tour thì script lưu tour của `sample.json`; trang cũng hiện tour đó khi chưa có tour lưu.
- **Trang đọc (DB.5, 15/12/2026):** có Supabase thì chỉ cơ sở dữ liệu; không có (máy chưa có khoá, e2e thường của
  CI) thì chỉ `sample.json`: `src/lib/artworks/sources.ts`. Project mới phải chạy script trước khi deploy, không thì
  triển lãm trống.

## Vì sao không đọc ảnh thẳng từ Google Drive

1. **Phòng 3D và quá trình vẽ hỏng:** WebGL và canvas cần đọc pixel, link ảnh Drive không cho (không có CORS).
2. **Link không ổn định:** link `drive.google.com/uc?...` không phải API chính thức, Google đã từng đổi cách hoạt động;
   ảnh nhiều người xem cùng lúc có thể bị chặn "quá nhiều lượt tải", đúng lúc đông người nhất.
3. **Không có ảnh nhiều cỡ:** Drive chỉ trả ảnh gốc vài MB, điện thoại 4G tải chậm.
4. **Phân quyền không theo web:** quyền Drive theo tài khoản Google và link chia sẻ, không theo vai trò học sinh/admin;
   lỡ chia sẻ "ai có link cũng xem được" là lộ ảnh chờ duyệt.
5. **Học sinh tải lên phiền:** phải qua Drive API và tài khoản dịch vụ, mọi file dồn vào 15 GB của một tài khoản Google.

## Dung lượng và chi phí (ước tính)

Số liệu gói miễn phí hay đổi: kiểm tra lại trang giá Supabase, Vercel, Cloudflare trước khi chốt.

| | Ước tính | Ghi chú |
|---|---|---|
| Dung lượng | 200 tranh × (gốc ~3 MB + WebP ~0,6 MB) + quá trình vẽ ≈ **1 GB** | vừa gói miễn phí Supabase (khoảng 1 GB) |
| Băng thông Storage | 2D qua cache Vercel: nhỏ. Phòng 3D: ~20 tranh × ~250 KB ≈ 5 MB/lượt; 1.000 lượt/tháng ≈ **5 GB** | quanh mức miễn phí (khoảng 5 GB/tháng); trong thời gian triển lãm dùng Supabase Pro (~25 USD/tháng, DB.8 vốn cần) |
| Tối ưu ảnh Vercel | vài trăm ảnh gốc × vài cỡ | trong hạn mức gói Hobby |
| Phương án nếu băng thông tăng mạnh | chuyển `artworks` sang Cloudflare R2 (không tính phí băng thông tải xuống) | chỉ sửa `publicImageUrl()` và script tạo ảnh |

## Việc cần làm

- DB.2: thêm cột ảnh, trạng thái `changes_requested`.
- DB.3: RLS cho `storage.objects` theo bảng [Ai được làm gì](#ai-được-làm-gì).
- DB.4: tạo 3 bucket, hàm `publicImageUrl()`, cấu hình `images.remotePatterns`.
- P2.4, QV.3: luồng đăng tranh (link tải lên, báo đã xong, dọn tranh bỏ dở).
- P3.3, P3.4: luồng duyệt (tạo WebP bằng `sharp`, `publicPagesChanged()`), ẩn/gỡ xoá ảnh công khai.
- 3D.3: phòng 3D đã dùng ảnh 1024 px (`textureUrl`); có Storage thì trỏ sang `texture.webp`.
