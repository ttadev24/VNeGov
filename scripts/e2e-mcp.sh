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
# The MCP plug-in end to end (e2e/mcp.spec.mjs): its own stack without LLM and voice, so it runs next to a stack from
# .env and touches nothing of it. KEEP=1 leaves the stack and its env file up for debugging; run again to reuse them.
# SHOTS=<dir> also saves screenshots of /truy-cap-mcp at 1280 and 390 px there.
cd "$(dirname "$0")/.."
ENV_FILE=.env.e2e-mcp # git-ignored (.env.*)
dc() { docker compose --env-file "$ENV_FILE" "$@"; }

finish() {
  status=$?
  if [ "${KEEP:-0}" = 1 ]; then
    echo "e2e-mcp: KEEP=1, stack $(grep '^COMPOSE_PROJECT_NAME=' "$ENV_FILE" | cut -d= -f2) and $ENV_FILE kept"
  elif [ -f "$ENV_FILE" ]; then
    dc down -v --remove-orphans >/dev/null 2>&1 || echo "e2e-mcp: could not take the stack down" >&2
    rm -f "$ENV_FILE"
  fi
  if [ "$status" = 0 ]; then echo "e2e-mcp: PASS"; else echo "e2e-mcp: FAIL"; fi
}
trap finish EXIT

if [ ! -f "$ENV_FILE" ]; then
  # init-env.sh always writes .env at the root above its own folder, so it runs from a copy in a temporary folder:
  # the secrets are generated as for a real install while a .env already in this checkout stays untouched.
  tmp=$(mktemp -d)
  mkdir "$tmp/scripts"
  cp scripts/init-env.sh "$tmp/scripts/"
  # Written first: init-env.sh keeps a value that is already there (COMPOSE_FILE among them).
  cat >"$tmp/.env" <<EOF
COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME:-vnegov-mcp-e2e}
COMPOSE_FILE=docker-compose.yml:app/compose.yml:compose.no-llm.yml:compose.no-voice.yml:compose.mcp.yml
APP_PORT=${APP_PORT:-8100}
KEYCLOAK_PORT=${KEYCLOAK_PORT:-8180}
GATEWAY_PORT=${GATEWAY_PORT:-9180}
S3_PORT=${S3_PORT:-8433}
APP_PUBLIC_URL=http://localhost:${APP_PORT:-8100}
PUBLIC_URL=http://localhost:${APP_PORT:-8100}
KEYCLOAK_PUBLIC_URL=http://localhost:${KEYCLOAK_PORT:-8180}
MCP_PUBLIC_URL=http://localhost:${GATEWAY_PORT:-9180}/mcp
EOF
  "$tmp/scripts/init-env.sh" >/dev/null
  install -m 600 "$tmp/.env" "$ENV_FILE"
  rm -rf "$tmp"
fi
set -a; . "./$ENV_FILE"; set +a

echo "e2e-mcp: starting $COMPOSE_PROJECT_NAME (app on $APP_PORT, Keycloak on $KEYCLOAK_PORT, gateway on $GATEWAY_PORT)"
dc up -d --build --wait
# The app has no healthcheck, so --wait does not cover it.
for _ in $(seq 60); do curl -sf -o /dev/null "http://localhost:$APP_PORT/public/instance" && break; sleep 2; done
ENV_FILE=$ENV_FILE ./scripts/upgrade-guest.sh
ENV_FILE=$ENV_FILE ./scripts/upgrade-mcp.sh

(
  cd e2e
  npm ci --no-audit --no-fund
  npx playwright install --only-shell chromium
  ENV_FILE=$ENV_FILE npx playwright test
)
