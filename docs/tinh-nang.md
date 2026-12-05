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
# Tính năng chi tiết

Trang này giữ phần mô tả đầy đủ trước đây nằm trong README: vấn đề, các tính năng của hai tầng, nguồn dữ liệu, kịch bản demo và kết quả đánh giá trợ lý. Bản tóm tắt ở [README](../README.md).

## Vấn đề giải quyết

**1. Nỗi đau cụ thể là gì?** Từ 01/7/2025 cả nước còn 34 tỉnh, thành phố và 3.321 đơn vị hành chính cấp xã, không còn cấp huyện (Quyết định 19/2025/QĐ-TTg về danh mục và mã số đơn vị hành chính). TP.HCM mới gộp TP.HCM, Bình Dương và Bà Rịa - Vũng Tàu: theo dữ liệu dùng ở đây, 441 phường, xã cũ nay thuộc 168 đơn vị cấp xã mới, trong đó 47 phường, xã cũ bị chia cho hai đơn vị mới trở lên. Người dân không biết phường cũ của mình nay là phường nào, thủ tục nộp ở đâu, cần giấy tờ gì (và giấy nào chỉ cần trong hoàn cảnh của mình), lệ phí bao nhiêu, căn cứ văn bản nào; cán bộ một cửa phải trả lời lặp lại những câu đó. Nộp hồ sơ thì đã có Cổng Dịch vụ công và VNeID; khoảng trống nằm ở **bước chuẩn bị** trước khi nộp.

**2. Có gì mới?** Hệ thống nối liền một vòng khép kín: *người dân hỏi → trợ lý trả lời có căn cứ hoặc nhận là chưa có căn cứ → Sở trả lời → câu trả lời thành tri thức có địa chỉ riêng → người sau hỏi được trả lời ngay*, và một chuỗi chuẩn bị: *địa danh cũ → phường mới → thủ tục → giấy tờ, lệ phí, thời hạn kèm điều luật → giấy tờ đã có (đọc từ ảnh) → phiếu chuẩn bị có tờ khai điền sẵn*.

1. **Trả lời bắt buộc có căn cứ:** mỗi khẳng định về giấy tờ, lệ phí, thời hạn gắn với một Điều luật hoặc thủ tục vừa truy xuất; BFF kiểm tra trích dẫn và mọi con số. Con số trong khối trả lời do máy chủ lấy từ dữ liệu thủ tục và quy tắc đã duyệt, AI không viết số. Không đạt thì không hiện câu trả lời, và người dân được mời bấm "Hỏi cán bộ" ([ADR 0026](adr/0026-tra-loi-dang-khoi.md)).
2. **Không đoán phường, không đoán hoàn cảnh:** địa danh được tra bằng dữ liệu địa giới trước khi gọi LLM; phường cũ bị chia thì liệt kê các phường mới để người dân tự chọn. Khi quy tắc của thủ tục cần một sự kiện chưa biết (ví dụ "đã từng kết hôn chưa") thì máy chủ hỏi lại bằng câu hỏi và các lựa chọn lấy từ quy tắc; AI không viết chúng.
3. **Ảnh giấy tờ không được lưu:** ảnh và giá trị đọc từ ảnh chỉ nằm trong bộ nhớ suốt một lượt gọi và trong trình duyệt của người dân; khung khoanh vùng vẽ từ toạ độ của dòng chữ nên không thể chỉ sai chỗ ([ADR 0023](adr/0023-ocr-khoanh-vung.md)).
4. **Bốn mắt:** không ai tự soạn rồi tự duyệt câu trả lời hay quy tắc; máy chủ và cơ sở dữ liệu cùng chặn, mọi lần duyệt ghi vào sổ chỉ thêm ([ADR 0027](adr/0027-vong-tra-loi-flowable.md), [ADR 0028](adr/0028-tri-thuc-json-ld.md)).
5. **Thủ tục và quy tắc mới không cần lập trình:** Xưởng soạn thông tin thủ tục, giấy tờ, các bước và quy tắc có đoạn trích nguyên văn; thử hoàn cảnh ngay tại chỗ; duyệt xong là có ngay trong danh mục, trang thủ tục, URI và câu trả lời của trợ lý.

**3. Có dễ triển khai không?** Một lệnh cài (`./scripts/init-env.sh && docker compose up -d`), mô hình AI chạy cục bộ theo mặc định (`LLM_PROVIDER=ollama`, `PAPER_PROVIDER=local`, [ADR 0044](adr/0044-mac-dinh-chay-tren-may.md)), không gửi câu hỏi của người dân ra ngoài; Claude chỉ được gọi khi đơn vị đặt `ANTHROPIC_API_KEY` và chọn `anthropic`; đã cài sạch và chạy thử trên `linux/amd64`; mọi image đều có bản `linux/arm64` nhưng chưa chạy thử cả stack trên máy arm64 (xem danh sách kiểm tra trong [ADR 0011](adr/0011-arm64-va-mo-hinh.md)); riêng dịch vụ `ocr` đã được dựng và đo trên một máy chủ ARM64 ([ADR 0023](adr/0023-ocr-khoanh-vung.md)). Dữ liệu địa giới, điều luật và thủ tục nằm trong kho mã dưới dạng tệp có nguồn, nạp lại được. Lý do bỏ nộp hồ sơ và ký số, và hạ tầng Tầng 1 làm gì ở luồng mới: [ADR 0025](adr/0025-luong-moi.md).

### Ba chủ đề OLP trong một chuỗi

| Kỳ OLP | Công nghệ | Ở đâu trong hệ thống |
|---|---|---|
| 2023 | LLM + RAG | Trợ lý hỏi đáp (`app/server/assistant.js`, `rag.js`): pgvector, embedding `bge-m3`, LLM `qwen3:4b-instruct` qua Ollama, trích dẫn bắt buộc ([ADR 0009](adr/0009-rag-trich-dan.md)); truy xuất đi theo liên kết JSON-LD một bước và dùng cả mục tri thức đã duyệt ([ADR 0029](adr/0029-rag-theo-lien-ket.md)) |
| 2024 | Low-code | Xưởng thủ tục và quy tắc (`/thiet-ke`, `app/server/designer.js`, `rules.js`): giấy tờ, các bước, trường tờ khai, căn cứ chọn từ kho điều luật, quy tắc "nếu, thì" có đoạn trích nguyên văn; đọc tờ khai từ tài liệu bằng AI; mọi thay đổi qua Lãnh đạo Sở duyệt ([ADR 0010](adr/0010-thiet-ke-thu-tuc.md), [ADR 0018](adr/0018-doc-tai-lieu.md)) |
| 2025 | Dữ liệu mở liên kết | Địa giới, thủ tục, điều luật và mục tri thức có URI ổn định `/id/legacy-area/<mã>` (phường cũ), `/id/area/<mã>`, `/id/service/<mã>`, `/id/law/<số hiệu>/dieu-<n>`, `/id/hoi-dap/KT-<số>` (HTML hoặc JSON-LD theo `Accept`), từ vựng schema.org + Dublin Core, tải cả đồ thị tại `/id/graph.jsonld`, trang đồ thị `/do-thi` ([ADR 0008](adr/0008-json-ld.md), [ADR 0028](adr/0028-tri-thuc-json-ld.md)) |

