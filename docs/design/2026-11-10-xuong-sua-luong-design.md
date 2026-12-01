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
# M05 Đợt 3: trình sửa luồng, giấy kết quả tổng quát, chạy thử

Ngày 2026-11-10. Thuộc M05 Xưởng dịch vụ, việc 7, 10, 11. Nối tiếp Đợt 2 ([khung ba cột](2026-11-09-xuong-ba-cot-design.md)); Đợt 4 là bản đồ, xem trước điện thoại đầy đủ, tách quyền Bộ/Sở, hướng dẫn. Khảo sát mã: `.superpowers/survey-d3.md` (không nằm trong kho); mọi câu «đã có / chưa có» dưới đây lấy từ đó và đã đối chiếu với mã.

## 1. Mục tiêu và tiêu chí xong

Cán bộ Sở dựng luồng xử lý bằng tay ngay trong Xưởng (thêm, xoá, kéo đổi chỗ, đổi tên, đổi vai bước), xem giấy kết quả sẽ in ra cho thủ tục bất kỳ có cấp giấy, và chạy thử một hồ sơ mẫu đi qua luồng vừa dựng mà không tạo hồ sơ thật.

Tiêu chí kiểm được:

1. Trong cột «Thủ tục», danh sách bước cho kéo thả (chuột, cảm ứng) và có nút ↑ ↓ Xoá, «Thêm bước», đổi tên, đổi vai cho từng bước. Luồng không hợp lệ vẫn sửa được, không bao giờ bị tự sửa ngầm; cột giữa và chân trang báo đỏ qua `flow-check` như Đợt 2. Mọi thay đổi cấu trúc có «Hoàn tác» một bước.
2. Bước mới nhận mã do máy sinh từ tên, bước đã có không đổi mã khi đổi tên. Bước bị xoá mà nhánh xác minh đang gắn vào thì nhánh quay về mặc định và nói rõ.
3. Một thủ tục bất kỳ bật «Cấp giấy» đều ra được giấy kết quả: thủ tục không có lời văn riêng dùng mẫu tổng quát chỉ khẳng định điều hệ thống biết chắc. 1.004873 giữ nguyên lời văn cũ.
4. Nút «Xem giấy mẫu» trong Xưởng mở PDF mẫu (chưa ký, ghi rõ «BẢN XEM TRƯỚC») do máy chủ dựng bằng cùng mã dựng giấy thật.
5. Nút «Chạy thử» mở bảng chạy thử chạy hoàn toàn trong trình duyệt: nhập giá trị mẫu cho biểu mẫu, đi từng bước theo vai với các quyết định đúng luật, thấy giờ đã dùng so với hạn, thấy kết cục và (nếu có cấp giấy) giấy mẫu. Không gọi API ghi nào, không tạo hồ sơ, không dùng Flowable. (Đính chính sau khi làm xong: chỉ nút «Xem giấy mẫu» gửi tên, mã thủ tục và số tháng tới máy chủ, để dựng PDF không ghi sổ.)
6. Luật quyết định của chạy thử khớp luật máy chủ (`decisionsOf`, đích `targets`) bằng bảng ca dùng chung trong test hai phía.

## 2. Quyết định thiết kế

