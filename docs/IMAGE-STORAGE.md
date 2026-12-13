# Lưu trữ và quản lý ảnh

Tài liệu thiết kế cho phần ảnh: học sinh tải tranh lên, admin duyệt, người xem xem tranh (2D, phòng 3D, quá trình vẽ), và nhập ảnh có sẵn từ Google Drive. Liên quan tới các việc DB.2–DB.4, DB.6, P2.4–P2.7, P3.3–P3.4, 3D.3, QV.3–QV.4 trong [PLAN.md](PLAN.md).

## Tóm tắt quyết định

- **Ảnh lưu ở Supabase Storage**, cùng chỗ với đăng nhập và cơ sở dữ liệu. Quyền truy cập ảnh viết bằng luật trong cơ sở dữ liệu (RLS), giống quyền của bảng.
- **Google Drive chỉ là chỗ thầy cô gom và scan tranh gốc.** Ảnh được nhập sang Storage một lần bằng script; web không đọc ảnh thẳng từ Drive (lý do ở [cuối tài liệu](#vì-sao-không-đọc-ảnh-thẳng-từ-google-drive)).
- **Ba kho (bucket):** `originals` riêng tư (ảnh gốc, ảnh chờ duyệt), `artworks` và `process` công khai (chỉ chứa ảnh đã duyệt). Thêm kho thứ tư `narrations` công khai cho file thuyết minh admin tải lên (P3.7, xem DATABASE.md).
- **Học sinh tải ảnh thẳng lên Storage** bằng link tải lên do máy chủ cấp, không đi qua máy chủ Vercel (Vercel giới hạn dữ liệu gửi lên mỗi request khoảng 4,5 MB).
- **Ảnh công khai được tạo một lần lúc admin duyệt** (WebP, hai cỡ), không tạo lại mỗi lần có người xem.
- **Cơ sở dữ liệu chỉ lưu đường dẫn trong kho** (vd. `artworks/n6c2go/v1/display.webp`), không lưu link đầy đủ. Đổi sang dịch vụ khác (vd. Cloudflare R2) thì chỉ sửa một hàm tạo link.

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
    PUB[artworks, process<br/>công khai]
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

- Người xem không bao giờ chạm vào `originals`; học sinh chỉ ghi vào đó bằng link máy chủ cấp, không đọc trực tiếp.
- Mọi thay đổi (duyệt, ẩn, gỡ) đi qua Next.js trên máy chủ, nơi kiểm tra vai trò admin và ghi `audit_log`.
- Giai đoạn 4: AI kiểm duyệt (Gemini) đọc ảnh chờ duyệt bằng link xem tạm do máy chủ cấp, không có quyền vào kho.

## Sắp xếp file trong Storage

```text
originals/                     riêng tư: chỉ chủ tranh (qua máy chủ) và admin
  {owner_id}/{artwork_id}/
    original.jpg               ảnh học sinh tải lên (đã nén trên máy, cạnh dài ≤ 3000 px)
    original-<ngẫu nhiên>.jpg  ảnh học sinh thay khi sửa tranh (P2.6); ảnh cũ bị xoá
    thumb.webp                 ảnh nhỏ (cạnh dài 480 px) cho trang "Tác phẩm của tôi" (P2.5), tạo lúc gửi
    process-1.jpg … -N.jpg     ảnh quá trình vẽ đã nắn trên trình duyệt (nếu có)

artworks/                      công khai: chỉ tranh đã duyệt
  {code}/v{n}/
    display.webp               cạnh dài 2000 px: trang tác phẩm, lưới tranh (qua next/image)
    texture.webp               cạnh dài 1024 px: phòng 3D (texture không đi qua next/image)

process/                       công khai: quá trình vẽ của tranh đã duyệt
  {code}/v{n}/
    1.webp … N.webp            cùng khung với display.webp
```

- `{code}` là mã 6 ký tự cố định của tranh (giống link và mã QR); `{artwork_id}` là id nội bộ.
- **`v{n}` là số phiên bản ảnh.** Admin thay ảnh thì tăng `n` và ghi file mới, không ghi đè file cũ. Nhờ vậy file công khai không bao giờ đổi nội dung, nên CDN và trình duyệt được phép giữ lâu (`Cache-Control: max-age=31536000, immutable`).
- File trong `originals` không bao giờ công khai, kể cả sau khi duyệt: đó là bản để in hoặc tạo lại ảnh công khai.

### Ai được làm gì

| | `originals` | `artworks`, `process` |
|---|---|---|
| Người xem | không | đọc |
| Học sinh | tải lên **một lần** vào đúng chỗ máy chủ cấp; không đọc trực tiếp | đọc |
| Admin (qua máy chủ) | đọc bằng link xem tạm (10 phút), xoá | ghi, xoá |
| Máy chủ (khóa service role, chỉ ở server) | đọc, ghi, xoá | ghi, xoá |

Luật trên `storage.objects` (RLS): `originals` không có luật nào cho học sinh hay người xem, chỉ máy chủ (khoá bí mật) đọc và ghi; học sinh tải lên bằng link máy chủ cấp, xem ảnh nhỏ của tranh mình bằng link xem tạm máy chủ ký (P2.5). `artworks`, `process` đọc công khai, chỉ service role được ghi.

## Dữ liệu liên quan tới ảnh

Bổ sung cho các bảng đã liệt kê ở DB.2 (chỉ ghi các cột về ảnh):

```mermaid
erDiagram
  profiles ||--o{ artworks : "vẽ"
  artworks ||--o{ artwork_process_frames : "có"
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
    int image_width
    int image_height
    timestamptz submitted_at
    timestamptz approved_at
    uuid approved_by FK
  }
  artwork_process_frames {
    uuid artwork_id FK
    int step "1..N, bước cuối = tranh hoàn chỉnh"
    text original_path "originals/.../process-k.jpg"
    text public_path "process/{code}/v{n}/k.webp, có sau khi duyệt"
  }
  audit_log {
    uuid actor_id
    text action "approve | reject | hide | remove | replace_image | import"
    uuid artwork_id
    timestamptz at
  }
```

`repository.ts` đổi đường dẫn thành link bằng một hàm duy nhất (vd. `publicImageUrl(path)`), nên `PublicArtwork` vẫn có `imageUrl` và `processFrames` như bây giờ; trang và phòng 3D không phải sửa.

Trạng thái `changes_requested` ("cần sửa", P2.5) chưa có trong `ArtworkStatusSchema`; thêm vào khi viết DB.2.

## Vòng đời của một bức tranh

```mermaid
stateDiagram-v2
  [*] --> pending: học sinh gửi tranh
  pending --> approved: admin duyệt
  pending --> changes_requested: admin yêu cầu sửa
  changes_requested --> pending: học sinh gửi lại
  pending --> rejected: admin từ chối
  approved --> pending: học sinh sửa
  approved --> hidden: admin ẩn
  hidden --> approved: admin hiện lại
  approved --> removed: admin gỡ
  hidden --> removed
  rejected --> [*]: xoá ảnh gốc sau 30 ngày
  removed --> [*]: xoá ảnh gốc sau 30 ngày
```

- **Ảnh công khai chỉ tồn tại khi tranh đang `approved`.** Duyệt thì tạo ảnh trong `artworks`, `process`; ẩn hoặc gỡ thì xoá chúng (link ảnh cũ trả 404), còn trang tác phẩm và mã QR vẫn hiện thông báo như bây giờ. Hiện lại thì tạo lại ảnh từ bản gốc.
- Gỡ (`removed`) gồm cả khi admin xử lý yêu cầu xoá của học sinh (P2.7, P3.4).
- **Học sinh sửa tranh (P2.6):** chỉ sửa được tranh `pending` và `changes_requested` (gửi lại thì thành `pending`). Ảnh mới tải lên tên mới `original-<ngẫu nhiên>.<đuôi>`, kiểm tra xong mới thay `original_path` và xoá ảnh cũ; AI (P4.3) và link xem tạm của admin gắn với đường dẫn nên biết đó là ảnh mới. Duyệt xong mới tạo `v{n+1}` như mọi lần duyệt.
- **Sửa tranh đã duyệt (P2.11, chưa làm):** bản đang hiện giữ nguyên (QR đã in vẫn mở được) tới khi admin duyệt phần sửa; cần chỗ lưu phần sửa đang chờ và sửa hàng chờ duyệt. Trong lúc chưa có, giáo viên sửa giúp ở `/admin/artworks`.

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
  opt có ảnh quá trình vẽ (QV.3)
    B->>B: bấm 4 góc, tự căn khớp, nắn ảnh (src/lib/process)
  end
  B->>APP: xin chỗ tải lên (thông tin tranh, số ảnh)
  APP->>APP: kiểm tra đăng nhập, Zod, giới hạn đăng tranh (P2.9)
  APP->>DB: tạo artwork status = pending, mã 6 ký tự
  APP->>ST: tạo link tải lên cho từng file<br/>originals/{owner_id}/{artwork_id}/...
  APP-->>B: các link tải lên (hết hạn sau ít phút)
  B->>ST: tải thẳng từng file lên (không qua Vercel)
  B->>APP: báo đã tải xong
  APP->>ST: kiểm tra file có thật, đúng loại, đúng dung lượng
  APP->>DB: ghi original_path, kích thước ảnh, submitted_at
  APP-->>B: "Đã gửi, đang chờ duyệt"
```

- Tranh `pending` mà sau 24 giờ vẫn chưa có file (học sinh tắt máy giữa chừng) thì một lịch dọn dẹp xoá đi (Vercel Cron hoặc `pg_cron`).
- Trình duyệt tự nén ảnh nên điện thoại 4G tải lên nhanh; máy chủ vẫn kiểm tra lại, không tin trình duyệt.

## Luồng: admin duyệt tranh

```mermaid
sequenceDiagram
  autonumber
  actor AD as Admin
  participant B as Trình duyệt
  participant APP as Next.js (Server Action)
  participant DB as Postgres
  participant ORI as Storage originals
  participant PUB as Storage artworks, process

  AD->>B: mở hàng chờ duyệt (/admin)
  B->>APP: danh sách tranh pending
  APP->>DB: kiểm tra vai trò admin, lấy tranh pending
  APP->>ORI: tạo link xem tạm 10 phút cho từng ảnh
  APP-->>B: thông tin tranh + link xem tạm
  AD->>B: bấm "Duyệt"
  B->>APP: approve(artwork_id)
  APP->>ORI: tải ảnh gốc (và ảnh quá trình vẽ)
  APP->>APP: sharp: display.webp 2000 px, texture.webp 1024 px,<br/>process/k.webp
  APP->>PUB: ghi vào artworks/{code}/v{n}/, process/{code}/v{n}/
  APP->>DB: status = approved, đường dẫn ảnh,<br/>approved_at, approved_by, ghi audit_log
  APP->>APP: updateTag("artworks")
  APP-->>B: tranh hiện ngay ở /gallery, phòng 3D, tour
```

- `updateTag` chỉ dùng được trong Server Action (Next.js 16); nếu làm bằng Route Handler thì dùng `revalidateTag("artworks", { expire: 0 })`.
- Nếu bước tạo ảnh lỗi giữa chừng thì không đổi trạng thái: tranh vẫn `pending`, admin bấm lại được.
- Từ chối / yêu cầu sửa: chỉ đổi trạng thái, ghi lý do và `audit_log`; không đụng tới ảnh.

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
  NX->>PUB: phòng 3D: texture.webp, quá trình vẽ: process/*.webp
  PUB-->>NX: ảnh (cho phép đọc pixel: CORS, cần cho WebGL và canvas)
```

Ảnh 2D đi qua `next/image`, nên Supabase chỉ phải gửi mỗi ảnh một lần cho mỗi cỡ; phần lớn lượt xem lấy từ cache của Vercel. Thêm tên miền ảnh của Supabase vào `images.remotePatterns` trong `next.config.ts`.

## Luồng: nhập tranh có sẵn từ Google Drive

```mermaid
flowchart TD
  T[Thầy cô gom tranh vào một thư mục Drive<br/>một file ảnh = một tranh, kèm bảng tính tên tranh, chủ đề, tên hiển thị] --> C{Đã có đồng ý<br/>của học sinh, phụ huynh? D3}
  C -- chưa --> W[Chưa nhập]
  C -- rồi --> S[Script scripts/import-drive.mjs<br/>chạy trên máy, tài khoản dịch vụ chỉ đọc thư mục đó]
  S --> D[Tải từng ảnh, xoay đúng chiều,<br/>bỏ thông tin EXIF như vị trí GPS]
  D --> O[Ghi bản gốc vào originals]
  D --> G[Tạo display.webp, texture.webp<br/>ghi vào artworks]
  O & G --> R[Tạo dòng artworks status = approved<br/>ghi audit_log: import]
  R --> K[Kiểm tra trên /gallery rồi mới in mã QR]
```

Script chạy lại được nhiều lần (bỏ qua ảnh đã nhập, nhận ra nhờ id file Drive lưu trong `audit_log` hoặc một cột riêng).

### Đang dùng (trước khi có Supabase): `npm run import:drive`

Bản đơn giản của luồng trên, đã chạy cho 37 tranh đầu tiên:

- **Đọc thư mục Drive công khai** (ai có link xem được) qua trang xem thư mục của Drive, không cần API key. Id thư mục lưu trong `src/lib/artworks/catalog.json`. Thư mục rất lớn hoặc thư mục riêng tư thì dùng tài khoản dịch vụ như sơ đồ trên.
- **Phân loại theo đường dẫn thư mục:** `2D/anime|manga|game/…` và `Chân dung/…` thành khu trưng bày; thư mục con là chất liệu (bút bi xanh, chì màu…) hoặc tên game. Tên tranh tạm lấy từ tên file; file kiểu Zalo (`1796890791427_….jpg`) thành "Chưa đặt tên".
- **Mã 6 ký tự tính từ id file Drive**, nên chạy lại hay chạy trên máy khác vẫn ra cùng mã, QR đã in không đổi.
- **Ảnh:** bản gốc tải về `.cache/drive/` (không đưa lên git); từ đó tạo `public/artworks/<mã>.webp` (2000 px) và `public/artworks/tex/<mã>.webp` (1024 px, cho phòng 3D), xoay theo EXIF rồi bỏ toàn bộ EXIF (kể cả GPS).
- **Sửa tay trong `catalog.json`:** `title`, `artistName`, `description`, `status`, `drive.rotate` (90/180/270 cho ảnh chụp ngang). Chạy lại script không ghi đè các trường này, chỉ thêm file mới. Đổi `rotate` thì chạy `npm run import:drive -- --force` để tạo lại ảnh.
- **File bỏ qua** (vd. ảnh chụp trùng) ghi vào `ignored` để lần sau không bị thêm lại. File bị xoá khỏi Drive thì script chỉ cảnh báo, không tự gỡ tranh.
- Ảnh hiển thị đang nằm trong repo (khoảng 17 MB cho 37 tranh). Khi có Supabase (DB.6), script ghi vào Storage thay cho `public/artworks/`.

## Vì sao không đọc ảnh thẳng từ Google Drive

1. **Phòng 3D và quá trình vẽ hỏng:** WebGL và canvas cần đọc pixel của ảnh, link ảnh Drive không cho phép (không có CORS).
2. **Link không ổn định:** kiểu link `drive.google.com/uc?...` không phải API chính thức, Google đã từng đổi cách hoạt động; ảnh nhiều người xem cùng lúc có thể bị chặn "quá nhiều lượt tải", đúng lúc đông người nhất.
3. **Không có ảnh nhiều cỡ:** Drive chỉ trả ảnh gốc vài MB, điện thoại 4G tải chậm.
4. **Phân quyền không theo web:** quyền Drive tính theo tài khoản Google và link chia sẻ, không theo vai trò học sinh/admin; lỡ chia sẻ "ai có link cũng xem được" là lộ ảnh chờ duyệt của học sinh.
5. **Học sinh tải lên phiền:** phải qua Drive API và tài khoản dịch vụ, mọi file dồn vào 15 GB của một tài khoản Google.

## Dung lượng và chi phí (ước tính)

Số liệu các gói miễn phí hay thay đổi: kiểm tra lại trang giá của Supabase, Vercel, Cloudflare trước khi chốt.

| | Ước tính | Ghi chú |
|---|---|---|
| Dung lượng | 200 tranh × (gốc ~3 MB + WebP ~0,6 MB) + quá trình vẽ ≈ **1 GB** | vừa gói miễn phí Supabase (khoảng 1 GB) |
| Băng thông Storage | 2D qua cache Vercel: nhỏ. Phòng 3D: ~20 tranh × ~250 KB ≈ 5 MB/lượt; 1.000 lượt/tháng ≈ **5 GB** | quanh mức miễn phí (khoảng 5 GB/tháng); trong thời gian triển lãm dùng Supabase Pro (~25 USD/tháng, DB.8 vốn cần) |
| Tối ưu ảnh Vercel | vài trăm ảnh gốc × vài cỡ | trong hạn mức gói Hobby |
| Phương án nếu băng thông tăng mạnh | chuyển `artworks`, `process` sang Cloudflare R2 (không tính phí băng thông tải xuống) | chỉ sửa `publicImageUrl()` và script tạo ảnh |

## Việc cần làm

- DB.2: thêm các cột ảnh, bảng `artwork_process_frames`, trạng thái `changes_requested`.
- DB.3: luật RLS cho `storage.objects` như bảng "Ai được làm gì".
- DB.4: tạo 3 bucket, hàm `publicImageUrl()`, cấu hình `images.remotePatterns`.
- DB.6: đổi `scripts/import-drive.mjs` (đang ghi `catalog.json`) sang ghi cơ sở dữ liệu và Storage theo luồng nhập từ Drive.
- P2.4, QV.3: luồng đăng tranh (link tải lên, báo đã xong, dọn tranh bỏ dở).
- P3.3, P3.4: luồng duyệt (tạo WebP bằng `sharp`, `updateTag`), ẩn/gỡ xoá ảnh công khai.
- 3D.3: phòng 3D đã dùng ảnh 1024 px (`textureUrl`); khi có Storage thì trỏ sang `texture.webp`.
