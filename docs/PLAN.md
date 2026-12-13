# Kế hoạch phát triển Mini Museum

Kế hoạch làm website triển lãm tranh học sinh theo file ý tưởng (5 giai đoạn), chia thành việc nhỏ để đánh dấu khi xong.

**Cách dùng**

- Không chia việc cố định: ai muốn làm việc nào thì nhận việc đó.
- **Nhận việc:** ghi tên mình sau mã việc rồi commit lên trước khi bắt đầu, để người khác biết, vd. `- [ ] **P2.3** · _nhantrnh_ · Hồ sơ cá nhân`. Việc đã có tên thì đừng nhận trùng; muốn làm chung thì hỏi người đã nhận.
- **Xong việc:** đổi `[ ]` thành `[x]` trong cùng PR làm việc đó.
- Mỗi việc có mã (vd. `P2.3`). Ghi mã vào tên nhánh và commit message để dễ tra: nhánh `p2.3-profile`, commit `feat(P2.3): profile page`.
- Dòng **Xong khi** là điều kiện để coi việc đó là xong. Chưa đạt thì chưa đánh dấu.
- Dòng **Cần** ghi việc phải xong trước. Nên nhận việc mà các việc cần trước đã xong hoặc đang có người làm.
- Việc gì đổi phạm vi hoặc bị bỏ thì gạch đi (`~~...~~`) và ghi lý do, đừng xóa.

**Quy ước làm chung**

1. Mỗi việc một nhánh, một PR; người kia review rồi mới merge.
2. File dùng chung (`src/lib/artworks/schema.ts`, `src/lib/artworks/repository.ts`, `supabase/schema.sql`, `src/components/`): ai sửa thì nói rõ trong PR.
3. Việc của mình cần một hàm mà việc khác đang làm: thống nhất tên hàm và kiểu dữ liệu trước, tạm dùng dữ liệu mẫu để làm tiếp, không ngồi chờ.
4. Họp nhanh mỗi tuần (15 phút): xong gì, đang kẹt gì, tuần tới nhận việc nào; cập nhật file này.

**Tiến độ chung**

| Giai đoạn | Nội dung | Trạng thái |
|---|---|---|
| 1 | Website triển lãm, mã QR, tour | Đang làm: đã có 37 tranh thật từ Drive; còn tên người vẽ, đồng ý đăng (D3), duyệt tour, deploy |
| DB | Cơ sở dữ liệu Supabase | Chưa bắt đầu |
| 2 | Tài khoản học sinh, đăng tranh chờ duyệt | Chưa bắt đầu |
| 3 | Khu quản trị | Chưa bắt đầu |
| 4 | Tích hợp AI | Chưa bắt đầu |
| 5 | Thử nghiệm với học sinh | Chưa bắt đầu |
| 3D | Phòng tranh 3D | Đang làm: sảnh và 4 khu riêng, ánh sáng, tour tự động có thuyết minh; còn giảm dung lượng, thử máy thật, giọng thu sẵn, tham quan nhiều người cùng lúc |
| QV | Quá trình vẽ (ảnh chụp từng bước thành đoạn hiện dần) | Đang làm: đã có trong triển lãm (1 tranh: Go Beyond); còn form đăng tranh và lưu trữ |

---

## Việc cần quyết định trước

Các việc này chặn các giai đoạn sau. Ghi quyết định vào đây khi đã chốt.

- [ ] **D1. Ai làm chủ tài khoản Supabase, Vercel, Google Cloud (Gemini)?** Nên dùng tài khoản chung của nhóm/trường, không dùng tài khoản cá nhân. Chặn: DB, P1.9.
- [ ] **D2. Tên miền:** dùng `*.vercel.app` miễn phí hay mua `.com`/`.vn`? Phải chốt trước khi in mã QR, vì mã QR in ra chứa địa chỉ này. Chặn: P1.5, P1.9.
- [ ] **D3. Nguồn tác phẩm đầu tiên:** tranh của ai, ai chụp/scan, học sinh và phụ huynh đã đồng ý cho đăng chưa. Chặn: deploy công khai (P1.9).
  - Đã có: 37 tranh trong thư mục Drive "Tranh vẽ nhân vật - Khoa học Kỹ thuật", đã nhập vào web (P1.1).
  - Còn thiếu: tên người vẽ của cả 37 tranh (đang để "Ẩn danh"), tên 4 tranh chân dung chụp từ Zalo (đang là "Chưa đặt tên"), xác nhận đồng ý đăng.
- [ ] **D4. Ai duyệt nội dung lịch sử** (thuyết minh về Bác Hồ, Đại tướng Võ Nguyên Giáp…)? Nên là giáo viên. Chặn: P1.3.
- [x] **D5. Học sinh dưới 16 tuổi đăng ký thế nào:** cần phụ huynh/giáo viên xác nhận, hay chỉ cho giáo viên tạo tài khoản? Chặn: P2.1.
  - Đã chốt (11/12/2026): ai cũng tự đăng nhập bằng Google, nhưng tài khoản mới ở trạng thái `chờ xác nhận` cho tới khi giáo viên xác nhận; chưa xác nhận thì chưa đăng tranh được (P2.4). Màn xác nhận của giáo viên làm cùng phần admin (P3).
  - Đồng ý của phụ huynh làm trên giấy, ngoài web: giáo viên phát giấy đồng ý (soạn từ trang quy định P2.2), thu lại, giữ danh sách "đã có giấy"; giấy không đưa lên web. Nên hỏi nhà trường đã có mẫu đồng ý chung đầu năm bao gồm việc đăng tranh lên web chưa. Giấy này cũng là phần "xác nhận đồng ý đăng" còn thiếu của D3. Trang quy định ghi: "Trước khi em đăng tranh, nhà trường cần bố mẹ em ký giấy đồng ý. Giáo viên chỉ xác nhận tài khoản khi đã nhận được giấy này. Nếu tài khoản của em đang "chờ xác nhận", em hãy hỏi giáo viên mỹ thuật."
  - Luồng: nhà trường xin giấy đồng ý của phụ huynh (Luật 91/2025/QH15) → học sinh đăng nhập, qua `/welcome` → `pending` → giáo viên đối chiếu họ tên/email Google (chỉ admin thấy) với danh sách lớp và giấy đồng ý → `active`, hoặc đổi tên hiển thị rồi xác nhận, hoặc `locked` kèm lý do. Chỉ `active` mới đăng tranh được, chặn bằng RLS (DB.3). Trước khi có P3.5, giáo viên đổi `status` bằng tay trong Supabase Table Editor.
  - Vai trò (chốt 12/12/2026): `super_admin` là **một tài khoản riêng** do trưởng bộ môn hoặc nhà trường giữ, có toàn quyền và là người duy nhất cấp/thu quyền `admin`; giáo viên (vd. giáo viên mỹ thuật) dùng Gmail của mình với vai trò `admin`: xác nhận/khoá học sinh, duyệt tranh, xử lý báo cáo, không đổi được vai trò của ai; học sinh là `student`. Người giữ project Supabase (D1) đứng trên `super_admin` và là đường cứu khi mất tài khoản này. Mọi tài khoản `admin`/`super_admin` bật xác minh 2 bước. Gmail mới phải có trong Test users của Google Auth Platform khi app còn ở chế độ Testing.
  - Tài khoản `super_admin` đầu tiên: người đó đăng nhập và qua `/welcome` một lần, rồi người giữ project chạy trong SQL Editor: `update public.profiles set role = 'super_admin', status = 'active' where id = (select id from auth.users where email = '<gmail>');`. Từ đó `super_admin` cấp/thu quyền `admin` ở `/admin/accounts` (P3.5); đổi chính `super_admin` thì vẫn làm trong SQL Editor như trên.
