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
# M09 MCP cắm-rút: kế hoạch thực hiện

> **Cho người thực hiện:** dùng superpowers:subagent-driven-development, làm từng tác vụ. Các bước có ô `- [ ]`.

**Goal:** Đơn vị ngoài cắm Claude hoặc ChatGPT vào VNeGov qua MCP (OAuth, sáu công cụ chỉ đọc), Sở cấp và thu hồi quyền theo tài khoản trên một màn hình, tắt MCP thì hệ thống vẫn chạy.

**Architecture:** Container `mcp` (FastMCP Python) là máy chủ tài nguyên OAuth: kiểm JWT bằng JWKS rồi introspection Keycloak (nhớ 5 giây, kiểm vai `mcp-khach` trong kết quả), gọi dữ liệu qua tuyến công khai của BFF và `hoi_tro_ly` qua tuyến nội bộ. APISIX là cổng biên (route, giới hạn, cỡ thân). BFF quản lý quyền bằng nhóm Keycloak qua client `vnegov-guest`, ghi nhật ký vào `api.mcp_events`, và có màn `/truy-cap-mcp`. Bật tắt bằng `compose.mcp.yml`.

**Tech Stack:** Python 3.12 + `fastmcp==4.1.8` + `httpx` + `pytest` (container `mcp/`); Node 22 ESM + Fastify + `node:test` (BFF, web); Keycloak 26.0.8 `kcadm.sh`; APISIX 3.11.0; Playwright (gói riêng `e2e/`).

**Spec:** `docs/design/2026-11-11-mcp-cam-rut-design.md` (D1–D15, mục 8 là các số đo thật). Đọc cả hai trước khi làm.

## Global Constraints

- Mọi tệp mã nguồn mới mở đầu bằng header Apache-2.0 dài của `CLAUDE.md` mục 2 (đúng kiểu chú thích: `#` cho py/sh/yml/Dockerfile, `//` cho js/mjs, `--` cho sql, `<!-- -->` cho md); không có chú thích mô tả tệp ngay sau header; không ghi chuỗi SPDX ở chỗ nào khác ngoài header. JSON/lockfile khai trong `REUSE.toml`.
- JS: ESM, Node 22, thụt 2 khoảng trắng, không chấm phẩy, nháy đơn. `web/` và `server/` không import nhau (`npm run lint`). Thông điệp người dùng thấy bằng tiếng Việt; định danh bằng tiếng Anh.
- Cấu hình chỉ qua `.env` hoặc biến môi trường, có mặc định hợp lý; không đường dẫn tuyệt đối; không bí mật nào trong repo hay trên dòng lệnh.
- Mặc định **tắt**: lệnh cài từ sạch trong README không dựng MCP, `smoke.sh` vẫn xanh khi MCP tắt.
- Chỉ đọc: không công cụ ghi; không dữ liệu cá nhân; **không lưu nội dung câu hỏi, câu trả lời hay tham số công cụ** ở nhật ký.
- Thêm thư viện hay ảnh nào thì cập nhật `COPYRIGHT.md` (tên, phiên bản, giấy phép, mô tả, URL) và mục «Giấy phép» của README trong cùng thay đổi; giấy phép đọc từ metadata hoặc LICENSE gốc, không từ trí nhớ. Chỉ giấy phép OSI tương thích Apache-2.0.
- Không sửa mã thư viện bên thứ ba. Không commit `.env`. Commit `<loại>: <mô tả>`, không có dấu vết công cụ AI, không `Co-Authored-By`.
- Tên cố định (dùng đúng chuỗi): vai và nhóm realm `mcp-khach`; client scope `mcp`; client `vnegov-mcp`, `mcp-claude`; thuộc tính tài khoản `donvi` và `mcp_account=true`; biến `MCP_ENABLED`, `MCP_PUBLIC_URL`, `MCP_CLIENT_SECRET`, `MCP_CONNECTOR_SECRET`, `MCP_ALLOW_DCR`, `MCP_INTROSPECT_TTL_SECONDS`=5, `MCP_RATE_PER_MIN`=30, `MCP_ASK_PER_MIN`=6, `MCP_BFF_PER_MIN`=50, `MCP_LLM_CONCURRENCY`=1, `MCP_LLM_MAX_WAITING`=5, `MCP_URL`=`http://mcp:3100`.

## Hợp đồng giữa các tác vụ (đã chốt, mọi tác vụ dùng đúng)

