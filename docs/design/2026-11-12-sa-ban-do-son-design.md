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

# Sa bàn đỏ son: trang `/` và khung chung

Mockup đã duyệt ngày 2026-11-12: `docs/design/mockup/sa-ban-do-son.html`. Tài liệu này sửa một số quyết định của M11 (`2026-11-10-giao-dien-moi-design.md`). Quyết định nào không nhắc ở đây thì giữ nguyên.

## 1. Vì sao

Trang `/` của M11 kể đúng câu chuyện gói thủ tục, nhưng trên máy chiếu chưa đủ điểm nhớ. Nhóm cần một khoảnh khắc nhìn là hiểu: Sở ký một lần, mọi xã, phường cùng dùng. Nhóm cũng cần một thanh đầu trang trông như cổng của chính quyền.

## 2. Phạm vi

**Làm trong PR này:**
- Trang `/`.
- Khung chung: dải đầu trang, thanh đầu trang có điều hướng ngang, nút "Chữ lớn".

**Không làm:**
- Các màn khác (Hỏi đáp, Thủ tục, Hồ sơ, Cán bộ, Xưởng, Kho, Minh bạch). Chúng giữ giao diện hiện có và chuyển dần ở các PR sau theo mục 6 của M11.
- Không đổi API.
- Không thêm thư viện: `radix-ui` 1.8.1 đã có.

**Điều coi là thất bại:**
- Trang hiện một con số hay một trạng thái mà máy chủ không trả về.
- Mất lối vào một ứng dụng đang có.
- Trang chỉ đúng với TP. Hồ Chí Minh.

## 3. Quyết định

