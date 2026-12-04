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
# ADR 0044: Mặc định chạy trên máy, Claude khi đơn vị chọn

Trạng thái: chấp nhận. Thay [ADR 0034](0034-claude-mac-dinh.md): phần «tuỳ chọn, mặc định tắt» của [ADR 0030](0030-claude-tuy-chon.md) và [ADR 0031](0031-doc-giay-bang-mo-hinh-thi-giac.md) có hiệu lực trở lại.

## Bối cảnh

ADR 0034 (17/11/2026) để Claude là nhà cung cấp mặc định khi có khoá: `LLM_PROVIDER` và `PAPER_PROVIDER` không đặt nghĩa là `anthropic`, và `init-env.sh` ghi `anthropic` cho `.env` mới. Claude là dịch vụ đóng của Anthropic. Thể lệ OLP Phần mềm nguồn mở 2026 chỉ chấm dự án phát hành theo giấy phép OSI; ở OLP 2025, gần một nửa số đội bị trừ điểm giấy phép vì sản phẩm dựa trên mô-đun không phải phần mềm nguồn mở. Một bản cài chỉ cần thêm khoá là gửi câu hỏi và ảnh giấy tờ tới một dịch vụ đóng ở nước ngoài thì dễ bị đọc là phụ thuộc mặc định vào dịch vụ đó, dù cài sạch không có khoá vẫn chạy Ollama.

## Quyết định

**Mặc định trên máy.** `LLM_PROVIDER` không đặt, rỗng hoặc mang giá trị lạ nghĩa là `ollama`; chỉ `LLM_PROVIDER=anthropic` mới chọn Claude. `PAPER_PROVIDER` không đặt, rỗng hoặc mang giá trị lạ nghĩa là `local`; chỉ `PAPER_PROVIDER=anthropic` mới gửi ảnh tới Claude. Giá trị lạ vẫn được cảnh báo một lần lúc khởi động.

**Vẫn cần khoá.** Chọn `anthropic` mà thiếu `ANTHROPIC_API_KEY` thì chạy như `ollama` / `local`, và máy chủ cảnh báo một lần lúc khởi động.

**`init-env.sh`, `app/compose.yml` và `.env.example`** dùng `ollama` và `local`. `.env` đã có hai biến này thì không bị sửa.

**Không đổi:** phạm vi Claude được dùng khi đơn vị chọn nó ([ADR 0030](0030-claude-tuy-chon.md), [ADR 0031](0031-doc-giay-bang-mo-hinh-thi-giac.md), [ADR 0035](0035-phac-quy-trinh.md)), `redact()`, việc lui về Ollama / `local` khi Claude lỗi hoặc quá `ANTHROPIC_DAILY_CALLS`, và `GET /public/assistant`.

## Hệ quả

- Bản cài từ mã nguồn, có khoá hay không, không gửi gì ra ngoài cho tới khi đơn vị tự chọn `anthropic`. Các mô hình chạy theo mặc định đều có giấy phép OSI: Qwen3-4B-Instruct-2507 (Apache-2.0), bge-m3 (MIT).
- Chất lượng mặc định là của `qwen3:4b-instruct`: 41/55 ca so với 46/55 của Claude Haiku 5.5 trong lần đo ngày 14/11/2026 ([docs/danh-gia/danh-gia-tro-ly.md](../danh-gia/danh-gia-tro-ly.md)). Chữ viết tay chỉ đọc được khi chọn `PAPER_PROVIDER=anthropic` (README, «Hạn chế đã biết»).
- `.env` tạo theo ADR 0034 đã có dòng `LLM_PROVIDER=anthropic` và `PAPER_PROVIDER=anthropic`, nên vẫn dùng Claude. Máy nào thiếu hai dòng đó sẽ chạy Ollama / `local` sau khi cập nhật; muốn giữ Claude thì kiểm hai dòng này trong `.env` trước khi triển khai.
- `@anthropic-ai/sdk` (Apache-2.0) vẫn nằm trong ảnh `app` để đơn vị bật được Claude.
