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
label=${1:+-$1}
[[ -z $label || $label =~ ^-[a-z0-9-]+$ ]] || { echo "Invalid label: $1" >&2; exit 1; }
ENV_FILE=${ENV_FILE:-.env}
commit=$(git rev-parse --short HEAD)$(git diff --quiet HEAD -- app/server app/eval || echo '-dirty')
out="app/eval/results/reader-$(date +%F)$label.json"
# Only variables set in the caller's environment are passed; an unset one must not blank the value from $ENV_FILE.
overrides=()
for var in READER_MODEL OLLAMA_URL READER_CONTEXT EVAL_RUNS; do
  [[ -z ${!var+x} ]] || { overrides+=(-e "$var"); echo "Using $var=${!var} from the environment" >&2; }
done
status=0
docker compose --env-file "$ENV_FILE" run --rm --no-deps -T -e EVAL_COMMIT="$commit" ${overrides[@]+"${overrides[@]}"} \
  -v "$PWD/app/server:/app/server:ro" -v "$PWD/app/eval:/app/eval:ro" app node eval/reader.js >"$out.tmp" || status=$?
# reader.js exits 0 when the gate passes and 3 when it fails; the result is worth keeping in both cases, anything else is a crash.
if [[ $status -ne 0 && $status -ne 3 ]]; then
  rm -f "$out.tmp"
  echo "The measurement crashed (exit $status), no result saved" >&2
  exit 1
fi
mv "$out.tmp" "$out"
echo "Result saved to $out" >&2
if [[ $status -eq 3 ]]; then
  echo "Gate failed, see the reasons in $out" >&2
  exit 1
fi
