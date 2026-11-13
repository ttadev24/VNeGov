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
# Chính sách bảo mật

## Báo lỗ hổng

Không đăng lỗ hổng bảo mật trong Issues hay Pull request công khai. Hãy báo riêng tư qua tính năng **Private vulnerability reporting** của GitHub: tab **Security** của kho mã, nút **Report a vulnerability** (https://github.com/ttadev24/VNeGov/security/advisories/new).

Nên gửi kèm: thành phần bị ảnh hưởng (BFF, cổng APISIX, SQL, trang kiểm chứng...), các bước tái hiện, mức ảnh hưởng và phiên bản/commit đã thử.

## Phạm vi

Dự án là bản thử nghiệm (PoC) cho cuộc thi OLP Phần mềm Nguồn mở 2026, chạy trong mạng LAN; chỉ nhánh `main` được hỗ trợ. Mật khẩu mẫu sinh bởi `scripts/init-env.sh` và tài khoản thử trong realm chỉ dùng cho demo, không phải lỗ hổng.

## Những gì hệ thống bảo đảm

Các điều dưới đây là ranh giới bảo mật của luồng hiện tại. Một lỗi làm vỡ chúng đáng báo theo mục "Báo lỗ hổng".

- **Ảnh giấy tờ không được lưu.** Ảnh hoặc PDF người dân tải lên (`POST /public/papers/read`), văn bản OCR và mọi giá trị đọc từ đó chỉ nằm trong bộ nhớ suốt một lượt gọi và trong `sessionStorage` của trình duyệt. Không có gì của giấy được ghi xuống cơ sở dữ liệu, SeaweedFS, đĩa, nhật ký (nhật ký chỉ ghi loại giấy, số trường và thời gian xử lý) hay chỉ mục RAG. Một lượt đọc chỉ ghi đúng một dòng `api.usage_events` gồm loại sự kiện (`doc-giay`) và mã thủ tục, không có phường và không có gì lấy từ giấy. Với PDF, bản xem trước từng trang là ảnh JPEG nhỏ gửi kèm phản hồi và cũng chỉ nằm trong bộ nhớ. Dịch vụ `ocr` chỉ nghe trong mạng Docker, chạy với hệ tệp chỉ đọc.
- **Phiếu chuẩn bị không chứa dữ liệu cá nhân.** Bản lưu ở máy chủ (`PCB-XXXX-XX`) chỉ có mã thủ tục, mã phường, các sự kiện hoàn cảnh và danh sách giấy đã xác nhận (loại giấy, nhãn nguồn như «ảnh 1»); không có họ tên, số giấy tờ hay giá trị đọc từ ảnh. Phiếu bị xoá sau `CHECKLIST_TTL_DAYS` ngày. Tờ khai điền sẵn sinh tại chỗ từ giá trị trình duyệt gửi lên, trả ngay và không lưu hay ghi nhật ký.
- **Mã khó đoán, tuyến công khai bị giới hạn.** Mã phiếu và mã theo dõi (`HD-XXXX-XXXX`) sinh bằng `crypto.randomBytes`. Các tuyến `/public/*` có giới hạn tần suất theo địa chỉ; đặt `TRUST_PROXY` khi chạy sau reverse proxy để giới hạn tính đúng người.
- **Câu hỏi gửi cho Sở có thể chứa thông tin cá nhân** mà người dân tự gõ. Hệ thống không hỏi và không lưu họ tên, số điện thoại hay email của người hỏi; trang nhắc không ghi số giấy tờ; mục tri thức chỉ giữ câu hỏi chuyên viên đã viết lại ở dạng chung.
- **Bốn mắt.** Người duyệt một câu trả lời, quy tắc, thông tin thủ tục hoặc bản sửa tri thức phải khác người soạn. Máy chủ trả 409, và cơ sở dữ liệu chặn bằng ràng buộc `CHECK` và hàm duyệt nên một lỗi ở BFF không vượt qua được. Giới hạn: người soạn là tài khoản lưu cuối cùng, nên không được cấp cả hai vai `chuyen-vien-so` và `lanh-dao-so` cho một tài khoản ([ADR 0027](docs/adr/0027-vong-tra-loi-flowable.md)).
- **Sổ duyệt chỉ thêm.** Mọi lần duyệt ghi một dòng vào `api.approval_events`, nối bằng chuỗi băm SHA-256 và có trigger chặn UPDATE, DELETE. Lãnh đạo Sở đối soát bằng nút «Đối soát» ở trang Điều hành. Chuỗi băm phát hiện sửa dữ liệu nhưng không ngăn quản trị viên cơ sở dữ liệu dựng lại cả chuỗi, và không phát hiện việc cắt phần đuôi ([ADR 0007](docs/adr/0007-so-ghi-postgresql.md), [ADR 0028](docs/adr/0028-tri-thuc-json-ld.md)).
- **Hai vai của Sở và vai MCP tách bạch.** Quyền theo tuyến nằm ở ba cổng `staffAny`, `cvOnly`, `ldOnly`; test `routes/roles.test.js` liệt kê các tuyến của Xưởng và của MCP với cổng của chúng. Tài khoản MCP chỉ gọi `/mcp` (năm công cụ chỉ đọc, không trả dữ liệu cá nhân) và Lãnh đạo Sở thu hồi được trong vài giây ([ADR 0021](docs/adr/0021-mcp-cam-rut.md)).
- **Bí mật.** Bí mật của ứng dụng nằm ở OpenBao `kv/app`; khoá mở két và AppRole secret nằm trong `.env`, nên ai đọc được `.env` mở được két ([ADR 0014](docs/adr/0014-openbao.md)). Không commit `.env`.
