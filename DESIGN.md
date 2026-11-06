<!-- SPDX-License-Identifier: Apache-2.0 -->
# DESIGN.md

Quy chuẩn giao diện của VNeGov. Mọi mã giao diện phải theo tệp này. Muốn đổi quy chuẩn thì sửa tệp này trước, rồi mới sửa mã.

## 1. Nguồn và phạm vi

Phong cách lấy từ [hanbeego.com](https://hanbeego.com/), đọc ngày 06/11/2026 bằng `rea` (kiểm tra trang, chụp màn hình), computed style và CSS công khai của trang. Giá trị trong tệp này là giá trị quan sát được, rồi chỉnh cho phù hợp dịch vụ công.

Chỉ học **phong cách**. Không chép mã CSS, logo, linh vật, hình minh họa, nội dung hoặc tính năng trò chơi của Hanbeego. Mã giao diện VNeGov do đội tự viết.

## 2. Nguyên tắc

- **Thân thiện, chắc tay.** Nền trắng, chữ xám than, một màu đỏ làm hành động chính.
- **Thẻ và nút có khối.** Viền dày, cạnh dưới dày hơn, như vật có thể bấm được.
- **Một hành động chính trên mỗi khu vực.** Nút đỏ chỉ dùng cho việc quan trọng nhất.
- **Màu nhạt để phân nhóm, không để trang trí.** Dùng cho ô icon và nhãn nhỏ.
- **Dễ đọc trước đã.** Người dùng gồm người cao tuổi, khán giả dùng điện thoại và phòng chiếu sáng.

## 3. Token

Khai báo trong `app/web/src/style.css`. Mã giao diện chỉ dùng biến, không viết màu trực tiếp.

```css
:root {
  /* Màu chính */
  --brand-50: #fdf2f2;  --brand-100: #fde8e8;  --brand-200: #fcd2d2;
  --brand-500: #c81e1e; --brand-600: #b81414;  --brand-700: #9b1111;

  /* Chữ và viền */
  --ink-50: #f9fafb;  --ink-100: #f3f4f6; --ink-200: #e5e7eb; --ink-300: #d1d5db;
  --ink-500: #6b7280; --ink-600: #4b5563; --ink-700: #374151;
  --ink-800: #1f2937; --ink-900: #111827;

  /* Nền phụ */
  --cream-50: #fafaf9; --cream-100: #f5f5f4; --cream-200: #e7e5e4;

  /* Trạng thái */
  --success-50: #ecfdf5; --success-600: #059669; --success-700: #047857;
  --warning-50: #fffaf0; --warning-600: #d97706; --warning-700: #b45309;
  --info-50: #f5f6ff;    --info-700: #4f46e5;

  /* Vai trò */
  --background: #fff;
  --foreground: var(--ink-800);
  --card: #fff;
  --muted: var(--cream-50);
  --muted-foreground: var(--ink-600);
  --border: var(--ink-200);
  --primary: var(--brand-500);
  --primary-foreground: #fff;
  --ring: var(--brand-500);

  /* Hình khối */
  --radius-card: 1.25rem;  /* 20px: thẻ, nút vừa */
  --radius-hero: 1.5rem;   /* 24px: khối lớn, nút lớn */
  --radius-pill: 9999px;   /* ô tìm kiếm, nhãn, ô icon tròn */
  --space: 0.25rem;        /* mọi khoảng cách là bội của 4px */

  /* Font */
  --font-body: "Be Vietnam Pro", ui-sans-serif, system-ui, sans-serif;
  --font-heading: "Plus Jakarta Sans", "Be Vietnam Pro", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
}
```

Hanbeego dùng `#f76e6e` khi di chuột lên nút đỏ, nhưng chữ trắng trên màu đó không đủ tương phản. VNeGov dùng `--brand-600`.

## 4. Chữ

| Vai | Font | Cỡ | Đậm | Ghi chú |
|---|---|---|---|---|
| Tiêu đề trang | Heading | 30–36px | 700 | Khoảng cách chữ -0.004em |
| Tiêu đề thẻ | Heading | 16px | 700 | |
| Thân | Body | 16px | 400 | Dòng cao 1.5 |
| Phụ | Body | 14px | 400 | Màu `--muted-foreground` |
| Mục điều hướng | Body | 12–13px | 700 | |
| Nhãn nhóm | Body | 11px | 800 | In hoa, `--brand-600`, tối đa 2 từ |
| Nút | Body | 13–16px | 800 | In hoa, khoảng cách chữ 0.025em |
| Mã, số hiệu | Mono | 14px | 400 | Mã thủ tục, mã hồ sơ |

Số liệu lớn dùng font Heading, 30px trở lên, 700. Tiêu đề khối lớn được tô đỏ một dòng cho vế quan trọng.

## 5. Bố cục

- **Đầu trang:** cố định, cao 64px (80px từ 640px), nền trắng, viền dưới 2px `--brand-100`. Trái là tên và instance; phải là tìm kiếm, tài khoản.
- **Thanh bên:** rộng 256px từ 1024px trở lên, viền phải `--ink-100`, nhóm mục có nhãn nhóm. Dưới 1024px chuyển thành menu.
- **Nội dung:** hai cột. Cột chính co giãn, cột phải 340px cho thẻ phụ. Dưới 1024px xếp một cột.
- **Khoảng cách:** thẻ cách nhau 24px, đệm trong thẻ 16–20px.
- **Khối mở đầu:** bo 24px, nền `--brand-50`, tiêu đề, một câu mô tả, một nút chính.
- Không tràn ngang ở 390px.

## 6. Thành phần

### Thẻ

```css
.card {
  background: var(--card);
  border: solid var(--ink-200);
  border-width: 2px 2px 5px;
  border-radius: var(--radius-card);
  transition: transform .12s, box-shadow .12s, border-color .12s;
}
.card-link:hover { transform: translateY(-3px); box-shadow: 0 12px 28px -12px #0000002e; }
.card-link:active { transform: translateY(0); }
```

Khối thống kê nằm trong thẻ dùng nền `--cream-50`, viền 1px `--cream-200`, bo 24px.

### Nút

| Loại | Nền | Viền, bóng | Chữ |
|---|---|---|---|
| Chính | `--brand-500`, di chuột `--brand-600` | `box-shadow: 0 4px 0 0 var(--brand-700)` | Trắng |
| Phụ | Trắng, di chuột `--cream-100` | Viền 2px `--ink-200` | `--ink-700` |
| Thành công | `--success-600` | `0 4px 0 0 var(--success-700)` | Trắng |
| Nguy hiểm | Trắng | Viền 2px `--brand-200` | `--brand-600` |

Chiều cao 36, 40, 44, 48px; bo 20px, nút cao 44px trở lên bo 24px. Khi bấm: `translateY(3px)` và bóng còn `0 1px 0 0`. Chuyển động 100ms. Vô hiệu hóa: độ mờ 0.5.

### Ô nhập

Cao 44px, nền `--cream-100` với ô tìm kiếm và trắng với biểu mẫu, viền 2px `--ink-200`, bo 20px. Lỗi hiện ngay dưới ô, kèm cách sửa.

### Ô icon và nhãn

- **Ô icon:** tròn 36–40px, nền màu nhạt (`--brand-50`, `--success-50`, `--warning-50`, `--info-50`), icon cùng tông.
- **Nhãn:** dạng viên thuốc, nền nhạt, viền 1px, chữ 11px đậm 800.
- **Icon:** một bộ duy nhất, nét mảnh, 16–20px. Không dùng emoji.

### Trạng thái

Mọi trạng thái có **chữ và icon**, không chỉ có màu, vì đỏ cũng là màu thương hiệu.

| Trạng thái | Màu |
|---|---|
| Đúng hạn, Hợp lệ, Đã thẩm định | `--success-700` trên `--success-50` |
| Sắp hết hạn, Chưa thẩm định, Do AI đọc | `--warning-700` trên `--warning-50` |
| Quá hạn, Không hợp lệ | `--brand-600` trên `--brand-50` |
| Dữ liệu thử, Mô phỏng | `--info-700` trên `--info-50` |

Mỗi màn hình có đủ trạng thái đang tải, trống và lỗi.

## 7. Chuyển động

- Phản hồi thao tác: 100–120ms.
- Chỉ dùng chuyển động có ý nghĩa: luồng tự dựng, chạy thử, bản đồ phường sáng, đồng hồ hạn, nhân vật 3D.
- Không dùng chuyển động trang trí chạy liên tục.
- Bắt buộc tôn trọng `prefers-reduced-motion`.

## 8. Chế độ tối

Không bắt buộc cho bản dự thi. Nếu làm, chỉ đổi biến vai trò:

```css
.dark {
  --background: #111825; --foreground: #ebe8e1; --card: #182130;
  --muted: #202b3b; --muted-foreground: #aab2b2; --border: #354357;
  --primary-foreground: #fff8ee; --ring: #d96762;
}
```

## 9. Khả năng tiếp cận

Tương phản đã tính trên nền trắng:

| Màu chữ | Tỷ lệ | Dùng cho |
|---|---|---|
| `--ink-800` | 14,68 | Chữ chính |
| `--ink-600` | 7,56 | Chữ phụ |
| `--brand-600` | 6,67 | Chữ đỏ |
| `--brand-500` | 5,74 | Chữ đỏ cỡ lớn, nền nút |
| `--success-700` | 5,48 | Chữ xanh |
| `--ink-500` | 4,83 | Chữ phụ tối thiểu |

- **Không dùng** `#9ca3af` cho chữ: tỷ lệ 2,54, không đạt WCAG AA. Hanbeego có dùng, VNeGov thì không.
- Vòng lấy nét 2px `--ring`, cách viền 2px.
- Vùng bấm tối thiểu 44px trên điện thoại.
- Chế độ người cao tuổi: chữ thân 20px, nút 56px, mỗi màn hình một việc.

## 10. Áp dụng cho VNeGov

| Màn hình | Cách áp dụng |
|---|---|
| Trợ lý hỏi đáp | Khối mở đầu, ô hỏi lớn, câu trả lời trong thẻ, trích dẫn là nhãn bấm được |
| Nhân vật 3D | Nằm trong thẻ bên cạnh câu trả lời, trạng thái là nhãn |
| Thủ tục | Lưới thẻ, nhãn nhóm phía trên tên thủ tục |
| Hồ sơ của tôi | Thẻ hồ sơ, tiến độ theo bước, hạn dùng nhãn trạng thái |
| Hàng việc | Bảng trong thẻ, đồng hồ hạn dùng nhãn trạng thái, đọc được từ xa |
| Xưởng dịch vụ | Ba cột trong khung ứng dụng, thanh quỹ thời gian dùng màu trạng thái |
| Kho thủ tục | Lưới thẻ gói, nhãn người ký và thẩm định |
| Bảng điều hành | Khối thống kê, bản đồ chấm có bảng thay thế |
| Trang kiểm chứng | Một thẻ giữa trang, trạng thái lớn có icon và chữ |

Mọi màn hình không dùng thuật ngữ kỹ thuật (BPMN, task, workflow) và không dùng dấu gạch ngang dài trong chữ hiển thị.

## 11. Không làm

- Không dùng hình minh họa, linh vật, logo hoặc nội dung của Hanbeego.
- Không dùng quốc huy, quân hàm, trang phục ngành, biểu trưng cơ quan nhà nước.
- Không dùng chuỗi ngày học, thử thách, xu hoặc các yếu tố trò chơi: đây là dịch vụ công.
- Không dùng màu viết trực tiếp, kích thước bo góc ngoài token, hoặc font ngoài danh sách trên.
- Không thêm thư viện giao diện nếu chưa cập nhật `COPYRIGHT.md` và mục Giấy phép của README.

## 12. Thư viện đề xuất

| Thư viện | Phiên bản khi đọc | Giấy phép theo metadata npm | Ghi chú |
|---|---|---|---|
| `@fontsource/be-vietnam-pro` | đã có | OFL-1.1 | Chữ thân |
| `@fontsource/plus-jakarta-sans` | 5.3.0 | OFL-1.1 | Tiêu đề, chưa thêm |
| `@fontsource/jetbrains-mono` | 5.3.0 | OFL-1.1 | Mã, chưa thêm |
| `lucide-vue-next` | 1.0.0 | ISC | Icon, chưa thêm |

Trước khi thêm phải kiểm tệp LICENSE gốc, ghim phiên bản và cập nhật `COPYRIGHT.md`.

## 13. Kiểm tra trước khi xong

- [ ] Chỉ dùng biến trong mục 3.
- [ ] Mỗi khu vực có tối đa một nút chính.
- [ ] Có đủ trạng thái đang tải, trống, lỗi.
- [ ] Không tràn ngang ở 390px, dùng được bằng bàn phím.
- [ ] Tôn trọng `prefers-reduced-motion`.
- [ ] Trạng thái có chữ và icon, không chỉ có màu.
