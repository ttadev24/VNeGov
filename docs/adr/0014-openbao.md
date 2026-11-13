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
# ADR 0014: OpenBao giữ khoá ký, CA mô phỏng và bí mật

Trạng thái: chấp nhận, đã thu hẹp bởi [ADR 0025](0025-luong-moi.md). Phần khoá ký, CA mô phỏng, transit, gốc tin cậy, liên bang và thu hồi bị bỏ cùng ký số; OpenBao ở lại để giữ bí mật của ứng dụng ở `kv/app`, tự mở khoá và tự cấu hình như mô tả dưới đây.

## Bối cảnh

M03 cần ký số giấy tờ và gói thủ tục bằng khoá mà không ai, kể cả mã của ứng dụng, đọc được. Cần một cây chứng thư (gốc, CA tỉnh, nhà phát hành) kiểm được bằng công cụ mở, thu hồi được, và một chỗ cất bí mật nhỏ của ứng dụng. Cả bộ vẫn phải dựng được bằng `./scripts/init-env.sh && docker compose up -d` trên máy sạch, không thao tác tay.

Thiết kế đầy đủ: [docs/design/2026-11-07-chu-ky-so-openbao-design.md](../design/2026-11-07-chu-ky-so-openbao-design.md).

## Quyết định

- **OpenBao 2.7.2 (MPL-2.0) trong Tầng 1**, dịch vụ `openbao`, chỉ nghe trong mạng Docker (không mở cổng ra máy chủ). Engine `transit` giữ khoá ECDSA P-256 không xuất ra được và ký tại chỗ, `pki` làm CA, `kv` v2 giữ bí mật của ứng dụng.
- **Tự mở khoá:** `seal "static"` đọc khoá AES-256 32 byte (base64) từ biến môi trường `OPENBAO_SEAL_KEY`, nên `docker compose restart` không cần ai nhập khoá.
- **Tự cấu hình một lần:** khối `initialize` trong `platform/openbao/init.hcl` chạy khi kho trống: gắn `transit`, `pki-tinh`, `kv`; bật AppRole, tạo chính sách `vnegov-app` và vai `app` (`role_id`, `secret_id` lấy từ `.env`); chỉ khi `OPENBAO_OWNS_ROOT=true` mới gắn `pki-root` và sinh gốc `Gốc VNeGov (mô phỏng)` (EC P-256, 10 năm). Vai PKI và địa chỉ CRL không ghi ở đây mà do ứng dụng ghi lại mỗi lần khởi động, vì self-init không chạy lại.
- **Chính sách `vnegov-app` cấp đủ một lần** cho các bước sau của M03, vì chính sách tạo lúc self-init không sửa được nếu không xoá volume. Nó rộng trên `pki-tinh/*` và `pki-root/*` (vai, `config/urls`, thu hồi, CRL).
- Dữ liệu raft nằm ở `/openbao/file` (thư mục image đã chuyển sang người dùng `openbao`; `/openbao/data` không có sẵn nên volume mới thuộc root và OpenBao không ghi được).
- **Bí mật hệ thống nằm trong KV `kv/app`** (`bff_client_secret`, `s3_access_key`, `s3_secret_key`). Khối `initialize "secrets"` ghi chúng từ `.env` ở lần khởi tạo đầu; ứng dụng đăng nhập AppRole rồi đọc lúc khởi động (`app/server/secrets.js`) và giữ trong bộ nhớ, nên container `app` không còn `BFF_CLIENT_SECRET` hay khoá S3 trong môi trường. SeaweedFS có danh tính S3 riêng cho ứng dụng, chỉ chạm được bucket `attachments`; mọi lệnh S3 của ứng dụng ký bằng AWS Signature V4 tự viết bằng `node:crypto` (`app/server/sigv4.js`).
- **Bí mật số 0:** `BAO_APP_SECRET_ID` vẫn nằm trong `.env`, và các khoá S3 vẫn nằm trong `.env` cùng môi trường container `storage` (image SeaweedFS không đọc OpenBao). Triển khai thật dùng response wrapping hoặc danh tính do nền tảng cấp. Mật khẩu của Postgres, Keycloak, Flowable ở lại `.env` vì image bên thứ ba không đọc OpenBao.
- **Thu hồi chỉ bằng script, ứng dụng không có quyền đó.** AppRole `revoke` (chính sách `vnegov-revoke`) chỉ gọi được `revoke` và `crl/rotate` trên hai mount PKI và đọc khoá `transit`; chính sách của ứng dụng từ chối các đường đó. `scripts/thu-hoi.sh` dùng AppRole này, nên một lỗi trong ứng dụng không thu hồi được chứng thư của ai ([hướng dẫn](../guides/thu-hoi-chung-thu.md)).
- **Gốc ngoài:** CA tỉnh có thể do gốc ngoài ký (`scripts/goc-ngoai.sh`, `PROVINCE_CA_CERT_FILE`, `TRUST_ROOTS`), không sửa mã ([hướng dẫn](../guides/thay-goc-tin-cay.md)).

## Phương án đã cân nhắc

- **HashiCorp Vault:** giấy phép BUSL, không thuộc OSI, trái quy định giấy phép của dự án. OpenBao là nhánh mở có cùng API.
- **step-ca:** làm CA tốt nhưng không có `transit` ký tại chỗ hay KV, nên vẫn cần chỗ khác giữ khoá ký giấy tờ.
- **Ứng dụng tự giữ khoá (như `PACKAGE_SIGNING_SEED`):** mất ý nghĩa của két, khoá nằm trong tiến trình có thể bị đọc.

