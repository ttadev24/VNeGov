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
# Text-to-speech service (ADR 0016): VieNeu-TTS v3 Turbo (Nano as a fallback) run with vieneu on onnxruntime, CPU only.
# The model files and every Python wheel are pinned and checked by sha256 (pins/models.sha256, requirements.txt).

FROM python:3.12.14-slim-bookworm AS model
ARG TURBO_COMMIT=61b85e3d937fbbacb387714180e8182823512523
ARG NANO_COMMIT=aba295eb96a6fa6003ebe417cc1f2802a7adc1dc
ARG CODEC_COMMIT=ceff0d0749bfb3fa2d61149794ec6feef0d1e1ae
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY pins/models.sha256 /pins/
# Plain directories, not a Hugging Face cache: onnxruntime refuses external data reached through symlinks.
WORKDIR /models
RUN set -e; \
    mkdir turbo nano codec; \
    for f in config.json tokenizer.json vieneu_acoustic_cached.onnx vieneu_backbone_shared.data vieneu_decode_step.onnx vieneu_prefill.onnx vieneu_v3_heads.npz; do \
      curl -fsSL -o "turbo/$f" "https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Turbo/resolve/$TURBO_COMMIT/onnx_update/$f"; done; \
    for f in codec_decoder.onnx config.json constants.npz duration_predictor.onnx text_encoder.onnx vector_estimator.onnx; do \
      curl -fsSL -o "nano/$f" "https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Nano/resolve/$NANO_COMMIT/$f"; done; \
    for f in codec_browser_onnx_meta.json moss_audio_tokenizer_decode_full.onnx moss_audio_tokenizer_decode_shared.data moss_audio_tokenizer_decode_step.onnx; do \
      curl -fsSL -o "codec/$f" "https://huggingface.co/OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX/resolve/$CODEC_COMMIT/$f"; done; \
    sha256sum -c /pins/models.sha256

FROM python:3.12.14-slim-bookworm
COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --require-hashes --only-binary=:all: --no-deps -r /tmp/requirements.txt && rm /tmp/requirements.txt \
 && useradd --system --uid 10001 tts
COPY --from=model /models /models
COPY server.py /app/server.py
USER tts
ENV HF_HUB_OFFLINE=1 TTS_MODEL=turbo TTS_THREADS=4
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=60s --retries=3 CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://localhost:8080/', timeout=2)"]
CMD ["python", "-I", "/app/server.py"]
