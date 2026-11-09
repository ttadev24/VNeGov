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
# Keycloak imports its realm on the first start only, so a machine installed before the Bộ role gets the role and the
# Bộ accounts here. Safe to run again. deploy-prod.sh does not run it: an operator runs it by hand on a running stack.
cd "$(dirname "$0")/.."
ENV_FILE=${ENV_FILE:-.env}
set -a; . "./$ENV_FILE"; set +a
: "${DEMO_USER_PASSWORD:?run ./scripts/init-env.sh first}"
REALM_FILE=${REALM_FILE:-./platform/keycloak/realm-vnegov.json}
dc() { docker compose --env-file "$ENV_FILE" "$@"; }
did=()

# Keycloak, as its admin. The password reaches the container as a bare -e name (value from this script's environment),
# so it is not on the host command line; inside the container kcadm still takes it as an argument.
kc() { KC_PW=$KEYCLOAK_ADMIN_PASSWORD dc exec -T -e KC_PW keycloak sh -c "$1"; }
kc '/opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:8080 --realm master --user admin --password "$KC_PW" >/dev/null'
KCADM=/opt/keycloak/bin/kcadm.sh

# Read before the loop: a jq failure inside `for ... in $(...)` would be ignored and the run would report nothing to do.
users=$(jq -r '.users[] | select((.realmRoles // []) | index("designer-bo")) | .username' "$REALM_FILE")
[ -n "$users" ] || { echo "no user with the designer-bo role in $REALM_FILE" >&2; exit 1; }

# Each lookup is read into a variable first: an empty answer means "absent" only when the call itself succeeded, and
# Keycloak's own error stays on stderr instead of being read as an answer.
roles=$(kc "$KCADM get-roles -r vnegov --fields name --format csv --noquotes") || { echo "keycloak: could not list the roles of realm vnegov" >&2; exit 1; }
if ! grep -qx designer-bo <<<"$roles"; then
  kc "$KCADM create roles -r vnegov -s name=designer-bo -s 'description=Quản trị quy trình cấp Bộ: chỉ xem và chạy thử trong Xưởng'"
  echo "keycloak: added role designer-bo"; did+=("created role designer-bo")
fi
for u in $users; do
  # The name goes into a shell command inside the container.
  [[ $u =~ ^[a-z.]+$ ]] || { echo "unexpected user name in $REALM_FILE: $u" >&2; exit 1; }
  id=$(kc "$KCADM get users -r vnegov -q username=$u -q exact=true --fields id --format csv --noquotes") || { echo "keycloak: could not look up user $u" >&2; exit 1; }
  if [ -z "$id" ]; then
    # The password is read by jq from the environment and goes to kcadm on stdin: never on a command line.
    jq --arg u "$u" '.users[] | select(.username == $u) | del(.realmRoles) | .credentials = [{type: "password", value: $ENV.DEMO_USER_PASSWORD, temporary: false}]' "$REALM_FILE" |
      dc exec -T keycloak sh -c "$KCADM create users -r vnegov -f - >/dev/null"
    echo "keycloak: added user $u"; did+=("created user $u")
  fi
  # Checked on every run, also for a user that already existed: a run that stopped after creating the user still ends
  # up complete, and the summary says whether the role was granted now.
  held=$(kc "$KCADM get-roles -r vnegov --uusername $u --fields name --format csv --noquotes") || { echo "keycloak: could not read the roles of user $u" >&2; exit 1; }
  if ! grep -qx designer-bo <<<"$held"; then
    kc "$KCADM add-roles -r vnegov --uusername $u --rolename designer-bo"
    echo "keycloak: granted designer-bo to $u"; did+=("granted designer-bo to $u")
  fi
done

if [ "${#did[@]}" -eq 0 ]; then
  echo "Bộ/Sở roles already set up"
else
  printf -v summary '%s; ' "${did[@]}"
  echo "Bộ/Sở roles set up: ${summary%; }"
fi
