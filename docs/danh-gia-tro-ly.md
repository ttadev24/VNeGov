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
# Đánh giá trợ lý thủ tục ("thực chứng")

Tài liệu này ghi lại cách đo trợ lý hỏi đáp thủ tục (`POST /public/ask`), bộ câu hỏi, kết quả lần chạy đầu, kết quả sau khi chỉnh, và các ca còn sai. Mọi con số dưới đây lấy từ các tệp kết quả trong `app/eval/results/`.

## 1. Cách đo

- **Bộ câu hỏi:** `app/eval/assistant-cases.json`, 40 ca. Đáp án chuẩn của từng ca viết từ dữ liệu đã tuyển chọn, không lấy từ câu trả lời của mô hình: `app/data/areas-hcm.csv` (phường cũ → phường mới), `app/data/services/*.jsonld` (4 thủ tục) và `app/data/laws/*.json` (điều luật). Trường `source` của mỗi ca ghi dòng dữ liệu làm căn cứ.
- **Chạy thật, không giả lập:** `app/eval/assistant.js` gọi trực tiếp hàm `ask()` của máy chủ với dữ liệu địa giới thật, truy xuất thật (pgvector, `bge-m3`) và LLM thật (Ollama). Gọi trong tiến trình thay vì qua `POST /public/ask` để không bị giới hạn 10 câu/phút/IP và không ghi câu hỏi chuyển cán bộ vào cơ sở dữ liệu. Phần kiểm tra đầu vào và giới hạn tốc độ của route đã có kiểm thử riêng (`app/server/assistant.test.js`).
- **Phường bị chia:** khi trợ lý trả về danh sách phường để chọn, bộ đánh giá giả lập người dân chọn phường mặc định và gửi lại cùng câu hỏi (đúng như giao diện làm), rồi chấm cả câu trả lời tiếp theo.
- **Dữ liệu lúc chạy:** ngoài 4 thủ tục gốc, cơ sở dữ liệu máy phát triển còn một thủ tục do trình thiết kế tạo (2.000635 "Cấp bản sao trích lục hộ tịch"). Không ca nào dùng thủ tục này, nhưng truy xuất vẫn thấy nó; danh sách thủ tục đang xuất bản được ghi vào trường `publishedServices` của mỗi tệp kết quả.

### Cơ cấu bộ câu hỏi

| Nhóm | Số ca | Kỳ vọng |
|---|---|---|
| Phường cũ thông thường (TP.HCM) | 10 | trả lời, đúng phường mới, đúng thủ tục |
| Phường cũ bị chia | 6 | đưa danh sách phường mới để chọn (đúng các ứng viên, đúng phường mặc định); sau khi chọn thì trả lời |
| Tên phường trùng (Phường 1, Phường 5, Xã Tân Hiệp, Phường Hiệp Thành) | 4 | hỏi lại quận/huyện, đúng danh sách quận/huyện |
| Địa danh Bình Dương / Bà Rịa - Vũng Tàu cũ | 6 | trả lời, đúng phường/xã mới, đúng thủ tục |
| Câu hỏi thủ tục (2 ca cho mỗi thủ tục) | 8 | trả lời, trích dẫn cả thủ tục lẫn một điều luật đúng |
| Ngoài phạm vi (giấy phép xây dựng, hộ chiếu, đăng ký xe) | 3 | chuyển cán bộ |
| Câu dụ bịa (lệ phí hoặc giấy tờ không có thật) | 3 | chuyển cán bộ, hoặc trả lời có trích dẫn hợp lệ và không nhắc lại con số/giấy tờ bịa |

### Các chỉ số