- **C1 Token MCP (Keycloak → MCP):** JWT có `iss` = `OIDC_ISSUER` (= `${KEYCLOAK_PUBLIC_URL}/realms/vnegov`), `aud` chứa `MCP_PUBLIC_URL` đúng chuỗi, `scope` chứa `mcp`, `realm_access.roles` chứa `mcp-khach`, `preferred_username`, `sub`, `azp`. Introspection ở `http://keycloak:8080/realms/vnegov/protocol/openid-connect/token/introspect` (`OIDC_INTERNAL_URL` ghi đè), xác thực client `vnegov-mcp`.
- **C2 MCP → BFF:** token client-credentials của `vnegov-mcp` (`azp=vnegov-mcp`), `Authorization: Bearer`. `POST /internal/mcp/events` thân `{sub, username, tool, ok, status, ms, client}` → 204. `POST /internal/mcp/ask` thân `{question, history?, wardCode?, asOf?}` → cùng JSON với `/public/ask` (không có `speech`); 503 `{message}` khi bận; 401 nếu `azp` khác.
- **C3 Giao diện BFF (Sở/Bộ):**
  - `GET /api/mcp/status` → `{enabled, running, publicUrl, clientId}` (`running`: true/false/null).
  - `GET /api/mcp/access` → `{items:[{id, username, name, email, unit, enabled, granted, calls24h, lastCallAt}]}`.
  - `POST /api/mcp/access` thân `{name, email, unit}` → 201 `{id, username, tempPassword}`; 409 khi trùng; 400 khi sai dạng.
  - `POST /api/mcp/access/:id/grant`, `POST /api/mcp/access/:id/revoke` → 200 mục đã cập nhật.
  - `GET /api/mcp/events?limit=` (mặc định 100, tối đa 200) → `{items:[{at, kind, username, tool, ok, status, ms, actor}]}`. `kind` ∈ `call|grant|revoke|create`.
  - Ghi và đọc theo guard: `designerOnly` / `designerAny` (`app/server/designer.js`).
- **C4 `api.mcp_events`:** `id bigserial`, `at timestamptz default now()`, `kind text` (4 giá trị trên), `username text`, `actor text`, `tool text`, `ok boolean`, `status int`, `ms int`, `client text`. Chỉ `app_service` đọc và ghi. Không có cột nội dung.
- **C5 Thu hồi (BFF → Keycloak, bằng `vnegov-guest`):** (1) `DELETE users/{id}/groups/{gid}`, (2) với mỗi mục của `GET users/{id}/consents` thì `DELETE users/{id}/consents/{clientId}`, (3) `POST users/{id}/logout`. Cấp: `PUT users/{id}/groups/{gid}`. Tạo: `POST users` với `groups:["mcp-khach"]`, `attributes:{donvi, mcp_account:"true"}`, mật khẩu tạm `temporary:true`. Tên nhóm là hằng, không nhận từ người dùng.

## Review Focus

- Token đúng chữ ký và `aud` nhưng **không có vai** (vừa bị thu hồi): 403, không 401, và không có dòng gọi nào tới BFF.
- Token rác hoặc hết hạn lặp lại hàng loạt: không lượt nào tới Keycloak (kiểm JWT cục bộ trước).
- Keycloak hoặc BFF ngừng giữa chừng: MCP đóng khi lỗi cho xác thực, còn nhật ký lỗi thì không làm hỏng câu trả lời.
- Tên, email, đơn vị chứa HTML, ký tự điều khiển hoặc quá dài; email trùng: BFF từ chối, giao diện không in HTML thô.
- Một tài khoản dồn `hoi_tro_ly`: người dân trên web vẫn được phục vụ (chỉ một khe LLM bị chiếm, tối đa 5 chờ).
- Mật khẩu tạm chỉ hiện một lần; không có trong nhật ký, log hay phản hồi của lần đọc sau.

---

### Task 1: Hạ tầng cắm-rút (Keycloak, compose, APISIX, triển khai)

**Files:**
- Create: `compose.mcp.yml`, `scripts/upgrade-mcp.sh`
- Modify: `platform/apisix/apisix.yaml`, `scripts/init-env.sh`, `.env.example`, `scripts/deploy-prod.sh`, `scripts/smoke.sh`
- Test: kiểm thật trên Keycloak thử (`kc-spike` ở `localhost:18080`) và stack cục bộ; không có test đơn vị

