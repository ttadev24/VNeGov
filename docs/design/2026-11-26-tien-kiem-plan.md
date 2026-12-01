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
# Tiền kiểm hồ sơ: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Phiếu chuẩn bị của người dân thành hồ sơ tiền kiểm bốn bước (Hoàn cảnh, Giấy tờ, Tờ khai, Kết quả) có tờ khai AI điền sẵn, ba kết quả, câu hỏi đã che danh tính gửi Sở, kiểm lại phía máy chủ, đề xuất quy tắc từ câu trả lời đã duyệt và tệp PDF mang đi nộp.

**Architecture:** Cách A của thiết kế: mở rộng bảng `api.checklists`, `app/server/checklists.js` và route `/public/checklists`; không có mô-đun song song. Kết luận ba trạng thái là hàm thuần `precheckResult` ở máy chủ, dựng trên `evaluateChecklist`; trình duyệt không tự tính. Bốn lời gọi mô hình nằm trong hai tệp (`precheckAi.js`, `answerSuggest.js`), mỗi lời gọi một công cụ, có đường lui, mô hình được tiêm qua tham số `chat` như `ruleSuggest.js`. Trạng thái bốn bước phía trình duyệt là một reducer thuần trong `app/web/lib/precheck.js`; thành phần `Sheet` của thiết kế trực quan chỉ được import ở một tệp chuyển đổi.

**Tech Stack:** Node 22 ESM, Fastify, PostgREST qua cổng (`gw`), `pdf-lib` và `qrcode` đã có, Next.js client component, CSS thuần theo token `DESIGN.md`, `node:test`, Playwright. Không thêm thư viện.

**Spec:** [2026-11-26-tien-kiem-design.md](2026-11-26-tien-kiem-design.md) (gọi tắt «thiết kế»), chi tiết hoá mục 9 của [2026-11-26-giao-dien-truc-quan-design.md](2026-11-26-giao-dien-truc-quan-design.md) («thiết kế trực quan»). Người làm đọc cả hai trước Task 1.

## Global Constraints

- **Header license:** mọi tệp mới bắt đầu bằng header Apache-2.0 đầy đủ của `CLAUDE.md` mục 2 (`//` cho js/mjs, `--` cho sql, `/* */` cho css, khối `<!-- -->` cho md); code theo ngay sau header. Tệp JSON khai trong `REUSE.toml` (mẫu `**/*.json` đã phủ).
- **Nhánh và PR:** mỗi đợt một nhánh từ `main` mới nhất, tên ghi ở đầu đợt; `gh pr create`, `gh pr merge --merge`, rồi `git checkout main && git pull --ff-only`. Tệp chỉ Markdown đẩy thẳng `main`. Commit `<type>: <mô tả tiếng Anh>`, tác giả `ttadev24` hoặc `toilact`, không `Co-authored-by`, không dấu vết công cụ AI.
- **Kiểm thử:** mỗi task chỉ chạy tệp test của task đó (`cd app && node --test <tệp>`). Trước mỗi PR chạy một lần: `cd app && npm test`, `cd app && npm run lint`, `uvx reuse lint`; có đổi `app/sql/` thì thêm `./scripts/test-sql.sh`; có đổi BFF thì `./scripts/e2e.sh`; có đổi giao diện thì `docker compose up -d --build app` rồi `./scripts/e2e-browser.sh tien-kiem.spec.mjs phieu.spec.mjs chu-lon.spec.mjs`.
- **Mô hình không kết luận:** kết quả chỉ đến từ `precheckResult` (quy tắc đã duyệt và phép kiểm giấy). Lời gọi mô hình chỉ trả đoán, giá trị điền, tên người và đề xuất quy tắc; mỗi thứ qua kiểm của máy chủ rồi qua người xác nhận.
- **Không lưu khi chưa bấm «Lưu hồ sơ, lấy mã»:** luồng tiền kiểm không gọi `POST`/`PATCH /public/checklists` trước nút đó (ngoại lệ duy nhất: «Hỏi cán bộ Sở» tự lưu, màn xem trước nói rõ). Ô AI điền mà người dân chưa xác nhận không có trong thân lưu.
- **Không lưu ảnh và bản đọc thô:** `papers` (bản đọc có giá trị) vẫn chỉ dùng trong bộ nhớ của một lời gọi. Giá trị duy nhất được ghi là `form` (ô tờ khai người dân đã xác nhận), `others`, `unknown_papers`, cùng TTL `CHECKLIST_TTL_DAYS` và `purgeChecklists`.
- **Cán bộ không thấy danh tính:** bản ghi câu hỏi và mọi phản hồi `/api/questions*` không chứa giá trị tờ khai, giá trị giấy, mã `PCB-…` hay địa chỉ email. Chữ người dân gõ luôn qua `redact()` ở máy chủ trước khi ghi, bất kể trình duyệt đã che hay chưa.
- **Chữ gửi mô hình ngoài máy** đi qua `chat` của `agent.js` (đã `redact` khi dùng Claude). Đề xuất quy tắc dùng `localChat` như `POST /api/rules/:code/suggest`.
- **Giao diện:** theo `DESIGN.md` (sửa ở Task 1 trước code); token, Be Vietnam Pro, icon chỉ từ `@phosphor-icons/react`, không emoji, không gradient; chuyển động chỉ `transform`, `opacity`, `clip-path` và tắt dưới `prefers-reduced-motion: reduce`; nút tối thiểu 44px; một nút chính mỗi màn. Tên hành động duy nhất: «Chuẩn bị hồ sơ».
- **Con dấu kiểm** không bao giờ dùng `--accent` hay chữ «ĐÃ DUYỆT». PDF không có con dấu, quốc huy, quốc hiệu.
- **Ranh giới:** `web/` không import `server/`. Logic thuần ở `app/web/lib/` có test `node:test` cạnh tệp.
- **Danh mục giấy:** không thêm loại «trích lục ghi chú ly hôn» vào `app/data/doc-types.json` (thiết kế mục 9).
- **CHANGELOG:** commit có thay đổi người dùng thấy ghi `CHANGELOG.md` mục `[Unreleased]` trong cùng commit.
- **Không commit** `.env`, dữ liệu công dân thật, `compose.local.yml`.

## Điều kiện trước và cổng chờ

Ngày 26/11 `main` (3d1b198) **chưa có** đợt V0 đến V5 của thiết kế trực quan: không có `app/web/components/paper/Sheet.js`, không có `.mark-ai`, `.mark-kept`, `.seal` (con dấu), `DESIGN.md` chưa có mục «Bút dạ, bút mực, con dấu» và «Tờ giấy». Kế hoạch xếp việc để phần không phụ thuộc làm được ngay:

| Task | Chờ | Lệnh kiểm cổng |
|---|---|---|
| 1 (phần `DESIGN.md`) | V0 | `rg -n "Tờ giấy\|Sheet" DESIGN.md` có kết quả |
| 2 | PR #145 (điều luật ghi chú ly hôn) đã merge | `gh pr view 145 --json state -q .state` in `MERGED` |
| 8, 10, 14 (phần người dân) | V1 và V3 | `test -f app/web/components/paper/Sheet.js && rg -q "mark-ai" app/web/app` |
| 14 (phần Hàng việc) | V5, hoặc nhóm chốt làm trên tệp hiện có | hỏi nhóm |
| 18 | V4 | hỏi nhóm |
| 3, 4, 5, 6, 7, 9, 11, 12, 13, 15, 16 (máy chủ), 17, 19 | không chờ | |

Cổng chưa mở thì dừng ở task đó và báo, không tự dựng `Sheet` hay bộ ký hiệu thay cho V1.

## Quyết định của kế hoạch

Những chỗ thiết kế để lại cho người làm (mục 13) hoặc chưa nói, chốt ở đây để mọi task dùng một cách:

1. **Thủ tục «có gói đã duyệt»** = bản `xuat-ban` có `x:fields` khác rỗng và `service_rules.body.rules` khác rỗng (`precheckReady`). Ô tờ khai của tiền kiểm lấy từ `x:fields`, không từ `app/data/forms/*.json` (tệp đó chỉ là bố cục PDF nháp của lối cũ).
2. **Lối cũ giữ nguyên:** thủ tục chưa sẵn sàng mở danh sách giấy tờ như hôm nay (kể cả việc tạo phiếu lúc mở trang) kèm một dòng giải thích.
3. **«Trường hợp khác»** lưu ở `others` (mã câu hỏi → một câu, 1 đến 200 ký tự), không nằm trong `facts`. Khi tính quy tắc, câu hỏi đó mang giá trị `'khac'` nên không quy tắc nào khớp và câu hỏi không bị hỏi lại.
4. **Giấy máy chưa biết loại** lưu ở `unknown_papers` (`[{ source, name }]`, tối đa 5, tên 1 đến 80 ký tự). `POST /public/papers/read` trả thêm `unknown: true` khi máy không nhận ra loại; giấy đọc ra `giay-to-khac` cũng tính là chưa biết loại.
5. **Giấy hết hạn** thành cảnh báo `kind: 'expired'` chỉ trong luồng tiền kiểm; «sai loại» hiện trên thẻ ở trình duyệt và giấy bắt buộc đó vẫn «Chưa có».
6. **«Tải PDF» và «Gửi email» cần mã** nên chỉ bật sau «Lưu hồ sơ, lấy mã»; trước đó nút tắt kèm dòng «Lưu hồ sơ trước để bản PDF có mã».
7. **Lời người dân trong phiên** = các tin `role: 'user'` không phải lựa chọn trong khoá `chat` của `sessionStorage` (do `web/lib/intent.js` ghi), tối đa 20 câu, mỗi câu cắt 500 ký tự.
8. **Câu trích nguyên văn:** so sau NFC và gộp khoảng trắng, phân biệt hoa thường, tối thiểu 4 ký tự, nằm trọn trong một câu của người dân. Không dùng `quoteIn` (tối thiểu 20 ký tự, không NFC văn bản nguồn).
9. **Che tên người:** công cụ trả các chuỗi tên nguyên văn; máy chủ tự tìm mọi vị trí (bắt đầu, độ dài) rồi thay «[đã ẩn]». Mô hình nhỏ đếm vị trí ký tự không tin được.
10. **Hồ sơ nối câu hỏi một chiều:** `checklists.question_code` giữ mã `HD-…`; bản ghi câu hỏi không giữ mã `PCB-…` (ai có mã đó mở được tờ khai). Địa chỉ email của hồ sơ được chép sang câu hỏi lúc gửi, nên thư «có câu trả lời» đi theo đường `questionSweep` hiện có; mốc «Sở đã trả lời» đọc từ câu hỏi, không lưu thêm.
11. **Lựa chọn hoàn cảnh mới mang nguồn:** lựa chọn giữ từ đề xuất có thêm khoá `from: 'HD-…'`. Lúc kiểm lại, hồ sơ nối với đúng câu hỏi đó (hoặc câu đã gộp vào nó) và đang có `others` ở câu hỏi ấy được chuyển sang lựa chọn mới, không qua mô hình. Hồ sơ khác giữ «Trường hợp khác».
12. **Kiểm lại không gia hạn hồ sơ:** không ghi `updated_at`; chỉ gửi thư khi kết quả đổi.
13. **Thanh bốn bước là thành phần mới** (`StepBar`): thiết kế 5.2 nhắc «thanh tiến độ hiện có», nhưng phiếu hôm nay chỉ có thẻ «Việc tiếp theo» và vòng tiến độ.
14. **Đề xuất từ câu trả lời** ghi cho chuyên viên đã soạn câu trả lời (`drafted_by`), khoá thêm theo nguồn; đường «Gắn mục tri thức có sẵn» không sinh đề xuất.

