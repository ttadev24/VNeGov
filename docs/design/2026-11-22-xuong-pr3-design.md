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
# Thiết kế: «Phác thủ tục» ở bước ① (Xưởng PR 3)

Ngày: 2026-11-22. Trạng thái: chờ duyệt. Thiết kế cha: [2026-11-20-xuong-thu-tuc-design.md](2026-11-20-xuong-thu-tuc-design.md), mục 5.3 và mục 10 (PR 3). Bản này chỉ ghi phần PR 3 cần chốt thêm; phần thiết kế cha đã chốt thì không nhắc lại.

## 1. Ý định

Người mới vào Xưởng phải tự đi qua 5 bước, mỗi bước có một nút AI riêng (Tra mã ở ①, Đọc từ tài liệu ở ③, Nhờ AI đề xuất ở ④, Phác quy trình ở ⑤). PR 3 gom chúng thành **một nút ở ①**: nhập mã, thả tài liệu, bấm «Phác thủ tục», rồi đi rà từng bước đã có sẵn nội dung AI điền. Đây là khoảnh khắc demo «từ một tệp Word, vài phút có một thủ tục» của thiết kế cha.

Nguyên tắc giữ nguyên: AI đề xuất, người quyết định. Phác không áp dụng gì thay cán bộ ở những chỗ hiện nay đang phải xác nhận (thẻ tờ khai, đề xuất quy tắc, bước quy trình).

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**
- Bước ① có: ô mã, ô thả tối đa 5 tệp, **mỗi tệp một nhãn** (mục 4), nút chính «Phác thủ tục», và một dòng tiến độ cho mỗi việc.
- Bốn việc chạy bằng đúng các đường máy chủ đã có; việc này lỗi thì việc kia vẫn chạy.
- Bước nào AI đã điền thì trên thanh bước ở trạng thái `review` («AI đã điền, cần bạn rà») cho tới khi cán bộ mở bước đó.
- «Tra mã» vẫn dùng được riêng như hiện nay (người chỉ muốn tra mã không bị ép phác).

**Không làm**
- Không thêm đường máy chủ mới, không thêm logic AI mới, không thêm thư viện.
- Không đoán loại tệp bằng AI (người dùng chọn gắn nhãn, 22/11).
- Không phác cho thủ tục đã có (bước ① không hiện với thủ tục đã có, như hiện nay).
- Không Chạy thử (PR 4), không Phiếu thẩm định (PR 5).

**Phản mục tiêu (làm xong mà vẫn coi là hỏng)**
- Một thẻ tờ khai, một đề xuất quy tắc hay một bước quy trình vào bản nháp mà cán bộ chưa bấm xác nhận/giữ/dùng.
- Một việc lỗi làm dừng các việc khác, hoặc làm mất phần cán bộ đã gõ.
- Phác ghi đè nội dung cán bộ đã gõ ở ② mà không hỏi (phác dùng đúng câu hỏi «Thay» của Tra mã khi bản nháp đã có chữ; mục 6 bước 1).
- Một dòng tiến độ ra rỗng mà không nói vì sao.

## 3. Ràng buộc

Như thiết kế cha mục 3 (PoF, DESIGN.md trước code, `web/` và `server/` không import nhau, Claude mặc định và Ollama dự phòng, không log nội dung). Thêm hai ràng buộc rút từ code hiện có:

- **Đề xuất quy tắc cần thủ tục đã có hàng trong cơ sở dữ liệu**: `POST /api/rules/:code/suggest` gọi `serviceRow` và trả 404 khi chưa có. Thủ tục mới chỉ tự lưu khi đã rời ① (`leftStart`) và khi `autosaveReady` (mã hợp lệ, có tên, có nơi nộp). Bước ④ và ⑤ (`RulesTab`, `WorkflowTab`) chỉ được dựng khi `!isNew`.
- **Đang mở khung đọc tài liệu thì tự lưu tạm dừng và ô mã khoá** (`ready: … reading === null`, `readOnly={… reading !== null}`). Phác phải lưu bản nháp **trước** khi mở khung đọc tờ khai.

## 4. Nhãn tệp (người dùng chọn: gắn nhãn khi thả)