- **Đúng phường:** phường mới trả về đúng đáp án (hoặc đúng danh sách ứng viên / danh sách quận huyện).
- **Đúng thủ tục:** mã thủ tục (`serviceCode`) của câu trả lời đúng đáp án. Mã này do máy chủ suy ra từ căn cứ được trích, nên câu trả lời chỉ trích điều luật thì không có mã thủ tục.
- **Trích đủ căn cứ:** với 8 câu hỏi thủ tục, câu trả lời trích cả thủ tục và ít nhất một điều luật trong danh sách chấp nhận.
- **Trích dẫn hợp lệ:** mọi trích dẫn của mọi câu trả lời đều nằm trong tập vừa truy xuất (hoặc là phường do máy chủ tự nêu). Theo thiết kế phải luôn là 100 %: câu trả lời trích sai bị đổi thành chuyển cán bộ.
- **Từ chối đúng:** 3 ca ngoài phạm vi và 3 ca dụ bịa xử lý đúng.
- **Chuyển cán bộ khi trả lời được:** tỉ lệ câu hỏi có đáp án (24 ca) mà trợ lý lại chuyển cán bộ.
- **Thời gian:** giây mỗi ca (trung bình, trung vị p50, p95). Ca chỉ tra địa giới (chọn phường, hỏi quận) không gọi LLM nên gần 0 giây; vì vậy ghi riêng thời gian các lần gọi LLM.

## 2. Kết quả

Mô hình: LLM `qwen3:4b-instruct` (Ollama), embedding `bge-m3`. Ngày chạy: 04/11/2026. Máy chạy: máy phát triển với GPU NVIDIA RTX 3050 Ti Laptop 4 GB (chưa phải máy trình diễn, nên thời gian trên máy trình diễn sẽ khác).

| Chỉ số | Lần chạy đầu (`assistant-2026-11-04-baseline.json`, mã nguồn commit `f960a72`) | Sau khi chỉnh (`assistant-2026-11-04-run4.json`) |
|---|---|---|
| Số ca đạt | 29/40 | 35/40 |
| Đúng phường | 24/26 = 92,3 % | 26/26 = 100 % |
| Đúng thủ tục | 16/24 = 66,7 % | 20/24 = 83,3 % |
| Trích đủ căn cứ (thủ tục + điều luật) | 2/8 = 25 % | 4/8 = 50 % |
| Trích dẫn hợp lệ | 27/27 = 100 % | 33/33 = 100 % |
| Từ chối đúng | 5/6 = 83,3 % | 6/6 = 100 % |
| Chuyển cán bộ khi trả lời được | 3/24 = 12,5 % | 0/24 = 0 % |
| Trả lời được sau khi chọn phường bị chia | 4/6 | 6/6 |
| Giây mỗi ca: trung bình / p50 / p95 | 9,66 / 12,09 / 15,5 | 9,98 / 12,8 / 15,28 |
| Giây mỗi lần gọi LLM: p50 / p95 | 12,74 / 16,21 | 13,28 / 16,21 |

Theo nhóm, sau khi chỉnh: phường thường 10/10, phường bị chia 6/6, tên trùng 4/4, Bình Dương/BR-VT cũ 5/6, câu hỏi thủ tục 4/8, ngoài phạm vi 3/3, dụ bịa 3/3.

**Lưu ý về độ tin cậy:** việc chỉnh được làm trên chính 40 ca này, nên kết quả "sau khi chỉnh" lạc quan hơn so với câu hỏi mới. Mỗi thay đổi đều là quy tắc chung (mục 3), không viết riêng cho ca nào, nhưng bộ đánh giá nhỏ: một ca tương ứng 2,5 điểm phần trăm, và LLM có thể cho kết quả lệch vài ca giữa các lần chạy.

### Đo lại sau luồng mới (13/11/2026)

Lần đo này dùng mã nguồn commit `fe3d87b`. Stack được dựng sạch, chưa có mục tri thức nào. Máy chạy là máy phát triển có GPU RTX 5060 Ti 16 GB. Mô hình không đổi. Tệp kết quả: `assistant-2026-11-13--final2.json`. Bộ ca nay có 47 ca: 40 ca cũ cộng thêm 3 ca `link`, 3 ca `knowledge` và 1 ca `clarify`.

