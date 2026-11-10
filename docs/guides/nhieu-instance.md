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
| `quoc-gia` | `quoc-gia` | 8300 | 8380 | 9380 | 8633 | Nguồn quốc gia mô phỏng: dịch vụ `source` trên cổng 8300 và OpenBao giữ gốc tin cậy, từ `compose.source.yml` (`.env.quoc-gia` đặt `COMPOSE_FILE`), chạy bằng `docker compose --env-file .env.quoc-gia up -d --build`; ba cổng còn lại được cấp nhưng không dùng |

Stack mặc định (`docker compose up -d` với `.env`) giữ nguyên cổng 8000, 8080, 9080, 8333 và không bị các instance này đụng tới. Riêng `.env` tạo từ trước: chạy lại `./scripts/init-env.sh` một lần, lệnh chỉ thêm biến còn thiếu.

## Khởi động

```bash
./scripts/init-instance.sh
docker compose --env-file .env.quoc-gia up -d --build
docker compose --env-file .env.hcm up -d --build
docker compose --env-file .env.dong-nai up -d --build
```

`init-instance.sh` tạo mạng Docker `vnegov-federation` (các stack gọi nhau qua mạng này, không qua cổng máy chủ) và sinh `.env.quoc-gia`, `.env.hcm`, `.env.dong-nai` với bí mật riêng. Tệp đã có thì giữ nguyên, chỉ thêm khoá còn thiếu. Các tệp `.env.*` không được commit.

Script cũng bật OpenBao của quoc-gia (`docker compose --env-file .env.quoc-gia up -d --wait openbao`), đọc chứng thư gốc và ghi nó vào `TRUST_ROOTS` của hai tỉnh, nên Docker phải đang chạy.

## Cây chứng thư liên thông

Chỉ quoc-gia giữ gốc `Gốc VNeGov (mô phỏng)`. Mỗi tỉnh có OpenBao riêng với `OPENBAO_OWNS_ROOT=false`; lần đầu khởi động, ứng dụng tỉnh sinh khoá CA trong OpenBao của mình, đăng nhập `BAO_FEDERATION_URL=http://openbao-quoc-gia:8200` bằng AppRole của mình (`BAO_FEDERATION_ROLE_ID`, `BAO_FEDERATION_SECRET_ID`), gửi CSR, kiểm chứng thư trả về có lên được gốc trong `TRUST_ROOTS` rồi mới nhận. Khoá riêng không rời OpenBao của tỉnh.

| Biến | Ở đâu | Ý nghĩa |
|---|---|---|
| `BAO_FEDERATION_ROLE_ID_HCM`, `BAO_FEDERATION_SECRET_ID_HCM`, `BAO_FEDERATION_ROLE_ID_DONG_NAI`, `BAO_FEDERATION_SECRET_ID_DONG_NAI` | `.env.quoc-gia` | AppRole `lien-thong-<id>` của mỗi tỉnh, OpenBao quoc-gia tạo lúc khởi động lần đầu (`platform/openbao/quoc-gia/federation.hcl`); `secret_id` không hết hạn, mỗi lần đăng nhập được token 5 phút |
| `BAO_FEDERATION_ROLE_ID`, `BAO_FEDERATION_SECRET_ID` | `.env.<tỉnh>` | AppRole của chính tỉnh đó, chỉ xin ký được CA tên `CA <tên tỉnh> (mô phỏng)` mang `urn:vnegov:tinh:<id>`, `pathlen:0`; bỏ tham số nào trong số đó cũng bị 403 |
| `TRUST_ROOTS` | `.env.<tỉnh>` | Gốc quoc-gia, base64 của DER |

Kiểm tra (mong đợi `OK`):

```bash
curl -s localhost:8300/pki/goc.crt > goc.pem
curl -s localhost:8100/pki/tinh.crt > tinh-hcm.pem
openssl verify -CAfile goc.pem tinh-hcm.pem
```

Tỉnh đã có CA thì khởi động lại được cả khi quoc-gia đang dừng: CA nằm trong OpenBao của tỉnh, gốc nằm trong `.env`.

**Thêm một tỉnh:** thêm một khối `initialize "federation-<id>"` vào `platform/openbao/quoc-gia/federation.hcl` (chép khối `hcm`, đổi `<id>`, tên `CA <tên tỉnh> (mô phỏng)` và tên biến), thêm `BAO_FEDERATION_ROLE_ID_<ID>`, `BAO_FEDERATION_SECRET_ID_<ID>` vào môi trường `openbao` trong `compose.source.yml` và một dòng `make_env` trong `init-instance.sh`. Self-init chỉ chạy khi kho trống, xem ADR 0014.

