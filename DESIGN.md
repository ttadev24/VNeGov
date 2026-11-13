<!--
============================================================================
VNeGov — Chính Quyền Số
Copyright (C) 2026  HUTECH-FOSS 2026

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

SPDX-License-Identifier: Apache-2.0
For more information, visit: https://github.com/ttadev24/VNeGov
============================================================================
-->

# DESIGN.md: giao diện VNeGov

Tài liệu này là nguồn duy nhất cho giao diện. Mọi thay đổi giao diện sửa tài liệu này trước, rồi mới sửa mã. Không sao chép mã, logo, mascot, hình minh hoạ hay nội dung từ sản phẩm khác.

Tài liệu có hai phần. **Phần I (mục A đến E)** nói giao diện phục vụ ai, họ đang ở hoàn cảnh nào, đi qua những bước nào, và nhóm làm thiết kế theo vòng nào. **Phần II (mục 1 đến 8)** là hệ thống giao diện: chữ, token, bố cục, thành phần, trạng thái, truy cập và bảng kiểm. Mỗi quy tắc ở Phần II phải truy về được một nhu cầu ở Phần I; quy tắc nào không truy được thì xem lại.

# Phần I: Tư duy thiết kế

## A. Persona

Bốn persona dưới đây là **giả thuyết thiết kế**, dựng từ đề bài OLP 2026, thực tế sáp nhập phường xã ở TP.HCM năm 2025 và mục 1, 2, 7 của `docs/design/2026-11-13-luong-moi-design.md`. Nhóm chưa phỏng vấn người dùng thật; mục D ghi việc kiểm chứng còn phải làm. Tên chỉ để gọi cho dễ, không phải người thật.

| Persona | Là ai | Cần gì | Sợ gì | Thiết bị và bối cảnh |
|---|---|---|---|---|
| **Bác Tư**, người dân lớn tuổi | Về hưu, cần giấy tờ hộ tịch cho con cháu, quen tên phường cũ trước sáp nhập | Biết phải mang gì, nộp ở đâu, lệ phí bao nhiêu, nói bằng giọng thay vì gõ | Đi lại nhiều lần vì thiếu giấy; chữ nhỏ; bấm nhầm; bị hỏi những từ không hiểu | Điện thoại cũ, màn hình nhỏ, mạng chập chờn; thường có người nhà ngồi cạnh |
| **Chị Lan**, người dân đi làm | Cần làm thủ tục trong giờ nghỉ trưa, quen dùng điện thoại | Câu trả lời nhanh, có căn cứ, chụp giấy để biết còn thiếu gì, mang phiếu sang Cổng Dịch vụ công | Mất thời gian; nộp hồ sơ bị trả vì thiếu một tờ; lộ ảnh căn cước | Điện thoại đời mới, một tay, vừa làm vừa xem |
| **Anh An**, Chuyên viên Sở | Cán bộ Sở Tư pháp, nhận các câu trợ lý không có căn cứ | Thấy ngay câu nào sắp quá hạn, có nháp AI kèm nguồn để sửa, biết máy kiểm còn báo gì trước khi trình | Trả lời sai luật rồi chịu trách nhiệm; soạn lại từ đầu những câu đã có người hỏi | Máy tính bàn hai màn hình, giờ hành chính, làm nhiều câu một lúc |
| **Chị Nhung**, Lãnh đạo Sở | Người duyệt cuối, chịu trách nhiệm câu trả lời công bố | Duyệt nhanh nhưng chắc: thấy căn cứ, thấy việc gì sẽ xảy ra khi duyệt, trả về có lý do; nhìn được dân hỏi gì nhiều | Một câu sai được phát hành dưới tên Sở; không biết luật sắp đổi ảnh hưởng tới câu nào | Máy tính, đôi khi duyệt trên điện thoại giữa các cuộc họp |

Cán bộ một cửa ở phường dùng chung cổng công khai như người dân: họ hỏi thay người đứng trước quầy, nên mọi điều đúng với Chị Lan cũng phải đúng khi họ đọc to cho người khác nghe.

## B. Thấu cảm

Bản đồ thấu cảm rút gọn cho hai phía. Mỗi dòng cuối là điều giao diện phải làm, và chỉ ra quy tắc ở Phần II thực hiện nó.

