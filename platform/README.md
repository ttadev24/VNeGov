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
# platform — Cấu hình các dịch vụ Tầng 1
Tệp cấu hình gắn vào container Tầng 1 trong `docker-compose.yml`: cổng APISIX, Keycloak, OpenBao và PostgreSQL. Thư mục không có mã nghiệp vụ; Tầng 1 không biết phường hay thủ tục, mọi nghiệp vụ nằm trong `app/`.

## Vị trí trong hệ thống

- Tầng 1, chạy bằng `docker-compose.yml`: dịch vụ `gateway` (APISIX), `keycloak`, `openbao`, `postgres`.
- PostgREST, Flowable, SeaweedFS (`storage`) và `jwks` cấu hình ngay trong `docker-compose.yml`, không có tệp ở đây.
- Quyết định liên quan: [ADR 0001: Keycloak](../docs/adr/0001-keycloak.md), [ADR 0002: APISIX](../docs/adr/0002-apisix.md), [ADR 0003: PostgreSQL + PostgREST](../docs/adr/0003-postgrest.md), [ADR 0014: OpenBao](../docs/adr/0014-openbao.md).

## Cấu trúc

| Tệp / thư mục | Việc của nó |
|---|---|
| `apisix/config.yaml` | APISIX chạy data plane, đọc tuyến từ tệp YAML, tắt Admin API, nghe cổng 9080 |
| `apisix/apisix.yaml` | Tuyến `/data/*` tới PostgREST; `/workflow/*`, `/workflow-jobs/*` tới Flowable, chỉ nhận token của `vnegov-bff`; `/mcp` tới dịch vụ `mcp` khi bật |
| `keycloak/realm-vnegov.json` | Realm `vnegov`: client `vnegov-web`, `vnegov-gateway`, `vnegov-bff`, `vnegov-guest`; vai `chuyen-vien-so`, `lanh-dao-so`; tài khoản thử |
| `keycloak/theme/vnegov/login/` | Giao diện trang đăng nhập của realm, kế thừa `keycloak.v2` |
| `openbao/openbao.hcl` | Máy chủ OpenBao: lưu kiểu raft, tự mở két bằng khoá tĩnh `OPENBAO_SEAL_KEY` |
| `openbao/init.hcl` | Lần khởi động đầu: bật KV v2 `kv`, AppRole `app` với chính sách `vnegov-app`, ghi bí mật ứng dụng vào `kv/app` |
| `postgres/init.sh` | Khi volume còn trống: cơ sở dữ liệu và role cho Keycloak, Flowable; role của PostgREST (`authenticator`, `anon`, `app_user`, `app_service`); extension `vector`; schema `api` |

Bảng định tuyến và luồng token: mục "Kiến trúc Tầng 1" của [README](../README.md) và [docs/architecture.md](../docs/architecture.md).

### Lưu ý khi sửa

- Realm Keycloak, `init.hcl` và `init.sh` chỉ áp dụng ở lần khởi động đầu, khi volume còn trống. Máy đang chạy không tự nhận thay đổi: dùng một script như `scripts/upgrade-mcp.sh`, sửa tay, hoặc xoá volume (mất dữ liệu).
- `apisix/*.yaml` gắn vào container theo từng tệp. Sau `git pull`, cổng vẫn đọc bản cũ tới khi tạo lại: `docker compose up -d --force-recreate --no-deps gateway`.

## Chạy và kiểm thử

```bash
./scripts/init-env.sh     # sinh .env với mật khẩu, bí mật, khoá két
docker compose up -d      # COMPOSE_FILE trong .env dựng cả hai tầng
./scripts/smoke.sh        # kiểm Tầng 1 trên stack đang chạy
```

- `smoke.sh` kiểm token, quy trình Flowable đã triển khai, luật chặn của cổng, két bí mật, S3 có ký, bí mật không lọt vào container `app`.
- Job `platform` của CI chỉ dựng Tầng 1 (`COMPOSE_FILE=docker-compose.yml`), rồi chạy `smoke.sh`, `app-migrate` và `test-sql.sh`.

## Cấu hình

Bí mật do `./scripts/init-env.sh` sinh vào `.env`:

- `postgres`: `POSTGRES_PASSWORD`, `AUTHENTICATOR_PASSWORD`, `KEYCLOAK_DB_PASSWORD`, `FLOWABLE_DB_PASSWORD`.
- `keycloak`: `KEYCLOAK_ADMIN_PASSWORD`, `DEMO_USER_PASSWORD`. Realm thay `${APP_PUBLIC_URL}`, `${GATEWAY_CLIENT_SECRET}`, `${BFF_CLIENT_SECRET}`, `${GUEST_CLIENT_SECRET}`, `${DEMO_USER_PASSWORD}` lúc nhập.
- `gateway`: `GATEWAY_CLIENT_SECRET`, `FLOWABLE_BASIC_AUTH`.
- `openbao`: `OPENBAO_SEAL_KEY`, `BAO_APP_ROLE_ID`, `BAO_APP_SECRET_ID`; cùng `BFF_CLIENT_SECRET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `GUEST_CLIENT_SECRET` để ghi vào `kv/app`.

Biến tuỳ chọn, có mặc định trong `docker-compose.yml`: `KEYCLOAK_PORT` (`8080`), `GATEWAY_PORT` (`9080`), `KEYCLOAK_PUBLIC_URL`, `APP_PUBLIC_URL`, `REALM_FILE`. Ý nghĩa và giá trị mặc định: mục [Cấu hình](../README.md#cấu-hình) của README và `.env.example`.

## Xem thêm

- [README](../README.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/guides/mcp-ket-noi.md](../docs/guides/mcp-ket-noi.md): bật MCP và các đối tượng Keycloak mà `scripts/upgrade-mcp.sh` thêm
