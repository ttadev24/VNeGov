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
# Giao diện trực quan: Xưởng thành bàn dựng hồ sơ, Hàng việc, Kho tri thức và Tiền kiểm

Ngày 26/11/2026. Chốt với chủ dự án trong buổi động não cùng ngày. Thay phần bố cục của [thiết kế G3](2026-11-25-xuong-agent-g3-design.md) (chat làm trung tâm); phần sự kiện, công cụ, dấu vết và quyền của G3 giữ nguyên. Ý tưởng Tiền kiểm lấy từ bản phác của đồng đội (`tien-kiem-ho-so.html`, 26/11).

## 1. Vì sao làm

Chạy demo Xưởng từ đầu tới cuối sáng 26/11 (`idea/demo-xuong/bao-cao/bao-cao-demo-xuong.md`) cho thấy ba điều:

- Người chưa biết dự án mở Xưởng gặp toàn chữ: khối đỏ sáu dòng việc, chat dài, bảng rà nhiều nhãn và cờ. Không có hình nào để mắt bám.
- AI không thấy rõ: việc AI làm hiện thành thẻ chữ trong chat, trong khi thứ nó tạo ra (ô tờ khai, bước quy trình) nằm ở chỗ khác.
- Hàng việc và Kho tri thức là bảng chữ dài, mỗi dòng bốn năm mẩu thông tin.

Giám khảo xem 15 phút ở chung kết (10/12) và xem repo 7–9/12. Họ cần **thấy** AI làm gì và vì sao tin được, trong vài giây, không cần đọc. Công chức Sở (phần lớn trung niên, lớn tuổi) cần đúng điều đó hằng ngày.

Chủ dự án chốt: dễ dùng, dễ demo, nhiều chức năng AI, ít chữ, có vật thể trực quan; không cắt phạm vi vì tốn công.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**
- Mỗi màn chính có một vật thể ở trung tâm (tờ giấy, sơ đồ, đồ thị, dải hạn); chữ là phần phụ.
- Mọi thứ AI tạo ra hiện ngay trên vật thể đó, theo một bộ ký hiệu ba bậc dùng chung (mục 5.1).
- Người lần đầu mở Xưởng dựng được thủ tục mà không cần đọc hướng dẫn; giám khảo nhìn màn hình biết AI vừa làm gì.
- Một vòng khép kín nhìn thấy được qua bốn màn: người dân tiền kiểm → ca thiếu căn cứ vào Hàng việc → câu trả lời vào Kho tri thức và thành gợi ý quy tắc trong Xưởng → Lãnh đạo đóng dấu → lần sau máy tự kết luận.
- Sửa luôn các vướng mắc nặng của buổi demo 26/11 trong lúc làm lại (mục 12).

**Không làm**
- Kéo thả sơ đồ (vẫn là G5, sau buổi chấm).
- Thêm thư viện giao diện hay chuyển động (chọn cách A, mục 4).
- Đổi luồng duyệt, quyền, vai, hợp đồng sự kiện agent của G2/G3.
- Nhận hồ sơ, tài khoản người dân, cán bộ «duyệt hồ sơ» của dân (giữ ADR 0025).

**Phản mục tiêu**
- Hiệu ứng cho đẹp mà không nói điều gì: mỗi chuyển động phải trả lời được «nó cho thấy gì» (mục 5.3).
- Hình thay chữ mà mất thông tin cho người dùng trình đọc màn hình hay bàn phím: mỗi vật thể trực quan có bản chữ tương đương.
- Đề xuất AI lọt vào gói trình mà người chưa rà từng cái (giữ nguyên nguyên tắc G3: không có «Giữ cả»).
- Mô hình tự kết luận đạt hay không ở Tiền kiểm: kết luận đến từ quy tắc đã duyệt.
- Lưu ảnh giấy tờ hay giá trị người dân khai sau phiên.

## 3. Ràng buộc

- **Hạn:** gửi bài 17:00 06/12/2026; Ban giám khảo xem repo 07–09/12; chung kết 10/12. Mỗi PR merge xong repo vẫn chạy, e2e xanh, tài liệu khớp code. 50 điểm PoF không được mất điểm nào vì việc này.
- **`DESIGN.md` sửa trước code** (đợt V0). Mọi màu, bo góc, bóng lấy từ token; một màu hành động `--accent` (đỏ, cũng là màu con dấu); Be Vietnam Pro và JetBrains Mono; icon chỉ từ `@phosphor-icons/react`; không gradient, không emoji.
- **Chuyển động:** chỉ `transform`, `opacity`, `clip-path`; mỗi chuyển động có lý do và nằm trong danh mục mục 5.3; `prefers-reduced-motion: reduce` tắt hết (hiện trạng thái cuối, không chuyển động).
- **Không thêm thư viện.** Trang giấy dựng bằng `pdfjs-dist` và `mammoth` đã có; sơ đồ dùng `WorkflowChart.js`; đồ thị dùng `lib/graphLayout.js` của `/do-thi`.
- `web/` và `server/` không import lẫn nhau. Logic thuần ở `app/web/lib/` có test `node:test`.
- **Trợ năng:** nút tối thiểu 44px, thao tác bàn phím đủ, «Chữ lớn» và màn hẹp dưới 1100px vẫn dùng được (mục 10).
- Chạy offline với `qwen3:4b-instruct`; e2e dùng mô hình giả như hiện nay.

