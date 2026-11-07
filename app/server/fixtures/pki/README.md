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
# Chứng thư mẫu cho `pki.test.js`

Các chứng thư ECDSA P-256 thật, hạn 20 năm, chỉ dùng trong test (`app/server/pki.test.js`). Khoá riêng **không** được lưu: test chỉ cần kiểm chuỗi, không ký gì.

| Tệp | Chủ thể | Do ai cấp |
| --- | --- | --- |
| `goc.pem` | `Gốc VNeGov (mô phỏng)` | tự ký |
| `goc-la.pem` | `Gốc lạ (mô phỏng)` | tự ký, không liên quan đến `goc.pem` |
| `tinh-hcm.pem` | `CA TP.HCM (mô phỏng)`, URI SAN `urn:vnegov:tinh:hcm` | `goc.pem` |
| `nha-phat-hanh-hcm.pem` | `Sở Tư pháp TP.HCM`, URI SAN `urn:vnegov:nha-phat-hanh:hcm` | `tinh-hcm.pem` |
| `tinh-hcm-csr.pem` | yêu cầu ký (CSR) của `tinh-hcm.pem`, cùng khoá | tự ký bằng khoá của `tinh-hcm.pem` |
| `csr-khac-khoa.pem` | CSR `CA khoá khác (mô phỏng)` của một khoá không liên quan đến chứng thư nào | tự ký; dùng để kiểm kết quả liên thông sai khoá |
| `goc-2.pem` | `Gốc thử 2 (mô phỏng)` | tự ký |
| `la-khong-ca.pem` | `Lá không phải CA (mô phỏng)`, `CA:false`, **không** có keyUsage | `goc-2.pem` |
| `cap-boi-la.pem` | `Cấp bởi lá (mô phỏng)` | khoá của `la-khong-ca.pem`, nên chuỗi này phải bị từ chối |

## Sinh lại

Chạy trong một thư mục tạm (OpenSSL 3), rồi chép bốn tệp `.pem` vào đây, cùng `tinh-hcm.csr` thành `tinh-hcm-csr.pem` và xoá thư mục tạm cùng các khoá:

```sh
cat > ext.cnf <<'CNF'
[tinh]
basicConstraints = critical, CA:true
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
subjectAltName = URI:urn:vnegov:tinh:hcm
[la]
basicConstraints = critical, CA:false
keyUsage = critical, digitalSignature
authorityKeyIdentifier = keyid
subjectAltName = URI:urn:vnegov:nha-phat-hanh:hcm
CNF
for n in goc goc-la tinh-hcm nha-phat-hanh-hcm; do openssl ecparam -name prime256v1 -genkey -noout -out $n.key; done
openssl req -new -x509 -utf8 -key goc.key -subj "/O=VNeGov (mô phỏng)/CN=Gốc VNeGov (mô phỏng)" -days 7300 -sha256 \
  -addext "basicConstraints=critical,CA:true" -addext "keyUsage=critical,keyCertSign,cRLSign" -out goc.pem
openssl req -new -x509 -utf8 -key goc-la.key -subj "/CN=Gốc lạ (mô phỏng)" -days 7300 -sha256 \
  -addext "basicConstraints=critical,CA:true" -addext "keyUsage=critical,keyCertSign,cRLSign" -out goc-la.pem
openssl req -new -utf8 -key tinh-hcm.key -subj "/CN=CA TP.HCM (mô phỏng)" -out tinh-hcm.csr
openssl x509 -req -in tinh-hcm.csr -CA goc.pem -CAkey goc.key -set_serial 0x1001 -days 7300 -sha256 \
  -extfile ext.cnf -extensions tinh -out tinh-hcm.pem
openssl req -new -utf8 -key nha-phat-hanh-hcm.key -subj "/CN=Sở Tư pháp TP.HCM" -out nha-phat-hanh-hcm.csr
openssl x509 -req -in nha-phat-hanh-hcm.csr -CA tinh-hcm.pem -CAkey tinh-hcm.key -set_serial 0x2001 -days 7300 -sha256 \
  -extfile ext.cnf -extensions la -out nha-phat-hanh-hcm.pem
openssl verify -CAfile goc.pem -untrusted tinh-hcm.pem nha-phat-hanh-hcm.pem
```

Ba chứng thư cuối (kiểm rằng bên cấp phải là CA, kể cả khi thiếu keyUsage) sinh riêng:

```sh
cat > ext.cnf <<'CNF'
[khong-ca]
basicConstraints = critical, CA:false
authorityKeyIdentifier = keyid
CNF
for n in goc-2 la-khong-ca cap-boi-la; do openssl ecparam -name prime256v1 -genkey -noout -out $n.key; done
openssl req -new -x509 -utf8 -key goc-2.key -subj "/CN=Gốc thử 2 (mô phỏng)" -days 7300 -sha256 \
  -addext "basicConstraints=critical,CA:true" -addext "keyUsage=critical,keyCertSign,cRLSign" -out goc-2.pem
openssl req -new -utf8 -key la-khong-ca.key -subj "/CN=Lá không phải CA (mô phỏng)" -out la-khong-ca.csr
openssl x509 -req -in la-khong-ca.csr -CA goc-2.pem -CAkey goc-2.key -set_serial 0x3001 -days 7300 -sha256 \
  -extfile ext.cnf -extensions khong-ca -out la-khong-ca.pem
openssl req -new -utf8 -key cap-boi-la.key -subj "/CN=Cấp bởi lá (mô phỏng)" -out cap-boi-la.csr
openssl x509 -req -in cap-boi-la.csr -CA la-khong-ca.pem -CAkey la-khong-ca.key -set_serial 0x3002 -days 7300 -sha256 \
  -extfile ext.cnf -extensions khong-ca -out cap-boi-la.pem
```

Muốn có `csr-khac-khoa.pem` mới, sinh một khoá P-256 khác và chạy `openssl req -new -utf8 -key k.key -subj "/CN=CA khoá khác (mô phỏng)" -out csr-khac-khoa.pem`, rồi xoá khoá.

Sinh lại thì test vẫn chạy, vì test đọc hạn của chứng thư thay vì ghi cứng ngày.
