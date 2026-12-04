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
# ADR 0042: Trang tài liệu bằng Fumadocs trong `site/`

Trạng thái: chấp nhận.

## Bối cảnh

Ban giám khảo OLP 2026 chấm repo từ ngày 07/12/2026, và người muốn đóng góp cần một chỗ đọc nhanh: VNeGov giải quyết vấn đề gì, cài và chạy từ mã nguồn ra sao, dữ liệu lấy từ đâu theo giấy phép nào, đóng góp thế nào. Tài liệu hiện nằm rải ở `README.md`, `CONTRIBUTING.md`, `docs/` và `app/data/README.md`, đọc trên GitHub thì thiếu mục lục, thiếu tìm kiếm và không có trang chủ nào giới thiệu được dự án trong vài giây.

Rủi ro chính là tài liệu nói khác với mã hay dữ liệu: số phường, lệ phí, thời hạn và câu trích điều luật gõ tay trên trang sẽ lệch với `app/data` sau lần cập nhật đầu tiên. Trang mới cũng không được làm đỏ `reuse lint` hay `npm test` của `app/`.

## Quyết định

- **Một ứng dụng Next.js riêng trong `site/`**, dùng Fumadocs (`fumadocs-core`, `fumadocs-ui`, `fumadocs-mdx`) và Tailwind CSS v4. Có `package.json` và `package-lock.json` riêng, không import gì từ `app/`, giữ ranh giới của `app/`. Next.js và React cùng phiên bản với `app/` để nhóm chỉ nắm một bộ khung.
- **Xuất tĩnh** (`output: 'export'`) với tìm kiếm tĩnh của Fumadocs, chạy bằng `zbsearch` (bản fork của Orama, Apache-2.0, gói phụ thuộc của `fumadocs-core`): trang không cần máy chủ và không gọi mạng ngoài lúc chạy. Font từ `@fontsource`, icon từ `@phosphor-icons/react` như `app/` (ngoại lệ logo ở dưới); khung trang tài liệu của Fumadocs (thanh bên, hộp tìm kiếm, mục lục) tự mang icon `lucide-react` (ISC) bên trong `fumadocs-ui`, mã của `site/` không import gói này.
- **Đăng lên GitHub Pages** bằng workflow `.github/workflows/pages.yml` khi push vào `main`, tại `https://ttadev24.github.io/VNeGov/`. `basePath` lấy từ biến môi trường `BASE_PATH` và để trống khi chạy ở máy. Job `site` trong `ci.yml` build trang cho mỗi push và PR.
- **Một nguồn sự thật qua `site/scripts/sync.mjs`.** Lúc build, script đọc `app/data` (địa giới, thủ tục, điều luật) và `docs/adr` để sinh dữ liệu trang chủ vào `site/.generated/`, và chép các tài liệu có sẵn (ADR, hướng dẫn vai, kịch bản demo, kiến trúc, dữ liệu cần xác minh, `CONTRIBUTING.md`) sang `site/content/docs/`: bỏ khối header giấy phép, sửa link tương đối, thêm frontmatter. Bản sinh ra không commit; bản trong `docs/` vẫn là bản gốc. Số liệu và câu trích trên trang chủ không gõ tay.
- **Logo dự án nguồn mở ở dải công nghệ và ô kiến trúc của trang chủ.** Người dùng chọn phương án này ngày 01/12/2026, theo bản mockup đã chốt. Logo lấy nguyên bản từ `simple-icons` 16.39.0 (CC0-1.0), giữ màu hãng; logo màu `#000000` theo màu mực của trang. `DESIGN.md` thêm một ngoại lệ hẹp cho cấm chép logo: chỉ logo dự án nguồn mở mà hệ thống dùng, chỉ ở `site/`. Tên công nghệ vẫn viết bằng chữ (font mono) cạnh logo; công nghệ không có trong `simple-icons` (Apache APISIX, vì không dùng logo Apache chung; PostgREST, Flowable, SeaweedFS, Tesseract, pgvector, JSON-LD) giữ icon Phosphor. Nhãn hiệu thuộc chủ sở hữu của chúng (theo `DISCLAIMER.md` của gói), ghi ở `COPYRIGHT.md` và `README.md`; logo không hàm ý các dự án đó bảo trợ VNeGov.
- **Bổ sung 04/12/2026: logo trong sơ đồ kiến trúc của README.** Người dùng yêu cầu `docs/assets/kien-truc.svg` dùng logo thật của từng công nghệ. Ngoài `site/`, ngoại lệ này chỉ áp cho tệp đó: logo có trong `simple-icons` lấy nguyên bản như trên; Apache APISIX, PostgREST, Flowable và SeaweedFS (không có trong `simple-icons`) lấy logo đăng trong repo của chính dự án theo commit cố định, chỉ cắt khung, không đổi màu hay hình. Tesseract không có logo chính thức nên giữ icon vẽ tay. Nguồn và giấy phép từng tệp ghi ở `COPYRIGHT.md`; giao diện `app/` và `site/` không đổi.
- **`site/` là bề mặt riêng trong `DESIGN.md`** (mục 9): chỉ có nền sáng như `app/`, nhưng có nền ánh đỏ trôi và danh sách chuyển động của trang chủ, những thứ mục 1 và mục 3 không cho ở `app/`. Mục này được viết trước khi làm giao diện.
- **JavaScript ESM**, không TypeScript, như `app/`. `scripts/check-header.sh` kiểm header của tệp `.js` và `.mjs` nhưng bỏ qua `.jsx` và `.mdx`, nên header của các component và trang được kiểm khi review. Hiệu ứng trang chủ viết bằng CSS và JS thuần; không thêm GSAP, three.js hay Motion.

