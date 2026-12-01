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
# ADR 0008: Dữ liệu liên kết JSON-LD với schema.org và Dublin Core

Trạng thái: chấp nhận

## Bối cảnh

Sau sáp nhập 01/07/2025, người dân cần biết phường cũ của mình nay là phường nào, thủ tục nào làm ở đâu và căn cứ pháp lý là Điều nào. Ba loại dữ liệu này (địa giới, thủ tục, điều luật) phải liên kết được với nhau, mở cho người khác dùng lại, và mỗi trích dẫn của trợ lý (ADR 0009) phải trỏ tới một địa chỉ ổn định mà người dân bấm vào xem được.

## Quyết định

- Mỗi thực thể có một URI ổn định dưới `${PUBLIC_URL}/id/`: `/id/area/<mã>` (phường/xã mới, tỉnh), `/id/legacy-area/<mã>` (đơn vị cũ), `/id/service/<mã>` (thủ tục), `/id/law/<văn bản>/dieu-<n>` (từng Điều). Cùng một URI trả trang HTML cho trình duyệt và JSON-LD khi gửi `Accept: application/ld+json` (hoặc `?format=jsonld`). Điều luật dùng dạng đường dẫn thay cho `#dieu-n` vì phần sau `#` không tới máy chủ, nên không thể trả 404 hay JSON-LD riêng cho từng Điều.
- Từ vựng: schema.org (`AdministrativeArea`, `GovernmentService`, `Legislation`) và Dublin Core (`dcterms:isReplacedBy`, `dcterms:replaces`, `dcterms:source`). Phần schema.org không có (nơi nộp, các trường tờ khai, thời hạn giấy) dùng tiền tố riêng `x:` = `${PUBLIC_URL}/vocab#`. Ngữ cảnh chung nằm ở `app/server/ld.js`.
- Liên kết chính: đơn vị cũ `isReplacedBy` đơn vị mới (nhiều đích nếu bị chia); thủ tục `legislation` trỏ tới từng Điều; điều luật đã bị thay `isReplacedBy` Điều mới. Toàn bộ đồ thị TP.HCM tải được ở `/id/graph.jsonld`.
- Dữ liệu lưu trong PostgreSQL của Tầng 1 (bảng Tầng 2, `app/sql/`); thủ tục được lưu nguyên bản JSON-LD trong `api.services.jsonld`, nên bản ghi trong cơ sở dữ liệu cũng là bản xuất ra ngoài. JSON-LD được tạo bằng mã thường (đối tượng JavaScript), không dùng thư viện RDF.

## Phương án đã cân nhắc

- **Kho RDF riêng (Apache Jena Fuseki, SPARQL):** thêm một dịch vụ, một ngôn ngữ truy vấn và một bản sao dữ liệu phải giữ đồng bộ với PostgreSQL, trong khi các truy vấn cần dùng chỉ là tra theo mã và đi theo vài liên kết.
- **API JSON tự đặt khóa:** đơn giản nhất, nhưng không ai khác hiểu được ý nghĩa các khóa; schema.org đã có đúng các kiểu cần.
- **Thư viện `jsonld` (nén/mở rộng, kiểm tra):** chưa cần, vì chỉ xuất bản một ngữ cảnh cố định. Có thể thêm khi phải nhận JSON-LD từ nguồn khác.

## Giấy phép

schema.org: CC BY-SA 3.0 (từ vựng, chỉ tham chiếu). Dublin Core: CC BY 4.0. Dữ liệu địa giới từ `vietnamadminunits`: MIT (khai báo trong `REUSE.toml`). Văn bản quy phạm pháp luật không thuộc đối tượng bảo hộ quyền tác giả.

## Hệ quả

- URI chứa `PUBLIC_URL`; đổi tên miền thì phải đặt lại biến này, và các URI đã phát (mã QR, trích dẫn đã lưu) trỏ về địa chỉ cũ.
- Từ vựng `x:` mới chỉ là tiền tố, chưa có tài liệu mô tả ở `/vocab`.
- Không có SPARQL; ai muốn truy vấn đồ thị tải `/id/graph.jsonld` về và nạp vào công cụ RDF của mình.
