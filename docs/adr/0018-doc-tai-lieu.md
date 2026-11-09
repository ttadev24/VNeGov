<!--
============================================================================
VNeGov — Chính Quyền Số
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
# ADR 0018: Đọc tài liệu thủ tục bằng pdfjs-dist, mammoth và API gốc của Ollama

Trạng thái: chấp nhận

## Bối cảnh

M05 cho cán bộ tải lên một văn bản thủ tục (PDF hoặc Word) để trợ lý đề xuất các bước, trường biểu mẫu và nhánh cho trình thiết kế. Máy chủ phải rút chữ từ tệp không đáng tin, rồi nhờ mô hình cục bộ trả về JSON đúng khuôn, kèm đoạn trích đối chiếu được với văn bản gốc. Tài liệu có thể dài hơn cửa sổ ngữ cảnh của mô hình, và mô hình cắt thầm lặng phần thừa nếu không bị chặn.

Thiết kế đầy đủ: [docs/design/2026-11-09-ai-doc-pdf-design.md](../design/2026-11-09-ai-doc-pdf-design.md). Số đo thử nghiệm nằm trong thư mục thử `spike-d1` của nhánh làm việc, không nằm trong kho.

## Quyết định

- **`pdfjs-dist` 6.5.438 (Apache-2.0)**, bản `legacy` chạy được trong Node, rút chữ từng trang trong một worker cô lập có hạn giờ. Không dựng giao diện, không vẽ trang.
- **`mammoth` 1.13.0 (BSD-2-Clause)**, dùng `convertToHtml` với việc xử lý ảnh bị tắt, rồi đổi HTML sang các dòng chữ. Bảng và danh sách giữ được thứ tự đọc.
- **API gốc của Ollama** (`/api/chat`): `format` nhận JSON schema nên kết quả đúng khuôn, `options.num_ctx` đặt trong từng lần gọi, kết quả trả theo dòng chảy để trang hiện từng mục khi mô hình sinh ra.
- Phụ thuộc mới chỉ có hai gói trên. Chúng kéo theo các gói gián tiếp, giấy phép đã đọc từ tệp LICENSE trong `node_modules` và ghi ở [COPYRIGHT.md](../../COPYRIGHT.md): `jszip` ghi "MIT OR GPL-3.0-or-later" và dự án dùng theo MIT; `duck` ghi "BSD", văn bản là BSD-2-Clause; `pako` là MIT AND Zlib; `@napi-rs/canvas` (tuỳ chọn của pdfjs-dist) là MIT. Tất cả tương thích Apache-2.0.

## Phương án đã cân nhắc

- **Bộ tách bảng bằng quy tắc:** trên 7 kiểu trình bày chưa từng thấy, bộ quy tắc chỉ tìm được dòng bước ở 2 kiểu (hai cột trên một trang, "Bước 1 - ...") và bỏ sót 5 kiểu. Mô hình 4B đọc nguyên tài liệu thì đúng 20/20 bước trên 5 kiểu bị sót (mỗi kiểu chạy 1 lần), nên không viết bộ quy tắc dễ gãy.
- **OCR cho bản quét:** thêm một mô hình hoặc công cụ nặng, sai số khó đoán. Bản quét bị từ chối với thông báo rõ.
- **`pdftotext` (poppler-utils):** là gói hệ thống phải cài thêm vào ảnh, ngoài `package-lock.json`, và chạy ra tiến trình con khó cô lập hơn một worker.
- **`@fastify/multipart`:** thêm một phụ thuộc cho việc nhận tệp mà thân yêu cầu nhị phân thô đã đủ, kèm giới hạn kích thước do mã tự kiểm.
- **Điểm cuối `/v1` tương thích OpenAI của Ollama:** không đặt được `num_ctx` mỗi lần gọi, và cắt thầm lặng ở 4096 token, trái với yêu cầu báo `too-long` thay vì đọc thiếu.

## Hệ quả

- Hai thư viện chạy trong ảnh `app` (Node 22 Alpine); mọi việc rút chữ nằm trong worker có giới hạn thời gian (10 giây) và trần bộ nhớ do tiến trình chính theo dõi (`READER_MAX_MEMORY_MB`, mặc định 768), nên một tệp hỏng hay độc bị dừng thay vì kéo sập máy chủ. Giới hạn này đo trên toàn tiến trình, không phải riêng worker; muốn chặn cứng cần giới hạn bộ nhớ ở mức container.
- Kích thước ảnh `app` (theo `docker image ls`, bản `linux/amd64`) tăng từ 321 MB lên 426 MB (+105 MB). Ảnh trước dựng ngày 2026-11-09 trước commit thêm hai thư viện; ảnh sau dựng bằng `docker compose build app` khi đã có mã rút chữ. Đo bằng `du` trong ảnh sau: `pdfjs-dist` 37,6 MB, `@napi-rs/canvas` cùng bản nhị phân `canvas-linux-x64-musl` 31,8 MB, `mammoth` 2,0 MB. `@napi-rs/canvas` là phụ thuộc tuỳ chọn của `pdfjs-dist` nên `npm ci` vẫn cài; `pdfjs-dist` nạp nó khi khởi động để bù `DOMMatrix` và `Path2D` cho việc vẽ trang. Đã thử chặn gói này: 4 tệp PDF cho chữ giống hệt (cùng sha256), cái giá duy nhất là 3 dòng cảnh báo trên stderr mỗi lần đọc, lúc nạp thư viện. Vậy 31,8 MB này không cần cho việc rút chữ, nhưng bỏ nó phải sửa `app/Dockerfile` và cần nhóm quyết định.
- Chữ trong tài liệu là dữ liệu không đáng tin: tên bước và nhãn trường được kiểm biểu thức trước khi vào BPMN.
- Số đo: xem mục này sau khi chạy `eval-reader.sh`.
