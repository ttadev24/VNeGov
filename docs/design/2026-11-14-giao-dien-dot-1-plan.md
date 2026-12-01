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

# Giao diện đợt 1: thành phần dùng chung. Kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đưa các thành phần dùng chung của web (khung, nút, thẻ, chip, chip căn cứ, trạng thái, tiêu đề, thanh nút chính, chuyển động) về đúng `DESIGN.md`, để đợt 2 và 3 chỉ còn sửa từng trang.

**Architecture:** CSS thuần theo token (`app/web/app/tokens.css`, `components.css`, `shell.css`, `screens/*.css`), component React trong `app/web/components/`, hàm thuần trong `app/web/lib/` có test `node:test`. Luật kiểu được ghim bằng `app/web/lib/styles.test.js` (đọc CSS dạng chuỗi); hành vi trên trình duyệt được ghim bằng Playwright trong `e2e/`.

**Tech Stack:** Next.js (static export), CSS layers, `@phosphor-icons/react`, Fastify (một tuyến đọc mới), `node:test`, Playwright.

**Spec:** `docs/design/2026-11-14-giao-dien-cac-trang-design.md` (mục 5 quyết định 1–17, mục 6 đợt 1). Audit: `.superpowers/design-audit/audit.md` (file:dòng cho từng lỗi).

Đợt 2 (trang người dân) và đợt 3 (trang Sở) có kế hoạch riêng, viết sau khi đợt 1 vào `main`, vì chúng dùng tên component của đợt này.

## Global Constraints

- `DESIGN.md` là luật; đổi thiết kế thì sửa `DESIGN.md` trước, code sau; chạy checklist `DESIGN.md` mục 8 trước khi xong.
- Thang chữ chỉ 12, 13, 14, 15, 17, 20, 24, 34, 52 px; lưới 4px; breakpoint chỉ 640px và 1024px.
- Một màu nhấn `--accent`, chỉ cho hành động và lỗi; không gradient, không emoji, không gạch ngang dài (— hoặc –) trong chữ hiển thị; icon chỉ từ `@phosphor-icons/react`.
- Bo góc chỉ qua token: nút `--r-sm`, thẻ `--r`, chip `--pill`; component không tự viết số bo góc, màu hay bóng (styles.test đã kiểm).
- Đích chạm tối thiểu 44px (64px ở Chữ lớn); vòng focus thấy rõ; tương phản AA ở cả sáng và tối.
- Chuyển động chỉ `transform`/`opacity`, token `--fast` 100ms, `--base` 150ms, `--reveal` 450ms, `--ease`, `--ease-spring`; tắt hết khi `prefers-reduced-motion: reduce`.
- Không thêm thư viện; không đổi đường dẫn; không đổi nhãn điều hướng (trừ chữ ngắn "Theo dõi" ở thanh dưới); không đổi API (trừ tuyến đọc mới `GET /public/laws` ở Task 5, chỉ thêm).
- Giao diện không ghi tên mô hình đang trả lời.
- Tệp mới có header giấy phép đầy đủ (CLAUDE.md mục 2); không mô tả tệp sau header.
- Trước mỗi commit: `cd app && npm test && npm run lint`; trước PR thêm `npm run build`, `uvx reuse lint`, `scripts/smoke.sh`, `scripts/e2e.sh`, `scripts/e2e-browser.sh`. Commit `<type>: <description>`, tác giả `ttadev24 <tta24.dev@gmail.com>`, không amend, không reset khi nhiều người cùng làm trên một cây.
- Mỗi thay đổi người dùng thấy có một dòng tiếng Việt trong `CHANGELOG.md` mục `[Unreleased]`.

## Review Focus

1. Điện thoại 320px với nhãn dài ("Cán bộ Sở", "Chữ lớn"): thanh trên vẫn một dòng, không tràn ngang. Task 2 có ca 320px trong test Playwright.
2. Đã chọn một ngày khác hôm nay rồi mở `/id/law/…` hay `/phieu`: dải "Đang xem như ngày…" hiện, "Về hôm nay" xoá ngày và dải biến mất. Task 2 có test.
3. Chữ lớn cộng thanh nút dính đáy cộng thanh dưới cộng `safe-area`: nút chính không bị thanh dưới che ở 360×740. Task 8 có test đo vị trí.
4. Chế độ tối cho thành phần mới (dải ngày, khối lỗi, khung chờ, thanh nút): chỉ dùng token có bản tối; styles.test kiểm "mọi `var()` đều có định nghĩa", Task 6 và 8 chụp ở tối.
5. `prefers-reduced-motion: reduce`: không còn chuyển động hay nhấp nháy nào. Task 10 có test CSS và test Playwright với `reducedMotion: 'reduce'`.

