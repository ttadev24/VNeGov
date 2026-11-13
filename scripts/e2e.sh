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
ENV_FILE=${ENV_FILE:-.env}
set -a; . "./$ENV_FILE"; set +a

PUB=http://localhost:${APP_PORT:-8000}
APP=$PUB/api
GW=http://localhost:${GATEWAY_PORT:-9080}
TOKEN_URL=http://localhost:${KEYCLOAK_PORT:-8080}/realms/vnegov/protocol/openid-connect/token
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (expected $2, got $3)"; fail=1; fi; }
# A fresh token for every call: the run outlasts Keycloak's 5-minute access token.
token() {
  curl -sf "$TOKEN_URL" -d grant_type=password -d client_id=vnegov-web -d "username=$1" --data-urlencode "password=$DEMO_USER_PASSWORD" | jq -r .access_token
}
call() { curl -s -H "Authorization: Bearer $(token "$1")" "$APP$2"; } # user path
post() { curl -s -X POST -H "Authorization: Bearer $(token "$1")" -H 'Content-Type: application/json' -d "$3" "$APP$2"; } # user path body
code() { curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $(token "$1")" -H 'Content-Type: application/json' "${@:3}" "$APP$2"; } # user path curl-args
# The app answers only after the platform is up.
for _ in $(seq 60); do
  [ "$(code dan.an /me)" = 200 ] && break
  sleep 3
done

staff_roles='[.roles[] | select(. == "mot-cua" or . == "cong-chuc" or . == "lanh-dao")]'
check "citizen role" citizen "$(call dan.an /me | jq -r '.roles[] | select(. == "citizen")')"
check "citizen has no ward" null "$(call dan.an /me | jq -r '.wardCode')"
check "three ward roles, one each" "mot-cua cong-chuc lanh-dao" "$(for u in motcua congchuc lanhdao; do call "$u.saigon" /me | jq -r "$staff_roles | join(\",\")"; done | xargs)"
check "staff ward comes from the token" "26740 26740 26740 25747" "$(for u in motcua.saigon congchuc.saigon lanhdao.saigon congchuc.phucuong; do call "$u" /me | jq -r .wardCode; done | xargs)"
check "designer role" designer "$(call quantri /me | jq -r '.roles[] | select(. == "designer")')"
check "Bộ role" designer-bo "$(call quantri.bo /me | jq -r '.roles[] | select(. == "designer-bo")')"
check "Bộ holds no Sở role" 0 "$(call quantri.bo /me | jq '[.roles[] | select(. == "designer")] | length')"
check "citizen holds no staff role" 0 "$(call dan.an /me | jq "$staff_roles + [.roles[] | select(. == \"designer\" or . == \"designer-bo\")] | length")"
check "app API needs a login" 401 "$(curl -s -o /dev/null -w '%{http_code}' "$APP/me")"
check "encoded /api path still needs a login" 401 "$(curl -s -o /dev/null -w '%{http_code}' "$PUB/%61pi/me")"
check "encoded upload path still needs a login" 401 "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: text/plain' -d x "$PUB/%61pi/files")"
check "linked data: legacy ward is replaced" true "$(curl -s -H 'Accept: application/ld+json' "$PUB/id/legacy-area/26740" | jq 'has("isReplacedBy")')"
check "linked data: new ward lists what it replaces" true "$(curl -s "$PUB/id/area/26740?format=jsonld" | jq '.replaces | any(endswith("/id/legacy-area/26740"))')"
check "linked data: unknown ward" 404 "$(curl -s -o /dev/null -w '%{http_code}' -H 'Accept: application/ld+json' "$PUB/id/area/00000")"
check "linked data: browser gets the app page" text/html "$(curl -s -o /dev/null -w '%{content_type}' -H 'Accept: text/html' "$PUB/id/area/26740" | cut -d';' -f1)"

# Assistant: a cited answer or a no-basis answer are both acceptable here (quality is measured by the eval set).
ask=$(curl -s -X POST -H 'Content-Type: application/json' "$PUB/public/ask" \
  -d '{"question":"Tôi ở phường Bến Nghé quận 1, làm giấy khai sinh cho con cần gì?"}')
check "assistant: cited answer or no-basis" true "$(jq '(.kind == "answer" and (.citations | length > 0)) or .kind == "no-basis"' <<<"$ask")"
check "assistant: question too long" 400 "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
  -d "{\"question\":\"$(printf 'x%.0s' $(seq 501))\"}" "$PUB/public/ask")"
# M06: asked here, before the 11 calls below use up the minute's 10 questions. The law of 2026 is on the shelf but not yet in force,
# so the answer may cite other laws or give no basis, and none of its citations may point into that law.
m06_ask=$(curl -s -X POST -H 'Content-Type: application/json' "$PUB/public/ask" \
  -d '{"question":"Luật Hộ tịch mới 2026 quy định thời hạn đăng ký hộ tịch thế nào?"}')
check "M06 assistant: an answer or no basis, and no citation to the law not yet in force" true \
  "$(jq '(.kind == "answer" or .kind == "no-basis") and all((.citations // [])[]; .uri | contains("luat-ho-tich-2026") | not)' <<<"$m06_ask")"
# M07: asked as of the day the 2026 law takes effect, the law it replaces is no longer a basis. The answer must carry that
# day, or a no-basis answer without citations would pass without the day being used. Today's side is the M06 check above.
m07_ask=$(curl -s -X POST -H 'Content-Type: application/json' "$PUB/public/ask" \
  -d '{"question":"Thời hạn đăng ký khai sinh cho con là bao lâu?","asOf":"2027-03-01"}')
check "M07 assistant: asked as of 2027-03-01, no citation to the law that expired" true \
  "$(jq '(.kind == "answer" or .kind == "no-basis") and .asOf == "2027-03-01" and all((.citations // [])[]; .uri | contains("luat-ho-tich-2014") | not)' <<<"$m07_ask")"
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

# Reading aloud needs both asr and tts (compose.no-voice.yml turns both off).
if [ "$(jq -r .speak <<<"$voice")" = true ]; then
  tok=$(jq -r '.speech[0].token // empty' <<<"$ask")
  check "speech: the answer comes with sentences to read" true "$([ -n "$tok" ] && echo true)"
  pcm=$(mktemp)
  read -r status secs type < <(curl -s -o "$pcm" -w '%{http_code} %{time_total} %{content_type}\n' "$PUB/public/speech/$tok")
  rm -f "$pcm"
  check "speech: the first sentence is read" 200 "$status"
  check "speech: it comes as 48 kHz PCM" 'audio/L16;rate=48000;channels=1' "$type"
  echo "ok   speech: first sentence in $secs s" # only measured: the aim is 1 to 1.5 s once the voice is warm
  check "speech: an altered token is refused" 404 "$(curl -s -o /dev/null -w '%{http_code}' "$PUB/public/speech/X${tok:1}")"
  check "speech: no route turns posted text into speech" 404 "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{"text":"x"}' "$PUB/public/speech")"
  tts_c=$(docker compose ps tts --format '{{.Name}}')
  asr_c=$(docker compose ps asr --format '{{.Name}}')
  heard_back=$(./scripts/voice-roundtrip.sh "$tts_c" "$asr_c" >/dev/null && echo ok || echo failed)
  check "speech: asr hears what tts reads" ok "$heard_back"
  # Without a recorded sample, the synthetic voice stands in for it. It proves the chain, not how real people sound.
  [ -f app/eval/audio/khai-sinh.wav ] || check "voice: sample recognised (synthetic voice, not a real recording)" ok "$heard_back"
  # The golden phrases (app/eval/speech-cases.json) after our rewriting must leave sea-g2p with no slash and, for document numbers, no date.
  read -r -d '' golden_py <<'PY' || true
import json, re, sys, urllib.request as u
bad = 0
for c in json.load(sys.stdin):
    r = json.loads(u.urlopen(u.Request("http://localhost:8080/normalize", json.dumps({"text": c["spoken"]}).encode(), {"Content-Type": "application/json"})).read())["text"]
    if "/" in r or (re.search(r"\d+/(\d{4}/)?[A-ZĐ]", c["text"]) and "tháng" in r):
        bad += 1
        print(f'{c["spoken"]!r} -> {r!r}', file=sys.stderr)
print(bad)
PY
  check "speech: golden phrases leave sea-g2p without a slash or a date" 0 "$(docker compose exec -T tts python -I -c "$golden_py" < app/eval/speech-cases.json | tail -1)"
else
  echo "ok   speech: skipped, reading aloud is off"
fi

# Published procedures are public.
check "public services: khai sinh is published" 1 "$(curl -s "$PUB/public/services" | jq '[.[] | select(.code == "1.001193")] | length')"
# M05: a designer reads a procedure document into a copy of the birth registration, applies it and publishes the copy.
# What the model reads is only checked loosely (eval-reader.sh measures it); the applied steps are set here, not by the model.
for _ in $(seq 60); do
  [ "$(code quantri /designer/services)" = 200 ] && break
  sleep 2
done
doc_code=e2e.doc-doc
read_doc() { # file kind out-file: prints the HTTP status, the NDJSON goes to out-file
  curl -s -o "$3" -w '%{http_code}' -X POST -H "Authorization: Bearer $(token quantri)" -H 'Content-Type: application/pdf' \
    -H "X-File-Name: $1" --data-binary "@app/eval/docs/$1" "$APP/designer/services/$doc_code/readings?kind=$2"
}
source_draft=$(call quantri /designer/services | jq -c '.[] | select(.code == "1.001193") | .draft // .jsonld')
copy=$(jq -c --arg code "$doc_code" '.identifier = $code | .name = "Thủ tục thử đọc tài liệu (e2e)"' <<<"$source_draft")
new_or_put=$([ "$(call quantri /designer/services | jq --arg code "$doc_code" 'any(.code == $code)')" = true ] && echo "" || echo "?new=1")
check "reading: the test service is saved" true "$(curl -s -X PUT -H "Authorization: Bearer $(token quantri)" -H 'Content-Type: application/json' \
  -d "$copy" "$APP/designer/services/$doc_code$new_or_put" | jq .saved)"
stream=$(mktemp)
# Two readings per run, under the 6 a minute a designer may start: neither may be rate limited.
check "reading: a scanned PDF is read without a 429" 200 "$(read_doc edge-scan.pdf flow "$stream")"
check "reading: a scanned PDF ends with no-text" "error no-text" "$(jq -rs 'last | "\(.t) \(.code)"' "$stream")"
check "reading: a procedure PDF is read without a 429" 200 "$(read_doc qt1-khai-sinh-ha-noi.pdf flow "$stream")"
check "reading: the stream opens with the text" text "$(jq -rs 'first.t' "$stream")"
check "reading: the stream ends with done" done "$(jq -rs 'last.t' "$stream")"
# Items after the last reset, the last version of each key, in the order the keys first came.
items=$(jq -cs '(map(.t) | rindex("reset")) as $r | (if $r == null then . else .[$r + 1:] end) | map(select(.t == "item"))
  | reduce .[] as $it ({order: [], by: {}}; (if .by[$it.key] then . else .order += [$it.key] end) | .by[$it.key] = $it) | [.by[.order[]]]' "$stream")
check "reading: at least three items arrive" true "$(jq 'map(select(.kind == "step")) | length >= 3' <<<"$items")"
reading_id=$(jq -rs 'first.id' "$stream")
rm -f "$stream"
# The first three steps become a fixed flow; everything else is rejected.
decisions() { # role of the first step
  jq -c --arg first "$1" '[map(select(.kind == "step"))[0:3] | to_entries[] | {key: .value.key, i: .key}] as $keep
    | ([{ten: "Tiếp nhận", vai: $first, so_gio: 1}, {ten: "Thẩm định", vai: "cong-chuc", so_gio: 2}, {ten: "Ký duyệt", vai: "lanh-dao", so_gio: 1}]) as $vals
    | map(.key as $k | ($keep | map(select(.key == $k)) | first) as $hit
      | if $hit then {key: $k, action: "edit", value: $vals[$hit.i]} else {key: $k, action: "reject"} end)' <<<"$items"
}
context=$(jq -c '{processingTime, xacMinh: (.["x:xacMinh"] // null)}' <<<"$copy")
apply_url="/designer/services/$doc_code/readings/$reading_id/apply"
check "reading: a leader as the first step is refused" 422 "$(code quantri "$apply_url" -X POST -d "{\"items\":$(decisions lanh-dao),\"context\":$context}")"
applied=$(post quantri "$apply_url" "{\"items\":$(decisions mot-cua),\"context\":$context}")
check "reading: the confirmed steps make the flow" "Tiếp nhận|mot-cua|1 Thẩm định|cong-chuc|2 Ký duyệt|lanh-dao|1" \
  "$(jq -r '.flow | map("\(.ten)|\(.vai)|\(.so_gio)") | join(" ")' <<<"$applied")"
check "reading: the history names who applied it" quantri \
  "$(call quantri "/designer/services/$doc_code/readings" | jq -r --arg id "$reading_id" '.[] | select(.id == $id) | .applied_by')"
check "reading: another designer sees none of these readings" 0 "$(call quantri.bo "/designer/services/$doc_code/readings" | jq length)"
published=$(jq -c --argjson a "$applied" '.["x:flow"] = $a.flow | if $a.xacMinh == null then del(.["x:xacMinh"]) else .["x:xacMinh"] = $a.xacMinh end' <<<"$copy")
check "reading: the draft with the read flow is saved" true "$(curl -s -X PUT -H "Authorization: Bearer $(token quantri)" -H 'Content-Type: application/json' \
  -d "$published" "$APP/designer/services/$doc_code" | jq .saved)"
# A refusal shows its message in place of the result.
released=$(post quantri "/designer/services/$doc_code/publish" '{}')
check "reading: the copy is published" published "$(jq -r 'if (.processKey // "") != "" then "published" else .message // "not published" end' <<<"$released")"

# Ward map: one row per new ward of the CSV the instance seeds. A CSV may lack some centres, which the map lists apart,
# so only a list with no centre at all fails, and a missing centre must come as null, never as an absent key.
areas=$(curl -s "$PUB/public/areas")
check "areas: a row holds the code, the name and the centre" '["code","lat","lon","name"]' "$(jq -c '.[0] | keys' <<<"$areas")"
check "areas: at least one ward has a numeric centre" true "$(jq 'any(.[]; (.lat | type) == "number" and (.lon | type) == "number")' <<<"$areas")"
check "areas: a ward without a centre has lat and lon null" true "$(jq 'all(.[]; has("lat") and has("lon") and all(.lat, .lon; type == "number" or . == null))' <<<"$areas")"
# tr: BSD wc pads the count with spaces.
check "areas: one row per ward of the seeded CSV" "$(tail -n +2 "app/data/${AREAS_FILE:-areas-hcm.csv}" | cut -d, -f5 | sort -u | wc -l | tr -d ' ')" "$(jq length <<<"$areas")"

# Bộ role: reads and tries everything in the workshop, saves and publishes nothing.
check "Bộ: reads the services" 200 "$(code quantri.bo /designer/services)"
check "Bộ: looks up a code" 200 "$(code quantri.bo /designer/lookup/1.000894)"
check "Bộ: checks a flow" 200 "$(code quantri.bo /designer/flow-check -X POST -d '{"flow":[],"processingTime":"P1D"}')"
bo_refusal=$(mktemp)
check "Bộ: saving a draft is refused with the reason" "403 Vai Bộ chỉ xem và chạy thử; lưu và xuất bản là việc của Sở" \
  "$(curl -s -o "$bo_refusal" -w '%{http_code}' -X PUT -H "Authorization: Bearer $(token quantri.bo)" -H 'Content-Type: application/json' \
    -d "$published" "$APP/designer/services/$doc_code") $(jq -r .message "$bo_refusal")"
rm -f "$bo_refusal"
check "Bộ: publishing is refused" 403 "$(code quantri.bo "/designer/services/$doc_code/publish" -X POST -d '{}')"
check "Bộ: the copy was last changed by the Sở designer" quantri \
  "$(call quantri /designer/services | jq -r --arg code "$doc_code" '.[] | select(.code == $code) | .updated_by')"

# Lookup by code: the values a new draft starts from, from the bundled snapshot.
lookup=$(call quantri /designer/lookup/1.000894)
check "lookup: names the service" "Đăng ký kết hôn" "$(jq -r .service.name <<<"$lookup")"
check "lookup: comes from the bundled snapshot" snapshot "$(jq -r .source <<<"$lookup")"
check "lookup: reports that the province has the code" true "$(jq .existing <<<"$lookup")"
check "lookup: carries the deadline with verification" P5D "$(jq -r '.service["x:verificationTime"]' <<<"$lookup")"
check "lookup: every citation is in force" true "$(jq '.citations | length > 0 and all(.status == "ok")' <<<"$lookup")"
check "lookup: an unknown code is not found" 404 "$(code quantri /designer/lookup/9.999999)"
check "lookup: a malformed code is refused" 400 "$(code quantri /designer/lookup/ABC)"
check "lookup: a citizen may not look up" 403 "$(code dan.an /designer/lookup/1.000894)"

# The verification branch gets only what the deadline with verification (P5D, 37.5 hours) leaves after the main flow (P1D, 7.5 hours).
base=$(call quantri /designer/services | jq -c '.[] | select(.code == "1.000894")')
branch_check() { # branch-hours
  post quantri /designer/flow-check "$(jq -c --argjson h "$1" '{flow, processingTime: "P1D", xacMinh: {vai: "cong-chuc", so_gio: $h}, verificationTime: "P5D"}' <<<"$base")"
}
over=$(branch_check 31)
check "branch: 31 hours is over the cap" true "$(jq 'any(.errors[]?; test("^Nhánh xác minh 31 giờ, tối đa 30 giờ"))' <<<"$over")"
check "branch: the cap is the deadline with verification" 37.5 "$(jq .branchLimitHours <<<"$over")"
check "branch: 30 hours fits" "[]" "$(branch_check 30 | jq -c .errors)"
# A draft over the cap is saved, so no work is lost; only publishing refuses it.
branch_code=e2e.nhanh
branch_copy=$(jq -c --arg code "$branch_code" '(.draft // .jsonld) | .identifier = $code | .name = "Thủ tục thử trần nhánh xác minh (e2e)" | .["x:verificationTime"] = "P5D" | .["x:xacMinh"].so_gio = 31' <<<"$base")
branch_new=$([ "$(call quantri /designer/services | jq --arg code "$branch_code" 'any(.code == $code)')" = true ] && echo "" || echo "?new=1")
check "branch: a draft over the cap is saved" true "$(curl -s -X PUT -H "Authorization: Bearer $(token quantri)" -H 'Content-Type: application/json' \
  -d "$branch_copy" "$APP/designer/services/$branch_code$branch_new" | jq .saved)"
# One publish per run: each refusal is written to the ledger.
refusal=$(mktemp)
check "branch: publishing it is refused" 400 "$(curl -s -o "$refusal" -w '%{http_code}' -X POST -H "Authorization: Bearer $(token quantri)" \
  -H 'Content-Type: application/json' -d '{}' "$APP/designer/services/$branch_code/publish")"
# Another refusal shows its message in place of the cap.
check "branch: the refusal names the cap" cap "$(jq -r 'if any(.errors[]?; test("^Nhánh xác minh 31 giờ, tối đa 30 giờ")) then "cap" else .message // "no message" end' "$refusal")"
rm -f "$refusal"

# M06: legal data. The Luật Hộ tịch 2026 is in the store but takes effect on 2027-03-01, so nothing may use it as a basis yet.
# The assistant side of this is checked in the Assistant block above, where the question limit still has room.
evidence=$(curl -s "$PUB/public/evidence")
check "M06 evidence: the register is served without login" 200 "$(curl -s -o /dev/null -w '%{http_code}' "$PUB/public/evidence")"
check "M06 evidence: it holds claims for 2.000635" true "$(jq '.evidence.claims | any(.subject == "2.000635")' <<<"$evidence")"
check "M06 evidence: every claim has one of the three check levels" true \
  "$(jq '.evidence.claims | length > 0 and all(.check | IN("khop-van-ban-goc", "cac-nguon-lech-nhau", "chua-doi-chieu-duoc"))' <<<"$evidence")"
check "M06 linked data: an article of the law not yet in force carries its validFrom" 2027-03-01 \
  "$(curl -s -H 'Accept: application/ld+json' "$PUB/id/law/luat-ho-tich-2026/dieu-3" | jq -r .validFrom)"
# -G with --data-urlencode: q holds spaces and Vietnamese letters, and `call` takes a path only.
picker() { curl -s -G -H "Authorization: Bearer $(token "$1")" --data-urlencode "q=$2" "$APP/designer/articles"; } # user q
check "M06 picker: no article of the law not yet in force is offered" "0 true" \
  "$(picker quantri '2026/QH16' | jq -r '"\(map(select(.id | startswith("luat-ho-tich-2026/"))) | length) \(type == "array")"')"
# The negative above would also pass on an empty picker, so a law in force must show up in the same picker.
check "M06 picker: an article of a law in force is offered" true "$(picker quantri 'khai sinh' | jq 'any(.id | startswith("luat-ho-tich-2014/"))')"
# hcm seeds only its four sample procedures, so the code is new there and the draft starts from the bundled snapshot.
m06_lookup=$(call quantri /designer/lookup/2.000635)
check "M06 lookup: the data comes from the snapshot" snapshot "$(jq -r .source <<<"$m06_lookup")"
check "M06 lookup: the fee is 8000" 8000 "$(jq '.service.offers.price' <<<"$m06_lookup")"
check "M06 lookup: names the certified extract" true "$(jq '.service.name | ascii_downcase | contains("trích lục")' <<<"$m06_lookup")"
check "M06 lookup: every legal basis is in force" true "$(jq '.citations | length > 0 and all(.status == "ok")' <<<"$m06_lookup")"
check "M06 lookup: the province does not have the code yet" false "$(jq .existing <<<"$m06_lookup")"
check "M06 lookup: the Bộ role sees the same name and fee" "$(jq -c '[.service.name, .service.offers.price]' <<<"$m06_lookup")" \
  "$(call quantri.bo /designer/lookup/2.000635 | jq -c '[.service.name, .service.offers.price]')"

# M07: laws over time.
law5() { curl -s -H 'Accept: application/ld+json' "$PUB/id/law/luat-ho-tich-2014/dieu-5${1:-}"; } # [query]
check "M07 linked data: the old article is in force today and expired as of 2027-03-01" "con-hieu-luc het-hieu-luc" \
  "$(law5 | jq -r '."x:status"') $(law5 '?asOf=2027-03-01' | jq -r '."x:status"')"
check "M07 linked data: a day that does not parse is refused" 400 \
  "$(curl -s -o /dev/null -w '%{http_code}' -H 'Accept: application/ld+json' "$PUB/id/law/luat-ho-tich-2014/dieu-5?asOf=abc")"

check "large-text mode: an old QR at / is sent to Q&A with its flag" "302 $PUB/hoi-dap?cao-tuoi=1" "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$PUB/?cao-tuoi=1")"
check "large-text mode: /?chu-lon=1 is sent to Q&A with its flag" "302 $PUB/hoi-dap?chu-lon=1" "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$PUB/?chu-lon=1")"
check "large-text mode: the Q&A page opens" 200 "$(curl -s -o /dev/null -w '%{http_code}' "$PUB/hoi-dap?chu-lon=1")"
for page in / /hoi-dap /thu-tuc /thiet-ke /do-thi /nguon /id/area/26740; do
  check "page: $page opens" 200 "$(curl -s -o /dev/null -w '%{http_code}' "$PUB$page")"
done

exit $fail
