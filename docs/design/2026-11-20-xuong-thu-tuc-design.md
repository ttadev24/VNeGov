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
# Thiết kế: Xưởng thủ tục làm lại (7 bước, Chạy thử, Phiếu thẩm định)

Ngày: 2026-11-20. Trạng thái: chờ duyệt.

Mockup: `docs/design/mockup/xuong-bieu-do.html` (phong cách biểu đồ đã chốt) và `docs/design/mockup/xuong-chay-thu.html` (màn Chạy thử). Ảnh tham khảo phong cách do người dùng đưa: infographic quy trình dạng ô lớn pastel, mũi tên dày chuyển màu, vòng quay lại bằng mũi tên cong (ảnh không đưa vào repo).

## 1. Ý định

Xưởng (`/thiet-ke`) hiện hiện quá nhiều thứ cùng lúc: một thủ tục mở ra là 3 tab, tab đầu có 2 cột «Nguyên liệu / Thủ tục» với khoảng 8 đến 10 khối; tab Quy tắc và Quy trình khoá tới lần lưu đầu; mỗi tab có Lưu nháp và Trình duyệt riêng. Cán bộ Sở mới vào không biết bắt đầu từ đâu.

Việc chính của người mới là **tạo một thủ tục từ mã TTHC có sẵn và tài liệu của nó**, rồi rà và trình. Sửa thủ tục đang dùng là việc phụ.

Ngoài chuyện dễ dùng, nhóm thấy chức năng Xưởng còn "bình thường" với một bài thi: biểu đồ quy trình chỉ là tranh vẽ, không chạy. Bản này đưa Xưởng từ "trình soạn tài liệu có AI" thành **phòng thử quy trình**: vẽ xong thì chạy thử được trên Flowable thật, có bước AI làm việc thật và cổng người chốt thật. Khoảnh khắc demo: cán bộ không biết lập trình, từ một tệp Word quy trình, trong vài phút có một thủ tục chạy thử được, có AI và có người chốt; lãnh đạo duyệt với một AI phản biện bên cạnh.

Nguyên tắc xuyên suốt: **AI đề xuất, người quyết định**. Không bước AI nào tự kết thúc hồ sơ; không AI nào khuyên "duyệt".

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu:**
- Thay 3 tab + 2 cột bằng **7 bước có thanh tiến độ**: ① Bắt đầu, ② Thông tin, ③ Giấy tờ và tờ khai, ④ Quy tắc, ⑤ Quy trình, ⑥ Chạy thử, ⑦ Rà và trình.
- ① **«Phác thủ tục»**: một lần nạp mã + tài liệu, AI điền sẵn mọi phần làm được.
- Một nút **Trình duyệt** ở ⑦ gửi cả gói (thủ tục, quy tắc, quy trình); Lãnh đạo Sở duyệt hoặc trả về **cả gói**.
- Biểu đồ quy trình đổi sang **phong cách infographic** (mục 6), có **bước AI** và **cổng người chốt** là loại bước riêng.
- ⑥ **Chạy thử** trên Flowable thật với hồ sơ thử (mục 8).
- **Phiếu thẩm định** bên cạnh nút Duyệt của Lãnh đạo Sở: 3 lớp + AI phản biện + so câu trả lời cho người dân (mục 9).

**Không làm:**
- Không nhận hồ sơ thật. VNeGov vẫn đứng trước Cổng Dịch vụ công ([ADR 0025](../adr/0025-luong-moi.md)); Chạy thử chỉ chạy hồ sơ thử.
- Không kéo thả ô, không đi dây tay, không sửa BPMN trực tiếp; vị trí do máy xếp.
- Không hiện quy trình cho người dân ở bản này (ghép vào việc "phiếu chuẩn bị" làm sau).
- Không làm đồ thị tri thức mới cho Hỏi đáp (việc riêng, làm sau Xưởng).
- Không duyệt từng phần của một gói.

**Phản mục tiêu (làm xong mà vẫn coi là hỏng):**
- Một bước AI chạy mà không có cổng người chốt ngay sau.
- Phiếu thẩm định có điểm tổng, đèn xanh hay câu "nên duyệt".
- Chạy thử lưu ảnh hoặc tệp giấy tờ ở bất kỳ đâu.
- Người mới mở thủ tục vẫn thấy mọi ô của mọi phần cùng lúc.
- Biểu đồ chỉ đọc được nhờ màu (người mù màu không phân biệt được bước AI, cổng chốt, vai).
- Gọi một luật if/else là "AI" trên giao diện.
- Một phần của gói được duyệt còn phần kia bị trả, dẫn tới quy tắc đã duyệt nhắc tới giấy tờ không có trong thủ tục đã duyệt.

