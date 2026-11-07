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
# bash 3.2 (the one macOS ships) splits a JSON body such as {"a":1,"b":2} inside "$(...)" at its comma; stop before any volume is wiped.
if [ "${BASH_VERSINFO[0]}" -lt 4 ]; then echo "Cần bash 4 trở lên (bash hiện tại: $BASH_VERSION). Trên macOS: brew install bash" >&2; exit 2; fi
cd "$(dirname "$0")/.."

NATIONAL_REF=2.000815/quoc-gia@1.0.0
HCM_REF=2.000815/hcm@1.0.0
DONG_NAI_REF=2.000815/dong-nai@1.0.0
NATIONAL_NEXT_REF=2.000815/quoc-gia@2.0.0
NEXT_RELEASES=data/national/releases-2.json # national 1.0.0 as before, plus 2.0.0 with the deadline cut from P1D (7.5 hours) to PT4H
FLOW_GUARD='Tổng số giờ của luồng (7.5) vượt thời hạn giải quyết (4 giờ)'
DONG_NAI_WARD=26068 # ward_code of the Đồng Nai staff accounts in platform/keycloak/realm-dong-nai.json
HCM=http://localhost:8100
DONG_NAI=http://localhost:8200
HCM_ALIAS=http://app-hcm:8000
DONG_NAI_ALIAS=http://app-dong-nai:8000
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

# quoc-gia's OpenBao is kept: it holds the root pinned in TRUST_ROOTS of .env.hcm and .env.dong-nai.
echo "This wipes the data of the hcm and dong-nai demo stacks (volumes pgdata, s3data, jwks, openbao of each)."
for id in hcm dong-nai; do
  stack "$id" rm -sf
  docker volume rm -f "${id}_pgdata" "${id}_s3data" "${id}_jwks" "${id}_openbao" >/dev/null
done

for id in quoc-gia hcm dong-nai; do stack "$id" up -d --build; done

wait_ready hcm "$HCM" 8180 quantri
wait_ready dong-nai "$DONG_NAI" 8280 quantri.dongnai
# The certificate tree is built after the national source row is written, so it may answer 503 for a moment.
pki_get() { # <base url> <file> <out>
  for _ in $(seq 60); do
    [ "$(curl -s -o "$3" -w '%{http_code}' --max-time 10 "$1/pki/$2")" = 200 ] && return
    sleep 2
  done
  fail "$1/pki/$2 does not answer 200"
}
subject() { openssl x509 -in "$1" -noout -subject -nameopt utf8,sep_comma_plus; }
serial() { openssl x509 -in "$1" -noout -serial; }
pki_get http://localhost:8300 goc.crt "$work/goc-quoc-gia.pem"
for id in hcm dong-nai; do
  port=$([ "$id" = hcm ] && echo 8100 || echo 8200)
  pki_get "http://localhost:$port" goc.crt "$work/goc-$id.pem"
  pki_get "http://localhost:$port" tinh.crt "$work/tinh-$id.pem"
