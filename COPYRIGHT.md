<!--
============================================================================
VNeGov — Trợ Lý Thủ Tục Số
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

VNeGov — Trợ Lý Thủ Tục Số is Copyright (C) 2026 HUTECH-FOSS 2026. See: https://github.com/ttadev24/VNeGov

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
| OpenBao | 2.7.2 | MPL-2.0 | Key vault for the application's secrets (`kv/app`), self-unsealing; no signing keys or certificate authority since ADR 0025 | https://github.com/openbao/openbao |
| curl | 8.11.1 | curl | Copies Keycloak's public keys for PostgREST at start | https://github.com/curl/curl |

## AI runtime and models (Tier 2)

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Ollama | 0.12.6 | MIT | Runs the language and embedding models locally | https://github.com/ollama/ollama |
| Qwen3-4B-Instruct-2507 | `qwen3:4b-instruct` | Apache-2.0 | Language model of the assistant | https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507 |
| BGE-M3 | `bge-m3` | MIT | Embedding model for retrieval | https://huggingface.co/BAAI/bge-m3 |
| Gipformer 1.5 (68M, int8) | commit `dd9227d` | MIT | Vietnamese speech recognition model (ADR 0016); the four files are checked by `sha256` in `services/voice/asr/pins/gipformer.sha256` | https://huggingface.co/g-group-ai-lab/gipformer1.5-68M-rnnt |
| NumPy | 2.3.5 (`asr`), 2.5.4 (`tts`) | BSD-3-Clause | Array library the `asr` service passes audio to sherpa-onnx with, and the `tts` service builds speech with; wheels pinned by hash | https://github.com/numpy/numpy |
| sherpa-onnx | 2.0.1 (with sherpa-onnx-core 2.0.1) | Apache-2.0 | Runs the Zipformer transducer on CPU inside the `asr` service; wheels pinned by hash in `services/voice/asr/requirements.txt` | https://github.com/k2-fsa/sherpa-onnx |
| Python | 3.12.14 (`python:3.12.14-slim-bookworm`) | PSF-2.0 | Base image of the `asr`, `tts`, `ocr` and `mcp` services (a Debian 12 slim image, whose packages carry DFSG-free licenses) | https://hub.docker.com/_/python |
| VieNeu-TTS v3 Turbo | commit `61b85e3` | Apache-2.0 | Vietnamese text-to-speech model (48 kHz, ONNX fp32, `onnx_update/`); seven files checked by `sha256` in `services/voice/tts/pins/models.sha256` | https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Turbo |
| VieNeu-TTS v3 Nano | commit `aba295e` | Apache-2.0 | Lighter fallback voice model (24 kHz, `TTS_MODEL=nano`); six files checked by `sha256` | https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Nano |
| MOSS-Audio-Tokenizer-Nano-ONNX | commit `ceff0d0` | Apache-2.0 | Audio codec decoder the Turbo model needs (decode files only); four files checked by `sha256`. The license is the one in the model card metadata, the repository has no LICENSE file | https://huggingface.co/OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX |
| vieneu | 3.8.3 | Apache-2.0 | Loads the VieNeu-TTS models and speaks with them inside the `tts` service; no `gradio`, no `resemble-perth` (so no watermark library) | https://github.com/pnnbao97/VieNeu-TTS |
| sea-g2p | 0.10.0 | Apache-2.0 (PyPI classifier) | Text normalizer of the `tts` service that turns numbers and abbreviations into spoken Vietnamese | https://pypi.org/project/sea-g2p/ |
| onnxruntime | 1.31.1 | MIT | Runs the text-to-speech graphs on CPU | https://github.com/microsoft/onnxruntime |
| soxr (python-soxr) | 1.1.0 | LGPL-2.1-or-later | Resamples Nano's 24 kHz speech to 48 kHz; used as an unmodified wheel | https://github.com/dofuuz/python-soxr |
| tokenizers | 0.23.3 | Apache-2.0 | Text tokenizer of the Turbo model | https://github.com/huggingface/tokenizers |
| huggingface_hub | 2.4.0 | Apache-2.0 | Imported by `vieneu` and `tokenizers`; offline (`HF_HUB_OFFLINE=1`), nothing is downloaded at run time | https://github.com/huggingface/huggingface_hub |
| httpx2, httpcore2 | 2.16.0 | BSD-3-Clause | HTTP client that `huggingface_hub` 2.4.0 imports (unused offline) | https://pypi.org/project/httpx2/ |
| h11, truststore, idna | 0.16.0, 0.10.5, 3.20 | MIT, MIT, BSD-3-Clause | Imported by `httpcore2`/`httpx2`; unused offline | https://pypi.org/project/h11/ |
| filelock, tqdm, typing_extensions | 4.2.9, 4.70.1, 4.16.0 | MIT, MPL-2.0 AND MIT, PSF-2.0 | Imported by `huggingface_hub` | https://pypi.org/project/filelock/ |
| PyYAML | 6.0.3 | MIT | Imported by `huggingface_hub` and `vieneu` | https://github.com/yaml/pyyaml |

