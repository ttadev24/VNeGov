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
# M05 Đợt 2: khung ba cột, nhập theo mã, rào chắn nhánh, xuất bản có chữ ký

Ngày 2026-11-09. Thuộc M05 Xưởng dịch vụ, việc 1, 2, 8, 12. Các đợt sau: Đợt 3 trình sửa luồng, giấy kết quả, chạy thử; Đợt 4 bản đồ, xem trước điện thoại đầy đủ, tách quyền Bộ/Sở, hướng dẫn. Khảo sát mã hiện có: `.superpowers/survey-d2.md` (không nằm trong kho); mọi câu «đã có / chưa có» dưới đây lấy từ đó và đã đối chiếu với mã.

## 1. Mục tiêu và tiêu chí xong

Cán bộ Sở mở Xưởng và thấy ba vùng cạnh nhau: **Nguyên liệu** (mã thủ tục, tệp, giấy tờ), **Thủ tục** (thông tin, biểu mẫu, luồng, căn cứ) và **Người dân sẽ thấy** (khung điện thoại xem trước), cùng một chân trang luôn hiện (lưu nháp, rào chắn, xuất bản). Gõ một mã thủ tục đã có trong gói lớp quốc gia thì Xưởng điền sẵn tên, hồ sơ, phí, thời hạn, căn cứ và báo rõ căn cứ nào chưa có trong kho điều luật. Luồng có nhánh xác minh được kiểm với thời hạn theo từng nhánh. Xuất bản trả về một bảng kết quả có chữ ký (tệp, sha256, người ký, dựa trên bản quốc gia nào, số phường nhận).

Tiêu chí kiểm được:

1. Từ 1024px, trang `/thiet-ke` ở chế độ sửa hiện ba cột và chân trang cố định; dưới 1024px là ba tab «Nguyên liệu / Thủ tục / Xem trước» với chân trang luôn thấy. Mọi chức năng cũ (lưu nháp, xác nhận, đọc tài liệu, xuất bản) chạy như trước.
2. `GET /api/designer/lookup/:code` trả đúng tên, hồ sơ, phí, thời hạn, căn cứ cho một mã có trong gói quốc gia đã giữ, hoặc trong ảnh chụp đi kèm; không cần mạng.
3. Sao chép giá trị quốc gia nguyên văn: bản nháp tạo từ tra cứu qua được `provinceFiles` mà không báo lỗi khoá (layers.js:195-203).
4. Luồng có nhánh dài hơn trần quốc gia (nếu gói quốc gia đặt `x:verificationTime`) bị chặn khi xuất bản, cài, nâng cấp và áp dụng từ tài liệu, và hiện đỏ trong cột giữa; lưu nháp vẫn được; không có trần thì không tính.
5. Xuất bản thành công hiện bảng kết quả với sha256 và chuỗi chữ ký, số phường lấy từ danh sách phường của instance.
6. `scripts/e2e.sh` có khối kiểm tra tra cứu, trần nhánh và trường kết quả xuất bản, chạy lại được hai lần.

## 2. Quyết định thiết kế

Các câu hỏi mở của khảo sát đã được chốt như sau (cột cuối: chi phí nếu sai).

