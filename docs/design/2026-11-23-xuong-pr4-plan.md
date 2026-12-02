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
# Xưởng thủ tục PR 4: ⑥ Chạy thử, kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ở bước ⑥ cán bộ chọn một bộ hồ sơ mẫu (hoặc thả tệp của mình), bấm «Chạy»: quy trình đang soạn được sinh thành BPMN, triển khai lên Flowable thật, BFF chạy thật ba việc AI, dừng ở mỗi cổng người chốt cho cán bộ chọn nhánh, rồi hiện bảng kết quả; ⑦ biết lượt chạy mới nhất có khớp bản quy trình đang trình hay không.

**Architecture:** `toBpmn(luong, { key })` (thuần, `app/server/toBpmn.js`) sinh XML: mọi bước trừ `start`/`end` là user task có `id` = `t-<step.id>`; bước có hơn một `next` đi qua exclusive gateway rẽ theo biến `branch`. `app/server/trialRun.js` điều phối theo cách `vong-tra-loi` (ADR 0027): Flowable giữ trạng thái, BFF đọc task đang mở, chạy việc AI (`app/server/trialJobs.js`) hoặc cho bước người thường đi qua ngay, dừng ở `gate`/`decision`. Mỗi lượt là một dòng `api.trial_runs` (migration `031`), nhật ký và kết quả ở cột `state`/`result`; tệp cán bộ thả chỉ ở `Map` trong bộ nhớ BFF. Trình duyệt hỏi định kỳ `GET …/trials/:id` mỗi 1 giây và **phát lại** nhật ký theo đồng hồ trình bày (`web/lib/trialView.js`): máy chủ đi qua bước người thường tức thì, đồng hồ, tạm dừng, ×1/×5 chỉ là cách trình bày.

**Tech Stack:** Fastify BFF, Flowable REST 7.1.0 qua gateway `/workflow/*` (`app/server/workflow.js`), PostgreSQL qua PostgREST (`gw`), Next.js (React `'use client'`, SVG), `@phosphor-icons/react` (đã có), `node:test`, Playwright.

**Spec:** `docs/design/2026-11-20-xuong-thu-tuc-design.md` mục 8 (8.1, 8.2), 5.4 (cảnh báo «chưa chạy thử»), 6 (chuyển động), 10 mục 4, 11. Mockup: `docs/design/mockup/xuong-chay-thu.html`.

**Nhánh:** `feat/xuong-chay-thu`, tạo từ `main` (`37be95a` hoặc mới hơn).

## Global Constraints

- Mọi tệp mới có header Apache-2.0 đầy đủ theo CLAUDE.md mục 2, không có dòng mô tả tệp sau header; không viết chuỗi SPDX ngoài header. JSON mới trong `app/data/` đã nằm trong `**/*.json` của `REUSE.toml`.
- Không thêm thư viện, không thêm dịch vụ Docker, không thêm biến môi trường bắt buộc. Biến mới có mặc định: `TRIAL_MAX_AGE_MINUTES` (mặc định `120`). `web/` và `server/` không import nhau (`npm run lint`).
- **Task có giao diện (1, 8) gọi skill `design-taste-frontend` trước khi viết code giao diện.** `DESIGN.md` thắng khi hai bên khác nhau; sửa DESIGN.md trước code (Task 1). Chuyển động chỉ ở Chạy thử; `prefers-reduced-motion: reduce` tắt nhịp thở và trượt bảng, thông tin không phụ thuộc chuyển động.
- Khoá quy trình Flowable `thu-<mã>` (ví dụ `thu-1.004873`); tên deployment do `deployProcesses` đặt (`<key>-<16 ký tự sha256 của XML>`), trùng thì bỏ qua. Không đổi `vong-tra-loi`, `duyet-ban-thao`.
- Nguồn dữ liệu của lượt chạy: thủ tục `services.draft ?? services.jsonld`; quy tắc: bản thảo `quy-tac` mở (`nhap`, `tra-ve`) ?? `service_rules.body`; quy trình: bản thảo `quy-trinh` mở ?? `service_workflows.body`. Không có quy trình hoặc `structureErrors` khác rỗng: 409 «Quy trình chưa chạy được: <lỗi đầu tiên>» (không có quy trình: «Chưa có quy trình để chạy thử»).
- Mã băm quy trình của lượt chạy: `contentHash(body)` (`app/server/knowledge.js`) của đúng `body` đã chạy, cùng hàm `bundles.js` dùng để so phần đổi.
- Nhà cung cấp AI theo nguồn tệp: bộ mẫu dùng như hiện có (`readWithVision` khi `paperProvider() === 'anthropic'`, không thì `readPaper` với `localChat`; `soan` dùng `chat`). Lượt có tệp cán bộ thả: **chỉ** `readPages` + `readPaper` với `localChat`, `soan` với `localChat`, không bao giờ `visionChat`/`chat`.
- Tệp cán bộ thả: tối đa 5, mỗi tệp ≤ `MAX_UPLOAD`, loại trong `UPLOAD_TYPES` trừ `text/plain`; chỉ giữ trong `Map` bộ nhớ, xoá khi lượt kết thúc, bị bỏ, hoặc quá `TRIAL_MAX_AGE_MINUTES`. Không ghi vào SeaweedFS, cơ sở dữ liệu, log, biến Flowable. Mọi chuỗi kết quả AI qua `redact()` trước khi ghi `state` hoặc biến Flowable; log chỉ ghi `errName`/`status`, không nội dung.
- Không bước AI nào tự kết thúc lượt: việc AI lỗi thì ghi dòng nhật ký lỗi và lượt vẫn dừng ở cổng ngay sau.
- Câu chữ cố định: nút «Chạy», «Tạm dừng», «Chạy tiếp», «Bỏ lượt», «Chạy lại»; tốc độ «×1» «×5»; đồng hồ «N giờ làm việc» kèm «1 giờ làm việc = 1 giây»; nhãn chọn bộ «Bộ hồ sơ mẫu»; câu dưới ô thả «Tệp bạn thả vào chỉ được đọc trên máy chủ của đơn vị, không gửi ra ngoài.»; ở cổng «Bạn đóng vai <tên vai>. Chọn nhánh để hồ sơ đi tiếp.»; chân thanh hành động «Chạy thử không bắt buộc»; cảnh báo ở ⑦ «Chưa chạy thử bản quy trình này»; trạng thái thanh bước của ⑥ khi đã chạy khớp: «đã xong».
- Hai vai `chuyen-vien-so` và `lanh-dao-so` đều chạy thử được (`staffAny`); chỉ người bắt đầu lượt được chọn nhánh hoặc bỏ lượt (403 «Lượt chạy thử này của người khác»).
- Commit `<type>: <description>` tiếng Anh, mỗi commit một thay đổi; tác giả `toilact <dochithanh268@gmail.com>`; không `Co-authored-by`, không dấu vết công cụ AI. CHANGELOG `[Unreleased]` ở Task 10.
- Mỗi task chỉ chạy test của phần mình (`cd app && node --test <file>`; SQL: `./scripts/test-sql.sh`; Playwright: `./scripts/e2e-browser.sh xuong.spec.mjs`). Task 10 chạy đủ: `cd app && npm test && npm run lint`, `uvx --from 'reuse[charset-normalizer]==5.1.1' reuse lint`, `./scripts/test-sql.sh`, `./scripts/smoke.sh`, `./scripts/e2e.sh`, `./scripts/e2e-browser.sh`. Môi trường local: xem memory `local-e2e-env`.

