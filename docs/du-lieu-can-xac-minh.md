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
# Dữ liệu pháp lý cần xác minh

Danh sách các câu hỏi về dữ liệu pháp lý của VNeGov mà chỉ người có chuyên môn (Sở Tư pháp, cán bộ tư pháp - hộ tịch phường, xã) trả lời được. **Chưa có người có chuyên môn pháp lý rà dữ liệu này**, nên trên màn hình trình diễn dữ liệu vẫn mang nhãn «chưa có người rà». Mọi mục dưới đây đều chưa có người có chuyên môn rà.

## Cách dùng

1. Mang danh sách này (in ra hoặc mở trên điện thoại) khi gặp cán bộ. Mỗi mục có một câu hỏi, lý do cần hỏi, chỗ trong dữ liệu sẽ phải sửa, và đường dẫn tới văn bản đội đã đọc để cán bộ xem cùng.
2. Ghi lại câu trả lời cùng **văn bản căn cứ** (số hiệu, ngày, điều, khoản) và tên, chức vụ người trả lời. Câu trả lời miệng không có văn bản thì ghi rõ là «trả lời miệng».
3. Đưa câu trả lời cho người phụ trách dữ liệu. Người đó sửa tệp dữ liệu ghi ở mục «Chỗ trong dữ liệu», sửa khẳng định tương ứng trong `app/data/evidence/evidence.json`, rồi bỏ mục đã có câu trả lời ở **cả hai nơi**: mảng `verify` của `evidence.json` và tài liệu này.

Danh sách gốc là mảng `verify` trong `app/data/evidence/evidence.json`; tài liệu này là bản để người đọc. Test `app/server/evidence.test.js` báo lỗi khi một mã trong `verify` không có tiêu đề ở đây, nên hai bản không lệch nhau. Thẻ «Cần xác minh» trên trang của mỗi nguồn (`/nguon?id=…&tab=can-xac-minh`) hiện cùng danh sách, thẻ «Bằng chứng» hiện các khẳng định kèm mức kiểm:

- **Khớp văn bản gốc**: đoạn trích trùng từng chữ với văn bản chính thức đã đọc (với điều luật trong kho thì máy so).
- **Các nguồn lệch nhau**: các nguồn ghi khác nhau; dữ liệu chọn một cách và ghi cả giá trị lệch.
- **Chưa đối chiếu được**: chưa có văn bản gốc để so, hoặc giá trị là lựa chọn của đội.

Một số trang (cổng Văn phòng UBND TP.HCM, Cổng Dịch vụ công bản mới) chỉ mở được bằng trình duyệt thường. Ngày đọc là ngày đội tải văn bản về.

## Các điểm cần xác minh

### `phi-hay-le-phi-va-mien`

**Câu hỏi.** Khoản 8.000 đồng khi cấp bản sao trích lục hộ tịch là «phí» hay «lệ phí»? Người thuộc gia đình có công với cách mạng, hộ nghèo, người khuyết tật có được miễn khoản này không, theo văn bản nào?

**Vì sao cần hỏi.** TT 281/2016/TT-BTC và QĐ 85/QĐ-BTP gọi là phí; Luật Hộ tịch 2014 Điều 11 và Cổng cũ gọi là lệ phí. Chỉ Cổng cũ có câu miễn, và đội chưa tìm thấy căn cứ cho câu đó. Dữ liệu hiện ghi «phí» và không có diện miễn; nếu có diện miễn thì người dân thuộc ba nhóm này đang bị báo phải nộp tiền.

**Chỗ trong dữ liệu.** Mô tả phí (`offers.description`) của `app/data/national/services/2.000635.jsonld` và ảnh chụp `app/data/snapshots/services/2.000635.jsonld`; khẳng định `2000635-fee` và `2000635-mien` trong `app/data/evidence/evidence.json`.

**Nguồn.**

