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
- **Giới hạn ảnh của Anthropic.** Theo trang [Vision](https://platform.claude.com/docs/en/build-with-claude/vision) (đọc ngày 16/11/2026), Claude API nhận mỗi ảnh tối đa 10 MB **sau khi mã hoá base64** và tối đa 8000×8000 px; ảnh lớn hơn độ phân giải gốc của mô hình (cạnh dài 2576 px với các mô hình từ Claude 4.7 trở đi) được Anthropic thu nhỏ trước khi đọc. Máy chủ nhận tệp tới `PAPER_MAX_BYTES` (mặc định 10 MiB) và gửi nguyên tệp, không thu nhỏ; base64 làm tệp lớn thêm khoảng một phần ba, nên một ảnh trên khoảng 7,5 MB bị Anthropic từ chối và được đọc bằng đường `local` như mọi lỗi khác. Người dân không thấy lỗi, chỉ mất chất lượng của đường `anthropic` cho ảnh đó. Trang PDF đi dưới dạng ảnh xem trước JPEG do dịch vụ `ocr` dựng, không gửi tệp PDF gốc.
- **Đổi mô hình.** `visionChat()` buộc gọi công cụ bằng `tool_choice: { type: 'tool' }`. Theo hướng dẫn chuyển mô hình của Anthropic, Claude Haiku 5.5 (`claude-haiku-5-5`, mặc định) nhận cách này, kể cả khi bật suy nghĩ, nhưng khi đó trả lời bắt đầu ngay bằng lời gọi công cụ, không có bước suy nghĩ. Claude Opus 5.5 và Claude Sonnet 5.5 trả lỗi 400 cho `tool_choice` loại `tool` hay `any`. Vì vậy nếu đặt `ANTHROPIC_MODEL` sang một trong hai mô hình đó, mọi ảnh sẽ lặng lẽ đọc bằng đường `local` (nhật ký ghi `Anthropic paper call failed (BadRequestError 400)`). Muốn dùng các mô hình đó cần đổi `visionChat()` sang `tool_choice: { type: 'auto' }` kèm lời nhắc gọi công cụ và đo lại.

## Kết quả đánh giá

Đo ngày 16/11/2026 trên commit `2098fe8`, trước khi máy chủ đổi sang khớp giá trị theo nguyên từ của dòng OCR (một giá trị chỉ là mảnh của một số hay một từ dài hơn không còn được tính là «đã kiểm»). Đo lại riêng phần OCR trên mã có cách khớp mới (Tesseract trên bộ mẫu, không gọi mô hình): trong 70 giá trị mong đợi, 61 nằm trong một dòng OCR theo cách khớp cũ (chứa chuỗi) và cũng 61 theo cách khớp nguyên từ, không giá trị nào bị mất. Lần đo `--vision` chưa được chạy lại.

Bộ mẫu là `app/data/sample-papers/` (giấy giả do `scripts/build-sample-papers.mjs` dựng). Ngoài 17 tệp của ADR 0023, bộ mẫu có bốn tệp cho bốn kịch bản demo (`giay-khai-sinh-lech.png`, `xac-nhan-cu-tru-dia-danh-cu.png`, `to-khai-1.004873-thieu.png`, `khong-phai-giay.png`) và một chỗ giữ sẵn cho tờ khai viết tay `to-khai-1.004873-viet-tay.jpg` (khoá `pending` trong `expected.json`: nhóm tự in, điền tay bằng tên và số giả rồi chụp; `eval-ocr.mjs` bỏ qua mục này và nhắc trên stderr).

Cách đo:

- Đường `local`: `OCR_URL=... LLM_URL=... LLM_MODEL=... node scripts/eval-ocr.mjs --read-paper`, với `qwen3:4b-instruct` và Tesseract. Chỉ chạy trên các giấy có loại trong `doc-types.json`.
- Đường `anthropic`: `OCR_URL=... ANTHROPIC_API_KEY=... ANTHROPIC_DAILY_CALLS=100 node scripts/eval-ocr.mjs --vision`, với `claude-haiku-5-5`. Chạy trên mọi mẫu (cả tờ khai và ảnh không phải giấy tờ). Lệnh này gửi các ảnh mẫu tới Anthropic.

| | `local` (`--read-paper`) | `anthropic` (`--vision`) |
|---|---|---|
| Nhận đúng loại (`typeAccuracy` với `local`; `kindAccuracy` với `anthropic`: đúng là giấy tờ hay không và, với giấy tờ, đúng mã loại giấy) | 94,7% | 100% |
| Trường đúng | 19,4% (45 trường sai) | 100% (70/70) |
| Số trường «đã kiểm» (khớp một dòng OCR, có khung) | không đo riêng (đường này chỉ giữ trường khớp dòng) | 61/70 |
| Độ trễ trung bình mỗi tệp | không đo | 2,54 giây |
| Số tệp phải đọc lại bằng đường `local` | không áp dụng | 0 |
| Nhận đúng ảnh không phải giấy tờ | không đo (đường này trả «chưa đọc được chữ») | đúng (`khong-phai-giay.png` nằm trong `kindAccuracy`) |

Cùng lệnh `--read-paper` chạy trên mã của `main` cho 100% nhận đúng loại, 21,7% trường đúng, 41 trường sai. Độ chính xác trường thấp của đường `local` đã có sẵn trên `main`; phần giảm nhỏ đến từ các giấy mẫu mới thêm. Con số 85% trong ADR 0023 là độ chính xác ký tự của OCR, không phải độ chính xác trường của bộ đọc giấy, nên không so được với các số trên.
