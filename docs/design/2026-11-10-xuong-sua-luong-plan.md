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
# M05 Đợt 3 Trình sửa luồng, giấy kết quả tổng quát, chạy thử: kế hoạch thực hiện

> **Cho người thực hiện:** dùng superpowers:subagent-driven-development (khuyến nghị) hoặc superpowers:executing-plans, làm từng tác vụ. Các bước có ô `- [ ]` để đánh dấu.

**Goal:** Cán bộ Sở dựng luồng xử lý bằng tay trong Xưởng (thêm, xoá, kéo đổi chỗ, đổi tên, đổi vai, hoàn tác một bước). Mọi thủ tục bật «Cấp giấy» đều cấp được giấy, và trong Xưởng xem được giấy mẫu chưa ký. Một hồ sơ mẫu chạy thử được qua luồng ngay trong trình duyệt, không tạo hồ sơ thật.

**Architecture:** Hàm thuần mới ở `app/web/lib/flowOps.js` (thao tác luồng) và `app/web/lib/flowSim.js` (mô phỏng). Mỗi hàm sao chép luật máy chủ có bảng ca dùng chung ở test hai phía, vì `web/` và `server/` không import lẫn nhau. Trạng thái bản nháp vẫn ở `DesignerPage` (`thiet-ke/page.js`).

Phía BFF:
- `issuing.js` chọn lời văn bằng `certificateFor`: lời văn riêng của 1.004873, còn lại là mẫu tổng quát;
- `POST /api/designer/certificate-preview` dựng PDF chưa ký bằng chính `renderConfirmation`, không ghi gì;
- `targets` của `toBpmn` được tách thành `decisionTargets` trong `flow.js` để test hai phía so được.

**Tech Stack:** Node 22 ESM + Fastify (`app/server`), Next.js xuất tĩnh (`app/web`), SortableJS 1.15.7 đã có, `pdf-lib` đã có, `node:test`. Không thêm thư viện.

**Spec:** `docs/design/2026-11-10-xuong-sua-luong-design.md` (ràng buộc; D1–D10 ở mục 2 đã chốt). Khảo sát mã: `.superpowers/survey-d3.md` (không nằm trong kho). Mọi số dòng dưới đây đã đối chiếu với mã ở f82c7be.

**Thứ tự và quyền sở hữu tệp.** Mỗi tác vụ ghi dòng «Phụ thuộc». Không chạy song song hai tác vụ cùng sửa một tệp.
- **Chuỗi web** T1 → T3 → T6 → T8, tuần tự vì cùng sửa `thiet-ke/page.js`, `FormParts.js`, `globals.css`, `CHANGELOG.md` (T8 còn sửa `Workshop.js`, `WorkshopFooter.js`).
- **Chuỗi máy chủ** T4 → T5, cùng sửa `issuing.js`. Sau đó T10.
- **Song song ngay từ đầu:** T2 (`flowOps.js`) và T7 (`flowSim.js`, `server/flow.js`, `server/designer.js`). Hai tác vụ này chạy song song được với T1, T4, T5 vì không chung tệp nào. T7 chỉ chạy, không sửa, `designer.test.js` (T5 thêm test vào tệp đó).
- **Sau cùng:** T9 tài liệu (sau T8), T10 e2e (sau T5, cần Docker), T11 QA trình duyệt (sau T8 và T10).

**CHANGELOG** (ngoại lệ có chủ ý để tránh đụng tệp khi song song): chỉ T3, T6, T8 và T9 sửa `CHANGELOG.md`. T6 ghi luôn mục của T4/T5 (giấy tổng quát và giấy mẫu). T2, T4, T5, T7, T10 không đụng CHANGELOG.

**Gợi ý chia PR** (người điều phối quyết): trình sửa luồng (T1–T3), giấy (T4–T6), chạy thử (T7–T8), tài liệu và kiểm (T9–T11).

## Global Constraints

- **Header giấy phép.** Mỗi tệp nguồn mới mở đầu bằng khối header đầy đủ của dự án (như đầu tệp này), đúng cú pháp chú thích của tệp, không có chú thích mô tả tệp sau header. Không viết thẻ giấy phép ở chỗ nào khác ngoài header (CLAUDE.md mục 2).
- **Trước mỗi commit** phải đạt `uvx reuse lint`, `cd app && npm test`, `cd app && npm run lint`, cộng `cd app && npm run build` khi tác vụ đụng `app/web`. Worktree chưa có `app/node_modules` thì chạy `cd app && npm ci` trước (cài theo `package-lock.json`, không đổi phụ thuộc). Test phải đạt trên Node 22 và không giữ handle (timer, socket).
- **Commit.** Thông điệp `<type>: <description>` tiếng Anh, một thay đổi mỗi commit, lệnh git đơn giản từng lệnh. Không `Co-authored-by`, không dấu vết công cụ AI. Các tác vụ không push, không mở PR.
- **Ngôn ngữ và kiểu mã.** Tài liệu tiếng Việt; định danh và chú thích mã tiếng Anh; chữ trên giao diện tiếng Việt. ESM, 2 dấu cách, không chấm phẩy, nháy đơn. Chú thích nói vì sao.
- **Giao diện** theo `DESIGN.md`; T1 cập nhật trước, các tác vụ web dùng đúng tên lớp ở đó. Chỉ dùng token mục 3.
- **Không thêm phụ thuộc** (D1). Kéo thả dùng `sortablejs` sẵn có; `COPYRIGHT.md` đã có dòng của nó («Drag-and-drop lists in the procedure designer»), không đổi.
- **Luật máy chủ không đổi** (spec mục 3). `flowErrors`, `validateService`, `toBpmn` vẫn là cổng duy nhất. `giay-ket-qua.yaml` và schema của nó giữ hai khoá (D6). `CERTIFICATES['1.004873']` giữ nguyên lời văn.
- **Mã sao chép** sang `web/lib` mang chú thích «same as app/server/<tệp> <tên>: change both together» và có bảng ca chung ở test hai phía, theo mẫu `CLEAN_CASES` (`web/lib/reader.test.js:829`, `server/readerChecks.test.js:668`).
- **Hard stops: dừng và hỏi trước khi làm.**
  - Thêm, gỡ hay nâng phụ thuộc.
  - Sửa `compose*.yml`, `Dockerfile`, CI, hook, cấu hình Claude.
  - Đọc, in hay ghi `.env*`.
  - Đụng máy `gx10` hay OpenBao.
- **Docker** chỉ chạy stack thử `hcm` (`docker compose --env-file .env.hcm …`, `ENV_FILE=.env.hcm`). Không đụng stack `vnegov`, không `down -v`. Không sửa và lưu thủ tục mẫu `1.004873` hay `1.000894` khi kiểm tay: lưu sẽ đặt `updated_by` khác `seed`. Dùng bản sao thử `e2e.doc-doc` do `e2e.sh` tạo.
- **Test.** `node:test` + `node:assert/strict`. Không làm yếu hay xoá assertion có sẵn. Riêng `issuing.test.js:118-126` («issue refuses a service without a certificate…») phải đạt nguyên văn. Test dựng PDF dùng cờ `skip` theo phông như `documents.test.js:28-29,66`. Chữ lấy bằng pdftotext được gộp khoảng trắng trước khi so (`.replace(/\s+/g, ' ')`, trong `e2e.sh` là `tr -s '[:space:]' ' '`), vì tiêu đề và thân giấy tự xuống dòng; không nới assertion thay cho việc này.

## Review Focus

Những điều spec ngụ ý mà test của tác vụ dễ bỏ sót nhất, theo thứ tự dễ làm người dùng vấp. Mỗi dòng có test ở tác vụ sở hữu.

1. **Khoá hàng và tiêu điểm khi sửa luồng.**
   - Bản nháp đã lưu có thể có mã trùng, rỗng hay không phải chuỗi, vì `PUT` không kiểm luồng. Khoá React là mã bước, và rơi về chỉ số chỉ cho bước có mã không dùng được (`stepKeys`, T2). Hai hàng không bao giờ chung khoá.
   - Sửa giờ hay tên không làm ô mất tiêu điểm.
   - Bấm ↑ ở hàng đầu thì tiêu điểm sang ↓. Xoá thì tiêu điểm vào tên của hàng kế tiếp, hoặc nút «Thêm bước» khi không còn hàng sau. Thêm thì tiêu điểm vào tên bước mới.
   - Kiểm: test `stepKeys` (T2), các bước tiêu điểm (T3), trình duyệt thật (T11).
2. **Hoàn tác không bao giờ xoá một sửa đổi sau nó.**
   - «Hoàn tác» chỉ có khi `x:flow` và `x:xacMinh` còn đúng như thao tác cấu trúc vừa để lại, và cùng mã thủ tục (`undoFor`, T2). Sau đó đổi tên, đổi giờ, mở thủ tục khác, áp dụng tài liệu hay tra mã đều làm nút biến mất.
   - Hoàn tác trả lại cả nhánh (kể cả `buoc` vừa bị đưa về mặc định). Bản nháp sau hoàn tác có JSON bằng hệt trước, nên «chưa lưu» tính đúng. Test ở T2.
3. **Chạy thử trên luồng đỏ hay không chạy được.**
   - `flowShape` giả định luồng hợp lệ. Không có `lanh-dao` thì `isAfterSign` đúng với mọi bước, bước đầu ra `da-tra` và «đã trả kết quả» ngay.
   - Mã trùng làm `indexOf` lặp vòng; luồng rỗng làm vỡ.
   - Vì vậy `start` từ chối kèm lý do: luồng rỗng, bước không phải bản ghi, mã rỗng hay trùng, không có bước ký.
   - Số lượt đi có trần. Luồng đỏ chạy được nhưng kết cục không bao giờ mang màu thành công (`outcomeLine`). Test ở T7.
