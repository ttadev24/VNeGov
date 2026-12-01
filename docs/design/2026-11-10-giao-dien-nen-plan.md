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
# M11 PR 1 `feat/giao-dien-nen`: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đặt nền cho giao diện mới: token và thứ tự lớp CSS, ba thư viện mới, tuyến `/public/instance`, và khung ứng dụng mới (sidebar, thanh đỉnh có nhãn tỉnh và ô tìm, ngăn trượt, thanh dưới). Các màn cũ vẫn chạy trong lớp `legacy`.

**Architecture:** CSS chia theo `@layer reset, tokens, legacy, base, components, screens`. CSS cũ chuyển nguyên vào `legacy.css` bọc trong `@layer legacy`; mọi biến trùng tên với token mới bị xoá khỏi nó, còn biến màu cũ được trỏ sang token mới. Logic điều hướng và tìm kiếm là hàm thuần trong `web/lib/` có test; Shell chỉ dựng giao diện từ chúng. Component React chỉ thêm khi Shell cần; các component khác (Seal, TrustChain, StatBlock…) ra đời ở PR dùng chúng đầu tiên.

**Tech Stack:** Next.js 16 xuất tĩnh, React 19, CSS thuần, `radix-ui` 1.8.1, `@phosphor-icons/react` 2.1.10, `@fontsource/jetbrains-mono` 5.3.0, Fastify, `node --test`.

**Spec:** [2026-11-10-giao-dien-moi-design.md](2026-11-10-giao-dien-moi-design.md) (mục 6 hàng 1, D10, D18, D20, D21, D22, D23) và [DESIGN.md](../../DESIGN.md) mục 3–6, 9.

## Global Constraints

- Mọi tệp mới có header Apache-2.0 đầy đủ theo CLAUDE.md mục 2; không viết chuỗi thẻ SPDX ngoài header.
- Phiên bản ghim chính xác (không `^`): `radix-ui` `1.8.1`, `@phosphor-icons/react` `2.1.10`, `@fontsource/jetbrains-mono` `5.3.0`. Gỡ `@fontsource-variable/fraunces`.
- Mỗi thư viện thêm hoặc gỡ: sửa dòng của nó trong `COPYRIGHT.md` và mục "Giấy phép" của README trong cùng commit; giấy phép đọc từ tệp LICENSE trong `node_modules`.
- Component không có màu, bo góc hay bóng ghi thẳng; chỉ dùng biến ở DESIGN.md mục 3.
- Chữ hiển thị tiếng Việt, không có gạch dài (—, –) trong chữ hiển thị, không emoji.
- `web/` và `server/` không nhập lẫn nhau (`npm run lint`).
- Không sửa đường dẫn trang trong PR này: `/` vẫn là Hỏi đáp (PR 2 mới đổi).
- Không promote lên `prod` (D23).
- Commit đứng tên `toilact <dochithanh268@gmail.com>`, dạng `<type>: <mô tả tiếng Anh>`, không dòng đồng tác giả, không dấu vết công cụ AI.

## Review Focus

1. `/public/instance` lỗi mạng hoặc trả 500: nhãn tỉnh không hiện gì (không đoán tỉnh), Shell vẫn chạy. Test ở Task 5 (`instanceLabel(null)`).
2. Gõ không dấu hoặc gõ "đ" thành "d" ("dang ky ket hon", "trich luc"): vẫn ra đúng thủ tục. Test ở Task 4.
3. Người đã đăng nhập nhưng không có vai nào, và tài khoản khách: chỉ thấy nhóm Người dân và Minh bạch. Test ở Task 4.
4. Chế độ người cao tuổi trên trang người dân: không sidebar, không thanh dưới, chỉ ba nút lớn như hiện nay. Kiểm tay ở Task 5, bước kiểm 390px.
5. Màn cũ dùng một biến mà sau khi tách không còn ai định nghĩa: màu rơi về mặc định không báo lỗi. Test ở Task 2 (`every var() used in legacy.css is defined`).

---

### Task 1: Tuyến `/public/instance` và mã ngắn của instance

