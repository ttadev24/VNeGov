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
# ADR 0037: Bước AI và cổng người chốt trong quy trình

Trạng thái: chấp nhận. Bổ sung cho [ADR 0035](0035-phac-quy-trinh.md) (đổi cách vẽ: bậc thang thay cho làn). Thiết kế: [docs/design/2026-11-20-xuong-thu-tuc-design.md](../design/2026-11-20-xuong-thu-tuc-design.md), mục 6 và 7.

## Bối cảnh

Quy trình đã phác chỉ có bước của người. Xưởng cần cho chuyên viên giao một phần việc lặp (đọc giấy tờ, đối chiếu thành phần hồ sơ, soạn kết quả) cho AI mà vẫn thấy rõ chỗ nào máy làm, chỗ nào người chốt. Dữ liệu `luong` của ADR 0035 chưa phân biệt hai loại việc đó, và biểu đồ chia làn theo hàng không cho thấy một dòng việc có AI chen giữa.

## Quyết định

- **Hai loại bước mới.** `kind` thêm `ai` (bước máy làm, bắt buộc có `does` ∈ `doc-giay` | `doi-chieu` | `soan`) và `gate` (cổng người chốt, 1 đến 4 nhánh, nhiều nhánh thì mỗi nhánh có nhãn). Dữ liệu cũ không có hai loại này vẫn hợp lệ, không cần chuyển đổi.
- **Danh mục việc AI cố định** (`AI_TASKS` trong `app/server/luong.js`): «Đọc giấy tờ» (khoảng 2 phút), «Đối chiếu thành phần hồ sơ» (khoảng 1 phút), «Soạn kết quả, thông báo» (khoảng 2 phút). AI không tự đặt việc mới. Bước `ai` có `hours` và `days` là `null`, nên không cộng vào giờ làm việc; thời gian máy chỉ là chữ ước lượng.
- **Làn riêng.** Mọi bước `ai` nằm ở làn «Trợ lý AI» (`tro-ly-ai`), luôn dùng màu 6; làn của người không được gán màu 6 (màu đã lưu giữ nguyên).
- **Luật cấu trúc mới** trong `structureErrors`: bước `ai` phải ở làn `tro-ly-ai` và đúng ở đó; việc phải thuộc danh mục; bước `ai` phải dẫn thẳng tới một cổng người chốt; cổng có 1 đến 4 nhánh. Máy chủ chặn lúc phác, lúc gửi duyệt và lúc duyệt như các luật cũ.
- **Không để AI tự kết thúc hồ sơ.** Kết quả của máy chưa phải quyết định: sau mỗi bước `ai` luôn có một cổng do người chốt («Đạt» hoặc «Chưa đạt: trả bổ sung»). Chuyên viên giao một bước cho AI ở bảng bên thì máy tự chèn cổng «Xác nhận kết quả AI» ngay sau; muốn bỏ cổng phải bỏ cả bước AI. Bộ đo thêm chỉ số `aiWithoutGate` để thấy mô hình phác ra bước AI thiếu cổng.
- **Vẽ bằng bậc thang.** Hàm thuần `layoutLuong` xếp đường chính từ trái sang phải, tối đa bốn ô một hàng rồi xuống hàng; nhánh và vòng quay lại là cạnh cong đi vòng quanh ô. Vai đọc qua màu ô, chú giải màu dưới biểu đồ, tên vai trong `aria-label` và bảng bên, nên màu không phải cách duy nhất. Ô có biểu tượng Phosphor do máy chọn theo loại bước (không lưu); huy hiệu ✦ cho bước AI, chữ «Máy kiểm» cho đối chiếu, con dấu đỏ cho cổng. Bản tải SVG và PNG mang cả dòng đầu, chú giải và chú thích. Giờ viết dấu phẩy thập phân theo cách Việt Nam.
- **Chưa chạy được trên Flowable.** Bước AI và cổng vẫn chỉ là tài liệu và sơ đồ ở PR này; [ADR 0025](0025-luong-moi.md) còn đúng (Flowable chạy hai quy trình cố định). Việc «Chạy thử» trên Flowable nay do [ADR 0038](0038-chay-thu-tren-flowable.md), ADR đó cập nhật ADR 0025. Chuyển động chỉ thuộc phần Chạy thử.

## Phương án đã cân nhắc

- **Để AI tự kết thúc bước kế tiếp (không chọn).** Nhanh hơn nhưng kết quả máy đi thẳng vào hồ sơ, trái nguyên tắc AI chỉ đề xuất của ADR 0035.
- **Cổng là thuộc tính của bước AI (không chọn).** Cổng cần nhánh riêng, nhãn riêng và là một ô người nhìn thấy; gắn vào bước AI làm mờ ai chịu trách nhiệm.
- **Cho AI đặt tên việc tự do (không chọn).** Không có số đo thời gian, không có biểu tượng và huy hiệu tương ứng, khó kiểm.
- **Giữ biểu đồ chia làn (không chọn).** Thêm làn AI làm biểu đồ rộng và ít đọc được trên màn nhỏ; bậc thang gọn hơn và vẫn giữ vai bằng màu cộng chú giải.

## Hệ quả

- Biểu đồ không còn là hàng theo vai: cạnh nhảy cóc vẽ cong thay cho đường dọc mép làn, nhưng bộ xếp vẫn là hàm tự viết, chưa phải bộ layout tổng quát.
- Mô hình 4B có thể quên cổng sau bước AI; máy kiểm chặn lúc gửi duyệt và `aiWithoutGate` đo tần suất ở bộ đo.
- Thêm biểu tượng chỉ lấy từ `@phosphor-icons/react` đã có; không thêm thư viện, không đổi `COPYRIGHT.md`.
