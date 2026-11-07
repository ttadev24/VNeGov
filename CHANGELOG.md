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
# Changelog

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/), đánh số theo [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Kho thủ tục (`/kho`, vai `designer`): thủ tục đóng thành gói `.tar.gz` ký số, gồm lớp quốc gia và lớp tỉnh. Bốn thẻ Tìm gói, Đã cài, Cập nhật, Nguồn: tìm gói trên các nguồn đang bật, cài với bảy bước có đồng hồ đếm giây, lấy về gói quốc gia, tải gói từ máy (USB), thêm nguồn chỉ bằng địa chỉ. Gói bị sửa hay sai rào chắn (căn cứ không nguyên văn, tổng số giờ vượt thời hạn) bị từ chối và ghi vào sổ cài nối chuỗi băm. Mỗi instance phát lại danh mục `/packages/catalog.jsonld` và mọi gói nó giữ, nên vẫn cài được khi Nguồn quốc gia tắt.
- Kho thủ tục, thẻ Đã cài: gói đang chạy, gói nó dựa trên, ngày cài, lịch hẹn nâng cấp; nhóm "Chưa đóng gói" và "Chưa có lớp tỉnh". Thẻ Cập nhật đếm các bản mới, nút So sánh mở màn hình so sánh hai phiên bản theo nghiệp vụ (`GET /api/packages/compare`): lớp quốc gia thay đổi, lớp tỉnh giữ nguyên kèm nhãn "Tỉnh ghi đè", hai đoạn trích của căn cứ đổi, rào chắn báo đỏ khoá nút Nâng cấp. Nâng cấp ngay hoặc hẹn từ một ngày không sớm hơn ngày hiệu lực.
- Kho thủ tục, thẻ Đã cài: nút **Quay lại** (chỉ hiện khi có bản trước, cài lại gói trước đó, ghi sự kiện `quay-lai`) và nút **Gỡ** (`POST /api/packages/rollback`, `POST /api/packages/remove`), đều qua hộp xác nhận. Gỡ đặt thủ tục về nháp nên biến khỏi danh mục của người dân và khỏi trợ lý, xoá lịch hẹn, ghi sự kiện `go`; hồ sơ đã nộp đi tiếp, tệp gói và bản nháp ở Xưởng được giữ, cài lại cùng phiên bản được.
- Kho thủ tục, thẻ Đã cài: nút **Huỷ hẹn** cạnh lịch hẹn nâng cấp (`POST /api/packages/unschedule`, qua hộp xác nhận) xoá lịch hẹn và ghi sự kiện `tu-choi` có lý do. Bộ đếm bỏ lịch hẹn lớp quốc gia thấp hơn lớp đang ghép, ghi một sự kiện `tu-choi`, thay vì thử lại mỗi giờ mãi mãi.
- Kho thủ tục, thẻ Tìm gói: nút **Cài từ tệp** nhận gói `.tar.gz` (tối đa 10 MB) tải về từ nơi khác, qua cùng hộp cài bảy bước và nút Cài đè như cài từ danh mục. Thẻ Đã cài: liên kết **Tải về** lấy tệp gói đang chạy, để chuyển cho tỉnh khác (`GET /packages/<tệp>`).
- Kho thủ tục, thẻ Tìm gói: mỗi gói ghi "Có ít nhất N tỉnh trong các nguồn bạn biết", đếm các nhà phát hành tỉnh (không tính nguồn quốc gia) có thủ tục cùng mã trong danh mục các nguồn đang bật, cộng instance này nếu đang chạy gói của chính mình. Mục danh mục hỏng bị bỏ qua thay vì làm hỏng cả danh sách.
- `scripts/test-federation.sh` chạy kịch bản liên thông trên ba stack (Nguồn quốc gia, TP.HCM, Đồng Nai), gồm cả luật quốc gia đổi thời hạn: nâng cấp, hẹn nâng cấp do bộ hẹn giờ chạy, quay lại, gỡ, hồ sơ đã nộp vẫn được duyệt.
- Chạy nhiều instance trên một máy: `scripts/init-instance.sh` sinh `.env.quoc-gia`, `.env.hcm`, `.env.dong-nai` (cổng, bí mật, địa chỉ Keycloak riêng); `compose.instance.yml` nối các stack qua mạng `vnegov-federation`, `compose.no-llm.yml` cho stack mượn Ollama của stack khác. Cổng, địa chỉ công khai, tệp realm và tệp địa giới đọc từ biến môi trường, mặc định giữ nguyên cài đặt một instance. `smoke.sh`, `test-sql.sh`, `e2e.sh` nhận `ENV_FILE`. Hướng dẫn ở `docs/guides/nhieu-instance.md`.
- Địa giới Đồng Nai (`app/data/areas-dong-nai.csv`, 95 phường, xã mới) và realm Keycloak `realm-dong-nai.json` với `dan.dongnai`, `canbo.dongnai`, `quantri.dongnai`. `scripts/build-areas.mjs` nhận `--province` và `--out`.
- Kho thủ tục: bộ đếm 60 giây trong BFF nâng cấp các gói đã đến ngày hẹn (ngày lỡ lúc máy tắt được áp dụng ở lần kiểm tra kế tiếp; lịch lỗi thử lại tối đa mỗi giờ) và làm mới danh mục các nguồn mỗi 15 phút.
- Tài liệu gói thủ tục: ADR 0013 (định dạng gói mở, nguồn kiểu apt), phần "Gói thủ tục và Kho" trong `docs/architecture.md`, mục Kho thủ tục, biến môi trường mới và hạn chế đã biết trong README.
- `COPYRIGHT.md`: mọi thành phần bên thứ ba (dịch vụ Tầng 1, mô hình AI, thư viện npm, font, dữ liệu) kèm phiên bản, giấy phép và kho nguồn.
- `CODE_OF_CONDUCT.md`, mẫu pull request, `.github/ISSUE_TEMPLATE/config.yml` (chuyển báo lỗ hổng bảo mật sang `SECURITY.md`, tắt issue trống) và `.env.example` liệt kê mọi biến cấu hình.
- OpenBao 2.7.2 (MPL-2.0) giữ cây chứng thư **mô phỏng** (gốc, CA từng instance, chứng thư người ký gói và người ký giấy) và khoá riêng của người ký; `openbao-init` khởi tạo, mở khoá bằng `OPENBAO_SEAL_KEY`, cấp token cho `app`; `scripts/pki-ceremony.sh <id>` là lễ cấp CA cho instance tỉnh (cần `jq`). Biến mới `PKI_MODE`, `PKI_BASE_URL`, `PKI_WAIT_SECONDS`, `NATIONAL_ROOT_CERT_FILE`, `NATIONAL_ROOT_CERT`, `OPENBAO_WAIT_SECONDS`, `CRL_CACHE_HOURS`, đều có mặc định. ADR 0014 và 0015.
- Kho thủ tục, thẻ Tìm gói: mỗi gói có nhãn "Chữ ký kiểm khi cài"; `GET /api/packages` trả thêm `seen` (nhà phát hành đã có trong sổ của instance).
- Kho thủ tục, thẻ Đã cài: gói đang chạy ghi người ký, dấu vân tay chứng thư, ngày hết hạn, nhãn `Gốc tin cậy mô phỏng`, nhãn `Chưa kiểm được thu hồi` khi lúc nhận chưa có CRL (cho cả lớp quốc gia bên dưới và gói quốc gia đã lấy về), và ghi chú khi chứng thư người ký hết hạn hoặc bị thu hồi sau khi nhận. Hộp cài ghi `Chữ ký hợp lệ · Gốc tin cậy mô phỏng`, thêm `Chưa kiểm được thu hồi` khi chưa kiểm được. Sổ cài ghi lý do `Chưa kiểm được thu hồi` khi gói tỉnh hoặc lớp quốc gia chưa kiểm được thu hồi; lấy về một gói quốc gia chưa kiểm được thu hồi ghi sự kiện mới `lay-ve`.
- Giấy xác nhận tình trạng hôn nhân được ký số bằng chứng thư của UBND phường cấp giấy (chữ ký CAdES tách rời trong PDF, `SubFilter ETSI.CAdES.detached`); khối chữ ký trên giấy in người ký, nhãn `Gốc tin cậy mô phỏng` và thời điểm ký. Người ký của mỗi phường được OpenBao cấp ở lần ký đầu tiên.
- Kiểm giấy ở tỉnh khác: trang `/v/<mã>` thêm phần Chữ ký số; trang `/v` nhận một tệp PDF và gửi tới `POST /public/verify-pdf` (không cần đăng nhập, 10 lần/phút/IP, tệp không được lưu). Kết quả HỢP LỆ, CẦN LƯU Ý hoặc KHÔNG HỢP LỆ kèm người ký, phường, tỉnh, chuỗi chứng thư tới gốc, hạn, thu hồi và nhãn `Gốc tin cậy mô phỏng`; giấy không có trong sổ của instance này vẫn kiểm được chữ ký.
- Kho thủ tục, thẻ **Chữ ký**: danh sách người ký của instance (gói và từng phường) với hạn và trạng thái, nút **Thu hồi** cho người ký phường (`GET /api/pki/signers`, `POST /api/pki/revoke`, vai `designer`). Số sê-ri hiện đầy đủ để chép. OpenBao không trả lời thì chỉ thẻ Chữ ký báo lỗi, các thẻ khác vẫn tải; lỗi của OpenBao trả về 502 với câu chung, không lộ chữ của OpenBao. Chứng thư ký gói thu hồi bằng `scripts/pki-revoke.sh <id> <số sê-ri>`; lệnh này cần `.env.<id>` của [hướng dẫn nhiều instance](docs/guides/nhieu-instance.md), nên không chạy trên stack một instance mặc định, và sau khi thu hồi phải khởi động lại `app` để người ký gói mới được cấp.
- CRL: mỗi instance phát CRL và chứng thư CA của mình ở `/pki/<id>/crl`, `/pki/<id>/ca.pem` (stack giữ gốc thêm `/pki/root/…`), đệm CRL đã kiểm chữ ký vào bảng `api.crl_cache`, tải lại mỗi 15 phút, khi bấm Làm mới ở thẻ Nguồn, sau khi thu hồi và khi kiểm giấy. Bản đệm cũ hơn `CRL_CACHE_HOURS` mà không tải lại được cho kết quả `Chưa kiểm được thu hồi`, trừ khi nó đã ghi chứng thư bị thu hồi.
- Thay gốc tin cậy mô phỏng chỉ bằng `.env` (`NATIONAL_ROOT_CERT` hoặc `NATIONAL_ROOT_CERT_FILE`); chứng thư không phải gốc tự ký làm `app` dừng với câu `NATIONAL_ROOT_CERT không phải chứng thư gốc hợp lệ`. Hướng dẫn `docs/guides/thay-goc-tin-cay.md`.
- `smoke.sh` kiểm OpenBao đã khởi tạo và đã mở khoá; `e2e.sh` kiểm giấy vừa cấp có chữ ký nguyên vẹn, cả qua `POST /public/verify-pdf`; `test-federation.sh` thêm giấy Đồng Nai kiểm ở TP.HCM, sửa một byte PDF, thu hồi, gói ký dưới gốc khác và gốc không hợp lệ.
- Tài liệu chữ ký số: thiết kế và kế hoạch M03 trong `docs/design/`, mục "Chữ ký số và OpenBao" và hạn chế đã biết trong README, phần chữ ký số trong `docs/architecture.md`.

### Changed
- `app` cần `OPENBAO_SEAL_KEY` trong `.env` (qua `openbao`): máy đã có `.env` chạy lại `./scripts/init-env.sh` một lần trước `docker compose up -d`.
- Gói thủ tục định dạng 2 (`dinh_dang: 2`): `manifest.sig` là chữ ký RSA với SHA-256 trên `manifest.yaml`, `manifest.chain.pem` mang chứng thư người ký và CA. Khi cài, chuỗi được kiểm tới gốc tin cậy mô phỏng, vai `goi`, nhà phát hành của CA phải trùng `nha_phat_hanh`, hạn chứng thư và thu hồi theo CRL đã đệm lúc nhận (người ký đã bị thu hồi thì gói bị từ chối), kể cả khi cài lại một gói đã giữ, ví dụ sau khi gỡ; chỉ Quay lại và lớp nền đã giữ được đọc lại mà không kiểm hạn và thu hồi; gói phải đúng từng byte như máy đóng gói viết ra, trừ luồng nén.
- `BFF_CLIENT_SECRET` chuyển vào OpenBao (KV `app/bff`): `app` đọc lúc khởi động và không còn nhận biến này qua môi trường. Biến vẫn ở `.env` vì Keycloak và `openbao-init` cần.
- Kho thủ tục: tin cậy neo vào gốc, không còn neo vào khoá ghim từng nhà phát hành. Thêm nguồn chỉ cần địa chỉ (`POST /api/sources` không còn nhận `fingerprint`); bản xem trước chỉ cho biết mã nguồn tự khai và số gói. Gói của nhà phát hành chưa từng thấy cài được ngay vì chuỗi chứng thư được kiểm khi cài. Bước `verify` của hộp cài đọc "Kiểm chuỗi chứng thư và chữ ký".
- Xuất bản ở Xưởng (`/thiet-ke`) tạo một gói tỉnh ký bằng khoá của instance rồi cài như mọi gói: bản đầu là `1.0.0`, các lần sau tăng số giữa, gói ghi lại gói đã làm gốc. Khi có lớp quốc gia, các ô do lớp quốc gia quyết định bị khoá, ô nào khác giá trị quốc gia thì có nút "Dùng giá trị quốc gia"; lệ phí khác lớp quốc gia phải kèm căn cứ của tỉnh. Thêm phần Luồng xử lý: số giờ từng bước, tổng giờ so với thời hạn giải quyết.
- `npm test` chạy thêm các kiểm thử route (`server/routes/*.test.js`), nên CI và bước build image kiểm cả API của Kho.
- Tài liệu thiết kế chuyển sang `docs/design/`; bỏ kế hoạch của ứng dụng "Giấy xác nhận sinh viên" đã gỡ.

### Fixed
- `scripts/deploy-process.sh` đọc cổng Keycloak và cổng APISIX từ `KEYCLOAK_PORT`, `GATEWAY_PORT` trong `.env` (mặc định 8080, 9080) như `smoke.sh` và `e2e.sh`, thay vì luôn gọi 8080 và 9080.

### Removed
- `PACKAGE_SIGNING_SEED` và `NATIONAL_PUBLIC_KEY`: hạt khoá Ed25519 và khoá quốc gia ghim sẵn không còn ai đọc. `init-env.sh` không sinh hạt nữa, `init-instance.sh` không còn dựng `node:22-alpine` để tính khoá công khai. Dòng thừa trong `.env` cũ vô hại.

### Security
- Gói định dạng 1 (ký Ed25519) bị từ chối với câu `Gói theo định dạng cũ, hãy ký lại bằng chứng thư mới`; nguồn nói dối về nhà phát hành không còn tác dụng vì mỗi gói được kiểm chuỗi chứng thư tới gốc tin cậy mô phỏng.

## [1.0.0] - 2026-11-05

Bản phát hành đầu tiên. Tầng 2 là "Trợ lý thủ tục một cửa phường, xã" cho TP.HCM sau sáp nhập; ứng dụng "Giấy xác nhận sinh viên" trước đó chưa từng được phát hành và đã gỡ (xem Removed).

### Added
- Tầng 1 chạy bằng một lệnh `./scripts/init-env.sh && docker compose up -d`: Keycloak, APISIX, PostgreSQL 17 + pgvector + PostgREST, SeaweedFS, Flowable; mọi image có bản `linux/amd64` và `linux/arm64` (ADR 0011). Cổng APISIX bắt buộc access token Keycloak cho `/data` và `/workflow`.
- Vai trò `citizen`, `officer` (gắn một phường qua thuộc tính `ward_code`), `designer` và các tài khoản thử `dan.an`, `dan.binh`, `canbo.saigon`, `canbo.phucuong`, `quantri`.
- Địa giới TP.HCM: ánh xạ phường, xã cũ → 168 đơn vị cấp xã mới (gồm Bình Dương, Bà Rịa - Vũng Tàu cũ) từ `vietnamadminunits` (MIT), tên phường, xã ngoài TP.HCM để nhận ra câu hỏi ngoài phạm vi; bộ nhận diện địa danh không đoán giữa tên cũ và mới.
- Kho tri thức: các Điều luật đang có hiệu lực cho 4 thủ tục (Luật Hộ tịch 2014, Luật HN&GĐ 2014, NĐ 123/2015, NĐ 23/2015, NĐ 104/2022, NĐ 120/2025, TT 04/2020/TT-BTP, TT 226/2016/TT-BTC, NQ 18/2026/NQ-HĐND TP.HCM) chép nguyên văn từ nguồn chính thức; 4 thủ tục mẫu (1.001193 khai sinh, 1.004873 xác nhận tình trạng hôn nhân, 1.000894 kết hôn, 2.000815 chứng thực bản sao) kèm nguồn Cổng DVC quốc gia.
- Dữ liệu liên kết: URI ổn định `/id/legacy-area`, `/id/area`, `/id/service`, `/id/law` (HTML hoặc JSON-LD, schema.org + Dublin Core), tải cả đồ thị `/id/graph.jsonld`, trang đồ thị từ phường cũ đến căn cứ pháp lý.
- Trợ lý RAG `POST /public/ask` (không cần đăng nhập, 10 câu/phút/IP): tra địa danh trước LLM, phường cũ bị chia thì liệt kê ứng viên để người dân chọn, tên trùng thì hỏi lại quận; truy xuất pgvector với `bge-m3`; câu trả lời bắt buộc có trích dẫn trong tập truy xuất và mọi con số phải có trong đoạn được trích, nếu không thì chuyển cán bộ; câu về phường mới do máy chủ viết; hàng đợi LLM ở BFF.
- Nộp hồ sơ trực tuyến: biểu mẫu sinh từ thủ tục, trợ lý điền sẵn từ lời kể, tệp đính kèm, hồ sơ vào hàng việc của phường có thẩm quyền (`noi-cu-tru`) hoặc phường người dân chọn (`bat-ky`).
- Hàng việc cán bộ một cửa theo phường: ghi chú AI kèm căn cứ (AI không duyệt, không từ chối), Duyệt / Trả lại bổ sung / Từ chối có lý do, câu hỏi chuyển đến từ trợ lý.
- Giấy xác nhận tình trạng hôn nhân: PDF có mã QR, giá trị 6 tháng, sổ ghi chỉ thêm nối chuỗi băm SHA-256 (`api.document_events`), thu hồi kèm lý do, trang kiểm chứng công khai `/v/<mã>` chỉ lộ họ tên viết tắt.
- Trình thiết kế thủ tục (vai trò `designer`): giấy tờ, lệ phí, thời hạn, trường tờ khai kéo thả (SortableJS), căn cứ chọn từ kho điều luật, rào chắn trước khi xuất bản; xuất bản sinh luồng Flowable từ một khuôn BPMN, có ngay trong danh mục, biểu mẫu, URI và chỉ mục của trợ lý; lưu nháp không gỡ bản đang chạy.
- Bộ đánh giá trợ lý 40 ca (`scripts/eval-assistant.sh`, `docs/danh-gia-tro-ly.md`): 35/40 sau khi chỉnh (chỉnh trên cùng bộ ca); so sánh mô hình và đo tải 30 câu đồng thời (`scripts/load-ask.sh`, ADR 0011).
- `scripts/smoke.sh`, `scripts/e2e.sh`, `scripts/test-sql.sh`; CI GitHub Actions (unit test, `reuse lint`, smoke Tầng 1, kiểm thử SQL); tuân thủ REUSE.
- Tài liệu: `docs/architecture.md`, ADR 0001–0011, hướng dẫn thêm thủ tục bằng trình thiết kế, kịch bản demo 15 phút `docs/demo/kich-ban.md`, `CONTRIBUTING.md`, `SECURITY.md`, mẫu issue.

### Changed
- `LLM_CONCURRENCY` và `OLLAMA_NUM_PARALLEL` mặc định 1 (trong mã, compose và `init-env.sh`), ghi vào `.env` cùng `LLM_MODEL`.
- Dự án đổi tên thành VNeGov – Chính Quyền Số (đội HUTECH-FOSS 2026): realm Keycloak `vnegov`, client `vnegov-web`, `vnegov-bff`, `vnegov-gateway`, project Compose và volume `vnegov_*`. Máy đã cài bản thử trước đó phải dựng lại dữ liệu.
- Mọi tệp mã nguồn mở đầu bằng khối header giấy phép Apache-2.0 của dự án (tên dự án, bản quyền HUTECH-FOSS 2026, liên kết kho).

### Removed
- Ứng dụng "Giấy xác nhận sinh viên" (Phòng CTSV): quy trình `xac-nhan-sinh-vien`, bảng `api.students` và hàm luật `check_eligibility`, sàng lọc mục đích/ghi chú bằng AI, bộ đánh giá sàng lọc, `scripts/import-csv.sh`, sinh viên mẫu và tài khoản thử sinh viên/`canbo.ctsv`, tài liệu liên quan. Lịch sử git giữ nguyên.
- Luồng "Đề nghị mua sắm" và "Đăng ký công tác" của bản thử nghiệm đầu: quy trình `de-nghi-mua-sam`, `dang-ky-cong-tac`, bảng `api.budgets`, worker `ai-review`, client `vnegov-agent`, vai trò `nhan-vien`/`truong-phong`/`ke-toan`.

### Security
- `/workflow` và `/workflow-jobs` chỉ nhận token của dịch vụ nền tảng `vnegov-bff`; người dùng không gọi thẳng Flowable được.
- Cán bộ chỉ thấy và xử lý hồ sơ của phường mình; phường lấy từ biến quy trình do BFF đặt, không từ dữ liệu người dân ghi được.
- Lịch sử hội thoại do trình duyệt gửi chỉ giữ lượt của người dùng; trợ lý không tin lượt "assistant" do client gửi.
