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
# ADR 0010: Trình thiết kế thủ tục sinh luồng Flowable từ một mẫu BPMN

Trạng thái: chấp nhận. Phần luồng (sinh một quy trình Flowable `svc-<mã>` từ mẫu BPMN và xuất bản thẳng) Đã thay bởi [ADR 0025](0025-luong-moi.md): hồ sơ nộp ở phường bị bỏ, Flowable chạy hai quy trình cố định ([ADR 0027](0027-vong-tra-loi-flowable.md)) và thủ tục chỉ lên bản đang dùng sau khi Lãnh đạo Sở duyệt. Việc chạy thử quy trình trên Flowable nay do [ADR 0038](0038-chay-thu-tren-flowable.md). Phần thông tin thủ tục, giấy tờ, căn cứ và rào chắn xuất bản vẫn đúng.

## Bối cảnh

Cán bộ nghiệp vụ (vai trò `designer`) cần tạo hoặc sửa một thủ tục cấp xã (giấy tờ, lệ phí, thời hạn, các trường tờ khai, căn cứ pháp lý) mà không phải vẽ BPMN hay nhờ lập trình viên. Thủ tục xuất bản phải dùng được ngay: có trong danh mục, có biểu mẫu nộp, có URI JSON-LD (ADR 0008) và được trợ lý tìm thấy (ADR 0009). Mọi thủ tục cấp xã ở đây có cùng một luồng: tiếp nhận → AI ghi chú → cán bộ duyệt, yêu cầu bổ sung hoặc từ chối → (nếu có) cấp giấy.

## Quyết định

- Thủ tục là một bản ghi JSON-LD `GovernmentService` (`api.services.jsonld`). Luồng Flowable được sinh từ **một** mẫu BPMN có tham số (`app/processes/template/ward-service.bpmn20.xml.tpl`): chỉ phần `formProperty` của bước nộp (các trường tờ khai) và tên, mã thủ tục thay đổi; các bước duyệt giữ nguyên. Không có trình vẽ BPMN.
  - Ghi chú 2026-11-07: mẫu BPMN này đã được thay bằng BPMN sinh từ luồng `luong.yaml` của từng thủ tục (`toBpmn` trong `app/server/toBpmn.js`), xem [thiết kế M04](../design/2026-11-07-ba-vai-design.md).
- Xuất bản (`publish` trong `app/server/designer.js`): kiểm tra hợp lệ → triển khai BPMN qua API Flowable của Tầng 1 (`/workflow`), bỏ qua nếu bản đang chạy sinh từ đúng XML này (tên deployment mang mã băm của XML) → ghi bản ghi `xuat-ban` → cập nhật đoạn văn RAG. Lưu nháp nằm ở cột `draft` riêng, nên sửa nháp không gỡ bản đang chạy.
- Rào chắn (poka-yoke), kiểm ở BFF (giao diện hiển thị danh sách lỗi BFF trả về): không xuất bản nếu thiếu giấy tờ bắt buộc, thiếu căn cứ pháp lý hoặc căn cứ không có trong kho điều luật; mã trường không trùng biến hệ thống (`RESERVED`); thời hạn theo ISO 8601; lệ phí là số nguyên không âm. Giá trị đưa vào XML được lọc ký tự và thoát (escape).
- Kéo thả các trường tờ khai và giấy tờ tự viết với SortableJS. Giao diện đã chuyển từ Vue sang Next.js, xem ADR 0012.

## Phương án đã cân nhắc

- **bpmn-js / form-js:** giấy phép bpmn.io không thuộc OSI (bắt buộc hiển thị logo bpmn.io), nên loại theo ràng buộc của repo.
- **Cho vẽ BPMN tự do:** linh hoạt hơn, nhưng cán bộ phường không phải người mô hình hóa quy trình, và một luồng vẽ sai có thể bỏ qua bước duyệt. Một mẫu cố định giữ nguyên tắc "AI không duyệt, cán bộ duyệt" cho mọi thủ tục.
- **Không dùng Flowable cho thủ tục mới (chỉ lưu trạng thái trong bảng):** phải viết lại hàng đợi, giao việc và hẹn giờ mà Tầng 1 đã có, và thủ tục mới sẽ chạy khác bốn thủ tục gốc.

## Giấy phép

SortableJS: MIT. Flowable: Apache-2.0.

## Hệ quả

- Thủ tục cần luồng khác (thêm bước lãnh đạo ký, liên thông nhiều cơ quan) phải sửa mẫu, tức sửa mã. Đặc tả đã bỏ bước "lãnh đạo ký" (mục 5.3), nên hiện chưa cần.
- Mỗi lần xuất bản nội dung khác tạo một phiên bản định nghĩa quy trình mới trong Flowable; hồ sơ đang chạy giữ phiên bản cũ.
- Hai người cùng tạo một mã thủ tục mới cùng lúc thì người thứ hai nhận lỗi 502 (đã ghi `shortcut` trong mã).
