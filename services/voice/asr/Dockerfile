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
# Speech recognition service (ADR 0016): Gipformer 1.5, a Vietnamese Zipformer transducer, run with sherpa-onnx on CPU.
# The model files and every Python wheel are pinned and checked by sha256 (pins/gipformer.sha256, requirements.txt).

FROM python:3.12.14-slim-bookworm AS model
ARG MODEL_COMMIT=dd9227dcd8705c13f33bdbe59728d546ab94480f
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY pins/gipformer.sha256 /pins/
WORKDIR /models
RUN for f in encoder.int8.onnx decoder.int8.onnx joiner.int8.onnx tokens.txt; do \
      curl -fsSL -o "$f" "https://huggingface.co/g-group-ai-lab/gipformer1.5-68M-rnnt/resolve/$MODEL_COMMIT/$f"; done \
 && sha256sum -c /pins/gipformer.sha256

FROM python:3.12.14-slim-bookworm
COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --require-hashes -r /tmp/requirements.txt && rm /tmp/requirements.txt \
 && useradd --system --uid 10001 asr
COPY --from=model /models /models
COPY server.py /app/server.py
USER asr
ENV ASR_THREADS=4
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://localhost:8080/', timeout=2)"]
CMD ["python", "-I", "/app/server.py"]
