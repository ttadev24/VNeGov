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

# Sa bàn đỏ son Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Ghi chú 2026-11-12:** sau khi chạy thật, sa bàn (Task 1–2: `sabanLayout`, `sabanScene.js`, three.js, rồi một bản đồ 2D trên canvas) đã bị bỏ khỏi trang `/`. Quyết định hiện hành nằm ở S6 của tài liệu thiết kế; các bước về sa bàn dưới đây chỉ còn là lịch sử.

**Goal:** Trang `/` có sa bàn 3D và ba cửa theo vai, khung chung có dải đầu trang và thanh đầu trang ngang, đúng mockup `docs/design/mockup/sa-ban-do-son.html`.

**Architecture:**
- Phần tính toán thuần (toạ độ, thời điểm, câu chữ) nằm ở `lib/saban.js` và `lib/portal.js`, có unit test.
- Cảnh three.js nằm ở `lib/sabanScene.js`. Component `SaBan` tải cảnh bằng `import()` động như `Character.js`/`characterScene.js`, và rơi về bản đồ chấm SVG khi không có WebGL.
- Shell giữ logic phiên, chỉ đổi phần vẽ.

**Tech Stack:** Next.js 16 (static export), React 19, three 0.187.0, radix-ui 1.8.1, @phosphor-icons/react, CSS `@layer`, `node:test`.

**Spec:** `docs/design/2026-11-12-sa-ban-do-son-design.md`, được hiểu cùng M11 `docs/design/2026-11-10-giao-dien-moi-design.md`.

## Global Constraints

- Mỗi tệp mới mở đầu bằng header Apache-2.0 đầy đủ của CLAUDE.md §2.
- Không thêm hay nâng phụ thuộc.
- `portal.css` và `components.css` không chứa mã màu, `border-radius` hay `box-shadow` bằng số; chỉ dùng `var(--…)` (`lib/styles.test.js`).
- Lớp CSS mới không trùng bất kỳ lớp nào trong `legacy.css`; dùng tiền tố `portal-`, `saban-`, `door-`, `head-`.
- Chỉ dùng Be Vietnam Pro 400, 500, 600, 700 (trong `layout.js`). Không dùng 800.
- Không hiện con số hay trạng thái mà máy chủ không trả về. Không có câu "đã cài"; dùng "cài được".
- `web/` không import `server/` (`npm run lint`).
- Câu chữ tiếng Việt viết hoa đầu câu, không thêm "→" sau chữ trên nút.

## Review Focus

1. **Instance ít xã, phường hoặc thiếu toạ độ** (`/public/areas` trả `[]`, hoặc có `lat: null`): không lỗi, sa bàn ghi "Chưa đọc được danh sách phường." Test ở Task 1.
2. **`/public/areas` lỗi** (giá trị `null`): dòng giữa tiêu đề là "Mọi xã, phường", bộ đếm ẩn. Test ở Task 1 (`heroWardLine`).
3. **Ngày đang xem chưa có gói hiệu lực:** khối trắng, không có con dấu, có câu S7. Kiểm ở Task 2 bước trình duyệt.
4. **Giảm chuyển động:** hiện ngay trạng thái cuối, ẩn "Xem lại", không chạy vòng rAF. Kiểm ở Task 2.
5. **Instance khác TP.HCM** (Đồng Nai, không có ô phụ): khung nhìn chứa đủ mọi khối và tờ gói. Test ở Task 1 (`sabanLayout` với ba điểm, không có outlier).

---

### Task 1: Toạ độ sa bàn và câu chữ hero (thuần, có test)

**Files:**
- Create: `app/web/lib/saban.js`
- Create: `app/web/lib/saban.test.js`
- Modify: `app/web/lib/wardMap.js` (export `outliersOf` và `isUsable`, giữ nguyên hành vi)
- Modify: `app/web/lib/portal.js` (thêm `heroWardLine`, `quickQuestions`; bỏ `journeyStations` và `articleLabel` không còn dùng)
- Modify: `app/web/lib/portal.test.js` (bỏ test `journeyStations`, thêm test mới)