## 3. Ràng buộc

- PoF: không thư viện mới (biểu tượng dùng `@phosphor-icons/react` đã có; chuyển động bằng CSS, không thêm Motion/GSAP); mọi tệp có header Apache-2.0; tài liệu tiếng Việt; README, CHANGELOG `[Unreleased]`, `docs/architecture.md` cập nhật cùng commit.
- Giao diện theo `DESIGN.md`. **Sửa `DESIGN.md` trước** (thứ tự cột Thủ tục ở mục 390, khung tab, biểu đồ ở mục 401, phong cách mới của biểu đồ là ngoại lệ có ghi), rồi mới sửa code.
- `web/` và `server/` không import lẫn nhau (ESLint). Hàm thuần dùng ở cả hai phía thì theo cách thiết kế phác quy trình đã làm (`app/web/lib/` cho xếp chỗ, `app/server/luong.js` cho kiểm dữ liệu).
- Hai vai: `chuyen-vien-so` soạn; `lanh-dao-so` chỉ xem, thử hoàn cảnh và (mới) Chạy thử, duyệt ở màn duyệt. Người soạn không tự duyệt gói của mình (như hiện nay).
- Nhà cung cấp AI như hiện có: Claude mặc định, Ollama dự phòng ([ADR 0034](../adr/0034-claude-mac-dinh.md), [ADR 0035](../adr/0035-phac-quy-trinh.md)); không log nội dung, dùng `redact()`.
- Hạn: giám khảo xem repo 7 đến 9/12/2026. Mỗi PR phải tự đứng được và để `main` xanh.

## 4. Các cách đã cân nhắc

**Vấn đề "chức năng bình thường".** (A) Đảo ADR 0025, nhận hồ sơ thật lại; (B) phòng thử quy trình: BPMN thật, Flowable thật, chỉ hồ sơ thử; (C) B + hiện quy trình cho người dân. **Chọn B** (người dùng, 20/11): giữ định vị "đứng trước Cổng DVC", vẫn có khoảnh khắc "thả hồ sơ, xem chạy, người chốt". Phần cho người dân của C ghép vào việc phiếu chuẩn bị làm sau.

**Lối vào.** Giữ 3 tab và gọn lại từng tab, hay chuỗi bước có hướng dẫn. **Chọn chuỗi 7 bước**: người mới chỉ thấy một phần mỗi lúc. Chạy thử **không bắt buộc** (người dùng): ⑦ chỉ cảnh báo khi chưa chạy.

**Duyệt gói.** (A) Một gói, một quyết định, vẫn là 3 bản thảo nối bằng khoá nhóm; (B) gửi cùng lúc nhưng duyệt từng phần; (C) loại bản thảo mới `goi`. **Chọn A** (người dùng): không lệch giữa các phần, sổ cái và mã băm giữ nguyên. Gói chỉ gồm phần thật sự đổi.

**AI cho Lãnh đạo.** Chấm điểm theo tiêu chí, hay phản biện có bằng chứng. **Chọn phản biện, lấy cả ba lớp + so câu trả lời** (người dùng). Tiêu chí lấy từ Điều 31 Nghị định 385/2026/NĐ-CP về kiểm soát TTHC.

**AI trong quy trình.** (A) AI là người tham gia (làn AI + cổng chốt); (B) AI chỉ là người phác biểu đồ; (C) cả hai. **Chọn C, lấy A làm trọng tâm** (người dùng). Bước AI chỉ được chọn từ **danh mục 3 việc** đã chạy được (mục 7.2) (người dùng).

**Chạy thử.** Cán bộ đóng mọi vai trên một màn, đồng hồ tua nhanh, Flowable thật bên dưới; hay đẩy việc vào hàng đợi từng vai và đổi tài khoản. **Chọn một màn** (người dùng): demo liền mạch.

**Phong cách biểu đồ.** Ba hướng đầu (ô trắng nét đứt và con dấu; làn màu đậm; bản đồ tuyến) bị người dùng chê "AI slop". **Chọn phong cách infographic** theo ảnh người dùng đưa (người dùng, 20/11): ô lớn pastel, biểu tượng to, mũi tên dày chuyển màu, vòng quay lại cong, xếp bậc thang thay cho chia làn.

