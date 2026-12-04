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
# ADR 0021: Cổng MCP cắm-rút cho AI của đơn vị ngoài

Trạng thái: chấp nhận, bị thay một phần bởi [ADR 0045](0045-mcp-can-bo-hai-muc-quyen.md) (công cụ ghi qua bản nháp, hai mức quyền, DCR mặc định bật)

## Bối cảnh

M09 cho một đơn vị bên ngoài (một sở, một công ty phần mềm) cắm trợ lý AI của họ (Claude, ChatGPT) vào VNeGov qua giao thức MCP để hỏi thủ tục, phường, căn cứ pháp lý và nhận câu trả lời có trích dẫn. Cán bộ Sở cấp và thu hồi quyền theo từng tài khoản trên một màn hình; rút MCP ra thì phần còn lại của hệ thống không đổi. Ba điều phải giữ: AI ngoài chỉ đọc dữ liệu công khai (không công cụ ghi, không dữ liệu cá nhân, không hồ sơ); thu hồi có hiệu lực trong vài giây với **chính token đã cấp**; MCP lỗi hay tắt thì không làm hỏng việc của người dân.

Client MCP (Claude, ChatGPT) tìm máy chủ xác thực theo đặc tả uỷ quyền của MCP: gọi `/mcp` không token, nhận 401 kèm `WWW-Authenticate: Bearer resource_metadata=…`, đọc siêu dữ liệu tài nguyên (RFC 9728), rồi siêu dữ liệu máy chủ xác thực (RFC 8414), rồi đăng nhập OAuth 2.1 (mã uỷ quyền + PKCE). Máy chủ xác thực của VNeGov là Keycloak 26.0.8.

Hướng dẫn bật, tắt và kết nối: [docs/guides/mcp-ket-noi.md](../guides/mcp-ket-noi.md).

## Quyết định

