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
# ocr — Đọc dòng chữ kèm khung toạ độ từ ảnh và PDF giấy tờ

Dịch vụ HTTP nhỏ viết bằng Python nhận ảnh JPEG, PNG, WebP hoặc PDF và trả các dòng chữ, mỗi dòng có khung `[x, y, w, h]` và độ tin cậy. Ảnh và PDF quét được đọc bằng Tesseract 5.3.0 với dữ liệu tiếng Việt `vie`. PDF có lớp chữ thì lấy chữ và toạ độ thẳng từ lớp đó bằng `pypdfium2`.

## Vị trí trong hệ thống

- Tầng 2. Dịch vụ `ocr` khai trong [`app/compose.yml`](../../app/compose.yml), bật sẵn, chỉ nghe trong mạng Docker ở cổng 8000. [`compose.no-ocr.yml`](../../compose.no-ocr.yml) tắt nó.
- Chỉ BFF gọi dịch vụ này (`app/server/ocr.js`): khi người dân gửi ảnh giấy tờ (`POST /public/papers/read`) và khi đọc tệp của một lượt chạy thử (`app/server/trialJobs.js`).
- Container chạy với gốc chỉ đọc và `/tmp` là tmpfs, nên tệp tải lên không chạm đĩa. Dịch vụ không ghi nội dung tệp vào nhật ký.
- API: `POST /read?maxPages=<n>`, thân là tệp, `Content-Type` là loại tệp; PDF đọc tối đa `maxPages` trang (mặc định 2, trần 10). Trả `{"engine", "pages": [{"width", "height", "lines": [{"text", "box", "conf"}], "preview"}]}`; `preview` là ảnh JPEG nhỏ của trang PDF. Lỗi: 415 loại tệp lạ, 413 tệp lớn hơn `OCR_MAX_BYTES`, 422 tệp không đọc được, 400 yêu cầu sai. `GET /health` trả `{"ok": true, "engine": "tesseract"}`.
- Quyết định: [ADR 0023: Đọc chữ trên giấy tờ bằng Tesseract (dữ liệu tiếng Việt)](../../docs/adr/0023-ocr-khoanh-vung.md). Khi Claude đọc ảnh, khung vẫn lấy từ toạ độ dòng của dịch vụ này: [ADR 0031](../../docs/adr/0031-doc-giay-bang-mo-hinh-thi-giac.md).

## Cấu trúc

| Tệp | Việc của nó |
|---|---|
| `server.py` | Máy chủ HTTP (`ThreadingHTTPServer`), đọc ảnh và PDF, mỗi lần một trang |
| `engines.py` | Lớp `Engine` và `TesseractEngine`: gộp từ của Tesseract thành dòng có khung |
| `tests/test_server.py` | Test pytest với engine giả, không cần Tesseract |
| `requirements.txt` | Gói Python, ghim phiên bản và `sha256` |
| `Dockerfile` | Cài Tesseract và `tesseract-ocr-vie` đúng phiên bản, chạy bằng người dùng không phải root |

## Chạy và kiểm thử

Các lệnh chạy từ thư mục gốc của repo.

Test đơn vị, không cần stack, chỉ cần Docker:

```bash
docker run --rm -v "$PWD/ocr:/src:ro" -w /src python:3.12.14-slim-bookworm sh -c 'pip install -q --root-user-action=ignore --require-hashes --no-deps -r requirements.txt && pip install -q --root-user-action=ignore pytest==9.2.0 && PYTHONDONTWRITEBYTECODE=1 python -m pytest -q -p no:cacheprovider'
```

Trên stack đang chạy (`docker compose up -d`):

- `./scripts/smoke.sh` kiểm `ocr` báo `healthy` và trang trạng thái `/public/status` liệt kê nó.
- `./scripts/e2e.sh` đọc giấy mẫu `quyet-dinh-ly-hon.png` qua BFF; cần cả mô hình AI.
- `./scripts/eval-ocr.sh` đo độ đúng trên `app/data/sample-papers/`; cách công bố cổng và các biến xem [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Cấu hình

Dịch vụ đọc `OCR_THREADS` (số luồng CPU, `4`) và `OCR_MAX_BYTES` (cỡ tệp lớn nhất, `10485760` byte). `OCR_MEM_LIMIT` (`2g`) là giới hạn bộ nhớ của container trong compose.

Phía BFF: `OCR_URL`, `OCR_ENABLED`, `PAPER_MAX_BYTES` (giữ không lớn hơn `OCR_MAX_BYTES`), `PAPER_MAX_PAGES`, `PAPER_PROVIDER`. Ý nghĩa và giá trị mặc định: mục [Cấu hình](../../README.md#cấu-hình) của README.

## Xem thêm

- [README](../../README.md)
- [Kiến trúc: Đọc giấy tờ của người dân](../../docs/architecture.md#đọc-giấy-tờ-của-người-dân)
- [CONTRIBUTING.md](../../CONTRIBUTING.md): khi nào chạy script kiểm nào
