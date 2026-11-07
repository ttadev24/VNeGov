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
# VNeGov – Chính Quyền Số

Bài dự thi OLP Phần mềm Nguồn mở 2026: *Xây dựng Hệ điều hành Chuyển đổi số bằng Công nghệ Lõi nguồn mở*.

- **Tầng 1 – Nền tảng dịch vụ lõi (headless, không có UI):** định danh/SSO, cổng API, quản trị dữ liệu có cấu trúc và phi cấu trúc, động cơ quy trình, bí mật và chứng thư số (mô phỏng).
- **Tầng 2 – Ứng dụng "Trợ lý thủ tục một cửa phường, xã" (TP.HCM sau sáp nhập):** người dân hỏi bằng tiếng Việt và nhận câu trả lời có trích dẫn điều luật, nộp hồ sơ điền sẵn; AI ghi chú kèm căn cứ cho cán bộ một cửa, cán bộ quyết định; giấy xác nhận tình trạng hôn nhân có mã QR và chữ ký số của UBND phường, kiểm được cả ở tỉnh khác (gốc tin cậy mô phỏng); cán bộ nghiệp vụ thêm thủ tục mới bằng trình thiết kế, không cần lập trình viên; thủ tục làm xong ở một tỉnh đóng thành gói ký số để tỉnh khác cài từ Kho thủ tục.

## Vấn đề giải quyết

**1. Nỗi đau cụ thể là gì?** Từ 01/7/2025 cả nước còn 34 tỉnh, thành phố và 3.321 đơn vị hành chính cấp xã, không còn cấp huyện (Quyết định 19/2025/QĐ-TTg về danh mục và mã số đơn vị hành chính). TP.HCM mới gộp TP.HCM, Bình Dương và Bà Rịa - Vũng Tàu: theo dữ liệu dùng ở đây, 441 phường, xã cũ nay thuộc 168 đơn vị cấp xã mới, trong đó 47 phường, xã cũ bị chia cho hai đơn vị mới trở lên. Người dân không biết phường cũ của mình nay là phường nào, thủ tục nộp ở đâu, cần giấy tờ gì, lệ phí bao nhiêu, căn cứ văn bản nào; cán bộ một cửa phải trả lời lặp lại những câu đó.

**2. Có gì mới?** Tra cứu địa danh mới thôi là chưa đủ. Hệ thống nối liền một chuỗi: *địa danh cũ → phường mới → thủ tục → giấy tờ, lệ phí, thời hạn kèm điều luật → hồ sơ điền sẵn → cán bộ duyệt → kết quả có QR kiểm chứng*.

1. **Trả lời bắt buộc có căn cứ:** mỗi khẳng định về giấy tờ, lệ phí, thời hạn gắn với một Điều luật hoặc thủ tục vừa truy xuất; BFF kiểm tra trích dẫn và mọi con số, không đạt thì trả đúng câu "Tôi chưa có căn cứ để trả lời, đã chuyển câu hỏi cho cán bộ." và chuyển câu hỏi cho cán bộ.
2. **Không đoán phường:** địa danh được tra bằng dữ liệu địa giới trước khi gọi LLM. Phường cũ bị chia thì liệt kê các phường mới (đánh dấu phường mặc định) để người dân tự chọn; tên trùng thì hỏi lại quận, huyện.
3. **AI không duyệt hồ sơ:** AI chỉ ghi chú và cảnh báo kèm căn cứ; cán bộ một cửa duyệt, trả lại bổ sung hoặc từ chối.
4. **Thủ tục mới không cần lập trình:** trình thiết kế sinh biểu mẫu, luồng Flowable, URI dữ liệu liên kết và chỉ mục cho trợ lý ngay khi xuất bản.

**3. Có dễ triển khai không?** Một lệnh cài (`./scripts/init-env.sh && docker compose up -d`), mô hình AI chạy cục bộ (không gửi câu hỏi của người dân ra ngoài), đã cài sạch và chạy thử trên `linux/amd64`; mọi image đều có bản `linux/arm64` nhưng chưa chạy thử trên máy arm64 (xem danh sách kiểm tra trong [ADR 0011](docs/adr/0011-arm64-va-mo-hinh.md)). Dữ liệu địa giới, điều luật và thủ tục nằm trong kho mã dưới dạng tệp có nguồn, nạp lại được.

### Ba chủ đề OLP trong một chuỗi

| Kỳ OLP | Công nghệ | Ở đâu trong hệ thống |
|---|---|---|
| 2023 | LLM + RAG | Trợ lý hỏi đáp (`app/server/assistant.js`, `rag.js`): pgvector, embedding `bge-m3`, LLM `qwen3:4b-instruct` qua Ollama, trích dẫn bắt buộc ([ADR 0009](docs/adr/0009-rag-trich-dan.md)). AI ghi chú hồ sơ cho cán bộ (`notes.js`) |
| 2024 | Low-code | Trình thiết kế thủ tục (`/thiet-ke`, `app/server/designer.js`): giấy tờ, lệ phí, thời hạn, trường tờ khai kéo thả, căn cứ chọn từ kho điều luật; sinh luồng Flowable từ một mẫu BPMN ([ADR 0010](docs/adr/0010-thiet-ke-thu-tuc.md)) |
| 2025 | Dữ liệu mở liên kết | Địa giới, thủ tục, điều luật có URI ổn định `/id/legacy-area/<mã>` (phường cũ), `/id/area/<mã>`, `/id/service/<mã>`, `/id/law/<số hiệu>/dieu-<n>` (HTML hoặc JSON-LD theo `Accept`), từ vựng schema.org + Dublin Core, tải cả đồ thị tại `/id/graph.jsonld`, trang đồ thị `#/do-thi` ([ADR 0008](docs/adr/0008-json-ld.md)) |

### Nguồn

Dữ liệu (chi tiết, cách sinh lại và các điểm cần xác minh: [app/data/README.md](app/data/README.md)):

