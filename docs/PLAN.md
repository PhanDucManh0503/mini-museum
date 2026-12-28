# Kế hoạch phát triển Mini Museum

Kế hoạch làm website triển lãm tranh học sinh theo file ý tưởng (5 giai đoạn), chia thành việc nhỏ để đánh dấu khi xong.

**Cách dùng**

- Không chia việc cố định: ai muốn làm việc nào thì nhận việc đó.
- **Nhận việc:** ghi tên sau mã việc và commit trước khi bắt đầu, vd. `- [ ] **P2.3** · _nhantrnh_ · Hồ sơ cá nhân`.
  Việc đã có tên thì đừng nhận trùng; muốn làm chung thì hỏi người đã nhận.
- **Xong việc:** đổi `[ ]` thành `[x]` trong cùng PR làm việc đó.
- Ghi mã việc vào tên nhánh và commit message: nhánh `p2.3-profile`, commit `feat(P2.3): profile page`.
- **Xong khi:** điều kiện để coi là xong; chưa đạt thì chưa đánh dấu. **Cần:** việc phải xong trước; nên nhận việc mà
  các việc cần trước đã xong hoặc đang có người làm.
- Việc đổi phạm vi hoặc bị bỏ thì gạch đi (`~~...~~`) và ghi lý do, đừng xóa.

**Quy ước làm chung**

1. Mỗi việc một nhánh, một PR; người kia review rồi mới merge.
2. Sửa file dùng chung (`src/lib/artworks/schema.ts`, `src/lib/artworks/repository.ts`, `supabase/schema.sql`,
   `src/components/`) thì nói rõ trong PR.
3. Cần một hàm mà việc khác đang làm: thống nhất tên hàm và kiểu dữ liệu trước, tạm dùng dữ liệu mẫu, không ngồi chờ.
4. Họp nhanh mỗi tuần (15 phút): xong gì, kẹt gì, tuần tới nhận việc nào; cập nhật file này.

**Tiến độ chung** (28/12/2026)

