# Hướng dẫn deploy lên Vercel (cho chủ project Vercel)

Trang thật: https://trien-lam-tranh-thcs.vercel.app. Project Vercel `trien-lam-tranh-thcs` thuộc tài khoản Hobby
(miễn phí) của Mạnh.

## Vì sao commit mới không tự lên trang thật

Repo private trên gói Hobby chỉ tự deploy commit do **chủ tài khoản Vercel** viết. Commit của người khác (vd.
`nhantrnh`) bị chặn, GitHub hiện ✗ đỏ "Vercel — Deployment was blocked: Git author nhantrnh must have access to the
project on Vercel to create deployments". Code không lỗi: ✓ xanh của CI (lint, typecheck, build) mới là kết quả kiểm
tra code.

Nguồn: [Vercel: Deploying private Git repositories](https://vercel.com/docs/git#deploying-private-git-repositories),
[Troubleshoot project collaboration](https://vercel.com/docs/deployments/troubleshoot-project-collaboration).

## Cách 1: tạo deployment từ nhánh `main` trên dashboard (thử trước)

1. Vào https://vercel.com, đăng nhập tài khoản giữ project.
2. Chọn project **trien-lam-tranh-thcs**.
3. **Deployments** (thanh bên) → nút **Create Deployment** (góc trên bên phải).
4. Điền tên nhánh `main`, hoặc mã commit (SHA) để deploy đúng một commit.
5. Có ô chọn môi trường thì chọn **Production**.
6. Bấm **Create Deployment**, chờ **Ready** (khoảng 1–2 phút).

Vercel không nói rõ cách này có bị chặn không (commit mới nhất vẫn do người khác viết). Báo "Deployment was blocked"
thì dùng cách 2.
([Vercel: Creating a deployment from a Git reference](https://vercel.com/docs/git#creating-a-deployment-from-a-git-reference))

## Cách 2: deploy từ máy bằng Vercel CLI

Chỉ khi cách 1 bị chặn. Cần Node.js.

```bash
npm i -g vercel                  # cài CLI (một lần)
vercel login                     # đăng nhập đúng tài khoản giữ project
git clone https://github.com/PhanDucManh0503/mini-museum.git
cd mini-museum
git checkout main && git pull    # lấy code mới nhất
vercel link                      # chọn project trien-lam-tranh-thcs (một lần)
vercel --prod                    # build trên Vercel và đưa lên trang thật
```

Lần sau: `git pull` rồi `vercel --prod`. Vercel không cam kết cách này luôn qua; bị chặn thì xem "Lâu dài".
([Vercel CLI: deploy](https://vercel.com/docs/cli/deploy))

## Máy chủ chạy ở Singapore

Cơ sở dữ liệu Supabase của project ở Singapore (`ap-southeast-1`). `vercel.json` đặt `"regions": ["sin1"]` để máy chủ
web chạy cùng nơi; để mặc định (`iad1`, Washington) thì mỗi lần đọc dữ liệu mất thêm hơn 200 ms và khu quản trị rất
chậm. Đổi project Supabase sang vùng khác thì đổi `regions` theo.

## Biến môi trường (một lần, rồi deploy lại)

Project → **Settings** → **Environment Variables**, thêm cho **Production** (và Preview nếu muốn):

| Tên | Giá trị | Để làm gì |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Địa chỉ project Supabase, `https://<mã>.supabase.co` (không có `/rest/v1/`) | Bật "Tham quan cùng mọi người" trong phòng 3D |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Khóa `sb_publishable_…` ở Supabase → Project Settings → API Keys | Như trên |
| `SUPABASE_SECRET_KEY` | Khóa `sb_secret_…`, cùng chỗ trên. **Không** có tiền tố `NEXT_PUBLIC_` | Học sinh đăng tranh (P2.4): máy chủ ghi bảng `artworks`, cấp link tải ảnh lên. Xoá tài khoản (P3.5), dọn tranh bỏ dở hằng ngày (`/api/clean-drafts`, DB.9), đếm lượt xem tranh (`/api/views`, P3.9) |
| `CRON_SECRET` | Chuỗi ngẫu nhiên dài: `openssl rand -hex 32` | Vercel gửi kèm khi chạy lịch hằng ngày (`vercel.json`); thiếu thì lịch bị từ chối. `/api/keep-alive` giữ project Supabase không tự tạm dừng sau 7 ngày không dùng (DB.8); `/api/clean-drafts` xoá tranh bỏ dở (DB.9) |
| `NEXT_PUBLIC_SITE_URL` | Tên miền chính thức, vd. `https://ten-mien-cua-trien-lam.vn`. Chỉ đặt khi đã chốt tên miền | Địa chỉ in trong mã QR. Chưa đặt thì ảnh xem trước khi chia sẻ link và sitemap dùng tên miền production của Vercel (`trien-lam-tranh-thcs.vercel.app`) |

- Nhân gửi URL và khóa qua tin nhắn riêng. **Không** dán khóa vào repo, issue hay nhóm chat chung.
- `SUPABASE_SECRET_KEY` đọc, ghi được mọi thứ trong cơ sở dữ liệu: chỉ đặt ở Vercel, không gửi cho ai không cần deploy.
- Biến `NEXT_PUBLIC_…` gắn vào code lúc build: thêm hoặc sửa xong phải tạo **deployment mới** (cách 1 hoặc 2); bấm
  "Redeploy" bản cũ chỉ build lại code cũ.
  ([Vercel: Environment variables](https://vercel.com/docs/environment-variables))

## Schema cơ sở dữ liệu tự cập nhật (một lần)

Không cần dán `supabase/schema.sql` vào SQL Editor nữa: workflow "Database schema" của GitHub chạy nó lên project thật
sau mỗi lần CI trên `main` xanh ([DATABASE.md](DATABASE.md#cập-nhật-schema-tự-động-db10)). Chỉ cần làm một lần:

1. Supabase → nút **Connect** (đầu trang project) → **Session pooler** → chép chuỗi kết nối
   `postgresql://postgres.<mã>:[YOUR-PASSWORD]@aws-…pooler.supabase.com:5432/postgres`, thay `[YOUR-PASSWORD]` bằng
   mật khẩu database (quên thì đặt lại ở Project Settings → Database). Đừng dùng "Direct connection": chỉ có IPv6, máy
   của GitHub không vào được.
2. GitHub, repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**: tên
   `SUPABASE_DB_URL`, giá trị là chuỗi trên.
3. **Actions** → **Database schema** → **Run workflow** (nhánh `main`): lần đầu chạy ngay, không chờ commit sau. Xanh và
   ghi "Applied schema.sql" là xong.

Chuỗi này có mật khẩu toàn quyền của database: chỉ để trong secret của GitHub, không dán vào đâu khác.

## Kiểm tra sau khi deploy

Mở trên điện thoại, nên bằng 4G:

- [ ] https://trien-lam-tranh-thcs.vercel.app/labels chuyển sang `/admin/labels`: chưa đăng nhập → trang đăng nhập;
      tài khoản admin → trang **In nhãn tranh**; tài khoản khác → 404.
- [ ] Trang tranh, vd. `/artworks/n6c2go`: tên tranh ở đầu, có mục **Nhìn kỹ hơn** và nút **Tranh tiếp**; không còn
      khung mã QR.
- [ ] Dán link tranh, vd. `https://trien-lam-tranh-thcs.vercel.app/artworks/n6c2go`, vào Zalo hoặc Messenger: thấy
      ảnh và tên tranh. Zalo còn nhớ bản cũ không ảnh thì thử link tranh khác.
- [ ] Biểu tượng tab: tòa bảo tàng màu đỏ nâu, không còn tam giác của Vercel/Next.js.
- [ ] `/gallery/3d`: góc trên trái có nút **"Chưa có ai khác đang xem khu này"** (chỉ khi đã thêm 2 biến Supabase).
      Mở thêm một tab thì nút thành "2 người đang xem khu này".
- [ ] Project → **Settings** → **Cron Jobs** có `/api/keep-alive` và `/api/clean-drafts` (chỉ chạy trên Production).
      Bấm **Run** mỗi cái một lần: log trả `{"ok":true}` (`/api/clean-drafts` kèm số tranh đã xoá). Gói Hobby chạy
      mỗi ngày một lần, lúc nào đó trong khung giờ 3:00 UTC.
- [ ] GitHub: commit mới nhất của `main` có ✓ **CI**.

## Lâu dài

Cách 1 và 2 đều làm tay sau mỗi lần có code mới. Vercel nói rõ Hobby không hỗ trợ làm chung trên repo private; cách
chính thức là chuyển project sang team **Pro** (khoảng $20 mỗi thành viên mỗi tháng) rồi mời người cùng làm vào team.
Hoặc chuyển project Vercel sang tài khoản người push code nhiều nhất. Hai bạn bàn rồi chọn.
