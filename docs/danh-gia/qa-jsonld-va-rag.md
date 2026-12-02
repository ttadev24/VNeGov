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

# Tài liệu ôn tập Q&A Ban giám khảo: JSON-LD và Pipeline RAG

Tài liệu này tổng hợp kiến trúc **JSON-LD** và **pipeline RAG** theo luồng hiện hành của VNeGov (sau [ADR 0025 — Luồng mới](../adr/0025-luong-moi.md): đứng trước Cổng Dịch vụ công, tập trung hỏi đáp có căn cứ, đọc giấy tờ, công khai Dữ liệu mở `/id/...` và chuyển câu thiếu căn cứ cho Sở). Mọi tên tệp, hàm, tham số và ngưỡng kiểm tra dưới đây đều đối chiếu trực tiếp từ mã nguồn.

---

## Phần 1. Kiến trúc JSON-LD trong VNeGov

### 1.1. Bản chất JSON-LD và bộ ngữ cảnh `@context`

JSON-LD (JSON for Linked Data) dùng cấu trúc JSON quen thuộc nhưng gắn thêm URI ngữ nghĩa chuẩn toàn cầu thông qua khóa `@context`, `@id` và `@type`. Mỗi thực thể trong VNeGov có một định danh URI ổn định dạng `/id/...` và liên kết sang các thực thể khác bằng URI thay vì chỉ khóa ngoại nội bộ.

Bộ ngữ cảnh cố định được định nghĩa tại `CONTEXT` trong [app/server/ld.js](../../app/server/ld.js):

- `@vocab`: `https://schema.org/` (từ vựng mặc định cho các thực thể hành chính, câu hỏi, dịch vụ công, văn bản pháp luật).
- `dcterms`: `http://purl.org/dc/terms/` (chuẩn Dublin Core cho vòng đời kế thừa và nguồn gốc).
- Các quan hệ kiểu `@id` (trỏ tới URI thực thể khác):
  - `isReplacedBy` -> `dcterms:isReplacedBy`
  - `replaces` -> `dcterms:replaces`
  - `source` -> `dcterms:source`
  - `legislation` -> `@type: @id`
- Các mốc hiệu lực kiểu `xsd:date`: `validFrom`, `validThrough`.
- Không gian tên mở rộng riêng của dự án: `x` trỏ về `${PUBLIC_URL}/vocab#` (dùng cho các thuộc tính nghiệp vụ chưa có trong `schema.org` như `x:status`, `x:approvedBy`, `x:kind`).

### 1.2. Các loại thực thể JSON-LD được sinh ra

Toàn bộ logic dựng tài liệu JSON-LD nằm trong [app/server/ld.js](../../app/server/ld.js), với mốc kết thúc đơn vị hành chính trước sáp nhập là `LEGACY_END = '2025-07-01'`:

| Hàm dựng (`ld.js`) | Đường dẫn URI (`@id`) | Kiểu (`@type`) | Thuộc tính và liên kết chính |
| :--- | :--- | :--- | :--- |
| `provinceLd()` | `/id/area/<provinceCode>` | `AdministrativeArea` | Cấp tỉnh/thành phố gốc |
| `areaLd(area, legacyRows)` | `/id/area/<code>` | `AdministrativeArea` | `containedInPlace`, `geo`, `replaces` (trỏ về danh sách `/id/legacy-area/...`) |
| `legacyAreaLd(legacy, newAreas)` | `/id/legacy-area/<code>` | `AdministrativeArea` | `dcterms:valid` (`end=2025-07-01; scheme=W3C-DTF`), `isReplacedBy` (trỏ về `/id/area/...` mới) |
| `serviceLd(row)` | `/id/service/<code>` | Dịch vụ công / thủ tục | `areaServed`, `legislation` (trỏ về các `/id/law/...`) |
| `articleLd(article, law, today)` | `/id/law/<slug>/<dieu-n\|phu-luc>` | `Legislation` | `isPartOf`, `validFrom`, `validThrough`, `x:status` (`con-hieu-luc`, `chua-hieu-luc`, `het-hieu-luc`), `isReplacedBy` |
| `knowledgeLd(item)` | `/id/hoi-dap/KT-NNNN` | `Question` | `acceptedAnswer` (`@type: Answer`, `text`, `citation`), `dateCreated`, `x:approvedBy` (`Lãnh đạo Sở Tư pháp`), `isReplacedBy` |
| `graphLd(...)` | `/id/graph.jsonld` | `{ @context, @graph }` | Gom toàn bộ thực thể và liên kết thành một đồ thị thống nhất |

### 1.3. Một URI, hai cách đọc (Content Negotiation)

Trong [app/server/routes/id.js](../../app/server/routes/id.js), hàm `wantsLd(req)` kiểm tra:

```js
wantsLd = (req) => req.query.format === 'jsonld' || String(req.headers.accept ?? '').includes('application/ld+json')
```

