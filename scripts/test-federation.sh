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

NATIONAL_REF=2.000815/quoc-gia@1.0.0
HCM_REF=2.000815/hcm@1.0.0
DONG_NAI_REF=2.000815/dong-nai@1.0.0
DONG_NAI_WARD=26068 # ward_code of canbo.dongnai in platform/keycloak/realm-dong-nai.json
HCM=http://localhost:8100
DONG_NAI=http://localhost:8200
HCM_ALIAS=http://app-hcm:8000
MAX_INSTALL_MS=30000
INSTALL_STEPS='fetch verify schema compose guards deploy ledger'
UNREACHABLE='Không kết nối được'

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() { echo "FAIL $1"; exit 1; }
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else fail "$1 (expected $2, got $3)"; fi; }
stack() { local id=$1; shift; docker compose --env-file ".env.$id" "$@"; }
sql() { stack "$1" exec -T postgres psql -U postgres -tAc "$2"; }
token() { # <keycloak port> <user> <id>
  curl -sf --max-time 10 "http://localhost:$1/realms/vnegov/protocol/openid-connect/token" -d grant_type=password -d client_id=vnegov-web \
    -d "username=$2" --data-urlencode "password=$(grep '^DEMO_USER_PASSWORD=' ".env.$3" | cut -d= -f2-)" | jq -r .access_token
}
get() { curl -s --max-time 120 -H "Authorization: Bearer $2" "$1/api$3"; } # app token path
post() { curl -s --max-time 120 -H "Authorization: Bearer $2" -H 'Content-Type: application/json' -d "$4" "$1/api$3"; } # app token path body
put() { curl -s --max-time 120 -X PUT -H "Authorization: Bearer $2" -H 'Content-Type: application/json' -d "$4" "$1/api$3"; } # app token path body
upload() { curl -s --max-time 120 -H "Authorization: Bearer $2" -H 'Content-Type: application/gzip' --data-binary "@$3" "$1/api/packages/upload${4:-}"; } # app token file [query]
# Prints true, or the refused line so a failed check shows why.
finished() { tail -1 "$1" | jq -c 'if .done then true else . end'; }
services_hash() { sql dong-nai "select md5(string_agg(s::text, '|' order by code)) from api.services s"; }
refusals() { sql dong-nai "select count(*) from api.package_events where kind = 'tu-choi'"; }

# The app listens before it seeds, and the national source row is written by the last startup step.
wait_ready() { # <id> <app> <keycloak port> <user>
  local bearer
  for _ in $(seq 200); do
    bearer=$(token "$3" "$4" "$1" 2>/dev/null) || bearer=
    if [ -n "$bearer" ] && get "$2" "$bearer" /sources | jq -e 'any(.[]?; .publisher_id? == "quoc-gia")' >/dev/null 2>&1; then
      echo "ok   $1 is ready"
      return
    fi
    sleep 3
  done
  fail "$1 is not ready after 10 minutes, read: docker compose --env-file .env.$1 logs app"
}

# First, because a fresh clone has no .env.<id> and compose refuses a missing env file; existing files are kept as they are.
./scripts/init-instance.sh

echo "This wipes the data of the hcm and dong-nai demo stacks (volumes pgdata, s3data, jwks of each)."
for id in hcm dong-nai; do
  stack "$id" rm -sf
  docker volume rm -f "${id}_pgdata" "${id}_s3data" "${id}_jwks" >/dev/null
done

for id in quoc-gia hcm dong-nai; do stack "$id" up -d --build; done

wait_ready hcm "$HCM" 8180 quantri
wait_ready dong-nai "$DONG_NAI" 8280 quantri.dongnai
hcm=$(token 8180 quantri hcm)
dongnai=$(token 8280 quantri.dongnai dong-nai)
check "Đồng Nai starts without the procedure" 0 "$(sql dong-nai "select count(*) from api.services where code = '2.000815'")"

fingerprint=$(post "$DONG_NAI" "$dongnai" /sources/preview "{\"url\":\"$HCM_ALIAS\"}" | jq -r .fingerprint)
check "Đồng Nai adds the TP.HCM source" hcm "$(post "$DONG_NAI" "$dongnai" /sources "{\"url\":\"$HCM_ALIAS\",\"fingerprint\":\"$fingerprint\"}" | jq -r .publisher_id)"

post "$HCM" "$hcm" /sources/refresh '{}' >/dev/null
check "TP.HCM pulls the national package" "$NATIONAL_REF" "$(post "$HCM" "$hcm" /packages/pull "{\"ref\":\"$NATIONAL_REF\"}" | jq -r .ref)"

