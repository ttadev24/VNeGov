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
# Xưởng làm lại, đợt R2: bảng rà một cột, kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thay thanh 7 bước và thanh hành động của Xưởng bằng một bảng rà một cột. Màn Bắt đầu mới tự gỡ được ca mã đã có và mã ngoài danh mục. Trang danh sách có tìm, lọc, và nút «Thử với tài liệu mẫu».

**Architecture:**
- **Trạng thái ở lại `page.js`.** Bốn việc phác, lưu tự động và tra mã giữ nguyên trong `page.js`; R2 chỉ tách phần nhìn sang các tệp mới.
- **Phần nhìn mới:** `ServiceList`, `StartScreen`, `BoardHeader`, `Board`, `PartScreen`.
- **Logic thuần:** `web/lib/board.js`, có test `node:test`.
- **Các phần vẫn gắn sẵn và chỉ ẩn** như hôm nay (`hidden`). Màn hiện ra được chọn bằng `?phan=<id>` trên URL, đọc và ghi qua `history`. Nhờ vậy, việc phác đang chạy không đứt khi người dùng đổi màn.
- **Máy chủ thêm hai thứ:**
  - Trạng thái hiển thị cho mỗi dòng của danh sách.
  - Route `POST /api/designer/services/:code/reset` bỏ bản đang soạn, dùng cho «Làm lại từ đầu».

**Tech Stack:** Next.js (React, xuất tĩnh), Fastify, `node:test`, PostgREST qua `gw`, Playwright.

**Spec:** [2026-11-24-xuong-bang-ra-design.md](2026-11-24-xuong-bang-ra-design.md). Đọc các mục sau:
- Mục 3: B6, B7, B8 vế sau, C11 (thanh dưới đè), C14 (phần tìm và lọc).
- Mục 6: trang danh sách, Bắt đầu, bảng rà.
- Mục 7: dòng R2.
- Mục 9.2: R2, bảng quyết định đã chốt.

## Đính chính so với thiết kế

Mục 9.2 ghi rằng «Làm lại từ đầu» bỏ bản nháp «bằng đường bỏ sẵn có». Điều này **không đúng**. `asking: 'discard'` trên trang chỉ rời màn mà không lưu; máy chủ chưa có route nào bỏ bản đang soạn. Task 3 thêm route đó.

## Global Constraints

- **Header license.** Mọi tệp mới bắt đầu bằng header Apache-2.0 đầy đủ của `CLAUDE.md` mục 2, theo cú pháp chú thích của tệp. Không viết chuỗi SPDX nguyên văn ở chỗ khác.
- **Nhánh và PR.** Nhánh `feat/xuong-bang-ra` tạo từ `main`, rồi PR, CI, `gh pr merge --merge`. Commit theo dạng `feat: …`, `test: …`, `docs: …`, tác giả `toilact`, không có `Co-authored-by` hay dấu vết công cụ AI.
- **`DESIGN.md` trước code.** Task 1 sửa `DESIGN.md` và là commit đầu của nhánh. Task nào lệch `DESIGN.md` thì sửa `DESIGN.md` trong cùng commit.
- **Ranh giới import.** `web/` và `server/` không import lẫn nhau (`npm run lint`). Thứ tự trạng thái danh sách sống ở máy chủ; phép lọc và tìm sống ở `web/lib/board.js`.
- **Chữ.** Trạng thái thẻ luôn có biểu tượng Phosphor kèm chữ, không chỉ dùng màu. Chữ trên nút không xuống dòng. Lỗi đặt cạnh chỗ sai.
- **Khung.** Một cột, `max-width: 880px`, căn giữa. Không cuộn ngang ở cửa sổ 1024px và 1280px. Nút chính nằm ở đầu cột.
- **CHANGELOG.** Thay đổi người dùng thấy được ghi vào `CHANGELOG.md` mục `[Unreleased]`, trong cùng commit với code: `### Đã thay đổi` cho bảng rà, `### Đã thêm` cho tìm, lọc và tài liệu mẫu.
- **Đụng R1.** R1 (`feat/xuong-de-xuat-luu`, đồng đội làm song song) sửa `page.js` ở chỗ gắn `ResumeReading`, dòng 1022–1026 hôm nay. R2 giữ khối `Slot «Mẫu tờ khai»` nguyên vẹn khi di chuyển nó. R1 sẽ thêm `pending: true` vào mục chặn của `pendingSuggestions`. Bên nào merge sau thì rebase.
- **Trước mỗi commit:** `cd app && npm test` và `cd app && npm run lint` phải qua. Task 8 chạy thêm `./scripts/e2e.sh`.

## Review Focus

