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
# Kế hoạch M03 – PR 1: OpenBao và cây chứng thư

> **Sau review:** liên thông đã đổi từ token riêng từng tỉnh sang AppRole riêng từng tỉnh (`BAO_FEDERATION_ROLE_ID`, `BAO_FEDERATION_SECRET_ID`), chính sách ký dùng `required_parameters` và ghim tên CA. Các chỗ dưới đây còn nhắc `BAO_FEDERATION_TOKEN` là bản kế hoạch ban đầu; cấu hình đúng xem ADR 0014 và `docs/guides/nhieu-instance.md`.

**Goal:** Mỗi instance có một OpenBao tự mở khoá, tự cấu hình; cây chứng thư Gốc VNeGov (mô phỏng) → CA tỉnh → Sở Tư pháp (và Bộ Tư pháp ở quoc-gia) được dựng tự động cho cả một instance lẫn ba instance, khoá không rời OpenBao.

**Architecture:** OpenBao 2.7.2 chạy với `seal "static"` (khoá trong `.env`) và `initialize` (self-init: mount, chính sách, AppRole với `role_id`/`secret_id` lấy từ biến môi trường, sinh gốc khi instance giữ gốc). Phần cần nối giữa các instance (ký CA tỉnh, cấp chứng thư lá) do Node làm lúc khởi động, qua `vault.js` (HTTP mỏng) và `pki.js` (idempotent). Không có dịch vụ `openbao-init`: self-init thay nó (thay đổi so với mục 5 của thiết kế, cho phép ở mục 17). **Self-init chỉ chạy một lần trên volume trống**, nên nó chỉ giữ phần không bao giờ đổi (mount, AppRole, chính sách, sinh gốc); mọi cấu hình có thể đổi ở PR sau (vai trò PKI, URL CRL) do `pki.js` ghi lại mỗi lần khởi động, để máy đã chạy PR 1 tự nhận thay đổi mà không phải xoá volume.

**Tech Stack:** OpenBao 2.7.2 (MPL-2.0), Node 22 `fetch` + `node:crypto` `X509Certificate`, Fastify, Docker Compose, bash.

**Spec:** `docs/design/2026-11-07-chu-ky-so-openbao-design.md` (mục 3, 4, 5, 11 phần `TRUST_ROOTS`, 14 dòng PR 1).

## Global Constraints

- Header Apache-2.0 đầu mọi tệp mới (`#` cho hcl/sh/yml, `//` cho js, `<!-- -->` cho md); không chú thích mô tả tệp sau header. `uvx --from 'reuse[charset-normalizer]' reuse lint` phải đạt.
- Image `openbao/openbao:2.7.2` (đã kiểm: có `linux/amd64` và `linux/arm64`; LICENSE gốc "Mozilla Public License, version 2.0").
- Thuật toán: ECDSA P-256 (`key_type=ec`, `key_bits=256`; transit `type=ecdsa-p256`), SHA-256.
- Tên hiển thị đúng nguyên văn: `Gốc VNeGov (mô phỏng)`, `CA <INSTANCE_NAME> (mô phỏng)`, `Sở Tư pháp <INSTANCE_NAME>`, `Bộ Tư pháp (mô phỏng)`.
- URI SAN: CA tỉnh `urn:vnegov:tinh:<INSTANCE_ID>`; Sở `urn:vnegov:nha-phat-hanh:<INSTANCE_ID>`; Bộ `urn:vnegov:nha-phat-hanh:quoc-gia`.
- Thời hạn: gốc 87600h (10 năm), CA tỉnh 43800h (5 năm), Sở/Bộ 17520h (2 năm). Lá còn dưới 30 ngày thì cấp lại.
- Cấu hình chỉ từ `.env`; mọi biến mới có trong `.env.example`, được `scripts/init-env.sh` sinh (idempotent, chỉ thêm khoá thiếu) và `scripts/init-instance.sh` sinh cho từng instance. Không dùng `base64 -w0` (GNU-only), dùng `base64 | tr -d '\n'`.
- Khoá riêng không bao giờ được đọc, log hay trả ra khỏi OpenBao (`exportable=false`, mặc định).
- Commit: tác giả `toilact <dochithanh268@gmail.com>`, `<type>: <mô tả tiếng Anh>`, một thay đổi một commit, **không** dòng `Co-Authored-By` hay dấu vết công cụ AI.
- Thêm phụ thuộc thì cùng commit cập nhật `COPYRIGHT.md`, README "Giấy phép", bảng ADR 0011; thay đổi người dùng thấy ghi `CHANGELOG.md` `[Unreleased]`.
- Trước mỗi commit: `cd app && npm test`. Trước khi mở PR: `smoke.sh`, `test-sql.sh`, `e2e.sh` trên volume trống (dùng `COMPOSE_PROJECT_NAME` mới, không xoá volume cũ), `test-federation.sh` (bash ≥ 4).

