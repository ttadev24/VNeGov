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
# Plan triển khai M03: Chữ ký số và OpenBao

> **Thực hiện:** Execute task by task; steps use checkbox syntax. Each task ends with a green `cd app && npm test` and `uvx reuse lint`.

**Goal:** Một chuỗi tin cậy chung (gốc Quốc gia mô phỏng, CA tỉnh, người ký) do OpenBao cấp, dùng để ký và kiểm gói thủ tục (`dinh_dang: 2`) và ký giấy kết quả theo kiểu PAdES; giấy Đồng Nai kiểm được ở TP.HCM, gói sửa một byte bị từ chối với thông báo rõ.

**Architecture:** Mỗi instance có một OpenBao (Tầng 1) với khoá mở tĩnh, một container khởi tạo viết bằng `sh` và `bao` chạy lại được, và một lễ cấp bằng script cho CA tỉnh. Ứng dụng giữ khoá ký trong bộ nhớ (đọc từ KV của OpenBao), kiểm chuỗi bằng `node:crypto` trong `trust.js`, ký PDF bằng `@signpdf`, kiểm CMS và CRL bằng thư viện spike chọn. Tin cậy neo vào gốc cấu hình (`NATIONAL_ROOT_CERT*` hoặc `/pki/root.pem`), nguồn chỉ là đường vận chuyển.

**Tech Stack:** OpenBao 2.7.2 (PKI, KV v2, seal `static`, lưu trữ `pebbledb`), Node 22 ESM, `node:crypto` (`X509Certificate`, RSA-SHA256), `node-forge`, `@signpdf/signpdf`, `@signpdf/placeholder-pdf-lib`, `@signpdf/signer-p12`, `@signpdf/utils`, `pkijs`, `asn1js`, pdf-lib, Fastify 5, PostgREST, Next.js static export, Docker Compose.

**Spec:** `docs/design/2026-11-07-chu-ky-so-design.md`

## Global Constraints

- JavaScript ESM (Node 22), 2 khoảng trắng, không dấu chấm phẩy, nháy đơn. Định danh tiếng Anh, chữ hiển thị và tài liệu tiếng Việt.
- Mọi tệp mã mới mở đầu bằng header đầy đủ của dự án (mục Giấy phép trong `CONTRIBUTING.md`), đúng cú pháp chú thích của tệp: `//` cho `.js`/`.mjs`, `#` cho `.sh`/`.yml`/`.hcl`/Dockerfile, `--` cho `.sql`, khối `<!-- -->` cho `.html`. Header đặt sau dòng shebang. Ngay sau header là mã, không có chú thích mô tả tệp. Tệp `.md` chỉ cần dòng SPDX ở dòng đầu. Tệp không mang được chú thích (JSON, CSV, PEM) khai báo trong `REUSE.toml`; nếu `uvx reuse lint` không nhận `.hcl`, khai báo nó trong `REUSE.toml`.
- Phụ thuộc mới chỉ gồm những gì mục 15 của spec ghi: image `openbao/openbao:2.7.2`, `node-forge`, `@signpdf/signpdf`, `@signpdf/placeholder-pdf-lib`, `@signpdf/signer-p12`, `pkijs`, `asn1js`, cộng `@signpdf/utils` (phụ thuộc chung của ba gói `@signpdf`, phải khai trực tiếp vì mã import hằng số và lớp `Signer` từ nó). Gói khác phải hỏi người dùng trước. Cài bằng `npm install --save-exact`. Giấy phép đọc từ `LICENSE` trong `node_modules/<gói>` và `npm view <gói> license`, không theo trí nhớ. Mỗi gói và image có dòng trong `COPYRIGHT.md` (tên, phiên bản, giấy phép, mô tả, URL) và trong mục "Giấy phép" của README, trong cùng commit. Đoạn "Transitive npm packages" cũng được cập nhật số gói và danh sách giấy phép (thêm `@noble/hashes` MIT, `@peculiar/utils` MIT, `bytestreamjs` BSD-3-Clause). `node-forge` có hai giấy phép `(BSD-3-Clause OR GPL-2.0)`: dự án chọn BSD-3-Clause và ghi rõ điều này.
- Mỗi lựa chọn công nghệ có một ADR: `docs/adr/0014-openbao.md` cho OpenBao (giấy phép MPL-2.0, cách dùng, giới hạn) và `docs/adr/0015-ky-pades.md` cho thư viện ký và kiểm chữ ký.
- Mỗi commit một việc, dạng `<type>: <description>`. Tác giả `ttadev24 <tta24.dev@gmail.com>`, không có `Co-authored-by`. Không có dấu vết công cụ AI trong commit, mã, tài liệu. Commit cục bộ theo từng task trên nhánh `feat/chu-ky-so`. **`git push` và mở PR phải hỏi người dùng trước.**
- Không commit `.env`, `.env.<id>`, token, khoá riêng, tệp PEM sinh ra lúc chạy. Chứng thư dùng trong test được sinh lúc chạy test bằng `app/server/testPki.js`, không có tệp chứng thư nào trong Git.
- Trước mỗi commit: `cd app && npm test` và `uvx reuse lint` xanh. Đổi `app/sql/`: thêm `ENV_FILE=.env.hcm ./scripts/test-sql.sh`. Đổi Tầng 1: thêm `ENV_FILE=.env.hcm ./scripts/smoke.sh`. Đổi BFF hoặc luồng cấp giấy: thêm `ENV_FILE=.env.hcm ./scripts/e2e.sh`. Đổi gói, nguồn, Kho: thêm `./scripts/test-federation.sh`. Đây là bảng của `CONTRIBUTING.md`, chạy trên stack demo `hcm`.
- Unit test chạy cả trong `docker build` (`RUN npm test` trong `app/Dockerfile`): không mạng, không OpenBao, không `openssl`. Mọi chứng thư, CRL và PDF thử sinh trong tiến trình test.
- Lệnh cài từ sạch của README không đổi: `./scripts/init-env.sh && docker compose up -d` dựng một instance tự cấp gốc (`PKI_MODE=don`). Mỗi biến mới có mặc định. Cấu hình chỉ qua `.env` hoặc biến môi trường. Không đường dẫn tuyệt đối, script tự `cd` về gốc repo.
- Mọi màn hình và mọi phản hồi API có kết quả kiểm chữ ký đều mang nhãn `Gốc tin cậy mô phỏng`. Không viết ở bất cứ đâu rằng khoá ký không rời nơi lưu của nó.
- **Quy tắc máy:** chỉ chạy stack demo bằng `docker compose --env-file .env.<id>` với `<id>` là `hcm`, `dong-nai`, `quoc-gia`, hoặc bằng dự án tạm mà một bước đặt tên rõ (`-p pki-don`, `-p sach`). Stack `vnegov` của người dùng (tệp `.env` mặc định) và volume `vnegov_ollama` là vùng cấm: không khởi động, dừng, xoá, không đọc `.env` của nó. Không bao giờ chạy `down -v`. Chỉ xoá volume theo đúng danh sách trong `test-federation.sh` hoặc danh sách ghi trong bước. Lệnh dài chạy ở tiền cảnh. Không in giá trị bí mật: token đi trong container, không qua dòng lệnh của máy.
- UI theo `DESIGN.md`. `globals.css` chưa chuyển sang token (việc của M11), nên dùng lớp và biến đang có (`.tabs`, `.chip`, `.error`, `--surface-2`). Trạng thái luôn có chữ, không chỉ màu. Ở chiều rộng 390px không có cuộn ngang. Chạy checklist mục 13 của `DESIGN.md` trước khi xong task có UI.

### Hằng số PKI (mọi task dùng đúng các giá trị này)

| Mục | Giá trị |
|---|---|
| `PKI_MODE` | `goc` (stack `quoc-gia`), `tinh` (`hcm`, `dong-nai`), `don` (mặc định, cài sạch) |
| Mount | `pki-root` (chỉ `goc`, `don`; `max-lease-ttl=87600h`), `pki` (CA của instance; `max-lease-ttl=43800h`), `kv` (KV v2) |
| Gốc | RSA-4096, `ttl=87600h`, `max_path_length=2`, O `VNeGov (mô phỏng)`; CN `VNeGov Gốc Quốc gia (mô phỏng)` (`goc`) hoặc `VNeGov Gốc tự cấp ${INSTANCE_NAME} (mô phỏng)` (`don`) |
| CA instance | RSA-4096, `ttl=43800h`, `max_path_length=0`, `use_csr_values=false`, O `VNeGov (mô phỏng)`, OU `nha-phat-hanh:${INSTANCE_ID}`; CN `Bộ Tư pháp (mô phỏng)` (`goc`) hoặc `Tỉnh ${INSTANCE_NAME} (mô phỏng)` |
| Role `goi`, `giay` | RSA-2048, `ttl=max_ttl=8760h`, O `VNeGov (mô phỏng)`, OU `["nha-phat-hanh:${INSTANCE_ID}", "vai-tro:goi"]` hoặc `vai-tro:giay`, `allow_any_name=true`, `enforce_hostnames=false`, `allow_ip_sans=false`, `server_flag=false`, `client_flag=false`, `key_usage=["DigitalSignature","ContentCommitment"]`; riêng `giay` có `allowed_serial_numbers=["phuong:*"]` |
| CN người ký | gói: `instance().publisherName` (`Sở TP.HCM`), gói quốc gia: `Bộ Tư pháp (mô phỏng)`; giấy: `UBND ${ward.name}` kèm `serialNumber=phuong:${ward.code}` |
| CRL, AIA | `pki-root`: `${PKI_BASE_URL}/pki/root/crl`, `${PKI_BASE_URL}/pki/root/ca.pem`; `pki`: `${PKI_BASE_URL}/pki/${INSTANCE_ID}/crl`, `.../ca.pem`; `config/crl`: `expiry=168h`, `auto_rebuild=true` |
| KV | `signers/goi` và `signers/giay/<mã phường>`: `{ key, cert, chain }`; `app/bff`: `{ client_secret }`; `packages/<tệp>`: `{ gz }` (chỉ `quoc-gia`) |
| Volume `pki` (`/pki`) | `root.pem`, `ca.csr`, `ca-chain.pem` (CA rồi gốc), `app-token` (0600, chủ uid 1000 = `node`) |
| Volume `openbao-init` | `init.json`, `root-token`, `app-accessor`; chỉ container khởi tạo gắn |
| Token `app` | orphan, `period=768h`, chính sách `app`; mỗi lần khởi tạo cấp mới và thu hồi token cũ; `app` gọi `auth/token/renew-self` mỗi lần làm mới nguồn |
| Cấp lại người ký | khi còn dưới 30 ngày hoặc đã bị thu hồi |
| Đệm CRL | `CRL_CACHE_HOURS` (mặc định 24); CRL quá `nextUpdate` coi như không có |

### Biến môi trường

| Biến | Mặc định | Khai ở |
|---|---|---|
| `OPENBAO_SEAL_KEY` | không; `init-env.sh` và `init-instance.sh` sinh 64 ký tự hex | `docker-compose.yml` (`openbao`, bắt buộc `:?`), `.env.example`, README |
| `PKI_MODE` | `don` | `docker-compose.yml` (`openbao-init`), `app/compose.yml`, `compose.source.yml`, `init-instance.sh`, `.env.example` |
| `PKI_BASE_URL` | `${PUBLIC_URL:-http://localhost:8000}` | `docker-compose.yml`; `init-instance.sh` ghi `http://quoc-gia:8000`, `http://app-hcm:8000`, `http://app-dong-nai:8000` |
| `PKI_WAIT_SECONDS` | `300` | `docker-compose.yml` (`openbao-init`) |
| `NATIONAL_ROOT_CERT_FILE`, `NATIONAL_ROOT_CERT` | không đặt: dùng `/pki/root.pem` | `app/compose.yml`, `compose.source.yml`, `.env.example` (chú thích), README |
| `OPENBAO_WAIT_SECONDS` | `120` | `app/compose.yml` |
| `CRL_CACHE_HOURS` | `24` | `app/compose.yml` |
| `OPENBAO_ADDR`, `OPENBAO_TOKEN_FILE`, `OPENBAO_TOKEN` | `http://openbao:8200`, `/pki/app-token`, không đặt | chỉ mặc định trong `bao.js`; dùng ở kịch bản gốc lạ của Task 6 |
| Bỏ: `PACKAGE_SIGNING_SEED`, `NATIONAL_PUBLIC_KEY` | | gỡ ở Task 5, sau khi không còn mã nào đọc |
| `BFF_CLIENT_SECRET` | vẫn sinh trong `.env` (Keycloak cần) | Task 11 gỡ khỏi môi trường của `app`, thêm cho `openbao-init` |

### Chữ cố định

| Hằng | Chữ |
|---|---|
| gói, tệp bị sửa (đã có) | `Tệp "${name}" đã bị sửa: băm không khớp manifest` |
| gói, manifest hoặc chữ ký bị sửa | `Chữ ký không hợp lệ: gói đã bị thay đổi sau khi ${signer} ký` |
| ngoài gốc (gói và giấy) | `Chứng thư của ${name} không thuộc gốc tin cậy (mô phỏng) của instance này` |
| gói, hết hạn / chưa hiệu lực / thu hồi | `Chứng thư của ${name} đã hết hạn`, `Chứng thư của ${name} chưa có hiệu lực`, `Chứng thư của ${name} đã bị thu hồi` |
| gói, sai nhà phát hành | `Gói tự nhận là ${claimed} nhưng được ký bởi ${publisher}` |
| gói định dạng 1 | `Gói theo định dạng cũ, hãy ký lại bằng chứng thư mới` |
| sai vai trò | `Chứng thư của ${name} không dùng để ký gói`, `Chứng thư của ${name} không dùng để ký giấy` |
| giấy | `Tài liệu đã bị sửa sau khi ký`, `Tệp không có chữ ký số`, `Chứng thư hết hạn lúc ${dd/mm/yyyy}`, `Chứng thư đã bị thu hồi lúc ${dd/mm/yyyy HH:mm}`, `Chưa kiểm được thu hồi`, `Có trong sổ của instance này`, `Không có trong sổ của instance này` |
| nhãn | `Gốc tin cậy mô phỏng` |
| thẻ Đã cài | `Chứng thư người ký đã hết hạn sau khi nhận`, `Chứng thư người ký đã bị thu hồi sau khi nhận`, `Chưa kiểm được thu hồi` |
| khởi tạo | `OpenBao vẫn khoá: OPENBAO_SEAL_KEY không khớp khoá đã dùng lúc khởi tạo`; `Hết ${PKI_WAIT_SECONDS} giây chờ lễ cấp. Chạy ./scripts/pki-ceremony.sh ${INSTANCE_ID} rồi chạy lại docker compose --env-file .env.${INSTANCE_ID} up -d` |
| khởi động `app` | `OpenBao chưa sẵn sàng sau ${n} giây, app dừng`; `${biến} không phải chứng thư gốc hợp lệ` |

## Review Focus