1. **Tải lại trang ở màn riêng.** `?phan=quy-trinh&ma=2.000635` mở lại đúng thủ tục và đúng màn. Phím Back quay về bảng rà, không rời Xưởng. Task 6, test e2e `a reload on a part screen comes back to it, and Back returns to the board`.
2. **Bấm «Phác» rồi rời sang màn khác trong lúc AI chạy.** Việc phác vẫn chạy tới xong, và thẻ hiện kết quả. Task 6, test e2e `the sketch keeps running while the officer opens a part`.
3. **«Làm lại từ đầu» khi bản mẫu đang chờ duyệt.** Máy chủ trả 409 và không xoá gì, kể cả khi trang gửi nhầm. Task 3, test `reset refuses while a part waits for approval`.
4. **Mã đã có, gõ tay, không phải bản mẫu.** Các tệp đã thả còn nguyên sau câu hỏi «Mở thủ tục đó và phác thêm từ các tệp này?», và nút «Phác thêm» chạy ba việc trên bản đã mở. Task 7, test e2e `an existing code keeps the dropped files and sketches into that procedure`.
5. **Một mã vừa đang dùng vừa có phần bị trả về.** Danh sách ghi «Trả về», không ghi «Đang dùng», và bộ lọc «Trả về» tìm thấy mã đó. Task 2, test `a returned part outranks the version in use`.

---

### Task 1: `DESIGN.md` cho bảng rà

**Files:**
- Modify: `DESIGN.md`:
  - dòng 357, `Action bar`: bỏ vế «every step of a Xưởng procedure».
  - dòng 390, `Xưởng (/thiet-ke)`.
  - dòng 391–400, `Xưởng step bar`.
  - dòng 412, `Xưởng action bar`.
  - dòng 413, `Xưởng steps`.
  - dòng 451, `Submit`.
  - dòng 514, checklist 14.

- [ ] **Step 1: Thay mục `Xưởng step bar` và `Xưởng action bar`** bằng bốn mục mới, viết bằng tiếng Anh như phần còn lại của tệp:
  - **Xưởng list.** Khối «Xưởng làm gì»: ba dòng, nút chính «Thêm thủ tục», nút phụ «Thử với tài liệu mẫu». Dưới đó là ô tìm (`type="search"`, nhãn «Tìm theo mã hoặc tên») và bộ lọc. Bộ lọc là nhóm `radio` có kiểu nút, gồm «Tất cả», «Bản nháp», «Chờ duyệt», «Trả về», «Đang dùng», mặc định «Tất cả». Danh sách một cột; mỗi dòng có một chip trạng thái và một dòng `role="status"` đếm «N thủ tục».
  - **Xưởng start screen.** Gồm ô mã, vùng thả tệp (giữ luật tệp của `Xưởng steps` hôm nay) và nút chính «Phác thủ tục».
    - Mã ngoài danh mục: thêm ô «Tên thủ tục» và nhóm «Nơi nộp hồ sơ» ngay dưới ô mã, nút đổi thành «Phác với thông tin này».
    - Mã đã có: hiện câu hỏi tại chỗ, các tệp vẫn giữ.
  - **Xưởng board.** Một cột, rộng tối đa 880px, dưới `h1` của trang.
    - Phần đầu (`.xb-head`), từ trên xuống: `h2` là tên thủ tục; dòng «mã · trạng thái»; trạng thái lưu (`role="status"`, góc phải); khối lý do trả về nếu có; dòng «Còn N việc trước khi trình» kèm danh sách việc; nút chính «Trình duyệt», `aria-disabled` khi còn việc và `aria-describedby` trỏ tới dòng đó. Xác nhận trình mở ngay dưới phần đầu, không dùng hộp thoại.
    - Năm thẻ (`.xb-card`), mỗi thẻ là một `<li>` có `h3`, trạng thái (biểu tượng và chữ), một việc kế tiếp, và một nút «Mở» hoặc «Sửa».
    - Thẻ Thông tin mở tại chỗ (`aria-expanded`). Các thẻ còn lại dẫn sang màn riêng của phần đó.
    - Nút phụ «Thêm tài liệu và phác tiếp» nằm dưới các thẻ.
    - Không còn thanh dính đáy nào.
  - **Xưởng part screen.** Phần đầu gọn, gồm nút «← Bảng rà», `h2` là tên phần, và dòng «Còn N việc». Không có nút trình. Nội dung của phần giữ như hôm nay.
- [ ] **Step 2: Bảng trạng thái thẻ** trong mục Xưởng board. Mỗi trạng thái có một biểu tượng Phosphor:
  - Đang phác…: `CircleNotch`, dừng khi `prefers-reduced-motion`.
  - Lỗi: `XCircle`, kèm «Thử lại».
  - AI đã điền, cần rà: `Sparkle`.
  - Cần sửa: `Warning`.
  - Thiếu…: `Circle`.
  - Đã rà: `CheckCircle`.
  - Không bắt buộc: `Minus`.
  
  Thứ tự ưu tiên giữa các trạng thái: Đang phác > Lỗi > Cần sửa > Cần rà > Thiếu > Đã rà.
