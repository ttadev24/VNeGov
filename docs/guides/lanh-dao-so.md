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
# Hướng dẫn cho Lãnh đạo Sở

Tài liệu này dành cho vai **Lãnh đạo Sở** (`lanh-dao-so`). Bạn là người duyệt cuối cùng của mọi thứ Sở nói ra với người dân qua VNeGov: câu trả lời cho câu hỏi trợ lý không có căn cứ, bản cập nhật tri thức, quy tắc tính hồ sơ và thông tin thủ tục. Bạn cũng xem điều hành và cấp quyền cho trợ lý AI của đơn vị ngoài. Phần của Chuyên viên ở [chuyen-vien-so.md](chuyen-vien-so.md).

Tài khoản thử: `lanhdao.so`, mật khẩu là `DEMO_USER_PASSWORD` trong `.env`. Bấm **Cán bộ Sở** ở góc trên bên phải của cổng để đăng nhập. Thanh bên có sáu mục: **Điều hành**, **Hàng việc**, **Chờ duyệt**, **Kho tri thức**, **Xưởng** và **Truy cập AI**.

## Nguyên tắc bốn mắt

**Người duyệt phải khác người soạn**, và đây là chốt của hệ thống chứ không chỉ của giao diện: máy chủ từ chối (409) và cơ sở dữ liệu cũng chặn. Vì vậy:

- Một bản thảo bạn tự lưu cuối cùng thì bạn không duyệt được; nút **Duyệt và phát hành** được thay bằng một dòng giải thích.
- Chỉ Chuyên viên Sở lưu và gửi duyệt; chỉ bạn duyệt. Giữ hai vai trên hai tài khoản khác nhau. Một tài khoản mang cả hai vai làm yếu bốn mắt: người đó có thể sửa nháp của người khác rồi tự duyệt, và cơ sở dữ liệu không phân biệt được ([ADR 0027](../adr/0027-vong-tra-loi-flowable.md)).
- Trả về luôn kèm lý do. Duyệt luôn để lại một dòng trong sổ chỉ thêm.

## 1. Chờ duyệt

Trang `/so/duyet` gom mọi thứ đang chờ bạn vào một danh sách. Bộ lọc ở đầu trang chia theo loại: **Tất cả**, **Câu trả lời**, **Quy tắc**, **Thủ tục** (bản sửa tri thức nằm cùng nhóm câu trả lời). Mỗi mục ghi loại, người soạn và thời gian chờ.

Chọn một mục để đọc. Bạn thấy:

- **Nội dung** sắp được công bố: câu trả lời (kèm câu hỏi dạng chung), bộ quy tắc (kết quả và căn cứ của từng quy tắc), hoặc thông tin thủ tục (JSON-LD mở được trong khung gập).
- **Trạng thái các phép kiểm** của máy: trích dẫn hợp lệ, con số khớp nguồn, điều luật còn hiệu lực. Máy kiểm chạy lại khi bạn bấm Duyệt; nếu không qua, mục không được duyệt và hiện danh sách lỗi.
- **Căn cứ**: các chip điều luật và thủ tục đã trích; mở ra để đọc đoạn nguồn.
- **Trao đổi với người dân** (chỉ với câu trả lời, khi Chuyên viên đã làm rõ với người dân): khung gập sẵn, ghi số tin. Mở ra để đọc từng tin của Sở và của người dân kèm giờ, các lựa chọn Sở đưa ra, và các **dữ kiện** đã ghi từ lựa chọn người dân bấm (ví dụ «Trước đây bạn đã từng kết hôn chưa?: Đã ly hôn»). Câu trả lời dựa trên các dữ kiện này; đọc chúng để biết câu trả lời có đúng hoàn cảnh của người hỏi không. Chỉ đọc: bạn không gửi tin cho người dân.
- **Ba việc sẽ xảy ra khi bấm Duyệt**, tuỳ loại. Với câu trả lời: nó thành một mục tri thức có địa chỉ cố định (trợ lý dùng từ lần hỏi sau), người hỏi nhận ngay câu trả lời qua mã theo dõi, và một dòng sổ được ghi. Với quy tắc: bộ quy tắc của thủ tục có hiệu lực thay bộ đang dùng, câu trả lời và phiếu dùng quy tắc mới, và ghi sổ. Với thủ tục: thành một bản theo ngày hiệu lực (xuất bản ngay nếu đã đến ngày, chưa đến thì máy tự xuất bản đúng ngày), và ghi sổ.

