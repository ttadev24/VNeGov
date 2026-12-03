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
# Hướng dẫn cho Chuyên viên Sở

Tài liệu này dành cho vai **Chuyên viên Sở** (`chuyen-vien-so`). Bạn trả lời những câu hỏi mà trợ lý không có căn cứ để trả lời, giữ kho tri thức đúng, và soạn thủ tục và quy tắc trong Xưởng. Mọi thứ bạn soạn đều phải được **Lãnh đạo Sở** (`lanh-dao-so`) duyệt, và người duyệt luôn là người khác bạn: máy chủ và cơ sở dữ liệu cùng chặn. Phần của Lãnh đạo Sở ở [lanh-dao-so.md](lanh-dao-so.md).

Tài khoản thử: `chuyenvien.an` và `chuyenvien.binh`, mật khẩu là `DEMO_USER_PASSWORD` trong `.env`. Muốn có sẵn câu hỏi và mục tri thức minh hoạ để làm quen, chạy `./scripts/seed-demo.py` một lần sau khi stack đã lên (dữ liệu minh hoạ, xem README).

Bấm **Cán bộ Sở** ở góc trên bên phải của cổng để đăng nhập. Thanh bên hiện các mục bạn dùng được: **Điều hành**, **Hàng việc**, **Kho tri thức** và **Xưởng**. Hai mục **Chờ duyệt** và **Truy cập AI** chỉ dành cho Lãnh đạo Sở; bạn không thấy chúng, và mở thẳng địa chỉ thì trang báo thiếu vai.

## 1. Hàng việc

Đầu trang là dải ảnh «Hàng việc» với số câu đang mở và số câu quá hạn, rồi bốn thẻ số **Mới**, **Làm rõ**, **Đang soạn**, **Chờ duyệt** (mỗi thẻ ghi số câu quá hạn hoặc hạn gần nhất; bấm thẻ để xem riêng nhóm đó). Danh sách có ba kiểu hiển thị: **Bảng** (mặc định: một bảng xếp theo hạn, 10 câu mỗi trang, lọc theo trạng thái và theo hạn trả lời, sắp theo hạn, mới nhất hay chờ lâu nhất, nút **Câu tôi soạn**; cột **Thao tác** ghi việc sẽ làm khi mở, ví dụ **Tiếp nhận** với câu mới), **Bàn thư** (mục dưới) và **Cột** (bốn cột **Mới**, **Làm rõ** với câu người dân đã trả lời trước và câu đang chờ người dân sau, **Đang soạn**, **Chờ duyệt**). Kiểu bạn chọn được nhớ trên máy; liên kết lọc theo trạng thái (`?status=`) mở Bảng. Cạnh bảng, khung **Quy trình xử lý** đếm số câu ở từng bước, còn **Cần chú ý** liệt kê việc gấp (câu quá hạn, đến hạn hôm nay, người dân đã trả lời, câu bạn đang soạn); bấm một dòng để lọc bảng theo đúng các câu đó. Màn **Soạn trả lời** có dải đầu trang ghi câu đang ở bước nào: Tiếp nhận, Soạn trả lời hay Lãnh đạo duyệt, và hai nút **Câu trước**, **Câu sau** để đi lần lượt qua các câu theo đúng thứ tự danh sách bạn vừa xem, không phải quay lại hàng việc. Danh sách nhớ bộ lọc, trang và số dòng (10, 25 hoặc 50) trong thẻ trình duyệt đang mở; phím `/` đưa con trỏ vào ô tìm. Ô tìm ở thanh trên tìm trong hàng việc từ mọi trang của khu Sở; chuông bên cạnh liệt kê số việc đang chờ bạn. Trang tự đọc lại mỗi 15 giây, nên câu trả lời của người dân hiện mà không cần tải lại. Mỗi câu có một đồng hồ hạn; hạn là số ngày lịch đặt bằng `ANSWER_DUE_DAYS` (mặc định 2), không tính giờ làm việc. Câu quá hạn có màu cảnh báo; câu đang chờ người dân ghi hạn «Tạm dừng». Câu ở chặng Làm rõ mang nhãn **Người dân đã trả lời**, **Hết hạn chờ** hoặc **Chờ người dân trả lời**; câu mới hay đang soạn mà người dân vừa viết thêm mang nhãn **Người dân vừa viết**. Ô tìm lọc theo chữ trong câu hỏi.

Câu hỏi đến từ nút **Hỏi cán bộ** của người dân, hoặc từ kết quả tiền kiểm hồ sơ (mục «Câu hỏi từ tiền kiểm»). Câu từ nút **Hỏi cán bộ** kèm ngữ cảnh: thủ tục, phường, hoàn cảnh đã trả lời và lý do trợ lý không trả lời. Người dân không để lại tên hay số điện thoại; bạn chỉ liên lạc được với họ qua cuộc trao đổi trên trang theo dõi. Nếu họ để lại email, màn Làm rõ ghi «Người dân nhận thông báo qua email»; bạn không bao giờ thấy địa chỉ. Nội dung câu hỏi có thể chứa thông tin cá nhân họ tự gõ: đừng chép nó vào câu trả lời.

