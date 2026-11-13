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
# Hướng dẫn cho Chuyên viên Sở

Tài liệu này dành cho vai **Chuyên viên Sở** (`chuyen-vien-so`). Bạn trả lời những câu hỏi mà trợ lý không có căn cứ để trả lời, giữ kho tri thức đúng, và soạn thủ tục và quy tắc trong Xưởng. Mọi thứ bạn soạn đều phải được **Lãnh đạo Sở** (`lanh-dao-so`) duyệt, và người duyệt luôn là người khác bạn: máy chủ và cơ sở dữ liệu cùng chặn. Phần của Lãnh đạo Sở ở [lanh-dao-so.md](lanh-dao-so.md).

Tài khoản thử: `chuyenvien.an` và `chuyenvien.binh`, mật khẩu là `DEMO_USER_PASSWORD` trong `.env`. Muốn có sẵn câu hỏi và mục tri thức minh hoạ để làm quen, chạy `./scripts/seed-demo.py` một lần sau khi stack đã lên (dữ liệu minh hoạ, xem README).

Bấm **Cán bộ Sở** ở góc trên bên phải của cổng để đăng nhập. Thanh bên hiện các mục bạn dùng được: **Hàng việc**, **Kho tri thức**, **Xưởng** và **Điều hành**. Hai mục **Chờ duyệt** và **Truy cập AI** chỉ dành cho Lãnh đạo Sở; bạn không thấy chúng, và mở thẳng địa chỉ thì trang báo thiếu vai.

## 1. Hàng việc

Trang `/so/hang-viec` có ba cột: **Mới**, **Đang soạn** (gồm cả câu đang chờ người dân trả lời) và **Chờ duyệt**. Mỗi thẻ ghi câu hỏi và một đồng hồ hạn; hạn là số ngày lịch đặt bằng `ANSWER_DUE_DAYS` (mặc định 2), không tính giờ làm việc. Câu quá hạn có màu cảnh báo. Ô tìm lọc theo chữ trong câu hỏi.

Câu hỏi đến từ nút **Hỏi cán bộ** của người dân. Nó kèm ngữ cảnh: thủ tục, phường, hoàn cảnh đã trả lời và lý do trợ lý không trả lời. Người dân không để lại tên hay số điện thoại; bạn không liên lạc được với họ ngoài khung trao đổi trong trang theo dõi. Nội dung câu hỏi có thể chứa thông tin cá nhân họ tự gõ: đừng chép nó vào câu trả lời.

### Phân loại một câu mới

Bấm thẻ ở cột Mới để mở ngăn phân loại. Máy chủ đã tìm sẵn hai thứ:

- **Mục tri thức gần nhất** đã được duyệt. Nếu mục đó trả lời đúng câu hỏi, bấm **Gắn mục này**. Người hỏi nhận ngay câu trả lời của mục, không cần Lãnh đạo duyệt lại vì mục đã được duyệt.
- **Các câu đang chờ giống câu này.** Nếu cùng một câu hỏi, bấm **Gộp vào câu này**. Câu mới nhận câu trả lời khi câu chính được duyệt, và bạn chỉ soạn một lần.

Không có gì phù hợp thì bấm **Soạn trả lời mới**.

### Soạn trả lời

Câu mới được phân loại "soạn" (hoặc bạn mở thẻ ở cột Đang soạn) thì vào màn **Soạn trả lời**. Bên trái là câu hỏi, khung trao đổi với người dân và lý do trả về nếu có. Bạn có:

