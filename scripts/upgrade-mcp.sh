#!/usr/bin/env bash
# ============================================================================
# VNeGov — Trợ Lý Thủ Tục Số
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
# The MCP plug-in (compose.mcp.yml) needs Keycloak and OpenBao objects the first start did not make on a machine installed
# earlier: the admin client vnegov-guest (it manages the MCP accounts) with its user profile and kv/app secret, the mcp-khach
# and mcp-sua-thu-tuc roles and groups, the mcp client scope, the service client vnegov-mcp and the connector client
# mcp-claude (design D3, D5, D9).
# Safe to run again, it prints one line per change. deploy-prod.sh runs it when MCP is on.
cd "$(dirname "$0")/.."
ENV_FILE=${ENV_FILE:-.env}
set -a; . "./$ENV_FILE"; set +a
# The client secret of vnegov-guest, which the app uses to manage the MCP accounts (it keeps its name for older machines).
: "${GUEST_CLIENT_SECRET:?run ./scripts/init-env.sh first}"
: "${MCP_CLIENT_SECRET:?run ./scripts/init-env.sh first}"
: "${MCP_CONNECTOR_SECRET:?run ./scripts/init-env.sh first}"
# Same default as compose.mcp.yml: the audience tokens must carry, exactly this string.
MCP_PUBLIC_URL=${MCP_PUBLIC_URL:-http://localhost:${GATEWAY_PORT:-9080}/mcp}
dc() { docker compose --env-file "$ENV_FILE" "$@"; }
changed=0
note() { echo "keycloak: $1"; changed=1; }

# Secrets reach the container as bare -e names, never on the host command line. kcadm's own chatter
# (blank lines, "Created new ...") is dropped from stderr so that only this script's change lines remain; errors still show.
kc() { KC_PW=$KEYCLOAK_ADMIN_PASSWORD GUEST_SECRET=$GUEST_CLIENT_SECRET MCP_SECRET=$MCP_CLIENT_SECRET CONNECTOR_SECRET=$MCP_CONNECTOR_SECRET \
  dc exec -T -e KC_PW -e GUEST_SECRET -e MCP_SECRET -e CONNECTOR_SECRET keycloak sh -c "$1" 2> >(sed -E '/^(Logging into .*|Created new .*|)$/d' >&2); }
kc '/opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:8080 --realm master --user admin --password "$KC_PW" >/dev/null'
KCADM=/opt/keycloak/bin/kcadm.sh
get() { kc "$KCADM get $1 -r vnegov"; }
# Sends stdin as the JSON body: kcadm reads it with -f -.
put() { kc "$KCADM update $1 -r vnegov -f -"; }

# The admin client vnegov-guest: a service account that manages users, so the app can make the MCP accounts.
if [ -z "$(kc "$KCADM get clients -r vnegov -q clientId=vnegov-guest --fields id --format csv --noquotes")" ]; then
  # printf is a shell builtin: the secret goes to kcadm through stdin.
  kc "printf '{\"clientId\":\"vnegov-guest\",\"publicClient\":false,\"secret\":\"%s\",\"standardFlowEnabled\":false,\"directAccessGrantsEnabled\":false,\"serviceAccountsEnabled\":true}' \"\$GUEST_SECRET\" | $KCADM create clients -r vnegov -f - >/dev/null"
  note "added client vnegov-guest"
fi
# Run every time: a run that stopped after creating the client still ends up complete.
kc "$KCADM add-roles -r vnegov --uusername service-account-vnegov-guest --cclientid realm-management --rolename manage-users --rolename view-users"
# Keycloak 26 drops attributes the user profile does not declare; the MCP accounts need theirs kept.
profile=$(get users/profile)
if [ "$(jq -r '.unmanagedAttributePolicy // ""' <<<"$profile")" != ADMIN_EDIT ]; then
  jq '.unmanagedAttributePolicy = "ADMIN_EDIT"' <<<"$profile" | dc exec -T keycloak sh -c "cat > /tmp/profile.json"
  kc "$KCADM update users/profile -r vnegov -f /tmp/profile.json && rm /tmp/profile.json"
  note "the user profile keeps unmanaged attributes"
fi

# OpenBao kv/app, with the app's own AppRole (it may update kv/app). The secret id goes through stdin.
app_token=$(printf '{"role_id":"%s","secret_id":"%s"}' "$BAO_APP_ROLE_ID" "$BAO_APP_SECRET_ID" |
  dc exec -T -e BAO_ADDR=http://127.0.0.1:8200 openbao bao write -field=token auth/approle/login -)
bao() { BAO_TOKEN=$app_token dc exec -T -e BAO_TOKEN -e BAO_ADDR=http://127.0.0.1:8200 openbao bao "$@"; }
secrets=$(bao read -format=json kv/data/app | jq '.data.data')
if [ "$(jq -r '.guest_client_secret // ""' <<<"$secrets")" = "" ]; then
  jq '{data: (. + {guest_client_secret: $ENV.GUEST_CLIENT_SECRET})}' <<<"$secrets" | bao write kv/data/app - >/dev/null
  echo "openbao: added guest_client_secret to kv/app"
  # The app reads kv/app at start-up only.
  if dc ps --status running --services | grep -qx app; then dc restart app >/dev/null && echo "app: restarted"; fi
  changed=1
fi

# Role and group: accounts are granted by joining the group, since vnegov-guest cannot read realm roles (design D3).
# mcp-khach is the read-only level; mcp-sua-thu-tuc is the extra level that may edit procedures.
role_group() {
  if ! get roles | jq -e --arg n "$1" '.[] | select(.name == $n)' >/dev/null; then
    kc "$KCADM create roles -r vnegov -s name=$1 -s 'description=$2' >/dev/null"
    note "added role $1"
  fi
  if [ -z "$(kc "$KCADM get groups -r vnegov -q search=$1 -q exact=true --fields id --format csv --noquotes")" ]; then
    kc "$KCADM create groups -r vnegov -s name=$1 >/dev/null"
    note "added group $1 with the $1 role"
  fi
  # Run every time: a run that stopped after creating the group still ends up complete.
  kc "$KCADM add-roles -r vnegov --gname $1 --rolename $1"
}
role_group mcp-khach 'Gọi máy chủ MCP chỉ đọc'
role_group mcp-sua-thu-tuc 'Sửa thủ tục qua máy chủ MCP'

# Client scope mcp: optional, so the MCP audience reaches only tokens that ask for it (design D5).
scope_id() { get client-scopes | jq -r --arg n "$1" '.[] | select(.name == $n) | .id'; }
mcp_scope=$(scope_id mcp)
if [ -z "$mcp_scope" ]; then
  # Applied only when the scope is first created; a scope that already exists keeps the text it has.
  jq -n '{name: "mcp", protocol: "openid-connect", description: "Máy chủ MCP của VNeGov",
    attributes: {"include.in.token.scope": "true", "display.on.consent.screen": "true",
      "consent.screen.text": "Tra cứu dữ liệu của VNeGov và, nếu được cấp quyền, soạn bản nháp thủ tục qua MCP"}}' |
    kc "$KCADM create client-scopes -r vnegov -f - >/dev/null"
  mcp_scope=$(scope_id mcp)
  note "added client scope mcp"
fi
# Creates mapper $1 (JSON) on the mcp scope, or puts its config back when it differs.
scope_mapper() {
  local want=$1 name have
  name=$(jq -r .name <<<"$want")
  have=$(get "client-scopes/$mcp_scope/protocol-mappers/models" | jq --arg n "$name" '.[] | select(.name == $n)')
  if [ -z "$have" ]; then
    kc "$KCADM create client-scopes/$mcp_scope/protocol-mappers/models -r vnegov -f - >/dev/null" <<<"$want"
    note "$2"
  elif [ "$(jq -c --argjson w "$want" '.config as $c | $w.config | with_entries(.value = $c[.key])' <<<"$have")" != "$(jq -c .config <<<"$want")" ]; then
    jq --argjson w "$want" '.config += $w.config' <<<"$have" | put "client-scopes/$mcp_scope/protocol-mappers/models/$(jq -r .id <<<"$have")"
    note "$2"
  fi
}
# Keycloak 26.0.8 ignores the resource parameter (RFC 8707), so the audience comes from this mapper.
scope_mapper "$(jq -n --arg url "$MCP_PUBLIC_URL" '{name: "mcp-audience", protocol: "openid-connect", protocolMapper: "oidc-audience-mapper",
  config: {"included.custom.audience": $url, "access.token.claim": "true", "id.token.claim": "false", "introspection.token.claim": "true"}}')" \
  "the mcp scope adds the audience $MCP_PUBLIC_URL"
# The MCP server reads the account name and the realm roles (mcp-khach, and mcp-sua-thu-tuc for the edit level) from these
# claims. A client registered dynamically gets only the basic scope by default (measured), not profile or roles, so the mcp
# scope carries both claims itself.
scope_mapper '{"name": "mcp-username", "protocol": "openid-connect", "protocolMapper": "oidc-usermodel-attribute-mapper",
  "config": {"user.attribute": "username", "claim.name": "preferred_username", "jsonType.label": "String",
    "access.token.claim": "true", "id.token.claim": "false", "userinfo.token.claim": "false", "introspection.token.claim": "true"}}' \
  "the mcp scope adds preferred_username"
