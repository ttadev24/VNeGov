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
# M11 PR 2 `feat/trang-tong-quan`: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang `/` thành cổng (hero, dải hành trình của gói mới nhất, bento ứng dụng theo vai, "Hệ thống đang chạy"); Hỏi đáp chuyển sang `/hoi-dap`; trang cần vai mời đăng nhập thay vì báo "không tìm thấy".

**Architecture:** Mọi quyết định dữ liệu (chọn gói, trạm, số liệu, trạng thái, cổng vai) là hàm thuần trong `app/web/lib/` có test `node --test`; component React chỉ vẽ từ kết quả của chúng. Cổng nằm ở `app/web/app/(main)/page.js` và các component trong `app/web/components/portal/`; CSS của cổng ở `app/web/app/portal.css` trong `@layer screens`. Máy chủ chỉ thêm một tuyến 302 cho `/?cao-tuoi=…` và trang tĩnh `hoi-dap`. Không đổi API nào khác (D38).

**Tech Stack:** Next.js 16 xuất tĩnh, React 19, CSS thuần (`@layer`, `@starting-style`), `radix-ui` 1.8.1 (chưa cần ở PR này), `@phosphor-icons/react` 2.1.10, Fastify, `node --test`.

**Spec:** [2026-11-10-giao-dien-moi-design.md](2026-11-10-giao-dien-moi-design.md) (D4, D14, D15, D16, D25, D26, D31–D42, bảng PR hàng 2) và [DESIGN.md](../../DESIGN.md) mục 6 (Journey strip, Overview hero, App bento, System status, Seal, Older-user mode), mục 7, mục 10 (Portal), mục 13. Mockup: [mockup/diem-nhan.html](mockup/diem-nhan.html), tab "Cổng (trang /)".

## Global Constraints

- Mọi tệp mới có header Apache-2.0 đầy đủ (CLAUDE.md mục 2); không viết chuỗi thẻ SPDX dạng literal ngoài header.
- Chỉ dùng biến của DESIGN.md mục 3; `portal.css` không có màu, bo góc hay bóng ghi thẳng (test ở Task 4).
- Màn mới không dùng class của `legacy.css` (`styles.test.js`); bản đồ chấm của dải dùng lại **hàm** `wardDots` của `lib/wardMap.js` nhưng class riêng `.journey-map`, vì `.ward-map` là class cũ.
- Chữ hiển thị tiếng Việt, không gạch dài (— hay –), không emoji, không thuật ngữ BPMN, task, workflow.
- Số liệu chỉ từ `/public/instance`, `/public/services`, `/public/areas`, `/packages/catalog.jsonld`, `/public/evidence`, `/public/status`, và `/api/law-updates` cho vai Sở/Bộ (D40). Không đọc được thì **ẩn**, không bao giờ hiện 0 thay cho "không biết".
- Đỏ (`--primary`) chỉ cho một nút chính mỗi vùng và con dấu. Hero có một nút chính; ô Hỏi đáp có một nút "Hỏi".
- Mọi chuyển động tôn trọng `prefers-reduced-motion` (trạng thái cuối hiện ngay); không phần tử nào chờ ở `opacity: 0` cho script.
- `web/` và `server/` không nhập lẫn nhau. Không thêm phụ thuộc.
- Không promote lên `prod` (D23).
- Commit đứng tên `toilact <dochithanh268@gmail.com>`, dạng `<type>: <mô tả tiếng Anh>`, không dòng đồng tác giả, không dấu vết công cụ AI.

## Review Focus

1. Danh mục trống (máy mới cài, như máy dev hiện nay): dải kể chuyện chung không con dấu, ô Xưởng có câu trống và hành động, ô Kho không có số. Test ở Task 3 (`newestPackage([])`, `appFigures` với danh mục rỗng).
2. Ngày đang xem ("Xem như ngày") sớm hơn mọi `x:effectiveFrom`: không gói nào hợp lệ, xử lý như danh mục trống, không chọn gói tương lai. Test ở Task 3.
3. `/public/status` trả `sources: null` (không đọc được nguồn) khác `sources: []` (chưa bật nguồn): null thì thẻ Liên thông nói "Chưa đọc được trạng thái liên thông.", rỗng thì "Instance này chưa bật nguồn liên thông nào.". Test ở Task 3.
4. QR cũ `/?cao-tuoi=0` (tắt chế độ) cũng chuyển sang `/hoi-dap?cao-tuoi=0`, và tham số khác giữ nguyên; `/` không tham số vẫn là cổng. Test ở Task 1.
5. Câu hỏi qua `?hoi=` rỗng, chỉ có khoảng trắng hay dài hơn 500 ký tự: rỗng thì không hỏi, dài thì cắt ở 500. Test ở Task 2.

