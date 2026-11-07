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

umask 077
rand() { head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24; }

# Run on its own network so the stacks can reach each other by name, not through host ports.
docker network create vnegov-federation >/dev/null 2>&1 || true

gpu=""
docker info 2>/dev/null | grep -q nvidia && gpu=":app/compose.gpu.yml"

# add_key <id> <KEY=value>: appends a key the file lacks and leaves every key already there alone.
add_key() {
  local key=${2%%=*}
  grep -q "^$key=" ".env.$1" && return
  # A hand-edited file may end without a newline; appending then would glue two keys together.
  [ -z "$(tail -c1 ".env.$1")" ] || echo >> ".env.$1"
  echo "$2" >> ".env.$1"
  echo ".env.$1: added $key"
}

create_env() {
  local id=$1 app=$2 kc=$3 gw=$4 s3=$5
  cat > ".env.$id" <<EOF
COMPOSE_PROJECT_NAME=$id
APP_PORT=$app
KEYCLOAK_PORT=$kc
GATEWAY_PORT=$gw
S3_PORT=$s3
KEYCLOAK_PUBLIC_URL=http://localhost:$kc
APP_PUBLIC_URL=http://localhost:$app
PUBLIC_URL=http://localhost:$app
INSTANCE_ID=$id

POSTGRES_PASSWORD=$(rand)
AUTHENTICATOR_PASSWORD=$(rand)
KEYCLOAK_DB_PASSWORD=$(rand)
KEYCLOAK_ADMIN_PASSWORD=$(rand)
GATEWAY_CLIENT_SECRET=$(rand)
BFF_CLIENT_SECRET=$(rand)
DEMO_USER_PASSWORD=$(rand)
FLOWABLE_DB_PASSWORD=$(rand)
FLOWABLE_ADMIN_PASSWORD=$(rand)
PACKAGE_SIGNING_SEED=$(head -c 32 /dev/urandom | base64)

LLM_MODEL=qwen3:4b-instruct
EMBED_MODEL=bge-m3
OLLAMA_NUM_PARALLEL=1
LLM_CONCURRENCY=1
EOF
  # Quoted: the value has a space, and the scripts `source` this file.
  local pw; pw=$(grep '^FLOWABLE_ADMIN_PASSWORD=' ".env.$id" | cut -d= -f2-)
  echo "FLOWABLE_BASIC_AUTH=\"Basic $(printf 'rest-admin:%s' "$pw" | base64 -w0)\"" >> ".env.$id"
  echo ".env.$id ready"
}

# make_env <id> <app port> <keycloak port> <gateway port> <s3 port> [extra lines]
# An existing file is never rewritten; only the keys it lacks are added.
make_env() {
  local id=$1 app=$2 kc=$3 gw=$4 s3=$5 extra=${6:-} line
  if [ -e ".env.$id" ]; then echo ".env.$id kept"; else create_env "$id" "$app" "$kc" "$gw" "$s3"; fi
  add_key "$id" "COMPOSE_PROJECT_NAME=$id"
  add_key "$id" "OPENBAO_SEAL_KEY=$(head -c 32 /dev/urandom | base64 | tr -d '\n')"
  add_key "$id" "BAO_APP_ROLE_ID=$(rand)"
  add_key "$id" "BAO_APP_SECRET_ID=$(rand)"
  while IFS= read -r line; do
    [ -z "$line" ] || add_key "$id" "$line"
  done <<< "$extra"
}

# One AppRole per province, created by quoc-gia's OpenBao on its first start (platform/openbao/quoc-gia/federation.hcl).
make_env quoc-gia 8300 8380 9380 8633 "COMPOSE_FILE=compose.source.yml
SOURCE_PORT=8300
BAO_FEDERATION_ROLE_ID_HCM=$(rand)
BAO_FEDERATION_SECRET_ID_HCM=$(rand)
BAO_FEDERATION_ROLE_ID_DONG_NAI=$(rand)
BAO_FEDERATION_SECRET_ID_DONG_NAI=$(rand)"

# The provinces pin the national root; it exists once quoc-gia's OpenBao has configured itself.
docker compose --env-file .env.quoc-gia up -d --wait openbao
root=
for _ in $(seq 30); do
  root=$(docker compose --env-file .env.quoc-gia exec -T openbao wget -qO- http://127.0.0.1:8200/v1/pki-root/ca/pem 2>/dev/null | sed '/-----/d' | tr -d '\r\n') || root=
  [ -n "$root" ] && break
  sleep 1
done
[ -n "$root" ] || { echo "Không đọc được gốc từ OpenBao của quoc-gia: docker compose --env-file .env.quoc-gia logs openbao" >&2; exit 1; }
for id in hcm dong-nai; do
  pinned=$(grep '^TRUST_ROOTS=' ".env.$id" 2>/dev/null | cut -d= -f2-) || pinned=
  if [ -n "$pinned" ] && [ "$pinned" != "$root" ]; then
    echo "Cảnh báo: TRUST_ROOTS trong .env.$id khác gốc hiện tại của quoc-gia (OpenBao quoc-gia đã được tạo lại?)." >&2
    echo "  CA của tỉnh sẽ không lên được gốc mới. Xem docs/guides/nhieu-instance.md, mục «Cây chứng thư liên thông»." >&2
  fi
done
federation() { # <HCM|DONG_NAI, the key suffix in .env.quoc-gia>: the lines a province needs to have its CA signed
  printf 'OPENBAO_OWNS_ROOT=false\nBAO_FEDERATION_URL=http://openbao-quoc-gia:8200\nBAO_FEDERATION_ROLE_ID=%s\nBAO_FEDERATION_SECRET_ID=%s\nTRUST_ROOTS=%s' \
    "$(grep "^BAO_FEDERATION_ROLE_ID_$1=" .env.quoc-gia | cut -d= -f2-)" \
    "$(grep "^BAO_FEDERATION_SECRET_ID_$1=" .env.quoc-gia | cut -d= -f2-)" "$root"
}

# The provinces pin the national source's public key. The seed reaches the container through
# the environment, not the command line, so it never shows in a process list.
seed=$(grep '^PACKAGE_SIGNING_SEED=' .env.quoc-gia | cut -d= -f2-)
national_key=$(SEED=$seed docker run --rm -e SEED node:22.23.4-alpine node -e "
const c = require('crypto')
const pkcs8 = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), Buffer.from(process.env.SEED, 'base64')])
const key = c.createPrivateKey({ key: pkcs8, format: 'der', type: 'pkcs8' })
console.log(c.createPublicKey(key).export({ format: 'der', type: 'spki' }).subarray(12).toString('base64'))
")
national="NATIONAL_SOURCE_URL=http://quoc-gia:8000
NATIONAL_PUBLIC_KEY=$national_key"

make_env hcm 8100 8180 9180 8433 "COMPOSE_FILE=docker-compose.yml:app/compose.yml$gpu:compose.instance.yml
$national
$(federation HCM)"

make_env dong-nai 8200 8280 9280 8533 'COMPOSE_FILE=docker-compose.yml:app/compose.yml:compose.instance.yml:compose.no-llm.yml
REALM_FILE=./platform/keycloak/realm-dong-nai.json
AREAS_FILE=areas-dong-nai.csv
SEED_SERVICES=false
LLM_URL=http://ollama-shared:11434/v1
INSTANCE_NAME="Đồng Nai"
INSTANCE_PROVINCE_CODE=75
INSTANCE_PROVINCE_NAME="Tỉnh Đồng Nai"
INSTANCE_PLACE="Tỉnh Đồng Nai"
'"$national
$(federation DONG_NAI)"
