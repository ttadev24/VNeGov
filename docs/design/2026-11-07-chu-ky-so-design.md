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
# Thiết kế M03: Chữ ký số và OpenBao

Trạng thái: đã duyệt. Ngày 07/11/2026. Nhánh `feat/chu-ky-so`, tách từ `feat/goi-thu-tuc` (PR #5, M02).

## 1. Ý định

M02 đã ký gói bằng Ed25519 với khoá sinh từ `PACKAGE_SIGNING_SEED` trong `.env`, và tin cậy theo từng khoá được ghim. Cách đó chạy được nhưng chưa phải một chuỗi tin cậy: mỗi khoá đứng riêng, ai nắm được hạt khoá là ký được thay mọi nhà phát hành của instance, và giấy kết quả (PDF có QR và sổ chuỗi băm) chưa có chữ ký số nào.

M03 thay bằng **một chuỗi tin cậy chung** cho hai việc: ký gói thủ tục và ký giấy kết quả theo chuẩn PAdES. Cây chứng thư (mô phỏng) có gốc "Quốc gia", mỗi tỉnh một CA trung gian, người ký ở dưới. Kết quả cho người xem: giấy do phường Đồng Nai cấp, mở ở TP.HCM vẫn kiểm được là do đúng phường đó ký, chưa bị sửa và chuỗi lên tới gốc đã biết. Gói bị sửa một byte bị từ chối kèm thông báo rõ.

**Tiêu chí xong:** gói bị sửa một byte bị từ chối với thông báo rõ; giấy ký PAdES kiểm được ở tỉnh khác. Kịch bản nghiệm thu ở mục 12.

## 2. Mục tiêu, ngoài phạm vi, điều không được xảy ra

**Mục tiêu:** đủ 12 việc của M03 (danh sách ở phụ lục), với việc 10 (hết hạn, thu hồi) ở bản tối thiểu.

**Ngoài phạm vi:**

- CA thật: gốc tin cậy là **mô phỏng**. Triển khai thật thay bằng chứng thư của Ban Cơ yếu Chính phủ qua cấu hình (mục 9), không sửa mã. Nhập chứng thư người ký thật vào OpenBao: ngoài phạm vi, chỉ ghi cách làm tay.
- Dấu thời gian đáng tin (TSA), PAdES-LT/LTA, OCSP, HSM, xoay khoá có giao diện.
- OpenBao Transit (OpenBao giữ khoá và ký qua API): bạn đã chọn để ứng dụng giữ khoá. **Không được nói** rằng khoá ký không rời nơi lưu của nó, trên sân khấu hay trong tài liệu.
- Chuyển mọi bí mật hệ thống: chỉ bí mật của chính `app` (mục 8). Mật khẩu PostgreSQL, Keycloak, Flowable, APISIX phải có trước khi OpenBao chạy nên vẫn ở `.env`.
- Hiện chữ ký là "hợp lệ" trong Adobe Reader: gốc mô phỏng không nằm trong danh sách tin cậy của trình đọc, nên trình đọc sẽ báo chưa xác minh được danh tính người ký. Đây là hành vi đúng và phải được nêu trong tài liệu.

**Không được xảy ra:**

- Một gói hoặc giấy bị sửa dù một byte mà vẫn được báo hợp lệ.
- Một nguồn hay nhà phát hành tự xưng mã `quoc-gia` hoặc mã của instance khác mà được tin: danh tính nhà phát hành phải đến từ chứng thư, không từ trường tự khai.
- Nói quá: mọi màn hình hiển thị kết quả kiểm chữ ký phải ghi rõ "gốc tin cậy mô phỏng".
- Lệnh cài từ sạch trong README (`./scripts/init-env.sh && docker compose up -d`) đổi hoặc gãy. Một instance đơn lẻ phải tự dựng được cây chứng thư của chính nó.
- Tiêu chí 30 giây của M02 gãy: cài gói khi Nguồn quốc gia tắt vẫn phải chạy (mục 7).

## 3. Quyết định đã chốt và quyết định của người viết

**Bạn đã chọn:** (a) OpenBao cấp chứng thư, ứng dụng giữ khoá ký (đọc từ kho bí mật của OpenBao vào bộ nhớ, ký bằng RSA-2048 với `@signpdf` và `node-forge`); (b) việc 10 làm bản tối thiểu.

**Tôi tự chọn, cần bạn xem khi duyệt (cũng nằm ở mục 13):**

- Một OpenBao cho mỗi instance. Gốc "Quốc gia" nằm ở OpenBao của stack `quoc-gia`; mỗi tỉnh có CA trung gian do gốc ký qua một buổi "lễ cấp" bằng script. Instance đơn lẻ (cài sạch) tự cấp gốc của riêng nó, gắn nhãn "gốc tự cấp, mô phỏng".
- Tin cậy neo vào **gốc**, không vào từng khoá. Bước ghim dấu vân tay khi thêm nguồn (M02) bị bỏ, vì nguồn không còn quyết định ai được tin.
- Định dạng gói tăng lên `dinh_dang: 2`. Gói ký theo M02 (Ed25519) bị từ chối với thông báo "định dạng cũ, hãy ký lại". M02 chưa phát hành nên không cần tương thích ngược.
- Thuật toán chữ ký: RSA-2048 với SHA-256 cho cả gói lẫn PDF, để dùng chung một khoá và vì `node-forge` chỉ làm RSA. Chứng thư dùng X.509 v3.
- Người ký trên giấy là chứng thư của UBND phường nơi cấp, cấp theo yêu cầu cho từng phường khi lần đầu cấp giấy. Việc nối với "lãnh đạo ký duyệt" chờ M04 (ba vai) và nằm ngoài M03.

## 4. Cây chứng thư (mô phỏng)

```
VNeGov Gốc Quốc gia (mô phỏng)              RSA-4096, 10 năm, tự ký, pathlen 2
 ├── Bộ Tư pháp (quoc-gia)                  CA trung gian, 5 năm, pathlen 0
 │    └── người ký gói quốc gia            RSA-2048, 1 năm
 ├── Tỉnh <hcm>                             CA trung gian, 5 năm, pathlen 0
 │    ├── người ký gói tỉnh (Sở)            RSA-2048, 1 năm
 │    └── UBND <phường> (theo yêu cầu)      RSA-2048, 1 năm, ký giấy kết quả
 └── Tỉnh <dong-nai> …
```

Quy ước danh tính, nằm trong chủ thể (subject) của chứng thư và do OpenBao PKI cấp qua role cố định, không do người dùng nhập:

| Trường | Ví dụ | Dùng để |
|---|---|---|
| `O` | `VNeGov (mô phỏng)` | nhãn mô phỏng, luôn có |
| `OU` | `nha-phat-hanh:hcm` | khớp với `nha_phat_hanh` trong manifest |
| `OU` | `vai-tro:goi` hoặc `vai-tro:giay` | một chứng thư không ký được việc kia |
| `CN` | `Sở TP.HCM` hoặc `UBND Phường Sài Gòn` | hiển thị |
| `serialNumber` | `phuong:26740` | mã phường trên giấy |

Quy tắc kiểm chuỗi, thực hiện trong mã (không phụ thuộc trình đọc):

1. Mỗi chứng thư chưa hết hạn, chưa thu hồi, được ký bởi chứng thư ngay trên nó; chuỗi tối đa 3 tầng dưới gốc; mọi chứng thư ở giữa có `CA:TRUE`.
2. Đỉnh chuỗi phải bằng gốc đã cấu hình (mục 9), so từng byte.
3. Gói lớp `quoc-gia` phải có chuỗi đi qua CA `quoc-gia`; gói lớp `tinh` phải đi qua CA tỉnh có `OU nha-phat-hanh` bằng `nha_phat_hanh` của manifest. Nhờ vậy một tỉnh không ký được gói "quốc gia" và không ký thay tỉnh khác.
4. Chứng thư người ký có `vai-tro:goi` cho gói, `vai-tro:giay` cho giấy.

## 5. OpenBao trong Tầng 1

- Dịch vụ mới `openbao` trong `docker-compose.yml`, image `openbao/openbao` ghim tag (bản mới nhất 2.7.2, kiểm digest lúc thêm). Giấy phép **MPL-2.0**, đã đọc từ tệp `LICENSE` gốc; dùng như dịch vụ chạy từ image chính thức, không chép mã, nên hợp với Apache-2.0. ADR 0014 ghi rõ điều này.
- Lưu trữ tệp trên volume; tự mở khoá bằng khoá tĩnh (`seal "static"`) lấy từ `.env` (`OPENBAO_SEAL_KEY`, do `init-env.sh` sinh), nên khởi động lại không cần ai nhập khoá. Đây là đơn giản hoá cho demo, ghi trong giới hạn.
- Một container khởi tạo chạy một lần và chạy lại được: khởi tạo nếu chưa, bật các engine, tạo role và chính sách, dựng cây chứng thư của instance (mục 6), ghi token riêng cho `app` vào volume dùng chung. Token của `app` chỉ có quyền: đọc khoá ký của chính instance, cấp chứng thư theo hai role, đọc CRL; không có quyền quản trị.
- Engine: `pki` (CA trung gian của instance), `pki-root` (chỉ ở stack có gốc), `kv` v2 (khoá và chứng thư người ký, bí mật của `app`).
- Nhãn tài nguyên: một OpenBao nhẹ (khoảng 100 MB bộ nhớ); stack `hcm`, `dong-nai`, `quoc-gia` mỗi nơi một cái.

## 6. Dựng cây chứng thư

Hai chế độ, cùng một script khởi tạo:

- **Đơn lẻ** (mặc định, cài sạch): OpenBao của instance tự tạo gốc và CA trung gian của mình, cấp người ký gói. Gốc ghi nhãn "tự cấp, mô phỏng". Instance tự tin cậy gốc đó. Đủ cho README.
- **Liên thông**: stack `quoc-gia` giữ gốc và CA Bộ Tư pháp. Mỗi tỉnh chạy `scripts/pki-ceremony.sh <id>` một lần sau khi stack của nó khởi động: lấy yêu cầu ký (CSR) của CA tỉnh từ OpenBao tỉnh, đưa cho gốc ký, nạp chứng thư trả về. Lễ cấp dùng token gốc trong `.env.quoc-gia`, chỉ dành cho môi trường thử; ghi rõ là mô phỏng nghi thức cấp của Ban Cơ yếu. `scripts/init-instance.sh` gọi lễ cấp và ghi `NATIONAL_ROOT_CERT_FILE` vào `.env.<id>`.

Chứng thư người ký gói của tỉnh được cấp **một lần**, lưu cùng khoá trong `kv`, và chỉ cấp lại khi gần hết hạn (còn dưới 30 ngày): cấp mới ở mỗi lần khởi động sẽ đổi byte của mọi gói đã ký và làm `isHeld` của M02 từ chối với 409. Vì vậy Nguồn quốc gia cũng giữ các gói đã dựng trong `kv` và chỉ dựng gói còn thiếu. Chứng thư UBND phường được cấp lần đầu phường đó cấp giấy, lưu cùng khoá trong `kv`, đọc lại cho các lần sau.

**Thứ tự khởi động ở chế độ liên thông (quyết định của người viết).** Tệp `.env.<id>` chỉ ghi `PKI_MODE=gốc|tỉnh|đơn` và đường dẫn; không có gì chạy khi `init-instance.sh` ghi tệp. Trình tự do script chạy stack (kể cả `test-federation.sh`) thực hiện:

1. Dựng stack `quoc-gia`: OpenBao khởi tạo, tạo gốc và CA Bộ Tư pháp, ghi chứng thư gốc vào volume `pki-public` của nó.
2. Với mỗi tỉnh: bật `openbao`; container khởi tạo ở chế độ `tỉnh` sinh khoá CA và CSR rồi **chờ có giới hạn thời gian** (mặc định 5 phút) tệp chuỗi CA trong volume dùng chung, nếu hết giờ thì thoát lỗi kèm câu hướng dẫn chạy lễ cấp; `app` phụ thuộc container này nên chưa khởi động.
3. `scripts/pki-ceremony.sh <id>` đọc CSR từ volume của tỉnh (bằng `docker compose exec`/`cp`), lấy token gốc từ volume của stack `quoc-gia` (chỉ môi trường thử, nhãn mô phỏng), ký, rồi ghi chuỗi CA và chứng thư gốc vào volume dùng chung của tỉnh. Chế độ `app` đọc gốc từ `/pki/root.pem` trong volume này khi `NATIONAL_ROOT_CERT_FILE` không đặt.
4. Container khởi tạo của tỉnh thấy chuỗi CA thì nạp, cấp người ký gói và thoát thành công; `app` khởi động.

Chế độ `đơn` bỏ bước 1 đến 3 và chạy thẳng bước 4 với gốc tự cấp. Token gốc của OpenBao do `operator init` thủ công được lưu trong volume của chính stack đó, không bao giờ vào `.env` hay Git.

## 7. Ký và kiểm gói (việc 4, 5)

Gói `dinh_dang: 2` có thêm `manifest.chain.pem` (người ký và các CA giữa, không có gốc). `manifest.sig` ký RSA-2048 SHA-256 trên đúng các byte của `manifest.yaml`, như M02.

`readPackage` giữ nguyên kiểm băm từng tệp. `verifySignature` đổi chữ ký hàm: nhận gốc tin cậy thay vì khoá công khai, kiểm chuỗi theo mục 4, rồi kiểm chữ ký bằng khoá người ký. Thông báo lỗi phân biệt, mỗi loại một câu tiếng Việt cụ thể:

| Tình huống | Thông báo (ý) |
|---|---|
| sửa tệp trong gói | "Tệp X đã bị sửa: băm không khớp manifest" (đã có) |
| sửa manifest hoặc chữ ký | "Chữ ký không hợp lệ: gói đã bị thay đổi sau khi <nhà phát hành> ký" |
| chuỗi không lên tới gốc | "Chứng thư của <nhà phát hành> không thuộc gốc tin cậy (mô phỏng) của instance này" |
| chứng thư hết hạn, đã thu hồi | "Chứng thư của <nhà phát hành> đã hết hạn / đã bị thu hồi" |
| nhà phát hành không khớp chứng thư | "Gói tự nhận là <A> nhưng được ký bởi <B>" |
| gói định dạng 1 | "Gói theo định dạng cũ, hãy ký lại bằng chứng thư mới" |

**Nguồn quốc gia tắt vẫn cài được:** gói TP.HCM và gói lớp quốc gia vẫn được giữ và phát lại bởi các instance như ở M02; chuỗi chứng thư đi kèm gói, gốc nằm trong cấu hình cục bộ nên không cần gọi tới Nguồn quốc gia. Kiểm thu hồi dùng CRL đã đệm lần gần nhất (mục 10), không gọi mạng lúc cài.

`trusted_publishers` đổi vai thành sổ ghi các nhà phát hành đã từng thấy (tên, dấu vân tay chứng thư) để hiển thị; quyết định tin không dựa vào bảng này nữa, các khoá ngoại từ `package_sources` và `packages` tới bảng này bị bỏ trong migration `007`, và `KEY_CHANGED` của `refresh` biến mất. **Nguồn là đường vận chuyển không được tin**: danh mục vẫn tự khai mã nhà phát hành nhưng nhãn đó không dùng để tin ai; một nguồn tự xưng `quoc-gia` chỉ phát được gói mà gói đó phải qua kiểm chuỗi như mọi gói khác. Thêm nguồn chỉ cần địa chỉ; hai bước ghim dấu vân tay trên thẻ Nguồn bị bỏ, kéo theo bỏ lỗi mạo danh `quoc-gia` đã vá ở M02 (nay không còn khoá ghim để mạo danh). Danh mục chưa được ký là giới hạn đã nêu từ M02, vẫn giữ.

**Thời điểm kiểm hạn và thu hồi (quyết định của người viết):** cài mới và lấy về kiểm hạn của chuỗi và thu hồi so với **bây giờ**. Đọc lại gói đã giữ (quay lại, ghép lớp nền, so sánh) kiểm lại chữ ký và chuỗi nhưng **không** kiểm lại hạn và thu hồi, nên người ký hết hạn không làm gói đã nhận hợp lệ thành không dùng được; thẻ Đã cài hiện cảnh báo "chứng thư người ký đã hết hạn / bị thu hồi sau khi nhận" nếu có.

## 8. Bí mật hệ thống (việc 11)

Phạm vi: các bí mật mà chỉ `app` đọc. Khi khởi tạo, OpenBao nhận `BFF_CLIENT_SECRET` từ `.env` vào `kv`; `app` đọc từ OpenBao lúc khởi động, và nếu OpenBao chưa sẵn sàng thì chờ có giới hạn rồi dừng với thông báo rõ (không lùi về `.env` âm thầm). `.env` vẫn là nơi sinh giá trị ban đầu vì Keycloak cũng cần cùng giá trị khi nhập realm. Danh sách chính xác của những bí mật chuyển vào, và những bí mật ở lại `.env` cùng lý do, ghi trong ADR và README.

## 9. Thay gốc tin cậy qua cấu hình (việc 12)

`NATIONAL_ROOT_CERT_FILE` (đường dẫn trong container tới tệp PEM) hoặc `NATIONAL_ROOT_CERT` (nội dung PEM) xác định gốc mà instance tin. Không đặt: dùng gốc do khởi tạo ở mục 6 sinh. `app` đọc lúc khởi động và từ chối khởi động nếu tệp không phải một chứng thư gốc hợp lệ. Thay gốc thật = đổi biến này và cấp lại chuỗi người ký từ gốc đó; không sửa mã. Cần một tài liệu ngắn mô tả các bước tay (ngoài phạm vi tự động hoá).

## 10. Hết hạn và thu hồi, bản tối thiểu (việc 10)

- Mỗi CA phát CRL qua OpenBao; chứng thư mang đường dẫn CRL của CA đã cấp. Mỗi instance phát công khai `/pki/<ca>/crl` và `/pki/<ca>/ca.pem` (chuyển tiếp từ OpenBao, có đệm).
- Kiểm tra thu hồi: CRL chỉ được tải từ đường dẫn nằm trong chứng thư **đã được chuỗi tới gốc xác nhận**, tránh SSRF từ tệp PDF do người ngoài gửi; bản tải về được kiểm chữ ký của CA phát; đệm có thời hạn (mặc định 24 giờ). Không tải được và không có bản đệm: kết quả là "chưa kiểm được thu hồi" (cảnh báo, không phải xanh), không phải "hợp lệ".
- Cài gói không gọi mạng để kiểm thu hồi (dùng bản đệm làm mới theo nhịp làm mới nguồn), để không phá tiêu chí 30 giây. **Không có bản đệm cho một CA trong chuỗi: gói vẫn được nhận**, sự kiện ghi nhận và thẻ Đã cài hiện "chưa kiểm được thu hồi". Đây là chọn lựa mở (fail-open) có ý thức, vì đóng (fail-closed) làm hỏng kịch bản Hồi 5 khi Nguồn quốc gia tắt; ghi trong giới hạn của ADR.
- Ai phát CRL: dịch vụ `source` của stack `quoc-gia` phát thêm `/pki/root/crl` và `/pki/quoc-gia/crl`; mỗi instance phát CRL của CA tỉnh của nó. Địa chỉ trong chứng thư là `PKI_BASE_URL` của nơi cấp (mặc định `PUBLIC_URL`; ở liên thông đặt bí danh trong mạng `vnegov-federation`, ví dụ `http://app-dong-nai:8000`), vì địa chỉ này bị cố định vào chứng thư nên chọn sai là phải dựng lại cây; kịch bản nghiệm thu làm mới đệm CRL **trước** khi tắt Nguồn quốc gia.
- Thao tác thu hồi một chứng thư người ký cho demo: `scripts/pki-revoke.sh <id> <serial>` và nút cho vai `designer` ở trang quản lý chữ ký trên Kho (hiển thị người ký, hạn, trạng thái). Giấy đã ký trước khi thu hồi hiển thị "chứng thư đã bị thu hồi" khi kiểm lại, kèm thời điểm thu hồi; mốc ký không có dấu thời gian đáng tin nên **không** phân biệt "ký trước hay sau thu hồi" (giới hạn đã biết).
- Chứng thư hết hạn: hiển thị "hết hạn lúc <ngày>" và coi là cảnh báo cho giấy, từ chối cho gói.

## 11. Ký giấy kết quả PAdES và kiểm chứng (việc 7, 8, 9)

**Chọn thư viện (việc 7):** ứng viên đã kiểm giấy phép từ npm: `@signpdf/signpdf`, `@signpdf/placeholder-pdf-lib`, `@signpdf/signer-p12` (MIT), `node-forge` (BSD-3-Clause hoặc GPL-2.0; chọn BSD-3-Clause), `pkijs` và `asn1js` (BSD-3-Clause). Việc 7 là một spike ngắn có kết luận ghi vào ADR 0015: ký bằng `@signpdf` trên khoá RSA đọc từ OpenBao, và chọn thư viện kiểm chữ ký. Kiểm chữ ký CMS bằng `pkijs` hay `node-forge` do spike quyết định, điều kiện là kiểm đủ: băm vùng ký khớp, chữ ký CMS đúng, chuỗi theo mục 4, và phát hiện sửa sau ký. Mỗi thư viện thêm vào ghi `COPYRIGHT.md` và README cùng đợt.

**Ký (việc 8):** `issue()` trong `app/server/issuing.js` dựng PDF như hiện nay, **ký bằng chứng thư UBND phường**, rồi lưu bản đã ký. `pdf_sha256` trong sổ là băm của **bản đã ký**, nên sổ chuỗi băm niêm cả chữ ký. QR và dòng "BẢN DEMO" giữ nguyên; thêm khối chữ ký nhìn thấy (tên người ký, "gốc tin cậy mô phỏng", thời điểm ký). Lỗi ký (OpenBao không sẵn sàng) làm bước cấp giấy báo lỗi hệ thống theo cơ chế `workerError` đang có, không cấp giấy không ký.

**Kiểm chứng (việc 9):**

- Trang `/v/<mã>` (đã có) thêm khối "Chữ ký số" cho giấy do instance này cấp: người ký, phường, tỉnh, chuỗi, hạn, trạng thái thu hồi, kèm nhãn mô phỏng.
- **Kiểm tệp PDF bất kỳ (kiểm giữa tỉnh):** `POST /public/verify-pdf` nhận PDF (tối đa 10 MB, giới hạn tốc độ) và trả: chữ ký toàn vẹn hay không, người ký, chuỗi, trạng thái thời hạn và thu hồi, và "có trong sổ của instance này hay không" (tra theo băm). Trang `/v` có ô kéo thả tệp. Một instance kiểm được giấy của tỉnh khác chỉ nhờ cùng gốc tin cậy; không gọi tới instance cấp giấy, trừ việc tải CRL theo mục 10.
- Chỉ trả họ tên viết tắt như trang `/v` hiện nay; kết quả không lộ nội dung giấy ngoài những gì chữ ký cần.
- **Hai trạng thái, hai chỗ hiển thị:** "Tình trạng giấy" lấy từ sổ (hợp lệ, hết hạn, đã thu hồi giấy) và là trạng thái pháp lý của giấy; "Chữ ký" là toàn vẹn cộng chuỗi cộng thu hồi chứng thư. Kết quả tổng hợp lấy mức xấu nhất. Thu hồi chứng thư của một phường làm **mọi** giấy phường đó đã ký hiện "chứng thư đã bị thu hồi": đúng ngữ nghĩa PKI và đúng kịch bản demo, nhưng do không có dấu thời gian đáng tin nên không phân biệt giấy ký trước hay sau thu hồi (giới hạn đã nêu). Thu hồi từng giấy vẫn đi qua sổ như hiện nay và không đụng tới chữ ký.

## 12. Kịch bản nghiệm thu (cũng là bài kiểm thử liên thông)

Mở rộng `scripts/test-federation.sh`, ba stack như M02, thêm:

1. Sửa một byte trong `manifest.yaml` của gói TP.HCM, tải lên Đồng Nai: bị từ chối với câu "Chữ ký không hợp lệ: gói đã bị thay đổi sau khi Sở TP.HCM ký"; `api.services` không đổi; sổ có sự kiện `tu-choi`.
2. Gói có chuỗi hợp lệ nhưng từ một gốc khác (dựng bằng một OpenBao thử): bị từ chối "không thuộc gốc tin cậy".
3. Đồng Nai cài thủ tục có cấp giấy (`1.004873`, do TP.HCM xuất bản thành gói tỉnh), người dân Đồng Nai nộp, cán bộ Đồng Nai duyệt, giấy được cấp và **ký bởi UBND phường Đồng Nai**.
4. Tải PDF từ Đồng Nai, đưa vào `POST /public/verify-pdf` của **TP.HCM**: hợp lệ, người ký là phường Đồng Nai, chuỗi lên gốc, nhãn mô phỏng, "không có trong sổ của instance này".
5. Sửa một byte trong PDF rồi kiểm lại ở TP.HCM: "tài liệu đã bị sửa sau khi ký".
6. Thu hồi chứng thư phường đó; kiểm lại ở TP.HCM (sau khi làm mới đệm CRL): "chứng thư đã bị thu hồi".
7. Tắt Nguồn quốc gia: cài gói vẫn dưới 30 giây (tiêu chí M02 còn nguyên).
8. Cài sạch một instance bằng lệnh README, không nguồn nào: `smoke.sh`, `test-sql.sh`, `e2e.sh` xanh, và giấy cấp ra có chữ ký hợp lệ với gốc tự cấp.

## 13. Các quyết định của người viết, cần xem khi duyệt

- Một OpenBao mỗi instance; gốc ở stack `quoc-gia`; lễ cấp bằng script; cài sạch tự cấp gốc.
- Tin cậy neo vào gốc; bỏ bước ghim dấu vân tay khi thêm nguồn; `dinh_dang: 2` không tương thích ngược.
- RSA-2048/SHA-256 cho gói và PDF; gốc RSA-4096.
- Quy ước chủ thể chứng thư với `OU nha-phat-hanh:…` và `OU vai-tro:…`; luật chuỗi theo lớp gói.
- Một chứng thư cho mỗi phường, cấp theo yêu cầu; chưa có "lãnh đạo ký" (M04).
- Mở khoá OpenBao bằng khoá tĩnh trong `.env`; token riêng của `app` chỉ có quyền hẹp.
- Việc 11 chỉ gồm bí mật của `app`; `BFF_CLIENT_SECRET` là ứng viên đầu tiên.
- Thu hồi: không gọi mạng khi cài gói; không tải được CRL cho giấy thì báo "chưa kiểm được", không xanh.
- Ký vào PDF bằng khối chữ ký nhìn thấy và `pdf_sha256` là băm bản đã ký.
- Kiểm tệp PDF công khai, không đăng nhập, có giới hạn tốc độ.
- Thứ tự khởi động liên thông bằng lễ cấp có chờ giới hạn (mục 6); chứng thư người ký cấp một lần và Nguồn quốc gia giữ gói đã dựng.
- Hạn và thu hồi chỉ kiểm lúc nhận gói; đọc lại gói đã giữ không kiểm lại.
- Không có bản đệm CRL thì gói vẫn được nhận kèm cảnh báo (fail-open có ý thức); với giấy thì không bao giờ báo xanh khi chưa kiểm được.
- Danh mục nguồn không còn mang khoá để tin; nguồn là đường vận chuyển không được tin; bỏ khoá ngoại tới `trusted_publishers`.
- Thu hồi chứng thư phường làm mọi giấy phường đó hiện "chứng thư đã bị thu hồi"; trạng thái giấy (sổ) và trạng thái chữ ký hiện riêng.

## 14. Thứ tự làm và nếu trễ

1. **OpenBao chạy và dựng cây chứng thư** (việc 1, 2, 3): ADR 0014, dịch vụ, khởi tạo, hai chế độ. Làm **đầu tiên**: không có nó thì không có gì ký được. Kiểm bằng cài sạch và bằng ba stack.
2. **Ký và kiểm gói** (việc 4, 5, 12): thay Ed25519 bằng chuỗi chứng thư; gói định dạng 2; gốc cấu hình qua `.env`; bỏ ghim khoá ở thẻ Nguồn.
3. **PAdES** (việc 7, 8, 9): spike thư viện, ký ở `issuing.js`, kiểm tệp PDF và trang `/v`.
4. **Hiển thị trên Kho** (việc 6) và **bí mật vào OpenBao** (việc 11).
5. **Hết hạn và thu hồi** (việc 10).
6. Nghiệm thu: mở rộng `test-federation.sh`, tài liệu (ADR 0014, 0015, README, `docs/architecture.md`, CHANGELOG).

Cắt khi trễ: việc 10, rồi 11, rồi phần quản lý chữ ký của việc 6. Không cắt: 1 đến 5, 7 đến 9, 12.

## 15. Phụ thuộc mới

- Dịch vụ: OpenBao 2.7.2 (MPL-2.0). `COPYRIGHT.md`, README mục "Giấy phép" và ADR 0014 cùng đợt.
- npm: `@signpdf/signpdf`, `@signpdf/placeholder-pdf-lib`, `@signpdf/signer-p12` (MIT), `node-forge` (BSD-3-Clause), và `pkijs`/`asn1js` nếu spike chọn (BSD-3-Clause). Kiểm lại giấy phép từ LICENSE của từng gói lúc thêm.
- Không thêm thư viện X.509 riêng cho gói: `node:crypto` (`X509Certificate`) đủ để kiểm chuỗi.

## 16. Để người xây quyết

Tên trường và OID cụ thể trong chứng thư; cấu hình role và chính sách OpenBao; ngôn ngữ của container khởi tạo; cách đệm CRL; hình dạng khối chữ ký nhìn thấy trong PDF; chữ trên các thẻ Kho.

## Phụ lục: 12 việc của M03

| Số | Việc | Ưu tiên | Lát (mục 14) |
|---|---|---|---|
| 1 | Kiểm giấy phép OpenBao và viết ADR | P0 | 1 |
| 2 | Thêm OpenBao vào Tầng 1 | P0 | 1 |
| 3 | Dựng cây chứng thư mô phỏng | P0 | 1 |
| 4 | Ký gói | P0 | 2 |
| 5 | Kiểm gói trước khi cài | P0 | 2 |
| 6 | Hiển thị kết quả kiểm chữ ký trên Kho | P1 | 4 |
| 7 | Chọn thư viện ký PAdES cho Node | P0 | 3 |
| 8 | Ký giấy kết quả PAdES | P0 | 3 |
| 9 | Trang kiểm chứng hiện chữ ký và kiểm giữa tỉnh | P1 | 3 |
| 10 | Xử lý chứng thư hết hạn và thu hồi | P2 | 5 |
| 11 | Chuyển bí mật hệ thống vào OpenBao | P1 | 4 |
| 12 | Cho phép thay gốc tin cậy qua `.env` | P1 | 2 |
