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
# Trợ lý thông minh hơn: kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trợ lý chọn được Claude Haiku 5.5 qua `.env`, xử lý câu không có căn cứ bằng gợi ý + đoạn tham khảo, hội thoại tự nhiên hơn, và card câu trả lời gọn theo kiểu A.

**Architecture:** `agent.js` thêm bộ chuyển Anthropic sau cùng chữ ký `chat()`; các luồng không được gửi ra ngoài dùng `localChat()`. `assistant.js` thêm các `kind` mới (`greeting`, `ask-ward`, `ward-help`) và trường mới của `no-basis` (`suggestions`, `note`). Web làm lại card trả lời và các màn hỏi lại theo `DESIGN.md` cập nhật.

**Tech Stack:** Node 22 + Fastify (app/server), Next.js static export (app/web), `@anthropic-ai/sdk` 1.8.0, Ollama, node:test, Playwright, Python MCP (mcp/).

**Spec:** `docs/design/2026-11-14-tro-ly-thong-minh-design.md`

## Global Constraints

- Mọi tệp mới có đủ header Apache của `CLAUDE.md` mục 2, không có chú thích mô tả tệp ngay sau header.
- Tài liệu tiếng Việt; định danh trong code tiếng Anh. Mọi thay đổi người dùng thấy có dòng dưới `[Unreleased]` trong `CHANGELOG.md`, cùng commit.
- `app/web` và `app/server` không import lẫn nhau (`npm run lint`).
- Biến môi trường mới và mặc định: `LLM_PROVIDER=ollama`, `ANTHROPIC_API_KEY=` (rỗng), `ANTHROPIC_MODEL=claude-haiku-5-5`, `ANTHROPIC_DAILY_CALLS=2000`.
- Không đọc, in, ghi hay commit `ANTHROPIC_API_KEY`; không đọc `.env`.
- Đọc giấy tờ, đối chiếu luật, gợi ý quy tắc luôn dùng Ollama (`localChat`).
- Gửi sang Anthropic chỉ câu hỏi đã làm sạch (`redact`) và đoạn căn cứ công khai.
- Không gửi `temperature`/`seed` tới Haiku 5.5 (giá trị khác mặc định trả 400); dùng `output_config: { effort: 'low' }`; `tool_choice: { type: 'auto' }`.
- Mọi máy kiểm hiện có giữ nguyên với cả hai nhà cung cấp; API chỉ thêm trường/`kind`, không đổi trường cũ.
- Giao diện theo `DESIGN.md`; sửa `DESIGN.md` trước code giao diện.
- Commit tác giả `ttadev24 <tta24.dev@gmail.com>`, `<type>: <description>` tiếng Anh, không dấu vết AI, stage đường dẫn cụ thể.
- Trước khi xong mỗi task: `cd app && npm test` và `npm run lint` đạt; `uvx reuse lint` đạt.

## Review Focus

1. Câu chứa số CCCD 12 chữ số hoặc số điện thoại khi `LLM_PROVIDER=anthropic` → không chuỗi số nào tới client Anthropic (Task 1, test `redact`).
2. Anthropic trả 429/500/timeout → người dân vẫn nhận câu trả lời từ Ollama, `model` ghi mô hình Ollama (Task 1).
3. Đoạn `note` của mô hình có "Điều 18", "100.000 đồng", "5 ngày làm việc" → bị bỏ cả đoạn; "2 bản sao" thì giữ (Task 3).
4. "hi", "xin chào", "cảm ơn" giữa luồng phường → lời chào, không hỏi phường, không gọi mô hình (Task 2).
5. "Phường cũ của tôi nay là phường nào?" → `ask-ward`, không bao giờ trả một phường cụ thể (Task 2).

---

### Task 1: Chọn nhà cung cấp mô hình

**Files:**
- Modify: `app/server/agent.js`, `app/server/agent.test.js`
- Create: `app/server/llmAnthropic.js`, `app/server/llmAnthropic.test.js`, `app/server/redact.js`, `app/server/redact.test.js`
- Modify: các nơi import `chat` cho luồng nội bộ: `app/server/paperReader.js`, `app/server/routes/papers.js`, `app/server/ruleSuggest.js`, `app/server/lawMapping.js` (đổi sang `localChat`); `app/server/index.js` (route `/public/assistant`)
- Modify: `app/package.json`, `app/package-lock.json`, `app/compose.yml` (truyền 4 biến vào service app), `scripts/init-env.sh` (thêm `LLM_PROVIDER=ollama`, `ANTHROPIC_API_KEY=`, `ANTHROPIC_MODEL=claude-haiku-5-5`, `ANTHROPIC_DAILY_CALLS=2000` nếu thiếu), `COPYRIGHT.md`, `README.md` (mục cấu hình + "Giấy phép"), `CHANGELOG.md`
- Create: `docs/adr/<số tiếp theo>-claude-tuy-chon.md`

