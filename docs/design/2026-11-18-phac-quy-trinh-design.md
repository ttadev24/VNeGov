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
# Thiết kế: Phác quy trình bằng một câu (tab «Quy trình» trong Xưởng)

Ngày: 2026-11-18. Trạng thái: chờ duyệt.

## 1. Ý định

Cán bộ Sở (vai `chuyen-vien-so`) đang soạn một thủ tục trong Xưởng muốn **phác quy trình xử lý nội bộ** của thủ tục đó mà không phải vẽ tay. Họ đưa vào một bộ tài liệu (quyết định công bố TTHC, quy trình nội bộ dạng Word như QĐ 3424, văn bản liên quan) cùng một câu prompt, ví dụ "tạo quy trình cấp bản sao từ sổ gốc cho phường, có nhánh trả lại khi chưa đạt". AI phác một **biểu đồ chia làn theo vai**, nhiều màu, mỗi bước trỏ về câu gốc trong tài liệu. Cán bộ giữ, sửa hoặc bỏ từng bước, rồi gửi Lãnh đạo Sở duyệt (người trong vòng lặp: AI đề xuất, người quyết định).

Lý do: quy trình nội bộ hiện chỉ có dạng bảng Word. Một biểu đồ có vai, thời gian và căn cứ giúp cán bộ thấy ngay ai làm gì, mất bao lâu, bước nào tắc; và cho ban giám khảo thấy "AI đề xuất, người duyệt, mọi con số có nguồn" trên một màn hình.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu (bậc 1, bản này):**
- Tab «Quy trình» trong Xưởng: tải tệp + prompt → AI trả từng bước dần (stream) → biểu đồ chia làn B-v2 → Giữ / Sửa / Bỏ từng bước → gửi duyệt → Lãnh đạo Sở duyệt.
- Mỗi bước có câu trích nguyên văn được máy kiểm; vai và thời gian máy chủ đọc lại từ câu gốc.
- Sửa cấu trúc bằng bảng bên (tên, vai, thời gian, bước kế, nhánh) hoặc prompt thêm; AI chỉ đề xuất phần thay đổi, không đụng bước đã giữ.
- Quy trình đã duyệt lưu kèm thủ tục, tải xuống SVG và PNG.
- Định dạng `luong` đủ để bậc 2 sinh BPMN mà không đổi hình dạng dữ liệu.

**Không làm (bậc 1):**
- Không triển khai lên Flowable; Flowable vẫn chỉ chạy hai quy trình cố định ([ADR 0025](../adr/0025-luong-moi.md), [ADR 0027](../adr/0027-vong-tra-loi-flowable.md)). Sinh BPMN là bậc 2, có ADR riêng.
- Không kéo thả ô hay đi dây bằng tay; vị trí do máy xếp.
- Không tự ghi đè `x:steps` của thủ tục; chỉ đưa gợi ý (mục 6.6).
- Không hiện quy trình nội bộ cho người dân ở bậc 1.

**Phản mục tiêu (làm xong mà vẫn coi là hỏng):**
- Biểu đồ có vai hoặc thời gian mà không có câu gốc và không mang dấu «?».
- AI tự viết con số (giờ, ngày) vào bước.
- Prompt thêm làm đổi một bước cán bộ đã giữ.
- Màu là cách duy nhất để biết vai (người mù màu không đọc được).
- Thêm thư viện vẽ hoặc layout.

## 3. Ràng buộc

