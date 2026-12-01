<!--
============================================================================
VNeGov — Trợ Lý Thủ Tục Số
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
# Tiền kiểm hồ sơ: thiết kế chi tiết

Ngày 26/11/2026. Chi tiết hoá mục 9 của [thiết kế giao diện trực quan](2026-11-26-giao-dien-truc-quan-design.md) (gọi tắt «thiết kế trực quan»); chỗ nào khác thì tài liệu này thắng. Ý tưởng gốc của đồng đội: bản phác «Tiền kiểm hồ sơ: luồng người dân» (26/11). Các quyết định dưới đây chốt với chủ dự án trong buổi động não cùng ngày.

## 1. Vì sao làm

Hiện người dân hỏi, được trả lời kèm điều luật, rồi lập một phiếu chuẩn bị (danh sách giấy tờ). Ba khoảng trống:

- Phiếu không có tờ khai: người dân vẫn phải tự điền tờ khai ở quầy hay trên Cổng Dịch vụ công.
- Hệ thống không biết nói «tôi không biết»: hoàn cảnh không khớp lựa chọn nào (ví dụ ly hôn ở nước ngoài) vẫn bị xếp vào lựa chọn gần nhất và ra kết quả tự tin mà sai.
- Phía người dân và phía Sở không nối nhau: câu trả lời của cán bộ không làm hồ sơ của người hỏi thay đổi, cũng không dạy lại bộ quy tắc.

Tiền kiểm biến phiếu thành **hồ sơ tiền kiểm**: tờ khai AI điền sẵn, kiểm bằng quy tắc đã duyệt, ba kết quả rõ ràng, và một vòng khép kín qua Hàng việc, Kho tri thức và Xưởng để **lần sau máy tự kết luận**. Đây là câu chuyện của buổi chung kết.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**
- Người dân (kể cả người lớn tuổi) đi bốn bước, mỗi lần một việc, và mang về một tờ khai đã điền cùng danh sách giấy cần mang.
- Ba kết quả: «Đủ điều kiện theo căn cứ hiện có», «Còn thiếu», «Chưa đủ căn cứ»; mỗi dòng kèm điều luật.
- Ca chưa đủ căn cứ đi sang Sở đã che danh tính; câu trả lời đã duyệt làm hồ sơ tự kiểm lại và thành đề xuất quy tắc, kể cả lựa chọn hoàn cảnh mới.
- Bốn chức năng AI mới, thấy rõ bằng bút dạ: đoán hoàn cảnh từ hội thoại, điền tờ khai, che tên người, đề xuất quy tắc từ câu trả lời.

**Không làm**
- Nhận hồ sơ, tài khoản người dân, cán bộ duyệt hồ sơ của dân (ADR 0025 giữ nguyên).
- Lưu ảnh giấy tờ dưới mọi hình thức.
- Tiền kiểm cho thủ tục chưa có gói đã duyệt (tờ khai và quy tắc): những thủ tục đó giữ lối cũ (danh sách giấy tờ).

**Phản mục tiêu**
- Mô hình tự kết luận đạt hay không. Kết luận đến từ quy tắc đã duyệt và phép kiểm giấy; mô hình chỉ đoán để người xác nhận, đọc giấy và diễn giải.
- Lưu bất cứ thứ gì khi người dân chưa bấm «Lưu hồ sơ, lấy mã»; lưu một ô AI điền mà người dân chưa xác nhận.
- Cán bộ thấy họ tên, số giấy tờ, số điện thoại của người dân.
- Tệp PDF trông như giấy do cơ quan cấp.

## 3. Ràng buộc

- Như mục 3 của thiết kế trực quan (DESIGN.md trước, token, chuyển động có lý do, không thêm thư viện, trợ năng). Cần các đợt V1 (tờ giấy, bộ ký hiệu), V3 (bản người dân của tờ khai) và V4 (tab Quy tắc) của thiết kế trực quan đã merge.
- Hạn: xem mục 14.
- Chạy offline với `qwen3:4b-instruct`; mọi lời gọi mô hình có đường lui khi mô hình không chạy (bước vẫn đi được, chỉ không có gợi ý).
- Mọi chữ gửi cho mô hình ngoài máy (Claude) đi qua `redact.js` như hiện nay.