| Giai đoạn | Nội dung | Trạng thái |
|---|---|---|
| 1 | Website triển lãm, mã QR, tour | Gần xong: 47 tranh đang trưng bày, tour, nhãn QR, tiếng Anh, bộ màu mới; đã deploy (P1.9). Còn tên người vẽ và giấy đồng ý (D3), giáo viên duyệt tour (P1.2), thuyết minh lịch sử (D4, P1.3), thử link và QR thật (P1.4, P1.5) |
| DB | Cơ sở dữ liệu Supabase | Gần xong: 10 bảng, RLS, 3 kho ảnh, keep-alive, dọn tranh bỏ dở; schema tự lên project thật (DB.10); 37 tranh đã chép vào project thật (DB.6 bước 1), tranh mới từ Drive nhập thẳng bằng `import:drive` (DB.6 bước 2); sao lưu mỗi đêm cả dữ liệu lẫn file trong Storage (DB.7, M13); lịch keep-alive chạy thật (DB.8, M7). Trang chỉ đọc Supabase (DB.5). Đã khôi phục thử bản sao lưu cả dữ liệu lẫn file (M6, 23/12/2026) |
| 2 | Tài khoản học sinh, đăng tranh chờ duyệt | Gần xong: đăng nhập, hồ sơ, đăng/sửa tranh (cả tranh đã duyệt, P2.11), căn ảnh, xin gỡ, báo cáo; tài khoản bị xoá lúc đang đăng nhập thoát được khỏi `/welcome`. Quy định đổi thì học sinh được hỏi đồng ý lại. Còn nhà trường duyệt bản quy định (P2.2) |
| 3 | Khu quản trị | Xong: duyệt, tranh đã đăng, tài khoản, tour, thuyết minh, báo cáo, thống kê, trợ lý; test e2e admin duyệt và ẩn tranh (P3.10); khu admin có khung và đường dẫn riêng (P3.11); giáo viên xin quyền, mỗi vai trò vào đúng chỗ (P3.12); máy chủ ở Singapore, dashboard theo tab, danh sách có phân trang (P3.13). Mạnh đã review và thử trên bản thật (M14, 18/12/2026) |
| 4 | Tích hợp AI | **Đang tắt từ 25/12/2026** (P4.9, D6). Code đã có: kiểm tranh, gợi ý khi đăng, sửa lời giới thiệu, dịch, giọng đọc, trợ lý, tranh tương tự (P4.8 phần 1). Còn gỡ khoá trên Vercel (M17) |
| 5 | Thử nghiệm với học sinh | Chưa bắt đầu: đã deploy; còn thử các luồng cần đăng nhập trên bản thật ([việc của Mạnh](#việc-của-mạnh)) và bản quy định đã duyệt (P2.2) |
| 3D | Phòng tranh 3D | Xong bản dùng được: sảnh và 4 khu, tham quan nhiều người (3D.12), tour nhóm chỉ giáo viên dẫn (3D.13). Học sinh tự thu âm giới thiệu tranh (3D.7). Còn đo và thử trên điện thoại thật (3D.1, 3D.2, cả lớp cùng lúc) |
| QV | Quá trình vẽ | Đã có trong triển lãm (1 tranh) và trong form đăng tranh: học sinh thêm tới 5 ảnh, tự căn khớp, lưu và lên triển lãm khi duyệt (QV.3, QV.4, QV.6). Admin xem các bước khi duyệt (QV.5). Còn thử trên điện thoại thật (QV.7) |

**Còn lại** (28/12/2026). Chi tiết ở từng mục bên dưới.

- **Đã xong trên bản thật (14–19/12/2026):** deploy https://trien-lam-tranh-thcs.vercel.app, giờ tự deploy mỗi commit
  lên `main` ([DEPLOY-VERCEL.md](DEPLOY-VERCEL.md)); `schema.sql` tự lên project thật (DB.10); 37 tranh chép vào
  Supabase, ảnh lấy từ kho Supabase (DB.6 bước 1); sao lưu mỗi đêm chạy được (DB.7). Đã thử không cần đăng nhập: các
  trang chính, mã sai trả 404, quá trình vẽ, phòng 3D hai người cùng xem (realtime), nút EN, `/account` và `/admin`
  chuyển sang đăng nhập Google. Sao lưu file trong Storage (M13), lịch cron trả 200 (M7); Mạnh thử luồng tài khoản, xin
  quyền giáo viên và dashboard (M14); trang quy định nói về bản sao lưu (19/12/2026).
- **Việc của Mạnh:** [danh sách bên dưới](#việc-của-mạnh): thử các luồng cần đăng nhập (M3–M5), link và QR
  thật (M8), điện thoại thật (M9), gặp nhà trường (M10), chi phí (M11), gỡ khoá AI trên Vercel (M17). M1, M2, M6, M7,
  M12–M15 đã xong; M16 bỏ qua.
- **Kiểm tra trước demo (28/12/2026, không đăng nhập):** 47/47 trang tranh trả 200; trang chủ, triển lãm, tour, phòng 3D,
  trang tranh, đăng nhập không tràn ngang hay hỏng ảnh ở cỡ máy tính và điện thoại giả lập. Lần tải đầu của `/` và
  `/gallery` mất 6–7 giây, các lần sau 0,5–1,1 giây. Khoảng 37 tranh chưa có tên người vẽ, 4 tranh "Chưa đặt tên". Chưa
  thử đăng nhập trên bản thật sau khi tắt AI (M17).
- **Cần giáo viên, nhà trường:** tên người vẽ và giấy đồng ý của phụ huynh (D3, D5); ai duyệt thuyết minh lịch sử (D4,
  rồi P1.3); duyệt tour (P1.2) và bản quy định (P2.2); Gmail giữ vai trò `super_admin` và email liên hệ
  (`CONTACT_EMAIL`, P2.2).
- **Thử bằng tay:** dán link vào Zalo, Facebook (P1.4); in nhãn A4 và quét QR (P1.5); điện thoại thật cho trang web,
  phòng 3D, căn ảnh, thu âm (P1.10, 3D.2, QV.7); tham quan và tour nhóm với cả lớp cùng lúc (3D.12, 3D.13).
- **Việc code còn mở:** đổi ảnh quá trình vẽ và bản thu âm của tranh đang trưng bày (QV.3, 3D.7; nên chờ lớp thử
  nghiệm xem có cần không); tìm theo ý nghĩa ở `/gallery` (P4.8 phần 2) tạm dừng vì bỏ M16.
- **Sau đó:** thử nghiệm với một lớp (P5).

### Việc của Mạnh

Soạn 15/12/2026, theo thứ tự nên làm. Mạnh giữ tài khoản Supabase, Vercel và quyền chủ repo; xong mục nào thì đánh
`[x]` và ghi ngắn kết quả (lỗi gặp thì ghi lại để sửa).

- [x] **M1. Bật kiểm tra bắt buộc cho `main` (P1.8):** GitHub → Settings → Rules → ruleset của `main` (đang chặn xoá
  và force-push) → thêm "Require status checks to pass", chọn hai job "Lint, typecheck, tests, build" và "Posting and
  reviewing with Supabase". Từ đó commit làm đỏ CI không vào được `main`.
  - Xong (16/12/2026): ruleset `main` chặn xoá, force-push và đòi hai job trên đạt (không bật "up to date", không ai
    được bỏ qua). Push thẳng lên `main` bị từ chối: đẩy lên nhánh, mở PR, CI xanh rồi merge.
- [x] **M2. Chọn tài khoản `super_admin`:** tạm dùng Gmail của Mạnh để thử (đổi sang Gmail nhà trường chọn sau, P2.2).
  Đăng nhập bản thật một lần, rồi trong SQL Editor chạy lệnh `update public.profiles set role = 'super_admin' …` ghi ở
  mục D5 bên dưới. Xem `/admin/labels`: nếu báo "Mã QR đang trỏ về … Hãy chốt tên miền" thì `NEXT_PUBLIC_SITE_URL`
  chưa đặt trên Vercel.
  - Xong (16/12/2026): tài khoản Mimi2026 là `super_admin` (active). `NEXT_PUBLIC_SITE_URL` có tác dụng: sitemap bản
    thật trỏ về https://trien-lam-tranh-thcs.vercel.app.
- [ ] **M3. Thử luồng học sinh trên điện thoại** (một Gmail khác, chưa phải admin): đăng một tranh có căn ảnh, 2 ảnh
  quá trình vẽ và một bản thu âm; sửa tên khi tranh đang chờ duyệt; làm lại ảnh quá trình, thu bản mới; rời trang rồi
  quay lại thì form mở lại như mới.
- [ ] **M4. Thử luồng admin:** ở `/admin/review` xem ảnh
  quá trình, nghe bản thu; duyệt → tranh lên `/gallery` và phòng 3D trong vài giây; ẩn → link tranh ra trang "không
  trưng bày". Rồi với tranh đã duyệt: học sinh gửi bản sửa có ảnh mới, huỷ, gửi lại; admin xem bảng Trước/Sau,
  rồi duyệt. Thử thêm "Không nhận" (bắt buộc lời nhắn) và trang báo cáo (người xem báo một tranh, admin
  đóng báo cáo).
- [ ] **M5. Thử tour nhóm (3D.13):** tài khoản giáo viên bấm "Dẫn nhóm" trong phòng 3D, một điện thoại khác (không đăng
  nhập) nhập mã rồi đi theo; tài khoản học sinh thì không thấy nút "Dẫn nhóm".
- [x] **M6. Khôi phục sao lưu (DB.7):** tải artifact mới nhất của workflow "Database backup", giải mã bằng
  `BACKUP_PASSPHRASE`, khôi phục vào một Postgres tạm hoặc project Supabase trống theo [cách
  khôi phục](DATABASE.md#sao-lưu-db7), đếm số dòng bảng `artworks` (khoảng 37 cộng tranh thử). Cất passphrase ở một
  chỗ ngoài GitHub.
  - Cả file trong Storage (M13): tải artifact `supabase-storage-<ngày>`, giải mã, `npm run restore:storage -- <thư
    mục> --yes` vào cùng project trống, mở vài trang tranh xem ảnh hiện.
  - Xong (23/12/2026): bản sao lưu chạy tay lúc 00:14 ngày 23/12, khôi phục vào project trống `restore-test`
    (Singapore): `schema.sql` rồi `backup.sql` bằng `psql` 17 theo DATABASE.md, không có lỗi. Đếm lại khớp project
    thật: `artworks` 55, `profiles` 15, `auth.users` 15, `audit_log` 94, `themes` 4, `mediums` 5. File:
    `restore:storage` chép 224 file (`artworks` 145, `originals` 79), không file nào lỗi; `storage.objects` đếm lại
    đúng 145 và 79. Đã xoá project thử và thư mục giải mã.
  - Passphrase cũ không còn ai giữ, nên đặt lại `BACKUP_PASSPHRASE` (23/12/2026) rồi chạy tay workflow. Artifact
    trước ngày đó mã hoá bằng passphrase cũ, không mở được nữa (chúng hết hạn dần trong 90 ngày). Mạnh giữ passphrase
    mới ngoài GitHub.
- [x] **M7. Lịch cron (DB.8, DB.9):** Vercel → Settings → Cron Jobs: `/api/keep-alive` và `/api/clean-drafts` có lần
  chạy thành công (200, không phải 401). 401 nghĩa là chưa đặt `CRON_SECRET` trên Vercel.
  - Đã xong (12/2026): Vercel Logs có lần chạy theo lịch của cả hai đường dẫn trả 200. Mở đường dẫn bằng trình duyệt
    thì luôn 401 (không có `CRON_SECRET`), đó không phải lỗi; lần chạy của cron có biểu tượng lịch trong Logs. Gói
    Hobby chỉ giữ log khoảng 1 giờ, nên muốn xem thì bấm Run trong Settings → Cron Jobs rồi mở Logs ngay.
- [ ] **M8. Link và QR thật (P1.4, P1.5):** dán link một tranh vào Zalo và Facebook (có ảnh và tên tranh); in một trang
  nhãn A4 từ `/admin/labels`, quét bằng 2 loại điện thoại qua 4G.
- [ ] **M9. Điện thoại thật (P1.10, 3D.2, QV.7):** một máy Android tầm trung và một iPhone: trang chủ, triển lãm, phòng
  3D (đi lại, mở tranh, giọng đọc), thu âm trên iPhone (Safari ghi MP4), căn ảnh khi chụp tranh trên bàn. Ghi lại máy
  nào giật hay lỗi.
- [ ] **M10. Gặp giáo viên, nhà trường:** tên người vẽ và giấy đồng ý (D3, D5); người duyệt thuyết minh lịch sử (D4);
  duyệt tour (P1.2) và bản quy định (P2.2, bản nháp 8 ở `/rules`); Gmail `super_admin` chính thức và `CONTACT_EMAIL`;
  chọn một lớp thử nghiệm (P5).
- [ ] **M11. Chi phí (X3):** cuối tháng xem mức dùng của Vercel, Supabase (dung lượng kho ảnh, băng thông);
  ghi vào X3.
- [x] **M12. Nhập tranh mới từ Drive thẳng vào Supabase (DB.6 bước 2, việc code):** trang đã chỉ đọc cơ sở dữ
  liệu khi có Supabase (DB.5 xong 15/12/2026). Hiện tranh mới phải qua hai bước: `npm run import:drive` (ghi
  `src/lib/artworks/sample.json` và `public/artworks/`) rồi `npm run import:supabase`. Cần: `import:drive` ghi thẳng
  dòng `artworks` và ảnh vào kho như `scripts/import-catalog.mjs` (giữ mã tính từ id file Drive, bỏ qua mã đã có),
  không sửa `sample.json`; test bằng job Supabase của CI. Chi tiết ở DB.6 bên dưới.
  - Nhân làm thay (21/12/2026): xem DB.6 bước 2. Còn một việc cho Mạnh (máy Nhân không có `SUPABASE_SECRET_KEY`):
    chạy `npm run import:drive -- --dry-run` trên project thật, phải báo "37 imported before, 0 new".
- [x] **M13. Sao lưu ảnh trong Storage (DB.7, việc code):** bản sao lưu mỗi đêm hiện chỉ có dữ liệu; ảnh tranh, ảnh quá
  trình vẽ và bản thu âm của học sinh mất là không lấy lại được. Làm trước khi học sinh đăng tranh thật (P5).
  - Thêm một bước vào `.github/workflows/backup.yml`: tải mọi file của 3 kho (thêm `SUPABASE_SECRET_KEY` thành
    secret của repo; khoá này ghi được nên bước đó chỉ tải xuống), nén, mã hoá gpg bằng `BACKUP_PASSPHRASE` như bản
    dữ liệu (repo công khai, mà kho riêng có ảnh chưa duyệt và giọng học sinh), lưu artifact riêng. Có thể chạy mỗi
    tuần thay vì mỗi đêm nếu artifact lớn.
  - Ghi cách khôi phục ảnh vào [DATABASE.md](DATABASE.md#sao-lưu-db7); thử cả vòng một lần (cùng M6).
  - Đã làm (17/12/2026): job `storage` trong `backup.yml` chạy mỗi đêm cùng bản dữ liệu (cả 3 kho chỉ khoảng 56 MB),
    artifact `supabase-storage-<ngày>` giữ 30 ngày; lệnh `npm run backup:storage` và `npm run restore:storage`
    (`src/lib/backup/storage.ts`, có unit test). Đã thử trên máy: sao lưu 218 file của project thật, mã hoá, giải mã
    ra giống hệt, chạy thử khôi phục.
  - Trên GitHub (17/12/2026): đã thêm secret `SUPABASE_URL`, `SUPABASE_SECRET_KEY`; chạy tay workflow, cả hai job
    xanh, có artifact `supabase-storage-<ngày>`.
  - Lịch chạy mỗi đêm xanh từ 17/12/2026. Còn chép thật vào project trống: gộp vào M6.
- [x] **M14. Review các PR đã merge mà chưa ai review (X1):** #14 (khu admin riêng, giáo viên xin quyền quản trị),
  #15 (máy chủ Singapore, dashboard theo tab, phân trang), #16 (cố định Supabase CLI trong CI), #17 (hình kiến trúc).
  Đọc diff, rồi thử trên bản thật bằng tài khoản `super_admin`:
  - Đăng nhập: admin vào thẳng `/admin`; học sinh vào `/account`; Gmail mới vào `/welcome`.
  - Một Gmail khác chọn "Giáo viên, cán bộ nhà trường": thấy trang chờ; Mạnh cấp quyền ở `/admin/accounts` → trang
    chờ tự chuyển sang `/admin` trong vòng 15 giây.
  - Dashboard: 4 tab, kỳ 7/30/90 ngày, lọc khu, nút Excel; danh sách tranh, tài khoản, báo cáo có nút trang khi quá
    20 mục (hàng chờ duyệt: 10).
  - Bấm tên ở trang chủ tới `/admin`: có vòng xoay và khung trang hiện ngay; ghi lại mất bao lâu để mở xong.
  - Gặp lỗi hay chỗ khó dùng thì ghi vào đây hoặc mở Issue.
  - Đã đọc diff #14–#17 (17/12/2026). Lỗi tìm được: admin xoá một tài khoản khi người đó còn đăng nhập thì phiên cũ
    còn hạn tới 1 giờ, `/welcome` báo "Chưa lưu được…" mãi và không có nút đăng xuất (chỉ thoát được bằng xoá
    cookie). Đã sửa: `/welcome` hỏi Supabase Auth, tài khoản đã xoá thì hiện thông báo và nút đăng xuất; lỗi khi lưu
    vì tài khoản không còn thì tự đăng xuất về `/login`; thêm nút "Dùng Gmail khác".
  - Thử trên bản thật (18/12/2026, sau #19): Gmail mới vào `/welcome`, học sinh mới vào `/account` (chờ xác nhận);
    Gmail chọn giáo viên thấy trang chờ, `super_admin` cấp quyền thì trang chờ tự sang `/admin` trong khoảng 15 giây
    (tài khoản thành `admin`, `active`). Xoá tài khoản đang đăng nhập rồi tải lại `/welcome`: hiện "Tài khoản này
    đã bị xoá" và nút Đăng xuất, về `/login?error=deleted`, đăng nhập lại tạo tài khoản mới được. Tất cả đạt.
  - Không sửa tay `status` trong Supabase để "duyệt" giáo viên: tài khoản thành học sinh `active` mà không thành
    admin; cấp quyền ở `/admin/accounts` → tab "Xin quyền".
  - Thử tiếp (18/12/2026), tất cả đạt: `super_admin` đăng nhập vào thẳng `/admin`; dashboard đổi được 4 tab, kỳ
    7/30/90 ngày (số đổi theo), lọc khu ở tab Lượt xem, tải được file Excel; `/admin/artworks` có nút trang (55 tranh);
    bấm tên ở trang chủ có vòng xoay, khung trang hiện ngay, mở xong `/admin` khoảng 2 giây.
- [x] **M15. Chuẩn bị cho lớp thử nghiệm (P5.2, P5.3):** soạn sẵn để dùng ngay khi nhà trường đồng ý (M10).
  - Kịch bản thử từng bước cho học sinh và cho giáo viên (đăng nhập, đăng tranh có ảnh quá trình, xem trạng thái,
    xem triển lãm, quét QR, đi tour nhóm), mỗi bước ghi "xong khi".
  - Phiếu góp ý Google Form ngắn (dưới 10 câu): dễ dùng không, bước nào khó, lỗi gặp phải. Không hỏi tên thật, lớp,
    trường của học sinh.
  - Đã soạn (24/12/2026): [PILOT.md](PILOT.md) có chuẩn bị, kịch bản học sinh (H1–H14) và giáo viên (G1–G7), bảng
    ghi lỗi, bảng tổng kết, 8 câu cho phiếu góp ý. Phiếu Google Form đã tạo (không thu email, không cần đăng nhập),
    link trong PILOT.md.
- [ ] ~~**M16. Tài khoản Gemini (P4.8)**~~: bỏ qua (Nhân, 22/12/2026), Mạnh không cần làm. Google từ chối phần lớn lời gọi
  `gemini-embedding-2` (403) khi tài khoản chưa bật thanh toán. Tranh chưa có embedding giữ "Cùng khu". Muốn làm lại:
  bật thanh toán, đặt hạn mức chi tiêu, chạy `npm run embed:missing`, rồi xem lại dòng "Google có thể dùng ảnh và chữ
  này" trong quy định.
- [ ] **M17. Gỡ khoá AI trên Vercel (P4.9):** xoá `GEMINI_API_KEY` và `ANTHROPIC_API_KEY` (nếu có) ở Vercel → Settings →
  Environment Variables, deploy lại; không đặt `AI_ENABLED`. Rồi đăng nhập xem: form đăng tranh không có nút AI, trang
  duyệt không có nút nhờ AI, `/admin/assistant` báo "đang tắt". Khoá không dùng nữa thì xoá luôn ở Google AI Studio.

---

## Việc cần quyết định trước

Các việc này chặn các giai đoạn sau. Ghi quyết định vào đây khi đã chốt.

- [x] **D1. Ai làm chủ tài khoản Supabase, Vercel, Google Cloud (Gemini)?** Nên dùng tài khoản chung của nhóm/trường,
  không dùng tài khoản cá nhân. Chặn: DB, P1.9.
  - Đã chốt (13/12/2026): PhanDucManh0503 giữ Supabase, Vercel và khóa Gemini.
- [x] **D2. Tên miền:** dùng `*.vercel.app` miễn phí hay mua `.com`/`.vn`? Chốt trước khi in mã QR (QR chứa địa chỉ
  này). Chặn: P1.5, P1.9.
  - Đã chốt (13/12/2026): giữ `https://trien-lam-tranh-thcs.vercel.app`. Đặt `NEXT_PUBLIC_SITE_URL` bằng địa chỉ này
    trên Vercel; không đổi tên project Vercel, vì mã QR đã in chứa địa chỉ đó.
- [ ] **D3. Nguồn tác phẩm đầu tiên:** tranh của ai, ai chụp/scan, học sinh và phụ huynh đã đồng ý cho đăng chưa. Chặn:
  deploy công khai (P1.9).
  - Đã có: 37 tranh trong thư mục Drive "Tranh vẽ nhân vật - Khoa học Kỹ thuật", đã nhập vào web (P1.1).
  - Còn: tên người vẽ của cả 37 tranh (đang "Ẩn danh"), tên 4 tranh chân dung chụp từ Zalo (đang "Chưa đặt tên"), xác
    nhận đồng ý đăng.
- [ ] **D4. Ai duyệt nội dung lịch sử** (thuyết minh về Bác Hồ, Đại tướng Võ Nguyên Giáp…)? Nên là giáo viên. Chặn: P1.3.
- [x] **D5. Học sinh dưới 16 tuổi đăng ký thế nào:** cần phụ huynh/giáo viên xác nhận, hay chỉ cho giáo viên tạo tài
  khoản? Chặn: P2.1.
  - Đã chốt (11/12/2026): ai cũng tự đăng nhập bằng Google; tài khoản mới `chờ xác nhận` tới khi giáo viên xác nhận,
    trước đó chưa đăng tranh được (P2.4). Màn xác nhận làm cùng phần admin (P3).
  - Đồng ý của phụ huynh làm trên giấy, ngoài web: giáo viên phát giấy (soạn từ trang quy định P2.2), thu lại, giữ danh
    sách "đã có giấy"; giấy không lên web. Nên hỏi nhà trường đã có mẫu đồng ý chung đầu năm gồm việc đăng tranh lên
    web chưa. Giấy này là phần "xác nhận đồng ý đăng" còn thiếu của D3. Trang quy định báo học sinh: phải có giấy bố mẹ
    ký thì giáo viên mới xác nhận; tài khoản đang "chờ xác nhận" thì hỏi giáo viên mỹ thuật.
  - Mẫu giấy (bản nháp 25/12/2026): [PARENT-CONSENT.md](PARENT-CONSENT.md), gồm cả tranh đã có trên web (D3). AI đã
    tắt nên giấy không có mục AI (P4.9). Còn: điền người liên hệ, nhà trường rà phần pháp lý.
  - Luồng: nhà trường xin giấy đồng ý của phụ huynh (Luật 91/2025/QH15) → học sinh đăng nhập, qua `/welcome` →
    `pending` → giáo viên đối chiếu họ tên/email Google (chỉ admin thấy) với danh sách lớp và giấy đồng ý → `active`,
    hoặc đổi tên hiển thị rồi xác nhận, hoặc `locked` kèm lý do. Chỉ `active` mới đăng tranh, chặn bằng RLS (DB.3).
    Trước khi có P3.5, giáo viên đổi `status` bằng tay trong Supabase Table Editor.
  - Vai trò (chốt 12/12/2026): `super_admin` là **một tài khoản riêng** do trưởng bộ môn hoặc nhà trường giữ, toàn
    quyền, người duy nhất cấp/thu quyền `admin`. Giáo viên (vd. mỹ thuật) dùng Gmail của mình với vai trò `admin`: xác
    nhận/khoá học sinh, duyệt tranh, xử lý báo cáo, không đổi được vai trò của ai. Học sinh là `student`. Người giữ
    project Supabase (D1) đứng trên `super_admin`, là đường cứu khi mất tài khoản này. Mọi tài khoản
    `admin`/`super_admin` bật xác minh 2 bước. Gmail mới phải có trong Test users của Google Auth Platform khi app còn
    ở chế độ Testing.
  - Tài khoản `super_admin` đầu tiên: người đó đăng nhập, qua `/welcome` một lần, rồi người giữ project chạy trong SQL
    Editor: `update public.profiles set role = 'super_admin', status = 'active' where id = (select id from auth.users where email = '<gmail>');`.
    Sau đó `super_admin` cấp/thu `admin` ở `/admin/accounts` (P3.5); đổi chính `super_admin` thì vẫn dùng SQL Editor.
- [x] **D6. Dịch vụ AI dùng gói trả phí** (dữ liệu không bị dùng để huấn luyện) **hay miễn phí?** Đề xuất trả phí vì
  là ảnh của học sinh: gói miễn phí của Gemini cho Google dùng dữ liệu gửi lên để cải thiện sản phẩm. Chi phí ước tính
  2–5 USD/tháng ([chọn model](#chọn-model-tra-ngày-10122026)). Chặn: P4.1.
  - 12/12/2026: thử trước bằng gói miễn phí của Gemini (`gemini-3.5-flash-lite`), chỉ trên tranh đã công khai
    (`npm run ai:eval`). Trước khi bật cho học sinh đăng tranh thật thì chốt lại D6.
  - 13/12/2026, khóa và hạn mức (chi tiết ở [chọn model](#chọn-model-tra-ngày-10122026)):
    - Gemini miễn phí: có cả model chữ lẫn đọc thành tiếng, dùng được ở Việt Nam, nhưng Google dùng dữ liệu gửi lên.
      Trả phí (Tier 1): bật thanh toán trong AI Studio, nạp trước ít nhất $5, hiệu lực gần như ngay; dữ liệu không bị
      dùng.
    - Claude: khóa lấy ở Claude Console, tài khoản và tiền riêng, không có gói miễn phí. Gói trả tháng trên claude.ai
      (Pro, Max…) không kèm khóa API.
    - Đề xuất: thử bằng Gemini miễn phí với tranh đã công khai; trước khi học sinh đăng tranh thật thì nạp $5 cho Gemini
      hoặc dùng khóa Claude, và đặt giới hạn chi tiêu hằng tháng.
  - 13/12/2026, khóa thật: khóa đầu bị từ chối (403 "free tier is not available for this project": Google xét theo
    project, tạo khóa khác cùng project không đổi được; gói Gemini Pro của app không mở API). Khóa thứ hai (project
    khác) chạy được, đang ở `.env.local` của nhantrnh; chưa biết project đó miễn phí hay trả phí. **Phải chốt trước khi
    đưa khóa lên Vercel:** từ P4.2 ảnh học sinh chọn khi đăng tranh được gửi cho AI. Trả phí thì thêm vào trang quy
    định câu "Google không dùng tranh để huấn luyện AI".
  - Đã chốt (13/12/2026): dùng gói miễn phí của Gemini. Hết hạn mức thì tạo khóa ở **project mới** (hạn mức tính theo
    project: khóa mới cùng project không thêm lượt; hạn mức ngày đặt lại khoảng 15:00 giờ Việt Nam). Vì gói miễn phí
    cho Google dùng dữ liệu gửi lên, trang quy định (mục "duyet") nói rõ điều này với học sinh và phụ huynh.
  - **Đổi quyết định (25/12/2026): tắt AI** (P4.9). [Điều khoản Gemini API](https://ai.google.dev/gemini-api/terms) (bản
    23/3/2026) không cho dùng ở trang hướng tới hay dễ có người dưới 18 tuổi, và không cho gửi thông tin cá nhân qua gói
    miễn phí; trả phí cũng không đổi được điều đầu. Muốn dùng lại: tìm dịch vụ có điều khoản cho phép (chưa tra của
    Claude), sửa quy định và giấy phụ huynh trước.

---

## Giai đoạn 1: Website triển lãm, mã QR, tour

### Đã xong

- [x] **P1.0a.** Khung Next.js 16 + Tailwind, font tiếng Việt, giao diện kiểu phòng tranh.
- [x] **P1.0b.** Tầng dữ liệu `src/lib/artworks/repository.ts` (có cache) và schema Zod; tạm dùng dữ liệu mẫu.
- [x] **P1.0c.** Trang chủ: giới thiệu, các khu trưng bày, tác phẩm mới.
- [x] **P1.0d.** Trang triển lãm `/gallery`: lọc theo chủ đề, tìm theo tên tranh, chủ đề, người vẽ (có dấu hay không
  dấu đều được).
- [x] **P1.0e.** Trang tác phẩm `/artworks/<mã>`: ảnh, thông tin, thuyết minh (giọng đọc của trình duyệt hoặc file âm
  thanh), mã QR, tải QR, sao chép liên kết.
- [x] **P1.0f.** Mã tác phẩm cố định 6 ký tự: sửa tên hay mô tả thì đường dẫn và QR vẫn giữ nguyên.
- [x] **P1.0g.** Tác phẩm bị ẩn/gỡ hiện thông báo; tác phẩm chờ duyệt và mã sai trả 404.
- [x] **P1.0h.** Tour `/tour`: thanh tiến độ, nút trước/sau, phím ← →.
- [x] **P1.0i.** API: `GET /api/artworks`, `GET /api/artworks/<mã>`, `GET /api/artworks/<mã>/qr`.
- [x] **P1.0j. Giao diện responsive** (thử bằng Playwright ở 344–1920 px: Galaxy Fold/S, iPhone SE/15/Pro Max, iPad
  mini/iPad dọc và ngang, laptop, màn hình lớn): điện thoại lưới tranh 2 cột, chip chủ đề vuốt ngang, thanh Trước/Tiếp
  của tour dính đáy; tablet trang tác phẩm một cột; không trang nào cuộn ngang; ô tìm kiếm chữ 16 px để iPhone không tự
  phóng to.

### Còn lại

- [x] **P1.1. Đưa tác phẩm thật lên:** 37 tranh từ thư mục Drive, bằng `npm run import:drive` ([cách làm](IMAGE-STORAGE.md#luồng-nhập-tranh-có-sẵn-từ-google-drive)); bỏ hết dữ liệu và ảnh mẫu.
  - Khu theo thư mục Drive: Anime, Manga, Game, Chân dung; lọc thêm theo chất liệu (bút bi xanh, bút bi màu, chì màu,
    chì than, màu nước) và "nhân vật từ" (tên game). Sửa tên tranh, người vẽ, mô tả trong
    `src/lib/artworks/catalog.json`; chạy lại script không ghi đè.
  - Còn: tên người vẽ và đồng ý đăng (D3).
- [ ] **P1.2. Duyệt tour thật:** đã có bản nháp 10 điểm dừng trong `src/lib/artworks/sample.json` (Thu, Hạ, Đông →
  chì than → anime → game → manga → Go Beyond), trang hiện bản này tới khi admin lưu tour; giáo viên xem lại thứ tự
  và lời dẫn, rồi tự sửa ở `/admin/tour` (P3.6). Cần: P1.1.
- [ ] **P1.3. Thuyết minh cho tranh lịch sử.** Cần: D4.
  - Viết nội dung, giáo viên duyệt; thu âm hoặc tạo file âm thanh một lần (không phụ thuộc giọng đọc của máy người xem).
  - Xong khi: mỗi tranh lịch sử có nút phát âm thanh, nội dung đã được duyệt.
- [ ] **P1.4. Ảnh xem trước khi chia sẻ link** (Zalo, Facebook): dùng ảnh JPG thật, vì mạng xã hội không hiện ảnh SVG.
  - Xong khi: dán link một tác phẩm vào Zalo thấy đúng ảnh và tên tranh.
  - Đã có (12/12/2026): `npm run images` (`scripts/build-images.mjs`, `import:drive` tự chạy) tạo
    `public/artworks/share/<mã>.jpg` 1200×630 cho từng tranh và `src/app/opengraph-image.jpg` cho các trang còn lại (3
    tranh mở đầu tour); trang tác phẩm và từng bước tour dùng ảnh của tranh đó. `siteUrl()` dùng tên miền production của
    Vercel khi chưa đặt `NEXT_PUBLIC_SITE_URL`. Bản trên Vercel trả đúng `og:image` (thử 13/12/2026 bằng curl giả trình
    thu thập của Facebook).
  - Còn: dán link vào Zalo và Facebook thật (bằng tay).
- [x] **P1.5. Trang in nhãn** `/labels` (không có trong menu, không cho Google lập chỉ mục): 4 nhãn A6 một tờ A4
  ngang; mỗi nhãn có khu, số thứ tự treo, tên tranh, người vẽ, chất liệu, mã QR và địa chỉ gõ tay. Theo hướng dẫn nhãn
  của MGNSW và Smithsonian: chữ in tối thiểu 16–18 pt, không nghiêng, QR cạnh chữ và không lấn chữ. Trang báo khi
  `NEXT_PUBLIC_SITE_URL` chưa đặt. Cần: D2 trước khi in thật (đã chốt: đặt biến này rồi mới in).
  - 13/12/2026: chuyển sang `/admin/labels` (mục "In nhãn", chỉ admin); `/labels` cũ chuyển sang đó. QR từng tranh vẫn
    tải ở trang tranh và `/api/artworks/<mã>/qr`.
  - Còn: in thử trên A4, quét bằng 2 loại điện thoại khác nhau.
- [x] **P1.12. Trang tác phẩm cho người quét QR:** người xem đang đứng trước tranh thật, nên trên điện thoại nhãn (tên,
  người vẽ, chất liệu) đứng đầu, rồi nút "Xem trong phòng 3D" (`/gallery/3d?tranh=<mã>`) và "Chia sẻ", ảnh cao tối đa
  58% màn hình, thuyết minh, "Về bức tranh", "Nhìn kỹ hơn" (câu hỏi quan sát chậm theo chất liệu và nhân vật gốc, nên
  tranh chưa có mô tả vẫn không trống). Thanh "Tranh trước / Tranh tiếp" dính đáy theo số thứ tự treo. Bỏ khung mã QR.
  - Thứ tự treo dùng chung cho nhãn, trang tác phẩm, phòng 3D (`getExhibitionOrder`: tour trước, rồi các tranh còn lại,
    cũ trước, P1.23).
  - Tham khảo: trang tác phẩm của Art Institute of Chicago (repo `art-institute-of-chicago/artic.edu`), web thuyết minh
    của ACMI (`ACMILabs/static-museum-audio-guide`), hướng dẫn nhãn của MGNSW.
  - Còn: nội dung. 36/37 tranh chưa có mô tả, chưa tranh nào có thuyết minh hay tên người vẽ. Cần Google Form cho học
    sinh điền lời giới thiệu (khoảng 70 chữ, 2–3 câu), nhân vật, thời gian vẽ, ảnh từng bước.
  - Sau đó: nút phát thuyết minh dính đáy khi có file âm thanh; "Tranh khác của bạn này" khi có tên người vẽ; thả tim
    (dùng kênh Supabase đã có).
- [x] **P1.6.** `sitemap.xml` (`src/app/sitemap.ts`: trang chính và mọi tác phẩm, kèm ảnh), `robots.txt` (chặn
  `/admin` (gồm trang in nhãn), `/lab/`, `/api/`), favicon riêng (`src/app/icon.svg`, kèm `favicon.ico` và
  `apple-icon.png` do `npm run images` tạo); đã xóa ảnh mặc định của Next.js trong `public/`.
- [x] **P1.7. Cài Playwright và viết test cho luồng chính** (`e2e/`, `npm run test:e2e`, trên máy tính và Pixel 7):
  trang chủ → triển lãm → lọc → mở tác phẩm; quét QR → đúng tác phẩm; mã sai → 404; tác phẩm ẩn → thông báo (P3.10:
  admin ẩn một tranh rồi mở link cũ); tour đi hết 1 → cuối; ảnh xem trước là JPG; `robots.txt`,
  `sitemap.xml`; phòng 3D: link `?tranh=`, sơ đồ triển lãm, nghe thuyết minh một tranh (3D.5, 3D.11).
  - Test tìm ra lỗi: lần đầu mở mã sai, bản production trả 200 (Cache Components gửi khung trang trước khi biết mã
    sai); sửa bằng `src/proxy.ts` kiểm mã tranh và bước tour trước. Test dùng mã mới mỗi lần chạy để lỗi không quay lại.
  - Quản lý bộ test: [TESTING.md](TESTING.md). Mỗi luồng một file, khai báo trong `e2e/flows.json` (mã việc, số test
    tối đa); `npm run test:check` chạy trong CI, báo test lỗi thời (việc đã bỏ, trang đã xóa, skip quá hạn, unit test
    mồ côi) và sau mỗi lần chạy ghi bảng theo luồng kèm test chập chờn, test chậm. Unit test: Vitest (`npm test`).
- [x] **P1.8. CI trên GitHub Actions:** mỗi PR chạy lint, typecheck, build, Playwright. Cần: P1.7.
  - Đã có (12/12/2026): `.github/workflows/ci.yml`, chạy khi push lên `main` và mỗi PR: `npm ci`, lint (không cho cảnh
    báo), `npm run typecheck` (`next typegen` rồi `tsc`), `npm run build`, rồi Playwright trên bản build đó
    (`npm run start`; test lỗi thì tải báo cáo lên Artifacts). Push mới hủy lần chạy cũ cùng nhánh. Build không cần
    khóa Supabase. Deploy vẫn do Vercel, không qua workflow này.
  - Đã bật (16/12/2026) "Require status checks" cho nhánh `main` (M1).
- [x] **P1.9. Deploy lên Vercel** và đặt `NEXT_PUBLIC_SITE_URL`. Cần: D1, D2.
  - Xong (14/12/2026): Vercel deploy mỗi commit trên `main`, kể cả của người khác. Còn: xem `/admin/labels` để chắc
    `NEXT_PUBLIC_SITE_URL` đã đặt trước khi in (M2), thử qua 4G (M8).
  - Xong khi: mở được trên điện thoại bằng 4G (không chung Wi-Fi), QR trỏ đúng tên miền thật.
  - Đã có bản https://trien-lam-tranh-thcs.vercel.app trong tài khoản Hobby của Mạnh. Hobby chỉ deploy commit của chủ
    tài khoản với repo private, nên commit của người khác bị chặn ("Deployment was blocked"). Cần chọn: chủ tài khoản
    deploy thủ công, chuyển project sang tài khoản người push nhiều nhất, hoặc gói Pro
    ([Vercel](https://vercel.com/docs/deployments/troubleshoot-project-collaboration)). Hướng dẫn cho chủ project:
    [DEPLOY-VERCEL.md](DEPLOY-VERCEL.md).
- [ ] **P1.10. Kiểm tra trên điện thoại thật** (Android + iPhone): trang tải nhanh, chữ đọc được, nút bấm đủ to, giọng
  thuyết minh chạy. Cần: P1.9.
- [x] **P1.11.** Viết lại `README.md` (cách chạy, các lệnh, cấu trúc thư mục, tài liệu) và điền `CLAUDE.md` (quy ước
  của dự án, giữ khối hướng dẫn do Next.js tự thêm ở cuối).
- [x] **P1.13. Giao diện và thuyết minh tiếng Anh:** nút "EN / VI" trên thanh đầu trang đổi ngôn ngữ giao diện, máy
  nhớ lựa chọn (localStorage); ở tiếng Anh, thuyết minh đọc bằng giọng tiếng Anh của máy. Đường dẫn không đổi: QR đã in
  vẫn đúng, mỗi trang vẫn tĩnh.
  - Đã làm (13/12/2026): trang chủ, triển lãm, trang tác phẩm, tour, 404, phòng 3D, bằng `<T vi="…" en="…" />`
    (`src/components/i18n/t.tsx`) và `useT()`; test `e2e/language.spec.ts`. Phòng 3D ghép câu giới thiệu (tên tranh,
    người vẽ, chất liệu, quá trình vẽ) bằng tiếng Anh. Lời học sinh đọc tiếng Anh khi có bản dịch (`descriptionEn`,
    `narrationEn` trong `catalog.json`, sửa tay được; mới dịch Go Beyond, n6c2go). Tour: `titleEn`, `introEn`, `noteEn`
    trong `catalog.ts`. Tiêu đề tab: `src/lib/i18n/titles.ts` (trang mới thì thêm tên vào đó).
  - Dịch tự động (13/12/2026): `npm run translate` gửi mô tả và thuyết minh chưa dịch của tranh đã duyệt cho Gemini, ghi
    vào `descriptionEn`, `narrationEn`, không ghi đè bản đã có (`src/lib/ai/translate.ts`, có unit test). Chưa chạy:
    chờ `GEMINI_API_KEY`; đọc lại bản dịch trước khi push. Tranh học sinh đăng (P2.4) có thể dịch lúc AI kiểm tra (P4).
  - Không dịch: tên tranh, mô tả và thuyết minh chưa có bản dịch, ghi âm của học sinh; trang ban tổ chức (`/admin`,
    `/lab/process`); phần tài khoản P2 (`/login`, `/account`, `/welcome`, `/rules`, `/artists`, nút đăng nhập): khi làm
    thì bọc chữ bằng `<T>`.
- [x] **P1.14** · _nhantrnh_ · **Đổi bộ màu và font tiêu đề.** Bộ cũ (nền kem, đỏ đất, Playfair) giống bảo tàng tranh
  cổ và chưa hợp tranh học sinh.
  - Đã làm (14/12/2026): chọn bộ "Bút bi xanh" sau khi so 4 bộ trên trang thử (đã xoá). Nền gần trắng `#f7f7f5`, chữ
    `#1c1f2a`, nhấn xanh bút bi `#2747b8`, khung tranh mảnh màu tối trên nền trắng; tiêu đề Lexend, chữ thường giữ
    Be Vietnam Pro. Màu là biến CSS trong `@theme` (`globals.css`), thêm `--color-mat` (nền trong khung) và
    `--color-danger` cho lỗi và lời từ chối, để chúng không mang màu nhấn. Đổi theo: icon (`icon.svg`, `favicon.ico`,
    `apple-icon.png`), ảnh xem trước khi chia sẻ (`npm run images -- --force`, ảnh của tranh học sinh đăng:
    `src/lib/admin/pictures/images.ts`), sảnh và khung tranh phòng 3D, bản đồ nhỏ, chữ trên canvas. Màu đánh giá ở
    trang quản trị và màu riêng từng phòng 3D giữ nguyên.
- [x] **P1.26** · _nhantrnh_ · **AI, script, sao lưu, test còn thiếu** (đợt review 24/12/2026, các lỗi nhỏ phần B).
  - AI: lần gọi lỗi không trừ lượt của người hỏi; hết lượt chung thì báo đúng như vậy; lý do hay tên quá dài thì cắt, giữ
    cờ "cần xem kỹ"; học sinh không đóng được khung `<student_text>`; "sửa chính tả" không thêm được câu, không đổi số,
    kể cả với đoạn dài; tranh duyệt lúc đang tạo "Tranh tương tự" được tạo ngay lượt sau.
  - Nhập từ Drive: tranh mới tên "Chưa đặt tên" (tên file có thể chứa tên thật); tham số sai thì dừng; lỗi giữa chừng
    không để lại file thừa hay nhập trùng; tranh admin vừa đổi thì không xoay.
  - Sao lưu: một file vừa bị xoá không làm hỏng cả bản; khôi phục giữ thời hạn cache, thiếu một file vẫn chép tiếp.
  - `/api/clean-drafts` xoá file của bản sửa gửi dở sau một ngày. `schema.sql` không chạy được thì tự mở issue.
  - Test: ảnh công khai không còn GPS; học sinh xoá tranh, xin gỡ rồi huỷ; người xem gửi báo cáo; API admin từ chối học
    sinh; lưu tour, thuyết minh, sửa tranh, đổi tên tài khoản chạy thật trên cơ sở dữ liệu; hai test `reviewing` còn
    giới hạn 30 giây được thêm thời gian.
- [x] **P1.25** · _nhantrnh_ · **Form học sinh và trang quản trị** (đợt review 24/12/2026, các lỗi nhỏ phần A).
  - Căn ảnh: "Lấy cả ảnh" không còn viền trắng 1 px; ảnh không mở được vẫn có nút Huỷ; phím mũi tên dời góc theo cỡ
    ảnh (Shift đi xa gấp 5), không ra ngoài ảnh; nhãn góc có tiếng Anh.
  - Ảnh quá trình: báo khi sai loại file, khi ảnh tranh đang mở; máy chủ nói rõ ảnh chưa tới hay không dùng được.
  - Gợi ý AI cho ảnh mới bấm "Dùng" lại được. Xoá, xin gỡ tranh lúc mất mạng báo ngay tại chỗ.
  - Tên hiển thị đếm ký tự như cơ sở dữ liệu (một emoji là một ký tự).
  - Giới hạn đăng tranh: ghi giờ đăng tiếp được; tranh đã xoá vẫn tính (`audit_log.waiting_since`).
  - Xoá tài khoản: khoá trước, rồi xoá file, xoá đăng nhập, dọn file tới muộn. Dừng giữa chừng thì báo đúng và xoá lại
    được.
  - Danh sách tài khoản đọc đủ khi trên 1000; trang khu báo khi chỉ hiện 500 tranh, tranh đang trưng bày trước; không
    đếm được tranh của khu thì báo chưa đọc được, không hỏng trang.
  - Lịch sử giữ bộ lọc theo học sinh; biểu đồ ngày là một hình có mô tả, không còn 90 điểm dừng Tab; thanh ngân sách
    đúng khi ngân sách 0; icon riêng cho tranh chưa có thuyết minh; trợ lý dẫn đúng trang và biết trang Báo cáo, In
    nhãn, Thuyết minh; hai yêu cầu cùng lúc chỉ gọi AI một lần.
  - Test: `homography`, `limits`, `fields`, `accounts/apply`, `assistant/data`.
- [x] **P1.24** · _nhantrnh_ · **Test chập chờn, chi phí AI, lượt xem, hai admin cùng lưu** (đợt review 24/12/2026).
  - Test chập chờn: `sections` có 120 giây như các test dài khác; `rules-update` chờ bước chuyển trang tới 20 giây (mở
    lặp 100 lần, trang luôn chuyển đúng, chỉ chậm theo máy). CI giữ trace của mọi lần lỗi, cả khi chạy lại mới đạt, và
    có bảng "E2E report" cho nhóm test Supabase.
  - Chi phí AI: mọi lần gọi AI trên web cộng vào `ai_spend` (tháng, loại việc, số lần, số tiền; không có gì về tranh hay
    học sinh). Xem lại hay xoá tranh không làm mất số. Phần mất trước đây không lấy lại được.
  - Lượt xem: `/api/views` chỉ nhận từ trang của mình, tối đa 60 lượt/giờ mỗi tranh từ một địa chỉ mạng (băm, chỉ trong
    bộ nhớ). Chặn được bấm lặp, không chặn được người cố tình phá.
  - Hai admin cùng lưu lần đầu tour, thuyết minh hay bộ màu: người sau được báo tải lại, không ghi đè.
  - Chuyển tranh sang khu khác giữ khu học sinh xin trong bản sửa đang chờ.
  - Test: `spend`, `views/route`, `limits`, `rls.sql`, `rerun.sql`, hai phiên cùng lúc trong `scripts/test-db.mjs`.
- [x] **P1.23** · _nhantrnh_ · **Trang người xem** (đợt review 24/12/2026, nhóm 4 phần B).
  - Số trên nhãn: tranh ngoài tour xếp cũ trước, tranh mới duyệt nhận số cuối nên nhãn đã in giữ nguyên
    (`order.ts`). **Nhãn đã in của tranh ngoài tour phải in lại một lần.** Ẩn, hiện, gỡ tranh thì trang quản trị nhắc
    in lại.
  - Giao diện tiếng Anh: tìm được bằng tên khu, chất liệu, mô tả tiếng Anh; "Ẩn danh" hiện "Anonymous"; chữ chưa có
    bản dịch vẫn được đánh dấu là tiếng Việt (`<T enLang="vi">`).
  - Trên 1000 tranh: đọc theo trang (`readAll`, `listFiles`), không mất tranh thứ 1001. Proxy tra trạng thái theo mã
    (`public_artwork_statuses`), không dựng lại cả danh sách ở mỗi request.
  - Link có dấu chấm (`/artworks/<mã>.`, `/tour/2.0`) trả 404 thật; `/admin/…png` cũng qua bước kiểm tra quyền.
  - Thanh đầu trang vừa màn hình 320 px, cả khi đã đăng nhập (dưới 360 px chỉ hiện logo).
  - Phím ← → không chuyển tranh khi đang ở trình phát, thanh trượt hay hộp thoại.
  - Báo cáo tranh: 60 lần/giờ mỗi địa chỉ mạng (cả lớp dùng chung một địa chỉ), lời báo ghi đúng thời gian chờ.
  - "Tranh tương tự" đọc lỗi thì thử lại sau một phút, không ẩn cả mấy giờ; project chưa có tranh vẫn build được; bỏ bớt
    ảnh quá trình lúc đang phát không làm hỏng khung xem.
  - Test: `order`, `search`, `read-all`, `storage`, `limits`, `proxy`, `rls.sql`, e2e `language`, `not-found`, `report`.
- [x] **P1.22** · _nhantrnh_ · **Phòng 3D chịu được mạng yếu, tour nhóm theo đúng tranh** (đợt review 24/12/2026, nhóm 4
  phần A).
  - Ảnh hay mô hình tải lỗi: chỉ chỗ đó trống, tự thử lại hai lần (`load-boundary.tsx`). Trước đây cả phòng thành trang
    lỗi.
  - Tour nhóm: gửi mã tranh thay số thứ tự; người dẫn nghe xong trước thì người theo vẫn nghe hết; tự đi chỗ khác thì
    hiện "Đang xem riêng" và nút "Quay lại nhóm"; người dẫn mất kết nối thì thấy ngay; người dẫn tải lại trang nhiều lần
    vẫn theo được. Trang mở từ trước bản này phải tải lại mới vào nhóm được.
  - Bản thu của học sinh phát cả khi máy không có giọng đọc tiếng Việt; lời giới thiệu luôn nói chất liệu.
  - Cả lớp cùng vào phòng không gửi dồn vị trí; đổi phòng lúc mạng chậm không mất kết nối.
  - Mỗi phòng một mã riêng; biển cửa bộ sưu tập ghi đủ các phần; phòng 3D kết thúc ở điểm dừng cuối của tour, có lời
    dẫn hay không.
  - Phím tắt của trình duyệt dùng được; chọn khu bằng phím mũi tên chỉ sang khu dừng lại; con trỏ và lệnh đi cũ không
    theo sang phòng mới.
  - Test: `group`, `layout`, `collections`, `narration-script`, e2e `room-3d` (ảnh tải lỗi), `group-tour` (quay lại nhóm).
  - Phần B: P1.23.
- [x] **P1.21** · _nhantrnh_ · **Số liệu và báo cáo đúng** (đợt review 24/12/2026, nhóm 3 phần B).
  - Tranh nhập từ Drive (không có chủ) không còn tính là học sinh gửi, admin duyệt, ở số theo kỳ, theo tháng, theo
    trạng thái. Số "Tranh đang triển lãm" vẫn tính cả chúng.
  - Thời gian chờ duyệt ghi ngay trong nhật ký (`audit_log.waiting_since`): tranh gửi lại hay bị xoá không làm mất lần
    chờ trước. Lần duyệt cũ của tranh đã gửi lại hoặc đã xoá trước đó thì không khôi phục được.
  - Đóng báo cáo chỉ đóng những báo cáo có lúc mở trang (`admin_resolve_reports(…, seen_until)`); báo cáo mới còn mở.
  - Lưu được khu có tranh bìa đã bị ẩn, gỡ hay chuyển khu: khu bỏ tranh bìa đó.
  - Test: `rls.sql`, `rerun.sql`, `reports/actions.test.ts`, e2e `reviewing`, `sections`.
- [x] **P1.20** · _nhantrnh_ · **Màn hình quản trị** (đợt review 24/12/2026, nhóm 3 phần A).
  - Điện thoại và máy tính bảng có nút Đăng xuất ở thanh trên cùng (trước chỉ màn hình rộng có).
  - Excel xuất đúng kỳ đang chọn (`/api/admin/stats-xlsx?ky=7|30|90`), tên file ghi số ngày.
  - Sửa tour: Enter trong ô tên hay ô tìm không lưu nữa, chỉ nút "Lưu tour" lưu.
  - `?trang=N` quá cuối danh sách thì hiện trang cuối (`readPageOf`), ở `/admin/review` và `/admin/artworks`.
  - Ẩn, hiện, gỡ tranh: xác nhận còn ở đầu danh sách khi tranh đã rời danh sách.
  - Tóm tắt và trợ lý AI tính cả báo cáo, bản sửa, yêu cầu gỡ, giáo viên xin quyền. Danh sách nào không đọc được thì
    ghi "Chưa đọc được", không báo là hết việc.
  - Tìm tranh: chữ đúng 6 ký tự (vd. "Furina") không trùng mã nào thì tìm theo tên.
  - Duyệt hay hiện lại tranh của tài khoản đang khoá: báo rõ tranh chưa lên triển lãm.
  - Thuyết minh: lưu lỗi thì giữ giọng AI vừa tạo để lưu lại. Bản thu của học sinh hết link (10 phút) thì có báo.
  - Test: `paging`, `works/read`, `summary`, `data`, `narration/actions`, `stats-xlsx/route`, e2e `reviewing`.
  - Phần B: P1.21.
- [x] **P1.19** · _nhantrnh_ · **Giữ giọng học sinh, ảnh quá trình vẽ đúng** (đợt review 24/12/2026, nhóm 2 phần B).
  - Admin chỉ sửa chữ ở `/admin/narration` thì người xem vẫn nghe giọng học sinh. Trang sửa cho nghe bản thu đó; muốn
    bỏ thì bấm "Bỏ bản thu của học sinh" (`narrations.drops_own_audio`), lấy lại được. Tranh đã bị mất tiếng trước
    đây tự có lại.
  - Đổi hay căn lại ảnh tranh: ảnh quá trình được dò góc lại theo ảnh mới, cả ảnh đang thêm dở.
  - Màu ảnh quá trình chỉnh theo giấy trắng trong ảnh, không kéo bước vẽ dở tối đi theo tranh đã tô xong.
  - Ảnh quá trình của tranh rất dài không còn bị từ chối vì cạnh ngắn dưới 400 px.
  - Test: `narrations.test.ts`, `read.test.ts`, `homography.test.ts`, `check-image.test.ts`, `rls.sql`.
- [x] **P1.18** · _nhantrnh_ · **Không làm mất tranh và giọng của học sinh** (đợt review 24/12/2026, nhóm 2 phần A).
  - Đăng tranh từ hai tab: mỗi tab một tranh. Chỉ dùng lại bản bỏ dở của chính form đó, bản cũ hơn 3 giờ (link tải lên
    sống 2 giờ), hoặc bản cũ nhất khi đã có 10 bản.
  - Mất mạng đúng lúc gửi xong: bấm gửi lại thì hỏi lần trước đã tới chưa, không đăng thành hai tranh.
  - Gửi bản sửa hai lần, hay admin nhận bản sửa đúng lúc học sinh gửi bản khác: không xoá ảnh tranh đang dùng.
  - "Thu lại" mà micro không mở được: bản thu trước còn nguyên, có báo. Rời đi lúc đang thu: bỏ bản thu dở.
  - `/welcome` báo lỗi thì giữ lựa chọn "Giáo viên". AI sửa lời giới thiệu kiểm tra đồng ý quy định như khi đăng tranh.
  - Test: `actions.test.ts` (hai tab, gửi hai lần), `resend.test.ts`, e2e `posting`, `reviewing`.
  - Phần B: P1.19.
- [x] **P1.17** · _nhantrnh_ · **Gỡ là gỡ thật** (đợt review 24/12/2026, nhóm 1 phần B).
  - "Gỡ hẳn" xoá ngay mọi file của tranh: ảnh gốc, ảnh quá trình vẽ, bản thu âm, thuyết minh; tranh cũng rời tour, mất
    dữ liệu "Tranh tương tự" và bản sửa đang chờ. Học sinh tự xoá tranh cũng vậy; file chưa xoá được thì báo thật.
  - `artworks.files_due_at`: lịch `/api/clean-drafts` xoá thêm một lần sau 3 giờ, cho file lần đầu xoá hỏng hay tải
    lên muộn. Tranh gỡ trước việc này không có dấu đó nên ảnh gốc còn nguyên: xoá hay giữ là việc của người quản lý.
  - Khoá tài khoản xoá ảnh công khai của tranh đang trưng bày; mở khoá tạo lại đúng các ảnh đó trước rồi mới mở.
    Tài khoản đã khoá từ trước: mở khoá rồi khoá lại thì ảnh mới bị xoá.
  - Duyệt, hiện lại hay nhận bản sửa mà không ghi được thì xoá ảnh công khai vừa tạo.
  - Xoá ảnh công khai thì xoá luôn bản thu nhỏ trong cache của Vercel (`@vercel/functions`), không chờ hết 31 ngày.
  - Có cơ sở dữ liệu thì file ảnh mẫu `/artworks/<mã>.*` trả 404 (`src/proxy.ts`); chúng vẫn nằm trong repo công khai.
  - `restore:storage` không chép lại file của tranh đã gỡ, tài khoản đã xoá, ảnh công khai của tranh không trưng bày.
  - Test: `rls.sql`, unit test, e2e `reviewing` (khoá, mở khoá, gỡ hẳn rồi đếm file trong kho).
- [x] **P1.16** · _nhantrnh_ · **Giáo viên duyệt đúng cái đã xem** (đợt review 24/12/2026, nhóm 1 phần A).
  - Link tải ảnh, ảnh quá trình vẽ và bản thu âm khi đăng tranh không còn ghi đè được (`startSubmission` bỏ
    `upsert`): file đã qua kiểm tra thì học sinh không tráo được trong 2 giờ link còn hạn. Gửi lại thì xin link mới.
  - `artworks.edited_at` đổi mỗi lần học sinh gửi hay sửa; form duyệt gửi kèm giá trị trang đã hiện, `review_artwork()`
    từ chối (P0004) khi tranh đã đổi sau đó. Duyệt tên và lời giới thiệu (`admin_review_profile()`) cũng gửi kèm bản
    giáo viên đã đọc.
  - Khoá rồi mở khoá tài khoản đang chờ không còn thành xác nhận: `profiles.locked_from` giữ trạng thái trước khi
    khoá, "Xác nhận" và "Mở khoá" gửi kèm trạng thái trang đã hiện.
  - Test: `rls.sql` (ba hàm trên), unit test của `review` và `accounts`, e2e `posting` thử ghi lại bằng link cũ.
  - Phần B: P1.17.
- [x] **P1.15** · _nhantrnh_ · **Trang báo lỗi và header bảo mật.**
  - Đã làm (22/12/2026): trang hỏng thì báo lỗi song ngữ, có "Thử lại", trong khung của khu đang xem
    (`(site)/error.tsx`, `admin/error.tsx`; cả khung cũng hỏng thì `global-error.tsx`). Cơ sở dữ liệu không trả lời thì
    `src/proxy.ts` để trang tự mở: tranh đã cache vẫn xem được từ mã QR, trước đây ra lỗi 500 thô.
  - Trang trong `(site)` tự gọi `notFound()` dùng `(site)/not-found.tsx`, không còn hai lần header.
  - Header ở `next.config.ts`: không trang nào khác nhúng được trang này vào khung, `nosniff`, `Referrer-Policy`,
    micro chỉ cho chính trang (thu âm 3D.7). Chưa giới hạn script (CSP `script-src`): cần nonce mỗi lần tải, không đi
    cùng trang đã cache.
  - Test: `page-error.spec.ts`, `src/proxy.test.ts`. Đã thử trên bản build với Supabase bị tắt giữa chừng.

---

## Cơ sở dữ liệu (làm trước giai đoạn 2)

- [x] **DB.1. Tạo project Supabase**, lưu khóa vào `.env.local` và biến môi trường trên Vercel. Không commit khóa.
  Cần: D1.
  - Đã có (12/2026): project, khóa trong `.env.local`; D1 đã chốt (Mạnh giữ). Đặt khóa trên Vercel: cùng P1.9.
- [x] **DB.2. Viết `supabase/schema.sql`**. Nên chốt sơ đồ bảng cùng nhau trước khi viết. Sơ đồ và lý do:
  [DATABASE.md](DATABASE.md) (bảng `artworks` đang chờ duyệt, cho P2.4). Các bảng:
  - `profiles`: id (= tài khoản đăng nhập), tên hiển thị, ảnh đại diện, giới thiệu ngắn, vai trò (`student` / `admin`
    / `super_admin`, xem D5), trạng thái (chờ xác nhận / hoạt động / bị khóa) và lý do khóa.
  - `artworks`: mã 6 ký tự, chủ nhân, tên tranh, chủ đề, mô tả, thuyết minh, file âm thanh, ảnh, kích thước ảnh, trạng
    thái, lý do từ chối, thời gian tạo/duyệt.
  - `tours`, `tour_stops` (thứ tự điểm dừng); `reports` (báo cáo từ người xem); `artwork_views` (lượt xem, cho thống
    kê); `audit_log` (ai duyệt/ẩn/xóa gì, lúc nào).
  - Đã có (13/12/2026): `profiles`, `artworks`, `audit_log`, `artwork_checks` (P4.3), `artwork_views` (P3.9), `tours`
    (P3.6: điểm dừng là mảng JSON, không tách `tour_stops`, lý do ở DATABASE.md), `narrations` (P3.7), `reports` (P2.8).
- [x] **DB.3** · _nhantrnh_ · **Phân quyền ngay trong cơ sở dữ liệu (Row Level Security).** Cần: DB.2.
  - Người xem chỉ đọc tác phẩm đã duyệt. Học sinh chỉ thấy và sửa hồ sơ, tác phẩm của mình. Chỉ admin duyệt/ẩn/xóa tác
    phẩm, sửa tour, đổi vai trò, khóa tài khoản, đọc báo cáo và nhật ký.
  - Xong khi: có test chứng minh học sinh A không đọc/sửa được tác phẩm chờ duyệt của học sinh B.
  - Đã có (13/12/2026): RLS cho cả 7 bảng; học sinh chỉ đọc tranh của mình, không ghi thẳng vào bảng nào; mọi thay đổi
    của admin qua hàm kiểm tra lại `is_admin()`.
  - Test tự động (14/12/2026): `supabase/tests/rls.sql`, chạy bằng `npm run test:db` và trong CI (Postgres riêng). Kiểm
    khách, học sinh A với tranh chờ duyệt của học sinh B, tài khoản chờ xác nhận, admin bị khoá, admin và super admin
    trên cả 8 bảng, kho file và các hàm quản trị. Đã thử làm hỏng policy (học sinh đọc mọi tranh, tự đổi `role`): test
    báo lỗi đúng chỗ.
- [x] **DB.4. Kho ảnh (Supabase Storage).** Thiết kế và các luồng: [IMAGE-STORAGE.md](IMAGE-STORAGE.md). Cần: DB.1.
  - 3 kho: `originals` riêng tư (ảnh gốc, ảnh chờ duyệt; biết link cũng không mở được), `artworks` và `process` công
    khai (chỉ ảnh đã duyệt). Duyệt thì tạo ảnh WebP (2000 px cho trang, 1024 px cho phòng 3D) vào kho công khai; ẩn/gỡ
    thì xoá ảnh công khai.
  - Cơ sở dữ liệu chỉ lưu đường dẫn trong kho; `publicImageUrl()` tạo link. Google Drive chỉ để thầy cô gom tranh gốc,
    nhập sang kho bằng script (DB.6); web không đọc ảnh thẳng từ Drive.
  - Đã có (13/12/2026): kho `originals` (P2.4), `artworks` (P3.3), thêm kho `narrations` cho file thuyết minh (P3.7).
    Không làm kho `process`: ảnh quá trình vẽ nằm cạnh ảnh tranh trong `originals`, `artworks` (QV.4).
- [x] **DB.5** · _nhantrnh_ · **Chuyển `repository.ts` sang đọc Supabase**, giữ nguyên tên và tham số các hàm.
  Trang và API không cần sửa. Cần: DB.2, DB.3.
  - Phần đầu (13/12/2026, cùng P3.3): `repository.ts` gộp tranh trong `catalog.json` với tranh học sinh đã duyệt, đọc
    qua `list_public_artworks()` (khóa công khai, chỉ trả cột người xem được thấy; tranh ẩn/gỡ chỉ có mã và trạng thái)
    trong `src/lib/artworks/published.ts`. Còn: chuyển 37 tranh của catalog vào bảng (DB.6) rồi bỏ `catalog.json`.
  - Bước 1 (14/12/2026, cùng DB.6): mã nào có trong cơ sở dữ liệu thì bản trong đó thắng, kể cả khi admin đã ẩn;
    `catalog.json` chỉ dùng cho mã chưa chép (`src/lib/artworks/sources.ts`, có unit test). Proxy và bước tour hỏi cơ sở
    dữ liệu trước; Supabase lỗi thì mã của catalog vẫn mở được.
  - Xong (15/12/2026): một nguồn, không trộn. Có Supabase thì chỉ đọc cơ sở dữ liệu; không có (máy mới clone, e2e
    thường của CI) thì chỉ đọc triển lãm mẫu: `catalog.json` đổi tên `sample.json`, `catalog.ts` thành `sample.ts`,
    tour viết sẵn chuyển vào `sample.json` (`sources.ts`: `toCollection`). Chưa lưu tour thì trang và `/admin/tour`
    dùng tour của `sample.json` (điểm dừng không có trong cơ sở dữ liệu bị bỏ qua), nên deploy không làm trống `/tour`.
    `codes.ts` không còn giữ riêng 37 mã (đã nằm trong bảng). `import:supabase` lưu tour mẫu nếu project chưa có.
    Test: unit test `sources`, `tour/read`; e2e thường 37/37; luồng Supabase trên CI.
- [x] **DB.6** · _nhantrnh_ · **Nhập tác phẩm của P1.1 vào cơ sở dữ liệu** ([luồng
  nhập](IMAGE-STORAGE.md#luồng-nhập-tranh-có-sẵn-từ-google-drive)):
  đổi `import:drive` từ ghi `catalog.json` + `public/artworks/` sang ghi bảng `artworks` + Storage; giữ
  nguyên mã 6 ký tự đang có để QR đã in vẫn mở được. Cần: P1.1, DB.5.
  - Bước 1 (14/12/2026): `npm run import:supabase` (`scripts/import-catalog.mjs`) chép 37 tranh của `catalog.json` sang
    bảng `artworks` và kho ảnh, giữ mã; chạy lại bỏ qua mã đã có
    ([cách làm](IMAGE-STORAGE.md#chép-sang-supabase-db6-bước-1-npm-run-importsupabase)). Thêm cột `description_en`.
    `/admin/artworks` hiện tranh đã chép như tranh khác (người vẽ "Ẩn danh (nhập từ Drive)").
  - Test: job Supabase của CI chạy script hai lần (lần hai không chép gì) rồi luồng e2e `imported` (người xem nhận bản
    trong Supabase; admin ẩn → link hiện thông báo dù `catalog.json` ghi đã duyệt; hiện lại tạo ảnh từ ảnh gốc đã chép).
  - Trên project thật (15/12/2026): đã chép; `/gallery` bản thật có 37 tranh, ảnh lấy từ kho Supabase.
  - Bước 2 (21/12/2026, M12): `npm run import:drive` (`scripts/import-drive.mts`, logic trong
    `src/lib/artworks/drive-import.ts`) ghi thẳng dòng `artworks` đã duyệt và ảnh vào kho, tạo ảnh bằng hàm của luồng
    duyệt; không sửa `sample.json` hay `public/artworks/`
    ([cách làm](IMAGE-STORAGE.md#nhập-tranh-mới-từ-drive-db6-bước-2-npm-run-importdrive)). File đã nhập nhận ra nhờ
    dòng `audit_log` `import` (`drive:<id>`), không đổi schema; `-- --rotate <mã>=90` xoay ảnh tranh đã nhập.
    `sample.json` giữ làm bản mẫu cho máy không có Supabase và e2e; `import:supabase` vẫn chép nó vào project mới.
  - Test: unit test `drive-import.test.ts` (đọc thư mục, phân loại, mã giữ nguyên, chọn file cần nhập, thứ tự ghi và
    lỗi giữa chừng với Supabase giả, xoay ảnh). Đã chạy phần đọc Drive với thư mục thật: 38 ảnh, 37 tranh của
    `sample.json` và 1 file `ignored`, 0 tranh mới; 36/37 mã tính lại khớp (`n6c2go` là mã đặt tay). Không thêm bước
    CI: job Supabase không nên phụ thuộc vào thư mục Drive thật.
  - Cùng QV.4 (14/12/2026): lệnh chép mang theo ảnh quá trình vẽ của tranh trong catalog (`n6c2go`, 3 ảnh) như khi duyệt:
    `originals/catalog/{code}/process-k.jpg`, `artworks/{code}/v1/process-k.webp`, `process_steps`; bước kiểm cuối báo
    lỗi nếu số bước không khớp.
- [x] **DB.7** · _nhantrnh_ · **Sao lưu:** bật sao lưu tự động hoặc lịch xuất dữ liệu định kỳ; thử khôi phục một lần.
  - Đã làm (15/12/2026): gói Free không có bản sao lưu tải về, nên dùng workflow `.github/workflows/backup.yml`: 2 giờ
    sáng mỗi ngày `pg_dump` dữ liệu (`public`, `auth.users`, `auth.identities`), mã hoá gpg (repo công khai), lưu
    artifact 90 ngày ([cách khôi phục](DATABASE.md#sao-lưu-db7)). Đã thử cả vòng trên Postgres tạm.
  - Trên project thật (14/12/2026): đã có secret, chạy tay một lần thành công (artifact 8 KB).
  - File trong Storage: đã sao lưu mỗi đêm (M13, 17/12/2026).
  - Lỗi ở lần chạy 22/12/2026 (artifact dữ liệu gần nhất: 20/12): bước kiểm dùng `grep -q`, thoát ngay khi thấy bảng
    `artworks`, làm `gzip` vỡ ống khi phần còn lại của bản dump đủ lớn. Đã sửa (22/12/2026): `grep` đọc hết.
  - Chạy theo lịch mà lỗi thì workflow tự mở issue "Sao lưu hằng đêm bị lỗi", hoặc thêm vào issue đang mở (22/12/2026).
  - Đã thử khôi phục cả dữ liệu lẫn file vào project trống (M6, 23/12/2026): số dòng và số file khớp project thật.
- [ ] **DB.8. Không để project ngủ:** gói miễn phí tự tạm dừng sau 7 ngày không ai truy cập, làm mã QR đã in không mở
  được. Nâng gói Pro trong thời gian triển lãm hoặc đặt lịch gọi định kỳ.
  - Đã có (13/12/2026): `vercel.json` đặt lịch Vercel gọi `/api/keep-alive` mỗi ngày (một truy vấn nhỏ
    `get_public_profile` với mã rỗng; chỉ nhận lời gọi có `CRON_SECRET`). Đã thử truy vấn trên project thật.
  - Đã deploy (15/12/2026); lịch chạy thật trả 200, `CRON_SECRET` đã đặt (M7, [hướng dẫn](DEPLOY-VERCEL.md)).
- [x] **DB.9** · _nhantrnh_ · **Dọn tranh bỏ dở:** tranh `pending` mà sau 24 giờ vẫn chưa có ảnh (`original_path`
  trống: học sinh tắt máy giữa lúc tải lên) thì xoá, bằng `pg_cron` của Supabase (phải bật trong Dashboard) hoặc Vercel
  Cron. Chưa gấp: tranh bỏ dở không hiện ở đâu và không có file trong kho. Cần: P2.4.
  - Đã làm (13/12/2026) bằng Vercel Cron: `/api/clean-drafts` chạy mỗi ngày (`vercel.json`), xoá file sót trong
    `originals/<chủ>/<mã tranh>` rồi xoá dòng, tối đa 200 tranh mỗi lần; kiểm lại điều kiện lúc xoá nên tranh vừa tải
    xong ảnh vẫn giữ. Cần `SUPABASE_SECRET_KEY` và `CRON_SECRET`
    trên Vercel; chỉ chạy trên bản Production.

- [x] **DB.10** · _nhantrnh_ · **Cập nhật schema tự động:** không phải dán `schema.sql` vào SQL Editor sau mỗi thay đổi.
  - Đã làm (14/12/2026): workflow `.github/workflows/schema.yml` chạy sau khi CI trên `main` xanh (hoặc bấm tay ở
    Actions → Database schema): chạy cả `schema.sql` lên project thật trong một transaction (lỗi thì database giữ
    nguyên), bỏ qua nếu project đã có đúng bản này (sha256 lưu ở comment của bảng `profiles`), chỉ chạy commit mới nhất
    của `main`. Đã thử trên Postgres tạm: chạy lần đầu, lần hai bỏ qua, file lỗi giữa chừng thì không đổi gì.
  - **Cần làm (Mạnh, một lần):** Supabase → Connect → **Session pooler**, chép chuỗi kết nối (thay mật khẩu database),
    thêm vào GitHub: Settings → Secrets and variables → Actions → `SUPABASE_DB_URL`; rồi Actions → Database schema →
    Run workflow. Chưa có secret thì workflow chỉ ghi nhắc, không đỏ.
  - Lưu ý: Vercel deploy cùng lúc nên có thể có một hai phút code mới chạy trên schema cũ. Đổi tên hay xoá cột thì làm
    hai bước (thêm cái mới, deploy, rồi mới bỏ cái cũ).

- [x] **DB.11** · _nhantrnh_ · **Khu trưng bày do admin quản lý:** danh sách khu (anime, manga, game, chân dung) đang
  viết cứng trong code; nhóm còn bàn danh sách mới (có thể thêm danh nhân, fanart, original character). Admin thêm, sửa,
  xếp, ngừng nhận, chuyển tranh, xoá khu trên web, không sửa code. Ba bước, mỗi bước một PR, bước sau chỉ merge khi
  schema của bước trước đã lên project thật:
  - Bước 1 (schema): bảng `themes` (4 khu đầu), `artworks.theme` và `artwork_edits.theme` thành khoá ngoại tới khu,
    lệnh khôi phục sao lưu mới ([DATABASE.md](DATABASE.md#khu-trưng-bày-db11)). Code chưa đổi.
  - Bước 2: code đọc danh sách khu từ bảng (hoặc `sample.json` khi không có Supabase) thay cho danh sách cố định.
    Đã làm (19/12/2026): `listSections()` trong repository; mỗi tranh mang tên, chữ cái mã phòng, bộ màu của khu; bộ
    lọc, trang chủ, form đăng/sửa, thống kê, gợi ý AI (mô tả khu làm gợi ý), phòng 3D (tên phòng hai thứ tiếng) đọc
    danh sách. Đăng tranh chỉ chọn được khu đang nhận; học sinh sửa tranh giữ được khu cũ đã đóng; admin chọn mọi khu.
    Thứ tự phòng 3D vẫn theo tour. Gợi ý AI đổi sang mô tả tiếng Việt của khu: cần chạy lại `npm run ai:eval` (P4.4).
  - Bước 3: trang `/admin/themes` và các hàm ghi (lưu cả danh sách, chuyển tranh sang khu khác, xoá khu trống).
    Đã làm (19/12/2026): sửa tên Việt/Anh, mô tả, chữ cái, bộ màu (xem trước màu), nhận tranh hay không, thứ tự; thêm
    khu (id, chữ cái tự sinh từ tên); lưu một lần, có người khác lưu trước thì báo tải lại. Chuyển tranh và xoá khu
    trống làm ngay sau khi xác nhận. Ba hàm `admin_save_themes`, `admin_move_theme_works`, `admin_delete_theme` ghi
    `audit_log` ([DATABASE.md](DATABASE.md#khu-trưng-bày-db11)); e2e `sections`.
- [x] **DB.12** · _nhantrnh_ · **Khu trưng bày đầy đủ:** nhiều bộ màu hơn, admin tự tạo bộ màu, giới thiệu và ảnh đại
  diện của khu, quản lý tranh theo khu. Đã làm (20/12/2026): bảng `palettes` (10 bộ có sẵn trong code, admin tạo thêm;
  `themes.palette` là khoá ngoại), cột `intro`, `intro_en`, `cover_code`, `cover_path` của `themes`, kho `sections`, bốn
  hàm ghi `admin_save_theme`, `admin_move_works`, `admin_save_palette`, `admin_delete_palette`
  ([DATABASE.md](DATABASE.md#bộ-màu-giới-thiệu-ảnh-đại-diện-db12)). `/admin/themes` thành danh sách gọn (thứ tự, thêm,
  xoá khu) và phần bộ màu (tạo từ 3 màu, các màu còn lại tự suy ra, hoặc chỉnh cả 11 màu; chữ tên khu phải đủ tương
  phản); `/admin/themes/[id]` sửa mọi thông tin của một khu, chọn ảnh (tranh của khu hoặc ảnh tải lên), chọn nhiều tranh
  chuyển khu, thêm tranh từ khu khác. Trang chủ hiện ảnh và giới thiệu của từng khu, `/gallery` lọc theo khu thì hiện
  giới thiệu, phòng 3D dùng cả bộ màu tự tạo. Trước khi schema lên project thật, trang công khai đọc 10 bộ có sẵn và cột
  cũ. e2e `browse`, `sections`.
---

## Giai đoạn 2: Tài khoản học sinh, đăng tranh chờ duyệt

- [x] **P2.1. Đăng nhập bằng Google** (Supabase Auth): nút đăng nhập, phiên đăng nhập, bước chọn tên hiển thị và đồng
  ý quy định ở lần đầu. Cần: D5, DB.1.
  - Xong khi: đăng nhập, đăng xuất được; không lưu mật khẩu nào trên hệ thống.
  - Đã có: `/login`, `/auth/callback`, `/welcome` (quy định tạm, P2.2 thay), `/account` (trạng thái, đăng xuất), nút tài
    khoản trên header; `src/proxy.ts` chỉ làm mới phiên khi có cookie `sb-` (khách xem tranh không tốn lượt gọi
    Supabase); kiểm tra đăng nhập ở `src/lib/auth/session.ts`. Học sinh chỉ ghi được tên và phiên bản quy định trong
    `profiles`, không tự đổi vai trò/trạng thái.
  - Đã thử (12/12/2026): đăng nhập → chọn tên, đồng ý quy định → "Chờ giáo viên xác nhận" → đăng xuất → đăng nhập lại
    không qua bước chào mừng; người chưa đăng nhập đọc/ghi `profiles` bị từ chối.
  - Còn: thêm địa chỉ Vercel vào Redirect URLs của Supabase khi deploy (P1.9); thử trên điện thoại thật (P1.10).
- [ ] **P2.2. Trang quy định sử dụng và bảo vệ trẻ em:** thông tin nào được hiển thị, nội dung nào bị cấm, cách báo
  cáo, cách xin xóa dữ liệu.
  - Đã có bản nháp `/rules` (`src/lib/auth/rules.ts`, phiên bản `2026-12-12-draft`), có phần "Dành cho phụ huynh";
    link từ footer, `/welcome` (tóm tắt 5 dòng), `/login`, `/account`; có trong sitemap; luồng e2e `rules`. `/account`
    hiện lý do khi tài khoản bị khoá (`status_note`); `schema.sql` thêm vai trò `super_admin` và cột `status_note`.
  - Còn: giáo viên duyệt nội dung (rồi đặt `RULES_DRAFT = false`, bỏ `-draft` khỏi `RULES_VERSION`); điền
    `CONTACT_EMAIL` khi có tài khoản `super_admin`; soạn mẫu giấy đồng ý của phụ huynh từ trang này.
  - Đồng ý lại khi quy định đổi: đã làm (20/12/2026). `RULES_VERSION` khác bản trong hồ sơ thì học sinh thấy thông
    báo dưới các tab của `/account`; trang đăng tranh, hồ sơ chuyển sang `/rules/accept` (điểm mới trong
    `RULES_CHANGES`, link toàn bộ quy định, ô đồng ý), đồng ý xong quay lại; trang sửa tranh ẩn form nhưng vẫn huỷ
    được bản sửa; máy chủ chặn gửi tranh, sửa tranh, AI gợi ý, đổi hồ sơ (`postingRefusal`, `updateProfile`). Vẫn xem,
    xoá, xin gỡ tranh được. Admin không bị hỏi. `accept_rules()` ghi phiên bản, giờ và `audit_log`. e2e
    `rules-update`. Đồng ý trên trang là của học sinh, không thay giấy đồng ý của phụ huynh (M10).
- [x] **P2.3** · _PhanDucManh0503_ · **Hồ sơ cá nhân.** Cần: P2.1.
  - Sửa tên hiển thị, ảnh đại diện, giới thiệu ngắn. Trang công khai chỉ hiện các thông tin này và tác phẩm đã duyệt;
    không hiện email, lớp, trường, số điện thoại.
  - Đã chốt (12/12/2026):
    - **Ảnh đại diện** chọn từ bộ có sẵn (12 con vật × 6 màu, `src/lib/profile/fields.ts`), không tải ảnh lên: không
      có ảnh mặt trẻ em, không cần duyệt, không cần kho ảnh. Để sau P2.4: dùng một tranh đã duyệt của chính mình.
    - **Tên và giới thiệu** sửa xong thì chờ giáo viên duyệt (`pending_display_name`, `pending_bio`), trang công khai
      giữ bản cũ; bộ lọc chặn ngay số điện thoại, email, đường link. Học sinh không còn quyền ghi thẳng `display_name`.
    - **Trang công khai** `/artists/<mã 6 ký tự>`: chỉ đọc qua `get_public_profile()` (tên, hình, giới thiệu; không trả
      id), chỉ tài khoản `active`; mã sai, tài khoản chờ xác nhận hoặc bị khoá đều 404. Không vào sitemap, `noindex`:
      trang của trẻ em, người xem tìm tới qua tranh.
    - **Tranh trên hồ sơ:** `listArtworksByArtist(publicCode)` trong `repository.ts`, tạm trả rỗng; P2.4/DB.5 làm cho
      nó trả tranh thật.
  - Giáo viên duyệt bản sửa ở `/admin/accounts`, mục "Đổi tên, giới thiệu" (P3.5). Cách cũ trong SQL Editor, thay
    `<mã>` bằng mã hồ sơ:
    - Duyệt: `update public.profiles set display_name = coalesce(pending_display_name, display_name), bio = case when pending_bio is null then bio else nullif(pending_bio, '') end, pending_display_name = null, pending_bio = null where public_code = '<mã>';`
    - Từ chối: `update public.profiles set pending_display_name = null, pending_bio = null where public_code = '<mã>';`
    - Xem các bản đang chờ: `select public_code, display_name, pending_display_name, bio, pending_bio from public.profiles where pending_display_name is not null or pending_bio is not null;`
  - Trước khi trang quy định thôi là bản nháp (P2.2): phải có bước bắt đồng ý lại khi `RULES_VERSION` đổi, vì P2.3 đã
    công khai thêm hình đại diện và giới thiệu.
- [x] **P2.4** · _PhanDucManh0503_ · **Đăng tranh.** Cần: P2.1, DB.4.
  - Làm luôn phần P2.4 cần của việc khác: bảng `artworks` (DB.2, theo [DATABASE.md](DATABASE.md) sau khi được duyệt),
    quyền đọc tranh của chính mình (DB.3), kho `originals` và link tải lên (DB.4), giới hạn 10 tranh/ngày/tài khoản
    trong `src/lib/limits.ts` (một phần P2.9; chỉ đếm tranh đã tải ảnh xong). Tranh bỏ dở: DB.9.
  - Form `/account/artworks/new` (chỉ tài khoản `active`): ảnh nén trên máy (`browser-image-compression`), tên tranh,
    chủ đề, giới thiệu và "Nhân vật từ" (không bắt buộc), ô bắt buộc "Em là người vẽ bức tranh này và đồng ý chia sẻ".
  - Máy chủ (`src/lib/artworks/actions.ts`): kiểm lại bằng Zod, tạo tranh `pending` với mã 6 ký tự mới (tránh cả 37 mã
    trong `catalog.json`) + link tải lên kho riêng tư, rồi mở ảnh bằng `sharp` để kiểm tra. Ảnh: JPG/PNG/WebP, ≤ 10 MB,
    cạnh dài ≤ 3000 px, cạnh ngắn ≥ 400 px. Khoá bí mật chỉ ở `src/lib/supabase/admin.ts`. Lỗi ghi log (`[submit] …`),
    học sinh chỉ thấy "Chưa gửi được". Chưa gọi AI (`src/lib/ai`): chờ D6 và trang quy định (P4.2, P4.3).
  - Xong khi: gửi xong, tác phẩm ở trạng thái chờ duyệt và chưa xuất hiện ở trang công khai.
  - Đã thử (13/12/2026): gửi tranh → `pending`, có ảnh gốc trong `originals`; `/artworks/<mã>` trả 404, `/gallery`
    không có tranh; khoá công khai không đọc được bảng `artworks` và kho `originals`.
- [x] **P2.5. Trang "Tác phẩm của tôi":** xem trạng thái (chờ duyệt / đã duyệt / cần sửa / bị từ chối, kèm lý do).
  Cần: P2.4.
  - Đã làm: `/account/artworks`: ảnh nhỏ, tên, khu, ngày gửi, mã, trạng thái, lời nhắn của giáo viên (`review_note`),
    link "Xem trong triển lãm" khi đã duyệt. Đọc bằng `listMyArtworks()` qua phiên của học sinh (RLS), không cache. Ảnh
    nhỏ `thumb.webp` (480 px) tạo lúc gửi, xem bằng link tạm 1 giờ do máy chủ ký; kho `originals` vẫn đóng với học
    sinh. Tranh gửi trước P2.5 hiện "Chưa có ảnh xem trước". Đã thử 13/12/2026.
- [x] **P2.6** · _PhanDucManh0503_ · **Sửa thông tin tác phẩm:** mã và QR giữ nguyên; sửa tác phẩm đã duyệt thì quay
  lại chờ duyệt. Cần: P2.5.
  - Chốt (13/12/2026): P2.6 làm tranh `pending` (sửa, vẫn chờ duyệt, giữ chỗ trong hàng chờ) và `changes_requested`
    (sửa rồi gửi lại: thành `pending`, `submitted_at` = lúc gửi lại, tính vào 10 tranh/ngày, `review_note` giữ tới lần
    duyệt sau). Tranh đã duyệt tách sang P2.11, vì quay về chờ duyệt thì tranh biến khỏi triển lãm và QR đã in báo không
    tìm thấy. `rejected`, `hidden`, `removed` không sửa được.
  - Đã làm: `/account/artworks/<mã>/edit`, `src/lib/artworks/edit-actions.ts`, quy tắc trong `editing.ts`. Ảnh mới không
    bắt buộc; có thì lưu tên mới (`original-<ngẫu nhiên>`), kiểm bằng `sharp`, lưu xong mới xoá ảnh cũ. Chỉ lưu khi
    tranh vẫn ở trạng thái học sinh đã thấy (giáo viên duyệt cùng lúc thì học sinh được báo). Mã sai định dạng trả 404
    qua `src/proxy.ts`. Đã thử (13/12/2026) cả hai trạng thái, kèm ảnh mới và mã không phải của mình.
- [x] **P2.7** · _PhanDucManh0503_ · **Yêu cầu xóa tác phẩm:** nút gửi yêu cầu và lưu yêu cầu (admin xử lý ở P3.4).
  Cần: P2.5.
  - Ghi chú (13/12/2026): nút ở `/account/artworks`; lưu bằng bảng hoặc cột mới trong `schema.sql` và một hàm
    `security definer` chỉ cho chủ tranh gửi. Chốt tên bảng/cột và hàm đọc danh sách với nhantrnh, người làm phần admin
    (mục "Yêu cầu xoá" ở `/admin/artworks`, dùng lại "Gỡ hẳn" `admin_set_artwork_status`). Việc này đang chặn phần còn
    lại của P3.4.
  - Đã làm: cột `artworks.removal_requested_at`, hàm `request_artwork_removal(work_code, cancel)` (`security definer`,
    chỉ chủ tranh, ghi `audit_log` `request_removal` / `cancel_removal`). **Danh sách cho admin:** `artworks` có
    `removal_requested_at is not null` và `status in ('approved', 'hidden')`, cũ nhất trước; admin đọc thẳng được
    (policy "admins read"), gỡ bằng "Gỡ hẳn". Tranh chưa từng trưng bày (`pending`, `changes_requested`, `rejected`):
    học sinh tự xoá ngay (dòng + file, `audit_log` `delete_own_work`, mã ở `note`), vì không có link hay QR nào trỏ tới
    và "Gỡ hẳn" chỉ nhận tranh đã duyệt hoặc đang ẩn. Không hỏi lý do; tài khoản bị khoá vẫn làm được; nút ở "Tác phẩm
    của tôi", hỏi lại một lần.
  - Đã thử (13/12/2026): xoá tranh chờ duyệt → mất dòng, thư mục `originals`, có `delete_own_work`; tranh đã duyệt →
    yêu cầu, huỷ, yêu cầu lại ghi đúng, tranh vẫn trưng bày tới khi admin gỡ; chưa đăng nhập gọi hàm bị từ chối.
- [x] **P2.8** · _PhanDucManh0503_ · **Báo cáo nội dung:** nút "Báo cáo" trên trang tác phẩm, lưu vào bảng `reports`.
  - Ghi chú (13/12/2026): lý do chọn trong danh sách cố định (không cho gõ chữ tự do, như phòng 3D). Chốt các cột
    với nhantrnh, người làm P3.8.
  - Đã làm: nút "Báo cáo" (song ngữ) dưới tranh trên `/artworks/<mã>`, hộp thoại chọn 1 trong 5 lý do
    (`src/lib/reports/reasons.ts`: lộ thông tin cá nhân, không phải tranh tự vẽ, bạo lực/phản cảm, chế giễu/bắt nạt,
    khác), không có ô gõ chữ, không cần đăng nhập. **Bảng `reports`:** `id`, `code` (không phải khoá ngoại, vì 37
    tranh còn ở `catalog.json`), `reason`, `count`, `first_at`, `last_at`, `status` (`open` / `resolved`),
    `resolved_at`, `resolved_by`. Mỗi cặp (mã, lý do) đang `open` chỉ có một dòng, báo lại thì `count` + 1: không lưu
    gì về người gửi và bảng không phình khi bị spam. Admin đọc thẳng (policy "admins read"); đánh dấu đã xử lý (P3.8)
    cần một hàm `security definer` bên admin, để nhantrnh viết. Ghi bằng `report_artwork(work_code, reason)`, chỉ
    `service_role` gọi được, qua Server Action `src/lib/reports/actions.ts` (chỉ tranh đang trưng bày). Trang quy định
    mục "bao-cao" nói tới nút này.
  - Đã thử (13/12/2026): báo cáo lưu đúng, báo lại cùng lý do gộp thành `count` + 1, khoá công khai không gọi được
    hàm ghi.
- [x] **P2.9. Chống spam:** giới hạn số lần đăng tranh (vd. 10/ngày/tài khoản) và số lần gửi báo cáo; viết thành hàm
  dùng chung cho P2.4 và P2.8.
  - Ghi chú (13/12/2026): phần đăng tranh đã có (`checkSubmissionLimit` trong `src/lib/limits.ts`); mở rộng file này
    cho báo cáo. Người báo cáo có thể chưa đăng nhập, nên cần giới hạn không dựa vào tài khoản.
  - Đã làm: `checkReportLimit()` trong `src/lib/limits.ts`, 60 báo cáo/giờ cho mỗi địa chỉ mạng (10 trước P1.23), đếm trong bộ nhớ máy
    chủ bằng mã băm của địa chỉ (không ghi ra đâu, quên khi khởi động lại; trên Vercel mỗi bản chạy đếm riêng). Chặn
    chính nằm ở bảng: báo lại chỉ tăng `count`. Trình duyệt nhớ tranh đã báo (localStorage) để không gửi lại. Đăng
    tranh: 10 tranh/24 giờ/tài khoản (P2.4).
- [x] **P2.10** · _nhantrnh_ · **Test Playwright:** đăng nhập → đăng tranh → thấy trạng thái chờ duyệt → người xem không
  thấy tranh đó. Cần: P2.4.
  - Đã làm (14/12/2026): `e2e/posting.spec.ts` (luồng `posting`), chạy trong job CI "Posting and reviewing with
    Supabase" với Supabase tạm (`supabase start`), không chạm project thật. Tạo học sinh đã xác nhận, đăng nhập bằng mật khẩu, chọn ảnh, căn
    ảnh (P2.12), gửi; kiểm bảng `artworks` (`pending`, ảnh JPEG đã lưu), "Tác phẩm của tôi" hiện "Chờ duyệt", khách mở
    `/artworks/<mã>` bị 404 và `/gallery` không có tranh. Cách dựng: [TESTING.md](TESTING.md).
- [x] **P2.11** · _nhantrnh_ · **Sửa tranh đã duyệt:** bản đang trưng bày giữ nguyên (QR đã in vẫn mở được) tới khi
  admin duyệt phần sửa, giống tên và giới thiệu ở P2.3. Cần: P2.6.
  - Đã làm (14/12/2026): bảng `artwork_edits`, hàm `review_artwork_edit()` và `admin_list_edits()`
    ([DATABASE.md](DATABASE.md#sửa-tranh-đang-trưng-bày-p211)). Học sinh sửa tranh đã duyệt ở cùng form P2.6 (nút "Gửi
    bản sửa"); form mở từ bản sửa gửi gần nhất; "Tác phẩm của tôi" hiện "Bản sửa đang chờ" hoặc lời nhắn khi không
    được nhận. Admin duyệt ở mục "Bản sửa tranh đang trưng bày" trên `/admin` (bảng Trước/Sau, ảnh đang hiện và ảnh
    mới), có dòng trong "Việc cần làm". Nhận: thông tin và ảnh mới (`v{n+1}`) lên triển lãm, ảnh cũ bị xoá; không nhận:
    bắt buộc lời nhắn, tranh giữ nguyên. Tách "Yêu cầu sửa" khỏi bản sửa: không cần, vì bản cũ vẫn trưng bày và học
    sinh gửi lại lúc nào cũng được.
  - Test: `npm run test:db` (đọc, ghi, nhận, không nhận, bản bị thay, tranh đã ẩn); unit test `src/lib/admin/edits/`;
    e2e `reviewing` (học sinh sửa tên → người xem vẫn thấy tên cũ → admin duyệt → tên mới).
  - **Cần làm trên Supabase:** chạy lại `supabase/schema.sql`. Chưa chạy thì mục bản sửa trên `/admin` trống và học
    sinh gửi bản sửa bị báo lỗi.
  - Học sinh tự huỷ bản sửa đang chờ (14/12/2026): nút "Huỷ bản sửa" ở trang sửa tranh (`cancelEdit`), hỏi lại một
    lần; xoá dòng `artwork_edits` đúng bản học sinh thấy (theo `submitted_at`) và ảnh mới của nó; form quay về bản đang
    trưng bày. e2e `reviewing`: gửi, huỷ, gửi lại.
  - AI xem ảnh mới của bản sửa (14/12/2026): bản sửa có ảnh mới trên `/admin` có ô AI như tranh chờ duyệt (P4.3), xem
    ảnh mới với tên và giới thiệu của bản sửa; lưu ở `artwork_checks` cho đúng ảnh đó. Giới hạn riêng mỗi bản sửa (2
    lần/ngày), nên học sinh gửi ảnh mới liên tục không tốn thêm. Test: unit test `src/lib/admin/review/ai.test.ts`,
    `test:db` (lưu được cho ảnh mới của bản sửa, không cho ảnh đang trưng bày hay bản sửa giữ ảnh). CI không có khoá
    AI nên e2e không xem phần này; chưa thử với khoá AI thật.
  - Chưa có: bản sửa của tranh đang trưng bày chưa đổi được ảnh quá trình vẽ và bản thu âm (form ghi rõ).
- [x] **P2.12** · _nhantrnh_ · **Căn ảnh trước khi gửi.** Ảnh chụp tranh thường nghiêng, méo phối cảnh hoặc thừa mép
  bàn. Cần: P2.4.
  - Đã làm (14/12/2026): nút "Căn ảnh" dưới ảnh vừa chọn trong form đăng và sửa tranh (`straighten.tsx` trong
    `src/app/account/artworks/`). Tự tìm 4 góc tờ giấy (vùng sáng lớn nhất theo ngưỡng Otsu), em kéo chỉnh 4 chấm
    (chuột, cảm ứng, phím mũi tên), xoay 90°, chọn khung: theo tờ giấy, khổ A dọc/ngang, vuông, 3:4, 4:3; phần trong 4
    chấm được nắn thẳng và kéo vừa khung. Tuỳ chọn làm trắng giấy (đều sáng theo vùng, bỏ ám vàng). Xem trước ngay khi
    kéo; "Dùng ảnh đã căn" thay file trong ô ảnh (JPEG, cạnh dài ≤ 3000 px), "Dùng ảnh gốc" để quay lại. Chạy hết trên
    máy, không gửi gì thêm. Phần tính toán: `src/lib/process/straighten.ts` (có unit test), nắn ảnh dùng lại
    `homography.ts`.

---

## Giai đoạn 3: Khu quản trị

Chung cho các việc đã làm ở P3 và P4.3: mỗi thao tác là một hàm trong `supabase/schema.sql` kiểm tra người gọi và ghi
`audit_log` cùng lúc. Đã thử SQL trên Postgres 16 chạy tạm;
unit test trong `src/lib/admin/`, e2e `e2e/admin.spec.ts`. **Chưa thử với tài khoản thật: cần chạy lại
`supabase/schema.sql` trên Supabase** (xem P3.3).

- [x] **P3.1** · _nhantrnh_ · **Bảo vệ khu `/admin`:** chỉ tài khoản có vai trò `admin` hoặc `super_admin` vào được;
  kiểm tra ở cả máy chủ và cơ sở dữ liệu, không chỉ ẩn nút trên giao diện. Nên làm đầu tiên trong giai đoạn này.
  - Xong khi: tài khoản học sinh gọi thẳng API quản trị cũng bị từ chối.
  - Đã làm (13/12/2026): trang và Server Action kiểm tra bằng `src/lib/admin/access.ts` (người khác thấy 404, chưa đăng
    nhập thì sang trang đăng nhập); cơ sở dữ liệu kiểm lại bằng `is_admin()` (admin đọc mọi hồ sơ, tranh, ảnh gốc, ghi
    kho ảnh công khai; chỉ admin gọi được `review_artwork()`). Admin thao tác bằng phiên của chính họ,
    không dùng khóa bí mật. Đã thử: học sinh và admin bị khóa gọi `review_artwork()` đều bị từ chối; học sinh không đọc
    được tranh hay ảnh gốc của người khác; người xem không đọc được bảng nào.
- [x] **P3.2** · _nhantrnh_ · **Trang tổng quan:** số tài khoản, số tác phẩm, số đang chờ duyệt, báo cáo chưa xử lý.
  Cần: P3.1.
  - Đã làm (13/12/2026): đầu trang `/admin` có số tranh chờ duyệt, tranh đang triển lãm, tài khoản, tài khoản chờ xác
    nhận, tranh chờ học sinh sửa. Còn: báo cáo chưa xử lý, khi có bảng `reports` (P2.8).
- [x] **P3.3** · _nhantrnh_ · **Hàng chờ duyệt.** Cần: P3.1.
  - Xem ảnh lớn và thông tin; ba nút Duyệt / Yêu cầu sửa (kèm lời nhắn) / Từ chối (kèm lý do).
  - Duyệt thì tạo ảnh công khai từ bản gốc, ghi `audit_log`, cập nhật trang công khai ngay (`updateTag("artworks")`
    trong Server Action). Luồng chi tiết: [IMAGE-STORAGE.md](IMAGE-STORAGE.md#luồng-admin-duyệt-tranh).
  - Đã làm (13/12/2026): `/admin` liệt kê tranh đã tải ảnh xong, cũ nhất trước; ảnh gốc mở bằng link 10 phút. Duyệt tạo
    `display.webp` 2000 px, `texture.webp` 1024 px, `share.jpg` 1200×630 vào kho `artworks` (`<mã>/v<n>/`), rồi
    `review_artwork()` đổi trạng thái và ghi `audit_log` trong một bước (bấm hai lần hay hai admin cùng bấm thì chỉ một
    lần có hiệu lực). Yêu cầu sửa và từ chối bắt buộc lời nhắn (≤ 300 ký tự). Tranh đã duyệt hiện ngay ở triển lãm,
    phòng 3D, trang tác phẩm, trang hồ sơ (DB.5, phần đầu).
  - **Cần làm trên Supabase trước khi dùng:** chạy lại `supabase/schema.sql` (thêm `is_admin`, `audit_log`,
    `review_artwork`, `list_public_artworks`, kho `artworks`); cấp quyền admin như ở D5. Thiếu các hàm này thì trang
    vẫn chạy như cũ (log ghi "list_public_artworks() is missing").
  - Khi thử với admin thật: xem ảnh trong phòng 3D có hiện không (ảnh ở tên miền Supabase, cần CORS; kho công khai của
    Supabase cho phép mặc định).
- [x] **P3.4** · _nhantrnh_ · **Quản lý tác phẩm:** tìm, sửa, ẩn, hiện lại, gỡ, xử lý yêu cầu xóa; mọi thao tác ghi
  `audit_log`. Cần: P3.1.
  - Đã làm (13/12/2026): `/admin/artworks`, nhóm theo trạng thái, tìm theo mã hoặc tên. Sửa thông tin (kiểm như form
    đăng tranh), Ẩn (lý do không bắt buộc), Hiện lại, Gỡ hẳn (phải đánh dấu ô xác nhận; gỡ rồi không hiện lại được):
    `admin_edit_artwork`, `admin_set_artwork_status`. Ẩn và gỡ xoá ảnh công khai (link và QR hiện "không còn trưng bày"
    / "đã gỡ"); hiện lại tạo ảnh từ ảnh gốc với số phiên bản mới, nên không còn ảnh cũ trong bộ nhớ đệm. Mã giữ nguyên.
  - Đã thử: học sinh bị từ chối; ẩn hai lần, hiện lại tranh không có ảnh gốc, sửa hay hiện lại tranh đã gỡ đều bị từ
    chối; người xem chỉ thấy mã và trạng thái của tranh đã gỡ.
  - Yêu cầu xoá (P2.7): mục "Học sinh xin gỡ" ở `/admin/artworks?trang_thai=xin_go`, xin sớm nhất trước, "Gỡ hẳn" mở
    sẵn kèm lời nhắn sửa được; báo ở "Việc cần làm" của `/admin` và `/admin/stats`. Chưa thử với yêu cầu thật.
  - Còn: 37 tranh nhập từ Google Drive vẫn sửa trong `catalog.json` tới DB.6.
- [x] **P3.5** · _nhantrnh_ · **Quản lý tài khoản:** xem danh sách, xác nhận tài khoản chờ, đổi tên hiển thị, khóa/mở
  khóa kèm lý do, cấp/thu quyền admin. Xóa tài khoản phải xác nhận 2 bước. Cần: P3.1.
  - Chỉ `super_admin` cấp/thu quyền `admin` và đụng được tới tài khoản admin; kiểm tra trong một hàm của cơ sở dữ liệu
    (vd. `set_role`), không chỉ ẩn nút. Mọi lần đổi quyền ghi `audit_log`.
  - Đã làm (13/12/2026): `/admin/accounts`. Mỗi tài khoản có tên và email Google (chỉ admin thấy, để đối chiếu danh
    sách lớp và giấy đồng ý, D5); xác nhận, mở khoá, duyệt / bỏ tên và giới thiệu mới (P2.3), đổi tên hiển thị, khoá
    (bắt buộc lý do, học sinh thấy ở `/account`), cấp / thu quyền admin, xoá.
  - Hàm: `can_manage_account()` (admin đổi được học sinh; tài khoản admin chỉ `super_admin` đổi được; không ai tự đổi
    tài khoản mình; `super_admin` chỉ đổi trong SQL Editor), `admin_set_account_status`, `admin_rename_account`,
    `admin_review_profile`, `set_role` (chỉ `super_admin`; chỉ tài khoản đã xác nhận mới thành admin).
  - Xoá 2 bước: mở mục Xoá rồi gõ đúng tên hiển thị. Máy chủ hỏi `admin_account_for_deletion()`, rồi dùng khóa bí mật
    xoá ảnh gốc, ảnh công khai, rồi tài khoản Google đăng nhập; hồ sơ và tranh đi theo (`on delete cascade`).
    `audit_log` chỉ ghi mã hồ sơ. Cần `SUPABASE_SECRET_KEY` trên Vercel (P2.4 cũng cần).
  - Đã thử: học sinh bị từ chối mọi việc; admin không đổi được admin khác, chính mình hay `super_admin`; khoá thiếu lý
    do bị từ chối; duyệt giới thiệu rỗng thì xoá giới thiệu cũ; admin bị khoá mất quyền ngay.
- [x] **P3.6** · _nhantrnh_ · **Quản lý tour:** thêm/bớt điểm dừng, kéo thả đổi thứ tự, sửa lời dẫn. Cần: P3.1.
  - Đã làm (13/12/2026): `/admin/tour`: tên, lời giới thiệu, điểm dừng (lời dẫn Việt và Anh), đổi thứ tự bằng kéo thả
    hoặc nút lên/xuống (điện thoại, bàn phím), thêm cả tranh học sinh đăng; lưu cả tour một lần qua `admin_save_tour()`
    (hai admin cùng sửa thì người lưu sau được báo, không ghi đè). Thứ tự tour cũng là số
    trên nhãn và thứ tự phòng 3D: trang nhắc in lại nhãn. Chưa lưu lần nào (hoặc chưa chạy lại schema) thì web dùng
    tour trong `catalog.ts`. Unit test `src/lib/admin/tour/`, `src/lib/artworks/tours.test.ts`.
- [x] **P3.7** · _nhantrnh_ · **Quản lý thuyết minh:** tải file âm thanh lên cho một tác phẩm, hoặc tạo bằng công cụ
  đọc văn bản rồi nghe thử trước khi lưu. Cần: P3.1.
  - Đã làm (13/12/2026): `/admin/narration` liệt kê mọi tranh đang triển lãm, chưa có thuyết minh xếp đầu. Mỗi tranh
    (`?ma=<mã>`): thuyết minh Việt và Anh, nghe thử bằng giọng trình duyệt, file ghi âm (MP3, M4A, AAC, OGG, WEBM, WAV,
    tối đa 10 MB) nghe thử trên máy rồi mới tải lên kho `narrations` qua link ký sẵn; lưu qua `admin_save_narration()`,
    file cũ bị thay thì xoá; hai admin cùng sửa thì người lưu sau được báo. Có nút dùng lại thuyết minh gốc.
  - Bảng `narrations` (mỗi tranh một dòng) thay thuyết minh gốc ở trang tranh, tour và phòng 3D
    (`src/lib/artworks/narrations.ts`, gộp trong `repository.ts`). Giọng đọc AI: 3D.8. Unit test
    `src/lib/admin/narration/`, `src/lib/artworks/narrations.test.ts`. Chưa thử tải file thật lên Supabase.
- [x] **P3.8** · _nhantrnh_ · **Xử lý báo cáo nội dung:** xem, ẩn tác phẩm bị báo cáo, đánh dấu đã xử lý. Cần: P2.8,
  P3.4.
  - Đã làm (13/12/2026): `/admin/reports` (mục "Báo cáo"), mỗi tranh một thẻ: ảnh, lý do kèm số lần, lần đầu và mới
    nhất. Lý do nặng (thông tin cá nhân, bắt nạt, không phù hợp) đứng trước, gắn "Cần xem ngay"; sau đó tranh bị báo
    nhiều nhất. "Đánh dấu đã xử lý" gọi `admin_resolve_reports()` (mới trong `schema.sql`, ghi `audit_log`
    `resolve_reports`); với tranh học sinh đăng đang trưng bày có thể chọn ẩn luôn (kèm lý do), dùng lại cách ẩn của
    P3.4. Tranh nhập từ Drive: trang hướng dẫn ẩn trong `catalog.json` (tới DB.6). "Việc cần làm" ở `/admin` và
    `/admin/stats` báo số tranh bị báo cáo, đỏ khi có lý do nặng.
  - Đã thử hàm trên Postgres chạy tạm: học sinh bị từ chối, đóng hai lần thì lần sau báo lỗi, báo lại sau khi đóng mở
    dòng mới, `audit_log` đủ cho cả tranh học sinh và tranh nhập. Chưa thử trên trang thật (cần tài khoản admin và
    chạy lại `schema.sql`).
- [x] **P3.9** · _nhantrnh_ · **Thống kê:** đếm lượt xem, số liệu theo tác phẩm và chủ đề, tác phẩm mới theo tháng;
  xuất Excel nếu cần. Cần: P3.1.
  - Đã làm (13/12/2026): `/admin/stats` (số liệu cộng trong `admin_stats()`): lượt xem 30 ngày, 10 tranh xem nhiều
    nhất, tranh theo khu và chất liệu, tranh gửi và duyệt theo tháng, số lần AI xem tranh và chi phí AI theo tháng
    (P4.3), tranh và tài khoản theo trạng thái. Nút "Tải file Excel" (`/api/admin/stats-xlsx`, file `.xlsx` thật: Excel
    tiếng Việt mở CSV bị dồn một cột). Unit test `src/lib/admin/stats/stats.test.ts` (mở lại file Excel bằng openpyxl).
  - Lượt xem: mở trang một tranh là một lượt, mỗi tab một lần mỗi tranh. `/api/views` cộng vào `artwork_views` một số
    mỗi tranh mỗi ngày, không lưu gì về người xem. Chỉ đếm trên Production (`VERCEL_ENV=production`), chỉ tranh đang
    triển lãm; cần `SUPABASE_SECRET_KEY`. Phòng 3D chưa đếm.
  - Bố cục (13/12/2026), theo thứ tự đọc của báo cáo: **Việc cần làm** (tranh chờ duyệt, tranh AI gắn cờ, tài khoản và
    hồ sơ chờ, ngân sách AI; việc trễ nhất trước, mỗi việc một nút tới chỗ xử lý) › **Tổng quan** (thẻ số so với kỳ
    trước) › **Xu hướng** (lượt xem theo ngày, từng khu) › **Quy trình duyệt** (thời gian từ gửi tới quyết định, kết
    quả, theo tháng) › **Từng bức tranh**. Kỳ 7 / 30 / 90 ngày (`?ky=`), so với kỳ dài bằng nó ngay trước. `/admin` dùng
    lại "Việc cần làm" và bốn thẻ số.
  - Ngưỡng tô màu ở `src/lib/admin/stats/thresholds.ts`: chờ duyệt dưới 24 giờ là kịp, 24–48 giờ sắp trễ, từ 48 giờ trễ
    (mục tiêu trả lời trong 2 ngày); chi phí AI dưới 80% ngân sách (5 USD/tháng, đổi ở `/admin/settings`) là ổn; so kỳ trước: tăng từ +25% / +10%
    đến +25% / −10% đến +10% / giảm từ −10%, kỳ trước dưới 10 thì không so. Đỏ, vàng, xanh, tím chỉ cho mức đánh giá;
    số lượng màu chàm. Biểu đồ có chú thích khi rê chuột, chạm, bàn phím, có nút xem dạng bảng; bảng nào cũng sắp xếp
    được.
- [x] **P3.10** · _nhantrnh_ · **Test Playwright:** admin duyệt → tác phẩm xuất hiện ở `/gallery`; admin ẩn → link
  cũ hiện thông báo. Cần: P3.3, P3.4.
  - Đã làm (14/12/2026): luồng `e2e/reviewing.spec.ts`, chạy trong job Supabase tạm của P2.10 (CI đổi tên thành
    "Posting and reviewing with Supabase"). Test tạo một học sinh có tranh chờ duyệt và một admin (`e2e/supabase.ts`,
    dùng chung với `posting`); admin bấm Duyệt ở `/admin` → người xem thấy tranh ở `/gallery` và mở được → admin Ẩn ở
    `/admin/artworks` → link cũ hiện "không được trưng bày", tranh rời `/gallery`. Test dừng giữa chừng thì tự ẩn lại
    tranh của nó. Bỏ test tranh ẩn đọc từ `catalog.json` trong `not-found` (luôn skip). Đã thử làm hỏng: bỏ
    `updateTag` khi duyệt thì test báo lỗi ở bước `/gallery`.
  - Test tìm ra: bấm Duyệt xong, thẻ tranh rời hàng chờ (trang `refresh()`) nên dòng "Đã duyệt: tranh đã lên triển
    lãm. Xem trang tranh" không bao giờ hiện. Đã sửa (14/12/2026): thẻ còn trên trang thì tự hiện xác nhận; thẻ đã rời
    danh sách thì xác nhận hiện phía trên danh sách, kèm tên tranh hay tài khoản (`src/app/admin/action-notices.tsx`,
    quy tắc và unit test ở `src/lib/admin/notices.ts`, giữ 5 dòng mới nhất). Áp dụng cho hàng chờ duyệt, `/admin/reports`
    (báo cáo đã đóng rời danh sách) và `/admin/accounts` (vd. xác nhận tài khoản ở "Chờ xác nhận", xoá tài khoản).
    Luồng `reviewing` có thêm test xác nhận tài khoản và đóng báo cáo.
  - Test tìm ra (CI, 14/12/2026, chập chờn): admin vừa ẩn tranh, người xem mở link cũ vẫn thấy tranh. Một lượt render
    trang tranh (prefetch từ trang admin) đọc dữ liệu trước khi ẩn nhưng xong sau `updateTag`; cache trang của Next
    lấy giờ ghi làm mốc nên giữ bản đó như bản mới, tới khi hết hạn (cỡ một giờ). Đã sửa: proxy đọc trạng thái tranh
    trong cơ sở dữ liệu ở mỗi request, tranh ẩn hay gỡ thì chuyển sang `/khong-trung-bay/<lý do>` (trang tĩnh, không
    đọc dữ liệu); mở thẳng trang đó thì 404 (`src/lib/artworks/page-status.ts`). `/gallery`, tour và phòng 3D: mọi
    action đổi trang công khai gọi `publicPagesChanged()`, xoá cache ngay và thêm một lần sau 5 giây (`after()`), khi
    các lượt render dở dang đã xong (`src/lib/artworks/public-pages.ts`). Lỗi của Next đã có người báo:
    vercel/next.js#102637 (còn mở); khi Next sửa thì bỏ lần xoá thứ hai.

---

## Giai đoạn 4: Tích hợp AI

Nguyên tắc chung: AI chỉ **đề xuất và cảnh báo**; người quản trị (hoặc học sinh, với phần mô tả) luôn là người quyết
định.

### Chọn model (tra ngày 10/12/2026)

Giá và tên model đổi nhanh: xem lại trang giá trước khi làm. Chưa có đánh giá độc lập về tiếng Việt cho model nào, nên
mỗi việc đều thử trên tranh thật trước khi chốt.

| Việc | Nên dùng | Phương án khác | Ước tính/tháng |
|---|---|---|---|
| P4.2 + P4.3: gợi ý thể loại, chất liệu, tên tranh và gắn cờ "cần xem kỹ", gộp một lần gọi, trả JSON | Claude Haiku 5.5 (`claude-haiku-5-5`, $0.10 / $0.50 cho 1M token vào/ra) | Gemini 3.5 Flash-Lite; thêm `omni-moderation-latest` của OpenAI (miễn phí) để chặn ảnh nhạy cảm | < $0.5 |
| P4.5: sửa chính tả, gợi ý mô tả; viết lời thuyết minh | Gemini 3.8 Flash | Claude Sonnet 5.5 (`claude-sonnet-5-5`, $2 / $10). Cho hai model viết thử 10 tranh, chấm mà không biết bài nào của model nào | $1–2.6 |
| 3D.8: giọng đọc tiếng Việt, tạo một lần mỗi tranh | Gemini 3.8 Flash TTS (khoảng $0.7 cho 100 đoạn 30 giây) | VieNeu-TTS (mã nguồn mở, chạy trên máy, $0); FPT.AI (miễn phí 100k ký tự/tháng). Nghe thử cả ba | $0–1.4 |
| P4.6, P4.7: trợ lý admin | Gemini 3.8 Flash | Claude Haiku 5.5 | < $0.6 |
| QV: tìm 4 góc tờ giấy trong ảnh chụp | OpenCV.js trên trình duyệt (không cần AI) | Model thị giác chỉ trả khung chữ nhật, không trả góc xiên | $0 |
| Tranh tương tự, tìm theo ý nghĩa (việc mới, P4.8) | `gemini-embedding-2` + pgvector của Supabase | | < $0.05 |

- Giá giới thiệu của Gemini 3.8 Flash và 3.8 TTS hết hạn 31/12/2026, từ 1/1/2027 tăng gấp đôi.
- Hạn mức gói miễn phí của Gemini (tra 13/12/2026): tính theo project, không theo khóa; giới hạn số lần gọi mỗi phút,
  token mỗi phút và lần gọi mỗi ngày; hạn mức ngày đặt lại lúc nửa đêm giờ Mỹ (Pacific), khoảng 15:00 giờ Việt Nam. Số
  cho từng model xem ở trang [Rate limit](https://aistudio.google.com/rate-limit) của AI Studio khi đã đăng nhập. Vượt
  hạn mức thì Google trả lỗi 429, tính năng AI tạm ngừng, web vẫn chạy.
- Code tự giới hạn thêm (`src/lib/ai/index.ts`, đếm trong bộ nhớ từng máy chủ): gợi ý khi đăng tranh 20 lần/học
  sinh/ngày; sửa chính tả, gợi ý câu 30 lần/học sinh/ngày; AI xem tranh chờ duyệt 2 lần/tranh, 300 lần/ngày (hàng chờ gửi từng tranh một vì gói miễn phí chỉ cho vài
  lần mỗi phút); tóm tắt thống kê 60 lần/ngày; trợ lý 40 câu/admin, 200 câu/ngày; giọng đọc 40 lần/admin, 150 lần/ngày.
- Code chưa khớp bảng trên: có `GEMINI_API_KEY` thì mọi việc chữ dùng Gemini 3.5 Flash-Lite (để thử miễn phí), không
  có mới dùng Claude Haiku 5.5. Chốt D6 xong thì chỉnh cho mỗi việc dùng đúng model đã chọn.
- Gọi AI chỉ ở máy chủ; kết quả kiểm tra bằng Zod. Với Claude Sonnet 5.5 và Opus 5.5, không ép gọi tool (`tool_choice`
  `any`/`tool` bị từ chối): dùng structured outputs hoặc `auto` + `strict: true`.
- Luật Bảo vệ dữ liệu cá nhân (91/2025/QH15, hiệu lực 1/1/2026): đăng thông tin của trẻ từ 7 tuổi cần cả trẻ và phụ
  huynh đồng ý. Gắn với D3, nhất là khi làm giọng nói, video hay tượng 3D từ tranh.

### Công nghệ AI đang hot: có nên áp dụng không

| Ý tưởng | Kết luận | Lý do |
|---|---|---|
| Tranh tương tự, tìm kiếm theo ý nghĩa (embedding) | **Nên làm** (P4.8) | Rẻ, không sửa tranh, giúp người xem đi tiếp sang tranh khác |
| Tranh nhân vật thành tượng 3D trong phòng tranh (TRELLIS.2, Meshy, Rodin; khoảng $0.3–0.5 một tượng) | Thử cho vài tranh | Mặt sau tượng do AI tự bịa; nhân vật game/anime có bản quyền; phải ghi "AI diễn giải" và có đồng ý của tác giả |
| Làm tranh chuyển động (Wan, Kling, Gemini Omni; $0.1–0.5 cho 5 giây) | Chỉ khi có đồng ý | Sửa vào tranh của học sinh; luôn cho xem tranh gốc trước, có nhãn AI. API của Sora đã đóng |
| Làm đẹp ảnh chụp bằng model sửa ảnh (Nano Banana 3, FLUX.2) | Không dùng lên tranh | Model vẽ lại cả nét và màu; chỉnh sáng, nắn thẳng bằng xử lý ảnh thông thường |
| Hướng dẫn viên trò chuyện bằng giọng nói (Gemini Live, OpenAI Realtime) | Không làm | Học sinh nói chuyện với AI trả lời tự do, giọng các em bị ghi lại; dùng file thuyết minh tạo sẵn |

- [x] **P3.11** · _nhantrnh_ · **Khu quản trị có khung và đường dẫn riêng:** admin và học sinh không còn chung giao
  diện và chung `/account`. Cần: P3.1.
  - Đã làm (15/12/2026): trang cho người xem và học sinh chuyển vào nhóm `src/app/(site)/` (đường dẫn giữ nguyên), khu
    quản trị có khung riêng (`src/app/admin/layout.tsx`): thanh bên tối màu, menu chia nhóm (Tổng quan; Duyệt và xử lý;
    Triển lãm; Công cụ), nút về trang triển lãm, tên admin và nút đăng xuất; không có header triển lãm.
  - Đường dẫn: `/admin` là trang Tổng quan (dashboard của P3.9: việc cần làm, số liệu, biểu đồ; trước ở `/admin/stats`,
    link cũ chuyển về đây kèm `?ky=`), hàng chờ duyệt và bản sửa chuyển sang `/admin/review`. "Việc cần làm" và trợ lý
    trỏ theo đường dẫn mới.
  - Đăng nhập xong mà không có trang đang chờ thì admin vào `/admin`, học sinh vào `/account`; link tên người trên
    header của admin dẫn vào khu quản trị (`homeFor` trong `src/lib/auth/roles.ts`, có unit test). Học sinh có thanh
    "Góc của em" trên mọi trang `/account` (trang của em, tác phẩm, đăng tranh, hồ sơ).
  - `src/proxy.ts` chặn `/admin` trước khi vẽ: chưa đăng nhập thì sang `/login`, không phải admin thì 404 thật, nên menu
    quản trị không tới tay học sinh. Luồng `reviewing` thêm bước: học sinh mở `/admin/review` thấy 404 không có menu,
    admin mở `/admin` thấy khung riêng và đi tới Duyệt tranh từ menu. Chưa thử trên máy có Supabase: CI kiểm.
- [x] **P3.12** · _nhantrnh_ · **Giáo viên mới xin quyền quản trị; mỗi vai trò vào đúng chỗ:** tài khoản mới nào cũng
  chưa có quyền, giáo viên cần biết mình đang chờ gì và vào đâu khi được cấp. Cần: P3.5, P3.11.
  - Đã làm (15/12/2026): ở `/welcome` chọn "Học sinh" hoặc "Giáo viên, cán bộ nhà trường"; chọn giáo viên thì cột mới
    `profiles.wants_admin` bật. Giáo viên chờ thấy trang "Đang chờ cấp quyền quản trị" ở `/account` (3 bước), không có
    thanh "Góc của em", không đăng tranh được; các trang con của `/account` đưa về trang chờ. Trang chờ tự kiểm tra lại
    mỗi 15 giây và khi quay lại tab: được cấp quyền là tự sang `/admin`, không ai phải gõ đường dẫn.
  - Ai chưa có quyền mà mở `/admin` vẫn nhận 404 như trước (cả giáo viên đang chờ). Đăng nhập xong mà trang đang chờ là
    trang quản trị thì người chưa có quyền về `/account` thay vì gặp 404 (`landingFor` trong `src/lib/auth/roles.ts`).
  - Admin mở `/account` hay trang con của nó thì chuyển sang `/admin`; tên admin ở thanh bên không còn là link.
  - `/admin/accounts` có mục "Xin quyền quản trị" (tách khỏi "Chờ xác nhận"): người giữ quyền cao nhất bấm "Cấp quyền
    quản trị" (cấp và xác nhận tài khoản trong một bước) hoặc "Không cấp" (thành tài khoản học sinh chờ xác nhận); admin
    khác chỉ thấy ghi chú. Tổng quan có thêm dòng "Việc cần làm" khi có giáo viên chờ.
  - `set_role` trong `supabase/schema.sql` cho cấp quyền một bước với tài khoản đã xin; thu quyền vẫn như cũ. Thêm test
    cơ sở dữ liệu (xin, cấp, không cấp, tự đổi yêu cầu bị chặn), unit test, và bước e2e trong luồng `reviewing` (giáo
    viên đăng ký → trang chờ, `/admin` 404 → được cấp ở trình duyệt khác → trang chờ tự sang `/admin`). Phần e2e chỉ CI
    chạy được.
- [x] **P3.13** · _nhantrnh_ · **Khu quản trị nhanh hơn, dashboard gọn, danh sách có phân trang:** bấm tên ở trang chủ
  tới `/admin` chậm và không có dấu hiệu đang tải; dashboard dài, phải kéo nhiều; danh sách tranh, tài khoản, báo cáo
  chưa chia trang. Cần: P3.9, P3.11.
  - Đã làm (15/12/2026): nguyên nhân chính là máy chủ web chạy ở Washington (`iad1`) còn cơ sở dữ liệu ở Singapore, mỗi
    lần đọc mất hơn 200 ms. `vercel.json` đặt `"regions": ["sin1"]` cho máy chủ chạy cạnh cơ sở dữ liệu.
  - Có khung đang tải (`loading.tsx`) cho `/admin` và `/account`; link ở thanh bên, link tên người ở trang chủ và nút
    phân trang có vòng xoay nhỏ khi trang đang tới (`src/components/link-pending.tsx`).
  - Dashboard chia 4 phần, mỗi lần xem một phần (`?xem=`): Tổng quan (4 thẻ số, việc cần làm, tóm tắt), Lượt xem (theo
    ngày, theo khu, từng bức tranh; lọc theo khu `?khu=`), Duyệt tranh, Triển lãm & tài khoản. Thanh trên cùng (tab, kỳ,
    khu, Excel) luôn hiện khi cuộn. Thẻ số bấm được để sang phần chi tiết. Bảng có ô tìm và nút trang, không cuộn trong
    hộp nữa (`src/lib/admin/stats/views.ts`, `src/app/admin/dashboard/toolbar.tsx`).
  - Phân trang `?trang=N` (`src/lib/admin/paging.ts`, `src/app/admin/pager.tsx`): `/admin/artworks` 20 tranh mỗi trang
    (đếm chính xác trong cơ sở dữ liệu), `/admin/accounts` và `/admin/reports` 20 mục, hàng chờ ở `/admin/review` 10
    tranh (tiêu đề ghi tổng số đang chờ). Có unit test cho phân trang và cách đọc `?xem=&ky=&khu=`.
  - Chọn số mục mỗi trang (20/12/2026): dưới mỗi danh sách admin có "Mỗi trang 5 · 10 · 20 · 50", giữ trong `?so=N`
    (đổi số thì về trang 1; lọc, tìm, đổi tab vẫn giữ). Số ở trên là mặc định; lịch sử thao tác mặc định 50. Bảng trong
    dashboard cũng chọn được (mặc định 10, không ghi lên địa chỉ). e2e trong `reviewing`.
  - Còn: xem tốc độ thật sau khi Vercel deploy ở `sin1`.
- [x] **P3.14** · _nhantrnh_ · **Quản trị đủ việc, không viết cứng danh mục:** rà các giá trị đang viết cứng (chuẩn
  MIS): danh mục người dùng sửa thì thành bảng có khoá chính, khoá ngoại; tham số thành bảng cài đặt; trạng thái, quy
  trình và giới hạn kỹ thuật giữ trong code. Bốn PR:
  - PR D, lịch sử thao tác: đã làm (19/12/2026). Trang `/admin/history` đọc `audit_log`: ai làm gì, lúc nào, với
    tranh hay tài khoản nào, kèm ghi chú; lọc theo loại việc, người làm, khoảng ngày; 50 dòng một trang. Tên tiếng
    Việt của từng thao tác ở `src/lib/admin/history/labels.ts` (test bắt thiếu khi `schema.sql` thêm thao tác mới).
  - PR E, schema: đã làm (20/12/2026). Bảng `mediums` (tên Việt, Anh, gợi ý cho AI, gợi ý cách ngắm, nhận tranh hay
    không; `artworks.medium`, `artwork_edits.medium` thành khoá ngoại) và `site_settings` (một dòng: nhận tranh hay
    không, lời báo Việt và Anh, số tranh mỗi ngày, ngân sách AI); hàm `admin_save_mediums`, `admin_delete_medium`,
    `admin_save_settings`, mỗi hàm một dòng `audit_log`. Code chưa đọc hai bảng (docs/DATABASE.md, "Chất liệu và cài
    đặt trang").
  - PR F: đã làm (20/12/2026). Code đọc chất liệu từ bảng (`listMediums()`, mỗi tranh mang `mediumName`): bộ lọc
    `/gallery` (chỉ chất liệu có tranh), thẻ tranh, gợi ý cách ngắm, phòng 3D, form đăng và sửa tranh (chỉ chất liệu
    đang nhận tranh, máy chủ kiểm lại), AI gợi ý, trang admin, thống kê. Trang `/admin/mediums`: thêm, sửa, sắp xếp,
    tắt nhận tranh, xoá chất liệu chưa có tranh. e2e `mediums` (cần Supabase).
  - PR G: đã làm (20/12/2026). Code đọc `site_settings`: tắt nhận tranh thì trang đăng và sửa tranh chỉ hiện lời báo,
    máy chủ chặn gửi tranh mới, bản sửa và AI gợi ý (tranh đang tải lên vẫn gửi xong; huỷ bản sửa, xoá, xin gỡ vẫn
    được); số tranh mỗi ngày và ngân sách AI (`/admin`, trợ lý AI) lấy từ cài đặt. Trang `/admin/settings`. e2e
    `settings` (cần Supabase, chạy riêng một bước CI sau các luồng khác vì đóng nhận tranh làm hỏng luồng đăng tranh
    chạy song song).
  - Giữ trong code: lý do báo cáo (gắn với quy định học sinh đã đồng ý, `RULES_VERSION`), trạng thái, quyền, giới hạn
    kỹ thuật (cỡ ảnh, dung lượng, chống spam).
- [x] **P3.15** · _nhantrnh_ · **Phiên admin hết hạn:** đã làm (20/12/2026). Admin 2 giờ không dùng khu quản trị, hoặc
  quá 8 giờ từ lúc đăng nhập, thì bị đăng xuất và về `/login?error=expired` (thông báo lý do), đăng nhập lại thì về
  đúng trang đang mở. Giờ đăng nhập lấy từ token Supabase (`amr`), lần dùng cuối ở cookie `mm-admin-seen` (mã phiên
  và giờ, không có gì về người dùng) do `src/proxy.ts` ghi mỗi request vào `/admin`; `currentAdmin()` kiểm lại cho
  Server Action và API. Học sinh không bị giới hạn (đăng tranh trên điện thoại riêng, đăng nhập lại giữa chừng thì
  mất tranh đang đăng). Không dùng cài đặt phiên của Supabase vì chỉ có ở gói Pro. e2e `admin-session`.
- [x] **P4.1. Kết nối dịch vụ AI** (theo bảng chọn model ở trên) trong `src/lib/ai/`. Khóa API chỉ nằm ở máy chủ. Đặt
  giới hạn số lần gọi và theo dõi chi phí hằng tháng. Cần: D6.
  - Đã có code (12/12/2026): `checkUpload()` (xem P4.2). Có `GEMINI_API_KEY` thì dùng Gemini 3.5 Flash-Lite (gói miễn
    phí), không thì Claude Haiku 5.5 (`ANTHROPIC_API_KEY`); mỗi lần gọi ghi chi phí vào log.
  - D6 và D1 đã chốt (13/12/2026): Gemini miễn phí, Mạnh giữ khóa. Chi phí lần xem trong hàng chờ duyệt lưu ở
    `artwork_checks.cost_usd` (P4.3); chi phí AI có trên `/admin/stats`. Còn: Mạnh thêm `GEMINI_API_KEY` vào Vercel
    (cùng P1.9).
- [x] **P4.2** · _nhantrnh_ · **Đề xuất chủ đề khi đăng tranh.** Cần: P4.1, P2.4.
  - AI xem ảnh và gợi ý chủ đề ngay trong form đăng tranh; học sinh/admin sửa được trước khi lưu. Kết quả kiểm bằng
    Zod, lỗi thì bỏ qua (không chặn việc đăng).
  - Ghi chú (13/12/2026): hàm đã có, `checkUpload(userId, input)` trong `src/lib/ai/index.ts` (gợi ý khu, chất liệu,
    tên, nhân vật, cờ "cần xem kỹ" kèm lý do; 20 lần/học sinh/ngày; không có khoá hay gọi lỗi thì trả `null`). Còn: gọi
    nó trong `src/lib/artworks/actions.ts` sau khi kiểm tra ảnh, hiện gợi ý trong form. Nên lưu kết quả vào
    `artwork_checks` để hàng chờ duyệt không gọi AI lần nữa (`admin_save_artwork_check` chỉ cho admin: lưu bằng khoá bí
    mật ở máy chủ hoặc thêm hàm riêng).
  - Đã làm (13/12/2026): chọn ảnh trong form đăng tranh hay sửa tranh thì hiện nút "Nhờ AI gợi ý tên, khu, chất liệu"
    (không tự gửi: gói miễn phí của Gemini, D6); bấm thì trình duyệt thu ảnh về 1024 px, gửi cho
    `suggestFromPicture` (`src/lib/artworks/ai-actions.ts`: kiểm tài khoản như khi đăng, mã hoá lại ảnh để bỏ EXIF, gọi
    `checkUpload`). Hộp "AI gợi ý" hiện tên, khu, chất liệu, nhân vật, mỗi dòng một nút "Dùng" và nút "Dùng tất cả";
    không bấm thì form không đổi. Cờ "cần xem kỹ" không cho học sinh thấy và không lưu: hàng chờ duyệt vẫn hỏi AI trên
    ảnh gốc (P4.3), thêm khoảng 0,0006 USD một tranh nhưng không phải tin kết quả do trình duyệt gửi lên. AI lỗi hay
    không có khoá thì không hiện gì. Tên gợi ý: prompt đòi đủ dấu, mã HTML (`&#226;`) đổi lại thành chữ (`plainText`).
    Trang quy định (mục "duyet", "dich-vu") nói AI xem gì, `RULES_VERSION` lên `draft-4`. Chưa thử trên form thật (cần
    đăng nhập học sinh và khoá Supabase).
- [x] **P4.3** · _nhantrnh_ · **Hỗ trợ kiểm duyệt.** Cần: P4.1, P3.3.
  - AI kiểm tra ảnh và mô tả, gắn cờ "cần xem kỹ" kèm lý do ngắn, hiện trong hàng chờ duyệt. Không tự duyệt hay tự từ
    chối.
  - Đã làm (13/12/2026): mỗi tranh trong hàng chờ `/admin` có ô "AI: cần xem kỹ" kèm lý do, hoặc "AI không thấy gì cần
    chú ý", cùng khu, chất liệu, nhân vật AI đoán (báo khi khác khu học sinh chọn). Bộ lọc an toàn của AI không chịu
    xem cũng tính là cần xem kỹ.
  - Trang hỏi `/api/admin/ai-check` (chỉ admin) lần lượt từng tranh chưa có kết quả; máy chủ đọc ảnh gốc bằng phiên của
    admin, thu về 1024 px, gọi `checkForReview()` (`src/lib/ai/`), lưu vào `artwork_checks` (chỉ admin đọc). Mỗi ảnh gọi
    một lần, ảnh mới thì xem lại; tối đa 2 lần/tranh, 300 lần/ngày mỗi máy chủ. Không có `GEMINI_API_KEY` hay
    `ANTHROPIC_API_KEY` thì hàng chờ như trước. Unit test `src/lib/admin/review/ai.test.ts`; chưa thử với khoá AI thật.
- [x] **P4.4** · _nhantrnh_ · **Bộ ảnh kiểm thử cho AI** (khoảng 30–50 ảnh đã biết đáp án) để đo AI đoán chủ đề và gắn cờ đúng bao nhiêu
  phần trăm trước khi bật cho người dùng thật. Cần: P4.2, P4.3.
  - Có sẵn: 37 tranh đã nhập từ Drive, đáp án thể loại và chất liệu lấy từ thư mục (`catalog.json`).
  - Xong khi: có con số độ chính xác ghi lại trong file này.
  - Đã có script: `npm run ai:eval` chạy đúng lệnh gọi của form đăng tranh trên các tranh đã duyệt, in tỉ lệ đúng khu,
    đúng chất liệu, số tranh bị gắn cờ nhầm và chi phí (37 tranh: 0 USD trên gói miễn phí của Gemini, khoảng 0,01 USD
    trên Claude). Chưa có ảnh "cần xem kỹ" thật để đo phần bắt đúng.
  - Đã chạy (13/12/2026, Gemini 3.5 Flash-Lite, 37 tranh): đúng khu 32/37 (86%; sai 3 manga → anime, 2 cosplay →
    anime/game), đúng chất liệu 21/25 (84%; bút bi màu hay bị đoán là chì màu), gắn cờ nhầm 0/37, khoảng 0,02 USD theo
    giá trả phí. Tên gợi ý đôi khi thiếu dấu ("Chan dung thieu nu") hoặc còn mã HTML (`&#226;`): đã sửa ở P4.2.
    Script tự thử lại khi mạng chậm hay model quá tải (503).
  - Chạy lại sau khi sửa tên (13/12/2026): khu 31/37 (84%), chất liệu 22/25 (88%), gắn cờ nhầm 0/37, mọi tên gợi ý đủ
    dấu. Lệch 1–2 tranh giữa hai lần là do model trả lời không cố định. Còn: chưa có ảnh "cần xem kỹ" thật để đo phần
    bắt đúng; khi có thì thêm vào bộ ảnh.
- [x] **P4.5** · _nhantrnh_ · **Hỗ trợ viết giới thiệu:** gợi ý câu, sửa chính tả trong form đăng tranh; học sinh
  xem, sửa, bấm xác nhận mới lưu. Cần: P4.1.
  - Đã làm (13/12/2026): dưới ô giới thiệu (form đăng và sửa tranh) có "AI sửa chính tả" và "AI gợi ý câu mở đầu"
    (`src/lib/ai/description-help.ts`). Sửa chính tả chỉ thêm dấu, chính tả, dấu câu; bản sửa khác chữ gốc quá 10% (bỏ
    dấu, so từng chữ) thì bỏ, vì AI có thể làm theo câu lệnh học sinh gõ vào hoặc tự viết thêm. Câu mở đầu: 3 câu chỉ từ
    tên, khu, chất liệu, nhân vật; chỗ chỉ học sinh biết để "…". Học sinh bấm "Dùng bản đã sửa" / "Thêm vào" mới vào ô.
    Chỉ gửi chữ, không gửi ảnh hay tên học sinh. 30 lần/học sinh/ngày. Đã thử với Gemini thật: sửa đúng dấu, giữ
    nguyên lời; câu có lệnh chèn vào bị loại.
- [x] **P4.6** · _nhantrnh_ · **Tóm tắt thống kê** cho admin bằng lời (vd. "Tháng này có 34 tác phẩm mới, chủ đề Động
  vật tăng mạnh"). Cần: P4.1, P3.9.
  - Đã làm (13/12/2026): phần "Tóm tắt" đầu `/admin/stats`. Máy chủ rút ý chính từ số liệu của dashboard
    (`src/lib/admin/stats/summary.ts`), luôn hiện kể cả không có AI; có AI thì AI viết lại thành đoạn 2–4 câu
    (`src/lib/ai/stats-summary.ts`).
  - AI chỉ được chép số: đoạn có con số không nằm trong các ý thì bỏ, chỉ hiện các ý. Chỉ gửi số đếm, tỉ lệ, tên khu
    và tên tranh đã công khai, không gửi ảnh hay tên học sinh, nên dùng gói miễn phí của Gemini được.
  - Cùng các ý thì dùng lại đoạn đã viết (cache vài giờ); tối đa 60 lần gọi/ngày mỗi máy chủ. Chi phí ghi vào log và
    cộng vào thẻ chi phí AI (`ai_spend`, P1.24). Unit test cạnh từng file; chưa thử với khoá AI thật.
- [x] **P4.7** · _nhantrnh_ · **Trợ lý hỏi đáp cho admin.** Cần: P4.1.
  - Chỉ đọc dữ liệu qua vài truy vấn cố định (đếm tác phẩm chờ duyệt, thống kê theo chủ đề, báo cáo theo tháng). Không
    tự xóa, sửa hay đổi quyền; nếu được yêu cầu thì chỉ hướng dẫn admin tự làm.
  - Đã làm (13/12/2026): `/admin/assistant`. Máy chủ đọc số liệu bằng truy vấn cố định (`admin_stats()` cho 7, 30, 90
    ngày theo phiên của admin, tranh đang triển lãm) và viết thành câu bằng các hàm của trang thống kê
    (`src/lib/admin/assistant/data.ts`); mục "Trợ lý đọc những số liệu nào?" liệt kê đúng các câu gửi cho AI.
  - AI không có công cụ hay quyền gì: chỉ nhận câu hỏi và các câu đó, trả lời kèm link tới trang có số liệu. Câu trả lời
    có con số không nằm trong số liệu hay câu hỏi thì không hiện. Không gửi ảnh, tên học sinh hay thông tin tài khoản,
    nên dùng gói miễn phí của Gemini được. Không nhớ hội thoại.
  - Tối đa 40 câu/ngày mỗi admin, 200 câu/ngày mỗi máy chủ; chi phí ghi vào log. Unit test cạnh từng file; chưa thử
    với khoá AI thật.
- [ ] **P4.8. Tranh tương tự và tìm theo ý nghĩa:** tạo embedding cho mỗi tranh khi được duyệt, lưu bằng pgvector;
  trang tác phẩm hiện "Tranh tương tự", ô tìm kiếm hiểu câu như "cô gái tóc xanh". Cần: P4.1, DB.2.
  - Phần 1, tranh tương tự: đã làm (21/12/2026). `gemini-embedding-2` nhận ảnh 1024 px (đổi sang JPEG) cùng tên,
    khu, chất liệu, nhân vật, lời giới thiệu (không có người vẽ), trả một vector 768 chiều; bảng `artwork_embeddings`
    (pgvector) chỉ máy chủ đọc ghi, `similar_artworks()` trả tranh đang trưng bày gần nhất. Tạo sau mỗi thay đổi trang
    công khai (`publicPagesChanged`, tối đa 20 tranh một lần), bù mỗi ngày qua `/api/keep-alive` và bằng
    `npm run embed:missing`; ảnh hay chữ đổi thì tạo lại (`source_hash`). Trang tranh hiện "Tranh tương tự" (4 tranh,
    mọi khu), chưa có embedding thì vẫn "Cùng khu". Quy định thêm dòng gửi tranh đã duyệt cho AI (`2026-12-21-draft-7`).
    Chỉ chạy khi có `GEMINI_API_KEY`; CI không có khoá nên test bằng unit test,
    `rls.sql` và e2e `similar` với embedding giả.
  - Kiểm bản thật (22/12/2026): mới 6/49 tranh có embedding. Gọi thử bằng khoá trên máy Nhân, Google từ chối 14/20 lần
    với lỗi 403 "Access requires an eligible paid billing account in a supported region" (M16). Đã sửa cùng ngày: bị
    từ chối cả tài khoản (401, 403, 429) thì dừng và ghi lỗi, không gọi tiếp từng tranh; quá 20 tranh thì bắt đầu ở
    chỗ ngẫu nhiên, để tranh lỗi mãi không chặn tranh khác; tranh của học sinh chưa đồng ý bản quy định hiện tại thì
    chưa gửi (`withheld` trong log).
  - Tạm dừng (bỏ M16): `npm run embed:missing` trên project thật; phần 2, tìm theo ý nghĩa ở `/gallery`
    (câu tìm gửi cho Gemini, không lưu; chọn ngưỡng bằng một bộ câu thử).
- [x] **P4.9** · _nhantrnh_ · **Tắt AI** (25/12/2026, lý do ở D6). Công tắc `AI_ENABLED` (`src/lib/ai/switch.ts`), mặc định
  tắt: có khoá cũng không gọi AI, kể cả `ai:eval`, `translate`, `embed:missing`.
  - Học sinh không thấy nút AI. "Tranh tương tự" thành "Cùng khu"; vector cũ còn trong cơ sở dữ liệu, không dùng. Trợ lý
    và ô giọng đọc AI báo đang tắt; giọng đọc đã tạo vẫn phát. Tóm tắt thống kê còn các ý viết bằng code. Ghi chú AI cũ
    của tranh còn chờ duyệt vẫn hiện.
  - Quy định bỏ phần AI, nói rõ trước đây đã gửi gì (`2026-12-25-draft-8`: học sinh cũ đồng ý lại một lần). Giấy phụ
    huynh, hướng dẫn giáo viên, kịch bản thử sửa theo.
  - Test: unit test công tắc (có khoá mà chưa bật thì không gọi); e2e `posting` kiểm form không có nút AI. Job Supabase
    của CI bật công tắc để chạy `similar` với vector giả, không có khoá nên không gửi gì. Còn: M17.

---

## Giai đoạn 5: Thử nghiệm với học sinh

- [ ] **P5.1.** Chọn nhóm thử nghiệm (vd. 1 lớp, 10–20 học sinh) và 1–2 giáo viên làm admin.
- [x] **P5.2** · _PhanDucManh0503_ (M15) · Viết kịch bản thử: đăng nhập, đăng tranh, xem trạng thái, xem triển lãm,
  quét QR, đi tour. Đã soạn ở [PILOT.md](PILOT.md) (24/12/2026), mỗi bước có "Xong khi".
- [x] **P5.3** · _PhanDucManh0503_ (M15) · Phiếu góp ý (Google Form): dễ dùng không, chỗ nào khó, lỗi gặp phải.
  Đã tạo 24/12/2026, 8 câu, không thu email; link trong [PILOT.md](PILOT.md#phiếu-góp-ý-google-form).
- [ ] **P5.4.** Ghi lỗi vào GitHub Issues và sửa; ai làm việc nào thì ưu tiên sửa lỗi của việc đó.
- [ ] **P5.5.** Tổng kết: số người tham gia, tỷ lệ hoàn thành từng bước, các góp ý chính, việc làm tiếp.
- [ ] **P5.6. Chuẩn bị triển lãm thực tế:** in mã QR (P1.5) và thử quét tại chỗ trước ngày khai mạc; nâng gói Supabase
  nếu cần (DB.8); theo dõi hệ thống trong ngày triển lãm.
- [ ] **P5.7** · _PhanDucManh0503_ · **Bàn giao cho nhà trường:** bản nháp [TEACHER-GUIDE.md](TEACHER-GUIDE.md)
  (giáo viên quản trị: việc hằng tuần, ẩn hay gỡ tranh, an toàn thông tin học sinh, báo lỗi) và
  [STUDENT-CARD.md](STUDENT-CARD.md) (thẻ A5 cho học sinh) đã soạn 24/12/2026. Còn: mang đi gặp trường (M10), sửa
  theo buổi thử (P5.5), điền người liên hệ, chuyển `super_admin` sang Gmail nhà trường. Nhóm vẫn giữ GitHub, Vercel,
  Supabase, khoá và sao lưu.

---

## Phòng tranh 3D (`/gallery/3d`)

Phòng tranh 3D để người xem dạo quanh như đi triển lãm thật. Thêm vào chứ không thay chế độ xem danh sách; máy không hỗ
trợ 3D vẫn dùng bản 2D.

### Đã xong (bản thử)

- [x] **3D.0a.** Sảnh trưng bày tự dựng từ dữ liệu: tranh treo xen kẽ hai bên tường theo thứ tự tour, khung vàng, bảng
  tên cạnh tranh; thêm tác phẩm thì sảnh tự dài ra.
- [x] **3D.0b.** Di chuyển: kéo để nhìn, bấm sàn để đi tới, bấm tranh để đến gần và mở bảng thông tin (thuyết minh, link
  trang tác phẩm có QR); máy tính dùng W/S, A/D, ←/→.
- [x] **3D.0c.** Nút tour Trước/Tiếp trong phòng 3D.
- [x] **3D.0d.** Đồ trang trí và khách tham quan từ Polyfork (CC BY 4.0, ghi công ở `public/models/CREDITS.md` và góc
  màn hình): ghế, cây, bục tượng, 3 nhân vật có hoạt ảnh.
- [x] **3D.0e.** Máy không hỗ trợ WebGL hiện thông báo và link sang bản 2D; thư viện 3D chỉ tải ở trang này.
- [x] **3D.0f.** Chỉnh cho điện thoại: thanh menu một dòng, đứng lùi xa hơn để thấy trọn tranh phía trên bảng thông tin.
- [x] **3D.4. Ánh sáng:** phòng tối ấm, mỗi bức tranh có đèn rọi; tranh đang xem sáng hơn. Ánh sáng giả (không đổ bóng
  thật) để điện thoại vẫn mượt.
- [x] **3D.6. Tour tự động có thuyết minh:** một nút đi lần lượt từng bức, đọc lời dẫn, tên tranh, người vẽ và thuyết
  minh (hoặc mô tả của học sinh); nghe xong thì đứng chờ người xem bấm "Đi tiếp" (hoặc "Nghe lại") như máy thuyết minh
  thật (12/12/2026); tạm dừng/tiếp tục, tắt giọng (vẫn có phụ đề), dừng tour; tự đi thì tour dừng; hết tour có màn hình
  cảm ơn.
  - **Đã bỏ (13/12/2026):** người dùng thấy không giống đi bảo tàng thật. Thay bằng nút loa "Nghe" dưới mỗi bức tranh
    (3D.5). Tour trên web (`/tour`, P1.7) vẫn giữ.
  - Giọng đọc: file âm thanh của tác phẩm nếu có (`audioUrl`), không thì giọng tiếng Việt của trình duyệt; máy không có
    giọng tiếng Việt thì chỉ hiện phụ đề.
- [x] **3D.0g.** Responsive cho phòng 3D: điện thoại dọc/ngang (màn thấp thì nút chỉ còn biểu tượng), tablet, desktop;
  không còn footer làm trang cuộn dưới phòng 3D.

### Còn lại

- [ ] **3D.1. Giảm dung lượng mô hình:** đã thay 3 nhân vật Polyfork (4,5 MB) bằng nhân vật KayKit nén meshopt (70–165 KB
  mỗi con, xem 3D.14) và nén meshopt 4 đồ vật Polyfork (253 KB → 46 KB, giữ nguyên số đỉnh; 13/12/2026); `public/models`
  còn 1,5 MB, mô hình sảnh tải lần đầu khoảng 0,07 MB; nhân vật của khách khác chỉ tải khi có người dùng nó.
  - Xong khi: trang 3D mở xong dưới 5 giây trên 4G (còn đo trên máy thật, cùng 3D.2).
  - Đo giả lập (12/12/2026, bản build, Pixel 7, CPU chậm 4 lần, chưa cache): 4G thường (9 Mbps) 3,1 giây, 4G yếu (1,6
    Mbps) 8,6 giây; tải 1,5 MB (JS 0,56, ảnh tranh thấy qua cửa sảnh 0,43, mô hình 0,28). Trước đó màn hình chờ đợi cả
    ảnh phòng kế (4G yếu 16 giây, 3 MB) và hiện lại mỗi lần tải nền (4G thường: tắt lúc 3,4 giây, xong hẳn 5,2 giây).
    Nay màn hình chờ chỉ che lần đầu (e2e `room-3d` kiểm); tải sẵn phòng kế và nhân vật bắt đầu sau khi phòng đã hiện;
    sang phòng mới thì tranh hiện dần khi ảnh về.
- [ ] **3D.2. Thử trên điện thoại thật** (Android tầm trung + iPhone): có mượt không, nóng máy không, thời gian tải. Ghi
  kết quả vào đây.
- [x] **3D.3. Ảnh tranh riêng cho 3D:** `textureUrl`, bản 1024 px (WebP, 3,9 MB cho 37 tranh) do script nhập ảnh tạo;
  phòng 3D không tải ảnh 2000 px nữa. Khi có kho ảnh (DB.4) thì thành `texture.webp`.
- [x] **3D.5. Thuyết minh khi tự dạo (ngoài tour):** đứng trước một bức tranh (đúng phòng, nhìn về phía tranh, cách chỗ
  đứng xem không quá 2 m) thì hiện thẻ "Trước mặt bạn" có nút "Nghe thuyết minh"; khung thông tin tranh cũng có nút này;
  dưới mỗi tranh có nút loa "Nghe" (bấm lại thành "Dừng"; bấm từ xa thì đi tới rồi nghe). Không tự phát. Lời đọc như
  tour nhưng bỏ lời dẫn riêng của tour; quay đi hay đi chỗ khác thì dừng. (`src/lib/gallery-3d/facing.ts`)
- [x] **3D.7** · _nhantrnh_ · **Học sinh tự thu âm giới thiệu tranh của mình** ngay trong form đăng tranh (P2.4):
  ghi âm trên trình duyệt, nghe lại, gửi kèm tranh, admin duyệt cùng tranh.
  - Ghi chú (13/12/2026): cột `artworks.audio_path` đã chừa sẵn. File nên vào kho riêng tư cùng ảnh gốc, duyệt xong mới
    công khai (như ảnh). Ghi âm trên trình duyệt: Chrome ra `webm`, Safari ra `mp4`. Thuyết minh admin đặt ở
    `/admin/narration` (P3.7) vẫn thay được bản của học sinh.
  - Đã làm (14/12/2026): mục "Lời giới thiệu bằng giọng em" trong form đăng tranh
    (`src/app/account/artworks/new/voice-recorder.tsx`): thu (tự dừng ở 90 giây), nghe lại, thu lại, bỏ; dặn không nói
    họ tên đầy đủ, lớp, trường. File (WebM, MP4 hay Ogg, khoảng 350 KB/90 giây) tải thẳng lên
    `originals/{owner}/{id}/voice.*`; máy chủ kiểm loại file bằng mấy byte đầu và dung lượng (`src/lib/artworks/voice.ts`)
    rồi ghi `audio_path`. Hàng chờ duyệt có trình phát (link xem tạm 10 phút). Duyệt hoặc hiện lại thì chép sang
    `artworks/{code}/v{n}/voice.*`; người xem chỉ nhận đuôi file (`voice_ext`), không thấy đường dẫn riêng tư. Trang
    tranh và hướng dẫn viên phòng 3D phát bản này ("Lời giới thiệu của bạn …"); thuyết minh admin đặt vẫn thay được.
  - Quy định (P2.2, bản nháp 5): thêm giọng em vào "Thông tin nào được hiển thị", "Mini Museum lưu gì" và điều cấm nói
    thông tin cá nhân trong bản thu âm; giáo viên duyệt cùng bản quy định.
  - Test: unit test kiểm file và đường dẫn, chép khi duyệt và khi nhận bản sửa có ảnh mới; `test:db` (người xem thấy
    đuôi file của tranh đang trưng bày, tranh ẩn thì không; đường dẫn khác chỗ bị từ chối); e2e `posting` thu bằng micro
    giả của Chrome rồi kiểm file đã lưu, e2e `reviewing` admin có trình phát, duyệt xong file công khai tải được.
  - Form sửa tranh (14/12/2026): tranh chưa trưng bày nghe lại, thu bản mới hoặc bỏ bản thu; tranh đang trưng bày
    chưa đổi được (bản sửa chờ admin chỉ có chữ và ảnh). e2e `posting` thu bản mới khi sửa rồi kiểm file đã thay.
  - Chưa có: AI không nghe bản thu âm, giáo viên phải tự nghe. Bản WebM của Chrome không ghi độ dài nên thanh tua chỉ
    biết độ dài sau khi phát hết (vẫn phát bình thường). Chưa thử trên iPhone (Safari ghi MP4): cần làm cùng 3D.2.
- [x] **3D.8** · _nhantrnh_ · **Giọng đọc AI tiếng Việt cho tranh không có bản thu âm:** tạo file âm thanh một lần khi
  tác phẩm được duyệt, lưu lại để phát; giáo viên/admin nghe thử trước khi bật.
  - Đã làm (13/12/2026): ô "Giọng đọc AI" ở `/admin/narration` (P3.7): chọn 1 trong 4 giọng (ấm áp, nhẹ nhàng, rõ ràng,
    vui tươi), AI đọc lời tiếng Việt thành MP3 (`gemini-3.8-flash-tts`, `src/lib/ai/voice.ts`) vào kho `narrations`;
    admin nghe thử, bấm "Lưu thuyết minh" thì người xem mới nghe thấy. Tạo lại thì file vừa tạo bị xoá; sửa lời sau khi
    tạo thì trang nhắc tạo lại. Khác kế hoạch: admin bấm cho từng tranh, không tự
    tạo khi duyệt, để nghe thử trước và không tốn tiền cho tranh chưa cần.
  - Chi phí: khoảng $0.007 cho 30 giây (giá giới thiệu đến 31/12/2026, sau đó gấp đôi); mỗi admin tối đa 40 lần, cả
    trang 150 lần mỗi ngày. Chỉ chạy với `GEMINI_API_KEY`.
  - Còn: thêm khóa, tạo thử vài tranh, nghe chất lượng tiếng Việt và so với VieNeu-TTS, FPT.AI (bảng chọn model). Gói
    miễn phí của Gemini cho Google dùng lời gửi lên (D6); thuyết minh vốn công khai nên ít rủi ro hơn ảnh.
- [x] **3D.9. Không đi xuyên đồ vật:** chặn va chạm với ghế, bục tượng, nhân vật.
  - Đã làm (12/12/2026): vật cản ở `layout.ts`, đi vòng ở `src/lib/gallery-3d/obstacles.ts`. Unit test mọi phòng với 37,
    300 và 1.000 tranh: chỗ đứng xem tranh (cả trên điện thoại), cửa và đường tour đều không vướng.
  - Người đứng xem tranh, người đi dạo và người xem khác (3D.12) không chặn đường (họ tự ẩn khi đến gần), để không ai bị
    kẹt.
- [x] **3D.10. Chia nhiều phòng theo chủ đề.** Bố cục theo hai kiểu quen thuộc của bảo tàng (tham khảo skill kiến trúc
  `spatial-planning`, `concept-design` của repo Skills-Architects):
  - **Sảnh chính:** gian giữa cao 7 m, giếng trời, bục tượng ở giữa làm mốc; cửa vào các khu ở hai bên tường dọc, đứng
    ở cửa đã thấy tranh chính của khu.
  - **Mỗi khu là một phòng ngắn**, chia gian bằng cột và dầm (tối đa 3 tranh mỗi bên tường một gian). Tranh chính treo
    một mình ở tường cuối, tên khu viết phía trên; trần có ô kính lấy sáng. Mỗi khu khác màu tường, sàn và ánh sáng
    (Game là phòng tối tím).
  - Cửa sang khu tiếp ở tường bên, gần lối vào; tour đi từ tranh chính ở cuối phòng quay về phía cửa ra. Tác phẩm kết
    thúc tour luôn ở cuối khu cuối.
- [x] **3D.11. Đưa test Playwright của trang 3D vào repo** (đã chạy thử ngoài repo: tour tự chuyển tranh, phụ đề, tạm
  dừng, tắt giọng, phím W dừng tour, màn hình kết thúc, điện thoại; không lỗi console). Làm cùng P1.7.
  - Đã có (12/12/2026): `e2e/narration-3d.spec.ts` (tên cũ `tour-3d.spec.ts`; từ 13/12/2026 kiểm nghe thuyết minh một
    tranh: phụ đề, tắt giọng vẫn có phụ đề, quay đi thì dừng), `e2e/room-3d.spec.ts` (link `?tranh=`, sơ đồ triển lãm),
    đều kiểm không có lỗi trên trang; unit test bố trí phòng
    `src/lib/gallery-3d/layout.test.ts` với 37, 300 và 1.000 tranh. Playwright chỉ chạy 3D trên máy tính; điện thoại
    thử bằng tay (3D.2).
- [ ] **3D.12. Tham quan nhiều người cùng lúc (realtime):** ai đang mở phòng 3D thì người khác thấy họ là một nhân vật
  đi lại trong cùng khu. Cần: DB.1 (dùng chung project Supabase).
  - **Dịch vụ:** Supabase Realtime (Vercel không giữ được kết nối WebSocket). Presence để biết ai ở khu nào; Broadcast
    để gửi vị trí.
  - **Nhân vật:** gán ngẫu nhiên kèm tên vui ("Mèo xanh", "Cáo cam"), tính từ mã ngẫu nhiên của tab trên máy người xem,
    nên không ai đưa được chữ tự viết lên màn hình người khác. Không hỏi tên thật, không lưu gì về khách.
  - **Tiết kiệm tin nhắn:** mỗi khu một kênh, chỉ thấy người cùng khu; chỉ gửi vị trí 2–3 lần/giây khi đang di chuyển,
    máy người xem tự làm mượt; mỗi khu hiện tối đa 20 người; ai không gửi vị trí trong 15 giây thì ẩn và không tính.
  - **An toàn cho trẻ em:** không có chat tự do (phải kiểm duyệt, dính luật dữ liệu trẻ em 91/2025/QH15); chỉ vài biểu
    cảm cố định trên đầu nhân vật; có nút tắt "hiện người khác".
  - **Giới hạn gói miễn phí** (tra ngày 11/12/2026): 200 kết nối cùng lúc, 100 tin nhắn/giây, 20 tin nhắn
    presence/giây, 2 triệu tin nhắn/tháng. Ước tính một lớp 30 em chia 5 khu, gửi 2 lần/giây: khoảng 60 tin nhắn/giây,
    khoảng 200 nghìn tin nhắn mỗi giờ, đủ cho vài buổi cả lớp mỗi tháng. Đông hơn thì gói Pro (khoảng $25/tháng). Đo
    lại số thật sau khi làm. Nguồn: [Realtime Limits](https://supabase.com/docs/guides/realtime/limits),
    [Realtime Pricing](https://supabase.com/docs/guides/realtime/pricing).
  - Xong khi: hai máy mở cùng lúc thấy nhau đi lại mượt trong cùng khu, sang khu khác thì biến mất khỏi khu cũ; tắt
    mạng một máy thì máy kia hết thấy sau vài giây; không lỗi console; điện thoại tầm trung vẫn mượt với 20 người.
  - **Đã làm (11/12/2026):** `src/components/gallery-3d/live-visitors.ts`, nút "N người ở khu này" (tên của mình, biểu
    cảm 👏 ❤️ 😮 😂, ô "Tham quan cùng mọi người"). Đã thử 2 tab. Chưa có biến môi trường Supabase thì nút tự ẩn.
  - **Còn lại:** thêm `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` vào Vercel; thử điện thoại thật
    với nhiều người; đo số tin nhắn thật trên trang Usage của Supabase.
- [x] **3D.14. Chọn nhân vật:** 10 nhân vật KayKit (CC0, chung một bộ xương nên 2 hoạt ảnh đứng/đi dùng cho tất cả):
  bạn tóc xanh, bạn mũ cam, cô bé phép thuật, cô nông dân, ông giữ sách, dân phượt, anh sành điệu, phi hành gia,
  rô-bốt, pháp sư. Không lấy nhân vật cầm vũ khí. Mặc định ngẫu nhiên theo mã của tab; bấm "Đổi" trong nút "N người ở
  khu này" để chọn, máy nhớ lựa chọn. Không mặc định theo giới tính: phải hỏi giới tính, vừa mất công như tự chọn, vừa
  là dữ liệu cá nhân không cần thiết của học sinh. Khách khác chỉ gửi mã nhân vật trong danh sách. Nhân vật đứng và dạo
  trong phòng cũng đổi sang KayKit. Nguồn, giấy phép: `public/models/CREDITS.md`.
- [ ] **3D.15. Nhân vật riêng của Mini Museum** (để sau): 2–3 nhân vật tự làm (học sinh mặc đồng phục, cô giáo, họa
  sĩ đội mũ nồi cầm bảng màu) bằng Blender, có thể dùng skill Blender qua Blender MCP; gắn vào bộ xương KayKit
  Rig_Medium để dùng chung hoạt ảnh. Bộ KayKit hiện chủ yếu da sáng: thêm màu da đa dạng. Đọc kỹ skill trước khi cài.
- [ ] **3D.13** · _nhantrnh_ · **"Đi theo cô giáo" (tour nhóm):** giáo viên bật tour và chia sẻ một mã phòng; học sinh vào mã đó được
  dẫn đi cùng lúc, cùng tranh, cùng lời thuyết minh (đồng bộ qua kênh realtime của 3D.12; tour tự động 3D.6 đã bỏ, nên
  phần dẫn đi phải làm lại). Giáo viên tạm dừng hay chuyển tranh thì cả lớp theo; học sinh rời tour thì tự dạo tiếp.
  Cần: 3D.12, tài khoản giáo viên (P2.1).
  - **Bản đầu (13/12/2026):** mục "Tham quan theo nhóm" trong nút "N người ở khu này". "Dẫn nhóm" cho mã 5 chữ số; ai
    nhập mã thì phòng, tranh, thuyết minh (cả tạm dừng / tiếp tục) theo người dẫn; người vừa vào tới ngay bức tranh
    người dẫn đang xem; "Rời nhóm" để tự dạo; người dẫn tắt hay mất mạng thì sau khoảng 12 giây người theo thấy "Nhóm đã
    kết thúc". Mỗi nhóm một kênh Supabase Realtime (`museum:group:<mã>`), chỉ gửi mã phòng, số thứ tự tranh, cờ đang
    thuyết minh (`src/lib/gallery-3d/group.ts`, có unit test); ô nhập mã chỉ nhận chữ số, không hiện cho ai khác. Đã thử
    2 trình duyệt.
  - **Chỉ giáo viên dẫn (14/12/2026):** kênh nhóm thành kênh Realtime riêng tư; chính sách trên `realtime.messages`
    (`supabase/schema.sql`) cho ai cũng theo nhưng chỉ admin đang hoạt động gửi được trạng thái tour, nên học sinh
    không dẫn hay điều khiển được nhóm, kể cả khi tự gửi tin lên kênh. Nút "Dẫn nhóm" chỉ hiện với giáo viên; người
    theo chọn người dẫn theo ai gửi tin, không theo presence. Trình duyệt dùng phiên đăng nhập trong cookie
    (`src/lib/supabase/browser.ts`). Test: `test:db` (ai gửi được), unit test chọn người dẫn, luồng e2e `group-tour`
    (học sinh không có nút dẫn; giáo viên dẫn, khách nhập mã theo sang khu Game; tin giả từ người không phải giáo viên
    bị chặn); CI dựng Supabase có Realtime cho luồng này. Mạnh chạy lại `schema.sql`: chưa chạy thì không ai vào được
    kênh nhóm.
  - **Còn:** thử với cả lớp trên điện thoại thật.
- [x] **3D.16. Phòng con theo bộ sưu tập, khi có nhiều tranh.** Khi học sinh tự đăng tranh (P2.4) sẽ có hàng trăm
  tranh, một phòng mỗi khu không chứa nổi. Đã làm (12/12/2026); 37 tranh thật chưa khu nào đủ lớn nên phòng 3D trông như
  cũ. Xem thử: `/gallery/3d?demo=300` (hoặc `?demo=1000`), dữ liệu giả chỉ có ở `npm run dev`.
  - **Phân loại hai cấp, không có cấp ba** (`src/lib/artworks/collections.ts`, dùng chung cho 3D và trang danh sách):
    Khu (Anime, Manga, Game, Chân dung) → Bộ sưu tập theo trường "nhân vật từ" (Genshin Impact, Jujutsu Kaisen…). Chất
    liệu luôn là bộ lọc, không thành phòng. Theo NN/g, quá 2 cấp mở dần thì khó dùng; theo Baymard, cái gì chung thuộc
    tính thì làm bộ lọc, đừng làm thêm mục.
  - **Khi nào tách phòng con:** khu có trên 24 tranh thì tách. Bộ sưu tập từ 10 tranh có phòng riêng. Nhóm nhỏ hơn ở
    lại phòng của khu (tối đa 18 tranh, tranh chính của khu luôn ở đây); phần còn lại vào phòng "Tranh khác" (khu không
    có bộ sưu tập nào thì là "Chân dung II, III…"). Mỗi phòng tối đa 24 tranh; bộ sưu tập lớn hơn chia phần I, II, III
    nối tiếp nhau. Mỗi phòng khu tối đa 8 lối vòm; bộ sưu tập nhỏ nhất ngoài số đó vào "Tranh khác". Các số trên 10 là
    ước lượng, cần thử với người xem thật. Chưa có "chỉ gộp lại khi xuống dưới 6 tranh": cần lưu bố cục cũ, làm khi có
    cơ sở dữ liệu.
  - **Bố cục 3D** (`src/lib/gallery-3d/layout.ts`): sảnh chính → cửa vào khu → phòng của khu làm "phòng giới thiệu",
    có **lối mở hình vòm, không có cánh cửa**, xen kẽ hai bên tường ngay sau lối vào, mỗi bộ sưu tập một lối. Phòng con
    là gian thẳng (3 tranh mỗi bên một gian, tranh chính ở tường cuối), ngõ cụt quay về phòng khu (đứng ngay trước lối
    vòm vừa ra); bộ sưu tập nhiều phần thì cuối mỗi phần có lối vòm sang phần sau.
  - **Định hướng ở mỗi ngưỡng cửa:** trên lối vòm có bảng mã và tên phòng (vd. "A.1–A.2 · Jujutsu Kaisen", "30 tác
    phẩm"; mã theo khu như Louvre đánh số phòng theo cánh); nhìn qua lối vòm thấy tranh chính bên trong. Tường cuối
    phòng con ghi "A.1 · Khu Anime · 22 tác phẩm". Phòng con dùng chung màu của khu. Ô chọn phòng liệt kê phòng con
    thụt vào dưới khu.
  - **Trang danh sách:** khu đã tách hiện thẻ bộ sưu tập (ảnh, tên, mã phòng, số tranh) trên đầu; bấm vào thì lọc
    (`/gallery?theme=game&bo=genshin-impact`), có đường dẫn Triển lãm › Game › Genshin Impact.
  - **Mã QR không đổi:** vẫn là `/artworks/<mã 6 ký tự>`, không chứa khu hay bộ sưu tập, nên đổi phân loại không hỏng
    nhãn đã in.
  - Đã thử: bố cục 37 / 300 / 1.000 tranh đúng thứ tự tour, không trùng, không lối nào chồng lên tranh; đi vào phòng con
    và ra lại phòng khu; các test 3D cũ vẫn qua; không lỗi console.
  - **Còn:** khi có cơ sở dữ liệu (DB.2), bảng `collections(id, section, slug, title, status)` và bảng tên gọi khác
    ("Genshin" = "Genshin Impact") để admin gom khi duyệt (P3), thay cho so tên `fandom`. Ảnh lưu theo đường dẫn không
    đổi, sửa ảnh thì lưu đường dẫn mới (CDN của Supabase cần tới 60 giây để xóa bản cũ). Khi rất nhiều tranh: chỉ tải
    ảnh nhỏ của phòng kề, đến gần tranh mới tải ảnh nét. Thử điện thoại thật với `?demo=300`.
  - Nguồn: [NN/g flat vs deep](https://www.nngroup.com/articles/flat-vs-deep-hierarchy/),
    [NN/g progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/),
    [Baymard over-categorization](https://baymard.com/blog/ecommerce-over-categorization),
    [Bitgood & Lankford, định hướng trong bảo tàng](https://informalscience.org/research/museum-orientation-and-circulation/),
    [Melton, nhiều tranh thì mỗi tranh được xem ít đi](https://archive.informalscience.org/sites/default/files/VSA-a0a2m4-a_5730.pdf),
    [sơ đồ Louvre](https://api-www.louvre.fr/sites/default/files/2026-05/2026-05_Plan_Louvre_EN.pdf),
    [Supabase Smart CDN](https://supabase.com/docs/guides/storage/cdn/smart-cdn).
- [x] **3D.17. Điều khiển trên điện thoại mượt hơn.**
  - Chụm/mở hai ngón để phóng to, thu nhỏ (máy tính: lăn chuột), như Street View: đứng yên, góc nhìn hẹp lại, tối đa 3
    lần; sang tranh khác, qua cửa hoặc bấm "Thu nhỏ lại" thì về bình thường. Khi phóng to, kéo một ngón xoay chậm lại;
    hai ngón của một lần chụm không tính là bấm vào tranh, cửa hay sàn. Tính toán ở `src/lib/gallery-3d/zoom.ts`
    (có unit test); e2e giả lập hai ngón trên Pixel 7.
  - Máy dưới 20 khung hình/giây trước đây đi chậm như quay chậm (mỗi khung hình chỉ tính tối đa 0,05 giây); nay tính
    đúng thời gian thật tới 10 khung hình/giây. Lỗi lộ ra khi test 3D chạy trên CI không có GPU.
- [x] **3D.18. Xem toàn màn hình** trên máy tính và điện thoại: nút ở góc trên bên phải (máy tính thêm phím F), Esc
  hoặc bấm lại để thoát.
  - Máy tính, Android, iPad: toàn màn hình thật của trình duyệt. iPhone: Safari chỉ cho video toàn màn hình, nên phòng
    3D phủ kín trang, thanh địa chỉ Safari vẫn còn; muốn kín hẳn thì thêm web vào Màn hình chính (chưa làm, cần web app
    manifest).
- [x] **3D.19** · _nhantrnh_ · **Thấy nhân vật của chính mình:** trước đây camera là mắt nhân vật nên người xem không
  biết mình trông thế nào, dù người khác thấy mình.
  - Đã làm (13/12/2026): nút hình người ở thanh dưới (máy tính thêm phím V) đổi sang **nhìn từ sau lưng**; gần tường thì
    camera tự lại gần, không xuyên tường (`src/lib/gallery-3d/follow-camera.ts`, có unit test). Máy nhớ lựa chọn. Bấm
    "Đổi" nhân vật thì có ô xem trước nhân vật 3D, hiện cả khi đã tắt "Tham quan cùng mọi người".
  - Nhãn nút đổi để khỏi nhầm với nhân vật đứng sẵn trong phòng: "Chưa có ai khác đang xem khu này", "N người đang xem
    khu này", "Không hiện người xem khác"; bảng ghi rõ người thật có tên trên đầu, nhân vật không tên là người mẫu của
    phòng tranh.
  - Còn: thử trên điện thoại thật (thêm một nhân vật phải vẽ mỗi khung hình).

---

## Quá trình vẽ

Học sinh chụp vài ảnh trong lúc vẽ (2–6 ảnh, từ nét chì tới lúc xong); web nắn các ảnh về cùng một khung với tranh hoàn
chỉnh và cho chúng hiện dần từng bước. Người xem thấy công sức của bạn vẽ, admin có thêm bằng chứng tranh do học sinh tự
vẽ.

### Đã xong (bản thử)

- [x] **QV.0. Trang thử `/lab/process`** với 4 ảnh thật của một bức tranh: kéo 4 góc vùng tranh trên mỗi ảnh, hoặc
  "Tự căn khớp" (khoảng 0,5 giây); nắn phối cảnh, đưa giấy xám về trắng, cân màu theo tranh hoàn chỉnh, làm mờ mép;
  trình phát có tạm dừng và thanh kéo; xuất video (MP4/WebM) và GIF. Chạy hoàn toàn trên trình duyệt
  (`src/lib/process/`), không cần server.
- [x] **QV.1. Trong triển lãm chính:** tác phẩm có `processFrames` (ảnh đã nắn sẵn, cùng khung với ảnh tranh); trang
  tác phẩm và tour có nút "Xem quá trình vẽ"; thẻ tranh có nhãn "Quá trình vẽ". Tranh mẫu `n6c2go` (4 bước) đã vào bộ
  tranh và tour.
  - Tên tranh lấy theo file trên Drive: "Go Beyond". Còn: tên người vẽ thật (đang để "Ẩn danh").
- [x] **QV.2. Trong phòng 3D:** tour đọc tới bức có quá trình vẽ thì tranh trên tường tô dần từng bước, câu thuyết minh
  giữ tới khi tô xong; khi tự dạo có nút "Xem quá trình vẽ trên tường".

### Còn lại

- [x] **QV.3** · _nhantrnh_ · **Form đăng tranh (P2.4) có mục "Ảnh quá trình vẽ"** (không bắt buộc): học sinh chọn
  ảnh, bấm 4 góc, "Tự căn khớp", xem trước; trình duyệt tải lên ảnh đã nắn. Cần: P2.4.
  - Đã làm (14/12/2026): `src/app/account/artworks/new/process-steps.tsx`. Tối đa 5 ảnh, đổi thứ tự, bỏ, chỉnh 4 góc.
    Mỗi ảnh được đoán vị trí tờ giấy hai cách (vùng sáng nhất `findPaper`; vùng khác màu bàn `findSheet`, cho tờ mới vẽ
    một nửa), căn khớp với ảnh tranh (`autoAlign`), giữ cách khớp hơn, rồi nắn và chỉnh màu theo ảnh tranh. Đổi ảnh
    tranh (cả khi căn ảnh, P2.12) thì các bước căn lại. Không cảnh báo "khớp kém": bước vẽ dở đúng chỗ và bước lệch hẳn
    cho điểm khớp ngang nhau, nên học sinh xem trước và tự kéo góc.
  - Form sửa tranh (P2.6, 14/12/2026): tranh chưa trưng bày làm lại ảnh quá trình (căn lên ảnh tranh hiện tại, mở qua
    link tạm, hoặc lên ảnh mới nếu em đổi ảnh) hoặc bỏ hết. Đổi ảnh tranh thì ảnh quá trình cũ bị bỏ (chúng căn theo
    ảnh cũ). Ảnh mới chờ dưới tên tạm tới khi lưu xong (`src/lib/artworks/editing.ts`).
  - Chưa có: bản sửa của tranh đang trưng bày (P2.11) chưa đổi được ảnh quá trình.
- [x] **QV.4** · _nhantrnh_ · **Lưu trữ:** ảnh đã nắn trong Supabase Storage, thứ tự các bước trong cơ sở dữ liệu.
  Cần: DB.3, DB.4.
  - Đã làm (14/12/2026): cột `artworks.process_steps` (0–5), ảnh riêng tư `originals/{owner}/{id}/process-k.jpg`; máy
    chủ kiểm từng ảnh (JPEG, cùng tỉ lệ với ảnh tranh). Duyệt hoặc hiện lại thì tạo `artworks/{code}/v{n}/process-k.webp`
    cạnh `display.webp`; trang và phòng 3D đọc qua `processFrames` như tranh của catalog
    ([cách lưu](IMAGE-STORAGE.md#sắp-xếp-file-trong-storage)). Test: `test:db` (người xem thấy số bước của tranh đang
    trưng bày, tranh ẩn thì 0), unit test tạo ảnh khi duyệt, e2e `posting` (ảnh quá trình tải lên và được ghi).
- [x] **QV.5** · _nhantrnh_ · **Admin xem quá trình vẽ khi duyệt tranh** (P3.2), dùng làm bằng chứng tự vẽ. Cần: QV.4.
  - Đã làm (14/12/2026): hàng chờ duyệt ở `/admin` cấp link xem tạm 10 phút cho cả ảnh quá trình
    (`src/lib/admin/review/read.ts`; thiếu một link thì không hiện bước nào, tránh quá trình bị hổng giữa chừng). Mỗi
    tranh có ảnh quá trình hiện dãy "Bước 1…N" (bấm mở ảnh lớn) và mục "Xem tranh hiện dần như người xem sẽ thấy"
    (`src/app/admin/queue-process.tsx`). Test: e2e `reviewing` cho tranh chờ duyệt có 2 ảnh quá trình; admin thấy cả
    hai ảnh tải được, duyệt xong người xem mở "Xem quá trình vẽ · 3 bước" và ảnh công khai `process-k.webp` tải được.
  - Chưa có: bản sửa tranh đang trưng bày (P2.11) chưa mang ảnh quá trình, nên mục "Bản sửa chờ duyệt" không có phần
    này; AI kiểm tranh (P4.3) chưa xem ảnh quá trình.
- [x] **QV.6** · _nhantrnh_ · **Hướng dẫn chụp** ngay trong form: chụp thẳng từ trên xuống, đủ cả tờ giấy, cùng một chỗ
  sáng, không đèn flash (chụp kiểu này thì căn gần như tự động).
  - Đã làm (14/12/2026): mục "Cách chụp để ảnh tự khớp" (mở ra xem) trong phần ảnh quá trình vẽ: chụp thẳng từ trên
    xuống; đủ cả tờ và một chút mặt bàn; cùng chỗ, cùng ánh sáng, không flash; không để tay hay bóng che tranh.
- [ ] **QV.7. Thử trên điện thoại thật:** bấm 4 góc bằng tay, thời gian nắn ảnh, xuất video trên iPhone (Safari) và
  Android.

---

## Việc làm xuyên suốt

- [ ] **X1.** Mỗi thay đổi lớn đi qua PR, người kia review, CI xanh mới merge.
  - Thực tế (14–15/12/2026): nhiều việc đã đẩy thẳng lên `main` rồi để CI kiểm. Từ khi bật M1, `main` chỉ nhận qua PR
    có CI xanh (PR #14–#17). Còn thiếu "người kia review": các PR của nhantrnh từ #14 đã merge khi CI xanh, Mạnh
    review sau (M14). Từ nay PR của ai thì người kia review trước khi merge, trừ việc gấp chỉ sửa tài liệu hay CI.
- [x] **X2.** Kiểm tra truy cập: ảnh có mô tả thay thế, dùng được bằng bàn phím, độ tương phản chữ đủ đọc.
  - Đã làm (12/12/2026): quét bằng axe (WCAG 2.2 AA) các trang chính trên máy tính và điện thoại, và phòng 3D. Đã sửa:
    link chủ đề chỉ khác chữ xung quanh ở màu (thêm gạch chân); khung 3D thêm `role="img"`; dòng "Máy chưa có giọng
    đọc tiếng Việt" từ 3,9:1 lên 7:1. Các bảng nổi trên phòng 3D (axe không đo được) tính tay với nền đen: đều đạt
    4,5:1. Bấm Tab qua trang chủ, triển lãm, trang tác phẩm, phòng 3D: thứ tự hợp lý, có viền focus, mọi nút tới được.
  - Tự động: luồng e2e `a11y` quét các trang chính, `room-3d` quét phòng 3D lúc mở sơ đồ (`docs/TESTING.md`).
  - `/rules` (14/12/2026): link mục lục từ 16px lên 30px trên điện thoại (cần ít nhất 24px); `/rules` đã vào
    `e2e/a11y.spec.ts`.
- [ ] **X3.** Theo dõi chi phí hằng tháng (Vercel, Supabase, dịch vụ AI) và ghi vào đây.
- [ ] **X4.** Cập nhật file này khi xong việc hoặc đổi kế hoạch (làm trong buổi họp tuần).