4. **Giấy mẫu đến muộn, lỗi, hay bị chặn cửa sổ.**
   - Câu trả lời của thủ tục khác (mã đã đổi, hoặc đã đóng) thì bỏ.
   - Lỗi 400 hiện các câu của máy chủ tại chỗ (`checkMessage`).
   - `window.open` sau `await` có thể bị chặn, nên sau khi dựng xong luôn có liên kết «Mở giấy mẫu» để mở bằng tay.
   - URL `blob:` được thu hồi khi dựng giấy mới hoặc khi gỡ thành phần.
   - Test tuyến ở T5; kiểm tay ở T11.
5. **Bản nháp đổi trong lúc chạy thử.** Dưới 1024px người dùng chuyển tab và sửa luồng khi bảng chạy thử còn mở. Khoá lượt chạy (`runKey`) đổi thì lượt chạy bắt đầu lại và nói một lần, không bao giờ đứng ở một bước đã bị xoá. Test `runKey` ở T7; nối ở T8.

Bài học Đợt 1 và Đợt 2 (kế hoạch Đợt 2, `docs/design/2026-11-09-xuong-ba-cot-plan.md`, mục «Bài học từ Đợt 1») vẫn áp dụng cho mọi tác vụ giao diện: không mất sửa đổi âm thầm, câu trả lời muộn không rơi vào thủ tục khác, kiểm phía máy khách dùng đúng cách làm sạch của máy chủ, lỗi thấy được ở mọi tab, không hiện xanh cho kết quả rỗng.

## Hợp đồng dùng chung

**`web/lib/flowOps.js`** (T2). Mọi hàm trả giá trị mới, không sửa tại chỗ.
- `STEP_CODE`, `RESERVED_STEPS`, `RESERVED_PREFIX`: chép từ `server/flow.js:22-25`.
- `MAX_STEPS = 12`, `MAX_NAME = 80`: chép từ `server/layers.js:248-249`.
- `stepCode(name, taken) -> string`.
- `stepNameProblem(ten) -> string|null`.
- `stepKeys(flow) -> string[]`.
- `addStep(flow, { name = 'Bước mới', role = 'cong-chuc' } = {}) -> flow`.
- `addProblem(flow) -> string|null`.
- `removeStep(flow, i)`, `moveStep(flow, from, to)`, `setStepRole(flow, i, vai)`, `setStepName(flow, i, ten)`: mỗi hàm trả luồng mới.
- `withFlow(s, flow) -> { s, note }`: bản nháp với luồng mới và nhánh đã sửa.
- `errorsByStep(errors, count) -> { steps: string[][], rest: string[] }`.
- `undoFor(undo, s) -> undo|null` và `undone(s, undo) -> s`, với `undo = { code, before: { flow, xacMinh }, after: string }`, trong đó `after` là JSON của `[x:flow, x:xacMinh]` ngay sau thao tác.

**`decisionTargets(shape, issues)`** (T7, `server/flow.js`). Trả đối tượng `{ [decision]: (ma) => target }` đúng như `targets` hiện ở `server/designer.js:153-162`, cùng `after` và `forward` (đi vào bước Công chức đầu thì qua `ai-notes`). Bản sao ở `web/lib/flowSim.js` cùng tên.

**`web/lib/flowSim.js`** (T7). Sao chép từ `server/flow.js`: `flowShape`, `decisionsOf`, `decisionTargets`. Hàm mới:
- `start(draft) -> state`;
- `options(state) -> string[]`;
- `step(state, decision, hoursUsed) -> state`;
- `summary(state, { limitHours = null } = {})` (thời hạn luật đọc lúc vẽ, vì kết quả `flow-check` đến sau lần sửa), `outcomeLine(summary, passed)`, `sampleValues(form, fileFields)`, `runKey(draft)`.

Hai thao tác chỉ có ở mô phỏng: `bo-sung` (người dân bổ sung xong) và `tiep-tuc` (sau bước cấp giấy). `DECISION_TEXT` là nhãn tiếng Việt của mọi mã quyết định.

**`POST /api/designer/certificate-preview`** (T5).
- Quyền `designerOnly`, `bodyLimit: 4096`, giới hạn 20 yêu cầu/phút/người dùng (`keyGenerator` như `flow-check`).
- Thân yêu cầu: `{ name, identifier, 'x:certificateValidityMonths' }`.
- Trả `application/pdf` (`Cache-Control: no-store`). Lỗi trả `refuse([...], 'Chưa dựng được giấy mẫu')` → 400 kèm `errors`.
- Câu lỗi lấy nguyên văn của `validateService` (`server/designer.js:74,76,93`):
  - `Mã thủ tục chỉ gồm chữ thường, số, dấu chấm, gạch ngang (3–40 ký tự)`;
  - `Tên thủ tục cần từ 5 đến 200 ký tự`;
  - `Thời hạn của giấy phải từ 1 đến 120 tháng`;
  - thân không phải đối tượng thì `Thân yêu cầu phải là một đối tượng`.

**Giấy mẫu** (T5, `previewCertificate` trong `issuing.js`):
- người được cấp «Nguyễn Văn A», sinh `1990-01-01`;
- phường «Phường mẫu» (tiêu đề in hoa «ỦY BAN NHÂN DÂN PHƯỜNG MẪU»); địa danh của instance chỉ đi vào lời văn 1.004873 qua `instance().place`;
- mã giấy `PREVIEW_ID = '00000000-0000-0000-0000-000000000000'`;
- người duyệt «Người có thẩm quyền (mẫu)», không có khối ký;
- ngày cấp là lúc gọi, hạn `certificateExpiry(now, months)`;
- dòng đầu `PREVIEW_LINE = 'BẢN XEM TRƯỚC – KHÔNG PHẢI GIẤY THẬT'`.

---

### Task 1: `DESIGN.md` cho trình sửa luồng, giấy mẫu và chạy thử

Mức: cheap. Docker: không. Phụ thuộc: không.

**Files:**
- Modify: `DESIGN.md` (mục «Service workshop» `DESIGN.md:363-423`; dòng Screens `DESIGN.md:536`)

- [ ] **Step 1:** Bảng tên lớp (`DESIGN.md:369-381`):
  - thay dòng `.flow-chips` / `.flow-chip` bằng `.flow-steps` / `.flow-step`;
  - thêm `.flow-said` (dòng thông báo của trình sửa luồng), `.workshop-try` (vùng chạy thử) và `.try-log` (nhật ký các bước đã đi).
- [ ] **Step 2:** Thay mục con `.flow-chips` (`DESIGN.md:404`) bằng **`.flow-steps` / `.flow-step`** (D2):
  - Danh sách dọc kiểu `.reorder`; mỗi bước một hàng, theo thứ tự: tay cầm `.drag` («⠿», `aria-hidden`, `title="Kéo để sắp xếp"`), «Bước i», ô tên (tối đa 80 ký tự), chọn vai (Một cửa / Công chức / Lãnh đạo), ô số giờ bước 0,5, rồi ↑ ↓ «Xóa» (mẫu `Order`, vùng chạm 44px).
  - Dưới 1024px hàng xuống dòng: tên chiếm cả dòng, các nút dồn phải. Không cuộn ngang ở 390px.
  - Lỗi của bước (câu «Bước i: …» từ `flow-check`) nằm ngay dưới hàng, chữ `--brand-600`, hàng có viền trái 3px `--brand-600` và `aria-describedby` trỏ tới lỗi.
  - Tên có `${` hoặc `#{` thì hiện cảnh báo tại chỗ trước cả khi máy chủ trả lời.
  - Dưới danh sách: «Thêm bước» (Secondary). Đủ 12 bước thì nút `aria-disabled` kèm lý do ngay cạnh. «Hoàn tác» (link) chỉ hiện khi có một thao tác cấu trúc để hoàn tác.
  - Luồng sai vẫn sửa được; không chặn thao tác, không tự sửa (D3).
  - Thứ tự Tab trong hàng: tay cầm không nhận tiêu điểm, rồi tên, vai, giờ, ↑, ↓, Xóa.
- [ ] **Step 3:** Thêm **`.flow-said`**:
  - một dòng `role="status"` (polite) dưới danh sách;
  - nói kết quả của thao tác cấu trúc vừa làm và câu nhánh về mặc định khi có;
  - chỉ đổi khi có thao tác mới, không đổi theo từng phím.
  
  Sửa câu «the only polite live region the workshop adds» của `.workshop-foot` (`DESIGN.md:413`) thành: Xưởng có ba vùng live polite, mỗi vùng chỉ đổi khi trạng thái của nó đổi: dòng rào chắn ở chân trang, `.flow-said` và dòng thông báo của chạy thử.
- [ ] **Step 4:** Mục «Cấp giấy» và cột Xem trước:
  - Nút «Xem giấy mẫu» (Secondary) nằm trong khu «Cấp giấy có mã QR», và dưới `.phone-frame` cạnh dòng «Bản xem trước tĩnh». Nó không bao giờ nằm trong khung, vì khung `inert` và `aria-hidden`.
  - Khi đang dựng: «Đang dựng giấy mẫu…», nút `aria-disabled`.
  - Xong: mở tab mới, kèm liên kết «Mở giấy mẫu» phòng khi trình duyệt chặn cửa sổ.
  - Lỗi: hộp `.flow-errors` ngay dưới nút.
