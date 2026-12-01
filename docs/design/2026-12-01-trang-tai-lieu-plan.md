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
# Trang tài liệu VNeGov: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thư mục `site/` là trang tài liệu Fumadocs xuất tĩnh, trang chủ theo mockup đã chốt, nội dung và số liệu sinh từ `docs/` và `app/data`, đăng lên GitHub Pages.

**Architecture:** `site/` là ứng dụng Next.js riêng, không import `app/`. `site/scripts/sync.mjs` chạy trước `dev` và `build`: chép Markdown có sẵn sang `site/content/docs/<nhóm sinh>/` và ghi `site/.generated/home.json` cho trang chủ. Hàm thuần nằm ở `site/scripts/lib/`, test bằng `node:test`. Trang chủ là các component client nhỏ, mỗi component một section.

**Tech Stack:** Node 22 ESM, Next.js 16.4.5 (`output: 'export'`), React 19.3.1, fumadocs-core 16.19.8, fumadocs-ui 16.19.8, fumadocs-mdx 15.6.4, Tailwind CSS 4.3.5, `@phosphor-icons/react` 2.1.10, `@fontsource/be-vietnam-pro` 5.3.0, `@fontsource/jetbrains-mono` 5.3.0, `node:test`, Playwright (đã có ở `e2e/`).

**Spec:** [2026-12-01-trang-tai-lieu-design.md](2026-12-01-trang-tai-lieu-design.md). Mockup đã chốt: `.superpowers/brainstorm/1519090-1796098451/content/trang-chu-v11.html` (máy local, không commit; đọc CSS, chữ và hành vi từ đó).

**Nhánh:** `feat/docs-site` từ `main` (worktree `.claude/worktrees/docs-site`). Một PR.

## Global Constraints

- Mọi tệp nguồn mới có header Apache-2.0 đủ của `CLAUDE.md` mục 2 theo cú pháp tệp (`//` cho js/mjs/jsx, `/* */` cho css, `#` cho yml, `{/* */}` cho mdx, `<!-- -->` cho md); không chú thích mô tả tệp sau header; không viết chuỗi thẻ SPDX ngoài header. Tệp JSON khai trong `REUSE.toml` (đã có mẫu `**/*.json`).
- JavaScript ESM (`.js`, `.jsx`, `.mjs`), không TypeScript.
- Phiên bản ghim chính xác (không `^`): đúng các số ở Tech Stack, `tailwindcss` và `@tailwindcss/postcss` 4.3.5, `postcss` 8.5.34. Mỗi thư viện có dòng trong `COPYRIGHT.md` (bảng mới "Trang tài liệu (site/)") và mục "Giấy phép" của README, cùng commit với `package.json`. Không thêm thư viện nào khác; cần thêm thì dừng lại hỏi.
- Không dùng logo thương hiệu, không gọi CDN lúc chạy; icon chỉ `@phosphor-icons/react`; font từ `@fontsource`.
- Màu: đỏ `#c81e1e` là màu nhấn duy nhất, `--red-ink #9b1111`, `--red-soft #fdecec`, mực `#121826`, `#364152`, `#5f6b7c`, nền `#eef0f4`, giấy `#fbfbfc`, xanh đạt `#0f7a55`. Không gạch ngang dài (U+2014) hay gạch nối en (U+2013) trong chữ hiển thị.
- Mọi chuyển động tắt dưới `prefers-reduced-motion: reduce`; không `addEventListener('scroll')`, dùng IntersectionObserver; vòng `requestAnimationFrame` không đụng state React và có cleanup.
- Không gõ tay số liệu, trích dẫn luật, tên phường, tên ADR trên trang: lấy từ `home.json`.
- Nội dung tiếng Việt; tên định danh tiếng Anh. Mọi lệnh trong docs chạy đúng như viết.
- Commit `<type>: <mô tả tiếng Anh>`, tác giả `ttadev24` hoặc `toilact`, không `Co-authored-by`, không dấu vết công cụ AI. Stage từng đường dẫn. Không push, không mở PR khi chưa được yêu cầu.
- Mỗi commit tự xanh: `cd site && npm test`; từ Task 2 thêm `cd site && npm run build`; trước PR thêm `docker run --rm -v "$PWD":/data fsfe/reuse:5 lint` và `cd app && npm test && npm run lint` (không được đỏ vì `site/`).