scope_mapper '{"name": "mcp-roles", "protocol": "openid-connect", "protocolMapper": "oidc-usermodel-realm-role-mapper",
  "config": {"claim.name": "realm_access.roles", "multivalued": "true", "jsonType.label": "String",
    "access.token.claim": "true", "id.token.claim": "false", "userinfo.token.claim": "false", "introspection.token.claim": "true"}}' \
  "the mcp scope adds the realm roles"
for role in mcp-khach mcp-sua-thu-tuc; do
  if ! get "client-scopes/$mcp_scope/scope-mappings/realm" | jq -e --arg n "$role" '.[] | select(.name == $n)' >/dev/null; then
    get "roles/$role" | jq '[.]' | kc "$KCADM create client-scopes/$mcp_scope/scope-mappings/realm -r vnegov -f -"
    note "the mcp scope carries the $role role"
  fi
done

client_id() { kc "$KCADM get clients -r vnegov -q clientId=$1 --fields id --format csv --noquotes"; }
# Brings a client's settings back to $2 (a JSON object of top-level fields) when any of them differs.
settle() {
  local id=$1 want=$2 have
  have=$(get "clients/$id")
  if [ "$(jq -c --argjson w "$want" '. as $c | $w | with_entries(.value = $c[.key])' <<<"$have")" != "$(jq -c . <<<"$want")" ]; then
    jq --argjson w "$want" '. + $w' <<<"$have" | put "clients/$id"
    note "reset the settings of client $3"
  fi
}
# Puts the stored secret back when .env holds another one; the value is compared here and never printed.
secret() {
  local id=$1 var=$2
  if [ "$(get "clients/$id/client-secret" | jq -r .value)" != "${!var}" ]; then
    kc "printf '{\"secret\":\"%s\"}' \"\$$3\" | $KCADM update clients/$id -r vnegov -m -f -"
    note "client $4 takes its secret from $ENV_FILE"
  fi
}
# Default and optional scopes a client must have; others the realm added stay.
scopes() {
  local id=$1 kind=$2 name sid
  shift 2
  for name in "$@"; do
    if ! get "clients/$id/$kind-client-scopes" | jq -e --arg n "$name" '.[] | select(.name == $n)' >/dev/null; then
      sid=$(scope_id "$name")
      [ -n "$sid" ] || { echo "keycloak: the realm has no client scope $name" >&2; exit 1; }
      kc "$KCADM update clients/$id/$kind-client-scopes/$sid -r vnegov -n -b '{}'"
      note "client $(get "clients/$id" | jq -r .clientId) has the $kind scope $name"
    fi
  done
}