done
check "pki: the three instances serve the same root" 1 "$(sha256sum "$work"/goc-*.pem | awk '{print $1}' | sort -u | wc -l | xargs)"
check "pki: the TP.HCM CA chains to the national root" OK "$(openssl verify -CAfile "$work/goc-quoc-gia.pem" "$work/tinh-hcm.pem" | awk '{print $2}')"
check "pki: the Đồng Nai CA chains to the national root" OK "$(openssl verify -CAfile "$work/goc-quoc-gia.pem" "$work/tinh-dong-nai.pem" | awk '{print $2}')"
check "pki: the TP.HCM CA is named for it" true "$(subject "$work/tinh-hcm.pem" | grep -qF 'CA TP.HCM (mô phỏng)' && echo true || echo false)"
check "pki: the Đồng Nai CA is named for it" true "$(subject "$work/tinh-dong-nai.pem" | grep -qF 'CA Đồng Nai (mô phỏng)' && echo true || echo false)"
check "pki: the TP.HCM CA carries its URI" URI:urn:vnegov:tinh:hcm "$(openssl x509 -in "$work/tinh-hcm.pem" -noout -ext subjectAltName | tail -1 | xargs)"
check "pki: the Đồng Nai CA carries its URI" URI:urn:vnegov:tinh:dong-nai "$(openssl x509 -in "$work/tinh-dong-nai.pem" -noout -ext subjectAltName | tail -1 | xargs)"
# The TP.HCM AppRole passes the policy for its own URI (the dummy CSR then fails with 400, so nothing is issued) and not for Đồng Nai's.
sign_as_hcm() { # <uri> [JSON merged into the body, null drops a key]: prints the status quoc-gia's OpenBao gives
  local extra='{}'
  [ -z "${2:-}" ] || extra=$2
  stack hcm exec -T -e URI="$1" -e EXTRA="$extra" app node -e '
const body = { csr: "not a csr", common_name: "CA TP.HCM (mô phỏng)", uri_sans: process.env.URI, ttl: "43800h", format: "pem", use_csr_values: false, max_path_length: "0" }
const merged = Object.fromEntries(Object.entries({ ...body, ...JSON.parse(process.env.EXTRA) }).filter(([, v]) => v !== null))
const bao = (path, body, token) => fetch(`${process.env.BAO_FEDERATION_URL}/v1/${path}`, {
  method: "POST", headers: { "Content-Type": "application/json", ...(token ? { "X-Vault-Token": token } : {}) }, body: JSON.stringify(body),
})
const main = async () => {
  const login = await (await bao("auth/approle/login", { role_id: process.env.BAO_FEDERATION_ROLE_ID, secret_id: process.env.BAO_FEDERATION_SECRET_ID })).json()
  process.stdout.write(String((await bao("pki-root/root/sign-intermediate", merged, login.auth.client_token)).status))
}
main()
'
}
check "pki: the TP.HCM AppRole may ask for its own URI" 400 "$(sign_as_hcm urn:vnegov:tinh:hcm)"
check "pki: the TP.HCM AppRole cannot ask for the Đồng Nai URI" 403 "$(sign_as_hcm urn:vnegov:tinh:dong-nai)"
check "pki: the TP.HCM AppRole cannot take the CSR values" 403 "$(sign_as_hcm urn:vnegov:tinh:hcm '{"use_csr_values":true}')"
check "pki: the TP.HCM AppRole cannot lift the path length" 403 "$(sign_as_hcm urn:vnegov:tinh:hcm '{"max_path_length":"1"}')"
check "pki: the TP.HCM AppRole cannot leave the path length out" 403 "$(sign_as_hcm urn:vnegov:tinh:hcm '{"max_path_length":null}')"
check "pki: the TP.HCM AppRole cannot ask for another name" 403 "$(sign_as_hcm urn:vnegov:tinh:hcm '{"common_name":"CA Đồng Nai (mô phỏng)"}')"
check "pki: the TP.HCM CA cannot sign another CA" true "$(openssl x509 -in "$work/tinh-hcm.pem" -noout -ext basicConstraints | grep -q 'CA:TRUE, pathlen:0' && echo true || echo false)"
# The CSR of the publisher key is only generated, not stored; the refused signing issues nothing.
check "pki: the TP.HCM CA refuses a Đồng Nai publisher name" "400 not valid for this role" "$(stack hcm exec -T app node -e '
const bao = (path, body, token) => fetch(`${process.env.OPENBAO_URL}/v1/${path}`, {
  method: "POST", headers: { "Content-Type": "application/json", ...(token ? { "X-Vault-Token": token } : {}) }, body: JSON.stringify(body),
})
const main = async () => {
  const token = (await (await bao("auth/approle/login", { role_id: process.env.BAO_APP_ROLE_ID, secret_id: process.env.BAO_APP_SECRET_ID })).json()).auth.client_token
  const { csr } = (await (await bao("transit/keys/nha-phat-hanh-hcm/csr", {}, token)).json()).data
  const res = await bao("pki-tinh/sign/vnegov-la", { csr, common_name: "Sở Tư pháp Đồng Nai", uri_sans: "urn:vnegov:nha-phat-hanh:dong-nai", ttl: "1h" }, token)
  const errors = (await res.json()).errors ?? []
  process.stdout.write(`${res.status} ${errors.some((e) => e.includes("not valid for this role")) ? "not valid for this role" : errors.join("; ")}`)
}
main()
')"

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

