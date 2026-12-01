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
ENV_FILE=${ENV_FILE:-.env}
set -a; . "./$ENV_FILE"; set +a
# Whatever the run made (questions, approved items, a workflow) is removed when it ends, however it ends, with its exit code kept.
# E2E_KEEP=1 keeps it all; a failed clean-up only warns.
trap 'rc=$?; ./scripts/clean-test-data.sh || true; exit $rc' EXIT

# Runs on a stack with the LLM: the assistant, the paper reader and the draft assistant all call the model.
PUB=http://localhost:${APP_PORT:-8000}
APP=$PUB/api
TOKEN_URL=http://localhost:${KEYCLOAK_PORT:-8080}/realms/vnegov/protocol/openid-connect/token
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (expected $2, got $3)"; fail=1; fi; }
# A fresh token for every call: the run outlasts Keycloak's 5-minute access token. The password stays in the environment, never in output.
token() {
  curl -sf "$TOKEN_URL" -d grant_type=password -d client_id=vnegov-web -d "username=$1" --data-urlencode "password=$DEMO_USER_PASSWORD" | jq -r .access_token
}
call() { curl -s -H "Authorization: Bearer $(token "$1")" "$APP$2"; } # user path
post() { curl -s -X POST -H "Authorization: Bearer $(token "$1")" -H 'Content-Type: application/json' -d "$3" "$APP$2"; } # user path body
put() { curl -s -X PUT -H "Authorization: Bearer $(token "$1")" -H 'Content-Type: application/json' -d "$3" "$APP$2"; } # user path body
code() { curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $(token "$1")" -H 'Content-Type: application/json' "${@:3}" "$APP$2"; } # user path curl-args
# POST /public/ask with a JSON body; a 429 (10 questions a minute) waits for the window and tries again.
ask() { # body
  local out status
  for _ in 1 2 3; do
    out=$(curl -s -w '\n%{http_code}' -X POST -H 'Content-Type: application/json' -d "$1" "$PUB/public/ask")
    status=${out##*$'\n'}
    [ "$status" != 429 ] && break
    sleep 30
  done
  printf '%s' "${out%$'\n'*}"
}

# The app answers only after the platform is up.
for _ in $(seq 60); do
  [ "$(code chuyenvien.an /me)" = 200 ] && break
  sleep 3
done

# Accounts and roles: two department roles, no other staff role.
check "department specialist role" chuyen-vien-so "$(call chuyenvien.an /me | jq -r '.roles[] | select(. == "chuyen-vien-so")')"
check "department leader role" lanh-dao-so "$(call lanhdao.so /me | jq -r '.roles[] | select(. == "lanh-dao-so")')"
check "the specialist is not a leader" 0 "$(call chuyenvien.an /me | jq '[.roles[] | select(. == "lanh-dao-so")] | length')"
check "the leader is not a specialist" 0 "$(call lanhdao.so /me | jq '[.roles[] | select(. == "chuyen-vien-so")] | length')"
check "app API needs a login" 401 "$(curl -s -o /dev/null -w '%{http_code}' "$APP/me")"
check "encoded /api path still needs a login" 401 "$(curl -s -o /dev/null -w '%{http_code}' "$PUB/%61pi/me")"
check "encoded upload path still needs a login" 401 "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: text/plain' -d x "$PUB/%61pi/designer/services/1.004873/workflow/sources")"
check "a leader cannot classify a question" 403 "$(code lanhdao.so /questions/00000000-0000-0000-0000-000000000000/classify -X POST -d '{"action":"draft"}')"
check "a specialist cannot approve" 403 "$(code chuyenvien.an /questions/00000000-0000-0000-0000-000000000000/approve -X POST -d '{}')"
gone=$(code chuyenvien.an /designer/services/1.004873/publish -X POST -d '{}')
check "the removed publish route is gone" 404 "$gone"

check "linked data: legacy ward is replaced" true "$(curl -s -H 'Accept: application/ld+json' "$PUB/id/legacy-area/26740" | jq 'has("isReplacedBy")')"
check "linked data: new ward lists what it replaces" true "$(curl -s "$PUB/id/area/26740?format=jsonld" | jq '.replaces | any(endswith("/id/legacy-area/26740"))')"
check "linked data: unknown ward" 404 "$(curl -s -o /dev/null -w '%{http_code}' -H 'Accept: application/ld+json' "$PUB/id/area/00000")"
check "linked data: browser gets the app page" text/html "$(curl -s -o /dev/null -w '%{content_type}' -H 'Accept: text/html' "$PUB/id/area/26740" | cut -d';' -f1)"
check "assistant: question too long" 400 "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
  -d "{\"question\":\"$(printf 'x%.0s' $(seq 501))\"}" "$PUB/public/ask")"

# Scenario 1: a citizen who divorced asks for the marital status certificate, from the question to the filled-in form.
# The question names an old ward; if the reply asks which ward is meant, the first candidate is taken, as a citizen would tap it.
SERVICE=1.004873
question="Tôi ở phường Bến Nghé cũ, xin giấy xác nhận tình trạng hôn nhân để kết hôn"
ward=""
reply=$(ask "$(jq -nc --arg q "$question" '{question: $q}')")
for _ in 1 2; do
  case "$(jq -r .kind <<<"$reply")" in
    choose-ward) ward=$(jq -r '.candidates[0].code' <<<"$reply") ;;
    ask-district) ward=$(jq -r '.newCandidates[0].code // empty' <<<"$reply") ;;
    *) break ;;
  esac
  [ -n "$ward" ] || break
  reply=$(ask "$(jq -nc --arg q "$question" --arg w "$ward" '{question: $q, wardCode: $w}')")
