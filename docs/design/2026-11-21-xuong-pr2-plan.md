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
# Xưởng thủ tục PR 2: biểu đồ quy trình mới, kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Biểu đồ quy trình ở bước ⑤ thành infographic: ô lớn có biểu tượng, xếp bậc thang thay cho chia làn, bước AI (`ai`) và cổng người chốt (`gate`) có huy hiệu, máy chủ kiểm cấu trúc mới, phác quy trình biết đề xuất bước AI kèm cổng.

**Architecture:** Dữ liệu `luong` thêm hai `kind` và trường `does`. Máy chủ (`server/luong.js`) giữ danh mục việc AI và luật cấu trúc. Trình duyệt (`web/lib/luongView.js`) có bản sao danh mục cho phần hiển thị, vì `web/` không import `server/`. `layoutLuong` viết lại thành xếp bậc thang, vẫn là hàm thuần có test. `WorkflowChart` vẽ lại theo mockup và vẫn được dùng ở `/so/duyet`. Bảng bên có thêm «Giao cho AI: …», tự chèn cổng chốt. Prompt, schema và eval của phác quy trình cập nhật theo.

**Tech Stack:** Next.js (React `'use client'`, SVG), `@phosphor-icons/react` (đã có), Fastify BFF, `node:test`, Playwright.

**Spec:** `docs/design/2026-11-20-xuong-thu-tuc-design.md`, mục 6, 7 và 10 (PR 2). Mockup: `docs/design/mockup/xuong-bieu-do.html`.

**Nhánh:** `feat/xuong-bieu-do`, tạo từ `feat/xuong-bay-buoc` vì PR #129 chưa merge mà PR này sửa cùng các tệp `WorkflowTab`/`WorkflowPanel`. Khi #129 merge, rebase lên `main` rồi mới mở PR.

## Global Constraints

- Mọi tệp mới có header Apache-2.0 đầy đủ theo CLAUDE.md mục 2, và không có dòng chú thích mô tả tệp ngay sau header. Không viết chuỗi SPDX ở chỗ nào ngoài header.
- `web/` và `server/` không import nhau (`npm run lint`).
- Không thêm thư viện mới. Biểu tượng chỉ lấy từ `@phosphor-icons/react`; màu chỉ dùng token của DESIGN.md (`--lane-*`, `--lane-*-soft`, `--accent`, `--ink*`, `--surface*`). Sửa DESIGN.md trước khi sửa code giao diện (Task 1).
- `kind` ∈ `start | task | decision | end | ai | gate`; `does` ∈ `doc-giay | doi-chieu | soan`, chỉ có ở bước `ai`.
- Làn AI: `{ id: 'tro-ly-ai', name: 'Trợ lý AI', color: 6 }`. Màu 6 dành riêng cho làn này: làn người được gán màu mới thì bỏ qua 6. Màu đã lưu trong dữ liệu cũ giữ nguyên.
- Nhãn danh mục, nguyên văn: `doc-giay` «Đọc giấy tờ», `doi-chieu` «Đối chiếu thành phần hồ sơ», `soan` «Soạn kết quả, thông báo». Thời gian ước lượng hiển thị: `doc-giay` «khoảng 2 phút», `doi-chieu` «khoảng 1 phút», `soan` «khoảng 2 phút». Bước `ai` có `hours: null` và `days: null`, nên không được cộng vào giờ làm việc.
- Huy hiệu: ✦ (`Sparkle`) cho `doc-giay` và `soan`; chữ «Máy kiểm» cho `doi-chieu` (không dùng ✦); con dấu đỏ (`SealCheck`, `--accent`) cho `gate`.
- Màu không bao giờ là cách duy nhất để biết vai: luôn có chú giải màu dưới biểu đồ, tên vai trong `aria-label` và tên vai trong bảng bên.
- Chuyển động không thuộc PR này (chỉ có ở Chạy thử, PR 4).
- Dữ liệu cũ (không có `ai`/`gate`) vẫn hợp lệ và vẫn vẽ được; không cần chuyển đổi.
- Commit theo dạng `<type>: <description>` bằng tiếng Anh, mỗi commit một thay đổi. Tác giả `toilact <dochithanh268@gmail.com>`, không có dòng `Co-authored-by`, không để lại dấu vết công cụ AI. Thay đổi người dùng thấy ghi vào CHANGELOG `[Unreleased]` trong cùng commit.
- Mỗi task chỉ chạy test của phần mình (`cd app && node --test <file>`). Task 8 chạy đủ: `cd app && npm test && npm run lint`, `uvx --from 'reuse[charset-normalizer]==5.1.1' reuse lint`, `./scripts/e2e.sh`, `./scripts/e2e-browser.sh`, `cd app && EVAL_SELFTEST=1 node eval/workflow-sketch.mjs`.