# A province restarts on its own: its CA is already in its OpenBao, and the root it trusts is in .env.
stack hcm restart app >/dev/null 2>&1
pki_get "$HCM" tinh.crt "$work/tinh-hcm-2.pem"
check "pki: TP.HCM restarts without the national instance" running "$(docker inspect -f '{{.State.Status}}' "$(stack hcm ps -q app)")"
check "pki: TP.HCM keeps its CA across the restart" "$(serial "$work/tinh-hcm.pem")" "$(serial "$work/tinh-hcm-2.pem")"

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

# A citizen of Đồng Nai files a request in the ward of the Đồng Nai staff.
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

# The national law shortens the deadline: Đồng Nai fits its flow, upgrades, schedules, lets the ticker upgrade, goes back and removes.
# Requests filed before each of these go on to the leader's signature.
# Dates come from PostgreSQL: `date -d` is GNU-only and stops the script on macOS.
vn_date() { sql dong-nai "select ((now() at time zone 'Asia/Ho_Chi_Minh')::date + $1)::text"; }
today=$(vn_date 0)
yesterday=$(vn_date -1)
later=$(vn_date 30)
designer() { token 8280 quantri.dongnai dong-nai; }
uri() { jq -rn --arg v "$1" '$v | @uri'; }
send() { curl -s -o "$work/reply.json" -w '%{http_code}' --max-time 120 -H "Authorization: Bearer $2" -H 'Content-Type: application/json' -d "$4" "$1/api$3"; } # app token path body: prints the status, the body is in reply.json
file_request() { post "$DONG_NAI" "$(token 8280 dan.dongnai dong-nai)" /requests "{\"serviceCode\":\"2.000815\",\"wardCode\":\"$DONG_NAI_WARD\",\"values\":$values}" | jq -r '.processInstanceId // empty'; }
request_status() { get "$DONG_NAI" "$(token 8280 dan.dongnai dong-nai)" /requests | jq -r --arg p "$1" '.[] | select(.process_instance_id == $p) | .status'; }
task_of() { # user pid key: waits up to 3 minutes, past the 2-minute AI timer, for this task of the request
  local t
  for _ in $(seq 90); do
    t=$(get "$DONG_NAI" "$(token 8280 "$1" dong-nai)" /tasks | jq -r --arg p "$2" --arg k "$3" '.[]? | select(.processInstanceId == $p and .taskDefinitionKey == $k) | .id')
    [ -n "$t" ] && { echo "$t"; return; }
    sleep 2
  done
}
receive() { send "$DONG_NAI" "$(token 8280 motcua.dongnai dong-nai)" "/tasks/$(task_of motcua.dongnai "$1" tiep-nhan)" '{"decision":"tiep-nhan"}'; } # pid
# The appraiser sends the request on and the leader signs it: prints both statuses.
approve() { # pid appraisal-task
  local appraised
  appraised=$(send "$DONG_NAI" "$(token 8280 congchuc.dongnai dong-nai)" "/tasks/$2" '{"decision":"chuyen-ky"}')
  echo "$appraised $(send "$DONG_NAI" "$(token 8280 lanhdao.dongnai dong-nai)" "/tasks/$(task_of lanhdao.dongnai "$1" ky)" '{"decision":"duyet"}')"
}
flow_hours() { sql dong-nai "select string_agg(s->>'so_gio', ' ' order by n) from api.services, jsonb_array_elements(jsonld->'x:flow') with ordinality as f(s, n) where code = '2.000815'"; }
draft_hours() { sql dong-nai "select string_agg(s->>'so_gio', ' ' order by n) from api.services, jsonb_array_elements(draft->'x:flow') with ordinality as f(s, n) where code = '2.000815'"; }
flowable() { stack dong-nai exec -T postgres psql -U postgres -d flowable -tAc "$1"; }
# The newest write of the worker variables on a process instance; a run after it must write them again to count.
worker_at() { flowable "select coalesce(max(last_updated_time_)::text, '-infinity') from act_hi_varinst where proc_inst_id_ = '$1' and name_ in ('aiNotes', 'workerError')"; }
worker_vars() { flowable "select string_agg(name_, ' ' order by name_) from act_hi_varinst where proc_inst_id_ = '$1' and name_ in ('aiNotes', 'workerError') and last_updated_time_ > '$2'"; }
installation() { sql dong-nai "select concat_ws(' ', package_ref, national_ref, coalesce(scheduled, '-'), coalesce(scheduled_from::text, '-')) from api.installations where service_code = '2.000815'"; }
based_on_national() { sql dong-nai "select based_on->>'quoc_gia' from api.packages where code = '2.000815' and publisher_id = 'dong-nai' and version = '$1'"; }
# An error reply is not a list, and must not pass for "no update" in the check that expects none.
update_to() {
  local reply
  reply=$(get "$DONG_NAI" "$(designer)" /packages/updates)
  jq -e 'type == "array"' <<<"$reply" >/dev/null 2>&1 || fail "the updates reply is not a list: $reply"
  jq -r '.[] | select(.code == "2.000815" and .kind == "national") | "\(.current) \(.target)"' <<<"$reply"
}