- [ ] **Step 5:** Thêm **Chạy thử** (`.workshop-try`):
  - Mở từ «Chạy thử» (Secondary) ở chân trang, ngay sau «Lưu nháp». Nút không hiện khi khung đọc tài liệu đang mở; hai vùng không mở cùng lúc.
  - Từ 1024px: `.workshop[data-trying]` ẩn ba cột (`hidden`, vẫn trong DOM) và `.workshop-try` trải hết chiều rộng, như `.workshop-reader`.
  - Dưới 1024px: thêm tab thứ tư «Chạy thử» chỉ khi bảng đang mở, chọn sẵn lúc mở.
  - Đóng bằng «Đóng chạy thử» thì tiêu điểm về nút «Chạy thử» ở chân trang.
  - Nội dung, theo thứ tự:
    1. dòng cố định «Chạy thử trong trình duyệt. Không tạo hồ sơ thật, không gửi gì tới máy chủ.»;
    2. dải `.flow-errors` «Luồng này chưa qua rào chắn» liệt kê lỗi khi `flow-check` đỏ, hoặc «Chưa có kết quả kiểm luồng» khi chưa có;
    3. biểu mẫu mẫu (ô thật, điền sẵn);
    4. bước hiện tại: tên, vai bằng chữ (không lộ chữ BPMN), ô «Giờ đã dùng» bước 0,5 cùng nút «Dùng hết giờ», các nút quyết định, tất cả là Secondary (nút Primary duy nhất của màn hình vẫn là «Xuất bản» ở chân trang);
    5. `.try-log` (danh sách có thứ tự: bước, quyết định, giờ, «quá giờ bước» khi vượt);
    6. dòng tổng giờ so với hạn;
    7. kết cục.
  - Một dòng `role="status"` duy nhất của bảng.
  - Kết cục chỉ màu `--success-700` khi rào chắn đã qua; còn lại là `--warning-700` kèm «chỉ để xem, luồng chưa xuất bản được».
- [ ] **Step 6:** Dòng Screens (`DESIGN.md:536`): thay «step chips» bằng «step rows with drag, ↑ ↓ and undo», thêm «a sample certificate and a browser-only trial run».
- [ ] **Step 7:** `uvx reuse lint`. Kỳ vọng PASS.
- [ ] **Step 8: Commit** `docs: design the flow editor rows, the sample certificate and the trial run`.

---

### Task 2: Hàm thuần sửa luồng (`web/lib/flowOps.js`)

Mức: standard. Docker: không. Phụ thuộc: không (song song với T1, T4, T5, T7).

**Files:**
- Create: `app/web/lib/flowOps.js`, `app/web/lib/flowOps.test.js`
- Modify (chỉ test): `app/server/readerChecks.test.js` (thêm `STEP_CODE_CASES`), `app/server/layers.test.js` (thêm `STEP_NAME_CASES`)

**Interfaces:**
- Consumes: `moved` (`web/lib/helpers.js:71`), `branchSteps` (`web/lib/workshop.js:138`), `withOptional` (`web/lib/workshopFlow.js:55`).
- Produces: xem Hợp đồng dùng chung.

- [ ] **Step 1: Test hỏng `stepCode` khớp máy chủ.**
  - Bảng `STEP_CODE_CASES`, mỗi ca là một danh sách tên và mã mong đợi:
    - `['Tiếp nhận hồ sơ', 'Tiếp nhận hồ sơ']` → `['tiep-nhan-ho-so', 'tiep-nhan-ho-so-2']`;
    - `['Xác minh']` → không phải `xac-minh` (`xac-minh-2`);
    - `['123']` → `['buoc']`;
    - `['SVC thử']`, `['x'.repeat(60)] × 3` (độ dài ≤ 40, không trùng);
    - `['Bước mới', 'Bước mới', 'Bước mới']` → `['buoc-moi', 'buoc-moi-2', 'buoc-moi-3']`;
    - `['Đăng ký']` → `['dang-ky']`.
  - Ở `flowOps.test.js`: gấp `stepCode(name, taken)` qua danh sách (`taken` là các mã đã sinh) và so với mong đợi.
  - Ở `readerChecks.test.js`: cùng bảng, so `stepCodes(names)`.
  - Mỗi bảng có chú thích «same cases as …: change both together». Ca `SVC thử` và `x × 60` lấy giá trị mong đợi bằng cách chạy `stepCodes` hiện có một lần rồi ghi cứng vào bảng.
- [ ] **Step 2: Test hỏng `stepNameProblem` khớp `stepErrors`** (`server/layers.js:259-263`: `typeof` chuỗi, `trim()` khác rỗng, `.length` ≤ 80 tính trên chuỗi gốc, `/[$#]\{/` trên `xmlChars(ten)`).
  - Bảng `STEP_NAME_CASES` gồm `[tên, bị từ chối?]`:
    - `['Thẩm định', false]`, `['  ', true]`, `['a'.repeat(80), false]`, `['a'.repeat(81), true]`;
    - `['Bước ${x}', true]`, `['Bước #{x}', true]`;
    - `['Bước $\u0000{x}', true]`: `xmlChars` bỏ `\u0000` nên ghép thành `${`;
    - `['Bước $​{x}', false]`: máy chủ nhận. Khác `nameProblem` của `reader.js`, vốn dùng `cleaned()`; ghi rõ trong chú thích vì sao không dùng lại hàm đó.
  - Ở `layers.test.js`: dựng luồng ba bước hợp lệ, thay tên bước 2 bằng từng tên, kiểm `flowErrors(...).some((e) => e.startsWith('Bước 2: tên bước'))` bằng cột thứ hai.
  - Ở `flowOps.test.js`: `stepNameProblem(tên) !== null` bằng cột thứ hai.
  - Câu trả về:
    - `Nhập tên bước`;
    - `Tên bước tối đa 80 ký tự`;
    - `Tên bước không được chứa "${" hoặc "#{"`.
- [ ] **Step 3: Test hỏng các thao tác.**
  - `addStep(DEFAULT)` với `DEFAULT` = `tiep-nhan`/`tham-dinh`/`ky`: chèn `{ ma: 'buoc-moi', ten: 'Bước mới', vai: 'cong-chuc', so_gio: 0 }` ở chỉ số 2, ngay trước bước `lanh-dao` cuối.
  - Luồng không có `lanh-dao`: thêm vào cuối.
  - 12 bước: trả đúng luồng cũ (`===`), và `addProblem` là `Luồng đã đủ 12 bước, tối đa của hệ thống`.
  - `removeStep` của luồng 1 bước trả luồng cũ.
  - `moveStep` dùng `moved`.
  - `setStepName` không đổi `ma` (D4); `setStepRole` đổi `vai`.
  - Đầu vào không bị sửa: `Object.freeze` sâu đầu vào trong test.
- [ ] **Step 4: Test hỏng `stepKeys`.**
  - `stepKeys([{ma:'a'},{ma:'a'},{ma:''},{},{ma:'B c'}])` → `['s-a', 'i-1', 'i-2', 'i-3', 'i-4']`: mã khớp `STEP_CODE` và gặp lần đầu thì `s-${ma}`, còn lại `i-${i}`.
  - Kết quả luôn không trùng và dùng được làm `id` HTML.
- [ ] **Step 5: Test hỏng `withFlow` (sửa nhánh).**
  - Luồng sáu bước `SIX` (như `server/flow.test.js:25`), nhánh `{ vai: 'cong-chuc', so_gio: 2, buoc: 'tham-dinh' }`. Mỗi ca dưới đây trả nhánh `{ vai: 'cong-chuc', so_gio: 2 }` (không còn `buoc`, giữ chỗ khoá `x:xacMinh`):
    - xoá `tham-dinh`: `note` = `Nhánh xác minh quay về mặc định (bước Công chức đầu tiên) vì bước «tham-dinh» đã bị xoá.`;
    - đổi vai `tham-dinh` thành `mot-cua`, hoặc kéo nó ra sau `ky`: `note` = `Nhánh xác minh quay về mặc định (bước Công chức đầu tiên) vì bước «tham-dinh» không còn là bước Công chức trước bước ký.`
  - Tên trong câu là `ten`; khi `ten` rỗng thì dùng `ma`.
  - Nhánh đã cũ từ trước (bước gắn không còn trong `branchSteps(before)`) giữ nguyên, `note` rỗng, như Đợt 2 (`workshopFlow.js:34-43`). Không có nhánh, hoặc nhánh không có `buoc`: `note` rỗng.
- [ ] **Step 6: Test hỏng `errorsByStep`.** `errorsByStep(['Bước 2: mã "x" bị trùng', 'Bước 2: tên bước…', 'Bước 9: …', 'Luồng cần …'], 3)` → `steps[1]` có hai câu (bỏ tiền tố «Bước 2: »), `rest` có câu `Bước 9` nguyên văn (ngoài luồng) và câu không số.
- [ ] **Step 7: Test hỏng hoàn tác.**
  - `undoFor(undo, s)` trả `undo` khi `s.identifier === undo.code` và JSON của `[s['x:flow'], s['x:xacMinh']]` bằng `undo.after`; khác thì `null`. Có ca: đổi tên sau khi xoá thì `null`.
  - `undone(s, undo)` đặt lại `x:flow` và dùng `withOptional` cho `x:xacMinh`.
  - Bản nháp không có `x:xacMinh` → xoá bước → hoàn tác cho `JSON.stringify` bằng hệt bản đầu.
  - Hoàn tác sau một lần nhánh về mặc định trả lại `buoc: 'tham-dinh'`.
- [ ] **Step 8:** `cd app && node --test web/lib/flowOps.test.js server/readerChecks.test.js server/layers.test.js`. Kỳ vọng FAIL ở `flowOps` (chưa có tệp). Phần máy chủ PASS, vì bảng mô tả hành vi hiện có.
- [ ] **Step 9: Cài** `app/web/lib/flowOps.js` theo Hợp đồng.
  - `stepCode` chép thuật toán `stepCodes` (`server/readerChecks.js:83-101`, gồm `plain`), với `taken` thay cho `used`.
  - `xmlChars` chép từ `server/flow.js:28`.
