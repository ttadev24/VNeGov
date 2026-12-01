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
# M11 PR 3 `feat/giao-dien-nguoi-dan`: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vẽ lại ba trang người dân (Hỏi đáp toàn cảnh có trích dẫn nối sáng, Thủ tục, Hồ sơ của tôi), chế độ người cao tuổi và thanh hỗ trợ theo DESIGN.md, không còn dựa vào `legacy.css`.

**Architecture:** Mọi quyết định dữ liệu mới (thẻ nguồn, tách dấu `[n]`, đoạn trích, chip thủ tục, hàng hồ sơ) là hàm thuần trong `app/web/lib/` có test `node --test`; component chỉ vẽ từ kết quả. CSS của các màn người dân nằm ở một tệp mới `app/web/app/citizen.css` (một khối `@layer screens`), chip dùng chung `.badge` vào `components.css`. Một test quét `className` của các tệp đã làm lại để chắc không còn class nào của `legacy.css`. Không đổi API (D43).

**Tech Stack:** Next.js 16 xuất tĩnh, React 19, CSS thuần (`@layer`), `radix-ui` 1.8.1 (Dialog), `@phosphor-icons/react` 2.1.10, Fastify, `node --test`.

**Spec:** [2026-11-10-giao-dien-moi-design.md](2026-11-10-giao-dien-moi-design.md) (D29, D43–D49, bảng PR hàng 3) và [DESIGN.md](../../DESIGN.md) mục 6 (Linked citations, Empty conversation, Support bar, Older-user mode, Chips, Dialog), mục 7 (Asking), mục 9, mục 10 (Conversation, Catalogue, List; Q&A, Procedures, My cases), mục 13. Mockup trích dẫn: [mockup/diem-nhan.html](mockup/diem-nhan.html).

## Global Constraints

- Mọi tệp mới có header Apache-2.0 đầy đủ; không viết chuỗi thẻ SPDX dạng literal ngoài header.
- `citizen.css` là một khối `@layer screens`, không có màu, bo góc hay bóng ghi thẳng, không style class nào `legacy.css` đã style (test sẵn có, thêm tệp vào danh sách ở Task 1).
- Các tệp đã làm lại không dùng class của `legacy.css` trong `className` (test mới ở Task 1). Tên cũ cần tránh, ví dụ: `.primary`, `.secondary`, `.link`, `.chip`, `.tag`, `.stamp`, `.row`, `.hero`, `.tile`, `.bento`, `.status`, `.error`, `.note`, `.field`, `.actions`, `.doc-meta`, `.support-*`, `.ask-*`, `.case-*`, `.step-path*`.
- Nút: Primary là `btn btn-primary` (một nút đỏ mỗi vùng), Secondary là `btn`, Ghost là `btn btn-ghost`. Mọi đích chạm tối thiểu 44px dưới 1024px; ở chế độ người cao tuổi 56px.
- Chữ hiển thị tiếng Việt, không gạch dài (— hay –), không emoji, không thuật ngữ BPMN, task, workflow. Icon chỉ từ `@phosphor-icons/react` qua `components/shell/icons.js`.
- Chip dùng `.badge` với `data-tone="ok|warn|bad|info|neutral"`, luôn có chữ (và glyph khi DESIGN.md ghi), không bao giờ chỉ màu.
- Luồng, logic và test hiện có của `lib/*` giữ nguyên; chỉ thay lớp trình bày (thiết kế mục 2).
- Mọi chuyển động tôn trọng `prefers-reduced-motion`; không phần tử nào chờ ở `opacity: 0` cho script.
- `web/` và `server/` không nhập lẫn nhau. Không thêm phụ thuộc. Không promote lên `prod` (D23).
- Commit đứng tên `toilact <dochithanh268@gmail.com>`, dạng `<type>: <mô tả tiếng Anh>`, không dòng đồng tác giả, không dấu vết công cụ AI.

## Review Focus

