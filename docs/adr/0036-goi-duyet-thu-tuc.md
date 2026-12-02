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
# ADR 0036: Duyệt một thủ tục cùng quy tắc và quy trình như một gói

Trạng thái: chấp nhận. Bổ sung cho [ADR 0010](0010-thiet-ke-thu-tuc.md) và [ADR 0035](0035-phac-quy-trinh.md). Thiết kế: [docs/design/2026-11-20-xuong-thu-tuc-design.md](../design/2026-11-20-xuong-thu-tuc-design.md).

## Bối cảnh

Một thủ tục có ba bản thảo: thông tin thủ tục (`thu-tuc`), bộ quy tắc (`quy-tac`) và quy trình (`quy-trinh`). Duyệt riêng từng phần thì thủ tục có thể có hiệu lực ngày mai còn quy tắc áp dụng ngay, nên người dân gặp một thủ tục mới với quy tắc cũ (hoặc ngược lại). Thủ tục đã có bản theo ngày hiệu lực (`api.service_versions`), còn quy tắc và quy trình thì thay ngay lúc duyệt.

## Quyết định

- **Một gói, một lần duyệt.** Ba bản thảo của cùng một thủ tục chia sẻ cột `drafts.bundle`. Lãnh đạo Sở duyệt hoặc trả cả gói bằng `POST /api/bundles/:id/approve` và `/return` (lý do 5 đến 500 ký tự); lỗi ở một phần thì cả gói không đi tiếp. Sổ duyệt vẫn ghi một dòng cho mỗi phần, không đổi định dạng.
- **Quy tắc và quy trình có phiên bản theo ngày.** `api.service_rule_versions` và `api.service_workflow_versions` giữ bản duyệt kèm ngày hiệu lực; phần không ghi ngày hoặc đã đến hạn có hiệu lực ngay khi duyệt; chỉ phần ghi ngày tương lai chờ trong bảng phiên bản, và tác vụ mỗi giờ nâng cả ba loại (thủ tục, quy tắc, quy trình) tới ngày. Một thủ tục lỗi khi nâng không chặn quy tắc và quy trình đến hạn.
- **Một ngày hiệu lực cho cả gói.** Ngày của phần thủ tục áp cho mọi phần.
- **Màn duyệt hiện một thẻ** «Gói thủ tục» với ba phần theo thứ tự thủ tục, quy tắc, quy trình; bản thảo lẻ không có `bundle` vẫn là thẻ riêng.

## Phương án đã cân nhắc

- **Duyệt từng phần riêng (giữ nguyên).** Đơn giản nhất nhưng cho phép trạng thái nửa mới nửa cũ mà người dân thấy được.
- **Loại bản thảo mới `goi`.** Phải sao chép nội dung ba phần vào một thân và viết lại các phép kiểm theo loại; mất ràng buộc và chỉ mục của từng loại. Cột `bundle` dùng lại nguyên các phép kiểm và sổ duyệt.

## Hệ quả

- Quy tắc và quy trình đã duyệt có thể chờ đến ngày hiệu lực; trợ lý dùng bản đang hiệu lực, không phải bản mới nhất.
- Hạn chế: một thủ tục có tối đa một gói mở; phần đang chờ duyệt ngoài gói chặn việc trình gói (409).
- Bản thảo lẻ cũ vẫn duyệt được như trước, nên không cần di chuyển dữ liệu.