- [ ] **D6. Dịch vụ AI dùng gói trả phí** (dữ liệu không bị dùng để huấn luyện) **hay miễn phí?** Đề xuất trả phí vì là ảnh của học sinh: gói miễn phí của Gemini cho Google dùng dữ liệu gửi lên để cải thiện sản phẩm. Chi phí ước tính 2–5 USD/tháng ([chọn model](#chọn-model-tra-ngày-10122026)). Chặn: P4.1.
  - 12/12/2026: thử trước bằng gói miễn phí của Gemini (`gemini-3.5-flash-lite`), chỉ trên tranh đã công khai
    (`npm run ai:eval`). Trước khi bật cho học sinh đăng tranh thật thì chốt lại D6.
  - 13/12/2026, các khóa và hạn mức (chi tiết ở [chọn model](#chọn-model-tra-ngày-10122026)):
    - Gemini miễn phí: có cho cả model chữ lẫn model đọc thành tiếng, dùng được ở Việt Nam, nhưng Google dùng dữ liệu
      gửi lên. Trả phí (Tier 1): bật thanh toán trong AI Studio, nạp trước ít nhất $5, có hiệu lực gần như ngay; dữ
      liệu không bị dùng.
    - Claude: khóa lấy ở Claude Console, tài khoản và tiền riêng, không có gói miễn phí. Gói trả tháng trên claude.ai
      (Pro, Max…) không kèm khóa API.
    - Đề xuất: thử bằng Gemini miễn phí với tranh đã công khai; trước khi học sinh đăng tranh thật thì nạp $5 cho Gemini
      hoặc dùng khóa Claude, và đặt giới hạn chi tiêu hằng tháng.

---

## Giai đoạn 1: Website triển lãm, mã QR, tour

### Đã xong

- [x] **P1.0a.** Khung Next.js 16 + Tailwind, font tiếng Việt, giao diện kiểu phòng tranh.
- [x] **P1.0b.** Tầng dữ liệu `src/lib/artworks/repository.ts` (có cache) và schema Zod; tạm dùng dữ liệu mẫu.
- [x] **P1.0c.** Trang chủ: giới thiệu, các khu trưng bày, tác phẩm mới.
- [x] **P1.0d.** Trang triển lãm `/gallery`: lọc theo chủ đề, tìm theo tên tranh, chủ đề, người vẽ (gõ có dấu hoặc không dấu đều được).
- [x] **P1.0e.** Trang tác phẩm `/artworks/<mã>`: ảnh, thông tin, thuyết minh (giọng đọc của trình duyệt hoặc file âm thanh), mã QR, tải QR, sao chép liên kết.
- [x] **P1.0f.** Mã tác phẩm cố định 6 ký tự: sửa tên hay mô tả thì đường dẫn và QR vẫn giữ nguyên.
- [x] **P1.0g.** Tác phẩm bị ẩn/gỡ hiện thông báo; tác phẩm chờ duyệt và mã sai trả 404.
- [x] **P1.0h.** Tour `/tour`: thanh tiến độ, nút trước/sau, phím ← →.
- [x] **P1.0i.** API: `GET /api/artworks`, `GET /api/artworks/<mã>`, `GET /api/artworks/<mã>/qr`.
- [x] **P1.0j. Giao diện responsive** (đã thử bằng Playwright ở 344–1920 px: Galaxy Fold/S, iPhone SE/15/Pro Max, iPad mini/iPad dọc và ngang, laptop, màn hình lớn):
  - điện thoại: chữ và khoảng cách gọn hơn, lưới tranh 2 cột, chip chủ đề vuốt ngang, thanh Trước/Tiếp của tour dính đáy màn hình;
  - tablet: trang tác phẩm một cột với tranh vừa khung, mã QR tự xếp theo bề rộng chỗ chứa;
  - không trang nào bị cuộn ngang; ô tìm kiếm cỡ chữ 16 px để iPhone không tự phóng to.

### Còn lại

- [x] **P1.1. Đưa tác phẩm thật lên:** 37 tranh từ thư mục Drive, bằng `npm run import:drive` ([cách làm](IMAGE-STORAGE.md#đang-dùng-trước-khi-có-supabase-npm-run-importdrive)); bỏ hết dữ liệu và ảnh mẫu.
  - Khu trưng bày theo thư mục Drive: Anime, Manga, Game, Chân dung (thay các chủ đề mẫu); thêm lọc theo chất liệu (bút bi xanh, bút bi màu, chì màu, chì than, màu nước) và "nhân vật từ" (tên game).
  - Sửa tên tranh, tên người vẽ, mô tả trực tiếp trong `src/lib/artworks/catalog.json`; chạy lại script không ghi đè các sửa này.
  - Còn: tên người vẽ và đồng ý đăng (D3).
- [ ] **P1.2. Duyệt tour thật:** đã có bản nháp 10 điểm dừng trong `src/lib/artworks/catalog.ts` (Thu, Hạ, Đông → chì than → anime → game → manga → Go Beyond); giáo viên xem lại thứ tự và lời dẫn, rồi tự sửa ở `/admin/tour` (P3.6). Cần: P1.1.
- [ ] **P1.3. Thuyết minh cho tranh lịch sử.** Cần: D4.
  - Viết nội dung, giáo viên duyệt.
  - Thu âm hoặc tạo file âm thanh một lần, lưu thành file (không phụ thuộc giọng đọc của máy người xem).
  - Xong khi: mỗi tranh lịch sử có nút phát âm thanh, nội dung đã được duyệt.
- [ ] **P1.4. Ảnh xem trước khi chia sẻ link** (Zalo, Facebook): dùng ảnh JPG thật, vì các mạng xã hội không hiện ảnh SVG.
  - Xong khi: dán link một tác phẩm vào Zalo thấy đúng ảnh và tên tranh.
  - Đã có (12/12/2026): `npm run images` (`scripts/build-images.mjs`) tạo `public/artworks/share/<mã>.jpg` 1200×630
    cho từng tranh (cả bức tranh trên nền màu tường, viền khung) và `src/app/opengraph-image.jpg` cho các trang còn
    lại (3 tranh mở đầu tour); `import:drive` tự chạy nó. Trang tác phẩm và từng bước tour dùng ảnh của tranh đó.
    Sửa lỗi: trên Vercel chưa đặt `NEXT_PUBLIC_SITE_URL` nên `og:image` trỏ về `localhost`; nay `siteUrl()` lấy tên
    miền production của Vercel khi biến đó chưa có.
  - 13/12/2026: bản trên Vercel trả đúng thẻ `og:image` (JPG 1200×630 của từng tranh, tên miền thật) và ảnh tải về
    được (kiểm bằng curl giả trình thu thập của Facebook).
  - Còn: thử dán link vào Zalo và Facebook thật (phải làm bằng tay).
- [x] **P1.5. Trang in nhãn** `/labels` (không có trong menu, không cho Google lập chỉ mục): 4 nhãn A6 một tờ A4
  ngang, mỗi nhãn có khu, số thứ tự treo, tên tranh, người vẽ, chất liệu, mã QR và địa chỉ gõ tay. Theo hướng dẫn nhãn
  của MGNSW và Smithsonian: chữ in tối thiểu 16–18 pt, không in nghiêng, QR nằm cạnh chữ và không lấn chữ. Trang báo
  khi `NEXT_PUBLIC_SITE_URL` chưa đặt. Cần: D2 trước khi in thật.
  - Còn: in thử trên giấy A4, quét bằng 2 loại điện thoại khác nhau.
- [x] **P1.12. Trang tác phẩm cho người quét QR:** người xem đang đứng trước tranh thật, nên trên điện thoại nhãn
  (tên, người vẽ, chất liệu) đứng đầu. Sau đó là nút "Xem trong phòng 3D" (mở thẳng trước bức tranh,
  `/gallery/3d?tranh=<mã>`), nút "Chia sẻ" (bảng chia sẻ của điện thoại), rồi ảnh tranh cao tối đa 58% màn hình (bấm
  để mở ảnh lớn). Tiếp theo là thuyết minh, "Về bức tranh" và "Nhìn kỹ hơn": câu hỏi quan sát chậm theo chất liệu và
  nhân vật gốc, đúng với mọi tranh cùng chất liệu, nên trang không trống kể cả khi tranh chưa có mô tả. Thanh
  "Tranh trước / Tranh tiếp" dính đáy màn hình đi theo số thứ tự treo, giống số trên nhãn. Bỏ khung mã QR khỏi trang
  người xem.
  - Thứ tự treo dùng chung cho nhãn, trang tác phẩm và phòng 3D (`getExhibitionOrder`: tour trước, rồi các tranh
    còn lại).
  - Tham khảo: trang tác phẩm của Art Institute of Chicago (repo `art-institute-of-chicago/artic.edu`), web
    thuyết minh của ACMI (`ACMILabs/static-museum-audio-guide`), hướng dẫn nhãn của MGNSW.
  - Còn: nội dung. 36/37 tranh chưa có mô tả, chưa tranh nào có thuyết minh hay tên người vẽ. Cần một Google Form
    cho học sinh điền lời giới thiệu (khoảng 70 chữ, đoạn 2–3 câu), nhân vật, thời gian vẽ, ảnh từng bước.
  - Sau đó: nút phát thuyết minh dính đáy màn hình khi có file âm thanh; "Tranh khác của bạn này" khi có tên người
    vẽ; thả tim (dùng kênh Supabase đã có).
- [x] **P1.6.** `sitemap.xml` (`src/app/sitemap.ts`: trang chính và mọi tác phẩm, kèm ảnh), `robots.txt` (chặn
  `/labels`, `/lab/`, `/api/`), favicon riêng (`src/app/icon.svg`: tòa bảo tàng trên nền màu nhấn, kèm
  `favicon.ico` và `apple-icon.png` do `npm run images` tạo); đã xóa ảnh mặc định của Next.js trong `public/`.
- [x] **P1.7. Cài Playwright và viết test cho luồng chính** (`e2e/`, chạy `npm run test:e2e`, trên máy tính và
  điện thoại Pixel 7):
  - mở trang chủ → triển lãm → lọc → mở tác phẩm;
  - quét QR (mở link trong mã) → đúng tác phẩm: so mã QR server trả về với mã tạo lại từ địa chỉ đúng;
  - mã sai → 404; tác phẩm ẩn → thông báo (tự bỏ qua khi `catalog.json` chưa có tác phẩm ẩn; P3.10 kiểm tra
    lại khi có trang quản trị). Test này tìm ra lỗi: lần đầu mở một mã sai, bản production trả 200 (Cache
    Components gửi khung trang trước khi trang biết mã sai). Sửa bằng `src/proxy.ts`: kiểm tra mã tranh và bước
    tour trước khi trang chạy, mã sai trả 404 ngay. Test dùng một mã mới mỗi lần chạy để lỗi này không quay lại;
  - tour đi hết 1 → cuối;
  - ảnh xem trước là JPG; `robots.txt`, `sitemap.xml`;
  - phòng 3D: link `?tranh=` mở đúng tranh; sơ đồ triển lãm có "Bạn ở đây" và đưa sang khu khác; nghe thuyết minh một tranh (3D.5, 3D.11).
  - Quản lý bộ test: [TESTING.md](TESTING.md). Mỗi luồng một file, khai báo trong `e2e/flows.json` (mã việc, số test
    tối đa); `npm run test:check` chạy trong CI, báo test lỗi thời (việc đã bỏ, trang đã xóa, skip quá hạn, unit test
    mồ côi) và sau mỗi lần chạy ghi bảng theo luồng kèm test chập chờn, test chậm. Unit test bằng Vitest (`npm test`).
- [x] **P1.8. CI trên GitHub Actions:** mỗi PR chạy lint, typecheck, build, Playwright. Cần: P1.7.
  - Đã có (12/12/2026): `.github/workflows/ci.yml` chạy mỗi lần push lên `main` và mỗi PR: `npm ci`, lint (không cho
    cảnh báo), `npm run typecheck` (`next typegen` rồi `tsc`), `npm run build`, có cache build của Next.js; lần push mới
    hủy lần chạy cũ của cùng nhánh. Không cần khóa Supabase để build. Deploy vẫn do Vercel làm, không qua workflow này.
  - Sau build, chạy Playwright với bản build đó (`npm run start`); Chromium được cache theo phiên bản Playwright;
    test lỗi thì tải báo cáo lên mục Artifacts của lần chạy.
  - Còn: bật "Require status checks" cho nhánh `main` trên GitHub (chủ repo bật).
- [ ] **P1.9. Deploy lên Vercel** và đặt `NEXT_PUBLIC_SITE_URL`. Cần: D1, D2.
  - Xong khi: mở được trên điện thoại bằng 4G (không chung Wi-Fi), QR trỏ đúng tên miền thật.
  - Đã có bản trên Vercel (https://trien-lam-tranh-thcs.vercel.app) trong tài khoản Hobby của Mạnh. Gói Hobby chỉ
    deploy commit của chính chủ tài khoản với repo private, nên commit của người khác bị chặn ("Deployment was
    blocked"). Cần chọn: chủ tài khoản bấm deploy thủ công, chuyển project sang tài khoản người push nhiều nhất, hoặc
    gói Pro để làm chung ([Vercel](https://vercel.com/docs/deployments/troubleshoot-project-collaboration)).
    Hướng dẫn cho chủ project: [DEPLOY-VERCEL.md](DEPLOY-VERCEL.md).
- [ ] **P1.10. Kiểm tra trên điện thoại thật** (Android + iPhone): trang tải nhanh, chữ đọc được, nút bấm đủ to, giọng thuyết minh chạy. Cần: P1.9.
- [x] **P1.11.** Viết lại `README.md` (cách chạy, các lệnh, cấu trúc thư mục, tài liệu) và điền `CLAUDE.md` (quy ước
  của dự án, giữ khối hướng dẫn do Next.js tự thêm ở cuối).
- [x] **P1.13. Giao diện và thuyết minh tiếng Anh:** nút "EN / VI" trên thanh đầu trang đổi chữ giao diện sang tiếng
  Anh và ngược lại, máy nhớ lựa chọn (localStorage). Ở tiếng Anh, thuyết minh đọc bằng giọng tiếng Anh của máy. Đường dẫn không đổi, nên mã QR đã in vẫn đúng và mỗi trang vẫn là một trang tĩnh.
  - Đã làm (13/12/2026): trang chủ, triển lãm, trang tác phẩm, tour, trang 404, phòng 3D (cả chữ vẽ trên tường,
    sơ đồ, tên người xem cùng). Cách làm: `<T vi="…" en="…" />` (`src/components/i18n/t.tsx`) đưa cả hai thứ tiếng
    vào trang và CSS chỉ hiện thứ tiếng mà `<html lang>` chọn; chữ không nằm trên màn hình (`aria-label`,
    `placeholder`) và chữ vẽ trên canvas dùng `useT()`. Test: `e2e/language.spec.ts`.
  - Thuyết minh: phòng 3D ghép câu giới thiệu (tên tranh, người vẽ, chất liệu, quá trình vẽ) bằng tiếng Anh và đọc
    bằng giọng tiếng Anh; lời của học sinh đọc bằng tiếng Anh khi tranh có bản dịch (`descriptionEn`, `narrationEn`
    trong `catalog.json`, sửa tay được như `description`). Hiện mới dịch mô tả của Go Beyond (n6c2go).
  - Dịch tự động (13/12/2026): `npm run translate` gửi mô tả và lời thuyết minh chưa có bản dịch của tranh đã duyệt
    cho Gemini và ghi vào `descriptionEn`, `narrationEn`; bản dịch đã có (kể cả sửa tay) không bị ghi đè
    (`src/lib/ai/translate.ts`, có unit test). Chưa chạy thật: chờ `GEMINI_API_KEY`. Đọc lại bản dịch trước khi push.
    Tranh học sinh tự đăng (P2.4) sau này có thể dịch ngay lúc AI kiểm tra tranh (P4).
  - Thêm (13/12/2026): tên, lời giới thiệu và ghi chú của tour có bản tiếng Anh (`titleEn`, `introEn`, `noteEn` trong
    `catalog.ts`); tiêu đề tab trình duyệt đổi theo ngôn ngữ (`src/lib/i18n/titles.ts`, thêm trang mới thì thêm tên
    vào đó).
  - Không dịch: tên tranh, mô tả và lời thuyết minh chưa có bản dịch, ghi âm của học sinh; nội dung trang dành cho ban
    tổ chức (`/labels`, `/lab/process`); phần tài khoản P2 (`/login`, `/account`, `/welcome`, `/rules`, `/artists`,
    nút đăng nhập): khi làm thì bọc chữ bằng `<T>` như trên.

---

## Cơ sở dữ liệu (làm trước giai đoạn 2)

- [ ] **DB.1. Tạo project Supabase**, lưu khóa vào `.env.local` và biến môi trường trên Vercel. Không commit khóa. Cần: D1.
  - Đã có (12/2026): project đang dùng để phát triển, khóa trong `.env.local`. Còn: chốt D1 (tài khoản chung của
    nhóm hay trường) và đặt khóa trên Vercel khi deploy (P1.9).
- [ ] **DB.2. Viết `supabase/schema.sql`**. Nên ngồi chốt sơ đồ bảng cùng nhau trước khi viết. Sơ đồ và lý do: [DATABASE.md](DATABASE.md) (bảng `artworks` đang chờ duyệt, cho P2.4). Các bảng:
  - `profiles`: id (= tài khoản đăng nhập), tên hiển thị, ảnh đại diện, giới thiệu ngắn, vai trò (`student` / `admin` / `super_admin`, xem D5), trạng thái (chờ xác nhận / hoạt động / bị khóa) và lý do khóa.
  - `artworks`: mã 6 ký tự, chủ nhân, tên tranh, chủ đề, mô tả, thuyết minh, file âm thanh, ảnh, kích thước ảnh, trạng thái, lý do từ chối, thời gian tạo/duyệt.
  - `tours`, `tour_stops`: tour và thứ tự các điểm dừng.
  - `reports`: báo cáo nội dung từ người xem.
  - `artwork_views`: đếm lượt xem (phục vụ thống kê).
  - `audit_log`: ai duyệt/ẩn/xóa gì, lúc nào.
  - Đã có (13/12/2026) trong `supabase/schema.sql`: `profiles`, `artworks`, `audit_log`, `artwork_checks` (P4.3),
    `artwork_views` (P3.9), `tours` (P3.6: điểm dừng là một mảng JSON, không tách `tour_stops`, lý do ở DATABASE.md),
    `narrations` (P3.7). Còn: `reports` (P2.8).
- [ ] **DB.3. Phân quyền ngay trong cơ sở dữ liệu (Row Level Security).** Cần: DB.2.
  - Người xem chỉ đọc được tác phẩm đã duyệt.
  - Học sinh chỉ thấy và sửa hồ sơ, tác phẩm của chính mình.
  - Chỉ admin duyệt/ẩn/xóa tác phẩm, sửa tour, đổi vai trò, khóa tài khoản, đọc báo cáo và nhật ký.
  - Xong khi: có test chứng minh học sinh A không đọc/sửa được tác phẩm chờ duyệt của học sinh B.
  - Đã có (13/12/2026): bật RLS cho cả 7 bảng; học sinh chỉ đọc tranh của mình, không ghi thẳng vào bảng nào; mọi thay
    đổi của admin đi qua hàm kiểm tra lại `is_admin()`. Đã thử từng phần trên Postgres chạy tạm, chưa có test tự động
    chạy trên CI.
- [ ] **DB.4. Kho ảnh (Supabase Storage).** Thiết kế và các luồng: [IMAGE-STORAGE.md](IMAGE-STORAGE.md). Cần: DB.1.
  - 3 kho: `originals` riêng tư (ảnh gốc, ảnh chờ duyệt; người ngoài không mở được kể cả khi biết link), `artworks` và `process` công khai (chỉ ảnh đã duyệt).
  - Khi duyệt thì tạo ảnh WebP (2000 px cho trang, 1024 px cho phòng 3D) vào kho công khai; ẩn/gỡ thì xoá ảnh công khai.
  - Cơ sở dữ liệu chỉ lưu đường dẫn trong kho; một hàm `publicImageUrl()` tạo link.
  - Google Drive chỉ dùng để thầy cô gom tranh gốc, nhập sang kho bằng script (DB.6); web không đọc ảnh thẳng từ Drive.
  - Đã có (13/12/2026): kho `originals` (P2.4), `artworks` (P3.3) và thêm kho `narrations` cho file thuyết minh
    (P3.7). Còn: kho `process` (QV.4).
- [ ] **DB.5. Chuyển `repository.ts` sang đọc Supabase**, giữ nguyên tên và tham số các hàm. Trang và API không cần sửa. Cần: DB.2, DB.3.
  - Phần đầu (13/12/2026, cùng P3.3): `repository.ts` gộp tranh trong `catalog.json` với tranh học sinh đăng đã được
    duyệt, đọc qua `list_public_artworks()` (khóa công khai, chỉ trả cột người xem được thấy; tranh ẩn hoặc gỡ chỉ có
    mã và trạng thái) trong `src/lib/artworks/published.ts`. Còn lại: chuyển 37 tranh của catalog vào bảng (DB.6)
    rồi bỏ `catalog.json`.
- [ ] **DB.6. Nhập tác phẩm của P1.1 vào cơ sở dữ liệu** ([luồng nhập](IMAGE-STORAGE.md#luồng-nhập-tranh-có-sẵn-từ-google-drive)): đổi `scripts/import-drive.mjs` từ ghi `catalog.json` + `public/artworks/` sang ghi bảng `artworks` + Storage; giữ nguyên mã 6 ký tự đang có để QR đã in vẫn mở được. Cần: P1.1, DB.5.
- [ ] **DB.7. Sao lưu:** bật sao lưu tự động hoặc lịch xuất dữ liệu định kỳ; thử khôi phục một lần.
- [ ] **DB.8. Không để project ngủ:** gói miễn phí tự tạm dừng sau 7 ngày không ai truy cập, làm mã QR đã in không mở được. Nâng gói Pro trong thời gian triển lãm hoặc đặt lịch gọi định kỳ.
  - Đã có (13/12/2026): `vercel.json` đặt lịch Vercel gọi `/api/keep-alive` mỗi ngày; route chạy một truy vấn nhỏ
    (`get_public_profile` với mã rỗng, không đọc gì) và chỉ nhận lời gọi có `CRON_SECRET`. Đã thử truy vấn trên
    project thật.
  - Còn lại: thêm `CRON_SECRET` trên Vercel, deploy, xem lịch chạy trong Settings → Cron Jobs
    ([hướng dẫn](DEPLOY-VERCEL.md)).
- [x] **DB.9** · _nhantrnh_ · **Dọn tranh bỏ dở:** tranh `pending` mà sau 24 giờ vẫn chưa có ảnh (`original_path` trống: học sinh tắt máy giữa lúc tải lên) thì xoá, bằng `pg_cron` của Supabase (phải bật trong Dashboard) hoặc Vercel Cron. Chưa gấp: tranh bỏ dở không hiện ở đâu và không có file trong kho. Cần: P2.4.
  - Đã làm (13/12/2026) bằng Vercel Cron: `/api/clean-drafts` chạy mỗi ngày (`vercel.json`), xoá file còn sót trong
    `originals/<chủ>/<mã tranh>` rồi xoá dòng; mỗi lần tối đa 200 tranh. Lúc xoá kiểm tra lại điều kiện, nên tranh vừa
    tải xong ảnh thì giữ. Cần `SUPABASE_SECRET_KEY` và `CRON_SECRET` trên Vercel; chỉ chạy trên bản Production.

---

## Giai đoạn 2: Tài khoản học sinh, đăng tranh chờ duyệt

- [x] **P2.1. Đăng nhập bằng Google** (Supabase Auth): nút đăng nhập, phiên đăng nhập, bước chọn tên hiển thị và đồng ý quy định ở lần đầu. Cần: D5, DB.1.
  - Xong khi: đăng nhập, đăng xuất được; không lưu mật khẩu nào trên hệ thống.
  - Đã có code: `/login`, `/auth/callback`, `/welcome` (tên hiển thị + quy định tạm, P2.2 thay), `/account` (trạng thái + đăng xuất), nút tài khoản trên header, `src/proxy.ts` làm mới phiên (chỉ khi có cookie `sb-`, khách xem tranh không tốn lượt gọi Supabase), kiểm tra đăng nhập tập trung ở `src/lib/auth/session.ts`. Bảng `profiles` trong `supabase/schema.sql`: học sinh chỉ ghi được tên và phiên bản quy định, không tự đổi được vai trò/trạng thái.
  - Đã thử (12/12/2026): đăng nhập Google → chọn tên, đồng ý quy định → `/account` "Chờ giáo viên xác nhận" → đăng xuất → đăng nhập lại không qua bước chào mừng. Người chưa đăng nhập đọc/ghi `profiles` bị từ chối.
  - Còn: thêm địa chỉ Vercel vào Redirect URLs của Supabase khi deploy (P1.9); thử trên điện thoại thật (P1.10).
- [ ] **P2.2. Trang quy định sử dụng và bảo vệ trẻ em:** thông tin nào được hiển thị, nội dung nào bị cấm, cách báo cáo, cách xin xóa dữ liệu.
  - Đã có bản nháp `/rules` (nội dung trong `src/lib/auth/rules.ts`, phiên bản `2026-12-12-draft`): link từ footer, `/welcome` (tóm tắt 5 dòng + đọc đầy đủ), `/login`, `/account`. Có phần "Dành cho phụ huynh". `/account` hiện lý do khi tài khoản bị khoá (`status_note`); `schema.sql` thêm vai trò `super_admin` và cột `status_note`.
  - Còn: giáo viên duyệt nội dung (rồi đặt `RULES_DRAFT = false`, bỏ `-draft` khỏi `RULES_VERSION`); điền `CONTACT_EMAIL` khi có tài khoản `super_admin`; soạn mẫu giấy đồng ý của phụ huynh từ trang này.
  - `/rules` có trong sitemap; luồng e2e `rules` (footer → quy định → các mục báo cáo, xin xoá, phụ huynh).
  - Để sau: khi `RULES_VERSION` đổi, người đã đồng ý bản cũ phải đồng ý lại (trang quy định đã hứa điều này).
- [x] **P2.3** · _PhanDucManh0503_ · **Hồ sơ cá nhân.** Cần: P2.1.
  - Sửa tên hiển thị, ảnh đại diện, giới thiệu ngắn.
  - Trang công khai chỉ hiện các thông tin này và tác phẩm đã duyệt; không hiện email, lớp, trường, số điện thoại.
  - Đã chốt (12/12/2026):
    - **Ảnh đại diện** chọn từ bộ có sẵn (12 con vật × 6 màu, `src/lib/profile/fields.ts`), không tải ảnh lên: không có ảnh mặt trẻ em, không cần duyệt, không cần kho ảnh. Để sau P2.4: dùng một tranh đã duyệt của chính mình.
    - **Tên và giới thiệu** sửa xong thì chờ giáo viên duyệt (`pending_display_name`, `pending_bio`), trang công khai giữ bản cũ; bộ lọc tự chặn ngay số điện thoại, email, đường link. Học sinh không còn quyền ghi thẳng `display_name`.
    - **Trang công khai** `/artists/<mã 6 ký tự>`: chỉ đọc qua hàm `get_public_profile()` (tên, hình, giới thiệu; không trả id), chỉ tài khoản `active`; mã sai, tài khoản chờ xác nhận hoặc bị khoá đều 404. Không đưa vào sitemap, `noindex`: trang của trẻ em, người xem tìm tới qua tranh.
    - **Tranh trên hồ sơ:** `listArtworksByArtist(publicCode)` trong `repository.ts`, tạm trả rỗng; P2.4/DB.5 làm cho nó trả tranh thật.
  - Giáo viên duyệt bản sửa ở `/admin/accounts`, mục "Đổi tên, giới thiệu" (P3.5). Cách cũ trong SQL Editor, thay `<mã>` bằng mã hồ sơ:
    - Duyệt: `update public.profiles set display_name = coalesce(pending_display_name, display_name), bio = case when pending_bio is null then bio else nullif(pending_bio, '') end, pending_display_name = null, pending_bio = null where public_code = '<mã>';`
    - Từ chối: `update public.profiles set pending_display_name = null, pending_bio = null where public_code = '<mã>';`
    - Xem các bản đang chờ: `select public_code, display_name, pending_display_name, bio, pending_bio from public.profiles where pending_display_name is not null or pending_bio is not null;`
  - Trước khi trang quy định thôi là bản nháp (P2.2): phải có bước bắt đồng ý lại khi `RULES_VERSION` đổi, vì P2.3 đã công khai thêm hình đại diện và giới thiệu.
- [x] **P2.4** · _PhanDucManh0503_ · **Đăng tranh.** Cần: P2.1, DB.4.
  - Làm luôn phần P2.4 cần của các việc khác: bảng `artworks` (DB.2, theo [DATABASE.md](DATABASE.md) sau khi được duyệt), quyền đọc tranh của chính mình (DB.3), kho `originals` và link tải lên (DB.4), giới hạn 10 tranh/ngày/tài khoản trong `src/lib/limits.ts` (một phần P2.9; chỉ đếm tranh đã tải ảnh xong). Ô "Nhân vật từ" (không bắt buộc, gợi ý từ các bộ sưu tập đang có). Tranh bỏ dở: DB.9.
  - Form: chọn ảnh, nén trên máy trước khi gửi (`browser-image-compression`), nhập tên tranh, chọn chủ đề, viết giới thiệu (không bắt buộc), ô bắt buộc "Em là người vẽ bức tranh này và đồng ý chia sẻ".
  - Máy chủ: kiểm tra lại bằng Zod, chỉ nhận JPG/PNG/WebP, giới hạn dung lượng; lưu ảnh vào kho riêng tư, tạo mã 6 ký tự, trạng thái `chờ duyệt`.
  - Xong khi: gửi xong, tác phẩm ở trạng thái chờ duyệt và chưa xuất hiện ở trang công khai.
  - Đã làm: `/account/artworks/new` (chỉ tài khoản `active`; link ở `/account`), hai Server Action trong `src/lib/artworks/actions.ts` (tạo tranh `pending` + link tải lên, rồi mở ảnh bằng `sharp` kiểm tra và ghi nhận), khoá bí mật chỉ ở `src/lib/supabase/admin.ts`, mã mới tránh cả 37 mã trong `catalog.json`. Ảnh: JPG/PNG/WebP, ≤ 10 MB, cạnh dài ≤ 3000 px, cạnh ngắn ≥ 400 px. Chưa gọi AI (`src/lib/ai`) trên tranh học sinh: chờ D6 và trang quy định (P4.2, P4.3). Lỗi phía máy chủ ghi ra log (`[submit] …`), học sinh chỉ thấy "Chưa gửi được".
  - Đã thử (13/12/2026): tài khoản `active` gửi tranh → "Đã gửi tranh, đang chờ giáo viên duyệt" kèm mã; trong bảng là `pending`, có ảnh gốc trong `originals`; `/artworks/<mã>` trả 404, `/gallery` không có tranh; khoá công khai không đọc được bảng `artworks` và kho `originals`.
- [x] **P2.5. Trang "Tác phẩm của tôi":** xem trạng thái (chờ duyệt / đã duyệt / cần sửa / bị từ chối, kèm lý do). Cần: P2.4.
  - Đã làm: `/account/artworks` (link ở `/account` và sau khi gửi tranh): ảnh nhỏ, tên, khu, ngày gửi, mã, nhãn trạng thái, lời nhắn của giáo viên (`review_note`), link "Xem trong triển lãm" khi đã duyệt. Đọc bằng `listMyArtworks()` trong `repository.ts` qua phiên của học sinh (RLS), không cache. Ảnh nhỏ `thumb.webp` (480 px) tạo lúc gửi tranh, xem bằng link tạm 1 giờ do máy chủ ký; kho `originals` vẫn đóng với học sinh. Không đổi `schema.sql`.
  - Đã thử (13/12/2026): danh sách hiện đủ tranh, mới nhất trên cùng; tranh gửi sau P2.5 có ảnh nhỏ, tranh gửi trước hiện "Chưa có ảnh xem trước".
- [x] **P2.6** · _PhanDucManh0503_ · **Sửa thông tin tác phẩm:** mã và QR giữ nguyên; sửa tác phẩm đã duyệt thì quay lại chờ duyệt. Cần: P2.5.
  - Chốt (13/12/2026): P2.6 làm tranh `pending` (sửa, vẫn chờ duyệt, giữ chỗ trong hàng chờ) và `changes_requested` (sửa rồi gửi lại: thành `pending`, `submitted_at` = lúc gửi lại, tính vào 10 tranh/ngày, `review_note` giữ tới lần duyệt sau). Tranh đã duyệt tách sang P2.11, vì quay về chờ duyệt thì tranh biến khỏi triển lãm và QR đã in báo không tìm thấy. `rejected`, `hidden`, `removed` không sửa được.
  - Đã làm: `/account/artworks/<mã>/edit` (nút "Sửa" / "Sửa và gửi lại" trong "Tác phẩm của tôi"), `src/lib/artworks/edit-actions.ts`, quy tắc trong `editing.ts`. Ảnh mới không bắt buộc; nếu có thì tên mới (`original-<ngẫu nhiên>`), kiểm tra bằng `sharp`, lưu xong mới xoá ảnh cũ. Lưu chỉ khi tranh vẫn ở trạng thái học sinh đã thấy (giáo viên duyệt cùng lúc thì học sinh được báo). Mã sai định dạng trả 404 qua `src/proxy.ts`.
  - Đã thử (13/12/2026): sửa tên tranh đang chờ duyệt → vẫn `pending`, giữ `submitted_at`; tranh `changes_requested` sửa kèm ảnh mới → `pending`, `submitted_at` mới, ảnh `original-<ngẫu nhiên>.jpg` + `thumb.webp`, `original.jpg` cũ đã xoá; mã không phải của mình → trang báo không có tranh.
- [x] **P2.7** · _PhanDucManh0503_ · **Yêu cầu xóa tác phẩm:** nút gửi yêu cầu và lưu yêu cầu (admin xử lý ở P3.4). Cần: P2.5.
  - Ghi chú (13/12/2026): nút ở `/account/artworks`; lưu yêu cầu bằng bảng hoặc cột mới trong `schema.sql` và một hàm
    `security definer` chỉ cho chủ tranh gửi. Chốt tên bảng/cột và hàm đọc danh sách với nhantrnh, người làm phần admin
    (mục "Yêu cầu xoá" ở `/admin/artworks`, dùng lại "Gỡ hẳn" `admin_set_artwork_status`). Việc này đang chặn phần còn
    lại của P3.4.
  - Đã làm: cột `artworks.removal_requested_at` và hàm `request_artwork_removal(work_code, cancel)` (`security definer`, chỉ chủ tranh, ghi `audit_log` `request_removal` / `cancel_removal`). **Danh sách cho admin:** `artworks` có `removal_requested_at is not null` và `status in ('approved', 'hidden')`, cũ nhất trước; admin đọc thẳng được (policy "admins read"), gỡ bằng "Gỡ hẳn". Tranh chưa từng trưng bày (`pending`, `changes_requested`, `rejected`) thì học sinh tự xoá ngay (dòng + file, `audit_log` `delete_own_work`, mã ở `note`): không có link hay QR nào trỏ tới, và "Gỡ hẳn" chỉ nhận tranh đã duyệt hoặc đang ẩn. Không hỏi lý do. Tài khoản bị khoá vẫn làm được. Nút ở "Tác phẩm của tôi", hỏi lại một lần trước khi làm.
  - Đã thử (13/12/2026): xoá tranh đang chờ duyệt → mất dòng và thư mục ảnh trong `originals`, `audit_log` có `delete_own_work` với mã ở `note`; tranh đã duyệt → yêu cầu gỡ, huỷ, yêu cầu lại ghi đúng `removal_requested_at` và `request_removal` / `cancel_removal`, tranh vẫn trưng bày tới khi admin gỡ; người chưa đăng nhập gọi hàm bị từ chối.
- [ ] **P2.8. Báo cáo nội dung:** nút "Báo cáo" trên trang tác phẩm, lưu vào bảng `reports`.
  - Ghi chú (13/12/2026): bảng `reports` chưa có trong `schema.sql`. Lý do chọn trong danh sách cố định (không cho gõ
    chữ tự do, như phòng 3D). Chốt các cột với nhantrnh, người làm P3.8. Việc này đang chặn P3.8.
- [ ] **P2.9. Chống spam:** giới hạn số lần đăng tranh (vd. 10/ngày/tài khoản) và số lần gửi báo cáo; viết thành hàm dùng chung cho P2.4 và P2.8.
  - Ghi chú (13/12/2026): phần đăng tranh đã có (`checkSubmissionLimit` trong `src/lib/limits.ts`); mở rộng file này
    cho báo cáo. Người báo cáo có thể chưa đăng nhập, nên cần giới hạn không dựa vào tài khoản.
- [ ] **P2.10. Test Playwright:** đăng nhập → đăng tranh → thấy trạng thái chờ duyệt → người xem không thấy tranh đó. Cần: P2.4.
- [ ] **P2.11. Sửa tranh đã duyệt:** bản đang trưng bày giữ nguyên (QR đã in vẫn mở được) tới khi admin duyệt phần sửa, giống tên và giới thiệu ở P2.3. Cần chỗ lưu phần sửa đang chờ (cột hoặc bảng) và sửa hàng chờ duyệt, `review_artwork` (P3.3): đề xuất trong DATABASE.md và thống nhất với người làm P3 trước khi code. Trong lúc chưa có, giáo viên sửa giúp ở `/admin/artworks`. Cần: P2.6.

---

## Giai đoạn 3: Khu quản trị

- [x] **P3.1** · _nhantrnh_ · **Bảo vệ khu `/admin`:** chỉ tài khoản có vai trò `admin` hoặc `super_admin` vào được; kiểm tra ở cả máy chủ và cơ sở dữ liệu, không chỉ ẩn nút trên giao diện. Nên làm đầu tiên trong giai đoạn này.
  - Xong khi: tài khoản học sinh gọi thẳng API quản trị cũng bị từ chối.
  - Đã làm (13/12/2026): trang và Server Action kiểm tra bằng `src/lib/admin/access.ts` (admin hoặc super_admin,
    tài khoản `active`; người khác thấy 404, chưa đăng nhập thì sang trang đăng nhập). Cơ sở dữ liệu kiểm tra lại bằng
    `is_admin()` trong `supabase/schema.sql`: admin đọc được mọi hồ sơ và tranh, đọc ảnh gốc, ghi kho ảnh công khai,
    và chỉ admin gọi được `review_artwork()`. Mọi thao tác của admin chạy bằng phiên đăng nhập của chính họ, không
    dùng khóa bí mật. Đã thử trên Postgres 16 chạy tạm: học sinh và admin bị khóa gọi `review_artwork()` đều bị từ
    chối, học sinh không đọc được tranh hay ảnh gốc của người khác, người xem không đọc được bảng nào. Test: unit test
    trong `src/lib/admin/`, `e2e/admin.spec.ts`.
- [x] **P3.2** · _nhantrnh_ · **Trang tổng quan:** số tài khoản, số tác phẩm, số đang chờ duyệt, báo cáo chưa xử lý. Cần: P3.1.
  - Đã làm (13/12/2026): đầu trang `/admin` có số tranh chờ duyệt, tranh đang triển lãm, tài khoản, tài khoản chờ xác
    nhận, và số tranh đang chờ học sinh sửa. Báo cáo chưa xử lý: thêm khi có bảng `reports` (P2.8).
- [x] **P3.3** · _nhantrnh_ · **Hàng chờ duyệt.** Cần: P3.1.
  - Xem ảnh lớn và thông tin; ba nút Duyệt / Yêu cầu sửa (kèm lời nhắn) / Từ chối (kèm lý do).
  - Duyệt thì tạo ảnh công khai từ bản gốc, ghi `audit_log`, cập nhật trang công khai ngay (`updateTag("artworks")` trong Server Action). Luồng chi tiết: [IMAGE-STORAGE.md](IMAGE-STORAGE.md#luồng-admin-duyệt-tranh).
  - Đã làm (13/12/2026): `/admin` liệt kê tranh đã tải ảnh xong, cũ nhất trước, ảnh gốc mở bằng link 10 phút. Duyệt:
    máy chủ tạo `display.webp` 2000 px, `texture.webp` 1024 px và `share.jpg` 1200×630 vào kho công khai `artworks`
    (`<mã>/v<n>/`), rồi `review_artwork()` đổi trạng thái và ghi `audit_log` trong một bước (bấm hai lần hay hai admin
    cùng bấm thì chỉ một lần có hiệu lực). Yêu cầu sửa và từ chối bắt buộc có lời nhắn (≤ 300 ký tự) cho học sinh.
    Tranh đã duyệt hiện ngay ở triển lãm, phòng 3D, trang tác phẩm và trang hồ sơ của học sinh (DB.5, phần đầu).
  - **Cần làm trên Supabase trước khi dùng:** chạy lại `supabase/schema.sql` (thêm `is_admin`, `audit_log`,
    `review_artwork`, `list_public_artworks`, kho `artworks`); cấp quyền admin như ở D5. Chưa chạy: trang vẫn chạy
    như cũ khi thiếu các hàm này (log ghi "list_public_artworks() is missing").
  - Chưa thử với tài khoản admin thật (cần bước trên). Khi thử: xem ảnh trong phòng 3D có hiện không (ảnh nằm ở
    tên miền Supabase, cần CORS; kho công khai của Supabase cho phép mặc định).
- [x] **P3.4** · _nhantrnh_ · **Quản lý tác phẩm:** tìm, sửa, ẩn, hiện lại, gỡ, xử lý yêu cầu xóa; mọi thao tác ghi `audit_log`. Cần: P3.1.
  - Đã làm (13/12/2026): `/admin/artworks`, các mục Đang trưng bày, Đã ẩn, Chờ duyệt, Cần sửa, Từ chối, Đã gỡ (kèm số
    tranh); tìm theo mã 6 ký tự hoặc tên tranh. Mỗi tranh có Sửa thông tin (tên, khu, chất liệu, nhân vật từ, mô tả;
    kiểm tra như form đăng tranh), Ẩn khỏi triển lãm (lý do không bắt buộc), Hiện lại, Gỡ hẳn (phải đánh dấu ô xác
    nhận; gỡ rồi không hiện lại được).
  - Mỗi việc là một hàm trong `supabase/schema.sql` kiểm tra người gọi và ghi `audit_log` cùng lúc:
    `admin_set_artwork_status` (ẩn, hiện lại, gỡ) và `admin_edit_artwork`. Ẩn và gỡ xoá ảnh công khai trong kho
    `artworks` (link và mã QR hiện "không còn trưng bày" / "đã gỡ"); hiện lại tạo ảnh mới từ ảnh gốc với số phiên bản
    mới, nên không có ảnh cũ nào còn trong bộ nhớ đệm. Mã tranh giữ nguyên.
  - Chưa làm: xử lý yêu cầu xoá chờ P2.7 (học sinh gửi yêu cầu); tới lúc đó admin gỡ tay. 37 tranh nhập từ Google
    Drive vẫn sửa trong `catalog.json` tới DB.6.
  - Đã thử trên Postgres 16 chạy tạm: học sinh bị từ chối; ẩn hai lần, hiện lại tranh không có ảnh gốc, sửa hay hiện
    lại tranh đã gỡ đều bị từ chối; người xem chỉ thấy mã và trạng thái của tranh đã gỡ. Unit test trong
    `src/lib/admin/`; e2e: `e2e/admin.spec.ts`. Chưa thử với tài khoản thật: cần chạy lại `supabase/schema.sql`.
- [x] **P3.5** · _nhantrnh_ · **Quản lý tài khoản:** xem danh sách, xác nhận tài khoản chờ, đổi tên hiển thị, khóa/mở khóa kèm lý do, cấp/thu quyền admin. Xóa tài khoản phải xác nhận 2 bước. Cần: P3.1.
  - Chỉ `super_admin` cấp/thu quyền `admin` và đụng được tới tài khoản admin; kiểm tra trong một hàm của cơ sở dữ liệu (vd. `set_role`), không chỉ ẩn nút. Mọi lần đổi quyền ghi `audit_log`.
  - Đã làm (13/12/2026): `/admin/accounts`, các mục Chờ xác nhận (cũ nhất trước), Đổi tên, giới thiệu, Đang khoá,
    Admin, Tất cả. Mỗi tài khoản có tên và email Google (chỉ admin thấy, để đối chiếu danh sách lớp và giấy đồng ý,
    D5), số tranh đã gửi; nút Xác nhận, Mở khoá, Duyệt / Bỏ tên và giới thiệu mới (P2.3); mở ra mới thấy Đổi tên hiển
    thị (kiểm tra như form của học sinh), Khoá (bắt buộc lý do, học sinh thấy ở `/account`), Cấp / Thu quyền admin
    (chỉ `super_admin`), Xoá tài khoản.
  - Mỗi việc là một hàm trong `supabase/schema.sql` kiểm tra người gọi và ghi `audit_log` cùng lúc:
    `can_manage_account()` (admin đổi được học sinh; tài khoản admin chỉ `super_admin` đổi được; không ai tự đổi
    tài khoản mình; `super_admin` chỉ đổi trong SQL Editor), `admin_set_account_status`, `admin_rename_account`,
    `admin_review_profile`, `set_role` (chỉ `super_admin`; chỉ tài khoản đã xác nhận mới thành admin).
  - Xoá 2 bước: mở mục Xoá rồi gõ đúng tên hiển thị. Máy chủ hỏi `admin_account_for_deletion()` (có được xoá
    không), rồi dùng khóa bí mật xoá ảnh gốc, ảnh công khai, rồi tài khoản Google đăng nhập; hồ sơ và tranh đi theo
    (`on delete cascade`). `audit_log` chỉ ghi mã hồ sơ. Cần `SUPABASE_SECRET_KEY` trên Vercel (P2.4 cũng cần).
  - Đã thử trên Postgres 16 chạy tạm: học sinh bị từ chối mọi việc; admin không đổi được admin khác, chính mình hay
    `super_admin`; khoá thiếu lý do bị từ chối; duyệt giới thiệu rỗng thì xoá giới thiệu cũ; `super_admin` cấp và thu
    quyền admin, admin bị khoá mất quyền ngay. Unit test trong `src/lib/admin/`; e2e: `e2e/admin.spec.ts`.
  - Chưa thử với tài khoản thật: cần chạy lại `supabase/schema.sql` như ở P3.3.
- [x] **P3.6** · _nhantrnh_ · **Quản lý tour:** thêm/bớt điểm dừng, kéo thả đổi thứ tự, sửa lời dẫn. Cần: P3.1.
  - Đã làm (13/12/2026): trang `/admin/tour` sửa tên, lời giới thiệu và các điểm dừng (lời dẫn tiếng Việt và tiếng
    Anh), đổi thứ tự bằng kéo thả hoặc nút lên, xuống (điện thoại, bàn phím), tìm tranh để thêm (cả tranh học sinh đăng,
    không chỉ 37 tranh của `catalog.json`). Lưu một lần cả tour, qua `admin_save_tour()`; hai admin cùng sửa thì người
    lưu sau được báo, không ghi đè. Thứ tự tour cũng là số trên nhãn in và thứ tự trong phòng 3D: trang nhắc in lại nhãn.
    Chưa lưu lần nào (hoặc chưa chạy lại `supabase/schema.sql`) thì trang web dùng tour trong `catalog.ts`. Đã thử SQL
    trên Postgres chạy tạm; unit test trong `src/lib/admin/tour/` và `src/lib/artworks/tours.test.ts`; xem giao diện
    bằng tour mặc định. Cần chạy lại `supabase/schema.sql`.
- [x] **P3.7** · _nhantrnh_ · **Quản lý thuyết minh:** tải file âm thanh lên cho một tác phẩm, hoặc tạo bằng công cụ đọc văn bản rồi nghe thử trước khi lưu. Cần: P3.1.
  - Đã làm (13/12/2026): trang `/admin/narration` (mục "Thuyết minh" trong menu quản trị) liệt kê mọi tranh đang
    triển lãm, cả 37 tranh của `catalog.json` lẫn tranh học sinh đăng, tranh chưa có thuyết minh xếp đầu, kèm ô tìm.
    Mở một tranh (`?ma=<mã>`) để viết lời thuyết minh tiếng Việt và tiếng Anh, nghe thử bằng giọng đọc của trình duyệt
    (đúng thứ người xem nghe khi tranh không có file), chọn file ghi âm (MP3, M4A, AAC, OGG, WEBM, WAV, tối đa 10 MB)
    và nghe thử ngay trên máy trước khi lưu. Bấm lưu thì file mới tải thẳng lên kho `narrations` qua link ký sẵn, rồi
    lưu cả thuyết minh một lần qua `admin_save_narration()`; file cũ bị thay thì xoá. Hai admin cùng sửa thì người lưu
    sau được báo, không ghi đè. Có nút dùng lại thuyết minh gốc của tranh.
  - Thuyết minh lưu ở bảng `narrations`, mỗi tranh một dòng theo mã, thay cho thuyết minh gốc ở trang tranh, tour và
    phòng 3D (`src/lib/artworks/narrations.ts`, gộp trong `repository.ts`). Tạo giọng đọc bằng AI thành file là
    3D.8. Đã thử SQL trên Postgres chạy tạm; unit test trong `src/lib/admin/narration/` và
    `src/lib/artworks/narrations.test.ts`; xem giao diện với một file thử. Chưa thử tải file thật lên Supabase: cần
    chạy lại `supabase/schema.sql`.
- [ ] **P3.8. Xử lý báo cáo nội dung:** xem, ẩn tác phẩm bị báo cáo, đánh dấu đã xử lý. Cần: P2.8, P3.4.
- [x] **P3.9** · _nhantrnh_ · **Thống kê:** đếm lượt xem, số liệu theo tác phẩm và chủ đề, tác phẩm mới theo tháng; xuất Excel nếu cần. Cần: P3.1.
  - Đã làm (13/12/2026): `/admin/stats` có lượt xem 30 ngày qua (cột theo ngày) và 10 tranh xem nhiều nhất, tranh đang
    triển lãm theo khu và chất liệu (kể cả 37 tranh của `catalog.json`), tranh học sinh gửi và được duyệt theo tháng,
    số lần AI xem tranh và chi phí AI theo tháng (P4.3), tranh và tài khoản theo trạng thái. Nút "Tải file Excel"
    (`/api/admin/stats-xlsx`, file `.xlsx` thật: Excel tiếng Việt mở CSV bị dồn một cột).
  - Lượt xem: mở trang một bức tranh là một lượt, mỗi tab một lần mỗi tranh. Máy chủ (`/api/views`) cộng vào bảng
    `artwork_views` một số cho mỗi tranh mỗi ngày; không lưu gì về người xem. Chỉ đếm trên bản Production
    (`VERCEL_ENV=production`) và chỉ tranh đang triển lãm; cần `SUPABASE_SECRET_KEY`. Phòng 3D chưa đếm.
  - Số liệu cộng trong `admin_stats()` (chỉ admin gọi được). Đã thử trên Postgres chạy tạm; unit test trong
    `src/lib/admin/stats/stats.test.ts` (cả file Excel, mở lại bằng openpyxl); xem giao diện bằng dữ liệu giả. Cần chạy lại
    `supabase/schema.sql`.
  - Bố cục dashboard (13/12/2026), theo thứ tự đọc của báo cáo: **Việc cần làm** (tranh chờ duyệt, tranh AI gắn cờ,
    tài khoản và hồ sơ chờ, ngân sách AI; việc trễ nhất trước, mỗi việc một nút đi tới chỗ xử lý) › **Tổng quan** (thẻ
    số kèm so với kỳ trước) › **Xu hướng** (lượt xem theo ngày, từng khu kèm đường nhỏ) › **Quy trình duyệt** (mất bao
    lâu từ lúc gửi tới lúc có quyết định, kết quả, theo tháng) › **Từng bức tranh**. Chọn kỳ 7 / 30 / 90 ngày
    (`?ky=`), so với kỳ dài bằng nó ngay trước đó. Trang `/admin` dùng lại phần "Việc cần làm" và bốn thẻ số.
  - Ngưỡng tô màu nằm ở `src/lib/admin/stats/thresholds.ts` (chú giải đọc từ cùng chỗ): chờ duyệt dưới 24 giờ là kịp, 24–48
    giờ sắp trễ, từ 48 giờ trễ (mục tiêu trả lời trong 2 ngày); chi phí AI dưới 80% ngân sách 5 USD/tháng là ổn;
    so kỳ trước tăng từ +25% / +10% đến +25% / −10% đến +10% / giảm từ −10%, kỳ trước dưới 10 thì không so. Đỏ, vàng,
    xanh, tím chỉ dùng cho mức đánh giá; số lượng vẽ màu chàm. Biểu đồ có chú thích khi rê chuột, chạm hoặc dùng bàn
    phím, có nút xem dạng bảng; bảng nào cũng sắp xếp được.
- [ ] **P3.10. Test Playwright:** admin duyệt → tác phẩm xuất hiện ở `/gallery`; admin ẩn → link cũ hiện thông báo. Cần: P3.3, P3.4.

---

## Giai đoạn 4: Tích hợp AI

Nguyên tắc chung: AI chỉ **đề xuất và cảnh báo**; người quản trị (hoặc học sinh, với phần mô tả) luôn là người quyết định.

### Chọn model (tra ngày 10/12/2026)

Giá và tên model đổi nhanh: xem lại trang giá trước khi làm. Chất lượng tiếng Việt chưa có đánh giá độc lập cho model nào, nên mỗi việc đều thử trên tranh thật trước khi chốt.

| Việc | Nên dùng | Phương án khác | Ước tính/tháng |
|---|---|---|---|
| P4.2 + P4.3: gợi ý thể loại, chất liệu, tên tranh và gắn cờ "cần xem kỹ", gộp một lần gọi, trả JSON | Claude Haiku 5.5 (`claude-haiku-5-5`, $0.10 / $0.50 cho 1M token vào/ra) | Gemini 3.5 Flash-Lite; thêm `omni-moderation-latest` của OpenAI (miễn phí) để chặn ảnh nhạy cảm | < $0.5 |
| P4.5: sửa chính tả, gợi ý mô tả; viết lời thuyết minh | Gemini 3.8 Flash | Claude Sonnet 5.5 (`claude-sonnet-5-5`, $2 / $10). Cho hai model viết thử 10 tranh, chấm mà không biết bài nào của model nào | $1–2.6 |
| 3D.8: giọng đọc tiếng Việt, tạo một lần mỗi tranh | Gemini 3.8 Flash TTS (khoảng $0.7 cho 100 đoạn 30 giây) | VieNeu-TTS (mã nguồn mở, chạy trên máy, $0); FPT.AI (miễn phí 100k ký tự/tháng). Nghe thử cả ba | $0–1.4 |
| P4.6, P4.7: trợ lý admin | Gemini 3.8 Flash | Claude Haiku 5.5 | < $0.6 |
| QV: tìm 4 góc tờ giấy trong ảnh chụp | OpenCV.js trên trình duyệt (không cần AI) | Model thị giác chỉ trả khung chữ nhật, không trả góc xiên | $0 |
| Tranh tương tự, tìm theo ý nghĩa (việc mới, P4.8) | `gemini-embedding-2` + pgvector của Supabase | | < $0.05 |

- Giá giới thiệu của Gemini 3.8 Flash và 3.8 TTS hết hạn 31/12/2026, từ 1/1/2027 tăng gấp đôi.
- Hạn mức gói miễn phí của Gemini (tra 13/12/2026): tính theo project chứ không theo khóa (nhiều khóa cùng project vẫn
  chung hạn mức); có giới hạn số lần gọi mỗi phút, số token mỗi phút và số lần gọi mỗi ngày; hạn mức ngày đặt lại lúc
  nửa đêm giờ Mỹ (Pacific), khoảng 15:00 giờ Việt Nam. Trang tài liệu không ghi số cho từng model: xem ở trang
  [Rate limit](https://aistudio.google.com/rate-limit) của AI Studio khi đã đăng nhập. Vượt hạn mức thì Google trả lỗi
  429, tính năng AI tạm không chạy, web vẫn chạy.
- Code tự giới hạn thêm (`src/lib/ai/index.ts`, đếm trong bộ nhớ từng máy chủ): gợi ý khi đăng tranh 20 lần/học
  sinh/ngày; AI xem tranh chờ duyệt 2 lần/tranh, 300 lần/ngày (hàng chờ gửi từng tranh một vì gói miễn phí chỉ cho vài
  lần mỗi phút); tóm tắt thống kê 60 lần/ngày; trợ lý 40 câu/admin, 200 câu/ngày; giọng đọc 40 lần/admin, 150
  lần/ngày.
- Code hiện chưa khớp bảng trên: có `GEMINI_API_KEY` thì mọi việc chữ dùng Gemini 3.5 Flash-Lite (để thử miễn phí),
  chỉ khi không có mới dùng Claude Haiku 5.5. Chốt D6 xong thì chỉnh cho mỗi việc dùng đúng model đã chọn.
- Gọi AI chỉ ở máy chủ; kết quả kiểm tra bằng Zod. Với Claude Sonnet 5.5 và Opus 5.5, không ép gọi tool (`tool_choice` `any`/`tool` bị từ chối): dùng structured outputs hoặc `auto` + `strict: true`.
- Luật Bảo vệ dữ liệu cá nhân (91/2025/QH15, hiệu lực 1/1/2026): đăng thông tin của trẻ từ 7 tuổi cần cả trẻ và phụ huynh đồng ý. Gắn với D3, nhất là khi làm giọng nói, video hay tượng 3D từ tranh.

### Công nghệ AI đang hot: có nên áp dụng không

| Ý tưởng | Kết luận | Lý do |
|---|---|---|
| Tranh tương tự, tìm kiếm theo ý nghĩa (embedding) | **Nên làm** (P4.8) | Rẻ, không sửa tranh, giúp người xem đi tiếp sang tranh khác |
| Tranh nhân vật thành tượng 3D trong phòng tranh (TRELLIS.2, Meshy, Rodin; khoảng $0.3–0.5 một tượng) | Thử cho vài tranh | Mặt sau tượng do AI tự bịa; nhân vật game/anime có bản quyền; phải ghi "AI diễn giải" và có đồng ý của tác giả |
| Làm tranh chuyển động (Wan, Kling, Gemini Omni; $0.1–0.5 cho 5 giây) | Chỉ khi có đồng ý | Sửa vào tranh của học sinh; luôn cho xem tranh gốc trước, có nhãn AI. API của Sora đã đóng |
| Làm đẹp ảnh chụp bằng model sửa ảnh (Nano Banana 3, FLUX.2) | Không dùng lên tranh | Model vẽ lại cả nét và màu; chỉnh sáng, nắn thẳng bằng xử lý ảnh thông thường |
| Hướng dẫn viên trò chuyện bằng giọng nói (Gemini Live, OpenAI Realtime) | Không làm | Học sinh nói chuyện với AI trả lời tự do, giọng các em bị ghi lại; dùng file thuyết minh tạo sẵn |


- [ ] **P4.1. Kết nối dịch vụ AI** (theo bảng chọn model ở trên) trong `src/lib/ai/`. Khóa API chỉ nằm ở máy chủ. Đặt giới hạn số lần gọi và theo dõi chi phí hằng tháng. Cần: D6.
  - Đã có code (12/12/2026): `checkUpload()` trong `src/lib/ai/` gọi AI một lần, trả gợi ý khu, chất liệu, tên, fandom
    và cờ "cần xem kỹ" kèm lý do; kết quả kiểm tra bằng Zod. Có `GEMINI_API_KEY` thì dùng Gemini 3.5 Flash-Lite (gói
    miễn phí), không thì Claude Haiku 5.5 (`ANTHROPIC_API_KEY`); không có khóa hoặc gọi lỗi thì trả `null`, không chặn
    việc đăng. Mỗi tài khoản tối đa 20 lần/ngày (đếm trong bộ nhớ từng máy chủ), mỗi lần gọi
    ghi chi phí vào log.
  - Còn lại: tạo khóa Gemini và chạy `npm run ai:eval`; chốt D6 và D1 (ai giữ tài khoản AI) trước khi thêm khóa vào
    Vercel; nếu trả phí thì đặt giới hạn chi tiêu hằng tháng trong trang quản lý. Lưu chi phí vào database khi có DB
    (lần xem trong hàng chờ duyệt đã lưu ở `artwork_checks.cost_usd`, P4.3).
- [ ] **P4.2. Đề xuất chủ đề khi đăng tranh.** Cần: P4.1, P2.4.
  - Ghi chú (13/12/2026): hàm đã có, `checkUpload(userId, input)` trong `src/lib/ai/index.ts` (gợi ý khu, chất liệu,
    tên, nhân vật, cờ "cần xem kỹ"; 20 lần/học sinh/ngày; không có khoá hay gọi lỗi thì trả `null`). Còn: gọi nó trong
    `src/lib/artworks/actions.ts` sau khi kiểm tra ảnh, hiện gợi ý trong form. Nên lưu kết quả vào `artwork_checks` để
    hàng chờ duyệt không gọi AI lần nữa (`admin_save_artwork_check` chỉ cho admin: lưu bằng khoá bí mật ở máy chủ hoặc
    thêm hàm riêng).
  - AI xem ảnh và gợi ý chủ đề ngay trong form đăng tranh; học sinh/admin sửa được trước khi lưu.
  - Kết quả AI được kiểm tra bằng Zod, lỗi thì bỏ qua (không chặn việc đăng).
- [x] **P4.3** · _nhantrnh_ · **Hỗ trợ kiểm duyệt.** Cần: P4.1, P3.3.
  - AI kiểm tra ảnh và mô tả, gắn cờ "cần xem kỹ" kèm lý do ngắn, hiện trong hàng chờ duyệt.
  - Không tự duyệt hay tự từ chối.
  - Đã làm (13/12/2026): mỗi tranh trong hàng chờ `/admin` có ô "AI: cần xem kỹ" kèm lý do (vàng), hoặc "AI không
    thấy gì cần chú ý", cùng khu, chất liệu, nhân vật AI đoán (báo khi khác khu học sinh chọn). Bộ lọc an toàn của AI
    không chịu xem cũng tính là cần xem kỹ. Chỉ là gợi ý: nút Duyệt, Yêu cầu sửa, Từ chối vẫn như cũ.
  - Tranh chưa có kết quả thì trang hỏi `/api/admin/ai-check` (chỉ admin), lần lượt từng tranh, trong lúc admin vẫn
    duyệt tranh khác. Máy chủ đọc ảnh gốc bằng phiên của admin, thu về 1024 px, gọi AI như form đăng tranh
    (`checkForReview()` trong `src/lib/ai/`), rồi lưu vào bảng `artwork_checks` (chỉ admin đọc; học sinh không thấy).
    Mỗi ảnh chỉ gọi một lần; học sinh gửi ảnh mới thì xem lại. Tối đa 2 lần/tranh và 300 lần/ngày mỗi máy chủ.
  - AI chưa bật (không có `GEMINI_API_KEY` hay `ANTHROPIC_API_KEY`) thì hàng chờ như trước. Đã thử SQL trên Postgres
    chạy tạm, unit test trong `src/lib/admin/review/ai.test.ts`, xem giao diện bằng dữ liệu giả. Chưa thử với tài
    khoản và khoá AI thật: cần chạy lại `supabase/schema.sql`.
- [ ] **P4.4. Bộ ảnh kiểm thử cho AI** (khoảng 30–50 ảnh đã biết đáp án) để đo AI đoán chủ đề và gắn cờ đúng bao nhiêu phần trăm trước khi bật cho người dùng thật. Cần: P4.2, P4.3.
  - Có sẵn: 37 tranh đã nhập từ Drive, đáp án thể loại và chất liệu lấy từ thư mục (`catalog.json`).
  - Xong khi: có con số độ chính xác ghi lại trong file này.
  - Đã có script: `npm run ai:eval` chạy đúng lệnh gọi của form đăng tranh trên các tranh đã duyệt, in tỉ lệ đúng khu,
    đúng chất liệu, số tranh bị gắn cờ nhầm (tranh đã duyệt đều ổn) và chi phí (37 tranh: 0 USD trên gói miễn phí của
    Gemini, khoảng 0,01 USD trên Claude). Chưa chạy: chờ khóa API. Chưa có ảnh "cần xem kỹ" thật để đo phần bắt đúng.
- [ ] **P4.5. Hỗ trợ viết giới thiệu:** gợi ý câu, sửa chính tả trong form đăng tranh; học sinh xem, sửa, bấm xác nhận mới lưu. Cần: P4.1.
- [x] **P4.6** · _nhantrnh_ · **Tóm tắt thống kê** cho admin bằng lời (vd. "Tháng này có 34 tác phẩm mới, chủ đề Động vật tăng mạnh"). Cần: P4.1, P3.9.
  - Đã làm (13/12/2026): phần "Tóm tắt" đầu trang `/admin/stats`. Máy chủ tự rút các ý chính từ đúng số liệu của
    dashboard (`src/lib/admin/stats/summary.ts`: lượt xem so kỳ trước, tranh gửi và duyệt, thời gian chờ duyệt, việc
    đang chờ, khu xem nhiều nhất, khu tăng hoặc giảm mạnh, tranh xem nhiều nhất, tranh chưa ai xem, chi phí AI); các ý
    này luôn hiện, kể cả khi không có AI. Có AI thì AI viết lại thành một đoạn 2–4 câu (`src/lib/ai/stats-summary.ts`),
    hiện sau khi trang đã tải.
  - AI chỉ được chép số: đoạn văn có con số nào không nằm trong các ý thì bỏ, chỉ hiện các ý. Chỉ gửi số đếm, tỉ lệ,
    tên khu và tên tranh đã công khai, không gửi ảnh hay tên học sinh, nên dùng gói miễn phí của Gemini được.
  - Cùng các ý thì dùng lại đoạn đã viết (cache vài giờ); tối đa 60 lần gọi/ngày mỗi máy chủ. Chi phí mỗi lần gọi ghi
    vào log, chưa cộng vào thẻ chi phí AI (thẻ đó đọc `artwork_checks`). Unit test cạnh từng file; chưa thử với khoá
    AI thật.
- [x] **P4.7** · _nhantrnh_ · **Trợ lý hỏi đáp cho admin.** Cần: P4.1.
  - Chỉ đọc dữ liệu qua vài truy vấn cố định (đếm tác phẩm chờ duyệt, thống kê theo chủ đề, báo cáo theo tháng).
  - Không tự xóa, sửa hay đổi quyền; nếu được yêu cầu thì chỉ hướng dẫn admin tự làm.
  - Đã làm (13/12/2026): trang `/admin/assistant` (mục "Trợ lý" trong menu quản trị), có câu hỏi gợi ý. Máy chủ đọc
    số liệu bằng các truy vấn cố định (`admin_stats()` cho 7, 30 và 90 ngày theo phiên của admin, tranh đang triển
    lãm) và viết thành các câu bằng chính các hàm của trang thống kê (`src/lib/admin/assistant/data.ts`): việc đang
    chờ, từng kỳ (lượt xem, tranh gửi và duyệt, thời gian duyệt, từng khu, 5 tranh xem nhiều nhất), tranh theo khu và
    chất liệu, trạng thái tranh và tài khoản, 12 tháng gần nhất kèm chi phí AI, và hướng dẫn các trang quản trị.
  - AI không có công cụ hay quyền gì: chỉ nhận câu hỏi và các câu đó, trả lời kèm phần đã dùng (hiện thành link tới
    trang có số liệu). Câu trả lời có con số không nằm trong số liệu hay câu hỏi thì không hiện. Hỏi việc phải sửa
    (duyệt, ẩn, khoá…) thì trợ lý chỉ cách làm ở trang nào. Không gửi ảnh, tên học sinh hay thông tin tài khoản, nên
    dùng gói miễn phí của Gemini được. Mỗi câu hỏi trả lời riêng, không nhớ hội thoại.
  - Tối đa 40 câu/ngày mỗi admin và 200 câu/ngày mỗi máy chủ; chi phí ghi vào log. Trang có mục "Trợ lý đọc những số
    liệu nào?" liệt kê đúng các câu gửi cho AI. Unit test cạnh từng file; xem giao diện bằng câu trả lời giả. Chưa thử
    với khoá AI thật.
- [ ] **P4.8. Tranh tương tự và tìm theo ý nghĩa:** tạo embedding cho mỗi tranh khi được duyệt, lưu bằng pgvector; trang tác phẩm hiện "Tranh tương tự", ô tìm kiếm hiểu câu như "cô gái tóc xanh". Cần: P4.1, DB.2.

---

## Giai đoạn 5: Thử nghiệm với học sinh

- [ ] **P5.1.** Chọn nhóm thử nghiệm (vd. 1 lớp, 10–20 học sinh) và 1–2 giáo viên làm admin.
- [ ] **P5.2.** Viết kịch bản thử: đăng nhập, đăng tranh, xem trạng thái, xem triển lãm, quét QR, đi tour.
- [ ] **P5.3.** Phiếu góp ý (Google Form): dễ dùng không, chỗ nào khó, lỗi gặp phải.
- [ ] **P5.4.** Ghi lỗi vào GitHub Issues và sửa; ai làm việc nào thì ưu tiên sửa lỗi của việc đó.
- [ ] **P5.5.** Tổng kết: số người tham gia, tỷ lệ hoàn thành từng bước, các góp ý chính, việc làm tiếp.
- [ ] **P5.6. Chuẩn bị triển lãm thực tế:** in mã QR (P1.5) và thử quét tại chỗ trước ngày khai mạc; nâng gói Supabase nếu cần (DB.8); theo dõi hệ thống trong ngày triển lãm.

---

## Phòng tranh 3D (`/gallery/3d`)

Phòng tranh 3D để người xem dạo quanh như đi triển lãm thật. Thêm vào chứ không thay chế độ xem danh sách; máy không hỗ trợ 3D vẫn dùng bản 2D.

### Đã xong (bản thử)

- [x] **3D.0a.** Sảnh trưng bày tự dựng từ dữ liệu: tranh treo xen kẽ hai bên tường theo thứ tự tour, khung vàng, bảng tên cạnh tranh; thêm tác phẩm thì sảnh tự dài ra.
- [x] **3D.0b.** Di chuyển: kéo để nhìn, bấm sàn để đi tới, bấm tranh để đến gần và mở bảng thông tin (thuyết minh, link trang tác phẩm có QR); máy tính dùng W/S, A/D, ←/→.
- [x] **3D.0c.** Nút tour Trước/Tiếp trong phòng 3D.
- [x] **3D.0d.** Đồ trang trí và khách tham quan từ Polyfork (CC BY 4.0, ghi công ở `public/models/CREDITS.md` và góc màn hình): ghế, cây, bục tượng, 3 nhân vật có hoạt ảnh.
- [x] **3D.0e.** Máy không hỗ trợ WebGL hiện thông báo và link sang bản 2D; thư viện 3D chỉ tải ở trang này.
- [x] **3D.0f.** Chỉnh cho điện thoại: thanh menu một dòng, đứng lùi xa hơn để thấy trọn tranh phía trên bảng thông tin.
- [x] **3D.4. Ánh sáng:** phòng tối ấm, mỗi bức tranh có đèn rọi (đèn trên trần, chùm sáng, quầng sáng trên tường và sàn); tranh đang xem sáng hơn. Làm bằng ánh sáng giả (không đổ bóng thật) để điện thoại vẫn mượt.
- [x] **3D.6. Tour tự động có thuyết minh:** bấm một nút là đi lần lượt từng bức, đọc lời dẫn, tên tranh, người vẽ và thuyết minh (hoặc mô tả của học sinh); nghe xong thì đứng chờ, người xem bấm "Đi tiếp" (hoặc "Nghe lại") như dùng máy thuyết minh thật, không tự bị kéo sang bức sau (12/12/2026); tạm dừng/tiếp tục, tắt giọng (vẫn có phụ đề), dừng tour; tự đi bằng phím hoặc bấm sàn thì tour dừng; hết tour có màn hình cảm ơn.
  - **Đã bỏ (13/12/2026):** người dùng thấy không giống đi bảo tàng thật. Thay bằng nút loa "Nghe" dưới mỗi bức tranh
    (3D.5): ai muốn nghe bức nào thì bấm bức đó. Tour trên web (`/tour`, P1.7) vẫn giữ.
  - Giọng đọc: file âm thanh của tác phẩm nếu có (`audioUrl`), không thì giọng tiếng Việt của trình duyệt; máy không có giọng tiếng Việt thì chỉ hiện phụ đề.
- [x] **3D.0g.** Responsive cho phòng 3D: điện thoại dọc/ngang (màn thấp thì nút chỉ còn biểu tượng), tablet, desktop; không còn footer làm trang cuộn dưới phòng 3D.

### Còn lại

- [ ] **3D.1. Giảm dung lượng mô hình:** đã thay 3 nhân vật Polyfork (4,5 MB) bằng nhân vật KayKit nén meshopt (70–165 KB
  mỗi con, xem 3D.14); cả thư mục `public/models` còn 1,5 MB, và nhân vật của khách khác chỉ tải khi có người dùng nó.
  - 13/12/2026: 4 đồ vật Polyfork (ghế, cây, bệ, tượng bàn tay) nén meshopt, từ 253 KB còn 46 KB, giữ nguyên số đỉnh
    (không giản lược hình); ảnh chụp sảnh trước và sau giống nhau. Mô hình sảnh tải lần đầu từ 0,28 MB còn khoảng
    0,07 MB.
  - Xong khi: trang 3D mở xong dưới 5 giây trên 4G (còn đo trên máy thật, cùng 3D.2).
  - Đo giả lập (12/12/2026, bản build, Pixel 7, CPU chậm 4 lần, lần đầu vào, chưa có cache): 4G thường (9 Mbps) mở
    xong sau 3,1 giây, 4G yếu (1,6 Mbps) sau 8,6 giây; tải 1,5 MB (JS 0,56, ảnh tranh thấy qua cửa sảnh 0,43, mô hình
    0,28). Trước đó màn hình chờ đợi cả ảnh của phòng kế tiếp (tải sẵn chạy nền) nên 4G yếu mất 16 giây và 3 MB, và màn
    hình chờ còn hiện lại che phòng mỗi lần tải nền (4G thường: tắt lúc 3,4 giây, hiện lại, xong hẳn lúc 5,2 giây). Nay
    màn hình chờ chỉ che lần đầu; tải sẵn phòng kế và 2 nhân vật chỉ đứng trong các khu bắt đầu sau khi phòng đã hiện;
    sang phòng mới thì tranh hiện dần khi ảnh về. e2e `room-3d` kiểm màn hình chờ chỉ hiện một lần.
- [ ] **3D.2. Thử trên điện thoại thật** (Android tầm trung + iPhone): có mượt không, nóng máy không, thời gian tải. Ghi kết quả vào đây.
- [x] **3D.3. Ảnh tranh riêng cho 3D:** `textureUrl`, bản 1024 px (WebP, 3,9 MB cho 37 tranh) do script nhập ảnh tạo; phòng 3D không tải ảnh 2000 px nữa. Khi có kho ảnh (DB.4) thì thành `texture.webp`.
- [x] **3D.5. Thuyết minh khi tự dạo (ngoài tour):** đứng trước một bức tranh (đúng phòng, nhìn về phía tranh, không xa quá chỗ đứng xem 2 m) thì hiện thẻ "Trước mặt bạn" có nút "Nghe thuyết minh"; khung thông tin tranh cũng có nút này. Dưới khung mỗi bức tranh trong phòng có nút loa "Nghe" (bấm lại thành "Dừng"); bấm từ xa thì đi tới tranh rồi nghe. Người xem tự chọn nghe, không tự phát. Lời đọc như trong tour nhưng bỏ lời dẫn viết riêng cho tour; quay đi hay đi chỗ khác thì dừng. (`src/lib/gallery-3d/facing.ts`)
- [ ] **3D.7. Học sinh tự thu âm giới thiệu tranh của mình** ngay trong form đăng tranh (P2.4): ghi âm trên trình duyệt, nghe lại, gửi kèm tranh, admin duyệt cùng tranh.
  - Ghi chú (13/12/2026): cột `artworks.audio_path` đã chừa sẵn. File nên vào kho riêng tư cùng ảnh gốc, duyệt xong
    mới công khai (như ảnh). Ghi âm trên trình duyệt: Chrome ra `webm`, Safari ra `mp4`. Thuyết minh admin đặt ở
    `/admin/narration` (P3.7) vẫn thay được bản của học sinh.
- [x] **3D.8** · _nhantrnh_ · **Giọng đọc AI tiếng Việt cho tranh không có bản thu âm:** tạo file âm thanh một lần khi tác phẩm được duyệt, lưu lại để phát; giáo viên/admin nghe thử trước khi bật.
  - Đã làm (13/12/2026): ở `/admin/narration` (P3.7) có ô "Giọng đọc AI": chọn một trong 4 giọng (ấm áp, nhẹ nhàng,
    rõ ràng, vui tươi), bấm tạo thì AI đọc lời tiếng Việt đang viết thành file MP3 (`gemini-3.8-flash-tts`,
    `src/lib/ai/voice.ts`). File vào kho `narrations` dưới một tên mới, admin nghe thử, bấm "Lưu thuyết minh" thì người
    xem mới nghe thấy (trang tranh, tour, phòng 3D). Tạo lại giọng khác thì file vừa tạo trước đó bị xoá; sửa lời sau
    khi tạo thì trang nhắc tạo lại.
  - Khác kế hoạch: không tự tạo khi duyệt tranh mà để admin bấm cho từng tranh. Vì admin phải nghe thử trước khi bật,
    và không tốn tiền cho tranh chưa cần giọng đọc.
  - Chi phí: khoảng $0.007 cho 30 giây đọc (giá giới thiệu đến 31/12/2026, sau đó gấp đôi); mỗi admin tối đa 40 lần,
    cả trang 150 lần mỗi ngày. Chỉ chạy với `GEMINI_API_KEY`.
  - Chưa thử với khóa thật: cần thêm khóa rồi tạo thử vài tranh, nghe chất lượng tiếng Việt và so với hai phương án
    khác trong bảng chọn model (VieNeu-TTS, FPT.AI). Gói miễn phí của Gemini cho Google dùng lời gửi lên (D6); lời
    thuyết minh vốn công khai nên ít rủi ro hơn ảnh.
- [x] **3D.9. Không đi xuyên đồ vật:** chặn va chạm với ghế, bục tượng, nhân vật.
  - Đã làm (12/12/2026): vị trí ghế, chậu cây, bục tượng và hai nhân vật đứng ở sảnh nằm trong `layout.ts` (trước ở
    `scene.tsx`), mỗi thứ là một ô trên sàn theo kích thước đo từ mô hình. Đi bằng phím thì trượt dọc theo đồ vật; bấm
    sàn, bấm tranh hay đi tour thì tự đi vòng qua góc (`src/lib/gallery-3d/obstacles.ts`). Ghế ở gian cuối lùi về sau
    chỗ đứng xem tranh chính. Unit test đi thử mọi phòng với 37, 300 và 1.000 tranh: chỗ đứng xem tranh (cả trên điện
    thoại), cửa và đường tour đều không vướng.
  - Người đứng xem tranh và người đi dạo không chặn đường: họ tự ẩn khi đến gần, chặn thì sẽ va vào người vô hình.
    Người xem khác (3D.12) cũng không chặn, để không ai bị kẹt.
- [x] **3D.10. Chia nhiều phòng theo chủ đề.** Bố cục theo hai kiểu quen thuộc của bảo tàng (tham khảo skill
  kiến trúc `spatial-planning`, `concept-design` của repo Skills-Architects):
  - **Sảnh chính** là gian giữa cao 7 m, có giếng trời và bục tượng ở giữa làm mốc. Cửa vào các khu mở ở hai bên tường
    dọc (như các phòng trưng bày mở ra từ sảnh lớn). Đứng ở cửa đã thấy trước tranh chính của khu bên trong.
  - **Mỗi khu là một phòng ngắn**, chia gian bằng cột và dầm (tối đa 3 tranh mỗi bên tường một gian), không còn
    hành lang dài như đường hầm. Tranh chính của khu treo một mình ở tường cuối, khép tầm nhìn dọc phòng, tên khu
    viết trên tường phía trên. Trần có ô kính lấy sáng thay cho ray đèn.
  - Mỗi khu khác nhau ở màu tường, sàn và ánh sáng (Game là phòng tối tím). Cửa sang khu tiếp ở tường bên, gần lối
    vào; tour đi từ tranh chính ở cuối phòng quay về phía cửa ra. Tác phẩm kết thúc tour luôn ở cuối khu cuối.
- [x] **3D.11. Đưa test Playwright của trang 3D vào repo** (đã chạy thử ngoài repo: tour tự chuyển tranh, phụ đề, tạm dừng, tắt giọng, phím W dừng tour, màn hình kết thúc, điện thoại; không lỗi console). Làm cùng P1.7.
  - Đã có (12/12/2026): `e2e/narration-3d.spec.ts` (tên cũ `tour-3d.spec.ts`; từ 13/12/2026 kiểm tra nghe thuyết minh
    một tranh: phụ đề, tắt giọng vẫn có phụ đề, quay đi thì dừng), `e2e/room-3d.spec.ts` (link `?tranh=`, sơ đồ triển
    lãm); đều kiểm tra không có lỗi trên trang. Bố trí phòng có unit test `src/lib/gallery-3d/layout.test.ts` với 37,
    300 và 1.000 tranh. Điện thoại vẫn thử bằng tay (3D.2): Playwright chỉ chạy 3D trên máy tính.
- [ ] **3D.12. Tham quan nhiều người cùng lúc (realtime):** ai đang mở phòng 3D thì người khác thấy họ là một nhân vật
  đi lại trong cùng khu. Cần: DB.1 (dùng chung project Supabase).
  - **Dịch vụ:** Supabase Realtime. Web chạy trên Vercel, không giữ được kết nối WebSocket, nên cần dịch vụ realtime
    riêng; Supabase đã có trong kế hoạch. Presence để biết ai đang ở khu nào; Broadcast để gửi vị trí.
  - **Hình nhân vật:** dùng lại 3 nhân vật có sẵn (hoạt ảnh đi, đứng), gán ngẫu nhiên kèm tên vui ("Mèo xanh",
    "Cáo cam"). Không hỏi tên thật, không lưu gì về khách.
  - **Tiết kiệm tin nhắn:** mỗi khu một kênh, chỉ thấy người cùng khu; chỉ gửi vị trí 2–3 lần/giây khi đang di
    chuyển, máy người xem tự làm mượt; mỗi khu hiện tối đa 20 người; ai không gửi vị trí trong 15 giây (tab bị tắt đột ngột, để chạy nền lâu) thì ẩn và không tính.
  - **An toàn cho trẻ em:** không có chat tự do (phải kiểm duyệt, dính luật dữ liệu trẻ em 91/2025/QH15). Chỉ có
    vài biểu cảm cố định (👏 ❤️ 😮) hiện trên đầu nhân vật. Có nút tắt "hiện người khác".
  - **Giới hạn gói miễn phí** (tra ngày 11/12/2026): 200 kết nối cùng lúc, 100 tin nhắn/giây, 20 tin nhắn
    presence/giây, 2 triệu tin nhắn/tháng. Ước tính một lớp 30 em chia 5 khu, gửi 2 lần/giây: khoảng 60 tin nhắn/giây,
    khoảng 200 nghìn tin nhắn mỗi giờ, đủ cho vài buổi cả lớp mỗi tháng. Đông hơn thì gói Pro (khoảng $25/tháng).
    Đo lại số thật sau khi làm. Nguồn: [Realtime Limits](https://supabase.com/docs/guides/realtime/limits),
    [Realtime Pricing](https://supabase.com/docs/guides/realtime/pricing).
  - Xong khi: hai máy mở cùng lúc thấy nhau đi lại mượt trong cùng khu, sang khu khác thì biến mất khỏi khu cũ; tắt
    mạng một máy thì máy kia hết thấy sau vài giây; không lỗi console; điện thoại tầm trung vẫn mượt với 20 người.
  - **Đã làm (11/12/2026):** `src/components/gallery-3d/live-visitors.ts`, nút "N người ở khu này" (tên của mình,
    biểu cảm 👏 ❤️ 😮 😂, ô "Tham quan cùng mọi người"). Tên và nhân vật tính từ mã ngẫu nhiên của tab ngay trên máy người
    xem, nên không ai đưa được chữ tự viết lên màn hình người khác. Đã thử 2 tab: thấy nhau đi lại, biểu cảm, sang khu
    khác thì biến mất, không lỗi console. Chưa có biến môi trường Supabase thì nút tự ẩn.
  - **Còn lại:** thêm `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` vào Vercel; thử điện thoại
    thật với nhiều người; đo số tin nhắn thật trên trang Usage của Supabase.
- [x] **3D.14. Chọn nhân vật:** 10 nhân vật KayKit (CC0, chung một bộ xương nên 2 hoạt ảnh đứng/đi dùng cho tất cả):
  bạn tóc xanh, bạn mũ cam, cô bé phép thuật, cô nông dân, ông giữ sách, dân phượt, anh sành điệu, phi hành gia,
  rô-bốt, pháp sư. Không lấy nhân vật cầm vũ khí. Mặc định ngẫu nhiên theo mã của tab; bấm "Đổi" trong nút "N người ở
  khu này" để chọn, máy nhớ lựa chọn. Không mặc định theo giới tính: muốn vậy phải hỏi giới tính, vừa mất công như tự
  chọn, vừa là dữ liệu cá nhân không cần thiết của học sinh. Khách khác chỉ gửi mã nhân vật trong danh sách.
  Nhân vật đứng và dạo trong phòng cũng đổi sang KayKit cho cùng phong cách. Nguồn, giấy phép: `public/models/CREDITS.md`.
- [ ] **3D.15. Nhân vật riêng của Mini Museum** (để sau): 2–3 nhân vật tự làm (học sinh mặc đồng phục, cô giáo, họa
  sĩ đội mũ nồi cầm bảng màu) bằng Blender, có thể dùng skill Blender qua Blender MCP; gắn vào bộ xương KayKit
  Rig_Medium để dùng chung hoạt ảnh. Bộ KayKit hiện chủ yếu da sáng: thêm màu da đa dạng. Đọc kỹ skill trước khi cài.
- [ ] **3D.13. "Đi theo cô giáo" (tour nhóm):** giáo viên bật tour và chia sẻ một mã phòng; học sinh vào mã đó được
  dẫn đi cùng lúc, cùng tranh, cùng lời thuyết minh (đồng bộ qua kênh realtime của 3D.12; tour tự động 3D.6 đã bỏ, nên
  phần dẫn đi phải làm lại). Giáo
  viên tạm dừng hay chuyển tranh thì cả lớp theo; học sinh rời tour thì tự dạo tiếp. Cần: 3D.12, tài khoản giáo viên
  (P2.1).
  - **Bản đầu (13/12/2026):** trong nút "N người ở khu này" có mục "Tham quan theo nhóm". "Dẫn nhóm" cho một mã 5
    chữ số để đọc cho cả lớp; ai nhập mã đó thì phòng, tranh (bảng thông tin) và thuyết minh đổi theo người dẫn;
    "Rời nhóm" để tự dạo tiếp; người dẫn tắt hay mất mạng thì sau khoảng 12 giây người theo thấy "Nhóm đã kết thúc".
    Mỗi nhóm một kênh Supabase Realtime (`museum:group:<mã>`); chỉ gửi mã phòng, số thứ tự tranh và cờ đang thuyết
    minh, người theo kiểm lại với bố cục triển lãm (`src/lib/gallery-3d/group.ts`, có unit test); ô nhập mã chỉ nhận
    chữ số và không hiện cho ai khác. Đã thử 2 trình duyệt: vào nhóm, sang phòng, mở tranh, nghe thuyết minh, kết thúc.
  - Thêm (13/12/2026): người dẫn bấm "Tạm dừng" / "Tiếp tục" thì thuyết minh của cả nhóm dừng và đọc tiếp theo;
    người vừa vào nhóm tới ngay bức tranh người dẫn đang xem (trước đó có lúc bị đẩy ngược ra cửa phòng).
  - **Còn:** chỉ tài khoản giáo viên được dẫn (cần vai trò tài khoản, phần P2/P3; hiện ai cũng dẫn được); e2e
    (CI chưa có Supabase Realtime); thử với cả lớp trên điện thoại thật.
- [x] **3D.16. Phòng con theo bộ sưu tập, khi có nhiều tranh.** Bây giờ mỗi khu lớn là một phòng; khi học sinh tự
  đăng tranh (P2.4) sẽ có hàng trăm tranh, một phòng không chứa nổi. Đã làm (12/12/2026); với 37 tranh thật chưa khu
  nào đủ lớn nên phòng 3D trông như cũ. Xem thử trên máy dev: `/gallery/3d?demo=300` (hoặc `?demo=1000`), dữ liệu giả
  chỉ có ở `npm run dev`.
  - **Phân loại hai cấp, không có cấp ba** (`src/lib/artworks/collections.ts`, dùng chung cho 3D và trang danh sách):
    Khu (Anime, Manga, Game, Chân dung) → Bộ sưu tập theo trường "nhân vật từ" (Genshin Impact, Jujutsu Kaisen…).
    Chất liệu luôn là bộ lọc, không thành phòng. Theo NN/g, quá 2 cấp mở dần thì khó dùng; theo Baymard, cái gì
    chung thuộc tính thì làm bộ lọc, đừng làm thêm mục.
  - **Khi nào tách phòng con:** khu có trên 24 tranh thì tách. Bộ sưu tập từ 10 tranh có phòng riêng. Nhóm nhỏ hơn ở
    lại phòng của khu (tối đa 18 tranh, tranh chính của khu luôn ở đây); phần còn lại vào phòng "Tranh khác" (khu
    không có bộ sưu tập nào thì là "Chân dung II, III…"). Mỗi phòng tối đa 24 tranh; bộ sưu tập lớn hơn chia phần
    I, II, III nối tiếp nhau. Mỗi phòng khu tối đa 8 lối vòm; bộ sưu tập nhỏ nhất ngoài số đó vào "Tranh khác". Các
    số trên 10 là ước lượng, cần thử với người xem thật. Chưa có "chỉ gộp lại khi xuống dưới 6 tranh": cần lưu bố cục
    cũ, làm khi có cơ sở dữ liệu.
  - **Bố cục 3D** (`src/lib/gallery-3d/layout.ts`): sảnh chính → cửa vào khu (như cũ) → phòng của khu làm "phòng giới
    thiệu": **lối mở hình vòm, không có cánh cửa**, xếp xen kẽ hai bên tường ngay sau lối vào, mỗi bộ sưu tập một
    lối. Phòng con là gian thẳng như các phòng khác (3 tranh mỗi bên một gian, tranh chính ở tường cuối) và là ngõ
    cụt quay về phòng khu; bộ sưu tập nhiều phần thì cuối mỗi phần có lối vòm sang phần sau. Quay lại phòng khu thì
    đứng ngay trước lối vòm vừa đi ra.
  - **Định hướng ở mỗi ngưỡng cửa:** trên lối vòm có bảng mã và tên phòng (vd. "A.1–A.2 · Jujutsu Kaisen", "30 tác
    phẩm", mã theo khu như Louvre đánh số phòng theo cánh); nhìn qua lối vòm thấy tranh chính của phòng bên trong.
    Tường cuối phòng con ghi tên và "A.1 · Khu Anime · 22 tác phẩm". Phòng con dùng chung màu của khu, nên cả cánh
    đọc như một nơi. Ô chọn phòng liệt kê phòng con thụt vào dưới khu.
  - **Trang danh sách:** chọn một khu đã tách thì hiện các thẻ bộ sưu tập (ảnh, tên, mã phòng, số tranh) trên đầu;
    bấm vào thì lọc (`/gallery?theme=game&bo=genshin-impact`) và có đường dẫn Triển lãm › Game › Genshin Impact.
  - **Mã QR không đổi:** vẫn là `/artworks/<mã 6 ký tự>`, không chứa khu hay bộ sưu tập, nên đổi phân loại không làm
    hỏng nhãn đã in.
  - Đã thử: bố cục 37 / 300 / 1.000 tranh đúng thứ tự tour, không trùng, không lối nào chồng lên tranh; bấm lối vòm
    vào phòng con, đi bộ ra lại phòng khu; các test 3D cũ vẫn qua; không lỗi console.
  - **Còn:** khi có cơ sở dữ liệu (DB.2), bảng `collections(id, section, slug, title, status)` và bảng tên gọi khác
    ("Genshin" = "Genshin Impact") để admin gom khi duyệt (P3), thay cho việc so tên `fandom`. Ảnh lưu theo đường dẫn
    không đổi, sửa ảnh thì lưu đường dẫn mới (CDN của Supabase cần tới 60 giây để xóa bản cũ). Tải nhẹ hơn khi rất
    nhiều tranh: chỉ tải ảnh nhỏ của phòng kề, đến gần tranh mới tải ảnh nét. Thử điện thoại thật với `?demo=300`.
  - Nguồn: [NN/g flat vs deep](https://www.nngroup.com/articles/flat-vs-deep-hierarchy/),
    [NN/g progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/),
    [Baymard over-categorization](https://baymard.com/blog/ecommerce-over-categorization),
    [Bitgood & Lankford, định hướng trong bảo tàng](https://informalscience.org/research/museum-orientation-and-circulation/),
    [Melton, nhiều tranh thì mỗi tranh được xem ít đi](https://archive.informalscience.org/sites/default/files/VSA-a0a2m4-a_5730.pdf),
    [sơ đồ Louvre](https://api-www.louvre.fr/sites/default/files/2026-05/2026-05_Plan_Louvre_EN.pdf),
    [Supabase Smart CDN](https://supabase.com/docs/guides/storage/cdn/smart-cdn).
- [x] **3D.17. Điều khiển trên điện thoại mượt hơn.**
  - Chụm hoặc mở hai ngón để phóng to, thu nhỏ (máy tính: lăn chuột), như Street View: đứng yên tại chỗ, góc nhìn
    hẹp lại để xem gần nét vẽ, tối đa 3 lần. Đi sang tranh khác, qua cửa hoặc bấm "Thu nhỏ lại" thì về bình thường.
    Khi đang phóng to, kéo một ngón xoay chậm lại cho đúng ngón tay. Hai ngón của một lần chụm không bị tính là bấm
    vào tranh, cửa hay sàn. Phần tính toán ở `src/lib/gallery-3d/zoom.ts` (có unit test); e2e giả lập hai ngón trên
    Pixel 7.
  - Máy dưới 20 khung hình/giây trước đây đi và tour chậm như quay chậm (mỗi khung hình chỉ tính tối đa 0,05 giây);
    nay tính đúng thời gian thật tới 10 khung hình/giây. Lỗi này lộ ra khi test tour 3D chạy trên CI không có GPU.
- [x] **3D.18. Xem toàn màn hình** trên máy tính và điện thoại: nút ở góc trên bên phải (máy tính thêm phím F), Esc
  hoặc bấm lại để thoát.
  - Máy tính, Android, iPad: toàn màn hình thật của trình duyệt, chỉ phòng 3D.
  - iPhone: Safari chỉ cho video toàn màn hình, nên phòng 3D phủ kín trang, che cả thanh menu của web; thanh địa chỉ
    của Safari vẫn còn. Muốn kín hẳn thì thêm web vào Màn hình chính (chưa làm, cần web app manifest).
- [x] **3D.19** · _nhantrnh_ · **Thấy nhân vật của chính mình:** trước đây camera là mắt nhân vật nên người xem không
  biết mình trông thế nào, dù người khác thấy mình.
  - Đã làm (13/12/2026): nút hình người ở thanh dưới (máy tính thêm phím V) đổi sang **nhìn từ sau lưng**: camera
    đứng sau, chếch phải và cao hơn nhân vật, nhân vật đi/đứng theo người xem; gần tường hay góc phòng thì camera tự
    lại gần, không xuyên tường (`src/lib/gallery-3d/follow-camera.ts`, có unit test). Máy nhớ lựa chọn. Bấm lại để
    nhìn bằng mắt như cũ.
  - Bấm "Đổi" nhân vật trong nút "N người đang xem khu này" thì có ô xem trước nhân vật 3D xoay tròn, đứng rồi đi.
    Ô nhân vật hiện cả khi đã tắt "Tham quan cùng mọi người" (vẫn là nhân vật khi nhìn từ sau lưng).
  - Nhãn nút đổi cho khỏi hiểu lầm với các nhân vật đứng sẵn trong phòng: "Chưa có ai khác đang xem khu này",
    "N người đang xem khu này", "Không hiện người xem khác"; bảng ghi rõ người thật có tên trên đầu, nhân vật không
    tên là người mẫu của phòng tranh.
  - Còn: thử trên điện thoại thật (thêm một nhân vật phải vẽ mỗi khung hình).

---

## Quá trình vẽ

Học sinh chụp vài ảnh trong lúc vẽ (2–6 ảnh, từ nét chì tới lúc xong); web nắn các ảnh về cùng một khung với tranh hoàn chỉnh và cho chúng hiện dần từng bước. Người xem thấy được công sức của bạn vẽ, admin có thêm bằng chứng tranh do học sinh tự vẽ.

### Đã xong (bản thử)

- [x] **QV.0. Trang thử `/lab/process`** với 4 ảnh thật của một bức tranh:
  - kéo 4 góc vùng tranh trên mỗi ảnh chụp, hoặc bấm "Tự căn khớp" (tự chỉnh góc cho phần đã vẽ khớp với tranh hoàn chỉnh, khoảng 0,5 giây);
  - nắn phối cảnh, đưa giấy xám trong ảnh chụp về giấy trắng, cân màu theo tranh hoàn chỉnh, làm mờ mép ảnh;
  - trình phát hiện dần từng bước, có tạm dừng và thanh kéo; xuất video (MP4/WebM) và GIF;
  - chạy hoàn toàn trên trình duyệt (`src/lib/process/`), không cần server.
- [x] **QV.1. Trong triển lãm chính:** tác phẩm có `processFrames` (ảnh đã nắn sẵn, cùng khung với ảnh tranh); trang tác phẩm và tour có nút "Xem quá trình vẽ"; thẻ tranh có nhãn "Quá trình vẽ". Tranh mẫu `n6c2go` (4 bước) đã vào bộ tranh và tour.
  - Tên tranh lấy theo file trên Drive: "Go Beyond". Còn: tên người vẽ thật (đang để "Ẩn danh").
- [x] **QV.2. Trong phòng 3D:** tour đọc tới bức có quá trình vẽ thì tranh trên tường tô dần từng bước, câu thuyết minh giữ tới khi tô xong; khi tự dạo có nút "Xem quá trình vẽ trên tường".

### Còn lại

- [ ] **QV.3. Form đăng tranh (P2.4) có mục "Ảnh quá trình vẽ"** (không bắt buộc): học sinh chọn ảnh, bấm 4 góc, "Tự căn khớp", xem trước; trình duyệt tải lên ảnh đã nắn. Cần: P2.4.
- [ ] **QV.4. Lưu trữ:** ảnh đã nắn trong Supabase Storage, thứ tự các bước trong cơ sở dữ liệu. Cần: DB.3, DB.4.
- [ ] **QV.5. Admin xem quá trình vẽ khi duyệt tranh** (P3.2), dùng làm bằng chứng tự vẽ.
  - Ghi chú (13/12/2026): QV.3 và QV.4 thuộc form đăng tranh (PhanDucManh0503); xong QV.4 thì nhantrnh làm QV.5. Công cụ
    bấm 4 góc và nắn ảnh đã có: `src/components/process/quad-editor.tsx`, thử ở `/lab/process`.
- [ ] **QV.6. Hướng dẫn chụp** ngay trong form: chụp thẳng từ trên xuống, đủ cả tờ giấy, cùng một chỗ sáng, không đèn flash (ảnh chụp kiểu này thì căn gần như tự động).
- [ ] **QV.7. Thử trên điện thoại thật:** bấm 4 góc bằng tay, thời gian nắn ảnh, xuất video trên iPhone (Safari) và Android.

---

## Việc làm xuyên suốt

- [ ] **X1.** Mỗi thay đổi lớn đi qua PR, người kia review, CI xanh mới merge.
- [x] **X2.** Kiểm tra truy cập: ảnh có mô tả thay thế, dùng được bằng bàn phím, độ tương phản chữ đủ đọc.
  - Đã làm (12/12/2026): quét bằng axe (WCAG 2.2 AA) các trang chính trên máy tính và điện thoại, và phòng 3D lúc mở
    hướng dẫn, sơ đồ, bảng tranh, tour. Đã sửa: link chủ đề trên trang tác phẩm chỉ khác chữ xung quanh ở màu (thêm
    gạch chân), khung 3D có `aria-label` mà không có vai trò (thêm `role="img"`), dòng "Máy chưa có giọng đọc tiếng
    Việt" chỉ đạt độ tương phản 3,9:1 trên tường sáng (nay 7:1). Các bảng nổi trên phòng 3D (axe không đo được vì cảnh
    chuyển động) tính tay với nền đen là trường hợp xấu nhất: đều đạt 4,5:1. Bấm Tab qua trang chủ, triển lãm, trang
    tác phẩm, phòng 3D: thứ tự hợp lý, chỗ nào cũng có viền focus, mọi nút trong phòng 3D tới được bằng bàn phím.
  - Từ nay tự động: luồng e2e `a11y` quét các trang chính, `room-3d` quét phòng 3D lúc mở sơ đồ (`docs/TESTING.md`).
  - Còn: `/rules` (P2.2) có link mục lục cao 16px trên điện thoại, dưới mức 24px để dễ bấm; thêm `/rules` vào
    `e2e/a11y.spec.ts` khi sửa.
- [ ] **X3.** Theo dõi chi phí hằng tháng (Vercel, Supabase, dịch vụ AI) và ghi vào đây.
- [ ] **X4.** Cập nhật file này khi xong việc hoặc đổi kế hoạch (làm trong buổi họp tuần).
