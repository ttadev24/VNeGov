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
# Trợ lý thủ tục một cửa phường, xã (TP.HCM) — Implementation Plan

**Goal:** Replace the Tier 2 student-certificate app with a ward one-stop assistant for HCMC: linked data (OLP 2025) → procedure designer (OLP 2024) → cited RAG assistant (OLP 2023) → officer decision → QR-verifiable result.

**Architecture:** Same shape as today: Vue 3 SPA + Fastify BFF in `app/`, calling Tier 1 only through the gateway (`/data` = PostgREST, `/workflow` = Flowable) plus Ollama for LLM/embeddings. Domain data (areas, laws, services, chunks with pgvector embeddings) lives in Tier 2 SQL in `app/sql/`; each procedure is a row whose JSON-LD is the source of truth and whose Flowable process is generated from one parametrised BPMN template.

**Tech Stack:** Node 22 ESM, Fastify 5, Vue 3 + Vite, SortableJS (MIT), PostgreSQL 17 + pgvector, Flowable REST 7.1, Keycloak 26, Ollama (LLM per ADR 0006 successor, embeddings `bge-m3`), `node --test`.

**Spec:** `docs/design/2026-11-04-mot-cua-phuong-xa-design.md`

## Global Constraints

- PoF deadline 17:00 06/12/2026; release tag `v1.0.0` before it (tagging/pushing only after the user says so). Final demo 10/12/2026.
- Every task keeps `cd app && npm test`, `scripts/smoke.sh`, `scripts/e2e.sh` green (e2e is rewritten in Task 1 and extended by later tasks).
- New components: OSI licence only. Never bpmn-js / form-js (bpmn.io licence). Never `quangtam/vietnam-address-database` (no licence).
<!-- REUSE-IgnoreStart -->
- Every new file carries `SPDX-License-Identifier: Apache-2.0`; third-party data files are declared in `REUSE.toml` with their own licence (MIT for `vietnamadminunits`-derived data) and the licence text in `LICENSES/`.
<!-- REUSE-IgnoreEnd -->
- Clean install stays `./scripts/init-env.sh && docker compose up -d`, on both `linux/amd64` and `linux/arm64` (demo box: ASUS Ascent GX10, GB10, 128 GB unified memory).
- Realm/DB changes apply only on empty volumes; test with `docker compose down && docker volume rm vnegov_pgdata vnegov_jwks vnegov_s3data` (keep `vnegov_ollama`).
- No ward/procedure logic in Tier 1 (`docker-compose.yml`, `platform/` except the realm roles/users/mapper in Task 1).
- AI never approves or rejects; it may only answer with citations, warn with citations, or refer to an officer.
- Divided old ward ⇒ list candidates (mark `isDefaultNewWard`), citizen chooses; never pick for them.
- Every assistant claim about documents, fees, deadlines, conditions carries a citation from the retrieved set; otherwise the reply is exactly: `Tôi chưa có căn cứ để trả lời, đã chuyển câu hỏi cho cán bộ.`
- Code/SQL identifiers in English; user-facing text in Vietnamese.
- Public URL from `PUBLIC_URL` (default `http://localhost:8000`); linked-data URIs are `${PUBLIC_URL}/id/...`.

## Review Focus

1. Ward names that repeat across districts ("Phường 1", "Phường 7" exist in many old districts) — expect a clarifying question asking for the old quận/huyện, never a guess. Test: Task 2 `ambiguous number ward asks for district`.
2. Question mentions no place at all, or a place outside HCMC (e.g. "phường Phúc Xá, Hà Nội") — expect a normal answer for the procedure without area routing, resp. "chỉ hỗ trợ TP.HCM" note. Test: Task 6 `outside HCMC is flagged, not routed`.
3. LLM returns citations that are not in the retrieved set, or none, or the LLM is down/timeouts — expect the fixed referral sentence and a row in `api.referred_questions`. Test: Task 6 `invented citation becomes referral`, `LLM down becomes referral`.
4. An officer of ward A opens or decides a task of ward B by guessing its id — expect 403. Test: Task 9 `officer of another ward gets 403`.
5. Designer publishes a procedure with a duplicate code, missing legislation or no required documents, or a field id that collides with system variables (`initiator`, `wardCode`, `decision`) — expect 400 with a Vietnamese message, nothing deployed. Test: Task 7 `rejects duplicate code / reserved field id`.

---

### Task 1: Remove the student domain; new roles; generic ledger

**Files:**
- Delete: `app/processes/xac-nhan-sinh-vien.bpmn20.xml`, `app/sql/002_students.sql`, `app/sql/tests/002_students_test.sql`, `app/server/screening.js`, `app/server/screening.test.js`, `app/server/assistance.js`, `app/server/assistance.test.js`, `app/server/web-assistance.test.js`, `app/web/src/assistance.js`, `app/eval/screening*.json`, `app/eval/screening.js`, `app/data/students-sample.csv`, `scripts/import-csv.sh`, `scripts/eval-screening.sh`
- Modify: `app/sql/003_ledger.sql`, `app/sql/tests/003_ledger_test.sql`, `app/server/index.js` (drop routes `/api/agent/preflight`, `/api/tasks/:id/clarification`, `/api/tasks/batch`, `/api/insights`; keep `/api/me`, files, documents, verify), `app/server/issuing.js`, `app/server/documents.js`, `app/server/workflow.test.js`, `platform/keycloak/realm-vnegov.json`, `scripts/e2e.sh`, `app/web/src/App.vue` (strip to a shell showing user + roles; real views come in Tasks 11–12)
- Test: `app/sql/tests/003_ledger_test.sql`, `app/server/documents.test.js`