- **Phần mềm MCP: FastMCP Python 4.1.8** (`PrefectHQ/fastmcp`, Apache-2.0), ghim đúng phiên bản và băm `sha256` trong `services/mcp/requirements.txt` (62 gói, cài bằng `pip install --require-hashes`), chạy trong container riêng `services/mcp/` trên ảnh `python:3.12.14-slim-bookworm` (cùng thẻ với `services/voice/`), bằng người dùng không phải root; test `pytest` chạy trong giai đoạn build ảnh. FastMCP 4.1.8 có sẵn bộ xác minh JWT bằng JWKS, lớp `RemoteAuthProvider` phát 401/403 đúng tiêu đề và phục vụ siêu dữ liệu tài nguyên, và chặn Host lạ (chống DNS rebinding). Thư viện HTTP nó dùng là `httpx2` 2.16.0.
- **MCP server là máy chủ tài nguyên, APISIX chỉ là cổng biên.** Chỉ dịch vụ `mcp` quyết định một token có hợp lệ hay không: nó trả 401 kèm `WWW-Authenticate: Bearer scope="mcp", resource_metadata="…/.well-known/oauth-protected-resource/mcp"`, phục vụ siêu dữ liệu tài nguyên và một bản sao siêu dữ liệu máy chủ xác thực của Keycloak ở dạng chèn đường dẫn (`/.well-known/oauth-authorization-server/realms/vnegov`, `/.well-known/openid-configuration/realms/vnegov`; đọc lại mỗi 10 phút, lỗi thì giữ bản cũ, địa chỉ nội bộ được viết lại thành địa chỉ công khai). APISIX có một route `mcp` (`/mcp` và ba đường `/.well-known/…`) với `limit-count` 120 lượt mỗi 60 giây theo địa chỉ phía trước, `client-control` thân tối đa 64 KB, chuyển nguyên `Authorization` và `Host` (`pass_host: pass`), thời hạn kết nối 3 giây, đọc 90 giây (`hoi_tro_ly` có thể mất tới 70 giây). Lý do: plugin `openid-connect` của APISIX không phát tiêu đề `WWW-Authenticate` mà client MCP cần để tìm Keycloak, và bỏ qua introspection khi `use_jwks: true`, nên không kiểm được việc thu hồi.
- **Quyền theo từng tài khoản, gắn bằng nhóm, quản lý bằng client `vnegov-guest`.** Vai realm `mcp-khach` đi theo nhóm Keycloak `mcp-khach`. Cán bộ Sở tạo tài khoản ở `/truy-cap-mcp` (họ tên, email, đơn vị; mật khẩu tạm `temporary: true` chỉ hiện một lần); «đơn vị» là thuộc tính `donvi`, tài khoản mang `mcp_account=true`, và BFF từ chối cấp hay thu hồi tài khoản không có thuộc tính này. BFF dùng client `vnegov-guest` đã có (`manage-users`, `view-users`, từ M03) nên không cần quyền Keycloak mới; tên nhóm là hằng trong mã, không nhận từ người dùng.
- **Kiểm token ở mỗi lệnh gọi, theo thứ tự:** (1) JWT cục bộ bằng JWKS (chữ ký, `iss` công khai, `aud` đúng chuỗi `MCP_PUBLIC_URL`, `exp`), nên token rác không bao giờ tới Keycloak; (2) introspection tại `keycloak:8080` bằng client `vnegov-mcp`, kết quả dương nhớ `MCP_INTROSPECT_TTL_SECONDS` = 5 giây (khoá nhớ là SHA-256 của token, không lưu token), kết quả `active: false` nhớ 2 giây; (3) **vai `mcp-khach` và scope `mcp` đọc từ kết quả introspection**, không từ JWT. Thiếu vai hoặc scope: 403 `insufficient_scope`; `active: false`: 401 `invalid_token`; Keycloak không trả lời: 503 `temporarily_unavailable` kèm `Retry-After: 5` (đóng khi lỗi, và client không xoá token rồi đăng nhập lại liên tục). FastMCP có `IntrospectionTokenVerifier` dựng sẵn nhưng không dùng: nó lấy token thô làm khoá nhớ và trả 401 khi Keycloak ngừng.
- **Thu hồi = rời nhóm, xoá chấp thuận, đăng xuất.** BFF gọi lần lượt `DELETE users/{id}/groups/{gid}`, `DELETE users/{id}/consents/{clientId}` cho mọi chấp thuận, rồi `POST users/{id}/logout`. Rời nhóm làm vai biến mất khỏi introspection ngay; xoá chấp thuận là bước duy nhất giết phiên offline (`offline_access`), vì đăng xuất không giết phiên offline.
- **Token và audience:** client scope `mcp` (loại optional, để audience của MCP không lọt vào token của `vnegov-web`) mang ba mapper: `mcp-audience` (Audience = `MCP_PUBLIC_URL`, vì Keycloak 26.0.8 không xử lý tham số `resource` của RFC 8707), `mcp-username` (`preferred_username`) và `mcp-roles` (vai realm), cộng scope-mapping tới vai `mcp-khach`. Hai mapper sau cần cho client tự đăng ký: client đó chỉ nhận scope mặc định `basic`, nên thiếu chúng thì token không có `preferred_username` và `realm_access`. Client `mcp-claude` (bí mật, chỉ mã uỷ quyền, PKCE S256 bắt buộc, `fullScopeAllowed=false`, redirect `https://claude.ai/api/mcp/auth_callback` và `https://claude.com/api/mcp/auth_callback`, scope tuỳ chọn `mcp` và `offline_access`) dùng cho mục «Use your own OAuth client» của connector Claude. Client `vnegov-mcp` chỉ có service account (client credentials), không vai nào; `scripts/upgrade-mcp.sh` thoát lỗi nếu service account của nó mang vai khác.
- **Đăng ký client động (DCR) là tuỳ chọn**; khi viết ADR này nó tắt mặc định và bật bằng `MCP_ALLOW_DCR=true` (từ [ADR 0045](0045-mcp-can-bo-hai-muc-quyen.md) mặc định là `true`, `MCP_ALLOW_DCR=false` đóng lại): `upgrade-mcp.sh` sửa các chính sách ẩn danh có sẵn (Trusted Hosts chỉ `chatgpt.com`, `claude.ai`, `claude.com`; scope cho phép chỉ `mcp`; tối đa 50 client) và trả về mặc định của Keycloak khi biến về `false`.
- **Bật tắt bằng `compose.mcp.yml`**, không nằm trong `COMPOSE_FILE` mặc định: lệnh cài từ sạch của README không dựng MCP. BFF thêm tuyến `/api/mcp/*` (Sở ghi, Bộ đọc), `/internal/mcp/{events,ask}` (chỉ token có `azp = vnegov-mcp`), bảng nhật ký `api.mcp_events` không có cột nội dung, một cổng LLM riêng (`MCP_LLM_CONCURRENCY` = 1, chờ tối đa `MCP_LLM_MAX_WAITING` = 5) và dịch vụ `mcp` ở `/public/status`.

