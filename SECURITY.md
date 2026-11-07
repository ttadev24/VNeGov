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