- PoF: không thư viện mới; mọi tệp có header Apache-2.0; tài liệu tiếng Việt; README, CHANGELOG `[Unreleased]` cập nhật cùng commit.
- `web/` và `server/` không import lẫn nhau (ESLint). Hàm xếp làn thuần dùng cho cả hai bên thì đặt ở `app/web/lib/` và máy chủ không cần nó (máy chủ chỉ kiểm dữ liệu).
- **Nhà cung cấp AI (người dùng chọn A, 18/11):** Claude mặc định, Ollama `qwen3:4b-instruct` dự phòng (không khoá, `LLM_PROVIDER=ollama`, Claude lỗi hoặc quá `ANTHROPIC_DAILY_CALLS`). Đây là nới phạm vi [ADR 0034](../adr/0034-claude-mac-dinh.md) (vốn để tính năng đọc tài liệu luôn chạy Ollama): ADR 0035 ghi lại. Tài liệu nội bộ cán bộ tải lên được gửi tới Anthropic khi đường Claude bật: tab hiện một dòng riêng tư dưới ô kéo tệp («Tài liệu được gửi tới Claude (Anthropic) để phác; đơn vị chọn Ollama thì tài liệu không rời máy chủ»), README ghi ở mục riêng tư. Không log nội dung; dùng `redact()` như đường Claude hiện có.
- Giao diện theo `DESIGN.md`; bảng màu vai là ngoại lệ có ghi trong `DESIGN.md` (mục 7).
- Tệp vào: như bộ đọc tờ khai (PDF có lớp chữ hoặc .docx, tối đa 10 MB, 50 trang). Thêm: tối đa 5 tệp một lần. Tổng số ký tự sau khi đọc vượt giới hạn của nhà cung cấp đang dùng (Ollama: `READER_MAX_CHARS`, mặc định 18000; Claude: biến mới `SKETCH_MAX_CHARS`, mặc định 120000) thì từ chối `too-long` kèm câu «Tài liệu quá dài. Hãy chọn tệp của đúng quy trình cần phác.» Không tự chọn đoạn. *(Quyết định của người viết: mỗi tệp QT của QĐ 3424 là một quy trình, thường nhỏ.)*

## 4. Các cách đã cân nhắc

**Dùng quy trình sau duyệt vào đâu.** (A) Chỉ tài liệu và sơ đồ; (B) chạy được trên Flowable; (C) A trước, cùng định dạng để làm B sau. **Chọn C**: demo được ngay, không đảo ADR 0025/0027 trước đợt chấm 7/12; B đòi ADR mới và rào chắn để AI không vẽ luồng bỏ bước duyệt (lý do ADR 0010 cấm vẽ BPMN tự do).

**Giao diện.** (A) Trung tính trong khuôn DESIGN.md; (B) mỗi vai một màu rực; (C) nền tối viền neon. **Chọn B, bản B-v2**: thêm lớp trạng thái duyệt, viền đứt cho bước lâu nhất, tổng thời gian, bảng bên với câu gốc. Mockup: `.superpowers/brainstorm/…/mau-sac-v2.html` (không commit; ảnh chụp nên đưa vào `docs/design/mockup/` khi làm).

**Cách sửa cấu trúc.** (A) Chỉ prompt lại, AI phác lại cả bài; (B) kéo thả trên biểu đồ; (C) bảng bên để sửa chính xác + prompt thêm chỉ đề xuất phần thay đổi. **Chọn C**: không mất bước đã giữ, không phải viết kéo thả và đi dây tay.

**Cách vẽ.** (1) Tự vẽ SVG theo lưới làn × cột; (2) React Flow + dagre (MIT); (3) Mermaid (MIT). **Chọn 1**: biểu đồ chia làn bị ràng buộc (vai cố định hàng, thứ tự cố định cột) nên không cần bộ layout tổng quát; không thư viện mới, không thêm dòng `COPYRIGHT.md`; xuất SVG gần như sẵn. React Flow mang phần lớn giá trị ở kéo thả mà ta đã bỏ, dagre không có làn; Mermaid không có swimlane thật và khó gắn trạng thái, khó bấm từng ô.

## 5. Dữ liệu: `luong`

Một JSON, là `body` của bản thảo loại `quy-trinh` và của bản đã duyệt.

```jsonc
{
  "prompt": "Tạo quy trình cấp bản sao từ sổ gốc cho phường, có nhánh trả lại",
  "sources": [{ "id": "s1", "name": "QT01.docx", "sha256": "…", "lines": 212 }],  // dòng chữ nằm ở api.workflow_sources
  "lanes": [{ "id": "mot-cua", "name": "Bộ phận một cửa", "color": 0 }],
  "steps": [{
    "id": "b3",
    "kind": "task",
    "title": "Thẩm định, xử lý hồ sơ",
    "lane": "cong-chuc",
    "time": { "text": "03 giờ làm việc", "hours": 3, "days": null },
    "next": [{ "to": "b4" }],
    "src": { "source": "s1", "from": 42, "to": 42, "quote": "Thẩm định, xử lý hồ sơ | Công chức được phân công xử lý hồ sơ | 03 giờ làm việc" },
    "status": "kept"
  }]
}
```

