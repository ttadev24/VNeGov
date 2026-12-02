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
# Xưởng thủ tục làm lại cho người mới: bảng rà một cột, thiết kế

Ngày 24/11/2026. Trạng thái: đã duyệt hướng; R0 xong (PR #136); R1 có kế hoạch; R2 có kế hoạch chi tiết; R3, R4 chưa, người làm bắt đầu từ mục 9.

## 1. Vì sao làm

Ngày 24/11/2026 nhóm chạy thử Xưởng trên `main` bằng trình duyệt, với vai `chuyenvien.an` và `lanhdao.so`. Luồng gãy ở nhiều chỗ và bố cục rối: người làm sản phẩm còn lúng túng thì người mới chắc chắn không tự dùng được.

Người dùng đích gồm **cả chuyên viên Sở thật lẫn giám khảo OLP** (rà repo ngày 7–9/12/2026), xem như nhau. Luồng demo là một ca dùng của chuyên viên, không phải một đường riêng.

Kết quả mong muốn: một chuyên viên lần đầu mở Xưởng tự đi được từ tài liệu tới gói trình duyệt, và tự gỡ được khi AI cục bộ làm sai, trên một màn gọn, một cột, vừa tầm mắt.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**
- Người mới hiểu Xưởng làm gì và thử được ngay mà không cần tài liệu thật.
- Lúc nào cũng thấy còn việc gì trước khi trình, và việc kế tiếp là gì.
- Mỗi lỗi của AI hay của máy chủ có một câu nói rõ nguyên nhân, kèm cách gỡ ngay trên màn.
- Không cuộn ngang, không cắt chữ; nút chính luôn trong tầm mắt ở cửa sổ 1024px và 1280px.

**Không làm**
- Không đổi mô hình AI: vẫn `qwen3:4b-instruct`.
- Không làm tour hướng dẫn phủ màn hình.
- Không đổi luồng duyệt bốn mắt và gói duyệt ([ADR 0036](../adr/0036-goi-duyet-thu-tuc.md)).

**Phản mục tiêu**, những điều khiến thiết kế thất bại dù chạy được:
- Đề xuất AI chưa được người rà mà vẫn lọt vào gói trình.
- Người dùng mất công rà vì tải lại trang hay đóng tab.
- Ba nơi (Quy trình, Chạy thử, Trình duyệt) trả ba kết quả khác nhau về cùng một quy trình.

## 3. Sổ trục trặc lúc test (24/11)

**A. Máy làm sai, chặn luồng**

1. Phác quy trình luôn lỗi trên `main`. `app/server/index.js:138` truyền `sketchChat: deps.sketchChat`, mà chỉ test mới gán giá trị này, nên khi chạy thật nó là `undefined` và ném TypeError. Giao diện báo «lỗi của hệ thống». Test không bắt được vì luôn tự tiêm `sketchChat`.
2. Thủ tục mới không vào gói. `api.services.draft` có đủ tên và lệ phí đã nhập, nhưng `bundleParts` (`app/server/bundles.js`) tính `changed=false`. Nghi `jsonld` của thủ tục mới trùng đúng `draft`. Hệ quả: hộp xác nhận ghi «Gồm: quy trình», và Lãnh đạo chỉ thấy phần quy trình.
3. Sau khi trình, Chạy thử báo «Chưa có quy trình để chạy thử» vì chỉ đọc bản nháp ở trạng thái `nhap` hoặc `tra-ve`. Đính chính sau khi đọc log: lúc test, Chạy thử báo «Cần ít nhất một bước kết thúc» là đúng, vì khi đó quy trình chưa có bước kết thúc. Lượt «Gửi yêu cầu thêm» ngay sau đã đặt bước bắt đầu và kết thúc mà không báo gì (xem B5), nên Trình duyệt mới qua. Trình duyệt vẫn dùng `structureErrors` như Chạy thử.

**B. Người dùng kẹt, không tự gỡ được**

4. Ô «Loại» của một bước không có Bắt đầu hay Kết thúc. AI quên đặt hai loại này thì không còn cách sửa.
5. «Gửi yêu cầu thêm» không đổi gì mà cũng không nói vì sao.
6. Nhập mã đã có thì Xưởng mở bản cũ và lặng lẽ bỏ các tệp vừa thả.
7. Nhập mã không có trong danh mục thì 3/4 việc dừng lại. Người dùng phải tự hiểu là sang bước Thông tin, rồi quay lại bấm «Phác tiếp phần còn thiếu».
8. Tải lại trang làm mất kết quả AI chưa rà (21 trường tờ khai), và mất luôn bước «Bắt đầu»: thanh bước từ 7 còn 6.
9. Khi AI tắt, bước Tờ khai báo «Máy AI đang không chạy», còn bước Quy trình báo «lỗi của hệ thống». Đính chính: chỉ là hệ quả của A1; đường phác đã có sẵn câu «Máy AI đang không chạy…», và sửa A1 là đủ.

**C. Rối mắt**

10. Màn Quy trình trộn biểu đồ nội bộ với «Các bước giải quyết» dành cho người dân. Kết quả là dòng «Chưa có bước nào» hiện ngay dưới một biểu đồ 9 bước.
11. Biểu đồ phải cuộn ngang, chữ trong ô bị cắt, số bước nhảy lung tung (7 → 9 → 8). Thanh nút dưới đè lên biểu đồ. Bảng bên dài đến mức đẩy nút Giữ, Sửa ra khỏi tầm mắt.
12. Nhãn «AI» (nghĩa là AI đề xuất, chưa xem) dễ nhầm với bước máy làm (✦).
13. Lỗi cấu trúc hiện trong một hộp đỏ chung, không trỏ tới bước nào.
14. Danh sách Xưởng có khoảng 30 bản nháp rác `e2e-…`, không có ô tìm hay bộ lọc. Hàng Chờ duyệt có 5 câu «kiểm thử» quá hạn, vì e2e không dọn dữ liệu sau khi chạy.
15. Giao diện dùng chữ nội bộ như «ảnh chụp đi kèm», «cổng người chốt».

**D. Môi trường**

16. `.env` trỏ `LLM_URL` tới host Ollama. Khi host Ollama không chạy, AI tắt mà `smoke.sh` vẫn xanh.
17. Mô hình 4b phác chưa tốt: đặt hai bước trùng tên và quên bước bắt đầu, kết thúc. Đây là giới hạn thật, và giao diện phải gánh được nó.

## 4. Quyết định

| # | Câu hỏi | Chốt |
|---|---|---|
| 1 | Người mới là ai | Chuyên viên thật và giám khảo, như nhau |
| 2 | Khung Xưởng | Bảng rà một trang, thay thanh 7 bước |
| 3 | Kết quả AI chưa rà | Lưu vào bản nháp, tách khỏi phần đã rà, không bao giờ được trình |
| 4 | Màn Quy trình | Rà trên danh sách, biểu đồ là tab để xem |
| 5 | «Các bước giải quyết» | Chuyển sang thẻ Thông tin, đổi nhãn thành «Các bước người dân thấy», thêm nút «Gợi ý từ quy trình» (không gọi AI) |
| 6 | Dẫn người mới | Khối 3 dòng «Xưởng làm gì» kèm nút «Thử với tài liệu mẫu»; không làm tour |
| 7 | Mô hình AI | Giữ `qwen3:4b-instruct`; giao diện phải chịu được AI yếu |
| 8 | Khung nhìn | Một cột giữa, rộng tối đa khoảng 880px; chi tiết mở tại dòng; nút chính ở đầu cột |
| 9 | Chia việc | Nhiều PR nối nhau; mỗi PR merge được và có e2e riêng |
| 10 | Lưu ở đâu | Dùng chỗ sẵn có: tờ khai ở `service_readings`, quy tắc ở bảng mới `rule_suggestions`, quy trình trong bản nháp. Không đưa vào `services.draft`. [ADR 0039](../adr/0039-luu-de-xuat-ai-chua-ra.md) |
| 11 | Gì là «đề xuất chưa rà» | Lần đọc tờ khai chưa áp dụng và chưa bỏ; đề xuất quy tắc chưa dùng và chưa bỏ; bước quy trình `ai` hay `unsourced` (đã có) |
| 12 | Khi nào mất | Khi dùng, bỏ, hoặc phác lại: lần đọc tờ khai mới thay các lần cũ chưa áp dụng; đề xuất mới cho cùng điều luật thay đề xuất cũ. Không tự hết hạn |
| 13 | Hai chuyên viên | Ai đọc người đó thấy và rà. Việc trình chỉ bị chặn bởi đề xuất của chính người trình |
| 14 | Dọn e2e | `globalTeardown` chạy SQL xoá theo dấu `e2e-%` và `(kiểm thử`; `seed-demo.py` không dùng hai dấu này |

Những quyết định sau do người viết đề xuất và người dùng chưa phản đối:
- Quy trình, Chạy thử và Trình duyệt dùng chung một nguồn kiểm cấu trúc là `structureErrors` (`app/server/luong.js`).
- «Gửi yêu cầu thêm» luôn báo kết quả.
- Khi mã đã có, Xưởng hỏi «Mở thủ tục đó và phác thêm từ các tệp này?».
- Mỗi lỗi AI là một câu theo nguyên nhân, kèm cách gỡ.
- Thay chữ nội bộ bằng chữ thường.
- e2e dọn dữ liệu sau khi chạy.

## 5. Các cách đã cân nhắc

**Khung Xưởng**
- **Bảng rà một trang** (đã chọn). Không ép thứ tự, và người mới luôn biết còn việc gì. Cái giá là phải tách khung của `page.js`.
- Giữ 7 bước và dọn từng màn. Ít đụng code nhất, nhưng người mới vẫn phải đi qua 7 màn, và bước «Bắt đầu» vẫn biến mất.
- Chia theo người xem («Người dân thấy» và «Cán bộ xử lý»). Giải quyết tận gốc việc hai khái niệm «bước» bị trộn, nhưng đổi cách nghĩ so với hiện tại quá nhiều trong hai tuần.

**Màn Quy trình**
- **Danh sách rà kèm tab biểu đồ** (đã chọn). Hết cuộn ngang, không cắt chữ, dễ đi bằng bàn phím và trình đọc màn hình.
- Biểu đồ dọc kèm ngăn kéo. Trực quan hơn, nhưng phải vẽ lại `WorkflowChart.js`, và quy trình dài vẫn phải cuộn dài.
- Giữ biểu đồ ngang và chỉ dọn bố cục. Ít việc nhất, nhưng vẫn cuộn ngang và vẫn cắt chữ.

**Khung nhìn**
- **Một cột giữa, rộng khoảng 880px** (đã chọn). Mắt chỉ đi theo chiều dọc, và màn dễ trình chiếu.
- Hai cột, một bên là việc cần rà, một bên là tài liệu gốc. Đối chiếu nhanh, nhưng màn dày và khó cho người mới.

**Chia việc**
- **Nhiều PR nối nhau** (đã chọn). Thiếu thời gian thì dừng ở đợt nào, `main` vẫn dùng được.
- Một PR lớn. Thiết kế nhất quán hơn, nhưng khó rà, và trễ hạn thì `main` vẫn giữ giao diện cũ.

## 6. Thiết kế

**Trang danh sách `/thiet-ke`.**
- Đầu trang là khối «Xưởng làm gì» dài ba dòng, với hai nút:
  - «Thêm thủ tục», nút chính.
  - «Thử với tài liệu mẫu», nút phụ. Nút này điền mã `2.000635` cùng hai tệp `app/test-fixtures/to-khai-mau.docx` và `qt-cap-ban-sao.docx`, rồi phác luôn.
- Bên dưới có ô tìm theo mã hoặc tên, bộ lọc trạng thái (Bản nháp, Chờ duyệt, Trả về, Đang dùng) và danh sách một cột.

**Bắt đầu thủ tục.**
- Một màn nhỏ: nhập mã, thả tệp (Xưởng đoán loại tệp từ tên), bấm «Phác thủ tục».
- Mã đã có: hỏi người dùng có muốn mở bản đó và phác thêm từ các tệp vừa thả không.
- Mã ngoài danh mục: hỏi ngay tên và nơi nộp trên cùng màn này, rồi chạy đủ bốn việc.
- Phác xong thì vào bảng rà.

**Bảng rà, thay thanh 7 bước.**
- Một cột, rộng tối đa 880px.
- Đầu cột có:
  - Tên thủ tục, mã và trạng thái.
  - Dòng «Còn N việc trước khi trình».
  - Nút chính «Trình duyệt». Nút tắt khi còn việc, kèm một câu nói lý do.
- Năm thẻ: Thông tin, Giấy tờ và tờ khai, Quy tắc, Quy trình, Chạy thử.
  - Mỗi thẻ ghi trạng thái bằng chữ kèm biểu tượng: «AI đã điền, cần rà», «Đã rà» hoặc «Thiếu…».
  - Mỗi thẻ nêu một việc kế tiếp, mở ra tại chỗ hoặc dẫn vào màn của phần đó.
- Luôn có nút «Thêm tài liệu và phác tiếp», thay cho bước «Bắt đầu» từng biến mất.
- Khi Lãnh đạo trả về, lý do hiện ở đầu bảng.

**Đề xuất AI lưu trong bản nháp.**
- Kết quả phác chưa rà được lưu phía máy chủ và đánh dấu «chưa rà»: trường tờ khai nằm ở `service_readings`, đề xuất quy tắc ở `rule_suggestions`, còn bước quy trình chưa giữ nằm trong bản nháp.
- Tải lại trang thì đề xuất vẫn còn.
- Gói chỉ nhận phần đã rà. Trình duyệt bị chặn khi còn đề xuất chưa xử lý.
- Cách lưu: xem [ADR 0039](../adr/0039-luu-de-xuat-ai-chua-ra.md).

**Màn Quy trình.** Hai tab: «Danh sách» (mặc định) và «Biểu đồ».
- **Danh sách:**
  - Mỗi dòng có tên đầy đủ, vai, thời gian và trạng thái (Cần rà, Đã giữ, Đã sửa, Không có câu gốc).
  - Mở một dòng thì thấy câu gốc, các nhánh (ví dụ «Đạt → 4») và bốn nút: Giữ, Sửa, Bỏ, Giao cho AI.
  - Ô «Loại» có đủ Bắt đầu, Bước, Rẽ nhánh, Cổng người chốt, Kết thúc.
  - Lỗi cấu trúc hiện ngay trên dòng liên quan, kèm nút sửa nhanh, ví dụ «Đặt bước 8 làm bước kết thúc» hay «Đổi tên bước 5 vì trùng bước 4».
  - Nút «Giữ tất cả các bước có câu gốc» dành cho người đã đọc xong.
- **Biểu đồ:** chỉ để xem, rộng hết khung; bấm một ô thì nhảy về dòng của bước đó.
- Nhãn «AI đề xuất» đổi thành chữ «Cần rà», để không lẫn với bước máy làm.

**Thẻ Thông tin.** Thêm mục «Các bước người dân thấy» (1 đến 10 dòng), kèm nút «Gợi ý từ quy trình». Nút này lấy tên các bước trên đường chính của quy trình và không gọi AI.

**Chạy thử.** Đọc quy trình đang soạn hoặc đang chờ duyệt. Dùng chung `structureErrors`, và mỗi lỗi trỏ về dòng tương ứng trong danh sách.

**Chữ.** Một lượt rà chữ toàn Xưởng:
- Bỏ thuật ngữ nội bộ.
- Mỗi lỗi AI là một câu theo nguyên nhân, kèm cách gỡ. Ví dụ: «Máy AI trên máy chủ chưa chạy. Nhờ quản trị bật Ollama rồi bấm Thử lại.»

**Hệ thiết kế.**
- Dùng `DESIGN.md` sẵn có: token, biểu tượng Phosphor, thanh bên 248px. Đổi bố cục thì sửa `DESIGN.md` trước rồi mới sửa code.
- Các luật chung phải giữ:
  - Một màu nhấn và một thang bo góc.
  - Chữ trên nút không xuống dòng.
  - Có đủ trạng thái rỗng, đang tải và lỗi.
  - Không dùng chấm trang trí.
  - Khối chữ không quá 65–75 ký tự một dòng.
  - Không cuộn ngang; lỗi đặt ngay cạnh chỗ sai.

## 7. Chia đợt

Mỗi đợt đi theo quy trình: nhánh, PR, CI, merge commit. Thay đổi người dùng thấy được ghi vào `CHANGELOG.md` mục `[Unreleased]` trong cùng commit. Các đợt được gọi R0–R4, để khỏi lẫn với PR1–PR4 cũ của Xưởng.

- **R0 `fix/xuong-luong-gay`**: sửa A1 kèm một test dựng app mà không tiêm `sketchChat` (test này cũng khoá câu lỗi B9); sửa A2; sửa A3 (Chạy thử đọc cả bản chờ duyệt khi không còn bản đang soạn).
- **R1 `feat/xuong-de-xuat-luu`**: lưu đề xuất AI chưa rà (máy chủ, migration nếu cần, ADR); gói chặn đề xuất chưa rà; e2e dọn dữ liệu sau khi chạy.
- **R2 `feat/xuong-bang-ra`**: bảng rà một cột; màn Bắt đầu mới; trang danh sách có tìm và lọc; khối «Xưởng làm gì» với «Thử với tài liệu mẫu».
- **R3 `feat/xuong-quy-trinh-danh-sach`**: tab Danh sách và Biểu đồ; Loại Bắt đầu, Kết thúc; lỗi trên dòng kèm sửa nhanh; «Gửi yêu cầu thêm» báo kết quả; đổi nhãn thành «Cần rà».
- **R4 `feat/xuong-chu-va-buoc-dan`**: «Các bước người dân thấy» kèm «Gợi ý từ quy trình»; rà chữ toàn Xưởng; cập nhật `docs/guides/chuyen-vien-so.md` và README.

Thứ tự ưu tiên khi thiếu thời gian: R0, R2, R3, R1, R4.

## 8. Để người làm tự quyết

- Cách tách `app/web/app/(so)/thiet-ke/page.js` (1094 dòng) thành bảng rà và các phần.
- Chỗ lưu đề xuất AI và hình dạng dữ liệu của nó.
- Câu chữ cụ thể của từng lỗi và từng việc kế tiếp, miễn theo mục 6.

## 9. Cách triển khai từng đợt (dành cho người làm)

Đọc trước khi bắt đầu một đợt R1–R4. R0 đã xong (PR #136). Thiết kế này chỉ chốt hướng; mỗi đợt còn những chỗ phải quyết cùng người giao việc trước khi viết code. Hướng dẫn dưới đây dành cho người làm cùng Claude Code có cài bộ kỹ năng `superpowers`; tên trong ngoặc là tên kỹ năng để gọi.

### 9.1 Trình tự cho mỗi đợt

1. **Đọc bối cảnh.** Đọc thiết kế này (mục 3, 4, 6 và dòng của đợt trong mục 7), `DESIGN.md`, `CONTRIBUTING.md`, và các tệp mục 6 nêu. Chạy stack và tự đi lại luồng hiện tại một lần trên trình duyệt, vai `chuyenvien.an`, trước khi sửa.
2. **Động não (`superpowers:brainstorming`).** Thảo luận với người giao việc để chốt các câu hỏi mở của đợt ở mục 9.2. Đừng tự đoán: mỗi câu có câu trả lời khác thì code khác. Với đợt giao diện (R2, R3, R4), nên vẽ phác bằng chữ hoặc mockup để người giao việc nhìn và chọn.
3. **Vặn hỏi (`grill-me`).** Khi đã có phương án, để Claude hỏi dồn từng nhánh quyết định, mỗi câu kèm câu trả lời đề xuất, cho tới khi hai bên cùng hiểu. Ghi mỗi quyết định vào thiết kế này (mục 4), không chỉ để trong cuộc trò chuyện.
4. **Thiết kế giao diện (`ui-ux-pro-max:ui-ux-pro-max`).** Chỉ cho đợt có giao diện. Hệ thiết kế là `DESIGN.md` sẵn có; không sinh hệ mới. Đổi bố cục thì sửa `DESIGN.md` trước, trong cùng PR.
5. **Viết kế hoạch (`superpowers:writing-plans`).** Lưu ở `docs/design/2026-MM-DD-xuong-rN-plan.md`, theo mẫu [kế hoạch R0](2026-11-24-xuong-r0-plan.md): mỗi task có tệp, chữ ký hàm, test cụ thể. Đưa người giao việc đọc và đồng ý trước khi làm.
6. **Làm theo kế hoạch.** Dùng `superpowers:executing-plans` (làm ngay trong phiên, rẻ) hoặc `superpowers:subagent-driven-development` (mỗi task một agent và một reviewer, kỹ hơn). Mọi task theo `superpowers:test-driven-development`: viết test, thấy đỏ, rồi mới sửa. Lỗi khó thì dùng `superpowers:systematic-debugging`.
7. **Rà và hoàn tất.** Rà cả nhánh bằng `superpowers:requesting-code-review` với một reviewer mới. Trước khi báo xong, kiểm bằng `superpowers:verification-before-completion`. Mở PR theo `superpowers:finishing-a-development-branch` và quy định nhánh trong `CLAUDE.md`.
8. **Kiểm trên trình duyệt.** Đi lại đúng các ca ở mục 10 trên stack thật, không chỉ dựa vào test.

### 9.2 Câu hỏi mở cần thảo luận theo đợt

**R1, lưu đề xuất AI**
- Lưu ở đâu: cột mới trên `drafts` / `services`, hay một trường trong `body`? Cần ADR.
- Những gì được tính là «đề xuất chưa rà»: trường tờ khai, đề xuất quy tắc, bước quy trình chưa giữ, hay còn gì khác?
- Đề xuất bị xoá khi nào: khi người dùng bỏ, khi phác lại, khi trình, hay sau một thời hạn?
- Hai chuyên viên cùng mở một thủ tục thì đề xuất của ai hiện?
- e2e dọn dữ liệu bằng cách nào mà không xoá nhầm dữ liệu minh hoạ của `seed-demo.py`?

**R2, bảng rà**: đã chốt ngày 24/11, xem bảng dưới. Kế hoạch: [2026-11-24-xuong-r2-plan.md](2026-11-24-xuong-r2-plan.md).

| Câu hỏi | Chốt |
|---|---|
| Thứ tự với R1 | R1 do đồng đội làm song song. Thẻ đọc `blockers` của `/check`; khi R1 merge, `pendingSuggestions` tự vào đó. R1 gắn `pending: true` cho mục đề xuất để thẻ tách «cần rà» khỏi «thiếu». Trước khi R1 merge, «cần rà» của Tờ khai và Quy tắc chỉ đúng trong phiên. |
| Bấm thẻ đi đâu | Thông tin mở tại chỗ. Giấy tờ và tờ khai, Quy tắc, Quy trình, Chạy thử vào màn riêng qua `?phan=<id>`, có đầu «← Bảng rà». Các phần vẫn gắn sẵn, chỉ ẩn, nên việc phác đang chạy không đứt. |
| Mẫu `2.000635` đã có bản nháp | Hỏi «Làm lại từ đầu» (bỏ bản nháp bằng đường bỏ sẵn có rồi phác lại) hoặc «Mở bản đang làm». Bản đang chờ duyệt chỉ cho «Mở». |
| Bộ lọc danh sách | Route list đọc thêm `drafts` (`cho-duyet`, `tra-ve`), mỗi mã một trạng thái theo ưu tiên Trả về > Chờ duyệt > Bản nháp > Đang dùng. Tìm (mã, tên không dấu) và lọc trên trang; mặc định «Tất cả». |
| Trong lúc phác | Bấm «Phác thủ tục» vào bảng rà ngay; mỗi thẻ hiện việc phác của nó (Đang phác…, lỗi kèm Thử lại). «Thêm tài liệu và phác tiếp» mở lại màn Bắt đầu với mã đã khoá. |
| Trạng thái thẻ | Suy hoàn toàn từ dữ liệu (`cardState` thuần thay `stepState`), không có nút «Đánh dấu đã rà». Việc phác đang chạy hoặc lỗi đè lên mọi trạng thái. Chạy thử không bắt buộc, không tính vào «Còn N việc». |
| Nút chính | Bỏ bước «Rà và trình» và `ActionBar`. «Trình duyệt» ở đầu bảng, mở xác nhận ngay dưới đầu bảng. Màn riêng không có nút trình. Trạng thái lưu ở đầu bảng. |
| Tách `page.js` | Chỉ tách phần nhìn (`ServiceList`, `StartScreen`, `BoardHeader`, `Board`, `PartScreen`) và logic thuần (`lib/board.js`). Trạng thái và luồng phác ở lại `page.js`. Tách trạng thái để sau 9/12 nếu cần. |

Người viết tự quyết, người dùng chưa phản đối: mã ngoài danh mục thì bấm «Phác» tra mã trước, 404 thì hiện ô Tên và Nơi nộp ngay trên màn rồi mới chạy đủ bốn việc (B7); mã đã có (không phải bản mẫu) thì hỏi mở và phác thêm, giữ tệp đã thả (B6); Chờ duyệt là bảng chỉ đọc; Trả về hiện lý do ở đầu bảng; dưới 1024px vẫn một cột, bỏ `<select>` chọn bước.

**R3, Quy trình dạng danh sách**
- Mặc định mở tab «Danh sách» hay «Biểu đồ»? Thiết kế chọn Danh sách; người giao việc có thể đảo lại.
- Danh sách sửa nhanh gồm những lỗi nào của `structureErrors`, và mỗi lỗi sửa ra sao?
- Có giữ nút «Giữ tất cả các bước có câu gốc» không? Nút này nhanh, nhưng có thể khiến người dùng giữ mà không đọc.
- «Gửi yêu cầu thêm» báo kết quả thế nào: liệt kê từng thay đổi, hay chỉ đếm số thay đổi?

**R4, chữ và các bước người dân thấy**
- Danh sách thuật ngữ nội bộ cần thay, và chữ thay thế cho từng thuật ngữ.
- «Gợi ý từ quy trình» lấy những bước nào khi quy trình có nhánh trả lại?
- Câu lỗi khi AI tắt ở màn Quy trình còn vế «Chữ của tài liệu vẫn ở bên trái», không đúng ngữ cảnh này.

### 9.3 Điểm nhỏ còn để lại từ R0

Reviewer của R0 ghi ba điểm, chưa sửa:
- Thủ tục chưa xuất bản, đã duyệt với ngày hiệu lực tương lai, vẫn gửi lại được bản y hệt cho tới ngày đó (`bundles.js`).
- Chạy thử lấy thủ tục từ `services.draft` chứ không từ bản đang chờ duyệt, nên nếu chuyên viên lưu lại sau khi trình, Lãnh đạo chạy thử bản mới đó (`trialRun.js`).
- Lượt chạy thử đang chạy bị cắt nếu Lãnh đạo duyệt quy trình với ngày hiệu lực tương lai giữa chừng.

## 10. Kiểm chứng

**Mỗi đợt chạy:**
- `cd app && npm test`
- `cd app && npm run lint`
- `uvx reuse lint`
- `./scripts/smoke.sh`
- `./scripts/e2e.sh`

**Kiểm tay bằng trình duyệt**, vai `chuyenvien.an`, trên một stack sạch, host Ollama bật:
1. «Thử với tài liệu mẫu» → bảng rà → rà đủ năm thẻ → Chạy thử tới bảng kết quả → Trình duyệt.
2. Tải lại trang giữa chừng: đề xuất AI vẫn còn.
3. Thử từng ca: mã đã có, mã ngoài danh mục, tệp 110 trang, AI tắt. Mỗi ca phải có một câu rõ và một đường gỡ.
4. `lanhdao.so` duyệt và trả về, thấy đủ thông tin lẫn quy trình trong gói.
5. Cửa sổ 1280px và 1024px: không cuộn ngang, nút chính trong tầm mắt.