- **Bản cập nhật tăng dần hoặc chữ ký thứ hai nối sau khi ký:** ai đó mở giấy bằng trình sửa PDF, thêm chú thích hoặc ký thêm rồi lưu nối đuôi. Mong đợi: `Tài liệu đã bị sửa sau khi ký`, không bao giờ xanh. Test ở Task 7.
- **Tên tiếng Việt có dấu, dấu phẩy, dấu cộng trong chủ thể chứng thư và trong PDF:** tên phường như `Phường Bình Hưng Hòa A`, tên người như `Nguyễn Thị Ánh Tuyết Hoàng Phương`. Mong đợi: chủ thể đọc lại đúng từng ký tự, khối chữ ký và nội dung không tràn trang. Test ở Task 1 (dò role), Task 2, Task 8.
- **Lệch đồng hồ và mốc hết hạn:** gói nhận đúng giây `notAfter`, hoặc instance nhận có đồng hồ chậm hơn nơi cấp. Mong đợi: `notAfter` tính là còn hạn, chứng thư chưa tới `notBefore` báo `chưa có hiệu lực`, không báo nhầm là đã hết hạn. Test ở Task 2.
- **OpenBao tắt lúc cấp giấy hoặc lúc `app` khởi động:** mong đợi không có PDF chưa ký nào được lưu, không có dòng sổ, hồ sơ báo lỗi hệ thống; lúc khởi động thì chờ có giới hạn rồi dừng với câu rõ. Test ở Task 3, Task 8, Task 11.
- **Hai hồ sơ của cùng một phường được duyệt cùng lúc khi phường chưa có chứng thư:** mong đợi chỉ một chứng thư được lưu và dùng cho cả hai giấy. Test ở Task 3.

---

## Bản đồ tệp

| Tệp | Trách nhiệm |
|---|---|
| `platform/openbao/openbao.hcl`, `app-policy.hcl`, `init.sh` | Cấu hình OpenBao, chính sách của `app`, khởi tạo chạy lại được |
| `scripts/pki-ceremony.sh`, `scripts/pki-revoke.sh` | Lễ cấp CA tỉnh, thu hồi một chứng thư |
| `app/server/trust.js` | Gốc tin cậy, đọc chủ thể, kiểm chuỗi theo mục 4 của spec |
| `app/server/testPki.js` | Cây chứng thư, người ký và CRL dùng trong test |
| `app/server/bao.js` | Client HTTP nhỏ cho OpenBao, chờ OpenBao sẵn sàng |
| `app/server/signer.js` | Lấy hoặc cấp người ký (gói, phường), ký manifest, liệt kê và thu hồi |
| `app/server/package.js` | Gói định dạng 2: đóng gói, đọc, kiểm chữ ký theo đúng thứ tự |
| `app/server/pades.js` | Chỗ ký trong PDF, ký PDF, kiểm PDF |
| `app/server/crl.js` | Đọc CRL, đệm CRL, đường dẫn CRL trong chứng thư |
| `app/server/secrets.js` | Bí mật của `app` đọc từ OpenBao |
| `app/server/pkiPublic.js`, `app/server/routes/pki.js` | `/pki/<ca>/crl`, `/pki/<ca>/ca.pem`, API quản lý chữ ký |
| `app/sql/007_signatures.sql` | Bỏ khoá ngoại tới `trusted_publishers`, cột người ký, chỉ mục băm giấy, bảng đệm CRL |
| `app/web/lib/verdict.js` | Gộp trạng thái sổ và trạng thái chữ ký |
| `app/web/app/(main)/kho/Signers.js` | Thẻ Chữ ký trên Kho |

---

## Lát 1: OpenBao và cây chứng thư

### Task 1: OpenBao trong Tầng 1, khởi tạo và lễ cấp (cổng của module)

Đây là task đầu tiên đụng tới Docker và là cổng của cả module. Nếu Step 8 hỏng mà không sửa được trong phạm vi task này, **dừng module**, báo người dùng bước hỏng, lệnh, log và giả thuyết; không làm tiếp Task 2.

**Files:**
- Create: `platform/openbao/openbao.hcl`, `platform/openbao/app-policy.hcl`, `platform/openbao/init.sh`, `scripts/pki-ceremony.sh`, `docs/adr/0014-openbao.md`
- Modify: `docker-compose.yml`, `app/compose.yml`, `compose.no-llm.yml`, `compose.source.yml`, `scripts/init-env.sh`, `scripts/init-instance.sh`, `scripts/smoke.sh`, `.env.example`, `COPYRIGHT.md`, `README.md`, `docs/guides/nhieu-instance.md`, `REUSE.toml` (nếu cần cho `.hcl`)

**Interfaces:**
- Produces: dịch vụ `openbao`, `openbao-init`; volume `openbao-data`, `openbao-init`, `pki`; các tệp và đường dẫn KV của bảng Hằng số PKI; `./scripts/pki-ceremony.sh <id>`; thứ tự khởi động ba bước của chế độ `tinh`.

Sự thật đã kiểm từ tài liệu chính thức (ghi vào ADR 0014 kèm trang):
- `configuration/seal/static`: `seal "static"` cần `current_key_id` và `current_key`; khoá 32 byte dạng base64 hoặc hex, lấy từ `env://` hoặc `file://`.
- `configuration/storage`: bản 2.7.x chỉ có in-memory, pebbledb, postgresql, raft. **Không có backend `file`**, nên dùng `storage "pebbledb"`.
- `api/system/init`: dưới auto-unseal, `POST /sys/init` nhận `recovery_shares`, `recovery_threshold`; từ 2.4.0 cho phép `recovery_shares: 0`.
- `configuration/self-init`: có khối `initialize` nhưng thu hồi token gốc sau khi chạy và chỉ chạy lần đầu, nên không dùng. Lễ cấp cần token đặc quyền và container khởi tạo phải chạy lại được.
- `api/system/health`: `uninitcode` và `sealedcode` đổi được mã trả về.
- `api/secret/pki`: endpoint CRL và CA không cần xác thực. `root/sign-intermediate` nhận `ou`, `organization`, `max_path_length`, `use_csr_values`. `config/urls` phải đặt trước khi cấp, vì đường dẫn bị ghi vào chứng thư.
- `api/secret/kv/kv-v2`: `options.cas: 0` chỉ ghi khi khoá chưa có.
- `api/auth/token`: `period` cần token gốc hoặc sudo.
- Image `openbao/openbao:2.7.2`: Alpine, có `sh` và `wget` của busybox, không có `curl`/`jq`. Thư mục cấu hình là `/openbao/config`. Lệnh mặc định là `server -dev`, nên phải đặt `command: ["server"]`. Digest của chỉ mục đa kiến trúc là `sha256:5046911075e137e154ce49ab051502f4ec7cf367d484ae4a4dce665d9b90561f` (Docker Hub, đẩy lên 26/10/2026, có amd64 và arm64). Giấy phép trong `LICENSE` ở tag `v2.7.2` là `Mozilla Public License, version 2.0`.

- [ ] **Step 1: Viết `openbao.hcl` và chính sách.** Nội dung `openbao.hcl`:

```hcl
storage "pebbledb" { path = "/openbao/file" }
listener "tcp" {
  address     = "0.0.0.0:8200"
  tls_disable = true
}
seal "static" {
  current_key_id = "vnegov-1"
  current_key    = "env://OPENBAO_SEAL_KEY"
}
api_addr = "http://openbao:8200"
```

`app-policy.hcl` cấp đúng các quyền sau. `update` trên `pki/issue/goi`, `pki/issue/giay`, `pki/revoke`, `auth/token/renew-self`. `read` trên `pki/cert/*`, `kv/data/app/*`. `create`, `read`, `update` trên `kv/data/signers/goi`, `kv/data/signers/giay/*`, `kv/data/packages/*`. `list` trên `kv/metadata/signers/giay`, `kv/metadata/packages`. Không có gì trên `sys/*`, `pki-root/*`, hay `auth/token/create*`. Quyền ghi KV và thu hồi rộng hơn mục 5 của spec. Ghi lý do vào ADR: mục 6 bắt lưu chứng thư phường vào KV, mục 10 có nút thu hồi.

- [ ] **Step 2: Dịch vụ trong `docker-compose.yml`.**
  - `openbao`: `image: openbao/openbao:2.7.2@sha256:5046911075e137e154ce49ab051502f4ec7cf367d484ae4a4dce665d9b90561f`, `command: ["server"]`, `environment: { OPENBAO_SEAL_KEY: ${OPENBAO_SEAL_KEY:?run scripts/init-env.sh} }`. Volume `./platform/openbao/openbao.hcl:/openbao/config/openbao.hcl:ro` và `openbao-data:/openbao/file`. Không mở cổng ra máy. Healthcheck `wget -qO- 'http://127.0.0.1:8200/v1/sys/health?uninitcode=200&sealedcode=200'`: tiến trình trả lời là đủ, để `openbao-init` tự báo khi OpenBao đang khoá.
  - `openbao-init`: cùng image, `user: "0"` (như `jwks`, vì volume mới thuộc root), `entrypoint: ["sh", "/openbao-scripts/init.sh"]`, `restart: "no"`. `environment`: `BAO_ADDR: http://openbao:8200`, `PKI_MODE: ${PKI_MODE:-don}`, `PKI_BASE_URL: ${PKI_BASE_URL:-${PUBLIC_URL:-http://localhost:8000}}`, `PKI_WAIT_SECONDS: ${PKI_WAIT_SECONDS:-300}`, `INSTANCE_ID: ${INSTANCE_ID:-hcm}`, `INSTANCE_NAME: ${INSTANCE_NAME:-TP.HCM}`, `BFF_CLIENT_SECRET: ${BFF_CLIENT_SECRET:-}`. Volume `./platform/openbao:/openbao-scripts:ro`, `openbao-init:/openbao-init`, `pki:/pki`. `depends_on: { openbao: { condition: service_healthy } }`.
  - Thêm `openbao-data`, `openbao-init`, `pki` vào `volumes`.

- [ ] **Step 3: Viết `platform/openbao/init.sh`** (`#!/bin/sh`, `set -eu`, `umask 077`). Đọc `PKI_DIR` (mặc định `/pki`) và `INIT_DIR` (mặc định `/openbao-init`). Mỗi bước kiểm trạng thái trước khi làm, nên chạy lại bao nhiêu lần cũng ra cùng kết quả:
  1. Chờ `bao status` trả lời, tối đa 60 giây.
  2. Chưa khởi tạo thì `bao operator init -recovery-shares=1 -recovery-threshold=1 -format=json > $INIT_DIR/init.json`, tách `root_token` (bằng `sed`) vào `$INIT_DIR/root-token`. **Kiểm trước:** lệnh này chạy được dưới seal `static`. Nếu không, gọi `wget --post-data='{"recovery_shares":1,"recovery_threshold":1}' $BAO_ADDR/v1/sys/init`.
  3. Vẫn khoá thì in `OpenBao vẫn khoá: OPENBAO_SEAL_KEY không khớp khoá đã dùng lúc khởi tạo` và thoát 1.
  4. `BAO_TOKEN` lấy từ biến môi trường nếu đã đặt (OpenBao thử ở chế độ dev), nếu không thì từ `$INIT_DIR/root-token`.
  5. Bật mount còn thiếu theo bảng Hằng số PKI, kèm `-max-lease-ttl`.
  6. `config/urls` của `pki-root` (ở `goc`, `don`) và của `pki`, rồi `config/crl`.
  7. Cây theo chế độ, trong đó `<id>` là `$INSTANCE_ID`:
     - `goc`, `don`, khi `pki-root` chưa có CA: `pki-root/root/generate/internal` theo bảng, ghi `-field=certificate` vào `$PKI_DIR/root.pem`. Khi `pki` chưa có issuer: `pki/intermediate/generate/internal` lấy CSR, ký tại chỗ bằng `pki-root/root/sign-intermediate` với `use_csr_values=false` và OU `nha-phat-hanh:<id>`, rồi ghi `$PKI_DIR/ca-chain.pem` (chứng thư CA rồi gốc) và nạp như nhánh `tinh` dưới đây.
     - `tinh`, khi `pki` chưa có issuer: nếu chưa có `$PKI_DIR/ca.csr` thì sinh CSR rồi ghi vào. Chờ tới khi có `$PKI_DIR/ca-chain.pem`, tối đa `PKI_WAIT_SECONDS`. Hết giờ thì in câu `Hết ... giây chờ lễ cấp ...` và thoát 1. Có tệp thì nạp.
     - Nạp (cả ba chế độ): chỉ đưa **khối PEM đầu tiên** của `ca-chain.pem` (chứng thư CA) vào `pki/intermediate/set-signed`. Gốc không có khoá trong mount `pki`, nên nếu nạp cả gốc thì mount có một issuer không ký được CRL. Sau đó ghim issuer mặc định bằng `bao write pki/config/issuers default=<id trong imported_issuers>`, vì `/v1/pki/crl` và `pki/ca/pem` phục vụ issuer mặc định. **Kiểm trước:** dạng trả về của `set-signed`.
  8. Role `goi` và `giay` (ghi đè mỗi lần, việc này idempotent).
  9. `bao policy write app /openbao-scripts/app-policy.hcl`.
  10. `BFF_CLIENT_SECRET` khác rỗng thì `bao kv put -mount=kv app/bff client_secret=-`, giá trị đọc từ stdin.
  11. Thu hồi token cũ theo `$INIT_DIR/app-accessor` (nếu có), rồi `bao token create -orphan -policy=app -period=768h -format=json`. Token ghi vào `$PKI_DIR/app-token` (`chmod 600`, `chown 1000:1000`), accessor ghi vào `$INIT_DIR/app-accessor`.
  12. In `OpenBao sẵn sàng: chế độ $PKI_MODE` rồi thoát 0.

- [ ] **Step 4: Viết `scripts/pki-ceremony.sh <id>`** (`set -euo pipefail`, `cd` về gốc). Cần `.env.quoc-gia` và `.env.<id>`. Tên tỉnh lấy từ `INSTANCE_NAME` của `.env.<id>`.
  - Đọc CSR: `docker compose --env-file .env.<id> exec -T openbao-init cat /pki/ca.csr`. Nếu container không chạy thì báo `openbao-init của <id> không chạy: hãy chạy docker compose --env-file .env.<id> up -d openbao openbao-init trước` rồi thoát 1.
  - Ký bên trong container khởi tạo của stack gốc, để token gốc không ra khỏi container: `docker compose --env-file .env.quoc-gia run --rm --no-deps -T -e ID -e NAME --entrypoint sh openbao-init -c 'BAO_TOKEN=$(cat /openbao-init/root-token) bao write -format=json pki-root/root/sign-intermediate csr=- ...'`, CSR qua stdin. Tham số theo bảng: OU `nha-phat-hanh:$ID`, CN `Tỉnh $NAME (mô phỏng)`. **Kiểm trước:** `bao write` nhận giá trị `-` là stdin.
  - Tách `.data.certificate` và `.data.issuing_ca` bằng `jq`. Lấy gốc bằng `run --rm --no-deps -T --entrypoint cat openbao-init /pki/root.pem` của stack `quoc-gia`.
  - Ghi vào tỉnh qua `exec -T openbao-init sh -c 'cat > /pki/X.tmp && mv /pki/X.tmp /pki/X'`. Ghi `root.pem` trước, `ca-chain.pem` (chứng thư rồi gốc) sau cùng. Đổi tên nguyên tử nên bên chờ không bao giờ đọc phải tệp dở.
  - Đầu tệp ghi rõ đây là mô phỏng nghi thức cấp của Ban Cơ yếu, chỉ cho môi trường thử.

