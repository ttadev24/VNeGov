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
# Thay gốc tin cậy mô phỏng bằng gốc thật

Gốc mặc định của VNeGov là **mô phỏng**, do OpenBao tự dựng, và mọi màn hình ghi rõ như vậy. Triển khai thật chỉ cần thay bằng chứng thư của Ban Cơ yếu Chính phủ, cấu hình qua `.env`, không sửa mã.

## Hai việc cần đổi

1. **Bên kiểm tin gốc nào:** `TRUST_ROOTS` trong `.env` là danh sách chứng thư gốc (base64 của DER, ngăn bằng dấu phẩy). Đặt gốc thật vào đây; mọi chữ ký phải lên được một gốc trong danh sách.
2. **CA của tỉnh do gốc nào ký:** thay vì xin Nguồn quốc gia mô phỏng ký, tỉnh gửi yêu cầu (CSR) cho nơi giữ gốc thật rồi nhập chứng thư nhận lại.

## Các bước cho một tỉnh

1. Đặt `OPENBAO_OWNS_ROOT=false` và `TRUST_ROOTS=<gốc thật>` vào `.env` của instance (với instance dùng `.env.<mã>`), rồi dựng OpenBao: `docker compose up -d openbao`.
2. Tạo yêu cầu ký. Khoá riêng của CA nằm lại trong OpenBao của instance:

   ```sh
   ./scripts/goc-ngoai.sh .
   ```

   (`.` cho stack mặc định đọc `.env`; với instance khác dùng mã của nó.) Script ghi `tinh-<mã>.csr`.
3. Đưa CSR cho nơi giữ gốc. Chứng thư trả về phải là **CA** (`CA:true`, `pathlen:0`) và mang đúng một URI SAN `urn:vnegov:tinh:<mã>`.
4. Lưu chứng thư của tỉnh (kèm các CA trung gian nếu có, không cần gốc) thành một tệp PEM, ví dụ `tinh-ngoai.pem`, rồi đặt vào `.env`:

   ```sh
   PROVINCE_CA_CERT_FILE=./tinh-ngoai.pem
   ```

5. Chạy lại: `docker compose up -d`. Ứng dụng nhập chứng thư vào OpenBao ở lần khởi động này, sau đó cấp chứng thư cho Sở, phường và người ký như thường.

OpenBao chỉ nhận chứng thư đúng khoá đã sinh cho CSR; chứng thư của CA khác, không phải CA, sai URI SAN hoặc không lên được `TRUST_ROOTS` bị từ chối với thông báo nêu lý do.

## Giới hạn

- Danh sách thu hồi (CRL) của gốc thật do nơi giữ gốc phát; địa chỉ trong chứng thư CA của tỉnh quyết định bên kiểm đọc ở đâu.
- Đổi gốc của một instance đã chạy cần tạo lại volume `openbao` (chứng thư cũ không lên được gốc mới).
