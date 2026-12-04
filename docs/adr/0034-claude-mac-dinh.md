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
# ADR 0034: Claude là nhà cung cấp mặc định, Ollama khi đơn vị chọn

Trạng thái: Đã thay bởi [ADR 0044](0044-mac-dinh-chay-tren-may.md). Lý do: bản cài mặc định không được dựa vào một dịch vụ không phải nguồn mở. Khi còn hiệu lực, ADR này thay phần "tuỳ chọn, mặc định tắt" của [ADR 0030](0030-claude-tuy-chon.md) và [ADR 0031](0031-doc-giay-bang-mo-hinh-thi-giac.md); các phần khác của hai ADR giữ nguyên.

Ghi chú: [ADR 0035](0035-phac-quy-trinh.md) nới phạm vi "Không đổi" bên dưới cho việc phác quy trình trong Xưởng, cũng chạy Claude mặc định.

## Bối cảnh

ADR 0030 và 0031 để Claude là tuỳ chọn, mặc định tắt: `LLM_PROVIDER=ollama`, `PAPER_PROVIDER=local`. Lần đo ngày 14/11/2026 Claude Haiku 5.5 đúng 46/55 ca so với 41/55 của `qwen3:4b-instruct` ([docs/danh-gia/danh-gia-tro-ly.md](../danh-gia/danh-gia-tro-ly.md)); chữ viết tay, tờ khai và giấy ngoài danh mục chỉ đọc được trên đường `anthropic` (README, "Hạn chế đã biết"). Bản chạy thật đã bật cả hai. Tính năng mới tóm tắt câu hỏi gửi cán bộ cũng cần mô hình đủ tốt và không chiếm hàng đợi GPU. Nhóm quyết định ngày 17/11/2026: mặc định dùng Claude, chỉ dùng Ollama khi đơn vị yêu cầu.

## Quyết định

**Mặc định `anthropic`.** `LLM_PROVIDER` không đặt hoặc rỗng nghĩa là `anthropic`; chỉ `LLM_PROVIDER=ollama` mới chọn Ollama. `PAPER_PROVIDER` không đặt hoặc rỗng nghĩa là `anthropic`; chỉ `PAPER_PROVIDER=local` mới đọc ảnh trên máy. Giá trị khác hai giá trị đã biết: cảnh báo một lần lúc khởi động và dùng mặc định.

**Vẫn cần khoá.** Không có `ANTHROPIC_API_KEY` thì chạy như Ollama / `local`, như trước. Máy chủ cảnh báo một lần lúc khởi động khi nhà cung cấp là `anthropic` mà thiếu khoá, dù giá trị đó đến từ mặc định hay từ `.env`.

**`init-env.sh`** ghi `LLM_PROVIDER=anthropic` và `PAPER_PROVIDER=anthropic` cho `.env` mới. `.env` đã có hai biến này thì không bị sửa: đơn vị đang chạy Ollama giữ nguyên lựa chọn.

**Không đổi:** phạm vi (đối chiếu luật và gợi ý quy tắc luôn chạy Ollama), `redact()`, lui về Ollama / `local` khi Claude lỗi hoặc quá `ANTHROPIC_DAILY_CALLS`, không log nội dung, `GET /public/assistant` báo nhà cung cấp, dòng riêng tư về ảnh trên trang.

## Hệ quả

- Cài từ mã nguồn vẫn chạy trên máy sạch không có khoá: thiếu khoá thì mọi thứ chạy Ollama / `local`. Với `.env` mới tạo, thêm khoá vào `.env` là bật Claude cho cả trợ lý lẫn đọc giấy, không cần đặt thêm biến. `.env` đã có `LLM_PROVIDER=ollama` / `PAPER_PROVIDER=local` từ trước giữ nguyên hai giá trị đó cho đến khi được sửa.
- Khi có khoá, mặc định câu hỏi (đã ẩn số) **và ảnh giấy tờ nguyên vẹn** của người dân được gửi tới Anthropic ở nước ngoài. Đơn vị đặt khoá là đã chọn chuyển dữ liệu này; đơn vị không muốn thì đặt `LLM_PROVIDER=ollama` và `PAPER_PROVIDER=local`. README ("Cấu hình", "Hạn chế đã biết") nói rõ điều này.
- Claude không phải mô hình mã nguồn mở và không được đóng gói kèm; mọi mô hình trong bản cài vẫn có giấy phép OSI. Đường Ollama vẫn được giữ, kiểm thử và chạy trong CI.
- Test của `agent.js` đổi theo mặc định mới; `.env` của máy phát triển đã tạo trước đó vẫn là `ollama` / `local` cho tới khi sửa tay.
