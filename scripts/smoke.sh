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
cd "$(dirname "$0")/.."
ENV_FILE=${ENV_FILE:-.env} # another env file to test a stack started from it
set -a; . "./$ENV_FILE"; set +a

GW=http://localhost:${GATEWAY_PORT:-9080}
TOKEN_URL=http://localhost:${KEYCLOAK_PORT:-8080}/realms/vnegov/protocol/openid-connect/token
fail=0
check() { # name expected actual
  if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (expected $2, got $3)"; fail=1; fi
}
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

user=$(curl -sf "$TOKEN_URL" -d grant_type=password -d client_id=vnegov-web -d username=chuyenvien.an \
  --data-urlencode "password=$DEMO_USER_PASSWORD" | jq -r .access_token)
head_user=$(curl -sf "$TOKEN_URL" -d grant_type=password -d client_id=vnegov-web -d username=lanhdao.so \
  --data-urlencode "password=$DEMO_USER_PASSWORD" | jq -r .access_token)
svc=$(curl -sf "$TOKEN_URL" -d grant_type=client_credentials -d client_id=vnegov-bff \
  --data-urlencode "client_secret=$BFF_CLIENT_SECRET" | jq -r .access_token)
check "identity: user gets a token" true "$([ -n "$user" ] && [ "$user" != null ] && echo true)"
check "identity: the department leader gets a token" true "$([ -n "$head_user" ] && [ "$head_user" != null ] && echo true)"
check "identity: platform service gets a token" true "$([ -n "$svc" ] && [ "$svc" != null ] && echo true)"

# Flowable needs about a minute after `docker compose up`.
for _ in $(seq 60); do
  [ "$(code -H "Authorization: Bearer $svc" "$GW/workflow/repository/deployments")" = 200 ] && break
  sleep 3
done

# Tier 1 alone (CI) runs no app, and the checks that need it are skipped.
app_running=$(docker compose --env-file "$ENV_FILE" ps --status running --services | grep -qx app && echo true || echo false)

# The app deploys its two approval processes (app/processes) a moment after it starts, so these are waited for.
process_count() { curl -s -H "Authorization: Bearer $svc" "$GW/workflow/repository/process-definitions?key=$1&latest=true" | jq -r '.total // 0'; }
if [ "$app_running" = true ]; then
  for key in vong-tra-loi duyet-ban-thao; do
    for _ in $(seq 40); do [ "$(process_count "$key")" -ge 1 ] && break; sleep 3; done
    check "workflow: the $key process is deployed" 1 "$(process_count "$key")"
  done
  # The latest answer loop is the one with the Làm rõ stage: its two user tasks, the officer's and the citizen's. Right after an
  # upgrade the definition of the release before is still the latest until the app has deployed the new file, so this is waited for.
  clarify_steps() {
    local loop
    loop=$(curl -s -H "Authorization: Bearer $svc" "$GW/workflow/repository/process-definitions?key=vong-tra-loi&latest=true" | jq -r '.data[0].id // empty')
    curl -s -H "Authorization: Bearer $svc" "$GW/workflow/repository/process-definitions/$loop/resourcedata" | grep -oE '<userTask id="(lam-ro|cho-nguoi-dan)"' | sort -u | wc -l | tr -d ' '
  }
  for _ in $(seq 40); do [ "$(clarify_steps)" = 2 ] && break; sleep 3; done
  check "workflow: the latest vong-tra-loi has the lam-ro and cho-nguoi-dan steps" 2 "$(clarify_steps)"
else
  echo "ok   workflow: process checks skipped, the app is not running"
fi

