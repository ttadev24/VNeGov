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
- Dịch vụ đọc to `tts` (M08 lát 3, PR 1): VieNeu-TTS v3 Turbo chạy bằng onnxruntime trên CPU, giọng mặc định "Adam bựa" (`TTS_VOICE`), chỉ nghe trong mạng Docker; `TTS_MODEL=nano` là bản nhẹ hơn. Mô hình, codec và từng gói Python được ghim và kiểm hash. `compose.no-voice.yml` tắt luôn dịch vụ này, `smoke.sh` kiểm nó khỏe, job CI `voice` build hai ảnh giọng nói trên amd64 và cho `asr` nghe lại một câu do `tts` đọc. Câu trả lời của trợ lý chưa được đọc to trên trang: nút bấm đến ở PR kế tiếp
- Đường đọc to ở máy chủ (M08 lát 3, PR 2): mọi câu trả lời của `POST /public/ask` có thêm `speech`, danh sách các câu cần đọc kèm vị trí trong chữ hiện trên màn hình và một mã đã ký. `GET /public/speech/:token` chỉ đọc câu do chính máy chủ ký (không có đường nào nhận chữ từ trình trên duyệt), và chỉ phát sau khi `asr` nghe lại câu đó khớp chữ định đọc (cùng các số, sai tối đa 15% từ, thử lại 2 lần); câu không qua kiểm thì trả 422 "Câu này mời bạn đọc trên màn hình". Số hiệu văn bản ("Nghị định 123/2015/NĐ-CP" thành "Nghị định số 123 năm 2015 của Chính phủ"), số 0 đứng đầu, "TP.", ngày thiếu năm, mã mẫu tờ khai và đường dẫn được viết lại cho dễ đọc (`app/eval/speech-cases.json`). `/public/voice` trả thêm `tts` và `speak`. Câu chọn phường/quận do máy chủ dựng (`text`), và hai câu hay gặp nhất (không đủ căn cứ, hệ thống bận) được đọc sẵn lúc khởi động
- `scripts/seed-demo.py`: seed dữ liệu demo qua chính API của hệ thống (đóng gói 4 thủ tục, 28 hồ sơ ở mọi trạng thái của luồng ba vai, giấy đã cấp và thu hồi, câu hỏi chuyển đến); dữ liệu bịa.
- Gói xuất bản kèm thư mục `nguon/`: mỗi văn bản luật mà thủ tục dẫn là một tệp PDF trích các điều được dẫn, ghi rõ nguồn gốc (`app/server/legalPdf.js`).
- Trang đăng nhập Keycloak liệt kê các tài khoản thử theo vai (người dân, Một cửa, công chức, lãnh đạo, quản trị), có ô tìm; bấm một tài khoản để điền sẵn tên đăng nhập. Theme ở `platform/keycloak/theme/`, danh sách được test giữ khớp với realm. Mật khẩu không nằm trong trang hay repo.
- Kho thủ tục hiện trạng thái thu hồi của chứng thư người ký (chưa thu hồi, đã thu hồi, chưa kiểm được) ở danh sách và hộp xác nhận cài; gói có chứng thư đã thu hồi không còn nút cài. Gói cài khi chưa đọc được danh sách thu hồi để lại dòng ghi chú trong sổ cài.
- Nhận giọng nói tại chỗ, chữ hiện ngay lúc nói (M08 lát 2): nút micro "chạm để nói" ở ô hỏi của trang chủ. Chạm để bắt đầu, chạm lần nữa để dừng; tự dừng sau 2 giây im lặng hoặc 30 giây. Chữ hiện dần vào ô hỏi mỗi nửa giây khi đang nói, rồi chữ cuối cùng thay vào để sửa; không tự gửi câu hỏi. Dịch vụ `asr` mới (Gipformer 1.5 của G-Group AI Lab, MIT, chạy bằng sherpa-onnx trên CPU, chỉ nghe trong mạng Docker, [ADR 0016](docs/adr/0016-giong-noi-tai-cho.md)); `GET /public/transcribe/live` (WebSocket, 10 kết nối/phút/IP, mỗi lượt tối đa 30 giây), `POST /public/transcribe` (một tệp WAV 16 kHz mono) và `GET /public/voice`. Thư viện mới `@fastify/websocket` (MIT). Hàng đợi riêng, biến mới `ASR_THREADS`, `ASR_MEM_LIMIT`, `ASR_URL`, `ASR_CONCURRENCY`, `VOICE_MAX_WAIT_SECONDS`. Tắt bằng `compose.no-voice.yml`. Nút ẩn khi trang không mở qua HTTPS hoặc `localhost`, hoặc khi `asr` không chạy.
- Thay gốc tin cậy mô phỏng bằng gốc ngoài (M03 việc 12): `scripts/goc-ngoai.sh` sinh CSR cho CA của tỉnh (khoá ở lại trong OpenBao), chứng thư nhận về đặt bằng `PROVINCE_CA_CERT_FILE` cùng `TRUST_ROOTS`, không sửa mã. Hướng dẫn: `docs/guides/thay-goc-tin-cay.md`.
- Thu hồi chứng thư và danh sách thu hồi (CRL, M03 việc 10): mỗi CA phát danh sách ở `/pki/crl/tinh.crl` (gốc ở `/pki/crl/goc.crl`), địa chỉ nằm trong chứng thư. Chứng thư bị thu hồi làm mọi chữ ký của nó không hợp lệ: gói cài mới bị từ chối với *"Chứng thư của «CN» đã bị thu hồi ngày …"* và có dòng `tu-choi` trong sổ, "Kiểm tệp PDF" báo không hợp lệ. Danh sách chỉ đọc lại sau tối đa 30 giây, tải không theo chuyển hướng, tối đa 1 MB và 5 giây; không đọc được thì chỉ cảnh báo, không chặn. `scripts/thu-hoi.sh <instance> <khoá|số seri>` thu hồi bằng AppRole `revoke` chỉ có quyền thu hồi; ứng dụng không có quyền đó. Hướng dẫn: [docs/guides/thu-hoi-chung-thu.md](docs/guides/thu-hoi-chung-thu.md). Biến mới `BAO_REVOKE_ROLE_ID`, `BAO_REVOKE_SECRET_ID` (sinh bởi `init-env.sh`), `PKI_CRL_URL`, `PKI_ROOT_CRL_URL`. **Nâng cấp:** tạo lại stack (AppRole và chính sách chỉ được tạo ở lần khởi tạo đầu của OpenBao).

