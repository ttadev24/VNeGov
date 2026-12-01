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
# Tài khoản khách – Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Khán giả bấm một nút ở `/thu-tuc` là thành **Khách** (tài khoản `citizen` tạm 24 giờ), nộp được tối đa 3 hồ sơ mang nhãn "DỮ LIỆU THỬ", và mọi thứ của khách được dọn khi hết hạn.

**Architecture:** BFF thêm `server/guests.js` (tên khách, giới hạn, client Admin API Keycloak, hàm dọn) và route `routes/guest.js`; client Keycloak riêng `vnegov-guest` chỉ có `manage-users`. Trình duyệt lưu token khách (offline) trong `localStorage` và khởi tạo `keycloak-js` từ đó. Nhãn đi theo tiền tố `khach-` của `owner`/`initiator`. Máy đang chạy được nâng cấp bằng `scripts/upgrade-guest.sh` gọi trong `deploy-prod.sh`.

**Tech Stack:** Fastify 5 + `@fastify/rate-limit` (sẵn có), Keycloak 26.0.8 Admin REST API, PostgREST, Flowable REST, pdf-lib (sẵn có), Next.js static export + `keycloak-js` (sẵn có), `node --test`. Không thêm phụ thuộc.

**Spec:** [2026-11-09-tai-khoan-khach-design.md](2026-11-09-tai-khoan-khach-design.md). Thuật ngữ: [CONTEXT.md](../../CONTEXT.md).

## Global Constraints

- Mọi tệp nguồn mới mang header Apache đầy đủ (CLAUDE.md mục 2); không viết thẻ SPDX ở chỗ khác.
- `web/` và `server/` không import lẫn nhau (`npm run lint`): hàm nhận biết khách viết ở cả hai phía.
- Tên khách: `khach-` + 8 ký tự `[a-z0-9]`. Nhận biết khách: `username.startsWith('khach-')`.
- Sống 24 giờ; thuộc tính Keycloak `expires_at` (ISO 8601).
- Biến môi trường và mặc định: `GUEST_PER_IP_HOUR=60`, `GUEST_MAX_ACTIVE=500`, `GUEST_MAX_CASES=3`.
- Chữ cố định: "Dùng thử với tư cách khách"; "Không nhập thông tin thật; hồ sơ tự xóa sau 24 giờ"; "Phiên khách, hồ sơ tự xóa sau 24 giờ"; "Kết thúc phiên khách"; "DỮ LIỆU THỬ"; "DỮ LIỆU THỬ – KHÔNG CÓ GIÁ TRỊ PHÁP LÝ"; "Hệ thống đang đông, vui lòng thử lại sau ít phút"; "Phiên khách nộp tối đa 3 hồ sơ" (số lấy từ giới hạn); "Phiên khách đã hết"; "Ẩn dữ liệu thử".
- Lý do thu hồi khi dọn: "dữ liệu thử hết hạn", actor `he-thong`.
- Tên giả điền sẵn: "Khách " + 4 ký tự cuối tên khách viết hoa; ngày sinh mẫu `1990-01-01`.
- Không thêm thời hạn phiên cho realm; phiên khách dùng scope `offline_access`.
- Không sửa, không xóa sổ giấy (`api.documents`, `api.document_events`).
- Commit tác giả `toilact <dochithanh268@gmail.com>`, không dòng Co-Authored-By, không dấu vết AI. Mỗi commit `<type>: <description>`.
- Giao diện theo `DESIGN.md`, kiểm 390px và 1280px.

## Review Focus

1. Khách bị dọn khi trình duyệt còn token: lần làm mới thất bại phải đưa trang về trạng thái chưa đăng nhập với "Phiên khách đã hết", không treo hay lặp tải lại (Task 6, test `guest session that cannot refresh is cleared once`).
2. Tạo user xong mà đăng nhập thay khách lỗi: user mồ côi không được tính mãi vào trần 500 — xóa ngay (Task 2, test `a failed sign-in removes the user it created`).
3. User khách mất `expires_at` (Keycloak bỏ thuộc tính): vẫn phải bị dọn, tính hạn từ `createdTimestamp` + 24 giờ (Task 1, test `expired falls back to createdTimestamp`).
4. Một bước dọn lỗi giữa chừng (Flowable 502): user Keycloak **không** bị xóa, lần chạy sau làm tiếp; bước đã xong trả 404 thì coi là xong (Task 5, tests `a failure keeps the user for the next run`, `404 counts as done`).
5. Người thường (`dan.an`) không bao giờ bị giới hạn 3 hồ sơ, không có nhãn PDF, không gọi được hàm dọn (Task 3, Task 4 tests).