## 4. Các cách đã cân nhắc

**A. Nâng phiếu chuẩn bị hiện có thành hồ sơ tiền kiểm** (đã chọn, quyết định của người viết thiết kế; chủ dự án duyệt cả tài liệu). Giữ mã `PCB-…`, bảng và route `/public/checklists`, thời hạn `CHECKLIST_TTL_DAYS`, gửi email, QR, `evaluateChecklist`, đọc giấy có khoanh vùng và thành phần «Bước tiếp theo»; thêm tờ khai, trạng thái kết quả, liên kết câu hỏi, kiểm lại. Được: ít code mới nhất, không có hai thứ song song cùng ý nghĩa, dữ liệu người dân đi theo đường đã có kiểm soát (TTL, dọn định kỳ `purgeChecklists`). Mất: phải đổi tên và mở rộng một phần đang chạy ổn.

**B. Một mô-đun mới `/ho-so` cạnh phiếu.** Được: không đụng phiếu. Mất: hai luồng người dân gần trùng nhau, hai kiểu mã, gấp đôi test; ngược với «một việc một tên». Loại.

**C. Chỉ thêm màn kết quả lên phiếu hiện có, không có tờ khai.** Được: nhanh. Mất: bỏ phần đắt giá nhất của ý tưởng (tờ khai điền sẵn) và không có gì để AI điền. Loại.

Quyết định con đã chốt với chủ dự án ngày 26/11:

| Chủ đề | Đã chọn | Đã loại |
|---|---|---|
| Hồ sơ sống tới bao giờ | Chỉ lưu khi người dân bấm «Lưu hồ sơ, lấy mã» (mã `PCB-`, 30 ngày, chỉ ô đã xác nhận); máy chủ tự kiểm lại và gửi email | Chỉ trong phiên (kiểm lại không bao giờ kịp); lưu mã hoá theo mã (không tự kiểm lại được) |
| Thế nào là «chưa đủ căn cứ» | AI đoán hoàn cảnh từ hội thoại và đề xuất «Trường hợp khác»; người dân xác nhận; luật cố định quyết | Chỉ luật cố định (AI đứng ngoài); AI tự phân loại (mô hình tự kết luận) |
| Che danh tính | `redact.js` + AI che tên người; người dân xem trước đúng phần cán bộ thấy và sửa được | |
| Mang gì đi nộp | PDF: tờ khai đã điền + danh sách giấy + mã, QR; dòng «Bản điền sẵn từ VNeGov, kiểm lại trước khi ký» | |
| Đề xuất từ câu trả lời | Được thêm lựa chọn hoàn cảnh mới, không chỉ thêm giấy | Chỉ thêm giấy vào lựa chọn có sẵn |
| Hình của luồng | Từng bước, tờ giấy luôn ở bên cạnh và điền dần | Một trang; từng bước không có tờ giấy |

Nguyên tắc số 2 trong bản phác của đồng đội («trí nhớ chỉ sống trong phiên») được sửa thành: **không lưu gì nếu người dân không bấm Lưu; ô AI điền chỉ được lưu sau khi người dân xác nhận.**

## 5. Luồng người dân

### 5.1 Lối vào

- Nút chính **«Chuẩn bị hồ sơ»** ở cuối câu trả lời của Hỏi đáp và trên trang Thủ tục. Tên «Lập phiếu chuẩn bị» bị bỏ ở mọi chỗ (DESIGN.md, mã, e2e, tài liệu).
- Từ Hỏi đáp: hồ sơ mở với hội thoại của phiên (bộ nhớ hội thoại `vnegov.hoi` và giấy đã đọc `vnegov.giay` đã có) để AI đoán và điền. Từ trang Thủ tục: hồ sơ trống.
- Thủ tục chưa có gói đã duyệt (tờ khai và quy tắc): nút vẫn đọc «Chuẩn bị hồ sơ» nhưng mở danh sách giấy tờ như phiếu hiện nay, không có bước Tờ khai và không có kết quả ba trạng thái (một dòng giải thích).