check "Đồng Nai runs the TP.HCM flow of 2 + 3.5 + 2 hours" "$HCM_REF|2 3.5 2" "$(running)|$(flow_hours)"
pid=$(file_request)
check "a citizen files a request before the law changes" true "$([ -n "$pid" ] && echo true || echo false)"
check "motcua.dongnai receives it" 200 "$(receive "$pid")"
review=$(task_of congchuc.dongnai "$pid" tham-dinh)
check "congchuc.dongnai has the request to appraise" true "$([ -n "$review" ] && echo true || echo false)"

NATIONAL_RELEASES=$NEXT_RELEASES stack quoc-gia up -d --force-recreate
# The source listens a moment after its container starts.
for _ in $(seq 30); do
  post "$DONG_NAI" "$(designer)" /sources/refresh '{}' > "$work/sources.json"
  jq -e '.[] | select(.publisher_id == "quoc-gia") | .last_error == null' "$work/sources.json" >/dev/null && break
  sleep 2
done
check "the national source is back" null "$(jq -r '.[] | select(.publisher_id == "quoc-gia") | .last_error' "$work/sources.json")"
check "Đồng Nai sees the national update" "$NATIONAL_REF $NATIONAL_NEXT_REF" "$(update_to)"

dongnai=$(designer)
get "$DONG_NAI" "$dongnai" "/packages/compare?a=$(uri "$HCM_REF")&b=$(uri "$NATIONAL_NEXT_REF")" > "$work/compare.json"
check "the comparison shows the national deadline change" "P1D PT4H" "$(jq -r '.changes.national[] | select(.field == "processingTime") | "\(.before) \(.after)"' "$work/compare.json")"
check "the comparison guards the 8-hour flow" "$FLOW_GUARD" "$(jq -r '.guards | join("; ")' "$work/compare.json")"
check "the preview guards it too" "$FLOW_GUARD" "$(get "$DONG_NAI" "$dongnai" "/packages/preview?code=2.000815&target=$(uri "$NATIONAL_NEXT_REF")" | jq -r '.guards | join("; ")')"
services_before=$(services_hash)
refusals_before=$(refusals)
check "the upgrade is refused" 400 "$(send "$DONG_NAI" "$dongnai" /packages/upgrade "{\"code\":\"2.000815\",\"target\":\"$NATIONAL_NEXT_REF\",\"from\":\"$today\"}")"
check "the refusal names the guard" "$FLOW_GUARD" "$(jq -r '.errors | join("; ")' "$work/reply.json")"
check "the refused upgrade installs nothing" "$HCM_REF|$services_before" "$(running)|$(services_hash)"
check "the ledger records the refused upgrade" "$((refusals_before + 1))" "$(refusals)"