done
check "scenario 1: the procedure asks a question from its rules" "clarify rule $SERVICE" "$(jq -r '"\(.kind) \(.source) \(.serviceCode)"' <<<"$reply")"
# Each rule question is answered with the divorced citizen's circumstances; a question the rules ask next takes its first option.
facts='{}'
rounds=0
while [ "$(jq -r '"\(.kind) \(.source)"' <<<"$reply")" = "clarify rule" ] && [ "$rounds" -lt 2 ]; do
  fact=$(jq -r .fact <<<"$reply")
  value=$([ "$fact" = tinh-trang-truoc ] && echo ly-hon || jq -r '.options[0].value' <<<"$reply")
  facts=$(jq -c --arg f "$fact" --arg v "$value" '. + {($f): $v}' <<<"$facts")
  rounds=$((rounds + 1))
  reply=$(ask "$(jq -nc --arg q "$question" --arg s "$SERVICE" --argjson f "$facts" --argjson r "$rounds" --arg w "$ward" \
    '{question: $q, serviceCode: $s, facts: $f, clarifyRounds: $r} + (if $w == "" then {} else {wardCode: $w} end)')")
done
final=$reply
check "scenario 1: the divorce circumstance was sent" ly-hon "$(jq -r '.["tinh-trang-truoc"]' <<<"$facts")"
check "scenario 1: the answer is cited" "answer true" "$(jq -r '"\(.kind) \((.citations | length) > 0)"' <<<"$final")"
check "scenario 1: the facts block states the fee 4.000" true "$(jq '[.blocks[]? | select(.type == "facts") | .items[].value] | any(contains("4.000"))' <<<"$final")"

paper=$(curl -s -X POST -H 'Content-Type: image/png' --data-binary @app/data/sample-papers/quyet-dinh-ly-hon.png \
  "$PUB/public/papers/read?thuTuc=$SERVICE&anh=1&loai=quyet-dinh-ly-hon")
check "scenario 1: the divorce decision is read as that paper" quyet-dinh-ly-hon "$(jq -r .docType <<<"$paper")"
check "scenario 1: the reading has a number field" true "$(jq 'any(.fields[]?; .id == "number")' <<<"$paper")"

# Only the kind of paper and where it came from go to the sheet, never the values read from it.
sheet=$(curl -s -X POST -H 'Content-Type: application/json' "$PUB/public/checklists" -d "$(jq -nc --arg s "$SERVICE" --arg w "$ward" --argjson f "$facts" \
  '{serviceCode: $s, facts: $f, confirmed: [{docType: "quyet-dinh-ly-hon", source: "anh-1"}]} + (if $w == "" then {} else {wardCode: $w} end)')")
check "scenario 1: the sheet has the divorce paper" have "$(jq -r '.checklist.items[] | select(.key == "thong-tin-ly-hon") | .status' <<<"$sheet")"
check "scenario 1: the sheet still misses the declaration" missing "$(jq -r '.checklist.items[] | select(.key == "to-khai") | .status' <<<"$sheet")"
# The number read from the paper must not come back with the stored sheet.
read_number=$(jq -r '.fields[]? | select(.id == "number") | .value' <<<"$paper")
stored=$(curl -s "$PUB/public/checklists/$(jq -r .code <<<"$sheet")")
check "scenario 1: the stored sheet carries no value read from the paper" 0 "$([ -z "$read_number" ] && echo 0 || grep -cF -- "$read_number" <<<"$stored" || true)"

# One code serves the whole life of a sheet: adding the downloaded declaration updates it in place, and the sheet states its next step and how long it is kept.
sheet_code=$(jq -r .code <<<"$sheet")
check "scenario 1: the new sheet says what to do next" true "$(jq '(.checklist.next.step // "") != ""' <<<"$sheet")"
check "scenario 1: the new sheet says until when it is kept" true "$(jq '(.expiresAt // "") != ""' <<<"$sheet")"
updated=$(curl -s -X PATCH -H 'Content-Type: application/json' "$PUB/public/checklists/$sheet_code" -d '{"confirmed":[{"docType":"to-khai","source":"tai-xuong"}]}')
check "scenario 1: the sheet keeps its code after the declaration is added" "$sheet_code" "$(jq -r .code <<<"$updated")"
check "scenario 1: the declaration counts as in hand" have "$(jq -r '.checklist.items[] | select(.key == "to-khai") | .status' <<<"$updated")"
check "scenario 1: the updated sheet still says what to do next" true "$(jq '(.checklist.next.step // "") != ""' <<<"$updated")"
check "scenario 1: the updated sheet still says until when it is kept" true "$(jq '(.expiresAt // "") != ""' <<<"$updated")"
check "scenario 1: ticking a paper the sheet does not have is refused" 400 \
  "$(curl -s -o /dev/null -w '%{http_code}' -X PATCH -H 'Content-Type: application/json' "$PUB/public/checklists/$sheet_code" -d '{"tick":["khong-co"]}')"

