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
# Kết nối AI của đơn vị ngoài qua MCP

VNeGov có một máy chủ MCP chỉ đọc (dịch vụ `mcp`, [ADR 0021](../adr/0021-mcp-cam-rut.md)) để trợ lý AI của một đơn vị bên ngoài (Claude, ChatGPT) tra phường, tìm và xem thủ tục, đọc điều luật và hỏi trợ lý của VNeGov, kèm địa chỉ nguồn `/id/…` để trích dẫn. Năm công cụ: `tra_phuong`, `tim_thu_tuc`, `xem_thu_tuc`, `tra_dieu_luat`, `hoi_tro_ly`. Không có công cụ ghi, không công cụ nào trả hồ sơ hay dữ liệu cá nhân.

MCP **tắt theo mặc định**: lệnh cài trong README không dựng nó. Mọi lệnh dưới đây chạy từ gốc kho mã, trên máy đã có stack chạy bằng `.env`.

## 1. Bật MCP

1. Thêm `compose.mcp.yml` vào cuối `COMPOSE_FILE` trong `.env` (sửa tay, hoặc chạy lệnh dưới):

   ```bash
   sed -i '/^COMPOSE_FILE=/s/$/:compose.mcp.yml/' .env
   ```

2. Đặt `MCP_PUBLIC_URL` trong `.env` nếu client gọi MCP qua một địa chỉ khác `http://localhost:9080/mcp` (xem mục 2). Địa chỉ này phải **đúng từng ký tự** như client gọi, vì token mang nó làm audience.
3. Sinh hai bí mật còn thiếu, dựng dịch vụ `mcp`, cấu hình Keycloak, rồi kiểm:

   ```bash
   ./scripts/init-env.sh
   docker compose up -d
   ./scripts/upgrade-mcp.sh
   ./scripts/smoke.sh
   ```

   `init-env.sh` chỉ thêm `MCP_CLIENT_SECRET` và `MCP_CONNECTOR_SECRET` khi chưa có, không đổi giá trị cũ. `upgrade-mcp.sh` cần Keycloak đang chạy; nó tạo vai và nhóm `mcp-khach`, client scope `mcp` (mapper audience, tên đăng nhập và vai), client `vnegov-mcp` và `mcp-claude`, và đặt lại các thiết lập đó nếu bị sửa tay. Chạy lại bao nhiêu lần cũng được; lần không có gì đổi nó in `MCP access already set up`. `smoke.sh` có hai dòng `ok   mcp: /mcp without token is rejected by the MCP server` và `ok   mcp: the 401 names the resource metadata`.

Trang `/` ghi «Cổng MCP cho AI ngoài» là «Đang chạy». `scripts/deploy-prod.sh` tự chạy `upgrade-mcp.sh` khi `COMPOSE_FILE` có `compose.mcp.yml`.

## 2. Biến trong `.env`

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `MCP_PUBLIC_URL` | `http://localhost:${GATEWAY_PORT}/mcp` | Địa chỉ công khai của `/mcp` đúng như client gọi; là audience của token. Đổi xong chạy lại `./scripts/upgrade-mcp.sh` và `docker compose up -d` |
| `MCP_CLIENT_SECRET` | `init-env.sh` sinh | Bí mật của client `vnegov-mcp` (danh tính của chính dịch vụ `mcp`: introspection và gọi BFF). Bắt buộc khi MCP bật |
| `MCP_CONNECTOR_SECRET` | `init-env.sh` sinh | Bí mật của client `mcp-claude`, nhập vào connector của Claude (mục 4). Không gửi qua kênh công khai |
| `MCP_ALLOW_DCR` | `false` | `true` mở đăng ký client động cho ChatGPT (mục 5); `upgrade-mcp.sh` áp dụng, về `false` thì đóng lại |
| `MCP_INTROSPECT_TTL_SECONDS` | `5` | Số giây nhớ một kết quả introspection dương: thời gian tối đa một tài khoản đã thu hồi còn gọi được |
| `MCP_RATE_PER_MIN` | `30` | Lệnh gọi mỗi phút của một tài khoản |
| `MCP_ASK_PER_MIN` | `6` | Lệnh `hoi_tro_ly` mỗi phút của một tài khoản (tính cả vào hạn trên) |
| `MCP_BFF_PER_MIN` | `50` | Tổng lệnh gọi mỗi phút từ mọi tài khoản tới BFF (dưới hạn 60 mỗi phút mỗi IP của `/public/*`) |
| `MCP_LLM_CONCURRENCY` | `1` | Số câu `hoi_tro_ly` BFF trả lời cùng lúc: MCP chiếm tối đa chừng ấy khe của hàng LLM |
| `MCP_LLM_MAX_WAITING` | `5` | Số câu `hoi_tro_ly` được chờ; quá thì «Hệ thống đang bận» |

