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
# ADR 0023: Đọc chữ trên giấy tờ bằng Tesseract (dữ liệu tiếng Việt)

Trạng thái: chấp nhận.

## Bối cảnh

Luồng mới cần đọc ảnh chụp và bản quét giấy tờ của người dân thành các dòng chữ kèm khung toạ độ (dịch vụ `ocr`, `POST /read`). Máy chủ chạy thật là GX10 (ARM64, `aarch64`, 20 lõi, không GPU dành cho dịch vụ này), nên bộ máy phải chạy bằng CPU và có gói cho ARM64.

PaddleOCR gốc không dùng được: `paddlepaddle` không có wheel cho ARM64. Vì vậy phương án "PaddleOCR" được thay bằng **RapidOCR**, chạy cùng họ mô hình PP-OCR (đã chuyển sang ONNX) bằng onnxruntime, vốn có wheel ARM64. Phương án thứ hai là **Tesseract 5.3.0** với dữ liệu tiếng Việt `vie` (gói Debian bookworm).

## Hai lựa chọn và số đo

Đo ngày 2026-11-13 trên GX10, mỗi bộ máy chạy trong một container riêng (`--read-only --tmpfs /tmp --memory 2g`, `OCR_THREADS=4`), qua `scripts/eval-ocr.sh`. Bộ mẫu là 17 tệp trong `app/data/sample-papers/` do `scripts/build-sample-papers.mjs` dựng: 8 loại giấy (mã loại và mã trường theo `app/data/doc-types.json`), mỗi loại một ảnh phẳng và một ảnh "chụp" (nghiêng 3,2 độ, nhoè, sáng không đều), cộng một PDF quét 2 trang. Tổng cộng 60 trường. Một trường tính là đúng khi giá trị kỳ vọng xuất hiện nguyên văn (NFC, gộp khoảng trắng, giữ dấu) trong một dòng OCR. Chưa đo chế độ `readPaper`, chỉ đo sự có mặt của giá trị trong một dòng.

| Bộ máy | Đúng trường | Ảnh phẳng | Ảnh chụp nghiêng | PDF quét | Giây/trang | RAM tối đa |
|---|---|---|---|---|---|---|
| RapidOCR (PP-OCRv6 small, onnxruntime) | 53,3 % | 53,6 % | 53,6 % | 50 % | 1,0 | 785 MiB |
| Tesseract 5.3.0 + `vie` | 85,0 % | 85,7 % | 82,1 % | 100 % | 0,62 | 73 MiB |

Giây/trang là trung bình trên mọi trang sau một lần gọi khởi động, đo từ máy làm việc qua đường hầm SSH tới cổng `127.0.0.1` của GX10, nên gồm cả thời gian tải ảnh lên. RAM tối đa lấy từ `docker stats` mỗi nửa giây hoặc hơn, nên có thể bỏ sót đỉnh rất ngắn.

RapidOCR sai hầu hết các tên viết hoa có dấu chồng và các địa chỉ: mô hình PP-OCRv6 đi kèm gói làm rơi dấu chồng tiếng Việt (ví dụ «Giấy chứng nhận» thành «Giy chng nhn»). Tesseract sai ở tên cơ quan dài, địa chỉ và vài tên viết hoa (9 trường trên 60).

## Quyết định

Dùng **Tesseract với dữ liệu `vie`**. Theo quy tắc đã định, bộ máy có tỉ lệ đúng trường cao hơn thắng; ở đây chênh 31,7 điểm, và Tesseract còn nhanh hơn và dùng ít RAM hơn. Bộ máy RapidOCR bị xoá khỏi dịch vụ cùng các gói chỉ nó cần (numpy, opencv, shapely, onnxruntime và các gói kéo theo) và mô hình đi kèm; biến `OCR_ENGINE` không còn vì chỉ còn một bộ máy.

## Hệ quả

- Ảnh `ocr` không còn onnxruntime và opencv; dịch vụ dùng khoảng 73 MiB RAM khi đo, giới hạn 2 GB của compose giữ nguyên.
- Mọi gói Python còn lại là pypdfium2, pytesseract, Pillow và packaging, đều ghim hash trong `ocr/requirements.txt`; Tesseract và dữ liệu `vie` ghim theo phiên bản Debian.
- Còn khoảng 15 % trường không khớp nguyên văn ở bộ mẫu. Các bước sau không được coi kết quả OCR là đúng tuyệt đối: giá trị đọc ra chỉ là gợi ý để người dùng kiểm.
- Bộ mẫu là giấy giả (chữ "MẪU" chéo, tên và số bịa, không hoa văn bảo an, không quốc huy) nên không phản ánh hết giấy thật: giấy in thật có nền hoa văn và ảnh chụp ngoài đời thường xấu hơn ảnh dựng. Số đo dùng để chọn giữa hai bộ máy, không phải cam kết độ chính xác.
- Muốn đổi bộ máy sau này (ví dụ khi có wheel PaddlePaddle cho ARM64), chạy lại `scripts/eval-ocr.sh` trên bộ mẫu rồi cập nhật ADR này.
