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

# Writes the certificate signing request (CSR) of this province's CA, to be signed by a root outside VNeGov (a real
# one, in place of the simulated root). The key stays in this instance's OpenBao; see docs/guides/thay-goc-tin-cay.md.
[ $# -eq 1 ] || { echo "Cách dùng: scripts/goc-ngoai.sh <instance>   (. cho stack mặc định đọc .env)" >&2; exit 2; }
instance=$1
if [ "$instance" = . ]; then ENV_FILE=.env; else ENV_FILE=.env.$instance; fi
[ -f "$ENV_FILE" ] || { echo "Không có $ENV_FILE" >&2; exit 1; }
set -a; . "./$ENV_FILE"; set +a
: "${BAO_APP_ROLE_ID:?chạy scripts/init-env.sh}" "${BAO_APP_SECRET_ID:?chạy scripts/init-env.sh}"
id=${INSTANCE_ID:-hcm}
out=tinh-$id.csr

compose() { docker compose --env-file "$ENV_FILE" "$@"; }
# The secret goes through stdin and the token through the environment, never argv.
token=$(printf '{"role_id":"%s","secret_id":"%s"}' "$BAO_APP_ROLE_ID" "$BAO_APP_SECRET_ID" |
  compose exec -T -e BAO_ADDR=http://127.0.0.1:8200 openbao bao write -field=token auth/approle/login -)
bao() { compose exec -T -e BAO_TOKEN="$token" -e BAO_ADDR=http://127.0.0.1:8200 openbao bao "$@"; }

if bao read -format=json 'pki-tinh/issuers?list=true' >/dev/null 2>&1; then
  echo "pki-tinh đã có CA: không tạo yêu cầu mới. Muốn đổi gốc, tạo lại volume openbao của instance." >&2
  exit 1
fi
bao write -field=csr pki-tinh/intermediate/generate/internal \
  common_name="CA ${INSTANCE_NAME:-$id}" uri_sans="urn:vnegov:tinh:$id" key_type=ec key_bits=256 > "$out"
echo "Đã ghi $out. Ký nó bằng gốc của bạn (CA:true, pathlen:0, URI SAN urn:vnegov:tinh:$id), rồi đặt"
echo "PROVINCE_CA_CERT_FILE=<đường dẫn chứng thư đã ký> và TRUST_ROOTS=<gốc, base64 của DER> vào $ENV_FILE."