# Values read from papers travel in `papers` for the in-memory checks only: a distinctive fake name and number must not come back from the stored sheet.
probe_name="Zqxvk Tenriêng Probe"
probe_number="987654321098"
probed=$(curl -s -X POST -H 'Content-Type: application/json' "$PUB/public/checklists" -d "$(jq -nc --arg s "$SERVICE" --arg n "$probe_name" --arg i "$probe_number" \
  '{serviceCode: $s, facts: {}, confirmed: [{docType: "can-cuoc", source: "anh-1"}], papers: [{source: "anh-1", docType: "can-cuoc", fields: [{id: "holderName", value: $n, checked: true}, {id: "id_number", value: $i, checked: true}]}]}')")
probed_code=$(jq -r '.code // empty' <<<"$probed")
check "scenario 1: a sheet that was sent papers with values is made" true "$([ -n "$probed_code" ] && echo true || echo false)"
probed_stored=$(curl -s "$PUB/public/checklists/$probed_code")
check "scenario 1: the stored sheet carries neither the name nor the number sent with the papers" 0 \
  "$(printf '%s\n%s\n' "$probed" "$probed_stored" | grep -cF -e "$probe_name" -e "$probe_number" || true)"

# The prefilled declaration is a PDF; the values go in the request and are not kept.
values=$(jq -c '[.fields[]? | {key: .id, value: .value}] | from_entries' <<<"$paper")
# Saved to a file first: piping into `head -c 4` closes the pipe early, and curl then fails with exit 23 under pipefail.
pdf=$(mktemp)
curl -s -o "$pdf" -X POST -H 'Content-Type: application/json' -d "{\"values\":$values}" "$PUB/public/forms/$SERVICE/prefill"
check "scenario 1: the prefilled declaration is a PDF" %PDF "$(head -c 4 "$pdf")"
rm -f "$pdf"

# Photos of papers in the chat (design 2026-11-16-chat-anh-giay-to, section 6.7). These checks run on whichever path PAPER_PROVIDER
# selects: Claude when a key is set (the default), else the local path, where Tesseract reads the lines, the local model picks them
# and the server checks the readings and writes the reply. Run with PAPER_PROVIDER=local to test the local path. Handwriting, telling
# a paper from a picture by sight and the intent of the message are checked only on Claude, by hand (scripts/eval-ocr.mjs --vision).
read_paper() { curl -s -X POST -H 'Content-Type: image/png' --data-binary @"app/data/sample-papers/$1" "$PUB/public/papers/read?anh=$2"; } # file number
as_reading() { jq -c --arg s "anh-$2" '{source: $s, docType: .docType, fields: [.fields[]? | {id, value, checked: (.checked != false)}]}' <<<"$1"; } # reading number
paper_reply() { curl -s -X POST -H 'Content-Type: application/json' -d "$(jq -nc --argjson r "$1" '{message: "", readings: $r}')" "$PUB/public/papers/reply"; } # readings

id_card=$(read_paper can-cuoc.png 1)
check "photos: the ID card has a field checked against a line" true "$(jq '[.fields[]? | select(.checked)] | length > 0' <<<"$id_card")"
birth=$(read_paper giay-khai-sinh-lech.png 2)
mismatch=$(paper_reply "[$(as_reading "$id_card" 1), $(as_reading "$birth" 2)]")
check "photos: an ID card and a birth certificate that differ in the birth date raise a warning" true \
  "$(jq 'any(.blocks[]? | select(.type == "paper-issues") | .items[]?; .fieldId == "holderBirthDate")' <<<"$mismatch")"
residence=$(read_paper xac-nhan-cu-tru-dia-danh-cu.png 1)
place=$(paper_reply "[$(as_reading "$residence" 1)]")
check "photos: an old ward in a residence paper is labelled with the ward it became" true \
  "$(jq 'any(.blocks[]? | select(.type == "place"); .now | contains("Sài Gòn"))' <<<"$place")"
landscape=$(read_paper khong-phai-giay.png 1)
check "photos: a picture with no text is not read as a paper" true "$(jq '.kind != "paper"' <<<"$landscape")"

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
  tok=$(jq -r '.speech[0].token // empty' <<<"$final")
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
    r = re.sub(r"</?en>", "", r)  # sea-g2p marks English stretches with <en> tags; the closing tag is not a slash read aloud
    if "/" in r or (re.search(r"\d+/(\d{4}/)?[A-ZĐ]", c["text"]) and "tháng" in r):
        bad += 1
        print(f'{c["spoken"]!r} -> {r!r}', file=sys.stderr)
print(bad)
PY
  check "speech: golden phrases leave sea-g2p without a slash or a date" 0 "$(docker compose exec -T tts python -I -c "$golden_py" < app/eval/speech-cases.json | tail -1)"