## 4. Các cách đã cân nhắc

**A. CSS, SVG và code sẵn có, không thêm thư viện** (đã chọn). Sơ đồ quy trình dùng tiếp `WorkflowChart.js`, đồ thị tri thức dùng tiếp `graphLayout.js`, trang giấy dựng bằng `pdfjs-dist` và `mammoth`, chuyển động bằng CSS keyframes. Được: không thêm ADR, dòng `COPYRIGHT.md` hay rủi ro giấy phép; đồng bộ với code hiện có; nhanh nhất. Mất: không có kéo thả; hiệu ứng nối chuỗi phải tự viết.

**B. Thêm Motion và React Flow (MIT).** Được: hiệu ứng nối chuỗi và kéo thả có sẵn. Mất: hai ADR, hai dòng `COPYRIGHT.md`, mục «Giấy phép» của README; đổi lớp sơ đồ đang chạy ổn; bundle nặng hơn, đúng lúc ít thời gian nhất. Loại.

**C. Mockup HTML tĩnh cho mọi màn trước rồi mới code.** Được: cả nhóm thấy cùng một hình. Mất: vài ngày repo không tiến; chủ dự án không cần xem phác trên trình duyệt. Loại.

Quyết định con đã chốt với chủ dự án ngày 26/11:

| Chủ đề | Đã chọn | Đã loại |
|---|---|---|
| Trung tâm màn Xưởng | Sân khấu (tờ giấy, sơ đồ); chat thu thành dải việc ở đáy | Chat làm trung tâm như G3: AI chìm vào chữ |
| Tờ giấy ở Xưởng | C: tệp gốc khi AI đọc, lật sang bản người dân sẽ điền khi rà xong | A chỉ tệp gốc; B chỉ bản tự vẽ |
| Tiền kiểm | Vào đợt này, làm sau phần Sở, thiết kế chung một lần | Bỏ; làm trước phần Sở |
| Cách làm | A | B, C |

## 5. Ngôn ngữ hình chung

### 5.1 Bút dạ, bút mực, con dấu

Một bộ ký hiệu ba bậc cho mọi thứ có nguồn gốc, dùng giống nhau ở mọi màn (tờ khai, bước quy trình, quy tắc, mục tri thức, câu trả lời, ô Tiền kiểm):

| Bậc | Hình | Màu | Nghĩa |
|---|---|---|---|
| AI đề xuất | vệt bút dạ sau chữ, dấu ✦ (`Sparkle`) ở góc | nền `--warn-soft`, dấu `--warn` | máy tìm ra hoặc viết, chưa người xem |
| Người giữ | nét tick mực (`Check`) | `--ink` | cán bộ (hoặc người dân, ở Tiền kiểm) đã xác nhận |
| Lãnh đạo duyệt | con dấu tròn «ĐÃ DUYỆT» | viền và chữ `--accent` | có hiệu lực |

Mỗi bậc luôn có chữ đi kèm cho trình đọc màn hình («AI đề xuất, chưa xem», «Đã giữ», «Đã duyệt ngày …»); màu và hình chỉ củng cố. Sửa một ô AI đề xuất thì nó thành «Người giữ» với chữ «đã sửa».

Thành phần dùng chung: `.mark-ai`, `.mark-kept`, `.seal` (mục 11 ghi tên tệp).

### 5.2 Tờ giấy

Thành phần `Sheet`: một trang A4 tỉ lệ thật (210:297) trên nền `--bg`, nền giấy `--surface`, bóng `--shadow`, bo `--r-sm`. Hai chế độ:

- **Bản gốc:** dựng từ tệp đã tải lên (`GET /api/readings/:id/source`): PDF bằng `pdfjs-dist` (canvas kèm lớp chữ), DOCX bằng `mammoth` (HTML trong khung A4). Ô AI đọc được tô bằng cách tìm `quote` của ô trong lớp chữ (so sau chuẩn hoá NFC và khoảng trắng); không tìm được thì ô đó chỉ hiện ở bản người dân, kèm cờ «không thấy trong bản gốc».
- **Bản người dân:** vẽ từ các ô đã rà (nhãn, kiểu, bắt buộc), điền sẵn một người mẫu cố định trong code (tên, ngày sinh, nơi cư trú hư cấu, ghi rõ «Người mẫu»), đúng bố cục người dân sẽ thấy ở Tiền kiểm. Cùng một thành phần dùng cho Xưởng, màn duyệt của Lãnh đạo và Tiền kiểm.

### 5.3 Danh mục chuyển động

Chỉ những chuyển động sau, mỗi cái một lý do; `DESIGN.md` mục Motion được viết lại theo danh sách này ở V0.

| Chuyển động | Ở đâu | Nó cho thấy | Cách làm |
|---|---|---|---|
| Vạch quét | tờ giấy khi AI đang đọc | AI đang đọc tờ nào, tới đâu | một dải sáng `translateY` lặp tới khi việc đọc xong |
| Kẻ bút dạ | mỗi ô AI vừa tìm được | ô này do AI tìm, vừa xong | `clip-path` từ trái sang phải, 240ms |
| Bay và ráp | hàng QTNB thành nút sơ đồ | bước quy trình đến từ dòng nào của tài liệu | nút thu nhỏ `translate`+`scale` từ vị trí dòng sang chỗ trên sơ đồ, nối tiếp 60ms |
| Lật trang | rà xong ô cuối | bản gốc thành bản người dân sẽ điền | `rotateY` 0→180°, 600ms, mặt sau là bản người dân |
| Gập bìa và vào khay | bấm Trình duyệt | gói đã đi sang Lãnh đạo | bìa `scale` và `translate` về phía mục «Chờ duyệt» |
| Đóng dấu | Lãnh đạo duyệt | có hiệu lực | con dấu `scale` 1.4→1 với `--ease-spring`, một lần |
| Lộ dần | thẻ, cụm, nút đồ thị xuất hiện | cái mới | `--reveal` như hiện nay |

Các chuyển động đang có trong `DESIGN.md` (vé ở trang chủ, chạy thử, gợi ý câu trả lời…) giữ nguyên. Dưới `prefers-reduced-motion: reduce`: vạch quét thành viền tĩnh «Đang đọc», bút dạ hiện ngay, lật trang thành đổi trang tức thì, đóng dấu hiện ngay.

## 6. Xưởng: bàn dựng hồ sơ

Màn thủ tục của Xưởng (`/thiet-ke?ma=…`) có ba trạng thái theo vòng đời, cùng một khung. Trang danh sách Xưởng giữ như hiện nay, chỉ bỏ hai thủ tục thử khỏi dữ liệu demo (mục 12).

### 6.1 Bàn trống (chưa có lượt nào)

```
 Mã thủ tục [ 1.000656            ]  (tra tự động, hiện tên nếu có trong danh mục)
 ┌ Mẫu tờ khai ┐  ┌ Quy trình nội bộ ┐  ┌ Quyết định công bố ┐
 │  (viền mờ,  │  │  (thả tệp vào     │  │  (không bắt buộc)  │
 │  thả tệp)   │  │   đây)            │  │                    │
 └─────────────┘  └──────────────────┘  └────────────────────┘
 [Dựng]   Thử với tài liệu mẫu
```

- Ba khay là ba nhãn tệp hiện có (`to-khai`, `quy-trinh`, `quyet-dinh`). Thả tệp vào khay nào thì nhãn là khay đó; thả lên vùng chung thì đoán bằng `guessLabel` như hiện nay rồi đặt vào khay, người kéo sang khay khác được. Quy tắc tệp giữ nguyên (5 tệp, 10 MB, PDF/DOCX, một Mẫu tờ khai).
- Tệp vào khay thì hiện trang đầu thu nhỏ của chính tệp đó (tờ giấy 5.2, cỡ nhỏ).
- Mã ngoài danh mục: hai ô «Tên thủ tục» và «Nơi nộp» (hai nút) hiện ngay dưới ô mã, thay cho hai câu hỏi trong chat của G3. Phần còn lại của hội thoại mở đầu G3 (`lib/agentIntake.js`) giữ làm logic, chỉ đổi cách hiện.
- «Dựng» là nút chính duy nhất; gửi đi đúng lệnh tạo lượt của G3 (`POST …/agent/runs` với `prompt` mặc định «Dựng thủ tục từ các tệp này»).

### 6.2 Sân khấu (lượt đang chạy)