## Review Focus

1. **Khởi động lại** (`docker compose restart`, `up -d` lần hai): self-init không chạy lại, `ensurePki` không cấp lại CA tỉnh hay đổi khoá Sở — serial của `/pki/tinh.crt` giữ nguyên. Test ở Task 3 (fake) và Task 4 (e2e).
2. **OpenBao chưa sẵn sàng khi app khởi động:** app thử lại theo vòng `waitForPlatform`, không thoát. Test ở Task 2 (lỗi mạng → `VaultError`, không treo) và Task 4.
3. **quoc-gia trả về chứng thư không lên được gốc trong `TRUST_ROOTS`** (cấu hình sai, gốc bị tạo lại): `ensurePki` từ chối, không gọi `set-signed`, log tiếng Việt nêu rõ. Test ở Task 3.
4. **`.env` cũ trước M03** thiếu `OPENBAO_SEAL_KEY`…: `init-env.sh` thêm khoá thiếu, compose báo `run scripts/init-env.sh` nếu chưa chạy. Test ở Task 1 (chạy `init-env.sh` hai lần, khoá không đổi).
5. **Token AppRole hết hạn khi app chạy lâu:** `vault.js` đăng nhập lại một lần khi gặp 403 rồi gọi lại. Test ở Task 2.

---

### Task 1: OpenBao trong Tầng 1, tự mở khoá và tự cấu hình

**Files:**
- Create: `platform/openbao/openbao.hcl` (listener `tcp` `0.0.0.0:8200` `tls_disable = true`; `storage "raft"` path `/openbao/data`, `node_id = "openbao"`; `api_addr`, `cluster_addr`; `disable_mlock = true`; `seal "static"` với `current_key = "env://OPENBAO_SEAL_KEY"`, `current_key_id = "vnegov-1"`)
- Create: `platform/openbao/init.hcl` (các khối `initialize`, xem Step 3)
- Create: `docs/adr/0014-openbao.md`
- Modify: `docker-compose.yml` (dịch vụ `openbao`, volume `openbao`)
- Modify: `scripts/init-env.sh`, `.env.example`, `scripts/smoke.sh`
- Modify: `COPYRIGHT.md` (bảng Tier 1), `README.md` (mục "Giấy phép", và một dòng trong "Giới hạn đã biết": gốc tin cậy là mô phỏng), `docs/adr/0011-arm64-va-mo-hinh.md` (dòng `openbao/openbao:2.7.2`), `CHANGELOG.md`

**Interfaces:**
- Produces (biến môi trường): `OPENBAO_SEAL_KEY` (base64 32 byte), `BAO_APP_ROLE_ID`, `BAO_APP_SECRET_ID` (24 ký tự chữ số như `rand()`), `OPENBAO_OWNS_ROOT` (mặc định `true` trong compose).
- Produces (trong OpenBao sau lần chạy đầu): mount `transit` (transit), `pki-tinh` (pki, `max_lease_ttl=43800h`), `kv` (kv-v2), `pki-root` (pki, `max_lease_ttl=87600h`) và gốc `Gốc VNeGov (mô phỏng)` **chỉ khi** `OPENBAO_OWNS_ROOT=true`; auth `approle` với role `app` (`role_id`, `secret_id` lấy từ env, `token_policies=["vnegov-app"]`, `token_ttl=1h`, `token_max_ttl=24h`, `secret_id_ttl=0`). **Không** tạo vai trò PKI hay `config/urls` ở đây (Task 3 làm).
- Produces (chính sách `vnegov-app`, cấp đủ một lần cho cả PR 2–4 vì self-init không chạy lại): `transit/keys/*` (create, read, update, list), `transit/sign/*` (update), `transit/verify/*` (update), `pki-tinh/*` và `pki-root/*` (create, read, update, list — gồm roles, config/urls, revoke, crl; mô phỏng, ghi trong ADR), `kv/data/app` và `kv/metadata/app` (create, read, update).

