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
# The browser flows of the citizen and the Sở (e2e/*.spec.mjs but mcp.spec.mjs) against the running stack of ENV_FILE, with the
# LLM, OCR and voice. Arguments go to Playwright, e.g. `./scripts/e2e-browser.sh hoi-dap.spec.mjs`. SHOTS=<dir> also saves
# screenshots of the light-theme check there. Traces of failed tests go to the system temp folder, never into the checkout.
cd "$(dirname "$0")/.."
ENV_FILE=${ENV_FILE:-.env}
set -a; . "./$ENV_FILE"; set +a
export APP_PORT=${APP_PORT:-8000}

for _ in $(seq 60); do curl -sf -o /dev/null "http://localhost:$APP_PORT/public/instance" && break; sleep 2; done
# Right after a start the model, the voice and OCR report "down" for a while; the flows wait until no service does.
for _ in $(seq 60); do
  curl -sf "http://localhost:$APP_PORT/public/status" | jq -e 'all(.services[]; .state != "down")' >/dev/null && break
  sleep 3
done
cd e2e
npm ci --no-audit --no-fund
npx playwright install --only-shell chromium
npx playwright test --project=desktop --project=phone "$@"