### 5.2 Khung

```
┌ ① Hoàn cảnh  ② Giấy tờ  ③ Tờ khai  ④ Kết quả ──┐┌ Tờ khai (thu nhỏ, bản người dân) ┐
│                                                ││ Họ tên       [Trần Văn H.]  ✓    │
│   (một việc mỗi màn)                           ││ Tình trạng   [▓▓▓ đang điền] ✦   │
│                                                ││ …                                │
│ [Quay lại]                         [Tiếp tục]  ││                                  │
└────────────────────────────────────────────────┘└──────────────────────────────────┘
```

- Bốn bước trên thanh tiến độ hiện có của phiếu («Bước tiếp theo»), mỗi bước một nút chính. Người dân quay lại bước trước được; đi tiếp không bắt buộc xong hết (bước Kết quả tự nói còn gì).
- Cột phải là tờ khai bản người dân (thành phần `Sheet` của thiết kế trực quan, chế độ bản người dân, cỡ nhỏ). Mỗi câu trả lời ở cột trái làm một ô trên tờ được kẻ bút dạ (AI đoán) rồi thành tick mực (người xác nhận).
- Dưới 1100px vùng nội dung hoặc khi «Chữ lớn»: tờ khai thu thành nút «Xem tờ khai» mở một ngăn; mỗi bước vẫn một màn.

### 5.3 Bước ① Hoàn cảnh

- Từng câu hỏi hoàn cảnh của bộ quy tắc đã duyệt (`facts`), mỗi màn một câu, theo thứ tự `nextQuestion` hiện có (câu nào không ảnh hưởng thì không hỏi).
- **AI đoán** (chức năng mới 1, mục 7.1): nếu có hội thoại, lựa chọn AI đoán được đánh dấu sẵn bằng bút dạ kèm câu trích nguyên văn từ lời người dân: «✦ Đã ly hôn, từ câu "tôi ly hôn ở Hàn Quốc năm 2019"». Hai nút: «Đúng vậy» (thành tick mực) và «Chọn lại».
- Mỗi câu hỏi có thêm lựa chọn **«Trường hợp khác»** với ô mô tả một câu. AI đề xuất lựa chọn này khi lời kể có chi tiết các lựa chọn không nói tới, và soạn sẵn câu mô tả; người dân sửa được.
- Không có hội thoại hoặc mô hình không chạy: câu hỏi hiện như thường, không có gì đánh dấu sẵn.

### 5.4 Bước ② Giấy tờ

- Danh sách giấy tờ do quy tắc tính từ hoàn cảnh (như phiếu hiện nay), mỗi giấy là một thẻ dạng tờ giấy nhỏ.
- Chụp hoặc chọn ảnh từng giấy: dùng phần đọc giấy có khoanh vùng đã có (`/public/papers/read`, `PaperViewer`, `PaperCard`). Giấy đã đọc trong phiên Hỏi đáp (`vnegov.giay`) được gắn sẵn vào đúng thẻ.
- Kết quả kiểm giấy (`paperChecks.js`) hiện trên thẻ: tick (đúng loại, còn hạn, trường đọc được), cảnh báo (hết hạn, sai loại, thiếu trường) kèm chip điều luật. Giấy máy **không biết loại** thì thẻ ghi «Máy chưa biết loại giấy này» và tính vào «chưa đủ căn cứ».
- Ảnh không bao giờ lưu (như hiện nay); chỉ giá trị đọc được người dân xác nhận mới được lưu khi bấm Lưu.

### 5.5 Bước ③ Tờ khai