- [ ] **Step 5: Nối các tệp compose và script.**
  - `app/compose.yml`, dịch vụ `app`: thêm `openbao-init: { condition: service_completed_successfully }` vào `depends_on`, volume `pki:/pki:ro`, `PKI_MODE: ${PKI_MODE:-don}`.
  - `compose.no-llm.yml`: thêm `openbao-init` vào danh sách `!override`.
  - `compose.source.yml`: `openbao` và `openbao-init` lấy bằng `extends: { file: docker-compose.yml, service: ... }`; khai lại `depends_on` của `openbao-init` ngay trong tệp này thay vì trông vào `extends`, rồi xem kết quả gộp ở Step 6. Dịch vụ `source` có `depends_on` tới `openbao-init`, volume `pki:/pki:ro`, `PKI_MODE`. Khai `volumes`. `COMPOSE_FILE` của `.env.quoc-gia` giữ nguyên, nên tệp cũ không cần đổi.
  - `scripts/init-env.sh`: `add OPENBAO_SEAL_KEY "$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"`.
  - `scripts/init-instance.sh`, qua `add_key` để tệp cũ cũng nhận: `OPENBAO_SEAL_KEY` cho cả ba id; `PKI_MODE=goc` và `PKI_BASE_URL=http://quoc-gia:8000` cho `quoc-gia`; `PKI_MODE=tinh` và `PKI_BASE_URL=http://app-<id>:8000` cho hai tỉnh. Script này không chạy lễ cấp và không ghi `NATIONAL_ROOT_CERT_FILE` (theo đoạn "Thứ tự khởi động" ở mục 6 của spec).
  - `.env.example`: ghi các biến của bảng Biến môi trường.
  - `scripts/smoke.sh`: thêm `check "secrets: OpenBao initialised and unsealed" 'true false' "$(docker compose --env-file "$ENV_FILE" exec -T openbao wget -qO- 'http://127.0.0.1:8200/v1/sys/health?sealedcode=200&uninitcode=200' | sed -n 's/.*"initialized": *\([a-z]*\).*"sealed": *\([a-z]*\).*/\1 \2/p')"`. CI chạy Tầng 1 có `openbao-init`, nên kiểm này cũng chạy trong CI.

- [ ] **Step 6: Kiểm cấu hình.** Chạy `./scripts/init-instance.sh`, rồi với mỗi id trong `quoc-gia hcm dong-nai` chạy `docker compose --env-file .env.<id> config -q`. Mong đợi: không lỗi. Thêm `OPENBAO_SEAL_KEY= docker compose --env-file .env.dong-nai config -q`. Mong đợi: lỗi nêu `OPENBAO_SEAL_KEY` và `run scripts/init-env.sh`.

- [ ] **Step 7: ADR và giấy phép.** Viết `docs/adr/0014-openbao.md` theo mẫu `0013`:
  - giấy phép MPL-2.0 đọc từ `LICENSE` ở tag `v2.7.2`; dùng như dịch vụ từ image chính thức, không chép mã, nên hợp với Apache-2.0;
  - mỗi instance một OpenBao; seal `static` và `pebbledb`, kèm trang tài liệu;
  - vì sao không dùng self-init; token của `app` và các quyền vượt mục 5;
  - ứng dụng giữ khoá ký, không dùng Transit;
  - giới hạn: khoá mở nằm trong `.env`, token gốc nằm trong volume, lễ cấp là mô phỏng;
  - bộ nhớ đo được ở Step 8.

  Thêm dòng OpenBao vào bảng Tầng 1 của `COPYRIGHT.md` và bảng dịch vụ lõi của README. `docs/guides/nhieu-instance.md`: thứ tự khởi động ba bước.

- [ ] **Step 8: Dựng thật và kiểm (cổng).**

```bash
docker compose --env-file .env.quoc-gia up -d --build
for id in hcm dong-nai; do
  docker compose --env-file .env.$id up -d openbao openbao-init
  ./scripts/pki-ceremony.sh $id
  docker compose --env-file .env.$id up -d --build
done
docker compose --env-file .env.dong-nai ps -a --format '{{.Service}} {{.State}} {{.ExitCode}}' openbao-init
```

Mong đợi: `openbao-init exited 0` ở cả ba stack. Kiểm thêm, mỗi kiểm ghi kết quả vào báo cáo:
  - **Chuỗi tỉnh:** `docker compose --env-file .env.dong-nai exec -T app node --input-type=module -e` đọc `/pki/root.pem` và `/pki/ca-chain.pem` bằng `X509Certificate`. Mong đợi:
    - CA có `ca === true`, `checkIssued(root)`, `verify(root.publicKey)`;
    - chủ thể có đúng một dòng `OU=nha-phat-hanh:dong-nai`;
    - CN gốc là `VNeGov Gốc Quốc gia (mô phỏng)`;
    - `validTo` của gốc cách hôm nay ít nhất 9 năm. Ít hơn nghĩa là quên chỉnh `max-lease-ttl`.
  - **Dò role bằng token của `app`:** `docker compose --env-file .env.dong-nai run --rm --no-deps -T --entrypoint sh openbao-init -c 'BAO_TOKEN=$(cat /pki/app-token) bao write -format=json pki/issue/giay common_name="UBND Phường Thử, Khu 1+2" serial_number=phuong:26068 exclude_cn_from_sans=true'`, rồi đưa `.data.certificate` vào `node` trong `app` để in `subject`. Mong đợi các dòng `O=VNeGov (mô phỏng)`, `OU=nha-phat-hanh:dong-nai`, `OU=vai-tro:giay`, `CN=UBND Phường Thử\, Khu 1\+2`, `serialNumber=phuong:26068`. **Kiểm trước:** nếu `serial_number` bị từ chối trên `pki/issue`, đổi sang URI SAN `urn:vnegov:phuong:<mã>` với `allowed_uri_sans`, ghi vào ADR và báo khi hoàn tất. `subjectOf` ở Task 2 đọc theo đúng cách đã chọn.
  - **Issuer mặc định và CRL:** `docker compose --env-file .env.dong-nai run --rm --no-deps -T --entrypoint sh openbao-init -c 'BAO_TOKEN=$(cat /openbao-init/root-token) bao read -format=json pki/config/issuers'` cho thấy `default` là issuer vừa nạp. Cùng cách, `bao read -field=certificate pki/issuer/default` phải trùng từng byte với khối PEM đầu của `/pki/ca-chain.pem`; mount chỉ có đúng một issuer (`bao list pki/issuers`). `docker compose --env-file .env.dong-nai exec -T openbao wget -qO- http://127.0.0.1:8200/v1/pki/crl/pem` trả một khối `X509 CRL`. Việc đọc tên nơi phát trong CRL để ở Task 12, khi đã có thư viện đọc CRL.
  - **Token hẹp:** cùng token, `bao policy write x -` và `bao write pki/root/sign-intermediate csr=x` đều trả `permission denied`.
  - **CAS:** cùng token, chạy `bao kv put -mount=kv -cas=0 signers/giay/00000 a=1` hai lần. Lần hai lỗi. Ghi đúng chữ lỗi vào báo cáo, vì `isCasConflict` ở Task 3 dựa vào nó.
  - **Chạy lại:** lấy `sha256sum /pki/ca-chain.pem` qua `exec -T app`, rồi `docker compose --env-file .env.hcm restart openbao && docker compose --env-file .env.hcm up -d`. Mong đợi: `openbao-init` thoát 0 lần nữa, băm không đổi, `smoke` kiểm OpenBao xanh.
  - **Chế độ đơn** (dự án tạm, không đụng `vnegov` và không đụng cây liên thông vừa dựng): `docker compose -p pki-don --env-file .env.dong-nai -f docker-compose.yml up -d openbao openbao-init` với `PKI_MODE=don` đặt trong shell. Mong đợi: thoát 0, gốc có `issuer === subject` và CN chứa `Gốc tự cấp`.
  - **Sai khoá**, trên cùng dự án `pki-don`: `OPENBAO_SEAL_KEY=$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n') PKI_MODE=don docker compose -p pki-don --env-file .env.dong-nai -f docker-compose.yml up -d --force-recreate openbao openbao-init`. Mong đợi: `openbao-init` thoát 1 với câu `OpenBao vẫn khoá...`. Nếu thay vào đó chính `openbao` dừng hoặc không healthy, ghi đúng hành vi đó vào ADR và README. Chạy lại không đặt biến, mong đợi thoát 0. Dọn dự án tạm bằng `docker compose -p pki-don --env-file .env.dong-nai -f docker-compose.yml rm -sf openbao openbao-init` rồi `docker volume rm pki-don_openbao-data pki-don_openbao-init pki-don_pki`.
  - **Bộ nhớ:** `docker stats --no-stream` của `hcm-openbao-1`. Ghi số đo vào ADR.
  - `ENV_FILE=.env.hcm ./scripts/smoke.sh` xanh.

- [ ] **Step 9: Chạy** `uvx reuse lint && cd app && npm test`. Mong đợi: xanh.

- [ ] **Step 10: Commit**

```bash
git add platform/openbao scripts docker-compose.yml app/compose.yml compose.no-llm.yml compose.source.yml .env.example COPYRIGHT.md README.md REUSE.toml docs/adr/0014-openbao.md docs/guides/nhieu-instance.md
git commit -m "feat: add OpenBao and the simulated certificate tree"
```

### Task 2: Gốc tin cậy và kiểm chuỗi

**Files:**
- Create: `app/server/trust.js`, `app/server/trust.test.js`, `app/server/testPki.js`
- Modify: `app/package.json`, `app/package-lock.json`, `COPYRIGHT.md`, `README.md`

**Interfaces:**
- Produces (`trust.js`):
  - `loadRoot(env = process.env, { readFile = readFileSync } = {}) -> X509Certificate`. Thứ tự: `NATIONAL_ROOT_CERT` (chuỗi `\n` viết tắt được đổi thành xuống dòng), `NATIONAL_ROOT_CERT_FILE`, `/pki/root.pem`. Ném `Error(`${biến} không phải chứng thư gốc hợp lệ`)` khi chứng thư không tự ký hoặc không có `ca`.
  - `parseChain(pem: string) -> X509Certificate[]`. Ném `TrustError('ngoai-goc')` khi không đọc được hoặc có hơn 3 khối.
  - `subjectOf(cert) -> { org, units: string[], cn, serialNumber, publisher, role, ward }`. `publisher` lấy từ `nha-phat-hanh:`, `role` (`'goi'|'giay'|null`) từ `vai-tro:`, `ward` từ `phuong:`. Bỏ thoát `\,`, `\+` của RFC 2253.
  - `fingerprintOf(cert) -> string`: 16 ký tự hex đầu của sha256 trên DER, chia nhóm 4 bằng `:`.
  - `verifyChain(chain: X509Certificate[], root: X509Certificate, { role, at = null }) -> ChainResult`, với `ChainResult = { signer, ca, path: [signer, ca], subject, publisher, validity: null | { cert, reason: 'het-han' | 'chua-hieu-luc' } }`. `publisher` lấy từ CA, không lấy từ người ký.
  - `class TrustError extends Error { code: 'ngoai-goc' | 'sai-vai-tro' | 'sai-nha-phat-hanh', name: string }`, trong đó `name` là CN để hiển thị.
  - `noRevocationData = async () => ({ status: 'chua-kiem' })`; `SIMULATED_LABEL = 'Gốc tin cậy mô phỏng'`.
  - `Revocation = { status: 'ok' | 'thu-hoi' | 'chua-kiem', cert?: X509Certificate, revokedAt?: Date }`; `trust = { root, revocationOf(path, { fetch: boolean }) -> Promise<Revocation> }`. Các task sau truyền đối tượng `trust` này.
- Produces (`testPki.js`, chỉ test dùng):
  - `makeTree({ now = new Date('2026-11-07T00:00:00Z') } = {}) -> Promise<Tree>`. `Tree` có `root`, `national.{ca, goi}`, `hcm.{ca, goi}`, `dongNai.{ca, goi}`, `foreign.{root, ca, goi}`, `ward(province, code, name)`. Mỗi nút là `{ cert: X509Certificate, pem, key: KeyObject }`. Cây giữ trong bộ nhớ của tiến trình.
  - `issueCert({ issuer, subject: { cn, o, ou, serialNumber }, ca, notBefore, notAfter, crlUrl }) -> node`.
  - `signerOf(leaf, ca) -> Signer`, cùng dạng với `ensureSigner` của Task 3.

- [ ] **Step 1: Thêm thư viện**

```bash
cd app && npm install --save-exact node-forge && npm view node-forge license && head -5 node_modules/node-forge/LICENSE
```

Ghi `COPYRIGHT.md` và README (chọn BSD-3-Clause). Khoá sinh bằng `generateKeyPairSync('rsa', { modulusLength: 2048 })` của `node:crypto` rồi đổi sang khoá forge qua PEM, vì forge sinh khoá RSA bằng JS rất chậm. CN có dấu dùng `valueTagClass: forge.asn1.Type.UTF8` và `forge.util.encodeUtf8`.

- [ ] **Step 2: Viết test hỏng**