```
┌ Sân khấu ──────────────────────────────────────┬ Quy trình đang mọc ───────┐
│ [Tờ khai: bản gốc, vạch quét đang chạy]         │  ○ Một cửa                │
│   ô vừa tìm: vệt bút dạ + ✦   «Đã thấy 9 ô»     │  ○ Lãnh đạo phòng         │
│ [QTNB nhỏ] [Quyết định nhỏ: «Không thấy Điều»]  │  ○ Công chức hộ tịch      │
├ Dải việc ─────────────────────────────────────────────────────────────────┤
│ ✓ Tra mã 9 ms ─ ✓ Đọc tờ khai 15 s ─ ◌ Phác quy trình ─ · Kiểm ─ · Kiểm gói │
└───────────────────────────────────────────────────────────────────────────┘
```

- Sân khấu chiếm phần lớn màn. Tờ giấy đang được công cụ đọc thì phóng to ở giữa; hai tờ kia thu nhỏ cạnh bên. Việc nào chạy xong thì tờ của nó được gắn kết quả ngắn bằng chữ trên giấy (ví dụ «18 ô», «7 bước», «Không thấy Điều nào trong kho»).
- **Đọc tờ khai:** vạch quét chạy trên bản gốc. Ô hiện ra khi bước `doc_to_khai` xong (máy chủ trả cả danh sách một lần), kẻ bút dạ lần lượt 60ms một ô để người xem thấy từng ô; bộ đếm chạy theo.
- **Phác quy trình:** khi bước `phac_quy_trinh` xong, mỗi bước có `source` dòng trong QTNB: nút bay từ dòng đó trên tờ QTNB nhỏ sang cột «Quy trình đang mọc» và nối cạnh. Tự sửa cấu trúc: nút được sửa sáng viền một lần.
- **Trích căn cứ / tra điều luật:** chip điều luật tìm được bay vào bìa hồ sơ (6.4); không tìm được thì tờ Quyết định đóng nhãn xám «Không thấy Điều nào trong kho».
- **Dải việc** thay khung chat của G3: mỗi việc của kịch bản là một mắt xích (tên, trạng thái bằng chữ, thời gian). Bấm một mắt xích thì mở **ngăn dấu vết** (nội dung `StepDetail.js` của G3: công cụ, kỹ năng, bắt đầu, thời gian, đầu vào, kết quả). Câu của trợ lý (`say`) hiện một dòng ngắn trên dải, không lặp lại câu đã có trong mắt xích.
- Nút «Dừng» ở cuối dải khi lượt chạy; «Thử lại» trên mắt xích lỗi; câu hỏi `ask` của kịch bản hiện thành thẻ nổi trên sân khấu với các nút trả lời.
- **Nhắn trợ lý:** nút phụ «Nhắn trợ lý» ở cuối dải mở một ngăn kéo bên phải (cùng `AgentChat.js` của G3: hội thoại, lượt cũ, «Lượt mới», ô nhắn). Đây là nơi nhờ sửa quy trình bằng câu; kết quả sửa hiện trên sơ đồ (6.6).

### 6.3 Bìa hồ sơ (lượt đã xong)

Khi lượt xong, sân khấu thu lại thành **bìa hồ sơ**:

```
┌ ĐĂNG KÝ KHAI TỬ  1.000656 ─────────────────────────────────── [Trình duyệt] ┐
│ Miễn phí · 1 ngày làm việc · Nơi cư trú     Căn cứ: [LHT 2014 Đ.11] [+]      │
│ ┌ Tờ khai ◔ 12/18 ┐┌ Giấy tờ ◑ 1/2 ┐┌ Quy trình ● 7/7 ┐┌ Quy tắc ○ 0 ┐      │
│ └─────────────────┘└──────────────┘└─────────────────┘└─────────────┘      │
└──────────────────────────────────────────────────────────────────────────────┘
 Dải việc (thu gọn một dòng): ✓ 10 việc · 22 s · Xem dấu vết · Nhắn trợ lý
```

- Phần đầu bìa là phần **Thông tin** của R2 (tên, mã, lệ phí, thời hạn, nơi nộp, căn cứ, mô tả lệ phí, ghi chú thời hạn): bấm vào bìa thì sửa tại chỗ.
- Bốn **tab giấy**, mỗi tab một vòng tiến độ (thành phần `ProgressRing` đã có) kèm chữ: Tờ khai, Giấy tờ, Quy trình, Quy tắc. «Chạy thử» là một nút phụ trong tab Quy trình, không còn là phần riêng.
- Khối đỏ «Cần sửa trước khi trình» bỏ. Việc còn lại hiện ở đúng tab của nó (vòng chưa kín, chấm trên tab). «Còn N việc» vẫn đọc từ `GET …/check`, hiện dưới nút Trình duyệt; bấm vào thì mở tab có việc đầu tiên.
- Việc «Các bước giải quyết cần từ 1 đến 10 bước» (bước người dân thấy) chuyển về tab Quy trình và gọi đúng tên: «Các bước người dân thấy».