- Nếu client gửi header `Accept: application/ld+json` hoặc tham số `?format=jsonld`, máy chủ trả về JSON-LD chuẩn. Riêng `/id/graph.jsonld` trả thẳng `{ '@context': CONTEXT, '@graph': [...] }`.
- Nếu người dân hoặc cán bộ mở URI đó trên trình duyệt bình thường, máy chủ trả về trang HTML (`id.html` hiển thị qua [app/web/app/(main)/id/page.js](<../../app/web/app/(main)/id/page.js>) và hàm `entityRows(node, names)` trong [app/web/lib/helpers.js](../../app/web/lib/helpers.js)) để đọc trực quan.

### 1.4. JSON-LD được tích hợp vào 5 chỗ nào trong dự án?

1. **Kho dữ liệu nguồn và CSDL PostgreSQL**:
   - Các tệp mẫu thủ tục chuẩn lưu ở [app/data/services/](../../app/data/services/) dưới dạng `.jsonld`.
   - Bảng `api.services` ([app/sql/004_knowledge.sql](../../app/sql/004_knowledge.sql)) lưu trực tiếp cột `jsonld jsonb`, còn bảng `api.service_versions` ([app/sql/017_service_versions.sql](../../app/sql/017_service_versions.sql)) lưu ảnh chụp `jsonld` theo ngày hiệu lực phục vụ tra cứu lịch sử (`asOf`).
2. **Cổng Dữ liệu mở `/id/...` và trang chi tiết thủ tục**:
   - Trang `/thu-tuc` ([app/web/app/(main)/thu-tuc/page.js](<../../app/web/app/(main)/thu-tuc/page.js>)) tự gọi `/id/service/<code>` với `Accept: application/ld+json` và hiển thị sẵn lệnh `curl` Dữ liệu mở cho lập trình viên.
   - Endpoint `GET /api/knowledge/:id` ([app/server/routes/knowledge.js](../../app/server/routes/knowledge.js)) trả kèm trường `jsonld: knowledgeLd(item)` cho mỗi mục tri thức `KT-NNNN`.
3. **Bản đồ đồ thị sáp nhập đơn vị hành chính `/do-thi`**:
   - Trang [app/web/app/(main)/do-thi/page.js](<../../app/web/app/(main)/do-thi/page.js>) dùng `wardChain(graph, query)` trong [app/web/lib/helpers.js](../../app/web/lib/helpers.js) để lần theo cạnh `replaces` / `isReplacedBy` trên đồ thị, dựng chuỗi chuyển đổi từ phường/xã cũ (`<= 2025-07-01`) sang phường/xã mới.
4. **Pipeline RAG — Mở rộng đồ thị 1 bước (`expandLinks`)**:
   - Khi RAG tìm được top đoạn văn bằng vector, hàm `buildGraph(services, items)` và `expandLinks(...)` trong [app/server/rag.js](../../app/server/rag.js) đi thêm 1 bước theo các liên kết JSON-LD (`service <-> article <-> hoi-dap`) để kéo đủ căn cứ liên quan trước khi đưa vào LLM (xem chi tiết tại Phần 2).
5. **MCP Server cho AI ngoài ([services/mcp/tools.py](../../services/mcp/tools.py))**:
   - Hai công cụ `xem_thu_tuc` và `tra_dieu_luat` gọi trực tiếp API `/id/...` dạng JSON-LD; toàn bộ 5 công cụ MCP đều trả về trường `nguon` là URI `/id/...` chuẩn để tác nhân AI bên ngoài truy ngược nguồn gốc pháp lý.

### 1.5. JSON-LD giải quyết những vấn đề gì?

- **Định danh ổn định và tái sử dụng đa kênh**: Một đường dẫn `/id/service/1.000894` hay `/id/law/...` vừa là trang đọc của người dân, vừa là dữ liệu máy đọc cho Cổng Dữ liệu mở, giao diện `/do-thi`, MCP và trợ lý RAG.
- **Theo dõi lịch sử sáp nhập địa bàn và vòng đời văn bản/tri thức**: Sau mốc `2025-07-01`, nhiều phường/xã sáp nhập hoặc đổi tên; đồng thời văn bản pháp luật và mục `KT-NNNN` có thể hết hiệu lực hoặc bị thay thế. Các cạnh `replaces`, `isReplacedBy` cùng cặp ngày `validFrom`/`validThrough` biến dữ liệu rời rạc thành chuỗi kế thừa tường minh, truy vấn ngược/xuôi không đứt gãy.
- **Bổ sung ngữ cảnh có cấu trúc cho RAG (Graph-enhanced RAG nhẹ)**: Thay vì chỉ trông chờ embedding câu chữ giống nhau, RAG dựa vào các cạnh `legislation` và `citation` để tự kéo thêm điều luật gốc hoặc mục hỏi đáp đã duyệt đi kèm với thủ tục.
- **Chuẩn hóa liên thông mở**: Dùng `schema.org` và `dcterms` giúp hệ thống ngoài, ứng dụng Dữ liệu mở hoặc tác nhân AI qua MCP hiểu ý nghĩa từng trường mà không cần học quy ước nội bộ riêng của nhóm phát triển.

