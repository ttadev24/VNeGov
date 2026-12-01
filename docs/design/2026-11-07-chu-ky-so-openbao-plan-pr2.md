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
# Kế hoạch M03 – PR 2: Ký và kiểm gói bằng chuỗi chứng thư

**Goal:** Gói thủ tục và danh mục được ký bằng khoá trong OpenBao, kèm chuỗi chứng thư lên Gốc VNeGov (mô phỏng). Kiểm theo hai đường: chuỗi chứng thư (đúng phạm vi) hoặc dấu vân tay cho mã `ngoai-`. `PACKAGE_SIGNING_SEED` và `NATIONAL_PUBLIC_KEY` biến mất, Kho hiện người ký.

**Architecture:** `trust.js` (mới, thuần `node:crypto`) kiểm chuỗi, phạm vi, hạn và chữ ký ECDSA, trả tóm tắt người ký hoặc ném `HttpError` tiếng Việt. `pki.js` thêm "người ký" dựa trên `transit/sign`. `package.js` đóng/đọc gói có `manifest.chain.pem` và chọn đường kiểm. `packageStore.js` và `sources.js` thay chỗ đang tra `trusted_publishers` bằng `trust.js`, nhận diện gói theo băm `manifest.yaml`, chống phát lại danh mục và lan bản ký lại.

**Tech Stack:** Node 22 `node:crypto` (`X509Certificate`, `verify`, `createHash`), OpenBao 2.7.2 transit, Fastify, PostgREST/SQL, Next.js (trang Kho, Xưởng), bash, image `nginx` (chỉ trong `test-federation.sh`).

**Spec:** `docs/design/2026-11-07-chu-ky-so-openbao-design.md`, mục 6 (nhất là 6.6), 12, 13 (tiêu chí 4, 5, 6, phần gói của 7, 9 dòng `PACKAGE_SIGNING_SEED`), 14 dòng PR 2.

## Global Constraints

- Header Apache-2.0 đầu mọi tệp mới, không chú thích mô tả tệp sau header. `uvx --from 'reuse[charset-normalizer]' reuse lint` phải đạt. Tệp `.pem` mẫu mới nằm dưới đường đã khai trong `REUSE.toml` (`app/server/fixtures/pki/*.pem`).
- Thuật toán đường chính: ECDSA P-256, SHA-256. Transit ký: `POST transit/sign/<key>/sha2-256` với `{ input: <base64 của băm SHA-256>, prehashed: true, marshaling_algorithm: 'asn1' }`. Chữ ký trả về dạng `vault:v<N>:<base64 DER>`; bỏ tiền tố.
- `manifest.sig` trên đường chính là chữ ký ECDSA DER (base64, một dòng, kết thúc `\n`) trên **đúng byte** `manifest.yaml`. `manifest.chain.pem` gồm chứng thư lá rồi các CA trung gian, **không kèm gốc**.
- URI SAN: Sở `urn:vnegov:nha-phat-hanh:<id>`, CA tỉnh `urn:vnegov:tinh:<id>`, Bộ `urn:vnegov:nha-phat-hanh:quoc-gia` (cấp thẳng bởi gốc).
- Mã đường phụ bắt buộc bắt đầu bằng `ngoai-` (vẫn khớp `^[a-z0-9-]{2,30}$`). `quoc-gia` và `INSTANCE_ID` không bao giờ đi đường phụ.
- Thông báo lỗi nguyên văn (CN lấy từ chứng thư, ngày dạng `dd/mm/yyyy` theo `Asia/Ho_Chi_Minh`):
  - `Gói đã bị thay đổi sau khi <CN> ký.` (với danh mục: `Danh mục đã bị thay đổi sau khi <CN> ký.`)
  - `Chứng thư của <CN> không do gốc tin cậy nào của instance này cấp.`
  - `<CN> không có quyền phát hành gói của <id>.`
  - `Chứng thư của <CN> đã hết hạn ngày <dd/mm/yyyy>.` / `Chứng thư của <CN> chưa có hiệu lực đến ngày <dd/mm/yyyy>.`
  - `Mã «<id>» thuộc cây chứng thư; nhà phát hành ngoài gốc phải dùng mã bắt đầu bằng ngoai-.`
  - `Mã «<id>» dành cho nhà phát hành ngoài gốc, không ký bằng chứng thư.`
  - `Danh mục cũ hơn bản đã có (ký lúc <dd/mm/yyyy HH:mm>), có thể bị phát lại`
  - `Nguồn này từng ký danh mục, bản chưa ký bị bỏ`
- Cảnh báo danh mục cũ: **7 ngày**. Ký lại khi chứng thư Sở còn **dưới 30 ngày** (ngưỡng `RENEW_BEFORE_MS` có sẵn trong `pki.js`).
- Không còn biến `PACKAGE_SIGNING_SEED`, `NATIONAL_PUBLIC_KEY` ở bất kỳ đâu (mã, compose, script, `.env.example`, README). `git grep -n "PACKAGE_SIGNING_SEED\|NATIONAL_PUBLIC_KEY" -- ':!docs' ':!CHANGELOG.md'` rỗng.
- Khoá riêng của OpenBao không bao giờ rời OpenBao. Ngoại lệ: khoá mẫu test trong `fixtures/` (giả, ghi rõ trong README fixtures) và khoá Ed25519 của nhà phát hành `ngoai-` do `ky-goi-ngoai.sh` sinh **ngoài repo** (thư mục tạm hoặc thư mục người dùng chỉ định).
- Giao diện theo `DESIGN.md` (token, chip, trạng thái lỗi, focus, tiếng Việt); chạy checklist của nó.
- Cấu hình chỉ từ `.env`; image ghim tag bản vá; thêm `nginx` thì cùng commit cập nhật `COPYRIGHT.md`, README "Giấy phép", bảng ADR 0011 (kiểm LICENSE gốc, có arm64).
- Commit: tác giả `toilact <dochithanh268@gmail.com>`, `<type>: <mô tả tiếng Anh>`, một thay đổi một commit, **không** `Co-Authored-By` hay dấu vết công cụ AI. Thay đổi người dùng thấy ghi `CHANGELOG.md` `[Unreleased]`.
- Trước mỗi commit: `cd app && npm test`. Trước khi mở PR: `smoke.sh`, `test-sql.sh`, `e2e.sh` trên volume trống (`COMPOSE_PROJECT_NAME` mới, **không** xoá volume cũ), `test-federation.sh` (bash ≥ 4; trên macOS dùng `~/homebrew/bin/bash`).

