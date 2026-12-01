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
# ADR 0005: Flowable cho động cơ quy trình

Trạng thái: chấp nhận

## Bối cảnh

Mục tiêu "một file BPMN là một dịch vụ mới": thêm quy trình của Phòng CTSV mà không sửa mã. Cần form sinh từ định nghĩa, nhóm người được phép khởi tạo, việc cho người, và bước tự động do ứng dụng (không phải động cơ) thực hiện, như sàng lọc bằng AI và cấp giấy.

## Quyết định

Dùng Flowable REST 7.1, chỉ được gọi qua cổng bằng token `vnegov-bff`. Ứng dụng đọc từ BPMN: trường form (`flowable:formProperty`), quyền khởi tạo (`flowable:candidateStarterGroups`), nhóm xử lý (`flowable:candidateGroups`) và cấu hình bước (`dataObject`). Bước tự động là `flowable:type="external-worker"`; worker chạy trong BFF, lấy việc qua `/workflow-jobs` theo `topic` (`ai-screen`, `issue-document`). Worker lỗi thì việc vẫn hoàn thành với `workerError` và quy trình chuyển cho người.

## Phương án đã cân nhắc

- **Camunda 7 Community:** cùng họ và cùng khả năng; chọn Flowable vì có sẵn REST API và external worker API ngay trong image `flowable-rest`.
- **Camunda 8 (Zeebe) tự quản:** nặng hơn (nhiều thành phần) và giấy phép là loại nguồn mở có điều kiện, không phải giấy phép OSI.
- **Tự viết máy trạng thái trong BFF:** nhanh nhưng mất lợi thế "đổi quy trình bằng file" và công cụ vẽ BPMN có sẵn.

## Giấy phép

Apache-2.0.

## Hệ quả

- Flowable chạy với tài khoản quản trị và không có khái niệm người dùng của ta, nên BFF phải kiểm tra quyền trên từng task (`allowedTask`) và cổng chặn mọi token khác `vnegov-bff`.
- Một số quy ước nằm trong mã BFF chứ không phải Flowable: biến `decision` (và `action` ở bước phân loại) của hai quy trình `vong-tra-loi` và `duyet-ban-thao` (xem [ADR 0027](0027-vong-tra-loi-flowable.md)); các biến `initiator`, `aiVerdict` và mã kết thúc `end-approved`/`end-rejected` của ứng dụng cũ không còn.
- Flowable khởi động chậm (khoảng 1 phút) và dùng cơ sở dữ liệu `flowable` riêng trong cùng PostgreSQL.