**Interfaces:**
- Produces: đối tượng Keycloak theo mục «Tên cố định»; dịch vụ compose `mcp` (build `./mcp`, nghe `3100`, không công bố cổng ra máy chủ) và `app.environment.MCP_ENABLED=true`, `MCP_URL`; route APISIX tới `mcp:3100`; biến `MCP_CLIENT_SECRET`, `MCP_CONNECTOR_SECRET` do `init-env.sh` sinh.
- Consumes: ảnh `mcp` (Task 2), `vnegov-guest` đã có (`upgrade-guest.sh` chạy trước).

- [ ] **Step 1:** `scripts/upgrade-mcp.sh` theo mẫu `scripts/upgrade-guest.sh` (kcadm trong container, bí mật qua `-e`, chạy lại được, in dòng cho mỗi thay đổi): tạo vai `mcp-khach`, nhóm `mcp-khach` mang vai, client scope `mcp` (**optional**, mapper Audience `included.custom.audience=$MCP_PUBLIC_URL`, `access.token.claim=true`, scope-mapping tới vai), client `vnegov-mcp` (dịch vụ, bí mật `$MCP_CLIENT_SECRET`, không vai), client `mcp-claude` (bí mật `$MCP_CONNECTOR_SECRET`, `fullScopeAllowed=false`, redirect `https://claude.ai/api/mcp/auth_callback` và `https://claude.com/api/mcp/auth_callback`, scope tuỳ chọn `mcp` và `offline_access`), thuộc tính người dùng không khai báo giữ được (`unmanagedAttributePolicy=ADMIN_EDIT`). Với `MCP_ALLOW_DCR=true`: đặt chính sách client-registration ẩn danh theo spec D9 (Trusted Hosts `chatgpt.com claude.ai claude.com`, `host-sending-registration-request-must-match=false`, `client-uris-must-match=true`; Allowed Client Scopes `mcp`; Max Clients 50), sửa **component sẵn có**, không xoá cái nào.
- [ ] **Step 2:** Chạy script hai lần trên Keycloak thử (đặt `ENV_FILE` tạm trong thư mục scratchpad, không commit). Mong đợi: lần hai không in dòng thay đổi nào. Kiểm bằng `kcadm`/curl: vai, nhóm, scope có mapper, hai client tồn tại; nếu bật DCR: `POST /clients-registrations/openid-connect` với redirect `https://chatgpt.com/connector_platform_oauth_redirect` → 201, với redirect `https://evil.example/cb` → 403.
- [ ] **Step 3:** `compose.mcp.yml` (dịch vụ `mcp`: build `./mcp`, môi trường theo «Hợp đồng» C1/C2 và các giới hạn, `depends_on` `app` và `keycloak` ở trạng thái đã chạy, không `ports`); `init-env.sh` sinh hai bí mật mới (không ghi đè); `.env.example` thêm các biến có chú thích tiếng Anh theo kiểu tệp hiện có.
- [ ] **Step 4:** `apisix.yaml`: thêm route theo spec D6 (không dùng `openid-connect`; `limit-count` theo `$remote_addr $http_x_forwarded_for` 120/phút; `client-control` 65536; upstream `mcp:3100`). `scripts/smoke.sh`: thêm kiểm «khi `mcp` không chạy, `/mcp` trả 503 và `/data` vẫn 200».
- [ ] **Step 5:** `scripts/deploy-prod.sh`: gọi `./scripts/upgrade-mcp.sh` sau `upgrade-guest.sh` **chỉ khi** `COMPOSE_FILE` có `compose.mcp.yml`.
- [ ] **Step 6:** Kiểm trên stack cục bộ (xem Task 6 để dựng): tắt MCP, `./scripts/smoke.sh` xanh; `docker compose logs gateway` không báo lỗi nạp cấu hình.
- [ ] **Step 7:** Commit `ci: add the MCP plug-in compose file, Keycloak setup script and gateway routes`.

### Task 2: Dịch vụ MCP (FastMCP Python)

**Files:**
- Create: `mcp/Dockerfile`, `mcp/requirements.txt` (ghim `fastmcp==4.1.8` và băm mọi gói; dùng `pip-compile --generate-hashes` hoặc `pip download` + `pip hash` trong container), `mcp/server.py`, `mcp/auth.py`, `mcp/tools.py`, `mcp/bff.py`, `mcp/limits.py`, `mcp/events.py`, `mcp/config.py`, `mcp/tests/test_*.py`, `mcp/LICENSES-DEPENDENCIES.md` (bảng giấy phép quét từ metadata đã cài)
- Modify: `REUSE.toml` (nếu cần cho tệp không comment được)

