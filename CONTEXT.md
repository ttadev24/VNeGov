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

**Yêu cầu hỗ trợ**:
Yêu cầu người dân gửi để cán bộ Một cửa hỗ trợ trực tiếp, kèm đoạn hội thoại, phường và số gọi lại (tùy chọn).
_Tránh_: yêu cầu gọi lại, ticket

**Câu hỏi chuyển đến**:
Câu trợ lý chưa có căn cứ trả lời, hệ thống tự chuyển cho cán bộ; không có người gửi. Khác **Yêu cầu hỗ trợ**.

**Mã theo dõi**:
Chuỗi ngẫu nhiên không đoán được, server cấp khi gửi **Yêu cầu hỗ trợ**; người chưa đăng nhập dùng nó để xem trạng thái.

**Tiến độ hồ sơ**:
Các bước của thủ tục mà một hồ sơ đã qua, đang ở và sắp tới, kèm hạn bằng lời; người dân xem ở Hồ sơ của tôi. Chỉ hạn của cả hồ sơ, không có hạn từng bước.
_Tránh_: trạng thái chi tiết

**Chế độ người cao tuổi**:
Cách hiển thị riêng cho ba luồng của người dân (Hỏi đáp, Tạo hồ sơ, Hồ sơ của tôi): chữ lớn, mỗi màn hình một việc; bật theo từng máy.
_Tránh_: giao diện người già

### Xưởng thủ tục (phía Sở)

**Bảng rà**:
Màn một cột của một thủ tục trong Xưởng: tên, «Còn N việc trước khi trình», nút Trình duyệt và năm **Thẻ**. Thay thanh 7 bước cũ.
_Tránh_: wizard, trình hướng dẫn

**Thẻ**:
Một phần của thủ tục trên **Bảng rà** (Thông tin, Giấy tờ và tờ khai, Quy tắc, Quy trình, Chạy thử), mang một trạng thái bằng chữ và một việc kế tiếp.
_Tránh_: bước, tab

**Đề xuất chưa rà**:
Kết quả AI phác mà chuyên viên chưa dùng, sửa hay bỏ: lần đọc tờ khai chưa áp dụng, đề xuất quy tắc, bước quy trình chưa giữ. Không bao giờ vào gói trình.
_Tránh_: bản nháp AI, gợi ý

**Phác thủ tục**:
Một lần bấm cho AI cục bộ đọc tài liệu đã thả và điền bốn việc: thông tin chung, tờ khai, quy trình, quy tắc. Chỉ sinh **Đề xuất chưa rà**, không tự áp dụng.

## Quan hệ

- Một **Khách** tạo tối đa một số hồ sơ có giới hạn; mọi hồ sơ đó là **Dữ liệu thử**.
- Một **Yêu cầu hỗ trợ** thuộc về một phường (hoặc chưa có phường) và chỉ cán bộ Một cửa của phường đó thấy; người gửi chưa đăng nhập chỉ xem trạng thái bằng **Mã theo dõi**.
- Hồ sơ của **Tài khoản thử** là dữ liệu bình thường, không phải **Dữ liệu thử**.

## Ví dụ hội thoại

> **Dev:** "Khán giả quét QR rồi đăng nhập `dan.an` để nộp thử được không?"
> **Đội:** "Không. `dan.an` là **Tài khoản thử** cho kịch bản trình diễn; khán giả bấm 'Dùng thử với tư cách khách' để thành một **Khách** riêng, hồ sơ của họ là **Dữ liệu thử**."

## Điểm mơ hồ đã giải

- "tài khoản thử" từng có thể hiểu là cả tài khoản cố định lẫn tài khoản khách — đã tách: **Tài khoản thử** là cố định, **Khách** là tạm.