---

### Task 1: Lõi khách ở BFF (`server/guests.js`)

**Files:**
- Create: `app/server/guests.js`
- Test: `app/server/guests.test.js`

**Interfaces:**
- Produces:
  - `GUEST_PREFIX = 'khach-'`, `GUEST_TTL_MS = 24 * 3600e3`
  - `isGuest(username: unknown) -> boolean`
  - `guestUsername(random = crypto.randomBytes) -> string`
  - `guestLimits(env = process.env) -> { perIpHour: number, maxActive: number, maxCases: number }` (số nguyên dương, sai thì về mặc định 60/500/3)
  - `expired(user: { expiresAt: string|null, createdTimestamp: number }, now: Date) -> boolean`
  - `createGuestAdmin({ secret, fetch = globalThis.fetch, keycloak = process.env.KEYCLOAK_URL ?? 'http://keycloak:8080' }) -> { count(): Promise<number>, create({ username, password, expiresAt }): Promise<string /* id */>, signIn(username, password): Promise<{ token, refreshToken, idToken }>, list(): Promise<Array<{ id, username, expiresAt, createdTimestamp }>>, remove(id): Promise<void> }`

- [ ] **Step 1: Write the failing tests** trong `guests.test.js`:
  - `isGuest` đúng với `'khach-ab12cd34'`, sai với `'dan.an'`, `''`, `undefined`, `'xkhach-1'`.
  - `guestUsername` khớp `/^khach-[a-z0-9]{8}$/` qua 50 lần gọi.
  - `guestLimits({})` = `{ perIpHour: 60, maxActive: 500, maxCases: 3 }`; `guestLimits({ GUEST_MAX_CASES: '5', GUEST_PER_IP_HOUR: 'x', GUEST_MAX_ACTIVE: '-1' })` = `{ perIpHour: 60, maxActive: 500, maxCases: 5 }`.
  - `expired` dùng `expiresAt` khi có; **`expired falls back to createdTimestamp`**: `expiresAt: null` thì hạn là `createdTimestamp + 24h`.
  - `createGuestAdmin` với `fetch` giả ghi lại các lời gọi:
    - lấy token `client_credentials` cho `vnegov-guest` một lần rồi dùng lại;
    - `create` POST `/admin/realms/vnegov/users` với `{ username, enabled: true, attributes: { expires_at: [iso] }, credentials: [{ type: 'password', value, temporary: false }] }`, đọc id từ header `Location`, GET `/roles/citizen` rồi POST `/users/{id}/role-mappings/realm`;
    - `signIn` POST token endpoint với `grant_type=password`, `client_id=vnegov-web`, `scope=openid offline_access`, trả `{ token, refreshToken, idToken }`;
    - `list` GET `/users?search=khach-&max=500&briefRepresentation=false`, lọc lại theo tiền tố, ánh xạ `attributes.expires_at[0] ?? null`;
    - `count` GET `/users/count?search=khach-`;
    - `remove` DELETE `/users/{id}`, 404 coi là xong;
    - không lời gọi nào ghi mật khẩu vào thông điệp lỗi.

- [ ] **Step 2: Run** `cd app && node --test server/guests.test.js` — Expected: FAIL, không tìm thấy module.
- [ ] **Step 3: Implement** `app/server/guests.js` theo Interfaces; mật khẩu do route tạo (`randomBytes(24).toString('base64url')`), module chỉ nhận.
- [ ] **Step 4: Run** lại — Expected: PASS.
- [ ] **Step 5: Commit** `git add app/server/guests.js app/server/guests.test.js && git commit -m "feat: name, limit and manage guest users in Keycloak"`

### Task 2: Route `/public/guest` và bí mật tùy chọn

