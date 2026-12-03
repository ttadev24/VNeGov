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
# ADR 0009: Trợ lý RAG bắt buộc trích dẫn, embedding bge-m3 trong pgvector

Trạng thái: chấp nhận

## Bối cảnh

Người dân hỏi bằng lời thường ("phường tôi cũ là Cô Giang, làm khai sinh cần gì?"). Câu trả lời sai về giấy tờ, lệ phí hay thời hạn khiến người dân đi lại nhiều lần, nên mỗi khẳng định phải có căn cứ kiểm tra được. Mô hình chạy cục bộ và nhỏ (ADR 0011), dễ bịa nếu không bị ràng buộc. Dữ liệu không được gửi ra dịch vụ đám mây.

## Quyết định

- **Địa danh trước, không để LLM đoán:** tên phường/xã/quận cũ trong câu hỏi được tra bằng dữ liệu địa giới (`app/server/areas.js`). Phường cũ bị chia thì trả danh sách phường mới (đánh dấu phường mặc định) để người dân chọn; tên trùng thì hỏi lại quận/huyện. Câu khẳng định "phường X nay thuộc phường Y" do máy chủ viết, kèm trích dẫn `/id/area/...`.
- **Kho tri thức:** từng Điều luật đang có hiệu lực, mô tả từng thủ tục đã xuất bản và mô tả địa giới, chia đoạn tối đa 1400 ký tự, embedding bằng `bge-m3` qua Ollama, lưu ở `api.chunks` (pgvector, `vector(1024)`). Điều luật đã bị thay bị loại khỏi truy xuất ngay trong SQL. Truy xuất lấy 6 đoạn gần nhất theo cosine, giữ tối đa một đoạn địa giới (`app/server/rag.js`); tên địa danh đã nhận ra được bỏ khỏi câu truy xuất để không lấn át điều luật.
- **Trả lời qua một công cụ có cấu trúc:** LLM phải gọi công cụ `answer` với `text`, `citations` (mã các đoạn đã truy xuất) và `serviceCode`. Máy chủ kiểm tra: mọi trích dẫn nằm trong tập vừa truy xuất; mọi con số (tiền, ngày) trong câu trả lời có trong các đoạn được trích; mã thủ tục suy ra từ đoạn được trích chứ không tin lời mô hình. Sai bất kỳ điều nào, hoặc không truy xuất được gì, câu trả lời bị thay bằng đúng câu `Tôi chưa có căn cứ để trả lời, đã chuyển câu hỏi cho cán bộ.` và câu hỏi được ghi vào `api.referred_questions` cho cán bộ.
- **Trích dẫn là liên kết:** mỗi trích dẫn hiển thị là liên kết tới URI JSON-LD của Điều luật, thủ tục hoặc phường (ADR 0008).
- **Embedding giữ `bge-m3`.** Bộ đánh giá (`docs/danh-gia/danh-gia-tro-ly.md`) cho thấy sau khi bỏ địa danh khỏi câu truy xuất, đoạn của đúng thủ tục có trong 6 đoạn truy xuất ở cả 24/24 ca có đáp án thủ tục được truy xuất ngay lượt đầu (`assistant-2026-11-04-run4.json`, trường `retrieved`; không tính 6 ca phường bị chia); lỗi còn lại nằm ở việc LLM chỉ trích một nguồn, không phải ở truy xuất. Không có số đo nào cho thấy cần đổi; đổi sang mô hình có số chiều khác còn phải đổi cột `vector(1024)` và nhúng lại toàn bộ kho.

## Phương án đã cân nhắc

- **Để LLM tự trả lời phường mới:** mô hình 4B đã kết luận nhầm "Xã Phước Kiển không thuộc TP.HCM" khi đọc tên cũ (lần chạy đầu của bộ đánh giá); tra cứu có cấu trúc đúng 26/26 ca.
- **Không kiểm tra trích dẫn, chỉ dặn trong prompt:** không đảm bảo được yêu cầu "mọi khẳng định có căn cứ". Kiểm tra ở máy chủ biến lời dặn thành ràng buộc.
- **Cơ sở dữ liệu vector riêng (Qdrant, Milvus):** thêm một dịch vụ; vài nghìn đoạn nằm gọn trong pgvector của PostgreSQL Tầng 1 sẵn có.
- **Embedding khác (`multilingual-e5-large`, `nomic-embed-text`):** e5 cũng 1024 chiều và giấy phép MIT nhưng không có số đo cho thấy tốt hơn trên bộ đánh giá; `nomic-embed-text` 768 chiều và được huấn luyện chủ yếu cho tiếng Anh. Chưa chạy bộ đánh giá với hai mô hình này.

## Giấy phép

bge-m3: MIT. pgvector: PostgreSQL License. Ollama: MIT.

## Hệ quả

- Trợ lý chuyển cán bộ khá thường xuyên khi mô hình trích thiếu hoặc diễn đạt con số khác căn cứ; đây là đánh đổi có chủ ý (chuyển cán bộ thay vì đoán).
- Kiểm tra con số chỉ đối chiếu số có trong câu trả lời với số có trong đoạn trích; câu đúng số nhưng sai ngữ cảnh (lệ phí của thủ tục khác trong cùng đoạn) vẫn lọt.
- Ollama 0.12.6 trả vector sai với đầu vào `bge-m3` dài hơn 512 token, nên mọi đoạn và câu truy xuất bị cắt ở 1400 ký tự.
