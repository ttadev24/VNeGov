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
# Xưởng thủ tục PR 1: gói duyệt và khung 7 bước, kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Một thủ tục là một gói (thủ tục, quy tắc, quy trình) được trình một lần, duyệt hoặc trả một lần và có hiệu lực cùng một ngày; Xưởng thành chuỗi bước có thanh tiến độ, tự lưu, và bước «Rà và trình».

**Architecture:** Hai PR nối tiếp. **PR 1a** (`feat/goi-duyet`, Task 1 tới 5): cột `bundle` trên `api.drafts`, bảng phiên bản theo ngày cho quy tắc và quy trình, `approve_draft` và hàm đẩy phiên bản tới hạn mới; `server/bundles.js` trình, kiểm, duyệt, trả cả gói (dùng lại `submitDraft`, `approveDraft`, `returnDraft`); màn duyệt gom bản thảo cùng gói thành một thẻ. **PR 1b** (`feat/xuong-bay-buoc`, Task 6 tới 10): thanh bước, tự lưu, các bước ② ③ ④ ⑤ dựng lại từ thành phần cũ, bước ⑦. Bước ⑥ Chạy thử thuộc PR 4, nên PR này không hiện nó.

**Tech Stack:** Next.js (React `'use client'`), CSS theo DESIGN.md, Fastify BFF, PostgreSQL qua PostgREST (`gw`), Flowable (`duyet-ban-thao`, không đổi), `node:test`, Playwright.

**Spec:** `docs/design/2026-11-20-xuong-thu-tuc-design.md` (mục 5 và 9.1). Mockup: `docs/design/mockup/xuong-chay-thu.html` (thanh bước, thanh hành động).

## Global Constraints

- Mọi tệp mới có header Apache-2.0 đầy đủ của CLAUDE.md mục 2; không viết chuỗi SPDX ngoài header.
- `web/` và `server/` không import nhau (`npm run lint`).
- Không thư viện mới. Icon chỉ từ `@phosphor-icons/react`. Màu, chữ, khoảng cách chỉ từ token của DESIGN.md; sửa DESIGN.md trước code giao diện (Task 6).
- Đỏ `--accent` chỉ cho hành động chính; một nút chính mỗi lúc.
- Lời trên trang tiếng Việt, đúng nguyên văn trong kế hoạch này.
- Thứ tự phần trong gói luôn là `KIND_ORDER = ['thu-tuc', 'quy-tac', 'quy-trinh']`.
- Bản thảo `tri-thuc` không bao giờ thuộc gói.
- Vai `lanh-dao-so` không gọi bất kỳ đường ghi nào (không tự lưu).
- Commit: `<type>: <description>` tiếng Anh, một thay đổi mỗi commit, tác giả `toilact <dochithanh268@gmail.com>` hoặc `ttadev24 <tta24.dev@gmail.com>`, không `Co-authored-by`, không dấu vết công cụ AI. CHANGELOG `[Unreleased]` cùng commit với thay đổi người dùng thấy.
- Mỗi task chỉ chạy test tập trung (`node --test <file>`); toàn bộ `cd app && npm test`, `npm run lint`, `uvx --from 'reuse[charset-normalizer]' reuse lint`, `./scripts/test-sql.sh`, `./scripts/e2e.sh`, `./scripts/e2e-browser.sh` chạy ở Task 5 (PR 1a) và Task 10 (PR 1b).
- Mỗi PR: nhánh từ `main`, `gh pr create`, chờ CI, người dùng merge (`gh pr merge --merge`), rồi `git pull --ff-only`.

## Review Focus