else
  echo "ok   speech: skipped, reading aloud is off"
fi


# Scenario 2: a question without a basis goes to the department, is drafted and approved by two people, and is then answered at once.
# The company-registration question is out of scope for every published procedure. It is no case of app/eval/assistant-cases.json
# and carries the run's stamp, so the item this scenario approves answers only this run's question, never an evaluation case.
question="Thành lập doanh nghiệp tư nhân cần những giấy tờ gì? (đợt thử $(date +%s))"
reply=$(ask "$(jq -nc --arg q "$question" '{question: $q}')")
# The model may ask back before it gives up. With both ask-back rounds used the assistant has to say it has no basis.
if [ "$(jq -r '"\(.kind) \(.source)"' <<<"$reply")" = "clarify ai" ]; then
  reply=$(ask "$(jq -nc --arg q "$question" '{question: $q, clarifyRounds: 2}')")
fi
check "scenario 2: no basis to answer" no-basis "$(jq -r .kind <<<"$reply")"
made=$(curl -s -X POST -H 'Content-Type: application/json' "$PUB/public/questions" \
  -d "$(jq -nc --arg q "$question" '{question: $q, context: {reason: "no-basis"}}')")
qcode=$(jq -r '.code // empty' <<<"$made")
check "scenario 2: the question gets a code" true "$(grep -q '^HD-' <<<"$qcode" && echo true)"
qid=$(call chuyenvien.an /questions | jq -r --arg c "$qcode" '.[] | select(.code == $c) | .id')
check "scenario 2: the specialist sees it as new" moi "$(call chuyenvien.an /questions | jq -r --arg c "$qcode" '.[] | select(.code == $c) | .status')"
check "scenario 2: classify as draft" dang-soan "$(post chuyenvien.an "/questions/$qid/classify" '{"action":"draft"}' | jq -r .status)"
# A second citizen asks the same in other words; the specialist merges it into the main question, so the one approval answers both.
merged_q="Thành lập doanh nghiệp tư nhân cần những giấy tờ gì nhỉ? (đợt thử $(date +%s))"
mcode=$(curl -s -X POST -H 'Content-Type: application/json' "$PUB/public/questions" \
  -d "$(jq -nc --arg q "$merged_q" '{question: $q, context: {reason: "no-basis"}}')" | jq -r '.code // empty')
mid=$(call chuyenvien.an /questions | jq -r --arg c "$mcode" '.[] | select(.code == $c) | .id')
check "scenario 2: a second question is merged into the main one" da-gop "$(post chuyenvien.an "/questions/$mid/classify" "$(jq -nc --arg into "$qid" '{action: "merge", into: $into}')" | jq -r .status)"
ai=$(post chuyenvien.an "/questions/$qid/draft-ai" '{}')
check "scenario 2: the draft assistant returns sources and checks" true "$(jq '(.text | type == "string") and (.citations | type == "array") and (.checks | keys == ["citations","inForce","numbers"]) and (.checks | all(.[]; type == "boolean"))' <<<"$ai")"
# The model's own draft is saved when it passes all three checks; otherwise a fixed one grounded in a published procedure stands in,
# so the rest of the flow is still checked. It has no figures, which the number check would trace to a source.
if [ "$(jq '.checks | length > 0 and all(.[]; . == true)' <<<"$ai" 2>/dev/null)" = true ]; then
  draft=$(jq -c --arg t "Giấy tờ thành lập doanh nghiệp tư nhân" '{title: $t, text: .text, citations: [.citations[] | {id}]}' <<<"$ai")
else
  # A question without basis usually gets a draft with no source; on screen 9 the specialist cites one by hand ("Thêm căn cứ",
  # e2e/so-vong-tra-loi.spec.mjs drives it). This script is API-level, so it saves that hand-made draft directly.
  echo "WARN draft-ai did not pass its checks ($(jq -c '.checks' <<<"$ai"), $(jq '.citations | length' <<<"$ai") sources); a fixed draft citing service:1.001193 is saved through the API, as the specialist would cite it by hand" >&2
  draft=$(jq -nc '{title: "Giấy tờ thành lập doanh nghiệp tư nhân", text: "Thành lập doanh nghiệp không thuộc các thủ tục do phường, xã giải quyết, nên hệ thống này chưa hướng dẫn được. Xin liên hệ cơ quan đăng ký kinh doanh.", citations: [{id: "service:1.001193"}]}')
fi
saved=$(put chuyenvien.an "/questions/$qid/draft" "$draft")
check "scenario 2: the draft passes the three checks" true "$(jq '.checks | length > 0 and all(.[]; . == true)' <<<"$saved")"
check "scenario 2: the specialist cannot approve the answer" 403 "$(code chuyenvien.an "/questions/$qid/approve" -X POST -d '{}')"
check "scenario 2: submit for approval" cho-duyet "$(post chuyenvien.an "/questions/$qid/submit" '{}' | jq -r .status)"
check "scenario 2: the leader sees it in the approval queue" true "$(call lanhdao.so /approvals | jq --arg id "$qid" '.answers | any(.id == $id)')"
approved=$(post lanhdao.so "/questions/$qid/approve" '{}')
check "scenario 2: the leader approves it" true "$(jq 'has("knowledgeId")' <<<"$approved")"
status=""
for _ in $(seq 10); do
  status=$(curl -s "$PUB/public/questions/$qcode" | jq -r .status)
  [ "$status" = da-tra-loi ] && break
  sleep 2