---

### Task 1: Chuyển Hỏi đáp sang `/hoi-dap` và chuyển hướng người cao tuổi (D4, D15, D35)

**Files:**
- Move: `app/web/app/(main)/page.js` → `app/web/app/(main)/hoi-dap/page.js` (`git mv`, sửa đường dẫn import `../../` thành `../../../`)
- Create: `app/web/app/(main)/page.js` (cổng tạm: chỉ hero, Task 4–6 lắp tiếp)
- Modify: `app/web/lib/nav.js`, `app/web/lib/nav.test.js`, `app/web/components/shell/icons.js` (thêm `SquaresFour`)
- Modify: `app/web/lib/elderly.js`, `app/web/lib/elderly.test.js`
- Modify: `app/web/components/Shell.js` (`BIG_NAV` trỏ `/hoi-dap`; cổng tự chuyển khi chế độ bật)
- Modify: `app/server/index.js:149` (thêm `hoi-dap`; tuyến `/`), Test: `app/server/workflow.test.js`
- Modify: `scripts/e2e.sh:719`

**Interfaces:**
- Produces: `NAV_GROUPS[0].items` = `[{ path: '/', label: 'Tổng quan', icon: 'SquaresFour' }, { path: '/hoi-dap', label: 'Hỏi đáp', icon: 'ChatCircleText' }, Thủ tục, Hồ sơ của tôi]` (đúng mockup; `CITIZEN_TABS` vì thế có 4 mục). `ELDERLY_PATHS = ['/hoi-dap', '/thu-tuc', '/ho-so']`. `elderlyHome(search: string): string | null` trong `lib/elderly.js`: đường dẫn `/hoi-dap` kèm nguyên chuỗi truy vấn khi có tham số `cao-tuoi`, ngược lại `null`.

- [ ] **Step 1: Viết test hỏng**

`elderly.test.js`: thay test "only the three citizen pages…" bằng `isElderlyPath('/hoi-dap') === true`, `isElderlyPath('/') === false`; thêm:

```js
test('an old QR at / goes to /hoi-dap with every parameter kept', () => {
  assert.equal(elderlyHome('?cao-tuoi=1'), '/hoi-dap?cao-tuoi=1')
  assert.equal(elderlyHome('?cao-tuoi=0&x=2'), '/hoi-dap?cao-tuoi=0&x=2')
  assert.equal(elderlyHome(''), null)
  assert.equal(elderlyHome('?x=2'), null)
})
```

`nav.test.js`: thêm khẳng định `CITIZEN_TABS.map((t) => t.path)` bằng `['/', '/hoi-dap', '/thu-tuc', '/ho-so']`; test "every nav item is a page of the web client" có sẵn sẽ bắt `/hoi-dap` chưa tồn tại.

`workflow.test.js`, cạnh test `public instance`:

```js
test('an old QR at / is sent to /hoi-dap with its parameters', async (t) => {
  const { app } = await fixture(t)
  const res = await app.inject({ method: 'GET', url: '/?cao-tuoi=1' })
  assert.equal(res.statusCode, 302)
  assert.equal(res.headers.location, '/hoi-dap?cao-tuoi=1')
})
```

- [ ] **Step 2: Chạy test, thấy hỏng**

Run: `cd app && npm test 2>&1 | grep -E "^not ok|# (pass|fail)"`
Expected: các test mới hỏng (`elderlyHome is not a function`, 404 thay vì 302); 7 test xuất bản/PDF hỏng sẵn trên macOS không tính.

- [ ] **Step 3: Làm cho test qua**