### Giấy phép phụ thuộc của `services/mcp/`

Quét từ metadata đã cài trong ảnh; bảng từng gói và cách quét lại ở [services/mcp/LICENSES-DEPENDENCIES.md](../../services/mcp/LICENSES-DEPENDENCIES.md). 62 gói chạy, không có gói GPL, AGPL hay giấy phép ngoài danh sách OSI; mọi gói native có wheel aarch64 (đã thử bằng `pip download --platform manylinux2014_aarch64 --only-binary=:all:`).

| Giấy phép | Số gói | Gói |
|---|---|---|
| MIT | 30 | annotated-types, anyio, attrs, beartype, cachetools, docstring-parser, exceptiongroup, h11, jsonref, jsonschema, jsonschema-specifications, markdown-it-py, mcp, mcp-types, mdurl, openapi-pydantic, platformdirs, pydantic, pydantic-core, pydantic-settings, pyjwt, pyyaml, referencing, rich, rich-rst, rpds-py, truststore, typing-inspection, uncalled-for, watchfiles |
| BSD-3-Clause | 13 | authlib, click, httpcore2, httpx2, idna, joserfc, pycparser, pyperclip (metadata chỉ ghi «BSD», đọc từ `LICENSE.txt`), python-dotenv, sse-starlette, starlette, uvicorn, websockets |
| Apache-2.0 | 10 | aiofile, caio, cyclopts, fastmcp, fastmcp-slim, jsonschema-path, opentelemetry-api, pathable, py-key-value-aio, python-multipart |
| ISC | 2 | dnspython, griffelib |
| Apache-2.0 OR BSD-3-Clause | 1 | cryptography |
| Apache-2.0 OR BSD-2-Clause | 1 | packaging |
| BSD-2-Clause | 1 | pygments |
| MIT-0 | 1 | cffi |
| PSF-2.0 | 1 | typing-extensions |
| **MPL-2.0** | 1 | **certifi**: copyleft yếu theo từng tệp, tương thích Apache-2.0 khi dùng nguyên gói; VNeGov không sửa gói |
| **Unlicense** | 1 | **email-validator**: đưa vào miền công cộng, OSI đã duyệt |

Chỉ dùng khi build ảnh để chạy test (không có trong ảnh chạy): pytest 9.2.0, pluggy 1.7.0, iniconfig 2.3.1 (MIT).

## Hệ quả