## Review Focus

1. **Hai lần bấm cùng lúc** (bấm nhánh hai lần, bấm nhánh khi BFF còn đang chạy việc AI, hai tab cùng lượt): chỉ một lần hoàn thành task; lần sau 409 «Lượt chạy đang bận». Test ở Task 5 (`choose` khi `busy`) và Task 6 (route).
2. **Quy trình đổi giữa hai lượt** (cán bộ sửa bước ở ⑤ sau khi chạy): ⑦ hiện «Chưa chạy thử bản quy trình này», không lấy kết quả cũ; chạy lại triển khai XML mới (tên deployment khác). Test ở Task 5 (`latestTrial` so `contentHash`) và Task 7 (`trialState`).
3. **Vòng quay lại** («Chưa đạt: trả bổ sung» trỏ về bước trước): BPMN hợp lệ, lượt đi vòng được nhiều lần, đồng hồ cộng dồn, không lặp vô hạn ở phía BFF (mỗi lần `advance` dừng ở cổng). Test ở Task 2 (XML có flow ngược) và Task 5 (hai vòng rồi «Đạt»).
4. **Bỏ ngang** (đóng tab, đổi bước, BFF khởi động lại giữa lượt): instance và tệp trong bộ nhớ được dọn bởi `sweepTrials`; dòng `trial_runs` về `bo`; mở lại ⑥ không kẹt ở lượt cũ. Test ở Task 5 (`sweepTrials`) và Task 6 (lượt `dang-chay` mà `Map` không có tệp sau khởi động lại thì `GET` trả `bo`).
5. **Việc AI lỗi hoặc hết thời gian** (Ollama bận, OCR tắt): dòng nhật ký «<việc>: không chạy được (<lý do ngắn>)», lượt dừng ở cổng sau, cán bộ vẫn chọn nhánh được. Test ở Task 4 và Task 5.

---

### Task 1: DESIGN.md trước code

**Files:**
- Modify: `DESIGN.md` (mục «Step bar» L391-400: bỏ «(drawn only once that step exists)»; mục «Xưởng steps» L402: thêm đoạn «Chạy thử»; mục «Motion» L358: thêm Chạy thử vào danh sách nơi có chuyển động; mục «Workflow chart» L411-440: trạng thái `done|now|todo` khi chạy thử)

**Interfaces:**
- Produces: tên lớp và thuộc tính cho Task 8: `.trial-bar`, `.trial-clock`, `.trial-panel`, `.trial-log`, `.trial-result`, thuộc tính `data-run="done|now|todo"` trên `g.wf-node`.

