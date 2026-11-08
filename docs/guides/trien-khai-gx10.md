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
# Triển khai trên GX10 sau Traefik (olp.hutech.online:8443)

Hướng dẫn cho máy `aidt_asus` (GX10), nơi Traefik của máy chủ giữ cổng 8443 và chứng chỉ TLS, còn Ollama chạy sẵn trên máy chủ. Mọi cổng của VNeGov chỉ nghe ở `127.0.0.1`; chỉ Traefik ra Internet.

## Tệp ghép

`compose.gx10.yml` được nạp cuối cùng qua `COMPOSE_FILE`. Nó bật `restart: unless-stopped`, đổi cổng thành `127.0.0.1:8000` (app), `127.0.0.1:8180` (Keycloak), `127.0.0.1:9080` (cổng API), tắt Ollama đi kèm (profile `bundled-ollama`) và chuyển lời gọi LLM sang Ollama của máy chủ qua `ollama-bridge` (nginx `stream`, cấu hình ở `platform/gx10/ollama-bridge.conf`, chuyển `172.17.0.1:11436` sang `127.0.0.1:11434`). Ứng dụng tin tiêu đề `X-Forwarded-For` của Traefik qua `TRUST_PROXY=172.16.0.0/12`, nên giới hạn tốc độ tính theo từng người dùng.

Traefik đã có sẵn tuyến trong `~/traefik/dynamic/olp.yml`: `/` đến `127.0.0.1:8000`, `/auth` đến `127.0.0.1:8180` (bỏ tiền tố), `/auth/admin` chỉ cho `127.0.0.1`. Vào trang quản trị Keycloak bằng đường hầm: `ssh -L 8180:127.0.0.1:8180 aidt_asus` rồi mở `http://localhost:8180`.

## Cài đặt

Trong thư mục repository, ghi các biến này **trước** khi chạy `init-env.sh` (script chỉ thêm biến còn thiếu):

```sh
cat >> .env <<'ENV'
COMPOSE_FILE=docker-compose.yml:app/compose.yml:compose.gx10.yml
KEYCLOAK_PUBLIC_URL=https://olp.hutech.online:8443/auth
APP_PUBLIC_URL=https://olp.hutech.online:8443
PUBLIC_URL=https://olp.hutech.online:8443
KEYCLOAK_PORT=8180
LLM_MODEL=qwen3:8b
EMBED_MODEL=bge-m3
LLM_REASONING_EFFORT=none
ENV
./scripts/init-env.sh
docker compose up -d --build
./scripts/smoke.sh
```

`LLM_MODEL` và `EMBED_MODEL` phải là mô hình đã có trong Ollama của máy chủ (`ollama list`). `LLM_REASONING_EFFORT=none` tắt chế độ suy luận của các mô hình như `qwen3:8b`; bỏ trống thì không gửi.

## Lưu ý

- `KEYCLOAK_PUBLIC_URL` có đuôi `/auth`: Keycloak phát token với đúng địa chỉ công khai này, còn Traefik bỏ tiền tố trước khi chuyển vào.
- Realm mẫu chỉ được nhập khi volume Keycloak còn trống. Đổi `APP_PUBLIC_URL` sau lần chạy đầu thì phải sửa URI chuyển hướng trong trang quản trị Keycloak hoặc dựng lại volume.
- Tên project Compose là `vnegov`, khác `dxos` của bản triển khai trước, nên dữ liệu cũ nằm ở các volume `dxos_*` và không bị đụng tới.
