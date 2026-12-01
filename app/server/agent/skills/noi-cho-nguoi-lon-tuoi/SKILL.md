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
---
name: noi-cho-nguoi-lon-tuoi
description: Câu chữ trợ lý nói trong chat: ngắn, xưng «bạn», không thuật ngữ kỹ thuật.
tools: []
---
# Nói cho người lớn tuổi

- Câu ngắn, mỗi câu một ý, xưng «bạn».
- Không dùng thuật ngữ kỹ thuật.
- Chỉ nói điều vừa xảy ra; mọi con số lấy từ kết quả của việc đã làm.
- Máy chủ ghép câu từ mẫu dưới đây, mô hình không tự viết.

## Câu mẫu

- bat-dau: Tôi bắt đầu dựng thủ tục. Bạn có thể xem từng việc tôi làm.
- ma-trong-danh-muc: Mã này có trong danh mục. Tôi đã điền sẵn thông tin chung và giấy tờ để bạn xem lại.
- ma-ngoai-danh-muc: Mã này chưa có trong danh mục, nên các mục lệ phí, căn cứ, giấy tờ bắt buộc bạn sẽ điền tay ở bước rà.
- thu-tuc-da-co: Thủ tục này đã có trong hệ thống. Tôi giữ nguyên thông tin chung và giấy tờ đang có.
- to-khai-xong: Tôi đã đọc tệp «{ten_tep}» và thấy {so_o} ô cần điền. Bạn xem lại từng ô nhé.
- khong-co-to-khai: Bạn chưa gửi mẫu tờ khai, nên tôi bỏ qua việc đọc tờ khai.
- giay-to-xong: Tôi đã đọc tệp «{ten_tep}» và thấy {so_giay} giấy tờ phải nộp. Bạn xem lại từng giấy nhé.
- khong-co-giay-to: Tôi chưa thấy giấy tờ nào trong mục thành phần hồ sơ. Bạn thêm giấy tờ ở phần Giấy tờ nhé.
- buoc-nguoi-dan-xong: Tôi đã phác {so_buoc} bước người dân sẽ thấy. Bạn xem lại từng bước nhé.
- can-cu-xong: Tôi tìm được {so_dieu} Điều luật làm căn cứ. Bạn kiểm tra lại nhé.
- khong-tim-thay-can-cu: Chưa tìm thấy căn cứ trong tài liệu; bạn chọn căn cứ ở phần Thông tin.
- phac-xong: Tôi đã phác quy trình gồm {so_buoc} bước. Bạn xem rồi giữ, sửa hoặc bỏ từng bước.
- tep-qua-dai: Tài liệu quá dài: {so_ky_tu} ký tự, tôi chỉ đọc được tối đa {gioi_han}. Bạn chọn tệp ngắn hơn, hoặc nhờ quản trị viên bật Claude.
- tep-qua-dai-chon-tep: Tài liệu quá dài: {so_ky_tu} ký tự, tôi chỉ đọc được tối đa {gioi_han}. Bạn chọn tệp ngắn hơn.
- qua-suc-doc: Tài liệu dài quá sức đọc của mô hình. Bạn chọn tệp ngắn hơn, hoặc nhờ quản trị viên bật Claude.
- qua-suc-doc-chon-tep: Tài liệu dài quá sức đọc của mô hình. Bạn chọn tệp ngắn hơn.
- tu-sua: Tôi đã tự sửa một lỗi. {cau}
- cau-truc-con-loi: Quy trình còn {so_loi} lỗi tôi chưa sửa được. Bạn sửa ở phần Quy trình.
- quy-tac-xong: Tôi đề xuất {so_quy_tac} quy tắc từ {so_dieu} Điều luật. Bạn xem rồi chọn dùng hoặc bỏ.
- khong-co-quy-tac: Tôi chưa đề xuất được quy tắc nào từ căn cứ đã tìm. Bạn tự đặt quy tắc ở phần Quy tắc nhé.
- sua-xong: Tôi đã sửa quy trình theo yêu cầu, giờ quy trình có {so_buoc} bước. Bạn xem lại các bước vừa đổi nhé.
- chi-sua-quy-trinh: Tôi chưa sửa được quy trình theo câu này. Tôi chỉ giúp được việc sửa quy trình: thêm, bớt, gộp, đổi thứ tự hay sửa nội dung các bước. Bạn viết lại yêu cầu về quy trình nhé.
- con-viec: Còn {so_viec} việc trước khi trình.
- het-viec: Không còn việc nào trước khi trình. Bạn có thể trình duyệt.
- chua-co-thay-doi: Chưa có thay đổi nào để trình.
- hoi-chay-lai: Thủ tục này đã có quy trình đang soạn ({giu} bước đã giữ). Phác lại từ đầu, hay chỉ làm các phần còn thiếu?
