# Test: viết gì, để ở đâu, giữ gọn thế nào

Mỗi test bảo vệ một điều cụ thể người xem hay code cần; bộ test không phình ra. `npm run test:check` kiểm phần lớn
quy tắc dưới đây trong CI: test lỗi thời bị báo ngay ở PR làm nó lỗi thời.

## Hai tầng

| | Unit | End-to-end (e2e) |
|---|---|---|
| Kiểm tra | Logic thuần trong `src/lib` (tính toán, chia phòng, tìm kiếm) | Luồng của người xem trên trình duyệt thật |
| Công cụ | Vitest | Playwright (máy tính và điện thoại Pixel 7) |
| Đặt ở | Cạnh file được test: `layout.ts` → `layout.test.ts` | `e2e/<luồng>.spec.ts`, mỗi luồng một file |
| Chạy | `npm test` (dưới 1 giây) | `npm run test:e2e` (khoảng 1 phút) |

**Cơ sở dữ liệu** (DB.3): `supabase/tests/rls.sql` kiểm ai đọc, sửa được gì ngay trong Postgres (khách, học sinh A với
tranh của học sinh B, tài khoản chờ xác nhận, admin bị khoá, admin, super admin), để một trang hay Server Action quên
kiểm tra vẫn không lộ dữ liệu. `npm run test:db` nạp `supabase/tests/stubs.sql` (phần Supabase mà schema cần) và
`schema.sql` vào một database trống rồi chạy file test; CI chạy trên một Postgres riêng, không bao giờ trên project
thật. Thêm bảng, hàm hay quyền mới trong `schema.sql` thì thêm kiểm tra vào `rls.sql`: cả phía được phép lẫn bị chặn.

**Luồng cần đăng nhập** (P2.10, P3.10, DB.6, 3D.13): luồng có `"needsSupabase": true` trong `flows.json` (`posting`,
`reviewing`, `imported`, `similar`, `group-tour`, `sections`, `mediums`, `admin-session`, `rules-update`, `settings`) chỉ chạy khi có `E2E_SUPABASE`. Job "Posting and reviewing with Supabase" của CI
dựng Supabase tạm có Realtime (`supabase start`, cấu hình `supabase/config.toml`), nạp `schema.sql`, chép 37 tranh vào
bằng `npm run import:supabase` (chạy hai lần: lần hai phải không chép gì), build với khóa của nó rồi chạy các luồng này;
test tạo tài khoản học sinh và admin bằng khóa bí mật (`e2e/supabase.ts`) và đăng nhập bằng mật khẩu thay cho Google.
Trên máy cần Docker và Supabase CLI; không có thì `npm run test:e2e` bỏ qua chúng. Chạy trên máy giống CI:
`supabase start` như trong `ci.yml`, nạp `schema.sql`, đặt ba biến Supabase theo `supabase status -o env` (`API_URL`,
`ANON_KEY`, `SERVICE_ROLE_KEY`), `npm run import:supabase`, `npm run build`, rồi
`CI=1 E2E_SUPABASE=1 npx playwright test posting reviewing imported similar group-tour sections mediums admin-session rules-update`, rồi riêng
`... npx playwright test settings` (luồng này tạm đóng nhận tranh, chạy cùng lúc thì luồng đăng tranh hỏng). Chỉ chạy
riêng các luồng này: với
Supabase, ảnh tranh nằm ở Supabase trên máy (`127.0.0.1`) mà `next/image` không tải, nên luồng khác thấy lỗi 400 trong
console.

**Chọn tầng:**

- Unit được thì viết unit: nhanh, không chập chờn, chỉ đúng hàm hỏng. Vd. "phòng không quá 24 tranh", "không treo
  tranh chắn lối đi" là unit test của `layout.ts`, chạy với 37, 300 và 1.000 tranh.
