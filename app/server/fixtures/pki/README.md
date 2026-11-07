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
# Chứng thư mẫu cho `pki.test.js`, `trust.test.js` và `packageStore.test.js`

Các chứng thư ECDSA P-256 thật, hạn 20 năm (trừ `nha-phat-hanh-hcm-het-han.pem` đã hết hạn), chỉ dùng trong test. Khoá riêng của các CA và gốc **không** được lưu. Chỉ tám chứng thư lá có khoá riêng đi kèm (`<tên>.key.pem`) để `trust.test.js` và `packageStore.test.js` ký gói mẫu: đó là **khoá giả chỉ cho test**, không chứng thư nào ở đây được tin ngoài test.

| Tệp | Chủ thể, URI SAN | Do ai cấp |
| --- | --- | --- |
| `goc.pem` | `Gốc VNeGov (mô phỏng)` | tự ký |
| `goc-la.pem` | `Gốc lạ (mô phỏng)` | tự ký, không liên quan đến `goc.pem` |
| `tinh-hcm.pem` | `CA TP.HCM (mô phỏng)`, `urn:vnegov:tinh:hcm` | `goc.pem` |
| `tinh-hcm-csr.pem` | yêu cầu ký (CSR) của `tinh-hcm.pem`, cùng khoá | tự ký bằng khoá của `tinh-hcm.pem` |
| `csr-khac-khoa.pem` | CSR `CA khoá khác (mô phỏng)` của một khoá không liên quan đến chứng thư nào | tự ký; dùng để kiểm kết quả liên thông sai khoá |
| `nha-phat-hanh-hcm.pem` + `.key.pem` | `Sở Tư pháp TP.HCM`, `urn:vnegov:nha-phat-hanh:hcm` | `tinh-hcm.pem` |
| `nha-phat-hanh-hcm-het-han.pem` | như `nha-phat-hanh-hcm.pem`, cùng khoá, hạn 01/01/2020 đến 01/01/2021 (đã hết hạn) | `tinh-hcm.pem` |
| `tinh-dong-nai.pem` | `CA Đồng Nai (mô phỏng)`, `urn:vnegov:tinh:dong-nai` | `goc.pem` |
| `nha-phat-hanh-dong-nai.pem` + `.key.pem` | `Sở Tư pháp Đồng Nai`, `urn:vnegov:nha-phat-hanh:dong-nai` | `tinh-dong-nai.pem` |
| `bo.pem` + `.key.pem` | `Bộ Tư pháp (mô phỏng)`, `urn:vnegov:nha-phat-hanh:quoc-gia` | `goc.pem` |
| `hcm-gia-dong-nai.pem` + `.key.pem` | `Sở giả Đồng Nai`, `urn:vnegov:nha-phat-hanh:dong-nai` | `tinh-hcm.pem` (sai phạm vi) |
| `hcm-gia-bo.pem` + `.key.pem` | `Bộ giả`, `urn:vnegov:nha-phat-hanh:quoc-gia` | `tinh-hcm.pem` (sai phạm vi) |
| `hcm-ngoai.pem` + `.key.pem` | `Ngoài gốc giả`, `urn:vnegov:nha-phat-hanh:ngoai-x` | `tinh-hcm.pem` |
| `hcm-khong-ky.pem` + `.key.pem` | `Không có digitalSignature`, `urn:vnegov:nha-phat-hanh:hcm`, keyUsage chỉ `keyAgreement` | `tinh-hcm.pem` |
| `la-ngoai-cay.pem` + `.key.pem` | `Sở lạ`, `urn:vnegov:nha-phat-hanh:hcm` | `goc-la.pem` |
| `goc-2.pem` | `Gốc thử 2 (mô phỏng)` | tự ký |
| `la-khong-ca.pem` | `Lá không phải CA (mô phỏng)`, `CA:false`, **không** có keyUsage | `goc-2.pem` |
| `cap-boi-la.pem` | `Cấp bởi lá (mô phỏng)` | khoá của `la-khong-ca.pem`, nên chuỗi này phải bị từ chối |
| `goc-3.pem` | `Gốc thử 3 (mô phỏng)` | tự ký |
| `la-la-ca.pem` | `Lá là CA (mô phỏng)`, `urn:vnegov:nha-phat-hanh:quoc-gia`, `CA:true`, keyUsage `digitalSignature, keyCertSign` | `goc-3.pem`; chứng thư CA nên không được ký gói |

## Sinh lại

Chạy trong thư mục này (`app/server/fixtures/pki`) bằng OpenSSL 3. Đoạn lệnh làm việc trong một thư mục tạm, kiểm từng chuỗi bằng `openssl verify`, chép 20 tệp `.pem` cùng 8 khoá lá vào đây rồi xoá thư mục tạm cùng mọi khoá CA:

```sh
set -e
OUT=$PWD
T=$(mktemp -d)
cd "$T"
key() { openssl ecparam -name prime256v1 -genkey -noout -out "$1.key"; }
root() { # tên, chủ thể
  key "$1"
  openssl req -new -x509 -utf8 -key "$1.key" -subj "$2" -days 7300 -sha256 \
    -addext "basicConstraints=critical,CA:true" -addext "keyUsage=critical,keyCertSign,cRLSign" -out "$1.pem"
}
issue() { # tên, CN, bên cấp, serial, rồi các dòng extension
  n=$1 cn=$2 by=$3 serial=$4
  shift 4
  key "$n"
  openssl req -new -utf8 -key "$n.key" -subj "/CN=$cn" -out "$n.csr"
  printf '%s\n' '[x]' 'authorityKeyIdentifier = keyid' "$@" > ext.cnf
  openssl x509 -req -in "$n.csr" -CA "$by.pem" -CAkey "$by.key" -set_serial "$serial" -days 7300 -sha256 \
    -extfile ext.cnf -extensions x -out "$n.pem"
}
LA='basicConstraints = critical, CA:false'
KY='keyUsage = critical, digitalSignature'
root goc "/O=VNeGov (mô phỏng)/CN=Gốc VNeGov (mô phỏng)"
root goc-la "/CN=Gốc lạ (mô phỏng)"
root goc-2 "/CN=Gốc thử 2 (mô phỏng)"
root goc-3 "/CN=Gốc thử 3 (mô phỏng)"
issue tinh-hcm "CA TP.HCM (mô phỏng)" goc 0x1001 'basicConstraints = critical, CA:true' \
  'keyUsage = critical, keyCertSign, cRLSign' 'subjectKeyIdentifier = hash' 'subjectAltName = URI:urn:vnegov:tinh:hcm'
issue tinh-dong-nai "CA Đồng Nai (mô phỏng)" goc 0x1003 'basicConstraints = critical, CA:true' \
  'keyUsage = critical, keyCertSign, cRLSign' 'subjectKeyIdentifier = hash' 'subjectAltName = URI:urn:vnegov:tinh:dong-nai'
issue bo "Bộ Tư pháp (mô phỏng)" goc 0x1002 "$LA" "$KY" 'subjectAltName = URI:urn:vnegov:nha-phat-hanh:quoc-gia'
issue nha-phat-hanh-hcm "Sở Tư pháp TP.HCM" tinh-hcm 0x2001 "$LA" "$KY" 'subjectAltName = URI:urn:vnegov:nha-phat-hanh:hcm'
openssl x509 -req -in nha-phat-hanh-hcm.csr -CA tinh-hcm.pem -CAkey tinh-hcm.key -set_serial 0x2006 \
  -not_before 20200101000000Z -not_after 20210101000000Z -sha256 -extfile ext.cnf -extensions x -out nha-phat-hanh-hcm-het-han.pem
issue nha-phat-hanh-dong-nai "Sở Tư pháp Đồng Nai" tinh-dong-nai 0x5001 "$LA" "$KY" 'subjectAltName = URI:urn:vnegov:nha-phat-hanh:dong-nai'
issue hcm-gia-dong-nai "Sở giả Đồng Nai" tinh-hcm 0x2002 "$LA" "$KY" 'subjectAltName = URI:urn:vnegov:nha-phat-hanh:dong-nai'
issue hcm-gia-bo "Bộ giả" tinh-hcm 0x2003 "$LA" "$KY" 'subjectAltName = URI:urn:vnegov:nha-phat-hanh:quoc-gia'
issue hcm-ngoai "Ngoài gốc giả" tinh-hcm 0x2004 "$LA" "$KY" 'subjectAltName = URI:urn:vnegov:nha-phat-hanh:ngoai-x'
issue hcm-khong-ky "Không có digitalSignature" tinh-hcm 0x2005 "$LA" 'keyUsage = critical, keyAgreement' \
  'subjectAltName = URI:urn:vnegov:nha-phat-hanh:hcm'
issue la-ngoai-cay "Sở lạ" goc-la 0x4001 "$LA" "$KY" 'subjectAltName = URI:urn:vnegov:nha-phat-hanh:hcm'
issue la-khong-ca "Lá không phải CA (mô phỏng)" goc-2 0x3001 "$LA"
issue cap-boi-la "Cấp bởi lá (mô phỏng)" la-khong-ca 0x3002 "$LA"
issue la-la-ca "Lá là CA (mô phỏng)" goc-3 0x6001 'basicConstraints = critical, CA:true' \
  'keyUsage = critical, digitalSignature, keyCertSign' 'subjectAltName = URI:urn:vnegov:nha-phat-hanh:quoc-gia'
key khac
openssl req -new -utf8 -key khac.key -subj "/CN=CA khoá khác (mô phỏng)" -out csr-khac-khoa.pem
for n in nha-phat-hanh-hcm bo hcm-gia-dong-nai hcm-gia-bo hcm-ngoai hcm-khong-ky; do
  openssl verify -CAfile goc.pem -untrusted tinh-hcm.pem "$n.pem"
done
openssl verify -CAfile goc.pem -untrusted tinh-dong-nai.pem nha-phat-hanh-dong-nai.pem
openssl verify -no_check_time -CAfile goc.pem -untrusted tinh-hcm.pem nha-phat-hanh-hcm-het-han.pem
openssl verify -CAfile goc-la.pem la-ngoai-cay.pem
openssl verify -CAfile goc-2.pem la-khong-ca.pem
openssl verify -CAfile goc-3.pem la-la-ca.pem
for n in goc goc-la goc-2 goc-3 tinh-hcm tinh-dong-nai bo nha-phat-hanh-hcm nha-phat-hanh-hcm-het-han nha-phat-hanh-dong-nai hcm-gia-dong-nai hcm-gia-bo hcm-ngoai hcm-khong-ky \
  la-ngoai-cay la-khong-ca cap-boi-la la-la-ca csr-khac-khoa; do cp "$n.pem" "$OUT/"; done
cp tinh-hcm.csr "$OUT/tinh-hcm-csr.pem"
for n in nha-phat-hanh-hcm nha-phat-hanh-dong-nai bo hcm-gia-dong-nai hcm-gia-bo hcm-ngoai hcm-khong-ky la-ngoai-cay; do
  openssl pkey -in "$n.key" -out "$OUT/$n.key.pem"
done
cd "$OUT"
rm -rf "$T"
```

Sinh lại thì test vẫn chạy, vì test đọc hạn và chủ thể từ chứng thư thay vì ghi cứng.
