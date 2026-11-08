<!--
============================================================================
VNeGov — Chính Quyền Số
Copyright (C) 2026  HUTECH-FOSS 2026

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

SPDX-License-Identifier: Apache-2.0
For more information, visit: https://github.com/ttadev24/VNeGov
============================================================================
-->
# Copyright

VNeGov — Chính Quyền Số is Copyright (C) 2026 HUTECH-FOSS 2026. See: https://github.com/ttadev24/VNeGov

This program is free software: you can redistribute it and/or modify it under the terms of the Apache License, Version 2.0, as approved by the Open Source Initiative.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the Apache License 2.0 for more details.

You should have received a copy of the Apache License 2.0 along with this program as the file [LICENSE](LICENSE). If not, see https://www.apache.org/licenses/LICENSE-2.0.

VNeGov uses the software, models, fonts and data listed below (collectively, "Third Party Material"). This material is available under the listed licenses. None of its source code is copied into this repository: services run from their official Docker images, libraries are installed by npm from `app/package-lock.json`, and models are downloaded by Ollama at first start. Versions are the ones pinned in `docker-compose.yml`, `app/compose.yml`, `app/Dockerfile` and `app/package-lock.json`.

## Platform services (Tier 1, Docker images)

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Keycloak | 26.0.8 | Apache-2.0 | Identity and access management, single sign-on | https://github.com/keycloak/keycloak |
| Apache APISIX | 3.11.0 | Apache-2.0 | API gateway, checks every access token | https://github.com/apache/apisix |
| PostgreSQL | 17 | PostgreSQL | Relational database | https://github.com/postgres/postgres |
| pgvector | 0.8.7 (`0.8.7-pg17`) | PostgreSQL | Vector similarity search for PostgreSQL | https://github.com/pgvector/pgvector |
| PostgREST | 12.2.3 | MIT | REST API generated from the database schema | https://github.com/PostgREST/postgrest |
| Flowable REST | 7.1.0 | Apache-2.0 | BPMN workflow engine | https://github.com/flowable/flowable-engine |
| SeaweedFS | 3.80 | Apache-2.0 | S3-compatible file storage | https://github.com/seaweedfs/seaweedfs |
| OpenBao | 2.7.2 | MPL-2.0 | Key vault: signing keys, certificate authority, secrets | https://github.com/openbao/openbao |
| curl | 8.11.1 | curl | Copies Keycloak's public keys for PostgREST at start | https://github.com/curl/curl |
| nginx | 1.30.6 (`1.30.6-alpine`) | BSD-2-Clause | Static web server for an outside publisher's signed packages, only in `compose.ngoai.yml` for `scripts/test-federation.sh` | https://github.com/nginx/nginx |

## AI runtime and models (Tier 2)

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Ollama | 0.12.6 | MIT | Runs the language and embedding models locally | https://github.com/ollama/ollama |
| Qwen3-4B-Instruct-2507 | `qwen3:4b-instruct` | Apache-2.0 | Language model of the assistant | https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507 |
| BGE-M3 | `bge-m3` | MIT | Embedding model for retrieval | https://huggingface.co/BAAI/bge-m3 |
| whisper.cpp | v1.9.5 (commit `d1be6fd`) | MIT | Runs the speech recognition model on CPU; built from source in `voice/asr/Dockerfile` | https://github.com/ggml-org/whisper.cpp |
| PhoWhisper-small | commit `a86b604` | BSD-3-Clause | Vietnamese speech recognition model (ADR 0016), converted to ggml at build time | https://huggingface.co/vinai/PhoWhisper-small |
| Whisper mel filter bank | commit `8609812` (`mel_filters.npz`) | MIT | Audio filter table the ggml conversion needs, from openai/whisper | https://github.com/openai/whisper |
| Debian GNU/Linux | 12.15 (`debian:12.15-slim`) | DFSG-free licenses of its packages | Base image of the build and run stages of the `asr` service | https://hub.docker.com/_/debian |