## Review Focus

1. **Danh mục đổi giữa hai lần tải** (`catalog.jsonld` rồi `catalog.jsonld.sig`, có gói mới chen giữa): băm không khớp → `last_error` "Danh mục và chữ ký không khớp", giữ bản đệm, **không** ghi `catalog_modified`; lần làm mới sau đạt. Test ở Task 7.
2. **Đồng hồ bên ký chạy nhanh:** `modified` ở tương lai sẽ khoá nguồn mãi vì mọi bản đúng giờ về sau "cũ hơn". Từ chối `modified` quá 1 ngày ở tương lai ("Danh mục ký lúc … ở tương lai"), không ghi nhận. Test ở Task 7.
3. **Chuỗi trong gói lệch chuẩn:** có kèm gốc (bỏ qua chứng thư trùng gốc, không lỗi), có rác ngoài khối PEM, hơn 4 chứng thư (từ chối "Chuỗi chứng thư quá dài"), PEM hỏng (từ chối, không ném lỗi thô). Test ở Task 2.
4. **Bản sao cũ ở mirror sau khi Sở ký lại:** `obtain` gặp bản giữ ở mirror có chứng thư hết hạn thì thử bản kế, không dừng. Test ở Task 5.
5. **Khoá transit vừa xoay nhưng chưa gắn chứng thư** (sập giữa `rotate` và `set-certificate`): người ký từ chối ký ("Khoá ký chưa có chứng thư") thay vì ký bằng phiên bản khoá không chứng thư. Test ở Task 1.

---

### Task 1: `vault.js` sửa lỗi, người ký transit, kiểm kết quả liên thông

**Files:**
- Modify: `app/server/vault.js`, `app/server/pki.js`
- Test: `app/server/vault.test.js`, `app/server/pki.test.js`

**Interfaces:**
- Produces: `createSigner(vault, { key: string, leaf: { certPem, chainPems }, rootPems: string[] }) → { sign(bytes: Buffer): Promise<string /* base64 DER */>, chainPem: string, cn: string, notAfter: string /* ISO */ }` trong `pki.js`. `chainPem` = lá + trung gian, đã bỏ mọi chứng thư trùng một gốc trong `rootPems`. `sign` đọc `transit/keys/<key>`, từ chối nếu `latest_version` không có `certificate_chain` hoặc chứng thư đầu của nó khác `leaf.certPem` (`Error('Khoá ký chưa có chứng thư')`), rồi gọi transit như Global Constraints.
- Produces: `ensurePki(...)` trả thêm `signer` (= `createSigner` cho `nha-phat-hanh-<id>`); `nationalSource.js` dùng `createSigner` cho `nha-phat-hanh-quoc-gia`.
- Produces: `cnOf(pem: string) → string` (CN của subject, UTF-8) trong `pki.js`, dùng lại ở Task 2.

- [ ] **Step 1: Test fail** (thêm vào test có sẵn, dùng `fetch` giả như các test hiện có)

```js
// vault.test.js
test('login answering non-JSON throws VaultError, not SyntaxError', …)          // assert.rejects(…, VaultError)
test('login without auth.client_token throws VaultError', …)
test('two concurrent 403s log in once and keep the fresh token', …)             // token mới không bị xoá; không gửi X-Vault-Token: null
// pki.test.js
test('signer strips the vault prefix and sends a prehashed sha2-256 digest', …) // body.input = sha256(bytes).base64, prehashed true, asn1
test('signer refuses when the latest key version has no certificate', …)       // /Khoá ký chưa có chứng thư/
test('signer chainPem leaves out the root', …)
test('federation result that is not a CA is refused before set-signed', …)      // ca !== true → không gọi set-signed
test('federation result with another URI SAN is refused', …)                    // khác urn:vnegov:tinh:<id>
test('federation result whose key differs from the CSR is refused', …)          // so publicKey của chứng thư với khoá trong CSR (đọc CSR bằng PEM→DER, so SPKI)
test('federation network error keeps e.cause.code in the message', …)           // ECONNREFUSED xuất hiện
test('chainsTo refuses a not-yet-valid certificate and an expired root', …)     // now = 2000-01-01 và now = 2100-01-01
```

- [ ] **Step 2: Chạy, xác nhận fail** — `cd app && node --test server/vault.test.js server/pki.test.js`
- [ ] **Step 3: Sửa `vault.js`**: `login` bọc `res.json()` và thiếu token thành `VaultError`; `login` trả token; khi 403 chỉ xoá token nếu `token === used`. **Sửa `pki.js`**: thêm `createSigner`, `cnOf`; `ensureProvinceCa` kiểm `ca===true`, URI SAN `urn:vnegov:tinh:<id>` và SPKI khớp CSR trước `set-signed` (lỗi tiếng Việt nêu điều sai); `federationSign` thêm `e.cause?.code` vào message. So SPKI với CSR: lấy khối `BEGIN CERTIFICATE REQUEST`, tìm SPKI trong DER CSR bằng cách so trực tiếp `X509Certificate.publicKey.export({type:'spki',format:'der'})` có nằm nguyên trong byte CSR không (`Buffer.indexOf`).
- [ ] **Step 4: Chạy, xác nhận đạt** — `cd app && npm test`
- [ ] **Step 5: Commit** — hai commit: `fix: keep the OpenBao client inside its error contract` và `feat: sign through OpenBao transit and check the federation result`

---

### Task 2: `trust.js` — kiểm chuỗi, phạm vi, hạn, chữ ký

