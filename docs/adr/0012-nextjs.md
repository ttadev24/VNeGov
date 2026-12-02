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
# ADR 0012: Giao diện dùng Next.js, xuất trang tĩnh, BFF giữ Fastify

Trạng thái: chấp nhận.

## Bối cảnh

Giao diện cũ viết bằng Vue 3 và Vite, tự điều hướng bằng hash trong `App.vue`. Sắp có nhiều màn hình mới, đội cần cấu trúc rõ theo trang và kho thư viện React.

## Quyết định

- Giao diện dùng Next.js và React trong `app/web`. Mỗi trang là một thư mục trong `app/web/app`; đường dẫn là đường dẫn thật (`/thu-tuc`, `/ho-so`), không còn `#/`.
- Chế độ `output: 'export'`: `npm run build` sinh trang tĩnh vào `app/web/out`, BFF Fastify phục vụ các tệp này. Production không chạy server Next.js, nên image và cách triển khai giữ nguyên một tiến trình Node.
- Trang chạy phía trình duyệt sau khi Keycloak khởi tạo. Không dùng render phía server, vì dữ liệu nằm sau đăng nhập và đi qua BFF.
- Hai trang nhận mã trong đường dẫn là `/id/...` và `/v/<mã>`. BFF trả chung tệp `id.html` và `v.html`, trang đọc mã từ địa chỉ.
- Next.js xuất tệp `thu-tuc.html` cạnh thư mục `thu-tuc/`, nên BFF khai báo route riêng cho từng trang. `scripts/e2e.sh` mở từng trang để giữ điều này.
- Không dùng `next/font/google` vì tải tệp khi build; font vẫn lấy từ gói `@fontsource`.
- Tắt telemetry của Next.js khi build image (`NEXT_TELEMETRY_DISABLED=1`).

## Hệ quả

- Next.js, React là thư viện lúc build và nằm trong `devDependencies`, được loại khỏi image bằng `npm prune --omit=dev`.
- Hai gói Next.js kéo theo khi build không phải MIT: `caniuse-lite` (CC-BY-4.0, dữ liệu tương thích trình duyệt) và `@img/sharp-libvips-*` (LGPL-3.0-or-later, tùy chọn, chỉ dùng cho `next/image`, dự án tắt bằng `images.unoptimized`). Cả hai không nằm trong repo và không nằm trong image. Khai báo tại `COPYRIGHT.md`.
- Chưa build thử trên ARM64. Lockfile có sẵn `@next/swc-linux-arm64-musl`; cần kiểm trên máy ARM64 như ADR 0011.

## Giấy phép

Next.js: MIT. React, React DOM: MIT.
