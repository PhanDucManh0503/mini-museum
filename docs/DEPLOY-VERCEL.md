# Hướng dẫn deploy lên Vercel (cho chủ project Vercel)

Trang thật: https://trien-lam-tranh-thcs.vercel.app. Project Vercel `trien-lam-tranh-thcs` thuộc tài khoản Hobby
(miễn phí) của Mạnh.

## Commit mới tự lên trang thật

Mỗi commit lên `main` được Vercel tự build và đưa lên trang thật (khoảng 1–2 phút; GitHub hiện "Vercel — Deployment
has completed" ở commit đó); mỗi PR có một bản preview riêng. Repo công khai nên commit của ai cũng tự deploy
(19/12/2026: merge #23 của `nhantrnh` tự lên trang thật).

Khi repo còn private, gói Hobby chỉ tự deploy commit do chủ tài khoản Vercel viết; commit của người khác báo ✗ "Vercel —
Deployment was blocked: Git author … must have access to the project on Vercel to create deployments". Repo chuyển về
private thì gặp lại lỗi này: deploy tay như dưới, hoặc chuyển project sang team **Pro** (khoảng $20 mỗi thành viên mỗi
tháng) rồi mời người cùng làm vào team
([Vercel: Deploying private Git repositories](https://vercel.com/docs/git#deploying-private-git-repositories)).

## Deploy tay (khi cần)

Dùng khi vừa đổi biến môi trường mà chưa có commit mới, hoặc khi deploy tự động bị chặn.

**Cách 1, trên dashboard:** vào https://vercel.com bằng tài khoản giữ project → project **trien-lam-tranh-thcs** →
**Deployments** → **Create Deployment** (góc trên bên phải) → điền nhánh `main` hoặc mã commit, chọn **Production** nếu
có ô chọn → **Create Deployment**, chờ **Ready**
([Vercel: Creating a deployment from a Git reference](https://vercel.com/docs/git#creating-a-deployment-from-a-git-reference)).

**Cách 2, bằng Vercel CLI** (khi cách 1 bị chặn; cần Node.js):

```bash
npm i -g vercel                  # cài CLI (một lần)
vercel login                     # đăng nhập đúng tài khoản giữ project
git clone https://github.com/PhanDucManh0503/mini-museum.git
cd mini-museum
git checkout main && git pull    # lấy code mới nhất
vercel link                      # chọn project trien-lam-tranh-thcs (một lần)
vercel --prod                    # build trên Vercel và đưa lên trang thật
```

Lần sau: `git pull` rồi `vercel --prod` ([Vercel CLI: deploy](https://vercel.com/docs/cli/deploy)).

## Máy chủ chạy ở Singapore

Cơ sở dữ liệu Supabase của project ở Singapore (`ap-southeast-1`). `vercel.json` đặt `"regions": ["sin1"]` để máy chủ
web chạy cùng nơi; để mặc định (`iad1`, Washington) thì mỗi lần đọc dữ liệu mất thêm hơn 200 ms và khu quản trị rất
chậm. Đổi project Supabase sang vùng khác thì đổi `regions` theo.

## Biến môi trường (một lần, rồi deploy lại)

Project → **Settings** → **Environment Variables**, thêm cho **Production** (và Preview nếu muốn):

| Tên | Giá trị | Để làm gì |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Địa chỉ project Supabase, `https://<mã>.supabase.co` (không có `/rest/v1/`) | **Bắt buộc với bản thật.** Có hai biến này thì web đọc tranh, tour, tài khoản từ cơ sở dữ liệu; thiếu thì chỉ hiện triển lãm mẫu, không đăng nhập được |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Khóa `sb_publishable_…` ở Supabase → Project Settings → API Keys | Như trên |
| `SUPABASE_SECRET_KEY` | Khóa `sb_secret_…`, cùng chỗ trên. **Không** có tiền tố `NEXT_PUBLIC_` | Học sinh đăng tranh (P2.4): máy chủ ghi bảng `artworks`, cấp link tải ảnh lên. Xoá tài khoản (P3.5), dọn tranh bỏ dở hằng ngày (`/api/clean-drafts`, DB.9), đếm lượt xem tranh (`/api/views`, P3.9) |
| `CRON_SECRET` | Chuỗi ngẫu nhiên dài: `openssl rand -hex 32` | Vercel gửi kèm khi chạy lịch hằng ngày (`vercel.json`); thiếu thì lịch bị từ chối. `/api/keep-alive` giữ project Supabase không tự tạm dừng sau 7 ngày không dùng (DB.8); `/api/clean-drafts` xoá tranh bỏ dở (DB.9) |
| `AI_ENABLED` | **Không đặt** | Công tắc AI, đang tắt (P4.9, D6): khác `1` thì không gọi AI, kể cả khi có khoá |
| `GEMINI_API_KEY`, `ANTHROPIC_API_KEY` | **Không đặt**; đang có thì xoá rồi deploy lại (M17) | Chỉ dùng nếu sau này bật lại AI: AI gợi ý và gắn cờ khi duyệt, tóm tắt thống kê, trợ lý admin. Giọng đọc `/admin/narration` chỉ chạy với Gemini |
| `NEXT_PUBLIC_SITE_URL` | Tên miền chính thức, vd. `https://ten-mien-cua-trien-lam.vn`. Chỉ đặt khi đã chốt tên miền | Địa chỉ in trong mã QR. Chưa đặt thì ảnh xem trước khi chia sẻ link và sitemap dùng tên miền production của Vercel (`trien-lam-tranh-thcs.vercel.app`) |

- Nhân gửi URL và khóa qua tin nhắn riêng. **Không** dán khóa vào repo, issue hay nhóm chat chung.
- `SUPABASE_SECRET_KEY` đọc, ghi được mọi thứ trong cơ sở dữ liệu: chỉ đặt ở Vercel, không gửi cho ai không cần deploy.
- Biến `NEXT_PUBLIC_…` gắn vào code lúc build: thêm hoặc sửa xong phải có **deployment mới** (commit tiếp theo lên
  `main`, hoặc [deploy tay](#deploy-tay-khi-cần)); bấm "Redeploy" bản cũ chỉ build lại code cũ.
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
