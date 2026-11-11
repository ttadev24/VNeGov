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
[ -f .env ] || { echo "No .env here; run ./scripts/init-env.sh first." >&2; exit 1; }

# Never "down -v": Keycloak imports its realm and OpenBao writes kv/app on the first start only, so a
# change to either reaches a running machine through a script like upgrade-guest.sh below, or by hand.
# Adds only the keys a newer release needs (for example GUEST_CLIENT_SECRET); existing values stay.
./scripts/init-env.sh
docker compose up -d --build
# Keycloak and OpenBao read new clients and secrets on the first start only; this adds them to a running machine.
./scripts/upgrade-guest.sh
# The MCP plug-in is on when compose.mcp.yml is listed (the environment wins over .env, as for docker compose).
case ":${COMPOSE_FILE:-$(sed -n 's/^COMPOSE_FILE=//p' .env)}:" in
  *:compose.mcp.yml:*) ./scripts/upgrade-mcp.sh ;;
esac
# git pull replaces platform/apisix/*.yaml with a new file (a new inode) while the gateway's single-file bind mount
# still points at the old one, and "up -d" sees no config change, so new routes would 404. Recreating it always costs
# a few seconds of gateway downtime per deploy.
docker compose up -d --force-recreate --no-deps gateway
./scripts/smoke.sh
