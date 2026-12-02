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
- Số đo cấu hình chạy thật (2026-11-09, `scripts/eval-reader.sh`, `num_ctx` 8192, `think: false`, mỗi văn bản đọc 3 lần, 9 văn bản: 6 quy trình, 2 tờ khai, 1 bản có chèn biểu thức; kết quả ở `app/eval/results/reader-2026-11-09-*.json`). `qwen3:4b-instruct` chạy trên Ollama 0.12.6 của stack `hcm`, GPU RTX 5060 Ti của máy dev. `qwen3:8b` chạy trên Ollama 0.35.1 của một máy chủ ARM64 khác (chỉ suy luận, không đổi cấu hình máy chủ).

  | Mô hình | Máy | Dòng bước | Trường tờ khai (chặt / nới) | Bước sai vai hoặc giờ | Đoạn trích bịa | Mục sai không cờ | Giây mỗi văn bản (trung vị) | Bước đầu hiện sau (trung vị / lớn nhất) | Cổng |
  |---|---|---|---|---|---|---|---|---|---|
  | `qwen3:4b-instruct` | GPU máy dev | 120/120 | 72/117 / 114/117 | 3, đều có cờ | 5, đều có cờ | 0 | 4,56 giây | 0,95 / 2,07 giây | đạt (234/237 = 98,7%, cần 95%) |
  | `qwen3:8b` | máy chủ ARM64 | 120/120 | 72/117 / 114/117 | 4, đều có cờ | 0 | 0 | 12,6 giây | 2,28 / 6,34 giây | chưa đạt (234/237, cần 100%) |

  Bộ chấm không tách sai vai với sai giờ: cột "sai vai hoặc giờ" đếm các bước có đoạn trích thật mà vai hoặc số giờ không khớp đáp án. Với `qwen3:8b`, ba trong bốn bước đó là bước "Vào sổ, đóng dấu" của Văn thư. Với cả hai mô hình, không tên hay nhãn nào chứa biểu thức mà thiếu cờ `name-expression`, và không lần đọc nào lỗi. `qwen3:8b` không đạt cổng vì cả 3 lần đọc tờ khai khai sinh đều bỏ trường "Quốc tịch" của người được khai sinh (22/23). Một trường bị bỏ thì không có thẻ để gắn cờ, cán bộ chỉ thấy khi so với văn bản gốc.
- Giới hạn đã biết, tờ khai hai cột: với tờ khai kết hôn hai cột (Bên nữ | Bên nam), cả hai mô hình trả mỗi nhãn hai lần mà không ghi bên nào ("Dân tộc", "Dân tộc"). Chấm chặt, đòi nhãn có "nữ" hoặc "nam", chỉ tìm được 72/117 trường. Chấm nới cho một nhãn không ghi bên đứng thay trường của bên còn thiếu, và tìm được 114/117. Cổng dùng dòng bước chấm chặt cộng trường tờ khai chấm nới. Người dùng được báo bằng cờ `label-duplicate` ("Trường này trùng nhãn với trường khác: hãy ghi rõ của ai") trên mọi trường trùng nhãn. Cờ này không chặn xác nhận, nhưng loại thẻ khỏi nút xác nhận hàng loạt. Muốn mô hình tự ghi bên phải sửa prompt, chưa làm trong đợt này.
- Giới hạn đã biết, dùng chung Ollama với trợ lý: đo `qwen3:4b-instruct` một lần mỗi văn bản, bước đầu hiện sau trung vị 1,02 giây (lớn nhất 2,06) khi Ollama rảnh. Trong lúc `scripts/load-ask.sh` liên tục gửi câu hỏi cho trợ lý, trung vị lên 5,30 giây (lớn nhất 5,72), tức chậm thêm 4,3 giây, và mỗi văn bản mất trung vị 8,62 giây thay vì 4,72. Có hai nguyên nhân. Một là Ollama nạp lại mô hình mỗi lần hai bên đổi lượt, vì trợ lý đi qua `/v1` với ngữ cảnh mặc định 4096 còn trình đọc đặt 8192; mỗi lần nạp khoảng 1 giây (nhật ký Ollama ghi "llama runner started in 0.76 seconds"). Hai là với `OLLAMA_NUM_PARALLEL=1`, trình đọc phải chờ câu trả lời trợ lý đang sinh dở; phần này ước khoảng 3 giây. Đặt `OLLAMA_CONTEXT_LENGTH` chỉ bỏ được phần nạp lại, nên không đổi cấu hình. Kết quả đọc không sai đi: cả hai lần đo đều 0 mục sai không cờ và không có dòng cắt ngữ cảnh trong nhật ký Ollama.
