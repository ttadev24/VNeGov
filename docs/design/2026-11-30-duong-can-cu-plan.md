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
# Đường căn cứ: kế hoạch thực hiện

**Goal:** Người dân thấy vì sao máy kết luận, từ điều mình chọn tới câu trả lời Sở đã duyệt, trong Tiền kiểm và Hỏi đáp.

**Architecture:** `basisPath.js` là hàm thuần dựng mắt xích; `basisSources.js` đọc câu hỏi, mục KT và sổ duyệt. Tiền kiểm và Hỏi đáp gọi sau khi đã có kết quả, lỗi thì bỏ đường. Web vẽ bằng một `<ol>` thật.

**Tech Stack:** Node 22 ESM, Fastify, PostgREST (`gw`), Next.js 16, React 19, `node:test`, Playwright.

**Spec:** [2026-11-30-duong-can-cu-design.md](2026-11-30-duong-can-cu-design.md).

**Nhánh:** `feat/duong-can-cu` từ `main` đã có V5. **Task 1 làm riêng trên `feat/v4b-quy-tac-duyet` trước khi merge PR #162** (đã merge thì `fix/nguon-lua-chon`).

## Global Constraints

- Không thêm thư viện, không thêm lời gọi mô hình sinh chữ, không đổi Flowable. Không migration.
- Tệp mới có header Apache-2.0 đủ của `CLAUDE.md` mục 2, kể cả dòng đóng; không chú thích mô tả tệp ngay sau header; không chuỗi thẻ SPDX ngoài header; không thẻ `ponytail:`.
- Commit `<type>: <mô tả tiếng Anh>`, tác giả `ttadev24` hoặc `toilact`, không `Co-authored-by`, không dấu vết công cụ AI. Stage từng đường dẫn; không stage `presentation/`, `tien-kiem*`, `app/web/AGENTS.md`.
- `web/` và `server/` không import nhau. Logic thuần của web ở `app/web/lib/`, có test cạnh tệp.
- Sửa `DESIGN.md` trước code. Icon chỉ `@phosphor-icons/react`; màu, bo, bóng từ token; chuyển động chỉ `transform`, `opacity`, `clip-path`, tắt dưới `prefers-reduced-motion: reduce`. Nút 44px, 64px ở Chữ lớn. Mọi việc làm được bằng bàn phím.
- Mỗi commit tự xanh: `cd app && npm test && npm run lint`. Trước PR thêm `npm run build`, `docker run --rm -v "$PWD":/data fsfe/reuse:5 lint`, `./scripts/smoke.sh`, `./scripts/e2e.sh` và spec Playwright nêu ở task cuối. `CHANGELOG.md` `[Unreleased]` viết ở task cuối.
- Đường không bao giờ chứa `HD-…`, id câu hỏi, `PCB-…`, tên tài khoản, lời của người khác, giá trị tờ khai.
- Thiếu dữ liệu chứng minh thì bỏ mắt xích. Lỗi khi dựng đường chỉ ghi log, không làm hỏng câu trả lời.
- Chữ nguyên văn: «Vì sao?», «Đường căn cứ», «Bạn chọn «…»», «Sở vừa duyệt hôm nay», «Sở duyệt <dd/mm/yyyy>», «Lãnh đạo Sở», «Theo câu trả lời Sở đã duyệt».
- «Hôm nay» luôn là `todayVN(now())`, không phải «Xem như ngày».

## Review Focus

- Lựa chọn đã lưu bằng mã HD từ trước khi sửa lỗi: vẫn kiểm lại và vẫn nối được KT (Task 1, 3).
- Duyệt lúc 23:50 giờ Việt Nam, xem lúc 00:10: hiện «Sở duyệt <hôm qua>» (Task 2).
- Hai quy tắc cùng thêm một giấy: đường theo quy tắc thắng trong `evaluateChecklist`, là quy tắc sau cùng (Task 2).
- Bảng `questions` hay `knowledge_items` không đọc được: kết quả vẫn trả 200, không có `paths` (Task 3).
- Người dân sửa câu trả lời ở bước 1 rồi quay lại: «Vì sao?» cũ không còn, kết quả cũ mang dòng `stale` như hiện nay (Task 5).