---

### Task 1: Ghi quyết định vào DESIGN.md

**Files:**
- Modify: `DESIGN.md` (mục 3 Tokens, 4 Layout, 5 Components, 6 States), `CHANGELOG.md`

- [ ] **Step 1:** Ghi vào `DESIGN.md` các quyết định 1–17 của spec mục 5, đúng chỗ:
  - §4 Shell: thanh trên một dòng 64px ở mọi khổ (logo, "Chữ lớn" luôn có nhãn chữ, "Cán bộ Sở"); "Xem như ngày" không nằm trên thanh trên công khai; thanh dưới một dòng, mục "Theo dõi câu hỏi" hiện "Theo dõi".
  - §5 thêm **As-of banner** (`.asof-banner`): dải dưới thanh trên khi ngày đang xem khác hôm nay, chữ "Đang xem như ngày dd/mm/yyyy", nút `.btn-ghost` "Về hôm nay", nền `--info-soft`, chữ `--info`.
  - §5 thêm **Action bar** (`.action-bar`): thanh nút chính dính đáy, nền `--surface`, viền trên `--line`, đệm 12px, nằm trên thanh dưới và `env(safe-area-inset-bottom)`; trên điện thoại cho phiếu và câu trả lời ở Chữ lớn; ở mọi khổ cho màn soạn và màn soạn lại tri thức.
  - §5 Button: nút gửi của ô nhập có chữ "Hỏi" và là nút phụ; nút gửi của "Hoặc gõ câu trả lời" có chữ "Gửi"; trong khung chat chỉ câu trả lời mới nhất có "Lập phiếu chuẩn bị" là nút chính, câu cũ hơn nút đó là nút phụ; một hành động một tên: "Lập phiếu chuẩn bị".
  - §5 Citation chip: nhãn người đọc ("NĐ 123/2015, Điều 22", "Luật Hộ tịch 2014, Điều 18"), không bao giờ là mã slug.
  - §5 Queue card: vạch 3px cho việc của mình; thẻ đang chọn nền `--surface-2` viền `--ink-3`.
  - §1/§5: màu dữ liệu biểu đồ `--ink-2`, `--ink-3`; trạng thái "đang xử lý" dùng `--info`.
  - §5 thêm **Motion**: bốn chỗ dùng chuyển động (tin trả lời mới, nhóm thu gọn, nút khi bấm, khung chờ) với token tương ứng.
  - §3 Tokens: bỏ `--radius-sm`, `--radius-card`, `--radius-hero` khỏi khối `:root` (Task 4 bỏ ở `tokens.css`).
  - §7 Chữ lớn: có thêm ở `/nguon`, `/do-thi`, `/id/*` ở dạng cỡ chữ 20px, nút 64px (không chia màn).
- [ ] **Step 2:** Không có gạch ngang dài trong chữ ví dụ mới; chạy `cd app && npm test` (styles.test so khối token với `tokens.css`: ca "holds the :root block … word for word" sẽ hỏng tới Task 4; ghi rõ trong commit).
- [ ] **Step 3:** Commit `docs: record the page redesign decisions in DESIGN.md`.

### Task 2: Khung người dân một dòng và dải "Xem như ngày"

**Files:**
- Modify: `app/web/components/shell/PublicShell.js`, `app/web/app/shell.css`, `app/web/components/AsOfControl.js`, `app/web/lib/nav.js` + test, `app/web/lib/largeText.js` + test, `app/web/app/(main)/hoi-dap/page.js` (đặt `AsOfControl`), `app/web/lib/styles.test.js`
- Create: `app/web/components/shell/AsOfBanner.js`, `e2e/khung.spec.mjs`

**Interfaces:**
- Consumes: `useViewDay()` (`lib/useViewDay.js`), ngày lưu trong `lib/viewDay.js` (đọc file để biết hàm đặt/xoá ngày).
- Produces: `PUBLIC_NAV[i].short?: string` (chỉ mục `/theo-doi` có `short: 'Theo dõi'`); `<AsOfBanner />` (không prop); `LARGE_PATHS` có thêm `'/nguon'`, `'/do-thi'`; `bigTextPath(path)` đúng cho `path.startsWith('/id/')`.