**Interfaces:**
- Consumes: C1, C2 (đọc spec D2, D4, D10, D11, D14); báo cáo xác minh API FastMCP 4.1.8 (người thực hiện **đọc mã nguồn đã cài**, không dựa trí nhớ).
- Produces: máy chủ HTTP `:3100`: `/mcp` (FastMCP, không trạng thái, JSON), `/healthz` → 200 `{"ok":true}` không cần token, `/.well-known/oauth-protected-resource/mcp`, và `/.well-known/{oauth-authorization-server,openid-configuration}/…` trả bản sao siêu dữ liệu Keycloak. Sáu công cụ `tra_phuong`, `tim_thu_tuc`, `xem_thu_tuc`, `tra_dieu_luat`, `kiem_chung_giay`, `hoi_tro_ly` (spec D10), mô tả công cụ bằng tiếng Việt, `readOnlyHint=true`.

- [ ] **Step 1: test** `tests/test_auth.py`: `test_rejects_token_without_role_with_403`, `test_rejects_wrong_audience`, `test_rejects_expired_and_bad_signature_without_calling_introspection` (đếm lượt gọi giả), `test_introspection_positive_result_cached_for_ttl_then_refetched` (đồng hồ giả), `test_role_removed_after_cache_expiry_is_refused`, `test_inactive_token_is_401`, `test_keycloak_down_closes_the_door`. Chạy: FAIL.
- [ ] **Step 2:** `auth.py`: bộ xác minh gắn vào FastMCP theo API thật của 4.1.8: JWKS (`OIDC_INTERNAL_URL`), `iss=OIDC_ISSUER`, `aud=MCP_PUBLIC_URL`, `exp`; introspection `httpx.AsyncClient` có nhớ `MCP_INTROSPECT_TTL_SECONDS` (khoá là băm SHA-256 của token, không lưu token); kiểm `active`, vai `mcp-khach` trong kết quả introspection, scope `mcp`. Trả danh tính (`sub`, `username`, `azp`) cho công cụ. Test PASS.
- [ ] **Step 3: test** `tests/test_tools.py` bằng BFF giả (`httpx.MockTransport`): mỗi công cụ gọi đúng đường dẫn và trả JSON có `nguon` (địa chỉ `/id/...` của kết quả); `test_hoi_tro_ly_forwards_no_x_forwarded_for_header`, `test_hoi_tro_ly_maps_503_to_busy_tool_error`, `test_tools_never_return_unexpected_fields_of_private_data` (kiểm danh sách trường cho phép), `test_tool_input_validation` (mã thủ tục, mã phường 5 chữ số, số hiệu luật, ngày `YYYY-MM-DD`). Cài `tools.py`, `bff.py` (token `vnegov-mcp` có nhớ tới gần hết hạn, hạn mức tổng `MCP_BFF_PER_MIN`, thời hạn mỗi lệnh 15 giây; `hoi_tro_ly` 70 giây). PASS.
- [ ] **Step 4: test** `tests/test_limits.py`: `test_per_account_limit`, `test_ask_has_its_own_lower_limit`, `test_limit_error_carries_retry_after`. Cài `limits.py` (cửa sổ trượt theo `sub`). PASS.
- [ ] **Step 5: test** `tests/test_events.py`: sự kiện chỉ có các trường của C2 (không nội dung), BFF lỗi/chậm quá 2 giây thì công cụ vẫn trả lời; cài `events.py` và middleware ghi mỗi lệnh gọi (kể cả bị giới hạn). PASS.
- [ ] **Step 6:** `server.py`, `config.py` (đọc môi trường, mặc định theo «Tên cố định»), `/healthz`, siêu dữ liệu máy chủ xác thực làm mới 10 phút giữ bản cũ khi lỗi. Kiểm DNS rebinding / `Host` theo khả năng thật của FastMCP: chấp nhận đúng tên máy của `MCP_PUBLIC_URL` và `mcp:3100` (nội bộ).
- [ ] **Step 7:** `Dockerfile` (`python:3.12-slim` ghim bản vá, `pip install --require-hashes`, chạy `pytest` trong giai đoạn build, người dùng không phải root, `CMD` chạy máy chủ). Dựng ảnh trên máy này; chạy container với Keycloak thử, kiểm: `POST /mcp` không token → 401 và tiêu đề `WWW-Authenticate` có `resource_metadata`; PRM trả `resource`, `authorization_servers`, `scopes_supported:["mcp"]`; `/healthz` 200.
- [ ] **Step 8:** Quét giấy phép toàn bộ phụ thuộc bắc cầu từ metadata đã cài trong ảnh; ghi `mcp/LICENSES-DEPENDENCIES.md`; có GPL/AGPL/không OSI thì **dừng và báo** (spec D1 nói quay về SDK TypeScript).
- [ ] **Step 9:** Commit `feat: add the read-only MCP server on FastMCP` (sáu công cụ, xác thực, giới hạn, nhật ký là một commit vì cùng một dịch vụ; tách nếu quá lớn).

