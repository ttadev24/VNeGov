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
# Thêm một thủ tục mới bằng trình thiết kế

Ví dụ: thủ tục **"Chứng thực chữ ký trong giấy tờ, văn bản"**. Người quản trị nghiệp vụ nhập giấy tờ, lệ phí, thời hạn, các trường tờ khai và chọn căn cứ pháp lý từ kho điều luật; bấm **Xuất bản** là thủ tục có ngay trong danh mục, có biểu mẫu nộp, có URI dữ liệu liên kết và được trợ lý trích dẫn. Không vẽ BPMN, không sửa mã: luồng Flowable sinh từ luồng của thủ tục (Một cửa tiếp nhận → AI ghi chú → Công chức thẩm định, có thể qua nhánh xác minh → Lãnh đạo ký duyệt hoặc trả về → Một cửa trả kết quả; trả lại bổ sung hoặc từ chối ở các bước tương ứng).

Cần có: hệ thống đang chạy (`./scripts/init-env.sh && docker compose up -d`, xem [README](../../README.md)) và một tài khoản quản trị, mật khẩu `DEMO_USER_PASSWORD` trong `.env`. Xưởng có hai vai:

| Vai | Tài khoản thử | Làm được gì |
|---|---|---|
| **Sở** (`designer`) | `quantri` (`quantri.dongnai` ở instance Đồng Nai) | Mọi việc trong hướng dẫn này: nhập, sửa, **Lưu nháp**, **Xuất bản**, **Đọc từ tài liệu**, và ở Kho thì cài, lấy về, nâng cấp, sửa nguồn |
| **Bộ** (`designer-bo`) | `quantri.bo` (`quantri.bo.dongnai` ở instance Đồng Nai) | Chỉ xem và chạy thử: mở thủ tục, **Tra mã**, sửa trên màn hình để thử, xem trước, **Xem giấy mẫu**, **Chạy thử**; ở Kho thì tìm, xem và so sánh gói. Không lưu, không xuất bản, không đọc từ tài liệu |

