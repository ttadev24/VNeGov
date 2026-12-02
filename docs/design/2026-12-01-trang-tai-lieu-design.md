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
# Trang tài liệu VNeGov (Fumadocs)

Ngày: 01/12/2026. Trạng thái: đã duyệt.

## Mục đích

Một trang tài liệu cho hai nhóm người đọc: ban giám khảo OLP 2026 (chấm repo từ 07/12) và người muốn đóng góp. Sau khi đọc, họ phải hiểu VNeGov giải quyết vấn đề gì, cài và chạy được từ mã nguồn, biết dữ liệu lấy từ đâu theo giấy phép nào, và biết cách đóng góp. Trang chủ phải hiện đại, có hiệu ứng, ngang các trang trong showcase của Fumadocs.

Không phải mục tiêu: thay README (README vẫn là nơi giữ lệnh cài chính thức), viết thêm tính năng cho app, dịch sang tiếng Anh.

Thất bại dù chạy được: docs nói khác với code hoặc dữ liệu; số liệu, trích dẫn luật trên trang bị gõ tay rồi lệch với `app/data`; CI `reuse lint` hay `npm test` của `app/` đỏ vì thư mục mới.

## Cách làm đã chọn

| Cách | Đánh đổi | Kết quả |
|---|---|---|
| A. Thư mục `site/` trong repo VNeGov | Ban giám khảo thấy ngay; docs đi cùng code. Phải theo luật header, REUSE, COPYRIGHT, ADR, PR | **Đã chọn** |
| B. Repo riêng `docs-vnegov` | Tự do, không đụng repo dự thi. Nội dung chép ra ngoài, dễ lệch, giám khảo có thể không tính | Bỏ |

Hướng hình ảnh: bản mockup đã chốt (`.superpowers/brainstorm/.../trang-chu-v11.html`, không commit).

## Kiến trúc

- `site/` là một ứng dụng Next.js riêng, `package.json` và `package-lock.json` riêng, không import gì từ `app/` (giữ ranh giới của `app/`).
- Fumadocs bản hiện hành (fumadocs-core, fumadocs-ui, fumadocs-mdx), Next.js và React **cùng phiên bản với `app/`** (next 16.4.5, react 19.3.1), Tailwind CSS v4.
- Xuất trang tĩnh (`output: 'export'`), tìm kiếm tĩnh của Fumadocs (không cần máy chủ).
- Font tự host bằng `@fontsource/be-vietnam-pro` và `@fontsource/jetbrains-mono` như `app/` (không tải font lúc build). Icon `@phosphor-icons/react` 2.1.10 như `app/`.
- Viết bằng JavaScript (ESM, `.js`/`.jsx`/`.mjs`) như phần còn lại của repo, không TypeScript, để `scripts/check-header.sh` kiểm được header. Trang MDX dùng header dạng `{/* ... */}`; nếu `reuse lint` không nhận cú pháp này thì khai `site/content/**/*.mdx` trong `REUSE.toml` (quyết định của người làm, kiểm bằng `uvx reuse lint`).
- Hiệu ứng trang chủ viết bằng CSS và JS thuần trong các component client riêng (canvas dấu triện, lưới sáp nhập, terminal, sơ đồ git). Không thêm GSAP, three.js hay Motion.
- Ngôn ngữ: tiếng Việt, một ngôn ngữ, không bật i18n.

## Một nguồn sự thật

- **Dữ liệu trang chủ** sinh lúc build từ `app/data`: danh sách phường cũ, mới từ `areas-hcm.csv`; lệ phí, thời hạn từ `services/1.004873.jsonld`; trích dẫn nguyên văn từ `laws/nd-123-2015.json`; tên ADR từ `docs/adr`. Script `site/scripts/sync.mjs` đọc các tệp này, ghi JSON vào `site/.generated/` (không commit).
- **Trang tài liệu chuyển từ Markdown có sẵn** (ADR, hướng dẫn vai, kịch bản demo, kiến trúc, dữ liệu cần xác minh) cũng do `sync.mjs` chép sang `site/content/docs/` lúc build: bỏ khối header giấy phép, sửa link tương đối, thêm frontmatter. Bản trong `docs/` vẫn là bản gốc; bản sinh ra không commit.
- Trang tổng quan viết mới bằng MDX trong `site/content/docs/` (có header giấy phép), dẫn link về bản gốc khi cần.