Hai nút:

- **Duyệt và phát hành.** Trong một giao dịch: lưu câu trả lời cho mọi câu hỏi gắn với nó (kể cả các câu đã gộp vào), tạo mục tri thức, ghi một dòng sổ. Sau đó, chạy nền, trợ lý cập nhật chỉ mục.
- **Trả về kèm lý do.** Hộp thoại **Lý do trả về** yêu cầu từ 5 đến 500 ký tự. Bản thảo quay lại Chuyên viên kèm lý do. Viết điều cụ thể cần sửa; Chuyên viên thấy nguyên văn lý do trên đầu màn soạn.

Lưu ý khi duyệt:

- **Đọc căn cứ, không chỉ dải chip.** Máy kiểm bảo đảm đoạn trích có nguyên văn trong điều luật và con số có trong nguồn; nó **không** bảo đảm câu trả lời đúng nghĩa, hay quy tắc đúng hoàn cảnh. Đó là việc của bạn.
- **Luật sắp đổi.** Nếu căn cứ sắp hết hiệu lực, mục được duyệt vẫn dùng được đến ngày đó, rồi bị gắn cờ và ngừng được trích. Nghĩ trước xem có cần Chuyên viên soạn bản cập nhật không.
- **Bản thảo thủ tục có ngày hiệu lực ở tương lai** không thay bản đang dùng ngay. Nếu đã có bản mới hơn đang hiệu lực, hệ thống từ chối duyệt (409) và Chuyên viên phải làm lại.
- **Câu trả lời cho người dân sẽ mang dấu «đã được Lãnh đạo Sở duyệt».** Đừng duyệt thứ bạn chưa chịu trách nhiệm.

## 2. Hàng việc và Kho tri thức

Bạn xem được **Hàng việc** (`/so/hang-viec`) nhưng không phân loại, làm rõ hay soạn: các nút đó dành cho Chuyên viên, bạn chỉ thấy ghi chú chỉ-đọc. Dùng nó để biết câu nào đang quá hạn và ai đang giữ. Trang mặc định mở ở kiểu **Bảng** (mọi câu đang mở xếp theo hạn, kèm bốn thẻ số theo trạng thái và khung **Cần chú ý**); **Bàn thư** nhóm các câu hỏi giống nhau theo hạn trả lời; chọn **Cột** để thấy cột **Làm rõ**, nơi gom các câu Chuyên viên đang hỏi lại người dân: nhãn **Chờ người dân trả lời** (hạn của Sở tạm dừng, không tính là quá hạn), **Người dân đã trả lời** (việc đang ở Chuyên viên, hạn chạy lại) và **Hết hạn chờ** (người dân không trả lời trong hạn chờ; Chuyên viên có thể đóng câu hỏi kèm lý do). Mở một câu ở cột này thì bạn đọc được cả cuộc trao đổi.

**Kho tri thức** (`/so/tri-thuc`) cho xem mọi mục `KT-NNNN` theo hai cách, đổi bằng công tắc **Bản đồ** và **Danh sách**. Danh sách có bộ lọc **Đang dùng**, **Gắn cờ**, **Đã thay** và ô tìm; mỗi mục có địa chỉ cố định `/id/hoi-dap/KT-NNNN` và JSON-LD. Soạn bản cập nhật là việc của Chuyên viên; khi họ trình, bản sửa vào hàng Chờ duyệt của bạn.

**Bản đồ căn cứ** xếp bốn cột **Thủ tục**, **Mục tri thức**, **Điều luật** và **Nay là**. Kéo thanh theo tháng hoặc bấm **Tới 01/03/2027** để thấy ngày đó mục nào **Cần rà lại**, mục nào **Còn N ngày**, và Điều cũ nay là Điều nào theo bảng đối chiếu làm tay Luật Hộ tịch 2014 sang 2026 (Điều ngoài bảng ghi **Chưa có đối chiếu**; dòng chưa chắc ghi **Cần xác minh**). Bấm một nút để thấy đường đi của nó, bấm một mục để đọc chi tiết; bạn không có nút soạn. Ngày xem chỉ để xem, việc duyệt vẫn theo ngày hôm nay; **Về hôm nay** để quay lại. Dùng bản đồ trước một ngày đổi luật để biết cần giao Chuyên viên rà những mục nào.

