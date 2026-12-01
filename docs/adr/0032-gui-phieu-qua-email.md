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
# ADR 0032: Gửi phiếu chuẩn bị qua email bằng SMTP của đơn vị triển khai

Trạng thái: chấp nhận; một phần bị [ADR 0041](0041-tien-kiem-ho-so.md) sửa: với hồ sơ tiền kiểm đã lưu, địa chỉ được giữ ở cột `notify_email` đến khi hồ sơ hết hạn (hoặc theo thời hạn của câu hỏi khi người dân hỏi cán bộ), và thư có thể đính PDF chứa các ô tờ khai đã xác nhận. Phiếu thường vẫn theo ADR này. Thiết kế: [docs/design/2026-11-16-phieu-viec-can-lam-design.md](../design/2026-11-16-phieu-viec-can-lam-design.md), mục 6.6.

## Bối cảnh

Phiếu chuẩn bị lưu ở máy chủ và mở lại bằng mã `PCB-XXXX-XX` hoặc mã QR, nhưng nhiều người dân muốn có phiếu ngay trong hộp thư để mở lại ở nhà hoặc chuyển cho người thân. Thiết kế luồng mới (13/11/2026) chọn không gửi SMS hay email để báo có câu trả lời; gửi chính phiếu theo yêu cầu của người dân là việc khác. VNeGov không có tài khoản người dùng cho người dân, nên không có địa chỉ email nào sẵn để dùng, và dự án không được lưu thêm dữ liệu cá nhân chỉ vì tiện.

## Quyết định

**Thư viện `nodemailer` 10.6.0** (giấy phép MIT-0, không phụ thuộc gói nào khác; giấy phép và phụ thuộc kiểm bằng `npm view nodemailer@10.6.0 license dependencies`). Máy chủ BFF (`app/server/mail.js`) gửi thư qua SMTP; trình duyệt không bao giờ chạm tới thông tin SMTP.

**SMTP cấu hình bằng biến môi trường.** `SMTP_HOST`, `SMTP_PORT` (mặc định `587`; cổng `465` dùng TLS ngay từ đầu), `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (mặc định `SMTP_USER`). Mọi cổng khác `25` bắt buộc STARTTLS (`requireTLS`), để kẻ đứng giữa đường không gỡ được lớp mã hoá; cổng `25` chỉ nên dùng với máy chủ chuyển thư trong cùng mạng. `SMTP_HOST` trống, hoặc không có cả `MAIL_FROM` lẫn `SMTP_USER` (không có người gửi), là tắt: `GET`, `POST` và `PATCH` của phiếu trả `canEmail: false`, trang ẩn mọi chữ về email và `POST /public/checklists/:mã/email` trả 503. `SMTP_PASS` là bí mật như `ANTHROPIC_API_KEY`: không in, không ghi nhật ký. Bản cài sạch không có SMTP vẫn chạy đủ.

**Không lưu địa chỉ (phiếu thường; hồ sơ tiền kiểm xem ADR 0041).** Địa chỉ nằm trong bộ nhớ suốt một lần gọi: tuyến kiểm dạng (một địa chỉ, tối đa 254 ký tự, không khoảng trắng, dấu phẩy, dấu chấm phẩy, dấu ngoặc nhọn), dựng thư, gửi, rồi bỏ. Địa chỉ không vào cơ sở dữ liệu, `usage_events`, nhật ký của tuyến (chỉ ghi `sent`, lớp lỗi, mã lỗi và mã trả lời của máy chủ SMTP, không bao giờ thông điệp lỗi vì thông điệp của máy chủ SMTP có thể nhắc lại địa chỉ), cũng không vào thông báo lỗi trả cho trang. `usage_events` ghi kiểu `gui-phieu-email` cùng mã thủ tục.

**Mẫu thư cố định.** Thư là chữ thuần, dựng từ phiếu đang lưu: tên thủ tục, tiến độ, việc tiếp theo, từng giấy kèm trạng thái, lưu ý, cảnh báo, lệ phí, thời hạn, nơi nộp, đường dẫn mở lại, ngày hết hạn, và câu báo cho người nhận nhầm. Không có chữ nào do người gõ địa chỉ nhập, nên tuyến này không thành công cụ gửi thư tuỳ ý. Thư không chứa giá trị đọc từ giấy tờ (phiếu không lưu những giá trị đó).

**Ba giới hạn gửi.** Mỗi IP 5 lần một giờ (giới hạn theo phút vẫn để một IP gửi hàng nghìn thư một ngày, vượt xa `MAIL_DAILY_MAX`); mỗi phiếu 3 thư một ngày; cả hệ thống `MAIL_DAILY_MAX` thư một ngày (mặc định `200`). Hai bộ đếm sau nằm trong bộ nhớ, tính theo ngày giờ Việt Nam và về 0 khi máy chủ khởi động lại. Lượt gửi bị máy chủ SMTP từ chối được trả lại cho cả hai bộ đếm, để máy chủ thư hỏng không khoá phiếu và không ăn hết hạn mức của ngày. Quá giới hạn thì trả 429 với lời mời in phiếu hoặc lưu mã. Thư không đến được người nhận thì người dân vẫn có mã, mã QR và bản in.

## Hệ quả

- Một bên thứ ba giữ thư: máy chủ SMTP đơn vị chọn (và hộp thư của người nhận) có bản sao thư, trong đó có tên thủ tục và danh sách giấy cần chuẩn bị. Đơn vị triển khai tự chọn, tự cấu hình và chịu trách nhiệm về máy chủ SMTP đó, kể cả việc thư có đi qua nước ngoài hay không.
- Bộ đếm trong bộ nhớ chỉ đúng với một bản chạy của máy chủ BFF; chạy nhiều bản thì giới hạn nhân lên theo số bản. Bản thử hiện tại chạy một bản.
- Trang hiện lời "Địa chỉ chỉ dùng để gửi thư này, VNeGov không lưu lại" (với phiếu thường; trang hồ sơ tiền kiểm nói địa chỉ được giữ đến khi hồ sơ hết hạn) và dặn xem hộp thư rác sau khi gửi.
- Một lần gửi thật bằng tay trên máy demo cần tài khoản SMTP; kiểm thử tự động chỉ dùng transport JSON của `nodemailer`, không mở kết nối nào.

## Phương án đã bỏ

- **Liên kết `mailto:`**: không cần máy chủ thư nhưng đẩy việc sang ứng dụng thư của người dân (nhiều người không cấu hình), và thư do trình duyệt dựng chứ không theo mẫu cố định của máy chủ.
- **Container nhận thư thử trong `docker compose`** (loại MailHog, Mailpit): chỉ giữ thư lại trên máy chủ chứ không giao tới người dân, và thêm một ảnh Docker vào mọi bản cài chỉ để thử. Kiểm thử dùng transport JSON của `nodemailer`.