- [ ] **Step 1: Test hỏng.**
  - `nav.test.js`: `PUBLIC_NAV.find((n) => n.href === '/theo-doi').short === 'Theo dõi'`; mục khác không có `short`.
  - `largeText.test.js`: `bigTextPath('/nguon')`, `bigTextPath('/do-thi')`, `bigTextPath('/id/law/nd-123-2015')` là `true`; `bigTextPath('/so/duyet')` là `false`.
  - `styles.test.js`: quy tắc `.public-top` (hoặc tên lớp thanh trên hiện có) không có `flex-wrap: wrap`; `.head-item` không có `outline: none`; không còn `display: none` cho nhãn "Chữ lớn" dưới 640px.
  - `e2e/khung.spec.mjs` (desktop và phone): ở 360×740 và 320×640, `/`, `/hoi-dap`, `/thu-tuc`, `/phieu?…` (dùng một mã phiếu tạo trong test như `phieu.spec.mjs`): thanh trên cao ≤ 64px, thanh dưới cao ≤ 60px, `document.documentElement.scrollWidth <= innerWidth`; nút "Chữ lớn" có chữ "Chữ lớn" nhìn thấy; chọn một ngày ở `/hoi-dap` rồi mở `/id/law/nd-123-2015`: thấy `Đang xem như ngày`, bấm "Về hôm nay" thì dải biến mất và `localStorage` không còn ngày.
- [ ] **Step 2:** Chạy `cd app && npm test` → FAIL ở các ca trên; e2e chạy ở bước kiểm của đợt.
- [ ] **Step 3:** Sửa `PublicShell.js`/`shell.css`: bỏ `AsOfControl` khỏi thanh trên công khai, giữ một hàng 64px, chữ thanh trên theo thang (brand 17, menu 15, nhãn thanh dưới 12); focus của `.head-item` dùng vòng `:focus-visible` chung; thanh dưới dùng `short ?? label` làm chữ hiện, `label` làm `aria-label`. `AsOfControl` đặt trong `/hoi-dap` (trên danh sách tin, cạnh tiêu đề). `AsOfBanner` đọc ngày đang xem, không hiện gì khi là hôm nay, render trong `PublicShell` ngay dưới thanh trên. Sửa `scroll-padding-top` theo chiều cao mới. Khu Sở (`SoShell`) giữ `so-bar`.
- [ ] **Step 4:** `npm test` đạt; `npm run build` đạt.
- [ ] **Step 5:** Dòng CHANGELOG; commit `feat: keep the public bar on one row and show the viewed day as a banner`.

### Task 3: Một hệ nút

**Files:**
- Modify: `app/web/app/components.css`, `app/web/app/screens/citizen.css`, `app/web/app/screens/large.css`, `app/web/lib/styles.test.js`, và mọi tệp JS đang dùng lớp nút cũ (`grep -rn "className=\"\(primary\|secondary\|link\|ghost\)" app/web/app app/web/components`; audit liệt kê: `theo-doi`, `do-thi`, `nguon`, `id`, `components/large/Step.js`, `ReadAloud.js`, `thiet-ke/*`, `truy-cap-mcp`, `so/dieu-hanh`, `LawChangeCard.js`, `Kpi.js`, `ReturnDialog.js`)

**Interfaces:**
- Produces: các lớp nút duy nhất `.btn`, `.btn-primary`, `.btn-ghost`, `.btn-danger`, `.btn-sm` (chỉ khu Sở, vẫn ≥ 44px chiều cao, chữ 15px).

- [ ] **Step 1: Test hỏng** trong `styles.test.js`:
  - `.btn` có `min-height: 44px`, `border-radius: var(--r-sm)`, `font: 600 15px…`; `.btn-danger` có `border-color: var(--accent)` và không có `background: var(--accent)`; không còn `.btn-success`.
  - Không tệp CSS nào định nghĩa `.primary`, `.secondary`, `.link` hay `.ghost` như lớp nút; không tệp JS nào dưới `app/web/app` và `app/web/components` dùng `className` chứa đúng các từ đó như một lớp (viết regex tách theo khoảng trắng).
  - `.large-text .btn` có `min-height: 64px` và bo góc `--r-sm` (không `--r`).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Sửa CSS theo DESIGN §5 Button (secondary: viền `--line-2`, nền `--surface`; ghost: không viền); chuyển mọi chỗ dùng sang `.btn …`; nút xoá ở Xưởng và Truy cập AI thành `.btn btn-danger`. Không đổi chữ trên nút (trừ Task 11).