- `elderly.js`: đổi `ELDERLY_PATHS`; thêm `elderlyHome` (dùng `readElderlyParam(search) !== null`).
- `server/index.js`: thêm `hoi-dap` vào mảng trang; thêm `app.get('/', (req, reply) => …)` trước vòng lặp: có `cao-tuoi` trong truy vấn thì `reply.redirect('/hoi-dap' + chuỗi truy vấn gốc, 302)`, còn lại `reply.sendFile('index.html')`. Dùng lại `elderlyHome` thì vi phạm ranh giới `web/`↔`server/`; viết điều kiện tại chỗ bằng `URLSearchParams`.
- `git mv` trang Hỏi đáp; trang `/` mới tạm thời là một `<section className="portal-hero">` có tiêu đề và hai nút (nội dung Task 4).
- `Shell.js`: `BIG_NAV[0].path = '/hoi-dap'`; trong `useEffect` đọc chế độ, nếu `path === '/'` và chế độ đang bật (đọc từ tham số hoặc `isElderly()`) thì `router.replace('/hoi-dap' + location.search)`. Đây là đường dự phòng khi chạy `next dev` (không qua Fastify) và khi chế độ đã nhớ trên máy.
- Liên kết "Về trang hỏi đáp" ở `Shell.js:143` để nguyên; Task 2 thay cả khối.
- `e2e.sh:719`: đổi thành kiểm `302` và `Location` bằng `curl -s -o /dev/null -w '%{http_code} %{redirect_url}'`, kỳ vọng `302 $PUB/hoi-dap?cao-tuoi=1`; thêm một dòng kiểm `$PUB/hoi-dap` trả 200.

- [ ] **Step 4: Chạy test, thấy qua**

Run: `cd app && npm test 2>&1 | grep -E "# (pass|fail)" && npm run lint`
Expected: chỉ còn 7 test hỏng sẵn; lint sạch.

- [ ] **Step 5: Commit**

```bash
git add -A app/web app/server scripts/e2e.sh
git commit -m "feat: move Q&A to /hoi-dap and send old QR links there"
```

### Task 2: Trang cần vai mời đăng nhập, và câu hỏi qua `?hoi=` (D36, D37)

**Files:**
- Modify: `app/web/lib/nav.js`, `app/web/lib/nav.test.js`
- Create: `app/web/lib/askParam.js`, `app/web/lib/askParam.test.js`
- Modify: `app/web/components/Shell.js` (thay khối `hidden`), `app/web/app/(main)/hoi-dap/page.js`, `app/web/components/elderly/AskFlow.js` (nhận câu điền sẵn)

**Interfaces:**
- Produces: `pathGate(path: string, roles: string[], signedIn: boolean): null | { kind: 'login' | 'role', who: string }` trong `nav.js`. `who` là nhãn vai của trang: `'cán bộ xã, phường'` cho mục có `WARD_ROLES`, `'Sở hoặc Bộ'` cho mục có `DESIGNER_ROLES` (thêm trường `who` vào mục nav). `isHiddenPath` bị xoá (chỉ Shell dùng).
- Produces: `readAskParam(search: string): string | null` trong `askParam.js`: giá trị `hoi` đã `trim`, cắt ở `MAX_QUESTION = 500`, rỗng thì `null`. `MAX_QUESTION` chuyển từ trang Hỏi đáp sang đây và được export.

- [ ] **Step 1: Viết test hỏng**

`nav.test.js` (thay test "a role-gated path is hidden…"):

```js
test('a role-gated page asks a signed-out person to sign in and tells a signed-in one which role it needs', () => {
  assert.deepEqual(pathGate('/thiet-ke', [], false), { kind: 'login', who: 'Sở hoặc Bộ' })
  assert.deepEqual(pathGate('/can-bo', ['citizen'], true), { kind: 'role', who: 'cán bộ xã, phường' })
  assert.equal(pathGate('/thiet-ke', ['designer-bo'], true), null)
  assert.equal(pathGate('/', [], false), null)
  assert.equal(pathGate('/khong-co', [], false), null)
})
```

`askParam.test.js`:

```js
test('the question in ?hoi= is trimmed, capped at 500 and empty means none', () => {
  assert.equal(readAskParam('?hoi=%20Khai%20sinh%20'), 'Khai sinh')
  assert.equal(readAskParam('?hoi=%20%20'), null)
  assert.equal(readAskParam(''), null)
  assert.equal(readAskParam('?hoi=' + 'a'.repeat(600)).length, MAX_QUESTION)
})
```

- [ ] **Step 2: Chạy test, thấy hỏng**

Run: `cd app && node --test web/lib/nav.test.js web/lib/askParam.test.js`
Expected: FAIL (`pathGate is not a function`, không tìm thấy `askParam.js`).

- [ ] **Step 3: Làm cho test qua, rồi nối vào giao diện**

- `nav.js`: `pathGate`; `Shell.js` gọi `pathGate(path, roles, kc.authenticated)` thay `isHiddenPath`. Màn chặn là một `<section aria-labelledby="h-gate">` với `<h2>` và một câu:
  - `login`: "Trang này dành cho {who}. Đăng nhập để mở." và nút Primary "Đăng nhập" gọi `login(path)` (Keycloak đưa về đúng trang).
  - `role`: "Tài khoản của bạn không có vai {who} nên không mở được trang này." và `<Link href="/">Về trang chủ</Link>`.