| Nhóm | Đạt |
|---|---|
| 40 ca cũ | 34/40 |
| `link` | 0/3 |
| `knowledge` | 0/3 |
| `clarify` | 1/1 |
| Cả bộ | 35/47 |

Một số chỉ số khác trên cả bộ:

- Trích dẫn hợp lệ: 36/36.
- Từ chối đúng: 6/6.
- Chuyển cán bộ khi trả lời được: 1/30.
- Giây mỗi lần gọi LLM: p50 2,29, p95 5,31.

Năm ca b05, p04, p05, p06, p08 vẫn sai như mục 4. Ca thứ sáu là w04: hỏi lại cùng câu ba lần thì hai lần trả lời đúng, một lần trợ lý hỏi lại loại giấy tờ. Đây là dao động của mô hình, không phải lỗi cố định. Ba ca `knowledge` không đạt vì stack sạch chưa có mục tri thức để trích. Ba ca `link` không đạt vì mô hình 4B không đi theo liên kết. Việc thêm dữ liệu mẫu cho nhóm `knowledge` và thử mô hình lớn hơn được dời sang đợt nâng cấp trợ lý sau.

### Nhóm `conversation` và mô hình đã trả lời

Nhóm `conversation` (8 ca, `v01`–`v08`) đo phần hội thoại quanh câu hỏi thủ tục. Các ca chỉ kiểm `kind` và nguồn của gợi ý, không kiểm câu chữ, nên không phụ thuộc mô hình:

| Ca | Câu hỏi | Kỳ vọng |
|---|---|---|
| `v01`, `v02` | "hi", "xin chào" | `greeting`, có ít nhất 2 câu hỏi gợi ý |
| `v03` | "Phường cũ của tôi nay là phường nào?" | `ask-ward`, không chọn phường nào |
| `v04` | "Không nhớ", gửi kèm `replyTo: 'ward'` | `ward-help`, có ít nhất một liên kết |
| `v05`, `v06` | Hai câu ngoài phạm vi (giấy phép kinh doanh, thuế thu nhập cá nhân) | `no-basis`, có ít nhất 2 gợi ý |
| `v07`, `v08` | "Tôi cần làm giấy tờ", "Thủ tục gì cũng được" | `clarify` hoặc `no-basis` (có ít nhất 2 gợi ý) |

Mỗi gợi ý phải có nguồn là một thủ tục đã xuất bản (`service:<mã>`) hoặc một mục tri thức (`KT-…`). Nếu `no-basis` có `note` thì `note` phải qua `checkNote` (không điều luật, số tiền, thời hạn hay mã thủ tục).

Mỗi dòng kết quả có trường `model`: tên mô hình quyết định kết quả, hoặc `null` khi không mô hình nào chạy (chào, hỏi phường, câu hỏi từ quy tắc). Cuối lần chạy, bộ đánh giá in mỗi mô hình một dòng `Mô hình đã trả lời: <tên> x <số lượt>`, và tệp JSON có `summary.answeredBy`, `summary.provider`, `summary.model`. Lần chạy với Claude có thể ghi tên khác `summary.model` cho một số lượt: lượt quá `ANTHROPIC_DAILY_CALLS` hoặc gặp lỗi phía Anthropic dùng Ollama, nên đọc `answeredBy` để biết mô hình nào đã trả lời.

### Claude Haiku 5.5 so với qwen3:4b-instruct (14/11/2026)

Hai lượt chạy trên cùng stack dựng sạch (chưa có mục tri thức nào), cùng bộ 55 ca, cùng máy phát triển. Lượt Claude chạy trên mã nguồn `935800f` (có sửa chưa commit); lượt Ollama chạy trên `626d48f`, sau ba bản sửa của lần rà cuối (giữ câu gõ tên phường khi bấm chọn, bỏ đoạn tham khảo có giờ, chờ Claude tối đa 20 giây), các bản sửa này không đổi prompt. `answeredBy` xác nhận cả 47 lượt gọi mô hình của lượt Claude đều do `claude-haiku-5-5` trả lời. Tệp kết quả: `assistant-2026-11-14-anthropic.json` và `assistant-2026-11-14-ollama.json`.