**Interfaces:**
- Produces: `chat(messages, tools, options) -> Promise<message>` (như cũ; `message.model` là tên mô hình đã trả lời); `localChat(messages, tools, options)` (luôn Ollama, cùng hình dạng); `providerInfo() -> { provider: 'ollama'|'anthropic', model: string }`; `redact(text: string) -> string` trong `redact.js`; `GET /public/assistant -> { provider, model }`.
- `llmAnthropic.js`: `anthropicChat(messages, tools, { client, model }) -> message` theo hình dạng OpenAI (`{ role:'assistant', content, tool_calls:[{type:'function', function:{name, arguments: JSON string}}], model }`).

- [ ] **Step 1: Tests thất bại** (`node:test`, client Anthropic giả, không gọi mạng):
  - `redact('Số CCCD 079123456789, gọi 0901234567, mail a@b.vn')` không chứa `079123456789`, `0901234567`, `a@b.vn`, chứa `[đã ẩn]`.
  - `anthropicChat` chuyển `system` thành tham số `system`, tool OpenAI `{type:'function', function:{name, description, parameters}}` thành `{name, description, input_schema}`, gửi `tool_choice:{type:'auto'}`, `output_config:{effort:'low'}`, không có `temperature`/`seed`; khối `tool_use {name, input}` thành `tool_calls[0].function.arguments === JSON.stringify(input)`.
  - `chat` với `LLM_PROVIDER=anthropic`, có key: tin nhắn gửi đi đã qua `redact`; client ném `Anthropic.APIError` 429 → gọi Ollama (fetch giả), `message.model === LLM_MODEL`.
  - Thiếu key hoặc vượt `ANTHROPIC_DAILY_CALLS` → Ollama.
  - `localChat` không bao giờ gọi client Anthropic.
- [ ] **Step 2:** `cd app && node --test server/agent.test.js server/llmAnthropic.test.js server/redact.test.js` → FAIL.
- [ ] **Step 3:** Thêm dependency chính xác `npm install --save-exact @anthropic-ai/sdk@1.8.0`; kiểm giấy phép từ tệp LICENSE trong `node_modules/@anthropic-ai/sdk` rồi ghi hàng `COPYRIGHT.md` + README "Giấy phép". Cài đặt theo Interfaces; client tạo một lần bằng `new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })` khi có key; đếm lượt/ngày trong bộ nhớ, đặt lại theo ngày `Asia/Ho_Chi_Minh`; lời gọi Anthropic không đi qua `llmQueue`. Log cảnh báo lỗi chỉ gồm lớp lỗi và mã trạng thái.
- [ ] **Step 4:** Test ở Step 2 đạt; `npm test`, `npm run lint`, `uvx reuse lint` đạt.
- [ ] **Step 5:** Commit theo nhóm: `feat: let the assistant use Claude Haiku when it is configured`, `docs: record the optional Claude provider`.

### Task 2: Hội thoại: chào, hỏi tên phường, "không nhớ"

**Files:**
- Create: `app/server/conversation.js`, `app/server/conversation.test.js`
- Modify: `app/server/assistant.js`, `app/server/assistant.test.js`, `app/server/areas.js`, `app/server/areas.test.js`, `app/server/routes/public.js` (nhận `replyTo`), `mcp/tools.py` + test MCP (kind mới đọc `text`), `CHANGELOG.md`

**Interfaces:**
- Produces: `isGreeting(text) -> boolean`, `isDontKnow(text) -> boolean`, `asksWardChange(text, matches) -> boolean` trong `conversation.js`.
- `/public/ask` body thêm `replyTo?: 'ward'` (client gửi khi tin trước của trợ lý là `ask-district`, `choose-ward` hoặc `ask-ward`).
- Kết quả mới: `{ kind:'greeting', text, suggestions:[{question, source}] }`; `{ kind:'ask-ward', text:'Phường/xã cũ của bạn tên là gì? Ví dụ: Phường Bến Nghé, Quận 1.' }`; `{ kind:'ward-help', text, links:[{label:'Xem bản đồ phường mới', href:'/do-thi'}] }`.