### Bàn thư

- **Dải hạn** gồm năm nhóm theo ngày Việt Nam: **Quá hạn**, **Hôm nay**, **Mai**, **Sau** và **Chờ dân** (câu đang chờ người dân). Mỗi nhóm ghi số câu; bấm để lọc thẻ, bấm lại để bỏ lọc. Khi lọc theo nhóm hay theo ô tìm, một thẻ hiện nguyên cả cụm nếu có câu của nó khớp.
- **Thẻ cụm** gom các câu giống nhau của cùng một thủ tục: câu đại diện (câu cũ nhất), «N người hỏi» (tính cả câu đã gộp), hạn gần nhất («Tạm dừng» khi mọi câu đang chờ người dân) và, khi máy tìm được mục tri thức gần, «KT-… có thể trả lời cụm này». Thẻ xếp theo hạn. Máy gom và gợi ý theo độ giống của chữ nên có thể nhầm: đọc từng câu và đọc mục trước khi dùng.
- Dòng **Chưa gom được câu giống nhau** nghĩa là mô hình nhúng chưa trả lời: mỗi câu một thẻ, không có gợi ý nên không có nút «Phân phát». Khi hàng việc quá 100 câu, màn ghi «Chỉ gom 100 câu có hạn sớm nhất.». Dòng **Chưa có bàn thư** nghĩa là không đọc được các cụm: các câu hiện dạng bảng, bấm một dòng thì câu mở trong ngăn bên phải.
- **Xem cụm** mở ngăn bên phải: từng câu của người dân (không có địa chỉ), câu bạn đang chọn ghi «Đang xem», và dưới đó là phiếu trả lời của câu ấy. Phiếu chính là ngăn phân loại, màn làm rõ hay màn soạn ở các mục dưới, cùng nút và cùng quyền. Khi soạn, hàng **Con số trong bản nháp** liệt kê các con số của câu trả lời: số AI viết còn nguyên mang bút dạ, số bạn gõ hay sửa là chữ thường. Mỗi phiếu chỉ trả lời câu đang chọn; câu khác của cụm vẫn ở hàng việc.
- **Phần đang gõ chưa lưu.** Bấm sang câu khác, thẻ khác, **Đóng** hoặc đổi sang Bảng hay Cột khi phiếu còn chữ chưa lưu thì màn hỏi «Phần bạn đang gõ chưa được lưu và sẽ mất.»: chọn **Bỏ phần đang gõ** hoặc **Giữ để soạn tiếp**. Việc trang tự đọc lại không xoá chữ; nếu câu đã được xử lý ở nơi khác, ngăn giữ chữ kèm lời nhắc chép lại. Trước khi chuyển sang mục khác trên thanh bên, tải lại trang hay đóng tab, hãy lưu hoặc chép phần đang gõ.

### Phân phát một câu trả lời đã duyệt

Khi một mục tri thức đã duyệt có thể trả lời cả cụm, thẻ cụm và ngăn cụm có nút **Phân phát KT-…** (chỉ Chuyên viên). Phiếu hiện câu trả lời đã duyệt ở trên và từng câu của cụm ở dưới. Máy so hoàn cảnh của mỗi câu với câu hỏi đã sinh ra mục đó:

| Dòng chữ dưới câu | Ô chọn khi mở phiếu |
|---|---|
| «Cùng thủ tục, cùng hoàn cảnh» | đã tích sẵn |
| «Khác: …» (câu hỏi hoàn cảnh, trường hợp đã duyệt / trường hợp của câu này) | trống, bạn tích được |
| «Chưa rõ hoàn cảnh» | trống, bạn tích được |
| «Đang soạn», «Đang làm rõ» hoặc «Chờ duyệt», kèm «không gắn được» | không có ô |

Mục không có câu hỏi gốc do chuyên viên soạn (ví dụ bản cập nhật tri thức) thì không câu nào được tích sẵn. Máy không so được chữ tự do: hai câu cùng chọn «Trường hợp khác» ở một câu hỏi vẫn có thể được ghi là cùng hoàn cảnh dù lời mô tả khác nhau, nên hãy đọc từng câu đã tích. Khi tự tích một câu «Khác» hay «Chưa rõ», bạn là người quyết định mục đó trả lời đúng câu ấy.

Chỉ khi bấm **Gắn cho N câu** thì câu mới được gắn: người hỏi nhận ngay câu trả lời, không qua Lãnh đạo Sở duyệt lại, và màn không có nút gỡ. Chân phiếu ghi số câu để lại hàng việc; quá 20 câu thì phiếu tự gửi thành nhiều đợt. Trong lúc gửi, nút ghi «Đang gắn…» và phiếu chưa đóng được.