**Files:**
- Modify: `app/server/instance.js` (thêm `shortCode`)
- Modify: `app/server/routes/public.js` (tuyến mới, cạnh `/public/areas`)
- Test: `app/server/workflow.test.js` (cạnh test `public areas …`)
- Modify: `.env.example` (khối `INSTANCE_*`, dòng `# INSTANCE_SHORT_CODE=HCM`), `scripts/init-instance.sh` (khối `dong-nai` thêm `INSTANCE_SHORT_CODE="ĐN"`), `README.md` (hàng cấu hình `INSTANCE_*` dòng 315 thêm `INSTANCE_SHORT_CODE`: mã ngắn trên nhãn tỉnh, mặc định là `INSTANCE_ID` viết hoa)

**Interfaces:**
- Produces: `instance().shortCode: string`; `GET /public/instance` → `{ id: string, code: string, place: string }`, không cần đăng nhập, giới hạn 60 lần mỗi phút như `/public/areas`, header `Cache-Control: no-store`.

- [ ] **Step 1: Viết test hỏng**

```js
test('public instance names the province and its short code, and needs no login', async (t) => {
  const { app } = await fixture(t)
  const res = await app.inject({ method: 'GET', url: '/public/instance' })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { id: 'hcm', code: 'HCM', place: 'TP. Hồ Chí Minh' })
})

test('the short code comes from INSTANCE_SHORT_CODE when set', async (t) => {
  t.after(() => { delete process.env.INSTANCE_SHORT_CODE; delete process.env.INSTANCE_ID })
  process.env.INSTANCE_ID = 'dong-nai'
  process.env.INSTANCE_SHORT_CODE = 'ĐN'
  const { app } = await fixture(t)
  assert.equal((await app.inject({ method: 'GET', url: '/public/instance' })).json().code, 'ĐN')
})
```

- [ ] **Step 2: Chạy, thấy hỏng** — `cd app && node --test --test-name-pattern="public instance|short code" server/workflow.test.js`, mong đợi 404.
- [ ] **Step 3: Thêm `shortCode: process.env.INSTANCE_SHORT_CODE ?? id.toUpperCase()` vào `instance()`** (đọc `id` một lần vào biến trước), rồi đăng ký `app.get('/public/instance', …)` trả `{ id, code: shortCode, place }`.
- [ ] **Step 4: Chạy lại, thấy đạt**; chạy cả `npm test` để chắc không test nào khác đổi.
- [ ] **Step 5: Commit** — `feat: tell the web client which instance it runs on`

### Task 2: Thứ tự lớp CSS, token mới, CSS cũ vào lớp `legacy`, thư viện

**Files:**
- Create: `app/web/app/tokens.css` (khối `:root` y nguyên DESIGN.md mục 3, bọc `@layer tokens { … }`)
- Create: `app/web/app/base.css` (`@layer reset` và `@layer base`: `box-sizing`, `body` dùng `--background`, `--foreground`, `--font-body`, cỡ 15px, line-height 1.55; `h1`–`h3` dùng `--font-heading`, `text-wrap: balance`; `:focus-visible` 2px `--ring` lệch 2px; `html { scroll-padding-top: 4.5rem }`; `code, kbd, .mono` dùng `--font-mono`; `@media (prefers-reduced-motion: reduce)` tắt animation và transition)
- Create: `app/web/app/legacy.css` (toàn bộ `globals.css` hiện tại, bọc `@layer legacy { … }`)
- Modify: `app/web/app/globals.css` (chỉ còn dòng `@layer reset, tokens, legacy, base, components, screens;`)
- Modify: `app/web/app/layout.js` (bỏ import Fraunces; thêm `@fontsource/jetbrains-mono/400.css`, `500.css`; import theo thứ tự `globals.css`, `tokens.css`, `legacy.css`, `base.css`)
- Modify: `app/package.json`, `app/package-lock.json`, `COPYRIGHT.md`, `README.md` (mục Giấy phép, dòng thư viện JavaScript)
- Test: `app/web/lib/styles.test.js`

**Interfaces:**
- Produces: các biến của DESIGN.md mục 3 có trên `:root`; tên lớp `legacy`, `components`, `screens` cho các task sau.