**Gốc tin cậy đổi:** xoá volume `quoc-gia_openbao` thì quoc-gia sinh gốc mới, `init-instance.sh` in cảnh báo vì `TRUST_ROOTS` trong `.env.<tỉnh>` khác gốc hiện tại (script không tự sửa). Khi đó xoá dòng `TRUST_ROOTS` trong `.env.<tỉnh>`, chạy lại `init-instance.sh`, xoá volume `<tỉnh>_openbao` để tỉnh xin ký CA mới.

**Đổi cấu hình tự khởi tạo** (`platform/openbao/init.hcl`, `platform/openbao/quoc-gia/federation.hcl`): OpenBao đã khởi tạo giữ cấu hình cũ, vì khối `initialize` chỉ chạy khi kho trống. Làm như «Gốc tin cậy đổi»: xoá volume `quoc-gia_openbao` và dòng `TRUST_ROOTS` của hai tỉnh, chạy lại `init-instance.sh` rồi `test-federation.sh` (script xoá `<tỉnh>_openbao`).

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

Mật khẩu của mọi tài khoản thử nằm ở `DEMO_USER_PASSWORD` trong `.env.<id>`. Đồng Nai có `dan.dongnai` (người dân), `motcua.dongnai`, `congchuc.dongnai`, `lanhdao.dongnai` (ba vai của phường Biên Hòa, mã 26068) và `quantri.dongnai` (quản trị).

Chạy bộ kiểm tra có sẵn trên một instance bằng biến `ENV_FILE`:

```bash
ENV_FILE=.env.hcm ./scripts/smoke.sh
```

`test-sql.sh` và `e2e.sh` nhận `ENV_FILE` giống vậy. Bộ kiểm tra dùng tài khoản của TP.HCM nên chỉ chạy trên `.env.hcm`.

## Kiểm tra liên thông

`test-federation.sh` chạy trọn kịch bản nghiệm thu trên ba stack thật và một nginx, mất khoảng 5 phút. Script cần bash 4 trở lên; macOS chỉ có sẵn bash 3.2, cài thêm bằng `brew install bash`:

1. Đồng Nai thêm nguồn TP.HCM chỉ bằng URL (danh mục ký bằng chứng thư Sở Tư pháp TP.HCM). Nhà phát hành ngoài gốc `ngoai-thu-nghiem` ký một thủ tục bằng `scripts/ky-goi-ngoai.sh`, nginx (`compose.ngoai.yml`) phục vụ thư mục ra; Đồng Nai thêm nguồn đó bằng dấu vân tay rồi cài gói. Một bản sao danh mục TP.HCM cũ hơn bị bỏ vì "có thể bị phát lại".
2. Dừng Nguồn quốc gia: TP.HCM vẫn phát hành gói mới, Đồng Nai cài gói của TP.HCM dưới 30 giây. Gói bị sửa một byte (tệp nội dung, rồi `manifest.yaml`) và gói ký bằng khoá TP.HCM nhưng ghi `nha_phat_hanh: dong-nai` bị từ chối, có dòng `tu-choi` trong sổ. Sau đó quay lại, gỡ rồi cài lại.
3. Luật quốc gia đổi: script tạo lại Nguồn quốc gia với `NATIONAL_RELEASES=data/national/releases-2.json` (bản quốc gia 2.0.0 rút thời hạn từ `P1D` xuống `PT4H`). Màn so sánh và nút Nâng cấp chặn luồng 7,5 giờ (một ngày làm việc) vì vượt thời hạn mới 4 giờ; Đồng Nai sửa luồng còn 4 giờ ở Xưởng, nâng cấp, quay lại, hẹn nâng cấp, rồi để bộ hẹn giờ tự nâng cấp khi đến ngày (script đặt `scheduled_from` về hôm qua bằng `psql`, chờ tối đa 90 giây). Sau cùng Đồng Nai quay lại, gỡ thủ tục, và TP.HCM thêm Đồng Nai làm nguồn, thấy các gói `2.000815/dong-nai@...`; gói `ngoai-thu-nghiem` đến qua Đồng Nai hiện "chưa tin cậy" cho tới khi TP.HCM đối chiếu dấu vân tay (`POST /api/publishers/trust`), rồi cài được.
4. Hồ sơ nộp trước khi nâng cấp và trước khi gỡ vẫn tới tay ba vai của phường Biên Hòa (`motcua.dongnai`, `congchuc.dongnai`, `lanhdao.dongnai`) và được duyệt; bản nháp ở Xưởng còn nguyên sau mỗi lần đổi gói; sổ cài của cả hai instance vẫn nối chuỗi đúng.