- [Cổng Dịch vụ công quốc gia (bản cũ), thủ tục 2.000635](https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=1943), Văn phòng Chính phủ (cơ quan chủ quản ghi ở chân trang), đọc ngày 10/11/2026.
- [85/QĐ-BTP: Quyết định về việc công bố thủ tục hành chính mới ban hành/được sửa đổi, bổ sung trong lĩnh vực hộ tịch thực hiện tại cơ quan đăng ký hộ tịch thuộc phạm vi chức năng quản lý của Bộ Tư pháp](https://pbgdpl.quangninh.gov.vn/wp-content/uploads/2025/02/qd-85.pdf), Bộ Tư pháp, đọc ngày 10/11/2026.
- [281/2016/TT-BTC: Thông tư quy định mức thu, chế độ thu, nộp, quản lý và sử dụng phí khai thác, sử dụng thông tin trong cơ sở dữ liệu hộ tịch, phí xác nhận có quốc tịch Việt Nam, phí xác nhận là người gốc Việt Nam, lệ phí quốc tịch](https://congbao.chinhphu.vn/van-ban/thong-tu-so-281-2016-tt-btc-21669.htm), Bộ Tài chính, đọc ngày 10/11/2026.
- [85/2019/TT-BTC: Thông tư hướng dẫn về phí và lệ phí thuộc thẩm quyền quyết định của Hội đồng nhân dân tỉnh, thành phố trực thuộc Trung ương](https://congbao.chinhphu.vn/van-ban/thong-tu-so-85-2019-tt-btc-30298.htm), Bộ Tài chính, đọc ngày 10/11/2026.
- [60/2014/QH13: Luật Hộ tịch](https://vanban.chinhphu.vn/?pageid=27160&docid=178129), Quốc hội, đọc ngày 10/11/2026.

### `co-quan-thuc-hien`

**Câu hỏi.** Từ 01/7/2025, ở phường, xã, ai là «Cơ quan quản lý cơ sở dữ liệu hộ tịch điện tử» ký bản sao trích lục hộ tịch: Ủy ban nhân dân xã, phường, Sở Tư pháp, hay cả hai tùy nơi nộp?

**Vì sao cần hỏi.** Cổng cũ ghi cấp xã, Cổng mới ghi cấp tỉnh và cấp xã, QĐ 85 ghi cấp tỉnh, huyện, xã, bản đăng lại của Lâm Đồng ghi Trung tâm Phục vụ hành chính công cấp tỉnh, Hà Nội đưa thủ tục vào cả danh mục cấp thành phố lẫn cấp xã. Dữ liệu chỉ ghi tên cơ quan. NĐ 87/2020, NĐ 120/2025 (phần về cơ sở dữ liệu) và TT 08/2025/TT-BTP chưa được đọc để trả lời.

**Chỗ trong dữ liệu.** Trường `provider` của `app/data/national/services/2.000635.jsonld`; khẳng định `2000635-agency`.

**Nguồn.**

- [Cổng Dịch vụ công quốc gia (bản cũ), thủ tục 2.000635](https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=1943), Văn phòng Chính phủ (cơ quan chủ quản ghi ở chân trang), đọc ngày 10/11/2026.
- [Cổng Dịch vụ công quốc gia (bản mới), thủ tục 2.000635](https://dichvucong.gov.vn/thu-tuc-hanh-chinh/019d2bfd-867c-72db-b6a7-dcbd8c763807), Trung tâm dữ liệu quốc gia, Bộ Công an (cơ quan chủ quản ghi ở chân trang), đọc ngày 10/11/2026.
- [85/QĐ-BTP: Quyết định về việc công bố thủ tục hành chính mới ban hành/được sửa đổi, bổ sung trong lĩnh vực hộ tịch thực hiện tại cơ quan đăng ký hộ tịch thuộc phạm vi chức năng quản lý của Bộ Tư pháp](https://pbgdpl.quangninh.gov.vn/wp-content/uploads/2025/02/qd-85.pdf), Bộ Tư pháp, đọc ngày 10/11/2026.
- [316/QĐ-UBND: Quyết định 316/QĐ-UBND năm 2026 công bố Danh mục thủ tục hành chính được sửa đổi, bổ sung lĩnh vực Hộ tịch thực hiện tại cơ quan đăng ký Hộ tịch trong nước thuộc thẩm quyền giải quyết của cấp tỉnh, cấp xã trên địa bàn tỉnh Lâm Đồng](https://dulieuphapluat.vn/van-ban/hanh-chinh-van-ban/quyet-dinh-316qd-ubnd-nam-2026-cong-bo-danh-muc-thu-tuc-hanh-chinh-duoc-sua-doi-bo-sung-linh-vuc-ho-tich-thuc-hien-tai-co-quan-dang-ky-ho-tich-trong-nuoc-thuoc-tham-quyen-giai-quyet-cua-cap-tinh-cap-xa-tren-dia-ban-tinh-lam-dong-1243015.html), Ủy ban nhân dân tỉnh Lâm Đồng, đọc ngày 10/11/2026.
- [387/QĐ-TTPVHCC: Phụ lục I, danh mục quy trình nội bộ, quy trình điện tử giải quyết thủ tục hành chính](https://datafiles.hanoi.gov.vn/gov-hni/8123/VanBan/2026/4/6/387%20PL%2001.pdf), Giám đốc Trung tâm Phục vụ hành chính công thành phố Hà Nội, đọc ngày 10/11/2026.

### `nghi-dinh-huong-dan-2026`

**Câu hỏi.** Nghị định quy định chi tiết Luật Hộ tịch 03/2026/QH16 đã được ban hành chưa? Nếu có: số hiệu, ngày, và nghị định quy định thế nào về cấp bản sao giấy tờ hộ tịch (ai cấp, nộp ở đâu, thời hạn)?

**Vì sao cần hỏi.** Luật 2026 Điều 29 khoản 4 điểm c giao Chính phủ quy định việc cấp bản sao. Tới 10/11/2026 đội chưa thấy nghị định trên Công báo. Hạn trình Chính phủ «trước ngày 30/11/2026» là theo QĐ 941/QĐ-TTg, mà đội chỉ đọc qua một bài báo (nguồn thứ cấp). Bảng đối chiếu Luật 2014 sang Luật 2026 ghi hàng bản sao trích lục là «chờ nghị định».

**Chỗ trong dữ liệu.** Hàng `ht-11-2-ban-sao` (loại «chờ nghị định») của `app/data/crosswalk/luat-ho-tich-2014-2026.json`; khẳng định `luat-2026-ban-sao`.

**Nguồn.**

- [03/2026/QH16: Luật Hộ tịch](https://congbaocdn.chinhphu.vn/180507251028987904/2026/5/27/469530-1779268193_v1_1779843006_signed.pdf), Quốc hội, đọc ngày 10/11/2026.
- [Rà soát sửa đổi, bổ sung, ban hành mới văn bản quy phạm pháp luật liên quan đến hộ tịch](https://lsvn.vn/ra-soat-sua-doi-bo-sung-ban-hanh-moi-van-ban-quy-pham-phap-luat-lien-quan-den-ho-tich-a173368.html), Tạp chí Điện tử Luật sư Việt Nam (lsvn.vn), đọc ngày 10/11/2026.

### `so-phan-nd-123-nd-120`

**Câu hỏi.** Từ 01/3/2027, NĐ 123/2015/NĐ-CP và NĐ 120/2025/NĐ-CP còn được áp dụng không, hay bị thay bằng nghị định mới?

**Vì sao cần hỏi.** Luật 2026 Điều 29 khoản 2 chỉ nêu Luật 60/2014/QH13 hết hiệu lực; luật không nhắc tên hai nghị định này. app/data/README.md (viết ở đợt trước) ghi NĐ 120/2025 hết hiệu lực từ 01/3/2027 theo Điều 23 của nghị định, nhưng Điều 23 chưa có trong kho nên dòng đó chưa được kiểm. Các thủ tục hộ tịch trong dữ liệu đang trích NĐ 123/2015.

**Chỗ trong dữ liệu.** `app/data/laws/nd-123-2015.json`, `app/data/laws/nd-120-2025.json` và danh sách căn cứ (`legislation`) của các thủ tục hộ tịch trong `app/data/services/`; mục «Cần xác minh» của `app/data/README.md`.

**Nguồn.**

- [03/2026/QH16: Luật Hộ tịch](https://congbaocdn.chinhphu.vn/180507251028987904/2026/5/27/469530-1779268193_v1_1779843006_signed.pdf), Quốc hội, đọc ngày 10/11/2026.

### `tham-quyen-ghi-chu-ly-hon`

**Câu hỏi.** Từ 01/7/2025, ghi chú ly hôn (NĐ 123/2015 Điều 38, 39; Luật Hộ tịch 2014 Điều 48 khoản 2, Điều 50) do Ủy ban nhân dân cấp xã làm, và thời hạn giải quyết là 05 ngày làm việc (NĐ 123 Điều 39) hay 12 ngày (Luật Điều 50)?

**Vì sao cần hỏi.** Văn bản hợp nhất 401/VBHN-BTP (22/01/2026) vẫn ghi «Ủy ban nhân dân cấp huyện» và «Phòng Tư pháp» ở Điều 38, 39, còn NĐ 120/2025 Điều 4 giao cho Ủy ban nhân dân cấp xã thẩm quyền của các Điều 38, 39 NĐ 123 và Chương III Luật Hộ tịch. Hai văn bản cũng ghi hai thời hạn khác nhau; kho giữ nguyên văn cả hai.

**Chỗ trong dữ liệu.** `app/data/laws/nd-123-2015.json` (Điều 37, 38, 39), `app/data/laws/luat-ho-tich-2014.json` (Điều 48, 50); câu trả lời của cán bộ và quy tắc nào dẫn các Điều này.

**Nguồn.**

- [401/VBHN-BTP: Nghị định quy định chi tiết một số điều và biện pháp thi hành Luật Hộ tịch (văn bản hợp nhất)](https://vanban.chinhphu.vn/?pageid=27160&docid=216777), Bộ Tư pháp, đọc ngày 26/11/2026.
- [60/2014/QH13: Luật Hộ tịch](https://congbao.chinhphu.vn/van-ban/luat-so-60-2014-qh13-5264.htm), Quốc hội, Công báo số 1165+1166, đọc ngày 26/11/2026.

### `qd-163-btp`

**Câu hỏi.** Toàn văn Quyết định 163/QĐ-BTP ngày 16/01/2026 của Bộ Tư pháp ghi gì cho thủ tục 2.000635: tên, thời hạn, phí, cơ quan thực hiện, thành phần hồ sơ? Có thể xin bản chính ở đâu?

**Vì sao cần hỏi.** Cổng cũ ghi «Số quyết định: 163/QĐ-BTP», nhưng đội chưa lấy được toàn văn; ngày 16/01/2026 chỉ biết qua bài tin của Cần Thơ. Các giá trị trong dữ liệu lấy từ QĐ 85/QĐ-BTP ngày 14/01/2025 (bản cũ hơn) và Cổng cũ.

**Chỗ trong dữ liệu.** Tên, thời hạn, phí và giấy tờ của `app/data/national/services/2.000635.jsonld`; khẳng định `2000635-name`, `2000635-deadline`, `2000635-documents`.

**Nguồn.**

- [Cổng Dịch vụ công quốc gia (bản cũ), thủ tục 2.000635](https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=1943), Văn phòng Chính phủ (cơ quan chủ quản ghi ở chân trang), đọc ngày 10/11/2026.
- [85/QĐ-BTP: Quyết định về việc công bố thủ tục hành chính mới ban hành/được sửa đổi, bổ sung trong lĩnh vực hộ tịch thực hiện tại cơ quan đăng ký hộ tịch thuộc phạm vi chức năng quản lý của Bộ Tư pháp](https://pbgdpl.quangninh.gov.vn/wp-content/uploads/2025/02/qd-85.pdf), Bộ Tư pháp, đọc ngày 10/11/2026.
- [Cần Thơ công bố Danh mục thủ tục hành chính lĩnh vực hộ tịch trên địa bàn thành phố](https://pbgdpl.cantho.gov.vn/can-tho-cong-bo-danh-muc-thu-tuc-hanh-chinh-linh-vuc-ho-tich-tren-dia-ban-thanh-pho), Trang phổ biến giáo dục pháp luật thành phố Cần Thơ (pbgdpl.cantho.gov.vn), đọc ngày 10/11/2026.

### `thong-tu-106-2021`

**Câu hỏi.** TT 106/2021/TT-BTC sửa Điều 5 khoản 2 của TT 85/2019/TT-BTC thế nào? Câu «không bao gồm việc cấp bản sao trích lục hộ tịch» ở điểm c còn nguyên không?

**Vì sao cần hỏi.** Kho giữ Điều 5 theo bản gốc 2019. Cổng cũ ghi TT 85/2019 «được sửa đổi bổ sung tại Thông tư số 106/2021/TT-BTC ngày 26 tháng 11 năm 2021 và Thông tư số 75/2022/TT-BTC ngày 22 tháng 12 năm 2022». Theo nguồn thứ cấp, TT 106/2021 sửa điểm a, c, d của khoản 2, ở điểm c có lẽ chỉ đổi «Bộ Tài chính» thành «Bộ trưởng Bộ Tài chính». Đội chưa có toàn văn TT 106/2021.

**Chỗ trong dữ liệu.** Điều 5 của `app/data/laws/tt-85-2019-btc.json`; khẳng định `tt-85-ban-sao`.

**Nguồn.**

- [85/2019/TT-BTC: Thông tư hướng dẫn về phí và lệ phí thuộc thẩm quyền quyết định của Hội đồng nhân dân tỉnh, thành phố trực thuộc Trung ương](https://congbao.chinhphu.vn/van-ban/thong-tu-so-85-2019-tt-btc-30298.htm), Bộ Tài chính, đọc ngày 10/11/2026.
- [Cổng Dịch vụ công quốc gia (bản cũ), thủ tục 2.000635](https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=1943), Văn phòng Chính phủ (cơ quan chủ quản ghi ở chân trang), đọc ngày 10/11/2026.

### `noi-nop-ho-so`

**Câu hỏi.** Người dân xin bản sao trích lục hộ tịch có được nộp ở bất kỳ phường, xã nào không, hay chỉ ở nơi cư trú hoặc nơi đã đăng ký sự kiện hộ tịch?

**Vì sao cần hỏi.** Dữ liệu chọn «nơi cư trú» cho chắc: hồ sơ đi tới phường nơi người dân cư trú. Luật Hộ tịch 2014 Điều 7, 63, 64 có thể cho nộp ở nơi khác, nhưng các điều này chưa có trong kho vì bản PDF chính thức là ảnh quét. Nếu được nộp ở bất kỳ đâu thì dữ liệu đổi sang «bat-ky».

**Chỗ trong dữ liệu.** Trường `x:jurisdiction` (đang là `noi-cu-tru`) của `app/data/national/services/2.000635.jsonld`; khẳng định `2000635-jurisdiction`.

**Nguồn.**

- [60/2014/QH13: Luật Hộ tịch](https://vanban.chinhphu.vn/?pageid=27160&docid=178129), Quốc hội, đọc ngày 10/11/2026.
- [Cổng Dịch vụ công quốc gia (bản cũ), thủ tục 2.000635](https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=1943), Văn phòng Chính phủ (cơ quan chủ quản ghi ở chân trang), đọc ngày 10/11/2026.

### `quy-trinh-hcm-3424`

**Câu hỏi.** Các tệp Word quy trình nội bộ trong gói đính kèm QĐ 3424/QĐ-UBND (không số, không ngày, không chữ ký) có đúng là bản đã được phê duyệt không? Có bản ký số của từng quy trình không?

**Vì sao cần hỏi.** Bảng 7 bước, 8 giờ của 2.000635 ở TP.HCM lấy từ tệp Word. Chỉ PDF quyết định là ký số, và PDF đó không có bảng bước. Cổng Văn phòng UBND Thành phố là nơi đăng, không phải Công báo.

**Chỗ trong dữ liệu.** Quy trình C.1 trong `app/data/qtnb/hcm-3424.json` và hàng `tp-hcm` của `app/data/qtnb/2.000635-cac-tinh.json`; khẳng định `2000635-internalProcess`.

**Nguồn.**

- [3424/QĐ-UBND: Quyết định về việc phê duyệt quy trình nội bộ, quy trình điện tử giải quyết thủ tục hành chính không phụ thuộc vào địa giới hành chính thuộc phạm vi chức năng quản lý của Sở Tư pháp](https://vpub.hochiminhcity.gov.vn/portal/pages/2026-1-7/Quyet-dinh-so-3424-QD-UBND-ngay-25-12-2025-cua-UBNq8s6cee5qfza.aspx), Ủy ban nhân dân Thành phố Hồ Chí Minh, đọc ngày 09/11/2026.

### `hieu-luc-qd-3424`

**Câu hỏi.** QĐ 3424/QĐ-UBND ngày 25/12/2025 của UBND TP.HCM còn hiệu lực không, hay đã có quyết định mới thay quy trình nội bộ hộ tịch cấp xã?

**Vì sao cần hỏi.** Đội chỉ đọc danh sách «Quy trình nội bộ TTHC» trên cổng Văn phòng UBND Thành phố (05/11/2025 đến 23/10/2026) và không thấy quyết định Tư pháp nào sau 3424. Danh sách không có mục nào đăng từ 07/01/2026 đến 15/09/2026, và quyết định chưa đăng thì không loại trừ được. Theo kết quả tìm kiếm (chưa mở được văn bản), Bộ Tư pháp đang thiết kế lại quy trình thủ tục hộ tịch trong năm 2026.

**Chỗ trong dữ liệu.** Phần `source` của `app/data/qtnb/hcm-3424.json` (cả 55 quy trình đều lấy từ quyết định này).

**Nguồn.**

- [3424/QĐ-UBND: Quyết định về việc phê duyệt quy trình nội bộ, quy trình điện tử giải quyết thủ tục hành chính không phụ thuộc vào địa giới hành chính thuộc phạm vi chức năng quản lý của Sở Tư pháp](https://vpub.hochiminhcity.gov.vn/portal/pages/2026-1-7/Quyet-dinh-so-3424-QD-UBND-ngay-25-12-2025-cua-UBNq8s6cee5qfza.aspx), Ủy ban nhân dân Thành phố Hồ Chí Minh, đọc ngày 09/11/2026.
- [Danh sách «Quy trình nội bộ TTHC» trên Cổng thông tin điện tử Văn phòng Ủy ban nhân dân Thành phố](https://vpub.hochiminhcity.gov.vn/portal/KenhTin/Quy-trinh-noi-bo-TTHC.aspx), Văn phòng Ủy ban nhân dân Thành phố Hồ Chí Minh, đọc ngày 10/11/2026.

### `ma-trung-1-004884`

**Câu hỏi.** Mã 1.004884 có ở cả quy trình B.20 «Đăng ký lại khai sinh» và B.30 «Đăng ký lại kết hôn» của QĐ 3424: đó là lỗi đánh mã hay hai thủ tục dùng chung một mã? Mã đúng của mỗi thủ tục là gì?

**Vì sao cần hỏi.** Dữ liệu giữ đúng như văn bản, nên app/data/qtnb/hcm-3424.json có hai quy trình cùng mã và tra theo mã sẽ ra hai kết quả.

**Chỗ trong dữ liệu.** Quy trình B.20 và B.30 trong `app/data/qtnb/hcm-3424.json`.

**Nguồn.**

- [3424/QĐ-UBND: Quyết định về việc phê duyệt quy trình nội bộ, quy trình điện tử giải quyết thủ tục hành chính không phụ thuộc vào địa giới hành chính thuộc phạm vi chức năng quản lý của Sở Tư pháp](https://vpub.hochiminhcity.gov.vn/portal/pages/2026-1-7/Quyet-dinh-so-3424-QD-UBND-ngay-25-12-2025-cua-UBNq8s6cee5qfza.aspx), Ủy ban nhân dân Thành phố Hồ Chí Minh, đọc ngày 09/11/2026.

### `quy-trinh-dong-nai`

**Câu hỏi.** Đồng Nai đã ban hành quy trình nội bộ cho thủ tục hộ tịch cấp xã (2.000635 và các thủ tục khác) chưa? Nếu có: số, ngày, nơi đăng. Tên gọi hiện nay là «thành phố Đồng Nai» trực thuộc Trung ương từ 30/4/2026 có đúng không?

**Vì sao cần hỏi.** Đội không tìm thấy: QĐ 2151/QĐ-UBND là bản quét 96 trang, chỉ xem được trang 1 và 2; bản QĐ 390/QĐ-UBND tải được chỉ có 2 trang. Việc Đồng Nai thành thành phố trực thuộc Trung ương từ 30/4/2026 là theo kết quả tìm kiếm, chưa đối chiếu với văn bản gốc. Bảng so sánh các tỉnh để trống hàng Đồng Nai, không điền số.

**Chỗ trong dữ liệu.** Hàng `dong-nai` (trạng thái «không tìm thấy») của `app/data/qtnb/2.000635-cac-tinh.json`.

**Nguồn.**

- [2151/QĐ-UBND: Quyết định công bố Danh mục thủ tục hành chính mới ban hành, thủ tục hành chính được sửa đổi, bổ sung trong lĩnh vực hộ tịch](https://thongnhat.dongnai.gov.vn/vi/news/cai-cach-hanh-chinh/quyet-dinh-cong-bo-danh-muc-thu-tuc-hanh-chinh-moi-ban-hanh-thu-tuc-hanh-chinh-duoc-sua-doi-bo-sung-trong-linh-vuc-ho-tich-184.html), Chủ tịch Ủy ban nhân dân tỉnh Đồng Nai, đọc ngày 10/11/2026.
- [390/QĐ-UBND: Quyết định về việc công bố Danh mục thủ tục hành chính được sửa đổi, bổ sung trong lĩnh vực hộ tịch thuộc thẩm quyền giải quyết của ngành Tư pháp tỉnh Đồng Nai](https://trian.dongnai.gov.vn/vi/news/bo-thu-tuc-hanh-chinh/quyet-dinh-ve-viec-cong-bo-danh-muc-thu-tuc-hanh-chinh-duoc-sua-doi-bo-sung-trong-linh-vuc-ho-tich-thuoc-tham-quyen-giai-quyet-cua-nganh-tu-phap-tinh-dong-nai-1651.html), Ủy ban nhân dân tỉnh Đồng Nai, đọc ngày 10/11/2026.

### `cong-cu-va-cong-moi`

**Câu hỏi.** Khi Cổng Dịch vụ công cũ (vpcp.dichvucong.gov.vn) và Cổng mới (dichvucong.gov.vn) ghi khác nhau, bên nào là thông tin chính thức hiện hành? Bốn trường hợp 2.000635.01 đến 2.000635.04 trên Cổng mới (trường hợp .01 ghi 15 ngày làm việc) nghĩa là gì?

**Vì sao cần hỏi.** Hai Cổng lệch nhau về thời hạn (Cổng mới ghi «Không có thông tin»), câu miễn phí (chỉ Cổng cũ có), cấp thực hiện và số quyết định («163/QĐ-BTP» và «QĐ/0001-BTP»). Dữ liệu chỉ lấy giá trị từ văn bản công bố, Cổng chỉ để đối chiếu.

**Chỗ trong dữ liệu.** Trường `dcterms:source` (Cổng cũ) của `app/data/national/services/2.000635.jsonld`; ghi chú của khẳng định `2000635-deadline` và `2000635-agency`.

**Nguồn.**

- [Cổng Dịch vụ công quốc gia (bản cũ), thủ tục 2.000635](https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=1943), Văn phòng Chính phủ (cơ quan chủ quản ghi ở chân trang), đọc ngày 10/11/2026.
- [Cổng Dịch vụ công quốc gia (bản mới), thủ tục 2.000635](https://dichvucong.gov.vn/thu-tuc-hanh-chinh/019d2bfd-867c-72db-b6a7-dcbd8c763807), Trung tâm dữ liệu quốc gia, Bộ Công an (cơ quan chủ quản ghi ở chân trang), đọc ngày 10/11/2026.

### `chu-ky-so-pdf`

**Câu hỏi.** Có thể lấy ở đâu bản có chữ ký số kiểm được của TT 281/2016/TT-BTC, TT 85/2019/TT-BTC và QĐ 85/QĐ-BTP?

**Vì sao cần hỏi.** Tệp tải từ g7.cdnchinhphu.vn thiếu chứng chỉ trung gian và pdfsig không xác thực được chữ ký («Illegal values in ByteRange array»); bản QĐ 85 đăng trên trang của Quảng Ninh báo «Digest Mismatch». Nội dung hiện chỉ đáng tin ở mức tải từ tên miền chính thức, chưa có bằng chứng mật mã.

**Chỗ trong dữ liệu.** `app/data/laws/tt-281-2016-btc.json`, `app/data/laws/tt-85-2019-btc.json`; tài liệu `tt-281-2016-btc`, `tt-85-2019-btc`, `qd-85-btp-2025` trong `app/data/evidence/evidence.json`.

**Nguồn.**

- [281/2016/TT-BTC: Thông tư quy định mức thu, chế độ thu, nộp, quản lý và sử dụng phí khai thác, sử dụng thông tin trong cơ sở dữ liệu hộ tịch, phí xác nhận có quốc tịch Việt Nam, phí xác nhận là người gốc Việt Nam, lệ phí quốc tịch](https://congbao.chinhphu.vn/van-ban/thong-tu-so-281-2016-tt-btc-21669.htm), Bộ Tài chính, đọc ngày 10/11/2026.
- [85/2019/TT-BTC: Thông tư hướng dẫn về phí và lệ phí thuộc thẩm quyền quyết định của Hội đồng nhân dân tỉnh, thành phố trực thuộc Trung ương](https://congbao.chinhphu.vn/van-ban/thong-tu-so-85-2019-tt-btc-30298.htm), Bộ Tài chính, đọc ngày 10/11/2026.
- [85/QĐ-BTP: Quyết định về việc công bố thủ tục hành chính mới ban hành/được sửa đổi, bổ sung trong lĩnh vực hộ tịch thực hiện tại cơ quan đăng ký hộ tịch thuộc phạm vi chức năng quản lý của Bộ Tư pháp](https://pbgdpl.quangninh.gov.vn/wp-content/uploads/2025/02/qd-85.pdf), Bộ Tư pháp, đọc ngày 10/11/2026.

### `tt-281-sua-doi-2022`

**Câu hỏi.** TT 281/2016/TT-BTC đã được sửa đổi chưa (một trang thứ cấp ghi «sửa đổi lần 1 ngày 22-12-2022»)? Mức 8.000 đồng ở Điều 4 có đổi không?

**Vì sao cần hỏi.** Mức phí của 2.000635 dựa trên Điều 4 bản gốc 2016. QĐ 85/QĐ-BTP (2025) vẫn ghi 8.000 đồng nên nhiều khả năng mức này chưa đổi, nhưng chưa có văn bản sửa đổi để đối chiếu. Ngày 22/12/2022 cũng là ngày của TT 75/2022/TT-BTC mà Cổng cũ ghi là sửa TT 85/2019, nên trang thứ cấp có thể đã nhầm (suy luận, chưa kiểm).

**Chỗ trong dữ liệu.** Điều 4 của `app/data/laws/tt-281-2016-btc.json` và giá `offers.price` 8000 của `app/data/national/services/2.000635.jsonld`; khẳng định `tt-281-muc-phi`.

**Nguồn.**

- [281/2016/TT-BTC: Thông tư quy định mức thu, chế độ thu, nộp, quản lý và sử dụng phí khai thác, sử dụng thông tin trong cơ sở dữ liệu hộ tịch, phí xác nhận có quốc tịch Việt Nam, phí xác nhận là người gốc Việt Nam, lệ phí quốc tịch](https://congbao.chinhphu.vn/van-ban/thong-tu-so-281-2016-tt-btc-21669.htm), Bộ Tài chính, đọc ngày 10/11/2026.
- [85/QĐ-BTP: Quyết định về việc công bố thủ tục hành chính mới ban hành/được sửa đổi, bổ sung trong lĩnh vực hộ tịch thực hiện tại cơ quan đăng ký hộ tịch thuộc phạm vi chức năng quản lý của Bộ Tư pháp](https://pbgdpl.quangninh.gov.vn/wp-content/uploads/2025/02/qd-85.pdf), Bộ Tư pháp, đọc ngày 10/11/2026.
- [Cổng Dịch vụ công quốc gia (bản cũ), thủ tục 2.000635](https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=1943), Văn phòng Chính phủ (cơ quan chủ quản ghi ở chân trang), đọc ngày 10/11/2026.

### `thoi-han-ban-sao-2026`

**Câu hỏi.** Từ 01/3/2027, thời hạn cấp bản sao trích lục hộ tịch là bao lâu? Quy định «trong 24 giờ» của Luật 2026 Điều 3 khoản 3 (cho «đăng ký hộ tịch») có áp dụng cho việc cấp bản sao không?

**Vì sao cần hỏi.** Luật 2026 bỏ quy tắc «sau 15 giờ thì trả trong ngày làm việc tiếp theo», nhưng Điều 3 khoản 3 chỉ nói đăng ký hộ tịch, còn việc cấp bản sao do Chính phủ quy định (Điều 29 khoản 4 điểm c). Dữ liệu 2.000635 vẫn ghi thời hạn theo Luật 2014.

**Chỗ trong dữ liệu.** Thời hạn (`processingTime`, `x:processingTimeNote`) của `app/data/national/services/2.000635.jsonld`; hàng `ht-5-3` của bảng đối chiếu; khẳng định `luat-2026-thoi-han-mac-dinh`.

**Nguồn.**

- [03/2026/QH16: Luật Hộ tịch](https://congbaocdn.chinhphu.vn/180507251028987904/2026/5/27/469530-1779268193_v1_1779843006_signed.pdf), Quốc hội, đọc ngày 10/11/2026.
- [60/2014/QH13: Luật Hộ tịch](https://vanban.chinhphu.vn/?pageid=27160&docid=178129), Quốc hội, đọc ngày 10/11/2026.

## Điểm phát sinh từ luật theo thời gian (M07)

Ba điểm dưới đây xuất hiện khi làm bản cập nhật luật. Chúng **chưa nằm trong mảng `verify`** của `app/data/evidence/evidence.json` (nên chưa hiện ở thẻ «Cần xác minh» của `/nguon`); khi có người trả lời, thêm cả vào sổ bằng chứng theo bước 3 của mục «Cách dùng».

### `ngay-het-hieu-luc-nd-123-nd-120`

**Câu hỏi.** NĐ 123/2015/NĐ-CP và NĐ 120/2025/NĐ-CP hết hiệu lực vào ngày nào, nếu bị thay sau 01/3/2027? Có nghị định nào thay thế và từ ngày nào?

**Vì sao cần hỏi.** Cùng gốc với `so-phan-nd-123-nd-120` ở trên, nhưng ở đây hệ quả là một ô dữ liệu: hai tệp luật chưa có `effectiveTo`. Hệ thống để trống thay vì đoán, nên sau 01/3/2027 hai nghị định này vẫn được tính là còn hiệu lực, trợ lý vẫn trích chúng và Kho không báo «Có căn cứ hết hiệu lực» cho các căn cứ của chúng. Nếu hai nghị định thực sự hết hiệu lực thì bảng tác động và màn hình duyệt của một cặp luật mới cũng phải xét chúng.

**Chỗ trong dữ liệu.** `app/data/laws/nd-123-2015.json` và `app/data/laws/nd-120-2025.json` (thêm `effectiveTo`); căn cứ của các thủ tục hộ tịch trong `app/data/services/` và `app/data/national/services/`.

**Nguồn.**

- [03/2026/QH16: Luật Hộ tịch](https://congbaocdn.chinhphu.vn/180507251028987904/2026/5/27/469530-1779268193_v1_1779843006_signed.pdf), Quốc hội, Điều 29, đọc ngày 10/11/2026. Luật không nhắc tên hai nghị định này.

### `can-cu-thoi-han-trich-luc`

**Câu hỏi.** Với bản sao trích lục hộ tịch (2.000635), khi cập nhật sang Luật 2026, thời hạn dựa vào Điều 3 khoản 3 (24 giờ cho «đăng ký hộ tịch») hay giữ căn cứ cũ (Điều 5 Luật 2014) và chờ nghị định hướng dẫn?

**Vì sao cần hỏi.** Hàng `ht-5-3` của bảng đối chiếu ghép Điều 5 Luật 2014 sang Điều 3 Luật 2026 với độ tin cậy do bảng ghi, nhưng Điều 3 chỉ nói «đăng ký hộ tịch» còn việc cấp bản sao do Chính phủ quy định (Điều 29 khoản 4 điểm c). Khi Bộ duyệt bản cập nhật, dòng Điều 5 có ba lựa chọn: **Chấp nhận** ghép sang Điều 3, **Sửa** lời ghi chú thời hạn của thủ tục, hoặc **Bác** (giữ căn cứ cũ, ghi «chờ nghị định»). Điều 5 Luật 2014 hết hiệu lực cùng luật, nên «giữ căn cứ cũ» chỉ là chờ nghị định, không phải đáp án lâu dài. Hệ thống không chọn thay người có chuyên môn.

**Chỗ trong dữ liệu.** Hàng `ht-5-3` của `app/data/crosswalk/luat-ho-tich-2014-2026.json`; `x:processingTimeNote` của `app/data/national/services/2.000635.jsonld`; lựa chọn của Bộ trong bản cập nhật.

**Nguồn.**

- [03/2026/QH16: Luật Hộ tịch](https://congbaocdn.chinhphu.vn/180507251028987904/2026/5/27/469530-1779268193_v1_1779843006_signed.pdf), Quốc hội, Điều 3 khoản 3 và Điều 29 khoản 4 điểm c, đọc ngày 10/11/2026.
- [60/2014/QH13: Luật Hộ tịch](https://vanban.chinhphu.vn/?pageid=27160&docid=178129), Quốc hội, Điều 5, đọc ngày 10/11/2026.

### `ngay-het-hieu-luc-luat-2014`

**Câu hỏi.** Luật Hộ tịch 60/2014/QH13 hết hiệu lực sau ngày 28/02/2027 (tức còn hiệu lực đến hết 28/02/2027, Luật 2026 có hiệu lực từ 01/3/2027) đúng theo Điều 29 khoản 2 của Luật 03/2026/QH16 không, và không có quy định chuyển tiếp nào giữ luật cũ cho hồ sơ nộp trước ngày đó?

**Vì sao cần hỏi.** `app/data/laws/luat-ho-tich-2014.json` ghi `effectiveTo` là `2027-02-28`, đọc từ Điều 29 khoản 2 của Luật 2026. Trợ lý, bộ chọn căn cứ, Kho và các thủ tục dùng ngày này để ngừng trích luật 2014 từ 01/3/2027. Chưa có người có chuyên môn xác nhận cách đọc này, nhất là điều khoản chuyển tiếp cho hồ sơ đang giải quyết; hệ thống chưa mô hình hoá điều khoản chuyển tiếp.

**Chỗ trong dữ liệu.** `effectiveTo` của `app/data/laws/luat-ho-tich-2014.json`; các điều khoản chuyển tiếp của Luật 2026 chưa được nạp vào kho riêng.

**Nguồn.**

- [03/2026/QH16: Luật Hộ tịch](https://congbaocdn.chinhphu.vn/180507251028987904/2026/5/27/469530-1779268193_v1_1779843006_signed.pdf), Quốc hội, Điều 29 khoản 2, đọc ngày 10/11/2026.