- [ ] **Step 1: Thêm kiểm tra smoke (đang fail)**

Trong `scripts/smoke.sh`, trước phần S3, thêm (gọi trong container, không mở cổng host):

```bash
bao() { docker compose --env-file "$ENV_FILE" exec -T openbao wget -qO- "http://127.0.0.1:8200/v1/$1"; }
check "vault: OpenBao is initialized and unsealed" "true false" "$(bao sys/health | jq -r '"\(.initialized) \(.sealed)"')"
check "vault: root CA is the simulated VNeGov root" true \
  "$(bao pki-root/ca/pem | openssl x509 -noout -subject -nameopt utf8,sep_comma_plus | grep -q 'Gốc VNeGov (mô phỏng)' && echo true)"
```

- [ ] **Step 2: Chạy smoke, xác nhận fail**

Run: `./scripts/init-env.sh && docker compose up -d && ./scripts/smoke.sh`
Expected: `FAIL vault: OpenBao is initialized and unsealed` (dịch vụ chưa có).

- [ ] **Step 3: Viết cấu hình và dịch vụ**

`init.hcl`: các khối `initialize` theo thứ tự `mounts` → `approle` → `root` (`when` lấy từ `{eval_source="env", eval_type="bool", env_var="OPENBAO_OWNS_ROOT"}`) → `roles`. Gốc: `pki-root/root/generate/internal` với `common_name="Gốc VNeGov (mô phỏng)"`, `organization="VNeGov (mô phỏng)"`, `key_type="ec"`, `key_bits=256`, `ttl="87600h"`. Cú pháp nguồn động: https://openbao.org/docs/concepts/profiles/ ; self-init: https://openbao.org/docs/configuration/self-init/ ; static seal: https://openbao.org/docs/configuration/seal/static/.

`docker-compose.yml`: dịch vụ `openbao`, `image: openbao/openbao:2.7.2`, `command: server -config=/openbao/config`, gắn `./platform/openbao` vào `/openbao/config:ro` và volume `openbao` vào `/openbao/data`, `environment`: `OPENBAO_SEAL_KEY: ${OPENBAO_SEAL_KEY:?run scripts/init-env.sh}`, `BAO_APP_ROLE_ID`, `BAO_APP_SECRET_ID` (cùng kiểu `:?`), `OPENBAO_OWNS_ROOT: ${OPENBAO_OWNS_ROOT:-true}`, `INSTANCE_ID: ${INSTANCE_ID:-hcm}`; healthcheck `wget -qO- http://127.0.0.1:8200/v1/sys/health` (mặc định chỉ 200 khi đã init và mở khoá). Không `ports:`.

`init-env.sh`: `add OPENBAO_SEAL_KEY "$(head -c 32 /dev/urandom | base64 | tr -d '\n')"`, `add BAO_APP_ROLE_ID "$(rand)"`, `add BAO_APP_SECRET_ID "$(rand)"`.

- [ ] **Step 4: Chạy smoke trên volume trống, xác nhận đạt; chạy lại sau restart**

Run: `export COMPOSE_PROJECT_NAME=vnegovm03; ./scripts/init-env.sh && docker compose up -d --wait openbao && ./scripts/smoke.sh; docker compose restart openbao && docker compose up -d --wait openbao && ./scripts/smoke.sh`
Expected: cả hai lần `ok vault: …` hai dòng. Chạy `./scripts/init-env.sh` lần nữa: `git diff --no-index` giữa bản sao `.env` trước/sau rỗng.

- [ ] **Step 5: ADR 0014 và giấy phép**