- Tờ khai bản người dân chiếm cả cột trái, cỡ lớn; cột phải thu lại thành danh sách «Còn N ô».
- **AI điền** (chức năng mới 2, mục 7.2): ô điền được từ hội thoại hoặc từ giấy đã đọc mang bút dạ kèm nguồn nhỏ dưới ô («từ Căn cước», «từ câu hỏi của bạn»). Bấm ô: «Đúng» (tick mực) hoặc sửa (thành tick mực, «đã sửa»). Ô chưa có gì thì người dân gõ.
- Ô đã có giá trị từ giấy đã đọc thì lấy thẳng giá trị đọc được (không qua mô hình); mô hình chỉ điền những ô có trong lời kể.

### 5.6 Bước ④ Kết quả

Một **con dấu kiểm** đóng lên tờ khai (chuyển động «Đóng dấu» của thiết kế trực quan, nhưng con dấu kiểm có viền và chữ khác màu và chữ «KIỂM TRƯỚC», không bao giờ dùng `--accent` và chữ «ĐÃ DUYỆT» của Lãnh đạo):

| Kết quả | Khi nào | Màu | Nội dung dưới dấu |
|---|---|---|---|
| Đủ điều kiện theo căn cứ hiện có | không còn việc bắt buộc, không có «Trường hợp khác», không có giấy lạ | `--ok` | dòng «Đây không phải quyết định của cơ quan nào»; danh sách giấy mang theo; nơi nộp |
| Còn thiếu | còn giấy bắt buộc chưa có, giấy hết hạn hay sai loại, ô bắt buộc trống | `--warn` | mỗi việc một dòng kèm chip điều luật và nút về đúng bước |
| Chưa đủ căn cứ | có ít nhất một «Trường hợp khác» hoặc một giấy máy chưa biết loại | `--info` | xem trước phần cán bộ sẽ thấy (mục 5.7) và nút «Hỏi cán bộ Sở» |

Thứ tự ưu tiên khi nhiều điều cùng đúng: Chưa đủ căn cứ, rồi Còn thiếu, rồi Đủ. «Còn thiếu» vẫn liệt kê kèm khi kết quả là «Chưa đủ căn cứ».

Ba nút dưới dấu (nút chính tuỳ kết quả: «Hỏi cán bộ Sở» khi chưa đủ căn cứ, «Lưu hồ sơ, lấy mã» khi khác):
- **Lưu hồ sơ, lấy mã:** lưu như `POST /public/checklists` (mở rộng, mục 8), trả mã `PCB-…` và QR.
- **Tải PDF** (mục 5.8).
- **Gửi email:** như phiếu hiện nay, kèm PDF.

### 5.7 Hỏi cán bộ Sở (che danh tính)

- Bấm «Hỏi cán bộ Sở» mở **«Cán bộ Sở sẽ thấy»**: thủ tục, các câu trả lời hoàn cảnh, câu mô tả «Trường hợp khác», tên loại giấy lạ; họ tên, số giấy tờ, số điện thoại, email và tên người khác trong câu kể đã được thay bằng «[đã ẩn]» có gạch nền. Người dân sửa được câu trước khi gửi; giá trị tờ khai và giá trị giấy **không** được gửi.
- Che: `redact.js` (số, email, điện thoại) rồi chức năng mới 3 (mục 7.3) che tên người; chạy trên máy chủ, kết quả hiện lại cho người dân xem trước.
- Gửi: tạo câu hỏi như `POST /public/questions` hiện nay, có thêm liên kết tới hồ sơ (hồ sơ được lưu tự động lúc này nếu chưa lưu, vì cần mã để kiểm lại; màn xem trước nói rõ điều đó). Người dân nhận mã `HD-…`; câu hỏi vào Hàng việc với chip «Từ tiền kiểm».

### 5.8 PDF mang đi nộp

- Trang 1: tờ khai đã điền theo bố cục bản người dân (dựng bằng `pdf-lib` và font đã có), chỉ những ô đã xác nhận; đầu trang dòng «Bản điền sẵn từ VNeGov, kiểm lại trước khi ký. Không phải giấy do cơ quan cấp.»
- Trang 2: danh sách giấy mang theo (bắt buộc, tuỳ trường hợp), nơi nộp, kết quả kiểm, mã `PCB-…` và QR.
- Không có con dấu, không có quốc huy, không giả dạng mẫu có chữ ký cơ quan.