**Interfaces:**
- Produces:
  - `sabanLayout(areas) -> { wards: Ward[], center: {x, z}, span: number, sheet: {x, z}, inset: {x, z, label} | null, missing: number }`. `Ward = { code, name, x, z, h0, inset: boolean, start: number }`. Đơn vị three.js; chiều lớn nhất của phần đất liền là `SPAN = 20`; bắc ở `-z`.
  - `sabanTimes(wards) -> { T_DROP, T_LAND, T_UP, T_KHO, T_FLY, FLIGHT, RISE, END }` là hằng (`T_DROP = 0.5`, `T_LAND = 1.1`, `T_UP = 1.45`, `T_KHO = 1.9`, `T_FLY = 2.5`, `FLIGHT = 0.9`, `RISE = 0.45`). `END = max(start) + FLIGHT + RISE`.
  - `railPhase(t, end) -> 0..4`: 0 Sở soạn, 1 Ký số, 2 Lên Kho, 3 Xã, phường cài được, 4 xong.
  - `heroWardLine(areas) -> string`: "N xã, phường" hoặc "Mọi xã, phường".
  - `quickQuestions(services) -> { label, question }[]`: tối đa 3, `question` = `${name} cần những giấy tờ gì?`.

- [ ] **Step 1: Viết test lỗi**

`saban.test.js` cần các test sau:
- `sabanLayout` với ba phường gần nhau: `inset === null`; mọi `|x|` và `|z|` đều `≤ SPAN/2 + 0.01`; `sheet.x < min(x)`; mọi `start` nằm trong `[2.5, 3.9]`.
- `sabanLayout` với 4 phường, một phường cách các phường khác 1.7 độ: đúng một ward có `inset: true`, nằm ở `(inset.x, inset.z)`; `inset.label` là tên của phường đó.
- `sabanLayout([])`, `sabanLayout(null)` và danh sách có `lat: null`: `wards` rỗng (hoặc bỏ điểm thiếu toạ độ), `missing` đếm đúng, không có `NaN`.
- `h0` ổn định giữa hai lần gọi và nằm trong `[0.16, 0.48]`.
- `railPhase(0, 5) === 0`; `railPhase(1.0, 5) === 1`; `railPhase(2.0, 5) === 2`; `railPhase(3.0, 5) === 3`; `railPhase(5, 5) === 4`.

`portal.test.js` cần:
- `heroWardLine(Array(168).fill({}))` trả "168 xã, phường".
- `heroWardLine(null)` và `heroWardLine([])` trả "Mọi xã, phường".
- `quickQuestions([{name:'A'},{name:'B'},{name:'C'},{name:'D'}])` có độ dài 3; phần tử đầu là `{ label: 'A', question: 'A cần những giấy tờ gì?' }`.
- `quickQuestions(null)` trả `[]`.

- [ ] **Step 2: Chạy test, thấy lỗi**

Run: `cd app && node --test web/lib/saban.test.js web/lib/portal.test.js`
Expected: FAIL, vì `saban.js` chưa có và `heroWardLine` chưa được định nghĩa.

- [ ] **Step 3: Cài đặt**

**Phép chiếu:** dùng equirectangular quanh vĩ độ giữa.
- `x = lon·cos(midLat)`, `z = −lat`.
- Dời về tâm hộp bao của phần đất liền, rồi co giãn để chiều lớn nhất bằng `SPAN`.

**Phần đất liền và ô phụ:** dùng `outliersOf` của `wardMap.js` để tách hai phần.
- Ô phụ đặt tại `(maxX − 1, maxZ + 1.5)`.
- Tờ gói đặt tại `(minX − 2.2, maxZ − 2.5)`.
- `center` và `span` tính từ hộp bao gồm cả khối, tờ gói và ô phụ.