- Trang Hỏi đáp: khi mở, `readAskParam(location.search)`; có câu thì xoá `hoi` khỏi địa chỉ bằng `history.replaceState(history.state, '', …)` (như `withoutElderlyParam`) rồi hỏi đúng một lần qua hàm gửi có sẵn của trang. Ở chế độ người cao tuổi, truyền câu cho `AskFlow` làm giá trị đầu của ô gõ, không tự hỏi.

- [ ] **Step 4: Chạy test, thấy qua**

Run: `cd app && npm test 2>&1 | grep -E "# (pass|fail)" && npm run lint`
Expected: chỉ còn 7 test hỏng sẵn; lint sạch.

- [ ] **Step 5: Commit**

```bash
git add -A app/web
git commit -m "feat: invite sign-in on role pages and take a question from ?hoi="
```

### Task 3: Logic dữ liệu của cổng (D26, D33, D34, D38–D40, D42)

**Files:**
- Create: `app/web/lib/portal.js`, `app/web/lib/portal.test.js`

**Interfaces:**
- Consumes: `durationText(iso)` của `lib/helpers.js`; `inForce`-kiểu so sánh chuỗi ngày `YYYY-MM-DD`.
- Produces (tất cả thuần, không chạm DOM hay mạng):
  - `catalogPackages(json): Package[]` — `json?.['dcat:dataset']` lọc mục có `dcterms:identifier` và `x:effectiveFrom`; không phải mảng thì `[]`. `Package = { code, name, version, effectiveFrom, sha256, publisherId, legislation }` đọc từ `dcterms:identifier`, `dcterms:title`, `dcat:version`, `x:effectiveFrom`, `x:sha256`, `x:publisherId`, `x:legislation`.
  - `newestPackages(pkgs, day: string, n = 1): Package[]` — chỉ gói có `effectiveFrom <= day`, giảm dần theo `effectiveFrom`, hòa thì theo `code`.
  - `journeyStations(pkg: Package | null, { publisher: string | null, services: object[] | null, wardCount: number | null }): Station[]` — đúng 5 trạm theo thứ tự `nguon`, `xuong`, `ky-so`, `kho`, `xa-phuong`; `Station = { id, name, lines: string[], seal: boolean }`. Tên trạm: "Nguồn quốc gia", "Xưởng của Sở", "Ký số", "Kho thủ tục", "Xã, phường cài được". Có gói: `nguon.lines = [pkg.name, điều luật đầu tiên của legislation (tên, hoặc id khi không có tên)]`; `xuong.lines = [publisher, durationText(processingTime)]` (bỏ dòng thời hạn khi `services` không có `code` này); `ky-so.lines = ['Ký bởi ' + publisher, sha256 12 ký tự đầu + '…']`, `seal: true`; `kho.lines = ['Hiệu lực từ ' + dd/mm/yyyy]`; `xa-phuong.lines = [wardCount + ' xã, phường']` khi `wardCount` là số > 0. `pkg === null`: mọi `lines` rỗng, `seal: false`. Dòng thiếu dữ liệu bị bỏ, không có dòng rỗng.
  - `appFigures({ services, packages, evidence }): { procedures?: number, packages?: number, sources?: number }` — mỗi khóa chỉ có khi nguồn của nó đọc được (`services` là mảng; `packages` là mảng lấy từ danh mục đọc được; `evidence?.evidence?.documents` là mảng). Danh mục đọc được nhưng rỗng thì `packages: 0` vẫn đúng, vì số 0 đó là thật.
  - `statusView(status): null | { services: { id, name, state }[], sources: { kind: 'rows', rows } | { kind: 'none' } | { kind: 'unread' } }` — `status` không đọc được thì `null`; `sources === null` thì `unread`; mảng rỗng thì `none`.
  - `JOURNEY_KEY = 'vnegov.journeyPlayed'`; `journeyPlayed(storage = globalThis.sessionStorage): boolean`, `markJourneyPlayed(storage)`; lưu trữ bị chặn thì `false` và không ném lỗi (giống `isElderly`).

- [ ] **Step 1: Viết test hỏng**

Một test cho mỗi hàm, với dữ liệu lấy từ dạng thật ở `app/server/ld.js:126-144` và `app/server/status.js:84-98`. Các khẳng định bắt buộc:

```js
test('the newest package is the latest in force on the day viewed, never a future one', () => {
  const pkgs = [pkg('2.000815', '2026-07-01'), pkg('1.000894', '2026-09-01'), pkg('1.001193', '2027-01-01')]
  assert.deepEqual(newestPackages(pkgs, '2026-11-10').map((p) => p.code), ['1.000894'])
  assert.deepEqual(newestPackages(pkgs, '2026-11-10', 3).map((p) => p.code), ['1.000894', '2.000815'])
  assert.deepEqual(newestPackages(pkgs, '2026-01-01'), [])
  assert.deepEqual(catalogPackages({ 'dcat:dataset': [] }), [])
  assert.deepEqual(catalogPackages(null), [])
})

test('with no package the journey tells the story without details or seal', () => {
  const s = journeyStations(null, { publisher: null, services: null, wardCount: null })
  assert.deepEqual(s.map((x) => x.id), ['nguon', 'xuong', 'ky-so', 'kho', 'xa-phuong'])
  assert.ok(s.every((x) => x.lines.length === 0 && !x.seal))
})

test('a figure that cannot be read is absent, a real zero stays', () => {
  assert.deepEqual(appFigures({ services: null, packages: null, evidence: null }), {})
  assert.deepEqual(appFigures({ services: [], packages: [], evidence: { evidence: { documents: [{}, {}] } } }), { procedures: 0, packages: 0, sources: 2 })
})

test('federation that cannot be read differs from federation not enabled', () => {
  assert.equal(statusView(null), null)
  assert.equal(statusView({ services: [], sources: null }).sources.kind, 'unread')
  assert.equal(statusView({ services: [], sources: [] }).sources.kind, 'none')
})
```

Thêm test cho `journeyStations` có gói (đủ 5 trạm, `ky-so.seal === true`, dòng Xưởng không có thời hạn khi `services` không chứa mã gói) và cho `journeyPlayed` với lưu trữ ném lỗi.

- [ ] **Step 2: Chạy test, thấy hỏng**

Run: `cd app && node --test web/lib/portal.test.js`
Expected: FAIL, không tìm thấy `portal.js`.

- [ ] **Step 3: Viết `lib/portal.js` theo Interfaces**

- [ ] **Step 4: Chạy test, thấy qua**

Run: `cd app && node --test web/lib/portal.test.js && npm run lint`
Expected: PASS, lint sạch. Thêm `portal.test.js` không cần sửa `package.json` (mẫu `web/lib/*.test.js` đã bao).

- [ ] **Step 5: Commit**

```bash
git add app/web/lib/portal.js app/web/lib/portal.test.js
git commit -m "feat: derive the portal's journey, figures and status from public data"
```

### Task 4: Hero, dải hành trình và con dấu (D25, D26, D38, D41, D42)

**Files:**
- Create: `app/web/app/portal.css` (một khối `@layer screens { … }`), import trong `app/web/app/layout.js` sau `shell.css`
- Create: `app/web/components/ui/Seal.js`, `app/web/components/portal/Journey.js`
- Modify: `app/web/app/(main)/page.js`, `app/web/lib/styles.test.js`

**Interfaces:**
- Consumes: `catalogPackages`, `newestPackages`, `journeyStations`, `journeyPlayed`, `markJourneyPlayed` (Task 3); `wardDots`, `DOT_MS` (`lib/wardMap.js`); `useViewDay`, `todayVN` (`lib/asOf.js`, `lib/useViewDay.js`); `publicApi`.
- Produces: `<Seal size={56|132|176} />` (SVG theo D13 và DESIGN.md "Seal": vòng ngoài dày, vòng trong mảnh, chữ "CHỮ KÝ SỐ HỢP LỆ" và "VNeGov" trên vòng bằng `<textPath>`, dấu tích ở giữa, màu `currentColor` để CSS đặt `--brand-500`; `role="img"` và `aria-label="Chữ ký số hợp lệ"`). `<Journey pkg stations areas wardCount />`. Trang `/` tải một lần `/public/instance`, `/public/services`, `/public/areas`, `/packages/catalog.jsonld` (song song, mỗi lời gọi lỗi thì giá trị là `null`) và chuyển xuống các phần.

- [ ] **Step 1: Viết test hỏng cho CSS**

`styles.test.js`: đọc `portal.css`; thêm nó vào vòng lặp của test "new stylesheets style no class or id that legacy.css styles…", và thêm:

```js
test('portal.css is one @layer screens block with no literal color, radius or shadow', () => {
  assert.match(portal, /^@layer screens \{/m)
  const body = strip(portal)
  assert.doesNotMatch(body, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  assert.doesNotMatch(body, /border-radius:\s*\d/)
  assert.doesNotMatch(body, /box-shadow:\s*\d/)
})
```

Run: `cd app && node --test web/lib/styles.test.js` — Expected: FAIL (tệp chưa có).

- [ ] **Step 2: Hero**

`<section className="portal-hero">` theo DESIGN.md "Overview hero": thẻ "Phần mềm nguồn mở cho chính quyền hai cấp", Display "Mỗi thủ tục là một gói ứng dụng có chữ ký số", lede tối đa 20 chữ (người làm viết, trong khuôn mockup), nút Primary "Hỏi về thủ tục" (`/hoi-dap`, icon `ChatCircleText`) và Secondary "Xem các thủ tục" (`/thu-tuc`, icon `FilePlus`). Một hàng từ 1024px, một cột dưới.

- [ ] **Step 3: Dải hành trình**

`Journey` vẽ theo DESIGN.md "Journey strip": `.card` toàn chiều rộng, đầu dải "Hành trình của gói mới nhất" + mã (mono) + chip bản + nút Ghost "Xem lại"; danh sách có thứ tự 5 trạm nối bằng đường ray; trạm Ký số thay nút bằng `<Seal size={56} />` khi `seal`; trạm cuối rộng hơn, chứa SVG `.journey-map` vẽ từ `wardDots(areas, { width: 200 })` (chấm `r=2`, `--d` là độ trễ) và số xã, phường; chân dải: câu "Tỉnh khác cài được gói này qua liên thông, sau khi kiểm chữ ký." và liên kết "Kiểm chữ ký gói" tới `/kho`; Caption ghi nguồn (`/packages/catalog.jsonld`, `/public/areas`). Dưới 1024px: danh sách dọc, ray dọc, bản đồ dưới trạm cuối. Gói `null`: trạm không có dòng chi tiết, không con dấu, không liên kết kiểm chữ ký.

Chuyển động (DESIGN.md mục 7): `data-play` trên gốc khi chạy. Trạm sáng lần lượt mỗi 520ms (`--i` × 520ms), nút phóng 1.06 bằng `--ease-spring`, ray `--primary` lớn dần 500ms, con dấu `stamp` 450ms, rồi chấm sáng như Xưởng, ô cuối sang cặp success. Chạy khi `!journeyPlayed()`, sau đó `markJourneyPlayed()`; "Xem lại" bỏ rồi đặt lại `data-play` (một frame giữa). Trạng thái nghỉ (không `data-play`) chính là trạng thái cuối, nên giảm chuyển động chỉ cần `@media (prefers-reduced-motion: reduce) { .journey[data-play] * { animation: none } }`. Một dòng `role="status"` ẩn đọc tóm tắt khi chạy xong.

- [ ] **Step 4: Chạy test và dựng**

Run: `cd app && npm test 2>&1 | grep -E "# (pass|fail)" && npm run lint && npm run build`
Expected: chỉ 7 test hỏng sẵn; lint sạch; build xuất `out/index.html` và `out/hoi-dap.html`.

- [ ] **Step 5: Commit**

```bash
git add -A app/web
git commit -m "feat: open the portal with a hero and the journey of the newest package"
```

### Task 5: Bento ứng dụng (D32, D33, D36, D37, D39, D40)

**Files:**
- Create: `app/web/components/portal/Apps.js`
- Modify: `app/web/app/(main)/page.js`, `app/web/app/portal.css`, `app/web/components/shell/icons.js` (icon mới của ô, nếu thiếu)

**Interfaces:**
- Consumes: `appFigures`, `newestPackages` (Task 3); `MAX_QUESTION` (Task 2); `api('/api/law-updates')`, `kc` (`lib/api.js`); `DESIGNER_ROLES` qua `SO_ROLE`, `BO_ROLE` (`lib/roles.js`); `onIdle` cùng kiểu với `components/Character.js:26`.
- Produces: `<Apps services packages areas />`, section có Section title "Ứng dụng của VNeGov".

- [ ] **Step 1: Ba hàng ô theo DESIGN.md "App bento"**

