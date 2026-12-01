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
# M09 MCP cắm-rút: để AI của đơn vị ngoài hỏi thủ tục, phường, căn cứ

Ngày 2026-11-11. Thuộc M09 (kênh tích hợp «cắm-rút», gắn với «Cổng quản trị và giám sát tác tử AI» của không gian [I] trong đề). Ý tưởng gốc: `idea/12-tang-3-mcp.md` (chỉ có trên máy đội). Các số đo dưới đây lấy từ hai lần thử trên Keycloak 26.0.8 thật (ghi ở mục 8), không phải từ tài liệu.

## 1. Mục tiêu và tiêu chí xong

Một đơn vị bên ngoài (ví dụ một sở, một công ty phần mềm) cắm trợ lý AI của họ (Claude, ChatGPT) vào VNeGov qua giao thức MCP để hỏi thủ tục, phường, căn cứ pháp lý và nhận câu trả lời có trích dẫn. Cán bộ Sở cấp và thu hồi quyền theo từng tài khoản trên một màn hình. Rút ra (tắt MCP) thì phần còn lại của hệ thống không đổi.

Tiêu chí kiểm được:

1. **Cắm vào bằng quyền được cấp.** Client MCP đăng nhập qua OAuth 2.1 (mã uỷ quyền + PKCE) với tài khoản có vai `mcp-khach`, gọi được sáu công cụ chỉ đọc; `hoi_tro_ly` trả câu trả lời kèm trích dẫn đã qua máy kiểm của trợ lý (D10). Không có token, token sai, token không có vai: bị từ chối (401 kèm `WWW-Authenticate` trỏ tới siêu dữ liệu tài nguyên, hoặc 403).
2. **Thu hồi thì mất truy cập.** Cán bộ Sở bấm «Thu hồi»: lệnh gọi kế tiếp bằng **chính access token đã cấp** bị từ chối (401 hoặc 403, mỗi mã kèm đúng tiêu đề `WWW-Authenticate`) trong tối đa 6 giây (D4), và refresh token không còn đổi được token mới (đã đo: `invalid_grant`). *Cập nhật sau khi đo:* thu hồi đủ ba bước cho 401 sau 3,9–4,7 giây, vì đăng xuất làm token `active: false`; 403 chỉ thấy khi vai đã mất mà phiên còn sống.
3. **Tắt thì hệ thống vẫn chạy.** Gỡ `compose.mcp.yml` khỏi `COMPOSE_FILE` (hoặc dừng container `mcp`): `/mcp` trả 503 (*cập nhật sau khi đo:* ngay sau khi container dừng có thể trả 504 trong tối đa khoảng 12 giây, xem D6), mọi việc khác của hệ thống (`/api/*`, `/public/*`, `/data`, `/workflow`, `smoke.sh`) chạy như cũ; `/public/status` ghi MCP «Không bật». Lệnh cài từ sạch trong README không đổi và không dựng MCP.
4. **Nhật ký và giám sát.** Mỗi lệnh gọi công cụ ghi một dòng (tài khoản, đơn vị, công cụ, kết quả, số ms); **không lưu nội dung câu hỏi hay câu trả lời**. Màn hình hiện danh sách quyền, số lệnh gọi 24 giờ của từng tài khoản và 100 dòng gần nhất.
5. **Chặn lạm dụng.** Giới hạn theo tài khoản (không theo IP, vì mọi lượt MCP đi chung một địa chỉ container); lượt `hoi_tro_ly` của MCP chiếm tối đa một khe của hàng đợi LLM và tối đa 5 lượt chờ, nên người dân trên web vẫn được phục vụ khi MCP bị dồn.
6. **Tài liệu và PoF.** ADR 0021, hướng dẫn kết nối, dòng bản quyền của mọi thư viện mới (`COPYRIGHT.md`, README «Giấy phép»), CHANGELOG, và các tệp mới đều có header Apache-2.0.