## Các cách đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| **A. Thư mục `site/` trong repo VNeGov, Fumadocs** (đã chọn) | Ban giám khảo thấy ngay trong repo dự thi; tài liệu đi cùng mã; cùng Next.js và React với `app/` | Phải theo luật header, REUSE, `COPYRIGHT.md`, ADR, PR và CI của repo |
| B. Repo riêng `docs-vnegov` (loại) | Tự do hơn, không đụng repo dự thi | Nội dung chép ra ngoài nên dễ lệch với mã và dữ liệu; ban giám khảo có thể không tính vào repo |
| C. Docusaurus (loại) | Trưởng thành, nhiều tiện ích | Không cùng Next.js và React với `app/`, thêm một bộ khung và một bộ phụ thuộc nữa cho nhóm |
| D. VitePress (loại) | Nhẹ, nhanh | Dựa trên Vue, không cùng Next.js và React với `app/`, không dùng lại được component và cách viết của repo |

## Hệ quả

- Thêm thư viện cho riêng `site/` (gồm `simple-icons`, CC0-1.0, chỉ các icon được import mới vào gói): mỗi thư viện có dòng trong bảng «Trang tài liệu (site/)» của `COPYRIGHT.md` và mục «Giấy phép» của `README.md`, cùng commit với `package.json`. Phiên bản ghim chính xác. Không thêm biến môi trường nào cho `app/`, không đụng Docker Compose của hệ thống.
- Tài liệu gốc trong `docs/` vẫn là nơi sửa; đổi ở đó thì trang đổi theo ở lần build kế tiếp. Link tương đối trỏ tới tệp không được đăng đổi thành link GitHub `blob/main`, không thành link chết.
- Tìm kiếm tĩnh của Fumadocs (`zbsearch`, bản fork của Orama) giữ bộ tách từ đa ngôn ngữ mặc định của Fumadocs: chỉ mục không đặt `language` riêng cho tiếng Việt.
- Chủ repo phải bật GitHub Pages (nguồn: GitHub Actions) trong cài đặt repo thì trang mới lên. Đổi tên repo hay đăng dưới đường dẫn khác thì đổi `BASE_PATH`.
- `README.md` vẫn giữ lệnh cài chính thức; trang chỉ dẫn link và không thay README.