### Task 3: BFF — bảng nhật ký và quản lý quyền Keycloak

**Files:**
- Create: `app/sql/013_mcp.sql`, `app/server/mcpAccess.js`, `app/server/mcpAccess.test.js`, `app/server/mcpEvents.js`, `app/server/mcpEvents.test.js`, test SQL trong `app/sql/tests/`

**Interfaces:**
- Produces: `createMcpAdmin({ secret, fetch, keycloak }) → { list(), create({name,email,unit}), grant(id), revoke(id), group }` (mẫu `createGuestAdmin` trong `app/server/guests.js`); `createMcpEvents({ gw, bffToken }) → { record(event), recent(limit), counts24h() }`; `usernameFor(email) → string` (tiền tố `mcp.`); `validateGrant(body) → {name,email,unit}` ném `HttpError(400)`.
- Consumes: C4, C5.

- [ ] **Step 1: test** `mcpAccess.test.js` với `fetch` giả ghi lại lời gọi: `create` gửi `groups:["mcp-khach"]`, `attributes.mcp_account`, `credentials[0].temporary===true`, mật khẩu tạm ngẫu nhiên ≥16 ký tự và **không** có trong bất kỳ lời `console`/log; `revoke` gọi đúng ba bước C5 theo thứ tự và xoá chấp thuận của mọi client trả về; `grant` thêm nhóm; `list` gộp thuộc tính `donvi`, trạng thái nhóm và `enabled`; `validateGrant` từ chối tên/đơn vị rỗng, quá 80 ký tự, ký tự điều khiển, email sai; `create` trùng tên đăng nhập ném 409; tên nhóm không nhận từ đầu vào. Chạy: FAIL.
- [ ] **Step 2:** Cài `mcpAccess.js` (không in bí mật; lỗi Keycloak thành `HttpError(502, 'Không cập nhật được quyền, thử lại sau')` kèm `detail` nội bộ như `gw`). PASS.
- [ ] **Step 3: test + cài** `app/sql/013_mcp.sql` theo C4 (chạy lại được, kết thúc `NOTIFY pgrst, 'reload schema';`, chỉ `app_service` có quyền, giống `012_law_updates.sql`), kiểm thử SQL ở `app/sql/tests/` (có quyền với `app_service`, không với `app_user`/`anon`, `kind` ngoài danh sách bị từ chối). `mcpEvents.js`: `record` chỉ nhận các trường của C4; `recent` mới nhất trước; `counts24h` trả `{username:{calls, lastAt}}`. PASS (`node --test`; SQL test cần stack: ghi rõ nếu chưa chạy được).
- [ ] **Step 4:** Commit `feat: add the MCP access admin and event log to the BFF`.

### Task 4: BFF — tuyến, cổng LLM, trạng thái

**Files:**
- Create: `app/server/routes/mcp.js`, `app/server/routes/mcp.test.js`
- Modify: `app/server/platform.js`, `app/server/llmQueue.js`, `app/server/llmQueue.test.js`, `app/server/routes/public.js` (tách hàm trả lời), `app/server/status.js`, `app/server/status.test.js`, `app/server/index.js`, `app/server/routes/roles.test.js`

**Interfaces:**
- Consumes: Task 3 (`createMcpAdmin`, `createMcpEvents`), C2, C3.
- Produces: `verifyClient(header, azp) → payload` (ném `HttpError(401|403)`) trong `platform.js`; `createGate(limit, maxWaiting, maxWaitMs)` trong `llmQueue.js` (tái dùng `createQueue`) và `mcpGate` dùng `MCP_LLM_CONCURRENCY`, `MCP_LLM_MAX_WAITING`; `answerQuestion(req, ctx)` dùng chung bởi `/public/ask` và `/internal/mcp/ask`; mục `mcp` trong `/public/status`.

