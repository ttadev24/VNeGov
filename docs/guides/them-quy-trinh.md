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

Cần có: hệ thống đang chạy (`docker compose up -d`, xem [README](../../README.md)) và tài khoản có vai trò `designer` (tài khoản thử `quantri`, mật khẩu `DEMO_USER_PASSWORD` trong `.env`).

## Bước 1. Mở trình thiết kế

Mở http://localhost:8000, **Đăng nhập** bằng `quantri`, chọn tab **Thiết kế thủ tục**, bấm **Thêm thủ tục mới**.

## Bước 2. Thông tin chung

| Ô | Ví dụ | Ghi chú |
|---|---|---|
| Mã thủ tục | mã trên Cổng Dịch vụ công quốc gia | chữ thường, số, dấu chấm, gạch ngang, 3–40 ký tự; không trùng thủ tục đã có. Luồng Flowable có khóa `svc-<mã>` |
| Tên thủ tục | Chứng thực chữ ký trong giấy tờ, văn bản | 5–200 ký tự |
| Lĩnh vực | Chứng thực | |
| Lệ phí (đồng) | `10000` | số nguyên không âm |
| Mô tả lệ phí, kèm căn cứ | 10.000 đồng/trường hợp (Thông tư 226/2016/TT-BTC, Điều 4 khoản 2) | trợ lý đọc ô này; con số phải có trong một Điều được chọn ở bước 5 |
| Thời hạn giải quyết (ISO 8601) | `P1D` | `P1D` = 1 ngày làm việc, `P3D` = 3 ngày |
| Ghi chú thời hạn | Trong ngày tiếp nhận; tiếp nhận sau 15 giờ thì trả trong ngày làm việc tiếp theo (NĐ 23/2015, Điều 7) | chỉ nêu điều mà Điều được trích nói |

**Nơi nộp hồ sơ:** "Phường/xã nơi cư trú" (`noi-cu-tru`: hồ sơ vào hàng việc của phường nơi người nộp cư trú) hoặc "Bất kỳ phường/xã nào" (`bat-ky`: người dân chọn phường). Chứng thực chữ ký không phụ thuộc nơi cư trú (NĐ 23/2015 Điều 5 khoản 5), nên chọn `bat-ky`.

## Bước 3. Giấy tờ phải nộp

Bấm **Thêm giấy tờ** cho từng giấy, đánh dấu **Bắt buộc** khi cần; kéo để đổi thứ tự. Phải có ít nhất một giấy tờ bắt buộc. Ví dụ: "Bản chính hoặc bản sao có chứng thực giấy tờ tùy thân còn giá trị sử dụng"; "Giấy tờ, văn bản mà mình sẽ ký".

Danh sách này lấy từ trang thủ tục trên Cổng Dịch vụ công quốc gia. Trợ lý trích chính thủ tục này khi nói về giấy tờ; nếu muốn trích điều luật quy định giấy tờ, Điều đó phải có trong kho (`app/data/laws/`, xem [app/data/README.md](../../app/data/README.md)).

## Bước 4. Thông tin người dân khai

Bấm **Thêm trường** cho từng ô của tờ khai, kéo để đổi thứ tự:

| Ô | Ý nghĩa |
|---|---|
| Nhãn trường | Chữ hiện trên biểu mẫu, ví dụ "Họ và tên người yêu cầu" |
| Mã trường | Tên biến trong quy trình, bắt đầu bằng chữ cái, 2–31 ký tự chữ, số hoặc `_`, ví dụ `requester_name`. Không dùng mã hệ thống (báo lỗi nếu trùng) |
| Kiểu | Văn bản, Số, Ngày, Lựa chọn (mỗi dòng một lựa chọn, 2–20), Tệp đính kèm |
| Bắt buộc | Kiểm tra ở cả giao diện lẫn BFF |

Ô **"Cấp giấy có mã QR"** thêm hai trường bắt buộc họ tên và ngày sinh người được cấp, và nhập số tháng giấy có giá trị (1–120). Chỉ bật khi kết quả của thủ tục là một giấy cấp ra (như xác nhận tình trạng hôn nhân); không bật cho chứng thực.

## Đọc từ tài liệu

Bước này không bắt buộc. Nếu đã có sẵn văn bản quy trình xử lý hoặc mẫu tờ khai (PDF có lớp chữ, hoặc Word `.docx`, tối đa 10 MB và 50 trang), có thể để AI đọc ra các bước của luồng xử lý hoặc các trường của tờ khai thay vì nhập tay ở Bước 4 và mục **Luồng xử lý**. AI chỉ đề xuất: không mục nào vào bản nháp cho tới khi bạn đối chiếu với chữ gốc và xác nhận.

