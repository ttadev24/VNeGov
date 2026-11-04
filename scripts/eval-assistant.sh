#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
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
