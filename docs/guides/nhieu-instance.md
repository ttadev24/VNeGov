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
# Chạy nhiều instance trên một máy

Mỗi tỉnh là một stack riêng: Keycloak, cơ sở dữ liệu, kho tệp, cổng API và ứng dụng đều riêng; chỉ Ollama dùng chung vì GPU 4 GB không chứa nổi hai bản. README vẫn chỉ hướng dẫn một instance (`./scripts/init-env.sh && docker compose up -d`); hướng dẫn này dành cho demo hai tỉnh trên một laptop.

| Instance | Project Compose | Ứng dụng | Keycloak | Cổng API | S3 | Ghi chú |
|---|---|---|---|---|---|---|
| `hcm` | `hcm` | 8100 | 8180 | 9180 | 8433 | TP.HCM, chạy Ollama, nạp 4 thủ tục mẫu |
| `dong-nai` | `dong-nai` | 8200 | 8280 | 9280 | 8533 | Đồng Nai (mã tỉnh 75), không chạy Ollama, không nạp thủ tục mẫu |
| `quoc-gia` | `quoc-gia` | 8300 | 8380 | 9380 | 8633 | Nguồn quốc gia mô phỏng: một dịch vụ trên cổng 8300 cùng OpenBao giữ gốc tin cậy, từ `compose.source.yml` (`.env.quoc-gia` đặt `COMPOSE_FILE`); ba cổng còn lại được cấp nhưng không dùng |

Stack mặc định (`docker compose up -d` với `.env`) giữ nguyên cổng 8000, 8080, 9080, 8333 và không bị các instance này đụng tới. Riêng `.env` tạo trước khi có Kho thủ tục hoặc OpenBao thiếu `OPENBAO_SEAL_KEY`: chạy lại `./scripts/init-env.sh` một lần, lệnh chỉ thêm biến còn thiếu.

## Khởi động

Các tỉnh tin cùng một gốc mô phỏng, nên phải dựng theo ba bước: dựng stack quốc gia, bật OpenBao của tỉnh, chạy lễ cấp rồi dựng phần còn lại của tỉnh.

```bash
./scripts/init-instance.sh
docker compose --env-file .env.quoc-gia up -d --build

docker compose --env-file .env.hcm up -d openbao openbao-init
./scripts/pki-ceremony.sh hcm
docker compose --env-file .env.hcm up -d --build

docker compose --env-file .env.dong-nai up -d openbao openbao-init
./scripts/pki-ceremony.sh dong-nai
docker compose --env-file .env.dong-nai up -d --build
```

`init-instance.sh` tạo mạng Docker `vnegov-federation` (các stack gọi nhau qua mạng này, không qua cổng máy chủ) và sinh `.env.quoc-gia`, `.env.hcm`, `.env.dong-nai` với bí mật riêng. Tệp đã có thì giữ nguyên, chỉ thêm khoá còn thiếu. Các tệp `.env.*` không được commit.

Stack quốc gia chạy `PKI_MODE=goc`: tạo gốc `VNeGov Gốc Quốc gia (mô phỏng)` và CA của Bộ Tư pháp. Hai tỉnh chạy `PKI_MODE=tinh`: `openbao-init` sinh khoá CA và CSR rồi chờ lễ cấp, tối đa `PKI_WAIT_SECONDS` giây (mặc định 300), `app` chưa khởi động. `pki-ceremony.sh <id>` ký CSR bằng gốc của stack quốc gia và ghi `ca-chain.pem`; `openbao-init` nạp chuỗi rồi thoát 0. Đây là **mô phỏng** nghi thức cấp, chỉ dùng cho môi trường thử ([ADR 0014](../adr/0014-openbao.md)).

Hết giờ thì `openbao-init` thoát 1 và chỉ dẫn cách chạy lại; khoá và CSR vẫn giữ. Chạy `docker compose --env-file .env.<id> up -d openbao openbao-init` rồi chạy lễ cấp. Sau khi đã cấp, các lần `up -d` sau không cần lễ cấp nữa, vì CA đã nằm trong volume.

Lệnh đầu dựng Nguồn quốc gia (`compose.source.yml`), hai instance cài gói quốc gia từ đó. Mọi lệnh `docker compose` của một instance phải có `--env-file .env.<id>`; thiếu thì Compose dùng nhầm `.env` của stack mặc định.

