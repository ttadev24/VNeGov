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
# CLAUDE.md

VNeGov – Trợ Lý Thủ Tục Số: team HUTECH-FOSS 2026's entry to the OLP Open Source Software contest 2026, repository `https://github.com/ttadev24/VNeGov`. Architecture: `docs/architecture.md`. Code conventions, tests and product constraints: `CONTRIBUTING.md` (read it before changing code).

The repository must score the full **50 PoF points** of the OLP 2026 rules (the jury reviews the repository on 7–9 Dec 2026, before the final). Each rule below maps to a deduction in the PoF table; breaking one costs points, so there are no exceptions.

This file is context for the agent, not enforcement. The checks that fail a build are ESLint import boundaries (`cd app && npm run lint`), `reuse lint` and CI; the header hook (section 2) only reports back to the agent after a file is written.

## 1. Public source control (5 points)

- The GitHub repository stays **Public**, with the web viewer and Issues enabled. A project whose source cannot be freely accessed on the Internet is not graded at all.
- Every change goes through git and is pushed to this repository; never develop elsewhere and copy the result in.

## 2. OSI-approved license (10 points)

- The project license is **Apache-2.0**. Its full text is in `LICENSE` and `LICENSES/Apache-2.0.txt`. Third-party licenses live in `LICENSES/` and are declared in `REUSE.toml` (for example the MIT-licensed ward data).
- **Every source file** starts with the header below, written in the file's comment syntax (`//` for js/mjs, `#` for sh/yml/yaml/toml/Dockerfile, `--` for sql, a `<!-- ... -->` block for html/xml/md, a `/* ... */` block for css). It goes after a shebang, `<!doctype>` or `<?xml ?>` line when the file has one. Code follows the header directly: **no** file-description comment after it.

  ```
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
  ```

- Files that cannot hold a comment (JSON, JSON-LD, CSV) are declared in `REUSE.toml`.
- Only add libraries, images or models under an OSI-approved license that is compatible with Apache-2.0. No GPL-2.0-only code, no non-OSI licenses (for example bpmn.io). Never copy another project's source into the repository.
- A `PostToolUse` hook (`.claude/settings.json` runs `scripts/check-header.sh` after every Edit or Write) sends exit 2 back to the agent when the header is missing or wrong. Only the full header above counts; a one-line `SPDX-License-Identifier` comment is not enough. The hook is a safety net, `reuse lint` stays the authority.
- Never write the literal SPDX tag outside the header (for example as a string a script searches for): `reuse` reads it as a license expression and drops the file, which turned CI red once. Build such a string from two parts, as `scripts/check-header.sh` does.

## 3. Release (5 points)

- At least one release exists **before the submission deadline**. Each release is a `vX.Y.Z` tag (Semantic Versioning) with a GitHub Release whose notes come from the matching `CHANGELOG.md` section.
- Release assets use open formats: a `.tar.gz` built with `git archive --format=tar.gz --prefix=VNeGov-X.Y.Z/ vX.Y.Z`. Never attach `.zip`, `.rar` or `.arj`.
- Release rarely: only when the team asks for it. Changes accumulate under `[Unreleased]`; never cut a new version just because docs or small fixes landed.
- To release: rename `[Unreleased]` to `[X.Y.Z] - YYYY-MM-DD` in `CHANGELOG.md`, then create the tag and the release.

## 4. Building from source (10 points)

- The README always holds install-from-source steps that work on a clean machine: `./scripts/init-env.sh && docker compose up -d`, checked with `./scripts/smoke.sh`. A change to the install steps updates the README in the same commit.
- Configuration comes only from `.env` or environment variables (`scripts/init-env.sh` generates `.env`). Users never edit source files to configure the system; a new setting is read from an environment variable and has a sensible default.
- Build only with open-source tools: Node/npm, Next.js, Docker Compose. No closed or home-grown build tool in their place.
- Nothing depends on the checkout location: no absolute paths, scripts `cd` to the repository root themselves, and the app image runs on its own.

## 5. Libraries and bundling (10 points)

- JS libraries are declared in `app/package.json` and locked by `package-lock.json`. Services use official Docker images with pinned tags. Anything downloaded at build time is pinned and checked with `sha256sum` (see the fonts in `app/Dockerfile`).
- Never commit `node_modules/`, `dist/`, build output or another project's source. Never modify third-party library code; get different behaviour through configuration or a wrapper in our own code.
- Adding, removing or upgrading a dependency (npm package, Docker image, model, font or dataset) updates its row in `COPYRIGHT.md` (name, version, license, description, URL) and the README "Giấy phép" section in the same change. Check the license from the upstream LICENSE file or package metadata, never from memory.

## 6. Documentation and communication (10 points)

- Always keep: `README.md` (problem, install, configuration, known limits), `CHANGELOG.md` (user-visible changes go under `[Unreleased]` in the same commit), Issues with templates in `.github/ISSUE_TEMPLATE/`, `CONTRIBUTING.md`, `SECURITY.md`, and `docs/` (architecture, ADRs, guides).
- Project documentation is written in Vietnamese; identifiers in code are in English. Every command in the docs must run exactly as written.
- A new technology choice gets an ADR in `docs/adr/`.

## User interface

Every UI change follows `DESIGN.md`: use its tokens, typography, layout, components and accessibility rules, and run its checklist before finishing. To change the design, update `DESIGN.md` first, then the code. Never copy code, logos, mascots, illustrations or content from other products. One exception: on the docs site (`site/`) only, the logos of open-source projects the system is built on may be shown, taken unmodified from `simple-icons` (CC0-1.0), in the tech strip and the architecture tiles of the homepage (ADR 0042).

## Git

- **Code never goes straight to `main`.** Any change that touches code, configuration, CI, data or the build goes through a branch → pull request → merge: create a branch from `main` (`feat/…`, `fix/…`, `chore/…`, `ci/…`), push it, open a PR with `gh pr create`, wait for CI, merge it with a merge commit (`gh pr merge --merge`), then update local `main` with `git pull --ff-only`. Release tags are created on `main` after the release PR is merged.
- **Docs-only changes** (Markdown files only: README, CHANGELOG, COPYRIGHT.md, CLAUDE.md, `docs/`) are committed and pushed directly to `main`, without a PR.
- Commit authors are only `ttadev24 <tta24.dev@gmail.com>` or `toilact <dochithanh268@gmail.com>`. One person per commit: no `Co-authored-by` lines.
- No trace of AI tools in commits, PRs or code: no `Co-Authored-By: Claude`, no "Generated with …".
- Commit messages follow `<type>: <description>` (`feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`, `ci`), one change per commit.
- Never commit `.env`, secrets, real citizen data, or machine-local files (`compose.local.yml`).

## Before committing

`cd app && npm test`, `cd app && npm run lint` (`web/` and `server/` must not import each other) and `uvx reuse lint` must always pass. Also run `smoke.sh`, `test-sql.sh`, `e2e.sh` or `eval-assistant.sh` as the table in `CONTRIBUTING.md` requires.