**Files:**
- Create: `app/server/trust.js`, `app/server/trust.test.js`
- Create: fixtures mới trong `app/server/fixtures/pki/` + cập nhật `README.md` ở đó (bảng và lệnh sinh lại; sửa câu "chép bốn tệp" thành số đúng)

**Fixtures cần (ECDSA P-256, hạn 20 năm, sinh bằng OpenSSL 3 như README fixtures):** khoá riêng **chỉ** của các chứng thư lá dưới đây được lưu, tên `<tên>.key.pem`, README ghi rõ "khoá giả chỉ cho test". Dùng lại `goc.pem`, `tinh-hcm.pem`, `goc-la.pem`, `la-khong-ca.pem`, `cap-boi-la.pem`.

| Tệp | Chủ thể, URI SAN | Cấp bởi |
| --- | --- | --- |
| `nha-phat-hanh-hcm.pem` + `.key.pem` (sinh lại, giữ chủ thể) | `Sở Tư pháp TP.HCM`, `urn:vnegov:nha-phat-hanh:hcm` | `tinh-hcm.pem` |
| `bo.pem` + `.key.pem` | `Bộ Tư pháp (mô phỏng)`, `urn:vnegov:nha-phat-hanh:quoc-gia` | `goc.pem` |
| `hcm-gia-dong-nai.pem` + `.key.pem` | `Sở giả Đồng Nai`, `urn:vnegov:nha-phat-hanh:dong-nai` | `tinh-hcm.pem` |
| `hcm-gia-bo.pem` + `.key.pem` | `Bộ giả`, `urn:vnegov:nha-phat-hanh:quoc-gia` | `tinh-hcm.pem` |
| `hcm-ngoai.pem` + `.key.pem` | `Ngoài gốc giả`, `urn:vnegov:nha-phat-hanh:ngoai-x` | `tinh-hcm.pem` |
| `hcm-khong-ky.pem` + `.key.pem` | `Không có digitalSignature`, `urn:vnegov:nha-phat-hanh:hcm`, keyUsage chỉ `keyAgreement` | `tinh-hcm.pem` |
| `la-ngoai-cay.pem` + `.key.pem` | `Sở lạ`, `urn:vnegov:nha-phat-hanh:hcm` | `goc-la.pem` |

**Interfaces:**
- Produces: `verifyChainSigned({ bytes: Buffer, signature: string /* b64 DER */, chainPem: string, publisherId: string, rootPems: string[], now?: Date, checkExpiry?: boolean /* mặc định true */, what?: 'Gói'|'Danh mục' }) → { path: 'chung-thu', cn: string, chain: string[] /* CN từ lá lên gốc */, notAfter: string /* ISO, của lá */ }`; ném `HttpError(400, …)` với thông báo nguyên văn ở Global Constraints. Thứ tự kiểm: tách PEM (≤ 4, bỏ chứng thư trùng gốc) → mã `ngoai-` → dựng đường tới gốc (trung gian `ca===true`, `checkIssued`, `verify`) → hạn (khi `checkExpiry`, kiểm mọi chứng thư trong đường kể cả gốc) → `keyUsage digitalSignature` ở lá → URI SAN lá = `urn:vnegov:nha-phat-hanh:<publisherId>` → phạm vi (6.3 quy tắc 3) → chữ ký `crypto.verify('sha256', bytes, leafKey, sig)` (DER).
- Produces: `chainStatus({ chainPem, publisherId, rootPems, now? }) → { ok: true, cn, chain, notAfter } | { ok: false, reason: string }` — như trên nhưng không kiểm chữ ký, không ném; `reason` là thông báo ngắn tiếng Việt. Dùng ở Task 9.
- Produces: `isOutside(id: string) → boolean` (`id.startsWith('ngoai-')`).
- Produces: `formatDateVN(iso) → 'dd/mm/yyyy'`, `formatDateTimeVN(iso) → 'dd/mm/yyyy HH:mm'`.
- `keyUsage` không có trong `X509Certificate`: đọc từ DER (`cert.raw`) — tìm OID `06 03 55 1D 0F`, bỏ BOOLEAN critical nếu có, vào OCTET STRING → BIT STRING, bit `digitalSignature` là `0x80` của byte nội dung đầu tiên sau byte "unused bits". Thiếu extension → coi là không có `digitalSignature`.

- [ ] **Step 1: Test fail** (ký bằng khoá mẫu `crypto.sign('sha256', bytes, key)`)

```js
test('a Sở certificate under its province CA verifies and names the chain', …) // chain = ['Sở Tư pháp TP.HCM','CA TP.HCM (mô phỏng)','Gốc VNeGov (mô phỏng)']
test('the national publisher must be issued by the root itself', …)            // bo.pem đạt; hcm-gia-bo.pem → 'Bộ giả không có quyền phát hành gói của quoc-gia.'
test('a province CA cannot vouch for another province', …)                     // hcm-gia-dong-nai → '… không có quyền phát hành gói của dong-nai.'
test('one changed byte is reported as a change after signing', …)              // 'Gói đã bị thay đổi sau khi Sở Tư pháp TP.HCM ký.'
test('what=Danh mục changes the subject of the message', …)
test('a chain to an unknown root is refused', …)                               // la-ngoai-cay → 'Chứng thư của Sở lạ không do gốc tin cậy nào …'
test('an issuer that is not a CA breaks the chain', …)                         // cap-boi-la
test('expired and not-yet-valid use the Vietnamese date', …)                   // now 2100 → 'đã hết hạn ngày dd/mm/yyyy'; now 2000 → 'chưa có hiệu lực đến ngày'
test('checkExpiry=false accepts an expired chain but still checks the signature', …)
test('a leaf without digitalSignature is refused', …)                          // hcm-khong-ky
test('a URI SAN that differs from the manifest publisher is refused', …)       // Sở hcm ký gói ghi dong-nai → '<CN> không có quyền phát hành gói của dong-nai.'
test('a ngoai- publisher cannot use the chain path', …)                         // hcm-ngoai → 'Mã «ngoai-x» dành cho nhà phát hành ngoài gốc …'
test('a root inside the chain is ignored, junk around PEM blocks is ignored', …)
test('more than four certificates and broken PEM are refused with HttpError', …)
test('chainStatus never throws and gives a short reason', …)
```

