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
# Gửi ảnh giấy tờ vào Hỏi đáp: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người dân gửi một hay nhiều ảnh giấy tờ, kèm lời nhắn, thẳng vào `/hoi-dap`. Trợ lý đọc ảnh, kiểm (tờ khai, lệch giữa giấy, địa danh cũ), đề nghị thủ tục, đưa câu gợi ý, rồi giấy đã xác nhận đi vào phiếu chuẩn bị.

**Architecture:** Mỗi tệp đi riêng qua `POST /public/papers/read`. Tesseract lấy dòng và toạ độ. Khi `PAPER_PROVIDER=anthropic`, Claude nhận ảnh cùng các dòng và trả bản đọc; máy chủ kiểm từng giá trị với dòng OCR. Đường dự phòng là `paperReader.js` hiện có. Sau đó trình duyệt gửi các bản đọc (không gửi ảnh) tới `POST /public/papers/reply`. Máy chủ chạy các phép kiểm thuần (`paperChecks.js`), dựng khối, và chỉ để mô hình viết lời dẫn cùng câu gợi ý.

**Tech Stack:** Node 22, Fastify, `@anthropic-ai/sdk` (đã có), Tesseract (dịch vụ `ocr`), Next.js (`app/web`), `node:test`.

**Spec:** `docs/design/2026-11-16-chat-anh-giay-to-design.md`

## Global Constraints

- Không thêm, bỏ hay nâng phụ thuộc nào. Cần thêm thì dừng lại và hỏi.
- Biến mới: `PAPER_PROVIDER` (`local` mặc định, hoặc `anthropic`) và `PAPER_MAX_FILES` (mặc định `4`). Thêm cả hai vào `.env.example`, `scripts/init-env.sh` và bảng cấu hình của README.
- Ảnh, chữ OCR và giá trị đọc được không ghi đĩa, không vào SeaweedFS, không vào nhật ký, `usage_events` hay RAG. Nhật ký chỉ ghi loại giấy, số trường, số trường đã kiểm, nhà cung cấp (`anthropic` hoặc `local`) và thời gian xử lý.
- Lỗi Anthropic chỉ log lớp lỗi và mã trạng thái, rồi chuyển sang đường `local`; người dân không thấy lỗi. Client không tự thử lại.
- Website không ghi tên mô hình. Dòng riêng tư khi `paperCloud` đúng: `Ảnh được gửi tới dịch vụ AI để đọc và không được lưu lại.` Khi sai, giữ câu hiện có của `/doc-giay`.
- Khung đỏ chỉ lấy từ toạ độ dòng của Tesseract, không bao giờ từ mô hình.
- Mô hình không được đặt `docType`, `id` trường, mã dòng hay mã thủ tục ngoài danh sách máy chủ đưa.
- Lời dẫn của lượt có ảnh không được chứa số tiền hay số điều luật.
- Mọi tệp mới mang header Apache-2.0 của CLAUDE.md. Giao diện theo `DESIGN.md`; sửa `DESIGN.md` trước khi sửa code giao diện.
- Trước mỗi commit: `cd app && npm test`, `cd app && npm run lint`, `uvx reuse lint`.
- Ghi thay đổi người dùng thấy được vào mục `[Unreleased]` của `CHANGELOG.md`, trong cùng commit.

## Review Focus

1. **Một tệp hỏng giữa lượt** (ảnh quá 10 MB, HEIC, 503): tệp đó có thẻ báo lỗi bằng tiếng Việt, các tệp khác vẫn được đọc, phần trả lời vẫn chạy trên những gì đọc được. Test ở Task 8 (`readAll`).
2. **Mô hình trả dữ liệu ngoài danh mục** (`docType`, `id` hay mã dòng lạ, giá trị rỗng, JSON hỏng): trường lạ bị bỏ, lượt đọc không sập. JSON hỏng thì chuyển sang đường `local`. Test ở Task 3.
3. **Bản đọc `paper` không có trường nào:** câu trả lời nói chưa đọc được thông tin và đề nghị chụp lại, không bao giờ nói giấy đã đầy đủ. Test ở Task 6.
4. **Tờ khai điền đủ và đúng dạng:** không có cảnh báo giả. Ngược lại, một ô bắt buộc còn trống luôn sinh cảnh báo `missing`. Test ở Task 5.
5. **Hết trần `ANTHROPIC_DAILY_CALLS` giữa buổi demo:** lượt đọc lặng lẽ chuyển sang `local` và vẫn trả bản đọc. Test ở Task 1 và Task 4.