**Cách xây.** (A) Sửa tại chỗ `/thiet-ke`, chia 5 PR; (B) route mới song song rồi xoá cũ. **Chọn A** (người dùng): không trùng code, e2e cũ bám được, repo sạch khi chấm.

**Nối AI với Flowable.** (i) Flowable gọi BFF bằng service task HTTP; (ii) BFF điều phối, Flowable giữ trạng thái. **Chọn ii** (người dùng): giống cách `vong-tra-loi` đang chạy, không mở đường mạng mới, lỗi AI xử lý ở BFF.

## 5. Bảy bước

### 5.1 Khung

- Danh sách thủ tục giữ như hiện nay. «Thêm thủ tục mới» mở ①; «Mở» một thủ tục đã có mở thẳng ⑦ (tóm tắt 6 phần, bấm phần nào thì sang bước đó) (người dùng đồng ý).
- Thủ tục mới đi lần lượt ① tới ⑦, nhưng **bấm thẳng được mọi bước** trên thanh bước.
- Thanh bước: mỗi bước một trạng thái, có cả biểu tượng và chữ (không chỉ màu): *chưa làm*, *AI đã điền, cần bạn rà*, *xong*, *có điều cần xem* (lỗi máy kiểm hoặc cảnh báo).
- Dưới cùng là thanh hành động dính (`.action-bar` của DESIGN.md): ‹ bước trước, dòng trạng thái lưu, bước sau ›. Ở ⑦ nút chính là «Trình duyệt».
- **Tự lưu** thay cho «Lưu nháp» *(quyết định của người viết)*: lưu bản nháp sau mỗi lần ngừng gõ một lúc, khi mã thủ tục đã hợp lệ; dòng "Đã tự lưu hh:mm". Tự lưu chỉ ghi bản nháp (`draft`), không bao giờ đụng bản đang dùng. Bỏ được chuyện "lưu trước mới mở tab Quy tắc, Quy trình". Lỗi lưu hiện ở thanh hành động kèm «Thử lại», bản đang soạn vẫn trên màn hình.
- Dưới 1024px: thanh bước thành "Bước 3/7 · Giấy tờ và tờ khai" kèm danh sách chọn bước.
- Vai `lanh-dao-so`: mọi bước chỉ đọc (fieldset disabled như hiện nay), mở ở ⑦; vẫn Chạy thử được.

### 5.2 Nội dung từng bước

| Bước | Nội dung | Lấy từ code hiện có |
|---|---|---|
| ① Bắt đầu | Mã TTHC, kéo thả tài liệu (tối đa 5 tệp), nút «Phác thủ tục», bảng tiến độ (mục 5.3). Thủ tục đã có: không hiện bước này trên thanh bước. | `lookUp`, ô mã và «Tra mã» của `page.js`, ô kéo tệp của `WorkflowTab` |
| ② Thông tin | Tên, lĩnh vực, thời hạn (và thời hạn khi xác minh), lệ phí và mô tả, ghi chú thời hạn, nơi nộp, căn cứ pháp lý (tìm Điều luật) | khối «Thông tin chung», «Nơi nộp», «Căn cứ pháp lý» của `page.js` |
| ③ Giấy tờ và tờ khai | Giấy tờ phải nộp; thông tin người dân khai; đọc mẫu tờ khai từ tài liệu | `DocumentList`, `FieldList`, `DocReader` |
| ④ Quy tắc | Bộ quy tắc hoàn cảnh; bỏ thanh Lưu/Trình riêng của `RulesTab` | `RulesTab` |
| ⑤ Quy trình | Biểu đồ mới (mục 6), bảng bên, prompt thêm; «Các bước người dân gặp» (`x:steps`) chuyển về đây | `WorkflowTab`, `WorkflowPanel`, `StepList` |
| ⑥ Chạy thử | Mục 8 | mới |
| ⑦ Rà và trình | Mục 5.4 | mới, gom `WorkshopFooter` |

### 5.3 «Phác thủ tục» ở ①

Cán bộ nhập mã và (không bắt buộc) thả tài liệu: quyết định công bố TTHC, quy trình nội bộ, mẫu tờ khai. Bấm «Phác thủ tục». Các việc đã có chạy **song song**, mỗi việc một dòng tiến độ:

- Thông tin chung và giấy tờ: tra mã (`/designer/lookup/:code`, `fillFromLookup`).
- Tờ khai: bộ đọc tờ khai trên tệp được nhận là mẫu tờ khai; kết quả là các thẻ chờ ở ③ (giữ cơ chế xác nhận thẻ hiện có).
- Quy trình: phác quy trình (`/workflow/sketch`) trên các tệp còn lại, prompt mặc định sinh từ tên thủ tục.
- Quy tắc: AI đề xuất quy tắc cho từng Điều luật được trích (đường `RulesTab` "Nhờ AI đề xuất"), lần lượt, tối đa số Điều do builder chọn; đề xuất nằm chờ ở ④.

Phần nào xong thì bước đó trên thanh bước thành *AI đã điền, cần bạn rà*. Mỗi giá trị AI điền mang dấu nguồn như hiện có. Một việc lỗi hoặc thiếu tài liệu thì phần đó để trống kèm một câu lý do; các phần khác vẫn chạy. Không có tài liệu thì vẫn đi tiếp, điền tay.

Mã đã có trong danh sách: giữ hành vi hiện nay (mở thủ tục đó, báo một câu).

*(Quyết định của người viết: việc điều phối nằm ở trình duyệt, gọi các đường máy chủ đã có; máy chủ chỉ thêm đường nào thật sự thiếu. Builder thấy cần một đường gộp phía máy chủ thì được thêm, nhưng không gộp logic AI mới.)* Cách nhận tệp nào là mẫu tờ khai, tệp nào là quy trình: để builder quyết (ví dụ cán bộ gắn nhãn tệp khi thả).

### 5.4 ⑦ Rà và trình

- Sáu thẻ tóm tắt (①…⑥), mỗi thẻ: trạng thái, 1 đến 2 dòng nội dung chính, «Sửa» sang bước đó.
- **Chặn trình** (lỗi máy kiểm, chạy trước bằng chính các hàm `draftErrors` của từng loại): liệt kê, bấm vào thì sang đúng bước.
- **Cảnh báo, không chặn**: chưa Chạy thử; Điều luật chưa có hiệu lực (như D17 hiện nay); còn đề xuất AI chưa xử lý ở ④.
- Ngày hiệu lực (như câu hỏi trình hiện nay).
- Nút **Trình duyệt** mở câu xác nhận ngay trong thanh hành động (giữ cách `WorkshopFooter` làm).

## 6. Biểu đồ quy trình

Theo mockup `xuong-bieu-do.html`.

- **Ô**: khoảng 150 × 130, bo góc theo thang bo của DESIGN.md, nền chuyển sắc nhạt theo màu vai (bảng `--lane-*` và `--lane-*-soft`), viền đậm hơn cùng màu, bóng nhẹ cùng sắc. Giữa ô: biểu tượng Phosphor cỡ lớn, tên bước in hoa có số thứ tự, viên thời gian.
- **Bước AI**: viền nét đứt, huy hiệu ✦ (Phosphor `Sparkle`) ở góc; riêng việc "Đối chiếu thành phần" huy hiệu và nhãn là **«Máy kiểm»**, không dùng ✦.
- **Cổng người chốt**: huy hiệu con dấu đỏ (`SealCheck`, màu `--accent`) ở góc; nhãn nhánh («Đạt», «Chưa đạt: trả bổ sung») cạnh mũi tên.
- **Mũi tên**: thân dày có viền, chuyển màu từ ô nguồn sang ô đích; nhánh rẽ và vòng quay lại là mũi tên cong lớn.
- **Xếp chỗ bậc thang** (thay `layoutLuong` chia làn): đường chính đi trái sang phải, tối đa 4 ô một hàng rồi xuống hàng như ảnh mẫu; nhánh phụ và vòng quay lại vẽ cong, không cắt đường chính. Hàm thuần, có test, kết quả xác định (cùng dữ liệu thì cùng hình). Chi tiết thuật toán để builder.
- **Vai không còn là hàng**: vai đọc qua màu ô **và** một dòng chú giải màu dưới biểu đồ **và** tên vai trong nhãn có thể đọc được (aria-label, bảng bên). Không để màu là cách duy nhất.
- Phần đầu biểu đồ: tổng giờ làm việc đường chính, số giờ AI làm thay, câu "N cổng người chốt".
- Giữ những gì đã có: bàn phím (mũi tên chuyển bước), dấu trạng thái duyệt (`ai`, `unsourced`, `kept`, `edited`), viền bước lâu nhất, tải SVG/PNG, dùng lại ở hàng việc Lãnh đạo. Biểu tượng của mỗi bước do máy chọn theo loại bước và việc AI (bảng do builder lập), không lưu trong dữ liệu.
- Chuyển động chỉ có ở Chạy thử và tắt khi `prefers-reduced-motion`.