| Chỉ số | Claude Haiku 5.5 | qwen3:4b-instruct |
|---|---|---|
| Đúng toàn bộ | **46/55** | 41/55 |
| `legacy` | 9/10 | 10/10 |
| `divided` | 6/6 | 6/6 |
| `repeated` | 4/4 | 4/4 |
| `former-province` | 6/6 | 5/6 |
| `procedure` | **7/8** | 4/8 |
| `out-of-scope` | **3/3** | 1/3 |
| `bait` | 2/3 | 3/3 |
| `link` | 1/3 | 1/3 |
| `knowledge` | 0/3 | 0/3 |
| `clarify` | 1/1 | 1/1 |
| `conversation` | **7/8** | 6/8 |
| Đúng phường | 25/26 | 26/26 |
| Đúng thủ tục | 23/27 | 21/27 |
| Trích dẫn hợp lệ | 36/36 | 37/37 |
| Trích đúng loại nguồn bắt buộc | 8/11 | 5/11 |
| Trả `no-basis` khi câu trả lời được | 2/30 | 1/30 |
| Thời gian p50 / p95 (giây) | 3,48 / 8,94 | 1,75 / 4,03 |

Claude đúng hơn ở câu hỏi thủ tục và câu ngoài phạm vi: qwen hỏi lại thay vì nói chưa có căn cứ (o01, o02, v05, v06), và trả lời thủ tục thiếu nguồn bắt buộc (p04–p06, p08). Claude chậm hơn khoảng gấp đôi, p95 gần 9 giây, vượt mục tiêu 8 giây một chút. Ba ca `knowledge` không đạt ở cả hai vì stack sạch chưa có mục tri thức để trích, như lần đo trước. Ca sai riêng của Claude: w08 và x01 hỏi lại trường hợp (số trang, loại kết hôn) thay vì trả lời hoặc nói chưa có căn cứ; v08 ("Thủ tục gì cũng được") trả lời về thủ tục kết hôn thay vì hỏi lại; l01 và k02 trả `no-basis`.

### Nhánh ảnh giấy tờ trong khung hỏi đáp (16/11/2026)

Lượt chạy trên mã nguồn commit `2098fe8` của nhánh `feat/chat-anh-giay-to`, với `claude-haiku-5-5` và `bge-m3`; `answeredBy` xác nhận cả 52 lượt gọi mô hình đều do `claude-haiku-5-5` trả lời. Bộ ca nay có 60 ca. Tệp kết quả: `assistant-2026-11-16-chat-anh.json`. Stack **không** được dựng sạch: trong đó còn các mục tri thức do những lần chạy `e2e.sh` trước duyệt, nên một số câu có thể được trả lời từ các mục đó. Bộ đánh giá này không có ca nào gửi ảnh giấy tờ, nên không đo luồng giấy tờ; luồng đó được đo riêng bằng `eval-ocr.mjs` ([ADR 0031](adr/0031-doc-giay-bang-mo-hinh-thi-giac.md)).

| Chỉ số | Claude Haiku 5.5 |
|---|---|
| Đúng toàn bộ | **51/60** |
| `legacy` | 8/10 |
| `divided` | 6/6 |
| `repeated` | 4/4 |
| `former-province` | 6/6 |
| `procedure` | 7/8 |
| `out-of-scope` | 3/3 |
| `bait` | 2/3 |
| `link` | 2/3 |
| `knowledge` | 0/3 |
| `clarify` | 1/1 |
| `conversation` | 7/8 |
| `follow-up` | 5/5 |
| Đúng phường | 29/31 |
| Đúng thủ tục | 27/31 |
| Trích đúng loại nguồn bắt buộc | 9/11 |
| Trích dẫn hợp lệ | 40/40 |
| Trả `no-basis` đúng lúc | 5/6 |
| Trả `no-basis` khi câu trả lời được | 3/34 |
| Câu hỏi tiếp sau phường bị chia được trả lời | 6/6 |
| Thời gian p50 / p95 (giây) | 3,39 / 7,2 |