```js
const NOW = new Date('2026-11-07T00:00:00Z')
const t = await makeTree({ now: NOW })
const chainOf = (leaf, ca) => [leaf.cert, ca.cert]

test('a package signer under the province CA chains to the root', () => {
  const r = verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'goi', at: NOW })
  assert.deepEqual([r.publisher, r.subject.cn, r.subject.role, r.validity], ['hcm', 'Sở TP.HCM', 'goi', null])
})
test('a chain from another root is refused', () => {
  assert.throws(() => verifyChain(chainOf(t.foreign.goi, t.foreign.ca), t.root.cert, { role: 'goi' }), { code: 'ngoai-goc' })
})
test('a trailing copy of the configured root is dropped, another self-signed top is refused', () => {
  verifyChain([...chainOf(t.hcm.goi, t.hcm.ca), t.root.cert], t.root.cert, { role: 'goi' })
  assert.throws(() => verifyChain([...chainOf(t.hcm.goi, t.hcm.ca), t.foreign.root.cert], t.root.cert, { role: 'goi' }), { code: 'ngoai-goc' })
})
test('the hcm CA cannot issue for dong-nai or for quoc-gia', () => {
  for (const ou of ['nha-phat-hanh:dong-nai', 'nha-phat-hanh:quoc-gia']) {
    const leaf = issueCert({ issuer: t.hcm.ca, subject: { cn: 'Giả', o: 'VNeGov (mô phỏng)', ou: [ou, 'vai-tro:goi'] } })
    assert.throws(() => verifyChain(chainOf(leaf, t.hcm.ca), t.root.cert, { role: 'goi' }), { code: 'sai-nha-phat-hanh' })
  }
})
test('a giay certificate cannot sign a package and the reverse', () => {
  assert.throws(() => verifyChain(chainOf(t.ward('hcm', '26740', 'Phường Sài Gòn'), t.hcm.ca), t.root.cert, { role: 'goi' }), { code: 'sai-vai-tro', name: 'UBND Phường Sài Gòn' })
  assert.throws(() => verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'giay' }), { code: 'sai-vai-tro' })
})
test('a CA as leaf, a non-CA as issuer, a leaf straight under the root, or three certificates are refused', () => {})
test('validity is checked at the instant given, notAfter included, and skipped when at is null', () => {
  const leaf = t.hcm.goi.cert
  assert.equal(verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'goi', at: new Date(leaf.validTo) }).validity, null)
  const late = verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'goi', at: new Date(Date.parse(leaf.validTo) + 1000) })
  assert.deepEqual([late.validity.reason, late.validity.cert.serialNumber], ['het-han', leaf.serialNumber])
  assert.equal(verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'goi', at: null }).validity, null)
})
test('a certificate seen before its notBefore is not yet valid, not expired', () => {
  const early = new Date(Date.parse(t.hcm.goi.cert.validFrom) - 60000)
  assert.equal(verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'goi', at: early }).validity.reason, 'chua-hieu-luc')
})
test('subjectOf reads Vietnamese, escaped commas and plus signs, and the ward code', () => {
  const leaf = issueCert({ issuer: t.hcm.ca, subject: { cn: 'UBND Phường Bình Hưng Hòa A, Khu 1+2', o: 'VNeGov (mô phỏng)', ou: ['nha-phat-hanh:hcm', 'vai-tro:giay'], serialNumber: 'phuong:26740' } })
  assert.deepEqual(subjectOf(leaf.cert), { org: 'VNeGov (mô phỏng)', units: ['nha-phat-hanh:hcm', 'vai-tro:giay'], cn: 'UBND Phường Bình Hưng Hòa A, Khu 1+2', serialNumber: 'phuong:26740', publisher: 'hcm', role: 'giay', ward: '26740' })
})
test('loadRoot prefers the content, then the file, then /pki/root.pem, and refuses a leaf', () => {
  assert.throws(() => loadRoot({ NATIONAL_ROOT_CERT: t.hcm.goi.pem }), { message: 'NATIONAL_ROOT_CERT không phải chứng thư gốc hợp lệ' })
  assert.equal(loadRoot({ NATIONAL_ROOT_CERT: t.root.pem.replaceAll('\n', '\\n') }).fingerprint256, t.root.cert.fingerprint256)
  assert.equal(loadRoot({}, { readFile: (p) => (p === '/pki/root.pem' ? t.root.pem : '') }).fingerprint256, t.root.cert.fingerprint256)
})
test('fingerprintOf gives four groups of four hex digits', () => { assert.match(fingerprintOf(t.root.cert), /^[0-9a-f]{4}(:[0-9a-f]{4}){3}$/) })
```

- [ ] **Step 3: Chạy** `cd app && npm test`. Mong đợi: FAIL, không có `./trust.js`.

- [ ] **Step 4: Làm `trust.js`.** Luật chuỗi theo mục 4 của spec. Độ sâu cố định là người ký cộng một CA dưới gốc (tối đa 3 tầng của spec vẫn đúng). `X509Certificate` không đọc được `pathLen`, nên cờ `ca` và độ sâu được kiểm trực tiếp:

```text
verifyChain(chain, root, { role, at }):
  if chain.length > 0 and chain.at(-1).raw equals root.raw: drop it
  if chain.length != 2: throw ngoai-goc(name of chain[0] or "?")
  [leaf, ca] = chain
  if leaf.ca or not ca.ca: throw ngoai-goc(leaf)
  for (cert, issuer) in [(leaf, ca), (ca, root)]:
    if cert.checkIssued(cert): throw ngoai-goc(leaf)            # a self-signed cert inside the chain is a foreign root
    if not cert.checkIssued(issuer) or not cert.verify(issuer.publicKey): throw ngoai-goc(leaf)
  s = subjectOf(leaf); p = subjectOf(ca).publisher
  if p is null or s.publisher != p: throw sai-nha-phat-hanh(leaf)  # identity comes from the CA signed at the ceremony
  if s.role != role: throw sai-vai-tro(leaf)
  validity = null
  if at: for cert in [leaf, ca, root]:
    if at < validFrom(cert): validity = { cert, reason: chua-hieu-luc }; break
    if at > validTo(cert):   validity = { cert, reason: het-han }; break
  return { signer: leaf, ca, path: [leaf, ca], subject: s, publisher: p, validity }
```

- [ ] **Step 5: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/server/trust.js app/server/trust.test.js app/server/testPki.js app/package.json app/package-lock.json COPYRIGHT.md README.md
git commit -m "feat: verify certificate chains against the configured root"
```

### Task 3: Client OpenBao và người ký

**Files:** Create `app/server/bao.js`, `app/server/bao.test.js`, `app/server/signer.js`, `app/server/signer.test.js`

**Interfaces:**
- Consumes: `parseChain`, `subjectOf` (Task 2).
- Produces (`bao.js`):
  - `createBao({ addr, token, fetch } = {}) -> Bao`. `addr` mặc định `process.env.OPENBAO_ADDR ?? 'http://openbao:8200'`. `token()` đọc `OPENBAO_TOKEN`, nếu không có thì đọc tệp `OPENBAO_TOKEN_FILE ?? '/pki/app-token'` ở **mỗi lần gọi**, vì mỗi lần khởi tạo cấp token mới.
  - `Bao = { read(path) -> data | null, write(path, body) -> data, list(path) -> string[], kvGet(path) -> { data, version } | null, kvPut(path, data, { cas }) -> number, raw(path) -> Buffer | null, health() -> { initialized, sealed }, renewSelf() -> void }`. Đường dẫn không có `/v1/` và `kv/data/`, client tự thêm. Header `X-Vault-Token`. 404 thành `null` hoặc `[]`. `raw` không gửi token.
  - `class BaoError extends Error { constructor(status, errors) }`, có hai trường `status`, `errors`: chữ lỗi không bao giờ chứa token. `isCasConflict(err) -> boolean` so đúng chữ lỗi ghi ở Step 8 của Task 1.
  - `waitForBao(bao, { seconds = Number(process.env.OPENBAO_WAIT_SECONDS ?? 120), intervalMs = 2000, sleep }) -> Promise<void>`: ném `Error(`OpenBao chưa sẵn sàng sau ${seconds} giây, app dừng`)`.
- Produces (`signer.js`):
  - `RENEW_DAYS = 30`
  - `ensureSigner(bao, { role, kvPath, commonName, serialNumber = null, now = () => new Date() }) -> Promise<Signer>`
  - `Signer = { key: KeyObject, cert: X509Certificate, certPem, chainPem, path: X509Certificate[], serial: string, notAfter: Date, sign(bytes: Buffer) -> string }`. `sign` là RSA-SHA256, trả base64. `chainPem` là người ký cộng CA, không có gốc.
  - `signManifest(bytes: Buffer, signer) -> string`
  - `wardSigner(bao, { code, name }) -> Promise<Signer>`: `role: 'giay'`, `kvPath: signers/giay/${code}`, `commonName: UBND ${name}`, `serialNumber: phuong:${code}`. Mã phường phải khớp `^\d{5}$`.

- [ ] **Step 1: Viết test hỏng.** OpenBao giả là một `fetch` ghi lại lời gọi và trả chứng thư của `testPki.js` ở `pki/issue/<role>`.

```js
test('bao sends the token read at call time and maps 404 to null', async () => {})
test('bao errors carry the status and the OpenBao errors but never the token', async () => {})
test('raw reads an unauthenticated path without a token', async () => {})
test('waitForBao gives up with the message after the bounded wait', async () => {
  await assert.rejects(waitForBao(downBao, { seconds: 1, intervalMs: 10, sleep: async () => {} }), { message: 'OpenBao chưa sẵn sàng sau 1 giây, app dừng' })
})
test('the first call issues and stores key, cert and chain with cas 0', async () => {
  const s = await ensureSigner(bao, { role: 'goi', kvPath: 'signers/goi', commonName: 'Sở TP.HCM' })
  assert.deepEqual(issued(calls), [{ path: 'pki/issue/goi', body: { common_name: 'Sở TP.HCM', exclude_cn_from_sans: true, private_key_format: 'pkcs8' } }])
  assert.equal(kvWrites(calls)[0].options.cas, 0)
  assert.equal(parseChain(s.chainPem).length, 2)
})
test('a later process reads the stored signer and issues nothing, so package bytes stay stable', async () => {})
test('a signer with less than 30 days left is reissued, one with exactly 30 days is kept', async () => {})
test('a revoked signer is reissued', async () => {}) // pki/cert/<serial> trả revocation_time > 0
test('two calls at once in one process issue once', async () => {
  const [a, b] = await Promise.all([wardSigner(bao, ward), wardSigner(bao, ward)])
  assert.equal(a.serial, b.serial); assert.equal(issued(calls).length, 1)
})
test('losing the cas race returns the certificate the other process stored', async () => {}) // kvPut ném xung đột CAS, đọc lại, trả bản đã lưu
test('signManifest verifies with the certificate key', () => {})
test('a ward code that is not five digits is refused before any call', async () => {})
test('OpenBao down rejects instead of returning a signer', async () => {})
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm.** Kiểm thu hồi bằng `bao.read(`pki/cert/${serial}`)` (`revocation_time > 0`). Các lời gọi cùng `kvPath` trong một tiến trình dùng chung một promise đang chạy, xong thì bỏ. Khi thua CAS thì đọc lại KV và trả bản đã lưu. Khoá của chứng thư vừa cấp bị bỏ đi, chưa lưu ở đâu cả.

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/server/bao.js app/server/bao.test.js app/server/signer.js app/server/signer.test.js
git commit -m "feat: issue and keep signing certificates in OpenBao"
```

---

## Lát 2: Ký và kiểm gói

### Task 4: Gói định dạng 2 thay khoá Ed25519

Đây là task lớn nhất của module. Nó không tách được: `readPackage` mới bắt buộc có gốc tin cậy, nên mọi nơi gọi nó, kể cả nguồn và danh mục, phải đổi cùng lúc để test còn xanh. Từ task này tới hết Task 6, `test-federation.sh` hỏng có chủ ý (nó còn thêm nguồn bằng dấu vân tay). Task 6 sửa và chạy lại nó.

**Files:**
- Create: `app/sql/007_signatures.sql`, `app/sql/tests/007_signatures_test.sql`
- Modify: `app/server/package.js`, `packageStore.js`, `nationalSource.js`, `sources.js`, `ld.js`, `routes/packages.js`, `index.js`, `app/compose.yml`, `compose.source.yml`, cùng các test `package.test.js`, `layers.test.js`, `packageStore.test.js`, `nationalSource.test.js`, `sources.test.js`, `ld.test.js`, `designer.test.js`, `routes/packages.test.js`

**Interfaces:**
- Consumes: `verifyChain`, `parseChain`, `fingerprintOf`, `loadRoot`, `noRevocationData`, `TrustError` (Task 2); `createBao`, `waitForBao`, `ensureSigner` (Task 3).
- Produces (`package.js`):
  - `FORMAT = 2`. `META` gồm `manifest.yaml`, `manifest.sig`, `manifest.chain.pem`.
  - `buildPackage(manifest, files, signer: { sign(Buffer) -> string, chainPem }) -> Buffer`
  - `verifySignature({ manifestBytes, signature, chainPem }, { root, at }) -> { signer: SignerInfo, path }`
  - `readPackage(gz, { root, at = null }) -> Package`, với `Package = { manifest, files, data, manifestBytes, signature, chainPem, sha256, signer: SignerInfo, path }` và `SignerInfo = { name, publisher, serial, fingerprint, notAfter: string, chainPem }`. `at` là `Date` khi nhận mới, `null` khi đọc lại gói đã giữ.
  - Bỏ `keyFromSeed`, `fingerprintOf`, `instanceKey`. `parseRef`, `formatRef`, `refOf`, `fileNameOf`, `compareVersions`, `bumpMinor` giữ nguyên.
- Produces (khác):
  - `createPackageStore({ gw, bffToken, putFile, getFile, sync, sources, log, trust, packageSigner })`. `ensureTrust` đổi thành `ensureSources()`: chỉ thêm dòng Nguồn quốc gia khi có `NATIONAL_SOURCE_URL`.
  - `buildNationalSource({ releases, readData, signer, publisher, root, held: Map<string, Buffer> }) -> { catalog, archives, built: string[] }`
  - `catalogLd({ publisher: { id, name }, packages })`, không còn `x:publicKey`.
  - `sources.preview(url) -> { publisher: { id, name }, packages: number }`; `sources.add({ url }, actor)`.
  - `buildApp(deps)` nhận `deps.trust`, `deps.packageSigner`.

- [ ] **Step 1: Viết test SQL hỏng** trong `007_signatures_test.sql` theo mẫu `006_packages_test.sql`. Test chèn một dòng `api.packages` với `publisher_id = 'chua-gap'` và mong là thành công. Test chèn `trusted_publishers` với `public_key` null, cũng thành công. Test `UPDATE api.packages SET revocation = 'x'` phải bị `check_violation`.

- [ ] **Step 2: Làm phần đầu của `007_signatures.sql`.** Khối `DO` tìm trong `pg_constraint` mọi khoá ngoại có `confrelid = 'api.trusted_publishers'::regclass` rồi `ALTER TABLE ... DROP CONSTRAINT`, nên chạy lại được. `ALTER TABLE api.trusted_publishers ALTER COLUMN public_key DROP NOT NULL`, `ADD COLUMN IF NOT EXISTS last_seen_at timestamptz`, `COMMENT` mới: sổ nhà phát hành đã từng thấy, không dùng để quyết định tin. `api.packages`: `ADD COLUMN IF NOT EXISTS signer jsonb`, `ADD COLUMN IF NOT EXISTS revocation text CHECK (revocation IN ('ok', 'chua-kiem'))`. Gói định dạng 1 của M02 trên stack demo giữ nguyên dòng; đọc lại chúng sẽ bị từ chối bằng câu định dạng cũ. Kết thúc bằng `NOTIFY pgrst, 'reload schema';`. Task 9 và Task 12 nối thêm vào tệp này, mỗi phần có test riêng trong cùng tệp test.

- [ ] **Step 3: Chạy** `docker compose --env-file .env.hcm up -d --force-recreate app-migrate && ENV_FILE=.env.hcm ./scripts/test-sql.sh`. Mong đợi: `SQL tests passed`.

- [ ] **Step 4: Viết test gói hỏng** (`package.test.js`; các test M02 về bố cục, manifest không an toàn, ref, SemVer giữ nguyên, chỉ đổi cách dựng gói):

```js
const t = await makeTree({ now: NOW })
const hcm = signerOf(t.hcm.goi, t.hcm.ca)
const trust = { root: t.root.cert, at: NOW }
const manifest = { dinh_dang: 2, ma: '2.000815', ten: 'Chứng thực bản sao', phien_ban: '1.0.0', lop: 'tinh', nha_phat_hanh: 'hcm', hieu_luc_tu: '2026-11-01', tham_dinh: false, dua_tren: { quoc_gia: null, tinh: null } }
const pack = (over = {}, signer = hcm) => buildPackage({ ...manifest, ...over }, new Map([['thu-tuc.yaml', Buffer.from('processingTime: P1D\n')]]), signer)
const SIG = 'Chữ ký không hợp lệ: gói đã bị thay đổi sau khi Sở TP.HCM ký'