check "gateway: /data without token is rejected" 401 "$(code "$GW/data/")"
check "gateway: /workflow without token is rejected" 401 "$(code "$GW/workflow/repository/deployments")"
check "gateway: forged token is rejected" 401 "$(code -H "Authorization: Bearer x${user:1}" "$GW/data/")"
check "gateway: user token cannot call /workflow" 403 "$(code -H "Authorization: Bearer $user" "$GW/workflow/repository/deployments")"
b64url() { base64 -w0 | tr '+/' '-_' | tr -d '='; }
claims=$(cut -d. -f2 <<<"$user" | tr '_-' '/+'); claims="$claims$(printf '%*s' $(( (4 - ${#claims} % 4) % 4 )) '' | tr ' ' '=')"
fake_azp=$(cut -d. -f1 <<<"$user").$(base64 -d <<<"$claims" | jq -c '.azp="vnegov-bff"' | b64url).$(cut -d. -f3 <<<"$user")
check "gateway: user token with forged azp cannot call /workflow" 401 "$(code -H "Authorization: Bearer $fake_azp" "$GW/workflow/repository/deployments")"
check "data: auto API (OpenAPI) via gateway" 200 "$(code -H "Authorization: Bearer $user" "$GW/data/")"
check "data: platform service token is accepted by PostgREST (role app_service)" 200 \
  "$(code -H "Authorization: Bearer $svc" "$GW/data/")"
check "workflow: Flowable via gateway (service token)" 200 "$(code -H "Authorization: Bearer $svc" "$GW/workflow/repository/deployments")"

# The MCP plug-in (compose.mcp.yml) is optional. Off, its gateway route cannot resolve the mcp name and answers 503 while the
# other routes keep working; on, the MCP server itself turns away a call without a token and says where to log in.
if docker compose --env-file "$ENV_FILE" ps --status running --services | grep -qx mcp; then
  mcp_401=$(curl -s -o /dev/null -D - -X POST "$GW/mcp" | tr -d '\r')
  check "mcp: /mcp without token is rejected by the MCP server" 401 "$(awk 'NR == 1 {print $2}' <<<"$mcp_401")"
  check "mcp: the 401 names the resource metadata" true "$(grep -qi '^www-authenticate: Bearer .*resource_metadata=' <<<"$mcp_401" && echo true)"
else
  # Just after mcp stops, a gateway worker may still hold its old address for a few seconds (platform/apisix/apisix.yaml).
  for _ in $(seq 10); do mcp_off=$(code -X POST "$GW/mcp"); [ "$mcp_off" = 503 ] && break; sleep 1; done
  check "mcp: off, the gateway answers /mcp with 503" 503 "$mcp_off"
  check "mcp: off, /data still answers through the gateway" 200 "$(code -H "Authorization: Bearer $user" "$GW/data/")"
fi