**Người dân (Bác Tư, Chị Lan)**

- *Nói:* "Tôi ở phường cũ, giờ là phường nào?", "Có cần mang giấy ly hôn không?", "Lệ phí bao nhiêu?"
- *Nghĩ:* Sợ thông tin trên mạng đã cũ; không chắc câu trả lời có đúng luật không.
- *Làm:* Hỏi một câu dài kiểu nói chuyện; chụp giấy tờ bằng điện thoại, thường nghiêng và tối; quay lại sau vài ngày để xem cán bộ trả lời chưa.
- *Cảm thấy:* Lo bị trả hồ sơ; ngại hỏi lại cán bộ; mệt khi phải đọc văn bản pháp luật.
- *Vì vậy giao diện:* trả lời bằng khối ngắn, mỗi con số có chip trích dẫn (mục 5); tự hỏi lại tối đa hai lần bằng nút chọn thay vì bắt gõ; nói rõ ảnh không được lưu; có Chữ lớn, giọng nói và đọc to (mục 7); không bao giờ để trang trắng khi một dịch vụ tắt (mục 6).

**Cán bộ Sở (Anh An, Chị Nhung)**

- *Nói:* "Câu này luật nào?", "Đã có ai hỏi giống thế chưa?", "Duyệt cái này thì người dân thấy gì?"
- *Nghĩ:* Trách nhiệm pháp lý nằm ở chữ ký của mình; AI có thể bịa.
- *Làm:* Mở hàng việc đầu giờ, xử lý theo hạn; đối chiếu đoạn trích với văn bản gốc; trả về khi thiếu căn cứ.
- *Cảm thấy:* Áp lực hạn trả lời; ngại công cụ mới làm chậm việc.
- *Vì vậy giao diện:* thẻ hàng việc có đồng hồ hạn và vạch đánh dấu việc của mình (mục 5); nháp AI luôn kèm chip kiểm (căn cứ, con số, hiệu lực) và nguồn tô vàng; người soạn không thấy nút duyệt; trước khi duyệt hiện "ba việc sẽ xảy ra"; trả về bắt buộc có lý do.

## C. Hành trình

Mỗi hành trình đi qua các màn đã chốt trong `screens-v1` (màn 1 đến 13). Cột "điểm đau" là chỗ dễ bỏ cuộc nhất; cột "giao diện đỡ bằng" là cam kết thiết kế ở chỗ đó.

**Hành trình 1: Chị Lan chuẩn bị hồ sơ xin giấy xác nhận tình trạng hôn nhân**

| Bước | Màn | Chị Lan làm | Điểm đau | Giao diện đỡ bằng |
|---|---|---|---|---|
| Hỏi | Trang chủ, Hỏi đáp | Gõ hoặc nói một câu có tên phường cũ | Không biết tên phường mới | Nhận tên phường cũ, hiện viên "phường cũ, nay là" |
| Được hỏi lại | Hỏi đáp | Chọn "Đã ly hôn" | Câu hỏi pháp lý khó hiểu | Câu hỏi đời thường, 2 đến 4 nút chọn, tối đa hai lần |
| Đọc trả lời | Hỏi đáp | Xem lệ phí, giấy cần mang, các bước | Không tin con số | Dải số liệu có chip trích dẫn, mở được đoạn luật nguyên văn |
| Chụp giấy | Đọc giấy tờ | Chụp quyết định ly hôn | Sợ lộ ảnh; ảnh mờ | Dòng "Ảnh chỉ dùng trong phiên này"; khung đỏ đánh số đúng chỗ lấy giá trị; sửa từng ô |
| Mang phiếu | Phiếu chuẩn bị | Tải tờ khai điền sẵn, lưu mã QR | Tưởng phiếu là đã nộp | Dòng "Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp"; nút chính dẫn sang Cổng Dịch vụ công của đúng thủ tục |

**Hành trình 2: Bác Tư hỏi câu trợ lý chưa có căn cứ**

