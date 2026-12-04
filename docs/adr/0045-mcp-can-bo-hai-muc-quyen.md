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
# ADR 0045: MCP cho cán bộ Sở, hai mức quyền và công cụ ghi qua bản nháp

Trạng thái: chấp nhận. Thay một phần [ADR 0021](0021-mcp-cam-rut.md): phần «AI ngoài chỉ đọc, không công cụ ghi» và «DCR tắt mặc định». Các phần còn lại của ADR 0021 (FastMCP, kiểm token ở mỗi lệnh, thu hồi trong vài giây, bật tắt bằng `compose.mcp.yml`) giữ nguyên.

## Bối cảnh

ADR 0021 dựng cổng MCP cho AI của đơn vị ngoài với năm công cụ đọc dữ liệu công khai. Người dùng thật của nó là cán bộ Sở: họ cắm Claude của mình vào VNeGov để hỏi tình hình điều hành, hàng việc, danh sách chờ duyệt, đọc thủ tục đầy đủ và sửa thủ tục. Ba chuyện không đổi: một thay đổi do AI soạn không tới tay người dân khi chưa có Lãnh đạo Sở duyệt; tài khoản MCP không mở được trang web của Sở và không gọi được `/api/*` của cán bộ; thu hồi vẫn có hiệu lực trong vài giây.

Kết nối cũng quá khó: hộp thoại «Add custom connector» của Claude chỉ còn ô địa chỉ máy chủ, nên người dùng không nhập được ID client `mcp-claude` và bí mật `MCP_CONNECTOR_SECRET` như hướng dẫn cũ.

## Quyết định

- **Hai mức quyền, mỗi mức là một nhóm Keycloak.** «Chỉ đọc» là nhóm và vai `mcp-khach` (giữ tên để tài khoản đã cấp không đổi). «Đọc + sửa thủ tục» là cả hai nhóm `mcp-khach` và `mcp-sua-thu-tuc`. Vai `mcp-khach` vẫn là điều kiện để có scope `mcp`. `scripts/upgrade-mcp.sh` tạo vai, nhóm và scope-mapping của vai mới, chạy lại được nhiều lần. Dịch vụ `mcp` đọc vai từ kết quả introspection, nên hạ mức có hiệu lực trong `MCP_INTROSPECT_TTL_SECONDS` (5 giây) như thu hồi.
- **Lãnh đạo Sở chọn mức khi cấp và đổi được sau đó.** `POST /api/mcp/access` nhận `level` (`doc` hoặc `sua`, mặc định `doc`); `POST /api/mcp/access/:id/level` đổi mức (chỉ vai `lanh-dao-so`); `GET /api/mcp/access` trả `level`. Thu hồi bỏ tài khoản khỏi cả hai nhóm; cấp lại đưa về «Chỉ đọc», Lãnh đạo nâng mức lại nếu cần. Đổi mức ghi một dòng nhật ký (migration `041_mcp_levels.sql`: loại sự kiện `level` và `draft`, cột `ref`).
- **Sáu công cụ mới, năm công cụ cũ giữ nguyên tên, tham số và kết quả.** Đọc, cho cả hai mức, `readOnlyHint`: `xem_dieu_hanh` (số liệu của trang Điều hành và luật sắp đổi hiệu lực), `xem_hang_viec` (số câu theo trạng thái và danh sách ngắn), `xem_cho_duyet` (bản thảo và số câu chờ duyệt), `xem_thu_tuc_day_du` (bản đang dùng và bản nháp). Ghi, chỉ mức sửa, `readOnlyHint: false` và `destructiveHint: false`: `soan_thu_tuc` (lưu bản nháp), `gui_duyet_thu_tuc` (gửi vào Chờ duyệt). `tools/list` liệt kê đủ cho cả hai mức; công cụ ghi của tài khoản chỉ đọc trả «Tài khoản này chỉ được đọc.». Không có công cụ duyệt, trả lại, công bố hay xoá, và không sửa quy tắc, quy trình hay mục tri thức.
- **Công cụ mới gọi BFF qua `/internal/mcp/{dashboard,queue,approvals,services/:code,services/:code/submit}`** (`app/server/routes/mcpStaff.js`), cùng cách bảo vệ như `/internal/mcp/ask`: chỉ token dịch vụ `azp = vnegov-mcp`. Tuyến ghi không tin một mình dịch vụ `mcp`: BFF đọc lại mức của tài khoản ở Keycloak (client `vnegov-guest`) ở mỗi lệnh, nên hạ mức hay thu hồi có hiệu lực ngay với việc ghi. Tuyến ghi gọi đúng hàm của Xưởng (`serviceDraftErrors`, `storeDraft`, `submitBundle`), không có logic kiểm thủ tục thứ hai.
- **Chỉ ghi bản nháp, đứng tên tài khoản MCP.** Bản nháp ghi `mcp.<email>` làm người soạn (cột `services.draft_by`, migration `042_service_draft_by.sql`, tách khỏi `updated_by` là người duyệt gần nhất). Quy tắc «người duyệt phải khác người soạn» giữ nguyên, nên Lãnh đạo Sở duyệt được, trừ người có email trùng tên tài khoản MCP đã soạn bản nháp đó: người ấy cấp quyền cho chính mình rồi soạn qua Claude vẫn là một người, nên BFF từ chối duyệt (409, «Người duyệt phải khác người soạn»). Công cụ ghi từ chối khi: mã chưa có thủ tục («Chưa có thủ tục mã này. Tạo thủ tục mới ở Xưởng.»); thủ tục đang có bản nháp do người khác lưu (kể cả tài khoản MCP khác); `gui_duyet_thu_tuc` mà bản nháp không phải của tài khoản này, hoặc thủ tục còn bản thảo quy tắc, quy trình hay tri thức đang mở, vì `submitBundle` sẽ gửi cả các phần đó. Công cụ không nhận ngày hiệu lực. Thân `thu_tuc` tối đa 60 KB (APISIX cắt thân `/mcp` ở 64 KB, giữ nguyên).
- **Hạn mức và nhật ký.** `MCP_WRITE_PER_MIN` (mặc định 6) giới hạn công cụ ghi theo tài khoản, tính cả vào 30 lệnh mỗi phút. Nhật ký thêm dòng đổi mức và dòng «Bản nháp» có mã thủ tục (cả khi lưu lẫn khi gửi duyệt); không bao giờ ghi nội dung thay đổi. `xem_hang_viec` che email và số điện thoại trong trích đoạn câu hỏi (200 ký tự) và không trả mã tra cứu hay trường liên hệ của người dân.
- **Kết nối chỉ bằng địa chỉ.** Claude không còn hỏi ID và bí mật nên tự đăng ký client: `MCP_ALLOW_DCR` đổi mặc định thành `true` khi MCP bật, giữ chính sách cũ (chỉ địa chỉ quay về ở `chatgpt.com`, `claude.ai`, `claude.com`; chỉ scope `mcp`; tối đa 50 client; kiểm host gửi yêu cầu đăng ký đặt `false` vì Anthropic đăng ký từ máy chủ của họ, không từ host `claude.ai`). Đăng ký không mở quyền: không đăng nhập được nếu không có tài khoản được cấp. Client `mcp-claude` và `MCP_CONNECTOR_SECRET` còn nguyên cho ai đã cấu hình theo cách cũ. Màn Truy cập AI hướng dẫn ba bước, với nút sao chép địa chỉ.

