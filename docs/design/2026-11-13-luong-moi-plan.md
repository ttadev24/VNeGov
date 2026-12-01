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
# Kế hoạch triển khai: luồng mới (trợ lý chuẩn bị hồ sơ và vòng trả lời của Sở)

> **Cho agent thực thi:** BẮT BUỘC dùng superpowers:subagent-driven-development (khuyên dùng) hoặc superpowers:executing-plans để làm từng task. Các bước dùng ô `- [ ]` để đánh dấu.

**Mục tiêu:** chuyển VNeGov từ "nộp và xử lý hồ sơ" sang "trợ lý chuẩn bị hồ sơ có căn cứ + vòng trả lời của Sở trên Flowable + kho tri thức JSON-LD", đúng 13 màn đã chốt.

**Kiến trúc:** giữ Tầng 1 (Keycloak, APISIX, PostgreSQL+pgvector+PostgREST, Flowable, SeaweedFS, OpenBao) và BFF Fastify làm toàn bộ nghiệp vụ. Xoá luồng cũ trước (đợt 0), rồi xây theo đợt trên cùng một nhánh. Nghiệp vụ mới là các module thuần (dễ test bằng giả lập `gw`, `chat`) cộng route mỏng; dữ liệu mới ở các migration `app/sql/014..022`; OCR là một dịch vụ Python riêng như `voice/`.

**Công nghệ:** Node 22 + Fastify 5, Next.js 16 (static export) + React 19, PostgreSQL 16 + pgvector, Flowable REST qua APISIX, Ollama (qwen3), Python stdlib `http.server` cho dịch vụ OCR, `node:test`.

**Spec:** `docs/design/2026-11-13-luong-moi-design.md` (gọi tắt "spec"). Bộ màn đã chốt: `.superpowers/brainstorm/104678-1794540622/content/screens-v1.html` (màn 1 đến 13). Bản đồ khảo sát code (tên hàm, chỗ gọi, danh sách xoá): `/tmp/claude-1000/-home-tta-tta-projects-VNeGov/b5f22122-1273-4753-98b7-833547070665/scratchpad/khao-sat-luong-moi.md`. Kế hoạch tham chiếu theo **tên hàm và tệp**, không theo số dòng.

## Ràng buộc chung

- Mọi tệp nguồn mới bắt đầu bằng header Apache-2.0 đầy đủ trong `CLAUDE.md` mục 2, theo cú pháp chú thích của tệp; không có chú thích mô tả tệp sau header. JSON/CSV khai trong `REUSE.toml`. Không viết chuỗi thẻ SPDX nguyên văn ngoài header.
- Commit: tác giả `ttadev24 <tta24.dev@gmail.com>`, định dạng `<type>: <description>` tiếng Anh, không `Co-authored-by`, không dấu vết AI. Nhánh `feat/luong-moi` tạo từ `main`.
- **Test chỉ chạy một lần ở Task 30** (yêu cầu của người dùng). Các task vẫn viết test cùng code; bước "chạy" ghi trong task chỉ là lệnh để Task 30 chạy, không chạy giữa chừng. Ngoại lệ: đánh giá OCR (Task 11) và đánh giá mô hình (Task 27) chạy đúng chỗ của chúng vì kết quả quyết định code.
- Cấu hình mới chỉ qua biến môi trường, có mặc định, thêm vào `.env.example`, `app/compose.yml` và bảng cấu hình README trong cùng commit.
- Thêm/bỏ phụ thuộc: sửa `COPYRIGHT.md` và mục "Giấy phép" của README trong cùng commit. Chỉ dùng phụ thuộc đã được duyệt ở bước bàn giao kế hoạch (danh sách ở cuối tài liệu). Phụ thuộc ngoài danh sách: dừng và hỏi.
- Mọi thay đổi người dùng thấy được ghi vào `CHANGELOG.md` mục `[Unreleased]` trong cùng commit.
- Tài liệu viết tiếng Việt; định danh trong code tiếng Anh; chuỗi giao diện tiếng Việt, không em-dash, không emoji, biểu tượng chỉ từ `@phosphor-icons/react`.
- Số liệu pháp lý (lệ phí, thời hạn, giá trị sử dụng, đoạn trích) chỉ lấy từ `app/data/services/*.jsonld` và `app/data/laws/*.json`; không viết số từ trí nhớ.
- Ảnh/PDF người dân tải lên và mọi giá trị đọc từ đó không được ghi xuống DB, SeaweedFS, đĩa hay nhật ký (spec 6.2).
- Bốn mắt: người duyệt khác người soạn, chặn ở DB (CHECK) và ở BFF (409).
- Giao diện theo `DESIGN.md` (viết ở Task 6); chạy bảng kiểm của nó trước khi xong mỗi task giao diện.

## Trọng tâm review

Những đầu vào spec không nói rõ nhưng dễ làm hỏng trải nghiệm nhất; mỗi dòng có test ở task sở hữu:

1. **Tệp tải lên bất thường** (HEIC, 30 MB, PDF 10 trang, tệp không phải ảnh, ảnh trắng không chữ): trả lỗi tiếng Việt rõ ràng (413/415/422), không treo, không lưu gì. Test ở Task 12.
2. **Vòng hỏi lại không thoát** (người dân gõ câu khác thay vì chọn, hoặc đã hỏi lại 2 lần): không hỏi lần thứ 3; trả lời với giả định nêu rõ hoặc trả `no-basis`. Test ở Task 9.
3. **Mã theo dõi/mã phiếu gõ sai dạng** (`hd-4f9k-2m7q`, có dấu cách, chữ O thay số 0): chuẩn hoá theo Crockford; mã không có trả 404 thân thiện; dò mã bị giới hạn tần suất. Test ở Task 13 và 17.
4. **Duyệt trùng hoặc tự duyệt** (bấm Duyệt hai lần, hai Lãnh đạo cùng duyệt, người soạn cũng có vai lãnh đạo): lần hai không tạo mục tri thức thứ hai; tự duyệt bị 409. Test ở Task 20 (BFF) và Task 19 (SQL).
5. **Dịch vụ phụ tắt** (`compose.no-llm.yml`, `compose.no-ocr.yml`, `compose.no-voice.yml`): trang vẫn mở; nút Tải giấy tờ nói rõ "chưa bật đọc giấy tờ"; hỏi đáp trả `no-basis` thay vì lỗi 500. Test ở Task 12 và Task 9.

---

## Đợt 0: dọn và nền móng

### Task 1: Nhánh làm việc và xoá ký, cấp, thu hồi giấy

**Files:**
- Delete (server): `documents.js`, `issuing.js`, `pades.js`, `padesVerify.js`, `pki.js`, `crl.js`, `trust.js`, `docSigning.js`, `testPki.js`, `legalPdf.js`, `routes/documents.js`, `routes/pki.js`, các `*.test.js` tương ứng, `routes/verifyPdf.test.js`, `app/server/fixtures/pki/`.
- Delete (web): `app/web/app/v/`, `components/Documents.js`. Chuyển `Chip` từ `components/SignatureBlock.js` sang `components/ui/Chip.js` (cập nhật import ở `nguon/page.js`, `id/page.js`, `truy-cap-mcp/page.js`) rồi xoá `SignatureBlock.js`.
- Delete (khác): `app/sql/003_ledger.sql`, `app/sql/tests/003_ledger_test.sql`, `scripts/thu-hoi.sh`, `docs/guides/thu-hoi-chung-thu.md`, `docs/guides/thay-goc-tin-cay.md`.
- Modify: `app/server/index.js` (bỏ import/route/khởi tạo PKI, `/v/:id`, `X509Certificate`), `status.js` (bỏ probe `signing`, giữ probe OpenBao kv), `platform.js` (`verifyUser` bỏ `title`), `mcp/tools.py` + `mcp/bff.py` + `mcp/tests/test_tools.py` + `e2e/mcp.spec.mjs` (bỏ công cụ `kiem_chung_giay`; còn 5 công cụ), `platform/openbao/init.hcl` (bỏ transit, `pki-tinh`, AppRole thu hồi, phần gốc tin cậy; giữ `kv/app` và policy đọc nó), `app/compose.yml`, `docker-compose.yml`, `scripts/init-env.sh`, `.env.example` (bỏ biến PKI), `scripts/smoke.sh` (bỏ kiểm `/v`), `REUSE.toml` (bỏ `fixtures/pki`), `app/package.json` (bỏ `asn1js`, `pkijs`), `COPYRIGHT.md`, `CHANGELOG.md`.
- Giữ: `pdf-lib`, `@pdf-lib/fontkit`, font Noto trong `app/Dockerfile` và `ci.yml` (Task 14 dùng cho tờ khai), `qrcode` (Task 13 dùng).

- [ ] **Step 1:** `git switch -c feat/luong-moi main`.
- [ ] **Step 2:** Xoá các tệp trên; với mỗi tệp còn giữ mà import tệp bị xoá, bỏ đúng đoạn đó. Kiểm bằng `grep -rnE "documents\.js|issuing|pades|pki|crl|trust\.js|docSigning|legalPdf|SignatureBlock|verify_document|issue_document|kiem_chung_giay" app mcp e2e scripts platform docker-compose.yml` ra rỗng (trừ CHANGELOG và `docs/design` lịch sử).
- [ ] **Step 3:** `mcp/tests/test_tools.py`: sửa các assertion số công cụ thành 5 và bỏ test `kiem_chung_giay`.
- [ ] **Step 4:** CHANGELOG `[Unreleased]` mục "Đã bỏ": ký số, cấp và thu hồi giấy, trang kiểm chứng `/v`.
- [ ] **Step 5: Commit** `git commit -m "refactor: remove certificate signing, issuing and revocation"`

### Task 2: Xoá nộp hồ sơ, yêu cầu hỗ trợ và tài khoản khách

**Files:**
- Delete (server): `routes/requests.js`, `routes/tasks.js`, `flow.js`, `progress.js`, `deadlines.js`, `workHours.js`, `notes.js`, `guards.js`, `support.js`, `routes/support.js`, `guests.js`, `routes/guest.js` và test tương ứng.
- Delete (web): `app/(main)/ho-so/`, `app/(main)/can-bo/`, `components/StepPath.js`, `DeadlineClock.js`, `SupportBar.js`, `Fields.js`, `components/elderly/{FilingFlow,MineFlow,FieldStep,Listen}.js`, `lib/{flowSim,stepPath,clock,mineSteps,filingSteps,useSpeak,support,guest}.js` và test tương ứng.
- Delete (SQL): `001_app.sql`, `008_support.sql`, `009_guests.sql` và test tương ứng.
- Delete: `scripts/upgrade-guest.sh` sau khi chuyển phần client/profile/kv phục vụ MCP vào `scripts/upgrade-mcp.sh` (bỏ phần nhóm `khach`); sửa `scripts/deploy-prod.sh` và `scripts/e2e-mcp.sh` gọi script mới.
- Modify: `catalog.js` (bỏ `startForm`, `latestDefinition`, `publishedService`, `startableDefinition`, `canStart`; giữ `publishedServices`, `serviceSummary`), `agent.js` (bỏ `draftForm`), `forms.js` (bỏ `toVariables`, `describe`), `routes/workflow.test.js` (bỏ test nộp hồ sơ; giữ `/api/me`, instance, status, areas), `app/sql/004_knowledge.sql` (bỏ `api.referred_questions`, sequence và grant của nó), `index.js`, `Shell.js` (bỏ guest init → `kc.init(initOptions())` thường; bỏ SupportBar, BottomBar giữ tạm), `thu-tuc/page.js` (tạm chỉ còn danh sách từ `publicApi('/services')`; Task 15 viết lại), `hoi-dap/page.js` (bỏ `startFiling`, link `/ho-so`), `elderly/AskFlow.js`, `lib/elderly.js`, `lib/nav.js`, `lib/helpers.js` (`mergeDraft`, `dateInputValue`, `guestPrefill`), `lib/api.js` (`uploadFile`), `portal/Apps.js`, `app/compose.yml` (`WORK_*`, `GUEST_*`, `SUPPORT_*`), `.env.example`, `scripts/smoke.sh` (người dùng thử chuyển sang tài khoản mới ở Task 5; tạm bỏ kiểm `dan.an`, `motcua`), `realm.test.js` (bỏ assertion `khach`), CHANGELOG.
- `assistant.js`: đổi `REFERRAL` thành hằng `NO_BASIS = 'Tôi chưa có căn cứ để trả lời câu này. Bạn có thể gửi câu hỏi cho cán bộ Sở để được trả lời.'`; `ask(...)` bỏ tham số `refer`, khi không đạt trả `{kind:'no-basis', text: NO_BASIS}`. `routes/public.js` bỏ ghi `referred_questions`; MCP vẫn gọi `answerQuestion(req, {speech:false})`.

- [ ] **Step 1:** Xoá và sửa như trên. Kiểm `grep -rnE "requests\.js|routes/tasks|workHours|deadlines|guards\.js|support|guest|khach|referred_questions|REFERRAL|startFiling|/ho-so|/can-bo" app scripts mcp e2e` chỉ còn các chỗ có chủ ý (client `vnegov-guest`, `GUEST_CLIENT_SECRET` cho MCP).
- [ ] **Step 2:** Sửa `assistant.test.js`: mọi assertion `kind:'referred'` thành `kind:'no-basis'` với `text === NO_BASIS`; bỏ test gọi `refer`.
- [ ] **Step 3:** CHANGELOG "Đã bỏ": nộp và xử lý hồ sơ, ba vai ở phường, tài khoản khách, yêu cầu hỗ trợ gọi lại.
- [ ] **Step 4: Commit** `git commit -m "refactor: remove filing, ward roles, guest accounts and support requests"`