| Bước | Màn | Bác Tư làm | Điểm đau | Giao diện đỡ bằng |
|---|---|---|---|---|
| Hỏi bằng giọng | Hỏi đáp, Chữ lớn | Bấm micro 132px, nói | Gõ khó; chữ nhỏ | Mỗi màn một việc, nút 64px, tự đọc to |
| Không có căn cứ | Hỏi đáp | Nghe "chưa có căn cứ" | Thấy bị bỏ rơi | Câu trả lời không đoán; mời "Hỏi cán bộ" với câu hỏi điền sẵn |
| Gửi cán bộ | Hỏi cán bộ | Nhận mã theo dõi | Quên mã | Mã ngắn hiện ngay, kèm liên kết `/theo-doi?ma=` mở thẳng câu hỏi |
| Quay lại | Theo dõi | Mở lại sau hai ngày | Không biết đang ở đâu | Bốn bước tiến độ có chữ; câu trả lời mang dấu "Đã được Lãnh đạo Sở duyệt"; đọc to |

**Hành trình 3: Anh An và Chị Nhung trả lời câu đó**

| Bước | Màn | Ai làm | Điểm đau | Giao diện đỡ bằng |
|---|---|---|---|---|
| Phân loại | Hàng việc | Anh An gắn mục đã có, gộp, hoặc soạn mới | Trùng câu đã trả lời | Gợi ý mục tri thức và câu gần giống ngay trong ngăn phân loại |
| Soạn | Soạn trả lời | Anh An sửa nháp AI, thêm căn cứ AI không tìm được | AI không có nguồn | "Thêm căn cứ" chọn điều luật hoặc thủ tục; chip kiểm báo ngay |
| Trình | Soạn trả lời | Anh An bấm "Trình Lãnh đạo Sở" | Trình khi máy kiểm còn báo lỗi | Nút bị chặn kèm câu nói rõ kiểm nào chưa qua |
| Duyệt hoặc trả về | Chờ duyệt | Chị Nhung đọc căn cứ, xem "ba việc sẽ xảy ra" | Duyệt nhầm tên mình cho câu người khác chưa kiểm | Bốn mắt: người soạn không duyệt được; trả về bắt buộc lý do 5 đến 500 ký tự |
| Tri thức tăng | Kho tri thức, Điều hành | Người sau hỏi cùng câu | Câu đã duyệt bị luật mới làm sai | Mục tri thức tự gắn cờ khi luật nó trích sắp hết hiệu lực; bảng điều hành hiện tác động |

## D. Quy trình Double Diamond

Nhóm làm giao diện theo hai viên kim cương, mỗi viên mở rộng rồi thu hẹp. Bảng ghi việc đã làm thật trong đợt "luồng mới" (11/2026) và việc còn lại; không ghi việc chưa làm như đã làm.

| Pha | Mở hay thu | Đã làm | Bằng chứng trong repo |
|---|---|---|---|
| **Khám phá** (Discover) | Mở | Đọc đề bài OLP 2026; khảo sát mã hiện có; nhận ra bản cũ làm lại việc của Cổng Dịch vụ công và VNeID | Mục 1 của spec luồng mới |
| **Xác định** (Define) | Thu | Chốt vấn đề: chuẩn bị hồ sơ trước Cổng, không thay Cổng; viết mục tiêu, không làm, phản mục tiêu | Mục 2 của spec luồng mới |
| **Phát triển** (Develop) | Mở | Vẽ 13 màn, so cách A (xoá trước, dựng theo đợt) với các cách khác; người dùng chọn cách A và duyệt màn | `screens-v1`, mục 4 của spec |
| **Chuyển giao** (Deliver) | Thu | Làm theo 32 việc, mỗi việc có người soát; chạy kiểm thử trình duyệt trên mọi luồng, sửa lỗi tìm được rồi chạy lại | Kế hoạch luồng mới, `e2e/*.spec.mjs` |

**Vòng lặp.** Mỗi lỗi trải nghiệm tìm được ở pha Chuyển giao quay về đúng pha của nó, không vá tại chỗ. Ví dụ đã gặp: câu hỏi có tên phường cũ bị trả "chưa có căn cứ" (về Xác định: hỏi lại phải đi trước trả lời); chuyên viên không thêm được căn cứ khi AI không tìm thấy (về Phát triển: thêm "Thêm căn cứ" vào màn soạn). Sửa xong thì cập nhật Phần II trước, rồi mới sửa mã.

**Còn phải kiểm chứng** (vòng kim cương tiếp theo):