Dịch vụ `mcp` còn đọc `KEYCLOAK_PUBLIC_URL` (issuer công khai của token) và `PUBLIC_URL` (gốc các địa chỉ `/id/…` trả cho AI). Client MCP thật đăng nhập ở `KEYCLOAK_PUBLIC_URL`, nên địa chỉ đó phải mở được từ Internet. `MCP_ENABLED` và `MCP_URL` do `compose.mcp.yml` đặt, không đặt trong `.env`.

## 3. Cấp và thu hồi quyền

Đăng nhập bằng tài khoản Lãnh đạo Sở (`lanhdao.so`), mở **Truy cập AI** (`/truy-cap-mcp`). Chuyên viên Sở (`chuyenvien.an`, `chuyenvien.binh`) không mở được trang này và API từ chối họ: mọi tuyến `/api/mcp/*` chỉ dành cho vai `lanh-dao-so`.

- **Kết nối**: địa chỉ máy chủ MCP, ID client và các bước cho đơn vị.
- **Cấp quyền mới**: nhập Họ tên, Email (tối đa 96 ký tự), Đơn vị, bấm **Cấp quyền**. Hệ thống tạo tài khoản `mcp.<email>` trong nhóm `mcp-khach` và hiện mật khẩu tạm **một lần** («Chỉ hiện một lần»). Bấm **Sao chép**, gửi cho người dùng qua kênh riêng, rồi bấm **Đã lưu, ẩn đi**; sau đó không xem lại được. Người dùng phải đổi mật khẩu ở lần đăng nhập đầu. Lần đăng nhập đầu chỉ hỏi đổi mật khẩu tạm: hệ thống đã ghi sẵn họ (từ đầu của Họ tên) và tên, nên Keycloak không hỏi thêm thông tin tài khoản.
- **Quyền đã cấp**: mỗi tài khoản một dòng với đơn vị, trạng thái («Đang cấp», «Đã thu hồi»), số lệnh gọi 24 giờ và lần gọi cuối. **Thu hồi** (xác nhận ở hộp «Thu hồi quyền») bỏ tài khoản khỏi nhóm, xoá chấp thuận của mọi client và đăng xuất mọi phiên: token đang dùng bị từ chối trong vài giây (đo được 3,9–4,7 giây) và refresh token không đổi được token mới. **Cấp lại** đưa tài khoản về nhóm; người dùng đăng nhập lại là gọi được.
- **Nhật ký gần nhất**: 100 dòng (gọi công cụ, tạo, cấp lại, thu hồi), có tài khoản, công cụ, kết quả và số ms. Không lưu câu hỏi, câu trả lời hay tham số công cụ.

## 4. Thêm connector trong Claude

Theo [hướng dẫn custom connector của Claude](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp) (đọc ngày 2026-11-11; giao diện có thể đổi):

1. **Customize, Connectors**, bấm **+ Add**, chọn **Add custom connector**.
2. Đặt tên (ví dụ «VNeGov»), nhập địa chỉ máy chủ là giá trị `MCP_PUBLIC_URL`, bấm **Continue**.
3. Ở **OAuth client** chọn **Use your own OAuth client**, nhập ID client `mcp-claude` và bí mật là giá trị `MCP_CONNECTOR_SECRET` trong `.env` của máy chủ (người quản trị máy chủ gửi riêng cho đơn vị). Bấm **Add**. Tên chính xác của hai ô ID và bí mật chưa được đối chiếu với giao diện thật.
4. Đăng nhập bằng tài khoản được cấp ở mục 3; lần đầu Keycloak bắt đổi mật khẩu tạm.
5. Trong một cuộc trò chuyện, bấm **+**, **Connectors** và bật VNeGov.

