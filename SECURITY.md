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
# Chính sách bảo mật

## Báo lỗ hổng

Không đăng lỗ hổng bảo mật trong Issues hay Pull request công khai. Hãy báo riêng tư qua tính năng **Private vulnerability reporting** của GitHub: tab **Security** của kho mã, nút **Report a vulnerability** (https://github.com/ttadev24/VNeGov/security/advisories/new).

Nên gửi kèm: thành phần bị ảnh hưởng (BFF, cổng APISIX, SQL, trang kiểm chứng...), các bước tái hiện, mức ảnh hưởng và phiên bản/commit đã thử.

## Phạm vi

Dự án là bản thử nghiệm (PoC) cho cuộc thi OLP Phần mềm Nguồn mở 2026, chạy trong mạng LAN; chỉ nhánh `main` được hỗ trợ. Mật khẩu mẫu sinh bởi `scripts/init-env.sh` và tài khoản thử trong realm chỉ dùng cho demo, không phải lỗ hổng.

## Những gì hệ thống bảo đảm

Các điều dưới đây là ranh giới bảo mật của luồng hiện tại. Một lỗi làm vỡ chúng đáng báo theo mục "Báo lỗ hổng".

- **Ảnh giấy tờ không được lưu.** Ảnh hoặc PDF người dân tải lên (`POST /public/papers/read`), văn bản OCR và mọi giá trị đọc từ đó chỉ nằm trong bộ nhớ suốt một lượt gọi và trong `sessionStorage` của trình duyệt. Không có gì của giấy được ghi xuống cơ sở dữ liệu, SeaweedFS, đĩa, nhật ký (nhật ký chỉ ghi loại giấy, số trường và thời gian xử lý) hay chỉ mục RAG. Một lượt đọc chỉ ghi đúng một dòng `api.usage_events` gồm loại sự kiện (`doc-giay`) và mã thủ tục, không có phường và không có gì lấy từ giấy. Với PDF, bản xem trước từng trang là ảnh JPEG nhỏ gửi kèm phản hồi và cũng chỉ nằm trong bộ nhớ. Dịch vụ `ocr` chỉ nghe trong mạng Docker, chạy với hệ tệp chỉ đọc.
- **Phiếu chuẩn bị không chứa dữ liệu cá nhân.** Bản lưu ở máy chủ (`PCB-XXXX-XX`) chỉ có mã thủ tục, mã phường, các sự kiện hoàn cảnh, danh sách giấy đã xác nhận (loại giấy, nhãn nguồn như «ảnh 1»), các giấy người dân tự đánh dấu «đã có» (`ticked`, chỉ là khoá dòng), các cảnh báo cần xem lại (`issues`, chỉ gồm loại cảnh báo, mã trường và loại giấy, không có giá trị) và thời điểm cập nhật cuối (`updated_at`); không có họ tên, số giấy tờ hay giá trị đọc từ ảnh. Phiếu bị xoá `CHECKLIST_TTL_DAYS` ngày sau lần cập nhật cuối. Giá trị đọc từ giấy đi trong thân `POST` và `PATCH` (`papers`) chỉ để máy chủ kiểm tra trong bộ nhớ rồi bỏ, không bao giờ được lưu. Tờ khai điền sẵn sinh tại chỗ từ giá trị trình duyệt gửi lên, trả ngay và không lưu hay ghi nhật ký.
- **Địa chỉ email gửi phiếu không được lưu.** Khi người dân nhờ gửi phiếu vào email, địa chỉ chỉ dùng cho đúng một thư rồi bỏ: không vào cơ sở dữ liệu, nhật ký (chỉ ghi gửi được hay không, lớp lỗi và mã lỗi của máy chủ SMTP) hay `usage_events` (chỉ ghi kiểu `gui-phieu-email` và mã thủ tục). Thư là mẫu cố định, không chứa giá trị đọc từ giấy. Bản sao thư nằm ở máy chủ SMTP do đơn vị triển khai chọn và ở hộp thư người nhận; ngoài tầm của VNeGov. Không có `SMTP_HOST` hoặc không có người gửi (`MAIL_FROM`, `SMTP_USER`) thì tính năng tắt. Cổng khác `25` bắt buộc STARTTLS.
- **Mã khó đoán, tuyến công khai bị giới hạn.** Mã phiếu và mã theo dõi (`HD-XXXX-XXXX`) sinh bằng `crypto.randomBytes`. Các tuyến `/public/*` có giới hạn tần suất theo địa chỉ (`GET /public/questions/:mã` 120 lần mỗi phút, vì trang theo dõi đọc lại mỗi 5 giây; tuyến chỉ đọc và không lưu bộ nhớ đệm). Một câu hỏi nhận tối đa 30 tin của người dân (trừ câu trả lời cho câu Sở đang hỏi, mỗi lần hỏi do chuyên viên mở), và phần gửi cho mô hình AI khi cán bộ nhờ AI soạn nháp hay gợi ý câu hỏi gọn trong khoảng 8000 ký tự, nên người có mã không đẩy được chi phí mô hình lên không giới hạn. Đặt `TRUST_PROXY` khi chạy sau reverse proxy để giới hạn tính đúng người.
- **Câu hỏi gửi cho Sở và cuộc trao đổi có thể chứa thông tin cá nhân** mà người dân tự gõ. Hệ thống không hỏi và không lưu họ tên hay số điện thoại của người hỏi; mọi ô người dân viết cho Sở nhắc không ghi số căn cước, số giấy tờ hay số điện thoại; mục tri thức chỉ giữ câu hỏi chuyên viên đã viết lại ở dạng chung và câu trả lời đã duyệt, không bao giờ chứa tin trao đổi. Tin trao đổi (`api.question_messages`) bị xoá `QUESTION_MESSAGES_TTL_DAYS` ngày (mặc định 30) sau khi câu hỏi đóng, bởi việc dọn chạy mỗi giờ; dòng câu hỏi, câu trả lời và mục tri thức giữ nguyên.
- **Địa chỉ email báo tin về câu hỏi là chỗ duy nhất hệ thống giữ một địa chỉ email** ([ADR 0033](docs/adr/0033-chang-lam-ro-trong-flowable.md)). Người dân có thể để lại địa chỉ khi gửi câu hỏi hoặc trên trang theo dõi; nó nằm ở cột `notify_email` của `api.questions` và chỉ ở đó: không vào nhật ký, `usage_events`, kết quả trả cho cán bộ (cán bộ chỉ thấy có hay không), mục tri thức hay kết quả công khai (chỉ `hasEmail` đúng hoặc sai). Địa chỉ bị xoá khi người dân bấm «Ngừng nhận email», hoặc ngay sau thư cuối khi câu hỏi được trả lời hay bị đóng; thư cuối không gửi được thì địa chỉ bị xoá muộn nhất 24 giờ sau khi câu hỏi đóng. Ai có mã theo dõi thì đặt hoặc đổi được địa chỉ (5 lần mỗi giờ mỗi IP, 3 lần đổi cho một câu hỏi), như ai có mã thì đọc được câu hỏi. Gửi câu hỏi kèm địa chỉ cũng chỉ được 5 câu mỗi giờ mỗi IP, nên một nơi không dùng hết hạn mức `MAIL_DAILY_MAX` để gửi thư tới địa chỉ tuỳ ý. Thư là mẫu cố định, không bao giờ chứa câu hỏi của người dân, tin người dân viết, giá trị đọc từ giấy tờ hay nội dung câu trả lời; chỉ thư «Sở hỏi thêm» có nguyên văn câu hỏi của Sở và các lựa chọn, và thư đóng có lý do cán bộ ghi. Bản sao thư nằm ở máy chủ SMTP do đơn vị triển khai chọn và ở hộp thư người nhận, ngoài tầm của VNeGov. Không có SMTP thì trường `email` bị bỏ qua, không lưu, và trang không có chữ nào về email.
- **Bốn mắt.** Người duyệt một câu trả lời, quy tắc, thông tin thủ tục hoặc bản sửa tri thức phải khác người soạn. Máy chủ trả 409, và cơ sở dữ liệu chặn bằng ràng buộc `CHECK` và hàm duyệt nên một lỗi ở BFF không vượt qua được. Giới hạn: người soạn là tài khoản lưu cuối cùng, nên không được cấp cả hai vai `chuyen-vien-so` và `lanh-dao-so` cho một tài khoản ([ADR 0027](docs/adr/0027-vong-tra-loi-flowable.md)).
- **Sổ duyệt chỉ thêm.** Mọi lần duyệt ghi một dòng vào `api.approval_events`, nối bằng chuỗi băm SHA-256 và có trigger chặn UPDATE, DELETE. Lãnh đạo Sở đối soát bằng nút «Đối soát» ở trang Điều hành. Chuỗi băm phát hiện sửa dữ liệu nhưng không ngăn quản trị viên cơ sở dữ liệu dựng lại cả chuỗi, và không phát hiện việc cắt phần đuôi ([ADR 0007](docs/adr/0007-so-ghi-postgresql.md), [ADR 0028](docs/adr/0028-tri-thuc-json-ld.md)).
- **Hai vai của Sở và vai MCP tách bạch.** Quyền theo tuyến nằm ở ba cổng `staffAny`, `cvOnly`, `ldOnly`; test `routes/roles.test.js` liệt kê các tuyến của Xưởng và của MCP với cổng của chúng. Tài khoản MCP chỉ gọi `/mcp`: chín công cụ đọc không trả dữ liệu liên hệ của người dân, và ở mức «Đọc + sửa thủ tục» hai công cụ chỉ lưu bản nháp thủ tục đã có rồi gửi vào Chờ duyệt, không có đường duyệt hay công bố; BFF đọc lại mức của tài khoản ở Keycloak ở mỗi lệnh ghi. Lãnh đạo Sở đổi mức và thu hồi được trong vài giây ([ADR 0021](docs/adr/0021-mcp-cam-rut.md), [ADR 0045](docs/adr/0045-mcp-can-bo-hai-muc-quyen.md)).
- **Bí mật.** Bí mật của ứng dụng nằm ở OpenBao `kv/app`; khoá mở két và AppRole secret nằm trong `.env`, nên ai đọc được `.env` mở được két ([ADR 0014](docs/adr/0014-openbao.md)). Không commit `.env`.
