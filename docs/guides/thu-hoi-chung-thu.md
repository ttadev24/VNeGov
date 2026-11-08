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
# Thu hồi chứng thư và danh sách thu hồi (CRL)

Chứng thư của người ký, của phường hay của Sở bị thu hồi thì **mọi chữ ký của nó đều bị coi là không hợp lệ**: không có dấu thời gian nên không chứng minh được chữ ký có trước lúc thu hồi hay không ([ADR 0015](../adr/0015-ky-pades.md)).

## Thu hồi

Chỉ làm được bằng script, trên máy chạy instance đó. Ứng dụng không có quyền thu hồi; script dùng AppRole `revoke` của OpenBao (`BAO_REVOKE_ROLE_ID`, `BAO_REVOKE_SECRET_ID` trong `.env`), chỉ có quyền thu hồi và dựng lại danh sách.

```sh
./scripts/thu-hoi.sh <instance> <khoá|số seri>
```

- `<instance>`: mã instance (đọc `.env.<instance>`), hoặc `.` cho stack mặc định (`.env`).
- `<khoá>`: tên khoá trong `transit`, ví dụ `nha-phat-hanh-hcm` (Sở Tư pháp), `co-quan-hcm-26740` (UBND phường), `nguoi-ky-hcm-lanhdao.saigon` (người duyệt). Hoặc số seri của chứng thư.

Ví dụ: thu hồi chứng thư UBND phường Sài Gòn của stack mặc định:

```sh
./scripts/thu-hoi.sh . co-quan-hcm-26740
```

Chứng thư của CA tỉnh thu hồi bằng số seri, chạy trên instance giữ gốc (Nguồn quốc gia).

## Ai thấy khi nào

- Mỗi CA phát danh sách ở `/pki/crl/tinh.crl` của instance, gốc ở `/pki/crl/goc.crl` của instance giữ gốc. Địa chỉ nằm trong chứng thư (`cRLDistributionPoints`) và đặt bằng `PKI_CRL_URL`, `PKI_ROOT_CRL_URL`.
- Bên kiểm đọc lại danh sách sau tối đa 30 giây, nên thu hồi có hiệu lực ở instance khác trong chừng đó.
- **Gói:** cài mới, lấy về, nâng cấp, tải lên đều bị từ chối với *"Chứng thư của «CN» đã bị thu hồi ngày …"* và có dòng `tu-choi` trong sổ. Gói đã cài vẫn chạy.
- **Giấy PDF:** "Kiểm tệp PDF" báo không hợp lệ, nêu chứng thư bị thu hồi và ngày.
- **Không đọc được danh sách** (máy chủ của nó tắt, mạng đứt): chỉ cảnh báo "Chưa kiểm được danh sách thu hồi" (ở Kho và trong hộp xác nhận cài), không chặn; lần cài đó có thêm ghi chú trong sổ cài. Danh sách đã giữ vẫn dùng được cho tới `nextUpdate` (72 giờ với CA tỉnh, 30 ngày với gốc), nên tắt Nguồn quốc gia không làm giấy hợp lệ thành cảnh báo.
