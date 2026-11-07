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
# Plan triển khai M02: Gói thủ tục và Kho

> **Ghi chú sau M03 (07/11/2026):** plan này đã thực hiện xong. Phần ký và tin cậy trong đó (khoá Ed25519 sinh từ `PACKAGE_SIGNING_SEED`, ghim khoá theo dấu vân tay, `NATIONAL_PUBLIC_KEY`, gói định dạng 1) đã được thay bằng chuỗi chứng thư mô phỏng trong OpenBao và gói định dạng 2; xem [2026-11-07-chu-ky-so-design.md](2026-11-07-chu-ky-so-design.md). Nội dung dưới đây giữ nguyên như lúc viết.

**Goal:** Thủ tục trở thành gói `.tar.gz` có chữ ký: tìm, cài, tùy biến, cập nhật, gỡ, tải về và liên thông kiểu apt giữa các instance; Đồng Nai cài gói TP.HCM dưới 30 giây khi Nguồn quốc gia đã tắt.

**Architecture:** Lõi thuần (`tar.js`, `package.js`, `layers.js`) đọc, ký, ghép gói mà không chạm mạng. `packageStore.js` là đường cài duy nhất và gọi lại `publish()` hiện có, nên danh mục, biểu mẫu và trợ lý không đổi. `sources.js` đọc danh mục JSON-LD của các nguồn; mỗi instance phát lại mọi gói nó giữ.

**Tech Stack:** Node 22 ESM, Fastify 5, `node:crypto` (Ed25519), `node:zlib`, npm `yaml`, PostgREST, Flowable, SeaweedFS, Next.js static export, Docker Compose.

**Spec:** `docs/design/2026-11-06-goi-thu-tuc-va-kho-design.md`

## Global Constraints

- JavaScript ESM, 2 khoảng trắng, không dấu chấm phẩy, nháy đơn. Định danh tiếng Anh, chữ hiển thị tiếng Việt.
- Mọi tệp mã mới mở đầu bằng header đầy đủ của dự án (xem mục Giấy phép trong `CONTRIBUTING.md`), không có chú thích mô tả tệp ngay sau đó. JSON và CSV mới khai báo trong `REUSE.toml`.
- `cd app && npm test` và `uvx reuse lint` xanh trước mỗi commit. Đổi `app/sql/`: thêm `./scripts/test-sql.sh`. Đổi Tầng 1: thêm `./scripts/smoke.sh`. Đổi BFF, Xưởng: thêm `./scripts/e2e.sh`.
- Cài từ sạch không đổi: `./scripts/init-env.sh && docker compose up -d` chạy một instance TP.HCM, mọi biến mới có mặc định giữ hành vi cũ.
- Cấu hình chỉ qua `.env`. Không ghi đường dẫn tuyệt đối.
- Commit tác giả `ttadev24 <tta24.dev@gmail.com>`, không có `Co-authored-by`, không dấu vết AI, dạng `<type>: <description>`.
- Làm trên nhánh `feat/goi-thu-tuc` tách từ `main` trong worktree riêng. Worktree `main` đang có thay đổi `.gitignore` chưa commit của người dùng; đừng đưa nó vào commit. Commit cục bộ theo từng task. **`git push` và tạo PR phải hỏi người dùng trước.**
- UI theo `DESIGN.md`, nhưng `app/web/app/globals.css` chưa chuyển sang token của `DESIGN.md` (việc của M11). Kho dùng lớp và biến đang có (`.tabs`, `.chip`, `.error`, `--surface-2`, `--pill`); không thêm màu chữ thẳng. Trạng thái luôn có chữ, không chỉ màu.
- Dữ liệu và khoá của Bộ là mô phỏng: tên nhà phát hành hiển thị `Bộ Tư pháp (mô phỏng)`.

## Review Focus

- **Nguồn trả rác, treo hoặc quá lớn:** danh mục không phải JSON, thiếu trường, trỏ `downloadURL` ra miền khác hoặc không trả lời. Mong đợi: nguồn đó báo lỗi trên dòng của nó, các nguồn khác vẫn dùng được. Test ở Task 8.
- **Cài đè lên thứ đang có:** thủ tục chưa đóng gói, của nhà phát hành khác, hoặc đang có bản nháp ở Xưởng (`publish()` xoá `draft`). Mong đợi: 409, chỉ cài khi gửi lại `overwrite: true`. Test ở Task 6.
- **Bấm cài hai lần hoặc hai cán bộ cùng cài một mã:** mong đợi lần sau nhận 409, không có hai bản triển khai. Test ở Task 6.
- **Gói ký hợp lệ nhưng nội dung độc:** tờ khai dùng mã trường hệ thống (`initiator`), nhãn chứa `<`, `so_gio` không phải số. Mong đợi: rào chắn từ chối hoặc XML được thoát. Test ở Task 5, 6.
- **Hồ sơ đang chạy khi nâng cấp hoặc gỡ:** mong đợi hồ sơ đi tiếp trên định nghĩa cũ. Test ở Task 18.

---

## Bản đồ tệp

| Tệp | Trách nhiệm |
|---|---|
| `app/server/instance.js` | Đọc danh tính instance từ env |
| `app/server/tar.js` | Đọc và ghi ustar `.tar.gz` trong bộ nhớ |
| `app/server/package.js` | Khoá, ký, đóng gói, đọc gói, ref, SemVer |
| `app/server/layers.js` | Ghép lớp, tách lớp, rào chắn, so sánh |
| `app/server/packageStore.js` | Cài, lấy về, phát hành, nâng cấp, quay lại, gỡ |
| `app/server/sources.js` | Danh sách nguồn, đọc danh mục, tải gói |
| `app/server/nationalSource.js` | Dịch vụ Nguồn quốc gia mô phỏng |
| `app/server/routes/packages.js` | `/api/packages/*`, `/api/sources/*`, `/packages/*` |
| `app/sql/006_packages.sql` | Bảng gói và sổ cài gói |
| `app/web/app/(main)/kho/page.js` | Màn hình Kho, bốn thẻ |
| `app/web/app/(main)/kho/InstallDialog.js`, `Compare.js` | Hộp thoại cài, màn hình so sánh |
| `scripts/init-instance.sh`, `compose.instance.yml`, `compose.no-llm.yml`, `compose.source.yml` | Nhiều stack trên một máy |
| `scripts/test-federation.sh` | Kịch bản nghiệm thu mục 11 của spec |

---

## Lát 1: Hai stack

### Task 1: Danh tính instance và bỏ gắn cứng TP.HCM

**Files:**
- Create: `app/server/instance.js`, `app/server/instance.test.js`
- Modify: `app/server/ld.js`, `app/server/routes/id.js`, `app/server/routes/public.js`, `app/server/assistant.js`, `app/server/issuing.js`, `app/server/seed.js`, `app/web/app/(main)/page.js`, `app/web/app/(main)/do-thi/page.js`, `.env.example`
- Test: `app/server/ld.test.js`, `app/server/seed.test.js`, `app/server/assistant.test.js`

**Interfaces:**
- Produces: `instance() -> { id, name, publisherName, provinceCode, provinceName, place }`, đọc env mỗi lần gọi.

- [ ] **Step 1: Viết test hỏng**

```js
test('instance defaults to TP.HCM and follows env', (t) => {
  assert.deepEqual(instance(), { id: 'hcm', name: 'TP.HCM', publisherName: 'Sở TP.HCM', provinceCode: '79', provinceName: 'Thành phố Hồ Chí Minh', place: 'TP. Hồ Chí Minh' })
  process.env.INSTANCE_ID = 'dong-nai'; process.env.INSTANCE_NAME = 'Đồng Nai'
  t.after(() => { delete process.env.INSTANCE_ID; delete process.env.INSTANCE_NAME })
  assert.equal(instance().publisherName, 'Sở Đồng Nai')
})

test('service and province follow the instance', () => { // ld.test.js
  process.env.INSTANCE_PROVINCE_CODE = '75'; process.env.INSTANCE_PROVINCE_NAME = 'Tỉnh Đồng Nai'
  assert.match(serviceLd(row).areaServed['@id'], /\/id\/area\/75$/)
  assert.equal(provinceLd().name, 'Tỉnh Đồng Nai')
})

test('SEED_SERVICES=false seeds laws but publishes no service', async () => { // seed.test.js
  let published = 0
  await seed({ gw, svc: 'token', readData: () => data, sync: async () => ({}), publish: async () => { published++ }, seedServices: false })
  assert.equal(published, 0)
})
```

Giá trị `75` trong test chỉ là số thử; mã Đồng Nai thật lấy ở Task 2.

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL, không có `./instance.js`.

- [ ] **Step 3: Làm**