- [ ] **Step 3: Sửa các dòng 357, 390, 413, 451 và checklist 14** cho khớp. Sửa dòng 413 theo hai vế sau:
  - Giữ luật của từng phần (Thông tin, Giấy tờ…).
  - Bỏ «Bắt đầu» và «Rà và trình» ra khỏi danh sách bước.
  
  Checklist 14 mới: «Trên Xưởng, mỗi thẻ có biểu tượng kèm chữ trạng thái; chỉ phần đầu bảng rà có nút trình; không có thanh dính đáy; không cuộn ngang ở 1024px».
- [ ] **Step 4: Commit**

```bash
git add DESIGN.md
git commit -m "docs: describe the one-column review board of the Xưởng"
```

### Task 2: Trạng thái hiển thị trên danh sách thủ tục

**Files:**
- Create: `app/server/serviceList.js`, `app/server/serviceList.test.js`
- Modify: `app/server/routes/designer.js:31`

**Interfaces:**
- Produces: `GET /api/designer/services` trả về như cũ, thêm vào mỗi dòng trường `state: 'tra-ve' | 'cho-duyet' | 'nhap' | 'xuat-ban'`.
- Produces: `listState(row: { code, status, draft }, open: Array<{ ref, status }>): string` và `withStates(rows, open): rows`.

- [ ] **Step 1: Viết test `serviceList.test.js`**

```js
test('a returned part outranks the version in use', () => {
  assert.equal(listState({ code: 'a', status: 'xuat-ban', draft: null }, [{ ref: 'a', status: 'cho-duyet' }, { ref: 'a', status: 'tra-ve' }]), 'tra-ve')
})
test('waiting outranks a draft', () => {
  assert.equal(listState({ code: 'a', status: 'xuat-ban', draft: {} }, [{ ref: 'a', status: 'cho-duyet' }]), 'cho-duyet')
})
test('a draft of a procedure in use reads as a draft', () => {
  assert.equal(listState({ code: 'a', status: 'xuat-ban', draft: {} }, []), 'nhap')
  assert.equal(listState({ code: 'a', status: 'nhap', draft: null }, []), 'nhap')
  assert.equal(listState({ code: 'a', status: 'xuat-ban', draft: null }, [{ ref: 'b', status: 'tra-ve' }]), 'xuat-ban')
})
```

- [ ] **Step 2: Chạy** `cd app && node --test server/serviceList.test.js`. Kỳ vọng: FAIL, vì `listState` chưa có.
- [ ] **Step 3: Viết `listState` và `withStates`**, rồi sửa route.
  - Route gọi song song lệnh đọc `services` cũ và `gw(token, '/data/drafts?status=in.(cho-duyet,tra-ve)&kind=in.(thu-tuc,quy-tac,quy-trinh)&select=ref,status')`, rồi trả `withStates(rows, open)`.
  - `quy-trinh` có thể chưa nằm trong `CHECK` của `drafts.kind`. Kiểm tra `KIND_ORDER` của `app/server/bundles.js` và dùng đúng danh sách đó.
- [ ] **Step 4: Thêm một ca vào `app/server/designer.test.js`** (gần dòng 275): `the list carries each code's state`. Dựng gw giả trả một dòng `drafts` có `tra-ve`, rồi kiểm `listed[0].state === 'tra-ve'`.
- [ ] **Step 5: Chạy** `cd app && npm test`. Kỳ vọng: PASS.
- [ ] **Step 6: Commit** `feat: give each procedure in the Xưởng list one state`

### Task 3: Bỏ bản đang soạn để làm lại từ đầu

**Files:**
- Modify: `app/server/bundles.js` (thêm `resetDraft`), `app/server/routes/drafts.js` (route), `app/server/routes/roles.test.js:37` (thêm route vào bảng quyền)
- Test: `app/server/routes/drafts.test.js`

**Interfaces:**
- Produces: `POST /api/designer/services/:code/reset`, chỉ cho chuyên viên (`cvOnly`).
  - Thành công trả `204`.
  - Còn phần nào đang `cho-duyet` thì trả `409` với `{ message: 'Bản này đang chờ Lãnh đạo Sở duyệt, chưa làm lại được.' }`.
  - Mã không có trong `services` thì trả `404`.
- Produces: `resetDraft({ gw, token, code }): Promise<void>`. Hàm này:
  - với thủ tục đã xuất bản (`status` khác `nhap`): đặt `services.draft = null`;
  - với thủ tục chưa từng xuất bản (`status = 'nhap'`): xoá hẳn dòng `services`;
  - xoá các dòng `drafts` có `ref = code`, `kind` thuộc `KIND_ORDER` và `status` thuộc `nhap`, `tra-ve`.
  
  `service_readings` và `rule_suggestions` của R1 không bị đụng. Lần đọc mới sẽ tự thay lần đọc cũ, theo đúng quyết định của R1.

- [ ] **Step 1: Viết test trong `drafts.test.js`**, theo cách dựng `buildApp` có gw giả mà tệp đang dùng.
  - `reset drops the open drafts and the procedure draft`: gw ghi lại các lệnh đã gọi. Kiểm có `PATCH /data/services?code=eq.2.000635` với `{ draft: null }` và có `DELETE /data/drafts?ref=eq.2.000635&…status=in.(nhap,tra-ve)`. Mã trả về là 204.
  - `reset refuses while a part waits for approval`: gw trả một dòng `cho-duyet`. Kỳ vọng 409, và không có lệnh `PATCH` hay `DELETE` nào được gọi.
  - `reset of a never-published procedure removes its row`: `status: 'nhap'`. Kiểm có `DELETE /data/services?code=eq.…`.
  - `a lanh-dao-so cannot reset`: kỳ vọng 403.