### 6.4 Tab Tờ khai: hai trang và lật (cách C)

```
┌ Bản gốc ─────────────────────────┐┌ Bản người dân sẽ điền ─────────┐
│ Họ, chữ đệm, tên: (1) ▓▓▓▓ ─────┼┼→ Họ, chữ đệm, tên người yêu cầu │
│ Ngày, tháng, năm sinh ▓▓▓ ⚑ ────┼┼→ [ 12/03/1961 ]                 │
└──────────────────────────────────┘└─────────────────────────────────┘
   ⚑ Trùng nhãn: ghi rõ của ai      [Giữ ⏎] [Sửa E] [Bỏ ⌫]   Còn 12/18
```

- Hai trang cạnh nhau như sách mở. Chọn một ô bên nào thì ô tương ứng bên kia sáng và một đường nối mảnh (SVG) chạy giữa hai ô.
- Thanh thao tác của ô đang chọn: nhãn (sửa được), kiểu, bắt buộc, cờ của máy (trùng nhãn, không khớp nguyên văn…), Giữ / Sửa / Bỏ. Phím: ↑↓ chuyển ô, Enter giữ, E sửa, Delete bỏ (như `ReaderCards.js` hiện nay).
- **Mỗi quyết định lưu ngay về máy chủ** (sửa vướng mắc V3): route mới ghi quyết định từng ô của một lần đọc; tải lại trang thấy lại đúng tiến độ. Ô cuối được quyết thì phần đã giữ được áp vào bản nháp (như «Áp dụng» hiện nay, nhưng tự động) và **trang lật**: bản người dân chiếm cả hai trang, «Người mẫu» điền sẵn.
- Sau khi lật, nút phụ «Xem bản gốc» lật lại. Thêm, sửa, sắp xếp ô bằng tay ngay trên bản người dân (thay danh sách «Thông tin người dân khai» của R2).

### 6.5 Tab Giấy tờ

- Giấy tờ phải nộp hiện như **chồng giấy**: mỗi giấy một tấm thẻ dạng tờ giấy nhỏ có tên, «Bắt buộc»/«Tuỳ trường hợp», loại giấy để nhận ảnh. Thêm, sửa, xếp lại như R2.
- **Chức năng AI mới: công cụ `trich_giay_to`.** Đọc mục «Thành phần hồ sơ» trong tệp Quy trình nội bộ (hoặc Quyết định công bố) và đề xuất danh sách giấy tờ (tên, bắt buộc), mỗi giấy kèm dòng nguồn; thẻ đề xuất mang bút dạ, rà Giữ/Sửa/Bỏ như ô tờ khai. Thêm vào kịch bản `dung-thu-tuc` sau `tra_ma_thu_tuc`, quyền `suggest`, dùng mô hình, một kỹ năng mới `trich-giay-to` (cùng dạng `SKILL.md` hiện có). Sửa vướng mắc V6.

### 6.6 Tab Quy trình

- Sơ đồ làn `WorkflowChart.js` giữ nguyên, thêm:
  - **Thước giờ làm việc** chạy ngang trên sơ đồ, vạch theo tổng giờ đường chính, để thấy bước nào tốn nhất.
  - **Nhánh rẽ không nhãn** (một bước có từ hai bước kế mà không bước kế nào có nhãn) vẽ nét đứt `--accent` kèm huy hiệu «Hồ sơ đi đường nào?»; bấm vào mở chỗ sửa «Bước kế tiếp» của bước đó.
- **Luật kiểm mới `nhanh-khong-nhan`** trong `app/server/agent/tools/structure.js` (và kiểm gói), cùng luật tự sửa: nếu một trong các nhánh là bước vừa được thêm bởi `sua_quy_trinh` thì chuyển thành chèn nối tiếp (bước trước → bước mới → bước kế cũ). Thẻ sửa nói rõ đã chèn. Sửa vướng mắc V1, V2.
- Bỏ một bước thì các mũi tên vào nó nối thẳng sang bước kế **chỉ khi** không tạo nhánh rẽ không nhãn; nếu có thì để bước trước chỉ còn các bước kế khác và báo bằng huy hiệu.
- **Chức năng AI mới: công cụ `phac_buoc_nguoi_dan`.** Từ quy trình đã phác và tờ khai, viết 3–5 «Các bước người dân thấy» bằng lời giản dị (nộp ở đâu, ai kiểm, nhận gì, khi nào); bút dạ, rà Giữ/Sửa/Bỏ. Thêm vào kịch bản sau `kiem_lai_cau_truc`. Sửa vướng mắc V6.
- «Chạy thử» là nút phụ ở góc tab, mở màn chạy thử hiện có.