1. **Duyệt gói dở dang rồi bấm lại**: lần đầu duyệt xong thủ tục rồi lỗi ở quy tắc; lần sau phải duyệt nốt quy tắc và quy trình, không phát hành thủ tục lần hai, không ghi sổ hai lần. Test ở Task 3.
2. **Trình gói khi một phần đã nằm chờ duyệt riêng từ trước** (ví dụ bộ quy tắc trình lẻ trước PR này): từ chối 409 với câu nói rõ phần nào, không tạo gói nửa vời. Test ở Task 3.
3. **Gói hẹn ngày**: trước ngày hiệu lực, người dân vẫn gặp quy tắc cũ cùng thủ tục cũ; tới ngày, cả ba lên cùng lúc. Test SQL ở Task 1, test đẩy phiên bản ở Task 2.
4. **Quy tắc kiểm theo thủ tục trong gói, không theo bản đang dùng**: quy tắc dùng giấy tờ vừa thêm trong cùng gói thì qua; quy tắc dùng giấy tờ vừa bị bỏ trong gói thì bị chặn. Test ở Task 3.
5. **Tự lưu đang chạy khi rời thủ tục hoặc khi bấm Trình**: thay đổi cuối không mất; Trình chờ lần lưu đang chạy xong rồi mới gửi. Test ở Task 7 (hàm thuần) và e2e ở Task 10.

---

## PR 1a: gói duyệt (`feat/goi-duyet`)

### Task 1: SQL: khoá gói, phiên bản theo ngày cho quy tắc và quy trình

**Files:**
- Create: `app/sql/030_bundles.sql`
- Create: `app/sql/tests/030_bundles_test.sql`

**Interfaces:**
- Produces:
  - Cột `api.drafts.bundle uuid` (null với bản lẻ), chỉ mục `drafts_bundle_idx ON api.drafts (bundle) WHERE bundle IS NOT NULL`.
  - Bảng `api.service_rule_versions (service_code text REFERENCES api.services(code), effective_from date, body jsonb NOT NULL, approved_by text NOT NULL, approved_seq bigint, PRIMARY KEY (service_code, effective_from))`.
  - Bảng `api.service_workflow_versions (service_code text REFERENCES api.services(code), effective_from date, body jsonb NOT NULL, approved_by text NOT NULL, draft_id uuid, approved_seq bigint, PRIMARY KEY (service_code, effective_from))`.
  - Cả hai: `REVOKE ALL FROM app_user`, `GRANT SELECT TO app_service` (như `service_workflows`).
  - `api.approve_draft(p jsonb)` thay bản ở 028 (giữ nguyên mọi nhánh khác): với `quy-tac` và `quy-trinh`, `from_day := coalesce(d.effective_from, (p->>'today')::date)`; luôn ghi dòng phiên bản (`ON CONFLICT (service_code, effective_from) DO UPDATE`); chỉ ghi đè `service_rules` / `service_workflows` khi `from_day <= today`. Trả `effective_from` cho cả ba loại.
  - `api.promote_due_parts(p jsonb) RETURNS jsonb`, `SECURITY DEFINER`, `p = {today}`: với mỗi thủ tục, lấy dòng phiên bản mới nhất có `effective_from <= today` của từng bảng; ghi đè bảng đang dùng khi `body` khác. Trả `{"rules": [mã…], "workflows": [mã…]}` đã đổi. `GRANT EXECUTE TO app_service`.
  - Ghi chú đầu 030: "approve_draft giữ cùng thân với 021/028 cộng nhánh phiên bản; sửa một chỗ thì sửa các chỗ kia."

- [ ] **Step 1: Viết test SQL** `030_bundles_test.sql` theo kiểu 028 (BEGIN … `SET LOCAL ROLE app_service` … `ROLLBACK`), các ASSERT:
  - Duyệt bản `quy-tac` có `effective_from = '2026-12-01'` với `today = '2026-11-20'`: có dòng ở `service_rule_versions`, **`service_rules` vẫn là bản cũ**.
  - Cùng tình huống cho `quy-trinh`: `service_workflows` vẫn bản cũ.
  - Bản `quy-tac` không có `effective_from`: `service_rules` đổi ngay (hành vi cũ giữ nguyên).
  - `api.promote_due_parts('{"today":"2026-11-30"}')` không đổi gì; với `"2026-12-01"` thì `service_rules` và `service_workflows` thành bản mới và kết quả liệt kê đúng mã.
  - Gọi `promote_due_parts` lần hai cùng ngày trả mảng rỗng.
  - `app_user` không SELECT được hai bảng mới.