```bash
./scripts/test-federation.sh
```

Trước kịch bản trên, script kiểm cây chứng thư: ba instance trả cùng một `goc.crt`, CA của TP.HCM và Đồng Nai lên được gốc (`openssl verify`) với đúng tên và URI, AppRole của TP.HCM xin URI hay tên của Đồng Nai, đổi `use_csr_values` hay `max_path_length`, bỏ `max_path_length` đều bị 403, CA tỉnh có `pathlen:0` và không cấp được tên nhà phát hành của Đồng Nai, và TP.HCM khởi động lại khi quoc-gia đang dừng vẫn giữ CA cũ (cùng serial).

Script bắt đầu từ trạng thái sạch nên **xoá toàn bộ dữ liệu của `hcm` và `dong-nai`**: gỡ container rồi xoá đúng các volume `pgdata`, `s3data`, `jwks`, `openbao` của hai stack đó. OpenBao của quoc-gia được giữ vì gốc của nó đã ghi vào `TRUST_ROOTS`. Volume mô hình `vnegov_ollama` và stack mặc định không bị đụng tới. nginx (project `vnegov-ngoai`) và thư mục tạm của nó bị gỡ khi script kết thúc. Khi xong, `hcm` và `dong-nai` vẫn chạy, Nguồn quốc gia đang dừng. Lần chạy sau, `up -d --build` dựng lại Nguồn quốc gia với danh sách bản phát hành mặc định `data/national/releases.json`; `.env.quoc-gia` không bị sửa.

Ký lại gói khi chứng thư Sở còn dưới 30 ngày không giả lập được trên stack thật mà không thêm cơ chế thử nghiệm vào mã, nên chỉ có ở unit test (`app/server/packageStore.test.js`, `app/server/pki.test.js`).

## Nguồn và nhà phát hành ngoài gốc

Thêm nguồn ở thẻ Nguồn của Kho chỉ cần URL gốc của instance (ví dụ `http://app-hcm:8000` trên mạng liên thông): danh mục ký bằng chứng thư lên gốc tin cậy, và mỗi gói còn được kiểm chữ ký, chuỗi và phạm vi lúc cài. Nguồn có danh mục chưa ký cũng thêm được bằng URL, nhưng không được chống phát lại.

Nhà phát hành ngoài cây chứng thư (một trường, một tổ chức thử nghiệm) dùng mã bắt đầu bằng `ngoai-` và tự ký bằng khoá Ed25519 của mình:

```bash
docker compose build app
./scripts/ky-goi-ngoai.sh <thư-mục-thủ-tục> ngoai-truong-x "Trường X" ./xuat-ban/web
```

- `<thư-mục-thủ-tục>` có `manifest.yaml` (`dinh_dang: 1`, `ma`, `ten`, `phien_ban`, `lop`, `hieu_luc_tu`, `tham_dinh`, `dua_tren`) và các tệp của gói như một gói đã giải nén (`tar xzf <gói>.tar.gz`); `nha_phat_hanh` và `tep` do lệnh ghi lại, `manifest.sig`, `manifest.chain.pem` cũ bị bỏ qua.
- Lần đầu lệnh sinh khoá vào `./xuat-ban/khoa-ngoai-truong-x.key` (đối số thứ năm để chọn chỗ khác), quyền 600, nằm ngoài thư mục được phục vụ; giữ tệp này, mất nó thì nơi đã ghim không nhận gói mới. Lệnh từ chối tệp khoá nằm trong thư mục ra.
- Lệnh ghi gói, `catalog.jsonld` và `catalog.jsonld.sig` vào `./xuat-ban/web/packages/` (danh mục liệt kê mọi gói trong đó) và in dấu vân tay. Phục vụ `./xuat-ban/web` bằng máy chủ web tĩnh bất kỳ, rồi báo dấu vân tay cho cán bộ qua một kênh khác để họ đối chiếu khi thêm nguồn.
- Lệnh chạy trong image `app` đã build, máy không cần Node; image mặc định `vnegov-app`, stack khác đặt `VNEGOV_APP_IMAGE`, ví dụ `VNEGOV_APP_IMAGE=hcm-app`.

Thử trên mạng liên thông bằng nginx của `compose.ngoai.yml` (bí danh `ngoai-thu-nghiem`, chỉ đọc):