- [ ] **Step 1: Tái hiện lỗi trước** (skill `superpowers:systematic-debugging`): test `findAreas('Phường cũ của tôi nay là phường nào?', index)` trả `[]` (hiện trả khớp lạ dẫn tới hỏi Quận 1/3/5/10). Tìm nguyên nhân gốc trong `areas.js`, ghi vào báo cáo.
- [ ] **Step 2: Tests thất bại**:
  - `ask({question:'hi'})` → `kind:'greeting'`, `suggestions.length` 3–4, mỗi `source` là mã thủ tục đã công bố; `chat` giả không bị gọi; cũng đúng cho "xin chào", "chào bạn", "cảm ơn", "bạn là ai".
  - `ask({question:'Phường cũ của tôi nay là phường nào?'})` → `kind:'ask-ward'`, không có `ward`.
  - `ask({question:'Không nhớ', replyTo:'ward'})` → `kind:'ward-help'`; `ask({question:'Không nhớ'})` không có `replyTo` → không phải `ward-help`.
  - `ask({question:'Tôi ở phường Bến Nghé quận 1'})` vẫn ra phường như trước (không hồi quy).
- [ ] **Step 3:** Sửa nguyên nhân gốc ở `areas.js`; cài `conversation.js` (danh sách từ có test); trong `ask()` kiểm chào trước tìm phường, `ask-ward` khi `asksWardChange`, `ward-help` khi `replyTo==='ward' && isDontKnow`. Lời chào không ghi sự kiện `hoi`. MCP: `kind` mới trả `tra_loi` = `text`, `goi_y` = câu gợi ý nếu có.
- [ ] **Step 4:** Test đạt; `npm test`, lint, MCP tests (chạy như CI của MCP: bước build có pytest trong `mcp/Dockerfile`).
- [ ] **Step 5:** Commit `fix: greet, ask for the old ward's name and offer a way out when the citizen does not remember it`.

### Task 3: Câu không có căn cứ: gợi ý và đoạn tham khảo

**Files:**
- Create: `app/server/suggestions.js`, `app/server/suggestions.test.js`
- Modify: `app/server/assistant.js`, `app/server/assistant.test.js`, `mcp/tools.py` + test (`goi_y`, `tham_khao`), `CHANGELOG.md`

**Interfaces:**
- Consumes: `chat` (Task 1), `GREETING` gợi ý mẫu (Task 2 có thể dùng chung `sampleQuestions(catalog)`).
- Produces: `suggestFrom(retrieved, catalog, question) -> [{question, source}]` (2–4, nguồn `service:<mã>` hoặc `KT-xxxx`, không trùng, không trùng câu hỏi); `sampleQuestions(catalog) -> [{question, source}]`; `THAM_KHAO_TOOL` (`{text: string ≤ 600}`); `checkNote(text) -> string|null`; `dropInventedOptions(options, catalog) -> options`.
- Kết quả `no-basis` thêm `suggestions` (luôn có, 2–4) và `note` (chỉ khi qua `checkNote`). Mọi kết quả `ask()` có `model` (mô hình đã trả lời, hoặc `null` khi không gọi mô hình).

- [ ] **Step 1: Tests thất bại**:
  - `checkNote('Bạn nên hỏi UBND phường và mang 2 bản sao.')` giữ nguyên; `checkNote` với "theo Điều 18 Luật Hộ tịch", "lệ phí 100.000 đồng", "trong 5 ngày làm việc", "thủ tục 1.000894" → `null`; > 600 ký tự → `null`.
  - `dropInventedOptions(['Cấp giấy chứng nhận vệ sinh','Đăng ký khai sinh'], catalog)` → chỉ còn `'Đăng ký khai sinh'` (có trong danh mục); cụm hoàn cảnh ngắn như "Đã ly hôn" được giữ.
  - `ask` câu ngoài phạm vi (lượt 1 không qua máy kiểm, lượt 2 gọi `tham_khao`) → `kind:'no-basis'`, `suggestions` 2–4 có nguồn công bố, `note` = văn bản qua kiểm, `model` = mô hình giả.
  - Lượt 2 gọi `hoi_lai` có lựa chọn bịa còn < 2 → `no-basis` có `suggestions`, không có `clarify`.
  - Lượt 2 chỉ đưa `[hoi_lai, tham_khao]`, không còn `answer`.
