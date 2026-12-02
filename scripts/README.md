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
# scripts — Script cài đặt, kiểm thử, đo và dựng dữ liệu
Các script dùng khi cài, kiểm thử, triển khai và dựng lại dữ liệu mẫu. Chúng không nằm trong ảnh `app`. Script shell tự `cd` về gốc kho, nên chạy từ đâu cũng được.

## Vị trí trong hệ thống

- Công cụ quanh cả hai tầng. Phần lớn gọi `docker compose` trên stack của `.env` (đổi bằng `ENV_FILE`).
- CI chạy `init-env.sh`, `smoke.sh`, `test-sql.sh` (`.github/workflows/ci.yml`) và `voice-roundtrip.sh` (`.github/workflows/voice.yml`); `check-header.sh` là hook `PostToolUse` trong `.claude/settings.json`.

## Cấu trúc

| Script | Việc của nó | Khi nào chạy | Cần stack |
|---|---|---|---|
| `init-env.sh` | Tạo `.env`, sinh mật khẩu, bí mật, khoá két; chỉ thêm khoá còn thiếu | Trước lần `up` đầu và sau khi nâng cấp | Không |
| `smoke.sh` | Kiểm Tầng 1: token, Flowable, luật chặn của cổng, két, S3, và `asr`, `tts`, `ocr`, `mcp` khi chạy | Đổi Tầng 1, compose hoặc các dịch vụ đó | Có |
| `test-sql.sh` | Chạy `app/sql/tests/*.sql` trong container `postgres`; test 037 xoá dữ liệu thử | Đổi `app/sql/` | Có |
| `e2e.sh` | Hai kịch bản đầu-cuối bằng `curl`, `jq`; tự dọn dữ liệu thử | Đổi BFF, quy trình, trợ lý, đọc giấy tờ | Có, cần mô hình AI và `ocr` |
| `e2e-browser.sh [tệp spec]` | Luồng trình duyệt `e2e/*.spec.mjs` (trừ `mcp.spec.mjs`) bằng Playwright | Đổi giao diện | Có, cần mô hình AI, `ocr`, giọng nói |
| `e2e-mcp.sh` | Dựng stack riêng `vnegov-mcp-e2e`, chạy `e2e/mcp.spec.mjs`, rồi gỡ | Đổi `mcp/`, `compose.mcp.yml`, `upgrade-mcp.sh` | Tự dựng |
| `clean-test-data.sh` | Chạy `e2e/lib/clean.sql`: xoá dữ liệu thử | Trước buổi chấm; `e2e.sh` tự gọi | Có |
| `seed-demo.py` | Dữ liệu minh hoạ qua API: câu hỏi "[Minh hoạ]", mục tri thức, số liệu 30 ngày | Sau khi stack lên | Có |
| `seed-demo.sql` | Phần `seed-demo.py` ghi thẳng vào cơ sở dữ liệu (`api.usage_events`, câu hỏi quá hạn) | Do `seed-demo.py` gọi | Có |
| `upgrade-mcp.sh` | Thêm đối tượng Keycloak và bí mật OpenBao cho MCP vào máy đã cài; chạy lại an toàn | Bật `compose.mcp.yml` trên máy cũ | Có |
| `deploy-prod.sh` | `init-env.sh`, `up -d --build`, `upgrade-mcp.sh` khi bật MCP, tạo lại `gateway`, `smoke.sh` | Triển khai bản mới lên máy chạy thật | Có |
| `check-header.sh [tệp]` | Kiểm header giấy phép của một tệp | Hook của Claude Code gọi sau mỗi lần Edit, Write | Không |
| `eval-assistant.sh [nhãn]` | `app/eval/assistant.js` trong container `app` | Đổi prompt, truy xuất, trích dẫn, dữ liệu | Có, cần mô hình AI |
| `eval-precheck.sh [nhãn]` | `app/eval/precheck.js` trong container `app` | Đổi tiền kiểm hoặc bộ ca | Cần ảnh `app` và mô hình AI |
| `eval-reader.sh [nhãn]` | `app/eval/reader.js`; lỗi khi không qua ngưỡng | Đổi đọc tài liệu, `READER_MODEL` | Cần Ollama |
| `eval-ocr.sh`, `eval-ocr.mjs` | Đo `ocr` trên `app/data/sample-papers/`: độ đúng trường, giây mỗi trang, RAM | Đổi `ocr` hoặc giấy mẫu | Cần `ocr` công bố cổng (`OCR_URL`) |
| `eval-law-mapping.mjs` | Đo AI ghép điều luật cũ sang mới so với bảng đối chiếu | Khi cần đo lại | Có, chạy trong container `app` |
| `load-ask.sh [N]` | Gửi N câu hỏi cùng lúc (mặc định 30) tới `/public/ask`, in p50, p95 | Đo tải | Có |
| `voice-roundtrip.sh <tts> <asr>` | Container `tts` đọc một câu, container `asr` nghe lại | `e2e.sh` và CI giọng nói gọi | Cần hai container |
| `build-areas.mjs` | Dựng `app/data/areas-hcm.csv`, `areas-vn-names.csv` từ dữ liệu nguồn đã ghim commit | Đổi dữ liệu địa giới | Không, cần mạng |
| `build-qtnb.py` | Dựng `app/data/qtnb/hcm-3424.json` từ tệp Word của QĐ 3424 | Khi có bản quyết định mới | Không |
| `build-sample-papers.mjs` | Dựng giấy mẫu giả ở `app/data/sample-papers/` bằng Playwright | Đổi giấy mẫu | Không, cần `npm ci` trong `e2e/` |
| `build-reader-pdfs.mjs` | Dựng PDF `qt1`–`qt4`, `tk1` ở `app/eval/docs/`; cần `FONT_PATH`, `FONT_BOLD_PATH` | Đổi văn bản mẫu | Không, cần `app/node_modules` |
| `build_reader_docx.py [--only <tên>]` | Dựng DOCX `qt5`, `qt6`, `tk2`, `edge-anh-nho` ở `app/eval/docs/` | Đổi văn bản mẫu | Không |
| `build-reader-edge.mjs` | Dựng `edge-scan.pdf`, `edge-empty.pdf` ở `app/eval/docs/` | Đổi văn bản mẫu | Không, cần `app/node_modules` |

