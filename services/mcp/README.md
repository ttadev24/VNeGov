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
# mcp — Máy chủ MCP cho trợ lý AI của cán bộ và đơn vị ngoài

Dịch vụ Python (FastMCP) cho trợ lý AI của cán bộ Sở hoặc của một đơn vị bên ngoài (Claude, ChatGPT). Mười một công cụ, hai mức quyền:

- **Chỉ đọc** (vai `mcp-khach`), chín công cụ đọc: `tra_phuong`, `tim_thu_tuc`, `xem_thu_tuc`, `tra_dieu_luat`, `hoi_tro_ly` (kết quả có trường `nguon` là địa chỉ công khai `/id/…` để AI trích dẫn) và bốn công cụ cho cán bộ `xem_dieu_hanh`, `xem_hang_viec`, `xem_cho_duyet`, `xem_thu_tuc_day_du`.
- **Đọc + sửa thủ tục** (thêm vai `mcp-sua-thu-tuc`): thêm `soan_thu_tuc` và `gui_duyet_thu_tuc`. Chúng chỉ lưu bản nháp của thủ tục đã có, đứng tên tài khoản MCP, rồi gửi vào Chờ duyệt; Lãnh đạo Sở duyệt trên web. Không có công cụ duyệt, công bố hay xoá.

Dịch vụ tắt theo mặc định.

## Vị trí trong hệ thống

- Tầng 2, tuỳ chọn. Dịch vụ `mcp` khai trong [`compose.mcp.yml`](../../compose.mcp.yml), nghe cổng 3100 trong mạng Docker. Chỉ cổng APISIX ([`platform/apisix/apisix.yaml`](../../platform/apisix/apisix.yaml)) chuyển `/mcp` và các đường `/.well-known/…` tới nó.
- Dịch vụ tự kiểm token ở mỗi lệnh gọi: JWT bằng JWKS của Keycloak, rồi introspection bằng client `vnegov-mcp`; tài khoản phải có vai `mcp-khach`; công cụ ghi cần thêm vai `mcp-sua-thu-tuc` (đọc từ kết quả introspection), và BFF đọc lại mức ở Keycloak ở mỗi lệnh ghi.
- Dữ liệu lấy từ BFF (`app`) qua `/public/*`, `/id/*` và `/internal/mcp/*`, bằng token client credentials của `vnegov-mcp`. Mỗi lệnh gọi được gửi về BFF thành một dòng sự kiện (`/internal/mcp/events`).
- Quyết định: [ADR 0021: Cổng MCP cắm-rút cho AI của đơn vị ngoài](../../docs/adr/0021-mcp-cam-rut.md) và [ADR 0045: MCP cho cán bộ Sở, hai mức quyền](../../docs/adr/0045-mcp-can-bo-hai-muc-quyen.md).

## Cấu trúc

| Tệp | Việc của nó |
|---|---|
| `server.py` | Dựng máy chủ FastMCP (HTTP không giữ phiên), đường `/healthz` và siêu dữ liệu xác thực; điểm chạy chính |
| `config.py` | Đọc và kiểm biến môi trường; tên client `vnegov-mcp`, vai `mcp-khach` và `mcp-sua-thu-tuc`, scope `mcp` |
| `auth.py` | Kiểm token (JWKS, introspection có nhớ ngắn, vai), trả 401/503, bản sao siêu dữ liệu máy chủ xác thực |
| `tools.py` | Mười một công cụ: kiểm đầu vào, gọi BFF, rút gọn kết quả; công cụ ghi kiểm mức quyền trước khi gọi BFF |
| `bff.py`, `limits.py` | Gọi BFF bằng token client credentials; hạn mức theo cửa sổ trượt 60 giây, theo tài khoản (chung, `hoi_tro_ly`, lệnh ghi) và tổng tới BFF |
| `events.py` | Middleware ghi một dòng sự kiện cho mỗi lệnh gọi, kể cả lệnh bị từ chối |
| `requirements.in`, `requirements.txt`, `requirements-test.in`, `requirements-test.txt` | Gói Python, ghim phiên bản và `sha256` |
| `Dockerfile`, `tests/` | Hai giai đoạn: build chạy test pytest trong `tests/`, ảnh chạy bằng người dùng không phải root |
| `LICENSES-DEPENDENCIES.md` | Giấy phép của từng gói Python trong ảnh |