- [ ] **Step 2:** `./scripts/test-sql.sh` → test 030 FAIL (bảng chưa có).
- [ ] **Step 3:** Viết `030_bundles.sql` đúng Interfaces trên; cuối tệp `NOTIFY pgrst, 'reload schema';`.
- [ ] **Step 4:** `./scripts/test-sql.sh` → mọi tệp PASS (kể cả 021, 028 cũ).
- [ ] **Step 5:** Commit `feat: date rule sets and workflows like procedures and group drafts into bundles`.

### Task 2: Đẩy quy tắc và quy trình tới hạn

**Files:**
- Modify: `app/server/versions.js`, `app/server/index.js:229-237`
- Test: `app/server/versions.test.js`

**Interfaces:**
- Consumes: `api.promote_due_parts` (Task 1).
- Produces: `promoteDueParts({ gw, svc, today = todayVN(), log }) -> Promise<{ rules: string[], workflows: string[] }>`; lỗi thì `log.error` và trả `{ rules: [], workflows: [] }`, không ném.

- [ ] **Step 1: Test** `promoteDueParts posts today to the rpc and returns the changed codes` (gw giả nhận `POST /data/rpc/promote_due_parts` với `{ p: { today: '2026-12-01' } }`, trả `{ rules: ['1.004873'], workflows: [] }`), và `promoteDueParts logs and returns empty lists when the rpc fails`.
- [ ] **Step 2:** `cd app && node --test server/versions.test.js` → FAIL.
- [ ] **Step 3:** Viết hàm; trong `promote()` của `index.js` gọi `promoteDueParts` **sau** `promoteDueVersions` (thủ tục lên trước, quy tắc sau).
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5:** Commit `feat: promote due rule sets and workflows with the hourly version promotion`.

### Task 3: `server/bundles.js`: trình, kiểm, duyệt, trả cả gói

**Files:**
- Create: `app/server/bundles.js`, `app/server/bundles.test.js`
- Modify: `app/server/drafts.js` (`COLUMNS` thêm `bundle`; `draftView` thêm `bundle: row.bundle ?? null`; `createDraft`/`updateDraft` lưu `effective_from` cho cả `thu-tuc`, `quy-tac`, `quy-trinh`; `draftErrors` và `ruleErrors` nhận thêm tham số tuỳ chọn `service`: khi có thì `validateRuleSet` dùng nó thay `jsonld` đang dùng)

**Interfaces:**
- Consumes: `submitDraft`, `approveDraft`, `returnDraft`, `draftErrors`, `createDraft` từ `drafts.js`; `contentHash` từ `knowledge.js`.
- Produces (tất cả `export`):
  - `KIND_ORDER = ['thu-tuc', 'quy-tac', 'quy-trinh']`, `PART_LABEL = { 'thu-tuc': 'Thủ tục', 'quy-tac': 'Quy tắc', 'quy-trinh': 'Quy trình' }`.
  - `bundleParts({ gw, token, code }) -> Promise<Array<{ kind, row, changed: boolean }>>`: phần thủ tục lấy `services.draft` (không có thì không có phần); quy tắc, quy trình lấy bản thảo đang mở (`nhap` hoặc `tra-ve`) của mã đó. `changed` khi `contentHash(body)` khác bản đang dùng (`services.jsonld`, `service_rules.body`, `service_workflows.body`) hoặc chưa có bản đang dùng.
  - `checkBundle({ gw, token, code, now }) -> Promise<{ parts: Array<{ kind, changed }>, blockers: Array<{ kind, message }> }>`: chạy `draftErrors` trên mọi phần đã đổi; quy tắc kiểm theo thủ tục trong gói khi có. Không ghi gì.
  - `submitBundle({ gw, token, code, effectiveFrom, user, now, log }) -> Promise<{ bundle: string, submitted: string[] }>`.
  - `bundleRows({ gw, token, bundle }) -> Promise<Row[]>` theo `KIND_ORDER`.
  - `approveBundle({ gw, token, bundle, user, now, sync, putFile, log }) -> Promise<{ status: 'da-duyet', parts: Array<{ kind, ref, effectiveFrom }> }>`.
  - `returnBundle({ gw, token, bundle, reason, log }) -> Promise<{ status: 'tra-ve' }>`.