## Review Focus

1. **Quy trình đã duyệt trước PR này** (chỉ có `start/task/decision/end`, các làn có màu 0–7, có thể có làn màu 6) vẫn mở, vẽ và trình lại được, không có lỗi cấu trúc mới. Test ở Task 2 (`structureErrors` của quy trình cũ là `[]`) và Task 4 (bố cục cũ không ném lỗi).
2. **Một bước `ai` bị cán bộ sửa thành `task`** (hoặc ngược lại) qua «Sửa»: làn phải theo, nếu không thì luật «`ai` chỉ ở làn `tro-ly-ai`» chặn trình mà cán bộ không hiểu vì sao. Test ở Task 3 (reducer chuyển làn khi đổi `kind`).
3. **«Giao cho AI» trên một bước đã có cổng ngay sau**: không chèn cổng thứ hai. Test ở Task 3.
4. **Vòng quay lại và nhánh rẽ trên quy trình dài** (≥ 9 bước, 3 hàng): không ô nào chồng lên ô nào, kết quả xác định. Test ở Task 4.
5. **Mô hình phác gửi `does` lạ, gửi `ai` không có cổng, hoặc gửi `ai` ở làn người**: `checkStep` chuẩn hoá (đưa về làn AI; `does` lạ thì thành `task`), còn `structureErrors` nêu bước thiếu cổng để cán bộ sửa, không có gì vỡ. Test ở Task 2.

---

### Task 1: DESIGN.md trước code

**Files:**
- Modify: `DESIGN.md` (mục «Workflow chart», khoảng dòng 411–420)

- [ ] **Step 1:** Viết lại mục «Workflow chart» theo spec mục 6 và mockup:
  - ô 150×130, bo `--r`;
  - nền chuyển sắc từ `--lane-N-soft` sang trắng, viền 2px `--lane-N`, bóng nhẹ;
  - chữ `--ink`. Ô không còn tô đậm chữ trắng, vì chữ đậm trên nền nhạt dễ đọc hơn;
  - biểu tượng Phosphor 32px màu `--lane-N`, tên bước in hoa 13px/800 «N. TÊN» (tối đa 2 dòng), viên thời gian như cũ;
  - bước AI viền nét đứt, huy hiệu góc phải trên (✦ trên `--lane-6`, hoặc nhãn «Máy kiểm»);
  - cổng: huy hiệu `SealCheck` trên `--accent`;
  - mũi tên dày 10px, thân chuyển màu `--lane` của ô nguồn sang ô đích, viền `--ink-3` 1px;
  - nhánh rẽ và vòng quay lại là đường cong, nhãn nhánh đặt cạnh mũi tên;
  - phần đầu ba dòng (mục 6 spec, lời ở Task 5);
  - chú giải dưới biểu đồ;
  - bỏ câu về «lane label column» và «dashed line under the lane's floor».

  Thêm bảng biểu tượng:

  | Loại | Biểu tượng |
  |---|---|
  | `start` | `TrayArrowDown` |
  | `task` | `ClipboardText` |
  | `decision` | `GitFork` |
  | `gate` | `UserCheck` |
  | `end` | `Certificate` |
  | `ai` `doc-giay` | `Scan` |
  | `ai` `doi-chieu` | `ListChecks` |
  | `ai` `soan` | `FileText` |

  Ghi rõ màu 6 dành cho làn «Trợ lý AI». Dấu trạng thái (✓, AI, ?), viền bước lâu nhất, vòng chọn, bàn phím, danh sách ẩn cho trình đọc màn hình và nút tải SVG/PNG giữ như cũ.
- [ ] **Step 2:** Commit `docs: describe the infographic workflow chart, AI steps and gates`.

### Task 2: Máy chủ: `ai`, `gate`, danh mục và luật cấu trúc