---

### Task 1: Một nghĩa cho `option.from` (lỗi chặn của V4b)

**Files:** Create `app/test/optionOrigin.test.js`. Modify `app/package.json`, `app/web/lib/ruleEdit.js`, `ruleEdit.test.js`, `app/web/app/(so)/thiet-ke/RulesTab.js`, `app/server/routes/rules.js`, `routes/rules.test.js`, `app/server/recheck.js`, `recheck.test.js`, `e2e/xuong.spec.mjs`.

**Interfaces (Produces):**
- `option.from` luôn là id câu hỏi. `RulesTab.js:288` thành `addOption(work, before.option)`.
- `GET /api/rules/:code` trả thêm `origins: { [from]: 'HD-…' }` cho mọi `from` trong bản đang dùng và bản nháp; giá trị `HD-…` cũ ánh xạ vào chính nó.
- `ruleOrigin(rule, facts, origins = {})` trả `origins[from] ?? null`; không bao giờ trả uuid cho màn hình.
- `linkedIds` trả thêm `code` của các câu nó trả id.

- [ ] **Step 1: Test thất bại.**
  - `app/test/optionOrigin.test.js`, test nối hai đầu: dựng `option = { fact: FACT, value: 'hoa-giai', label: 'Hoà giải tại toà', from: QID }`, gọi `addOption` của `web/lib/ruleEdit.js` trên `rules/1.004873.json`, rồi `adoptOptions({ facts: {}, others: { [FACT]: CASE } }, set, [QID])` → `{ facts: { [FACT]: 'hoa-giai' }, others: {} }`. Đặt ở tệp mới `app/test/optionOrigin.test.js` và thêm `test/*.test.js` vào lệnh `test` của `app/package.json`: ESLint cấm `server/` và `web/` import nhau, còn `test/` đứng ngoài cả hai.
  - `an option stored with the question code before the fix is still adopted`: `withOption('HD-0001')` → hồ sơ thành `thieu`.
  - `rules.test.js`: `the staff rules name the code an option came from`; `neither the code nor the id reaches the public facts`.
  - `ruleEdit.test.js`: `ruleOrigin shows a code and never an id`.
- [ ] **Step 2:** `cd app && node --test test/optionOrigin.test.js server/recheck.test.js server/routes/rules.test.js web/lib/ruleEdit.test.js` → FAIL.
- [ ] **Step 3:** Sửa. Test e2e HD của V4b: `option` giả trả về mang `from` là uuid, thân PUT nháp phải giữ đúng uuid đó, chip sau khi tải lại vẫn «Từ câu trả lời HD-…».
- [ ] **Step 4:** PASS, `npm test && npm run lint`. Commit `fix: keep the question id as the origin of an option so its file is checked again`.

### Task 2: Hàm thuần

**Files:** Create `app/server/basisPath.js`, `basisPath.test.js`. Modify `app/server/rules.js` (export `firedRules`), `rules.test.js`, `DESIGN.md` (mục Basis path).

**Interfaces (Produces):**
- `firedRules(ruleSet, facts) -> rule[]` theo thứ tự trong bộ, dùng `whenTruth`.
- `ruleOfItem(fired, key) -> rule | null`: quy tắc **cuối** có `add-doc` với `doc.key === key` hoặc `require-doc` với `key`.
- `originOf(rule, facts, ruleSet) -> from | null`: `from` của lựa chọn **người dân đã chọn** mà quy tắc dùng.
- `itemPath({ key, service, ruleSet, facts, knowledge, approvals, now }) -> step[] | null`; `null` khi không có quy tắc.
- `answerPath({ result, knowledge, now }) -> step[] | null`: thủ tục, tối đa 3 Điều (Điều mà KT trích đứng trước), tối đa 2 KT. Chỉ có mỗi thủ tục thì `null`.
- `pathText(steps) -> string` để đọc to.
- `knowledge`: `Map<from, { id, title, approvedAt }>` cho Tiền kiểm; `Map<KT, { id, title, approvedAt, citations }>` cho Hỏi đáp. `approvals`: `{ rulesAt: iso | null }`.
- Kiểu `step`:

```js
{ kind: 'answer', label }                     // nhãn lựa chọn
{ kind: 'service', code, name }
{ kind: 'rule', text, approvedOn? }           // YYYY-MM-DD, chỉ khi sổ duyệt có
{ kind: 'article', id, quote? }
{ kind: 'knowledge', id, title, approvedOn, today }  // approver luôn là «Lãnh đạo Sở», viết ở màn
```

- [ ] **Step 1: Test thất bại.**
  - `a file path runs from the answer to the approved entry`: `kind` lần lượt `['answer', 'service', 'rule', 'article', 'knowledge']`, `today === true`.
  - `an option without a known entry ends the path at the article`.
  - `only the option the citizen chose gives an origin`; `a rule that did not fire is never in a path`; `the last rule that adds the paper wins`.
  - `an entry approved at 23:50 in Vietnam is yesterday at 00:10`: `approvedAt 2026-12-09T16:50:00Z`, `now 2026-12-09T17:10:00Z` → `today === false`, `approvedOn === '2026-12-09'`.
  - `a seeded rule set has no approval day`; `an answer that names only a ward has no path`.
  - `no path carries a code, an id or a name`: chuỗi JSON không khớp `/HD-|PCB-|[0-9a-f]{8}-[0-9a-f]{4}-|lanhdao|chuyenvien/`.
- [ ] **Step 2:** `node --test server/basisPath.test.js server/rules.test.js` → FAIL.
- [ ] **Step 3:** Viết; câu «Khi … thì …» tách từ `publicRules` thành `ruleSentence(rule, service, ruleSet)` export ở `publicRules.js` để hai nơi dùng chung.
- [ ] **Step 4:** PASS. Commit `feat: work out the basis path of a result from approved data`.

### Task 3: Đọc nguồn và gắn vào Tiền kiểm

**Files:** Create `app/server/basisSources.js`, `basisSources.test.js`. Modify `app/server/checklists.js` (`draftRow` trả thêm `loaded`; `checkPrecheck`, `createChecklist`, `loadChecklist`, `updateChecklist`), `app/server/routes/precheck.js`, `routes/checklists.js`, test của chúng.

**Interfaces (Produces):**
- `entriesOf({ gw, svc, origins }) -> Map<from, entry>`: câu hỏi theo id, hoặc theo mã với `from` cũ; theo `merged_into` một lần; rồi `knowledge_items`, theo `replaced_by` tối đa 3 lần. Không có `origins` thì không gọi `gw`. Mỗi giá trị `from` phải khớp uuid hoặc mã HD trước khi vào đường dẫn.
- `rulesApprovedAt({ gw, svc, code }) -> iso | null`: `/data/approval_events?kind=eq.quy-tac&ref=eq.<code>&select=at&order=seq.desc&limit=1`.
- `withPaths({ gw, svc, loaded, checklist, precheck, now, log }) -> precheck`: thêm `paths: [{ key, steps }]` cho `missing` kind `paper` và giấy bắt buộc đã có; không có đường nào thì `paths: []`. Ném lỗi bên trong thì ghi log và trả `precheck` cũ. `precheck` null thì trả null.
- `speech.paths: { [key]: speechFor(pathText(steps), signer) }` ở route `check`.

- [ ] **Step 1: Test thất bại:** `a merged question gives the entry of the one it joined`; `a replaced entry gives the entry in force`; `a replacement loop stops`; `no origin asks the platform nothing`; `a malformed origin is never put in a path`; `an unreadable questions table leaves the check without paths and still 200`; `check, save and reopen give the same paths`; `a re-check does not read paths`; `the check answer holds no HD code and no uuid`.
- [ ] **Step 2:** `node --test server/basisSources.test.js server/checklists.test.js server/routes/precheck.test.js server/routes/checklists.test.js` → FAIL.
- [ ] **Step 3:** Viết. **Step 4:** PASS. Commit `feat: explain each paper of a pre-check with its basis path`.

### Task 4: Đường của câu trả lời Hỏi đáp

**Files:** Modify `app/server/routes/public.js` (`createAnswerer`, sau `ask`), `routes/public.test.js`.