1. **Bản nháp AI.** Hệ thống soạn sẵn một nháp bằng cùng bộ truy xuất và cùng máy kiểm của trợ lý; chip «Bản nháp AI» cho biết phần nào do máy soạn. Nháp chỉ là điểm xuất phát: AI có thể sai, đọc lại từng câu. Bấm **Soạn lại** để máy soạn lại (nếu bạn đã sửa, hộp xác nhận hỏi có bỏ phần đã sửa không).
2. **Câu hỏi dạng chung.** Viết lại câu hỏi không có thông tin cá nhân (không tên, không số giấy tờ). Nó thành tiêu đề của mục tri thức và người sau sẽ thấy nó.
3. **Câu trả lời.** Sửa tự do. Mọi con số (lệ phí, thời hạn, số ngày) phải có trong đoạn nguồn được trích; bên phải là các đoạn nguồn, phần bạn lặp lại được tô sáng. Bạn có thể bỏ một trích dẫn nhưng không thêm trích dẫn mới ở màn này.
4. **Ba phép kiểm**, hiện thành ba chip và chạy lại mỗi lần bấm **Lưu và kiểm**: trích dẫn hợp lệ (đoạn nằm trong nguồn), con số khớp nguồn, và điều luật được trích còn hiệu lực. Chip ghi rõ phép nào chưa qua.
5. **Hỏi thêm người dân.** Cần thêm thông tin thì bấm **Hỏi thêm người dân**, gõ câu hỏi (tối đa 1000 ký tự) rồi **Gửi cho người dân**. Câu chuyển sang cột Đang soạn với trạng thái chờ người dân; họ trả lời ngay trong trang theo dõi, và câu về lại trạng thái soạn. Thời gian họ chờ được cộng vào hạn.
6. **Trình Lãnh đạo Sở.** Chỉ bật khi nháp đã lưu và qua đủ ba phép kiểm. Bấm nó thì câu sang cột Chờ duyệt.

Nếu Lãnh đạo Sở **trả về**, câu quay lại Soạn kèm một dải ghi lý do. Sửa theo lý do rồi lưu và trình lại.

**Bốn mắt.** Người soạn là tài khoản bấm lưu sau cùng. Đừng sửa nháp của đồng nghiệp rồi nhờ họ duyệt thay: người duyệt phải khác người lưu cuối. Ngược lại, nếu bạn lưu một nháp thì chính bạn không duyệt được, và máy chủ từ chối kể cả khi bạn có quyền khác.

## 2. Kho tri thức

Trang `/so/tri-thuc` liệt kê các mục `KT-NNNN` đã được duyệt, có bộ lọc **Tất cả**, **Đang dùng**, **Gắn cờ** và **Đã thay**, và ô tìm. Chọn một mục để xem câu trả lời, các căn cứ, địa chỉ cố định `/id/hoi-dap/KT-NNNN` và JSON-LD.

- **Gắn cờ** nghĩa là một điều luật mục đó trích sẽ hết hiệu lực trong 120 ngày tới (hoặc đã hết). Từ ngày luật hết hiệu lực, trợ lý không trích mục đó nữa cho tới khi có bản cập nhật được duyệt. Mở mục gắn cờ, xem điều luật nào, rồi soạn bản cập nhật.
- **Đã thay** là mục đã có bản cập nhật; mục cũ giữ địa chỉ của nó và trỏ sang mục mới.
- **Soạn bản cập nhật** (chỉ Chuyên viên): mở màn sửa `?soan=`, nơi bạn sửa tiêu đề, câu trả lời và căn cứ như ở mục 1, bấm **Lưu nháp** rồi **Trình Lãnh đạo Sở**. Khi được duyệt, hệ thống tạo mục `KT-` mới thay mục cũ, ghi sổ và cập nhật chỉ mục của trợ lý. Cùng một đường duyệt như câu trả lời, nên cùng luật bốn mắt.

## 3. Xưởng thủ tục và quy tắc

Trang `/thiet-ke`. Danh sách thủ tục ở bên trái; chọn một thủ tục để sửa. Mỗi thủ tục có hai tab: **Thông tin thủ tục** và **Quy tắc tính hồ sơ**. Lãnh đạo Sở cũng mở được Xưởng nhưng chỉ xem.

Xưởng **không xuất bản thẳng**. Mọi thay đổi là một bản thảo: bạn lưu nháp, rồi bấm **Trình duyệt** để đưa vào hàng của Lãnh đạo Sở. Thủ tục hoặc quy tắc chỉ thành bản đang dùng sau khi được duyệt. Khi một bản thảo đang chờ duyệt thì bạn không sửa được nó; chờ Lãnh đạo duyệt hoặc trả về.

