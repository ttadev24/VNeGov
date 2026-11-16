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
# ADR 0031: Đọc giấy tờ bằng mô hình thị giác là tuỳ chọn

Trạng thái: chấp nhận. Sửa phạm vi của [ADR 0030](0030-claude-tuy-chon.md) và bổ sung [ADR 0023](0023-ocr-khoanh-vung.md). Thiết kế: [docs/design/2026-11-16-chat-anh-giay-to-design.md](../design/2026-11-16-chat-anh-giay-to-design.md), mục 6.1.

## Bối cảnh

ADR 0030 cho trợ lý dùng Claude nhưng giữ việc đọc giấy tờ ở máy nội bộ: Tesseract lấy chữ và dòng, `localChat()` (Ollama) chỉ chọn dòng, chỉ trên chữ. Đường này không đọc được chữ viết tay và nhận ra ảnh không phải giấy tờ kém. Người dân nay gửi ảnh giấy tờ thẳng vào khung hỏi đáp, nên cần một đường đọc ảnh tốt hơn cho đơn vị chấp nhận đánh đổi.

## Quyết định

**Tuỳ chọn, mặc định tắt.** `PAPER_PROVIDER` là `local` (mặc định) hoặc `anthropic`. `paperProvider()` trong `app/server/agent.js` trả `anthropic` chỉ khi `PAPER_PROVIDER=anthropic` và có `ANTHROPIC_API_KEY`; biến được đọc ở mỗi lần gọi. `PAPER_MAX_FILES` (mặc định `4`) giới hạn số tệp một lượt.

**Cách kết hợp.** Khi `anthropic`, `visionChat()` gửi ảnh cho Claude (`ANTHROPIC_MODEL`) và bắt buộc gọi một công cụ đọc giấy (`tool_choice: { type: 'tool', name }`). Claude chỉ hiểu giấy; khung đỏ vẫn chỉ lấy từ toạ độ dòng của Tesseract, không bao giờ từ mô hình, và máy chủ kiểm mọi giá trị với danh mục của mình.

**Đường dự phòng.** `visionChat()` trả `null`, không tự chuyển đường, khi `paperProvider()` là `local`, khi `ANTHROPIC_DAILY_CALLS` đã hết (bộ đếm dùng chung với `chat()`), hoặc khi Claude lỗi hay quá 20 giây. Bên gọi khi đó đọc ảnh bằng đường cũ: Tesseract và `localChat()` chỉ trên chữ. Người dân không thấy lỗi của Anthropic. Client không tự thử lại. Lỗi chỉ log lớp lỗi và mã trạng thái.

## Hệ quả

- Khi bật, ảnh giấy tờ, kể cả số giấy tờ, được gửi tới Anthropic ở nước ngoài. `redact()` chỉ ẩn được chữ nên không áp được lên ảnh; `visionChat()` không chạy `redact`. Đơn vị bật tự chịu trách nhiệm về khoá API, chi phí và việc chuyển dữ liệu ra nước ngoài.
- Bản cài sạch (`./scripts/init-env.sh && docker compose up -d`) vẫn chạy nội bộ, không cần khoá.
- Ảnh và giá trị đọc được không ghi đĩa, không vào SeaweedFS, nhật ký hay RAG. Trên website chỉ có một dòng chung, không nêu tên mô hình, và chỉ hiện khi `GET /public/assistant` trả `paperCloud: true`.
- Đường `local` không đọc được chữ viết tay và nhận ra ảnh không phải giấy tờ kém hơn; đường này trả lời "không đọc được chữ trên ảnh" hoặc "chưa nhận ra đây là giấy tờ nào" thay vì đoán.
- Lượt đọc ảnh tính vào `ANTHROPIC_DAILY_CALLS` cùng lượt hỏi đáp.

## Kết quả đánh giá

**Chưa đo. Các số dưới đây được điền sau lần chạy đánh giá cuối của nhánh này; không có số nào được ước lượng hay chép từ nơi khác.**

Bộ mẫu là `app/data/sample-papers/` (giấy giả do `scripts/build-sample-papers.mjs` dựng). Ngoài 17 tệp của ADR 0023, bộ mẫu có bốn tệp cho bốn kịch bản demo (`giay-khai-sinh-lech.png`, `xac-nhan-cu-tru-dia-danh-cu.png`, `to-khai-1.004873-thieu.png`, `khong-phai-giay.png`) và một chỗ giữ sẵn cho tờ khai viết tay `to-khai-1.004873-viet-tay.jpg` (khoá `pending` trong `expected.json`: nhóm tự in, điền tay bằng tên và số giả rồi chụp; `eval-ocr.mjs` bỏ qua mục này và nhắc trên stderr).

Cách đo:

- Đường `local`: `OCR_URL=... LLM_URL=... LLM_MODEL=... node scripts/eval-ocr.mjs --read-paper`. Chỉ chạy trên các giấy có loại trong `doc-types.json`.
- Đường `anthropic`: `OCR_URL=... ANTHROPIC_API_KEY=... ANTHROPIC_DAILY_CALLS=100 node scripts/eval-ocr.mjs --vision`. Chạy trên mọi mẫu (cả tờ khai và ảnh không phải giấy tờ), ghi số trường đúng, số trường «đã kiểm» (khớp một dòng OCR) và độ trễ trung bình mỗi tệp. Lệnh này gửi các ảnh mẫu tới Anthropic.

| | `local` (`--read-paper`) | `anthropic` (`--vision`) |
|---|---|---|
| Số trường đúng / tổng | _điền sau lần chạy cuối_ | _điền sau lần chạy cuối_ |
| Số trường «đã kiểm» | _điền sau lần chạy cuối_ | _điền sau lần chạy cuối_ |
| Độ trễ trung bình mỗi tệp | _điền sau lần chạy cuối_ | _điền sau lần chạy cuối_ |
| Nhận đúng ảnh không phải giấy tờ | không đo (đường này trả «chưa đọc được chữ») | _điền sau lần chạy cuối_ |

Nếu máy chạy cuối không có khoá Anthropic, cột `anthropic` phải ghi rõ «chưa đo đường `anthropic`» thay vì để trống.
