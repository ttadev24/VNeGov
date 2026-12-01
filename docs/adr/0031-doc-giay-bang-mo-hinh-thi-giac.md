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
# ADR 0031: Đọc giấy tờ bằng mô hình thị giác là tuỳ chọn

Trạng thái: chấp nhận. Sửa phạm vi của [ADR 0030](0030-claude-tuy-chon.md) và bổ sung [ADR 0023](0023-ocr-khoanh-vung.md). Thiết kế: [docs/design/2026-11-16-chat-anh-giay-to-design.md](../design/2026-11-16-chat-anh-giay-to-design.md), mục 6.1. Phần «tuỳ chọn, mặc định tắt» được thay bởi [ADR 0034](0034-claude-mac-dinh.md).

## Bối cảnh

ADR 0030 cho trợ lý dùng Claude nhưng giữ việc đọc giấy tờ ở máy nội bộ: Tesseract lấy chữ và dòng, `localChat()` (Ollama) chỉ chọn dòng, chỉ trên chữ. Đường này không đọc được chữ viết tay và nhận ra ảnh không phải giấy tờ kém. Người dân nay gửi ảnh giấy tờ thẳng vào khung hỏi đáp, nên cần một đường đọc ảnh tốt hơn cho đơn vị chấp nhận đánh đổi.

## Quyết định

**Tuỳ chọn, mặc định tắt.** `PAPER_PROVIDER` là `local` (mặc định) hoặc `anthropic`. `paperProvider()` trong `app/server/agent.js` trả `anthropic` chỉ khi `PAPER_PROVIDER=anthropic` và có `ANTHROPIC_API_KEY`; biến được đọc ở mỗi lần gọi. `PAPER_MAX_FILES` (mặc định `4`) giới hạn số tệp một lượt.

**Cách kết hợp.** Khi `anthropic`, `visionChat()` gửi ảnh cho Claude (`ANTHROPIC_MODEL`) và bắt buộc gọi một công cụ đọc giấy (`tool_choice: { type: 'tool', name }`). Claude chỉ hiểu giấy; khung đỏ vẫn chỉ lấy từ toạ độ dòng của Tesseract, không bao giờ từ mô hình, và máy chủ kiểm mọi giá trị với danh mục của mình.

**Mọi giấy tờ của Việt Nam (sửa ngày 16/11/2026).** Ban đầu mô hình chỉ được chọn một loại trong danh mục (8 loại trong `doc-types.json`, mỗi loại 2 đến 4 trường, cùng tờ khai `to-khai-<mã>`). Trên máy thật, ảnh một bằng tốt nghiệp trung học phổ thông bị trả lời là không phải giấy tờ, và căn cước chỉ hiện 3, 4 trường dù Claude đọc được hết. Nhóm quyết định nhận mọi giấy tờ, theo hai cách cùng lúc:

- **Danh mục rộng hơn.** `doc-types.json` đọc đủ hai mặt căn cước, thêm trường cho các loại cũ (không đổi, không bỏ mã trường nào vì quy tắc, tờ khai, phiếu, bộ đánh giá và test dùng chúng) và thêm sáu loại hay gặp: giấy phép lái xe, hộ chiếu, sổ hộ khẩu cũ, giấy chứng nhận quyền sử dụng đất, văn bằng, thẻ bảo hiểm y tế. Loại trong danh mục được kiểm dạng trường (`"type": "date"`), so họ tên, ngày sinh giữa các giấy và có thể được quy tắc của thủ tục yêu cầu, nên giấy hay gặp đáng có loại riêng.
- **Loại chung `giay-to-khac`.** Giấy không thuộc loại nào được đọc thành `giay-to-khac`, khai trong `paperCatalog.js` chứ không trong `doc-types.json`, nên Xưởng không chọn được nó trong quy tắc. Mô hình ghi tên giấy và nhãn từng trường như in trên giấy; máy chủ giới hạn tên 120 ký tự, nhãn 80 ký tự, tối đa 15 trường, bỏ nhãn trùng, ẩn số định danh trong tên và nhãn, và tự đặt mã trường (`f1`, `f2`...), không lấy mã nào từ mô hình. Quy tắc khung đỏ không đổi: chỉ trường khớp một dòng Tesseract mới «đã kiểm». Trường ngày của loại trong danh mục được nhận cả dạng dd/mm/yyyy lẫn dạng chữ «ngày … tháng … năm …». Loại chung không có quy tắc dạng trường (máy chủ không biết trường nào là ngày, chỉ có nhãn do mô hình chép); chỉ trường ghi «Họ và tên» hoặc «Họ tên» và «Ngày sinh» được so với các giấy khác. Phiếu chuẩn bị chỉ lưu `{ docType, source }`, nên tên in trên giấy chỉ nằm trong tab của người dân.
- `not-paper` nay chỉ dành cho ảnh không có giấy tờ nào (người, cảnh, đồ vật, ảnh màn hình không có giấy). Một mã loại ngoài danh sách vẫn thành câu «chưa nhận ra đây là giấy tờ nào», nhưng nay hiếm. Đường `local` không đổi: chỉ đọc các loại trong `doc-types.json`. Với lược đồ công cụ rộng hơn, `claude-haiku-5-5` đôi khi bỏ `kind` dù đã nêu `docType` (thấy trên `van-bang.png` khi danh mục có tờ khai): máy chủ coi bản đọc có `docType` mà không có `kind` là giấy tờ, thay vì đọc lại bằng đường `local`.

