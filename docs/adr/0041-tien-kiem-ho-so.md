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
# ADR 0041: Tiền kiểm hồ sơ

Trạng thái: chấp nhận; mã nguồn vào ở các commit sau. Sửa một phần [ADR 0025](0025-luong-moi.md) và [ADR 0032](0032-gui-phieu-qua-email.md). Thiết kế: [docs/design/2026-11-26-tien-kiem-design.md](../design/2026-11-26-tien-kiem-design.md); kế hoạch: [docs/design/2026-11-26-tien-kiem-plan.md](../design/2026-11-26-tien-kiem-plan.md).

## Bối cảnh

Người dân hỏi, được trả lời kèm điều luật, rồi lập một phiếu chuẩn bị là danh sách giấy tờ. Còn ba khoảng trống:

- Phiếu không có tờ khai, nên người dân vẫn tự điền tờ khai ở quầy hay trên Cổng Dịch vụ công.
- Hệ thống không biết nói «tôi không biết»: hoàn cảnh không khớp lựa chọn nào (ví dụ ly hôn ở nước ngoài) vẫn bị xếp vào lựa chọn gần nhất.
- Câu trả lời của cán bộ không làm hồ sơ của người hỏi thay đổi và không quay lại bộ quy tắc.

Hệ thống vẫn phải chạy được không cần mạng ngoài với `qwen3:4b-instruct`, và mỗi lời gọi mô hình phải có đường lui.

## Quyết định

- **Phiếu chuẩn bị thành hồ sơ tiền kiểm** gồm bốn bước «Hoàn cảnh», «Giấy tờ», «Tờ khai», «Kết quả», dùng tiếp mã `PCB-…`, bảng `api.checklists` và route `/public/checklists`. Phần này sửa ADR 0025. Hai điều của ADR 0025 giữ nguyên: hệ thống không nhận hồ sơ và người dân không có tài khoản. Cán bộ cũng không duyệt hồ sơ của người dân.
- **Mô hình không kết luận.** Ba kết quả «Đủ điều kiện theo căn cứ hiện có», «Còn thiếu», «Chưa đủ căn cứ» chỉ đến từ quy tắc đã duyệt và phép kiểm giấy, tính ở máy chủ. Bốn lời gọi mô hình mới chỉ đoán hoàn cảnh, điền tờ khai, tìm tên người để che và đề xuất quy tắc; mỗi thứ qua kiểm của máy chủ rồi qua người xác nhận.
- **Câu trả lời đã duyệt quay lại hồ sơ.** Câu trả lời của Sở sinh đề xuất quy tắc, kể cả một lựa chọn hoàn cảnh mới; chuyên viên rà và Lãnh đạo duyệt gói như mọi quy tắc. Khi câu trả lời được duyệt hoặc bộ quy tắc mới có hiệu lực, máy chủ kiểm lại hồ sơ người dân đã chủ động lưu và đang «Chưa đủ căn cứ».
- **Không lưu khi chưa bấm «Lưu hồ sơ, lấy mã».** Ngoại lệ duy nhất trong luồng tiền kiểm là «Hỏi cán bộ Sở»: nút này tự lưu hồ sơ vì cần mã để kiểm lại, và màn xem trước nói rõ điều đó.

### Ngoại lệ có chủ đích

Hai ngoại lệ dưới đây chỉ áp dụng cho hồ sơ tiền kiểm. Dữ liệu được ghi trong hồ sơ chịu cùng thời hạn `CHECKLIST_TTL_DAYS` và việc dọn `purgeChecklists` như phiếu hiện nay. Địa chỉ email và chữ đã che chép sang bản ghi câu hỏi khi người dân hỏi cán bộ thì theo thời hạn giữ của câu hỏi, không theo `CHECKLIST_TTL_DAYS`.