- [ ] **Step 1:** Gọi `design-taste-frontend`; đọc mockup `docs/design/mockup/xuong-chay-thu.html` và DESIGN.md các mục trên.
- [ ] **Step 2:** Viết đoạn «Chạy thử» theo mockup và spec 8.1: thanh điều khiển (chọn «Bộ hồ sơ mẫu» là `<select>` 44px, 64px ở Chữ lớn; «Chạy»/«Tạm dừng» nút chính; ×1/×5 là nhóm nút bật `aria-pressed`; đồng hồ `aria-live="off"`, chỉ dòng nhật ký mới là `role="status"`); bảng facts nhỏ (một `<select>` mỗi câu hỏi của bộ quy tắc); ô thả tệp và câu dưới ô thả (Global Constraints); bảng bên `.trial-panel` 320-360px (ở 375px là tấm dưới toàn bề ngang) hiện ở bước AI (kết quả AI, khung nét đứt cùng màu làn AI) và ở cổng (kết quả bước trước, câu «Bạn đóng vai …», mỗi nhánh một nút, nút đầu là nút chính); nhật ký dòng «<N> giờ — <việc>»; bảng kết quả 5 dòng (tổng giờ, giờ AI làm thay, bước lâu nhất, bước vượt thời hạn chữ `--danger` kèm biểu tượng `Warning`, số cổng đã qua). Ô biểu đồ: `todo` mờ (opacity .45), `now` viền `--accent` 3px nhịp thở 1,6 s, `done` bình thường kèm dấu `Check`; không chỉ dựa vào màu (dấu + `aria-label` «đã qua»/«đang ở đây»/«chưa tới»).
- [ ] **Step 3:** Commit `docs: describe the trial run step of the workshop`.

### Task 2: `toBpmn`

**Files:**
- Create: `app/server/toBpmn.js`, `app/server/toBpmn.test.js`

**Interfaces:**
- Consumes: `luong` `{ lanes, steps:[{id, kind, title, lane, next:[{to,label?}]}] }` đã qua `structureErrors` (`app/server/luong.js`).
- Produces: `toBpmn(luong, { key }) → string` (XML BPMN 2.0, namespace `http://www.omg.org/spec/BPMN/20100524/MODEL`, `targetNamespace="https://vnegov.vn/trial"`); `taskKey(stepId) → 't-' + stepId`; `stepOf(taskKey) → stepId`; hằng `BRANCH_VAR = 'branch'`.

- [ ] **Step 1: Test hỏng.** `toBpmn.test.js`:
  - `a straight line becomes start, user tasks and end`: luong start→task→ai→gate→end; XML chứa đúng một `<startEvent`, một `<endEvent`, ba `<userTask id="t-…"` với `name` là `title` đã escape, và `process id="thu-1.004873" isExecutable="true"`.
  - `a gate with two branches goes through an exclusive gateway on branch`: gate `g1` next `[{to:'s5',label:'Đạt'},{to:'s2',label:'Chưa đạt: trả bổ sung'}]` → có `<exclusiveGateway id="x-g1"`, hai `sequenceFlow` từ `x-g1` với `<conditionExpression xsi:type="tFormalExpression">${branch == 's5'}</conditionExpression>` và `${branch == 's2'}`; flow ngược tới `t-s2` có mặt.
  - `titles with markup are escaped`: title `A & <B> "C"` → `name="A &amp; &lt;B&gt; &quot;C&quot;"`.
  - `the same luong gives the same xml`: hai lần gọi bằng nhau từng ký tự (tên deployment dựa trên băm XML).
  - `a step id that is not a safe name is refused`: id `a b` → throw `Error('bước có mã không hợp lệ: a b')`. Mẫu hợp lệ `/^[A-Za-z0-9_-]{1,40}$/`.
- [ ] **Step 2:** `cd app && node --test server/toBpmn.test.js` → FAIL (không có module).
- [ ] **Step 3:** Viết `toBpmn`. Thứ tự phần tử theo thứ tự `steps` rồi `next`; id flow `f-<from>-<to>` (qua gateway: `f-<from>-x`, `f-x-<from>-<to>`). Không sinh `bpmndi` (Flowable không cần hình).
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5:** Commit `feat: turn a workflow into BPMN for a trial run`.

### Task 3: Bảng `api.trial_runs`

**Files:**
- Create: `app/sql/031_trial_runs.sql`, `app/sql/tests/031_trial_runs_test.sql`

**Interfaces:**
- Produces: bảng `api.trial_runs (id uuid PK default gen_random_uuid(), ref text NOT NULL, luong_hash text NOT NULL CHECK (luong_hash ~ '^[0-9a-f]{64}$'), run_by text NOT NULL, process_instance_id text, sample text, own_files boolean NOT NULL DEFAULT false, status text NOT NULL DEFAULT 'dang-chay' CHECK (status IN ('dang-chay','xong','bo')), state jsonb NOT NULL DEFAULT '{}', result jsonb, started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz)`; chỉ mục `(ref, finished_at DESC)`. Quyền: `REVOKE ALL … FROM app_user`; `GRANT SELECT, INSERT, UPDATE, DELETE … TO app_service`. `COMMENT ON TABLE` nói rõ: không chứa nội dung tệp. Cuối tệp `NOTIFY pgrst, 'reload schema';`. Viết idempotent (`IF NOT EXISTS`), như `028`.