**Đường dự phòng.** `visionChat()` trả `null`, không tự chuyển đường, khi `paperProvider()` là `local`, khi `ANTHROPIC_DAILY_CALLS` đã hết (bộ đếm dùng chung với `chat()`), hoặc khi Claude lỗi hay quá 20 giây. Bên gọi khi đó đọc ảnh bằng đường cũ: Tesseract và `localChat()` chỉ trên chữ. Người dân không thấy lỗi của Anthropic. Client không tự thử lại. Lỗi chỉ log lớp lỗi và mã trạng thái.

## Hệ quả

- Khi bật, ảnh giấy tờ, kể cả số giấy tờ, được gửi tới Anthropic ở nước ngoài. `redact()` chỉ ẩn được chữ nên không áp được lên ảnh; `visionChat()` không chạy `redact`. Đơn vị bật tự chịu trách nhiệm về khoá API, chi phí và việc chuyển dữ liệu ra nước ngoài.
- Bản cài sạch (`./scripts/init-env.sh && docker compose up -d`) vẫn chạy nội bộ, không cần khoá.
- Ảnh và giá trị đọc được không ghi đĩa, không vào SeaweedFS, nhật ký hay RAG. Trên website chỉ có một dòng chung, không nêu tên mô hình, và chỉ hiện khi `GET /public/assistant` trả `paperCloud: true`.
- Đường `local` không đọc được chữ viết tay và nhận ra ảnh không phải giấy tờ kém hơn; đường này trả lời "không đọc được chữ trên ảnh" hoặc "chưa nhận ra đây là giấy tờ nào" thay vì đoán.
- Lượt đọc ảnh tính vào `ANTHROPIC_DAILY_CALLS` cùng lượt hỏi đáp.
- **Giới hạn ảnh của Anthropic.** Theo trang [Vision](https://platform.claude.com/docs/en/build-with-claude/vision) (đọc ngày 16/11/2026), Claude API nhận mỗi ảnh tối đa 10 MB **sau khi mã hoá base64** và tối đa 8000×8000 px; ảnh lớn hơn độ phân giải gốc của mô hình (cạnh dài 2576 px với các mô hình từ Claude 4.7 trở đi) được Anthropic thu nhỏ trước khi đọc. Máy chủ nhận tệp tới `PAPER_MAX_BYTES` (mặc định 10 MiB) và gửi nguyên tệp, không thu nhỏ; base64 làm tệp lớn thêm khoảng một phần ba, nên một ảnh trên khoảng 7,5 MB bị Anthropic từ chối và được đọc bằng đường `local` như mọi lỗi khác. Người dân không thấy lỗi, chỉ mất chất lượng của đường `anthropic` cho ảnh đó. Trang PDF đi dưới dạng ảnh xem trước JPEG do dịch vụ `ocr` dựng, không gửi tệp PDF gốc.
- **Đổi mô hình.** `visionChat()` buộc gọi công cụ bằng `tool_choice: { type: 'tool' }`. Theo hướng dẫn chuyển mô hình của Anthropic, Claude Haiku 5.5 (`claude-haiku-5-5`, mặc định) nhận cách này, kể cả khi bật suy nghĩ, nhưng khi đó trả lời bắt đầu ngay bằng lời gọi công cụ, không có bước suy nghĩ. Claude Opus 5.5 và Claude Sonnet 5.5 trả lỗi 400 cho `tool_choice` loại `tool` hay `any`. Vì vậy nếu đặt `ANTHROPIC_MODEL` sang một trong hai mô hình đó, mọi ảnh sẽ lặng lẽ đọc bằng đường `local` (nhật ký ghi `Anthropic paper call failed (BadRequestError 400)`). Muốn dùng các mô hình đó cần đổi `visionChat()` sang `tool_choice: { type: 'auto' }` kèm lời nhắc gọi công cụ và đo lại.

## Bổ sung ngày 16/11/2026: giấy đã đọc đi theo câu hỏi, máy chủ tự trả lời về tờ giấy

**Bối cảnh.** Trên bản chạy thật, một người dân gửi ảnh bằng tốt nghiệp kèm "giấy tờ của tôi còn hiệu lực không" mà không bấm "Xác nhận, thêm vào phiếu". Lời dẫn là câu mặc định (lời của mô hình bị bỏ, nhiều khả năng vì một ngày dạng chữ chép từ giấy, "20 tháng 09 năm 2019", trông như một thời hạn), câu hỏi không được trả lời, và các câu hỏi sau trả lời về Giấy xác nhận tình trạng hôn nhân: trang chỉ gửi kèm giấy đã xác nhận, nên `/public/ask` không biết có tấm bằng, và kho tri thức (bốn thủ tục) không có gì về văn bằng.

**Quyết định.**

- Câu hỏi sau mang theo mọi giấy đã đọc trên trang, theo giá trị đã sửa, đã xác nhận hay chưa. Xác nhận chỉ còn quyết định giấy nào vào phiếu chuẩn bị và tờ khai điền sẵn. Người dân không xác nhận vẫn được hỏi tiếp về giấy của mình.
- Máy chủ tự trả lời hai câu hỏi về tờ giấy mà kho tri thức không trả lời được: còn hạn không (ngày in trên giấy so với hôm nay) và dùng làm thủ tục gì (các thủ tục đang xuất bản có yêu cầu loại giấy đó). Không câu nào qua mô hình, nên không có kết luận nào ngoài ngày in và danh mục; câu trả lời "còn hạn" luôn nói việc giấy có được chấp nhận do cơ quan tiếp nhận quyết định. Chỉ câu hỏi chỉ vào một giấy trên trang ("giấy này", "giấy tờ của tôi", tên một loại giấy có trên trang, hoặc lời nhắn gửi kèm ảnh) mới đi đường này, để câu hỏi về một loại giấy khác hay về chuyện khác (giấy tờ nay đi kèm mọi câu hỏi) vẫn có câu trả lời có căn cứ. Máy chủ chỉ nói giấy "không ghi thời hạn" với các loại không bao giờ hết hạn; loại có thời hạn do luật định hay tính từ ngày cấp (như giấy xác nhận tình trạng hôn nhân) đi đường có căn cứ.
- Lời nhắn có câu hỏi gửi kèm ảnh được trang hỏi lại như một câu hỏi sau thẻ kết quả; lời dẫn của mô hình chỉ tóm tắt giấy. Máy kiểm lời dẫn bỏ các ngày trước khi tìm thời hạn, lệ phí hay điều luật.
- Tải lại trang giữ lượt có ảnh (không giữ ảnh).

**Hệ quả.** Giá trị đọc từ ảnh nay nằm trong `sessionStorage` của thẻ, trong cuộc trò chuyện đã lưu, tới khi đóng thẻ, kể cả giá trị chưa xác nhận; trước đây chỉ giấy đã xác nhận được lưu ở đó. Không có gì mới vào `localStorage`, máy chủ, nhật ký hay RAG. Mỗi câu hỏi trên trang gửi các giá trị đó tới máy chủ, và tới Claude khi trợ lý dùng Claude, qua `redact()` như trước.

## Kết quả đánh giá

Đo ngày 16/11/2026 trên commit `2098fe8`, trước khi máy chủ đổi sang khớp giá trị theo nguyên từ của dòng OCR (một giá trị chỉ là mảnh của một số hay một từ dài hơn không còn được tính là «đã kiểm»). Đo lại riêng phần OCR trên mã có cách khớp mới (Tesseract trên bộ mẫu, không gọi mô hình): trong 70 giá trị mong đợi, 61 nằm trong một dòng OCR theo cách khớp cũ (chứa chuỗi) và cũng 61 theo cách khớp nguyên từ, không giá trị nào bị mất. Lần đo `--vision` chưa được chạy lại.

Bộ mẫu là `app/data/sample-papers/` (giấy giả do `scripts/build-sample-papers.mjs` dựng). Ngoài 17 tệp của ADR 0023, bộ mẫu có bốn tệp cho bốn kịch bản demo (`giay-khai-sinh-lech.png`, `xac-nhan-cu-tru-dia-danh-cu.png`, `to-khai-1.004873-thieu.png`, `khong-phai-giay.png`) và một chỗ giữ sẵn cho tờ khai viết tay `to-khai-1.004873-viet-tay.jpg` (khoá `pending` trong `expected.json`: nhóm tự in, điền tay bằng tên và số giả rồi chụp; `eval-ocr.mjs` bỏ qua mục này và nhắc trên stderr). Ngày 16/11/2026 bộ mẫu thêm `van-bang.png` (bằng tốt nghiệp giả, loại `van-bang`) và `giay-to-khac-bien-lai.png` (biên lai giả, loại `giay-to-khac`, trường mong đợi ghi theo nhãn); bảng dưới đo trước khi có hai tệp này và trước khi danh mục được mở rộng, chưa đo lại.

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