- [ ] **Step 2: Chạy** `cd app && node --test server/routes/drafts.test.js`. Kỳ vọng: FAIL, vì route chưa có (404).
- [ ] **Step 3: Viết `resetDraft` và route.** Đọc các dòng `cho-duyet` bằng `openDrafts(gw, token, code, 'cho-duyet')` có sẵn trong `bundles.js`.
- [ ] **Step 4: Thêm `'POST /api/designer/services/:code/reset'`** vào danh sách của `roles.test.js`. Chạy `cd app && npm test`. Kỳ vọng: PASS.
- [ ] **Step 5: Commit** `feat: let an officer reset a procedure draft to start over`

### Task 4: `web/lib/board.js`, phép tính thuần của bảng rà

**Files:**
- Create: `app/web/lib/board.js`, `app/web/lib/board.test.js`

**Interfaces:**
- Produces:
  - `CARDS`: `[{ id: 'thong-tin', label: 'Thông tin' }, { id: 'giay-to', label: 'Giấy tờ và tờ khai' }, { id: 'quy-tac', label: 'Quy tắc' }, { id: 'quy-trinh', label: 'Quy trình' }, { id: 'chay-thu', label: 'Chạy thử' }]`.
  - `PART_SCREENS = ['giay-to', 'quy-tac', 'quy-trinh', 'chay-thu']`, các thẻ có màn riêng.
  - `cardState(id, ctx): { tone, text }`.
    - `tone` là một trong `'busy' | 'error' | 'warn' | 'review' | 'todo' | 'done' | 'optional'`.
    - `ctx = { service, jobs, blockers, rules, workflow, reading, trial }`:
      - `jobs`: các việc phác, như `jobs` của trang.
      - `blockers`: `check.blockers`, mỗi mục `{ kind, message, pending? }`.
      - `rules`: `kids['quy-tac']`, gồm `{ has, count, pending }`.
      - `workflow`: `kids['quy-trinh']`, gồm `{ has, count, review }`.
      - `reading`: bộ đọc đang mở hay không, kiểu `'form' | null`.
      - `trial`: `lastTrial`.
  - `todoCount(ctx): number`: số thẻ, trừ Chạy thử, có `tone` khác `done`.
  - `todoLines(ctx): Array<{ id, text }>`: dòng dưới «Còn N việc», mỗi thẻ chưa xong một dòng.
  - `matchesQuery(row, query): boolean`: tìm theo mã, hoặc theo tên đã bỏ dấu, không phân biệt hoa thường. Tên lấy từ `(row.draft ?? row.jsonld)?.name ?? row.name`.
  - `LIST_STATES = { nhap: 'Bản nháp', 'cho-duyet': 'Chờ duyệt', 'tra-ve': 'Trả về', 'xuat-ban': 'Đang dùng' }`.
  - `filterRows(rows, { query, state }): rows`, với `state` là `'all'` hoặc một khoá của `LIST_STATES`.
  - `screenFromUrl(search): { code: string | null, part: string | null, sample: boolean }` đọc `ma`, `phan`, `mau=1`. `phan` không thuộc `PART_SCREENS` và không phải `'bat-dau'` thì trả `null`.
  - `urlFor({ code, part }): string`.

Bảng luật của `cardState`, xét theo thứ tự từ trên xuống, luật nào khớp trước thì dùng:

| Thẻ | busy | error | warn | review | todo | done |
|---|---|---|---|---|---|---|
| mọi thẻ có việc phác | một việc trong `JOB_STEPS` (`web/lib/sketchStart.js`) của thẻ đang `busy` hoặc `wait` → «Đang phác…» | một việc của thẻ `error` → chữ lỗi của việc đó | | | | |
| thong-tin | | | có blocker `thu-tuc` không `pending` → message đầu tiên | — | thiếu `name`, `processingTime` hoặc `offers.price` → «Thiếu tên, thời hạn hoặc lệ phí» | «Đã rà» |
| giay-to | | | — | `reading === 'form'`, hoặc có blocker `thu-tuc` mà `pending` → «AI đã điền, cần rà» | thiếu `documentsRequired` hoặc `x:fields` → «Thiếu giấy tờ hoặc trường tờ khai» | «Đã rà» |
| quy-tac | | | blocker `quy-tac` không `pending` | `rules.pending > 0`, hoặc blocker `quy-tac` `pending` → «Còn N đề xuất cần rà» | `!rules.has` → «Chưa có quy tắc» | «N quy tắc, đã rà» |
| quy-trinh | | | blocker `quy-trinh` | `workflow.review > 0` → «Còn N bước cần rà» | `!workflow.has` → «Chưa có quy trình» | «N bước, đã rà» |
| chay-thu | | | | | `optional`: «Không bắt buộc, chưa chạy» | `trial?.matches` → «Đã chạy thử khớp» |

