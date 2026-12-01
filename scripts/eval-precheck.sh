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
commit=$(git rev-parse --short HEAD)$(git diff --quiet HEAD -- app/server app/eval app/data || echo '-dirty')
out="app/eval/results/precheck-$(date +%F)$label.json"
docker compose run --rm --no-deps -T -e EVAL_COMMIT="$commit" \
  -v "$PWD/app/server:/app/server:ro" -v "$PWD/app/eval:/app/eval:ro" -v "$PWD/app/data:/app/data:ro" \
  app node eval/precheck.js >"$out.tmp" || { rm -f "$out.tmp"; exit 1; }
mv "$out.tmp" "$out"
echo "Result saved to $out" >&2
