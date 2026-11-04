#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
# End-to-end check through the app API (Tier 2 -> gateway -> Tier 1): roles, ward claim and the public verify route.
# Later tasks extend it with the filing, officer and assistant flows.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a

PUB=http://localhost:8000
APP=$PUB/api
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (expected $2, got $3)"; fail=1; fi; }
token() {
  curl -sf http://localhost:8080/realms/dxos/protocol/openid-connect/token -d grant_type=password \
    -d client_id=dxos-web -d "username=$1" --data-urlencode "password=$DEMO_USER_PASSWORD" | jq -r .access_token
}
call() { curl -s -H "Authorization: Bearer ${tokens[$1]}" "$APP$2"; } # user path

declare -A tokens
tokens[an]=$(token dan.an)
tokens[saigon]=$(token canbo.saigon)
tokens[quantri]=$(token quantri)

# The app answers only after the platform is up.
for _ in $(seq 60); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer ${tokens[an]}" "$APP/me")" = 200 ] && break
  sleep 3
done

check "citizen role" citizen "$(call an /me | jq -r '.roles[] | select(. == "citizen")')"
check "citizen has no ward" null "$(call an /me | jq -r '.wardCode')"
check "officer role" officer "$(call saigon /me | jq -r '.roles[] | select(. == "officer")')"
check "officer ward comes from the token" 26740 "$(call saigon /me | jq -r '.wardCode')"
check "designer role" designer "$(call quantri /me | jq -r '.roles[] | select(. == "designer")')"
check "citizen is not an officer" 0 "$(call an /me | jq '[.roles[] | select(. == "officer" or . == "designer")] | length')"
check "app API needs a login" 401 "$(curl -s -o /dev/null -w '%{http_code}' "$APP/me")"
check "encoded /api path still needs a login" 401 "$(curl -s -o /dev/null -w '%{http_code}' "$PUB/%61pi/me")"
check "encoded upload path still needs a login" 401 "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: text/plain' -d x "$PUB/%61pi/files")"
check "citizen cannot revoke" 403 "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "Authorization: Bearer ${tokens[an]}" \
  -H 'Content-Type: application/json' -d '{"reason":"x"}' "$APP/documents/$(cat /proc/sys/kernel/random/uuid)/revoke")"
check "verify: unknown id" khong-ton-tai "$(curl -s "$PUB/public/verify/$(cat /proc/sys/kernel/random/uuid)" | jq -r .status)"
check "verify: malformed id" khong-ton-tai "$(curl -s "$PUB/public/verify/not-a-uuid" | jq -r .status)"
check "verify page is served without login" 200 "$(curl -s -o /dev/null -w '%{http_code}' "$PUB/v/$(cat /proc/sys/kernel/random/uuid)")"
check "linked data: legacy ward is replaced" true "$(curl -s -H 'Accept: application/ld+json' "$PUB/id/legacy-area/26740" | jq 'has("isReplacedBy")')"
check "linked data: new ward lists what it replaces" true "$(curl -s "$PUB/id/area/26740?format=jsonld" | jq '.replaces | any(endswith("/id/legacy-area/26740"))')"
check "linked data: unknown ward" 404 "$(curl -s -o /dev/null -w '%{http_code}' -H 'Accept: application/ld+json' "$PUB/id/area/00000")"
check "linked data: browser gets the app page" text/html "$(curl -s -o /dev/null -w '%{content_type}' -H 'Accept: text/html' "$PUB/id/area/26740" | cut -d';' -f1)"

# Assistant: a cited answer or a referral are both acceptable here (quality is measured by the eval set).
ask=$(curl -s -X POST -H 'Content-Type: application/json' "$PUB/public/ask" \
  -d '{"question":"Tôi ở phường Bến Nghé quận 1, làm giấy khai sinh cho con cần gì?"}')
check "assistant: cited answer or referral" true "$(jq '(.kind == "answer" and (.citations | length > 0)) or .kind == "referred"' <<<"$ask")"
check "assistant: question too long" 400 "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
  -d "{\"question\":\"$(printf 'x%.0s' $(seq 501))\"}" "$PUB/public/ask")"
codes=$(for _ in $(seq 11); do curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'Content-Type: application/json' -d '{}' "$PUB/public/ask"; done)
check "assistant: rate limited within a minute" 429 "$(tail -1 <<<"$codes")"

exit $fail