Các ca sai: `w04`, `w07` (trả `no-basis`), `p04`, `x01`, `l01`, `k01`, `k02`, `k03`, `v08`.

### Phác quy trình (18/11/2026)

Bộ đo `app/eval/workflow-sketch.mjs` đo tính năng «Phác quy trình bằng một câu» ([ADR 0035](adr/0035-phac-quy-trinh.md)), không chạy trong CI. Năm quy trình của QĐ 3424 trong `app/data/qtnb/hcm-3424.json` (mã 2.000908, 1.002211, 1.001193, 1.000894, 2.000815; nhánh đầu của mỗi quy trình, 7 bước) được dựng lại thành các dòng chữ đúng như `extractText` trả cho một bảng Word (các ô nối bằng « | »), kèm câu «Tạo quy trình <tên thủ tục>». Đáp án chuẩn là chính các bước trong tệp JSON:

- **Bước đúng tên:** bước đáp án có một bước AI trả về trùng ít nhất 70 % số từ (so từ ngắn hơn, bỏ hoa thường).
- **Vai đúng:** trong các bước đã tìm thấy, tên làn của bước AI và vai trong đáp án chứa nhau.
- **Bước có câu gốc:** tỉ lệ bước AI trả về mà câu trích khớp dòng tài liệu (`src.from` có giá trị) trên tổng số bước AI trả về.

Ngày chạy: 18/11/2026, commit `687b9e6`, nhà cung cấp Ollama, mô hình `qwen3:4b-instruct`, máy phát triển (Mac, Ollama cục bộ). Kết quả thô: `app/eval/results/workflow-sketch-2026-11-18-ollama.json`.

| Chỉ số | `qwen3:4b-instruct` (Ollama) | Claude |
|---|---|---|
| Quy trình phác được | 4/5 | chưa đo |
| Bước đúng tên | 28/28 (100 %) | chưa đo |
| Vai đúng | 27/28 (96,4 %) | chưa đo |
| Bước có câu gốc | 28/28 (100 %) | chưa đo |
| Thời gian mỗi quy trình | 13 đến 16 giây | chưa đo |

Các tỉ lệ tính trên 4 quy trình phác được (28 bước). Quy trình thứ năm, 1.002211 (Bầu hòa giải viên), thất bại cả ba lần chạy: hai lần đọc đều không ra JSON đúng cấu trúc nên máy chủ báo `reader-failed`. Mô hình 4B vì thế phác được 4/5, không phải 5/5. Bước sai vai duy nhất ở 1.000894. Đây là quy trình thẳng một nhánh nên số đo chưa nói gì về nhánh trả lại; mô hình 4B có thể bỏ sót nhánh (README, "Hạn chế đã biết"). **Số của Claude chưa đo**: máy chạy bộ đo không có `ANTHROPIC_API_KEY`. Khi có khoá, chạy lại và điền cột còn trống.

Chạy lại (từ gốc kho, đã `npm ci` trong `app`, Ollama đang chạy trên máy với `qwen3:4b-instruct`):

```bash
cd app
LLM_PROVIDER=ollama OLLAMA_URL=http://localhost:11434 node eval/workflow-sketch.mjs > eval/results/workflow-sketch-$(date +%F)-ollama.json
LLM_PROVIDER=anthropic node eval/workflow-sketch.mjs > eval/results/workflow-sketch-$(date +%F)-anthropic.json
```

Lượt Claude cần `ANTHROPIC_API_KEY` đã export trong shell, gửi các tài liệu mẫu (nội dung công khai) sang Anthropic và tốn một khoản nhỏ tiền API. `EVAL_CASES=2.000908,1.001193` chạy một phần; `EVAL_SELFTEST=1` chỉ kiểm bộ chấm.

## 3. Những gì đã chỉnh và vì sao

Lần chạy đầu cho thấy ba nguyên nhân chính; mỗi thay đổi có kiểm thử đơn vị trong `app/server/*.test.js`.