1. **Chọn tệp.** Ở mục **Luồng xử lý** (cho quy trình) hoặc **Thông tin người dân khai** (cho tờ khai) bấm **Đọc từ tài liệu**. Kéo tệp vào khung hoặc bấm **Chọn tệp**. Chưa có tài liệu thì dùng liên kết **Tải tài liệu mẫu** (quy trình hoặc tờ khai khai sinh) để thử.
2. **Kiểm loại tài liệu.** Ô **Tài liệu là** (Quy trình hoặc Tờ khai) được đoán theo tên tệp; đổi lại cho đúng nếu cần. Quy trình đọc ở đây chỉ áp dụng được vào luồng xử lý, tờ khai chỉ vào tờ khai. Bấm **Đọc quy trình** (hoặc **Đọc tờ khai**).
3. **Chờ đọc.** Chữ của tài liệu hiện ngay bên trái theo trang; các thẻ AI đọc hiện bên phải từng cái một khi mô hình sinh ra, thường sau khoảng một giây ở thẻ đầu và vài giây cho cả văn bản trên máy có GPU. Khi trợ lý đang trả lời người dân, thẻ đầu có thể chậm thêm vài giây. Trên điện thoại, hai bên là hai tab **Văn bản** và **Kết quả**.
4. **Đối chiếu từng thẻ.** Chọn một thẻ thì đoạn gốc của nó sáng lên bên trái. Mỗi thẻ cho biết đoạn trích có khớp nguyên văn, được ghép từ nhiều dòng hay không thấy trong văn bản, và các cờ cần xem (ví dụ văn bản ghi 3,75 giờ mà bước chỉ nhận bội của 0,5, hay hai trường trùng nhãn trong tờ khai hai cột). Cờ có nút **Dùng giá trị đề xuất** thì bấm để nhận giá trị gợi ý.
5. **Xác nhận, sửa hoặc bỏ.** **Xác nhận** nếu thẻ đúng; **Sửa** để chỉnh tên, vai, số giờ, kiểu hay lựa chọn rồi **Lưu** (hoặc **Huỷ**); **Bỏ** nếu thẻ không thuộc thủ tục (**Hoàn tác** để lấy lại). Thẻ có cờ chỉ xác nhận được bằng nút của chính nó; nút **Xác nhận các mục khớp và không có cờ** chỉ xác nhận hàng loạt những thẻ chưa quyết định, không có cờ và có đoạn trích trong văn bản. Với tờ khai ghi hai người (như đăng ký kết hôn) hãy sửa nhãn các trường trùng để ghi rõ của ai, ví dụ "Dân tộc (Bên nữ)" và "Dân tộc (Bên nam)". Với thủ tục cấp giấy, ô **Trường này là** trên thẻ chọn trường nào là họ tên hoặc ngày sinh người được cấp giấy.
6. **Xem luật.** Dưới các thẻ luồng, danh sách luật báo bước đầu phải là Một cửa, có bước Công chức trước bước ký, bước ký là Lãnh đạo, sau bước ký chỉ còn Một cửa, từ 3 đến 12 bước và tổng giờ so với thời hạn của Bước 2. Luật chưa đạt thì nút **Áp dụng** chưa bật.
7. **Áp dụng.** Khi mọi mục đã xác nhận, bấm **Áp dụng N bước vào bản nháp** (hoặc **Áp dụng N trường vào bản nháp**). Luồng đọc được **thay** luồng hiện có (màn hình ghi "Thay luồng hiện có (N bước)"); trường tờ khai được **gộp** vào tờ khai hiện có, không xoá trường đã nhập tay. Máy chủ kiểm lại các luật một lần nữa trước khi nhận.
8. **Lưu.** Thủ tục đã có thì bản nháp được lưu ngay; thủ tục mới thì bấm **Lưu nháp** (màn hình nhắc "Bấm Lưu nháp để lưu thủ tục"). Dưới luồng hoặc tờ khai hiện dòng "Luồng do AI đọc từ «tệp», đã xác nhận bởi … lúc …", và mục **Lịch sử đọc tài liệu** liệt kê các lần đọc và người áp dụng. Sau đó tiếp tục Bước 5 trở đi như thường.

Bằng bàn phím: mũi tên lên, xuống chuyển thẻ; Tab vào các nút của thẻ; Enter xác nhận; E (hoặc F2) sửa; Esc huỷ sửa; Delete bỏ thẻ.

