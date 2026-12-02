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
# ADR 0028: Mục tri thức JSON-LD và sổ duyệt chỉ thêm

Trạng thái: chấp nhận. Mở rộng [ADR 0007](0007-so-ghi-postgresql.md) (sổ ghi chuỗi băm) và [ADR 0008](0008-json-ld.md) (dữ liệu liên kết).

## Bối cảnh

Một câu trả lời của Sở chỉ có giá trị lâu dài nếu người sau hỏi cùng câu được trả lời ngay, nếu giám khảo hay đơn vị ngoài đọc được nó như dữ liệu (không chỉ là một dòng trong cơ sở dữ liệu), và nếu mọi lần duyệt để lại vết không sửa được. Câu trả lời cũng phải ngừng được dùng khi điều luật nó trích hết hiệu lực. Thiết kế: [docs/design/2026-11-13-luong-moi-design.md](../design/2026-11-13-luong-moi-design.md), mục 7.4.

## Quyết định

**Mục tri thức** là một dòng `api.knowledge_items`: mã `KT-NNNN` (từ `api.next_knowledge_id()`), câu hỏi dạng chung do chuyên viên viết lại (không có thông tin cá nhân), câu trả lời, trích dẫn `[{kind: 'law'|'service', id}]`, thủ tục liên quan, người soạn, người duyệt, ngày duyệt và `replaced_by`. Bảng chỉ BFF đọc và chỉ các hàm `approve_answer` và `approve_draft` (định nghĩa bằng `SECURITY DEFINER`) tạo dòng mới.

**JSON-LD công khai tại `/id/hoi-dap/KT-NNNN`**, kiểu schema.org `Question` với `acceptedAnswer` là `Answer` (`text`, `citation` là các URI `/id/law/...` và `/id/service/...`), `dateCreated`, `x:approvedBy` và `isReplacedBy` khi đã bị thay. Mục đang dùng có trong `/id/graph.jsonld` và trang Đồ thị. `app/server/ld.js` (`knowledgeLd`) là nơi duy nhất dựng nó.

**Sửa một mục là tạo mục mới.** "Soạn bản cập nhật" mở một bản thảo loại `tri-thuc` đi qua `duyet-ban-thao`; khi duyệt, hàm SQL tạo mục `KT-` mới và đặt `replaced_by` trên mục cũ. Mục cũ giữ nguyên tại địa chỉ của nó và trỏ sang mục mới; chỉ mục mới đi vào RAG.

**Gắn cờ tính khi đọc, không lưu.** `flagItems` (`app/server/knowledge.js`) đánh dấu mục có điều luật trích hết hiệu lực trong vòng 120 ngày (hoặc đã hết) theo `lawTime`; kho tri thức và bảng điều hành hiện cờ. Từ ngày luật hết hiệu lực, RAG không trích mục đó nữa cho tới khi có bản cập nhật được duyệt (bước lọc theo hiệu lực ở [ADR 0029](0029-rag-theo-lien-ket.md)).

**Sổ duyệt chỉ thêm** là bảng `api.approval_events` (migration `020_approval_ledger.sql`): mỗi dòng có loại (`tra-loi`, `quy-tac`, `thu-tuc`, `tri-thuc`), mã tham chiếu, băm SHA-256 của nội dung đã duyệt (`content_hash`), người soạn, người duyệt (CHECK khác nhau), thời điểm, băm dòng trước và băm của chính nó. Trigger `forbid_approval_change` chặn UPDATE và DELETE. `api.verify_ledger()` đi lại cả chuỗi và báo dòng đầu tiên lệch; trang Điều hành có nút **Đối soát** (`POST /api/ledger/verify`, chỉ Lãnh đạo Sở). `content_hash` là SHA-256 của JSON chuẩn hoá (khoá sắp xếp) nên tính lại được từ nội dung hiện hành.

**Một giao dịch.** Khi duyệt, lưu câu trả lời, tạo mục, thay mục cũ và ghi dòng sổ cùng nằm trong một hàm SQL; hoặc cả bốn xảy ra, hoặc không việc nào.

## Hệ quả

- Giới hạn của sổ giống ADR 0007: chuỗi băm phát hiện sửa dữ liệu nhưng không ngăn quản trị viên cơ sở dữ liệu dựng lại cả chuỗi, và việc cắt bớt phần đuôi chuỗi không bị `verify_ledger` phát hiện.
- Mục tri thức chỉ nằm trong cơ sở dữ liệu, không nằm trong `app/data/`. Dựng lại cơ sở dữ liệu thì mất mục tri thức; vài mục minh hoạ được nạp lại bằng `./scripts/seed-demo.py` (câu hỏi minh hoạ và lịch sử dùng là dữ liệu minh hoạ, xem README).
- Tiêu đề mục là câu hỏi đã viết lại ở dạng chung. Nội dung gốc người dân gõ nằm ở `api.questions` và không vào mục tri thức.