`instance()` đọc `INSTANCE_ID`, `INSTANCE_NAME`, `INSTANCE_PROVINCE_CODE`, `INSTANCE_PROVINCE_NAME`, `INSTANCE_PLACE`; mặc định như test, `publisherName` là `Sở ${name}`. `ld.js`: xoá `HCM_CODE`, dùng `instance()` trong `hcmRef` (đổi tên `provinceRef`) và `provinceLd`. `routes/id.js`: `if (code === instance().provinceCode)`. `assistant.js`: thay `TP.HCM` bằng `instance().name`. `issuing.js`: thay `TP. Hồ Chí Minh` bằng `instance().place`. `seed()` nhận `seedServices = process.env.SEED_SERVICES !== 'false'`, khi `false` bỏ vòng `publish`. `routes/public.js`: bỏ các dòng có cột tỉnh bằng `instance().name` khỏi `OUTSIDE_NAMES` trước khi gọi `buildAreaIndex`, nếu không trợ lý Đồng Nai sẽ coi phường của chính nó là ngoài địa bàn; `areas-vn-names.csv` không chứa TP.HCM nên hành vi mặc định không đổi. Hai chữ `TP.HCM` trong giao diện đổi sang câu trung tính: `page.js:111` thành `Có nhiều “{r.name}”. Bạn hỏi về quận/huyện nào?`, `do-thi/page.js:83` thành `...đến các thủ tục áp dụng và Điều luật làm căn cứ.` Ghi các biến vào `.env.example` kèm mặc định.

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: PASS toàn bộ, gồm `assistant.test.js:187` và `issuing.test.js:98` không đổi.

- [ ] **Step 5: Commit**

```bash
git add app/server .env.example
git commit -m "refactor: read province identity from the environment"
```

### Task 2: Stack thứ hai khởi động và đăng nhập được

Đây là cổng của cả module. Hỏng ở đây thì dừng, báo người dùng, dùng đường lui chung realm ở mục 10 của spec.

**Files:**
- Create: `scripts/init-instance.sh`, `compose.instance.yml`, `compose.no-llm.yml`, `platform/keycloak/realm-dong-nai.json`, `app/data/areas-dong-nai.csv`, `docs/guides/nhieu-instance.md`
- Modify: `docker-compose.yml`, `app/compose.yml`, `app/Dockerfile`, `app/sql/002_areas.sql`, `platform/keycloak/realm-vnegov.json`, `scripts/build-areas.mjs`, `scripts/init-env.sh`, `.gitignore`, `.env.example`, `REUSE.toml`

**Interfaces:**
- Produces: `./scripts/init-instance.sh` sinh `.env.quoc-gia`, `.env.hcm`, `.env.dong-nai`; lệnh `docker compose --env-file .env.<id> up -d`.

| Biến | Mặc định (giữ hành vi cũ) | hcm | dong-nai |
|---|---|---|---|
| `COMPOSE_PROJECT_NAME` | `vnegov` | `hcm` | `dong-nai` |
| `APP_PORT` | 8000 | 8100 | 8200 |
| `KEYCLOAK_PORT` | 8080 | 8180 | 8280 |
| `GATEWAY_PORT` | 9080 | 9180 | 9280 |
| `S3_PORT` | 8333 | 8433 | 8533 |
| `KEYCLOAK_PUBLIC_URL` | `http://localhost:8080` | `http://localhost:8180` | `http://localhost:8280` |
| `APP_PUBLIC_URL` | `http://localhost:8000` | `http://localhost:8100` | `http://localhost:8200` |
| `REALM_FILE` | `./platform/keycloak/realm-vnegov.json` | mặc định | `./platform/keycloak/realm-dong-nai.json` |
| `AREAS_FILE` | `areas-hcm.csv` | mặc định | `areas-dong-nai.csv` |
| `SEED_SERVICES` | `true` | `true` | `false` |
| `LLM_URL` | `http://ollama:11434/v1` | mặc định | `http://ollama-shared:11434/v1` |

- [ ] **Step 1: Đưa cổng và URL ra biến** trong `docker-compose.yml` và `app/compose.yml`: cổng theo bảng; `KC_HOSTNAME: ${KEYCLOAK_PUBLIC_URL:-http://localhost:8080}`; `TOKEN_ISSUER: ${KEYCLOAK_PUBLIC_URL:-http://localhost:8080}/realms/vnegov`; volume realm theo `REALM_FILE`, đích giữ nguyên `realm-vnegov.json`; truyền `INSTANCE_*`, `SEED_SERVICES`, `PACKAGE_SIGNING_SEED`, `NATIONAL_SOURCE_URL`, `NATIONAL_PUBLIC_KEY` cho `app`.

`realm-vnegov.json`: `redirectUris`, `webOrigins` dùng placeholder `${APP_PUBLIC_URL}` kèm `http://localhost:5173`; `keycloak` nhận `APP_PUBLIC_URL: ${APP_PUBLIC_URL:-http://localhost:8000}`.

- [ ] **Step 2: Build arg.** Trong stage `build` của `app/Dockerfile` thêm `ARG NEXT_PUBLIC_KEYCLOAK_URL=http://localhost:8080` và `ENV NEXT_PUBLIC_KEYCLOAK_URL=$NEXT_PUBLIC_KEYCLOAK_URL` trước `RUN npm test`. `app/compose.yml`: `build: { context: ./app, args: { NEXT_PUBLIC_KEYCLOAK_URL: ${KEYCLOAK_PUBLIC_URL:-http://localhost:8080} } }`.

- [ ] **Step 3: Dữ liệu phường.** `scripts/build-areas.mjs` nhận tham số `--province "<tên đúng trong dữ liệu gốc>" --out <tệp>`, mặc định TP.HCM và `areas-hcm.csv`; `areas-vn-names.csv` chỉ ghi khi chạy mặc định. Chạy cho Đồng Nai, đọc tên tỉnh và `provinceCode` từ cột dữ liệu gốc. `app/compose.yml` gắn `./app/data/${AREAS_FILE:-areas-hcm.csv}:/areas/areas.csv:ro` cho `app-migrate`; `002_areas.sql` đổi thành `\copy staging FROM '/areas/areas.csv' ...`. Khai báo tệp mới trong khối MIT của `REUSE.toml`.

- [ ] **Step 4: Realm Đồng Nai.** `realm-dong-nai.json` là bản sao `realm-vnegov.json`, thay người dùng bằng `dan.dongnai` (citizen), `canbo.dongnai` (officer, `ward_code` là một mã phường thật trong CSV vừa sinh), `quantri.dongnai` (designer).

- [ ] **Step 5: Override.** `compose.instance.yml`: `networks.federation: { name: vnegov-federation, external: true }`; `app` vào `default` và `federation` với bí danh `app-${INSTANCE_ID}`; `ollama` vào `federation` với bí danh `ollama-shared`. `compose.no-llm.yml`: `ollama`, `ollama-pull` có `profiles: [llm]`; `app.depends_on: !override` chỉ còn `app-migrate`, `gateway`, `storage` (mẫu `!override` ở `compose.local.yml`).

- [ ] **Step 6: Script.** `scripts/init-instance.sh`: `cd` về gốc repo, chạy `docker network create vnegov-federation || true`; với mỗi id trong `quoc-gia hcm dong-nai`, sinh `.env.<id>` một lần, giữ nguyên nếu đã có; bí mật sinh như `init-env.sh`; `COMPOSE_FILE` của hcm là `docker-compose.yml:app/compose.yml:compose.instance.yml`, dong-nai thêm `:compose.no-llm.yml`. `PACKAGE_SIGNING_SEED=$(head -c 32 /dev/urandom | base64)`, cũng thêm vào `init-env.sh`. `.gitignore`: thêm `.env.*` và `!.env.example`.

- [ ] **Step 7: Xác minh**

```bash
./scripts/init-instance.sh
docker compose --env-file .env.hcm up -d --build
docker compose --env-file .env.dong-nai up -d --build
docker compose --env-file .env.dong-nai exec -T postgres psql -U postgres -tAc 'select count(*) from api.areas'
curl -s -d grant_type=password -d client_id=vnegov-web -d username=quantri.dongnai --data-urlencode "password=$(grep ^DEMO_USER_PASSWORD .env.dong-nai | cut -d= -f2)" localhost:8280/realms/vnegov/protocol/openid-connect/token | jq -r .token_type
```

Mong đợi: số phường Đồng Nai lớn hơn 0, `Bearer`. Mở `http://localhost:8200`, đăng nhập `quantri.dongnai` thành công qua trình duyệt, `/api/me` trả vai `designer`. Gọi `curl -H "Authorization: Bearer <token>" localhost:9280/data/areas?limit=1` qua cổng API, mong đợi 200: APISIX đọc issuer từ `discovery` nội bộ `keycloak:8080`, nên `platform/apisix/apisix.yaml` không phải sửa, nhưng phải xác nhận token mang issuer `localhost:8280` vẫn được nhận. Rồi kiểm mặc định: `docker compose config` với `.env` cũ không đổi cổng; `./scripts/smoke.sh` xanh trên stack mặc định.

- [ ] **Step 8: Viết `docs/guides/nhieu-instance.md`** tiếng Việt: lệnh ở Step 7, bảng cổng, cách dừng, cách xoá dữ liệu.

- [ ] **Step 9: Commit**

```bash
git add docker-compose.yml app/compose.yml app/Dockerfile app/sql/002_areas.sql app/data/areas-dong-nai.csv scripts compose.instance.yml compose.no-llm.yml platform/keycloak REUSE.toml .env.example .gitignore docs/guides/nhieu-instance.md
git commit -m "feat: run several instances on one machine"
```

---

## Lát 2: Lõi gói

### Task 3: Đọc và ghi tar trong bộ nhớ

**Files:** Create `app/server/tar.js`, `app/server/tar.test.js`

