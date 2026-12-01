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
# V6 Bản đồ căn cứ: kế hoạch thực hiện

**Goal:** Kho tri thức mở ra là bản đồ bốn cột theo ngày xem; kéo qua ngày luật đổi thấy mục cần rà, điều mới tương ứng và nút soạn bản cập nhật. Kèm chuyển động bìa khi trình.

**Architecture:** `basisGraph.js` là hàm thuần dựng dữ liệu theo ngày; một route đọc. Web có bố cục thuần riêng (`basisMap.js`), dùng chung `graphLines.js` tách từ `graphLayout.js`. Bảng cũ thành «Danh sách».

**Tech Stack:** Node 22 ESM, Fastify, PostgREST (`gw`), Next.js 16, React 19, SVG, `node:test`, Playwright.

**Spec:** [2026-11-30-v6-ban-do-can-cu-design.md](2026-11-30-v6-ban-do-can-cu-design.md).

**Nhánh:** `feat/v6-ban-do-can-cu` từ `main` đã có Đường căn cứ. Không phụ thuộc code của đợt đó, nên làm song song được nếu không ai khác sửa `DESIGN.md`.

## Global Constraints

- Không thêm thư viện, không thêm lời gọi mô hình sinh chữ, không đổi Flowable. Không migration.
- Tệp mới có header Apache-2.0 đủ của `CLAUDE.md` mục 2, kể cả dòng đóng; không chú thích mô tả tệp ngay sau header; không chuỗi thẻ SPDX ngoài header; không thẻ `ponytail:`.
- Commit `<type>: <mô tả tiếng Anh>`, tác giả `ttadev24` hoặc `toilact`, không `Co-authored-by`, không dấu vết công cụ AI. Stage từng đường dẫn; không stage `presentation/`, `tien-kiem*`, `app/web/AGENTS.md`.
- `web/` và `server/` không import nhau. Logic thuần của web ở `app/web/lib/`, có test cạnh tệp.
- Sửa `DESIGN.md` trước code. Icon chỉ `@phosphor-icons/react`; màu, bo, bóng từ token; chuyển động chỉ `transform`, `opacity`, `clip-path`, tắt dưới `prefers-reduced-motion: reduce`. Nút 44px, 64px ở Chữ lớn. Mọi việc làm được bằng bàn phím.
- Mỗi commit tự xanh: `cd app && npm test && npm run lint`. Trước PR thêm `npm run build`, `docker run --rm -v "$PWD":/data fsfe/reuse:5 lint`, `./scripts/smoke.sh`, `./scripts/e2e.sh` và spec Playwright nêu ở task cuối. `CHANGELOG.md` `[Unreleased]` viết ở task cuối.
- Ngày xem chỉ để xem: soạn, trình, duyệt, hạn theo ngày thật. Cờ của bảng, Điều hành và thẻ thống kê giữ nghĩa cũ.
- Ngày cuối luật còn hiệu lực là chính `effective_to`. Ngưỡng `120` ngày. Chiều cao nút `64`, `80`, `96` px cho 1, 2–4, từ 5 mục. Trên `60` mục thì gấp theo thủ tục. Dưới `900` px mặc định «Danh sách». Chờ `300` ms sau khi kéo. Bìa bay `400` ms.
- Điều mới chỉ lấy từ bảng đối chiếu; không có thì «Chưa có đối chiếu».
- Chữ nguyên văn: «Bản đồ», «Danh sách», «Cần rà lại», «Còn N ngày», «Nay là», «Chưa có đối chiếu», «Cần xác minh», «Về hôm nay», «Tới 01/03/2027», «Soạn bản cập nhật», «Điều đối chiếu», «Thêm vào căn cứ», «Chưa trình được trước <ngày>», «Đang xem như ngày …, việc soạn vẫn theo hôm nay».

## Review Focus