## Application server (Tier 2, runtime npm packages)

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Node.js | 22.23.4 (`node:22.23.4-alpine`) | MIT | JavaScript runtime of the BFF | https://github.com/nodejs/node |
| Alpine Linux | 3.22.8 | MIT | Base image of the font download stage in `app/Dockerfile` | https://github.com/alpinelinux/docker-alpine |
| Fastify | 5.12.7 | MIT | Web framework of the BFF | https://github.com/fastify/fastify |
| @fastify/static | 10.1.7 | MIT | Serves the web client | https://github.com/fastify/fastify-static |
| @fastify/rate-limit | 10.3.0 | MIT | Per-IP rate limit of public routes | https://github.com/fastify/fastify-rate-limit |
| jose | 6.2.13 | MIT | Verifies Keycloak tokens (JWT) | https://github.com/panva/jose |
| pdf-lib | 1.17.1 | MIT | Builds the certificate PDF | https://github.com/Hopding/pdf-lib |
| @pdf-lib/fontkit | 1.1.1 | MIT | Embeds Vietnamese fonts in the PDF | https://github.com/Hopding/fontkit |
| qrcode | 1.5.4 | MIT | QR code on the certificate | https://github.com/soldair/node-qrcode |
| pkijs | 4.0.1 | BSD-3-Clause | Builds the CMS (CAdES) of the PDF signatures and reads the ones in an uploaded PDF | https://github.com/PeculiarVentures/PKI.js |
| asn1js | 4.0.0 | BSD-3-Clause | ASN.1 encoding for pkijs and the signed attributes | https://github.com/PeculiarVentures/ASN1.js |
| yaml | 2.9.1 | ISC | Reads and writes the YAML files of procedure packages | https://github.com/eemeli/yaml |

## Web client (compiled into the browser bundle)

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Next.js | 16.4.5 | MIT | Framework and static export of the web client (build time only) | https://github.com/vercel/next.js |
| React | 19.3.1 | MIT | User interface library | https://github.com/facebook/react |
| React DOM | 19.3.1 | MIT | React renderer for browsers | https://github.com/facebook/react |
| keycloak-js | 26.2.4 | Apache-2.0 | Browser login with Keycloak (PKCE) | https://github.com/keycloak/keycloak-js |
| SortableJS | 1.15.7 | MIT | Drag-and-drop lists in the procedure designer | https://github.com/SortableJS/Sortable |

Build-time packages pulled in by Next.js, not stored in this repository and not shipped in the application image: `caniuse-lite` (CC-BY-4.0, browser support data) and `@img/sharp-libvips-*` (LGPL-3.0-or-later, optional).

## Development tools (not shipped in the image)

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| ESLint | 10.14.0 | MIT | Enforces the `web/` ↔ `server/` import boundary with `no-restricted-imports` (`app/eslint.config.js`, `npm run lint`) | https://github.com/eslint/eslint |
| PyTorch | 2.9.1 (CPU wheel) | BSD-3-Clause | Reads PhoWhisper weights during the ggml conversion in `voice/asr/Dockerfile` only; not in the final image | https://github.com/pytorch/pytorch |
| Transformers | 4.57.6 | Apache-2.0 | Loads PhoWhisper during the same conversion, build stage only | https://github.com/huggingface/transformers |
| NumPy | 2.3.5 | BSD-3-Clause | Array library of the same conversion, build stage only | https://github.com/numpy/numpy |
| Python | 3.12.14 (`python:3.12.14-slim-bookworm`) | PSF-2.0 | Runs the same conversion, build stage only | https://github.com/python/cpython |

## Fonts

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Noto Serif | commit `31c6198` | OFL-1.1 | Certificate PDF font, downloaded and checked by sha256 in `app/Dockerfile` | https://github.com/notofonts/latin-greek-cyrillic |
| Fraunces (`@fontsource-variable/fraunces`) | 5.3.0 | OFL-1.1 | Display font of the web client | https://github.com/fontsource/font-files |
| Be Vietnam Pro (`@fontsource/be-vietnam-pro`) | 5.3.0 | OFL-1.1 | Text font of the web client | https://github.com/fontsource/font-files |

## Data

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| vietnamadminunits | commit `7fac8c4` | MIT | Old → new ward mapping (`app/data/areas-*.csv`); license text in `LICENSES/MIT.txt` | https://github.com/tranngocminhhieu/vietnamadminunits |
| Vietnamese legal documents | in force on 2026-11-04 | Not subject to copyright | Articles in `app/data/laws/`, copied verbatim from official sources (`sourceUrl` in each file); legal normative documents are not protected works under the Law on Intellectual Property, Article 15 | https://vanban.chinhphu.vn |
| National Public Service Portal procedures | read on 2026-11-04 | Public information | The four procedures in `app/data/services/` (`dcterms:source` in each file) | https://dichvucong.gov.vn |

## Transitive npm packages

`app/package-lock.json` locks 108 runtime packages and 130 build-time packages, each with its `license` field. All of them are under licenses compatible with Apache-2.0: MIT, ISC, BSD-2-Clause, BSD-3-Clause, BlueOak-1.0.0, 0BSD, Zlib (`pako`: MIT AND Zlib), Apache-2.0 and OFL-1.1 (fonts).

... see copyright information at the header of each source file, and `REUSE.toml` for files that cannot carry a header.