1. Câu trả lời có dấu `[n]` mà `n` lớn hơn số căn cứ, `[0]`, hay chữ `[abc]` (trước khi lát D30 xong, LLM có thể chèn bừa): dấu không khớp giữ nguyên là chữ, không thành nút, không vỡ câu. Test ở Task 2.
2. Một căn cứ điều luật đọc lỗi hoặc trả trang không có `text`: thẻ vẫn có số, nhãn, liên kết; không chip xanh, không đoạn trích rỗng. Test ở Task 2 (`articleCard(null)`), kiểm tay ở Task 3.
3. Hội thoại cũ lưu trong `sessionStorage` (`readChat`) có câu trả lời không có `asOf` hay có căn cứ thiếu `uri`: vẫn vẽ được, thẻ đọc theo hôm nay. Test ở Task 2 (`sourceCards` với `uri` hỏng).
4. Thủ tục có `price: null`, `processingTime` không phải `PnD`, `documentsRequired` rỗng: chip "Chưa rõ lệ phí", không chip thời hạn, không có `<details>`. Test ở Task 4.
5. Hồ sơ không có `progress` (nộp trước khi có luồng) hoặc đã đóng (`clock: null`): không vòng tiến độ, không chip hạn, vẫn có chip trạng thái. Test ở Task 5.

---

### Task 1: Nền cho các màn người dân, và hai việc còn lại của PR 2

**Files:**
- Create: `app/web/app/citizen.css` (khối `@layer screens { }` rỗng ban đầu)
- Modify: `app/web/app/layout.js` (import `./citizen.css` sau `./portal.css`)
- Modify: `app/web/app/components.css` (thêm `.badge` và các tone)
- Modify: `app/web/lib/styles.test.js`
- Modify: `app/server/workflow.test.js` (sau test "an old QR at / …", dòng 138)
- Modify: `app/web/app/(main)/hoi-dap/page.js` (khối `?hoi=` có comment riêng, không nằm dưới comment không liên quan)

**Interfaces:**
- Produces: class `.badge` với `data-tone` `ok` (`--success-700` trên `--success-50`), `warn` (`--warning-700` trên `--warning-50`), `bad` (`--brand-600` trên `--brand-50`), `info` (`--info-700` trên `--info-50`), `neutral` (`--ink-700` trên `--ink-100`); pill, 24px cao, chữ 0.8125rem weight 600. Hằng `REDONE` trong `styles.test.js`: danh sách tệp JS đã làm lại, các task sau thêm tệp của mình vào.

- [ ] **Step 1: Viết test**

Trong `styles.test.js`: thêm `const citizen = read('../app/citizen.css')`; một test như của `portal.css` ("citizen.css is one @layer screens block with no literal color, radius or shadow"); thêm `'citizen.css'` vào vòng lặp của test chống trùng class. Thêm test mới:

```js
// Screens moved off legacy.css must not reach back for its classes, or PR 7 cannot delete it.
// .mono and .visually-hidden are utilities PR 7 moves to the base layer; the shell overrides stay on purpose.
const KEPT = new Set(['.mono', '.visually-hidden', ...SHELL_OVERRIDES])
const REDONE = []
test('redone citizen files use no class that legacy.css styles', () => {
  const old = selectors(legacy)
  for (const file of REDONE) {
    const names = [...read(file).matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)].flatMap((m) => (m[1] ?? m[2]).split(/\s+/))
    const clash = names.filter((n) => /^[a-z][\w-]*$/.test(n) && old.has(`.${n}`) && !KEPT.has(`.${n}`))
    assert.deepEqual(clash, [], file)
  }
})
```

Trong `workflow.test.js` thêm hai test: `/?cao-tuoi=0&x=1` trả 302 với `location` `/hoi-dap?cao-tuoi=0&x=1`; `/` (không tham số) và `/?x=1` không trả 302.

- [ ] **Step 2: Chạy, thấy đỏ**

Run: `cd app && node --test web/lib/styles.test.js server/workflow.test.js`
Expected: FAIL ở test `citizen.css` (tệp chưa có nên không khớp `@layer screens`). Hai test máy chủ mới **đã xanh** vì hành vi có từ PR 2: đây là test bổ sung độ phủ (lỗi nhỏ của rà PR 2), ghi điều này vào sổ.

- [ ] **Step 3: Tạo `citizen.css`, import trong `layout.js`, thêm `.badge` vào `components.css`; dời comment của khối `?hoi=` trong `hoi-dap/page.js` lên ngay trên khối đó**

- [ ] **Step 4: Chạy lại**

Run: `cd app && node --test web/lib/styles.test.js server/workflow.test.js`
Expected: PASS hết.

- [ ] **Step 5: Commit**

```bash
git add app/web/app/citizen.css app/web/app/layout.js app/web/app/components.css app/web/lib/styles.test.js app/server/workflow.test.js "app/web/app/(main)/hoi-dap/page.js"
git commit -m "test: guard the citizen screens against legacy classes and cover the old QR edge cases"
```

---

### Task 2: Hàm thuần cho trích dẫn (D29, D43)

**Files:**
- Create: `app/web/lib/citations.js`
- Test: `app/web/lib/citations.test.js`