1. Thử với ít nhất ba người dân lớn tuổi và ba cán bộ một cửa thật, giao đúng hành trình 1 và 2, ghi chỗ họ dừng lại hoặc hỏi lại.
2. Thử với một chuyên viên và một lãnh đạo Sở tư pháp trên hành trình 3, đo thời gian từ lúc mở hàng việc tới lúc duyệt.
3. Kiểm giấy chụp thật trong điều kiện xấu (tối, nghiêng, nhoè) so với giấy mẫu nhóm in.
4. Ghi kết quả vào tài liệu này: persona nào sai thì sửa persona, quy tắc nào không đỡ được điểm đau thì sửa quy tắc.

## E. Nguyên tắc trải nghiệm

Năm nguyên tắc rút từ A đến D. Khi hai quy tắc ở Phần II mâu thuẫn, nguyên tắc đứng trước thắng.

1. **Đúng trước, nhanh sau.** Không có căn cứ thì nói không có căn cứ và chỉ đường hỏi cán bộ; không bao giờ đoán. Mỗi con số pháp lý truy về được nguồn.
2. **Hỏi ít, hỏi đúng lúc.** Hỏi lại bằng nút chọn, tối đa hai lần, chỉ khi câu trả lời phụ thuộc vào điều đó.
3. **Riêng tư thấy được.** Người dân được nói rõ ảnh của họ không được lưu, ngay tại chỗ họ tải ảnh lên.
4. **Một màn, một việc chính.** Mỗi màn chỉ một nút chính; ở Chữ lớn, mỗi màn chỉ một việc.
5. **Trách nhiệm rõ ràng.** Cán bộ luôn thấy ai soạn, ai duyệt, duyệt thì điều gì xảy ra; hệ thống chặn một người tự soạn tự duyệt.

# Phần II: Hệ thống giao diện

## 1. Định hướng

- **Tin cậy trước tiên.** Người dân hỏi về giấy tờ, lệ phí, thời hạn. Giao diện phải trông chắc chắn, rõ ràng, không phô trương. Mọi con số và đoạn trích pháp lý đều đi kèm nguồn.
- **Hiện đại, ít chữ.** Một màu hành động duy nhất (đỏ `--accent`), nền trung tính, bo góc vừa phải, đổ bóng nhẹ. Không gradient, không biểu tượng cảm xúc; biểu tượng chỉ từ `@phosphor-icons/react`.
- **Điện thoại trước cho người dân.** Cổng công khai thiết kế ở 360px: một cột, nút lớn, thanh dưới 4 mục. Máy tính chỉ thêm khoảng trống, không thêm chức năng.
- **Máy tính trước cho Sở.** Khu cán bộ dùng thanh bên trái, bảng, hai cột. Điện thoại vẫn đọc và duyệt được, nhưng không phải nơi soạn.
- Hai khung giao diện: `PublicShell` (người dân) và `SoShell` (cán bộ Sở). Đường dẫn quyết định khung; không có đường vào khu Sở từ thanh công khai ngoài nút "Cán bộ Sở".

## 2. Chữ

- Chữ thường: **Be Vietnam Pro** 400, 500, 600, 700 (800 cho số lớn và tiêu đề trang). Chữ cố định chiều rộng: **JetBrains Mono** 400, 500 (mã thủ tục, số hiệu điều luật, mã hồ sơ).
- Thang cỡ chữ (px): **12, 13, 14, 15, 17, 20, 24, 34, 52**. Không dùng cỡ khác.
  - 12: nhãn phụ, chú thích. 13: chip, siêu dữ liệu. 14: chữ trong bảng và thẻ. 15: chữ thường (cỡ gốc của `body`). 17: chữ dẫn, câu trả lời. 20: tiêu đề khối. 24: tiêu đề trang. 34 và 52: số lớn (KPI) và tiêu đề trang chủ.
- Dòng cách 1,55 cho chữ chạy, 1,2 cho tiêu đề. Tiêu đề `text-wrap: balance`. Số trong bảng và KPI dùng `font-variant-numeric: tabular-nums`.
- Chế độ **Chữ lớn**: cỡ chữ chạy 20px, tiêu đề 34px, nút cao 64px; xem mục 7.

## 3. Tokens