## Hệ quả

- Cổng MCP không còn chỉ phục vụ dữ liệu công khai như ADR 0021: tài khoản mức «Chỉ đọc» cũng thấy dữ liệu nội bộ của Sở (số liệu điều hành, hàng việc, bản nháp thủ tục), không có hồ sơ hay liên hệ của người dân. Tài khoản MCP chỉ nên cấp cho cán bộ.
- Mở DCR mặc định nghĩa là Keycloak của hệ thống nhận đăng ký client ẩn danh từ ba tên miền trên (trước đây phải bật tay). Ai không muốn thì đặt `MCP_ALLOW_DCR=false` rồi chạy lại `./scripts/upgrade-mcp.sh`.
- Máy đã bật MCP phải chạy `docker compose up -d --build` (migration 041 và 042) rồi `./scripts/upgrade-mcp.sh` (tạo vai và nhóm mới, mở DCR), cùng thứ tự với `scripts/deploy-prod.sh`.
- Tài khoản mức sửa soạn và gửi duyệt từng thủ tục một; phép kiểm bản nháp là của Xưởng, lỗi trả về nguyên như Xưởng báo. Tài khoản MCP không ghi đè bản nháp của người khác, nhưng ở chiều ngược lại ADR này không đổi gì ở Xưởng.
- Nhật ký `api.mcp_events` vẫn chưa có dọn nền.

## Chưa kiểm

- **Claude thật chưa kết nối được tới máy chủ prod.** Hộp thoại của Claude báo «No response from this URL». Chẩn đoán ngày 04/12/2026: log truy cập Traefik và APISIX không có lượt gọi nào tới `/mcp` hay `/.well-known/…` lúc người dùng bấm Add; một lần tải từ máy chủ của Anthropic vài phút sau tới được (200). Yêu cầu của Claude không tới được máy, hoặc Claude không gọi cổng 8443. **Chưa sửa trong mã**: cần một địa chỉ HTTPS công khai Claude gọi được, và việc đó (mở `/mcp` ở cổng 443 hoặc nhờ người quản trị mạng) nằm ngoài kho. Cổng 8443 chưa được kiểm.
- Chưa thử với Claude hay ChatGPT thật bằng cả hai mức; luồng đăng ký client động chỉ kiểm bằng client viết bằng script.
- Claude có thể thử Client ID Metadata Document trước đăng ký động; Keycloak 26.0.8 không hỗ trợ, nên phải xác nhận Claude rơi về đăng ký động (suy luận, chưa thử).

## Phương án đã cân nhắc

- **Gán vai `chuyen-vien-so` cho tài khoản MCP và để MCP gọi thẳng `/api/*`**: ít mã nhất, nhưng tài khoản MCP vào được toàn bộ khu Sở trên web, rộng hơn hai mức quyền.
- **Máy chủ MCP thứ hai riêng cho cán bộ**: tách bạch, nhưng nhân đôi đăng nhập, nhật ký và vận hành.
- **Công cụ duyệt hoặc công bố qua MCP**: bị loại. Một thay đổi do AI soạn phải có Lãnh đạo Sở duyệt trên web.