- [ ] **Step 1: Test hỏng.** `031_trial_runs_test.sql` theo kiểu `tests/028_service_workflows_test.sql`: `BEGIN`; `SET LOCAL ROLE app_service`; chèn một dòng rồi đọc lại `status = 'dang-chay'`; `luong_hash` sai dạng → `check_violation`; `status = 'khac'` → `check_violation`; `SET LOCAL ROLE app_user`; `SELECT` → `insufficient_privilege`; `ROLLBACK`.
- [ ] **Step 2:** `./scripts/test-sql.sh` → FAIL ở 031 (bảng chưa có).
- [ ] **Step 3:** Viết migration (stack local: `docker compose run --rm app-migrate` hoặc khởi động lại để chạy).
- [ ] **Step 4:** `./scripts/test-sql.sh` → PASS.
- [ ] **Step 5:** Commit `feat: keep trial runs of a workflow in their own table`.

### Task 4: Ba việc AI của lượt chạy

**Files:**
- Create: `app/server/trialJobs.js`, `app/server/trialJobs.test.js`, `app/data/trial-samples.json`

**Interfaces:**
- Consumes: `readPages` (`ocr.js`), `readWithVision` (`paperVision.js`), `readPaper` (`paperReader.js`), `paperProvider` (`agent.js`), `evaluateChecklist` (`rules.js`), `checkDraft` (`questions.js`), `redact` (`redact.js`), `DOC_TYPES` (`paperCatalog.js`).
- Produces:
  - `TRIAL_SAMPLES` (đọc từ `trial-samples.json`): `[{ id, name, papers:[tên tệp trong app/data/sample-papers/], facts:{} }]`. Ba bộ: `ba-giay` «Căn cước, Giấy khai sinh, Xác nhận cư trú» (`can-cuoc.png`, `giay-khai-sinh.png`, `xac-nhan-cu-tru.png`); `hai-giay` «Căn cước, Giấy khai sinh» (`can-cuoc.png`, `giay-khai-sinh.png`); `chup-nghieng` «Giấy chụp nghiêng» (các tệp `*-nghieng.png` có trong thư mục). Tên bộ tả nội dung, không tả kết luận «đủ/thiếu» (kết luận do bộ quy tắc của từng thủ tục).
  - `samplePapers(id) → [{ name, type, buf }]` (đọc tệp, throw `Error('không có bộ mẫu ' + id)`).
  - `runAiStep(does, ctx) → Promise<{ ok, text, data }>`; `ctx = { papers:[{name,type,buf}], own:boolean, service, ruleSet, facts, prior:{ read?, check? }, articles:[{id,text}], chat, localChat, visionChat, signal }`. `text` là 1-3 dòng tiếng Việt cho nhật ký và bảng bên, đã `redact`; `data` rút gọn: `doc-giay` → `{ read:[{ file, docType, name, ok }] }`; `doi-chieu` → `{ check:{ have:[name], missing:[name], maybe:[name] } }`; `soan` → `{ draft:{ text, citations } }`.

- [ ] **Step 1: Test hỏng.** `trialJobs.test.js` với `chat`/`localChat`/`visionChat` giả ghi lại lần gọi:
  - `own files never reach the cloud models`: `own:true`, `paperProvider` là `anthropic` (env giả) → `visionChat` và `chat` không được gọi ở `doc-giay` lẫn `soan`; `localChat` được gọi.
  - `sample files use vision when the provider is anthropic`: `own:false` → `visionChat` được gọi.
  - `the check runs the draft rule set on the facts and the papers read`: `ruleSet` của `app/data/rules/1.004873.json`, `prior.read` có một giấy `docType` khớp một giấy bắt buộc → giấy đó ở `have`, các giấy bắt buộc khác ở `missing`; `text` chứa «thiếu N giấy bắt buộc» hoặc «đủ giấy bắt buộc».
  - `the draft cites only the given articles`: `chat` giả trả trích dẫn `article:x` không có trong `articles` → trích dẫn đó bị bỏ (qua `checkDraft`).
  - `a failing job reports instead of throwing`: `readPages` giả throw → `{ ok:false, text:'Đọc giấy tờ: không chạy được (OCR không trả lời)' }`.
  - `results are redacted`: giá trị đọc được `012345678901` → `text` chứa `[đã ẩn]`.
  - `the three samples exist on disk`: mọi tệp trong `TRIAL_SAMPLES` có trong `app/data/sample-papers/`.
- [ ] **Step 2:** `cd app && node --test server/trialJobs.test.js` → FAIL.
- [ ] **Step 3:** Viết `trialJobs.js`. `soan`: một lời gọi `chat` (hoặc `localChat`) với lời dặn soạn «văn bản kết quả» khi `prior.check.missing` rỗng, «phiếu yêu cầu bổ sung» khi không, chỉ trích các `articles` truyền vào (chunk `article:<id>`); kiểm bằng `checkDraft({ text, citations }, { laws, today, chunksFor })` để bỏ trích dẫn lạ. Không có `articles` thì soạn không trích dẫn và `text` thêm «(không có Điều luật để trích)». Bước `doi-chieu` khi chưa có `prior.read` dùng `confirmed: []`.
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5:** Commit `feat: run the three AI jobs of a trial on sample or dropped papers`.