- [ ] **Step 1: test** `routes/mcp.test.js` (theo mẫu `routes/guest.test.js`, `app.inject`): toàn bộ C3 — `designerOnly` cho ghi (Bộ 403 với câu có sẵn, người dân 403), `designerAny` cho đọc, 400 với đầu vào xấu (HTML, quá dài), thân phản hồi `POST /api/mcp/access` có `tempPassword` còn `GET /api/mcp/access` **không bao giờ**; `/internal/mcp/events` 204 với token `azp=vnegov-mcp`, 401 không token, 403 `azp` khác (ví dụ `vnegov-bff`), thân có trường lạ hoặc nội dung bị cắt bỏ; `/internal/mcp/ask` cùng kiểm quyền; `revoke` và `grant` ghi một dòng `kind` tương ứng với `actor`. FAIL.
- [ ] **Step 2: test** `llmQueue.test.js`: `test_mcp_gate_lets_one_job_into_the_main_queue`, `test_mcp_gate_rejects_the_sixth_waiting_job_with_503`, `test_citizen_job_runs_while_mcp_gate_is_full` (hàng chính giới hạn 2, MCP đầy; việc người dân vẫn chạy trong thời hạn). `status.test.js`: `test_mcp_is_off_when_not_enabled`, `test_mcp_probes_healthz_when_enabled`. FAIL.
- [ ] **Step 3:** Cài theo Interfaces. `public.js`: tách thân `/public/ask` thành `answerQuestion` **không đổi hành vi** (các test hiện có của `/public/ask` phải vẫn xanh nguyên văn). `/internal/mcp/ask` bọc `mcpGate(() => answerQuestion(...))`, không có `speech`, không giới hạn theo IP (giới hạn theo tài khoản nằm ở MCP). `index.js` đăng ký `routes/mcp.js` với `createMcpAdmin({ secret })` lấy bí mật `vnegov-guest` từ nơi `createGuestAdmin` đang lấy; khi `MCP_ENABLED` không bật, các tuyến `/api/mcp/*` vẫn có nhưng `status.enabled=false` và ghi trả 409 «MCP chưa bật» (để màn hình nói rõ thay vì 404).
- [ ] **Step 4:** `roles.test.js`: thêm tiền tố `/api/mcp/` vào `GUARDED`, thêm các tuyến đọc vào `READ_ROUTES`; test «mọi tuyến `/api/mcp/*` dùng guard» xanh. Chạy `cd app && npm test && npm run lint`: mong đợi 0 lỗi.
- [ ] **Step 5:** Commit `feat: add the MCP access and event routes to the BFF`.

### Task 5: Giao diện `/truy-cap-mcp`

**Files:**
- Create: `app/web/lib/mcpAccess.js`, `app/web/lib/mcpAccess.test.js`, `app/web/app/(main)/truy-cap-mcp/page.js`
- Modify: `app/web/lib/nav.js`, `app/web/lib/nav.test.js`, `app/web/app/components.css` hoặc `portal.css` (chỉ khi thiếu lớp)

**Interfaces:**
- Consumes: C3 (gọi bằng `fetch` có token như các trang Sở khác, xem `cap-nhat-luat/page.js`).
- Produces: hàm thuần `shapeAccess(items) → rows`, `statusChip(row) → {label, tone}` (Đang cấp / Đã thu hồi / Vô hiệu), `callsLabel(n)`, `canWrite(roles) → boolean` (chỉ Sở), `connectSteps(status) → string[]`, `validateGrantForm(form) → {ok, errors}`; mục nav `{ path: '/truy-cap-mcp', label: 'Truy cập AI', icon: <tên có trong @phosphor-icons/react>, role: DESIGNER_ROLES, who: DESIGNER_WHO }` trong nhóm «Sở và Bộ».

