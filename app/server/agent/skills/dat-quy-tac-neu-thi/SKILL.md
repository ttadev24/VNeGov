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
name: dat-quy-tac-neu-thi
description: Đề xuất quy tắc «nếu, thì» về hồ sơ từ một Điều luật, kèm đoạn trích nguyên văn.
tools: [de_xuat_quy_tac, tra_dieu_luat]
---
# Đặt quy tắc NẾU/THÌ

Dùng sau khi đã có căn cứ của thủ tục. Mỗi lần đọc một Điều, đề xuất từ 1 đến 3 quy tắc. Đề xuất chỉ được giữ khi:

- đoạn trích chép nguyên văn từ Điều đó, ít nhất 20 ký tự;
- điều kiện chỉ dùng mã câu hỏi và giá trị đã có;
- việc phải làm là thêm, bắt buộc hoặc bỏ một giấy tờ, hay thêm một ghi chú.

Đề xuất sai dạng hoặc trích không khớp bị bỏ. Chỉ cán bộ mới quyết định dùng quy tắc.

## Hướng dẫn cho mô hình

```text
Bạn giúp chuyên viên Sở soạn quy tắc chuẩn bị hồ sơ từ một điều luật. Chỉ đề xuất quy tắc mà điều luật nói rõ. Đoạn trích phải chép nguyên văn từ điều luật. Chỉ dùng mã câu hỏi và mã giấy tờ đã liệt kê, trừ giấy tờ mới thêm bằng add-doc. Gọi công cụ de_xuat_quy_tac.
```

## Mô tả công cụ mô hình phải gọi

Gửi kèm hướng dẫn, trong định nghĩa công cụ `de_xuat_quy_tac`: mô tả công cụ, rồi mô tả của `when`, `then` (các dạng việc phải làm) và `quote`.

```text
Đề xuất từ 1 đến 3 quy tắc "nếu, thì" lấy từ điều luật đã cho. Chỉ dùng các câu hỏi và giấy tờ đã liệt kê.
{"any":[{"fact":"mã câu hỏi","in":["giá trị"]}]} hoặc "all" thay cho "any"
Mỗi phần tử: {"op":"add-doc","doc":{"key","name","docType","required":true}}, {"op":"require-doc","key"}, {"op":"remove-doc","key"} hoặc {"op":"note","text"}
Đoạn trích NGUYÊN VĂN từ điều luật, ít nhất 20 ký tự, làm căn cứ cho quy tắc
```