### 1.6. Nếu KHÔNG dùng JSON-LD thì sao?

Theo quyết định kiến trúc trong [ADR 0008 — JSON-LD](../adr/0008-json-ld.md), [ADR 0028 — Tri thức JSON-LD](../adr/0028-tri-thuc-json-ld.md) và [ADR 0029 — RAG theo liên kết](../adr/0029-rag-theo-lien-ket.md):

| Phương án thay thế | Điều gì xảy ra nếu chọn | Lý do VNeGov không chọn |
| :--- | :--- | :--- |
| **1. JSON tự đặt tên trường (custom schema)** | Phải tự nghĩ tên trường nội bộ (`old_wards`, `law_ref`...). Hệ thống ngoài đọc không tự hiểu ngữ nghĩa quan hệ, đổi tên khóa là gãy client, không đạt chuẩn Dữ liệu mở liên kết. | `schema.org` và `dcterms` đã định nghĩa sẵn đúng những khái niệm cần dùng (`areaServed`, `legislation`, `replaces`, `isReplacedBy`). |
| **2. Triple Store riêng (Apache Jena Fuseki + SPARQL)** | Phải chạy thêm một dịch vụ cơ sở dữ liệu RDF, viết truy vấn bằng SPARQL và liên tục đồng bộ dữ liệu hai chiều với PostgreSQL. | Dư thừa hạ tầng. Hệ thống chỉ cần tra cứu theo URI và duyệt đồ thị 1 bước (`expandLinks`), không cần truy vấn đồ thị sâu nhiều tầng. |
| **3. Chỉ dùng SQL JOIN + JSON phẳng** | Mọi liên kết giữa thủ tục, điều luật, địa bàn cũ/mới và hỏi đáp `KT-NNNN` phải viết truy vấn JOIN cứng từng cặp bảng; mất chuẩn URI `/id/...` tự mô tả dùng chung cho Web, MCP và Open Data. | JSON-LD trên nền PostgreSQL vừa giữ sự đơn giản vận hành (1 CSDL duy nhất), vừa có đủ đồ thị liên kết nhẹ cho cả Web, RAG lẫn Open Data. |

*Ghi chú*: VNeGov cũng **chưa cần thư viện `jsonld`** (`compact`/`expand`) vì hiện tại hệ thống chỉ xuất bản một `@context` cố định duy nhất trong `app/server/ld.js`.

---

## Phần 2. Pipeline RAG trong VNeGov

RAG (Retrieval-Augmented Generation) trong VNeGov được thiết kế theo nguyên tắc **"không nguồn thì không nói số, không tự suy diễn pháp lý"** ([ADR 0009 — RAG trích dẫn](../adr/0009-rag-trich-dan.md) và [ADR 0029 — RAG theo liên kết](../adr/0029-rag-theo-lien-ket.md)). Kiến trúc chia làm **2 pha**: pha lập chỉ mục (`syncChunks`) và pha suy luận trực tuyến (`assistant.js` + `rag.js`).

### 2.1. Input của Pipeline RAG

#### A. Input để lập chỉ mục vào kho vector (`api.chunks`)

Được định nghĩa tại `loadSources` và `chunkSources` trong [app/server/rag.js](../../app/server/rag.js) và bảng `api.chunks` trong [app/sql/004_knowledge.sql](../../app/sql/004_knowledge.sql):

- **Mô hình embedding**: `bge-m3` (`EMBED_MODEL`, vector 1024 chiều, giấy phép MIT), nhúng theo lô `BATCH = 32`, giới hạn tối đa `MAX_EMBED_CHARS = 1400` ký tự mỗi chunk (để tránh vượt ngưỡng 512 token làm Ollama 0.12.6 lỗi). Lưu chỉ mục cosine HNSW (`chunks_embedding_idx`).
- **4 loại nguồn đầu vào** (`source_kind IN ('article', 'service', 'area', 'hoi-dap')`):
  1. `article`: Điều luật / phụ lục định dạng `${a.law_number} ${head}. ${a.title}\n${a.text}` (nếu dài hơn 1400 ký tự sẽ tách theo dòng thành các phần `#p1`, `#p2`...).
  2. `service`: Văn bản hóa từ JSON-LD thủ tục thông qua `serviceText` — **chỉ lấy thủ tục đã xuất bản (`status=eq.xuat-ban`)**, tách riêng các mục ghi chú (`x:kind: 'note'`) thành khối `Lưu ý`.
  3. `area`: Chuỗi ghép địa bàn sáp nhập `${a.name} được hình thành từ: ...` (**chỉ lập chỉ mục** cho những địa bàn có bản ghi `legacy_areas`).
  4. `hoi-dap`: Các mục tri thức `KT-NNNN` do Sở phê duyệt (`itemText`: `Hỏi đáp ${item.id}. ${item.title}\n${item.answer}`), **chỉ lấy mục còn hiệu lực** (`replaced_by` là null).

