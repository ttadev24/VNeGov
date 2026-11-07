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
# ADR 0014: OpenBao giữ bí mật và cây chứng thư mô phỏng

Trạng thái: chấp nhận

## Bối cảnh

M03 thay khoá Ed25519 trong `.env` (ADR 0013) bằng chứng thư số, nên hệ thống cần một nơi sinh và giữ khoá CA, cấp và thu hồi chứng thư, phát CRL, và giữ các bí mật dùng khi chạy. Bốn ràng buộc:

- Thiết kế coi mỗi tỉnh là một hệ thống độc lập, nên không có dịch vụ PKI dùng chung giữa các tỉnh.
- Lệnh cài từ sạch của README không được đổi: `./scripts/init-env.sh && docker compose up -d` phải tự dựng được một instance, không có bước thủ công.
- Container khởi tạo chạy lại mỗi lần `up`, nên mọi bước phải ra cùng một kết quả khi chạy lại.
- Thành phần mới phải có giấy phép OSI, hợp với Apache-2.0, và là image chính thức ghim phiên bản.

Thiết kế đầy đủ: mục 5, 6 của `docs/design/2026-11-07-chu-ky-so-design.md`.

## Quyết định

- **OpenBao 2.7.2, mỗi instance một bản:** dịch vụ `openbao` trong Tầng 1, không mở cổng ra máy, chỉ các dịch vụ trong mạng của stack gọi được. Image ghim theo digest. Thư mục cấu hình là `/openbao/config`; lệnh mặc định của image là `server -dev` nên phải đặt `command: ["server"]`.
- **Seal `static` và lưu trữ `pebbledb`:** seal `static` đọc khoá 32 byte từ `env://OPENBAO_SEAL_KEY` (trang `configuration/seal/static`), nên OpenBao tự mở sau khi khởi động lại mà không cần người nhập khoá. Bản 2.7.x chỉ có in-memory, pebbledb, postgresql, raft, **không có backend `file`** (trang `configuration/storage`), và instance chỉ có một nút, nên chọn `pebbledb`. Không dùng `disable_mlock`, không thêm `IPC_LOCK`: dịch vụ khởi động và chạy không có lỗi nào về mlock.
- **Container khởi tạo, không dùng self-init:** khối `initialize` (trang `configuration/self-init`) thu hồi token gốc sau khi chạy và chỉ chạy lần đầu, trong khi lễ cấp cần token đặc quyền và container khởi tạo phải chạy lại được. `platform/openbao/init.sh` gọi `bao operator init` với một recovery share (trang `api/system/init`), giữ token gốc trong volume `openbao-init`, volume này chỉ container khởi tạo gắn. Mỗi bước kiểm trạng thái trước khi làm.
- **Ba chế độ `PKI_MODE`:** `goc` (stack `quoc-gia`) có gốc mô phỏng và CA của Bộ Tư pháp; `tinh` sinh CSR rồi chờ lễ cấp; `don` (mặc định, cài sạch) tự cấp gốc tại chỗ. CA của instance nằm ở mount `pki`, gốc ở mount `pki-root`, nên ở chế độ `tinh` khoá gốc không có trong stack. `pki` chỉ nạp chứng thư CA, không nạp gốc: gốc không có khoá trong mount này, nạp vào sẽ thành một issuer không ký được CRL. Issuer mặc định được ghim, vì `/v1/pki/crl` và `pki/ca/pem` phục vụ issuer mặc định. `config/urls` đặt trước khi cấp, vì đường dẫn bị ghi vào chứng thư (trang `api/secret/pki`).
- **Lễ cấp mô phỏng:** `scripts/pki-ceremony.sh <id>` đọc CSR của tỉnh, ký trong container khởi tạo của stack `quoc-gia` nên token gốc không ra khỏi container, rồi ghi `root.pem` và sau cùng `ca-chain.pem` vào volume `pki` của tỉnh. Đổi tên tệp là nguyên tử nên bên chờ không đọc phải tệp dở.
- **`app` dùng token riêng:** token orphan, `period=768h`, chính sách `app`, cấp mới mỗi lần khởi tạo và thu hồi token cũ. Token nằm ở `/pki/app-token` (0600, uid 1000). Token tạo với `-no-default-policy`, nên không mang chính sách `default` của OpenBao: quyền của `app` đúng bằng `platform/openbao/app-policy.hcl`, không có gì trên `sys/*`, `pki-root/*`, `auth/token/create*`, `auth/token/lookup-self`. So với mục 5 của spec, chính sách rộng hơn ba chỗ: **ghi KV** vì mục 6 bắt lưu chứng thư phường vào KV; **`pki/revoke`** vì mục 10 có nút thu hồi; **đọc `pki/crl/rotate`** vì `auto_rebuild=true` làm `pki/revoke` không dựng lại CRL, nên `app` phải gọi `GET pki/crl/rotate` ngay sau khi thu hồi. Đã thử trên stack thật: ngay sau `pki/revoke` CRL chưa có số serial, sau `pki/crl/rotate` thì có.
- **Bí mật của `app` đọc từ OpenBao:** `app` đọc `client_secret` của client `vnegov-bff` từ KV `app/bff` lúc khởi động (`loadAppSecrets` sau `waitForBao`, trước `buildApp`), nên biến `BFF_CLIENT_SECRET` không còn trong môi trường của `app`; chưa nạp được thì `app` dừng, không quay về biến môi trường. Danh sách chuyển vào OpenBao: `BFF_CLIENT_SECRET` (chỉ `app` đọc). Ở lại `.env`: `POSTGRES_PASSWORD`, `AUTHENTICATOR_PASSWORD`, `KEYCLOAK_DB_PASSWORD`, `KEYCLOAK_ADMIN_PASSWORD`, `GATEWAY_CLIENT_SECRET`, `DEMO_USER_PASSWORD`, `FLOWABLE_*` vì phải có trước khi OpenBao chạy; `BFF_CLIENT_SECRET` là giá trị gốc vì Keycloak cần khi nhập realm và `openbao-init` cần để ghi vào KV; `OPENBAO_SEAL_KEY` mở khoá OpenBao.
- **`app` giữ khoá ký, không dùng Transit:** thư viện ký PDF và ký gói cần khoá riêng trong tiến trình, nên `pki/issue` trả khoá về và `app` giữ trong bộ nhớ, bản lưu nằm ở KV. Transit sẽ giữ khoá tốt hơn nhưng buộc phải ký qua API từng lần.
- **Người ký phường dùng thuộc tính `serialNumber`:** role `giay` có `allowed_serial_numbers=["phuong:*"]`, `pki/issue` nhận `serial_number=phuong:<mã>` và ghi vào chủ thể. Không cần URI SAN.