- `kind`: `start` | `task` | `decision` | `end`. `decision` có 2 đến 4 `next`, mỗi cái có `label` ("Đạt", "Chưa đạt").
- `next[].to` trỏ tới một `id` có thật; nhánh quay lại (tới bước có thứ tự nhỏ hơn) được phép và vẽ nét đứt.
- `time`: máy chủ điền bằng `parseTime` của `app/server/qtnb.js` từ phần câu gốc; ô không phải một số một đơn vị thì `hours` và `days` là `null` và chỉ hiện `text` ("theo giấy hẹn").
- `status`: `ai` (AI đề xuất, có câu gốc đã kiểm), `unsourced` (không có hoặc câu trích không khớp: dấu «?»), `kept` (cán bộ đã giữ), `edited` (cán bộ sửa tay, coi như đã giữ; câu gốc giữ nguyên để tham chiếu).
- `lanes[].color`: chỉ số trong bảng màu vai (mục 7), gán theo thứ tự xuất hiện; cán bộ đổi được.
- Không lưu toạ độ; vị trí tính lại khi vẽ.

## 6. Hành vi

### 6.1 Vào tab

Mỗi thủ tục có tối đa một bản thảo `quy-trinh` đang mở (`nhap`, `cho-duyet`, `tra-ve`): tạo bản thứ hai trả 409 «Thủ tục đã có một bản phác đang mở» và tab mở bản đó. Ràng buộc bằng chỉ mục duy nhất một phần trên `api.drafts (ref) WHERE kind = 'quy-trinh' AND status <> 'da-duyet'`. *(Quyết định của người viết.)*


Tab thứ ba «Quy trình» cạnh «Thông tin» và «Quy tắc» (`app/web/app/(so)/thiet-ke/page.js`), mở sau lần lưu nháp đầu (giống tab Quy tắc, cùng câu nhắc). Có bản đã duyệt thì hiện bản đó, chỉ đọc, cùng nút «Sửa thành bản mới». Có bản thảo `nhap` hoặc `tra-ve` thì mở bản thảo. Không có gì thì hiện ô kéo tệp + ô prompt.

### 6.2 Phác lần đầu

Mỗi tệp được tải trước bằng `POST /api/designer/services/:code/workflow/sources` (thân tệp thô như `readings`; máy chủ rút chữ và lưu vào `api.workflow_sources`, trả `sha256`). Rồi `POST /api/designer/services/:code/workflow/sketch` (JSON: `prompt`, `sources` là các `sha256`) trả luồng NDJSON giống `readings`:
1. Đọc chữ từ từng tệp bằng đường đọc của `docReader.js` (cùng giới hạn, cùng lỗi «không phải PDF/Word thật»), đánh số dòng theo tệp.
2. Gọi AI. Không dùng tool call: cả hai đường trả một đối tượng JSON `{"steps":[…]}` được stream, và máy chủ tách từng bước bằng bộ quét mảng đã có (`createItemScanner` trong `docReader.js`). Mỗi phần tử: `id`, `title`, `lane` (tên vai), `kind`, `next`, `source`, `quote`. Đường Ollama dùng `readerLlm.js` như hiện nay (`format` JSON schema, cùng hàng đợi). Đường Claude là việc mới: hàm stream trong `llmAnthropic.js` dùng `@anthropic-ai/sdk` đã cài (`messages.stream`), cùng khoá, cùng `ANTHROPIC_DAILY_CALLS`, cùng `redact()`; lỗi hoặc quá lượt thì lui về Ollama một lần, báo trong luồng (`provider`) để tab ghi «phác bằng mô hình trên máy». Prompt hệ thống nói: chỉ dùng điều có trong tài liệu, trích nguyên văn, không viết số ngoài câu trích. Ví dụ mẫu lấy từ một quy trình trong `app/data/qtnb/hcm-3424.json`.
3. Mỗi bước nhận về: máy chủ kiểm `quote` bằng `quoteSpan` (`readerChecks.js`). Khớp: điền `src.from/to`. Vai phải xuất hiện trong câu trích (so sau chuẩn hoá NFC, không phân biệt hoa thường); không có thì bước là `unsourced`. Thời gian: tách câu gốc theo « | » (cách `docText` nối ô bảng), lấy ô **duy nhất** mà `parseTime` đọc ra số; không có ô nào hoặc có hơn một ô thì `hours`/`days` là `null` và `text` là ô có chữ «giờ», «ngày» hoặc «hẹn» nếu có. Đủ cả hai thì `status: ai`. *(Quyết định của người viết.)* Không khớp: `status: unsourced`, bỏ `time` số (giữ `text` nếu AI đưa thì cũng bỏ: không có nguồn thì không có số). Gom vai trùng tên (chuẩn hoá NFC, bỏ khoảng trắng thừa) thành một `lane`.
4. Gửi từng bước xuống trình duyệt ngay khi kiểm xong; dòng cuối là `done` kèm lỗi cấu trúc nếu có (mục 6.5).

