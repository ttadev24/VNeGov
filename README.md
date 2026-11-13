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

- **Tầng 1 – Nền tảng dịch vụ lõi (headless, không có UI):** định danh/SSO, cổng API, quản trị dữ liệu có cấu trúc và phi cấu trúc, động cơ quy trình.
- **Tầng 2 – Ứng dụng "Trợ lý thủ tục một cửa phường, xã" (TP.HCM sau sáp nhập):** người dân hỏi bằng tiếng Việt và nhận câu trả lời có trích dẫn điều luật, nộp hồ sơ điền sẵn; AI ghi chú kèm căn cứ cho công chức thẩm định, hồ sơ đi qua ba vai ở phường (một cửa, công chức, lãnh đạo) và chỉ người đúng vai quyết định; giấy xác nhận tình trạng hôn nhân có mã QR kiểm chứng được; cán bộ nghiệp vụ thêm thủ tục mới bằng trình thiết kế, không cần lập trình viên; thủ tục làm xong ở một tỉnh đóng thành gói ký số để tỉnh khác cài từ Kho thủ tục.

## Vấn đề giải quyết

**1. Nỗi đau cụ thể là gì?** Từ 01/7/2025 cả nước còn 34 tỉnh, thành phố và 3.321 đơn vị hành chính cấp xã, không còn cấp huyện (Quyết định 19/2025/QĐ-TTg về danh mục và mã số đơn vị hành chính). TP.HCM mới gộp TP.HCM, Bình Dương và Bà Rịa - Vũng Tàu: theo dữ liệu dùng ở đây, 441 phường, xã cũ nay thuộc 168 đơn vị cấp xã mới, trong đó 47 phường, xã cũ bị chia cho hai đơn vị mới trở lên. Người dân không biết phường cũ của mình nay là phường nào, thủ tục nộp ở đâu, cần giấy tờ gì, lệ phí bao nhiêu, căn cứ văn bản nào; cán bộ một cửa phải trả lời lặp lại những câu đó.

**2. Có gì mới?** Tra cứu địa danh mới thôi là chưa đủ. Hệ thống nối liền một chuỗi: *địa danh cũ → phường mới → thủ tục → giấy tờ, lệ phí, thời hạn kèm điều luật → hồ sơ điền sẵn → ba vai ở phường xử lý và lãnh đạo ký → kết quả có QR kiểm chứng*.

1. **Trả lời bắt buộc có căn cứ:** mỗi khẳng định về giấy tờ, lệ phí, thời hạn gắn với một Điều luật hoặc thủ tục vừa truy xuất; BFF kiểm tra trích dẫn và mọi con số, không đạt thì trả đúng câu "Tôi chưa có căn cứ để trả lời, đã chuyển câu hỏi cho cán bộ." và chuyển câu hỏi cho cán bộ.
2. **Không đoán phường:** địa danh được tra bằng dữ liệu địa giới trước khi gọi LLM. Phường cũ bị chia thì liệt kê các phường mới (đánh dấu phường mặc định) để người dân tự chọn; tên trùng thì hỏi lại quận, huyện.
3. **AI không duyệt hồ sơ:** AI chỉ ghi chú và cảnh báo kèm căn cứ; Một cửa tiếp nhận rồi trả kết quả; công chức thẩm định (chuyển bước tiếp theo, cần xác minh, yêu cầu bổ sung hoặc từ chối); lãnh đạo ký duyệt hoặc trả về kèm lý do.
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
| Điều luật (`app/data/laws/*.json`): Luật Hộ tịch 2014, Luật Hộ tịch 2026 (03/2026/QH16, đủ 30 điều, hiệu lực 01/3/2027), Luật Hôn nhân và gia đình 2014, NĐ 123/2015, NĐ 23/2015, NĐ 104/2022, NĐ 120/2025, TT 04/2020/TT-BTP, TT 226/2016/TT-BTC, TT 281/2016/TT-BTC, TT 85/2019/TT-BTC, NQ 18/2026/NQ-HĐND TP.HCM | Chép nguyên văn từ Công báo, vanban.chinhphu.vn, văn bản hợp nhất của Bộ Tư pháp và trang HĐND TP.HCM (`sourceUrl` trong từng tệp; kiểm tra hiệu lực 04/11/2026, riêng Luật Hộ tịch 2026, TT 281/2016 và TT 85/2019 là 10/11/2026 và lấy từ Công báo). Không dùng các bộ dữ liệu Hugging Face nêu trong đặc tả. TT 226/2016 lấy chữ từ Lawgical.vn (nguồn thứ cấp) vì bản PDF chính thức là bản quét | Văn bản quy phạm pháp luật không thuộc đối tượng bảo hộ quyền tác giả; tệp JSON theo Apache-2.0 |
| Bốn thủ tục (`app/data/services/*.jsonld`): 1.001193 khai sinh, 1.004873 xác nhận tình trạng hôn nhân, 1.000894 kết hôn, 2.000815 chứng thực bản sao | Trang thủ tục trên Cổng Dịch vụ công quốc gia (vpcp.dichvucong.gov.vn, `dcterms:source` trong từng tệp, đọc 04/11/2026) | Thông tin công khai; tệp theo Apache-2.0 |
| Thủ tục chỉ-quốc-gia 2.000635 (`app/data/national/services/2.000635.jsonld`, ảnh chụp `app/data/snapshots/services/2.000635.jsonld`) | Giá trị lấy từ văn bản đã đọc (TT 281/2016, Luật Hộ tịch 2014, QĐ 85/QĐ-BTP) và trang thủ tục trên Cổng cũ (`dcterms:source`), đọc 10/11/2026; mỗi Cổng chỉ đọc một trang của thủ tục này, không có công cụ quét | Thông tin công khai; tệp theo Apache-2.0 |
| Bảng đối chiếu Luật Hộ tịch 2014 → 2026 (`app/data/crosswalk/`) | Làm tay từ hai luật trong `laws/`; mỗi đoạn trích kiểm bằng test là đoạn con nguyên văn | Apache-2.0 |
| Quy trình nội bộ TP.HCM (`app/data/qtnb/hcm-3424.json`) và bảng so sánh các tỉnh cho 2.000635 (`app/data/qtnb/2.000635-cac-tinh.json`) | QĐ 3424/QĐ-UBND ngày 25/12/2025 của UBND TP.HCM, tệp đính kèm trên vpub.hochiminhcity.gov.vn (Cổng yêu cầu ghi rõ nguồn khi phát hành lại); các quyết định của Hà Nội, Cao Bằng, Lạng Sơn, An Giang, Huế (đường dẫn và sha256 trong tệp), đọc 10/11/2026 | Văn bản hành chính; nguồn được ghi rõ, không có giấy phép riêng; tệp tổng hợp theo Apache-2.0 |
| Sổ bằng chứng (`app/data/evidence/evidence.json`) | Do nhóm viết: tài liệu đã đọc, khẳng định kèm đoạn trích và mức kiểm, danh sách cần xác minh | Apache-2.0 |

**Cần xác minh trước buổi demo (người có chuyên môn pháp lý):** văn bản sửa đổi ban hành sau các bản hợp nhất 01/2026 chưa rà soát hết (đối chiếu NĐ 123/2015 và NĐ 23/2015 trên vbpl.vn); thời hạn "không quá 23 ngày" khi phải xác minh của thủ tục xác nhận tình trạng hôn nhân không tìm được căn cứ nên không đưa vào; cách hiểu quy tắc "sau 15 giờ" (Luật Hộ tịch Điều 5 khoản 3) cho khai sinh và kết hôn; mức lệ phí khi nộp trực tuyến (NQ 18/2026 chỉ nói nộp trực tiếp và bưu chính). Luật Hộ tịch 03/2026/QH16 thay Luật 60/2014/QH13 từ 01/3/2027, khi đó phải thay toàn bộ căn cứ hộ tịch. Danh sách đầy đủ ở mục "Cần xác minh" của [app/data/README.md](app/data/README.md). Các câu hỏi về thủ tục 2.000635 và Luật Hộ tịch 2026 (phí hay lệ phí và diện miễn, cơ quan thực hiện, nghị định hướng dẫn chưa ban hành, QĐ 163/QĐ-BTP chưa lấy được toàn văn, quy trình Đồng Nai) nằm ở [docs/du-lieu-can-xac-minh.md](docs/du-lieu-can-xac-minh.md), để mang đi hỏi Sở Tư pháp hay cán bộ hộ tịch phường.

Phạm vi và quyết định thiết kế: [docs/design/2026-11-04-mot-cua-phuong-xa-design.md](docs/design/2026-11-04-mot-cua-phuong-xa-design.md).

## Kiến trúc Tầng 1

| Dịch vụ lõi | Thành phần | Giấy phép |
|---|---|---|
| Định danh, SSO | Keycloak 26 | Apache-2.0 |
| Cổng API (zero-trust) | Apache APISIX 3.11 | Apache-2.0 |
| Dữ liệu có cấu trúc + API tự sinh | PostgreSQL 17 + pgvector, PostgREST 12 | PostgreSQL, MIT |
| Dữ liệu phi cấu trúc (S3) | SeaweedFS 3.80 | Apache-2.0 |
| Quy trình (BPMN) | Flowable REST 7.1 | Apache-2.0 |
| Két khoá, CA mô phỏng, bí mật | OpenBao 2.7 | MPL-2.0 |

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
   └─ Worker ──token vnegov-bff──▶ /workflow-jobs (ghi chú AI cho cán bộ, cấp giấy có QR)