- Kéo nhanh qua nhiều ngày: câu trả lời cũ về muộn không đè hình của ngày mới (Task 4).
- Mục KT trích điều không có trong kho hoặc không trích điều nào: mục vẫn có trên bản đồ (Task 1).
- Nút đang mở bị gấp vào nhóm khi đổi bộ lọc: tiêu điểm về nút nhóm (Task 4).
- Một Điều cũ ứng với nhiều dòng đối chiếu khác `change`: hiện đủ các điều đích, không lấy dòng đầu (Task 1).
- Bấm «Soạn bản cập nhật» hai lần cho một mục: hôm nay `reviseItem` tạo hai bản nháp; phải mở lại bản đang có (Task 5).

---

### Task 1: Dữ liệu bản đồ theo ngày

**Files:** Create `app/server/basisGraph.js`, `basisGraph.test.js`. Modify `app/server/routes/knowledge.js`, `routes/staffKnowledge.test.js` (tạo nếu chưa có test route này).

**Interfaces (Produces):**
- `stateOn({ from, to }, day, horizon = 120) -> 'chua-hieu-luc' | 'het-hieu-luc' | 'sap-het' | 'dang-dung'`, xét theo đúng thứ tự: `to < day` → het-hieu-luc; `from > day` → chua-hieu-luc; `to <= day + horizon` → sap-het.
- `basisGraph({ items, laws, services, crosswalk, asOf, today }) -> { asOf, today, services, items, articles, links, crosswalk, crosswalkFailed, counts: { review, soon } }` theo kiểu ở spec mục 5. Thứ tự mảng: theo mã.
- Trạng thái mục: `da-thay` nếu `replaced_by`, không thì xấu nhất theo `het-hieu-luc > chua-hieu-luc > sap-het > dang-dung`. `until` là `effective_to` sớm nhất. Mục không có điều nào: `dang-dung`.
- `crosswalk`: một phần tử mỗi Điều cũ, `{ from, to: [articleId…], changes: [string…], confidence }`; nhiều dòng thì hợp `to`, `confidence` lấy mức thấp nhất (`can-xac-minh < trung-binh < cao`). Điều đích được thêm vào `articles` với `uses: 0`.
- `GET /api/knowledge/graph?asOf=` (`staffAny`, `parseAsOf(req.query.asOf, now())`, `Cache-Control: no-store`). `readCrosswalk()` nhớ như `routes/dashboard.js:66`; ném lỗi thì ghi log, `crosswalkFailed: true`.

- [ ] **Step 1: Test thất bại.**

```js
const law = { from: '2016-01-01', to: '2027-02-28' }
test('the last day of a law is still in force and the next day is not', () => {
  assert.equal(stateOn(law, '2026-10-01'), 'dang-dung')
  assert.equal(stateOn(law, '2027-02-28'), 'sap-het')
  assert.equal(stateOn(law, '2027-03-01'), 'het-hieu-luc')
})
```
  Thêm: `an entry takes the worst state of what it cites`; `an entry citing an unknown article stays on the map`; `an entry that cites no article is in use`; `a replaced entry points at the one that replaced it`; `an article is joined to every article it became`; `a dropped article has no target`; `an article outside the table has no crosswalk line`; `before the change there is no crosswalk`; `a broken table leaves the map without it`; route: `a malformed day is 400`, `a citizen is refused`, `GET /api/knowledge/KT-0001 still reads one entry`.
- [ ] **Step 2:** `node --test server/basisGraph.test.js server/routes/staffKnowledge.test.js` → FAIL.
- [ ] **Step 3:** Viết. **Step 4:** PASS. Commit `feat: serve the knowledge entries and their laws as a graph on a day`.

### Task 2: `DESIGN.md` và đường nét dùng chung

**Files:** Modify `DESIGN.md` (Basis map: trạng thái, thanh kéo ngày, cột «Nay là»; bảng Motion: Fold and tray), `app/web/lib/graphLayout.js`. Create `app/web/lib/graphLines.js`.

**Interfaces (Produces):** `curve(x1, y1, x2, y2)` và `related(links, key)` ở `graphLines.js`; `graphLayout.js` re-export `related`.

