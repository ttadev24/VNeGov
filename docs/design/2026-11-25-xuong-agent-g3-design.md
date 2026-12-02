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
# Xưởng thành màn agent, đợt G3: giao diện, thiết kế

Ngày 25/11/2026. Chi tiết hoá đợt G3 của [thiết kế màn agent](2026-11-24-xuong-agent-design.md) (gọi tắt là «thiết kế agent»). Chỗ nào tài liệu này khác thiết kế agent thì tài liệu này thắng; chỗ nào không nói tới thì giữ như thiết kế agent.

## 1. Vì sao làm

Đợt G2 (PR #140) đã có «Trợ lý dựng thủ tục» chạy phía máy chủ: mười công cụ, kịch bản cố định, sự kiện lưu trong `api.agent_events`, dòng SSE nối lại được. Ngày 25/11 nhóm gọi thử bằng API: một lượt cho mã `1.004873` với hai tệp mẫu chạy 9 việc trong 38 giây, tự sửa được lỗi thiếu bước kết thúc, và kết thúc bằng đúng 3 việc còn lại. Nhưng chưa ai thấy được điều đó trên màn hình: Xưởng vẫn là bảng rà R2 với màn Bắt đầu và bốn dòng tiến độ của luồng phác cũ.

G3 làm phần nhìn thấy được: một màn agent theo kiểu Mastra Studio, nơi chuyên viên nói chuyện với trợ lý, mỗi việc trợ lý làm hiện thành một thẻ công cụ, và một khung dấu vết bên cạnh cho thấy việc nào chạy lúc nào, dùng kỹ năng nào, ra kết quả gì. Người dùng đích (công chức Sở, phần lớn trung niên và lớn tuổi) và người xem demo (giám khảo, khán giả không chuyên) cùng cần **thấy AI đang làm gì và vì sao**.

Lần gọi thử cũng cho thấy một điểm yếu G3 phải gánh: với câu «Gộp bước 1 và bước 2…, và thêm bước Lãnh đạo ký duyệt…», `qwen3:4b-instruct` bỏ qua ý đầu, thêm một bước không nối vào đâu, trong khi câu máy ghép vẫn nói «Tôi đã sửa quy trình theo yêu cầu». Giao diện phải cho thấy đúng cái đã đổi, không chỉ lặp câu đó.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**
- Một chuyên viên lần đầu mở Xưởng dựng được thủ tục chỉ bằng cách gõ mã (hoặc thả tệp) vào ô chat và trả lời vài câu trợ lý hỏi, không có biểu mẫu.
- Người xem nhìn màn hình biết trợ lý vừa làm việc gì, bằng công cụ và kỹ năng nào, mất bao lâu, dựa vào nguồn nào.
- Sau mỗi lần nhờ sửa quy trình, người thấy chính xác bước nào được thêm, sửa, bỏ, và bước nào không đổi.
- Tải lại trang hay mở lại thủ tục thì thấy lại lượt chạy gần nhất đúng như lúc nó chạy.
- Chỉ còn một cách chạy AI trong Xưởng: qua trợ lý.

**Không làm** (để đợt khác)
- Kéo thả sơ đồ (G5), Phòng agent (G6), khối «AI đã làm gì» trên màn duyệt (G7).
- Số token trong dấu vết: máy chủ chưa ghi; thêm sau là một việc nhỏ riêng phía máy chủ.
- Chat tự do bằng mô hình, phân loại câu bằng mô hình.
- Sửa kịch bản hay công cụ phía máy chủ, trừ việc gỡ route cũ ở G3.5.

**Phản mục tiêu**
- Một đề xuất AI lọt vào gói trình mà người chưa rà từng cái (vì vậy **không có nút «Giữ cả»**, «Dùng cả» trong chat).
- Dấu vết bịa: hiện «suy nghĩ», số token, hay nguồn mà sự kiện không có.
- Câu hội thoại giả vờ là mô hình hiểu câu, trong khi thực ra là luật cố định nói sai (ví dụ hứa «chỉ phác quy trình» trong khi kịch bản chạy đủ mọi việc).
- Hai cách chạy AI song song cho cùng một việc (luồng phác cũ còn sót bên cạnh trợ lý).
- Thao tác chỉ làm được bằng chuột; chuyển động không tắt được.

## 3. Ràng buộc

- Hạn: giám khảo rà repo 7–9/12/2026; tài liệu G4 xong trước 6/12. Mỗi PR merge xong repo vẫn chạy và e2e xanh.
- `DESIGN.md` sửa trước code (PR G3.0). Token, Be Vietnam Pro, một nút chính mỗi màn, «Chữ lớn», trợ năng như hiện nay.
- `web/` và `server/` không import lẫn nhau. Logic thuần nằm ở `app/web/lib/` có test `node:test`, như các module `lib/` hiện có.
- Không thêm thư viện. Đọc SSE bằng `fetch` kèm `Authorization: Bearer`, không bằng `EventSource` (không gửi được header).
- Chạy offline với `qwen3:4b-instruct`; e2e dùng mô hình giả (giả lập route), như `e2e/xuong.spec.mjs` hiện nay.
- Hợp đồng sự kiện là hợp đồng đã ghi trong `docs/architecture.md` (mục «Hợp đồng cho trang theo dõi») và các route trong `app/server/routes/agentRuns.js`. G3 không đổi hợp đồng đó.

## 4. Các cách đã cân nhắc

**Cách 1: lõi logic thuần trước, rồi ghép màn mới** (đã chọn). Các module thuần trong `web/lib/` (gom sự kiện, hội thoại mở đầu, so bước, đọc SSE) có test riêng; thành phần giao diện mới nằm trong `thiet-ke/agent/`; `page.js` còn lại phần ghép, luồng phác cũ bị gỡ dần. Được: phần khó nhất (thứ tự sự kiện, mở lại dòng, `ask`, huỷ) được test không cần trình duyệt; nhiều người làm song song được; đúng yêu cầu tách `page.js` của thiết kế agent. Mất: PR đầu (G3.1) chưa có gì nhìn thấy.

**Cách 2: thêm cột chat thẳng vào `page.js`.** Thấy kết quả nhanh nhất, nhưng `page.js` đã 1 199 dòng với 41 biến trạng thái; trộn logic SSE vào đó thì khó test và khó chia việc.

**Cách 3: dùng thư viện chat có sẵn** (Vercel AI SDK, assistant-ui). Loại: giao thức sự kiện của nhóm là riêng nên vẫn phải bọc toàn bộ, lại tốn ADR, dòng `COPYRIGHT.md`, mục «Giấy phép» của README mà không bớt được bao nhiêu code.

Các lựa chọn con đã chốt với chủ dự án ngày 25/11:

| Chủ đề | Đã chọn | Đã loại và vì sao |
|---|---|---|
| Mở một phần để rà | Phần đó chiếm cả màn, chat thu thành dải 56px bên trái | Phần thay chỗ trong cột phải: cột phải chỉ ~600px khi vừa đủ hai cột, không vừa sơ đồ + khung bên hay ba cột Quy tắc. Màn riêng ẩn chat: mất cảnh agent đang làm |
| Thẻ sau khi nhờ sửa quy trình | Liệt kê đúng bước thêm, sửa, bỏ, không đổi; tô sáng trên sơ đồ | Giữ câu chung: che lỗi mô hình bỏ sót ý |
| Bắt đầu | Hội thoại kiểu Mastra: chỉ có ô chat, trợ lý hỏi phần thiếu | Khối biểu mẫu trong chat; ô trống bắt gõ |
| Khung dấu vết | Tab «Dấu vết» ở cột phải, cạnh tab «Thủ tục» | Ba cột từ 1600px: hai bố cục phải làm và kiểm |
| Bề rộng hai cột | Màn thủ tục rộng tới 1640px; hai cột từ 1100px nội dung (cửa sổ ~1410px) | Giữ giới hạn 1248px, hai cột từ ~960px: mỗi cột quá hẹp cho dấu vết |
| Rà đề xuất | Chỉ trong phần rà; thẻ chat có nút «Rà … →» | Nút «Giữ cả» trong chat: người bấm cho xong, phản mục tiêu số một |

## 5. Màn hình

### 5.1 Hai cột (vùng nội dung từ 1100px, «Chữ lớn» tắt)

Vùng nội dung khu Sở hiện tối đa 1312px kèm 32px đệm mỗi bên (`.so-content` trong `app/web/app/shell.css`), tức tối đa 1248px. **Màn thủ tục của Xưởng được rộng hơn**: tối đa 1640px như khung Hỏi đáp (chủ dự án chốt 25/11); trang danh sách Xưởng và các màn Sở khác giữ giới hạn cũ. Hai cột bắt đầu khi vùng nội dung từ **1100px** (container query, cùng điểm ngắt 1100px `DESIGN.md` đã có), tức cửa sổ khoảng 1410px trở lên với thanh bên 248px; hẹp hơn là một cột (mục 5.3). Hai cột theo tỉ lệ 5 : 6, khoảng cách 24px. Ở màn chiếu 1920px vùng nội dung khoảng 1600px.

```
┌ Xưởng › Cấp bản sao từ sổ gốc ────────────── Còn 3 việc trước khi trình  [Trình duyệt] ┐
│ ┌ Trợ lý dựng thủ tục · qwen3:4b · 10 công cụ ▾ ┐ │ [Thủ tục] [Dấu vết]                │
│ │ 🤖 Chào bạn. Bạn muốn dựng thủ tục nào? …     │ │  Thông tin ........ Đã rà          │
│ │                 Bạn: 9.000001, dựng từ 2 tệp  │ │  Giấy tờ và tờ khai  Đang phác…    │
│ │                 📎 to-khai.docx [Mẫu tờ khai] │ │  Quy tắc .......... Chưa có        │
│ │ ⚒ tra_ma_thu_tuc ✓ 7ms                    ›  │ │  Quy trình ........ Còn 7 bước rà  │
│ │ 🤖 Mã này chưa có trong danh mục. Tên là gì?  │ │  Chạy thử ......... Không bắt buộc │
│ │ ⚒ doc_to_khai · doc-mau-to-khai ◌ đang chạy › │ │                                    │
│ │ [📎] [Nhắn cho trợ lý…                    ↑] │ │                                    │
│ └───────────────────────────────────────────────┘ │                                    │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

- Đầu trang giữ như R2: `h1` tên thủ tục, «Còn N việc trước khi trình» và nút chính «Trình duyệt».
- **Cột trái: khung chat** (mục 6). **Cột phải: hai tab** «Thủ tục» và «Dấu vết» (`role="tablist"`, phím mũi tên đổi tab như mẫu tab trong `DESIGN.md`).
- Tab «Thủ tục» là bảng rà năm phần của R2, sửa theo mục 8. Phần agent đang làm hiện «Đang phác…» và khoá sửa; kết quả tới thì phần đổi trạng thái ngay.
- Tab «Dấu vết» ở mục 7.
- Trong lúc lượt chạy, cột phải giữ tab «Thủ tục» để người xem thấy thủ tục mọc dần; nếu người đã tự bấm sang «Dấu vết» thì giữ «Dấu vết». Bấm một thẻ công cụ trong chat thì cột phải sang «Dấu vết» và chọn đúng bước đó.

### 5.2 Mở một phần để rà

- Bấm «Mở» ở một phần (hoặc nút «Rà … →» trên thẻ chat) thì phần đó chiếm cả vùng nội dung, bố cục bên trong giữ nguyên như hiện nay (Quy trình có sơ đồ và khung bên, Quy tắc ba cột từ 1100px). `?phan=` giữ nguyên nghĩa: tải lại trở về phần đó, Back về bảng rà.
- Khung chat thu thành **dải 56px** bên trái: một nút vuông biểu tượng trợ lý, `aria-label` «Mở khung trợ lý», `aria-expanded`. Khi lượt đang chạy, dải có chấm trạng thái kèm chữ ẩn cho trình đọc màn hình («Trợ lý đang chạy»); khi lượt chờ người trả lời (`ask`), chấm đổi sang màu cảnh báo kèm chữ «Trợ lý đang chờ bạn».
- Bấm dải thì khung chat mở đè lên bên trái phần đang rà (ngăn kéo rộng như cột chat, có nút đóng, `Esc` đóng, focus trả về dải). Quay về bảng rà thì chat trở lại cột trái như cũ.
- Phần dữ liệu các phần vẫn mount và chỉ ẩn như R2, để lượt chạy không bị ngắt khi đổi màn.

### 5.3 Một cột (vùng nội dung dưới 1100px, hoặc «Chữ lớn»)

- Chat là dòng chính, chiếm cả bề rộng (khối chữ tối đa 880px như Hỏi đáp). Không có tab «Dấu vết» và không có dòng thời gian dạng thác.
- Mỗi thẻ công cụ mở chi tiết ngay tại chỗ (cùng nội dung như khung chi tiết của mục 7.2).
- Thẻ có thứ cần rà có nút «Rà … →» mở phần ở màn riêng (`?phan=`), như R2. Đầu trang có nút phụ «Xem toàn bộ thủ tục» mở bảng rà năm phần ở màn riêng.

### 5.4 Vai và quyền

- **Chuyên viên, lượt của mình:** đủ thao tác (nhắn, Dừng, Thử lại, trả lời `ask`).
- **Chuyên viên khác:** thấy lượt gần nhất của bất kỳ ai, đầu lượt ghi «Lượt của <tên đăng nhập>, <ngày giờ>» (tên lấy từ `created_by` của danh sách lượt; máy chủ không có tên đầy đủ của người khác). Không có Dừng, Thử lại, nút trả lời, và **không nhờ sửa được** lượt đó (máy chủ chỉ cho người chạy lượt gọi `messages`, `retry`, `cancel`, `answer`). Thay ô nhắn là một dòng «Đây là lượt của <tên>. Muốn nhờ trợ lý làm hay sửa, bạn bắt đầu lượt của bạn.» và nút phụ «Lượt mới» (hội thoại mở đầu, mục 6.2). Đề xuất chưa rà của lượt người khác chỉ xem được trong dấu vết (dữ liệu `step.done` của lượt đó); các phần rà chỉ hiện đề xuất của chính người xem, như hiện nay (các route đề xuất lọc theo người gọi).
- «Còn N việc» ở đầu trang là của người đang xem (`GET …/check`); danh sách việc ở cuối một lượt là ảnh chụp lúc lượt đó xong, tính theo người chạy lượt, nên ghi «Lúc lượt chạy xong, còn N việc» và hai con số có thể khác nhau.
- **Lãnh đạo Sở:** chat và dấu vết chỉ đọc, không có ô nhắn; một dòng nói vai này chỉ xem. Không đổi luồng duyệt.
- Thủ tục có phần đang chờ duyệt: ô nhắn khoá, một dòng giải thích (máy chủ trả 409 «Thủ tục có phần đang chờ duyệt»).

## 6. Khung chat

### 6.1 Đầu khung

«Trợ lý dựng thủ tục · <mô hình> · 10 công cụ ▾». Mô hình lấy từ `run.start` của lượt đang xem (chưa có lượt thì bỏ phần này). Nút «10 công cụ ▾» mở một khối gấp (không phải hộp thoại) đọc `GET /api/agents`: nhiệm vụ một câu; danh sách công cụ (tên hiển thị, tên kỹ thuật, quyền `read`/`suggest`/`draft` bằng chữ «Chỉ đọc»/«Ghi đề xuất»/«Ghi bản nháp», «Dùng mô hình» khi `usesModel`); danh sách kỹ năng (tên, mô tả, 8 ký tự đầu mã băm; bấm thì đọc `GET /api/agents/skills/:name` và hiện thân `SKILL.md` dạng chữ thường, không dựng HTML). Khi lượt đang chạy có nút phụ «Dừng» ở đầu khung.

### 6.2 Hội thoại mở đầu (thủ tục chưa có lượt nào của người này, hoặc người bấm «Lượt mới»)

Là luật cố định chạy trên trình duyệt (`lib/agentIntake.js`), không gọi mô hình. Câu của trợ lý ở đây là câu cố định trong code, hiện như tin của trợ lý nhưng **không** ghi vào dấu vết (dấu vết bắt đầu từ `run.start`).

1. Trợ lý chào: «Chào bạn. Bạn muốn dựng thủ tục nào? Gõ mã thủ tục (ví dụ 1.004873), rồi thả các tài liệu bạn có vào đây.» Thủ tục mở từ danh sách đã có mã thì bỏ câu hỏi mã: «Mình dựng tiếp thủ tục <mã> <tên>. Bạn thả tài liệu vào đây, rồi nói mình cần làm gì.»
2. Ô nhắn nhận chữ và tệp (nút 📎, kéo thả vào khung, dán). Mỗi tệp thành một chip trong ô nhắn (trước khi gửi): tên tệp, ô chọn «Loại tài liệu» (`<select>` 44px, ba nhãn như hiện nay, đoán nhãn bằng `guessLabel` hiện nằm trong `lib/sketchStart.js`; hàm này phải chuyển sang module khác trước khi `sketchStart.js` bị gỡ), nút «Bỏ tệp <tên>». Quy tắc tệp giữ nguyên (tối đa 5, 10 MB, PDF hoặc .docx, tối đa một «Mẫu tờ khai»). Nhãn được ghi lúc tải lên (header `x-file-label`) và lệnh tạo lượt chỉ nhận `{ id }`, nên tệp được tải lên `POST /api/designer/agent/files` khi bấm gửi (không phải lúc thả), mỗi tệp với nhãn đang chọn; chip hiện «Đang tải…», lỗi thì chip ghi câu lỗi của máy chủ, tin chưa gửi, và người gửi lại được. Sau khi gửi, tin của người hiện các tệp với nhãn cố định.
3. Tách mã khỏi câu: cụm đầu tiên khớp mẫu mã danh mục (chữ số, dấu chấm, chữ số, ví dụ `1.004873`, `9.000001`) và hợp `CODE` của máy chủ. Không có mã mà thủ tục chưa có mã: trợ lý hỏi lại «Bạn cho mình mã thủ tục nhé (ví dụ 1.004873).» và không bắt đầu.
4. Có mã: trình duyệt gọi `GET /api/designer/lookup/:code` (như nút «Tra mã» hiện nay). Mã có trong danh mục hay đã có trong hệ thống: sang bước 6. Mã ngoài danh mục: bước 5.
5. Trợ lý: «Mã <mã> chưa có trong danh mục quốc gia. Bạn vẫn dựng được. Thủ tục tên là gì?» Người gõ tên (1 đến 300 ký tự; câu trả lời cả câu là tên). Rồi: «Hồ sơ nộp ở đâu?» với hai nút «Nơi cư trú» (`noi-cu-tru`) và «Bất kỳ đâu» (`bat-ky`).
6. Bắt đầu: `POST /api/designer/services/:code/agent/runs` với `prompt` = câu người gõ sau khi bỏ mã (rỗng thì dùng «Dựng thủ tục từ các tệp này»), `name`, `jurisdiction` khi có, `files` = các tệp đã tải lên. Nhận 202 thì mở dòng sự kiện (mục 6.4). Nhận lỗi thì trợ lý nói câu lỗi của máy chủ (409 lượt đang chạy thì kèm nút «Xem lượt đang chạy»; tệp hết hạn thì xin thả lại tệp).
7. Hội thoại mở đầu chỉ nhận ở trình duyệt; tải lại trang giữa chừng thì bắt đầu lại từ câu chào (chưa có gì được ghi).

«Thử với tài liệu mẫu» ở trang danh sách mở thủ tục mẫu (`2.000635`) và điền sẵn tin đầu của người trong ô nhắn: mã, hai tệp mẫu đã gắn nhãn, câu «Dựng thủ tục từ hai tệp mẫu này»; người chỉ bấm gửi. Mẫu đã có bản đang làm thì câu hỏi hiện nay giữ nguyên: «Mở bản đang làm» chỉ mở thủ tục (không điền tin, không chạy); «Làm lại từ đầu» gọi reset như hiện nay rồi điền tin mẫu. Nhờ reset, bản nháp quy trình không còn, nên máy chủ không hỏi thêm câu «Phác lại từ đầu / Làm phần còn thiếu» lần nữa. Mẫu đang chờ duyệt thì chỉ mở được.

### 6.3 Thẻ và tin trong lượt chạy

Mỗi sự kiện hiện như sau (gom bằng `lib/agentRun.js`):

| Sự kiện | Hiện |
|---|---|
| `run.start` | dòng đầu lượt: «Lượt của <tên đăng nhập>, <giờ> · <mô hình>», kèm các tệp (tên, nhãn). `run.start` không có người: tên lấy từ `created_by` của danh sách lượt, giờ là `at` của sự kiện |
| `say` | tin của trợ lý; chữ hiện dần (tắt khi `prefers-reduced-motion`) |
| `step.start` | thẻ công cụ trạng thái «Đang chạy…» (chữ luôn có, biểu tượng xoay chỉ là kèm theo) |
| `step.progress` | dòng phụ trong thẻ (chỉ dòng mới nhất) |
| `step.done` | thẻ «Xong», tóm tắt (`summary`), thời gian; có `fix` thì thẻ ghi luật đã áp và câu giải thích |
| `step.skip` | thẻ mờ «Bỏ qua» và lý do bằng chữ. `because` là mã lý do (ví dụ `khong-co-tep` → «Không có tệp quyết định công bố») **hoặc** tên một việc phía trước đã lỗi hay bị bỏ qua (ví dụ `doc_to_khai` → «Vì việc «Đọc mẫu tờ khai» không xong»); bảng lý do trong `agentRun.js` xử lý cả hai, mã lạ thì ghi «Bỏ qua» không kèm lý do |
| `step.error` | thẻ lỗi: câu lỗi, cách gỡ, nút «Thử lại» (gọi `retry` với `step`) |
| `ask` | thẻ hỏi: câu hỏi và một nút cho mỗi lựa chọn (gọi `answer`) |
| `answer` | tin của người (lựa chọn đã bấm, hay câu đã nhắn) |
| `run.done` | dòng cuối: «Còn N việc trước khi trình», liệt kê đúng N việc, mỗi việc có nút mở phần (`part`); `todo: null` thì «Chưa kiểm được gói, bạn mở từng phần để xem» |
| `run.error` | dòng cuối lỗi kèm câu lỗi |
| `run.cancel` | dòng cuối «Đã dừng»; `step.start` chưa có kết thúc thì thẻ đó ghi «Đã dừng» |

- Thẻ công cụ ghi tên hiển thị của công cụ (từ registry) và tên kỹ thuật nhỏ hơn (`doc_to_khai`), tên kỹ năng khi có. Bấm thẻ: ở hai cột thì nhảy sang tab «Dấu vết» và chọn bước; ở một cột thì mở chi tiết tại chỗ.
- Thẻ sinh ra thứ cần rà có nút «Rà <cái gì> →» mở đúng phần: `doc_to_khai` → «Giấy tờ và tờ khai», `phac_quy_trinh`/`sua_quy_trinh`/`tu_sua_cau_truc` → «Quy trình», `de_xuat_quy_tac` → «Quy tắc». Không có nút giữ hay dùng hàng loạt.
- Khung chat là `role="log"`; mỗi thẻ xong được đọc một lần qua vùng trạng thái lịch sự của trang (một câu ngắn, ví dụ «Xong: Đọc mẫu tờ khai»), không đọc từng dòng tiến độ.
- Chuyển động: thẻ hiện lần lượt (`--reveal`), thẻ đang chạy có dải sáng chạy ngang. Tắt hết khi `prefers-reduced-motion`.

### 6.4 Dòng sự kiện

`lib/agentEvents.js` (hoặc thêm `apiEvents()` vào `lib/api.js`, người làm chọn) đọc `GET /api/designer/agent/runs/:id/events` bằng `fetch` kèm Bearer, tách khung SSE (`id:`, `event:`, `data:`, dòng `:` là ping), và:
- Nhớ `seq` cuối đã nhận; mở lại với header `Last-Event-ID` khi dòng đóng mà lượt chưa ở trạng thái dừng, khi rớt mạng (thử lại có giãn cách, tối đa vài lần rồi báo «Mất kết nối, bấm để thử lại»), và sau mỗi 202 của `answer`, `retry`, `messages`.
- Theo hợp đồng trong `docs/architecture.md`: dòng đóng ở `ask` và ở `run.done` của lần chạy trước; nếu mở lại ngay sau 202 mà sự kiện cuối vẫn là `run.done` cũ thì mở lại lần nữa (có giới hạn số lần và giãn cách).
- Bỏ sự kiện có `seq` đã nhận (mở lại có thể gửi trùng). Huỷ `fetch` khi rời trang hay đổi thủ tục.

### 6.5 Sau lượt chạy: nhờ sửa quy trình

- Lượt `xong` hay `loi` của chính người này: ô nhắn có chữ mờ «Nhờ trợ lý sửa quy trình, mỗi lần một yêu cầu». Gửi thì gọi `POST …/runs/:id/messages`, rồi mở lại dòng.
- Thẻ `sua_quy_trinh` xong hiện **thay đổi thật** do `lib/stepDiff.js` tính bằng cách so `data.steps` của `step.done` này với một mốc:
  - Khi nhắn trên trang: mốc là bản nháp quy trình trang đọc lại **ngay trước khi gửi** `POST …/messages` (không phải bản lúc mở trang), để thay đổi tay của chuyên viên giữa lượt và tin nhắn không bị tính là của AI. Mốc này giữ trong bộ nhớ trang.
  - Khi đọc lại lượt (tải lại trang, lượt trong lịch sử): mốc là `data.steps` của `step.done` gần nhất trước đó trong cùng lượt của `phac_quy_trinh`, `sua_quy_trinh` hay `tu_sua_cau_truc`; không có thì thẻ không hiện thay đổi, chỉ hiện tóm tắt. Không bao giờ so với bản nháp hiện tại.
  - So theo `id` bước: «Thêm» (id mới), «Bỏ» (id mất), «Sửa» (cùng id, khác tên, loại, vai, thời gian hay bước kế; ghi trường đã đổi), «Không đổi» (gộp thành một con số). Ví dụ lần thử ngày 25/11: «Thêm: Lãnh đạo ký duyệt · Không đổi: 7 bước».
- `data.refused` (danh sách câu máy chủ từ chối, ví dụ bước đã giữ thì không sửa hay bỏ được) hiện thành dòng «Không làm được: …», mỗi câu một dòng. `data.changed: false` thì thẻ ghi «Quy trình không đổi».
- Dưới thay đổi, luôn có dòng «Thấy chưa đúng ý? Nhắn lại, mỗi lần một yêu cầu.»
- Các bước vừa thêm hay sửa được tô sáng một lần trên sơ đồ khi người mở phần Quy trình (đánh dấu đến khi người Giữ, Sửa hay Bỏ bước đó, hoặc tải lại). Tắt chuyển động thì chỉ còn viền đánh dấu, không nhấp nháy.
- `kiem_lai_cau_truc` còn lỗi thì thẻ ghi lỗi đó và nút «Rà quy trình →».

### 6.6 Lịch sử lượt

- Mở thủ tục: đọc `GET /api/designer/services/:code/agent/runs?limit=10`; lượt mới nhất (của bất kỳ ai) hiện đầy đủ bằng cách đọc lại dòng sự kiện từ đầu. Lượt đang `chay` hay `cho` thì tiếp tục theo dõi trực tiếp.
- Các lượt cũ hơn nằm trên cùng khung chat, mỗi lượt một dòng gấp «<ngày giờ> · <người> · <trạng thái bằng chữ>»; mở ra thì đọc dòng sự kiện của lượt đó (chỉ đọc, không có nút thao tác).
- Nút phụ «Lượt mới» ở đầu khung (chỉ chuyên viên) mở hội thoại mở đầu ở cuối khung.

## 7. Tab «Dấu vết»

### 7.1 Dòng thời gian dạng thác

- Mỗi việc một hàng: tên công cụ (kỹ thuật) và một thanh từ `step.start` tới sự kiện kết thúc của nó, trên trục thời gian của lượt (lấy `at` của sự kiện). Thấy được việc chạy song song và khoảng trống giữa các việc gọi mô hình (chúng chạy lần lượt). Thời gian một việc chờ tới lượt dùng mô hình **không** có trong sự kiện (`step.start` chỉ được ghi khi việc đã có mô hình), nên thác không vẽ phần chờ đó.
- Màu thanh theo trạng thái (xong, lỗi, bỏ qua, đang chạy, đã dừng), luôn kèm chữ trạng thái ở cuối hàng (không dùng màu một mình). Việc «Bỏ qua» là một chấm. Ô thời gian ghi `ms` của `step.done` (định dạng «7 ms», «5,8 s»).
- Hàng là nút: bấm hay `Enter` chọn việc; phím mũi tên lên xuống đi giữa các việc. Lần chạy sau nối tiếp trên cùng trục, có vạch ngăn và nhãn. Tin nhắn và câu trả lời `ask` để lại sự kiện `answer` (`id: 'message'` là tin nhắn), nên nhãn là «Bạn nhắn: …» hay «Bạn chọn: …». Thử lại **không** để lại sự kiện đánh dấu: một `step.*` tới sau `run.done` hay `run.error` mà không có `answer` ngay trước là một lần thử lại, nhãn «Thử lại»; trang không suy ra việc nào được bấm thử lại (việc chạy đầu tiên chưa chắc là việc đó), trừ khi chính trang này vừa gửi `retry` thì ghi tên việc đó.

### 7.2 Chi tiết việc đang chọn

Chỉ hiện thứ sự kiện có:
- Công cụ: tên hiển thị, tên kỹ thuật, quyền, có dùng mô hình hay không (từ `GET /api/agents`).
- Kỹ năng: tên và mã băm từ `step.start.skills` (8 ký tự đầu, đủ mã trong `title`), bấm mở thân `SKILL.md`.
- Thời điểm bắt đầu, thời gian chạy.
- Kết quả: `summary`, rồi `data` hiển thị theo từng công cụ (bước quy trình: danh sách bước với câu trích nguồn; ô tờ khai: nhãn, kiểu, bắt buộc, câu chép; quy tắc: NẾU/THÌ kèm Điều; điều luật: mã và tên Điều; kiểm gói: các dòng chặn có `part`). Công cụ chưa có cách hiện riêng thì hiện JSON gấp được, chữ đơn cách.
- Nguồn: `sources[]` (tệp và dòng, hay mã Điều luật) dạng chip.
- Tự sửa: `fix.rule`, câu giải thích, bước trước và sau.
- Lỗi: mã lỗi, câu lỗi, cách gỡ.
- Không có số token, không có «suy nghĩ».

## 8. Bảng rà (tab «Thủ tục») sửa theo mục 6.6 của thiết kế agent

Các lỗi T6–T10 của sổ lỗi 24/11 sửa trong `lib/board.js` và thành phần bảng rà:
- Dòng việc lấy `part` từ máy chủ (`kiem_goi`, `run.done.todo`, và `GET …/check`), không đoán phần từ `kind`. Mỗi phần hiện **tất cả** dòng của nó.
- «Còn N việc» = số dòng việc (mỗi dòng chặn là một việc; mỗi phần còn đề xuất chưa rà là một việc), không phải số thẻ.
- «…rồi trình lại» chỉ khi bản đã bị trả về; bản chưa trình bao giờ ghi «…rồi trình».
- Thủ tục chưa có gì thì không ghi «Không còn việc nào trước khi trình».
- «Các bước giải quyết» đổi tên «Các bước người dân thấy», kèm một dòng giải thích khác sơ đồ thế nào.
- Trạng thái «Đang phác…» của một phần lấy từ lượt chạy (việc đang chạy thuộc phần đó, bảng ánh xạ ở mục 9), thay cho `jobs` của luồng phác cũ.
- Riêng 422 của `POST …/submit` còn trả danh sách chuỗi chưa có `part` (theo hợp đồng): hiện các dòng đó ở đầu bảng, không gán phần.

## 9. Ánh xạ việc sang phần

| Việc (`step`) | Phần |
|---|---|
| `tra_ma_thu_tuc` | Thông tin, Giấy tờ và tờ khai |
| `trich_can_cu`, `tra_dieu_luat` | Thông tin |
| `doc_to_khai` | Giấy tờ và tờ khai |
| `phac_quy_trinh`, `sua_quy_trinh`, `kiem_cau_truc`, `tu_sua_cau_truc`, `kiem_lai_cau_truc` | Quy trình |
| `de_xuat_quy_tac` | Quy tắc |
| `kiem_goi` | (không khoá phần nào) |

Bảng này nằm trong `lib/agentRun.js` cùng tên hiển thị dự phòng khi registry chưa tải xong.

## 10. Gỡ luồng phác cũ

- G3.2 gỡ khỏi giao diện: màn Bắt đầu (`StartScreen`, `StartStep`), bốn dòng tiến độ, «Thêm tài liệu và phác tiếp», nút «Thử lại» trên thẻ bảng rà, `lib/sketchStart.js` và phần `jobs` của `lib/board.js`, cùng e2e của các luồng đó. Các phần rà (đọc tờ khai thủ công `DocReader`, nút «Tra mã» trong Thông tin, phác quy trình trong phần Quy trình nếu còn) người làm kiểm: thứ gì là cách chạy AI thứ hai cho cùng việc trợ lý làm thì gỡ, thứ gì là thao tác sửa tay thì giữ.
- G3.5 gỡ route máy chủ chỉ luồng cũ dùng (`/workflow/sketch` NDJSON và route đọc tờ khai qua luồng phác) sau khi `grep` cả `app/web`, `e2e/`, MCP và `scripts/` không còn nơi gọi; công cụ của agent gọi hàm, không gọi route, nên không bị ảnh hưởng. Ghi CHANGELOG.

## 11. Chia PR

| # | Nhánh | Nội dung | Phụ thuộc |
|---|---|---|---|
| G3.0 | đẩy thẳng `main` (chỉ Markdown) | Tài liệu này, plan, và phần sửa `DESIGN.md` (màn agent hai cột, khung chat, thẻ công cụ, thẻ hỏi, tab «Dấu vết», dải 56px, một cột, chuyển động) | không |
| G3.1 | `feat/xuong-agent-loi-web` | `lib/agentEvents.js` (đọc SSE, mở lại), `lib/agentRun.js` (gom sự kiện thành trạng thái hiển thị, ánh xạ phần, chữ cho `step.skip`), `lib/agentIntake.js` (hội thoại mở đầu), `lib/stepDiff.js`, sửa `lib/board.js` theo mục 8; test `node:test` cho từng cái. Không đổi giao diện | G3.0 |
| G3.2 | `feat/xuong-agent-chat` | Màn hai cột (kèm nới giới hạn bề rộng cho màn thủ tục, mục 5.1), khung chat (mục 6.1 không có khối «10 công cụ», 6.2, 6.3, 6.4), dải 56px (5.2), bảng rà theo mục 8, «Thử với tài liệu mẫu» qua trợ lý, gỡ luồng cũ (mục 10). e2e Xưởng viết lại cho luồng chính | G3.1 |
| G3.3 | `feat/xuong-agent-dau-vet` | Tab «Dấu vết» (mục 7), khối «10 công cụ ▾» (6.1) | G3.2 |
| G3.4 | `feat/xuong-agent-sua` | Thẻ sửa quy trình và tô sáng (6.5), lịch sử lượt (6.6), vai và quyền (5.4), một cột (5.3) | G3.2 |
| G3.5 | `chore/xuong-go-luong-cu` | Gỡ route máy chủ của luồng cũ (mục 10) | G3.2 |

G3.3, G3.4, G3.5 độc lập với nhau sau G3.2. Thiếu thời gian trước 7/12: G3.0 → G3.1 → G3.2 → G4 (tài liệu) → G3.4 → G3.3 → G3.5. Mỗi PR có dòng CHANGELOG `[Unreleased]` cho thay đổi người dùng thấy.

## 12. Kiểm chứng

- Mỗi PR: `cd app && npm test`, `npm run lint`, `reuse lint` (image `fsfe/reuse` như CI), `./scripts/smoke.sh`; PR có giao diện chạy thêm `./scripts/e2e-browser.sh` với `xuong.spec.mjs`.
- Test thuần (G3.1), tối thiểu: lượt trọn vẹn từ chuỗi sự kiện thật (lấy từ lượt chạy ngày 25/11, bỏ dữ liệu cá nhân); dòng rớt giữa chừng rồi nối lại không trùng sự kiện; `ask` rồi `answer` mở lại dòng; mở lại sau 202 mà sự kiện cuối vẫn là `run.done` cũ; `run.cancel` với việc chưa kết thúc; tách mã khỏi câu (có mã, không mã, hai mã, mã có chữ); mã ngoài danh mục hỏi tên rồi nơi nộp; so bước với ca 25/11 ra «Thêm: Lãnh đạo ký duyệt · Không đổi: 7 bước»; «Còn N việc» bằng số dòng.
- e2e (G3.2 trở đi), giả lập các route agent bằng `page.route` trả dòng SSE dựng sẵn: thủ tục mới từ mã và hai tệp đi hết tới «Còn 3 việc»; mã ngoài danh mục hỏi tên và nơi nộp; thẻ lỗi «Thử lại»; thẻ hỏi; tải lại giữa lượt thấy lại đúng các thẻ; mở phần Quy trình thì chat thu thành dải và mở lại được; «Thử với tài liệu mẫu».
- Chạy thật offline với `qwen3:4b-instruct` và hai tệp mẫu `app/web/public/mau/`: ba lượt liên tiếp ra cùng chuỗi thẻ; «Còn N việc» khớp số dòng.
- Test tay lại luồng 24/11 (mã `9.000001`) trên màn mới; kiểm từng dòng T1–T12 của sổ lỗi trong thiết kế agent.
- Trợ năng: đi hết luồng bằng bàn phím (gửi tin, chọn nhãn tệp, nút `ask`, đổi tab, chọn việc trong thác, mở và đóng dải chat); «Chữ lớn» ra một cột; `prefers-reduced-motion` tắt mọi chuyển động; không cuộn ngang ở 1024px; chạy danh sách kiểm của `DESIGN.md`.

## 13. Để người làm tự quyết

- Cách tách `page.js` và tên thành phần trong `thiet-ke/agent/`, miễn logic thuần nằm ở `lib/` có test.
- Đặt đọc SSE thành module riêng hay thêm vào `lib/api.js`.
- Số lần và giãn cách khi mở lại dòng, miễn có giới hạn và có câu báo cho người.
- Cách hiện `data` riêng cho từng công cụ trong khung chi tiết, miễn chỉ hiện thứ sự kiện có.
- Câu chữ cụ thể của hội thoại mở đầu và các dòng phụ, miễn ngắn, xưng «bạn», không thuật ngữ kỹ thuật, và không hứa điều kịch bản không làm.
- Kiểu dáng thẻ, thanh thác, dải 56px trong khuôn `DESIGN.md` sau G3.0.
