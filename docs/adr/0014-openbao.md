<!-- SPDX-License-Identifier: Apache-2.0 -->
# ADR 0014: OpenBao giữ khoá ký, CA mô phỏng và bí mật

Trạng thái: chấp nhận

## Bối cảnh

M03 cần ký số giấy tờ và gói thủ tục bằng khoá mà không ai, kể cả mã của ứng dụng, đọc được. Cần một cây chứng thư (gốc, CA tỉnh, nhà phát hành) kiểm được bằng công cụ mở, thu hồi được, và một chỗ cất bí mật nhỏ của ứng dụng. Cả bộ vẫn phải dựng được bằng `./scripts/init-env.sh && docker compose up -d` trên máy sạch, không thao tác tay.

Thiết kế đầy đủ: [docs/design/2026-11-07-chu-ky-so-openbao-design.md](../design/2026-11-07-chu-ky-so-openbao-design.md).

## Quyết định

- **OpenBao 2.7.2 (MPL-2.0) trong Tầng 1**, dịch vụ `openbao`, chỉ nghe trong mạng Docker (không mở cổng ra máy chủ). Engine `transit` giữ khoá ECDSA P-256 không xuất ra được và ký tại chỗ, `pki` làm CA, `kv` v2 giữ bí mật của ứng dụng.
- **Tự mở khoá:** `seal "static"` đọc khoá AES-256 32 byte (base64) từ biến môi trường `OPENBAO_SEAL_KEY`, nên `docker compose restart` không cần ai nhập khoá.
- **Tự cấu hình một lần:** khối `initialize` trong `platform/openbao/init.hcl` chạy khi kho trống: gắn `transit`, `pki-tinh`, `kv`; bật AppRole, tạo chính sách `vnegov-app` và vai `app` (`role_id`, `secret_id` lấy từ `.env`); chỉ khi `OPENBAO_OWNS_ROOT=true` mới gắn `pki-root` và sinh gốc `Gốc VNeGov (mô phỏng)` (EC P-256, 10 năm). Vai PKI và địa chỉ CRL không ghi ở đây mà do ứng dụng ghi lại mỗi lần khởi động, vì self-init không chạy lại.
- **Chính sách `vnegov-app` cấp đủ một lần** cho các bước sau của M03, vì chính sách tạo lúc self-init không sửa được nếu không xoá volume. Nó rộng trên `pki-tinh/*` và `pki-root/*` (vai, `config/urls`, thu hồi, CRL).
- Dữ liệu raft nằm ở `/openbao/file` (thư mục image đã chuyển sang người dùng `openbao`; `/openbao/data` không có sẵn nên volume mới thuộc root và OpenBao không ghi được).

## Phương án đã cân nhắc

- **HashiCorp Vault:** giấy phép BUSL, không thuộc OSI, trái quy định giấy phép của dự án. OpenBao là nhánh mở có cùng API.
- **step-ca:** làm CA tốt nhưng không có `transit` ký tại chỗ hay KV, nên vẫn cần chỗ khác giữ khoá ký giấy tờ.
- **Ứng dụng tự giữ khoá (như `PACKAGE_SIGNING_SEED`):** mất ý nghĩa của két, khoá nằm trong tiến trình có thể bị đọc.

## Giấy phép

OpenBao 2.7.2: MPL-2.0 (từ tệp `LICENSE` của dự án), dùng qua image Docker chính thức `openbao/openbao:2.7.2` có `linux/amd64` và `linux/arm64`, không đóng gói mã nguồn. Đã ghi ở `COPYRIGHT.md`, mục "Giấy phép" của README và [ADR 0011](0011-arm64-va-mo-hinh.md).

## Hệ quả

Các phần **mô phỏng**, nói rõ trong tài liệu:

- Gốc tin cậy là mô phỏng: khoá mở két (`OPENBAO_SEAL_KEY`) và AppRole `secret_id` nằm trong `.env`, ai đọc được `.env` mở được két. Làm thật: auto-unseal bằng HSM hoặc KMS, bọc phản hồi (response wrapping) khi giao `secret_id`, mỗi tỉnh một vai ký riêng.
- Chính sách `vnegov-app` rộng trên `pki-*`; ứng dụng một tỉnh về nguyên tắc ký được cho tỉnh khác. Việc thu hẹp (mỗi tỉnh một token liên thông khoá theo URI của tỉnh bằng `allowed_parameters`, danh sách tỉnh viết tay trong `federation.hcl`) thuộc các bước sau của M03.
- Mỗi instance có một OpenBao riêng; chỉ instance quốc gia sở hữu gốc.