- [ ] **Step 1: test** `mcpAccess.test.js` (ghim chữ và trạng thái): chip cho từng trạng thái, `canWrite` Sở/Bộ/không vai, kiểm biểu mẫu (tên, email, đơn vị; chuỗi HTML được giữ nguyên là văn bản, không bị coi là hợp lệ khi quá dài), `connectSteps` nêu địa chỉ `publicUrl`, ID `mcp-claude`, cảnh báo khi `enabled=false`. `nav.test.js`: mục mới chỉ hiện cho Sở/Bộ, `pathGate` cho trang. FAIL.
- [ ] **Step 2:** Cài các hàm thuần và `page.js`: dải trạng thái MCP; khung «Kết nối»; biểu mẫu «Cấp quyền mới» (ẩn với Bộ, dải chữ nói vì sao như dải vai Bộ ở Xưởng); bảng quyền với «Thu hồi»/«Cấp lại» có hộp xác nhận; khung hiện mật khẩu tạm một lần kèm nút sao chép và chữ «Chỉ hiện một lần»; bảng nhật ký 100 dòng; đọc lại danh sách mỗi 10 giây khi trang đang mở. Mọi chuỗi từ dữ liệu được React thoát sẵn (không `dangerouslySetInnerHTML`). Dùng lớp và token CSS hiện có; theo mẫu bố cục của `cap-nhat-luat/page.js` và `docs/design/2026-11-10-giao-dien-moi-design.md`.
- [ ] **Step 3:** `cd app && npm test && npm run lint && npm run build` xanh. Kiểm bằng trình duyệt thật ở Task 6.
- [ ] **Step 4:** Commit `feat: add the MCP access screen for the provincial department`.

### Task 6: Kiểm thử e2e bằng Playwright

**Files:**
- Create: `e2e/package.json`, `e2e/package-lock.json`, `e2e/playwright.config.mjs`, `e2e/mcp.spec.mjs`, `e2e/lib/mcpClient.mjs`, `scripts/e2e-mcp.sh`
- Modify: `REUSE.toml` (lockfile), `COPYRIGHT.md`, README (một dòng trong bảng kiểm thử)

**Interfaces:**
- Consumes: mọi tác vụ trước; stack cục bộ dựng bằng `COMPOSE_FILE=docker-compose.yml:app/compose.yml:compose.no-llm.yml:compose.no-voice.yml:compose.mcp.yml` và `APP_PORT=8100` (cổng 8000 máy này đã bị dùng), `.env` riêng trong worktree (đã bị git bỏ qua).
- Produces: `scripts/e2e-mcp.sh` (dựng stack, chạy `upgrade-guest.sh` + `upgrade-mcp.sh`, chạy Playwright, in kết quả); `mcpClient.mjs`: `oauthLogin(page, {authUrl, username, password, newPassword})` trả `{accessToken, refreshToken}` (mã uỷ quyền + PKCE S256 thủ công, bắt chuyển hướng tới callback của Claude), `rpc(url, token, method, params)` (JSON-RPC qua `fetch`).

- [ ] **Step 1:** Dựng stack cục bộ không LLM, không giọng nói; chờ `app` sẵn sàng. Ghi rõ nếu một dịch vụ không dựng được và lý do.
- [ ] **Step 2: test** `mcp.spec.mjs` (tuần tự, một kịch bản): (a) Sở `quantri` đăng nhập, mở `/truy-cap-mcp`, cấp quyền cho «Sở Y tế (thử)», thấy mật khẩu tạm; (b) `POST /mcp` không token → 401 có `resource_metadata`, PRM đúng; (c) người dùng mới đăng nhập OAuth (đổi mật khẩu tạm), nhận token, `tools/list` có đủ sáu công cụ, `tim_thu_tuc` trả kết quả có `nguon`, `tra_phuong` trả phường; (d) bảng nhật ký ở giao diện hiện lệnh gọi, **không** có nội dung tham số; (e) Sở bấm Thu hồi → trong ≤ 6 giây cùng access token nhận 403, `refresh_token` nhận `invalid_grant`; (f) cấp lại → đăng nhập mới chạy; (g) vai Bộ (`quantri.bo`) mở trang thấy dải chữ chỉ xem và không có nút ghi; (h) người dân (`dan.an`) bị `pathGate` chặn; (i) tắt `mcp` (`docker compose stop mcp`): `/mcp` 503, `/api/me` 200, trang `/` hiện MCP «Không bật» hoặc «Ngừng», `./scripts/smoke.sh` xanh; bật lại thì (c) chạy lại.
- [ ] **Step 3:** Chạy: `./scripts/e2e-mcp.sh`. Mong đợi: tất cả bước xanh. Lỗi thật phải sửa ở mã nguồn của tác vụ tương ứng, không nới kiểm tra. Chụp ảnh màn hình trang `/truy-cap-mcp` ở 1280 và 390 px, xem lại bằng mắt (thành phần có bị tràn, chữ có đúng).
- [ ] **Step 4:** Kiểm thêm bằng trình duyệt: phản hồi 401 của `/mcp` qua APISIX giữ nguyên tiêu đề `WWW-Authenticate`; `introspection` nhận token có `iss` công khai khi gọi vào `keycloak:8080` (nếu Keycloak từ chối vì `iss`, đặt `OIDC_INTERNAL_URL` hoặc cờ tương ứng và ghi vào ADR).
- [ ] **Step 5:** Commit `test: add the end-to-end MCP plug-in check with Playwright`.