- Câu không gắn được nằm lại trong phiếu kèm lý do «Chưa gắn được: …». Nếu không nhận được kết quả từ máy chủ, dòng ghi «Chưa rõ câu này đã được gắn hay chưa vì không nhận được kết quả từ máy chủ.»
- **Thử lại** chỉ gửi các câu lỗi còn được tích; bỏ tích để chừa một câu. Câu đã được trả lời bằng đúng mục này (lần gửi trước mất kết quả, hoặc cán bộ khác đã gắn) không bị gắn lần hai mà rời phiếu như gắn xong. Khi gửi lại cũng không gắn được (câu không còn là câu mới hay không còn tồn tại, mục đã bị thay hay trích luật đã hết hiệu lực), dòng chỉ còn câu hỏi và lý do, không còn ô chọn và không nằm trong **Thử lại**.
- Sau một lần gửi, phiếu tự đóng nếu không còn câu nào được tích và không còn dòng lỗi. Ngoài lúc đang gửi, **Thôi** hoặc phím Esc đóng phiếu.
- Danh sách không đọc lại khi phiếu đang mở. Máy chủ gom lại cụm lúc đọc phiếu; nếu phiếu có ít câu hơn thẻ vừa bấm thì phiếu nói rõ, và câu không có trong phiếu lần này không được gắn.
- Không đọc được phiếu thì bấm **Thử lại**. Nếu phiếu báo «Cụm câu hỏi này đã đổi» thì bấm **Thôi** rồi mở lại **Phân phát** từ thẻ vừa cập nhật. Nếu phiếu báo mục tri thức không còn hiệu lực hoặc trích luật đã hết hiệu lực thì không có **Thử lại**: bấm **Thôi**.

### Câu hỏi từ tiền kiểm

Người dân có hồ sơ tiền kiểm «Chưa đủ căn cứ» bấm **Hỏi cán bộ Sở**, đọc và sửa khối «Cán bộ Sở sẽ thấy» rồi gửi. Câu mang nhãn **Từ tiền kiểm**; ngăn phân loại, màn làm rõ và màn soạn hiện khối **Hoàn cảnh**: các câu hỏi hoàn cảnh đã trả lời, mỗi «Trường hợp khác» kèm câu người dân viết (tô nổi) và các dòng «Giấy máy chưa biết loại». Câu hỏi không mang phường/xã, giá trị tờ khai, giá trị đọc từ giấy hay mã hồ sơ. Chữ người dân viết đã che số và email, nhưng vẫn có thể còn tên người: đừng chép vào câu trả lời. Khi câu được duyệt trả lời hoặc được gắn mục tri thức, máy kiểm lại hồ sơ đang chờ.

### Phân loại một câu mới

Ở Bàn thư, ngăn phân loại là phiếu của câu mới đang chọn trong ngăn cụm; ở Bảng hay Cột, bấm câu mới để mở nó. Máy chủ đã tìm sẵn hai thứ:

- **Mục tri thức gần nhất** đã được duyệt. Nếu mục đó trả lời đúng câu hỏi, bấm **Gắn mục này**. Người hỏi nhận ngay câu trả lời của mục, không cần Lãnh đạo duyệt lại vì mục đã được duyệt.
- **Các câu đang chờ giống câu này.** Nếu cùng một câu hỏi, bấm **Gộp vào câu này**. Câu mới nhận câu trả lời khi câu chính được duyệt, và bạn chỉ soạn một lần.

Không có gì phù hợp thì bấm **Soạn trả lời mới**. Câu hỏi còn thiếu thông tin để trả lời đúng (ví dụ chưa biết người dân đã từng kết hôn chưa) thì bấm **Cần làm rõ với người dân**: câu sang màn Làm rõ (mục dưới) và bạn thành người soạn của nó.

### Soạn trả lời

Câu mới được phân loại "soạn" (hoặc bạn mở một câu đang soạn) thì vào màn **Soạn trả lời**; ở Bàn thư màn này nằm trong phiếu của ngăn cụm. Bên trái là câu hỏi, cuộc trao đổi với người dân và các dữ kiện đã làm rõ (chỉ đọc), và lý do trả về nếu có. Bạn có:

1. **Bản nháp AI.** Với câu do chính bạn soạn, hệ thống soạn sẵn một nháp bằng cùng bộ truy xuất và cùng máy kiểm của trợ lý, có dùng các dữ kiện đã làm rõ và các tin của người dân; chip «Bản nháp AI» cho biết phần nào do máy soạn. Nháp chỉ là điểm xuất phát: AI có thể sai, đọc lại từng câu. Bấm **Soạn lại** để máy soạn lại (nếu bạn đã sửa, hộp xác nhận hỏi có bỏ phần đã sửa không). Mở câu đồng nghiệp đang soạn thì AI không tự chạy, và bấm **Soạn lại** bị từ chối: «Câu hỏi này do cán bộ khác đang soạn, nên không soạn nháp AI thay được.»
2. **Câu hỏi dạng chung.** Viết lại câu hỏi không có thông tin cá nhân (không tên, không số giấy tờ). Nó thành tiêu đề của mục tri thức và người sau sẽ thấy nó.
3. **Câu trả lời.** Sửa tự do. Mọi con số (lệ phí, thời hạn, số ngày) phải có trong đoạn nguồn được trích; bên phải là các đoạn nguồn, phần bạn lặp lại được tô sáng. Bạn có thể bỏ một trích dẫn nhưng không thêm trích dẫn mới ở màn này.
4. **Ba phép kiểm**, hiện thành ba chip và chạy lại mỗi lần bấm **Lưu và kiểm**: trích dẫn hợp lệ (đoạn nằm trong nguồn), con số khớp nguồn, và điều luật được trích còn hiệu lực. Chip ghi rõ phép nào chưa qua.
5. **Cần làm rõ.** Đang soạn mà thấy thiếu thông tin thì bấm **Cần làm rõ** ở thanh nút: phần bạn đã gõ được lưu, câu về màn Làm rõ.
6. **Trình Lãnh đạo Sở.** Chỉ bật khi nháp đã lưu và qua đủ ba phép kiểm. Bấm nó thì câu sang cột Chờ duyệt.

Nếu Lãnh đạo Sở **trả về**, câu quay lại Soạn kèm một dải ghi lý do. Sửa theo lý do rồi lưu và trình lại.

### Làm rõ với người dân

Màn **Làm rõ với người dân** mở cho câu ở cột Làm rõ. Từ trên xuống: câu hỏi, mã và hạn («tạm dừng» khi đang chờ người dân), một dòng nói câu đang ở đâu, **Thủ tục liên quan**, **Trao đổi với người dân**, **Gợi ý câu hỏi** và ô soạn.

1. **Thủ tục liên quan.** Câu chưa gắn thủ tục thì chọn thủ tục trong danh sách. Có thủ tục và thủ tục có quy tắc thì máy gợi ý câu hỏi từ quy tắc; đổi thủ tục thì dữ kiện nào thủ tục mới không có bị bỏ.
2. **Gợi ý câu hỏi.** Gợi ý mang nhãn **Từ quy tắc** là câu hỏi kế tiếp mà quy tắc của thủ tục cần, kèm các lựa chọn của nó; không gọi AI. Bấm **Dùng** để đổ nó vào ô soạn. Bạn sửa được câu chữ, nhưng không sửa được các lựa chọn của quy tắc: lựa chọn người dân bấm sẽ được ghi thành **dữ kiện** của câu hỏi, và dữ kiện đi theo câu hỏi sang bản nháp AI. Bấm **AI gợi ý câu hỏi** để AI đề xuất tối đa hai câu (nhãn **AI gợi ý**); gợi ý của AI không gắn dữ kiện. AI tắt thì màn báo «Không có gợi ý AI» và bạn tự viết.
3. **Ô soạn.** Gõ câu hỏi (tối đa 1000 ký tự) và, nếu muốn, 2 đến 4 lựa chọn (mỗi dòng một lựa chọn, tối đa 80 ký tự). Người dân bấm một lựa chọn hoặc tự gõ câu trả lời. Chữ người dân tự gõ, và lựa chọn bạn tự đặt, không bao giờ thành dữ kiện. Không gõ số giấy tờ hay thông tin cá nhân của người dân vào câu hỏi.
4. **Gửi cho người dân.** Câu sang trạng thái chờ người dân; màn ghi «Đang chờ người dân trả lời», ngày sẽ nhắc và ngày hết hạn chờ. Hạn trả lời của Sở dừng trong lúc chờ và lùi đúng thời gian đã chờ khi câu rời lần chờ đó. Bạn vẫn gửi thêm tin được trong lúc chờ; đồng hồ chờ không chạy lại. Không gì máy gợi ý tới người dân nếu bạn không bấm gửi.
5. **Người dân trả lời** trên trang theo dõi. Màn đang mở tự hiện câu trả lời trong vòng vài giây và ghi «Người dân đã trả lời.»; lựa chọn của một câu hỏi từ quy tắc hiện thêm ở mục «Dữ kiện đã ghi từ lựa chọn của người dân». Hỏi tiếp nếu cần.
6. **Đã rõ, soạn trả lời.** Đủ thông tin thì bấm nút này, kể cả khi còn đang chờ: câu sang màn Soạn trả lời và AI soạn nháp với các dữ kiện và tin đã có. Khi ô soạn có chữ thì **Gửi cho người dân** là nút chính; khi ô trống thì nút chính là **Đã rõ, soạn trả lời**.
7. **Hết hạn chờ.** Người dân không trả lời sau `CLARIFY_WAIT_LIMIT` (mặc định 7 ngày; họ đã nhận một thư nhắc sau `CLARIFY_REMIND_AFTER` nếu có để lại email) thì câu về lại bạn kèm nhãn **Hết hạn chờ**. Bạn hỏi lại, soạn với thông tin đang có, hoặc bấm **Đóng câu hỏi** và ghi lý do (10 đến 500 ký tự); người dân đọc lý do đó trên trang theo dõi. Chỉ đóng được khi dấu «Hết hạn chờ» còn: người dân trả lời muộn hay bạn hỏi lại thì dấu mất.