**Files:**
- Create: `app/server/routes/guest.js`, `app/server/routes/guest.test.js`
- Modify: `app/server/secrets.js` (khóa tùy chọn `guest_client_secret` → `guestClientSecret`, `null` khi thiếu), `app/server/secrets.test.js`, `app/server/index.js` (đăng ký route; `app.decorate('guestAdmin', deps.guestAdmin ?? null)`; trong `waitForPlatform` đặt `app.guestAdmin = secrets.guestClientSecret ? createGuestAdmin({ secret }) : null`)

**Interfaces:**
- Consumes: Task 1 `createGuestAdmin`, `guestUsername`, `guestLimits`, `GUEST_TTL_MS`.
- Produces:
  - `GET /public/guest` → `{ available: boolean }`
  - `POST /public/guest` → `200 { token, refreshToken, idToken, expiresAt }`; `503 { message }` khi không có `app.guestAdmin` hoặc `count() >= maxActive`; `429` khi quá `perIpHour` mỗi giờ.
  - `buildApp(deps)` nhận `deps.guestAdmin` và `deps.guestLimits`.

- [ ] **Step 1: Write the failing tests** (`routes/guest.test.js`, mẫu `buildApp({ logger: false, gw: async () => [], bffToken: async () => 's', guestAdmin, guestLimits })` như `voice.test.js`):
  - `GET /public/guest` trả `{ available: false }` khi `guestAdmin` null, `true` khi có.
  - `POST` tạo user với tên khớp `/^khach-[a-z0-9]{8}$/`, `expiresAt` cách `now` 24 giờ ±5 giây, trả đúng ba token; thân trả về không có khóa `password`.
  - 503 với "Hệ thống đang đông, vui lòng thử lại sau ít phút" khi `count()` = `maxActive`; 503 khi `guestAdmin` null.
  - **`a failed sign-in removes the user it created`**: `signIn` ném lỗi → `remove(id)` được gọi, trả 502.
  - Lần gọi thứ `perIpHour + 1` từ cùng IP trả 429 (đặt `guestLimits.perIpHour = 2`).
  - `secrets.test.js`: thiếu `guest_client_secret` thì `loadSecrets` vẫn trả ba khóa cũ và `guestClientSecret: null`; thiếu `bff_client_secret` vẫn ném lỗi như cũ.
- [ ] **Step 2: Run** `cd app && node --test server/routes/guest.test.js server/secrets.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** route (đọc `app.guestAdmin` lúc gọi, không lúc đăng ký, vì bí mật nạp sau `listen`); `config.rateLimit = { max: limits.perIpHour, timeWindow: '1 hour' }`; `Cache-Control: no-store`.
- [ ] **Step 4: Run** lại — Expected: PASS; `cd app && npm test` không thêm lỗi nào ngoài 4 lỗi `packageStore` đã có trên `main`.
- [ ] **Step 5: Commit** `git commit -m "feat: hand out guest sessions at /public/guest"`

### Task 3: Giới hạn hồ sơ của khách

**Files:**
- Modify: `app/server/routes/requests.js` (`POST /api/requests`, trước `startableDefinition`), `app/server/index.js` (truyền `guestLimits` vào `ctx`)
- Test: `app/server/routes/requests.test.js` (tạo mới nếu chưa có)

**Interfaces:**
- Consumes: Task 1 `isGuest`, `guestLimits`.

- [ ] **Step 1: Write the failing tests**: user `khach-…` đã có 3 dòng (`gw(req.user.token, '/data/requests?select=id')` trả 3 phần tử) → 409 "Phiên khách nộp tối đa 3 hồ sơ"; khách có 2 dòng đi tiếp; `dan.an` có 10 dòng vẫn đi tiếp và **không** gọi đếm. Token người dùng giả qua `verifyUser` stub hoặc `deps` sẵn có trong test khác (theo mẫu `workflow.test.js`).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** kiểm đếm bằng token của chính khách (RLS chỉ trả dòng của họ).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: let a guest file at most three cases"`

### Task 4: Nhãn trên PDF, `/v` và hàm SQL dọn

**Files:**
- Modify: `app/server/documents.js` (`renderConfirmation` nhận `trial: boolean`; hàm thuần mới `topLines({ trial }) -> string[]`), `app/server/issuing.js` (truyền `trial: isGuest(vars.initiator)`), `app/sql/003_ledger.sql` (`verify_document` trả thêm `'trial', d.owner LIKE 'khach-%'` — sửa tại chỗ, vì mọi tệp SQL chạy lại mỗi lần `up`)
- Create: `app/sql/009_guests.sql`, `app/sql/tests/009_guests_test.sql`
- Test: `app/server/documents.test.js`, `app/sql/tests/003_ledger_test.sql`

