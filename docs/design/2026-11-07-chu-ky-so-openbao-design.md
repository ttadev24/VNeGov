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
# Thiết kế M03: Chữ ký số và OpenBao

Trạng thái: đã duyệt. Ngày 07/11/2026. Người làm: toilact (một mình), triển khai theo 4 PR nối tiếp (mục 14).

## 1. Ý định

Chữ ký số của VNeGov phải được **bên ngoài công nhận**, không chỉ hệ thống tự kiểm. M02 đã ký gói bằng khoá Ed25519 trần và ghim dấu vân tay: gói bị sửa đã bị từ chối, nhưng chỉ VNeGov hiểu chữ ký đó, và muốn tin tỉnh khác thì phải gõ tay dấu vân tay. M03 thay bằng **một cây chứng thư X.509 có gốc mô phỏng**, khoá nằm trong **OpenBao**, dùng chung cho hai việc: ký gói thủ tục và ký giấy kết quả PAdES.

Hai cảnh phải có trên sân khấu (người dùng chốt):

1. **Phần mềm của người khác công nhận.** Giấy kết quả mở bằng Foxit, Adobe Reader, Okular hoặc `pdfsig` hiện hai chữ ký: lãnh đạo phường và UBND phường, chuỗi lên tới "Gốc VNeGov (mô phỏng)". Sửa một chữ trong PDF, phần mềm báo chữ ký không còn hợp lệ.
2. **Kiểm chứng giữa tỉnh không cần cấu hình.** Giấy do phường Sài Gòn (TP.HCM) cấp, đem lên trang kiểm chứng của Đồng Nai: HỢP LỆ, ký bởi UBND phường Sài Gòn, TP.HCM. Đồng Nai chưa từng cấu hình gì về TP.HCM; nó chỉ tin chung một gốc.

Chạy được nhưng không lên sân khấu: gói bị sửa bị từ chối **kèm tên cơ quan đã ký** (tiêu chí xong của M03), thu hồi chứng thư, đường phụ dấu vân tay.

**Trung thực:** gốc tin cậy là **mô phỏng**, nói rõ trên giao diện, trong chứng thư và trên sân khấu. Triển khai thật chỉ thay bằng chứng thư của Ban Cơ yếu Chính phủ qua `.env`, không sửa mã (mục 11).

## 2. Mục tiêu, ngoài phạm vi, điều không được xảy ra

**Mục tiêu:** đủ 12 việc của M03 (phụ lục), theo 4 PR ở mục 14.

**Ngoài phạm vi:**

- Dấu thời gian TSA (PAdES B-T trở lên), LTV. Mức chữ ký là **PAdES B-B**; phần mềm đọc PDF sẽ ghi thời gian ký theo đồng hồ máy ký.
- OCSP. Thu hồi chỉ qua CRL.
- Bọc Postgres, Keycloak, Flowable để đọc bí mật từ OpenBao (mục 10).
- HSM thật, chứng thư thật của Ban Cơ yếu.
- Luồng ba vai (một cửa, công chức, lãnh đạo) thuộc module khác. M03 coi người duyệt hiện tại (`review_by`) là "lãnh đạo"; khi module ba vai về, chỉ đổi nguồn của tên người ký.

**Điều không được xảy ra:**

- Khoá riêng rời khỏi OpenBao (kể cả trong log, biến môi trường, tệp tạm). Ngoại lệ duy nhất: đường phụ Ed25519 cho nhà phát hành ngoài gốc, vốn không do ta giữ khoá.
- Một CA tỉnh bảo lãnh được cho tỉnh khác hay cho Bộ: chứng thư của CA TP.HCM ký gói mang `nha_phat_hanh: dong-nai` hoặc `quoc-gia` phải bị từ chối (mục 6.3).
- Bất kỳ chỗ nào trình bày gốc mô phỏng như gốc thật. Hình dấu trên PDF là dấu mô phỏng tự vẽ, có chữ "Mô phỏng", **không quốc huy**, không giống dấu thật của cơ quan nào.
- Cài từ máy sạch theo README (`./scripts/init-env.sh && docker compose up -d`) bị hỏng hoặc phải thêm bước tay (PoF mục 4).
- Giấy hay gói đã ký mà `verify` vẫn đạt sau khi sửa một byte.

## 3. Ràng buộc

- Mọi quy tắc của dự án trong `CONTRIBUTING.md` (header, `reuse lint`, image ghim tag bản vá, `COPYRIGHT.md` + README "Giấy phép" cùng thay đổi, ADR cho công nghệ mới, cấu hình chỉ từ `.env`).
- **Giấy phép OpenBao và thư viện PAdES phải kiểm từ tệp LICENSE gốc trước khi thêm** (ghi nhớ: OpenBao là MPL-2.0, OSI; dùng như một dịch vụ image riêng, không chép mã).
- Không sửa image bên thứ ba. OpenBao chạy bằng image chính thức, cấu hình qua tệp HCL trong repo và lệnh `bao` của chính image.
- Linux (amd64 và arm64/GX10) là mục tiêu; image OpenBao phải có `linux/arm64` (cập nhật bảng ADR 0011).
- Thuật toán khoá trong chuỗi: **ECDSA P-256, SHA-256** (Foxit/Adobe đọc tốt; Ed25519 trong PDF chưa được hỗ trợ đều).

## 4. Cây tin cậy