- [ ] **Step 2: Chạy, xác nhận fail** — `cd app && node --test server/trust.test.js`
- [ ] **Step 3: Viết `trust.js`** theo Interfaces; không phụ thuộc OpenBao hay mạng.
- [ ] **Step 4: Chạy, xác nhận đạt** — `cd app && npm test`; `openssl verify` các fixture mới đúng như README.
- [ ] **Step 5: Commit** — `feat: verify package signatures against the certificate tree`

---

### Task 3: `package.js` — gói có chuỗi, danh tính theo manifest, hai đường kiểm

**Files:**
- Modify: `app/server/package.js`, `app/server/package.test.js`; sửa nơi gọi `buildPackage` trong test khác (`designer.test.js`, `layers.test.js`, `packageStore.test.js`, `nationalSource.test.js`, `sources.test.js`, `routes/packages.test.js`) cho kiểu bất đồng bộ, **chỉ đổi cách gọi**, không đổi ý nghĩa test (đổi ý nghĩa ở Task 5–7).

**Interfaces:**
- Consumes: `verifyChainSigned`, `isOutside` (Task 2).
- Produces: `buildPackage(manifest, files, signer) → Promise<Buffer>`. `signer` là `{ sign(bytes) → string|Promise<string>, chainPem?: string }`; có `chainPem` thì thêm tệp `manifest.chain.pem`.
- Produces: `readPackage(gz)` trả thêm `chainPem: string|null` và `manifestSha256: 'sha256:<hex>'` (băm byte `manifest.yaml`). `META` chấp nhận `manifest.chain.pem` (không bắt buộc).
- Produces: `resignPackage(gz, signer) → Promise<Buffer>` — giữ nguyên byte `manifest.yaml` và các tệp, chỉ thay `manifest.sig`/`manifest.chain.pem`. Gói đọc lại phải có cùng `manifestSha256`.
- Produces: `verifyPackage(pkg, { rootPems, trustedKey: (id) => Promise<string|null>, now?, checkExpiry? }) → Promise<{ path: 'chung-thu', cn, chain, notAfter } | { path: 'dau-van-tay', publicKey, fingerprint }>`. Có `chainPem` → `verifyChainSigned`. Không có → mã phải `isOutside` (nếu không: thông báo "Mã «…» thuộc cây chứng thư …"), khoá từ `trustedKey`, thiếu khoá → `Nhà phát hành "<id>" chưa được tin cậy. Hãy đối chiếu dấu vân tay của nhà phát hành này rồi cài lại`, rồi `verifySignature`.
- Removes: `instanceKey`. Giữ `keyFromSeed`, `fingerprintOf`, `verifySignature`.

- [ ] **Step 1: Test fail**

```js
test('a chain-signed package carries manifest.chain.pem and verifies', …)
test('an Ed25519 package for a province id is refused before any key lookup', …) // trustedKey không được gọi
test('an Ed25519 package for ngoai- verifies with the pinned key', …)
test('an unpinned ngoai- publisher is refused with the fingerprint hint', …)
test('resignPackage keeps manifestSha256 and changes the archive hash', …)
test('manifestSha256 is the hash of the manifest bytes', …)
```

- [ ] **Step 2–4:** chạy fail → viết → `cd app && npm test` đạt.
- [ ] **Step 5: Commit** — `feat: package format with a certificate chain and two trust paths`

---

### Task 4: Lược đồ — người ký, danh tính manifest, trạng thái danh mục

**Files:**
- Create: `app/sql/007_package_chain.sql`, `app/sql/tests/007_package_chain_test.sql`

**Nội dung (idempotent, chạy lại không lỗi):**
- `ALTER TABLE api.packages DROP CONSTRAINT IF EXISTS packages_publisher_id_fkey`; tương tự `package_sources_publisher_id_fkey` (kiểm tên ràng buộc thật bằng `\d`).
- `api.packages` thêm `manifest_sha256 text`, `chain text` (PEM, null với đường phụ), `signer jsonb` (`{ path, cn, chain, notAfter }` hoặc `{ path, fingerprint }`). Chỉ mục duy nhất `(code, publisher_id, version)` giữ nguyên (khoá chính).
- `api.package_sources` thêm `catalog_modified timestamptz`, `catalog_signed boolean NOT NULL DEFAULT false`, `catalog_signer jsonb`.
- `COMMENT ON` cho cột mới (tiếng Việt), `COMMENT ON TABLE api.trusted_publishers` sửa thành "chỉ nhà phát hành ngoài gốc (mã ngoai-)".
- Quyền giữ như `006`.

- [ ] **Step 1: Test SQL fail**: chèn `packages` với `publisher_id` không có trong `trusted_publishers` đạt; cột mới tồn tại; chạy `007` hai lần không lỗi.
- [ ] **Step 2–4:** `./scripts/test-sql.sh` trên volume trống (project mới) đạt.
- [ ] **Step 5: Commit** — `feat: store package signers and catalog freshness`

---

### Task 5: Kho dùng `trust.js`: cài, phát hành, lấy về, nguồn quốc gia

**Files:**
- Modify: `app/server/packageStore.js`, `app/server/index.js`, `app/server/nationalSource.js`, tests tương ứng (`packageStore.test.js`, `designer.test.js`, `nationalSource.test.js`).

