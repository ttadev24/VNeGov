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
# ADR 0025: Luồng mới, VNeGov đứng trước Cổng Dịch vụ công và bỏ nộp hồ sơ

Trạng thái: chấp nhận; một phần bị [ADR 0041](0041-tien-kiem-ho-so.md) sửa: phiếu chuẩn bị thành hồ sơ tiền kiểm có tờ khai, và hồ sơ đã lưu giữ thêm dữ liệu người dân đã xác nhận đến khi hết hạn. Phần «Flowable chỉ chạy hai quy trình cố định» được [ADR 0038](0038-chay-thu-tren-flowable.md) bổ sung: Chạy thử của Xưởng chạy quy trình đang soạn, sinh BPMN theo từng thủ tục. Thay luồng nộp và xử lý hồ sơ ở phường, ký số và cấp giấy, kho gói thủ tục và nhân vật 3D của các ADR [0010](0010-thiet-ke-thu-tuc.md) (phần luồng), [0013](0013-goi-thu-tuc-mo.md), [0015](0015-ky-pades.md), [0017](0017-nhan-vat-3d.md), [0019](0019-yeu-cau-phat-hanh-co-chu-ky.md) và [0022](0022-nhan-vat-rocketbox.md); thu hẹp [0014](0014-openbao.md).

## Bối cảnh

Bản đầu của VNeGov làm lại việc mà Cổng Dịch vụ công và VNeID đã làm: người dân nộp hồ sơ, ba vai ở phường xử lý, lãnh đạo ký, giấy có mã QR. Phần đó không vận hành thật được:

- Người dân không có tài khoản trong hệ thống; bản demo phải cấp tài khoản khách 24 giờ.
- Giấy kết quả ký bằng cây chứng thư mô phỏng, nên không có giá trị pháp lý và giám khảo hỏi ngay "Cổng Dịch vụ công đã có, vì sao cần cái này".
- Nó làm loãng phần có giá trị nhất: trợ lý trả lời có căn cứ, dữ liệu thủ tục JSON-LD và kho điều luật theo thời gian.

Thiết kế đầy đủ và phản biện: [docs/design/2026-11-13-luong-moi-design.md](../design/2026-11-13-luong-moi-design.md), mục 1 và mục 5.

## Quyết định

**VNeGov đứng trước Cổng Dịch vụ công, không thay nó.** Người dân hỏi, được trả lời kèm điều luật, chụp giấy tờ của mình để biết còn thiếu gì, mang về một phiếu chuẩn bị rồi sang Cổng Dịch vụ công hoặc tới quầy. Hệ thống không nhận hồ sơ.

Ba mặt, mỗi mặt một nhóm người dùng:

- **Người dân, không đăng nhập:** hỏi đáp trả lời bằng khối ([ADR 0026](0026-tra-loi-dang-khoi.md)), đọc giấy tờ có khoanh vùng ([ADR 0023](0023-ocr-khoanh-vung.md)), phiếu chuẩn bị, hỏi cán bộ và theo dõi bằng mã.
- **Sở, đăng nhập:** vòng trả lời trên Flowable với hai vai và kiểm bốn mắt ([ADR 0027](0027-vong-tra-loi-flowable.md)), kho tri thức ([ADR 0028](0028-tri-thuc-json-ld.md)), Xưởng thủ tục và quy tắc, bảng điều hành.
- **Đơn vị ngoài, qua MCP:** năm công cụ chỉ đọc ([ADR 0021](0021-mcp-cam-rut.md)).

Câu trợ lý không có căn cứ thì đi vào vòng trả lời của Sở; câu trả lời đã duyệt thành một mục tri thức JSON-LD, nên người sau hỏi được trả lời ngay. Đó là vòng khép kín mà giám khảo xem.

**Bỏ hẳn:** nộp và xử lý hồ sơ, đồng hồ hạn theo giờ làm việc, ghi chú AI cho công chức, ký PAdES, cấp, thu hồi và trang kiểm chứng `/v`, tài khoản người dân và tài khoản khách, kho gói thủ tục, nguồn quốc gia mô phỏng, cập nhật luật phát hành ra ngoài, nhân vật 3D, trình sửa luồng và Chạy thử của Xưởng, BPMN sinh theo từng thủ tục, lưu ảnh giấy tờ dưới mọi hình thức. Mã, test, route, bảng SQL, script và compose của các phần đó bị xoá khỏi repo.

