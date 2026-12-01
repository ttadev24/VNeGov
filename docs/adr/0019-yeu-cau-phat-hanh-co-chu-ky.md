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
# ADR 0019: Yêu cầu phát hành có chữ ký của instance tới Nguồn quốc gia

Trạng thái: Đã thay bởi [ADR 0025](0025-luong-moi.md). Lý do: không còn Nguồn quốc gia mô phỏng để gửi yêu cầu phát hành, và cập nhật luật nay là bản thảo trong Xưởng đi qua Lãnh đạo Sở duyệt.

## Bối cảnh

M07 cho người ở Bộ duyệt một bản cập nhật luật rồi phát hành nó ở lớp quốc gia, để các tỉnh thấy gói mới và nâng cấp từ ngày luật có hiệu lực. Gói quốc gia do Nguồn quốc gia dựng và ký bằng khoá quốc gia mà instance không giữ (xem [ADR 0013](0013-goi-thu-tuc-mo.md)), nên instance chỉ có thể **xin** Nguồn quốc gia dựng một bản mới. Đó là lần đầu Nguồn quốc gia nhận một lệnh ghi từ bên ngoài; trước đó nó chỉ phục vụ danh mục và gói đọc. Yêu cầu phải cho Nguồn quốc gia biết ai yêu cầu, rằng nội dung không bị sửa dọc đường, và không cho người lạ trên mạng liên thông dựng gói quốc gia.

Thiết kế đầy đủ: [docs/design/2026-11-10-luat-theo-thoi-gian-design.md](../design/2026-11-10-luat-theo-thoi-gian-design.md), quyết định D11 và D12.

## Quyết định

- **Instance ký từng yêu cầu bằng khoá của chính nó.** Instance đã có khoá ký và chuỗi chứng thư do CA gốc của Nguồn quốc gia cấp, dùng cho gói tỉnh (ADR 0013, 0014). Yêu cầu là thân JSON `{code, version, effectiveFrom, overrides, request: {nonce, at, approvedBy}}` gửi tới `POST /releases`; chữ ký nằm ở tiêu đề `X-Signature` và chuỗi chứng thư PEM ở `X-Chain` (cả hai base64), ký trên đúng các byte của thân.
- **Nguồn quốc gia kiểm trước khi làm bất cứ việc gì**: chuỗi chứng thư dẫn tới gốc của chính nó và chữ ký đúng; chứng thư chưa bị thu hồi (trạng thái `unknown` cũng bị từ chối); định danh nhà phát hành lấy từ URI trong chứng thư (`urn:vnegov:nha-phat-hanh:<id>`, không dùng CN vì CN tuỳ ý) có trong `app/data/national/publishers.json`; `request.at` lệch không quá 5 phút; `request.nonce` chưa dùng.
- **Rồi kiểm nội dung**: `version` lớn hơn bản mới nhất của mã; `effectiveFrom` không sớm hơn ngày hiệu lực của luật mới; `overrides` chỉ gồm `legislation`, `x:processingTimeNote` và `offers.description`, nên người gọi không đặt được nhà phát hành, lớp, ref, băm hay ngày; mọi đoạn trích là đoạn con nguyên văn của điều luật trong kho luật của Nguồn quốc gia; mọi luật được trích còn hiệu lực vào `effectiveFrom`; quy tắc số liệu của lời ghi chú đạt. Mọi kiểm tra này chạy lại ở Nguồn quốc gia, không tin việc kiểm đã làm ở instance.
- Hợp lệ thì Nguồn quốc gia dựng gói, **ký bằng khoá quốc gia của nó** và đưa vào danh mục. Yêu cầu bị từ chối trả mã HTTP cụ thể (400, 401, 403, 404, 409, 413, 415, 422, 429, 503) với một câu cố định, không lộ CN hay lỗi nội bộ. Không có kho thu hồi (`crl`) thì mọi yêu cầu bị từ chối 503 (đóng khi lỗi).
- Chữ ký chỉ chứng minh yêu cầu đến từ một instance trong danh sách; nó **không** nói người bấm là ai hay có thẩm quyền pháp lý. Người duyệt (`approvedBy`) do instance tự khai; việc giới hạn vai Bộ (`designer-bo`) là ở BFF của instance (`boOnly`).

## Hệ quả

- Không có bí mật dùng chung: không token quản trị nào để lộ hay xoay. Instance bị thu hồi chứng thư thì mất quyền phát hành ngay khi CRL cập nhật, không cần đổi cấu hình Nguồn quốc gia.
- Không thêm phụ thuộc, biến môi trường, cổng hay đổi compose. `POST /releases` luôn có mặt nhưng chỉ nhận yêu cầu có chữ ký hợp lệ.
- `publishers.json` là tệp dữ liệu trong ảnh. Instance nào có tên trong đó phát hành được **mọi** thủ tục quốc gia; đây là giả định mô phỏng, một hệ thống thật sẽ cần quyền theo thủ tục hoặc theo Bộ. Thêm instance cần build lại ảnh Nguồn quốc gia.
- Bản phát hành thêm lúc chạy nằm trong bộ nhớ của Nguồn quốc gia và mất khi nó khởi động lại (đường tắt có chủ ý, ghi bằng `shortcut:` trong `nationalSource.js`). Ghi ra đĩa là việc phải làm trước khi dùng thật.
- `nonce` nhớ 10 phút trong bộ nhớ, đủ vì `at` chỉ lệch tối đa 5 phút. Danh mục đã ký trong cùng ngày theo giờ Việt Nam có thể bị phát lại tới nửa đêm (cơ chế M02, không đổi).
- Cùng một nội dung gửi lại (mất phản hồi) được nhận như thành công thay vì tạo hai bản; nội dung khác với cùng phiên bản bị 409.
- Chưa kiểm sống việc Nguồn quốc gia truy cập được CRL của các instance trong stack `quoc-gia` cùng `hcm`; không truy cập được thì yêu cầu bị từ chối (đóng khi lỗi).

## Phương án đã cân nhắc

- **Token quản trị dùng chung** (một biến trong `.env` của cả hai phía): đơn giản nhất, nhưng thêm một biến môi trường và một bí mật chia sẻ cho mọi instance; ai đọc được `.env` của một tỉnh phát hành được thay mọi tỉnh, không phân biệt được ai gửi, không thu hồi riêng từng instance, và không bảo đảm nội dung không bị sửa. M07 cũng không được sửa compose, mà compose liệt kê biến môi trường tường minh.
- **Chuyển tệp bằng tay**: Bộ tải bản đã duyệt về, chuyển cho người vận hành Nguồn quốc gia chép vào `app/data/national/`. Không cần mã mới, nhưng không có lưu vết ai yêu cầu, không kiểm tự động, đứt luồng trình diễn «duyệt rồi tỉnh thấy bản mới», và phải build lại ảnh mỗi lần.
- **Không có API ghi, chỉ bản dựng sẵn**: Nguồn quốc gia chỉ đọc `releases.json` lúc khởi động như trước. An toàn nhất, nhưng bản cập nhật luật chỉ là bản nháp, không phát hành được nên tiêu chí «Bộ phát hành, tỉnh nâng cấp từ ngày hiệu lực» không đạt.
- **mTLS giữa instance và Nguồn quốc gia**: dùng cùng cây chứng thư nhưng cần cấu hình TLS ở lớp mạng và proxy, ngoài phạm vi M07; chữ ký trên thân còn gắn yêu cầu với nội dung, điều mTLS không làm.