- Quy tắc của `submitBundle`, theo thứ tự: (1) bất kỳ loại nào của mã đã có bản `cho-duyet` → `HttpError(409, 'Phần «<PART_LABEL>» của thủ tục <mã> đang chờ duyệt. Hãy chờ Lãnh đạo Sở duyệt hoặc trả về.')`; (2) không phần nào đổi → `HttpError(422, 'Chưa có thay đổi nào để trình.')`; (3) `checkBundle` có chặn → 422 kèm `errors` dạng `«<PART_LABEL>»: <câu>`; (4) tạo `bundle = crypto.randomUUID()`; phần thủ tục tạo hoặc cập nhật bản thảo `thu-tuc` như `submitNow` của `page.js` đang làm; gắn `bundle` và `effective_from = effectiveFrom ?? null` cho mọi phần đã đổi; (5) `submitDraft` từng phần theo `KIND_ORDER`. Lỗi giữa chừng: các phần đã `cho-duyet` vẫn chung `bundle`; gọi lại `submitBundle` thì bước (1) báo đúng, nên trình nốt bằng cách gọi `submitBundle` với cờ nội bộ `resume` (chỉ trình các phần cùng `bundle` còn `nhap`). Ghi rõ trong JSDoc.
- Quy tắc của `approveBundle`: không có dòng → 404 `'Không tìm thấy gói'`; người duyệt là người soạn của bất kỳ phần nào → 409 `'Người duyệt phải khác người soạn'`; chạy `draftErrors` cho mọi phần còn `cho-duyet` (quy tắc kiểm theo thủ tục của gói) **trước khi** duyệt phần nào, có lỗi → 422 không duyệt gì; rồi `approveDraft` từng phần theo `KIND_ORDER` (phần đã `da-duyet` chỉ đóng task, như `approveDraft` đang làm).
- `returnBundle`: lý do 5 tới 500 ký tự; `returnDraft` từng phần còn `cho-duyet`.

- [ ] **Step 1: Test** trong `bundles.test.js` (gw giả như `drafts.test.js`):
  - `submitBundle refuses with 409 naming the part when a rule set of the code already waits for approval`
  - `submitBundle refuses with 422 when nothing differs from what is in force`
  - `submitBundle submits only the changed parts, in KIND_ORDER, under one bundle id and one effective day`
  - `checkBundle passes a rule that needs a document added in the same bundle and blocks one whose document the bundle removes`
  - `approveBundle approves nothing when one part fails its checks`
  - `approveBundle after a partial first run approves the rest and publishes the procedure once`
  - `approveBundle refuses the drafter of any part`
  - `returnBundle returns every waiting part with the same reason`
- [ ] **Step 2:** `cd app && node --test server/bundles.test.js` → FAIL.
- [ ] **Step 3:** Viết `bundles.js` và sửa `drafts.js` theo Interfaces.
- [ ] **Step 4:** `node --test server/bundles.test.js server/drafts.test.js` → PASS.
- [ ] **Step 5:** Commit `feat: submit, check, approve and return a procedure bundle as one`.

### Task 4: Đường API của gói

**Files:**
- Modify: `app/server/routes/drafts.js`, `app/server/routes/roles.test.js` (`GUARDED` thêm `'/api/bundles'`)
- Test: `app/server/routes/drafts.test.js`

**Interfaces:**
- Consumes: Task 3.
- Produces:
  - `GET  /api/designer/services/:code/check` (`staffAny`) → `checkBundle`.
  - `POST /api/designer/services/:code/submit` (`cvOnly`), body `{ effectiveFrom: 'YYYY-MM-DD' | null }` (sai dạng ngày → 400 `'Ngày hiệu lực không hợp lệ'`) → `submitBundle`.
  - `POST /api/bundles/:id/approve` (`ldOnly`) → `approveBundle`.
  - `POST /api/bundles/:id/return` (`ldOnly`, `bodyLimit: 4096`), body `{ reason }` → `returnBundle`.
  - `:id` không phải UUID → 400.