- Mỗi tệp đã thả là một dòng: tên tệp, một `<select>` «Loại tài liệu» và nút bỏ tệp. Ba nhãn: **Mẫu tờ khai**, **Quy trình nội bộ**, **Quyết định công bố**.
- Nhãn gợi sẵn theo tên tệp, cán bộ đổi được: tên có «to-khai», «tờ khai», «mau» → Mẫu tờ khai; «qt», «quy-trinh», «quy trình» → Quy trình nội bộ; còn lại → Quyết định công bố. So không dấu, không phân biệt hoa thường. Hàm thuần, có test.
- **Tối đa một tệp «Mẫu tờ khai»** vì bộ đọc tờ khai đọc một tệp một lần. Chọn nhãn này cho tệp thứ hai thì tệp trước chuyển về nhãn gợi ý của nó, kèm một câu báo. *(Quyết định của người viết.)*
- Kiểm tệp như hiện nay ở ⑤: PDF hoặc `.docx`, tối đa 10 MB, đúng chữ ký tệp (`docType`, `fileLooksLike`); dùng lại các hàm đó.

## 5. Các cách đã cân nhắc

- **(1) Bước ① ra lệnh, mỗi bước tự chạy phần của mình** *(người dùng chọn, 22/11)*. ① giữ tệp và nhãn, tra mã, lưu nháp, rồi đưa cho `DocReader`, `WorkflowTab`, `RulesTab` một «lệnh chạy»; mỗi phần chạy đúng luồng đã có (thẻ xác nhận, biểu đồ hiện dần, «Dùng đề xuất») và báo tiến độ về ①. Không chép logic; hành vi đã có test và e2e giữ nguyên; giá là ba chỗ nối giống nhau.
- (2) ① tự gọi cả bốn đường rồi đổ kết quả xuống: tiến độ gọn một chỗ, nhưng phải viết lại phần đọc stream và trạng thái chờ của bộ đọc tờ khai và của phác quy trình. Bỏ: trùng code, dễ lệch.
- (3) Một đường gộp phía máy chủ: bỏ, vì trạng thái nằm ở trình duyệt và đề xuất quy tắc phải chạy lần lượt trên mô hình máy; gộp không gọn hơn mà thêm một đường cần test.

## 6. Luồng «Phác thủ tục»

Bấm «Phác thủ tục» (bật khi mã hợp lệ; tệp không bắt buộc):

1. **Tra mã** bằng `lookUp` hiện có. Có ảnh chụp thì điền như «Tra mã». Mã đã có trong danh sách: giữ hành vi hiện nay (mở thủ tục đó, báo một câu) và **dừng phác**. Mã không có ảnh chụp (404): dòng tiến độ nói «Mã chưa có trong ảnh chụp đi kèm: điền tay ở bước Thông tin», và phác đi tiếp nếu lưu được (bước 2). Khi Tra mã hỏi lại (`lookupNext` trả `ask-fill` hay `ask-open` vì cán bộ đã gõ gì đó ở ②), phác **chờ câu trả lời** ở thanh hành động như hiện nay; dòng tiến độ nói «Chờ bạn chọn ở thanh dưới». Chọn «Mở thủ tục đó» thì dừng phác; chọn không điền thì đi tiếp với bản nháp như đang có. *(Quyết định của người viết.)*
2. **Lưu bản nháp ngay**, không chờ rời ① (đặt `leftStart`, gọi `save`). Lưu xong thì `save` xoá «Hoàn tác» của lần tra mã như mọi lần tự lưu (page.js `setLooked(… undo: null)`): **sau khi phác, Tra mã không còn «Hoàn tác»**. Mỗi giá trị vẫn mang dấu nguồn và bước ② ở `review`, nên cán bộ rà và sửa tay. Phản mục tiêu 3 (mục 2) chỉ áp cho «Tra mã» bấm riêng. *(Quyết định của người viết: giữ «Hoàn tác» qua một lần lưu nghĩa là lưu lại bản trước khi điền, mà bản đó thường không lưu được vì chưa có tên.)*
   Không lưu được vì thiếu tên hoặc nơi nộp: **cả ba việc sau đều chưa chạy**. Mỗi dòng nói «Cần tên thủ tục và nơi nộp hồ sơ ở bước Thông tin để AI phác phần này», kèm nút sang bước ②. Lý do: nếu mở bộ đọc tờ khai thì tự lưu tạm dừng, cán bộ điền tên xong cũng không lưu được. Khi bản nháp đã lưu được (tự lưu sau khi rời ①), ① hiện nút «Phác tiếp phần còn thiếu» chạy các việc chưa chạy. Phác **không tự chạy lại**. *(Quyết định của người viết.)*
