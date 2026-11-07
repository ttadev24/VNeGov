<!--
============================================================================
VNeGov — Chính Quyền Số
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
# ADR 0015: Ký và kiểm chữ ký trong PDF

Trạng thái: chấp nhận

## Bối cảnh

M03 ký giấy kết quả bằng chứng thư UBND phường, và một instance phải kiểm được giấy của tỉnh khác chỉ nhờ cùng gốc tin cậy. Ứng dụng giữ khoá ký, nên việc ký chạy trong tiến trình Node. Unit test chạy cả trong `docker build`: không mạng, không OpenBao, không `openssl`.

Trước khi spike, các điều sau đã đọc được từ mã nguồn của thư viện:

- `node-forge` 1.4.3 không kiểm được PKCS#7 (`lib/pkcs7.js` ném `not yet implemented`) và không có CRL.
- `@signpdf` 4.0.0 là CommonJS, cần Node 22 trở lên, và không có hàm kiểm chữ ký.
- `P12Signer` chỉ đọc `pkcs8ShroudedKeyBag`, ký SHA-256 với ba thuộc tính `contentType`, `signingTime`, `messageDigest`.
- `extractSignature` của `@signpdf/utils` chỉ lấy `/ByteRange` đầu tiên và không kiểm phạm vi ký.

Câu hỏi của spike: `pkijs` có chạy được trên Node 22 ESM cho ba việc không: kiểm CMS, đọc và kiểm chữ ký CRL, tạo CRL trong test. Đường dự phòng là forge đọc ASN.1 và `node:crypto` kiểm chữ ký.

Thiết kế đầy đủ: mục 10, 11 của `docs/design/2026-11-07-chu-ky-so-design.md`.

## Quyết định

- **Ký:** `@signpdf/signpdf` với `pdflibAddPlaceholder` và `P12Signer`, `SubFilter ETSI.CAdES.detached`. PKCS#12 dựng trong bộ nhớ cho mỗi lần ký, bằng `forge.pkcs12.toPkcs12Asn1` với thuật toán `3des` và mật khẩu ngẫu nhiên, vì `P12Signer` không đọc khoá không bọc mã.
- **Sửa tên nơi cấp trong CMS:** `CadesSigner` kế thừa `P12Signer`, ký xong thì đặt lại `SignerInfo.sid.issuer` bằng đúng tên nơi cấp của chứng thư, dùng `pkijs` để mã hoá lại. Lý do ở mục kết quả spike.
- **Kiểm:** `pkijs` chỉ đọc cấu trúc, `node:crypto` kiểm chữ ký và băm, cho cả CMS lẫn CRL. `SignedData.verify` và `CertificateRevocationList.verify` chạy được (bảng dưới) nhưng là hàm bất đồng bộ qua WebCrypto, trong khi `parseCrl` là hàm đồng bộ; và tự kiểm thì khoá cứng được SHA-256 với RSA.
- **`verifyPdf` chỉ nhận đúng CMS mà `signPdf` viết với mọi chuỗi về tới gốc của instance:** dựng lại CMS từ các phần đã kiểm rồi so từng byte với tệp, chuỗi phải đúng hai chứng thư. Phép so chạy cả khi `verifyChain` từ chối vì sai vai trò hoặc sai nhà phát hành, nên CMS bị sửa không lọt qua bằng cách đó. Chuỗi không về tới gốc (`ngoai-goc`) thì không so, vì chuỗi như vậy không bao giờ hợp lệ, và đổi danh sách chứng thư của CMS do chính mình ký cũng cho kết quả ngoài gốc chứ không phải `bi-sua`. Vùng đệm sau CMS phải toàn số 0 và chữ số hex phải viết thường, kiểm trước khi đọc chuỗi; chữ ký phải là RSA với SHA-256 và có thuộc tính đã ký, nếu không thì kết quả là `bi-sua` dù chuỗi thuộc gốc nào.
- **`signPdf` chỉ nhúng người ký và CA**, không nhúng gốc: bên kiểm có gốc riêng, và vùng chữ ký có hạn.

### Dạng import ESM

Lệnh `import * as` trên Node 22 và 24 cho các tên: `SignPdf`, `SignPdfError`, `Signer` (`@signpdf/signpdf`), `pdflibAddPlaceholder` (`@signpdf/placeholder-pdf-lib`), `P12Signer` (`@signpdf/signer-p12`), `SUBFILTER_ETSI_CADES_DETACHED`, `DEFAULT_SIGNATURE_LENGTH` (`@signpdf/utils`), `SignedData`, `ContentInfo`, `CertificateRevocationList`, `Certificate` (`pkijs`). `pades.js` dùng đúng các tên này dưới dạng import có tên.