**Interfaces:**
- Consumes: `citationHref(uri)` từ `lib/helpers.js`; `legalChip(node, day)` từ `lib/lawStatus.js` (trả `{ label, tone, status }` hoặc null; xem tệp để biết tên trường tone).
- Produces:
  - `sourceCards(citations) -> Array<{ n: number, key: string, kind: 'article'|'service'|'area', label: string, href: string|null }>`: đánh số từ 1 theo thứ tự `citations`; `kind` theo `href` (`/id/law/` là article, `/id/service/` là service, còn lại area); `citations` không phải mảng thì `[]`.
  - `answerParts(text, count) -> Array<{ text: string } | { marker: number }>`: tách `[n]` với `1 ≤ n ≤ count` thành marker; mọi thứ khác giữ là chữ; các mảnh chữ liền nhau được gộp.
  - `quoteOf(text, max = 240) -> string|null`: bỏ khoảng trắng thừa; dài hơn `max` thì cắt ở khoảng trắng cuối cùng trước `max` và thêm `…`; rỗng hay không phải chuỗi thì null.
  - `articleCard(node, day) -> { quote: string|null, chip: object|null }`: `quote = quoteOf(node?.text)`, `chip = legalChip(node, day)`; `node` null thì `{ quote: null, chip: null }`.
  - `markedSentence(parts, n) -> number|null`: chỉ số của mảnh chữ đứng ngay trước marker `n` đầu tiên (câu được trích), để tô `--warning-50`.

- [ ] **Step 1: Viết test**

```js
test('sourceCards numbers citations in order and tells their kind', () => {
  const cards = sourceCards([
    { id: 'a', uri: 'http://x/id/law/nd-23-2015/dieu-5', label: 'Nghị định 23/2015, Điều 5' },
    { id: 's', uri: 'http://x/id/service/1.001193', label: 'Thủ tục Đăng ký khai sinh' },
    { id: 'w', uri: 'http://x/id/area/26734', label: 'Phường Bến Nghé' },
    { id: 'bad', uri: 'not a url', label: 'Hỏng' },
  ])
  assert.deepEqual(cards.map((c) => [c.n, c.kind, c.href]), [
    [1, 'article', '/id/law/nd-23-2015/dieu-5'], [2, 'service', '/id/service/1.001193'], [3, 'area', '/id/area/26734'], [4, 'area', null]])
  assert.deepEqual(sourceCards(undefined), [])
})

test('answerParts turns only markers that match a card into buttons', () => {
  assert.deepEqual(answerParts('Cần tờ khai [1]. Nộp ở phường [2][7] hoặc [0] [abc].', 2), [
    { text: 'Cần tờ khai ' }, { marker: 1 }, { text: '. Nộp ở phường ' }, { marker: 2 }, { text: '[7] hoặc [0] [abc].' }])
  assert.deepEqual(answerParts('Không có dấu.', 3), [{ text: 'Không có dấu.' }])
})

test('quoteOf cuts at a word before the limit', () => {
  assert.equal(quoteOf('một hai ba bốn', 9), 'một hai…')
  assert.equal(quoteOf('  ngắn\n gọn '), 'ngắn gọn')
  assert.equal(quoteOf(''), null)
  assert.equal(quoteOf(undefined), null)
})

test('articleCard of an unreadable article has no quote and no chip', () => {
  assert.deepEqual(articleCard(null, '2026-11-10'), { quote: null, chip: null })
})

test('markedSentence points at the text right before a marker', () => {
  assert.equal(markedSentence(answerParts('A [1]. B [2].', 2), 2), 2)
  assert.equal(markedSentence(answerParts('A.', 1), 1), null)
})
```

Thêm một test `articleCard` với node có `@type: 'Legislation'`, `text` dài 300 ký tự và `x:status` hợp lệ: `quote` kết thúc bằng `…`, `chip.label` là chữ của `legalChip` cho cùng node và ngày.

- [ ] **Step 2: Chạy, thấy đỏ**

Run: `cd app && node --test web/lib/citations.test.js`
Expected: FAIL, không tìm thấy module `./citations.js`.

- [ ] **Step 3: Viết `lib/citations.js` theo Interfaces**

- [ ] **Step 4: Chạy lại**

Run: `cd app && node --test web/lib/citations.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/web/lib/citations.js app/web/lib/citations.test.js
git commit -m "feat: number source cards and split answer markers for linked citations"
```

---

### Task 3: Hỏi đáp toàn cảnh (D29, D43, D44)

