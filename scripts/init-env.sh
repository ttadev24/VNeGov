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

umask 077
touch .env
rand() { head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24; }
get() { grep "^$1=" .env | cut -d= -f2- || true; }
add() { [ -n "$(get "$1")" ] || echo "$1=$2" >> .env; }

for name in POSTGRES_PASSWORD AUTHENTICATOR_PASSWORD KEYCLOAK_DB_PASSWORD KEYCLOAK_ADMIN_PASSWORD \
  GATEWAY_CLIENT_SECRET BFF_CLIENT_SECRET GUEST_CLIENT_SECRET DEMO_USER_PASSWORD \
  FLOWABLE_DB_PASSWORD FLOWABLE_ADMIN_PASSWORD S3_ACCESS_KEY S3_SECRET_KEY; do
  add "$name" "$(rand)"
done
# Quoted: the value has a space, and the scripts `source` this file.
add FLOWABLE_BASIC_AUTH "\"Basic $(printf 'rest-admin:%s' "$(get FLOWABLE_ADMIN_PASSWORD)" | base64 -w0)\""

# Key vault (ADR 0014): static unseal key (base64, 32 bytes) and the AppRole the app logs in with.
add OPENBAO_SEAL_KEY "$(head -c 32 /dev/urandom | base64 | tr -d '\n')"
add BAO_APP_ROLE_ID "$(rand)"
add BAO_APP_SECRET_ID "$(rand)"
# MCP plug-in (compose.mcp.yml): the secret of the MCP service's own client (vnegov-mcp) and the one typed into Claude's connector (mcp-claude).
add MCP_CLIENT_SECRET "$(rand)"
add MCP_CONNECTOR_SECRET "$(rand)"

# Models and LLM concurrency (ADR 0011). On a large-memory GPU (GX10) raise both parallel values together.
add LLM_MODEL qwen3:4b-instruct
add EMBED_MODEL bge-m3
add OLLAMA_NUM_PARALLEL 1
add LLM_CONCURRENCY 1
# Claude by default (ADR 0034): needs ANTHROPIC_API_KEY, else Ollama / local. Set ollama / local to keep everything on this machine.
add LLM_PROVIDER anthropic
grep -q '^ANTHROPIC_API_KEY=' .env || echo 'ANTHROPIC_API_KEY=' >> .env
add ANTHROPIC_MODEL claude-haiku-5-5
add ANTHROPIC_DAILY_CALLS 2000
# Who reads paper photos (ADR 0031, 0034): Claude by default, needs ANTHROPIC_API_KEY, else local (Tesseract + Ollama). Set local to keep the photos on this machine.
add PAPER_PROVIDER anthropic
add PAPER_MAX_FILES 4
# Optional e-mail of a checklist (ADR 0032): off until SMTP_HOST is set. Empty values are written once and left to the operator.
for name in SMTP_HOST SMTP_USER SMTP_PASS MAIL_FROM; do grep -q "^$name=" .env || echo "$name=" >> .env; done
add SMTP_PORT 587
add MAIL_DAILY_MAX 200
# Clarifying a question with the citizen (ADR 0033): the two clocks of a wait and the sweep that acts on them.
add CLARIFY_REMIND_AFTER P2D
add CLARIFY_WAIT_LIMIT P7D
add QUESTION_SWEEP_SECONDS 60
add QUESTION_MESSAGES_TTL_DAYS 30

# Tier 1 + Tier 2; run the model on the GPU when Docker can use one.
gpu=""
docker info 2>/dev/null | grep -q nvidia && gpu=":app/compose.gpu.yml"
add COMPOSE_FILE "docker-compose.yml:app/compose.yml$gpu"

echo ".env ready"
