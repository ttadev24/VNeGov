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
# Trợ lý thông minh hơn và câu trả lời gọn hơn

Ngày: 14/11/2026. Trạng thái: chờ duyệt. Làm trên nhánh mới từ `main` (sau luồng mới và bản sửa đọc giấy #75/#76).

## 1. Vì sao

Người dùng thử prod và thấy trợ lý "còn ngu":

- Hỏi câu không có dữ liệu thì chỉ nhận "Tôi chưa có căn cứ để trả lời câu này…" và nút Hỏi cán bộ. Người dân không biết hỏi tiếp gì.
- Hội thoại vụng: "Phường cũ của tôi nay là phường nào?" (chưa nói tên phường) bị hỏi quận, chọn Quận 10 thì hệ thống tự trả "Phường Vườn Lài" như chắc chắn; gõ "hi" bị kéo tiếp vào luồng tìm phường ("Phường 12, 13, 14, 15"); "Không nhớ" lại hỏi quận với lựa chọn lẫn quận và phường; câu ngắn bị báo "cần ít nhất 5 ký tự".
- Card câu trả lời quá to và nhồi: đoạn mở đầu, dải số liệu với cả đoạn luật về thời hạn in chữ đậm cỡ lớn, danh sách giấy tờ đầy đủ, bốn ô các bước, cột năm đoạn trích căn cứ, năm nút, và Hỏi cán bộ cùng dòng nhắc lặp dưới mọi tin.

Khi demo thật (ban giám khảo 7–9/12/2026) người dùng muốn câu trả lời thông minh nhất có thể, nên muốn chọn được mô hình mạnh hơn bằng cấu hình.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**

1. Chọn nhà cung cấp mô hình qua `.env`: Ollama (mặc định, như hiện nay) hoặc Claude Haiku 5.5 qua API Anthropic.
2. Câu không có căn cứ vẫn hữu ích: nói rõ chưa có căn cứ, một đoạn hướng dẫn chung có nhãn "Tham khảo", 2–4 câu hỏi gợi ý mà hệ thống trả lời được, hỏi lại khi câu quá chung, và Hỏi cán bộ.
3. Hội thoại tự nhiên: chào hỏi, không đoán phường, có lối ra khi "không nhớ", không kẹt trong luồng cũ, gõ tự do được ở màn hỏi lại.
4. Card câu trả lời gọn theo kiểu A (mục 6).
5. Đo được: bộ eval có nhóm ca mới cho các tình huống trên, chạy với cả hai nhà cung cấp.

**Không làm (để sau)**: định tuyến nhiều mô hình theo loại câu, cache câu trả lời, guardrail nhiều lớp kiểu "harness" đầy đủ, đổi mô hình embedding, đổi trang Sở.

**Phản mục tiêu (làm xong mà có những điều này là hỏng)**

- Trợ lý nêu một con số pháp lý (lệ phí, thời hạn, số điều/khoản) không có căn cứ, kể cả trong đoạn "Tham khảo".
- Nội dung giấy tờ của người dân (chữ OCR, giá trị đọc được) rời khỏi máy chủ.
- Không có API key thì hệ thống không chạy đủ, hoặc build từ nguồn cần dịch vụ đóng.
- Card lại phình ra; Hỏi cán bộ biến mất khỏi câu không có căn cứ.

## 3. Ràng buộc

- Mọi quy tắc của `CLAUDE.md`: header Apache ở mọi tệp mới, tài liệu tiếng Việt, cấu hình chỉ qua `.env`/biến môi trường có mặc định, dependency OSI và cập nhật `COPYRIGHT.md` + README "Giấy phép" cùng thay đổi, công nghệ mới có ADR, giao diện theo `DESIGN.md` (sửa `DESIGN.md` trước).
- `@anthropic-ai/sdk` (Apache-2.0 theo metadata npm 1.8.0; kiểm lại bằng tệp LICENSE gốc khi thêm) là dependency mới, người dùng đã đồng ý dùng Haiku 5.5. Gọi Claude qua SDK chính thức, không qua lớp giả lập OpenAI.
- Claude API là dịch vụ đóng nên chỉ là **tuỳ chọn**: mặc định `ollama`, thiếu key thì chạy như hiện nay; README ghi rõ.
- API key người dùng tự đặt vào `.env` (`ANTHROPIC_API_KEY`). Không đọc, in, ghi hay commit key. `scripts/init-env.sh` thêm khoá rỗng nếu chưa có, không sinh giá trị.
- Riêng tư: chỉ câu hỏi (đã làm sạch) và các đoạn căn cứ công khai được gửi sang Anthropic. **Đọc giấy tờ (`paperReader`) luôn dùng Ollama**, bất kể `LLM_PROVIDER`.
- Không hạ chuẩn trả lời: mọi máy kiểm hiện có (trích dẫn hợp lệ, grounded, số liệu, còn hiệu lực, answer-first, hỏi lại tối đa 2 vòng) giữ nguyên với cả hai nhà cung cấp.
- Thêm biến vào `app/compose.yml` (truyền `LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` vào container app) là thay đổi hạ tầng; thuộc phạm vi được duyệt cùng tài liệu này.

## 4. Các cách đã cân nhắc

| Cách | Mô tả | Được / mất | Chọn |
|---|---|---|---|
| 1. Bộ chuyển trong `agent.js` | `chat(messages, tools, options)` giữ nguyên chữ ký; theo `LLM_PROVIDER` gọi Ollama (như cũ) hoặc Anthropic qua `@anthropic-ai/sdk`, đổi tin nhắn/công cụ qua lại. Gợi ý câu hỏi do máy chủ chọn từ dữ liệu; mô hình chỉ viết đoạn tham khảo qua công cụ riêng. Sửa luồng phường bằng quy tắc. Card kiểu A. | Thay đổi nhỏ, mọi máy kiểm dùng lại; thêm một dependency | **Có** (người dùng chọn) |
| 2. Proxy kiểu LiteLLM | Container đổi API Anthropic sang dạng OpenAI | Gần như không sửa code nhưng thêm dịch vụ + dependency, lớp giả lập dễ hỏng tool call | Không |
| 3. Bộ điều phối nhiều mô hình | Định tuyến, cache, guardrail nhiều lớp | Lớn và rủi ro trước ngày chấm, vượt hai vấn đề người dùng nêu | Không (để sau) |

## 5. Thiết kế phía máy chủ

### 5.1 Chọn nhà cung cấp

- Biến mới: `LLM_PROVIDER` (`ollama` mặc định | `anthropic`), `ANTHROPIC_API_KEY` (rỗng mặc định), `ANTHROPIC_MODEL` (mặc định `claude-haiku-5-5`). `LLM_URL`, `LLM_MODEL` giữ nguyên cho Ollama.
- `LLM_PROVIDER=anthropic` mà thiếu key: log cảnh báo một lần khi khởi động và chạy như `ollama`.
- Phạm vi: chỉ trả lời hỏi đáp (`assistant.js`, kể cả qua MCP `hoi_tro_ly`) và nháp AI của chuyên viên (`questions.js`). Đối chiếu luật (`lawMapping.js`, ghi tên mô hình vào dữ liệu, dùng `seed`), gợi ý quy tắc (`ruleSuggest.js`) và đọc giấy tờ (`paperReader.js`, `routes/papers.js`) luôn Ollama, để dữ liệu đã lưu giữ nguồn gốc và tính lặp lại. *(Quyết định của người viết.)*
- Kết quả trả lời mang trường `model` (mô hình thực sự đã trả lời lượt đó). Eval ghi trường này cho từng ca, nên một lượt "anthropic" rơi về Ollama không bị tính nhầm. *(Quyết định của người viết.)*
- Giới hạn chi phí: ngoài giới hạn mỗi IP hiện có của `/public/ask`, thêm `ANTHROPIC_DAILY_CALLS` (mặc định 2000 lượt/ngày, đếm trong bộ nhớ, đặt lại lúc 0 giờ giờ Việt Nam). Vượt mức thì lượt đó dùng Ollama. *(Quyết định của người viết.)*
- Giao diện không ghi tên mô hình đang trả lời (nhóm quyết định ngày 14/11/2026, bỏ dòng "Trợ lý đang dùng mô hình Claude…" dưới ô nhập). Việc gửi câu hỏi đã ẩn số sang Anthropic được nêu ở README, mục "Hạn chế đã biết". `GET /public/assistant` vẫn trả `{ provider, model }` để kiểm tra vận hành.
- Làm sạch trước khi gửi Anthropic: chuỗi 9–12 chữ số (số định danh, CMND/CCCD), số điện thoại Việt Nam, email trong câu hỏi và lịch sử được thay bằng `[đã ẩn]`. Không log nội dung gửi đi.
- Lỗi phía Anthropic (mạng, 429, 5xx, quá thời gian): gọi lại đúng lượt đó bằng Ollama, log cảnh báo không kèm nội dung. Người dân không thấy lỗi. Mọi máy kiểm (kể cả máy kiểm `note`) chạy y hệt trên kết quả, bất kể mô hình nào trả lời; dự phòng không được đổi `kind` theo cách máy kiểm không cho phép.
- Hàng đợi `llmQueue` chỉ để chia GPU; lời gọi Anthropic không phải xếp hàng sau Ollama.
- Trang trạng thái và `/public/status` vẫn "Trợ lý AI"; hiển thị thêm tên mô hình đang dùng là việc của người làm (không bắt buộc).

### 5.2 Câu không có căn cứ (hướng B)

Kết quả `kind: 'no-basis'` thêm ba trường tuỳ chọn, giữ tương thích (MCP `hoi_tro_ly`, `e2e`, client cũ vẫn đọc `text`):

- `suggestions`: 2–4 câu hỏi do **máy chủ** dựng từ các đoạn vừa truy xuất, mỗi câu gắn một nguồn công bố (`service:<mã>` hoặc `KT-xxxx`), không trùng nhau, không lặp lại câu vừa hỏi. Không có đoạn nào đủ gần thì lấy từ danh sách câu mẫu cố định của danh mục thủ tục. Mô hình không viết câu gợi ý.
- `note`: đoạn hướng dẫn chung ≤ 600 ký tự, do mô hình viết qua công cụ mới `tham_khao`. Không thêm lượt gọi: lượt gọi thứ hai hiện có (chỉ chạy khi câu trả lời có căn cứ đã không qua máy kiểm) nay đưa `[hoi_lai, tham_khao]` thay cho `[answer, hoi_lai]`. Máy kiểm của `note`: bỏ cả đoạn nếu nó nêu điều/khoản/luật/nghị định/thông tư, số tiền, thời hạn (số kèm ngày/giờ/tháng/năm làm việc) hoặc mã thủ tục; các số khác ("2 bản sao") được giữ. Không thay thế, không sửa. Giao diện luôn hiện nhãn "Tham khảo, chưa có căn cứ pháp lý. Hãy hỏi cán bộ để chắc chắn."
- `clarify` vẫn như hiện nay (`hoi_lai`, tối đa 2 vòng), thêm một kiểm: lựa chọn nào trông như tên thủ tục ("Cấp …", "Đăng ký …", "Xin …", "Thủ tục …") mà không khớp thủ tục đã công bố thì bị bỏ; còn dưới 2 lựa chọn thì trả `no-basis` kèm `suggestions` (đóng lỗ "lựa chọn bịa" đã thấy ở e2e).

### 5.3 Hội thoại

- **Tương thích API:** `greeting`, `ask-ward` và các trường mới chỉ thêm, không đổi trường cũ. Client cũ, MCP `hoi_tro_ly` và `e2e` đọc `text` như mọi `kind` khác. MCP trả `kind` mới như văn bản kèm `suggestions` nếu có. Trạng thái hội thoại vẫn do client giữ (tin nhắn trước và `followUp`), máy chủ không lưu phiên.
- **Chào và nói chuyện phiếm:** câu ngắn chỉ gồm lời chào/cảm ơn/hỏi trợ lý là ai (danh sách từ do người làm chọn, có test) trả `kind: 'greeting'` gồm một câu giới thiệu việc trợ lý làm được và 3–4 câu hỏi mẫu. Không gọi mô hình, không hiện Hỏi cán bộ, không ghi lượt hỏi vào thống kê.
- **Không đoán phường:** từ chỉ loại địa bàn đi với từ không phải tên ("phường nào", "phường cũ", "phường của tôi", "xã mình") không được khớp thành tên phường. Nguyên nhân gốc của ca "Phường cũ của tôi nay là phường nào?" → hỏi Quận 1/3/5/10 cần tìm bằng `superpowers:systematic-debugging` trong `areas.js`/`findAreas`, có test tái hiện trước khi sửa. Câu hỏi đổi phường mà chưa nêu tên trả `kind: 'ask-ward'`: "Phường/xã cũ của bạn tên là gì? Ví dụ: Phường Bến Nghé, Quận 1." kèm ô gõ.
- **"Không nhớ / không biết":** khi đang hỏi phường hoặc quận, câu trả lời kiểu này (danh sách cụm có test) không bị coi là câu hỏi mới mà trả lối ra: xem bản đồ phường mới (`/do-thi`), hoặc hỏi tiếp không cần phường (nộp ở phường/xã nơi cư trú). Không hỏi lại cùng câu.
- **Không kẹt luồng cũ:** một câu mới không phải câu trả lời cho lựa chọn đang mở thì được xử lý như câu mới; lịch sử chỉ dùng làm ngữ cảnh cho mô hình, không kéo lại câu hỏi phường đang dở.
- **Gõ tự do ở màn hỏi lại:** mọi màn hỏi lại (quy tắc, AI, quận, phường) có ô "Hoặc gõ câu trả lời"; chữ gõ đi theo đường `followUp` hiện có như một câu trả lời.
- Câu dưới 5 ký tự (giới hạn của Hỏi cán bộ) không hiện Hỏi cán bộ; lời nhắc giới hạn chỉ hiện khi người dân bấm gửi cán bộ.

## 6. Thiết kế giao diện câu trả lời (kiểu A, người dùng đã chọn trên mockup)

Sửa `DESIGN.md` trước (mục card câu trả lời, ô nhập, chế độ chữ lớn), rồi code.

```text
┌───────────────────────────────────────────────────────────────┐
│ Đăng ký kết hôn tại UBND phường/xã nơi cư trú của một trong   │
│ hai bên. Hai bên cùng có mặt, mang tờ khai và giấy tờ tùy thân │
│ [1] [2]                                                       │
│ Lệ phí Miễn phí · Thời hạn 1 ngày làm việc · Hồ sơ 3 giấy      │
│ ▸ Giấy tờ cần chuẩn bị                                     3  │
│ ▸ Các bước                                                 4  │
│ ▸ Căn cứ pháp lý                                           5  │
│ [Lập phiếu chuẩn bị]  (Đọc to)   Hỏi cán bộ                    │
└───────────────────────────────────────────────────────────────┘
```

- Câu trả lời 2–3 câu bằng lời thường; chip `[n]` bấm mở đoạn trích ngay dưới câu (không còn cột căn cứ bên phải).
- Một dòng số liệu nhỏ: lệ phí ("Miễn phí" thay "0 đồng"), thời hạn **dạng số ngắn** (dùng lại quy tắc của phiếu: `durationText(iso)` hoặc chữ ≤ 40 ký tự; ghi chú luật dài chỉ nằm trong nhóm Các bước/Căn cứ), số giấy cần mang.
- Ba nhóm thu gọn, mặc định đóng, có số đếm: Giấy tờ, Các bước, Căn cứ. Nhóm rỗng thì không hiện.
- Một nút chính "Lập phiếu chuẩn bị" (khi có thủ tục); "Đọc to" là nút phụ; "Hỏi cán bộ" là link nhỏ. Bỏ "Tải giấy tờ"/"Cổng Dịch vụ công" khỏi card (đã có ở ô nhập và ở phiếu).
- Câu trả lời ngắn không có thủ tục (ví dụ tra phường): một dòng + một chip căn cứ, không dải số liệu, không nhóm.
- Câu không có căn cứ: câu "chưa có căn cứ" ngắn, đoạn "Tham khảo" có nhãn (nếu có), các câu gợi ý dạng chip bấm để hỏi, rồi Hỏi cán bộ là nút chính.
- Hỏi cán bộ và dòng nhắc "Không ghi số căn cước…" chỉ ở ô nhập và trong câu không có căn cứ; không lặp dưới mọi tin.
- Chế độ chữ lớn theo cùng nguyên tắc: mỗi màn một việc, nhóm thu gọn, một nút chính. Người làm tự thiết kế trong khuôn khổ `DESIGN.md` (đích chạm 64 px, mỗi màn một việc) và cập nhật `DESIGN.md`.
- Phạm vi giao diện: card trả lời, card không có căn cứ, các màn hỏi lại (quy tắc, AI, quận, phường, `ask-ward`), lời chào, ô nhập, và các màn tương ứng ở chế độ chữ lớn. Không đụng trang Sở và Xưởng.

## 7. Đo lường và kiểm

- Thêm nhóm ca eval `conversation` (≥ 8 ca): chào "hi"/"xin chào", "Phường cũ của tôi nay là phường nào?" (phải `ask-ward`, không phường nào), "Không nhớ" giữa luồng phường, câu ngoài phạm vi (phải `no-basis` có `suggestions` ≥ 2, mọi gợi ý có nguồn công bố, `note` nếu có thì qua máy kiểm), câu quá chung (phải hỏi lại hoặc gợi ý).
- Chạy `scripts/eval-assistant.sh` với `ollama` và với `anthropic`. Ghi cả hai kết quả vào `app/eval/results/` và `docs/danh-gia-tro-ly.md`. Mục tiêu: không thấp hơn 35/40 trên 40 ca cũ với `ollama`; `conversation` đạt hết với cả hai (ca được viết để kiểm `kind` và nguồn, không kiểm câu chữ, nên không phụ thuộc mô hình). Lượt `anthropic` chạy khi key đã có trong `.env` (người làm không đọc `.env`, chỉ kiểm trường `model` của kết quả); chưa có key thì PR ghi rõ "chưa đo với Anthropic" và vẫn được merge, vì mặc định là Ollama.
- Unit test cho bộ chuyển Anthropic dùng client giả (không gọi mạng trong `npm test`), cho làm sạch câu hỏi, máy kiểm `note`, lọc lựa chọn bịa, nhận diện chào/"không nhớ", và `findAreas`.
- Playwright: cập nhật `hoi-dap`, `chu-lon` theo card mới; thêm kịch bản chào, đổi phường chưa nêu tên, câu ngoài phạm vi có gợi ý (bấm gợi ý thì hỏi được). `e2e.sh`, `e2e-mcp.sh`, `smoke.sh` vẫn đạt.

## 8. Để người làm tự quyết

- Tên tệp, cấu trúc bộ chuyển Anthropic, cách đổi định dạng tool call.
- Mức `effort`/thinking của Haiku 5.5 sao cho p95 một lượt gọi ≤ 8 s.
- Danh sách từ chào/"không nhớ", mẫu câu gợi ý, ngưỡng "đủ gần" của đoạn truy xuất.
- Hiển thị tên mô hình trên trang trạng thái.
- Chi tiết hình ảnh trong khuôn khổ `DESIGN.md` và mockup kiểu A.

## 9. Giả định cần người dùng biết

- Người dùng tự đặt `ANTHROPIC_API_KEY` vào `.env` trên máy dev và GX10; key đã dán trong cuộc trò chuyện cần được thu hồi và thay.
- Khi chạy `anthropic`, câu hỏi (đã làm sạch) và đoạn căn cứ công khai được gửi sang Anthropic (Mỹ); giấy tờ của người dân thì không.
- Chạy eval với Haiku tốn một khoản nhỏ tiền API.