### 6.7 Tab Quy tắc

Giữ ba cột của R2. Mỗi quy tắc là một thẻ nhỏ «Nếu … thì …» có bút dạ khi do AI đề xuất. Quy tắc đến từ câu trả lời đã duyệt ở Hàng việc (Tiền kiểm, mục 9) mang thêm chip «Từ câu trả lời HD-…».

### 6.8 Trình, duyệt, đóng dấu

- Trình duyệt: bìa gập và bay vào mục «Chờ duyệt» (chuyển động 5.3). Ô nhắn và mọi chỗ sửa khoá, như hiện nay.
- Màn duyệt của Lãnh đạo hiện **cùng bìa hồ sơ, chỉ đọc**, đủ bốn tab (tờ khai ở dạng bản người dân, giấy tờ, sơ đồ, quy tắc), thay cho khối «Nội dung thủ tục (JSON-LD)». Sửa vướng mắc V8. Chú giải sơ đồ in một lần.
- Lãnh đạo bấm «Duyệt và phát hành» thì con dấu đóng lên bìa; trả về thì một tờ ghi chú vàng dính lên bìa với lý do, và bên chuyên viên tờ ghi chú đó nằm trên bìa ở đúng tab liên quan nếu Lãnh đạo chọn tab.

## 7. Hàng việc: bàn thư theo hạn

```
 Quá hạn ●●●●●●● │ Hôm nay ●●● │ Mai ●● │ Sau ●●●● │ Chờ dân ○○       (dải hạn)
 ┌ Xác nhận tình trạng hôn nhân ───┐ ┌ Khai sinh cho cháu ─┐ ┌ Giấy phép lái xe ┐
 │ 9 người hỏi cùng một ý           │ │ 4 người hỏi          │ │ 1 người hỏi      │
 │ quá hạn 2 ngày                   │ │ còn 1 ngày           │ │ còn 3 ngày       │
 │ ✦ AI gợi ý mục KT-0016           │ │ Chưa có mục gần      │ │                  │
 └──────────────────────────────────┘ └──────────────────────┘ └──────────────────┘
```

- **Dải hạn** ở đầu: mỗi câu hỏi mở là một chấm theo hạn trả lời (quá hạn, hôm nay, mai, sau đó, tạm dừng chờ dân); bấm một nhóm thì lọc. Bản chữ tương đương: năm con số kèm nhãn.
- **Thẻ cụm:** câu hỏi gom theo cụm câu giống (dữ liệu `similar` đã có). Thẻ cụm có câu đại diện, số người hỏi, hạn gần nhất, gợi ý mục tri thức gần nhất (bút dạ). Cụm đông người thì thẻ rộng hai cột. Câu không có cụm là thẻ đơn.
- Mở một cụm: ngăn phải có các câu của người dân dạng bong bóng (không lộ địa chỉ, như hiện nay), và **phiếu trả lời** dạng tờ giấy nhỏ: bản nháp AI với các con số mang bút dạ, chip điều luật; sửa ngay trên phiếu; nút «Gửi duyệt». Vòng trả lời vẫn là một quy trình cho mỗi câu như hiện nay: phiếu trả lời thuộc câu đang mở; khi nó được duyệt thành mục tri thức, các câu khác trong cụm có nút «Gắn mục này» (đã có) trên thẻ cụm. (Quyết định của người viết thiết kế: không đổi vòng trả lời Flowable.)
- Bảng và cột hiện có giữ làm chế độ «Danh sách» (nút chuyển), cho người quen dùng và cho trình đọc màn hình.

## 8. Kho tri thức: bản đồ căn cứ

- Chế độ mặc định là **đồ thị**: nút mục tri thức (KT), nút thủ tục (`serviceCode`), nút Điều luật (`citations`). Điều luật được nhiều mục dựa vào thì nút lớn hơn. Mục đã thay hiện mờ, mũi tên «thay bằng KT-…». Dùng `graphLayout.js` và cách vẽ SVG của `/do-thi`; phóng to, thu nhỏ, bấm nút mở ngăn chi tiết (nội dung trang chi tiết hiện có).
- **«Xem như ngày»** (đã có ở thanh trên khu Sở) đổi trạng thái `gan-co` của mục theo ngày chọn: kéo qua 01/3/2027 thì các mục dựa vào Luật Hộ tịch 2014 chuyển nét đứt `--warn` với chữ «cần rà lại». Không thêm dữ liệu mới: dùng `flagItems` hiện có với ngày đang xem.
- Chế độ «Danh sách» (bảng hiện có) giữ làm bản tương đương.