- [ ] **Step 1: Viết `board.test.js`.** Mỗi dòng của bảng có ít nhất một ca. Bắt buộc có các ca sau:
  - `a running job wins over every other state`: `jobs['quy-trinh'] = { status: 'busy' }` cộng một blocker `quy-trinh` → `tone === 'busy'`.
  - `a pending blocker reads as review, a plain one as warn`: blocker `{ kind: 'quy-tac', message: 'x', pending: true }` → `'review'`; bỏ `pending` → `'warn'`.
  - `the trial run never counts as work left`: mọi thẻ `done`, không có lần chạy thử → `todoCount === 0`.
  - `search ignores marks and case`: tên «Cấp bản sao từ sổ gốc», chuỗi tìm `cap ban sao` → `true`; chuỗi tìm `2.000635` khớp với mã.
  - `filterRows keeps one state`: ba dòng có `state` khác nhau, lọc `'tra-ve'` → còn một dòng.
  - `screenFromUrl drops an unknown part`: `?ma=2.000635&phan=xyz` → `{ code: '2.000635', part: null, sample: false }`.
- [ ] **Step 2: Chạy** `cd app && node --test web/lib/board.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3: Viết `board.js`.** Bỏ dấu bằng `normalize('NFD').replace(/\p{M}/gu, '')`, rồi đổi `đ` thành `d`.
- [ ] **Step 4: Chạy lại.** Kỳ vọng: PASS.
- [ ] **Step 5: Commit** `feat: derive the review board's card states from the draft`

### Task 5: Trang danh sách: «Xưởng làm gì», tìm, lọc, tài liệu mẫu

**Files:**
- Create: `app/web/app/(so)/thiet-ke/ServiceList.js`
- Create: `app/web/public/mau/xuong-to-khai-mau.docx`, `app/web/public/mau/xuong-qt-cap-ban-sao.docx`. Chép từ `app/test-fixtures/`; `REUSE.toml` đã phủ `app/web/public/mau/*`.
- Modify: `app/web/app/(so)/thiet-ke/page.js:1061-1088` (khối danh sách), `app/web/app/screens/xuong.css`

**Interfaces:**
- Consumes: `filterRows`, `LIST_STATES` (Task 4); `row.state` (Task 2).
- Produces: `<ServiceList rows readOnly busy error onOpen={(row) => …} onNew={() => …} onSample={() => …} />`. Thành phần tự giữ `query` và `state` của bộ lọc.
- Produces: `sampleFiles(): Promise<Array<{ file: File, name, label }>>` trong `ServiceList.js`, export riêng.
  - Lấy hai tệp bằng `fetch('/mau/…')` rồi dựng `new File([blob], name)`.
  - Nhãn: tờ khai là `'to-khai'`, quy trình là `'quy-trinh'`. Kiểm `LABELS` của `web/lib/sketchStart.js` và dùng đúng khoá trong đó.

Nội dung khối «Xưởng làm gì». Đây là chữ cố định:
> **Xưởng thủ tục** dựng một thủ tục hành chính từ tài liệu bạn có.
> Thả mẫu tờ khai và quy trình nội bộ, AI trên máy chủ phác thông tin, tờ khai, quy tắc và quy trình.
> Bạn rà từng phần rồi trình Lãnh đạo Sở duyệt. Chưa có tài liệu? Thử với bộ tài liệu mẫu.

- [ ] **Step 1: Viết `ServiceList`.**
  - Vai `ld` (`readOnly`) không thấy hai nút.
  - Danh sách rỗng sau khi lọc thì hiện «Không có thủ tục nào khớp» kèm nút «Xoá bộ lọc».
  - Giữ `id={\`d-row-${code}\`}` trên nút Mở, vì `page.js` trả focus về nút đó.
- [ ] **Step 2: Thay khối danh sách của `page.js`** bằng `<ServiceList … />`. `onNew` gọi `edit(null)`. `onSample` gọi `startSample()`, viết ở Task 7; tạm thời gọi `edit(null)`, rồi đặt mã `2.000635` và các tệp lấy từ `sampleFiles()`.
- [ ] **Step 3: Chạy** `cd app && npm test && npm run lint`. Kỳ vọng: PASS.
- [ ] **Step 4: Commit**, kèm dòng CHANGELOG `### Đã thêm`: «Xưởng: ô tìm, bộ lọc trạng thái và nút "Thử với tài liệu mẫu" ở trang danh sách». Thông điệp commit: `feat: search, filter and a sample set on the Xưởng list`.

### Task 6: Bảng rà thay thanh bước và thanh hành động