Nếu AI báo lỗi, màn hình ghi lý do và cách xử lý: PDF là ảnh chụp hoặc bản quét thì dùng bản có thể chọn chữ hoặc tệp Word (hệ thống không có OCR); PDF có mật khẩu thì gỡ mật khẩu rồi tải lại; tài liệu quá dài hoặc quá nhiều trang thì tách phần quy trình hoặc tờ khai ra tệp riêng; máy AI không chạy thì thử lại sau, chữ gốc vẫn còn ở bên trái. Mô hình có thể bỏ sót một trường mà không để lại thẻ nào để gắn cờ, nên đọc lướt lại văn bản gốc sau khi xác nhận hết.

## Bước 5. Căn cứ pháp lý

Ở ô **Tìm Điều luật** gõ số văn bản, số Điều hoặc tiêu đề (ví dụ `23/2015`, `226/2016`), bấm **Tìm**, chọn các Điều cần. Ví dụ: NĐ 23/2015 Điều 5 (thẩm quyền, không phụ thuộc nơi cư trú), Điều 7 (thời hạn), TT 226/2016 Điều 4 (mức phí). Chỉ chọn được Điều đã có trong kho; mọi lệ phí, thời hạn ghi ở bước 2 phải có nguyên văn trong một Điều đã chọn, nếu không trợ lý sẽ chuyển câu hỏi cho cán bộ thay vì trả lời.

## Bước 6. Lưu nháp, xuất bản

- **Lưu nháp** giữ bản đang sửa; nếu thủ tục đã xuất bản, bản đang chạy vẫn giữ nguyên cho đến lần xuất bản sau.
- **Xuất bản** (xác nhận thêm một lần): BFF kiểm tra rào chắn và trả danh sách lỗi nếu thiếu giấy tờ bắt buộc, thiếu căn cứ, căn cứ không có trong kho, mã trường sai hoặc trùng, thời hạn không đúng ISO 8601, lệ phí không hợp lệ. Hợp lệ thì BFF triển khai luồng `svc-<mã>` lên Flowable, ghi thủ tục ở trạng thái "Đã xuất bản" và cập nhật chỉ mục của trợ lý. Nhấn Enter trong một ô không xuất bản.

## Bước 7. Kiểm tra

1. Tab **Thủ tục** (không cần đăng nhập): thủ tục mới có trong danh mục.
2. Mở `http://localhost:8000/id/service/<mã>`: trang dữ liệu liên kết của thủ tục, `legislation` trỏ tới từng Điều đã chọn. JSON-LD: `curl -H 'Accept: application/ld+json' http://localhost:8000/id/service/<mã>`.
3. Tab **Hỏi đáp**: hỏi "Chứng thực chữ ký mất phí bao nhiêu?". Câu trả lời trích thủ tục mới hoặc TT 226/2016 Điều 4, và có nút **Tạo hồ sơ** khi thủ tục được trích.
4. Đăng nhập `dan.an`, **Tạo hồ sơ**, chọn phường nộp (thủ tục `bat-ky`), gửi; đăng nhập ba vai của phường đó (`motcua.saigon`, `congchuc.saigon`, `lanhdao.saigon` cho Phường Sài Gòn) để đi hết luồng: hồ sơ hiện ở hàng việc của từng vai theo thứ tự các bước của luồng (mặc định tiếp nhận, thẩm định cùng ghi chú AI, ký), kèm đồng hồ hạn.

## Giới hạn

- Thủ tục mới nhận luồng mặc định ba bước (tiếp nhận, thẩm định, ký). Trình thiết kế hiện đủ các bước của luồng và chỉ sửa số giờ; khi lưu, luồng và nhánh xác minh được giữ nguyên. Luồng từ 3 đến 12 bước khai báo trong `x:flow` của tệp thủ tục, `buoc` của `luong.yaml` hoặc đọc từ một tài liệu (mục "Đọc từ tài liệu" ở trên); chưa thêm, xoá hay đổi thứ tự bước bằng tay được trên giao diện; luật hợp lệ của luồng ở README, mục Luồng từ 3 đến 12 bước. Bước song song hay nhiều nhánh phải sửa `toBpmn` trong `app/server/designer.js`, tức sửa mã ([ADR 0010](../adr/0010-thiet-ke-thu-tuc.md)).
- Thêm một văn bản hoặc Điều mới vào kho là thêm vào `app/data/laws/` (chép nguyên văn từ nguồn chính thức, ghi `sourceUrl` và `checkedAt`) rồi khởi động lại ứng dụng; trình thiết kế không nhập điều luật.
- Mỗi lần xuất bản nội dung khác tạo một phiên bản quy trình mới trong Flowable; hồ sơ đang chạy giữ phiên bản cũ.