ADR 0014 (tiếng Việt, theo khuôn các ADR có sẵn: Bối cảnh / Quyết định / Phương án đã cân nhắc / Hệ quả): vì sao OpenBao (MPL-2.0, fork mở của Vault, có `transit` sinh CSR, `pki`, self-init, static seal); khoá không rời két; **mô phỏng**: khoá mở két và AppRole secret nằm trong `.env`, chính sách `vnegov-app` rộng trên `pki-*`, mỗi tỉnh một token liên thông khoá theo URI của tỉnh bằng `allowed_parameters`, danh sách tỉnh viết tay trong `federation.hcl` (Task 5) — kèm cách làm thật (auto-unseal HSM/KMS, response wrapping, mỗi tỉnh một vai trò ký). Phương án: Vault (BUSL, không OSI), step-ca (không có transit/KV), tự giữ khoá trong app (mất ý két). Cập nhật `COPYRIGHT.md`: `| OpenBao | 2.7.2 | MPL-2.0 | Key vault: signing keys, certificate authority, secrets | https://github.com/openbao/openbao |`; README "Giấy phép"; ADR 0011.

- [ ] **Step 6: Commit**

```bash
git add platform/openbao docker-compose.yml scripts/init-env.sh scripts/smoke.sh .env.example docs/adr COPYRIGHT.md README.md CHANGELOG.md
git commit -m "feat: add OpenBao with a simulated root of trust to Tier 1"
```

---

### Task 2: `vault.js` — client HTTP mỏng cho OpenBao

**Files:**
- Create: `app/server/vault.js`
- Test: `app/server/vault.test.js`

**Interfaces:**
- Produces: `createVault({ url: string, roleId: string, secretId: string, fetch?: typeof fetch }) → { read(path: string): Promise<object|null>, write(path: string, body?: object): Promise<object> }` — `path` không có `/v1/`; `read` trả `null` khi 404; trả nguyên thân JSON của OpenBao (có `.data`).
- Produces: `class VaultError extends Error { status: number|null }` — message tiếng Anh cho log, **không** chứa token hay thân yêu cầu.
- Produces: `vaultFromEnv(env = process.env)` dùng `OPENBAO_URL` (mặc định `http://openbao:8200`), `BAO_APP_ROLE_ID`, `BAO_APP_SECRET_ID`; ném `Error('BAO_APP_ROLE_ID và BAO_APP_SECRET_ID phải có trong .env: chạy scripts/init-env.sh')` nếu thiếu.

- [ ] **Step 1: Viết test fail** (`fetch` giả ghi lại các lời gọi)

```js
test('logs in with AppRole once and sends the token', async () => { /* 2 lần read → 1 POST auth/approle/login, 2 GET có header X-Vault-Token */ })
test('read returns null on 404', async () => { /* … */ })
test('logs in again once on 403, then retries the call', async () => { /* 403 rồi 200 → 2 lần login, kết quả 200 */ })
test('a second 403 after a fresh login throws VaultError with status 403', async () => {})
test('network failure throws VaultError with status null', async () => {})
test('VaultError message never contains the token or the secret id', async () => {})
test('vaultFromEnv names the missing variables', () => {})
```

- [ ] **Step 2: Chạy, xác nhận fail** — Run: `cd app && node --test server/vault.test.js` — Expected: FAIL `Cannot find module './vault.js'`.
- [ ] **Step 3: Viết `vault.js`** — đăng nhập lười, giữ một promise đăng nhập chung để các lời gọi đồng thời không đăng nhập nhiều lần; timeout 10 s bằng `AbortSignal.timeout`.
- [ ] **Step 4: Chạy, xác nhận đạt** — Run: `cd app && npm test` — Expected: 0 fail.
- [ ] **Step 5: Commit** — `git commit -m "feat: add a thin OpenBao client for the app"`

---

### Task 3: `pki.js` — dựng CA tỉnh và chứng thư lá, idempotent