## MCP server (optional, `services/mcp/`, ADR 0021)

Runs only when `compose.mcp.yml` is in `COMPOSE_FILE`. Python packages are pinned with `sha256` hashes in `services/mcp/requirements.txt` (62 packages) and `services/mcp/requirements-test.txt`; licenses were read from the metadata installed in the image (`License-Expression`, else `License` or the `License ::` classifier). Every package with its version and license: [services/mcp/LICENSES-DEPENDENCIES.md](services/mcp/LICENSES-DEPENDENCIES.md). No package is GPL, AGPL or outside the OSI list.

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| FastMCP (`fastmcp`, with `fastmcp-slim`) | 4.1.8 | Apache-2.0 | MCP server framework of the `mcp` service: streamable HTTP, JWT verification with JWKS, protected resource metadata, Host checks | https://github.com/PrefectHQ/fastmcp |
| MCP Python SDK (`mcp`, with `mcp-types`) | 2.3.0 | MIT | Protocol implementation FastMCP builds on; pulled in by fastmcp | https://github.com/modelcontextprotocol/python-sdk |
| httpx2, httpcore2 | 2.16.0 | BSD-3-Clause | HTTP client of the `mcp` service (Keycloak introspection, BFF calls) and of FastMCP | https://github.com/pydantic/httpx2 |
| certifi | 2026.10.23 | MPL-2.0 | CA certificate bundle; pulled in by fastmcp (its `server` extra), used unmodified | https://github.com/certifi/python-certifi |
| email-validator | 2.3.0 | Unlicense | Email address validation; pulled in by fastmcp through the `email` extra of pydantic | https://github.com/JoshData/python-email-validator |
| Other transitive packages | see `services/mcp/LICENSES-DEPENDENCIES.md` | MIT, BSD-3-Clause, BSD-2-Clause, Apache-2.0, ISC, MIT-0, PSF-2.0 | 54 further packages pulled in by fastmcp (pydantic, starlette, uvicorn, authlib, cryptography and others) | https://github.com/ttadev24/VNeGov/blob/main/services/mcp/LICENSES-DEPENDENCIES.md |
| pytest (with pluggy, iniconfig) | 9.2.0 (1.7.0, 2.3.1) | MIT | Runs the `mcp` tests in the build stage of `services/mcp/Dockerfile`; not in the final image | https://github.com/pytest-dev/pytest |

## OCR service (`services/ocr/`)

Reads lines of text with boxes from images and PDFs. Python packages are pinned with `sha256` hashes in `services/ocr/requirements.txt` (every wheel pip may pick on linux amd64 and arm64); the two Debian packages are pinned by version in `services/ocr/Dockerfile`. Licenses were read from the package metadata on PyPI (`License-Expression`, `License` or classifiers), the Debian `copyright` files and the license files inside the wheels, not from memory.

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| pypdfium2 | 5.15.2 | BSD-3-Clause, Apache-2.0 (PDFium and its dependencies, per the wheel) | Reads the text layer and boxes of PDF pages and renders scanned pages at 200 dpi | https://github.com/pypdfium2-team/pypdfium2 |
| pytesseract | 0.3.13 | Apache-2.0 | Python wrapper that calls the Tesseract program | https://github.com/madmaze/pytesseract |
| tesseract-ocr (Debian) | 5.3.0-2 | Apache-2.0 | Tesseract OCR program, from the Debian 12 (bookworm) repository | https://github.com/tesseract-ocr/tesseract |
| tesseract-ocr-vie (Debian) | 1:4.1.0-2 | Apache-2.0 | Vietnamese language data (`tessdata_fast`) for Tesseract | https://github.com/tesseract-ocr/tessdata_fast |
| Pillow | 13.0.0 | MIT-CMU | Opens images, turns them upright by EXIF, passes them to Tesseract | https://github.com/python-pillow/Pillow |
| packaging | 26.3 | Apache-2.0 OR BSD-2-Clause | Imported by pytesseract | https://github.com/pypa/packaging |
| Python | 3.12.14 (`python:3.12.14-slim-bookworm`) | PSF-2.0 | Base image of the `ocr` service | https://hub.docker.com/_/python |

