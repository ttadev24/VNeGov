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

if [ $# -lt 4 ] || [ $# -gt 5 ]; then
  echo "Dùng: $0 <thư-mục-thủ-tục> <mã-ngoai-…> <tên> <thư-mục-ra> [tệp-khoá]" >&2
  exit 2
fi
publisher=$2
# Checked before any folder is made, so a wrong id leaves nothing behind (same rule as server/kyGoiNgoai.js).
if ! [[ $publisher =~ ^ngoai-[a-z0-9-]+$ ]] || [ ${#publisher} -gt 30 ]; then
  echo "Mã «$publisher» không dùng được: nhà phát hành ngoài gốc phải dùng mã bắt đầu bằng ngoai-, chỉ gồm a-z, 0-9 và dấu gạch, dài 2 đến 30 ký tự." >&2
  exit 1
fi
src=$(cd "$1" && pwd)
name=$3
mkdir -p "$4"
out=$(cd "$4" && pwd)
key=${5:-$out/../khoa-$publisher.key}
mkdir -p "$(dirname "$key")"
key_dir=$(cd "$(dirname "$key")" && pwd)
key_file=$(basename "$key")
# The output folder is what gets served; a seed inside it would hand the signing key to every reader.
case "$key_dir/" in
  "$out"/*) echo "Tệp khoá phải nằm ngoài thư mục ra $out (thư mục này được phục vụ công khai)" >&2; exit 2 ;;
esac

# The app image already has Node and the package code, so the host needs only Docker.
image=${VNEGOV_APP_IMAGE:-vnegov-app}
if ! docker image inspect "$image" >/dev/null 2>&1; then
  echo "Chưa có image $image: chạy docker compose build app, hoặc đặt VNEGOV_APP_IMAGE=<project>-app" >&2
  exit 1
fi
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -v "$src:/in:ro" -v "$out:/out" -v "$key_dir:/key" \
  --entrypoint node "$image" server/kyGoiNgoai.js /in "$publisher" "$name" /out "/key/$key_file"