```
Gốc VNeGov (mô phỏng)                 OpenBao của quoc-gia, mount pki-root, 10 năm
 ├── Bộ Tư pháp (mô phỏng)            chứng thư lá do gốc cấp, ký gói lớp quốc gia, 2 năm
 ├── CA TP.HCM                        trung gian, OpenBao của hcm, mount pki-tinh, 5 năm
 │    ├── Sở Tư pháp TP.HCM           ký gói lớp tỉnh, 2 năm
 │    ├── UBND phường Sài Gòn …       ký giấy (chữ ký cơ quan), mỗi phường một khoá, 2 năm
 │    └── Nguyễn Văn X, Chủ tịch …    ký giấy (chữ ký người có thẩm quyền), mỗi người một khoá, 1 năm
 └── CA Đồng Nai                      như trên
```

- **Mỗi instance một OpenBao.** Gốc chỉ dùng lúc khởi tạo để ký CA tỉnh và chứng thư Bộ; ký hằng ngày không đi qua gốc, nên tắt quoc-gia ở Hồi 5 vẫn ký và kiểm được.
- **Khoá nằm trong engine `transit`** (`ecdsa-p256`), không bao giờ xuất ra. Chứng thư lá do engine `pki` của CA tương ứng ký từ CSR mà `transit` sinh (`POST /transit/keys/:name/csr`), rồi gắn lại vào khoá (`set-certificate`). Ký: app gửi băm SHA-256, `transit/sign` với `prehashed=true`, `marshaling_algorithm=asn1`.
- **Định danh trong chứng thư** (để kiểm phạm vi, mục 6.3): mỗi chứng thư mang một URI SAN:
  - gốc: không cần;
  - CA tỉnh: `urn:vnegov:tinh:<instance-id>`;
  - nhà phát hành gói: `urn:vnegov:nha-phat-hanh:<publisher-id>`;
  - UBND phường: `urn:vnegov:co-quan:<instance-id>:<ma-phuong>`;
  - người ký: `urn:vnegov:nguoi-ky:<instance-id>:<username>`.
  Subject có `CN` là tên hiển thị tiếng Việt (UTF8String), `O` là tỉnh, và chữ "(mô phỏng)" trong `CN` của gốc và CA.
- **Chứng thư lá cấp lười:** phường và người ký được cấp ở lần ký đầu tiên của họ (168 phường không cấp sẵn). Chứng thư hết hạn trong vòng 30 ngày thì cấp lại khoá mới ở lần ký kế tiếp.
- Chứng thư CA tỉnh mang `cRLDistributionPoints` trỏ tới CRL của CA cấp nó (mục 9).

## 5. OpenBao trong Tầng 1

- Dịch vụ `openbao` trong `docker-compose.yml` (và `compose.source.yml` cho quoc-gia), lưu dữ liệu bền trên volume, **không chạy chế độ dev**. Chỉ nghe trong mạng Docker; không mở cổng host trừ khi đặt biến cổng.
- **Khởi tạo và mở khoá:** một dịch vụ một lần `openbao-init` (dùng image OpenBao, như `app-migrate` dùng image pgvector) chạy idempotent: `init` nếu chưa, mở khoá bằng khoá lấy từ `.env`, bật `transit`, `pki-tinh` (hoặc `pki-root` ở quoc-gia), `kv`, AppRole, chính sách cho app. Unseal key và root token nằm trong `.env` do `init-env.sh` / `init-instance.sh` sinh. ADR ghi rõ: **đây là mô phỏng**, triển khai thật dùng auto-unseal bằng HSM/KMS và không giữ root token.
- **Một instance (README):** khi không có gốc ngoài, `openbao-init` tự dựng **cả gốc mô phỏng lẫn CA tỉnh** trong cùng OpenBao. Máy sạch chạy hai lệnh như cũ là có chữ ký PAdES hoạt động.
- **Nhiều instance, thứ tự khởi tạo:** `init-instance.sh quoc-gia` tự bật riêng `openbao` + `openbao-init` của quoc-gia (`up -d --wait`), đợi gốc dựng xong, đọc chứng thư gốc và tạo AppRole liên thông cho từng tỉnh rồi ghi vào `.env.<tỉnh>`. Vì vậy `TRUST_ROOTS` vẫn chỉ đến từ `.env`, và không có bước tay nào mới; `test-federation.sh` giữ thứ tự hiện tại.
- **Nhiều instance:** quoc-gia dựng `pki-root` và chứng thư Bộ. CA tỉnh: `openbao-init` của tỉnh sinh CSR trung gian, gửi tới OpenBao của quoc-gia qua mạng `vnegov-federation` bằng AppRole riêng của tỉnh, chỉ được gọi `pki-root/root/sign-intermediate` cho đúng tên và URI SAN của tỉnh đó (`role_id`/`secret_id` do `init-instance.sh` sinh, nằm trong `.env.<id>`), rồi nhập chứng thư về. Ẩn dụ: tỉnh nộp hồ sơ xin chứng thư cho Ban Cơ yếu. Hướng dẫn nhiều instance vẫn dựng quoc-gia trước.
- **Gốc tin cậy để kiểm** nằm trong `.env` (`TRUST_ROOTS`: danh sách chứng thư gốc, base64 DER, ngăn bằng dấu phẩy). `init-instance.sh` điền chứng thư gốc của quoc-gia vào `.env` của mọi tỉnh; một instance tự điền gốc của nó. Kiểm chỉ cần các chứng thư này, không cần gọi OpenBao.
- App nói chuyện với OpenBao qua một mô-đun mỏng `app/server/vault.js` (HTTP `fetch`, AppRole login, gia hạn token), không thêm thư viện client.

