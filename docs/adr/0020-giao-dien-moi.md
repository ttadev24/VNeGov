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
# ADR 0020: Giao diện mới bằng CSS thuần, Radix và Phosphor

Trạng thái: chấp nhận

## Bối cảnh

M11 làm lại toàn bộ giao diện `app/web` theo hướng "công nghệ công sản cao cấp" ([thiết kế](../design/2026-11-10-giao-dien-moi-design.md), [DESIGN.md](../../DESIGN.md)). Giao diện cũ có hai bộ token chồng nhau trong một tệp CSS 1.133 dòng, font serif Fraunces và không có component dùng chung cho hộp thoại, menu, tab. Cần chọn cách dựng sao cho đồng bộ được mọi màn, đúng WCAG 2.2 AA, chạy được dưới dạng trang tĩnh (`next export`), và chỉ dùng thư viện có giấy phép OSI tương thích Apache-2.0.

## Quyết định

- **CSS thuần**, chia theo thứ tự `@layer reset, tokens, legacy, base, components, screens`; `legacy` chỉ tồn tại trong lúc chuyển dần. Token nằm ở `app/web/app/tokens.css`; component không đặt màu, bo góc hay bóng ngoài token.
- **`radix-ui` 1.8.1 (MIT)** làm nền cho hộp thoại, menu, tab, tooltip và accordion: giữ focus, phím và ARIA đúng mà không tự viết. Radix không mang kiểu, nên giao diện vẫn là của dự án.
- **`@phosphor-icons/react` 2.1.10 (MIT)** là bộ icon duy nhất, nét regular, nhập từng icon để bundle chỉ chứa icon được dùng.
- **`@fontsource/jetbrains-mono` 5.3.0 (OFL-1.1)** cho mã thủ tục, số hồ sơ, sha256 và dấu vân tay. Be Vietnam Pro (đã cài) dùng cho cả tiêu đề và thân.
- **Gỡ `@fontsource-variable/fraunces`.**

Giấy phép đọc từ metadata npm ngày 2026-11-10 và sẽ được kiểm lại từ tệp LICENSE trong `node_modules` khi cài, rồi ghi vào [COPYRIGHT.md](../../COPYRIGHT.md).

## Phương án đã cân nhắc

- **Tailwind v4 cùng shadcn/ui:** có sẵn component đẹp, nhưng phải viết lại mọi `className`, thêm công cụ dựng, và dễ ra giao diện "shadcn mặc định" mà nhiều đội thi khác cũng có.
- **Một bộ design system chính thức (Carbon, Fluent, GOV.UK Frontend):** đồng bộ ngay, nhưng mang nhận diện của tổ chức khác, nặng, và GOV.UK Frontend gắn với nhận diện chính phủ Anh.
- **`lucide-react` (ISC):** DESIGN.md cũ đã định dùng. Phosphor được chọn vì có nhiều nét hơn cho các khái niệm của dự án (con dấu, chứng thư, gói) và một họ nhất quán; cả hai đều tương thích giấy phép.
- **Tự viết hộp thoại và menu:** đã có lỗi focus ở các màn cũ; Radix giải đúng chuẩn với chi phí nhỏ.
- **GSAP cho chuyển động:** bị loại vì giấy phép không phải OSI. Chuyển động dùng CSS và View Transitions.

## Hệ quả

- Thêm ba gói phụ thuộc trực tiếp và bớt một. Radix kéo theo các gói `@radix-ui/*` gián tiếp, đều MIT.
- Mọi màn dùng chung một bộ component, nên một sửa đổi về kiểu chỉ làm một chỗ.
- Bật chế độ tối sau này chỉ cần thêm một khối biến vai trò (DESIGN.md mục 8).
- Trong lúc chuyển dần qua bảy PR, CSS cũ nằm trong `@layer legacy`, đứng trước các lớp mới nên không đè lên chúng, để màn chưa làm không vỡ; PR cuối xoá lớp này.