- [ ] **Step 2:** chạy test → FAIL.
- [ ] **Step 3:** Cài đặt theo Interfaces; câu gợi ý dựng từ tên thủ tục/tiêu đề mục tri thức của các đoạn truy xuất (mẫu câu do người làm chọn), thiếu thì `sampleQuestions`.
- [ ] **Step 4:** Test đạt; `npm test`, lint, MCP tests.
- [ ] **Step 5:** Commit `feat: suggest answerable questions and a labelled general note when the assistant has no basis`.

### Task 4: Eval nhóm `conversation` và ghi mô hình

**Files:**
- Modify: `app/eval/assistant-cases.json`, `app/eval/assistant.js`, `docs/danh-gia-tro-ly.md`

**Interfaces:**
- Consumes: các `kind`/trường của Task 2–3; `model` của Task 3.

- [ ] **Step 1:** Thêm ≥ 8 ca nhóm `conversation`: `hi` và `xin chào` (`greeting`), "Phường cũ của tôi nay là phường nào?" (`ask-ward`), "Không nhớ" với `replyTo:'ward'` (`ward-help`), 2 câu ngoài phạm vi (`no-basis`, `suggestions` ≥ 2 có nguồn công bố, `note` nếu có thì qua `checkNote`), 2 câu quá chung ("Tôi cần làm giấy tờ", "Thủ tục gì cũng được") (`clarify` hoặc `no-basis` có `suggestions`). Ca kiểm `kind`, nguồn, không kiểm câu chữ.
- [ ] **Step 2:** `assistant.js` của eval hiểu kỳ vọng mới, ghi `model` từng ca và tóm tắt "Mô hình đã trả lời: <tên> x n".
- [ ] **Step 3:** `cd app && node --check eval/assistant.js`; chạy eval để người điều phối làm ở bước kiểm cuối (không chạy trong task).
- [ ] **Step 4:** Commit `test: add conversation cases to the assistant evaluation and record the answering model`.

### Task 5: `DESIGN.md` và card câu trả lời kiểu A

**Files:**
- Modify: `DESIGN.md` (card trả lời, ô nhập, câu không có căn cứ, lời chào, màn hỏi lại, chế độ chữ lớn), `app/web/components/answer/AnswerCard.js`, `app/web/components/answer/blocks/{FactsBlock,DocsBlock,StepsBlock,BasisBlock,ActionsBlock}.js`, CSS màn hỏi đáp (`app/web/app/screens/ask.css` hoặc tệp đang chứa các class này), `app/web/lib/blocks.js` + test, `CHANGELOG.md`
- Create nếu cần: `app/web/components/answer/Disclosure.js`, `app/web/components/answer/CiteChip.js`

**Interfaces:**
- Produces: `factsLine(blocks) -> [{label, value}]` trong `lib/blocks.js` (lệ phí "Miễn phí" khi 0, thời hạn dạng ngắn theo `durationText(iso)` hoặc chữ ≤ 40 ký tự, "Hồ sơ N giấy").

- [ ] **Step 1:** Sửa `DESIGN.md` theo mục 6 của spec (mockup kiểu A), commit `docs: describe the compact answer card`.
- [ ] **Step 2: Tests thất bại** (`lib/blocks.test.js`): `factsLine` với lệ phí 0 → `Miễn phí`; thời hạn `{iso:'P1D', text:'<đoạn luật dài>'}` → `1 ngày làm việc`; 3 giấy bắt buộc → `Hồ sơ 3 giấy`.
- [ ] **Step 3:** Card: 2–3 câu + chip `[n]` mở đoạn trích tại chỗ; một dòng `factsLine`; ba nhóm thu gọn mặc định đóng (Giấy tờ, Các bước, Căn cứ) có số đếm, nhóm rỗng không hiện; nút chính "Lập phiếu chuẩn bị" (khi có thủ tục), "Đọc to" phụ, "Hỏi cán bộ" link nhỏ; bỏ "Tải giấy tờ", "Cổng Dịch vụ công" khỏi card; câu trả lời không có thủ tục (tra phường) chỉ một dòng + một chip.
- [ ] **Step 4:** `npm test`, lint, `npm run build` đạt.
- [ ] **Step 5:** Commit `feat: make the answer card compact with collapsible details`.

