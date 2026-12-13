# Hướng dẫn deploy lên Vercel (cho chủ project Vercel)

Trang thật: https://trien-lam-tranh-thcs.vercel.app. Project Vercel `trien-lam-tranh-thcs` nằm trong tài khoản
Hobby (miễn phí) của Mạnh.

## Vì sao commit mới không tự lên trang thật

Với repo private, gói Hobby chỉ tự deploy commit do **chính chủ tài khoản Vercel** viết. Commit của người khác
(vd. `nhantrnh`) bị chặn, trên GitHub hiện dấu ✗ đỏ "Vercel — Deployment was blocked: Git author nhantrnh must have
access to the project on Vercel to create deployments". Code vẫn ổn: dấu ✓ xanh của CI (lint, typecheck, build)
mới là kết quả kiểm tra code.

Nguồn: [Vercel: Deploying private Git repositories](https://vercel.com/docs/git#deploying-private-git-repositories),
[Troubleshoot project collaboration](https://vercel.com/docs/deployments/troubleshoot-project-collaboration).

## Cách 1: tạo deployment từ nhánh `main` trên dashboard (thử cách này trước)

1. Vào https://vercel.com, đăng nhập tài khoản đang giữ project.
2. Chọn project **trien-lam-tranh-thcs**.
3. Mở **Deployments** ở thanh bên, bấm nút **Create Deployment** (góc trên bên phải).
4. Ở ô nhập, điền tên nhánh: `main`. Muốn deploy đúng một commit thì dán mã commit (SHA) thay vì tên nhánh.
5. Nếu hộp thoại có chọn môi trường, chọn **Production**.
6. Bấm **Create Deployment**, chờ trạng thái thành **Ready** (khoảng 1–2 phút).

Tài liệu Vercel không nói rõ cách này có bị chặn như commit tự động hay không, vì commit mới nhất vẫn do người khác
viết. Nếu nó cũng báo "Deployment was blocked", chuyển sang cách 2.
([Vercel: Creating a deployment from a Git reference](https://vercel.com/docs/git#creating-a-deployment-from-a-git-reference))

## Cách 2: deploy từ máy bằng Vercel CLI

Chỉ làm khi cách 1 bị chặn. Cần Node.js trên máy.

```bash
npm i -g vercel                  # cài CLI (một lần)
vercel login                     # đăng nhập đúng tài khoản giữ project
git clone https://github.com/PhanDucManh0503/mini-museum.git
cd mini-museum
git checkout main && git pull    # lấy code mới nhất
vercel link                      # chọn project trien-lam-tranh-thcs (một lần)
vercel --prod                    # build trên Vercel và đưa lên trang thật
```

Các lần sau chỉ cần `git pull` rồi `vercel --prod`. Vercel không cam kết cách này luôn qua được, nếu cũng bị chặn
thì xem phần "Lâu dài" bên dưới. ([Vercel CLI: deploy](https://vercel.com/docs/cli/deploy))

## Biến môi trường (làm một lần, rồi deploy lại)

Vào project → **Settings** → **Environment Variables**, thêm cho môi trường **Production** (và Preview nếu muốn):

| Tên | Giá trị | Để làm gì |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Địa chỉ project Supabase, dạng `https://<mã>.supabase.co` (không có `/rest/v1/`) | Bật "Tham quan cùng mọi người" trong phòng 3D |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Khóa `sb_publishable_…` trong Supabase → Project Settings → API Keys | Như trên |
| `SUPABASE_SECRET_KEY` | Khóa `sb_secret_…` trong Supabase → Project Settings → API Keys. **Không** có tiền tố `NEXT_PUBLIC_` | Học sinh đăng tranh (P2.4): máy chủ ghi bảng `artworks` và cấp link tải ảnh lên. Xoá tài khoản (P3.5), dọn tranh bỏ dở hằng ngày (`/api/clean-drafts`, DB.9) và đếm lượt xem tranh (`/api/views`, P3.9) |
| `CRON_SECRET` | Một chuỗi ngẫu nhiên dài, tạo bằng `openssl rand -hex 32` | Lịch gọi hằng ngày `/api/keep-alive` (trong `vercel.json`) giữ project Supabase không tự tạm dừng sau 7 ngày không dùng (DB.8); `/api/clean-drafts` xoá tranh bỏ dở (DB.9). Vercel tự gửi chuỗi này khi gọi; thiếu nó thì lịch gọi bị từ chối |
| `NEXT_PUBLIC_SITE_URL` | Tên miền chính thức, vd. `https://ten-mien-cua-trien-lam.vn` | Địa chỉ in trong mã QR. Chỉ đặt khi đã chốt tên miền. Chưa đặt thì ảnh xem trước khi chia sẻ link và sitemap tự dùng tên miền production của Vercel (`trien-lam-tranh-thcs.vercel.app`) |

- Nhân gửi URL và khóa qua tin nhắn riêng. **Không** dán khóa vào repo, issue hay nhóm chat chung.
- `SUPABASE_SECRET_KEY` đọc và ghi được mọi thứ trong cơ sở dữ liệu: chỉ đặt ở Vercel, không gửi cho ai không cần deploy.
- Các biến `NEXT_PUBLIC_…` được gắn vào code lúc build, nên sau khi thêm hoặc sửa phải tạo **deployment mới** (cách
  1 hoặc 2 ở trên). Bấm "Redeploy" một bản cũ chỉ build lại code cũ.
  ([Vercel: Environment variables](https://vercel.com/docs/environment-variables))

## Kiểm tra sau khi deploy

Mở trên điện thoại, nên thử bằng 4G:

- [ ] https://trien-lam-tranh-thcs.vercel.app/labels chuyển sang `/admin/labels`: chưa đăng nhập thì ra trang đăng
      nhập; đăng nhập bằng tài khoản admin thì thấy trang **In nhãn tranh**, tài khoản khác thì trang 404.
- [ ] Mở một tranh, vd. `/artworks/n6c2go`: thấy tên tranh ở đầu, có mục **Nhìn kỹ hơn** và nút **Tranh tiếp**;
      không còn khung mã QR.
- [ ] Dán link một tranh, vd. `https://trien-lam-tranh-thcs.vercel.app/artworks/n6c2go`, vào Zalo hoặc Messenger:
      thấy ảnh tranh và tên tranh. Nếu Zalo còn nhớ bản cũ không có ảnh, thử link của một tranh khác.
- [ ] Tab trình duyệt có biểu tượng tòa bảo tàng màu đỏ nâu, không còn biểu tượng tam giác của Vercel/Next.js.
- [ ] `/gallery/3d`: góc trên bên trái có nút **"Chưa có ai khác đang xem khu này"** (chỉ có khi đã thêm 2 biến
      Supabase). Mở thêm một tab nữa thì nút đổi thành "2 người đang xem khu này".
- [ ] Project → **Settings** → **Cron Jobs** có `/api/keep-alive` và `/api/clean-drafts` (chỉ chạy trên bản
      Production). Bấm **Run** từng cái một lần: log trả `{"ok":true}` (`/api/clean-drafts` kèm số tranh đã xoá). Gói Hobby chạy mỗi ngày một lần, vào một lúc nào đó trong khung giờ 3:00 UTC.
- [ ] Trên GitHub, commit mới nhất của `main` có dấu ✓ của **CI**.

## Lâu dài

Cách 1 và 2 đều phải làm tay sau mỗi lần có code mới. Vercel nói rõ gói Hobby không hỗ trợ làm chung trên repo
private, và cách chính thức là chuyển project sang team **Pro** (khoảng $20 mỗi thành viên mỗi tháng), sau đó mời
người cùng làm vào team. Một cách khác là chuyển project Vercel sang tài khoản của người push code nhiều nhất. Hai
bạn bàn rồi chọn.