- [ ] **Step 4:** `npm test`, `npm run lint`, `npm run build` đạt.
- [ ] **Step 5:** CHANGELOG; commit `feat: draw every button with the one button style of DESIGN.md`.

### Task 4: Thẻ, chip và bo góc

**Files:**
- Modify: `app/web/app/tokens.css`, `app/web/app/components.css`, `app/web/app/screens/{citizen,ask,checklist,paper,large,so,xuong,portal}.css`, `app/web/lib/styles.test.js`

- [ ] **Step 1: Test hỏng:** `.card` có `border-radius: var(--r)` và không có `box-shadow`; `.chip` có `font: 600 13px…` và `border-radius: var(--pill)`; `tokens.css` không còn `--radius-sm`, `--radius-card`, `--radius-hero`; các tông chip (`[data-tone=…]` hay tên hiện có) chỉ được định nghĩa ở `components.css` (không ở `ask.css`, `checklist.css`, `paper.css`, `large.css`). Ca "holds the :root block … word for word" của Task 1 đạt lại.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Sửa token và mọi chỗ dùng token cũ sang `--r-sm`/`--r`/`--r-lg`/`--pill`; gộp tông chip vào `components.css`; `.sheet` và các khối 20px không phải lớp nổi thì dùng `--r`, bỏ bóng.
- [ ] **Step 4:** `npm test`, `npm run build` đạt.
- [ ] **Step 5:** Commit `refactor: use one radius scale and one chip style`.

### Task 5: Chip căn cứ dễ đọc

**Files:**
- Modify: `app/server/routes/public.js` + `app/server/routes/public.test.js`, `app/server/assistant.js` (xuất `lawLabel`), `app/web/lib/checklistView.js` + test, `app/web/components/checklist/ChecklistAside.js`, `app/web/components/checklist/ChecklistItems.js`, các chỗ hiện căn cứ ở `/thu-tuc` (quy tắc), `/so/tri-thuc` (`Knowledge.js`), thẻ luật ở Điều hành (`LawChangeCard.js`), `components/so/CiteAdder.js`, `README.md` (bảng tuyến công khai nếu có), `docs/architecture.md` (nếu liệt kê tuyến)
- Create: `app/web/components/ui/CiteLink.js`, `app/web/lib/useLawLabels.js`

**Interfaces:**
- Produces:
  - Server: `GET /public/laws` → `200 [{ slug: string, label: string }]` (mọi luật đã nạp; `label` từ `lawLabel(law, slug)`, ví dụ `"Nghị định 123/2015/NĐ-CP"` hay `"Luật Hộ tịch 2014"`), cache 60 giây như các tuyến công khai khác, rate limit 60/phút.
  - Web: `citeLabel(slug: string, labels?: Map<string,string>) -> string`: có `labels.get(lawSlug)` thì `"<label>, Điều N"` (hoặc `", Phụ lục"`); không có thì dạng ngắn từ slug cho nghị định/thông tư/nghị quyết (`nd-123-2015` → `"NĐ 123/2015"`, `tt-04-2020-btp` → `"TT 04/2020"`, `nq-…` → `"NQ …"`), còn lại là slug giữ nguyên (không bao giờ viết hoa slug).
  - `useLawLabels() -> Map<string,string>` (tải một lần mỗi phiên, lỗi thì ghi console và trả Map rỗng).
  - `<CiteLink slug labels />`: `<Link className="cite" href={citeHref(slug)} prefetch={false}>{citeLabel(slug, labels)}</Link>`, cao ≥ 44px.