Một khối `:root`, khớp từng ký tự với `app/web/app/tokens.css` (`app/web/lib/styles.test.js` so khớp tên token của khối này). Component chỉ dùng token, không viết màu, bo góc hay bóng thẳng. Các thang `--ink-N`, `--brand-N`, `--success-N`, `--warning-N`, `--info-N` và nhóm vai trò cũ (`--card`, `--border`, `--primary`...) còn tồn tại cho thành phần chưa làm lại; chúng trỏ về token mới và sẽ bị bỏ khi màn cuối được làm lại. Màn mới chỉ dùng nhóm đầu: `--bg` đến `--r-lg`, `--pill`, `--on-accent`, `--shadow`.

```css
:root {
  /* Design tokens of the approved screens (DESIGN.md section 3): light is the default */
  --bg: #f4f5f7;          /* page canvas */
  --surface: #ffffff;     /* cards, panels, inputs */
  --surface-2: #f7f8fa;   /* quiet panels, rail, hover fills */
  --line: #e3e6eb;        /* hairlines */
  --line-2: #d3d8df;      /* input and control borders */
  --ink: #121826;         /* body text */
  --ink-2: #364152;       /* secondary text */
  --ink-3: #5f6b7c;       /* hints; 4.5:1 on --surface */
  --accent: #c81e1e;      /* the one action colour and the seal */
  --accent-ink: #9b1111;  /* accent as text and hover */
  --accent-soft: #fdecec;
  --ok: #0f7a55;     --ok-soft: #dff5ec;
  --warn: #a65d05;   --warn-soft: #fff3dc;
  --info: #3c46c9;   --info-soft: #ecedff;
  --on-accent: #ffffff;   /* text on --accent, --ok and the ink buttons */
  --shadow: 0 1px 2px rgb(18 24 38 / 6%), 0 12px 32px -14px rgb(18 24 38 / 22%);
  --r-xs: 4px;  --r-sm: 10px;  --r: 14px;  --r-lg: 20px;  --pill: 999px;

  /* Neutral and status scales: older components still read these; dark mode redefines them (DESIGN.md section 3) */
  --brand-50: #fdf2f2;  --brand-100: #fde8e8; --brand-200: #fcd2d2;
  --brand-300: #fba3a3; --brand-400: #f76e6e; --brand-500: #c81e1e;
  --brand-600: #b81414; --brand-700: #9b1111; --brand-800: #7f1010;
  --brand-900: #630e0e;
  --ink-50: #f6f7f9;  --ink-100: #eef0f3; --ink-200: #e1e4e9; --ink-300: #cbd1d9;
  --ink-400: #98a1ae; /* borders and icons only, never text */
  --ink-500: #5f6b7c; --ink-600: #485366; --ink-700: #364152;
  --ink-800: #1f2836; --ink-900: #0f1623;
  --success-50: #ecfdf5;  --success-100: #d1fae5; --success-200: #a7f3d0;
  --success-300: #6ee7b7; --success-400: #34d399; --success-500: #10b981;
  --success-600: #059669; --success-700: #047857; --success-800: #065f46;
  --warning-50: #fffaf0;  --warning-100: #fff2db; --warning-200: #fde68a;
  --warning-300: #fcd34d; --warning-400: #fbbf24; --warning-500: #f59e0b;
  --warning-600: #d97706; --warning-700: #b45309; --warning-800: #92400e;
  --gold-500: #d9a521;
  --info-50: #f5f6ff;     --info-100: #eaebff;    --info-700: #4f46e5;

  /* Roles of the older components, now pointing at the tokens above */
  --background: var(--bg);
  --foreground: var(--ink);
  --card: var(--surface);
  --muted: var(--surface-2);
  --muted-foreground: var(--ink-3);
  --border: var(--line);
  --border-strong: var(--line-2);
  --primary: var(--accent);
  --primary-hover: var(--accent-ink);
  --primary-foreground: var(--on-accent);
  --ring: var(--accent);
  --radius-sm: 0.5rem;
  --radius-card: 0.75rem;
  --radius-hero: 1rem;
  --radius-pill: var(--pill);
  --space: 0.25rem;
  --shadow-1: 0 1px 2px rgb(15 22 35 / 6%);
  --shadow-2: var(--shadow);
  --blur: blur(10px);

  /* Stage: the dark surface of signing moments only */
  --stage: var(--ink-900);
  --stage-raised: #18202d;
  --stage-border: #2a3444;
  --stage-foreground: var(--ink-100);
  --stage-muted: #a9b2c0;
  --stage-seal: var(--brand-400);
  --stage-ok: var(--success-400);

  /* Portal and shell */
  --strip: var(--brand-800);
  --strip-line: var(--gold-500);
  --strip-foreground: var(--brand-100);

  /* Motion */
  --ease: cubic-bezier(.2, .7, .2, 1);
  --ease-spring: cubic-bezier(.34, 1.56, .64, 1);
  --fast: 100ms;
  --base: 150ms;
  --reveal: 450ms;

  /* Fonts */
  --font-body: "Be Vietnam Pro", ui-sans-serif, system-ui, sans-serif;
  --font-heading: var(--font-body);
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
}
```