## 7. Dữ liệu `luong`: bước AI và cổng chốt

### 7.1 Loại bước mới

`kind` thêm hai giá trị (giữ `start`, `task`, `decision`, `end`):

- `ai`: bước máy làm. Bắt buộc có `does` ∈ `doc-giay` | `doi-chieu` | `soan`. Nằm ở làn dành riêng `tro-ly-ai` (tên hiển thị «Trợ lý AI»).
- `gate`: cổng người chốt. Nằm ở làn người. Có 1 đến 4 `next`; khi hơn 1 thì mỗi `next` có `label`.

Kiểm cấu trúc (`structureErrors` trong `app/server/luong.js`, chạy cả khi lưu lẫn khi duyệt) thêm:
- Mọi `next` của bước `ai` phải trỏ thẳng tới một `gate`.
- Không bước `ai` nào là bước cuối hay nối thẳng tới `end`.
- `ai` chỉ ở làn `tro-ly-ai`; bước khác không ở làn đó.
- `does` thuộc danh mục.

Bước `ai` thường không có câu gốc trong QT nội bộ: khi đó nó mang dấu «?» như mọi bước không nguồn và cán bộ phải giữ nó. Thời gian của bước `ai` là ước lượng hiển thị (ví dụ "khoảng 2 phút"), không cộng vào giờ làm việc luật định. *(Quyết định của người viết.)*

### 7.2 Danh mục việc AI

| `does` | Nhãn | Chạy bằng | Huy hiệu |
|---|---|---|---|
| `doc-giay` | Đọc giấy tờ | bộ đọc giấy có khoanh vùng / mô hình thị giác ([ADR 0023](../adr/0023-ocr-khoanh-vung.md), [ADR 0031](../adr/0031-doc-giay-bang-mo-hinh-thi-giac.md)) | ✦ AI |
| `doi-chieu` | Đối chiếu thành phần hồ sơ | bộ quy tắc của thủ tục (máy chạy luật) | «Máy kiểm» |
| `soan` | Soạn kết quả, thông báo | soạn trả lời có trích dẫn (RAG) | ✦ AI |

Phác quy trình (`/workflow/sketch`, `/revise`) được phép **đề xuất** bước `ai` và `gate` từ danh mục; prompt và kiểm đầu ra cập nhật theo. Cán bộ đổi một bước `task` thành bước AI bằng «Giao cho AI: …» trong bảng bên; máy tự thêm cổng chốt sau nếu chưa có (cán bộ thấy và sửa được). Eval `app/eval/workflow-sketch.mjs` thêm tiêu chí: không bước AI nào thiếu cổng.

## 8. ⑥ Chạy thử

Theo mockup `xuong-chay-thu.html`.

### 8.1 Màn hình

- Thanh điều khiển: chọn **bộ hồ sơ mẫu**, «Chạy» / «Tạm dừng», tốc độ ×1 / ×5, đồng hồ "N giờ làm việc" (1 giờ làm việc = 1 giây ở ×1).
- Biểu đồ chiếm hết bề ngang. Bước đã qua rõ, bước chưa tới mờ, bước hiện tại viền đỏ nhịp thở.
- Hồ sơ dừng ở bước AI hoặc cổng chốt thì **bảng bên trượt ra** (người dùng): ở bước AI hiện kết quả AI thật; ở cổng hiện kết quả bước trước, câu "Bạn đóng vai …", các nút nhánh («Đạt», «Chưa đạt: trả bổ sung»…). Chọn nhánh nào hồ sơ đi nhánh đó.
- Bước người thường (`task`) chạy qua theo đồng hồ, không hỏi.
- Hết lượt: bảng kết quả gồm tổng giờ, giờ AI làm thay, bước lâu nhất, bước vượt thời hạn (đỏ), số cổng đã qua. Kết quả lần chạy gần nhất lưu kèm thủ tục để ⑦ và Phiếu thẩm định đọc.
- Đồng hồ là **cách trình bày**: Flowable giữ trạng thái thật (đang ở task nào), không giả vờ có thời gian thật trôi.