## 6. Ký và kiểm gói

### 6.1 Định dạng

Giữ `manifest.yaml` + `manifest.sig` của M02. Gói ký bằng chuỗi có thêm `manifest.chain.pem`: chứng thư người ký rồi các CA trung gian, **không kèm gốc**. `manifest.sig` khi có chuỗi là chữ ký ECDSA (DER, base64) trên đúng byte của `manifest.yaml`. Không có `manifest.chain.pem` thì là gói Ed25519 kiểu M02.

### 6.2 Hai đường tin cậy

| | Đường chính: chuỗi chứng thư | Đường phụ: dấu vân tay (M02) |
|---|---|---|
| Dành cho | Bộ, Sở các tỉnh có chứng thư từ gốc | Nhà phát hành ngoài gốc: trường, tổ chức, cộng đồng |
| Gói mang | `manifest.chain.pem` | chỉ `manifest.sig` Ed25519 |
| Tin khi | chuỗi lên tới một gốc trong `TRUST_ROOTS`, còn hạn, không bị thu hồi, đúng phạm vi | khoá có trong `api.trusted_publishers` |
| Thêm nguồn | chỉ dán URL; giao diện hiện tên cơ quan và chuỗi | đối chiếu dấu vân tay như M02 |

**Niềm tin nằm ở chữ ký, không ở đường đi** (như M02): gói có chuỗi hợp lệ, đúng phạm vi thì cài được dù đến từ nguồn nào hay tải lên từ USB, kể cả khi chưa thêm nguồn. Thêm nguồn chỉ cho instance biết chỗ tìm gói. `api.trusted_publishers` chỉ còn phục vụ đường phụ. `NATIONAL_PUBLIC_KEY` bị bỏ: Bộ được tin vì chứng thư do gốc cấp; `NATIONAL_SOURCE_URL` vẫn là nguồn mặc định.

Bước "verify" trong 7 bước cài tách thành hai nhánh; các bước khác, sổ ghi và rào chắn giữ nguyên. Công của M02 không bỏ.

### 6.3 Quy tắc kiểm đường chính

1. Dựng đường từ chứng thư người ký qua các trung gian trong gói tới một gốc trong `TRUST_ROOTS` (`node:crypto` `X509Certificate`: `checkIssued`, `verify`, `validFrom/validTo`). Trung gian phải có `basicConstraints CA:true`.
2. Chứng thư người ký có `keyUsage digitalSignature` và URI SAN `urn:vnegov:nha-phat-hanh:<id>` với `<id>` = `nha_phat_hanh` trong manifest.
3. **Phạm vi:** `<id>` = `quoc-gia` chỉ hợp lệ khi người ký do **gốc** cấp trực tiếp. Mọi `<id>` khác phải do CA tỉnh có URI SAN `urn:vnegov:tinh:<id>` cấp.
4. Không chứng thư nào trong đường bị thu hồi theo CRL đang có (mục 9).
5. Chữ ký ECDSA khớp với byte của manifest.

**Thông báo lỗi** (tiếng Việt, tên lấy từ `CN` của chứng thư):

- chữ ký sai, chuỗi đúng: *"Gói đã bị thay đổi sau khi Sở Tư pháp TP.HCM ký."*
- chuỗi không lên gốc: *"Chứng thư của «CN» không do gốc tin cậy nào của instance này cấp."*
- sai phạm vi: *"«CN» không có quyền phát hành gói của «id»."*
- hết hạn / thu hồi: *"Chứng thư của «CN» đã hết hạn ngày …"* / *"… đã bị thu hồi ngày …"*

Mọi lần từ chối vẫn ghi vào sổ `api.package_events` như M02.

### 6.4 Danh mục ký

`catalog.jsonld` được ký tách rời (`catalog.jsonld.sig` + chuỗi), đóng giới hạn đã biết của M02 (kẻ chen giữa giấu bản mới). Danh mục không ký vẫn đọc được nhưng giao diện ghi "danh mục chưa ký".

### 6.5 Ký ở đâu

- Xưởng xuất bản gói tỉnh: ký bằng khoá `nha-phat-hanh-<instance-id>` (Sở Tư pháp) trong OpenBao của instance.
- `nationalSource.js` ký gói quốc gia bằng khoá Bộ trong OpenBao của quoc-gia.
- `PACKAGE_SIGNING_SEED` bị bỏ. Không giữ tương thích với gói Ed25519 tự ký của M02 trong dữ liệu cũ: demo dựng từ volume trống; gói M02 của nhà phát hành ngoài gốc vẫn kiểm được qua đường phụ.

### 6.6 Quyết định thêm khi lên kế hoạch PR 2 (07/11/2026)

Người dùng chốt:

1. **Nhà phát hành ngoài gốc để demo và kiểm thử.** Sau khi bỏ `PACKAGE_SIGNING_SEED`, hệ thống không còn ai ký Ed25519. Lệnh `scripts/ky-goi-ngoai.sh` sinh khoá Ed25519 cục bộ (nằm ngoài repo, ngoài OpenBao, vì không phải khoá của ta), đóng gói và ký một thư mục thủ tục, rồi viết `catalog.jsonld` đã ký vào một thư mục tĩnh. Một container `nginx` (image chính thức, ghim tag) phục vụ thư mục đó trong `test-federation.sh`. `keyFromSeed` và `verifySignature` ở lại `package.js` để kiểm và để lệnh này dùng, không còn đọc biến môi trường.
2. **Tách không gian tên hai đường.** Mã nhà phát hành của đường phụ **bắt buộc** bắt đầu bằng `ngoai-`. Gói Ed25519 có mã khác bị từ chối: *"Mã «hcm» thuộc cây chứng thư; nhà phát hành ngoài gốc phải dùng mã bắt đầu bằng ngoai-."* Ngược lại, chứng thư mang `urn:vnegov:nha-phat-hanh:ngoai-…` bị từ chối ở đường chính. Nguồn quốc gia và mã của instance cũng chỉ đi đường chính.
3. **Chống phát lại danh mục.** Danh mục có `modified` (ISO 8601) nằm trong phần được ký. Người ký là instance phát danh mục (khoá Sở của nó; nguồn `ngoai-` ký bằng khoá Ed25519 của mình). Mỗi nguồn lưu `modified` của bản đã nhận; bản về sau cũ hơn bị bỏ, giữ bản đệm, `last_error` = *"Danh mục cũ hơn bản đã có (ký lúc …), có thể bị phát lại"*. Danh mục đã nhận cũ hơn **7 ngày** hiện cảnh báo vàng "Danh mục chưa được làm mới", không chặn cài (Hồi 5 vẫn chạy). Danh mục chưa ký vẫn đọc được, nhãn "danh mục chưa ký", không được chống phát lại.
4. **Danh tính gói theo manifest, Sở tự ký lại.** Gói được nhận diện bằng băm `manifest.yaml` (manifest đã khoá băm từng tệp), không còn bằng băm cả tệp `.tar.gz`. Cùng manifest khác chữ ký là cùng một gói: bản có chữ ký kiểm đạt và chứng thư lá còn hạn lâu hơn thay bản đang giữ. Khác manifest cùng mã và phiên bản vẫn là 409 như M02. Khi instance nhận chứng thư Sở mới (cấp lại lúc còn dưới 30 ngày, mục 4), nó ký lại mọi gói do chính nó phát hành, chỉ đổi `manifest.sig` và `manifest.chain.pem`; danh mục mang cả băm manifest lẫn băm tệp nên tỉnh khác lấy bản ký lại ở lần đồng bộ kế tiếp. Chứng thư hết hạn chỉ chặn lần cài mới; thủ tục đã cài vẫn chạy.
5. **Giao diện Kho** (chi tiết hoá mục 12):
   - Dòng gói ở thẻ Tìm thay chip "Nhà phát hành tin cậy" bằng một trong bốn: `✓ Ký bởi «CN»`; `✓ Ngoài gốc, tin bằng dấu vân tay`; `! Ngoài gốc, chưa tin cậy` (dẫn sang thẻ Nguồn); `✕ Chứng thư không hợp lệ` kèm lý do ngắn.
   - Hộp xác nhận cài/lấy về có khối "Chữ ký": ký bởi, chuỗi rút gọn "«lá» ← «CA» ← Gốc VNeGov (mô phỏng)", hạn chứng thư, nhãn "Gốc mô phỏng" luôn hiện.
   - Thẻ Đã cài: gói có chứng thư hết hạn hiện chip vàng "Chứng thư nhà phát hành đã hết hạn, gói vẫn chạy".
   - Thẻ Nguồn: mỗi nguồn ghi "Danh mục ký bởi «CN», lúc …", "Danh mục ký bằng khoá đã ghim, lúc …" (nguồn `ngoai-`, ký Ed25519) hoặc chip "Danh mục chưa ký", cảnh báo 7 ngày. Thêm nguồn có chuỗi hợp lệ: xem trước hiện tên cơ quan và chuỗi, nút Thêm không cần dấu vân tay; nguồn `ngoai-` giữ ô dấu vân tay của M02.
   - Xưởng, hộp xuất bản: dòng "Sẽ ký bằng: «CN», chứng thư đến …".
6. **Gói `ngoai-` đến qua mirror.** Mục gói `ngoai-` trong danh mục mang tên và khoá công khai Ed25519 của nhà phát hành đó. Chip `! Ngoài gốc, chưa tin cậy` có nút "Tin cậy nhà phát hành" mở đúng ô đối chiếu dấu vân tay của M02; khoá đã ghim thì không đổi được. Niềm tin vẫn đến từ dấu vân tay báo qua kênh khác, không từ mirror.

Người viết chọn (xem khi duyệt):

