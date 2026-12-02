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
# ADR 0043: Đường căn cứ

Trạng thái: chấp nhận. Bổ sung [ADR 0041](0041-tien-kiem-ho-so.md). Thiết kế: [docs/design/2026-11-30-duong-can-cu-design.md](../design/2026-11-30-duong-can-cu-design.md); kế hoạch: [docs/design/2026-11-30-duong-can-cu-plan.md](../design/2026-11-30-duong-can-cu-plan.md).

## Bối cảnh

Kết quả tiền kiểm nói «Còn thiếu» nhưng không nói vì sao. Người dân không biết giấy đó đến từ lựa chọn nào, quy tắc nào, điều luật nào, và không thấy câu trả lời của Sở cho người hỏi trước đã đổi kết quả của họ. Máy chủ đã có đủ các mắt xích trong dữ liệu đã duyệt; việc còn lại là nối chúng mà không đưa ra ngoài thông tin của người hỏi.

## Quyết định

- **Máy chủ dựng đường từ dữ liệu đã duyệt, không gọi mô hình.** Thứ tự cố định: lựa chọn đã chọn, thủ tục, quy tắc đã khớp, điều luật kèm đoạn trích, câu trả lời `KT-…` đã duyệt. Mắt xích không chứng minh được thì bỏ, không điền cho đủ. Mỗi mắt xích được dựng từ các trường kể tên, không chép nguyên bản ghi. Đường của câu trả lời Hỏi đáp chỉ có thủ tục, tối đa 3 điều luật và tối đa 2 mục tri thức câu đó trích.
- **Không thêm gì vào dữ liệu.** Không bảng, migration, thư viện hay biến môi trường mới. `evaluateChecklist` không trả thêm mã quy tắc: `firedRules` tính lại từ cùng hàm, nên không có khoá nội bộ nào phải lọc khỏi dữ liệu công khai. Mục đã bị thay: ở Tiền kiểm, mã và ngày là của mục đang dùng (đi theo tối đa 3 lần thay); ở Hỏi đáp, đường chỉ đọc mục chưa bị thay, nên mục được trích mà đã bị thay thì không có trong đường.

### Các điểm chốt

1. **Công khai mã `KT`, không bao giờ công khai mã `HD`.** Mục `KT-…` là tri thức Lãnh đạo Sở đã duyệt, có địa chỉ công khai `/id/hoi-dap/KT-…`. Mã `HD-…` mở được trao đổi của người hỏi ở trang theo dõi, nên người khác thấy mã đó là đọc được chuyện của họ. Đường cũng không chứa mã phiếu `PCB-…`, mã định danh (uuid), tên tài khoản, hay giá trị tờ khai.
2. **`from` của một lựa chọn là mã định danh (uuid) của câu hỏi, không phải mã `HD`.** Máy chủ đặt `from` khi đề xuất lựa chọn từ câu trả lời, và tab «Quy tắc» giữ nguyên khi chuyên viên bấm «Giữ lựa chọn». Kiểm lại hồ sơ và đường căn cứ đều so theo mã định danh này. Mã định danh không mở được gì cho người ngoài và các tuyến công khai vẫn lọc nó đi. Lựa chọn lưu kiểu cũ còn mang mã `HD` vẫn được nhận ra. Khu Sở đọc `origins` của `GET /api/rules/:code` để hiện chip «Từ câu trả lời HD-…».
3. **Ngày duyệt của quy tắc lấy từ phiên bản đang hiệu lực.** Đó là dòng `api.service_rule_versions` mới nhất có `effective_from` không sau hôm nay (giờ Việt Nam), chỉ khi nội dung đúng bằng bộ quy tắc đang dùng và `approved_seq` chỉ tới một dòng sổ. Không có phiên bản như vậy (ví dụ quy tắc nạp sẵn) thì không ghi ngày. Lấy dòng sổ `quy-tac` mới nhất sẽ ghi một ngày cho bộ quy tắc chưa có hiệu lực.
4. **Tiêu đề của mục chỉ hiện khi không lặp lời người hỏi.** Bản soạn mở đầu bằng chính câu hỏi và bản cập nhật giữ tiêu đề cũ, nên tiêu đề có thể là lời của một người. Máy chủ so tiêu đề với câu hỏi mang mã mục đó, hoặc mã các mục nó đã thay (lùi tối đa 10 bước): cái này nằm trong cái kia thì bỏ tiêu đề. So sau khi tách dấu (NFD), đưa về chữ thường, coi dấu câu là khoảng trắng. Với câu từ tiền kiểm, chỉ phần sau «tên thủ tục: » và các dòng người dân gửi được coi là lời của họ, vì tên thủ tục là công khai; bản soạn của câu đó cũng mở đầu bằng tên thủ tục. Không kiểm được thì cũng bỏ. Mục không có tiêu đề hiện bằng mã `KT-…`.

## Các cách đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| **Dựng đường ở máy chủ từ dữ liệu đã duyệt** (đã chọn) | Mỗi mắt xích kiểm được, chạy được khi không có mô hình | Chỗ thiếu dữ liệu thì đường ngắn đi |
| Để mô hình viết lời giải thích (loại) | Câu văn tự nhiên hơn | Không chứng minh được, có thể bịa căn cứ |
| Hiện mã `HD` của câu đã sinh ra mục (loại) | Truy vết thẳng tới câu hỏi | Lộ trao đổi của người hỏi trước |
| Luôn hiện tiêu đề đã lưu (loại) | Đơn giản | Đưa lời một người sang màn của người khác |
| Không bao giờ hiện tiêu đề (loại) | Chắc chắn không lộ | Người đọc chỉ thấy một mã số |

## Hệ quả

- Kiểm tra tiêu đề là phép so chuỗi: bản chép đổi thứ tự hay đổi chữ vẫn lọt, và một dòng rất ngắn của người hỏi có thể làm mất một tiêu đề vô hại. Chuyên viên vẫn phải đặt tiêu đề không chứa thông tin cá nhân.
- Phép kiểm chỉ áp dụng cho đường căn cứ. Trang `/id/hoi-dap/KT-…` và `/id/graph.jsonld` vẫn hiện tiêu đề đã lưu như trước.
- Đường cần thêm vài lượt đọc cơ sở dữ liệu, chỉ khi có quy tắc khớp hoặc câu trả lời trích mục tri thức. Đọc lỗi thì kết quả và câu trả lời vẫn ra, chỉ không có đường.
- Khi đọc to, mắt xích điều luật chỉ đọc «Căn cứ Điều N», không đọc tên văn bản.
- Công cụ MCP chưa trả đường căn cứ; tệp PDF và thư gửi hồ sơ không có đường.

Kiểm đầu cuối trên hệ thống thật: `./scripts/e2e-browser.sh duong-can-cu.spec.mjs` (người dân gửi câu hỏi, Sở trả lời, duyệt gói quy tắc, người sau cùng hoàn cảnh đọc được đường; kiểm thử trả bộ quy tắc về như cũ).
