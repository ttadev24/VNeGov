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
# Sets up guest accounts on a machine that was installed before them: Keycloak imports its realm and
# OpenBao writes kv/app on the first start only. Safe to run again; deploy-prod.sh runs it on every deploy.
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE=${ENV_FILE:-.env}
set -a; . "./$ENV_FILE"; set +a
: "${GUEST_CLIENT_SECRET:?run ./scripts/init-env.sh first}"
dc() { docker compose --env-file "$ENV_FILE" "$@"; }
changed=0

# Keycloak, as its admin. Passwords go through the container environment, not the host command line.
kc() { dc exec -T -e KC_PW="$KEYCLOAK_ADMIN_PASSWORD" -e GUEST_SECRET="$GUEST_CLIENT_SECRET" keycloak sh -c "$1"; }
kc '/opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:8080 --realm master --user admin --password "$KC_PW" >/dev/null'
KCADM=/opt/keycloak/bin/kcadm.sh
if [ -z "$(kc "$KCADM get clients -r vnegov -q clientId=vnegov-guest --fields id --format csv --noquotes")" ]; then
  kc "$KCADM create clients -r vnegov -s clientId=vnegov-guest -s publicClient=false -s \"secret=\$GUEST_SECRET\" \
    -s standardFlowEnabled=false -s directAccessGrantsEnabled=false -s serviceAccountsEnabled=true >/dev/null"
  kc "$KCADM add-roles -r vnegov --uusername service-account-vnegov-guest --cclientid realm-management --rolename manage-users --rolename view-users"
  echo "keycloak: added client vnegov-guest"
  changed=1
fi
# Guests are made in the khach group, which carries the citizen role (vnegov-guest cannot read realm roles itself).
if [ -z "$(kc "$KCADM get groups -r vnegov -q search=khach -q exact=true --fields id --format csv --noquotes")" ]; then
  kc "$KCADM create groups -r vnegov -s name=khach >/dev/null 2>&1"
  kc "$KCADM add-roles -r vnegov --gname khach --rolename citizen"
  echo "keycloak: added group khach with the citizen role"
  changed=1
fi
# Keycloak 26 drops attributes the user profile does not declare; guests need expires_at kept.
profile=$(kc "$KCADM get users/profile -r vnegov")
if [ "$(jq -r '.unmanagedAttributePolicy // ""' <<<"$profile")" != ADMIN_EDIT ]; then
  jq '.unmanagedAttributePolicy = "ADMIN_EDIT"' <<<"$profile" | dc exec -T keycloak sh -c "cat > /tmp/profile.json"
  kc "$KCADM update users/profile -r vnegov -f /tmp/profile.json && rm /tmp/profile.json"
  echo "keycloak: the user profile keeps unmanaged attributes"
  changed=1
fi

# OpenBao kv/app, with the app's own AppRole (it may update kv/app). The secret id goes through stdin.
app_token=$(printf '{"role_id":"%s","secret_id":"%s"}' "$BAO_APP_ROLE_ID" "$BAO_APP_SECRET_ID" |
  dc exec -T -e BAO_ADDR=http://127.0.0.1:8200 openbao bao write -field=token auth/approle/login -)
bao() { BAO_TOKEN=$app_token dc exec -T -e BAO_TOKEN -e BAO_ADDR=http://127.0.0.1:8200 openbao bao "$@"; }
secrets=$(bao read -format=json kv/data/app | jq '.data.data')
if [ "$(jq -r '.guest_client_secret // ""' <<<"$secrets")" = "" ]; then
  jq --arg s "$GUEST_CLIENT_SECRET" '{data: (. + {guest_client_secret: $s})}' <<<"$secrets" | bao write kv/data/app - >/dev/null
  echo "openbao: added guest_client_secret to kv/app"
  # The app reads kv/app at start-up only.
  if dc ps --status running --services | grep -qx app; then dc restart app >/dev/null && echo "app: restarted"; fi
  changed=1
fi

[ "$changed" = 1 ] || echo "guest accounts already set up"