Đúng 11 ô, không ô trống. Hàng, ô, chip vai, nội dung:
- **Người dân:** Hỏi đáp thủ tục (rộng 2, "Công khai", form gõ được: ô nhập có nhãn, `maxLength={MAX_QUESTION}`, nút Primary "Hỏi", gửi bằng `router.push('/hoi-dap?hoi=' + encodeURIComponent(câu))`, rỗng thì không gửi); Thủ tục ("Công khai", số `procedures`); Hồ sơ của tôi ("Đăng nhập", một dòng về tài khoản khách).
- **Cán bộ xã, Sở và Bộ:** Xưởng thủ tục (2×2, "Sở", ba gói `newestPackages(pkgs, day, 3)` dạng Package list: mã mono, tên, chip bản; rỗng thì câu "Chưa có gói nào trong danh mục." và liên kết "Mở Xưởng"); Hàng đợi hồ sơ ("Cán bộ xã", không số); Kho thủ tục ("Sở, Bộ", số `packages` gói đã ký); Cập nhật luật (rộng 2, "Sở, Bộ", dòng cố định "Đối chiếu thủ tục khi luật thay đổi, ký lại gói."; chỉ khi tài khoản có `SO_ROLE` hoặc `BO_ROLE`, sau khi trang đã vẽ, gọi `/api/law-updates` và hiện ghi chú cặp warning khi có luật hiệu lực sau ngày đang xem; lỗi thì không hiện gì). Đọc `app/web/app/(main)/cap-nhat-luat/page.js` và `lib/lawUpdates.js` để lấy đúng trường ngày hiệu lực.
- **Minh bạch và kỹ thuật:** Kiểm giấy ký số (`/v`, "Công khai"); Nguồn dữ liệu (`/nguon`, "Công khai", "{sources} văn bản nguồn đã kiểm sha256", `/public/evidence` tải trong `onIdle` sau lần vẽ đầu); Đồ thị liên kết (`/do-thi`, "Công khai", một dòng "Phường, thủ tục và điều luật nối với nhau, tải được dạng JSON-LD.", không số); Cho nhà phát triển ("Kỹ thuật", danh sách liên kết: `/packages/catalog.jsonld`, `https://github.com/ttadev24/VNeGov`, tài liệu kiến trúc và ADR trên GitHub, bảng tài khoản Keycloak `${KEYCLOAK_PUBLIC_URL}/realms/vnegov/account` đọc từ cấu hình `kc` có sẵn). Không liên kết OpenBao, Flowable, cơ sở dữ liệu, kho tệp.

Cả ô là liên kết (stretched link trên Card title); form hỏi và danh sách liên kết nằm trên lớp liên kết đó. Ô cần vai trỏ thẳng tới trang của nó; cổng vai của Task 2 lo phần đăng nhập. Lưới 4 cột, 2 cột dưới 1024px, 1 cột dưới 720px; nhãn hàng ở cột trái 180px, xếp lên trên dưới 1024px.

- [ ] **Step 2: Chạy test và dựng**

Run: `cd app && npm test 2>&1 | grep -E "# (pass|fail)" && npm run lint && npm run build`
Expected: chỉ 7 test hỏng sẵn; lint sạch; build thành công.

- [ ] **Step 3: Commit**

```bash
git add -A app/web
git commit -m "feat: list every VNeGov app on the portal with live figures"
```

### Task 6: Hệ thống đang chạy (D34)

**Files:**
- Create: `app/web/components/portal/SystemStatus.js`
- Modify: `app/web/app/(main)/page.js`, `app/web/app/portal.css`

**Interfaces:**
- Consumes: `statusView` (Task 3), `startPolling(run, 30_000)` (`lib/polling.js`), `publicApi('/status')`, `/public/instance` đã tải ở Task 4 (cho tên tỉnh).

- [ ] **Step 1: Vẽ theo DESIGN.md "System status"**

Section title "Hệ thống đang chạy", Caption "Đọc từ /public/status, làm mới mỗi 30 giây." Hai `.card`: "Dịch vụ của {place}" (một hàng mỗi dịch vụ: icon, tên, chữ trạng thái "Đang chạy" `--success-700` / "Không bật" `--ink-500` / "Ngừng" `--brand-600`, luôn kèm icon) và "Liên thông" (hàng: mã nhà phát hành trên đĩa `--ink-900`, tên, giờ đọc danh mục dạng `HH:mm dd/mm`, "Đã kiểm chữ ký" hoặc "Chưa ký", "Đọc được" hoặc "Không đọc được"; `none` thì "Instance này chưa bật nguồn liên thông nào."; `unread` thì "Chưa đọc được trạng thái liên thông."). Đang tải: hàng skeleton đúng hình. `statusView` trả `null`: cả phần chỉ có câu "Chưa đọc được trạng thái hệ thống." Dừng thăm dò khi rời trang (trả `stop` trong cleanup của `useEffect`). Thay đổi trạng thái không là live region (tránh đọc lại mỗi 30 giây).

