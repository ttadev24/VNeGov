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
# Xưởng thành màn agent: trợ lý dựng thủ tục có dấu vết, thiết kế

Ngày 24/11/2026. Thay phần R3, R4 của [thiết kế bảng rà](2026-11-24-xuong-bang-ra-design.md); R0, R1, R2 của thiết kế đó giữ nguyên.

## 1. Vì sao làm

Tối 24/11 nhóm test tay bản gộp R1 (#137) và R2 (#138) bằng một mã ngoài danh mục (`9.000001`) và hai tệp mẫu. Người làm sản phẩm vẫn lúng túng ở gần như mọi bước: không biết dòng đỏ là lỗi hay bình thường, không hiểu vì sao "đủ 7 bước" mà vẫn "thiếu bước kết thúc", bảng ghi «Còn 2 việc» nhưng liệt kê 6 dòng, lỗi «giấy tờ bắt buộc» nằm ở thẻ Thông tin trong khi thẻ Giấy tờ ghi «Đã rà». Sổ lỗi đầy đủ ở mục 9.

Người dùng đích là công chức Sở, phần lớn trung niên và lớn tuổi; người xem demo là giám khảo và khán giả không chuyên. Cả hai nhóm cần **thấy AI đang làm gì và vì sao**, không chỉ thấy kết quả. Vì vậy Xưởng đổi từ "bộ biểu mẫu nhiều thẻ" thành **một màn agent**: chuyên viên nói việc cần làm, «Trợ lý dựng thủ tục» làm từng bước ngay trước mắt, mỗi bước có dấu vết thật (công cụ, kỹ năng, nguồn), còn người vẫn là người rà và chốt.

Phong cách lấy cảm hứng từ Mastra Studio (dòng dấu vết, thẻ công cụ) và Claude (chat chữ hiện dần, kết quả hiện ở khung bên cạnh). Toàn bộ là code của nhóm; không dùng Mastra làm framework.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**
- Một chuyên viên lần đầu mở Xưởng đi được từ tài liệu tới gói trình duyệt chỉ bằng: thả tệp, gõ một câu, rà từng thứ AI đưa ra.
- Người xem không chuyên nhìn màn hình hiểu được AI vừa làm gì, dựa vào đâu, và chỗ nào người phải quyết.
- Mỗi việc agent làm để lại dấu vết thật, xem lại được sau khi tải lại trang và sau này ở màn duyệt.
- Agent tự phát hiện và tự sửa lỗi cấu trúc thường gặp (thiếu bước kết thúc) thay vì để người dùng mắc kẹt.
- Sơ đồ quy trình kéo thả được: bày lại, nối mũi tên, thêm bước, máy kiểm ngay.
- Chạy được hoàn toàn offline với `qwen3:4b-instruct`, và lần demo nào cũng ra cùng một chuỗi việc.

**Không làm**
- Không dùng Mastra hay framework agent bên ngoài; không viết lại phần AI đang chạy.
- Không cho agent tự quyết bước kế tiếp (vòng lặp tự do); agent chạy theo kịch bản cố định.
- Không cho sửa kỹ năng hay cấp công cụ trên giao diện; chỉ sửa trong repo qua PR.
- Không đổi luồng duyệt bốn mắt và gói duyệt ([ADR 0036](../adr/0036-goi-duyet-thu-tuc.md)).
- Không làm tour hướng dẫn phủ màn hình.
- Không làm lại các màn khác của khu cán bộ (Hàng việc, Kho tri thức, Điều hành) trong đợt này.

**Phản mục tiêu**, những điều khiến thiết kế thất bại dù chạy được:
- Một đề xuất AI chưa được người rà mà vẫn lọt vào gói trình.
- Dấu vết bịa: hiện "suy nghĩ" mà mô hình không hề có, hoặc nêu một nguồn agent không thực sự dùng.
- Người dùng mất công rà vì tải lại trang hay đóng tab.
- Agent ghi thẳng vào bản đã duyệt, hoặc làm việc ngoài các công cụ được cấp.
- Demo chung kết hỏng vì mạng hay vì mô hình đi lạc.
- Thao tác chỉ làm được bằng chuột kéo thả (người dùng bàn phím, trình đọc màn hình bị bỏ lại).

## 3. Ràng buộc

- Mốc: giám khảo rà repo 7–9/12/2026; chung kết sau 9/12. Phần trước 7/12 phải đủ 50 điểm PoF (CLAUDE.md).
- Mô hình mặc định trên máy là `qwen3:4b-instruct` qua Ollama, `READER_MAX_CHARS` 18 000 ký tự; Claude chỉ dùng khi có `ANTHROPIC_API_KEY` ([ADR 0034](../adr/0034-claude-mac-dinh.md)). Bản instruct không sinh "dòng suy nghĩ".
- Mọi thư viện mới phải có giấy phép OSI tương thích Apache-2.0, có dòng trong `COPYRIGHT.md` và mục «Giấy phép» của README, và một ADR.
- Giao diện theo `DESIGN.md` (token, Be Vietnam Pro, một nút chính mỗi màn, chế độ «Chữ lớn», trợ năng). Đổi thiết kế thì sửa `DESIGN.md` trước.
- `web/` và `server/` không import lẫn nhau (ESLint).
- Không lưu nội dung tài liệu gốc người dùng thả vào; chỉ tên tệp và mã băm (như `service_readings`).

## 4. Các cách đã cân nhắc

**Cách 1: màn agent trên nền R2** (đã chọn). Merge #137; sửa tối thiểu rồi merge #138; bảng rà của R2 trở thành cột phải "thủ tục đang hình thành" và được sửa lỗi ngay trong thiết kế mới; máy chủ thêm bộ điều phối agent gói các hàm sẵn có thành công cụ. Được: tận dụng phần đã chạy (màn riêng `?phan=`, route «Làm lại từ đầu», danh sách có tìm và lọc), làm và merge từng phần trước 7/12. Mất: phải tách `page.js` (1 094 dòng) trong lúc làm.

**Cách 2: đóng #138, viết màn agent từ đầu trên `main` + R1.** Không phải sửa thứ sắp thay, nhưng bỏ khoảng 1 800 dòng còn dùng được và rủi ro không có bản chạy được trước 7/12.

**Cách 3: thêm tab agent, giữ Xưởng cũ.** Nhanh nhưng có hai cách làm song song cho cùng một việc, rối hơn hiện nay; trái mục tiêu.

Các lựa chọn con đã chốt với chủ dự án:

| Chủ đề | Đã chọn | Đã loại và vì sao |
|---|---|---|
| Vai của chat | Chat là cách làm việc chính với AI | Chat phụ bên cạnh: AI vẫn là phần phụ, ít "wow" |
| Kiểu agent | Theo kịch bản cố định, dấu vết thật; mở đường cho chat tự do khi có Claude | Agent tự quyết: cần Claude, đi lạc với 4b, demo mỗi lần mỗi khác |
| Ai định nghĩa công cụ, kỹ năng | Lập trình viên, trong repo, qua PR | Quản trị trên web: cấp quyền không qua rà, thêm vai và migration |
| Bố cục | Hai cột (chat trái, thủ tục phải); thu về một cột dưới 1280px hoặc khi «Chữ lớn» | Một cột luôn: mất toàn cảnh khi chiếu; ngăn phụ bên phải: AI thành phụ |
| Kéo thả | Đổi cả cách bày lẫn nội dung, kèm chế độ Danh sách | Chỉ đổi cách bày: kéo thả thành trang trí; agent nhận xét từng thao tác: chậm, hay sai với 4b |
| Lưu lượt chạy | Lưu đầy đủ, giữ 90 ngày | Chỉ trong phiên: mất khi tải lại; lưu tóm tắt: Lãnh đạo không xem được lý do |
| Phạm vi làm gọn | Xưởng, cộng màn duyệt của Lãnh đạo (sau 7/12) | Toàn khu cán bộ: quá lớn, chưa có test cho các màn khác |

## 5. Khái niệm

- **Công cụ** (tool): một việc máy làm được, có đầu vào, đầu ra khai báo bằng JSON Schema, và quyền ghi rõ ràng (chỉ đọc, ghi đề xuất, ghi bản nháp). Mỗi công cụ là một module JS trong `app/server/agent/tools/`, bọc một hàm sẵn có; không công cụ nào ghi vào bản đã duyệt hay gọi route duyệt.
- **Kỹ năng** (skill): một gói hướng dẫn cộng ví dụ mẫu dạy agent làm một loại việc, là tệp `app/server/agent/skills/<ten>/SKILL.md` (đầu tệp có `name`, `description`, `tools`; thân là hướng dẫn và ví dụ). Ví dụ QĐ 3424 đang nạp cứng trong `workflowSketch.js` chuyển thành kỹ năng `phac-quy-trinh-qd3424`. Dấu vết ghi tên kỹ năng kèm mã băm nội dung tệp, để biết đúng phiên bản đã dùng.
- **Agent**: tên, nhiệm vụ một câu, danh sách công cụ được cấp, danh sách kỹ năng được nạp, và kịch bản. Khai báo trong `app/server/agent/agents/<ten>.js`. Đợt này có một agent: «Trợ lý dựng thủ tục» (`dung-thu-tuc`).
- **Kịch bản**: chuỗi việc cố định máy chủ điều phối; mỗi việc gọi đúng một công cụ. Việc nào hỏng không làm hỏng các việc sau nếu chúng không phụ thuộc nhau (giống cách bốn dòng tiến độ của «Phác thủ tục» chạy song song hiện nay).
- **Lượt chạy** (run): một lần agent chạy kịch bản cho một thủ tục theo yêu cầu của một người; gồm chuỗi **sự kiện** theo thứ tự.
- **Sự kiện** (event): đơn vị của dấu vết, cũng là đơn vị gửi qua SSE (mục 6.3).

Bộ công cụ ban đầu, tên theo kiểu các công cụ MCP sẵn có (`tra_dieu_luat`, `xem_thu_tuc`):

| Công cụ | Bọc hàm hay route sẵn có | Quyền |
|---|---|---|
| `tra_ma_thu_tuc` | `GET /api/designer/lookup/:code` | chỉ đọc |
| `doc_to_khai` | `POST …/readings` (đọc mẫu tờ khai) | ghi đề xuất (`service_readings`) |
| `phac_quy_trinh` | `workflowSketch.sketch` | ghi bản nháp quy trình |
| `sua_quy_trinh` | `workflowSketch.revise` | ghi bản nháp quy trình |
| `kiem_cau_truc` | `luong.structureErrors` | chỉ đọc, không gọi mô hình |
| `tu_sua_cau_truc` | mới, luật cố định (mục 6.2) | ghi bản nháp quy trình |
| `tra_dieu_luat` | `GET /api/designer/articles` | chỉ đọc |
| `trich_can_cu` | mới, tìm "Điều N … Luật …" trong «Quyết định công bố» (mục 6.10) | chỉ đọc, không gọi mô hình |
| `de_xuat_quy_tac` | `ruleSuggest.suggestRules` | ghi đề xuất (`rule_suggestions`) |
| `kiem_goi` | `bundles.checkBundle` | chỉ đọc |

Bộ kỹ năng ban đầu: `doc-mau-to-khai`, `phac-quy-trinh-qd3424`, `dat-quy-tac-neu-thi` (quy tắc NẾU/THÌ có trích nguyên văn), `tu-sua-cau-truc` (các luật sửa cố định và câu giải thích), `noi-cho-nguoi-lon-tuoi` (văn phong câu chữ agent nói trong chat).

## 6. Thiết kế

### 6.1 Kịch bản của «Trợ lý dựng thủ tục»

Đầu vào: mã thủ tục (hoặc tên và nơi nộp khi mã ngoài danh mục), tối đa 5 tệp có nhãn, và một câu yêu cầu.

1. `tra_ma_thu_tuc`. Mã trong danh mục: điền thông tin chung và giấy tờ. Mã ngoài danh mục: dùng tên và nơi nộp người dùng nhập; agent nói thẳng "Mã này chưa có trong danh mục, nên các mục lệ phí, căn cứ, giấy tờ bắt buộc bạn sẽ điền tay ở bước rà".
2. `doc_to_khai` cho tệp nhãn «Mẫu tờ khai» (nếu có).
3. `tra_dieu_luat` cho căn cứ của thủ tục (từ danh mục hoặc từ «Quyết định công bố»).
4. `phac_quy_trinh` từ các tệp «Quy trình nội bộ». Tệp vượt giới hạn ký tự thì agent dừng việc này, nói rõ giới hạn và cách gỡ (chọn tệp ngắn hơn, hoặc dùng Claude), không thử lại mù.
5. `kiem_cau_truc`, rồi `tu_sua_cau_truc` nếu có lỗi sửa được bằng luật, rồi `kiem_cau_truc` lần nữa. Lỗi còn lại nêu trong chat kèm nút sửa nhanh.
6. `de_xuat_quy_tac` cho tối đa 3 Điều tìm được ở bước 3.
7. `kiem_goi` và một câu tổng kết: "Còn N việc trước khi trình", liệt kê đúng N việc (mục 6.6).

Bước 2, 3 chạy song song sau bước 1; bước 4, 5 sau bước 1; bước 6 sau bước 3; bước 7 cuối cùng. Thứ tự sự kiện trong dấu vết là thứ tự thực xảy ra.

Sau lượt chạy, ô chat vẫn mở. Câu chuyên viên gõ được xử lý như sau: câu về quy trình đi qua `sua_quy_trinh` (như «Gửi yêu cầu thêm» hiện nay); câu khác được trả lời bằng danh sách việc trợ lý làm được. Khi có Claude, đây là chỗ mở rộng sang chat tự do sau này; không làm trong đợt này.

### 6.2 Tự sửa cấu trúc

Lỗi thiếu bước kết thúc xảy ra vì mô hình nhỏ gắn bước cuối là «việc» thay vì «kết thúc». `tu_sua_cau_truc` áp các luật cố định, mỗi luật một câu giải thích lấy từ kỹ năng `tu-sua-cau-truc`:
- Không có bước kết thúc, và có đúng một bước không nối đi đâu: đổi bước đó thành kết thúc.
- Không có bước kết thúc, và có nhiều bước không nối đi đâu: thêm một bước «Kết thúc» và nối các bước đó vào.
- Không có bước bắt đầu: đổi bước đầu tiên (không có mũi tên nào đi vào) thành bắt đầu.
- Mũi tên trỏ tới bước không tồn tại: bỏ mũi tên đó.

Mỗi lần sửa là một sự kiện `tool` có `fix: { rule, before, after }`. Bước được sửa vẫn mang dấu "AI đề xuất, chưa xem" và phải được người «Giữ» như mọi bước khác.

### 6.3 Sự kiện và luồng SSE

Route mới:
- `POST /api/designer/services/:code/agent/runs`: tạo lượt chạy (multipart: tệp, nhãn, câu yêu cầu); trả `{ runId }`. Mỗi người chỉ một lượt đang chạy cho mỗi thủ tục; lượt mới khi lượt cũ còn chạy trả 409.
- `GET /api/designer/agent/runs/:id/events`: `text/event-stream`. Gửi lại mọi sự kiện đã có, rồi các sự kiện mới tới khi xong. Hỗ trợ `Last-Event-ID` để nối lại sau khi rớt mạng hay tải lại trang.
- `POST /api/designer/agent/runs/:id/cancel`.
- `POST /api/designer/agent/runs/:id/answer`: trả lời một sự kiện `ask` (mục 6.10); chỉ người chạy lượt đó.
- `POST /api/designer/agent/runs/:id/messages`: câu chat sau lượt chạy (mục 6.1).
- `GET /api/designer/services/:code/agent/runs?limit=`: các lượt gần đây của thủ tục.

Quyền như các route Xưởng hiện có: chuyên viên đọc và chạy lượt của mình; Lãnh đạo chỉ đọc (màn duyệt, Phòng agent). Cổng giới hạn tốc độ như route phác.

Mỗi sự kiện có `seq` (tăng dần trong lượt, dùng làm `id` của SSE), `at`, `type` và dữ liệu:

| `type` | Dữ liệu chính | Hiện trong chat |
|---|---|---|
| `run.start` | agent, kịch bản, mô hình, tệp (tên, mã băm, nhãn) | dòng đầu lượt |
| `step.start` | `step`, `tool`, `skills[]` | thẻ việc ở trạng thái đang chạy |
| `step.progress` | `step`, chữ ngắn | dòng phụ trong thẻ |
| `step.done` | `step`, tóm tắt kết quả, `sources[]` (tệp và dòng, Điều luật), `fix` nếu có, `ms` | thẻ xong; bấm mở lý do |
| `step.error` | `step`, mã lỗi, câu tiếng Việt, cách gỡ | thẻ lỗi kèm «Thử lại» |
| `say` | chữ agent nói | đoạn chữ hiện dần |
| `ask` | câu hỏi, các lựa chọn (mục 6.10) | thẻ hỏi có nút; lượt chạy chờ |
| `answer` | lựa chọn của người | dòng của người trong chat |
| `run.done` / `run.error` / `run.cancel` | tổng kết | dòng cuối lượt |

Chữ agent nói (`say`) do máy chủ ghép từ kết quả công cụ theo mẫu câu trong kỹ năng `noi-cho-nguoi-lon-tuoi`, không do mô hình tự viết; nhờ vậy câu luôn đúng với việc đã làm. Giao diện vẫn cho chữ hiện dần. "Lý do" trong thẻ là dữ liệu thật của việc đó: câu gốc trong tệp, Điều luật đã đối chiếu, luật kiểm hay luật sửa đã áp. Không có khối "suy nghĩ" bịa.

Các luồng phác hiện có (NDJSON trong `routes/workflow.js`) chạy bên trong công cụ; bộ điều phối đổi chúng thành sự kiện `step.progress`. Route cũ giữ lại cho tới khi giao diện cũ bị gỡ.

### 6.4 Lưu lượt chạy

Migration `034_agent_runs.sql`, chạy lại được:
- `api.agent_runs`: `id`, `service_code`, `agent`, `created_by`, `status` (`chay`, `cho` khi chờ người trả lời, `xong`, `loi`, `huy`), `model`, `provider`, `files` (jsonb: tên, mã băm, nhãn), `prompt`, `started_at`, `ended_at`.
- `api.agent_events`: `run_id`, `seq`, `at`, `type`, `data` jsonb; khoá chính `(run_id, seq)`.
- Như `service_readings`: chỉ BFF (`app_service`) đọc ghi; `app_user` không có quyền.
- Giữ 90 ngày: một hàm xoá lượt cũ hơn 90 ngày, gọi lúc máy chủ khởi động và mỗi ngày một lần. Biến `AGENT_RUN_RETENTION_DAYS` trong `.env`, mặc định `90`.
- «Làm lại từ đầu» (`api.reset_service_draft`) không xoá lượt chạy (đây là nhật ký), nhưng phải xoá `rule_suggestions` và đánh dấu bỏ các `service_readings` chưa áp dụng của thủ tục (lỗi tìm thấy khi test, sửa ở đợt G1).

Một ADR mới ghi quyết định về agent theo kịch bản, sự kiện, SSE và việc lưu lượt chạy.

### 6.5 Màn hình

Từ 1280px trở lên, và khi «Chữ lớn» tắt, màn thủ tục có hai cột:

```
┌ Xưởng › Cấp bản sao từ sổ gốc ─────────── Còn 3 việc trước khi trình [Trình duyệt] ┐
│ Chat (5 phần)                         │ Thủ tục đang hình thành (6 phần)          │
│  Bạn: Dựng thủ tục từ hai tệp này     │  Quy trình  [Sơ đồ | Danh sách]           │
│  ✓ Đọc tờ khai, 5 ô        ▾          │   (Tiếp nhận)→Phân công→…→(Trả kết quả)   │
│  ✓ Phác quy trình, 7 bước  ▾          │  Thông tin ............ Thiếu lệ phí      │
│  ⚒ Tự sửa: thêm bước kết thúc ▴       │  Giấy tờ và tờ khai ... Đã rà             │
│     Luật kiểm: mỗi quy trình cần…     │  Quy tắc .............. Còn 2 đề xuất     │
│  ◌ Đang tra căn cứ…                   │  Chạy thử ............. Không bắt buộc    │
│  [Nhắn cho trợ lý…              ↑]    │                                           │
└───────────────────────────────────────┴───────────────────────────────────────────┘
```

- Cột trái: lượt chạy gần nhất (đọc lại từ `agent_events` khi tải trang), các câu chat, ô nhập. Thẻ việc mở hoặc đóng phần lý do; thẻ lỗi có «Thử lại»; thẻ nào sinh ra thứ cần rà thì có nút mở đúng phần đó ở cột phải.
- Cột phải: các phần của thủ tục (bảng rà của R2 sau khi sửa lỗi ở mục 6.6). Phần đang được agent làm có trạng thái «Đang phác…» và mọc dần khi có kết quả. Bấm một phần thì nội dung phần đó thay chỗ danh sách trong cột phải (`?phan=` giữ nguyên ý nghĩa), có nút quay lại.
- Dưới 1280px hoặc khi bật «Chữ lớn»: một cột. Chat là dòng chính; mỗi kết quả là một thẻ lớn trong chat với nút mở phần đó ở màn riêng; đầu trang có «Xem toàn bộ thủ tục».
- Trang danh sách và màn Bắt đầu của R2 giữ nguyên chức năng. Màn Bắt đầu gộp vào ô chat đầu tiên của thủ tục mới: thả tệp, mã, (tên và nơi nộp khi mã ngoài danh mục), một câu yêu cầu có gợi ý sẵn, nút «Bắt đầu».
- Chuyển động chỉ để kể diễn biến: thẻ việc hiện lần lượt, ô quy trình mọc theo thứ tự, ô vừa được tự sửa sáng lên một lần, thẻ đang chạy có dải sáng. Tắt hết khi `prefers-reduced-motion`.
- Khung chat là vùng `role="log"`; mỗi việc xong được đọc một lần qua vùng trạng thái lịch sự của trang. Mọi nút trong thẻ dùng được bằng bàn phím.
- Bản phác tham khảo (không phải đặc tả điểm ảnh) nằm ở `.superpowers/brainstorm/` trên máy người viết, ngoài repo.

`DESIGN.md` được sửa trước code: thêm mục cho màn agent (hai cột, thẻ việc, thẻ lý do, ô chat, quy tắc thu về một cột, chuyển động), và cho sơ đồ kéo thả.

### 6.6 Sửa các lỗi của bảng rà trong thiết kế mới

- **Số việc** = số dòng việc liệt kê, không phải số thẻ có vấn đề. Mỗi dòng chặn của máy chủ là một việc; mỗi phần còn đề xuất chưa rà là một việc.
- **Gắn đúng phần**: mỗi lỗi của máy chủ mang thêm `part` (máy chủ gắn theo trường bị lỗi): giấy tờ bắt buộc thuộc «Giấy tờ và tờ khai»; căn cứ pháp lý, lệ phí, tên, thời hạn thuộc «Thông tin»; «Các bước giải quyết» thuộc «Quy trình»; lỗi cấu trúc và bước chưa giữ thuộc «Quy trình». Giao diện không đoán phần từ câu chữ.
- Mỗi phần hiện **tất cả** dòng việc của nó, không chỉ dòng đầu.
- «…rồi trình lại» chỉ hiện khi bản đã bị trả về; bản chưa trình bao giờ ghi «…rồi trình».
- Màn chưa có thủ tục không ghi «Không còn việc nào trước khi trình».
- Câu khi tra mã ngoài danh mục: "Mã 9.000001 chưa có trong danh mục quốc gia. Bạn vẫn dựng được: nhập tên thủ tục và nơi nộp ở dưới." (thay «không có trong ảnh chụp đi kèm. Hãy nhập tay để xem thử»).
- «Các bước giải quyết» (chữ cho người dân đọc) có tên mới «Các bước người dân thấy», nằm trong phần Quy trình, kèm một dòng giải thích khác gì sơ đồ và nút «Lấy từ sơ đồ» (thay R4 cũ).

### 6.7 Sơ đồ quy trình kéo thả

- Dùng `@xyflow/react` (React Flow, MIT, bản 13.x lúc viết); ADR riêng; dòng trong `COPYRIGHT.md` và README.
- Thao tác: kéo ô để bày lại; kéo từ chấm nối ở mép ô sang ô khác để thêm mũi tên; chọn mũi tên rồi xoá; kéo một loại bước (Việc, Rẽ nhánh, Cổng người chốt, Bước AI, Kết thúc) từ thanh bên vào sơ đồ; bấm ô để mở khung rà (Giữ, Sửa, Bỏ) như hiện nay; «Xếp lại gọn» chạy lại bộ xếp tự động `luongLayout.js`.
- Mỗi thay đổi chạy `structureErrors` ngay trên trình duyệt; lỗi hiện trên ô hay mũi tên liên quan kèm sửa nhanh khi có (cùng luật mục 6.2).
- Toạ độ ô lưu trong thân bản nháp quy trình: mỗi bước có thêm `pos: { x, y }` (không bắt buộc). Bước không có `pos` được bộ xếp tự động đặt. `toBpmn.js` bỏ qua `pos`. Kiểm tra `pos` ở `luong.js` (số hữu hạn, trong giới hạn).
- **Chế độ Danh sách** (thay tab Danh sách của R3 cũ): cùng các thao tác (đổi loại bước, đổi bước kế, thêm, xoá, đổi thứ tự) bằng nút và ô chọn, dùng được hoàn toàn bằng bàn phím và trình đọc màn hình. Chế độ «Chữ lớn» mở Danh sách mặc định.
- Bước do agent vừa thêm hoặc sửa mọc ra có hiệu ứng (mục 6.5).

### 6.8 Phòng agent

Trang chỉ đọc mới trong khu cán bộ Sở (mục mới ở cột trái, ai trong Sở cũng xem được):
- Danh sách agent; mỗi agent: nhiệm vụ, công cụ được cấp (kèm quyền), kỹ năng được nạp (bấm xem nội dung `SKILL.md` và mã băm), kịch bản dạng chuỗi bước.
- Các lượt chạy gần đây: ai, lúc nào, thủ tục nào, mô hình nào, kết quả; bấm mở dấu vết đầy đủ (cùng thẻ như trong chat).
- Dữ liệu agent, công cụ, kỹ năng đọc từ registry trên máy chủ qua `GET /api/agents`; không có thao tác sửa.

### 6.9 Màn duyệt của Lãnh đạo

Trên màn duyệt gói, mỗi phần có thêm khối «AI đã làm gì»: các việc agent làm cho phần đó (từ lượt chạy gần nhất trước khi trình), nguồn đã dùng, và những gì chuyên viên đã đổi so với đề xuất (Giữ nguyên, Sửa, Bỏ). Chỉ đọc. Không đổi luồng duyệt.

### 6.10 Chi tiết đã chốt sau vòng rà của người làm

Các điểm dưới đây là quyết định của người viết thiết kế (đánh dấu **[NV]**) hoặc của chủ dự án (đánh dấu **[CDA]**), trả lời các câu người làm hỏi khi đọc bản nháp.

- **Chạy lại trên thủ tục đã có quy trình đang soạn** [CDA]: agent hỏi trước khi làm gì: «Thủ tục này đã có quy trình đang soạn (N bước đã giữ). Phác lại từ đầu, hay chỉ làm các phần còn thiếu?». «Phác lại từ đầu» thay bản nháp quy trình cũ (bản cũ còn trong dấu vết của lượt trước). «Làm phần còn thiếu» bỏ qua bước 4 (phác), chỉ chạy kiểm cấu trúc, tự sửa, và các việc cho phần chưa có (tờ khai chưa đọc, quy tắc chưa đề xuất). Câu hỏi là một sự kiện `ask` trong dấu vết, có hai nút; lượt chạy chờ ở đó (trạng thái `cho`) tới khi người trả lời.
- **Thấy lượt chạy của người khác** [CDA]: mọi chuyên viên mở thủ tục đều thấy lượt chạy gần nhất của bất kỳ ai, ghi rõ ai chạy và lúc nào; Lãnh đạo thấy tất cả. Đề xuất chưa rà trong lượt đó vẫn chỉ người chạy mới «Dùng» hay «Bỏ» được (giữ quy tắc của R1); người khác thấy chúng ở dạng chỉ đọc với dòng «Đề xuất của <tên>, chỉ người đó rà được», và muốn có đề xuất của riêng mình thì chạy lượt mới. Luật 409 chỉ áp cho lượt đang chạy của chính người đó.
- **Ai ghi kết quả** [NV]: máy chủ ghi. Bộ điều phối ghi bản nháp và đề xuất bằng chính các đường ghi BFF đang dùng (`api.drafts`, `services.draft`, `service_readings`, `rule_suggestions`), để kết quả còn sau khi tải lại và để dấu vết khớp với thứ đã ghi. Trong lúc agent làm một phần, phần đó ở trạng thái «Đang phác…» và giao diện khoá sửa phần đó; phần khác vẫn sửa được. Bản nháp có phần `cho-duyet` thì không chạy được lượt mới (409, như reset).
- **Bước 1 tạo thủ tục** [NV]: route tạo lượt chạy ghi `services.draft` (và tạo dòng `services` cho mã mới) trước khi bắt đầu, như trình duyệt đang làm khi lưu lần đầu. Giá trị lấy từ gói quốc gia không phải đề xuất AI, nên không mang dấu "cần rà"; giá trị do mô hình sinh mới mang dấu đó.
- **Căn cứ cho mã ngoài danh mục** [NV]: thêm công cụ `trich_can_cu` (không gọi mô hình): tìm các cụm "Điều N … Luật/Nghị định/Thông tư …" trong tệp nhãn «Quyết định công bố» rồi đối chiếu với `law_articles`. Không tìm được thì agent nói "Chưa tìm thấy căn cứ trong tài liệu; bạn chọn căn cứ ở phần Thông tin" và bước 6 bỏ qua. Bộ nhãn giữ nguyên ba nhãn hiện có. Thêm kỹ năng `trich-can-cu`.
- **«Thử lại»** [NV]: nối tiếp vào cùng lượt chạy (cùng `runId`, `seq` chạy tiếp, trạng thái từ `loi` về `chay`). Tệp của lượt chạy được giữ trong bộ nhớ máy chủ tới `AGENT_FILE_TTL_MINUTES` (mặc định `120`, như `TRIAL_MAX_AGE_MINUTES`); hết hạn thì thẻ lỗi xin thả lại tệp.
- **Câu chat sau lượt chạy** [NV]: không phân loại bằng mô hình. Ô chat sau lượt chạy ghi rõ «Nhờ trợ lý sửa quy trình», mọi câu đi qua `sua_quy_trinh`. Câu không sửa được quy trình thì công cụ trả lỗi như hiện nay và agent nói các việc nó làm được.
- **Ghi nhận Giữ, Sửa, Bỏ cho màn duyệt** [NV]: không thêm bảng. G7 dựng lại bằng cách so giá trị trong sự kiện `step.done` của lượt chạy với giá trị trong gói đã trình (theo từng bước, ô tờ khai, quy tắc). Vì vậy G2 phải ghi trong `step.done` đủ giá trị AI đề xuất (bước quy trình, ô tờ khai, quy tắc), không chỉ tóm tắt.
- **Luật kiểm trên trình duyệt** [NV]: giữ ranh giới `web/` và `server/`. `structureErrors` và các luật tự sửa có một bản trong `web/lib/`, kèm một tệp ca kiểm dùng chung dạng JSON (`app/test-fixtures/luong-cases.json`, khai báo trong `REUSE.toml`) mà test của cả hai phía cùng chạy, để hai bản không lệch nhau.
- **Thời hạn giữ** [NV]: lượt chạy gắn với một gói đã trình (`agent_runs.bundle`, ghi lúc trình) không bị xoá sau 90 ngày; chỉ lượt không gắn gói mới bị xoá.
- **Trích dẫn trong sự kiện** [NV]: `sources[]` chỉ chứa tham chiếu (mã băm tệp và số dòng, hoặc mã Điều luật). Câu gốc được đọc lúc hiển thị từ `workflow_sources` hay `law_articles`, như khung «Câu gốc» hiện nay. Tờ khai không lưu dòng gốc, nên thẻ «Đọc tờ khai» chỉ nêu tên tệp và các ô đã đọc.

## 7. Chia đợt

Mỗi đợt là một nhánh, một PR, CI, merge commit; thay đổi người dùng thấy được ghi vào `CHANGELOG.md` mục `[Unreleased]` trong cùng commit.

**Trước 7/12**
- **G0** (ngay): merge #137 (R1).
- **G1 `fix/xuong-bang-ra-gop`** trên nhánh của #138: gộp `main` sau G0 (giải xung đột như bản thử ngày 24/11: `checkBundle` giữ cả `pending` lẫn `returnReason`); sửa e2e «an unreviewed form reading survives a reload» dùng `openPart` thay `openStep`; `reset_service_draft` xoá `rule_suggestions` và đánh dấu bỏ `service_readings` chưa áp dụng (kèm SQL test); merge #138.
- **G2 `feat/xuong-agent-loi`** (máy chủ): registry công cụ, kỹ năng, agent; bộ điều phối kịch bản; `tu_sua_cau_truc`; migration 034 và hàm dọn 90 ngày; các route mục 6.3; gắn `part` cho lỗi gói (mục 6.6); ADR agent. Test đơn vị cho từng công cụ, kịch bản (mô hình giả), luật tự sửa, SSE nối lại bằng `Last-Event-ID`, quyền.
- **G3 `feat/xuong-agent-man`** (giao diện): tách `page.js`; màn hai cột và thu về một cột; khung chat đọc SSE và đọc lại lượt cũ; cột phải là bảng rà đã sửa mục 6.6; màn Bắt đầu gộp vào chat; chữ mới; `DESIGN.md` sửa trước. e2e Xưởng viết lại theo màn mới (mô hình giả như hiện nay).
- **G4 `docs/xuong-agent`** (tài liệu, đẩy thẳng `main`): README (giới thiệu agent, biến `.env` mới, giới hạn đã biết), `docs/architecture.md`, `docs/guides/chuyen-vien-so.md`, CHANGELOG. Xong trước 6/12.

**Sau 7/12, trước chung kết**
- **G5 `feat/xuong-so-do-keo-tha`**: mục 6.7, ADR React Flow, `COPYRIGHT.md`.
- **G6 `feat/phong-agent`**: mục 6.8.
- **G7 `feat/duyet-dau-vet`**: mục 6.9.
- **G8**: đánh bóng chuyển động, kịch bản demo chung kết, chạy thử demo offline ba lần liên tiếp với tệp mẫu.

Khi thiếu thời gian trước 7/12, thứ tự ưu tiên: G0, G1, G2, G4, G3. Repo phải luôn ở trạng thái chạy được và tài liệu khớp code.

## 8. Để người làm tự quyết

- Cấu trúc thư mục bên trong `app/server/agent/`, cách nạp và băm `SKILL.md`, cách phát sự kiện nội bộ (EventEmitter hay hàng đợi trong bộ nhớ) miễn là sự kiện được ghi DB trước khi gửi qua SSE.
- Mẫu câu cụ thể trong `noi-cho-nguoi-lon-tuoi`, miễn là ngắn, xưng "bạn", không thuật ngữ kỹ thuật, và đúng với dữ liệu sự kiện.
- Cách tách `page.js` (gợi ý theo R2: phần nhìn tách ra, logic thuần vào `lib/` có test `node:test`).
- Các luật tự sửa thêm ngoài bốn luật ở mục 6.2, miễn là mỗi luật cố định, có test, có câu giải thích.
- Kiểu dáng chi tiết của thẻ việc và sơ đồ, trong khuôn `DESIGN.md`.

## 9. Sổ lỗi khi test tay (24/11, bản gộp R1 + R2)

| # | Hiện tượng | Nguyên nhân | Xử lý |
|---|---|---|---|
| T1 | Tra mã ngoài danh mục báo đỏ «không có trong ảnh chụp đi kèm. Hãy nhập tay để xem thử» | Câu lỗi của tra mã dùng cho mọi trường hợp | Câu mới (6.6); agent nói rõ ở bước 1 (6.1) |
| T2 | Màn trống ghi «Không còn việc nào trước khi trình» | Đếm việc khi chưa có thủ tục | 6.6 |
| T3 | Quy trình báo «Tài liệu quá dài» với tệp `1-hop-le` | Tệp ~60 000 ký tự, giới hạn Ollama 18 000 | Agent nói rõ giới hạn và cách gỡ (6.1 bước 4); bộ tệp test cần tệp ngắn |
| T4 | Quy tắc báo «chưa có Điều nào» với mã ngoài danh mục | Không có căn cứ | Đúng thiết kế; agent nói trước ở bước 1 |
| T5 | «Cần ít nhất một bước kết thúc» dù đủ 7 bước | Mô hình nhỏ gắn bước cuối là «việc»; giao diện không cho đổi loại bước | Tự sửa (6.2); đổi loại bước bằng sơ đồ và Danh sách (6.7) |
| T6 | «Còn 2 việc» nhưng liệt kê 6 dòng | `todoCount` đếm thẻ | 6.6 |
| T7 | Thẻ Giấy tờ «Đã rà» nhưng lỗi giấy tờ bắt buộc ở thẻ Thông tin | Mọi lỗi «Thủ tục» dồn về Thông tin | `part` từ máy chủ (6.6) |
| T8 | Thẻ Thông tin chỉ hiện lỗi đầu tiên | Chỉ lấy `find` | 6.6 |
| T9 | «…rồi trình lại» với bản chưa trình | Câu cố định | 6.6 |
| T10 | Hai khái niệm «bước» lẫn nhau | Cùng màn, không giải thích | «Các bước người dân thấy» (6.6) |
| T11 | «Làm lại từ đầu» để sót đề xuất R1 (phát hiện khi gộp) | `reset_service_draft` không biết bảng của R1 | G1 |
| T12 | e2e R1 gọi `openStep` đã bị R2 bỏ | Hai PR làm song song | G1 |

## 10. Kiểm chứng

- `cd app && npm test`, `npm run lint`, `uvx reuse lint` (hoặc image `fsfe/reuse` như CI), `./scripts/test-sql.sh` (thêm test cho 034 và cho reset dọn đề xuất), `./scripts/smoke.sh`, `./scripts/e2e-browser.sh` với `xuong.spec.mjs` viết lại.
- Kịch bản agent có test với mô hình giả cho: lượt trọn vẹn, tệp quá dài, mã ngoài danh mục, quy trình thiếu bước kết thúc được tự sửa, một việc lỗi không làm hỏng việc khác, huỷ giữa chừng, nối lại SSE sau khi rớt.
- Chạy thật offline với `qwen3:4b-instruct` và hai tệp mẫu trong `app/web/public/mau/`: ba lượt liên tiếp ra cùng chuỗi việc, quy trình có bước kết thúc, «Còn N việc» khớp số dòng.
- Test tay lại luồng của ngày 24/11 (mã `9.000001`) bằng màn mới; mọi dòng T1–T12 được kiểm.
- Trợ năng: đi hết luồng chỉ bằng bàn phím; chế độ «Chữ lớn» ra một cột; `prefers-reduced-motion` tắt chuyển động.