---

### Task 1: Chọn nhà cung cấp đọc ảnh, ADR 0031

**Files:**
- Modify: `app/server/llmAnthropic.js`, `app/server/agent.js`, `app/server/routes/public.js` (`GET /public/assistant`)
- Modify: `.env.example`, `scripts/init-env.sh`, `README.md` (cấu hình, giới hạn đã biết), `CHANGELOG.md`
- Create: `docs/adr/0031-doc-giay-bang-mo-hinh-thi-giac.md`; Modify: `docs/adr/0030-claude-tuy-chon.md` (mục "Phạm vi hẹp" trỏ sang 0031)
- Test: `app/server/agent.test.js`, `app/server/llmAnthropic.test.js`, `app/server/routes/public.test.js` (hoặc tệp test đang phủ `/public/assistant`)

**Interfaces:**
- Produces: `anthropicChat(messages, tools, { client, model, toolChoice })`. Khi có `toolChoice` (tên công cụ) thì gửi `tool_choice: { type: 'tool', name: toolChoice }`. Nội dung dạng mảng (khối ảnh) đi nguyên vẹn.
- Produces: `paperProvider(): 'anthropic' | 'local'` trong `agent.js`. Trả `'anthropic'` chỉ khi `PAPER_PROVIDER=anthropic` và có `ANTHROPIC_API_KEY`; đọc biến ở mỗi lần gọi.
- Produces: `visionChat(messages, tools, { toolName }): Promise<message | null>` trong `agent.js`. Trả `null` khi `paperProvider()` là `'local'`, khi `takeCall()` hết lượt, hoặc khi Claude lỗi hay quá 20 s. Không chạy `redact`. Dùng chung bộ đếm ngày với `chat()`.
- Produces: `GET /public/assistant` trả thêm `paperCloud: boolean` (bằng `paperProvider() === 'anthropic'`) và `paperMaxFiles: number`.

- [ ] **Step 1: Viết test hỏng.** `agent.test.js`:
  - `visionChat returns null when PAPER_PROVIDER is local`;
  - `visionChat returns null without a key`;
  - `visionChat returns null when the daily calls are used up`: đặt `ANTHROPIC_DAILY_CALLS=0`, client giả không được gọi;
  - `visionChat returns null when Claude throws`: client giả ném `Object.assign(new Error('x'), { status: 529 })`;
  - `visionChat forces the tool`: client giả ghi lại request, kiểm `request.tool_choice` sâu bằng `{ type: 'tool', name: 'paper_read' }`, và kiểm khối `{ type: 'image' }` đi nguyên vẹn.
  Test `/public/assistant`: có `paperCloud === false` và `paperMaxFiles === 4` khi không đặt biến.
- [ ] **Step 2: Chạy để thấy hỏng.** `cd app && node --test server/agent.test.js server/llmAnthropic.test.js`. Mong đợi: FAIL, `visionChat is not a function`.
- [ ] **Step 3: Cài đặt** theo Interfaces. Dùng lại `client`, `takeCall()` và cách log lỗi của `chat()`.
- [ ] **Step 4: Viết ADR 0031** theo design mục 6.1. ADR gồm:
  - bối cảnh (ADR 0030 giữ đọc giấy ở máy nội bộ);
  - quyết định (`PAPER_PROVIDER`, cách kết hợp B, đường dự phòng);
  - hệ quả (ảnh có số giấy tờ ra nước ngoài khi bật, `redact()` không áp được lên ảnh, đơn vị bật tự chịu trách nhiệm, bản cài sạch vẫn chạy nội bộ);
  - mục "Kết quả đánh giá" để trống, Task 10 điền vào.
  Sửa `.env.example`, `init-env.sh`, README, CHANGELOG.
- [ ] **Step 5: Chạy lại.** `cd app && npm test && npm run lint` cùng `uvx reuse lint`. Mong đợi: PASS.
- [ ] **Step 6: Commit** `feat: choose the paper reading provider with PAPER_PROVIDER`

### Task 2: OCR không chặn ảnh không có chữ

**Files:** Modify `app/server/ocr.js`; Test `app/server/ocr.test.js`

**Interfaces:**
- Produces: `readPages(buf, type, { maxPages, signal, fetch, allowBlank = false })`. Khi `allowBlank` đúng, trang không có dòng nào được trả về với `lines: []`, không ném `422 BLANK`. Mọi hành vi khác giữ nguyên.