## 9. Tiền kiểm hồ sơ (phần 2, làm sau phần Sở)

Theo bản phác của đồng đội, thủ tục trình diễn 1.004873. VNeGov chỉ kiểm trước, không nhận hồ sơ (ADR 0025 giữ nguyên).

1. **Hỏi đáp** (đã có): câu trả lời có nút chính «Chuẩn bị hồ sơ» thay «Lập phiếu chuẩn bị» (đổi tên ở mọi chỗ, `DESIGN.md` ghi một tên cho một việc).
2. **Hồ sơ tiền kiểm** thay phiếu chuẩn bị: tờ giấy bản người dân (5.2) của đúng thủ tục đó, do Xưởng dựng và Lãnh đạo đã duyệt. **Điền sẵn bằng AI** từ câu đã hỏi trong phiên và giấy đã chụp (đọc giấy đã có); ô AI điền mang bút dạ, người dân bấm để xác nhận (thành tick mực). Không lưu sau phiên (giữ trong `sessionStorage` như phiếu hiện nay).
3. **Kiểm tra:** quy tắc đã duyệt và phép kiểm giấy (đã có ở «Thử hoàn cảnh» và đọc giấy) cho ra **ba trạng thái**: «Đủ điều kiện theo căn cứ hiện có», «Còn thiếu» (danh sách thiếu, sai, hết hạn, mỗi dòng kèm điều luật), «Chưa đủ căn cứ». Mô hình chỉ đọc giấy và diễn giải, không kết luận.
4. **Chưa đủ căn cứ:** chuyển thành một câu hỏi vào Hàng việc với hoàn cảnh và chỗ vướng, **che** họ tên và số giấy tờ; người dân nhận mã theo dõi như câu hỏi hiện nay.
5. **Tự kiểm lại:** khi câu trả lời được duyệt, hồ sơ có mã đó chạy lại phép kiểm trong phiên của người dân lúc họ mở trang Theo dõi.
6. **Gợi ý quy tắc mới:** câu trả lời đã duyệt cho một ca Tiền kiểm tạo một đề xuất quy tắc (bút dạ) trong tab Quy tắc của thủ tục ở Xưởng; Lãnh đạo duyệt gói thì lần sau máy tự kết luận.
7. **Theo dõi:** một trang, một ô mã, câu hỏi và hồ sơ chung một chỗ.

Phần này có thiết kế chi tiết và plan riêng sau khi phần Sở xong V4; mục này chốt những gì phần Sở phải chừa sẵn: tờ giấy 5.2 dùng chung, bộ ký hiệu 5.1, chip «Từ câu trả lời HD-…» ở tab Quy tắc.

## 10. Trợ năng, màn hẹp, Chữ lớn

- Mọi vật thể trực quan có bản chữ: tờ giấy có danh sách ô cho trình đọc màn hình (`role="list"`), sơ đồ có bảng bước như `WorkflowChart.js` hiện có, đồ thị và dải hạn có chế độ «Danh sách».
- Dưới 1100px vùng nội dung hoặc khi «Chữ lớn»: sân khấu thành một cột (tờ đang đọc ở trên, quy trình đang mọc ở dưới), hai trang tờ khai thành một trang có nút «Bản gốc / Bản người dân», bìa hồ sơ xếp các tab thành hàng cuộn ngang có nút.
- Bàn phím: mọi chỗ bấm được tới bằng Tab; tờ khai dùng phím như 6.4; đồ thị có ↑↓←→ giữa các nút.

## 11. Tệp sẽ đụng (định hướng, người làm quyết chi tiết)

- `DESIGN.md`: mục mới «Bút dạ, bút mực, con dấu», «Tờ giấy», «Bàn dựng hồ sơ», «Bàn thư», «Bản đồ căn cứ»; viết lại mục Motion; bỏ mô tả khung chat làm trung tâm của G3.
- Thành phần mới ở `app/web/components/paper/` (`Sheet.js`, các dấu), `app/web/app/(so)/thiet-ke/` (bàn, sân khấu, dải việc, bìa, tab), `app/web/components/so/` (dải hạn, thẻ cụm, phiếu trả lời), trang `/so/tri-thuc` (đồ thị).
- Logic thuần mới ở `app/web/lib/` (khớp ô với lớp chữ, dựng bản người dân, gom dải hạn, dựng đồ thị tri thức) có test.
- Máy chủ: route lưu quyết định từng ô của một lần đọc; luật `nhanh-khong-nhan`; công cụ `trich_giay_to`, `phac_buoc_nguoi_dan` và hai kỹ năng; e2e `e2e/xuong.spec.mjs` viết lại cho bố cục mới.
- Tài liệu: `docs/guides/chuyen-vien-so.md`, `docs/guides/lanh-dao-so.md`, README, CHANGELOG, `docs/demo/kich-ban-xuong.md` (đợt G4 làm cùng).

