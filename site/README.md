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
# site — Trang tài liệu Fumadocs của VNeGov

Ứng dụng Next.js riêng, dùng Fumadocs, xuất tĩnh và đăng lên GitHub Pages tại <https://ttadev24.github.io/VNeGov/>. Trang gồm trang chủ giới thiệu và phần tài liệu có ô tìm kiếm. Nội dung lấy từ `docs/` và các tệp khác trong repo; `docs/` vẫn là bản gốc.

## Vị trí trong hệ thống

- Nằm ngoài Tầng 1 và Tầng 2: không thuộc stack Docker và không vào ảnh nào của hệ thống. `site/` có `package.json` và `package-lock.json` riêng, không import gì từ `app/`.
- Xuất tĩnh (`output: 'export'`), tìm kiếm tĩnh của Fumadocs; trang không cần máy chủ.
- ADR liên quan: [0042 Trang tài liệu bằng Fumadocs trong `site/`](../docs/adr/0042-trang-tai-lieu-fumadocs.md). Giao diện theo mục 9 của [DESIGN.md](../DESIGN.md).
- Workflow [`.github/workflows/pages.yml`](../.github/workflows/pages.yml) chạy khi push vào `main` hoặc chạy tay (`workflow_dispatch`). Nó dựng và kiểm với `BASE_PATH=/VNeGov`, rồi đăng `site/out` (gồm `.nojekyll`). Bộ lọc `paths` chỉ gồm những gì trang đọc: `site/**`, các phần `docs/` mà `sync.mjs` chép, `app/data/` (README, địa giới, luật, thủ tục), `CONTRIBUTING.md`, `README.md`, `.github/ISSUE_TEMPLATE/**` và `.github/workflows/**`. Merge không chạm vào các đường này thì trang giữ nguyên.

## Cấu trúc

| Tệp / thư mục | Việc của nó |
|---|---|
| `scripts/sync.mjs` | Chạy trước `dev` và `build`: chép ADR, `docs/guides`, `docs/demo`, các tài liệu đánh giá và tham khảo vào `content/docs/` (bỏ header giấy phép, sửa link), và sinh `.generated/home.json` cho trang chủ từ `app/data` và `docs/adr` |
| `scripts/lib/` | `convert.mjs` (đổi Markdown thành trang), `home-data.mjs` (số liệu trang chủ), kèm test |
| `content/docs/` | Trang viết tay (`bat-dau/`, `dong-gop/`, `du-lieu/`, `kien-truc/`, `nguoi-dan/`, `so/`, `tich-hop/`, `index.mdx`) cùng các thư mục do `sync.mjs` sinh (`adr/`, `huong-dan/`, `demo/`, `danh-gia/`, `tham-khao/`, không commit) |
| `app/(home)/` | Trang chủ; `components/home/` chứa các khối của nó |
| `app/docs/` | Khung và trang tài liệu của Fumadocs |
| `app/api/search/route.js` | Chỉ mục tìm kiếm tĩnh |
| `lib/shared.js` | `BASE_PATH` và tên repo dùng để dựng link GitHub |
| `lib/source.js` | Nạp `content/docs` cho Fumadocs |
| `test/` | `build.test.mjs` (trang chủ, lệnh cài so với `README.md`), `links.test.mjs` (link trong bản dựng), `effects.test.mjs` |

Sửa tài liệu ở `docs/`, không sửa bản sinh trong `content/docs/`: lần `sync` sau sẽ ghi đè.

## Chạy và kiểm thử

```bash
cd site && npm install && npm run dev    # http://localhost:3000
cd site && npm run build && npm test     # dựng ra site/out/ rồi kiểm
```

- `npm test` chạy `test/*.test.mjs`, `scripts/lib/*.test.mjs` và `components/home/*.test.mjs`. Các test đọc `out/` bị bỏ qua khi chưa dựng.
- Bản dựng và test phải cùng `BASE_PATH`. Để thử đúng như bản đăng lên Pages:

```bash
cd site && BASE_PATH=/VNeGov npm run build && BASE_PATH=/VNeGov npm test
```

Không cần stack Docker. `CONTRIBUTING.md` yêu cầu chạy `cd site && npm run build && npm test` khi đổi `site/`, `docs/`, `app/data/`, `.github/`, `CONTRIBUTING.md` hoặc `README.md`.

## Cấu hình

- `BASE_PATH`: tiền tố đường dẫn của trang (`basePath` trong `next.config.mjs`). Để trống khi chạy ở máy; `/VNeGov` khi đăng lên Pages.

## Xem thêm

- [README gốc](../README.md), mục «Trang tài liệu».
- [docs/architecture.md](../docs/architecture.md).
- [CONTRIBUTING.md](../CONTRIBUTING.md): bảng lệnh kiểm trước khi commit.
- [docs/guides/](../docs/guides/): hướng dẫn theo vai, được chép vào mục «Hướng dẫn» của trang.