**Files:**
- Modify: `app/server/luong.js`, `app/server/drafts.js` (vòng kiểm thời gian, khoảng dòng 232–238)
- Test: `app/server/luong.test.js`, `app/server/routes/workflow.test.js`

**Interfaces:**
- Produces (export từ `server/luong.js`):
  - `AI_LANE = { id: 'tro-ly-ai', name: 'Trợ lý AI', color: 6 }`;
  - `AI_TASKS = { 'doc-giay': { label, estimate }, 'doi-chieu': {…}, 'soan': {…} }`, giá trị lấy theo Global Constraints;
  - `KINDS` gồm thêm `ai` và `gate`.
  - `checkStep(raw, ctx)`: thêm `does`. Với `kind === 'ai'` thì `lane` = `'Trợ lý AI'` bất kể đầu vào, `time` = `{ text: estimate, hours: null, days: null }`, và `does` không thuộc `AI_TASKS` thì `kind` thành `'task'`. Với kind khác thì không có `does`.
  - `mergeLanes`: tên «Trợ lý AI» thành `AI_LANE`; các làn khác được gán màu theo thứ tự xuất hiện trên các màu `[0,1,2,3,4,5,7]`.
  - `applyOps`: `patch` có thể chứa `does`.

- [ ] **Step 1: Test hỏng** trong `luong.test.js`:
  - `an approved workflow of the old kinds has no new structure errors`: dùng lại fixture cũ có sẵn, mong đợi `[]`.
  - `an ai step must lead only to gates`: `start → ai(doc-giay) → task → end` mong đợi chứa `Bước «…» do AI làm phải dẫn thẳng tới một cổng người chốt.`.
  - `an ai step cannot end the workflow`: `ai` không có `next` cho đúng câu trên. Đường dẫn tới `end` thì đã có câu «không dẫn tới bước kết thúc».
  - `an ai step outside the AI lane is refused`, cho câu `Bước «…» do AI làm phải nằm ở làn «Trợ lý AI».`; và `a human step in the AI lane is refused`, cho câu `Bước «…» không do AI làm, không được nằm ở làn «Trợ lý AI».`.
  - `an unknown does is refused`, cho câu `Bước «…» giao cho AI một việc không có trong danh mục.`.
  - `a gate needs 1 to 4 next, labelled when more than one`:
    - 0 nhánh cho `Cổng ${label} cần 1 đến 4 nhánh, hiện có 0.`;
    - 2 nhánh không nhãn cho `Một nhánh của cổng ${label} thiếu nhãn.`.
  - `checkStep puts an ai step in the AI lane with its estimate`: đầu vào `{ kind: 'ai', does: 'soan', lane: 'Công chức' }` cho ra `lane: 'Trợ lý AI'`, `time.text: 'khoảng 2 phút'`, `time.hours: null`.
  - `checkStep turns an ai step with an unknown does into a task`.
  - `mergeLanes keeps colour 6 for the AI lane`: làn người thứ 7 nhận màu 7, không nhận màu 6.
- [ ] **Step 2:** Chạy `cd app && node --test server/luong.test.js`. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Viết code trong `luong.js`. Các luật mới thêm vào vòng `for (const s of steps)` có sẵn của `structureErrors`. Luật cho `gate` viết giống luật cho `decision`, nhưng cận dưới là 1.
- [ ] **Step 4:** Sửa `drafts.js`: bước `kind === 'ai'` bỏ qua phép so thời gian với dòng gốc, vì thời gian của nó là ước lượng. Phép so câu gốc vẫn chạy khi bước có `quote`. Thêm test trong `routes/workflow.test.js`: `an ai step keeps its estimate on submit` (bước `ai` có trích dẫn, `time` là ước lượng, trình được, không 422).
- [ ] **Step 5:** Chạy `cd app && node --test server/luong.test.js server/routes/workflow.test.js server/workflowSketch.test.js`. Kết quả mong đợi: PASS.
- [ ] **Step 6:** Commit `feat: add AI steps and human gates to the workflow data and its structure checks`.

### Task 3: Trình duyệt: danh mục, tóm tắt, lời đọc, «Giao cho AI» trong reducer

**Files:**
- Modify: `app/web/lib/luongView.js`
- Test: `app/web/lib/luongView.test.js`