**Interfaces:**
- Produces: `packTar(entries: [string, Buffer][]) -> Buffer` (gzip, mtime 0, thứ tự giữ nguyên, nên kết quả ổn định); `unpackTar(gz: Buffer, { maxBytes }) -> Map<string, Buffer>`. Lỗi là `HttpError(400, ...)` từ `./forms.js`.

- [ ] **Step 1: Viết test hỏng**

```js
const files = () => [['manifest.yaml', Buffer.from('ma: x\n')], ['nguon/a.pdf', Buffer.alloc(1000, 1)]]

test('round trip keeps names and bytes', () => {
  assert.deepEqual([...unpackTar(packTar(files()), { maxBytes: 1e6 }).keys()], ['manifest.yaml', 'nguon/a.pdf'])
})
test('packing the same files twice gives the same bytes', () => {
  assert.ok(packTar(files()).equals(packTar(files())))
})
for (const name of ['../x', '/etc/passwd', 'a/../b', 'a\\b']) {
  test(`rejects the entry name ${name}`, () => { assert.throws(() => unpackTar(rawTar({ name }), { maxBytes: 1e6 }), { status: 400 }) })
}
test('rejects a symlink entry', () => { assert.throws(() => unpackTar(rawTar({ name: 'a', type: '2' }), { maxBytes: 1e6 }), { status: 400 }) })
test('rejects a duplicate name', () => { assert.throws(() => unpackTar(packTar([['a', Buffer.alloc(1)], ['a', Buffer.alloc(1)]]), { maxBytes: 1e6 }), { status: 400 }) })
test('rejects a bad header checksum', () => { assert.throws(() => unpackTar(rawTar({ name: 'a', badChecksum: true }), { maxBytes: 1e6 }), { status: 400 }) })
test('rejects a compression bomb', () => { assert.throws(() => unpackTar(packTar([['a', Buffer.alloc(2e6)]]), { maxBytes: 1e6 }), { status: 400 }) })
test('rejects bytes that are not gzip', () => { assert.throws(() => unpackTar(Buffer.from('nope'), { maxBytes: 1e6 }), { status: 400 }) })
```

`rawTar` là helper trong test, tự dựng header 512 byte để tạo tệp `packTar` không tạo được.

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL, không có `./tar.js`.

- [ ] **Step 3: Làm.** Dùng `gzipSync`, `gunzipSync(gz, { maxOutputLength: maxBytes })`. Tên phải khớp `^[a-z0-9][a-z0-9.-]*(\/[a-z0-9][a-z0-9.-]*)*$`, không chứa đoạn `..`. Chỉ nhận typeflag `0` hoặc NUL. Dừng ở khối toàn số 0. Không kiểm danh sách tên ở đây; `package.js` làm việc đó.

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/server/tar.js app/server/tar.test.js
git commit -m "feat: read and write tar archives in memory"
```

### Task 4: Đóng gói, ký, đọc gói

**Files:**
- Create: `app/server/package.js`, `app/server/package.test.js`, `docs/spec/goi-thu-tuc/manifest.schema.json`, `thu-tuc.schema.json`, `luong.schema.json`, `to-khai.schema.json`, `giay-ket-qua.schema.json`, `ghi-de.schema.json`
- Modify: `app/package.json`, `app/package-lock.json`, `COPYRIGHT.md`, `README.md`

**Interfaces:**
- Consumes: `packTar`, `unpackTar`.
- Produces:
  - `LIMITS = { archive: 10485760, unpacked: 31457280 }`
  - `keyFromSeed(seedB64) -> { sign(Buffer) -> string, publicKey: string, fingerprint: string }`; `publicKey` là 32 byte thô mã base64
  - `fingerprintOf(publicKeyB64) -> string` (16 ký tự hex đầu của sha256, chia nhóm 4 bằng `:`)
  - `buildPackage(manifest, files: Map<string, Buffer>, key) -> Buffer`; tự điền `tep`, thêm `manifest.yaml`, `manifest.sig`
  - `readPackage(gz) -> { manifest, files, data, manifestBytes, signature, sha256 }`; `data` là các YAML đã parse theo tên tệp
  - `verifySignature(pkg, publicKeyB64)`; ném `HttpError(400, ...)`
  - `refOf(manifest)`, `parseRef(ref) -> { code, publisher, version }`, `fileNameOf(ref)`, `compareVersions(a, b)`, `bumpMinor(v)`

- [ ] **Step 1: Thêm thư viện**

```bash
cd app && npm install --save-exact yaml && npm view yaml license && head -3 node_modules/yaml/LICENSE
```

Ghi `yaml` vào `COPYRIGHT.md` (tên, phiên bản, giấy phép đọc được ở trên, mô tả, URL) và mục "Giấy phép" của README. Giấy phép không tương thích Apache-2.0 thì dừng và hỏi người dùng.

- [ ] **Step 2: Viết test hỏng**

```js
const key = keyFromSeed(Buffer.alloc(32, 7).toString('base64'))
const manifest = { dinh_dang: 1, ma: '2.000815', ten: 'Chứng thực bản sao', phien_ban: '1.0.0', lop: 'quoc-gia', nha_phat_hanh: 'quoc-gia', hieu_luc_tu: '2026-11-01', tham_dinh: false, dua_tren: { quoc_gia: null, tinh: null } }
const pack = (over = {}, files = new Map([['thu-tuc.yaml', Buffer.from('processingTime: P1D\n')]])) => buildPackage({ ...manifest, ...over }, files, key)