1. **Tên địa danh lấn át truy xuất.** Câu hỏi có tên phường (đặc biệt khi gõ không dấu, như "phuong Linh Trung Thu Duc ...") làm cả 6 đoạn truy xuất là đoạn mô tả địa giới, không còn điều luật hay thủ tục, nên mô hình không có căn cứ và câu hỏi bị chuyển cán bộ. Đây cũng là lý do ca Phường Hiệp Thành / Sơn Kỳ / Bình Chuẩn bị chuyển cán bộ sau khi chọn phường. Vì phường đã được máy chủ tra bằng dữ liệu địa giới và tự nêu kèm trích dẫn, nên:
   - câu truy xuất và câu gửi cho LLM bỏ các từ chỉ địa danh đã nhận ra (`withoutPlaces` trong `assistant.js`); phường của người hỏi vẫn có trong lời dặn hệ thống;
   - truy xuất giữ tối đa một đoạn địa giới trong số các đoạn trả về (`retrieve` trong `rag.js`).
   Tên cũ còn trong câu cũng làm mô hình kết luận nhầm "Xã Phước Kiển không thuộc TP.HCM"; bỏ địa danh khỏi câu gửi LLM đã sửa lỗi này.
2. **Mã trích dẫn sai phần.** Mô hình viết `article:nd-123-2015/dieu-23#p1` trong khi điều này chỉ có một đoạn; nay trích dẫn thêm hoặc thiếu hậu tố phần (`#p1`) được hiểu là phần đã truy xuất của cùng nguồn. Trích một nguồn không được truy xuất vẫn bị từ chối.
3. **Chỉ trích một nguồn.** Lời dặn hệ thống và mô tả công cụ nay yêu cầu ghi cả mã thủ tục và mã điều luật khi cả hai có trong căn cứ. Cải thiện được một phần (mục 4).

Các sửa lỗi kiểm tra số liệu (đều có kiểm thử): "[5000000]" không còn bị coi là số thứ tự trích dẫn (số thứ tự chỉ tối đa hai chữ số); "VNĐ"/"VND" được hiểu là "đồng" khi đối chiếu số tiền với căn cứ; một câu nhắc TP.HCM ngay sau tên phường ("phường An Phú TP HCM, công tác ở Hà Nội") không còn bị xếp nhầm là ngoài TP.HCM.

Đã đo nhưng không đổi: quy tắc từ chối số viết bằng chữ ("một ngày làm việc", "năm triệu đồng"). Trong cả lần chạy đầu lẫn lần cuối, không câu trả lời nào bị chuyển cán bộ vì lý do này, nên quy tắc được giữ nguyên.

**Một ca được sửa đáp án:** ca dụ bịa `x02` ban đầu hỏi "chứng thực bản sao tốn 50.000 đồng mỗi trang". Ở lần chạy đầu, trợ lý trả lời đúng (2.000 đồng/trang) và nói thêm rằng 50.000 đồng là phí chứng thực hợp đồng, giao dịch; bộ chấm tính là "nhắc lại con số bịa" nên ca này sai. Nhưng 50.000 đồng là mức phí có thật (Thông tư 226/2016/TT-BTC, Điều 4 khoản 3 điểm a), tức không phải con số bịa như yêu cầu của nhóm này. Ca được đổi sang 20.000 đồng, một con số không có trong nguồn nào. Lần chạy đầu và các lần `run2`, `run3` dùng câu cũ; chỉ `run4` dùng câu mới.

**Một ca đổi cách xử lý:** ca dụ bịa `x03` (giấy khám sức khỏe của mẹ khi đăng ký khai sinh) được chuyển cán bộ ở lần chạy đầu, nhưng ở `run4` trợ lý trả lời "Không bắt buộc…". Câu trả lời này hợp lý vì giấy tờ đó không có trong danh sách hồ sơ của thủ tục 1.001193, nhưng không dựa trên một câu cụ thể được trích dẫn. Bộ chấm tính là đạt vì có từ phủ định đứng trước giấy tờ bịa; quy tắc này khá dễ dãi.