- [ ] **Step 1:** Test `readPages with allowBlank returns pages without lines`: dịch vụ giả trả `{ pages: [{ width: 800, height: 1000, lines: [] }] }`, kiểm `result.pages[0].lines` sâu bằng `[]`. Giữ test hiện có cho đường mặc định vẫn ném 422.
- [ ] **Step 2:** `cd app && node --test server/ocr.test.js`. Mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy lại. Mong đợi: PASS.
- [ ] **Step 5:** Commit `feat: let the OCR call return blank pages when asked`

### Task 3: Danh mục giấy có tờ khai, và đọc bằng mô hình thị giác

**Files:**
- Create: `app/server/paperCatalog.js`, `app/server/paperVision.js`
- Test: `app/server/paperCatalog.test.js`, `app/server/paperVision.test.js`

**Interfaces:**
- Consumes: `visionChat` (Task 1); `norm`, `numberLines` từ `paperReader.js`; `toolArgs` từ `agent.js`; `redact` từ `redact.js`.
- Produces: `paperCatalog(docTypes, services, formCodes): DocType[]`. Kết quả là `docTypes` cộng thêm, với mỗi thủ tục có mã trong `formCodes` (tên tệp trong `app/data/forms/`, bỏ `.json`), một mục:
  - `{ code: 'to-khai-<mã>', name: 'Tờ khai ' + <tên thủ tục>, form: '<mã>', fields }`;
  - `fields` lấy từ `x:fields`: `{ id, label, type, required }`.
- Produces: `VISION_TOOL(docTypes, lineIds)`, công cụ tên `paper_read`, tham số:
  - `kind` thuộc `['paper', 'not-paper', 'unreadable']`;
  - `docType` thuộc mã của danh mục;
  - `summary`: chuỗi;
  - `fields`: mảng `{ id (enum mọi id trường), value, line? (enum lineIds) }`.
- Produces: `checkReading(result, { lines, docTypes }): Reading`. Kiểu `Reading` là `{ kind, docType?, name?, summary?, fields?: [{ id, label, value, checked, lineId?, page?, box? }] }`.
  - `checked` đúng chỉ khi có `line`, dòng đó tồn tại, và `norm(dòng)` chứa `norm(value)`. Khi đó trường có thêm `lineId`, `page`, `box`.
  - Trường có `id` không thuộc loại giấy, giá trị rỗng, hoặc trùng `id` thì bị bỏ.
  - Giá trị dài hơn 200 ký tự bị cắt về 200 và mang `checked: false`.
  - `summary` đi qua `redact()`.
  - `kind: 'paper'` mà `docType` không thuộc danh mục thì thành `{ kind: 'not-paper' }`.
- Produces: `readWithVision({ buf, type, pages, docTypes, chat = visionChat }): Promise<Reading | null>`.
  - Ảnh JPEG, PNG, WebP được gửi dưới dạng khối `{ type: 'image', source: { type: 'base64', media_type, data } }`.
  - PDF được gửi bằng các `preview` JPEG của từng trang.
  - Lời nhắc hệ thống gồm danh mục (như `paperReader.js`) và các quy tắc: không đoán; giá trị chép đúng như trên giấy; có dòng OCR khớp thì nêu `line`; ảnh không phải giấy tờ thì `not-paper`; là giấy mà không đọc được thì `unreadable`; `summary` một câu, không chứa số giấy tờ.
  - Trả `null` khi `chat` trả `null` hoặc `toolArgs` ném lỗi.

- [ ] **Step 1: Viết test hỏng.**
  - `paperCatalog adds the 1.004873 form with its required fields`: dùng dịch vụ thật trong `app/data/services/1.004873.jsonld`, kiểm `holderName.required === true`.
  - `checkReading boxes a value found on its line`.
  - `checkReading keeps a handwritten value without a line as unchecked`.
  - `checkReading drops unknown field ids and duplicates`.
  - `checkReading turns an unknown docType into not-paper`.
  - `checkReading hides an id number in the summary`: summary `'Căn cước số 099900123456'` không còn chứa `099900123456`.
  - `readWithVision sends the photo as an image block`.
  - `readWithVision returns null when the model answers without the tool`.