- [ ] **Step 1: Test hỏng:**
  - Server: `GET /public/laws` trả mảng có `{ slug: 'luat-ho-tich-2014', label: 'Luật Hộ tịch 2014' }` với dữ liệu thử của test hiện có (xem cách `public.test.js` dựng `deps`); không có luật thì `[]`.
  - Web: `citeLabel('nd-123-2015/dieu-22')` → `'NĐ 123/2015, Điều 22'`; `citeLabel('luat-ho-tich-2014/dieu-18', new Map([['luat-ho-tich-2014','Luật Hộ tịch 2014']]))` → `'Luật Hộ tịch 2014, Điều 18'`; `citeLabel('tt-04-2020-btp/phu-luc')` → `'TT 04/2020, Phụ lục'`; kết quả không bao giờ chứa `'ND-'`.
  - `styles.test.js`: `.cite` có `min-height: 44px` (hoặc vùng chạm `::after` đủ 44px, như ở `ask.css`).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Thêm tuyến; đổi mọi chỗ hiện căn cứ dạng slug sang `CiteLink`; `CiteAdder.js` bỏ gạch ngang ngắn trong nhãn.
- [ ] **Step 4:** `npm test`, `npm run lint` đạt.
- [ ] **Step 5:** CHANGELOG; commit `feat: name every cited article as a person reads it`.

### Task 6: Bộ trạng thái tải, trống, lỗi

**Files:**
- Create: `app/web/components/ui/Skeleton.js`, `app/web/components/ui/ErrorBlock.js`, `app/web/components/ui/EmptyBlock.js`
- Modify: `app/web/app/components.css`, `app/web/app/screens/{ask,paper,xuong}.css` (bỏ bản khung chờ riêng), mọi chỗ còn chữ "Đang tải…" (`grep -rn "Đang tải" app/web/app app/web/components`), `app/(so)/so/duyet/page.js:167`, `app/(so)/so/tri-thuc/Knowledge.js:138`, `components/Shell.js` (lúc đăng nhập), `app/(so)/so/dieu-hanh/page.js:68`, `app/(main)/theo-doi/page.js:206`, `app/web/lib/styles.test.js`

**Interfaces:**
- Produces:
  - `<Skeleton lines={number=3} height?={number} />` → khối `div.skeleton` (`display: block`) bọc trong vùng `aria-busy="true"` do nơi gọi đặt.
  - `<ErrorBlock message={string} kept?={string} onRetry={() => void} />` → `div.error-block[role=alert]`: câu báo lỗi, dòng `kept` (mặc định "Dữ liệu của bạn vẫn còn."), nút `.btn` "Thử lại".
  - `<EmptyBlock text={string} action={{ label, href } | { label, onClick }} />` → một câu và một nút.

- [ ] **Step 1: Test hỏng:** `styles.test.js`: chỉ một `@keyframes` cho khung chờ trong toàn bộ CSS; `.skeleton` có `display: block`; khung chờ không dùng `gradient`; dưới `prefers-reduced-motion: reduce` `.skeleton` không có `animation`. `grep` trong test: không tệp JS nào dưới `app/web/app` và `app/web/components` còn chuỗi `'Đang tải…'` hay `"Đang tải…"`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Viết ba component theo DESIGN §6; thay các chỗ trên; khối lỗi không bao giờ hiện mã thô (thông điệp lấy từ chỗ gọi).
- [ ] **Step 4:** `npm test`, `npm run build` đạt.
- [ ] **Step 5:** CHANGELOG; commit `feat: show loading, empty and error states the same way on every page`.

### Task 7: Tiêu đề và một `h1` mỗi trang

**Files:**
- Modify: `app/web/app/base.css`, `components/shell/Gate.js`, `components/large/Step.js`, các trang không có `h1` theo audit (`theo-doi`, `nguon`, `do-thi`, `id/*`, `thiet-ke`, `truy-cap-mcp`), `e2e/pages.spec.mjs`, `app/web/lib/styles.test.js`

- [ ] **Step 1: Test hỏng:**
  - `styles.test.js`: `base.css` đặt `h1` 24px, `h2` 20px, `h3` 17px, dòng 1.2, `text-wrap: balance`.
  - `e2e/pages.spec.mjs`: mỗi tuyến công khai (`/`, `/hoi-dap`, `/thu-tuc`, `/doc-giay`, `/theo-doi`, `/nguon`, `/do-thi`, `/id/law/nd-123-2015`) có đúng một `h1`; ở Chữ lớn (`localStorage` đặt khoá Chữ lớn như `chu-lon.spec.mjs`) `/hoi-dap` và `/theo-doi` cũng đúng một `h1`; tuyến Sở `/so/hang-viec`, `/so/dieu-hanh`, `/thiet-ke`, `/truy-cap-mcp` (đăng nhập như các spec Sở) đúng một `h1`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** `Step` dùng `h1` cho tiêu đề màn; Gate dùng `h1`; các trang cũ đổi tiêu đề sang `h1`, bỏ nhãn nhỏ viết hoa màu đỏ ở `/theo-doi`.