**Files:**
- Create: `app/server/pki.js`
- Test: `app/server/pki.test.js` (OpenBao giả: một đối tượng `{ read, write }` giữ trạng thái trong bộ nhớ; chứng thư thật cho test sinh sẵn một lần bằng `openssl` và lưu ở `app/server/fixtures/pki/` — gốc, gốc lạ, CA tỉnh hcm, lá Sở hcm — có tệp `README` ghi lệnh sinh; khai báo thư mục trong `REUSE.toml`)

**Interfaces:**
- Consumes: `vault` từ Task 2.
- Produces: `pemToDerB64(pem: string) → string`, `derB64ToPem(b64: string) → string`.
- Produces: `trustRoots(env, vault) → Promise<string[]>` — PEM các gốc: từ `TRUST_ROOTS` (base64 DER, ngăn bằng dấu phẩy) nếu có; nếu trống thì đọc `pki-root/ca/pem` của chính instance (một instance); không có gì thì ném lỗi tiếng Việt.
- Produces: `chainsTo(chainPems: string[], rootPems: string[]) → boolean` — mỗi chứng thư do chứng thư kế tiếp cấp (`checkIssued` + `verify(publicKey)`), chứng thư cuối do một gốc cấp, tất cả còn hạn.
- Produces: `ensureProvinceCa(vault, { instanceId, instanceName, roots, federation? }) → Promise<{ certPem, chainPems }>` — nếu `pki-tinh/cert/ca` đã có thì trả luôn. Nếu chưa: `pki-tinh/intermediate/generate/internal` (`common_name="CA ${instanceName} (mô phỏng)"`, `uri_sans="urn:vnegov:tinh:${instanceId}"`, ec 256) → ký bằng `pki-root/root/sign-intermediate` của chính mình (khi không có `federation`) hoặc `POST ${federation.url}/v1/pki-root/root/sign-intermediate` với header `X-Vault-Token: ${federation.token}` → **kiểm `chainsTo([cert, ...ca_chain], roots)`, sai thì ném `Error('Chứng thư CA tỉnh do Nguồn quốc gia trả về không lên được gốc tin cậy trong TRUST_ROOTS')` và không ghi gì** → `pki-tinh/intermediate/set-signed`. `ttl=43800h`, `use_csr_values=false`.
- Produces: `ensureLeaf(vault, { key: string, mount: 'pki-tinh'|'pki-root', cn: string, uri: string, ttl: string, now?: Date }) → Promise<{ certPem, chainPems }>` — tạo khoá `transit/keys/${key}` (`type=ecdsa-p256`) nếu chưa có; đọc `transit/keys/${key}` lấy `certificate_chain` của phiên bản mới nhất; nếu chưa có hoặc hết hạn trong < 30 ngày: nếu đã có chứng thư thì `transit/keys/${key}/rotate` trước, rồi `transit/keys/${key}/csr` → `${mount}/sign/vnegov-la` (`csr`, `common_name=cn`, `uri_sans=uri`, `ttl`) → `transit/keys/${key}/set-certificate` với `certificate_chain` = lá + chuỗi CA.
- Produces: `ensureConfig(vault, { instanceId, ownsRoot: boolean })` — ghi (idempotent, mỗi lần khởi động) role `vnegov-la` trên `pki-tinh` và, khi `ownsRoot`, trên `pki-root`: `allow_any_name=true`, `enforce_hostnames=false`, `allowed_uri_sans=["urn:vnegov:*"]`, `key_type=any`, `key_usage=["DigitalSignature"]`, `ext_key_usage=[]`, `use_csr_common_name=false`, `use_csr_sans=false`, `max_ttl=17520h`; `pki-tinh/config/urls` với `crl_distribution_points=["http://app-${instanceId}:8000/pki/crl/tinh.crl"]`, và khi `ownsRoot`, `pki-root/config/urls` với `["http://quoc-gia:8000/pki/crl/goc.crl"]` (CRL phục vụ ở PR 4; URL phải có ngay vì nằm trong chứng thư). `ownsRoot` = `OPENBAO_OWNS_ROOT !== 'false'`.
- Produces: `ensurePki(vault, env) → Promise<{ rootPems, provinceCa: {certPem, chainPems}, publisher: {certPem, chainPems} }>` — gọi `ensureConfig`, `trustRoots`, `ensureProvinceCa`, rồi `ensureLeaf({ key: 'nha-phat-hanh-' + INSTANCE_ID, mount: 'pki-tinh', cn: 'Sở Tư pháp ' + INSTANCE_NAME, uri: 'urn:vnegov:nha-phat-hanh:' + INSTANCE_ID, ttl: '17520h' })`. `federation` có khi `BAO_FEDERATION_URL` và `BAO_FEDERATION_TOKEN` cùng có.