**Interfaces:**
- Produces:
  - `api.guest_requests(p jsonb) RETURNS SETOF text` — `process_instance_id` của `p->>'owner'`.
  - `api.purge_guest_requests(p jsonb) RETURNS integer` — số dòng xóa.
  - Cả hai SECURITY DEFINER, `SET search_path = pg_catalog, pg_temp`, `RAISE EXCEPTION` khi `p->>'owner'` không bắt đầu `khach-`; `REVOKE ... FROM PUBLIC`, `GRANT EXECUTE ... TO app_service`. Gọi qua `POST /data/rpc/<tên>` với `{ p: { owner } }`.
  - `verify_document` có thêm khóa `trial` (boolean).

- [ ] **Step 1: Write the failing tests**:
  - `documents.test.js`: `topLines({ trial: true })[0] === 'DỮ LIỆU THỬ – KHÔNG CÓ GIÁ TRỊ PHÁP LÝ'`; `topLines({ trial: false })` không chứa dòng đó.
  - `003_ledger_test.sql`: giấy `owner` `dan.an` có `trial = false`; thêm một giấy `owner` `khach-ab12cd34` có `trial = true`; `position('khach-' IN v::text) = 0` (không lộ owner).
  - `009_guests_test.sql` (mẫu `BEGIN; SET LOCAL ROLE …; DO $$ … ASSERT … $$; ROLLBACK;`): chèn hai dòng `api.requests` cho `khach-ab12cd34` và một cho `dan.an` (với quyền `postgres`); với `app_service`, `guest_requests` trả 2 id, `purge_guest_requests` trả 2, dòng `dan.an` còn; gọi với owner `dan.an` báo lỗi; với `app_user`, gọi hàm báo lỗi quyền.
- [ ] **Step 2: Run** `cd app && node --test server/documents.test.js` — Expected: FAIL. Test SQL chạy bằng `./scripts/test-sql.sh` khi Docker chạy (CI job `platform` cũng chạy).
- [ ] **Step 3: Implement**: `renderConfirmation` vẽ các dòng của `topLines` ở đầu trang (trên quốc hiệu, chữ đậm, màu đỏ `rgb(0.7, 0, 0)`, cỡ 12) **trước** khi ký; `issue` truyền `trial`.
- [ ] **Step 4: Run** — Expected: PASS (unit); SQL PASS khi có Docker.
- [ ] **Step 5: Commit** `git commit -m "feat: mark trial data on guest certificates and let the service purge guest cases"`

### Task 5: Worker dọn khách

**Files:**
- Modify: `app/server/guests.js` (thêm `sweepGuests`), `app/server/platform.js` (thêm `deleteFile(key)`: S3 DELETE, 404 coi là xong, qua `checkKey`), `app/server/workers.js` (thêm `startGuestSweeper`), `app/server/index.js` (khởi động sau `waitForPlatform` khi `app.guestAdmin`)
- Test: `app/server/guests.test.js`, `app/server/workers.test.js` (nếu chưa có thì thêm vào `guests.test.js`)

**Interfaces:**
- Consumes: Task 1 `createGuestAdmin().list/remove`, `expired`; Task 4 RPC `guest_requests`, `purge_guest_requests`.
- Produces:
  - `sweepGuests({ admin, gw, bffToken, deleteFile, now = new Date(), log }) -> Promise<{ removed: number, failed: number }>`
  - `startGuestSweeper(sweep: () => Promise<unknown>, log, { intervalMs = 300000 } = {}) -> { stop() }` (chuỗi `setTimeout` như `startPackageTicker`, không chồng lần chạy)

