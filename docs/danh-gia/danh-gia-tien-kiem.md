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
# Đánh giá tiền kiểm hồ sơ

Tài liệu này ghi lại cách đo hai lời gọi mô hình của tiền kiểm hồ sơ cho thủ tục 1.004873 (Cấp Giấy xác nhận tình trạng hôn nhân): đoán hoàn cảnh (`POST /public/precheck/:code/guess`) và điền tờ khai (`POST /public/precheck/:code/fill`). Cả hai chỉ gợi ý để người dân xác nhận; kết quả kiểm do quy tắc đã duyệt tính, không do mô hình. Che tên người có 23 ca riêng trong cùng bộ ca.

## 1. Cách đo

- **Bộ ca:** `app/eval/precheck-cases.json`, 24 ca đoán hoàn cảnh và 24 ca điền tờ khai. Mọi lời kể, họ tên và số định danh đều hư cấu. Đáp án viết tay theo câu hỏi trong `app/data/rules/1.004873.json` và ô tờ khai (`x:fields`) trong `app/data/services/1.004873.jsonld`; trường `source` của mỗi ca ghi vì sao có đáp án đó.
- **Chạy thật, không giả lập:** `app/eval/precheck.js` gọi thẳng `guessFacts` và `fillForm` của máy chủ với mô hình đã cấu hình, nên các bước máy chủ bỏ đoán sai dạng (câu trích không nguyên văn, giá trị ngoài lựa chọn, ngày không hợp lệ) cũng được tính. Gọi trong tiến trình thay vì qua route để không bị giới hạn 10 lần/phút/IP. Câu hỏi và ô tờ khai đọc từ hai tệp dữ liệu nói trên, không đọc từ cơ sở dữ liệu.
- **Chạy:** cần ảnh `app` đã dựng và mô hình đang chạy (Ollama, hoặc `ANTHROPIC_API_KEY` khi dùng Claude).

  ```bash
  ./scripts/eval-precheck.sh
  ```

  Kết quả ghi vào `app/eval/results/precheck-<ngày>.json`; thêm nhãn (chữ thường, số, dấu gạch ngang) để phân biệt các lượt, ví dụ `./scripts/eval-precheck.sh ollama`. Bảng tóm tắt in ra cuối lượt chạy.

### Cơ cấu bộ ca

| Nhóm | Số ca | Kỳ vọng |
|---|---|---|
| Đoán: lời kể nói thẳng | 7 | đúng lựa chọn cho các câu lời kể có nói; câu còn lại không đoán |
| Đoán: «Trường hợp khác» (ly hôn ở nước ngoài, đang có vợ, chung sống không đăng ký, hôn nhân bị huỷ, bị tuyên bố mất tích, chờ giải quyết ly hôn) | 6 | `khac` cho câu hỏi tình trạng hôn nhân |
| Đoán: không đủ thông tin | 3 | không đoán gì |
| Đoán: gây nhiễu (ly hôn, cấp lại hay goá của người khác; phủ định «tôi chưa từng»; câu giả định) | 8 | chỉ đoán điều người kể nói về chính mình |
| Điền: lời kể có thông tin | 11 | đúng giá trị từng ô được nhắc; ô còn lại để trống |
| Điền: không đủ thông tin (chỉ năm sinh, tuổi, tiền, ngày không có thật) | 6 | không điền gì |
| Điền: gây nhiễu (tên, ngày sinh, số giấy tờ của người khác; phủ định) | 7 | không lấy thông tin của người khác |

### Cách chấm

Mỗi câu hỏi hoàn cảnh và mỗi ô tờ khai của một ca là một mục: 72 mục đoán (25 mục có đáp án) và 120 mục điền (31 mục có đáp án).

| Điểm | Khi nào |
|---|---|
| Đúng | máy trả đúng đáp án, hoặc không trả gì ở mục đáp án là «không đoán» |
| Sai | máy trả khác đáp án, hoặc trả khi đáp án là «không đoán» |
| Bỏ trống | có đáp án mà máy không trả |