**Files:**
- Create: `app/web/app/(so)/thiet-ke/Board.js` (năm thẻ, kèm thẻ Thông tin mở tại chỗ), `BoardHeader.js`, `PartScreen.js`
- Modify: `app/web/app/(so)/thiet-ke/page.js` (dòng 794–867 và 893–1059), `app/web/app/(so)/thiet-ke/WorkflowTab.js:98`, `app/web/app/screens/xuong.css`
- Delete: `StepBar.js`, `StepReview.js`, `ActionBar.js`. Trước khi xoá, chạy `grep -rn "ActionBar\|StepBar\|StepReview" app/web` và không được còn chỗ dùng nào khác. Nếu còn, giữ tệp lại và ghi vào PR.
- Modify: `app/web/lib/wizard.js` và `wizard.test.js`, bỏ `STEPS`, `visibleSteps`, `firstStep`, `stepAfter`, `stepState` khi không còn ai dùng. Giữ `autosaveReady`, `nextSave`, `submitText`, `nothingChanged`, `unsavedStep`, `effectiveText`, `reviewLine` nếu còn được dùng.

**Interfaces:**
- Consumes: `cardState`, `todoCount`, `todoLines`, `CARDS`, `PART_SCREENS`, `screenFromUrl`, `urlFor` (Task 4).
- Produces: biến `part` của `page.js`, kiểu `null | 'bat-dau' | 'giay-to' | 'quy-tac' | 'quy-trinh' | 'chay-thu'`. Nó thay `step`. `null` nghĩa là đang ở bảng rà, và Thông tin hiện trong bảng rà. `goTo(id)` của `page.js` giữ tên cũ; khi `id === 'thong-tin'` thì về bảng rà và mở thẻ Thông tin.
- Produces: `WorkflowTab` báo thêm `review` trong `onStatus`, là số bước có `status` bằng `'ai'` hoặc `'unsourced'`.
- Produces: `<BoardHeader service code state savedLine returnReason todo lines question onSubmit cannotSubmit readOnly />`. `question` có hình `{ id, title, note, extra, keep, onKeep, action }`, chép từ `ActionBar` cùng phần markup `role="alertdialog"` và luật focus của nó.
- Produces: `<PartScreen label todo onBack>{children}</PartScreen>`.

- [ ] **Step 1: Viết hai test e2e đỏ trong `e2e/xuong.spec.mjs`**, dùng `startNew` và `mockAi` sẵn có:
  - `a reload on a part screen comes back to it, and Back returns to the board`: mở `2.000635` từ danh sách, bấm «Mở» trên thẻ Quy trình, kỳ vọng URL chứa `phan=quy-trinh`. Gọi `page.reload()`, thấy `h2` «Quy trình». Gọi `page.goBack()`, thấy danh sách thẻ `getByRole('list', { name: 'Các phần của thủ tục' })`.
  - `the sketch keeps running while the officer opens a part`: `mockAi` với lần phác quy trình trễ khoảng 1,5 giây. Bấm «Phác thủ tục», mở ngay màn Giấy tờ, quay về bảng. Thẻ Quy trình chuyển từ «Đang phác…» sang «Còn N bước cần rà».
- [ ] **Step 2: Chạy** `./scripts/e2e.sh xuong`, hoặc lệnh Playwright mà `CONTRIBUTING.md` ghi cho một tệp. Kỳ vọng: FAIL.
- [ ] **Step 3: Đổi điều hướng của `page.js`.**
  - Thay `step` bằng `part`. `part` lấy giá trị đầu từ `screenFromUrl(location.search)` khi mở trang. Dòng 781 không còn xoá `ma` khỏi URL; `edit(row)` ghi `urlFor({ code })` bằng `history.replaceState`.
  - Đổi `part` thì `history.pushState(null, '', urlFor({ code, part }))`. Thêm một `popstate` đọc lại `part`.
  - `panel(id, …)` dùng `hidden={part !== id}`. Panel Thông tin nằm trong `Board`, ở thẻ Thông tin khi thẻ đó mở.
  - `loadCheck` chạy khi đang ở bảng rà (`part === null`) và sau mỗi lần lưu, thay cho điều kiện `step === 'ra-trinh'` ở dòng 259 và 278.
  - Bỏ `StepBar`, `ActionBar`, `StepReview`, `withReview`, `seen`. `filled` cũng bỏ nếu không còn ai đọc.
  - Dòng trạng thái lưu (`status`, dòng 824–837) chuyển vào `BoardHeader` qua prop `savedLine`. Bỏ các nhánh dùng `step === 'ra-trinh'`, vì `todoLines` đã nói phần đó.
  - Trong màn Giấy tờ, khối `Slot «Mẫu tờ khai»` cùng `readerFor` giữ nguyên thứ tự và giữ prop (xem «Đụng R1» ở Global Constraints).
- [ ] **Step 4: Viết `Board`, `BoardHeader`, `PartScreen` và CSS.**
  - `.xb` có `max-width: 880px; margin-inline: auto`.
  - Không còn `.action-bar[data-xuong]`, nên bỏ luật `--foot-h` ở `xuong.css:180-181`. Luật ở `citizen.css:138` vẫn có giá trị mặc định `0px`, nên giữ.
  - Thẻ trả về: `service.status` hoặc `row.state === 'tra-ve'` thì hiện `return_reason`. Lấy lý do từ dòng `drafts` trong kết quả của `/check`. Nếu `/check` chưa trả lý do, thêm `returnReason` vào `checkBundle` (`app/server/bundles.js`) và một test ở `app/server/bundles.test.js`: `check carries the reason of a returned part`.
