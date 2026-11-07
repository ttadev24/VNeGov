#!/bin/sh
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
set -eu
umask 077

PKI_DIR=${PKI_DIR:-/pki}
INIT_DIR=${INIT_DIR:-/openbao-init}
PKI_MODE=${PKI_MODE:-don}
PKI_WAIT_SECONDS=${PKI_WAIT_SECONDS:-300}
INSTANCE_ID=${INSTANCE_ID:-hcm}
INSTANCE_NAME=${INSTANCE_NAME:-TP.HCM}
PKI_BASE_URL=${PKI_BASE_URL:-http://localhost:8000}
BFF_CLIENT_SECRET=${BFF_CLIENT_SECRET:-}
ORGANIZATION='VNeGov (mô phỏng)'
SEAL_MISMATCH='OpenBao vẫn khoá: OPENBAO_SEAL_KEY không khớp khoá đã dùng lúc khởi tạo'
READY_ATTEMPTS=60
UNSEAL_ATTEMPTS=15

case $PKI_MODE in
  goc)
    root_cn='VNeGov Gốc Quốc gia (mô phỏng)'
    ca_cn='Bộ Tư pháp (mô phỏng)'
    ;;
  don)
    root_cn="VNeGov Gốc tự cấp $INSTANCE_NAME (mô phỏng)"
    ca_cn="Tỉnh $INSTANCE_NAME (mô phỏng)"
    ;;
  tinh) ca_cn="Tỉnh $INSTANCE_NAME (mô phỏng)" ;;
  *) echo "PKI_MODE không hợp lệ: $PKI_MODE (goc, tinh hoặc don)" >&2; exit 1 ;;
esac

fail() { echo "$1" >&2; exit 1; }

# bao status exits 2 on a sealed server, which still counts as an answer.
read_status() {
  rc=0
  status=$(bao status -format=json 2>/dev/null) || rc=$?
  [ "$rc" -eq 0 ] || [ "$rc" -eq 2 ]
}
status_field() { printf '%s\n' "$status" | sed -n "s/.*\"$1\": *\([a-z]*\).*/\1/p"; }

# bao list exits 2 both on an empty list and on a failed call; only the empty list prints {}.
# Reading a failure as "no issuer" would generate a second root.
has_issuer() {
  rc=0
  issuers=$(bao list -format=json "$1/issuers") || rc=$?
  [ "$rc" -ne 0 ] || return 0
  [ "$issuers" != '{}' ] || return 1
  fail "Không đọc được danh sách issuer của $1"
}

has_mount() { bao secrets list -format=json | grep -q "\"$1/\":"; }

set_urls() {
  bao write "$1/config/urls" issuing_certificates="$2/ca.pem" crl_distribution_points="$2/crl" >/dev/null
  bao write "$1/config/crl" expiry=168h auto_rebuild=true >/dev/null
}

# The umask hides secrets; these files are public and the app reads them as uid 1000.
write_public() {
  printf '%s\n' "$2" > "$PKI_DIR/$1"
  chmod 644 "$PKI_DIR/$1"
}

make_csr() {
  csr=$(bao write -field=csr pki/intermediate/generate/internal common_name="$ca_cn" key_type=rsa key_bits=4096)
  write_public ca.csr "$csr"
}

make_root() {
  root=$(bao write -field=certificate pki-root/root/generate/internal \
    common_name="$root_cn" organization="$ORGANIZATION" key_type=rsa key_bits=4096 ttl=87600h max_path_length=2)
  write_public root.pem "$root"
}

sign_here() {
  cert=$(bao write -field=certificate pki-root/root/sign-intermediate csr=@"$PKI_DIR/ca.csr" \
    common_name="$ca_cn" organization="$ORGANIZATION" ou="nha-phat-hanh:$INSTANCE_ID" \
    ttl=43800h max_path_length=0 use_csr_values=false)
  write_public ca-chain.pem "$cert
$(cat "$PKI_DIR/root.pem")"
}

wait_for_chain() {
  waited=0
  until [ -s "$PKI_DIR/ca-chain.pem" ]; do
    [ "$waited" -lt "$PKI_WAIT_SECONDS" ] || fail "Hết $PKI_WAIT_SECONDS giây chờ lễ cấp. Chạy ./scripts/pki-ceremony.sh $INSTANCE_ID rồi chạy lại docker compose --env-file .env.$INSTANCE_ID up -d"
    sleep 2
    waited=$((waited + 2))
  done
}