test('a signed package reads back and verifies', () => {
  const pkg = readPackage(pack())
  assert.equal(refOf(pkg.manifest), '2.000815/quoc-gia@1.0.0')
  assert.equal(pkg.data['thu-tuc.yaml'].processingTime, 'P1D')
  verifySignature(pkg, key.publicKey)
})
test('changing one byte of any file names that file', () => {
  const gz = withFile(pack(), 'thu-tuc.yaml', Buffer.from('processingTime: P2D\n'))
  assert.throws(() => readPackage(gz), (e) => e.status === 400 && e.message.includes('thu-tuc.yaml'))
})
test('changing the manifest breaks the signature', () => {
  const pkg = readPackage(withManifestEdit(pack(), (m) => m.replace('1.0.0', '9.0.0')))
  assert.throws(() => verifySignature(pkg, key.publicKey), { status: 400 })
})
test('a signature from another key fails', () => {
  const other = keyFromSeed(Buffer.alloc(32, 8).toString('base64'))
  assert.throws(() => verifySignature(readPackage(pack()), other.publicKey), { status: 400 })
})
test('rejects a file not listed in the manifest', () => { assert.throws(() => readPackage(withFile(pack(), 'luong.yaml', Buffer.from('buoc: []\n'))), { status: 400 }) })
test('rejects a listed file that is missing', () => { assert.throws(() => readPackage(withoutFile(pack(), 'thu-tuc.yaml')), { status: 400 }) })
test('rejects a name outside the allowed list', () => { assert.throws(() => readPackage(signedWith(pack, 'to-khai.exe')), { status: 400 }) })
test('rejects province files in a quoc-gia package', () => { assert.throws(() => readPackage(signedWith(pack, 'luong.yaml')), { status: 400 }) })
test('rejects thu-tuc.yaml in a tinh package that has a national base', () => {
  assert.throws(() => readPackage(pack({ lop: 'tinh', nha_phat_hanh: 'hcm', dua_tren: { quoc_gia: '2.000815/quoc-gia@1.0.0', tinh: null } })), { status: 400 })
})
for (const over of [{ ma: '../x' }, { phien_ban: '1.0' }, { nha_phat_hanh: 'A/B' }, { hieu_luc_tu: 'mai' }]) {
  test(`rejects the unsafe manifest ${JSON.stringify(over)}`, () => { assert.throws(() => readPackage(pack(over)), { status: 400 }) })
}
test('compareVersions orders numerically', () => {
  assert.ok(compareVersions('1.10.0', '1.9.0') > 0)
  assert.equal(bumpMinor('1.2.3'), '1.3.0')
})
test('parseRef round trips, fileNameOf has no slash', () => {
  assert.deepEqual(parseRef('2.000815/hcm@1.0.0'), { code: '2.000815', publisher: 'hcm', version: '1.0.0' })
  assert.equal(fileNameOf('2.000815/hcm@1.0.0'), '2.000815-hcm-1.0.0.tar.gz')
})
```

`withFile`, `withoutFile`, `withManifestEdit`, `signedWith` là helper trong test, dùng `unpackTar`, `packTar` và khoá `key`.

- [ ] **Step 3: Chạy** `cd app && npm test`. Mong đợi: FAIL, không có `./package.js`.

- [ ] **Step 4: Làm.** `keyFromSeed` nối tiền tố PKCS8 Ed25519 `302e020100300506032b657004220420` với hạt rồi `createPrivateKey({ key, format: 'der', type: 'pkcs8' })`; ký bằng `sign(null, bytes, key)`. Dựng khoá công khai bằng `createPublicKey` từ SPKI, tiền tố `302a300506032b6570032100`. Tệp được phép: `manifest.yaml`, `manifest.sig`, `thu-tuc.yaml`, `luong.yaml`, `to-khai.yaml`, `giay-ket-qua.yaml`, `ghi-de.yaml`, `thu-tuc.jsonld`, `nguon/<ten>.pdf`. Mã khớp `CODE` trong `designer.js`, nhà phát hành `^[a-z0-9-]{2,30}$`, phiên bản `^\d+\.\d+\.\d+$`, `hieu_luc_tu` `^\d{4}-\d{2}-\d{2}$`. YAML parse bằng `parse(text, { maxAliasCount: 10 })`. Kiểm kích thước `LIMITS.archive` trước khi giải nén. Băm `sha256:<hex>`. `sha256` của kết quả tính trên cả tệp gói.

- [ ] **Step 5: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 6: Viết JSON Schema nháp** cho sáu tệp theo mục 4 của spec, `"$schema": "https://json-schema.org/draft/2020-12/schema"`. Không dùng lúc chạy.

- [ ] **Step 7: Commit**

```bash
git add app/server/package.js app/server/package.test.js app/package.json app/package-lock.json docs/spec COPYRIGHT.md README.md
git commit -m "feat: build, sign and read procedure packages"
```

### Task 5: Ghép lớp, tách lớp, rào chắn, so sánh

**Files:** Create `app/server/layers.js`, `app/server/layers.test.js`

**Interfaces:**
- Consumes: kết quả của `readPackage`.
- Produces:
  - `compose(national, province) -> { service, excerpts }`; `national` là gói hoặc `null`; `service` là JSON-LD có `x:flow`, `legislation` là danh sách mã
  - `nationalFiles(service, articles) -> Map`; `provinceFiles(service, national, articles) -> Map`; `articles` là `[{ id, text }]`
  - `excerptOf(text) -> string` (300 ký tự đầu)
  - `hoursOf(iso) -> number | null`; `defaultFlow(iso) -> step[]`
  - `guardErrors({ service, excerpts, articles }) -> string[]`
  - `diffServices(before, after) -> { national: Change[], province: Change[] }`, với `Change = { field, label, before, after }`; cờ `override` của lệ phí do `changesOf` trong `packageStore.js` gắn
  - `FLOW_ROLES = ['mot-cua', 'cong-chuc', 'lanh-dao']`

- [ ] **Step 1: Viết test hỏng**

```js
test('compose merges national and province and keeps plain ids in legislation', () => {
  const { service, excerpts } = compose(national(), province())
  assert.equal(service.processingTime, 'P1D')
  assert.deepEqual(service['x:fields'], FIELDS)
  assert.deepEqual(service.legislation, ['nd-23-2015/dieu-5'])
  assert.deepEqual(excerpts, [{ id: 'nd-23-2015/dieu-5', trich: 'Điều 5...' }])
  assert.equal(service.identifier, '2.000815')
})
test('ghi-de replaces the fee and appends province citations', () => {
  const { service } = compose(national(), province({ 'ghi-de.yaml': { offers: { '@type': 'Offer', price: 8000, priceCurrency: 'VND', description: 'x' }, can_cu_them: [{ id: 'nq-1/dieu-1', trich: 'a' }] } }))
  assert.equal(service.offers.price, 8000)
  assert.deepEqual(service.legislation, ['nd-23-2015/dieu-5', 'nq-1/dieu-1'])
})
test('compose without a national layer reads thu-tuc.yaml from the province package', () => {
  assert.equal(compose(null, standalone()).service.processingTime, 'P1D')
})
test('nationalFiles then provinceFiles then compose gives the bundled 2.000815 back', () => {
  const s = readJson('../data/services/2.000815.jsonld')
  const articles = s.legislation.map((id) => ({ id, text: `văn bản ${id}` }))
  const n = packed('quoc-gia', nationalFiles(s, articles))
  const p = packed('tinh', provinceFiles({ ...s, 'x:flow': defaultFlow('P1D') }, n, articles))
  assert.deepEqual(compose(n, p).service, { ...s, 'x:flow': defaultFlow('P1D') })
})
test('provinceFiles refuses a locked change', () => {
  assert.throws(() => provinceFiles({ ...base, processingTime: 'P9D' }, national(), ARTICLES), (e) => e.status === 400 && e.errors[0].includes('Thời hạn'))
  assert.throws(() => provinceFiles({ ...base, legislation: [] }, national(), ARTICLES), { status: 400 })
})
test('provinceFiles requires a citation for a changed fee', () => {
  assert.throws(() => provinceFiles({ ...base, offers: { ...base.offers, price: 9000 } }, national(), ARTICLES), { status: 400 })
})
test('hoursOf counts a day as 8 hours and gives up on months', () => {
  assert.equal(hoursOf('P3D'), 24); assert.equal(hoursOf('P1W'), 40); assert.equal(hoursOf('PT4H'), 4); assert.equal(hoursOf('P1M'), null)
})
test('defaultFlow splits the deadline', () => {
  assert.deepEqual(defaultFlow('P1D').map((s) => s.so_gio), [2, 4, 2])
  assert.equal(defaultFlow('P3D').reduce((n, s) => n + s.so_gio, 0), 24)
  assert.equal(defaultFlow('PT1H').length, 1)
})
test('guards reject a flow longer than the deadline', () => {
  assert.match(guardErrors(g({ flow: [24] }))[0], /vượt/)
})
test('guards reject an excerpt that is not verbatim', () => { assert.match(guardErrors(g({ trich: 'bịa' }))[0], /nguyên văn/) })
for (const step of [{ so_gio: 'x' }, { so_gio: -1 }, { vai: 'la' }]) {
  test(`guards reject the flow step ${JSON.stringify(step)}`, () => { assert.equal(guardErrors(g({ step })).length, 1) })
}
test('guards reject a repeated step code', () => { assert.equal(guardErrors(g({ repeatCode: true })).length, 1) })
test('guards skip the hour check when the deadline has no hour value', () => { assert.deepEqual(guardErrors(g({ processingTime: 'P1M', flow: [999] })), []) })
test('diffServices splits layers and marks a fee override', () => {
  const d = diffServices(a, { ...a, processingTime: 'P2D', 'x:flow': changed, offers: fee })
  assert.deepEqual(d.national.map((c) => c.field), ['processingTime'])
  assert.deepEqual(d.province.map((c) => c.field), ['offers', 'x:flow'])
  assert.equal(d.province[0].override, true)
})
```

`national()`, `province()`, `standalone()`, `packed()` trong test dựng gói thật bằng `buildPackage` rồi `readPackage`.

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm.** Trường khoá của lớp quốc gia: `identifier`, `name`, `documentsRequired`, `processingTime`, `x:processingTimeNote`, `x:jurisdiction`, `serviceType`, `provider`, `dcterms:source`, và mọi `id` căn cứ quốc gia phải còn trong `legislation`. Nhãn tiếng Việt cho `Change.label` theo màn hình so sánh của spec: Giấy tờ, Thời hạn, Lệ phí, Căn cứ, Nơi nộp, Tờ khai, Luồng, Giấy kết quả. `thu-tuc.jsonld` sinh bằng `JSON.stringify(service, null, 2)`, không có `@context`. Trường giữ nguyên thứ tự để `deepEqual` với bản gốc đạt.

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/server/layers.js app/server/layers.test.js
git commit -m "feat: compose national and province layers"
```

### Task 6: Bảng gói, sổ cài gói và đường cài

**Files:**
- Create: `app/sql/006_packages.sql`, `app/sql/tests/006_packages_test.sql`, `app/server/packageStore.js`, `app/server/packageStore.test.js`

**Interfaces:**
- Consumes: `publish`, `readPackage`, `verifySignature`, `compose`, `guardErrors`, `keyFromSeed`; `sources.locate`, `sources.download` (Task 8, test dùng bản giả).
- Produces:
  - `STEPS = ['fetch', 'verify', 'schema', 'compose', 'guards', 'deploy', 'ledger']`
  - `createPackageStore({ gw, bffToken, putFile, getFile, sync, sources, log }) -> store`
  - `store.install({ ref } | { upload: Buffer } | { built: Buffer }, actor, { onStep, overwrite, kind }) -> { ref, code, processKey, ms }`; `onStep({ step, status: 'running'|'done'|'failed', message })`; `kind` mặc định `cai`, nhận `cai`, `nang-cap`, `quay-lai`
  - `store.pull(ref, actor) -> { ref }`
  - `store.ensureTrust()`; ghi khoá của chính instance và khoá quốc gia vào `trusted_publishers`, thêm nguồn mặc định
  - RPC `/data/rpc/append_package_event` nhận `{ p: { kind, package_ref, reason, actor } }`; `/data/rpc/verify_package_ledger`

- [ ] **Step 1: Viết test SQL hỏng** ở `006_packages_test.sql` theo mẫu `003_ledger_test.sql`:

```sql
BEGIN;
SET LOCAL ROLE app_service;
DO $$ DECLARE v jsonb; BEGIN
  PERFORM api.append_package_event('{"kind":"cai","package_ref":"2.000815/hcm@1.0.0","reason":null,"actor":"quantri"}');
  PERFORM api.append_package_event('{"kind":"tu-choi","package_ref":"khong-ro","reason":"sai chữ ký","actor":"quantri"}');
  v := api.verify_package_ledger();
  ASSERT (v->>'ok')::boolean AND (v->>'events')::int >= 2, v::text;
  BEGIN
    UPDATE api.package_events SET actor = 'x';
    RAISE EXCEPTION 'update must be refused';
  EXCEPTION WHEN insufficient_privilege OR raise_exception THEN
    ASSERT SQLERRM NOT LIKE 'update must%', SQLERRM;
  END;
END $$;
ROLLBACK;
```

