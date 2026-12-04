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
# ADR 0035: Phác quy trình bằng một câu, tự vẽ biểu đồ chia làn

Trạng thái: chấp nhận; cách vẽ đã đổi từ làn sang bậc thang ở [ADR 0037](0037-buoc-ai-va-cong-nguoi-chot.md). Nới phạm vi của [ADR 0034](0034-claude-mac-dinh.md): việc phác quy trình chạy Claude mặc định. Từ [ADR 0044](0044-mac-dinh-chay-tren-may.md), việc phác chạy Ollama trừ khi đơn vị đặt `LLM_PROVIDER=anthropic`.

## Bối cảnh

Quy trình nội bộ của một thủ tục hiện chỉ có dạng bảng Word (QĐ 3424). Chuyên viên Sở muốn có biểu đồ chia làn theo vai, có thời gian và câu gốc, mà không phải vẽ tay; Lãnh đạo Sở duyệt trước khi dùng. ADR 0034 giữ các việc đối chiếu luật và gợi ý quy tắc luôn chạy Ollama, nhưng bản phác quy trình cần mô hình đọc được cả bộ tài liệu dài và trả nhánh, nên Claude là lựa chọn tự nhiên; tài liệu nội bộ vì thế có thể rời máy chủ khi có khoá.

## Quyết định

- **Vẽ bằng SVG tự viết**, không thêm thư viện. Hàm xếp thuần `layoutLuong` (`app/web/lib/luongLayout.js`; lúc đầu xếp vai thành hàng, nay xếp bậc thang theo ADR 0037); có test cho vòng lặp và bước không tới được từ `start`.
- **Dữ liệu `luong`** là một JSON (làn, bước, cạnh `next`, câu gốc, trạng thái) nằm trong bản thảo `quy-trinh` của `api.drafts`; bản đã duyệt nằm ở `api.service_workflows`. Không lưu toạ độ. Dòng chữ của tài liệu nằm ở `api.workflow_sources` để thân bản thảo nhỏ.
- **AI chỉ đề xuất.** Mô hình trả `{"steps":[…]}` được stream, máy chủ tách từng bước, kiểm câu trích bằng `quoteSpan`, kiểm vai có trong dòng gốc và đọc thời gian từ dòng gốc (AI không viết số); bước không có câu gốc khớp là `unsourced` (dấu «?»). Cán bộ giữ, sửa hoặc bỏ từng bước; Lãnh đạo Sở duyệt bằng vòng `duyet-ban-thao` có sẵn. Máy chủ chặn cả lúc gửi duyệt lẫn lúc duyệt: một câu trích không có trong tài liệu đã lưu, hoặc không nằm ở dòng bước ghi, bị từ chối (422).
- **Claude mặc định, Ollama dự phòng.** `LLM_PROVIDER=ollama`, thiếu khoá, quá `ANTHROPIC_DAILY_CALLS` hoặc Claude đứt giữa chừng thì chạy lại bằng `qwen3:4b-instruct`; trình duyệt xoá các bước đã nhận (`reset`) trước khi nhận lại. Giới hạn ký tự: `SKETCH_MAX_CHARS` (mặc định 120000) với Claude, `READER_MAX_CHARS` với Ollama; quá thì báo, không cắt.
- **Bậc 1 không chạy trên Flowable.** Quy trình đã duyệt chỉ là tài liệu và sơ đồ (tải SVG, PNG); Flowable vẫn chỉ chạy hai quy trình cố định ([ADR 0025](0025-luong-moi.md), [ADR 0027](0027-vong-tra-loi-flowable.md)). Định dạng `luong` đủ để một bậc sau sinh BPMN mà không đổi hình dạng dữ liệu; bậc đó là Chạy thử, nay có [ADR 0038](0038-chay-thu-tren-flowable.md), và cần rào chắn để AI không vẽ luồng bỏ bước duyệt.
- **Riêng tư.** Mọi dòng qua `redact()` trước khi tới mô hình và trước khi kiểm câu trích; không log nội dung. Tab ghi: «Tài liệu được gửi tới Claude (Anthropic) để phác; đơn vị chọn Ollama thì tài liệu không rời máy chủ».

## Phương án đã cân nhắc

- **React Flow + dagre (MIT).** Phần lớn giá trị của React Flow là kéo thả và đi dây tay, mà bản này bỏ (vị trí do máy xếp); dagre không có khái niệm làn. Thêm hai thư viện để lấy ít.
- **Mermaid (MIT).** Không có làn bơi thật, khó gắn trạng thái và bấm từng ô, xuất SVG khó chỉnh theo `DESIGN.md`.
- **Tự vẽ SVG (chọn).** Biểu đồ bị ràng buộc (vai cố định hàng, thứ tự cố định cột) nên không cần bộ xếp tổng quát; không thư viện mới, không thêm dòng `COPYRIGHT.md`; xuất SVG gần như sẵn.
- **Chạy được trên Flowable ngay (không chọn).** Đảo ADR 0025/0027 trước đợt chấm và buộc phải chặn AI vẽ luồng tuỳ ý.

## Hệ quả

- Khi có khoá, tài liệu nội bộ của cán bộ (đã qua `redact()`) được gửi tới Anthropic ở nước ngoài; đơn vị không muốn thì đặt `LLM_PROVIDER=ollama`. README ghi ở "Cấu hình" và "Hạn chế đã biết".
- Mô hình 4B có thể bỏ sót nhánh (xem số đo ở [docs/danh-gia/danh-gia-tro-ly.md](../danh-gia/danh-gia-tro-ly.md)); cán bộ thêm nhánh bằng bảng bên hoặc prompt thêm, và không bước nào vào bản duyệt khi chưa được giữ.
- Chỉ đọc được PDF có lớp chữ và tệp Word (cùng bộ đọc với tờ khai); tối đa 5 tệp, 40 bước, 8 làn.
- Bộ xếp là hàm tự viết, không phải bộ layout tổng quát: cạnh nhảy cóc vẽ cong quanh ô nên có thể dài.
- Mỗi thủ tục có tối đa một bản thảo `quy-trinh` đang mở (chỉ mục duy nhất một phần).