# vnegov-mcp: the MCP server's own identity, for introspection and for calling the BFF. The BFF's /internal/mcp routes trust
# any token whose azp is vnegov-mcp, so this client must never issue tokens for a person: client credentials only, no roles.
service='{"publicClient": false, "standardFlowEnabled": false, "implicitFlowEnabled": false, "directAccessGrantsEnabled": false,
  "serviceAccountsEnabled": true, "fullScopeAllowed": false, "consentRequired": false}'
id=$(client_id vnegov-mcp)
if [ -z "$id" ]; then
  kc "printf '{\"clientId\":\"vnegov-mcp\",\"name\":\"Máy chủ MCP\",\"secret\":\"%s\"}' \"\$MCP_SECRET\" | $KCADM create clients -r vnegov -f - >/dev/null"
  id=$(client_id vnegov-mcp)
  note "added client vnegov-mcp"
fi
settle "$id" "$service" vnegov-mcp
secret "$id" MCP_CLIENT_SECRET MCP_SECRET vnegov-mcp
sa=$(get "clients/$id/service-account-user" | jq -r .id)
roles=$(get "users/$sa/role-mappings")
extra=$(jq -r '[(.realmMappings // [])[].name | select(. != "default-roles-vnegov")] + [(.clientMappings // {}) | keys[]] | join(" ")' <<<"$roles")
if [ -n "$extra" ]; then
  echo "keycloak: vnegov-mcp must have no roles, but its service account has: $extra (remove them in the admin console)" >&2
  exit 1
fi