**Interfaces:** Kết quả `kind: 'answer'` thêm `path: step[]` khi `answerPath` khác null; `viaOffice: true` khi có mắt xích KT. KT đọc theo `id=in.(…)` từ trích dẫn `hoi-dap:`. Route MCP nhận cùng `path` (dữ liệu công khai). Câu hỏi với ngày xem khác hôm nay vẫn tính «hôm nay» thật.

- [ ] **Step 1: Test thất bại:** `an answer that cites an approved entry carries its path`; `an answer with no entry carries no viaOffice`; `an unreadable entry leaves the answer without a path`; `a clarify or a no-basis reply has no path`.
- [ ] **Step 2:** FAIL. **Step 3:** Viết. **Step 4:** PASS. Commit `feat: carry the basis path of an answer`.

### Task 5: Màn hình

**Files:** Create `app/web/components/basis/BasisPath.js`, `app/web/lib/basisPath.js`, `basisPath.test.js`, `app/web/app/screens/basis.css` (import ở `app/web/app/layout.js` cạnh `./screens/precheck.css`). Modify `ResultStep.js`, `PrecheckSheet.js` nơi truyền `precheck`, `AnswerCard.js`, `app/web/lib/blocks.js`, `e2e/tien-kiem.spec.mjs`, `e2e/hoi-dap.spec.mjs`, `e2e/chu-lon.spec.mjs`.

**Interfaces:**
- `stepView(step, labels) -> { title, note, href, quote, fresh }`; `openKey(paths) -> key | null`: khoá đầu có KT `today`.
- `BasisPath({ steps, labels, fresh, read })`: `<ol class="basis-path">`; đường nối là `::before` hay SVG `aria-hidden`. Đoạn trích mở bằng `CiteQuote`.
- «Vì sao?» là `Disclosure`, đóng sẵn trừ `openKey`. Reveal 60 ms mỗi mắt xích, một lần cho mỗi kết quả mới; mở gấp không chạy lại.

- [ ] **Step 1: Test thất bại.** Unit: `openKey opens one entry at most`; `a step links to the page of its record` (`/id/hoi-dap/KT-0042`, `/thu-tuc?ma=1.004873`). e2e (`page.route` giả `check` và `ask`): `the paper taught today opens with its approved entry`; `a paper from a seeded rule stays closed and names no entry`; `the path is read with the keyboard alone`; `with reduced motion every step is there at once`; `at 360px and in Chữ lớn nothing overflows and buttons are 64px`; `an answer from an approved entry shows its chip and path`.
- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Viết. **Step 4:** Dựng lại `app`, PASS; xem ảnh 1440, 900, 360 px. Commit `feat: show a citizen why the machine knows`.

### Task 6: Vòng thật, tài liệu, PR

- [ ] e2e nối vòng, dữ liệu thật: người 1 gửi câu hỏi Tiền kiểm → chuyên viên trả lời → Lãnh đạo duyệt → giữ lựa chọn và quy tắc (soạn tay khi mô hình không đề xuất) → duyệt gói → hồ sơ người 1 thành «Còn thiếu» → người 2 cùng lựa chọn thấy «Sở vừa duyệt hôm nay». Test này thay test vòng khép kín của Task 20 nếu Task 20 chưa làm.
- [ ] `docs/adr/0042-duong-can-cu.md` (công khai KT, không công khai HD; vì sao `from` là id), README, `docs/architecture.md`, `CHANGELOG.md`.
- [ ] Bộ kiểm đầy đủ; Playwright `tien-kiem`, `hoi-dap`, `chu-lon`, `phieu`, `xuong`. Rà cả nhánh theo Review Focus, PR.

## Quyết định của người lập plan

- Không thêm `ruleId` vào kết quả `evaluateChecklist` như spec gợi ý: `firedRules` tính lại từ cùng hàm, nên không có khoá nội bộ nào phải lọc ra khỏi dữ liệu công khai.
- Một lượt đọc thêm cho sổ duyệt và cho `merged_into`, `replaced_by`; chỉ khi có `origins` hoặc có quy tắc kích hoạt.
- KT bị thay thì ngày và mã là của mục đang dùng, vì đó là điều Sở đang nói.