**Interfaces:**
- Consumes: `verifyPackage`, `buildPackage`, `readPackage().manifestSha256` (Task 3); `createSigner`, `ensurePki().signer`, `.rootPems` (Task 1).
- `createPackageStore({ …, pki })` nhận thêm `pki: () => { rootPems, signer } | null`. `pki()` null (chưa dựng xong) → cài/phát hành ném `HttpError(503, 'Kho khoá chưa sẵn sàng, thử lại sau ít phút')`.
- `checkSigned(svc, pkg, { checkExpiry })` → `verifyPackage(pkg, { rootPems, trustedKey: id → public_key trong trusted_publishers | null, checkExpiry })`, trả tóm tắt người ký.
- **Hết hạn:** `checkExpiry: true` khi mã@phiên bản **chưa có** trong `api.packages` (cài mới, tải lên, lấy về, nâng cấp sang phiên bản chưa giữ, phát hành). Đọc lại gói đã giữ (`obtain` của bản đang giữ: `rollback`, `applyDue` khi bản hẹn đã giữ, `rebase`, `lockedValuesOf`, `signedBefore`, `repair`) dùng `checkExpiry: false`. Cách làm: `obtain` biết bản có `held` hay không, truyền xuống `accept`.
- `isHeld(svc, pkg)`: so `manifest_sha256` (không còn `sha256`). Khác manifest → 409 như cũ. Cùng manifest khác `sha256` → trả `{ held: true, replace: <bản mới có notAfter muộn hơn bản giữ> }`; `keep` ghi đè khi `replace`.
- `keep` ghi thêm `manifest_sha256`, `chain`, `signer`.
- `release` và `rebase`: `buildPackage(…, pki().signer)`.
- `ensureTrust()`: **không** còn ghi `trusted_publishers` cho instance hay Bộ. Chỉ thêm nguồn `NATIONAL_SOURCE_URL` (nếu đặt) với `publisher_id: 'quoc-gia'`, `ignore-duplicates` như cũ. Bỏ `NATIONAL_PUBLIC_KEY`.
- `index.js`: `waitForPlatform` gọi `ensurePki` **trước** `ensureTrust`; `createPackageStore` nhận `pki: () => app.pki`.
- `nationalSource.js`: `buildNationalSource` thành `async`, nhận `signer` thay `key`; khởi động dựng PKI (`ensureNationalPki`) **trước** rồi mới đóng gói; bỏ kiểm `PACKAGE_SIGNING_SEED`.

- [ ] **Step 1: Test fail** (người ký giả = khoá mẫu `nha-phat-hanh-hcm.key.pem` + chuỗi mẫu, `rootPems = [goc.pem]`)

```js
test('installs a chain-signed package from a publisher with no trusted_publishers row', …)
test('a changed byte is refused and written to the ledger with the CN message', …)   // dòng tu-choi, reason = 'Gói đã bị thay đổi sau khi Sở Tư pháp TP.HCM ký.'
test('an expired certificate blocks a first install but not a rollback to a held package', …)
test('obtain moves past a mirror copy whose certificate expired', …)                 // Review Focus 4
test('the same manifest with a later certificate replaces the held copy', …)
test('a different manifest under the same ref is still 409', …)
test('release signs with the instance signer and installs', …)
test('install answers 503 while the certificate tree is not ready', …)
test('ensureTrust adds the national source without writing any key', …)
test('national source packages verify against the root with the Bộ certificate', …)  // nationalSource.test.js
```

- [ ] **Step 2–4:** fail → viết → `cd app && npm test` đạt.
- [ ] **Step 5: Commit** — `feat: install and release packages through the certificate tree`; `refactor: sign the national packages in OpenBao`

---

### Task 6: Danh mục được ký

**Files:**
- Modify: `app/server/ld.js` (`catalogLd`), `app/server/routes/packages.js`, `app/server/nationalSource.js`, tests (`ld.test.js`, `routes/packages.test.js`, `nationalSource.test.js`).

**Interfaces:**
- `catalogLd({ publisher: { id, name, publicKey? }, modified: string, packages })`: thêm `'dcterms:modified': modified`; bỏ `x:publicKey` gốc của danh mục trừ khi người ký là `ngoai-`. Mỗi dataset thêm `'x:manifestSha256'`, và `'x:chain'` (PEM của gói, nếu có) hoặc, với gói `ngoai-`, `'x:publicKey'` + `'x:publisherName'` (lấy từ `trusted_publishers`).
- `modified` = `max(packages.fetched_at)` dạng ISO, không có gói thì `'1970-01-01T00:00:00.000Z'`, để hai yêu cầu liền nhau ra cùng byte.
- `GET /packages/catalog.jsonld.sig` (cùng giới hạn tần suất) trả JSON `{ "sha256": "<hex của đúng byte catalog.jsonld>", "signature": "<b64 DER>", "chain": "<PEM>" }`. Route phục vụ `catalog.jsonld` phải gửi **đúng byte đã băm** (chuỗi JSON đã dựng, không để Fastify serialize lại).
- Ký một lần cho mỗi nội dung: giữ trong bộ nhớ `{ sha256, sig }` của bản gần nhất; nội dung đổi mới gọi transit. Kho khoá chưa sẵn sàng → `.sig` trả 503, `catalog.jsonld` vẫn trả.
- Khai báo route `/packages/catalog.jsonld.sig` **trước** `/packages/:file` (hoặc loại tên này khỏi tra bảng `packages`).
- `nationalSource.js`: ký danh mục một lần lúc khởi động, phục vụ `catalog.jsonld.sig`.

- [ ] **Step 1: Test fail**

```js
test('catalog bytes are stable between two requests with no new package', …)
test('catalog.jsonld.sig hashes the exact catalog bytes and verifies with the chain', …) // verifyChainSigned(what: 'Danh mục') đạt
test('the signature is computed once per catalog content', …)                           // signer.sign gọi 1 lần qua 2 yêu cầu
test('datasets carry x:manifestSha256 and x:chain; ngoai- datasets carry their key', …)
test('catalog.jsonld.sig answers 503 while the signer is not ready', …)
test('national source serves a signed catalog', …)
```

- [ ] **Step 2–4:** fail → viết → `cd app && npm test` đạt.
- [ ] **Step 5: Commit** — `feat: sign the package catalog`

---

### Task 7: Nguồn: kiểm danh mục, chống phát lại, thêm nguồn theo đường