- [ ] **Step 1: Test** route: mỗi đường gọi đúng hàm với tham số đã đọc; vai sai → 403; `:id` sai → 400; ngày sai → 400.
- [ ] **Step 2:** FAIL. **Step 3:** viết route. **Step 4:** `node --test server/routes/drafts.test.js server/routes/roles.test.js` → PASS.
- [ ] **Step 5:** Commit `feat: expose the bundle check, submit, approve and return routes`.

### Task 5: Màn duyệt gom gói thành một thẻ; đóng PR 1a

**Files:**
- Modify: `app/web/lib/approvals.js`, `app/web/lib/approvals.test.js`, `app/web/app/(so)/so/duyet/page.js` (`Body`), `CHANGELOG.md`, `docs/architecture.md`
- Create: `docs/adr/0036-goi-duyet-thu-tuc.md` (gói một quyết định, phiên bản theo ngày cho quy tắc và quy trình; cập nhật dòng trạng thái của ADR 0010 nếu cần)

**Interfaces:**
- Consumes: `draftView.bundle` (Task 3), `/bundles/:id/approve|return` (Task 4).
- Produces: trong `approvalItems`, mọi bản thảo có `bundle` khác null gom thành **một** mục `{ key: 'b:<bundle>', kind: 'bundle', group: 'procedure', id: bundle, path: '/bundles/<bundle>', ref, title, parts: [{ kind, title, body }] theo KIND_ORDER, effectiveFrom, draftedBy, updatedAt: mới nhất }`. `title` = tên trong phần thủ tục kèm mã (`'<tên> (<mã>)'`), không có phần thủ tục thì `'Gói thủ tục <mã>'`. `KIND_LABEL.bundle = 'Gói thủ tục'`. `effectsFor` cho `bundle`: dòng "Cả gói có hiệu lực cùng ngày" kèm ngày (hoặc "từ ngày duyệt"), dòng "Người dân gặp thủ tục, quy tắc và quy trình mới cùng lúc", và `LEDGER`.

- [ ] **Step 1: Test** `approvalItems folds the drafts of one bundle into one item ordered thủ tục, quy tắc, quy trình`, `a draft without a bundle stays its own item`, `effectsFor a bundle names one effective day for all parts`.
- [ ] **Step 2:** FAIL. **Step 3:** viết; `Body` của trang duyệt hiện từng phần dưới một `h3` (`Thủ tục`, `Quy tắc`, `Quy trình`) bằng các khối hiển thị đã có. **Step 4:** PASS.
- [ ] **Step 5:** CHANGELOG `[Unreleased]`: "Lãnh đạo Sở duyệt hoặc trả một thủ tục cùng quy tắc và quy trình của nó như một gói; cả gói có hiệu lực cùng một ngày." ADR 0036, `docs/architecture.md` (mục bản thảo và duyệt).
- [ ] **Step 6:** Chạy đủ: `cd app && npm test && npm run lint`, `uvx --from 'reuse[charset-normalizer]' reuse lint`, `./scripts/test-sql.sh`, `./scripts/e2e.sh` → PASS.
- [ ] **Step 7:** Commit `feat: show a procedure bundle as one card on the approval screen`; push, mở PR `feat/goi-duyet`.

---

## PR 1b: khung 7 bước (`feat/xuong-bay-buoc`, sau khi PR 1a merge)

### Task 6: DESIGN.md trước code

**Files:**
- Modify: `DESIGN.md`: mục Xưởng (~dòng 390), Action bar (~357: "both tabs of a Xưởng procedure" thành thanh hành động của các bước), thứ tự cột Thủ tục (bỏ), thêm thành phần **Step bar** (thanh bước): trạng thái `todo`/`done`/`warn` có icon và chữ, `aria-current="step"`, dưới 1024px thành dòng "Bước n/m · <tên>" kèm `<select>`.
- Add: `docs/design/2026-11-20-xuong-pr1-plan.md` nếu đang ở worktree.

- [ ] **Step 1:** Sửa DESIGN.md đúng các điểm trên, có checklist của DESIGN.md cho thành phần mới.
- [ ] **Step 2:** Commit `docs: describe the step bar and the seven steps of the workshop`.