**Không được nói là đã đạt** cho tới khi người điều phối làm theo hướng dẫn trên tài khoản claude.ai hoặc ChatGPT thật: tiêu chí 1 với đúng hai ứng dụng đó chưa được kiểm trong mã (mục 8). Kiểm tự động dùng một client MCP viết bằng script, đi đủ luồng OAuth có trình duyệt.

## 2. Quyết định thiết kế

| # | Câu hỏi | Quyết định | Vì sao / chi phí nếu sai |
|---|---|---|---|
| D1 | Phần mềm MCP | **FastMCP Python 4.1.8** (`PrefectHQ/fastmcp`, Apache-2.0, đã đọc tệp `LICENSE` gốc), ghim đúng phiên bản và băm, chạy trong container riêng `mcp/` | Đề M09 ghi FastMCP; `idea/12` để ADR chọn giữa FastMCP Python và FastMCP TypeScript. Python có bộ xác minh token và siêu dữ liệu tài nguyên dựng sẵn, và repo đã có container Python (`voice/`). Chi phí: thêm một ngôn ngữ và khoảng 40 gói con; toàn bộ giấy phép phụ thuộc được quét từ metadata đã cài (ADR 0021). Nếu tìm ra gói GPL/AGPL hay không có wheel aarch64 thì quay về SDK chính thức TypeScript v2 (Apache-2.0, chạy trong ảnh Node hiện có) |
| D2 | Ai là máy chủ xác thực, ai chặn token | Keycloak cấp token (OAuth 2.1). **MCP server là máy chủ tài nguyên và là nơi duy nhất quyết định token hợp lệ**: nó trả 401 kèm `WWW-Authenticate: Bearer resource_metadata=…` và phục vụ `/.well-known/oauth-protected-resource/mcp` (RFC 9728). APISIX **không** dùng `openid-connect` cho tuyến này | Claude cần đúng tiêu đề 401 đó để tìm Keycloak; plugin `openid-connect` của APISIX không phát nó. Plugin này còn bỏ qua introspection khi `use_jwks: true`. Chi phí: APISIX không tự từ chối token sai; nó giữ phần biên (D6) |
| D3 | Quyền nằm ở đâu | Vai realm `mcp-khach`, gắn qua nhóm Keycloak `mcp-khach` (nhóm mang vai). **Cấp quyền theo từng tài khoản**; «đơn vị» là nhãn (thuộc tính `donvi` của tài khoản). Client `vnegov-guest` (đã có `manage-users`, `view-users`) làm mọi việc: tạo tài khoản, thêm hoặc bỏ khỏi nhóm, đặt lại mật khẩu, đăng xuất, thu hồi chấp thuận. Đã chạy thật (mục 8) | Không cần quyền Keycloak mới và không cần `view-realm` (client này không đọc được vai realm, nên vai đi theo nhóm như nhóm `khach`). Rủi ro còn lại, đã có từ M03: `manage-users` cho phép gán vai khác; BFF chỉ gửi đúng một tên nhóm cố định `mcp-khach` (không nhận tên nhóm từ người dùng) |
| D4 | Thu hồi có hiệu lực ngay | Mỗi lệnh gọi MCP: (1) kiểm JWT cục bộ bằng JWKS (chữ ký, `iss`, `aud`, `exp`; token rác không bao giờ tới Keycloak), (2) introspection tại Keycloak, kết quả **dương** được nhớ tối đa `MCP_INTROSPECT_TTL_SECONDS` = 5 giây, (3) từ chối nếu `active` sai, thiếu vai `mcp-khach` **trong kết quả introspection** hoặc thiếu scope `mcp`. Thu hồi = rời nhóm → xoá chấp thuận của mọi client → đăng xuất phiên | Đã đo: sau khi rời nhóm `active` vẫn `true` nhưng vai biến mất khỏi kết quả introspection ngay, nên kiểm vai là điều quyết định (không chỉ `active`). Client xin `offline_access` (Claude có làm): đăng xuất **không** giết phiên offline (refresh vẫn trả 200); xoá chấp thuận mới cho `invalid_grant`. Chi phí: mỗi 5 giây một lượt introspection cho mỗi token, và MCP phụ thuộc Keycloak đang chạy |
| D5 | Token và audience | Client scope `mcp` loại **optional** có mapper Audience = `MCP_PUBLIC_URL` (URL công khai của `/mcp`, `aud` phải trùng đúng chuỗi) và scope-mapping tới vai `mcp-khach`; client cho MCP đặt `fullScopeAllowed=false`. *Cập nhật sau khi đo:* scope `mcp` còn mang mapper `mcp-username` (`preferred_username`) và `mcp-roles` (vai realm), vì client tự đăng ký (DCR) chỉ nhận scope mặc định `basic` và token của nó sẽ thiếu hai claim đó. Token access sống 5 phút (mặc định realm, không đổi) | Keycloak 26.0.8 không xử lý tham số `resource` (RFC 8707), nên audience phải đặt bằng mapper. Đã đo: token có `aud` đúng và `realm_access.roles` chỉ gồm `mcp-khach` và `offline_access`. Scope là optional để `aud` của MCP không lọt vào token của `vnegov-web` |
| D6 | Cổng APISIX | Thêm route vào `apisix.yaml`: `/mcp`, và các đường `/.well-known/oauth-protected-resource/mcp`, `/.well-known/oauth-authorization-server/…`, `/.well-known/openid-configuration/…` (dạng chèn đường dẫn của RFC 8414 mà client thử trước). Plugin: `limit-count` (theo IP phía trước, `$remote_addr $http_x_forwarded_for`), `client-control` (thân tối đa 64 KB). Upstream `mcp:3100` có tên miền nên phân giải lúc có yêu cầu; **phải kiểm bằng `smoke.sh` khi MCP tắt** rằng cổng vẫn nạp được cấu hình và `/data` còn chạy. *Cập nhật sau khi đo:* upstream có `pass_host: pass` và thời hạn `connect: 3`, `send: 60`, `read: 90` giây (`hoi_tro_ly` tới 70 giây); `config.yaml` đặt `dns_resolver_valid: 5`. Không có hai thiết lập này, yêu cầu đầu tiên sau khi dừng `mcp` treo 60 giây rồi 504. Có chúng, cửa sổ 504 còn tối đa khoảng 12 giây (5 giây DNS + 4 giây bản cũ cố định của `resty.dns.client` + 3 giây kết nối) rồi 503 ổn định. Siêu dữ liệu máy chủ xác thực dạng chèn do MCP server phục vụ (sao từ Keycloak) | Trên prod, các đường chèn đang 404 (đã đo): client rơi xuống dạng nối đuôi của Keycloak và vẫn chạy, nhưng phục vụ cả ba dạng thì không phụ thuộc client thử thứ tự nào. Chi phí: một bản sao siêu dữ liệu cần làm mới (đọc lại mỗi 10 phút, lỗi thì giữ bản cũ) |
| D7 | Đường vào công khai trên GX10 | Traefik (nằm ngoài repo, `/home/anhdinh/traefik/dynamic/olp.yml`) thêm một router: `Host(olp.hutech.online)` và đường `/mcp` hoặc `/.well-known/{oauth-protected-resource,oauth-authorization-server,openid-configuration}` → `127.0.0.1:9080` (APISIX). Bản chép đoạn cấu hình nằm trong hướng dẫn; khi triển khai sao lưu tệp trước, thêm router, kiểm cú pháp, rồi mới nạp | Hiện mọi đường đều rơi vào router bắt-hết tới `app:8000`, nên không có router này `/mcp` chỉ 404. Chi phí: một tệp ngoài repo cần chép tay; đó là việc hạ tầng của người điều phối nên được ghi rõ ở bước triển khai. Không đường nào khác của APISIX (`/data`, `/workflow`) được mở ra Internet |
| D8 | Cắm-rút | `compose.mcp.yml` thêm dịch vụ `mcp` và đặt `MCP_ENABLED=true` cho `app`; mặc định **không** nằm trong `COMPOSE_FILE`. Bật: thêm tệp vào `COMPOSE_FILE`, chạy `scripts/upgrade-mcp.sh` (cấu hình Keycloak, chạy lại được), `docker compose up -d`. Tắt: bỏ tệp khỏi `COMPOSE_FILE` rồi `docker compose up -d --remove-orphans`. Cấu hình chỉ qua `.env`: `MCP_PUBLIC_URL`, `MCP_CLIENT_SECRET` (do `init-env.sh` sinh), `MCP_CONNECTOR_SECRET` (bí mật client cho Claude), và các giới hạn (D11) | Khớp mẫu `compose.no-voice.yml` và `upgrade-guest.sh`. Chi phí: máy đang chạy phải chạy `upgrade-mcp.sh` một lần; script **được** `deploy-prod.sh` gọi khi MCP bật |
| D9 | Hai client Keycloak của MCP | `vnegov-mcp`: client dịch vụ (client credentials) mà MCP server dùng để (a) hỏi introspection, (b) lấy token gọi BFF; không có vai nào. `mcp-claude`: client bí mật cho người dùng nhập ID và bí mật vào hộp «cài đặt nâng cao» của connector Claude (redirect `https://claude.ai/api/mcp/auth_callback` và `https://claude.com/api/mcp/auth_callback`), `fullScopeAllowed=false`, scope tuỳ chọn `mcp` và `offline_access`. **Đăng ký client động (DCR) cho ChatGPT là tuỳ chọn**, bật bằng `MCP_ALLOW_DCR=true` (mặc định `false`): chính sách Trusted Hosts chỉ nhận redirect của `chatgpt.com`, `claude.ai`, `claude.com`, scope chỉ `mcp`, tối đa 50 client, có màn chấp thuận | Không mở DCR ẩn danh khi không cần. Đã đo: DCR mặc định bị chặn (403, «Host not trusted»). Keycloak 26.0.8 không hỗ trợ Client ID Metadata Document, và hướng dẫn MCP của Keycloak ghi ChatGPT không dùng được Keycloak theo mặc định, nên ChatGPT là mục tiêu phụ, không chặn việc giao |
| D10 | Sáu công cụ chỉ đọc | `tra_phuong`, `tim_thu_tuc`, `xem_thu_tuc`, `tra_dieu_luat`, `kiem_chung_giay`, `hoi_tro_ly`. Năm công cụ đầu bọc tuyến công khai sẵn có (`/public/areas`, `/public/services`, `/id/service/…`, `/id/law/…`, `/public/verify/…`) và trả dữ liệu cùng địa chỉ nguồn `/id/…` để AI ngoài trích dẫn. `hoi_tro_ly` gọi tuyến nội bộ `POST /internal/mcp/ask` dùng đúng đường trả lời của `/public/ask` (địa danh trước, truy xuất, kiểm trích dẫn), nên mọi con số và trích dẫn đã qua máy kiểm. Công cụ chỉ có `readOnlyHint`; **không có công cụ ghi**; không công cụ nào trả dữ liệu cá nhân hay hồ sơ | Ràng buộc sản phẩm của `CONTRIBUTING.md`: AI không quyết định, mọi khẳng định có trích dẫn. Chi phí: AI ngoài tự tổng hợp từ dữ liệu công khai; VNeGov chỉ bảo đảm phần do chính nó trả lời |
| D11 | Chặn lạm dụng | Giới hạn **theo tài khoản** (`sub`) trong MCP server: `MCP_RATE_PER_MIN` = 30 lệnh gọi/phút, riêng `hoi_tro_ly` `MCP_ASK_PER_MIN` = 6/phút; tổng lệnh gọi tới BFF tối đa 50/phút (dưới hạn 60/phút/IP của phần lớn tuyến `/public/*`; riêng `/public/verify/:id` chỉ 30/phút, nên `kiem_chung_giay` vẫn có thể gặp 429 từ BFF, và MCP đổi 429 đó thành câu «Hệ thống đang bận» kèm `Retry-After`). Phía BFF, `hoi_tro_ly` đi qua một cổng riêng (`MCP_LLM_CONCURRENCY` = 1, chờ tối đa 5) rồi mới vào `llmQueue`: MCP chiếm tối đa một khe LLM. Không bao giờ chuyển tiếp `X-Forwarded-For` từ MCP sang BFF (BFF tin mạng `172.16.0.0/12` nên người ngoài sẽ chọn được ô giới hạn của mình) | Hạn trên GX10: `LLM_CONCURRENCY=4`, MCP giữ một. Chi phí: một tài khoản bị chặn khi đạt hạn, nhận lỗi «Hệ thống đang bận» có `Retry-After` |
| D12 | Tuyến mới của BFF | `GET /api/mcp/{status,access,events}` (Sở hoặc Bộ); `POST /api/mcp/access`, `POST /api/mcp/access/:id/{grant,revoke}` (chỉ Sở). `POST /internal/mcp/{events,ask}` chỉ nhận token dịch vụ có `azp = vnegov-mcp` (kiểm bằng JWKS, như `/workflow` kiểm `azp`); mọi đường của BFF đều ra được Internet qua Traefik nên đây là chốt duy nhất. Bảng `api.mcp_events` (migration `013_mcp.sql`, chỉ `app_service` truy cập) | `roles.test.js` được mở rộng để mọi tuyến `/api/mcp/*` phải dùng một trong hai guard (`designerOnly` ghi, `designerAny` đọc). Bộ chỉ xem |
| D13 | Giao diện | Trang `/truy-cap-mcp` (nhóm «Sở và Bộ», vai Sở và Bộ): khung «Kết nối» (địa chỉ, ID client, các bước), bảng quyền (tên, đơn vị, trạng thái, lệnh gọi 24 giờ, lần gọi cuối, nút Cấp lại hoặc Thu hồi), biểu mẫu «Cấp quyền mới» (họ tên, email, đơn vị; mật khẩu tạm hiện **một lần**), nhật ký 100 dòng gần nhất, dải trạng thái «MCP đang chạy / Không bật». Logic nằm trong hàm thuần ở `web/lib/mcpAccess.js` có test (cùng nguyên tắc D9 của M05 Đợt 4). Dùng token, thành phần và lớp CSS hiện có (`tokens.css`, `components.css`); `DESIGN.md` đã bị xoá khỏi `main` nên chỗ nào cần quy tắc thì theo `docs/design/2026-11-10-giao-dien-moi-design.md` | Mật khẩu tạm đặt `temporary: true`: người dùng phải đổi khi đăng nhập lần đầu. Chi phí: thêm một bước ở buổi demo; kịch bản tập sẵn |
| D14 | Nhật ký | MCP server gửi `POST /internal/mcp/events` sau mỗi lệnh gọi công cụ (kể cả bị từ chối vì giới hạn). Gửi theo kiểu «bắn rồi quên», thời hạn 2 giây; BFF ngừng thì MCP vẫn trả lời và chỉ ghi stdout. Cấp, thu hồi do BFF tự ghi. Không có nội dung câu hỏi, câu trả lời hay tham số công cụ trong bảng | Yêu cầu của `idea/12`. Chi phí: nhật ký có thể thiếu dòng khi BFF ngừng; chấp nhận vì đây là giám sát chứ không phải sổ pháp lý |
| D15 | `/public/status` | Thêm dịch vụ `mcp`: «Không bật» khi `MCP_ENABLED` không bật; còn lại hỏi `MCP_URL/healthz` (hạn 2 giây, nhớ 30 giây như các dịch vụ khác) | Cổng ở `/` hiện đúng trạng thái cắm-rút trong buổi demo |