- [ ] **Step 4:** `npm test` đạt; e2e chạy ở bước kiểm của đợt.
- [ ] **Step 5:** Commit `fix: give every page one h1 on the type scale`.

### Task 8: Thanh nút chính dính đáy

**Files:**
- Create: `app/web/components/ui/ActionBar.js`
- Modify: `app/web/app/components.css`, `components/checklist/*` (nút "Nộp trên Cổng Dịch vụ công" của `/phieu` và `LargeChecklist.js`), `components/large/LargeAsk.js` (màn câu trả lời), `components/so/Compose.js`, `app/(so)/so/tri-thuc/Revision.js`, `e2e/khung.spec.mjs`

**Interfaces:**
- Produces: `<ActionBar always?={boolean}>{children}</ActionBar>` → `div.action-bar`; mặc định chỉ dính đáy dưới 1024px, `always` thì dính ở mọi khổ (khu Sở); có `padding-bottom: env(safe-area-inset-bottom)` và nằm trên thanh dưới (dùng biến chiều cao thanh dưới trong `shell.css`); trang đặt chừa khoảng dưới bằng chiều cao thanh để nội dung không bị che.

- [ ] **Step 1: Test hỏng** (`e2e/khung.spec.mjs`): ở 360×740, `/phieu?ma=…` thường và Chữ lớn: nút "Nộp trên Cổng Dịch vụ công" có `boundingBox().y + height <= ` đỉnh thanh dưới; màn câu trả lời Chữ lớn (giả lập `/public/ask` như `chu-lon.spec.mjs`): nút "Lập phiếu chuẩn bị" cùng điều kiện; phần tử cuối của nội dung không nằm dưới thanh. Ở 1280×800, màn soạn của Sở (giả lập dữ liệu như `xuong.spec.mjs`/`so-vong-tra-loi.spec.mjs`): "Trình Lãnh đạo Sở" nằm trong khung nhìn.
- [ ] **Step 2:** Chạy riêng spec này trên stack đã dựng (`APP_PORT=8002 scripts/e2e-browser.sh khung.spec.mjs`) → FAIL.
- [ ] **Step 3:** Viết `ActionBar`, đặt nút chính các màn trên vào thanh.
- [ ] **Step 4:** Spec đạt.
- [ ] **Step 5:** CHANGELOG; commit `feat: keep the main action of long screens in view`.

### Task 9: Khu Sở: trùng lớp `.so-main` và CSS nạp một lần

**Files:**
- Modify: `app/web/components/shell/SoShell.js`, `app/web/app/shell.css`, `app/web/app/screens/so.css`, `app/web/app/layout.js` (hoặc layout của nhóm `(so)`), `app/(so)/so/*/page.js` (bỏ import `so.css` lẻ), `app/web/lib/styles.test.js`

- [ ] **Step 1: Test hỏng:** `styles.test.js`: lớp cột của `SoShell` (đổi tên, ví dụ `.so-shell-main`) không xuất hiện trong `screens/so.css`; `so.css` được import đúng một lần ở layout khu Sở, không ở trang con (đọc các `page.js` dưới `app/(so)`).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Đổi tên lớp cột shell, nạp `so.css` ở layout khu Sở.
- [ ] **Step 4:** `npm test`, `npm run build` đạt; ở 360px `h1` của `/so/hang-viec` bắt đầu ở x=16 (ghi bằng ảnh chụp ở bước kiểm của đợt).
- [ ] **Step 5:** Commit `fix: give the department pages the same margins whatever page was opened first`.

### Task 10: Lớp chuyển động

**Files:**
- Modify: `app/web/app/components.css`, `app/web/app/screens/ask.css`, `app/web/app/screens/citizen.css` (bỏ `@keyframes rise` cũ nếu không còn chỗ dùng), `app/web/lib/styles.test.js`, `e2e/hoi-dap.spec.mjs`