test('a format 2 package reads back with its signer and keeps the chain out of files', () => {
  const pkg = readPackage(pack(), trust)
  assert.deepEqual([pkg.signer.name, pkg.signer.publisher], ['Sở TP.HCM', 'hcm'])
  assert.equal(pkg.files.has('manifest.chain.pem'), false)
})
test('one byte changed in the manifest names the signer', () => {
  assert.throws(() => readPackage(withManifestEdit(pack(), (m) => m.replace('1.0.0', '1.0.1')), trust), { status: 400, message: SIG })
})
test('a manifest edit that breaks the YAML still reports the signature, not the YAML', () => {
  assert.throws(() => readPackage(withManifestEdit(pack(), (m) => m.replace('ma:', 'm\u0000:')), trust), { message: SIG })
})
test('one byte changed in manifest.sig names the signer', () => {})
test('one byte changed in a file names the file', () => {
  assert.throws(() => readPackage(withFile(pack(), 'thu-tuc.yaml', Buffer.from('processingTime: P2D\n')), trust), { message: 'Tệp "thu-tuc.yaml" đã bị sửa: băm không khớp manifest' })
})
test('a chain under another root is refused', () => {
  assert.throws(() => readPackage(pack({}, signerOf(t.foreign.goi, t.foreign.ca)), trust), { message: 'Chứng thư của Sở TP.HCM không thuộc gốc tin cậy (mô phỏng) của instance này' })
})
test('an expired or not yet valid signer is refused on receipt and read when at is null', () => {})
test('a package claiming another publisher names both', () => {
  assert.throws(() => readPackage(pack({ nha_phat_hanh: 'dong-nai' }), trust), { message: 'Gói tự nhận là dong-nai nhưng được ký bởi hcm' })
})
test('a quoc-gia package signed by a province names both', () => {
  assert.throws(() => readPackage(pack({ lop: 'quoc-gia', nha_phat_hanh: 'quoc-gia' }), trust), { message: 'Gói tự nhận là quoc-gia nhưng được ký bởi hcm' })
})
test('the quoc-gia layer belongs to the quoc-gia publisher only', () => {
  assert.throws(() => readPackage(pack({ lop: 'quoc-gia' }), trust), { message: 'manifest.yaml không hợp lệ: lop quoc-gia chỉ dành cho nhà phát hành quoc-gia' })
})
test('a format 1 package is refused before anything else', () => {
  assert.throws(() => readPackage(formatOne(), trust), { message: 'Gói theo định dạng cũ, hãy ký lại bằng chứng thư mới' })
})
test('a giay certificate cannot sign a package', () => {
  assert.throws(() => readPackage(pack({}, signerOf(t.ward('hcm', '26740', 'Phường Sài Gòn'), t.hcm.ca)), trust), { message: 'Chứng thư của UBND Phường Sài Gòn không dùng để ký gói' })
})
test('a chain file that is not PEM or holds three certificates is refused', () => {})
```

`formatOne()` dựng một tar kiểu M02: không có `manifest.chain.pem`, `dinh_dang: 1`.

- [ ] **Step 5: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 6: Làm `package.js`.** `readPackage` theo đúng thứ tự sau, vì thứ tự quyết định thông báo:
  1. kiểm kích thước, giải nén;
  2. thiếu `manifest.chain.pem` thì báo câu định dạng cũ;
  3. thiếu `manifest.yaml` hoặc `manifest.sig` thì báo thiếu tệp;
  4. `verifySignature` (`parseChain` rồi `verifyChain` với `role: 'goi'`), sau đó `crypto.verify('sha256', manifestBytes, signer.publicKey, sig)`. Sai thì báo câu `SIG`. Hạn kiểm khi có `at`;
  5. parse YAML, `checkManifest` (`dinh_dang` phải là `2`, lớp `quoc-gia` chỉ đi với nhà phát hành `quoc-gia` và ngược lại);
  6. kiểm bố cục, kiểm băm từng tệp;
  7. so `manifest.nha_phat_hanh` với `publisher` của chuỗi.

  `TrustError` đổi thành `HttpError(400, ...)` theo bảng Chữ cố định.

- [ ] **Step 7: Viết test hỏng cho các nơi gọi**:

```js
// packageStore.test.js, với trust = { root, revocationOf } giả và packageSigner = signerOf(t.dongNai.goi, t.dongNai.ca)
test('install verifies the chain of a downloaded package with the current time', async () => {})
test('a held copy is read again without the time check, so rolling back to a package whose signer expired still works', async () => {})
test('a revoked signer on receipt is refused with the message and logs tu-choi', async () => {
  await assert.rejects(store.install({ upload: pkg }, 'quantri', {}), { message: 'Chứng thư của Sở TP.HCM đã bị thu hồi' })
})
test('without CRL data the install goes on, keeps revocation chua-kiem and the ledger reason says so', async () => {
  await store.install({ upload: pkg }, 'quantri', {})
  assert.equal(lastRow(calls, 'packages').revocation, 'chua-kiem')
  assert.equal(lastEvent(calls).reason, 'Chưa kiểm được thu hồi')
})
test('install never asks for a CRL from the network', async () => {}) // revocationOf luôn được gọi với { fetch: false }
test('accepting a package records its publisher with the signer name and certificate fingerprint', async () => {})
test('a source claiming quoc-gia serves a national package only when its chain goes through the quoc-gia CA', async () => {})
test('release builds a format 2 package with the instance signer chain', async () => {})
test('ensureSources adds the national source from NATIONAL_SOURCE_URL alone', async () => {})
// nationalSource.test.js
test('a release already held is served byte for byte and not rebuilt', () => {})
test('only missing releases are built and reported for storing', () => {})
// sources.test.js
test('adding a source needs only its address', async () => {})
test('a catalog without x:publicKey parses', () => {})
test('a source may call itself quoc-gia: the label decides nothing', async () => {})
// routes/packages.test.js
test('the public catalog carries no key', async () => {})
```

Các test M02 về ghim khoá và `KEY_CHANGED` bị xoá vì spec bỏ hẳn hành vi đó. Mỗi test xoá được ghi tên trong mô tả commit.

- [ ] **Step 8: Làm các nơi gọi.**
  - `packageStore.js`: `obtain` đánh dấu bản lấy từ kho (`held: true`). `verify` gọi `readPackage(bytes, { root, at: held ? null : new Date() })`. Với gói mới nhận, tiếp theo là `trust.revocationOf(pkg.path, { fetch: false })`: `thu-hoi` thì ném; `chua-kiem` thì ghi `revocation` và `reason` của sự kiện. `checkSigned` bị bỏ. `keep` ghi `signer` và `revocation`, rồi upsert `trusted_publishers` `{ id: signer.publisher, name: signer.name, fingerprint, public_key: null, added_by: actor, last_seen_at }`. `release` và `rebase` ký bằng `packageSigner`. `ownManifest` ghi `dinh_dang: 2`.
  - `nationalSource.js`: chạy trực tiếp thì gọi `createBao` và `waitForBao`, rồi `ensureSigner(bao, { role: 'goi', kvPath: 'signers/goi', commonName: NATIONAL.name })` và `loadRoot()`. Đọc các gói đã dựng bằng `bao.list('kv/metadata/packages')` và `kvGet`. Chỉ dựng bản còn thiếu, ghi bằng `kvPut('packages/<tệp>', { gz }, { cas: 0 })`.
  - `sources.js`: bỏ `isKey`, `KEY_CHANGED` và hai lỗi mạo danh. `refresh` không so khoá.
  - `ld.js`, `routes/packages.js`: bỏ `x:publicKey` và `fingerprint`.
  - `index.js`, phần chạy trực tiếp, trước `buildApp`: `loadRoot()` đầu tiên (gốc sai thì dừng ngay, chưa cần OpenBao), rồi `createBao()`, `waitForBao`, `trust = { root, revocationOf: noRevocationData }`, `packageSigner = await ensureSigner(bao, { role: 'goi', kvPath: 'signers/goi', commonName: instance().publisherName })`. `waitForPlatform` gọi `ensureSources()`.
  - `app/compose.yml` và `compose.source.yml`: truyền `NATIONAL_ROOT_CERT_FILE: ${NATIONAL_ROOT_CERT_FILE:-}`, `NATIONAL_ROOT_CERT: ${NATIONAL_ROOT_CERT:-}`, `OPENBAO_WAIT_SECONDS`. `loadRoot` coi chuỗi rỗng như không đặt.

- [ ] **Step 9: Chạy** `cd app && npm test`. Mong đợi: PASS. Rồi `docker compose --env-file .env.hcm up -d --build app`, `curl -s localhost:8100/packages/catalog.jsonld | jq 'has("x:publicKey")'`. Mong đợi: `false`, và log của `app` không có lỗi khởi động.

- [ ] **Step 10: Commit**

```bash
git add app/server app/sql app/compose.yml compose.source.yml
git commit -m "feat: sign and verify packages with the certificate chain"
```

### Task 5: Kho không còn ghim khoá, gỡ hạt khoá cũ

**Files:**
- Modify: `app/web/app/(main)/kho/page.js`, `app/web/app/(main)/kho/InstallDialog.js`, `app/server/packageStore.js`, `app/server/packageStore.test.js`, `scripts/init-env.sh`, `scripts/init-instance.sh`, `app/compose.yml`, `compose.source.yml`, `.env.example`, `README.md`, `docs/guides/nhieu-instance.md`, `CHANGELOG.md`

**Interfaces:**
- Consumes: `sources.preview`, `sources.add({ url })` (Task 4).
- Produces: `Available` bỏ `trusted`, thêm `seen: boolean` (nhà phát hành đã có trong sổ).

- [ ] **Step 1: Viết test hỏng**

```js
test('available lists packages of publishers never seen, marked seen false, and nothing asks to trust them first', async () => {})
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm.**
  - `available()` thay `trusted` bằng `seen`.
  - Thẻ **Nguồn**: thêm nguồn một bước (nhập địa chỉ, **Thêm nguồn**). Dòng xem trước chỉ còn mã tự khai của nguồn và số gói, kèm câu `Nguồn chỉ là đường vận chuyển: mỗi gói được kiểm chuỗi chứng thư tới gốc tin cậy mô phỏng khi cài`. Bỏ khối dấu vân tay và lớp `kho-fp` nếu không còn ai dùng.
  - Thẻ **Tìm gói**: bỏ nhánh `Cần tin cậy nhà phát hành ở thẻ Nguồn` và chip tin cậy. Thêm chip `Chữ ký kiểm khi cài`.
  - `InstallDialog.js`: nhãn bước `verify` đổi thành `Kiểm chuỗi chứng thư và chữ ký`.

- [ ] **Step 4: Gỡ hạt khoá.**
  - `init-env.sh`: bỏ dòng `PACKAGE_SIGNING_SEED`.
  - `init-instance.sh`: bỏ `PACKAGE_SIGNING_SEED` trong `create_env`, bỏ khối `docker run node:22-alpine` tính khoá công khai, bỏ `NATIONAL_PUBLIC_KEY`. Giữ `NATIONAL_SOURCE_URL`. Dòng thừa trong các `.env.<id>` cũ vô hại vì không ai đọc.
  - `app/compose.yml`, `compose.source.yml`: bỏ hai biến.
  - `.env.example`, bảng cấu hình của README, `nhieu-instance.md`: bỏ hai biến.
  - `CHANGELOG.md` mục `[Unreleased]`: tin cậy neo vào gốc, nguồn không còn ghim khoá, gói định dạng 1 bị từ chối, `PACKAGE_SIGNING_SEED` bị gỡ, cần `OPENBAO_SEAL_KEY` (máy đã có `.env` chạy lại `./scripts/init-env.sh`).

- [ ] **Step 5: Chạy** `grep -rn 'PACKAGE_SIGNING_SEED\|NATIONAL_PUBLIC_KEY\|keyFromSeed\|fingerprint' app scripts *.yml .env.example README.md docs/guides --exclude-dir=node_modules`. Mong đợi: chỉ còn `fingerprint` của chứng thư (`trust.js`, `packageStore.js`, cột `trusted_publishers`). Rồi `cd app && npm test`, `docker compose --env-file .env.dong-nai up -d --build app`, mở `http://localhost:8200/kho`, xem thẻ Nguồn và thẻ Tìm gói ở 390px, chạy checklist của `DESIGN.md`.

- [ ] **Step 6: Commit**

```bash
git add app/web app/server scripts app/compose.yml compose.source.yml .env.example README.md docs/guides CHANGELOG.md
git commit -m "feat: add sources by address and drop the Ed25519 seed"
```

### Task 6: Thay gốc qua `.env` và kịch bản liên thông theo chứng thư

**Files:**
- Create: `docs/guides/thay-goc-tin-cay.md`
- Modify: `scripts/test-federation.sh`, `.env.example`, `README.md`

**Interfaces:**
- Consumes: `./scripts/pki-ceremony.sh` (Task 1), `readPackage(gz, { root })`, `ensureSigner`, `createBao` (Task 3, Task 4), `platform/openbao/init.sh` với `PKI_DIR`, `INIT_DIR`, `BAO_TOKEN`.

- [ ] **Step 1: Sửa `test-federation.sh`.**
  - Danh sách xoá volume của `hcm` và `dong-nai` thêm `${id}_openbao-data ${id}_openbao-init ${id}_pki`. `quoc-gia` giữ gốc của nó qua các lần chạy.
  - Khởi động `quoc-gia` bằng `up -d --build`. Với mỗi tỉnh: `up -d openbao openbao-init`, `./scripts/pki-ceremony.sh $id`, rồi `up -d --build`. Gọi `up -d` liền một lần sẽ treo tới hết `PKI_WAIT_SECONDS`.
  - Thêm nguồn bằng `{"url": ...}`, bỏ hai bước `preview` lấy dấu vân tay.
  - Bỏ `and .trusted` khỏi hai bộ lọc `jq`.
  - Các `node -e` gọi `readPackage` truyền `{ root: loadRoot() }`.
  - **Kịch bản 1:** dựng lại gói `2.000815/hcm@1.0.0` với manifest đổi đúng một byte (`phien_ban: 1.0.0` thành `1.0.1`), chữ ký và chuỗi giữ nguyên. Tải lên Đồng Nai. `check` câu `Chữ ký không hợp lệ: gói đã bị thay đổi sau khi Sở TP.HCM ký`, `services_hash` không đổi, số `tu-choi` tăng 1.
  - **Kịch bản 2:** dựng một OpenBao thử:

```bash
docker run -d --rm --name vnegov-goc-thu --network vnegov-federation -e BAO_DEV_ROOT_TOKEN_ID=thu openbao/openbao:2.7.2@sha256:5046911075e137e154ce49ab051502f4ec7cf367d484ae4a4dce665d9b90561f server -dev
docker run --rm --network vnegov-federation -e BAO_ADDR=http://vnegov-goc-thu:8200 -e BAO_TOKEN=thu -e PKI_MODE=don -e INSTANCE_ID=hcm -e INSTANCE_NAME=TP.HCM -e PKI_BASE_URL=http://vnegov-goc-thu:8200 -e PKI_DIR=/tmp/pki -e INIT_DIR=/tmp/init -v "$PWD/platform/openbao:/openbao-scripts:ro" --entrypoint sh openbao/openbao:2.7.2@sha256:5046911075e137e154ce49ab051502f4ec7cf367d484ae4a4dce665d9b90561f /openbao-scripts/init.sh
```

    Sau đó `stack hcm run --rm --no-deps -T -e OPENBAO_ADDR=http://vnegov-goc-thu:8200 -e OPENBAO_TOKEN=thu app node --input-type=module -e '...'` ký lại tệp của gói HCM bằng `ensureSigner` trên OpenBao thử. Tải lên Đồng Nai. `check` câu `Chứng thư của Sở TP.HCM không thuộc gốc tin cậy (mô phỏng) của instance này`. Cuối cùng `docker stop vnegov-goc-thu`, và `trap` dọn container này cả khi script dừng giữa chừng.
  - **Gốc thay qua biến:** `NATIONAL_ROOT_CERT="$(chứng thư CA của dong-nai)" stack dong-nai run --rm --no-deps -T app node server/index.js`. `check` mã thoát khác 0 và log có `NATIONAL_ROOT_CERT không phải chứng thư gốc hợp lệ`.
  - Kịch bản 7 (cài dưới 30 giây khi Nguồn quốc gia tắt) giữ nguyên.

- [ ] **Step 2: Chạy** `./scripts/test-federation.sh`. Mong đợi: mọi `check` xanh và in số giây cài. Vượt 30 giây thì tìm nguyên nhân gốc, không nới ngưỡng.

- [ ] **Step 3: Viết `docs/guides/thay-goc-tin-cay.md`.**
  - đặt `NATIONAL_ROOT_CERT` (PEM, viết `\n` trên một dòng) hoặc `NATIONAL_ROOT_CERT_FILE` (gắn tệp qua `compose.local.yml`);
  - cấp lại CA và người ký từ gốc mới bằng các bước tay, cách nhập chứng thư người ký thật vào KV (ngoài phạm vi tự động);
  - Adobe Reader sẽ báo chưa xác minh được danh tính, vì gốc mô phỏng không có trong danh sách tin cậy của trình đọc.

  README dẫn tới tài liệu này.

- [ ] **Step 4: Chạy** `uvx reuse lint && cd app && npm test`. Mong đợi: xanh.

- [ ] **Step 5: Commit**

```bash
git add scripts/test-federation.sh docs/guides/thay-goc-tin-cay.md .env.example README.md
git commit -m "test: check package signatures across the three stacks"
```

Xong task này, báo người dùng: lát 1 và 2 đã xong, số giây cài đo được, kịch bản 1, 2, 7 xanh. Hỏi có push và mở PR không.

---

## Lát 3: PAdES

### Task 7: Spike thư viện PAdES và kiểm chữ ký (ADR 0015)

Giới hạn thời gian: **một ngày làm việc**. Câu hỏi của spike: `pkijs` có chạy được trên Node 22 ESM cho ba việc không: kiểm CMS, đọc và kiểm chữ ký CRL, và tạo CRL trong test. Sự thật đã kiểm từ tarball:
  - `node-forge` 1.4.3 không kiểm được PKCS#7 (`lib/pkcs7.js:380` ném `not yet implemented`) và không có CRL;
  - `@signpdf` 4.0.0 là CommonJS, cần Node 22 trở lên, và không có hàm kiểm chữ ký;
  - `P12Signer` chỉ đọc `pkcs8ShroudedKeyBag`, ký SHA-256 với thuộc tính `contentType`, `signingTime`, `messageDigest`, không có ESS signing-certificate-v2;
  - `extractSignature` chỉ lấy `/ByteRange` đầu tiên và không kiểm phạm vi ký.

Không đạt trong thời gian thì dùng đường dự phòng: forge đọc ASN.1, `node:crypto` kiểm chữ ký. Hai đường đều không đạt thì dừng và báo người dùng.

**Files:**
- Create: `app/server/pades.js`, `app/server/pades.test.js`, `app/server/crl.js`, `app/server/crl.test.js`, `docs/adr/0015-ky-pades.md`
- Modify: `app/server/testPki.js`, `app/package.json`, `app/package-lock.json`, `COPYRIGHT.md`, `README.md`

**Interfaces:**
- Consumes: `verifyChain`, `subjectOf`, `SIMULATED_LABEL`, `Revocation` (Task 2), `Signer` (Task 3).
- Produces:
  - `addSignaturePlaceholder(pdfDoc, { signerName, location, signedAt, rect: [x1, y1, x2, y2] })`: gọi `pdflibAddPlaceholder` với `subFilter: SUBFILTER_ETSI_CADES_DETACHED` và `widgetRect: rect`.
  - `signPdf(pdf: Buffer, signer: Signer, { signedAt }) -> Promise<Buffer>`
  - `verifyPdf(pdf: Buffer, { root, revocationOf, at = new Date() }) -> Promise<PdfVerdict>`
  - `PdfVerdict = { integrity: 'nguyen-ven' | 'bi-sua' | 'khong-co-chu-ky', trusted: boolean, signer: { name, ward, province, publisher, serial, notAfter } | null, chain: [{ name, notAfter }], validity: null | { reason, at }, revocation: { status, revokedAt }, verdict: 'hop-le' | 'canh-bao' | 'khong-hop-le', messages: string[], label: 'Gốc tin cậy mô phỏng' }`. `chain` gồm người ký, CA, gốc.
  - `crl.js`: `parseCrl(der: Buffer, issuer: X509Certificate) -> { thisUpdate: Date, nextUpdate: Date | null, revoked: Map<string, Date> }`. Khoá của `revoked` là số sê-ri hex chữ hoa như `X509Certificate.serialNumber`. Ném khi chữ ký CRL sai hoặc tên nơi phát không khớp. `crlUrlsOf(cert: X509Certificate) -> string[]` (phần mở rộng 2.5.29.31).
  - `testPki.js`: `makeCrl({ issuer, revoked: [{ serial, at }], thisUpdate, nextUpdate }) -> Buffer`.

- [ ] **Step 1: Thêm thư viện**

```bash
cd app && npm install --save-exact @signpdf/signpdf@4.0.0 @signpdf/placeholder-pdf-lib@4.0.0 @signpdf/signer-p12@4.0.0 @signpdf/utils@4.0.0 pkijs@4.0.1 asn1js@4.0.0
for p in @signpdf/signpdf @signpdf/placeholder-pdf-lib @signpdf/signer-p12 @signpdf/utils pkijs asn1js; do npm view "$p" license; done
```

Mong đợi: MIT cho bốn gói `@signpdf`, BSD-3-Clause cho `pkijs` và `asn1js`. Đọc `LICENSE` trong `node_modules` của từng gói. Ghi `COPYRIGHT.md`, README, đoạn Transitive.

- [ ] **Step 2: Kiểm dạng import ESM**

```bash
node --input-type=module -e "import * as s from '@signpdf/signpdf'; import * as p from '@signpdf/placeholder-pdf-lib'; import * as k from '@signpdf/signer-p12'; import * as u from '@signpdf/utils'; import * as j from 'pkijs'; console.log(Object.keys(s), Object.keys(p), Object.keys(k), 'SUBFILTER_ETSI_CADES_DETACHED' in u, 'SignedData' in j)"
```

Chạy trong `app/`. Ghi các tên import được vào ADR (dự kiến `SignPdf`, `pdflibAddPlaceholder`, `P12Signer`). `pades.js` dùng đúng các tên đó.

- [ ] **Step 3: Viết bảng kiểm thử hỏng** (`pades.test.js`, `crl.test.js`):

```js
const t = await makeTree({ now: NOW })
const ward = t.ward('hcm', '26740', 'Phường Sài Gòn')
const signed = await signPdf(await samplePdf(), signerOf(ward, t.hcm.ca), { signedAt: NOW })
const opts = { root: t.root.cert, revocationOf: async () => ({ status: 'ok' }), at: NOW }

test('valid: intact, trusted, signer and ward read from the certificate', async () => {
  const v = await verifyPdf(signed, opts)
  assert.deepEqual([v.integrity, v.trusted, v.verdict, v.signer.name, v.signer.ward, v.label], ['nguyen-ven', true, 'hop-le', 'UBND Phường Sài Gòn', '26740', 'Gốc tin cậy mô phỏng'])
})
test('a byte flipped inside the signed range', async () => {
  const v = await verifyPdf(flip(signed, 400), opts)
  assert.deepEqual([v.integrity, v.verdict, v.messages[0]], ['bi-sua', 'khong-hop-le', 'Tài liệu đã bị sửa sau khi ký'])
})
test('a byte flipped inside the signature DER, not its zero padding', async () => {}) // vị trí lấy từ độ dài ở header SEQUENCE
test('a signature under another root', async () => {
  const v = await verifyPdf(await signPdf(await samplePdf(), signerOf(t.foreign.goi, t.foreign.ca), { signedAt: NOW }), opts)
  assert.deepEqual([v.trusted, v.verdict], [false, 'khong-hop-le'])
  assert.match(v.messages[0], /không thuộc gốc tin cậy \(mô phỏng\) của instance này$/)
})
test('an expired certificate is a warning, with its date', async () => {
  const v = await verifyPdf(signed, { ...opts, at: new Date(Date.parse(ward.cert.validTo) + 86400e3) })
  assert.equal(v.verdict, 'canh-bao'); assert.match(v.messages[0], /^Chứng thư hết hạn lúc \d{2}\/\d{2}\/\d{4}$/)
})
test('a revoked certificate read from a real CRL', async () => {
  const crl = parseCrl(makeCrl({ issuer: t.hcm.ca, revoked: [{ serial: ward.cert.serialNumber, at: NOW }], thisUpdate: NOW, nextUpdate: new Date(Date.parse(NOW) + 7 * 86400e3) }), t.hcm.ca.cert)
  const v = await verifyPdf(signed, { ...opts, revocationOf: async () => ({ status: crl.revoked.has(ward.cert.serialNumber) ? 'thu-hoi' : 'ok', revokedAt: NOW }) })
  assert.equal(v.verdict, 'khong-hop-le'); assert.match(v.messages[0], /^Chứng thư đã bị thu hồi lúc /)
})
test('unchecked revocation is never green', async () => {
  assert.deepEqual((await verifyPdf(signed, { ...opts, revocationOf: async () => ({ status: 'chua-kiem' }) })).messages, ['Chưa kiểm được thu hồi'])
})
test('bytes appended after signing, as an incremental update would', async () => {}) // bi-sua
test('a second signature dictionary appended after the first', async () => {}) // bi-sua
test('a PDF without a signature', async () => {}) // khong-co-chu-ky, 'Tệp không có chữ ký số'
test('a package certificate cannot sign a document', async () => {}) // 'Chứng thư của Sở TP.HCM không dùng để ký giấy'
test('revocationOf is not called when the chain does not reach the root', async () => {})
test('parseCrl refuses a CRL signed by another CA', () => {})
test('crlUrlsOf reads the distribution point', () => {}) // issueCert({ crlUrl })
test('the signature of a two-certificate chain fits the default placeholder', async () => {})
```

`samplePdf()` dựng một trang bằng pdf-lib rồi gọi `addSignaturePlaceholder`.

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 5: Làm `signPdf`.** Dựng PKCS#12 trong bộ nhớ bằng `forge.pkcs12.toPkcs12Asn1(key, [leaf, ca], passphrase, { algorithm: '3des' })`, với passphrase ngẫu nhiên cho mỗi lần ký (không được null vì `P12Signer` chỉ đọc khoá bọc mã). Ký bằng `P12Signer`. Bước này kiểm lại xem `pdfDoc.save({ useObjectStreams: false })` có cần không, và ghi kết quả vào ADR.

- [ ] **Step 6: Làm `verifyPdf`.** Phần kiểm vùng ký, theo spike chọn thư viện CMS:

```text
verifyPdf(pdf, { root, revocationOf, at }):
  ranges = every '/ByteRange' in pdf
  if none: return khong-co-chu-ky
  if more than one: return bi-sua                      # a second signature or a re-signed incremental update
  [a, b, c, d] = strict /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/
  if a != 0 or b <= 0 or c <= b or c + d != pdf.length: return bi-sua   # anything after the signed bytes
  gap = pdf[b, c); require gap = '<' hex* '>'
  der = hex(gap) cut to the length in its SEQUENCE header
  signed = pdf[0, b) + pdf[c, c + d)
  cms = SignedData(der); require one SignerInfo, digest sha256
  require messageDigest attribute == sha256(signed)       else bi-sua
  require RSA signature over DER(SET of signed attributes) with the leaf key   else bi-sua
  leaf = certificate matching the SignerInfo issuer and serial; chain = [leaf, others]
  r = verifyChain(chain, root, { role: 'giay', at })     # ngoai-goc -> trusted false, khong-hop-le; no CRL fetch
  revocation = await revocationOf(r.path, { fetch: true })
  verdict = worst of: validity -> canh-bao; chua-kiem -> canh-bao; thu-hoi -> khong-hop-le
```

- [ ] **Step 7: Chạy** `cd app && npm test`. Mong đợi: PASS cả bảng.

- [ ] **Step 8: Viết ADR 0015**:
  - các thư viện, phiên bản, giấy phép đã đọc;
  - vì sao `pkijs` (hoặc đường dự phòng) với kết quả từng ô của bảng;
  - dạng import ESM;
  - chữ ký là CAdES detached với `SubFilter ETSI.CAdES.detached` nhưng không có ESS signing-certificate-v2 và không có dấu thời gian, nên chưa phải PAdES B-B đầy đủ (tài liệu nói "chữ ký CAdES tách rời trong PDF");
  - Adobe Reader báo chưa xác minh được danh tính;
  - phương án đã loại: `node-forge` để kiểm (không làm được), tự viết `Signer`, Transit.

- [ ] **Step 9: Commit**

```bash
git add app/server/pades.js app/server/pades.test.js app/server/crl.js app/server/crl.test.js app/server/testPki.js app/package.json app/package-lock.json COPYRIGHT.md README.md docs/adr/0015-ky-pades.md
git commit -m "feat: sign and verify PDF signatures"
```

### Task 8: Ký giấy kết quả bằng chứng thư UBND phường

**Files:**
- Modify: `app/server/issuing.js`, `app/server/issuing.test.js`, `app/server/documents.js`, `app/server/documents.test.js`, `app/server/index.js`

**Interfaces:**
- Consumes: `wardSigner` (Task 3), `addSignaturePlaceholder`, `signPdf` (Task 7).
- Produces:
  - `renderConfirmation({ ..., signature: { signerName, signedAt } }) -> Promise<{ bytes: Buffer, signatureRect: [x1, y1, x2, y2] }>`: PDF đã có chỗ ký, chưa ký.
  - `signatureLines({ signerName, signedAt }) -> string[]`, trả đúng `['Ký số bởi: ' + signerName, 'Gốc tin cậy mô phỏng', 'Thời điểm ký: ' + dd/mm/yyyy HH:mm]` (giờ Việt Nam).
  - `issue(job, vars, io = { gw, bffToken, putFile, signerFor })`, với `signerFor(ward: { code, name }) -> Promise<Signer>`.

- [ ] **Step 1: Viết test hỏng**