# The hcm stack seeds 2.000815 unpackaged; publishing it in the Studio builds it on the national package just pulled.
hcm=$(token 8180 quantri hcm)
check "TP.HCM locks the national fields in the Studio" true "$(get "$HCM" "$hcm" /designer/services | jq '.[] | select(.code == "2.000815") | .package.locked | index("processingTime") != null')"
check "TP.HCM publishes its package from the Studio" "$HCM_REF" "$(post "$HCM" "$hcm" /designer/services/2.000815/publish '{}' | jq -r .ref)"

post "$DONG_NAI" "$dongnai" /sources/refresh '{}' > "$work/sources.json"
check "both sources are healthy" "hcm quoc-gia" "$(jq -r '[.[] | select(.last_error == null and .last_ok_at != null) | .publisher_id] | sort | join(" ")' "$work/sources.json")"

stack quoc-gia stop

post "$DONG_NAI" "$dongnai" /sources/refresh '{}' > "$work/sources.json"
check "national source reports the outage" "$UNREACHABLE" "$(jq -r '.[] | select(.publisher_id == "quoc-gia") | .last_error' "$work/sources.json")"
check "TP.HCM source stays healthy" null "$(jq -r '.[] | select(.publisher_id == "hcm") | .last_error' "$work/sources.json")"
check "the TP.HCM package is listed" 1 "$(get "$DONG_NAI" "$dongnai" /packages | jq --arg ref "$HCM_REF" '[.packages[] | select(.ref == $ref and .trusted)] | length')"

dongnai=$(token 8280 quantri.dongnai dong-nai)
post "$DONG_NAI" "$dongnai" /packages/install "{\"ref\":\"$HCM_REF\"}" > "$work/install.ndjson"
check "Đồng Nai installs the package" true "$(finished "$work/install.ndjson")"
check "all seven steps ran" "$INSTALL_STEPS" "$(jq -r 'select(.status == "done") | .step' "$work/install.ndjson" | xargs)"
ms=$(tail -1 "$work/install.ndjson" | jq .ms)
check "install under $MAX_INSTALL_MS ms (took $ms ms)" true "$(jq -n --argjson ms "$ms" --argjson max "$MAX_INSTALL_MS" '($ms | type) == "number" and $ms < $max')"
check "procedure is public on Đồng Nai" 1 "$(curl -s --max-time 30 "$DONG_NAI/public/services" | jq '[.[] | select(.code == "2.000815")] | length')"
catalog=$(curl -s --max-time 30 "$DONG_NAI/packages/catalog.jsonld")
check "Đồng Nai keeps the national base" 1 "$(jq --arg ref "$NATIONAL_REF" '[."dcat:dataset"[] | select(."x:ref" == $ref)] | length' <<<"$catalog")"
check "Đồng Nai keeps the TP.HCM package" 1 "$(jq --arg ref "$HCM_REF" '[."dcat:dataset"[] | select(."x:ref" == $ref)] | length' <<<"$catalog")"

# Đồng Nai shortens one step of the flow by an hour, so the total stays within the deadline, and publishes its own package.
dongnai=$(token 8280 quantri.dongnai dong-nai)
row=$(get "$DONG_NAI" "$dongnai" /designer/services | jq -c '.[] | select(.code == "2.000815")')
edited=$(jq -c '(.draft // .jsonld) + {"x:flow": (.flow | .[0].so_gio -= 1)}' <<<"$row")
check "Đồng Nai saves the shorter step" true "$(put "$DONG_NAI" "$dongnai" /designer/services/2.000815 "$edited" | jq .saved)"
check "Đồng Nai publishes its own package" "$DONG_NAI_REF" "$(post "$DONG_NAI" "$dongnai" /designer/services/2.000815/publish '{}' | jq -r .ref)"
check "the running flow has the new hours" "$(jq '."x:flow"[0].so_gio' <<<"$edited")" "$(sql dong-nai "select jsonld->'x:flow'->0->'so_gio' from api.services where code = '2.000815'")"
catalog=$(curl -s --max-time 30 "$DONG_NAI/packages/catalog.jsonld")
check "Đồng Nai lists its own package" 1 "$(jq --arg ref "$DONG_NAI_REF" '[."dcat:dataset"[] | select(."x:ref" == $ref)] | length' <<<"$catalog")"
check "its manifest names the TP.HCM package it came from" "$HCM_REF" "$(stack dong-nai exec -T app node --input-type=module -e '
import { readPackage } from "./server/package.js"
const res = await fetch("http://localhost:8000/packages/2.000815-dong-nai-1.0.0.tar.gz")
if (!res.ok) throw new Error(`package: HTTP ${res.status}`)
process.stdout.write(String(readPackage(Buffer.from(await res.arrayBuffer())).manifest.dua_tren.tinh))
')"