```bash
NGOAI_DIR="$PWD/xuat-ban/web" docker compose -p vnegov-ngoai -f compose.ngoai.yml up -d
```

Ở thẻ Nguồn của hai tỉnh, thêm `http://ngoai-thu-nghiem` kèm dấu vân tay vừa in. Gói `ngoai-` mà tỉnh khác phát lại (mirror) mang khoá và tên của nhà phát hành; Kho hiện "Ngoài gốc, chưa tin cậy" với nút "Tin cậy nhà phát hành" để đối chiếu cùng dấu vân tay đó. Gỡ nginx: `NGOAI_DIR="$PWD/xuat-ban/web" docker compose -p vnegov-ngoai -f compose.ngoai.yml down`.

## Phát hành bản cập nhật luật

Bản cập nhật luật ở `/cap-nhat-luat` ([README, mục «Luật theo thời gian»](../../README.md#luật-theo-thời-gian)) chỉ phát hành được khi instance nối Nguồn quốc gia. Cần hai việc:

- Nguồn quốc gia đang chạy (`.env.quoc-gia`, mục «Khởi động») và `.env.<id>` của instance có `NATIONAL_SOURCE_URL` (`init-instance.sh` đặt `http://quoc-gia:8000` cho `hcm` và `dong-nai`). Máy một stack mặc định không có biến này: tuyến phát hành trả 409 và nút «Phát hành» không hiện.
- Mã nhà phát hành của instance có trong `app/data/national/publishers.json` (hiện `hcm` và `dong-nai`). Tệp này là một phần của ảnh Nguồn quốc gia: thêm instance vào danh sách thì build lại ảnh `source` (`docker compose --env-file .env.quoc-gia up -d --build`).

Luồng: Bộ soạn, duyệt, bấm **Phát hành** ở instance → instance ký yêu cầu bằng khoá của chính nó, gửi `POST /releases` tới Nguồn quốc gia → Nguồn quốc gia kiểm, dựng gói mới `quoc-gia` với `hieu_luc_tu` là ngày luật mới có hiệu lực, ký bằng khoá quốc gia và đưa vào danh mục. Các tỉnh lấy danh mục mỗi 15 phút (hoặc bấm làm mới ở tab «Cập nhật» của Kho) rồi nâng cấp hay hẹn nâng cấp bằng cơ chế sẵn có. Hai điều cần nhớ:

- Bản phát hành thêm lúc chạy nằm trong **bộ nhớ** của Nguồn quốc gia. Khởi động lại `quoc-gia` thì chúng mất, danh mục trở về các bản có sẵn trong `app/data/national/releases.json`; bản cập nhật ở instance vẫn ghi «đã phát hành» và chưa có nút gửi lại.
- Mọi instance trong `publishers.json` phát hành được mọi thủ tục quốc gia. Đây là giả định mô phỏng, không phải cấp quyền theo thủ tục. Danh mục đã ký trong cùng ngày theo giờ Việt Nam có thể bị phát lại tới nửa đêm.

Không chạy `scripts/test-federation.sh` để thử việc này: script đó xoá dữ liệu.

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
docker volume rm dong-nai_pgdata dong-nai_jwks dong-nai_s3data dong-nai_openbao
rm .env.dong-nai
```

Với `hcm` thay `dong-nai` bằng `hcm`. Xoá `.env.<id>` thì lần sau `init-instance.sh` sinh bí mật mới, nên xoá cả volume cùng lúc; để lại volume cũ với bí mật mới thì cơ sở dữ liệu từ chối đăng nhập.

## Cách hoạt động

- Cổng, địa chỉ công khai của Keycloak và ứng dụng đọc từ `.env.<id>`; `NEXT_PUBLIC_KEYCLOAK_URL` được đóng vào ứng dụng lúc build nên mỗi instance có image riêng.
- `compose.instance.yml` đưa `app` và `ollama` vào mạng `vnegov-federation` với bí danh `app-<id>` và `ollama-shared`. Ứng dụng tỉnh gọi OpenBao của mình qua bí danh `openbao-<id>`, vì trên mạng liên thông tên `openbao` cũng trỏ tới OpenBao của quoc-gia. `compose.no-llm.yml` tắt `ollama`, `ollama-pull` bằng profile `llm`.
- Danh sách phường Đồng Nai sinh bằng `node scripts/build-areas.mjs --province "Tỉnh Đồng Nai" --out app/data/areas-dong-nai.csv`, tên tỉnh đúng như cột `newProvince` của dữ liệu gốc. Không truyền tham số thì script sinh lại dữ liệu TP.HCM.