## Phương án đã cân nhắc

- **Một OpenBao chung cho mọi tỉnh:** ít bộ nhớ hơn, nhưng trái với việc mỗi tỉnh độc lập, và tắt một dịch vụ là mọi tỉnh mất khả năng ký.
- **Giấy phép BSL của HashiCorp Vault:** BSL không thuộc OSI. OpenBao là nhánh giữ MPL-2.0, cùng giao diện API.
- **Khối `initialize`:** xem trên.
- **Mở khoá bằng Shamir:** phải có người nhập khoá sau mỗi lần khởi động lại, không chạy được với lệnh cài từ sạch.
- **`openssl` trong script:** tự ghi CA ra đĩa, không có thu hồi hay CRL, và CA không có nơi giữ khoá.

## Giấy phép

OpenBao 2.7.2: MPL-2.0, đọc từ tệp `LICENSE` ở tag `v2.7.2` (`Mozilla Public License, version 2.0`), trùng nhãn `org.opencontainers.image.licenses` của image. MPL-2.0 được OSI phê duyệt. Dự án dùng OpenBao như một dịch vụ từ image chính thức, không chép mã vào kho, nên hợp với Apache-2.0. Đã ghi ở `COPYRIGHT.md` và mục "Giấy phép" của README.

## Hệ quả

Những phần **mô phỏng** nói rõ trên giao diện và trong tài liệu, không nói quá: cây chứng thư và lễ cấp đều là mô phỏng, không phải chứng thư của Ban Cơ yếu, và không có giá trị pháp lý.

Đo trên máy thử ngày 07/11/2026 sau khi dựng và cấp chứng thư: mỗi tiến trình `openbao` dùng khoảng 20 đến 30 MiB bộ nhớ (`docker stats`, `hcm-openbao-1` 22 MiB).

Giới hạn đã biết:

- **Khoá mở nằm trong `.env`:** ai đọc được `.env` và volume `openbao-data` thì mở được dữ liệu. `shortcut: seal static cho máy demo, chuyển sang KMS hoặc HSM khi triển khai thật`.
- **Token gốc nằm trong volume `openbao-init`:** ai có quyền Docker trên máy đọc được. `shortcut: giữ token gốc cho lễ cấp và cho lần chạy lại, thu hồi và chuyển sang lễ cấp ngoại tuyến khi triển khai thật`.
- **Lễ cấp là một script:** không có thiết bị, không có người chứng kiến, và stack gốc chạy cùng máy với stack tỉnh.
- **HTTP nội bộ:** listener tắt TLS, chỉ an toàn vì không mở cổng ra máy. `shortcut: bật TLS khi OpenBao ra khỏi mạng Docker của stack`.
- **Sai `OPENBAO_SEAL_KEY`:** `openbao` vẫn chạy, ghi cảnh báo `failed to unseal core` và thử lại mỗi 5 giây; healthcheck vẫn xanh, còn `openbao-init` thoát 1 với câu `OpenBao vẫn khoá: OPENBAO_SEAL_KEY không khớp khoá đã dùng lúc khởi tạo` và `app` không khởi động. Đặt lại đúng khoá rồi chạy `docker compose up -d` thì hết.
- **Đổi token mỗi lần khởi tạo:** token cũ bị thu hồi ngay, nên `app` phải đọc lại `/pki/app-token`, không giữ giá trị từ lúc khởi động.
- **Hai `OU` nằm chung một RDN:** OpenBao ghi các `ou` của role vào cùng một RDN đa trị, nên `subject` của `X509Certificate` có một dòng `OU=vai-tro:giay + OU=nha-phat-hanh:dong-nai`, thứ tự theo mã DER, không theo cấu hình. Mã đọc chủ thể phải tách theo `+` không có dấu thoát.
- **Giữ ba volume cùng nhau:** `openbao-data`, `openbao-init`, `pki` chỉ có nghĩa khi đi cùng nhau. Xoá một trong ba thì xoá cả ba, kèm lễ cấp lại.