- [ ] **Step 2: Làm `006_packages.sql`.** Cột theo mục 6 của spec, thêm vào `api.packages`: `file text UNIQUE NOT NULL`, `name text NOT NULL`, `legislation jsonb NOT NULL DEFAULT '[]'` (mã căn cứ sau khi ghép, dùng cho danh mục). `kind CHECK (kind IN ('cai','hen','nang-cap','go','quay-lai','tu-choi'))`. Dùng lại `api.forbid_change()`, khoá `pg_advisory_xact_lock(hashtext('package_events'))`, mẫu RLS và `GRANT` như `003`, `004`: `app_user` không có quyền; `app_service` đọc và ghi bốn bảng thường, thêm `DELETE` trên `installations`, `package_sources`; `package_events` chỉ `SELECT`, ghi qua hàm `SECURITY DEFINER`. Migration chạy lại được. Kết thúc bằng `NOTIFY pgrst, 'reload schema';`.

- [ ] **Step 3: Chạy** `docker compose up -d --force-recreate app-migrate && ./scripts/test-sql.sh`. Mong đợi: `SQL tests passed`.

- [ ] **Step 4: Viết test store hỏng** với `gw` giả ghi nhận lời gọi, cách làm như `designer.test.js`:

```js
test('install verifies, stores, deploys, records, in that order and reports seven steps', async () => {
  const steps = []
  await store.install({ ref: 'x/hcm@1.0.0' }, 'quantri', { onStep: (s) => s.status === 'done' && steps.push(s.step) })
  assert.deepEqual(steps, STEPS)
  assert.ok(order(calls, 'PUT file', 'POST /data/packages', 'deployment', 'POST /data/services', 'POST /data/installations', 'rpc/append_package_event'))
})
test('a tampered package changes nothing and logs tu-choi', async () => {
  await assert.rejects(store.install({ upload: tampered }, 'quantri', {}), { status: 400 })
  assert.deepEqual(writesTo(calls, ['services', 'deployments', 'installations', 'packages']), [])
  assert.equal(lastEvent(calls).kind, 'tu-choi')
})
test('an unknown publisher is refused and the message says to add the source', async () => {
  await assert.rejects(store.install({ upload: foreign }, 'quantri', {}), /nguồn/)
})
test('the national base is fetched from another enabled source and checked with the national key', async () => {
  // gói hcm từ nguồn A, gói quoc-gia chỉ có ở nguồn B; sources giả trả đúng URL; khoá quoc-gia đã tin cậy
})
test('a tampered national base stops the install', async () => {})
test('a guard failure deploys nothing', async () => {})
test('a reserved field id in a signed package is refused', async () => {}) // to-khai.yaml có id 'initiator'
test('a label with markup is escaped in the BPMN', async () => {}) // nhãn 'a<b': XML triển khai có a&lt;b
test('installing a lower version is refused unless kind is quay-lai', async () => {}) // 409
test('overwrite: unpackaged, foreign publisher or pending draft answers 409, overwrite true proceeds', async () => {})
test('two installs of one code at once: the second answers 409', async () => {
  const [a, b] = await Promise.allSettled([store.install(req, 'q', {}), store.install(req, 'q', {})])
  assert.deepEqual([a.status, b.status].sort(), ['fulfilled', 'rejected'])
})
test('a package effective in the future is refused on a fresh install', async () => {})
test('a failing RAG sync does not fail the install', async () => {}) // sync ném lỗi, install vẫn trả, log.error được gọi
test('pull stores a national package without touching services or installations', async () => {})
test('installing a quoc-gia package directly is refused and says to pull it', async () => {})
```

- [ ] **Step 5: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 6: Làm `packageStore.js`** theo mục 7 của spec. Tên tệp lưu: `packages/${fileNameOf(ref)}`. `publish(svc, service, actor, { gw, sync: async () => ({}) })`. `syncChunks` chạy sau khi trả, `.catch` ghi `log.error`. Khoá đang cài: một `Set` mã trong bộ nhớ, ghi `shortcut: một tiến trình BFF, đổi sang khoá DB khi chạy nhiều bản`. Sự kiện `tu-choi` chỉ ghi khi lỗi ở `fetch` đến `guards`. `ms` tính từ lúc vào `install`. `ensureTrust` đọc `PACKAGE_SIGNING_SEED`, `NATIONAL_SOURCE_URL`, `NATIONAL_PUBLIC_KEY`; nhà phát hành quốc gia cố định `quoc-gia`, tên `Bộ Tư pháp (mô phỏng)`.

- [ ] **Step 7: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 8: Commit**

```bash
git add app/sql app/server/packageStore.js app/server/packageStore.test.js
git commit -m "feat: install signed packages through one path"
```

---

## Lát 3: Liên thông

### Task 7: Danh mục JSON-LD và Nguồn quốc gia

**Files:**
- Create: `app/server/nationalSource.js`, `app/server/nationalSource.test.js`, `app/data/national/releases.json`, `compose.source.yml`
- Modify: `app/server/ld.js`, `app/server/ld.test.js`, `scripts/init-instance.sh`

**Interfaces:**
- Consumes: `buildPackage`, `nationalFiles`, `readData` (`seed.js`).
- Produces:
  - `catalogLd({ publisher: { id, name, publicKey }, packages: row[] })`; `row = { code, publisher_id, version, layer, name, effective_from, reviewed, based_on, legislation, sha256, file }`
  - `buildNationalSource({ releases, readData, key, publisher }) -> { catalog, archives: Map<string, Buffer> }`
  - `releases.json`: `[{ "code": "2.000815", "version": "1.0.0", "effectiveFrom": "2026-11-01", "overrides": {} }]`

- [ ] **Step 1: Viết test hỏng**

```js
test('catalog uses DCAT with a relative download URL', () => {
  const c = catalogLd({ publisher, packages: [row] })
  assert.equal(c['@type'], 'dcat:Catalog')
  assert.equal(c['x:publicKey'], publisher.publicKey)
  const d = c['dcat:dataset'][0]
  assert.equal(d['dcat:version'], '1.0.0')
  assert.equal(d['x:ref'], '2.000815/hcm@1.0.0')
  assert.deepEqual(d['x:legislation'], row.legislation)
  assert.equal(d['dcat:distribution']['dcat:downloadURL'], '2.000815-hcm-1.0.0.tar.gz')
})
test('national source builds a signed package from a release', () => {
  const { archives } = buildNationalSource({ releases, readData, key, publisher })
  const pkg = readPackage(archives.get('2.000815-quoc-gia-1.0.0.tar.gz'))
  verifySignature(pkg, key.publicKey)
  assert.equal(pkg.manifest.lop, 'quoc-gia')
  assert.equal(pkg.data['thu-tuc.yaml'].processingTime, 'P1D')
  assert.ok(pkg.data['thu-tuc.yaml'].legislation[0].trich.length > 0)
})
test('overrides change a release', () => {
  const { archives } = buildNationalSource({ releases: [{ code: '2.000815', version: '2.0.0', effectiveFrom: '2027-03-01', overrides: { processingTime: 'PT4H' } }], readData, key, publisher })
  assert.equal(readPackage(archives.get('2.000815-quoc-gia-2.0.0.tar.gz')).data['thu-tuc.yaml'].processingTime, 'PT4H')
})
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm.** `catalogLd` có `@context` riêng `{ dcat: 'http://www.w3.org/ns/dcat#', dcterms: 'http://purl.org/dc/terms/', x: <vocab> }`, `dcterms:publisher`, `x:publisherId`, `x:publicKey`. Mỗi dataset có `x:ref`, `x:layer`, `x:effectiveFrom`, `x:reviewed`, `x:basedOn`, `x:legislation`, `x:sha256`. `nationalSource.js`, khi chạy trực tiếp: đọc `NATIONAL_RELEASES` (mặc định `data/national/releases.json`), `PACKAGE_SIGNING_SEED`, rồi `node:http` phục vụ `/packages/catalog.jsonld` và `/packages/<file>`.

- [ ] **Step 4: Hạ tầng.** `compose.source.yml`: một dịch vụ `source`, `build: ./app`, `command: ["node", "server/nationalSource.js"]`, `environment` có `PACKAGE_SIGNING_SEED`, `NATIONAL_RELEASES`, cổng `${SOURCE_PORT:-8300}:8000`, mạng `federation` bí danh `quoc-gia`. `init-instance.sh` sinh `.env.quoc-gia` với `COMPOSE_FILE=compose.source.yml`, `COMPOSE_PROJECT_NAME=quoc-gia`, và tính khoá công khai bằng `docker run --rm -e SEED node:22-alpine node -e ...`, ghi `NATIONAL_SOURCE_URL=http://quoc-gia:8000`, `NATIONAL_PUBLIC_KEY` vào `.env.hcm`, `.env.dong-nai`.

- [ ] **Step 5: Chạy và xác minh**