**Thời điểm và độ cao:**
- `start = T_FLY + (d / maxD) · 1.4`, với `d` là khoảng cách tới tờ gói.
- `h0 = 0.16 + hash(code) · 0.32`, dùng FNV-1a như mockup.

- [ ] **Step 4: Chạy test, thấy qua**

Run: `cd app && node --test web/lib/saban.test.js web/lib/portal.test.js web/lib/wardMap.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/web/lib/saban.js app/web/lib/saban.test.js app/web/lib/wardMap.js app/web/lib/portal.js app/web/lib/portal.test.js
git commit -m "feat: lay out the wards of the sa bàn from their coordinates"
```

### Task 2: Sa bàn three.js và hero của trang `/`

**Files:**
- Create: `app/web/lib/sabanScene.js`
- Create: `app/web/components/portal/SaBan.js`
- Modify: `app/web/app/(main)/page.js`
- Delete: `app/web/components/portal/Journey.js`
- Modify: `app/web/app/portal.css` (bỏ `.journey*`, `.station*`, `.portal-hero*`; thêm `portal-hero*`, `saban-*` theo mockup)
- Modify: `app/web/app/tokens.css` (thêm `--saban: #e8ebef`, `--strip: var(--brand-800)`, `--strip-line: #d9a521`)

**Interfaces:**
- Consumes: `sabanLayout`, `sabanTimes`, `railPhase` (Task 1); `wardDots` (`wardMap.js`); `journeyPlayed`, `markJourneyPlayed`, `catalogPackages`, `newestPackages`, `heroWardLine`, `quickQuestions` (`portal.js`).
- Produces:
  - `createSaban(host, { layout, times, pkg, colors, reduce, onFrame }) -> { replay(), dispose() }`. `onFrame({ count, phase })` được gọi khi `count` hoặc `phase` đổi; `onHover({ ward, left, top } | null)`.
  - `<SaBan pkg areas />`.

- [ ] **Step 1: `sabanScene.js`**

Chuyển cảnh của mockup sang đây. Những gì cần cho vào:
- Sàn bóng `ShadowMaterial`, lưới khảo sát dùng shader `fwidth`.
- `InstancedMesh` khối với `setColorAt`.
- Tờ gói có texture canvas: đơn vị ký, tên, `code@version`.
- Texture dấu mực, có chữ "VNEGOV • GÓI THỦ TỤC ĐÃ KÝ SỐ" và "MÔ PHỎNG".
- Con dấu cán gỗ, đường bay và điểm bay.

Những điểm phải làm khác mockup:
- **Màu** đọc từ `colors` (`brand`, `ink`, `wood` lấy từ token qua `getComputedStyle` ở `SaBan`).
- **Font canvas** dùng độ đậm 700.
- **Không có `pkg`:** không có con dấu và đường bay, khối đứng trắng ở `h0`.
- **`reduce` bật:** vẽ một khung tại `END + 10`, không chạy rAF.
- **Hiệu năng:** vòng rAF chỉ chạy khi khung đang trên màn hình (IntersectionObserver) và tab đang mở.
- **`dispose()`:** huỷ geometry, material, texture, renderer, các observer và listener.
- **Bóng:** dùng `PCFShadowMap`, không dùng `PCFSoftShadowMap` vì r186 trở lên cảnh báo.

- [ ] **Step 2: `SaBan.js`**

- Là client component.
- `useEffect` gọi `import('../../lib/sabanScene.js')`; có cờ `cancelled` để bỏ kết quả khi component đã gỡ.
- Tạo cảnh hỏng (không có WebGL) thì vẽ SVG `wardDots` màu `--brand-500`.
- Lớp phủ gồm:
  - Bộ đếm `saban-tally`: số N cùng câu "xã, phường cài được gói <tên>". Ẩn khi không có `pkg` hay không đọc được danh sách phường.
  - Thanh bốn bước `saban-rail` (`<ol>`, `data-s` on/done/off).
  - Nút "Xem lại": ẩn khi giảm chuyển động. Bấm thì gọi `replay()`.
  - Chú thích hover `saban-tip` ghi tên phường và "Cài được gói <mã>".
  - Nhãn ô phụ.
  - Caption "Đọc từ /packages/catalog.jsonld và /public/areas."
