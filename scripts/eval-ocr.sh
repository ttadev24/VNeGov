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
# Prints `engine | đúng trường % | giây/trang | RAM tối đa` for the OCR service at OCR_URL (default http://127.0.0.1:8000).
# OCR_CONTAINER (optional) is the container whose peak memory `docker stats` samples while the run goes on.
out=$(mktemp)
trap 'rm -f "$out" "$out.mem"; [[ -z ${sampler:-} ]] || kill "$sampler" 2>/dev/null || true' EXIT
if [[ -n ${OCR_CONTAINER:-} ]]; then
  while true; do docker stats --no-stream --format '{{.MemUsage}}' "$OCR_CONTAINER" >>"$out.mem" 2>/dev/null || true; sleep 0.5; done &
  sampler=$!
fi
node scripts/eval-ocr.mjs "$@" >"$out"
peak="không đo"
if [[ -s $out.mem ]]; then
  peak=$(awk '{ v = $1; u = v; gsub(/[0-9.]/, "", u); sub(/[A-Za-z]+$/, "", v); m = (u == "GiB") ? v * 1024 : (u == "KiB") ? v / 1024 : v; if (m > max) max = m } END { printf "%d MiB", max }' "$out.mem")
fi
node -e '
const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
console.log("engine | đúng trường % | thời gian trung bình/trang | RAM tối đa")
console.log(`${r.engine} | ${r.fieldAccuracy} | ${r.secondsPerPage} s | ${process.argv[2]}`)
console.log(`  ảnh phẳng ${r.plainAccuracy} %, ảnh chụp nghiêng ${r.tiltedAccuracy} %, PDF quét ${r.pdfAccuracy} %`)
for (const f of r.files.filter((x) => x.missed.length)) console.log(`  thiếu ${f.file}: ${f.missed.join(", ")}`)
' "$out" "$peak"
[[ -z ${KEEP_JSON:-} ]] || cp "$out" "$KEEP_JSON"