### 5.9 Theo dõi

- Trang `/theo-doi` có **một ô mã** nhận cả `PCB-…` và `HD-…`.
- Hồ sơ có câu hỏi kèm: một dòng thời gian «Đã gửi Sở → Đang soạn → Đã duyệt → Máy đã kiểm lại: <kết quả>», kết quả mới nhất ở trên với con dấu kiểm.
- Câu hỏi không từ tiền kiểm hiện như hiện nay.

## 6. Phía Sở

- **Hàng việc:** câu hỏi từ tiền kiểm mang chip «Từ tiền kiểm» và một khối «Hoàn cảnh» (các câu trả lời đã chọn, «Trường hợp khác» tô nổi) thay cho lời kể tự do. Không có trường nào chứa giá trị tờ khai hay giấy tờ.
- **Khi câu trả lời được duyệt:** hồ sơ kèm câu hỏi được ghi mốc «Sở đã trả lời» với câu trả lời (người dân đọc ở Theo dõi), và email báo có câu trả lời nếu hồ sơ có địa chỉ. Kết quả kiểm chưa đổi ở mốc này, vì quy tắc chỉ đổi khi gói Xưởng được duyệt (ý cuối của mục này).
- **Đề xuất quy tắc** (chức năng mới 4, mục 7.4): khi câu trả lời được duyệt, máy chủ gọi công cụ đề xuất cho thủ tục đó; đề xuất hiện trong tab Quy tắc của Xưởng với chip «Từ câu trả lời HD-…» và có thể gồm **một lựa chọn hoàn cảnh mới** cho một câu hỏi có sẵn và một quy tắc dùng lựa chọn đó. Chuyên viên rà, Lãnh đạo duyệt gói như mọi quy tắc.
- **Kiểm lại khi gói được duyệt:** khi một gói thủ tục có quy tắc mới được duyệt và có hiệu lực, máy chủ kiểm lại mọi hồ sơ còn hạn của thủ tục đó đang ở «Chưa đủ căn cứ», ghi kết quả và gửi email. Câu chữ email nói kết quả kiểm trước, không nói «hồ sơ được duyệt».

## 7. Bốn chức năng AI mới

Mỗi chức năng là một lời gọi mô hình có công cụ (tool) và lời nhắc riêng, như `ruleSuggest.js`; có đường lui khi mô hình không chạy hoặc trả sai dạng; có test với mô hình giả; có bộ chấm tự động (mục 11).

### 7.1 Đoán hoàn cảnh

Vào: bộ câu hỏi hoàn cảnh của thủ tục (id, câu, lựa chọn) và các câu người dân đã nói trong phiên. Ra: với mỗi câu hỏi, hoặc một lựa chọn, hoặc «khac» kèm câu mô tả, hoặc không đoán; mỗi đoán kèm **câu trích nguyên văn** từ lời người dân. Máy chủ bỏ mọi đoán có câu trích không nằm nguyên văn trong lời người dân (so sau chuẩn hoá NFC và khoảng trắng) và mọi lựa chọn không có trong bộ câu hỏi.

### 7.2 Điền tờ khai

Vào: các ô của tờ khai đã duyệt (id, nhãn, kiểu) và lời người dân trong phiên. Ra: giá trị cho từng ô điền được, kèm câu trích. Ô ngày phải đúng định dạng; ô lựa chọn phải là một lựa chọn có sẵn; câu trích phải có nguyên văn như 7.1. Ô lấy từ giấy đã đọc không đi qua mô hình (mục 5.5).

### 7.3 Che tên người

Vào: chữ đã qua `redact.js`. Ra: các đoạn là tên người (vị trí bắt đầu, độ dài). Máy chủ thay bằng «[đã ẩn]». Khi mô hình không chạy: chỉ còn `redact.js`, và màn xem trước nói «Hãy tự xoá tên người trong câu trước khi gửi».

