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
cd "$(dirname "$0")/.."

# Thu hồi một chứng thư của instance <id> bằng token gốc ở bên trong openbao-init của stack đó,
# nên token không qua dòng lệnh của máy. Chứng thư ký gói chỉ thu hồi được bằng cách này (ADR 0014).
ID=${1:?usage: ./scripts/pki-revoke.sh <id> <serial>}
SERIAL=${2:?usage: ./scripts/pki-revoke.sh <id> <serial>}
GIVEN=$SERIAL

die() { echo "$1" >&2; exit 1; }

[ -f ".env.$ID" ] || die "Thiếu .env.$ID: hãy chạy ./scripts/init-instance.sh trước"
# Số sê-ri của ứng dụng là hex viết hoa; OpenBao đọc từng cặp chữ thường nối bằng dấu gạch ngang.
[[ $SERIAL =~ ^([0-9A-F]{2})+$ ]] || die 'Số sê-ri phải là hex viết hoa, độ dài chẵn (cột Số sê-ri của thẻ Chữ ký)'
SERIAL=$(printf '%s' "${SERIAL,,}" | sed 's/../&-/g; s/-$//')
export SERIAL

# The CRL is rebuilt only when it nears expiry unless asked: a revoke alone leaves the old list in place.
docker compose --env-file ".env.$ID" run --rm --no-deps -T -e SERIAL --entrypoint sh openbao-init -c \
  'BAO_TOKEN=$(cat /openbao-init/root-token); export BAO_TOKEN
   bao write -format=json pki/revoke serial_number="$SERIAL" >/dev/null && bao read -format=json pki/crl/rotate >/dev/null'

echo "Đã thu hồi chứng thư $GIVEN của $ID (mô phỏng)"