### Changed
- Yêu cầu người dân bổ sung hồ sơ chỉ phát ra từ bước thẩm định; Một cửa chỉ tiếp nhận (đúng `docs/idea/v1/06`).
- Bí mật hệ thống chuyển vào OpenBao (M03, việc 11): `BFF_CLIENT_SECRET` và hai khoá S3 nằm ở `kv/app`, ứng dụng đọc lúc khởi động bằng AppRole và không còn chúng trong môi trường container. SeaweedFS bật xác thực S3 với danh tính riêng của ứng dụng, chỉ chạm được bucket `attachments`; ứng dụng ký mọi lệnh S3 bằng AWS Signature V4 (`app/server/sigv4.js`, không thêm thư viện). Biến mới `S3_ACCESS_KEY`, `S3_SECRET_KEY` do `scripts/init-env.sh` và `scripts/init-instance.sh` sinh. **Nâng cấp:** tạo lại stack (`docker compose down -v`), vì KV chỉ được ghi ở lần khởi tạo đầu của OpenBao.

### Added
- Giấy kết quả ký số PAdES hai chữ ký (M03, phần 3, theo thiết kế `docs/design/2026-11-07-chu-ky-so-openbao-design.md` mục 7 và 8; phần PAdES dựa trên nhánh `feat/chu-ky-so` của ttadev24, PR #11): người duyệt ký trước bằng chứng thư `urn:vnegov:nguoi-ky:<tỉnh>:<tên đăng nhập>`, UBND phường ký sau bằng `urn:vnegov:co-quan:<tỉnh>:<mã phường>`, mỗi chữ ký là một lần cập nhật gia tăng nên chữ ký đầu vẫn hợp lệ. Khoá ECDSA P-256 nằm trong `transit` của OpenBao và không rời khỏi đó; chứng thư lá cấp ở lần ký đầu của từng người và từng phường. Giấy có họ tên người duyệt in nghiêng màu xanh, hình dấu mô phỏng màu đỏ và chức vụ lấy từ thuộc tính `chuc_vu` của Keycloak (realm mẫu thêm thuộc tính và mapper; chỉ có hiệu lực khi Keycloak khởi tạo từ volume mới). `pdf_sha256` trong sổ là băm của tệp đã ký.
- "Kiểm tệp PDF": `POST /public/verify-pdf` (PDF tối đa `VERIFY_PDF_MAX_MB`, mặc định 5 MB, 10 lần mỗi phút) kiểm chữ ký bằng chính chữ ký, không tra CSDL và không lưu tệp: đúng hai chữ ký (người ký rồi cơ quan), cùng một CA tỉnh và đúng phạm vi `<tỉnh>`, chuỗi lên gốc trong `TRUST_ROOTS`, chữ ký sau cùng phủ toàn tệp. Nhãn "Gốc tin cậy mô phỏng" luôn đi kèm kết quả. Giấy ký bằng phần mềm khác dưới cùng gốc vẫn kiểm được (kiểm CMS theo chuẩn, không đòi CMS giống hệt bản của VNeGov).
- Thư viện pkijs 4.0.1 và asn1js 4.0.0 (BSD-3-Clause) để dựng và đọc CMS; không thêm `@signpdf/*`: gói `placeholder-plain` kéo theo pdfkit và hơn một trăm gói con.
- `scripts/ky-goi-ngoai.sh <thư-mục-thủ-tục> <mã-ngoai-…> <tên> <thư-mục-ra> [tệp-khoá]`: nhà phát hành ngoài gốc tự ký một thư mục thủ tục bằng khoá Ed25519 riêng (sinh lần đầu vào tệp khoá quyền 600, mặc định cạnh thư mục ra, không bao giờ trong thư mục được phục vụ), ghi gói, `catalog.jsonld` và `catalog.jsonld.sig` vào `<thư-mục-ra>/packages/` rồi in dấu vân tay. Chạy bằng image `app` đã build (`VNEGOV_APP_IMAGE`, mặc định `vnegov-app`), máy không cần Node. Chỉ nhận mã bắt đầu bằng `ngoai-`. `compose.ngoai.yml` phục vụ thư mục đó qua nginx 1.30.6 trên mạng `vnegov-federation`.
- Kho và Xưởng cho biết ai đã ký: mỗi gói trong Kho ghi "Ký bởi <cơ quan>" (kèm chuỗi chứng thư và hạn chứng thư khi cài, chip "Gốc mô phỏng"), nhà phát hành ngoài gốc tin bằng dấu vân tay hoặc có nút "Tin cậy nhà phát hành"; thẻ Nguồn ghi người ký danh mục, cảnh báo danh mục chưa ký hoặc chưa được làm mới; hộp xuất bản ở Xưởng ghi chứng thư sẽ dùng để ký.
- Gói tự ký lại khi đổi chứng thư Sở: mỗi ngày instance kiểm chứng thư nhà phát hành của Sở (OpenBao cấp lại khi còn dưới 30 ngày) rồi ký lại mọi gói chính nó phát hành còn mang chứng thư cũ, giữ nguyên `manifest.yaml`. Instance khác, sau mỗi lần làm mới nguồn, thay bản đang giữ bằng bản ký lại có chứng thư dài hạn hơn trong danh mục, sau khi kiểm như cài mới.
- Danh mục gói (`/packages/catalog.jsonld`) có `dcterms:modified`, `x:manifestSha256` và `x:chain` cho từng gói, và được ký: `GET /packages/catalog.jsonld.sig` trả `{ sha256, signature, chain }` trên đúng byte danh mục (Nguồn quốc gia ký một lần lúc khởi động). Danh mục không còn `x:publicKey` gốc, trừ gói `ngoai-` mang khoá riêng của nhà phát hành.
- OpenBao 2.7.2 trong Tầng 1 (`openbao`, không mở cổng ra máy chủ): tự mở khoá bằng khoá tĩnh `OPENBAO_SEAL_KEY` và tự cấu hình lần chạy đầu (engine `transit`, `pki-tinh`, `kv`, AppRole `app`, chính sách `vnegov-app`; gốc `Gốc VNeGov (mô phỏng)` chỉ khi `OPENBAO_OWNS_ROOT=true`). `init-env.sh` sinh `OPENBAO_SEAL_KEY`, `BAO_APP_ROLE_ID`, `BAO_APP_SECRET_ID`; bản cài cũ chạy lại `./scripts/init-env.sh` trước `docker compose up`. Chính sách `vnegov-app` cấm các đường PKI trả khoá riêng ra ngoài, ký vượt vai (`sign-verbatim`) hay sinh gốc thứ hai. `smoke.sh` kiểm két, gốc và các lệnh cấm đó. ADR 0014. `smoke.sh` còn kiểm `/packages/catalog.jsonld.sig` trả 200 và băm trong đó khớp đúng byte danh mục.
- Cây chứng thư liên thông ba instance: gốc mô phỏng nằm trong OpenBao của Nguồn quốc gia (`compose.source.yml`), mỗi tỉnh xin ký CA tỉnh qua mạng `vnegov-federation` bằng AppRole riêng, chỉ xin được đúng tên `CA <tên tỉnh> (mô phỏng)`, URI `urn:vnegov:tinh:<id>` và `pathlen:0` của chính nó (`platform/openbao/quoc-gia/federation.hcl`). Nguồn quốc gia có chứng thư `Bộ Tư pháp (mô phỏng)`. Mọi instance phát `GET /pki/goc.crt` (gốc) và `GET /pki/tinh.crt` (CA tỉnh; Nguồn quốc gia chỉ phát `goc.crt`). `init-instance.sh` sinh khoá OpenBao, AppRole liên thông và `TRUST_ROOTS` cho từng instance, cảnh báo khi gốc đã ghi khác gốc hiện tại. `test-federation.sh` kiểm cây chứng thư.
- Kho thủ tục (`/kho`, vai `designer`): thủ tục đóng thành gói `.tar.gz` ký số, gồm lớp quốc gia và lớp tỉnh. Bốn thẻ Tìm gói, Đã cài, Cập nhật, Nguồn: tìm gói trên các nguồn đang bật, cài với bảy bước có đồng hồ đếm giây, lấy về gói quốc gia, tải gói từ máy (USB), thêm nguồn bằng URL. Gói của nhà phát hành chưa tin cậy, gói bị sửa hay sai rào chắn (căn cứ không nguyên văn, tổng số giờ vượt thời hạn) bị từ chối và ghi vào sổ cài nối chuỗi băm. Mỗi instance phát lại danh mục `/packages/catalog.jsonld` và mọi gói nó giữ, nên vẫn cài được khi Nguồn quốc gia tắt.
- Kho thủ tục, thẻ Đã cài: gói đang chạy, gói nó dựa trên, ngày cài, lịch hẹn nâng cấp; nhóm "Chưa đóng gói" và "Chưa có lớp tỉnh". Thẻ Cập nhật đếm các bản mới, nút So sánh mở màn hình so sánh hai phiên bản theo nghiệp vụ (`GET /api/packages/compare`): lớp quốc gia thay đổi, lớp tỉnh giữ nguyên kèm nhãn "Tỉnh ghi đè", hai đoạn trích của căn cứ đổi, rào chắn báo đỏ khoá nút Nâng cấp. Nâng cấp ngay hoặc hẹn từ một ngày không sớm hơn ngày hiệu lực.
- Kho thủ tục, thẻ Đã cài: nút **Quay lại** (chỉ hiện khi có bản trước, cài lại gói trước đó, ghi sự kiện `quay-lai`) và nút **Gỡ** (`POST /api/packages/rollback`, `POST /api/packages/remove`), đều qua hộp xác nhận. Gỡ đặt thủ tục về nháp nên biến khỏi danh mục của người dân và khỏi trợ lý, xoá lịch hẹn, ghi sự kiện `go`; hồ sơ đã nộp đi tiếp, tệp gói và bản nháp ở Xưởng được giữ, cài lại cùng phiên bản được.
- Kho thủ tục, thẻ Đã cài: nút **Huỷ hẹn** cạnh lịch hẹn nâng cấp (`POST /api/packages/unschedule`, qua hộp xác nhận) xoá lịch hẹn và ghi sự kiện `tu-choi` có lý do. Bộ đếm bỏ lịch hẹn lớp quốc gia thấp hơn lớp đang ghép, ghi một sự kiện `tu-choi`, thay vì thử lại mỗi giờ mãi mãi.
- Kho thủ tục, thẻ Tìm gói: nút **Cài từ tệp** nhận gói `.tar.gz` (tối đa 10 MB) tải về từ nơi khác, qua cùng hộp cài bảy bước và nút Cài đè như cài từ danh mục. Thẻ Đã cài: liên kết **Tải về** lấy tệp gói đang chạy, để chuyển cho tỉnh khác (`GET /packages/<tệp>`).
- Kho thủ tục, thẻ Tìm gói: mỗi gói ghi "Có ít nhất N tỉnh trong các nguồn bạn biết", đếm các nhà phát hành tỉnh (không tính nguồn quốc gia) có thủ tục cùng mã trong danh mục các nguồn đang bật, cộng instance này nếu đang chạy gói của chính mình. Mục danh mục hỏng bị bỏ qua thay vì làm hỏng cả danh sách.
- `scripts/test-federation.sh` chạy kịch bản liên thông trên ba stack (Nguồn quốc gia, TP.HCM, Đồng Nai), gồm cả luật quốc gia đổi thời hạn: nâng cấp, hẹn nâng cấp do bộ hẹn giờ chạy, quay lại, gỡ, hồ sơ đã nộp vẫn được duyệt. Kịch bản kiểm cả chữ ký gói: thêm nguồn tỉnh chỉ bằng URL, gói sửa một byte `manifest.yaml` hay ký sai phạm vi bị từ chối và ghi sổ, nhà phát hành ngoài gốc ký bằng `ky-goi-ngoai.sh` cài được theo dấu vân tay (cả qua mirror sau khi tin cậy), TP.HCM vẫn phát hành khi Nguồn quốc gia tắt, danh mục cũ bị bỏ như phát lại.
- Chạy nhiều instance trên một máy: `scripts/init-instance.sh` sinh `.env.quoc-gia`, `.env.hcm`, `.env.dong-nai` (cổng, bí mật, địa chỉ Keycloak riêng); `compose.instance.yml` nối các stack qua mạng `vnegov-federation`, `compose.no-llm.yml` cho stack mượn Ollama của stack khác. Cổng, địa chỉ công khai, tệp realm và tệp địa giới đọc từ biến môi trường, mặc định giữ nguyên cài đặt một instance. `smoke.sh`, `test-sql.sh`, `e2e.sh` nhận `ENV_FILE`. Hướng dẫn ở `docs/guides/nhieu-instance.md`.
- Địa giới Đồng Nai (`app/data/areas-dong-nai.csv`, 95 phường, xã mới) và realm Keycloak `realm-dong-nai.json` với `dan.dongnai`, ba tài khoản ba vai `motcua.dongnai`, `congchuc.dongnai`, `lanhdao.dongnai` (Phường Biên Hòa, 26068) và `quantri.dongnai`. `scripts/build-areas.mjs` nhận `--province` và `--out`.
- Kho thủ tục: bộ đếm 60 giây trong BFF nâng cấp các gói đã đến ngày hẹn (ngày lỡ lúc máy tắt được áp dụng ở lần kiểm tra kế tiếp; lịch lỗi thử lại tối đa mỗi giờ) và làm mới danh mục các nguồn mỗi 15 phút.
- Tài liệu gói thủ tục: ADR 0013 (định dạng gói mở, ký Ed25519 tối thiểu, nguồn kiểu apt), phần "Gói thủ tục và Kho" trong `docs/architecture.md`, mục Kho thủ tục, biến môi trường mới và hạn chế đã biết trong README.
- `COPYRIGHT.md`: mọi thành phần bên thứ ba (dịch vụ Tầng 1, mô hình AI, thư viện npm, font, dữ liệu) kèm phiên bản, giấy phép và kho nguồn.
- `CODE_OF_CONDUCT.md`, mẫu pull request, `.github/ISSUE_TEMPLATE/config.yml` (chuyển báo lỗ hổng bảo mật sang `SECURITY.md`, tắt issue trống) và `.env.example` liệt kê mọi biến cấu hình.
- Ba vai của phường `mot-cua` (tiếp nhận, trả kết quả, nhận câu hỏi chuyển đến), `cong-chuc` (thẩm định kèm "AI lưu ý", yêu cầu bổ sung, từ chối, xác minh) và `lanh-dao` (ký duyệt hoặc trả về kèm lý do, thu hồi giấy), thay cho vai `officer`. Mỗi phường thử có ba tài khoản `motcua.*`, `congchuc.*`, `lanhdao.*` (Sài Gòn, Phú Cường, Đồng Nai) thay cho `canbo.*`. Keycloak chỉ nạp realm khi volume còn trống: máy đã chạy bản cũ phải xóa volume và dựng lại; hồ sơ nộp trước bản này không được hỗ trợ.
- Luồng xử lý chạy thật theo `luong.yaml`: BPMN sinh từ các bước `tiep-nhan` (Một cửa), `tham-dinh` (Công chức), `ky` (Lãnh đạo), thêm `tra-ket-qua` (Một cửa) tuỳ chọn, và một nhánh xác minh tuỳ chọn `xac_minh` (Công chức, số giờ riêng); bước lạ hay sai vai bị rào chắn từ chối. Yêu cầu bổ sung quay về đúng bước đã yêu cầu và thời gian người dân chờ không tính vào hạn; Lãnh đạo trả về bắt buộc ghi lý do, công chức thấy lý do ở việc kế tiếp và hạn hồ sơ không đặt lại; Lãnh đạo không ký hồ sơ do chính tài khoản đó thẩm định.
- Đồng hồ hạn theo giờ làm việc trên màn hình cán bộ: mỗi việc ghi "Còn 5 giờ" hoặc "Quá hạn 1 giờ", đổi màu cảnh báo khi còn không quá 1 giờ. Hạn bước và hạn hồ sơ (`deadlineAt`) tính lúc đọc từ luồng `flow` ghi lúc nộp, nên nâng cấp gói không đổi hạn hồ sơ đã nộp; chọn xác minh cộng giờ của nhánh một lần.
- Biến môi trường `WORK_HOURS` (mặc định `07:30-11:30,13:30-17:00`), `WORK_DAYS` (`1-5`), `WORK_TZ` (`Asia/Ho_Chi_Minh`) cho lịch giờ làm việc; xem `.env.example`.
- `e2e.sh` chạy hồ sơ của cả bốn thủ tục mẫu qua ba vai trên Flowable thật: tiếp nhận, thẩm định, ký, trả kết quả; bổ sung quay về đúng bước đã yêu cầu; nhánh xác minh cộng giờ một lần; lãnh đạo trả về không đặt lại hạn; đồng hồ hạn ở ba trạng thái; vai sai và phường khác bị từ chối; chỉ lãnh đạo thu hồi giấy. `test-federation.sh` dùng ba tài khoản Đồng Nai.
- Tin cậy một nhà phát hành `ngoai-` thấy trong danh mục mirror của tỉnh khác: `POST /api/publishers/trust` (vai `designer`) ghim khoá sau khi dấu vân tay khớp; chỉ nhận mã `ngoai-`, khoá đã ghim không thay được.

### Changed
- Một ngày làm việc là số giờ của lịch làm việc (mặc định 7,5 giờ, không còn 8): `P1D` là 7,5 giờ, số giờ mỗi bước là bội của 0,5 và tổng không vượt thời hạn; luồng mặc định chia 1/4 - 1/2 - 1/4 làm tròn 0,5 giờ. Thủ tục và gói dựng với 8 giờ phải dựng lại.
- Thủ tục mẫu Đăng ký kết hôn (1.000894) có nhánh xác minh 30 giờ làm việc: khi cần xác minh điều kiện kết hôn, thời hạn không quá 05 ngày làm việc (Luật Hộ tịch Điều 18 khoản 2), nên bước Thẩm định có lựa chọn "Chuyển xác minh".
- Giấy xác nhận được cấp khi `lanh-dao` ký duyệt và chỉ `lanh-dao` thu hồi; cả ba vai của phường xem được danh sách giấy của phường mình.
- `.env` có thêm khoá OpenBao: chạy lại `scripts/init-env.sh` hoặc `scripts/init-instance.sh`; `init-instance.sh` giờ cần Docker đang chạy.
- Gói và danh mục ký bằng khoá trong OpenBao kèm chuỗi chứng thư, nên `.env` không còn hạt khoá ký gói và khoá công khai của Bộ: `init-env.sh`, `init-instance.sh` không sinh chúng nữa, Compose không đòi chúng, `.env` cũ còn hai biến này thì vô hại.
- Xuất bản ở Xưởng (`/thiet-ke`) tạo một gói tỉnh ký bằng khoá của instance rồi cài như mọi gói: bản đầu là `1.0.0`, các lần sau tăng số giữa, gói ghi lại gói đã làm gốc. Khi có lớp quốc gia, các ô do lớp quốc gia quyết định bị khoá, ô nào khác giá trị quốc gia thì có nút "Dùng giá trị quốc gia"; lệ phí khác lớp quốc gia phải kèm căn cứ của tỉnh. Thêm phần Luồng xử lý: số giờ từng bước, tổng giờ so với thời hạn giải quyết.
- Kho thủ tục, thẻ Nguồn: nguồn có danh mục ký bằng chuỗi chứng thư (kể cả Nguồn quốc gia) hoặc chưa ký được thêm chỉ bằng URL; chỉ nguồn `ngoai-` còn cần đối chiếu dấu vân tay. `GET /api/sources` trả thêm ngày ký, người ký và cờ `stale` khi danh mục cũ hơn 7 ngày. Danh mục của mỗi instance và của Nguồn quốc gia được ghi ngày từ đầu mỗi ngày (giờ Việt Nam) dù không có gói mới, nên nguồn ít đăng gói không bị báo là chưa làm mới.
- `npm test` chạy thêm các kiểm thử route (`server/routes/*.test.js`), nên CI và bước build image kiểm cả API của Kho.
- Tài liệu thiết kế chuyển sang `docs/design/`; bỏ kế hoạch của ứng dụng "Giấy xác nhận sinh viên" đã gỡ.
- Image Docker ghim về tag bản vá: `pgvector/pgvector:0.8.7-pg17`, `quay.io/keycloak/keycloak:26.0.8`, `node:22.23.4-alpine`, `alpine:3.22.8`. Trước đây các tag `pg17`, `26.0`, `22-alpine`, `3.22` tự trôi sang bản mới mỗi lần pull.

### Removed
- Vai `officer` và các tài khoản `canbo.saigon`, `canbo.phucuong`, `canbo.dongnai`.
- Mẫu BPMN một bước dùng chung cho mọi thủ tục (`app/processes/template`); BPMN nay sinh từ luồng của từng thủ tục.

### Fixed
- `scripts/deploy-process.sh` đọc cổng Keycloak và cổng APISIX từ `KEYCLOAK_PORT`, `GATEWAY_PORT` trong `.env` (mặc định 8080, 9080) như `smoke.sh` và `e2e.sh`, thay vì luôn gọi 8080 và 9080.

### Security
- Kho thủ tục, thẻ Nguồn: danh mục của nguồn được kiểm chữ ký (chuỗi chứng thư đúng phạm vi, hoặc Ed25519 cho mã `ngoai-`); bản cũ hơn bản đã nhận bị bỏ như phát lại, bản ký lúc quá một ngày ở tương lai bị bỏ, nguồn từng ký không được gửi lại danh mục chưa ký; danh mục của Nguồn quốc gia và của chính instance chỉ được nhận khi ký bằng chứng thư; mọi lần bỏ giữ bản đệm. Thêm nguồn hỏng giữa chừng không để lại khoá đã ghim.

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