### Task 7: Hàm thuần của khung bước và tự lưu

**Files:**
- Create: `app/web/lib/wizard.js`, `app/web/lib/wizard.test.js`, `app/web/lib/useAutosave.js`

**Interfaces:**
- Produces:
  - `STEPS = [{ id: 'bat-dau', label: 'Bắt đầu' }, { id: 'thong-tin', label: 'Thông tin' }, { id: 'giay-to', label: 'Giấy tờ và tờ khai' }, { id: 'quy-tac', label: 'Quy tắc' }, { id: 'quy-trinh', label: 'Quy trình' }, { id: 'ra-trinh', label: 'Rà và trình' }]` (PR 4 chèn `chay-thu` trước `ra-trinh`).
  - `visibleSteps({ isNew }) -> Step[]`: bỏ `bat-dau` khi `!isNew`. Số thứ tự hiển thị là vị trí trong mảng này.
  - `firstStep({ isNew }) -> 'bat-dau' | 'ra-trinh'`.
  - `stepState(id, { service, isNew, hasRules, hasWorkflow, blockers }) -> 'todo' | 'done' | 'warn'`:
    - `bat-dau`: `done` khi `!isNew`, ngược lại `todo`.
    - `thong-tin`: `warn` khi có blocker `kind === 'thu-tuc'`; `done` khi `name`, `processingTime`, `offers.price` đều có; còn lại `todo`.
    - `giay-to`: `done` khi `documentsRequired.length > 0` và `x:fields.length > 0`; còn lại `todo`.
    - `quy-tac`: `warn` khi có blocker `quy-tac`; `done` khi `hasRules`; còn lại `todo`.
    - `quy-trinh`: `warn` khi có blocker `quy-trinh`; `done` khi `hasWorkflow`; còn lại `todo`.
    - `ra-trinh`: luôn `todo`.
  - `stepAfter(steps, id, dir) -> id | null` (dir `1` hoặc `-1`).
  - `autosaveReady(service) -> boolean`: `identifier` khớp `/^[a-z0-9.\-]{3,40}$/`, `name.trim()` khác rỗng, `x:jurisdiction` thuộc `['noi-cu-tru', 'bat-ky']` (đúng điều kiện `PUT /api/designer/services/:code` nhận).
  - `useAutosave({ value, ready, save, delay = 1500 }) -> { status: 'idle' | 'saving' | 'saved' | 'error', savedAt: Date | null, flush: () => Promise<void>, retry: () => void }`: lưu `delay` ms sau thay đổi cuối khi `ready`; không chạy hai lần lưu cùng lúc (thay đổi trong lúc lưu thì lưu tiếp sau đó); `flush()` lưu ngay và chờ xong (dùng trước khi Trình và trước khi rời thủ tục).
- [ ] **Step 1: Test** `wizard.test.js`: mỗi luật của `stepState` một assert; `visibleSteps` bỏ `bat-dau` với thủ tục đã có; `firstStep`; `stepAfter` ở hai đầu trả `null`; `autosaveReady` sai khi thiếu tên, mã sai dạng, nơi nộp lạ. Phần hẹn giờ của `useAutosave` tách thành hàm thuần `nextSave({ changedAt, now, delay, saving }) -> 'wait' | 'save' | 'queue'` và test nó (thay đổi khi đang lưu → `'queue'`).
- [ ] **Step 2:** FAIL. **Step 3:** viết. **Step 4:** `node --test web/lib/wizard.test.js` PASS.
- [ ] **Step 5:** Commit `feat: add the pure step and autosave rules of the workshop`.

### Task 8: Thanh bước và thanh hành động; dựng lại ② ③ ⑤

**Files:**
- Create: `app/web/app/(so)/thiet-ke/StepBar.js`, `app/web/app/(so)/thiet-ke/ActionBar.js`
- Modify: `app/web/app/(so)/thiet-ke/page.js`, `FormParts.js` (nhận `CitationWarnings` chuyển từ `Workshop.js`), `RulesTab.js`, `WorkflowTab.js`, CSS Xưởng (tệp đang chứa `.workshop`, `.proc-tabs`)
- Delete: `app/web/app/(so)/thiet-ke/Workshop.js`, `WorkshopFooter.js` (phần còn dùng chuyển sang `ActionBar.js`: `useFootHeight`, câu xác nhận tại chỗ, câu hỏi «Tra mã»)