| # | Chủ đề | Quyết định | Sửa M11 |
|---|---|---|---|
| S1 | Phạm vi | Trang `/` và khung chung trong một PR; các màn khác giữ nguyên | – |
| S2 | Dải đầu trang | Dải đỏ đậm, có vạch vàng ở dưới, chứa nhãn instance (mã, tên, số xã, phường) thay cho nhãn trên thanh đỉnh. Không ghi "dữ liệu thử", vì câu đó không đúng với mọi bản cài | D5 |
| S3 | Điều hướng | Bỏ sidebar ở màn rộng. Thanh đầu trang có thương hiệu (con dấu và "VNeGov / Chính quyền số"), bốn nhóm `NAV_GROUPS` nằm ngang, ô tìm D20 và tài khoản. Nhóm có một mục là liên kết; nhóm nhiều mục là menu thả xuống (Radix DropdownMenu). Dưới 1024px giữ ngăn trượt và thanh dưới | D5 |
| S4 | Nút "Chữ lớn" | Là công tắc của chế độ người cao tuổi đang có, chuyển từ thanh `.elderly-switch` lên thanh đầu trang. Chỉ hiện ở `/` và các trang người dân (`ELDERLY_PATHS`), là nơi chế độ này có tác dụng. Bật ở `/` thì sang `/hoi-dap` (D35) | D47 giữ nguyên |
| S5 | Hero | Nhãn nơi (`/public/instance` `place`). Tiêu đề ba dòng "Sở ký một lần. / N xã, phường / cùng áp dụng.", N là số phần tử của `/public/areas`; đọc không được thì dòng giữa là "Mọi xã, phường". Ô hỏi lớn "Bạn cần làm thủ tục gì?" với nút "Hỏi", gửi `/hoi-dap?hoi=` (D37). Câu hỏi nhanh theo thủ tục chuyển sang danh sách thủ tục ở cột phải (S6) | D25, D31 |
| S6 | Sa bàn | Bỏ. Bản 3D (three.js) rồi bản đồ 2D trên canvas đều đã làm và chạy thật ngày 2026-11-12, nhưng nhìn không hợp với trang, nên trang `/` bỏ hẳn khối này. Cột phải của hero là danh sách gọn "Thủ tục có sẵn": tên của năm thủ tục đầu trong `/public/services`, không khung thẻ, không lệ phí, thời hạn hay nút (bản có đủ các thông tin đó bị chê là quá nhiều chữ ngày 2026-11-12). Bấm một tên là gửi câu "<tên> cần những giấy tờ gì?" sang Hỏi đáp; cuối danh sách là "Xem cả N thủ tục" tới `/thu-tuc` (D41). Không ghi "hay dùng" vì hệ thống không đo thủ tục nào được dùng nhiều. Không đọc được danh sách thì danh sách nói vậy, không bịa dòng nào. Dải hành trình cũ của M11 cũng không quay lại | D25 |
| S7–S9 | Lời, bố cục và số lần chạy của sa bàn | Bỏ cùng S6 | – |
| S10 | Màu | Không thêm chỗ dùng đỏ nào ngoài D3 | D3 |
| S11 | "Mỗi vai một cửa" | Thay bento D33 bằng ba cửa (Người dân lớn bên trái; Cán bộ xã, phường; Sở và Bộ) cộng một hàng Minh bạch và kỹ thuật. Mọi ô của bento giữ lối vào và số liệu thật (D32, D39, D40). Không có nội dung ví dụ: không có câu trả lời mẫu, hồ sơ mẫu hay hàng đợi mẫu | D33 |
| S12 | Trạng thái hệ thống | Giữ nguyên D34 | – |
| S14 | Trang đăng nhập Keycloak | Theme `vnegov` dựa trên `keycloak.v2` (PatternFly 5 của Keycloak) thay cho `keycloak` cũ, chỉ thêm CSS và một script nhỏ (`js/giao-dien.js`) giữ trang ở màu sáng (`keycloak.v2` tự bật giao diện tối theo máy, theme này chỉ có màu sáng) và viết chữ cho panel đỏ. Trang vừa đúng một màn hình, không cuộn: màn rộng chia đôi, bên trái panel đỏ có vạch vàng, con dấu, "Chính quyền số" và một câu nói ai đăng nhập ở đây làm được gì; bên phải thẻ gồm form và danh sách tài khoản thử, danh sách cuộn trong cột của nó. Trên điện thoại chỉ còn thương hiệu, form và danh sách cuộn bên trong. nền sáng, dải đỏ có vạch vàng ở đỉnh, con dấu VNeGov cạnh tên, thẻ trắng bo 16px, ô nhập 48px, nút đỏ, con dấu chìm ở góc. Câu chữ tiếng Việt nằm ở `messages/messages_en.properties` của theme, vì Keycloak không có bản tiếng Việt và realm không bật đa ngôn ngữ. Không chép template FreeMarker của Keycloak. Font là font hệ thống (Keycloak không có Be Vietnam Pro) | D28 |
| S13 | DESIGN.md | Tệp đã bị gỡ ở `c7852df`. Không tạo lại; tài liệu này và M11 là chuẩn cho các màn đã làm | – |

## 4. Ngôn ngữ

- **Màu:** token sẵn có: nền `--ink-50`, chữ `--ink-900`, đỏ `--brand-500`. Thêm `--strip` (`--brand-800`) và `--strip-line` (vàng `#d9a521`) cho dải đầu trang.
- **Chữ:** Be Vietnam Pro, tiêu đề 700 với chữ sát (−0.04em). Font chỉ cài các độ đậm 400–700, nên không dùng 800.
- **Bo góc:** theo D11.
- **Tên lớp CSS:** lớp mới có tiền tố riêng (`portal-`, `door-`, `head-`) để không trùng `legacy.css`.

## 5. Kiểm tra

- `cd app && npm test`, `npm run lint`, `uvx reuse lint`.
- Chạy stack thật và mở bằng trình duyệt ở 1440px, 1280×720 và 390px, cả chế độ thường và người cao tuổi. Thử chưa đăng nhập và tài khoản Sở, một ngày trong quá khứ chưa có gói, và mỗi nhóm một trang chưa làm lại dưới thanh đầu trang mới.
- Console không có lỗi.
- Người dùng xem bản chạy thật rồi mới push và mở PR.
