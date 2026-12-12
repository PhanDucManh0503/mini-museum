# Test: viết gì, để ở đâu, giữ gọn thế nào

Mục tiêu: mỗi test bảo vệ một điều cụ thể mà người xem hay code cần, và bộ test không phình ra theo thời gian. Phần lớn
quy tắc dưới đây được `npm run test:check` tự kiểm tra trong CI, nên test lỗi thời bị báo ngay ở PR làm nó lỗi thời.

## Hai tầng

| | Unit | End-to-end (e2e) |
|---|---|---|
| Kiểm tra | Logic thuần trong `src/lib` (tính toán, chia phòng, tìm kiếm) | Luồng của người xem trên trình duyệt thật |
| Công cụ | Vitest | Playwright (máy tính và điện thoại Pixel 7) |
| Đặt ở | Cạnh file được test: `layout.ts` → `layout.test.ts` | `e2e/<luồng>.spec.ts`, mỗi luồng một file |
| Chạy | `npm test` (dưới 1 giây) | `npm run test:e2e` (khoảng 1 phút) |

**Chọn tầng:**

- Kiểm tra được bằng unit thì viết unit: nhanh, không chập chờn, chỉ ra đúng hàm hỏng. Ví dụ: "phòng không quá 24
  tranh", "không treo tranh chắn lối đi" là unit test của `layout.ts`, chạy với 37, 300 và 1.000 tranh.
- E2E chỉ cho điều chỉ thấy được khi trang chạy thật: bấm, chuyển trang, mã QR, 404, phòng 3D.
- Sửa một lỗi: thêm test tái hiện lỗi đó ở tầng thấp nhất bắt được nó, rồi mới sửa.
- Test kiểm tra hành vi người xem thấy (vai trò, tên nút, nội dung), không kiểm tra class CSS hay cấu trúc HTML. Dữ
  liệu lấy từ `catalog.json` (`e2e/support.ts`), không chép tên tranh vào test.
- Truy cập (người dùng trình đọc màn hình, bàn phím, mắt kém): trang mới thì thêm vào danh sách trong
  `e2e/a11y.spec.ts`; giao diện chỉ hiện khi bấm (hộp thoại, bảng) thì gọi `accessibilityProblems(page)` lúc nó đang mở,
  trong test của luồng đó. Hàm này dùng axe, kiểm theo WCAG 2.2 mức AA.

## Sổ luồng e2e: `e2e/flows.json`

Mỗi luồng có `id` (tên file), `name`, `plan` (mã việc trong [PLAN.md](PLAN.md) mà luồng bảo vệ), `maxTests` (số test
tối đa) và `desktopOnly` (bỏ qua trên điện thoại, vd. phòng 3D cần bàn phím).

- Thêm test cho luồng có sẵn: viết vào file của luồng đó. Đầy `maxTests` thì gộp các test đi cùng một đường; chỉ
  nâng `maxTests` khi có lý do, ghi lý do trong PR.
- Luồng mới (vd. P2.10 đăng tranh): thêm một dòng vào `flows.json` và tạo `e2e/<id>.spec.ts` trong cùng PR.
- Mỗi luồng một file nên hai người làm hai việc hiếm khi sửa chung một file test.

## `npm run test:check` báo lỗi khi

| Trường hợp | Cách sửa |
|---|---|
| File `e2e/x.spec.ts` không có trong `flows.json`, hoặc luồng không có file | Thêm luồng vào sổ, hoặc chuyển test vào luồng có sẵn |
| Một luồng có nhiều test hơn `maxTests` | Gộp test, hoặc nâng `maxTests` kèm lý do |
| Luồng gắn với mã việc không có trong PLAN.md, hoặc việc đã bị gạch bỏ | Xóa luồng và test của nó, hoặc sửa mã |
| Test mở một trang hay file mà web không còn (`goto`, `request.get`) | Sửa đường dẫn, hoặc xóa test nếu trang đã bỏ |
| `test.skip` / `fixme` / `todo` không ghi `(until <mã việc>)` | Ghi việc mà xong thì test chạy lại được, vd. `"(until P3.10)"` |
| Test đang skip mà việc ghi trong `until` đã `[x]` | Bật test lại hoặc xóa |
| Unit test không còn file cạnh nó, hoặc không import file đó | Chuyển test theo file, hoặc xóa |

## Sau mỗi lần chạy e2e trong CI

Bước "E2E report" ghi vào trang tóm tắt của lần chạy một bảng theo luồng: số lượt chạy, đạt, bỏ qua, chập chờn, lỗi,
thời gian. Bước này cảnh báo (không chặn) khi:

- **Test chập chờn** (lỗi rồi chạy lại mới đạt): tìm nguyên nhân, đừng tăng số lần chạy lại hay thêm `waitForTimeout`.
  Đợi bằng `expect(...)` cho tới khi trang đúng trạng thái. Test lỗi thì báo cáo Playwright kèm trace được tải lên mục
  Artifacts của lần chạy.
- **Test chậm** quá `slowTestSeconds`, hoặc **cả bộ** quá `e2eSeconds` (tính theo thời gian trình duyệt, trong
  `flows.json`): xem có phần nào chuyển xuống unit được không.

## Lệnh

```bash
npm test                     # unit
npm run test:e2e             # e2e; chạy một luồng: npx playwright test tour
npm run test:check           # quy tắc ở trên
npm run test:check -- --report test-results/e2e.json   # bảng theo luồng của lần e2e vừa chạy
```