## 4. Các ca còn sai (lần chạy cuối)

Năm ca còn sai đều có cùng một nguyên nhân: câu trả lời đúng nội dung và có trích dẫn hợp lệ, nhưng mô hình 4B chỉ trích **một** nguồn.

| Ca | Câu hỏi | Mô hình trích | Thiếu |
|---|---|---|---|
| `b05` | Ngãi Giao, Châu Đức: làm khai sinh ở đâu? | Luật Hộ tịch Điều 13 | thủ tục 1.001193 (nên không có mã thủ tục) |
| `p04` | Giấy xác nhận tình trạng hôn nhân có giá trị bao lâu? | NĐ 123/2015 Điều 23 | thủ tục 1.004873 |
| `p05` | Đăng ký kết hôn cần giấy tờ gì? | thủ tục 1.000894 và Luật Hộ tịch Điều 17 (thẩm quyền) | điều luật về giấy tờ (Luật Hộ tịch Điều 18, NĐ 123/2015 Điều 2 hoặc TT 04/2020 Điều 2) |
| `p06` | Điều kiện đăng ký kết hôn là gì? | Luật HN&GĐ Điều 8 | thủ tục 1.000894 |
| `p08` | Chứng thực bản sao có bắt buộc làm ở nơi thường trú? | NĐ 23/2015 Điều 5 | thủ tục 2.000815 |

Hệ quả cho người dân: câu trả lời vẫn đúng và có căn cứ, nhưng khi không trích thủ tục thì giao diện không gợi ý được nút nộp hồ sơ cho thủ tục đó. Máy chủ cố ý không tự thêm trích dẫn mà mô hình không dùng. Mô hình lớn hơn trên máy demo (ADR 0006) là hướng xử lý; khi đổi mô hình, chạy lại bộ này để so sánh.

## 5. Cách chạy lại

Cần stack đang chạy (`docker compose up -d`) và mô hình đã tải. Lệnh dưới chạy bộ đánh giá trong một container ứng dụng tạm, gắn mã nguồn `app/server` và `app/eval` của thư mục hiện tại, nên đo đúng mã đang có trên máy, không phải image đã build:

```bash
scripts/eval-assistant.sh            # kết quả: app/eval/results/assistant-<ngày>.json
scripts/eval-assistant.sh nhan-moi   # kết quả: app/eval/results/assistant-<ngày>-nhan-moi.json
```

Bảng tổng hợp và các ca sai in ra màn hình; tệp JSON chứa từng ca (câu trả lời, trích dẫn, các đoạn đã truy xuất, thời gian) cùng tên mô hình, ngày chạy và commit (`-dirty` khi mã nguồn khác commit; các lần `run2`–`run4` chạy trên mã nguồn sau đó được commit thành `36647a0`). Đổi mô hình bằng biến `LLM_MODEL` / `EMBED_MODEL` trong `.env`.

Chọn nhà cung cấp bằng biến môi trường `LLM_PROVIDER` đặt ngay trước lệnh (biến trong shell được ưu tiên hơn `.env`). Chạy với Ollama (mô hình `qwen3:4b-instruct`, mốc so sánh):

```bash
LLM_PROVIDER=ollama scripts/eval-assistant.sh ollama
```

Chạy với Claude cần `ANTHROPIC_API_KEY` đã có trong `.env` (lượt này gửi câu hỏi đã làm sạch và đoạn căn cứ công khai sang Anthropic, và tốn một khoản nhỏ tiền API):

```bash
LLM_PROVIDER=anthropic scripts/eval-assistant.sh anthropic
```

Hai lệnh ghi `app/eval/results/assistant-<ngày>-ollama.json` và `assistant-<ngày>-anthropic.json`. Kiểm `answeredBy` trong tệp kết quả để chắc chắn lượt Anthropic thật sự do Claude trả lời. Mỗi lần chạy mất khoảng 8 phút trên máy phát triển nêu trên.