### 8.2 Phía máy chủ

- `toBpmn(luong)`: hàm thuần sinh BPMN từ `luong` (start, end, `task` và `gate` thành user task, `ai` thành task chờ do BFF hoàn thành, nhánh thành exclusive gateway theo biến nhánh). Có test.
- Triển khai theo yêu cầu khi bắt đầu Chạy thử, khoá quy trình `thu-<mã>`; tên deployment mang mã băm của XML, trùng thì bỏ qua (như ADR 0010 từng làm).
- BFF điều phối: tới task AI thì BFF chạy việc tương ứng trên bộ hồ sơ mẫu rồi hoàn thành task, ghi kết quả (rút gọn, đã `redact`) làm biến quy trình; tới cổng thì chờ người bấm, hoàn thành user task với nhánh đã chọn.
- Giao diện đọc trạng thái lượt chạy qua một đường của BFF (hỏi định kỳ hoặc stream: builder chọn).
- Dọn: xoá instance khi hết lượt, khi cán bộ bỏ lượt, và quét các lượt quá cũ.
- Hồ sơ mẫu: vài bộ giấy tờ **tổng hợp, không phải dữ liệu thật** trong repo (ví dụ "đủ giấy", "thiếu Tờ khai", "giấy mờ"), khai trong `REUSE.toml` nếu là ảnh/tệp không mang header. Cán bộ có thể kéo thả tệp mẫu của mình: tệp chỉ ở bộ nhớ trong lượt chạy, **không lưu** ở SeaweedFS, cơ sở dữ liệu hay log (ADR 0025).
- **Nhà cung cấp AI theo nguồn tệp** (người dùng, 20/11): bộ hồ sơ mẫu tổng hợp dùng nhà cung cấp mặc định; tệp cán bộ tự thả **chỉ chạy bằng mô hình cục bộ** (Ollama / OCR trên máy chủ), kể cả khi Claude đang bật, kèm một dòng dưới ô thả: «Tệp bạn thả vào chỉ được đọc trên máy chủ của đơn vị, không gửi ra ngoài.»
- **Chạy trên bản nháp, không trên bản đang dùng** *(quyết định của người viết)*: lượt chạy dùng thủ tục, quy tắc và quy trình đang soạn trong Xưởng (máy chủ đọc bản nháp đã tự lưu), vì mục đích là thử trước khi trình; thủ tục mới chưa có gì đang dùng vẫn chạy được.
- **Đầu vào từng việc AI** *(quyết định của người viết)*: mỗi bộ hồ sơ mẫu gồm các tệp giấy tờ **và** một bộ câu trả lời hoàn cảnh (facts) cho bộ quy tắc. `doc-giay` đọc các tệp; `doi-chieu` chạy bộ quy tắc của bản nháp trên facts và giấy đã đọc, ra danh sách đủ/thiếu; `soan` soạn văn bản kết quả hoặc phiếu yêu cầu bổ sung theo kết quả các bước trước, trích dẫn từ các Điều luật mà bản nháp nêu (không từ kho tri thức đang dùng). Tệp cán bộ tự thả không có facts thì cán bộ chọn facts trong một bảng nhỏ trước khi chạy.
- **`decision` trong Chạy thử** *(quyết định của người viết)*: `decision` giữ nguyên nghĩa "điểm rẽ nhánh"; khi chạy thử nó cũng dừng và hỏi người dùng chọn nhánh như `gate`, nhưng không mang huy hiệu con dấu. Sau bước `ai` chỉ được là `gate` (không phải `decision`). Phác quy trình được dặn dùng `gate` khi một người ra quyết định. Quy trình đã duyệt trước đây vẫn hợp lệ, không cần chuyển đổi.
- **Kết quả lượt chạy** *(quyết định của người viết)*: bảng mới, mỗi dòng gồm mã thủ tục, mã băm của quy trình đã chạy, người chạy, thời điểm và bảng kết quả (không có nội dung tệp). Phiếu thẩm định và ⑦ chỉ dùng lượt chạy mới nhất **khớp mã băm quy trình trong gói** và ghi rõ ai chạy; không khớp thì hiện «chưa chạy thử bản này».
- Hai vai đều Chạy thử được.