**5 thời điểm kích hoạt đồng bộ lại kho vector (`syncChunks`)**:
1. `seed()` khi máy chủ khởi động ([app/server/index.js](../../app/server/index.js)).
2. `designer.publish()` khi Chuyên viên Sở xuất bản thay đổi thủ tục từ Xưởng ([app/server/designer.js](../../app/server/designer.js)).
3. `approveQuestion()` khi Lãnh đạo Sở duyệt câu trả lời để tạo mục `KT-NNNN` ([app/server/questions.js](../../app/server/questions.js)).
4. `approveDraft()` khi duyệt bản nháp loại `tri-thuc` ([app/server/drafts.js](../../app/server/drafts.js)).
5. `promoteDueVersions()` thông qua `backgroundSync` khi có phiên bản thủ tục mới đến ngày hiệu lực ([app/server/versions.js](../../app/server/versions.js)).

#### B. Input lúc truy vấn trực tuyến (`POST /public/ask`)

Tại [app/server/routes/public.js](../../app/server/routes/public.js), đầu vào của một lượt hỏi gồm:

- **Từ người dùng gửi lên**:
  - `question`: chuỗi 1–500 ký tự.
  - `history`: tối đa 6 lượt hội thoại gần nhất (tin nhắn người dùng `<= 500` ký tự; `token` lượt trợ lý `<= 3000` ký tự và bắt buộc qua xác thực chữ ký HMAC của `turnSigner` để chống giả mạo lịch sử).
  - `wardCode`: mã phường/xã 5 chữ số.
  - `serviceCode` / `prevServiceCode`: mã thủ tục hiện tại hoặc ở lượt ngay trước.
  - `facts`: các thông tin tình huống đã khai (tối đa 10 khóa, ví dụ hoàn cảnh/đối tượng để đánh giá điều kiện thủ tục).
  - `clarifyRounds`: số vòng đã hỏi làm rõ (`0 | 1 | 2`).
  - `replyTo: 'ward'` và `wardReply` (`<= 100` ký tự): khi người dân trả lời câu hỏi chọn phường/xã.
  - `asOf`: ngày giả định để tra cứu ("Xem như ngày", hợp lệ từ `2020-01-01` đến `2040-12-31` qua `parseAsOf`).
- **Từ bộ nhớ đệm tri thức (`loadKnowledge`, tự làm mới mỗi `RELOAD_MS = 30_000` ms)**:
  - `index` (bảng `areas`, `legacy_areas`, danh sách địa danh `areas-vn-names.csv`).
  - `laws` (mốc hiệu lực văn bản pháp luật).
  - `itemLaws` (văn bản gắn với từng `KT-NNNN`).
  - `graph` (đồ thị liên kết dựng bằng `buildGraph(services, items)`).

### 2.2. Sơ đồ và chi tiết từng bước xử lý RAG

```mermaid
flowchart TD
    In["Input POST /public/ask + Cache loadKnowledge"] --> S1{"Buoc 1: Chao hoi, khong biet phuong, hay hoi ten phuong cu-moi?"}
    S1 -- Co --> OutDirect["Tra loi thang, model = null"]
    S1 -- Khong --> S2{"Buoc 2: Biet service va clarifyRounds < 2 va thieu fact?"}
    S2 -- Co --> OutRule["ruleClarify: Hoi lam ro theo cay quy tac"]
    S2 -- Khong --> S3["Buoc 3: withoutPlaces + ghep luot truoc neu isFollowUp"]
    S3 --> S4["Buoc 4: Embed bge-m3 -> match_chunks k=18 -> loc lawInForce asOf -> max 1 area, top 6"]
    S4 --> S5["Buoc 5: expandLinks do thi JSON-LD 1 buoc -> max 8 chunk + datedTexts neu asOf khac hom nay"]
    S5 --> S6["Buoc 6a: LLM Call 1 chi co ANSWER_TOOL"]
    S6 --> Guard1{"checkedAnswer: 1 call, <=2000 ky tu, validateCitations, grounded?"}
    Guard1 -- Dat --> Post["Suy luan serviceCode, gop wardCitation/fieldSources, renumberMarkers, blocks.js"]
    Post --> OutOk["Tra ket qua co can cu + blocks + turn token"]
    Guard1 -- Truot va clarifyRounds < 2 --> S7["Buoc 6b: LLM Call 2 voi HOI_LAI_TOOL, THAM_KHAO_TOOL"]
    Guard1 -- Truot va du 2 vong --> OutNoBasis
    S7 --> Guard2{"Chon aiClarify hop le hoac checkNote sach so/luat?"}
    Guard2 -- Hoi lai hop le --> OutClarify["Tra kind: clarify"]
    Guard2 -- Khong du can cu --> OutNoBasis["Tra kind: no-basis + suggestFrom + note da kiem"]
```

Chi tiết từng bước trong [app/server/assistant.js](../../app/server/assistant.js) và [app/server/rag.js](../../app/server/rag.js):