- [ ] **Step 1:** Chạy `node --test web/lib/graphLayout.test.js` → PASS, ghi số test.
- [ ] **Step 2:** Tách; **không sửa** `graphLayout.test.js`.
- [ ] **Step 3:** Chạy lại → cùng số test PASS. Commit `refactor: share the lines of the graph` và `docs: describe the basis map`.

### Task 3: Bố cục thuần

**Files:** Create `app/web/lib/basisMap.js`, `basisMap.test.js`.

**Interfaces (Produces):**
- `basisMap(graph, { open = new Set(), large = false }) -> { width, height, heads, nodes, links, edges, nowIs }`; nút `{ key, kind: 'service'|'group'|'item'|'article'|'next', x, y, w, h, title, note, state, aria, uses }`. Khoá: `s:<mã>`, `k:<KT>`, `a:<điều>`, `n:<điều>`.
- Toạ độ của `service`, `item`, `article` **không phụ thuộc** `state`, `asOf`, `crosswalk`; cột `next` nằm ngoài cùng bên phải. Khi trên 60 mục, nhóm có mục `het-hieu-luc` hôm nay mở sẵn (lấy từ `graph.today`, không phải ngày xem, để không nhảy khi kéo).
- `nextKey(map, key, arrow) -> key`: ↑↓ trong cột, ←→ theo liên kết gần nhất theo `y`; hết đường thì giữ nguyên.
- `monthStops(today, until = '2027-12-31') -> day[]` ngày 1 mỗi tháng, phần tử đầu là `today`.

- [ ] **Step 1: Test thất bại:** `two days give the same places` (so toạ độ từng khoá, hai `graph` khác ngày); `an article five entries rest on is taller than one` (96 so với 64); `sixty-one entries fold by procedure and sixty do not`; `arrows walk columns and links and stop at the edge`; `every node is named in full` (`aria` có mã, tiêu đề, trạng thái bằng chữ); `an empty graph has no nodes`.
- [ ] **Step 2:** FAIL. **Step 3:** Viết. **Step 4:** PASS. Commit `feat: place the nodes of the basis map`.

### Task 4: Màn bản đồ

**Files:** Create `app/web/app/(so)/so/tri-thuc/BasisMap.js`, `DayScrubber.js`, `app/web/app/screens/tri-thuc.css` (import ở `app/web/app/(so)/layout.js`). Modify `Knowledge.js`, `e2e/so-tri-thuc.spec.mjs`.

**Interfaces:**
- `BasisMap({ graph, selected, onSelect, day })`, `DayScrubber({ day, today, stops, changes, onDay })`. `onDay` gọi `chooseDay`; ngày đọc bằng `useViewDay`.
- `Knowledge`: công tắc «Bản đồ» / «Danh sách» (`so-view`), nhớ ở `localStorage['vnegov.knowledgeView']`; chưa lưu thì dưới 900 px là «Danh sách». Có `?status=` thì mở «Danh sách».
- Mỗi lượt đọc có `AbortController` riêng; chỉ nhận lượt mới nhất. Trong lúc chờ giữ hình cũ với `aria-busy`.
- Chi tiết dùng lại `Detail` hiện có.

- [ ] **Step 1: e2e thất bại:** `moving past 01/03/2027 marks the entries to review and shows what the article became`; `an article outside the table says "Chưa có đối chiếu"`; `a slow answer of an old day never replaces the new one` (`page.route` trì hoãn); `the scrubber and "Xem như ngày" agree`; `the map is walked with arrows, Enter and Escape`; `a folded node gives its focus to the group`; `a narrow window opens the list`; `the dashboard link still opens the flagged list`.
- [ ] **Step 2:** FAIL. **Step 3:** Viết. **Step 4:** PASS; ảnh 1440 và 900 px, hôm nay và 01/03/2027. Commit `feat: show the knowledge store as a basis map on a day`.

### Task 5: Soạn bản cập nhật có điều đối chiếu