**Interfaces:**
- Produces: realm roles `citizen`, `officer`, `designer`; demo users `dan.an` / `dan.binh` (citizen), `canbo.saigon` (officer, attribute `ward_code=26740`), `canbo.phucuong`(officer, `ward_code` = new code of Phường Phú Cường's successor from the CSV), `quantri` (designer); protocol mapper on client `vnegov-web` putting user attribute `ward_code` into the access token claim `ward_code`.
- Produces: `verifyUser(header) -> { token, username, roles: string[], wardCode: string|null }` in `app/server/platform.js`.
- Produces: ledger table `api.documents(id uuid, process_instance_id text unique, service_code text, holder_name text, holder_birth_date date, ward_code text, issued_at, expires_at, pdf_sha256, approved_by)`; RPCs `api.issue_document(p jsonb) -> uuid` (idempotent on `process_instance_id`), `api.revoke_document(p jsonb)`, `api.verify_document(p jsonb) -> jsonb {status: 'hop-le'|'het-han'|'da-thu-hoi'|'khong-ton-tai', service_name, ward_name, holder ('Nguyễn V. A.'), issued_at, expires_at, revoked_at}`, `api.verify_ledger()`. Hash chain, append-only triggers, `forbid_change()` kept as is. Quota, semesters, eligibility removed.
- Produces: `renderConfirmation({ id, wardName, holder: { fullName, birthDate }, title, body, issuedAt, expiresAt, approvedBy }) -> Uint8Array` in `app/server/documents.js` (replaces `renderCertificate`; header "ỦY BAN NHÂN DÂN <wardName>" instead of school name; `SCHOOL_NAME` removed).

- [ ] **Step 1:** Rewrite `003_ledger_test.sql` for the new columns: issue twice with the same `process_instance_id` returns the same id; UPDATE/DELETE raise `append-only`; revoke then `verify_document` returns `da-thu-hoi`; holder `Nguyễn Văn An` is returned as `Nguyễn V. A.`; `verify_ledger()` true. Rewrite `documents.test.js` to call `renderConfirmation` with `wardName: 'PHƯỜNG SÀI GÒN'` and assert `%PDF`.
- [ ] **Step 2:** Run `scripts/test-sql.sh` and `cd app && npm test` — expect FAIL (old schema / missing export).
- [ ] **Step 3:** Delete the listed files; implement the schema and `renderConfirmation`; strip `index.js`, `issuing.js` (issuing worker now takes holder fields from process variables `holderName`, `holderBirthDate`, `wardCode`; expiry passed in by caller, see Task 10), `workflow.test.js` fixtures (roles `citizen`/`officer`); realm roles, users, mapper; `verifyUser` reads `payload.ward_code`.
- [ ] **Step 4:** Rewrite `scripts/e2e.sh` to: get tokens for `dan.an`, `canbo.saigon`, `quantri`; `GET /api/me` shows the right roles and `wardCode` `26740` for the officer; unauthenticated `/api/me` → 401; `/public/verify/<random uuid>` → `khong-ton-tai`.
- [ ] **Step 5:** Clean-volume install, then `scripts/smoke.sh`, `scripts/e2e.sh`, `scripts/test-sql.sh`, `npm test` — all ok.
- [ ] **Step 6:** `grep -rniE "sinh.?vi[eê]n|ctsv|student|mssv" app scripts platform --exclude-dir=node_modules --exclude-dir=dist` returns nothing outside CHANGELOG history. Commit `refactor: remove student domain, add ward roles and generic ledger`.

### Task 2: Administrative areas — data, SQL, matcher

**Files:**
- Create: `app/data/areas-hcm.csv` (derived), `app/data/README.md` (sources, licences, regeneration), `scripts/build-areas.mjs`, `app/sql/002_areas.sql`, `app/server/areas.js`, `app/server/areas.test.js`
- Modify: `REUSE.toml` (annotate `app/data/areas-hcm.csv`: MIT, `SPDX-FileCopyrightText = "tranngocminhhieu/vietnamadminunits contributors"`), `LICENSES/MIT.txt`

**Interfaces:**
- Produces: `areas-hcm.csv` columns `old_code,old_name,old_district,old_province,new_code,new_name,new_type,is_default,new_lat,new_lon` — every row of the upstream `convert_legacy_2025_with_location_and_default_ward.csv` whose `newProvince = 'Thành phố Hồ Chí Minh'` (expect 493 rows, 168 distinct `new_code`).
- Produces: tables `api.areas(code text PK, name text, type text CHECK IN ('phuong','xa','dac-khu'), lat float8, lon float8)` (new units only), `api.legacy_areas(code text, name text, district text, province text, new_code text REFERENCES api.areas, is_default boolean, PRIMARY KEY (code, new_code))`; SELECT granted to the roles PostgREST uses for authenticated users and `app_service` (mirror the grants of `001_app.sql`).
- Produces: `buildAreaIndex(legacyRows, areaRows) -> AreaIndex` and `findAreas(text: string, index: AreaIndex) -> AreaMatch[]` in `app/server/areas.js`, where `AreaMatch = { kind: 'new', area: {code,name} } | { kind: 'legacy', old: {code,name,district,province}, candidates: [{code,name,isDefault}] } | { kind: 'ambiguous', name, districts: string[] } | { kind: 'outside', name }`.

- [ ] **Step 1: Write failing tests in `areas.test.js`** (fixture rows inline, not the CSV):
  - `legacy ward maps to its new ward`: "tôi ở phường Bến Nghé quận 1" → `[{kind:'legacy', old:{name:'Phường Bến Nghé'}, candidates:[{code:'26740', name:'Phường Sài Gòn', isDefault:true}]}]`.
  - `divided ward returns all candidates, default marked`: an old ward with two `new_code` rows → two candidates, exactly one `isDefault`.
  - `ambiguous number ward asks for district`: "phường 7" with fixture rows in Quận 3 and Quận 5 → `{kind:'ambiguous', districts:['Quận 3','Quận 5']}`; "phường 7 quận 3" → `legacy`.
  - `new ward name resolves directly`: "phường Sài Gòn" → `{kind:'new'}`.
  - `matching ignores case and accepts missing diacritics`: "PHUONG BEN NGHE" → same as first test.
  - `no place mentioned returns []`.
- [ ] **Step 2:** Run `cd app && node --test server/areas.test.js` — FAIL (module missing).
- [ ] **Step 3: Implement.** Normalise with NFD + strip combining marks + lowercase + collapse spaces; match `(phường|phuong|xã|xa|thị trấn|thi tran|đặc khu|dac khu) <name>` greedily against the index's normalised names, then look for `(quận|quan|huyện|huyen|thành phố|thanh pho|thị xã|thi xa) <name>` to disambiguate; new-unit names win over legacy names when both match exactly. The `outside` kind is produced only in Task 6 (needs the national list); here return `[]` for unknown names.
- [ ] **Step 4:** Tests PASS.
- [ ] **Step 5:** Write `scripts/build-areas.mjs` (downloads the upstream CSV at a pinned commit SHA, filters, writes `areas-hcm.csv`); run it; check `wc -l` = 494 and distinct `new_code` = 168. Write `002_areas.sql` loading the CSV via the migrate container (`\copy` from `/sql/../data` — add `./app/data:/data:ro` to `app-migrate` in `app/compose.yml`).
- [ ] **Step 6:** Clean install; `curl` through the gateway with a citizen token: `/data/areas?select=count` → 168. Commit `feat: HCMC administrative areas and place matcher`.

### Task 3: Linked data (JSON-LD) and `/id` routes

**Files:**
- Create: `app/server/ld.js`, `app/server/ld.test.js`
- Modify: `app/server/index.js` (routes), `scripts/e2e.sh`

**Interfaces:**
- Consumes: `api.areas`, `api.legacy_areas` (Task 2); `api.services`, `api.law_articles` (Task 4; routes return 404 until rows exist).
- Produces in `ld.js`: `CONTEXT` (object: `@vocab: https://schema.org/`, `dcterms: http://purl.org/dc/terms/`, `isReplacedBy: {@id: dcterms:isReplacedBy, @type: @id}`, `replaces`, `source`), `uri(kind: 'area'|'service'|'law', ...parts) -> string`, `areaLd(area, legacyRows) -> object`, `legacyAreaLd(legacy, newAreas) -> object`, `serviceLd(serviceRow) -> object` (returns the stored `jsonld` with `@id`/`@context` enforced), `articleLd(article, law) -> object`, `graphLd(all) -> object` (`@graph` array).
- Produces routes (no auth, rate limit 60/min): `GET /id/area/:code`, `GET /id/legacy-area/:code`, `GET /id/service/:code`, `GET /id/law/:lawSlug/:article` (article = `dieu-<n>`), `GET /id/graph.jsonld`. JSON-LD (`application/ld+json`) when `Accept` contains `application/ld+json` or `?format=jsonld`; otherwise the SPA `index.html` (Task 12 renders it).

- [ ] **Step 1: Tests in `ld.test.js`:** `legacy area isReplacedBy every candidate` (two candidates → `isReplacedBy` array of two `…/id/area/<code>` URIs); `new area replaces its legacy units`; `uri uses PUBLIC_URL`; `graphLd is valid JSON with one @context`. Route test (via `buildApp` with stub `gw`): `Accept: application/ld+json` → content-type `application/ld+json`, body `@id` = requested URI; `Accept: text/html` → HTML; unknown code → 404.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement. Types: new unit `@type: AdministrativeArea` with `containedInPlace` = TP.HCM URI, `geo` lat/lon; legacy unit `@type: AdministrativeArea` + `dcterms:valid` end `2025-07-01`.
- [ ] **Step 4:** PASS; extend `e2e.sh`: `curl -H 'Accept: application/ld+json' $PUB/id/legacy-area/26740` contains `isReplacedBy`.
- [ ] **Step 5:** Commit `feat: linked-data URIs for administrative areas`.

### Task 4: Laws and the four procedures (curated data + seed)

**Files:**
- Create: `app/data/laws/<slug>.json` (one per document), `app/data/services/<code>.jsonld` (four), `app/sql/004_knowledge.sql`, `app/server/seed.js`, `app/server/seed.test.js`
- Modify: `app/server/index.js` (`waitForPlatform` calls `seed`), `app/data/README.md`

**Interfaces:**
- Produces law file shape: `{ slug, number, title, issuer, effectiveFrom, checkedAt, sourceUrl, articles: [{ number, title, text, replacedBy?: string }] }`. Only articles a procedure cites or the assistant needs; `checkedAt` = date someone confirmed it is in force.
- Produces service JSON-LD shape (`@type: GovernmentService`): `identifier` (DVC code), `name`, `serviceType` (lĩnh vực), `provider` = "UBND cấp xã", `areaServed` = TP.HCM URI, `offers.price` (VND, from the HCMC People's Council resolution) , `processingTime` (ISO 8601 duration), `documentsRequired: [{ name, required: boolean }]`, `legislation: [article URI]`, `x:jurisdiction: 'noi-cu-tru'|'bat-ky'`, `x:fields: [{ id, label, type: 'text'|'date'|'number'|'choice'|'file', required, options? }]`, `x:issuesCertificate: boolean`, `x:certificateValidityDays?: number`, `dcterms:source` = dichvucong.gov.vn URL. The `x:` prefix maps to `${PUBLIC_URL}/vocab#` in `CONTEXT` (add it in `ld.js`).
- Produces tables: `api.laws(slug PK, number, title, issuer, effective_from date, checked_at date, source_url)`, `api.law_articles(id text PK = '<slug>/dieu-<n>', law_slug, number int, title, text, replaced_by text)`, `api.services(code PK, name, jsonld jsonb, jurisdiction text, status text CHECK IN ('nhap','xuat-ban'), process_key text, updated_by text, updated_at timestamptz)`, `api.chunks(id bigserial PK, source_kind text CHECK IN ('article','service','area'), source_id text, text text, embedding vector(1024), UNIQUE(source_kind, source_id))` + HNSW cosine index; `api.referred_questions(id bigserial, question text, asked_at timestamptz default now(), answered boolean default false)`.
- Produces: `seed({ gw, svc, readData }) -> { laws, articles, services }` in `seed.js`; idempotent upsert (`Prefer: resolution=merge-duplicates`), never overwrites a service whose `updated_by` is not `seed`.

- [ ] **Step 1 (research, no code):** For each of the four procedures (Đăng ký khai sinh 1.001193; Chứng thực bản sao từ bản chính; Cấp giấy xác nhận tình trạng hôn nhân; Đăng ký kết hôn) open its page on dichvucong.gov.vn, record code, documents, deadline, legal bases; find the HCMC fee resolution in force; confirm each cited article is in force after 01/07/2025 (two-level government decrees, amendments to NĐ 123/2015, NĐ 23/2015). Write the law and service files with `sourceUrl`/`checkedAt`. TTHN: `x:issuesCertificate: true`, `x:certificateValidityDays` from the article that sets validity (expected 6 months — use the number the law states). Jurisdiction: chứng thực `bat-ky`, others `noi-cu-tru`. Note every unresolved doubt in `app/data/README.md` → "Cần xác minh".
- [ ] **Step 2: Tests in `seed.test.js`:** `every service cites at least one article that exists in the law files`; `no cited article has replacedBy`; `every service has ≥1 required document and a sourceUrl`; `seed upserts and skips services edited by a designer` (stub `gw` returns a row with `updated_by:'quantri'` → no write for it).
- [ ] **Step 3:** Run — FAIL; implement `004_knowledge.sql` + `seed.js`; PASS.
- [ ] **Step 4:** Clean install; `/id/service/1.001193` (JSON-LD) returns the service; `/id/law/<slug>/dieu-16` returns the article. Commit `feat: curated laws and four ward procedures as linked data`.

### Task 5: Embeddings and retrieval

**Files:**
- Create: `app/server/rag.js`, `app/server/rag.test.js`, `app/sql/005_match.sql`
- Modify: `app/compose.yml` (`ollama-pull` also pulls `${EMBED_MODEL:-bge-m3}`; `app` gets `EMBED_MODEL`), `app/server/seed.js` (after upserts, embed rows of `api.chunks` with `embedding IS NULL`), `scripts/init-env.sh` (write `EMBED_MODEL=bge-m3`)

**Interfaces:**
- Produces: `embed(texts: string[]) -> number[][]` (Ollama `POST /api/embed`, batch ≤ 32, 60 s timeout); `chunkSources({ articles, services, areas }) -> { source_kind, source_id, text }[]` (one chunk per article — text prefixed with law number + "Điều n. title"; one per service — name, documents, fee, deadline, jurisdiction in prose; one per new ward listing its legacy names); `retrieve(svc, query: string, k = 6) -> { source_kind, source_id, text, score }[]` via `POST /data/rpc/match_chunks`.
- Produces SQL: `api.match_chunks(query_embedding vector(1024), k int) RETURNS TABLE(source_kind text, source_id text, text text, score float8)` (cosine, excludes articles with `replaced_by`), EXECUTE to `app_service` only.

- [ ] **Step 1: Tests:** `chunkSources produces one chunk per article/service/ward with stable source_id`; `article chunk text starts with law number and Điều`; `embed batches 70 texts into 3 calls` (stub fetch); `retrieve passes k and returns rows` (stub `gw`).
- [ ] **Step 2:** Run — FAIL; implement; PASS.
- [ ] **Step 3:** Clean install; after the app is up, `SELECT count(*) FROM api.chunks WHERE embedding IS NULL` = 0; a manual `retrieve` for "đăng ký khai sinh cần giấy tờ gì" puts the khai-sinh service chunk in the top 3 (print via `node -e`). If not, record and try `EMBED_MODEL` alternatives in Task 13.
- [ ] **Step 4:** Commit `feat: pgvector retrieval over laws, procedures and wards`.

### Task 6: Cited assistant with referral and LLM queue

**Files:**
- Create: `app/server/assistant.js`, `app/server/assistant.test.js`, `app/server/llmQueue.js`, `app/server/llmQueue.test.js`
- Modify: `app/server/agent.js` (`chat` goes through the queue), `app/server/index.js` (route), `app/server/areas.js` (+ national legacy/new name list for `outside`: add `app/data/areas-vn-names.csv` = distinct normalised ward names outside HCMC with province, built by `scripts/build-areas.mjs`), `scripts/e2e.sh`

**Interfaces:**
- Consumes: `findAreas` (Task 2), `retrieve` (Task 5), `chat`/`toolArgs` (`agent.js`), `uri` (Task 3).
- Produces: `enqueue(fn) -> Promise` in `llmQueue.js`: at most `LLM_CONCURRENCY` (env, default 4) running, at most 50 waiting, else throws `HttpError(503, 'Hệ thống đang bận, vui lòng thử lại sau ít phút')`.
- Produces: `ask({ question: string, history?: {role, content}[] (≤ 6), wardCode?: string }, deps) -> AskResult` where
  `AskResult = { kind: 'choose-ward', old, candidates } | { kind: 'ask-district', name, districts } | { kind: 'answer', text, citations: [{ id, uri, label }], ward?: {code,name}, serviceCode?: string, outside?: string } | { kind: 'referred', text: 'Tôi chưa có căn cứ để trả lời, đã chuyển câu hỏi cho cán bộ.' }`.
  Flow: `findAreas` → `legacy` with >1 candidate and no matching `wardCode` ⇒ `choose-ward`; `ambiguous` ⇒ `ask-district`; else resolve ward (new, single candidate, or chosen) → `retrieve(question + ward name)` → LLM tool `answer({ text, citations: string[], serviceCode?: string })` with system prompt forbidding facts not in the numbered context → `validateCitations`.
- Produces: `validateCitations(result, retrieved) -> boolean`: true iff `citations.length ≥ 1` and every citation id ∈ `retrieved.map(r => r.source_kind + ':' + r.source_id)`.
- Produces route: `POST /public/ask` (no auth; rate limit 10/min per IP; body ≤ 2 kB, question ≤ 500 chars) → `AskResult`. On `referred`, insert into `api.referred_questions` with the service token.

- [ ] **Step 1: Tests (`assistant.test.js`, all deps stubbed):**
  - `divided legacy ward asks to choose` → `kind:'choose-ward'`, two candidates; with `wardCode` of one → proceeds to `answer`.
  - `ambiguous name asks for district`.
  - `valid citations produce answer with URIs` → `citations[0].uri` = `…/id/law/<slug>/dieu-16`.
  - `invented citation becomes referral` (LLM cites `article:x/dieu-99` not retrieved) → `referred`, referral row written.
  - `answer without citations becomes referral`.
  - `LLM down becomes referral` (chat throws) → `referred`.
  - `outside HCMC is flagged, not routed` ("phường Phúc Xá, Hà Nội") → `answer` with `outside: 'Hà Nội'` and no `ward`, text includes "chỉ hỗ trợ TP.HCM".
  - `llmQueue.test.js`: `runs at most N at once`, `rejects the 51st waiter with 503`.
- [ ] **Step 2:** Run — FAIL; implement; PASS.
- [ ] **Step 3:** Extend `e2e.sh`: `POST /public/ask {"question":"Tôi ở phường Bến Nghé quận 1, làm giấy khai sinh cho con cần gì?"}` → `kind` is `answer` and `citations | length > 0`, or `referred` (both acceptable in e2e; quality is measured in Task 14). 11 calls in a minute → 429.
- [ ] **Step 4:** Commit `feat: cited RAG assistant with ward resolution and referral`.

### Task 7: Procedure designer backend (validate, generate BPMN, publish)

**Files:**
- Create: `app/processes/template/ward-service.bpmn20.xml.tpl`, `app/server/designer.js`, `app/server/designer.test.js`
- Modify: `app/server/index.js` (routes; `deployProcesses` no longer reads `app/processes/*.bpmn20.xml` — published services are the only processes), `app/server/seed.js` (seeded services are published through `publish`)

**Interfaces:**
- Consumes: service JSON-LD shape (Task 4), `chunkSources`/`embed` (Task 5), `gw`.
- Produces: `RESERVED = ['initiator','wardCode','serviceCode','holderName','holderBirthDate','decision','comment','issued','documentId','workerError','aiNotes']`.
- Produces: `validateService(draft, existingCodes: string[], articleIds: string[]) -> string[]` (Vietnamese messages; empty = valid). Rules: code matches `^[a-z0-9.-]{3,40}$` and is unique for a new service; name 5–200 chars; ≥1 required document; ≥1 legislation id present in `articleIds`; fields: ids `^[a-zA-Z][a-zA-Z0-9]{1,30}$`, unique, not in `RESERVED`, type in the five types, `choice` has 2–20 options; `jurisdiction` in the two values; `processingTime` ISO duration; price integer ≥ 0; if `x:issuesCertificate` then fields include `holderName` (text) and `holderBirthDate` (date) — the only allowed reserved ids, added automatically by the designer UI.
- Produces: `toBpmn(service) -> string`: process id `svc-<code with . → ->`, name = service name, `candidateStarterGroups="citizen"`; start form = the service fields (`text`→`string`, `number`→`long`, `date`→`date` with `datePattern="yyyy-MM-dd"`, `choice`→`enum`, `file`→`string` holding the `/api/files` id) + hidden `wardCode`; user task `review` with `candidateGroups="officer"`, form `decision` enum (`duyet` Duyệt, `tra-lai` Trả lại để bổ sung, `tu-choi` Từ chối) + `comment`; external-worker task `ai-notes` (topic `ai-notes`, timer PT2M fallback) before `review`; `tra-lai` → user task `supplement` assigned `${initiator}` with the start fields → back to `ai-notes`; if `issuesCertificate` then `duyet` → external worker `issue-document` → end; else `duyet` → end "Đã duyệt". All text XML-escaped.
- Produces: `publish(svc, service, actor) -> { code, processKey }`: validate → deploy BPMN to `/workflow/repository/deployments` → upsert `api.services` (`status:'xuat-ban'`, `process_key`, `updated_by: actor`) → upsert + embed its chunk.
- Produces routes (role `designer`): `GET /api/designer/services`, `PUT /api/designer/services/:code` (save draft, `status:'nhap'`), `POST /api/designer/services/:code/publish` → 400 `{ message, errors: string[] }` when invalid.

- [ ] **Step 1: Tests:** `rejects duplicate code`; `rejects reserved field id` (`decision`); `rejects missing legislation / unknown article`; `rejects no required document`; `toBpmn escapes XML in names` (name `A & <B>`); `toBpmn includes issue task only when issuesCertificate`; `toBpmn maps field types` (date → `type="date"`); `publish deploys then upserts then embeds, in that order` (stub `gw` records calls); `non-designer gets 403 on publish`.
- [ ] **Step 2:** Run — FAIL; implement; PASS. Also extend `forms.js` `toVariables` for `date` (must match `^\d{4}-\d{2}-\d{2}$` and be a real date → Flowable `date` variable) with a test `date field rejects 2026-02-30`.
- [ ] **Step 3:** Clean install: the four seeded services appear in `/workflow/repository/process-definitions` as `svc-1-001193` etc.
- [ ] **Step 4:** Commit `feat: procedure designer backend generating Flowable processes`.

### Task 8: Citizen filing with jurisdiction routing and prefill

**Files:**
- Modify: `app/server/index.js` (`/api/processes` → `/api/services`; `/api/requests`), `app/server/agent.js` (`draftForm` reused), `app/sql/001_app.sql`, `app/server/workflow.test.js`, `scripts/e2e.sh`

**Interfaces:**
- Consumes: `api.services` published rows, `toVariables`, `draftForm(processName, props, text)`.
- Produces: `GET /api/services` (citizen) → `[{ code, name, jurisdiction, documentsRequired, price, processingTime, processKey, form }]`; `GET /public/services` (no auth) same without `form`.
- Produces: `POST /api/requests { serviceCode, wardCode, values }` → `{ id, processInstanceId }`. Rules: `wardCode` must exist in `api.areas` (else 400 "Phường/xã không hợp lệ"); start variables = `toVariables(form, values)` + `wardCode` + `serviceCode`; `api.requests` gains `service_code text NOT NULL`, `ward_code text NOT NULL`.
- Produces: `POST /api/requests/draft { serviceCode, conversation: string }` (aiLimit) → `{ values }` from `draftForm` over the service's form; never submits.
- Produces: `GET /api/requests` (own, RLS) with status from Flowable (`dang-xu-ly`, `can-bo-sung`, `da-duyet`, `tu-choi`) and officer `comment`.

- [ ] **Step 1: Tests (`workflow.test.js`):** `start requires a known wardCode`; `start variables include wardCode and serviceCode`; `draft returns values but writes nothing`; `citizen sees only own requests`.
- [ ] **Step 2:** Run — FAIL; implement; PASS.
- [ ] **Step 3:** `e2e.sh`: `dan.an` files khai sinh for ward `26740`; it appears in `GET /api/requests` as `dang-xu-ly`.
- [ ] **Step 4:** Commit `feat: citizen filing routed to the competent ward`.

### Task 9: Officer queue, ward scoping, AI notes, referred questions

**Files:**
- Create: `app/server/notes.js`, `app/server/notes.test.js`
- Modify: `app/server/index.js` (task routes, worker start), `app/server/workflow.test.js`, `scripts/e2e.sh`

**Interfaces:**
- Consumes: `verifyUser().wardCode`, process variable `wardCode`, `retrieve`, `chat`, `validateCitations`, `startWorker`.
- Produces: task access rule in `allowedTask(svc, user, taskId)`: officer may see/complete a `review` task only if the instance variable `wardCode === user.wardCode`; citizen only `supplement` tasks assigned to them. `GET /api/tasks` returns only those.
- Produces: `missingDocuments(service, values) -> [{ message, citation }]` (deterministic: each required document whose `file` field is empty → message "Thiếu: <tên giấy tờ>" citing the service's first legislation URI) and `aiNotesHandler(log) -> (job, vars) => variables` writing `aiNotes` (JSON string `[{ message, citation }]`): `missingDocuments` + an LLM summary (≤ 3 notes) kept only if `validateCitations` passes. On any error: notes = `missingDocuments` only.
- Produces: `POST /api/tasks/:id { decision, comment }` — `tra-lai`/`tu-choi` require `comment` (400 "Cần ghi lý do"); `GET /api/referred-questions` and `POST /api/referred-questions/:id/answered` (officer).

- [ ] **Step 1: Tests:** `officer of another ward gets 403` (GET and POST); `officer sees only own ward in /api/tasks`; `return without comment is 400`; `missingDocuments lists empty required file fields with citation`; `aiNotes drops LLM notes with invalid citations`; `aiNotes falls back to missingDocuments when LLM throws`.
- [ ] **Step 2:** Run — FAIL; implement; PASS.
- [ ] **Step 3:** `e2e.sh`: `canbo.saigon` sees `dan.an`'s request with `aiNotes`; `canbo.phucuong` gets 403 on it; `canbo.saigon` returns it with comment → `dan.an` sees `can-bo-sung`, resubmits → approves → `da-duyet`.
- [ ] **Step 4:** Commit `feat: ward-scoped officer queue with cited AI notes`.

### Task 10: Certificate for "Xác nhận tình trạng hôn nhân" + public verify

**Files:**
- Modify: `app/server/issuing.js`, `app/server/issuing.test.js`, `app/web/src/verify.js`, `app/server/index.js` (`/public/verify/:id` unchanged contract, new fields), `scripts/e2e.sh`

**Interfaces:**
- Consumes: `renderConfirmation`, ledger RPCs (Task 1), service `x:certificateValidityDays` (Task 4), ward name from `api.areas`.
- Produces: `issueHandler(log, steps)` for topic `issue-document`: reads `serviceCode`, `wardCode`, `holderName`, `holderBirthDate`, `review_by`; `expiresAt = issuedAt + x:certificateValidityDays days`; body text: "Xác nhận <holderName>, sinh ngày <dd/mm/yyyy>, hiện chưa đăng ký kết hôn với ai tại <ward name>, TP. Hồ Chí Minh." — the officer's approval is the confirmation; the PDF carries "BẢN DEMO – KHÔNG CÓ GIÁ TRỊ PHÁP LÝ" in the footer.
- Verify page shows: status, service name, ward name, holder abbreviated, issued/expiry, revoked time — nothing else.

- [ ] **Step 1: Tests:** `expiry uses certificateValidityDays`; `retry returns the existing document` (kept from old test); `footer contains BẢN DEMO`.
- [ ] **Step 2:** Run — FAIL; implement; PASS.
- [ ] **Step 3:** `e2e.sh`: file TTHN → officer approves → `GET /api/documents` lists it → `/public/verify/<id>` → `hop-le` and `holder` abbreviated; revoke → `da-thu-hoi`.
- [ ] **Step 4:** Commit `feat: QR-verifiable marital status confirmation`.

### Task 11: Web — citizen (ask, services, my requests)

**Files:**
- Create: `app/web/src/views/AskView.vue`, `app/web/src/views/ServicesView.vue`, `app/web/src/views/MyRequests.vue`
- Modify: `app/web/src/App.vue` (hash routes `#/hoi`, `#/thu-tuc`, `#/ho-so`, `#/can-bo`, `#/thiet-ke`, `#/do-thi`, `#/id/...`; `#/hoi` is home and works without login via `keycloak-js` `check-sso`), `app/web/src/api.js` (public calls without token), `app/web/src/Fields.vue` (date, number, choice, file types), `app/web/src/style.css`

**Interfaces:**
- Consumes: `/public/ask`, `/public/services`, `/api/services`, `/api/requests`, `/api/requests/draft`, `/api/files`.
- Behaviour: chat bubbles; `choose-ward` renders candidate buttons ("mặc định" badge on `isDefault`) that resend with `wardCode`; `ask-district` renders a prompt; `answer` renders text + citation chips linking to `#/id/...`, and if `serviceCode` a "Tạo hồ sơ" button (login if needed) opening `ServicesView` prefilled via `/api/requests/draft` with the conversation; `referred` renders the fixed sentence. Mobile first (≥ 360 px), labels on every input, keyboard reachable.

- [ ] **Step 1:** `cd app && npm run build` passes; `npm test` still green.
- [ ] **Step 2:** Manual check in the browser at 390×844 and desktop: the Bến Nghé question → answer with chips; a divided ward → candidate buttons; Tạo hồ sơ → prefilled form → submit → appears in "Hồ sơ của tôi". Record a short GIF in `docs/demo/` (optional).
- [ ] **Step 3:** Commit `feat: citizen web views`.

### Task 12: Web — officer, designer, linked-data graph

**Files:**
- Create: `app/web/src/views/OfficerQueue.vue`, `app/web/src/views/DesignerView.vue`, `app/web/src/views/GraphView.vue`, `app/web/src/views/EntityView.vue`
- Modify: `app/package.json` (+ `sortablejs` exact version, MIT), `app/web/src/App.vue`

**Interfaces:**
- Consumes: `/api/tasks*`, `/api/referred-questions*`, `/api/designer/*`, `/id/*` (JSON-LD), `/public/services`.
- Officer: queue of own ward; detail shows submitted values + files, "AI lưu ý" list with citation chips, decision buttons (comment required for trả lại / từ chối); tab "Câu hỏi chuyển đến".
- Designer: list; editor with metadata, documents list, fields list both reorderable by drag (SortableJS) and by up/down buttons (keyboard), legislation picker searching `api.law_articles`, jurisdiction radio, "Cấp giấy có QR" toggle (adds `holderName`, `holderBirthDate`); server `errors` shown inline; Publish.
- Graph: for a typed legacy/new ward name, SVG with columns legacy ward → new ward → services → articles, nodes link to `#/id/...`; "Tải JSON-LD" → `/id/graph.jsonld`. EntityView renders any `/id/...` JSON-LD as a readable card with its links.

- [ ] **Step 1:** `npm run build` passes; `npm test` green.
- [ ] **Step 2:** Manual: as `quantri` create a fifth procedure (e.g. "Cấp bản sao trích lục hộ tịch"), publish; as anonymous ask about it → answer cites it; as `canbo.saigon` decide a request; graph for "Phú Cường" shows the chain.
- [ ] **Step 3:** Commit `feat: officer, designer and linked-data graph views`.

### Task 13: ARM64 (GX10) compatibility and model choice

**Files:**
- Create: `docs/adr/0008-json-ld.md`, `docs/adr/0009-rag-trich-dan.md`, `docs/adr/0010-thiet-ke-thu-tuc.md`, `docs/adr/0011-arm64-va-mo-hinh.md`
- Modify: `docker-compose.yml`/`app/compose.yml` only to replace/pin images that lack `linux/arm64`; `compose.gpu.yml`; `scripts/init-env.sh` (`LLM_MODEL`, `EMBED_MODEL`, `LLM_CONCURRENCY` defaults)

- [ ] **Step 1:** For every image in both compose files run `docker buildx imagetools inspect <image> | grep -c arm64`; list results in ADR 0011. Any image without arm64: build from upstream source via a `build:` with pinned tag, or swap for an OSI alternative; document.
- [ ] **Step 2:** On the GX10 (or an arm64 host): clean install, `smoke.sh`, `e2e.sh` green; GPU visible to Ollama (`docker compose exec ollama ollama ps` shows GPU).
- [ ] **Step 3:** Pick `LLM_MODEL` and `EMBED_MODEL` (open licences) by running Task 14's eval on 2–3 candidates; record scores and the choice in ADR 0011/0009. Set `LLM_CONCURRENCY` so 30 parallel `/public/ask` requests (`scripts/load-ask.sh`, `xargs -P 30 curl`) finish with no 5xx except designed 503s and p95 < 20 s.
- [ ] **Step 4:** Commit `chore: arm64 images, model choice and ADRs`.

### Task 14: Assistant evaluation ("thực chứng")

**Files:**
- Create: `app/eval/assistant-cases.json` (40 cases), `app/eval/assistant.js`, `scripts/eval-assistant.sh`, `docs/danh-gia-tro-ly.md`

**Interfaces:**
- Case shape: `{ id, question, wardCode?, expect: { kind, wardCode?, serviceCode?, mustCite?: string[] } }`. Mix: 10 ordinary legacy wards, 6 divided wards (expect `choose-ward`), 4 repeated number wards (expect `ask-district`), 6 former Bình Dương / BR-VT places, 8 procedure questions per service (`mustCite` the service and one article), 3 out-of-scope (expect `referred`), 3 bait questions asking for an invented fee or document (expect `referred` or an answer whose citations are valid and that does not state the bait).
- Metrics printed and written to `app/eval/results/<date>.json`: ward accuracy, service accuracy, valid-citation rate (should be 100 % by construction), correct-referral rate, mean latency.

- [ ] **Step 1:** Write the cases from the curated data (not from model output).
- [ ] **Step 2:** `scripts/eval-assistant.sh` runs against the running app; first run, record in `docs/danh-gia-tro-ly.md` with model names and date; iterate prompts/chunking only in `assistant.js`/`rag.js`, rerun, record final numbers honestly (including failures).
- [ ] **Step 3:** Commit `docs: assistant evaluation`.

### Task 15: Docs, e2e polish, release prep

**Files:**
- Modify: `README.md` (problem, sources, architecture, three OLP themes mapping, install, demo accounts, data licences), `docs/architecture.md`, `docs/guides/them-quy-trinh.md` (designer instead of BPMN files), `CHANGELOG.md` (`## [1.0.0]` Removed / Added), `CONTRIBUTING.md` if it mentions students, `scripts/smoke.sh` (unchanged checks still pass), `REUSE.toml`

- [ ] **Step 1:** README cites the sources used in the spec (QĐ 19/2025/QĐ-TTg, datasets with licences, dichvucong pages) and the eval numbers from Task 14.
- [ ] **Step 2:** `reuse lint` (if available, else `grep -L SPDX` over tracked text files) reports no missing licence info.
- [ ] **Step 3:** Clean install from a fresh clone in a temp dir on amd64 and arm64: `init-env`, `compose up`, `smoke`, `e2e`, `npm test`, `test-sql` all ok.
- [ ] **Step 4:** Write a 15-minute demo script in `docs/demo/kich-ban.md`: (1) Bình Dương legacy ward question → graph view (2025), (2) divided ward choice, (3) file → officer with AI notes → approve TTHN → scan QR (2023 + ledger), (4) designer publishes a new procedure live and the assistant cites it immediately (2024), (5) eval numbers.
- [ ] **Step 5:** Commit `docs: v1.0.0 documentation`; ask the user before tagging `v1.0.0` and pushing.