## Chạy và kiểm thử

Các lệnh chạy từ thư mục gốc của repo.

Bật MCP: thêm `:compose.mcp.yml` vào `COMPOSE_FILE` trong `.env`, rồi chạy `./scripts/init-env.sh`, `docker compose up -d` và `./scripts/upgrade-mcp.sh` (tạo client, vai và scope trong Keycloak, cần Keycloak đang chạy). Tắt: bỏ tệp khỏi `COMPOSE_FILE` rồi chạy `docker compose up -d --remove-orphans`. Các bước đầy đủ: [hướng dẫn MCP, mục 1](../../docs/guides/mcp-ket-noi.md#1-bật-mcp).

Test đơn vị chạy trong giai đoạn build của `Dockerfile`; test hỏng thì build hỏng. Không cần stack Docker:

```bash
docker build services/mcp
```

Kiểm trọn luồng: `./scripts/e2e-mcp.sh` dựng một stack riêng (không mô hình AI, không giọng nói), chạy Playwright rồi gỡ stack, in `e2e-mcp: PASS` khi đạt; cần Docker, Node và npm. Trên stack đang chạy, `./scripts/smoke.sh` kiểm `/mcp` trả 401 khi MCP bật và 503 khi tắt.

## Cấu hình

Dịch vụ đọc (`config.py`), giá trị mặc định lấy theo `compose.mcp.yml`:

- `MCP_CLIENT_SECRET`: bí mật của client `vnegov-mcp`, bắt buộc, `scripts/init-env.sh` sinh.
- `MCP_PUBLIC_URL`: địa chỉ công khai của `/mcp`, cũng là audience của token (mặc định `http://localhost:${GATEWAY_PORT:-9080}/mcp`). Đổi xong chạy lại `upgrade-mcp.sh`.
- `MCP_INTROSPECT_TTL_SECONDS` (`5`), `MCP_RATE_PER_MIN` (`30`), `MCP_ASK_PER_MIN` (`6`), `MCP_WRITE_PER_MIN` (`6`), `MCP_BFF_PER_MIN` (`50`): thời gian nhớ kết quả introspection và các hạn mức (lệnh gọi, `hoi_tro_ly`, lệnh ghi theo tài khoản; tổng tới BFF).
- `OIDC_ISSUER`, `PUBLIC_URL`: `compose.mcp.yml` lấy từ `KEYCLOAK_PUBLIC_URL` và `PUBLIC_URL` của `.env`. `OIDC_INTERNAL_URL`, `BFF_URL`: `compose.mcp.yml` đặt cố định theo tên dịch vụ trong mạng Docker.

`MCP_LLM_CONCURRENCY`, `MCP_LLM_MAX_WAITING` do `app` đọc; `MCP_CONNECTOR_SECRET`, `MCP_ALLOW_DCR` (mặc định `true`) do `upgrade-mcp.sh` dùng. Bảng đầy đủ: mục [Cấu hình](../../README.md#cấu-hình) của README và [hướng dẫn MCP, mục 2](../../docs/guides/mcp-ket-noi.md#2-biến-trong-env).

## Xem thêm

- [Cài đặt và cấu hình: Tích hợp AI qua MCP](../../docs/guides/cai-dat-va-cau-hinh.md#tích-hợp-ai-qua-mcp)
- [Kiến trúc](../../docs/architecture.md), mục Luồng token
- [Kết nối AI của đơn vị ngoài qua MCP](../../docs/guides/mcp-ket-noi.md)