- [ ] **Step 1: Test hỏng:**
  - `styles.test.js`: tin trả lời mới (`.msg.ai` hay lớp hiện có) có `animation` dùng `--reveal` và `--ease`, chỉ thay đổi `opacity` và `transform` (đọc `@keyframes` tương ứng: không có `top`, `left`, `width`, `height`, `margin`); `.btn:active` có `transform`; nội dung nhóm thu gọn mở có chuyển động `opacity`/`transform` dùng `--base`; mọi `animation` và `transition` mới nằm trong `@media (prefers-reduced-motion: no-preference)` hoặc bị tắt trong `@media (prefers-reduced-motion: reduce)`.
  - `e2e/hoi-dap.spec.mjs`: với `test.use({ reducedMotion: 'reduce' })`, sau khi trả lời, `getComputedStyle(tin cuối).animationName === 'none'`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Viết CSS; không thêm chuyển động nào ngoài bốn chỗ của spec 5.9.
- [ ] **Step 4:** `npm test` đạt.
- [ ] **Step 5:** CHANGELOG; commit `feat: animate new answers, folds and button presses gently`.

### Task 11: Một nút chính trong khung chat, một tên cho "Lập phiếu chuẩn bị"

**Files:**
- Modify: `app/web/components/ask/Composer.js`, `app/web/components/answer/blocks/ChoiceBlock.js`, `app/web/components/answer/AnswerActions.js`, `app/web/components/answer/AnswerCard.js`, `app/(main)/hoi-dap/page.js`, `app/web/lib/blocks.js` + test, các chỗ ghi "Tính hồ sơ của tôi", "Tính hồ sơ", "Xem giấy cần mang", "bước Tính hồ sơ" (`grep -rn "Tính hồ sơ\|Xem giấy cần mang" app/web`), các spec e2e đang tìm những chữ đó

**Interfaces:**
- Produces: `AnswerCard` nhận `latest: boolean`; `AnswerActions` vẽ "Lập phiếu chuẩn bị" là `.btn-primary` khi `latest`, `.btn` khi không.

- [ ] **Step 1: Test hỏng:**
  - `blocks.test.js` (hoặc test của hàm chọn câu mới nhất nếu tách ra lib): với ba tin `answer`, chỉ tin cuối được đánh dấu `latest`.
  - `e2e/hoi-dap.spec.mjs`: sau hai câu trả lời có thủ tục (giả lập `/public/ask`), trong khung chat có đúng một `.btn-primary`, nằm trong câu trả lời cuối; nút gửi của ô nhập có chữ "Hỏi" và không phải `.btn-primary`; nút gửi của "Hoặc gõ câu trả lời" có chữ "Gửi".
  - `grep` trong test (`styles.test.js` hay test mới): không tệp JS nào dưới `app/web` còn "Tính hồ sơ" hay "Xem giấy cần mang".
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Sửa component và chữ; cập nhật selector e2e đang tìm chữ cũ (không xoá kiểm tra).
- [ ] **Step 4:** `npm test`, `npm run build` đạt.
- [ ] **Step 5:** CHANGELOG; commit `feat: keep one primary button in the chat and one name for the checklist`.

### Task 12: Kiểm cả đợt và đưa lên

- [ ] **Step 1:** Dựng lại app (`APP_PUBLIC_URL=http://localhost:8002 docker compose up -d --build app`); chụp lại mọi trang ở 360/768/1280 × sáng/tối bằng script audit (`.superpowers/design-audit/` hoặc scratchpad); so với audit mục 3, ghi lỗi nào đã hết.
- [ ] **Step 2:** Chạy checklist `DESIGN.md` mục 8 và phần áp dụng được của kiểm trước khi xong (design-taste-frontend mục 14): không gạch ngang dài, một màu nhấn, một hệ bo góc, không chấm trang trí, nút chính trong màn đầu, đủ trạng thái.
- [ ] **Step 3:** `cd app && npm test && npm run lint && npm run build`, `uvx reuse lint`, `APP_PORT=8002 scripts/smoke.sh`, `APP_PORT=8002 scripts/e2e.sh`, chờ 65 giây, `APP_PORT=8002 scripts/e2e-browser.sh`, `scripts/e2e-mcp.sh`: tất cả đạt.
- [ ] **Step 4:** Rà toàn nhánh (Opus), sửa lỗi quan trọng; push, PR `main`, CI, merge; PR `main` → `prod`, deploy, kiểm `https://olp.hutech.online:8443`.