## Review Focus

- **Ô AI điền chưa xác nhận lúc bấm Lưu:** người dân bấm «Lưu hồ sơ, lấy mã» khi ba ô còn bút dạ. Kỳ vọng: ba ô đó không có trong thân gửi, kết quả tính chúng là ô trống. Test ở Task 6 (`confirmedBody`) và Task 10 (e2e).
- **Mở lại mã cũ:** phiếu lưu trước migration 035, và hồ sơ của thủ tục vừa mất tờ khai đã duyệt. Kỳ vọng: mở được danh sách giấy tờ, không lỗi, không mất dấu tick. Test ở Task 5.
- **Người dân gõ tên, số giấy tờ vào «Trường hợp khác» khi mô hình không chạy, hoặc sửa lại câu sau khi xem trước:** kỳ vọng số và email vẫn bị che ở máy chủ lúc gửi, màn xem trước nhắc tự xoá tên, bản ghi câu hỏi không có giá trị tờ khai. Test ở Task 12 và Task 13.
- **Kiểm lại hai lần cho một hồ sơ** (duyệt gói rồi việc định giờ chạy lại) **và câu hỏi đã bị gộp vào câu khác:** kỳ vọng một thư, hạn giữ không đổi, hồ sơ của câu bị gộp vẫn nhận lựa chọn mới. Test ở Task 15.
- **Câu trích gần đúng:** chữ tổ hợp khác dạng Unicode, câu trích ghép từ hai câu, đoán `khac` không có mô tả, giá trị ngoài lựa chọn. Kỳ vọng: chỉ khác dạng Unicode và khoảng trắng được nhận, còn lại bị bỏ, bước vẫn đi được. Test ở Task 9.

## Cấu trúc tệp

| Tệp | Việc |
|---|---|
| `app/sql/035_precheck.sql`, `036_answer_suggestions.sql` (+ test) | cột mới của hồ sơ; nguồn và lựa chọn của đề xuất |
| `app/server/precheck.js` | thuần: sẵn sàng, ô tờ khai, làm sạch đầu vào, ba kết quả, dòng thời gian |
| `app/server/checklists.js` | lưu, nạp, kiểm không lưu (mở rộng) |
| `app/server/routes/precheck.js` | `/public/precheck/:code/{check,guess,fill,preview}` |
| `app/server/precheckAi.js` | đoán hoàn cảnh, điền tờ khai, che tên |
| `app/server/answerSuggest.js` | đề xuất quy tắc từ câu trả lời |
| `app/server/recheck.js` | kiểm lại và thư báo |
| `app/server/precheckPdf.js` | PDF hai trang |
| `app/web/lib/precheck.js` | reducer bốn bước, thân gửi, dòng của tờ khai |
| `app/web/components/precheck/*`, `app/web/app/screens/precheck.css` | khung và bốn bước |
| `app/eval/precheck.js`, `precheck-cases.json`, `precheckScore.js`, `scripts/eval-precheck.sh` | bộ chấm |
| `e2e/tien-kiem.spec.mjs` | luồng trình duyệt |

---

## T0. Quyết định, giao diện, dữ liệu demo

### Task 1: ADR 0041, ràng buộc sản phẩm, `DESIGN.md` (đẩy thẳng `main`)

**Files:**
- Create: `docs/adr/0041-tien-kiem-ho-so.md`
- Modify: `CONTRIBUTING.md` (mục «Ràng buộc sản phẩm»), `DESIGN.md`

- [ ] **Step 1:** Viết ADR 0041 theo khuôn đề mục của `docs/adr/0040-agent-theo-kich-ban.md`. Nội dung phải có: sửa một phần ADR 0025 (phiếu thành hồ sơ tiền kiểm có tờ khai; vẫn không nhận hồ sơ, không tài khoản người dân); 14 quyết định ở mục «Quyết định của kế hoạch»; ngoại lệ có chủ đích cho ràng buộc «giá trị đọc từ ảnh không ghi xuống cơ sở dữ liệu» (chỉ ô tờ khai người dân đã xác nhận, chỉ khi bấm Lưu, cùng TTL); ba cách A, B, C của thiết kế mục 4 và lý do loại.
- [ ] **Step 2:** Trong `CONTRIBUTING.md` sửa câu ràng buộc thành: ảnh giấy tờ và bản đọc thô không bao giờ được ghi; giá trị duy nhất được ghi là ô tờ khai người dân đã xác nhận trong hồ sơ tiền kiểm họ chủ động lưu (ADR 0041); «phiếu chuẩn bị» trong câu cuối thành «hồ sơ tiền kiểm và phiếu chuẩn bị».
- [ ] **Step 3 (cổng V0):** Sửa `DESIGN.md` (tiếng Anh như cả tệp): đổi «Lập phiếu chuẩn bị» thành «Chuẩn bị hồ sơ» ở mọi dòng (77, 78, 267, 281, 288, 351 đến 355, 487, 488, 510, 512); thêm mục «Pre-check» dưới «5. Components» gồm: Step bar (bốn bước «Hoàn cảnh», «Giấy tờ», «Tờ khai», «Kết quả», bước hiện tại có `aria-current="step"`), Fact step (một câu mỗi màn, lựa chọn AI đoán mang bút dạ kèm câu trích, hai nút «Đúng vậy» và «Chọn lại», lựa chọn «Trường hợp khác» với ô một câu), Paper tile, Form step («Còn N ô», nguồn nhỏ dưới ô: «từ Căn cước», «từ câu hỏi của bạn», «đã sửa»), Check stamp, «Cán bộ Sở sẽ thấy», Keep and carry; sửa mục «Tracking» thành một ô mã nhận `PCB-…` và `HD-…`; thêm mục kiểm vào «8. Checklist before done». **Check stamp:** hình chữ nhật bo `--r-sm`, viền đôi 2px, xoay -4 độ, dòng trên «KIỂM TRƯỚC» (JetBrains Mono, hoa), dòng dưới là kết quả; viền và chữ `--ok`, `--warn` hoặc `--info` theo kết quả; khác con dấu tròn `--accent` «ĐÃ DUYỆT»; dùng chuyển động «Đóng dấu» của danh mục chuyển động.
- [ ] **Step 4:** `uvx reuse lint`. Kỳ vọng: không lỗi.
- [ ] **Step 5:** Commit `docs: record the pre-check decision and its interface` rồi đẩy `main`.

### Task 2: Dữ liệu cho ca demo (`chore/tien-kiem-du-lieu`)

**Files:**
- Modify: `scripts/build-sample-papers.mjs`, `app/data/sample-papers/expected.json`, `app/data/services/1.004873.jsonld` (`x:fields`), `app/data/README.md`
- Create: `app/data/sample-papers/ban-an-ly-hon-nuoc-ngoai.png` (do script sinh)
- Test: `app/server/paperCatalog.test.js`

