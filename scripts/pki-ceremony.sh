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

# Mô phỏng nghi thức cấp chứng thư của Ban Cơ yếu, chỉ dùng cho môi trường thử: một script ký
# bằng token gốc của stack quoc-gia, không có thiết bị, không có người chứng kiến (ADR 0014).
ID=${1:?usage: ./scripts/pki-ceremony.sh <id>}
CSR_WAIT_SECONDS=120

die() { echo "$1" >&2; exit 1; }
stack() { local id=$1; shift; docker compose --env-file ".env.$id" "$@"; }
running() { [ -n "$(stack "$ID" ps --status running -q openbao-init)" ]; }
# Rename is atomic, so openbao-init waiting on the province side never reads half a file.
write_pki() { stack "$ID" exec -T openbao-init sh -c "cat > /pki/$1.tmp && mv /pki/$1.tmp /pki/$1"; }

[ -f .env.quoc-gia ] || die 'Thiếu .env.quoc-gia: hãy chạy ./scripts/init-instance.sh trước'
[ -f ".env.$ID" ] || die "Thiếu .env.$ID: hãy chạy ./scripts/init-instance.sh trước"
NAME=$(set -a; . "./.env.$ID"; echo "${INSTANCE_NAME:-TP.HCM}")
export ID NAME

running || die "openbao-init của $ID không chạy: hãy chạy docker compose --env-file .env.$ID up -d openbao openbao-init trước"

# openbao-init needs a few seconds to generate the RSA-4096 key behind the CSR.
waited=0
until stack "$ID" exec -T openbao-init test -s /pki/ca.csr; do
  running || die "openbao-init của $ID đã dừng trước khi có CSR"
  [ "$waited" -lt "$CSR_WAIT_SECONDS" ] || die "Hết $CSR_WAIT_SECONDS giây chờ CSR của $ID"
  sleep 2
  waited=$((waited + 2))
done

csr=$(stack "$ID" exec -T openbao-init cat /pki/ca.csr)
# Signs inside the root stack's container, so the root token never reaches this machine's shell.
signed=$(printf '%s\n' "$csr" | stack quoc-gia run --rm --no-deps -T -e ID -e NAME --entrypoint sh openbao-init -c \
  'BAO_TOKEN=$(cat /openbao-init/root-token) bao write -format=json pki-root/root/sign-intermediate csr=- \
    common_name="Tỉnh $NAME (mô phỏng)" organization="VNeGov (mô phỏng)" ou="nha-phat-hanh:$ID" \
    ttl=43800h max_path_length=0 use_csr_values=false')
cert=$(jq -r .data.certificate <<<"$signed")
issuing_ca=$(jq -r .data.issuing_ca <<<"$signed")
root=$(stack quoc-gia run --rm --no-deps -T --entrypoint cat openbao-init /pki/root.pem)
[ "$issuing_ca" = "$root" ] || die 'Gốc đã ký khác /pki/root.pem của stack quoc-gia'

write_pki root.pem <<<"$root"
# Last: this is the file openbao-init waits for.
printf '%s\n%s\n' "$cert" "$root" | write_pki ca-chain.pem

echo "Đã cấp CA cho $ID (mô phỏng)"