- [ ] **Step 10:** `cd app && npm test && npm run lint`. Kỳ vọng PASS.
- [ ] **Step 11: Commit** `feat: add pure flow edit operations for the workshop`.

---

### Task 3: Trình sửa luồng trong cột Thủ tục

Mức: most capable (kéo thả, tiêu điểm, hoàn tác, vùng live). Docker: không. Phụ thuộc: T1, T2.

**Files:**
- Modify: `app/web/app/(main)/thiet-ke/FlowList.js` (thay `ol.flow-chips`, `FlowList.js:107-118`), `FormParts.js` (export `useSortable` `:38`, `Order` `:58`), `page.js` (`:619-623` và trạng thái hoàn tác), `app/web/app/globals.css` (thay `.flow-chips`… `:486-498`), `CHANGELOG.md`

**Interfaces:**
- Consumes: T2 (toàn bộ `flowOps.js`), `useSortable(onMove)` và `<Order what i last move remove />` sau khi export.
- Produces:
  - `<FlowList flow branch saved lines errors checkError checkAgain setBranch setHours edit undo onUndo said />`;
  - `edit(kind, change)`, trong đó `change: flow -> flow` và `kind` ∈ `'add'|'remove'|'move'|'role'|'name'`. Chỉ bốn loại đầu ghi hoàn tác.

- [ ] **Step 1:** Trong `FormParts.js`, đổi `function useSortable` và `function Order` thành `export function`, không đổi thân. Không thêm tham số `direction`: danh sách dọc là mặc định của SortableJS (xem «Vấn đề spec» số 3).
- [ ] **Step 2:** Trong `FlowList.js`, tách `FlowSteps` thành thành phần con.
  - `FlowSteps` chỉ được vẽ khi `Array.isArray(flow)`, vì `useSortable` tạo `Sortable` một lần trong `useEffect([])` và `ref` rỗng thì vỡ. Nhánh `!flow` hiện nay (`FlowList.js:96-101`) giữ nguyên.
  - `ol.flow-steps.reorder` có `ref={useSortable((from, to) => edit('move', (f) => moveStep(f, from, to)))}`.
  - Mỗi `li.flow-step` có `key` lấy từ `stepKeys(flow)[i]`. `id` của các ô theo khoá: `flow-name-${key}`, `flow-role-${key}`, `flow-hours-${key}`, `flow-err-${key}`.
  - Hàng gồm:
    - nhãn «Bước i»;
    - ô tên `maxLength={80}`, cảnh báo `stepNameProblem` ngay dưới (`comment warn`);
    - `select` vai từ `ROLES`;
    - ô giờ dùng `setHours` có sẵn;
    - `<Order what="bước" …>`, trong đó `remove` gọi `edit('remove', …)`.
  - Nút ↑ ↓ gọi `edit('move', …)`. `setStepName` đi qua `edit('name', …)`.
  - Lỗi của bước lấy từ `errorsByStep(errors, flow.length)`. `rest` vẫn hiện ở `ul.flow-errors` như cũ.
- [ ] **Step 3:** Dưới danh sách:
  - «Thêm bước», `aria-disabled` và câu `addProblem` khi đủ 12 bước;
  - «Hoàn tác» khi `undo` khác `null`;
  - `<p className="flow-said" role="status">{said}</p>`, luôn gắn trong DOM để trình đọc màn hình nghe được lần đổi đầu.
  
  Tiêu điểm theo Review Focus 1. Chờ lần vẽ sau bằng `useEffect` theo một `focusNext` (mẫu `Workshop.js:60-64`).
- [ ] **Step 4:** Trong `page.js`:
  - thêm `const [flowUndo, setFlowUndo] = useState(null)` và `const [flowSaid, setFlowSaid] = useState('')`;
  - `edit(kind, change)` tính từ `s` hiện tại (không đặt việc phụ trong hàm cập nhật của `setS`): `const { s: next, note } = withFlow(s, change(s['x:flow']))`, rồi `setS(next)`;
  - với bốn loại cấu trúc, `setFlowUndo({ code: s.identifier, before: { flow: s['x:flow'], xacMinh: s['x:xacMinh'] }, after: JSON.stringify([next['x:flow'], next['x:xacMinh']]) })`;
  - `setFlowSaid` ghép câu thao tác với `note`. Câu thao tác:
    - `Đã thêm bước ${n}: Bước mới.`;
    - `Đã xóa bước ${n}: ${ten}.`;
    - `Đã chuyển bước «${ten}» tới vị trí ${n}.`;
    - `Đã đổi vai bước ${n} thành ${ROLES[vai]}.`;
    - hoàn tác: `Đã hoàn tác.`.
  - Truyền `undo={undoFor(flowUndo, s)}` và `onUndo` (gọi `setS(undone(s, flowUndo))`, rồi `setFlowUndo(null)` và đặt câu hoàn tác). Vì `undoFor` so JSON, mở thủ tục khác, áp dụng, tra mã hay đổi tên đều tự làm nút biến mất, không cần dò từng chỗ `setS`.
  - Đặt `setFlowSaid('')` và `setFlowUndo(null)` trong `close()` (`page.js:281`) và `edit(row)` (`page.js:130`): mở lại một thủ tục đã lưu sau khi xoá bước thì luồng lại khớp `after`, và «Hoàn tác» không được hiện lại.
  - Không đổi `withBranchStep` và `budgetLines`.
- [ ] **Step 5:** CSS: thay khối `.flow-chips`/`.flow-chip`/`.flow-arrow` bằng `.flow-steps`/`.flow-step` theo T1 (dùng lại `.reorder`, `.drag`, `.order`). Thêm viền lỗi trái và `.flow-said`. Có quy tắc dưới 1024px như `globals.css:448-450`.
- [ ] **Step 6:** Đọc lại mã cho các luồng:
  - kéo thả bằng tay cầm;
  - ↑ ↓ ở hai đầu;
  - xoá bước gắn nhánh (thấy câu nhánh, `BranchRow` về «mặc định»);
  - hoàn tác trả lại `buoc`;
  - đổi tên sau khi xoá thì «Hoàn tác» biến mất;
  - bản nháp chưa có `x:flow` vẫn hiện câu «Lưu nháp để có các bước…».
  
  Chạy `DESIGN.md` mục 13 trên mã.
- [ ] **Step 7:** `cd app && npm test && npm run lint && npm run build`. Kỳ vọng PASS. CHANGELOG `[Unreleased]` / Added: «Xưởng: sửa luồng xử lý bằng tay: thêm, xoá, kéo thả hoặc ↑ ↓ đổi chỗ, đổi tên và vai từng bước, hoàn tác một bước; lỗi của từng bước hiện ngay dưới bước đó; bước gắn nhánh xác minh bị xoá hay không còn hợp lệ thì nhánh về mặc định và nói rõ (M05 Đợt 3)».
- [ ] **Step 8: Commit** `feat: edit the flow steps in the workshop with drag and drop and undo`.

---

### Task 4: Giấy kết quả tổng quát (`server/issuing.js`)

Mức: standard. Docker: không. Phụ thuộc: không (song song với chuỗi web, T2, T7).

**Files:**
- Modify: `app/server/issuing.js` (`:36-44` và `:70-74`), `app/server/issuing.test.js`

**Interfaces:**
- Produces:
  - `GENERIC_TITLE = 'GIẤY KẾT QUẢ GIẢI QUYẾT THỦ TỤC HÀNH CHÍNH'`;
  - `genericCertificate({ code, name }) -> { title, body({ holderName, birth, wardName }) }`;
  - `certificateFor(code, name) -> CERTIFICATES[code] ?? genericCertificate({ code, name })`.

- [ ] **Step 1: Test hỏng.**
  - Lời văn tổng quát, chép nguyên văn D6 (dấu “ ” đúng như spec): `genericCertificate({ code: '2.000815', name: 'Chứng thực bản sao từ bản chính' }).body({ holderName: 'Nguyễn Văn A', birth: '01/01/1990', wardName: 'Phường Sài Gòn' })` bằng `Ủy ban nhân dân Phường Sài Gòn xác nhận đã giải quyết thủ tục “Chứng thực bản sao từ bản chính” (mã 2.000815) cho Nguyễn Văn A, sinh ngày 01/01/1990, theo quyết định của người có thẩm quyền.`
  - `title` là `GENERIC_TITLE`.
  - `certificateFor('1.004873', 'x')` là `CERTIFICATES['1.004873']`; `certificateFor('2.000815', 'Tên')` có tiêu đề tổng quát.
  - `issue` với dịch vụ mã `2.000815`, `x:issuesCertificate: true`, `x:certificateValidityMonths: 6` trả `issued` true, dùng `fakeIo` có sẵn và `{ skip }` theo phông.
  - Ca có pdftotext (`skipPdf` như `documents.test.js:66`): tên thủ tục 200 ký tự, chữ của PDF (sau khi gộp khoảng trắng) vẫn chứa `theo quyết định của người có thẩm quyền` trước `Ngày cấp:`.
  - Test `issuing.test.js:118-126` giữ nguyên và vẫn đạt: không `x:issuesCertificate` thì vẫn ném `/certificate/`.