## 3. Luồng

```mermaid
sequenceDiagram
  autonumber
  actor SO as Cán bộ Sở
  actor DV as Đơn vị ngoài (Claude/ChatGPT)
  participant WEB as /truy-cap-mcp
  participant BFF
  participant KC as Keycloak
  participant GW as APISIX
  participant MCP as mcp (FastMCP)
  SO->>WEB: Cấp quyền (họ tên, email, đơn vị)
  WEB->>BFF: POST /api/mcp/access
  BFF->>KC: tạo tài khoản trong nhóm mcp-khach (mật khẩu tạm)
  DV->>GW: POST /mcp (chưa token)
  GW->>MCP: chuyển nguyên Authorization
  MCP-->>DV: 401 + WWW-Authenticate: resource_metadata
  DV->>MCP: GET /.well-known/oauth-protected-resource/mcp
  DV->>KC: đăng nhập OAuth (PKCE, scope mcp)
  DV->>GW: POST /mcp + Bearer
  MCP->>KC: introspection (nhớ 5 giây): active, vai mcp-khach, scope mcp
  MCP->>BFF: GET /public/… hoặc POST /internal/mcp/ask (token vnegov-mcp)
  MCP-->>DV: kết quả có trích dẫn
  MCP-)BFF: POST /internal/mcp/events (tài khoản, công cụ, ok, ms)
  SO->>WEB: Thu hồi
  WEB->>BFF: POST /api/mcp/access/:id/revoke
  BFF->>KC: rời nhóm, xoá chấp thuận, đăng xuất phiên
  DV->>MCP: lệnh gọi kế tiếp
  MCP-->>DV: 401 (phiên đã đăng xuất) hoặc 403 (vai mất khỏi introspection) trong tối đa 6 giây
```