Bộ tối đi theo `prefers-color-scheme` của thiết bị, không có nút chuyển. Chỉ định nghĩa lại giá trị, không đổi tên:

```css
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0d1119;  --surface: #151b26;  --surface-2: #1a2130;  --line: #263042;  --line-2: #334056;
    --ink: #eef1f6;  --ink-2: #c7cfdb;  --ink-3: #97a2b3;
    --accent: #f0574f;  --accent-ink: #ffb4ae;  --accent-soft: #3a1717;
    --ok: #4fd1a0;  --ok-soft: #123227;  --warn: #f2b45c;  --warn-soft: #3a2a10;  --info: #9aa3ff;  --info-soft: #1d2147;
    --on-accent: #0d1119;
    --shadow: 0 1px 2px rgb(0 0 0 / 30%), 0 16px 40px -16px rgb(0 0 0 / 60%);

    /* The older scales follow the dark canvas, so a component that still reads them stays legible */
    --ink-50: #0d1119;  --ink-100: #151b26;  --ink-200: #263042;  --ink-300: #334056;
    --ink-500: #97a2b3;  --ink-600: #a9b3c2;  --ink-700: #c7cfdb;  --ink-800: #e1e6ee;  --ink-900: #eef1f6;
    --brand-50: #3a1717;  --brand-100: #3a1717;  --brand-200: #5a2323;  --brand-600: #ffb4ae;  --brand-700: #ffb4ae;
    --success-50: #123227;  --success-100: #123227;  --success-600: #4fd1a0;  --success-700: #4fd1a0;  --success-800: #4fd1a0;
    --warning-50: #3a2a10;  --warning-100: #3a2a10;  --warning-700: #f2b45c;  --warning-800: #f2b45c;
    --info-50: #1d2147;  --info-100: #1d2147;  --info-700: #9aa3ff;
  }
}
```

Cặp màu đã kiểm: `--ink` trên `--bg` và `--surface`; `--ink-2` và `--ink-3` trên `--surface`; `--accent-ink` trên `--accent-soft`; `--ok`, `--warn`, `--info` trên `--surface` và trên `-soft` của chính nó.

## 4. Bố cục

- **Khung.** Cổng công khai: thanh trên dính (64px) và nội dung giữa, rộng tối đa 1180px; dưới 1024px thêm thanh dưới 4 mục. Khu Sở: thanh bên trái 248px (nền `--surface-2`, viền phải `--line`) và nội dung chiếm phần còn lại, tối đa 1280px; dưới 1024px thanh bên thành ngăn kéo mở bằng nút menu.
- **Lưới.** Bội số của 4px (4, 8, 12, 16, 24, 32). Khoảng cách giữa khối 16px (24px trên máy tính), giữa thành phần trong khối 8 hoặc 12px.
- **Mép điện thoại.** Lề ngang 16px; mép trên nội dung cách thanh trên 16px; mép dưới chừa chỗ thanh dưới cộng `env(safe-area-inset-bottom)`.
- **Điểm gãy.** 640px (hai cột nhỏ), 1024px (đổi khung). Không thêm điểm gãy khác.
- Mỗi trang có đúng một `h1`. Trang người dân đặt câu hỏi hoặc việc cần làm lên đầu; trang Sở đặt hàng việc hoặc bảng lên đầu.

## 5. Thành phần

Thành phần dùng tên lớp `kebab-case` tiếng Anh. Mọi thành phần có đủ trạng thái hover, focus, disabled.