### Task 5: Điều phối lượt chạy

**Files:**
- Create: `app/server/trialRun.js`, `app/server/trialRun.test.js`

**Interfaces:**
- Consumes: `toBpmn`, `taskKey`, `stepOf`, `BRANCH_VAR` (Task 2); `runAiStep`, `samplePapers` (Task 4); `deployProcesses`, `startProcess`, `activeTaskKey`, `findTask`, `completeTask`, `deleteProcess` (`workflow.js`); `structureErrors` (`luong.js`); `contentHash` (`knowledge.js`); `redact`.
- Produces:
  - `trialSources({ gw, token, code }) → { service, ruleSet, luong, articles }` (Global Constraints: nguồn dữ liệu; `articles` = `law_articles` có id trong `service.legislation` ∪ `ruleSet.rules[].basis.article`).
  - `startTrial({ gw, token, code, user, sample, fileIds, facts, files, jobs, now }) → { id }` (ghi dòng, triển khai, khởi động, rồi gọi `advance` **không chờ**; `files` là kho bộ nhớ ở dưới).
  - `advance({ gw, token, id, files, jobs, now }) → state` (chạy tới cổng/quyết định đầu tiên hoặc hết quy trình).
  - `choose({ gw, token, id, user, branch, files, jobs, now }) → state`; `cancel({ gw, token, id, user, files })`; `readTrial({ gw, token, id, files }) → { id, ref, status, state, result, luongHash }`; `latestTrial({ gw, token, code, luongHash }) → { run, matches } | null`; `sweepTrials({ gw, token, files, now, maxAgeMinutes }) → number`.
  - `trialFiles()` → kho bộ nhớ `{ put(user, file) → id, take(user, ids) → [file], drop(runId), has(runId) }`; tệp `put` mà chưa dùng hết hạn sau `TRIAL_MAX_AGE_MINUTES`.
  - `state = { busy:boolean, at: stepId|null, waiting: null | { stepId, kind:'gate'|'decision', role, branches:[{to,label}] }, hours:number, log:[{ stepId, kind, hours, text, ok }] }`; `result = { hours, aiSteps, aiMinutes, slowest:{ stepId, hours }, overdueFrom: stepId|null, deadlineHours: number|null, gates }`. Giờ của bước người = `time.hours ?? time.days * 8` (như `pathSummary`), bước `ai` cộng 0 giờ; `deadlineHours` từ `service.processingTime` dạng ISO `P<n>D` → `n * 8`, khác dạng → `null`.

- [ ] **Step 1: Test hỏng.** `trialRun.test.js` với Flowable giả kiểu `platform()` của `clarify.test.js`: giả lập process từ chính XML do `toBpmn` sinh (đọc `sequenceFlow`/`conditionExpression` bằng regex trong test là đủ) để task tiếp theo phụ thuộc `branch`.
  - `a run stops at the first gate after the AI step`: luong start→task→ai(doc-giay)→gate(2 nhánh)→end; sau `startTrial` + chờ `advance` → `state.waiting.stepId === 'g1'`, `log` có 2 dòng (task, ai), `busy === false`, `runAiStep` giả được gọi một lần.
  - `choosing a branch moves on and ends the run`: `choose` `branch:'end'` → `status 'xong'`, `result.gates === 1`, `deleteProcess` được gọi, `files.has(id) === false`.
  - `a branch back loops and adds up the hours`: chọn nhánh quay lại hai lần rồi nhánh đi tiếp → `log` có bước task 3 lần, `result.hours` bằng 3 × giờ bước đó + giờ bước khác.
  - `a branch that is not offered is refused`: `branch:'x'` → `HttpError` 400 «Nhánh không có ở bước này».
  - `choosing while the BFF is still busy is refused`: `state.busy === true` → 409 «Lượt chạy đang bận».
  - `only the person who started may choose or cancel`: user khác → 403 «Lượt chạy thử này của người khác».
  - `a failing AI job still stops at the gate`: `runAiStep` giả trả `{ ok:false, text:'…' }` → `waiting.stepId === 'g1'`, dòng log `ok:false`.
  - `an unsafe workflow is refused before anything is deployed`: `structureErrors` khác rỗng → 409, `deployProcesses` không được gọi.
  - `the latest run matches only the same workflow hash`: hai lượt `xong` với `luong_hash` khác nhau → `latestTrial({ luongHash: h2 })` trả lượt h2 `matches:true`; với `h3` → lượt mới nhất `matches:false`.
  - `overdue starts at the step that passes the deadline`: `processingTime 'P1D'` (8 giờ), bước 4 giờ + 6 giờ → `overdueFrom` là bước thứ hai.
  - `old runs are swept`: lượt `dang-chay` `started_at` 3 giờ trước, `maxAgeMinutes:120` → `deleteProcess` gọi, dòng `bo`, trả 1; lượt 10 phút trước giữ nguyên.
  - `nothing from the papers reaches Flowable variables`: mọi `completeTask` chỉ có biến `branch` (và không biến nào chứa tên tệp hay giá trị đọc).