1. **Bước 1 — Tiền kiểm không gọi LLM (tốc độ cao, chi phí bằng 0)**:
   - Câu chào (`isGreeting`) -> `greeting()` (`kind: 'greeting'`, kèm `sampleQuestions`, `model: null`).
   - Người dân trả lời không rõ phường/xã (`replyTo === 'ward' && isDontKnow`) -> `WARD_HELP_REPLY` (`kind: 'ward-help'`).
   - Nhận diện địa danh qua `findAreas` / `replyMatches`: ngoài phạm vi -> `outsideReply`; xin đổi phường -> `asksWardChange` (`ask-ward`); mơ hồ nhiều quận/phường -> `resolveWard` (`ask-district` hoặc `choose-ward`); chỉ hỏi địa bàn cũ thành phường mới nào -> `onlyAsksWhichWard` trả lời ngay (`model: null`).
2. **Bước 2 — Hỏi làm rõ bằng quy tắc tất định (`ruleClarify`)**:
   - Nếu đã xác định được `knownService`, số vòng hỏi làm rõ `clarifyRounds < 2`, và `nextQuestion(knownRules, facts)` phát hiện còn điều kiện chưa rõ, trợ lý trả ngay câu hỏi trắc nghiệm từ bộ quy tắc (`kind: 'clarify'`, `source: 'rule'`) mà chưa cần gọi LLM.
3. **Bước 3 — Chuẩn hóa câu truy vấn**:
   - `withoutPlaces()` xóa tên địa danh đã khớp và các từ nối xung quanh (`PLACE_BEFORE`: `ở/tại/thuộc`; `PLACE_AFTER`: `cũ/mới`) để tên phường/xã không làm lệch vector tìm kiếm thủ tục.
   - Nếu `isFollowUp()` (`<= 8` từ hoặc mở đầu bằng `nhưng|còn|vậy|thế|nếu`), ghép câu hỏi ở lượt trước (cũng đã lọc địa danh) vào đầu truy vấn.
4. **Bước 4 — Truy xuất vector & Lọc hiệu lực đóng an toàn (`retrieve`)**:
   - Nhúng câu truy vấn qua `bge-m3`, gọi hàm SQL `api.match_chunks(query_embedding, k: 18)` (`3 * 6`; bản thân SQL đã loại `article` có `replaced_by IS NOT NULL`).
   - Lọc từng chunk `article` và `hoi-dap` qua `lawInForce(law, asOf)`. Cơ chế này là **fail-closed (đóng an toàn)**: nếu thiếu `itemLaws` hoặc không xác định được văn bản/hiệu lực thì loại bỏ chunk đó ngay.
   - Giới hạn tối đa **1 chunk `area`** để không chiếm chỗ căn cứ pháp lý, sau đó cắt lấy top `k = 6` (`chosen`).
5. **Bước 5 — Mở rộng đồ thị JSON-LD 1 bước & Du hành thời gian**:
   - `expandLinks()` lấy top 6 chunk làm gốc, duyệt 1 bước theo đồ thị JSON-LD (`service -> article`, `article -> service + hoi-dap`, `hoi-dap -> article + service`).
   - Tiếp tục lọc các node mở rộng qua `lawInForce(law, asOf)`, sắp theo thứ tự ưu tiên `hoi-dap (0) -> article (1) -> service (2)`, gán điểm `origin.score * 0.9`, và khóa trần tổng số đoạn văn đưa vào LLM ở `MAX_CHUNKS_TOTAL = 8`, rồi tải nguyên văn qua `withText`.
   - Nếu `asOf !== todayVN`, gọi `datedTexts()` và `withTexts()` để tráo nội dung chunk `service` bằng phiên bản lịch sử trong `api.service_versions`.
   - Nếu là hỏi nối tiếp có `prevServiceCode`, đưa chunk `service` trực tiếp của thủ tục đó lên đầu danh sách.