### Tab Thông tin thủ tục

- **Thông tin chung và nơi nộp**: tên, loại, nơi nộp, lệ phí, thời hạn. Mọi con số người dân thấy trong khối trả lời lấy từ đây, nên đúng chữ và đúng đơn vị.
- **Giấy tờ phải nộp**: mỗi giấy có tên, cờ bắt buộc và **loại giấy** (chọn trong danh mục `app/data/doc-types.json`: căn cước, quyết định ly hôn, giấy chứng tử, giấy khai sinh, giấy chứng nhận kết hôn, xác nhận cư trú, giấy xác nhận tình trạng hôn nhân đã cấp, văn bản uỷ quyền). Gắn loại giấy thì người dân chụp ảnh giấy đó là hệ thống nhận ra, và quy tắc tham chiếu được giấy này.
- **Các bước giải quyết**: danh sách người dân thấy ở trang thủ tục (1 đến 10 bước; mỗi bước có tiêu đề và ghi chú tuỳ chọn). Thêm, xoá, sửa và kéo để sắp xếp. Đây chỉ là chữ để hiển thị, không điều khiển quy trình nào.
- **Trường tờ khai** và **căn cứ**: căn cứ chọn từ kho điều luật; ô «Xem như ngày» ở đầu trang quyết định luật nào còn hiệu lực. Luật chưa hiệu lực không có trong bộ chọn.
- **Tra mã**: nhập mã thủ tục (ví dụ `1.004873`) rồi bấm **Tra mã** để điền sẵn từ ảnh chụp thủ tục đi kèm (`app/data/snapshots/services/`). Ảnh chụp chưa thẩm định: dùng làm điểm xuất phát rồi đối chiếu với nguồn chính thức.
- **Đọc từ tài liệu**: ở ô **Mẫu tờ khai**. Tải lên PDF có lớp chữ hoặc Word `.docx` (tối đa 10 MB, 50 trang); AI đọc ra các trường tờ khai; bạn đối chiếu từng thẻ với chữ gốc (**Xác nhận**, **Sửa**, **Bỏ**, **Hoàn tác**) rồi **Áp dụng N trường vào bản nháp**. Chưa có gì vào bản nháp cho tới khi bạn xác nhận. Cấu hình và giới hạn: README, mục «Đọc từ tài liệu».

### Tab Quy tắc tính hồ sơ

Quy tắc quyết định giấy nào hiện trong phiếu chuẩn bị của người dân theo hoàn cảnh của họ. Ví dụ: người đã ly hôn phải thêm giấy thông tin quyết định ly hôn; người nhờ người khác nộp phải thêm văn bản uỷ quyền.

