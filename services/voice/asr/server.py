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
"""Speech recognition over HTTP: POST /transcribe with a 16 kHz mono 16-bit WAV body answers {"text": "..."}; GET / answers 200."""
import io
import json
import os
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import sherpa_onnx

MODELS = "/models"
MAX_BODY = 2_000_000  # the BFF sends at most 30 seconds, 960 KB

recognizer = sherpa_onnx.OfflineRecognizer.from_transducer(
    encoder=f"{MODELS}/encoder.int8.onnx",
    decoder=f"{MODELS}/decoder.int8.onnx",
    joiner=f"{MODELS}/joiner.int8.onnx",
    tokens=f"{MODELS}/tokens.txt",
    num_threads=int(os.environ.get("ASR_THREADS", "4")),
    sample_rate=16000,
    feature_dim=80,
    decoding_method="greedy_search",
)
decode_lock = threading.Lock()  # one decode at a time; the BFF queue already limits how many requests arrive


def transcribe(wav_bytes):
    with wave.open(io.BytesIO(wav_bytes)) as w:
        if (w.getnchannels(), w.getsampwidth(), w.getframerate()) != (1, 2, 16000):
            raise ValueError("expected 16 kHz mono 16-bit PCM")
        samples = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    with decode_lock:
        stream = recognizer.create_stream()
        stream.accept_waveform(16000, samples)
        recognizer.decode_stream(stream)
        return stream.result.text.strip()


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body):
        data = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.reply(200, {"ok": True})

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        if self.path != "/transcribe" or not 0 < length <= MAX_BODY:
            return self.reply(400, {"error": "bad request"})
        try:
            self.reply(200, {"text": transcribe(self.rfile.read(length))})
        except (ValueError, wave.Error, EOFError) as e:
            self.reply(400, {"error": str(e)})

    def log_message(self, *_):  # one line per request would drown the compose logs
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