3. Ba việc sau chạy **song song**, mỗi việc nhận lệnh từ ①:
   - **Tờ khai**: tệp nhãn «Mẫu tờ khai» được đưa cho bộ đọc (`DocReader`, `kind=form`); bộ đọc mở trong bước ③ và chạy như khi cán bộ tự thả tệp. Không có tệp này: dòng nói «Không có tệp mẫu tờ khai».
   - **Quy trình**: các tệp nhãn «Quy trình nội bộ» và «Quyết định công bố» được tải lên (`…/workflow/sources`) rồi phác (`…/workflow/sketch`) với câu yêu cầu mặc định «Tạo quy trình giải quyết thủ tục <tên thủ tục>». Không có tệp nào: dòng nói «Không có tài liệu quy trình». `WorkflowTab` đang có bản nháp quy trình khác mở (xung đột 409): dòng nói như màn ⑤ hiện nay và không phác.
   - **Quy tắc**: lấy các Điều trong căn cứ pháp lý của bản nháp vừa điền, **chỉ giữ Điều đang có hiệu lực** vào ngày đang xem («Xem như ngày»). Bỏ Điều chưa có trong kho, chưa có hiệu lực, đã hết hiệu lực hoặc đã bị thay (trạng thái `missing`, `pending`, `expired`, `replaced` của `citationStatus`). Giữ **tối đa 3 Điều** theo thứ tự trong căn cứ. *(Quyết định của người viết: AI không đề xuất quy tắc từ luật không áp dụng.)* Sau đó gọi `…/suggest` **lần lượt** từng Điều. Đề xuất nằm chờ ở ④ («Dùng đề xuất»), nhóm theo Điều. Không có Điều nào: dòng nói «Căn cứ pháp lý chưa có Điều nào trong kho điều luật».
4. Mỗi dòng tiến độ có trạng thái **đang chạy / xong / rỗng kèm lý do / lỗi kèm lý do và «Thử lại»** (biểu tượng + chữ, không chỉ màu). «Thử lại» chỉ chạy lại việc đó.
5. Việc nào ra nội dung thì bước của nó thành `review` cho tới khi cán bộ mở bước đó (lúc đó tính lại bằng `stepState` như hiện nay). Tra mã điền thông tin chung và giấy tờ phải nộp (`fillFromLookup`), nên khi nó điền thì cả ② và ③ thành `review`. Bộ đọc tờ khai ra thẻ cũng làm ③ thành `review`. Một bước đã `review` thì không bị tính hai lần.

Trong lúc phác, cán bộ đi sang bước khác được; các việc vẫn chạy (các bước đều đã được dựng, chỉ ẩn). Rời Xưởng («Quay lại danh sách») khi còn việc đang chạy: hộp hỏi hiện có hỏi thêm câu «Còn việc AI đang chạy». *(Quyết định của người viết.)*

## 7. Chỗ nối (cho người làm)

- Mỗi phần nhận một prop lệnh dạng `{ id, … }` (mỗi lần bấm một `id` mới, để chạy lại bằng «Thử lại» mà không chạy hai lần khi dựng lại) và một callback `onJob(status)` báo về ①. Phần chạy lệnh đúng một lần cho mỗi `id`.
- `RulesTab` hiện chỉ giữ đề xuất của một Điều mỗi lúc (`Suggest`): cần giữ đề xuất của nhiều Điều cùng lúc.
- `DocReader` hiện nhận tệp qua ô thả của nó: cần nhận thêm một tệp từ lệnh và tự bắt đầu đọc.
- `WorkflowTab` hiện tải tệp qua `upload` và phác bằng `sketch`. `sketch()` không nhận tham số mà đọc `prompt` và `files` từ state, nên lệnh phải đặt state đó trước, hoặc `sketch` phải nhận tham số.
- `DocReader` chỉ được dựng khi `reading !== null`. Lệnh Tờ khai phải mở khung đọc (`openReader('form')`) rồi đưa tệp vào.
- `StepBar` chưa vẽ trạng thái `review` (hiện chỉ có `todo`, `done`, `warn`), dù DESIGN.md đã định nghĩa nó: cần thêm.
- Logic thuần (gợi nhãn theo tên tệp, chọn tối đa 3 Điều, gộp trạng thái các việc thành dòng tiến độ và trạng thái `review` của thanh bước) để trong `app/web/lib/` (ví dụ mở rộng `wizard.js`), có test.