| Dữ liệu | Nguồn | Giấy phép |
|---|---|---|
| Ánh xạ phường, xã cũ → mới (`app/data/areas-hcm.csv`, `areas-dong-nai.csv`, `areas-vn-names.csv`) | [tranngocminhhieu/vietnamadminunits](https://github.com/tranngocminhhieu/vietnamadminunits), tệp `convert_legacy_2025_with_location_and_default_ward.csv`, commit `7fac8c4` | MIT (`LICENSES/MIT.txt`) |
| Điều luật (`app/data/laws/*.json`): Luật Hộ tịch 2014, Luật Hôn nhân và gia đình 2014, NĐ 123/2015, NĐ 23/2015, NĐ 104/2022, NĐ 120/2025, TT 04/2020/TT-BTP, TT 226/2016/TT-BTC, NQ 18/2026/NQ-HĐND TP.HCM | Chép nguyên văn từ Công báo, vanban.chinhphu.vn, văn bản hợp nhất của Bộ Tư pháp và trang HĐND TP.HCM (`sourceUrl` trong từng tệp, kiểm tra hiệu lực 04/11/2026). Không dùng các bộ dữ liệu Hugging Face nêu trong đặc tả. TT 226/2016 lấy chữ từ Lawgical.vn (nguồn thứ cấp) vì bản PDF chính thức là bản quét | Văn bản quy phạm pháp luật không thuộc đối tượng bảo hộ quyền tác giả; tệp JSON theo Apache-2.0 |
| Bốn thủ tục (`app/data/services/*.jsonld`): 1.001193 khai sinh, 1.004873 xác nhận tình trạng hôn nhân, 1.000894 kết hôn, 2.000815 chứng thực bản sao | Trang thủ tục trên Cổng Dịch vụ công quốc gia (vpcp.dichvucong.gov.vn, `dcterms:source` trong từng tệp, đọc 04/11/2026) | Thông tin công khai; tệp theo Apache-2.0 |

**Cần xác minh trước buổi demo (người có chuyên môn pháp lý):** văn bản sửa đổi ban hành sau các bản hợp nhất 01/2026 chưa rà soát hết (đối chiếu NĐ 123/2015 và NĐ 23/2015 trên vbpl.vn); thời hạn "không quá 23 ngày" khi phải xác minh của thủ tục xác nhận tình trạng hôn nhân không tìm được căn cứ nên không đưa vào; cách hiểu quy tắc "sau 15 giờ" (Luật Hộ tịch Điều 5 khoản 3) cho khai sinh và kết hôn; mức lệ phí khi nộp trực tuyến (NQ 18/2026 chỉ nói nộp trực tiếp và bưu chính). Luật Hộ tịch 03/2026/QH16 thay Luật 60/2014/QH13 từ 01/3/2027, khi đó phải thay toàn bộ căn cứ hộ tịch. Danh sách đầy đủ ở mục "Cần xác minh" của [app/data/README.md](app/data/README.md).

Phạm vi và quyết định thiết kế: [docs/design/2026-11-04-mot-cua-phuong-xa-design.md](docs/design/2026-11-04-mot-cua-phuong-xa-design.md).

## Kiến trúc Tầng 1

| Dịch vụ lõi | Thành phần | Giấy phép |
|---|---|---|
| Định danh, SSO | Keycloak 26 | Apache-2.0 |
| Cổng API (zero-trust) | Apache APISIX 3.11 | Apache-2.0 |
| Dữ liệu có cấu trúc + API tự sinh | PostgreSQL 17 + pgvector, PostgREST 12 | PostgreSQL, MIT |
| Dữ liệu phi cấu trúc (S3) | SeaweedFS 3.80 | Apache-2.0 |
| Quy trình (BPMN) | Flowable REST 7.1 | Apache-2.0 |
| Bí mật, chứng thư số (mô phỏng) | OpenBao 2.7 | MPL-2.0 |

Mọi lời gọi từ bên ngoài đi qua cổng `:9080` và phải có access token của Keycloak:

| Đường dẫn | Chuyển tới |
|---|---|
| `/data/*` | PostgREST, schema `api` (PostgREST tự kiểm tra lại token và áp row-level security theo claim `role`) |
| `/workflow/*` | Flowable REST API, **chỉ nhận token của dịch vụ nền tảng** (`vnegov-bff`) |
| `/workflow-jobs/*` | Flowable external worker API (worker AI lấy việc ở đây), chỉ dịch vụ nền tảng |

Tầng 1 không biết gì về phường, xã hay thủ tục: mọi nghiệp vụ nằm trong `app/`.

## Tầng 2: Trợ lý thủ tục một cửa

```
Trình duyệt / điện thoại (Next.js + keycloak-js)
   │  không đăng nhập: hỏi đáp, danh mục, /id/..., /v/<mã>
   │  đăng nhập: nộp hồ sơ, hàng việc cán bộ, trình thiết kế
   ▼
BFF (Fastify, :8000) ──token người dùng──▶ /data      (RLS theo người nộp, phường của cán bộ)
   │                 ──token vnegov-bff───▶ /workflow  (BFF kiểm tra vai trò và phường trên từng task)
   ├─ Trợ lý: tra địa giới → pgvector (bge-m3) → qwen3:4b-instruct → kiểm tra trích dẫn và con số
   ├─ OpenBao (chỉ trong mạng của stack, token riêng của app): chứng thư, khoá người ký, bí mật
   └─ Worker ──token vnegov-bff──▶ /workflow-jobs (ghi chú AI cho cán bộ, cấp giấy có QR và chữ ký số)
```

- **Trợ lý** (`POST /public/ask`, không cần đăng nhập, giới hạn 10 câu/phút/IP, hàng đợi LLM ở BFF): bước địa danh chạy trước LLM; câu trả lời chỉ dùng các đoạn vừa truy xuất (Điều luật chia theo khoản, mô tả thủ tục, địa giới); trích dẫn hiện thành liên kết tới URI của Điều luật hoặc thủ tục. Câu hỏi chuyển cán bộ nằm ở tab "Câu hỏi chuyển đến" của cán bộ.
- **Nộp hồ sơ:** nút "Tạo hồ sơ" mở biểu mẫu của thủ tục, trợ lý điền sẵn từ lời kể; người dân sửa rồi gửi. Thủ tục `noi-cu-tru` vào hàng việc của phường nơi cư trú, `bat-ky` (chứng thực) người dân tự chọn phường.
- **Cán bộ một cửa** (`/can-bo`) chỉ thấy hồ sơ của phường mình: cột "AI lưu ý" kèm căn cứ, quyết định Duyệt / Trả lại bổ sung / Từ chối (hai lựa chọn sau cần lý do).
- **Kết quả:** thủ tục xác nhận tình trạng hôn nhân sinh PDF có mã QR và chữ ký số của UBND phường (mục "Chữ ký số và OpenBao" dưới đây), giá trị 6 tháng (NĐ 123/2015 Điều 23); mỗi lần cấp và thu hồi là một sự kiện trong sổ chỉ thêm `api.document_events` (chuỗi băm SHA-256, trigger chặn sửa và xóa). Trang công khai `/v/<mã>` báo Hợp lệ / Hết hạn / Đã thu hồi và chỉ lộ họ tên viết tắt. Ba thủ tục còn lại cho kết quả là trạng thái hồ sơ, không sinh giấy giả lập bản chính hộ tịch.
- **Trình thiết kế** (`/thiet-ke`): rào chắn không cho xuất bản thủ tục thiếu giấy tờ bắt buộc hoặc thiếu căn cứ có trong kho điều luật; lưu nháp không gỡ bản đang chạy; xuất bản là có ngay trong danh mục, biểu mẫu, URI và câu trả lời của trợ lý.

Kiến trúc đầy đủ, luồng token và luồng một hồ sơ: [docs/architecture.md](docs/architecture.md).

## Kho thủ tục và gói thủ tục

Một thủ tục làm xong ở một tỉnh cài được ở tỉnh khác như cài một gói phần mềm: tìm, cài, tùy biến, cập nhật khi luật đổi, quay lại, gỡ, tải về. Trang `/kho` (vai `designer`, ví dụ `quantri`) có năm thẻ: **Tìm gói**, **Đã cài**, **Cập nhật**, **Nguồn**, **Chữ ký**. Quyết định thiết kế: [ADR 0013](docs/adr/0013-goi-thu-tuc-mo.md); chi tiết kỹ thuật: [docs/architecture.md](docs/architecture.md#gói-thủ-tục-và-kho).

- **Gói** là một tệp `.tar.gz` mở, tên `<mã>-<nhà phát hành>-<phiên bản>.tar.gz`, có hai lớp. Lớp quốc gia (`thu-tuc.yaml`: giấy tờ, thời hạn, lệ phí, căn cứ kèm đoạn trích) do cơ quan trung ương phát hành; lớp tỉnh (`luong.yaml`, `to-khai.yaml`, `giay-ket-qua.yaml`, `ghi-de.yaml`) do tỉnh soạn trên lớp quốc gia. `manifest.yaml` ghi định dạng (`dinh_dang: 2`), mã, phiên bản, nhà phát hành, ngày hiệu lực và băm sha256 từng tệp; `manifest.sig` là chữ ký RSA với SHA-256 (base64) tách rời trên đúng các byte của `manifest.yaml`; `manifest.chain.pem` là chứng thư người ký và chứng thư CA của nhà phát hành. BPMN không nằm trong gói, máy sinh lúc cài. Bản nháp JSON Schema của từng tệp: `docs/spec/goi-thu-tuc/`.
- **Cài** đi qua một đường duy nhất gồm bảy bước (tải gói, kiểm băm và chữ ký, kiểm cấu trúc, ghép hai lớp, rào chắn, triển khai lên Flowable, ghi sổ), có đồng hồ đếm giây. Gói bị sửa dù một byte nội dung, gói có chuỗi chứng thư không về tới gốc tin cậy mô phỏng của instance, gói mà người ký đã hết hạn hoặc đã bị thu hồi lúc nhận, gói có căn cứ không nguyên văn trong kho luật hoặc tổng số giờ vượt thời hạn đều bị từ chối và ghi vào sổ cài nối chuỗi băm. Gói tải từ máy (USB) bị kiểm y như gói tải qua mạng.
- **Nguồn kiểu apt:** mỗi instance công bố `/packages/catalog.jsonld` (DCAT trên JSON-LD) và phát lại mọi gói nó đang giữ, nên tỉnh vẫn cài được của nhau khi Nguồn quốc gia tắt. Thêm nguồn chỉ cần địa chỉ: nguồn chỉ là đường vận chuyển, mỗi gói được kiểm chuỗi chứng thư tới gốc tin cậy mô phỏng khi cài.
- **Cập nhật khi luật đổi:** màn hình so sánh hai phiên bản theo nghiệp vụ (lớp quốc gia thay đổi, lớp tỉnh của bạn giữ nguyên), nâng cấp ngay hoặc hẹn từ ngày hiệu lực. Hồ sơ đang chạy đi tiếp trên phiên bản cũ.
- **Mô phỏng:** gốc tin cậy và chứng thư của Bộ là mô phỏng. Nguồn quốc gia (`app/server/nationalSource.js`) là một dịch vụ nhỏ dựng gói mẫu `2.000815` từ dữ liệu có sẵn và ký bằng chứng thư người ký gói mà OpenBao của stack quốc gia cấp dưới CA `Bộ Tư pháp (mô phỏng)` và gốc `VNeGov Gốc Quốc gia (mô phỏng)`. Gói đã dựng được giữ trong KV của OpenBao, nên khởi động lại vẫn phát đúng các byte cũ.

Instance cài sạch bằng lệnh ở mục "Cài đặt và chạy" không có nguồn nào, nên thẻ Tìm gói trống cho tới khi đặt `NATIONAL_SOURCE_URL` hoặc thêm nguồn; thủ tục xuất bản ở Xưởng vẫn tự đóng thành gói ký bằng chứng thư người ký gói của instance. Chạy ba stack (Nguồn quốc gia, TP.HCM, Đồng Nai) để thử cài liên thông: [docs/guides/nhieu-instance.md](docs/guides/nhieu-instance.md).

## Chữ ký số và OpenBao

**Vấn đề.** Trước đây gói ký bằng khoá Ed25519 sinh từ một hạt trong `.env`, mỗi nhà phát hành được tin theo một khoá ghim riêng, còn giấy kết quả chỉ có QR và sổ chuỗi băm. Ai nắm hạt khoá thì ký thay được mọi gói của instance, và một tỉnh không có cách nào kiểm giấy do tỉnh khác cấp. Nay gói và giấy dùng chung một chuỗi tin cậy **mô phỏng**: gốc → CA của từng tỉnh → người ký. Tỉnh nhận gói hay giấy của tỉnh khác chỉ cần cùng gốc, không ghim khoá từng nguồn; giấy Đồng Nai cấp, mở ở TP.HCM vẫn kiểm được là do đúng phường đó ký và chưa bị sửa. Quyết định: [ADR 0014](docs/adr/0014-openbao.md) (OpenBao), [ADR 0015](docs/adr/0015-ky-pades.md) (ký và kiểm PDF); thiết kế: [docs/design/2026-11-07-chu-ky-so-design.md](docs/design/2026-11-07-chu-ky-so-design.md).

- **OpenBao** (Tầng 1, mỗi instance một bản, không mở cổng ra máy) giữ cây chứng thư và khoá. `openbao-init` chạy mỗi lần `up`: khởi tạo, tự mở khoá bằng `OPENBAO_SEAL_KEY`, cấp token cho `app`. Ở chế độ mặc định `PKI_MODE=don` nó tự cấp gốc `VNeGov Gốc tự cấp <tỉnh> (mô phỏng)` và CA `Tỉnh <tỉnh> (mô phỏng)`, nên lệnh cài sạch không đổi. Các tỉnh cùng gốc `VNeGov Gốc Quốc gia (mô phỏng)` qua lễ cấp mô phỏng `scripts/pki-ceremony.sh` ([hướng dẫn](docs/guides/nhieu-instance.md)).
- **Người ký:** `app` xin OpenBao chứng thư RSA-2048 hạn một năm cho người ký gói (lúc khởi động) và cho UBND từng phường (lần ký giấy đầu tiên của phường đó). Khoá riêng do OpenBao sinh rồi trả về; `app` giữ khoá trong bộ nhớ, bản lưu nằm ở KV của OpenBao. Chứng thư còn dưới 30 ngày hoặc đã bị thu hồi thì lần nạp sau cấp chứng thư mới: người ký gói nạp lúc `app` khởi động, người ký phường nạp mỗi lần ký.
- **Gói định dạng 2:** khi cài, máy kiểm chuỗi chứng thư trong `manifest.chain.pem` tới gốc của chính nó, vai `goi` của người ký, nhà phát hành ghi trong CA phải trùng `nha_phat_hanh` của manifest, hạn chứng thư lúc nhận và thu hồi theo CRL đã đệm, rồi mới đọc manifest. Gói phải đúng từng byte như máy đóng gói viết ra (trừ luồng nén, xem Hạn chế đã biết). Gói định dạng 1 bị từ chối với câu `Gói theo định dạng cũ, hãy ký lại bằng chứng thư mới`.
- **Giấy ký số:** PDF mang chữ ký CAdES tách rời (`SubFilter ETSI.CAdES.detached`) của `UBND <phường>`; khối chữ ký trên giấy in "Ký số bởi: …", `Gốc tin cậy mô phỏng` và thời điểm ký. Trang `/v/<mã>` có thêm phần **Chữ ký số**. Trang `/v` nhận một tệp PDF thả vào và gửi tới `POST /public/verify-pdf` (không cần đăng nhập, 10 lần/phút/IP, tối đa 10 MB; tệp kiểm xong bỏ đi, không lưu). Kết quả là HỢP LỆ, CẦN LƯU Ý hoặc KHÔNG HỢP LỆ, luôn kèm nhãn `Gốc tin cậy mô phỏng`; giấy của tỉnh khác không có trong sổ của instance này vẫn kiểm được chữ ký (`inLedger: false`). Giấy cấp trước khi có chữ ký số, nếu đúng băm trong sổ, báo `Giấy cấp trước khi có chữ ký số`.
- **Thu hồi:** thẻ **Chữ ký** của `/kho` liệt kê người ký của instance (gói và từng phường) với hạn và trạng thái, có nút **Thu hồi** cho người ký phường. Chứng thư ký gói chỉ thu hồi được bằng `./scripts/pki-revoke.sh <id> <số sê-ri>`, lệnh này cần `.env.<id>` nên chỉ dùng cho các instance của [hướng dẫn nhiều instance](docs/guides/nhieu-instance.md). Sau khi `pki-revoke.sh` thu hồi người ký gói, phải khởi động lại `app` (`docker compose --env-file .env.<id> restart app`), vì người ký gói chỉ được nạp lúc khởi động: tới lúc đó mọi bản xuất bản ở Xưởng vẫn ký bằng chứng thư đã thu hồi và bị từ chối khi cài, ngay khi bản đệm CRL được làm mới. Gói đã nhận trước khi người ký bị thu hồi vẫn chạy, thẻ Đã cài ghi `Chứng thư người ký đã bị thu hồi sau khi nhận`; cài lại gói đó sau khi gỡ thì bị từ chối như một gói mới.
- **CRL:** mỗi CA phát CRL và chứng thư CA ở `${PKI_BASE_URL}/pki/<id>/crl` và `/pki/<id>/ca.pem` (gốc ở `/pki/root/…` trên stack giữ gốc; BFF giới hạn 60 lần/phút/IP). Instance lưu CRL đã tải và đã kiểm chữ ký vào bảng `api.crl_cache`. CRL được tải lại: mỗi 15 phút (bộ đếm trong BFF, lần đầu khoảng 14 phút sau khi khởi động); khi bấm **Làm mới** ở thẻ Nguồn (`POST /api/sources/refresh`); ngay sau khi thu hồi ở thẻ Chữ ký; và khi kiểm một giấy (`/v/<mã>`, `/public/verify-pdf`) mà từ lúc khởi động tiến trình chưa tải được CRL đó lần nào hoặc bản đệm cũ hơn `CRL_CACHE_HOURS`; tải lỗi thì 5 phút sau lần kiểm giấy mới thử lại. Cài gói không bao giờ tải CRL qua mạng. Sau `pki-revoke.sh`, bấm **Làm mới** ở instance đã cấp chứng thư rồi ở instance kiểm, vì bản công khai của CRL được giữ 30 giây.
- **Bí mật:** `app` đọc `client_secret` của `vnegov-bff` từ KV `app/bff` của OpenBao lúc khởi động, biến `BFF_CLIENT_SECRET` không còn trong môi trường của `app`.

## Yêu cầu

- Docker 24+ và Docker Compose v2.24.4+, `linux/amd64` (đã kiểm); `linux/arm64` chưa chạy thử, xem ADR 0011
- Khoảng 10 GB RAM trống
- GPU NVIDIA (khuyến nghị, từ 4 GB VRAM) và NVIDIA Container Toolkit. Không có GPU thì mô hình chạy bằng CPU, chậm hơn nhiều.
- `curl`, `jq` (chỉ cần cho các script kiểm tra và cho `pki-ceremony.sh`)

## Cài đặt và chạy

```bash
./scripts/init-env.sh      # sinh/bổ sung .env (mật khẩu ngẫu nhiên, tự bật GPU nếu Docker dùng được)
docker compose up -d       # dựng Tầng 1 + Tầng 2
./scripts/smoke.sh         # kiểm tra 6 dịch vụ lõi (kể cả OpenBao) và các quy tắc chặn của cổng
./scripts/test-sql.sh      # kiểm thử SQL; ca sổ ghi cần cơ sở dữ liệu chưa có giấy nào của dan.an, nên chạy ngay sau lần cài đầu, trước e2e.sh
./scripts/e2e.sh           # chạy trọn luồng qua API của ứng dụng, gồm cả kiểm chữ ký số của giấy (cần mô hình AI)
cd app && npm ci && npm test
```

Lần chạy đầu cần tải image và hai mô hình (`qwen3:4b-instruct`, `bge-m3`, tổng khoảng 4 GB); Flowable khởi động khoảng 1 phút, lần đầu ứng dụng còn tính embedding cho toàn bộ điều luật và địa giới.
Chỉ chạy Tầng 1: `docker compose -f docker-compose.yml up -d`.
Máy đã có `.env` từ trước khi có Kho thủ tục hoặc OpenBao: chạy lại `./scripts/init-env.sh` một lần trước `docker compose up -d`. Lệnh chỉ thêm biến còn thiếu (`OPENBAO_SEAL_KEY` là khoá mở OpenBao) và giữ nguyên mọi giá trị bạn đã có; thiếu biến thì Compose dừng với thông báo `required variable ... is missing a value`.
Kiểm thử liên thông nhiều instance (`./scripts/test-federation.sh`) dựng ba stack và **xoá dữ liệu** của `hcm` và `dong-nai`, nên không nằm trong các lệnh trên: xem [docs/guides/nhieu-instance.md](docs/guides/nhieu-instance.md).

| Địa chỉ | Dùng để |
|---|---|
| http://localhost:8000 | Ứng dụng: hỏi đáp (trang chủ), thủ tục, hồ sơ, cán bộ, thiết kế, đồ thị |
| http://localhost:8000/id/graph.jsonld | Toàn bộ đồ thị dữ liệu liên kết TP.HCM |
| http://localhost:8000/v | Kiểm chữ ký số của một tệp PDF giấy kết quả, không cần đăng nhập |
| http://localhost:9080 | Cổng API |
| http://localhost:8080 | Keycloak: trang đăng nhập; trang quản trị dùng user `admin`, mật khẩu `KEYCLOAK_ADMIN_PASSWORD` trong `.env` |

Phát triển giao diện: `cd app && npm install && npm run dev` (http://localhost:5173, gọi API qua BFF đang chạy ở :8000; đổi địa chỉ BFF bằng biến `BFF_URL`).

Dừng: `docker compose down`. Xóa dữ liệu nhưng giữ mô hình AI: `docker compose down && docker volume rm vnegov_pgdata vnegov_jwks vnegov_s3data vnegov_openbao-data vnegov_openbao-init vnegov_pki`. Xóa sạch cả mô hình: `docker compose down -v`.
Realm Keycloak và dữ liệu khởi tạo chỉ được nạp khi volume còn trống: máy đã chạy bản cũ (giấy xác nhận sinh viên) phải xóa volume như trên.

### Tài khoản thử

Mật khẩu của mọi tài khoản thử là giá trị `DEMO_USER_PASSWORD` trong `.env` (do `scripts/init-env.sh` sinh ngẫu nhiên); tài khoản khai báo trong `platform/keycloak/realm-vnegov.json`.

| User | Vai trò |
|---|---|
| `dan.an` (Nguyễn Văn An), `dan.binh` (Trần Thị Bình) | Người dân (`citizen`) |
| `canbo.saigon` | Cán bộ một cửa Phường Sài Gòn (`officer`, `ward_code` 26740) |
| `canbo.phucuong` | Cán bộ một cửa Phường Thủ Dầu Một (`officer`, `ward_code` 25747) |
| `quantri` | Quản trị nghiệp vụ, dùng trình thiết kế (`designer`) |

Hỏi đáp, danh mục, trang dữ liệu liên kết và trang kiểm chứng không cần đăng nhập.

## Kịch bản demo 15 phút

Xem [docs/demo/kich-ban.md](docs/demo/kich-ban.md): câu hỏi về phường cũ ở Bình Dương và trang đồ thị (2025), phường cũ bị chia, nộp hồ sơ → cán bộ với ghi chú AI → duyệt → quét QR (2023 + sổ ghi), thêm thủ tục bằng trình thiết kế và trợ lý trích dẫn ngay (2024), số liệu đánh giá.

## Đánh giá trợ lý

Bộ 40 câu hỏi có đáp án chuẩn viết từ dữ liệu đã tuyển chọn (phường thường, phường bị chia, tên trùng, địa danh Bình Dương / Bà Rịa - Vũng Tàu cũ, câu hỏi thủ tục, ngoài phạm vi, câu dụ bịa), chạy với truy xuất và LLM thật. Chi tiết: [docs/danh-gia-tro-ly.md](docs/danh-gia-tro-ly.md); chạy lại: `scripts/eval-assistant.sh`. Script này luôn dùng `.env` của stack mặc định và không đọc `ENV_FILE`; với một instance khác đang chạy, gõ chính lệnh trong script kèm `--env-file`, ví dụ cho `hcm`:

```bash
docker compose --env-file .env.hcm run --rm --no-deps -T -e EVAL_COMMIT="$(git rev-parse --short HEAD)" \
  -v "$PWD/app/server:/app/server:ro" -v "$PWD/app/eval:/app/eval:ro" app node eval/assistant.js > "app/eval/results/assistant-$(date +%F)-hcm.json"
```

| Chỉ số (04/11/2026, `qwen3:4b-instruct` + `bge-m3`) | Lần chạy đầu | Sau khi chỉnh |
|---|---|---|
| Số ca đạt | 29/40 | **35/40** |
| Đúng phường mới | 24/26 | 26/26 |
| Đúng thủ tục | 16/24 | 20/24 |
| Trích dẫn hợp lệ | 27/27 | 33/33 |
| Từ chối đúng (ngoài phạm vi, dụ bịa) | 5/6 | 6/6 |
| Chuyển cán bộ khi trả lời được | 3/24 | 0/24 |

**Lưu ý:** prompt và các quy tắc kiểm tra được chỉnh trên chính 40 ca này (không có bộ đối chứng riêng), nên 35/40 lạc quan hơn so với câu hỏi mới. Năm ca còn sai đều đúng nội dung nhưng thiếu nguồn bắt buộc: bốn ca không trích thủ tục (b05, p04, p06, p08; ba ca trong số đó chỉ trích một Điều luật), còn p05 trích thủ tục nhưng trích Điều 17 Luật Hộ tịch thay vì Điều quy định giấy tờ kết hôn. Một lần chạy lại trên cùng mã cho đúng lại 35/40; hai mô hình OSI khác cho 23/40 (`granite4:micro`) và 16/40 (`phi4-mini`) ([ADR 0011](docs/adr/0011-arm64-va-mo-hinh.md)).

**Thời gian:** trên máy phát triển (GPU RTX 3050 Ti Laptop 4 GB), mỗi lần gọi LLM mất p50 13,3 s, p95 16,2 s. Với 30 câu hỏi cùng lúc (`scripts/load-ask.sh 30`), cả 30 đều có câu trả lời, không lỗi, nhưng **p95 là 184 s, chưa đạt mục tiêu 20 s**: GPU 4 GB trả lời từng câu một. Số đo này có trước hạn chờ 30 s của hàng đợi LLM; nay người chờ quá 30 s nhận "Hệ thống đang bận" thay vì chờ tiếp. Máy demo (ASUS Ascent GX10, GB10, 128 GB) chưa được đo; danh sách kiểm tra trên GX10 ở [ADR 0011](docs/adr/0011-arm64-va-mo-hinh.md).

## Cấu hình

| Tệp | Nội dung |
|---|---|
| `.env` | Mật khẩu và bí mật, sinh bởi `scripts/init-env.sh`, không đưa lên git; danh sách đầy đủ các biến và giá trị mặc định ở `.env.example`. `LLM_MODEL`, `EMBED_MODEL`, `LLM_URL` đổi mô hình hoặc dùng máy chủ tương thích OpenAI khác; `OLLAMA_NUM_PARALLEL` và `LLM_CONCURRENCY` (mặc định 1, luôn đặt bằng nhau) |
| `.env`: `PUBLIC_URL` | Địa chỉ in vào mã QR và gốc của URI dữ liệu liên kết (`${PUBLIC_URL}/id/...`), mặc định `http://localhost:8000`. Đổi xong chạy `docker compose up -d` |
| `.env`: `OPENBAO_SEAL_KEY` | Khoá mở OpenBao (64 ký tự hex, 32 byte). `scripts/init-env.sh` sinh; bắt buộc, không có mặc định. Đổi khoá thì dữ liệu đã lưu không mở được: `openbao` vẫn chạy nhưng khoá, `openbao-init` thoát 1 với câu `OpenBao vẫn khoá: OPENBAO_SEAL_KEY không khớp khoá đã dùng lúc khởi tạo` và ứng dụng không khởi động. Đặt lại đúng khoá rồi chạy `docker compose up -d` |
| `.env`: `PKI_MODE`, `PKI_BASE_URL`, `PKI_WAIT_SECONDS` | Cây chứng thư mô phỏng. `PKI_MODE`: `don` (mặc định, tự cấp gốc), `goc` (stack quốc gia), `tinh` (chờ lễ cấp, [hướng dẫn](docs/guides/nhieu-instance.md)). `PKI_BASE_URL` là địa chỉ CRL và CA ghi vào chứng thư, mặc định `PUBLIC_URL`; đổi sau khi đã cấp CA thì chứng thư cũ vẫn mang địa chỉ cũ. `PKI_WAIT_SECONDS` mặc định `300` |
| `.env`: `NATIONAL_ROOT_CERT_FILE`, `NATIONAL_ROOT_CERT` | Gốc tin cậy mô phỏng mà `app` dùng để kiểm chuỗi chứng thư của gói và của giấy: đường dẫn trong container hoặc chính PEM. Không đặt thì dùng `/pki/root.pem` do `openbao-init` ghi (instance `don` và `goc` tự có, instance `tinh` nhận sau lễ cấp). Các bước thay gốc: [hướng dẫn](docs/guides/thay-goc-tin-cay.md) |
| `.env`: `OPENBAO_WAIT_SECONDS` | Số giây `app` chờ OpenBao sẵn sàng lúc khởi động trước khi dừng với câu `OpenBao chưa sẵn sàng sau ${n} giây, app dừng`. Mặc định `120` |
| `.env`: `CRL_CACHE_HOURS` | Số giờ một CRL đã tải được coi là còn mới; quá số giờ đó thì lần kiểm giấy kế tiếp tải lại. CRL đã quá `nextUpdate` (OpenBao đặt 168 giờ sau lần phát) thì coi như không có, kết quả là `Chưa kiểm được thu hồi`. Mặc định `24` |
| `.env`: `INSTANCE_ID`, `INSTANCE_NAME`, `INSTANCE_PROVINCE_CODE`, `INSTANCE_PROVINCE_NAME`, `INSTANCE_PLACE` | Tỉnh mà instance phục vụ: mã nhà phát hành của gói, tên hiển thị (phải trùng cột tỉnh của `app/data/areas-vn-names.csv`, hoặc là `TP.HCM`), mã và tên tỉnh trong dữ liệu liên kết, địa danh in trong câu của giấy xác nhận. Mặc định `hcm`, `TP.HCM`, `79`, `Thành phố Hồ Chí Minh`, `TP. Hồ Chí Minh` |
| `.env`: `SEED_SERVICES` | `true` (mặc định) nạp 4 thủ tục mẫu lúc khởi động; `false` vẫn nạp kho điều luật nhưng không có sẵn thủ tục (stack Đồng Nai) |
| `.env`: `NATIONAL_SOURCE_URL` | Địa chỉ gốc của Nguồn quốc gia. Mặc định trống: instance không có nguồn nào. Nguồn chỉ là đường vận chuyển, không cần ghim khoá: mỗi gói được kiểm chuỗi chứng thư tới gốc tin cậy mô phỏng khi cài. `scripts/init-instance.sh` điền cho `.env.hcm`, `.env.dong-nai` |
| `.env`: `APP_PORT`, `KEYCLOAK_PORT`, `GATEWAY_PORT`, `S3_PORT`, `APP_PUBLIC_URL`, `KEYCLOAK_PUBLIC_URL`, `REALM_FILE`, `AREAS_FILE`, `COMPOSE_PROJECT_NAME` | Cổng, địa chỉ công khai, tệp realm và tệp địa giới, chỉ cần đổi khi chạy nhiều instance trên một máy. Mặc định `8000`, `8080`, `9080`, `8333`, `http://localhost:8000`, `http://localhost:8080`, `./platform/keycloak/realm-vnegov.json`, `areas-hcm.csv`, `vnegov`. Xem [docs/guides/nhieu-instance.md](docs/guides/nhieu-instance.md) |
| `platform/keycloak/realm-vnegov.json` | Realm `vnegov`, client, vai trò `citizen`/`officer`/`designer`, user thử |
| `app/data/` | Địa giới, điều luật, thủ tục (nạp mỗi lần ứng dụng khởi động, upsert; thủ tục do trình thiết kế sửa được giữ nguyên) |
| `app/processes/template/ward-service.bpmn20.xml.tpl` | Khuôn BPMN; mỗi thủ tục xuất bản sinh một quy trình `svc-<mã>` từ khuôn này |
| `app/sql/*.sql` | Bảng của Tầng 2, chạy mỗi lần `up` (an toàn khi chạy lại) |
| `platform/apisix/apisix.yaml` | Tuyến đường và plugin của cổng |
| `platform/postgres/init.sh` | Cơ sở dữ liệu và role, chạy một lần khi volume còn trống |

## Mô hình AI

`qwen3:4b-instruct` (Apache-2.0) và embedding `bge-m3` (MIT) chạy qua Ollama (MIT) trong Docker. Chỉ dùng mô hình có giấy phép OSI; lý do chọn và so sánh: [ADR 0006](docs/adr/0006-ollama-qwen3.md), [ADR 0011](docs/adr/0011-arm64-va-mo-hinh.md).

## Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Sơ đồ ba lớp, luồng token, luồng một hồ sơ từ câu hỏi đến QR, gói thủ tục và Kho |
| [docs/adr/](docs/adr/) | Quyết định công nghệ: Keycloak, APISIX, PostgREST, SeaweedFS, Flowable, Ollama, sổ ghi PostgreSQL, JSON-LD, RAG có trích dẫn, trình thiết kế thủ tục, ARM64 và chọn mô hình, Next.js, gói thủ tục mở ([0013](docs/adr/0013-goi-thu-tuc-mo.md)), OpenBao ([0014](docs/adr/0014-openbao.md)), ký và kiểm chữ ký trong PDF ([0015](docs/adr/0015-ky-pades.md)) |
| [docs/design/2026-11-06-goi-thu-tuc-va-kho-design.md](docs/design/2026-11-06-goi-thu-tuc-va-kho-design.md) | Thiết kế gói thủ tục và Kho: định dạng, chữ ký, liên thông, nâng cấp, kịch bản nghiệm thu |
| [docs/design/2026-11-07-chu-ky-so-design.md](docs/design/2026-11-07-chu-ky-so-design.md) | Thiết kế chữ ký số và OpenBao: cây chứng thư mô phỏng, ký và kiểm gói, ký và kiểm giấy, thu hồi, kịch bản nghiệm thu |
| [docs/guides/nhieu-instance.md](docs/guides/nhieu-instance.md) | Chạy nhiều instance (TP.HCM, Đồng Nai, Nguồn quốc gia) trên một máy và kiểm thử liên thông |
| [docs/guides/thay-goc-tin-cay.md](docs/guides/thay-goc-tin-cay.md) | Thay gốc tin cậy mô phỏng: đặt gốc mới, cấp lại CA và người ký, nhập chứng thư người ký thật |
| [docs/guides/them-quy-trinh.md](docs/guides/them-quy-trinh.md) | Thêm một thủ tục mới bằng trình thiết kế |
| [docs/danh-gia-tro-ly.md](docs/danh-gia-tro-ly.md) | Đánh giá trợ lý: cách đo, kết quả, các ca còn sai |
| [docs/demo/kich-ban.md](docs/demo/kich-ban.md) | Kịch bản demo 15 phút |
| [app/data/README.md](app/data/README.md) | Nguồn dữ liệu, giấy phép, các điểm cần xác minh |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Cách đóng góp, quy ước, kiểm thử |
| [CHANGELOG.md](CHANGELOG.md) | Lịch sử thay đổi |

## Báo lỗi và đóng góp

Dùng mục Issues của kho mã nguồn (có mẫu báo lỗi và đề xuất tính năng). Xem [CONTRIBUTING.md](CONTRIBUTING.md) trước khi gửi pull request.

## Giấy phép

Mã nguồn: Apache License 2.0, xem [LICENSE](LICENSE). Danh sách đầy đủ các thành phần bên thứ ba (dịch vụ, thư viện, mô hình, font, dữ liệu) kèm phiên bản và giấy phép: [COPYRIGHT.md](COPYRIGHT.md). Kiểm tra bằng `pipx run reuse lint`. Các thành phần của Tầng 1 và Ollama được dùng qua image Docker chính thức của từng dự án, không đóng gói kèm mã nguồn.

- OpenBao (MPL-2.0): dùng như một dịch vụ từ image chính thức `openbao/openbao:2.7.2`, không chép mã vào kho ([ADR 0014](docs/adr/0014-openbao.md)).
- Dữ liệu địa giới `app/data/areas-*.csv`: MIT, bản quyền Tran Ngoc Minh Hieu và cộng sự (khai báo trong `REUSE.toml`, văn bản giấy phép `LICENSES/MIT.txt`).
- Điều luật và thủ tục: nội dung văn bản quy phạm pháp luật và thông tin thủ tục công khai; tệp tuyển chọn theo Apache-2.0.
- Thư viện JavaScript (`app/package.json`, cài qua npm): Fastify, @fastify/static, @fastify/rate-limit, jose, pdf-lib, @pdf-lib/fontkit, qrcode, @signpdf/signpdf, @signpdf/placeholder-pdf-lib, @signpdf/signer-p12, @signpdf/utils, Next.js, React, SortableJS (MIT); yaml (ISC); pkijs, asn1js (BSD-3-Clause); node-forge (hai giấy phép `(BSD-3-Clause OR GPL-2.0)`, dự án chọn BSD-3-Clause); keycloak-js (Apache-2.0). Không dùng bpmn-js/form-js (giấy phép bpmn.io không thuộc OSI).
- Font giấy PDF: Noto Serif (SIL OFL-1.1), `app/Dockerfile` tải từ [notofonts/notofonts.github.io](https://github.com/notofonts/notofonts.github.io) theo commit cố định và kiểm tra `sha256sum -c`. Chạy test ngoài Docker: đặt `FONT_PATH` và `FONT_BOLD_PATH` tới font TTF có tiếng Việt (mặc định `/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf`, không có thì test PDF bị bỏ qua). Font giao diện web: Fraunces và Be Vietnam Pro (SIL OFL-1.1), cài qua npm (`@fontsource-variable/fraunces`, `@fontsource/be-vietnam-pro`).
- Mô hình: Qwen3-4B-Instruct-2507 (Apache-2.0), bge-m3 (MIT).

## Hạn chế đã biết

- Dữ liệu pháp lý cần người có chuyên môn rà lại trước khi dùng thật (mục "Nguồn" ở trên); chỉ có 4 thủ tục mẫu và chỉ TP.HCM.
- Trên GPU 4 GB, 30 người hỏi cùng lúc thì chỉ vài người đầu được trả lời; ai chờ quá 30 s (`LLM_MAX_WAIT_SECONDS`) hoặc xếp sau 50 người nhận "Hệ thống đang bận". Chưa đo trên GX10.
- Mô hình 4B thường chỉ trích một nguồn; khi không trích thủ tục thì không có nút "Tạo hồ sơ" cho câu trả lời đó.
- SeaweedFS chưa bật xác thực S3, chỉ truy cập được trong mạng Docker và từ máy chủ. Ai đăng nhập mà biết khóa ngẫu nhiên của tệp đính kèm thì tải được tệp đó.
- Keycloak chạy chế độ `start-dev` (HTTP); chưa đưa lên Internet (HTTPS, tên miền): QR chỉ quét được trong cùng mạng với `PUBLIC_URL`.
- Tính xác thực của giấy đến từ chữ ký số (mô phỏng, xem các mục Chữ ký số dưới đây) và từ sổ ghi. Chuỗi băm phát hiện sửa dữ liệu nhưng không ngăn được quản trị viên CSDL dựng lại cả chuỗi ([ADR 0007](docs/adr/0007-so-ghi-postgresql.md)).
- Không tích hợp VNeID, Cổng DVC quốc gia hay thanh toán lệ phí.
- Chữ ký số, gốc mô phỏng: cây chứng thư, gốc tin cậy và lễ cấp là **mô phỏng**, không phải chứng thư của một tổ chức chứng thực chữ ký số nào và không có giá trị pháp lý. Mọi kết quả kiểm chữ ký, trên trang `/v`, trong `/public/verify-pdf` và ở thẻ Đã cài, Chữ ký của Kho, đều mang nhãn `Gốc tin cậy mô phỏng`.
- Chữ ký số, trình đọc PDF: gốc mô phỏng không có trong danh sách tin cậy của trình đọc PDF, nên Adobe Reader sẽ báo chưa xác minh được danh tính người ký. Điều này chưa kiểm trên Adobe Reader; `pdfsig` của Poppler báo `Certificate issuer is unknown` trên tệp mẫu, nhưng không kiểm được chữ ký khi số sê-ri chứng thư có bit đầu bằng 1, kể cả CMS do OpenSSL viết, và số sê-ri do OpenBao cấp có thể rơi vào trường hợp đó ([ADR 0015](docs/adr/0015-ky-pades.md)). Chữ ký là CAdES tách rời trong PDF (`ETSI.CAdES.detached`) nhưng không có ESS signing-certificate-v2 và dấu thời gian, nên chưa phải PAdES B-B đầy đủ.
- Chữ ký số, không có dấu thời gian đáng tin: thời điểm ký chỉ là lời khai của bên ký, nên không phân biệt được giấy ký trước hay sau khi thu hồi. Thu hồi chứng thư của một phường làm **mọi** giấy ký bằng chứng thư đó báo KHÔNG HỢP LỆ, kể cả giấy ký trước khi thu hồi (giấy ký sau đó dùng chứng thư mới); thu hồi CA của một tỉnh làm như vậy với mọi chứng thư CA đó đã cấp. Hạn chứng thư cũng tính tại lúc kiểm, nên giấy còn hạn mà chứng thư người ký đã hết hạn (chứng thư có hạn một năm) báo CẦN LƯU Ý.
- Chữ ký số, khoá: khoá mở OpenBao (`OPENBAO_SEAL_KEY`) nằm trong `.env`, ai đọc được `.env` và volume `openbao-data` thì mở được dữ liệu; token gốc nằm trong volume `openbao-init`; OpenBao chạy HTTP trong mạng Docker của stack ([ADR 0014](docs/adr/0014-openbao.md)). **Ứng dụng giữ khoá ký:** khoá riêng của người ký gói và của người ký phường nằm trong bộ nhớ của `app` và trong KV của OpenBao (không dùng Transit), nên ai chiếm được tiến trình `app` hoặc token của nó thì ký thay được.
- Chữ ký số, thu hồi khi cài gói: cài gói không tải CRL qua mạng mà dùng bản đã đệm. Chưa có CRL nào trong bản đệm, hoặc bản đệm cũ hơn `CRL_CACHE_HOURS` mà chưa tải lại được, thì gói vẫn được nhận (cố ý, để nguồn CRL tắt không chặn việc cài); sổ cài ghi lý do `Chưa kiểm được thu hồi` (cả khi chỉ lớp quốc gia bên dưới chưa kiểm được; lấy về gói quốc gia thì ghi sự kiện `lay-ve`), hộp cài và thẻ Đã cài hiện cùng nhãn. Vì lần tải CRL đầu tiên chạy khoảng 14 phút sau khi `app` khởi động, một instance vừa cài xong sẽ ghi `Chưa kiểm được thu hồi` cho mọi gói cài trong khoảng đó, trừ khi bấm **Làm mới** ở thẻ Nguồn trước. Hạn và thu hồi được kiểm mỗi lần người dùng cài hay nâng cấp một gói, kể cả gói đã giữ trong kho, và khi lấy về một gói chưa giữ; chỉ Quay lại và lớp quốc gia đã giữ được đọc lại mà không kiểm hạn và thu hồi, gói đang chạy vẫn chạy, chỉ kèm ghi chú.
- Chữ ký số, giấy do phần mềm khác ký: kiểm giấy chỉ nhận đúng dạng CMS mà VNeGov viết, so lại từng byte. Một tệp do phần mềm ký khác tạo, dưới chính gốc tin cậy của instance, báo `Tài liệu đã bị sửa sau khi ký` dù chữ ký đúng. Sửa một byte bên trong chứng thư nhúng trong chữ ký có thể cho kết quả chứng thư không thuộc gốc tin cậy (KHÔNG HỢP LỆ) thay vì "đã bị sửa", vì chứng thư hỏng không phân biệt được với chứng thư lạ; trường hợp nào cũng không báo hợp lệ.
- Chữ ký số, thuật toán và độ sâu: chữ ký của giấy và của CRL chỉ được kiểm khi là RSA với SHA-256; chữ ký khác làm giấy báo bị sửa và CRL bị bỏ qua (`Chưa kiểm được thu hồi`). Chuỗi chỉ nhận đúng một CA giữa người ký và gốc.
- Chữ ký số, địa chỉ CRL: mọi CA trong cây có thể ghi vào chứng thư nó cấp một địa chỉ CRL trỏ vào mạng nội bộ, và instance kiểm giấy sẽ gửi một yêu cầu GET mù tới đó (không theo chuyển hướng, không trả nội dung nhận được cho ai). Chấp nhận vì địa chỉ chỉ được đọc từ chứng thư đã xác nhận chuỗi tới gốc.
- Bí mật của `app`: `BFF_CLIENT_SECRET` chuyển vào OpenBao (KV `app/bff`), chỉ `app` đọc và không còn trong môi trường của `app`. Các bí mật khác ở lại `.env` vì phải có trước khi OpenBao chạy (`POSTGRES_PASSWORD`, `AUTHENTICATOR_PASSWORD`, `KEYCLOAK_DB_PASSWORD`, `KEYCLOAK_ADMIN_PASSWORD`, `GATEWAY_CLIENT_SECRET`, `DEMO_USER_PASSWORD`, `FLOWABLE_*`); `BFF_CLIENT_SECRET` vẫn là giá trị gốc trong `.env` vì Keycloak cần khi nhập realm, và `OPENBAO_SEAL_KEY` mở khoá OpenBao ([ADR 0014](docs/adr/0014-openbao.md)).
- Gói thủ tục: gốc tin cậy và chứng thư của Bộ là **mô phỏng**, ký bằng cây chứng thư của OpenBao (xem các mục Chữ ký số ở trên). Gói định dạng 1 (ký Ed25519, hạt khoá trong `.env`) bị từ chối, phải ký lại. Danh mục `/packages/catalog.jsonld` **chưa được ký**, nên kẻ chen giữa trên đường truyền có thể giấu bản mới; máy chỉ từ chối cài bản thấp hơn bản đang chạy của cùng nhà phát hành.
- Gói thủ tục, một byte: gói chỉ được nhận khi đúng từng byte như máy đóng gói viết ra, **trừ luồng nén deflate**. Trong 25.642 phép đổi một byte đã thử trên tệp `.tar.gz`, 8 phép vẫn được nhận, cả 8 đều nằm trong luồng nén và giải nén ra đúng nội dung cũ. Nên "sửa một byte là bị từ chối" đúng với nội dung gói, chưa đúng với mọi byte của lớp nén; bản bị đổi như vậy có sha256 khác bản gốc. Một bản nén lại như vậy mà tới trước thì được giữ, và gói thật tới sau bị từ chối 409 vì gói đã giữ thì không đổi được (`Gói … đã có trong kho với nội dung khác`). Địa chỉ nội bộ và mạng LAN được cố ý nhận làm nguồn (các stack demo gọi nhau qua mạng Docker); thứ kiểm soát việc thêm nguồn là vai `designer`.
- Gói thủ tục: số giờ từng bước trong `luong.yaml` mới chỉ dùng cho rào chắn (quy 1 ngày = 8 giờ, chưa tính giờ làm việc thật) và chưa làm luồng chạy thay đổi, việc của M04. Văn bản luật không đi theo gói mà đi theo `seed()` từ `app/data/laws/`, nên căn cứ mới có mặt ở mọi instance dùng cùng bản mã.
- Gói thủ tục: khóa cài và thời điểm thử lại nằm trong bộ nhớ của một tiến trình BFF, chưa chạy được nhiều bản BFF. Nâng cấp theo ngày hiệu lực do bộ đếm 60 giây kiểm tra, lịch lỗi thử lại tối đa mỗi giờ. Gói quốc gia không chạy một mình, chỉ Lấy về rồi tạo lớp tỉnh ở Xưởng. Gỡ một thủ tục không xóa tệp gói; hồ sơ đã nộp đi tiếp.