## Review Focus

- Markdown gốc có cú pháp MDX không chịu (`<` trong chữ, `{...}`, `<details>`, chú thích HTML): build vẫn qua với cả 40 ADR và mọi tệp được chép (Task 3, test build toàn bộ).
- Link tương đối trong tài liệu gốc trỏ tới tệp không được đăng (`../../app/server/ld.js`, `../design/...`): đổi thành link GitHub `blob/main`, không thành link chết (Task 3 `rewriteLinks`, Task 12 kiểm link).
- Đăng dưới `/VNeGov`: tài sản `_next`, chỉ mục tìm kiếm tĩnh và link nội bộ đều có tiền tố (Task 2 test build với `BASE_PATH=/VNeGov`).
- Gõ tra phường không dấu hoặc có "đ": "duc" tìm ra "Đức", "hiep thanh" ra "Hiệp Thành" (Task 7 `normalizeVi`).
- Mở trang khi JavaScript chưa chạy hoặc bật giảm chuyển động: tiêu đề, số 441 và 168, nội dung Hỏi thử đọc được ở trạng thái cuối (Task 6 đến 9, test chuỗi trong `out/index.html`).

---

### Task 1: ADR 0042 và mục Trang tài liệu trong DESIGN.md

**Files:** Create `docs/adr/0042-trang-tai-lieu-fumadocs.md`. Modify `DESIGN.md` (thêm mục cuối "Trang tài liệu (site/)").

- [ ] **Step 1:** Viết ADR 0042 theo mẫu các ADR có sẵn (Bối cảnh, Quyết định, Hệ quả, dòng "Trạng thái: chấp nhận."): Fumadocs trong `site/`, xuất tĩnh, GitHub Pages, một nguồn sự thật qua `sync.mjs`, không logo thương hiệu; các phương án đã bỏ (repo riêng; Docusaurus, VitePress không cùng Next/React với `app/`).
- [ ] **Step 2:** Viết mục DESIGN.md: `site/` là bề mặt riêng; token màu ở Global Constraints; bảng màu tối (nền `#0b0e14`, giấy `#11151d`, đường `#232a36`, chữ `#e8eaef`/`#aab2c0`/`#7c8596`, đỏ giữ `#c81e1e`, đỏ chữ `#ff8c8c`); nền ánh đỏ trôi và hạt nhiễu cố định; danh sách chuyển động trang chủ đúng 11 mục: dấu triện xoay theo con trỏ, thẻ quay quanh, sóng lan, gạch chân tự vẽ, dải chữ chạy ngang, chat tự chạy, viền xoay bước đang chạy, sơ đồ dính khi cuộn, lưới gom ô, chấm chạy theo luồng token, terminal tự gõ, sơ đồ git; quy tắc giảm chuyển động.
- [ ] **Step 3:** `git add docs/adr/0042-trang-tai-lieu-fumadocs.md DESIGN.md docs/design/2026-12-01-trang-tai-lieu-design.md docs/design/2026-12-01-trang-tai-lieu-plan.md && git commit -m "docs: add ADR 0042 and the docs site section of DESIGN.md"`

### Task 2: Khung site/ build được, tìm kiếm tĩnh, basePath

**Files:** Create `site/package.json`, `site/package-lock.json`, `site/next.config.mjs`, `site/postcss.config.mjs`, `site/jsconfig.json`, `site/lib/source.js`, `site/lib/shared.js`, `site/lib/layout.shared.jsx`, `site/app/layout.jsx`, `site/app/global.css`, `site/app/(home)/layout.jsx`, `site/app/(home)/page.jsx` (tạm: tiêu đề), `site/app/docs/layout.jsx`, `site/app/docs/[[...slug]]/page.jsx`, `site/app/api/search/route.js`, `site/components/provider.jsx`, `site/components/search.jsx`, `site/components/mdx.jsx`, `site/content/docs/index.mdx`, `site/test/build.test.mjs`. Modify `.gitignore`, `COPYRIGHT.md`, `README.md` (mục Giấy phép).