Trong `legacy.css`, khối `:root` cũ được sửa như sau, không đụng phần còn lại:
- Xoá mọi biến mà `tokens.css` định nghĩa (các thang `--brand-*`, `--ink-*`, `--success-*`, `--warning-*`, `--info-*`, các vai `--background`… `--ring`, `--radius-*`, `--space`, `--shadow-1`, `--shadow-2`, `--blur`, `--ease`, `--ease-spring`, `--fast`, `--base`, `--reveal`, `--font-mono`, `--character-skin`).
- Trỏ biến cũ sang token mới: `--bg: var(--background)`, `--surface: var(--card)`, `--surface-2: var(--muted)`, `--ink: var(--ink-900)`, `--ink-soft: var(--ink-600)`, `--line: var(--border)`, `--line-strong: var(--border-strong)`, `--brand: var(--brand-500)`, `--brand-hover: var(--brand-600)`, `--link: var(--brand-600)`, `--focus: var(--ring)`, `--serif: var(--font-body)`, `--sans: var(--font-body)`, `--cream-50`…`--cream-300` lần lượt `var(--ink-50)`…`var(--ink-300)`. Các biến `--ok`, `--warn`, `--danger`, `--info` cùng `-bg` giữ giá trị cũ.

- [ ] **Step 1: Viết test hỏng** `app/web/lib/styles.test.js`, đọc tệp bằng `readFileSync(new URL('../app/<tệp>', import.meta.url))`:

```js
test('globals.css declares the layer order first', () => {
  assert.match(globals.trim(), /^@layer reset, tokens, legacy, base, components, screens;/)
})
test('tokens.css declares every token of DESIGN.md section 3', () => {
  for (const name of designTokens()) assert.ok(defined(tokens).has(name), name) // designTokens(): every --name: inside the first ```css block under "## 3. Tokens"
})
test('legacy.css redefines no token of tokens.css', () => {
  const clash = [...defined(legacy)].filter((n) => defined(tokens).has(n))
  assert.deepEqual(clash, [])
})
test('every var() used in legacy.css is defined in legacy.css or tokens.css', () => {
  const known = new Set([...defined(legacy), ...defined(tokens)])
  assert.deepEqual([...used(legacy)].filter((n) => !known.has(n)), [])
})
test('legacy.css is one @layer legacy block and Fraunces is gone', () => {
  assert.match(legacy, /^@layer legacy \{/m)
  assert.doesNotMatch(layout + pkg, /fraunces/i)
})
```

`defined(css)` là tập tên ở vế trái `--x:`; `used(css)` là tập tên trong `var(--x` (bỏ qua giá trị dự phòng).

- [ ] **Step 2: Chạy, thấy hỏng** — `cd app && node --test web/lib/styles.test.js`.
- [ ] **Step 3: Cài và gỡ thư viện** — `cd app && npm install --save-exact radix-ui@1.8.1 @phosphor-icons/react@2.1.10 @fontsource/jetbrains-mono@5.3.0 && npm uninstall @fontsource-variable/fraunces`. Đọc `node_modules/<gói>/LICENSE` (hoặc `LICENSE.md`, `OFL.txt`) của ba gói và của mọi gói `@radix-ui/*` mới trong lock; ghi vào `COPYRIGHT.md` (tên, phiên bản, giấy phép, mô tả, URL) và xoá dòng Fraunces; sửa câu thư viện JavaScript trong README mục Giấy phép.
- [ ] **Step 4: Tạo `tokens.css`, `base.css`, `legacy.css`, viết lại `globals.css` và `layout.js`** như phần Files.
- [ ] **Step 5: Chạy test đạt** — `cd app && npm test && npm run lint && npm run build`; build thành công.
- [ ] **Step 6: Kiểm bằng mắt** — `cd app && npm run dev`, mở `/`, `/thu-tuc`, `/thiet-ke` ở 1440px: trang vẫn dùng được, chữ là Be Vietnam Pro, không còn màu cam hay serif, nền xám lạnh.
- [ ] **Step 7: Commit** — `feat: add the new tokens and layer order, and move the old styles into a legacy layer`

### Task 3: CSS component dùng chung

**Files:**
- Create: `app/web/app/components.css` (`@layer components`), import trong `layout.js` sau `base.css`

Lớp CSS theo đúng DESIGN.md mục 6, chỉ những gì Shell dùng ngay và PR 2–6 chắc chắn dùng: `.btn` với `.btn-primary`, `.btn-secondary` (mặc định), `.btn-ghost`, `.btn-danger`, `.btn-success`, cỡ `.btn-sm` (32px), mặc định 40px, `.btn-lg` (46px), 44px dưới 1024px; `.icon-btn` (40px vuông); `.card`, `.card-soft`, `.card-choice` (`[aria-checked=true]` hoặc `:has(input:checked)` là trạng thái chọn), `.card-quiet`; `.chip` và `.chip[data-tone=ok|warn|bad|info]`; `.field` (nhãn trên, ô, `.field-help`, `.field-error`); `.nav-item`; `.instance-tag` và `.instance-code`; `.mono`. Kích thước, màu và trạng thái lấy nguyên từ DESIGN.md mục 6.

- [ ] **Step 1: Thêm vào `styles.test.js` test hỏng**

```js
test('components.css uses no literal color, radius or shadow', () => {
  const body = components.replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(body, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i)
  assert.doesNotMatch(body, /border-radius:\s*\d/)
  assert.match(components, /^@layer components \{/m)
})
```

- [ ] **Step 2: Chạy, thấy hỏng; Step 3: viết `components.css`; Step 4: chạy `npm test`, đạt.**
- [ ] **Step 5: Commit** — `feat: add the shared component styles`

### Task 4: Mô hình điều hướng và tìm kiếm (hàm thuần)

**Files:**
- Create: `app/web/lib/nav.js`, `app/web/lib/search.js`
- Test: `app/web/lib/nav.test.js`, `app/web/lib/search.test.js`

**Interfaces:**
- Produces (`nav.js`):
  - `NAV_GROUPS: Array<{ label: string, items: Array<{ path: string, label: string, icon: string, role?: string[] }> }>` theo thứ tự:
    - **Người dân:** `/` Hỏi đáp (`ChatCircleText`), `/thu-tuc` Thủ tục (`FilePlus`), `/ho-so` Hồ sơ của tôi (`FolderOpen`)
    - **Xã, phường:** `/can-bo` Hàng đợi hồ sơ (`Tray`, vai `mot-cua`, `cong-chuc`, `lanh-dao`)
    - **Sở và Bộ:** `/thiet-ke` Xưởng thủ tục (`PenNib`), `/kho` Kho thủ tục (`Package`), `/cap-nhat-luat` Cập nhật luật (`Scales`), cả ba vai `SO_ROLE`, `BO_ROLE`
    - **Minh bạch:** `/nguon` Nguồn dữ liệu (`Books`), `/do-thi` Đồ thị liên kết (`Graph`), `/id` Dữ liệu mở (`Database`)
  - `icon` là tên export của `@phosphor-icons/react`.
  - `visibleGroups(roles: string[]): typeof NAV_GROUPS`: chỉ giữ mục được phép, bỏ nhóm rỗng.
  - `isHiddenPath(path: string, roles: string[]): boolean`: thay cho `hidden` trong Shell hiện tại.
  - `CITIZEN_TABS`: ba mục của nhóm Người dân, dùng cho thanh dưới.
- Produces (`search.js`):
  - `fold(s: string): string`: chữ thường, bỏ dấu (NFD rồi bỏ dấu kết hợp), `đ` thành `d`.
  - `searchItems(query: string, { services: Array<{code, name}>, pages: Array<{path, label}> }): Array<{ label, href, kind: 'service' | 'page', code? }>`:
    - trả tối đa 8 kết quả; câu hỏi rỗng hoặc chỉ có khoảng trắng thì trả `[]`;
    - thủ tục khớp khi mọi từ của câu hỏi (sau `fold`) có trong `fold(code + ' ' + name)`;
    - thứ tự: thủ tục có mã bắt đầu bằng câu hỏi trước, rồi thủ tục khác, rồi trang;
    - `href` của thủ tục là `/id/service/<code>`.

- [ ] **Step 1: Viết test hỏng**

```js
// nav.test.js
test('a citizen without staff roles sees the citizen and transparency groups', () => {
  assert.deepEqual(visibleGroups([]).map((g) => g.label), ['Người dân', 'Minh bạch'])
})
test('a Sở designer also sees Sở và Bộ, and a ward officer sees Xã, phường', () => {
  assert.deepEqual(visibleGroups([SO_ROLE]).map((g) => g.label), ['Người dân', 'Sở và Bộ', 'Minh bạch'])
  assert.deepEqual(visibleGroups(['cong-chuc']).map((g) => g.label), ['Người dân', 'Xã, phường', 'Minh bạch'])
})
test('a role-gated path is hidden from others and open to its roles', () => {
  assert.equal(isHiddenPath('/kho', []), true)
  assert.equal(isHiddenPath('/kho', [BO_ROLE]), false)
  assert.equal(isHiddenPath('/thu-tuc', []), false)
})
// search.test.js
const services = [{ code: '1.001193', name: 'Đăng ký khai sinh' }, { code: '1.000894', name: 'Đăng ký kết hôn' }, { code: '2.000635', name: 'Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh' }]
const pages = [{ path: '/kho', label: 'Kho thủ tục' }]
test('search ignores accents and đ', () => {
  assert.deepEqual(searchItems('dang ky ket hon', { services, pages }).map((r) => r.code), ['1.000894'])
  assert.deepEqual(searchItems('trich luc', { services, pages }).map((r) => r.href), ['/id/service/2.000635'])
})
test('a code prefix comes first, then names, then pages', () => {
  assert.equal(searchItems('2.000', { services, pages })[0].code, '2.000635')
  assert.deepEqual(searchItems('khai sinh', { services, pages }).map((r) => r.code), ['1.001193', '2.000635'])
  assert.deepEqual(searchItems('kho', { services, pages }).map((r) => r.kind), ['page'])
})
test('an empty query finds nothing and results stop at 8', () => {
  assert.deepEqual(searchItems('  ', { services, pages }), [])
  const many = Array.from({ length: 20 }, (_, i) => ({ code: `9.${i}`, name: 'Thủ tục thử' }))
  assert.equal(searchItems('thu tuc', { services: many, pages: [] }).length, 8)
})
```

- [ ] **Step 2: Chạy, thấy hỏng; Step 3: viết `nav.js` và `search.js`; Step 4: `cd app && npm test`, đạt.**
- [ ] **Step 5: Commit** — `feat: add the grouped navigation and the accent-blind search`

### Task 5: Khung ứng dụng mới

**Files:**
- Modify: `app/web/components/Shell.js`: giữ nguyên phần đăng nhập, khách, người cao tuổi, `restoreDay`, `AsOfControl`; thay phần dựng giao diện
- Create, mỗi tệp một component:
  - `app/web/components/shell/Sidebar.js`
  - `app/web/components/shell/TopBar.js`
  - `app/web/components/shell/InstanceTag.js`
  - `app/web/components/shell/NavSearch.js`
  - `app/web/components/shell/MobileSheet.js`
  - `app/web/components/shell/BottomBar.js`
- Create: `app/web/app/shell.css` (`@layer components`, import trong `layout.js` sau `components.css`)
- Create: `app/web/lib/instanceLabel.js` và test `app/web/lib/instanceLabel.test.js`

**Interfaces:**
- Consumes: `visibleGroups`, `isHiddenPath`, `CITIZEN_TABS` (Task 4); `searchItems` (Task 4); `GET /public/instance` (Task 1); `GET /public/areas`, `GET /public/services` (có sẵn; gọi theo cách `lib/api.js` đang gọi tuyến công khai).
- Produces: `instanceLabel(info: {id, code, place} | null, wardCount: number | null): { code, name, wards } | null`. Trả `null` khi `info` là `null`; `wards` là chuỗi `"168 xã, phường"` hoặc `null` khi chưa có số.

Bố cục theo DESIGN.md mục 5:
- **Từ 1024px:** sidebar 248px dính bên trái. Nhóm và mục lấy từ `visibleGroups(roles)`; icon Phosphor nhập theo tên; mục đang mở có `aria-current="page"`. Chân sidebar ghi "Mã nguồn mở Apache-2.0" và địa chỉ repo.
- **Thanh đỉnh 56px dính trên cùng:**
  - `InstanceTag`; hiện số xã, phường từ 640px.
  - `NavSearch`: Radix `Popover`, ô `input type="search"` có nhãn ẩn "Tìm thủ tục, trang". Phím `/` focus ô khi focus không nằm trong ô nhập nào. Mũi tên lên, xuống chuyển kết quả; Enter mở kết quả đang chọn, hoặc kết quả đầu; Esc đóng. Danh sách thủ tục tải một lần khi ô được focus lần đầu. Trang để tìm là các mục của `visibleGroups(roles)`.
  - Tài khoản: tên, vai, Đăng xuất, hoặc các nút khách như hiện nay.
- **Dải thông báo phía trên thanh đỉnh:** chứa `AsOfControl` như DESIGN.md mục 5.
- **Dưới 1024px:** nút menu mở `MobileSheet` (Radix `Dialog`, trượt từ trái, chứa `Sidebar`). Trang người dân có `BottomBar` cố định với `CITIZEN_TABS` (cao 48px, chừa vùng an toàn); trang cán bộ và thiết kế không có thanh này.
- **Chế độ người cao tuổi** (`bigLayout`): không sidebar, không thanh dưới, giữ `big-nav` và nút "Về giao diện thường" như hiện nay.
- **Trang bị ẩn** (`isHiddenPath`): giữ đúng chữ và liên kết cũ "Không tìm thấy trang", "Về trang hỏi đáp".

- [ ] **Step 1: Viết test hỏng** `instanceLabel.test.js`

```js
test('no instance answer means no tag', () => { assert.equal(instanceLabel(null, 168), null) })
test('the tag carries code, place and the ward count when known', () => {
  assert.deepEqual(instanceLabel({ id: 'hcm', code: 'HCM', place: 'TP. Hồ Chí Minh' }, 168), { code: 'HCM', name: 'TP. Hồ Chí Minh', wards: '168 xã, phường' })
  assert.equal(instanceLabel({ id: 'hcm', code: 'HCM', place: 'TP. Hồ Chí Minh' }, null).wards, null)
})
```

- [ ] **Step 2: Chạy, thấy hỏng; Step 3: viết `instanceLabel.js`; Step 4: chạy, đạt.**
- [ ] **Step 5: Viết các component và `shell.css`, nối vào `Shell.js`.** Mỗi lỗi tải (`/public/instance`, `/public/services`) chỉ làm phần đó không hiện, không có thông báo lỗi chen vào khung.
- [ ] **Step 6: Kiểm** — `cd app && npm test && npm run lint && npm run build`. Rồi chạy stack (`docker compose up -d`, hoặc `npm run dev` nối stack đang chạy) và mở ở 1440px, 1024px và 390px với ba tài khoản thử: người dân, `congchuc…`, `quantri`. Cần thấy:
  - Đúng nhóm theo vai.
  - Nhãn "HCM TP. Hồ Chí Minh".
  - `/` focus ô tìm; gõ "khai sinh" ra hai thủ tục.
  - Ở 390px: thanh dưới chỉ có trên trang người dân, ngăn trượt mở và đóng bằng phím, trang không cuộn ngang.
  - `?cao-tuoi=1` vẫn ra ba nút lớn và không có sidebar.
  - Tab qua sidebar, ô tìm, menu thấy vòng focus đỏ.
- [ ] **Step 7: Commit** — `feat: replace the tab strip with the grouped sidebar, instance tag and search`

### Task 6: Khép PR

**Files:**
- Create: `docs/design/mockup/giao-dien-moi.html`, bản chép của mockup đã duyệt (tệp nguồn là `vnegov-giao-dien-moi.html` trong scratchpad của phiên lập kế hoạch, hoặc tải lại bằng Artifact `read` từ link trong tài liệu thiết kế). Thêm header Apache-2.0 dạng `<!-- … -->` ở đầu tệp và ghi đường dẫn này vào mục đầu của tài liệu thiết kế.
- Modify: `CHANGELOG.md` (`[Unreleased]`, `### Changed`): một mục về khung giao diện mới (sidebar bốn nhóm, nhãn tỉnh, ô tìm có phím `/`, thanh dưới trên điện thoại, chữ Be Vietnam Pro và JetBrains Mono, bỏ Fraunces), một mục `### Added` cho `GET /public/instance` và `INSTANCE_SHORT_CODE`

- [ ] **Step 1: Chạy cổng** — `cd app && npm test && npm run lint`, `uvx reuse lint` (chỉ các tệp sẵn lỗi từ trước được phép xuất hiện; không có tệp mới của PR này), `./scripts/smoke.sh`, `./scripts/e2e.sh`. Mọi bước đạt.
- [ ] **Step 2: Chạy checklist DESIGN.md mục 13** cho Shell.
- [ ] **Step 3: Commit, đẩy nhánh, mở PR** — `git push -u origin feat/giao-dien-nen`, rồi `gh pr create --title "feat: new interface foundation and app shell (M11 PR 1)"`. Thân PR liệt kê sáu task, cách kiểm và câu "Không promote lên prod (D23)". Chờ CI xanh rồi báo người dùng merge.