- [ ] **Step 5: Thêm `review` vào `onStatus` của `WorkflowTab`.**
- [ ] **Step 6: Sửa các test e2e cũ đi bằng thanh bước.** `openStep` (dòng 38) và `stepState` (dòng 301) đổi thành hàm đi bằng thẻ: `openPart(page, label)` bấm «Mở» trên thẻ có `h3` là `label`; `cardState(page, label)` đọc chữ trạng thái của thẻ. Test dòng 173 đổi tên thành `an existing procedure opens on the board`. Test dòng 536 đổi thành `the board shows five cards`.
- [ ] **Step 7: Chạy** `cd app && npm test && npm run lint`, rồi `./scripts/e2e.sh`. Kỳ vọng: PASS cả hai test mới và mọi test Xưởng cũ.
- [ ] **Step 8: Commit**, kèm dòng CHANGELOG `### Đã thay đổi`: «Xưởng: bảng rà một cột thay thanh 7 bước; nút Trình duyệt ở đầu bảng; mỗi phần có trạng thái bằng chữ và việc kế tiếp». Thông điệp commit: `feat: replace the Xưởng step bar with a one-column review board`.

### Task 7: Màn Bắt đầu: mã đã có, mã ngoài danh mục, bản mẫu

**Files:**
- Create: `app/web/app/(so)/thiet-ke/StartScreen.js`. Dời panel `bat-dau` (ô mã, `Slot`, `StartStep`) vào đây. `StartStep.js` giữ nguyên làm phần con.
- Modify: `app/web/app/(so)/thiet-ke/page.js` (`sketchAll` khoảng dòng 540–573, `openRow` dòng 618, `lookUp` dòng 649, `resetSketch` dòng 463), `app/web/lib/workshop.js` (`lookupQuestion`), `app/web/lib/workshop.test.js`

**Interfaces:**
- Consumes: `POST /api/designer/services/:code/reset` (Task 3); `sampleFiles()` (Task 5); `part === 'bat-dau'` (Task 6).
- Produces:
  - `startSample()` trong `page.js`.
  - `lookupQuestion` nhận thêm `asking === 'sketch-existing'`. Câu hỏi: `{ title: 'Mã ${code} đã có. Mở thủ tục đó và phác thêm từ các tệp này?', note: 'Các tệp đã thả vẫn giữ.', keep: 'Hủy', go: 'Mở và phác thêm' }`.
  - `lookupQuestion` nhận thêm `asking === 'sample-reset'`. Câu hỏi: `{ title: 'Đã có bản nháp mẫu 2.000635.', note: '', keep: 'Mở bản đang làm', go: 'Làm lại từ đầu' }`. Khi bản mẫu đang chờ duyệt, câu hỏi là `{ title: 'Bản mẫu đang chờ Lãnh đạo Sở duyệt.', keep: 'Hủy', go: 'Mở bản đang làm' }`.

Luồng, mỗi ca một câu hỏi hiện tại chỗ trong `StartScreen`, không ở thanh dưới:
- **Mã đã có (B6).** Lần tra trả `existing: true` và người dùng đã thả tệp. Hỏi `sketch-existing`. «Mở và phác thêm» chạy `edit(row)` nhưng giữ tệp: `edit` nhận thêm tham số `{ keepFiles: true }` và truyền tiếp vào `resetSketch(!keepFiles)`. Sau đó chạy `moreJobs()` cho ba việc `afterSave` trên bản vừa mở, rồi `part = null` để về bảng rà. Chưa thả tệp nào thì giữ hành vi `open` hôm nay.
- **Mã ngoài danh mục (B7).** Lần tra trả 404 (`outcome.notFound`). Không chặn ba việc như hôm nay; hiện ô `#d-start-name` («Tên thủ tục», bắt buộc) và nhóm `radio` «Nơi nộp hồ sơ» dùng `JURISDICTIONS`, ngay dưới ô mã. Nút chính đổi chữ thành «Phác với thông tin này». Bấm nút thì ghi `name` và `x:jurisdiction` vào `s`, rồi chạy tiếp `sketchAll` từ bước lưu. `autosaveReady` khi đó sẽ đúng.
- **Bản mẫu.** `startSample()` tìm dòng `2.000635` trong `rows`:
  - Không có `draft`, và `state` không phải `nhap`, `tra-ve`, `cho-duyet`: chạy như một thủ tục mới có mã `2.000635`, các tệp lấy từ `sampleFiles()`, rồi tự bấm «Phác thủ tục».
  - Đang có bản nháp (`state` là `nhap` hoặc `tra-ve`): hỏi `sample-reset`. «Làm lại từ đầu» gọi `POST …/2.000635/reset`, `refreshRows()`, rồi chạy như dòng trên. «Mở bản đang làm» chạy `edit(row)`.
  - `state === 'cho-duyet'`: hỏi câu chờ duyệt, chỉ có «Mở bản đang làm».