**Files:**
- Create: `app/web/components/ask/Answer.js`, `app/web/components/ask/SourceCards.js`
- Modify: `app/web/app/(main)/hoi-dap/page.js`, `app/web/components/Character.js` (chỉ class), `app/web/app/citizen.css`, `app/web/lib/styles.test.js` (thêm ba tệp vào `REDONE`)

**Interfaces:**
- Consumes: Task 2 (`sourceCards`, `answerParts`, `articleCard`, `markedSentence`); `withAsOf(path, day)` từ `lib/asOf.js`; `todayVN()`.
- Produces: `<Answer text cards lit onLight />` vẽ chữ với nút `.cite`; `<SourceCards cards day lit onLight />` vẽ lưới `.src-card`. `lit` là số thẻ đang sáng hoặc null, do câu trả lời giữ trong `useState`.

- [ ] **Step 1: Thêm ba tệp vào `REDONE`, chạy `node --test web/lib/styles.test.js`; Expected: FAIL, `hoi-dap/page.js` còn `hero`, `chat`, `bubble`, `tile`, `bento`, `primary`…**

- [ ] **Step 2: Viết `SourceCards`**

Mỗi thẻ là `<article className="src-card" id={`nguon-${answerId}-${n}`} tabIndex={-1}>`: số trong ô vuông mono, nhãn (liên kết tới `href` nếu có), chip loại cho service/area. Với `kind === 'article'`, đọc `fetch(withAsOf(href, day), { headers: { Accept: 'application/ld+json' }, signal })` một lần khi gắn; `day` là `r.asOf` hợp lệ, không thì `todayVN()`. Huỷ bằng `AbortController` khi gỡ. Đọc xong thì hiện `.badge` theo `articleCard(...).chip`, đoạn trích trong `<blockquote>` và liên kết "Xem toàn văn" tới `href`. Đang tải hay lỗi thì không chip, không đoạn trích. Thẻ vào lần lượt cách nhau 60ms (`animation-delay` theo `n`, chỉ khi không giảm chuyển động). Rê chuột hoặc focus thẻ gọi `onLight(n)`, rời gọi `onLight(null)`.

- [ ] **Step 3: Viết `Answer`**

Vẽ `answerParts(text, cards.length)`: chữ là `<span>`, mảnh ở `markedSentence(parts, lit)` có class `is-marked`; marker là `<button type="button" className="cite" aria-describedby={id thẻ}>` với số, rê hoặc focus gọi `onLight(n)`, bấm thì focus thẻ. Khi `lit === n` nút và thẻ có `data-lit`.

- [ ] **Step 4: Làm lại `hoi-dap/page.js` theo mẫu Conversation**

- Bố cục `.conv`: từ 1024px lưới hai cột (hội thoại, cột nhân vật 3D dính bên phải); dưới đó nhân vật là dải phía trên ô hỏi.
- Khi chưa có tin nhắn (D44): tiêu đề "Hỏi về thủ tục", câu dẫn hiện có ("Hỏi bằng lời của bạn…"), "Chào {firstName}, hôm nay cần giúp gì?" không nghiêng, rồi 4 câu hỏi mẫu là nút `btn` có icon: hai câu `EXAMPLES` hiện có, thêm "Chứng thực bản sao giấy tờ cần mang gì?" và "Phường Phú Cường cũ giờ thuộc phường nào?". Xoá `EXAMPLE_TILES`, `SHORTCUTS` và phần "Lối tắt".
- Câu người dân: bong bóng `.msg-me` căn phải. Câu trả lời: `.card` `.msg-bot` chứa `<Answer>`, ghi chú ngày khác (giữ nguyên), `<SourceCards>` thay cho hàng chip `Căn cứ`, nút "Tạo hồ sơ" là `btn btn-primary`. Chọn phường hay quận dùng `btn`.
- Ô hỏi `.ask-dock` ghim dưới khung (`position: sticky; bottom`), nằm trên thanh hỗ trợ; khung 1px `--border-strong`, `--radius-sm`; nút "Gửi" là `btn btn-primary`.
- `role="log"`, `aria-live`, `aria-label` và mọi hành vi (đọc to, micro, `?hoi=`, chọn phường) giữ nguyên.
- Đổi class cũ trong `Character.js` sang tên mới, không đổi logic.

- [ ] **Step 5: CSS trong `citizen.css`**: `.conv`, `.msg-me`, `.msg-bot`, `.ask-dock`, `.ask-examples`, `.cite` (mono, cao 20px, `--radius-sm`, viền 1px `--border-strong`; `[data-lit]` nền `--ink-900` chữ `--card`), `.src-grid` (`auto-fill, minmax(240px, 1fr)`), `.src-card` (`[data-lit]` viền `--ink-900`, `--shadow-2`), `.is-marked` (nền `--warning-50`), chuyển màu trong `--base`.

