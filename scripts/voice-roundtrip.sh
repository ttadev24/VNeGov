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
# Reads a sentence aloud with the tts container and lets the asr container listen to it: the same round trip the BFF makes
# before it plays a sentence. Usage: voice-roundtrip.sh <tts-container> <asr-container> (both on one Docker network).
set -euo pipefail
cd "$(dirname "$0")/.."

[ $# -eq 2 ] || { echo "usage: $0 <tts-container> <asr-container>" >&2; exit 2; }
tts=$1
asr=$2

heard=$(docker exec -i "$tts" python -I - "$asr" <<'PY'
import io, json, sys, urllib.request as u, wave
import numpy as np

def post(url, body, content_type):
    return u.urlopen(u.Request(url, body, {"Content-Type": content_type}), timeout=120).read()

pcm = post("http://localhost:8080/speak", json.dumps({"text": "Đăng ký khai sinh cần giấy tờ gì"}).encode(), "application/json")
samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32)
samples = samples[: len(samples) // 3 * 3].reshape(-1, 3).mean(axis=1)  # 48 kHz to 16 kHz: mean of 3 samples
wav = io.BytesIO()
with wave.open(wav, "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(16000)
    w.writeframes(samples.astype("<i2").tobytes())
print(json.loads(post(f"http://{sys.argv[1]}:8080/transcribe", wav.getvalue(), "audio/wav"))["text"])
PY
)

# tr, not ${heard,,}: macOS ships bash 3.2
lower=$(printf %s "$heard" | tr '[:upper:]' '[:lower:]')
if [[ "$lower" == *"khai sinh"* ]]; then
  echo "ok   voice: the speech read by $tts was heard by $asr as \"$heard\""
else
  echo "FAIL voice: expected the heard text to contain \"khai sinh\", got \"$heard\""
  exit 1
fi