- [ ] **Step 1: Viết test fail**

```js
test('pemToDerB64 and derB64ToPem round-trip the fixture root')
test('chainsTo accepts province CA + publisher leaf to the fixture root')
test('chainsTo rejects a chain to a foreign root')
test('chainsTo rejects an expired certificate')                   // now giả sau validTo
test('ensureProvinceCa does nothing when pki-tinh already has a CA') // fake: 0 lần write
test('ensureProvinceCa signs locally without federation')         // write theo thứ tự generate → pki-root/root/sign-intermediate → set-signed
test('ensureProvinceCa refuses a federation certificate that does not chain to TRUST_ROOTS') // không có lời gọi set-signed; message đúng nguyên văn
test('ensureLeaf issues once and is a no-op on the second call')
test('ensureLeaf rotates and reissues when the certificate expires within 30 days')
test('trustRoots reads TRUST_ROOTS before the local root')
test('ensureConfig writes the pki-tinh role and CRL URL on every call, and pki-root only when the instance owns the root')
```

- [ ] **Step 2: Chạy, xác nhận fail** — Run: `cd app && node --test server/pki.test.js` — Expected: FAIL `Cannot find module './pki.js'`.
- [ ] **Step 3: Viết `pki.js`** — chỉ `node:crypto` `X509Certificate`; lời gọi liên thông dùng `fetch` truyền vào (mặc định toàn cục), timeout 10 s, lỗi mạng ném lỗi tiếng Việt nêu `BAO_FEDERATION_URL`.
- [ ] **Step 4: Chạy, xác nhận đạt** — Run: `cd app && npm test` — Expected: 0 fail. `uvx --from 'reuse[charset-normalizer]' reuse lint` đạt.
- [ ] **Step 5: Commit** — `git commit -m "feat: build the province CA and publisher certificate in OpenBao"`

---

### Task 4: App dựng cây lúc khởi động và phát `/pki/goc.crt`, `/pki/tinh.crt`

**Files:**
- Create: `app/server/routes/pki.js`, `app/server/routes/pki.test.js`
- Modify: `app/server/index.js` (`waitForPlatform`: sau `ensureTrust`, `app.pki = await ensurePki(vaultFromEnv(), process.env)`; đăng ký `pkiRoutes`)
- Modify: `app/compose.yml` (app: `OPENBAO_URL`, `BAO_APP_ROLE_ID`, `BAO_APP_SECRET_ID`, `TRUST_ROOTS: ${TRUST_ROOTS:-}`, `BAO_FEDERATION_URL: ${BAO_FEDERATION_URL:-}`, `BAO_FEDERATION_TOKEN: ${BAO_FEDERATION_TOKEN:-}`; `depends_on: openbao: { condition: service_healthy }`)
- Modify: `scripts/e2e.sh`

**Interfaces:**
- Consumes: `ensurePki`, `vaultFromEnv` (Task 2, 3).
- Produces: `GET /pki/goc.crt` — PEM của gốc đầu tiên trong `rootPems`, `content-type: application/x-pem-file`, `content-disposition: attachment; filename="goc-vnegov-mo-phong.crt"`; `GET /pki/tinh.crt` — PEM CA tỉnh. Công khai, không đăng nhập, giới hạn 60/phút như route công khai khác. Trả 503 `{"error":"Hạ tầng chữ ký chưa sẵn sàng"}` khi `app.pki` chưa có.

