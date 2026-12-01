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
"""Text to speech over HTTP: POST /speak {"text": "..."} answers 16-bit mono PCM at 48 kHz; POST /normalize {"text": "..."} answers the words sea-g2p reads; GET / answers 200 once the model is loaded."""
import json
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import onnxruntime
import soxr
import vieneu._v3_turbo_engine.onnx_runtime_lite as lite
from sea_g2p import Normalizer
from vieneu import Vieneu

onnxruntime.disable_telemetry_events()  # no usage events from the runtime

MODELS = "/models"
RATE = 48000
MAX_CHARS = 400  # a sentence of at most 256 characters can grow when numbers and document codes are spelled out
MAX_BODY = 4096
MODEL = os.environ.get("TTS_MODEL", "turbo")
THREADS = int(os.environ.get("TTS_THREADS", "4"))

# V3TurboVieNeuTTS swallows codec_dir in **kwargs, so the engine would look for the codec on the Hugging Face Hub;
# the wrapper hands it our pinned copy instead of changing the library.
_engine_init = lite.OnnxV3LiteEngine.__init__


def _init_with_local_codec(self, *args, **kwargs):
    kwargs.setdefault("codec_dir", f"{MODELS}/codec")
    _engine_init(self, *args, **kwargs)


lite.OnnxV3LiteEngine.__init__ = _init_with_local_codec

if MODEL == "turbo":
    tts = Vieneu(mode="v3turbo", onnx_dir=f"{MODELS}/turbo", precision="fp32", threads=THREADS)
    source_rate, default_voice = 48000, "Adam bựa"
elif MODEL == "nano":
    tts = Vieneu(mode="v3nano", onnx_dir=f"{MODELS}/nano", threads=THREADS)
    source_rate, default_voice = 24000, "Adam"
else:
    sys.exit(f"TTS_MODEL must be turbo or nano, got {MODEL!r}")

VOICE = os.environ.get("TTS_VOICE") or default_voice
voices = [name for _, name in tts.list_preset_voices()]
if VOICE not in voices:
    sys.exit(f"TTS_VOICE {VOICE!r} is not a voice of the {MODEL} model: {', '.join(voices)}")

normalizer = Normalizer()
speak_lock = threading.Lock()  # one generation at a time; the BFF queue already limits how many requests arrive


def speak(text):
    with speak_lock:
        audio = np.asarray(tts.infer(text, voice=VOICE), dtype=np.float32).squeeze()
    if source_rate != RATE:
        audio = soxr.resample(audio, source_rate, RATE)
    return (np.clip(audio, -1.0, 1.0) * 32767).astype("<i2").tobytes()


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body, content_type="application/json; charset=utf-8"):
        data = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path != "/":
            return self.reply(400, {"error": "bad request"})
        self.reply(200, {"ok": True, "model": MODEL, "voice": VOICE})

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        if self.path not in ("/speak", "/normalize") or not 0 < length <= MAX_BODY:
            return self.reply(400, {"error": "bad request"})
        try:
            text = json.loads(self.rfile.read(length))["text"]
        except (ValueError, KeyError, TypeError):
            return self.reply(400, {"error": "expected JSON with a text field"})
        if not isinstance(text, str) or not text.strip() or len(text) > MAX_CHARS:
            return self.reply(400, {"error": f"text must be 1 to {MAX_CHARS} characters"})
        if self.path == "/normalize":
            return self.reply(200, {"text": normalizer.normalize(text)})
        self.reply(200, speak(text), f"audio/L16;rate={RATE};channels=1")

    def log_message(self, *_):  # one line per request would drown the compose logs
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
