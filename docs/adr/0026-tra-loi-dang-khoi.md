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
# ADR 0026: Câu trả lời dạng khối, máy chủ đổ nội dung và tự hỏi lại

Trạng thái: chấp nhận. Mở rộng [ADR 0009](0009-rag-trich-dan.md); phần kiểm trích dẫn và con số giữ nguyên.

## Bối cảnh

Trợ lý cũ trả một đoạn chữ có trích dẫn. Người dân cần nhìn thấy ngay lệ phí, thời hạn, giấy tờ và các bước, và cần được hỏi lại khi câu hỏi thiếu một sự kiện (ví dụ "đã từng kết hôn chưa") thay vì nhận câu trả lời chung chung. Nhưng mô hình 4B nhỏ viết con số sai nếu được tự viết; mọi con số đã phải qua máy kiểm ở ADR 0009. Thiết kế: [docs/design/2026-11-13-luong-moi-design.md](../design/2026-11-13-luong-moi-design.md), mục 6.1.

## Quyết định

**AI chọn khối, máy chủ đổ nội dung.** Công cụ `answer` trả văn bản ngắn có trích dẫn, danh sách khối muốn hiện, và mã thủ tục (máy chủ vẫn tự suy mã thủ tục từ trích dẫn, không tin AI). Mọi số liệu trong khối do máy chủ lấy từ JSON-LD của thủ tục và từ quy tắc đã duyệt (`app/server/blocks.js`). AI không viết số vào khối.

Các loại khối: `place` (nhãn địa danh, "Bến Nghé nay thuộc Phường Sài Gòn"), `facts` (lệ phí, thời hạn, giá trị sử dụng, nơi nộp), `docs` (danh sách giấy tờ, đánh dấu bắt buộc hoặc có điều kiện), `steps` (các bước từ `x:steps`), `table` (phường cũ sang phường mới), `basis` (đoạn trích căn cứ) và `actions` (hàng nút hành động). Mỗi giá trị của `facts` kèm chỉ số trích dẫn của chính điều khoản nêu nó; khi không tìm được điều khoản thì không gắn, không gắn nhầm.

**Hàng nút hành động do máy chủ quyết định theo ngữ cảnh:** «Tính hồ sơ của tôi» và «Tải giấy tờ» (khi đã có thủ tục), «Cổng Dịch vụ công» (chỉ khi địa chỉ thuộc `dichvucong.gov.vn` và dùng `https`), Đọc to, «Hỏi cán bộ».

**Hỏi lại có hai nguồn.** (1) Từ quy tắc: khi quy tắc của thủ tục cần một sự kiện chưa biết, máy chủ hỏi bằng câu hỏi và các lựa chọn lấy từ quy tắc; AI không viết chúng. Thủ tục đã biết từ lượt trước (trình duyệt gửi `serviceCode`) thì hỏi ngay, không gọi AI. Chưa biết thì AI trả lời trước để xác định thủ tục từ trích dẫn, rồi máy chủ thay câu trả lời bằng câu hỏi lại; trình duyệt gửi lại câu hỏi cùng `serviceCode` và `facts`. (2) Từ AI: công cụ `hoi_lai` với 2 đến 4 lựa chọn khi câu hỏi mơ hồ. AI được gọi trước chỉ với công cụ `answer`; chỉ khi câu trả lời đó không qua máy kiểm (trích dẫn, con số) mới gọi lần hai với cả `answer` và `hoi_lai`, và lần hai chỉ được hỏi lại: một câu trả lời ở lần hai thành không có căn cứ, để câu trả lời đã trượt không có lượt thử thứ hai. Đưa `hoi_lai` ngay lần đầu thì mô hình 4B hỏi lại cả những câu căn cứ đã trả lời được và bỏ mã thủ tục khỏi trích dẫn (đánh giá trợ lý ngày 2026-11-13). Tối đa 2 vòng hỏi lại cho một câu (`MAX_CLARIFY_ROUNDS`); quá thì trả lời với giả định đã nêu hoặc không có căn cứ. Lời gọi `hoi_lai` sai hình dạng được coi là không có căn cứ (đóng khi lỗi).

**Không có căn cứ thì không hiện gì và mời hỏi cán bộ.** Máy kiểm không đạt thì kết quả là `no-basis` với câu "Tôi chưa có căn cứ để trả lời câu này. Bạn có thể gửi câu hỏi cho cán bộ Sở để được trả lời." Trợ lý không còn tự ghi lặng câu hỏi vào bảng không ai đọc; người dân bấm "Hỏi cán bộ" ([ADR 0027](0027-vong-tra-loi-flowable.md)).

**Số liệu sử dụng.** Mỗi câu hỏi ghi một sự kiện không có nội dung vào `api.usage_events` (loại sự kiện, thủ tục, phường, thời điểm, kết quả `tra-loi-ngay`, `khong-can-cu` hoặc `hoi-lai`). Lượt gửi lại sau khi chọn đáp án hỏi lại (`clarifyRounds > 0`) không đếm lần nữa, vì đó cùng một câu hỏi. Lời chào (`greeting`) và câu «không nhớ» trả lời câu hỏi phường của trợ lý (`ward-help`) không phải câu hỏi, nên không ghi `hoi`.

## Hệ quả

- Hình dạng JSON của khối là hợp đồng giữa BFF và web (`app/web/components/answer/blocks/`); thêm loại khối phải sửa cả hai bên.
- Giới hạn thân yêu cầu của `POST /public/ask` là 24 KB để đủ lịch sử ngắn (kể cả câu trả lời đã ký) và các sự kiện đã trả lời.
- MCP `hoi_tro_ly` dùng chung `answerQuestion` và trả thêm `blocks` dạng văn bản ngắn, không có lời đọc ([ADR 0021](0021-mcp-cam-rut.md)).
- Mô hình 4B thường chỉ trích một nguồn: khi không trích thủ tục thì không có khối số liệu, giấy tờ và nút Tính hồ sơ cho câu đó. Đây là hạn chế đã biết trong README, chưa đo lại ở luồng mới.