- [ ] **Step 1: Test route fail** — `routes/pki.test.js`: 200 + đúng PEM và header khi `app.pki` có; 503 + thông báo khi chưa có.
- [ ] **Step 2: Thêm kiểm tra e2e fail** — trong `scripts/e2e.sh`: tải `/pki/goc.crt` và `/pki/tinh.crt`; `check "pki: province CA chains to the root" OK "$(openssl verify -CAfile goc.pem tinh.pem | awk '{print $2}')"`; subject của gốc chứa `Gốc VNeGov (mô phỏng)` (dùng `-nameopt utf8`); khoá Sở có chứng thư: `docker compose exec -T openbao …` không dùng được vì cần token — thay bằng `docker compose restart app`, đợi healthy, rồi so `openssl x509 -noout -serial` của `tinh.crt` trước và sau: phải bằng nhau.
- [ ] **Step 3: Chạy, xác nhận fail** — Run: `cd app && node --test server/routes/pki.test.js` — Expected: FAIL.
- [ ] **Step 4: Viết route, nối vào `index.js` và compose**
- [ ] **Step 5: Chạy, xác nhận đạt** — Run: `cd app && npm test`; rồi trên volume trống `COMPOSE_PROJECT_NAME=vnegovm03 ./scripts/e2e.sh` — Expected: 0 fail, các dòng `ok pki: …`. Chạy thêm `smoke.sh`, `test-sql.sh`.
- [ ] **Step 6: Commit** — `git commit -m "feat: build the certificate tree at start-up and serve the root certificate"`

---

### Task 5: Ba instance — gốc ở quoc-gia, CA tỉnh xin ký qua mạng liên thông, chứng thư Bộ

**Files:**
- Modify: `compose.source.yml` (thêm `openbao` như Task 1 với `OPENBAO_OWNS_ROOT=true`, mạng `federation` bí danh `openbao-quoc-gia`, thêm `BAO_FEDERATION_TOKEN_HCM`, `BAO_FEDERATION_TOKEN_DONG_NAI` vào môi trường của openbao; `source` thêm biến OpenBao và `depends_on` openbao healthy)
- Create: `platform/openbao/federation.hcl` — **chỉ gắn vào OpenBao của quoc-gia** (`compose.source.yml` gắn cả thư mục `platform/openbao` nhưng tệp này đặt trong thư mục con `platform/openbao/quoc-gia/` và quoc-gia dùng `-config=/openbao/config -config=/openbao/config/quoc-gia`). Mỗi tỉnh một khối: chính sách `ky-ca-<id>` = `update` trên `pki-root/root/sign-intermediate` với `allowed_parameters = { uri_sans = ["urn:vnegov:tinh:<id>"], common_name = [], csr = [], ttl = [], format = [], use_csr_values = ["false"] }` (khoá token của tỉnh chỉ xin được đúng URI của nó), và token `auth/token/create` với `id` lấy từ env `BAO_FEDERATION_TOKEN_<ID>`, `policies=["ky-ca-<id>"]`, `no_parent=true`, `period="768h"`. Hiện có `hcm` và `dong-nai`; thêm tỉnh là thêm một khối (ghi trong ADR và hướng dẫn nhiều instance). Kiểm cú pháp `allowed_parameters`: https://openbao.org/docs/concepts/policies/
- Modify: `app/server/nationalSource.js` (khi chạy chính: `vaultFromEnv()`, `trustRoots`, `ensureLeaf({ key: 'nha-phat-hanh-quoc-gia', mount: 'pki-root', cn: 'Bộ Tư pháp (mô phỏng)', uri: 'urn:vnegov:nha-phat-hanh:quoc-gia', ttl: '17520h' })`, thử lại 60 × 5 s như `waitForPlatform`; phục vụ thêm `GET /pki/goc.crt`; ký gói vẫn bằng `PACKAGE_SIGNING_SEED` — đổi ở PR 2)
- Modify: `app/server/nationalSource.test.js` (route `/pki/goc.crt`)
- Modify: `scripts/init-instance.sh`, `scripts/test-federation.sh`, `docs/guides/nhieu-instance.md`