## 4. Thay đổi theo thành phần

- **`mcp/` (mới, Python):** `server.py` (FastMCP, HTTP không trạng thái, `/healthz`, siêu dữ liệu máy chủ xác thực), `auth.py` (bộ xác minh: JWKS rồi introspection có nhớ, kiểm `aud`, vai, scope), `tools.py` (sáu công cụ), `bff.py` (gọi BFF bằng token `vnegov-mcp`, hạn mức tổng), `limits.py` (giới hạn theo tài khoản), `events.py`, `tests/`, `Dockerfile` (chạy test trong giai đoạn build như `app/Dockerfile`), `requirements.txt` ghim phiên bản và băm.
- **BFF (`app/server`):** `routes/mcp.js`, `mcpAccess.js` (Keycloak: tạo tài khoản, nhóm, thu hồi; mẫu `guests.js`), `mcpEvents.js`, `verifyClient` trong `platform.js`, cổng LLM của MCP trong `llmQueue.js`, `status.js` thêm `mcp`, tách hàm trả lời của `/public/ask` để dùng chung, `index.js` đăng ký tuyến, `app/sql/013_mcp.sql`.
- **Web:** `app/web/app/(main)/truy-cap-mcp/page.js`, `web/lib/mcpAccess.js` (+test), `nav.js` thêm một mục.
- **Hạ tầng:** `compose.mcp.yml`, `platform/apisix/apisix.yaml`, `scripts/upgrade-mcp.sh`, `scripts/init-env.sh`, `scripts/deploy-prod.sh`, `.env.example`, `scripts/smoke.sh` (kiểm khi MCP tắt).
- **Kiểm thử:** `e2e/` (Playwright, gói riêng, không vào ảnh `app`), `scripts/e2e-mcp.sh`.
- **Tài liệu:** `docs/adr/0021-mcp-cam-rut.md`, `docs/guides/mcp-ket-noi.md`, `docs/architecture.md` (dịch vụ mới, thêm một hàng danh tính `vnegov-mcp` vào bảng luồng token), README, `COPYRIGHT.md`, CHANGELOG.