Trình duyệt vẽ lại biểu đồ mỗi khi có bước mới; bước đang tới hiện khung xương trong làn của nó.

### 6.3 Duyệt từng bước (bảng bên)

Bấm một ô → bảng bên: tên, chip vai (màu), thời gian, câu gốc tô vàng phần khớp, kèm tên tệp và số dòng; nút Giữ / Sửa / Bỏ. «Sửa» mở các trường: tên, vai (chọn làn có sẵn hoặc thêm làn), thời gian (chữ; khi bản thảo được tạo hoặc lưu, máy chủ đọc lại số của mọi bước `edited` bằng `parseTime`, nên số không bao giờ do trình duyệt gửi; sửa chữ thì số cũ bị bỏ cho tới khi máy chủ đọc), bước kế và nhãn nhánh, loại (bước / rẽ nhánh). «Bỏ» xoá bước và nối các bước trước tới các bước sau của nó; nếu thành rẽ nhánh mồ côi thì báo lỗi cấu trúc. Bàn phím: dùng đúng bộ phím của bộ đọc tờ khai (`cardKey` trong `app/web/lib/reader.js`): mũi tên đi giữa các bước theo thứ tự, Enter là Giữ, E hoặc F2 là Sửa, Delete là Bỏ. *(Quyết định của người viết: một bộ phím cho cả Xưởng.)*

### 6.4 Prompt thêm

Ô prompt vẫn ở trên. Gửi thêm khi đã có bước: `POST …/workflow/revise` với `luong` hiện tại + prompt mới. AI thấy các bước hiện có (đánh dấu bước `kept`/`edited` là khoá) và chỉ được dùng công cụ `them_buoc`, `sua_buoc` (chỉ bước chưa khoá), `bo_buoc` (chỉ bước chưa khoá), `noi` (đổi `next` của bước chưa khoá, hoặc thêm cạnh mới vào bước khoá chỉ khi cạnh đó tới một bước mới). Máy chủ từ chối lệnh nào chạm bước khoá. Bước mới và bước bị sửa mang `status: ai` hoặc `unsourced` như mục 6.2. Prompt thêm không cần tài liệu mới; có thể kèm tệp mới (thêm vào `sources`).

### 6.5 Rào chắn trước khi gửi duyệt

«Gửi Lãnh đạo duyệt» mở khi mọi bước là `kept` hoặc `edited` và máy chủ không còn lỗi cấu trúc:
- đúng một `start`, ít nhất một `end`, mọi `next.to` tồn tại;
- mọi bước tới được từ `start` và tới được một `end`;
- `decision` có 2 đến 4 nhánh, mỗi nhánh có nhãn;
- mỗi bước thuộc một làn có thật; không có làn rỗng (làn rỗng tự bỏ);
- tối đa 40 bước, 8 làn (ngoài giới hạn thì báo, không vẽ thu nhỏ vô hạn).

Lỗi hiện thành danh sách trên tab như rào chắn xuất bản hiện có (BFF trả, giao diện hiển thị).

### 6.6 Duyệt và sau duyệt

