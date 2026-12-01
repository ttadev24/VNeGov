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
# ADR 0029: RAG đi theo liên kết JSON-LD một bước và lọc theo hiệu lực

Trạng thái: chấp nhận. Mở rộng [ADR 0009](0009-rag-trich-dan.md).

## Bối cảnh

Truy xuất vector chỉ trả những đoạn giống câu hỏi về mặt chữ. Một câu về lệ phí kết hôn có thể trúng đoạn của thủ tục mà không trúng điều luật quy định lệ phí; một câu giống một mục tri thức đã được Sở duyệt có thể trúng điều luật mà không trúng mục đó. Dữ liệu đã có liên kết sẵn (JSON-LD của thủ tục trích điều luật, mục tri thức trích điều luật và thủ tục), nên có thể đi theo chúng thay vì thêm một mô hình xếp hạng. Thiết kế: [docs/design/2026-11-13-luong-moi-design.md](../design/2026-11-13-luong-moi-design.md), mục 10.

## Quyết định

**Kho đoạn** gồm khoản điều luật (`article`), thủ tục đang dùng kèm quy tắc đã duyệt dạng chữ (`service`), mô tả địa giới (`area`) và mục tri thức đang dùng (`hoi-dap`, loại mục đã bị thay). Bảng `api.chunks` có `source_kind` cho cả bốn loại.

**Đi theo liên kết một bước** (`expandLinks` trong `app/server/rag.js`) sau khi truy xuất vector: từ thủ tục sang các điều luật nó trích; từ điều luật sang các thủ tục và mục tri thức trích nó; từ mục tri thức sang điều luật và thủ tục của nó. Chỉ một bước, không đệ quy.

**Lọc theo hiệu lực** tại ngày đang hỏi (ô "Xem như ngày", `asOf`): điều luật của luật chưa biết hoặc chưa hiệu lực hoặc đã hết hiệu lực bị bỏ, và một mục tri thức có bất kỳ điều luật nào như vậy cũng bị bỏ. Đoạn đã có trong tập chọn thì không thêm lại.

**Thứ tự và trần.** Mục tri thức trước, rồi điều luật, rồi thủ tục; trong cùng loại thì đoạn gốc điểm cao hơn trước. Đích liên kết mang điểm của gốc nhân 0,9. Tổng số đoạn đưa vào AI không vượt `MAX_CHUNKS_TOTAL` (8, kể cả các đoạn đã chọn).

**Mục tri thức được ưu tiên khi câu hỏi gần giống**, vì nó đã được Lãnh đạo Sở duyệt. Khi câu trả lời trích một mục tri thức, giao diện ghi "theo trả lời của Sở Tư pháp".

**Đồ thị liên kết** (`buildGraph`) được dựng từ thủ tục đang dùng và mục tri thức đang dùng, nạp cùng danh sách luật và làm mới tối đa mỗi 30 giây. Đọc danh sách mục tri thức lỗi thì mọi mục bị bỏ khỏi câu trả lời (đóng khi lỗi), không bao giờ trích một mục có luật đã hết hiệu lực.

**Đo.** Bộ câu hỏi của `scripts/eval-assistant.sh` (`app/eval/assistant-cases.json`) có thêm nhóm `knowledge` (k01 đến k03): các câu phải trả lời bằng một mục tri thức và trích dẫn nó.

## Hệ quả

- Số đo của bước này **chưa chạy**: các câu kiểm nhóm `knowledge` dựa vào các mục tri thức minh hoạ của `seed-demo.py` nên chỉ chạy được trên stack đã seed, và lần chạy đầu chưa diễn ra. README không nêu số cho bước này cho tới khi có kết quả thật. Các số 35/40 ở README là của bộ 40 câu trước khi có bước này.
- Thêm một bước làm tăng số đoạn trong lời nhắc nên tăng độ trễ; trần 8 đoạn giữ độ tăng đó có hạn.
- Đi theo liên kết chỉ dùng dữ liệu đã có trong JSON-LD, nên một thủ tục không trích điều luật nào thì không kéo được điều luật nào.
