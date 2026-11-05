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
# Deploys a BPMN file to the platform. The app shows the new process without any code change.
# Usage: scripts/deploy-process.sh path/to/process.bpmn20.xml
set -euo pipefail
cd "$(dirname "$0")/.."
file=${1:?usage: $0 <file.bpmn20.xml>}
[ -f "$file" ] || { echo "No such file: $file" >&2; exit 1; }
set -a; . ./.env; set +a

token=$(curl -sf http://localhost:8080/realms/vnegov/protocol/openid-connect/token \
  -d grant_type=client_credentials -d client_id=vnegov-bff \
  --data-urlencode "client_secret=$BFF_CLIENT_SECRET" | jq -r .access_token)
curl -sf -H "Authorization: Bearer $token" -F "file=@$file" \
  http://localhost:9080/workflow/repository/deployments | jq '{id, name, deploymentTime}'