# A citizen of Đồng Nai files a request in the ward of the Đồng Nai officer.
dan=$(token 8280 dan.dongnai dong-nai)
form=$(get "$DONG_NAI" "$dan" /services | jq -c '.[] | select(.code == "2.000815") | .form')
values=$(jq -c '[.[] | select(.writable)] | map({key: .id, value: (if .type == "long" then 1 else "Giấy khai sinh" end)}) | from_entries' <<<"$form")
filed=$(post "$DONG_NAI" "$dan" /requests "{\"serviceCode\":\"2.000815\",\"wardCode\":\"$DONG_NAI_WARD\",\"values\":$values}")
check "a citizen files a request in a Đồng Nai ward" true "$(jq 'has("processInstanceId")' <<<"$filed")"

services_before=$(services_hash)
refusals_before=$(refusals)
# The manifest and its signature stay valid; one byte of a listed file changes and the tar is rebuilt around it.
stack dong-nai exec -T app node --input-type=module -e '
import { LIMITS } from "./server/package.js"
import { packTar, unpackTar } from "./server/tar.js"
const res = await fetch("http://localhost:8000/packages/2.000815-hcm-1.0.0.tar.gz")
if (!res.ok) throw new Error(`package: HTTP ${res.status}`)
const files = unpackTar(Buffer.from(await res.arrayBuffer()), { maxBytes: LIMITS.unpacked })
files.get("luong.yaml")[0] ^= 1
process.stdout.write(packTar([...files]).toString("base64"))
' | base64 -d > "$work/tampered.tar.gz"
dongnai=$(token 8280 quantri.dongnai dong-nai)
refused=$(upload "$DONG_NAI" "$dongnai" "$work/tampered.tar.gz" | tail -1)
check "tampered package is refused" false "$(jq .done <<<"$refused")"
check "refusal names the changed file" true "$(jq '.message | contains("luong.yaml")' <<<"$refused")"
check "services did not change" "$services_before" "$(services_hash)"
check "ledger records the refusal" "$((refusals_before + 1))" "$(refusals)"
check "ledger chain holds" true "$(sql dong-nai "select api.verify_package_ledger() ->> 'ok'")"

# Đồng Nai goes back to the TP.HCM package it replaced, takes the procedure down, and installs it again; requests already filed go on.
dongnai=$(token 8280 quantri.dongnai dong-nai)
running() { sql dong-nai "select package_ref from api.installations where service_code = '2.000815'"; }
events() { sql dong-nai "select count(*) from api.package_events where kind = '$1'"; }
check "Đồng Nai rolls back to the TP.HCM package" "$HCM_REF" "$(post "$DONG_NAI" "$dongnai" /packages/rollback '{"code":"2.000815"}' | jq -r .ref)"
check "the TP.HCM package runs again" "$HCM_REF" "$(running)"
check "ledger records the rollback" 1 "$(events quay-lai)"
check "Đồng Nai removes the procedure" '{}' "$(post "$DONG_NAI" "$dongnai" /packages/remove '{"code":"2.000815"}' | jq -c .)"
check "procedure is gone from the public catalogue" 0 "$(curl -s --max-time 30 "$DONG_NAI/public/services" | jq '[.[] | select(.code == "2.000815")] | length')"
check "the removal is in the ledger" 1 "$(events go)"
check "ledger chain holds after removal" true "$(sql dong-nai "select api.verify_package_ledger() ->> 'ok'")"
check "the package stays in storage" 1 "$(sql dong-nai "select count(*) from api.packages where code = '2.000815' and publisher_id = 'hcm'")"
check "the citizen still sees the request filed before" true "$(get "$DONG_NAI" "$(token 8280 dan.dongnai dong-nai)" /requests | jq 'length >= 1')"
post "$DONG_NAI" "$dongnai" /packages/install "{\"ref\":\"$HCM_REF\"}" > "$work/reinstall.ndjson"
check "the same version installs again after the removal" true "$(finished "$work/reinstall.ndjson")"
check "procedure is public again" 1 "$(curl -s --max-time 30 "$DONG_NAI/public/services" | jq '[.[] | select(.code == "2.000815")] | length')"
check "a fresh install has no previous version to go back to" true "$(post "$DONG_NAI" "$dongnai" /packages/rollback '{"code":"2.000815"}' | jq '.message | contains("chưa có bản trước")')"
check "the refused rollback changed nothing" "$HCM_REF" "$(running)"

echo "PASS: Đồng Nai installed $HCM_REF in $ms ms with the national source stopped"