### 7.4 Đề xuất quy tắc từ câu trả lời

Vào: câu hỏi (phần đã che), câu trả lời đã duyệt, các Điều luật nó trích (nguyên văn từ kho), bộ quy tắc hiện có của thủ tục. Ra: tuỳ chọn một lựa chọn mới cho một câu hỏi có sẵn (giá trị, nhãn) và một hay nhiều quy tắc theo định dạng hiện có (`when`, `then`, `basis` với `quote` nguyên văn). Máy chủ kiểm bằng `validateRuleSet` và `quoteIn` như tab Quy tắc đang làm; đề xuất không qua được thì không lưu và Hàng việc ghi một dòng «Chưa đề xuất được quy tắc từ câu trả lời này».

Định dạng gợi ý quy tắc hiện có (`ruleSuggest.js`, bảng gợi ý) được mở rộng để mang một lựa chọn mới; màn rà trong tab Quy tắc hiện lựa chọn mới như một thẻ bút dạ riêng, Giữ trước rồi mới Giữ được quy tắc dùng nó.

## 8. Dữ liệu và máy chủ

- **Phiếu thành hồ sơ:** bảng phiếu hiện có thêm: giá trị tờ khai đã xác nhận (theo id ô), mô tả «Trường hợp khác» theo câu hỏi, kết quả kiểm gần nhất và lúc kiểm, liên kết mã câu hỏi, địa chỉ email (tuỳ chọn, chỉ khi người dân nhập). Mọi trường chịu cùng TTL và `purgeChecklists`. Trường mới là của hồ sơ, không có trong JSON-LD công khai.
- **Route:** mở rộng `POST /public/checklists` và `PATCH`/`GET` tương ứng; route mới cho đoán hoàn cảnh, điền tờ khai, xem trước phần gửi Sở, tải PDF; `POST /public/questions` nhận thêm mã hồ sơ. Giới hạn tốc độ như các route công khai hiện có.
- **Kiểm lại** chạy trên máy chủ ở hai lúc (duyệt câu trả lời, gói có hiệu lực); dùng `evaluateChecklist` như mọi nơi để kiểm thử, phiếu và kiểm lại không bao giờ khác nhau.
- **ADR mới:** «Tiền kiểm hồ sơ» (sửa một phần ADR 0025: phiếu thành hồ sơ tiền kiểm có tờ khai; câu trả lời của Sở sinh đề xuất quy tắc; kiểm lại phía máy chủ trên hồ sơ người dân đã chủ động lưu).

## 9. Dữ liệu cho ca demo

Thủ tục 1.004873 (Cấp Giấy xác nhận tình trạng hôn nhân). Cần có trước khi demo, mỗi thứ có nguồn và đối chiếu nguyên văn như quy ước của `app/data/`:

- Tờ khai đã duyệt của 1.004873 (dựng trong Xưởng từ `to-khai-1.004873-xac-nhan-tthn.docx` của TT 04/2024/TT-BTP, xem `docs/demo/kich-ban-xuong.md`), bộ quy tắc hiện có `app/data/rules/1.004873.json`.
- Điều luật về ghi chú ly hôn đã giải quyết ở nước ngoài (Luật Hộ tịch 2014, Điều 37–38 hay điều tương ứng; NĐ 123/2015 phần ghi chú ly hôn) vào `app/data/laws/`, chép nguyên văn từ văn bản gốc, có nguồn.
- Giấy mẫu hư cấu có chữ «MẪU» như `app/data/sample-papers/` (căn cước, quyết định ly hôn), không có loại «trích lục ghi chú ly hôn» trong danh mục giấy để giấy đó là «giấy máy chưa biết loại» ở lượt 1 nếu người dân chụp bản án nước ngoài.