- [ ] **Step 2:** `cd app && node --test server/trialRun.test.js` → FAIL.
- [ ] **Step 3:** Viết `trialRun.js`. `advance` lặp: `activeTaskKey` → `null` thì kết thúc (`result`, `status 'xong'`, `finished_at`, `deleteProcess` bỏ qua 404, `files.drop`); bước `task` → ghi log, `completeTask` không biến (chỉ `decision`/`gate` có hơn một `next`); bước `ai` → đặt `busy`, PATCH `state`, `runAiStep`, ghi log, `completeTask`; bước `gate`/`decision` → `waiting` (vai = `lanes.find(l => l.id === step.lane).name`), PATCH, dừng. Mọi PATCH `state` qua `gw(token, '/data/trial_runs?id=eq.<id>', { method:'PATCH', body })`. `choose` khoá bằng PATCH có điều kiện `state->>busy=eq.false` như `claim()` của `questions.js` (không dòng nào đổi → 409). Biến Flowable duy nhất: `{ [BRANCH_VAR]: to }`.
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5:** Commit `feat: drive a trial run on Flowable and stop at each human gate`.

### Task 6: Đường API và dọn định kỳ

**Files:**
- Create: `app/server/routes/trial.js`, `app/server/routes/trial.test.js`
- Modify: `app/server/index.js` (đăng ký route L134-149; `trialFiles()` một kho cho cả app; thêm `sweepTrials` vào `purge` L210 hằng giờ và chạy thêm mỗi 10 phút bằng `oneAtATime`), `app/server/routes/roles.test.js` (`STAFF_ROUTES`)

**Interfaces:**
- Consumes: Task 4, Task 5; `staffAny` (`roles.js`); `HttpError`.
- Produces (cho Task 7, 8):
  - `GET /api/designer/trial-samples` → `[{ id, name, papers:[tên tệp] }]`.
  - `POST /api/designer/trial-files` (thân là tệp thô, `content-type` trong `UPLOAD_TYPES` trừ `text/plain`, header `x-file-name` mã hoá URI) → `{ id }`; quá 5 tệp đang giữ của cùng người → 409 «Tối đa 5 tệp cho một lượt».
  - `POST /api/designer/services/:code/trials` thân `{ sample }` hoặc `{ fileIds:[…], facts:{…} }` → 202 `{ id }`.
  - `GET /api/designer/trials/:id` → `readTrial` (lượt `dang-chay` có `own_files` mà kho không còn tệp, tức BFF đã khởi động lại → `cancel` rồi trả `status 'bo'`).
  - `POST /api/designer/trials/:id/choose` thân `{ branch }` → `state`.
  - `DELETE /api/designer/trials/:id` → 204.
  - `GET /api/designer/services/:code/trials/latest?hash=<hex64>` → `{ run:{ id, runBy, finishedAt, result }, matches } | 204`.
  - Rate limit `rate(10)` cho `POST …/trials` và `trial-files`, theo `req.user.username` như `routes/workflow.js`.

- [ ] **Step 1: Test hỏng.** `routes/trial.test.js` với `buildApp({ … gw: fakeGateway(…) })` như `routes/workflow.test.js`: bộ mẫu không có → 400 «Không có bộ hồ sơ mẫu này»; tệp `text/plain` → 415; tệp thứ 6 → 409; `POST …/trials` trả 202 rồi `GET` thấy `waiting`; `choose` của người khác → 403; `latest` không có lượt → 204. Thêm 7 route vào `STAFF_ROUTES` của `roles.test.js` (test cũ phải đỏ trước khi đăng ký route).
- [ ] **Step 2:** `cd app && node --test server/routes/trial.test.js server/routes/roles.test.js` → FAIL.
- [ ] **Step 3:** Viết route và nối vào `index.js`. Thân `{ fileIds }` không có `facts` thì dùng `{}`.
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5:** Commit `feat: open trial runs to the workshop and sweep the stale ones`.

### Task 7: Logic thuần phía trình duyệt

**Files:**
- Create: `app/web/lib/trialView.js`, `app/web/lib/trialView.test.js`
- Modify: `app/web/lib/wizard.js` (`STEPS` L22-29 thêm `{ id:'chay-thu', label:'Chạy thử' }` giữa `quy-trinh` và `ra-trinh`; `stepState` thêm `trial`), `app/web/lib/wizard.test.js`