- [ ] **Step 2:** `cd app && node --test server/issuing.test.js`. Kỳ vọng FAIL (chưa có `genericCertificate`).
- [ ] **Step 3: Cài.**
  - `issue()` dùng `certificateFor(vars.serviceCode, service.name)` và chỉ ném `service … has no certificate definition` khi `x:issuesCertificate !== true` hoặc số tháng sai.
  - Thân giấy dùng `ward.name` (không in hoa), như 1.004873.
  - Thay chú thích «shortcut» (`issuing.js:36-37`) thành: chỉ 1.004873 có lời văn riêng; các thủ tục khác dùng lời văn chung, chỉ khẳng định việc hệ thống biết chắc; lời văn riêng theo thủ tục để đợt sau.
- [ ] **Step 4:** `cd app && npm test && npm run lint`. Kỳ vọng PASS. Không sửa CHANGELOG (T6 ghi).
- [ ] **Step 5: Commit** `feat: issue a generic result certificate for any service that issues one`.

---

### Task 5: Giấy mẫu chưa ký, máy chủ

Mức: standard. Docker: không. Phụ thuộc: T4.

**Files:**
- Modify: `app/server/documents.js` (`topLines` `:87`, chữ ký `renderConfirmation` `:89`), `app/server/issuing.js` (thêm `previewCertificate`), `app/server/routes/designer.js` (tuyến mới sau `flow-check`, `:96-133`), `app/server/documents.test.js`, `app/server/designer.test.js`

**Interfaces:**
- Consumes: T4 `certificateFor`, `certificateExpiry` (`issuing.js:49`).
- Produces:
  - `PREVIEW_LINE`, `topLines({ trial, preview })`, `renderConfirmation({ …, preview = false })`;
  - `PREVIEW_ID`, `previewCertificate({ name, identifier, months }, now = new Date()) -> Promise<Uint8Array>`;
  - tuyến theo Hợp đồng.

- [ ] **Step 1: Test hỏng `topLines`.**
  - `topLines({ preview: true })[0]` là `BẢN XEM TRƯỚC – KHÔNG PHẢI GIẤY THẬT`.
  - `topLines({ trial: false })` vẫn `[]`.
  - Test khách sẵn có (`documents.test.js:86-89`) giữ nguyên.
- [ ] **Step 2: Test hỏng tuyến** trong `designer.test.js`, dùng `app(t, roles)` (`:435`).
  - Vai `cong-chuc` → 403.
  - `{}` → 400, `errors` có đúng ba câu của Hợp đồng.
  - `[]` → 400 `Thân yêu cầu phải là một đối tượng`.
  - Tháng `0` và `121` → 400.
  - Có phông (`skip`):
    - `{ name: 'Chứng thực bản sao từ bản chính', identifier: '2.000815', 'x:certificateValidityMonths': 6 }` → 200, `content-type` `application/pdf`, thân bắt đầu bằng `%PDF-`;
    - `calls.length === 0`: không gọi nền tảng, không ghi sổ, không lưu tệp;
    - có pdftotext: chữ (sau khi gộp khoảng trắng) chứa `BẢN XEM TRƯỚC – KHÔNG PHẢI GIẤY THẬT`, `GIẤY KẾT QUẢ GIẢI QUYẾT THỦ TỤC HÀNH CHÍNH`, `Nguyễn Văn A`, `PHƯỜNG MẪU`, `Người có thẩm quyền (mẫu)`, `00000000-0000-0000-0000-000000000000`.
  - Cùng thân với `identifier: '1.004873'` → chữ chứa `GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN`, qua đúng bộ chọn `certificateFor` mà `issue()` dùng.
- [ ] **Step 3:** `cd app && node --test server/documents.test.js server/designer.test.js`. Kỳ vọng FAIL.
- [ ] **Step 4: Cài.**
  - `renderConfirmation` truyền `preview` cho `topLines`. Giấy thật không đổi: `preview` mặc định `false`.
  - `previewCertificate` gọi `renderConfirmation` với các giá trị của mục «Giấy mẫu», không `signing`, `approvedBy: 'Người có thẩm quyền (mẫu)'`.
  - Tuyến nằm sau `flow-check`, cùng kiểu cấu hình (`designerOnly`, `bodyLimit`, `rateLimit` 20/phút theo `req.user.username`). Kiểm thân bằng `CODE` và cùng luật độ dài với `validateService`, trả `reply.header('Content-Type', 'application/pdf').header('Cache-Control', 'no-store').send(Buffer.from(bytes))`.
  - Tên phường không bao giờ lấy từ thân yêu cầu.
- [ ] **Step 5:** `cd app && npm test && npm run lint`. Kỳ vọng PASS.
- [ ] **Step 6: Commit** `feat: render an unsigned sample certificate for the designer`.

---

### Task 6: Nút «Xem giấy mẫu» trong Xưởng

Mức: standard. Docker: không. Phụ thuộc: T1, T3 (cùng tệp), T5.

**Files:**
- Create: `app/web/app/(main)/thiet-ke/CertificateSample.js`
- Modify: `app/web/lib/workshop.js`, `app/web/lib/workshop.test.js`, `FormParts.js` (khu «Cấp giấy», `:154-160`), `Preview.js` (dưới khung, cạnh `:61`), `globals.css` (nếu cần), `CHANGELOG.md`

**Interfaces:**
- Consumes: `api` (`web/lib/api.js:68`, trả `Blob` khi phản hồi không phải JSON), `checkMessage` (`workshopFlow.js:62`).
- Produces:
  - `certificatePreviewBody(s) -> { name, identifier, 'x:certificateValidityMonths' }`;
  - `<CertificateSample s />`, nút cùng trạng thái, dùng được ở T8.

- [ ] **Step 1: Test hỏng `certificatePreviewBody`.** Chỉ lấy ba khoá, giữ nguyên giá trị (không cắt, không ép kiểu: máy chủ phán). Bản nháp thiếu khoá thì khoá đó là `undefined`.
- [ ] **Step 2:** `cd app && node --test web/lib/workshop.test.js`. Kỳ vọng FAIL; cài; chạy lại PASS.
- [ ] **Step 3:** `CertificateSample.js` (`'use client'`):
  - Nút «Xem giấy mẫu» (Secondary). Khi chạy: «Đang dựng giấy mẫu…», `aria-disabled`.
  - `api('/designer/certificate-preview', { method: 'POST', body, signal })`, có `AbortController` huỷ khi gỡ thành phần.
  - Câu trả lời về thì so `s.identifier` lúc gửi với `latest.current` (một ref theo `s`); khác thì bỏ.
  - Thành công: `URL.createObjectURL`, `window.open(url, '_blank', 'noopener')`, rồi hiện `<a href={url} target="_blank" rel="noopener">Mở giấy mẫu</a>`. URL cũ thu hồi khi dựng giấy mới và khi gỡ thành phần.
  - Lỗi: `checkMessage(e)` trong `.flow-errors` ngay dưới nút.
- [ ] **Step 4:** Đặt `<CertificateSample s={s} />`:
  - trong `FieldList` ngay dưới ô «Giấy có giá trị (tháng)», chỉ khi `certificate`;
  - trong `PreviewColumn` sau dòng «Bản xem trước tĩnh», ngoài `.phone-frame`, chỉ khi `s['x:issuesCertificate'] === true`.
  
  Hai nút cùng tên trên một màn hình rộng: thêm `aria-describedby` trỏ tới câu ngữ cảnh của mỗi chỗ.
- [ ] **Step 5:** `cd app && npm test && npm run lint && npm run build`. Kỳ vọng PASS. CHANGELOG Added: «Mọi thủ tục bật "Cấp giấy" đều cấp được giấy: thủ tục chưa có lời văn riêng dùng giấy kết quả tổng quát ("GIẤY KẾT QUẢ GIẢI QUYẾT THỦ TỤC HÀNH CHÍNH"), chỉ khẳng định đã giải quyết thủ tục theo quyết định của người có thẩm quyền; 1.004873 giữ lời văn cũ. Xưởng có nút "Xem giấy mẫu" mở PDF mẫu chưa ký, ghi rõ "BẢN XEM TRƯỚC", do máy chủ dựng bằng cùng mã của giấy thật (M05 Đợt 3)». Thêm vào Fixed: «Thủ tục bật cấp giấy ngoài 1.004873 không còn kẹt ở bước ký vì thiếu lời văn».
- [ ] **Step 6: Commit** `feat: open the sample certificate from the workshop`.

---

### Task 7: Mô phỏng luồng (`web/lib/flowSim.js`) và bảng ca chung với máy chủ

Mức: most capable (sao chép luật, máy trạng thái). Docker: không. Phụ thuộc: không (song song với T1–T5).

**Files:**
- Modify: `app/server/flow.js` (thêm `decisionTargets`), `app/server/designer.js` (`:153-162`), `app/server/flow.test.js`
- Create: `app/web/lib/flowSim.js`, `app/web/lib/flowSim.test.js`

**Interfaces:**
- Produces: xem Hợp đồng dùng chung (`decisionTargets`, `flowSim.js`).

- [ ] **Step 1: Đo BPMN trước khi tách.** Lệnh dưới in sha256 của `toBpmn` cho bốn thủ tục mẫu; ghi lại kết quả:

  ```bash
  mkdir -p .superpowers && cd app && node --input-type=module -e "import { readFileSync, readdirSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { toBpmn } from './server/designer.js'; for (const f of readdirSync('data/services').filter((f) => f.endsWith('.jsonld'))) console.log(f, createHash('sha256').update(toBpmn(JSON.parse(readFileSync('data/services/' + f, 'utf8')))).digest('hex'))" > ../.superpowers/bpmn-before.txt
  ```

  BPMN đổi một byte là tên triển khai đổi, và lần xuất bản sau triển khai lại (`designer.js:233`).