1. **Sự kiện hoàn cảnh.** Bấm **Thêm sự kiện**, viết **Câu hỏi hiển thị cho người dân** (ví dụ «Trước đây bạn đã từng kết hôn chưa?») và **Các lựa chọn** (mỗi dòng một lựa chọn, ít nhất hai). Sự kiện chính là câu mà trợ lý hỏi lại người dân: không cần viết thêm câu hỏi nào khác. Không bỏ được một sự kiện khi còn quy tắc đang hỏi nó.
2. **Quy tắc.** Bấm **Thêm quy tắc**, rồi sửa ở bên phải. **NẾU** gồm một hoặc nhiều điều kiện dạng sự kiện bằng một giá trị (nối bằng và/hoặc; **Thêm điều kiện**); không có điều kiện thì quy tắc luôn áp dụng. **THÌ** là một hoặc nhiều việc: thêm một giấy tờ (tên giấy, **Loại giấy để nhận ảnh**), đòi hoặc bỏ một giấy đã có trong danh sách của thủ tục, hoặc thêm một ghi chú (**Thêm việc**).
3. **Căn cứ, trích nguyên văn.** Mỗi quy tắc bắt buộc có căn cứ: tìm điều luật (theo số văn bản, số Điều hoặc tiêu đề), rồi dán **đoạn trích nguyên văn từ điều luật** (ít nhất 20 ký tự). Máy kiểm xem đoạn trích có phải là đoạn con nguyên văn của điều đó không; chip «Khớp nguyên văn» hay «Chưa khớp nguyên văn» hiện sau mỗi lần kiểm. Không trình duyệt được khi còn đoạn trích chưa khớp.
4. **Nhờ AI đề xuất** (chỉ Chuyên viên): bấm **AI đề xuất từ điều luật** rồi **Nhờ AI đề xuất**; AI đọc điều luật của thủ tục và gợi ý quy tắc, mỗi gợi ý vẫn đi qua máy kiểm đoạn trích. Bấm **Dùng đề xuất** để đưa vào bộ quy tắc, rồi sửa. Đề xuất mang nhãn «AI đề xuất, chuyên viên sửa»: máy kiểm chỉ bảo đảm đoạn trích là nguyên văn, **không** bảo đảm quy tắc đúng nghĩa; bạn là người chịu trách nhiệm đọc điều luật.
5. **Thử hoàn cảnh.** Ô **Thử hoàn cảnh** cho chọn giá trị của từng sự kiện và hiện phiếu kết quả ngay. Nó gọi đúng hàm tính phiếu của máy chủ, nên kết quả thử và phiếu thật của người dân không thể lệch nhau. Thử cả hoàn cảnh bình thường lẫn hoàn cảnh biên trước khi trình.

### Lưu và trình duyệt

Chân trang có **Lưu nháp** và **Trình duyệt**. Ô **Ngày hiệu lực** (mặc định hôm nay; để trống nghĩa là ngày duyệt) áp cho bản thảo thủ tục: bản có ngày hiệu lực ở tương lai chỉ thành bản đang dùng khi tới ngày, và «Xem như ngày» vẫn trả lời theo bản của từng ngày. Trình duyệt chạy lại phép kiểm theo loại bản thảo; lỗi hiện thành danh sách ngay dưới nút, và bản đang soạn vẫn còn trên màn hình. Rời trang khi còn thay đổi chưa lưu thì hộp xác nhận hỏi **Bỏ thay đổi** hay **Tiếp tục sửa**.

Hiện chỉ thủ tục `1.004873` có bộ quy tắc. Ba thủ tục còn lại tính phiếu từ danh sách giấy tờ của thủ tục; ô «Thủ tục thiếu quy tắc» ở Điều hành liệt kê chúng.

## 4. Điều hành

Trang `/so/dieu-hanh` cho Chuyên viên xem: số câu hỏi theo ngày (7 hoặc 30 ngày), tỉ lệ trả lời ngay so với không có căn cứ, câu đang chờ và quá hạn, phiếu đã lập, thủ tục và phường được hỏi nhiều nhất, thủ tục thiếu quy tắc, và ô «Luật thay đổi». Mọi con số bấm vào ra danh sách nguồn. Nút **Đối soát** sổ là việc của Lãnh đạo Sở. Số liệu chỉ đếm, không chứa nội dung câu hỏi.

## Khi gặp sự cố

- **Không bấm được Trình Lãnh đạo Sở:** nháp chưa lưu, hoặc một trong ba phép kiểm chưa qua. Bấm **Lưu và kiểm** rồi đọc chip.
- **Trình duyệt báo lỗi kèm danh sách:** các mục trong danh sách là việc phải sửa trước khi trình (đoạn trích không nguyên văn, con số không có trong nguồn, luật hết hiệu lực).
- **«Hệ thống đang bận»:** hàng đợi mô hình AI đầy hoặc chờ quá 30 giây. Thử lại sau; nháp AI và đề xuất quy tắc cần mô hình đang chạy.
- **Mô hình AI tắt** (`compose.no-llm.yml`): các nút nhờ AI báo chưa dùng được; bạn vẫn soạn tay được.
- **Không thấy trang nào ở thanh bên:** tài khoản chưa có vai Sở. Nhờ quản trị Keycloak gán `chuyen-vien-so`.