- Chạy một lần mỗi phiên: nếu `journeyPlayed()` là true thì cảnh mở ở trạng thái cuối, nếu không thì gọi `markJourneyPlayed()`.
- Có một câu `role="status"` cho trình đọc màn hình. Không đặt `aria-live` trên bộ đếm.

- [ ] **Step 3: Hero trong `page.js`**

Đúng thứ tự S5:
- Nhãn nơi.
- `<h1>`, ba `<span>` mỗi span một dòng.
- Lede.
- Form hỏi: `MAX_QUESTION`; gửi `router.push('/hoi-dap?hoi=…')`; nút "Hỏi".
- Câu hỏi nhanh: các liên kết `/hoi-dap?hoi=…`.
- Liên kết "Xem N thủ tục".
- `<SaBan>` bên phải.

Bỏ `Journey` và skeleton cũ. Đổi skeleton thành khung `saban` có `aria-busy`.

- [ ] **Step 4: CSS**

Lấy từ mockup, đổi tên lớp theo tiền tố, và thay mọi mã màu bằng token.
- Tiêu đề: `font-size: min(12.8cqi, 4rem)` trong `container-type: inline-size`.
- Ở ≤1080px chuyển thành một cột.

- [ ] **Step 5: Kiểm**

Run: `cd app && npm test && npm run lint`
Expected: PASS.

Sau đó chạy `cd app && npx next build web`, hoặc lệnh build trong `package.json`.
Expected: build xong, không lỗi.

- [ ] **Step 6: Commit**

```bash
git add -A app/web
git commit -m "feat: show the sa bàn on the portal in place of the journey strip"
```

### Task 3: Ba cửa theo vai

**Files:**
- Modify: `app/web/components/portal/Apps.js`
- Modify: `app/web/app/portal.css` (bỏ `.apps`, `.app-*`; thêm `door-*`)

**Interfaces:**
- Consumes: `appFigures`, `workshopList`, `lawNote` (giữ nguyên).
- Produces: `<Apps services packages day />`, giữ nguyên prop.

- [ ] **Step 1: Đổi phần vẽ**

- Tiêu đề `h2` "Mỗi vai một cửa".
- **Cửa Người dân** (lớn, chiếm hai hàng): AskBox; Thủ tục kèm số; Hồ sơ của tôi kèm "Dùng thử được với tài khoản khách."
- **Cửa Cán bộ xã, phường:** Hàng đợi hồ sơ, nút "Mở hàng đợi".
- **Cửa Sở và Bộ:** danh sách ba gói mới nhất có con dấu `Seal`; Xưởng; Kho kèm số gói; Cập nhật luật kèm `note`.
- **Hàng Minh bạch và kỹ thuật:** Kiểm giấy ký số `/v`; Nguồn kèm số văn bản; Đồ thị; các liên kết cho nhà phát triển.

Mỗi cửa có nút chính dẫn vào ứng dụng chính của vai đó. Giữ nguyên logic đọc dữ liệu lúc rảnh và theo vai (D39, D40).

- [ ] **Step 2: Kiểm và commit**

Run: `cd app && npm test && npm run lint`
Expected: PASS.

```bash
git commit -am "feat: group the portal apps into one door per role"
```

### Task 4: Khung chung, gồm dải đầu trang, thanh đầu trang ngang và Chữ lớn

**Files:**
- Create: `app/web/components/shell/HeadNav.js`
- Modify: `app/web/components/shell/TopBar.js`
- Modify: `app/web/components/Shell.js`
- Modify: `app/web/app/shell.css`

**Interfaces:**
- Consumes: `visibleGroups`, `NAV_ICONS`, `InstanceTag`, `NavSearch`, `MobileSheet` (giữ `Sidebar` làm nội dung ngăn trượt).
- Produces:
  - `<HeadNav groups path />`.
  - `<TopBar groups path account menu bigText />`, trong đó `bigText = { show, on, toggle } | null`.