bao() { docker compose --env-file "$ENV_FILE" exec -T openbao wget -qO- "http://127.0.0.1:8200/v1/$1"; }
check "vault: OpenBao is initialized and unsealed" "true false" "$(bao sys/health | jq -r '"\(.initialized) \(.sealed)"')"
# The app's own AppRole: the secret goes through stdin and the token through the environment, never argv.
app_token=$(printf '{"role_id":"%s","secret_id":"%s"}' "$BAO_APP_ROLE_ID" "$BAO_APP_SECRET_ID" |
  docker compose --env-file "$ENV_FILE" exec -T -e BAO_ADDR=http://127.0.0.1:8200 openbao bao write -field=token auth/approle/login -)
app_bao() { BAO_TOKEN=$app_token docker compose --env-file "$ENV_FILE" exec -T -e BAO_TOKEN -e BAO_ADDR=http://127.0.0.1:8200 openbao bao "$@" 2>&1; }
check "vault: the app logs in with its AppRole" true "$(app_bao token lookup -format=json | jq '.data.policies | index("vnegov-app") != null')"
check "vault: the app reads its system secrets from kv/app" "bff_client_secret guest_client_secret s3_access_key s3_secret_key" "$(app_bao read -format=json kv/data/app | jq -r '.data.data | keys | join(" ")')"

# S3 needs the app's signed identity, which reaches the attachments bucket only (docker-compose.yml, storage).
S3="http://localhost:${S3_PORT:-8333}"
s3() { curl -s --aws-sigv4 'aws:amz:us-east-1:s3' --user "$S3_ACCESS_KEY:$S3_SECRET_KEY" "$@"; }
object="smoke/hello-$RANDOM.txt"
echo hello | s3 -o /dev/null -X PUT --data-binary @- "$S3/attachments/$object"
check "storage: S3 put/get with the app identity" hello "$(s3 "$S3/attachments/$object")"
check "storage: S3 refuses an unsigned request" 403 "$(code "$S3/attachments/$object")"
check "storage: S3 refuses a wrong secret" 403 "$(code --aws-sigv4 'aws:amz:us-east-1:s3' --user "$S3_ACCESS_KEY:not-the-secret" "$S3/attachments/$object")"
check "storage: the app identity cannot create another bucket" 403 "$(s3 -o /dev/null -w '%{http_code}' -X PUT "$S3/smoke-$RANDOM")"
s3 -o /dev/null -X DELETE "$S3/attachments/$object"

# The app gets its secrets from OpenBao, so none of them sits in its container environment.
if [ "$app_running" = true ]; then
  app_env=$(docker compose --env-file "$ENV_FILE" exec -T app printenv)
  for name in BFF_CLIENT_SECRET GUEST_CLIENT_SECRET S3_ACCESS_KEY S3_SECRET_KEY; do
    check "secrets: $name is not in the app container" 0 "$(grep -c "^$name=" <<<"$app_env" || true)"
  done
fi

# Speech recognition is optional (compose.no-voice.yml); when it runs it must be healthy.
if docker compose --env-file "$ENV_FILE" ps --status running --services | grep -qx asr; then
  health() { docker compose --env-file "$ENV_FILE" ps asr --format '{{.Health}}'; }
  for _ in $(seq 20); do [ "$(health)" != starting ] && break; sleep 3; done # a fresh asr container needs up to a minute
  check "voice: speech recognition is healthy" healthy "$(health)"
else
  echo "ok   voice: skipped, asr is not running"
fi

# Reading aloud is optional too (compose.no-voice.yml); when tts runs it must be healthy.
if docker compose --env-file "$ENV_FILE" ps --status running --services | grep -qx tts; then
  health() { docker compose --env-file "$ENV_FILE" ps tts --format '{{.Health}}'; }
  for _ in $(seq 30); do [ "$(health)" != starting ] && break; sleep 3; done # a fresh tts container loads about 1 GB of model first
  check "voice: text-to-speech is healthy" healthy "$(health)"
else
  echo "ok   voice: skipped, tts is not running"
fi

# Document reading is optional (compose.no-ocr.yml); when ocr runs it must be healthy and the portal status must list it.
ocr_status_url=http://localhost:${APP_PORT:-8000}/public/status
if docker compose --env-file "$ENV_FILE" ps --status running --services | grep -qx ocr; then
  health() { docker compose --env-file "$ENV_FILE" ps ocr --format '{{.Health}}'; }
  for _ in $(seq 20); do [ "$(health)" != starting ] && break; sleep 3; done # a fresh ocr container takes a few seconds to start
  check "ocr: document reading is healthy" healthy "$(health)"
  if [ "$app_running" = true ]; then
    ocr_state() { curl -s "$ocr_status_url" | jq -r '.services[] | select(.id == "ocr") | .state'; }
    for _ in $(seq 10); do [ "$(ocr_state)" = up ] && break; sleep 3; done # the status is cached for 30 seconds
    check "ocr: the portal status shows it up" up "$(ocr_state)"
  fi
else
  echo "ok   ocr: skipped, ocr is not running"
  if [ "$app_running" = true ]; then
    check "ocr: the portal status lists it" 1 "$(curl -s "$ocr_status_url" | jq '[.services[] | select(.id == "ocr")] | length')"
  fi
fi

exit $fail
