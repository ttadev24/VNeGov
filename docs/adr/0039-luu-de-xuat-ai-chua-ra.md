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
# ADR 0039: Lưu đề xuất AI chưa rà

Trạng thái: chấp nhận. Thiết kế: [docs/design/2026-11-24-xuong-bang-ra-design.md](../design/2026-11-24-xuong-bang-ra-design.md), mục 2 (phản mục tiêu 1, 2), mục 3 (B8) và mục 6; kế hoạch [R1](../design/2026-11-24-xuong-r1-plan.md).

## Bối cảnh

Kết quả AI phác ra ở Xưởng (trường tờ khai, quy tắc, bước quy trình) hiện nằm ở trình duyệt, nên tải lại trang hay đóng tab là mất công rà (B8, phản mục tiêu 2). Ngược lại, đề xuất chưa được người rà không được lọt vào gói trình (phản mục tiêu 1). Cần một chỗ lưu phía máy chủ mà gói duyệt không bao giờ đọc nhầm.

## Quyết định

- **Dùng chỗ sẵn có.** Tờ khai ở `api.service_readings`, thêm cột `dismissed_at` (null khi chưa bỏ). Quy tắc ở bảng mới `api.rule_suggestions` (migration `032_ai_suggestions.sql`), khoá chính `(service_code, created_by, article)`, không khoá ngoại tới `api.services` vì thủ tục mới chưa có dòng. Bước quy trình `ai` hay `unsourced` đã có trong bản nháp. Không đưa gì vào `services.draft`.
- **Gì là «đề xuất chưa rà».** Lần đọc tờ khai chưa áp dụng và chưa bỏ; đề xuất quy tắc chưa dùng và chưa bỏ; bước quy trình `ai` hay `unsourced`.
- **Khi nào mất.** Khi dùng, bỏ, hoặc phác lại: lần đọc tờ khai mới thay các lần cũ chưa áp dụng (đặt `dismissed_at`); đề xuất mới cho cùng điều luật thay đề xuất cũ (`ON CONFLICT … DO UPDATE`); dùng hoặc bỏ đề xuất quy tắc thì xoá dòng. Không tự hết hạn.
- **Riêng từng người.** Ai yêu cầu AI thì người đó thấy và rà. Việc trình chỉ bị chặn bởi đề xuất của chính người trình.
- **Chỉ BFF.** Bảng mới `REVOKE ALL … FROM app_user`, cấp `SELECT, INSERT, UPDATE, DELETE` cho `app_service`.

## Các cách đã cân nhắc

- **Một trường trong `services.draft` (không chọn).** Gói duyệt đọc bản nháp, nên phải tự lọc phần chưa rà ra; chỉ cần quên một chỗ là đề xuất lọt vào gói.
- **Một bảng chung `ai_suggestions` (không chọn).** Phải chuyển dữ liệu của `service_readings` sang và sửa các route đang đọc nó.

## Hệ quả

- Đề xuất là riêng từng người: hai chuyên viên cùng làm một thủ tục không thấy đề xuất của nhau.
- Lần đọc không bao giờ bị xoá: «bỏ» chỉ là đặt `dismissed_at`, nên `service_readings` vẫn là bảng lưu vết. Đề xuất quy tắc thì không phải lưu vết nên bị xoá khi dùng hoặc bỏ.
- Gói duyệt không đổi, vì không đọc hai chỗ lưu này.
- Không thêm thư viện, dịch vụ Docker hay biến cấu hình.