- **Nút** (`.btn`): cao tối thiểu 44px, bo `--r-sm`, chữ 15px/600. Chính (`.btn-primary`): nền `--accent`, chữ `--on-accent`; mỗi màn chỉ một nút chính. Phụ: viền `--line-2`, nền `--surface`. Nhẹ (`.btn-ghost`): không viền. Nguy hiểm dùng viền `--accent`, không tô đặc. Biểu tượng 18px bên trái chữ, luôn kèm chữ trừ nút đóng.
- **Chip** (`.chip`): bo `--pill`, 13px/600, nền `--surface-2`, viền `--line`. Chip trạng thái dùng cặp `--ok`/`--ok-soft`, `--warn`/`--warn-soft`, `--info`/`--info-soft`, `--accent-ink`/`--accent-soft`; luôn kèm chữ, màu chỉ nhắc lại.
- **Chip trích dẫn** (`.cite`): chip chữ mono 13px ghi điều luật ("NĐ 123/2015, Điều 22"); bấm mở đoạn trích nguyên văn. Mọi con số pháp lý trong câu trả lời có chip này đứng ngay sau.
- **Khối trả lời** (`.answer`): thẻ `--surface`, viền `--line`, bo `--r`, chữ 17px. Từ trên xuống: câu trả lời ngắn, các bước, hàng chip trích dẫn, dòng "Cập nhật theo luật ngày ..." và nút đọc to. Câu trả lời do cán bộ duyệt có nhãn "Đã duyệt" cạnh tên người duyệt.
- **Ô xác nhận trường** (`.field-confirm`): một hàng cho mỗi trường đọc từ ảnh: nhãn, giá trị sửa được, trạng thái (đã đọc, cần xem lại). Lưới ba cột `26px 1fr auto`; dưới 640px giá trị xuống dòng thứ hai. Giá trị đọc từ ảnh chỉ nằm trong bộ nhớ trình duyệt, không ghi đi đâu.
- **Khung khoanh vùng** (`.crop-frame`): ảnh giấy tờ với khung kéo thả bốn góc; góc kéo cao 44px, viền `--accent` 2px, vùng ngoài khung phủ `--ink` 50%. Có nút "Chụp lại" và "Dùng vùng này".
- **Vòng tiến độ** (`.ring`): vòng 56px, nét 6px, màu `--accent` trên `--line`; số phần trăm hoặc "k/n" ở giữa; luôn kèm câu mô tả cho trình đọc màn hình (`role="img"` và `aria-label`).
- **Thẻ hàng việc** (`.queue-card`): một mục cần cán bộ xử lý: loại việc (chip), tiêu đề, người soạn, thời gian chờ, nút mở. Hàng việc của chính người dùng có vạch trái 3px `--accent`. Người soạn không được tự duyệt: nút duyệt biến mất, thay bằng dòng giải thích.
- **Khối quy tắc** (`.rule-block`): một quy tắc nghiệp vụ gồm điều kiện, kết quả, căn cứ (chip trích dẫn) và trạng thái (nháp, chờ duyệt, đang dùng). Nền `--surface-2`, bo `--r`, không bóng.
- **KPI** (`.kpi`): nhãn 13px `--ink-3`, số 34px/800 tabular, dòng đổi so với kỳ trước 13px kèm mũi tên và chữ (tăng, giảm). Thẻ KPI có thể là liên kết; khi đó focus ring bao cả thẻ.
- **Thẻ** (`.card`): `--surface`, viền `--line`, bo `--r`, đệm 16px; bóng `--shadow` chỉ cho lớp nổi (menu, hộp thoại, ngăn kéo).

## 6. Trạng thái