- E2E chỉ cho điều chỉ thấy khi trang chạy thật: bấm, chuyển trang, mã QR, 404, phòng 3D.
- Sửa lỗi: trước hết thêm test tái hiện lỗi ở tầng thấp nhất bắt được nó.
- Kiểm hành vi người xem thấy (vai trò, tên nút, nội dung), không kiểm class CSS hay cấu trúc HTML. Dữ liệu lấy từ
  `sample.json` (`e2e/support.ts`), không chép tên tranh vào test.
- Truy cập (trình đọc màn hình, bàn phím, mắt kém; axe, WCAG 2.2 mức AA): trang mới thì thêm vào danh sách trong
  `e2e/a11y.spec.ts`; giao diện chỉ hiện khi bấm (hộp thoại, bảng) thì gọi `accessibilityProblems(page)` lúc nó đang
  mở, trong test của luồng đó.

## Sổ luồng e2e: `e2e/flows.json`

Mỗi luồng: `id` (tên file), `name`, `plan` (mã việc trong [PLAN.md](PLAN.md) mà luồng bảo vệ), `maxTests` (số test
tối đa), `desktopOnly` (bỏ qua trên điện thoại, vd. phòng 3D cần bàn phím). Mỗi luồng một file, nên hai người làm hai
việc hiếm khi sửa chung file test.

- Test cho luồng có sẵn: viết vào file của luồng.
- Luồng mới (vd. P2.10 đăng tranh): thêm một dòng vào `flows.json` và tạo `e2e/<id>.spec.ts` trong cùng PR.

## `npm run test:check` báo lỗi khi

| Trường hợp | Cách sửa |
|---|---|
| `e2e/x.spec.ts` không có trong `flows.json`, hoặc luồng không có file | Thêm luồng vào sổ, hoặc chuyển test vào luồng có sẵn |
| Luồng có nhiều test hơn `maxTests` | Gộp các test đi cùng một đường; chỉ nâng `maxTests` khi có lý do, ghi trong PR |
| Luồng gắn mã việc không có trong PLAN.md, hoặc việc đã bị gạch bỏ | Xóa luồng và test của nó, hoặc sửa mã |
| Test mở trang hay file web không còn (`goto`, `request.get`) | Sửa đường dẫn, hoặc xóa test nếu trang đã bỏ |
| `test.skip` / `fixme` / `todo` không ghi `(until <mã việc>)` | Ghi việc xong thì test chạy lại được, vd. `"(until P3.10)"` |
| Test đang skip mà việc trong `until` đã `[x]` | Bật test lại hoặc xóa |
| Unit test không còn file cạnh nó, hoặc không import file đó | Chuyển test theo file, hoặc xóa |

## Sau mỗi lần chạy e2e trong CI

Mỗi job (e2e thường, và luồng cần Supabase) có bảng riêng.

Bước "E2E report" ghi vào trang tóm tắt của lần chạy bảng theo luồng (lượt chạy, đạt, bỏ qua, chập chờn, lỗi, thời
gian) và cảnh báo, không chặn, khi:

- **Test chập chờn** (lỗi, chạy lại mới đạt): tìm nguyên nhân; không tăng số lần chạy lại hay thêm `waitForTimeout`,
  mà đợi bằng `expect(...)` tới khi trang đúng trạng thái.
- **Test chậm** quá `slowTestSeconds`, hoặc **cả bộ** quá `e2eSeconds` (luồng cần Supabase: `supabaseSeconds`; thời gian
  trình duyệt, đặt trong `flows.json`): xem phần nào chuyển xuống unit được.

Test lỗi: báo cáo Playwright kèm trace ở mục Artifacts của lần chạy. Lần chạy lỗi rồi chạy lại mới đạt cũng để lại
trace ở đó (`traces`, `traces-posting`, 7 ngày): xem bằng `npx playwright show-trace trace.zip`.

## Lệnh

```bash
npm test                     # unit
npm run test:e2e             # e2e; chạy một luồng: npx playwright test tour
npm run test:check           # quy tắc ở trên
npm run test:db              # quyền truy cập của cơ sở dữ liệu (supabase/tests/rls.sql), hai admin cùng lưu
npm run test:check -- --report test-results/e2e.json   # bảng theo luồng của lần e2e vừa chạy
```
