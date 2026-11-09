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
label=${1:+-$1}
[[ -z $label || $label =~ ^-[a-z0-9-]+$ ]] || { echo "Invalid label: $1" >&2; exit 1; }
ENV_FILE=${ENV_FILE:-.env}
commit=$(git rev-parse --short HEAD)$(git diff --quiet HEAD -- app/server app/eval || echo '-dirty')
out="app/eval/results/reader-$(date +%F)$label.json"
# A variable without a value passes the caller's value through, so READER_MODEL=qwen3:8b ./scripts/eval-reader.sh measures that model
# and an unset one leaves the setting of the .env file.
docker compose --env-file "$ENV_FILE" run --rm --no-deps -T -e EVAL_COMMIT="$commit" \
  -e READER_MODEL -e OLLAMA_URL -e READER_CONTEXT -e EVAL_RUNS \
  -v "$PWD/app/server:/app/server:ro" -v "$PWD/app/eval:/app/eval:ro" app node eval/reader.js >"$out.tmp"
mv "$out.tmp" "$out"
echo "Result saved to $out" >&2
# The gate is the last object of the result; its indent is the only one with four spaces before "pass".
if grep -q '^    "pass": false' "$out"; then
  echo "Gate failed, see the reasons in $out" >&2
  exit 1
fi