### Kết quả spike

Cùng một kịch bản chạy trên Node 22.23.4 và Node 24.22.2, cho kết quả giống nhau.

| Ô | Kết quả |
|---|---|
| `pkijs` đọc CMS của forge | đạt: một `SignerInfo`, hai chứng thư, băm SHA-256 |
| `messageDigest` khớp SHA-256 vùng ký | đạt |
| RSA trên `SET` thuộc tính đã ký, bằng `node:crypto` | đạt |
| `SignedData.verify` trên CMS của `P12Signer` | **không đạt**: `Unable to find signer certificate` |
| `SignedData.verify` sau khi sửa tên nơi cấp | đạt; sửa một byte vùng ký thì báo `Message digest doesn't match` |
| `pkijs` mã hoá lại CMS | đạt: chứng thư và thuộc tính đã ký giữ nguyên từng byte |
| Tạo CRL bằng `pkijs`, ký bằng `node:crypto` | đạt (`sign()` của `pkijs` bất đồng bộ nên không dùng) |
| Kiểm chữ ký CRL | đạt bằng cả `pkijs` lẫn `node:crypto`; từ chối CA khác cùng tên |
| Đọc điểm phân phối CRL (2.5.29.31) | đạt qua `extensions[].parsedValue` |
| `pdfDoc.save()` mặc định | đạt, không cần `useObjectStreams: false`: từ điển chữ ký không nằm trong luồng đối tượng; tệp mẫu 9.550 byte, so với 10.023 byte khi tắt |
| Chữ ký chuỗi hai chứng thư trong vùng mặc định | đạt: 3.255 byte với CA RSA-4096 và đường dẫn CRL, giới hạn 4.096 byte |

**Lỗi của `P12Signer`:** `pkcs7.toAsn1` của forge mã hoá UTF-8 lần nữa trên tên đã ở dạng UTF-8, nên `VNeGov (mô phỏng)` trong `SignerInfo` thành `VNeGov (mÃ´ phá»ng)`. Mọi CA của cây chứng thư đều có tên tiếng Việt, nên lỗi xảy ra với mọi chữ ký. Đối chiếu bằng công cụ độc lập trên cùng một mẫu:

| Công cụ | Chưa sửa | Đã sửa |
|---|---|---|
| OpenSSL 3.0.13 `cms -verify` | `signer certificate not found` | `CMS Verification successful`; sửa một byte vùng ký: `content verify error` |
| Poppler `pdfsig` | `Unknown Validation Failure`, không đọc được tên người ký | `Signature is Valid`, `Certificate issuer is unknown`, `Total document signed` |

Khớp theo số sê-ri mà bỏ qua tên sẽ làm toàn bộ bảng kiểm thử xanh trong khi tệp phát ra vẫn sai với mọi trình đọc khác, nên không chọn cách đó.

**Vì sao so từng byte:** bảng kiểm thử có một ca đổi lần lượt từng byte của CMS. Chữ ký chỉ phủ thuộc tính đã ký và chứng thư, nên khi chỉ kiểm chữ ký và băm, 114 phép đổi một bit (mỗi byte thử hai bit) vẫn báo hợp lệ: phiên bản, mã thuật toán, độ dài, chữ hoa thường trong tên. Điều đó trái với ràng buộc "sửa một byte không được báo hợp lệ" của thiết kế. Ca này cũng phát hiện hai lỗi: `fromBER` của `asn1js` ném lỗi khi gặp thời gian hỏng, và `X509Certificate.publicKey` chỉ giải mã ở lần đọc đầu; cả hai đều được đưa vào cùng một chỗ bắt lỗi, để tệp hỏng cho kết quả `bi-sua` thay vì lỗi máy chủ.

### Giấy phép đã đọc

| Gói | Phiên bản | Giấy phép | Nguồn đã đọc |
|---|---|---|---|
| `@signpdf/signpdf`, `@signpdf/placeholder-pdf-lib`, `@signpdf/signer-p12`, `@signpdf/utils` | 4.0.0 | MIT | `package.json`, `npm view`, `LICENSE` ở kho gốc `vbuch/node-signpdf` (gói npm không kèm tệp này) |
| `pkijs` | 4.0.1 | BSD-3-Clause | `node_modules/pkijs/LICENSE`, `npm view` |
| `asn1js` | 4.0.0 | BSD-3-Clause | `node_modules/asn1js/LICENSE`, `npm view` |