- **Giá trị đọc từ ảnh.** Ràng buộc «giá trị đọc từ ảnh không được ghi xuống cơ sở dữ liệu» được nới cho ô tờ khai người dân đã xác nhận (`form`), kể cả ô lấy thẳng từ giấy đã đọc, và chỉ ghi khi người dân lưu hồ sơ. Ô AI điền mà chưa xác nhận không có trong thân lưu. Với giấy máy chưa biết loại, người dân tự gõ tên giấy vào ô trống, tên không bao giờ được điền sẵn từ bản đọc; tên trong `unknown_papers` chỉ được ghi khi họ lưu hồ sơ. Ảnh và bản đọc thô vẫn không bao giờ được ghi.
- **Địa chỉ email (sửa ADR 0032).** Hồ sơ giữ địa chỉ ở cột `notify_email` chỉ khi người dân nhập để được báo lúc máy kiểm lại và máy chủ đã cấu hình SMTP. Địa chỉ không vào nội dung câu hỏi, `context`, nhật ký hay phản hồi nào của `/api/questions*`.

### Các điểm chốt thêm

Số thứ tự trùng với mục «Quyết định của kế hoạch», để mã và kiểm thử dẫn tới cùng một chỗ.

1. **Thủ tục «có gói đã duyệt»** là bản `xuat-ban` có `x:fields` khác rỗng và `service_rules.body.rules` khác rỗng (`precheckReady`). Ô tờ khai của tiền kiểm lấy từ `x:fields`, không từ `app/data/forms/*.json` (tệp đó chỉ là bố cục PDF nháp của lối cũ). Hồ sơ lưu cả những giấy người dân tự đánh dấu đã có (`ticked`): trình duyệt có hành động đánh dấu và bỏ đánh dấu, thân kiểm và thân lưu mang `ticked`, và `POST` kiểm khoá như `PATCH`. Không có điều này thì một giấy bắt buộc không có loại để chụp trong danh mục (như trích lục ghi chú ly hôn ở nước ngoài) không bao giờ được tính.
2. **Lối cũ giữ nguyên:** thủ tục chưa sẵn sàng mở danh sách giấy tờ như hiện nay, kể cả việc tạo phiếu lúc mở trang, kèm một dòng giải thích.
3. **«Trường hợp khác»** lưu ở `others` (mã câu hỏi và một câu, 1 đến 200 ký tự), không nằm trong `facts`. Khi tính quy tắc, câu hỏi đó mang giá trị `'khac'` nên không quy tắc nào khớp và câu hỏi không bị hỏi lại.
4. **Giấy máy chưa biết loại** lưu ở `unknown_papers` (`[{ source, name }]`, tối đa 5, tên 1 đến 80 ký tự). `POST /public/papers/read` trả thêm `unknown: true` khi máy không nhận ra loại; giấy đọc ra `giay-to-khac` cũng tính là chưa biết loại.
5. **Giấy hết hạn** thành cảnh báo `kind: 'expired'` chỉ trong luồng tiền kiểm. Giấy sai loại được báo trên thẻ ở trình duyệt, và giấy bắt buộc đó vẫn «Chưa có».
6. **«Tải PDF» và «Gửi email» cần mã** nên chỉ bật sau «Lưu hồ sơ, lấy mã»; trước đó nút tắt kèm dòng «Lưu hồ sơ trước để bản PDF có mã».
7. **Lời người dân trong phiên** là các tin `role: 'user'` không phải lựa chọn trong khoá `chat` của `sessionStorage` (do `web/lib/intent.js` ghi), tối đa 20 câu, mỗi câu cắt 500 ký tự.
8. **Câu trích nguyên văn** được so sau chuẩn hoá NFC và gộp khoảng trắng, phân biệt hoa thường, tối thiểu 4 ký tự, nằm trọn trong một câu của người dân. Không dùng `quoteIn` (tối thiểu 20 ký tự, không chuẩn hoá NFC văn bản nguồn).
9. **Che tên người:** công cụ trả các chuỗi tên nguyên văn; máy chủ tự tìm mọi vị trí (bắt đầu, độ dài) rồi thay bằng «[đã ẩn]», vì mô hình nhỏ đếm vị trí ký tự không tin được.
10. **Hồ sơ nối câu hỏi một chiều:** `checklists.question_code` giữ mã `HD-…`; bản ghi câu hỏi không giữ mã `PCB-…` vì ai có mã đó mở được tờ khai. Lúc gửi, địa chỉ email của hồ sơ chỉ được chép vào cột `notify_email` sẵn có của câu hỏi, nên thư «có câu trả lời» đi theo đường `questionSweep` hiện có; mốc «Sở đã trả lời» đọc từ câu hỏi, không lưu thêm. Chữ người dân gõ luôn qua `redact()` ở máy chủ trước khi ghi. `POST /public/questions` bỏ mọi `context.precheck` do trình duyệt gửi; chỉ đường gửi từ hồ sơ ở máy chủ đặt khoá này, sau `redact()`.
11. **Lựa chọn hoàn cảnh mới mang nguồn:** lựa chọn giữ từ đề xuất có thêm khoá `from` là mã định danh (uuid) của dòng câu hỏi, do máy chủ đặt, không bao giờ là mã `HD-…`: câu hỏi hoàn cảnh trả nguyên lựa chọn cho mọi người, và mã `HD-…` mở được trao đổi của người hỏi. Lúc kiểm lại, hồ sơ nối với đúng câu hỏi đó (hoặc với câu hỏi đã gộp vào nó) mà đang có `others` ở câu hỏi hoàn cảnh ấy được chuyển sang lựa chọn mới, không qua mô hình. Hồ sơ khác giữ «Trường hợp khác».
12. **Kiểm lại không gia hạn hồ sơ:** không ghi `updated_at`; chỉ gửi thư khi kết quả đổi.
13. **Thanh bốn bước là thành phần mới** (`StepBar`): thiết kế mục 5.2 nhắc «thanh tiến độ hiện có», nhưng phiếu hiện nay chỉ có thẻ «Việc tiếp theo» và vòng tiến độ.
14. **Đề xuất từ câu trả lời** ghi cho chuyên viên đã soạn câu trả lời (`drafted_by`), khoá thêm theo nguồn; đường «Gắn mục tri thức có sẵn» không sinh đề xuất.

