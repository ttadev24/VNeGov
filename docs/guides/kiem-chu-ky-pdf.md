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
# Kiểm chữ ký số của giấy bằng phần mềm ngoài

Giấy kết quả có hai chữ ký PAdES (người duyệt, rồi UBND phường). Gốc tin cậy của bản demo là **mô phỏng**; muốn phần mềm ngoài tin các chữ ký này, hãy nhập gốc đó.

## Lấy gốc mô phỏng

```sh
curl -fsS http://localhost:8000/pki/goc.crt -o goc-vnegov-mo-phong.crt
```

Mọi instance phát gốc ở `/pki/goc.crt` (đổi cổng theo `.env` của instance).

## Kiểm bằng `pdfsig` (poppler-utils)

```sh
pdfsig giay.pdf
```

Phải thấy hai chữ ký, cả hai `Signature is Valid.`, chữ ký thứ hai `Total document signed`. `Certificate issuer is unknown` là bình thường khi chưa nhập gốc.

## Kiểm bằng trang kiểm chứng của VNeGov

Mở `/v/<mã giấy>` rồi thả tệp vào ô "Kiểm chữ ký số của tệp PDF", hoặc:

```sh
curl -fsS -X POST -H 'Content-Type: application/pdf' --data-binary @giay.pdf http://localhost:8000/public/verify-pdf
```

Kết quả `verdict` là `hop-le`, `canh-bao` hoặc `khong-hop-le`, kèm danh sách người ký. Kích thước tối đa đặt bằng `VERIFY_PDF_MAX_MB` (mặc định 5).