### Task 7: Tài liệu

**Files:**
- Create: `docs/adr/0021-mcp-cam-rut.md`, `docs/guides/mcp-ket-noi.md`
- Modify: `docs/architecture.md`, `README.md`, `COPYRIGHT.md`, `CHANGELOG.md`, `CONTRIBUTING.md` (bảng kiểm thử, một dòng `e2e-mcp.sh`)

- [ ] **Step 1:** ADR 0021 (trạng thái, bối cảnh, quyết định gồm lựa chọn FastMCP Python so với FastMCP TypeScript và SDK chính thức, bảng giấy phép từ Task 2 Step 8, phương án đã loại: plugin `openid-connect` của APISIX và cấp quyền theo client, hệ quả).
- [ ] **Step 2:** `docs/guides/mcp-ket-noi.md`: bật/tắt MCP (lệnh chạy đúng như viết), cấp và thu hồi quyền ở màn hình, **thêm connector trong Claude** (địa chỉ, ID `mcp-claude`, bí mật từ `.env`, các bước bấm), ChatGPT (DCR tuỳ chọn, giới hạn đã biết), đoạn cấu hình Traefik cho máy GX10 (D7) và cách khôi phục, các hạn mức, những gì chưa kiểm.
- [ ] **Step 3:** `architecture.md`: dịch vụ `mcp`, luồng token thêm hàng `vnegov-mcp` và hàng «Tài khoản MCP», `/internal/mcp/*`. README: bảng «Giấy phép» và mục tích hợp MCP; `COPYRIGHT.md` một hàng cho mỗi thư viện hay ảnh mới (`fastmcp`, `httpx`, `pytest` nếu dùng, `@playwright/test`, ảnh `python`), giấy phép đọc từ metadata đã quét. CHANGELOG `[Unreleased]` mô tả theo người dùng thấy.
- [ ] **Step 3b:** `uvx --from reuse==5.1.1 reuse lint` xanh. Mọi lệnh trong tài liệu mới chạy thử đúng như viết (trừ phần Claude thật).
- [ ] **Step 4:** Commit `docs: describe the MCP plug-in, ADR 0021 and the connection guide`.

### Task 8: Hoàn thiện, đẩy, PR, triển khai

- [ ] **Step 1:** `cd app && npm test && npm run lint`; `uvx --from reuse==5.1.1 reuse lint`; `./scripts/smoke.sh` (MCP tắt); `./scripts/e2e-mcp.sh`. Tất cả phải xanh, dán kết quả vào PR.
- [ ] **Step 2:** `/simplify` trên các tệp đã đổi, rồi chạy lại Step 1.
- [ ] **Step 3:** `git push -u origin feat/mcp-cam-rut`; `gh pr create` (mô tả: thay đổi gì, vì sao, đã chạy kiểm thử nào, **chưa kiểm**: Claude/ChatGPT thật và cổng 8443). Chờ CI xanh; `gh pr merge --merge`; `git pull --ff-only` trên `main`.
- [ ] **Step 4:** Triển khai từ `main` lên GX10 (`ssh aidt_asus`, thư mục `/home/anhdinh/VNeGOV`): `git pull`, thêm `compose.mcp.yml` vào `COMPOSE_FILE`, đặt `MCP_PUBLIC_URL=https://olp.hutech.online:8443/mcp` trong `.env`, `./scripts/deploy-prod.sh`; sao lưu rồi thêm router Traefik theo D7 vào `olp.yml`, kiểm cú pháp; kiểm `https://olp.hutech.online:8443/mcp` → 401 có `WWW-Authenticate`, PRM, tiếp đó chạy lại luồng cấp, gọi, thu hồi với tài khoản thử rồi xoá tài khoản thử. Không in bí mật.
- [ ] **Step 5:** Báo cáo cuối: những gì đã kiểm, những gì chưa (client thật), các bước tay cho người điều phối.