```

- **Trợ lý** (`POST /public/ask`, không cần đăng nhập, giới hạn 10 câu/phút/IP, hàng đợi LLM ở BFF): bước địa danh chạy trước LLM; câu trả lời chỉ dùng các đoạn vừa truy xuất (Điều luật chia theo khoản, mô tả thủ tục, địa giới); trích dẫn hiện thành liên kết tới URI của Điều luật hoặc thủ tục. Câu hỏi chuyển cán bộ nằm ở tab "Câu hỏi chuyển đến" của cán bộ.
- **Nộp hồ sơ:** nút "Tạo hồ sơ" mở biểu mẫu của thủ tục, trợ lý điền sẵn từ lời kể; người dân sửa rồi gửi. Thủ tục `noi-cu-tru` vào hàng việc của phường nơi cư trú, `bat-ky` (chứng thực) người dân tự chọn phường.
- **Ba vai ở phường** (`/can-bo`): hồ sơ đi qua `mot-cua` (tiếp nhận, trả kết quả), `cong-chuc` (thẩm định kèm cột "AI lưu ý" và căn cứ ở bước Công chức đầu tiên; yêu cầu bổ sung, từ chối, chuyển xác minh) và `lanh-dao` (ký duyệt, hoặc trả về bước trước kèm lý do); chỉ `lanh-dao` thu hồi giấy, chỉ `mot-cua` nhận câu hỏi chuyển đến. Mỗi người chỉ thấy việc của vai mình ở phường mình. Mỗi việc có đồng hồ hạn tính theo giờ làm việc: "Còn 5 giờ", đổi sang màu cảnh báo khi còn không quá 1 giờ làm việc, "Quá hạn 1 giờ" màu đỏ. Hạn đọc từ luồng khai báo trong `luong.yaml` của thủ tục (xem [docs/architecture.md](docs/architecture.md)).
- **Luồng từ 3 đến 12 bước:** mỗi bước có mã, tên, vai và số giờ. Bước đầu là Một cửa; phải có ít nhất một bước Lãnh đạo, bước Lãnh đạo cuối cùng là bước ký duyệt; trước bước ký có ít nhất một bước Công chức; sau bước ký chỉ có bước Một cửa (thiếu thì hệ thống tự thêm bước trả kết quả 0 giờ); tổng giờ đường chính không vượt thời hạn luật. Mỗi vai có nút theo loại bước: chuyển bước tiếp theo, trả về bước ngay trước, trả lại để bổ sung (mọi bước Công chức trước bước ký; Một cửa không trả lại bổ sung; hồ sơ quay về đúng bước đã yêu cầu), từ chối (chỉ bước Công chức), cần xác minh (ở bước Công chức gắn nhánh `xac_minh`). Người ký duyệt không được là người vừa xử lý bước ngay trước, nên phường chỉ có một tài khoản Lãnh đạo thì không dùng hai bước Lãnh đạo liền nhau. Thủ tục mẫu 1.004873 chạy năm bước (Nhận hồ sơ, Kiểm tra, Thẩm định, Trình ký, Ký) với nhánh xác minh ở bước Thẩm định; ba thủ tục mẫu còn lại giữ ba bước mặc định.
- **Kết quả:** thủ tục xác nhận tình trạng hôn nhân sinh PDF có mã QR, giá trị 6 tháng (NĐ 123/2015 Điều 23); mỗi lần cấp và thu hồi là một sự kiện trong sổ chỉ thêm `api.document_events` (chuỗi băm SHA-256, trigger chặn sửa và xóa). Trang công khai `/v/<mã>` báo Hợp lệ / Hết hạn / Đã thu hồi và chỉ lộ họ tên viết tắt. Ba thủ tục còn lại cho kết quả là trạng thái hồ sơ, không sinh giấy giả lập bản chính hộ tịch.
- **Trình thiết kế** (`/thiet-ke`): rào chắn không cho xuất bản thủ tục thiếu giấy tờ bắt buộc hoặc thiếu căn cứ có trong kho điều luật; lưu nháp không gỡ bản đang chạy; xuất bản là có ngay trong danh mục, biểu mẫu, URI và câu trả lời của trợ lý.

Kiến trúc đầy đủ, luồng token và luồng một hồ sơ: [docs/architecture.md](docs/architecture.md).

## Đọc từ tài liệu

Cán bộ thiết kế không phải gõ lại một quy trình hay tờ khai đã có trên giấy: tải lên tệp PDF (có lớp chữ) hoặc Word `.docx`, tối đa 10 MB và 50 trang, AI đọc ra các bước (vai, số giờ) hoặc các trường tờ khai, và cán bộ đối chiếu từng mục với chữ gốc trước khi áp dụng. Chưa có gì vào bản nháp cho tới khi một người xác nhận.

1. Đăng nhập `quantri` (vai Sở; vai Bộ `quantri.bo` không có nút này), mở **Thiết kế thủ tục**, mở một thủ tục (hoặc **Thêm thủ tục mới**). Ở cột **Nguyên liệu**, ô **Quy trình nội bộ** hoặc ô **Mẫu tờ khai** có nút **Đọc từ tài liệu**; bấm nút đó.
2. Chọn **Quy trình** hoặc **Tờ khai**, kéo tệp vào hoặc bấm **Chọn tệp**, rồi bấm **Đọc quy trình** (hoặc **Đọc tờ khai**). Chưa có tài liệu thì dùng liên kết **Tải tài liệu mẫu** ở cuối màn hình; hai tệp mẫu cũng nằm ở `app/web/public/mau/`.
3. Chữ gốc hiện bên trái theo trang, các thẻ AI đọc hiện bên phải ngay khi đến. Chọn một thẻ thì đoạn gốc tương ứng sáng lên; mỗi thẻ ghi mức khớp (khớp nguyên văn, ghép từ nhiều dòng, không thấy trong văn bản) và các cờ cần xem.
4. Với từng thẻ bấm **Xác nhận**, **Sửa** hoặc **Bỏ** (**Hoàn tác** để lấy lại). Thẻ có cờ phải được xác nhận bằng chính nút của nó.
5. Bấm **Áp dụng N bước vào bản nháp** (hoặc **Áp dụng N trường vào bản nháp**). Nút chỉ bật khi mọi mục đã xác nhận và danh sách luật của luồng (từ 3 đến 12 bước, tổng giờ so với thời hạn) đạt; máy chủ kiểm lại một lần nữa trước khi trả kết quả. Thủ tục đã có thì bản nháp được lưu ngay, thủ tục mới thì bấm **Lưu nháp**.

Từng bước của quy trình thiết kế, kèm phím tắt: [docs/guides/them-quy-trinh.md](docs/guides/them-quy-trinh.md#đọc-từ-tài-liệu). Cấu hình ở mục "Cấu hình" bên dưới; kiến trúc: [docs/architecture.md](docs/architecture.md#đọc-tài-liệu). Đo độ đúng bằng mô hình thật, ví dụ sau khi đổi `READER_MODEL`: `./scripts/eval-reader.sh qwen3-4b` (nhãn chỉ gồm chữ thường, số và dấu gạch ngang; `ENV_FILE=.env.hcm` để dùng tệp môi trường khác `.env`; kết quả ghi vào `app/eval/results/`).

**Số đo** ([ADR 0018](docs/adr/0018-doc-tai-lieu.md), 9 văn bản mẫu, mỗi văn bản đọc 3 lần, `num_ctx` 8192): `qwen3:4b-instruct` trên GPU RTX 5060 Ti đọc đúng 120/120 dòng bước và 114/117 trường tờ khai khi chấm nới, không mục sai nào thiếu cờ, trung vị 4,6 giây mỗi văn bản và 1 giây tới thẻ đầu tiên. Đó là mô hình đã kiểm và là mặc định. `qwen3:8b` (đo trên `gx10`, máy khác) dùng được nhưng chậm hơn, trung vị 12,6 giây mỗi văn bản, và cả 3 lần đọc tờ khai khai sinh mẫu đều bỏ trường "Quốc tịch" của người được khai sinh, nên chưa đạt cổng; chỉ dùng khi đã tự đo bằng `eval-reader.sh`.

## Kho thủ tục và gói thủ tục

Một thủ tục làm xong ở một tỉnh cài được ở tỉnh khác như cài một gói phần mềm: tìm, cài, tùy biến, cập nhật khi luật đổi, quay lại, gỡ, tải về. Trang `/kho` (vai `designer` của Sở, ví dụ `quantri`, làm mọi việc; vai `designer-bo` của Bộ, `quantri.bo`, chỉ tìm, xem và so sánh gói) có bốn thẻ: **Tìm gói**, **Đã cài**, **Cập nhật**, **Nguồn**. Quyết định thiết kế: [ADR 0013](docs/adr/0013-goi-thu-tuc-mo.md); chi tiết kỹ thuật: [docs/architecture.md](docs/architecture.md#gói-thủ-tục-và-kho).

- **Gói** là một tệp `.tar.gz` mở, tên `<mã>-<nhà phát hành>-<phiên bản>.tar.gz`, có hai lớp. Lớp quốc gia (`thu-tuc.yaml`: giấy tờ, thời hạn, lệ phí, căn cứ kèm đoạn trích) do cơ quan trung ương phát hành; lớp tỉnh (`luong.yaml`, `to-khai.yaml`, `giay-ket-qua.yaml`, `ghi-de.yaml`) do tỉnh soạn trên lớp quốc gia. `manifest.yaml` ghi mã, phiên bản, nhà phát hành, ngày hiệu lực và băm sha256 từng tệp; `manifest.sig` là chữ ký ECDSA P-256 tách rời, `manifest.chain.pem` là chuỗi chứng thư của người ký (lá rồi CA tỉnh) dẫn về gốc tin cậy. Nhà phát hành ngoài gốc (mã `ngoai-`) ký bằng khoá Ed25519 riêng qua `scripts/ky-goi-ngoai.sh`, gói của họ không có `manifest.chain.pem`. BPMN không nằm trong gói, máy sinh lúc cài. Bản nháp JSON Schema của từng tệp: `docs/spec/goi-thu-tuc/`.
- **Cài** đi qua một đường duy nhất gồm bảy bước (tải gói, kiểm băm và chữ ký, kiểm cấu trúc, ghép hai lớp, rào chắn, triển khai lên Flowable, ghi sổ), có đồng hồ đếm giây. Gói bị sửa dù một byte, gói của nhà phát hành chưa tin cậy, gói có căn cứ không nguyên văn trong kho luật hoặc tổng số giờ vượt thời hạn đều bị từ chối và ghi vào sổ cài nối chuỗi băm. Gói tải từ máy (USB) bị kiểm y như gói tải qua mạng.
- **Nguồn kiểu apt:** mỗi instance công bố `/packages/catalog.jsonld` (DCAT trên JSON-LD) và phát lại mọi gói nó đang giữ, nên tỉnh vẫn cài được của nhau khi Nguồn quốc gia tắt. Thêm nguồn chỉ cần URL: danh mục và từng gói được kiểm theo chuỗi chứng thư; chỉ nguồn `ngoai-` mới phải đối chiếu dấu vân tay khoá công khai trước khi thêm.
- **Cập nhật khi luật đổi:** màn hình so sánh hai phiên bản theo nghiệp vụ (lớp quốc gia thay đổi, lớp tỉnh của bạn giữ nguyên), nâng cấp ngay hoặc hẹn từ ngày hiệu lực. Hồ sơ đang chạy đi tiếp trên phiên bản cũ.
- **Mô phỏng:** gốc tin cậy và khoá của Bộ là mô phỏng. Nguồn quốc gia (`app/server/nationalSource.js`) là một dịch vụ nhỏ dựng hai gói mẫu `2.000815` và `2.000635` (thủ tục chỉ-quốc-gia, `app/data/national/services/`) từ dữ liệu có sẵn và ký bằng chứng thư của Bộ, cấp thẳng từ gốc mô phỏng; khoá riêng nằm trong OpenBao của Nguồn quốc gia, không bao giờ ra khỏi đó.

Nút **Tạo lớp tỉnh ở Xưởng** của một gói quốc gia trong Kho mở Xưởng đúng mã đó (`/thiet-ke?ma=<mã>`): hàng của mã nếu đã có, không thì một bản nháp mới được tra mã đúng một lần để điền sẵn các giá trị quốc gia. Mở Xưởng không qua Kho thì gõ mã vào ô Mã thủ tục rồi bấm **Tra mã**: [docs/guides/them-quy-trinh.md](docs/guides/them-quy-trinh.md#nhập-theo-mã-thủ-tục).

Instance cài sạch bằng lệnh ở mục "Cài đặt và chạy" không có nguồn nào, nên thẻ Tìm gói trống cho tới khi đặt `NATIONAL_SOURCE_URL` hoặc thêm nguồn; thủ tục xuất bản ở Xưởng vẫn tự đóng thành gói ký bằng khoá của instance. Chạy ba stack (Nguồn quốc gia, TP.HCM, Đồng Nai) để thử cài liên thông: [docs/guides/nhieu-instance.md](docs/guides/nhieu-instance.md).

## Nguồn dữ liệu và chốt chặn hiệu lực

Trang **`/nguon`** (mục «Nguồn dữ liệu» ở thanh trên, công khai, không cần đăng nhập) trả lời câu hỏi «con số này lấy ở đâu» trong một lần bấm. Dải chữ ở đầu trang nói thẳng: **«Chưa có người có chuyên môn pháp lý rà dữ liệu này.»** Trang có bốn phần:

- **Bằng chứng:** từng khẳng định về thủ tục 2.000635 và về Luật Hộ tịch 2026 kèm đoạn trích nguyên văn, đường dẫn tới văn bản, và một chip mức kiểm: *khớp văn bản gốc*, *các nguồn lệch nhau* hoặc *chưa đối chiếu được*. Không có mức nào gọi là «đã thẩm định».
- **Đối chiếu Luật 2014 → 2026:** 26 hàng, mỗi hàng là điều cũ, điều mới, loại thay đổi và độ tin cậy.
- **Quy trình nội bộ:** các bước và số giờ của 2.000635 ở TP.HCM, Hà Nội, Cao Bằng, Lạng Sơn, An Giang, Huế (Đồng Nai: không tìm thấy văn bản), và 55 quy trình của TP.HCM theo QĐ 3424/QĐ-UBND.
- **Cần xác minh:** những điểm chỉ người có chuyên môn kết luận được ([docs/du-lieu-can-xac-minh.md](docs/du-lieu-can-xac-minh.md)).

Dữ liệu trang đọc từ `GET /public/evidence`; máy chủ nạp và kiểm các tệp `app/data/evidence/`, `crosswalk/` và `qtnb/` một lần lúc khởi động, tệp sai hình dạng thì không khởi động. Nguồn, sha256 và cách sinh lại: [app/data/README.md](app/data/README.md).

**Chốt chặn hiệu lực.** Luật Hộ tịch 03/2026/QH16 đã nằm trong kho điều luật nhưng chỉ có hiệu lực từ 01/3/2027, nên hôm nay hệ thống không dùng nó: trợ lý không truy xuất và không trích điều của luật chưa hiệu lực, bộ chọn căn cứ của Xưởng không liệt kê nó, và một căn cứ thuộc luật đó có trạng thái «chưa có hiệu lực». Ở Kho, gói có căn cứ như vậy mang chip «Có căn cứ chưa có hiệu lực»; ở Xưởng, sau khi bấm «Tra mã», ô Mã thủ tục, ô căn cứ và hộp xác nhận xuất bản hiện dòng «Căn cứ chưa có hiệu lực». Đây chỉ là **cảnh báo, không chặn**: gói vẫn cài và thủ tục vẫn xuất bản được, vì tỉnh cần chuẩn bị gói có hiệu lực từ ngày sau. Luật có thêm ngày cuối còn hiệu lực (`effectiveTo` trong tệp luật, cột `effective_to`): sau ngày đó luật bị xử lý như luật chưa hiệu lực, và căn cứ mang trạng thái «hết hiệu lực» (Luật Hộ tịch 60/2014/QH13 hết hiệu lực sau 28/02/2027; Kho hiện chip «Có căn cứ hết hiệu lực» và bỏ chip xanh «Căn cứ còn hiệu lực»). Ngày dùng để so là ngày hôm nay theo giờ Việt Nam lấy từ đồng hồ máy chủ, hoặc ngày chọn ở ô «Xem như ngày» (mục «Luật theo thời gian» bên dưới). Thiết kế: [docs/design/2026-11-10-du-lieu-phap-ly-design.md](docs/design/2026-11-10-du-lieu-phap-ly-design.md).

## Luật theo thời gian

Luật đổi một lần thì cả nước phải cập nhật. Phần này cho thấy hệ thống trả lời theo ngày, chỉ ra thủ tục nào bị ảnh hưởng, soạn bản cập nhật căn cứ pháp lý, để người ở Bộ duyệt và phát hành ở lớp quốc gia. Thiết kế và các quyết định D1 đến D19: [docs/design/2026-11-10-luat-theo-thoi-gian-design.md](docs/design/2026-11-10-luat-theo-thoi-gian-design.md).

**Khoảng hiệu lực.** Mỗi luật có ngày bắt đầu (`effectiveFrom`) và có thể có ngày cuối còn hiệu lực (`effectiveTo`, tính cả ngày đó). Luật Hộ tịch 60/2014/QH13 hết hiệu lực sau 28/02/2027 (Luật 03/2026/QH16 Điều 29 khoản 2). Trước 01/3/2027 trợ lý trích luật 2014 và không trích luật 2026; từ 01/3/2027 thì ngược lại. Luật khác chưa có ngày cuối thì để trống, không đoán.

**Xem như ngày.** Ô «Xem như ngày» ở đầu mọi trang cho chọn một ngày từ 01/01/2020 đến 31/12/2040. Khi ngày khác hôm nay, một dải chữ «Đang xem như ngày dd/mm/yyyy» luôn hiện và nút «Về hôm nay» đưa về hiện tại. Ngày đó áp dụng cho trợ lý (`asOf` của `POST /public/ask`), bộ chọn căn cứ và trạng thái căn cứ của Xưởng, Kho và trang một điều luật (`/id/law/...`, hiện «Còn hiệu lực», «Chưa có hiệu lực từ ngày» hay «Hết hiệu lực từ ngày»). Ngày chỉ đổi cách đọc, không ghi gì. Giá trị giữ trong `sessionStorage` của tab. Bảng tác động bên dưới **không** đổi theo ngày này.

**Phiên bản thủ tục theo ngày.** Mỗi gói mà instance giữ lưu kèm thủ tục của nó. Hỏi trợ lý cho một ngày khác hôm nay thì đoạn thủ tục là của phiên bản có hiệu lực ngày đó (`GET /api/packages/versions?code=&asOf=` cho Sở và Bộ). Chỉ biết những gói instance đã giữ: gói chưa kéo về thì chưa có trong danh sách phiên bản.

**Bảng tác động.** Trang **`/cap-nhat-luat`** («Cập nhật luật», vai Sở và Bộ; phần «Tác động») trả lời «Luật X ảnh hưởng N thủ tục»: mỗi thủ tục trích một điều của luật cũ, nằm ở đâu (đang chạy, trong gói đã giữ, trong danh mục các nguồn), điều cũ nào được trích, điều mới tương ứng theo bảng đối chiếu, và trạng thái bản cập nhật (chưa soạn, bản nháp, đã duyệt, đã phát hành). Một nguồn đang bật nhưng chưa đọc được danh mục thì không góp thủ tục nào vào bảng.

**Bản nháp cập nhật.** Bộ chọn luật cũ, luật mới và nguồn bản nháp. Mỗi điều cũ đang được trích là một dòng, dùng chung cho mọi thủ tục trích nó.

- **Từ bảng đối chiếu** (mặc định): dựng từ 26 hàng làm tay trong `app/data/crosswalk/`, không cần mô hình, là đường lui khi mô hình chậm hay sai.
- **AI soạn**: mô hình (`LLM_MODEL`, mặc định `qwen3:4b-instruct`) đọc điều cũ nguyên văn cùng tối đa 5 điều của luật mới do một bước chọn trước (xếp hạng từ khoá, không dùng mô hình), rồi chọn điều tương ứng, trích hai đoạn và ghi chú thay đổi. Chạy nền; trang hỏi lại mỗi 2 giây cho tới khi soạn xong. Dòng mô hình lỗi hay quá hạn ghi lỗi của riêng dòng đó, không làm hỏng cả bản cập nhật. **Bản nháp AI chỉ là nháp**, mang nhãn «Do AI soạn», không bao giờ tự duyệt.

**Máy kiểm nguyên văn.** Mỗi đoạn trích của đề xuất phải là đoạn con nguyên văn của đúng điều luật nó nêu (so sau khi chuẩn hoá Unicode NFC và gộp các dãy khoảng trắng; tìm chuỗi con thuần, không dựng biểu thức chính quy từ đoạn trích). Đoạn không có trong điều luật bị loại khỏi đề xuất và dòng ghi «Không ghép được»; chip «Đã kiểm nguyên văn» chỉ hiện cho đoạn qua kiểm, ngược lại là «Chưa kiểm». Với đề xuất của AI, đoạn rỗng, dưới 20 ký tự hay chiếm từ 95% điều luật trở lên không tính là đã kiểm. Văn bản luật gửi cho mô hình là dữ liệu, không phải lời lệnh.

**Bộ duyệt.** Chỉ vai Bộ (`designer-bo`) ghi ở trang này; vai Sở chỉ xem và thấy dải chữ «Bạn xem bản cập nhật với vai Sở: Bộ là người duyệt và phát hành.». Mỗi dòng có ba lựa chọn: **Chấp nhận** đề xuất, **Sửa** (chọn điều mới và đoạn trích trong luật mới, tối đa 3 điều, đoạn trích vẫn qua máy kiểm) hoặc **Bác** (bắt buộc ghi lý do từ 10 ký tự, ví dụ «chờ nghị định»). Đề xuất của AI không sửa được; mọi quyết định và chỉnh sửa lưu vết `{action, before, after, by, at}`. Tiếp theo, mỗi thủ tục bị ảnh hưởng hiện lời `x:processingTimeNote` và `offers.description` cũ và ô sửa; hệ thống kiểm mọi số tiền và thời hạn trong chữ phải có trong một điều được trích, giá phải có trong một điều được trích, và ngưỡng `x:verificationTime` (nếu có) phải được nêu. Thủ tục không qua thì không phát hành được và màn hình nói rõ số nào thiếu. Chỉ khi mọi dòng đã quyết định và mọi thủ tục có gói quốc gia qua kiểm thì nút «Duyệt bản cập nhật» mới bật; thủ tục do tỉnh quản lý (không có gói quốc gia) không phải qua kiểm này để duyệt, vì Bộ không phát hành nó và tỉnh tự cập nhật trong Xưởng. Giá trị lệ phí, thời hạn máy đọc và giấy tờ không đổi trong bản cập nhật; chỉ căn cứ pháp lý và hai trường chữ trên đổi.

**Số đo AI.** Trên màn hình duyệt của bản nháp AI có một dòng độ đúng so với bảng đối chiếu làm tay (đáp án). `scripts/eval-law-mapping.mjs` in lại con số này; script gọi mô hình qua `LLM_URL` (mặc định `http://ollama:11434/v1`, chỉ truy cập được trong mạng Docker) nên chạy trong container `app` khi stack đang chạy:

```bash
docker compose run --rm --no-deps -T -v "$PWD/scripts:/scripts:ro" -v "$PWD/app/server:/app/server:ro" app node /scripts/eval-law-mapping.mjs > app/eval/results/law-mapping.json
```

Script chạy lần lượt từng điều cũ của bảng đối chiếu, in một dòng mỗi điều ra stderr, rồi ghi JSON `{summary, rows, items}` (mô hình, ngày, điều đúng, giây mỗi điều) ra stdout. Đây là số đo, không phải cổng: điểm thấp vẫn thoát với mã 0. Ngoài ra bước chọn trước chỉ giữ tối đa 5 điều của luật mới, nên **danh sách rút gọn giới hạn độ phủ**: trên bảng đối chiếu 26 hàng (6 điều cũ), bước chọn trước giữ đúng điều đáp án ở 5 trên 6 điều cũ; số này đo riêng bước chọn trước, chưa tính mô hình. Số đo trên mô hình thật (đo ngày 2026-11-10, mô hình `qwen3:4b-instruct`, trên bảng đối chiếu 26 hàng, hai lần): 1/6 điều cũ ghép đúng (16,7%) và 3/6 (50%); mỗi lần 2 trên 6 dòng là lỗi mô hình; 2,45–11,54 giây mỗi điều, 37,2 và 31,7 giây cả bảng. Mô hình nhỏ có khi trả đoạn trích mới dưới dạng một chuỗi thay vì danh sách (khi chỉ chọn một điều), số điều dưới dạng một số hay chuỗi số, hoặc đoạn trích cũ dưới dạng danh sách chuỗi; hệ thống đưa các dạng này về đúng lược đồ rồi mới kiểm nguyên văn như mọi đoạn trích khác.

Sau hai lần đo đó, cách gọi mô hình đổi như sau. Lời gọi dùng `temperature` 0 và `seed` cố định, nên cùng một điều và cùng văn bản luật cho cùng đề xuất (trên máy đo, hai lần đo liền nhau giống hệt nhau). Prompt yêu cầu câu ngắn nhất nêu quy định (một hai câu, 20–300 ký tự) chép đúng từng chữ, không chép dòng tiêu đề «Điều …», và chỉ chọn số trong dòng «SỐ ĐIỀU ĐƯỢC CHỌN» ở cuối tin nhắn; không điều nào khớp thì để trống, đó là câu trả lời hợp lệ. Đoạn trích dài quá 1.500 ký tự không bị cắt bớt (phần cắt ra có thể nguyên văn mà không đủ quy định): đoạn đó bị bỏ và dòng ghi «Không ghép được» kèm lý do. Khi lời gọi công cụ sai dạng, chỉ chọn điều ngoài danh sách rút gọn hoặc chỉ có đoạn trích quá dài, hệ thống hỏi lại **đúng một lần**, lý do ghi sau phần dữ liệu và không chép lại lời mô hình; tối đa hai lần gọi cho mỗi điều, mỗi lần trong hạn 60 giây. Lỗi gọi (hàng đợi đầy, HTTP, quá hạn, dừng) không hỏi lại.

Số đo từng bước trên `hcm` (ngày 2026-11-10, `qwen3:4b-instruct`, bảng đối chiếu 26 hàng):

| Bước | Điều cũ ghép đúng | Lỗi mô hình | Giây cả bảng |
| --- | --- | --- | --- |
| Trước khi đổi (hai lần) | 1/6 và 3/6 | 2 và 2 | 37,2 và 31,7 |
| `temperature` 0 và `seed` (hai lần) | 2/6 và 2/6 | 2 và 2 | 33,5 và 33,6 |
| Thêm prompt mới (một lần) | 3/6 | 1 | 33,0 |
| Thêm bỏ đoạn quá dài và hỏi lại một lần | chưa đo | | |

Thêm một ví dụ dạng lời gọi vào prompt đã thử hai cách viết; cả hai đều kém hơn (1/6, 4 lỗi mô hình) nên không giữ. Sáu điều là mẫu rất nhỏ: chênh một hai điều giữa các bước chưa đủ để nói cách nào tốt hơn hẳn. Với prompt mới, Điều 16 (điều có đáp án không nằm trong danh sách rút gọn) được ghép sai sang hai điều khác trong danh sách, đoạn trích vẫn nguyên văn; đây đúng là kiểu sai máy kiểm không bắt được, nên người ở Bộ vẫn phải duyệt từng dòng. Ba lần đo sau cùng **chưa làm được** vì GPU của máy đo ngừng hoạt động giữa chừng (mô hình chạy trên CPU thì mọi lời gọi quá hạn 60 giây).

**Phát hành lớp quốc gia.** Sau khi duyệt, nút «Phát hành» (chỉ Bộ) gửi từng thủ tục có gói quốc gia tới Nguồn quốc gia. Yêu cầu được **ký bằng khoá của chính instance** ([ADR 0019](docs/adr/0019-yeu-cau-phat-hanh-co-chu-ky.md)); Nguồn quốc gia kiểm chuỗi chứng thư tới gốc của nó, chứng thư chưa thu hồi, nhà phát hành có trong `app/data/national/publishers.json`, thời điểm trong ±5 phút, `nonce` chưa dùng, `version` lớn hơn bản mới nhất, `effectiveFrom` không sớm hơn ngày hiệu lực của luật mới, mọi đoạn trích là đoạn con nguyên văn của điều luật trong kho, mọi luật được trích còn hiệu lực vào ngày đó và quy tắc số liệu ở trên. Hợp lệ thì dựng gói mới (`phien_ban` lớn hơn, `hieu_luc_tu` là ngày luật mới có hiệu lực), ký bằng khoá quốc gia và đưa vào danh mục. Tỉnh thấy bản mới ở tab «Cập nhật» của Kho (lấy danh mục mỗi 15 phút, hoặc bấm làm mới) và nâng cấp hay hẹn nâng cấp «từ 01/3/2027» bằng cơ chế sẵn có; không tỉnh nào bị cài tự động. Kết quả từng thủ tục và lưu vết `{code, ref, version, at, by}` nằm trong bản cập nhật. Thủ tục do tỉnh quản lý không được gửi đi: trên instance đã nối Nguồn quốc gia (như `hcm`), «Phát hành» trả kết quả đánh dấu `local` («Thủ tục do tỉnh quản lý: tỉnh tự cập nhật trong Xưởng») cho từng thủ tục đó.

**Giới hạn đã biết của phần này** (ghi đủ ở mục «Hạn chế đã biết» bên dưới):

- Dữ liệu pháp lý vẫn **chưa có người rà**: «Duyệt» của Bộ trong màn hình là duyệt nội dung bản nháp, không phải thẩm định pháp lý, và nhãn «Chưa có người rà» luôn hiện cạnh dữ liệu pháp lý.
- Bản nháp AI do mô hình 4B soạn có thể ghép sai; mọi đoạn trích đều được máy kiểm là nguyên văn, nhưng máy không kiểm được ý nghĩa, nên người ở Bộ duyệt từng dòng.
- Bản phát hành thêm qua `POST /releases` nằm trong bộ nhớ của Nguồn quốc gia và mất khi Nguồn quốc gia khởi động lại.
- Danh sách instance được phép phát hành là tệp `app/data/national/publishers.json` trong kho: instance nào có tên trong đó phát hành được mọi thủ tục quốc gia (giả định mô phỏng).
- Danh mục đã ký trong cùng ngày theo giờ Việt Nam có thể bị phát lại tới nửa đêm.
- Instance không nối Nguồn quốc gia (ví dụ máy một stack mặc định): vẫn xem tác động, soạn và duyệt được, nhưng «Phát hành» báo 409 «chưa nối Nguồn quốc gia» (nút không hiện ở trạng thái đó).
- Thủ tục do tỉnh tự quản lý, không có gói quốc gia (`1.000894` và `1.001193` của TP.HCM), có tác động và bản nháp nhưng không phát hành: tỉnh tự cập nhật trong Xưởng; màn hình liệt kê riêng và kèm căn cứ mới đã duyệt.
- Trong dữ liệu mẫu, `1.000894`, `1.001193` và thủ tục quốc gia `2.000635` trích Luật Hộ tịch 2014, nên từ 01/3/2027 chúng mang trạng thái «hết hiệu lực»; đây là kịch bản trình diễn bước cập nhật.

## Yêu cầu

