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
# app/web — Giao diện người dân và Sở, xuất thành trang tĩnh

Ứng dụng Next.js (App Router) của VNeGov. Lúc dựng, Next.js xuất toàn bộ trang ra `web/out/`; khi chạy, BFF Fastify trong `app/server/` phát các tệp đó, nên không có máy chủ Next.js nào chạy ở môi trường thật. Trang gọi dữ liệu qua HTTP tới BFF (`/public/*`, `/api/*`, `/id/*`) và đăng nhập bằng `keycloak-js`.

## Vị trí trong hệ thống

- Mặt giao diện của Tầng 2 (`app/`, xem [docs/architecture.md](../../docs/architecture.md)), nằm trong dịch vụ `app` của `app/compose.yml` (`COMPOSE_FILE=docker-compose.yml:app/compose.yml` do `scripts/init-env.sh` ghi vào `.env`).
- `app/Dockerfile` chạy `npm test && npm run build` rồi chép `web/out` vào ảnh; `app/server/index.js` phát thư mục này bằng `@fastify/static`.
- `web/` và `server/` không import lẫn nhau; `app/eslint.config.js` chặn điều này, chúng chỉ nói chuyện qua HTTP.
- ADR liên quan: [0012 Next.js xuất tĩnh, BFF giữ Fastify](../../docs/adr/0012-nextjs.md), [0020 Giao diện mới bằng CSS thuần, Radix và Phosphor](../../docs/adr/0020-giao-dien-moi.md), [0025 Luồng mới](../../docs/adr/0025-luong-moi.md).

## Cấu trúc

| Tệp / thư mục | Việc của nó |
|---|---|
| `app/layout.js` | Khung gốc: nạp font `@fontsource` và các tệp CSS theo thứ tự lớp |
| `app/(main)/` | Trang công khai cho người dân, bọc trong `Shell group="public"`: `/` (cổng), `hoi-dap`, `thu-tuc`, `theo-doi`, `phieu`, `doc-giay`, `nguon`, `do-thi`, `id` |
| `app/(so)/` | Trang của Sở, bọc trong `Shell group="so"`: `so/hang-viec`, `so/duyet`, `so/tri-thuc`, `so/dieu-hanh`, `thiet-ke` (Xưởng, gồm `agent/` và `desk/`), `truy-cap-mcp` |
| `components/` | Thành phần dùng lại, chia theo việc: `answer/`, `ask/`, `basis/`, `checklist/`, `large/` (chữ lớn), `paper/`, `precheck/`, `shell/`, `so/`, `track/`, `ui/`; cùng `Shell.js`, `MicButton.js`, `ReadAloud.js` |
| `lib/` | Logic của trang và các hook `use*.js`, phần lớn có `*.test.js` đi kèm: `api.js` (gọi BFF, Keycloak), `nav.js` (menu, `pathGate` theo vai), `board.js`, `luongLayout.js`, `player.js`… |
| `app/globals.css`, `app/tokens.css`, `app/base.css`, `app/components.css`, `app/shell.css` | CSS thuần theo lớp `@layer reset, tokens, base, components, screens` |
| `app/screens/*.css` | CSS riêng từng màn, nằm trong lớp `screens`; `so.css` và `tri-thuc.css` nạp ở `app/(so)/layout.js` |
| `public/` | Tệp phát nguyên trạng: `giao-dien/` (tranh nền đầu trang chủ, chân trang, dải đầu trang và thanh bên của khu Sở, đều của nhóm thiết kế), `mau/` (tài liệu mẫu để đọc thử), `pcm-worklet.js` (thu âm micro), `silent-check-sso.html` (kiểm đăng nhập ngầm của `keycloak-js`) |
| `next.config.mjs` | Xuất tĩnh khi dựng; khi `next dev` thì chuyển `/api`, `/public`, `/id` sang BFF |

Trang của Sở không ẩn đi khi thiếu quyền: `pathGate` trong `lib/nav.js` mời đăng nhập hoặc báo thiếu vai. Xưởng và các màn khác được tả chi tiết trong [docs/architecture.md](../../docs/architecture.md).

## Chạy và kiểm thử

Các lệnh chạy trong `app/` (thư mục chứa `package.json`):

```bash
cd app && npm install && npm run dev   # http://localhost:5173, cần BFF đang chạy ở :8000
cd app && npm test                     # gồm web/lib/*.test.js, không cần Docker
cd app && npm run lint                 # ranh giới web/ và server/
cd app && npm run build                # xuất trang ra app/web/out/
```

- Với `npm run dev`, nút micro không chạy vì máy chủ phát triển của Next.js không chuyển tiếp WebSocket; thử micro ở http://localhost:8000.
- Luồng trình duyệt (Playwright, `e2e/*.spec.mjs`) cần stack Docker đang chạy: `./scripts/e2e-browser.sh` từ thư mục gốc. Xem bảng kiểm thử trong [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Cấu hình

- `NEXT_PUBLIC_KEYCLOAK_URL`: địa chỉ Keycloak, đóng vào trang lúc dựng (mặc định `http://localhost:8080`). `app/compose.yml` truyền nó làm build arg từ `KEYCLOAK_PUBLIC_URL` trong `.env`, nên mỗi instance dựng ảnh riêng.
- `BFF_URL`: chỉ dùng khi `npm run dev`, địa chỉ BFF để chuyển tiếp (mặc định `http://localhost:8000`).

Các biến còn lại thuộc BFF, xem mục «Cấu hình» trong [README gốc](../../README.md).

## Xem thêm

- [README gốc](../../README.md): cài đặt, tài khoản thử, hạn chế đã biết.
- [DESIGN.md](../../DESIGN.md): token, chữ, bố cục, thành phần và danh sách kiểm trước khi xong; mọi thay đổi giao diện theo tệp này.
- [docs/architecture.md](../../docs/architecture.md): luồng dữ liệu và từng màn.
- [docs/guides/chuyen-vien-so.md](../../docs/guides/chuyen-vien-so.md), [docs/guides/lanh-dao-so.md](../../docs/guides/lanh-dao-so.md): hướng dẫn dùng trang Sở.