| # | Câu hỏi | Quyết định | Vì sao / chi phí |
|---|---|---|---|
| Q1 | Làm mới hình thức (bỏ chữ có chân, emoji) | Chỉ đổi bố cục, giữ token và phông hiện có | Đổi phông chạm mọi trang; làm riêng sau. Sai thì thêm một đợt chỉnh |
| Q2 | Vị trí khung đọc tài liệu | Trải hết chiều rộng ba cột khi mở, về lại ô trái khi đóng | Mỗi nửa của khung đọc cần ≥ 480px |
| Q3 | Nguồn tra cứu trên máy demo một stack, không có nguồn quốc gia | Thứ tự: gói quốc gia đã giữ, rồi ảnh chụp đi kèm kho (thư mục dữ liệu nhỏ, đọc lúc khởi động, gắn nhãn «chưa thẩm định, không chữ ký», không khoá trường). **Không đổi compose** | Đổi compose/Docker cần xin phép; ảnh chụp là dữ liệu trong mã nên đủ cho sân khấu ngoại tuyến. Chạy nguồn quốc gia vẫn là cách đầy đủ |
| Q4 | Chỗ đặt dữ liệu 2.000635 | Không tạo dữ liệu 2.000635 trong Đợt 2 (thuộc M06). Tra cứu hoạt động với mọi mã có trong nguồn; ghi vào README và hướng dẫn chỗ M06 cần đặt (thư mục chỉ-quốc-gia để `seed` không xuất bản đại trà) | Dữ liệu pháp lý cần người thẩm định, không được bịa |
| Q5 | Trần thời hạn của nhánh | Khoá quốc gia tùy chọn `x:verificationTime` (ISO 8601); không có khoá thì nhánh không tính như cũ; khoá được khoá với tỉnh | Giữ test «nhánh dài hơn P1D vẫn qua» khi không có khoá. 1.000894 nhận P5D theo «không quá 05 ngày» của Luật HT Điều 18 |
| Q6 | Phản hồi xuất bản | JSON và bảng kết quả, không phát từng bước cài đặt | Đơn giản, đủ để đối chiếu |
| Q7 | Chỗ hiện căn cứ | Cột giữa dưới thanh ngân sách giờ; dòng trạng thái căn cứ ở ô mã thủ tục | |
| Q8 | Dưới 1024px | Ba tab, chân trang luôn thấy | |
| Q9 | Trạng thái «rào chắn đã qua» ở chân trang | Kiểm bằng `flow-check` và kiểm phía máy khách; **không** có tuyến xuất bản thử | Xuất bản thử ghi sổ từ chối mỗi lần |
| Q10 | Sửa nhánh trên biểu mẫu | Hiện và sửa «gắn vào bước» và số giờ trong Đợt 2; kéo thả để Đợt 3 | Để «theo nhánh» nhìn thấy được |
| Q11 | Số phường | Lấy từ `/public/areas` của instance, không ghi cứng 168 | Đồng Nai có 95 |
| Q12 | Mã đã có hàng sẵn | Mở hàng đó và nói rõ, không ghi đè bản nháp | |

## 3. Khung ba cột

`DESIGN.md` được cập nhật **trước** (mục «Service workshop»): lưới `grid-template-columns: minmax(16rem, 1fr) minmax(24rem, 1.6fr) minmax(16rem, 1fr)` từ 1024px, khoảng cách theo token, chân trang `position: sticky; bottom: 0`, tab dưới 1024px (mẫu Tabs hiện có, `role="tablist"`, phím mũi tên), thứ tự Tab theo thứ tự cột. `page.js` (695 dòng, một thành phần) được tách thành thành phần cột mà **không đổi hành vi**: toàn bộ trạng thái lưu nháp vẫn ở cấp trang.

- **Nguyên liệu**: ô mã thủ tục (tra cứu), hai nút «Đọc từ tài liệu» (mở khung đọc) cho quy trình và tờ khai, danh sách giấy tờ. Căn cứ **không** nằm ở đây (Q7): ô mã thủ tục chỉ hiện dòng trạng thái các căn cứ vừa tra được.
- **Thủ tục**: thông tin chung, nơi nộp, biểu mẫu, luồng (chip bước, hàng nhánh, thanh ngân sách giờ hai dòng: luồng chính và nhánh), rồi căn cứ pháp lý ở dưới thanh ngân sách giờ.
- **Xem trước**: khung điện thoại tĩnh (`inert`): tên, hồ sơ, phí, thời hạn, các trường biểu mẫu qua bộ chuyển `x:fields → Fields` (hàm thuần trong `web/lib`, có test). Bản xem trước đầy đủ là Đợt 4.
- **Chân trang**: Lưu nháp, trạng thái rào chắn (từ `flow-check` và kiểm máy khách), Xuất bản (số phường), xác nhận.

## 4. Nhập theo mã

`GET /api/designer/lookup/:code` (vai `designer`, giới hạn tần suất):