# The designer fits the flow into the new 4 hours in the Studio; the release still builds on the national 1.0.0 it runs.
row=$(get "$DONG_NAI" "$dongnai" /designer/services | jq -c '.[] | select(.code == "2.000815")')
edited=$(jq -c '(.draft // .jsonld) + {"x:flow": (.flow | .[0].so_gio = 1 | .[1].so_gio = 2 | .[2].so_gio = 1)}' <<<"$row")
check "Đồng Nai saves a 4-hour flow" true "$(put "$DONG_NAI" "$dongnai" /designer/services/2.000815 "$edited" | jq .saved)"
check "Đồng Nai publishes the 4-hour flow" 2.000815/dong-nai@1.1.0 "$(post "$DONG_NAI" "$dongnai" /designer/services/2.000815/publish '{}' | jq -r .ref)"
check "the release keeps the national 1.0.0" "2.000815/dong-nai@1.1.0 $NATIONAL_REF - -|1 2 1" "$(installation)|$(flow_hours)"
upgrades_before=$(events nang-cap)
check "Đồng Nai upgrades to the national 2.0.0" 2.000815/dong-nai@1.2.0 "$(post "$DONG_NAI" "$(designer)" /packages/upgrade "{\"code\":\"2.000815\",\"target\":\"$NATIONAL_NEXT_REF\",\"from\":\"$today\"}" | jq -r .ref)"
check "the upgrade runs on the national 2.0.0" "2.000815/dong-nai@1.2.0 $NATIONAL_NEXT_REF - -|$NATIONAL_NEXT_REF" "$(installation)|$(based_on_national 1.2.0)"
check "the running deadline is the national 4 hours" '"PT4H"|1 2 1' "$(sql dong-nai "select jsonld->'processingTime' from api.services where code = '2.000815'")|$(flow_hours)"
check "the ledger records the upgrade" "$((upgrades_before + 1))" "$(events nang-cap)"
check "no update is left" '' "$(update_to)"

check "the request filed before the upgrade is still open" dang-xu-ly "$(request_status "$pid")"
check "congchuc.dongnai and lanhdao.dongnai approve it after the upgrade" "200 200" "$(approve "$pid" "$review")"
check "the citizen sees it approved" da-duyet "$(request_status "$pid")"

# Going back to 1.1.0 brings back the national 1.0.0, so the upgrade can be scheduled; nothing is built until the day.
rollbacks_before=$(events quay-lai)
check "Đồng Nai goes back to 1.1.0" 2.000815/dong-nai@1.1.0 "$(post "$DONG_NAI" "$(designer)" /packages/rollback '{"code":"2.000815"}' | jq -r .ref)"
check "the national update is offered again" "$NATIONAL_REF $NATIONAL_NEXT_REF" "$(update_to)"
schedules_before=$(events hen)
check "Đồng Nai schedules the upgrade" "$later" "$(post "$DONG_NAI" "$(designer)" /packages/upgrade "{\"code\":\"2.000815\",\"target\":\"$NATIONAL_NEXT_REF\",\"from\":\"$later\"}" | jq -r .scheduled)"
check "the schedule is stored and 1.1.0 still runs" "2.000815/dong-nai@1.1.0 $NATIONAL_REF $NATIONAL_NEXT_REF $later" "$(installation)"
check "the ledger records the schedule" "$((schedules_before + 1))|Nâng cấp từ ngày $later" "$(events hen)|$(sql dong-nai "select reason from api.package_events where kind = 'hen' order by seq desc limit 1")"
check "nothing is built before the day" 0 "$(sql dong-nai "select count(*) from api.packages where code = '2.000815' and publisher_id = 'dong-nai' and version = '1.3.0'")"
# Work in progress in the Studio must outlive every package change that publishes over the service row.
check "the designer keeps a 1 + 1 + 1 draft in the Studio" true "$(put "$DONG_NAI" "$(designer)" /designer/services/2.000815 "$(jq -c '."x:flow" |= map(.so_gio = 1)' <<<"$edited")" | jq .saved)"

# The day comes: the ticker, once a minute, finds the schedule due and upgrades without anyone.
sql dong-nai "update api.installations set scheduled = '$NATIONAL_NEXT_REF', scheduled_from = '$yesterday' where service_code = '2.000815'" >/dev/null
for _ in $(seq 45); do
  [ "$(installation)" = "2.000815/dong-nai@1.3.0 $NATIONAL_NEXT_REF - -" ] && break
  sleep 2
done
check "the ticker upgrades a due schedule within 90 s" "2.000815/dong-nai@1.3.0 $NATIONAL_NEXT_REF - -" "$(installation)"
check "the ledger records the ticker's upgrade" "2.000815/dong-nai@1.3.0 he-thong" "$(sql dong-nai "select package_ref || ' ' || actor from api.package_events where kind = 'nang-cap' order by seq desc limit 1")"
check "the ticker's package starts on the due day" "$yesterday|$NATIONAL_NEXT_REF" "$(sql dong-nai "select effective_from from api.packages where code = '2.000815' and publisher_id = 'dong-nai' and version = '1.3.0'")|$(based_on_national 1.3.0)"
check "the ticker keeps the Studio draft" '1 1 1|1 2 1' "$(draft_hours)|$(flow_hours)"