```bash
cd app && npm test && cd ..
docker compose --env-file .env.quoc-gia up -d --build
curl -s localhost:8300/packages/catalog.jsonld | jq -r '."dcat:dataset"[0]."x:ref"'
```

Mong đợi: PASS và `2.000815/quoc-gia@1.0.0`.

- [ ] **Step 6: Commit**

```bash
git add app/server app/data/national compose.source.yml scripts/init-instance.sh
git commit -m "feat: publish the package catalog as JSON-LD"
```

### Task 8: Danh sách nguồn

**Files:** Create `app/server/sources.js`, `app/server/sources.test.js`

**Interfaces:**
- Produces: `createSources({ gw, bffToken, fetch }) -> sources`:
  - `sources.parseCatalog(json) -> { publisher, packages }`; ném `HttpError(502, ...)` khi sai cấu trúc
  - `sources.preview(url) -> { publisher, fingerprint, packages: number }`
  - `sources.add({ url, fingerprint }, actor)`; fingerprint phải khớp lần đọc này, ghi `trusted_publishers` và `package_sources`
  - `sources.list()`, `sources.setEnabled(id, enabled)`, `sources.refresh() -> rows`
  - `sources.locate(ref) -> string[]`; URL tải trong các nguồn đang bật có gói này
  - `sources.download(url) -> Buffer`

- [ ] **Step 1: Viết test hỏng**

```js
test('one dead source does not stop the others', async () => {
  const rows = await sources.refresh()
  assert.equal(byName(rows, 'Bộ').last_error, 'Không kết nối được')
  assert.ok(byName(rows, 'HCM').catalog)
})
test('refresh keeps the last good catalog when a source fails', async () => {})
test('a slow source gives up on the 5 second signal', async () => {}) // fetch giả nhận signal, kiểm abort
for (const [name, body] of [['not json', 'xin chào'], ['wrong shape', '{"a":1}'], ['foreign download URL', catalogWith('http://ác.vn/x.tar.gz')], ['bad ref', catalogWith(undefined, '../x')]]) {
  test(`a catalog with ${name} is an error on that source only`, async () => {})
}
test('a catalog over 10 MB is refused while reading', async () => {})
test('redirects are refused and only http(s) urls are accepted', async () => {}) // redirect: 'error'; file:// trả 400
test('add pins the key only when the fingerprint matches', async () => {}) // lệch: 400, không ghi gì
test('disabling a source keeps its publisher key', async () => {})
test('locate returns only enabled sources', async () => {})
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm.** Đọc thân phản hồi theo luồng, dừng ở `LIMITS.archive`. `fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) })`. `downloadURL` chỉ nhận tên tệp không có `/`, không có `:`. Nguồn tắt hoặc xoá không chạm `trusted_publishers`. Lỗi mạng ghi đúng chữ `Không kết nối được`; lỗi cấu trúc ghi `Danh mục không hợp lệ`.

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/server/sources.js app/server/sources.test.js
git commit -m "feat: read package sources"
```

### Task 9: API Kho

**Files:**
- Create: `app/server/routes/packages.js`, `app/server/routes/packages.test.js`
- Modify: `app/server/index.js`, `app/server/packageStore.js`, `app/server/packageStore.test.js`

**Interfaces:**
- Consumes: `store`, `sources`, `catalogLd`.
- Produces (mọi `/api/*` chỉ cho vai `designer`; thêm `store.available(q)`, `store.installed()`):

| Đường dẫn | Việc |
|---|---|
| `GET /packages/catalog.jsonld`, `GET /packages/:file` | công khai, giới hạn 60 lần một phút |
| `GET /api/packages?q=` | `{ instance, packages: Available[] }` |
| `GET /api/packages/installed` | `{ packages: Installed[], unpackaged: [...], pulled: [...] }` |
| `POST /api/packages/install` | `{ ref, overwrite }`, trả NDJSON |
| `POST /api/packages/upload?overwrite=` | thân `application/gzip`, trả NDJSON |
| `POST /api/packages/pull` | `{ ref }` |
| `GET /api/sources`, `POST /api/sources`, `POST /api/sources/preview`, `POST /api/sources/refresh`, `PATCH /api/sources/:id` | theo Task 8 |

`Available = { ref, code, name, publisher, publisherName, layer, version, effectiveFrom, reviewed, legalOk, sourceName, installed, trusted }`. NDJSON mỗi dòng là `{ step, status, message }`, dòng cuối `{ done: true, ref, ms }` hoặc `{ done: false, status, message, errors, overwrite }`.

- [ ] **Step 1: Viết test hỏng** bằng `buildApp` với `verifyUser`, `gw` giả như `designer.test.js`:

```js
test('catalog and package files are public, the API is not', async () => {
  assert.equal((await inject('GET', '/packages/catalog.jsonld')).statusCode, 200)
  assert.equal((await inject('GET', '/api/packages')).statusCode, 401)
})
test('a citizen gets 403 on every package API', async () => {})
test('an unknown file name answers 404 and a traversal attempt never reaches storage', async () => {})
test('install streams one line per step and ends with done', async () => {
  const lines = ndjson((await call('POST', '/api/packages/install', { ref })).body)
  assert.equal(lines.at(-1).done, true)
  assert.deepEqual(lines.filter((l) => l.status === 'done').map((l) => l.step), STEPS)
})
test('a refused install still answers 200 and the last line carries the reason and the errors', async () => {})
test('a 409 overwrite refusal is flagged so the page can ask again', async () => {}) // dòng cuối overwrite: true
test('upload over 10 MB is refused', async () => {})
test('available lists enabled sources, marks installed ones, hides own packages, keeps going with a dead source', async () => {})
test('legalOk is false when a citation is replaced in this instance', async () => {})
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm.** `index.js`: `app.addContentTypeParser('application/gzip', { parseAs: 'buffer', bodyLimit: LIMITS.archive }, ...)`; tạo `sources`, `store` trong `ctx`, `app.register(packageRoutes, ctx)`, thêm `'kho'` vào danh sách trang xuất tĩnh; `waitForPlatform` gọi `store.ensureTrust()` sau `seed`. NDJSON dùng `PassThrough`: `reply.type('application/x-ndjson').send(out)`, `store.install(...)` ghi `onStep`, kết thúc bằng dòng cuối rồi `out.end()`. `legalOk`: mọi mã trong `x:legislation` đều chưa có `replaced_by` trong kho luật của instance.

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/server
git commit -m "feat: add the package repository API"
```

### Task 10: Màn hình Kho: Tìm gói, Nguồn, hộp thoại cài

**Files:**
- Create: `app/web/app/(main)/kho/page.js`, `app/web/app/(main)/kho/InstallDialog.js`, `app/web/lib/ndjson.js`, `app/web/lib/ndjson.test.js`
- Modify: `app/web/components/Shell.js`, `app/web/lib/api.js`, `app/web/app/globals.css`

**Interfaces:**
- Produces: `splitLines(buffer: string) -> { lines: object[], rest: string }`; `apiStream(path, options, onLine)` trong `lib/api.js`, gửi kèm token như `api()`.

- [ ] **Step 1: Viết test hỏng**

```js
test('splitLines keeps a partial line for the next chunk', () => {
  assert.deepEqual(splitLines('{"a":1}\n{"b"'), { lines: [{ a: 1 }], rest: '{"b"' })
})
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm logic.** `ndjson.js`, `apiStream` (đọc `res.body.getReader()`).

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 5: Làm giao diện.** `Shell.js`: thêm `{ path: '/kho', label: 'Kho thủ tục', role: 'designer' }`. `page.js`: banner có nhãn instance và số gói, bốn thẻ theo mockup đã chọn (phương án B) dùng `.tabs` với `aria-current`. Thẻ **Tìm gói**: ô tìm, danh sách thẻ gói có tên, mã, nhà phát hành, lớp, phiên bản, chip trạng thái có chữ (Chữ ký hợp lệ khi `trusted`, Đã thẩm định hoặc Chưa thẩm định, Căn cứ còn hiệu lực hoặc Có căn cứ đã thay thế), nút **Cài gói** (gói quốc gia: **Lấy về**). Thẻ **Nguồn**: mỗi nguồn một dòng có công tắc `role="switch"`, lần đọc gần nhất, lỗi; nút **Làm mới**; thêm nguồn qua hai bước: nhập URL, xem dấu vân tay, xác nhận. Thẻ Đã cài, Cập nhật để trạng thái rỗng, Task 14 làm tiếp. Trạng thái tải, rỗng, lỗi đủ ba loại. `InstallDialog.js`: hộp thoại có `role="dialog"`, `aria-modal`, tiêu điểm vào hộp; bảy dòng theo `STEPS`, nhãn lần lượt: Tải gói, Kiểm băm và chữ ký, Kiểm cấu trúc gói, Ghép lớp quốc gia và lớp tỉnh, Chạy rào chắn, Triển khai lên Flowable, Ghi sổ; đồng hồ cập nhật mỗi 100 ms, `font-variant-numeric: tabular-nums`, dừng ở `ms` của dòng cuối; lỗi hiện đúng dòng hỏng kèm `errors`; `overwrite: true` hiện lý do và nút **Cài đè**. Chiều rộng 390px không tràn ngang.

- [ ] **Step 6: Chạy và xem thật.** `cd app && npm test`, `docker compose --env-file .env.dong-nai up -d --build app`, mở `http://localhost:8200/kho`, kiểm thẻ Nguồn, thẻ Tìm gói, chạy checklist mục 13 của `DESIGN.md`.