6. **Bước 6 — Gọi LLM có cấu trúc & Máy kiểm 2 lớp**:
   - Vận hành qua `agent.chat`: mặc định `qwen3:4b-instruct` (`temperature: 0.2`) đi qua hàng đợi `llmQueue` (chờ tối đa 30s, timeout 60s, `concurrency: 1`); có tùy chọn Claude Haiku 5.5 (`anthropicChat` với `redact()` che PII trước khi gửi ra ngoài).
   - **Lượt gọi LLM 1**: chỉ mở khóa công cụ `ANSWER_TOOL`. Lịch sử trước được đặt gói gọn trong tin nhắn người dùng (`Hội thoại trước (chỉ là ngữ cảnh): ...`) kèm `FOLLOW_UP_RULES`.
   - **Máy kiểm `checkedAnswer` (chốt chặn chống bịa)**:
     - Bắt buộc đúng 1 lệnh gọi `answer`, trường `text` dài `1..2000` ký tự.
     - `validateCitations`: mọi chỉ số nguồn `[n]` đều phải có thật trong tập chunk vừa truy xuất (`byNumber`).
     - `grounded`: cấm dùng số viết bằng chữ (`SPELLED_AMOUNT`), và mọi cặp `số + đơn vị` xuất hiện trong câu trả lời **phải có mặt trong phần văn bản của các chunk đã trích**.
   - **Lượt gọi LLM 2 (khi Lượt 1 trượt máy kiểm & `clarifyRounds < 2`)**: gọi lại với `SECOND_CALL_RULES` và 2 công cụ `[HOI_LAI_TOOL, THAM_KHAO_TOOL]`:
     - Nếu hỏi lại (`aiClarify`): kiểm tra 2–4 lựa chọn, mỗi lựa chọn `<= 80` ký tự, loại bỏ lựa chọn AI tự bịa (`dropInventedOptions`).
     - Nếu vẫn không đủ căn cứ: trả `kind: 'no-basis'` kèm khung `NO_BASIS`, danh sách 2–4 gợi ý gần nhất (`suggestFrom`), và nếu có đoạn tham khảo `note` thì phải qua `checkNote` (loại bỏ ngay nếu dài `> 600` ký tự hoặc lọt bất kỳ `LEGAL_REFERENCE`, `LEGAL_ABBREVIATION`, `NOTE_FIGURES`, `SPELLED_AMOUNT`).
   - **Hậu xử lý khi Lượt 1 đạt**: suy luận `serviceCode` từ chunk `service` trực tiếp (hoặc `prevServiceCode` khi hỏi nối tiếp), kiểm tra câu hỏi quy tắc còn thiếu (`stillMissing`), ghép `wardCitation` và `fieldSources`, đánh lại số thứ tự `[1]..[n]` (`renumberMarkers`), và dựng `blocks` có cấu trúc (`place`, `facts`, `docs`, `steps`, `table`, `basis`, `actions`) trong [app/server/blocks.js](../../app/server/blocks.js) trực tiếp từ JSON-LD chuẩn và `evaluateChecklist`.

### 2.3. Output của RAG đi về đâu?

Pipeline RAG phục vụ **4 đầu ra chính** trong hệ thống:

1. **Cổng Hỏi đáp công dân (`POST /public/ask` -> trang `/hoi-dap`)**:
   - Các trạng thái trả về gồm `'greeting'`, `'ward-help'`, `'ask-ward'`, `'ask-district'`, `'choose-ward'`, `'clarify'`, `'no-basis'`, trả lời trực tiếp địa bàn/ngoài phạm vi, và câu trả lời có căn cứ.
   - Khi có căn cứ: đi kèm `text`, mảng `citations` bám từng `[n]`, `blocks` dựng từ JSON-LD để UI hiển thị thẻ hồ sơ/các bước/lệ phí từ nguồn cấu trúc gốc, `turn` token có chữ ký HMAC cho lượt hỏi tiếp theo, token đọc giọng nói `speech`, đồng thời ghi sự kiện sử dụng vào `api.usage_events`.
   - Khi `'no-basis'`: người dân có nút chuyển câu hỏi lên Sở (chuyển sang hàng việc chuyên viên với lý do `Trợ lý chưa có căn cứ để trả lời`).
2. **Công cụ MCP `hoi_tro_ly` (`POST /internal/mcp/ask` qua `mcpGate` -> [services/mcp/tools.py](../../services/mcp/tools.py))**:
   - Tái sử dụng đúng pipeline RAG này cho các tác nhân AI ngoài, trả thêm `blocks_text` để AI ngoài đọc được toàn bộ khối giấy tờ/bước/lệ phí.
3. **Bản nháp AI cho Chuyên viên Sở (`POST /api/questions/:id/draft-ai` -> `/so/hang-viec`)**:
   - Hàm `draftWithAi` trong [app/server/questions.js](../../app/server/questions.js) gọi `retrieve(token, row.question, 6, gw, laws, today, undefined, { itemLaws })` (lưu ý: gọi theo `itemLaws`, không truyền `graph` mở rộng như luồng công dân) rồi lưu kết quả vào `api.questions.ai_draft` kèm 3 cờ `checkDraft`:
     - `citations`: có ít nhất 1 trích dẫn và mọi trích dẫn đều tồn tại trong kho (`known`).
     - `numbers`: `known && grounded(text, parts.flat())`.
     - `inForce`: mọi điều luật trích dẫn đều còn hiệu lực tại ngày hiện tại.
   - *Chi tiết kỹ thuật hay khi demo màn hình `Soạn trả lời`*: Khi câu hỏi ngoài phạm vi (ví dụ `"bạn biết python không"`), AI từ chối trả lời với `citations` rỗng (`known = false`). Vì `numbers = known && grounded(...)`, cả 2 chip **Căn cứ chưa đủ hoặc không có trong kho** và **Có con số không nằm trong nguồn đã trích** đều sáng đỏ dù câu trả lời không hề chứa con số nào; còn chip **Căn cứ còn hiệu lực** sáng xanh vì điều kiện trên mảng rỗng trả về `true`. Máy kiểm vẫn khóa nút trình Lãnh đạo Sở nếu chưa trích ít nhất một nguồn hợp lệ.