- Dòng chữ của tài liệu: bảng mới `api.workflow_sources (sha256 PK, name, lines jsonb, created_by, created_at)`, theo mẫu `api.service_readings`, chỉ BFF đọc ghi. `revise` kiểm câu trích mới, bảng bên và hàng việc Lãnh đạo đọc câu gốc từ đây; không phải tải tệp lại. *(Quyết định của người viết; thân bản thảo giữ nhỏ dưới giới hạn 256 KB của `/api/drafts`.)*
- **Cổng câu trích (máy chủ).** Lúc gửi duyệt và lúc duyệt, `workflowErrors` (`app/server/drafts.js`) từ chối mọi bước có `src.quote` mà câu đó không có trong tài liệu đã lưu (so trên các dòng đã qua `redact()`, như lúc phác) hoặc không nằm trên các dòng `src.from..to` bước ghi: một câu thật nhưng dòng giả cũng sai như câu giả. Bước không có câu trích hoặc không có khoảng dòng không đòi gì (đó là bước «?»). Một lần đọc `workflow_sources` theo `sha256=in.(…)`. Giao diện không tự so khớp: bảng bên (cả ở hàng việc Lãnh đạo) luôn hiện các dòng đã lưu `from..to` lấy từ `GET /api/designer/workflow/sources/:sha256`, và cổng này là phán quyết duy nhất. Cán bộ Sở thấy dòng chưa che của tài liệu do cán bộ Sở tải lên, cùng mức lộ như dòng đã lưu của bộ đọc tờ khai.
- Gửi duyệt dùng bảng `api.drafts` với `kind = 'quy-trinh'`, `ref` = mã thủ tục, cùng vòng Flowable `duyet-ban-thao`, cùng các route `/api/drafts/:id/submit|approve|return`. Cần migration: thêm `'quy-trinh'` vào CHECK của `api.drafts.kind` và `api.approval_events.kind`; thêm nhánh `quy-trinh` trong RPC `approve_draft`, trong `draftErrors` (`app/server/drafts.js`, gọi rào chắn mục 6.5) và trong `DRAFT_KIND` của `app/web/lib/approvals.js`.
- Duyệt: ghi vào bảng mới `api.service_workflows (service_code PK → api.services, body jsonb, approved_by, approved_at, draft_id)`, ghi sổ duyệt (băm nội dung như các loại khác). Người duyệt khác người soạn (CHECK có sẵn).
- Hàng việc của Lãnh đạo Sở hiện bản thảo `quy-trinh` với biểu đồ chỉ đọc, cùng bảng bên chỉ đọc (xem câu gốc) và nút Duyệt / Trả về có lý do.
- Sau duyệt: nút «Tải SVG» (chính phần tử SVG, nhúng font chữ hệ thống, tiêu đề, nguồn và ngày duyệt ở chân) và «Tải PNG» (vẽ SVG lên canvas ở 2x). Không có PDF ở bậc 1.
- Gợi ý `x:steps`: bảng nhỏ dưới biểu đồ liệt kê các bước của làn có tên chứa «một cửa» (bước người dân gặp), nút «Đưa vào các bước của thủ tục» điền vào tab Thông tin như một thay đổi nháp thường; cán bộ tự lưu.

## 7. Giao diện

- Bố cục theo mockup B-v2: dải prompt + chip tệp ở trên; biểu đồ bên trái; bảng bên 280–320px bên phải; dưới 1024px bảng bên thành ngăn trượt dưới (cùng quy ước một ô một lúc như bộ đọc tờ khai).
- Biểu đồ: cột nhãn làn 112px nền màu vai, chữ trắng, kèm số bước; ô làn nền nhạt cùng tông; ô bước nền màu vai, chữ trắng, góc `--r-sm`, chip thời gian; rẽ nhánh là hình thoi nền `--ink`; mũi tên gấp khúc màu `--ink-2`, nhánh quay lại nét đứt đi dưới đáy làn; nhãn nhánh trên mũi tên.
- Dấu trạng thái (góc phải trên mỗi ô): ✓ `--ok` = đã giữ hoặc sửa; «AI» nền `--ink` = AI đề xuất chưa xem; «?» viền `--warn` = không có câu gốc. Không chỉ dựa vào màu: mỗi dấu có chữ hoặc ký hiệu và `aria-label`.
- Bước lâu nhất (theo `hours` quy đổi: 1 ngày = 8 giờ; chỉ tính bước có số) có viền đứt `--ink`; chân biểu đồ ghi tổng giờ làm việc của đường chính (đường từ `start` tới `end` đi theo nhánh đầu của mỗi `decision`) và "chưa tính N bước không có số".
- **Bảng màu vai** (thêm mục mới trong `DESIGN.md`, chỉ dùng trong biểu đồ quy trình): 8 cặp đậm/nhạt, mỗi màu đậm đạt tương phản 4.5:1 với chữ trắng; đề xuất: tím `#6d28d9`/`#f5f0ff`, xanh trời `#0369a1`/`#eef8ff`, ngọc `#047857`/`#ecfdf5`, hổ phách `#b45309`/`#fffaf0`, hồng `#be185d`/`#fdf2f8`, chàm `#4338ca`/`#eef2ff`, xanh mòng két `#0f766e`/`#f0fdfa`, nâu đỏ `#9a3412`/`#fff7ed`. Tương phản với chữ trắng đã tính: 7.1, 5.9, 5.5, 5.0, 6.0, 7.9, 5.5, 7.3. (Màu mockup `#0284c7` 4.1, `#059669` 3.8, `#d97706` 3.2 không đạt 4.5:1 với chữ 12px, nên đẩy đậm hơn.) Đỏ `--accent` không nằm trong bảng màu vai.
- Không emoji; icon từ `@phosphor-icons/react` (kẹp giấy cho chip tệp).
- Trình đọc màn hình: SVG có `role="group"` và `aria-label` tóm tắt (không dùng `role="img"`: nó giấu các nút bước mà bàn phím phải tới được); kèm một danh sách có thứ tự, ẩn khỏi mắt, liệt kê từng bước "Bước 3, Công chức được phân công, 3 giờ, đã giữ, tiếp theo Bước 4" (bản thay thế văn bản cho biểu đồ).
- Chạy checklist `DESIGN.md` mục 8 trước khi xong.

