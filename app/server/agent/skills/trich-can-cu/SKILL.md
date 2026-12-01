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
---
name: trich-can-cu
description: Tìm Điều luật được nêu trong «Quyết định công bố» và đối chiếu với kho điều luật, không gọi mô hình.
tools: [trich_can_cu, tra_dieu_luat]
---
# Trích căn cứ

Dùng cho tệp nhãn «Quyết định công bố».

- Tìm cụm «Điều <số>» đi cùng «Luật», «Nghị định» hoặc «Thông tư» (tên hoặc số hiệu) trong cùng dòng hoặc dòng kế.
- Chỉ nhận Điều có trong kho điều luật; Điều không đối chiếu được thì bỏ, không đoán.
- Mỗi căn cứ ghi nguồn là mã băm tệp và số dòng.
- Không tìm được thì nói rõ để cán bộ tự chọn căn cứ.

## Ví dụ

Dòng «Căn cứ Điều 16 Luật Hộ tịch» nêu Điều 16 của Luật Hộ tịch. Chữ «điều kiện» không phải căn cứ.
