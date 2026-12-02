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

# Claude Code PostToolUse hook (Edit|Write): the edited path arrives as JSON on stdin.
# With an argument the path is taken from $1 instead. Exit 2 sends stderr back to Claude.
if [ $# -gt 0 ]; then
  file=$1
else
  file=$(jq -r '.tool_input.file_path // empty')
fi
[ -n "$file" ] && [ -f "$file" ] || exit 0

case "$(basename "$file")" in
  *.js|*.mjs|*.sh|*.yml|*.yaml|*.toml|*.sql|*.html|*.xml|*.css|*.md|Dockerfile) ;;
  *) exit 0 ;;
esac
# Files outside the repo, or ignored by git (node_modules, build output, notes), are not ours.
case "$(realpath "$file")" in "$PWD"/*) ;; *) exit 0 ;; esac
if git check-ignore -q "$file"; then exit 0; fi

head=$(head -n 30 "$file")
# The SPDX tag is split on purpose: reuse reads a literal tag in this line as a license expression and drops the file.
for needle in 'Copyright (C) 2026  HUTECH-FOSS 2026' 'SPDX-''License-Identifier: Apache-2.0' 'https://github.com/ttadev24/VNeGov'; do
  if ! grep -qF "$needle" <<<"$head"; then
    echo "$file: license header missing or wrong (no '$needle' in the first 30 lines). Use the exact header from the "Header giấy phép" section of CONTRIBUTING.md, in this file's comment syntax." >&2
    exit 2
  fi
done
# The closing rule: the line after the repository URL holds at least 20 '=' characters.
rule=$(grep -F -A1 -m1 'https://github.com/ttadev24/VNeGov' <<<"$head" | sed -n 2p)
if [ "$(tr -cd '=' <<<"$rule" | wc -c)" -lt 20 ]; then
  echo "$file: license header has no closing rule of '=' characters after the repository URL line. Use the exact header from the "Header giấy phép" section of CONTRIBUTING.md, in this file's comment syntax." >&2
  exit 2
fi