# mcp-claude: the client ID and secret a unit types into Claude's connector ("Advanced settings"), the older way to
# connect. Only the mcp-khach and mcp-sua-thu-tuc roles reach its tokens, through the mcp scope; basic gives them a sub,
# so each account has its own rate limit.
connector='{"publicClient": false, "standardFlowEnabled": true, "implicitFlowEnabled": false, "directAccessGrantsEnabled": false,
  "serviceAccountsEnabled": false, "fullScopeAllowed": false, "frontchannelLogout": false,
  "redirectUris": ["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"], "webOrigins": []}'
id=$(client_id mcp-claude)
if [ -z "$id" ]; then
  kc "printf '{\"clientId\":\"mcp-claude\",\"name\":\"Claude (MCP)\",\"secret\":\"%s\"}' \"\$CONNECTOR_SECRET\" | $KCADM create clients -r vnegov -f - >/dev/null"
  id=$(client_id mcp-claude)
  note "added client mcp-claude"
fi
settle "$id" "$connector" mcp-claude
if [ "$(get "clients/$id" | jq -r '.attributes["pkce.code.challenge.method"] // ""')" != S256 ]; then
  get "clients/$id" | jq '.attributes["pkce.code.challenge.method"] = "S256"' | put "clients/$id"
  note "client mcp-claude requires PKCE (S256)"
fi
secret "$id" MCP_CONNECTOR_SECRET CONNECTOR_SECRET mcp-claude
scopes "$id" default basic profile roles
scopes "$id" optional mcp offline_access

# Keycloak 26 drops attributes the user profile does not declare; MCP accounts keep donvi and mcp_account (design C5).
profile=$(get users/profile)
if [ "$(jq -r '.unmanagedAttributePolicy // ""' <<<"$profile")" != ADMIN_EDIT ]; then
  jq '.unmanagedAttributePolicy = "ADMIN_EDIT"' <<<"$profile" | put users/profile
  note "the user profile keeps unmanaged attributes"
fi

# Anonymous dynamic client registration (Claude and ChatGPT), on unless MCP_ALLOW_DCR=false (design D9). The realm's own policy
# components are edited in place, none is added or removed.
policies=$(kc "$KCADM get components -r vnegov -q type=org.keycloak.services.clientregistration.policy.ClientRegistrationPolicy" |
  jq '[.[] | select(.subType == "anonymous")]')
# Sets config $2 (JSON) on the anonymous policy whose provider is $1.
policy() {
  local current
  current=$(jq --arg p "$1" '.[] | select(.providerId == $p)' <<<"$policies")
  [ -n "$current" ] || { echo "keycloak: the realm has no anonymous $1 registration policy" >&2; exit 1; }
  # Keycloak keeps multi-valued config as a set, so the lists are compared sorted.
  if [ "$(jq -c --argjson w "$2" '.config as $c | $w | with_entries(.value = ($c[.key] // [] | sort))' <<<"$current")" != \
    "$(jq -c 'map_values(sort)' <<<"$2")" ]; then
    jq --argjson w "$2" '.config += $w' <<<"$current" | put "components/$(jq -r .id <<<"$current")"
    note "$3"
  fi
}
if [ "${MCP_ALLOW_DCR:-true}" = true ]; then
  # The host check stays "false": Claude registers from Anthropic's servers, not from the claude.ai host, so "true"
  # would refuse it. The redirect URIs still have to sit under a trusted host (client-uris-must-match).
  policy trusted-hosts '{"trusted-hosts": ["chatgpt.com", "claude.ai", "claude.com"],
    "host-sending-registration-request-must-match": ["false"], "client-uris-must-match": ["true"]}' \
    "anonymous registration accepts redirects to chatgpt.com, claude.ai and claude.com only"
  policy allowed-client-templates '{"allowed-client-scopes": ["mcp"], "allow-default-scopes": ["true"]}' \
    "registered clients may ask for the mcp scope only"
  policy max-clients '{"max-clients": ["50"]}' "at most 50 clients may register"
  # Registered clients get the realm's default scopes; basic gives their tokens a sub.
  if ! get default-default-client-scopes | jq -e '.[] | select(.name == "basic")' >/dev/null; then
    kc "$KCADM update default-default-client-scopes/$(scope_id basic) -r vnegov -n -b '{}'"
    note "new clients get the basic scope"
  fi
elif jq -e '.[] | select(.providerId == "trusted-hosts") | .config["trusted-hosts"] // [] | index("chatgpt.com")' <<<"$policies" >/dev/null; then
  # Turned off again: Keycloak's own defaults, which trust no host.
  policy trusted-hosts '{"trusted-hosts": [], "host-sending-registration-request-must-match": ["true"], "client-uris-must-match": ["true"]}' \
    "anonymous registration trusts no host again"
fi

[ "$changed" = 1 ] || echo "MCP access already set up"