Màn báo «Câu hỏi vừa đổi ở nơi khác nên màn đã tải lại» khi người dân, đồng nghiệp hoặc việc đối soát vừa chuyển câu hỏi; xem lại rồi làm tiếp. Lãnh đạo Sở mở được màn này nhưng chỉ xem.

**Bốn mắt.** Người soạn là tài khoản bấm lưu sau cùng. Đừng sửa nháp của đồng nghiệp rồi nhờ họ duyệt thay: người duyệt phải khác người lưu cuối. Ngược lại, nếu bạn lưu một nháp thì chính bạn không duyệt được, và máy chủ từ chối kể cả khi bạn có quyền khác.

## 2. Kho tri thức

Trang `/so/tri-thuc` cho xem các mục `KT-NNNN` đã được duyệt theo hai cách, đổi bằng công tắc **Bản đồ** và **Danh sách**; lựa chọn được nhớ trên máy. Khi máy chưa nhớ gì, cửa sổ hẹp hơn 900px mở **Danh sách**; liên kết lọc `?status=` (ví dụ từ Điều hành) luôn mở **Danh sách**. Danh sách có bộ lọc **Tất cả**, **Đang dùng**, **Gắn cờ** và **Đã thay**, và ô tìm. Ở cả hai cách, chọn một mục để xem câu trả lời, các căn cứ, địa chỉ cố định `/id/hoi-dap/KT-NNNN` và JSON-LD.

### Bản đồ căn cứ

Bản đồ trả lời hai câu hỏi khi luật đổi: câu trả lời nào đã cũ, và sửa theo điều nào.

- **Bốn cột:** **Thủ tục**, **Mục tri thức**, **Điều luật** và, khi ngày đang xem có đối chiếu, **Nay là**. Bấm một nút thì đường đi của nó sáng lên; bấm một mục tri thức còn mở thêm chi tiết của mục. **Bỏ chọn** hoặc phím Escape để thôi.
- **Chữ trên nút:** **Cần rà lại** (Điều đã hết hiệu lực ở ngày đang xem), **Còn N ngày** (hết trong khoảng 120 ngày tới, tính cả ngày cuối), **Từ dd/mm/yyyy** (chưa hiệu lực), **thay bằng KT-…** (mục đã thay).
- **Nay là** chỉ đọc bảng đối chiếu làm tay Luật Hộ tịch 2014 sang 2026. **Đã bỏ** là Điều bảng ghi bỏ; **Cần xác minh** là dòng chưa chắc, hãy đọc nguyên văn; **Chưa có đối chiếu** là Điều đã hết hiệu lực mà bảng không có, hệ thống không đoán.
- **Đổi ngày:** kéo thanh theo tháng (tới 12/2027), bấm **Tới 01/03/2027** hoặc **Về hôm nay**; đây cũng là ngày của ô **Xem như ngày**. Đổi ngày không đổi chỗ nút. Chân bản đồ đếm «N mục cần rà lại · M mục sắp hết». Ngày xem **chỉ để xem**: soạn, trình và duyệt vẫn theo ngày hôm nay.
- **Kho lớn và cỡ hình:** trên 60 mục, mục tri thức gộp thành nhóm theo thủ tục, bấm nhóm để mở hoặc gấp. **Thu nhỏ** và **Phóng to** đổi cỡ từ 50% tới 150%.
- **Bàn phím:** Tab tới một nút, ↑ ↓ đi trong cột, ← → theo đường nối, Enter mở, Escape bỏ.

### Gắn cờ, đã thay và bản cập nhật

- **Gắn cờ** nghĩa là một điều luật mục đó trích sẽ hết hiệu lực trong 120 ngày tới (hoặc đã hết). Từ ngày luật hết hiệu lực, trợ lý không trích mục đó nữa cho tới khi có bản cập nhật được duyệt. Mở mục gắn cờ, xem điều luật nào, rồi soạn bản cập nhật.
- **Đã thay** là mục đã có bản cập nhật; mục cũ giữ địa chỉ của nó và trỏ sang mục mới.
- **Soạn bản cập nhật** (chỉ Chuyên viên): mở màn sửa `?soan=`, nơi bạn sửa tiêu đề, câu trả lời và căn cứ như ở mục 1, bấm **Lưu nháp** rồi **Trình Lãnh đạo Sở**. Khi được duyệt, hệ thống tạo mục `KT-` mới thay mục cũ, ghi sổ và cập nhật chỉ mục của trợ lý. Cùng một đường duyệt như câu trả lời, nên cùng luật bốn mắt.
- **Một mục, một bản đang mở.** Bấm **Soạn bản cập nhật** lần nữa mở lại bản bạn đang soạn, bị trả về hoặc đang chờ duyệt. Nếu bản đang mở do chuyên viên khác lưu sau cùng, trang báo «Mục này đang có bản cập nhật của người khác»: chờ bản đó được duyệt, hoặc nhờ người đó làm tiếp.
- **Điều đối chiếu.** Để sửa theo luật mới: trên **Bản đồ**, bấm **Tới 01/03/2027** (hoặc kéo qua ngày luật cũ hết hiệu lực), chọn mục **Cần rà lại** rồi bấm **Soạn bản cập nhật**. Màn sửa có khối **Điều đối chiếu**: từng Điều mà căn cứ cũ nay là, ngày hiệu lực và nút **Thêm vào căn cứ**. Không Điều nào tự vào căn cứ; hãy mở nguyên văn đọc trước khi thêm. Mở bản cập nhật từ **Danh sách**, hoặc khi ngày đang xem luật cũ còn hiệu lực, thì không có khối này.
- **Chưa trình được trước 01/03/2027.** Bản trích Điều chưa hiệu lực vẫn **Lưu nháp** được, nhưng trình thì máy kiểm chặn cho tới ngày luật có hiệu lực (thông báo ghi «Có căn cứ trích luật chưa có hiệu lực»). Muốn trình sớm hơn thì bỏ Điều đó khỏi căn cứ.