**Interfaces:**
- Consumes: `ensureLeaf`, `trustRoots`, `vaultFromEnv`, `pemToDerB64`.
- Produces (`init-instance.sh`): `.env.quoc-gia` có `OPENBAO_SEAL_KEY`, `BAO_APP_ROLE_ID`, `BAO_APP_SECRET_ID`, `BAO_FEDERATION_TOKEN_HCM`, `BAO_FEDERATION_TOKEN_DONG_NAI` (mỗi tỉnh một giá trị `rand`); `.env.hcm`, `.env.dong-nai` có các khoá OpenBao riêng, `OPENBAO_OWNS_ROOT=false`, `BAO_FEDERATION_URL=http://openbao-quoc-gia:8200`, `BAO_FEDERATION_TOKEN` = token **của chính tỉnh đó**, `TRUST_ROOTS=<base64 DER gốc quoc-gia>`. Để có `TRUST_ROOTS`, script chạy `docker compose --env-file .env.quoc-gia up -d --wait openbao`, đọc `pki-root/ca/pem` qua `exec -T openbao wget`, đổi PEM → base64 DER bằng `sed` (bỏ dòng `-----`, nối dòng). Gốc đã có trong `.env.<tỉnh>` thì giữ (`add_key` không ghi đè); nếu khác gốc hiện tại của quoc-gia thì in cảnh báo tiếng Việt (giải quyết một phần issue #9 mục 3).

- [ ] **Step 1: Thêm kịch bản fail vào `test-federation.sh`** — sau khi dựng ba stack: `goc.crt` của quoc-gia, hcm, dong-nai giống hệt nhau (so `sha256sum`); `openssl verify -CAfile goc.pem tinh-hcm.pem` và `tinh-dong-nai.pem` đều `OK`; subject CA tỉnh lần lượt chứa `CA TP.HCM (mô phỏng)` và `CA Đồng Nai (mô phỏng)`; URI SAN đúng (`openssl x509 -noout -ext subjectAltName`); token của hcm xin ký CSR mang `uri_sans=urn:vnegov:tinh:dong-nai` bị quoc-gia trả 403 (gọi thẳng `sign-intermediate` từ container app-hcm bằng `wget`/`node -e`); dừng quoc-gia rồi `docker compose --env-file .env.hcm restart app` — app vẫn healthy và `/pki/tinh.crt` cùng serial.
- [ ] **Step 2: Chạy, xác nhận fail** — Run: `~/homebrew/bin/bash ./scripts/test-federation.sh` (Linux: `./scripts/test-federation.sh`) — Expected: FAIL ở kiểm tra `pki`.
- [ ] **Step 3: Test unit `nationalSource` fail rồi viết code** — `/pki/goc.crt` trả PEM được truyền vào `nationalServer`.
- [ ] **Step 4: Sửa `init.hcl`, `compose.source.yml`, `nationalSource.js`, `init-instance.sh`, hướng dẫn nhiều instance** (thứ tự dựng: `init-instance.sh` đã bật OpenBao quoc-gia; phần còn lại giữ như hướng dẫn hiện tại).
- [ ] **Step 5: Chạy, xác nhận đạt** — Run: `cd app && npm test`, rồi `test-federation.sh` — Expected: toàn bộ đạt, gồm 96 kiểm tra cũ của M02.
- [ ] **Step 6: Commit** — `git commit -m "feat: sign each province CA at the national root over the federation network"`

---

### Task 6: Hoàn tất PR 1

- [ ] **Step 1:** `CHANGELOG.md` `[Unreleased]`: một dòng Added (OpenBao, gốc mô phỏng, CA tỉnh, `/pki/goc.crt`), một dòng Changed (`.env` có thêm khoá OpenBao: chạy lại `init-env.sh`/`init-instance.sh`). Kiểm README hai lệnh cài từ máy sạch vẫn đúng.
- [ ] **Step 2:** Chạy đủ: `npm test`, `reuse lint`, `smoke.sh`, `test-sql.sh`, `e2e.sh` (volume trống), `test-federation.sh`. Ghi kết quả.
- [ ] **Step 3:** `git push`, `gh pr create --base main --head feat/openbao-pki` — mô tả tiếng Việt: thay đổi, đã chạy gì, giới hạn mô phỏng; không có dòng dấu vết công cụ AI. Đợi CI xanh. **Không merge**: người dùng tự merge.