- [ ] **Step 6: Kiểm**

Run: `cd app && npm test 2>&1 | tail -5 && npm run lint && npm run build`
Expected: test xanh trừ 7 lỗi macOS đã biết, lint sạch, build xong. Rồi `docker cp app/web/out/. $(docker compose ps -q app):/app/web/out/` và mở `/hoi-dap` bằng Playwright ở 1440px và 390px. Không có LLM thì giả `/api/ask` (hoặc tuyến hỏi thật đang dùng) bằng `page.route` trả câu có `[1]`, `[2]`, `[9]` và ba căn cứ (điều luật, thủ tục, phường): rê `[1]` sáng thẻ 1 và tô câu; Tab tới `[2]`, Enter, focus ở thẻ 2; `[9]` là chữ; thẻ điều luật có chip và đoạn trích; không cuộn ngang ở 390px.

- [ ] **Step 7: Commit**

```bash
git add app/web/components/ask "app/web/app/(main)/hoi-dap/page.js" app/web/components/Character.js app/web/app/citizen.css app/web/lib/styles.test.js
git commit -m "feat: full-view Q&A with numbered source cards linked to answer markers"
```

---

### Task 4: Trang Thủ tục (D45)

**Files:**
- Modify: `app/web/lib/serviceRow.js`, `app/web/lib/serviceRow.test.js` (tạo nếu chưa có)
- Modify: `app/web/app/(main)/thu-tuc/page.js`, `app/web/app/citizen.css`, `app/web/lib/styles.test.js` (thêm `thu-tuc/page.js` vào `REDONE`)

**Interfaces:**
- Consumes: `fee(s)`, `days(iso)` sẵn có; `JURISDICTION_TEXT` trong `lib/helpers.js` (export nó ra).
- Produces: `serviceChips(s) -> string[]`: `[fee(s)]`, thêm `Giải quyết trong N ngày` khi `days(...)` có số, thêm câu nơi nộp khi `jurisdiction` có trong `JURISDICTION_TEXT`.

- [ ] **Step 1: Viết test**

```js
test('serviceChips lists fee, processing time and place when known', () => {
  assert.deepEqual(serviceChips({ price: 0, processingTime: 'P3D', jurisdiction: 'noi-cu-tru' }),
    ['Miễn phí', 'Giải quyết trong 3 ngày', 'Nộp ở phường, xã nơi cư trú'])
  assert.deepEqual(serviceChips({ price: null, processingTime: 'PT8H', jurisdiction: 'khac' }), ['Chưa rõ lệ phí'])
})
```

- [ ] **Step 2: Chạy `cd app && node --test web/lib/serviceRow.test.js`; Expected: FAIL, `serviceChips` không phải hàm**

- [ ] **Step 3: Viết `serviceChips`; export `JURISDICTION_TEXT`**

- [ ] **Step 4: Chạy lại; Expected: PASS**

- [ ] **Step 5: Làm lại trang**

- Đầu trang: tiêu đề "Thủ tục", câu dẫn hiện có cho người chưa đăng nhập.
- Hộp khách `.guest-card` (`.card`) trên lưới, nội dung và nút giữ nguyên, nút chính `btn btn-primary`, "Đăng nhập" là `btn btn-ghost`.
- Lưới `.proc-grid`: 2 cột từ 1024px, 1 cột dưới. Thẻ `.card .proc-card`: mã `.mono`, tên `h3`, `ul.badges` các `.badge data-tone="neutral"` từ `serviceChips`, `<details>` "Giấy tờ cần có (N)" với `<ul>` tên giấy tờ (bắt buộc ghi "bắt buộc") chỉ khi N > 0, rồi hàng nút như hiện nay.
- Form nộp (`selected`) là `.card .proc-form`; lớp `.field`, `.grid`, `.actions` cũ đổi sang tên mới (`.form-grid`, `.form-field`, `.form-actions`), `Fields.js` chỉ đổi class nếu nó nằm trong vùng này (thêm vào `REDONE` nếu đổi).
- Bỏ `data-domain`.

- [ ] **Step 6: Kiểm**: `npm test`, `npm run lint`, build, mở `/thu-tuc` đăng xuất và khách ở 1440px và 390px; `<details>` mở bằng bàn phím; không cuộn ngang.

- [ ] **Step 7: Commit**