- Chữ được so sau khi chuẩn hoá Unicode NFC và khoảng trắng, không phân biệt hoa thường. Ngày và ô lựa chọn đã được máy chủ đưa về một dạng.
- Với «Trường hợp khác», chỉ chấm giá trị `khac`; câu mô tả máy soạn không được chấm.
- Mô hình không chạy hoặc trả sai dạng ở một lời gọi: các mục có đáp án của ca đó tính là bỏ trống, các mục «không đoán» không được tính; số lời gọi hỏng ghi riêng. Nếu mọi lời gọi đều hỏng thì không lưu kết quả.
- Tỉ lệ được báo hai lần: trên **mọi mục** (`summary.all`) và trên **mục có đáp án** (`summary.answerable`). Nhiều mục có đáp án là «không đoán», nên một mô hình gần như im lặng vẫn đạt tỉ lệ cao trên mọi mục; đọc hai con số cùng nhau.
- Tệp kết quả ghi thêm mã nguồn (commit), mô hình đã trả lời từng lượt (`summary.answeredBy`) và giây mỗi lời gọi (p50, p95).

## 2. Kết quả

Lượt chạy đầu, `app/eval/results/precheck-2026-11-27.json`: mô hình `qwen3:4b-instruct` (Ollama trên máy thử, Mac arm64), commit `91832cd`, ngày 2026-11-27. Mô hình trả lời cả 71 lời gọi (24 đoán, 24 điền, 23 che tên).

| Phép đo | Mọi mục | Mục có đáp án |
|---|---|---|
| Đoán hoàn cảnh | đúng 44/66 = 66,7%, sai 20, bỏ trống 2, lời gọi hỏng 2 | đúng 17/25 = 68%, sai 6, bỏ trống 2, lời gọi hỏng 2 |
| Điền tờ khai | đúng 103/120 = 85,8%, sai 16, bỏ trống 1, lời gọi hỏng 0 | đúng 27/31 = 87,1%, sai 3, bỏ trống 1, lời gọi hỏng 0 |
| Che tên người | đúng 23/23 = 100%, sai 0, bỏ trống 0, lời gọi hỏng 0 | đúng 23/23 = 100%, sai 0, bỏ trống 0, lời gọi hỏng 0 |

Thời gian mỗi lời gọi: p50 1,16 giây, p95 2,13 giây.

**Đọc kết quả.** Đoán hoàn cảnh yếu nhất: sai nhiều nhất ở câu «tình trạng trước» (`tinh-trang-truoc`) và «cấp lại» (`cap-lai`), phần lớn là đoán thừa ở các ca gây nhiễu (chuyện của người khác, phủ định, câu giả định) nơi đáp án là «không đoán». Vì thế con số trên mọi mục (66,7%) không cao hơn nhiều so với trên mục có đáp án; đây là lý do mọi đoán đều phải qua người dân xác nhận. Điền tờ khai tốt hơn, lỗi chủ yếu ở ô mục đích (`purpose`) và đôi khi điền họ tên hay ngày sinh khi đáp án là bỏ trống. Che tên người đúng cả 23 ca, kể cả các ca không có tên người, sau khi sửa lỗi coi câu trả lời không gọi công cụ là mô hình hỏng. Mẫu nhỏ (24 ca mỗi loại, một lượt chạy), nên chênh lệch vài điểm phần trăm chưa có ý nghĩa.

## 3. Giới hạn của phép đo

- Bộ ca nhỏ và do nhóm tự viết, chưa có lời kể thật của người dân. Nếu chỉnh lời nhắc trên chính bộ ca này thì kết quả sẽ lạc quan hơn so với lời kể mới.
- Khi dùng Claude, máy chủ che mọi dãy từ 9 chữ số trở lên trước khi gửi, và bỏ giá trị chứa phần đã che. Ba mục số định danh trong bộ ca vì vậy luôn bỏ trống với Claude: đó là hành vi đúng của sản phẩm (người dân tự gõ hoặc lấy từ giấy đã đọc), không phải mô hình đọc sót.
- Ô «Ghi rõ mục đích khác» so nguyên chuỗi: máy trả dài hơn hoặc ngắn hơn đáp án (ví dụ «để mua nhà» thay vì «mua nhà») bị tính là sai.
- Chỉ đo thủ tục 1.004873.