- Bỏ khoá ngoại `packages.publisher_id` và `package_sources.publisher_id` → `trusted_publishers`: nhà phát hành đường chính không có dòng ở bảng đó. `trusted_publishers` chỉ còn cho mã `ngoai-`.
- `packages` lưu thêm chuỗi chứng thư (PEM) và tóm tắt người ký (CN, chuỗi rút gọn, hạn) để giao diện đọc, không dựng lại chuỗi mỗi lần hiện.
- Danh mục mang sẵn chuỗi của từng gói để Kho hiện trạng thái trước khi tải; lúc cài vẫn kiểm lại từ đầu trên byte của gói.
- `NATIONAL_SOURCE_URL` vẫn được tự thêm lúc khởi động, chỉ nhận khi danh mục có chuỗi hợp lệ tới mã `quoc-gia` do gốc cấp trực tiếp.
- Ký đi qua `vault.js` nên `buildPackage` thành bất đồng bộ, nhận một "người ký" `{ sign(bytes) → Promise<sigB64>, chainPem }`; unit test dùng người ký giả bằng khoá `node:crypto`.
- Việc để lại từ PR 1 vào PR 2: lỗi `SyntaxError` khi login `vault.js`; race 403 đồng thời (chỉ xoá token nếu `token === used`); test login thiếu token / JSON hỏng; kiểm kết quả liên thông (`ca===true`, URI SAN `urn:vnegov:tinh:<id>`, khoá khớp CSR) trước `set-signed`; lỗi liên thông giữ `e.cause.code`; test chứng thư chưa hiệu lực và gốc hết hạn.
- **Hết hạn chặn gì:** kiểm hạn chứng thư chỉ khi một mã@phiên bản được tin lần đầu ở instance này (cài mới, lấy về, nâng cấp sang phiên bản mới, tải lên, thêm qua đồng bộ). Đọc lại gói đã giữ (quay về bản trước, `applyDue`, `rebase`, `lockedValuesOf`, `repair`) vẫn kiểm chữ ký, chuỗi và phạm vi nhưng bỏ qua hạn, để "thủ tục đã cài vẫn chạy" đúng nghĩa. `verify` nhận chế độ `{ checkExpiry }`.
- **Ký lại lan thế nào:** ticker hằng ngày (cùng chỗ `applyDue`) và lúc khởi động kiểm chứng thư Sở; còn dưới 30 ngày thì cấp lại rồi ký lại **mọi phiên bản** gói do instance phát hành. Khi `sources.refresh()` đọc danh mục, gói đang giữ có cùng băm manifest nhưng khác băm tệp và chứng thư lá còn hạn lâu hơn thì được tải về và thay, sau khi kiểm đạt.
- **Danh mục chưa ký:** thêm được chỉ bằng URL (nguồn chỉ là chỗ tìm gói; niềm tin nằm ở gói). Nguồn đã từng gửi danh mục ký thì về sau gửi danh mục chưa ký bị từ chối như phát lại (*"Nguồn này từng ký danh mục, bản chưa ký bị bỏ"*); cột `catalog_signed` trên `package_sources`.
- **Móc cho PR 4 (CRL):** PR 2 không ghi gì về thu hồi vào sổ; PR 4 thêm bước kiểm và định dạng `reason` của nó.
- Kiểm thử: unit dựng cây giả bằng `node:crypto` (cả CA tỉnh cấp sai phạm vi, trung gian không phải CA, hết hạn, không lên gốc, ký sai); `test-federation.sh` thêm kịch bản 13.4, 13.5 (khoá Sở hcm ký gói ghi `nha_phat_hanh: dong-nai`), 13.6 (qua `ky-goi-ngoai.sh` + nginx), phần gói của 13.7, cảnh ký lại và cảnh danh mục bị phát lại.

## 7. Giấy kết quả PAdES hai chữ ký

Theo Nghị định 30/2020/NĐ-CP: Điều 5 khoản 1 (văn bản điện tử ký số bởi người có thẩm quyền **và** ký số của cơ quan, tổ chức), Điều 14 khoản 3 (văn thư ký số của cơ quan), Phụ lục I (hình ảnh, vị trí).

- **Thứ tự:** `renderConfirmation` (đã có, `documents.js`) dựng PDF → **chữ ký 1: người có thẩm quyền** (chứng thư người duyệt) → **chữ ký 2: cơ quan** (chứng thư UBND phường), mỗi chữ ký là một lần cập nhật gia tăng nên chữ ký 1 vẫn hợp lệ sau chữ ký 2.
- **Định dạng:** CMS SignedData tách rời, `SubFilter /ETSI.CAdES.detached`, thuộc tính ký `signing-certificate-v2`, `content-type`, `message-digest`; kèm chuỗi chứng thư (không gốc) trong CMS. ECDSA P-256 qua `transit/sign`.
- **Hình ảnh (Phụ lục I):** chữ ký người: họ tên in nghiêng màu xanh, đặt giữa chức vụ và họ tên người ký. Chữ ký cơ quan: hình dấu mô phỏng màu đỏ (tròn, tên UBND phường, chữ "Mô phỏng", không quốc huy) đè khoảng 1/3 bên trái chữ ký người. Vẽ bằng `pdf-lib`, không dùng ảnh ngoài.
- **QR và sổ ghi giữ nguyên.** `pdf_sha256` trong sổ là băm của **tệp cuối cùng đã ký hai lần**.
- Tên và chức vụ người ký lấy từ Keycloak (người duyệt `review_by`). Chưa có chức vụ trong realm thì thêm thuộc tính người dùng `chuc_vu` vào realm mẫu.

### 7.1 Quyết định khi gộp với PR #11 (07/11/2026)

PR #11 (`feat/chu-ky-so`, ttadev24) làm đủ M03 theo hướng khác: khoá RSA do `pki/issue` cấp và nằm trong bộ nhớ app. Bản soát đầy đủ: so với thiết kế này, #11 phạm điều "khoá riêng rời khỏi OpenBao" và cho app quyền `pki/revoke` trên mọi serial. Người dùng chốt:

1. **Giữ nền của ta** (khoá trong `transit`, AppRole theo tỉnh, định dạng gói và danh mục của PR 2). PR #11 không merge; phần đáng giữ được chuyển sang PR 3 và PR 4, ký qua `transit`, ghi công ttadev24 trong mô tả PR và nội dung commit. ttadev24 đồng ý; toilact làm cả PR 3 và PR 4. Đóng #11 khi PR 4 vào `main`.
2. **Kiểm CMS theo chuẩn**, không đòi CMS giống hệt bản VNeGov tự dựng (bỏ `isOwnCms` của #11): chữ ký đạt khi có `signing-certificate-v2` khớp chứng thư người ký, `message-digest` khớp vùng ByteRange, chữ ký ECDSA hoặc RSA đúng, chuỗi lên `TRUST_ROOTS` và đúng quy tắc mục 8. Giấy ký bằng phần mềm khác dưới cùng gốc vẫn kiểm được.
3. **Thu hồi chỉ bằng script** `scripts/thu-hoi.sh <instance> <khoá|serial>` (thay tên `revoke-cert.sh` ở mục 9), dùng một AppRole riêng chỉ có quyền `revoke` trên mount của instance đó; app **không** có quyền thu hồi. Thẻ Chữ ký trên Kho chỉ hiện trạng thái và ngày thu hồi.
4. **"Kiểm tệp PDF" nhận tối đa 5 MB**, đọc từ `.env` `VERIFY_PDF_MAX_MB` (mặc định 5).
5. Thư viện: `@signpdf/*` (MIT) với một `Signer` tự viết dựng CMS bằng `pkijs` (BSD-3) và gọi `createSigner` qua `transit`; không dùng `node-forge` (có nhánh GPL-2.0). Chọn cách thêm chữ ký thứ hai (placeholder của `@signpdf` hay tự viết cập nhật gia tăng) bằng một bản thử kiểm với `pdfsig`.

## 8. Kiểm chứng giữa tỉnh

- Trang `/v/:id` (QR) giữ như cũ: tra sổ của chính instance.
- Thêm **"Kiểm tệp PDF"** trên trang kiểm chứng: người dùng thả tệp PDF, BFF của instance đang mở kiểm **chỉ bằng chữ ký**, không tra CSDL: tách từng chữ ký, kiểm toàn vẹn (ByteRange phủ toàn bộ tệp trừ chữ ký cuối nằm trong phần sau), kiểm chuỗi tới `TRUST_ROOTS`, CRL. Kết quả: danh sách người ký (tên, cơ quan, tỉnh, thời gian ký theo máy ký), trạng thái từng chữ ký, câu kết "HỢP LỆ / KHÔNG HỢP LỆ / CHƯA KIỂM ĐƯỢC THU HỒI". Đây là cảnh 2.
- **Quy tắc HỢP LỆ của giấy** (cùng tinh thần mục 6.3):
  1. Có đúng hai chữ ký: một chứng thư `nguoi-ky`, một chứng thư `co-quan`; chữ ký cơ quan đứng sau.
  2. Cả hai lên tới một gốc trong `TRUST_ROOTS`, do **cùng một** CA tỉnh cấp, và `<instance-id>` trong URI SAN của cả hai trùng với `urn:vnegov:tinh:<id>` của CA đó. CA Đồng Nai không "ký thay" được phường TP.HCM.
  3. Chữ ký cơ quan phủ toàn bộ tệp. Có phần cập nhật sau chữ ký cuối → KHÔNG HỢP LỆ, ghi "tệp đã bị thay đổi sau khi ký".
  4. Thiếu một chữ ký → KHÔNG HỢP LỆ, ghi rõ thiếu chữ ký nào.
- Nếu giấy do chính instance cấp, trang thêm kết quả tra sổ (thu hồi nghiệp vụ, hết hạn) như `/v/:id`.
- Route công khai, giới hạn kích thước (mặc định 5 MB) và tần suất như các route công khai khác. Mọi thứ từ tệp tải lên là dữ liệu không tin cậy.
- **Hướng dẫn kiểm bằng phần mềm ngoài** (cảnh 1): `docs/guides/kiem-chu-ky-pdf.md`, cách nhập chứng thư gốc mô phỏng vào Foxit, Adobe Reader, Okular và lệnh `pdfsig`. Gốc tải được tại `/pki/goc.crt` của mọi instance.

## 9. Hết hạn và thu hồi (P2, bản tối thiểu)

- Mỗi CA phát CRL qua OpenBao; app phục vụ lại ở `/pki/crl/<ca>.crl` để các instance khác tải qua mạng liên thông. Ở quoc-gia, `nationalSource.js` phục vụ `/pki/goc.crt`, CRL của gốc và ký gói bằng khoá Bộ qua `vault.js`; quoc-gia không có app hay sổ, nên thu hồi ở đó chỉ ghi ra log và đầu ra của script.
- **CRL của gốc được các tỉnh nhân bản:** mỗi tỉnh tải CRL gốc lúc khởi động và định kỳ, phục vụ lại như CRL của chính nó. CRL gốc có `nextUpdate` 30 ngày. Nhờ vậy tắt quoc-gia (tiêu chí 7) vẫn ra **HỢP LỆ**, không phải cảnh báo vàng, miễn bản nhân còn hạn.
- Bên kiểm tải CRL theo `cRLDistributionPoints`, lưu tạm theo `nextUpdate`. Không tải được thì kết quả là "chưa kiểm được thu hồi" (gói: vẫn cài kèm cảnh báo trong sổ; giấy: trang hiện cảnh báo vàng), không báo hỏng.
- Thao tác thu hồi: lệnh `scripts/revoke-cert.sh <instance> <serial|urn>` gọi OpenBao, ghi sự kiện vào sổ. Không cần giao diện.
- Không có TSA nên không chứng minh được thời điểm ký: chứng thư bị thu hồi thì **mọi** chữ ký của nó bị coi là không hợp lệ.

## 10. Bí mật hệ thống vào OpenBao

Người dùng chọn mức đầy đủ. Hiện app chỉ giữ một bí mật (`BFF_CLIENT_SECRET`); mật khẩu Flowable do APISIX gắn, còn SeaweedFS chưa bật xác thực (`shortcut` trong `app/server/platform.js`).

- **Bật xác thực S3 cho SeaweedFS:** cấu hình định danh S3 (khoá truy cập riêng cho app, quyền chỉ trên bucket của app) qua tệp cấu hình trong repo và biến môi trường, không sửa image. App ký mọi lệnh S3 bằng AWS SigV4, tự viết bằng `node:crypto` trong `platform.js` (không thêm SDK). Gỡ `shortcut` cũ.
- **Khoá S3 của app và `BFF_CLIENT_SECRET` nằm trong KV** (`kv/app`). App đọc lúc khởi động bằng AppRole (`role_id`, `secret_id` trong `.env`), không đọc các biến cũ nữa. `BFF_CLIENT_SECRET` vẫn ở `.env` cho Keycloak nhập realm, nhưng **không còn truyền vào container app**.
- Mật khẩu của chính Postgres, Keycloak, Flowable (và Basic auth APISIX gắn cho Flowable) vẫn từ `.env`: image bên thứ ba không đọc OpenBao; bọc lại là sửa image.
- `openbao-init` nạp giá trị vào KV ở lần đầu; ADR ghi rõ vấn đề "bí mật số 0" (AppRole secret vẫn ở `.env`) và cách làm thật (response wrapping, nền tảng cấp danh tính).

## 11. Thay gốc qua `.env`

- `TRUST_ROOTS` thay được bằng chứng thư gốc thật.
- `init-instance.sh <id> --goc-ngoai`: không xin quoc-gia ký mà in CSR của CA tỉnh ra tệp; quản trị viên ký ở nơi khác rồi đặt đường dẫn chứng thư vào `.env` (`PROVINCE_CA_CERT_FILE`); `openbao-init` nhập ở lần chạy sau. Mã không đổi.
- README "Giới hạn đã biết" và hướng dẫn ghi rõ: gốc mặc định là mô phỏng.

## 12. Giao diện

Theo `DESIGN.md` (token, trạng thái lỗi, focus, tiếng Việt).

- **Kho, thẻ chi tiết gói và hộp cài:** dòng "Ký bởi Sở Tư pháp TP.HCM", chuỗi rút gọn "Sở Tư pháp TP.HCM ← CA TP.HCM ← Gốc VNeGov (mô phỏng)", hạn chứng thư; gói đường phụ ghi "Nhà phát hành ngoài gốc, tin bằng dấu vân tay".
- **Thêm nguồn:** nguồn có chuỗi hợp lệ hiện tên cơ quan và chuỗi, nút Thêm không cần dấu vân tay; nguồn không chuỗi giữ luồng dấu vân tay M02.
- **Xưởng, xuất bản:** hộp ký hiện chứng thư sẽ dùng.
- **Trang kiểm chứng:** vùng thả "Kiểm tệp PDF", thẻ cho từng chữ ký, nhãn "Gốc mô phỏng" luôn hiện.

## 13. Tiêu chí nghiệm thu và kiểm thử

**Tiêu chí xong M03** (từ kế hoạch): gói bị sửa 1 byte bị từ chối với thông báo rõ; giấy ký PAdES kiểm được ở tỉnh khác. Cụ thể:

1. Máy sạch, một instance, README hai lệnh: cấp một giấy → `pdfsig` (poppler) báo hai chữ ký, cả hai "Signature is Valid", sau khi nạp gốc mô phỏng thì "Certificate is Trusted".
2. Sửa một byte trong phần nội dung của PDF đó → `pdfsig` báo chữ ký hỏng; "Kiểm tệp PDF" báo KHÔNG HỢP LỆ.
3. Ba instance: giấy phường Sài Gòn (hcm) thả vào trang kiểm của dong-nai → HỢP LỆ, đúng tên người ký và cơ quan, không cấu hình gì thêm.
4. Gói `hcm` sửa 1 byte, cài ở dong-nai → *"Gói đã bị thay đổi sau khi Sở Tư pháp TP.HCM ký."*, có dòng `tu-choi` trong sổ.
5. Gói ký bằng chứng thư CA TP.HCM nhưng ghi `nha_phat_hanh: dong-nai` → từ chối vì sai phạm vi.
6. Thêm nguồn hcm ở dong-nai chỉ bằng URL. Gói Ed25519 của nhà phát hành ngoài gốc vẫn cài được sau khi đối chiếu dấu vân tay.
7. Tắt quoc-gia: hcm vẫn ký giấy, ký gói; dong-nai vẫn cài gói hcm và kiểm giấy hcm.
8. Thu hồi chứng thư Sở Tư pháp TP.HCM → dong-nai từ chối gói của Sở đó với thông báo thu hồi; CRL không tải được → cảnh báo, không chặn.
9. Không còn `PACKAGE_SIGNING_SEED`; `docker inspect` container app không có `BFF_CLIENT_SECRET` hay khoá S3 (app lấy từ OpenBao); S3 không ký thì SeaweedFS trả 403; `grep` log không thấy khoá riêng.

**Kiểm thử:** unit cho dựng đường chứng thư, phạm vi, thông báo lỗi, ký/kiểm PAdES (dùng một OpenBao giả lập bằng khoá `node:crypto` trong test); `test-federation.sh` thêm các kịch bản 3–8; `smoke.sh` thêm kiểm OpenBao đã mở khoá; `e2e.sh` thêm kiểm giấy có hai chữ ký. CI cài `poppler-utils` để chạy `pdfsig` trong job platform (kiểm cảnh 1 tự động).

## 14. Thứ tự làm: 4 PR nối tiếp

| PR | Nhánh | Nội dung | Việc |
|---|---|---|---|
| 1 | `feat/openbao-pki` | ADR OpenBao, dịch vụ `openbao` + `openbao-init`, cây chứng thư (một instance và nhiều instance), `vault.js`, `/pki/goc.crt`, smoke | 1, 2, 3 |
| 2 | `feat/ky-goi-chung-thu` | Ký và kiểm gói theo chuỗi, hai đường tin cậy, phạm vi, danh mục ký, bỏ `PACKAGE_SIGNING_SEED`, giao diện Kho | 4, 5, 6 |
| 3 | `feat/giay-pades` | Chọn thư viện PAdES (kiểm LICENSE), hai chữ ký, hình ảnh Phụ lục I, "Kiểm tệp PDF", hướng dẫn phần mềm ngoài | 7, 8, 9 |
| 4 | `feat/bi-mat-goc-thu-hoi` | Xác thực S3 cho SeaweedFS, bí mật vào KV, thay gốc qua `.env`, CRL và thu hồi | 10, 11, 12 |

Mỗi PR: `npm test`, `reuse lint`, `smoke.sh`, `test-sql.sh`, `e2e.sh`, và từ PR 2 `test-federation.sh`; CHANGELOG `[Unreleased]`, COPYRIGHT.md, README cùng PR. Người dùng tự merge.

## 15. Phụ thuộc mới

- Image `openbao/openbao` (tag bản vá, có arm64) — dòng mới trong `COPYRIGHT.md`, README "Giấy phép", ADR 0011.
- Thư viện PAdES/CMS cho Node (PR 3): chỉ thêm nếu LICENSE gốc là OSI và tương thích Apache-2.0.
- `poppler-utils` chỉ trong CI (không vào image).

## 16. Quyết định của người viết, cần xem khi duyệt

- Gói có chuỗi hợp lệ cài được không cần thêm nguồn; bỏ `NATIONAL_PUBLIC_KEY` (mục 6.2).
- `init-instance.sh quoc-gia` tự bật OpenBao của quoc-gia để lấy gốc và cấp AppRole liên thông cho tỉnh (mục 5).
- Giấy hợp lệ khi đủ hai chữ ký cùng một CA tỉnh, đúng phạm vi, phủ toàn tệp (mục 8).
- Tỉnh nhân bản CRL của gốc, `nextUpdate` 30 ngày (mục 9).

- ECDSA P-256 cho mọi khoá trong chuỗi; Ed25519 chỉ còn ở đường phụ.
- Định danh và phạm vi bằng URI SAN `urn:vnegov:…` (mục 4, 6.3).
- PAdES B-B, không TSA, không LTV, không OCSP.
- OpenBao không dev mode, mở khoá bằng khoá trong `.env` (mô phỏng, ghi trong ADR).
- CA tỉnh xin ký qua mạng liên thông bằng AppRole giới hạn; chế độ `--goc-ngoai` cho gốc thật.
- Một instance tự dựng cả gốc mô phỏng lẫn CA tỉnh.
- Chứng thư lá cấp lười, tự cấp lại khi còn dưới 30 ngày.
- Danh mục được ký (đóng giới hạn M02).
- Không tương thích ngược với gói Ed25519 tự ký trong dữ liệu M02.
- Hình dấu mô phỏng tự vẽ, không quốc huy; chữ ký người là họ tên in nghiêng màu xanh.
- CRL không tải được: cảnh báo, không chặn. Chứng thư bị thu hồi: mọi chữ ký của nó bị coi là hỏng.
- Bí mật chuyển: khoá S3 (sau khi bật xác thực SeaweedFS, SigV4 tự viết) và `BFF_CLIENT_SECRET` của app; mật khẩu của image bên thứ ba ở lại `.env`.

## 17. Để người xây quyết

- Thư viện PAdES cụ thể và cách đặt chỗ chữ ký trong `pdf-lib`.
- Cơ chế mở khoá OpenBao cụ thể (seal tĩnh nếu phiên bản hỗ trợ, hoặc unseal key một phần), miễn là tự động và idempotent.
- Tên mount, tên khoá, chính sách OpenBao, thời hạn token.
- Lược đồ lưu tạm CRL và chứng thư đã cấp.
- Cách giả lập OpenBao trong unit test.

## Phụ lục: 12 việc của M03

1. Kiểm giấy phép OpenBao và viết ADR (P0) — PR 1
2. Thêm OpenBao vào Tầng 1 (P0) — PR 1
3. Dựng cây chứng thư mô phỏng (P0) — PR 1
4. Ký gói (P0) — PR 2
5. Kiểm gói trước khi cài (P0) — PR 2
6. Hiển thị kết quả kiểm chữ ký trên Kho (P1) — PR 2
7. Chọn thư viện ký PAdES cho Node (P0) — PR 3
8. Ký giấy kết quả PAdES (P0) — PR 3
9. Trang kiểm chứng hiện chữ ký và kiểm giữa tỉnh (P1) — PR 3
10. Xử lý chứng thư hết hạn và thu hồi (P2) — PR 4
11. Chuyển bí mật hệ thống vào OpenBao (P1) — PR 4
12. Cho phép thay gốc tin cậy qua `.env` (P1) — PR 4
