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
ENV_FILE=${ENV_FILE:-.env} # e.g. ENV_FILE=.env.hcm to test the stack made by init-instance.sh
set -a; . "./$ENV_FILE"; set +a

PUB=http://localhost:${APP_PORT:-8000}
APP=$PUB/api
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (expected $2, got $3)"; fail=1; fi; }
token() {
  curl -sf http://localhost:${KEYCLOAK_PORT:-8080}/realms/vnegov/protocol/openid-connect/token -d grant_type=password \
    -d client_id=vnegov-web -d "username=$1" --data-urlencode "password=$DEMO_USER_PASSWORD" | jq -r .access_token
}
call() { curl -s -H "Authorization: Bearer $(tok "$1")" "$APP$2"; } # user path

# Plain variables, not an associative array: macOS ships bash 3.2, which has no declare -A.
tok_an=$(token dan.an)
tok_saigon=$(token canbo.saigon)
tok_phucuong=$(token canbo.phucuong)
tok_binh=$(token dan.binh)
tok_quantri=$(token quantri)
tok() { local v="tok_$1"; printf %s "${!v}"; }

# The app answers only after the platform is up.
for _ in $(seq 60); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $tok_an" "$APP/me")" = 200 ] && break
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
check "citizen cannot revoke" 403 "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "Authorization: Bearer $tok_an" \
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

# Speech recognition runs only when the asr service is up (compose.no-voice.yml turns it off).
voice=$(curl -s "$PUB/public/voice")
if [ "$(jq -r .asr <<<"$voice")" = true ]; then
  transcribe() { curl -s -o "${2:-/dev/null}" -w '%{http_code}' -X POST -H "Content-Type: $1" --data-binary @- "$PUB/public/transcribe"; }
  silence() { printf 'RIFF\x24\x7d\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00\x80\x3e\x00\x00\x00\x7d\x00\x00\x02\x00\x10\x00data\x00\x7d\x00\x00'; head -c 32000 /dev/zero; }
  check "voice: a body of another type is refused" 415 "$(echo hello | transcribe application/octet-stream)"
  check "voice: audio in the wrong format is refused" 400 "$(echo hello | transcribe audio/wav)"
  check "voice: silence gives no text" 422 "$(silence | transcribe audio/wav)"
  if [ -f app/eval/audio/khai-sinh.wav ]; then
    heard=$(mktemp)
    check "voice: the sample question is recognised" 200 "$(transcribe audio/wav "$heard" < app/eval/audio/khai-sinh.wav)"
    check "voice: the recognised text mentions khai sinh" true "$(jq -r '.text | ascii_downcase | contains("khai sinh")' "$heard")"
    rm -f "$heard"
  else
    echo "ok   voice: sample recognition skipped, app/eval/audio/khai-sinh.wav is missing"
  fi
else
  echo "ok   voice: skipped, speech recognition is off"
fi

# Filing: dan.an files a birth registration for ward 26740 and sees it being processed.
post() { curl -s -X POST -H "Authorization: Bearer $(tok "$1")" -H 'Content-Type: application/json' -d "$3" "$APP$2"; } # user path body
check "public services: khai sinh is published" 1 "$(curl -s "$PUB/public/services" | jq '[.[] | select(.code == "1.001193")] | length')"
svc=$(call an /services | jq -c '.[] | select(.code == "1.001193")')
check "services: form comes with the service" true "$(jq '.form | length > 0' <<<"$svc")"
values=$(jq -c '[.form[] | select(.writable)] | map({key: .id, value: (if .type == "date" then "2026-01-15" elif .type == "enum" then .enumValues[0].id elif .type == "long" then 1 else "Nguyễn Văn An" end)}) | from_entries' <<<"$svc")
check "filing: unknown ward is refused" 400 "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "Authorization: Bearer $tok_an" -H 'Content-Type: application/json' \
  -d "{\"serviceCode\":\"1.001193\",\"wardCode\":\"00000\",\"values\":$values}" "$APP/requests")"
filed=$(post an /requests "{\"serviceCode\":\"1.001193\",\"wardCode\":\"26740\",\"values\":$values}")
check "filing: request created" true "$(jq 'has("processInstanceId")' <<<"$filed")"
pid=$(jq -r .processInstanceId <<<"$filed")
status_of() { call an /requests | jq -r --arg p "$pid" '.[] | select(.process_instance_id == $p) | .status'; }
check "filing: appears as dang-xu-ly" dang-xu-ly "$(status_of)"

