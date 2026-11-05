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
# Runs the assistant evaluation (real area data, retrieval and LLM; nothing is written to the database) and keeps the
# JSON result in app/eval/results/. Needs the stack running (docker compose up -d). The working tree's app/server and
# app/eval are mounted into a one-off app container, so the code measured is the code checked out, not the built image.
# Usage: scripts/eval-assistant.sh [label]   (result: app/eval/results/assistant-<date>[-label].json)
set -euo pipefail
cd "$(dirname "$0")/.."
label=${1:+-$1}
[[ -z $label || $label =~ ^-[a-z0-9-]+$ ]] || { echo "Invalid label: $1" >&2; exit 1; }
commit=$(git rev-parse --short HEAD)$(git diff --quiet HEAD -- app/server app/eval || echo '-dirty')
out="app/eval/results/assistant-$(date +%F)$label.json"
docker compose run --rm --no-deps -T -e EVAL_COMMIT="$commit" \
  -v "$PWD/app/server:/app/server:ro" -v "$PWD/app/eval:/app/eval:ro" app node eval/assistant.js >"$out.tmp"
mv "$out.tmp" "$out"
echo "Result saved to $out" >&2