- [ ] **Step 2:** `cd app && node --test server/paperCatalog.test.js server/paperVision.test.js`. Mong đợi: FAIL, module not found.
- [ ] **Step 3:** Cài đặt theo Interfaces.
- [ ] **Step 4:** Chạy lại. Mong đợi: PASS.
- [ ] **Step 5:** Commit `feat: read a paper photo with a vision model checked against OCR lines`

### Task 4: `POST /public/papers/read` trả bản đọc mới

**Files:** Modify `app/server/routes/papers.js`; Test `app/server/routes/papers.test.js`

**Interfaces:**
- Consumes: `readPages` với `allowBlank` (Task 2), `readWithVision` và `paperCatalog` (Task 3), `paperProvider` (Task 1).
- Produces: thân trả về (HTTP 200) có dạng `{ kind, message?, docType?, name?, summary?, fields?, pages, provider }`. `fields` theo kiểu `Reading` nhưng bỏ `lineId`; `pages` giữ như hiện nay.
- Câu cố định, xuất ra để web và test dùng chung:
  - `NOT_PAPER = 'Ảnh này không phải giấy tờ, nên tôi không đọc thông tin gì trên ảnh.'`
  - `UNREADABLE = 'Tôi chưa đọc được chữ trên giấy này. Bạn chụp lại thẳng, đủ sáng, không loá rồi gửi lại nhé.'`
  - `UNKNOWN = 'Tôi chưa nhận ra đây là giấy tờ nào. Bạn chụp lại rõ hơn hoặc chọn tệp khác nhé.'`
- Luồng xử lý:
  1. Khi `paperProvider()` là `'anthropic'`, gọi `readPages(..., { allowBlank: true })` rồi `readWithVision`.
  2. Bản đọc `null` thì chạy đường `local`. Đường `local` gọi lại `readPages` không `allowBlank`, nhưng dùng lại `pages` đã có: chỉ gọi OCR một lần.
  3. Ở đường `local`: `422 BLANK` thành `{ kind: 'unreadable', message: UNREADABLE }`; "Chưa nhận ra loại giấy tờ" (422) thành `{ kind: 'not-paper', message: UNKNOWN }`; mọi trường của `readPaper` mang `checked: true`.
  4. Đường `anthropic`: `not-paper` mang `NOT_PAPER`, `unreadable` mang `UNREADABLE`.
- Dòng nhật ký `paper read` thêm `checked` (số trường đã kiểm) và `provider`. `usage_events` giữ nguyên.

- [ ] **Step 1: Viết test hỏng.** Thay `chat` thành cờ `visionChat` giả truyền vào route:
  - `local reading marks every field checked`;
  - `a blank photo on the local path is unreadable, not an error`: HTTP 200, `kind === 'unreadable'`;
  - `anthropic reading returns not-paper with its message`;
  - `anthropic failure falls back to the local reader`: `visionChat` giả trả `null`, `localChat` giả được gọi, OCR giả chỉ được gọi một lần;
  - `the reading never logs a value`: bắt `req.log`, kiểm không dòng nào chứa `NUMBER`.
  Sửa các test hiện có đang chờ `fields` thiếu `checked`, vì hợp đồng đổi chứ không phải test sai.
- [ ] **Step 2:** `cd app && node --test server/routes/papers.test.js`. Mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt. Route nhận thêm tuỳ chọn `visionChat` (mặc định của `agent.js`) và `services` để dựng `paperCatalog`. Truyền chúng từ `index.js`.
- [ ] **Step 4:** Chạy `cd app && npm test`. Mong đợi: PASS.
- [ ] **Step 5:** Commit `feat: return paper, not-paper or unreadable from the paper reader`

### Task 5: Phép kiểm của máy chủ

**Files:** Create `app/server/paperChecks.js`; Test `app/server/paperChecks.test.js`

**Interfaces:**
- Consumes: `norm` (`paperReader.js`), `findAreas` (`areas.js`), `paperCatalog` (Task 3).
- Kiểu đầu vào `SessionReading = { source: 'anh-N', docType, fields: [{ id, value, checked }] }`.
- Produces `fieldIssues(reading, catalog): Issue[]`, với `Issue = { kind: 'format' | 'missing', source, docType, fieldId, label, text }`.
  - Lỗi dạng ngày áp cho trường `type: 'date'` và cho `holderBirthDate`, `issuedAt`. Ngày phải ở dạng `dd/mm/yyyy` và tồn tại thật: `30/02/2020` sai.
  - `id_number` phải đủ 12 chữ số sau khi bỏ dấu cách.
  - `missing` chỉ áp cho loại giấy có `form`: mỗi trường `required` không có giá trị.