**Interfaces:**
- Consumes: các giá trị của Task 2 (chép lại, không import).
- Produces (export từ `web/lib/luongView.js`):
  - `AI_LANE` và `AI_TASKS`, giống hệt Task 2. Kèm chú thích `// same as server/luong.js AI_TASKS (web may not import it)`.
  - `pathSummary(luong)` trả `{ hours, missing, slowest, aiSteps: number[], gates: number }`:
    - `aiSteps` là số thứ tự (bắt đầu từ 1) của các bước `ai` trên đường chính;
    - `gates` là số bước `gate` của toàn quy trình;
    - bước `ai` không cộng vào `hours` và không tính vào `missing`;
    - `slowest` bỏ qua bước `ai`.
  - `stepsText`: bước `ai` đọc là `Bước 2, AI: Đọc giấy tờ, khoảng 2 phút, …`; bước `gate` đọc là `Bước 3, cổng người chốt, <vai>, …`.
  - Reducer có thêm sự kiện `{ t: 'toAi', id, does }`, áp cho bước `task` hoặc `decision`:
    - bước đổi thành `kind: 'ai'`, nhận `does` và `lane: 'tro-ly-ai'` (thêm `AI_LANE` vào `lanes` nếu chưa có), `time: { text: estimate, hours: null, days: null }`, `status: 'edited'`;
    - nếu mọi `next` đều đã trỏ tới bước `gate` thì không thêm gì;
    - nếu chưa, chèn một bước `{ id: 'g<n>' (n nhỏ nhất chưa dùng), kind: 'gate', title: 'Xác nhận kết quả AI', lane: <làn cũ của bước>, next: <next cũ>, time: null-time, status: 'edited', src: { source: null, from: null, to: null, quote: '' } }`, rồi `next` của bước AI thành `[{ to: 'g<n>' }]`;
    - sự kiện đi vào `prev` để Hoàn tác được.
  - Sự kiện `edit` có `patch.kind`:
    - đổi sang `ai` thì làn thành `tro-ly-ai`, và `does` lấy từ `patch.does`, mặc định `'doc-giay'`;
    - đổi từ `ai` sang kind khác thì bỏ `does`, đưa làn về `patch.lane` nếu có, nếu không thì về làn người đầu tiên.
- [ ] **Step 1: Test hỏng:**
  - `pathSummary skips ai steps in hours and missing and lists them`: `start(1 giờ) → ai(soan) → gate(2 giờ) → end(không có số)` cho ra `hours: 3`, `missing: 1`, `aiSteps: [2]`, `gates: 1`, `slowest` là id của gate.
  - `toAi turns a task into an ai step and adds a gate after it`.
  - `toAi adds no gate when the next step already is one`.
  - `toAi can be undone`.
  - `editing an ai step to a task moves it out of the AI lane`.
  - `stepsText says an ai step and a gate in words`.
- [ ] **Step 2:** Chạy `cd app && node --test web/lib/luongView.test.js`. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Viết code.
- [ ] **Step 4:** Chạy lại lệnh ở Step 2. Kết quả mong đợi: PASS.
- [ ] **Step 5:** Commit `feat: hand a workflow step to the AI with a gate after it`.

### Task 4: Xếp bậc thang

**Files:**
- Modify: `app/web/lib/luongLayout.js` (viết lại `layoutLuong`)
- Test: `app/web/lib/luongLayout.test.js` (viết lại cho dạng kết quả mới)

**Interfaces:**
- Produces: `layoutLuong(luong, { cellW = 150, cellH = 130, gapX = 56, gapY = 72, perRow = 4 } = {})` trả về
  `{ width, height, nodes: [{ id, x, y, w, h, row, col }], edges: [{ from, to, d, back, label?, lx?, ly? }] }`.
  - `d`: đường SVG (`M … L …` hoặc `M … C …`) đi từ mép ô nguồn tới mép ô đích;
  - `lx`, `ly`: chỗ đặt nhãn nhánh, chỉ có khi có `label`.
  - Không còn `lanes`, `points` hay `gutter`.