- [ ] **Step 7: Commit**

```bash
git add app/web
git commit -m "feat: add the procedure repository screen"
```

### Task 11: Cột mốc tiêu chí xong

**Files:** Create `scripts/test-federation.sh`. Modify `CONTRIBUTING.md`

**Interfaces:**
- Consumes: API Task 9, lệnh Task 2. Task 12 mới có API phát hành, nên script tạm dựng gói `hcm` bằng `docker compose --env-file .env.hcm exec -T app node -e ...` (`buildPackage` với khoá instance), rồi `POST /api/packages/upload`. Task 12 thay bằng xuất bản Xưởng.

- [ ] **Step 1: Viết script.** Header, `set -euo pipefail`, `cd` về gốc, hàm `check` như `e2e.sh`, `token <cổng kc> <user> <mật khẩu>`. Các bước: `init-instance.sh`; `up -d --build` ba stack; chờ `/api/me` ở 8100, 8200; thêm nguồn HCM (`http://app-hcm:8000`) vào Đồng Nai qua preview, add; HCM `pull` quốc gia và phát hành; `docker compose --env-file .env.quoc-gia stop`; refresh Đồng Nai, `check` dòng quốc gia có `last_error`; `POST /api/packages/install`; `check` dòng cuối `done`, `ms < 30000`; danh mục công khai của Đồng Nai có cả gói quốc gia; tải lên gói sửa một byte, `check` từ chối và `services` không đổi. In `PASS` hoặc dừng ở `check` đầu tiên sai.

- [ ] **Step 2: Chạy** `./scripts/test-federation.sh`. Mong đợi: mọi `check` xanh, in ra số giây cài. Nếu vượt 30 giây, tìm nguyên nhân gốc trước khi sửa, không nới ngưỡng.

- [ ] **Step 3: Thêm dòng vào bảng kiểm thử** của `CONTRIBUTING.md`: `./scripts/test-federation.sh`, chạy khi đổi gói, nguồn, Kho.

- [ ] **Step 4: Commit**

```bash
git add scripts/test-federation.sh CONTRIBUTING.md
git commit -m "test: check the federation scenario on three stacks"
```

Xong task này, báo người dùng tiêu chí xong đã đạt, số giây đo được, và hỏi có push và mở PR các lát 1 đến 3 không.

---

## Lát 4: Xưởng và cập nhật

### Task 12: Xuất bản ở Xưởng thành gói

**Files:**
- Modify: `app/server/packageStore.js`, `app/server/packageStore.test.js`, `app/server/routes/designer.js`, `app/server/designer.test.js`, `app/web/app/(main)/thiet-ke/page.js`, `scripts/test-federation.sh`

**Interfaces:**
- Produces: `store.release(service, actor) -> { code, processKey, ref }`; `GET /api/designer/services` thêm mỗi dòng `package: { ref, nationalRef, locked: string[] } | null`, `flow: step[]` (`x:flow`, hoặc `defaultFlow` khi chưa có), `deadlineHours: number | null`. Web không chép logic giờ: image chạy không có `web/lib`, và Next không import được từ `server/`.

- [ ] **Step 1: Viết test hỏng**

```js
test('releasing a seeded service with a stored national package links it', async () => {
  const { ref } = await store.release(seeded, 'quantri')
  assert.equal(ref, '2.000815/hcm@1.0.0')
  assert.equal(signed(calls).manifest.dua_tren.quoc_gia, '2.000815/quoc-gia@1.0.0')
})
test('customising an installed foreign package records where it came from', async () => {
  // đang chạy hcm@1.0.0, instance dong-nai: ra dong-nai@1.0.0, dua_tren.tinh = hcm@1.0.0, quoc_gia giữ nguyên
})
test('a second release bumps the minor version', async () => {}) // 1.0.0 -> 1.1.0
test('without a national layer the package carries thu-tuc.yaml', async () => {})
test('a locked change is refused with the list of errors and nothing is built', async () => {})
test('a service without x:flow gets the default flow', async () => {})
```

Trong `designer.test.js`, route publish giờ đi qua `store.release`; bổ sung `putFile` và các dòng PostgREST mới vào bộ giả, giữ nguyên ý nghĩa các test hiện có.

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm `release`** theo mục "Xuất bản từ Xưởng" của spec: chọn lớp quốc gia, `provinceFiles`, `buildPackage` bằng khoá instance với `nha_phat_hanh = instance().id`, `hieu_luc_tu` là hôm nay theo `Asia/Ho_Chi_Minh`, `tham_dinh: false`, rồi `install({ built }, actor, { overwrite: true })`. Route `publish` gọi `store.release(row.draft ?? row.jsonld, req.user.username)`, trả `{ code, processKey, ref }`.

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 5: Làm giao diện Xưởng.** Các ô thuộc `package.locked` bị `disabled` kèm dòng "Do lớp quốc gia quyết định". Thêm phần **Luồng**: mỗi bước một ô số giờ (nhãn gắn với ô, số nguyên từ 0) lấy từ `flow` của dòng, tổng giờ cộng ngay trên trang và so với `deadlineHours`. Thủ tục tỉnh tự soạn đổi thời hạn thì `deadlineHours` cũ cho tới khi lưu; rào chắn lúc xuất bản vẫn chặn đúng. Lệ phí đổi thì yêu cầu thêm căn cứ của tỉnh.

- [ ] **Step 6: Đổi `test-federation.sh`** để HCM phát hành qua route publish, thêm bước Đồng Nai sửa giờ, xuất bản, nộp một hồ sơ bằng `dan.dongnai`.

- [ ] **Step 7: Chạy** `cd app && npm test && cd .. && ./scripts/e2e.sh && ./scripts/test-federation.sh`. Mong đợi: tất cả xanh.

- [ ] **Step 8: Commit**

```bash
git add app/server app/web scripts/test-federation.sh
git commit -m "feat: release designer changes as signed packages"
```

### Task 13: Bản mới, nâng cấp, hẹn ngày

**Files:** Modify `app/server/packageStore.js`, `app/server/packageStore.test.js`, `app/server/routes/packages.js`, `app/server/routes/packages.test.js`, `app/server/workers.js`, `app/server/index.js`

**Interfaces:**
- Produces:
  - `store.updates() -> [{ code, name, kind: 'national'|'province', current, target, effectiveFrom }]`
  - `store.preview(code, target) -> { service, excerpts, guards: string[] }`
  - `store.upgrade(code, target, from, actor) -> { ref } | { scheduled: from }`
  - `store.applyDue(asOf: Date) -> string[]`
  - `startPackageTicker(store, sources, log)` trong `workers.js`
  - `GET /api/packages/updates`; `POST /api/packages/upgrade` `{ code, target, from }`

- [ ] **Step 1: Viết test hỏng**

```js
test('a newer national version shows as an update, an older one does not', async () => {})
test('a newer version of the followed province publisher shows as an update', async () => {})
test('upgrading the national layer builds an own package and keeps the province flow', async () => {
  const { ref } = await store.upgrade('2.000815', '2.000815/quoc-gia@2.0.0', TODAY, 'quantri')
  assert.equal(ref, '2.000815/dong-nai@1.1.0')
  assert.deepEqual(installedFlow(calls), FLOW)
})
test('a date before hieu_luc_tu is refused', async () => {}) // 400
test('a future date is stored as scheduled and logs hen', async () => {}) // không deploy
test('applyDue installs what is due, including a date missed while the server was down', async () => {})
test('applyDue leaves what is not due', async () => {})
test('a scheduled upgrade that fails its guards stays scheduled and logs the reason', async () => {})
test('preview reports a guard failure for a shorter national deadline', async () => {
  assert.match((await store.preview(code, shorter)).guards[0], /vượt/)
})
test('upgrade refuses when guards fail', async () => {}) // 400, errors
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm** theo mục 8 của spec. Hôm nay tính theo `Asia/Ho_Chi_Minh`. `applyDue` chọn `installations?scheduled_from=lte.<date>`, mỗi mục bọc `try` riêng, lỗi ghi `log.error` và `tu-choi`. `startPackageTicker`: `setTimeout` lặp 60 giây gọi `applyDue(new Date())`, mỗi 15 lần gọi `sources.refresh()`, lỗi ghi log, giống `startWorker`. `index.js` khởi động sau `waitForPlatform`.

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/server
git commit -m "feat: upgrade packages by effective date"
```

### Task 14: Thẻ Đã cài, thẻ Cập nhật và màn hình so sánh

**Files:**
- Create: `app/web/app/(main)/kho/Compare.js`, `scripts/fixtures/national-releases-2.json`
- Modify: `app/server/packageStore.js`, `app/server/packageStore.test.js`, `app/server/routes/packages.js`, `app/web/app/(main)/kho/page.js`, `app/web/app/globals.css`

**Interfaces:**
- Produces: `store.compare(a, b) -> { before, after, changes: { national, province }, excerpts: { before, after }, guards }`; `GET /api/packages/compare?a=&b=`.

- [ ] **Step 1: Viết test hỏng**

