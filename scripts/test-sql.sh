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
ENV_FILE=${ENV_FILE:-.env}
psql_in() { docker compose --env-file "$ENV_FILE" exec -T postgres psql -U postgres -v ON_ERROR_STOP=1 -q; }
for f in app/sql/tests/*.sql; do
  echo "== $f"
  case "$f" in
    # The clean-up runs between the set-up and the checks, in the same session; it opens its own transaction.
    *_clean_test.sql) { sed '/^-- CLEAN$/,$d' "$f"; cat e2e/lib/clean.sql; sed '1,/^-- CLEAN$/d' "$f"; } | psql_in ;;
    *) psql_in < "$f" ;;
  esac
done
echo "SQL tests passed"