## 5. Không làm (non-goals)

- Không có công cụ ghi, không đọc hồ sơ hay dữ liệu cá nhân, không đọc `api.requests`, `api.documents`.
- Không cấp quyền theo đơn vị (nhiều tài khoản một lần); không thêm vai Keycloak mới cho Bộ.
- Không lưu câu hỏi hay câu trả lời; không xuất nhật ký ra ngoài.
- Không sửa Keycloak, Traefik hay APISIX trên máy khác ngoài các tệp đã nêu; không mở Admin API của APISIX.
- Anti-goal: MCP **không bao giờ** được làm hỏng hệ thống khi lỗi. Nó không giữ khoá nào của hệ thống, không có thông tin xác thực nào ngoài `vnegov-mcp` (không vai).

## 6. Giới hạn đã biết

- Nhật ký tăng không giới hạn theo thời gian (đã chặn bằng giới hạn theo tài khoản); chưa có dọn nền. Đánh dấu `shortcut:` ở nơi ghi.
- Hạn mức 50 lệnh/phút tới BFF dùng chung cho mọi tài khoản MCP (vì `/public/*` giới hạn theo IP của container).
- Introspection thêm một lượt gọi Keycloak mỗi 5 giây cho mỗi token; Keycloak ngừng thì MCP từ chối mọi lệnh (đóng khi lỗi).
- Claude có chấp nhận cổng `8443`, và ChatGPT có đăng ký được qua DCR với Keycloak 26.0.8 hay không: **chưa kiểm**; hướng dẫn nêu bước thử và cách quay về.