- [ ] **Step 2: Test hỏng `SIM_CASES` ở `server/flow.test.js`.**
  - Mỗi ca `{ name, flow, xacMinh, issues, routes }`. `routes[ma]` là danh sách `[quyết định, đích]` theo đúng thứ tự `decisionsOf`, gồm cả `xac-minh` khi có nhánh.
  - Test kiểm, với mọi bước của `flowShape(flow, xacMinh).steps` cộng `xac-minh`:
    - `decisionsOf` bằng danh sách quyết định;
    - `decisionTargets(shape, issues)[d](ma)` bằng đích.
  - Ba ca (mã `step()` như `flow.test.js:23`):
    - **mặc định, có nhánh, có cấp giấy** (`DEFAULT`, nhánh `{ vai: 'cong-chuc', so_gio: 8 }`, `issues: true`):
      - `tiep-nhan`: `[['chuyen-tiep','ai-notes']]`;
      - `tham-dinh`: `[['chuyen-tiep','ky'],['tra-ve','tiep-nhan'],['tra-lai','supplement'],['tu-choi','end-rejected'],['xac-minh','xac-minh']]`;
      - `ky`: `[['duyet','issue'],['tra-ve','tham-dinh']]`;
      - `tra-ket-qua`: `[['da-tra','end-approved']]`;
      - `xac-minh`: `[['xong','ky']]`.
    - **mặc định, không nhánh, không cấp giấy:** như trên nhưng `tham-dinh` không có `xac-minh` và `ky` có `['duyet','tra-ket-qua']`.
    - **`SIX`, nhánh gắn `tham-dinh`, không cấp giấy:**
      - `nhan`: `[['chuyen-tiep','ai-notes']]`;
      - `kiem-tra`: `[['chuyen-tiep','tham-dinh'],['tra-ve','nhan'],['tra-lai','supplement'],['tu-choi','end-rejected']]`;
      - `tham-dinh`: `[['chuyen-tiep','trinh-ky'],['tra-ve','kiem-tra'],['tra-lai','supplement'],['tu-choi','end-rejected'],['xac-minh','xac-minh']]`;
      - `trinh-ky`: `[['chuyen-tiep','ky'],['tra-ve','tham-dinh']]`;
      - `ky`: `[['duyet','tra'],['tra-ve','trinh-ky']]`;
      - `tra`: `[['da-tra','end-approved']]`;
      - `xac-minh`: `[['xong','trinh-ky']]`.
  - Chú thích: «same cases as app/web/lib/flowSim.test.js SIM_CASES: change both together».
- [ ] **Step 3:** `cd app && node --test server/flow.test.js`. Kỳ vọng FAIL (`decisionTargets` chưa có).
- [ ] **Step 4: Tách.**
  - Chuyển `after`, `forward`, `targets` từ `toBpmn` sang `export function decisionTargets(shape, issues)` trong `flow.js`. `toBpmn` dùng `const targets = decisionTargets(shape, issues)`.
  - `toBpmn` vẫn cần `after` cho `wasIssued` (`designer.js:210`) và `forward` cho `toFirstStep` (`designer.js:182`): giữ hai hàm nhỏ đó tại chỗ, hoặc export kèm. Không đổi chuỗi XML nào.
- [ ] **Step 5:** Chạy lại lệnh Step 1 vào `../.superpowers/bpmn-after.txt`, rồi `diff ../.superpowers/bpmn-before.txt ../.superpowers/bpmn-after.txt`. Kỳ vọng không có khác biệt. Sau đó `cd app && npm test`, kỳ vọng PASS.
- [ ] **Step 6: Commit** `refactor: export the decision targets of a flow`.
- [ ] **Step 7: Test hỏng `flowSim.test.js`.**
  - **Bảng chung:** cùng `SIM_CASES` (chép nguyên văn), kiểm bằng bản sao `flowShape`/`decisionsOf`/`decisionTargets` của `flowSim.js`.
  - **`start` từ chối**, `state.problem` là:
    - `[]`, không có `x:flow`: `Bản nháp chưa có luồng xử lý; lưu nháp để có luồng mặc định`;
    - bước `null`: `Bước 2 chưa hợp lệ; sửa ở cột Thủ tục`;
    - mã trùng: `Hai bước cùng mã "a"; sửa ở cột Thủ tục`;
    - không có `lanh-dao`: `Luồng chưa có bước Lãnh đạo ký duyệt nên không chạy thử được`.
    
    Những trạng thái này có `options(state)` rỗng.
  - **Một lượt đầy đủ** trên ca mặc định có nhánh và cấp giấy (giờ 2/4/2, nhánh 8):
    1. `tiep-nhan` `chuyen-tiep` 2 → `tham-dinh` (bỏ qua `ai-notes`);
    2. `tra-lai` 1 → `supplement` với `options` `['bo-sung']`; `bo-sung` → về `tham-dinh`, giờ của người dân không tính;
    3. `xac-minh` 3 → bước `xac-minh`, `options` `['xong']`;
    4. `xong` 8 → `ky`;
    5. `duyet` 2 → `issue`, `options` `['tiep-tuc']`;
    6. `tiep-tuc` → `tra-ket-qua`;
    7. `da-tra` 0 → kết thúc.
    
    `summary`:
    - `outcome` `'approved'`, `text` `Đã trả kết quả`;
    - `usedHours` 16 (2 + 1 + 3 + 8 + 2 + 0);
    - `caseHours` 16: tổng `so_gio` 8 cộng giờ nhánh 8 một lần (`addBranchHours`, `server/deadlines.js:48`);
    - `summary(state, { limitHours: 24 }).limitHours` là 24, và `summary(state).limitHours` là `null`.
    
    `log` có 6 dòng thao tác của cán bộ (không có `bo-sung`, `tiep-tuc`), mỗi dòng `{ ma, ten, vai, decision, hours, over }`.
  - **Từ chối:** `tu-choi` → `outcome` `'rejected'`, `text` `Bị từ chối`.
  - **Quá giờ bước:** giờ 5 ở bước 4 giờ → `over: true`.
  - **Chặn đầu vào sai:** giờ `0.3`, `-1` hay quyết định không có trong `options` trả trạng thái cũ kèm `problem` (`Giờ đã dùng phải là số không âm, bội của 0,5`, `Quyết định này không có ở bước hiện tại`).
  - **Trần lượt đi:** sau 200 lượt, `problem` là `Đã đi quá 200 lượt; chạy lại từ đầu` và không nhận thêm.
  - **Đích rỗng:** luồng đỏ mà bước đầu là bước `lanh-dao` duy nhất (`[lanh-dao, cong-chuc, mot-cua]`) vẫn qua `start`; `tra-ve` ở bước 1 có đích `null` (`previousStep`). Mọi đích `null` hay `undefined` đặt `problem` `Luồng không đi tiếp được từ bước này`, `outcome` `'stuck'`, `options` rỗng, và không bao giờ `'approved'`.
  - **`outcomeLine(summary, passed)`:** `passed` false hay `null` → `tone` `'warn'`, chữ có `chỉ để xem, luồng chưa xuất bản được`; chỉ `passed === true` và `outcome` `'approved'` mới `'ok'`.
  - **`sampleValues(form, fileFields)`:**
    - `holderName` → `Nguyễn Văn A`, `holderBirthDate` → `1990-01-01`;
    - `string` → `Giá trị mẫu`, `long` → `1`, `date` → `1990-01-01`, `enum` → phương án đầu, hoặc `''` khi chưa có;
    - trường có `id` trong `fileFields` → `tep-mau.pdf` (`fieldsAsForm` đã đổi kiểu `file` thành `string`, nên chỉ `fileFields` phân biệt được).
  - **`runKey(draft)`** đổi khi `x:flow`, `x:xacMinh` hay `x:issuesCertificate` đổi, và không đổi khi tên thủ tục đổi.
- [ ] **Step 8:** `cd app && node --test web/lib/flowSim.test.js`. Kỳ vọng FAIL; cài `flowSim.js`:
  - ba hàm sao chép kèm chú thích «change both together»;
  - `ai-notes` → `firstClerkStep`;
  - `supplement` nhớ bước đã hỏi (cổng `gwResubmit` của BPMN cũng đưa về đúng bước đó, `designer.js:194-196`);
  - `issue` → bước ngay sau bước ký;
  - `end-approved`/`end-rejected` → kết cục.
  
  Chạy lại: PASS.
- [ ] **Step 9:** `cd app && npm test && npm run lint`. Kỳ vọng PASS.
- [ ] **Step 10: Commit** `feat: simulate a case through a draft flow in the browser`.

---

### Task 8: Bảng chạy thử trong Xưởng

Mức: most capable (tab thứ tư, vùng trải rộng, tiêu điểm). Docker: không. Phụ thuộc: T1, T6, T7.

**Files:**
- Create: `app/web/app/(main)/thiet-ke/TryRun.js`
- Modify: `Workshop.js` (`COLUMNS` `:24-28`, `Workshop` `:49-104`), `WorkshopFooter.js` (`:104`), `page.js`, `globals.css`, `CHANGELOG.md`

**Interfaces:**
- Consumes: T7 (`flowSim.js`), T6 `<CertificateSample s />`, `fieldsAsForm` (`workshop.js:54`), `<Fields>` (`components/Fields.js`), `ROLES`.
- Produces:
  - `<TryRun s check gate onClose />`, trong đó `check` là kết quả `flow-check` của đúng bản nháp (`checked` ở `page.js:112`, không gọi lại) và `gate` là `gateState` của trang;
  - `<Workshop … trying tryRun />`;
  - `<WorkshopFooter … trying openTry />`.