```bash
git add app/web/lib/serviceRow.js app/web/lib/serviceRow.test.js app/web/lib/helpers.js "app/web/app/(main)/thu-tuc/page.js" app/web/app/citizen.css app/web/lib/styles.test.js
git commit -m "feat: show procedures as cards with fee, time and place chips"
```

---

### Task 5: Hồ sơ của tôi (D46)

**Files:**
- Create: `app/web/lib/caseRow.js`, `app/web/lib/caseRow.test.js`, `app/web/components/ProgressRing.js`
- Modify: `app/web/app/(main)/ho-so/page.js`, `app/web/components/StepPath.js`, `app/web/components/Documents.js` (chỉ class), `app/web/app/citizen.css`, `app/web/lib/styles.test.js` (thêm bốn tệp vào `REDONE`)

**Interfaces:**
- Consumes: `STATUS_LABEL`, `orderRequests` từ `lib/mineSteps.js`.
- Produces:
  - `caseRow(r) -> { steps: { done: number, total: number }|null, status: { label, tone }, deadline: { label, tone }|null, waiting: boolean }`
  - `status.tone`: `dang-xu-ly` info, `can-bo-sung` warn, `da-duyet` ok, `tu-choi` bad, khác neutral với nhãn là mã thô.
  - `deadline`: chỉ khi `r.progress?.clock`; `qua-han` → `{ label: 'Quá hạn', tone: 'bad' }`, `sap-het` → `{ 'Sắp hết hạn', 'warn' }`, `ok` → `{ 'Trong hạn', 'ok' }`.
  - `steps`: `done` là số bước `state === 'done'`, `total` là số bước; null khi không có `progress.steps`.
  - `waiting`: `r.status === 'can-bo-sung'`.
  - `<ProgressRing done total />`: SVG 44px, vòng `--ink-200`, cung `--success-600`, chữ "x/y" ở giữa, `role="img"` và `aria-label="Đã xong x trên y bước"`; cung lấp một lần trong 600ms `--ease`, đứng yên dưới giảm chuyển động.

- [ ] **Step 1: Viết test**

```js
test('caseRow reads steps, status and the deadline chip', () => {
  const r = { status: 'can-bo-sung', progress: { steps: [{ state: 'done' }, { state: 'now' }, { state: 'todo' }], clock: { state: 'sap-het' } } }
  assert.deepEqual(caseRow(r), { steps: { done: 1, total: 3 }, status: { label: 'Cần bổ sung', tone: 'warn' }, deadline: { label: 'Sắp hết hạn', tone: 'warn' }, waiting: true })
})
test('a case with no progress or a closed clock has no ring and no deadline chip', () => {
  assert.deepEqual(caseRow({ status: 'da-duyet', progress: null }), { steps: null, status: { label: 'Đã duyệt', tone: 'ok' }, deadline: null, waiting: false })
  assert.equal(caseRow({ status: 'tu-choi', progress: { steps: [{ state: 'stop' }], clock: null } }).deadline, null)
})
test('an unknown status keeps its raw code in a neutral chip', () => {
  assert.deepEqual(caseRow({ status: 'la' }).status, { label: 'la', tone: 'neutral' })
})
```

- [ ] **Step 2: Chạy `cd app && node --test web/lib/caseRow.test.js`; Expected: FAIL, không tìm thấy module**

- [ ] **Step 3: Viết `caseRow` và `ProgressRing`**

- [ ] **Step 4: Chạy lại; Expected: PASS**

- [ ] **Step 5: Làm lại trang**

- Danh sách theo `orderRequests(requests)`. Mỗi hồ sơ là `.card-soft .case-item`, thêm `data-waiting` khi `waiting` (viền 2px `--warning-600`).
- Bố cục: vòng tiến độ bên trái (khi có `steps`); giữa là `.mono` "Nộp ngày … · <phường>", tên `h3`, ý kiến cán bộ (`.officer-note`, tone cảnh báo khi từ chối); phải là `ul.badges` gồm chip "Dữ liệu thử" (neutral) cho khách, chip trạng thái, chip hạn.
- "Xem tiến độ" là `btn btn-ghost` với `aria-expanded`, `aria-controls` như cũ. "Bổ sung hồ sơ" là `btn btn-primary`.
- Form bổ sung và câu chưa đăng nhập, trống, đang tải, lỗi dùng class mới.
- `StepPath.js` và `Documents.js` chỉ đổi class sang tên mới (`.path`, `.path-item`…, `.paper-card`…), không đổi nội dung; `lib/stepPath.js` giữ nguyên.