**Interfaces:**
- Produces: `source` (từ `lib/source.js`), `baseOptions()`, `BASE_PATH` (= `process.env.BASE_PATH ?? ''`, export từ `lib/shared.js`), `gitConfig = { user: 'ttadev24', repo: 'VNeGov', branch: 'main' }`. Script npm: `sync`, `dev` (`npm run sync && next dev`), `build` (`npm run sync && next build`), `test` (`node --test test/*.test.mjs scripts/lib/*.test.mjs`).

- [ ] **Step 1:** Dựng theo `examples/next-static` của repo fumadocs (nhánh main) chuyển sang JS: `next.config.mjs` có `output: 'export'`, `basePath: BASE_PATH`, `images: { unoptimized: true }`, `trailingSlash: true`; `createFromSource(source)` `staticGET` không đặt `language` (Orama không có tiếng Việt). Font import `@fontsource/be-vietnam-pro/{400,500,600,700,800}.css`, `@fontsource/jetbrains-mono/{400,500}.css`. Bỏ llms, og image, `lucide-react`, `cn`.
- [ ] **Step 2:** `useStaticSearch` lấy chỉ mục ở `${BASE_PATH}/api/search` (đọc tên tuỳ chọn trong `node_modules/fumadocs-core/dist/search/client`; ghi lại tên đã dùng trong commit message nếu khác `from`).
- [ ] **Step 3: Test** `site/test/build.test.mjs`: đọc `out/` do lần build gần nhất tạo ra (lệnh ở Step 4 build với `BASE_PATH=/VNeGov`) và khẳng định: `out/index.html` chứa `/VNeGov/_next/`; tồn tại `out/docs/index.html`; tồn tại `out/api/search` (hoặc `out/api/search/index.html` tuỳ `trailingSlash`, khẳng định một trong hai và nội dung là JSON). Test bỏ qua (`t.skip`) khi chưa có `out/`.
- [ ] **Step 4:** `cd site && npm install` (sinh lock), `BASE_PATH=/VNeGov npm run build && npm test`: PASS. `uvx reuse lint` (hoặc lệnh docker ở Global Constraints): PASS.
- [ ] **Step 5:** `.gitignore` thêm `site/node_modules/`, `site/.next/`, `site/out/`, `site/.generated/`, `site/.source/`, và năm thư mục sinh ở Task 3. COPYRIGHT.md, README mục Giấy phép: mỗi thư viện ở Tech Stack, giấy phép kiểm từ `npm view <gói>@<bản> license` (đã kiểm: Fumadocs, Next, React, Tailwind, PostCSS, Phosphor là MIT; hai gói font là OFL-1.1).
- [ ] **Step 6:** Commit `feat: scaffold the Fumadocs docs site under site/`.

### Task 3: sync.mjs chép tài liệu có sẵn

**Files:** Create `site/scripts/lib/convert.mjs`, `site/scripts/lib/convert.test.mjs`, `site/scripts/sync.mjs`.