## 12. Vướng mắc của buổi demo 26/11 được giải ở đâu

| Vướng mắc | Giải ở |
|---|---|
| V1, V2 nhánh rẽ, mũi tên tắt | 6.6 luật `nhanh-khong-nhan`, nét đứt, bỏ bước không tạo nhánh |
| V3 mất kết quả rà tờ khai | 6.4 lưu từng ô |
| V4 dữ liệu rác | đợt V0: dọn dữ liệu e2e cũ trên máy demo; `scripts/e2e.sh` tự dọn câu hỏi, mục tri thức và thủ tục nó tạo |
| V5 tìm căn cứ | đợt V2: tìm khớp cả tên văn bản («Luật Hộ tịch»); thêm Điều 32–34 Luật Hộ tịch 2014 vào `app/data/laws/` |
| V6 giấy tờ, bước người dân trống | 6.5, 6.6 hai công cụ AI mới |
| V7 nhãn ô tờ khai bẩn | kỹ năng `doc-mau-to-khai`: luật thuần bỏ «(n)», dòng chấm, dấu «:» cuối trước khi đề xuất; cờ trùng nhãn giữ |
| V8 Lãnh đạo không thấy nội dung | 6.8 |
| V9, V10 màn rối, lặp | 6.2, 6.3 |
| V11 chữ kỹ thuật trên sơ đồ | V0: thay «0 cổng người chốt», «Máy kiểm…» bằng chú giải bằng hình |

## 13. Thứ tự làm

| Đợt | Nội dung | Ghi chú |
|---|---|---|
| V0 | `DESIGN.md`; dọn dữ liệu demo; `e2e.sh` tự dọn | đẩy `main` (tài liệu) + một PR nhỏ |
| V1 | Bộ ký hiệu 5.1, tờ giấy 5.2 (hai chế độ), danh mục chuyển động | nền cho mọi đợt sau |
| V2 | Xưởng: bàn trống, sân khấu, dải việc, bìa hồ sơ; tìm căn cứ; Điều 32–34 | bố cục G3 được thay |
| V3 | Tab Tờ khai (hai trang, lưu từng ô, lật); làm sạch nhãn | |
| V4 | Tab Giấy tờ, Quy trình (luật nhánh, thước giờ), Quy tắc; hai công cụ AI; trình, duyệt, đóng dấu | |
| V5 | Hàng việc: dải hạn, cụm, phiếu trả lời | |
| V6 | Kho tri thức: đồ thị, xem như ngày | |
| G4 | Tài liệu (hướng dẫn, README, CHANGELOG, kịch bản demo) | trước 17:00 06/12 |
| T1+ | Tiền kiểm (thiết kế chi tiết và plan riêng) | sau V4 |

Thiếu thời gian trước 06/12 thì ưu tiên: V0, V1, V2, V3, G4, V4, V6, V5; Tiền kiểm làm tiếp cho buổi chung kết 10/12 nếu thể lệ cho phép đổi repo sau hạn gửi bài (xem mục 15).

## 14. Để lại cho người làm

- Thời lượng, đường cong cụ thể của từng chuyển động trong giới hạn mục 5.3.
- Cách khớp `quote` với lớp chữ PDF/DOCX khi chữ bị ngắt dòng hay khác khoảng trắng; ngưỡng «không thấy trong bản gốc».
- Người mẫu cụ thể của bản người dân (miễn là hư cấu, ghi rõ «Người mẫu»).
- Bố cục chính xác của đồ thị tri thức và dải hạn.
- Chia PR trong từng đợt.

## 15. Câu hỏi còn mở

- **Người làm:** đồng đội thực hiện toàn bộ (chốt 26/11), từ plan tới PR.
- **Còn mở: sau 17:00 06/12 có được đẩy code lên repo không?** Thể lệ trong tay nhóm chỉ ghi hạn gửi bài 06/12, chấm repo 07–09/12, chung kết 10/12. Cho tới khi nhóm hỏi được Ban tổ chức, coi 06/12 là hạn cứng cho phần Sở (V0–V6, G4) và để Tiền kiểm sau; nếu Ban tổ chức cho phép đổi repo sau hạn thì Tiền kiểm làm tiếp tới 10/12.