- [ ] **Step 1:** `page.js`:
  - thêm `const [trying, setTrying] = useState(false)`, tách khỏi `reading`, vì `readerFor`, câu hỏi bỏ thay đổi và `Workshop` đều đọc `reading`;
  - mở chạy thử khi `reading === null`; mở khung đọc (`openReader`) thì đóng chạy thử;
  - `close()` và `edit(row)` đặt `setTrying(false)`.
  
  Truyền `trying` và `tryRun={trying && <TryRun s={s} check={checked} gate={gate} onClose={…} />}` cho `Workshop`.
- [ ] **Step 2:** `Workshop.js`:
  - từ 1024px, `data-trying` trên `.workshop` ẩn ba cột (cùng biểu thức `hidden` với `reading`, `Workshop.js:91-92`) và vẽ `<div className="workshop-try">`;
  - dưới 1024px thêm `{ id: 'chay-thu', label: 'Chạy thử' }` vào danh sách tab chỉ khi `trying`: panel `ws-panel-chay-thu` có `role="tabpanel"`, ←/→ đi qua bốn tab, mở thì `setTab('chay-thu')`, đóng thì về `thu-tuc`;
  - `useEffect` theo `wide` (`:66-70`) tính cả panel mới.
- [ ] **Step 3:** `WorkshopFooter.js`: nút «Chạy thử» (Secondary, `id="d-try"`) ngay sau «Lưu nháp», chỉ khi `reading === null`, cùng `{...off}` và `idle(...)`. Đóng bảng thì tiêu điểm về `#d-try`.
- [ ] **Step 4:** `TryRun.js` theo T1 Step 5:
  - Trạng thái `useState(() => start(s))`, lập lại khi `runKey(s)` đổi; khi đó dòng `role="status"` nói `Luồng đã đổi; chạy thử bắt đầu lại từ bước đầu.` Còn `summary(state, { limitHours: check?.limitHours ?? null })` thì tính mỗi lần vẽ.
  - Biểu mẫu: `<Fields fields={form} fileFields={[]} values setValues />`, với `values` khởi tạo bằng `sampleValues(form, fileFields)` (cả hai lấy từ `fieldsAsForm(s['x:fields'])`). `fileFields={[]}` làm ô tệp thành ô chữ điền `tep-mau.pdf`, nên `uploadFile` không bao giờ được gọi và không sửa `components/Fields.js`.
  - Nhãn quyết định từ `DECISION_TEXT`. Ô «Giờ đã dùng» khởi tạo bằng `so_gio` của bước (`step="0.5"`), «Dùng hết giờ» đặt lại giá trị đó.
  - Ở bước `issue`: hiện `<CertificateSample s={s} />` và «Tiếp tục».
  - Dải lỗi: `shownFlowErrors(check?.errors)` khi `gate.tone !== 'ok'`.
  - Kết cục qua `outcomeLine(summary(state), gate.tone === 'ok')`.
  - Không có `x:flow` hay `state.problem` thì chỉ hiện câu `problem`.
  - Không gọi API ghi nào.
- [ ] **Step 5:** CSS `.workshop[data-trying]`, `.workshop-try`, `.try-log` theo T1; không cuộn ngang ở 390px. Chạy `DESIGN.md` mục 13 trên mã.
- [ ] **Step 6:** `cd app && npm test && npm run lint && npm run build`. Kỳ vọng PASS. CHANGELOG Added: «Xưởng: "Chạy thử" một hồ sơ mẫu qua luồng đang dựng, hoàn toàn trong trình duyệt (không tạo hồ sơ, không gọi Flowable): điền tờ khai mẫu, đi từng bước theo vai với các quyết định của luồng thật, thấy giờ đã dùng so với hạn, kết cục và giấy mẫu; luồng chưa qua rào chắn vẫn chạy được nhưng không bao giờ báo thành công (M05 Đợt 3)».
- [ ] **Step 7: Commit** `feat: add the trial run panel to the workshop`.

---

### Task 9: Tài liệu

Mức: cheap. Docker: không. Phụ thuộc: T3, T6, T8.

**Files:**
- Modify: `README.md` («Hạn chế đã biết», mục «Xưởng ba cột…»), `docs/architecture.md` (mục «Xưởng ba cột», `:211-229`; dòng `decisionsOf` `:150`), `docs/guides/them-quy-trinh.md` (Bước 4 `:102`, Bước 5 `:115`, Bước 7 `:139`, «Giới hạn» `:168`), `CHANGELOG.md` (gọt lại)

- [ ] **Step 1:** `docs/architecture.md`, thêm ba đoạn:
  - **Trình sửa luồng:** `flowOps.js`, mã bước sinh một lần, nhánh về mặc định, luật máy chủ không đổi.
  - **Giấy tổng quát và giấy mẫu:** `certificateFor`, `POST /api/designer/certificate-preview` (quyền, giới hạn, không ghi sổ, không OpenBao).
  - **Chạy thử:** `flowSim.js`, bảng `SIM_CASES` hai phía, `decisionTargets`.
  
  Dòng `:150` nhắc `decisionTargets` trong `flow.js`.
- [ ] **Step 2:** `them-quy-trinh.md`:
  - Bước 5: thêm, xoá, kéo, ↑ ↓, đổi tên và vai, hoàn tác; mã bước không đổi khi đổi tên.
  - Bước 4: «Xem giấy mẫu».
  - Bước 7: «Chạy thử».
  - «Giới hạn»: chạy thử là mô phỏng; giấy tổng quát; giá trị trường không lên giấy.
  
  Mọi tên nút đúng chữ trên giao diện.
- [ ] **Step 3:** README «Hạn chế đã biết», mục Xưởng:
  - chạy thử chỉ mô phỏng trong trình duyệt (không Flowable, không ký, giờ trừu tượng, không lịch làm việc);
  - giấy tổng quát chỉ nói «đã giải quyết thủ tục», lời văn riêng phải thêm vào mã;
  - giấy chỉ in họ tên và ngày sinh người được cấp (D10);
  - bước mới luôn mang mã `buoc-moi…`.
- [ ] **Step 4:** Đọc lại `CHANGELOG.md` `[Unreleased]` của T3, T6, T8; gộp câu trùng. Không cần ADR mới (không có công nghệ mới). `COPYRIGHT.md` không đổi.
- [ ] **Step 5:** `uvx reuse lint`. Kỳ vọng PASS.
- [ ] **Step 6: Commit** `docs: describe the flow editor, the generic certificate and the trial run`.

---

### Task 10: `e2e.sh` cho giấy mẫu

Mức: standard. Docker: có (stack `hcm`). Phụ thuộc: T5 (nên chạy sau T8 để ảnh app có đủ tính năng).

**Files:**
- Modify: `scripts/e2e.sh` (khối mới ngay sau dòng `check "reading: the copy is published"`, trước khối khách «Guest accounts»)

- [ ] **Step 1:** Khối giấy mẫu. Lấy PDF bằng `curl -s -o "$pdf" -w '%{http_code}' -X POST -H "Authorization: Bearer $(token quantri)" -H 'Content-Type: application/json' -d …  "$APP/designer/certificate-preview"` với `pdf=$(mktemp)`: hàm `code` sẵn có đã có `-o /dev/null` nên không giữ được thân; mã lỗi thì dùng `code` (`e2e.sh:38`).
  - `POST /designer/certificate-preview` của `quantri` với `{"name":"Chứng thực bản sao từ bản chính","identifier":"2.000815","x:certificateValidityMonths":6}` → 200, và `head -c 5` của tệp là `%PDF-`;
  - có `pdftotext` thì chữ chứa `BẢN XEM TRƯỚC – KHÔNG PHẢI GIẤY THẬT` và `GIẤY KẾT QUẢ GIẢI QUYẾT THỦ TỤC HÀNH CHÍNH`; không có thì in `ok   certificate preview: text check skipped, pdftotext is not installed` (như mẫu `e2e.sh:93`);
  - `identifier` `1.004873` → chữ chứa `GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN`;
  - tháng `0` → 400; `dan.an` → 403.
  
  Không dòng nào ở khối này cần OpenBao (tuyến không ký), nên không cần điều kiện PKI. Kiểm cấp giấy tổng quát thật (cần ký) không thêm ở đợt này; `issuing.test.js` phủ nó.
- [ ] **Step 2:** `bash -n scripts/e2e.sh`. Kỳ vọng không lỗi cú pháp.
- [ ] **Step 3:** `docker compose --env-file .env.hcm up -d --build app` rồi `ENV_FILE=.env.hcm ./scripts/e2e.sh`. Kỳ vọng mọi dòng `ok`, mã thoát 0. Chạy lại lần hai cũng đạt.
- [ ] **Step 4: Commit** `test: cover the sample certificate route end to end`.

---

### Task 11: Kiểm trong trình duyệt thật ở 1280 và 390 px (chỉ báo cáo)

Mức: standard. Docker: có (stack `hcm`). Phụ thuộc: T8, T10 (bản sao `e2e.doc-doc`).

**Files:** không có. Tác vụ này **không sửa mã**: ghi lỗi tìm thấy (bước, khung nhìn, cách tái hiện) vào báo cáo cuối để người điều phối giao tác vụ `fix:` riêng.

- [ ] **Step 1:** `quantri`, `/thiet-ke`, mở `e2e.doc-doc`, ở 1280 px:
  - hàng bước dọc, kéo bằng tay cầm (chuột) đổi chỗ;
  - ↑ ở hàng đầu chuyển tiêu điểm sang ↓;
  - xoá thì tiêu điểm vào tên hàng kế tiếp;
  - thêm bước đến 12 thì nút tắt kèm lý do;
  - đổi vai Một cửa lên đầu làm đỏ cột giữa và chân trang trong khoảng 300 ms, lỗi nằm dưới đúng hàng;
  - hoàn tác trả lại; đổi tên sau đó thì «Hoàn tác» biến mất;
  - trình đọc màn hình (hoặc cây trợ năng) nghe `.flow-said` đúng một lần mỗi thao tác.