Đồng Nai dùng Ollama của `hcm` qua bí danh `ollama-shared`, nên chạy `hcm` trước. Ollama của `hcm` dùng lại volume mô hình `vnegov_ollama` của stack mặc định, không tải lại 3,7 GB.

## Kiểm tra

Số phường của Đồng Nai trong cơ sở dữ liệu (mong đợi lớn hơn 0):

```bash
docker compose --env-file .env.dong-nai exec -T postgres psql -U postgres -tAc 'select count(*) from api.areas'
```

Đăng nhập bằng tài khoản `quantri.dongnai` (mong đợi `Bearer`):

```bash
curl -s -d grant_type=password -d client_id=vnegov-web -d username=quantri.dongnai --data-urlencode "password=$(grep ^DEMO_USER_PASSWORD .env.dong-nai | cut -d= -f2)" localhost:8280/realms/vnegov/protocol/openid-connect/token | jq -r .token_type
```

Mật khẩu của mọi tài khoản thử nằm ở `DEMO_USER_PASSWORD` trong `.env.<id>`. Đồng Nai có `dan.dongnai` (người dân), `canbo.dongnai` (cán bộ phường Biên Hòa, mã 26068) và `quantri.dongnai` (quản trị).

Chạy bộ kiểm tra có sẵn trên một instance bằng biến `ENV_FILE`:

```bash
ENV_FILE=.env.hcm ./scripts/smoke.sh
```

`test-sql.sh` và `e2e.sh` nhận `ENV_FILE` giống vậy; trên cơ sở dữ liệu mới, chạy `test-sql.sh` trước `e2e.sh` vì ca sổ ghi hỏng khi đã có giấy của `dan.an`. Bộ kiểm tra dùng tài khoản của TP.HCM nên chỉ chạy trên `.env.hcm`. `eval-assistant.sh` không nhận `ENV_FILE` và luôn chạy trên stack mặc định; lệnh chạy nó trên `hcm` ở mục "Đánh giá trợ lý" của README.

## Kiểm tra liên thông

`test-federation.sh` chạy trọn kịch bản nghiệm thu trên ba stack thật, mất vài phút. Script cần bash 4 trở lên; macOS chỉ có sẵn bash 3.2, cài thêm bằng `brew install bash`:

1. Dựng lại từ đầu: Nguồn quốc gia, rồi với mỗi tỉnh bật OpenBao, chạy lễ cấp và dựng phần còn lại. Đồng Nai thêm nguồn TP.HCM chỉ bằng địa chỉ; TP.HCM lấy gói quốc gia và xuất bản gói của mình ở Xưởng.
2. Giấy ký số giữa hai tỉnh: TP.HCM xuất bản thủ tục cấp giấy `1.004873`, Đồng Nai cài, một người dân Đồng Nai nộp hồ sơ và `canbo.dongnai` duyệt. Giấy tải về được kiểm ở Đồng Nai rồi ở TP.HCM (`POST /public/verify-pdf`): hợp lệ, do đúng phường Đồng Nai ký, chuỗi tới `VNeGov Gốc Quốc gia (mô phỏng)`, có nhãn `Gốc tin cậy mô phỏng`, không có trong sổ của TP.HCM. Đổi một byte trong vùng ký thì TP.HCM báo `Tài liệu đã bị sửa sau khi ký`. `pki-revoke.sh dong-nai` thu hồi chứng thư của phường, script bấm Làm mới ở Đồng Nai rồi ở TP.HCM, và TP.HCM báo chứng thư đã bị thu hồi kèm thời điểm.
3. Dừng Nguồn quốc gia. Đồng Nai cài gói của TP.HCM dưới 30 giây; gói bị sửa một byte (một tệp trong gói, hoặc manifest) bị từ chối; gói ký dưới một gốc khác (một OpenBao tạm tên `vnegov-goc-thu`, xoá khi script kết thúc) bị từ chối với câu `… không thuộc gốc tin cậy (mô phỏng) của instance này`; đặt một CA làm gốc thì `app` dừng với câu `NATIONAL_ROOT_CERT không phải chứng thư gốc hợp lệ`. Rồi quay lại, gỡ và cài lại.
4. Luật quốc gia đổi: script tạo lại Nguồn quốc gia với `NATIONAL_RELEASES=data/national/releases-2.json` (bản quốc gia 2.0.0 rút thời hạn từ `P1D` xuống `PT4H`). Màn so sánh và nút Nâng cấp chặn luồng 8 giờ; Đồng Nai sửa luồng còn 4 giờ ở Xưởng, nâng cấp, quay lại, hẹn nâng cấp, rồi để bộ hẹn giờ tự nâng cấp khi đến ngày (script đặt `scheduled_from` về hôm qua bằng `psql`, chờ tối đa 90 giây). Sau cùng Đồng Nai quay lại, gỡ thủ tục, và TP.HCM thêm Đồng Nai làm nguồn, thấy các gói `2.000815/dong-nai@...`.
5. Hồ sơ nộp trước khi nâng cấp và trước khi gỡ vẫn tới tay `canbo.dongnai` và được duyệt; bản nháp ở Xưởng còn nguyên sau mỗi lần đổi gói; sổ cài của cả hai instance vẫn nối chuỗi đúng.