## Application server (Tier 2, runtime npm packages)

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Node.js | 22.23.4 (`node:22.23.4-alpine`) | MIT | JavaScript runtime of the BFF | https://github.com/nodejs/node |
| Alpine Linux | 3.22.8 | MIT | Base image of the font download stage in `app/Dockerfile` | https://github.com/alpinelinux/docker-alpine |
| Fastify | 5.12.7 | MIT | Web framework of the BFF | https://github.com/fastify/fastify |
| @fastify/static | 10.1.7 | MIT | Serves the web client | https://github.com/fastify/fastify-static |
| @fastify/rate-limit | 10.3.0 | MIT | Per-IP rate limit of public routes | https://github.com/fastify/fastify-rate-limit |
| @fastify/websocket | 11.3.7 | MIT | WebSocket route for live speech, `/public/transcribe/live`; brings ws 8.22.1 (MIT) | https://github.com/fastify/fastify-websocket |
| jose | 6.2.13 | MIT | Verifies Keycloak tokens (JWT) | https://github.com/panva/jose |
| pdf-lib | 1.17.1 | MIT | Builds the pre-filled declaration (tờ khai) PDF and the blank form of each procedure | https://github.com/Hopding/pdf-lib |
| @pdf-lib/fontkit | 1.1.1 | MIT | Embeds Vietnamese fonts in the PDF | https://github.com/Hopding/fontkit |
| qrcode | 1.5.4 | MIT | QR code on the preparation checklist (`PCB-…`) that opens it again | https://github.com/soldair/node-qrcode |
| nodemailer | 10.6.0 | MIT-0 | Sends the preparation checklist by e-mail over SMTP, only when `SMTP_HOST` is set (ADR 0032) | https://github.com/nodemailer/nodemailer |
| Anthropic TypeScript SDK (`@anthropic-ai/sdk`) | 1.8.0 | Apache-2.0 (versions before 1.0.0 were MIT, see the package's `LICENSE-MIT`) | Calls Claude for the assistant and for reading paper photos, only when `ANTHROPIC_API_KEY` is set and `LLM_PROVIDER=anthropic` or `PAPER_PROVIDER=anthropic` is chosen; the default is `ollama` / `local` (ADR 0030, 0044). Claude itself is a hosted Anthropic service, not shipped and not open source; the default install never calls it | https://github.com/anthropics/anthropic-sdk-typescript |
| @opentelemetry/api | 1.10.0 | Apache-2.0 | Tracing API; pulled in by `@anthropic-ai/sdk` | https://github.com/open-telemetry/opentelemetry-js |
| json-schema-to-ts | 3.1.1 | MIT | JSON Schema type helpers; pulled in by `@anthropic-ai/sdk` | https://github.com/ThomasAribart/json-schema-to-ts |
| ts-algebra | 2.0.0 | MIT | Type helpers; pulled in by `json-schema-to-ts` | https://github.com/ThomasAribart/ts-algebra |
| @babel/runtime | 7.29.14 | MIT | Babel runtime helpers; pulled in by `json-schema-to-ts` | https://github.com/babel/babel |
| standardwebhooks | 1.1.1 | MIT (package.json; the package has no LICENSE file) | Webhook signature checks; pulled in by `@anthropic-ai/sdk`, unused here | https://github.com/standard-webhooks/standard-webhooks |
| @stablelib/base64 | 1.0.1 | MIT | Base64 codec; pulled in by `standardwebhooks` | https://github.com/StableLib/stablelib |
| fast-sha256 | 1.3.0 | Unlicense | SHA-256; pulled in by `standardwebhooks` | https://github.com/dchest/fast-sha256-js |

## Web client (compiled into the browser bundle)

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Next.js | 16.4.5 | MIT | Framework and static export of the web client (build time only) | https://github.com/vercel/next.js |
| React | 19.3.1 | MIT | User interface library | https://github.com/facebook/react |
| React DOM | 19.3.1 | MIT | React renderer for browsers | https://github.com/facebook/react |
| keycloak-js | 26.2.4 | Apache-2.0 | Browser login with Keycloak (PKCE) | https://github.com/keycloak/keycloak-js |
| SortableJS | 1.15.7 | MIT | Drag-and-drop ordering of the procedure steps in the workshop | https://github.com/SortableJS/Sortable |
| Radix UI (`radix-ui`) | 1.8.1 | MIT | Accessible primitives for dialogs, popovers, menus and tabs, unstyled ([ADR 0020](docs/adr/0020-giao-dien-moi.md)); pulls in `@radix-ui/*`, `@floating-ui/*`, `react-remove-scroll` and others, all MIT, and `tslib` (0BSD) | https://github.com/radix-ui/primitives |
| Phosphor Icons (`@phosphor-icons/react`) | 2.1.10 | MIT | The icon set of the web client | https://github.com/phosphor-icons/react |

Build-time packages pulled in by Next.js, not stored in this repository and not shipped in the application image: `caniuse-lite` (CC-BY-4.0, browser support data) and the optional `@img/sharp-*` packages, of which `@img/sharp-libvips-*`, `@img/sharp-win32-*` and `@img/sharp-wasm32` carry LGPL-3.0-or-later (the last two together with Apache-2.0, `@img/sharp-wasm32` also with MIT) and the others are Apache-2.0.

## Document reader (server, ADR 0018)

Runs in a worker of the application server to read uploaded PDF and Word procedure documents. Licenses were read from the LICENSE files and `package.json` in `node_modules`; `app/package-lock.json` locks every version.

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| pdfjs-dist | 6.5.438 | Apache-2.0 | Extracts text from uploaded PDF procedure documents (legacy build, runs in a Node worker; ADR 0018) | https://github.com/mozilla/pdf.js |
| mammoth | 1.13.0 | BSD-2-Clause | Converts uploaded Word (.docx) procedure documents to HTML, then to text; images are ignored (ADR 0018) | https://github.com/mwilliamson/mammoth.js |
| jszip | 3.10.2 | MIT (offered as "MIT OR GPL-3.0-or-later"; VNeGov uses it under MIT) | Reads the zip container of .docx files; pulled in by mammoth | https://github.com/Stuk/jszip |
| duck | 0.1.12 | BSD-2-Clause (package.json says "BSD"; the LICENSE text is BSD-2-Clause) | Type-checking helper; pulled in by mammoth | https://github.com/mwilliamson/duck.js |
| pako | 1.0.11 | MIT AND Zlib | Deflate decompression used by jszip | https://github.com/nodeca/pako |
| @napi-rs/canvas | 1.1.0 | MIT | Optional dependency of pdfjs-dist (canvas for Node); its per-platform binary packages `@napi-rs/canvas-<platform>` 1.1.0 are MIT too, only the one for the host platform is installed | https://github.com/Brooooooklyn/canvas |
| @xmldom/xmldom | 0.8.15 | MIT | XML parser; pulled in by mammoth | https://github.com/xmldom/xmldom |
| argparse | 1.0.10 | MIT | Argument parser; pulled in by mammoth through lop | https://github.com/nodeca/argparse |
| base64-js | 1.5.1 | MIT | Base64 codec; pulled in by mammoth | https://github.com/beatgammit/base64-js |
| core-util-is | 1.0.3 | MIT | Utility functions of readable-stream | https://github.com/isaacs/core-util-is |
| dingbat-to-unicode | 1.0.2 | BSD-2-Clause | Maps Word dingbat characters to Unicode; pulled in by mammoth | https://github.com/mwilliamson/dingbat-to-unicode |
| immediate | 3.0.6 | MIT | Microtask scheduler of lie | https://github.com/calvinmetcalf/immediate |
| isarray | 1.0.0 | MIT (from package.json, the package has no LICENSE file) | Array check of readable-stream | https://github.com/juliangruber/isarray |
| lie | 3.3.0 | MIT | Promise implementation of jszip | https://github.com/calvinmetcalf/lie |
| lop | 0.4.2 | BSD-2-Clause | Parser library; pulled in by mammoth | https://github.com/mwilliamson/lop |
| option | 0.2.4 | BSD-2-Clause | Option type helper; pulled in by mammoth | https://github.com/mwilliamson/node-options |
| process-nextick-args | 2.0.1 | MIT | Helper of readable-stream | https://github.com/calvinmetcalf/process-nextick-args |
| readable-stream (nested in jszip) | 2.3.8 | MIT | Stream implementation of jszip | https://github.com/nodejs/readable-stream |
| safe-buffer (nested in jszip) | 5.1.2 | MIT | Buffer helper of readable-stream | https://github.com/feross/safe-buffer |
| string_decoder (nested in jszip) | 1.1.1 | MIT | String decoder of readable-stream | https://github.com/nodejs/string_decoder |
| setimmediate | 1.0.5 | MIT | setImmediate polyfill of jszip | https://github.com/YuzuJS/setImmediate |
| sprintf-js | 1.0.3 | BSD-3-Clause | String formatting of argparse | https://github.com/alexei/sprintf.js |
| underscore | 1.13.8 | MIT | Utility library; pulled in by mammoth | https://github.com/jashkenas/underscore |
| xmlbuilder | 10.1.1 | MIT | XML writer; pulled in by mammoth | https://github.com/oozcitak/xmlbuilder-js |

## Development tools (not shipped in the image)

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Playwright Test (`@playwright/test`) | 1.58.2 | Apache-2.0 | Browser end-to-end test runner of `e2e/` (`scripts/e2e-mcp.sh`); locked by `e2e/package-lock.json` with `playwright` and `playwright-core` 1.58.2 (Apache-2.0) and the optional `fsevents` 2.3.2 (MIT, macOS only) | https://github.com/microsoft/playwright |
| Chromium headless shell | revision 1208, downloaded by `@playwright/test` 1.58.2 | Source: BSD-3-Clause (Chromium). The binary is Google Chrome for Testing 145.0.7632.6, built by Google: its `LICENSE.headless_shell` lists only open-source licenses (Chromium and its components), and its `ABOUT` file states Google LLC copyright and points to the Chrome Terms of Service (chrome://terms). The binary is therefore treated as a third-party test tool, not as OSI-licensed software | Downloaded by `npx playwright install --only-shell chromium` at test time only, for `e2e/` and for rendering the sample papers (`scripts/build-sample-papers.mjs`); not in this repository or any image, and not needed to build or run the system | https://playwright.dev/ |
| ESLint | 10.14.0 | MIT | Enforces the `web/` ↔ `server/` import boundary with `no-restricted-imports` (`app/eslint.config.js`, `npm run lint`) | https://github.com/eslint/eslint |

## Fonts

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Noto Serif | commit `31c6198` | OFL-1.1 | Declaration (tờ khai) PDF font, downloaded and checked by sha256 in `app/Dockerfile`; also the text font of the sample documents below (subset embedded in each PDF by `scripts/build-reader-pdfs.mjs`) | https://github.com/notofonts/latin-greek-cyrillic |
| Be Vietnam Pro (`@fontsource/be-vietnam-pro`) | 5.3.0 | OFL-1.1 | Text and heading font of the web client | https://github.com/fontsource/font-files |
| JetBrains Mono (`@fontsource/jetbrains-mono`) | 5.3.0 | OFL-1.1 | Code font of the web client: procedure codes, case numbers, sha256 | https://github.com/fontsource/font-files |
| DejaVu Serif, DejaVu Sans (`fonts-dejavu-core` on Debian) | 2.37-8 (the package on the machine where this row was checked; the machine that rendered the sample papers was not recorded) | Bitstream Vera license (Bitstream copyright 2003; DejaVu's own changes are public domain), per `/usr/share/doc/fonts-dejavu-core/copyright` | Glyphs of the sample papers only: `scripts/build-sample-papers.mjs` names them in CSS and the browser takes them from the system. No font file is in the repository or an image. Permissive font license that forbids selling the font by itself and requires renaming modified fonts; not an OSI-listed license, which is acceptable here because only rendered pixels are kept | https://dejavu-fonts.github.io/ |

## Data

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Sample procedure and form documents | generated 2026-11-09 | Apache-2.0 (project files) | `app/eval/docs/*.pdf`, `*.docx`, `*.png` (accuracy measurement and edge cases) and `app/web/public/mau/*.docx` (sample files the workshop offers with «Thử với tài liệu mẫu»), generated by `scripts/build-reader-pdfs.mjs`, `scripts/build-reader-edge.mjs` and `scripts/build_reader_docx.py` from invented procedures: no third-party content. PDF text is set in Noto Serif (OFL-1.1, see Fonts). The builders are build-time tools, not shipped: the two `.mjs` scripts use pdf-lib and @pdf-lib/fontkit (listed above), `build_reader_docx.py` uses only the Python standard library. Declared in `REUSE.toml` | https://github.com/ttadev24/VNeGov |
| Sample identity and civil-status papers | generated 2026-11-13 | Apache-2.0 (project files) | `app/data/sample-papers/*.png`, `*.pdf` and `expected.json`: eight kinds of paper (ID card, divorce decision, death certificate, birth certificate, marriage certificate, residence confirmation, earlier marital-status confirmation, authorization), each flat and "photographed" (tilted, blurred, uneven light), plus one scanned two-page PDF, and four flat scenario papers for the paper photos of the chat (a birth certificate whose birth date differs from the ID card, a residence confirmation naming an old ward, a printed declaration of 1.004873 with an empty required cell and an impossible date, and a landscape drawn in CSS that is no paper). `expected.json` also keeps a `pending` place for a handwritten declaration photographed by the team. Generated by `scripts/build-sample-papers.mjs` from HTML rendered in the Playwright Chromium above; invented names and numbers, a diagonal "MẪU" mark, no security features, no emblem, no real person's paper. The HTML names DejaVu Serif and DejaVu Sans (system fonts of the machine that renders it, not shipped; see Fonts), so the images carry rendered DejaVu glyphs. Used by `scripts/eval-ocr.sh` and the tests; declared in `REUSE.toml` | https://github.com/ttadev24/VNeGov |
| Rules, paper kinds and declaration layout | written 2026-11 | Apache-2.0 (project files) | `app/data/rules/1.004873.json` (circumstance facts and "if, then" rules, each citing an article of `app/data/laws/` with a quote that a test checks is verbatim), `app/data/doc-types.json` (paper kinds and the fields to read) and `app/data/forms/1.004873.json` (draft layout of the 1.004873 declaration: national header and the rows of `x:fields`, marked `draft` because the official form could not be compared). Written by the team; no third-party content | https://github.com/ttadev24/VNeGov |
| vietnamadminunits | commit `7fac8c4` | MIT | Old → new ward mapping (`app/data/areas-*.csv`); license text in `LICENSES/MIT.txt` | https://github.com/tranngocminhhieu/vietnamadminunits |
| Vietnamese legal documents | in force on 2026-11-04 | Not subject to copyright | Articles in `app/data/laws/`, copied verbatim from official sources (`sourceUrl` in each file); legal normative documents are not protected works under the Law on Intellectual Property, Article 15 | https://vanban.chinhphu.vn |
| National Public Service Portal procedures | read on 2026-11-04 | Public information | The four procedures in `app/data/services/` (`dcterms:source` in each file) | https://dichvucong.gov.vn |
| Vietnamese legal documents added by M06 | read on 2026-11-10 | Not subject to copyright | Luật Hộ tịch 03/2026/QH16 (30 articles, in force from 2027-03-01), Thông tư 281/2016/TT-BTC (Articles 4 and 5) and Thông tư 85/2019/TT-BTC (Article 5, original 2019 text) in `app/data/laws/`, copied verbatim from the Công báo (`sourceUrl` in each file); quotes of these and of other official documents in `app/data/evidence/` and `app/data/crosswalk/`. Legal normative documents are not protected works under the Law on Intellectual Property, Article 15 clause 2 | https://congbao.chinhphu.vn |
| National Public Service Portal procedure 2.000635 | read on 2026-11-10 | Public information | its snapshot `app/data/snapshots/services/2.000635.jsonld` (`dcterms:source`). Values come from the published documents (Thông tư 281/2016/TT-BTC, Luật Hộ tịch 2014, Quyết định 85/QĐ-BTP); the portal terms forbid unauthorised copying of whole data messages and give no documented API, so one page of each portal was read for this procedure and no scraper was used. Short quotes of both portals are kept in `app/data/evidence/evidence.json` to show where they disagree | https://vpcp.dichvucong.gov.vn https://dichvucong.gov.vn |
| Internal processes of Ho Chi Minh City | Decision 3424/QĐ-UBND of 2025-12-25, read on 2026-11-10 | No licence stated; the source asks to be named when the information is republished | `app/data/qtnb/hcm-3424.json` and the HCMC row of `app/data/qtnb/2.000635-cac-tinh.json`, built by `scripts/build-qtnb.py` from the Word files attached to the decision (package `QmPvnDkEFU2ii8u-3424.rar`, sha256 `b145e4a96817c78f6583ce9d0bdeea625d224be078b3eb426219d69349790fdc`). Source: Văn phòng Ủy ban nhân dân Thành phố Hồ Chí Minh (vpub.hochiminhcity.gov.vn). | https://vpub.hochiminhcity.gov.vn/portal/pages/2026-1-7/Quyet-dinh-so-3424-QD-UBND-ngay-25-12-2025-cua-UBNq8s6cee5qfza.aspx |
| Internal processes of other provinces | read on 2026-11-10 | No licence stated; the source is named with its address and sha256 | Steps of procedure 2.000635 in `app/data/qtnb/2.000635-cac-tinh.json`, quoted from Hà Nội (Quyết định 387/QĐ-TTPVHCC), Cao Bằng (Quyết định 40/QĐ-UBND), Lạng Sơn (Quyết định 1452/QĐ-UBND), An Giang (Thông báo 21/TB-TTHCC of xã Thạnh Đông, a secondary source) and Huế (Quyết định 1367/QĐ-UBND); `document.url` and `document.sha256` in each entry. No document was found for Đồng Nai | https://datafiles.hanoi.gov.vn/gov-hni/8123/VanBan/2026/4/6/387%20PL%2005.pdf https://storage-vnportal.vnpt.vn/cbg-ubnd/4971/VanbanPhapquy/Ph%E1%BB%A5%20l%E1%BB%A5c%20II%20Quy%20tr%C3%ACnh%20n%E1%BB%99i%20b%E1%BB%99%20gi%E1%BA%A3i%20quy%E1%BA%BFt%20lv%20h%E1%BB%99%20t%E1%BB%8Bch-%20qu%E1%BB%91c%20t%E1%BB%8Bch-%20nu%C3%B4i%20con%20nu%C3%B4i.pdf https://tandoan.langson.gov.vn/upload/105814/20250723/III__Phu_luc_II__QT_Noi_bo_b79e6.pdf https://thanhdong.angiang.gov.vn/sites/default/files/2026/08/filedinhkembaiviet/21-tb-cong-khai-tthc-theo-qd-3727-qd-ubnd.pdf https://hue.gov.vn/Portals/0/Uploads/VBPL/Nam2025/Thang5/00.00.H57-1367-QD-UBND-2025-PL4_signed.pdf |

## README architecture diagram (`docs/assets/kien-truc.svg`, ADR 0042)

The diagram embeds the logos below so that each technology is named by its own mark next to its name. Each logo is a trademark of its owner and is shown only to name the project, not to suggest that the project endorses VNeGov.

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Simple Icons (`simple-icons`) | 16.39.0 | CC0-1.0 | Unmodified logos of Node.js, Next.js, Fastify, Ollama, Python, ONNX, Model Context Protocol, Keycloak, OpenBao and PostgreSQL, in their brand colours (a `#000000` logo takes the diagram ink) | https://github.com/simple-icons/simple-icons |
| Apache APISIX logo | commit `ea25f85529e3` | Apache-2.0 (repository licence) | The red "A" mark, cropped from `logos/apache-apisix.png` (the round "Powered by Apache" frame left out) | https://github.com/apache/apisix/blob/ea25f85529e3b19e04df625885e13367bf44875a/logos/apache-apisix.png |
| PostgREST logo | commit `3750f35e3fd6` | MIT (repository licence) | The elephant mark, cropped from `static/postgrest.png` (the word mark left out) | https://github.com/PostgREST/postgrest/blob/3750f35e3fd6ed13cf5abab63124c179465ecdf5/static/postgrest.png |
| Flowable logo | commit `11382d11af69` | Apache-2.0 (repository licence) | The white mark of `docs/docusaurus/website/static/img/logo@2x.png`, shown on a dark tile | https://github.com/flowable/flowable-engine/blob/11382d11af691c6bdf1f9b55a9fdb732094febe4/docs/docusaurus/website/static/img/logo@2x.png |
| SeaweedFS icon | commit `9d8acbd2443d` | Apache-2.0 (repository licence) | `note/icon.svg`, unmodified | https://github.com/seaweedfs/seaweedfs/blob/9d8acbd2443d6a970c230d3ddf65cfe046b2d677/note/icon.svg |

## Documentation site (`site/`, ADR 0042)

Installed by npm from `site/package-lock.json`, pinned exactly in `site/package.json`. The site is exported as static files; nothing here runs in the Docker images of the system.

| Name | Version | License | Description | Url |
|---|---|---|---|---|
| Fumadocs Core (`fumadocs-core`) | 16.19.8 | MIT | Page tree, source loader and static search index of the docs site; its search engine `zbsearch` 4.0.4 (Apache-2.0) is a dependency of this package | https://github.com/fuma-nama/fumadocs |
| Fumadocs UI (`fumadocs-ui`) | 16.19.8 | MIT | Docs layout, search dialog and MDX components | https://github.com/fuma-nama/fumadocs |
| Fumadocs MDX (`fumadocs-mdx`) | 15.6.4 | MIT | Compiles the Markdown and MDX pages of `site/content/docs/` | https://github.com/fuma-nama/fumadocs |
| Next.js (`next`) | 16.4.5 | MIT | Framework of the docs site, static export (`output: 'export'`) | https://github.com/vercel/next.js |
| React, React DOM (`react`, `react-dom`) | 19.3.1 | MIT | UI library of the docs site | https://github.com/facebook/react |
| Tailwind CSS (`tailwindcss`), `@tailwindcss/postcss` | 4.3.5 | MIT | Styling of the docs site (build time) | https://github.com/tailwindlabs/tailwindcss |
| PostCSS (`postcss`) | 8.5.34 | MIT | CSS pipeline that runs Tailwind CSS (build time) | https://github.com/postcss/postcss |
| Phosphor Icons (`@phosphor-icons/react`) | 2.1.10 | MIT | Icons of the docs site | https://github.com/phosphor-icons/react |
| Simple Icons (`simple-icons`) | 16.39.0 | CC0-1.0 | Logos of the open-source projects the system is built on (Keycloak, PostgreSQL, OpenBao, Next.js, Fastify, Ollama, Docker, Model Context Protocol), shown unmodified in the tech strip and the architecture tiles of the docs homepage; only the icons imported are bundled. The package is CC0, but each logo is a trademark of its owner and is shown only to name the project, not to suggest that the project endorses VNeGov (see the package `DISCLAIMER.md`) | https://github.com/simple-icons/simple-icons |
| Be Vietnam Pro (`@fontsource/be-vietnam-pro`) | 5.3.0 | OFL-1.1 | Text and heading font of the docs site, served from the site itself | https://github.com/fontsource/font-files |
| JetBrains Mono (`@fontsource/jetbrains-mono`) | 5.3.0 | OFL-1.1 | Code font of the docs site, served from the site itself | https://github.com/fontsource/font-files |

`site/package-lock.json` locks 378 packages (43 of them build-time only), each with its `license` field: MIT, Apache-2.0, ISC, BSD-3-Clause, 0BSD, OFL-1.1 (the two fonts), CC0-1.0 (`simple-icons`), CC-BY-4.0 (`caniuse-lite`), BlueOak-1.0.0 (`graceful-fs`), MPL-2.0 (`lightningcss-*`, build time, used unmodified) and the optional `@img/sharp-*` packages that Next.js lists for image optimisation, which the site turns off (`images.unoptimized`): `@img/sharp-libvips-*` (LGPL-3.0-or-later), `@img/sharp-win32-*` (Apache-2.0 AND LGPL-3.0-or-later) and `@img/sharp-wasm32` (Apache-2.0 AND LGPL-3.0-or-later AND MIT) carry the LGPL, the other `@img/sharp-*` are Apache-2.0. None of them is shipped in an image of the system.

## Transitive npm packages

`app/package-lock.json` locks 162 runtime packages and 210 build-time packages, each with its `license` field. The runtime packages are under MIT, ISC, BSD-2-Clause, BSD-3-Clause, BSD (`duck`, whose LICENSE text is BSD-2-Clause), BlueOak-1.0.0, 0BSD, Zlib (`pako`: MIT AND Zlib), Apache-2.0, MIT-0 (`nodemailer`), and `jszip`, which offers "MIT OR GPL-3.0-or-later" and is used under MIT. The build-time packages add OFL-1.1 (fonts), CC-BY-4.0 (`caniuse-lite`) and the optional LGPL-bearing `@img/sharp-*` packages named above; none of them is shipped in the application image. All are compatible with Apache-2.0.

... see copyright information at the header of each source file, and `REUSE.toml` for files that cannot carry a header.