# The ticker's install kept 1.1.0 as the version before it, so going back succeeds.
check "Đồng Nai goes back again" 2.000815/dong-nai@1.1.0 "$(post "$DONG_NAI" "$(designer)" /packages/rollback '{"code":"2.000815"}' | jq -r .ref)"
check "the rollback keeps the Studio draft" '1 1 1' "$(draft_hours)"
check "the ledger records both rollbacks" "$((rollbacks_before + 2))" "$(events quay-lai)"
pid=$(file_request)
check "a citizen files a request before the removal" true "$([ -n "$pid" ] && echo true || echo false)"
removals_before=$(events go)
check "Đồng Nai removes the procedure again" '{}' "$(post "$DONG_NAI" "$(designer)" /packages/remove '{"code":"2.000815"}' | jq -c .)"
check "procedure is gone from the public catalogue again" 0 "$(curl -s --max-time 30 "$DONG_NAI/public/services" | jq '[.[] | select(.code == "2.000815")] | length')"
check "the ledger records the removal" "$((removals_before + 1))" "$(events go)"
check "Đồng Nai ledger chain holds" true "$(sql dong-nai "select api.verify_package_ledger() ->> 'ok'")"
check "TP.HCM ledger chain holds" true "$(sql hcm "select api.verify_package_ledger() ->> 'ok'")"
check "motcua.dongnai receives the request filed before the removal" 200 "$(receive "$pid")"
review=$(task_of congchuc.dongnai "$pid" tham-dinh)
check "congchuc.dongnai gets it to appraise" true "$([ -n "$review" ] && echo true || echo false)"
check "congchuc.dongnai opens it after the removal" 200 "$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 -H "Authorization: Bearer $(token 8280 congchuc.dongnai dong-nai)" "$DONG_NAI/api/tasks/$review")"
check "congchuc.dongnai returns it for a supplement" 200 "$(send "$DONG_NAI" "$(token 8280 congchuc.dongnai dong-nai)" "/tasks/$review" '{"decision":"tra-lai","comment":"Bổ sung bản chụp giấy tờ"}')"
check "the citizen is asked for a supplement" can-bo-sung "$(request_status "$pid")"
supplement=$(task_of dan.dongnai "$pid" supplement)
notes_before=$(worker_at "$pid")
check "the citizen resubmits after the removal" 200 "$(send "$DONG_NAI" "$(token 8280 dan.dongnai dong-nai)" "/tasks/$supplement" "{\"values\":$values}")"
# The resubmission runs the AI notes again, so this run surely reads the procedure after its removal.
review=$(task_of congchuc.dongnai "$pid" tham-dinh)
check "the resubmitted request comes back to appraisal" true "$([ -n "$review" ] && echo true || echo false)"
check "the AI notes worker handled it without error" aiNotes "$(worker_vars "$pid" "$notes_before")"
check "congchuc.dongnai and lanhdao.dongnai approve it after the removal" "200 200" "$(approve "$pid" "$review")"
check "the citizen sees it approved after the removal" da-duyet "$(request_status "$pid")"
check "the removal keeps the Studio draft" '1 1 1' "$(draft_hours)"

hcm=$(token 8180 quantri hcm)
fingerprint=$(post "$HCM" "$hcm" /sources/preview "{\"url\":\"$DONG_NAI_ALIAS\"}" | jq -r .fingerprint)
check "TP.HCM adds the Đồng Nai source" dong-nai "$(post "$HCM" "$hcm" /sources "{\"url\":\"$DONG_NAI_ALIAS\",\"fingerprint\":\"$fingerprint\"}" | jq -r .publisher_id)"
check "TP.HCM sees every Đồng Nai package" "$(printf '2.000815/dong-nai@1.%s.0 ' 0 1 2 3 | xargs)" "$(get "$HCM" "$hcm" '/packages?q=2.000815' | jq -r '[.packages[] | select(.publisher == "dong-nai" and .trusted) | .ref] | sort | join(" ")')"

stack quoc-gia stop
echo "PASS: Đồng Nai installed $HCM_REF in $ms ms with the national source stopped, then upgraded, rolled back and removed it"
