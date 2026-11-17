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
- **Tầng 2 – Ứng dụng "Trợ lý chuẩn bị hồ sơ thủ tục một cửa" (TP.HCM sau sáp nhập):** đứng **trước** Cổng Dịch vụ công, không thay nó. Người dân hỏi bằng tiếng Việt và nhận câu trả lời dạng khối (lệ phí, thời hạn, giấy tờ, các bước, căn cứ) kèm điều luật, được hỏi lại khi thiếu thông tin, chụp giấy tờ của mình để biết còn thiếu gì, rồi mang về một phiếu chuẩn bị. Câu nào trợ lý không có căn cứ thì đi vào vòng trả lời của Sở Tư pháp (Chuyên viên soạn, Lãnh đạo duyệt, người duyệt khác người soạn); câu trả lời đã duyệt thành một mục tri thức JSON-LD, nên người sau hỏi được trả lời ngay. Lãnh đạo Sở có bảng điều hành; cán bộ nghiệp vụ soạn thủ tục và quy tắc "nếu, thì" trong Xưởng mà không cần lập trình viên.

## Vấn đề giải quyết

**1. Nỗi đau cụ thể là gì?** Từ 01/7/2025 cả nước còn 34 tỉnh, thành phố và 3.321 đơn vị hành chính cấp xã, không còn cấp huyện (Quyết định 19/2025/QĐ-TTg về danh mục và mã số đơn vị hành chính). TP.HCM mới gộp TP.HCM, Bình Dương và Bà Rịa - Vũng Tàu: theo dữ liệu dùng ở đây, 441 phường, xã cũ nay thuộc 168 đơn vị cấp xã mới, trong đó 47 phường, xã cũ bị chia cho hai đơn vị mới trở lên. Người dân không biết phường cũ của mình nay là phường nào, thủ tục nộp ở đâu, cần giấy tờ gì (và giấy nào chỉ cần trong hoàn cảnh của mình), lệ phí bao nhiêu, căn cứ văn bản nào; cán bộ một cửa phải trả lời lặp lại những câu đó. Nộp hồ sơ thì đã có Cổng Dịch vụ công và VNeID; khoảng trống nằm ở **bước chuẩn bị** trước khi nộp.

**2. Có gì mới?** Hệ thống nối liền một vòng khép kín: *người dân hỏi → trợ lý trả lời có căn cứ hoặc nhận là chưa có căn cứ → Sở trả lời → câu trả lời thành tri thức có địa chỉ riêng → người sau hỏi được trả lời ngay*, và một chuỗi chuẩn bị: *địa danh cũ → phường mới → thủ tục → giấy tờ, lệ phí, thời hạn kèm điều luật → giấy tờ đã có (đọc từ ảnh) → phiếu chuẩn bị có tờ khai điền sẵn*.

1. **Trả lời bắt buộc có căn cứ:** mỗi khẳng định về giấy tờ, lệ phí, thời hạn gắn với một Điều luật hoặc thủ tục vừa truy xuất; BFF kiểm tra trích dẫn và mọi con số. Con số trong khối trả lời do máy chủ lấy từ dữ liệu thủ tục và quy tắc đã duyệt, AI không viết số. Không đạt thì không hiện câu trả lời, và người dân được mời bấm "Hỏi cán bộ" ([ADR 0026](docs/adr/0026-tra-loi-dang-khoi.md)).
2. **Không đoán phường, không đoán hoàn cảnh:** địa danh được tra bằng dữ liệu địa giới trước khi gọi LLM; phường cũ bị chia thì liệt kê các phường mới để người dân tự chọn. Khi quy tắc của thủ tục cần một sự kiện chưa biết (ví dụ "đã từng kết hôn chưa") thì máy chủ hỏi lại bằng câu hỏi và các lựa chọn lấy từ quy tắc; AI không viết chúng.
3. **Ảnh giấy tờ không được lưu:** ảnh và giá trị đọc từ ảnh chỉ nằm trong bộ nhớ suốt một lượt gọi và trong trình duyệt của người dân; khung khoanh vùng vẽ từ toạ độ của dòng chữ nên không thể chỉ sai chỗ ([ADR 0023](docs/adr/0023-ocr-khoanh-vung.md)).
4. **Bốn mắt:** không ai tự soạn rồi tự duyệt câu trả lời hay quy tắc; máy chủ và cơ sở dữ liệu cùng chặn, mọi lần duyệt ghi vào sổ chỉ thêm ([ADR 0027](docs/adr/0027-vong-tra-loi-flowable.md), [ADR 0028](docs/adr/0028-tri-thuc-json-ld.md)).
5. **Thủ tục và quy tắc mới không cần lập trình:** Xưởng soạn thông tin thủ tục, giấy tờ, các bước và quy tắc có đoạn trích nguyên văn; thử hoàn cảnh ngay tại chỗ; duyệt xong là có ngay trong danh mục, trang thủ tục, URI và câu trả lời của trợ lý.

**3. Có dễ triển khai không?** Một lệnh cài (`./scripts/init-env.sh && docker compose up -d`), mô hình AI chạy cục bộ khi không đặt `ANTHROPIC_API_KEY` hoặc đặt `LLM_PROVIDER=ollama` và `PAPER_PROVIDER=local` (không gửi câu hỏi của người dân ra ngoài; có khoá thì mặc định dùng Claude, [ADR 0034](docs/adr/0034-claude-mac-dinh.md)), đã cài sạch và chạy thử trên `linux/amd64`; mọi image đều có bản `linux/arm64` nhưng chưa chạy thử cả stack trên máy arm64 (xem danh sách kiểm tra trong [ADR 0011](docs/adr/0011-arm64-va-mo-hinh.md)); riêng dịch vụ `ocr` đã được dựng và đo trên GX10 (ARM64, [ADR 0023](docs/adr/0023-ocr-khoanh-vung.md)). Dữ liệu địa giới, điều luật và thủ tục nằm trong kho mã dưới dạng tệp có nguồn, nạp lại được. Lý do bỏ nộp hồ sơ và ký số, và hạ tầng Tầng 1 làm gì ở luồng mới: [ADR 0025](docs/adr/0025-luong-moi.md).

### Ba chủ đề OLP trong một chuỗi

| Kỳ OLP | Công nghệ | Ở đâu trong hệ thống |
|---|---|---|
| 2023 | LLM + RAG | Trợ lý hỏi đáp (`app/server/assistant.js`, `rag.js`): pgvector, embedding `bge-m3`, LLM `qwen3:4b-instruct` qua Ollama, trích dẫn bắt buộc ([ADR 0009](docs/adr/0009-rag-trich-dan.md)); truy xuất đi theo liên kết JSON-LD một bước và dùng cả mục tri thức đã duyệt ([ADR 0029](docs/adr/0029-rag-theo-lien-ket.md)) |
| 2024 | Low-code | Xưởng thủ tục và quy tắc (`/thiet-ke`, `app/server/designer.js`, `rules.js`): giấy tờ, các bước, trường tờ khai, căn cứ chọn từ kho điều luật, quy tắc "nếu, thì" có đoạn trích nguyên văn; đọc tờ khai từ tài liệu bằng AI; mọi thay đổi qua Lãnh đạo Sở duyệt ([ADR 0010](docs/adr/0010-thiet-ke-thu-tuc.md), [ADR 0018](docs/adr/0018-doc-tai-lieu.md)) |
| 2025 | Dữ liệu mở liên kết | Địa giới, thủ tục, điều luật và mục tri thức có URI ổn định `/id/legacy-area/<mã>` (phường cũ), `/id/area/<mã>`, `/id/service/<mã>`, `/id/law/<số hiệu>/dieu-<n>`, `/id/hoi-dap/KT-<số>` (HTML hoặc JSON-LD theo `Accept`), từ vựng schema.org + Dublin Core, tải cả đồ thị tại `/id/graph.jsonld`, trang đồ thị `/do-thi` ([ADR 0008](docs/adr/0008-json-ld.md), [ADR 0028](docs/adr/0028-tri-thuc-json-ld.md)) |

### Nguồn

Dữ liệu (chi tiết, cách sinh lại và các điểm cần xác minh: [app/data/README.md](app/data/README.md)):

