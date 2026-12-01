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
# ADR 0015: Ký giấy kết quả bằng PAdES hai chữ ký, tự dựng CMS bằng pkijs

Trạng thái: Đã thay bởi [ADR 0025](0025-luong-moi.md). Lý do: VNeGov không cấp giấy kết quả nữa (phiếu chuẩn bị không phải hồ sơ nộp), nên ký PAdES, cấp, thu hồi và trang kiểm chứng bị bỏ.

## Bối cảnh

Giấy kết quả cần chữ ký số của người có thẩm quyền và của cơ quan (Nghị định 30/2020/NĐ-CP, Điều 5 khoản 1), kiểm được ở tỉnh khác và bằng phần mềm ngoài (Foxit, Adobe, `pdfsig`). Khoá ký nằm trong `transit` của OpenBao ([ADR 0014](0014-openbao.md)) và không rời khỏi đó. Thiết kế: [docs/design/2026-11-07-chu-ky-so-openbao-design.md](../design/2026-11-07-chu-ky-so-openbao-design.md), mục 7 và 8.

## Quyết định

- **Định dạng:** PAdES nền (B-B), `SubFilter /ETSI.CAdES.detached`, CMS SHA-256 với ECDSA P-256, thuộc tính ký `content-type`, `message-digest`, `signing-certificate-v2`, chuỗi chứng thư (không kèm gốc) nằm trong CMS. Không có dấu thời gian, LTV hay OCSP: chứng thư bị thu hồi thì mọi chữ ký của nó bị coi là không hợp lệ.
- **Hai chữ ký, hai lần cập nhật gia tăng:** người duyệt ký trước, cơ quan (UBND phường) ký sau và phủ toàn tệp. Cả hai trường chữ ký có sẵn trong PDF gốc; chữ ký thứ hai chỉ gắn `/V` vào trường trống bằng một đoạn cập nhật, nên chữ ký đầu vẫn hợp lệ (`pdfsig` báo "Not total document signed" cho chữ ký đầu, "Total document signed" cho chữ ký sau).
- **Thư viện:** `pkijs` 4.0.1 và `asn1js` 4.0.0 (BSD-3-Clause) dựng CMS; `app/server/pades.js` tự viết phần khoảng trống chữ ký, `ByteRange` và đoạn cập nhật bằng `pdf-lib` (MIT, đã có). Ký bằng `createSigner` của `pki.js`, tức `transit/sign` trên băm SHA-256 của các thuộc tính ký.
- **Chứng thư lá cấp ở lần ký đầu:** `urn:vnegov:nguoi-ky:<tỉnh>:<tên đăng nhập>` (hạn 1 năm) và `urn:vnegov:co-quan:<tỉnh>:<mã phường>` (hạn 2 năm), khoá `nguoi-ky-<tỉnh>-<tên>` và `co-quan-<tỉnh>-<mã>` trong `transit`.
- **Kiểm theo chuẩn, không so CMS từng byte:** `app/server/padesVerify.js` đòi `message-digest` khớp vùng `ByteRange`, `signing-certificate-v2` khớp chứng thư người ký, chữ ký đúng, chuỗi lên gốc trong `TRUST_ROOTS`, đúng hai chữ ký (người ký rồi cơ quan) do cùng một CA tỉnh cấp và đúng `<tỉnh>` trong URI SAN, chữ ký sau cùng phủ toàn tệp. Giấy ký bằng phần mềm khác dưới cùng gốc vẫn kiểm được.
- **Nhãn "Gốc tin cậy mô phỏng"** đi kèm mọi kết quả.

## Phương án đã cân nhắc

- **`@signpdf/*` (MIT):** `placeholder-plain` và `placeholder-pdf-lib` kéo theo `pdfkit` và hơn một trăm gói con (`crypto-js`, `brfs`, `static-eval`…) chỉ để chèn khoảng trống chữ ký; không kèm vào. Phần đó tự viết khoảng 150 dòng và được `pdfsig` kiểm.
- **`node-forge`:** có nhánh GPL-2.0, không dùng.
- **Khoá RSA do `pki/issue` cấp và nằm trong bộ nhớ app (PR #11):** khoá riêng rời khỏi OpenBao; bỏ.

## Giới hạn đã biết

- Tệp chỉ hợp lệ khi chữ ký sau cùng kết thúc đúng cuối tệp; công cụ ngoài thêm byte vào cuối thì "Kiểm tệp PDF" báo đã bị thay đổi.
- Hình chữ ký là ảnh vẽ trong nội dung trang, không phải dạng hiển thị của trường chữ ký.
- Tên trong chứng thư lấy từ tên Keycloak lúc cấp chứng thư lá; đổi tên người dùng không đổi chứng thư cho tới khi cấp lại.
- Thu hồi và hết hạn: chưa có CRL (PR 4); hết hạn hiện cảnh báo vàng, không chặn.