4. **Hỗ trợ chống trùng và gợi ý tri thức trong Hàng việc Sở (`GET /api/questions` và `GET /api/questions/:id`)**:
   - `suggestedKnowledge`: nhúng câu hỏi công dân, gọi `match_chunks(..., k: 12)` lọc các mục `hoi-dap` còn hiệu lực, gợi ý top 3 mục `KT-NNNN` có sẵn để chuyên viên tham khảo.
   - `createSimilar`: nhúng câu hỏi so sánh với các câu hỏi đang mở, nếu độ tương đồng cosine `>= 0.8` thì trả về `similarCount` và top 3 câu gần nhất (`near`) để gom trùng.

*(Ngoài luồng trực tuyến, bộ kịch bản đo kiểm ngoại tuyến nằm tại [app/eval/assistant.js](../../app/eval/assistant.js), kết quả lưu ở `app/eval/results/*.json` và phân tích đối chiếu giữa `qwen3:4b-instruct` với `claude-haiku-5-5` tại [docs/danh-gia/danh-gia-tro-ly.md](danh-gia-tro-ly.md)).*

---

## Phần 3. Bộ câu hỏi Q&A nhanh với Ban giám khảo

### Câu 1: Tại sao nhóm dùng JSON-LD trên PostgreSQL mà không dùng Graph DB / Triple Store chuyên dụng như Apache Jena Fuseki + SPARQL?

- **Trả lời ngắn**: Vì nhu cầu truy vấn của VNeGov chỉ là tra cứu theo URI (`/id/...`) và mở rộng tối đa 1 bước liên kết (`expandLinks`), không phải truy vấn đồ thị đệ quy sâu nhiều tầng. Nếu chạy thêm Fuseki + SPARQL sẽ tăng một dịch vụ phải vận hành, phải học thêm ngôn ngữ truy vấn riêng và liên tục đối mặt bài toán đồng bộ hai chiều với PostgreSQL (`ADR 0008`).
- **Dẫn chứng mã nguồn**: [app/server/ld.js](../../app/server/ld.js), cột `jsonld jsonb` trong [app/sql/004_knowledge.sql](../../app/sql/004_knowledge.sql), `buildGraph` / `expandLinks` trong [app/server/rag.js](../../app/server/rag.js).

### Câu 2: Không dùng JSON-LD mà dùng JSON thường tự đặt tên trường thì có sao không?

- **Trả lời ngắn**: Với nội bộ một app thì vẫn chạy được, nhưng mất 3 giá trị cốt lõi của bài toán Chính quyền số: (1) chuẩn Dữ liệu mở (`schema.org` + `dcterms`) để bên thứ ba/MCP tự hiểu quan hệ mà không phụ thuộc tài liệu nội bộ; (2) cùng một URI `/id/...` phục vụ cả HTML lẫn `application/ld+json`; (3) chuẩn hóa chuỗi kế thừa `replaces` / `isReplacedBy` thống nhất cho cả địa bàn sáp nhập, điều luật và mục tri thức `KT-NNNN`.
- **Dẫn chứng mã nguồn**: `wantsLd` trong [app/server/routes/id.js](../../app/server/routes/id.js), `wardChain` trong [app/web/lib/helpers.js](../../app/web/lib/helpers.js).

### Câu 3: Khi sáp nhập phường/xã mốc 01/07/2025 hoặc luật thay đổi hiệu lực theo thời gian, RAG xử lý thế nào để không trả lời sai?

- **Trả lời ngắn**: Hệ thống tách bạch 3 lớp bảo vệ: (1) `findAreas` / `resolveWard` xử lý địa bàn cũ-mới ở Bước 1 và `withoutPlaces` gọt tên địa danh trước khi tìm vector; (2) `match_chunks` loại sẵn `article` có `replaced_by IS NOT NULL`, còn `lawInForce(law, asOf)` lọc chặt theo ngày `asOf` ở chế độ đóng an toàn (`fail-closed`); (3) nếu `asOf !== todayVN`, `datedTexts` thay văn bản thủ tục bằng bản chụp đúng ngày từ `api.service_versions`.
- **Dẫn chứng mã nguồn**: `LEGACY_END = '2025-07-01'` trong [app/server/ld.js](../../app/server/ld.js), [app/sql/005_match.sql](../../app/sql/005_match.sql), `retrieve` trong [app/server/rag.js](../../app/server/rag.js), [app/server/assistant.js](../../app/server/assistant.js).

### Câu 4: Mô hình nhỏ 4B (`qwen3:4b-instruct`) dễ bịa số liệu hoặc trích dẫn sai. Hệ thống chặn bịa ở đâu ngoài prompt?