### Task 3: Xoá Kho gói, nguồn quốc gia và trang Cập nhật luật

**Files:**
- Create: `app/server/quoteCheck.js` — chuyển nguyên `checkQuotes`, `NO_TARGET`, `rawSpan`, `MIN_QUOTE` từ `lawUpdates.js`; thêm `quoteIn(quote: string, text: string, {minChars = 20} = {}) -> {ok: boolean, span: {start, end} | null}` dùng `rawSpan` không strict nhưng bắt buộc `quote.length >= minChars`.
- Test: `app/server/quoteCheck.test.js` — chuyển test `checkQuotes` từ `lawUpdates.test.js`; thêm `quoteIn` (khớp khi khác khoảng trắng; không khớp khi đổi một chữ; `ok:false` khi quote < 20 ký tự).
- Delete (server): `package.js`, `packageStore.js`, `tar.js`, `kyGoiNgoai.js`, `nationalSource.js`, `releaseRequest.js`, `sources.js`, `procedureVersions.js`, `workers.js`, `routes/packages.js`, `lawUpdates.js`, `lawUpdateJobs.js`, `routes/lawUpdates.js`, và test tương ứng. `layers.js`: giữ các hàm còn được `designer.js`, `routes/designer.js`, `readerChecks.js` dùng sau Task 4; nếu chỉ còn hằng số thì chuyển chúng vào `designer.js` và xoá `layers.js` (khi đó bỏ dependency `yaml`).
- Delete (web): `app/(main)/kho/`, `app/(main)/cap-nhat-luat/`, `lib/lawUpdates.js`.
- Delete (khác): `compose.source.yml`, `compose.instance.yml`, `compose.ngoai.yml`, `scripts/{init-instance,goc-ngoai,ky-goi-ngoai,test-federation}.sh`, `platform/openbao/quoc-gia/`, `docs/guides/nhieu-instance.md`, `platform/keycloak/realm-dong-nai.json`, theme `vnegov-dong-nai`, SQL `006_packages`, `007_package_chain`, `011_package_service`, `012_law_updates` và test tương ứng, `app/data/national/` (sau khi sửa `seed.js` `readData` không đọc thư mục đó).
- Modify: `lawMapping.js` import từ `quoteCheck.js`; `ld.js` bỏ `catalogLd`, `catalogModified`; `status.js` bỏ nguồn liên bang; `routes/public.js` bỏ `store.versionAt` (Task 25 thay bằng `api.service_versions`; tạm thời "Xem như ngày" chỉ áp dụng cho luật); `routes/designer.js` Tra mã chỉ dùng `readSnapshots` của `snapshots.js`; `(main)/page.js` bỏ fetch `/packages/catalog.jsonld`; `next.config.mjs` bỏ rewrite `packages`; `lib/portal.js`, `portal/Apps.js`, `SystemStatus.js`, `lib/nav.js`, `lib/roles.js`, `designer.js` (bỏ `boOnly`), `routes/roles.test.js`, `index.js`, `app/compose.yml`, `.env.example`, `smoke.sh`, `CONTRIBUTING.md` (bỏ dòng test-federation), `COPYRIGHT.md`, CHANGELOG.
- Giữ `lawImpact.js` (viết lại ở Task 26).

- [ ] **Step 1:** Tạo `quoteCheck.js` + test như trên.
- [ ] **Step 2:** Xoá và sửa. Kiểm `grep -rnE "packageStore|package\.js|layers|nationalSource|kyGoiNgoai|releaseRequest|procedureVersions|lawUpdates|catalog\.jsonld|/kho|cap-nhat-luat|versionAt|dong-nai" app scripts platform docker-compose.yml compose*.yml` chỉ còn chỗ có chủ ý.
- [ ] **Step 3: Commit** `git commit -m "refactor: remove package store, national source and law-update release"`

### Task 4: Xoá nhân vật 3D, rút gọn Xưởng, tách xuất bản khỏi gói

**Files:**
- Delete: `components/Character.js`, `lib/characterScene.js`, `lib/character.js` (+test), `public/nhan-vat/`; dependency `three`. Web Xưởng: `thiet-ke/{FlowList,TryRun,CertificateSample,WardMap}.js`, `lib/{flowOps,useFlowCheck,phonePreview,workshopFlow}.js` (+test; chuyển phần footer còn cần vào `workshop.js`), `lib/wardMap.js` (chuyển `listOf` vào `lib/portal.js`). Dependency `sortablejs` nếu không còn ai dùng.
- Modify (server): `designer.js` bỏ `toBpmn`, `processKey`, `formProperty`, `DECISION_NAMES`, `flowTo`, `userTask`, `afterTask`, `xml`, phần triển khai Flowable trong `publish`; `publish(svc, service, actor, {gw, sync})` giờ = `validateService` → upsert `api.services {code, name, jsonld, jurisdiction, status:'xuat-ban', draft:null, process_key:null, updated_by:actor}` → `sync`. `validateService` bỏ kiểm luồng, `x:xacMinh`, giấy chứng nhận (`x:issuesCertificate`, `HOLDER`). `routes/designer.js` bỏ `flow-check`, `certificate-preview`; route publish gọi thẳng `designer.publish(..., {gw, sync: syncChunks})`, trả `{code}`. `routes/readings.js` bỏ kind `flow` (`applyFlow`); `docReader.js` bỏ `PROMPT_A`/`SCHEMA_A`/`userA` nếu chỉ phục vụ flow; `readerChecks.js` bỏ `checkStep` và các hàm chỉ flow dùng, chuyển 3 hằng `RESERVED_STEPS`, `RESERVED_PREFIX`, `xmlChars` nếu còn cần vào chính `readerChecks.js`.
- Modify (dữ liệu): bốn tệp `app/data/services/*.jsonld` bỏ `x:flow`, `x:xacMinh`, `x:issuesCertificate`; thêm `x:steps: [{title, note?}]`. Với 1.004873: `[{"title":"Nộp tờ khai và giấy tờ"},{"title":"Công chức tư pháp - hộ tịch kiểm tra, xác minh"},{"title":"Xác minh nếu cần","note":"thời gian xác minh không tính vào thời hạn"},{"title":"Nhận Giấy xác nhận tình trạng hôn nhân"}]`; ba thủ tục còn lại viết theo `x:processingTimeNote` và căn cứ của chúng. Thêm `x:steps` vào schema kiểm của `validateService` (mảng 1–10 phần tử, `title` 1–120 ký tự).
- Modify (web): `thiet-ke/page.js`, `Workshop.js` (bỏ cột Chạy thử và slot luồng), `WorkshopFooter.js`, `PublishResult.js` (chỉ hiện "Đã xuất bản <mã>"), `FormParts.js`, `Preview.js` (bỏ `StepPath`), `lib/workshop.js` (bỏ `hasFlow`, `withDefaultFlow`, `draftCheckBody`, `certificatePreviewBody`, `budgetLines`, `branchSteps`, `gateState`, `wardsText`, `publishRows`, `signatureShown`), `lib/helpers.js` (`withCertificate`), `hoi-dap/page.js` (bỏ Character), `REUSE.toml`, `COPYRIGHT.md`, CHANGELOG.
- Delete: `app/processes/` cũ và `scripts/deploy-process.sh` (BPMN theo thủ tục).
- Test: sửa `designer.test.js` (publish không gọi `/workflow`; upsert có `process_key: null`), `seed.test.js`, `snapshots.test.js`, `readerChecks.test.js`, `workshop.test.js`, `portal.test.js` theo các hàm còn lại.

- [ ] **Step 1:** Viết test `designer.test.js` → `publish writes the service without touching Flowable`: giả lập `gw` ghi lại các lời gọi; assert không có path bắt đầu `/workflow`, có một `POST /data/services` với `process_key: null`, `status: 'xuat-ban'`.
- [ ] **Step 2:** Sửa code như trên.
- [ ] **Step 3:** Kiểm `grep -rnE "toBpmn|x:flow|xacMinh|issuesCertificate|Character|three|TryRun|FlowList|flowSim" app` chỉ còn CHANGELOG.
- [ ] **Step 4: Commit** `git commit -m "refactor: drop the 3D character and flow editor, publish procedures without packages"`

### Task 5: Hai vai Sở trong Keycloak và quyền ở BFF

**Files:**
- Modify: `platform/keycloak/realm-vnegov.json` — roles chỉ còn `chuyen-vien-so` ("Chuyên viên Sở: soạn trả lời, quy tắc, thủ tục") và `lanh-dao-so` ("Lãnh đạo Sở: duyệt, điều hành, truy cập AI"); bỏ group `khach`, mapper `ward-code`, `chuc-vu`; users chỉ còn `chuyenvien.an` (Phạm Quốc An), `chuyenvien.binh` (Lê Thu Bình) vai `chuyen-vien-so`, `lanhdao.so` (Đặng Hồng Nhung) vai `lanh-dao-so`; mật khẩu `DEMO_USER_PASSWORD` như cũ; giữ mọi client và service account `vnegov-guest`. Theme `tai-khoan-du-lieu.js`: danh sách tài khoản thử mới.
- Modify: `app/server/designer.js` — thay `designerOnly`, `designerAny` bằng guard mới trong `app/server/roles.js` (Create): `export const CV = 'chuyen-vien-so'`, `export const LD = 'lanh-dao-so'`, `export const staffAny` (một trong hai), `export const cvOnly`, `export const ldOnly` — mỗi cái là `async (req) => void` ném `HttpError(403, 'Tài khoản không có quyền này')`. `platform.js` `verifyUser` bỏ `wardCode`; `/api/me` trả `{username, name, roles}`.
- Modify: `web/lib/roles.js` (`CV_ROLE`, `LD_ROLE`, bỏ banner cũ); `mcpAccess.js`/`routes/mcp.js` quyền quản trị MCP = `ldOnly`; `e2e/mcp.spec.mjs` và `scripts/e2e-mcp.sh` dùng `lanhdao.so`; `scripts/smoke.sh` lấy token bằng `chuyenvien.an`; xoá `scripts/upgrade-roles.sh`; `realm.test.js` (assert đúng 2 vai nghiệp vụ, 3 user, không có `ward_code`); `routes/roles.test.js` (bảng route → guard mới).
- Test: `app/server/roles.test.js` — `cvOnly rejects lanh-dao-so`, `ldOnly rejects chuyen-vien-so`, `staffAny accepts both and rejects a token without roles`.

- [ ] **Step 1:** Viết `roles.test.js` như trên.
- [ ] **Step 2:** Tạo `roles.js`, sửa realm và các chỗ dùng.
- [ ] **Step 3: Commit** `git commit -m "feat: replace ward and designer roles with two department roles"`

### Task 6: `DESIGN.md`, nền CSS và hai khung giao diện

