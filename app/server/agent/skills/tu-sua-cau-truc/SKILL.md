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
---
name: tu-sua-cau-truc
description: Sửa các lỗi cấu trúc thường gặp của quy trình bằng luật cố định, không gọi mô hình.
tools: [kiem_cau_truc, tu_sua_cau_truc]
---
# Tự sửa cấu trúc quy trình

Chỉ sửa khi phép kiểm cấu trúc báo lỗi tương ứng, theo đúng thứ tự dưới đây. Bước được sửa vẫn là đề xuất chưa xem: cán bộ phải giữ như mọi bước khác.

1. `mui-ten-hong`: mũi tên trỏ tới bước không tồn tại thì bỏ mũi tên đó.
2. `thieu-bat-dau`: chưa có bước bắt đầu thì đổi bước đầu tiên không có mũi tên nào đi vào thành bước bắt đầu.
3. `thieu-ket-thuc-mot`: chưa có bước kết thúc và đúng một bước không nối đi đâu thì đổi bước đó thành bước kết thúc.
4. `thieu-ket-thuc-nhieu`: chưa có bước kết thúc và nhiều bước không nối đi đâu thì thêm bước «Kết thúc» và nối các bước đó vào.

## Câu mẫu

- mui-ten-hong: Tôi bỏ một mũi tên ở bước «{buoc}» vì nó chỉ tới một bước không có.
- thieu-bat-dau: Quy trình chưa có bước bắt đầu, nên tôi chọn bước «{buoc}» làm bước bắt đầu.
- thieu-ket-thuc-mot: Quy trình chưa có bước kết thúc, nên tôi đặt bước «{buoc}» làm bước kết thúc.
- thieu-ket-thuc-nhieu: Quy trình chưa có bước kết thúc, nên tôi thêm bước «{buoc}» làm bước kết thúc và nối các bước cuối vào đó.