# Only the CA certificate goes in: the root has no key in this mount, so importing it would
# leave an issuer that cannot sign the CRL. The default is pinned because /v1/pki/crl and
# pki/ca/pem serve the default issuer.
load_chain() {
  sed '/-----END CERTIFICATE-----/q' "$PKI_DIR/ca-chain.pem" | bao write pki/intermediate/set-signed certificate=- >/dev/null
  issuer=$(bao list -format=json pki/issuers | sed -n 's/.*"\([0-9a-f-]\{36\}\)".*/\1/p')
  bao write pki/config/issuers default="$issuer" >/dev/null
}

write_role() {
  name=$1
  shift
  bao write "pki/roles/$name" key_type=rsa key_bits=2048 ttl=8760h max_ttl=8760h \
    organization="$ORGANIZATION" ou="nha-phat-hanh:$INSTANCE_ID,vai-tro:$name" \
    allow_any_name=true enforce_hostnames=false allow_ip_sans=false \
    server_flag=false client_flag=false key_usage=DigitalSignature,ContentCommitment "$@" >/dev/null
}

rotate_app_token() {
  [ ! -s "$INIT_DIR/app-accessor" ] || bao token revoke -accessor "$(cat "$INIT_DIR/app-accessor")" >/dev/null
  # Without the default policy: the app has exactly what app-policy.hcl lists, nothing on sys/* (ADR 0014).
  created=$(bao token create -orphan -no-default-policy -policy=app -period=768h -format=json)
  printf '%s' "$created" | sed -n 's/.*"client_token": *"\([^"]*\)".*/\1/p' | tr -d '\n' > "$PKI_DIR/app-token.tmp"
  chmod 600 "$PKI_DIR/app-token.tmp"
  # A dev-server run is not root and its reader is the same user.
  [ "$(id -u)" -ne 0 ] || chown 1000:1000 "$PKI_DIR/app-token.tmp"
  mv "$PKI_DIR/app-token.tmp" "$PKI_DIR/app-token"
  printf '%s' "$created" | sed -n 's/.*"accessor": *"\([^"]*\)".*/\1/p' > "$INIT_DIR/app-accessor"
}

mkdir -p "$PKI_DIR" "$INIT_DIR"

attempt=0
until read_status; do
  attempt=$((attempt + 1))
  [ "$attempt" -lt "$READY_ATTEMPTS" ] || fail "OpenBao không trả lời sau $READY_ATTEMPTS giây"
  sleep 1
done

if [ "$(status_field initialized)" = false ]; then
  bao operator init -recovery-shares=1 -recovery-threshold=1 -format=json > "$INIT_DIR/init.json"
  sed -n 's/.*"root_token": *"\([^"]*\)".*/\1/p' "$INIT_DIR/init.json" > "$INIT_DIR/root-token"
fi

# The static seal unseals by itself, a moment after init or after start.
attempt=0
until read_status && [ "$(status_field sealed)" = false ]; do
  attempt=$((attempt + 1))
  [ "$attempt" -lt "$UNSEAL_ATTEMPTS" ] || fail "$SEAL_MISMATCH"
  sleep 1
done

BAO_TOKEN=${BAO_TOKEN:-$(cat "$INIT_DIR/root-token")}
export BAO_TOKEN

[ "$PKI_MODE" = tinh ] || has_mount pki-root || bao secrets enable -path=pki-root -max-lease-ttl=87600h pki
has_mount pki || bao secrets enable -path=pki -max-lease-ttl=43800h pki
has_mount kv || bao secrets enable -path=kv -version=2 kv

[ "$PKI_MODE" = tinh ] || set_urls pki-root "$PKI_BASE_URL/pki/root"
set_urls pki "$PKI_BASE_URL/pki/$INSTANCE_ID"

if [ "$PKI_MODE" != tinh ] && ! has_issuer pki-root; then
  make_root
fi

if ! has_issuer pki; then
  # Never regenerate an existing CSR: a ceremony may be signing it, and the key would change.
  [ -s "$PKI_DIR/ca.csr" ] || make_csr
  if [ "$PKI_MODE" = tinh ]; then wait_for_chain; else sign_here; fi
  load_chain
fi

write_role goi
write_role giay 'allowed_serial_numbers=phuong:*'

bao policy write app "$(dirname "$0")/app-policy.hcl" >/dev/null

[ -z "$BFF_CLIENT_SECRET" ] || printf '%s' "$BFF_CLIENT_SECRET" | bao kv put -mount=kv app/bff client_secret=- >/dev/null

rotate_app_token

echo "OpenBao sẵn sàng: chế độ $PKI_MODE"