- **Trả lời ngắn**: VNeGov **không tin tưởng chỉ bằng prompt**. Câu trả lời LLM Call 1 bắt buộc đi qua máy kiểm tất định `checkedAnswer`: (1) `validateCitations` kiểm tra 100% mã `[n]` phải nằm trong tập chunk đã truy xuất; (2) `grounded` chặn số viết bằng chữ (`SPELLED_AMOUNT`) và đối chiếu từng cặp `số + đơn vị` trong câu trả lời phải tồn tại trong văn bản nguồn đã trích. Chưa kể bảng giấy tờ/bước/lệ phí (`blocks`) hiển thị trên UI được dựng trực tiếp từ JSON-LD gốc chứ không để LLM viết tay.
- **Dẫn chứng mã nguồn**: `checkedAnswer`, `validateCitations`, `grounded`, `checkNote` trong [app/server/assistant.js](../../app/server/assistant.js); [app/server/blocks.js](../../app/server/blocks.js).

### Câu 5: Chỗ nào chứng minh hệ thống làm "Graph + Vector RAG" chứ không phải Vector RAG thuần túy?

- **Trả lời ngắn**: Vector `bge-m3` chỉ tìm top `k = 6` đoạn gần nhất về mặt ngữ nghĩa câu chữ (lấy 18 ứng viên, giữ tối đa 1 `area`, lấy top 6). Ngay sau đó `expandLinks()` chạy đồ thị JSON-LD (`buildGraph`) từ 6 đoạn này để kéo thêm các nút kề 1 bước (`service <-> article <-> hoi-dap`) — ví dụ tìm trúng thủ tục thì tự kéo kèm điều luật quy định và mục `KT-NNNN` đã duyệt, đánh trọng số `0.9` và giới hạn tổng 8 đoạn trước khi đưa cho LLM.
- **Dẫn chứng mã nguồn**: `buildGraph`, `expandLinks`, `MAX_CHUNKS_TOTAL = 8` trong [app/server/rag.js](../../app/server/rag.js) và [ADR 0029](../adr/0029-rag-theo-lien-ket.md).

### Câu 6: Nếu AI tìm mãi vẫn không có căn cứ hoặc người dân hỏi lạc đề, hệ thống xử lý ra sao?

- **Trả lời ngắn**: Nếu Lượt 1 trượt máy kiểm và `clarifyRounds < 2`, Lượt 2 cho phép LLM hỏi làm rõ (2–4 lựa chọn, loại bỏ lựa chọn tự bịa qua `dropInventedOptions`) hoặc đính kèm `note` tham khảo (được `checkNote` lọc sạch ký hiệu luật/con số). Nếu vẫn không đủ căn cứ, hệ thống trả `kind: 'no-basis'` kèm gợi ý (`suggestFrom`) và nút chuyển câu hỏi lên hàng việc chuyên viên Sở (`Trợ lý chưa có căn cứ để trả lời`). Chuyên viên soạn xong trình Lãnh đạo Sở duyệt sẽ sinh mục `KT-NNNN` mới và `syncChunks` lập chỉ mục ngược lại cho lần hỏi sau.
- **Dẫn chứng mã nguồn**: [app/server/assistant.js](../../app/server/assistant.js), `approveQuestion` trong [app/server/questions.js](../../app/server/questions.js), [ADR 0028](../adr/0028-tri-thuc-json-ld.md).

### Câu 7: Tại sao đặt `MAX_EMBED_CHARS = 1400`, `MAX_CHUNKS_TOTAL = 8`, và `llmQueue` concurrency = `1`?

- **Trả lời ngắn**: Đây là 3 giới hạn thực tế phục vụ chạy tự host: (1) `1400` ký tự để phần đoạn văn không vượt ngưỡng 512 token gây lỗi embedding trên `Ollama 0.12.6` với `bge-m3`; (2) `MAX_CHUNKS_TOTAL = 8` khóa trần tổng số đoạn văn đưa vào ngữ cảnh sau bước mở rộng đồ thị 1 bước; (3) `llmQueue` đặt `concurrency = 1` (chờ tối đa 30s, timeout 60s) để tuần tự hóa các lượt gọi LLM, tránh xử lý song song vượt giới hạn tài nguyên máy chủ.
- **Dẫn chứng mã nguồn**: `MAX_EMBED_CHARS`, `MAX_CHUNKS_TOTAL` trong [app/server/rag.js](../../app/server/rag.js); `llmQueue` trong [app/server/llmQueue.js](../../app/server/llmQueue.js).

### Câu 8: Dữ liệu trả qua MCP cho AI ngoài có nhất quán với giao diện người dân không?

- **Trả lời ngắn**: Có. Công cụ `hoi_tro_ly` của MCP gọi qua endpoint nội bộ `/internal/mcp/ask`, chạy đúng cùng một pipeline hỏi đáp RAG như `/public/ask` (thêm `blocks_text` từ `blocks.js`); còn `xem_thu_tuc` và `tra_dieu_luat` đọc thẳng từ endpoint `/id/...` JSON-LD chuẩn duy nhất.
- **Dẫn chứng mã nguồn**: [services/mcp/tools.py](../../services/mcp/tools.py), [app/server/routes/mcp.js](../../app/server/routes/mcp.js), [app/server/routes/public.js](../../app/server/routes/public.js).