```bash
./scripts/test-federation.sh
```

Script bắt đầu từ trạng thái sạch nên **xoá toàn bộ dữ liệu của `hcm` và `dong-nai`**: gỡ container rồi xoá đúng các volume `pgdata`, `s3data`, `jwks`, `openbao-data`, `openbao-init`, `pki` của hai stack đó, nên lễ cấp chạy lại từ đầu. Volume mô hình `vnegov_ollama` và stack mặc định không bị đụng tới. Khi xong, `hcm` và `dong-nai` vẫn chạy, Nguồn quốc gia đang dừng. Lần chạy sau, `up -d --build` dựng lại Nguồn quốc gia với danh sách bản phát hành mặc định `data/national/releases.json`; `.env.quoc-gia` không bị sửa.

## Dừng

Dừng mà giữ dữ liệu:

```bash
docker compose --env-file .env.dong-nai stop
docker compose --env-file .env.hcm stop
```

`docker compose --env-file .env.<id> up -d` chạy lại. Lệnh `down` (không kèm `-v`) xoá container nhưng vẫn giữ dữ liệu.

## Xoá dữ liệu

Xoá container rồi xoá volume của đúng instance đó, gọi tên từng volume. Không dùng `down -v`: `compose.instance.yml` khai báo volume mô hình `vnegov_ollama` dùng chung với stack mặc định, và `down -v` có thể đụng tới nó.

```bash
docker compose --env-file .env.dong-nai down
docker volume rm dong-nai_pgdata dong-nai_jwks dong-nai_s3data dong-nai_openbao-data dong-nai_openbao-init dong-nai_pki
rm .env.dong-nai
```

Với `hcm` thay `dong-nai` bằng `hcm`. Xoá `.env.<id>` thì lần sau `init-instance.sh` sinh bí mật mới, nên xoá cả volume cùng lúc; để lại volume cũ với bí mật mới thì cơ sở dữ liệu từ chối đăng nhập và OpenBao không mở được. Ba volume OpenBao chỉ có nghĩa khi đi cùng nhau, và xoá chúng thì phải chạy lại lễ cấp.

## Cách hoạt động

- Cổng, địa chỉ công khai của Keycloak và ứng dụng đọc từ `.env.<id>`; `NEXT_PUBLIC_KEYCLOAK_URL` được đóng vào ứng dụng lúc build nên mỗi instance có image riêng.
- `compose.instance.yml` đưa `app` và `ollama` vào mạng `vnegov-federation` với bí danh `app-<id>` và `ollama-shared`. `compose.no-llm.yml` tắt `ollama`, `ollama-pull` bằng profile `llm`.
- Mỗi stack có một OpenBao riêng, nằm ngoài mạng `vnegov-federation` và không mở cổng ra máy. Địa chỉ CRL và CA ghi trong chứng thư lấy từ `PKI_BASE_URL`, là tên trong mạng liên thông (`http://app-<id>:8000`, `http://quoc-gia:8000`).
- Danh sách phường Đồng Nai sinh bằng `node scripts/build-areas.mjs --province "Tỉnh Đồng Nai" --out app/data/areas-dong-nai.csv`, tên tỉnh đúng như cột `newProvince` của dữ liệu gốc. Không truyền tham số thì script sinh lại dữ liệu TP.HCM.