- Thêm một ngôn ngữ (Python) và 62 gói cho dịch vụ `mcp`. Cập nhật phụ thuộc theo `services/mcp/LICENSES-DEPENDENCIES.md`: sinh lại khoá có băm, quét lại giấy phép, sửa `COPYRIGHT.md` và README.
- Mỗi token tốn một lượt introspection tới Keycloak mỗi 5 giây; Keycloak ngừng thì MCP từ chối mọi lệnh gọi (503). Trước lần đọc JWKS thành công đầu tiên, Keycloak ngừng cho 401 thay vì 503.
- Máy đang chạy phải chạy `scripts/upgrade-mcp.sh` khi bật; `scripts/deploy-prod.sh` tự chạy nó khi `COMPOSE_FILE` có `compose.mcp.yml`. Đổi `MCP_PUBLIC_URL` phải chạy lại script (audience nằm trong mapper).
- Giới hạn chặn lạm dụng nằm trong MCP server, theo tài khoản (`sub`, thiếu thì `preferred_username`): 30 lệnh mỗi phút, `hoi_tro_ly` 6 mỗi phút, tổng 50 lệnh mỗi phút tới BFF cho mọi tài khoản. `tools/list` không bị giới hạn theo tài khoản (chỉ giới hạn theo địa chỉ của APISIX).
- Khi reverse proxy đặt trước đưa mọi đường của BFF ra Internet bằng một router bắt-hết, `/internal/mcp/*` cũng ra được; chốt duy nhất là BFF kiểm `azp = vnegov-mcp` bằng JWKS. `/mcp` cần một router riêng tới APISIX (ngoài repo; hướng dẫn có đoạn mẫu).
- Câu hỏi qua `hoi_tro_ly` (`/internal/mcp/ask`) không được lưu và không chuyển cán bộ: khi trợ lý không trả lời được, công cụ vẫn trả loại `referred` nhưng với câu «Tôi chưa có căn cứ để trả lời câu hỏi này.» thay cho `REFERRAL` của web (câu đó nói đã chuyển cán bộ, với MCP thì không đúng), và BFF không ghi vào `referred_questions`, vì sau câu hỏi không có người dân nào để cán bộ liên hệ lại.
- Nhật ký `api.mcp_events` tăng không giới hạn (chưa có dọn nền) và có thể thiếu dòng khi BFF ngừng (gửi kiểu «bắn rồi quên», hạn 2 giây).
- Claude dùng client cố định `mcp-claude`. ChatGPT phụ thuộc DCR, và Keycloak 26.0.8 không hỗ trợ Client ID Metadata Document, nên ChatGPT là mục tiêu phụ.

## Bằng chứng đo

Trên Keycloak 26.0.8 thật (stack cục bộ dựng với `compose.mcp.yml`, và một Keycloak thử riêng), 2026-11-11:

| Thử | Kết quả |
|---|---|
| Rời nhóm `mcp-khach` | introspection vẫn `active: true` nhưng vai biến mất ngay; refresh vẫn 200 |
| Đăng xuất phiên khi token là offline | introspection vẫn `active: true`; refresh vẫn 200 (phiên offline sống sót) |
| `DELETE users/{id}/consents/{client}` | refresh trả 400 `invalid_grant` («Offline user session not found») |
| Chỉ rời nhóm, cùng access token gọi lại mỗi 0,25 giây | bị từ chối sau 5,06 giây: 403 `insufficient_scope` |
| Thu hồi đủ ba bước ở `/truy-cap-mcp` (e2e, mỗi lần chạy) | cùng access token bị từ chối sau 3,9–4,7 giây với **401** (đăng xuất làm token `active: false`); refresh 400 `invalid_grant` |
| Token của `mcp-claude` | `iss` công khai, `aud` = `MCP_PUBLIC_URL`, `azp = mcp-claude`, vai chỉ `mcp-khach` và `offline_access`; thiếu PKCE: `invalid_request` |
| Client tự đăng ký với `scope: "mcp"` | chỉ nhận scope mặc định `basic`; có mapper `mcp-username`, `mcp-roles` thì token có `preferred_username` và vai `mcp-khach`, `tools/list` trả sáu công cụ |
| DCR đóng (mặc định lúc đó) / với `MCP_ALLOW_DCR=true` | 403 «Host not trusted» / redirect `chatgpt.com` 201, `https://evil.example/cb` 403 |
| 80 token sai (rác, sai chữ ký, thiếu audience) | 80 × 401, 0 lượt introspection |
| Host `evil.example` qua cổng; thân 70 KB; 125 lượt liên tiếp | 421; 413; 117 × 401 và 8 × 429 |
| Introspection ở `keycloak:8080` với token mang `iss` công khai | `active: true` |
| `docker compose stop mcp`, gọi `/mcp` mỗi giây | 504 (mỗi lần chờ 3 giây) trong tối đa khoảng 12 giây, rồi 503 ổn định; `/api/*`, `/public/*`, `/data` vẫn trả lời và `smoke.sh` xanh |