**Files:** Modify `Knowledge.js` (`Detail`), `Revision.js`, `app/(so)/so/tri-thuc/page.js`, `e2e/so-tri-thuc.spec.mjs`, `app/server/drafts.js` (`reviseItem`), `app/server/drafts.test.js`.

**Interfaces:** `/so/tri-thuc?soan=<id>&dieu=<điều,điều>`; mỗi phần khớp `/^[a-z0-9-]{1,80}\/dieu-\d{1,4}$/`, tối đa 10, sai thì bỏ. `Revision({ id, articles = [] })` hiện «Điều đối chiếu»; «Thêm vào căn cứ» thêm `{ id: 'article:<điều>', uri: '', label }` vào `draft.citations` nếu chưa có, `dirty = true`. Điều `chua-hieu-luc` ghi «Chưa trình được trước <ngày>».

`reviseItem`: đã có bản `tri-thuc` của cùng mục ở `nhap`, `tra-ve` hay `cho-duyet` thì trả bản đó khi người soạn là chính mình, và 409 «Mục này đang có bản cập nhật của người khác» khi là người khác.

- [ ] **Step 1:** Test máy chủ `revising an entry twice opens the same draft` và `an entry another officer is revising is refused`. Thêm test xác nhận giả định của spec: `a revision citing a law not yet in force can be saved and not submitted`. Đỏ ở phần lưu thì dừng và hỏi chủ dự án, không nới phép kiểm.
- [ ] **Step 2: e2e thất bại:** `the mapped article is offered and never added by itself`; `a forged "dieu" is ignored`; `a second press opens the same draft`; `the leader has no "Soạn bản cập nhật"`.
- [ ] **Step 3:** Viết. **Step 4:** PASS. Commit `feat: offer the article a law became when an entry is revised`.

### Task 6: Bìa gập vào khay

**Files:** Create `app/web/lib/foldTray.js`, `foldTray.test.js`. Modify `app/(so)/thiet-ke/page.js` (`submitNow`), `desk/Cover.js`, `app/web/app/screens/xuong.css`, `e2e/xuong.spec.mjs`.

**Interfaces:** `trayMove(from, to) -> { x, y, scale } | null` từ hai khung `{ left, top, width, height }`; `null` khi không có `to` hoặc `to` ngoài cửa sổ. Đích: `a[href="/so/duyet"]` nếu đang thấy, không thì `#xs-back`. Chạy bằng Web Animations trên **bản sao** `aria-hidden` của đầu bìa, gỡ khi xong hoặc khi rời trang, nên trang thật không chờ.

- [ ] **Step 1: Test thất bại:** `a tray out of the window gives no move`; `the move lands the centre of the cover on the tray`. e2e: `a refused submit moves nothing` (422 → không có `.cover-fly`); `an accepted submit locks the cover and focuses the notice`; `with reduced motion the notice is there at once`.
- [ ] **Step 2:** FAIL. **Step 3:** Viết; gọi sau `await api(…/submit)`, trước `refreshRows`. **Step 4:** PASS. Commit `feat: fold the cover into the tray when a bundle is submitted`.

### Task 7: Tài liệu, kiểm đầu cuối, PR

- [ ] `CHANGELOG.md`, README, `docs/architecture.md` (route), `docs/guides/chuyen-vien-so.md`, `docs/guides/lanh-dao-so.md`.
- [ ] Bộ kiểm đầy đủ; Playwright `so-tri-thuc`, `dieu-hanh`, `xuong`, `pages`. Rà cả nhánh theo Review Focus, PR.

## Quyết định của người lập plan

- Đích bay: thanh bên của **chuyên viên không có mục «Chờ duyệt»** (`nav.js` chỉ cho Lãnh đạo), nên đích dự phòng là «Quay lại danh sách» thay vì mờ tại chỗ như spec. Không thấy cả hai mới mờ tại chỗ.
- `crosswalk` gộp theo Điều cũ và có `changes` là mảng, vì một Điều có nhiều dòng trong bảng.
- Nhóm mở sẵn theo ngày thật để đổi ngày không làm nút đổi chỗ.