Kịch bản: lượt 1 «Chưa đủ căn cứ» → Hàng việc, chuyên viên trả lời có trích Điều, Lãnh đạo duyệt → đề xuất lựa chọn «Đã ly hôn ở nước ngoài» và giấy «Trích lục ghi chú ly hôn» trong Xưởng, Lãnh đạo đóng dấu gói → lượt 2 mở lại mã: «Còn thiếu: Trích lục ghi chú ly hôn» → lượt 3 người khác hỏi cùng ca: máy tự kết luận, không cần cán bộ. Kịch bản demo chung kết (`docs/demo/`) viết theo vòng này.

## 10. Trợ năng

- Từng bước dùng được hoàn toàn bằng bàn phím; mỗi bước có tiêu đề `h2` nhận focus khi chuyển bước.
- Tờ khai thu nhỏ có bản chữ (danh sách ô và trạng thái) cho trình đọc màn hình; mỗi lần một ô đổi trạng thái thì vùng `role="status"` của trang đọc một câu ngắn.
- Con dấu kiểm có chữ đầy đủ («Kết quả kiểm trước: Còn thiếu 1 việc»), màu chỉ củng cố.
- «Chữ lớn» và chế độ người cao tuổi đi qua đủ bốn bước; nghe đọc to (đã có) đọc câu hỏi hoàn cảnh và kết quả.

## 11. Đánh giá

Bộ chấm tự động cho 7.1, 7.2 và 7.3, cùng kiểu `scripts/eval-assistant.sh` và `docs/danh-gia-tro-ly.md`: một bộ lời kể mẫu hư cấu (ít nhất 20 cho mỗi chức năng, có ca «Trường hợp khác», ca không đủ thông tin, ca cố ý gây nhiễu), đáp án viết tay, và số liệu đúng/sai/bỏ trống báo trong README. Đề xuất quy tắc (7.4) chấm bằng tỉ lệ đề xuất qua được `validateRuleSet` và `quoteIn` trên bộ câu trả lời mẫu.

## 12. Thứ tự làm

| Đợt | Nội dung | Phụ thuộc |
|---|---|---|
| T0 | ADR; DESIGN.md (luồng bốn bước, con dấu kiểm, «Chuẩn bị hồ sơ»); dữ liệu demo mục 9 | V1 của thiết kế trực quan |
| T1 | Hồ sơ: khung bốn bước, bước ①②③ không có AI, lưu, kết quả ba trạng thái, «Trường hợp khác» | V3 (bản người dân) |
| T2 | AI: đoán hoàn cảnh (7.1), điền tờ khai (7.2), bộ chấm | T1 |
| T3 | Hỏi cán bộ Sở: xem trước, che (7.3), liên kết câu hỏi, chip trong Hàng việc | T1, V5 |
| T4 | Kiểm lại hai lúc, email, Theo dõi một ô mã | T3 |
| T5 | Đề xuất quy tắc có lựa chọn mới (7.4) trong tab Quy tắc; PDF | T3, V4 |
| T6 | Kịch bản demo chung kết, README, hướng dẫn, CHANGELOG | T5 |

## 13. Để lại cho người làm

- Lời nhắc và định nghĩa công cụ của bốn chức năng AI, trong giới hạn mục 7.
- Tên cột, tên route, cách chuyển dữ liệu phiếu cũ (phiếu cũ không có tờ khai vẫn mở được).
- Màu và chữ cụ thể của con dấu kiểm (khác hẳn con dấu duyệt).
- Bố cục PDF trong giới hạn mục 5.8.
- Câu chữ email.

## 14. Câu hỏi còn mở

- **Hạn:** như mục 15 của thiết kế trực quan. Nếu repo không được đổi sau 17:00 06/12 thì Tiền kiểm chỉ kịp nếu phần Sở xong sớm; nhóm quyết khi hỏi được Ban tổ chức.
- **Điều luật ghi chú ly hôn:** phải tìm và đối chiếu nguyên văn từ văn bản gốc trước T0; nếu Luật Hộ tịch 2026 (hiệu lực 01/3/2027) đổi số Điều thì ghi cả hai theo quy ước «luật theo thời gian» của `app/data/`.