**Interfaces:**
- Consumes: hình dạng `state`, `result` của Task 5; route Task 6.
- Produces:
  - `replay(log, { elapsedMs, speed }) → { hours, shown:number, runState:{ [stepId]: 'done'|'now'|'todo' } }`: dòng log thứ i hiện khi `elapsedMs * speed / 1000 >= log[i].hours` (1 giờ làm việc = 1 giây ở ×1); bước của dòng cuối đã hiện là `now`, các bước của dòng trước là `done`, còn lại `todo`; bước đang `waiting` là `now` khi mọi dòng trước nó đã hiện.
  - `resultRows(result, { titleOf }) → [{ key, label, value, danger? }]` đúng 5 dòng theo thứ tự: `hours` «Tổng thời gian», `ai` «Giờ AI làm thay», `slowest` «Bước lâu nhất», `overdue` «Bước vượt thời hạn» (`danger:true` khi có; không có: «Không có»), `gates` «Cổng đã qua».
  - `trialWarning(latest) → string|null`: `null` khi `latest?.matches`, không thì «Chưa chạy thử bản quy trình này».
  - `wizard.stepState('chay-thu', { trial })`: `'done'` khi `trial?.matches`, không thì `'todo'` (không bao giờ `warn`, không chặn trình).

- [ ] **Step 1: Test hỏng.** `trialView.test.js`: `replay` ở 0 ms chỉ hiện dòng `hours:0`; ở ×5 sau 1 s hiện dòng `hours ≤ 5`; bước lặp (cùng `stepId` hai dòng) là `now` khi dòng sau của nó là dòng cuối đã hiện; `resultRows` đúng 5 khoá theo thứ tự và `overdue.danger`; `trialWarning` hai trường hợp. `wizard.test.js`: `visibleSteps({ isNew:true })` có 7 bước, `chay-thu` đứng thứ 6; `stepState('chay-thu', {})` là `'todo'`.
- [ ] **Step 2:** `cd app && node --test web/lib/trialView.test.js web/lib/wizard.test.js` → FAIL.
- [ ] **Step 3:** Viết. Sửa các test cũ của `wizard.test.js` đang đếm 6 bước nếu có (đổi con số, không bỏ test).
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5:** Commit `feat: replay a trial run on a work-hour clock and add the step to the bar`.

### Task 8: Màn ⑥ Chạy thử và cảnh báo ở ⑦

**Files:**
- Create: `app/web/app/(so)/thiet-ke/TrialStep.js`
- Modify: `app/web/app/(so)/thiet-ke/WorkflowChart.js` (prop `runState`), `app/web/app/(so)/thiet-ke/page.js` (panel `chay-thu`, nạp `latest` theo mã băm quy trình đang soạn, `states`, chân thanh hành động), `app/web/app/(so)/thiet-ke/StepReview.js` (thẻ «Chạy thử», dòng `trialWarning` trong `.xs-warn`), `app/web/app/screens/xuong.css`

**Interfaces:**
- Consumes: Task 6 (route), Task 7 (`replay`, `resultRows`, `trialWarning`, `stepState`), lớp CSS Task 1.
- Produces: `TrialStep({ code, luong, ruleSet, readOnly, onLatest })` (`readOnly` không chặn Chạy thử: vai `lanh-dao-so` vẫn chạy được); `WorkflowChart` nhận `runState` và đặt `data-run` trên mỗi `g.wf-node`, `aria-label` thêm «, đã qua» / «, đang ở đây» / «, chưa tới».
- Mã băm phía trình duyệt: `page.js` không tự băm; `latest` gọi kèm `hash` lấy từ `GET /api/designer/services/:code/workflow` (thêm trường `draftHash` và `approvedHash` vào phản hồi đó ở `app/server/routes/workflow.js` L101-113, tính bằng `contentHash`; sửa test của route đó cho trường mới).

- [ ] **Step 1:** Gọi `design-taste-frontend`; mở mockup và DESIGN.md đoạn «Chạy thử» (Task 1).
- [ ] **Step 2:** Thêm `draftHash`/`approvedHash` vào `GET …/workflow`, test route trước (`node --test server/routes/workflow.test.js` đỏ rồi xanh).
- [ ] **Step 3:** `WorkflowChart` nhận `runState`; CSS `[data-run=todo]`, `[data-run=now]` (nhịp thở tắt dưới `prefers-reduced-motion`), dấu `Check` cho `done`.
- [ ] **Step 4:** `TrialStep`: thanh điều khiển, bảng facts từ `ruleSet.facts` (giá trị mặc định lấy từ `sample.facts`), ô thả tệp (tải từng tệp lên `trial-files` trước khi Chạy), vòng hỏi `GET …/trials/:id` mỗi 1 s khi `status 'dang-chay'` (dừng khi rời bước, xong, hoặc bỏ), `requestAnimationFrame` cho đồng hồ chỉ khi không tạm dừng, bảng bên ở bước AI và ở cổng (chỉ hiện khi `replay` đã tới bước đó), bảng kết quả, «Bỏ lượt» (`DELETE`), «Chạy lại». Rời bước ⑥ khi lượt `dang-chay` thì gọi «Bỏ lượt».
- [ ] **Step 5:** `page.js`: panel `chay-thu`, `states['chay-thu'] = stepState('chay-thu', { trial: latest })`, chân thanh hành động ở ⑥ là «Chạy thử không bắt buộc». `StepReview`: thẻ «Chạy thử» (dòng chính: «Đã chạy <giờ> bởi <người>» hoặc «Chưa chạy»), «Sửa» sang ⑥; `trialWarning` trong `.xs-warn`.
- [ ] **Step 6:** `cd app && npm run lint` → sạch; `cd app && node --test web/lib/trialView.test.js web/lib/wizard.test.js server/routes/workflow.test.js` → PASS. Kiểm mắt trên stack local ở 1440px, 375px và với `prefers-reduced-motion` (chụp ảnh vào scratchpad, không commit ảnh).
- [ ] **Step 7:** Commit `feat: run a trial of the workflow from step 6 of the workshop` (route `workflow.js` tách commit `feat: return the workflow hashes with the workflow`).