## 7. Cách kiểm

Test đơn vị (`node --test`, `pytest` trong giai đoạn build ảnh `mcp`); `reuse lint`; `npm run lint`; e2e Playwright trên stack cục bộ (dựng `compose.mcp.yml`, không LLM): cấp quyền ở giao diện, OAuth có trình duyệt, gọi công cụ, thu hồi và thấy bị từ chối, refresh thất bại, tắt MCP rồi `smoke.sh` vẫn xanh. Sau khi triển khai: lặp lại luồng trên `https://olp.hutech.online:8443` bằng tài khoản thử, rồi xoá tài khoản thử.

## 8. Bằng chứng đo (Keycloak 26.0.8, tệp chạy thật, 2026-11-11)

| Thử | Kết quả |
|---|---|
| Introspection sau khi gỡ vai (client có toàn bộ scope) | `active: true`, vai biến mất khỏi kết quả ngay |
| Vô hiệu hoá tài khoản; đăng xuất phiên online | `active: false` |
| Client MCP (`fullScopeAllowed=false`, scope `mcp`) | `aud` = URL MCP; `realm_access.roles` = `mcp-khach`, `offline_access` |
| Rời nhóm: introspection / refresh | thiếu vai ngay / refresh vẫn 200 |
| Đăng xuất với token offline | introspection vẫn `active: true`; refresh vẫn 200 |
| `DELETE users/{id}/consents/{client}` | refresh trả 400 `invalid_grant` («Offline user session not found») |
| `vnegov-guest` tạo tài khoản vào nhóm, thêm/bỏ nhóm, đặt mật khẩu, đăng xuất, liệt kê thành viên, đọc/xoá chấp thuận | đều 2xx; đọc vai realm: 403 (như dự kiến) |
| DCR ẩn danh, chính sách mặc định | 403 «Host not trusted» |
| Prod: `/mcp`, `/.well-known/oauth-*` dạng chèn | 404 (chưa có router) |

Còn phải kiểm khi dựng: introspection nhận token có `iss` công khai khi gọi vào `keycloak:8080` nội bộ; cú pháp thật của FastMCP 4.1.8 cho bộ xác minh tự viết; DCR có áp bằng `kcadm` đúng như đã tả.