- [ ] **Step 6: Kiểm**: `npm test`, lint, build; mở `/ho-so` với tài khoản khách (đăng nhập khách ở `/thu-tuc`, nộp một hồ sơ) ở 1440px và 390px; giả `/api/requests` bằng `page.route` có một hồ sơ `can-bo-sung` và một `da-duyet` không `progress`: hồ sơ cần bổ sung đứng đầu, có viền; hồ sơ kia không có vòng.

- [ ] **Step 7: Commit**

```bash
git add app/web/lib/caseRow.js app/web/lib/caseRow.test.js app/web/components/ProgressRing.js "app/web/app/(main)/ho-so/page.js" app/web/components/StepPath.js app/web/components/Documents.js app/web/app/citizen.css app/web/lib/styles.test.js
git commit -m "feat: list my cases with a progress ring, status and deadline chips"
```

---

### Task 6: Thanh hỗ trợ trên Radix Dialog (D48)

**Files:**
- Modify: `app/web/components/SupportBar.js`, `app/web/components/shell/icons.js` (thêm `Phone`), `app/web/app/citizen.css`, `app/web/app/shell.css` (chỉ chỗ đặt `.support-bar`, vẫn trong `SHELL_OVERRIDES`), `app/web/lib/styles.test.js` (thêm `SupportBar.js` vào `REDONE`)

**Interfaces:**
- Consumes: `lib/support.js` giữ nguyên (`SUPPORT_STEPS`, `supportBody`, mã theo dõi).
- Produces: không có gì mới cho task khác.

- [ ] **Step 1: Thêm `SupportBar.js` vào `REDONE`; chạy styles test; Expected: FAIL (`secondary`, `support-dialog`, `support-steps`, `field`, `actions`, `note`…)**

Ghi chú: `.support-bar` là shell override hợp lệ (đã có trong `SHELL_OVERRIDES`) nhưng vẫn là class `legacy.css`; đổi phần tử ngoài sang `.help-bar` và để `shell.css` đặt `.help-bar`, rồi bỏ `.support-bar` khỏi `SHELL_OVERRIDES` (để `KEPT` không còn cho phép nó). Làm tương tự với `.support-spacer` → `.help-spacer`.

- [ ] **Step 2: Đổi sang Radix Dialog** theo mẫu `components/shell/MobileSheet.js`: `Dialog.Root open/onOpenChange`, `Dialog.Trigger asChild` là nút `btn` có icon `Phone` và nhãn như hiện nay; `Dialog.Overlay` (`--ink-900` 40%), `Dialog.Content` canh giữa, `--radius-hero`, `--shadow-2`, vào bằng `reveal`; `Dialog.Title` "Gọi cán bộ hỗ trợ" (hiện), `Dialog.Description` là câu "Cán bộ sẽ xem đoạn trò chuyện gần đây của bạn."; mọi trạng thái (form, đang gửi, tiến độ, xong) và ba bước giữ nguyên chữ. Bước đã tới: icon check, `--success-700` trên `--success-50`; bước hiện tại: vòng; còn lại `--ink-600`. Mã theo dõi `.mono`. Đóng trả focus về nút (Radix lo).

- [ ] **Step 3: CSS**: `.help-bar` (cố định đáy, `--card`, viền trên 1px `--border`, padding 12px 16px; nút 44px), `.help-dialog`, `.help-steps`; ở `.elderly` nút rộng hết, cao 56px, viền 2px `--ink-900`.

- [ ] **Step 4: Chạy styles test; Expected: PASS**

- [ ] **Step 5: Kiểm**: build, mở `/hoi-dap` ở 1440px và 390px: Tab tới nút, Enter mở, focus trong hộp thoại, Tab không thoát ra, Esc đóng và focus về nút; thanh nằm trên thanh dưới ở 390px; nội dung trang không bị che.

- [ ] **Step 6: Commit**

```bash
git add app/web/components/SupportBar.js app/web/components/shell/icons.js app/web/app/citizen.css app/web/app/shell.css app/web/lib/styles.test.js
git commit -m "feat: open the support request in a Radix dialog"
```

---

### Task 7: Chế độ người cao tuổi (D47)

**Files:**
- Modify: `app/web/components/elderly/{AskFlow,FilingFlow,MineFlow,Step,FieldStep,Listen}.js` (chỉ class và icon), `app/web/components/Shell.js` (ba nút lớn: đổi `.big-nav` cũ sang `.elder-nav`; `.elderly` và `.elderly-switch` vẫn là shell override), `app/web/components/ReadAloud.js`, `app/web/components/MicButton.js` (chỉ class), `app/web/app/citizen.css`, `app/web/lib/styles.test.js` (thêm các tệp trên vào `REDONE`)

