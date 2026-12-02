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
FROM alpine:3.22.8 AS fonts
# Noto Serif (OFL-1.1) from the official notofonts repo, pinned to a commit and checked by sha256.
ARG NOTO_COMMIT=31c61988e76a48706c4a96a872fc3178dbd82121
WORKDIR /fonts
RUN for w in Regular Bold; do wget -q "https://raw.githubusercontent.com/notofonts/notofonts.github.io/${NOTO_COMMIT}/fonts/NotoSerif/unhinted/ttf/NotoSerif-$w.ttf"; done \
 && printf '%s  %s\n' \
  a15cfbbc1539d707115111d672d590a3d70d4f74b4c0a315956da20ae19a14e1 NotoSerif-Regular.ttf \
  24ad531e6b05ddad8c3d89572d2c93eb86a6b74e652ce7ee3c3e171de68e84c3 NotoSerif-Bold.ttf \
  | sha256sum -c -

FROM node:22.23.4-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=fonts /fonts /fonts
ENV FONT_PATH=/fonts/NotoSerif-Regular.ttf FONT_BOLD_PATH=/fonts/NotoSerif-Bold.ttf
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_KEYCLOAK_URL=http://localhost:8080
ENV NEXT_PUBLIC_KEYCLOAK_URL=$NEXT_PUBLIC_KEYCLOAK_URL
RUN npm test && npm run build && npm prune --omit=dev

FROM node:22.23.4-alpine
WORKDIR /app
ENV NODE_ENV=production FONT_PATH=/fonts/NotoSerif-Regular.ttf FONT_BOLD_PATH=/fonts/NotoSerif-Bold.ttf
COPY --from=fonts /fonts /fonts
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/web/out ./web/out
COPY package.json ./
COPY server ./server
COPY data ./data
COPY processes ./processes
USER node
EXPOSE 8000
CMD ["node", "server/index.js"]