Cửa sổ 504 khi rút: Docker ngừng phân giải tên `mcp` trong 0,6 giây, nhưng APISIX 3.11 giữ bản ghi DNS `dns_resolver_valid` = 5 giây (`platform/apisix/config.yaml`) cộng 4 giây bản cũ (`staleTtl` cố định trong `resty.dns.client`, không có cấu hình), và một yêu cầu trong cửa sổ đó chờ hết thời hạn kết nối 3 giây: tối đa 5 + 4 + 3 = 12 giây. Không có hai thiết lập này thì yêu cầu đầu tiên sau khi rút treo 60 giây rồi 504.

Chưa kiểm: Claude và ChatGPT thật; Claude có chấp nhận địa chỉ có cổng khác 443 không; `hoi_tro_ly` với LLM thật qua cổng (stack thử không có mô hình, công cụ trả lỗi «VNeGov trả lỗi, vui lòng thử lại sau.» đúng thiết kế).

## Phương án đã cân nhắc

- **FastMCP TypeScript** (chạy trong ảnh Node của BFF): không thêm ngôn ngữ. Không chọn vì phần xác thực của bản Python (JWKS, `RemoteAuthProvider`, siêu dữ liệu tài nguyên, chặn Host) đã được đọc tận mã nguồn 4.1.8 và chạy thử với Keycloak thật, còn bản TypeScript chưa được đánh giá tới mức đó; repo cũng đã có container Python (`services/voice/`). Đề M09 ghi FastMCP; bản Python là bản gốc của dự án.
- **SDK chính thức TypeScript v2**: phương án dự phòng nếu bản Python có gói GPL/AGPL hoặc thiếu wheel aarch64. Quét giấy phép và kiểm aarch64 đều đạt nên không cần tới nó.
- **Plugin `openid-connect` của APISIX chặn token ở cổng**: một nơi cấu hình, nhưng không phát `WWW-Authenticate: Bearer resource_metadata=…` (client MCP không tìm được Keycloak) và bỏ qua introspection khi dùng JWKS, nên thu hồi không có hiệu lực trước khi token hết hạn (5 phút).
- **Cấp quyền theo client** (mỗi đơn vị một client Keycloak có bí mật riêng): thu hồi bằng xoá client, nhưng BFF cần quyền `manage-clients`, lệnh gọi không gắn được với người cụ thể, và mỗi connector Claude chỉ nhận một cặp ID và bí mật. Quyền theo tài khoản cho nhật ký theo người và dùng lại client `vnegov-guest`.
- **Chỉ kiểm `active` của introspection** (không kiểm vai): đã đo, rời nhóm không làm `active` thành `false`, nên token còn dùng được tới khi hết hạn.
- **Chỉ đăng xuất khi thu hồi** (không xoá chấp thuận): đã đo, phiên offline sống sót và refresh token vẫn đổi được token mới.
- **Mở DCR mặc định cho ChatGPT**: tiện, nhưng mở đăng ký client ẩn danh trên Keycloak của hệ thống trong khi đa số triển khai không cần; để tuỳ chọn có giới hạn. (ADR 0045 đảo quyết định này vì Claude không còn nhận ID và bí mật client.)