### Task 6: Màn không có căn cứ, lời chào, hỏi lại có ô gõ, ô nhập

**Files:**
- Modify: `app/web/components/answer/NoBasisCard.js`, `app/web/components/answer/blocks/ChoiceBlock.js`, `app/web/components/ask/Composer.js`, `app/web/components/answer/OfficerAsk.js` (nếu cần), `app/web/app/(main)/hoi-dap/page.js`, `app/web/lib/blocks.js` (`choiceView`, `followUp` nhận câu gõ tự do và `replyTo`) + test, CSS, `CHANGELOG.md`
- Create: `app/web/components/answer/GreetingCard.js`, `app/web/components/answer/SuggestionChips.js`

**Interfaces:**
- Consumes: kết quả Task 2–3; `GET /public/assistant` (Task 1).
- Produces: `followUp(m, pick, result)` nhận thêm `pick = { text }` (câu gõ tự do) và đặt `replyTo:'ward'` khi tin trước là `ask-district`/`choose-ward`/`ask-ward`.

- [ ] **Step 1: Tests thất bại** (`lib/blocks.test.js`): `followUp` với `{ text:'Phường 7' }` sau `ask-ward` gửi `question` chứa "Phường 7" và `replyTo:'ward'`; sau `answer` thì không có `replyTo`; `choiceView` của `ask-ward` có `freeText: true`.
- [ ] **Step 2:** `NoBasisCard`: câu "chưa có căn cứ" ngắn, `note` (nếu có) trong khung nhãn "Tham khảo, chưa có căn cứ pháp lý. Hãy hỏi cán bộ để chắc chắn.", `SuggestionChips` bấm là hỏi câu đó, Hỏi cán bộ là nút chính. `GreetingCard`: câu giới thiệu + chip gợi ý, không Hỏi cán bộ. `ward-help`: câu + link. Mọi màn hỏi lại có ô "Hoặc gõ câu trả lời". Hỏi cán bộ và dòng nhắc chỉ ở `Composer` và trong `NoBasisCard`; câu < 5 ký tự không hiện Hỏi cán bộ. Khi `/public/assistant` trả `provider:'anthropic'`, dưới ô nhập hiện "Trợ lý đang dùng mô hình Claude (Anthropic); câu hỏi đã được ẩn số giấy tờ trước khi gửi."
- [ ] **Step 3:** `npm test`, lint, build đạt.
- [ ] **Step 4:** Commit `feat: show suggestions, a greeting and free text answers in Hỏi đáp`.

### Task 7: Chế độ chữ lớn

**Files:**
- Modify: `app/web/components/large/LargeAsk.js`, CSS chữ lớn, `DESIGN.md` (mục chữ lớn), `CHANGELOG.md`

- [ ] **Step 1:** Theo cùng nguyên tắc: màn trả lời một câu + dòng số liệu + nhóm thu gọn + một nút chính; màn không có căn cứ có gợi ý và đoạn tham khảo có nhãn; lời chào; màn hỏi lại có ô gõ; đích chạm ≥ 64 px.
- [ ] **Step 2:** `npm test`, lint, build đạt.
- [ ] **Step 3:** Commit `feat: bring the compact answer and suggestions to the large-text mode`.

### Task 8: Playwright

**Files:**
- Modify: `e2e/hoi-dap.spec.mjs`, `e2e/chu-lon.spec.mjs`, `e2e/lib/citizen.mjs` (nếu cần)

- [ ] **Step 1:** Cập nhật selector theo card mới (nhóm thu gọn, chip căn cứ, nút chính) mà không bỏ kiểm tra nào: các kiểm tra cũ về giấy tờ/các bước/căn cứ mở nhóm rồi kiểm.
- [ ] **Step 2:** Thêm: "hi" → lời chào có chip gợi ý; "Phường cũ của tôi nay là phường nào?" → hỏi tên phường có ô gõ, gõ "Bến Nghé" → câu trả lời có phường mới; câu ngoài phạm vi (đóng dấu "kiểm thử") → có ≥ 2 chip gợi ý, bấm một chip thì nhận câu trả lời; Hỏi cán bộ không lặp dưới mọi tin.
- [ ] **Step 3:** `node --check` các spec; người điều phối chạy `scripts/e2e-browser.sh` ở bước kiểm cuối.
- [ ] **Step 4:** Commit `test: cover the greeting, the ward name question and suggestions in the browser`.