**Interfaces:**
- Consumes: Task 7.
- Produces:
  - `<StepBar steps current states onPick />`: `nav aria-label="Các bước của thủ tục"`; mỗi bước là `button` có số, tên, icon trạng thái (`Check` cho `done`, `Warning` cho `warn`) và chữ ẩn cho trình đọc màn hình ("đã xong", "có điều cần xem"); bước đang mở có `aria-current="step"`. Dưới 1024px (`useWide` của `lib/useWide.js`): dòng "Bước n/m · <tên>" và `<select>`.
  - `<ActionBar prev next status question onPrev onNext primary />`: dính đáy, đo chiều cao như `useFootHeight` cũ; giữ câu xác nhận tại chỗ (alertdialog) của `WorkshopFooter`; nút trái «‹ <tên bước trước>», giữa dòng trạng thái, phải «<tên bước sau> ›» hoặc nút chính của bước.
- Bố cục từng bước (mọi panel vẫn mount, chỉ `hidden`, như hiện nay, để giữ trạng thái kéo thả, bộ đọc, ô đang gõ):
  - ① `bat-dau` (chỉ thủ tục mới): ô Mã + «Tra mã» + dòng kết quả tra + «Hoàn tác» (chuyển nguyên từ code slot của `page.js`). PR 3 thêm tài liệu và «Phác thủ tục».
  - ② `thong-tin`: «Thông tin chung», «Nơi nộp», «Căn cứ pháp lý».
  - ③ `giay-to`: `DocumentList`, `FieldList`, «Mẫu tờ khai» (`ReadButton`, `Applied`, `Provenance`); bộ đọc mở thì chiếm chỗ nội dung bước ③.
  - ④ `quy-tac`: `RulesTab` bỏ `RulesFooter` (bỏ Lưu nháp, Trình duyệt, Quay lại riêng), tự lưu bản thảo `quy-tac` bằng `useAutosave` (dùng lại hàm tạo/cập nhật bản thảo ở dòng ~230), báo trạng thái lên `ActionBar` qua prop `onStatus`.
  - ⑤ `quy-trinh`: `WorkflowTab` bỏ nút gửi duyệt riêng, tự lưu bằng `persist` sẵn có; `StepList` («Các bước giải quyết», `x:steps`) chuyển xuống dưới biểu đồ; «Đưa vào các bước của thủ tục» vẫn như cũ.
  - Thủ tục đã có mở ở `ra-trinh` (Task 9); thủ tục mới mở ở `bat-dau`.
  - «Quay lại danh sách» nằm ở đầu trang (cạnh tên thủ tục), gọi `flush()` của mọi tự lưu trước khi đóng; lưu lỗi thì hỏi «Bỏ thay đổi chưa lưu?» như câu `discard` hiện nay.
  - Thủ tục chính: tự lưu bằng `useAutosave({ value: s, ready: !readOnly && reading === null && autosaveReady(s), save })`, `save` là hàm `save()` sẵn có. Bỏ nút «Lưu nháp». Vai `lanh-dao-so`: không gọi `useAutosave` ghi (ready luôn false).
- [ ] **Step 1:** Sửa e2e `e2e/xuong.spec.mjs`: `openRules` bấm bước «Quy tắc» trên thanh bước thay cho tab; test "the procedure tab still saves a draft" thành `an edit to the fee is saved on its own and survives a reload`. Chạy `./scripts/e2e-browser.sh e2e/xuong.spec.mjs` → FAIL.
- [ ] **Step 2:** Viết `StepBar`, `ActionBar`, dựng lại `page.js`, sửa `RulesTab`, `WorkflowTab`, CSS; xoá `Workshop.js`, `WorkshopFooter.js`.
- [ ] **Step 3:** `cd app && npm run lint && node --test web/lib/*.test.js` PASS; e2e Step 1 PASS.
- [ ] **Step 4:** Kiểm mắt 1440px, 1280px, 375px, vai Lãnh đạo (chỉ đọc).
- [ ] **Step 5:** Commit `feat: turn the workshop into steps with a step bar and autosave`.