### Task 9: E2E

**Files:**
- Modify: `e2e/xuong.spec.mjs`, `scripts/e2e.sh` (mục quy trình L380-413)

**Interfaces:**
- Consumes: route Task 6, màn Task 8.

- [ ] **Step 1:** Playwright `a trial run stops at the gate and ends on a branch` (vai `cv`, `page.route` giả các route Task 6 như `mockAi`): mở ⑥, chọn bộ «Căn cước, Giấy khai sinh», bấm «Chạy», ×5; bảng bên hiện «Bạn đóng vai», bấm «Đạt»; bảng kết quả có 5 dòng; sang ⑦ không còn «Chưa chạy thử bản quy trình này». Thêm `a lanh-dao-so can run a trial` (vai `ld`): nút «Chạy» bật. Thêm `the step bar shows seven steps for a new procedure`.
- [ ] **Step 2:** `scripts/e2e.sh`, sau phần phác quy trình đã có: dùng quy trình vừa lưu (có `ai` → `gate`), `POST …/trials {sample:'ba-giay'}`, hỏi `GET` tới khi có `waiting` (tối đa 120 s), `choose` nhánh tới `end`, kiểm `status 'xong'` và `latest?hash=` trả `matches:true`; rồi kiểm không còn process instance `thu-<mã>` qua service token (`/workflow/runtime/process-instances?processDefinitionKey=thu-<mã>` → `total 0`).
- [ ] **Step 3:** `./scripts/e2e-browser.sh xuong.spec.mjs` → PASS; `./scripts/e2e.sh` → mục chạy thử PASS (cần LLM, như các mục khác của script).
- [ ] **Step 4:** Commit `test: run a trial through a gate in the e2e suites`.

### Task 10: ADR, tài liệu, chạy đủ, mở PR

**Files:**
- Create: `docs/adr/0038-chay-thu-tren-flowable.md`
- Modify: `docs/adr/0025-luong-moi.md` (dòng Trạng thái: phần «Chạy thử của Xưởng, BPMN sinh theo từng thủ tục» thay bởi ADR 0038), `docs/adr/0010-thiet-ke-thu-tuc.md` (Trạng thái: ghi ADR 0038; L33 nhắc `toBpmn` trong `designer.js` sửa thành `app/server/toBpmn.js`), `docs/adr/0037-buoc-ai-va-cong-nguoi-chot.md` và `docs/adr/0035-phac-quy-trinh.md` (câu «Chạy thử … sẽ có ADR riêng ở PR 4» trỏ tới ADR 0038), `docs/architecture.md`, `README.md` (Xưởng có Chạy thử; hạn chế đã biết: lượt chạy giữ trong bộ nhớ BFF nên khởi động lại BFF thì lượt đang chạy bị bỏ; `TRIAL_MAX_AGE_MINUTES` trong bảng cấu hình), `CHANGELOG.md` `[Unreleased]` «Đã thêm», `CONTRIBUTING.md` (nếu bảng script cần thêm dòng `031`).

- [ ] **Step 1:** ADR 0038: bối cảnh (spec mục 4 «Nối AI với Flowable», chọn ii), quyết định (`toBpmn`, khoá `thu-<mã>`, deployment theo băm XML, BFF điều phối, hỏi định kỳ 1 s thay stream vì cùng cách `/theo-doi` và không mở kết nối dài qua gateway, lượt giữ `TRIAL_MAX_AGE_MINUTES`, nhà cung cấp theo nguồn tệp, bảng `trial_runs` không chứa nội dung tệp), hệ quả (Flowable có thêm một định nghĩa cho mỗi thủ tục từng chạy thử; định nghĩa cũ không xoá vì Flowable giữ lịch sử; quy trình đã duyệt không đổi).
- [ ] **Step 2:** Sửa các tài liệu trên; `CHANGELOG` một gạch đầu dòng nói người dùng thấy gì.
- [ ] **Step 3:** Chạy đủ (Global Constraints, dòng cuối). Mọi lệnh phải xanh; dán kết quả vào thân PR.
- [ ] **Step 4:** Commit `docs: record the trial run on Flowable`.
- [ ] **Step 5:** Push `feat/xuong-chay-thu`, mở PR vào `main` bằng `gh pr create` (thân theo skill `pr`). CI GitHub đang tắt vì tài khoản lỗi thanh toán (memory `actions-disabled-billing`): ghi trong thân PR rằng bằng chứng là lần chạy local ở Step 3.