```js
test('issue signs with the ward certificate and stores only the signed PDF', async () => {
  await issue(job, vars, io)
  const [[key, pdf]] = puts
  assert.equal(key, `documents/${id}.pdf`)
  const v = await verifyPdf(pdf, { root: t.root.cert, revocationOf: async () => ({ status: 'ok' }), at: new Date() })
  assert.deepEqual([v.integrity, v.signer.ward, v.signer.name], ['nguyen-ven', '26740', 'UBND Phường Sài Gòn'])
  assert.equal(rpcBody(calls, 'issue_document').p.pdf_sha256, sha256Hex(pdf))
})
test('OpenBao down: nothing is stored, no ledger row, the job gets the system error', async () => {
  const result = await issueHandler(log, { findIssued: async () => null, issue: (j, v) => issue(j, v, { ...io, signerFor: async () => { throw new BaoError(503, ['sealed']) } }) })(job, vars)
  assert.deepEqual(result, notIssuedResult('Lỗi hệ thống khi cấp giấy, vui lòng duyệt lại'))
  assert.equal(puts.length, 0); assert.equal(rpcCalls(calls, 'issue_document').length, 0)
})
test('a retry after a committed issue signs nothing again', async () => {})
test('the visible block reads the signer, the simulated root and the time', () => {
  assert.deepEqual(signatureLines({ signerName: 'UBND Phường Sài Gòn', signedAt: new Date('2026-11-07T07:05:00Z') }), ['Ký số bởi: UBND Phường Sài Gòn', 'Gốc tin cậy mô phỏng', 'Thời điểm ký: 07/11/2026 14:05'])
})
test('the signature block sits inside the page and clear of the QR block and the body', async () => {})
test('a long Vietnamese holder and ward name still render, fit and verify', async () => {}) // 'Nguyễn Thị Ánh Tuyết Hoàng Phương Bảo Ngọc', 'Phường Bình Hưng Hòa A'
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm.**
  - `renderConfirmation` vẽ khối chữ ký nhìn thấy theo `signatureLines`, ở một hình chữ nhật không chồng lên khối QR hay phần thân (hình dạng do người làm chọn), rồi gọi `addSignaturePlaceholder` với `rect` là đúng hình chữ nhật đó.
  - `issue()`: `signerFor({ code: vars.wardCode, name: ward.name })` chạy **trước** khi dựng PDF. Sau đó dựng PDF, `signPdf`, `putFile` bản đã ký, và `pdf_sha256` lấy từ bản đã ký. QR và dòng `BẢN DEMO` giữ nguyên.
  - `index.js`: `issueHandler(app.log)` nhận `io` có `signerFor: (w) => wardSigner(bao, w)`.

- [ ] **Step 4: Chạy** `cd app && npm test`, rồi `docker compose --env-file .env.hcm up -d --build app && ENV_FILE=.env.hcm ./scripts/e2e.sh`. Mong đợi: xanh. Mở PDF tải về trong trình đọc, thấy khối chữ ký đúng chỗ và đọc được.

- [ ] **Step 5: Commit**

```bash
git add app/server
git commit -m "feat: sign issued certificates with the ward certificate"
```

### Task 9: Kiểm tệp PDF công khai và trang `/v`

**Files:**
- Create: `app/server/routes/verify.test.js`, `app/web/lib/verdict.js`, `app/web/lib/verdict.test.js`
- Modify: `app/server/routes/documents.js`, `app/server/index.js`, `app/sql/007_signatures.sql`, `app/sql/tests/007_signatures_test.sql`, `app/web/app/v/Verification.js`, `app/web/app/v/page.js`, `scripts/e2e.sh`

**Interfaces:**
- Consumes: `verifyPdf` (Task 7), `trust` (Task 4).
- Produces:
  - `POST /public/verify-pdf` (thân `application/pdf`, tối đa 10 MB, 10 lần một phút) trả `{ signature: PdfVerdict, inLedger: boolean, ledger: VerifyDocument | null }`. `ledger` là kết quả `verify_document` khi băm khớp, chỉ có họ tên viết tắt.
  - `GET /public/verify/:id` thêm `signature: PdfVerdict | null`, kiểm trên PDF đã lưu.
  - `GET /v` phục vụ `v.html`, không cần đăng nhập.
  - `overall(ledgerStatus: string | null, signatureVerdict: string | null) -> { level: 0 | 1 | 2, label: 'HỢP LỆ' | 'CẦN LƯU Ý' | 'KHÔNG HỢP LỆ' }`. Sổ: `hop-le` là 0, `het-han` và `da-thu-hoi` là 2. Chữ ký: `hop-le` là 0, `canh-bao` là 1, `khong-hop-le` là 2.

- [ ] **Step 1: Viết test SQL hỏng:** chỉ mục `documents_pdf_sha256_idx` có trong `pg_indexes`. Thêm `CREATE INDEX IF NOT EXISTS documents_pdf_sha256_idx ON api.documents (pdf_sha256)` vào `007`. Không đổi `issue_document` hay `document_event_hash`. Kết quả kiểm chữ ký không bao giờ được lưu: nó tính lại mỗi lần, và bảng `documents` chỉ thêm.

- [ ] **Step 2: Chạy** `docker compose --env-file .env.hcm up -d --force-recreate app-migrate && ENV_FILE=.env.hcm ./scripts/test-sql.sh`. Mong đợi: `SQL tests passed`.

- [ ] **Step 3: Viết test hỏng**

```js
test('a PDF signed in another province under the same root verifies and is not in this ledger', async () => {
  const res = await inject('POST', '/public/verify-pdf', dongNaiPdf, 'application/pdf')
  assert.deepEqual([res.json().signature.integrity, res.json().signature.trusted, res.json().inLedger, res.json().signature.label], ['nguyen-ven', true, false, 'Gốc tin cậy mô phỏng'])
})
test('one byte changed answers bi-sua with the message', async () => {})
test('a PDF of this ledger brings its status and only the abbreviated holder', async () => {})
test('the upload is never stored', async () => {}) // putFile không được gọi
test('over 10 MB answers 413 and the eleventh call in a minute answers 429', async () => {})
test('with no revocation data the answer is a warning, never hop-le', async () => {})
test('verify/:id carries the signature of the stored PDF', async () => {})
test('GET /v answers the page without login', async () => {})
test('overall takes the worse of ledger and signature', () => {
  assert.deepEqual(overall('hop-le', 'canh-bao'), { level: 1, label: 'CẦN LƯU Ý' })
  assert.deepEqual(overall('da-thu-hoi', 'hop-le'), { level: 2, label: 'KHÔNG HỢP LỆ' })
  assert.deepEqual(overall(null, 'hop-le'), { level: 0, label: 'HỢP LỆ' })
})
```

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 5: Làm.**
  - Route dùng parser `application/pdf` đã có. Băm sha256 của tệp tải lên được tra bằng `/data/documents?pdf_sha256=eq.<hex>&select=id`.
  - `Verification.js`: id rỗng khi đường dẫn là `/v` hoặc `/v/`. Khi đó trang chỉ hiện ô kéo thả. Thả tệp thì gửi tới `/public/verify-pdf` và câu chú thích đổi thành `Tệp được gửi lên máy chủ để kiểm chữ ký số, không được lưu lại`.
  - Kết quả có hai khối, **Tình trạng giấy** (sổ) và **Chữ ký số**: người ký, phường, tỉnh, chuỗi, hạn, thu hồi, nhãn `Gốc tin cậy mô phỏng`, và `Có trong sổ của instance này` hoặc `Không có trong sổ của instance này`. Phía trên là kết quả tổng hợp theo `overall`.
  - `e2e.sh`: `check` rằng `/public/verify/$doc` có `.signature.integrity == "nguyen-ven"`. Tải PDF về rồi `POST /public/verify-pdf`, `check` `inLedger` là `true`.

- [ ] **Step 6: Chạy** `cd app && npm test && cd .. && docker compose --env-file .env.hcm up -d --build app && ENV_FILE=.env.hcm ./scripts/e2e.sh`. Mong đợi: xanh. Xem `/v/<mã>` và `/v` ở 390px, chạy checklist của `DESIGN.md`.

- [ ] **Step 7: Commit**

```bash
git add app/server app/sql app/web scripts/e2e.sh
git commit -m "feat: verify signed PDFs on the public page"
```

---

## Lát 4: Kho và bí mật

### Task 10: Kết quả kiểm chữ ký trên Kho

**Files:** Modify `app/server/packageStore.js`, `app/server/packageStore.test.js`, `app/web/app/(main)/kho/page.js`

**Interfaces:**
- Consumes: cột `signer`, `revocation` (Task 4).
- Produces: `installed().packages[].package.signer = { name, publisher, fingerprint, notAfter, revocation } | null`. Task 13 nối thêm `notes`.

- [ ] **Step 1: Viết test hỏng**

```js
test('installed carries the signer, its fingerprint, its expiry and the revocation state at receipt', async () => {})
test('a package held before 007 has signer null and the page says the format is old', async () => {})
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm.** Thẻ **Đã cài**: mỗi gói có dòng người ký (`Sở TP.HCM`, `nha-phat-hanh:hcm`), dấu vân tay, `Hết hạn ngày dd/mm/yyyy`, chip `Chưa kiểm được thu hồi` khi `revocation` là `chua-kiem`, và nhãn `Gốc tin cậy mô phỏng`.

- [ ] **Step 4: Chạy** `cd app && npm test`, `docker compose --env-file .env.dong-nai up -d --build app`, xem `/kho` thẻ Đã cài ở 390px, chạy checklist.

- [ ] **Step 5: Commit**

```bash
git add app/server app/web
git commit -m "feat: show package signers in the repository"
```

### Task 11: Bí mật của `app` vào OpenBao

**Files:**
- Create: `app/server/secrets.js`, `app/server/secrets.test.js`
- Modify: `app/server/platform.js`, `app/server/platform.test.js`, `app/server/index.js`, `app/compose.yml`, `docs/adr/0014-openbao.md`, `README.md`

**Interfaces:**
- Consumes: `createBao`, `waitForBao` (Task 3). KV `app/bff` do `init.sh` ghi (Task 1).
- Produces: `loadAppSecrets(bao) -> Promise<void>`; `appSecret(name: 'bffClientSecret') -> string`, ném `Error('Bí mật của app chưa được nạp từ OpenBao')` khi chưa nạp.

- [ ] **Step 1: Viết test hỏng**

```js
test('bffToken uses the secret read from OpenBao even when BFF_CLIENT_SECRET is set', async () => {})
test('appSecret before loading throws instead of falling back to the environment', () => {})
test('a missing app/bff entry fails loading with the KV path in the message', async () => {})
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm.** `platform.js`: `bffToken = () => serviceToken('vnegov-bff', appSecret('bffClientSecret'))`. `index.js` gọi `loadAppSecrets(bao)` sau `waitForBao`, trước `buildApp`. `app/compose.yml`: gỡ `BFF_CLIENT_SECRET` khỏi `app`; Keycloak và `openbao-init` vẫn nhận nó. ADR 0014 và README ghi danh sách: chuyển `BFF_CLIENT_SECRET` (chỉ `app` đọc). Ở lại `.env`:
  - `POSTGRES_PASSWORD`, `AUTHENTICATOR_PASSWORD`, `KEYCLOAK_DB_PASSWORD`, `KEYCLOAK_ADMIN_PASSWORD`, `GATEWAY_CLIENT_SECRET`, `DEMO_USER_PASSWORD`, `FLOWABLE_*`: phải có trước khi OpenBao chạy;
  - `BFF_CLIENT_SECRET`: giá trị gốc, vì Keycloak cần khi nhập realm;
  - `OPENBAO_SEAL_KEY`: mở khoá OpenBao.

- [ ] **Step 4: Chạy** `cd app && npm test`, rồi `docker compose --env-file .env.hcm up -d --build app`, rồi `docker compose --env-file .env.hcm exec -T app sh -c 'test -z "$BFF_CLIENT_SECRET" && echo vang'` (in `vang`), rồi `ENV_FILE=.env.hcm ./scripts/e2e.sh`. Mong đợi: xanh.

- [ ] **Step 5: Commit**

```bash
git add app/server app/compose.yml docs/adr/0014-openbao.md README.md
git commit -m "feat: read the app secrets from OpenBao"
```

---

## Lát 5: Hết hạn và thu hồi (cắt đầu tiên nếu trễ, theo mục 14 của spec)

### Task 12: Đệm CRL và CRL công khai

**Files:**
- Create: `app/server/pkiPublic.js`, `app/server/routes/pki.js`, `app/server/routes/pki.test.js`
- Modify: `app/server/crl.js`, `app/server/crl.test.js`, `app/server/nationalSource.js`, `app/server/nationalSource.test.js`, `app/server/routes/packages.js`, `app/server/workers.js`, `app/server/index.js`, `app/sql/007_signatures.sql`, `app/sql/tests/007_signatures_test.sql`, `app/compose.yml`

**Interfaces:**
- Consumes: `parseCrl`, `crlUrlsOf` (Task 7), `bao.raw` (Task 3).
- Produces:
  - `createCrlCache({ gw, bffToken, root, fetch, now = () => new Date(), maxAgeHours = Number(process.env.CRL_CACHE_HOURS ?? 24), ownPaths = [] }) -> { revocationOf(path, { fetch }) -> Promise<Revocation>, refresh() -> Promise<{ url, ok, error }[]> }`. `trust.revocationOf` trong `index.js` đổi thành hàm này.
  - Bảng `api.crl_cache (url text PRIMARY KEY, issuer_sha256 text NOT NULL, der_base64 text NOT NULL, this_update timestamptz NOT NULL, next_update timestamptz, fetched_at timestamptz NOT NULL)`, RLS `service_all`, `app_service` có `SELECT`, `INSERT`, `UPDATE`.
  - `pkiPublic(bao, { id, mode }) -> (name: string) -> Promise<{ type, body } | null>`, với `name` thuộc `${id}/crl`, `${id}/ca.pem`, và thêm `root/crl`, `root/ca.pem` khi `mode` là `goc` hoặc `don`. Đệm 5 phút. Dùng chung cho `routes/pki.js` (`GET /pki/:ca/:file`, công khai, 60 lần một phút) và `nationalSource.js`.

- [ ] **Step 1: Viết test SQL hỏng** cho `crl_cache` (ghi, đọc lại, `app_user` bị từ chối), làm phần này của `007`, chạy `test-sql.sh` như Task 4 Step 3.

- [ ] **Step 2: Viết test hỏng**

```js
test('with fetch false only the cache is read and no request leaves', async () => {})
test('no CRL is chua-kiem; a fresh CRL listing the serial is thu-hoi with its date; otherwise ok', async () => {})
test('a CRL past nextUpdate counts as missing', async () => {})
test('a CRL whose signature does not verify with the issuer is not cached and gives chua-kiem', async () => {})
test('fetch true takes URLs only from the verified path, http or https, no redirect, 1 MB and 5 s caps', async () => {})
test('a PDF chained to another root never triggers a CRL request, even with a distribution point on 169.254.169.254', async () => {
  await verifyPdf(foreignPdfWithCdp('http://169.254.169.254/latest'), { root: t.root.cert, revocationOf: cache.revocationOf })
  assert.equal(fetchCalls.length, 0)
})
test('a CRL older than CRL_CACHE_HOURS is fetched again on a PDF check', async () => {})
test('refresh fetches cached URLs, those of held packages and those of this instance', async () => {})
test('a new cache object reads what an earlier one stored', async () => {})
test('GET /pki/<own id>/crl forwards the DER from OpenBao as application/pkix-crl', async () => {})
test('/pki/root/* answers only where the root lives and 404 in tinh mode; an unknown CA answers 404', async () => {})
test('the national source serves /pki/root/crl and /pki/quoc-gia/crl', async () => {})
test('the sources refresh route also refreshes the CRL cache and renews the app token', async () => {})
```

- [ ] **Step 3: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 4: Làm.**
  - `revocationOf` kiểm hai cặp `(leaf, ca)` và `(ca, root)`. Cặp nào cũng phải có CRL hợp lệ thì mới là `ok`. Một cặp `thu-hoi` thì cả kết quả là `thu-hoi`.
  - Tải bằng `fetch(url, { redirect: 'error', signal })`, đọc theo luồng, cắt ở 1 MB như `sources.js`.
  - `/api/sources/refresh` và nhịp làm mới trong `startPackageTicker` gọi lần lượt `sources.refresh()`, `crl.refresh()`, `bao.renewSelf()`; mỗi lời gọi bắt lỗi và ghi log riêng.
  - `app/compose.yml` truyền `CRL_CACHE_HOURS`.

- [ ] **Step 5: Chạy** `cd app && npm test`, `docker compose --env-file .env.dong-nai up -d --build app`, `curl -s -o /dev/null -w '%{http_code} %{content_type}\n' localhost:8200/pki/dong-nai/crl`. Mong đợi: `200 application/pkix-crl`.

- [ ] **Step 6: Commit**

```bash
git add app/server app/sql app/compose.yml
git commit -m "feat: cache revocation lists and publish them"
```

### Task 13: Thu hồi, quản lý chữ ký và cảnh báo sau khi nhận

**Files:**
- Create: `scripts/pki-revoke.sh`, `app/web/app/(main)/kho/Signers.js`
- Modify: `app/server/signer.js`, `app/server/signer.test.js`, `app/server/routes/pki.js`, `app/server/routes/pki.test.js`, `app/server/packageStore.js`, `app/server/packageStore.test.js`, `app/web/app/(main)/kho/page.js`

**Interfaces:**
- Consumes: `ensureSigner` (Task 3), `crl.revocationOf` (Task 12).
- Produces:
  - `listSigners(bao, { now }) -> [{ kind: 'goi' | 'giay', name, ward, serial, notAfter, status: 'hieu-luc' | 'sap-het-han' | 'het-han' | 'da-thu-hoi', revokedAt }]`. `sap-het-han` là còn dưới 30 ngày.
  - `revokeSigner(bao, serial) -> { revokedAt }`: chỉ cho số sê-ri của một người ký phường trong KV của instance này.
  - `GET /api/pki/signers`, `POST /api/pki/revoke { serial }`: vai `designer`.
  - `installed().packages[].package.signer.notes: string[]`.
  - `./scripts/pki-revoke.sh <id> <serial>`: thu hồi bằng token gốc bên trong `openbao-init` của stack đó (`run --rm --no-deps -T -e SERIAL --entrypoint sh`).

- [ ] **Step 1: Viết test hỏng**

```js
test('signers lists the package signer and every ward signer with its status', async () => {})
test('a citizen gets 403 on the signature API', async () => {})
test('revoke refuses a serial this instance does not hold (404) and the package signer (400)', async () => {
  assert.equal((await call('POST', '/api/pki/revoke', { serial: packageSerial })).json().message, 'Chứng thư ký gói chỉ thu hồi được bằng scripts/pki-revoke.sh')
})
test('after revocation the next certificate of that ward comes from a new signer', async () => {})
test('installed notes a signer that expired or was revoked after receipt', async () => {
  assert.deepEqual(row.package.signer.notes, ['Chứng thư người ký đã bị thu hồi sau khi nhận'])
})
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm.**
  - `Signers.js`, thẻ **Chữ ký** của Kho: bảng người ký (tên, phường, số sê-ri rút gọn, hạn, trạng thái bằng chữ). Nút **Thu hồi** kiểu nút phụ, qua hộp xác nhận nói rõ mọi giấy phường đó đã ký sẽ hiện `chứng thư đã bị thu hồi` và không phân biệt giấy ký trước hay sau. Nhãn `Gốc tin cậy mô phỏng`.
  - `installed()` tính `notes` bằng `revocationOf(path, { fetch: false })` và `notAfter` so với bây giờ.