## Cấu trúc trang tài liệu

| Nhóm | Trang | Nguồn |
|---|---|---|
| Bắt đầu | Giới thiệu (vấn đề, vòng khép kín, VNeGov không phải là gì, ba chủ đề OLP); Cài đặt; Cấu hình (.env); Kiểm tra (smoke, test-sql, e2e) | Viết mới từ README, CONTRIBUTING |
| Người dân | Hỏi đáp; Đọc giấy tờ; Tiền kiểm và phiếu chuẩn bị; Hỏi cán bộ và theo dõi; Chữ lớn và giọng nói | Viết mới từ README, ADR |
| Sở Tư pháp | Hướng dẫn Chuyên viên Sở; Hướng dẫn Lãnh đạo Sở; Vòng trả lời; Kho tri thức; Xưởng thủ tục; Điều hành | `docs/guides/*` (chuyển) + viết mới |
| Kiến trúc | Tổng quan hai tầng; Luồng token; Trợ lý RAG và kiểm trích dẫn; Dữ liệu mở liên kết (URI `/id/...`); Quyền riêng tư | `docs/architecture.md` (chuyển) + viết mới |
| Dữ liệu | Nguồn và giấy phép; Địa giới; Điều luật; Thủ tục; Cần xác minh | `app/data/README.md`, `docs/du-lieu-can-xac-minh.md` |
| Tích hợp | MCP; SSO Google | `docs/guides/mcp-ket-noi.md`, `sso-google.md` |
| Demo | Các kịch bản trình diễn | `docs/demo/*` |
| ADR | Mọi ADR trong `docs/adr` (41 lúc viết; số trên trang đếm lúc build), nhãn theo dòng "Trạng thái:": Đã chấp nhận, Đã bị thay, Thay một phần | `docs/adr/*` |
| Đánh giá | Đánh giá trợ lý; Đánh giá tiền kiểm; QA JSON-LD và RAG | `docs/danh-gia-tro-ly.md`, `danh-gia-tien-kiem.md`, `qa-jsonld-va-rag.md` |
| Đóng góp | Quy trình nhánh, PR, CI; test; header giấy phép; commit | `CONTRIBUTING.md` (chuyển) |

## Trang chủ (theo mockup đã chốt)

Nav một dòng, thanh tab cố định ở đáy, nền ánh đỏ trôi và hạt nhiễu. Theo thứ tự:
1. Hero: tiêu đề "Hỏi một câu. Có căn cứ từng con số.", dấu triện bằng chấm xoay 3D theo con trỏ, thẻ quay quanh, sóng lan, lệnh cài có nút chép.
2. Dải tên công nghệ nguồn mở chạy ngang: logo thật đúng màu hãng lấy từ `simple-icons` (CC0-1.0), tên viết bằng chữ (font mono) cạnh logo; công nghệ không có logo trong `simple-icons` giữ icon Phosphor. Ô kiến trúc cũng vậy. Người dùng chọn phương án này ngày 01/12/2026; CLAUDE.md và DESIGN.md có ngoại lệ hẹp cho logo dự án nguồn mở, chỉ ở `site/` (ADR 0042). Logo màu `#000000` đổi sang màu mực của trang.
3. Hỏi thử: khung chat tự chạy, ghi rõ là kịch bản minh hoạ. Mọi con số và trích dẫn do `sync.mjs` lấy từ `services/1.004873.jsonld`, `laws/nd-123-2015.json` và `areas-hcm.csv`, không gõ tay; không phát lại câu trả lời thật của trợ lý.
4. Vòng khép kín: sơ đồ dính khi cuộn, 4 bước mỗi bước có khung minh hoạ (mã theo dõi, bản thảo, dấu duyệt, JSON-LD). Khung JSON-LD là ví dụ rút gọn theo hình dạng trong ADR 0028 và `app/server/ld.js`, ghi "ví dụ"; URI trích dẫn là URI thật.
5. Sáp nhập: ô tra phường cũ không dấu, lưới 442 ô gom thành 168, chú thích Côn Đảo.
6. Kiến trúc: hai tầng, logo công nghệ nguồn mở (điểm 2), luồng token chạy chấm.
7. Cài đặt: terminal tự gõ, tab cấu hình .env, 4 thẻ yêu cầu từ README.
8. Đóng góp: bento có sơ đồ git (nhánh, PR, CI, gộp), xấp ADR, giấy phép, mẫu issue, CI; footer có chữ VNeGov cỡ lớn.