## 3. Xưởng thủ tục và quy tắc

Trang `/thiet-ke`. Danh sách thủ tục ở bên trái; chọn một thủ tục để sửa. Mỗi thủ tục đi qua các bước trên thanh tiến độ: **Bắt đầu** (thủ tục mới), **Thông tin**, **Giấy tờ và tờ khai**, **Quy tắc**, **Quy trình** và **Rà và trình**; thay đổi tự lưu thành bản nháp. Lãnh đạo Sở cũng mở được Xưởng nhưng chỉ xem.

Xưởng **không xuất bản thẳng**. Mọi thay đổi là một bản thảo: thay đổi tự lưu thành bản nháp, rồi ở bước **Rà và trình** bạn bấm **Trình duyệt** để đưa cả gói (thủ tục, quy tắc, quy trình) vào hàng của Lãnh đạo Sở. Thủ tục hoặc quy tắc chỉ thành bản đang dùng sau khi được duyệt. Khi một bản thảo đang chờ duyệt thì bạn không sửa được nó; chờ Lãnh đạo duyệt hoặc trả về.

### Bước Bắt đầu: Phác thủ tục

Khi thêm thủ tục mới, bước **Bắt đầu** gom các nút AI vào một nút:

1. Nhập mã thủ tục (ví dụ `2.000635`). **Tra mã** vẫn dùng riêng được nếu bạn chỉ cần tra.
2. Thả tối đa 5 tệp PDF có lớp chữ hoặc Word `.docx` (mỗi tệp tối đa 10 MB). Mỗi tệp có một **Loại tài liệu**, đoán từ tên tệp và sửa được: **Mẫu tờ khai** (tối đa một tệp), **Quy trình nội bộ** hoặc **Quyết định công bố**.
3. Bấm **Phác thủ tục**. Máy tra mã và lưu bản nháp ngay, rồi chạy song song bốn việc, mỗi việc một dòng tiến độ: **Thông tin chung và giấy tờ** (từ ảnh chụp thủ tục), **Tờ khai** (đọc tệp mẫu tờ khai), **Quy trình** (phác từ các tệp còn lại với câu «Tạo quy trình giải quyết thủ tục <tên>») và **Quy tắc** (đề xuất từ tối đa 3 Điều đang có hiệu lực trong căn cứ). Một việc lỗi thì các việc khác vẫn chạy; dòng lỗi có **Thử lại**.
4. Việc thiếu đầu vào dừng với một câu nói rõ vì sao (ví dụ mã chưa có trong ảnh chụp: điền tay ở bước Thông tin, rồi bấm **Sang bước Thông tin**). Điền xong, bấm **Phác tiếp phần còn thiếu** để chạy các việc còn lại.
5. Bước nào AI đã điền hiện «AI đã điền, cần bạn rà» trên thanh bước cho tới khi bạn mở nó. **Phác không tự áp dụng gì**: thẻ tờ khai, đề xuất quy tắc và bước quy trình vẫn do bạn bấm như ở từng bước. Còn đề xuất quy tắc chưa xử lý thì bước **Rà và trình** cảnh báo «Còn đề xuất AI chưa xử lý ở bước Quy tắc».

Thử nhanh: mã `2.000635` với `app/test-fixtures/qt-cap-ban-sao.docx` (Quy trình nội bộ) và `app/test-fixtures/to-khai-mau.docx` (Mẫu tờ khai).

### Các bước Thông tin, Giấy tờ và tờ khai