| # | Câu hỏi | Quyết định | Vì sao / chi phí nếu sai |
|---|---|---|---|
| D1 | Thư viện kéo thả | Dùng SortableJS đã có (`useSortable`, FormParts.js), thêm `direction` theo bố cục; không thêm gói | Thêm gói cần xin phép và cập nhật COPYRIGHT |
| D2 | Bố cục danh sách bước | Danh sách dọc, mỗi bước một hàng: tay cầm, số thứ tự, tên, vai, giờ, ↑ ↓ Xoá. Bỏ chip ngang | Hàng dọc có chỗ cho ô sửa và thông báo lỗi từng bước, đọc được ở 390px. Chi phí: đổi giao diện FlowList |
| D3 | Luồng sai khi kéo | Cho kéo, `flow-check` báo đỏ ngay (300 ms). Không chặn thao tác, không tự sửa | Cùng rào chắn Đợt 2; chặn thao tác làm người dùng không biết vì sao |
| D4 | Mã bước | Sinh một lần khi thêm bước, từ tên (cùng thuật toán `stepCodes` của máy chủ, nhân bản trong `web/lib` kèm test khớp); không đổi khi đổi tên | Mã là danh tính bước (trường `<mã>_by`, nhánh gắn vào mã) |
| D5 | Hoàn tác | Một bước, chỉ cho thay đổi cấu trúc (thêm, xoá, đổi chỗ, đổi vai); đọc qua vùng thông báo duy nhất | Bài học Đợt 1: không mất sửa đổi âm thầm |
| D6 | Giấy tổng quát | Không thêm khoá vào gói (`giay-ket-qua.yaml` giữ hai khoá). Lời văn tổng quát suy ra từ tên và mã thủ tục lúc cấp: «Ủy ban nhân dân {phường} xác nhận đã giải quyết thủ tục “{tên}” (mã {mã}) cho {họ tên}, sinh ngày {ngày sinh}, theo quyết định của người có thẩm quyền.» Tiêu đề: «GIẤY KẾT QUẢ GIẢI QUYẾT THỦ TỤC HÀNH CHÍNH» | Không sửa lược đồ gói, gói cũ vẫn cài được. Lời văn tuỳ biến theo thủ tục để Đợt sau (shortcut ghi trong mã) |
| D7 | Giấy mẫu trong Xưởng | Tuyến `POST /api/designer/certificate-preview`, `designerOnly`, giới hạn tốc độ, thân nhỏ; dựng PDF chưa ký bằng `renderConfirmation` với người mẫu «Nguyễn Văn A», dòng đầu «BẢN XEM TRƯỚC – KHÔNG PHẢI GIẤY THẬT»; không ghi sổ, không OpenBao, không lưu tệp | PDF thật khớp giấy thật; trình duyệt không có phông và QR. Chi phí: một tuyến mới |
| D8 | Chạy thử thật (Flowable, ký) | Ngoài phạm vi (spec Đợt 2 loại tuyến xuất bản thử). Chạy thử là mô phỏng trình duyệt, ghi rõ trên giao diện | Triển khai thử để rác trong Flowable; chưa có mã dọn |
| D9 | Đồng hồ trong chạy thử | Theo «giờ làm việc» trừu tượng: mỗi bước dùng đúng `so_gio` đã khai (người dùng bấm «Dùng hết giờ» hoặc «Xong sớm»), tổng so với hạn từ `flow-check`; không dùng lịch thực | Máy chủ không trả lịch làm việc; đủ để thấy luồng chậm ở đâu |
| D10 | Dữ liệu từ biểu mẫu lên giấy | Giấy chỉ in họ tên, ngày sinh người được cấp như hiện nay; giá trị các trường khác không lên giấy | Cần truyền biến Flowable vào PDF, ngoài phạm vi. Ghi vào «Hạn chế» |

## 3. Trình sửa luồng (việc 7)

`DESIGN.md` cập nhật **trước** (mục luồng): hàng bước, tay cầm kéo, nút, thông báo, màu lỗi từng bước, thứ tự Tab, vùng thông báo.

- **Mô-đun thuần** `web/lib/flowOps.js` (+ test): `addStep(flow, {name, role})`, `removeStep`, `moveStep` (dùng `moved`), `setStepRole`, `setStepName`, `stepCode(name, taken)`; trả luồng mới, không sửa tại chỗ; không bao giờ trả luồng ngắn hơn 1 bước; giới hạn 12 bước (nút «Thêm bước» tắt kèm lý do). Bước mới: tên «Bước mới», vai `cong-chuc`, 0 giờ, chèn ngay trước bước ký (bước `lanh-dao` cuối) nếu có, không thì cuối danh sách.
- **Nhánh**: `withBranchStep` (Đợt 2) cập nhật khi bước gắn bị xoá, đổi vai khác `cong-chuc` hoặc kéo ra sau bước ký: nhánh quay về «mặc định» và thông báo một lần.
- **Giao diện** `FlowList.js`: khoá React là mã bước (ổn định), `useSortable` cho danh sách dọc, cùng nút `Order` như `FormParts.js`. Lỗi của `flow-check` gắn vào đúng hàng bước (câu đánh số «Bước i» đã có). Tên bước giới hạn 80 ký tự và hiện cảnh báo tại chỗ khi chứa `${` hoặc `#{` (cùng luật máy chủ, test khớp).
- **Luật máy chủ không đổi.** Trình sửa chỉ tạo ra luồng; `flowErrors`, `validateService` và `toBpmn` vẫn là cổng duy nhất. Tên bước vẫn đi qua `xml()` thoát ký tự.

## 4. Giấy kết quả tổng quát (việc 10)