## 9. Gói duyệt và Phiếu thẩm định

### 9.1 Gói

- Bấm Trình ở ⑦: máy chủ tạo hoặc cập nhật bản thảo cho **phần đã đổi** so với bản đang dùng (so mã băm nội dung), gắn chung một khoá gói (cột mới trên bảng bản thảo, migration SQL kèm test), rồi trình.
- Màn duyệt (`/so/duyet`) gom các bản thảo cùng khoá gói thành **một thẻ** theo mã thủ tục.
- **Duyệt cả gói**: chạy máy kiểm của mọi phần trước; một phần không qua thì không phần nào được duyệt. Rồi phát hành theo thứ tự thủ tục → quy tắc → quy trình; mỗi phần vẫn có dòng sổ cái và mã băm riêng như hiện nay. Lỗi giữa chừng phải thử lại được mà không phát hành hai lần.
- **Cả gói có hiệu lực cùng một ngày** (người dùng, 20/11). Hiện chỉ thủ tục có phiên bản theo ngày (`service_versions`, đẩy lên bởi `promoteDueVersions`); `approve_draft` ghi đè `service_rules` và `service_workflows` ngay lúc duyệt. Bản này thêm phiên bản theo ngày cho quy tắc và quy trình theo đúng cách thủ tục đang làm: duyệt gói ghi các phần vào dạng chờ với ngày hiệu lực của gói; tới ngày thì cả ba phần lên bản đang dùng cùng lúc (việc đẩy phiên bản tới hạn hằng giờ làm cả ba). Các chỗ đọc quy tắc và quy trình giữ nguyên, vẫn đọc bảng đang dùng (`service_rules`, `service_workflows`); hiện quy tắc không đọc theo ngày đang xem và bản này không đổi điều đó. Migration SQL kèm test, và test cho trường hợp gói hẹn ngày: trước ngày đó người dân vẫn gặp quy tắc và thủ tục cũ khớp nhau.
- **Trả cả gói** với một lý do (lý do có thể ghi rõ phần nào).
- Người soạn không tự duyệt gói của mình.
- Bản thảo `tri-thuc` không thuộc gói, giữ nguyên luồng hiện nay.

### 9.2 Phiếu thẩm định (cạnh nút Duyệt, chỉ cho thẻ gói thủ tục)

1. **Thay đổi gì** so với bản đang dùng, bằng lời: "lệ phí +20.000 đồng", "thêm 1 giấy tờ", "thời hạn 5 → 3 ngày", "quy trình thêm 1 bước AI". Hàm thuần, không AI, có test. Thủ tục mới thì ghi "thủ tục mới".
2. **Kiểm chéo trong gói** (máy, không AI): quy tắc nhắc giấy tờ không có trong thủ tục; tổng giờ đường chính của quy trình vượt thời hạn giải quyết; bước AI thiếu cổng; kết quả Chạy thử gần nhất hoặc dòng "chưa chạy thử".
3. **AI phản biện** theo các nhóm tiêu chí của **Điều 31 Nghị định 385/2026/NĐ-CP** (cần thiết, hợp lý, hợp pháp, khả thi, hiệu quả, chi phí tuân thủ; đơn giản, minh bạch; tác động chuyển đổi số; trùng thành phần hồ sơ). AI nêu **tối đa 3 điểm rủi ro nhất**, mỗi điểm kèm câu trích làm bằng chứng (từ bản thảo hoặc từ Điều luật); câu trích được máy kiểm khớp nguyên văn như cách `redact.js` và `evidence()` đang làm, không khớp thì bỏ điểm đó. **Không điểm tổng, không câu khuyên duyệt hay trả.** Lãnh đạo đánh dấu mỗi điểm «Đã xem» hoặc «Đưa vào lý do trả»; chọn Trả về thì AI soạn sẵn lý do từ các điểm đã đánh dấu, Lãnh đạo sửa được.
4. **Người dân sẽ thấy gì**: hỏi trợ lý 5 câu thường gặp (lệ phí, thời hạn, giấy tờ, nơi nộp, trường hợp đặc biệt) với bản đang dùng và với bản trong gói, hiện câu nào trả lời khác. Thủ tục mới thì chỉ hiện câu trả lời theo bản mới.