- [ ] **Step 4: Chạy** `cd app && npm test`, `docker compose --env-file .env.dong-nai up -d --build app`, xem thẻ Chữ ký ở 390px, chạy checklist.

- [ ] **Step 5: Commit**

```bash
git add scripts/pki-revoke.sh app/server app/web
git commit -m "feat: revoke signers and warn about revoked packages"
```

---

## Lát 6: Nghiệm thu và tài liệu

### Task 14: Kịch bản nghiệm thu giữa tỉnh

**Files:** Modify `scripts/test-federation.sh`, `CONTRIBUTING.md`

**Interfaces:**
- Consumes: mọi API ở trên; `./scripts/pki-revoke.sh`.

- [ ] **Step 1: Mở rộng script.** Các kịch bản 3 đến 6 chạy **trước** `stack quoc-gia stop` đầu tiên, vì TP.HCM cần CRL của gốc.
  - TP.HCM xuất bản `1.004873` ở Xưởng thành gói tỉnh. Đồng Nai làm mới nguồn, cài `1.004873/hcm@1.0.0`, `check` cài xong.
  - `dan.dongnai` nộp `1.004873` ở phường `26068` (giá trị form như `e2e.sh`). `canbo.dongnai` duyệt (`task_of`). Chờ giấy xuất hiện trong `/documents`.
  - **Kịch bản 3:** tải PDF, `POST` vào `/public/verify-pdf` của chính Đồng Nai. `check` `signer.ward` là `26068`, `signer.name` bắt đầu bằng `UBND `, `inLedger` là `true`.
  - **Kịch bản 4:** cùng tệp, `POST` vào `localhost:8100/public/verify-pdf`. `check` `verdict` là `hop-le`, `trusted` là `true`, `label` là `Gốc tin cậy mô phỏng`, `inLedger` là `false`, tên gốc trong `chain` là `VNeGov Gốc Quốc gia (mô phỏng)`.
  - **Kịch bản 5:** đảo một byte ở vị trí 400, kiểm lại ở TP.HCM. `check` `.messages | index("Tài liệu đã bị sửa sau khi ký")`.
  - **Kịch bản 6:** `./scripts/pki-revoke.sh dong-nai <signer.serial>`, rồi `POST /api/sources/refresh` ở TP.HCM, kiểm lại. `check` `revocation.status` là `thu-hoi` và có thông báo bắt đầu bằng `Chứng thư đã bị thu hồi lúc`.
  - Đồng Nai `POST /api/sources/refresh` để đệm CRL gốc trước khi tắt Nguồn quốc gia.
  - Kịch bản 1, 2, 7 của Task 6 giữ nguyên. In `PASS` khi mọi `check` xanh.

- [ ] **Step 2: Chạy** `./scripts/test-federation.sh`. Mong đợi: mọi `check` xanh, in số giây cài.

- [ ] **Step 3: Sửa dòng `test-federation.sh` trong bảng của `CONTRIBUTING.md`:** chạy cả khi đổi chữ ký, OpenBao, CRL. Script xoá thêm volume OpenBao của `hcm` và `dong-nai`.

- [ ] **Step 4: Commit**

```bash
git add scripts/test-federation.sh CONTRIBUTING.md
git commit -m "test: verify a signed certificate across provinces"
```

### Task 15: Cài sạch một instance (kịch bản 8)

Stack mặc định của máy này là `vnegov` của người dùng (cùng `name: vnegov`, cùng cổng 8000 và 8080). Vì vậy **hỏi người dùng trước** cách chạy kịch bản này. Đề xuất mặc định: một bản sao sạch ở thư mục tạm, dự án `sach`, cổng 84xx, mô hình lấy từ Ollama của stack `hcm`. Người dùng cũng có thể chọn chạy trên CI hoặc tự chạy. Không dùng `down -v`, không đụng `vnegov`.

**Files:** không tệp nào, trừ khi phải sửa lỗi tìm thấy (sửa theo quy trình debug, test trước).

- [ ] **Step 1: Hỏi người dùng** và chờ trả lời.

- [ ] **Step 2: Chạy theo cách đã chọn.** Với đề xuất mặc định:
  - `git archive HEAD | tar -x -C <thư mục tạm>/sach`, rồi trong thư mục đó chạy `./scripts/init-env.sh`.
  - Thêm vào `.env` của bản sao: `COMPOSE_PROJECT_NAME=sach`, các cổng `APP_PORT=8400`, `KEYCLOAK_PORT=8480`, `GATEWAY_PORT=9480`, `S3_PORT=8733`, và URL công khai tương ứng (`KEYCLOAK_PUBLIC_URL`, `APP_PUBLIC_URL`, `PUBLIC_URL`).
  - Thêm `COMPOSE_FILE=docker-compose.yml:app/compose.yml:compose.instance.yml:compose.no-llm.yml`, `LLM_URL=http://ollama-shared:11434/v1`, `INSTANCE_ID=sach`.
  - `docker compose up -d --build`, rồi `./scripts/smoke.sh && ./scripts/test-sql.sh && ./scripts/e2e.sh`.

  Mong đợi: xanh. `PKI_MODE` không đặt nên là `don`. Giấy cấp ra kiểm ở `localhost:8400/public/verify-pdf` có `verdict` `hop-le` (sau một lần làm mới đệm CRL) và tên gốc chứa `Gốc tự cấp`. Dọn bằng `docker compose -p sach rm -sf`, rồi `docker volume rm` đúng các volume `sach_*` liệt kê bằng `docker volume ls -q --filter name=sach_`.

- [ ] **Step 3: Báo kết quả.** Không có commit nếu không phải sửa gì.

### Task 16: Tài liệu

**Files:**
- Modify: `docs/adr/0014-openbao.md`, `docs/adr/0015-ky-pades.md`, `docs/architecture.md`, `README.md`, `CHANGELOG.md`, `docs/guides/nhieu-instance.md`, `docs/design/2026-11-07-chu-ky-so-design.md` (trạng thái: đã duyệt)

- [ ] **Step 1: Cập nhật tài liệu.**
  - `docs/architecture.md`: OpenBao trong Tầng 1, cây chứng thư, luồng ký và kiểm gói, luồng ký và kiểm giấy, CRL, bảng `trusted_publishers` đổi vai, bảng `crl_cache`.
  - README:
    - vấn đề M03 giải quyết;
    - biến mới;
    - giới hạn đã biết: gốc mô phỏng, Adobe báo chưa xác minh, khoá mở trong `.env`, không có dấu thời gian nên không phân biệt ký trước hay sau thu hồi, cài gói chấp nhận khi chưa kiểm được thu hồi (fail-open có ý thức), danh mục chưa ký, ứng dụng giữ khoá ký;
    - mục Giấy phép đầy đủ.
  - `CHANGELOG.md` mục `[Unreleased]`.
  - Mỗi lệnh trong tài liệu phải chạy đúng như viết.

- [ ] **Step 2: Chạy** `uvx reuse lint && cd app && npm test`. Mong đợi: xanh.

- [ ] **Step 3: Commit**

```bash
git add docs README.md CHANGELOG.md
git commit -m "docs: describe digital signatures and OpenBao"
```

- [ ] **Step 4: Kết thúc nhánh:** chạy lại toàn bộ kiểm thử, báo kết quả, hỏi người dùng về push và PR.

---

## Tự rà soát

**Bao phủ spec.**

| Việc của spec | Task |
|---|---|
| 1 Kiểm giấy phép OpenBao, ADR | 1 (ADR 0014, giấy phép đọc từ `LICENSE` v2.7.2), 16 |
| 2 OpenBao trong Tầng 1 | 1 |
| 3 Cây chứng thư mô phỏng, hai chế độ | 1 (gốc, CA, lễ cấp, role), 3 (người ký) |
| 4 Ký gói | 3, 4 |
| 5 Kiểm gói trước khi cài | 2, 4, 6 |
| 6 Hiển thị trên Kho | 5, 10, 13 (quản lý chữ ký) |
| 7 Chọn thư viện PAdES | 7 (ADR 0015) |
| 8 Ký giấy PAdES | 8 |
| 9 Trang kiểm chứng, kiểm giữa tỉnh | 9, 14 |
| 10 Hết hạn, thu hồi | 2 (hạn), 12, 13 |
| 11 Bí mật vào OpenBao | 1 (ghi KV), 11 |
| 12 Thay gốc qua `.env` | 2 (`loadRoot`), 4 (biến trong compose), 6 (kiểm và hướng dẫn) |

| Kịch bản mục 12 | Task |
|---|---|
| 1 Sửa một byte manifest | 4 (unit), 6 (ba stack) |
| 2 Gốc khác | 2, 4 (unit), 6 (OpenBao thử) |
| 3 Đồng Nai cấp giấy ký bởi phường | 8, 14 |
| 4 Kiểm ở TP.HCM | 9, 14 |
| 5 Sửa một byte PDF | 7, 14 |
| 6 Thu hồi | 7, 12, 13, 14 |
| 7 Nguồn quốc gia tắt, dưới 30 giây | 6, 14 |
| 8 Cài sạch | 1 (chế độ đơn trong cổng), 15 |

Mục 2 "không được xảy ra": tự xưng `quoc-gia` (Task 2, 4); nói quá (nhãn ở Task 7, 9, 10, 13); lệnh cài sạch (Task 1, 15); tiêu chí 30 giây (Task 4 không gọi mạng, Task 6, 14). Thứ tự khởi động liên thông và chờ có giới hạn ở mục 6: Task 1, 6. Người ký cấp một lần và Nguồn quốc gia giữ gói đã dựng: Task 3, 4. Hạn và thu hồi chỉ kiểm lúc nhận: Task 4. Fail-open: Task 4, 12.

**Nhất quán kiểu.** Mọi task truyền `trust = { root, revocationOf(path, { fetch }) }` (Task 2). `Signer` của `ensureSigner` (Task 3) và `signerOf` (Task 2) cùng dạng `{ key, cert, certPem, chainPem, path, serial, notAfter, sign }`. `buildPackage` nhận mọi đối tượng có `sign` và `chainPem`. `PdfVerdict` (Task 7) được Task 9, 14 đọc theo đúng trường `integrity`, `trusted`, `verdict`, `messages`, `signer.ward`, `revocation.status`, `chain`, `label`. `Revocation.status` dùng ba giá trị `ok`, `thu-hoi`, `chua-kiem` ở mọi nơi; cột `packages.revocation` chỉ nhận `ok`, `chua-kiem`, vì gói bị thu hồi thì không được nhận.

**Cân đối.** Spec dài khoảng 220 dòng, plan dài khoảng năm lần, hơn plan M02 (980 dòng) một chút. Phần thêm là các sự thật OpenBao và thư viện đã kiểm, cộng các bảng hằng số dùng chung. Khối mã chỉ dành cho test và hai thuật toán mà chữ ký hàm không quyết định được (đi chuỗi, kiểm vùng ký), cộng tệp cấu hình OpenBao.