### Nguồn

Dữ liệu (chi tiết, cách sinh lại và các điểm cần xác minh: [app/data/README.md](../app/data/README.md)):

| Dữ liệu | Nguồn | Giấy phép |
|---|---|---|
| Ánh xạ phường, xã cũ → mới (`app/data/areas-hcm.csv`, `areas-dong-nai.csv`, `areas-vn-names.csv`) | [tranngocminhhieu/vietnamadminunits](https://github.com/tranngocminhhieu/vietnamadminunits), tệp `convert_legacy_2025_with_location_and_default_ward.csv`, commit `7fac8c4` | MIT (`LICENSES/MIT.txt`) |
| Điều luật (`app/data/laws/*.json`): Luật Hộ tịch 2014, Luật Hộ tịch 2026 (03/2026/QH16, đủ 30 điều, hiệu lực 01/3/2027), Luật Hôn nhân và gia đình 2014, NĐ 123/2015, NĐ 23/2015, NĐ 104/2022, NĐ 120/2025, TT 04/2020/TT-BTP, TT 226/2016/TT-BTC, TT 281/2016/TT-BTC, TT 85/2019/TT-BTC, NQ 18/2026/NQ-HĐND TP.HCM | Chép nguyên văn từ Công báo, vanban.chinhphu.vn, văn bản hợp nhất của Bộ Tư pháp và trang HĐND TP.HCM (`sourceUrl` trong từng tệp; kiểm tra hiệu lực 04/11/2026, riêng Luật Hộ tịch 2026, TT 281/2016 và TT 85/2019 là 10/11/2026 và lấy từ Công báo). Không dùng các bộ dữ liệu Hugging Face nêu trong đặc tả. TT 226/2016 lấy chữ từ Lawgical.vn (nguồn thứ cấp) vì bản PDF chính thức là bản quét | Văn bản quy phạm pháp luật không thuộc đối tượng bảo hộ quyền tác giả; tệp JSON theo Apache-2.0 |
| Bảy thủ tục (`app/data/services/*.jsonld`): 1.001193 khai sinh, 1.004873 xác nhận tình trạng hôn nhân, 1.000894 kết hôn, 2.000815 chứng thực bản sao, 1.004884 đăng ký lại khai sinh, 1.004746 đăng ký lại kết hôn, 2.000884 chứng thực chữ ký; mỗi thủ tục có các bước người dân thấy (`x:steps`) viết tay | Trang thủ tục trên Cổng Dịch vụ công quốc gia (vpcp.dichvucong.gov.vn, `dcterms:source` trong từng tệp, đọc 04/11/2026; 1.004884, 1.004746 và 2.000884 đọc 02/12/2026) | Thông tin công khai; tệp theo Apache-2.0 |
| Thủ tục 2.000635 (chỉ có ảnh chụp `app/data/snapshots/services/2.000635.jsonld`) | Giá trị lấy từ văn bản đã đọc (TT 281/2016, Luật Hộ tịch 2014, QĐ 85/QĐ-BTP) và trang thủ tục trên Cổng cũ (`dcterms:source`), đọc 10/11/2026; mỗi Cổng chỉ đọc một trang của thủ tục này, không có công cụ quét | Thông tin công khai; tệp theo Apache-2.0 |
| Quy tắc hoàn cảnh của 1.004873 (`app/data/rules/1.004873.json`), danh mục loại giấy (`app/data/doc-types.json`) và mẫu tờ khai (`app/data/forms/*.json`) | Quy tắc và danh mục do nhóm viết; mỗi quy tắc dẫn một điều luật trong `laws/` và đoạn trích là đoạn con nguyên văn của điều đó (có test kiểm). Mẫu tờ khai chép từ Phụ lục 5 văn bản hợp nhất 3884/VBHN-BTP, nguồn và sha256 ghi trong từng tệp | Apache-2.0 |
| Giấy mẫu để đánh giá OCR và kiểm thử (`app/data/sample-papers/`) | Do nhóm dựng bằng `scripts/build-sample-papers.mjs`: chữ "MẪU", tên và số bịa, không mô phỏng chi tiết bảo an, không dùng giấy tờ thật của ai | Apache-2.0 (khai báo trong `REUSE.toml`) |
| Bảng đối chiếu Luật Hộ tịch 2014 → 2026 (`app/data/crosswalk/`) | Làm tay từ hai luật trong `laws/`; mỗi đoạn trích kiểm bằng test là đoạn con nguyên văn | Apache-2.0 |
| Quy trình nội bộ TP.HCM (`app/data/qtnb/hcm-3424.json`) và bảng so sánh các tỉnh cho 2.000635 (`app/data/qtnb/2.000635-cac-tinh.json`) | QĐ 3424/QĐ-UBND ngày 25/12/2025 của UBND TP.HCM, tệp đính kèm trên vpub.hochiminhcity.gov.vn (Cổng yêu cầu ghi rõ nguồn khi phát hành lại); các quyết định của Hà Nội, Cao Bằng, Lạng Sơn, An Giang, Huế (đường dẫn và sha256 trong tệp), đọc 10/11/2026 | Văn bản hành chính; nguồn được ghi rõ, không có giấy phép riêng; tệp tổng hợp theo Apache-2.0 |
| Sổ bằng chứng (`app/data/evidence/evidence.json`) | Do nhóm viết: tài liệu đã đọc, khẳng định kèm đoạn trích và mức kiểm, danh sách cần xác minh | Apache-2.0 |

**Cần xác minh trước buổi demo (người có chuyên môn pháp lý):** văn bản sửa đổi ban hành sau các bản hợp nhất 01/2026 chưa rà soát hết (đối chiếu NĐ 123/2015 và NĐ 23/2015 trên vbpl.vn); thời hạn "không quá 23 ngày" khi phải xác minh của thủ tục xác nhận tình trạng hôn nhân không tìm được căn cứ nên không đưa vào; cách hiểu quy tắc "sau 15 giờ" (Luật Hộ tịch Điều 5 khoản 3) cho khai sinh và kết hôn; mức lệ phí khi nộp trực tuyến (NQ 18/2026 chỉ nói nộp trực tiếp và bưu chính). Luật Hộ tịch 03/2026/QH16 thay Luật 60/2014/QH13 từ 01/3/2027, khi đó phải thay toàn bộ căn cứ hộ tịch. Danh sách đầy đủ ở mục "Cần xác minh" của [app/data/README.md](../app/data/README.md). Các câu hỏi về thủ tục 2.000635 và Luật Hộ tịch 2026 (phí hay lệ phí và diện miễn, cơ quan thực hiện, nghị định hướng dẫn chưa ban hành, QĐ 163/QĐ-BTP chưa lấy được toàn văn, quy trình Đồng Nai) nằm ở [docs/du-lieu-can-xac-minh.md](du-lieu-can-xac-minh.md), để mang đi hỏi Sở Tư pháp hay cán bộ hộ tịch phường.

**Dữ liệu minh hoạ.** Mọi lệ phí, thời hạn, giá trị sử dụng và đoạn trích trong hệ thống lấy từ `app/data/services/*.jsonld` và `app/data/laws/*.json`. Câu hỏi "[Minh hoạ]", lịch sử sử dụng 30 ngày và người dùng thử do `./scripts/seed-demo.py` tạo ra chỉ để trình diễn bảng điều hành và vòng trả lời: đó là **dữ liệu minh hoạ, không phải số liệu thật** về người dân hỏi gì. Các mục tri thức minh hoạ có câu trả lời là đoạn trích nguyên văn từ dữ liệu trên, nên nội dung pháp lý là thật nhưng người hỏi và thời điểm thì không.

## Kiến trúc Tầng 1

| Dịch vụ lõi | Thành phần | Giấy phép | Việc ở luồng mới |
|---|---|---|---|
| Định danh, SSO | Keycloak 26 | Apache-2.0 | Hai vai Sở (`chuyen-vien-so`, `lanh-dao-so`) và hai vai MCP (`mcp-khach`, `mcp-sua-thu-tuc`); người dân không có tài khoản |
| Cổng API (zero-trust) | Apache APISIX 3.11 | Apache-2.0 | Kiểm token cho `/data` và `/workflow`; `/mcp` chỉ đi qua cổng biên, dịch vụ `mcp` tự kiểm token |
| Dữ liệu có cấu trúc + API tự sinh | PostgreSQL 17 + pgvector, PostgREST 12 | PostgreSQL, MIT | Câu hỏi, bản thảo, mục tri thức, quy tắc, phiếu, sổ duyệt, đoạn RAG |
| Dữ liệu phi cấu trúc (S3) | SeaweedFS 3.80 | Apache-2.0 | Tệp văn bản gốc Sở tải lên và mẫu tờ khai trống; không bao giờ có ảnh của người dân |
| Quy trình (BPMN) | Flowable REST 7.1 | Apache-2.0 | Hai quy trình cố định: `vong-tra-loi`, `duyet-ban-thao` |
| Két bí mật | OpenBao 2.7 | MPL-2.0 | Bí mật ứng dụng ở `kv/app` (client BFF, khoá S3, client quản lý tài khoản MCP) |

Mọi lời gọi từ bên ngoài đi qua cổng `:9080` và phải có access token của Keycloak:

| Đường dẫn | Chuyển tới |
|---|---|
| `/data/*` | PostgREST, schema `api` (PostgREST tự kiểm tra lại token và áp row-level security theo claim `role`) |
| `/workflow/*` | Flowable REST API, **chỉ nhận token của dịch vụ nền tảng** (`vnegov-bff`) |
| `/workflow-jobs/*` | Flowable external worker API, chỉ dịch vụ nền tảng |
| `/mcp` | Máy chủ MCP, chỉ khi bật `compose.mcp.yml`: chín công cụ đọc và hai công cụ lưu bản nháp thủ tục cho tài khoản mức «Đọc + sửa thủ tục» (xem [hướng dẫn](guides/mcp-ket-noi.md)) |

Tầng 1 không biết gì về phường, xã hay thủ tục: mọi nghiệp vụ nằm trong `app/`.

## Tầng 2: Trợ lý chuẩn bị hồ sơ

```
Trình duyệt / điện thoại (Next.js + keycloak-js)
   │  không đăng nhập: hỏi đáp, đọc giấy, phiếu, hỏi cán bộ và theo dõi, danh mục, /id/...
   │  đăng nhập (Sở): hàng việc, duyệt, kho tri thức, Xưởng, điều hành, truy cập AI
   ▼
BFF (Fastify, :8000) ──token người dùng──▶ /data      (hai vai Sở; người dân đi qua tuyến /public/*)
   │                 ──token vnegov-bff───▶ /workflow  (BFF kiểm vai trên từng việc)
   ├─ Trợ lý: tra địa giới → pgvector (bge-m3) + đi theo liên kết → qwen3:4b-instruct → khối trả lời → kiểm trích dẫn và con số
   ├─ Đọc giấy: ocr (Tesseract) → AI chọn dòng → kiểm giá trị có trong dòng → khung khoanh vùng
   └─ Flowable: vong-tra-loi, duyet-ban-thao
```

- **Trợ lý** (`POST /public/ask`, không cần đăng nhập, giới hạn 10 câu/phút/IP, hàng đợi LLM ở BFF): bước địa danh chạy trước LLM; AI chọn loại khối, máy chủ đổ số liệu từ dữ liệu thủ tục và quy tắc đã duyệt; trích dẫn hiện thành liên kết tới URI của Điều luật, thủ tục hoặc mục tri thức. Khi quy tắc của thủ tục cần một sự kiện chưa biết, máy chủ thay câu trả lời bằng câu hỏi lại lấy từ quy tắc và trình duyệt gửi lại câu hỏi cùng `facts`. Tối đa 2 vòng hỏi lại cho một câu.
- **Đọc giấy tờ** (ngay trong khung `/hoi-dap`, `POST /public/papers/read` rồi `POST /public/papers/reply`; `/doc-giay` cũ chuyển sang Hỏi đáp): người dân bấm «Tải giấy tờ» hoặc «Chụp» ở ô hỏi, gửi tới `PAPER_MAX_FILES` ảnh JPEG, PNG, WebP hoặc PDF (tối đa `PAPER_MAX_PAGES` trang mỗi tệp) kèm lời nhắn hoặc không. Dịch vụ `ocr` trả từng dòng chữ kèm khung toạ độ; AI chỉ chọn số thứ tự dòng chứa từng trường (hoặc, theo mặc định khi có `ANTHROPIC_API_KEY` (`PAPER_PROVIDER=anthropic`), nhìn ảnh rồi máy chủ vẫn kiểm từng giá trị với dòng OCR); máy chủ giữ trường nào có giá trị nằm thật trong dòng đó và tự kiểm dạng trường, ô bắt buộc của tờ khai, ngày sinh lệch giữa các giấy và địa danh cũ. Mỗi giấy hiện thành thẻ có khung đỏ; người dân sửa ô sai rồi xác nhận từng giấy, và chỉ giấy đã xác nhận mới được tính là "đã có". Không lưu gì xuống đĩa, cơ sở dữ liệu, SeaweedFS, nhật ký hay chỉ mục RAG.
- **Phiếu chuẩn bị** (`/phieu`): máy chủ tính từ thủ tục, phường, các sự kiện hoàn cảnh đã trả lời và giấy đã xác nhận. Mỗi dòng có tên ngắn của giấy và là "đã có" (kèm nguồn: "ảnh N", "Tải từ phiếu này" hoặc "Bạn tự đánh dấu"), "chưa có" hoặc "có thể cần" (kèm điều kiện); người dân bấm "Tôi có sẵn" cho giấy mình đã có mà không chụp, và "Bỏ đánh dấu" để lấy lại. Đầu phiếu là lưu ý của thủ tục và khối "Việc tiếp theo": một câu và một nút chính theo bước hiện tại (chụp lại giấy khi có cảnh báo, "Tôi có sẵn" cho giấy không chụp được, tải tờ khai, nộp trên Cổng Dịch vụ công). Giấy đã xác nhận được so với nhau và với tờ khai; chỗ lệch họ tên hay ngày sinh, ô tờ khai còn trống hay giấy sai dạng hiện thành cảnh báo "Cần xem lại". Lệ phí, thời hạn, nơi nộp, giá trị sử dụng đều kèm trích dẫn. **Một phiếu một mã** `PCB-XXXX-XX` (kèm mã QR): thêm giấy, đổi câu trả lời, tích tay hay tải tờ khai đều cập nhật đúng phiếu đó (`PATCH /public/checklists/:mã`), mã không đổi. Phiếu lưu ở máy chủ để mở lại bằng mã hoặc QR, không bao giờ lưu ảnh hay giá trị đọc từ ảnh (cảnh báo chỉ ghi loại lỗi, ô và loại giấy, không ghi giá trị). Một phiếu của thủ tục có tiền kiểm ([ADR 0041](adr/0041-tien-kiem-ho-so.md)) lưu bằng «Lưu hồ sơ, lấy mã» thì giữ thêm các ô tờ khai người dân đã xác nhận, các dòng «Trường hợp khác», tên giấy chưa biết loại và địa chỉ email (nếu có) cho đến khi hồ sơ hết hạn; phiếu thường vẫn không chứa họ tên hay số giấy tờ. Phiếu bị xoá sau `CHECKLIST_TTL_DAYS` ngày kể từ lần cập nhật cuối; trang ghi "giữ đến" ngày nào. Khi máy chủ có SMTP (đặt `SMTP_HOST`, xem bảng cấu hình) trang có thêm nút "Gửi vào email" để gửi một thư tóm tắt phiếu và đường dẫn mở lại; địa chỉ được giữ cùng hồ sơ tiền kiểm đến khi hồ sơ hết hạn và chỉ dùng cho thư của hồ sơ đó (và thư trả lời khi người dân hỏi cán bộ); phiếu thường không lưu địa chỉ. Không có SMTP thì trang ẩn mọi chữ về email. Tờ khai điền sẵn (theo mẫu chính thức với năm thủ tục hộ tịch, bản nháp với thủ tục chứng thực; xem "Hạn chế đã biết") sinh tại chỗ từ giá trị trình duyệt gửi lên (`POST /public/forms/:code/prefill`), trả về ngay, không lưu. Phiếu ghi rõ "chỉ để chuẩn bị, không thay hồ sơ nộp"; nút "Nộp trên Cổng Dịch vụ công" là nút phụ cho tới bước cuối, khi đủ giấy thì thành nút chính.
- **Hỏi cán bộ và theo dõi** (`/theo-doi`): `POST /public/questions` tạo câu hỏi kèm ngữ cảnh (thủ tục, phường, hoàn cảnh, lý do trợ lý không trả lời, `history`: các câu người dân đã gõ trước đó và mã loại giấy đã đưa), khởi động `vong-tra-loi` và trả mã `HD-XXXX-XXXX`. Người hỏi không cần tài khoản, không để lại số điện thoại. Trang theo dõi mở bằng mã: đầu trang là một câu nói ai đang giữ câu hỏi ("Sở đã nhận câu hỏi", "Sở đang chờ bạn trả lời", "Chuyên viên Sở đang soạn, dự kiến trả lời trước …", "Lãnh đạo Sở đang duyệt", "Đã có câu trả lời", "Sở đã đóng câu hỏi" kèm lý do), rồi dòng thời gian "Tiến độ" (bước "Làm rõ" chỉ có khi Sở đã hỏi lại người dân) với cuộc trao đổi nằm ngay trong các bước, và khối «Hồ sơ câu hỏi» (mã, câu hỏi, giờ gửi, hạn trả lời). Thẻ người giữ có dải "Ai đang giữ câu hỏi" (Bạn, Chuyên viên Sở, Lãnh đạo Sở); câu trả lời bấm từ một lựa chọn hiện chip "Bạn chọn". Khi chuyên viên cần làm rõ, người dân bấm một lựa chọn (lựa chọn của câu hỏi từ quy tắc được ghi thành dữ kiện của câu hỏi) hoặc gõ câu trả lời ngay trên trang; "Viết thêm cho Sở" gửi thêm thông tin khi câu hỏi còn ở Sở; một câu hỏi nhận tối đa 30 tin của người dân, trừ câu trả lời khi Sở đang hỏi. Trang tự đọc lại mỗi 5 giây. Danh sách "Câu hỏi gần đây trên máy này" (tối đa 5 mã, chỉ mã và ngày, nằm trong trình duyệt) có nút "Xoá khỏi máy này". Khi máy chủ có SMTP, người dân có thể để lại email (mỗi IP tối đa 5 câu hỏi kèm email mỗi giờ) để được báo khi Sở hỏi thêm, nhắc khi sắp hết hạn chờ, khi có câu trả lời hoặc khi câu hỏi bị đóng; địa chỉ bị xoá khi câu hỏi đóng. Người dân không trả lời trong `CLARIFY_WAIT_LIMIT` thì câu hỏi về lại chuyên viên kèm dấu "Hết hạn chờ" và chuyên viên có thể đóng câu hỏi. Hạn trả lời là `ANSWER_DUE_DAYS` ngày lịch, dừng trong lúc Sở chờ người dân.
- **Đường căn cứ** ([ADR 0043](adr/0043-duong-can-cu.md)): người dân xem được vì sao máy kết luận như vậy. Ở kết quả tiền kiểm, giấy tờ dưới «Còn thiếu» và «Giấy mang theo» do một quy tắc đã duyệt đòi có nhóm «Vì sao?»: lựa chọn đã chọn, thủ tục, quy tắc, Điều luật kèm đoạn trích và, nếu quy tắc đến từ một câu trả lời của Sở, mục `KT-NNNN` đã duyệt (giấy đầu tiên có mục duyệt trong ngày mở sẵn nhóm này, với dấu «Sở vừa duyệt hôm nay»). Câu trả lời ở Hỏi đáp có nhóm «Đường căn cứ». Khi máy chủ đọc to được, nút «Nghe» đọc đường đó. Đường không bao giờ cho thấy mã câu hỏi, thông tin hay lời của người hỏi trước.
- **Vòng trả lời của Sở** (`/so/hang-viec`, `/so/duyet`): Chuyên viên Sở phân loại câu mới (gắn một mục tri thức có sẵn, gộp vào câu đang chờ, hoặc soạn mới), soạn có nháp AI và ba phép kiểm (căn cứ, con số, luật còn hiệu lực), hỏi thêm người dân khi cần, rồi trình; Lãnh đạo Sở duyệt (người duyệt phải khác người soạn) hoặc trả về kèm lý do. Khi duyệt, trong một giao dịch: lưu câu trả lời cho mọi câu hỏi gắn với nó, tạo mục tri thức `KT-NNNN` và ghi một dòng sổ.
- **Kho tri thức** (`/so/tri-thuc`): bản đồ căn cứ theo ngày hoặc danh sách mục đang dùng, gắn cờ (điều luật trích sắp hết hiệu lực) và đã thay (xem [kiến trúc, Bản đồ căn cứ](architecture.md#bản-đồ-căn-cứ)); mỗi mục có địa chỉ `/id/hoi-dap/KT-NNNN` và JSON-LD. Chuyên viên soạn bản cập nhật cho một mục; bản cập nhật đi qua `duyet-ban-thao` như bản thảo quy tắc và thủ tục.
- **Xưởng** (`/thiet-ke`): danh sách thủ tục có ô tìm, bộ lọc trạng thái và nút «Thử với tài liệu mẫu». Mỗi thủ tục mở thành một bảng rà một cột: nút «Trình duyệt» ở đầu bảng, năm thẻ phần, mỗi thẻ có trạng thái bằng chữ và việc kế tiếp, mỗi phần mở ở màn riêng (địa chỉ `?ma=<mã>&phan=<phần>`, tải lại trang về đúng màn). Bảng rà đứng cạnh khung chat «Trợ lý dựng thủ tục» (màn hẹp thì mở bằng «Xem toàn bộ thủ tục»): bạn gõ mã hoặc thả tới 5 tệp vào khung chat, trợ lý tra mã, đọc mẫu tờ khai, phác quy trình, xin đề xuất quy tắc rồi kiểm gói, mỗi việc một thẻ, và tab «Dấu vết» cho thấy từng việc chạy ra sao; mã ngoài danh mục thì trợ lý hỏi tên và nơi nộp; không tự áp dụng gì. Các phần: «Thông tin» (thông tin chung, nơi nộp, căn cứ), «Giấy tờ và tờ khai» (giấy tờ kèm loại giấy, trường tờ khai, «Rà tiếp» lần trợ lý đọc mẫu tờ khai), «Quy tắc» (sự kiện hoàn cảnh và quy tắc "nếu, thì" kèm đoạn trích nguyên văn, đề xuất của trợ lý từ điều luật, ô "Thử hoàn cảnh" gọi đúng hàm tính phiếu của máy chủ), «Quy trình» (các bước người dân thấy và sơ đồ trợ lý phác, mục dưới) và «Chạy thử». Thay đổi tự lưu thành bản nháp; phần «Chạy thử» chạy quy trình đang soạn trên Flowable (mục dưới); thử hoàn cảnh nằm ở phần «Quy tắc». «Trình duyệt» kiểm cả ba phần (thủ tục, quy tắc, quy trình) rồi trình **một gói** cho Lãnh đạo Sở, ngày hiệu lực chung ([ADR 0036](adr/0036-goi-duyet-thu-tuc.md)); thủ tục chỉ thành bản đang dùng khi được duyệt và tới ngày hiệu lực.
- **Phác quy trình bằng một câu** (bước «Quy trình» của Xưởng, [ADR 0035](adr/0035-phac-quy-trinh.md)): chuyên viên thả tới 5 tệp (PDF có lớp chữ hoặc Word, như quyết định công bố hay quy trình nội bộ) vào khung trợ lý và viết một câu, ví dụ «tạo quy trình cấp bản sao từ sổ gốc cho phường, có nhánh trả lại». Trợ lý phác các bước và biểu đồ dạng infographic xếp bậc thang hiện ra (ô có biểu tượng, màu theo vai, chú giải màu; bước máy làm mang huy hiệu ✦ hoặc «Máy kiểm» và luôn có cổng người chốt ngay sau), mỗi bước dẫn về câu gốc trong tài liệu. Chuyên viên giữ, sửa hoặc bỏ từng bước, hoặc «Giao cho AI» một bước (máy tự thêm cổng «Xác nhận kết quả AI»; [ADR 0037](adr/0037-buoc-ai-va-cong-nguoi-chot.md)), nhắn trợ lý sửa, mỗi lần một yêu cầu (không đụng bước đã giữ; thẻ của việc sửa ghi bước nào được thêm, sửa, bỏ), rồi về bảng rà; quy trình đi cùng gói thủ tục tới Lãnh đạo Sở. Bản đã duyệt tải được SVG và PNG. Vai phải có trong dòng gốc (máy chủ kiểm) và thời gian do máy chủ đọc từ dòng gốc, không do AI viết; bước không có câu gốc khớp mang dấu «?» và không qua được bước gửi duyệt cho tới khi được giữ. 
- **Chạy thử quy trình** (bước «Chạy thử» của Xưởng, [ADR 0038](adr/0038-chay-thu-tren-flowable.md)): chuyên viên hoặc Lãnh đạo Sở chọn một «Bộ hồ sơ mẫu» (hoặc thả tới 5 tệp PDF, ảnh của mình) rồi bấm «Chạy». Quy trình đang soạn được sinh thành BPMN, triển khai lên Flowable thật, máy chạy thật ba việc AI (đọc giấy tờ, đối chiếu, soạn kết quả), dừng ở mỗi cổng người chốt cho cán bộ chọn nhánh, rồi hiện bảng kết quả (tổng giờ làm việc, số cổng đã qua). Đồng hồ «giờ làm việc» chạy 1 giờ làm việc = 1 giây, có «Tạm dừng», ×1 và ×5. Tệp thả vào chỉ được đọc trên máy chủ của đơn vị bằng mô hình cục bộ, không gửi ra ngoài và không lưu. Phần này không bắt buộc; bảng rà báo «Chưa chạy thử bản quy trình này» khi chưa có lượt chạy nào khớp bản đang trình.
- **Điều hành** (`/so/dieu-hanh`): số câu hỏi theo ngày, tỉ lệ trả lời ngay so với không có căn cứ, câu đang chờ và quá hạn, phiếu đã lập, thủ tục và phường được hỏi nhiều nhất, thủ tục chưa có quy tắc, bảng tác động khi luật đổi, và nút **Đối soát** sổ (chỉ Lãnh đạo Sở).

Kiến trúc đầy đủ, luồng token và hai kịch bản từ đầu đến cuối: [docs/architecture.md](architecture.md). Hướng dẫn cho từng vai: [Chuyên viên Sở](guides/chuyen-vien-so.md), [Lãnh đạo Sở](guides/lanh-dao-so.md).

## Đọc từ tài liệu

Chuyên viên không phải gõ lại một tờ khai đã có trên giấy: thả tệp PDF (có lớp chữ) hoặc Word `.docx`, tối đa 10 MB và 50 trang, vào khung trợ lý, AI đọc ra các trường tờ khai, và chuyên viên đối chiếu từng mục với chữ gốc trước khi áp dụng. Chưa có gì vào bản nháp cho tới khi một người xác nhận. Tệp gốc được lưu vào SeaweedFS (`nguon/<sha256>.<pdf|docx>`) để mở lại đối chiếu.

1. Đăng nhập `chuyenvien.an` (vai Chuyên viên; `lanhdao.so` chỉ xem, không có nút này), mở **Xưởng** (`/thiet-ke`), mở một thủ tục (hoặc bấm **Thử với tài liệu mẫu**, khung chat điền sẵn hai tệp mẫu). Thả tệp tờ khai vào khung trợ lý với loại **Mẫu tờ khai** rồi gửi; trợ lý đọc tờ khai và giữ lần đọc chờ bạn rà. Tệp mẫu nằm ở `app/web/public/mau/`.
2. Ở ô **Mẫu tờ khai** của phần **Giấy tờ và tờ khai** bấm **Rà tiếp**.
3. Chữ gốc hiện bên trái theo trang, các thẻ AI đọc hiện bên phải. Chọn một thẻ thì đoạn gốc tương ứng sáng lên; mỗi thẻ ghi mức khớp (khớp nguyên văn, ghép từ nhiều dòng, không thấy trong văn bản) và các cờ cần xem.
4. Với từng thẻ bấm **Xác nhận**, **Sửa** hoặc **Bỏ** (**Hoàn tác** để lấy lại). Thẻ có cờ phải được xác nhận bằng chính nút của nó.
5. Bấm **Áp dụng N trường vào bản nháp**. Nút chỉ bật khi mọi mục đã xác nhận; máy chủ kiểm lại một lần nữa trước khi trả kết quả.

Cấu hình ở mục "Cấu hình" bên dưới; kiến trúc: [docs/architecture.md](architecture.md#đọc-tài-liệu). Đo độ đúng bằng mô hình thật, ví dụ sau khi đổi `READER_MODEL`: `./scripts/eval-reader.sh qwen3-4b` (nhãn chỉ gồm chữ thường, số và dấu gạch ngang; `ENV_FILE=.env.hcm` để dùng tệp môi trường khác `.env`; kết quả ghi vào `app/eval/results/`).

**Số đo** ([ADR 0018](adr/0018-doc-tai-lieu.md), 9 văn bản mẫu, mỗi văn bản đọc 3 lần, `num_ctx` 8192; lúc đo, trình đọc còn đọc cả quy trình, phần quy trình nay đã bỏ): `qwen3:4b-instruct` trên GPU RTX 5060 Ti đọc đúng 114/117 trường tờ khai khi chấm nới, không mục sai nào thiếu cờ, trung vị 4,6 giây mỗi văn bản và 1 giây tới thẻ đầu tiên. Đó là mô hình đã kiểm và là mặc định. `qwen3:8b` (đo trên một máy chủ ARM64 khác) dùng được nhưng chậm hơn, trung vị 12,6 giây mỗi văn bản, và cả 3 lần đọc tờ khai khai sinh mẫu đều bỏ trường "Quốc tịch" của người được khai sinh, nên chưa đạt cổng; chỉ dùng khi đã tự đo bằng `eval-reader.sh`. Chưa đo lại ở luồng mới.

## Nguồn dữ liệu và chốt chặn hiệu lực

Trang **`/nguon`** (mục «Nguồn» trong «Nguồn dữ liệu» ở thanh trên, công khai, không cần đăng nhập) trả lời câu hỏi «con số này lấy ở đâu» trong một lần bấm. Đầu trang có bốn thẻ số liệu, bảng «Danh mục nguồn dữ liệu» (mỗi loại dữ liệu kèm giấy phép và chỗ xem trên trang) và thẻ «Dữ liệu mở liên kết» để tải JSON-LD. Thẻ «Minh bạch và kiểm chứng» nói thẳng: **«Chưa có người có chuyên môn pháp lý rà dữ liệu này.»** Bấm một nguồn trong danh mục để mở trang của nguồn đó (`/nguon?id=…`): thẻ «Tổng quan» rồi các thẻ bằng chứng của nguồn ấy:

- **Bằng chứng** (nguồn «Thủ tục hành chính» và «Văn bản pháp luật», mỗi nguồn phần của mình): từng khẳng định về thủ tục 2.000635 và về Luật Hộ tịch 2026 kèm đoạn trích nguyên văn, đường dẫn tới văn bản, và một chip mức kiểm: *khớp văn bản gốc*, *các nguồn lệch nhau* hoặc *chưa đối chiếu được*. Không có mức nào gọi là «đã thẩm định».
- **Đối chiếu 2014 và 2026** (nguồn «Văn bản pháp luật»): 26 hàng, mỗi hàng là điều cũ, điều mới, loại thay đổi và độ tin cậy.
- **Quy trình nội bộ** (nguồn «Quy trình nội bộ»): các bước và số giờ của 2.000635 ở TP.HCM, Hà Nội, Cao Bằng, Lạng Sơn, An Giang, Huế (Đồng Nai: không tìm thấy văn bản), và 55 quy trình của TP.HCM theo QĐ 3424/QĐ-UBND.
- **Cần xác minh** (mọi nguồn trừ địa giới; điểm dựa trên tài liệu của nguồn đó đứng trước): những điểm chỉ người có chuyên môn kết luận được ([docs/du-lieu-can-xac-minh.md](du-lieu-can-xac-minh.md)).

Dữ liệu trang đọc từ `GET /public/evidence`; máy chủ nạp và kiểm các tệp `app/data/evidence/`, `crosswalk/` và `qtnb/` một lần lúc khởi động, tệp sai hình dạng thì không khởi động. Nguồn, sha256 và cách sinh lại: [app/data/README.md](../app/data/README.md).

**Chốt chặn hiệu lực.** Luật Hộ tịch 03/2026/QH16 đã nằm trong kho điều luật nhưng chỉ có hiệu lực từ 01/3/2027, nên hôm nay hệ thống không dùng nó: trợ lý không truy xuất và không trích điều của luật chưa hiệu lực, bộ chọn căn cứ của Xưởng không liệt kê nó, và một căn cứ thuộc luật đó có trạng thái «chưa có hiệu lực». Luật có thêm ngày cuối còn hiệu lực (`effectiveTo` trong tệp luật, cột `effective_to`): sau ngày đó luật bị xử lý như luật chưa hiệu lực, và căn cứ mang trạng thái «hết hiệu lực» (Luật Hộ tịch 60/2014/QH13 hết hiệu lực sau 28/02/2027). Ngày dùng để so là ngày hôm nay theo giờ Việt Nam lấy từ đồng hồ máy chủ, hoặc ngày chọn ở ô «Xem như ngày» (mục «Luật theo thời gian» bên dưới). Mục tri thức trích một điều luật sắp hết hiệu lực được gắn cờ, và từ ngày đó trợ lý không trích mục ấy nữa ([ADR 0028](adr/0028-tri-thuc-json-ld.md)).

## Luật theo thời gian

Luật đổi một lần thì cả nước phải cập nhật. Phần này cho thấy hệ thống trả lời theo ngày hiệu lực của luật.

**Khoảng hiệu lực.** Mỗi luật có ngày bắt đầu (`effectiveFrom`) và có thể có ngày cuối còn hiệu lực (`effectiveTo`, tính cả ngày đó). Luật Hộ tịch 60/2014/QH13 hết hiệu lực sau 28/02/2027 (Luật 03/2026/QH16 Điều 29 khoản 2). Trước 01/3/2027 trợ lý trích luật 2014 và không trích luật 2026; từ 01/3/2027 thì ngược lại. Luật khác chưa có ngày cuối thì để trống, không đoán.

**Xem như ngày.** Ô «Xem như ngày» ở đầu mọi trang cho chọn một ngày từ 01/01/2020 đến 31/12/2040. Khi ngày khác hôm nay, một dải chữ «Đang xem như ngày dd/mm/yyyy» luôn hiện và nút «Về hôm nay» đưa về hiện tại. Ngày đó áp dụng cho trợ lý (`asOf` của `POST /public/ask`), bộ chọn căn cứ và trạng thái căn cứ của Xưởng, trang một điều luật (`/id/law/...`, hiện «Còn hiệu lực», «Chưa có hiệu lực, từ <ngày>» hay «Hết hiệu lực từ <ngày>») và phiên bản thủ tục (`api.service_versions`: thủ tục đã duyệt giữ một bản theo từng ngày hiệu lực, nên «Xem như ngày» trả lời theo đúng bản của ngày đó). Ngày chỉ đổi cách đọc, không ghi gì. Giá trị giữ trong `sessionStorage` của tab.

**Bảng tác động ở Điều hành.** Khi một luật sắp hết hiệu lực và có luật thay thế, ô «Luật thay đổi» của `/so/dieu-hanh` đếm ngược tới ngày hiệu lực và liệt kê thủ tục, quy tắc và mục tri thức bị ảnh hưởng, dựa trên bảng đối chiếu làm tay. Trong dữ liệu mẫu, `1.000894` và `1.001193` trích Luật Hộ tịch 2014, nên từ 01/3/2027 căn cứ của chúng mang trạng thái «hết hiệu lực»; đó là kịch bản trình diễn.

**Số đo AI ghép luật.** Độ đúng của việc AI ghép điều luật cũ sang điều luật mới được đo so với bảng đối chiếu làm tay (đáp án). Chức năng này không còn trên giao diện, nhưng `scripts/eval-law-mapping.mjs` vẫn in lại con số; script gọi mô hình qua `LLM_URL` (mặc định `http://ollama:11434/v1`, chỉ truy cập được trong mạng Docker) nên chạy trong container `app` khi stack đang chạy:

```bash
docker compose run --rm --no-deps -T -v "$PWD/scripts:/scripts:ro" -v "$PWD/app/server:/app/server:ro" app node /scripts/eval-law-mapping.mjs > app/eval/results/law-mapping.json
```

Đây là số đo, không phải cổng: điểm thấp vẫn thoát với mã 0. Trên bảng đối chiếu 26 hàng (6 điều cũ), bước chọn trước giữ đúng điều đáp án ở 5 trên 6 điều cũ. Số đo trên mô hình thật (đo ngày 2026-11-10, `qwen3:4b-instruct`, hai lần): 1/6 điều cũ ghép đúng (16,7%) và 3/6 (50%); sau khi đặt `temperature` 0 và `seed` cố định, hai lần đo liền nhau cho 2/6 và 2/6; với prompt mới, 3/6. Sáu điều là mẫu rất nhỏ: chênh một hai điều giữa các bước chưa đủ để nói cách nào tốt hơn hẳn. Máy kiểm chỉ bảo đảm mỗi đoạn trích là nguyên văn trong đúng điều luật, không bảo đảm ghép đúng nghĩa.

## Kịch bản demo

Xem [docs/demo/kich-ban-luong-moi.md](demo/kich-ban-luong-moi.md): hai kịch bản. (1) Người dân ở phường Bến Nghé cũ hỏi xin giấy xác nhận tình trạng hôn nhân, được hỏi lại hoàn cảnh, chụp quyết định ly hôn mẫu, nhận phiếu chuẩn bị kèm tờ khai điền sẵn. (2) Người dân hỏi một câu trợ lý không có căn cứ, Chuyên viên Sở soạn, Lãnh đạo Sở duyệt, người dân mở mã thấy câu trả lời, hỏi lại cùng câu thì được trả lời ngay từ mục tri thức; cuối cùng là bảng điều hành.

### Bốn kịch bản ảnh giấy tờ trong khung hỏi đáp

Mở `/hoi-dap`, bấm «Tải giấy tờ» và chọn các giấy mẫu (giấy giả do nhóm tự dựng, chữ «MẪU» chéo, tên và số bịa) trong `app/data/sample-papers/`. Khi chưa có khoá Anthropic, đường `local` (Tesseract và Ollama) chạy được kịch bản 2 và 3, nhưng lần thử ngày 16/11/2026 kịch bản 2 còn kèm cảnh báo sai dạng vì mô hình chữ chép cả nhãn của dòng vào giá trị (ví dụ «Ngày sinh: 14/03/1985»); kịch bản 1 cần `PAPER_PROVIDER=anthropic` cùng `ANTHROPIC_API_KEY`, vì đường `local` chưa nhận ra tờ khai, và kịch bản 4 trên đường `local` chỉ báo không đọc được chữ. Chữ viết tay cũng chỉ đọc được trên đường `anthropic`:

1. **Tờ khai điền thiếu và sai dạng:** `to-khai-1.004873-thieu.png` (tờ khai in của thủ tục 1.004873, ô «Số định danh cá nhân» bỏ trống, ngày sinh `30/02/1990` không có thật). Trợ lý báo ô bắt buộc còn trống và ngày sai dạng. Chỉ đường `anthropic` đọc được tờ khai này; đường `local` chưa nhận ra tờ khai.
2. **Căn cước và giấy khai sinh lệch ngày sinh:** gửi cùng lúc `can-cuoc.png` (sinh `14/03/1985`) và `giay-khai-sinh-lech.png` (cùng họ tên, sinh `14/03/1986`). Trợ lý báo «Ngày sinh ghi khác nhau» và nêu hai giấy.
3. **Giấy ghi địa danh cũ:** `xac-nhan-cu-tru-dia-danh-cu.png` (nơi cư trú «Phường Bến Nghé, Quận 1»). Câu trả lời hiện nhãn «Phường Bến Nghé nay thuộc Phường Sài Gòn», lấy từ dữ liệu địa giới.
4. **Ảnh không phải giấy tờ:** `khong-phai-giay.png` (hình phong cảnh vẽ bằng CSS, không có chữ). Thẻ báo ảnh này không phải giấy tờ, kèm nút «Chụp lại». Đường `local` trả «chưa đọc được chữ trên giấy này» vì không có chữ; chỉ đường `anthropic` nhận ra bằng mắt rằng đó là phong cảnh.

Bản demo nên đặt `PAPER_PROVIDER=anthropic` và `ANTHROPIC_API_KEY` trong `.env` rồi chạy lại `docker compose up -d`: chữ viết tay và kịch bản 1, 4 chỉ đạt chất lượng trình diễn trên đường này, và ảnh khi đó được gửi tới Anthropic ở nước ngoài (xem mục «Cấu hình» và «Hạn chế đã biết»). Ảnh tờ khai viết tay `to-khai-1.004873-viet-tay.jpg` do nhóm tự in tờ khai, điền tay bằng tên và số giả rồi chụp; tệp này **chưa có** trong kho (đã giữ chỗ trong `expected.json` với `pending`), nhóm cần làm trước buổi demo.

## Đánh giá trợ lý

Bộ 40 câu hỏi có đáp án chuẩn viết từ dữ liệu đã tuyển chọn (phường thường, phường bị chia, tên trùng, địa danh Bình Dương / Bà Rịa - Vũng Tàu cũ, câu hỏi thủ tục, ngoài phạm vi, câu dụ bịa), chạy với truy xuất và LLM thật; bộ câu nay có thêm nhóm `knowledge` (câu phải trả lời bằng một mục tri thức). Chi tiết: [docs/danh-gia/danh-gia-tro-ly.md](danh-gia/danh-gia-tro-ly.md); chạy lại: `scripts/eval-assistant.sh`.

| Chỉ số (04/11/2026, `qwen3:4b-instruct` + `bge-m3`) | Lần chạy đầu | Sau khi chỉnh |
|---|---|---|
| Số ca đạt | 29/40 | **35/40** |
| Đúng phường mới | 24/26 | 26/26 |
| Đúng thủ tục | 16/24 | 20/24 |
| Trích dẫn hợp lệ | 27/27 | 33/33 |
| Từ chối đúng (ngoài phạm vi, dụ bịa) | 5/6 | 6/6 |
| Chuyển cán bộ khi trả lời được | 3/24 | 0/24 |

**Đo lại sau luồng mới (13/11/2026, commit `fe3d87b`, stack sạch, GPU RTX 5060 Ti 16 GB):** 34/40 trên 40 ca cũ, 35/47 trên cả bộ mới (`app/eval/results/assistant-2026-11-13--final2.json`). Năm ca b05, p04, p05, p06, p08 vẫn sai như trước. Ca thứ sáu là w04: hỏi ba lần thì hai lần trả lời đúng, một lần hỏi lại loại giấy tờ, tức là mô hình cho kết quả không ổn định. Ba ca `knowledge` không đạt vì stack sạch chưa có mục tri thức nào. Ba ca `link` không đạt vì mô hình 4B không đi theo liên kết. Trích dẫn hợp lệ 36/36, từ chối đúng 6/6. Mỗi lần gọi LLM mất p50 2,29 s, p95 5,31 s. Chi tiết ở [docs/danh-gia/danh-gia-tro-ly.md](danh-gia/danh-gia-tro-ly.md).

**Lưu ý:** bảng trên đo **trước luồng mới**. Prompt và các quy tắc kiểm tra được chỉnh trên chính 40 ca này (không có bộ đối chứng riêng), nên 35/40 lạc quan hơn so với câu hỏi mới. Năm ca còn sai đều đúng nội dung nhưng thiếu nguồn bắt buộc: bốn ca không trích thủ tục (b05, p04, p06, p08; ba ca trong số đó chỉ trích một Điều luật), còn p05 trích thủ tục nhưng trích Điều 17 Luật Hộ tịch thay vì Điều quy định giấy tờ kết hôn. Một lần chạy lại trên cùng mã cho đúng lại 35/40; hai mô hình OSI khác cho 23/40 (`granite4:micro`) và 16/40 (`phi4-mini`) ([ADR 0011](adr/0011-arm64-va-mo-hinh.md)).

**Thời gian:** trên máy phát triển (GPU RTX 3050 Ti Laptop 4 GB), mỗi lần gọi LLM mất p50 13,3 s, p95 16,2 s. Với 30 câu hỏi cùng lúc (`scripts/load-ask.sh 30`), cả 30 đều có câu trả lời, không lỗi, nhưng **p95 là 184 s, chưa đạt mục tiêu 20 s**: GPU 4 GB trả lời từng câu một. Số đo này có trước hạn chờ 30 s của hàng đợi LLM; nay người chờ quá 30 s nhận "Hệ thống đang bận" thay vì chờ tiếp. Máy chủ ARM64 dùng để trình diễn chưa được đo cho luồng này; danh sách kiểm tra trên ARM64 ở [ADR 0011](adr/0011-arm64-va-mo-hinh.md).

**Tiền kiểm hồ sơ (đoán hoàn cảnh, điền tờ khai):** có bộ 48 lời kể hư cấu cho thủ tục 1.004873 và bộ chấm `./scripts/eval-precheck.sh`; lượt đo đầu với `qwen3:4b-instruct` (27/11/2026): đoán hoàn cảnh đúng 66,7% mọi mục, điền tờ khai 85,8%, che tên người 100%. Cách đo và giới hạn: [docs/danh-gia/danh-gia-tien-kiem.md](danh-gia/danh-gia-tien-kiem.md).