**Files:**
- Modify: `app/server/sources.js`, `app/server/sources.test.js`, `app/server/routes/packages.js` (+ test)

**Interfaces:**
- Consumes: `verifyChainSigned`, `isOutside`, `formatDateTimeVN` (Task 2); `pki: () => { rootPems } | null` (truyền vào `createSources`).
- `readCatalog(base)` tải `catalog.jsonld` rồi `catalog.jsonld.sig`. 404 ở `.sig` → `{ signed: false }`. Có `.sig`: `sha256` phải khớp byte (sai → `HttpError(502, 'Danh mục và chữ ký không khớp')`); có `chain` → `verifyChainSigned({ what: 'Danh mục', publisherId: x:publisherId })`; không `chain` → người ký phải `isOutside`, kiểm Ed25519 với `x:publicKey` của danh mục. Trả `{ publisher, packages, modified, signed, signer }`.
- `parseCatalog`: `x:publicKey` gốc chỉ bắt buộc khi `isOutside(x:publisherId)`; đọc `dcterms:modified` (ISO hợp lệ, bắt buộc khi đã ký); dataset giữ thêm `manifestSha256`, `chain`, `publicKey`, `publisherName`.
- `readInto(row, …)` (làm mới) theo thứ tự: nguồn đã `catalog_signed` mà bản về chưa ký → `last_error` "Nguồn này từng ký danh mục, bản chưa ký bị bỏ"; `modified` > now + 1 ngày → "Danh mục ký lúc <…> ở tương lai"; `modified` < `catalog_modified` → "Danh mục cũ hơn bản đã có (ký lúc <catalog_modified>), có thể bị phát lại"; `x:publisherId` khác `row.publisher_id` → "Nguồn đã đổi nhà phát hành"; với `ngoai-`, khoá khác khoá đã ghim → `KEY_CHANGED` như cũ. Mọi trường hợp lỗi giữ bản đệm. Đạt → ghi `catalog`, `catalog_modified`, `catalog_signed`, `catalog_signer`, `last_ok_at`.
- `preview(url) → { publisher: { id, name }, path: 'chung-thu'|'dau-van-tay'|'chua-ky', signer?: { cn, chain, notAfter }, fingerprint?: string, packages: number }`.
- `add({ url, fingerprint? }, actor)`: `chung-thu` → thêm ngay, không cần dấu vân tay; `dau-van-tay` → như M02 (so dấu vân tay, ghim khoá, mã phải `isOutside`); `chua-ky` → thêm bằng URL. Bỏ nhánh "Nguồn quốc gia chỉ được ghim qua NATIONAL_PUBLIC_KEY" và kiểm `instanceKey`. Danh mục ký bằng chuỗi tự nhận là instance này mà chuỗi không phải của Sở instance này đã bị `verifyChainSigned` chặn (phạm vi).
- Mới: `trustPublisher({ id, name, publicKey, fingerprint }, actor)` — chỉ mã `isOutside`; `fingerprint` phải khớp `fingerprintOf(publicKey)`; đã ghim khoá khác → 409 "Nhà phát hành … đã được tin cậy với một khoá khác. Không thể thay khoá". Route `POST /api/publishers/trust` (designerOnly).
- `GET /api/sources` trả thêm `catalog_modified`, `catalog_signed`, `catalog_signer`, `stale: catalog_modified < now − 7 ngày`.

- [ ] **Step 1: Test fail**

```js
test('a chain-signed catalog is added with the URL alone', …)
test('preview names the agency and the chain for a chain-signed catalog', …)
test('a ngoai- catalog still needs the fingerprint', …)
test('an Ed25519 catalog for a province id is refused', …)
test('an unsigned catalog is added and marked unsigned', …)
test('an older signed catalog is refused as a replay and the cache is kept', …)
test('a catalog dated more than a day ahead is refused and not recorded', …)          // Review Focus 2
test('a source that signed before cannot fall back to unsigned', …)
test('a catalog whose .sig hash does not match is refused without moving catalog_modified', …) // Review Focus 1
test('a changed catalog byte is reported as Danh mục đã bị thay đổi sau khi … ký.', …)
test('trustPublisher pins a ngoai- key once and refuses a second key', …)
test('trustPublisher refuses a province id', …)
test('sources list marks a catalog older than 7 days as stale', …)
```

- [ ] **Step 2–4:** fail → viết → `cd app && npm test` đạt.
- [ ] **Step 5: Commit** — `feat: verify catalogs and refuse replayed ones`; `feat: trust an outside publisher from a mirrored catalog`

---

### Task 8: Ký lại khi đổi chứng thư Sở và lan bản ký lại

**Files:**
- Modify: `app/server/pki.js` (`renewPublisher`), `app/server/packageStore.js`, `app/server/workers.js` (`startPackageTicker`), `app/server/index.js`; tests (`pki.test.js`, `packageStore.test.js`, `workflow.test.js` hoặc test ticker hiện có).

**Interfaces:**
- `renewPublisher(vault, env, pki) → Promise<{ signer, renewed: boolean }>`: gọi `ensureLeaf` cho `nha-phat-hanh-<id>` (tự cấp lại khi < 30 ngày), dựng lại `signer`; `renewed` khi chứng thư lá khác chứng thư cũ.
- `store.resignOwn() → Promise<string[] /* refs */>`: mọi gói `publisher_id = INSTANCE_ID` có `signer.notAfter` sớm hơn `pki().signer.notAfter` → `resignPackage`, `putFile` cùng `storage_key`, cập nhật `sha256`, `chain`, `signer`, `fetched_at`.
- `store.adoptResigned() → Promise<string[]>`: với mỗi gói đang giữ, tìm dataset trong danh mục đệm (nguồn đang bật) có cùng `ref` và `manifestSha256` nhưng `x:sha256` khác; nếu `chainStatus` của dataset có `notAfter` muộn hơn bản giữ → tải qua `sources.download`, kiểm như cài mới (`checkExpiry: true`), `keep` thay thế. Lỗi một gói chỉ log, không dừng các gói khác.
- Ticker: mỗi lần làm mới nguồn (`REFRESH_EVERY`) chạy `adoptResigned` sau `refresh`; mỗi 1440 lần tick (≈ 1 ngày) và một lần lúc khởi động chạy `renewPublisher` rồi, nếu `renewed` hoặc lúc khởi động, `resignOwn`. `index.js` cập nhật `app.pki.signer` khi gia hạn.