```js
test('comparing against a national version keeps the current province layer', async () => {
  const c = await store.compare('2.000815/hcm@1.0.0', '2.000815/quoc-gia@2.0.0')
  assert.deepEqual(c.changes.national.map((x) => x.field), ['processingTime'])
  assert.deepEqual(c.changes.province, [])
  assert.equal(c.after['x:flow'].length, 3)
})
test('comparing two province versions shows a fee override as such', async () => {})
test('changed citations come with both excerpts', async () => {})
test('a version not held locally is fetched and verified first', async () => {})
test('an unknown version answers 404', async () => {})
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm API**, dùng `compose` và `diffServices`.

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 5: Làm giao diện.** `Compare.js` theo mockup phương án A: dòng đầu có mã, `current → target`, ngày hiệu lực, chữ ký; phần **Lớp quốc gia thay đổi** là bảng ba cột Mục, Đang dùng, Bản mới, chỉ hiện mục đổi; căn cứ đổi có hai đoạn trích cạnh nhau; phần **Lớp tỉnh của bạn, giữ nguyên** có chip **Tỉnh ghi đè**; `guards` hiện khối cảnh báo đỏ có chữ và cách sửa, khoá nút **Nâng cấp**; ô **Nâng cấp từ ngày** mặc định `effectiveFrom`, `min` bằng chính nó. Dưới 640px bảng thành thẻ. Thẻ **Đã cài**: gói đang chạy, phiên bản, dựa trên, ngày, hẹn nâng cấp nếu có; nhóm "Chưa đóng gói"; nhóm "Chưa có lớp tỉnh" có liên kết sang Xưởng. Thẻ **Cập nhật**: danh sách `updates` có số đếm ở nhãn thẻ, nút **So sánh**.

- [ ] **Step 6: Chạy và xem thật.** `national-releases-2.json` gồm `2.000815` bản `1.0.0` và `2.0.0` (`overrides: { "processingTime": "PT4H" }`, `effectiveFrom` là `2026-11-01` để Task 18 nâng cấp được ngay; hẹn ngày tương lai đã có test ở Task 13). Dùng tệp này cho `NATIONAL_RELEASES`, mở `/kho`, kiểm thẻ Cập nhật, so sánh, rào chắn đỏ (luồng 8 giờ vượt 4 giờ), checklist `DESIGN.md`.

- [ ] **Step 7: Commit**

```bash
git add app/server app/web scripts/fixtures
git commit -m "feat: compare package versions"
```

---

## Lát 5: Bổ sung (cắt theo thứ tự Task 17, Task 16, Task 15 nếu trễ)

### Task 15: Gỡ và quay lại

**Files:** Modify `app/server/packageStore.js`, `app/server/packageStore.test.js`, `app/server/routes/packages.js`, `app/web/app/(main)/kho/page.js`

**Interfaces:**
- Produces: `store.rollback(code, actor) -> { ref }`; `store.remove(code, actor) -> void`; `POST /api/packages/rollback`, `POST /api/packages/remove` với `{ code }`.

- [ ] **Step 1: Viết test hỏng**

```js
test('rollback reinstalls the previous version and logs quay-lai', async () => {})
test('rollback with no previous version answers 409', async () => {})
test('remove unpublishes, refreshes chunks, logs go, keeps the archive', async () => {
  await store.remove(code, 'quantri')
  assert.equal(patchOf(calls, 'services').status, 'nhap')
  assert.equal(deletes(calls, 'packages').length, 0)
})
test('after remove the same version installs again', async () => {})
test('a scheduled upgrade is dropped by rollback and remove', async () => {})
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm** theo mục 8 của spec. Gỡ xoá dòng `api.installations`. Thẻ Đã cài có **Quay lại** và **Gỡ** kiểu nút phụ, đều qua hộp xác nhận nói rõ hồ sơ đang chạy vẫn đi tiếp.

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/server app/web
git commit -m "feat: remove and roll back packages"
```

### Task 16: Tải về và cài từ tệp ở giao diện

API tải lên đã có từ Task 9; kịch bản nghiệm thu không phụ thuộc task này.

**Files:** Modify `app/web/app/(main)/kho/page.js`, `app/web/app/(main)/kho/InstallDialog.js`

- [ ] **Step 1: Làm.** Thẻ Tìm gói có nút **Cài từ tệp**, nhận `.tar.gz`, tối đa 10 MB, mở `InstallDialog` với `apiStream('/packages/upload', ...)`. Thẻ Đã cài có liên kết **Tải về** tới `/packages/<file>`.

- [ ] **Step 2: Chạy và xem thật:** tải gói về từ HCM, cài lên Đồng Nai đã gỡ thủ tục, rồi tải tệp sửa một byte và thấy lỗi nêu đúng tệp.

- [ ] **Step 3: Commit**

```bash
git add app/web
git commit -m "feat: install a package from a local file"
```

### Task 17: Đếm tỉnh đang dùng gói

**Files:** Modify `app/server/packageStore.js`, `app/server/packageStore.test.js`, `app/web/app/(main)/kho/page.js`

**Interfaces:** Produces: `Available.provinces: number`.

- [ ] **Step 1: Viết test hỏng**

```js
test('provinces counts known catalogs holding the code, plus this instance', async () => {
  assert.equal(pkg.provinces, 3)
})
test('a national source does not count as a province', async () => {})
```

- [ ] **Step 2: Chạy** `cd app && npm test`. Mong đợi: FAIL.

- [ ] **Step 3: Làm** từ các `catalog` đệm: nguồn nào có dataset cùng `code`, không phải nhà phát hành `quoc-gia`. Hiện chữ "Có ít nhất N tỉnh trong các nguồn bạn biết".

- [ ] **Step 4: Chạy** `cd app && npm test`. Mong đợi: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/server app/web
git commit -m "feat: count provinces using a package"
```

---

## Lát 6: Khép lại

### Task 18: Kiểm thử liên thông đầy đủ

**Files:** Modify `scripts/test-federation.sh`

- [ ] **Step 1: Mở rộng script**, sau kịch bản Hồi 5:
  - Nộp một hồ sơ ở Đồng Nai, giữ `pid`.
  - Tạo lại Nguồn quốc gia với `NATIONAL_RELEASES=scripts/fixtures/national-releases-2.json` (gắn vào container).
  - `check` `updates` có bản mới; `compare` báo rào chắn vì thời hạn ngắn hơn luồng.
  - Sửa giờ ở Xưởng cho đạt, `upgrade` thành công, `check` phiên bản mới.
  - `check` hồ sơ `pid` vẫn có việc mở và cán bộ `canbo.dongnai` xử lý xong được.
  - `rollback`, `remove`, `check` thủ tục biến khỏi danh mục, hồ sơ `pid` vẫn tra được.
  - `verify_package_ledger` trả `ok` trên cả hai instance.
  - HCM đọc danh mục Đồng Nai, thấy `2.000815/dong-nai@...`.

  Bước nào thuộc task đã cắt thì bỏ khỏi script và ghi trong báo cáo.

- [ ] **Step 2: Chạy** `./scripts/test-federation.sh`. Mong đợi: mọi `check` xanh.

- [ ] **Step 3: Chạy đầy đủ trên stack mặc định từ sạch**

```bash
docker compose down -v
./scripts/init-env.sh && docker compose up -d --build
./scripts/smoke.sh && ./scripts/test-sql.sh && ./scripts/e2e.sh
```

Lệnh `down -v` xoá dữ liệu của stack mặc định: hỏi người dùng trước khi chạy. Mong đợi: tất cả xanh, không cần nguồn nào. Máy có `compose.local.yml` thì dùng đúng cấu hình cổng của máy đó.

- [ ] **Step 4: Commit**

```bash
git add scripts
git commit -m "test: cover upgrade, rollback and removal across instances"
```

### Task 19: Tài liệu

**Files:**
- Create: `docs/adr/0013-goi-thu-tuc-mo.md`
- Modify: `docs/architecture.md`, `README.md`, `CHANGELOG.md`, `docs/design/2026-11-06-goi-thu-tuc-va-kho-design.md` (trạng thái: đã duyệt)

- [ ] **Step 1: Viết ADR 0013** theo mẫu `docs/adr/0010-thiet-ke-thu-tuc.md`: định dạng gói mở, ký Ed25519 tối thiểu trước M03, nguồn kiểu apt có mirror, phương án đã loại (nhét lớp quốc gia vào gói tỉnh, thư viện tar), giấy phép `yaml`.

- [ ] **Step 2: Cập nhật** `docs/architecture.md` (phần gói, sơ đồ luồng cài, nguồn), README (Kho, biến env mới, giới hạn đã biết: danh mục chưa ký, khoá mô phỏng, số giờ chưa đổi luồng chạy, kho luật đi theo `seed()`), `CHANGELOG.md` mục `[Unreleased]`. Mỗi lệnh trong tài liệu phải chạy đúng như viết.

- [ ] **Step 3: Chạy** `uvx reuse lint && cd app && npm test`. Mong đợi: xanh.

- [ ] **Step 4: Commit**

```bash
git add docs README.md CHANGELOG.md
git commit -m "docs: describe procedure packages and the repository"
```

- [ ] **Step 5: Kết thúc nhánh:** chạy lại toàn bộ kiểm thử rồi chọn cách gộp nhánh. Push và PR phải được người dùng đồng ý.