1. Gói quốc gia đã giữ trong kho (`obtainNational`/`nationalOf`): trả **nguyên giá trị quốc gia** của mọi trường, kể cả phí (`offers`) và `legislation`, không chỉ `LOCKED_FIELDS`, kèm `source: 'national'`, `locked: true`.
2. Nếu không có: ảnh chụp đi kèm (`source: 'snapshot'`, `locked: false`, nhãn «chưa thẩm định»).
3. Mỗi căn cứ được khớp với kho điều luật: `{ref, status: 'ok'|'missing'|'replaced'}`; Điều chưa có thì `missing` và trang liệt kê.
4. PKI chưa sẵn sàng: trả 503 với câu rõ ràng chỉ khi cần chữ ký; đọc ảnh chụp không cần PKI.
5. Mã đã có hàng trong `services`: trả `existing: true` và trang mở hàng đó (Q12).

Trang: ô mã ở cột Nguyên liệu, bấm «Tra mã» (hoặc Enter) điền `s` khi đang `isNew`, hiện dòng tóm tắt «Điền từ gói quốc gia / ảnh chụp, N căn cứ, M chưa có trong kho», liên kết sâu `/thiet-ke?ma=` từ kho. Giá trị được chép **y nguyên** để `provinceFiles` không từ chối (deep-compare mọi trường khoá, giữ trích dẫn quốc gia, đổi phí cần trích dẫn tỉnh).

## 5. Rào chắn thời hạn theo nhánh

- Khoá quốc gia tùy chọn `x:verificationTime` thêm vào `THU_TUC_KEYS`/`FIELDS`/`compose`/`layerErrors`, `thu-tuc.schema.json` (khoá nằm ở lớp quốc gia, không ở `luong.schema.json`) và khoá với tỉnh. Chuỗi ISO 8601, có kiểm `DURATION`.
- `flowErrors(flow, processingTime, xacMinh, verificationTime)`: nếu có `verificationTime` thì **giờ đường chính cộng giờ nhánh không vượt `hours(x:verificationTime)`** (phán quyết R1; đổi giờ theo cùng quy tắc ngày làm việc của luồng chính, một ngày là 7,5 giờ mặc định). Lỗi nêu «Nhánh xác minh X giờ, tối đa Y giờ» với Y là trần trừ giờ đường chính (không âm). Ví dụ 1.000894: trần P5D là 37,5 giờ, đường chính 7,5 giờ nên nhánh tối đa 30 giờ.
- `flowRules` thêm luật `branch-hours` (chỉ có khi có trần), `flow-check` trả `branchHours`, `branchLimitHours`.
- Xuất bản, cài và nâng cấp gói (rào chắn `guards`) và áp dụng của khung đọc (`/apply`, 422) đều chạy `flowErrors` đầy đủ, nên không đường nào đưa luồng vượt trần vào chạy. Lưu nháp (`PUT`) **không bao giờ từ chối** (phán quyết R2): luồng vượt trần vẫn lưu được, cột giữa hiện đỏ, chân trang ghi «Rào chắn chưa qua», và xuất bản sẽ bị rào chắn từ chối.
- Dữ liệu: `app/data/services/1.000894.jsonld` nhận `x:verificationTime: P5D` (7,5 h × 5 = 37,5 h khớp 7,5 + 30). Không đổi các thủ tục khác.
- Tài liệu cũ nói nhánh «không tính» (`luong-nhieu-buoc-design.md:57`, `luong.schema.json:4`) được sửa thành «không tính vào thời hạn luồng chính; có trần riêng nếu gói quốc gia đặt».

## 6. Xuất bản thành gói có chữ ký

`store.release` trả thêm `{ file, sha256, basedOn, signer }` (đã có trong lúc dựng gói); tuyến xuất bản trả JSON đó. Trang hiện bảng kết quả dùng lại `SignatureBlock` (chuyển sang `components/`) với đủ trường: tên tệp và liên kết `/packages/<file>`, sha256, chuỗi người ký, «dựa trên» bản quốc gia, số phường nhận (từ `/public/areas`). Nút «Xuất bản» ghi số phường thật. Lỗi xuất bản giữ nguyên thông báo hiện có.

## 7. Phạm vi không làm

Trình sửa kéo thả, giấy kết quả, chạy thử (Đợt 3); bản đồ, xem trước điện thoại đầy đủ, tách quyền, hướng dẫn mới (Đợt 4); đổi phông/emoji toàn ứng dụng; dữ liệu pháp lý 2.000635 (M06); thay đổi compose hoặc chạy nguồn quốc gia trên máy demo; tuyến xuất bản thử.