- [ ] **Step 2:** Nhánh: bật nhánh gắn bước Công chức, xoá bước đó. Thấy câu nhánh về mặc định, `BranchRow` ghi «mặc định», hoàn tác trả lại bước gắn.
- [ ] **Step 3:** Bật «Cấp giấy» (không lưu), bấm «Xem giấy mẫu» ở khu Cấp giấy và ở cột Xem trước:
  - PDF mở tab mới, có «BẢN XEM TRƯỚC» và lời văn tổng quát;
  - chặn cửa sổ bật lên thì liên kết «Mở giấy mẫu» vẫn mở được;
  - xoá tên thủ tục thì lỗi hiện ngay dưới nút.
  
  Bỏ «Cấp giấy» trước khi rời, hoặc chọn «Bỏ thay đổi».
- [ ] **Step 4:** «Chạy thử»:
  - vùng trải rộng, dòng cố định, tờ khai điền sẵn;
  - đi hết một lượt có trả lại bổ sung và xác minh;
  - thấy tổng giờ, kết cục và giấy mẫu ở bước cấp giấy;
  - luồng đỏ thì dải lỗi hiện và kết cục không xanh;
  - DevTools Network không có yêu cầu ghi nào ngoài `flow-check` và `certificate-preview`;
  - đóng thì tiêu điểm về «Chạy thử».
- [ ] **Step 5:** Ở 390 px:
  - không cuộn ngang;
  - hàng bước xuống dòng gọn, vùng chạm 44px;
  - kéo bằng cảm ứng (DevTools giả lập chạm);
  - tab thứ tư «Chạy thử» chỉ có khi mở, ←/→ đi qua bốn tab;
  - sửa luồng ở tab Thủ tục trong lúc chạy thử thì lượt chạy bắt đầu lại và nói rõ;
  - chân trang không che ô có tiêu điểm.
- [ ] **Step 6:** Ghi kết quả từng bước vào báo cáo cuối (đạt / không đạt kèm cách tái hiện). Không tạo tệp báo cáo.

---

## Bảng phủ spec

| Mục spec | Tác vụ (test) |
|---|---|
| 1 Tiêu chí 1 (kéo thả, ↑ ↓ Xoá, thêm, đổi tên và vai, không tự sửa, báo đỏ, hoàn tác) | T1, T2 (`flowOps.test.js`), T3, T11 |
| 1 Tiêu chí 2 (mã sinh từ tên, không đổi khi đổi tên, nhánh về mặc định) | T2 (`STEP_CODE_CASES`, `withFlow`), T3 |
| 1 Tiêu chí 3 (giấy tổng quát, 1.004873 giữ nguyên) | T4 (`issuing.test.js`) |
| 1 Tiêu chí 4 («Xem giấy mẫu», PDF chưa ký «BẢN XEM TRƯỚC») | T5 (`designer.test.js`, `documents.test.js`), T6, T10, T11 |
| 1 Tiêu chí 5 (chạy thử trong trình duyệt, không API ghi) | T7, T8, T11 (Network) |
| 1 Tiêu chí 6 (luật quyết định khớp máy chủ, bảng ca chung) | T7 (`SIM_CASES` ở `flow.test.js` và `flowSim.test.js`) |
| 2 D1 (SortableJS sẵn có, không thêm gói) | T3 |
| 2 D2 (danh sách dọc) | T1, T3 |
| 2 D3 (cho kéo, `flow-check` báo đỏ) | T3, T11 |
| 2 D4 (mã bước) | T2 |
| 2 D5 (hoàn tác một bước, vùng thông báo) | T1, T2, T3 |
| 2 D6 (lời văn tổng quát, không thêm khoá gói) | T4 |
| 2 D7 (tuyến giấy mẫu) | T5 |
| 2 D8 (không chạy thử Flowable) | T7, T8 (không API ghi) |
| 2 D9 (giờ trừu tượng) | T7, T8 |
| 2 D10 (chỉ họ tên, ngày sinh lên giấy) | T4, T9 (README) |
| 3 Trình sửa luồng (`flowOps`, nhánh, `FlowList`, luật tên 80 ký tự và `${`/`#{`, luật máy chủ không đổi) | T1, T2 (`STEP_NAME_CASES`), T3 |
| 4 Giấy tổng quát (`issuing`, `documents` `preview`, tuyến, nút web) | T4, T5, T6 |
| 5 Chạy thử (`flowSim`, đi theo vai, `TryRun`, biểu mẫu mẫu, luồng sai) | T7, T8 |
| 6 Ngoài phạm vi | Global Constraints (luật máy chủ không đổi, không thêm khoá gói), T8 (không API ghi) |
| 7 Rủi ro (sao chép lệch, cảm ứng, lời văn chung) | T7 (bảng ca chung), T3 (↑ ↓), T9 (README) |

## Vấn đề spec (ghi lại, không sửa spec)

1. Mục 3 nói `withBranchStep` (Đợt 2) cập nhật nhánh. Thật ra hàm đó chỉ tô đỏ dòng ngân sách giờ (`workshopFlow.js:80-87`), còn `branchChoice` (`:34-43`) cố ý giữ bước gắn cũ. Kế hoạch đặt việc đưa nhánh về mặc định ở hàm mới `withFlow`, chỉ khi một thao tác của trình sửa làm bước gắn hết hợp lệ; nhánh đã cũ từ trước giữ hành vi Đợt 2.
2. `targets` không nằm ở `flow.js` mà là closure trong `toBpmn` (`designer.js:153-162`), nên test máy chủ không so được. Kế hoạch thêm commit `refactor:` tách `decisionTargets`, có kiểm BPMN không đổi byte nào.
3. D1 «thêm `direction`» không cần, vì D2 chọn danh sách dọc, là mặc định của SortableJS. `useSortable` và `Order` hiện chưa export (`FormParts.js:38,58`).
4. D4: bước mới luôn tên «Bước mới» nên mã luôn là `buoc-moi`, `buoc-moi-2`, … và không bao giờ theo tên đổi sau.
5. D7 / mục 4 nói «tên phường lấy từ `instance().place`», nhưng `place` là tỉnh/thành («TP. Hồ Chí Minh», `instance.js:30`); instance không có phường. Kế hoạch dùng «Phường mẫu». D7 cũng không định mã giấy (QR, «Mã giấy») và dòng người duyệt; kế hoạch chốt ở mục «Giấy mẫu».
6. Lời văn tổng quát D6 lặp lại phường, họ tên, ngày sinh mà `renderConfirmation` đã in ngay trên nó («Ủy ban nhân dân … xác nhận:», «Họ và tên:», «Ngày sinh:», `documents.js:118-121`). Kế hoạch giữ nguyên văn vì D6 ràng buộc.
7. «Thu hồi URL khi đóng» không làm được: `window.open(…, 'noopener')` trả `null`, nên không biết tab đã đóng. Kế hoạch thu hồi khi dựng giấy mới hoặc khi gỡ thành phần.
8. Bản nháp mới chưa có `x:flow` cho tới khi lưu (`page.js:140-141,185-188`), nên trình sửa luồng và chạy thử đều chưa dùng được trên bản nháp chưa lưu lần nào. Spec không nói; kế hoạch giữ câu «Lưu nháp để có…».
9. D9 nói nút «Dùng hết giờ» hoặc «Xong sớm», mục 5 nói ô «Giờ đã dùng» bội 0,5. Kế hoạch dùng ô điền sẵn `so_gio` cùng nút «Dùng hết giờ»; nhập số nhỏ hơn là xong sớm, không có nút «Xong sớm» riêng.
10. Danh sách quyết định ở mục 5 thiếu `xong` (quyết định duy nhất của bước `xac-minh`, `flow.js:65`), và không nói bước bổ sung của người dân hay bước cấp giấy đi thế nào. Kế hoạch thêm hai thao tác chỉ có ở mô phỏng (`bo-sung`, `tiep-tuc`).
11. «Tổng so với hạn từ `flow-check`» chưa đủ. Hạn của hồ sơ thật là tổng `so_gio` các bước (`initialDeadline`, `deadlines.js:29-30`) cộng giờ nhánh một lần khi xác minh, và thời gian người dân bổ sung không tính; `limitHours` của `flow-check` là thời hạn luật. Kế hoạch hiện cả hai.
12. «Vùng thông báo duy nhất» (D5, mục 5) trái với `DESIGN.md:413`, vốn nói dòng rào chắn là vùng live duy nhất của Xưởng. T1 sửa câu đó trước.
13. «Cùng luật máy chủ» cho tên bước: `nameProblem` sẵn có (`reader.js:368`) dùng `cleaned()` nên chặt hơn `stepErrors` (`layers.js:263`), ví dụ `$​{` bị web báo nhưng máy chủ nhận. Kế hoạch viết `stepNameProblem` khớp đúng `stepErrors`, có bảng ca chung.
14. Mục 5 nói luồng sai «vẫn chạy được». Kế hoạch giữ điều đó cho luồng đỏ về luật, nhưng `start` từ chối, có nói lý do, bốn loại luồng không mô phỏng được: luồng rỗng, bước không phải bản ghi, mã rỗng hay trùng, và luồng không có bước `lanh-dao`. Với luồng không có `lanh-dao`, `flowShape` coi mọi bước là sau bước ký nên sẽ «đã trả kết quả» ngay ở bước đầu. Đích rỗng giữa chừng dừng ở `stuck`, không bao giờ thành công.
