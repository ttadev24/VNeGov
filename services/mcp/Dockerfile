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
FROM python:3.12.14-slim-bookworm AS build
WORKDIR /app
COPY requirements.txt requirements-test.txt ./
RUN pip install --no-cache-dir --root-user-action=ignore --require-hashes -r requirements.txt -r requirements-test.txt
COPY . .
RUN python -m pytest -q -p no:cacheprovider

FROM python:3.12.14-slim-bookworm
COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --root-user-action=ignore --require-hashes -r /tmp/requirements.txt && rm /tmp/requirements.txt \
 && useradd --system --uid 10003 mcp
WORKDIR /app
COPY --from=build /app/*.py ./
USER mcp
EXPOSE 3100
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 CMD ["python", "-c", "import os, urllib.request as u; u.urlopen('http://localhost:%s/healthz' % (os.environ.get('MCP_PORT') or '3100'), timeout=2)"]
CMD ["python", "-s", "-u", "/app/server.py"]