**Files:**
- Create: `DESIGN.md` (gốc repo, tiếng Việt). Mục: 1 Định hướng (trust-first, hiện đại, điện thoại trước cho người dân, máy tính trước cho Sở); 2 Chữ (Be Vietnam Pro 400–800, JetBrains Mono; thang 12/13/14/15/17/20/24/34/52); **3 Token** (một khối ```css giữ nguyên nội dung `:root` của `tokens.css` mới, vì `lib/styles.test.js` so khớp khối này); 4 Bố cục (khung, lưới, khoảng 16px mép trên điện thoại); 5 Thành phần (nút, chip, chip trích dẫn, khối trả lời, ô xác nhận trường, khung khoanh vùng, vòng tiến độ, thẻ hàng việc, khối quy tắc, KPI); 6 Trạng thái (tải dạng khung giữ chỗ, rỗng, lỗi, dịch vụ tắt); 7 Truy cập (AA 4.5:1, vùng bấm ≥ 44px, 64px ở chữ lớn, focus ring, đọc to, `prefers-reduced-motion`); 8 Bảng kiểm trước khi xong.
- Modify: `app/web/app/tokens.css` — token theo màn đã chốt: `--bg #f4f5f7`, `--surface #ffffff`, `--surface-2 #f7f8fa`, `--line #e3e6eb`, `--line-2 #d3d8df`, `--ink #121826`, `--ink-2 #364152`, `--ink-3 #5f6b7c`, `--accent #c81e1e`, `--accent-ink #9b1111`, `--accent-soft #fdecec`, `--ok #0f7a55`, `--ok-soft #dff5ec`, `--warn #a65d05`, `--warn-soft #fff3dc`, `--info #3c46c9`, `--info-soft #ecedff`, `--r-sm 10px`, `--r 14px`, `--r-lg 20px`, `--pill 999px`, bóng `--shadow`; bộ tối dưới `@media (prefers-color-scheme: dark)` đúng giá trị trong `screens-v1.html`; giữ tên font token.
- Delete: `app/web/app/legacy.css`. Chuyển các phần còn dùng (đồ thị và thẻ thực thể, `/nguon`, đọc to, đọc tài liệu của Xưởng, Xưởng) sang `app/web/app/screens/{id,nguon,xuong}.css` trong `@layer screens`, dùng token mới. Sửa `layout.js` thứ tự import; sửa `lib/styles.test.js` bỏ các test chỉ về `legacy.css`, giữ test thứ tự layer (bỏ `legacy`), test token khớp `DESIGN.md` §3, test không màu literal mở rộng sang `screens/*.css`.
- Create: `components/shell/PublicShell.js` (thanh trên: thương hiệu, Hỏi đáp, Thủ tục, Theo dõi câu hỏi, Dữ liệu mở (menu: Nguồn, Đồ thị), nút Chữ lớn, nút "Cán bộ Sở" đăng nhập; trên điện thoại: thanh dưới 4 mục), `components/shell/SoShell.js` (rail trái theo màn 8: Hàng việc kèm số đếm, Chờ duyệt (chỉ `lanh-dao-so`), Kho tri thức, Xưởng, Điều hành, Truy cập AI (chỉ `lanh-dao-so`); khối người dùng cuối rail; đăng xuất).
- Modify: `app/(main)/layout.js` dùng `PublicShell`; Create `app/(so)/layout.js` dùng `SoShell` với cổng đăng nhập (`pathGate`); chuyển `app/(main)/thiet-ke/` và `app/(main)/truy-cap-mcp/` vào `app/(so)/` (URL giữ nguyên). `lib/nav.js` viết lại: `PUBLIC_NAV`, `SO_NAV: [{href, label, icon, roles}]`, `visibleSoNav(roles)`, `pathGate(path, roles, signedIn) -> null | {kind:'login'|'role'}`. `Shell.js` còn lo auth (keycloak-js) và chế độ chữ lớn, render `PublicShell` hoặc `SoShell` theo nhóm. Xoá `components/shell/{Sidebar,HeadNav,BottomBar,InstanceTag}.js` nếu khung mới không dùng; `AsOfControl` chuyển vào thanh trên dạng nút nhỏ "Xem như ngày".
- Test: `lib/nav.test.js` viết lại: `visibleSoNav hides Chờ duyệt and Truy cập AI from chuyen-vien-so`, `pathGate asks login for /so/hang-viec when signed out`, `pathGate rejects chuyen-vien-so on /so/duyet`.

- [ ] **Step 1:** Viết `DESIGN.md` và `tokens.css` (khối §3 trùng từng ký tự với `:root` của tokens.css).
- [ ] **Step 2:** Viết test `nav.test.js`; viết `nav.js`, hai shell, nhóm route `(so)`.
- [ ] **Step 3:** Chuyển CSS còn dùng, xoá `legacy.css`, sửa `styles.test.js`.
- [ ] **Step 4:** Chạy bảng kiểm `DESIGN.md` §8 bằng mắt trên `npm run dev` (trang `/`, `/nguon`, `/do-thi`, `/thiet-ke` vẫn đọc được). Đây là kiểm nhìn, không phải test.
- [ ] **Step 5: Commit** `git commit -m "feat: add DESIGN.md, new tokens and the public and department shells"`

---

## Đợt 1: phía người dân

### Task 7: Dữ liệu nền: danh mục loại giấy, quy tắc ban đầu, bảng mới

**Files:**
- Create: `app/data/doc-types.json` — `[{code, name, fields:[{id, label}]}]` cho: `can-cuoc` (Căn cước/CCCD: `holderName` Họ và tên, `id_number` Số định danh, `holderBirthDate` Ngày sinh, `issuedAt` Ngày cấp), `quyet-dinh-ly-hon` (Bản án/Quyết định ly hôn: `issuer` Cơ quan ban hành, `number` Số, `issuedAt` Ngày ban hành, `partyName` Người yêu cầu), `giay-chung-tu` (Giấy chứng tử/Trích lục khai tử: `issuer`, `number`, `issuedAt`, `deceasedName`), `giay-khai-sinh` (`holderName`, `holderBirthDate`, `number`, `issuer`), `giay-chung-nhan-ket-hon` (`husbandName`, `wifeName`, `number`, `issuedAt`), `xac-nhan-cu-tru` (`holderName`, `address`, `issuedAt`), `xac-nhan-hon-nhan-cu` (Giấy xác nhận tình trạng hôn nhân đã cấp: `holderName`, `issuedAt`), `van-ban-uy-quyen` (`principal`, `agent`, `issuedAt`).
- Modify: bốn tệp `app/data/services/*.jsonld` — mỗi phần tử `documentsRequired` thêm `key` (slug, duy nhất trong thủ tục) và `docType` (mã ở trên, hoặc `"to-khai"` cho tờ khai) ; 1.004873: `to-khai`, `can-cuoc`, `xac-nhan-cu-tru`, `xac-nhan-hon-nhan-cu`, `van-ban-uy-quyen`.
- Create: `app/data/rules/1.004873.json` — dạng:
  ```json
  {"service":"1.004873",
   "facts":[
    {"id":"tinh-trang-truoc","question":"Trước đây bạn đã từng kết hôn chưa?","options":[{"value":"chua","label":"Chưa từng"},{"value":"ly-hon","label":"Đã ly hôn"},{"value":"vo-chong-chet","label":"Vợ/chồng đã mất"}]},
    {"id":"cap-lai","question":"Bạn xin cấp lại giấy đã được cấp trước đó?","options":[{"value":"khong","label":"Không, xin lần đầu cho mục đích này"},{"value":"co","label":"Có, xin cấp lại"}]},
    {"id":"uy-quyen","question":"Bạn tự đi nộp hay nhờ người khác?","options":[{"value":"tu-nop","label":"Tự nộp"},{"value":"uy-quyen","label":"Nhờ người khác nộp"}]}],
   "rules":[
    {"id":"ly-hon","when":{"any":[{"fact":"tinh-trang-truoc","in":["ly-hon"]}]},
     "then":[{"op":"add-doc","doc":{"key":"thong-tin-ly-hon","name":"Thông tin Bản án/Quyết định ly hôn (cơ quan, số, ngày ban hành)","docType":"quyet-dinh-ly-hon","required":true}}],
     "basis":{"article":"nd-123-2015/dieu-22","quote":"<trích nguyên văn từ app/data/laws/nd-123-2015.json điều 22 khoản 2>"}},
    {"id":"vo-chong-chet", ... "docType":"giay-chung-tu" ...},
    {"id":"cap-lai", "when":{"any":[{"fact":"cap-lai","in":["co"]}]}, "then":[{"op":"require-doc","key":"xac-nhan-hon-nhan-cu"}], "basis":{...}},
    {"id":"uy-quyen", ... {"op":"require-doc","key":"van-ban-uy-quyen"} ...}]}
  ```
  Đoạn `quote` lấy nguyên văn từ dữ liệu luật (điều 22 khoản 2 cho ly hôn và khai tử; căn cứ cấp lại và uỷ quyền lấy theo chú thích có sẵn trong `documentsRequired` — TT 04/2020 Điều 2 khoản 1 cho uỷ quyền). Dòng `xac-nhan-cu-tru` để nguyên `required:false` và hiện là "có thể cần" kèm điều kiện có sẵn trong `name`. Ba thủ tục còn lại: tạo tệp quy tắc chỉ khi đội tìm được căn cứ nguyên văn trong `app/data/laws`; không thì không tạo (Bảng điều hành sẽ hiện "thiếu quy tắc").
- Create SQL: `app/sql/014_rules.sql` (`api.service_rules(service_code text PRIMARY KEY REFERENCES api.services(code), body jsonb NOT NULL, updated_by text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`), `app/sql/015_checklists.sql` (`api.checklists(code text PRIMARY KEY, service_code text NOT NULL, ward_code text, facts jsonb NOT NULL DEFAULT '{}', confirmed jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now())` và `CHECK (jsonb_typeof(confirmed)='array')`), `app/sql/016_usage_events.sql` (`api.usage_events(id bigserial PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('hoi','tra-loi-ngay','khong-can-cu','hoi-lai','doc-giay','lap-phieu','gui-can-bo')), service_code text, ward_code text, at timestamptz NOT NULL DEFAULT now())` — không có cột nội dung), `app/sql/017_service_versions.sql` (`api.service_versions(code text REFERENCES api.services(code), effective_from date NOT NULL, jsonld jsonb NOT NULL, approved_seq bigint, PRIMARY KEY (code, effective_from))`). Grant theo mẫu `004_knowledge.sql` (role của BFF ghi, `web_anon` không có quyền).
- Create SQL tests: `app/sql/tests/014_rules_test.sql` … `017_service_versions_test.sql` (bảng tồn tại, `web_anon` bị từ chối, `usage_events.kind` lạ bị từ chối, `checklists.confirmed` không phải mảng bị từ chối).
- Modify: `seed.js` — `readData()` đọc thêm `data/rules/*.json` và `data/doc-types.json`; seed upsert `api.service_rules` khi chưa có hoặc `updated_by === 'seed'`; seed ghi một dòng `api.service_versions` cho mỗi thủ tục với `effective_from` = `effectiveFrom` muộn nhất trong các luật mà `legislation` của thủ tục trích (bản thủ tục không thể có hiệu lực trước căn cứ của nó). `REUSE.toml` khai `app/data/doc-types.json`, `app/data/rules/*.json`.
- Test: `seed.test.js` — `seed upserts rules only when absent or seeded`, `seed records one service version per procedure`.

- [ ] **Step 1:** Viết dữ liệu; đối chiếu từng `quote` với `app/data/laws/*.json` bằng `quoteIn` (chạy `node -e` nhỏ in kết quả, không phải bộ test).
- [ ] **Step 2:** Viết SQL + SQL tests.
- [ ] **Step 3:** Viết test seed, sửa `seed.js`.
- [ ] **Step 4: Commit** `git commit -m "feat: add document types, seed preparation rules and the new tables"`

### Task 8: Bộ tính phiếu từ quy tắc

**Files:**
- Create: `app/server/rules.js`, Test: `app/server/rules.test.js`.

**Interfaces:**
- Produces:
  - `evaluateChecklist({service, ruleSet, facts = {}, confirmed = []}) -> Checklist` với `service` là JSON-LD đã xuất bản, `confirmed: [{docType, source}]` (`source` dạng `"anh-1"`).
    `Checklist = {serviceCode, items: [{key, name, docType, required: 'yes'|'maybe', condition?: string, status: 'have'|'missing'|'maybe', source?: string, basis?: {article, quote}}], missingFacts: [factId], fee: {amount, currency, text, exemptNote?}, time: {iso, text}, place: string, validity?: string, citations: [articleId], requiredDone: number, requiredTotal: number}`.
    Quy tắc: bắt đầu từ `documentsRequired` (`required:true` → `yes`, `false` → `maybe` với `condition` = phần chú thích trong `name`); áp các rule có `when` thoả theo `facts`: `add-doc` thêm item `yes`, `require-doc` nâng item `key` lên `yes`, `remove-doc` bỏ item, `note` thêm vào `notes`. Rule có fact chưa biết trong `when` → fact đó vào `missingFacts`, rule chưa áp. Item có `docType` nằm trong `confirmed` → `have` với `source` (tờ khai là `docType:'to-khai'`, trình duyệt gửi `{docType:'to-khai', source:'tai-xuong'}` sau khi người dân tải tờ khai điền sẵn); còn lại `required yes` → `missing`, `maybe` → `maybe`.
    `fee`/`time`/`place`/`validity` lấy từ `offers`, `processingTime` + `x:processingTimeNote`, `x:jurisdiction` (+ tên phường nếu có), `x:certificateValidity` hoặc điều luật trích; không tự viết số.
  - `nextQuestion(ruleSet, facts) -> {id, question, options} | null` — fact đầu tiên (theo thứ tự `facts` trong ruleSet) xuất hiện trong `when` của một rule và chưa có trong `facts`.
  - `validateRuleSet(ruleSet, {service, articles}) -> string[]` — lỗi tiếng Việt: fact không khai, `option` không có, `key` của `require-doc` không có trong `documentsRequired`, `docType` không có trong danh mục, `basis.article` không có trong `articles`, `quoteIn(basis.quote, article.text).ok === false` ("Đoạn trích không khớp nguyên văn điều luật"), hai rule cùng `when` mà một `add-doc` một `remove-doc` cùng `key`.

- [ ] **Step 1: Viết test** (giá trị lấy từ `1.004873.jsonld` và `rules/1.004873.json` thật, đọc bằng `readFileSync`):
  ```js
  test('divorced citizen needs the divorce decision', () => {
    const c = evaluateChecklist({ service, ruleSet, facts: { 'tinh-trang-truoc': 'ly-hon', 'cap-lai': 'khong', 'uy-quyen': 'tu-nop' } })
    assert.ok(c.items.some((i) => i.key === 'thong-tin-ly-hon' && i.required === 'yes' && i.status === 'missing'))
    assert.deepEqual(c.missingFacts, [])
    assert.equal(c.fee.amount, 4000)
  })
  test('unknown fact is reported, rule not applied', ...)            // missingFacts = ['tinh-trang-truoc'], không có thong-tin-ly-hon
  test('confirmed photo ticks the matching item', ...)                // confirmed [{docType:'quyet-dinh-ly-hon', source:'anh-1'}] → status have, source 'anh-1'
  test('residence document stays maybe with its condition', ...)      // key xac-nhan-cu-tru → required maybe, condition chứa 'Cơ sở dữ liệu quốc gia về dân cư'
  test('requiredDone counts only required items', ...)
  test('nextQuestion asks facts in declared order and stops when all known', ...)
  test('validateRuleSet rejects a paraphrased quote', ...)            // đổi một chữ trong quote → lỗi 'Đoạn trích không khớp nguyên văn điều luật'
  test('validateRuleSet rejects add and remove of the same key under the same condition', ...)
  test('validateRuleSet accepts the seeded 1.004873 rules', ...)      // [] 
  ```
- [ ] **Step 2:** Viết `rules.js` (thuần, không I/O).
- [ ] **Step 3:** Lệnh cho Task 30: `cd app && node --test server/rules.test.js`.
- [ ] **Step 4: Commit** `git commit -m "feat: compute preparation checklists from approved rules"`

### Task 9: Câu trả lời dạng khối và hỏi lại

**Files:**
- Create: `app/server/blocks.js`, Test: `app/server/blocks.test.js`.
- Modify: `app/server/assistant.js`, `assistant.test.js`, `app/server/routes/public.js`, `routes/public.test.js` (tạo nếu chưa có).

**Interfaces:**
- Consumes: `evaluateChecklist`, `nextQuestion` (Task 8); `citationId`, `validateCitations`, `grounded` (giữ nguyên).
- Produces:
  - `ANSWER_TOOL(ids, serviceCodes)` thêm thuộc tính `blocks: {type:'array', items:{type:'string', enum:['facts','docs','steps','table']}, description:'Các khối nên hiện kèm câu trả lời'}`.
  - `HOI_LAI_TOOL = {type:'function', function:{name:'hoi_lai', description:'Hỏi lại người dân khi câu hỏi chưa đủ rõ để trả lời', parameters:{type:'object', properties:{question:{type:'string'}, options:{type:'array', minItems:2, maxItems:4, items:{type:'string'}}}, required:['question','options']}}}`.
  - `ask({question, history, wardCode, serviceCode, facts = {}, clarifyRounds = 0}, deps)` (`deps` thêm `rulesFor(code) -> ruleSet | null`) trả thêm các kind: `{kind:'clarify', source:'rule'|'ai', text, options:[{value,label}], fact?: id, serviceCode?}`; kind `answer` thêm `blocks`. Thứ tự:
    1. Địa danh như cũ.
    2. Nếu body có `serviceCode`, `rulesFor(serviceCode)` có và `nextQuestion(ruleSet, facts)` khác null và `clarifyRounds < 2` → trả `clarify` nguồn `rule`, **không gọi LLM**.
    3. Gọi LLM với `[ANSWER_TOOL, HOI_LAI_TOOL]` khi `clarifyRounds < 2`, chỉ `[ANSWER_TOOL]` khi đã 2. Hoàn cảnh đã biết (`facts`, hiển thị bằng nhãn của lựa chọn) được thêm vào system prompt. LLM gọi `hoi_lai` → `clarify` nguồn `ai` (options thành `{value: label, label}`).
    4. Kiểm như cũ; không đạt → `no-basis`.
    5. Câu trả lời đạt và có `serviceCode`: nếu quy tắc của thủ tục đó còn fact chưa biết và `clarifyRounds < 2` → trả `clarify` nguồn `rule` kèm `serviceCode` thay vì câu trả lời (trình duyệt gửi lại cùng câu với `serviceCode`, `facts`, `clarifyRounds + 1`); ngược lại trả `answer` kèm `blocks`.
  - `buildBlocks({answer, service, ruleSet, facts, ward, laws, index}) -> Block[]`:
    `{type:'place', old, now}` khi có `ward` từ phường cũ;
    `{type:'facts', items:[{key:'fee'|'time'|'validity'|'place', label, value, cite?: n}]}` từ `evaluateChecklist`;
    `{type:'docs', items:[{name, required, condition?}]}`;
    `{type:'steps', items:[{title, note?}]}` từ `x:steps`;
    `{type:'table', columns, rows}` chỉ khi `answer.blocks` có `table` và có dữ liệu bảng của máy chủ (phường cũ → mới khi nhiều ứng viên);
    `{type:'basis', items:[{n, id, uri, label, quote}]}` từ citations (quote = đoạn chunk chứa con số, cắt 240 ký tự);
    `{type:'actions', items:[{kind:'checklist'|'upload'|'portal'|'read'|'ask-officer', href?}]}` — `checklist` và `upload` khi có thủ tục, `portal` khi `service['dcterms:source']` có URL Cổng DVC hoặc `x:portalUrl`, `ask-officer` luôn có. Khối `facts`/`docs`/`steps` chỉ thêm khi `answer.blocks` yêu cầu hoặc khi có `serviceCode`.
  - `/public/ask` body thêm `serviceCode?: string` (khớp `^\d\.\d{6}$`), `facts?: {[id: string]: string}` (≤ 10 khoá, giá trị ≤ 60 ký tự) và `clarifyRounds?: 0|1|2`; trả thêm `blocks`; ghi `api.usage_events` (`hoi` mỗi câu; `tra-loi-ngay`/`khong-can-cu`/`hoi-lai` theo kind) qua `gw` không chặn câu trả lời khi ghi lỗi (ghi `log.warn`).
- [ ] **Step 1: Viết test** `blocks.test.js`: `facts block carries 4.000 đ from offers and cites the fee article`, `steps block mirrors x:steps`, `actions always include ask-officer`, `no facts block without a service`. `assistant.test.js`: `rule question comes before the LLM` (giả `chat` ném nếu bị gọi; facts thiếu `tinh-trang-truoc` → `clarify` source `rule`), `third clarify is not offered` (`clarifyRounds: 2` → tools truyền cho `chat` không có `hoi_lai`), `hoi_lai call becomes clarify with 2 to 4 options`, `failed grounding gives no-basis`, `LLM down gives no-basis not a 500` (`chat` ném lỗi mạng). `public.test.js`: `facts with 11 keys is rejected 400`, `usage event write failure does not fail the answer`.
- [ ] **Step 2:** Viết code.
- [ ] **Step 3: Commit** `git commit -m "feat: answer with structured blocks and ask back when facts are missing"`

### Task 10: Dịch vụ OCR

**Files:**
- Create: `ocr/Dockerfile` (base `python:3.12.14-slim-bookworm`; cài `tesseract-ocr` + `tesseract-ocr-vie` bản bookworm ghim phiên bản apt; mô hình PP-OCR ONNX tải lúc build, ghim sha256 trong `ocr/pins/models.sha256` như `voice/tts`), `ocr/requirements.txt` (có `--hash`: `rapidocr==3.10.0`, `onnxruntime==1.31.1`, `pypdfium2==5.15.2`, `pytesseract==0.3.13` và phụ thuộc của chúng), `ocr/server.py` (stdlib `ThreadingHTTPServer`), `ocr/engines.py`, `ocr/tests/test_server.py` (pytest, chạy không cần mô hình bằng engine giả).
- Modify: `app/compose.yml` thêm service `ocr` (`build: ../ocr`, `OCR_ENGINE: ${OCR_ENGINE:-rapid}`, `OCR_THREADS: ${OCR_THREADS:-4}`, `mem_limit: ${OCR_MEM_LIMIT:-2g}`, chỉ mạng Docker); Create `compose.no-ocr.yml` (`profiles: [ocr]` cho `ocr`, `OCR_ENABLED: "false"` cho `app`); `scripts/smoke.sh` kiểm `/public/status` có mục `ocr`; `status.js` thêm probe `ocr` (`GET ${OCR_URL}/health`); README, `COPYRIGHT.md`, `REUSE.toml`, `.env.example`. **Đã thay bởi [ADR 0023](../adr/0023-ocr-khoanh-vung.md): chỉ còn Tesseract, biến `OCR_ENGINE` và `RapidEngine` không còn.**

**Interfaces:**
- Produces (HTTP trong mạng Docker):
  - Nghe ở cổng `OCR_PORT` (mặc định 8000), chỉ trong mạng Docker.
  - `GET /health` → `{"ok": true, "engine": "rapid"|"tesseract"}`.
  - `POST /read` body là tệp (Content-Type `image/jpeg|image/png|image/webp|application/pdf`), query `maxPages` (mặc định 2) → `{"engine", "pages":[{"width","height","lines":[{"text","box":[x,y,w,h],"conf"}]}]}`. PDF: trang có lớp chữ lấy chữ và toạ độ bằng `pypdfium2` (`textpage.get_text_bounded`/các ô ký tự gộp theo dòng); trang không có chữ thì render 200 dpi rồi OCR. Ảnh xoay theo EXIF trước khi OCR. Lỗi: 413 quá `OCR_MAX_BYTES` (mặc định 10 MB), 415 kiểu lạ, 422 không đọc được ảnh.
  - `engines.py`: `class Engine: def read(self, image: PIL.Image) -> list[dict]`; `RapidEngine`, `TesseractEngine` (`image_to_data(lang='vie')` gộp từ thành dòng theo `block_num, par_num, line_num`); chọn bằng `OCR_ENGINE`.
- [ ] **Step 1: Viết test** `ocr/tests/test_server.py`: `test_rejects_unknown_type` (415), `test_rejects_too_large` (413), `test_pdf_with_text_layer_keeps_boxes` (PDF sinh bằng `pypdfium2` hoặc tệp mẫu nhỏ trong `ocr/tests/fixtures/` → dòng có `box` 4 số dương), `test_engine_lines_are_sorted_top_to_bottom` (engine giả).
- [ ] **Step 2:** Viết dịch vụ.
- [ ] **Step 3:** Lệnh cho Task 30: `cd ocr && python -m pytest -q` (trong venv của Task 30), `docker compose build ocr`.
- [ ] **Step 4: Commit** `git commit -m "feat: add the OCR service with line boxes for images and PDFs"`

### Task 11: Giấy mẫu, đánh giá OCR trên GX10, chọn một engine

**Files:**
- Create: `scripts/build-sample-papers.mjs` — dựng 8 giấy mẫu (một cho mỗi `doc-types.json` + biến thể chụp nghiêng) từ HTML bằng Playwright đã có trong `e2e/` (không thêm phụ thuộc), nền giấy, chữ "MẪU" chéo, tên và số giả, không mô phỏng hoa văn bảo an; ghi `app/data/sample-papers/<docType>[-nghieng].png` + `expected.json` (`{file, docType, fields:{id:value}}`). `REUSE.toml` khai các PNG/JSON.
- Create: `scripts/eval-ocr.sh` + `scripts/eval-ocr.mjs` — gọi `POST /read` của dịch vụ OCR cho từng ảnh mẫu, rồi `readPaper` (Task 12) hoặc, nếu chạy trước Task 12, chỉ đo tỉ lệ giá trị kỳ vọng xuất hiện nguyên văn trong một dòng OCR; in bảng `engine | đúng trường % | thời gian trung bình/trang | RAM tối đa`.
- Create: `docs/adr/0023-ocr-khoanh-vung.md` — bối cảnh, hai lựa chọn, số đo trên GX10 (ARM64), quyết định, hệ quả; nêu RapidOCR thay PaddleOCR gốc vì không có wheel ARM64.
- Modify (sau khi chọn): xoá engine thua khỏi `ocr/engines.py`, `ocr/Dockerfile`, `requirements.txt`, `COPYRIGHT.md`, README; đặt mặc định `OCR_ENGINE` trong compose; bỏ biến `OCR_ENGINE` nếu chỉ còn một engine.

- [ ] **Step 1:** Viết hai script, sinh giấy mẫu.
- [ ] **Step 2:** Nhánh chưa được push (chỉ push ở Task 31), nên chép `ocr/`, `app/data/sample-papers/` và hai script sang GX10 bằng `rsync` vào thư mục tạm ngoài `/home/anhdinh/VNeGOV` (`ssh aidt_asus`, lúc không có demo). Build image `ocr` ở đó, chạy `docker run --rm --memory 2g -p 127.0.0.1:18000:8000` cho từng engine, chạy `scripts/eval-ocr.sh` trỏ `OCR_URL=http://127.0.0.1:18000`, lưu bảng kết quả. Không đụng stack prod. Xong thì xoá thư mục tạm và image thử.
- [ ] **Step 3:** Viết ADR với số đo thật; chọn engine có đúng trường cao hơn, nếu chênh < 5 điểm thì chọn engine nhanh hơn.
- [ ] **Step 4:** Xoá engine thua như trên.
- [ ] **Step 5: Commit** `git commit -m "feat: pick the OCR engine from an ARM64 evaluation on sample papers"` (ADR là tệp docs nhưng đi cùng nhánh).

### Task 12: Đọc giấy tờ và khoanh vùng (máy chủ)

**Files:**
- Create: `app/server/ocr.js`, `app/server/paperReader.js`, `app/server/routes/papers.js`, test `ocr.test.js`, `paperReader.test.js`, `routes/papers.test.js`.
- Modify: `index.js` (đăng ký route, parser raw cho `image/*` và `application/pdf` với `bodyLimit` = `PAPER_MAX_BYTES` mặc định 10485760), `platform/apisix/apisix.yaml` nếu đường `/public/*` đi qua gateway có giới hạn body nhỏ hơn (kiểm `client_max_body_size`), `.env.example`, `app/compose.yml` (`OCR_URL` mặc định `http://ocr:8000`, `OCR_ENABLED`, `PAPER_MAX_BYTES`, `PAPER_MAX_PAGES` mặc định 2), README (giới hạn đã biết: Traefik prod phải cho body ≥ 10 MB).

**Interfaces:**
- Consumes: `chat`, `toolArgs` (agent.js), `enqueue` (llmQueue), `doc-types.json`, `evaluateChecklist` không dùng ở đây.
- Produces:
  - `ocr.js`: `readPages(buf: Buffer, type: string, {maxPages, signal}) -> Promise<{pages:[{width,height,lines:[{text, box}]}]}>`; ném `HttpError(503, 'Chưa bật đọc giấy tờ')` khi `OCR_ENABLED==='false'` hoặc dịch vụ không trả lời; chuyển 413/415/422 thành `HttpError` cùng mã với thông điệp tiếng Việt.
  - `paperReader.js`: `numberLines(pages) -> [{id: 'p1-l3', page, n, text, box}]`; `PAPER_TOOL(docTypes, lineIds)` (tool `doc_fields`: `docType` enum mã loại giấy, `fields: [{id, line: enum lineIds, value}]`); `readPaper({pages, docTypes, expected = null, chat}) -> {docType, name, fields:[{id, label, value, lineId, page, box}], dropped: number}` — chỉ giữ trường mà `norm(value)` là chuỗi con của `norm(line.text)` (`norm` = NFC, gộp khoảng trắng, bỏ dấu câu đầu/cuối, không bỏ dấu tiếng Việt); `expected` là danh sách `docType` ưu tiên (từ phiếu đang làm) đưa vào prompt.
  - Route `POST /public/papers/read?thuTuc=<code>&anh=<n>` → `{docType, name, fields, pages:[{width,height}]}`; rate limit 10/phút/IP; mỗi lượt đọc đi qua `enqueue` (chung hàng LLM); ghi `usage_events` kind `doc-giay` với `service_code`; nhật ký chỉ ghi `{docType, fields: count, ms}`; buffer không được giữ sau khi trả (không ghi biến module, không ghi tệp).
- [ ] **Step 1: Viết test**:
  - `paperReader.test.js`: `keeps a field whose value is on its line` (dòng "Số: 125/2024/QĐST-HNGĐ", value "125/2024/QĐST-HNGĐ" → giữ, `box` = box của dòng), `drops a field whose value is not on the cited line` (value đúng nhưng `line` trỏ dòng khác → bỏ, `dropped:1`), `unknown docType from the model is rejected`, `Vietnamese diacritics must match` ("Bình" không khớp "Binh").
  - `routes/papers.test.js` (Trọng tâm review 1 và 5): `rejects 30 MB with 413`, `rejects text/plain with 415`, `rejects a 10-page PDF beyond PAPER_MAX_PAGES with 413 and a Vietnamese message`, `blank image gives 422 'Không đọc được chữ trên ảnh'`, `OCR disabled gives 503 'Chưa bật đọc giấy tờ'`, `nothing is written: the fake gw sees only one POST to /data/usage_events and its body has no field values` (assert JSON body không chứa chuỗi giá trị trường nào).
- [ ] **Step 2:** Viết code.
- [ ] **Step 3: Commit** `git commit -m "feat: read citizens' papers with line-anchored boxes, keeping nothing"`

### Task 13: Phiếu chuẩn bị, mã, QR

**Files:**
- Create: `app/server/codes.js`, `app/server/checklists.js`, `app/server/routes/checklists.js`, tests tương ứng.
- Modify: `index.js` (đăng ký; `setInterval` mỗi giờ gọi `purgeChecklists`; `CHECKLIST_TTL_DAYS` mặc định 30), compose/env/README.

**Interfaces:**
- Produces:
  - `codes.js`: `newCode(prefix: 'PCB'|'HD', groups: number[]) -> string` dùng `crypto.randomBytes` và bảng Crockford base32 (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`); `PCB` dùng `[4,2]` → `PCB-7K2Q-9M`, `HD` dùng `[4,4]` → `HD-4F9K-2M7Q`. `normalizeCode(input: string) -> string | null` (bỏ khoảng trắng, chữ hoa, `O→0`, `I/L→1`, chèn lại gạch; sai dạng → `null`).
  - `checklists.js`: `createChecklist({gw, svc, serviceCode, wardCode, facts, confirmed}) -> {code, checklist}` (thử lại tối đa 3 lần khi trùng khoá); `loadChecklist({gw, svc, code}) -> {code, checklist} | null` (tính lại từ thủ tục + quy tắc hiện tại); `purgeChecklists({gw, svc, ttlDays})`. `confirmed` chỉ nhận phần tử `{docType, source}` với `source` khớp `/^(anh-\d{1,2}|tai-xuong)$/`, phần tử có khoá khác bị loại (không cho lọt giá trị cá nhân).
  - Routes: `POST /public/checklists` (body `{serviceCode, wardCode?, facts, confirmed}`, rate limit 20/phút) → `{code, checklist}` và ghi `usage_events` `lap-phieu`; `GET /public/checklists/:code` → 404 `'Không tìm thấy phiếu, có thể đã quá 30 ngày'`; `GET /public/checklists/:code/qr.svg` (qrcode → SVG trỏ `${PUBLIC_URL}/phieu?ma=<code>`); rate limit GET 30/phút.
- [ ] **Step 1: Viết test**: `codes.test.js` `normalizes hd 4f9k 2m7q and O for zero`, `rejects a code of the wrong length`; `checklists.test.js` `stored row has no personal values` (confirmed có thêm `holderName` → bị loại trước khi ghi), `reload recomputes from current rules`, `purge deletes rows older than ttl`; `routes/checklists.test.js` `unknown code gives 404 with the Vietnamese message`, `qr.svg points at /phieu?ma=`.
- [ ] **Step 2:** Viết code.
- [ ] **Step 3: Commit** `git commit -m "feat: save preparation checklists under a code, without personal data"`

### Task 14: Tờ khai điền sẵn và mẫu trống trong SeaweedFS

**Files:**
- Create: `app/server/toKhai.js`, `app/data/forms/1.004873.json`, `app/server/routes/forms.js`, tests.
- Modify: `seed.js` (sau khi seed thủ tục: render mẫu trống mỗi thủ tục và `putFile('mau/<code>.pdf', pdf, 'application/pdf')`; JSON-LD không đổi, route đọc thẳng bằng `getFile`), `designer.publish` (xuất bản lại thì render lại mẫu trống), `REUSE.toml`.

**Interfaces:**
- Produces:
  - `app/data/forms/1.004873.json`: bố cục mẫu tờ khai cấp Giấy xác nhận tình trạng hôn nhân theo TT 04/2020/TT-BTP (tiêu đề quốc hiệu, tên mẫu, các dòng nhãn: kính gửi, họ tên người yêu cầu, ngày sinh, giới tính, dân tộc, quốc tịch, giấy tờ tuỳ thân, nơi cư trú, tình trạng hôn nhân, mục đích sử dụng, cam đoan, nơi ký); mỗi dòng `{label, field?: x:fields id hoặc docType.field}`. Nhãn lấy từ mẫu chính thức; dòng không có trường để trống. **Ghi chú khi làm:** các nhãn giới tính, dân tộc, quốc tịch, nơi cư trú, tình trạng hôn nhân, cam đoan và nơi ký chưa đối chiếu được với TT 04/2020/TT-BTP nên bị bỏ; tờ khai 1.004873 hiện là bản nháp (`app/data/forms/1.004873.json`, `draft`; xem README, mục "Hạn chế đã biết").
  - `toKhai.js`: `renderToKhai({service, layout, values, draft}) -> Promise<Uint8Array>` (pdf-lib + fontkit + font Noto đã có trong image; `draft:true` thêm tiêu đề "Bản nháp, chép sang mẫu chính thức khi nộp"); `genericLayout(service)` sinh từ `x:fields` cho thủ tục không có tệp `forms/<code>.json`.
  - Routes: `POST /public/forms/:code/prefill` body `{values: {[fieldId]: string}}` (≤ 30 khoá, giá trị ≤ 200 ký tự) → `application/pdf` (không lưu, không log giá trị; rate limit 10/phút); `GET /public/forms/:code/blank` → `getFile('mau/<code>.pdf')`.
- [ ] **Step 1: Viết test**: `renders official layout for 1.004873 with the holder name`, `generic layout is marked as draft`, `prefill route rejects 31 keys`, `prefill writes nothing` (gw/putFile giả không bị gọi).
- [ ] **Step 2:** Viết code.
- [ ] **Step 3: Commit** `git commit -m "feat: pre-filled declaration forms and blank templates in object storage"`

### Task 15: Giao diện người dân: trang chủ, hỏi đáp dạng khối, thủ tục

**Files:**
- Create: `components/ask/Composer.js` (ô nhập + `MicButton` + Tải giấy tờ + Chụp), `components/answer/AnswerCard.js`, `components/answer/blocks/{FactsBlock,DocsBlock,StepsBlock,TableBlock,BasisBlock,ChoiceBlock,ActionsBlock,PlacePill}.js`, `lib/blocks.js` (thuần: `citeLabel(n)`, `actionHref(action, ctx)`), `lib/blocks.test.js`, `app/screens/ask.css`, `app/screens/portal.css` (thay `portal.css` cũ).
- Rewrite: `app/(main)/page.js` (màn 1: hero trái ô hỏi lớn; phải là phiếu xem trước dựng từ dữ liệu thật của 1.004873 qua `publicApi('/services/1.004873')`, không gọi tạo phiếu; dải thủ tục hỗ trợ từ `/public/services`), `app/(main)/hoi-dap/page.js` (màn 2: tin nhắn; `clarify` → `ChoiceBlock`, chọn → gửi lại với `facts`/`clarifyRounds+1`; `answer` → `AnswerCard`; `no-basis` → thẻ mời Hỏi cán bộ với câu hỏi điền sẵn; bố cục rộng ≥ 1024px chia cột căn cứ phải), `app/(main)/thu-tuc/page.js` (màn 7: danh sách + chi tiết theo `?ma=`; khung "Dữ liệu mở" hiện lệnh `curl -H 'Accept: application/ld+json' <PUBLIC_URL>/id/service/<mã>`).
- Giữ: `ReadAloud`, `lib/player.js`, `MicButton`, `lib/intent.js` (chat sessionStorage).
- Test: `lib/blocks.test.js` — `actionHref checklist goes to /phieu?thu-tuc=<code>`, `actionHref ask-officer carries the question`, `citeLabel numbers from 1`.

- [ ] **Step 1:** Viết test `lib/blocks.test.js`; viết `lib/blocks.js`.
- [ ] **Step 2:** Viết các thành phần và ba trang theo màn 1, 2, 7 và `DESIGN.md` (đủ trạng thái tải, rỗng, lỗi, LLM tắt).
- [ ] **Step 3:** Bảng kiểm `DESIGN.md` §8 trên `npm run dev` ở 360px và 1280px.
- [ ] **Step 4: Commit** `git commit -m "feat: home, block answers and procedure pages for citizens"`

### Task 16: Giao diện đọc giấy tờ và phiếu chuẩn bị

**Files:**
- Create: `app/(main)/doc-giay/page.js` (màn 3), `components/paper/{PaperViewer,FieldList,ConfirmBar}.js`, `lib/paperSession.js` (thuần, sessionStorage `vnegov.giay`: `addPaper({docType, source, fields})`, `confirmed() -> [{docType, source}]`, `valuesFor(fieldIds) -> {}`, `clear()`), `lib/paperSession.test.js`, `app/(main)/phieu/page.js` (màn 4), `components/checklist/{ProgressRing,ChecklistItems,ChecklistAside}.js`, `app/screens/paper.css`, `app/screens/checklist.css`.
- Behaviour: ảnh hiển thị bằng `URL.createObjectURL` (revoke khi rời trang); khung đỏ vẽ bằng phần tử định vị tuyệt đối theo tỉ lệ `box / page.width`; số khung trùng số trường; xác nhận loại giấy trước (`Đúng`/`Không phải`), sửa từng trường tại chỗ; "Xác nhận, thêm vào phiếu" → `addPaper`, rồi về `/phieu?thu-tuc=<code>`; dòng chú "Ảnh chỉ dùng trong phiên này…". Trang phiếu: không có `ma` → gọi `POST /public/checklists` với `confirmed()` và facts của hội thoại rồi `router.replace('/phieu?ma=<code>')`; có `ma` → `GET`; nút "Tải tờ khai điền sẵn" gọi `POST /public/forms/:code/prefill` với `valuesFor` rồi thêm `{docType:'to-khai', source:'tai-xuong'}` vào `confirmed` và cập nhật phiếu; QR từ `qr.svg`; nút chính "Nộp trên Cổng Dịch vụ công"; dòng "Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp".
- Test: `paperSession.test.js` — `confirmed never includes field values`, `valuesFor maps docType fields to x:fields ids` (`can-cuoc.holderName` → `holderName`), `clear empties the session`.

- [ ] **Step 1:** Viết test + `paperSession.js`.
- [ ] **Step 2:** Viết hai trang theo màn 3, 4.
- [ ] **Step 3:** Bảng kiểm `DESIGN.md`; kiểm thủ công với một giấy mẫu khi stack chạy (Task 30 lặp lại).
- [ ] **Step 4: Commit** `git commit -m "feat: paper reading with boxes and the preparation checklist page"`

### Task 17: Hỏi cán bộ phía người dân (dữ liệu, Flowable, trang theo dõi)

**Files:**
- Create: `app/server/workflow.js`, `app/processes/vong-tra-loi.bpmn20.xml`, `app/processes/duyet-ban-thao.bpmn20.xml`, `app/sql/018_questions.sql`, `app/sql/tests/018_questions_test.sql`, `app/server/questions.js`, `app/server/routes/questions.js` (phần public), `app/(main)/theo-doi/page.js` (màn 5), tests `workflow.test.js` (đổi tên file cũ `routes/workflow.test.js` thành `routes/me.test.js` để tránh trùng nghĩa), `questions.test.js`, `routes/questions.test.js`.
- Modify: `index.js` (lúc khởi động `deployProcesses`, lỗi Flowable → log và thử lại mỗi 30 s, không chặn trang công khai), `status.js` (probe `workflow` lại có nghĩa), `app/Dockerfile` (copy `app/processes`), `REUSE.toml` nếu cần.

**Interfaces:**
- Produces:
  - `workflow.js` (qua `gw(token, '/workflow/...')`): `deployProcesses({gw, token, files: [{name, xml}]}) -> Promise<void>` (tên triển khai `${key}-${sha256(xml).slice(0,16)}`, bỏ qua nếu đã có); `startProcess({gw, token, key, businessKey, variables}) -> {id}`; `findTask({gw, token, processInstanceId, taskKey}) -> {id} | null`; `completeTask({gw, token, id, variables})`; `toVariables(obj) -> [{name, value}]`.
  - BPMN `vong-tra-loi`: start → userTask `phan-loai` (candidateGroups `chuyen-vien-so`) → exclusiveGateway theo biến `action` (`attach`/`merge` → end `da-ket-thuc`; `draft`) → userTask `soan` (`chuyen-vien-so`) → userTask `duyet` (`lanh-dao-so`) → gateway `decision` (`approve` → end; `return` → `soan`). BPMN `duyet-ban-thao`: start → userTask `duyet` (`lanh-dao-so`) → gateway (`approve` → end; `return` → userTask `sua` (`chuyen-vien-so`) → `duyet`).
  - SQL `018_questions.sql`: `api.questions(id uuid PK DEFAULT gen_random_uuid(), code text UNIQUE NOT NULL, question text NOT NULL CHECK (length(question) BETWEEN 5 AND 1000), context jsonb NOT NULL DEFAULT '{}', status text NOT NULL CHECK (status IN ('moi','dang-soan','cho-dan','cho-duyet','da-tra-loi','da-gop')), process_instance_id text, merged_into uuid REFERENCES api.questions(id), drafted_by text, draft jsonb, return_reason text, due_at timestamptz NOT NULL, answered_at timestamptz, knowledge_id text, created_at timestamptz NOT NULL DEFAULT now())`; `api.question_messages(id bigserial PK, question_id uuid REFERENCES api.questions(id) ON DELETE CASCADE, sender text CHECK (sender IN ('so','dan')), body text CHECK (length(body) BETWEEN 1 AND 1000), at timestamptz DEFAULT now())`. Grants như các bảng BFF.
  - `questions.js`: `submitQuestion({gw, token, question, context, now}) -> {code}` (chuẩn hoá context chỉ giữ `serviceCode`, `wardCode`, `facts`, `reason`; `due_at = now + ANSWER_DUE_DAYS` (mặc định 2) ngày lịch; tạo hàng trước, rồi `startProcess(key 'vong-tra-loi', businessKey = id)`, lưu `process_instance_id`; Flowable lỗi → xoá hàng và ném 503); `publicView({gw, code}) -> {code, question, status, dueAt, steps:[{key, done, at?}], messages:[{from, text, at}], answer?: {text, citations, approvedAt, knowledgeId, approverLabel: 'Lãnh đạo Sở Tư pháp'}}` (không trả tên người); `citizenReply({gw, code, text, now})` chỉ khi `status === 'cho-dan'`: thêm message `dan`, `status → 'dang-soan'`, `due_at += thời gian chờ`.
  - Routes public: `POST /public/questions` (rate limit 5/phút), `GET /public/questions/:code` (`normalizeCode`, rate limit 30/phút, 404 `'Không tìm thấy câu hỏi với mã này'`), `POST /public/questions/:code/reply` (rate limit 10/phút); ghi `usage_events` `gui-can-bo`.
  - Trang `/theo-doi`: ô nhập mã khi không có `?ma=`; tiến độ 4 bước; hỏi thêm của Sở + ô trả lời (có micro); câu trả lời có dấu "Đã được Lãnh đạo Sở duyệt", căn cứ, Nghe, Tính hồ sơ; tự làm mới mỗi 30 s khi đang mở (dùng `lib/polling.js`).
- [ ] **Step 1: Viết test**: `workflow.test.js` `deploy skips an existing deployment name`, `start sends businessKey and variables`; `questions.test.js` `submit removes the row when Flowable fails` (gw giả trả 500 cho `/workflow/runtime/process-instances` → có `DELETE /data/questions?id=eq.`), `public view hides staff names`, `reply is refused unless waiting for the citizen` (409), `reply extends the due time by the waiting time`; `routes/questions.test.js` `code with spaces and lowercase finds the question`, `unknown code gives 404 message`; SQL test: status lạ bị từ chối, câu hỏi 2 ký tự bị từ chối.
- [ ] **Step 2:** Viết code và trang.
- [ ] **Step 3: Commit** `git commit -m "feat: citizens send questions to the department and track them by code"`

### Task 18: Chế độ chữ lớn

**Files:**
- Rename/rewrite: `components/ElderlyContext.js` → `components/LargeTextContext.js` (`LargeTextContext`, `useLargeText()`), `lib/elderly.js` → `lib/largeText.js` (`LARGE_KEY = 'vnegov.chu-lon'`, `isLarge()`, `setLarge(on)`, `readLargeParam(search)` nhận `?chu-lon=1|0` và vẫn nhận `?cao-tuoi=` cũ để mã QR đã in không hỏng), `components/elderly/` → `components/large/{Step,LargeAsk,LargeChecklist,LargeTrack}.js` (màn 6: mỗi màn một việc, nút 64px, micro 132px ở giữa, tự đọc to; "Gọi cán bộ hỗ trợ" mở Hỏi cán bộ bằng giọng nói), `lib/askScreen.js` sửa theo kind mới (`clarify`, `no-basis`).
- Modify: `index.js` redirect `/?cao-tuoi` và `/?chu-lon` về `/hoi-dap` giữ query; `Shell.js`.
- Test: `lib/largeText.test.js` (`old cao-tuoi param still turns it on`), `lib/askScreen.test.js` (`clarify maps to the choice screen`, `no-basis maps to the ask-officer screen`).

- [ ] **Step 1:** Viết test; đổi tên và viết lại.
- [ ] **Step 2:** Bảng kiểm `DESIGN.md` mục chữ lớn (vùng bấm 64px, tương phản, đọc to).
- [ ] **Step 3: Commit** `git commit -m "feat: large-text mode for the new citizen flow"`

---

## Đợt 2: vòng trả lời của Sở

### Task 19: Kho tri thức và sổ duyệt chỉ thêm

**Files:**
- Create: `app/sql/019_knowledge.sql`, `app/sql/020_approval_ledger.sql`, tests SQL tương ứng, `app/server/knowledge.js`, `knowledge.test.js`.
- Modify: `app/sql/004_knowledge.sql` (CHECK `source_kind IN ('article','service','area','hoi-dap')`), `rag.js` (`chunkSources` nhận thêm `items`; `retrieve` nhận thêm `itemLaws: Map(itemId → lawSlug[])` và bỏ chunk `hoi-dap` khi có luật trích không `lawInForce(law, today)`), `ld.js` (`knowledgeLd`, `graphLd` thêm items), `routes/id.js` (`ID_LOADERS['hoi-dap']`, `ID_PARAM` `/^KT-\d{4,6}$/`), `routes/public.js` (nạp `itemLaws` cùng `laws`, làm mới 30 s).

**Interfaces:**
- Produces:
  - SQL `019`: `api.knowledge_items(id text PK CHECK (id ~ '^KT-[0-9]{4,6}$'), title text NOT NULL, answer text NOT NULL, citations jsonb NOT NULL, service_code text REFERENCES api.services(code), drafted_by text NOT NULL, approved_by text NOT NULL, approved_at timestamptz NOT NULL, replaced_by text REFERENCES api.knowledge_items(id), CHECK (drafted_by <> approved_by))`; sequence `api.knowledge_seq` và hàm `api.next_knowledge_id() RETURNS text` (`'KT-' || lpad(nextval::text, 4, '0')`).
  - SQL `020`: `api.approval_events(seq bigserial PK, kind text CHECK (kind IN ('tra-loi','quy-tac','thu-tuc','tri-thuc')), ref text NOT NULL, content_hash text NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'), drafted_by text NOT NULL, approved_by text NOT NULL, at timestamptz NOT NULL, prev_hash text NOT NULL, hash text NOT NULL, CHECK (drafted_by <> approved_by))`; `api.forbid_change()` + trigger `append_only` (BEFORE UPDATE OR DELETE) + `append_only_truncate`, đúng mẫu `003_ledger.sql` cũ; `api.approval_event_hash(prev, kind, ref, content_hash, drafted_by, approved_by, at) RETURNS text` (sha256 hex của `concat_ws('|', …)`); `api.append_approval_event(p jsonb) RETURNS bigint` (advisory lock, genesis `repeat('0',64)`); `api.verify_ledger() RETURNS jsonb` → `{ok, events, first_broken_seq}`; `api.approve_answer(p jsonb) RETURNS text` trong một giao dịch: khoá hàng câu hỏi `FOR UPDATE`, nếu `status <> 'cho-duyet'` thì trả `knowledge_id` hiện có (duyệt lần hai idempotent), nếu `drafted_by = p->>'approved_by'` thì `RAISE EXCEPTION USING ERRCODE = 'P0403'`; tạo `knowledge_items`, cập nhật câu hỏi đó và mọi câu `merged_into` nó thành `da-tra-loi` + `knowledge_id`, `append_approval_event(kind 'tra-loi', ref id KT, content_hash = sha256 của JSON-LD do BFF gửi)`.
  - SQL tests (Trọng tâm review 4): `approve twice returns the same KT id and one ledger row`, `self approval raises P0403`, `UPDATE on approval_events is refused`, `verify_ledger detects a tampered hash` (tắt trigger trong test với role superuser như test cũ).
  - `knowledge.js`: `knowledgeLd(item) -> object` (`@type: 'Question'`, `@id: uri('hoi-dap', id)`, `name: title`, `acceptedAnswer: {'@type':'Answer', text, citation: [uri law/service]}`, `dateCreated`, `x:approvedBy: 'Lãnh đạo Sở Tư pháp'`, `isReplacedBy` khi có); `itemText(item) -> string` cho chunk; `contentHash(ld) -> hex` (sha256 của JSON có khoá sắp xếp); `flagItems({items, laws, today, horizonDays = 120}) -> Map(id → {lawSlug, effectiveTo})` cho mục trích luật có `effective_to` trong `horizonDays` tới hoặc đã qua.
- [ ] **Step 1: Viết test**: `knowledge.test.js` `ld is a schema.org Question with citations as /id URIs`, `flags an item citing luat-ho-tich-2014 within 120 days of 2027-02-28`, `content hash ignores key order`; `rag.test.js` `retrieve drops a hoi-dap chunk once its cited law is out of force` (asOf `2027-03-01`, item trích `luat-ho-tich-2014`) và `keeps it the day before`; `id` route test `GET /id/hoi-dap/KT-0001 returns ld+json`.
- [ ] **Step 2:** Viết SQL và code.
- [ ] **Step 3: Commit** `git commit -m "feat: knowledge items as JSON-LD with an append-only approval ledger"`

### Task 20: Hàng việc, soạn, duyệt (máy chủ)

**Files:**
- Modify: `app/server/questions.js` (phần nhân viên), `app/server/routes/questions.js` (route `/api/*`), tests.

**Interfaces:**
- Consumes: `workflow.js` (Task 17), `approve_answer` (Task 19), `ask` + `retrieve` + `validateCitations` + `grounded` (assistant), `cvOnly`/`ldOnly`/`staffAny` (Task 5), `knowledgeLd`, `contentHash`, `syncChunks`.
- Produces (mọi route `/api/...`):
  - `GET /api/questions?status=moi|dang-soan|cho-dan|cho-duyet` (`staffAny`) → `[{id, code, question, status, dueAt, overdue, source:'tro-ly'|'nguoi-dan', similarCount}]`.
  - `GET /api/questions/:id` (`staffAny`) → hàng + messages + `suggestions: {knowledge: [{id, title, score}] (≤3, từ `match_chunks` lọc kind `hoi-dap`), similar: [{id, code, question}] (≤3 câu đang mở có embedding gần, tính tại chỗ)}`.
  - `POST /api/questions/:id/classify` (`cvOnly`) body `{action:'attach', knowledgeId} | {action:'merge', into} | {action:'draft'}`: hoàn thành task `phan-loai` với biến `action`; `attach` → câu hỏi `da-tra-loi` với `knowledge_id` ngay (mục đã duyệt), `merge` → `da-gop` + `merged_into`, `draft` → `dang-soan` + `drafted_by = req.user.username`.
  - `POST /api/questions/:id/draft-ai` (`cvOnly`) → `{text, citations, checks}` dùng cùng `retrieve` + `chat` + kiểm của trợ lý (không có `hoi_lai`); không ghi DB.
  - `PUT /api/questions/:id/draft` (`cvOnly`) body `{title, text, citations, serviceCode?}` → chạy `checks = {citations: boolean, numbers: boolean, inForce: boolean}` (inForce: mọi luật trích `lawInForce` hôm nay) và lưu `draft` + `checks`.
  - `POST /api/questions/:id/ask-citizen` (`cvOnly`) body `{text}` → message `so`, `status 'cho-dan'`.
  - `POST /api/questions/:id/submit` (`cvOnly`) → 422 nếu `checks` có `false` ("Câu trả lời chưa qua máy kiểm"); hoàn thành task `soan`; `status 'cho-duyet'`.
  - `POST /api/questions/:id/approve` (`ldOnly`) → 409 `'Người duyệt phải khác người soạn'` khi `drafted_by === req.user.username` (kiểm ở BFF trước, DB là lớp thứ hai); gọi `rpc/approve_answer` với `{question_id, approved_by, ld, content_hash}`; hoàn thành task `duyet` `decision:'approve'`; `syncChunks` chạy nền; trả `{knowledgeId}`. Gọi lần hai → cùng `knowledgeId`, không hoàn thành task lần nữa.
  - `POST /api/questions/:id/return` (`ldOnly`) body `{reason}` (5–500 ký tự) → hoàn thành `duyet` `decision:'return'`, `status 'dang-soan'`, lưu `return_reason`.
  - `GET /api/approvals` (`ldOnly`) → `{answers: [...cho-duyet], drafts: [...]} ` (drafts từ Task 21).
- [ ] **Step 1: Viết test** (gw giả ghi lời gọi): `classify attach answers at once with the existing item`, `submit with a failed check is 422`, `approve by the drafter is 409 before any DB call`, `approve twice returns the same id and completes the Flowable task once`, `return needs a reason`, `chuyen-vien-so cannot approve (403)`, `lanh-dao-so cannot classify (403)`, `draft-ai never writes`.
- [ ] **Step 2:** Viết code.
- [ ] **Step 3: Commit** `git commit -m "feat: department queue, AI-drafted answers and four-eyes approval"`

### Task 21: Bản thảo chung (`duyet-ban-thao`) và Kho tri thức phía Sở

**Files:**
- Create: `app/sql/021_drafts.sql` (+test), `app/server/drafts.js`, `app/server/routes/drafts.js`, `app/server/routes/knowledge.js`, tests.

**Interfaces:**
- Produces:
  - `api.drafts(id uuid PK DEFAULT gen_random_uuid(), kind text CHECK (kind IN ('quy-tac','thu-tuc','tri-thuc')), ref text NOT NULL, body jsonb NOT NULL, effective_from date, status text CHECK (status IN ('nhap','cho-duyet','tra-ve','da-duyet')), drafted_by text NOT NULL, approved_by text, return_reason text, process_instance_id text, created_at, updated_at, CHECK (approved_by IS NULL OR approved_by <> drafted_by))`.
  - `drafts.js`: `createDraft({gw, kind, ref, body, effectiveFrom, user})`, `updateDraft`, `submitDraft` (chạy kiểm theo kind: `quy-tac` → `validateRuleSet`; `thu-tuc` → `validateService`; `tri-thuc` → kiểm trích dẫn và số như Task 20; lỗi → 422 kèm danh sách; ổn → `startProcess('duyet-ban-thao', businessKey id)`), `approveDraft({gw, id, user, sync})` (bốn mắt 409; áp dụng: `quy-tac` → upsert `service_rules`; `thu-tuc` → `designer.publish` nếu `effective_from <= today` và luôn ghi `service_versions`; `tri-thuc` → tạo mục mới, mục cũ `replaced_by`; mọi kind ghi `append_approval_event`; hoàn thành task), `returnDraft({gw, id, user, reason})`.
  - Routes: `POST /api/drafts`, `PUT /api/drafts/:id`, `POST /api/drafts/:id/submit` (`cvOnly`); `POST /api/drafts/:id/approve|return` (`ldOnly`); `GET /api/drafts?status=` (`staffAny`).
  - `routes/knowledge.js`: `GET /api/knowledge?status=dang-dung|gan-co|da-thay` (`staffAny`; trạng thái `gan-co` tính bằng `flagItems`), `GET /api/knowledge/:id` (kèm JSON-LD), `POST /api/knowledge/:id/revise` (`cvOnly`) → tạo draft `tri-thuc`.
- [ ] **Step 1: Viết test**: `approving a rule draft writes service_rules and one ledger row`, `procedure draft effective tomorrow is versioned but not published`, `revising an item replaces the old one`, `submitting a rule set with a paraphrased quote is 422`, `the drafter cannot approve (409)`.
- [ ] **Step 2:** Viết code.
- [ ] **Step 3: Commit** `git commit -m "feat: one approval path for rules, procedures and knowledge revisions"`

### Task 22: Giao diện Sở: hàng việc, soạn, duyệt, kho tri thức

**Files:**
- Create: `app/(so)/so/hang-viec/page.js` (màn 8 và 9: ba cột Mới / Đang soạn / Chờ duyệt, ngăn phân loại bên phải; `?id=` mở màn soạn với nháp AI, chip kiểm, nguồn tô vàng, Hỏi thêm người dân, Trình Lãnh đạo Sở), `app/(so)/so/duyet/page.js` (màn 10: hộp chung câu trả lời, quy tắc, thủ tục; khung "ba việc sẽ xảy ra"; Duyệt và phát hành; Trả về kèm lý do — hộp thoại bắt buộc lý do), `app/(so)/so/tri-thuc/page.js` (màn 11: danh sách có lọc, chi tiết + JSON-LD + Soạn bản cập nhật), `components/so/{QueueCard,DueChip,CheckChips,SourcePanel,ApproveEffects,ReturnDialog}.js`, `lib/due.js` (thuần: `dueLabel(dueAt, now) -> {text, tone:'ok'|'warn'|'late'}` "Còn 6 giờ", "Quá hạn 1 giờ", "Còn 2 ngày"), `lib/due.test.js`, `app/screens/so.css`.
- Test: `due.test.js` — `6 hours left is warn`, `1 hour late is late`, `2 days is ok`.

- [ ] **Step 1:** Viết test + `lib/due.js`.
- [ ] **Step 2:** Viết ba trang theo màn 8–11; dùng radix `Dialog` cho Trả về.
- [ ] **Step 3:** Bảng kiểm `DESIGN.md` ở 1024px và 1440px.
- [ ] **Step 4: Commit** `git commit -m "feat: department queue, drafting, approval and knowledge screens"`

---

## Đợt 3: quy tắc và điều hành

### Task 23: Xưởng thủ tục và quy tắc

**Files:**
- Modify: `app/(so)/thiet-ke/page.js` + `Workshop.js` → hai tab "Thông tin thủ tục" (giữ cột nguyên liệu: Tra mã, Đọc từ tài liệu kiểu `form`, danh sách giấy tờ có chọn `docType`; cột thủ tục: thông tin chung, nơi nộp, trường tờ khai, danh sách `x:steps` dạng thêm/xoá/sửa, căn cứ) và "Quy tắc tính hồ sơ" (màn 12). "Lưu nháp" như cũ; "Xuất bản" đổi thành "Trình duyệt" (tạo draft `thu-tuc` với ô "Ngày hiệu lực" mặc định hôm nay). Bỏ cột xem trước điện thoại.
- Create: `app/(so)/thiet-ke/RulesTab.js`, `components/so/RuleEditor.js` (khối NẾU/THÌ dạng token chọn từ danh sách sự kiện và giấy tờ; ô căn cứ chọn điều khoản + ô trích, chip "Khớp nguyên văn" gọi kiểm của máy chủ), `components/so/TrySituation.js` (gọi `POST /api/rules/:code/try`), `lib/ruleEdit.js` (thuần: `addCondition`, `removeCondition`, `setThen`, `emptyRule(id)`), `lib/ruleEdit.test.js`.
- Create (server): `routes/rules.js`: `GET /api/rules/:code` (`staffAny`), `POST /api/rules/:code/try` (`staffAny`, body `{facts, ruleSet?}` → `evaluateChecklist` với ruleSet đang soạn hoặc đã duyệt), `POST /api/rules/:code/check` (`staffAny` → `validateRuleSet` errors), `POST /api/rules/:code/suggest` (`cvOnly`, body `{article}` → LLM đề xuất 1–3 rule, mỗi đề xuất qua `validateRuleSet`, đề xuất lỗi bị bỏ); `GET /public/services/:code/facts` (sự kiện để hỏi lại, không lộ rule nội bộ).
- Modify: `routes/readings.js` lưu tệp gốc vào SeaweedFS `nguon/<sha256>.<ext>` bằng `putFile` và ghi `sha256` vào `service_readings` (đã có cột? nếu chưa thêm cột trong `008_service_readings.sql`); hiện "Tệp gốc" tải về bằng `GET /api/readings/:id/source` (`staffAny`).
- Test: `ruleEdit.test.js` (`removeCondition keeps the rule valid shape`), `routes/rules.test.js` (`try uses the draft rule set when given`, `suggest drops proposals that fail the quote check`), `readings` test `source file is stored under its sha256`.

- [ ] **Step 1:** Viết test; viết server rồi web.
- [ ] **Step 2:** Bảng kiểm `DESIGN.md`.
- [ ] **Step 3: Commit** `git commit -m "feat: procedure and rule workshop with live situation tests"`

### Task 24: RAG đi theo liên kết một bước

**Files:**
- Modify: `rag.js`, `rag.test.js`, `routes/public.js`, `scripts/eval-assistant.sh` (+ tệp câu kiểm của nó).

**Interfaces:**
- Produces: `expandLinks(chosen, graph, {today, laws, limit = 8}) -> chunk[]` trong `rag.js` — `graph = {serviceLaws: Map(code → articleId[]), articleServices: Map(articleId → code[]), articleItems: Map(articleId → itemId[]), itemLinks: Map(itemId → {articles, service})}` nạp cùng `laws` (làm mới 30 s); từ mỗi chunk đã chọn đi một bước, lọc `lawInForce`, bỏ trùng, ưu tiên `hoi-dap` rồi `article` rồi `service`, cắt tổng `limit`. `retrieve(..., {graph})` gọi `expandLinks` sau `match_chunks` khi có `graph`. Chunk thêm vào mang `score` = điểm của chunk gốc × 0.9. Giao diện: trích dẫn `hoi-dap` hiện nhãn "theo trả lời của Sở Tư pháp" (`citation()` trong assistant).
- Thêm 6 câu kiểm vào bộ của `eval-assistant.sh`: 3 câu chỉ trả lời đúng khi theo liên kết (điều luật được thủ tục trích nhưng câu hỏi không chứa từ khoá của điều), 3 câu có mục tri thức demo. In tỉ lệ trước/sau trong kết quả.
- [ ] **Step 1: Viết test**: `expands a service to its cited articles`, `drops an expired article reached by a link`, `never exceeds the limit`, `prefers a knowledge item over an article at the same score`.
- [ ] **Step 2:** Viết code.
- [ ] **Step 3: Commit** `git commit -m "feat: follow JSON-LD links one hop during retrieval"`

### Task 25: Phiên bản thủ tục theo ngày hiệu lực

**Files:**
- Modify: `routes/public.js` (thay phần `store.versionAt` cũ bằng `versionAt({gw, code, asOf}) -> {jsonld, effectiveFrom} | null` đọc `api.service_versions` có `effective_from <= asOf` lớn nhất; khi `asOf ≠ hôm nay` thay text thủ tục như trước và trả `serviceVersions: [{code, effectiveFrom}]`), `index.js` (`setInterval` mỗi giờ `promoteDueVersions({gw, today})`: bản có `effective_from <= today` mới hơn bản đang dùng → `designer.publish`), `app/server/versions.js` (Create: `versionAt`, `promoteDueVersions`), `versions.test.js`.
- Test: `versionAt picks the latest version not after asOf`, `promote publishes a version whose day has come and leaves future ones`.
- [ ] **Step 1:** Viết test + code.
- [ ] **Step 2: Commit** `git commit -m "feat: dated procedure versions without packages"`

### Task 26: Bảng điều hành

**Files:**
- Create: `app/sql/022_dashboard.sql` (`api.dashboard_stats(days int) RETURNS jsonb`: câu hỏi theo ngày, tỉ lệ `tra-loi-ngay`/`khong-can-cu`/`gui-can-bo`, câu đang chờ và quá hạn, phiếu đã lập và tỉ lệ có `doc-giay` cùng thủ tục trong ±1 giờ (xấp xỉ, ghi chú trên giao diện), top thủ tục, top phường) + test SQL, `app/server/routes/dashboard.js`, `app/(so)/so/dieu-hanh/page.js` (màn 13), `components/so/{Kpi,LineChart,BarList,LawChangeCard}.js` (SVG tự vẽ bằng phần tử SVG cơ bản theo skill dataviz, không thêm thư viện), `app/screens/dashboard.css`.
- Rewrite: `lawImpact.js` → `lawChangeImpact({laws, crosswalk, services, rules, items, today}) -> [{fromLaw, toLaw, effectiveFrom, daysLeft, services:[code], rules:[code], items:[id], rows:[{code|id, kind, article}]}]` cho mỗi cặp luật cũ có `effectiveTo` và luật mới có `effectiveFrom` trong tương lai, dùng crosswalk khi có. `lawImpact.test.js` viết lại.
- Routes: `GET /api/dashboard?days=7|30` (`staffAny`), `GET /api/dashboard/law-changes` (`staffAny`), `POST /api/ledger/verify` (`ldOnly` → `rpc/verify_ledger`).
- Mỗi số trên trang bấm được: mở danh sách nguồn (câu hỏi, phiếu theo thủ tục, mục tri thức) qua các route đã có.
- Test: `lawImpact.test.js` `Luật Hộ tịch 2026 counts 1.004873 rules and items citing luat-ho-tich-2014` (today `2026-11-13` → `daysLeft` 108), `no change when no future law`; `routes/dashboard.test.js` `verify needs lanh-dao-so`.
- [ ] **Step 1:** Viết test; viết SQL, server, trang.
- [ ] **Step 2:** Bảng kiểm `DESIGN.md` + skill dataviz cho biểu đồ.
- [ ] **Step 3: Commit** `git commit -m "feat: department dashboard with law-change impact and ledger check"`

### Task 27: Đánh giá qwen3:4b và qwen3:8b trên GX10

**Files:**
- Modify: `scripts/eval-assistant.sh` nhận `LLM_MODEL` qua môi trường (nếu chưa), `docs/adr/0006-ollama-qwen3.md` thêm mục "Đánh giá 11/2026" (hoặc ADR mới `0024-chon-mo-hinh.md` nếu quyết định đổi), `app/compose.yml` mặc định `LLM_MODEL` theo kết quả, `ollama-pull` kéo mô hình đã chọn.
- [ ] **Step 1:** Lúc không có demo: mở đường hầm `ssh -N -L 21434:<địa chỉ Ollama trong mạng Docker của GX10>:11434 aidt_asus` (lấy địa chỉ bằng `docker inspect` của container ollama prod); chạy stack nhánh ở máy này với `LLM_URL=http://host.docker.internal:21434/v1` (hoặc địa chỉ host tương đương). Nếu GX10 chưa có `qwen3:8b` thì `docker compose exec ollama ollama pull qwen3:8b` trên GX10 (phụ thuộc đã duyệt). Chạy `eval-assistant.sh` và phần `readPaper` của `eval-ocr.sh` với từng `LLM_MODEL`. Ghi độ đúng, tỉ lệ qua máy kiểm, độ trễ trung vị và p90 (độ trễ có cộng đường mạng, ghi rõ trong ADR).
- [ ] **Step 2:** Đổi mặc định chỉ khi 8B tốt hơn ≥ 5 điểm độ đúng và p90 ≤ 1.5× của 4B; ghi quyết định vào ADR.
- [ ] **Step 3: Commit** `git commit -m "docs: record the 4B versus 8B evaluation"` (kèm thay đổi compose nếu có, khi đó type `feat`).

### Task 28: MCP theo vai mới và dữ liệu demo

**Files:**
- Modify: `mcp/tools.py` (`hoi_tro_ly` trả thêm `blocks` dạng văn bản ngắn; còn 5 công cụ), `mcp/tests/test_tools.py`, `e2e/mcp.spec.mjs` (bước "Bộ chỉ xem" bỏ; bước "người dân bị chặn" đổi thành "chuyen-vien-so bị chặn ở trang Truy cập AI"), `app/(so)/truy-cap-mcp/page.js` (trong SoShell, chỉ `lanh-dao-so`).
- Rewrite: `scripts/seed-demo.py` — chỉ thư viện chuẩn, theo cách script cũ đăng nhập tài khoản thử: tạo 12 câu hỏi qua `POST /public/questions` rồi đưa chúng tới mọi trạng thái bằng API của `chuyenvien.an` và `lanhdao.so` (có quá hạn bằng `due_at` lùi qua SQL, có `cho-dan`), 6 mục tri thức đi qua đúng vòng soạn và duyệt (2 mục trích `luat-ho-tich-2014` để Bảng điều hành có cờ), 1 bản thảo quy tắc chờ duyệt; 30 ngày `usage_events` chèn bằng `scripts/seed-demo.sql` chạy qua `docker compose exec -T postgres psql` (bảng này không có API ghi từ ngoài). Dữ liệu ghi nhãn minh hoạ, không có tên người hỏi.
- [ ] **Step 1:** Sửa MCP và test MCP, viết seed.
- [ ] **Step 2: Commit** `git commit -m "feat: MCP tools and demo data for the new flow"`

---

## Đợt 4: tài liệu, kiểm tra, phát hành

### Task 29: Tài liệu và kịch bản kiểm

**Files:**
- Modify: `README.md` (bài toán mới theo spec mục 1; cài đặt từ nguồn vẫn `./scripts/init-env.sh && docker compose up -d` + `./scripts/smoke.sh`; bảng cấu hình mới: `OCR_*`, `PAPER_*`, `CHECKLIST_TTL_DAYS`, `ANSWER_DUE_DAYS`, `SEED_DEMO`; bỏ biến của phần đã xoá; giới hạn đã biết: OCR trên giấy chụp tối/nghiêng, giới hạn body của proxy, hạn trả lời tính ngày lịch; mục "Giấy phép" đúng phụ thuộc), `docs/architecture.md` (sơ đồ ba mặt, luồng dữ liệu, chỗ Flowable/SeaweedFS/OpenBao làm gì), `CONTRIBUTING.md` (bảng script: `e2e.sh`, `test-sql.sh`, `eval-assistant.sh`, `eval-ocr.sh`, `e2e-mcp.sh`), `COPYRIGHT.md`, `CHANGELOG.md`, `SECURITY.md` (ảnh không lưu, bốn mắt, sổ chỉ thêm), `docs/guides/chuyen-vien-so.md`, `docs/guides/lanh-dao-so.md` (Create), `docs/demo/kich-ban-luong-moi.md` (Create; hai kịch bản spec 13), sửa các chỗ lệch mã ở mục 11 báo cáo hiện trạng nếu còn.
- Create ADR: `0025-luong-moi.md` (bỏ nộp hồ sơ, vì sao), `0026-tra-loi-dang-khoi.md`, `0027-vong-tra-loi-flowable.md`, `0028-tri-thuc-json-ld.md`, `0029-rag-theo-lien-ket.md`. Đổi trạng thái "Đã thay bởi ADR 0025" (một dòng lý do) ở 0013, 0015, 0017, 0019, 0022 và phần luồng của 0010.
- Rewrite: `scripts/e2e.sh` (curl + jq, chạy trên stack có LLM): kịch bản 1 — hỏi "Tôi ở phường Bến Nghé cũ, xin giấy xác nhận tình trạng hôn nhân để kết hôn" → `clarify` nguồn rule → gửi `facts` ly hôn → `answer` có khối `facts` chứa `4.000` → `POST /public/papers/read` với `app/data/sample-papers/quyet-dinh-ly-hon.png` → có trường `number` → `POST /public/checklists` với `confirmed [{docType:'quyet-dinh-ly-hon', source:'anh-1'}]` → item `thong-tin-ly-hon` `status have`, item `to-khai` `status missing` → prefill PDF bắt đầu `%PDF`. Kịch bản 2 — câu không căn cứ → `no-basis` → `POST /public/questions` → `chuyenvien.an` classify draft, draft-ai, PUT draft, submit → `lanhdao.so` approve → `GET /public/questions/:code` `status da-tra-loi` → hỏi lại cùng câu → `answer` trích `hoi-dap:KT-…`. Cuối: vòng kiểm trang 200 với danh sách trang mới (`/ /hoi-dap /thu-tuc /doc-giay /phieu /theo-doi /so/hang-viec /so/duyet /so/tri-thuc /so/dieu-hanh /thiet-ke /truy-cap-mcp /do-thi /nguon /id/area/26740 /id/hoi-dap/KT-0001`) và redirect `/?cao-tuoi=1`.
- Modify: `scripts/smoke.sh` (dịch vụ mới, tài khoản mới), `scripts/test-sql.sh` (danh sách test mới), `scripts/load-ask.sh` nếu dùng body cũ, `scripts/voice-roundtrip.sh` nếu gọi route đã xoá.

- [ ] **Step 1:** Viết tài liệu và script.
- [ ] **Step 2: Commit** tách: `docs: document the new flow` và `test: rewrite end-to-end checks for the new flow`.

### Task 30: Chạy toàn bộ kiểm tra một lần, sửa tới khi xanh, `/gate`

Theo yêu cầu người dùng, đây là lần chạy test duy nhất. Dự trù một vòng sửa thật: chưa test nào chạy trước đó.

- [ ] **Step 1:** `cd app && npm ci && npm run lint && npm test` → kỳ vọng: lint 0 lỗi, mọi test `pass`, 0 `fail`.
- [ ] **Step 2:** `uvx reuse lint` → "Congratulations! Your project is compliant".
- [ ] **Step 3:** `cd ocr && python -m venv .venv && .venv/bin/pip install -r requirements.txt pytest && .venv/bin/python -m pytest -q` (venv nằm ngoài git, có trong `.gitignore`); `cd mcp && …` chạy `pytest` như CI của MCP.
- [ ] **Step 4:** Dựng stack sạch trên máy này (đã được duyệt ở bàn giao): `docker compose down`, xoá các volume dữ liệu của stack dev máy này **trừ volume `ollama`** (liệt kê bằng `docker volume ls` trước, xoá bằng `docker volume rm`), `./scripts/init-env.sh && docker compose up -d --build`, `./scripts/smoke.sh` → "OK".
- [ ] **Step 5:** `./scripts/test-sql.sh` → mọi test SQL qua. `./scripts/e2e.sh` → hai kịch bản qua. `./scripts/e2e-mcp.sh` → qua. `./scripts/eval-assistant.sh` → không thấp hơn số đo trước refactor (ghi số).
- [ ] **Step 6:** Kiểm giao diện thật bằng trình duyệt (chrome-devtools): mở 13 màn ở 360px và 1280px, sáng và tối, so với `screens-v1.html`; tải một giấy mẫu và xem khung đỏ đúng chỗ; chạy hết kịch bản 2 bằng hai tài khoản trong hai cửa sổ. Ghi ảnh chụp vào thư mục scratchpad, không commit.
- [ ] **Step 7:** Kiểm riêng tư: sau khi tải giấy mẫu, `docker compose exec postgres psql … -c "select count(*) from api.checklists where confirmed::text like '%<giá trị mẫu>%'"` = 0; `docker compose logs app | grep -c '<giá trị mẫu>'` = 0; liệt kê bucket SeaweedFS không có tệp mới ngoài `mau/` và `nguon/`.
- [ ] **Step 8:** Lỗi nào thì sửa tận gốc (skill systematic-debugging), commit `fix: …`, chạy lại bước liên quan. Cùng một cách sửa thất bại hai lần → dừng, nghĩ lại; ba cách khác nhau đều hỏng → báo người dùng.
- [ ] **Step 9:** Chạy `/gate` (skill `gate`), áp dụng những gì nó yêu cầu, chạy lại Step 1–2.

### Task 31: Push, PR vào `main`, merge

- [ ] **Step 1:** `git status` sạch; `git log --format='%an <%ae>' main..HEAD | sort -u` chỉ có `ttadev24 <tta24.dev@gmail.com>`; `git log main..HEAD | grep -iE "claude|co-authored|generated with"` rỗng.
- [ ] **Step 2:** `git push -u origin feat/luong-moi`; `gh pr create --base main --title "feat: luồng mới: trợ lý chuẩn bị hồ sơ và vòng trả lời của Sở" --body-file <tệp nội dung PR theo skill pr, tiếng Việt, liệt kê đợt, kiểm tra đã chạy, rủi ro>`.
- [ ] **Step 3:** `gh pr checks --watch` → mọi check xanh; đỏ thì sửa (Task 30 Step 8) và push lại.
- [ ] **Step 4:** `gh pr merge --merge`; `git switch main && git pull --ff-only`.

### Task 32: Chuyển prod sang luồng mới (dựng lại từ đầu)

Người dùng đã chọn dựng lại prod. Merge vào `prod` tự chạy `deploy-prod.sh` trên volume cũ, nên **xoá volume phải xong trước khi merge**.

- [ ] **Step 1:** Sửa `scripts/deploy-prod.sh` trên `main` (PR riêng nhỏ nếu Task 31 đã merge, hoặc gộp vào Task 31): không còn gọi `upgrade-guest.sh`; gọi `upgrade-mcp.sh` như cũ; không tham chiếu compose đã xoá.
- [ ] **Step 2:** Trên GX10 (`ssh aidt_asus`, `cd /home/anhdinh/VNeGOV`): đọc **chỉ dòng** `COMPOSE_FILE` của `.env` (`sed -n 's/^COMPOSE_FILE=//p' .env`); nếu có tên compose đã xoá (`compose.instance.yml`, `compose.source.yml`, `compose.ngoai.yml`) thì báo người dùng và sửa đúng dòng đó (đã được duyệt ở bàn giao). Prod bật OCR nên không thêm `compose.no-ocr.yml`.
- [ ] **Step 3:** Ghi lại tên volume: `docker volume ls --format '{{.Name}}' | grep -E 'pgdata|s3data|openbao|jwks|ollama'`. Báo người dùng danh sách sẽ xoá (mọi volume trừ `ollama`) trước khi chạy.
- [ ] **Step 4:** `docker compose down` (không `-v`), rồi `docker volume rm <project>_pgdata <project>_s3data <project>_openbao <project>_jwks`. Đọc `scripts/init-env.sh` để biết bí mật OpenBao nằm ở đâu trong `.env`; nếu `init-env.sh` không tự khởi tạo lại OpenBao khi volume rỗng thì làm theo đúng nhánh khởi tạo của nó, không tự chế.
- [ ] **Step 5:** `gh pr create --base prod --head main --title "deploy: luồng mới"`; merge `--merge`; `gh run watch` workflow `deploy` → thành công. **Không** chạy `deploy-prod.sh` bằng tay.
- [ ] **Step 6:** `curl -s https://olp.hutech.online:8443/public/status` → mọi dịch vụ `ok` (kể cả `ocr`, `workflow`); mở `/`, `/hoi-dap`, `/so/hang-viec` trên prod; chạy `scripts/seed-demo.py` trỏ prod nếu người dùng muốn dữ liệu demo (hỏi).
- [ ] **Step 7:** Cấp lại quyền MCP bằng tay ở `/truy-cap-mcp` theo `docs/guides` (cần người dùng đăng nhập `lanhdao.so`); báo người dùng phần chưa kiểm được.

---

## Phụ thuộc cần duyệt một lần ở bàn giao

| Thêm/bỏ | Tên và phiên bản | Giấy phép | Dùng cho |
|---|---|---|---|
| Thêm (image) | `python:3.12.14-slim-bookworm` cho `ocr` (đã dùng ở `voice/`) | PSF + Debian | dịch vụ OCR |
| Thêm (pip) | `rapidocr==3.10.0` | Apache-2.0 | engine OCR ứng viên 1 |
| Thêm (mô hình) | PP-OCR ONNX (det + rec latin/vi + cls) ghim sha256 | Apache-2.0 | engine OCR ứng viên 1 |
| Thêm (pip) | `onnxruntime==1.31.1` (đã dùng ở `voice/tts`) | MIT | chạy mô hình OCR |
| Thêm (apt) | `tesseract-ocr` 5.3.0 + `tesseract-ocr-vie` (Debian bookworm) và `pytesseract==0.3.13` | Apache-2.0 | engine OCR ứng viên 2 |
| Thêm (pip) | `pypdfium2==5.15.2` | Apache-2.0 / BSD-3-Clause | đổi PDF thành ảnh, lấy chữ có toạ độ |
| Thêm (pip, test) | `pytest` (bản đang dùng ở `mcp/`) | MIT | test dịch vụ OCR |
| Thêm (mô hình) | `qwen3:8b` qua Ollama, chỉ khi thắng đánh giá | Apache-2.0 | trợ lý |
| Bỏ (npm) | `asn1js`, `pkijs`, `three`, `yaml` (nếu `layers.js` bị xoá), `sortablejs` (nếu không còn dùng) | | phần đã xoá |
| Bỏ | engine OCR thua sau Task 11 | | |

Không thêm thư viện biểu đồ, QR phía web hay thư viện giao diện mới.