| Dữ liệu | Nguồn | Giấy phép |
|---|---|---|
| Ánh xạ phường, xã cũ → mới (`app/data/areas-hcm.csv`, `areas-dong-nai.csv`, `areas-vn-names.csv`) | [tranngocminhhieu/vietnamadminunits](https://github.com/tranngocminhhieu/vietnamadminunits), tệp `convert_legacy_2025_with_location_and_default_ward.csv`, commit `7fac8c4` | MIT (`LICENSES/MIT.txt`) |
| Điều luật (`app/data/laws/*.json`): Luật Hộ tịch 2014, Luật Hộ tịch 2026 (03/2026/QH16, đủ 30 điều, hiệu lực 01/3/2027), Luật Hôn nhân và gia đình 2014, NĐ 123/2015, NĐ 23/2015, NĐ 104/2022, NĐ 120/2025, TT 04/2020/TT-BTP, TT 226/2016/TT-BTC, TT 281/2016/TT-BTC, TT 85/2019/TT-BTC, NQ 18/2026/NQ-HĐND TP.HCM | Chép nguyên văn từ Công báo, vanban.chinhphu.vn, văn bản hợp nhất của Bộ Tư pháp và trang HĐND TP.HCM (`sourceUrl` trong từng tệp; kiểm tra hiệu lực 04/11/2026, riêng Luật Hộ tịch 2026, TT 281/2016 và TT 85/2019 là 10/11/2026 và lấy từ Công báo). Không dùng các bộ dữ liệu Hugging Face nêu trong đặc tả. TT 226/2016 lấy chữ từ Lawgical.vn (nguồn thứ cấp) vì bản PDF chính thức là bản quét | Văn bản quy phạm pháp luật không thuộc đối tượng bảo hộ quyền tác giả; tệp JSON theo Apache-2.0 |
| Bốn thủ tục (`app/data/services/*.jsonld`): 1.001193 khai sinh, 1.004873 xác nhận tình trạng hôn nhân, 1.000894 kết hôn, 2.000815 chứng thực bản sao; mỗi thủ tục có các bước người dân thấy (`x:steps`) viết tay | Trang thủ tục trên Cổng Dịch vụ công quốc gia (vpcp.dichvucong.gov.vn, `dcterms:source` trong từng tệp, đọc 04/11/2026) | Thông tin công khai; tệp theo Apache-2.0 |
| Thủ tục 2.000635 (chỉ có ảnh chụp `app/data/snapshots/services/2.000635.jsonld`) | Giá trị lấy từ văn bản đã đọc (TT 281/2016, Luật Hộ tịch 2014, QĐ 85/QĐ-BTP) và trang thủ tục trên Cổng cũ (`dcterms:source`), đọc 10/11/2026; mỗi Cổng chỉ đọc một trang của thủ tục này, không có công cụ quét | Thông tin công khai; tệp theo Apache-2.0 |
| Quy tắc hoàn cảnh của 1.004873 (`app/data/rules/1.004873.json`), danh mục loại giấy (`app/data/doc-types.json`) và mẫu tờ khai (`app/data/forms/1.004873.json`) | Do nhóm viết; mỗi quy tắc dẫn một điều luật trong `laws/` và đoạn trích là đoạn con nguyên văn của điều đó (có test kiểm) | Apache-2.0 |
| Giấy mẫu để đánh giá OCR và kiểm thử (`app/data/sample-papers/`) | Do nhóm dựng bằng `scripts/build-sample-papers.mjs`: chữ "MẪU", tên và số bịa, không mô phỏng chi tiết bảo an, không dùng giấy tờ thật của ai | Apache-2.0 (khai báo trong `REUSE.toml`) |
| Bảng đối chiếu Luật Hộ tịch 2014 → 2026 (`app/data/crosswalk/`) | Làm tay từ hai luật trong `laws/`; mỗi đoạn trích kiểm bằng test là đoạn con nguyên văn | Apache-2.0 |
| Quy trình nội bộ TP.HCM (`app/data/qtnb/hcm-3424.json`) và bảng so sánh các tỉnh cho 2.000635 (`app/data/qtnb/2.000635-cac-tinh.json`) | QĐ 3424/QĐ-UBND ngày 25/12/2025 của UBND TP.HCM, tệp đính kèm trên vpub.hochiminhcity.gov.vn (Cổng yêu cầu ghi rõ nguồn khi phát hành lại); các quyết định của Hà Nội, Cao Bằng, Lạng Sơn, An Giang, Huế (đường dẫn và sha256 trong tệp), đọc 10/11/2026 | Văn bản hành chính; nguồn được ghi rõ, không có giấy phép riêng; tệp tổng hợp theo Apache-2.0 |
| Sổ bằng chứng (`app/data/evidence/evidence.json`) | Do nhóm viết: tài liệu đã đọc, khẳng định kèm đoạn trích và mức kiểm, danh sách cần xác minh | Apache-2.0 |

**Cần xác minh trước buổi demo (người có chuyên môn pháp lý):** văn bản sửa đổi ban hành sau các bản hợp nhất 01/2026 chưa rà soát hết (đối chiếu NĐ 123/2015 và NĐ 23/2015 trên vbpl.vn); thời hạn "không quá 23 ngày" khi phải xác minh của thủ tục xác nhận tình trạng hôn nhân không tìm được căn cứ nên không đưa vào; cách hiểu quy tắc "sau 15 giờ" (Luật Hộ tịch Điều 5 khoản 3) cho khai sinh và kết hôn; mức lệ phí khi nộp trực tuyến (NQ 18/2026 chỉ nói nộp trực tiếp và bưu chính). Luật Hộ tịch 03/2026/QH16 thay Luật 60/2014/QH13 từ 01/3/2027, khi đó phải thay toàn bộ căn cứ hộ tịch. Danh sách đầy đủ ở mục "Cần xác minh" của [app/data/README.md](app/data/README.md). Các câu hỏi về thủ tục 2.000635 và Luật Hộ tịch 2026 (phí hay lệ phí và diện miễn, cơ quan thực hiện, nghị định hướng dẫn chưa ban hành, QĐ 163/QĐ-BTP chưa lấy được toàn văn, quy trình Đồng Nai) nằm ở [docs/du-lieu-can-xac-minh.md](docs/du-lieu-can-xac-minh.md), để mang đi hỏi Sở Tư pháp hay cán bộ hộ tịch phường.

**Dữ liệu minh hoạ.** Mọi lệ phí, thời hạn, giá trị sử dụng và đoạn trích trong hệ thống lấy từ `app/data/services/*.jsonld` và `app/data/laws/*.json`. Câu hỏi "[Minh hoạ]", lịch sử sử dụng 30 ngày và người dùng thử do `./scripts/seed-demo.py` tạo ra chỉ để trình diễn bảng điều hành và vòng trả lời: đó là **dữ liệu minh hoạ, không phải số liệu thật** về người dân hỏi gì. Các mục tri thức minh hoạ có câu trả lời là đoạn trích nguyên văn từ dữ liệu trên, nên nội dung pháp lý là thật nhưng người hỏi và thời điểm thì không.

Phạm vi và quyết định thiết kế: [docs/design/2026-11-13-luong-moi-design.md](docs/design/2026-11-13-luong-moi-design.md) (luồng hiện tại) và [docs/design/2026-11-04-mot-cua-phuong-xa-design.md](docs/design/2026-11-04-mot-cua-phuong-xa-design.md) (bản đầu, phần nộp hồ sơ nay đã bị bỏ).

## Kiến trúc Tầng 1

| Dịch vụ lõi | Thành phần | Giấy phép | Việc ở luồng mới |
|---|---|---|---|
| Định danh, SSO | Keycloak 26 | Apache-2.0 | Hai vai Sở (`chuyen-vien-so`, `lanh-dao-so`) và vai `mcp-khach`; người dân không có tài khoản |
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
| `/mcp` | Máy chủ MCP, chỉ khi bật `compose.mcp.yml` (xem "Tích hợp AI qua MCP") |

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
- **Phiếu chuẩn bị** (`/phieu`): máy chủ tính từ thủ tục, phường, các sự kiện hoàn cảnh đã trả lời và giấy đã xác nhận. Mỗi dòng có tên ngắn của giấy và là "đã có" (kèm nguồn: "ảnh N", "Tải từ phiếu này" hoặc "Bạn tự đánh dấu"), "chưa có" hoặc "có thể cần" (kèm điều kiện); người dân bấm "Tôi có sẵn" cho giấy mình đã có mà không chụp, và "Bỏ đánh dấu" để lấy lại. Đầu phiếu là lưu ý của thủ tục và khối "Việc tiếp theo": một câu và một nút chính theo bước hiện tại (chụp lại giấy khi có cảnh báo, chụp hoặc "Tôi có sẵn", tải tờ khai, nộp trên Cổng Dịch vụ công). Giấy đã xác nhận được so với nhau và với tờ khai; chỗ lệch họ tên hay ngày sinh, ô tờ khai còn trống hay giấy sai dạng hiện thành cảnh báo "Cần xem lại". Lệ phí, thời hạn, nơi nộp, giá trị sử dụng đều kèm trích dẫn. **Một phiếu một mã** `PCB-XXXX-XX` (kèm mã QR): thêm giấy, đổi câu trả lời, tích tay hay tải tờ khai đều cập nhật đúng phiếu đó (`PATCH /public/checklists/:mã`), mã không đổi. Phiếu lưu ở máy chủ để mở lại bằng mã hoặc QR, **không** chứa họ tên, số giấy tờ hay giá trị đọc từ ảnh (cảnh báo chỉ ghi loại lỗi, ô và loại giấy, không ghi giá trị), và bị xoá sau `CHECKLIST_TTL_DAYS` ngày kể từ lần cập nhật cuối; trang ghi "giữ đến" ngày nào. Khi máy chủ có SMTP (đặt `SMTP_HOST`, xem bảng cấu hình) trang có thêm nút "Gửi vào email" để gửi một thư tóm tắt phiếu và đường dẫn mở lại; địa chỉ chỉ dùng cho thư đó, không lưu, và không có SMTP thì trang ẩn mọi chữ về email. Tờ khai điền sẵn (bản nháp, xem "Hạn chế đã biết") sinh tại chỗ từ giá trị trình duyệt gửi lên (`POST /public/forms/:code/prefill`), trả về ngay, không lưu. Phiếu ghi rõ "chỉ để chuẩn bị, không thay hồ sơ nộp"; nút "Nộp trên Cổng Dịch vụ công" là nút phụ cho tới bước cuối, khi đủ giấy thì thành nút chính.
- **Hỏi cán bộ và theo dõi** (`/theo-doi`): `POST /public/questions` tạo câu hỏi kèm ngữ cảnh (thủ tục, phường, hoàn cảnh, lý do trợ lý không trả lời, `history`: các câu người dân đã gõ trước đó và mã loại giấy đã đưa), khởi động `vong-tra-loi` và trả mã `HD-XXXX-XXXX`. Người hỏi không cần tài khoản, không để lại số điện thoại. Trang theo dõi mở bằng mã: đầu trang là một câu nói ai đang giữ câu hỏi ("Sở đã nhận câu hỏi", "Sở đang chờ bạn trả lời", "Chuyên viên Sở đang soạn, dự kiến trả lời trước …", "Lãnh đạo Sở đang duyệt", "Đã có câu trả lời", "Sở đã đóng câu hỏi" kèm lý do), rồi tiến độ (bước "Làm rõ" chỉ có khi Sở đã hỏi lại người dân) và toàn bộ cuộc trao đổi với Sở. Khi chuyên viên cần làm rõ, người dân bấm một lựa chọn (lựa chọn của câu hỏi từ quy tắc được ghi thành dữ kiện của câu hỏi) hoặc gõ câu trả lời ngay trên trang; "Viết thêm cho Sở" gửi thêm thông tin khi câu hỏi còn ở Sở; một câu hỏi nhận tối đa 30 tin của người dân, trừ câu trả lời khi Sở đang hỏi. Trang tự đọc lại mỗi 5 giây. Danh sách "Câu hỏi gần đây trên máy này" (tối đa 5 mã, chỉ mã và ngày, nằm trong trình duyệt) có nút "Xoá khỏi máy này". Khi máy chủ có SMTP, người dân có thể để lại email (mỗi IP tối đa 5 câu hỏi kèm email mỗi giờ) để được báo khi Sở hỏi thêm, nhắc khi sắp hết hạn chờ, khi có câu trả lời hoặc khi câu hỏi bị đóng; địa chỉ bị xoá khi câu hỏi đóng. Người dân không trả lời trong `CLARIFY_WAIT_LIMIT` thì câu hỏi về lại chuyên viên kèm dấu "Hết hạn chờ" và chuyên viên có thể đóng câu hỏi. Hạn trả lời là `ANSWER_DUE_DAYS` ngày lịch, dừng trong lúc Sở chờ người dân.
- **Vòng trả lời của Sở** (`/so/hang-viec`, `/so/duyet`): Chuyên viên Sở phân loại câu mới (gắn một mục tri thức có sẵn, gộp vào câu đang chờ, hoặc soạn mới), soạn có nháp AI và ba phép kiểm (căn cứ, con số, luật còn hiệu lực), hỏi thêm người dân khi cần, rồi trình; Lãnh đạo Sở duyệt (người duyệt phải khác người soạn) hoặc trả về kèm lý do. Khi duyệt, trong một giao dịch: lưu câu trả lời cho mọi câu hỏi gắn với nó, tạo mục tri thức `KT-NNNN` và ghi một dòng sổ.
- **Kho tri thức** (`/so/tri-thuc`): danh sách mục đang dùng, gắn cờ (điều luật trích sắp hết hiệu lực) và đã thay; mỗi mục có địa chỉ `/id/hoi-dap/KT-NNNN` và JSON-LD. Chuyên viên soạn bản cập nhật cho một mục; bản cập nhật đi qua `duyet-ban-thao` như bản thảo quy tắc và thủ tục.
- **Xưởng** (`/thiet-ke`): hai tab. "Thông tin thủ tục" sửa thông tin chung, nơi nộp, giấy tờ (kèm loại giấy), các bước người dân thấy, trường tờ khai, căn cứ; có Tra mã và Đọc từ tài liệu. "Quy tắc tính hồ sơ" soạn sự kiện hoàn cảnh và quy tắc "nếu, thì" kèm đoạn trích nguyên văn, có "AI đề xuất từ điều luật" (mỗi đề xuất vẫn qua máy kiểm) và ô "Thử hoàn cảnh" gọi đúng hàm tính phiếu của máy chủ. Mọi thay đổi bấm "Trình duyệt" để vào hàng của Lãnh đạo Sở; thủ tục có ngày hiệu lực và chỉ thành bản đang dùng khi tới ngày.
- **Điều hành** (`/so/dieu-hanh`): số câu hỏi theo ngày, tỉ lệ trả lời ngay so với không có căn cứ, câu đang chờ và quá hạn, phiếu đã lập, thủ tục và phường được hỏi nhiều nhất, thủ tục chưa có quy tắc, bảng tác động khi luật đổi, và nút **Đối soát** sổ (chỉ Lãnh đạo Sở).

Kiến trúc đầy đủ, luồng token và hai kịch bản từ đầu đến cuối: [docs/architecture.md](docs/architecture.md). Hướng dẫn cho từng vai: [Chuyên viên Sở](docs/guides/chuyen-vien-so.md), [Lãnh đạo Sở](docs/guides/lanh-dao-so.md).

## Đọc từ tài liệu

Chuyên viên không phải gõ lại một tờ khai đã có trên giấy: tải lên tệp PDF (có lớp chữ) hoặc Word `.docx`, tối đa 10 MB và 50 trang, AI đọc ra các trường tờ khai, và chuyên viên đối chiếu từng mục với chữ gốc trước khi áp dụng. Chưa có gì vào bản nháp cho tới khi một người xác nhận. Tệp gốc được lưu vào SeaweedFS (`nguon/<sha256>.<pdf|docx>`) để mở lại đối chiếu.

1. Đăng nhập `chuyenvien.an` (vai Chuyên viên; `lanhdao.so` chỉ xem, không có nút này), mở **Xưởng** (`/thiet-ke`), mở một thủ tục. Ở ô **Mẫu tờ khai** có nút **Đọc từ tài liệu**; bấm nút đó.
2. Kéo tệp vào hoặc bấm **Chọn tệp**, rồi bấm **Đọc tờ khai**. Chưa có tài liệu thì dùng liên kết **Tải tài liệu mẫu: tờ khai** ở cuối màn hình; tệp mẫu cũng nằm ở `app/web/public/mau/`.
3. Chữ gốc hiện bên trái theo trang, các thẻ AI đọc hiện bên phải ngay khi đến. Chọn một thẻ thì đoạn gốc tương ứng sáng lên; mỗi thẻ ghi mức khớp (khớp nguyên văn, ghép từ nhiều dòng, không thấy trong văn bản) và các cờ cần xem.
4. Với từng thẻ bấm **Xác nhận**, **Sửa** hoặc **Bỏ** (**Hoàn tác** để lấy lại). Thẻ có cờ phải được xác nhận bằng chính nút của nó.
5. Bấm **Áp dụng N trường vào bản nháp**. Nút chỉ bật khi mọi mục đã xác nhận; máy chủ kiểm lại một lần nữa trước khi trả kết quả.

Cấu hình ở mục "Cấu hình" bên dưới; kiến trúc: [docs/architecture.md](docs/architecture.md#đọc-tài-liệu). Đo độ đúng bằng mô hình thật, ví dụ sau khi đổi `READER_MODEL`: `./scripts/eval-reader.sh qwen3-4b` (nhãn chỉ gồm chữ thường, số và dấu gạch ngang; `ENV_FILE=.env.hcm` để dùng tệp môi trường khác `.env`; kết quả ghi vào `app/eval/results/`).

**Số đo** ([ADR 0018](docs/adr/0018-doc-tai-lieu.md), 9 văn bản mẫu, mỗi văn bản đọc 3 lần, `num_ctx` 8192; lúc đo, trình đọc còn đọc cả quy trình, phần quy trình nay đã bỏ): `qwen3:4b-instruct` trên GPU RTX 5060 Ti đọc đúng 114/117 trường tờ khai khi chấm nới, không mục sai nào thiếu cờ, trung vị 4,6 giây mỗi văn bản và 1 giây tới thẻ đầu tiên. Đó là mô hình đã kiểm và là mặc định. `qwen3:8b` (đo trên `gx10`, máy khác) dùng được nhưng chậm hơn, trung vị 12,6 giây mỗi văn bản, và cả 3 lần đọc tờ khai khai sinh mẫu đều bỏ trường "Quốc tịch" của người được khai sinh, nên chưa đạt cổng; chỉ dùng khi đã tự đo bằng `eval-reader.sh`. Chưa đo lại ở luồng mới.

## Nguồn dữ liệu và chốt chặn hiệu lực

Trang **`/nguon`** (mục «Nguồn» trong «Dữ liệu mở» ở thanh trên, công khai, không cần đăng nhập) trả lời câu hỏi «con số này lấy ở đâu» trong một lần bấm. Dải chữ ở đầu trang nói thẳng: **«Chưa có người có chuyên môn pháp lý rà dữ liệu này.»** Trang có bốn phần:

- **Bằng chứng:** từng khẳng định về thủ tục 2.000635 và về Luật Hộ tịch 2026 kèm đoạn trích nguyên văn, đường dẫn tới văn bản, và một chip mức kiểm: *khớp văn bản gốc*, *các nguồn lệch nhau* hoặc *chưa đối chiếu được*. Không có mức nào gọi là «đã thẩm định».
- **Đối chiếu Luật 2014 → 2026:** 26 hàng, mỗi hàng là điều cũ, điều mới, loại thay đổi và độ tin cậy.
- **Quy trình nội bộ:** các bước và số giờ của 2.000635 ở TP.HCM, Hà Nội, Cao Bằng, Lạng Sơn, An Giang, Huế (Đồng Nai: không tìm thấy văn bản), và 55 quy trình của TP.HCM theo QĐ 3424/QĐ-UBND.
- **Cần xác minh:** những điểm chỉ người có chuyên môn kết luận được ([docs/du-lieu-can-xac-minh.md](docs/du-lieu-can-xac-minh.md)).

Dữ liệu trang đọc từ `GET /public/evidence`; máy chủ nạp và kiểm các tệp `app/data/evidence/`, `crosswalk/` và `qtnb/` một lần lúc khởi động, tệp sai hình dạng thì không khởi động. Nguồn, sha256 và cách sinh lại: [app/data/README.md](app/data/README.md).

**Chốt chặn hiệu lực.** Luật Hộ tịch 03/2026/QH16 đã nằm trong kho điều luật nhưng chỉ có hiệu lực từ 01/3/2027, nên hôm nay hệ thống không dùng nó: trợ lý không truy xuất và không trích điều của luật chưa hiệu lực, bộ chọn căn cứ của Xưởng không liệt kê nó, và một căn cứ thuộc luật đó có trạng thái «chưa có hiệu lực». Luật có thêm ngày cuối còn hiệu lực (`effectiveTo` trong tệp luật, cột `effective_to`): sau ngày đó luật bị xử lý như luật chưa hiệu lực, và căn cứ mang trạng thái «hết hiệu lực» (Luật Hộ tịch 60/2014/QH13 hết hiệu lực sau 28/02/2027). Ngày dùng để so là ngày hôm nay theo giờ Việt Nam lấy từ đồng hồ máy chủ, hoặc ngày chọn ở ô «Xem như ngày» (mục «Luật theo thời gian» bên dưới). Mục tri thức trích một điều luật sắp hết hiệu lực được gắn cờ, và từ ngày đó trợ lý không trích mục ấy nữa ([ADR 0028](docs/adr/0028-tri-thuc-json-ld.md)). Thiết kế: [docs/design/2026-11-10-du-lieu-phap-ly-design.md](docs/design/2026-11-10-du-lieu-phap-ly-design.md).

## Luật theo thời gian

Luật đổi một lần thì cả nước phải cập nhật. Phần này cho thấy hệ thống trả lời theo ngày hiệu lực của luật. Thiết kế và các quyết định D1 đến D19: [docs/design/2026-11-10-luat-theo-thoi-gian-design.md](docs/design/2026-11-10-luat-theo-thoi-gian-design.md) (bản thiết kế còn nói đến trang Cập nhật luật và phát hành lên Nguồn quốc gia; hai phần đó đã bị bỏ, [ADR 0025](docs/adr/0025-luong-moi.md)).

**Khoảng hiệu lực.** Mỗi luật có ngày bắt đầu (`effectiveFrom`) và có thể có ngày cuối còn hiệu lực (`effectiveTo`, tính cả ngày đó). Luật Hộ tịch 60/2014/QH13 hết hiệu lực sau 28/02/2027 (Luật 03/2026/QH16 Điều 29 khoản 2). Trước 01/3/2027 trợ lý trích luật 2014 và không trích luật 2026; từ 01/3/2027 thì ngược lại. Luật khác chưa có ngày cuối thì để trống, không đoán.

**Xem như ngày.** Ô «Xem như ngày» ở đầu mọi trang cho chọn một ngày từ 01/01/2020 đến 31/12/2040. Khi ngày khác hôm nay, một dải chữ «Đang xem như ngày dd/mm/yyyy» luôn hiện và nút «Về hôm nay» đưa về hiện tại. Ngày đó áp dụng cho trợ lý (`asOf` của `POST /public/ask`), bộ chọn căn cứ và trạng thái căn cứ của Xưởng, trang một điều luật (`/id/law/...`, hiện «Còn hiệu lực», «Chưa có hiệu lực, từ <ngày>» hay «Hết hiệu lực từ <ngày>») và phiên bản thủ tục (`api.service_versions`: thủ tục đã duyệt giữ một bản theo từng ngày hiệu lực, nên «Xem như ngày» trả lời theo đúng bản của ngày đó). Ngày chỉ đổi cách đọc, không ghi gì. Giá trị giữ trong `sessionStorage` của tab.

**Bảng tác động ở Điều hành.** Khi một luật sắp hết hiệu lực và có luật thay thế, ô «Luật thay đổi» của `/so/dieu-hanh` đếm ngược tới ngày hiệu lực và liệt kê thủ tục, quy tắc và mục tri thức bị ảnh hưởng, dựa trên bảng đối chiếu làm tay. Trong dữ liệu mẫu, `1.000894` và `1.001193` trích Luật Hộ tịch 2014, nên từ 01/3/2027 căn cứ của chúng mang trạng thái «hết hiệu lực»; đó là kịch bản trình diễn.

**Số đo AI ghép luật.** Độ đúng của việc AI ghép điều luật cũ sang điều luật mới được đo so với bảng đối chiếu làm tay (đáp án). Chức năng này không còn trên giao diện, nhưng `scripts/eval-law-mapping.mjs` vẫn in lại con số; script gọi mô hình qua `LLM_URL` (mặc định `http://ollama:11434/v1`, chỉ truy cập được trong mạng Docker) nên chạy trong container `app` khi stack đang chạy:

```bash
docker compose run --rm --no-deps -T -v "$PWD/scripts:/scripts:ro" -v "$PWD/app/server:/app/server:ro" app node /scripts/eval-law-mapping.mjs > app/eval/results/law-mapping.json
```

Đây là số đo, không phải cổng: điểm thấp vẫn thoát với mã 0. Trên bảng đối chiếu 26 hàng (6 điều cũ), bước chọn trước giữ đúng điều đáp án ở 5 trên 6 điều cũ. Số đo trên mô hình thật (đo ngày 2026-11-10, `qwen3:4b-instruct`, hai lần): 1/6 điều cũ ghép đúng (16,7%) và 3/6 (50%); sau khi đặt `temperature` 0 và `seed` cố định, hai lần đo liền nhau cho 2/6 và 2/6; với prompt mới, 3/6. Sáu điều là mẫu rất nhỏ: chênh một hai điều giữa các bước chưa đủ để nói cách nào tốt hơn hẳn. Máy kiểm chỉ bảo đảm mỗi đoạn trích là nguyên văn trong đúng điều luật, không bảo đảm ghép đúng nghĩa.

## Yêu cầu

- Docker 24+ và Docker Compose v2.24.4+, `linux/amd64` (đã kiểm); `linux/arm64` chưa chạy thử, xem ADR 0011
- Khoảng 12 GB RAM trống (dịch vụ nhận giọng nói `asr` dùng khoảng 200 MB, giới hạn 1 GB, đổi bằng `ASR_MEM_LIMIT`; dịch vụ đọc to `tts` dùng khoảng 1,9 GiB, giới hạn 3 GB, đổi bằng `TTS_MEM_LIMIT`; dịch vụ đọc giấy tờ `ocr` giới hạn 2 GB, đổi bằng `OCR_MEM_LIMIT`)
- GPU NVIDIA (khuyến nghị, từ 4 GB VRAM) và NVIDIA Container Toolkit. Không có GPU thì mô hình chạy bằng CPU, chậm hơn nhiều.
- `curl`, `jq` (chỉ cần cho các script kiểm tra và để chép lại ảnh chụp thủ tục quốc gia ở `app/data/snapshots/`, lệnh trong [app/data/README.md](app/data/README.md#ảnh-chụp-thủ-tục-quốc-gia-snapshotsservicesjsonld))

## Cài đặt và chạy

```bash
./scripts/init-env.sh      # sinh/bổ sung .env (mật khẩu ngẫu nhiên, tự bật GPU nếu Docker dùng được)
docker compose up -d       # dựng Tầng 1 + Tầng 2
./scripts/smoke.sh         # kiểm tra các dịch vụ lõi, hai quy trình Flowable và các quy tắc chặn của cổng
./scripts/test-sql.sh      # chạy app/sql/tests/*.sql trong container postgres
./scripts/e2e.sh           # chạy trọn hai kịch bản qua API của ứng dụng (cần mô hình AI và ocr)
cd app && npm ci && npm test
```

Lần chạy đầu cần tải image và hai mô hình (`qwen3:4b-instruct`, `bge-m3`, tổng khoảng 4 GB); build ảnh `asr` tải thêm mô hình Gipformer (khoảng 73 MB), build ảnh `tts` tải ba bộ mô hình VieNeu-TTS và codec (khoảng 0,8 GB), build ảnh `ocr` tải thêm Tesseract và dữ liệu tiếng Việt từ kho Debian; các gói Python của ba ảnh đều kiểm hash; Flowable khởi động khoảng 1 phút và ứng dụng triển khai hai quy trình vào đó khi nó sẵn sàng; lần đầu ứng dụng còn tính embedding cho toàn bộ điều luật, địa giới và thủ tục.
Chỉ chạy Tầng 1: `docker compose -f docker-compose.yml up -d`.
Tắt nhận giọng nói và đọc to (máy yếu, hoặc không cần micro và loa): thêm `:compose.no-voice.yml` vào cuối `COMPOSE_FILE` trong `.env`. Ứng dụng vẫn chạy, ô hỏi chỉ không có nút micro, câu trả lời không được đọc to.

Tắt dịch vụ đọc giấy tờ `ocr` (máy yếu): thêm `:compose.no-ocr.yml` vào cuối `COMPOSE_FILE` trong `.env`. Ứng dụng vẫn chạy, `GET /public/status` báo `ocr` là `off` (không bật) thay vì `down` (ngừng). Bật lại: `docker compose --profile ocr up -d ocr`.
Máy đã có `.env` từ trước: chạy lại `./scripts/init-env.sh` một lần trước `docker compose up -d`. Lệnh chỉ thêm biến còn thiếu (như `OPENBAO_SEAL_KEY`, `BAO_APP_ROLE_ID`) và giữ nguyên mọi giá trị bạn đã có.
Máy cài trước khi có MCP: khi bật `compose.mcp.yml`, sau `docker compose up -d` chạy `./scripts/upgrade-mcp.sh` (thêm client `vnegov-guest` vào Keycloak, `guest_client_secret` vào OpenBao và các đối tượng MCP, giữ nguyên người dùng; chạy lại bao nhiêu lần cũng được). `scripts/deploy-prod.sh` tự chạy `init-env.sh`, rồi chạy script này khi MCP bật.
Máy đã cài bản trước luồng mới (nộp hồ sơ, ba vai ở phường): không có migration. Realm Keycloak và dữ liệu khởi tạo chỉ được nạp khi volume còn trống, nên hai vai `chuyen-vien-so`, `lanh-dao-so` và ba tài khoản thử mới không tự xuất hiện; xoá volume như dưới đây rồi chạy lại `docker compose up -d`. Hồ sơ, giấy đã cấp và gói thủ tục của bản cũ không được hỗ trợ và mất theo volume.

| Địa chỉ | Dùng để |
|---|---|
| http://localhost:8000 | Ứng dụng: trang chủ (ô hỏi, phiếu xem trước, thủ tục có sẵn), hỏi đáp (`/hoi-dap`), thủ tục (`/thu-tuc`), phiếu (`/phieu`), theo dõi câu hỏi (`/theo-doi`), khu Sở (`/so/...`, `/thiet-ke`, `/truy-cap-mcp`), đồ thị (`/do-thi`) |
| http://localhost:8000/id/graph.jsonld | Toàn bộ đồ thị dữ liệu liên kết TP.HCM, gồm cả mục tri thức |
| http://localhost:9080 | Cổng API |
| http://localhost:8080 | Keycloak: trang đăng nhập; trang quản trị dùng user `admin`, mật khẩu `KEYCLOAK_ADMIN_PASSWORD` trong `.env` |

Các script đọc `APP_PORT`, `KEYCLOAK_PORT`, `GATEWAY_PORT` từ `.env` và mặc định là 8000, 8080, 9080. Khi ứng dụng được công bố ở cổng khác, đặt các biến đó trong `.env` hoặc dùng tệp khác: `ENV_FILE=.env.hcm ./scripts/e2e.sh` (cùng cách với `smoke.sh` và `test-sql.sh`). Chạy `e2e.sh` hai lần trong một phút sẽ chạm giới hạn 10 câu mỗi phút của `/public/ask`.

Phát triển giao diện: `cd app && npm install && npm run dev` (http://localhost:5173, gọi API qua BFF đang chạy ở :8000; đổi địa chỉ BFF bằng biến `BFF_URL`).

Dừng: `docker compose down`. Xóa dữ liệu nhưng giữ mô hình AI: `docker compose down && docker volume rm vnegov_pgdata vnegov_jwks vnegov_s3data`. Xóa sạch cả mô hình: `docker compose down -v`.

### Tài khoản thử

Mật khẩu của mọi tài khoản thử là giá trị `DEMO_USER_PASSWORD` trong `.env` (do `scripts/init-env.sh` sinh ngẫu nhiên); tài khoản khai báo trong `platform/keycloak/realm-vnegov.json`. Trang đăng nhập của Keycloak liệt kê các tài khoản đó theo vai (theme ở `platform/keycloak/theme/`): bấm vào một tài khoản để điền sẵn tên đăng nhập, mật khẩu tự nhập. Trang không in mật khẩu.

| User | Vai trò |
|---|---|
| `chuyenvien.an` (Phạm Quốc An), `chuyenvien.binh` (Lê Thu Bình) | Chuyên viên Sở (`chuyen-vien-so`): phân loại và soạn trả lời, soạn quy tắc và thủ tục trong Xưởng, soạn bản cập nhật tri thức |
| `lanhdao.so` (Đặng Hồng Nhung) | Lãnh đạo Sở (`lanh-dao-so`): duyệt hoặc trả về, đối soát sổ, điều hành, truy cập AI; xem Xưởng, không ghi |

Hỏi đáp, đọc giấy, phiếu, theo dõi câu hỏi, danh mục và trang dữ liệu liên kết không cần đăng nhập. Có hai Chuyên viên và một Lãnh đạo để demo bốn mắt: người duyệt phải khác người soạn.

### Chế độ chữ lớn

Bấm **Chữ lớn** trên thanh đầu trang (có ở trang `/`, Hỏi đáp, Thủ tục, Phiếu chuẩn bị và Theo dõi câu hỏi), hoặc mở địa chỉ có `?chu-lon=1` (ví dụ cho mã QR riêng). Mã QR cũ trỏ `/?cao-tuoi=1` vẫn dùng được: `/?chu-lon=…` và `/?cao-tuoi=…` đều được chuyển sang `/hoi-dap` giữ nguyên tham số, và khi chế độ đang bật thì trang `/` tự mở Hỏi đáp. Giao diện chuyển sang từng bước: chữ 20px, tiêu đề 34px, nút và thanh điều hướng cao 64px, mỗi màn hình một việc, micro lớn ở giữa. Hỏi đáp có các màn hình hỏi, đang tìm, chọn (khi trợ lý hỏi lại, kèm ô «Hoặc gõ câu trả lời»), trả lời (cả câu trả lời trên một màn: câu trả lời và chip căn cứ, dòng số liệu, các nhóm thu gọn, nút chính «Lập phiếu chuẩn bị»), lời chào kèm câu hỏi gợi ý, hỏi cán bộ khi chưa có căn cứ (kèm đoạn tham khảo có nhãn và câu hỏi gợi ý) và "Gọi cán bộ hỗ trợ" (nói câu hỏi rồi gửi cho Sở). Phiếu chuẩn bị mở bằng màn «Việc tiếp theo», rồi cho từng giấy một màn (có «Tôi có sẵn») và một màn cuối có mã, ngày giữ đến, «Gửi phiếu vào email» (khi có SMTP); chế độ này không có «In phiếu», muốn in thì dùng trang phiếu thường. Theo dõi câu hỏi cho từng việc một màn. Câu trả lời tự đọc to theo mặc định "Luôn luôn" (đổi được). Lựa chọn nhớ theo máy; bấm lại **Chữ lớn** (hoặc mở `?chu-lon=0`) để tắt. Chế độ này không đổi các trang của Sở.

### Dữ liệu minh hoạ

Để bảng điều hành, hàng việc và kho tri thức có gì để xem, chạy `./scripts/seed-demo.py` sau khi stack đã lên (cần `python3`; `ENV_FILE=.env.hcm` cho stack khác). Script dùng đúng API mà trình duyệt dùng, qua hai tài khoản `chuyenvien.an` và `lanhdao.so`: tạo 12 câu hỏi "[Minh hoạ]" rồi đưa chúng tới mọi trạng thái (có câu quá hạn, câu chờ người dân, câu bị trả về), 6 mục tri thức đã qua nháp và duyệt bốn mắt, một bản thảo quy tắc đang chờ duyệt, và 30 ngày số liệu sử dụng (chỉ đếm, không có nội dung). **Đây là dữ liệu minh hoạ**, không phải câu hỏi hay số liệu thật. Lưu ý:

- Cổng công khai giới hạn 5 câu hỏi mỗi phút mỗi địa chỉ, nên script chờ `SEED_ASK_GAP` giây (mặc định 13) giữa hai câu và chờ thử lại khi nhận HTTP 429; cả lần chạy mất vài phút.
- Stack đã có câu hỏi hoặc mục tri thức thì script không làm gì; đặt `SEED_FORCE=1` để thêm vào. **Nếu một lần chạy dừng giữa chừng** (lỗi mạng, Keycloak chưa sẵn sàng), chạy lại với `SEED_FORCE=1` sẽ thêm mới toàn bộ mà không bỏ qua phần đã làm, nên câu hỏi minh hoạ bị trùng; muốn sạch thì dựng lại cơ sở dữ liệu rồi chạy một lần.
- Duyệt cần điều luật được trích còn hiệu lực, và hai mục trích Luật Hộ tịch 2014 chỉ được «Gắn cờ» ở Kho tri thức khi luật đó còn dưới 120 ngày: chạy script trước 28/02/2027.

## Tích hợp AI qua MCP

Một đơn vị bên ngoài cắm trợ lý AI của họ (Claude, ChatGPT) vào VNeGov qua giao thức MCP: năm công cụ chỉ đọc (tra phường, tìm thủ tục, xem thủ tục, đọc điều luật, hỏi trợ lý), mỗi kết quả kèm địa chỉ nguồn `/id/…`. Không có công cụ ghi, không trả hồ sơ hay dữ liệu cá nhân. Lãnh đạo Sở cấp và thu hồi quyền theo từng tài khoản ở trang **Truy cập AI** (`/truy-cap-mcp`); thu hồi có hiệu lực trong vài giây. MCP **tắt theo mặc định**: bật bằng cách thêm `:compose.mcp.yml` vào `COMPOSE_FILE` trong `.env`, rồi chạy `./scripts/init-env.sh`, `docker compose up -d` và `./scripts/upgrade-mcp.sh`; tắt bằng cách bỏ tệp đó khỏi `COMPOSE_FILE` rồi chạy `docker compose up -d --remove-orphans`. Các bước đầy đủ, biến cấu hình, cách thêm connector trong Claude và những gì chưa kiểm: [docs/guides/mcp-ket-noi.md](docs/guides/mcp-ket-noi.md); quyết định: [ADR 0021](docs/adr/0021-mcp-cam-rut.md). Kiểm trọn luồng (stack riêng, không cần mô hình AI): `./scripts/e2e-mcp.sh`.

## Kịch bản demo

Xem [docs/demo/kich-ban-luong-moi.md](docs/demo/kich-ban-luong-moi.md): hai kịch bản. (1) Người dân ở phường Bến Nghé cũ hỏi xin giấy xác nhận tình trạng hôn nhân, được hỏi lại hoàn cảnh, chụp quyết định ly hôn mẫu, nhận phiếu chuẩn bị kèm tờ khai điền sẵn. (2) Người dân hỏi một câu trợ lý không có căn cứ, Chuyên viên Sở soạn, Lãnh đạo Sở duyệt, người dân mở mã thấy câu trả lời, hỏi lại cùng câu thì được trả lời ngay từ mục tri thức; cuối cùng là bảng điều hành.

### Bốn kịch bản ảnh giấy tờ trong khung hỏi đáp

Mở `/hoi-dap`, bấm «Tải giấy tờ» và chọn các giấy mẫu (giấy giả do nhóm tự dựng, chữ «MẪU» chéo, tên và số bịa) trong `app/data/sample-papers/`. Khi chưa có khoá Anthropic, đường `local` (Tesseract và Ollama) chạy được kịch bản 2 và 3, nhưng lần thử ngày 16/11/2026 kịch bản 2 còn kèm cảnh báo sai dạng vì mô hình chữ chép cả nhãn của dòng vào giá trị (ví dụ «Ngày sinh: 14/03/1985»); kịch bản 1 cần `PAPER_PROVIDER=anthropic` cùng `ANTHROPIC_API_KEY`, vì đường `local` chưa nhận ra tờ khai, và kịch bản 4 trên đường `local` chỉ báo không đọc được chữ. Chữ viết tay cũng chỉ đọc được trên đường `anthropic`:

1. **Tờ khai điền thiếu và sai dạng:** `to-khai-1.004873-thieu.png` (tờ khai in của thủ tục 1.004873, ô «Số định danh cá nhân» bỏ trống, ngày sinh `30/02/1990` không có thật). Trợ lý báo ô bắt buộc còn trống và ngày sai dạng. Chỉ đường `anthropic` đọc được tờ khai này; đường `local` chưa nhận ra tờ khai.
2. **Căn cước và giấy khai sinh lệch ngày sinh:** gửi cùng lúc `can-cuoc.png` (sinh `14/03/1985`) và `giay-khai-sinh-lech.png` (cùng họ tên, sinh `14/03/1986`). Trợ lý báo «Ngày sinh ghi khác nhau» và nêu hai giấy.
3. **Giấy ghi địa danh cũ:** `xac-nhan-cu-tru-dia-danh-cu.png` (nơi cư trú «Phường Bến Nghé, Quận 1»). Câu trả lời hiện nhãn «Phường Bến Nghé nay thuộc Phường Sài Gòn», lấy từ dữ liệu địa giới.
4. **Ảnh không phải giấy tờ:** `khong-phai-giay.png` (hình phong cảnh vẽ bằng CSS, không có chữ). Thẻ báo ảnh này không phải giấy tờ, kèm nút «Chụp lại». Đường `local` trả «chưa đọc được chữ trên giấy này» vì không có chữ; chỉ đường `anthropic` nhận ra bằng mắt rằng đó là phong cảnh.

Bản demo nên đặt `PAPER_PROVIDER=anthropic` và `ANTHROPIC_API_KEY` trong `.env` rồi chạy lại `docker compose up -d`: chữ viết tay và kịch bản 1, 4 chỉ đạt chất lượng trình diễn trên đường này, và ảnh khi đó được gửi tới Anthropic ở nước ngoài (xem mục «Cấu hình» và «Hạn chế đã biết»). Ảnh tờ khai viết tay `to-khai-1.004873-viet-tay.jpg` do nhóm tự in tờ khai, điền tay bằng tên và số giả rồi chụp; tệp này **chưa có** trong kho (đã giữ chỗ trong `expected.json` với `pending`), nhóm cần làm trước buổi demo.

## Đánh giá trợ lý

Bộ 40 câu hỏi có đáp án chuẩn viết từ dữ liệu đã tuyển chọn (phường thường, phường bị chia, tên trùng, địa danh Bình Dương / Bà Rịa - Vũng Tàu cũ, câu hỏi thủ tục, ngoài phạm vi, câu dụ bịa), chạy với truy xuất và LLM thật; bộ câu nay có thêm nhóm `knowledge` (câu phải trả lời bằng một mục tri thức). Chi tiết: [docs/danh-gia-tro-ly.md](docs/danh-gia-tro-ly.md); chạy lại: `scripts/eval-assistant.sh`.

| Chỉ số (04/11/2026, `qwen3:4b-instruct` + `bge-m3`) | Lần chạy đầu | Sau khi chỉnh |
|---|---|---|
| Số ca đạt | 29/40 | **35/40** |
| Đúng phường mới | 24/26 | 26/26 |
| Đúng thủ tục | 16/24 | 20/24 |
| Trích dẫn hợp lệ | 27/27 | 33/33 |
| Từ chối đúng (ngoài phạm vi, dụ bịa) | 5/6 | 6/6 |
| Chuyển cán bộ khi trả lời được | 3/24 | 0/24 |

**Đo lại sau luồng mới (13/11/2026, commit `fe3d87b`, stack sạch, GPU RTX 5060 Ti 16 GB):** 34/40 trên 40 ca cũ, 35/47 trên cả bộ mới (`app/eval/results/assistant-2026-11-13--final2.json`). Năm ca b05, p04, p05, p06, p08 vẫn sai như trước. Ca thứ sáu là w04: hỏi ba lần thì hai lần trả lời đúng, một lần hỏi lại loại giấy tờ, tức là mô hình cho kết quả không ổn định. Ba ca `knowledge` không đạt vì stack sạch chưa có mục tri thức nào. Ba ca `link` không đạt vì mô hình 4B không đi theo liên kết. Trích dẫn hợp lệ 36/36, từ chối đúng 6/6. Mỗi lần gọi LLM mất p50 2,29 s, p95 5,31 s. Chi tiết ở [docs/danh-gia-tro-ly.md](docs/danh-gia-tro-ly.md).

**Lưu ý:** bảng trên đo **trước luồng mới**. Prompt và các quy tắc kiểm tra được chỉnh trên chính 40 ca này (không có bộ đối chứng riêng), nên 35/40 lạc quan hơn so với câu hỏi mới. Năm ca còn sai đều đúng nội dung nhưng thiếu nguồn bắt buộc: bốn ca không trích thủ tục (b05, p04, p06, p08; ba ca trong số đó chỉ trích một Điều luật), còn p05 trích thủ tục nhưng trích Điều 17 Luật Hộ tịch thay vì Điều quy định giấy tờ kết hôn. Một lần chạy lại trên cùng mã cho đúng lại 35/40; hai mô hình OSI khác cho 23/40 (`granite4:micro`) và 16/40 (`phi4-mini`) ([ADR 0011](docs/adr/0011-arm64-va-mo-hinh.md)).

**Thời gian:** trên máy phát triển (GPU RTX 3050 Ti Laptop 4 GB), mỗi lần gọi LLM mất p50 13,3 s, p95 16,2 s. Với 30 câu hỏi cùng lúc (`scripts/load-ask.sh 30`), cả 30 đều có câu trả lời, không lỗi, nhưng **p95 là 184 s, chưa đạt mục tiêu 20 s**: GPU 4 GB trả lời từng câu một. Số đo này có trước hạn chờ 30 s của hàng đợi LLM; nay người chờ quá 30 s nhận "Hệ thống đang bận" thay vì chờ tiếp. Máy demo (ASUS Ascent GX10, GB10, 128 GB) chưa được đo cho luồng này; danh sách kiểm tra trên GX10 ở [ADR 0011](docs/adr/0011-arm64-va-mo-hinh.md).

## Cấu hình

| Tệp | Nội dung |
|---|---|
| `.env` | Mật khẩu và bí mật, sinh bởi `scripts/init-env.sh`, không đưa lên git; danh sách đầy đủ các biến và giá trị mặc định ở `.env.example`. `LLM_MODEL`, `EMBED_MODEL`, `LLM_URL` đổi mô hình hoặc dùng máy chủ tương thích OpenAI khác; `OLLAMA_NUM_PARALLEL` và `LLM_CONCURRENCY` (mặc định 1, luôn đặt bằng nhau); `LLM_MAX_WAIT_SECONDS` (mặc định 30) là số giây một câu hỏi được chờ LLM |
| `.env`: `LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_DAILY_CALLS` | Mặc định `anthropic` ([ADR 0034](docs/adr/0034-claude-mac-dinh.md)); cần `ANTHROPIC_API_KEY`, thiếu khoá thì chạy Ollama / `local`. Đặt `LLM_PROVIDER=ollama` / `PAPER_PROVIDER=local` để giữ mọi thứ trên máy của đơn vị ([ADR 0030](docs/adr/0030-claude-tuy-chon.md)). Có khoá thì trợ lý hỏi đáp (kể cả `hoi_tro_ly` qua MCP) và nháp AI của chuyên viên dùng Claude (`claude-haiku-5-5`). Câu hỏi và lịch sử được ẩn số định danh, số điện thoại, email trước khi gửi; đoạn căn cứ công khai gửi nguyên văn. Lỗi phía Anthropic hoặc quá `ANTHROPIC_DAILY_CALLS` lượt/ngày (mặc định `2000`, đặt lại lúc 0 giờ giờ Việt Nam) thì lượt đó dùng Ollama. Đối chiếu luật và gợi ý quy tắc luôn chạy trên Ollama; đọc giấy tờ theo `PAPER_PROVIDER` ở dòng dưới. Khoá để trống thì chạy như `ollama` và máy chủ cảnh báo một lần lúc khởi động. Khoá đặt trong shell (`export ANTHROPIC_API_KEY=…`) cũng được tính, vì Docker Compose lấy biến của shell trước `.env`. `GET /public/assistant` cho biết nhà cung cấp và mô hình đang dùng |
| `.env`: `PAPER_PROVIDER`, `PAPER_MAX_FILES` | Ai đọc ảnh giấy tờ người dân gửi vào khung hỏi đáp ([ADR 0031](docs/adr/0031-doc-giay-bang-mo-hinh-thi-giac.md)). Mặc định `anthropic` ([ADR 0034](docs/adr/0034-claude-mac-dinh.md)); cần `ANTHROPIC_API_KEY`, thiếu khoá thì chạy `local`. `anthropic` cùng khoá: ảnh được gửi nguyên vẹn tới Claude (`ANTHROPIC_MODEL`) ở nước ngoài để đọc, không lưu lại; bộ lọc `redact()` không áp được lên ảnh nên đơn vị đặt khoá tự chịu trách nhiệm. `PAPER_PROVIDER=local`: Tesseract và Ollama trên máy của đơn vị, ảnh không rời máy. Lỗi phía Anthropic hoặc quá `ANTHROPIC_DAILY_CALLS` (đếm chung với trợ lý) thì ảnh được đọc nội bộ. `PAPER_MAX_FILES` (mặc định `4`) là số tệp tối đa trong một lượt hỏi. `GET /public/assistant` trả thêm `paperCloud` và `paperMaxFiles` |
| `.env`: `ASR_THREADS`, `ASR_MEM_LIMIT` | Nhận giọng nói (Gipformer chạy bằng sherpa-onnx, [ADR 0016](docs/adr/0016-giong-noi-tai-cho.md)): số luồng CPU (`4`) và giới hạn bộ nhớ của container (`1g`) |
| `.env`: `ASR_URL`, `ASR_CONCURRENCY`, `VOICE_MAX_WAIT_SECONDS` | Địa chỉ dịch vụ nhận giọng nói (mặc định `http://asr:8080`, cùng API với `voice/asr/server.py`), số lượt nhận giọng chạy cùng lúc (`1`), và số giây một lượt được chờ tới lượt trước khi người dùng nhận "Hệ thống đang bận" (`30`). Hàng đợi này tách khỏi hàng LLM |
| `.env`: `TTS_MODEL`, `TTS_VOICE`, `TTS_THREADS`, `TTS_MEM_LIMIT` | Đọc to (VieNeu-TTS v3 chạy bằng onnxruntime, [ADR 0016](docs/adr/0016-giong-noi-tai-cho.md)): mô hình `turbo` (mặc định, 48 kHz) hoặc `nano` (nhẹ hơn, kém hơn), tên giọng (để trống thì dùng giọng mặc định của mô hình: "Adam bựa" cho `turbo`, "Adam" cho `nano`; tên không có trong mô hình thì dịch vụ không khởi động), số luồng CPU (`4`) và giới hạn bộ nhớ của container (`3g`) |
| `.env`: `TTS_URL`, `TTS_CONCURRENCY`, `TTS_VERIFY_MAX_WER`, `TTS_RETRIES` | Địa chỉ dịch vụ đọc to (mặc định `http://tts:8080`, cùng API với `voice/tts/server.py`), số câu đọc cùng lúc (`1`), tỉ lệ từ sai tối đa khi `asr` nghe lại câu vừa đọc (`0.15`) và số lần đọc lại một câu nghe không khớp (`2`). Hàng đợi này tách khỏi hàng LLM và hàng `asr` |
| `.env`: `OCR_THREADS`, `OCR_MEM_LIMIT`, `OCR_MAX_BYTES` | Đọc giấy tờ (dịch vụ `ocr`, chỉ nghe trong mạng Docker, Tesseract với dữ liệu tiếng Việt, [ADR 0023](docs/adr/0023-ocr-khoanh-vung.md)): số luồng CPU (`4`), giới hạn bộ nhớ của container (`2g`) và cỡ tệp lớn nhất được đọc (`10485760` byte, quá thì trả 413). Không có biến chọn bộ máy: chỉ còn Tesseract |
| `.env`: `OCR_URL`, `OCR_ENABLED` | Địa chỉ dịch vụ đọc giấy tờ (mặc định `http://ocr:8000`, cùng API với `ocr/server.py`); `compose.no-ocr.yml` đặt `OCR_ENABLED=false` để `GET /public/status` báo `off` (không bật) thay vì `down` (ngừng) |
| `.env`: `PAPER_MAX_BYTES`, `PAPER_MAX_PAGES` | Đọc giấy tờ của người dân (`POST /public/papers/read`, không lưu gì): cỡ tệp lớn nhất nhận vào (`10485760` byte, quá thì trả 413; giữ không lớn hơn `OCR_MAX_BYTES`) và số trang đọc tối đa từ một tệp (`2`, nhiều hơn thì trả 413) |
| `.env`: `CHECKLIST_TTL_DAYS` | Số ngày giữ phiếu chuẩn bị đã lưu (mã `PCB-xxxx-xx`) kể từ lần cập nhật cuối; mỗi lần phiếu được cập nhật thì hạn tính lại, quá hạn thì bị xoá mỗi giờ. Mặc định `30`. Đổi xong chạy `docker compose up -d` |
| `.env`: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_DAILY_MAX` | Tuỳ chọn ([ADR 0032](docs/adr/0032-gui-phieu-qua-email.md)): gửi phiếu chuẩn bị vào email của người dân. `SMTP_HOST` để trống (mặc định) là tắt, trang ẩn mọi chữ về email và tuyến gửi trả 503; đặt `SMTP_HOST` cùng `SMTP_USER`, `SMTP_PASS` của máy chủ SMTP đơn vị chọn thì bật. `SMTP_PORT` mặc định `587` (cổng `465` dùng TLS ngay từ đầu; mọi cổng khác `25` bắt buộc STARTTLS); `MAIL_FROM` là địa chỉ người gửi, bỏ trống thì dùng `SMTP_USER`, không có cả hai thì email vẫn tắt; `MAIL_DAILY_MAX` (mặc định `200`) là số thư tối đa mỗi ngày cho cả hệ thống, đếm trong bộ nhớ và đặt lại lúc 0 giờ giờ Việt Nam, mỗi phiếu tối đa 3 thư một ngày, mỗi IP tối đa 5 lần gửi một giờ. `SMTP_PASS` là bí mật, không in và không ghi nhật ký. Địa chỉ người nhận chỉ dùng cho một thư, không lưu. Đổi xong chạy `docker compose up -d` |
| `.env`: `ANSWER_DUE_DAYS` | Số ngày lịch Sở có để trả lời câu hỏi người dân gửi qua «Hỏi cán bộ» (mã `HD-xxxx-xxxx`, theo dõi ở `/theo-doi`); không tính giờ làm việc hay ngày lễ. Mặc định `2`. Đổi xong chạy `docker compose up -d` |
| `.env`: `CLARIFY_REMIND_AFTER`, `CLARIFY_WAIT_LIMIT` | Chặng Làm rõ với người dân ([ADR 0033](docs/adr/0033-chang-lam-ro-trong-flowable.md)): hai thời lượng ISO 8601 (`P2D`, `PT5M`) mà Flowable tính từ lúc Sở hỏi người dân. Sau `CLARIFY_REMIND_AFTER` (mặc định `P2D`) người dân nhận một thư nhắc nếu có để lại email; sau `CLARIFY_WAIT_LIMIT` (mặc định `P7D`) câu hỏi về lại chuyên viên kèm dấu «Hết hạn chờ». Giá trị không đọc được thì dùng mặc định. Chỉ áp cho các lần chờ bắt đầu sau khi đổi; máy demo có thể đặt vài phút. Đổi xong chạy `docker compose up -d` |
| `.env`: `QUESTION_SWEEP_SECONDS`, `QUESTION_MESSAGES_TTL_DAYS` | Việc đối soát câu hỏi chạy mỗi `QUESTION_SWEEP_SECONDS` giây (mặc định `60`): gửi thư nhắc, chuyển các lần chờ đã hết hạn về chuyên viên, gửi thư cuối (đã có câu trả lời, đã đóng) rồi xoá email của người dân. Việc dọn chạy mỗi giờ (cùng lúc dọn phiếu chuẩn bị) xoá tin trao đổi của câu hỏi đã đóng quá `QUESTION_MESSAGES_TTL_DAYS` ngày (mặc định `30`). Dòng câu hỏi, câu trả lời và mục tri thức giữ nguyên. Đổi xong chạy `docker compose up -d` |
| `.env`: `READER_MODEL`, `READER_CONTEXT`, `READER_TIMEOUT_SECONDS`, `READER_CONCURRENCY` | Đọc từ tài liệu ([ADR 0018](docs/adr/0018-doc-tai-lieu.md)): mô hình (để trống thì dùng `LLM_MODEL`, tức `qwen3:4b-instruct`; `qwen3:8b` dùng được nhưng chậm hơn và bỏ một trường của tờ khai khai sinh mẫu, xem mục "Đọc từ tài liệu"), cửa sổ ngữ cảnh (`8192`), số giây tối đa mỗi lần đọc (`120`) và số lần đọc cùng lúc (`1`). Hàng đợi này tách khỏi hàng LLM của trợ lý, nhưng hai bên dùng chung một Ollama |
| `.env`: `READER_MAX_CHARS`, `MAX_DOC_PAGES`, `EXTRACT_TIMEOUT_SECONDS`, `READER_MAX_MEMORY_MB` | Giới hạn khi rút chữ: số ký tự gửi cho mô hình (`18000`, tương ứng cửa sổ 8192; quá thì báo "quá dài", không cắt thầm lặng), số trang tối đa (`50`), số giây rút chữ (`10`) và mức bộ nhớ tiến trình được tăng khi rút chữ, tính bằng MB (`768`). Đổi `READER_CONTEXT` thì đổi `READER_MAX_CHARS` theo |
| `.env`: `OLLAMA_URL` | Địa chỉ API gốc của Ollama cho chức năng đọc (dùng `/api/chat`). Để trống thì suy ra từ `LLM_URL` bỏ hậu tố `/v1`. Nếu `LLM_URL` trỏ tới máy chủ không phải Ollama thì phải đặt `OLLAMA_URL` tới một Ollama, nếu không mọi lần đọc báo máy AI không chạy |
| `.env`: `LLM_ENABLED`, `VOICE_ENABLED` | `compose.no-llm.yml` đặt `LLM_ENABLED=false`, `compose.no-voice.yml` đặt `VOICE_ENABLED=false`, để `GET /public/status` báo các dịch vụ đó là `off` (không bật) thay vì `down` (ngừng). Mặc định bật. Dùng `compose.no-llm.yml` với `LLM_URL` trỏ ra mô hình ngoài thì đặt `LLM_ENABLED=true` |
| `.env`: `PUBLIC_URL` | Địa chỉ in vào mã QR của phiếu chuẩn bị (`${PUBLIC_URL}/phieu?ma=…`) và gốc của URI dữ liệu liên kết (`${PUBLIC_URL}/id/...`), mặc định `http://localhost:8000`. Đổi xong chạy `docker compose up -d` |
| `.env`: `TRUST_PROXY` | Dải địa chỉ của reverse proxy đặt trước ứng dụng (mặc định trống). Đặt khi chạy sau proxy, nếu không mọi người dân dùng chung địa chỉ của proxy trong giới hạn tần suất |
| `.env`: `GUEST_CLIENT_SECRET` | Bí mật của client Keycloak `vnegov-guest` (chỉ có `manage-users`, `view-users`), dùng để quản lý tài khoản MCP; `scripts/init-env.sh` sinh; OpenBao chép vào `kv/app`. Máy cài trước đó thêm bằng `scripts/upgrade-mcp.sh`. Thiếu trong `kv/app` thì ứng dụng vẫn chạy, trang truy cập MCP ẩn |
| `.env`: `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Danh tính của ứng dụng trên S3 (SeaweedFS), chỉ chạm được bucket `attachments` (tệp văn bản gốc `nguon/…` và mẫu tờ khai `mau/…`). `scripts/init-env.sh` sinh; bắt buộc. OpenBao chép chúng cùng `BFF_CLIENT_SECRET` vào `kv/app` ở lần khởi tạo đầu, và ứng dụng đọc từ đó. **Nâng cấp từ bản trước:** KV chỉ được ghi ở lần khởi tạo đầu, nên cần tạo lại stack (`docker compose down -v`; mất dữ liệu) |
| `.env`: `OPENBAO_SEAL_KEY` | Khoá mở két OpenBao (base64, 32 byte). `scripts/init-env.sh` sinh; bắt buộc. Mất khoá thì két không mở lại được ([ADR 0014](docs/adr/0014-openbao.md)) |
| `.env`: `BAO_APP_ROLE_ID`, `BAO_APP_SECRET_ID` | AppRole để ứng dụng đăng nhập OpenBao. `scripts/init-env.sh` sinh; bắt buộc |
| `.env`: `OPENBAO_URL` | Địa chỉ OpenBao, mặc định `http://openbao:8200` |
| `.env`: `INSTANCE_ID`, `INSTANCE_NAME`, `INSTANCE_PROVINCE_CODE`, `INSTANCE_PROVINCE_NAME`, `INSTANCE_PLACE`, `INSTANCE_SHORT_CODE` | Tỉnh mà instance phục vụ: tên hiển thị (phải trùng cột tỉnh của `app/data/areas-vn-names.csv`, hoặc là `TP.HCM`), mã và tên tỉnh trong dữ liệu liên kết, địa danh và mã ngắn trên nhãn tỉnh của giao diện. Mặc định `hcm`, `TP.HCM`, `79`, `Thành phố Hồ Chí Minh`, `TP. Hồ Chí Minh`, `INSTANCE_ID` viết hoa (`HCM`) |
| `.env`: `SEED_SERVICES` | `true` (mặc định) nạp 4 thủ tục mẫu lúc khởi động; `false` vẫn nạp kho điều luật nhưng không có sẵn thủ tục |
| `.env`: `APP_PORT`, `KEYCLOAK_PORT`, `GATEWAY_PORT`, `S3_PORT`, `APP_PUBLIC_URL`, `KEYCLOAK_PUBLIC_URL`, `REALM_FILE`, `AREAS_FILE`, `COMPOSE_PROJECT_NAME` | Cổng, địa chỉ công khai, tệp realm và tệp địa giới. Mặc định `8000`, `8080`, `9080`, `8333`, `http://localhost:8000`, `http://localhost:8080`, `./platform/keycloak/realm-vnegov.json`, `areas-hcm.csv`, `vnegov` |
| `.env`: `MCP_PUBLIC_URL`, `MCP_CLIENT_SECRET`, `MCP_CONNECTOR_SECRET`, `MCP_ALLOW_DCR`, `MCP_INTROSPECT_TTL_SECONDS`, `MCP_RATE_PER_MIN`, `MCP_ASK_PER_MIN`, `MCP_BFF_PER_MIN`, `MCP_LLM_CONCURRENCY`, `MCP_LLM_MAX_WAITING` | Máy chủ MCP (chỉ khi `compose.mcp.yml` nằm trong `COMPOSE_FILE`): địa chỉ công khai của `/mcp` (audience của token), hai bí mật client (`init-env.sh` sinh), đăng ký client động cho ChatGPT (`false`), số giây nhớ introspection (`5`), hạn mức theo tài khoản (`30`, `hoi_tro_ly` `6`), tổng tới BFF (`50`) và khe LLM của MCP (`1`, chờ `5`). Xem [hướng dẫn](docs/guides/mcp-ket-noi.md#2-biến-trong-env) |
| `platform/keycloak/realm-vnegov.json` | Realm `vnegov`, client, hai vai `chuyen-vien-so`/`lanh-dao-so`, ba user thử |
| `app/data/` | Địa giới, điều luật, thủ tục, quy tắc, danh mục loại giấy, mẫu tờ khai (nạp mỗi lần ứng dụng khởi động, upsert; thủ tục và quy tắc đã sửa qua Xưởng được giữ nguyên) |
| `app/processes/` | Hai quy trình Flowable cố định `vong-tra-loi` và `duyet-ban-thao`, triển khai lúc khởi động |
| `app/sql/*.sql` | Bảng của Tầng 2, chạy mỗi lần `up` (an toàn khi chạy lại) |
| `platform/apisix/apisix.yaml` | Tuyến đường và plugin của cổng. Tệp gắn vào container theo inode, nên sau `git pull` cổng vẫn đọc bản cũ tới khi tạo lại: `docker compose up -d --force-recreate --no-deps gateway` (cổng ngừng vài giây). `scripts/deploy-prod.sh` luôn chạy lệnh này trước `smoke.sh` |
| `platform/postgres/init.sh` | Cơ sở dữ liệu và role, chạy một lần khi volume còn trống |

## Mô hình AI

`qwen3:4b-instruct` (Apache-2.0) và embedding `bge-m3` (MIT) chạy qua Ollama (MIT) trong Docker. Nhận giọng nói tiếng Việt: Gipformer 1.5 (MIT) chạy bằng sherpa-onnx (Apache-2.0) ngay trên máy, giọng của người dân không rời hệ thống. Đọc to tiếng Việt: VieNeu-TTS v3 Turbo và Nano (Apache-2.0) cùng codec MOSS-Audio-Tokenizer-Nano (Apache-2.0), chạy bằng onnxruntime (MIT) ngay trên máy; thư viện `soxr` (LGPL-2.1-or-later) nâng mẫu cho Nano. Đọc chữ trên giấy tờ: Tesseract với dữ liệu tiếng Việt (Apache-2.0), không phải mô hình thần kinh; AI chỉ chọn dòng chứ không "nhìn" ảnh. Chức năng "Đọc từ tài liệu" dùng cùng `qwen3:4b-instruct` qua API gốc của Ollama. Bản cài mặc định chỉ dùng mô hình có giấy phép OSI chạy trên máy; lý do chọn và so sánh: [ADR 0006](docs/adr/0006-ollama-qwen3.md), [ADR 0011](docs/adr/0011-arm64-va-mo-hinh.md). Tuỳ chọn, người vận hành có thể cho trợ lý hỏi đáp dùng Claude Haiku 5.5 của Anthropic, một dịch vụ bên ngoài không phải mã nguồn mở, bằng khoá API của mình ([ADR 0030](docs/adr/0030-claude-tuy-chon.md)); không đặt khoá thì không có gì gửi tới Anthropic.

## Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Sơ đồ ba mặt, luồng token, hai luồng dữ liệu từ đầu đến cuối (người dân chuẩn bị hồ sơ; câu hỏi tới tri thức), chỗ Flowable, SeaweedFS và OpenBao làm gì, đọc tài liệu |
| [docs/adr/](docs/adr/) | Quyết định công nghệ: Keycloak, APISIX, PostgREST, SeaweedFS, Flowable, Ollama, sổ ghi PostgreSQL, JSON-LD, RAG có trích dẫn, trình thiết kế thủ tục, ARM64 và chọn mô hình, Next.js, OpenBao ([0014](docs/adr/0014-openbao.md)), giọng nói tại chỗ ([0016](docs/adr/0016-giong-noi-tai-cho.md)), đọc tài liệu thủ tục ([0018](docs/adr/0018-doc-tai-lieu.md)), giao diện mới ([0020](docs/adr/0020-giao-dien-moi.md)), MCP cắm-rút ([0021](docs/adr/0021-mcp-cam-rut.md)), đọc chữ trên giấy tờ ([0023](docs/adr/0023-ocr-khoanh-vung.md)), luồng mới ([0025](docs/adr/0025-luong-moi.md)), câu trả lời dạng khối ([0026](docs/adr/0026-tra-loi-dang-khoi.md)), vòng trả lời trên Flowable ([0027](docs/adr/0027-vong-tra-loi-flowable.md)), mục tri thức JSON-LD ([0028](docs/adr/0028-tri-thuc-json-ld.md)), RAG theo liên kết ([0029](docs/adr/0029-rag-theo-lien-ket.md)), Claude tuỳ chọn cho trợ lý ([0030](docs/adr/0030-claude-tuy-chon.md)). Các ADR 0013, 0015, 0017, 0019, 0022 đã được thay bởi ADR 0025 và giữ lại để tra lịch sử |
| [docs/guides/chuyen-vien-so.md](docs/guides/chuyen-vien-so.md) | Hướng dẫn Chuyên viên Sở: hàng việc, soạn trả lời, kho tri thức, Xưởng thủ tục và quy tắc, đọc từ tài liệu |
| [docs/guides/lanh-dao-so.md](docs/guides/lanh-dao-so.md) | Hướng dẫn Lãnh đạo Sở: duyệt và trả về, kho tri thức, điều hành, đối soát sổ, truy cập AI |
| [docs/guides/mcp-ket-noi.md](docs/guides/mcp-ket-noi.md) | Bật, tắt MCP; cấp và thu hồi quyền; thêm connector trong Claude, ChatGPT; router Traefik mẫu |
| [docs/danh-gia-tro-ly.md](docs/danh-gia-tro-ly.md) | Đánh giá trợ lý: cách đo, kết quả, các ca còn sai |
| [docs/demo/kich-ban-luong-moi.md](docs/demo/kich-ban-luong-moi.md) | Kịch bản demo: hai luồng và bảng điều hành |
| [docs/du-lieu-can-xac-minh.md](docs/du-lieu-can-xac-minh.md) | Câu hỏi về dữ liệu pháp lý mà chỉ người có chuyên môn trả lời được, kèm nguồn |
| [docs/design/2026-11-13-luong-moi-design.md](docs/design/2026-11-13-luong-moi-design.md) | Thiết kế luồng mới: vì sao đổi, bỏ gì giữ gì, ba mặt, vòng trả lời, kho tri thức, quy tắc, điều hành |
| [docs/design/2026-11-10-du-lieu-phap-ly-design.md](docs/design/2026-11-10-du-lieu-phap-ly-design.md) | Thiết kế dữ liệu pháp lý (M06): điều tra nguồn, chốt chặn hiệu lực, sổ bằng chứng, trang `/nguon` |
| [docs/design/2026-11-10-luat-theo-thoi-gian-design.md](docs/design/2026-11-10-luat-theo-thoi-gian-design.md) | Thiết kế luật theo thời gian (M07): khoảng hiệu lực, «Xem như ngày» (phần cập nhật luật và phát hành đã bị bỏ) |
| [DESIGN.md](DESIGN.md) | Quy tắc giao diện: token, chữ, bố cục, thành phần, truy cập, bảng kiểm |
| [app/data/README.md](app/data/README.md) | Nguồn dữ liệu, giấy phép, các điểm cần xác minh |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Cách đóng góp, quy ước, kiểm thử |
| [CHANGELOG.md](CHANGELOG.md) | Lịch sử thay đổi |

## Báo lỗi và đóng góp

Dùng mục Issues của kho mã nguồn (có mẫu báo lỗi và đề xuất tính năng). Xem [CONTRIBUTING.md](CONTRIBUTING.md) trước khi gửi pull request. Báo lỗ hổng bảo mật theo [SECURITY.md](SECURITY.md).

## Giấy phép

Mã nguồn: Apache License 2.0, xem [LICENSE](LICENSE). Danh sách đầy đủ các thành phần bên thứ ba (dịch vụ, thư viện, mô hình, font, dữ liệu) kèm phiên bản và giấy phép: [COPYRIGHT.md](COPYRIGHT.md). Kiểm tra bằng `pipx run reuse lint`. Các thành phần của Tầng 1 và Ollama được dùng qua image Docker chính thức của từng dự án, không đóng gói kèm mã nguồn.

- Dữ liệu địa giới `app/data/areas-*.csv`: MIT, bản quyền Tran Ngoc Minh Hieu và cộng sự (khai báo trong `REUSE.toml`, văn bản giấy phép `LICENSES/MIT.txt`).
- Điều luật và thủ tục: nội dung văn bản quy phạm pháp luật và thông tin thủ tục công khai; tệp tuyển chọn theo Apache-2.0. Quy tắc hoàn cảnh, danh mục loại giấy, mẫu tờ khai và giấy mẫu (`app/data/rules/`, `doc-types.json`, `forms/`, `sample-papers/`): do nhóm viết, Apache-2.0.
- Dữ liệu quy trình nội bộ của TP.HCM (`app/data/qtnb/`): trích từ QĐ 3424/QĐ-UBND, tệp đính kèm trên vpub.hochiminhcity.gov.vn; nguồn không nêu giấy phép nhưng yêu cầu ghi rõ nguồn khi phát hành lại, và nguồn được ghi ở `COPYRIGHT.md`, `app/data/README.md` và trang `/nguon`. Các quyết định của tỉnh khác trong bảng so sánh cũng chỉ được dẫn kèm đường dẫn và sha256.
- Gọi Claude, mặc định khi có `ANTHROPIC_API_KEY` ([ADR 0030](docs/adr/0030-claude-tuy-chon.md), [ADR 0034](docs/adr/0034-claude-mac-dinh.md)): `@anthropic-ai/sdk` 1.8.0 (Apache-2.0) cùng các gói kéo theo `@opentelemetry/api` (Apache-2.0), `json-schema-to-ts`, `ts-algebra`, `@babel/runtime`, `standardwebhooks`, `@stablelib/base64` (MIT) và `fast-sha256` (Unlicense), xem [COPYRIGHT.md](COPYRIGHT.md). Bản thân Claude là dịch vụ của Anthropic, không đóng gói kèm và không phải mã nguồn mở.
- Thư viện JavaScript (`app/package.json`, cài qua npm): Fastify, @fastify/static, @fastify/rate-limit, @fastify/websocket, jose, pdf-lib, @pdf-lib/fontkit, qrcode, Next.js, React, SortableJS, Radix UI, Phosphor Icons, ESLint (chỉ dùng khi phát triển) (MIT); keycloak-js (Apache-2.0); nodemailer (MIT-0, gửi phiếu qua email, [ADR 0032](docs/adr/0032-gui-phieu-qua-email.md)); đọc tài liệu thủ tục: pdfjs-dist (Apache-2.0), mammoth (BSD-2-Clause), xem [ADR 0018](docs/adr/0018-doc-tai-lieu.md). Không dùng bpmn-js/form-js (giấy phép bpmn.io không thuộc OSI).
- Font giao diện: Be Vietnam Pro và JetBrains Mono (SIL OFL-1.1), cài qua npm (`@fontsource/*`), xem [ADR 0020](docs/adr/0020-giao-dien-moi.md).
- Font tờ khai PDF: Noto Serif (SIL OFL-1.1), `app/Dockerfile` tải từ [notofonts/notofonts.github.io](https://github.com/notofonts/notofonts.github.io) theo commit cố định và kiểm tra `sha256sum -c`. Chạy test ngoài Docker: đặt `FONT_PATH` và `FONT_BOLD_PATH` tới font TTF có tiếng Việt (mặc định `/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf`, không có thì test PDF bị bỏ qua).
- Tài liệu mẫu để đọc thử (`app/eval/docs/*.pdf`, `app/web/public/mau/*.pdf`): nội dung giả lập của nhóm (Apache-2.0); chữ dùng font Noto Serif (SIL OFL-1.1), xem [COPYRIGHT.md](COPYRIGHT.md).
- Dịch vụ đọc giấy tờ (`ocr/`): Tesseract 5.3.0 và dữ liệu tiếng Việt `tesseract-ocr-vie` (Apache-2.0, gói Debian bookworm ghim phiên bản); pypdfium2 5.15.2 (BSD-3-Clause, Apache-2.0), pytesseract 0.3.13 (Apache-2.0), Pillow 13.0.0 (MIT-CMU) cùng các gói kéo theo, ghim bằng `sha256` trong `ocr/requirements.txt`; danh sách đầy đủ trong [COPYRIGHT.md](COPYRIGHT.md).
- Máy chủ MCP (`mcp/`, tuỳ chọn, [ADR 0021](docs/adr/0021-mcp-cam-rut.md)): FastMCP 4.1.8 (Apache-2.0) và httpx2 2.16.0 (BSD-3-Clause) cùng các gói kéo theo, tổng 62 gói ghim bằng `sha256` trong `mcp/requirements.txt`, đều MIT, BSD, Apache-2.0, ISC, MIT-0 hoặc PSF-2.0, trừ certifi (MPL-2.0, dùng nguyên gói) và email-validator (Unlicense); không có GPL hay AGPL. Danh sách từng gói: [mcp/LICENSES-DEPENDENCIES.md](mcp/LICENSES-DEPENDENCIES.md). Ảnh nền `python:3.12.14-slim-bookworm` (PSF-2.0); pytest 9.2.0 (MIT) chỉ chạy lúc build ảnh.
- Kiểm thử trình duyệt (`e2e/`, chỉ khi phát triển, không vào ảnh): @playwright/test, playwright, playwright-core 1.58.2 (Apache-2.0), fsevents 2.3.2 (MIT, chỉ trên macOS); trình duyệt Chromium headless shell bản 1208, do `npx playwright install --only-shell chromium` tải về lúc chạy kiểm thử và lúc dựng giấy mẫu (`scripts/build-sample-papers.mjs`), không nằm trong kho hay ảnh nào: đây là bản dựng Google Chrome for Testing 145.0.7632.6, mã nguồn là Chromium (BSD-3-Clause) còn bản nhị phân đi kèm điều khoản của Google (tệp `ABOUT` dẫn tới chrome://terms); điều khoản của bản nhị phân **cần người kiểm lại**.
- Két bí mật: OpenBao 2.7.2 (MPL-2.0), dùng qua image `openbao/openbao:2.7.2`, [ADR 0014](docs/adr/0014-openbao.md).
- Mô hình: Qwen3-4B-Instruct-2507 (Apache-2.0), bge-m3 (MIT), Gipformer 1.5 (MIT; trọng số MIT, bộ dữ liệu huấn luyện không được công bố, xem [ADR 0016](docs/adr/0016-giong-noi-tai-cho.md)). Chạy bằng sherpa-onnx (Apache-2.0); mô hình và từng gói Python của `asr` được ghim bằng `sha256` trong `voice/asr/`.

## Hạn chế đã biết

- Tờ khai đọc từ ảnh được lưu cho phiếu chuẩn bị dưới một loại chung `to-khai` (kèm mã thủ tục để câu hỏi tiếp gọi đúng tờ khai). Hiện chỉ thủ tục 1.004873 có bố cục tờ khai nên không lẫn; khi thêm bố cục cho thủ tục thứ hai, xác nhận tờ khai của thủ tục này sẽ thay tờ khai đã xác nhận của thủ tục kia trong cùng tab.
- Khi có `ANTHROPIC_API_KEY` thì mặc định (`PAPER_PROVIDER=anthropic`, [ADR 0031](docs/adr/0031-doc-giay-bang-mo-hinh-thi-giac.md), [ADR 0034](docs/adr/0034-claude-mac-dinh.md)), ảnh giấy tờ người dân gửi vào khung hỏi đáp, kể cả số giấy tờ trên ảnh, được gửi nguyên vẹn tới máy chủ của Anthropic ở nước ngoài; `redact()` chỉ ẩn được chữ, không áp được lên ảnh. Đơn vị đặt khoá tự chịu trách nhiệm về việc chuyển dữ liệu ra nước ngoài. Muốn giữ ảnh trên máy thì đặt `PAPER_PROVIDER=local`; không có khoá thì ảnh cũng được đọc trên máy.
- Gửi phiếu qua email ([ADR 0032](docs/adr/0032-gui-phieu-qua-email.md)) cần máy chủ SMTP của đơn vị triển khai; VNeGov không lưu địa chỉ người nhận, nhưng máy chủ SMTP đó (và hộp thư của người nhận) có giữ thư, trong đó có tên thủ tục và danh sách giấy cần chuẩn bị.
- Khi có `ANTHROPIC_API_KEY` thì mặc định (`LLM_PROVIDER=anthropic`, [ADR 0034](docs/adr/0034-claude-mac-dinh.md)), câu hỏi của người dân được gửi tới máy chủ của Anthropic ở nước ngoài. Bộ lọc chỉ ẩn mọi dãy có từ 9 chữ số trở lên, kể cả số điện thoại và nhiều số viết liền nhau (giữa hai chữ số có thể có tới 3 dấu cách, chấm, gạch ngang, gạch dưới hoặc ngoặc, ví dụ `271.234.567`, `0901 234 567`, `(028) 3829 1234`), và email (nên có thể ẩn luôn một mã hay năm viết ngay cạnh số đó); số tiền viết dấu chấm theo nhóm ba và có `đồng`, `đ`, `VNĐ` hoặc `VND` ngay sau được giữ; tên người, địa chỉ hay số viết bằng chữ vẫn đi qua. Muốn giữ câu hỏi trên máy thì đặt `LLM_PROVIDER=ollama`. Bộ đếm `ANTHROPIC_DAILY_CALLS` nằm trong bộ nhớ, khởi động lại thì đếm lại từ đầu. Lần đo ngày 14/11/2026, Claude Haiku 5.5 đúng 46/55 ca so với 41/55 của qwen3:4b-instruct, nhưng chậm hơn (p95 khoảng 9 giây so với 4 giây); xem [docs/danh-gia-tro-ly.md](docs/danh-gia-tro-ly.md).
- Két bí mật OpenBao: khoá mở két (`OPENBAO_SEAL_KEY`) và AppRole secret nằm trong `.env`, ai đọc được `.env` mở được két ([ADR 0014](docs/adr/0014-openbao.md)).
- Dữ liệu pháp lý cần người có chuyên môn rà lại trước khi dùng thật (mục "Nguồn" ở trên); chỉ có 4 thủ tục mẫu của TP.HCM và một thủ tục chỉ-quốc-gia (2.000635). **Chưa có người có chuyên môn pháp lý rà dữ liệu nào**: dải chữ «Chưa có người có chuyên môn pháp lý rà dữ liệu này.» ở đầu trang `/nguon` cho tới khi có. Cả quy tắc hoàn cảnh lẫn mục tri thức mới chỉ có căn cứ nguyên văn, chưa có người rà ý nghĩa; **chỉ thủ tục 1.004873 có bộ quy tắc**, ba thủ tục còn lại hiện tính phiếu từ danh sách giấy tờ của thủ tục và ô «Thủ tục thiếu quy tắc» ở Điều hành liệt kê chúng.
- **Tờ khai điền sẵn là bản nháp, không phải mẫu chính thức**, và tiêu đề ghi «Bản nháp, chép sang mẫu chính thức khi nộp». Thủ tục 1.004873 có bố cục riêng (`app/data/forms/1.004873.json`, đánh dấu `draft`: quốc hiệu, tiêu ngữ và các trường `x:fields`); nhãn lấy từ dữ liệu thủ tục vì không tìm được bản đăng của mẫu chính thức (Thông tư 04/2020/TT-BTP hoặc bản thay thế) trên nguồn chính thống để đối chiếu, và dòng «Kính gửi» chưa được kiểm chứng. Các nhãn không đối chiếu được (giới tính, dân tộc, quốc tịch, nơi cư trú, tình trạng hôn nhân, cam đoan, nơi ký) đã bị bỏ thay vì đoán. Thủ tục khác dùng danh sách các trường khai báo của chúng.
- Dữ liệu pháp lý M06 ([thiết kế, mục 7](docs/design/2026-11-10-du-lieu-phap-ly-design.md)):
  - **Luật Hộ tịch 2026 không có điều riêng về «trích lục»** và nghị định hướng dẫn chưa ban hành (Điều 29 khoản 4 điểm c giao Chính phủ quy định cấp bản sao giấy tờ hộ tịch). Hàng trích lục của bảng đối chiếu ghi «chờ nghị định, cần xác minh». Chưa kiểm được NĐ 123/2015 và NĐ 120/2025 có còn áp dụng từ 01/3/2027 hay bị thay bằng nghị định mới: Luật 2026 không nhắc tên hai nghị định này.
  - **Cổng dịch vụ công cũ và mới không khớp nhau** về thời hạn, phí được miễn, cơ quan thực hiện và giấy tờ của 2.000635. Dữ liệu dùng tên và danh sách giấy tờ của Cổng cũ; câu «miễn cho gia đình có công, hộ nghèo, người khuyết tật» chỉ có trên Cổng cũ và chưa tìm thấy căn cứ nên **không đưa vào**. Sổ bằng chứng ghi mức «các nguồn lệch nhau».
  - QĐ 163/QĐ-BTP (16/01/2026) chưa lấy được toàn văn; giá trị 2.000635 lấy từ văn bản đã đọc được (QĐ 85/QĐ-BTP, Cổng cũ, TT 281/2016). TT 85/2019 lưu bản gốc, TT 106/2021 đã sửa khoản 2 và chưa được nạp.
  - **Chưa quét Cổng dịch vụ công.** Điều khoản của cả hai Cổng cấm sao chép trái phép toàn bộ thông điệp dữ liệu và không có API hay bản tải xuống có tài liệu, nên chỉ một thủ tục (2.000635) được đọc bằng tay. Lớp quốc gia hàng loạt cho mọi thủ tục cấp xã **chưa làm**; thay vào đó có 55 quy trình nội bộ của TP.HCM (chỉ để hiển thị).
  - Quy trình nội bộ: các tệp Word của QĐ 3424 không có số, ngày hay chữ ký riêng (chỉ PDF quyết định được ký số); Cổng Văn phòng UBND Thành phố là nơi đăng, không phải Công báo. Mã `1.004884` xuất hiện hai lần trong nguồn. Đồng Nai: chưa tìm thấy quy trình nội bộ hộ tịch cấp xã. Dữ liệu này chỉ để hiển thị, không điều khiển Xưởng hay hai quy trình Flowable.
  - Chốt chặn hiệu lực dùng ngày hôm nay theo giờ Việt Nam của máy chủ, hoặc ngày «Xem như» khi người dùng chọn (M07). Danh sách luật (kèm ngày hiệu lực) và đồ thị liên kết được trợ lý nạp một lần cho cả tiến trình và làm mới tối đa mỗi 30 giây, nên đổi `effectiveFrom` của một tệp luật đã nạp cần khởi động lại; điều của luật chưa biết bị bỏ.
  - Một số PDF Công báo tải từ `g7.cdnchinhphu.vn` (TT 281/2016, TT 85/2019) có chữ ký số mà `pdfsig` không xác thực được; thiếu chứng chỉ trung gian.
- Luật theo thời gian (M07, [thiết kế, mục 4](docs/design/2026-11-10-luat-theo-thoi-gian-design.md)): dữ liệu pháp lý **chưa có người rà**; `asOf` là công khai (ai cũng đặt được ngày xem, chỉ đọc); bản nháp AI ghép luật chỉ là số đo, mô hình 4B có thể ghép sai điều (mục "Luật theo thời gian").
- **Câu hỏi gửi cho Sở có thể chứa thông tin cá nhân** mà người dân tự gõ vào ô câu hỏi (trang nhắc không ghi số giấy tờ, nhưng không chặn được). Câu hỏi nằm ở `api.questions` cho tới khi Sở xử lý; mục tri thức chỉ giữ câu hỏi chuyên viên đã viết lại ở dạng chung. Hệ thống không lưu họ tên hay số điện thoại của người hỏi và không gửi SMS. Email chỉ có khi máy chủ có SMTP và người dân tự để lại: địa chỉ nằm ở cột `notify_email` của câu hỏi tới khi câu hỏi được trả lời hoặc đóng (muộn nhất 24 giờ sau khi đóng nếu thư cuối không gửi được), và máy chủ SMTP của đơn vị triển khai có giữ thư. Tin trao đổi với Sở bị xoá `QUESTION_MESSAGES_TTL_DAYS` ngày sau khi câu hỏi đóng và không vào mục tri thức ([SECURITY.md](SECURITY.md)).
- **Bốn mắt dựa trên người lưu cuối cùng.** Người soạn của một bản thảo là tài khoản bấm lưu sau cùng, và chỉ Chuyên viên lưu, chỉ Lãnh đạo duyệt. Nếu một tài khoản được cấp cả hai vai thì người đó có thể sửa nháp của người khác rồi tự duyệt: đó là lỗi cấu hình, cơ sở dữ liệu không chặn được ([ADR 0027](docs/adr/0027-vong-tra-loi-flowable.md)). Sổ chỉ thêm phát hiện sửa dữ liệu nhưng không ngăn quản trị viên cơ sở dữ liệu dựng lại cả chuỗi, và không phát hiện việc cắt phần đuôi ([ADR 0007](docs/adr/0007-so-ghi-postgresql.md), [ADR 0028](docs/adr/0028-tri-thuc-json-ld.md)).
- **Hạn trả lời tính theo ngày lịch** (`ANSWER_DUE_DAYS`), không tính giờ làm việc hay ngày lễ. Hạn dừng trong lúc Sở chờ người dân (câu `cho-dan` không bao giờ bị đếm là quá hạn) và lùi đúng thời gian đã chờ khi câu rời lần chờ đó; ở `lam-ro` hạn chạy bình thường. Đồng hồ nhắc và hết hạn chờ chạy trong Flowable và trễ tới khoảng 10 giây so với giờ đặt, cộng tới một chu kỳ đối soát (`QUESTION_SWEEP_SECONDS`) trước khi thư nhắc đi hoặc hàng việc thấy dấu «Hết hạn chờ» ([ADR 0033](docs/adr/0033-chang-lam-ro-trong-flowable.md)).
- Micro trên điện thoại chỉ chạy khi trang mở qua HTTPS (hoặc `localhost`); mở bằng `http://<IP máy>:8000` thì trang ẩn nút micro và báo lý do, người dùng vẫn gõ câu hỏi. HTTPS và tên miền thuộc việc hạ tầng riêng, chưa có trong bản này.
- Chạy giao diện bằng `npm run dev` (cổng 5173) thì nút micro không hoạt động, vì máy chủ phát triển của Next.js không chuyển tiếp WebSocket; thử micro ở http://localhost:8000.
- Nhận giọng nói chạy bằng CPU, giải mã vài giây âm thanh trong chưa đầy 0,1 giây trên máy thử (Mac arm64); chưa đo trên GX10 và chưa kiểm với nhiều người nói cùng lúc. Mô hình nghe tiếng Việt, không thêm dấu câu; tên riêng và từ chuyên môn có thể sai nên người dùng được sửa chữ trước khi gửi.
- Đọc giấy tờ (`ocr`, [ADR 0023](docs/adr/0023-ocr-khoanh-vung.md)): Tesseract với dữ liệu `vie` đọc đúng 85 % trường trên giấy mẫu giả (ảnh phẳng 85,7 %, ảnh chụp nghiêng và nhoè 82,1 %, PDF quét 100 %), phần sai tập trung ở tên cơ quan, địa chỉ và một số tên viết hoa. **Giấy chụp tối, nghiêng, nhoè hoặc có nền hoa văn đọc kém hơn số này**: giấy mẫu không có hoa văn bảo an, và chưa thử trên giấy tờ thật. Vì vậy mọi giá trị đọc ra chỉ là gợi ý để người dân kiểm và sửa, và chỉ giấy đã xác nhận mới được tính vào phiếu. Trang PDF có lớp chữ lấy chữ nguyên văn, độ tin cậy ghi `1.0`. Bản xem trước của PDF là ảnh JPEG nhỏ gửi kèm phản hồi, chỉ nằm trong bộ nhớ.
- Đọc ảnh giấy tờ trong khung hỏi đáp: khi không có khoá hoặc đặt `PAPER_PROVIDER=local`, chỉ dùng Tesseract và Ollama, đọc được giấy in. **Chữ viết tay và việc nhận ra ảnh không phải giấy tờ chỉ đạt chất lượng trình diễn trên đường `anthropic`**; trên đường `local`, ảnh không có chữ nhận lại "chưa đọc được chữ", và tờ khai (không nằm trong `doc-types.json`) chưa được nhận ra. Giấy không thuộc loại nào trong `doc-types.json` (văn bằng hiếm gặp, biên lai, hợp đồng...) chỉ đọc được trên đường `anthropic`, thành loại `giay-to-khac` với tên và nhãn như in trên giấy, không được kiểm dạng trường và không được quy tắc của thủ tục yêu cầu; trên đường `local` giấy đó không có loại để đọc, thường nhận câu "chưa nhận ra đây là giấy tờ nào". Chưa đo đường `anthropic` trên máy thật; số liệu của `scripts/eval-ocr.mjs --vision` sẽ ghi vào [ADR 0031](docs/adr/0031-doc-giay-bang-mo-hinh-thi-giac.md).
- Đọc giấy tờ của người dân (`POST /public/papers/read`): ảnh và giá trị đọc được chỉ nằm trong bộ nhớ suốt một lượt gọi, không ghi DB, đĩa hay nhật ký. Tệp tải lên lớn tới 10 MB, nên Traefik hay proxy đặt trước ở môi trường thật phải cho body từ 10 MB trở lên trên đường `/public/papers/`. Trong stack mặc định đường `/public/*` đi thẳng tới `app`, không qua APISIX nên không bị giới hạn body của APISIX.
- Đọc to chạy bằng CPU, tuần tự từng câu: mô hình `turbo` chiếm khoảng 1,9 GiB RAM và sinh một câu ngắn trong chưa đầy 1 giây trên máy thử (Mac arm64, 4 luồng); chưa đo trên GX10 và chưa kiểm với nhiều người nghe cùng lúc. Giọng tổng hợp có thể đọc sai số hiệu văn bản, mã thủ tục và tên riêng, nên câu trả lời đọc to qua bước chuyển chữ đọc và `asr` nghe lại từng câu trước khi phát; câu nghe lại không khớp thì không đọc mà mời bạn đọc trên màn hình. Danh sách viết lại này mới phủ số hiệu văn bản, số 0 đứng đầu, "TP.", ngày thiếu năm, mã mẫu và đường dẫn (`app/eval/speech-cases.json`); phần còn lại do `sea-g2p` đọc. Trên trang Hỏi đáp, nút Đọc to và ô Tự đọc chỉ hiện khi cả `tts` và `asr` chạy. Chưa thử trên iPhone thật (Safari có thể chặn phát tự động và khi đó trang hiện "Bấm Đọc to để nghe"); micro trên điện thoại vẫn cần HTTPS.
- Chế độ chữ lớn: trang đăng nhập của Keycloak chưa có chữ lớn; ở màn Theo dõi chỉ câu hỏi Sở đang chờ người dân trả lời và câu trả lời của Sở đọc to được; các tin khác trong «Trao đổi với Sở», tiến độ và từng màn giấy tờ của phiếu chưa được đọc to vì máy chủ chưa ký lời đọc cho chúng.
- Trên GPU 4 GB, 30 người hỏi cùng lúc thì chỉ vài người đầu được trả lời; ai chờ quá 30 s (`LLM_MAX_WAIT_SECONDS`) hoặc xếp sau 50 người nhận "Hệ thống đang bận". Chưa đo trên GX10.
- Mô hình 4B thường chỉ trích một nguồn; khi không trích thủ tục thì câu trả lời không có khối số liệu, giấy tờ và nút «Lập phiếu chuẩn bị».
- Keycloak chạy chế độ `start-dev` (HTTP); chưa đưa lên Internet (HTTPS, tên miền): mã QR của phiếu chỉ quét được trong cùng mạng với `PUBLIC_URL`.
- Không tích hợp VNeID, Cổng DVC quốc gia hay thanh toán lệ phí. Phiếu chuẩn bị không phải hồ sơ nộp.
- MCP ([hướng dẫn](docs/guides/mcp-ket-noi.md#chưa-kiểm)): **chưa thử với Claude hay ChatGPT thật**, chỉ với client viết bằng script; chưa biết Claude có nhận địa chỉ có cổng `8443` không; `hoi_tro_ly` chưa chạy với mô hình thật qua cổng. ChatGPT cần đăng ký client động (`MCP_ALLOW_DCR=true`) và Keycloak 26.0.8 không hỗ trợ Client ID Metadata Document. Keycloak ngừng thì MCP từ chối mọi lệnh; nhật ký `api.mcp_events` chưa có dọn nền; ngay sau khi container `mcp` dừng, `/mcp` trả 504 trong tối đa khoảng 12 giây rồi mới 503.
- Đọc từ tài liệu ([ADR 0018](docs/adr/0018-doc-tai-lieu.md)):
  - Không có OCR: PDF là ảnh chụp hoặc bản quét bị từ chối với lời nhắc dùng bản có thể chọn chữ, hoặc tệp Word. Không đọc được tệp `.doc` cũ. (Dịch vụ `ocr` chỉ phục vụ giấy tờ của người dân, không phục vụ Xưởng.)
  - Không hỏi mật khẩu: PDF có mật khẩu mở tệp bị từ chối, người dùng phải gỡ mật khẩu rồi tải lại. Tệp chỉ khoá quyền sửa, in thì đọc bình thường.
  - Cần GPU mới nhanh. Trên RTX 5060 Ti, `qwen3:4b-instruct` đọc một văn bản trong trung vị 4,6 giây (thẻ đầu tiên sau khoảng 1 giây). Không có GPU, mô hình chạy bằng CPU và chậm hơn nhiều: trong thử nghiệm của nhóm trước khi thiết kế ([bản thiết kế, mục 4](docs/design/2026-11-09-ai-doc-pdf-design.md)), `qwen3:4b-instruct` chỉ dùng CPU mất 76,6 giây mỗi văn bản, thẻ đầu tiên sau 29,6 giây (đo trên 2 văn bản); lần đọc quá `READER_TIMEOUT_SECONDS` giây (mặc định 120) thì dừng với lỗi "AI đọc quá … giây".
  - Cần API gốc của Ollama (`/api/chat`), không dùng được điểm cuối `/v1` tương thích OpenAI vì nó không đặt được cửa sổ ngữ cảnh mỗi lần gọi. Dùng máy chủ AI khác Ollama thì phải đặt `OLLAMA_URL`.
  - Dùng chung một Ollama với trợ lý của người dân (`OLLAMA_NUM_PARALLEL=1`): khi trợ lý đang trả lời, thẻ đầu tiên chờ sau câu trả lời đó, đo được chậm thêm khoảng 4 giây (trung vị 5,3 giây thay vì 1,0 giây) và mỗi văn bản mất 8,6 giây thay vì 4,7. Kết quả đọc không sai đi.
  - Tờ khai hai cột (ví dụ "Bên nữ | Bên nam"): mô hình trả mỗi nhãn hai lần mà không ghi của bên nào. Hệ thống gắn cờ "Trường này trùng nhãn với trường khác: hãy ghi rõ của ai" lên mọi trường trùng nhãn, loại chúng khỏi nút xác nhận hàng loạt, và chuyên viên tự sửa nhãn để ghi rõ của ai. Đo được 72/117 trường đúng nhãn khi chấm chặt, 114/117 khi chấm nới.
  - Chỉ đọc được văn bản dài tới `READER_MAX_CHARS` ký tự và `MAX_DOC_PAGES` trang; quá thì báo lỗi và mời tách phần tờ khai ra tệp riêng.
  - Một chuyên viên chỉ có một lần đọc đang chạy. `qwen3:8b` là lựa chọn tuỳ chọn, đã đo và chưa đạt cổng (xem mục "Đọc từ tài liệu").
- Xưởng thủ tục và quy tắc:
  - Xưởng không xuất bản thẳng: nút «Trình duyệt» đưa bản nháp vào hàng của Lãnh đạo Sở, và thủ tục chỉ thành bản đang dùng sau khi được duyệt (đúng ngày hiệu lực nếu ngày đó ở tương lai). Bản thảo đang chờ duyệt không sửa được.
  - «AI đề xuất từ điều luật» chỉ là gợi ý: mỗi đề xuất đi qua máy kiểm đoạn trích nguyên văn và chuyên viên xác nhận, nhưng máy kiểm không bảo đảm quy tắc đúng nghĩa.
  - Mục tri thức mới có thể bị gắn cờ muộn: cờ tính khi đọc danh sách dựa trên ngày hiệu lực của luật, nên nó không thay việc người có chuyên môn rà lại.
  - Tra mã dùng **ảnh chụp đi kèm** (`app/data/snapshots/services/`, bốn thủ tục: ba thủ tục mẫu 1.000894, 1.004873, 2.000815 và thủ tục chỉ-quốc-gia 2.000635). Ảnh chụp **chưa thẩm định, không có chữ ký** và không khoá ô nào, nên chỉ nên dùng làm điểm xuất phát rồi đối chiếu với nguồn chính thức. Instance nạp thủ tục mẫu (`SEED_SERVICES=true`, mặc định) đã có hàng cho ba mã mẫu, nên tra ba mã này chỉ mở hàng có sẵn; điền từ ảnh chụp xảy ra với mã chưa có hàng, ví dụ 2.000635.
  - Tra mã cần trình duyệt có `AbortSignal.any` (Chrome 116, Firefox 124, Safari 17.4 trở lên); trình duyệt cũ hơn báo lỗi khi bấm "Tra mã".
  - Mở `/thiet-ke?ma=<mã>` khi chưa đăng nhập: mã được giữ qua trang đăng nhập nhờ mẫu địa chỉ chuyển hướng `${APP_PUBLIC_URL}/*` của client `vnegov-web` trong Keycloak; điều này chưa được thử trên Keycloak thật.
  - Ở cửa sổ rộng 1024 px, mỗi nửa của khung đọc tài liệu (văn bản gốc và các thẻ) rộng 464 px, hẹp hơn 480 px mà thiết kế mong muốn; ở 1280 px là 511 px.
- Kiểm thử: các script (`e2e.sh`, `test-sql.sh`, `eval-assistant.sh` và các bộ đánh giá) cần stack đang chạy; CI không có GPU nên không chạy `e2e.sh` và bộ đánh giá. Kiểm tự động bằng trình duyệt (`e2e/`) mới phủ trang Truy cập AI; các màn của người dân và của Sở chưa có bộ kiểm riêng bằng trình duyệt.