# Officer: the AI-notes worker hands the request to review; only the officer of ward 26740 may handle it.
code() { curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $(tok "$1")" -H 'Content-Type: application/json' "${@:3}" "$APP$2"; } # user path curl-args
task_of() { # user taskKey: waits up to 110 s (under the 2-minute AI timer) for the task of this request
  for _ in $(seq 55); do
    t=$(call "$1" /tasks | jq -r --arg p "$pid" --arg k "$2" '.[] | select(.processInstanceId == $p and .taskDefinitionKey == $k) | .id')
    [ -n "$t" ] && { echo "$t"; return; }
    sleep 2
  done
}
review=$(task_of saigon review)
check "officer: request reaches review" true "$([ -n "$review" ] && echo true || echo false)"
check "officer: AI notes are written by the worker" true "$(call saigon "/tasks/$review" | jq '.aiNotes | type == "array"')"
check "officer: AI notes all carry a citation" true "$(call saigon "/tasks/$review" | jq '.aiNotes | all(.citation.uri | type == "string")')"
check "officer of another ward: not in queue" 0 "$(call phucuong /tasks | jq --arg p "$pid" '[.[] | select(.processInstanceId == $p)] | length')"
check "officer of another ward: detail 403" 403 "$(code phucuong "/tasks/$review")"
check "officer of another ward: decision 403" 403 "$(code phucuong "/tasks/$review" -X POST -d '{"decision":"duyet"}')"
check "officer: return needs a reason" 400 "$(code saigon "/tasks/$review" -X POST -d '{"decision":"tra-lai"}')"
check "officer: return with a reason" 200 "$(code saigon "/tasks/$review" -X POST -d '{"decision":"tra-lai","comment":"Bổ sung bản chụp giấy chứng sinh"}')"
check "citizen: request needs supplement" can-bo-sung "$(status_of)"
supplement=$(task_of an supplement)
check "citizen: resubmits the supplement" 200 "$(code an "/tasks/$supplement" -X POST -d "{\"values\":$values}")"
review=$(task_of saigon review)
check "officer: approves the resubmitted request" 200 "$(code saigon "/tasks/$review" -X POST -d '{"decision":"duyet"}')"
check "citizen: request approved" da-duyet "$(status_of)"
check "citizen: old reason is cleared on approval" null "$(call an /requests | jq -r --arg p "$pid" '.[] | select(.process_instance_id == $p) | .comment')"
check "referred questions: officers only" 403 "$(code an /referred-questions)"
check "referred questions: officer reads them" array "$(call saigon /referred-questions | jq -r type)"

# Certificate: the marital status confirmation is issued only after the officer approves, then verified by its QR link.
tthn=$(call an /services | jq -c '.[] | select(.code == "1.004873")')
tvalues=$(jq -c '[.form[] | select(.writable)] | map({key: .id, value: (if .type == "date" then "1990-05-01" elif .type == "enum" then .enumValues[0].id else "Nguyễn Thị Ánh Tuyết" end)}) | from_entries' <<<"$tthn")
before=$(call an /documents | jq -r '.[0].id // ""')
pid=$(post an /requests "{\"serviceCode\":\"1.004873\",\"wardCode\":\"26740\",\"values\":$tvalues}" | jq -r .processInstanceId)
check "certificate: nothing is issued before approval" "$before" "$(call an /documents | jq -r '.[0].id // ""')"
review=$(task_of saigon review)
check "certificate: officer approves" 200 "$(code saigon "/tasks/$review" -X POST -d '{"decision":"duyet"}')"
doc=""
for _ in $(seq 30); do
  doc=$(call an /documents | jq -r '.[0].id // ""')
  [ "$doc" != "$before" ] && break
  sleep 2
done
check "certificate: citizen sees the issued document" true "$([ -n "$doc" ] && [ "$doc" != "$before" ] && echo true || echo false)"
check "certificate: officer of the ward sees it" 1 "$(call saigon /documents | jq --arg d "$doc" '[.[] | select(.id == $d)] | length')"
check "certificate: officer of another ward does not" 0 "$(call phucuong /documents | jq --arg d "$doc" '[.[] | select(.id == $d)] | length')"
check "certificate: another citizen does not" 0 "$(call binh /documents | jq --arg d "$doc" '[.[] | select(.id == $d)] | length')"
check "certificate: PDF is served to the citizen" application/pdf "$(curl -s -o /dev/null -w '%{content_type}' -H "Authorization: Bearer $tok_an" "$APP/documents/$doc/pdf")"
# M03: the PDF carries the approver's and then the ward's signature and checks out by its signatures alone.
pdf=$(mktemp); bad=$(mktemp); trap 'rm -f "$pdf" "$bad"' EXIT
curl -s -H "Authorization: Bearer $tok_an" "$APP/documents/$doc/pdf" -o "$pdf"
verify_pdf() { curl -s -X POST -H 'Content-Type: application/pdf' --data-binary "@$1" "$PUB/public/verify-pdf"; }
sig=$(verify_pdf "$pdf")
check "signature: both signatures are valid" hop-le "$(jq -r .verdict <<<"$sig")"
check "signature: the person signs first, then the ward" "nguoi-ky|co-quan" "$(jq -r '[.signatures[].role] | join("|")' <<<"$sig")"
check "signature: the agency is the ward" "UBND Phường Sài Gòn" "$(jq -r '.signatures[1].name' <<<"$sig")"
check "signature: both come from the province CA" "CA TP.HCM (mô phỏng)" "$(jq -r '[.signatures[].caName] | unique | join("|")' <<<"$sig")"
check "signature: the simulated root is named" "Gốc tin cậy mô phỏng" "$(jq -r .label <<<"$sig")"
cp "$pdf" "$bad"; printf '\377' | dd of="$bad" bs=1 seek=100 conv=notrunc 2>/dev/null # one byte, inside the first signed range
check "signature: one changed byte is not valid" khong-hop-le "$(jq -r .verdict <<<"$(verify_pdf "$bad")")"
check "signature: a file that is not a PDF is refused" 400 "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/pdf' --data-binary 'not a pdf' "$PUB/public/verify-pdf")"
v=$(curl -s "$PUB/public/verify/$doc")
check "verify: hop-le" hop-le "$(jq -r .status <<<"$v")"
check "verify: holder is abbreviated" "Nguyễn T. Á. T." "$(jq -r .holder <<<"$v")"
check "verify: ward and service names" "Phường Sài Gòn|Cấp Giấy xác nhận tình trạng hôn nhân" "$(jq -r '[.ward_name, .service_name] | join("|")' <<<"$v")"
check "verify: no full name or birth date" false "$(jq 'tostring | contains("Tuyết") or contains("1990")' <<<"$v")"
# jq reads the date: `date -d` is GNU-only and fails on macOS.
check "verify: valid about six months" true "$(jq --argjson now "$(date +%s)" '(.expires_at[0:19] + "Z" | fromdateiso8601) > $now + 170 * 86400' <<<"$v")"
check "revoke: officer of another ward is refused" 404 "$(code phucuong "/documents/$doc/revoke" -X POST -d '{"reason":"thử"}')"
check "revoke: officer of the ward" 200 "$(code saigon "/documents/$doc/revoke" -X POST -d '{"reason":"Kiểm thử e2e"}')"
v=$(curl -s "$PUB/public/verify/$doc")
check "verify: da-thu-hoi after revoke" da-thu-hoi "$(jq -r .status <<<"$v")"
check "verify: revoked time is shown" true "$(jq '.revoked_at != null' <<<"$v")"

# Certificate tree: the province CA chains to the simulated root, and a restart keeps the same CA.
pki_dir=$(mktemp -d)
trap 'rm -rf "$pki_dir"' EXIT
curl -sf "$PUB/pki/goc.crt" -o "$pki_dir/goc.pem"
curl -sf "$PUB/pki/tinh.crt" -o "$pki_dir/tinh.pem"
check "pki: province CA chains to the root" OK "$(openssl verify -CAfile "$pki_dir/goc.pem" "$pki_dir/tinh.pem" | awk '{print $2}')"
check "pki: root is the simulated one" true "$(openssl x509 -in "$pki_dir/goc.pem" -noout -subject -nameopt utf8,sep_comma_plus | grep -q 'Gốc VNeGov (mô phỏng)' && echo true || echo false)"
serial_before=$(openssl x509 -in "$pki_dir/tinh.pem" -noout -serial)
docker compose restart app >/dev/null 2>&1
for _ in $(seq 60); do
  [ "$(curl -s -o "$pki_dir/tinh2.pem" -w '%{http_code}' "$PUB/pki/tinh.crt")" = 200 ] && break
  sleep 2
done
check "pki: province CA is kept across a restart" "$serial_before" "$(openssl x509 -in "$pki_dir/tinh2.pem" -noout -serial)"

for page in / /thu-tuc /ho-so /can-bo /thiet-ke /do-thi /id/area/26740 /v/khong-co; do
  check "page: $page opens" 200 "$(curl -s -o /dev/null -w '%{http_code}' "$PUB$page")"
done

exit $fail