## 8. Kiểm thử

Đơn vị: `layers.test.js` (trần nhánh, khoá mới, không có khoá thì nhánh tự do), `designer.test.js` (lookup: gói giữ, ảnh chụp, căn cứ thiếu, mã đã có, 403, 429, 503), bộ chuyển xem trước, hàm kết quả xuất bản. e2e: khối mới trong `scripts/e2e.sh` (lookup, từ chối nhánh vượt trần qua API, trường kết quả xuất bản), `scripts/test-federation.sh` (lookup từ gói quốc gia đã giữ). Giao diện: kiểm trên Chrome thật ở 1280px và 390px.

## 9. Rủi ro

Tách `page.js` là diff lớn: làm bằng các bước cơ học và kiểm lại tiêu điểm/xác nhận. Khoá `x:verificationTime` đổi định dạng gói quốc gia (gói cũ vẫn hợp lệ vì khoá tùy chọn). Máy demo không có nguồn quốc gia: ảnh chụp là phương án dự phòng, đã ghi rõ nhãn.

## 10. Kết quả thực tế

Những chỗ mã đã giao khác với bản thiết kế ở trên (mã là nguồn đúng; `DESIGN.md` và `docs/architecture.md` mô tả bản đã giao):

- **Mã đã có hàng sẵn (Q12).** `GET /api/designer/lookup/:code` trả 200 `{ existing: true, source: 'row', current, status }` ngay cả khi mã không có trong gói quốc gia đã giữ lẫn ảnh chụp; nếu có gói hoặc ảnh chụp thì `source` là `national` hoặc `snapshot` như thường, kèm `existing: true`. Trang luôn mở hàng đó từ danh sách, không điền từ `service` của tra cứu.
- **Lề hai bên 12px ở 1024–1099px.** Ba cột có độ rộng tối thiểu 944px, lớn hơn phần ruột của tờ thiết kế ở 1024px, nên từ 1024px đến 1099px lề hai bên của tờ là 12px; từ 1100px dùng lề thường. Đã ghi trong `DESIGN.md`.
- **Thư mục ảnh chụp.** `app/data/snapshots/services/` (một tệp `<mã>.jsonld` cho mỗi mã: 1.000894, 1.004873, 2.000815), chỉ giữ khoá quốc gia, chép từ `services/` bằng `jq` (lệnh ở `app/data/README.md`, cần `jq`). Ba mã này cũng là ba trong bốn thủ tục mẫu mà `seed` nạp (`SEED_SERVICES=true`, mặc định), nên trên instance mặc định tra chúng trả `existing: true` và trang mở hàng có sẵn; điền từ ảnh chụp chỉ xảy ra với instance `SEED_SERVICES=false` hoặc mã chưa có hàng (2.000635 của M06 sẽ là mã đầu tiên); test chống lệch báo lỗi khi `services/` đổi khoá quốc gia mà ảnh chụp chưa chép lại.
- **Khung điện thoại xem trước.** Vùng cuộn `.phone-frame` có `aria-hidden="true"` và `tabindex="-1"`: Chrome biến một vùng cuộn không có phần tử lấy tiêu điểm thành một điểm dừng Tab, mà phần tử `aria-hidden` không được là điểm dừng Tab. Nội dung bên trong nằm trong một lớp `inert`.
- **Bảng kết quả xuất bản không có hàng «ngày hiệu lực».** Máy chủ không trả ngày hiệu lực; hàng duy nhất có ngày là hạn chứng thư trong khối chữ ký. Bảng chỉ hiện khi máy chủ trả đủ tên tệp và sha256, giữ nguyên cho tới khi bấm «Đóng» hoặc mở thủ tục khác (không đóng khi sửa bản nháp).
- **`scripts/test-federation.sh` không được mở rộng (T19 bỏ qua).** Kịch bản này xoá dữ liệu của hai stack TP.HCM và Đồng Nai, ngoài phạm vi được phép của Đợt 2. Việc tra cứu từ gói quốc gia đã giữ được kiểm bằng các test đơn vị của `designer.test.js` (gói đã giữ thắng ảnh chụp, đường 503, chuỗi tra cứu rồi lưu rồi xuất bản). Chạy lại trên ba stack thật còn để cho người có quyền.