- [ ] **Step 1: Test fail**

```js
test('resignOwn re-signs only this instance packages whose certificate is older', …)
test('a re-signed package keeps its manifest hash and verifies with the new chain', …)
test('adoptResigned replaces a held copy with the longer-valid one from a catalog', …)
test('adoptResigned ignores a catalog copy with a different manifest', …)
test('a failing download in adoptResigned leaves the others to run', …)
test('the ticker renews the publisher once a day and re-signs when renewed', …)
```

- [ ] **Step 2–4:** fail → viết → `cd app && npm test` đạt.
- [ ] **Step 5: Commit** — `feat: re-sign own packages when the publisher certificate is renewed`; `feat: adopt re-signed copies from source catalogs`

---

### Task 9: API cho giao diện: trạng thái chữ ký

**Files:**
- Modify: `app/server/packageStore.js` (`available`, `installed`), `app/server/routes/packages.js`, tests.

**Interfaces:**
- `available()` mỗi dòng bỏ `trusted`, thêm `signature`:
  - `{ status: 'chung-thu', cn, chain, notAfter }` khi `chainStatus` ok;
  - `{ status: 'dau-van-tay', fingerprint }` khi `ngoai-` và khoá đã ghim;
  - `{ status: 'chua-tin', publisherName, publicKey, fingerprint }` khi `ngoai-` chưa ghim (dữ liệu cho nút "Tin cậy nhà phát hành");
  - `{ status: 'loi', reason }` khi chuỗi hỏng/hết hạn/sai phạm vi, hoặc gói không phải `ngoai-` mà thiếu chuỗi.
  `publisherName` lấy từ `cn` khi có chuỗi.
- `installed()` mỗi gói có `package.signer` (như lưu) và `package.expired: boolean` (`signer.notAfter < now`).
- `GET /api/packages/signer` (designerOnly) → `{ cn, notAfter, chain }` của người ký instance, 503 khi chưa sẵn sàng.

- [ ] **Step 1: Test fail** — mỗi trạng thái của `available` một test; `installed` đánh dấu `expired`; route signer 200/503.
- [ ] **Step 2–4:** fail → viết → `cd app && npm test` đạt.
- [ ] **Step 5: Commit** — `feat: expose package signers to the Kho`

---

### Task 10: Giao diện Kho và Xưởng

**Files:**
- Modify: `app/web/app/(main)/kho/page.js` (và CSS liên quan nếu có), `app/web/app/(main)/thiet-ke/page.js`. Đọc `DESIGN.md` trước; chỉ dùng token và chip có sẵn.

**Nội dung (đúng chữ ở design 6.6 mục 5–6):**
- `PackageRow`: chip thay "Nhà phát hành tin cậy" theo `signature.status`: `ok ✓ Ký bởi <cn>`; `ok ✓ Ngoài gốc, tin bằng dấu vân tay`; `warn ! Ngoài gốc, chưa tin cậy` + nút "Tin cậy nhà phát hành"; `bad ✕ Chứng thư không hợp lệ` + `reason`. Nút cài/lấy về chỉ hiện khi `chung-thu` hoặc `dau-van-tay`.
- Nút "Tin cậy nhà phát hành" mở hộp thoại cùng kiểu ô đối chiếu dấu vân tay của thẻ Nguồn (tên, dấu vân tay, ô nhập, chú thích kênh khác), gọi `POST /api/publishers/trust`, xong tải lại danh sách.
- `ConfirmDialog`: khối "Chữ ký": Ký bởi; chuỗi rút gọn `chain.join(' ← ')`; "Chứng thư còn hạn đến <dd/mm/yyyy>"; chip "Gốc mô phỏng" luôn hiện khi `chung-thu`. Đường phụ: "Nhà phát hành ngoài gốc, tin bằng dấu vân tay <fingerprint>".
- `InstalledRow`: `package.expired` → chip `warn` "Chứng thư nhà phát hành đã hết hạn, gói vẫn chạy".
- `SourcesTab`: "Danh mục ký bởi <cn>, lúc <dd/mm/yyyy HH:mm>" hoặc chip "Danh mục chưa ký"; `stale` → chip `warn` "Danh mục chưa được làm mới". Thêm nguồn: `preview.path === 'chung-thu'` → hiện tên cơ quan, chuỗi, nút Thêm không có ô dấu vân tay; `dau-van-tay` → giữ luồng M02; `chua-ky` → cảnh báo "Danh mục chưa ký" + nút Thêm.
- Xưởng, hộp xác nhận xuất bản: dòng "Sẽ ký bằng: <cn>, chứng thư đến <dd/mm/yyyy>" từ `GET /api/packages/signer`; lỗi tải thì hiện "Chưa đọc được chứng thư ký" và vẫn cho xuất bản (máy chủ tự từ chối nếu kho khoá chưa sẵn sàng).

- [ ] **Step 1:** `cd app && npm run build` (hoặc lệnh build web có sẵn) đạt; `npm test` đạt.
- [ ] **Step 2:** Chạy stack, mở Kho và Xưởng bằng trình duyệt, xem đủ bốn trạng thái chip (dùng dữ liệu của `test-federation.sh` hoặc fake), Tab/Enter tới được mọi nút mới, hộp thoại giữ focus như `ConfirmDialog` cũ. Chạy checklist `DESIGN.md`.
- [ ] **Step 3: Commit** — `feat: show package signers in the Kho and the Studio`

---

### Task 11: Bỏ hạt khoá, nhà phát hành ngoài gốc, kiểm thử liên tỉnh, tài liệu