- **Thông tin chung và nơi nộp**: tên, loại, nơi nộp, lệ phí, thời hạn. Mọi con số người dân thấy trong khối trả lời lấy từ đây, nên đúng chữ và đúng đơn vị.
- **Giấy tờ phải nộp**: mỗi giấy có tên, cờ bắt buộc và **loại giấy** (chọn trong danh mục `app/data/doc-types.json`: căn cước, quyết định ly hôn, giấy chứng tử, giấy khai sinh, giấy chứng nhận kết hôn, xác nhận cư trú, giấy xác nhận tình trạng hôn nhân đã cấp, văn bản uỷ quyền). Gắn loại giấy thì người dân chụp ảnh giấy đó là hệ thống nhận ra, và quy tắc tham chiếu được giấy này.
- **Các bước giải quyết**: danh sách người dân thấy ở trang thủ tục (1 đến 10 bước; mỗi bước có tiêu đề và ghi chú tuỳ chọn). Thêm, xoá, sửa và kéo để sắp xếp. Đây chỉ là chữ để hiển thị, không điều khiển quy trình nào.
- **Trường tờ khai** và **căn cứ**: căn cứ chọn từ kho điều luật; ô «Xem như ngày» ở đầu trang quyết định luật nào còn hiệu lực. Luật chưa hiệu lực không có trong bộ chọn.
- **Tra mã**: nhập mã thủ tục (ví dụ `1.004873`) rồi bấm **Tra mã** để điền sẵn tên, lĩnh vực, thời hạn, giấy tờ, nơi nộp, lệ phí và căn cứ từ ảnh chụp thủ tục đi kèm (`app/data/snapshots/services/`). Ảnh chụp chưa thẩm định: dùng làm điểm xuất phát rồi đối chiếu với nguồn chính thức.
- **Đọc từ tài liệu**: ở ô **Mẫu tờ khai**. Tải lên PDF có lớp chữ hoặc Word `.docx` (tối đa 10 MB, 50 trang); AI đọc ra các trường tờ khai; bạn đối chiếu từng thẻ với chữ gốc (**Xác nhận**, **Sửa**, **Bỏ**, **Hoàn tác**) rồi **Áp dụng N trường vào bản nháp**. Chưa có gì vào bản nháp cho tới khi bạn xác nhận. Cấu hình và giới hạn: README, mục «Đọc từ tài liệu».

### Bước Quy tắc

Quy tắc quyết định giấy nào hiện trong phiếu chuẩn bị của người dân theo hoàn cảnh của họ. Ví dụ: người đã ly hôn phải thêm giấy thông tin quyết định ly hôn; người nhờ người khác nộp phải thêm văn bản uỷ quyền.

1. **Sự kiện hoàn cảnh.** Bấm **Thêm sự kiện**, viết **Câu hỏi hiển thị cho người dân** (ví dụ «Trước đây bạn đã từng kết hôn chưa?») và **Các lựa chọn** (mỗi dòng một lựa chọn, ít nhất hai). Sự kiện chính là câu mà trợ lý hỏi lại người dân: không cần viết thêm câu hỏi nào khác. Không bỏ được một sự kiện khi còn quy tắc đang hỏi nó.
2. **Quy tắc.** Bấm **Thêm quy tắc**, rồi sửa ở bên phải. **NẾU** gồm một hoặc nhiều điều kiện dạng sự kiện bằng một giá trị (nối bằng và/hoặc; **Thêm điều kiện**); không có điều kiện thì quy tắc luôn áp dụng. **THÌ** là một hoặc nhiều việc: thêm một giấy tờ (tên giấy, **Loại giấy để nhận ảnh**), đòi hoặc bỏ một giấy đã có trong danh sách của thủ tục, hoặc thêm một ghi chú (**Thêm việc**).
3. **Căn cứ, trích nguyên văn.** Mỗi quy tắc bắt buộc có căn cứ: tìm điều luật (theo số văn bản, số Điều hoặc tiêu đề), rồi dán **đoạn trích nguyên văn từ điều luật** (ít nhất 20 ký tự). Máy kiểm xem đoạn trích có phải là đoạn con nguyên văn của điều đó không; chip «Khớp nguyên văn» hay «Chưa khớp nguyên văn» hiện sau mỗi lần kiểm. Không trình duyệt được khi còn đoạn trích chưa khớp.
4. **Nhờ AI đề xuất** (chỉ Chuyên viên): bấm **AI đề xuất từ điều luật** rồi **Nhờ AI đề xuất**; AI đọc điều luật của thủ tục và gợi ý quy tắc, mỗi gợi ý vẫn đi qua máy kiểm đoạn trích. Bấm **Dùng đề xuất** để đưa vào bộ quy tắc, rồi sửa. Đề xuất mang nhãn «AI đề xuất, chuyên viên sửa»: máy kiểm chỉ bảo đảm đoạn trích là nguyên văn, **không** bảo đảm quy tắc đúng nghĩa; bạn là người chịu trách nhiệm đọc điều luật.
5. **Thử hoàn cảnh.** Ô **Thử hoàn cảnh** cho chọn giá trị của từng sự kiện và hiện phiếu kết quả ngay. Nó gọi đúng hàm tính phiếu của máy chủ, nên kết quả thử và phiếu thật của người dân không thể lệch nhau. Thử cả hoàn cảnh bình thường lẫn hoàn cảnh biên trước khi trình.