done
check "scenario 2: the citizen sees the question answered" da-tra-loi "$status"
main_text=$(curl -s "$PUB/public/questions/$qcode" | jq -r '.answer.text // empty')
merged=$(curl -s "$PUB/public/questions/$mcode")
check "scenario 2: the merged question shows as answered" da-tra-loi "$(jq -r .status <<<"$merged")"
check "scenario 2: the merged question shows the main answer" true "$(jq --arg t "$main_text" '($t != "") and .answer.text == $t' <<<"$merged")"
# The new item reaches retrieval a moment after the approval (embedding), and the assistant reloads its lists every 30 seconds.
kt=""
for attempt in $(seq 6); do
  [ "$attempt" -gt 1 ] && sleep 20
  again=$(ask "$(jq -nc --arg q "$question" '{question: $q}')")
  kt=$(jq -r '[.citations[]? | .id | select(startswith("hoi-dap:"))] | first // empty' <<<"$again")
  [ -n "$kt" ] && break
done
check "scenario 2: asked again, the answer cites the approved item" true "$(grep -q '^hoi-dap:KT-' <<<"$kt" && echo true)"
kt_id=${kt#hoi-dap:}
if [ -n "$kt_id" ]; then
  check "scenario 2: the approved item is linked data" 200 "$(curl -s -o /dev/null -w '%{http_code}' -H 'Accept: application/ld+json' "$PUB/id/hoi-dap/$kt_id")"
else
  echo "FAIL scenario 2: the asked-again answer never cited a hoi-dap item after 6 tries, so its page is not checked"
  fail=1
fi

# Scenario 2, the Làm rõ stage (design 2026-11-16-lam-ro-voi-nguoi-dan): the Sở asks the citizen the rule question of the
# procedure, the citizen taps a choice on the tracking page, the choice becomes a fact and the officer drafts. No model on this path.
# POST /public/questions takes 5 a minute from one IP and this is the third of the run: a 429 waits out the minute once.
cq_body=$(jq -nc --arg q "Xin giấy xác nhận tình trạng hôn nhân cần chuẩn bị gì? (đợt thử $(date +%s))" --arg s "$SERVICE" '{question: $q, context: {reason: "no-basis", serviceCode: $s}}')
send_cq() { curl -s -w '\n%{http_code}' -X POST -H 'Content-Type: application/json' -d "$cq_body" "$PUB/public/questions"; }
cq_sent=$(send_cq || true)
if [ "$(tail -n1 <<<"$cq_sent")" = 429 ]; then sleep 60; cq_sent=$(send_cq || true); fi
cq_code=$(sed '$d' <<<"$cq_sent" | jq -r '.code // empty' 2>/dev/null || true)
if [ -z "$cq_code" ]; then
  echo "FAIL clarify: the question was not sent (HTTP $(tail -n1 <<<"$cq_sent")), so the Làm rõ checks are skipped"
  fail=1
else
  cq=$(call chuyenvien.an /questions | jq -r --arg c "$cq_code" '.[] | select(.code == $c) | .id')
  check "clarify: classified into Làm rõ" lam-ro "$(post chuyenvien.an "/questions/$cq/classify" '{"action":"clarify"}' | jq -r .status)"
  check "clarify: the rule suggestion names the earlier-marriage fact" tinh-trang-truoc "$(call chuyenvien.an "/questions/$cq" | jq -r '.suggestion.factId')"
  check "clarify: the rule question goes to the citizen" cho-dan \
    "$(post chuyenvien.an "/questions/$cq/ask-citizen" '{"text":"Trước đây bạn đã từng kết hôn chưa?","factId":"tinh-trang-truoc"}' | jq -r .status)"
  seen=$(curl -s "$PUB/public/questions/$cq_code")
  check "clarify: the tracking page says the Sở waits, with the three choices of the rule" "cho-ban 3" "$(jq -r '"\(.holder) \(.ask.options | length)"' <<<"$seen")"
  reply_code() { curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d "$1" "$PUB/public/questions/$cq_code/reply"; } # body
  check "clarify: a choice that is no option of the Sở's message is refused" 400 "$(reply_code '{"choice":"khong-co"}')"
  check "clarify: the refused choice left no message" 1 "$(curl -s "$PUB/public/questions/$cq_code" | jq '.messages | length')"
  check "clarify: closing before the wait ran out is refused" 409 "$(code chuyenvien.an "/questions/$cq/close" -X POST -d '{"reason":"Người dân không trả lời trong hạn chờ."}')"
  check "clarify: the citizen taps Đã ly hôn" so-doc "$(curl -s -X POST -H 'Content-Type: application/json' -d '{"choice":"ly-hon"}' "$PUB/public/questions/$cq_code/reply" | jq -r .holder)"
  clarified=$(call chuyenvien.an "/questions/$cq")
  check "clarify: the choice is a fact of the question" ly-hon "$(jq -r '.context.facts["tinh-trang-truoc"]' <<<"$clarified")"
  check "clarify: the officer reads the answer in Làm rõ" "lam-ro true" "$(jq -r '"\(.status) \(.citizenWrote)"' <<<"$clarified")"
  check "clarify: Đã rõ opens drafting" dang-soan "$(post chuyenvien.an "/questions/$cq/clear" '{}' | jq -r .status)"
  check "clarify: the exchange stays with the question" "so dan" "$(call chuyenvien.an "/questions/$cq" | jq -r '[.messages[].from] | join(" ")')"
fi

# M06: legal data. The Luật Hộ tịch 2026 is in the store but takes effect on 2027-03-01, so nothing may use it as a basis yet.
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
  "$(picker chuyenvien.an '2026/QH16' | jq -r '"\(map(select(.id | startswith("luat-ho-tich-2026/"))) | length) \(type == "array")"')"
# The negative above would also pass on an empty picker, so a law in force must show up in the same picker.
check "M06 picker: an article of a law in force is offered" true "$(picker chuyenvien.an 'khai sinh' | jq 'any(.id | startswith("luat-ho-tich-2014/"))')"
# The law of 2026 is on the shelf but not yet in force, so the answer may cite other laws or give no basis, and none of its
# citations may point into that law.
m06_ask=$(ask '{"question":"Luật Hộ tịch mới 2026 quy định thời hạn đăng ký hộ tịch thế nào?"}')
check "M06 assistant: an answer or no basis, and no citation to the law not yet in force" true \
  "$(jq '(.kind == "answer" or .kind == "no-basis" or .kind == "clarify") and all((.citations // [])[]; .uri | contains("luat-ho-tich-2026") | not)' <<<"$m06_ask")"

# M07: laws over time. Asked as of the day the 2026 law takes effect, the law it replaces is no longer a basis.
law5() { curl -s -H 'Accept: application/ld+json' "$PUB/id/law/luat-ho-tich-2014/dieu-5${1:-}"; } # [query]
check "M07 linked data: the old article is in force today and expired as of 2027-03-01" "con-hieu-luc het-hieu-luc" \
  "$(law5 | jq -r '."x:status"') $(law5 '?asOf=2027-03-01' | jq -r '."x:status"')"
check "M07 linked data: a day that does not parse is refused" 400 \
  "$(curl -s -o /dev/null -w '%{http_code}' -H 'Accept: application/ld+json' "$PUB/id/law/luat-ho-tich-2014/dieu-5?asOf=abc")"
m07_ask=$(ask '{"question":"Thời hạn đăng ký khai sinh cho con là bao lâu?","asOf":"2027-03-01"}')
check "M07 assistant: asked as of 2027-03-01, no citation to the law that expired" true \
  "$(jq '(.kind == "answer" or .kind == "no-basis" or .kind == "clarify") and .asOf == "2027-03-01" and all((.citations // [])[]; .uri | contains("luat-ho-tich-2014") | not)' <<<"$m07_ask")"

# Ward map: one row per new ward of the CSV the instance seeds. A CSV may lack some centres, which the map lists apart,
# so only a list with no centre at all fails, and a missing centre must come as null, never as an absent key.
areas=$(curl -s "$PUB/public/areas")
check "areas: a row holds the code, the name and the centre" '["code","lat","lon","name"]' "$(jq -c '.[0] | keys' <<<"$areas")"
check "areas: at least one ward has a numeric centre" true "$(jq 'any(.[]; (.lat | type) == "number" and (.lon | type) == "number")' <<<"$areas")"
check "areas: a ward without a centre has lat and lon null" true "$(jq 'all(.[]; has("lat") and has("lon") and all(.lat, .lon; type == "number" or . == null))' <<<"$areas")"
# tr: BSD wc pads the count with spaces.
check "areas: one row per ward of the seeded CSV" "$(tail -n +2 "app/data/${AREAS_FILE:-areas-hcm.csv}" | cut -d, -f5 | sort -u | wc -l | tr -d ' ')" "$(jq length <<<"$areas")"


# The rules of a procedure and the department dashboard are readable by staff only.
check "rules: a specialist reads the rules of a procedure" 200 "$(code chuyenvien.an /rules/1.004873)"
check "dashboard: a leader reads it" 200 "$(code lanhdao.so /dashboard)"
check "rules: no login, no rules" 401 "$(curl -s -o /dev/null -w '%{http_code}' "$APP/rules/1.004873")"

# Workflow sketch: no model on this path. The sources are uploaded for real and the sketch is built by hand from the fixture's own lines,
# as an officer's kept steps would be; the model's sketching is measured by app/eval/workflow-sketch.mjs, not here.
# A trial procedure the run makes itself (code e2e-…, removed by scripts/clean-test-data.sh), so no real procedure gets a workflow of the test.
WF_SERVICE=e2e-quy-trinh
check "workflow: the trial procedure is created" true \
  "$(put chuyenvien.an "/designer/services/$WF_SERVICE" "$(jq -nc --arg c "$WF_SERVICE" '{identifier: $c, name: "Thủ tục thử quy trình", "x:jurisdiction": "bat-ky"}')" | jq -r '.saved // false')"
DOCX_MIME=application/vnd.openxmlformats-officedocument.wordprocessingml.document
src=$(curl -s -X POST -H "Authorization: Bearer $(token chuyenvien.an)" -H "Content-Type: $DOCX_MIME" -H 'X-File-Name: QT-cap-ban-sao.docx' \
  --data-binary @app/test-fixtures/qt-cap-ban-sao.docx "$APP/designer/services/$WF_SERVICE/workflow/sources")
sha=$(jq -r '.sha256 // empty' <<<"$src")
check "workflow: the fixture is stored as a source" true "$([ -n "$sha" ] && echo true || echo false)"
src_lines=$(call chuyenvien.an "/designer/workflow/sources/$sha")
# Steps 1, 2 and the last one, each quoting the first two cells of its stored line.
cell() { jq -r --argjson n "$1" '.lines[] | select(.n == $n) | .text | split(" | ")[0:2] | join(" | ")' <<<"$src_lines"; } # line-number
wf_luong() { # quote-of-step-2
  jq -nc --arg sha "$sha" --arg q1 "$(cell 3)" --arg q2 "$1" --arg q3 "$(cell 9)" '
    # An unedited step carries the time the server reads from its line (luong.js sourcedTime); the line of step 2 names another lane.
    def step($id; $title; $lane; $kind; $n; $q; $next; $time): {id: $id, kind: $kind, title: $title, lane: $lane, time: $time, next: $next, src: {source: "s1", from: $n, to: $n, quote: $q}, status: "kept"};
    def t($text; $hours): {text: $text, hours: $hours, days: null};
    {prompt: "e2e", sources: [{id: "s1", name: "QT-cap-ban-sao.docx", sha256: $sha, lines: 9}],
     lanes: [{id: "mot-cua", name: "Bộ phận một cửa", color: 0}, {id: "chuyen-mon", name: "Công chức xử lý", color: 1}],
     steps: [step("b1"; "Tiếp nhận hồ sơ"; "mot-cua"; "start"; 3; $q1; [{to: "b2"}]; t("01 giờ làm việc"; 1)), step("b2"; "Phân công giải quyết hồ sơ"; "chuyen-mon"; "task"; 4; $q2; [{to: "b3"}]; t(null; null)), step("b3"; "Trả kết quả"; "mot-cua"; "end"; 9; $q3; []; t("Theo giấy hẹn"; null))]}'
}
wf=$(post chuyenvien.an /drafts "$(jq -nc --arg r "$WF_SERVICE" --argjson b "$(wf_luong "$(cell 4)")" '{kind: "quy-trinh", ref: $r, body: $b}')")
wf_id=$(jq -r '.id // empty' <<<"$wf")
check "workflow: the draft is created" true "$([ -n "$wf_id" ] && echo true || echo false)"
check "workflow: a second open sketch for the procedure is refused" 409 \
  "$(code chuyenvien.an /drafts -X POST -d "$(jq -nc --arg r "$WF_SERVICE" --argjson b "$(wf_luong "$(cell 4)")" '{kind: "quy-trinh", ref: $r, body: $b}')")"

# Trial run (step 6): the open draft is saved with a fixed workflow that has an AI step and a gate, so the run does not hang on
# what the model sketched; it runs on the real Flowable, stops at the gate even if the AI job fails, and ends on the branch taken.
# It goes into the draft just created, whose sketched steps the checks below save again: a procedure holds one open workflow draft.
trial_luong=$(jq -nc --arg sha "$sha" '
  def step($id; $kind; $title; $lane; $hours; $next): {id: $id, kind: $kind, title: $title, lane: $lane, time: {text: null, hours: $hours, days: null}, next: $next, src: {source: null, from: null, to: null, quote: ""}, status: "kept"};
  {prompt: "e2e", sources: [{id: "s1", name: "QT-cap-ban-sao.docx", sha256: $sha, lines: 9}],
   lanes: [{id: "mot-cua", name: "Bộ phận một cửa", color: 0}, {id: "tro-ly-ai", name: "Trợ lý AI", color: 6}, {id: "lanh-dao", name: "Lãnh đạo phòng", color: 1}],
   steps: [step("t1"; "start"; "Tiếp nhận hồ sơ"; "mot-cua"; null; [{to: "t2"}]), step("t2"; "task"; "Kiểm tra thành phần hồ sơ"; "mot-cua"; 2; [{to: "t3"}]),
     (step("t3"; "ai"; "Đọc giấy tờ"; "tro-ly-ai"; null; [{to: "t4"}]) + {does: "doc-giay"}),
     step("t4"; "gate"; "Xác nhận kết quả đọc"; "lanh-dao"; 1; [{to: "t5", label: "Đạt"}, {to: "t6", label: "Chưa đạt: trả bổ sung"}]),
     step("t5"; "end"; "Trả kết quả"; "mot-cua"; null; []), step("t6"; "end"; "Trả hồ sơ bổ sung"; "mot-cua"; null; [])]}')
put chuyenvien.an "/drafts/$wf_id" "$(jq -nc --argjson b "$trial_luong" '{body: $b}')" >/dev/null
trial_hash=$(call chuyenvien.an "/designer/services/$WF_SERVICE/trials/source" | jq -r .luongHash)
trial_id=$(post chuyenvien.an "/designer/services/$WF_SERVICE/trials" '{"sample":"ba-giay"}' | jq -r '.id // empty')
check "trial: a run starts" true "$([ -n "$trial_id" ] && echo true || echo false)"
trial=""
for _ in $(seq 120); do
  trial=$(call chuyenvien.an "/designer/trials/$trial_id")
  [ "$(jq -r '.state.waiting.stepId // empty' <<<"$trial")" = t4 ] || [ "$(jq -r .status <<<"$trial")" != dang-chay ] && break
  sleep 1
done
check "trial: the run stops at the gate after the AI step" "dang-chay t4 gate" "$(jq -r '"\(.status) \(.state.waiting.stepId) \(.state.waiting.kind)"' <<<"$trial")"
check "trial: the AI step left a line in the log" true "$(jq '[.state.log[] | select(.kind == "ai" and .stepId == "t3")] | length == 1' <<<"$trial")"
check "trial: a leader cannot choose for the officer who started the run" 403 \
  "$(code lanhdao.so "/designer/trials/$trial_id/choose" -X POST -d '{"branch":"t5"}')"
post chuyenvien.an "/designer/trials/$trial_id/choose" '{"branch":"t5"}' >/dev/null
for _ in $(seq 60); do
  trial=$(call chuyenvien.an "/designer/trials/$trial_id")
  [ "$(jq -r .status <<<"$trial")" != dang-chay ] && break
  sleep 1
done
check "trial: the run ends on the branch taken" "xong t5" "$(jq -r '"\(.status) \(.state.log[-1].stepId)"' <<<"$trial")"
check "trial: the newest run matches the workflow it ran" true \
  "$(call chuyenvien.an "/designer/services/$WF_SERVICE/trials/latest?hash=$trial_hash" | jq -r '"\(.matches) \(.run.id)"' | grep -qx "true $trial_id" && echo true || echo false)"
svc=$(curl -sf "$TOKEN_URL" -d grant_type=client_credentials -d client_id=vnegov-bff --data-urlencode "client_secret=$BFF_CLIENT_SECRET" | jq -r .access_token)
check "trial: no instance of the trial process is left on Flowable" 0 \
  "$(curl -s -H "Authorization: Bearer $svc" "http://localhost:${GATEWAY_PORT:-9080}/workflow/runtime/process-instances?processDefinitionKey=thu-$WF_SERVICE" | jq -r .total)"

# A quote that is not in the stored document must stop the submission.
put chuyenvien.an "/drafts/$wf_id" "$(jq -nc --argjson b "$(wf_luong 'Câu này không có trong tài liệu')" '{body: $b}')" >/dev/null
check "workflow: a forged quote is refused on submit" 422 "$(code chuyenvien.an "/drafts/$wf_id/submit" -X POST -d '{}')"
put chuyenvien.an "/drafts/$wf_id" "$(jq -nc --argjson b "$(wf_luong "$(cell 4)")" '{body: $b}')" >/dev/null
check "workflow: submit for approval" cho-duyet "$(post chuyenvien.an "/drafts/$wf_id/submit" '{}' | jq -r .status)"
check "workflow: the author cannot approve" 403 "$(code chuyenvien.an "/drafts/$wf_id/approve" -X POST -d '{}')"
check "workflow: the leader approves it" da-duyet "$(post lanhdao.so "/drafts/$wf_id/approve" '{}' | jq -r .status)"
check "workflow: GET shows the approved workflow" "3 null" "$(call chuyenvien.an "/designer/services/$WF_SERVICE/workflow" | jq -r '"\(.approved.steps | length) \(.draft)"')"

# Page sweep, after scenario 2 so that the approved item has its page. A browser asks for HTML; the static shell answers.
check "large-text mode: an old QR at / is sent to Q&A with its flag" "302 $PUB/hoi-dap?cao-tuoi=1" "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$PUB/?cao-tuoi=1")"
for page in / /hoi-dap /thu-tuc /doc-giay /phieu /theo-doi /so/hang-viec /so/duyet /so/tri-thuc /so/dieu-hanh /thiet-ke /truy-cap-mcp /do-thi /nguon /id/area/26740 ${kt_id:+"/id/hoi-dap/$kt_id"}; do
  check "page: $page opens" 200 "$(curl -s -o /dev/null -w '%{http_code}' -H 'Accept: text/html' "$PUB$page")"
done

# Last, because it uses up the minute's question limit: the eleventh call within a minute is refused.
codes=$(for _ in $(seq 11); do curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'Content-Type: application/json' -d '{}' "$PUB/public/ask"; done)
check "assistant: rate limited within a minute" 429 "$(tail -1 <<<"$codes")"

exit $fail