**Files:**
- Modify: `scripts/init-env.sh`, `scripts/init-instance.sh`, `app/compose.yml`, `compose.source.yml`, `.env.example`, `scripts/smoke.sh`, `scripts/e2e.sh` (nếu có chỗ thêm nguồn bằng dấu vân tay), `scripts/test-federation.sh`
- Create: `scripts/ky-goi-ngoai.sh`, `app/server/kyGoiNgoai.js` (CLI trong image app, dùng `package.js` + `ld.js`), `compose.ngoai.yml` (dịch vụ `nginx` phục vụ thư mục tĩnh trong mạng `vnegov-federation`)
- Docs: `README.md` (bảng cấu hình bỏ hai biến, đoạn "máy đã có .env", giới hạn đã biết dòng 255, "Giấy phép" thêm nginx), `CHANGELOG.md` `[Unreleased]`, `COPYRIGHT.md` (nginx), `docs/adr/0011-…` bảng image, `docs/guides/nhieu-instance.md` (thêm nguồn chỉ bằng URL, nhà phát hành ngoài gốc), `docs/architecture.md` nếu nhắc khoá Ed25519.

**Nội dung:**
- `init-env.sh`, `init-instance.sh`: không sinh `PACKAGE_SIGNING_SEED`, không ghi `NATIONAL_PUBLIC_KEY`. `.env` cũ còn hai biến thì vô hại (không ai đọc).
- `ky-goi-ngoai.sh <thư-mục-thủ-tục> <mã-ngoai-…> <tên> <thư-mục-ra> [tệp-khoá]`: khoá Ed25519 32 byte sinh vào `[tệp-khoá]` (mặc định `<thư-mục-ra>/../khoa-<mã>.key`, ngoài thư mục phục vụ, quyền 600) nếu chưa có; ghi `<thư-mục-ra>/packages/<tệp>.tar.gz`, `catalog.jsonld`, `catalog.jsonld.sig` (không `chain`) ; in dấu vân tay. Chạy bằng image app đã build (`docker run --rm --entrypoint node -v …`), không cần Node trên máy. Từ chối mã không `ngoai-`.
- `nginx`: image chính thức, tag bản vá ghim, kiểm LICENSE và arm64 trước khi thêm.
- `test-federation.sh` thêm (giữ nguyên các kiểm cũ, đổi chỗ thêm nguồn hcm thành chỉ URL):
  1. dong-nai thêm nguồn hcm **không** gửi `fingerprint` → đạt, `catalog_signed` true (13.6 phần một).
  2. Gói hcm sửa 1 byte **trong `manifest.yaml`** (sửa tệp nội dung thì băm hỏng trước khi tới chữ ký), tải lên dong-nai → 400 `Gói đã bị thay đổi sau khi Sở Tư pháp TP.HCM ký.` và có dòng `tu-choi` trong sổ (13.4).
  3. Gói ký bằng khoá Sở hcm nhưng manifest ghi `nha_phat_hanh: dong-nai` → từ chối `Sở Tư pháp TP.HCM không có quyền phát hành gói của dong-nai.` (13.5).
  Cách dựng gói cho 2 và 3: `docker compose exec` vào container app của hcm, chạy `node --input-type=module -e` dùng `readPackage`/`packTar` (2: đổi một byte manifest, giữ chữ ký cũ) và `vaultFromEnv` + `createSigner` + `buildPackage` (3); tệp ra chép về máy bằng `docker compose cp`. Không thêm endpoint hay biến thử nghiệm vào mã.
  4. `ky-goi-ngoai.sh` + `compose.ngoai.yml`: dong-nai thêm nguồn `ngoai-thu-nghiem` bằng dấu vân tay, cài gói → đạt; cùng gói qua mirror hcm hiện `chua-tin` ở một instance chưa ghim, sau `POST /api/publishers/trust` thì cài được (13.6 phần hai).
  5. Tắt quoc-gia: hcm vẫn phát hành gói mới, dong-nai vẫn cài gói hcm (phần gói của 13.7).
  6. Phát lại danh mục: dựng một nguồn giả (nginx) phục vụ bản danh mục + `.sig` cũ của hcm đã lưu từ trước, sau bản mới → `last_error` chứa "có thể bị phát lại".
  7. Ký lại: không giả lập được 2 năm trên stack thật mà không thêm cơ chế thử nghiệm vào mã, nên cảnh này chỉ có ở unit test (Task 8); ghi rõ trong phần tóm tắt test của PR.
- `smoke.sh`: kiểm `/packages/catalog.jsonld.sig` trả 200 và `sha256` khớp băm `catalog.jsonld`.

- [ ] **Step 1:** sửa script/compose/docs; `grep` ở Global Constraints rỗng.
- [ ] **Step 2:** `./scripts/init-env.sh` trên thư mục sạch (bản sao tạm) không còn sinh hai biến; `docker compose config` không báo thiếu biến.
- [ ] **Step 3:** `smoke.sh`, `test-sql.sh`, `e2e.sh` (project mới, volume trống) đạt; `test-federation.sh` đạt toàn bộ.
- [ ] **Step 4: Commit** (mỗi việc một commit) — `chore: drop the package signing seed and the national key`; `feat: sign packages for an outside publisher`; `test: cover chain-signed packages across instances`; `docs: describe chain-signed packages and outside publishers`

---

## Tự soát

- Phủ thiết kế: 6.1 (T3), 6.2 (T3, T5, T7), 6.3 (T2), 6.4 + 6.6.3 (T6, T7), 6.5 (T1, T5), 6.6.1 (T11), 6.6.2 (T2, T3, T7), 6.6.4 (T5, T8), 6.6.5 (T9, T10), 6.6.6 (T6, T7, T9, T10), việc PR 1 để lại (T1), tiêu chí 13.4–13.7 và 13.9 phần hạt khoá (T11).
- Ngoài PR 2: CRL/thu hồi (6.3 quy tắc 4, 13.8) để PR 4; PR 2 không ghi gì về thu hồi vào sổ.