- Produces `sameHolder(a, b): 'same' | 'near' | 'different'`.
  - `'same'`: `norm` rồi viết thường, hai bên giống hệt.
  - `'near'`: chỉ khác dấu, hoặc khoảng cách Levenshtein không quá 2.
  - Còn lại là `'different'`.
- Produces `crossCheck(readings): Mismatch[]`, với `Mismatch = { fieldId: 'holderName' | 'holderBirthDate', a: { source, docType, value }, b, unchecked, text }`.
  - Tên người được cấp giấy: `holderName`, hoặc `husbandName` và `wifeName` trên giấy kết hôn.
  - Hai tên `same` nhưng ngày sinh khác thì báo `holderBirthDate`.
  - Hai tên `near` thì báo `holderName`.
  - Tên `different` thì không báo gì.
  - `unchecked` đúng khi một trong hai giá trị có `checked: false`; khi đó `text` thêm ` (cần kiểm lại ảnh)`.
- Produces `oldPlaces(readings, index): [{ old, now }]`.
  - Quét các trường `address`, `issuer`, và mọi giá trị chứa `Phường ` hoặc `Xã `.
  - Với khớp `legacy`: `old` là `"<tên> (<quận>)"`, `now` là tên các ứng viên nối bằng `', '`.
  - Không trùng lặp kết quả.
- Produces `procedureCandidates(readings, services): [{ code, name }]`: tối đa 5 thủ tục có `documentsRequired[].docType` thuộc các loại đã đọc, hoặc có `form` của tờ khai đã đọc.

- [ ] **Step 1: Viết test hỏng.**
  - `fieldIssues flags 30/02/2020 and an 11-digit id number`.
  - `fieldIssues flags an empty required field on the 1.004873 form`.
  - `fieldIssues says nothing about a complete, well-formed form` (Review Focus 4).
  - `crossCheck flags a different birth date for the same name`: căn cước `TRẦN THỊ BÍCH PHƯỢNG 14/03/1985` với giấy khai sinh cùng tên `14/03/1986`.
  - `crossCheck flags Phượng against Phuong as near`.
  - `crossCheck says nothing for a parent and a child`.
  - `oldPlaces labels Phường Bến Nghé, Quận 1 as now Phường Sài Gòn`: dùng `buildAreaIndex` với các tệp CSV thật trong `app/data/`.
  - `procedureCandidates lists 1.004873 for a can-cuoc`, nếu dữ liệu thủ tục có giấy đó; không có thì chọn một cặp có thật trong `app/data/services/` và ghi lại cặp đã chọn.
- [ ] **Step 2:** `cd app && node --test server/paperChecks.test.js`. Mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy lại. Mong đợi: PASS.
- [ ] **Step 5:** Commit `feat: check read papers for format, missing fields, mismatches and old places`

### Task 6: `POST /public/papers/reply`

**Files:**
- Create: `app/server/paperReply.js`; Modify: `app/server/routes/papers.js`
- Test: `app/server/paperReply.test.js`, `app/server/routes/papers.test.js`

**Interfaces:**
- Consumes: Task 5; `chat` (assistant provider, có `redact`) từ `agent.js`.
- Produces `REPLY_TOOL(serviceCodes)`, công cụ tên `paper_reply`, tham số:
  - `text` (bắt buộc);
  - `serviceCode` (enum `serviceCodes`, có thể bỏ trống);
  - `suggestions`: mảng chuỗi, tối đa 4, mỗi chuỗi tối đa 80 ký tự.
- Produces `replyToPapers({ message, readings, serviceCode, services, catalog, index, chat }): Promise<{ text, serviceCode, blocks, suggestions }>`.
  - Các khối:
    - `{ type: 'paper-issues', items: [...Issue, ...Mismatch] }` khi có mục nào;
    - `{ type: 'place', old, now }` cho mỗi địa danh cũ;
    - `{ type: 'actions', items }`, trong đó `items` có `{ kind: 'checklist' }` khi có `serviceCode`, và luôn có `{ kind: 'upload' }`.
  - Mô hình nhận: lời nhắn; loại giấy và các trường (giá trị đi qua `chat()` nên số sẽ bị ẩn); kết quả kiểm dạng câu; danh sách ứng viên thủ tục. Lời nhắc cấm nêu lệ phí, thời hạn và điều luật.
  - Máy kiểm lời dẫn: nếu `text` khớp `/\d[\d.]*\s*(đồng|đ|VNĐ|VND)\b|Điều\s+\d+/i` thì thay bằng `defaultLead`.
  - Khi `chat` ném lỗi hoặc không gọi công cụ, dùng `defaultLead` và gợi ý mặc định theo loại giấy.