## Các cách đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| **A. Nâng phiếu chuẩn bị thành hồ sơ tiền kiểm** (đã chọn) | Ít mã mới nhất, không có hai thứ song song cùng ý nghĩa, dữ liệu người dân đi theo đường đã có kiểm soát (thời hạn, dọn định kỳ) | Phải đổi tên và mở rộng một phần đang chạy ổn |
| B. Mô-đun mới `/ho-so` cạnh phiếu (loại) | Không đụng phiếu | Hai luồng người dân gần trùng nhau, hai kiểu mã, gấp đôi kiểm thử; ngược với «một việc một tên» |
| C. Chỉ thêm màn kết quả lên phiếu, không có tờ khai (loại) | Nhanh | Bỏ phần đáng giá nhất (tờ khai điền sẵn) và không có gì để AI điền |

Về việc hồ sơ sống tới bao giờ, hai cách cũng bị loại: chỉ giữ trong phiên (kiểm lại không bao giờ kịp) và lưu mã hoá theo mã (máy chủ không tự kiểm lại được).

## Hệ quả

- Máy chủ giữ thêm dữ liệu cá nhân trong hồ sơ người dân chủ động lưu: ô tờ khai đã xác nhận, câu mô tả «Trường hợp khác», tên giấy chưa biết loại và địa chỉ email nếu có. Ai có mã `PCB-…` mở được tờ khai cho tới khi hồ sơ hết hạn.
- ADR 0032 ghi thư không chứa giá trị đọc từ giấy và không có chữ do người dùng nhập. Với hồ sơ tiền kiểm, hai điều này không còn đúng: thư gửi hồ sơ đính tệp PDF có các ô tờ khai đã xác nhận. Ba giới hạn gửi của ADR 0032 vẫn áp dụng.
- Phản hồi cho cán bộ không chứa giá trị tờ khai, giá trị giấy, mã `PCB-…` hay địa chỉ email. Câu người dân tự gõ vẫn có thể còn tên người nếu mô hình che tên không chạy; số và email vẫn bị `redact()` che, và màn xem trước nhắc người dân tự xoá tên.
- Mô hình không chạy thì bốn bước vẫn đi được, chỉ không có gợi ý.
- Thủ tục chưa có tờ khai và quy tắc đã duyệt chưa được tiền kiểm. Thủ tục có đủ hai thứ đó được tiền kiểm mà không cần thêm mã.
- Sẽ thêm migration `035_precheck.sql` (cột mới của `api.checklists`) và `036_answer_suggestions.sql` (đề xuất từ câu trả lời). Không thêm biến môi trường, thư viện hay dịch vụ Docker.