## 3. Điều hành

Trang `/so/dieu-hanh` có nút chọn **7 ngày** hoặc **30 ngày** và tự tải lại số liệu mỗi phút (dòng «Tự cập nhật mỗi phút · lúc …» ở đầu trang; nút mũi tên xoay để tải ngay). Nó cho thấy:

- Năm thẻ số: **Câu hỏi N ngày**, **Đang chờ Sở**, **Sở đã trả lời**, **Quá hạn** và **Tỷ lệ đúng hạn** (câu trả lời được duyệt không muộn hơn hạn). Dưới số là mức tăng giảm so với khoảng liền trước cùng độ dài, ví dụ «+12,8% so với 7 ngày trước»; tỷ lệ thì tính bằng «điểm %». Khoảng trước không có gì thì không ghi mức thay đổi.
- **Tiếp nhận và trả lời**: số câu trợ lý chuyển cán bộ và số câu Sở đã trả lời, theo ngày. Rê chuột lên biểu đồ để đọc số từng ngày, hoặc mở **Xem dạng bảng**.
- **Tình trạng hàng việc**: các câu đang mở theo bước (Mới, Làm rõ, Đang soạn, Chờ duyệt); bấm một bước để mở Hàng việc lọc đúng bước đó.
- **Câu hỏi mới nhất** (kèm thủ tục), **Câu hỏi mỗi ngày** (hôm nay so với hôm qua, số trả lời ngay, chuyển cán bộ, không có căn cứ, **Phiếu chuẩn bị đã lập**) và **Cảnh báo và việc cần xử lý** (mỗi dòng mở Hàng việc với đúng bộ lọc).
- **Câu đang chờ Sở** và **quá hạn** gồm cả câu đang làm rõ; câu đang chờ người dân không bao giờ quá hạn, câu Sở đã đóng không tính.
- **Thủ tục** và **phường** được hỏi nhiều nhất.
- **Thủ tục thiếu quy tắc**: ba thủ tục mẫu ngoài `1.004873` hiện chưa có bộ quy tắc.
- **Luật thay đổi**: đếm ngược tới ngày hiệu lực của luật mới, số thủ tục, quy tắc và mục tri thức bị ảnh hưởng, và bảng tác động khi mở ra. Dựa trên bảng đối chiếu làm tay Luật Hộ tịch 2014 sang 2026.

Mọi con số bấm vào ra danh sách nguồn. Số liệu chỉ đếm (loại sự kiện, thủ tục, phường, thời điểm, kết quả), không chứa nội dung câu hỏi của người dân. Trên stack có dữ liệu minh hoạ (`./scripts/seed-demo.py`), phần lớn con số là minh hoạ và được ghi rõ ở README.

### Đối soát sổ

Nút **Đối soát** (chỉ bạn bấm được) chạy `verify_ledger`: đi lại toàn bộ chuỗi băm của sổ duyệt chỉ thêm. Kết quả là «Chuỗi nguyên vẹn, N bản ghi» hoặc «Chuỗi bị đứt tại bản ghi số K». Chuỗi đứt nghĩa là dữ liệu của một lần duyệt đã bị sửa sau khi ghi: coi đó là sự cố, đừng bỏ qua, và báo theo [SECURITY.md](../../SECURITY.md). Giới hạn: sổ phát hiện việc sửa nhưng không phát hiện việc cắt phần đuôi chuỗi, và quản trị viên cơ sở dữ liệu có thể dựng lại cả chuỗi ([ADR 0028](../adr/0028-tri-thuc-json-ld.md)).

## 4. Truy cập AI (MCP)

Trang `/truy-cap-mcp` chỉ dành cho bạn. Nó cấp, đổi mức và thu hồi quyền cho trợ lý AI của cán bộ hoặc đơn vị ngoài (Claude, ChatGPT). Mỗi tài khoản có một trong hai mức:

- **Chỉ đọc**: chín công cụ đọc (tra phường, tìm và xem thủ tục, đọc điều luật, hỏi trợ lý, số liệu điều hành, hàng việc, danh sách chờ duyệt, thủ tục đầy đủ kể cả bản nháp). Không công cụ nào trả hồ sơ hay thông tin liên hệ của người dân; trích đoạn câu hỏi trong hàng việc đã che email và số điện thoại.
- **Đọc + sửa thủ tục**: thêm hai công cụ lưu bản nháp một thủ tục đã có và gửi nó vào Chờ duyệt. Bản nháp đứng tên tài khoản MCP (`mcp.<email>`) và **chưa có hiệu lực**: bạn duyệt hay trả về ở màn Chờ duyệt như mọi bản thảo, và bạn duyệt được, trừ khi email của bạn chính là email của tài khoản MCP đã soạn (người duyệt phải khác người soạn); khi đó nhờ một Lãnh đạo Sở khác duyệt. Trợ lý không duyệt, không công bố, không xoá và không sửa quy tắc hay quy trình.

Chuyên viên không mở được trang này và API từ chối họ.

- **Cấp quyền mới:** nhập Họ tên, Email, Đơn vị, chọn **Mức quyền** («Chỉ đọc» là mặc định), bấm **Cấp quyền**; mật khẩu tạm chỉ hiện một lần, hãy sao chép và gửi qua kênh riêng. Chỉ cấp mức sửa cho cán bộ bạn tin: tài khoản đó soạn được bản nháp thủ tục.
- **Đổi mức:** bấm **Đổi mức** ở dòng của tài khoản, chọn mức mới. Việc ghi bản nháp dùng mức mới ngay; các lệnh khác nhận mức mới trong khoảng 5 giây.
- **Thu hồi:** có hiệu lực trong vài giây (đo được dưới 6 giây) và bỏ tài khoản khỏi cả hai mức. **Cấp lại** đưa tài khoản về «Chỉ đọc»; hãy bấm **Đổi mức** nếu cần mức sửa.
- **Cách kết nối:** ba bước ở cuối trang (mở Customize, Connectors, Add custom connector trong Claude; dán địa chỉ máy chủ bằng nút **Sao chép**; bấm Connect và đăng nhập bằng tài khoản được cấp). Đơn vị không cần ID client hay bí mật.
- **Nhật ký** 100 dòng gần nhất: ai gọi công cụ nào, kết quả, thời gian, đổi mức, và mỗi lần lưu bản nháp kèm mã thủ tục; không lưu câu hỏi, tham số hay nội dung bản nháp.

MCP tắt theo mặc định; trang ẩn khi chưa bật. Bật, cấu hình và các điều chưa kiểm: [mcp-ket-noi.md](mcp-ket-noi.md).

## 5. Xưởng

Bạn mở được **Xưởng** (`/thiet-ke`) nhưng chỉ xem: các tuyến ghi dành cho Chuyên viên. Khi Chuyên viên bấm **Trình duyệt**, bản thảo thủ tục hoặc quy tắc xuất hiện ở Chờ duyệt.

## Khi gặp sự cố

- **Nút Duyệt bị thay bằng một dòng giải thích:** tài khoản của bạn cũng là người lưu cuối cùng của bản thảo đó, tức là tài khoản đang mang cả hai vai. Dùng một tài khoản Lãnh đạo khác để duyệt.
- **Duyệt báo bản thảo đã đổi:** Chuyên viên vừa lưu lại sau khi bạn mở. Mở lại danh sách và đọc bản mới.
- **Duyệt báo lỗi kèm danh sách:** máy kiểm tìm thấy đoạn trích không nguyên văn, con số không có trong nguồn, hoặc luật hết hiệu lực. Trả về kèm lý do, chưa duyệt.
- **«Hệ thống đang bận»:** hàng đợi mô hình đầy. Duyệt không cần mô hình, nhưng bước cập nhật chỉ mục sau đó có thể chậm.
- **Trang báo thiếu vai:** tài khoản chưa có `lanh-dao-so`.