### Task 9: Bước ⑦ Rà và trình

**Files:**
- Create: `app/web/app/(so)/thiet-ke/StepReview.js`
- Modify: `app/web/app/(so)/thiet-ke/page.js` (bỏ `submitNow`, câu hỏi `submit` cũ chuyển vào đây)

**Interfaces:**
- Consumes: `GET /designer/services/:code/check`, `POST /designer/services/:code/submit` (Task 4); `stepState`, `flush` (Task 7).
- Produces: `<StepReview code service states blockers warnings onGo effective setEffective />`. Lời trên trang:
  - Thẻ mỗi bước ②…⑤: tên bước, trạng thái, một dòng tóm tắt (② "<tên> · <thời hạn> · <lệ phí> đồng"; ③ "<n> giấy tờ · <m> mục người dân khai"; ④ "<n> quy tắc" hoặc "Chưa có quy tắc"; ⑤ "<n> bước" hoặc "Chưa có quy trình"), nút «Sửa».
  - Khối chặn: tiêu đề "Cần sửa trước khi trình", mỗi dòng `«<phần>»: <câu>`, bấm thì sang bước tương ứng (`thu-tuc` → `thong-tin`, `quy-tac` → `quy-tac`, `quy-trinh` → `quy-trinh`).
  - Khối cảnh báo (không chặn): Điều luật chưa có hiệu lực (`pendingWarnings` sẵn có); "Chưa có thay đổi nào để trình." khi mọi phần `changed === false` (nút Trình bị tắt kèm câu này).
  - Ô "Ngày hiệu lực của cả gói (để trống là ngày duyệt)", `input type="date"`.
  - Nút chính «Trình duyệt» trong `ActionBar`; bấm thì `flush()` mọi tự lưu, rồi câu xác nhận "Trình gói thủ tục cho Lãnh đạo Sở?" kèm dòng "Gồm: <các phần đã đổi>. Cả gói có hiệu lực <từ ngày …| từ ngày duyệt>."; đồng ý thì `POST submit`; xong thì "Đã trình gói thủ tục <mã>. Lãnh đạo Sở duyệt xong, cả gói có hiệu lực <…>." Lỗi 409/422 hiện ở hộp lỗi như hiện nay, kèm «Thử lại».
  - `check` gọi lại mỗi khi mở bước ⑦ và sau mỗi lần tự lưu xong trong lúc đang ở ⑦.
- [ ] **Step 1: e2e** trong `e2e/xuong.spec.mjs`: `an existing procedure opens on the review step`; `a changed fee is submitted as a bundle and the Lãnh đạo approves it as one card` (Chuyên viên sửa lệ phí ở ②, sang ⑦, Trình; tài khoản `ld` mở `/so/duyet`, thấy một thẻ "Gói thủ tục", duyệt; dọn dữ liệu trong `beforeAll` như các test sẵn có). Chạy → FAIL.
- [ ] **Step 2:** Viết `StepReview`. **Step 3:** e2e PASS.
- [ ] **Step 4:** Commit `feat: review every part of a procedure and submit it as one bundle`.

### Task 10: Tài liệu và đóng PR 1b

**Files:**
- Modify: `README.md` (đoạn mô tả Xưởng), `CHANGELOG.md`, `docs/architecture.md` (Xưởng), `e2e/pages.spec.mjs` nếu nó nhắc tên tab cũ

- [ ] **Step 1:** CHANGELOG `[Unreleased]`: "Xưởng thủ tục thành các bước có thanh tiến độ, tự lưu, và bước «Rà và trình» gửi cả gói một lần." README và architecture tả đúng các bước.
- [ ] **Step 2:** Chạy đủ: `cd app && npm test && npm run lint`, reuse lint, `./scripts/e2e.sh`, `./scripts/e2e-browser.sh` → PASS.
- [ ] **Step 3:** Commit `docs: describe the stepped workshop`; push, mở PR `feat/xuong-bay-buoc`.