- Thuật toán (đây là quyết định của kế hoạch, phần chi tiết hình học để builder):
  1. **Đường chính:** đi từ `start` (không có thì từ bước đầu), lấy theo quy tắc «nhánh đầu tiên chưa đi qua» như `pathSummary`. Các bước của đường chính chia thành hàng, mỗi hàng `perRow` ô, đi từ trái sang phải.
  2. **Bậc thang:** hàng chẵn bắt đầu ở cột 0, hàng lẻ lùi vào nửa ô (`x += (cellW + gapX) / 2`). Từ ô cuối của một hàng tới ô đầu hàng sau là một đường cong đi xuống.
  3. **Bước ngoài đường chính** (nhánh phụ), xếp theo thứ tự `steps`:
     - đặt ở một «hàng phụ» ngay dưới hàng của bước nguồn đầu tiên trỏ tới nó, ở cột của bước nguồn;
     - nếu chỗ đó đã có ô thì dịch sang phải tới cột trống đầu tiên;
     - các hàng sau đẩy xuống tương ứng;
     - bước không ai trỏ tới và cũng không thuộc đường chính thì xếp vào một hàng cuối.
  4. **Cạnh quay lại** (đích đứng trước nguồn trong thứ tự đặt chỗ, hoặc là cạnh lùi theo DFS như bản cũ): `back: true`, vẽ đường cong vòng phía dưới. Các cạnh còn lại đi thẳng nếu cùng hàng, đi cong nếu khác hàng.
  5. Không bao giờ ném lỗi và không bao giờ lặp vô hạn trên dữ liệu hỏng, giữ đúng các trường hợp của test cũ: làn lạ, cạnh treo, vòng lặp, không có `start`, bước không tới được.
- [ ] **Step 1: Test hỏng** (thay các test làn và cột cũ):
  - `six main-path steps make two rows of four and two, the second row stepped in`: hàng `[0,0,0,0,1,1]`, và `x` của ô thứ 5 bằng `x` của ô thứ 1 cộng `(150 + 56) / 2`.
  - `a branch off the main path sits under its source`: bước «Bổ sung» là đích thứ hai của một `gate` ở hàng 0, nên nằm ở hàng phụ dưới hàng 0, cùng `col` với gate.
  - `the loop back to an earlier step is a back edge with a curve`: `e.back === true` và `e.d` chứa `C`.
  - `a branch label gets a place`: `lx` và `ly` là số.
  - `no two boxes overlap on a 9-step workflow with a branch and a loop` (Review Focus 4).
  - `same input gives the same layout`: dùng `deepEqual` trên hai lần chạy.
  - Giữ các test chống hỏng cũ (vòng `1 → 2 → 1` không có `start`; cạnh treo; làn lạ), với `{ timeout: 1000 }`.
- [ ] **Step 2:** Chạy `cd app && node --test web/lib/luongLayout.test.js`. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Viết code. **Step 4:** Chạy lại lệnh ở Step 2. Kết quả mong đợi: PASS.
- [ ] **Step 5:** Commit `feat: lay the workflow chart out as a staircase`.

### Task 5: Vẽ lại `WorkflowChart`

**Files:**
- Modify: `app/web/app/(so)/thiet-ke/WorkflowChart.js`, CSS của biểu đồ (ở `app/web/app/globals.css` hoặc tệp CSS đang chứa `.wf-chart`; grep `.wf-` để tìm)
- Kiểm: `app/web/app/(so)/so/duyet/page.js` dùng `<WorkflowChart … readOnly />` và không phải đổi gì

**Interfaces:**
- Consumes: `layoutLuong` (Task 4); `pathSummary`, `stepsText`, `AI_TASKS`, `wrap` (Task 3).
- Produces: giữ nguyên props `WorkflowChart({ luong, selected, onSelect, onKey, readOnly, caption })`, cùng `downloadSvg` và `downloadPng`.

- [ ] **Step 1:** Vẽ ô theo Task 1:
  - nền và viền theo màu làn của bước; bước `ai` dùng màu 6;
  - biểu tượng: dùng component Phosphor với `x`, `y`, `width`, `height` (Phosphor vẽ ra `<svg>` lồng), tra theo bảng ở Task 1 bằng một `const ICONS` trong tệp;
  - giữ lại hình thoi cho `decision`, nhưng tô `--lane-N-soft` thay cho `--ink`, với viền `--lane-N`;
  - huy hiệu cho bước `ai` và `gate`;
  - `Mark` (✓, AI, ?) và viền bước lâu nhất giữ như cũ.