- `issuing.js`: `CERTIFICATES['1.004873']` giữ nguyên. Thủ tục khác mà `x:issuesCertificate` bật dùng `genericCertificate(service)` (D6); `issue()` không còn ném «has no certificate definition» khi thủ tục có đủ `x:certificateValidityMonths`. `validateService` giữ luật hiện có (cấp giấy cần hai trường người được cấp và số tháng).
- `documents.js`: thêm tham số `preview` để in dòng cảnh báo đầu trang (cạnh `topLines`), dùng lại cho tuyến xem trước. Không đổi bố cục giấy thật.
- Tuyến `certificate-preview` (D7): nhận bản nháp (`name`, `identifier`, `x:certificateValidityMonths`), kiểm kiểu và độ dài, trả `application/pdf`; lỗi dạng `refuse([...])` như `flow-check`. Tên phường lấy từ instance (`instance().place`), không lấy từ thân yêu cầu.
- Web: nút «Xem giấy mẫu» ở khu «Cấp giấy» của biểu mẫu và trong cột xem trước; mở PDF trong tab mới qua `blob:` (thu hồi URL khi đóng), thông báo lỗi tại chỗ khi tuyến lỗi.

## 5. Chạy thử (việc 11)

- **Mô-đun thuần** `web/lib/flowSim.js` (+ test): nhân bản `decisionsOf` và `targets` của máy chủ (chú thích «change both together»), bảng ca chung `SIM_CASES` ở cả `flowSim.test.js` và `flow.test.js`. API: `start(draft)`, `options(state)` (các quyết định hợp lệ của bước hiện tại), `step(state, decision, hoursUsed)`, `summary(state)`. Trạng thái là dữ liệu thường, không gọi mạng.
- **Đi theo vai**: Một cửa nhận → (ghi chú AI: bỏ qua) → các bước khai báo → ký → (cấp giấy nếu bật) → Một cửa trả. Quyết định: `chuyen-tiep`, `tra-ve` (về bước trước), `tra-lai` (bổ sung), `tu-choi`, `xac-minh` (nhánh), `duyet`, `da-tra`. Kết cục: «Đã trả kết quả» hoặc «Bị từ chối», kèm tổng giờ so với hạn.
- **Giao diện** `TryRun.js`: bảng mở từ nút «Chạy thử» ở chân trang (sau «Lưu nháp»), hiện dưới dạng tab thứ tư «Chạy thử» ở dưới 1024px và vùng trải rộng trên màn lớn (cùng mẫu `.workshop-reader`). Đầu bảng có dòng cố định: «Chạy thử trong trình duyệt. Không tạo hồ sơ thật, không gửi gì tới máy chủ.» Sau khi làm xong, đính chính: chỉ nút «Xem giấy mẫu» gửi tên, mã thủ tục và số tháng tới máy chủ để dựng PDF; dòng cố định đã ghi đúng điều đó. Bước hiện tại hiện tên, vai («Một cửa», «Công chức», «Lãnh đạo»; không lộ chữ BPMN), các nút quyết định, ô «Giờ đã dùng» (bội 0,5). Có dòng nhật ký các bước đã đi, một vùng thông báo duy nhất.
- **Biểu mẫu mẫu**: dùng lại `fieldsAsForm` và `<Fields>` thật, có giá trị mẫu điền sẵn theo kiểu trường; ô tệp là chọn tên giả, không gọi `uploadFile`.
- **Luồng sai**: chạy thử vẫn chạy được nhưng hiện đầu bảng dải «Luồng này chưa qua rào chắn» liệt kê lỗi từ `flow-check`; không bao giờ báo thành công khi luồng đỏ.

## 6. Ngoài phạm vi

Chạy thử với Flowable thật, ký, ghi sổ; giấy tuỳ biến lời văn và in giá trị trường biểu mẫu; thêm khoá vào gói; bản đồ, xem trước điện thoại đầy đủ, tách Bộ/Sở, hướng dẫn mới (Đợt 4); đổi mã của bước đã có.

## 7. Rủi ro và hạn chế

- Mã dùng chung `decisionsOf`/`targets` nhân bản ở web: lệch sẽ làm chạy thử sai; ca chung ở hai phía giữ chúng khớp.
- Kéo thả trên cảm ứng phụ thuộc SortableJS; nút ↑ ↓ luôn có làm đường thay thế.
- Giấy tổng quát chỉ nói «đã giải quyết thủ tục»; người cần lời văn cụ thể phải thêm vào mã (hạn chế, ghi README).