- Produces `defaultLead({ readings, issues, mismatches }): string`.
  - Không có bản `paper` nào có trường: `'Tôi chưa đọc được thông tin trên giấy. Bạn chụp lại rõ hơn nhé.'`
  - Có lỗi: `'Tôi đã đọc <n> giấy và thấy <m> chỗ cần xem lại.'`
  - Không có lỗi: `'Tôi đã đọc <n> giấy. Bạn muốn làm gì tiếp với giấy này?'`
- Route `POST /public/papers/reply`:
  - giới hạn `bodyLimit: 32768` và `rateLimit` 10 lượt mỗi phút;
  - kiểm thân: `message` tối đa 500 ký tự; `readings` tối đa 10 mục; mỗi `docType` thuộc danh mục; mỗi giá trị tối đa 200 ký tự; `serviceCode` khớp `/^\d\.\d{6}$/`;
  - không ghi gì ngoài nhật ký `paper reply` (số giấy, số cảnh báo, thời gian).

- [ ] **Step 1: Viết test hỏng.**
  - `replyToPapers keeps the model text and suggestions`.
  - `replyToPapers replaces a lead that names a fee`: mô hình viết `'Lệ phí 50.000 đồng'`.
  - `replyToPapers drops a serviceCode outside the candidates`.
  - `replyToPapers falls back when chat throws`.
  - `a reading with no fields never says the paper is complete` (Review Focus 3): text bằng câu "chưa đọc được", không có `paper-issues` rỗng.
  - Route: `reply refuses an unknown docType with 400`; `reply refuses 11 readings with 400`.
- [ ] **Step 2:** `cd app && node --test server/paperReply.test.js server/routes/papers.test.js`. Mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** `cd app && npm test`. Mong đợi: PASS.
- [ ] **Step 5:** Commit `feat: answer a turn of paper photos from the server checks`

### Task 7: Lượt hỏi sau biết các giấy đã đọc

**Files:** Modify `app/server/assistant.js` (`reply()` và lời nhắc người dùng), `app/server/routes/public.js` (`bodyLimit` của `/public/ask` từ 24576 lên 32768, kiểm `papers`); Test `app/server/assistant.test.js`

**Interfaces:**
- Produces: `/public/ask` nhận `papers?: [{ docType, fields: [{ id, value }] }]`, tối đa 10 giấy, mỗi giá trị tối đa 200 ký tự, `docType` thuộc danh mục. Khi có `papers`, nội dung người dùng gửi cho mô hình được thêm một đoạn `Giấy tờ người dân đã gửi:` gồm tên loại giấy và từng `nhãn: giá trị`. Đoạn này không bao giờ đi vào lời nhắc hệ thống (lời nhắc hệ thống không qua `redact`).
- Không đổi quy tắc căn cứ, `NO_BASIS` hay máy kiểm nào.

- [ ] **Step 1:** Test `papers reach the model as user content, not system`: `chat` giả ghi messages; kiểm một message `role: 'user'` chứa `Căn cước` và `TRẦN THỊ BÍCH PHƯỢNG`, và message `system` không chứa tên đó. Test `ask refuses a paper of unknown type`.
- [ ] **Step 2:** `cd app && node --test server/assistant.test.js`. Mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** `cd app && npm test`, rồi `./scripts/eval-assistant.sh` theo bảng trong `CONTRIBUTING.md`. Mong đợi: test PASS, điểm eval không thấp hơn lần ghi gần nhất trong `docs/danh-gia-tro-ly.md`.
- [ ] **Step 5:** Commit `feat: let follow-up questions see the papers read in the chat`

### Task 8: Hàm thuần phía web cho lượt có ảnh

**Files:** Create `app/web/lib/paperTurn.js`; Modify `app/web/lib/blocks.js` (`actionHref`); Test `app/web/lib/paperTurn.test.js`, `app/web/lib/blocks.test.js`