- [ ] **Step 2:** Vẽ mũi tên:
  - mỗi cạnh một `<linearGradient>` theo `gradientUnits="userSpaceOnUse"` từ tâm ô nguồn tới tâm ô đích;
  - đường viền `--ink-3` vẽ dưới, thân gradient vẽ trên;
  - mũi tên dùng `marker`;
  - cạnh `back` vẽ nét liền, không còn đứt nét như cũ vì giờ nó là đường cong;
  - nhãn nhánh đặt ở `lx`, `ly` với viền chữ `--surface`, giống bản cũ.
- [ ] **Step 3:** Phần đầu và phần chân biểu đồ. Phần đầu là chữ HTML trên SVG, nằm trong `.wf-chart`, ba dòng:
  - `Tổng ${hours} giờ làm việc ở đường chính${missing ? ` · chưa tính ${missing} bước không có số` : ''}`;
  - `AI làm ở bước ${aiSteps.join(', ')}` khi có bước AI, nếu không có thì `Chưa có bước nào giao cho AI`;
  - `${gates} cổng người chốt`.

  Dưới biểu đồ là chú giải `.wf-legend`: mỗi vai một chấm màu kèm tên; thêm «✦ bước AI», «Máy kiểm: máy đối chiếu theo quy tắc», «Con dấu: cổng người chốt».

  `aria-label` của SVG viết thành `Biểu đồ quy trình: ${steps} bước, ${hours} giờ làm việc ở đường chính, ${gates} cổng người chốt`. Phần chân SVG chỉ còn `caption`, vì các dòng tổng đã lên phần đầu.
- [ ] **Step 4:** Chạy `cd app && npm run lint && npm run build`. Kết quả mong đợi: không lỗi. Chạy `./scripts/e2e-browser.sh xuong.spec.mjs` (cần app đã build lại bằng `docker compose up -d --build app`). Kết quả mong đợi: test «the steps editor of the Quy trình step…» qua, và trong `e2e/xuong.spec.mjs` các bộ chọn theo vai `button` của ô bước vẫn khớp.
- [ ] **Step 5:** Kiểm bằng mắt ở 1440px và 375px. Ở `/so/duyet`, biểu đồ chỉ đọc vẫn cuộn ngang trong khung.
- [ ] **Step 6:** Commit `feat: draw the workflow chart as tiles with icons, gradient arrows and badges`, kèm CHANGELOG `[Unreleased]`: «Biểu đồ quy trình thành dạng infographic: ô có biểu tượng, xếp bậc thang, bước AI và cổng người chốt có huy hiệu.»

### Task 6: Bảng bên: cổng, bước AI, «Giao cho AI»

**Files:**
- Modify: `app/web/app/(so)/thiet-ke/WorkflowPanel.js`
- Test: `e2e/xuong.spec.mjs`

**Interfaces:**
- Consumes: sự kiện reducer `toAi` và `edit` có `kind` (Task 3).

- [ ] **Step 1: e2e hỏng.** Thêm test `a task handed to the AI gets a gate after it` (dữ liệu như test steps editor sẵn có):
  1. Chọn một bước `task`, bấm «Giao cho AI: Đọc giấy tờ».
  2. Ô bước đó có tên đọc được chứa `AI: Đọc giấy tờ`.
  3. Có thêm một ô có tên chứa `cổng người chốt`.
  4. «Hoàn tác» đưa quy trình về như cũ.
- [ ] **Step 2:** Trong form «Sửa», ô «Loại» có các lựa chọn `Bước`, `Rẽ nhánh`, `Cổng người chốt`, `Bước AI`. Chọn «Bước AI» thì hiện thêm ô «Việc AI làm» (`select`, lấy từ `AI_TASKS`) và ẩn ô «Vai thực hiện».
- [ ] **Step 3:** Với bước `task` hoặc `decision` chưa bị khoá, bảng bên có ba nút phụ `Giao cho AI: <nhãn>`, mỗi việc trong danh mục một nút; bấm thì gửi `{ t: 'toAi', id, does }`. Phía trên ba nút có dòng chữ «AI làm xong, máy tự thêm một cổng người chốt ngay sau để cán bộ xác nhận.».
- [ ] **Step 4:** Bước `ai` hiện chip «AI: <nhãn>» thay cho chip vai, cùng dòng «Thời gian là ước lượng, không tính vào giờ làm việc luật định.». Bước `gate` hiện chip «Cổng người chốt».
- [ ] **Step 5:** Chạy `cd app && npm run lint && npm run build`, rồi `./scripts/e2e-browser.sh xuong.spec.mjs`. Kết quả mong đợi: PASS.
- [ ] **Step 6:** Commit `feat: let the officer hand a step to the AI from the step panel`.

