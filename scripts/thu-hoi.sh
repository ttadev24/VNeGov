#!/usr/bin/env bash
# ============================================================================
# VNeGov — Chính Quyền Số
# Copyright (C) 2026  HUTECH-FOSS 2026
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#
# SPDX-License-Identifier: Apache-2.0
# For more information, visit: https://github.com/ttadev24/VNeGov
# ============================================================================
set -euo pipefail
set -euo pipefail
cd "$(dirname "$0")/.."

# Revokes a certificate in the OpenBao of one instance and rebuilds its list. Only this script can do it: the app has no
# permission to revoke (platform/openbao/init.hcl), and this AppRole can do nothing else.
usage() {
  echo "Cách dùng: scripts/thu-hoi.sh <instance> <khoá|số seri>" >&2
  echo "  <instance>  mã instance (đọc .env.<instance>), hoặc . cho stack mặc định (.env)" >&2
  echo "  <khoá>      tên khoá trong transit, ví dụ nha-phat-hanh-hcm, co-quan-hcm-26740, nguoi-ky-hcm-lanhdao.saigon" >&2
  echo "  <số seri>   số seri của chứng thư (hex, có hoặc không có dấu hai chấm)" >&2
  exit 2
}
[ $# -eq 2 ] || usage
instance=$1 target=$2
if [ "$instance" = . ]; then ENV_FILE=.env; else ENV_FILE=.env.$instance; fi
[ -f "$ENV_FILE" ] || { echo "Không có $ENV_FILE" >&2; exit 1; }
set -a; . "./$ENV_FILE"; set +a
: "${BAO_REVOKE_ROLE_ID:?chạy scripts/init-env.sh}" "${BAO_REVOKE_SECRET_ID:?chạy scripts/init-env.sh}"

compose() { docker compose --env-file "$ENV_FILE" "$@"; }
# The secret goes through stdin and the token through the environment, never argv.
token=$(printf '{"role_id":"%s","secret_id":"%s"}' "$BAO_REVOKE_ROLE_ID" "$BAO_REVOKE_SECRET_ID" |
  compose exec -T -e BAO_ADDR=http://127.0.0.1:8200 openbao bao write -field=token auth/approle/login -)
bao() { compose exec -T -e BAO_TOKEN="$token" -e BAO_ADDR=http://127.0.0.1:8200 openbao bao "$@"; }

if [[ $target =~ ^[0-9A-Fa-f:-]{8,}$ ]]; then
  serial=$(tr -d ':-' <<<"$target" | tr 'A-F' 'a-f' | sed 's/../&:/g; s/:$//')
else
  # A key name resolves to the serial of the certificate attached to its latest version.
  pem=$(bao read -format=json "transit/keys/$target" 2>/dev/null |
    jq -r '.data as $k | $k.keys[($k.latest_version | tostring)].certificate_chain // empty' | awk '/END CERTIFICATE/ {print; exit} {print}') || pem=
  [ -n "$pem" ] || { echo "Khoá $target không có chứng thư (hoặc không tồn tại)." >&2; exit 1; }
  serial=$(openssl x509 -noout -serial <<<"$pem" | sed 's/^serial=//; s/../&:/g; s/:$//' | tr 'A-F' 'a-f')
fi

# The certificate lives in the mount of the CA that issued it: the province CA for leaves, the root for province CAs.
for mount in pki-tinh pki-root; do
  if out=$(bao write -format=json "$mount/revoke" serial_number="$serial" 2>/dev/null); then
    bao read "$mount/crl/rotate" >/dev/null
    echo "Đã thu hồi $serial ($mount) lúc $(jq -r .data.revocation_time_rfc3339 <<<"$out"); danh sách thu hồi đã dựng lại."
    echo "Các instance khác thấy thay đổi sau tối đa 30 giây (lần làm mới danh sách kế tiếp)."
    exit 0
  fi
done
echo "Không thu hồi được $serial: OpenBao không có chứng thư này ở pki-tinh hay pki-root." >&2
exit 1
