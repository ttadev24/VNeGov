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
# Removes the data the tests make (questions marked "(đợt thử" or "(kiểm thử", the items approved from them, procedures coded e2e- or 9.,
# the workflows an e2e run approves) from the database of a running stack; see e2e/lib/clean.sql. E2E_KEEP=1 keeps it all.
# A failure prints one WARN line and exits 1; callers that must not turn red because of it add `|| true`.
cd "$(dirname "$0")/.."
ENV_FILE=${ENV_FILE:-.env}
if [ "${E2E_KEEP:-}" = 1 ]; then echo "clean-test-data: E2E_KEEP=1, the test data stays"; exit 0; fi
if ! out=$(docker compose --env-file "$ENV_FILE" exec -T postgres psql -U postgres -v ON_ERROR_STOP=1 -q < e2e/lib/clean.sql 2>&1); then
  echo "WARN clean-test-data: the clean-up failed: $(printf '%s' "$out" | tr '\n' ' ' | cut -c1-300)" >&2
  exit 1
fi
echo "clean-test-data: done"