- [ ] **Step 1: `HeadNav`**

- Nhóm có một mục: `Link`.
- Nhóm nhiều mục: Radix `DropdownMenu`; `Trigger` là nút có tên nhóm; mỗi `Item asChild` bọc một `Link` có icon.
- Nhóm chứa trang hiện tại thì nút nhóm có `aria-current="true"`.

- [ ] **Step 2: `TopBar` và `Shell`**

`Shell` vẽ, theo thứ tự từ trên xuống:
- `div.head-strip` chứa `<InstanceTag />`.
- `<AsOfControl />`.
- `TopBar`: thương hiệu (SVG con dấu như mockup kèm "VNeGov / Chính quyền số", là liên kết tới `/`); `HeadNav` (chỉ ≥1024px); `NavSearch`; nút "Chữ lớn" (icon `TextAa`, `aria-pressed`); tài khoản.

Những gì bỏ:
- `aside.shell-side` và lưới hai cột.
- Thanh `.elderly-switch` ở trang người dân. Nút Chữ lớn trên thanh đầu trang thay cho nó; hiện khi `path === '/'` hoặc `isElderlyPath(path)`.

`.support-bar` không còn lệch 248px.

- [ ] **Step 3: CSS `shell.css`**

- `.head-strip`: nền `--strip`, viền dưới 2px `--strip-line`, chữ sáng.
- `.top-bar`: nền `--card`, dính trên cùng.
- `.head-nav`: các nút nhóm và menu thả xuống (`--radius-card`, `--shadow-2`).
- Bỏ các luật `.shell-side` và `.side` không còn dùng cho cột, nhưng giữ các luật `.side*` mà ngăn trượt cần.
- Giữ luật `.bottom-bar {`.

- [ ] **Step 4: Kiểm và commit**

Run: `cd app && npm test && npm run lint`
Expected: PASS. Phải có cả test "new stylesheets style no class … legacy.css".

```bash
git commit -am "feat: put navigation in a header bar under an instance strip"
```

### Task 5: Tài liệu và kiểm toàn nhánh

**Files:**
- Modify: `CHANGELOG.md` (mục `[Unreleased]`)
- Modify: các tệp mà lệnh grep dưới đây tìm thấy câu đã lỗi thời trong `README.md`, `docs/` hoặc `CONTRIBUTING.md`

- [ ] **Step 1:** Run `grep -rn "sidebar\|dải hành trình\|Hành trình của gói\|bento" README.md docs/*.md CONTRIBUTING.md`. Sửa câu mô tả giao diện hiện tại; không sửa tài liệu thiết kế cũ trong `docs/design/`.
- [ ] **Step 2:** Thêm vào CHANGELOG một mục: trang `/` có sa bàn 3D, ba cửa theo vai, thanh đầu trang ngang, Chữ lớn trên thanh đầu trang.
- [ ] **Step 3:** Run `cd app && npm test && npm run lint && cd .. && uvx reuse lint`.
  Expected: tất cả qua.
- [ ] **Step 4:** Commit với message `docs: record the sa bàn portal and header bar`.

### Task 6: Chạy thật, người dùng duyệt, PR

- [ ] **Step 1:** Dựng stack bằng `docker compose up -d --build app`. Cần `.env` hợp lệ; nếu `.env` thiếu biến thì hỏi người dùng trước khi chạy `scripts/init-env.sh`.
- [ ] **Step 2:** Mở bằng trình duyệt và kiểm danh sách ở mục 5 của spec. Chụp màn hình ở 1440px, 1280×720 và 390px.
- [ ] **Step 3:** Dừng lại, đưa người dùng URL và ảnh chụp, chờ người dùng đồng ý.
- [ ] **Step 4:** Sau khi người dùng đồng ý: `git push -u origin feat/giao-dien-sa-ban`, rồi `gh pr create --base main`. Không merge.