### Task 7: Phác quy trình và eval

**Files:**
- Modify: `app/server/workflowSketch.js` (`STEP_PROPS`, `RULES`), `app/eval/workflow-sketch.mjs`
- Test: `app/server/workflowSketch.test.js`

- [ ] **Step 1: Test hỏng** trong `workflowSketch.test.js`:
  - `the schema allows ai and gate and a does field`: `SCHEMA_SKETCH.properties.steps.items.properties.kind.enum` chứa `ai` và `gate`, và có `does.enum` bằng ba mã việc AI.
  - `a sketched ai step without a gate after it is listed as a structure error`: chạy luồng `sketch` với mô hình giả (theo cách các test sẵn có giả mô hình); bước `ai` trỏ thẳng tới `end`, nên `errors` chứa câu của Task 2.
- [ ] **Step 2:** Chạy `cd app && node --test server/workflowSketch.test.js`. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Thêm `does: { type: 'string', enum: ['doc-giay','doi-chieu','soan'] }` vào `STEP_PROPS`, nhưng không đưa vào `required`. Thêm vào `RULES` các dòng sau, nguyên văn:
  - `- kind "ai": bước máy làm, chỉ dùng khi tài liệu hoặc yêu cầu nói có việc đọc giấy tờ, đối chiếu thành phần hồ sơ, hoặc soạn kết quả, thông báo; does là "doc-giay", "doi-chieu" hoặc "soan"; lane để "Trợ lý AI".`
  - `- Sau mỗi bước "ai" phải là một bước "gate": người chốt kết quả, ở làn của người đó; gate có 1 đến 4 next, hơn 1 thì mỗi next có label.`
  - `- Dùng "gate" (không dùng "decision") khi một người ra quyết định về hồ sơ.`
- [ ] **Step 4:** Trong eval:
  - `score()` thêm `aiWithoutGate`, là số bước `ai` có ít nhất một `next` không trỏ tới `gate`;
  - selftest thêm một ca `aiWithoutGate === 1`;
  - bản tóm tắt in thêm cột này, với mục tiêu là 0.
- [ ] **Step 5:** Chạy `cd app && node --test server/workflowSketch.test.js && EVAL_SELFTEST=1 node eval/workflow-sketch.mjs`. Kết quả mong đợi: PASS và `selftest ok`.
- [ ] **Step 6:** Commit `feat: let the workflow sketch propose AI steps with a gate after each`.

### Task 8: ADR, tài liệu, chạy đủ, mở PR

**Files:**
- Create: `docs/adr/0037-buoc-ai-va-cong-nguoi-chot.md` (bước `ai` và `gate`, danh mục việc AI, làn và màu riêng, luật cấu trúc, lý do không để AI tự kết thúc hồ sơ; nêu rằng Chạy thử trên Flowable sẽ có ADR riêng ở PR 4 và cập nhật ADR 0025)
- Modify: `README.md` (đoạn Xưởng / phác quy trình), `docs/architecture.md` (mục Phác quy trình: dữ liệu `luong` mới, bố cục bậc thang), `docs/guides/chuyen-vien-so.md` (bước Quy trình: «Giao cho AI»), `CHANGELOG.md`

- [ ] **Step 1:** Viết ADR theo mẫu các ADR sẵn có, bằng tiếng Việt, có header. Cập nhật tài liệu cho đúng với code.
- [ ] **Step 2:** Chạy đủ theo Global Constraints. Biết trước: các test Hỏi đáp phụ thuộc mô hình nhỏ có thể đỏ; ghi rõ test nào đỏ.
- [ ] **Step 3:** Commit `docs: record AI steps and human gates in the workflow`. Rebase lên `main` nếu #129 đã merge, push, rồi mở PR `feat/xuong-bieu-do` vào `main`.