**Interfaces:**
- Produces `pickFiles(files, { max }): { files: File[], refused: [{ name, reason }] }`.
  - Loại nhận: `image/jpeg`, `image/png`, `image/webp`, `application/pdf`.
  - Lý do từ chối dùng đúng câu của `ocr.js` `REFUSALS[415]` và `REFUSALS[413]`, với giới hạn 10 MB.
  - Tệp vượt `max` bị từ chối với lý do `Mỗi lần gửi tối đa <max> tệp`.
- Produces `readAll(files, readOne): Promise<Array<{ file, reading } | { file, error }>>`. Đọc lần lượt từng tệp; một tệp lỗi không dừng các tệp sau.
- Produces `replyBody({ message, items, serviceCode }): object`. Gom các `{ source, docType, fields: [{ id, value, checked }] }` của mọi bản đọc `kind: 'paper'`. Không bao giờ mang `box`, `pages` hay ảnh.
- Produces `askPapers(items): [{ docType, fields: [{ id, value }] }]`: thân `papers` cho `/public/ask`.
- `actionHref({ kind: 'upload' }, { serviceCode })` trả `'/hoi-dap?dinh-kem=1'`, cộng `&thu-tuc=<mã>` khi có mã.

- [ ] **Step 1: Viết test hỏng.**
  - `pickFiles refuses HEIC and a 12 MB photo with the reader's words`.
  - `pickFiles refuses the fifth file when max is 4`.
  - `readAll keeps reading after a failed file` (Review Focus 1).
  - `replyBody carries no box and no not-paper reading`.
  - Sửa test `actionHref upload goes to /doc-giay` thành `actionHref upload opens the chat with attachments`, vì hành vi đổi theo design mục 6.5.
- [ ] **Step 2:** `cd app && node --test web/lib/paperTurn.test.js web/lib/blocks.test.js`. Mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy lại. Mong đợi: PASS.
- [ ] **Step 5:** Commit `feat: add the browser helpers for a turn of paper photos`

### Task 9: Giao diện ảnh trong Hỏi đáp, bỏ lối vào `/doc-giay`

**Files:**
- Modify: `DESIGN.md` (trước code). Thêm các thành phần: ô nhập có tệp đính kèm, thẻ giấy trong khung chat, nhãn `Đã kiểm` / `AI đọc`, khối cảnh báo giấy.
- Modify: `app/web/components/ask/Composer.js`. Nút đính kèm và nút chụp mở bộ chọn tệp ngay tại chỗ, có ảnh thu nhỏ, mỗi ảnh có nút bỏ. Nút gửi gửi được khi có tệp mà không có chữ.
- Create: `app/web/components/paper/PaperCard.js`. Dùng lại `PaperViewer` và `FieldList`, nút `Xác nhận, thêm vào phiếu` gọi `addPaper`. Bản đọc có `docType` dạng `to-khai-<mã>` được lưu với `docType: 'to-khai'`, vì `documentsRequired` của thủ tục gọi dòng tờ khai là `to-khai` (`app/data/services/1.004873.jsonld`), nên phiếu tích được mà không phải sửa `checklists.js`. Thẻ `not-paper` hoặc `unreadable` chỉ hiện `message` và nút `Chụp lại`.
- Modify: `app/web/components/paper/FieldList.js`. Trường `checked` có nhãn `Đã kiểm`; trường không `checked` có nhãn `AI đọc, hãy kiểm tra lại` và được tô nổi.
- Create: `app/web/components/answer/PaperReplyCard.js`. Lời dẫn, khối `paper-issues`, `PlacePill`, hàng nút, `SuggestionChips`.
- Modify: `app/web/app/(main)/hoi-dap/page.js`:
  - thêm tin nhắn `{ role: 'user', text, files }`, kèm ảnh thu nhỏ bằng object URL, được giải phóng khi rời trang;
  - thêm tin nhắn bot `{ role: 'bot', kind: 'papers', items, reply }`;
  - đọc `?dinh-kem=1`, `?chup=1` và `?thu-tuc=`;
  - lượt hỏi tiếp gửi `papers: askPapers(items)`;
  - hiện dòng riêng tư theo `paperCloud`.