Thứ tự cho mỗi khách hết hạn (thiết kế mục 5):
1. Giấy: `GET /data/documents?owner=eq.<u>&select=id` bằng token BFF; mỗi giấy gọi `rpc/revoke_document` `{ id, reason: 'dữ liệu thử hết hạn', actor: 'he-thong' }`; lỗi chứa "đã bị thu hồi" coi là xong.
2. `rpc/guest_requests` → danh sách tiến trình.
3. Mỗi tiến trình: đọc `/workflow/history/historic-variable-instances?processInstanceId=<id>&size=100`; xóa mọi biến chuỗi khớp `^[0-9a-f-]{36}/[^/]+$` (khóa tệp tải lên) và `documents/<documentId>.pdf` nếu có biến `documentId`.
4. DELETE `/workflow/runtime/process-instances/<id>` rồi DELETE `/workflow/history/historic-process-instances/<id>`; 404 coi là xong.
5. `rpc/purge_guest_requests`.
6. `admin.remove(user.id)` — chỉ khi 1–5 đều xong.

- [ ] **Step 1: Write the failing tests** (gw, admin, deleteFile giả ghi thứ tự lời gọi):
  - khách còn hạn và `dan.an` không bị đụng;
  - khách hết hạn: thứ tự lời gọi đúng 1→6, xóa đúng khóa tệp và PDF;
  - **`404 counts as done`**: DELETE tiến trình trả `HttpError(404)` vẫn đi tiếp tới `remove`;
  - **`a failure keeps the user for the next run`**: DELETE lịch sử ném `HttpError(502)` → không gọi `remove`, kết quả `{ removed: 0, failed: 1 }`, khách kế tiếp vẫn được xử lý;
  - `startGuestSweeper` gọi `sweep` lần nữa sau `intervalMs` chỉ khi lần trước xong (`intervalMs: 5`).
- [ ] **Step 2: Run** `cd app && node --test server/guests.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — Expected: PASS; `npm test` không thêm lỗi mới.
- [ ] **Step 5: Commit** `git commit -m "feat: sweep expired guests and revoke their certificates"`

### Task 6: Phiên khách ở trình duyệt

**Files:**
- Create: `app/web/lib/guest.js`, `app/web/lib/guest.test.js`
- Modify: `app/web/components/Shell.js` (`startAuth`; khối `.who`), `app/web/lib/api.js` (`publicApi` dùng cho `/guest`, không đổi chữ ký sẵn có)

**Interfaces:**
- Produces (`lib/guest.js`):
  - `GUEST_KEY = 'vnegov.guest'`
  - `isGuest(username) -> boolean` (cùng quy tắc với server)
  - `guestLabel(username) -> string` → `'Khách ' + 4 ký tự cuối viết hoa`
  - `loadGuest(storage = localStorage) -> { token, refreshToken, idToken, expiresAt } | null` (null khi hỏng, hết `expiresAt`, hoặc storage ném lỗi)
  - `saveGuest(session, storage = localStorage)`, `clearGuest(storage = localStorage)` (bọc try/catch)
  - `hoursLeft(expiresAt, now = new Date()) -> number` (làm tròn lên, tối thiểu 0)
  - `initOptions(saved) -> object` — `saved` có thì `{ token, refreshToken, idToken, checkLoginIframe: false, pkceMethod: 'S256' }`, không thì tùy chọn `check-sso` hiện tại
  - `becomeGuest(intent?) -> Promise<void>` — gọi `POST /public/guest`, `saveGuest`, `saveIntent(intent)` nếu có, `location.reload()`

- [ ] **Step 1: Write the failing tests** (`node --test`, storage giả):
  - `loadGuest` trả null khi storage ném lỗi, khi JSON hỏng, khi `expiresAt` đã qua; trả phiên khi còn hạn.
  - `initOptions(null)` có `onLoad: 'check-sso'`; `initOptions(saved)` có `refreshToken` và không có `onLoad`.
  - `hoursLeft` của 23 giờ 10 phút là 24; quá hạn là 0.
  - `guestLabel('khach-ab12cd34') === 'Khách CD34'`.
  - **`guest session that cannot refresh is cleared once`**: hàm `onRefreshError(storage, reload)` xóa `GUEST_KEY` và gọi `reload` đúng một lần, kể cả khi bị gọi hai lần.
- [ ] **Step 2: Run** `cd app && node --test web/lib/guest.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** `lib/guest.js`; trong `Shell.js`: `startAuth` dùng `initOptions(loadGuest())`; `kc.onAuthRefreshSuccess` lưu token mới; `kc.onAuthRefreshError` gọi `onRefreshError` (trang sau tải lại hiện thông báo "Phiên khách đã hết" một lần, đọc từ `sessionStorage`); khi `isGuest(me.preferred_username)` khối `.who` hiện "Khách · còn {hoursLeft} giờ" và nút "Kết thúc phiên khách" (`clearGuest`, `clearChat`, `location.assign('/')`) thay cho "Đăng xuất".
- [ ] **Step 4: Run** — Expected: PASS; `npm run lint` sạch.
- [ ] **Step 5: Commit** `git commit -m "feat: keep a guest session in the browser"`

