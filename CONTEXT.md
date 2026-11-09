<!--
============================================================================
VNeGov — Chính Quyền Số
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
# VNeGov – Bảng thuật ngữ

Các từ dùng chung giữa đội, tài liệu và code. Chỉ là bảng thuật ngữ, không phải đặc tả.

## Ngôn ngữ

### Người dùng phía người dân

**Tài khoản thử**:
Tài khoản cố định có sẵn trong realm (`dan.an`, `dan.binh`, `motcua.saigon`…), liệt kê ở trang đăng nhập, dành cho đội trình diễn và giám khảo.
_Tránh_: tài khoản demo, tài khoản mẫu

**Khách**:
Tài khoản người dân tạm, mỗi khán giả một tài khoản, tạo bằng một lần bấm, tự hết hạn và tự dọn.
_Tránh_: người dùng ẩn danh, tài khoản dùng thử

**Dữ liệu thử**:
Hồ sơ và giấy do **Khách** tạo; mang nhãn "DỮ LIỆU THỬ" và bị dọn khi **Khách** hết hạn.

## Quan hệ

- Một **Khách** tạo tối đa một số hồ sơ có giới hạn; mọi hồ sơ đó là **Dữ liệu thử**.
- Hồ sơ của **Tài khoản thử** là dữ liệu bình thường, không phải **Dữ liệu thử**.

## Ví dụ hội thoại

> **Dev:** "Khán giả quét QR rồi đăng nhập `dan.an` để nộp thử được không?"
> **Đội:** "Không. `dan.an` là **Tài khoản thử** cho kịch bản trình diễn; khán giả bấm 'Dùng thử với tư cách khách' để thành một **Khách** riêng, hồ sơ của họ là **Dữ liệu thử**."

## Điểm mơ hồ đã giải

- "tài khoản thử" từng có thể hiểu là cả tài khoản cố định lẫn tài khoản khách — đã tách: **Tài khoản thử** là cố định, **Khách** là tạm.