- [ ] **Step 2: Chạy test và dựng**

Run: `cd app && npm test 2>&1 | grep -E "# (pass|fail)" && npm run lint && npm run build`
Expected: như Task 5.

- [ ] **Step 3: Commit**

```bash
git add -A app/web
git commit -m "feat: show the running services and federated sources on the portal"
```

### Task 7: Tài liệu, kiểm trên stack thật và rà giao diện

**Files:**
- Modify: `README.md` (dòng 235 "hỏi đáp (trang chủ)" thành "cổng tổng quan (trang chủ), hỏi đáp ở `/hoi-dap`…"; dòng 251 thêm rằng `/?cao-tuoi=1` chuyển sang `/hoi-dap?cao-tuoi=1`; mục giới thiệu cổng), `docs/architecture.md` (đoạn web: trang `/` là cổng, `/hoi-dap`, tuyến 302), `CHANGELOG.md` (`[Unreleased]` → Added/Changed)
- Modify: mọi chỗ khác trỏ `/` với nghĩa Hỏi đáp, tìm bằng `grep -rn "Hỏi đáp\|hỏi đáp" README.md docs/guides docs/demo docs/spec CONTRIBUTING.md scripts` và đọc từng kết quả; tài liệu thiết kế cũ có ngày (`docs/design/2026-11-0*`) giữ nguyên vì là bản ghi lịch sử

- [ ] **Step 1: Sửa tài liệu và CHANGELOG** theo danh sách trên.

- [ ] **Step 2: Dựng và mở trên stack thật**

Run: `docker compose up -d --build app`, rồi mở `http://localhost:8000/` bằng Playwright ở 390, 1024 và 1440px.
Kiểm: không cuộn ngang; Tab đi hết hero → dải → bento → trạng thái, focus không bị che; `/?cao-tuoi=1` về `/hoi-dap`; bật chế độ cao tuổi rồi mở `/` thì về `/hoi-dap`; ô hỏi đưa câu sang `/hoi-dap` và câu trả lời hiện; chưa đăng nhập mở `/thiet-ke` thấy lời mời đăng nhập; giả lập `prefers-reduced-motion: reduce` thì dải hiện trạng thái cuối ngay; tải lại trong cùng phiên thì dải không chạy lại, "Xem lại" vẫn chạy.
Danh mục máy dev đang trống: kiểm bản không gói trước, rồi xuất bản một gói ở Xưởng (`/thiet-ke`, tài khoản Sở theo README) để kiểm bản có con dấu. Keycloak từ chối mật khẩu thì ghi lại trong PR và chỉ kiểm bản không gói.

- [ ] **Step 3: Rà theo checklist**

Chạy skill `design:accessibility-review` trên cổng, rồi checklist DESIGN.md mục 13 từng ô; tìm gạch dài trong chữ hiển thị mới bằng `grep -rn "[—–]" app/web/components/portal app/web/app/\(main\)/page.js app/web/components/ui`. Sửa những gì hỏng.

- [ ] **Step 4: Kiểm toàn bộ trước khi đẩy**

Run: `cd app && npm test && npm run lint`, `uvx reuse lint`, `./scripts/smoke.sh`, `./scripts/e2e.sh`.
Expected: chỉ 7 test hỏng sẵn trên macOS (font Noto); `reuse` trên máy báo 7 tệp docs cũ là lỗi có sẵn, CI là chuẩn; smoke/e2e có thể dừng ở bước Keycloak, ghi rõ trong PR.

- [ ] **Step 5: Commit, mở issue nén phản hồi, đẩy và mở PR**

```bash
git add README.md CHANGELOG.md docs
git commit -m "docs: describe the portal at / and the Q&A move to /hoi-dap"
gh issue create --title "Nén phản hồi của máy chủ app (gzip/brotli)" --body "…"   # D39: /public/evidence 272 KB, /id/graph.jsonld 397 KB không nén
git push -u origin feat/trang-tong-quan
gh pr create --title "feat: M11 PR 2/7, the portal at / and Q&A at /hoi-dap" --body "…"
```

Thân PR: phạm vi, D-số đã làm, cách kiểm, ảnh chụp 390/1440, các lỗi có sẵn (7 test macOS, Keycloak trên máy dev), liên kết issue nén phản hồi. Người dùng tự merge.