### Task 7: Giao diện khách ở các trang

**Files:**
- Modify: `app/web/app/(main)/thu-tuc/page.js`, `app/web/app/(main)/ho-so/page.js`, `app/web/app/(main)/can-bo/page.js`, `app/web/app/v/Verification.js`, `app/web/lib/helpers.js` (hàm thuần `guestPrefill(form, username) -> object`), `app/web/app/globals.css` (khung khách, chip `.trial`), `DESIGN.md` (thêm chip "DỮ LIỆU THỬ" và khung khách vào mục màn hình người dân **trước** khi sửa CSS)
- Test: `app/web/lib/helpers.test.js`

**Interfaces:**
- Consumes: Task 6 `becomeGuest`, `isGuest`, `guestLabel`; Task 2 `GET /public/guest`; Task 4 `trial` từ `/public/verify/:id`; `initiator` sẵn có trong việc ở `/api/tasks`.

- [ ] **Step 1: Write the failing test**: `guestPrefill(form, 'khach-ab12cd34')` trả `{ holderName: 'Khách CD34', holderBirthDate: '1990-01-01' }` khi form có hai ô đó, chỉ ô có mặt khi form thiếu một ô, `{}` với `'dan.an'`.
- [ ] **Step 2: Run** `cd app && node --test web/lib/helpers.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement**:
  - `/thu-tuc`: khi chưa đăng nhập và `GET /public/guest` trả `available`, thay dòng "Bạn có thể xem thủ tục…" bằng khung: nút chính "Dùng thử với tư cách khách" (`becomeGuest()`), nút liên kết "Đăng nhập", dòng "Không nhập thông tin thật; hồ sơ tự xóa sau 24 giờ". Bấm nút một dòng khi chưa đăng nhập: hiện hai lựa chọn tại dòng đó; chọn khách thì `becomeGuest({ serviceCode, wardCode: null, conversation: '' })`. Không có khách thì giữ hành vi cũ. Khi là khách, `open()` gộp `guestPrefill` vào `values` và hiện dòng "Không nhập thông tin thật" trên biểu mẫu. Lỗi 409 giới hạn hồ sơ hiện qua `error` sẵn có.
  - `/ho-so`: chưa đăng nhập thêm liên kết tới `/thu-tuc`; khách thì dòng đầu "Phiên khách, hồ sơ tự xóa sau 24 giờ" và chip "DỮ LIỆU THỬ" mỗi hồ sơ, mỗi giấy.
  - `/can-bo`: chip "DỮ LIỆU THỬ" khi `isGuest(t.initiator)`; ô chọn "Ẩn dữ liệu thử" mặc định tắt, lọc ở trình duyệt.
  - `/v`: chip "DỮ LIỆU THỬ" cạnh trạng thái khi `doc.trial`.
  - Chip có chữ và biểu tượng theo `DESIGN.md`; kiểm 390px và 1280px (Playwright trên trang thử hoặc stack thật).
- [ ] **Step 4: Run** `cd app && npm test && npm run lint` — Expected: PASS (trừ 4 lỗi `packageStore` cũ).
- [ ] **Step 5: Commit** `git commit -m "feat: offer guest sessions and show trial data across the pages"`

### Task 8: Realm, OpenBao, nâng cấp, tài liệu

**Files:**
- Modify: `platform/keycloak/realm-vnegov.json`, `platform/keycloak/realm-dong-nai.json` (client `vnegov-guest`: confidential, `secret: "${GUEST_CLIENT_SECRET}"`, chỉ `serviceAccountsEnabled`; service account user `service-account-vnegov-guest` với `clientRoles: { "realm-management": ["manage-users", "view-users"] }`; user profile `unmanagedAttributePolicy: "ADMIN_EDIT"` để `expires_at` không bị bỏ), `docker-compose.yml` (Keycloak và OpenBao nhận `GUEST_CLIENT_SECRET`), `platform/openbao/init.hcl` (`guest_client_secret`, `require_present = false`), `scripts/init-env.sh` (thêm `GUEST_CLIENT_SECRET` vào vòng sinh bí mật), `scripts/deploy-prod.sh`, `scripts/smoke.sh` (dòng 83: có thêm `guest_client_secret`; kiểm `GET /public/guest` trả `available: true`), `scripts/e2e.sh`, `README.md`, `CHANGELOG.md`, `app/server/loginTheme.test.js` hoặc test mới `app/server/realm.test.js`
- Create: `scripts/upgrade-guest.sh`

**Interfaces:**
- Produces: `scripts/upgrade-guest.sh` (không tham số, chạy lặp an toàn, tự `cd` về gốc repo, đọc `.env`).

- [ ] **Step 1: Write the failing test** `app/server/realm.test.js`: cả hai tệp realm có client `vnegov-guest` với `serviceAccountsEnabled: true`, `directAccessGrantsEnabled: false`, `standardFlowEnabled: false`, `publicClient: false`; service account có đúng `manage-users`, `view-users`; `vnegov-bff` **không** có role `realm-management`; user profile có `unmanagedAttributePolicy` `ADMIN_EDIT`.
- [ ] **Step 2: Run** `cd app && node --test server/realm.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** các tệp trên. Hồ sơ người dùng: lấy cấu hình mặc định của Keycloak 26.0.8 (`kcadm.sh get users/profile -r vnegov` trên một máy đang chạy), thêm `"unmanagedAttributePolicy": "ADMIN_EDIT"`, nhúng vào realm dưới `components["org.keycloak.userprofile.UserProfileProvider"]` (giữ nguyên các thuộc tính mặc định). `upgrade-guest.sh`:
  1. `docker compose exec -T keycloak /opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:8080 --realm master --user admin --password "$KEYCLOAK_ADMIN_PASSWORD"`;
  2. chưa có client `vnegov-guest` thì tạo, đặt secret từ `$GUEST_CLIENT_SECRET`, gán `manage-users`, `view-users` cho service account;
  3. lấy `users/profile`, thêm `unmanagedAttributePolicy: ADMIN_EDIT` nếu thiếu, cập nhật lại;
  4. `kv/app` thiếu `guest_client_secret` thì `bao kv patch kv/app guest_client_secret=…` (dùng cùng cách gọi `bao` của `smoke.sh`);
  5. đã đủ cả ba thì in "guest accounts already set up" và thoát 0.
  `deploy-prod.sh` gọi `./scripts/upgrade-guest.sh` sau `docker compose up -d --build`, khởi động lại `app` nếu script báo đã ghi bí mật mới, rồi `./scripts/smoke.sh`. `e2e.sh` thêm: `POST /public/guest` → token; khách tạo hồ sơ; hồ sơ thứ 4 trả 409; token refresh là loại offline (`typ` = `Offline`); đặt `expires_at` của khách về quá khứ bằng `kcadm.sh`, gọi sweep (chạy `node -e` trong container app gọi `sweepGuests` một lần), kiểm hồ sơ biến mất, lịch sử Flowable 404, user không còn. README: mục cài đặt và "Nâng cấp" thêm "chạy lại `./scripts/init-env.sh`" và biến `GUEST_*`; mục giới hạn đã biết thêm tài khoản khách. CHANGELOG `[Unreleased]`/Added: một mục tiếng Việt cho M08 lát 4.
- [ ] **Step 4: Run** `cd app && npm test && npm run lint && cd .. && uvx --from 'reuse[charset-normalizer]' reuse lint`; khi Docker chạy: `./scripts/init-env.sh && docker compose up -d && ./scripts/upgrade-guest.sh && ./scripts/upgrade-guest.sh && ./scripts/smoke.sh && ./scripts/test-sql.sh && ./scripts/e2e.sh` — Expected: test và lint PASS; lần chạy thứ hai của `upgrade-guest.sh` in "already set up"; smoke, SQL, e2e PASS.
- [ ] **Step 5: Commit** hai commit: `feat: add the guest client to the realms and upgrade running machines` (realm, compose, OpenBao, scripts, test) và `docs: explain guest accounts in the README and changelog`.