### Bước Quy trình: giao một bước cho AI

Ở bảng bên của một bước, bấm **Giao cho AI: …** rồi chọn việc (Đọc giấy tờ, Đối chiếu thành phần hồ sơ, Soạn kết quả, thông báo). Bước chuyển sang làn «Trợ lý AI» và máy tự thêm ngay sau nó một cổng **Xác nhận kết quả AI** để người chốt («Đạt» hoặc «Chưa đạt: trả bổ sung»). Ô máy làm mang huy hiệu ✦ (riêng đối chiếu: «Máy kiểm»), ô cổng mang con dấu đỏ. Ở **Sửa** bạn còn chọn được loại **Cổng người chốt** và **Bước AI**. Bước AI không cộng vào giờ làm việc của đường chính; quy trình có bước AI mà không dẫn tới cổng thì không gửi duyệt được.

### Lưu và trình duyệt

Bước **Rà và trình** có nút **Trình duyệt**; bản nháp đã tự lưu. Ô **Ngày hiệu lực của cả gói** (để trống nghĩa là ngày duyệt) áp cho cả gói thủ tục, quy tắc và quy trình ([ADR 0036](../adr/0036-goi-duyet-thu-tuc.md)), không chỉ bản thảo thủ tục. Bấm **Trình duyệt** thì hộp hỏi «Trình gói thủ tục cho Lãnh đạo Sở?» hiện ra trước khi gửi. Bản có ngày hiệu lực ở tương lai chỉ thành bản đang dùng khi tới ngày, và «Xem như ngày» vẫn trả lời theo bản của từng ngày. Trình duyệt chạy lại phép kiểm theo loại bản thảo; lỗi hiện trong khung báo lỗi ở đầu trang, và bản đang soạn vẫn còn trên màn hình. Nhờ tự lưu, hộp hỏi khi bấm **Quay lại** chỉ hiện khi một lần lưu thất bại, bản nháp chưa lưu được (mã thủ tục mới chưa hợp lệ, bộ quy tắc còn chỗ thiếu) hoặc lần đọc tài liệu đang mở: hộp hỏi **Bỏ thay đổi** hay **Tiếp tục sửa**.

Khi máy chủ nhận gói, một bản sao đầu bìa thu nhỏ bay về **Quay lại danh sách** (mờ tại chỗ nếu nút đã cuộn khỏi cửa sổ), bìa khoá lại và tiêu điểm về thông báo «Đã trình». Gói bị từ chối thì không có chuyển động; máy bật giảm chuyển động thì trạng thái cuối hiện ngay.

Hiện chỉ thủ tục `1.004873` có bộ quy tắc. Ba thủ tục còn lại tính phiếu từ danh sách giấy tờ của thủ tục; ô «Thủ tục thiếu quy tắc» ở Điều hành liệt kê chúng.

## 4. Điều hành

Trang `/so/dieu-hanh` cho Chuyên viên xem (7 hoặc 30 ngày, tự tải lại mỗi phút): năm thẻ số **Câu hỏi N ngày**, **Đang chờ Sở**, **Sở đã trả lời**, **Quá hạn**, **Tỷ lệ đúng hạn** kèm mức tăng giảm so với khoảng liền trước; biểu đồ tiếp nhận và trả lời theo ngày; vòng tình trạng hàng việc (bấm một bước để mở Hàng việc lọc bước đó); câu hỏi mới nhất; câu hỏi mỗi ngày với tỉ lệ trả lời ngay, chuyển cán bộ, không có căn cứ và phiếu đã lập; cảnh báo việc cần xử lý (mỗi dòng mở đúng bộ lọc); thủ tục và phường được hỏi nhiều nhất, thủ tục thiếu quy tắc, và ô «Luật thay đổi». Mọi con số bấm vào ra danh sách nguồn. Nút **Đối soát** sổ là việc của Lãnh đạo Sở. Số liệu chỉ đếm, không chứa nội dung câu hỏi.

## Khi gặp sự cố

- **Không bấm được Trình Lãnh đạo Sở:** nháp chưa lưu, hoặc một trong ba phép kiểm chưa qua. Bấm **Lưu và kiểm** rồi đọc chip.
- **Trình duyệt báo lỗi kèm danh sách:** các mục trong danh sách là việc phải sửa trước khi trình (đoạn trích không nguyên văn, con số không có trong nguồn, luật hết hiệu lực).
- **«Hệ thống đang bận»:** hàng đợi mô hình AI đầy hoặc chờ quá 30 giây. Thử lại sau; nháp AI và đề xuất quy tắc cần mô hình đang chạy.
- **Mô hình AI tắt** (`compose.no-llm.yml`): các nút nhờ AI báo chưa dùng được; bạn vẫn soạn tay được.
- **Không thấy trang nào ở thanh bên:** tài khoản chưa có vai Sở. Nhờ quản trị Keycloak gán `chuyen-vien-so`.
