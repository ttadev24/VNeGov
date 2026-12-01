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
n=${1:-30}
[[ $n =~ ^[1-9][0-9]*$ ]] || { echo "Invalid N: $n" >&2; exit 1; }
net=$(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$(docker compose ps -q app)" | awk '{print $1}')
# One JSON body per line; a read loop, not mapfile, so bash 3.2 runs it too.
bodies=()
while IFS= read -r body; do bodies+=("$body"); done < <(jq -c --argjson n "$n" '[.[] | select(.group == "legacy" or .group == "procedure") | {question}]
  | . as $q | range($n) | $q[. % ($q | length)]' app/eval/assistant-cases.json)

# Runs inside each container ($0 = request body); prints "<status> <seconds> <reply kind>".
probe='b=$(curl -s --max-time 300 -w "\n%{http_code} %{time_total}" -H "Content-Type: application/json" -d "$0" http://app:8000/public/ask)
kind=$(printf "%s" "$b" | sed "\$d" | sed -n "s/.*\"kind\":\"\([a-z-]*\)\".*/\1/p")
echo "$(printf "%s" "$b" | tail -n 1) ${kind:-none}"'

started=$(date +%s)
results=$(printf '%s\0' "${bodies[@]}" | xargs -0 -P "$n" -I{} \
  docker run --rm --network "$net" --entrypoint sh curlimages/curl:8.11.1 -c "$probe" {})
echo "$n requests in $(( $(date +%s) - started )) s (wall clock, includes container start)"
echo "status, reply kind:"; awk '{print "  " $1, $3}' <<<"$results" | sort | uniq -c
# Nearest-rank percentile: the smallest time that at least p of the requests did not exceed.
sort -n -k2 <<<"$results" | awk 'function rank(p, r) { r = int(NR * p); return r < NR * p ? r + 1 : r }
  {t[NR] = $2} END { printf "seconds per request: p50 %.1f, p95 %.1f, max %.1f\n", t[rank(0.5)], t[rank(0.95)], t[NR] }'
if awk '($1 ~ /^5/ && $1 != 503) || $1 == "000" {bad = 1} END {exit !bad}' <<<"$results"; then
  echo "FAIL: 5xx other than 503, or no response" >&2; exit 1
fi