- [ ] **Step 1 (cổng PR #145):** Sau khi PR #145 merge, `cd app && node --test server/seed.test.js server/lawsInForce.test.js web/lib/evidence.test.js`. Kỳ vọng: PASS.
- [ ] **Step 2: Test thất bại** trong `paperCatalog.test.js`: `no catalogue type names the record of a divorce granted abroad`: không mã nào của `DOC_TYPES` khớp `/ghi-chu-ly-hon/` và không tên nào chứa «ghi chú ly hôn»; `the foreign judgment sample is a generic paper`: `expected.json` có mục `file: 'ban-an-ly-hon-nuoc-ngoai.png'` với `docType: 'giay-to-khac'`.
- [ ] **Step 3:** Thêm một giấy vào `build-sample-papers.mjs` theo đúng dạng mục `giay-to-khac-bien-lai` (dòng 136): tiêu đề «BẢN ÁN LY HÔN CỦA TÒA ÁN NƯỚC NGOÀI (BẢN DỊCH, MẪU)», tên người, số và ngày hư cấu, có chữ «MẪU». Chạy `node scripts/build-sample-papers.mjs`.
- [ ] **Step 4:** Dựng tờ khai 1.004873 trong Xưởng trên stack của máy theo `docs/demo/kich-ban-xuong.md` (tệp `to-khai-1.004873-xac-nhan-tthn.docx`, TT 04/2024/TT-BTP), rà từng ô, Lãnh đạo duyệt; chép `x:fields` của bản đã phát hành (`GET /id/service/1.004873?format=jsonld`) vào `app/data/services/1.004873.jsonld`. Giữ nguyên id `holderName`, `holderBirthDate`, `id_number` (giá trị từ giấy khớp theo id). Ghi nguồn và ngày đối chiếu vào `app/data/README.md`.
- [ ] **Step 5:** `cd app && node --test server/paperCatalog.test.js server/seed.test.js server/toKhai.test.js server/checklists.test.js`. Kỳ vọng: PASS.
- [ ] **Step 6:** Commit `chore: add the demo data of the pre-check case`; PR, merge.

---

## T1. Hồ sơ không có AI

### Phần máy chủ (`feat/tien-kiem-may-chu`)

### Task 3: Migration 035

**Files:**
- Create: `app/sql/035_precheck.sql`, `app/sql/tests/035_precheck_test.sql`

**Interfaces:**
- Produces: cột mới của `api.checklists`: `form jsonb NOT NULL DEFAULT '{}'` (CHECK là object), `others jsonb NOT NULL DEFAULT '{}'` (CHECK là object), `unknown_papers jsonb NOT NULL DEFAULT '[]'` (CHECK là array), `outcome text` (CHECK `NULL` hoặc một trong `'du'`, `'thieu'`, `'chua-du-can-cu'`), `checked_at timestamptz`, `rechecked_at timestamptz`, `question_code text`, `notify_email text`; chỉ mục `checklists_question_code_idx (question_code)` và `checklists_recheck_idx (service_code, outcome)`.

- [ ] **Step 1: Test thất bại** (khuôn `BEGIN; SET LOCAL ROLE app_service; DO $$ … ASSERT … $$; ROLLBACK;` như `026_checklist_tasks_test.sql`): chèn một dòng chỉ có `code`, `service_code` → `form = '{}'`, `others = '{}'`, `unknown_papers = '[]'`, `outcome IS NULL`; `outcome = 'dat'` → `check_violation`; `form = '[]'` → `check_violation`; `unknown_papers = '{}'` → `check_violation`; `app_user` không `SELECT` được.
- [ ] **Step 2:** `./scripts/test-sql.sh`. Kỳ vọng: FAIL ở tệp 035 (cột chưa có).
- [ ] **Step 3:** Viết migration: `ADD COLUMN IF NOT EXISTS`, ràng buộc dựng lại trong khối `DO $$` như 026, `CREATE INDEX IF NOT EXISTS`, dòng cuối `NOTIFY pgrst, 'reload schema';`.
- [ ] **Step 4:** Chạy lại migration hai lần rồi `./scripts/test-sql.sh`. Kỳ vọng: PASS, lần chạy thứ hai không lỗi.
- [ ] **Step 5:** Commit `feat: add the pre-check columns to stored checklists`.

### Task 4: Lõi thuần của tiền kiểm

**Files:**
- Create: `app/server/precheck.js`, `app/server/precheck.test.js`

**Interfaces:**
- Consumes: `parseDate` (`paperChecks.js`), `HttpError` (`forms.js`).
- Produces:
  - `OTHER = 'khac'`, `OUTCOMES = ['du', 'thieu', 'chua-du-can-cu']`.
  - `precheckFields(service) -> Field[]`, `Field = { id, label, type: 'text'|'date'|'choice', required: boolean, options?: string[] }` từ `service['x:fields']`; kiểu lạ thành `'text'`.
  - `precheckReady(service, ruleSet) -> boolean` (quyết định 1).
  - `cleanOthers(others, ruleSet) -> { [factId]: string }`: chỉ mã câu hỏi đã khai, chuỗi đã cắt khoảng trắng dài 1 đến 200; không phải object hoặc chuỗi dài hơn 200 → `HttpError(400, 'Mô tả trường hợp khác không hợp lệ')`.
  - `cleanForm(form, fields) -> { [fieldId]: string }`: bỏ id không khai và chuỗi rỗng; ô `date` đi qua `parseDate` và lưu dạng `dd/mm/yyyy`; ô `choice` phải thuộc `options`; chuỗi tối đa 200. Giá trị sai → `HttpError(400, 'Ô «<nhãn>» không hợp lệ')`; không phải object → `HttpError(400, 'Tờ khai không hợp lệ')`.
  - `cleanUnknownPapers(list) -> [{ source, name }]`: tối đa 5, `source` khớp `/^anh-\d{1,2}$/`, `name` 1 đến 80 ký tự; sai → `HttpError(400, 'Giấy chưa biết loại không hợp lệ')`.
  - `ruleFacts(facts, others) -> object`: `facts` cộng `[id]: OTHER` cho mỗi id trong `others`.
  - `resultText(result) -> string`: «Đủ điều kiện theo căn cứ hiện có», «Còn thiếu N việc» (N là số `missing`) hoặc «Chưa đủ căn cứ»; dùng cho thư và PDF.
  - `questionsOf(ruleSet, facts, others) -> [{ id, question, options: [{ value, label }], answer: string|null, other: string|null }]`: các câu hỏi có quy tắc dùng tới, theo thứ tự bộ quy tắc; `answer` là giá trị đã chọn, `'khac'`, hoặc `null`.
  - `precheckResult({ checklist, fields, form, others, unknownPapers, ruleSet }) -> { outcome, missing: Todo[], unknown: Unknown[] }`.
    - `Todo = { kind: 'fact'|'paper'|'issue'|'field', step: 1|2|3, key, text, basis? }`: `fact` (bước 1) cho mỗi `checklist.missingFacts`, chữ «Chưa trả lời: <câu hỏi>»; `paper` (bước 2) cho giấy `required: 'yes'` chưa `have` và `docType !== 'to-khai'`, chữ «Chưa có: <title>», `basis` là `item.basis.article`; `issue` (bước 2) cho cảnh báo chưa `seen`, chữ là câu cảnh báo; `field` (bước 3) cho ô bắt buộc chưa có giá trị, chữ «Tờ khai còn trống ô: <nhãn>».
    - `Unknown = { kind: 'other', fact, question, text } | { kind: 'paper', source, name }`.
    - `outcome`: có `unknown` → `'chua-du-can-cu'`; không thì có `missing` → `'thieu'`; không thì `'du'`. `missing` vẫn đầy đủ khi kết quả là `'chua-du-can-cu'`.

- [ ] **Step 1: Test thất bại.** Dùng một thủ tục tối giản trong test: `documentsRequired` gồm `{ key: 'cc', name: 'Căn cước', required: true, docType: 'can-cuoc' }` và `{ key: 'tk', name: 'Tờ khai', required: true, docType: 'to-khai' }`; `x:fields` gồm `holderName` (`text`, bắt buộc, nhãn «Họ tên»), `holderBirthDate` (`date`), `purpose` (`choice`, `['Đăng ký kết hôn', 'Mục đích khác']`); bộ quy tắc một câu hỏi `tinh-trang-truoc` (`chua`, `ly-hon`) và một quy tắc `ly-hon` thêm giấy `qd` («Quyết định ly hôn», `docType: 'quyet-dinh-ly-hon'`). `checklist` lấy từ `evaluateChecklist` thật.
  - `the real 1.004873 is ready, a procedure without fields or without rules is not`.
  - `fields keep their options and an unknown type is text`.
  - `cleanOthers trims, keeps declared questions only and refuses 201 characters`: `{ 'tinh-trang-truoc': '  ly hôn ở Hàn Quốc năm 2019 ', la: 'x' }` → `{ 'tinh-trang-truoc': 'ly hôn ở Hàn Quốc năm 2019' }`.
  - `cleanForm normalises a date, drops an undeclared field and refuses a bad value`: `'14/3/1985'` → `'14/03/1985'`; `holderBirthDate: '32/13/2020'` → 400, câu lỗi chứa nhãn của ô; `purpose: 'Du lịch'` → 400; `{ la: 'x', holderName: '' }` → `{}`.
  - `an answered "khac" is known to the rules and matches none`: `evaluateChecklist` với `ruleFacts({}, { 'tinh-trang-truoc': '…' })` không có `qd` và `missingFacts` rỗng.
  - `everything in hand is "du"`; `a missing required paper is "thieu" and points at step 2` (`missing` bằng đúng `[{ kind: 'paper', step: 2, key: 'cc', text: 'Chưa có: Căn cước' }]`); `an empty required field points at step 3` (`text: 'Tờ khai còn trống ô: Họ tên'`); `an unanswered question points at step 1`; `an unseen warning counts and a seen one does not`; `the declaration row is never a missing paper`.
  - `another case is "chua-du-can-cu" and still lists what is missing`; `a paper of an unknown type is "chua-du-can-cu"`.
  - `questionsOf marks the chosen value, "khac" with its text, and null`; `resultText counts what is left`.
- [ ] **Step 2:** `cd app && node --test server/precheck.test.js`. Kỳ vọng: FAIL (mô-đun chưa có).
- [ ] **Step 3:** Viết `precheck.js` theo các chữ ký trên.
- [ ] **Step 4:** Chạy lại lệnh Step 2. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: work out the three pre-check outcomes from approved rules`.

### Task 5: Lưu, nạp và kiểm không lưu

**Files:**
- Modify: `app/server/checklists.js`, `app/server/sheetState.js`, `app/server/routes/checklists.js`, `app/server/routes/papers.js` (hàm `answer`), `app/server/index.js` (đăng ký route)
- Create: `app/server/routes/precheck.js`, `app/server/routes/precheck.test.js`
- Test: `app/server/checklists.test.js`, `app/server/sheetState.test.js`, `app/server/routes/checklists.test.js`, `app/server/routes/papers.test.js`

**Interfaces:**
- Consumes: mọi hàm của Task 4; `expiredIssues(readings, catalog, now)` (`paperValidity.js`); `publicRules` không dùng (đã có `questionsOf`).
- Produces:
  - `sheetIssues(readings, catalog, { expiredAt } = {})`: khi có `expiredAt` thêm cảnh báo `{ kind: 'expired', fieldId, papers: [docType] }`; `issueText` của `expired`: «<Tên giấy> đã hết hạn.»
  - `Precheck = { ready: true, name, fields, questions, form, others, unknownPapers, result, questionCode: string|null, checkedAt: string|null, recheckedAt: string|null }`; với thủ tục chưa sẵn sàng giá trị là `null`.
  - `checkPrecheck({ gw, svc, serviceCode, wardCode, facts = {}, others = {}, confirmed = [], papers = [], ticked = [], form = {}, unknownPapers = [], catalog = [], now, layoutOf, log }) -> Promise<{ checklist, precheck }>`: không ghi gì; `404` khi không có thủ tục.
  - `checklistRow({ gw, svc, code }) -> Promise<row|undefined>` (dòng thô, mọi cột) và `evaluateRow({ row, loaded, catalog, now, layoutOf, log }) -> Promise<{ checklist, precheck }>` (tính từ một dòng đã nạp, không ghi; `loaded` là `{ service, ruleSet }`): Task 13 và Task 15 dùng.
  - `createChecklist`, `updateChecklist` nhận thêm `others`, `form`, `unknownPapers`, `email` và cùng `loadChecklist` trả thêm khoá `precheck`. Ba khoá mới khi có mặt thì **thay cả** giá trị đã lưu, vắng thì giữ nguyên. Thủ tục sẵn sàng thì ghi `outcome` và `checked_at` mỗi lần lưu, và dùng `expiredAt: now()`. `email` hợp lệ (`validAddress`) và `mailOn(env)` thì ghi `notify_email`; sai → 400 «Địa chỉ email không hợp lệ.»
  - `POST /public/precheck/:code/check` (30 lần mỗi phút, `bodyLimit` 65536, `Cache-Control: no-store`), thân `{ wardCode?, facts, others, confirmed, papers, ticked, form, unknownPapers }`, trả `{ checklist, precheck, speech? }`; khi có `signer`, `speech = { question?, result }` dựng bằng `speechFor` từ câu hỏi chưa trả lời đầu tiên và từ `resultText` (thiết kế mục 10: nghe đọc to).
  - `POST` và `PATCH /public/checklists` nhận thêm `others`, `form`, `unknownPapers`, `email`; phản hồi thêm `precheck`.
  - `POST /public/papers/read`: phản hồi `kind: 'not-paper'` có thêm `unknown: true` khi bản đọc mang cờ `unknown`.

- [ ] **Step 1: Test thất bại.**
  - `checklists.test.js`: `a pre-check save keeps the confirmed form, the other case and the outcome` (dòng trong `db.checklists` có `form.holderName`, `others`, `outcome: 'chua-du-can-cu'`, `checked_at`); `values of a reading reach the row only through the form` (lưu với `papers: readings()` và `form: {}` → chuỗi JSON của dòng không chứa `NAME` hay `ID_NUMBER`); `a row saved before the pre-check opens with an empty form` (dòng thiếu tám cột mới → `precheck.form` là `{}`, `checklist.items` còn nguyên dấu tick); `a saved file whose procedure lost its form opens as the plain list` (`x:fields: []` → `precheck === null`, `checklist` có mặt); `checking writes nothing` (`writes.length === 0`); `an update without the form keeps the stored form, one with the form replaces it`; `an expired paper warns in the pre-check` (căn cước `expiresAt` đã qua, `now` cố định → `result.missing` có một `kind: 'issue'` chứa «đã hết hạn»); `a bad address is refused and none is kept without SMTP`.
  - `sheetState.test.js`: `without a date no paper is called expired`; `the sentence of an expired paper names it`.
  - `routes/precheck.test.js` (khuôn `build(gw, extra)` của `routes/checklists.test.js`): `an unknown procedure is 404`; `a bad other-case text is 400`; `the check answers the outcome and is never stored` (`Cache-Control: no-store`, không có lời gọi `POST`/`PATCH /data/checklists`); `with a signer the check carries speech for the next question and the result`.
  - `routes/checklists.test.js`: `the form and the other case travel through POST and PATCH`.
  - `routes/papers.test.js`: `an unrecognised type is flagged unknown`; `a picture that is not a paper has no unknown flag`.
- [ ] **Step 2:** `cd app && node --test server/checklists.test.js server/sheetState.test.js server/routes/precheck.test.js server/routes/checklists.test.js server/routes/papers.test.js`. Kỳ vọng: FAIL ở các test mới.
- [ ] **Step 3:** Mở rộng `SHEET_COLUMNS`, `sheetOf` và ba hàm lưu/nạp; thêm `checkPrecheck`; viết `routes/precheck.js` (export mặc định `precheckRoutes(app, ctx)` cùng `ctx` với `checklistRoutes`) và đăng ký cạnh `checklistRoutes` trong `index.js`.
- [ ] **Step 4:** Chạy lại lệnh Step 2. Kỳ vọng: PASS, các test cũ không đổi.
- [ ] **Step 5:** Commit `feat: save, load and check a pre-check file on the server`. Chạy bộ kiểm trước PR; PR, merge.

### Phần trình duyệt (`feat/tien-kiem-ho-so`)

### Task 6: Reducer bốn bước

**Files:**
- Create: `app/web/lib/precheck.js`, `app/web/lib/precheck.test.js`
- Modify: `app/web/lib/paperSession.js` (`clear()` xoá thêm khoá mới)

**Interfaces:**
- Consumes: `confirmed()`, `earlierPapers()`, `conversationFor(code)` (`paperSession.js`).
- Produces:
  - `State = { serviceCode, step: 1|2|3|4, facts: {}, others: {}, form: {}, unknownPapers: [], code: string|null, marks: { facts: { [id]: { state: 'ai'|'kept', value, other?, quote? } }, form: { [id]: { state: 'ai'|'kept'|'edited', value, from: 'giay'|'loi-ke'|'tu-go', source?: string, quote?: string } } } }`.
  - `initial(serviceCode, { facts = {} } = {}) -> State` (câu trả lời có sẵn từ Hỏi đáp vào thẳng `facts` với dấu `kept`).
  - `reduce(state, action) -> State`, các `action.type`: `answer { fact, value }`, `other { fact, text }`, `guess { guesses }`, `confirmGuess { fact }`, `rejectGuess { fact }`, `fill { values, from, source? }`, `confirmField { field }`, `editField { field, value }`, `clearField { field }`, `unknownPaper { source, name }`, `dropUnknown { source }`, `go { step }`, `saved { code }`, `loaded { precheck, code }`. `guess` và `fill` không đè lên thứ người dân đã xác nhận hay đã gõ; `fill` với `from: 'giay'` thay giá trị `ai` đến từ lời kể, chiều ngược lại thì không (thiết kế 5.5); `answer` lên một câu đang có đoán thì thay đoán.
  - `confirmedBody(state, session = { confirmed, papers, wardCode }) -> { wardCode?, facts, others, confirmed, papers, form, unknownPapers }`: chỉ câu trả lời `kept` và ô `kept` hoặc `edited`. Dùng cho cả `check` và lưu.
  - `fromPapers(fields, papers, typeNames) -> [{ field, value, source }]`: ô có id trùng id trường của một giấy đã xác nhận; `source` là tên loại giấy (hiện «từ Căn cước»).
  - `sheetRows(fields, state) -> [{ id, label, value, state: 'empty'|'ai'|'kept'|'edited', note }]`, `note` là «từ <tên giấy>», «từ câu hỏi của bạn», «đã sửa» hoặc rỗng.
  - `leftCount(fields, state) -> number` (ô bắt buộc chưa `kept`/`edited`).
  - `statusLine(before, after, fields, questions) -> string|null`: một câu ngắn cho `role="status"` khi một ô hoặc một câu trả lời đổi trạng thái, ví dụ «Ô Họ tên: đã xác nhận».
  - `sealText(result) -> string`: «Kết quả kiểm trước: Đủ điều kiện theo căn cứ hiện có», «Kết quả kiểm trước: Còn thiếu N việc», «Kết quả kiểm trước: Chưa đủ căn cứ».
  - `saidInSession(storage) -> string[]` (quyết định 7); bộ nhớ lỗi hoặc rỗng → `[]`.
  - `FILE_KEY = 'vnegov.ho-so'`, `remember(state, storage)`, `recall(serviceCode, storage) -> State|null`: `sessionStorage`, tối đa 5 thủ tục, đọc lỗi → `null`.

- [ ] **Step 1: Test thất bại:** `answers from Hỏi đáp start as kept`; `a guess marks a question and "Đúng vậy" turns it to ink`; `a guess never replaces a confirmed answer`; `rejecting a guess leaves the question unanswered`; `a guessed "khac" carries its sentence and the citizen can edit it`; `a field from a paper is marked ai with its paper as source`; `a value read from a paper wins over one taken from the talk`; `editing a field makes it edited with the note "đã sửa"`; `an AI field that was not confirmed is not in the body` (ba ô `ai`, một ô `kept` → `Object.keys(confirmedBody(s).form)` bằng đúng ô `kept`); `a guessed answer that was not confirmed is not in the body`; `leftCount counts required fields only`; `the seal sentence names the number of things left`; `statusLine says what changed and null when nothing did`; `what the citizen said skips choices and photos, keeps 20 lines of 500 characters`; `a blocked storage gives no lines and no remembered file`; `remember then recall gives the same state back`; `clear() of the paper session removes the file too`.
- [ ] **Step 2:** `cd app && node --test web/lib/precheck.test.js web/lib/paperSession.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết `precheck.js`; thêm `FILE_KEY` vào `clear()`.
- [ ] **Step 4:** Chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: keep the four pre-check steps as one state in the browser`.

### Task 7: Một tên cho hành động: «Chuẩn bị hồ sơ»

**Files:**
- Modify (chữ nút và chú thích): `app/web/components/answer/AnswerActions.js`, `PaperReplyCard.js`, `components/large/LargeAsk.js`, `app/(main)/thu-tuc/page.js`, `app/(main)/theo-doi/page.js`, `app/(main)/page.js`, `app/(main)/hoi-dap/page.js`, `app/(main)/thu-tuc/ApprovedRules.js`, `components/so/TrySituation.js`, `app/(so)/so/dieu-hanh/page.js`, `app/(so)/thiet-ke/FormParts.js`, `lib/blocks.js`, `lib/askScreen.js`; `e2e/doc-giay.spec.mjs`, `phieu.spec.mjs`, `khung.spec.mjs`, `hoi-dap.spec.mjs`, `chu-lon.spec.mjs`; `README.md`, `docs/architecture.md`, `docs/guides/*.md`, `docs/demo/kich-ban-luong-moi.md`, `docs/demo/kich-ban-lam-ro.md`
- Test: `app/web/lib/styles.test.js`, `app/web/lib/blocks.test.js`

- [ ] **Step 1: Test thất bại:** trong `styles.test.js` (chỗ đang cấm «Tính hồ sơ|Xem giấy cần mang», dòng 390 đến 392) thêm «Lập phiếu chuẩn bị» vào danh sách tên cũ bị cấm trong `app/web`; sửa kỳ vọng ở `blocks.test.js:360` thành «Chuẩn bị hồ sơ».
- [ ] **Step 2:** `cd app && node --test web/lib/styles.test.js web/lib/blocks.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Thay «Lập phiếu chuẩn bị» bằng «Chuẩn bị hồ sơ» ở các tệp trên. Chỉ đổi tên hành động: danh từ «phiếu chuẩn bị» của lối cũ, loại sự kiện `lap-phieu` và đường `/phieu` giữ nguyên; tài liệu thiết kế, kế hoạch và ADR cũ không sửa.
- [ ] **Step 4:** Chạy lại lệnh Step 2 và `rg -n "Lập phiếu chuẩn bị" app/web e2e README.md docs/architecture.md docs/guides docs/demo`. Kỳ vọng: PASS, lệnh `rg` không in gì.
- [ ] **Step 5:** Commit `refactor: name the action "Chuẩn bị hồ sơ" everywhere` (kèm dòng CHANGELOG).

### Task 8: Khung bốn bước và ba bước không có AI (cổng V1, V3)

**Files:**
- Create: `app/web/components/precheck/Precheck.js`, `StepBar.js`, `FactStep.js`, `PaperStep.js`, `FormStep.js`, `ResultStep.js`, `CheckSeal.js`, `PrecheckSheet.js`, `app/web/app/screens/precheck.css`, `e2e/tien-kiem.spec.mjs`
- Modify: `app/web/app/(main)/phieu/page.js`, `app/web/app/layout.js` (nạp css), `e2e/phieu.spec.mjs`, `e2e/chu-lon.spec.mjs`

**Interfaces:**
- Consumes: mọi hàm của Task 6; `POST /public/precheck/:code/check`, `POST`/`PATCH`/`GET /public/checklists` (Task 5); `PaperCard`, `PaperViewer` (`components/paper/`), `confirmedPaper` (`lib/paperTurn.js`), `addPaper`, `nextSource` (`lib/paperSession.js`), `KeepSheet`, `ProgressRing`; `Sheet` của V1/V3.
- Produces:
  - `Precheck({ serviceCode, name, opened })`: giữ `State` bằng `useReducer(reduce)`, gọi `check` sau mỗi thay đổi đã xác nhận (gộp 300 ms), `remember` sau mỗi thay đổi; `opened` là phản hồi `GET /checklists/:ma` khi mở bằng mã (vào thẳng bước 4).
  - `PrecheckSheet({ rows, size: 'small'|'large', onPick })`: **tệp duy nhất** import `Sheet`; đổi `sheetRows` sang prop của `Sheet` chế độ bản người dân (đọc prop trong `components/paper/Sheet.js` lúc làm). Kèm danh sách chữ `role="list"` (nhãn, giá trị, trạng thái bằng chữ) cho trình đọc màn hình.
  - `CheckSeal({ result })`: chữ `sealText(result)`, lớp theo `data-outcome`.
  - `phieu/page.js`: gọi `check` với thân rỗng lúc mở `?thu-tuc=`; `precheck` khác `null` → `<Precheck>`; `null` → thân trang hiện có, thêm dòng «Thủ tục này chưa có tờ khai và quy tắc đã duyệt nên chỉ có danh sách giấy tờ.»

Hành vi phải có (thiết kế 5.2 đến 5.6, 10):
- Bước ①: một câu mỗi màn theo `precheck.questions`; mỗi câu thêm lựa chọn «Trường hợp khác» mở ô «Mô tả trường hợp của bạn trong một câu» (tối đa 200 ký tự).
- Bước ②: mỗi giấy của `checklist.items` một thẻ; «Chụp hoặc chọn ảnh» gọi `POST /public/papers/read?thuTuc=&anh=&loai=<docType của thẻ>` và hiện `PaperCard`; xác nhận thì `addPaper(confirmedPaper(item))` và `dispatch fill` với `fromPapers`. Loại đọc ra khác loại của thẻ: thẻ ghi «Đây là <tên loại đọc được>, không phải <tên giấy của thẻ>». Phản hồi `unknown: true` hoặc `docType: 'giay-to-khac'`: thẻ ghi «Máy chưa biết loại giấy này», ô «Tên giấy» (điền sẵn `name` nếu có) và nút «Tính giấy này vào hồ sơ» (`unknownPaper`). Giấy đã có trong `vnegov.giay` gắn sẵn vào thẻ cùng loại. Cảnh báo của `checklist.issues` hiện trên thẻ của giấy liên quan kèm chip điều luật khi có; thẻ không cảnh báo mang dấu tick.
- Bước ③: `PrecheckSheet size="large"` ở cột trái, cột phải là danh sách «Còn N ô»; bấm ô mở «Đúng» hoặc ô sửa; ô trống thì gõ.
- Bước ④: `CheckSeal`; dưới dấu theo bảng của thiết kế 5.6 (dòng «Đây không phải quyết định của cơ quan nào» khi `du`; mỗi `Todo` một dòng có chip điều luật và nút «Về bước N»; phần «Chưa đủ căn cứ» liệt kê `unknown`). Ba nút: «Lưu hồ sơ, lấy mã» (nút chính trừ khi `chua-du-can-cu`), «Tải PDF», «Gửi email»; hai nút sau tắt cho tới khi có mã (quyết định 6). Sau khi lưu hiện `KeepSheet` và ô «Báo cho tôi qua email khi máy kiểm lại» (chỉ khi `canEmail`).
- «Quay lại» và «Tiếp tục» ở mọi bước; đi tiếp không cần xong bước. Bước ① và ④ có nút «Đọc to» (thành phần `ReadAloud` đã có) dùng `speech` của phản hồi `check`.
- Chuyển bước: `h2` của bước nhận focus; một vùng `role="status"` đọc `statusLine`.
- Từ 1100px vùng nội dung (container query như `ask.css:53`): hai cột; hẹp hơn hoặc `.large-text`: tờ khai thu thành nút «Xem tờ khai» mở một ngăn. «Chữ lớn» dùng chính `Precheck`, không dựng cây `Large*` riêng.

- [ ] **Step 1: Test thất bại** (`e2e/tien-kiem.spec.mjs`, stack thật, `SERVICE = '1.004873'`; ghi lại yêu cầu bằng `page.on('request')` như `doc-giay.spec.mjs`):
  - `"Chuẩn bị hồ sơ" opens step 1 of 4 and stores nothing`: tới hết bước 3 không có `POST` hay `PATCH` nào tới `/public/checklists`.
  - `an answer ticks its line on the sheet`.
  - `"Trường hợp khác" asks for one sentence and ends in "Chưa đủ căn cứ"`: dấu có tên truy cập «Kết quả kiểm trước: Chưa đủ căn cứ», nút chính là «Hỏi cán bộ Sở».
  - `a missing required paper ends in "Còn thiếu" with a way back to step 2`.
  - `"Tải PDF" and "Gửi email" wait for the code`.
  - `"Lưu hồ sơ, lấy mã" gives a PCB code that opens the same file in another context`.
  - `each step moves focus to its heading and works with the keyboard alone`.
  - `at 1000px the sheet folds into "Xem tờ khai"`.
  - `chu-lon.spec.mjs`: `the pre-check goes through its four steps in Chữ lớn`.
  - `phieu.spec.mjs`: đổi sang `LIST_SERVICE = '1.000894'` (thủ tục không có quy tắc, đi lối cũ) và thêm `a procedure without an approved form opens the plain list with its one-line reason`. Test `what the citizen answered in Hỏi đáp reaches the sheet` phụ thuộc quy tắc của 1.004873: chuyển sang `tien-kiem.spec.mjs` thành `what the citizen answered in Hỏi đáp is already ticked at step 1`. Đây là thay hành vi có chủ đích theo thiết kế, không phải nới test.
- [ ] **Step 2:** `./scripts/e2e-browser.sh tien-kiem.spec.mjs`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết các thành phần và css theo `DESIGN.md` mục «Pre-check»; chạy danh sách kiểm mục 8 của `DESIGN.md`.
- [ ] **Step 4:** `docker compose up -d --build app` rồi `./scripts/e2e-browser.sh tien-kiem.spec.mjs phieu.spec.mjs chu-lon.spec.mjs`. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: turn the checklist into a four-step pre-check file` (kèm CHANGELOG). Bộ kiểm trước PR; PR, merge.

---

## T2. Hai chức năng AI phía người dân (`feat/tien-kiem-ai`)

### Task 9: Đoán hoàn cảnh và điền tờ khai ở máy chủ

**Files:**
- Create: `app/server/precheckAi.js`, `app/server/precheckAi.test.js`
- Modify: `app/server/routes/precheck.js`, `app/server/routes/precheck.test.js`

**Interfaces:**
- Consumes: `toolArgs(message, name)` (`agent.js`), `parseDate`, `OTHER`, `questionsOf`, `precheckFields`; `chat(messages, tools, options)` từ `ctx`.
- Produces:
  - `saidVerbatim(quote, said: string[]) -> boolean` (quyết định 8).
  - `GUESS_TOOL` (tên `doan_hoan_canh`, tham số `{ guesses: [{ fact, value, other?, quote }] }`), `guessFacts({ chat, questions, said }) -> Promise<{ guesses: [{ fact, value, other?, quote }], down: boolean }>`.
  - `FILL_TOOL` (tên `dien_to_khai`, tham số `{ values: [{ field, value, quote }] }`), `fillForm({ chat, fields, said }) -> Promise<{ values: [{ field, value, quote }], down: boolean }>`.
  - Cả hai **không bao giờ ném**: mô hình lỗi, hàng đợi đầy, lời gọi công cụ hỏng → `{ …rỗng, down: true }`; `said` rỗng → không gọi mô hình, `down: false`. `maxTokens: 1024`.
  - Máy chủ bỏ: câu hỏi hoặc ô không có trong đầu vào; `value` không thuộc lựa chọn và khác `'khac'`; `'khac'` thiếu `other` (cắt còn 200 ký tự); câu trích không qua `saidVerbatim`; mục thứ hai cho cùng một câu hỏi hay ô; ô `date` không qua `parseDate` (giữ dạng `dd/mm/yyyy`); ô `choice` ngoài `options`; chữ dài hơn 200.
  - `POST /public/precheck/:code/guess` và `/fill`: thân `{ said: string[] }` (quá 20 câu hoặc một câu quá 500 ký tự → 400 «Lời kể không hợp lệ»), 10 lần mỗi phút, luôn 200 với `{ guesses, down }` hoặc `{ values, down }`; thủ tục chưa sẵn sàng → 404.

- [ ] **Step 1: Test thất bại** (mô hình giả `const tool = (name, args) => ({ tool_calls: [{ function: { name, arguments: args } }] })` như `routes/rules.test.js:78`):
  - `saidVerbatim`: dạng tổ hợp khác nhau của «ly hôn» → `true`; thừa khoảng trắng → `true`; khác hoa thường → `false`; câu trích ghép từ hai câu → `false`; 3 ký tự → `false`.
  - `a guess with the citizen's own words is kept`: `said = ['tôi ly hôn ở Hàn Quốc năm 2019']`, đoán `{ fact: 'tinh-trang-truoc', value: 'ly-hon', quote: 'tôi ly hôn ở Hàn Quốc năm 2019' }` giữ nguyên.
  - `a value outside the options, an unknown question and words the citizen did not say are dropped`; `"khac" without its sentence is dropped, with it is kept and cut to 200`; `the first guess of a question wins`.
  - `a model that fails or answers without the tool gives no guess and says it is down`; `nothing said asks no model` (đếm lời gọi bằng 0).
  - `the model is told the questions, their values and what was said`: nội dung tin `user` chứa `tinh-trang-truoc`, `ly-hon` và câu của người dân.
  - `fillForm keeps a date in dd/mm/yyyy and drops what is not a date`; `a choice must be one of the options`; `a quote the citizen did not say drops the value`.
  - route: `a model that is down still answers 200 with down true`; `21 lines or a line of 501 characters is 400`.
- [ ] **Step 2:** `cd app && node --test server/precheckAi.test.js server/routes/precheck.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết hai công cụ, hai lời nhắc (tiếng Việt, nêu rõ: chỉ chọn trong danh sách, chép nguyên văn câu trích, không chắc thì không đoán, chi tiết mà các lựa chọn không nói tới thì chọn `khac` và viết một câu mô tả) và hai route.
- [ ] **Step 4:** Chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: guess the situation and fill the form from what the citizen said`.

### Task 10: Bút dạ ở bước ① và ③ (cổng V1, V3)

**Files:**
- Modify: `app/web/components/precheck/Precheck.js`, `FactStep.js`, `FormStep.js`, `app/web/app/screens/precheck.css`, `e2e/tien-kiem.spec.mjs`

**Interfaces:**
- Consumes: `saidInSession`, action `guess`, `confirmGuess`, `rejectGuess`, `fill` (Task 6); hai route của Task 9; `.mark-ai`, `.mark-kept` của V1.

Hành vi: khi mở từ Hỏi đáp và `saidInSession()` khác rỗng, `Precheck` gọi `guess` và `fill` mỗi thứ một lần cho một phiên của trang. Lựa chọn được đoán mang `.mark-ai` và dòng «Đã ly hôn, từ câu "<câu trích>"» với hai nút «Đúng vậy», «Chọn lại». Đoán `khac` mở sẵn ô mô tả đã soạn. Ô tờ khai có giá trị `ai` mang bút dạ và nguồn nhỏ. `down: true` hoặc lỗi mạng: không dấu, không thông báo lỗi, bước đi như thường.

- [ ] **Step 1: Test thất bại** (e2e, `page.route` giả hai route như `chu-lon.spec.mjs:106`): `a guess is marked with the citizen's own words and turns to ink on "Đúng vậy"`; `"Chọn lại" clears the guess`; `a guessed "Trường hợp khác" opens with its sentence`; `a field filled from a paper says "từ Căn cước", one from the talk says "từ câu hỏi của bạn"`; `an AI field that was not confirmed is not sent on save` (đọc thân `POST /public/checklists`); `with the model down the steps show no mark and still work`.
- [ ] **Step 2:** `./scripts/e2e-browser.sh tien-kiem.spec.mjs`. Kỳ vọng: FAIL ở sáu test mới.
- [ ] **Step 3:** Nối hai lời gọi và hiện dấu.
- [ ] **Step 4:** Dựng lại `app`, chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: show what the AI guessed and filled for the citizen to confirm` (kèm CHANGELOG).

### Task 11: Bộ chấm tự động

**Files:**
- Create: `app/eval/precheck.js`, `app/eval/precheck-cases.json`, `app/eval/precheckScore.js`, `app/server/precheckScore.test.js`, `scripts/eval-precheck.sh`, `docs/danh-gia-tien-kiem.md`
- Modify: `README.md`, `CONTRIBUTING.md` (bảng kiểm thử)

**Interfaces:**
- Produces: `scoreCase(kind: 'guess'|'fill'|'names', expected, got) -> 'dung'|'sai'|'bo-trong'` và `summarize(rows) -> { [kind]: { n, dung, sai, boTrong, pct } }` trong `precheckScore.js`. `bo-trong`: đáp án có mà máy không trả; `sai`: máy trả khác đáp án, hoặc trả khi đáp án là «không đoán».
- Tệp ca: `{ guess: [{ id, said, expect: { [fact]: value|'khac'|null }, source }], fill: [{ id, said, expect: { [field]: string|null }, source }], names: [] }`; ít nhất 20 ca `guess` và 20 ca `fill` cho 1.004873, lời kể hư cấu, có ca «Trường hợp khác», ca không đủ thông tin, ca gây nhiễu (nhắc tới ly hôn của người khác, phủ định «tôi chưa từng»). Mảng `names` điền ở Task 12.
- `scripts/eval-precheck.sh [nhãn]`: cùng khuôn `eval-assistant.sh` (chạy `node eval/precheck.js` trong container `app`, ghi `app/eval/results/precheck-<ngày>[-nhãn].json`).

- [ ] **Step 1: Test thất bại** (`precheckScore.test.js`): `a right value is "dung", another value "sai", nothing "bo-trong"`; `a guess where none was expected is "sai"`; `the summary counts per kind and gives a percentage`; `every case file entry has an id, what was said and a source` (đọc tệp ca, kiểm đủ 20 + 20).
- [ ] **Step 2:** `cd app && node --test server/precheckScore.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết bộ chấm, tệp ca và script; `precheck.js` gọi thẳng `guessFacts`, `fillForm` với `chat` thật như `app/eval/assistant.js`.
- [ ] **Step 4:** Chạy lại test (PASS), rồi `./scripts/eval-precheck.sh` trên stack đang chạy; chép số đúng, sai, bỏ trống vào `docs/danh-gia-tien-kiem.md` (cùng dàn ý `docs/danh-gia-tro-ly.md`) và một dòng vào README.
- [ ] **Step 5:** Commit `test: score the pre-check guesses and form filling`. Bộ kiểm trước PR; PR, merge.

---

## T3. Hỏi cán bộ Sở (`feat/tien-kiem-hoi-so`)

### Task 12: Che tên người và xem trước phần Sở sẽ thấy

**Files:**
- Modify: `app/server/precheckAi.js`, `app/server/precheckAi.test.js`, `app/server/routes/precheck.js`, `app/server/routes/precheck.test.js`, `app/eval/precheck-cases.json`, `app/eval/precheck.js`

**Interfaces:**
- Consumes: `redact` và `HIDDEN` (`redact.js`; hằng `HIDDEN` ở dòng 20 chưa export, thêm `export`).
- Produces:
  - `NAME_TOOL` (tên `che_ten_nguoi`, tham số `{ names: string[] }`), `maskNames({ chat, text }) -> Promise<{ text, spans: [{ start, length }], down: boolean }>` (quyết định 9): tên dài 2 đến 60 ký tự, phải có nguyên văn trong `text`, tên dài thay trước, đoạn «[đã ẩn]» có sẵn không bị đụng; không bao giờ ném.
  - `officePreview({ chat, ruleSet, facts, others, unknownPapers }) -> Promise<{ lines: Line[], named: boolean }>`, `Line = { kind: 'fact'|'other'|'paper', id, label, text }`: `fact` là câu hỏi và nhãn lựa chọn (không qua mô hình); `other` và `paper` là chữ người dân đã qua `redact` rồi `maskNames`. `named` là `false` khi một lời gọi `down`.
  - `POST /public/precheck/:code/preview`: thân `{ facts, others, unknownPapers }` (làm sạch bằng `cleanFacts`, `cleanOthers`, `cleanUnknownPapers`), 10 lần mỗi phút, trả `{ lines, named }`. Không ghi gì.

- [ ] **Step 1: Test thất bại:** `every occurrence of a name is hidden and the spans say where` («Tôi và chồng cũ Park Min Ho ly hôn, Park Min Ho ở Seoul» với `names: ['Park Min Ho']` → hai đoạn, `spans` khớp vị trí trong chữ gốc); `a name that is not in the text is ignored`; `the longer of two overlapping names is hidden first`; `a part already hidden is left alone`; `a model that fails leaves the text and says it is down`; `numbers and addresses are hidden before the model sees the text` (tin gửi mô hình không chứa «079123456789»); `the preview has no form value` (hàm không nhận `form`; phản hồi của route với thân có thêm `form` không chứa giá trị đó); `named is false when the model is down`. Thêm ít nhất 20 ca `names` (tên Việt, tên nước ngoài, câu không có tên, tên trùng địa danh như «Hòa Bình») và nối `scoreCase('names')` vào `app/eval/precheck.js`.
- [ ] **Step 2:** `cd app && node --test server/precheckAi.test.js server/routes/precheck.test.js server/precheckScore.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết `maskNames`, `officePreview`, route.
- [ ] **Step 4:** Chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: hide names and preview what the department will see`.

### Task 13: Câu hỏi nối với hồ sơ

**Files:**
- Modify: `app/server/questions.js`, `app/server/routes/questions.js`
- Test: `app/server/questions.test.js`, `app/server/routes/questions.test.js`, `app/server/routes/staffQuestions.test.js`

**Interfaces:**
- Consumes: `checklistRow`, `evaluateRow` (Task 5), `cleanOthers`, `cleanUnknownPapers`, `redact`, `submitQuestion`.
- Produces:
  - `cleanContext` giữ thêm `precheck: { others: { [factId]: string }, papers: string[] }` (cùng giới hạn như Task 4; không có khoá nào khác).
  - `submitPrecheckQuestion({ gw, token, code, lines, catalog, now, log, env, mailer, budget }) -> Promise<{ code }>`: `code` là mã `PCB-…`; `lines = { facts: string[], others: { [factId]: string }, papers: string[] }`: `facts` là id các câu trả lời màn xem trước đã hiện (chỉ chuỗi, tối đa 50; khác thế coi như rỗng), `others` và `papers` là chữ người dân đã sửa ở đó. Các bước: nạp dòng hồ sơ (không có → 404 câu của `NOT_FOUND` phiếu); đã có `question_code` → trả mã đó, không tạo mới; tính lại kết quả ở máy chủ, khác `chua-du-can-cu` → `HttpError(409, 'Hồ sơ này không cần hỏi cán bộ')`; chỉ nhận `lines.others` cho câu hỏi đang có trong `others` của hồ sơ và tối đa số giấy lạ của hồ sơ; mỗi chuỗi qua `redact()`; câu hỏi = «<tên thủ tục>: <các mô tả nối bằng "; ">» (không gửi `lines` thì «<tên thủ tục>: giấy «<tên giấy>» có dùng được không?»; có `lines` mà không còn mô tả nào thì `HttpError(400, 'Hãy mô tả điều bạn muốn hỏi cán bộ')`), cắt 1000 ký tự; `context = { serviceCode, facts, precheck }` (`facts` chỉ gồm câu trả lời đã lưu có id trong `lines.facts`; không có phường/xã, lần kiểm lại đọc phường từ hồ sơ); `email` là `notify_email` của hồ sơ; gọi `submitQuestion`; **sau khi thành công** mới `PATCH` `question_code` vào hồ sơ.
  - `POST /public/questions`: thân có `checklist` (chuỗi) thì đi `submitPrecheckQuestion` với `lines`; không thì như cũ.
  - `staffRow`: `source: row.context?.precheck ? 'tien-kiem' : …` (hai giá trị cũ giữ nguyên).
  - `GET /api/questions/:id` thêm `precheck: { others: [{ id, question, text }], papers: string[] } | null`.

- [ ] **Step 1: Test thất bại:**
  - `a pre-check question carries the situation and no form value`: hồ sơ có `form: { holderName: 'Trần Văn H' }`, `notify_email`, `others`; gửi `lines.others['tinh-trang-truoc'] = 'tôi ly hôn ở Hàn Quốc, hộ chiếu 123456789'` → dòng câu hỏi có `context.precheck.others` chứa «[đã ẩn]», chuỗi JSON của dòng không chứa «123456789», «Trần Văn H» hay «PCB-»; `notify_email` của câu hỏi bằng của hồ sơ; hồ sơ được `PATCH` `question_code` đúng mã `HD-…` trả về.
  - `sending twice gives the same code and one question`.
  - `a file that is not "Chưa đủ căn cứ" is refused` (409, không có dòng nào được tạo).
  - `a line for a question the file did not mark as another case is dropped`.
  - `an unknown file code is 404`.
  - `a question that did not start in Flowable leaves the file unlinked` (`startProcess` ném → 503, không `PATCH` hồ sơ).
  - `staffRow names the pre-check as the source`; `the staff detail lists the other case and the unknown paper, and never the file code`.
- [ ] **Step 2:** `cd app && node --test server/questions.test.js server/routes/questions.test.js server/routes/staffQuestions.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết theo các chữ ký trên.
- [ ] **Step 4:** Chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: send a masked pre-check case to the department`.

### Task 14: Màn «Cán bộ Sở sẽ thấy» và chip trong Hàng việc (cổng V1, V3; phần Hàng việc cổng V5)

**Files:**
- Create: `app/web/components/precheck/AskOffice.js`
- Modify: `app/web/components/precheck/ResultStep.js`, `app/web/lib/queue.js`, `app/web/lib/queue.test.js`, `app/web/components/so/Exchange.js`, `app/web/app/(so)/so/hang-viec/ClassifyPane.js`, `Compose.js`, `ClarifyPane.js` (hoặc các tệp V5 thay chúng), `e2e/tien-kiem.spec.mjs`, `e2e/so-vong-tra-loi.spec.mjs`

**Interfaces:**
- Consumes: `/public/precheck/:code/preview` (Task 12), `POST /public/questions` với `checklist` (Task 13), `confirmedBody`.
- Produces: `SOURCE_LABEL['tien-kiem'] = 'Từ tiền kiểm'`; `Exchange({ messages, facts, title, precheck })` hiện khối «Hoàn cảnh» khi có `precheck`: mỗi `others` một dòng `<dt>câu hỏi</dt><dd>Trường hợp khác: câu mô tả</dd>` tô nền `--warn-soft`, rồi «Giấy máy chưa biết loại: <tên>».

Hành vi của `AskOffice` (hộp thoại, tiêu đề «Cán bộ Sở sẽ thấy»): nạp `preview`; mỗi dòng `other` và `paper` là một ô sửa được, đoạn «[đã ẩn]» có gạch nền; dòng cố định «Họ tên, số giấy tờ và tờ khai của bạn không được gửi.» và «Hồ sơ sẽ được lưu để máy kiểm lại khi Sở trả lời.»; `named: false` thì thêm «Hãy tự xoá tên người trong câu trước khi gửi». «Gửi Sở»: lưu hồ sơ (`POST` hoặc `PATCH`) rồi gửi câu hỏi; xong hiện mã `HD-…` và liên kết `/theo-doi?ma=<mã PCB>`.

- [ ] **Step 1: Test thất bại:** `queue.test.js`: `a pre-check question is labelled "Từ tiền kiểm"`. e2e người dân (`page.route` giả `preview`): `the preview shows the situation with names hidden and no form value`; `the citizen can edit a line before sending`; `with the model down the preview asks to remove names by hand`; `sending saves the file first and shows an HD code`. e2e Hàng việc (`so-vong-tra-loi.spec.mjs`): `a pre-check question has its chip and the "Hoàn cảnh" block instead of free text`.
- [ ] **Step 2:** `cd app && node --test web/lib/queue.test.js` và `./scripts/e2e-browser.sh tien-kiem.spec.mjs`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết hộp thoại, nhãn và khối «Hoàn cảnh».
- [ ] **Step 4:** Dựng lại `app`, chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: let the citizen preview and send a pre-check case to the department` (kèm CHANGELOG). Bộ kiểm trước PR (có `./scripts/e2e.sh`); PR, merge.

---

## T4. Kiểm lại và Theo dõi (`feat/tien-kiem-kiem-lai`)

### Task 15: Kiểm lại phía máy chủ và thư báo

**Files:**
- Create: `app/server/recheck.js`, `app/server/recheck.test.js`
- Modify: `app/server/mail.js`, `app/server/drafts.js` (`approveDraft`), `app/server/questions.js` (`approveQuestion`), `app/server/routes/drafts.js`, `app/server/routes/questions.js`, `app/server/index.js`
- Test: `app/server/mail.test.js`, `app/server/bundles.test.js` (hoặc tệp đang test `approveDraft`), `app/server/questions.test.js`

**Interfaces:**
- Consumes: `evaluateRow` (Task 5), `resultText` (Task 4), `checklistTtlDays`, `mailBudget`, `createMailer`.
- Produces:
  - `adoptOptions({ facts, others }, ruleSet, questionCodes: string[]) -> { facts, others }` (quyết định 11): với mỗi câu hỏi có trong `others`, nếu bộ quy tắc có lựa chọn mang `from` thuộc `questionCodes` thì `facts[id]` nhận giá trị đó và `others[id]` bị bỏ; nhiều lựa chọn khớp thì lấy cái đầu.
  - `linkedCodes({ gw, svc, code }) -> Promise<string[]>`: mã câu hỏi và mã câu mà nó được gộp vào (`merged_into`).
  - `recheckChecklists({ gw, svc, serviceCode, questionCode?, catalog, now, ttlDays, mailer, budget, env, log }) -> Promise<{ checked, changed, mailed }>`: đọc các dòng `outcome = 'chua-du-can-cu'` của thủ tục còn hạn (`updated_at` trong `ttlDays`; có `questionCode` thì chỉ dòng nối mã đó); mỗi dòng: `adoptOptions`, tính lại, `PATCH { facts, others, outcome, checked_at, rechecked_at }` **không có `updated_at`**; kết quả đổi và có `notify_email` và `budget.take(code)` được thì gửi `recheckMail`. Lỗi của một dòng được ghi log và không dừng các dòng khác; hàm không ném.
  - `recheckMail({ code, name, result, publicUrl, expiresAt }) -> { subject, text }`: tiêu đề «Kết quả kiểm trước của hồ sơ <mã>: <resultText>»; thân: tên thủ tục, kết quả, các việc còn thiếu, liên kết `<publicUrl>/theo-doi?ma=<mã>`, ngày hết hạn, dòng «Đây là kết quả kiểm trước của máy, không phải quyết định của cơ quan nào.» Không có chữ «được duyệt».
  - `approveDraft` nhận thêm `onRulesLive?: (serviceCode) => void`, gọi (không chờ, lỗi vào log) khi `row.kind === 'quy-tac'` và `effectiveFrom <= today`.
  - `approveQuestion` nhận thêm `onAnswered?: (row) => void`, gọi (không chờ) chỉ ở lần duyệt đầu (`row.status === 'cho-duyet'`), sau `sync`.
  - `index.js`: dựng một hàm `recheck(serviceCode, questionCode?)` đưa vào `ctx`; `routes/drafts.js` truyền nó làm `onRulesLive`; `routes/questions.js` truyền `onAnswered = (row) => recheck(row.context?.serviceCode, row.code)` khi `row.context?.precheck`; trong `promote` gọi `recheck` cho mỗi mã của `(await promoteDueParts(…)).rules`.

- [ ] **Step 1: Test thất bại** (`recheck.test.js`, cổng giả kiểu `fakeGw` của `checklists.test.js`):
  - `an option made from the file's own question replaces its other case`; `an option from another question leaves the file alone`.
  - `a file goes from "Chưa đủ căn cứ" to "Còn thiếu" once the rule set has the new option`: thân `PATCH` có `outcome: 'thieu'`, `rechecked_at`, không có khoá `updated_at`; một thư, tiêu đề chứa mã và «Còn thiếu», thân không chứa «được duyệt».
  - `a second run sends no second mail` (dòng không còn `chua-du-can-cu` → `checked: 0`).
  - `an outcome that did not change is recorded and sends nothing`.
  - `a file linked to a question merged into the answered one is adopted too`.
  - `no address, no mail; a mail that fails or a spent budget still records the outcome`.
  - `a file past its days is not touched`.
  - `one broken row does not stop the others`.
  - `mail.test.js`: `the re-check mail speaks of a pre-check result, never of an approval`.
  - `approving rules in force today asks for a re-check, future rules do not`; `the first approval of an answer calls onAnswered once, a second approval does not`.
- [ ] **Step 2:** `cd app && node --test server/recheck.test.js server/mail.test.js server/bundles.test.js server/questions.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết `recheck.js`, `recheckMail`, hai móc và phần nối trong `index.js`.
- [ ] **Step 4:** Chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: re-check saved pre-check files when rules or an answer change`.

### Task 16: Theo dõi một ô mã

**Files:**
- Modify: `app/server/precheck.js`, `app/server/precheck.test.js`, `app/server/checklists.js`, `app/server/routes/checklists.js`, `app/web/lib/trackView.js`, `app/web/lib/trackView.test.js`, `app/web/app/(main)/theo-doi/page.js`, `app/web/app/screens/citizen.css`, `e2e/tien-kiem.spec.mjs`
- Create: `app/web/components/track/FileTrack.js`

**Interfaces:**
- Consumes: `publicView` (`questions.js`), `CheckSeal` (Task 8; cổng V1 cho phần hiện dấu).
- Produces:
  - `precheckTrack({ question, recheckedAt }) -> [{ key: 'da-gui'|'soan'|'da-duyet'|'kiem-lai', state: 'done'|'now'|'todo', at? }]` với `question` là `publicView` của câu hỏi nối: `da-gui` luôn `done`; `soan` là `now` khi câu hỏi còn mở, `done` khi `da-tra-loi`; `da-duyet` `done` với `at = answer.approvedAt`; `kiem-lai` `done` khi có `recheckedAt`.
  - `GET /public/checklists/:code`: khi hồ sơ có `question_code`, `precheck` thêm `track` và `answer: { text, citations, approvedAt } | null` (từ `publicView`; câu hỏi không đọc được thì `track: null`, hồ sơ vẫn mở).
  - `codeKind(raw) -> 'PCB'|'HD'|null` trong `trackView.js` (bỏ khoảng trắng, không phân biệt hoa thường, nhận cả mã thiếu gạch).
  - `FILE_STEP_LABEL = { 'da-gui': 'Đã gửi Sở', soan: 'Đang soạn', 'da-duyet': 'Đã duyệt', 'kiem-lai': 'Máy đã kiểm lại' }`.
  - `FileTrack({ file })`: con dấu kiểm của kết quả mới nhất ở trên, dòng thời gian bốn mốc (mốc cuối ghi «Máy đã kiểm lại: <kết quả>»), câu trả lời của Sở, nút «Mở hồ sơ» tới `/phieu?ma=`.
  - Trang `/theo-doi`: một ô «Mã theo dõi hoặc mã hồ sơ», placeholder «HD-4F9K-2M7Q hoặc PCB-7K2Q-9M»; `PCB` gọi `GET /public/checklists/:code` và hiện `FileTrack`; `HD` như hôm nay; mã lạ: «Mã bắt đầu bằng HD- hoặc PCB-».

- [ ] **Step 1: Test thất bại:** `precheck.test.js`: `the track of an open question stops at "soan"`; `an approved answer and a re-check finish the track`. `checklists.test.js`: `a linked file carries its track and the department's answer; an unreadable question leaves the file readable`. `trackView.test.js`: `codeKind reads PCB and HD codes typed loosely and refuses others`. e2e: `one box opens a PCB code and an HD code`; `a file sent to the department shows its four marks and the newest result on top`.
- [ ] **Step 2:** `cd app && node --test server/precheck.test.js server/checklists.test.js web/lib/trackView.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết hàm, mở rộng phản hồi, sửa trang.
- [ ] **Step 4:** Chạy lại; dựng lại `app` rồi `./scripts/e2e-browser.sh tien-kiem.spec.mjs theo-doi.spec.mjs`. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: follow a pre-check file and a question from one code box` (kèm CHANGELOG). Bộ kiểm trước PR; PR, merge.

---

## T5. Đề xuất quy tắc từ câu trả lời, PDF

### Task 17: Đề xuất có lựa chọn mới ở máy chủ (`feat/tien-kiem-de-xuat`)

**Files:**
- Create: `app/sql/036_answer_suggestions.sql`, `app/sql/tests/036_answer_suggestions_test.sql`, `app/server/answerSuggest.js`, `app/server/answerSuggest.test.js`
- Modify: `app/server/ruleSuggest.js` (export `cleanProposal`), `app/server/routes/rules.js`, `app/server/routes/questions.js`, `app/server/index.js`
- Test: `app/server/routes/rules.test.js`, `app/server/routes/staffQuestions.test.js`

**Interfaces:**
- Produces (SQL): `api.rule_suggestions` thêm `source text NOT NULL DEFAULT ''` và `option jsonb` (CHECK `NULL` hoặc object), khoá chính thành `(service_code, created_by, article, source)`; `api.questions` thêm `rule_suggested boolean`.
- Produces (máy chủ):
  - `ANSWER_TOOL` (tên `de_xuat_tu_cau_tra_loi`, tham số `{ option?: { fact, value, label }, rules: [{ when, then, article, quote }] }`, tối đa 3 quy tắc).
  - `suggestFromAnswer({ chat, question, answer, articles: [{ id, text }], ruleSet, service, docTypes }) -> Promise<{ option: { fact, value, label }|null, rules: Rule[] }>`, `Rule = { when, then, basis: { article, quote } }`. Kiểm: `option.fact` đã khai, `value` khớp `/^[a-z0-9-]{2,40}$/` và chưa có trong câu hỏi đó, `label` 2 đến 80 ký tự; mỗi quy tắc qua `cleanProposal` rồi `validateRuleSet` trên bộ quy tắc đã cộng lựa chọn mới, với `articles` và `docTypes`, chỉ giữ quy tắc không lỗi; lựa chọn chỉ được giữ khi còn ít nhất một quy tắc dùng nó. Không bao giờ ném: lỗi mô hình hay lời gọi hỏng → `{ option: null, rules: [] }`. `maxTokens: 1024`.
  - `afterAnswer({ gw, token, row, localChat, catalog, log }) -> Promise<boolean>`: chỉ chạy khi có `row.context.precheck`, `row.context.serviceCode` và `row.drafted_by`; nạp nguyên văn các Điều của `row.draft.citations` từ `/data/law_articles` (`select=id,text`), `storedRules`, `serviceRow`; gọi `suggestFromAnswer` với `question` là `row.question` cùng các dòng `precheck`; có quy tắc thì `storeSuggestions` một dòng cho mỗi `basis.article` với `source: row.code` và `option`; cuối cùng `PATCH` `rule_suggested` là `true` hoặc `false`.
  - `storeSuggestions({ …, source = '', option = null })` (`on_conflict` thêm `source`); `GET /api/rules/:code/suggestions` trả thêm `source`, `option`; `PUT /api/rules/:code/suggestions/:article?nguon=<HD-…>` nhận `{ rules, option? }` (`option: null` để ghi «lựa chọn đã giữ»; thân vẫn chỉ được thu nhỏ danh sách đã lưu).
  - `onAnswered` của Task 15 gọi thêm `afterAnswer`. `GET /api/questions/:id` trả thêm `ruleSuggested: boolean|null`.

- [ ] **Step 1: Test thất bại:**
  - SQL: `two suggestions for one article from two sources live side by side`; `an option that is not an object is refused`; dòng cũ có `source = ''`.
  - `answerSuggest.test.js` (bộ quy tắc thật của 1.004873, Điều thật trong `app/data/laws/` sau PR #145): `a new option with a rule quoting the article is kept` (lựa chọn `{ fact: 'tinh-trang-truoc', value: 'ly-hon-nuoc-ngoai', label: 'Đã ly hôn ở nước ngoài' }`, quy tắc thêm giấy «Trích lục ghi chú ly hôn» không có `docType`); `a quote that is not in the article drops the rule, and the option with it`; `an option whose value exists is dropped with the rules that use it`; `an option for an undeclared question is dropped`; `a rule that needs no new option is kept alone`; `a fourth rule is ignored`; `a model that fails gives nothing and does not throw`.
  - `afterAnswer`: `an answer to a pre-check question stores its suggestions for the officer who wrote it, with the question code as source`; `nothing valid marks the question as not suggested`; `a question that is not from the pre-check asks no model`.
  - `routes/rules.test.js`: `suggestions list their source and option`; `the PUT of one source leaves the row of another source alone`.
  - `staffQuestions.test.js`: `the detail says when no rule could be suggested`.
- [ ] **Step 2:** `./scripts/test-sql.sh` và `cd app && node --test server/answerSuggest.test.js server/routes/rules.test.js server/routes/staffQuestions.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết migration (dựng lại khoá chính trong khối `DO $$`, chạy lại được), `answerSuggest.js`, phần mở rộng route. Lời nhắc dặn: giấy không có loại nào trong danh mục khớp thì bỏ trống `docType`.
- [ ] **Step 4:** Chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: suggest rules and a new option from an approved answer`.

### Task 18: Thẻ lựa chọn mới trong tab Quy tắc (cổng V4)

**Files:**
- Modify: `app/web/lib/ruleEdit.js`, `app/web/lib/ruleEdit.test.js`, `app/web/app/(so)/thiet-ke/RulesTab.js` (hoặc tệp V4 thay nó), `app/web/app/(so)/so/hang-viec/Compose.js` (dòng «Chưa đề xuất được…»), `e2e/xuong.spec.mjs`

**Interfaces:**
- Produces:
  - `optionsFromLines(text, before)` giữ mọi khoá khác của lựa chọn có nhãn không đổi (hôm nay trả đúng `{ value, label }` nên làm mất `from`).
  - `addOption(ruleSet, { fact, value, label, from }) -> ruleSet` (không sửa tại chỗ; lựa chọn đã có thì trả nguyên).
  - `usesOption(rule, option) -> boolean`.
- Hành vi: nhóm đề xuất có `source` mang chip «Từ câu trả lời <mã>»; `option` hiện thành một thẻ bút dạ riêng «Lựa chọn mới cho câu "<câu hỏi>": <nhãn>» với hai nút giữ và bỏ như thẻ quy tắc; quy tắc `usesOption` có nút giữ tắt, kèm `aria-describedby` tới dòng «Giữ lựa chọn mới trước» cho tới khi lựa chọn được giữ (`addOption` với `from` là `source`, rồi `PUT … { rules, option: null }`); bỏ lựa chọn thì bỏ luôn các quy tắc dùng nó. Chi tiết câu hỏi ở Hàng việc hiện «Chưa đề xuất được quy tắc từ câu trả lời này» khi `ruleSuggested === false`.

- [ ] **Step 1: Test thất bại:** `ruleEdit.test.js`: `an option keeps its origin when the labels are edited`; `addOption adds once and leaves the set it was given untouched`; `usesOption sees the option in "any" and in "all"`. e2e (route giả như các test đề xuất hiện có của `xuong.spec.mjs`): `a suggestion from an answer shows its HD chip, and its rule waits for the new option`; `dropping the new option drops the rules that need it`.
- [ ] **Step 2:** `cd app && node --test web/lib/ruleEdit.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết.
- [ ] **Step 4:** Chạy lại; dựng lại `app` rồi `./scripts/e2e-browser.sh xuong.spec.mjs` (chia nhóm 6 test, cách nhau một phút, vì giới hạn 600 yêu cầu mỗi 60 giây của cổng). Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: review a new option suggested from an approved answer` (kèm CHANGELOG). Bộ kiểm trước PR; PR, merge.

### Task 19: PDF mang đi nộp (`feat/tien-kiem-pdf`)

**Files:**
- Create: `app/server/precheckPdf.js`, `app/server/precheckPdf.test.js`
- Modify: `app/server/toKhai.js` (export phần nạp font), `app/server/mail.js`, `app/server/routes/checklists.js`, `app/web/components/precheck/ResultStep.js`
- Test: `app/server/mail.test.js`, `app/server/routes/checklists.test.js`

**Interfaces:**
- Consumes: `QRCode.create(text).modules` (`qrcode`), `PDFDocument` (`pdf-lib`), `@pdf-lib/fontkit`.
- Produces:
  - `embedFonts(pdf) -> Promise<[regular, bold]>` export từ `toKhai.js` (tách từ `renderToKhai`, hành vi cũ không đổi).
  - `PDF_NOTE = 'Bản điền sẵn từ VNeGov, kiểm lại trước khi ký. Không phải giấy do cơ quan cấp.'`
  - `renderPrecheckPdf({ service, fields, form, checklist, result, code, expiresAt, publicUrl }) -> Promise<Uint8Array>`: A4, đúng hai trang, ngày tạo cố định như `renderToKhai`. Trang 1: `PDF_NOTE` ở đầu, tên tờ khai, mỗi ô một dòng nhãn và giá trị (ô chưa có trong `form` để trống). Trang 2: «Giấy tờ mang theo» chia «Bắt buộc» và «Tuỳ trường hợp», nơi nộp, `resultText(result)` (Task 4), mã, mã QR của `<publicUrl>/phieu?ma=<mã>` vẽ bằng ô vuông, ngày hết hạn. Không quốc hiệu, không con dấu, không khung chữ ký cơ quan.
  - `GET /public/checklists/:code/pdf` (10 lần mỗi phút, `application/pdf`, `Content-Disposition: inline; filename="ho-so-<mã>.pdf"`, `Cache-Control: no-store`); hồ sơ không phải tiền kiểm → 404.
  - `createMailer().send({ to, subject, text, attachments? })` chuyển `attachments: [{ filename, content }]` cho nodemailer; `POST /public/checklists/:code/email` đính PDF khi hồ sơ là tiền kiểm.
  - Trình duyệt: «Tải PDF» mở route trên trong thẻ mới.

- [ ] **Step 1: Test thất bại** (đọc lại chữ bằng `textOf` như `toKhai.test.js:31`): `the file has two pages and opens with the note`; `only confirmed fields are printed` (giá trị không có trong `form` không xuất hiện); `page two lists required and optional papers, the place, the outcome and the code`; `nothing looks like a paper issued by an office` (không có «CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM», «ĐÃ DUYỆT», «KIỂM TRƯỚC»); `the same input gives the same bytes`. `mail.test.js`: `an attachment reaches the transport`. Route: `the pdf of a pre-check file is served and never cached`; `a plain checklist has no pdf`; `the mail of a pre-check file carries the pdf`.
- [ ] **Step 2:** `cd app && node --test server/precheckPdf.test.js server/mail.test.js server/routes/checklists.test.js server/toKhai.test.js`. Kỳ vọng: FAIL ở test mới, `toKhai.test.js` PASS.
- [ ] **Step 3:** Viết.
- [ ] **Step 4:** Chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: give the pre-check file as a two-page PDF` (kèm CHANGELOG). Bộ kiểm trước PR; PR, merge.

---

## T6. Vòng khép kín, đánh giá, tài liệu (`chore/tien-kiem-hoan-tat`)

### Task 20: Kiểm đầu cuối, chấm 7.4, tài liệu

**Files:**
- Modify: `scripts/e2e.sh`, `e2e/tien-kiem.spec.mjs`, `app/eval/precheck.js`, `app/eval/precheck-cases.json`, `docs/danh-gia-tien-kiem.md`, `README.md`, `docs/architecture.md`, `docs/guides/chuyen-vien-so.md`, `docs/guides/lanh-dao-so.md`, `CONTRIBUTING.md`, `CHANGELOG.md`
- Create: `docs/demo/kich-ban-tien-kiem.md`

- [ ] **Step 1:** Thêm vào `scripts/e2e.sh` (sau kịch bản phiếu, dòng 78 đến 155, dùng `check`, `post`, `call` sẵn có) kịch bản «tiền kiểm»: `check` không lưu gì (đếm dòng `checklists` trước và sau); lưu với `others` → `outcome` là `chua-du-can-cu`; gửi câu hỏi với `checklist` → mã `HD-`; `chuyenvien.an` đọc chi tiết: `source` là `tien-kiem` và thân không chứa họ tên đã khai; soạn, `lanhdao.so` duyệt; chuyên viên thêm lựa chọn mang `from` và quy tắc vào bản nháp quy tắc, trình, Lãnh đạo duyệt gói; `GET /public/checklists/<mã>` → `outcome` là `thieu` và `recheckedAt` khác rỗng; `GET …/pdf` → 200, `application/pdf`. Bước phụ thuộc mô hình (đề xuất tự sinh) chỉ in `ok`/`FAIL` mềm như các bước phụ thuộc mô hình hiện có.
- [ ] **Step 2:** Thêm e2e trình duyệt `the loop closes: a second citizen with the same case is told what is missing without any officer` (dùng dữ liệu bước 1 để lại).
- [ ] **Step 3:** Thêm vào bộ chấm ít nhất 10 câu trả lời mẫu cho 7.4 (`answers: [{ id, question, answer, articles, source }]`) và số đo «tỉ lệ đề xuất qua được `validateRuleSet` và `quoteIn`»; chạy `./scripts/eval-precheck.sh` và cập nhật `docs/danh-gia-tien-kiem.md`, README.
- [ ] **Step 4:** Tài liệu: README (mô tả Tầng 2, mục cài đặt nếu có đổi, giới hạn đã biết, số đo), `docs/architecture.md` (bảng `checklists` mới, bốn route `/public/precheck`, hai móc kiểm lại), hai hướng dẫn của Sở (chip «Từ tiền kiểm», thẻ lựa chọn mới), dòng `./scripts/eval-precheck.sh` trong bảng của `CONTRIBUTING.md`, `docs/demo/kich-ban-tien-kiem.md` theo ba lượt của thiết kế mục 9. Mọi lệnh trong tài liệu chạy đúng như viết.
- [ ] **Step 5:** Bộ kiểm đầy đủ: `cd app && npm test && npm run lint`, `uvx reuse lint`, `./scripts/test-sql.sh`, `./scripts/smoke.sh`, `./scripts/e2e.sh`, `./scripts/e2e-browser.sh`. Kỳ vọng: tất cả đạt; chỗ không đạt ghi nguyên văn vào PR.
- [ ] **Step 6:** Commit `test: cover the pre-check loop end to end` và `docs: describe the pre-check of a citizen's file`; PR, merge.

---

## Ngoài kế hoạch này

- Các đợt V0 đến V6 của thiết kế trực quan (kế hoạch riêng của người làm phần Sở).
- Hạn 17:00 06/12 và việc có được đổi repo sau hạn hay không (thiết kế mục 14): nhóm quyết; kế hoạch này không tự cắt đợt nào.
- Tiền kiểm cho thủ tục khác 1.004873: có ngay khi thủ tục đó có tờ khai và quy tắc đã duyệt, không cần code thêm.