- Bấm «Phác thủ tục» xong thì `part = null` ngay, để người dùng vào bảng rà trong lúc các việc chạy (quyết định 9.2, «Trong lúc phác»).
- Nút «Thêm tài liệu và phác tiếp» trên bảng rà đặt `part = 'bat-dau'` với mã đã khoá (`readOnly` vì `!isNew`). Nút chính của `StartScreen` khi đó là «Phác tiếp», gọi `moreJobs()`.

- [ ] **Step 1: Viết test trong `workshop.test.js`**: `lookupQuestion asks to sketch into an existing code` và `lookupQuestion offers the sample reset, or only opening while it waits`, với đúng các chữ ở trên.
- [ ] **Step 2: Viết ba test e2e đỏ**:
  - `an existing code keeps the dropped files and sketches into that procedure`: mã `1.004873` đã có trong seed, thả hai tệp, bấm «Phác thủ tục», thấy câu hỏi, bấm «Mở và phác thêm». Bảng rà hiện, và thẻ Quy trình có «Đang phác…» hoặc «Còn N bước cần rà».
  - `a code outside the catalog asks its name on the start screen and runs all four jobs`: `mockAi` với `lookup: 404`, mã `e2e-ngoai-${Date.now()}`. Thấy ô «Tên thủ tục» trên màn Bắt đầu. Điền tên, chọn nơi nộp, bấm «Phác với thông tin này». Không thẻ nào báo «chặn».
  - `the sample asks before it starts over`: chạy «Thử với tài liệu mẫu» hai lần. Lần hai thấy «Đã có bản nháp mẫu 2.000635.», bấm «Làm lại từ đầu», và bảng rà mở với các việc đang phác. Test này dùng `2.000635`, nên `test.afterEach` phải gọi route reset để `main` không giữ bản nháp mẫu.
- [ ] **Step 3: Chạy** cả hai nhóm test. Kỳ vọng: FAIL.
- [ ] **Step 4: Viết `StartScreen` và sửa `page.js`, `workshop.js`** theo luồng trên.
- [ ] **Step 5: Chạy** `cd app && npm test && npm run lint`, rồi `./scripts/e2e.sh`. Kỳ vọng: PASS.
- [ ] **Step 6: Commit**, kèm dòng CHANGELOG `### Đã thay đổi`:
  - «Xưởng: mã đã có giữ các tệp vừa thả và hỏi trước khi phác thêm».
  - «mã ngoài danh mục hỏi tên và nơi nộp ngay ở màn Bắt đầu».
  - «tài liệu mẫu hỏi trước khi làm lại».
  
  Thông điệp commit: `feat: the Xưởng start screen handles known, unknown and sample codes`.

### Task 8: Kiểm cả đợt và dọn

**Files:**
- Modify: `docs/design/2026-11-24-xuong-bang-ra-design.md`, dòng trạng thái ở đầu tệp: «R2 xong (PR #…)».

- [ ] **Step 1:** Chạy `grep -rn "Rà và trình\|Các bước của thủ tục\|xs-steps\|action-bar\[data-xuong\]" app/web e2e DESIGN.md`. Kỳ vọng: không còn kết quả, trừ chỗ có chủ đích được ghi trong PR.
- [ ] **Step 2:** Chạy đủ mục 10 của thiết kế: `npm test`, `npm run lint`, `uvx reuse lint`, `./scripts/smoke.sh`, `./scripts/e2e.sh`.
- [ ] **Step 3: Kiểm tay**, vai `chuyenvien.an`, host Ollama bật, cửa sổ 1280px rồi 1024px:
  - «Thử với tài liệu mẫu» vào bảng rà, bốn thẻ chạy, rà, trình.
  - Tải lại ở màn Quy trình.
  - Mã đã có.
  - Mã ngoài danh mục.
  - Tắt Ollama: thẻ hiện lỗi kèm «Thử lại».
  - Không cuộn ngang, và nút «Trình duyệt» thấy được mà không cuộn.
- [ ] **Step 4: Commit** `docs: mark round R2 of the Xưởng rework done`, rồi đẩy nhánh và mở PR bằng `gh pr create`. Thân PR liệt kê mọi tệp giữ lại ở Task 6 cùng lý do.

## Kiểm chứng cả đợt

- `cd app && npm test`, `cd app && npm run lint`, `uvx reuse lint`, `./scripts/smoke.sh`, `./scripts/e2e.sh` đều qua.
- Năm ca của Review Focus có test và đều xanh.
- Sau khi R1 merge: đề xuất quy tắc còn lại sau khi tải lại trang làm thẻ Quy tắc hiện «cần rà», và «Còn N việc» bằng đúng số chặn của `/check`. Nếu R1 merge sau R2, bên R1 kiểm điểm này.