## Giấy phép

OpenBao 2.7.2: MPL-2.0 (từ tệp `LICENSE` của dự án), dùng qua image Docker chính thức `openbao/openbao:2.7.2` có `linux/amd64` và `linux/arm64`, không đóng gói mã nguồn. Đã ghi ở `COPYRIGHT.md`, mục "Giấy phép" của README và [ADR 0011](0011-arm64-va-mo-hinh.md).

## Hệ quả

Các phần **mô phỏng**, nói rõ trong tài liệu:

- Gốc tin cậy là mô phỏng: khoá mở két (`OPENBAO_SEAL_KEY`) và AppRole `secret_id` nằm trong `.env`, ai đọc được `.env` mở được két. Làm thật: auto-unseal bằng HSM hoặc KMS, bọc phản hồi (response wrapping) khi giao `secret_id`, mỗi tỉnh một vai ký riêng.
- Chính sách `vnegov-app` rộng trên `pki-*` (ứng dụng còn cần ghi vai, thu hồi, CRL ở các PR sau) nhưng chỉ trong OpenBao của chính instance đó, và **cấm** (`deny`, thắng quyền rộng) trên cả `pki-tinh` lẫn `pki-root` các đường: `sign-verbatim*`, `issuer/+/sign-verbatim*` (ký vượt giới hạn tên của vai), `issue/*`, `issuer/+/issue/*`, `+/generate/exported`, `issuers/generate/+/exported`, `keys/generate/exported` (OpenBao trả khoá riêng ra ngoài), `root/sign-self-issued`, `issuer/+/sign-self-issued`; thêm `pki-root/root/generate/*` và `pki-root/issuers/generate/root/*` (gốc thứ hai). `smoke.sh` kiểm AppRole của ứng dụng bị 403 ở `pki-tinh/issue/vnegov-la` và `pki-tinh/sign-verbatim`. Vai `vnegov-la` do ứng dụng ghi mỗi lần khởi động giới hạn tên: trên `pki-tinh` chỉ `urn:vnegov:nha-phat-hanh:<id>`, `urn:vnegov:co-quan:<id>:*`, `urn:vnegov:nguoi-ky:<id>:*`; trên `pki-root` chỉ `urn:vnegov:nha-phat-hanh:quoc-gia`. CA tỉnh lên được gốc quốc gia nên không được cấp tên của instance khác. Chính sách này nằm trong self-init nên OpenBao đã khởi tạo trước đó giữ chính sách cũ: dựng lại volume `openbao` để nhận.
- Địa chỉ CRL của gốc (`pki-root/config/urls`) được self-init ghi ngay khi sinh gốc, trước khi ký CA tỉnh nào, để mọi CA tỉnh có `cRLDistributionPoints`; ứng dụng quoc-gia vẫn ghi lại mỗi lần khởi động.
- Mỗi instance có một OpenBao riêng; chỉ instance quốc gia sở hữu gốc. CA tỉnh được ký qua mạng liên thông: OpenBao của quoc-gia có bí danh `openbao-quoc-gia`, và `platform/openbao/quoc-gia/federation.hcl` (chỉ quoc-gia nạp, bằng `-config=/openbao/config/quoc-gia` trong `compose.source.yml`; OpenBao không đọc thư mục con của `-config`) tạo cho mỗi tỉnh chính sách `ky-ca-<id>` và AppRole `lien-thong-<id>` (`role_id`, `secret_id` lấy từ `.env.quoc-gia`, `secret_id` không hết hạn, token 5 phút chỉ mang `ky-ca-<id>`). Mỗi lần xin ký, ứng dụng tỉnh đăng nhập `auth/approle/login` trên `BAO_FEDERATION_URL` rồi gọi ký bằng token vừa nhận, nên không có token dài hạn nào hết hạn khi tỉnh chưa dùng tới. Chính sách chỉ cho `update` trên `pki-root/root/sign-intermediate`. `allowed_parameters` chỉ kiểm tham số có mặt, nên `required_parameters` bắt buộc gửi `csr`, `common_name`, `uri_sans`, `use_csr_values`, `max_path_length`; `allowed_parameters` khoá `common_name` vào đúng `CA <tên tỉnh> (mô phỏng)`, `uri_sans` vào `urn:vnegov:tinh:<id>`, `use_csr_values` vào `false` (kiểu bool, vì ứng dụng gửi JSON `false`; chuỗi `"false"` không khớp) và `max_path_length` vào `"0"` (CA tỉnh có `pathlen:0`, không ký được CA con; phải là chuỗi vì OpenBao không bao giờ khớp số JSON với danh sách); tham số khác ngoài danh sách bị từ chối. Tỉnh này xin tên hay URI của tỉnh khác, hoặc bỏ `max_path_length`, thì bị 403.
- Danh sách tỉnh viết tay: **thêm một tỉnh là thêm một khối `initialize "federation-<id>"`** trong `federation.hcl`, hai biến `BAO_FEDERATION_ROLE_ID_<ID>`, `BAO_FEDERATION_SECRET_ID_<ID>` trong `.env.quoc-gia` và `compose.source.yml`. Khối `initialize` chỉ chạy khi kho trống, nên với quoc-gia đã chạy thì phải tạo chính sách và AppRole đó bằng tay hoặc dựng lại OpenBao của quoc-gia (khi đó gốc đổi, mọi tỉnh phải lấy lại `TRUST_ROOTS`).