- **Đang tải**: khung giữ chỗ cùng kích thước nội dung thật (`.skeleton`, nền `--line`, nhấp nháy chậm; tắt khi `prefers-reduced-motion`). Không dùng vòng quay đơn độc cho trang. Vùng đang tải có `aria-busy="true"`.
- **Rỗng**: một câu nói rõ vì sao rỗng và việc tiếp theo ("Chưa có câu hỏi nào. Hỏi câu đầu tiên."), kèm một nút. Không minh hoạ.
- **Lỗi**: `role="alert"`, nền `--accent-soft`, chữ `--accent-ink`, nói điều gì hỏng, dữ liệu của người dùng còn không, và nút "Thử lại". Không hiện mã lỗi thô.
- **Dịch vụ tắt** (mô hình, OCR hoặc giọng nói tắt): chính tính năng đó nhường chỗ cho cách khác dùng được ngay (nhập tay, đọc nguồn); dòng giải thích dùng chip `--warn`. Cả trang không bao giờ trắng vì một dịch vụ phụ tắt.
- **Chưa đăng nhập hoặc thiếu vai** ở khu Sở: một khối giữa trang có tiêu đề ("Cần đăng nhập" hoặc "Chưa có quyền mở trang này"), một câu nói trang dành cho ai, một nút hoặc liên kết về trang chủ.

## 7. Truy cập

- Tương phản chữ tối thiểu **AA 4.5:1** (chữ lớn 3:1; viền và biểu tượng điều khiển 3:1). `--ink-400` chỉ cho viền, không cho chữ.
- Vùng bấm tối thiểu **44px** cả hai chiều; ở chế độ **Chữ lớn** là **64px** cao.
- **Focus ring**: `outline: 2px solid var(--ring); outline-offset: 2px` trên mọi phần tử bấm được; không bao giờ `outline: none` mà không thay thế. Thanh dính che đầu trang nên `scroll-padding-top` bằng chiều cao thanh cộng 8px.
- **Đọc to**: câu trả lời và các bước có nút đọc to; câu đang đọc được tô nền `--info-soft`. Đọc to không bao giờ tự bắt đầu, trừ khi chế độ Chữ lớn bật tuỳ chọn tự đọc.
- Trạng thái luôn có chữ hoặc biểu tượng đi kèm màu. Thông báo động dùng `role="status"` (lịch sự) hoặc `role="alert"` (lỗi).
- `prefers-reduced-motion: reduce` tắt chuyển động trang trí và nhấp nháy; thông tin không phụ thuộc chuyển động.
- Điều hướng bằng bàn phím đi hết mọi chức năng; thứ tự Tab theo thứ tự đọc. Hộp thoại giữ focus bên trong và trả focus về nút mở khi đóng.
- Nút "Chữ lớn" ở thanh trên công khai; lựa chọn nhớ trên thiết bị, `?chu-lon=1` bật, `?chu-lon=0` tắt (tên cũ `?cao-tuoi=` vẫn được nhận). Ở chế độ này thanh trên, thanh dưới, nút Chữ lớn và nút Cán bộ Sở cũng cao 64px; mỗi màn một việc, micro 132px ở giữa.

## 8. Bảng kiểm trước khi xong

Mỗi thay đổi giao diện chạy bảng này trước khi báo xong:

1. Chỉ dùng token của mục 3; không màu, bo góc, bóng viết thẳng; có cả giao diện sáng và tối.
2. Chỉ dùng cỡ chữ của thang mục 2; chữ tiếng Việt không bị cắt dấu ở dòng cao 1,2.
3. Xem ở 360px, 768px và 1280px: không cuộn ngang, không chữ bị cắt, nút chính thấy được không cần cuộn.
4. Mọi phần tử bấm được cao từ 44px (64px ở Chữ lớn) và có focus ring thấy rõ.
5. Cặp chữ nền đạt AA; trạng thái không chỉ khác nhau bằng màu.
6. Có đủ bốn trạng thái của mục 6: đang tải, rỗng, lỗi, dịch vụ tắt.
7. Đi hết trang bằng bàn phím; trình đọc màn hình đọc đúng nhãn và thứ tự.
8. Số pháp lý có chip trích dẫn; ảnh người dân tải lên không ghi xuống đâu.
9. Chuỗi giao diện bằng tiếng Việt, không em-dash, không biểu tượng cảm xúc; biểu tượng chỉ từ `@phosphor-icons/react`.
10. `prefers-reduced-motion` tắt chuyển động; không có thông tin chỉ nằm trong hoạt hình.
11. Đi lại hành trình ở mục C mà màn này thuộc về, trong vai persona tương ứng ở mục A: điểm đau của bước đó vẫn được đỡ, không thêm bước hay câu hỏi mới.
12. Thay đổi không trái nguyên tắc nào ở mục E; nếu trái, sửa Phần I hoặc Phần II trước khi sửa mã.