**Interfaces:**
- Consumes: Task 5 (`caseRow`, `.badge`) cho thẻ hồ sơ ở `MineFlow`; Task 3 (`SourceCards`) cho căn cứ của câu trả lời ở `AskFlow` nếu `AskFlow` đang vẽ chip căn cứ.
- Produces: không có gì mới.

- [ ] **Step 1: Thêm các tệp vào `REDONE`; chạy styles test; Expected: FAIL, liệt kê class cũ (`step`, `step-actions`, `step-choices`, `stamp`, `chip`, `primary`, `secondary`…)**

- [ ] **Step 2: Đổi class sang tên mới** (`.eld-step`, `.eld-title`, `.eld-actions`, `.eld-choices`, `.eld-mic`, `.eld-case`…), nút sang `btn`/`btn btn-primary`, ký tự ✓ ● ○ ✕ dùng làm icon sang icon Phosphor có `aria-hidden` cạnh chữ. Không đổi bước, thứ tự, chữ hay logic.

- [ ] **Step 3: CSS theo DESIGN.md Older-user mode** (mọi luật dưới `.elderly`): chữ thân 20px; tiêu đề bước 30px weight 700; nút 56px, cách nhau 16px; hàng nút "Quay lại" (`btn`) trái, hành động tiến (`btn btn-primary`) phải; "Bước x trên y"; micro tròn 96px ở giữa, ô gõ nhỏ hơn bên dưới; thẻ hồ sơ `.card-soft` với chip trạng thái, hồ sơ chờ người dân có viền 2px `--warning-600` và đứng đầu; ba nút lớn của `Shell` cao 56px, rộng đều; đổi bước mờ dần 120ms, tắt khi giảm chuyển động; không cuộn ngang ở 390px, tên phường dài xuống dòng.

- [ ] **Step 4: Chạy styles test; Expected: PASS**

- [ ] **Step 5: Kiểm**: build; mở `/hoi-dap?cao-tuoi=1` ở 390px và 1440px; đi hết luồng hỏi (giả câu trả lời bằng `page.route`), luồng nộp hồ sơ khách ở `/thu-tuc`, và `/ho-so`; mọi nút đo ≥ 56px (`getBoundingClientRect`); "Về giao diện thường" trả lại giao diện thường.

- [ ] **Step 6: Commit**

```bash
git add app/web/components/elderly app/web/components/Shell.js app/web/components/ReadAloud.js app/web/components/MicButton.js app/web/app/citizen.css app/web/lib/styles.test.js
git commit -m "feat: redraw the older-user mode on the new tokens"
```

---

### Task 8: Rà toàn bộ, tài liệu và ảnh chụp (D49)

**Files:**
- Modify: `CHANGELOG.md` (`[Unreleased]`, mục Changed: ba trang người dân, thẻ nguồn, chế độ người cao tuổi, hộp thoại hỗ trợ), `docs/demo/kich-ban.md` nếu câu nào tả giao diện cũ của ba trang

- [ ] **Step 1: Chạy toàn bộ**

Run: `cd app && npm test > /tmp/t.txt 2>&1; tail -8 /tmp/t.txt; npm run lint; cd .. && uvx --with charset-normalizer reuse lint | tail -3`
Expected: chỉ 7 lỗi macOS đã biết (publish/PDF, font Noto); lint sạch; `reuse` chỉ báo các tệp docs đã biết.

- [ ] **Step 2: Rà DESIGN.md mục 13** cho ba trang (tương phản, focus thấy rõ, bàn phím, 390px, giảm chuyển động, một nút đỏ mỗi vùng, không emoji, không gạch dài) và chạy `./scripts/smoke.sh`, `./scripts/e2e.sh` (ghi lại lỗi Keycloak mật khẩu cán bộ đã biết nếu còn).

- [ ] **Step 3: Chụp ảnh** bằng Playwright `/hoi-dap` (trống và có câu trả lời giả), `/thu-tuc`, `/ho-so`, hộp thoại hỗ trợ, và `/hoi-dap?cao-tuoi=1` ở 1440px và 390px; gửi người dùng xem trước khi mở PR; sửa trong cùng nhánh những gì người dùng không ưng.

- [ ] **Step 4: Commit tài liệu**

```bash
git add CHANGELOG.md docs/demo/kich-ban.md
git commit -m "docs: note the redrawn citizen pages"
```