Mọi chuyển động tắt khi `prefers-reduced-motion`. Trang chỉ có nền sáng, không có chế độ tối và không có nút đổi chủ đề (người dùng quyết định ngày 01/12/2026). Phần docs bên trong dùng layout Fumadocs, đổi biến màu theo token của DESIGN.md.

## Ràng buộc của repo (CLAUDE.md)

- Mọi tệp nguồn trong `site/` có header Apache-2.0 đúng cú pháp; tệp không chứa được comment khai trong `REUSE.toml`; `uvx reuse lint` phải đạt.
- Thư viện mới ghi vào `COPYRIGHT.md` (tên, phiên bản, giấy phép kiểm từ upstream) và mục "Giấy phép" của README, cùng commit.
- ADR mới `0042-trang-tai-lieu-fumadocs.md`.
- DESIGN.md hiện cấm gradient, chỉ có nền sáng và giới hạn chuyển động: thêm mục "Trang tài liệu (`site/`)" coi `site/` là bề mặt riêng, ghi token màu (giữ đỏ `#c81e1e`, Be Vietnam Pro, JetBrains Mono), danh sách chuyển động của trang chủ và quy tắc giảm chuyển động, **trước** khi code giao diện (quyết định của người làm).
- CHANGELOG thêm mục dưới `[Unreleased]`. README thêm cách chạy `site/`.
- Làm trên nhánh `feat/docs-site`, qua PR. Không commit, push hay mở PR khi chưa được yêu cầu.
- `.gitignore` thêm `site/node_modules/`, `site/.next/`, `site/out/`, `site/.generated/`, `site/content/docs/(sinh)`.

## Thứ tự làm và cắt giảm

Hạn nộp 17:00 06/12. Làm theo thứ tự: khung `site/` build được và qua `reuse lint`; trang Bắt đầu, Kiến trúc, Dữ liệu, Đóng góp, ADR; trang chủ; các nhóm trang còn lại. Thiếu thời gian thì cắt hiệu ứng phụ của trang chủ trước, không cắt trang Cài đặt, Dữ liệu, Đóng góp.

## Việc người làm tự quyết

Tên component, chia file, cách chia nhỏ script sync, nội dung chữ chi tiết của trang viết mới (bám README và ADR, không bịa).

## Đăng trang (đã chọn: GitHub Pages)

- Workflow mới `.github/workflows/pages.yml`: khi push vào `main` (và chạy tay), build `site/` rồi đăng lên GitHub Pages tại `https://ttadev24.github.io/VNeGov/`. `next.config` đặt `basePath` từ biến môi trường (mặc định rỗng khi chạy tại máy).
- `ci.yml` thêm job `site`: `npm ci`, sync, `next build` cho mỗi push và PR.
- Chủ repo bật Pages (nguồn: GitHub Actions) trong cài đặt repo. README ghi link trang.
