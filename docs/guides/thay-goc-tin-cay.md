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
# Thay gốc tin cậy

Gốc mặc định là mô phỏng: `openbao-init` tự sinh, hoặc `pki-ceremony.sh` lấy từ stack quốc gia ([ADR 0014](../adr/0014-openbao.md)). Hướng dẫn này dành cho khi có gốc khác, ví dụ gốc do một tổ chức thật cấp. Mọi bước là thao tác tay; hệ thống không tự làm việc nào trong số này.

Các lệnh viết cho stack mặc định. Với instance khác, thêm `--env-file .env.<id>` sau `docker compose` và sửa `.env.<id>` thay cho `.env`. Trên stack quốc gia, thay `app` bằng `source`.

Đổi gốc là việc của cả liên thông: gói và giấy ký dưới gốc cũ không còn qua được kiểm tra chuỗi, câu báo là `Chứng thư của ${name} không thuộc gốc tin cậy (mô phỏng) của instance này`. Mọi instance phải cùng đổi gốc, và thủ tục phải được xuất bản lại để có gói ký bằng người ký mới.

## 1. Đặt gốc mới

Gốc là một tệp PEM, ở đây gọi là `goc-moi.pem`. Chọn một trong hai cách.

Cách một, đặt `NATIONAL_ROOT_CERT` trong `.env`, viết PEM trên một dòng với `\n` thay cho xuống dòng:

```bash
printf 'NATIONAL_ROOT_CERT=%s\n' "$(awk '{printf "%s\\n", $0}' goc-moi.pem)" >> .env
```

Cách hai, gắn tệp vào container. Tạo `compose.local.yml` ở gốc repo (tệp của riêng máy này, không commit):

```yaml
services:
  app:
    volumes:
      - ./goc-moi.pem:/etc/vnegov/goc-moi.pem:ro
```

Rồi thêm hai dòng vào `.env`, giữ nguyên các tệp mà `COMPOSE_FILE` đang liệt kê và nối `compose.local.yml` vào cuối:

```bash
NATIONAL_ROOT_CERT_FILE=/etc/vnegov/goc-moi.pem
COMPOSE_FILE=docker-compose.yml:app/compose.yml:compose.local.yml
```

`NATIONAL_ROOT_CERT` được ưu tiên nếu đặt cả hai. Khởi động lại để nhận gốc mới:

```bash
docker compose up -d app
```

Chứng thư không phải gốc tự ký, ví dụ một CA cấp dưới, làm `app` dừng ngay với câu `NATIONAL_ROOT_CERT không phải chứng thư gốc hợp lệ`; dùng cách hai thì câu đó mở đầu bằng `NATIONAL_ROOT_CERT_FILE`.

## 2. Cấp lại CA của instance

Khoá CA nằm trong OpenBao và không đổi; chỉ chứng thư CA được cấp lại từ gốc mới. Lấy CSR gửi cho nơi giữ gốc:

```bash
docker compose run --rm --no-deps -T --entrypoint cat openbao-init /pki/ca.csr > ca.csr
```

Chứng thư CA nhận về, ở đây là `ca-moi.pem`, phải thoả:

| Trường | Giá trị |
|---|---|
| Kiểu | CA, ký trực tiếp bởi gốc mới, `max_path_length=0` |
| OU | `nha-phat-hanh:${INSTANCE_ID}`; danh tính nhà phát hành của mọi gói đọc từ đây |
| CN | Tên hiển thị của CA, ví dụ `Tỉnh Đồng Nai (mô phỏng)` |

Chuỗi hiện chỉ nhận đúng một CA giữa người ký và gốc. Gốc có nhiều tầng hơn thì `verifyChain` trong `app/server/trust.js` phải sửa trước.

Nạp chứng thư, rồi đặt nó làm issuer mặc định:

```bash
issuer=$(docker compose run --rm --no-deps -T --entrypoint sh openbao-init -c \
  'BAO_TOKEN=$(cat /openbao-init/root-token) bao write -format=json pki/intermediate/set-signed certificate=-' < ca-moi.pem | jq -r '.data.imported_issuers[0]')
docker compose run --rm --no-deps -T -e ISSUER="$issuer" --entrypoint sh openbao-init -c \
  'BAO_TOKEN=$(cat /openbao-init/root-token) bao write pki/config/issuers default="$ISSUER"'
```

## 3. Cấp lại người ký

Người ký cũ vẫn còn hạn nên `app` không tự cấp lại. Xoá bản ghi của người ký gói và của mọi phường:

```bash
docker compose run --rm --no-deps -T --entrypoint sh openbao-init -c '
  export BAO_TOKEN=$(cat /openbao-init/root-token)
  bao kv metadata delete -mount=kv signers/goi
  for ward in $(bao kv list -mount=kv signers/giay | tail -n +3); do bao kv metadata delete -mount=kv "signers/giay/$ward"; done'
docker compose restart app
```

`app` cấp người ký gói mới lúc khởi động, người ký của mỗi phường ở lần ký giấy đầu tiên.

## 4. Nhập chứng thư người ký thật

Khi khoá người ký không do OpenBao sinh, ví dụ chứng thư do một tổ chức cấp thật, việc nhập vào KV nằm ngoài phần tự động. Cần ba tệp PEM: khoá riêng PKCS#8 `nguoi-ky.key`, chứng thư `nguoi-ky.pem`, và `chuoi.pem` gồm chứng thư người ký rồi tới chứng thư CA. Chứng thư người ký phải có OU `nha-phat-hanh:${INSTANCE_ID}` và `vai-tro:goi`.

```bash
jq -n --rawfile key nguoi-ky.key --rawfile cert nguoi-ky.pem --rawfile chain chuoi.pem '{$key, $cert, $chain}' \
  | docker compose run --rm --no-deps -T --entrypoint sh openbao-init -c \
    'BAO_TOKEN=$(cat /openbao-init/root-token) bao kv put -mount=kv signers/goi -'
docker compose restart app
```

Người ký giấy dùng đường dẫn `signers/giay/<mã phường>`, OU `vai-tro:giay` và `serialNumber` là `phuong:<mã phường>`.

Hai giới hạn của cách này:

- Khi chứng thư nhập vào còn dưới 30 ngày, `app` tự cấp người ký mới từ OpenBao và ghi đè bản ghi. Phải nhập chứng thư mới trước mốc đó.
- `app` hỏi OpenBao để biết chứng thư đã bị thu hồi chưa, và OpenBao không biết chứng thư do nơi khác cấp, nên `app` vẫn dùng một chứng thư như thế sau khi nơi cấp đã thu hồi nó.

## 5. Trình đọc PDF

Adobe Reader sẽ báo chưa xác minh được danh tính người ký, vì gốc mô phỏng không có trong danh sách tin cậy của trình đọc; điều này chưa kiểm trên Adobe Reader, `pdfsig` cho kết quả tương ứng (`Certificate issuer is unknown`). Thay gốc trong VNeGov không thêm gốc vào danh sách đó: gốc mới phải được chính trình đọc tin cậy.
