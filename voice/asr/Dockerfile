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
# Speech recognition service: whisper.cpp serving PhoWhisper (ADR 0016). Every download is pinned and checked.
# Pins for a model size live in pins/<size>.commit (model commit) and pins/<size>.sha256; add both to use another size.

FROM debian:12.15-slim AS src
ARG WHISPER_CPP_TAG=v1.9.5
ARG WHISPER_CPP_COMMIT=d1be6fde11ac6e0407606b4e42fe72d34add8037
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git && rm -rf /var/lib/apt/lists/*
RUN git clone --depth 1 --branch "$WHISPER_CPP_TAG" https://github.com/ggml-org/whisper.cpp /whisper.cpp \
 && [ "$(git -C /whisper.cpp rev-parse HEAD)" = "$WHISPER_CPP_COMMIT" ]

# PhoWhisper (Hugging Face weights) to the ggml file whisper.cpp reads.
FROM python:3.12.14-slim-bookworm AS convert
ARG ASR_MODEL=small
ARG WHISPER_COMMIT=86098128c0b4f24f0e2aa2994de830614b474227
ARG MEL_FILTERS_SHA256=7450ae70723a5ef9d341e3cee628c7cb0177f36ce42c44b7ed2bf3325f0f6d4c
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.9.1 \
 && pip install --no-cache-dir transformers==4.57.6 numpy==2.3.5
COPY pins/${ASR_MODEL}.commit pins/${ASR_MODEL}.sha256 /pins/
WORKDIR /model
RUN commit="$(cat /pins/${ASR_MODEL}.commit)" \
 && for f in config.json vocab.json added_tokens.json pytorch_model.bin; do \
      curl -fsSL -o "$f" "https://huggingface.co/vinai/PhoWhisper-${ASR_MODEL}/resolve/$commit/$f"; done \
 && sha256sum -c /pins/${ASR_MODEL}.sha256
RUN mkdir -p /whisper/whisper/assets \
 && curl -fsSL -o /whisper/whisper/assets/mel_filters.npz "https://raw.githubusercontent.com/openai/whisper/$WHISPER_COMMIT/whisper/assets/mel_filters.npz" \
 && echo "$MEL_FILTERS_SHA256  /whisper/whisper/assets/mel_filters.npz" | sha256sum -c -
COPY --from=src /whisper.cpp/models/convert-h5-to-ggml.py /convert.py
RUN mkdir /out && python /convert.py /model /whisper /out

FROM debian:12.15-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends build-essential cmake && rm -rf /var/lib/apt/lists/*
COPY --from=src /whisper.cpp /whisper.cpp
WORKDIR /whisper.cpp
RUN cmake -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DWHISPER_BUILD_TESTS=OFF \
 && cmake --build build --target whisper-server -j"$(nproc)"

FROM debian:12.15-slim
RUN apt-get update && apt-get install -y --no-install-recommends curl libgomp1 && rm -rf /var/lib/apt/lists/* \
 && useradd --system --uid 10001 asr
COPY --from=build /whisper.cpp/build/bin/whisper-server /usr/local/bin/whisper-server
COPY --from=convert /out/ggml-model.bin /models/ggml-model.bin
USER asr
ENV ASR_THREADS=4
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 CMD curl -fs http://localhost:8080/ >/dev/null || exit 1
CMD ["sh", "-c", "exec whisper-server --host 0.0.0.0 --port 8080 -m /models/ggml-model.bin -l vi -t $ASR_THREADS -nt -sns"]