Client `mcp-claude` chỉ nhận hai địa chỉ quay về `https://claude.ai/api/mcp/auth_callback` và `https://claude.com/api/mcp/auth_callback`, bắt buộc PKCE S256. Hai lựa chọn khác ở bước 3: **Register automatically** cần `MCP_ALLOW_DCR=true` (mục 5); **Use Claude's published identity** nhiều khả năng cần Client ID Metadata Document mà Keycloak 26.0.8 chưa hỗ trợ (suy luận, chưa thử).

Claude gọi máy chủ từ Internet, nên `MCP_PUBLIC_URL` và `KEYCLOAK_PUBLIC_URL` phải là địa chỉ HTTPS công khai; `localhost` chỉ dùng để thử bằng script (`./scripts/e2e-mcp.sh`).

## 5. ChatGPT (tuỳ chọn)

ChatGPT thêm máy chủ MCP ở chế độ nhà phát triển: chọn thêm máy chủ MCP tuỳ chỉnh, nhập địa chỉ `MCP_PUBLIC_URL` (HTTPS công khai, có đường `/mcp`), chọn xác thực OAuth ([tài liệu của OpenAI](https://developers.openai.com/apps-sdk/deploy/connect-chatgpt), đọc ngày 2026-11-11; tên các mục thay đổi theo thời gian). ChatGPT tự đăng ký client, nên phải mở đăng ký client động trước:

```bash
echo 'MCP_ALLOW_DCR=true' >> .env
./scripts/upgrade-mcp.sh
```

Script in ba dòng: chỉ nhận địa chỉ quay về ở `chatgpt.com`, `claude.ai`, `claude.com`; client tự đăng ký chỉ xin được scope `mcp`; tối đa 50 client. Người dùng thấy màn chấp thuận của Keycloak ở lần đăng nhập đầu. Đóng lại: đổi dòng đó thành `MCP_ALLOW_DCR=false` rồi chạy lại `./scripts/upgrade-mcp.sh` (in `keycloak: anonymous registration trusts no host again`).

Đóng đăng ký không xoá các client đã tự đăng ký: chúng vẫn đăng nhập được cho tới khi bị xoá. Liệt kê các client có địa chỉ quay về ở `chatgpt.com`, `claude.ai`, `claude.com` (trừ `mcp-claude`), xem lại danh sách, rồi xoá từng client theo `id` (thay `<id>`):

```bash
set -a; . ./.env; set +a
docker compose exec -T -e KEYCLOAK_ADMIN_PASSWORD keycloak sh -c '/opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:8080 --realm master --user admin --password "$KEYCLOAK_ADMIN_PASSWORD" >/dev/null'
docker compose exec -T keycloak /opt/keycloak/bin/kcadm.sh get clients -r vnegov --fields id,clientId,redirectUris |
  jq -r '.[] | select(.clientId != "mcp-claude") | select(any(.redirectUris[]?; test("^https://(chatgpt\\.com|claude\\.ai|claude\\.com)/"))) | "\(.id) \(.clientId)"'
docker compose exec -T keycloak /opt/keycloak/bin/kcadm.sh delete clients/<id> -r vnegov
```

Các lệnh trên dựng theo cách `scripts/upgrade-mcp.sh` gọi `kcadm.sh`; bộ lọc `jq` đã thử trên dữ liệu mẫu, còn các lệnh `kcadm.sh` **chưa chạy** trên một stack nào.

Giới hạn đã biết: Keycloak 26.0.8 không hỗ trợ Client ID Metadata Document, và tài liệu MCP của Keycloak ghi ChatGPT không dùng được Keycloak theo mặc định. Đăng ký động đã chạy với một client viết bằng script (địa chỉ quay về `chatgpt.com`: 201, địa chỉ lạ: 403), nhưng **chưa thử với ChatGPT thật**. Client tự đăng ký cũng xin được các scope tuỳ chọn khác của realm (như `phone`); chúng chỉ chứa thông tin của chính người đăng nhập và không thêm vai nào.

## 6. Tắt MCP

Bỏ `:compose.mcp.yml` khỏi `COMPOSE_FILE` trong `.env`, gỡ container `mcp`, rồi kiểm:

```bash
sed -i 's/:compose\.mcp\.yml//' .env
docker compose up -d --remove-orphans
./scripts/smoke.sh
```

`smoke.sh` có `ok   mcp: off, the gateway answers /mcp with 503` và `ok   mcp: off, /data still answers through the gateway`; trang `/` ghi MCP «Không bật». Tài khoản, nhóm và client trong Keycloak còn nguyên, bật lại là dùng tiếp. Chỉ dừng container (`docker compose stop mcp`) thì `/mcp` trả 504 trong tối đa khoảng 12 giây rồi 503, trang `/` ghi «Ngừng», mọi phần khác vẫn chạy.

## 7. Đường vào công khai qua reverse proxy (ví dụ Traefik)

Nếu reverse proxy đặt trước (ngoài kho mã) đưa mọi đường của tên miền vào ứng dụng bằng một router bắt-hết, `/mcp` chỉ ra 404 cho tới khi có router riêng tới APISIX. Đoạn dưới là **mẫu cho Traefik, chưa chạy thật**: thay `<tên-miền>`, `<entrypoint>` và phần `tls` bằng đúng giá trị của router bắt-hết đang có, và gộp vào khoá `http.routers` và `http.services` sẵn có của tệp (không thêm khoá `http:` thứ hai).

```yaml
http:
  routers:
    vnegov-mcp:
      rule: "Host(`<tên-miền>`) && (Path(`/mcp`) || PathPrefix(`/.well-known/oauth-protected-resource`) || PathPrefix(`/.well-known/oauth-authorization-server`) || PathPrefix(`/.well-known/openid-configuration`))"
      entryPoints:
        - <entrypoint>
      # Must beat the catch-all router of the app; raise it if that router sets a higher priority.
      priority: 1000
      service: vnegov-gateway
      tls: {}
  services:
    vnegov-gateway:
      loadBalancer:
        servers:
          - url: "http://127.0.0.1:9080"
```

`9080` là `GATEWAY_PORT` của stack; dùng cùng kiểu địa chỉ máy chủ như service của router bắt-hết (nếu Traefik chạy trong Docker và trỏ ứng dụng bằng tên dịch vụ thì `127.0.0.1` không tới được APISIX). Chỉ bốn đường trên đi qua APISIX; `/data`, `/workflow` không mở ra Internet.

Các bước, với `<tệp>` là tệp cấu hình động của Traefik:

1. Sao lưu: `cp <tệp> <tệp>.bak-$(date +%Y%m%d-%H%M)`.
2. Thêm router và service như trên.
3. Kiểm cú pháp YAML: `python3 -c 'import sys, yaml; yaml.safe_load(open(sys.argv[1]))' <tệp>` (cần PyYAML; lệnh im lặng là tệp hợp lệ).
4. Nạp: provider tệp có `watch` thì Traefik tự nạp khi tệp đổi; không có thì khởi động lại Traefik. Xem log Traefik không có lỗi về router `vnegov-mcp`.
5. Kiểm từ ngoài: `curl -si -X POST https://<tên-miền>/mcp` (thêm cổng nếu có) phải trả `401` với `www-authenticate: Bearer … resource_metadata=…`, và `curl -s https://<tên-miền>/.well-known/oauth-protected-resource/mcp` trả JSON có `resource` đúng `MCP_PUBLIC_URL`.

Khôi phục: chép bản sao lưu đè lên `<tệp>` rồi nạp lại như bước 4.

Lưu ý: router bắt-hết cũng đưa `/internal/mcp/*` của ứng dụng ra Internet. Hai tuyến này chỉ nhận token dịch vụ có `azp = vnegov-mcp` (BFF kiểm bằng JWKS), nên không cần chặn ở Traefik, nhưng đừng nới kiểm tra đó.

## 8. Hạn mức và giới hạn đã biết

- Theo tài khoản: 30 lệnh mỗi phút, `hoi_tro_ly` 6 mỗi phút; tổng 50 lệnh mỗi phút tới BFF cho mọi tài khoản cộng lại. Quá hạn thì công cụ trả «Hệ thống đang bận. Thử lại sau N giây (Retry-After: N).». APISIX thêm 120 lượt mỗi 60 giây và thân tối đa 64 KB. Hạn của APISIX chỉ là lớp chặn sơ bộ: khoá đếm ghép địa chỉ kết nối với tiêu đề `X-Forwarded-For` do bên gọi tự gửi, nên ai đổi tiêu đề đó mỗi lượt là được ô đếm mới (sau Traefik, địa chỉ kết nối là của Traefik). Giới hạn thật là các hạn theo tài khoản ở trên, vì chúng tính theo token đã kiểm. `tools/list` không bị giới hạn theo tài khoản.
- `hoi_tro_ly` của mọi tài khoản MCP chiếm tối đa một khe LLM và 5 lượt chờ, nên người dân trên web vẫn được phục vụ. Mỗi câu hỏi độc lập (không nhận lịch sử hội thoại). Câu hỏi qua MCP không được lưu và không tạo yêu cầu cho Sở: câu nào trợ lý không trả lời được nhận loại `no-basis` với câu «Tôi chưa có căn cứ để trả lời câu này. Bạn có thể gửi câu hỏi cho cán bộ Sở để được trả lời.» (câu mời dành cho người dùng cuối; công cụ không gửi gì tới Sở). Kết quả `no-basis` có thêm `goi_y` (các câu hỏi trợ lý có căn cứ để trả lời, dựng từ thủ tục và mục tri thức đã công bố) và có thể có `tham_khao`: một đoạn hướng dẫn chung do mô hình viết, luôn mở đầu bằng «Tham khảo, chưa có căn cứ pháp lý:». Đoạn này không phải căn cứ; máy chủ bỏ cả đoạn nếu nó nêu điều luật, số tiền, thời hạn hay mã thủ tục. Câu mà trợ lý hỏi lại nhận loại `clarify` kèm các lựa chọn, và câu trả lời có thêm `blocks` dạng văn bản ngắn. Lời chào nhận loại `greeting` kèm `goi_y` (các câu hỏi mẫu lấy từ thủ tục đã công bố); câu hỏi phường cũ nay là phường nào mà chưa nêu tên phường nhận loại `ask-ward`, hỏi lại tên phường. Mọi loại đều có câu trả lời ở `tra_loi`.
- Keycloak ngừng thì MCP trả 503 `temporarily_unavailable` cho mọi lệnh (đóng khi lỗi); BFF ngừng thì công cụ trả lỗi và nhật ký có thể thiếu dòng.
- Thu hồi có hiệu lực sau tối đa `MCP_INTROSPECT_TTL_SECONDS` (5 giây) cộng thời gian Keycloak xử lý; đo được dưới 6 giây.
- Nhật ký `api.mcp_events` tăng theo thời gian, chưa có dọn nền.

## 9. Kiểm bằng script

```bash
./scripts/e2e-mcp.sh
```

Script dựng một stack riêng (không mô hình AI, không giọng nói, cổng 8100, 8180, 9180), không đụng `.env`: cấp quyền trên giao diện, đăng nhập OAuth có trình duyệt (Playwright, Chromium headless shell), gọi công cụ, thu hồi, cấp lại, kiểm Chuyên viên Sở bị chặn ở trang và ở API, rút và cắm lại, rồi gỡ stack. In `e2e-mcp: PASS` khi đạt. Cần Docker, Node và npm; lần đầu tải Chromium headless shell.

## Chưa kiểm

- **Claude và ChatGPT thật**: chưa thêm connector trên tài khoản claude.ai hay ChatGPT thật. Luồng OAuth chỉ được kiểm bằng client viết bằng script với đúng client `mcp-claude` và một client tự đăng ký.
- **Địa chỉ có cổng**: chưa biết Claude có nhận địa chỉ MCP có cổng khác 443 (`https://<tên-miền>:<cổng>/mcp`) không.
- **`hoi_tro_ly` với LLM thật qua cổng**: stack thử không có mô hình, công cụ trả lỗi «VNeGov trả lỗi, vui lòng thử lại sau.» đúng thiết kế; câu trả lời có trích dẫn qua MCP chưa được xem với mô hình thật.
- **Đoạn Traefik ở mục 7** chưa chạy thật.