## 8. Xếp chỗ (thuần, có test)

Hàm `layoutLuong(luong) → { lanes:[{id,y,h}], nodes:[{id,x,y,w,h,col,row}], edges:[{from,to,points,back,label}] }` trong `app/web/lib/luongLayout.js`:
- Hàng = thứ tự làn trong `lanes`.
- Cột = hạng sau sắp xếp topo, bỏ cạnh quay lại (cạnh tới bước đã thăm trong DFS từ `start`). Bước cùng làn cùng cột thì đẩy cột của bước sau thêm 1.
- Cạnh thường: gấp khúc ngang–dọc–ngang giữa tâm phải ô nguồn và tâm trái ô đích. Cạnh quay lại: đi xuống đáy làn nguồn, chạy ngang, lên ô đích; `back: true` để vẽ nét đứt.
- Test (`luongLayout.test.js`, `node --test` như các test khác): chuỗi thẳng; một rẽ nhánh hai nhánh gặp lại; một cạnh quay lại; hai bước cùng làn cùng hạng; 40 bước không chồng ô.

## 9. Kiểm thử và đánh giá

- Máy chủ: test cho kiểm câu trích và đọc thời gian, gom vai, rào chắn cấu trúc (mục 6.5), từ chối lệnh revise chạm bước khoá, migration (`test-sql.sh`).
- Web: test reducer trạng thái tab và `layoutLuong`.
- E2E (`e2e.sh`): tải `test-fixtures/` một tệp QT mẫu → phác (AI giả lập như các e2e bộ đọc) → giữ mọi bước → gửi duyệt → duyệt bằng tài khoản Lãnh đạo → tải SVG.
- Đánh giá AI (thêm vào `app/eval/`, không chặn CI): 5 quy trình trong `hcm-3424.json` dựng lại thành tệp Word; đo tỉ lệ bước tìm đúng (so tên bước), tỉ lệ vai đúng, tỉ lệ bước có câu gốc, ở cả Claude và Ollama. Ghi kết quả vào `docs/danh-gia-tro-ly.md` hoặc tài liệu mới cùng chỗ.

## 10. Tài liệu đi kèm

- ADR mới `docs/adr/0035-phac-quy-trinh.md`: chọn tự vẽ SVG thay React Flow/Mermaid; quy trình bậc 1 không chạy trên Flowable; nới phạm vi ADR 0034 để phác quy trình chạy Claude mặc định (ghi chú vào ADR 0034 trỏ sang 0035).
- `SKETCH_MAX_CHARS` có mặc định nên `scripts/init-env.sh` không phải ghi; README mục cấu hình thêm một dòng.
- `DESIGN.md`: mục bảng màu vai, thành phần «Biểu đồ quy trình».
- README: dòng tính năng trong Xưởng, hạn chế đã biết (mô hình 4B có thể bỏ sót nhánh; chỉ đọc PDF có lớp chữ).
- CHANGELOG `[Unreleased]`.
- `docs/architecture.md`: thêm `service_workflows` vào sơ đồ SQL.

## 11. Để người làm quyết

- Tên chính xác các route, tên công cụ AI, cách chia component trong `thiet-ke/`.
- Hằng số khoảng cách, cỡ ô, độ dày mũi tên (theo mockup).
- Prompt hệ thống cụ thể và ví dụ mẫu lấy quy trình nào.
- Thứ tự commit và chia PR (gợi ý: dữ liệu + máy chủ; layout + vẽ; tab + duyệt; tài liệu).