## 8. Giao diện

Theo DESIGN.md mục «Xưởng steps» (bước ① đã được mô tả: ô mã, ô thả 5 tệp, «Phác thủ tục» là nút chính thay cho nút bước sau, mỗi việc một dòng tiến độ). **Sửa DESIGN.md trước code** để thêm: dòng tệp có `<select>` «Loại tài liệu» (44px, 64px ở Chữ lớn), câu báo khi đổi tệp «Mẫu tờ khai», nút «Phác tiếp phần còn thiếu», và thứ tự bốn dòng tiến độ (Thông tin chung và giấy tờ, Tờ khai, Quy trình, Quy tắc). Ở 375px dòng tệp xuống hai hàng (tên trên, nhãn và nút bỏ dưới).

## 9. Kiểm thử

- Unit: gợi nhãn theo tên tệp; chỉ một «Mẫu tờ khai»; chọn Điều (bỏ Điều không có trong kho, tối đa 3, giữ thứ tự); trạng thái dòng tiến độ và `review`.
- Component/e2e trình duyệt (`e2e/xuong.spec.mjs`): thủ tục mới mã **`2.000635`** (Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh). Đây là mã duy nhất có ảnh chụp mà chưa có trong cơ sở dữ liệu mẫu: `1.004873` đã có sẵn nên phác sẽ mở hàng đó rồi dừng. Tệp `qt-cap-ban-sao.docx` (quy trình cấp bản sao từ sổ gốc) mang nhãn «Quy trình nội bộ», kèm một tệp mẫu tờ khai. Kết quả cần thấy: bốn dòng ra «xong» hoặc «rỗng kèm lý do», các bước ②③④⑤ ở `review`. Ở ③, `x:fields` chưa có trường nào từ bộ đọc khi chưa bấm «Áp dụng»; giấy tờ phải nộp do Tra mã điền thì có. Ở ④, bộ quy tắc chưa có quy tắc nào khi chưa bấm «Dùng đề xuất». Test tạo hàng `2.000635` nên phải dọn khi xong hoặc dùng cách cô lập như các test hiện có. Kịch bản demo dùng cùng mã và tệp này. Trả lời AI được giả lập bằng `page.route` như các test hiện có, để test không phụ thuộc mô hình.
- Một ca lỗi: đường đề xuất quy tắc trả lỗi → dòng Quy tắc lỗi kèm «Thử lại», ba dòng kia vẫn xong.
- Cần thêm **một tệp mẫu tờ khai** `.docx` vào `app/test-fixtures/` (nhóm tự soạn, có header trong `REUSE.toml`).
- Kiểm mắt 1440px, 1280px, 375px; bảng trong `CONTRIBUTING.md` quyết định chạy thêm script nào.

## 10. Để người làm quyết

- Tên prop, hình dạng lệnh và callback; nơi đặt logic thuần.
- Cách hiện đề xuất của nhiều Điều ở ④ (nhóm, thứ tự), miễn theo DESIGN.md.
- Câu chữ chính xác của các dòng tiến độ (theo giọng văn DESIGN.md).
- Có cần ADR không: thiết kế này không thêm công nghệ mới nên mặc định **không** ADR; ghi vào `CHANGELOG.md` `[Unreleased]`, hướng dẫn Chuyên viên Sở và `docs/architecture.md` nếu cần.

## 11. Nhánh và PR

PR #129 và #130 còn chờ merge. PR 3 tách nhánh `feat/xuong-phac-thu-tuc` từ `feat/xuong-bieu-do` (xếp chồng như PR 2 trên PR 1b), đổi đích về `main` sau khi #130 merge. Kế hoạch chi tiết viết ở `docs/design/2026-11-22-xuong-pr3-plan.md`.