**Giữ:** tra địa danh trước khi gọi AI, trợ lý RAG có kiểm trích dẫn và con số, kho điều luật theo thời gian ([ADR 0009](0009-rag-trich-dan.md)), `/id` và Đồ thị ([ADR 0008](0008-json-ld.md)), nói và đọc to ([ADR 0016](0016-giong-noi-tai-cho.md)), đọc tờ khai từ tài liệu cho Xưởng ([ADR 0018](0018-doc-tai-lieu.md)), MCP, và hạ tầng Tầng 1.

**Việc mới của ba dịch vụ Tầng 1** (khi hồ sơ và gói mất đi, ba dịch vụ mất việc cũ):

- **Flowable** chạy hai quy trình cố định, triển khai lúc khởi động: `vong-tra-loi` và `duyet-ban-thao`.
- **SeaweedFS** giữ dữ liệu phi cấu trúc của Sở: tệp văn bản gốc mà chuyên viên tải lên ở "Đọc từ tài liệu" (`nguon/<sha256>.<pdf|docx>`) và mẫu tờ khai trống của từng thủ tục (`mau/<mã>.pdf`). Ảnh giấy tờ của người dân không bao giờ vào đây.
- **OpenBao** giữ bí mật của ứng dụng ở `kv/app` (bí mật client BFF, khoá S3, bí mật client quản lý tài khoản MCP). Phần PKI, transit, gốc tin cậy, liên bang và thu hồi bị bỏ.

**Các số liệu và tên đổi theo:** Keycloak chỉ còn hai vai nghiệp vụ `chuyen-vien-so` và `lanh-dao-so`, cộng `mcp-khach` khi bật MCP. Thủ tục đã duyệt không còn "xuất bản" thẳng mà lên bản đang dùng sau khi Lãnh đạo Sở duyệt, theo ngày hiệu lực.

## Các hướng đã cân nhắc

| Hướng | Được | Mất |
|---|---|---|
| Chạy luồng mới song song sau cờ môi trường | Bản demo ít rủi ro | Mã gấp đôi, test và lint rối, dễ sót mã chết |
| Viết lại toàn bộ web, giữ server | Giao diện sạch nhất | Làm lại `/id`, Đồ thị, Nguồn đang ổn |
| **Xoá trước, xây theo đợt trong repo hiện tại** (đã chọn) | Repo sạch sớm, tận dụng hạ tầng và trợ lý đang có | Trên nhánh, tính năng cũ mất trước khi tính năng mới xong; chỉ một PR ở cuối nên `main` không bao giờ ở trạng thái nửa vời |

## Hệ quả

- Các ADR 0013, 0015, 0017, 0019, 0022 và phần luồng của 0010 giữ tệp, đổi trạng thái thành "Đã thay bởi ADR 0025" kèm một dòng lý do; ADR 0014 và 0011 chỉ ghi phần bị thu hẹp.
- Không viết migration dữ liệu cũ: cơ sở dữ liệu và realm Keycloak dựng lại từ đầu. Bản đang chạy trên máy trình diễn phải xoá volume cơ sở dữ liệu và Keycloak khi triển khai; quyền MCP đã cấp, tài khoản cũ và chỉnh sửa Xưởng cũ mất, quyền MCP cấp lại bằng tay.
- Phiếu chuẩn bị không phải hồ sơ nộp, và giao diện ghi rõ điều đó. Không có giấy kết quả có giá trị pháp lý ở bất kỳ đâu trong hệ thống.
- Tờ khai điền sẵn là bản nháp (`app/data/forms/1.004873.json` cho thủ tục 1.004873, danh sách `x:fields` cho thủ tục khác), ghi "Bản nháp, chép sang mẫu chính thức khi nộp": không tìm được bản đăng của mẫu chính thức để đối chiếu từng nhãn (xem mục "Hạn chế đã biết" của README).
- Không gửi SMS hay email báo có câu trả lời; người hỏi tự mở bằng mã.
