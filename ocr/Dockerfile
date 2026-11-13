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
# Text recognition service: reads lines of text with boxes from images and PDFs. RapidOCR (PP-OCRv6 on onnxruntime) is the default engine, Tesseract with Vietnamese data the alternative (OCR_ENGINE).
# The RapidOCR models ship inside the pinned wheel; their sha256 is checked in pins/models.sha256. Every Python wheel is pinned by sha256 (requirements.txt); the two Debian packages by version.

FROM python:3.12.14-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr=5.3.0-2 tesseract-ocr-vie=1:4.1.0-2 \
 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt /tmp/requirements.txt
COPY pins/models.sha256 /pins/models.sha256
RUN pip install --no-cache-dir --require-hashes --only-binary=:all: --no-deps -r /tmp/requirements.txt && rm /tmp/requirements.txt \
 && cd "$(python -c 'import rapidocr, pathlib; print(pathlib.Path(rapidocr.__file__).parent / "models")')" \
 && sha256sum -c /pins/models.sha256 \
 && useradd --system --uid 10001 ocr
COPY engines.py server.py /app/
USER ocr
ENV OCR_ENGINE=rapid OCR_THREADS=4 OCR_PORT=8000 OCR_MAX_BYTES=10485760
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 CMD ["python", "-c", "import os, urllib.request as u; u.urlopen('http://localhost:%s/health' % os.environ['OCR_PORT'], timeout=2)"]
CMD ["python", "/app/server.py"]