## Chạy và kiểm thử

```bash
./scripts/init-env.sh && docker compose up -d && ./scripts/smoke.sh
```

Bảng đầy đủ "lệnh nào, khi nào" trước khi gửi thay đổi: [CONTRIBUTING.md](../CONTRIBUTING.md#kiểm-thử-trước-khi-gửi). Cách dùng `build-areas.mjs`, `build-qtnb.py`: [app/data/README.md](../app/data/README.md).

## Cấu hình

- `ENV_FILE`: tệp môi trường khác `.env` cho `smoke.sh`, `test-sql.sh`, `e2e.sh`, `e2e-browser.sh`, `clean-test-data.sh`, `upgrade-mcp.sh`, `eval-reader.sh`, `seed-demo.py`.
- `APP_PORT`, `KEYCLOAK_PORT`, `GATEWAY_PORT`, `DEMO_USER_PASSWORD`: đọc từ tệp môi trường bởi script kiểm thử.
- `E2E_KEEP=1` giữ dữ liệu thử; `KEEP=1` giữ stack của `e2e-mcp.sh`; `SHOTS=<thư mục>` lưu ảnh chụp màn hình.
- `OCR_URL`, `OCR_CONTAINER`, `KEEP_JSON` cho `eval-ocr.sh`; `SEED_FORCE`, `SEED_ASK_GAP` cho `seed-demo.py`.

Các biến của stack: mục [Cấu hình](../README.md#cấu-hình) của README.

## Xem thêm

- [README](../README.md), [CONTRIBUTING.md](../CONTRIBUTING.md), [docs/architecture.md](../docs/architecture.md)
- [app/eval/README.md](../app/eval/README.md), [app/sql/README.md](../app/sql/README.md)