Dữ liệu: nguyên văn Điều 31 Nghị định 385/2026/NĐ-CP phải được nạp vào kho điều luật để AI trích được *(quyết định của người viết)*: lấy từ nguồn chính thức (Công báo hoặc Cơ sở dữ liệu quốc gia về văn bản pháp luật), khai giấy phép như các văn bản luật khác đang có trong kho (văn bản quy phạm pháp luật không thuộc đối tượng bảo hộ quyền tác giả, Điều 15 Luật Sở hữu trí tuệ). Việc này làm sớm, ngay đầu PR 5; nếu không lấy được nguyên văn chính thức trước hạn thì phần 3 tạm dùng các tiêu chí đã có trong kho và ghi rõ trong README là hạn chế đã biết. Phiếu tính khi mở thẻ, lưu đệm theo mã băm của gói để không gọi AI lại mỗi lần mở.

## 10. Lộ trình PR (mỗi PR tự đứng được)

1. **Khung 7 bước**: sửa `DESIGN.md`; tách `page.js` thành khung bước và các bước ②③④⑤⑦ dùng lại thành phần cũ; tự lưu; ⑦ với chặn và cảnh báo; gói duyệt (cột khoá gói, trình gói, màn duyệt gom thẻ, duyệt/trả cả gói, phiên bản theo ngày cho quy tắc và quy trình). ⑥ chưa có thì thanh bước không hiện nó. PR này lớn nhất: builder có thể tách phần phiên bản theo ngày thành PR riêng đi trước.
2. **Biểu đồ mới**: phong cách infographic, xếp bậc thang, loại `ai` và `gate`, danh mục việc AI, kiểm cấu trúc, phác và eval cập nhật.
3. **Phác thủ tục ở ①**.
4. **Chạy thử**: `toBpmn`, triển khai, điều phối, hồ sơ mẫu, màn ⑥, kết quả lượt chạy.
5. **Phiếu thẩm định**: 4 phần ở mục 9.2, nạp Điều 31.

ADR mới: một ADR cho Chạy thử trên Flowable và bước AI/cổng chốt (thay phần "bỏ Chạy thử của Xưởng, BPMN sinh theo từng thủ tục" của ADR 0025, cập nhật trạng thái ADR 0025 và 0010); một ADR cho AI phản biện ở màn duyệt (tiêu chí Điều 31, không chấm điểm). Gộp hay tách hai ADR: builder chọn.

## 11. Kiểm thử

- Unit: xếp bậc thang, `toBpmn`, kiểm cấu trúc mới, so thay đổi (mục 9.2 phần 1), kiểm chéo (phần 2), trạng thái thanh bước, tự lưu không ghi đè bản đang dùng.
- SQL: migration khoá gói, kèm test như các migration 028/029.
- E2E (`scripts/e2e.sh`): thủ tục mới từ ① tới ⑦ và trình; Lãnh đạo duyệt gói; Lãnh đạo trả gói; Chạy thử qua một bước AI và một cổng; vai Lãnh đạo chỉ đọc.
- Eval: phác quy trình có bước AI luôn kèm cổng.
- Kiểm mắt: 1440px, 1280px, 375px, chế độ tối nếu DESIGN.md có, `prefers-reduced-motion`.
- Bảng trong `CONTRIBUTING.md` quyết định chạy thêm `smoke.sh`, `test-sql.sh`, `eval-assistant.sh`.

## 12. Để người làm quyết

- Thuật toán xếp bậc thang cụ thể và bảng biểu tượng theo loại bước.
- Khoảng ngừng gõ trước khi tự lưu; cách báo xung đột khi hai người cùng sửa.
- Cách nhận diện loại tệp ở ① (gắn nhãn khi thả, hay đoán theo nội dung).
- Số Điều tối đa cho đề xuất quy tắc ở ①.
- Hỏi định kỳ hay stream cho trạng thái Chạy thử; thời gian giữ lượt chạy cũ.
- Cách hỏi trợ lý "như thể bản trong gói đã có hiệu lực" cho phần 4 của Phiếu (truy xuất trên nội dung bản thảo mà không đưa nó vào kho đang dùng).
- Gộp hay tách ADR.

## 13. Để sau (người dùng hẹn, không thuộc bản này)

- Đồ thị tri thức đặc sắc cho Hỏi đáp của người dân.
- Giúp người dân lập phiếu chuẩn bị, trong đó hiện quy trình đã duyệt ("hồ sơ của bạn sẽ qua 5 bước, khoảng 3 ngày").