- Docker 24+ và Docker Compose v2.24.4+, `linux/amd64` (đã kiểm); `linux/arm64` chưa chạy thử, xem ADR 0011
- Khoảng 12 GB RAM trống (dịch vụ nhận giọng nói `asr` dùng khoảng 200 MB, giới hạn 1 GB, đổi bằng `ASR_MEM_LIMIT`; dịch vụ đọc to `tts` dùng khoảng 1,9 GiB, giới hạn 3 GB, đổi bằng `TTS_MEM_LIMIT`; dịch vụ đọc giấy tờ `ocr` giới hạn 2 GB, đổi bằng `OCR_MEM_LIMIT`)
- GPU NVIDIA (khuyến nghị, từ 4 GB VRAM) và NVIDIA Container Toolkit. Không có GPU thì mô hình chạy bằng CPU, chậm hơn nhiều.
- `curl`, `jq` (chỉ cần cho các script kiểm tra và để chép lại ảnh chụp thủ tục quốc gia ở `app/data/snapshots/`, lệnh trong [app/data/README.md](app/data/README.md#ảnh-chụp-thủ-tục-quốc-gia-snapshotsservicesjsonld))

## Cài đặt và chạy

```bash
./scripts/init-env.sh      # sinh/bổ sung .env (mật khẩu ngẫu nhiên, tự bật GPU nếu Docker dùng được)
docker compose up -d       # dựng Tầng 1 + Tầng 2
./scripts/smoke.sh         # kiểm tra 4 dịch vụ lõi và các quy tắc chặn của cổng
./scripts/test-sql.sh      # kiểm thử SQL (sổ ghi cần cơ sở dữ liệu trống: chạy ngay sau lần cài đầu, trước e2e.sh)
./scripts/e2e.sh           # chạy trọn luồng qua API của ứng dụng (cần mô hình AI)
cd app && npm ci && npm test
```

Lần chạy đầu cần tải image và hai mô hình (`qwen3:4b-instruct`, `bge-m3`, tổng khoảng 4 GB); build ảnh `asr` tải thêm mô hình Gipformer (khoảng 73 MB) và build ảnh `tts` tải ba bộ mô hình VieNeu-TTS và codec (khoảng 0,8 GB), build ảnh `ocr` tải thêm Tesseract và dữ liệu tiếng Việt từ kho Debian; các gói Python của ba ảnh đều kiểm hash; Flowable khởi động khoảng 1 phút, lần đầu ứng dụng còn tính embedding cho toàn bộ điều luật và địa giới.
Chỉ chạy Tầng 1: `docker compose -f docker-compose.yml up -d`.
Tắt nhận giọng nói và đọc to (máy yếu, hoặc không cần micro và loa): thêm `:compose.no-voice.yml` vào cuối `COMPOSE_FILE` trong `.env`. Ứng dụng vẫn chạy, ô hỏi chỉ không có nút micro, câu trả lời không được đọc to.

Tắt dịch vụ đọc giấy tờ `ocr` (máy yếu): thêm `:compose.no-ocr.yml` vào cuối `COMPOSE_FILE` trong `.env`. Ứng dụng vẫn chạy, phần «Hệ thống đang chạy» ở trang `/` ghi «Không bật». Bật lại: `docker compose --profile ocr up -d ocr`.
Máy đã có `.env` từ trước: chạy lại `./scripts/init-env.sh` một lần trước `docker compose up -d`. Lệnh chỉ thêm biến còn thiếu (như `OPENBAO_SEAL_KEY`, `BAO_APP_ROLE_ID`) và giữ nguyên mọi giá trị bạn đã có. Hạt khoá ký gói và khoá công khai của Bộ còn sót trong `.env` cũ thì vô hại, không ai đọc nữa: gói nay ký bằng khoá trong OpenBao.
Máy cài trước khi có tài khoản khách: sau `docker compose up -d` chạy thêm `./scripts/upgrade-guest.sh` (thêm client `vnegov-guest` vào Keycloak và `guest_client_secret` vào OpenBao, giữ nguyên người dùng và hồ sơ; chạy lại bao nhiêu lần cũng được). `scripts/deploy-prod.sh` tự chạy cả `init-env.sh` lẫn script này.
Máy cài trước khi có vai Bộ: Keycloak chỉ nạp realm ở lần khởi động đầu, nên vai `designer-bo` và tài khoản `quantri.bo` không tự xuất hiện. Sau `docker compose up -d`, chạy **một lần** từ gốc kho `./scripts/upgrade-roles.sh` (stack khác: `ENV_FILE=.env.hcm ./scripts/upgrade-roles.sh`). Cần stack đang chạy (dịch vụ `keycloak` đã lên), `.env` (hoặc tệp `ENV_FILE`) có `DEMO_USER_PASSWORD` và `KEYCLOAK_ADMIN_PASSWORD`, và `jq` trên máy. Script đọc tài khoản Bộ từ `REALM_FILE` (mặc định `./platform/keycloak/realm-vnegov.json`; `.env.dong-nai` đặt tệp Đồng Nai), thêm vai và từng tài khoản còn thiếu, gán vai, rồi in những gì đã làm hoặc `Bộ/Sở roles already set up`; giữ nguyên người dùng và hồ sơ, chạy lại bao nhiêu lần cũng được, và dừng với lỗi rõ khi Keycloak không trả lời. `scripts/deploy-prod.sh` **không** tự chạy script này. Token đã cấp giữ vai cũ tới khi hết hạn hoặc đăng nhập lại.
Kiểm thử liên thông nhiều instance (`./scripts/test-federation.sh`) dựng ba stack và **xoá dữ liệu** của `hcm` và `dong-nai`, nên không nằm trong các lệnh trên: xem [docs/guides/nhieu-instance.md](docs/guides/nhieu-instance.md).

| Địa chỉ | Dùng để |
|---|---|
| http://localhost:8000 | Ứng dụng: cổng tổng quan (trang chủ: ô hỏi và danh sách thủ tục có sẵn, mỗi vai một cửa, trạng thái hệ thống), hỏi đáp (`/hoi-dap`), thủ tục, hồ sơ, cán bộ, thiết kế, đồ thị |
| http://localhost:8000/id/graph.jsonld | Toàn bộ đồ thị dữ liệu liên kết TP.HCM |
| http://localhost:9080 | Cổng API |
| http://localhost:8080 | Keycloak: trang đăng nhập; trang quản trị dùng user `admin`, mật khẩu `KEYCLOAK_ADMIN_PASSWORD` trong `.env` |

Phát triển giao diện: `cd app && npm install && npm run dev` (http://localhost:5173, gọi API qua BFF đang chạy ở :8000; đổi địa chỉ BFF bằng biến `BFF_URL`).

Dừng: `docker compose down`. Xóa dữ liệu nhưng giữ mô hình AI: `docker compose down && docker volume rm vnegov_pgdata vnegov_jwks vnegov_s3data`. Xóa sạch cả mô hình: `docker compose down -v`.
Realm Keycloak và dữ liệu khởi tạo chỉ được nạp khi volume còn trống: máy đã chạy bản cũ (giấy xác nhận sinh viên) phải xóa volume như trên. Cũng vậy với bản có vai `officer` và tài khoản `canbo.*`: ba vai `mot-cua`, `cong-chuc`, `lanh-dao` và tài khoản `motcua.*`, `congchuc.*`, `lanhdao.*` chỉ có sau khi dựng lại volume. Hồ sơ nộp trước bản ba vai (việc dành cho `officer`) không được hỗ trợ và mất theo volume.

### Tài khoản thử

Mật khẩu của mọi tài khoản thử là giá trị `DEMO_USER_PASSWORD` trong `.env` (do `scripts/init-env.sh` sinh ngẫu nhiên); tài khoản khai báo trong `platform/keycloak/realm-vnegov.json`. Trang đăng nhập của Keycloak liệt kê các tài khoản đó theo vai (theme ở `platform/keycloak/theme/`): bấm vào một tài khoản để điền sẵn tên đăng nhập, mật khẩu tự nhập. Trang không in mật khẩu.

### Chế độ người cao tuổi

Ở các trang **Hỏi đáp**, **Thủ tục** và **Hồ sơ của tôi**, bấm **Chữ lớn** trên thanh đầu trang (có ở trang `/` và ba trang này) (hoặc mở địa chỉ có `?cao-tuoi=1`, ví dụ cho mã QR riêng; mã QR cũ trỏ `/?cao-tuoi=1` được chuyển sang `/hoi-dap?cao-tuoi=1`, và khi chế độ đang bật thì trang `/` tự mở Hỏi đáp) để chuyển sang giao diện từng bước: chữ 20px, nút 56px, mỗi màn hình một việc, micro lớn ở giữa, nút **Gọi cán bộ hỗ trợ** luôn ở đáy trang. Hỏi đáp có năm màn hình (hỏi, chọn phường, đang tìm, trả lời, chưa chắc chắn); Tạo hồ sơ đi từng ô một rồi xem lại và gửi; Hồ sơ của tôi hiện thẻ lớn, chi tiết một hồ sơ và bổ sung từng ô. Câu trả lời tự đọc to theo mặc định "Luôn luôn" (đổi được), nhãn từng ô và ý kiến của cán bộ có nút **Đọc to** khi dịch vụ giọng nói chạy. Lựa chọn nhớ theo máy; bấm lại **Chữ lớn** (hoặc mở `?cao-tuoi=0`) để tắt. Chế độ này tự ẩn nhân vật 3D và không đổi các trang của cán bộ và nhà thiết kế ([thiết kế](docs/design/2026-11-09-nguoi-cao-tuoi-goi-can-bo-design.md)).

### Tiến độ hồ sơ

Ở **Hồ sơ của tôi**, bấm **Xem tiến độ** dưới một hồ sơ để thấy các bước của thủ tục (Tiếp nhận, Thẩm định, Ký duyệt, Trả kết quả): bước nào đã xong, bước nào đang ở đây, bước nào chưa tới, kèm một câu về hạn như "Dự kiến xong trước 17:00 ngày 10/11. Còn 1 ngày làm việc." Hồ sơ chờ bạn bổ sung không có hạn (thời gian chờ không tính vào hạn); hồ sơ bị từ chối dừng ở bước từ chối. Ở chế độ người cao tuổi, tiến độ nằm trong màn chi tiết một hồ sơ và đọc to được. Bước nội bộ của cán bộ không hiện.

### Gọi cán bộ hỗ trợ

Ở trang **Hỏi đáp**, **Thủ tục** và **Hồ sơ của tôi**, thanh nút cố định ở đáy trang cho người dân gọi một người thật. Bấm **Gọi cán bộ hỗ trợ**, đọc dòng cho biết cán bộ sẽ xem đoạn trò chuyện gần đây, điền số điện thoại (không bắt buộc) và phường/xã rồi bấm **Gửi**; không cần đăng nhập. Màn hình hiện ba mốc "Đã gửi", "Cán bộ đã nhận", "Đã xong" và một mã theo dõi lưu trên máy, tự cập nhật mỗi 30 giây. Cán bộ Một cửa (ví dụ `motcua.saigon`) mở `/can-bo`, mục **Yêu cầu hỗ trợ**, bấm **Đã nhận** rồi **Xong**; chỉ thấy yêu cầu của phường mình và các yêu cầu chưa chọn phường. Số điện thoại bị xóa khi xong hoặc sau 24 giờ ([thuật ngữ](CONTEXT.md), [thiết kế](docs/design/2026-11-09-nguoi-cao-tuoi-goi-can-bo-design.md)).

### Tài khoản khách

Khán giả không cần tài khoản: ở trang **Thủ tục** bấm **Dùng thử với tư cách khách** để có một tài khoản người dân tạm (`khach-…`), sống 24 giờ, nộp tối đa 3 hồ sơ. Hồ sơ và giấy của khách mang nhãn **DỮ LIỆU THỬ** (cả trên tệp PDF và trang kiểm chứng `/v`); biểu mẫu điền sẵn tên giả. Khách đã tạo một giờ mà chưa nộp hồ sơ nào bị dọn sớm, để vài máy không giữ hết chỗ của `GUEST_MAX_ACTIVE` suốt một ngày. Hết hạn thì ứng dụng xóa người dùng, hồ sơ, tiến trình (cả lịch sử) và tệp, và thu hồi giấy đã cấp. Tài khoản thử ở trên dành cho đội trình diễn ([thuật ngữ](CONTEXT.md), [thiết kế](docs/design/2026-11-09-tai-khoan-khach-design.md)).

Để có sẵn một tháng làm việc mô phỏng (4 thủ tục đã đóng gói, 28 hồ sơ ở mọi bước của luồng ba vai với đồng hồ đúng hạn, sắp hết hạn và quá hạn, giấy đã cấp và đã thu hồi, câu hỏi chuyển đến), chạy `./scripts/seed-demo.py` sau khi stack đã lên (cần `python3`; `ENV_FILE=.env.hcm` cho stack khác, `SEED_FORCE=1` để thêm vào stack đã có hồ sơ). Người và số giấy tờ trong đó là bịa, không có dữ liệu công dân thật.

| User | Vai trò |
|---|---|
| `dan.an` (Nguyễn Văn An), `dan.binh` (Trần Thị Bình) | Người dân (`citizen`) |
| `motcua.saigon`, `congchuc.saigon`, `lanhdao.saigon` | Ba vai của Phường Sài Gòn (`mot-cua`, `cong-chuc`, `lanh-dao`; `ward_code` 26740) |
| `motcua.phucuong`, `congchuc.phucuong`, `lanhdao.phucuong` | Ba vai của Phường Thủ Dầu Một (`ward_code` 25747; tên tài khoản giữ tên phường cũ Phú Cường) |
| `motcua.dongnai`, `congchuc.dongnai`, `lanhdao.dongnai` | Ba vai của Phường Biên Hòa (`ward_code` 26068), chỉ có ở instance Đồng Nai: xem [docs/guides/nhieu-instance.md](docs/guides/nhieu-instance.md) |
| `quantri` | Quản trị nghiệp vụ cấp Sở: dùng trình thiết kế và Kho đầy đủ, lưu và xuất bản (`designer`) |
| `quantri.bo` (`quantri.bo.dongnai` ở instance Đồng Nai) | Quản trị nghiệp vụ cấp Bộ, chỉ xem và chạy thử ở Xưởng và Kho (`designer-bo`) |

Muốn thấy một hồ sơ đi hết luồng: nộp bằng `dan.an`, rồi lần lượt đăng nhập `motcua.saigon`, `congchuc.saigon`, `lanhdao.saigon` (và `motcua.saigon` lần nữa để trả kết quả).

Hỏi đáp, danh mục, trang dữ liệu liên kết và trang kiểm chứng không cần đăng nhập.

## Tích hợp AI qua MCP

Một đơn vị bên ngoài cắm trợ lý AI của họ (Claude, ChatGPT) vào VNeGov qua giao thức MCP: sáu công cụ chỉ đọc (tra phường, tìm và xem thủ tục, đọc điều luật, kiểm chứng giấy, hỏi trợ lý), mỗi kết quả kèm địa chỉ nguồn `/id/…`. Không có công cụ ghi, không trả hồ sơ hay dữ liệu cá nhân. Cán bộ Sở cấp và thu hồi quyền theo từng tài khoản ở trang **Truy cập AI** (`/truy-cap-mcp`); thu hồi có hiệu lực trong vài giây. MCP **tắt theo mặc định**: bật bằng cách thêm `:compose.mcp.yml` vào `COMPOSE_FILE` trong `.env`, rồi chạy `./scripts/init-env.sh`, `docker compose up -d` và `./scripts/upgrade-mcp.sh`; tắt bằng cách bỏ tệp đó khỏi `COMPOSE_FILE` rồi chạy `docker compose up -d --remove-orphans`. Các bước đầy đủ, biến cấu hình, cách thêm connector trong Claude và những gì chưa kiểm: [docs/guides/mcp-ket-noi.md](docs/guides/mcp-ket-noi.md); quyết định: [ADR 0021](docs/adr/0021-mcp-cam-rut.md). Kiểm trọn luồng (stack riêng, không cần mô hình AI): `./scripts/e2e-mcp.sh`.

## Kịch bản demo 15 phút

Xem [docs/demo/kich-ban.md](docs/demo/kich-ban.md): câu hỏi về phường cũ ở Bình Dương và trang đồ thị (2025), phường cũ bị chia, nộp hồ sơ → cán bộ với ghi chú AI → duyệt → quét QR (2023 + sổ ghi), thêm thủ tục bằng trình thiết kế và trợ lý trích dẫn ngay (2024), số liệu đánh giá.

## Đánh giá trợ lý

Bộ 40 câu hỏi có đáp án chuẩn viết từ dữ liệu đã tuyển chọn (phường thường, phường bị chia, tên trùng, địa danh Bình Dương / Bà Rịa - Vũng Tàu cũ, câu hỏi thủ tục, ngoài phạm vi, câu dụ bịa), chạy với truy xuất và LLM thật. Chi tiết: [docs/danh-gia-tro-ly.md](docs/danh-gia-tro-ly.md); chạy lại: `scripts/eval-assistant.sh`.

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
| `.env`: `ASR_THREADS`, `ASR_MEM_LIMIT` | Nhận giọng nói (Gipformer chạy bằng sherpa-onnx, [ADR 0016](docs/adr/0016-giong-noi-tai-cho.md)): số luồng CPU (`4`) và giới hạn bộ nhớ của container (`1g`) |
| `.env`: `ASR_URL`, `ASR_CONCURRENCY`, `VOICE_MAX_WAIT_SECONDS` | Địa chỉ dịch vụ nhận giọng nói (mặc định `http://asr:8080`, cùng API với `voice/asr/server.py`), số lượt nhận giọng chạy cùng lúc (`1`), và số giây một lượt được chờ tới lượt trước khi người dùng nhận "Hệ thống đang bận" (`30`). Hàng đợi này tách khỏi hàng LLM |
| `.env`: `TTS_MODEL`, `TTS_VOICE`, `TTS_THREADS`, `TTS_MEM_LIMIT` | Đọc to (VieNeu-TTS v3 chạy bằng onnxruntime, [ADR 0016](docs/adr/0016-giong-noi-tai-cho.md)): mô hình `turbo` (mặc định, 48 kHz) hoặc `nano` (nhẹ hơn, kém hơn), tên giọng (để trống thì dùng giọng mặc định của mô hình: "Adam bựa" cho `turbo`, "Adam" cho `nano`; tên không có trong mô hình thì dịch vụ không khởi động), số luồng CPU (`4`) và giới hạn bộ nhớ của container (`3g`) |
| `.env`: `TTS_URL`, `TTS_CONCURRENCY`, `TTS_VERIFY_MAX_WER`, `TTS_RETRIES` | Địa chỉ dịch vụ đọc to (mặc định `http://tts:8080`, cùng API với `voice/tts/server.py`), số câu đọc cùng lúc (`1`), tỉ lệ từ sai tối đa khi `asr` nghe lại câu vừa đọc (`0.15`) và số lần đọc lại một câu nghe không khớp (`2`). Hàng đợi này tách khỏi hàng LLM và hàng `asr` |
| `.env`: `OCR_THREADS`, `OCR_MEM_LIMIT`, `OCR_MAX_BYTES` | Đọc giấy tờ (dịch vụ `ocr`, chỉ nghe trong mạng Docker, Tesseract với dữ liệu tiếng Việt): số luồng CPU (`4`), giới hạn bộ nhớ của container (`2g`) và cỡ tệp lớn nhất được đọc (`10485760` byte, quá thì trả 413) |
| `.env`: `OCR_URL`, `OCR_ENABLED` | Địa chỉ dịch vụ đọc giấy tờ (mặc định `http://ocr:8000`, cùng API với `ocr/server.py`); `compose.no-ocr.yml` đặt `OCR_ENABLED=false` để trang `/` ghi «Không bật» thay vì «Ngừng» |
| `.env`: `PAPER_MAX_BYTES`, `PAPER_MAX_PAGES` | Đọc giấy tờ của người dân (`POST /public/papers/read`, không lưu gì): cỡ tệp lớn nhất nhận vào (`10485760` byte, quá thì trả 413; giữ không lớn hơn `OCR_MAX_BYTES`) và số trang đọc tối đa từ một tệp (`2`, nhiều hơn thì trả 413) |
| `.env`: `READER_MODEL`, `READER_CONTEXT`, `READER_TIMEOUT_SECONDS`, `READER_CONCURRENCY` | Đọc từ tài liệu ([ADR 0018](docs/adr/0018-doc-tai-lieu.md)): mô hình (để trống thì dùng `LLM_MODEL`, tức `qwen3:4b-instruct`; `qwen3:8b` dùng được nhưng chậm hơn và bỏ một trường của tờ khai khai sinh mẫu, xem mục "Đọc từ tài liệu"), cửa sổ ngữ cảnh (`8192`), số giây tối đa mỗi lần đọc (`120`) và số lần đọc cùng lúc (`1`). Hàng đợi này tách khỏi hàng LLM của trợ lý, nhưng hai bên dùng chung một Ollama |
| `.env`: `READER_MAX_CHARS`, `MAX_DOC_PAGES`, `EXTRACT_TIMEOUT_SECONDS`, `READER_MAX_MEMORY_MB` | Giới hạn khi rút chữ: số ký tự gửi cho mô hình (`18000`, tương ứng cửa sổ 8192; quá thì báo "quá dài", không cắt thầm lặng), số trang tối đa (`50`), số giây rút chữ (`10`) và mức bộ nhớ tiến trình được tăng khi rút chữ, tính bằng MB (`768`). Đổi `READER_CONTEXT` thì đổi `READER_MAX_CHARS` theo |
| `.env`: `OLLAMA_URL` | Địa chỉ API gốc của Ollama cho chức năng đọc (dùng `/api/chat`). Để trống thì suy ra từ `LLM_URL` bỏ hậu tố `/v1`. Nếu `LLM_URL` trỏ tới máy chủ không phải Ollama thì phải đặt `OLLAMA_URL` tới một Ollama, nếu không mọi lần đọc báo máy AI không chạy |
| `.env`: `LLM_ENABLED`, `VOICE_ENABLED` | `compose.no-llm.yml` đặt `LLM_ENABLED=false`, `compose.no-voice.yml` đặt `VOICE_ENABLED=false`, để phần «Hệ thống đang chạy» ở trang `/` ghi các dịch vụ đó là «Không bật» thay vì «Ngừng». Mặc định bật. Dùng `compose.no-llm.yml` với `LLM_URL` trỏ ra mô hình ngoài thì đặt `LLM_ENABLED=true` |
| `.env`: `PUBLIC_URL` | Địa chỉ in vào mã QR và gốc của URI dữ liệu liên kết (`${PUBLIC_URL}/id/...`), mặc định `http://localhost:8000`. Đổi xong chạy `docker compose up -d` |
| `.env`: `CHECKLIST_TTL_DAYS` | Số ngày giữ phiếu chuẩn bị hồ sơ đã lưu (mã `PCB-xxxx-xx`); quá hạn thì bị xoá mỗi giờ. Mặc định `30`. Đổi xong chạy `docker compose up -d` |
| `.env`: `ANSWER_DUE_DAYS` | Số ngày lịch Sở có để trả lời câu hỏi người dân gửi qua «Hỏi cán bộ» (mã `HD-xxxx-xxxx`, theo dõi ở `/theo-doi`). Mặc định `2`. Đổi xong chạy `docker compose up -d` |
| `.env`: `GUEST_PER_IP_HOUR`, `GUEST_MAX_ACTIVE`, `GUEST_MAX_CASES` | Tài khoản khách: số khách tạo mỗi giờ từ một IP (`60`, cả hội trường thường chung một IP; sau proxy cần `TRUST_PROXY`), số khách còn hạn cùng lúc (`500`), số hồ sơ mỗi khách (`3`) |
| `.env`: `SUPPORT_PER_IP_HOUR` | Gọi cán bộ hỗ trợ: số yêu cầu gửi mỗi giờ từ một IP (`60`, cả hội trường thường chung một IP; sau proxy cần `TRUST_PROXY`) |
| `.env`: `GUEST_CLIENT_SECRET` | Bí mật của client Keycloak `vnegov-guest` (chỉ có `manage-users`, `view-users`), `scripts/init-env.sh` sinh; OpenBao chép vào `kv/app`. Thiếu trong `kv/app` thì ứng dụng vẫn chạy, nút khách ẩn |
| `.env`: `VERIFY_PDF_MAX_MB` | Dung lượng tối đa của tệp PDF thả vào "Kiểm tệp PDF" ở trang kiểm chứng, mặc định `5` (MB) |
| `.env`: `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Danh tính của ứng dụng trên S3 (SeaweedFS), chỉ chạm được bucket `attachments`. `scripts/init-env.sh` sinh; bắt buộc. OpenBao chép chúng cùng `BFF_CLIENT_SECRET` vào `kv/app` ở lần khởi tạo đầu, và ứng dụng đọc từ đó. **Nâng cấp từ bản trước:** KV chỉ được ghi ở lần khởi tạo đầu, nên cần tạo lại stack (`docker compose down -v`; mất dữ liệu demo và cây chứng thư cũ) |
| `.env`: `BAO_REVOKE_ROLE_ID`, `BAO_REVOKE_SECRET_ID` | AppRole chỉ để thu hồi chứng thư, dùng bởi `scripts/thu-hoi.sh` ([hướng dẫn](docs/guides/thu-hoi-chung-thu.md)). `scripts/init-env.sh` sinh; ứng dụng không nhận chúng |
| `.env`: `PKI_CRL_URL`, `PKI_ROOT_CRL_URL` | Địa chỉ ghi vào chứng thư để bên kiểm đọc danh sách thu hồi. Mặc định `http://app:8000/pki/crl/tinh.crl` và `.../goc.crl` (một instance); `compose.instance.yml` và `compose.source.yml` đặt địa chỉ trên mạng liên thông |
| `.env`: `OPENBAO_SEAL_KEY` | Khoá mở két OpenBao (base64, 32 byte). `scripts/init-env.sh` sinh; bắt buộc. Mất khoá thì két không mở lại được ([ADR 0014](docs/adr/0014-openbao.md)) |
| `.env`: `BAO_APP_ROLE_ID`, `BAO_APP_SECRET_ID` | AppRole để ứng dụng đăng nhập OpenBao. `scripts/init-env.sh` sinh; bắt buộc |
| `.env`: `OPENBAO_OWNS_ROOT` | `true` (mặc định) nếu instance này giữ gốc CA mô phỏng; `false` ở tỉnh. Chỉ có tác dụng lúc OpenBao khởi tạo lần đầu |
| `.env`: `OPENBAO_URL` | Địa chỉ OpenBao của chính instance, mặc định `http://openbao:8200`; `compose.instance.yml` đặt `http://openbao-<INSTANCE_ID>:8200` |
| `.env`: `TRUST_ROOTS` | Gốc tin cậy (base64 của DER, ngăn bằng dấu phẩy). Mặc định trống: dùng gốc trong OpenBao của chính instance. `scripts/init-instance.sh` điền gốc của quoc-gia cho `.env.hcm`, `.env.dong-nai` |
| `.env`: `PROVINCE_CA_CERT_FILE` | Đường dẫn tệp PEM chứng thư CA của tỉnh do một gốc ngoài VNeGov ký (mặc định trống: CA do Nguồn quốc gia mô phỏng ký). Dùng cùng `OPENBAO_OWNS_ROOT=false`, `TRUST_ROOTS` và `scripts/goc-ngoai.sh`; xem [thay gốc tin cậy](docs/guides/thay-goc-tin-cay.md) |
| `.env`: `BAO_FEDERATION_URL`, `BAO_FEDERATION_ROLE_ID`, `BAO_FEDERATION_SECRET_ID` | Chỉ ở tỉnh: OpenBao của Nguồn quốc gia và AppRole để xin ký CA tỉnh. Mặc định trống; `scripts/init-instance.sh` điền. Tỉnh có `OPENBAO_OWNS_ROOT=false` mà thiếu chúng thì không dựng được CA tỉnh |
| `.env`: `INSTANCE_ID`, `INSTANCE_NAME`, `INSTANCE_PROVINCE_CODE`, `INSTANCE_PROVINCE_NAME`, `INSTANCE_PLACE`, `INSTANCE_SHORT_CODE` | Tỉnh mà instance phục vụ: mã nhà phát hành của gói, tên hiển thị (phải trùng cột tỉnh của `app/data/areas-vn-names.csv`, hoặc là `TP.HCM`), mã và tên tỉnh trong dữ liệu liên kết, địa danh in trong câu của giấy xác nhận và trên nhãn tỉnh của giao diện, mã ngắn trên nhãn tỉnh. Mặc định `hcm`, `TP.HCM`, `79`, `Thành phố Hồ Chí Minh`, `TP. Hồ Chí Minh`, `INSTANCE_ID` viết hoa (`HCM`); `init-instance.sh` đặt `ĐN` cho Đồng Nai |
| `.env`: `WORK_HOURS`, `WORK_DAYS`, `WORK_TZ` | Lịch giờ làm việc để tính hạn xử lý hồ sơ. Mặc định `07:30-11:30,13:30-17:00`, `1-5` (thứ Hai là 1, thứ Sáu là 5) và `Asia/Ho_Chi_Minh`. Một ngày làm việc là tổng các khoảng trong ngày (mặc định 7,5 giờ), nên thời hạn `P1D` của thủ tục là 7,5 giờ. Đổi xong chạy `docker compose up -d` |
| `.env`: `SEED_SERVICES` | `true` (mặc định) nạp 4 thủ tục mẫu lúc khởi động; `false` vẫn nạp kho điều luật nhưng không có sẵn thủ tục (stack Đồng Nai) |
| `.env`: `NATIONAL_SOURCE_URL` | Địa chỉ gốc của Nguồn quốc gia, thêm làm nguồn lúc khởi động. Mặc định trống: instance không có nguồn nào. Danh mục của nguồn này chỉ được nhận khi ký bằng chứng thư Bộ do gốc tin cậy cấp. `scripts/init-instance.sh` điền cho `.env.hcm`, `.env.dong-nai` |
| `.env`: `APP_PORT`, `KEYCLOAK_PORT`, `GATEWAY_PORT`, `S3_PORT`, `APP_PUBLIC_URL`, `KEYCLOAK_PUBLIC_URL`, `REALM_FILE`, `AREAS_FILE`, `COMPOSE_PROJECT_NAME` | Cổng, địa chỉ công khai, tệp realm và tệp địa giới, chỉ cần đổi khi chạy nhiều instance trên một máy. Mặc định `8000`, `8080`, `9080`, `8333`, `http://localhost:8000`, `http://localhost:8080`, `./platform/keycloak/realm-vnegov.json`, `areas-hcm.csv`, `vnegov`. Xem [docs/guides/nhieu-instance.md](docs/guides/nhieu-instance.md) |
| `.env`: `MCP_PUBLIC_URL`, `MCP_CLIENT_SECRET`, `MCP_CONNECTOR_SECRET`, `MCP_ALLOW_DCR`, `MCP_INTROSPECT_TTL_SECONDS`, `MCP_RATE_PER_MIN`, `MCP_ASK_PER_MIN`, `MCP_BFF_PER_MIN`, `MCP_LLM_CONCURRENCY`, `MCP_LLM_MAX_WAITING` | Máy chủ MCP (chỉ khi `compose.mcp.yml` nằm trong `COMPOSE_FILE`): địa chỉ công khai của `/mcp` (audience của token), hai bí mật client (`init-env.sh` sinh), đăng ký client động cho ChatGPT (`false`), số giây nhớ introspection (`5`), hạn mức theo tài khoản (`30`, `hoi_tro_ly` `6`), tổng tới BFF (`50`) và khe LLM của MCP (`1`, chờ `5`). Xem [hướng dẫn](docs/guides/mcp-ket-noi.md#2-biến-trong-env) |
| `platform/keycloak/realm-vnegov.json` | Realm `vnegov`, client, vai trò `citizen`/`mot-cua`/`cong-chuc`/`lanh-dao`/`designer` (Sở)/`designer-bo` (Bộ), user thử |
| `app/data/` | Địa giới, điều luật, thủ tục (nạp mỗi lần ứng dụng khởi động, upsert; thủ tục do trình thiết kế sửa được giữ nguyên) |
| `app/server/designer.js` | Sinh BPMN (`toBpmn`): mỗi thủ tục xuất bản sinh một quy trình `svc-<mã>` từ luồng của thủ tục |
| `app/sql/*.sql` | Bảng của Tầng 2, chạy mỗi lần `up` (an toàn khi chạy lại) |
| `platform/apisix/apisix.yaml` | Tuyến đường và plugin của cổng. Tệp gắn vào container theo inode, nên sau `git pull` cổng vẫn đọc bản cũ tới khi tạo lại: `docker compose up -d --force-recreate --no-deps gateway` (cổng ngừng vài giây). `scripts/deploy-prod.sh` luôn chạy lệnh này trước `smoke.sh` |
| `platform/postgres/init.sh` | Cơ sở dữ liệu và role, chạy một lần khi volume còn trống |

## Mô hình AI

`qwen3:4b-instruct` (Apache-2.0) và embedding `bge-m3` (MIT) chạy qua Ollama (MIT) trong Docker. Nhận giọng nói tiếng Việt: Gipformer 1.5 (MIT) chạy bằng sherpa-onnx (Apache-2.0) ngay trên máy, giọng của người dân không rời hệ thống. Đọc to tiếng Việt: VieNeu-TTS v3 Turbo và Nano (Apache-2.0) cùng codec MOSS-Audio-Tokenizer-Nano (Apache-2.0), chạy bằng onnxruntime (MIT) ngay trên máy; thư viện `soxr` (LGPL-2.1-or-later) nâng mẫu cho Nano. Chức năng "Đọc từ tài liệu" dùng cùng `qwen3:4b-instruct` qua API gốc của Ollama. Chỉ dùng mô hình có giấy phép OSI; lý do chọn và so sánh: [ADR 0006](docs/adr/0006-ollama-qwen3.md), [ADR 0011](docs/adr/0011-arm64-va-mo-hinh.md).

## Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Sơ đồ ba lớp, luồng token, luồng một hồ sơ từ câu hỏi đến QR, gói thủ tục và Kho, đọc tài liệu |
| [docs/adr/](docs/adr/) | Quyết định công nghệ: Keycloak, APISIX, PostgREST, SeaweedFS, Flowable, Ollama, sổ ghi PostgreSQL, JSON-LD, RAG có trích dẫn, trình thiết kế thủ tục, ARM64 và chọn mô hình, Next.js, gói thủ tục mở ([0013](docs/adr/0013-goi-thu-tuc-mo.md)), OpenBao ([0014](docs/adr/0014-openbao.md)), ký PAdES ([0015](docs/adr/0015-ky-pades.md)), giọng nói tại chỗ ([0016](docs/adr/0016-giong-noi-tai-cho.md)), nhân vật 3D ([0017](docs/adr/0017-nhan-vat-3d.md)), đọc tài liệu thủ tục ([0018](docs/adr/0018-doc-tai-lieu.md)), yêu cầu phát hành có chữ ký tới Nguồn quốc gia ([0019](docs/adr/0019-yeu-cau-phat-hanh-co-chu-ky.md)), giao diện mới ([0020](docs/adr/0020-giao-dien-moi.md)), MCP cắm-rút ([0021](docs/adr/0021-mcp-cam-rut.md)), nhân vật Rocketbox ([0022](docs/adr/0022-nhan-vat-rocketbox.md)) |
| [docs/design/2026-11-06-goi-thu-tuc-va-kho-design.md](docs/design/2026-11-06-goi-thu-tuc-va-kho-design.md) | Thiết kế gói thủ tục và Kho: định dạng, chữ ký, liên thông, nâng cấp, kịch bản nghiệm thu |
| [docs/design/2026-11-09-xuong-ba-cot-design.md](docs/design/2026-11-09-xuong-ba-cot-design.md) | Thiết kế Xưởng ba cột: nhập theo mã thủ tục, trần của nhánh xác minh, kết quả xuất bản có chữ ký, kèm mục "Kết quả thực tế" |
| [docs/guides/nhieu-instance.md](docs/guides/nhieu-instance.md) | Chạy nhiều instance (TP.HCM, Đồng Nai, Nguồn quốc gia) trên một máy và kiểm thử liên thông |
| [docs/guides/them-quy-trinh.md](docs/guides/them-quy-trinh.md) | Thêm một thủ tục mới bằng trình thiết kế ba cột: nhập theo mã, đọc từ tài liệu, sửa luồng và nhánh xác minh, xem trước hai màn như người dân, chạy thử, xuất bản và bản đồ phường nhận gói, vai Sở (`quantri`) và vai Bộ (`quantri.bo`) |
| [docs/guides/mcp-ket-noi.md](docs/guides/mcp-ket-noi.md) | Bật, tắt MCP; cấp và thu hồi quyền; thêm connector trong Claude, ChatGPT; router Traefik mẫu |
| [docs/danh-gia-tro-ly.md](docs/danh-gia-tro-ly.md) | Đánh giá trợ lý: cách đo, kết quả, các ca còn sai |
| [docs/demo/kich-ban.md](docs/demo/kich-ban.md) | Kịch bản demo 15 phút |
| [docs/du-lieu-can-xac-minh.md](docs/du-lieu-can-xac-minh.md) | Câu hỏi về dữ liệu pháp lý mà chỉ người có chuyên môn trả lời được, kèm nguồn |
| [docs/design/2026-11-10-du-lieu-phap-ly-design.md](docs/design/2026-11-10-du-lieu-phap-ly-design.md) | Thiết kế dữ liệu pháp lý (M06): điều tra nguồn, chốt chặn hiệu lực, sổ bằng chứng, trang `/nguon` |
| [docs/design/2026-11-10-luat-theo-thoi-gian-design.md](docs/design/2026-11-10-luat-theo-thoi-gian-design.md) | Thiết kế luật theo thời gian (M07): khoảng hiệu lực, «Xem như ngày», bản cập nhật luật, phát hành lớp quốc gia |
| [docs/design/2026-11-10-giao-dien-moi-design.md](docs/design/2026-11-10-giao-dien-moi-design.md) | Thiết kế giao diện mới (M11): hướng thẩm mỹ, trang Tổng quan, bốn khoảnh khắc đáng nhớ, thứ tự bảy PR |
| [app/data/README.md](app/data/README.md) | Nguồn dữ liệu, giấy phép, các điểm cần xác minh |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Cách đóng góp, quy ước, kiểm thử |
| [CHANGELOG.md](CHANGELOG.md) | Lịch sử thay đổi |

## Báo lỗi và đóng góp

Dùng mục Issues của kho mã nguồn (có mẫu báo lỗi và đề xuất tính năng). Xem [CONTRIBUTING.md](CONTRIBUTING.md) trước khi gửi pull request.

## Giấy phép

Mã nguồn: Apache License 2.0, xem [LICENSE](LICENSE). Danh sách đầy đủ các thành phần bên thứ ba (dịch vụ, thư viện, mô hình, font, dữ liệu) kèm phiên bản và giấy phép: [COPYRIGHT.md](COPYRIGHT.md). Kiểm tra bằng `pipx run reuse lint`. Các thành phần của Tầng 1 và Ollama được dùng qua image Docker chính thức của từng dự án, không đóng gói kèm mã nguồn.

- Dữ liệu địa giới `app/data/areas-*.csv`: MIT, bản quyền Tran Ngoc Minh Hieu và cộng sự (khai báo trong `REUSE.toml`, văn bản giấy phép `LICENSES/MIT.txt`).
- Điều luật và thủ tục: nội dung văn bản quy phạm pháp luật và thông tin thủ tục công khai; tệp tuyển chọn theo Apache-2.0.
- Dữ liệu quy trình nội bộ của TP.HCM (`app/data/qtnb/`): trích từ QĐ 3424/QĐ-UBND, tệp đính kèm trên vpub.hochiminhcity.gov.vn; nguồn không nêu giấy phép nhưng yêu cầu ghi rõ nguồn khi phát hành lại, và nguồn được ghi ở `COPYRIGHT.md`, `app/data/README.md` và trang `/nguon`. Các quyết định của tỉnh khác trong bảng so sánh cũng chỉ được dẫn kèm đường dẫn và sha256.
- Thư viện JavaScript (`app/package.json`, cài qua npm): Fastify, @fastify/static, @fastify/rate-limit, jose, pdf-lib, @pdf-lib/fontkit, qrcode, Next.js, React, SortableJS, three.js, Radix UI, Phosphor Icons, ESLint (chỉ dùng khi phát triển) (MIT); yaml (ISC); pkijs, asn1js (BSD-3-Clause, cùng các thư viện pkijs kéo theo: bytestreamjs BSD-3-Clause, @noble/hashes và @peculiar/utils MIT); keycloak-js (Apache-2.0); đọc tài liệu thủ tục: pdfjs-dist (Apache-2.0), mammoth (BSD-2-Clause), xem [ADR 0018](docs/adr/0018-doc-tai-lieu.md). Không dùng bpmn-js/form-js (giấy phép bpmn.io không thuộc OSI).
- Nhân vật 3D (`app/web/public/nhan-vat/*`): mô hình Business_Male_02 của [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT, bản quyền Microsoft 2020), đã chuyển sang glTF, xem [ADR 0022](docs/adr/0022-nhan-vat-rocketbox.md); khai báo trong `REUSE.toml`, văn bản giấy phép `LICENSES/MIT.txt`.
- Font giao diện: Be Vietnam Pro và JetBrains Mono (SIL OFL-1.1), cài qua npm (`@fontsource/*`), xem [ADR 0020](docs/adr/0020-giao-dien-moi.md).
- Font giấy PDF: Noto Serif (SIL OFL-1.1), `app/Dockerfile` tải từ [notofonts/notofonts.github.io](https://github.com/notofonts/notofonts.github.io) theo commit cố định và kiểm tra `sha256sum -c`. Chạy test ngoài Docker: đặt `FONT_PATH` và `FONT_BOLD_PATH` tới font TTF có tiếng Việt (mặc định `/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf`, không có thì test PDF bị bỏ qua).
- Tài liệu mẫu để đọc thử (`app/eval/docs/*.pdf`, `app/web/public/mau/*.pdf`): nội dung giả lập của nhóm (Apache-2.0); chữ dùng font Noto Serif (SIL OFL-1.1), xem [COPYRIGHT.md](COPYRIGHT.md).
- Dịch vụ đọc giấy tờ (`ocr/`): Tesseract 5.3.0 và dữ liệu tiếng Việt `tesseract-ocr-vie` (Apache-2.0, gói Debian bookworm ghim phiên bản); pypdfium2 5.15.2 (BSD-3-Clause, Apache-2.0), pytesseract 0.3.13 (Apache-2.0), Pillow 13.0.0 (MIT-CMU) cùng các gói kéo theo, ghim bằng `sha256` trong `ocr/requirements.txt`; danh sách đầy đủ trong [COPYRIGHT.md](COPYRIGHT.md).
- Máy chủ MCP (`mcp/`, tuỳ chọn, [ADR 0021](docs/adr/0021-mcp-cam-rut.md)): FastMCP 4.1.8 (Apache-2.0) và httpx2 2.16.0 (BSD-3-Clause) cùng các gói kéo theo, tổng 62 gói ghim bằng `sha256` trong `mcp/requirements.txt`, đều MIT, BSD, Apache-2.0, ISC, MIT-0 hoặc PSF-2.0, trừ certifi (MPL-2.0, dùng nguyên gói) và email-validator (Unlicense); không có GPL hay AGPL. Danh sách từng gói: [mcp/LICENSES-DEPENDENCIES.md](mcp/LICENSES-DEPENDENCIES.md). Ảnh nền `python:3.12.14-slim-bookworm` (PSF-2.0); pytest 9.2.0 (MIT) chỉ chạy lúc build ảnh.
- Kiểm thử trình duyệt (`e2e/`, chỉ khi phát triển, không vào ảnh): @playwright/test, playwright, playwright-core 1.58.2 (Apache-2.0), fsevents 2.3.2 (MIT, chỉ trên macOS); trình duyệt Chromium headless shell bản 1208, do `npx playwright install --only-shell chromium` tải về lúc chạy kiểm thử, không nằm trong kho hay ảnh nào: đây là bản dựng Google Chrome for Testing 145.0.7632.6, mã nguồn là Chromium (BSD-3-Clause) còn bản nhị phân đi kèm điều khoản của Google (tệp `ABOUT` dẫn tới chrome://terms); điều khoản của bản nhị phân **cần người kiểm lại**.
- Két khoá: OpenBao 2.7.2 (MPL-2.0), dùng qua image `openbao/openbao:2.7.2`, [ADR 0014](docs/adr/0014-openbao.md).
- Máy chủ web tĩnh cho nhà phát hành ngoài gốc trong kiểm thử liên thông: nginx 1.30.6 (BSD-2-Clause), dùng qua image `nginx:1.30.6-alpine` trong `compose.ngoai.yml`.
- Mô hình: Qwen3-4B-Instruct-2507 (Apache-2.0), bge-m3 (MIT), Gipformer 1.5 (MIT; trọng số MIT, bộ dữ liệu huấn luyện không được công bố, xem [ADR 0016](docs/adr/0016-giong-noi-tai-cho.md)). Chạy bằng sherpa-onnx (Apache-2.0); mô hình và từng gói Python của `asr` được ghim bằng `sha256` trong `voice/asr/`.

## Hạn chế đã biết

- Két khoá OpenBao: gốc tin cậy là **mô phỏng**; khoá mở két (`OPENBAO_SEAL_KEY`) và AppRole secret nằm trong `.env`, ai đọc được `.env` mở được két ([ADR 0014](docs/adr/0014-openbao.md)).
- Dữ liệu pháp lý cần người có chuyên môn rà lại trước khi dùng thật (mục "Nguồn" ở trên); chỉ có 4 thủ tục mẫu của TP.HCM và một thủ tục chỉ-quốc-gia (2.000635). **Chưa có người có chuyên môn pháp lý rà dữ liệu nào**: dải chữ «Chưa có người có chuyên môn pháp lý rà dữ liệu này.» ở đầu trang `/nguon` và nhãn «chưa thẩm định, không chữ ký» ở dòng tra mã của Xưởng cho tới khi có.
- Dữ liệu pháp lý M06 ([thiết kế, mục 7](docs/design/2026-11-10-du-lieu-phap-ly-design.md)):
  - **Luật Hộ tịch 2026 không có điều riêng về «trích lục»** và nghị định hướng dẫn chưa ban hành (Điều 29 khoản 4 điểm c giao Chính phủ quy định cấp bản sao giấy tờ hộ tịch). Hàng trích lục của bảng đối chiếu ghi «chờ nghị định, cần xác minh». Chưa kiểm được NĐ 123/2015 và NĐ 120/2025 có còn áp dụng từ 01/3/2027 hay bị thay bằng nghị định mới: Luật 2026 không nhắc tên hai nghị định này.
  - **Cổng dịch vụ công cũ và mới không khớp nhau** về thời hạn, phí được miễn, cơ quan thực hiện và giấy tờ của 2.000635. Dữ liệu dùng tên và danh sách giấy tờ của Cổng cũ; câu «miễn cho gia đình có công, hộ nghèo, người khuyết tật» chỉ có trên Cổng cũ và chưa tìm thấy căn cứ nên **không đưa vào**. Sổ bằng chứng ghi mức «các nguồn lệch nhau».
  - QĐ 163/QĐ-BTP (16/01/2026) chưa lấy được toàn văn; giá trị 2.000635 lấy từ văn bản đã đọc được (QĐ 85/QĐ-BTP, Cổng cũ, TT 281/2016). TT 85/2019 lưu bản gốc, TT 106/2021 đã sửa khoản 2 và chưa được nạp.
  - **Chưa quét Cổng dịch vụ công.** Điều khoản của cả hai Cổng cấm sao chép trái phép toàn bộ thông điệp dữ liệu và không có API hay bản tải xuống có tài liệu, nên chỉ một thủ tục (2.000635) được đọc bằng tay. Lớp quốc gia hàng loạt cho mọi thủ tục cấp xã **chưa làm**; thay vào đó có 55 quy trình nội bộ của TP.HCM (chỉ để hiển thị).
  - Quy trình nội bộ: các tệp Word của QĐ 3424 không có số, ngày hay chữ ký riêng (chỉ PDF quyết định được ký số); Cổng Văn phòng UBND Thành phố là nơi đăng, không phải Công báo. Mã `1.004884` xuất hiện hai lần trong nguồn. Đồng Nai: chưa tìm thấy quy trình nội bộ hộ tịch cấp xã. Dữ liệu này không điều khiển Xưởng hay luồng Flowable.
  - Chốt chặn hiệu lực dùng ngày hôm nay theo giờ Việt Nam của máy chủ, hoặc ngày «Xem như» khi người dùng chọn (M07). Danh sách luật (kèm ngày hiệu lực) được trợ lý nạp một lần cho cả tiến trình, nên đổi `effectiveFrom` của một tệp luật đã nạp cần khởi động lại (một luật mới thêm lúc khởi động thì được nạp lại ở một câu hỏi sau đó, sau khi một câu hỏi đã gặp điều của nó, tối đa 30 giây một lần; điều của luật chưa biết bị bỏ). Ghi chú AI cho cán bộ (`missingDocuments` trong `notes.js`) dẫn căn cứ pháp lý đầu tiên của thủ tục mà **không kiểm ngày hiệu lực**, nên thủ tục của tỉnh cố ý dẫn một điều chưa có hiệu lực (được phép, chỉ cảnh báo) sẽ bị dẫn điều đó trong ghi chú AI. Bản nháp đã lưu rồi mở lại không hiện cảnh báo «Căn cứ chưa có hiệu lực» cho tới khi bấm «Tra mã».
  - Một số PDF Công báo tải từ `g7.cdnchinhphu.vn` (TT 281/2016, TT 85/2019) có chữ ký số mà `pdfsig` không xác thực được; thiếu chứng chỉ trung gian.
- Luật theo thời gian (M07, [thiết kế, mục 4](docs/design/2026-11-10-luat-theo-thoi-gian-design.md)):
  - Dữ liệu pháp lý **chưa có người rà**. «Duyệt» của Bộ ở `/cap-nhat-luat` là duyệt nội dung bản nháp, không phải thẩm định pháp lý.
  - Bản nháp AI chỉ là bản nháp: mô hình 4B có thể ghép sai điều. Máy kiểm chỉ bảo đảm mỗi đoạn trích là nguyên văn trong đúng điều luật, không bảo đảm ghép đúng nghĩa; người ở Bộ duyệt từng dòng và dòng sai có nút «Dùng gợi ý từ bảng đối chiếu». Danh sách rút gọn tối đa 5 điều của luật mới giới hạn độ phủ: 5/6 điều cũ của bảng đối chiếu 26 hàng (đo riêng bước chọn trước). Số đo trên mô hình thật (đo ngày 2026-11-10, mô hình `qwen3:4b-instruct`, trên bảng đối chiếu 26 hàng, hai lần): 1/6 điều cũ ghép đúng (16,7%) và 3/6 (50%); mỗi lần 2 trên 6 dòng là lỗi mô hình; 2,45–11,54 giây mỗi điều, 37,2 và 31,7 giây cả bảng.
  - Bản phát hành thêm qua `POST /releases` nằm trong bộ nhớ của Nguồn quốc gia và mất khi nó khởi động lại. Bản cập nhật vẫn ghi «đã phát hành» ở instance và chưa có nút gửi lại.
  - Mọi instance có tên trong `app/data/national/publishers.json` phát hành được mọi thủ tục quốc gia; đây là giả định mô phỏng và danh sách là một tệp trong kho, không phải đăng ký thật.
  - Danh mục đã ký trong cùng ngày theo giờ Việt Nam có thể bị phát lại tới nửa đêm.
  - Instance không nối Nguồn quốc gia (máy một stack mặc định) không phát hành được: tuyến trả 409 và nút không hiện. Tác động, bản nháp và duyệt vẫn dùng được.
  - Thủ tục tỉnh tự quản lý (`1.000894`, `1.001193`, không có gói quốc gia) có tác động và bản nháp nhưng do tỉnh cập nhật trong Xưởng.
  - Phiên bản thủ tục theo ngày chỉ biết những gói instance đã giữ. Bảng tác động không đổi theo «Xem như ngày».
  - `asOf` là công khai: ai cũng đặt được ngày xem, chỉ đọc.
  - Hồ sơ đang chạy giữ định nghĩa luồng của nó; không triển khai Flowable theo ngày.
- Micro trên điện thoại chỉ chạy khi trang mở qua HTTPS (hoặc `localhost`); mở bằng `http://<IP máy>:8000` thì trang ẩn nút micro và báo lý do, người dùng vẫn gõ câu hỏi. HTTPS và tên miền thuộc việc hạ tầng riêng, chưa có trong bản này.
- Chạy giao diện bằng `npm run dev` (cổng 5173) thì nút micro không hoạt động, vì máy chủ phát triển của Next.js không chuyển tiếp WebSocket; thử micro ở http://localhost:8000.
- Nhận giọng nói chạy bằng CPU, giải mã vài giây âm thanh trong chưa đầy 0,1 giây trên máy thử (Mac arm64); chưa đo trên GX10 và chưa kiểm với nhiều người nói cùng lúc. Mô hình nghe tiếng Việt, không thêm dấu câu; tên riêng và từ chuyên môn có thể sai nên người dùng được sửa chữ trước khi gửi.
- Đọc giấy tờ (`ocr`): Tesseract với dữ liệu `vie` đọc đúng 85 % trường trên giấy mẫu giả, phần sai tập trung ở tên cơ quan, địa chỉ và một số tên viết hoa ([ADR 0023](docs/adr/0023-ocr-khoanh-vung.md)). Trang PDF có lớp chữ lấy chữ nguyên văn, độ tin cậy ghi `1.0`.
- Đọc to chạy bằng CPU, tuần tự từng câu: mô hình `turbo` chiếm khoảng 1,9 GiB RAM và sinh một câu ngắn trong chưa đầy 1 giây trên máy thử (Mac arm64, 4 luồng); chưa đo trên GX10 và chưa kiểm với nhiều người nghe cùng lúc. Giọng tổng hợp có thể đọc sai số hiệu văn bản, mã thủ tục và tên riêng, nên câu trả lời đọc to qua bước chuyển chữ đọc và `asr` nghe lại từng câu trước khi phát; câu nghe lại không khớp thì không đọc mà mời bạn đọc trên màn hình. Danh sách viết lại này mới phủ số hiệu văn bản, số 0 đứng đầu, "TP.", ngày thiếu năm, mã mẫu và đường dẫn (`app/eval/speech-cases.json`); phần còn lại do `sea-g2p` đọc. Trên trang Hỏi đáp, nút Đọc to và ô Tự đọc chỉ hiện khi cả `tts` và `asr` chạy. Chưa thử trên iPhone thật (Safari có thể chặn phát tự động và khi đó trang hiện "Bấm Đọc to để nghe"); micro trên điện thoại vẫn cần HTTPS.
- Trên GPU 4 GB, 30 người hỏi cùng lúc thì chỉ vài người đầu được trả lời; ai chờ quá 30 s (`LLM_MAX_WAIT_SECONDS`) hoặc xếp sau 50 người nhận "Hệ thống đang bận". Chưa đo trên GX10.
- Mô hình 4B thường chỉ trích một nguồn; khi không trích thủ tục thì không có nút "Tạo hồ sơ" cho câu trả lời đó.
- SeaweedFS chưa bật xác thực S3, chỉ truy cập được trong mạng Docker và từ máy chủ. Ai đăng nhập mà biết khóa ngẫu nhiên của tệp đính kèm thì tải được tệp đó.
- Keycloak chạy chế độ `start-dev` (HTTP); chưa đưa lên Internet (HTTPS, tên miền): QR chỉ quét được trong cùng mạng với `PUBLIC_URL`.
- Giấy chưa có chữ ký số (PAdES); tính xác thực đến từ sổ ghi và trang kiểm chứng. Chuỗi băm phát hiện sửa dữ liệu nhưng không ngăn được quản trị viên CSDL dựng lại cả chuỗi ([ADR 0007](docs/adr/0007-so-ghi-postgresql.md)).
- Chế độ người cao tuổi: trang đăng nhập của Keycloak chưa có chữ lớn (người dùng nhờ Gọi cán bộ hỗ trợ nếu không đăng nhập được); sau khi bấm "Sửa" ở màn xem lại, nút Back của trình duyệt có thể cần bấm thêm vài lần để lùi hết các bước; mẫu Path (tiến độ theo bước) của chi tiết hồ sơ do lát `feat/tien-do-ho-so` làm.
- Gọi cán bộ hỗ trợ: yêu cầu chưa chọn phường hiện cho mọi cán bộ Một cửa của instance (không biết gửi cho ai), kèm đoạn hội thoại và số điện thoại; người gửi được hỏi phường trước để giảm trường hợp này. Mã theo dõi nằm trong `localStorage`; ai có mã xem được trạng thái (không xem được hội thoại hay số điện thoại).
- Tài khoản khách: token của khách nằm trong `localStorage` của trình duyệt (một lỗi XSS lấy được, nhưng chỉ có quyền người dân của chính khách, sống 24 giờ). Tên và ngày sinh trên giấy đã cấp cho khách ở lại trong sổ giấy chỉ thêm sau khi dọn (giấy bị thu hồi, `/v` không hiện họ tên); vì vậy biểu mẫu điền sẵn tên giả. Tệp khách tải lên mà chưa nộp hồ sơ không được dọn. Client `vnegov-guest` có quyền `manage-users` trên **cả realm** (Keycloak 26.0 chưa giới hạn được quyền này trong nhóm `khach`): ai lấy được `GUEST_CLIENT_SECRET` (nằm trong `.env` và `kv/app`) thì đặt lại được mật khẩu của cán bộ.
- Không tích hợp VNeID, Cổng DVC quốc gia hay thanh toán lệ phí.
- MCP ([hướng dẫn](docs/guides/mcp-ket-noi.md#chưa-kiểm)): **chưa thử với Claude hay ChatGPT thật**, chỉ với client viết bằng script; chưa biết Claude có nhận địa chỉ có cổng `8443` không; `hoi_tro_ly` chưa chạy với mô hình thật qua cổng. ChatGPT cần đăng ký client động (`MCP_ALLOW_DCR=true`) và Keycloak 26.0.8 không hỗ trợ Client ID Metadata Document. Keycloak ngừng thì MCP từ chối mọi lệnh; nhật ký `api.mcp_events` chưa có dọn nền; ngay sau khi container `mcp` dừng, `/mcp` trả 504 trong tối đa khoảng 12 giây rồi mới 503.
- Gói thủ tục: gốc tin cậy, CA tỉnh và chứng thư của Bộ là **mô phỏng**. Gói và danh mục `/packages/catalog.jsonld` được ký bằng khoá trong OpenBao kèm chuỗi chứng thư lên gốc; nhà phát hành ngoài gốc (mã `ngoai-`) ký Ed25519 và chỉ được tin khi cán bộ đối chiếu dấu vân tay. Giấy tờ chưa được ký số và chưa có thu hồi chứng thư (các PR sau của M03). Danh mục chưa ký vẫn đọc được (nhãn "Danh mục chưa ký") và không được chống phát lại; danh mục đã ký cũ hơn bản đã nhận bị bỏ, nhưng kẻ chen giữa vẫn có thể giữ lại bản mới, chỉ hiện cảnh báo "Danh mục chưa được làm mới" sau 7 ngày. Địa chỉ nội bộ và mạng LAN được cố ý nhận làm nguồn (các stack demo gọi nhau qua mạng Docker); thứ kiểm soát việc thêm nguồn là vai `designer`.
- Nguồn quốc gia mô phỏng (`nationalSource.js`) chỉ kiểm chứng thư Bộ và ký gói lúc khởi động; danh mục được ký lại mỗi ngày (giờ Việt Nam) để không bị báo là chưa làm mới. Chứng thư Bộ hạn 2 năm; gần hết hạn thì khởi động lại dịch vụ (`docker compose --env-file .env.quoc-gia restart source`) để nó cấp lại chứng thư và ký lại. Instance tỉnh thì tự kiểm và ký lại mỗi ngày.
- Gói thủ tục: văn bản luật không đi theo gói mà đi theo `seed()` từ `app/data/laws/`, nên căn cứ mới có mặt ở mọi instance dùng cùng bản mã.
- Đọc giấy tờ của người dân (`POST /public/papers/read`): ảnh và giá trị đọc được chỉ nằm trong bộ nhớ suốt một lượt gọi, không ghi DB, đĩa hay nhật ký. Tệp tải lên lớn tới 10 MB, nên Traefik hay proxy đặt trước ở môi trường thật phải cho body từ 10 MB trở lên trên đường `/public/papers/`. Trong stack mặc định đường `/public/*` đi thẳng tới `app`, không qua APISIX nên không bị giới hạn body của APISIX.
- Đọc từ tài liệu ([ADR 0018](docs/adr/0018-doc-tai-lieu.md)):
  - Không có OCR: PDF là ảnh chụp hoặc bản quét bị từ chối với lời nhắc dùng bản có thể chọn chữ, hoặc tệp Word. Không đọc được tệp `.doc` cũ.
  - Không hỏi mật khẩu: PDF có mật khẩu mở tệp bị từ chối, người dùng phải gỡ mật khẩu rồi tải lại. Tệp chỉ khoá quyền sửa, in thì đọc bình thường.
  - Cần GPU mới nhanh. Trên RTX 5060 Ti, `qwen3:4b-instruct` đọc một văn bản trong trung vị 4,6 giây (thẻ đầu tiên sau khoảng 1 giây). Không có GPU, mô hình chạy bằng CPU và chậm hơn nhiều: trong thử nghiệm của nhóm trước khi thiết kế ([bản thiết kế, mục 4](docs/design/2026-11-09-ai-doc-pdf-design.md)), `qwen3:4b-instruct` chỉ dùng CPU mất 76,6 giây mỗi văn bản, thẻ đầu tiên sau 29,6 giây (đo trên 2 văn bản); lần đọc quá `READER_TIMEOUT_SECONDS` giây (mặc định 120) thì dừng với lỗi "AI đọc quá … giây".
  - Cần API gốc của Ollama (`/api/chat`), không dùng được điểm cuối `/v1` tương thích OpenAI vì nó không đặt được cửa sổ ngữ cảnh mỗi lần gọi. Dùng máy chủ AI khác Ollama thì phải đặt `OLLAMA_URL`.
  - Dùng chung một Ollama với trợ lý của người dân (`OLLAMA_NUM_PARALLEL=1`): khi trợ lý đang trả lời, thẻ đầu tiên chờ sau câu trả lời đó, đo được chậm thêm khoảng 4 giây (trung vị 5,3 giây thay vì 1,0 giây) và mỗi văn bản mất 8,6 giây thay vì 4,7. Kết quả đọc không sai đi.
  - Tờ khai hai cột (ví dụ "Bên nữ | Bên nam"): mô hình trả mỗi nhãn hai lần mà không ghi của bên nào. Hệ thống gắn cờ "Trường này trùng nhãn với trường khác: hãy ghi rõ của ai" lên mọi trường trùng nhãn, loại chúng khỏi nút xác nhận hàng loạt, và cán bộ tự sửa nhãn để ghi rõ của ai. Đo được 72/117 trường đúng nhãn khi chấm chặt, 114/117 khi chấm nới.
  - Chỉ đọc được văn bản dài tới `READER_MAX_CHARS` ký tự và `MAX_DOC_PAGES` trang; quá thì báo lỗi và mời tách phần quy trình hoặc tờ khai ra tệp riêng.
  - Một người thiết kế chỉ có một lần đọc đang chạy. Luồng từ một tài liệu có tối đa 12 bước: bước thứ 13 trở đi hiện cờ vượt quá và phải bỏ bớt trước khi áp dụng. `qwen3:8b` là lựa chọn tuỳ chọn, đã đo và chưa đạt cổng (xem mục "Đọc từ tài liệu").
- Đồng hồ hạn: chạy theo giờ thật của máy chủ, không tua nhanh được (muốn thấy "Quá hạn" phải lập hồ sơ sẵn từ trước); chưa trừ ngày lễ (chỉ nghỉ cuối tuần theo `WORK_DAYS`); một ngày làm việc là 7,5 giờ và số giờ mỗi bước là bội của 0,5. Luồng có tối đa 12 bước nối tiếp và chỉ một nhánh xác minh (`xac_minh`); bước song song, nhiều nhánh và người trả về tự chọn bước đích chưa có. Xưởng thêm, xóa, kéo thả hoặc ↑ ↓ đổi chỗ, đổi tên và vai từng bước, sửa số giờ, bước gắn nhánh xác minh và số giờ của nhánh; luồng dài cũng đến từ dữ liệu, gói hoặc từ tài liệu qua "Đọc từ tài liệu". Khi gói quốc gia đặt `x:verificationTime` (hiện chỉ 1.000894, P5D) thì giờ đường chính cộng giờ nhánh không được vượt thời hạn đó; xuất bản, cài gói và áp dụng từ tài liệu từ chối, còn lưu nháp thì vẫn được. Gói quốc gia không đặt `x:verificationTime` thì giờ của nhánh không có trần: nó được cộng thêm, không tính vào thời hạn đường chính. Một trần bằng 0 (ví dụ `P0D`) thì hai nơi nói ngược nhau: cột Thủ tục báo «Đường chính đã dùng X giờ, vượt thời hạn khi xác minh 0 giờ», còn dòng ngân sách coi như không có trần («không tính vào thời hạn đường chính»); rào chắn vẫn đỏ. Chỉ một gói quốc gia có chữ ký mới mang được trần như vậy. Hồ sơ nộp trước bản ba vai không được hỗ trợ.
- Xưởng ba cột, nhập theo mã và xuất bản:
  - **Chạy thử chỉ là mô phỏng trong trình duyệt.** Nó đi một hồ sơ mẫu qua luồng đang dựng theo cùng bảng quyết định với luồng sinh ra khi xuất bản, nhưng không có Flowable, không ký, không ghi sổ cấp giấy, không tạo hồ sơ; "Giờ đã dùng" là số người chạy thử nhập, đồng hồ chỉ là con số trừu tượng (không lịch làm việc, không ngày lễ). Một lần chạy thử qua không thay cho việc xuất bản và đi hồ sơ thật. Luồng chưa qua rào chắn vẫn chạy thử được nhưng không bao giờ báo thành công.
  - **Giấy tổng quát** (thủ tục bật "Cấp giấy" mà chưa có lời văn riêng; chỉ 1.004873 có) chỉ nói Ủy ban nhân dân phường đã giải quyết thủ tục theo quyết định của người có thẩm quyền, kèm tên và mã thủ tục; lời văn riêng cho một thủ tục phải thêm vào mã (`CERTIFICATES` trong `app/server/issuing.js`). Giấy chỉ in họ tên và ngày sinh người được cấp; giá trị các trường khác của tờ khai không lên giấy. "Xem giấy mẫu" mở bản PDF chưa ký ghi "BẢN XEM TRƯỚC", với người được cấp và phường là giá trị mẫu.
  - Bản nháp chưa lưu lần nào chưa có luồng (luồng mặc định chỉ sinh khi **Lưu nháp**), nên trình sửa luồng và Chạy thử cần một lần lưu trước. Bước thêm tay mang mã sinh từ tên lúc thêm (`buoc-moi`, `buoc-moi-2`…), không đổi khi đổi tên bước.
  - Ở 390px chân trang của Xưởng có ba hàng nút (cao khoảng 170px) vì có thêm nút Chạy thử; khung điện thoại cuộn theo `--foot-h` để không bị che.
  - Tra mã dùng gói quốc gia đã giữ, nếu không có thì **ảnh chụp đi kèm** (`app/data/snapshots/services/`, bốn thủ tục: ba thủ tục mẫu 1.000894, 1.004873, 2.000815 và thủ tục chỉ-quốc-gia 2.000635). Ảnh chụp **chưa thẩm định, không có chữ ký** và không khoá ô nào, nên chỉ nên dùng làm điểm xuất phát rồi đối chiếu với nguồn chính thức. Máy demo một stack không có Nguồn quốc gia nên chỉ tra được bằng ảnh chụp; nhưng instance nạp thủ tục mẫu (`SEED_SERVICES=true`, mặc định) đã có hàng cho cả ba mã, nên ở đó tra ba mã này chỉ mở hàng có sẵn. Điền từ ảnh chụp chỉ xảy ra với instance `SEED_SERVICES=false` (như stack Đồng Nai) hoặc mã chưa có hàng. Mã 2.000635 không có hàng sẵn trên instance mặc định (`seed` không xuất bản nó), nên instance chưa giữ gói quốc gia của nó điền từ ảnh chụp khi tra mã này, kể cả với `SEED_SERVICES=true`.
  - Chỉ gói quốc gia đã giữ (có chữ ký) mới khoá các trường quốc gia; từ ảnh chụp thì tỉnh vẫn sửa được mọi ô. Gói đã giữ cần kho khoá (OpenBao) sẵn sàng để kiểm chữ ký lúc tra, không thì 503.
  - Tra mã từ gói quốc gia đã giữ được kiểm bằng test đơn vị; chưa chạy qua ba stack liên thông thật, vì `scripts/test-federation.sh` xoá dữ liệu của stack TP.HCM và Đồng Nai nên chưa được mở rộng cho việc này.
  - Cột "Người dân sẽ thấy" có hai màn (Danh sách, Nộp hồ sơ) đúng chữ trang người dân, nhưng khung không nhận thao tác (không bấm, không nhập, không gửi); muốn đi thử thì dùng Chạy thử. Màn Nộp hồ sơ ghi giờ dự kiến của từng bước vào tên bước. Bảng kết quả xuất bản chỉ hiện khi máy chủ trả đủ tên tệp và sha256, và không có hàng ngày hiệu lực.
  - Ở cửa sổ rộng 1024 px, mỗi nửa của khung đọc tài liệu (văn bản gốc và các thẻ) rộng 464 px, hẹp hơn 480 px mà thiết kế mong muốn; ở 1280 px là 511 px.
  - Tra mã cần trình duyệt có `AbortSignal.any` (Chrome 116, Firefox 124, Safari 17.4 trở lên); trình duyệt cũ hơn báo lỗi khi bấm "Tra mã".
  - Câu hỏi của tra mã ("Thay các ô đã nhập…?", "Mở thủ tục đó?") thay chỗ câu hỏi xuất bản hoặc bỏ thay đổi đang mở ở chân trang; câu hỏi cũ mất, phải bấm lại.
  - Mở `/thiet-ke?ma=<mã>` khi chưa đăng nhập: mã được giữ qua trang đăng nhập nhờ mẫu địa chỉ chuyển hướng `${APP_PUBLIC_URL}/*` của client `vnegov-web` trong Keycloak; điều này chưa được thử trên Keycloak thật.
- Bản đồ phường, vai Bộ và Sở:
  - **Bản đồ chỉ có tâm phường.** Mỗi phường là một chấm tại toạ độ trong `app/data/areas-*.csv` (`lat`, `lon` ở `GET /public/areas`), không có ranh giới phường: dữ liệu đa giác từ OpenStreetMap là ODbL nên không dùng được, và chưa có nguồn khác có giấy phép OSI tương thích. Phường ở rất xa (Đặc khu Côn Đảo) nằm trong một ô phụ không đúng tỉ lệ khoảng cách; phường thiếu toạ độ không có chấm nhưng có tên trong bảng.
  - **«Phường nhận gói» là mọi phường của instance.** Xuất bản áp cho cả instance; chưa chọn riêng một tập phường cho một gói.
  - **Bộ chỉ xem và chạy thử.** Vai `designer-bo` không lưu, không xuất bản, không đọc từ tài liệu và ở Kho không cài, lấy về, nâng cấp hay sửa nguồn (mọi tuyến ghi là của vai Sở, một test liệt kê đủ tuyến giữ điều đó). Bộ **không xuất bản lớp quốc gia**: lớp quốc gia vẫn đến qua Nguồn quốc gia (`app/server/nationalSource.js`, mô phỏng), vì instance không giữ khoá ký quốc gia. Bộ không chạy thử được thủ tục mới chưa lưu lần nào, vì luồng mặc định chỉ sinh khi Sở lưu nháp.
  - **Máy cài trước khi có vai Bộ phải chạy `./scripts/upgrade-roles.sh` một lần** (mục "Cài đặt và chạy"); `deploy-prod.sh` không tự chạy. Chưa chạy thì chưa có tài khoản Bộ trên máy đó.
- Gói thủ tục: khóa cài và thời điểm thử lại nằm trong bộ nhớ của một tiến trình BFF, chưa chạy được nhiều bản BFF. Nâng cấp theo ngày hiệu lực do bộ đếm 60 giây kiểm tra, lịch lỗi thử lại tối đa mỗi giờ. Gói quốc gia không chạy một mình, chỉ Lấy về rồi tạo lớp tỉnh ở Xưởng. Gỡ một thủ tục không xóa tệp gói; hồ sơ đã nộp đi tiếp.