Các bước dưới đây đăng nhập bằng `quantri` (Sở) và làm từ đầu đến cuối. Đăng nhập bằng `quantri.bo` thì Xưởng có một dải chữ đầu trang: «Bạn xem Xưởng với vai Bộ: chỉ xem và chạy thử, không lưu hay xuất bản.» (ở Kho là «Bạn xem Kho với vai Bộ: chỉ xem và so sánh gói, không cài, lấy về, nâng cấp hay sửa nguồn.»), và chân trang chỉ còn **Quay lại danh sách** cùng **Chạy thử**. Mỗi bước dưới đây ghi chỗ nào vai Bộ khác. Máy đã cài từ trước khi có vai Bộ phải chạy `./scripts/upgrade-roles.sh` một lần (xem [README](../../README.md#cài-đặt-và-chạy)); không có nó thì `quantri.bo` chưa tồn tại.

## Bước 1. Mở Xưởng

Mở http://localhost:8000, **Đăng nhập** bằng `quantri`, chọn tab **Thiết kế thủ tục**, bấm **Thêm thủ tục mới**. Vai Bộ cũng thấy tab này; vì Bộ không lưu được, vai Bộ nên mở một thủ tục đã có trong danh sách. Một bản nháp mới chưa lưu lần nào chưa có luồng (luồng mặc định chỉ sinh khi **Lưu nháp**), nên với bản nháp đó Bộ không chạy thử được và chỗ cần luồng ghi «Thủ tục này chưa có luồng; người của Sở cần lưu nháp trước».

Xưởng chia thành ba cột và một chân trang:

| Cột | Nội dung |
|---|---|
| **Nguyên liệu** | Mã thủ tục và nút **Tra mã**; nút **Đọc từ tài liệu** cho quy trình nội bộ và mẫu tờ khai; danh sách giấy tờ phải nộp |
| **Thủ tục** | Thông tin chung, nơi nộp hồ sơ, thông tin người dân khai, luồng xử lý (các bước, nhánh xác minh, ngân sách giờ), căn cứ pháp lý |
| **Người dân sẽ thấy** | Khung điện thoại xem trước với hai màn **Danh sách** và **Nộp hồ sơ**, dựng từ bản nháp đang sửa |
| Chân trang | **Quay lại danh sách**, dòng báo rào chắn, **Lưu nháp**, **Chạy thử**, **Xuất bản cho N phường**; luôn hiện ở đáy màn hình |

Từ 1024px bề ngang ba cột nằm cạnh nhau. Dưới 1024px (điện thoại) chúng thành ba tab **Nguyên liệu**, **Thủ tục**, **Xem trước**: mũi tên trái, phải chuyển tab, Home và End về tab đầu và cuối. Thủ tục mới mở ở tab Nguyên liệu, thủ tục đã có mở ở tab Thủ tục. Chân trang luôn thấy ở cả hai cách bố trí.

## Bước 2. Nguyên liệu: mã thủ tục và giấy tờ

**Mã thủ tục** (cột Nguyên liệu): mã trên Cổng Dịch vụ công quốc gia, chữ thường, số, dấu chấm, gạch ngang, 3–40 ký tự; không trùng thủ tục đã có. Luồng Flowable có khóa `svc-<mã>`. Mã chỉ sửa được khi thủ tục còn mới. Đã biết mã thì có thể bấm **Tra mã** để điền sẵn phần còn lại (mục "Nhập theo mã thủ tục" dưới đây); không thì gõ tay các bước sau.

**Giấy tờ phải nộp:** bấm **Thêm giấy tờ** cho từng giấy, đánh dấu **Bắt buộc** khi cần; kéo để đổi thứ tự. Phải có ít nhất một giấy tờ bắt buộc. Ví dụ: "Bản chính hoặc bản sao có chứng thực giấy tờ tùy thân còn giá trị sử dụng"; "Giấy tờ, văn bản mà mình sẽ ký".

Danh sách này lấy từ trang thủ tục trên Cổng Dịch vụ công quốc gia. Trợ lý trích chính thủ tục này khi nói về giấy tờ; nếu muốn trích điều luật quy định giấy tờ, Điều đó phải có trong kho (`app/data/laws/`, xem [app/data/README.md](../../app/data/README.md)).

## Nhập theo mã thủ tục

Bước này không bắt buộc và chỉ dùng cho thủ tục mới. Gõ mã vào ô **Mã thủ tục** rồi bấm **Tra mã** (hoặc nhấn Enter trong ô mã). Xưởng tìm giá trị quốc gia của mã đó theo thứ tự:

1. **Gói quốc gia đã giữ** trong Kho (phiên bản cao nhất): lấy nguyên giá trị quốc gia gồm tên, lĩnh vực, giấy tờ, lệ phí, thời hạn, căn cứ. Gói chưa có nhãn thẩm định thì dòng kết quả thêm "gói chưa thẩm định".
2. **Ảnh chụp đi kèm** của phần mềm, khi instance không giữ gói quốc gia nào cho mã đó: dòng kết quả ghi "ảnh chụp đi kèm (chưa thẩm định, không chữ ký)". Giá trị trong ảnh chụp không bị khoá, nên cần đối chiếu với nguồn chính thức trước khi xuất bản. Hiện có bốn mã: ba thủ tục mẫu (1.000894, 1.004873, 2.000815) và 2.000635 «Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh», thủ tục chỉ có ở cấp quốc gia. Instance nạp thủ tục mẫu (`SEED_SERVICES=true`, mặc định) đã có hàng cho ba mã mẫu, nên ở đó tra một trong ba mã chỉ mở hàng có sẵn; điền từ ảnh chụp xảy ra với instance đặt `SEED_SERVICES=false` (như stack Đồng Nai) và với mã chưa có hàng, như 2.000635 (instance mặc định không xuất bản nó). Tra 2.000635 điền tên, lệ phí 8.000 đồng (phí khai thác thông tin cơ sở dữ liệu hộ tịch, TT 281/2016 Điều 4), thời hạn, giấy tờ và bảy căn cứ từ sáu văn bản (Luật Hộ tịch 2014, NĐ 123/2015, NĐ 104/2022, TT 04/2020, TT 281/2016, TT 85/2019), đều qua chốt chặn ngày hiệu lực; dữ liệu và các điểm chưa chắc của nó nằm ở [app/data/README.md](../../app/data/README.md) và trang `/nguon`.

Kết quả là một dòng dưới ô mã, ví dụ "Điền từ ảnh chụp đi kèm (chưa thẩm định, không chữ ký), 2 giấy tờ, lệ phí, 8 căn cứ" cho mã 2.000815 trên một instance không nạp thủ tục mẫu, hoặc "Điền từ gói quốc gia <mã>/quoc-gia@<phiên bản>, …" khi instance giữ gói. Nếu có căn cứ chưa nạp vào kho điều luật, dòng này liệt kê "Căn cứ chưa có trong kho điều luật" và **Xuất bản sẽ bị từ chối cho tới khi các Điều này được nạp vào kho** (xem phần "Giới hạn"); căn cứ đã bị thay thế được liệt kê kèm văn bản thay. Các ô khác của bản nháp được điền sẵn; thông báo "Đã điền thủ tục mới từ mã …" nhắc có điều cần xem khi dòng kết quả chưa xanh. Bấm **Hoàn tác** (còn hiện chừng nào bản nháp chưa bị sửa thêm) để về bản nháp trước khi tra.

- **Mã đã có trong danh sách** (kể cả ba thủ tục mẫu trên instance mặc định): Xưởng mở thủ tục đó và nói rõ ("Mã … đã có trong danh sách …, đã mở thủ tục đó thay vì tạo mới"), không ghi đè gì. Nếu bạn đã nhập vài ô, hộp xác nhận ở chân trang hỏi "Mã … đã có. Mở thủ tục đó?" trước khi bỏ các ô đó.
- **Đã nhập vài ô trước khi tra:** hộp xác nhận hỏi "Thay các ô đã nhập bằng giá trị từ …?" (nút **Thay** hoặc **Hủy**).
- **Không tìm thấy:** dòng lỗi đỏ ngay dưới ô mã, giữ nguyên câu máy chủ trả ("Mã … không có trong gói quốc gia đã giữ hay ảnh chụp đi kèm. Hãy nhập tay, hoặc lấy gói quốc gia về ở Kho."); vai Bộ, vốn không lấy gói về được, đọc "… Hãy nhập tay để xem thử; người của Sở có thể lấy gói quốc gia về ở Kho.". Gói đã giữ mà kho khoá ký chưa sẵn sàng thì báo máy chủ tạm dừng, thử lại sau; ảnh chụp không cần kho khoá.
- Trong Kho, nút **Tạo lớp tỉnh ở Xưởng** của một gói quốc gia mở Xưởng đúng mã đó (`/thiet-ke?ma=<mã>`) và tra mã một lần. Vai Bộ dùng được **Tra mã**, còn nút **Tạo lớp tỉnh ở Xưởng** chỉ vai Sở thấy.

Giá trị được chép nguyên văn từ nguồn (không cắt khoảng trắng, không sửa câu), vì lớp tỉnh chỉ được thêm lên lớp quốc gia chứ không đổi giá trị đã khoá.

## Đọc từ tài liệu

Bước này không bắt buộc và chỉ vai Sở có (vai Bộ không thấy nút **Đọc từ tài liệu**, vì mỗi lần đọc ghi một hàng vào sổ và tốn lượt gọi mô hình; cột Nguyên liệu của vai Bộ cũng không có hai thẻ «Quy trình nội bộ» và «Mẫu tờ khai»). Nếu đã có sẵn văn bản quy trình xử lý hoặc mẫu tờ khai (PDF có lớp chữ, hoặc Word `.docx`, tối đa 10 MB và 50 trang), có thể để AI đọc ra các bước của luồng xử lý hoặc các trường của tờ khai thay vì nhập tay ở Bước 4 và Bước 5. AI chỉ đề xuất: không mục nào vào bản nháp cho tới khi bạn đối chiếu với chữ gốc và xác nhận.

1. **Chọn tệp.** Ở cột **Nguyên liệu**, ô **Quy trình nội bộ** (cho luồng xử lý) hoặc ô **Mẫu tờ khai** (cho tờ khai) có nút **Đọc từ tài liệu**; bấm nút đó. Kéo tệp vào khung hoặc bấm **Chọn tệp**. Chưa có tài liệu thì dùng liên kết **Tải tài liệu mẫu** (quy trình hoặc tờ khai khai sinh) để thử.
2. **Kiểm loại tài liệu.** Ô **Tài liệu là** (Quy trình hoặc Tờ khai) được đoán theo tên tệp; đổi lại cho đúng nếu cần. Quy trình đọc ở đây chỉ áp dụng được vào luồng xử lý, tờ khai chỉ vào tờ khai. Bấm **Đọc quy trình** (hoặc **Đọc tờ khai**).
3. **Chờ đọc.** Chữ của tài liệu hiện ngay bên trái theo trang; các thẻ AI đọc hiện bên phải từng cái một khi mô hình sinh ra, thường sau khoảng một giây ở thẻ đầu và vài giây cho cả văn bản trên máy có GPU. Khi trợ lý đang trả lời người dân, thẻ đầu có thể chậm thêm vài giây. Trên điện thoại, hai bên là hai tab **Văn bản** và **Kết quả**. Khi khung đọc mở, nó trải hết chiều rộng thay cho ba cột; đóng khung thì quay lại đúng nút đã mở nó.
4. **Đối chiếu từng thẻ.** Chọn một thẻ thì đoạn gốc của nó sáng lên bên trái. Mỗi thẻ cho biết đoạn trích có khớp nguyên văn, được ghép từ nhiều dòng hay không thấy trong văn bản, và các cờ cần xem (ví dụ văn bản ghi 3,75 giờ mà bước chỉ nhận bội của 0,5, hay hai trường trùng nhãn trong tờ khai hai cột). Cờ có nút **Dùng giá trị đề xuất** thì bấm để nhận giá trị gợi ý.
5. **Xác nhận, sửa hoặc bỏ.** **Xác nhận** nếu thẻ đúng; **Sửa** để chỉnh tên, vai, số giờ, kiểu hay lựa chọn rồi **Lưu** (hoặc **Huỷ**); **Bỏ** nếu thẻ không thuộc thủ tục (**Hoàn tác** để lấy lại). Thẻ có cờ chỉ xác nhận được bằng nút của chính nó; nút **Xác nhận các mục khớp và không có cờ** chỉ xác nhận hàng loạt những thẻ chưa quyết định, không có cờ và có đoạn trích trong văn bản. Với tờ khai ghi hai người (như đăng ký kết hôn) hãy sửa nhãn các trường trùng để ghi rõ của ai, ví dụ "Dân tộc (Bên nữ)" và "Dân tộc (Bên nam)". Với thủ tục cấp giấy, ô **Trường này là** trên thẻ chọn trường nào là họ tên hoặc ngày sinh người được cấp giấy.
6. **Xem luật.** Dưới các thẻ luồng, danh sách luật báo bước đầu phải là Một cửa, có bước Công chức trước bước ký, bước ký là Lãnh đạo, sau bước ký chỉ còn Một cửa, từ 3 đến 12 bước, tổng giờ so với thời hạn của Bước 3 và, khi nhánh xác minh có trần, nhánh không vượt trần đó (Bước 5). Luật chưa đạt thì nút **Áp dụng** chưa bật.
7. **Áp dụng.** Khi mọi mục đã xác nhận, bấm **Áp dụng N bước vào bản nháp** (hoặc **Áp dụng N trường vào bản nháp**). Luồng đọc được **thay** luồng hiện có (màn hình ghi "Thay luồng hiện có (N bước)"); trường tờ khai được **gộp** vào tờ khai hiện có, không xoá trường đã nhập tay. Máy chủ kiểm lại các luật một lần nữa trước khi nhận.
8. **Lưu.** Thủ tục đã có thì bản nháp được lưu ngay; thủ tục mới thì bấm **Lưu nháp** (màn hình nhắc "Bấm Lưu nháp để lưu thủ tục"). Ở ô **Quy trình nội bộ** (hoặc **Mẫu tờ khai**) hiện dòng "Luồng do AI đọc từ «tệp», đã xác nhận bởi … lúc …", và mục **Lịch sử đọc tài liệu** liệt kê các lần đọc và người áp dụng; luồng hoặc tờ khai vừa áp dụng hiện ngay ở cột **Thủ tục**. Sau đó tiếp tục Bước 6 trở đi như thường.

Bằng bàn phím: mũi tên lên, xuống chuyển thẻ; Tab vào các nút của thẻ; Enter xác nhận; E (hoặc F2) sửa; Esc huỷ sửa; Delete bỏ thẻ.

Nếu AI báo lỗi, màn hình ghi lý do và cách xử lý: PDF là ảnh chụp hoặc bản quét thì dùng bản có thể chọn chữ hoặc tệp Word (hệ thống không có OCR); PDF có mật khẩu thì gỡ mật khẩu rồi tải lại; tài liệu quá dài hoặc quá nhiều trang thì tách phần quy trình hoặc tờ khai ra tệp riêng; máy AI không chạy thì thử lại sau, chữ gốc vẫn còn ở bên trái. Mô hình có thể bỏ sót một trường mà không để lại thẻ nào để gắn cờ, nên đọc lướt lại văn bản gốc sau khi xác nhận hết.

## Bước 3. Thủ tục: thông tin chung và nơi nộp

Sang cột (hoặc tab) **Thủ tục**. Mục **Thông tin chung**:

| Ô | Ví dụ | Ghi chú |
|---|---|---|
| Tên thủ tục | Chứng thực chữ ký trong giấy tờ, văn bản | 5–200 ký tự |
| Lĩnh vực | Chứng thực | |
| Lệ phí (đồng) | `10000` | số nguyên không âm |
| Mô tả lệ phí, kèm căn cứ | 10.000 đồng/trường hợp (Thông tư 226/2016/TT-BTC, Điều 4 khoản 2) | trợ lý đọc ô này; con số phải có trong một Điều được chọn ở Bước 6 |
| Thời hạn giải quyết (ISO 8601) | `P1D` | `P1D` = 1 ngày làm việc, `P3D` = 3 ngày |
| Thời hạn khi có xác minh (ISO 8601, nếu luật quy định) | `P5D` | bỏ trống nếu luật không đặt thời hạn riêng cho hồ sơ có xác minh; xem Bước 5 |
| Ghi chú thời hạn | Trong ngày tiếp nhận; tiếp nhận sau 15 giờ thì trả trong ngày làm việc tiếp theo (NĐ 23/2015, Điều 7) | chỉ nêu điều mà Điều được trích nói |

**Nơi nộp hồ sơ:** "Phường/xã nơi cư trú" (`noi-cu-tru`: hồ sơ vào hàng việc của phường nơi người nộp cư trú) hoặc "Bất kỳ phường/xã nào" (`bat-ky`: người dân chọn phường). Chứng thực chữ ký không phụ thuộc nơi cư trú (NĐ 23/2015 Điều 5 khoản 5), nên chọn `bat-ky`.

Khi bản nháp khác lớp quốc gia ở một ô bị khoá, đầu cột hiện "Khác lớp quốc gia: …" kèm nút **Dùng giá trị quốc gia**; xuất bản sẽ bị từ chối cho tới khi dùng lại giá trị quốc gia. Lệ phí khác lớp quốc gia thì phải thêm ít nhất một căn cứ của tỉnh ở Bước 6.

## Bước 4. Thủ tục: thông tin người dân khai

Trong mục **Thông tin người dân khai** bấm **Thêm trường** cho từng ô của tờ khai, kéo để đổi thứ tự:

| Ô | Ý nghĩa |
|---|---|
| Nhãn trường | Chữ hiện trên biểu mẫu, ví dụ "Họ và tên người yêu cầu" |
| Mã trường | Tên biến trong quy trình, bắt đầu bằng chữ cái, 2–31 ký tự chữ, số hoặc `_`, ví dụ `requester_name`. Không dùng mã hệ thống (báo lỗi nếu trùng) |
| Kiểu | Văn bản, Số, Ngày, Lựa chọn (mỗi dòng một lựa chọn, 2–20), Tệp đính kèm |
| Bắt buộc | Kiểm tra ở cả giao diện lẫn BFF |

Ô **"Cấp giấy có mã QR"** thêm hai trường bắt buộc họ tên và ngày sinh người được cấp, và nhập số tháng giấy có giá trị (1–120). Chỉ bật khi kết quả của thủ tục là một giấy cấp ra (như xác nhận tình trạng hôn nhân); không bật cho chứng thực.

Khi ô này bật, nút **Xem giấy mẫu** (ngay dưới ô số tháng) mở một bản PDF mẫu chưa ký, ghi rõ "BẢN XEM TRƯỚC", dựng từ tên, mã và số tháng đang nhập; người được cấp và phường là giá trị mẫu. Thủ tục chưa có lời văn riêng dùng **giấy kết quả tổng quát** ("GIẤY KẾT QUẢ GIẢI QUYẾT THỦ TỤC HÀNH CHÍNH"), chỉ nói Ủy ban nhân dân phường đã giải quyết thủ tục theo quyết định của người có thẩm quyền; chỉ 1.004873 có lời văn riêng. Trình duyệt chặn cửa sổ mới thì dùng liên kết **Mở giấy mẫu** hiện ngay sau đó. Nút nhờ máy chủ dựng nên cần đăng nhập vai `designer` hoặc `designer-bo`; lỗi (thiếu mã, tên quá ngắn, số tháng ngoài 1–120) hiện dưới nút.

## Bước 5. Thủ tục: luồng xử lý, nhánh xác minh và ngân sách giờ

Mục **Luồng xử lý** của cột Thủ tục hiện các bước thành một danh sách đánh số, mỗi bước một hàng dọc theo thứ tự xử lý: "Bước 1" (tên bước, ví dụ Tiếp nhận), vai (Một cửa) và số giờ. Thủ tục mới chưa có luồng: dòng "Lưu nháp để có các bước xử lý chia theo thời hạn giải quyết" nhắc bấm **Lưu nháp** một lần, sau đó thủ tục nhận luồng mặc định ba bước (tiếp nhận, thẩm định, ký). Ở mỗi bước sửa **số giờ** (bội của 0,5).

**Sửa các bước.** Mỗi bước là một hàng gồm "Bước N" (tên bước), **Vai** (Một cửa, Công chức, Lãnh đạo), **Số giờ** và ba nút ↑, ↓, **Xóa**:

- **Thêm bước** (dưới danh sách) chèn "Bước mới" ngay trước bước Lãnh đạo cuối cùng, để luồng vẫn kết thúc bằng bước ký, rồi đưa con trỏ vào ô tên của nó. Luồng đã đủ 12 bước thì nút báo lý do và không thêm.
- Đổi chỗ bằng ↑ ↓ hoặc kéo biểu tượng ⠿ ở đầu hàng. **Xóa** bỏ một bước; bước duy nhất của luồng thì không xóa được.
- Đổi tên hay vai ngay trong hàng. Tên bước tối đa 80 ký tự và không chứa `${` hay `#{`.
- **Mã bước** do hệ thống sinh một lần từ tên lúc thêm (bước mới có mã dạng `buoc-moi`, `buoc-moi-2`…) và **không đổi khi bạn đổi tên**: mã là danh tính của bước đối với nhánh xác minh và với hồ sơ đang chạy. Mã không hiện trên màn hình.
- **Hoàn tác** (cạnh **Thêm bước**) lấy lại luồng ngay trước phép thêm, xóa, đổi chỗ hoặc đổi vai gần nhất; nó chỉ hiện khi bản nháp còn đúng như phép sửa đó để lại, nên không xóa mất một sửa đổi muộn hơn. Tên và số giờ gõ trong hàng không có Hoàn tác.
- Mỗi phép sửa được đọc lên một lần ("Đã thêm bước 4: Bước mới.", "Đã xóa bước 2: …", "Đã chuyển bước «…» tới vị trí 3."). Lỗi của một bước ("Bước 2: …") hiện ngay dưới hàng của bước đó; lỗi chung của luồng hiện dưới danh sách.

Vai Bộ sửa được các hàng này trên màn hình để thử, nhưng không có nút lưu: đóng màn hình là mất. Luật hợp lệ của luồng không đổi (từ 3 đến 12 bước, bước đầu là Một cửa, có Công chức trước bước ký, bước Lãnh đạo cuối cùng ký…); trình sửa chỉ cho bạn sửa, còn rào chắn ở chân trang vẫn quyết định bản nháp có xuất bản được không. Thủ tục mới chưa lưu chưa có luồng nên chưa có hàng nào để sửa: bấm **Lưu nháp** một lần trước.

**Nhánh xác minh** là tuỳ chọn. Đánh dấu **Có nhánh xác minh** để thêm một nhánh Công chức:

- **Gắn vào bước:** chọn một bước Công chức trước bước ký ("Bước 2: Thẩm định"); để mặc định thì nhánh gắn vào "Bước Công chức đầu tiên (mặc định)".
- **Số giờ xác minh:** số giờ riêng của nhánh.

Bỏ đánh dấu thì nhánh ra khỏi bản nháp nhưng Xưởng giữ giờ và bước đã nhập cho tới khi lưu nháp hay đóng màn hình, nên đánh dấu lại là lấy được lại. Khi một phép sửa tay (xóa bước, đổi vai bước, đổi chỗ) làm bước nhánh đang gắn không còn là bước Công chức trước bước ký, nhánh **tự quay về mặc định** (bước Công chức đầu tiên, giữ nguyên số giờ) và dòng trạng thái nói rõ vì sao; **Hoàn tác** đưa nó về. Nếu bước nhánh không còn dùng được vì lý do khác (áp dụng một tài liệu khác, sửa tệp), nhánh vẫn ghi bước cũ kèm cảnh báo "không còn dùng được" cho tới khi bạn chọn bước khác, và không xuất bản được.

**Ngân sách giờ** là hai dòng, luôn kèm chữ và thanh:

- "Đường chính: X / Y giờ": tổng giờ các bước so với thời hạn giải quyết. Vượt thì đỏ ("✕ Chưa đạt").
- "Khi xác minh: X / Z giờ": giờ đường chính cộng giờ nhánh so với trần Z là "Thời hạn khi có xác minh" do gói quốc gia đặt (`x:verificationTime`). Ví dụ 1.000894 có trần P5D = 37,5 giờ, đường chính 7,5 giờ, nên nhánh tối đa 30 giờ; nhánh 31 giờ làm dòng này đỏ và máy chủ báo "Nhánh xác minh 31 giờ, tối đa 30 giờ". Khi gói quốc gia không đặt trần, dòng ghi "Khi xác minh: thêm B giờ, không tính vào thời hạn đường chính"; chưa có nhánh thì "Không có nhánh xác minh". Dòng của nhánh cũng đỏ khi bước gắn nhánh không còn dùng được.

Hai dòng được kiểm trực tiếp với máy chủ mỗi khi bạn sửa luồng; trong lúc chờ chúng ghi "Đang kiểm…", và không bao giờ xanh cho một kết quả của bản nháp cũ. Máy chủ không trả lời được thì thay hai dòng bằng "Chưa kiểm được luồng: …" kèm nút **Kiểm lại**. Dưới hai dòng là danh sách các lỗi luồng, nếu có (bước đầu là Một cửa, có bước Công chức trước bước ký, từ 3 đến 12 bước, tổng giờ so với thời hạn, nhánh không vượt trần).

## Bước 6. Thủ tục: căn cứ pháp lý

Mục **Căn cứ pháp lý** nằm cuối cột Thủ tục, dưới ngân sách giờ. Ở ô **Tìm Điều luật** gõ số văn bản, số Điều hoặc tiêu đề (ví dụ `23/2015`, `226/2016`), bấm **Tìm**, chọn các Điều cần; dấu × cạnh một căn cứ bỏ nó. Ví dụ: NĐ 23/2015 Điều 5 (thẩm quyền, không phụ thuộc nơi cư trú), Điều 7 (thời hạn), TT 226/2016 Điều 4 (mức phí). Chỉ chọn được Điều đã có trong kho; mọi lệ phí, thời hạn ghi ở Bước 3 phải có nguyên văn trong một Điều đã chọn, nếu không trợ lý sẽ chuyển câu hỏi cho cán bộ thay vì trả lời.

Trạng thái các căn cứ vừa tra theo mã (có, chưa có trong kho, đã bị thay thế) nằm ở ô **Mã thủ tục** của cột Nguyên liệu, không ở đây.

## Bước 7. Xem trước, giấy mẫu và chạy thử

**Người dân sẽ thấy.** Cột (hoặc tab **Xem trước**) là một khung điện thoại vẽ lại ngay khi bạn sửa, chỉ từ bản nháp đang mở: không gọi mạng và khung không nhận thao tác (chỉ để nhìn). Hai nút ở đầu khung, nhóm «Màn hình xem trước», chọn màn; mặc định là **Nộp hồ sơ**, và nút nằm ngoài khung nên bấm được:

| Màn | Người dân thấy gì |
|---|---|
| **Danh sách** | Thẻ thủ tục đúng chữ của trang **Thủ tục**: «Mã … · lệ phí · giải quyết trong N ngày», tên thủ tục, «Giấy tờ: …», nút **Tạo hồ sơ** |
| **Nộp hồ sơ** | Tờ khai thật: tên thủ tục, ô «Kể ngắn gọn việc cần làm, trợ lý sẽ điền sẵn giúp bạn» với nút **Điền sẵn**, ô «Phường/xã nộp hồ sơ» (danh sách phường thật của instance), các ô của tờ khai, «Giấy tờ phải nộp», rồi «Sau khi nộp, hồ sơ đi qua các bước» với dòng thời gian các bước; cuối cùng **Quay lại danh sách** và **Gửi hồ sơ** |

Dòng thời gian của **Nộp hồ sơ** vẽ mọi bước của luồng bản nháp, đều ở trạng thái «Chưa tới», số giờ ghi ngay sau tên bước, ví dụ «Thẩm định (dự kiến 8 giờ)», và một câu tổng: «Dự kiến giải quyết trong N giờ làm việc kể từ khi tiếp nhận.», kèm «Nếu cần xác minh, hồ sơ có thêm bước Xác minh (dự kiến N giờ).» khi có nhánh. Bản nháp chưa có luồng, hoặc có luồng mà Chạy thử từ chối, thì thay dòng thời gian bằng đúng câu lý do mà Chạy thử nêu.

Phần chưa có hiện chữ gợi ý («Tên thủ tục», «Chưa có mã», «Chưa rõ lệ phí», «Chưa có giấy tờ nào», «Tờ khai chưa có ô nào»). Lệ phí hiện đúng như trang người dân: «Miễn phí» khi bằng 0, «Chưa rõ lệ phí» khi để trống hoặc xóa trắng, còn lại là số tiền. Vì người dân đọc 0 là miễn phí, khi lệ phí là 0 mà **Mô tả lệ phí** còn trống, dưới khung có dòng nhắc «Lệ phí đang là 0 và chưa có mô tả, nên người dân sẽ thấy “Miễn phí”.» Màn **Nộp hồ sơ** không hiện lệ phí, giống trang người dân.

**Giấy mẫu.** Khi thủ tục bật «Cấp giấy có mã QR», cột này (và ô cấp giấy ở Bước 4) có nút **Xem giấy mẫu**, mở cùng bản PDF mẫu «BẢN XEM TRƯỚC». Vai Bộ cũng dùng được nút này.

**Chạy thử** (nút ở chân trang, ngay sau **Lưu nháp**; ẩn khi khung đọc tài liệu đang mở; vai Bộ cũng dùng được) cho bạn đi một hồ sơ mẫu qua luồng đang dựng trước khi xuất bản. Từ 1024px vùng chạy thử thay chỗ ba cột; dưới 1024px nó là tab thứ tư «Chạy thử». Từ trên xuống:

1. Rào chắn: nếu luồng chưa qua, một khung nêu "Luồng này chưa qua rào chắn" kèm các lỗi (hoặc "Chưa có kết quả kiểm luồng"); vẫn chạy thử được. Khi chỉ còn một điều chưa xanh là thời hạn giải quyết hợp lệ nhưng không quy ra giờ làm việc được (P1M, P1Y, PT30M), khung đổi thành dải thông tin "Thời hạn giải quyết không quy ra giờ làm việc được": "Vẫn xuất bản được; chạy thử chưa so được số giờ với thời hạn." Đó không phải lỗi, và dải này không bao giờ ghi "chưa qua rào chắn".
2. **Tờ khai mẫu**: các ô thật của tờ khai, điền sẵn giá trị mẫu (sửa được; không ảnh hưởng gì tới luồng).
3. **Bước hiện tại**: tên bước, ai xử lý, ô **Giờ đã dùng** (bội của 0,5, có sẵn số giờ bước khai; nút **Dùng hết giờ** điền lại số đó) và các nút quyết định đúng như người xử lý vai đó thấy: "Chuyển bước tiếp theo", "Trả về bước trước", "Trả lại để bổ sung", "Từ chối", "Cần xác minh", "Đã xác minh", "Duyệt", "Đã trả kết quả". Trả lại để bổ sung dẫn tới một nước của người dân ("Người dân đã bổ sung", không tính giờ); bước cấp giấy hiện **Xem giấy mẫu** và **Tiếp tục**.
4. **Các bước đã đi**: mỗi dòng ghi bước, quyết định và số giờ (kèm ", quá giờ bước" khi bước đi quá giờ). Lượt "Người dân đã bổ sung" và lượt cấp giấy ("Tiếp tục") cũng có dòng, nhưng không có giờ. Dưới danh sách là số giờ, tính như dòng ngân sách ở Bước 5:
   - "Đường chính: đã dùng X / Y giờ" so với thời hạn giải quyết (thêm ", quá hạn D giờ" khi vượt), kèm số giờ các bước khai. Chỉ giờ của các bước đường chính được tính vào dòng này.
   - Nếu luồng có nhánh xác minh, giờ của nhánh nằm ở một dòng riêng, không cộng vào thời hạn đường chính: "Khi xác minh: đã dùng X / Z giờ" (đường chính cộng nhánh, so với trần Z của gói quốc gia), "Khi xác minh: thêm B giờ, không tính vào thời hạn đường chính" khi gói không đặt trần, hoặc "Khi xác minh: hồ sơ này chưa đi nhánh xác minh".
   - Khi thời hạn là hợp lệ nhưng không quy ra giờ được, dòng đường chính ghi "thời hạn chưa quy ra giờ được" và chỉ cho biết số giờ đã dùng. Khi luồng đang được kiểm hoặc kiểm lỗi, dòng ghi "đang kiểm luồng nên chưa so được với thời hạn" hay "chưa kiểm được luồng nên chưa so được với thời hạn", không bao giờ nói thời hạn không có số giờ.

   Cuối cùng là **Kết cục**.

Kết cục chỉ là xanh khi hồ sơ được duyệt và dòng rào chắn đã qua; luồng chưa qua rào chắn hiện "(chỉ để xem, luồng chưa xuất bản được)". **Chạy lại từ đầu** bắt đầu lại; sửa luồng khi đang chạy thử cũng bắt đầu lại và nói "Luồng đã đổi; chạy thử bắt đầu lại từ bước đầu." **Đóng chạy thử** trả con trỏ về nút **Chạy thử**. Khi luồng không đi được (chưa có luồng, thiếu bước Lãnh đạo, hai bước trùng mã, một bước không hợp lệ), vùng chạy thử chỉ hiện dòng cố định và một khung lỗi nêu lý do, kèm các lỗi mà kiểm luồng báo cho bản nháp; thủ tục chưa lưu lần nào chưa có luồng nên báo "lưu nháp để có luồng mặc định" (vai Bộ thì thấy «Thủ tục này chưa có luồng; người của Sở cần lưu nháp trước»). Chạy thử là mô phỏng chạy trong trình duyệt (xem "Giới hạn"): không tạo hồ sơ, không gọi Flowable, không lưu gì. Chỉ nút **Xem giấy mẫu** gọi máy chủ, và chỉ gửi tên, mã thủ tục và số tháng hiệu lực để dựng PDF; dòng cố định ở đầu vùng chạy thử nói đúng điều này.

## Bước 8. Lưu nháp và xuất bản

Vai Bộ không có **Lưu nháp** lẫn **Xuất bản**, nên cũng không mở được hộp xác nhận và bản đồ dưới đây; cả bước này là việc của vai Sở.

**Chân trang** (luôn hiện):

- Dòng rào chắn báo bản nháp này có xuất bản được không: "✓ Rào chắn đã qua", "✕ Rào chắn chưa qua: N lỗi luồng", "✕ Khác lớp quốc gia: N mục", "! Đang kiểm luồng…" hoặc "✕ Chưa kiểm được luồng: …". Về thời hạn: "✕ Thời hạn giải quyết phải theo ISO 8601, ví dụ P3D" khi ô trống hoặc sai dạng; "✕ Thời hạn khi có xác minh chưa quy ra giờ được" khi ô đó có giá trị không quy ra giờ; "! Thời hạn giải quyết không quy ra giờ làm việc được, chưa kiểm được số giờ" khi thời hạn đúng dạng nhưng tính theo tháng, năm hay phút (P1M, P1Y, PT30M: máy chủ vẫn nhận, chỉ không kiểm được số giờ). Nó chỉ xanh khi đã kiểm xong bản nháp hiện tại và không còn lỗi luồng; nó chủ yếu nói về luồng và lớp quốc gia, còn các lỗi còn lại (thiếu giấy tờ bắt buộc, thiếu căn cứ…) do máy chủ trả khi xuất bản.
- **Lưu nháp** giữ bản đang sửa; nếu thủ tục đã xuất bản, bản đang chạy vẫn giữ nguyên cho đến lần xuất bản sau. Lưu nháp **không bao giờ bị từ chối** vì luồng: luồng vượt trần vẫn lưu được, chỉ có dòng rào chắn đỏ.
- **Xuất bản cho N phường** (N là số phường của instance, lấy từ danh sách phường; "Xuất bản" khi chưa đọc được danh sách) mở hộp xác nhận ngay trong chân trang, hỏi "Xuất bản thủ tục cho người dân?" và ghi chứng thư sẽ dùng để ký. Bấm **Xuất bản** để làm thật, **Hủy** hoặc Esc để thôi. BFF kiểm tra rào chắn và trả danh sách lỗi nếu thiếu giấy tờ bắt buộc, thiếu căn cứ, căn cứ không có trong kho, mã trường sai hoặc trùng, thời hạn không đúng ISO 8601, lệ phí không hợp lệ, luồng sai hoặc nhánh vượt trần. Hợp lệ thì BFF triển khai luồng `svc-<mã>` lên Flowable, đóng thành gói `.tar.gz` ký số, ghi thủ tục ở trạng thái "Đã xuất bản" và cập nhật chỉ mục của trợ lý. Nhấn Enter trong một ô không xuất bản.

**Xem trước các phường nhận.** Hộp xác nhận có nút **Xem bản đồ phường** (đổi thành **Ẩn bản đồ phường** khi đang mở). Nó mở bản đồ ở dạng tĩnh phía trên các cột, để bạn thấy gói sẽ tới những phường nào trước khi bấm **Xuất bản**; đóng hộp thì bản đồ cũng đóng.

**Gói áp cho mọi phường của đơn vị.** Xuất bản không chọn riêng từng phường: gói áp cho **mọi phường của instance**, đúng số N trên nút **Xuất bản cho N phường**. Bản đồ và dòng chữ dưới nó nói điều này: «Gói áp cho mọi phường của instance này, không chọn riêng từng phường.»

Xuất bản thành công thì hiện bảng **Đã xuất bản** phía trên các cột:

| Hàng | Ý nghĩa |
|---|---|
| Gói | Mã gói vừa đóng (`<mã>/<nhà phát hành>@<phiên bản>`) |
| Tệp | Tên tệp `.tar.gz`, bấm để tải về |
| Mã băm | sha256 của gói, để đối chiếu |
| Dựa trên | Gói quốc gia làm nền, hoặc "Không có lớp quốc gia" |
| Số phường nhận | Số phường của instance, hoặc "Chưa đọc được danh sách phường" |

Dưới bảng là **bản đồ phường**: mỗi phường của instance là một chấm ở tâm phường (toạ độ lấy từ `lat`, `lon` của `GET /public/areas`), các chấm sáng lần lượt một lần từ giữa ra ngoài trong chừng 1,2 giây (bật giảm chuyển động thì hiện ngay trạng thái cuối). Phường nằm xa hẳn các phường còn lại, như Đặc khu Côn Đảo ở TP.HCM, được vẽ trong một ô phụ ở góc dưới trái, tên ghi bên cạnh ô, và không kéo giãn bản đồ chính; ô phụ không đúng tỉ lệ khoảng cách. Bản đồ luôn có chữ thay thế: dòng «✓ N phường nhận gói» và mục «Danh sách N phường» bấm để mở, một bảng mã và tên phường. Phường thiếu toạ độ không có chấm; dòng «N phường chưa có toạ độ nên không có chấm trên bản đồ; tên có trong bảng «Danh sách M phường» bên dưới.» nêu rõ, và tên của chúng vẫn nằm trong bảng. Dưới bản đồ là khối chữ ký: người ký, chuỗi chứng thư, hạn chứng thư. Bảng chỉ hiện khi máy chủ trả đủ tên tệp và sha256 (không thì thông báo nói thiếu). Bảng ở lại tới khi bấm **Đóng** hoặc mở thủ tục khác.

## Bước 9. Kiểm hồ sơ thật

1. Tab **Thủ tục** (không cần đăng nhập): thủ tục mới có trong danh mục.
2. Mở `http://localhost:8000/id/service/<mã>`: trang dữ liệu liên kết của thủ tục, `legislation` trỏ tới từng Điều đã chọn. JSON-LD: `curl -H 'Accept: application/ld+json' http://localhost:8000/id/service/<mã>`.
3. Tab **Hỏi đáp**: hỏi "Chứng thực chữ ký mất phí bao nhiêu?". Câu trả lời trích thủ tục mới hoặc TT 226/2016 Điều 4, và có nút **Tạo hồ sơ** khi thủ tục được trích.
4. Đăng nhập `dan.an`, **Tạo hồ sơ**, chọn phường nộp (thủ tục `bat-ky`), gửi; đăng nhập ba vai của phường đó (`motcua.saigon`, `congchuc.saigon`, `lanhdao.saigon` cho Phường Sài Gòn) để đi hết luồng: hồ sơ hiện ở hàng việc của từng vai theo thứ tự các bước của luồng (mặc định tiếp nhận, thẩm định cùng ghi chú AI, ký), kèm đồng hồ hạn.

So tờ khai người dân vừa mở (tab **Thủ tục**, nút **Tạo hồ sơ**) với màn **Nộp hồ sơ** của khung xem trước ở Bước 7: tên, các ô của tờ khai và thứ tự của chúng phải giống nhau. Dòng thời gian các bước với giờ dự kiến chỉ có ở khung xem trước, để người thiết kế thấy luồng.

## Khi luật đổi

Một luật mới thay luật cũ không phải việc của từng tỉnh làm lại từ đầu trong Xưởng. Với thủ tục có gói quốc gia, bản cập nhật đi theo một đường:

1. **Bộ soạn.** Vai Bộ (`quantri.bo` ở bản thử) mở **Cập nhật luật** (`/cap-nhat-luat`). Phần «Tác động» liệt kê các thủ tục trích điều của luật cũ; **Soạn bản cập nhật** dựng bản nháp từ bảng đối chiếu (mặc định) hoặc để AI soạn. Mỗi điều cũ một dòng, hai đoạn trích cũ và mới cạnh nhau; chip «Đã kiểm nguyên văn» nghĩa là máy đã thấy đoạn đó nguyên văn trong điều luật, không phải đã kiểm về ý.
2. **Bộ duyệt.** Mỗi dòng: **Chấp nhận**, **Sửa** hoặc **Bác** (ghi lý do, ví dụ «chờ nghị định»). Sau đó sửa lời ghi chú thời hạn và mô tả lệ phí của từng thủ tục sao cho mọi số tiền, thời hạn đều có trong một điều được trích; thủ tục chưa qua kiểm số liệu thì chưa duyệt được. **Duyệt bản cập nhật** khi mọi dòng và mọi thủ tục xong.
3. **Bộ phát hành.** **Phát hành** gửi bản duyệt tới Nguồn quốc gia, ký bằng khoá của instance (ADR 0019). Nguồn quốc gia dựng gói quốc gia phiên bản mới, có hiệu lực từ ngày luật mới có hiệu lực (01/3/2027 với Luật Hộ tịch 2026), và đưa vào danh mục.
4. **Tỉnh nhận.** Sở thấy gói mới ở tab **Cập nhật** của Kho (danh mục lấy lại mỗi 15 phút; nút làm mới lấy ngay), xem bảng so sánh hai phiên bản (lớp quốc gia đổi, lớp tỉnh của mình giữ nguyên) rồi nâng cấp ngay hoặc hẹn «từ 01/3/2027». Không có gì cài tự động. Đặt «Xem như ngày» sang 01/3/2027 để thấy trợ lý trích luật mới và trang Điều luật cũ báo «Hết hiệu lực».

Thủ tục do tỉnh tự quản lý, không có gói quốc gia (ở TP.HCM: `1.000894`, `1.001193`), có trong bảng tác động và bản nháp nhưng không phát hành. Bộ phận của tỉnh đổi căn cứ của chúng trong Xưởng, ở Bước 6, khi luật mới đã có hiệu lực, dựa vào văn bản căn cứ đã duyệt mà trang liệt kê riêng cho các thủ tục này.

Khi instance không nối Nguồn quốc gia (máy một stack mặc định), bước 1 và 2 vẫn làm được, nhưng **Phát hành** báo 409 «chưa nối Nguồn quốc gia» và nút không hiện. Muốn thử cả đường phát hành, chạy `quoc-gia` cùng `hcm` theo [nhiều-instance](nhieu-instance.md#phát-hành-bản-cập-nhật-luật).

Số liệu thực chứng và giới hạn của bản nháp AI: README, mục «Luật theo thời gian».

## Giới hạn

- Thủ tục mới nhận luồng mặc định ba bước (tiếp nhận, thẩm định, ký) khi lưu nháp lần đầu. Xưởng sửa được cả luồng: thêm, xóa, đổi chỗ, đổi tên và vai bước, số giờ, nhánh xác minh (Bước 5). Luồng từ 3 đến 12 bước cũng khai báo được trong `x:flow` của tệp thủ tục, `buoc` của `luong.yaml` hoặc đọc từ một tài liệu (mục "Đọc từ tài liệu" ở trên); luật hợp lệ của luồng ở README, mục Luồng từ 3 đến 12 bước. Bản nháp chưa lưu lần nào chưa có luồng, nên trình sửa luồng và Chạy thử cần một lần **Lưu nháp** trước. Bước song song hay nhiều nhánh phải sửa `toBpmn` trong `app/server/designer.js`, tức sửa mã ([ADR 0010](../adr/0010-thiet-ke-thu-tuc.md)).
- **Chạy thử là mô phỏng trong trình duyệt**, không phải một hồ sơ thật: không có Flowable, không ký, không ghi sổ cấp giấy, không tính ngày làm việc. "Giờ đã dùng" là số bạn nhập, đồng hồ chỉ là con số trừu tượng, không có lịch làm việc hay ngày lễ. Đường đi theo cùng bảng quyết định với luồng sinh ra khi xuất bản, nhưng một lần chạy thử qua không bảo đảm Flowable chạy đúng (kiểm bằng cách xuất bản và đi hồ sơ thật ở Bước 9).
- **Giấy tổng quát** chỉ nói thủ tục đã được giải quyết theo quyết định của người có thẩm quyền, kèm tên và mã thủ tục; nó chỉ in **họ tên và ngày sinh** người được cấp. Giá trị các trường khác của tờ khai không lên giấy. Lời văn riêng cho một thủ tục (như 1.004873) phải thêm vào mã `CERTIFICATES` trong `app/server/issuing.js`, trình thiết kế không soạn lời văn.
- Khung xem trước **không nhận thao tác**: bấm, nhập, chọn phường hay **Gửi hồ sơ** trong khung đều không làm gì. Muốn đi thử các bước thì dùng **Chạy thử**; hai nút **Danh sách** và **Nộp hồ sơ** chỉ đổi màn.
- **Bản đồ phường chỉ có tâm phường**: mỗi phường là một chấm, không có ranh giới (không có nguồn đa giác nào có giấy phép OSI tương thích; dữ liệu OpenStreetMap là ODbL nên không dùng được). Ô phụ của phường ở xa không đúng tỉ lệ khoảng cách.
- **«Phường nhận» là mọi phường của instance.** Xuất bản áp cho cả instance, không chọn riêng một tập phường được.
- **Vai Bộ chỉ xem và chạy thử.** Bộ không lưu, không xuất bản, không đọc từ tài liệu, và ở Kho không cài, lấy về, nâng cấp hay sửa nguồn. Bộ **không xuất bản lớp quốc gia**: lớp quốc gia vẫn đến từ Nguồn quốc gia (`app/server/nationalSource.js`), vì instance không giữ khoá ký quốc gia. Bộ cũng không chạy thử được thủ tục mới chưa lưu lần nào, vì chỉ lần lưu đầu mới sinh luồng mặc định. Token đã cấp giữ vai cũ tới khi hết hạn hoặc đăng nhập lại. Chỗ duy nhất vai Bộ ghi là trang `/cap-nhat-luat` (mục «Khi luật đổi» dưới đây).
- "Nhập theo mã thủ tục" dùng giá trị quốc gia từ gói đã giữ hoặc từ **ảnh chụp đi kèm chỉ có bốn thủ tục** (1.000894, 1.004873, 2.000815 và 2.000635). Ảnh chụp chưa thẩm định, không chữ ký và không khoá ô nào; máy chỉ chạy một stack không có Nguồn quốc gia thì chỉ tra được bốn mã đó bằng ảnh chụp, mà trên instance mặc định ba mã mẫu đã có hàng nên tra chỉ mở hàng đó; chỉ 2.000635 điền từ ảnh chụp. Mã khác chỉ tra được khi instance giữ gói quốc gia của nó: chưa có script quét Cổng dịch vụ công (điều khoản của Cổng cấm sao chép trái phép), nên chưa có lớp quốc gia cho mọi thủ tục cấp xã.
- **Căn cứ chưa có hiệu lực chỉ cảnh báo.** Bộ chọn "Tìm Điều luật" không liệt kê Điều của luật chưa có hiệu lực (hôm nay là Luật Hộ tịch 03/2026/QH16, hiệu lực 01/3/2027), nhưng một căn cứ như vậy đến từ "Tra mã" vẫn vào bản nháp, kèm dòng "Căn cứ chưa có hiệu lực: … (từ dd/mm/yyyy)" ở ô Mã thủ tục, ô căn cứ và hộp xác nhận xuất bản; nút **Xuất bản** không bị khoá. Bản nháp đã lưu rồi mở lại không hiện dòng này cho tới khi bấm "Tra mã". Căn cứ thuộc luật đã hết hiệu lực (Luật Hộ tịch 60/2014/QH13 từ 01/3/2027) cũng chỉ cảnh báo, dòng "Căn cứ đã hết hiệu lực từ dd/mm/yyyy". Ngày dùng để so là hôm nay hoặc ngày chọn ở ô «Xem như ngày» ở đầu trang; Xưởng không có bước chuẩn bị bản có hiệu lực từ ngày sau cho thủ tục của tỉnh, tỉnh tự đổi căn cứ khi luật đã có hiệu lực.
- Căn cứ chưa có trong kho điều luật không nhập được từ giao diện. Thêm một văn bản hoặc Điều mới vào kho là thêm vào `app/data/laws/` (chép nguyên văn từ nguồn chính thức, ghi `sourceUrl` và `checkedAt`) rồi khởi động lại ứng dụng; trình thiết kế không nhập điều luật.
- Mỗi lần xuất bản nội dung khác tạo một phiên bản quy trình mới trong Flowable; hồ sơ đang chạy giữ phiên bản cũ.