- Modify: `app/web/app/(main)/doc-giay/page.js`, thay bằng trang chuyển hướng sang `/hoi-dap?dinh-kem=1`, giữ `thu-tuc` và `chup`.
- Modify: các liên kết trong `app/web/components/large/LargeAsk.js`, `app/web/components/large/LargeChecklist.js`, `app/web/app/(main)/phieu/page.js`, và `LARGE_PATHS` trong `app/web/lib/largeText.js` (bỏ `/doc-giay`).
- Delete `components/paper/ProcedurePick.js` và `ConfirmBar.js` chỉ khi không còn nơi nào import; dùng `grep` kiểm trước khi xoá.

**Interfaces:** Consumes: Task 8; `GET /public/assistant` (`paperCloud`, `paperMaxFiles`); `POST /public/papers/read`, `POST /public/papers/reply`.

- [ ] **Step 1:** Sửa `DESIGN.md`.
- [ ] **Step 2:** Cài đặt các thành phần và trang.
- [ ] **Step 3:** `cd app && npm test && npm run lint && npm run build`. Mong đợi: PASS và build không lỗi.
- [ ] **Step 4:** Kiểm trên trình duyệt (`run` skill hoặc chrome-devtools) ở 390 px và 1280 px, với ảnh mẫu trên đường `local`:
  - gửi `can-cuoc.png` kèm lời nhắn;
  - gửi `can-cuoc.png` cùng ảnh không có chữ;
  - xác nhận giấy rồi mở phiếu, kiểm giấy đã được tích;
  - chạy checklist của `DESIGN.md`.
  Chụp màn hình vào scratchpad, không commit ảnh chụp.
- [ ] **Step 5:** Commit `feat: send paper photos straight into Hỏi đáp`

### Task 10: Giấy mẫu cho bốn kịch bản, đánh giá và e2e

**Files:**
- Modify: `scripts/build-sample-papers.mjs`. Thêm:
  - `giay-khai-sinh-lech.png`: cùng tên `TRẦN THỊ BÍCH PHƯỢNG`, ngày sinh `14/03/1986`;
  - `xac-nhan-cu-tru-dia-danh-cu.png`: địa chỉ `Phường Bến Nghé, Quận 1`;
  - `to-khai-1.004873-thieu.png`: tờ khai in của `1.004873`, một ô bắt buộc trống, một ngày `30/02/1990`;
  - `khong-phai-giay.png`: hình vẽ phong cảnh đơn giản bằng HTML/CSS, không có chữ.
  Mọi giấy mang chữ "MẪU".
- Modify: `app/data/sample-papers/expected.json` (thêm các mục trên, cùng `kind`), `scripts/eval-ocr.mjs` (thêm cờ `--vision`, chạy `readWithVision` và in số trường đúng, số trường `checked`, độ trễ trung bình).
- Modify: `scripts/e2e.sh`. Chạy trên đường `local`, theo design mục 6.7:
  - đọc căn cước: có ít nhất một trường `checked`;
  - `reply` với căn cước và giấy khai sinh lệch: có mục `holderBirthDate` trong `paper-issues`;
  - `reply` với giấy cư trú: có khối `place` chứa `Sài Gòn`;
  - `khong-phai-giay.png`: `kind` khác `paper`;
  - phiếu sau xác nhận vẫn qua các kiểm hiện có.
- Modify: `docs/adr/0031-...` (điền "Kết quả đánh giá"), `README.md` (bốn kịch bản demo, cách đặt `PAPER_PROVIDER=anthropic`), `CHANGELOG.md`.
- Tờ khai viết tay: để chỗ `to-khai-1.004873-viet-tay.jpg` trong `expected.json` dưới khoá `"pending": true`. `eval-ocr.mjs` bỏ qua mục `pending` và in ra một dòng nhắc. Đội tự chụp ảnh này (design mục 6.7).

- [ ] **Step 1:** `node scripts/build-sample-papers.mjs` (chạy `npm ci` trong `e2e/` trước). Mong đợi: các tệp mới có trong `app/data/sample-papers/`.
- [ ] **Step 2:** `node scripts/eval-ocr.mjs --read-paper` (đường `local`). Nếu máy có khoá, chạy thêm `--vision`. Ghi số liệu vào ADR 0031. Không có khoá thì ghi rõ là chưa đo đường `anthropic`.
- [ ] **Step 3:** `./scripts/smoke.sh && ./scripts/e2e.sh` trên stack local. Mong đợi: mọi `check` PASS.
- [ ] **Step 4:** `cd app && npm test && npm run lint` cùng `uvx reuse lint`. Mong đợi: PASS.
- [ ] **Step 5:** Commit `test: add sample papers and e2e checks for paper photos in the chat`