**Interfaces:**
- Produces (từ `convert.mjs`):
  - `stripLicenseHeader(md: string): string` bỏ khối `<!-- ... -->` đầu tệp nếu nó chứa `Apache License`.
  - `splitTitle(md: string): { title: string, body: string }` lấy dòng `# ` đầu tiên.
  - `adrStatus(md: string): 'accepted' | 'superseded' | 'partial'`.
  - `rewriteLinks(md: string, opts: { from: string, published: Map<string,string>, blobBase: string }): string`; `from` là đường dẫn tệp gốc tính từ gốc repo, `published` ánh xạ đường dẫn gốc sang URL docs.
  - `toPage({ title, description, body }): string` sinh frontmatter YAML (giá trị trong nháy kép, thoát `"` và `\`).
- Nhóm sinh (thư mục chỉ chứa tệp sinh, đều gitignore): `content/docs/adr/` (40 ADR, slug `0001-keycloak`), `content/docs/huong-dan/` (4 tệp `docs/guides`), `content/docs/demo/` (3 tệp `docs/demo`), `content/docs/danh-gia/` (`docs/danh-gia-tro-ly.md`, `danh-gia-tien-kiem.md`, `qa-jsonld-va-rag.md`), `content/docs/tham-khao/` (`docs/architecture.md` thành `kien-truc-day-du`, `app/data/README.md` thành `du-lieu-nguon`, `docs/du-lieu-can-xac-minh.md` thành `can-xac-minh`, `CONTRIBUTING.md` thành `dong-gop-chi-tiet`). Mỗi thư mục có `meta.json` (`title`, `pages` theo thứ tự tên tệp).
- Tệp sinh có đuôi `.md` để fumadocs-mdx xử lý như Markdown, không MDX.

- [ ] **Step 1: Test** `convert.test.mjs`:
  - `stripLicenseHeader` bỏ đúng header của `CONTEXT.md` thật (đọc tệp), giữ `# VNeGov – Bảng thuật ngữ` là dòng đầu.
  - `adrStatus`: "Trạng thái: chấp nhận." là `accepted`; "Trạng thái: Đã thay bởi [ADR 0025](0025-luong-moi.md). Lý do: ..." là `superseded`; dòng của ADR 0014 ("chấp nhận, đã thu hẹp bởi ...") và ADR 0010 ("chấp nhận. Phần luồng ... Đã thay bởi ...") là `partial`; "chấp nhận. Thay phần chọn mô hình của ADR 0006." là `accepted`.
  - `rewriteLinks` từ `docs/adr/0028-tri-thuc-json-ld.md`: `[x](0025-luong-moi.md)` thành `/docs/adr/0025-luong-moi`; `[x](../design/a.md#muc-2)` thành `https://github.com/ttadev24/VNeGov/blob/main/docs/design/a.md#muc-2`; `https://...` và `#neo` giữ nguyên; link trong khối mã không đổi.
  - `toPage` thoát được tiêu đề có `"` và `:`.
- [ ] **Step 2:** `cd site && node --test scripts/lib/convert.test.mjs`: FAIL (chưa có module).
- [ ] **Step 3:** Viết `convert.mjs`; `sync.mjs` gọi các hàm, `published` dựng từ danh sách nhóm sinh, mô tả trang ADR là nhãn trạng thái ("Đã chấp nhận", "Đã bị thay", "Thay một phần"). Xoá thư mục sinh trước khi ghi lại.
- [ ] **Step 4:** `node --test`: PASS. `npm run build`: PASS với toàn bộ tệp sinh. Nếu một tệp gốc làm vỡ build, sửa ở `convert.mjs` (thoát ký tự), không sửa tệp gốc.
- [ ] **Step 5:** Commit `feat: copy ADRs, guides and reference docs into the docs site at build`.

### Task 4: Trang viết tay và cây mục lục

**Files:** Create `site/content/docs/meta.json` và các trang `.mdx`: `index` (Giới thiệu), `bat-dau/{cai-dat,cau-hinh,kiem-tra}`, `nguoi-dan/{hoi-dap,doc-giay-to,tien-kiem,hoi-can-bo,chu-lon-giong-noi}`, `so/{vong-tra-loi,kho-tri-thuc,xuong,dieu-hanh}`, `kien-truc/{index,rag-kiem-trich-dan,du-lieu-lien-ket,quyen-rieng-tu}`, `du-lieu/index`, `tich-hop/index`, `dong-gop/index`, mỗi thư mục có `meta.json`.

- [ ] **Step 1:** `meta.json` gốc: thứ tự nhóm Bắt đầu, Người dân, Sở Tư pháp, Kiến trúc, Dữ liệu, Tích hợp, Demo, Đánh giá, ADR, Tham khảo, Đóng góp (dùng `---Tên nhóm---` separator của Fumadocs).
- [ ] **Step 2:** Viết nội dung chỉ từ README, CONTRIBUTING, ADR, `docs/architecture.md`; mỗi trang dẫn link về trang Tham khảo hoặc ADR tương ứng. Lệnh cài chép nguyên văn khối lệnh ở mục cài đặt của README (`./scripts/init-env.sh`, `docker compose up -d`, `./scripts/smoke.sh` và các ghi chú đi kèm). Bảng cấu hình lấy từ README mục cấu hình. Dùng `Cards`, `Callout`, `Steps` của fumadocs-ui. Không bịa số liệu.
- [ ] **Step 3:** `npm run build`: PASS; mở `npm run dev`, cây trái đủ 11 nhóm.
- [ ] **Step 4:** Commit `docs: write the docs site pages for setup, citizens, the department, architecture and data`.

### Task 5: Dữ liệu trang chủ

**Files:** Create `site/scripts/lib/home-data.mjs`, `site/scripts/lib/home-data.test.mjs`. Modify `site/scripts/sync.mjs` (ghi `site/.generated/home.json`).

**Interfaces:**
- Produces: `buildHomeData(repoRoot: string): HomeData` với
  `HomeData = { wards: { olds: [name, district, provinceIdx, newIdxs[], code][], news: string[], provinces: ['TP.HCM','Bình Dương','Bà Rịa - Vũng Tàu'], counts: { old: 441, oldUnits: 442, new: 168, split: 47 } }, ask: { serviceCode, fee, feeNote, processingDays, quoteDeadline, quoteId, docs: string[] }, adrs: { num, title, status }[], issueTemplates: string[], workflows: string[] }`.
  Đọc ở trang chủ bằng `import home from '@/.generated/home.json'`.

- [ ] **Step 1: Test** trên dữ liệu thật của repo: `counts` đúng 442 đơn vị cũ, 168 mới, 47 bị chia, `old` 441 (không tính đơn vị không phải phường, xã, thị trấn); đơn vị có tên rỗng hiện là "Huyện Côn Đảo"; Hiệp Thành ở Thủ Dầu Một có `newIdxs` gồm Phú Lợi (mặc định, đứng đầu) và Thủ Dầu Một; `ask.fee === 4000`, `processingDays === 3` (từ `P3D`); `quoteDeadline` bắt đầu bằng "3. Trong thời hạn 03 ngày làm việc" và kết thúc ở câu đầu của khoản 3 Điều 22 NĐ 123/2015; `adrs.length === 40`; `issueTemplates` gồm `bug_report.yml`, `feature_request.yml`; `workflows` gồm `ci.yml`.
- [ ] **Step 2:** FAIL. **Step 3:** Viết `home-data.mjs` (CSV tách bằng dấu phẩy, không có trường trích dẫn trong tệp này). **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: generate homepage data from app/data and docs at build`.

### Task 6: Khung trang chủ, nền, nav, hero, dải công nghệ

**Files:** Create `site/app/(home)/home.css`, `site/components/home/{Ambient,HomeNav,Hero,SealCanvas,TechStrip,Dock}.jsx`. Modify `site/app/(home)/page.jsx`, `site/app/(home)/layout.jsx`.

- [ ] **Step 1:** Chuyển CSS và hành vi từ mockup (lớp `.aurora`, `.grain`, `.wrap`, `nav`, `.hero`, `.stage`, `.shock`, `.tag`, `.ruler`, `.stack`, `.dock`) vào `home.css` dưới một lớp gốc `.vg-home` để không đè style docs. `SealCanvas`: logic canvas của mockup trong `useEffect`, `ResizeObserver` thay `resize`, huỷ rAF khi unmount, vẽ một khung tĩnh khi giảm chuyển động. `TechStrip`: tên Keycloak, PostgreSQL, Apache APISIX, PostgREST, Flowable, SeaweedFS, OpenBao, Next.js, Fastify, Ollama, Tesseract, pgvector, Docker Compose bằng chữ mono, mỗi tên một icon Phosphor; chạy ngang, dừng khi rê chuột. `Dock`: tab theo section, IntersectionObserver.
- [ ] **Step 2: Test** thêm vào `build.test.mjs`: `out/index.html` chứa "Hỏi một câu.", "Có căn cứ từng con số" và lệnh `./scripts/init-env.sh`.
- [ ] **Step 3:** `npm run build && npm test`: PASS. Chụp bằng Playwright (`e2e/node_modules`) ở 1440x900 và 390x844, so với mockup; cột hero xếp một cột dưới 768px.
- [ ] **Step 4:** Commit `feat: build the homepage shell, hero and tech strip`.

### Task 7: Hỏi thử và Vòng khép kín

**Files:** Create `site/components/home/{AskDemo,Pipeline,LoopStory}.jsx`. Modify `page.jsx`, `home.css`.

**Interfaces:** Consumes `home.ask`, `home.wards` (tên Hiệp Thành và hai phường mới tìm theo tên trong `home.wards`).

- [ ] **Step 1:** `AskDemo` chạy kịch bản của mockup khi section vào màn hình, nút «Chạy lại», chọn phường bằng nút; HTML tĩnh ban đầu là trạng thái cuối (đủ câu hỏi, khối nơi nộp, lệ phí, thời hạn, giấy tờ) để đọc được khi chưa có JS; nhãn "Kịch bản minh hoạ". `Pipeline` 4 bước với viền xoay (`@property --ang`). `LoopStory` sơ đồ dính và 4 khung minh hoạ; khung JSON-LD ghi "ví dụ rút gọn", URI trích dẫn `/id/law/nd-123-2015/dieu-22`.
- [ ] **Step 2: Test** `out/index.html` chứa "4.000", "03 ngày làm việc", chuỗi `home.ask.quoteDeadline`, "Bốn mắt".
- [ ] **Step 3:** build, test, chụp: PASS. **Step 4:** Commit `feat: add the ask demo and the closed loop story to the homepage`.

### Task 8: Sáp nhập và Kiến trúc

**Files:** Create `site/components/home/{WardMerge,ArchDiagram}.jsx`, `site/components/home/normalizeVi.js`, `site/components/home/normalizeVi.test.mjs`. Modify `page.jsx`, `home.css`, `package.json` (thêm tệp test vào script `test`).

**Interfaces:** Produces `normalizeVi(s: string): string` (NFD, bỏ dấu, "đ"/"Đ" thành "d", chữ thường). Consumes `home.wards`.

- [ ] **Step 1: Test** `normalizeVi("Đức")` là `"duc"`, `normalizeVi("Hiệp Thành")` là `"hiep thanh"`, `normalizeVi("Phường 14")` giữ số.
- [ ] **Step 2:** FAIL, viết, PASS.
- [ ] **Step 3:** `WardMerge` theo mockup (tra cứu có phím mũi tên, Enter, Esc, phím `/`; lưới trước/sau; bộ đếm 441 và 168; chú thích Côn Đảo); HTML tĩnh hiện trạng thái "Sau sáp nhập". `ArchDiagram` theo mockup, icon Phosphor thay logo, dây vẽ lại bằng `ResizeObserver`.
- [ ] **Step 4:** Test `out/index.html` chứa "441", "168", "Côn Đảo", "Apache APISIX :9080". build, test, chụp: PASS.
- [ ] **Step 5:** Commit `feat: add the ward merge lookup and the architecture diagram`.

### Task 9: Cài đặt, Đóng góp, footer

**Files:** Create `site/components/home/{InstallTerminal,ContributeBento,GitFlow,SiteFooter}.jsx`. Modify `page.jsx`, `home.css`.

- [ ] **Step 1:** `InstallTerminal` theo mockup; HTML tĩnh là toàn bộ dòng. Tab `.env` hai trạng thái chép nguyên văn biến từ README (`ANTHROPIC_API_KEY`, `LLM_PROVIDER=ollama`, `PAPER_PROVIDER=local`). Bốn thẻ yêu cầu chép từ README mục Yêu cầu. `ContributeBento` 5 ô, xấp ADR lấy 4 mục từ `home.adrs` (0041, 0029, 0027, 0001), số ADR là `home.adrs.length`, mẫu issue và workflow từ `home`. `GitFlow` sơ đồ git của mockup bản cuối. `SiteFooter` 4 cột link tới trang docs có thật và chữ VNeGov cỡ lớn.
- [ ] **Step 2: Test** `out/index.html` chứa "docker compose up -d", "Khoảng 12 GB RAM", "bug_report.yml", "reuse lint". build, test, chụp: PASS.
- [ ] **Step 3:** Commit `feat: add install, contribute and footer sections`.

### Task 10: Chế độ tối và màu phần docs

**Files:** Modify `site/app/global.css`, `site/app/(home)/home.css`.

- [ ] **Step 1:** Biến `--color-fd-*` của Fumadocs (`primary` đỏ `#c81e1e`, nền, chữ, viền) cho `:root` và `.dark` theo bảng ở DESIGN.md; trang chủ đổi token dưới `.dark .vg-home`.
- [ ] **Step 2:** Chụp trang chủ và một trang ADR ở cả hai chế độ; tương phản chữ thân đạt WCAG AA, tính bằng công thức tương phản trên các cặp màu ở DESIGN.md (không thêm thư viện).
- [ ] **Step 3:** Commit `feat: add dark mode and brand colours to the docs site`.

### Task 11: CI, GitHub Pages, README, CHANGELOG

**Files:** Create `.github/workflows/pages.yml`. Modify `.github/workflows/ci.yml`, `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md` (bảng kiểm trước commit thêm dòng `site/`).

- [ ] **Step 1:** `ci.yml` thêm job `site`: checkout, setup-node 22 (cache theo `site/package-lock.json`), `cd site && npm ci && npm run build && npm test`.
- [ ] **Step 2:** `pages.yml`: `on: push: branches: [main]` và `workflow_dispatch`; `permissions: contents: read, pages: write, id-token: write`; build với `BASE_PATH=/VNeGov`; `actions/upload-pages-artifact@v3` từ `site/out`; `actions/deploy-pages@v4`; `concurrency: pages`. Thêm tệp `site/public/.nojekyll` (khai REUSE nếu cần).
- [ ] **Step 3:** README: mục "Trang tài liệu" (link `https://ttadev24.github.io/VNeGov/`, lệnh `cd site && npm install && npm run dev`). CHANGELOG `[Unreleased]`: một dòng tiếng Việt về trang tài liệu.
- [ ] **Step 4:** Kiểm cú pháp workflow bằng `npx --yes @action-validator/cli` nếu có mạng, nếu không thì đọc lại bằng mắt; ghi rõ cách đã kiểm.
- [ ] **Step 5:** Commit `ci: build the docs site on every push and deploy it to GitHub Pages`.

### Task 12: Kiểm link và kiểm toàn bộ

**Files:** Create `site/test/links.test.mjs`.

- [ ] **Step 1: Test** duyệt mọi `out/**/*.html`, lấy `href` nội bộ (bắt đầu bằng `/` hoặc tương đối, bỏ `#` thuần), khẳng định tệp đích tồn tại trong `out/` (thử `<đường dẫn>/index.html` và `<đường dẫn>.html`). Link `github.com/ttadev24/VNeGov/blob/main/<p>`: khẳng định `<p>` tồn tại trong repo.
- [ ] **Step 2:** Chạy, sửa đến PASS (sửa `convert.mjs` hoặc trang viết tay, không sửa tài liệu gốc).
- [ ] **Step 3:** Chạy toàn bộ: `cd site && npm run build && npm test`, `BASE_PATH=/VNeGov npm run build && npm test`, `docker run --rm -v "$PWD":/data fsfe/reuse:5 lint`, `cd app && npm test && npm run lint`. Chụp toàn trang chủ 1440x900, 390x844, sáng và tối. Lưu ảnh ở scratchpad, không commit.
- [ ] **Step 4:** Commit `test: check every internal link of the built docs site`.

### Task 13: Logo thật cho dải công nghệ và ô kiến trúc (chạy sau Task 8)

Người dùng chọn phương án A ngày 01/12/2026: logo thật, đúng màu hãng, từ `simple-icons` 16.39.0 (CC0-1.0). Ngoại lệ chỉ cho `site/`.

**Files:** Modify `CLAUDE.md` (dòng cấm logo: thêm ngoại lệ cho trang tài liệu `site/`), `DESIGN.md` (mục 1 câu cấm logo và mục 9: logo công nghệ nguồn mở lấy từ `simple-icons`, giữ màu hãng, chỉ ở dải công nghệ và ô kiến trúc; tên công nghệ vẫn viết bằng chữ cạnh logo; logo nào thiếu dùng icon Phosphor), `docs/design/2026-12-01-trang-tai-lieu-design.md` (mục trang chủ điểm 2 và 6), `docs/adr/0042-trang-tai-lieu-fumadocs.md` (ghi quyết định), `site/package.json`, `site/package-lock.json`, `COPYRIGHT.md`, `README.md` (mục Giấy phép), `site/components/home/TechStrip.jsx`, `site/components/home/ArchDiagram.jsx`, `site/app/(home)/home.css`. Create `site/components/home/BrandMark.jsx`.

**Interfaces:** Produces `BrandMark({ icon, fallback: PhosphorIcon, label })`: vẽ `<svg viewBox="0 0 24 24" role="img" aria-label={label}><path d={icon.path} fill={'#' + icon.hex} /></svg>` khi có `icon`, ngược lại vẽ `fallback`. Import từng icon theo tên (`import { siKeycloak } from 'simple-icons'`) để chỉ đóng gói icon cần dùng.

- [ ] **Step 1:** Sửa bốn tài liệu (CLAUDE.md, DESIGN.md, bản thiết kế, ADR 0042) trước code, commit `docs: allow open-source project logos on the docs site`.
- [ ] **Step 2:** `cd site && npm install --save-exact simple-icons@16.39.0`. COPYRIGHT.md (bảng trang tài liệu) và README mục Giấy phép: `simple-icons` CC0-1.0, ghi rõ nhãn hiệu thuộc chủ sở hữu (theo `DISCLAIMER.md` của gói).
- [ ] **Step 3:** Ánh xạ có logo: Keycloak `siKeycloak`, PostgreSQL `siPostgresql`, OpenBao `siOpenbao`, Next.js `siNextdotjs`, Fastify `siFastify`, Ollama `siOllama`, Docker Compose `siDocker`, MCP `siModelcontextprotocol` (kiểm tên export thật trong `node_modules/simple-icons/index.d.ts`). Không có logo, giữ icon Phosphor: Apache APISIX (không dùng logo Apache chung), PostgREST, Flowable, SeaweedFS, Tesseract, pgvector, JSON-LD.
- [ ] **Step 4:** Logo màu `#000000` (Next.js, Fastify, Ollama, MCP) đổi sang màu mực theo chủ đề (`currentColor` với `--ink`) để thấy được ở chế độ tối. Dải công nghệ hiện logo màu thật ngay, không xám. Ô kiến trúc giữ chữ tên công nghệ.
- [ ] **Step 5: Test** `out/index.html` chứa `aria-label="Keycloak"` và một `fill="#4169E1"` (PostgreSQL). `npm run build && npm test` PASS, với và không `BASE_PATH=/VNeGov`. Chụp 1440x900 dải công nghệ và sơ đồ kiến trúc.
- [ ] **Step 6:** Commit `feat: show open-source project logos on the docs site homepage`.

### Task 14: Logo VNeGov "Búp Sen Số" trên trang tài liệu

Người dùng vừa đổi logo dự án (01/12/2026, chưa commit ở cây làm việc chính): `app/web/components/shell/BrandMark.js` và `app/web/public/favicon.svg`, mô tả ở `DESIGN.md` mục 1 "Brand mark (Búp Sen Số)": ba cánh sen hình học tạo chữ V, cánh ngoài `#c81e1e`, nụ giữa vàng `#d9a521`, favicon nền ô vuông bo góc `#121826`. `site/` không import `app/`, nên chép hình (hai `path`, `viewBox="0 0 64 64"`) sang site.

**Files:** Create `site/components/VnegovMark.jsx`, `site/app/icon.svg` (favicon theo quy ước App Router của Next, cùng nội dung favicon.svg của app, có header). Modify `site/lib/layout.shared.jsx` (tiêu đề nav của docs: mark + chữ "VNeGov"), `site/components/home/HomeNav.jsx` (mark cạnh tên), `site/components/home/SiteFooter.jsx` nếu đã có, `DESIGN.md` mục 9 (một dòng: trang tài liệu dùng cùng Búp Sen Số, nụ vàng `#d9a521` chỉ trong logo).

- [ ] **Step 1: Test** `out/index.html` và `out/docs/index.html` chứa path `M32 5.5 L42.5 21.5`; tồn tại `out/icon.svg` và thẻ `<link rel="icon"` trỏ tới nó có tiền tố `BASE_PATH`.
- [ ] **Step 2:** FAIL, làm, PASS (`npm run build && npm test`, có và không `BASE_PATH=/VNeGov`). Chụp nav trang chủ và nav docs 1440 và 390.
- [ ] **Step 3:** Commit `feat: show the VNeGov lotus mark on the docs site`.