`@signpdf/utils` được khai trực tiếp vì `pades.js` import hằng số từ gói này. Phụ thuộc bắc cầu thêm: `@noble/hashes` (MIT), `@peculiar/utils` (MIT), `bytestreamjs` (BSD-3-Clause).

## Phương án đã cân nhắc

- **`node-forge` để kiểm:** không làm được, nó không kiểm PKCS#7 và không có CRL.
- **Tự viết `Signer` hoàn toàn:** bỏ được PKCS#12 trung gian, nhưng phải tự giữ phần dựng CMS mà `P12Signer` đang làm đúng, trừ một trường. Sửa đúng trường đó sau khi ký là thay đổi nhỏ hơn. Nếu forge sửa lỗi ở bản sau, `CadesSigner` vẫn đúng và có thể bỏ.
- **Khớp người ký theo số sê-ri:** bị loại như đã nói ở trên.
- **OpenBao Transit:** người dùng đã chọn để ứng dụng giữ khoá ký (mục 3 của thiết kế).
- **Đường dự phòng forge cộng `node:crypto`:** không cần, vì `pkijs` đạt.

## Hệ quả

- `node-forge` chuyển từ công cụ kiểm thử thành phụ thuộc chạy thật, cùng `@signpdf/*`, `pkijs`, `asn1js`.
- `verifyPdf` không gọi mạng; danh sách thu hồi đến từ `revocationOf` do bên gọi truyền vào, và hàm này chỉ được gọi sau khi chuỗi đã lên tới gốc.

Giới hạn đã biết:

- Chữ ký là **chữ ký CAdES tách rời trong PDF** với `SubFilter ETSI.CAdES.detached`, nhưng không có ESS signing-certificate-v2 và không có dấu thời gian, nên chưa phải PAdES B-B đầy đủ.
- Gốc mô phỏng không nằm trong danh sách tin cậy của trình đọc PDF. Adobe Reader sẽ báo chưa xác minh được danh tính người ký; điều này chưa kiểm trên Adobe Reader, `pdfsig` cho kết quả tương ứng (`Certificate issuer is unknown`) trên tệp mẫu, nhưng không kiểm được chữ ký khi số sê-ri chứng thư có bit đầu bằng 1, kể cả CMS do OpenSSL viết; số sê-ri do OpenBao cấp có thể rơi vào trường hợp đó.
- `verifyPdf` coi CMS do phần mềm khác tạo, mà chuỗi về tới gốc của instance, là đã bị sửa, kể cả khi chữ ký đúng. CMS do phần mềm khác tạo mà chuỗi không về tới gốc thì được báo là ngoài gốc, chỉ khi chữ ký là RSA với SHA-256, có thuộc tính đã ký và chữ số hex viết thường; chữ hex viết hoa, SHA-384, khoá ECDSA hay CMS không có thuộc tính đã ký vẫn bị báo `bi-sua`. Muốn kiểm tệp ký bằng phần mềm khác thì phải nới phép so từng byte.
- Vì so từng byte, mọi thay đổi ở vỏ CMS mà `signPdf` viết (phiên bản, mã và tham số thuật toán, số và thứ tự chứng thư, dạng `sid`) phải đi kèm việc `verifyPdf` vẫn nhận dạng cũ. Thuộc tính đã ký thì không nằm trong điều kiện này: phép so dùng lại đúng thuộc tính đọc từ tệp, và chúng đã được chữ ký bảo vệ. Nếu không, giấy hợp lệ do instance chạy bản cũ ký sẽ bị instance chạy bản mới báo "Tài liệu đã bị sửa sau khi ký".
- Không có dấu thời gian đáng tin nên `signingTime` chỉ là lời khai của bên ký, và không phân biệt được ký trước hay sau thu hồi.
- `CadesSigner` phụ thuộc vào việc `pkijs` mã hoá lại CMS không đổi byte. Bảng kiểm thử bắt được ngay nếu một bản nâng cấp làm khác đi.
- Mọi CA trong cây đều có thể trỏ đường dẫn CRL của chứng thư nó cấp vào một địa chỉ nội bộ, và instance kiểm giấy sẽ gửi một yêu cầu GET mù tới đó: không theo chuyển hướng và không trả nội dung nhận được cho ai. Chấp nhận giới hạn này vì mục 10 của đặc tả đặt ranh giới ở chuỗi đã được xác nhận tới gốc.
