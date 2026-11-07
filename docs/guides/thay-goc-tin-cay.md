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

**Chưa chạy đúng như viết:** các lệnh dạng `docker compose run … --entrypoint cat|sh openbao-init` ở mục 2, 3 và 4 chưa được chạy đúng như viết trên một stack. Các bước tương đương đã chạy trên hai máy chủ OpenBao tạm bằng lệnh khác, và `scripts/pki-revoke.sh` dùng cùng dạng `docker compose run --rm --no-deps -T --entrypoint sh openbao-init -c …` trong `test-federation.sh`. Trước khi dùng trên dữ liệu thật, thử một lần theo mục 6.

Đổi gốc là việc của cả liên thông: gói và giấy ký dưới gốc cũ không còn qua được kiểm tra chuỗi, câu báo là `Chứng thư của ${name} không thuộc gốc tin cậy (mô phỏng) của instance này`. Mọi instance phải cùng đổi gốc, và thủ tục phải được xuất bản lại để có gói ký bằng người ký mới.

## 1. Đặt gốc mới

Gốc là một tệp PEM, ở đây gọi là `goc-moi.pem`. Chọn một trong hai cách.

Cách một, đặt `NATIONAL_ROOT_CERT` trong `.env`, viết PEM trên một dòng với `\n` thay cho xuống dòng:

```bash
printf 'NATIONAL_ROOT_CERT=%s\n' "$(awk '{printf "%s\\n", $0}' goc-moi.pem)" >> .env
```

Lệnh nối thêm một dòng vào cuối `.env` và không báo gì nếu đã có dòng `NATIONAL_ROOT_CERT`: xoá dòng cũ trước khi chạy lại.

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

Adobe Reader sẽ báo chưa xác minh được danh tính người ký, vì gốc mô phỏng không có trong danh sách tin cậy của trình đọc; điều này chưa kiểm trên Adobe Reader, `pdfsig` cho kết quả tương ứng (`Certificate issuer is unknown`) trên tệp mẫu, nhưng không kiểm được chữ ký khi số sê-ri chứng thư có bit đầu bằng 1. Thay gốc trong VNeGov không thêm gốc vào danh sách đó: gốc mới phải được chính trình đọc tin cậy.

## 6. Thử các lệnh một lần

Dựng một OpenBao riêng dưới project Compose `goc-thu`. Hai dịch vụ này không mở cổng ra máy và có volume riêng, nên không đụng dữ liệu của stack mặc định. Mọi lệnh dưới đây đều có `-p goc-thu`; thiếu nó là chạy trên stack thật.

```bash
docker compose -p goc-thu up -d openbao openbao-init
```

Mục 2: chạy lệnh lấy CSR với `docker compose -p goc-thu`; tệp `ca.csr` phải mở đầu bằng `-----BEGIN CERTIFICATE REQUEST-----`. Để thử bước nạp mà không cần gốc thứ hai, ký lại chính CSR đó bằng gốc tự cấp của `goc-thu`:

```bash
docker compose -p goc-thu run --rm --no-deps -T --entrypoint sh openbao-init -c \
  'BAO_TOKEN=$(cat /openbao-init/root-token) bao write -field=certificate pki-root/root/sign-intermediate csr=@/pki/ca.csr common_name="Tỉnh TP.HCM (mô phỏng)" ou="nha-phat-hanh:hcm" ttl=43800h max_path_length=0 use_csr_values=false' > ca-moi.pem
```

Rồi chạy hai lệnh nạp của mục 2 với `-p goc-thu`: `$issuer` phải là một mã dạng UUID và lệnh thứ hai thoát 0.

Mục 3: chạy lệnh xoá bản ghi với `-p goc-thu`, bỏ `docker compose restart app`; lệnh phải thoát 0.

Mục 4: lấy ba tệp PEM thử từ chính `goc-thu`:

```bash
docker compose -p goc-thu run --rm --no-deps -T --entrypoint sh openbao-init -c \
  'BAO_TOKEN=$(cat /openbao-init/root-token) bao write -format=json pki/issue/goi common_name="Sở TP.HCM" private_key_format=pkcs8' > nguoi-ky.json
jq -r .data.private_key nguoi-ky.json > nguoi-ky.key
jq -r .data.certificate nguoi-ky.json > nguoi-ky.pem
jq -r '([.data.certificate] + .data.ca_chain) | join("\n")' nguoi-ky.json > chuoi.pem
```

Chạy lệnh nhập của mục 4 với `-p goc-thu`, bỏ `docker compose restart app`, rồi đọc lại bản ghi:

```bash
docker compose -p goc-thu run --rm --no-deps -T --entrypoint sh openbao-init -c \
  'BAO_TOKEN=$(cat /openbao-init/root-token) bao kv get -mount=kv -field=cert signers/goi'
```

Lệnh cuối phải in đúng nội dung `nguoi-ky.pem`. Dọn sau khi thử (các tệp `nguoi-ky.*` chứa khoá riêng thử):

```bash
docker compose -p goc-thu down
docker volume rm goc-thu_openbao-data goc-thu_openbao-init goc-thu_pki
rm ca.csr ca-moi.pem nguoi-ky.json nguoi-ky.key nguoi-ky.pem chuoi.pem
```

Ghi kết quả thử vào issue hoặc pull request rồi bỏ đoạn "Chưa chạy đúng như viết" ở đầu hướng dẫn.
