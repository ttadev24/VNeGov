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
# M05 Đợt 2 Khung ba cột, nhập theo mã, rào chắn nhánh, xuất bản có chữ ký: kế hoạch thực hiện

**Goal:** Cán bộ Sở mở Xưởng và thấy ba cột Nguyên liệu / Thủ tục / Người dân sẽ thấy cùng chân trang luôn hiện. Gõ mã thủ tục thì Xưởng điền sẵn giá trị quốc gia nguyên văn và báo căn cứ nào chưa có trong kho điều luật. Nhánh xác minh được kiểm với trần thời hạn quốc gia. Xuất bản trả về bảng kết quả có chữ ký.

**Architecture:** Toàn bộ trạng thái bản nháp vẫn ở `DesignerPage` (`thiet-ke/page.js`). JSX được tách thành các thành phần cột nhận props và callback. Hàm thuần của Xưởng nằm ở `app/web/lib/workshop.js` (có test `node:test`). Phía BFF:
- khoá quốc gia tùy chọn `x:verificationTime` ở `layers.js`, do `flowErrors`/`flowRules` kiểm;
- `GET /api/designer/lookup/:code` đọc gói quốc gia đã giữ (`obtainNational`) hoặc ảnh chụp đi kèm (`app/data/snapshots/services/`, đọc một lần lúc dựng app), rồi khớp căn cứ với kho điều luật;
- `store.release` trả thêm tên tệp, sha256, bản quốc gia làm nền và chữ ký.

**Tech Stack:** Node 22 ESM + Fastify (`app/server`), PostgreSQL + PostgREST, Next.js xuất tĩnh (`app/web`), `node:test`. Không thêm thư viện.

**Spec:** `docs/design/2026-11-09-xuong-ba-cot-design.md` (ràng buộc; Q1–Q12 ở mục 2 là các quyết định đã chốt). Khảo sát mã: `.superpowers/survey-d2.md` (không nằm trong kho).

**Thứ tự.** Mỗi tác vụ ghi dòng «Phụ thuộc». Các tác vụ sửa `thiet-ke/*.js` chạy tuần tự T2 → T3 → T4 → T6 → T8 → T10 → T14 → T16, vì cùng sửa `page.js`, `Workshop.js`, `WorkshopFooter.js`. Các tác vụ sửa `web/lib/workshop.js` cũng tuần tự: T5 → T9 → T13 → T16. Tác vụ máy chủ T7 → T8 → T11 → T12 → T15 chạy song song được với nhánh web cho tới khi gặp phụ thuộc. Không chạy hai tác vụ cùng sửa một tệp trong hai worktree song song.

**Gợi ý chia PR** (người điều phối quyết): khung (T1–T6), rào chắn nhánh (T7–T10), nhập theo mã (T11–T14), xuất bản (T15–T16), tài liệu và e2e (T17–T20).

## Global Constraints

- **Header giấy phép.** Mỗi tệp nguồn mới mở đầu bằng khối header đầy đủ của dự án (như đầu tệp này), đúng cú pháp chú thích của tệp, không có chú thích mô tả tệp sau header. Không viết thẻ giấy phép SPDX ở chỗ nào khác ngoài header.
- **REUSE.** JSON-LD đã được `REUSE.toml` phủ (`**/*.jsonld`), nên dữ liệu ảnh chụp không cần mục mới; chỉ chạy `uvx reuse lint` để kiểm.
- **Trước mỗi commit** phải đạt `uvx reuse lint`, `cd app && npm test`, `cd app && npm run lint`, cộng `cd app && npm run build` khi tác vụ đụng `app/web`. `web/` và `server/` không import lẫn nhau. Bộ test phải đạt trên Node 22 (CI dùng Node 22): test không được giữ handle (timer, watcher, socket chưa đóng), vì như thế là treo.
- **Commit.** Thông điệp `<type>: <description>` tiếng Anh, một thay đổi mỗi commit. Không `Co-authored-by`, không dấu vết công cụ AI trong mã, chú thích, tài liệu, thông điệp commit hay dữ liệu. Các tác vụ không push, không mở PR.
- **Ngôn ngữ và kiểu mã.** Tài liệu dự án tiếng Việt; định danh và chú thích mã tiếng Anh; chữ trên giao diện tiếng Việt. JavaScript ESM, 2 dấu cách, không dấu chấm phẩy, nháy đơn. Chú thích nói vì sao, không nói cái gì.
- **Giao diện.** Mọi thay đổi giao diện theo `DESIGN.md`. T1 cập nhật `DESIGN.md` trước, các tác vụ web dùng đúng tên lớp ở đó. Chỉ đổi bố cục, giữ token và phông hiện có (Q1).
- **CHANGELOG.** Thay đổi người dùng thấy được ghi vào `CHANGELOG.md` mục `[Unreleased]` trong cùng commit của tác vụ; T17 chỉ gọt lại.
- **Dữ liệu pháp lý.** Không bịa dữ liệu pháp lý. Đợt này không tạo dữ liệu cho 2.000635 (Q4). Ảnh chụp chỉ chép giá trị của thủ tục đã có trong `app/data/services/`.
- **Hard stops: dừng và hỏi trước khi làm.**
  - Thêm, gỡ hay nâng phụ thuộc (npm, ảnh Docker, mô hình, phông, bộ dữ liệu).
  - Sửa `compose*.yml`, `Dockerfile`, CI, hook, quyền hay cấu hình Claude. Thư mục `app/data/snapshots/` đã nằm trong ảnh nhờ `COPY data ./data` (`app/Dockerfile:50`), nên không cần sửa Dockerfile.
  - Đọc, in hay ghi tệp `.env*`.
  - Đụng máy `gx10`, OpenBao, `upgrade-guest` hay việc nâng khách.
- **Docker** chỉ chạy stack thử `hcm`: `ENV_FILE=.env.hcm`, `docker compose --env-file .env.hcm …`, project `hcm`. Không đụng stack `vnegov`. Không `down -v`. `scripts/test-federation.sh` dựng ba stack và **xoá dữ liệu** `hcm` và `dong-nai`, nên chỉ chạy sau khi người điều phối đồng ý (T19).
- **Test.** Test bằng `node:test`. Nền tảng giả (`fakePlatform`) và PKI là fixture sẵn có. Không làm yếu assertion có sẵn, không xoá test; hành vi mới thì thêm test mới. Giữ nguyên test `layers.test.js:313-320` («nhánh 12 giờ trên P1D vẫn qua» khi không có trần).

## Review Focus

Những điều spec ngụ ý mà dễ làm người dùng vấp nhất. Mỗi dòng có test ở tác vụ sở hữu.

1. **Công thức trần nhánh.** Trần là thời hạn của **cả hồ sơ khi có xác minh**: tổng giờ đường chính + giờ nhánh ≤ `hoursOf(x:verificationTime)` (P5D của 1.000894 = 37,5 giờ = 7,5 + 30, khớp «không quá 05 ngày» cho cả việc). Câu lỗi vẫn theo dạng spec «Nhánh xác minh X giờ, tối đa Y giờ», với Y = trần trừ giờ đường chính. Có test phân biệt hai cách hiểu: nhánh 31 giờ dưới trần 37,5 nhưng đường chính 7,5 + 31 vượt trần thì bị từ chối (T8).
2. **«Chặn khi lưu» không có nghĩa là từ chối lưu nháp.** `PUT` vẫn lưu mọi bản nháp như cũ (`designer.test.js:484`; tuyến ghi rõ "Full validation happens at publish"). «Bị chặn» là ba việc:
   - cột giữa hiện đỏ và chân trang báo «Rào chắn chưa qua»;
   - `release` từ chối ở bước `guards`;
   - `/readings/:id/apply` (đường áp dụng có lưu của khung đọc) trả 422.
   Không thêm kiểm luồng vào `PUT` (T8, T10).
3. **Chép giá trị quốc gia y nguyên.**
   - Phần điền sẵn ghi đè mọi khoá trong `nationalFields` (`LOCKED_FIELDS` do máy chủ gửi) bằng giá trị trả về, và **xoá** khoá mà gói quốc gia không có, theo cách `takeNational` làm (`page.js:352-355`).
   - Làm vậy vì `blank()` có `'x:processingTimeNote': ''`, một giấy tờ rỗng và `legislation: []`: `''` so với `undefined` cũng bị `provinceFiles` từ chối.
   - `offers` và `legislation` (danh sách mã) được chép khi có.
   - Test ở cả máy chủ (dịch vụ dựng từ kết quả tra cứu qua `provinceFiles` của gói đã giữ, T12) lẫn trang (`fillFromLookup(blank(), …)`, T13).
4. **Tra cứu không cần PKI khi không có gói giữ.**
   - Đầu tiên hỏi `/data/packages` các hàng `quoc-gia` của mã; bước này không cần khoá.
   - Chỉ khi có hàng mới gọi `obtainNational`, vốn gọi `keys()` và trả 503 khi PKI chưa sẵn sàng.
   - Không có gói giữ thì đọc ảnh chụp mà không đụng `keys()`.
   - Hai test riêng: PKI chưa sẵn sàng + gói giữ → 503; PKI chưa sẵn sàng + chỉ ảnh chụp → 200 `source: 'snapshot'` (T12).
5. **Mã đã có hàng vẫn nhận giá trị.** Trả `existing: true` **kèm** `service` và `citations`, không thay chúng. Trên stack `hcm` mọi mã của ảnh chụp đều đã được seed; nếu `existing` cắt ngắn câu trả lời thì e2e và QA không bao giờ thấy dữ liệu ảnh chụp (T12, T18).
6. **Hình dạng chữ ký của bảng kết quả.**
   - `SignatureBlock` đọc `signature.status` và `signature.revocation?.state`.
   - `pkg.signer` lại dùng `path`, còn `revocation` là chuỗi.
   - Tuyến trả `signer` đúng dạng `SignatureBlock` (xem Hợp đồng dùng chung).
   - `sha256` giữ tiền tố `sha256:` như `readPackage` trả (T15, T16).

**Bài học từ Đợt 1** (mỗi tác vụ giao diện tự kiểm các điều này trước khi commit):

1. **Không bao giờ mất một chỗ sửa hay một bản nháp mà không báo.** Hoàn tác trả lại quyết định trước. Bản nháp được giữ. Áp dụng/Lưu bị khoá trong lúc đang sửa. Ở đợt này: điền từ tra cứu không ghi đè ô đã nhập mà không hỏi, có «Hoàn tác»; mã đã có hàng thì hỏi trước khi bỏ bản mới đang nhập; bỏ chọn nhánh rồi chọn lại trước khi lưu thì lấy lại giá trị cũ.
2. **Câu trả lời đến muộn không được rơi vào thủ tục khác.**
   - Kiểm mã và `isNew` trên `latest.current` khi câu trả lời về.
   - Có trạng thái bận (`run`) trong lúc chờ.
   - Huỷ bằng `AbortController` khi đóng, mở thủ tục khác hoặc rời trang.
   - Áp dụng cho tra cứu (T14) và kiểm luồng trực tiếp (T10).
3. **Mỗi kiểm tra phía máy khách mô phỏng một kiểm tra máy chủ phải dùng cùng cách làm sạch** (ký tự rộng 0, NFC) và có test đối chiếu bằng một bảng ca dùng chung ở hai bên. Mẫu đã có: `CLEAN_CASES` ở `web/lib/reader.test.js:785` và `server/readerChecks.test.js:680`. Ở đợt này: mã thủ tục (T12/T13), bước được gắn nhánh (T8/T9).
4. **Lỗi phải thấy được ở mọi khung nhìn và mọi tab, kể cả điện thoại.** Hộp lỗi nằm trên vùng tab. Lưu hoặc xuất bản thất bại thì tiêu điểm chuyển vào hộp lỗi. Lỗi tra cứu hiện ở ngay ô mã.
5. **Vùng live: một dòng polite, không dồn dập.** Dòng rào chắn ở chân trang là vùng live duy nhất mới thêm. Nó chỉ đổi khi trạng thái đổi. Các dòng ngân sách giờ không phải vùng live.
6. **Kiểm trên trình duyệt thật tìm ra lỗi bố cục mà unit test không thấy** (thanh điều hướng dính che tiêu điểm, glyph rơi dòng trong flex-wrap): T20 ở 1280 và 390 px.
7. **Không bao giờ hiện trạng thái xanh cho một kết quả rỗng.**
   - Tra cứu không có căn cứ nào thì không xanh.
   - Chưa có kết quả `flow-check` (đang kiểm, lỗi, hoặc kết quả của bản nháp cũ) thì không có «Rào chắn đã qua».
   - Đếm 0 phường hoặc không đọc được danh sách phường thì nút chỉ ghi «Xuất bản».
   - Phản hồi xuất bản thiếu `sha256` thì không hiện bảng kết quả xanh.

## Hợp đồng dùng chung

Các tác vụ sau dùng đúng các tên này.

**Khoá quốc gia `x:verificationTime`** (T7):
- Chuỗi ISO 8601 mà `hoursOf` của `layers.js` quy ra giờ được (`DURATION` của `layers.js`: tuần, ngày, giờ).
- Tùy chọn. Vắng nghĩa là nhánh không có trần, như cũ.
- Thuộc lớp quốc gia: nằm trong `THU_TUC_KEYS`, nằm trong `FIELDS` với `layer: 'national'` và nhãn `Thời hạn khi xác minh`, nên tự vào `LOCKED_FIELDS` và tỉnh không đổi được.
- Có mặt mà không quy ra giờ được thì bị từ chối: `layerErrors` báo `thu-tuc.yaml x:verificationTime: phải là thời hạn ISO 8601 quy ra giờ được, ví dụ P5D`, `validateService` báo `Thời hạn khi xác minh phải theo ISO 8601 quy ra giờ được, ví dụ P5D`. Không bao giờ coi giá trị như vậy là «không có trần».

**Rào chắn nhánh** (T8):
- Chữ ký hàm: `flowErrors(flow, processingTime, xacMinh, verificationTime)` và `flowRules(flow, processingTime, xacMinh, verificationTime)`.
- Khi `cap = hoursOf(verificationTime)` khác `null`, có nhánh là bản ghi với `so_gio` hợp lệ, mọi bước đúng dạng giờ, và `main + so_gio > cap` (`main` là tổng giờ đường chính), thì báo lỗi:
  `Nhánh xác minh ${so_gio} giờ, tối đa ${max(0, cap - main)} giờ (thời hạn khi xác minh ${cap} giờ, đường chính đã dùng ${main} giờ)`.
- `flowRules` thêm `{ id: 'branch-hours', ok }` **chỉ khi** `cap !== null`. `ok` là true khi không có nhánh, hoặc giờ sai dạng (đã có câu lỗi riêng), hoặc `main + so_gio <= cap`.

**`POST /api/designer/flow-check`**:
- Thân yêu cầu nhận thêm `verificationTime` (chuỗi tùy chọn, tối đa 200 ký tự như `processingTime`).
- Trả `{ errors, rules, totalHours, limitHours, branchHours, branchLimitHours }`: `branchHours` là `xacMinh.so_gio` khi là số hữu hạn, còn lại `null`; `branchLimitHours` là `hoursOf(verificationTime)` hoặc `null`.

**Ngữ cảnh áp dụng của khung đọc:** `context.verificationTime` (chuỗi tùy chọn) đi từ `ReadFrom` qua `flowCheckBody` và `flowContext` (`readings.js`) tới `flowErrors`.

**`GET /api/designer/lookup/:code`** (T12): chỉ vai `designer`, 30 lần mỗi phút mỗi người dùng.
- 200:

  ```text
  { code, source: 'national'|'snapshot'|'row', locked: boolean, ref: string|null, reviewed: boolean,
    nationalFields: LOCKED_FIELDS,
    service: { '@type', identifier, name, …mọi khoá thu-tuc.yaml của gói, legislation: [mã Điều] },  // khoá vắng thì không có
    citations: [{ id, status: 'ok'|'missing'|'replaced', label: string|null, replacedBy: string|null }],
    existing: boolean, status: 'nhap'|'xuat-ban'|null,
    current: <draft ?? jsonld của hàng> }  // chỉ khi existing
  ```

  - `national`: `locked: true`, `ref` là ref của gói quốc gia giữ cao nhất, `reviewed` là `tham_dinh` của manifest.
  - `snapshot`: `locked: false`, `ref: null`, `reviewed: false`.
  - `row` (Q12, sửa sau T12): mã chỉ có hàng `services`, không có gói giữ hay ảnh chụp. `locked: false`, `ref: null`, `reviewed: false`, `service` là `draft ?? jsonld` của hàng; `citations` chỉ khớp các mã chuỗi trong `legislation` của hàng.
  - Có hàng thì luôn `existing: true` và có `current`; có gói hoặc ảnh chụp thì `service` vẫn là giá trị quốc gia.
  - `label` có dạng `${số văn bản} – Điều N. ${tiêu đề}` (Phụ lục thì `– Phụ lục.`) như `rememberArticles` của trang; `null` khi `missing`.
- 400: `Mã thủ tục không hợp lệ`.
- 404 (chỉ khi không có hàng, gói giữ hay ảnh chụp): `Mã ${code} không có trong gói quốc gia đã giữ hay ảnh chụp đi kèm. Hãy nhập tay, hoặc lấy gói quốc gia về ở Kho.`
- 503: chỉ khi có gói giữ mà PKI chưa sẵn sàng, câu `Kho khoá chưa sẵn sàng nên chưa kiểm được chữ ký của gói quốc gia đã giữ; thử lại sau ít phút`.
- 401/403/429: như các tuyến designer khác.

**Ảnh chụp đi kèm** (T11):
- Thư mục `app/data/snapshots/services/`, mỗi thủ tục một tệp `<mã>.jsonld`.
- Tệp chỉ chứa `@type`, `identifier`, `name` và các khoá của `THU_TUC_KEYS` (cùng `x:verificationTime` khi có), chép nguyên giá trị từ `app/data/services/<mã>.jsonld`.
- Ba tệp: `1.000894`, `1.004873`, `2.000815`.
- `seed` không đọc thư mục này. Đây cũng là chỗ «chỉ quốc gia» mà M06 đặt 2.000635 (Q4).
- Hàm đọc: `readSnapshots(dir = SNAPSHOT_DIR) -> Map<code, service>` trong `app/server/snapshots.js`, đọc đồng bộ.
  - Thư mục không có → `Map` rỗng (chỉ bắt `ENOENT`).
  - Tệp sai dạng thì ném `Error` nêu tên tệp: `identifier` khác tên tệp, sai `CODE`, `name` rỗng, `legislation` không phải danh sách chuỗi, `processingTime` không phải chuỗi.
  - `buildApp` nhận `deps.snapshots` cho test, mặc định `readSnapshots()`. Giá trị này truyền vào `createPackageStore({ …, snapshots })`.

**Kết quả xuất bản** (T15): `POST /api/designer/services/:code/publish` và `store.release` trả `{ code, processKey, ref, file, sha256, basedOn, signer }`.
- `file` là `fileNameOf(ref)` (tải ở `/packages/<file>`).
- `sha256` là `pkg.sha256` (`sha256:<64 hex>`).
- `basedOn` là `manifest.dua_tren.quoc_gia` hoặc `null`.
- `signer` là `{ status: 'chung-thu', cn, chain, notAfter }` hoặc `{ status: 'dau-van-tay', fingerprint }`, cộng `revocation: { state }` khi `pkg.signer.revocation` có giá trị. Hàm chuyển là `signatureOf(signer)` trong `packageStore.js`.
- `install` trả thêm đúng các trường này để `release` dùng lại.

**`app/web/lib/workshop.js`** (hàm thuần, không React; test ở `workshop.test.js`):
- T5: `blank()` (chuyển từ `page.js`), `FLOWABLE_TYPE`, `fieldsAsForm(xFields)`, `feeText(price)`, `deadlineText(iso)`.
- T9: `draftCheckBody(s)`, `budgetLines(check, s)`, `branchSteps(flow)`, `gateState(...)`.
- T13: `lookupCode(text)`, `isUntouched(s)`, `fillFromLookup(draft, lookup)`, `lookupSummary(lookup)`.
- T16: `wardsText(areas)`, `publishRows(result, areas)`.

**Lớp CSS** (T1 đặt trong `DESIGN.md`): `.workshop`, `.workshop-col`, `.workshop-tabs`, `.workshop-slot`, `.workshop-foot`, `.phone-frame`, `.flow-chips`, `.flow-chip`, `.branch-row`, `.budget`, `.publish-result`.

---

### Task 1: `DESIGN.md` cho Xưởng ba cột

Mức: cheap. Docker: không.

Phụ thuộc: không.

**Files:**
- Modify: `DESIGN.md` (mục 6 Components: mục con mới "Service workshop" ngay sau "Source comparison"; mục 10 Screens: dòng "Service workshop" ở `DESIGN.md:472`)

- [ ] **Step 1:** Viết mục con "Service workshop":
  - Câu mở đầu nói màn hình dùng để làm gì (dựng một thủ tục từ nguyên liệu, thấy ngay người dân sẽ thấy gì, rồi xuất bản thành gói có chữ ký).
  - Bảng lớp CSS như ở Hợp đồng dùng chung.
  - Bảng bố cục:
    - từ 1024px: `.workshop` là lưới `grid-template-columns: minmax(16rem, 1fr) minmax(24rem, 1.6fr) minmax(16rem, 1fr)`, `gap: 24px`, nằm trong `#app` như hiện nay;
    - dưới 1024px: một cột với `.workshop-tabs` «Nguyên liệu / Thủ tục / Xem trước» theo mẫu Tabs (`role="tablist"`, `role="tab"`, `aria-selected`, phím ←/→, tab ẩn dùng `hidden`).
  - Thứ tự Tab theo thứ tự cột rồi tới chân trang.
- [ ] **Step 2:** Mô tả từng vùng:
  - **`.workshop-slot`** (cột Nguyên liệu): thẻ `.card` có tiêu đề, một hành động phụ và một dòng kết quả. Trạng thái `data-state` là `empty`, `done` (✓ `--success-700`), `warn` (! `--warning-700`) hoặc `error` (✕ `--brand-600`), luôn có chữ đi kèm. Ba ô theo thứ tự: «Mã thủ tục» (ô mã, nút «Tra mã», dòng tóm tắt, danh sách căn cứ chưa có trong kho), «Quy trình nội bộ» (nút «Đọc từ tài liệu» kiểu flow, dòng nguồn gốc), «Mẫu tờ khai» (kiểu form). Danh sách giấy tờ nằm dưới ba ô.
  - **Cột Thủ tục** theo thứ tự: cảnh báo khác lớp quốc gia; Thông tin chung; Nơi nộp; Biểu mẫu; Luồng; Căn cứ pháp lý. Căn cứ đặt dưới thanh ngân sách giờ theo Q7. Dòng trạng thái căn cứ của tra cứu nằm ở ô Mã thủ tục.
  - **`.flow-chips` / `.flow-chip`**: mỗi bước là một chip `--radius-card`, viền `--ink-200`, gồm số thứ tự, tên, vai và ô số giờ. Mũi tên giữa các chip là chữ `→` với `aria-hidden`. Chip xuống dòng được, không cuộn ngang ở 390px, và không để mũi tên đứng lẻ đầu dòng: mũi tên nằm trong chip đứng trước nó.
  - **`.branch-row`**: viền nét đứt 1px `--ink-200`, gồm hộp chọn «Có nhánh xác minh», chọn «Gắn vào bước» (các bước Công chức trước bước ký) và ô giờ bước 0,5.
  - **`.budget`**: hai dòng chữ, mỗi dòng có một thanh mảnh theo màu trạng thái và luôn có chữ đi kèm. «Đường chính: X / Y giờ». «Khi xác minh: X / Z giờ», hoặc «Khi xác minh: thêm B giờ, không tính vào thời hạn đường chính», hoặc «Không có nhánh xác minh». Màu `ok` chỉ khi đã có kết quả kiểm cho đúng bản nháp; khi đang kiểm thì `info` kèm «Đang kiểm…». Hai dòng này không phải vùng live.
  - **`.phone-frame`** (cột Xem trước, tiêu đề «Người dân sẽ thấy»): khung rộng tối đa 360px, `--radius-hero`, viền 8px `--ink-800`, nền trắng, cao tối đa `calc(100dvh - var(--reader-offset) - 6rem)`, cuộn riêng. Khung có `inert`, nên không nhận tiêu điểm và không được đọc to; mọi thông tin trong khung đều có ở cột giữa. Nội dung: tên, mã, lệ phí, thời hạn, giấy tờ, các ô của tờ khai.
  - **`.workshop-foot`**:
    - `position: sticky; bottom: 0`, nền trắng, viền trên 1px `--ink-200`, cao tối thiểu 56px;
    - trái: «Quay lại danh sách» (link); giữa: một dòng trạng thái rào chắn (vùng live polite duy nhất của Xưởng, ✓/✕/! kèm chữ); phải: «Lưu nháp» (phụ) và «Xuất bản cho N phường» (chính, đỏ, nút chính duy nhất của màn hình), còn khung xác nhận nằm ngay trong chân trang;
    - `:root:has(.workshop-foot) { scroll-padding-bottom: 5rem }` để chân trang không che tiêu điểm (WCAG 2.4.11).
  - **Khung đọc tài liệu khi mở** (Q2): `.workshop[data-reading]` ẩn ba cột (`hidden`, vẫn giữ trong DOM) và cho khung đọc trải hết chiều rộng. `--reader-offset` cộng thêm chiều cao chân trang để hai ô của khung đọc không nằm dưới chân trang. Đóng khung thì tiêu điểm về nút đã mở nó ở ô trái.
  - **`.publish-result`**: vùng có tiêu đề «Đã xuất bản», nằm trên vùng tab nên thấy ở mọi tab. Gồm danh sách `dl`: gói (ref), tệp kèm liên kết tải, sha256 (mono, tự xuống dòng), dựa trên bản quốc gia, số phường nhận, hiệu lực từ. Dưới đó là `SignatureBlock`. Có nút «Đóng».
  - **Lỗi**: hộp `.error[role=alert]` nằm trên vùng tab. Lưu hoặc xuất bản thất bại thì tiêu điểm chuyển vào hộp (`tabIndex=-1`).
- [ ] **Step 3:** Mục 10 Screens: sửa dòng "Service workshop" thành «Ba cột Nguyên liệu / Thủ tục / Xem trước trong một khung, ba tab dưới 1024px, chân trang cố định có rào chắn và nút xuất bản, chip bước và thanh ngân sách giờ theo màu trạng thái».
- [ ] **Step 4:** `uvx reuse lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `docs: design the three-column service workshop`.

---

### Task 2: Tách các phần của biểu mẫu ra khỏi `page.js` (không đổi hành vi)

Mức: standard. Docker: không.

Phụ thuộc: không.

**Files:**
- Create: `app/web/app/(main)/thiet-ke/FormParts.js` (`numberOf`, `keyOf`/`edited`, `useSortable`, `Order`, `LOCKED_NOTE`, `LOCKED_LABELS`, `ON_FORM`, `labelOf`, `same`, `shown`, `Locked`, `DocumentList`, `FieldList`), `app/web/app/(main)/thiet-ke/FlowList.js`, `app/web/app/(main)/thiet-ke/Reading.js` (`ReadFrom`, `Applied`, `MadeFrom`, `Provenance`, `READ_KINDS`, `PART`, `UNIT`, `appliedElsewhere`, `FIELDS_CHANGED`)
- Modify: `app/web/app/(main)/thiet-ke/page.js`

**Interfaces:**
- Produces: các export cùng tên, cùng props như hiện có ở `page.js:29-323`. `page.js` chỉ còn `STATUS`, `JURISDICTIONS`, `CODE`, `blank` và `DesignerPage`.

- [ ] **Step 1:** Chuyển nguyên văn từng khối sang tệp mới (chép, không viết lại): mỗi tệp có header, dòng đầu `'use client'` như `DocReader.js`, và chỉ import những gì nó dùng. Giữ mọi chú thích sẵn có đi theo mã của nó. `WeakMap` khoá danh sách (`keys`, `nextKey`) chỉ sống ở `FormParts.js`.
- [ ] **Step 2:** `page.js` import các tên đó. Chạy `git diff --stat` và đọc diff của `page.js`: kỳ vọng chỉ thấy các khối bị xoá và các dòng import, phần `DesignerPage` không đổi một ký tự.
- [ ] **Step 3:** `cd app && npm test && npm run lint && npm run build`. Kỳ vọng PASS.
- [ ] **Step 4: Commit** `refactor: move the designer form parts out of the page`.

---

### Task 3: Ba cột và khung đọc trải rộng

Mức: most capable (đổi bố cục một trang lớn; tiêu điểm, xác nhận và khung đọc không được hỏng). Docker: không.

Phụ thuộc: T1, T2.

**Files:**
- Create: `app/web/app/(main)/thiet-ke/Workshop.js` (`Workshop`, `IngredientsColumn`, `BuildColumn`, `PreviewColumn` tạm), `app/web/app/(main)/thiet-ke/WorkshopFooter.js`
- Modify: `app/web/app/(main)/thiet-ke/page.js`, `Reading.js`, `FlowList.js`, `app/web/app/globals.css`, `CHANGELOG.md`

**Interfaces:**
- Consumes: T1 (tên lớp), T2 (các phần).
- Produces:
  - `<Workshop reading reader ingredients build preview footer />`: `reading` là `'flow'|'form'|null`; khi khác `null`, các cột nhận `hidden` và `reader` (phần tử `DocReader`) được vẽ trong vùng trải rộng.
  - `<ReadButton kind s open setOpen />` (tách từ `ReadFrom`): nút mở cùng hiệu ứng trả tiêu điểm hiện có.
  - `<WorkshopFooter asking busy … />`: chứa nguyên khối xác nhận và `.actions` của `page.js:640-673`.

- [ ] **Step 1:** Trong `Reading.js`, tách `ReadFrom` thành:
  - `ReadButton`: nút, câu «Nhập mã thủ tục trước khi đọc tài liệu», `ref` và `useEffect` trả tiêu điểm (`Reading.js`, nguồn `page.js:152-161`). Vẫn về `d-code` khi nút bị tắt.
  - `readerFor(kind, s, onClose, onApply)`: dựng `context` như cũ và trả `<DocReader …/>`.

  Vì các cột chỉ bị `hidden` chứ không gỡ khỏi DOM, `ref` của nút sống qua lúc khung đọc mở, nên luật trả tiêu điểm cũ vẫn đúng.
- [ ] **Step 2:** `Workshop.js` dựng `<div className="workshop" data-reading={reading ?? undefined}>` gồm ba `section.workshop-col`, mỗi cột có `aria-labelledby` trỏ tới tiêu đề `h3` của nó («Nguyên liệu», «Thủ tục», «Người dân sẽ thấy»), cộng vùng khung đọc. Trong `page.js`, chia JSX của form (`page.js:536-675`) vào ba cột theo T1 Step 2. Ô `d-code` chuyển vào ô «Mã thủ tục» và giữ nguyên `id`, thuộc tính, `readOnly`. Hai `ReadButton` cùng `Applied` và `MadeFrom` của mỗi loại nằm ở ô «Quy trình nội bộ» và ô «Mẫu tờ khai», còn `Provenance` ở ô «Quy trình nội bộ». Bỏ props `reader`/`applied`/`source` khỏi `FlowList` và `FieldList`. `PreviewColumn` tạm hiện khung `.phone-frame` với tên thủ tục (T6 làm đủ). Một `<form onSubmit={preventDefault}>` vẫn bọc cả ba cột và chân trang, để Enter không bao giờ xuất bản.
- [ ] **Step 3:** `WorkshopFooter.js` nhận nguyên khối xác nhận và `.actions` (chữ, nút, `role="alertdialog"` như cũ) và nằm cuối form, sau `Workshop`. Việc làm cố định để T4.
- [ ] **Step 4:** CSS trong `globals.css`:
  - `.workshop` là lưới từ `@media (min-width: 1024px)`; dưới 1024px tạm xếp chồng (tab ở T4);
  - `.workshop[data-reading] > .workshop-col { display: none }` và `.workshop[data-reading] .workshop-reader { grid-column: 1 / -1 }`;
  - `.workshop-slot`, `.phone-frame` theo T1, chỉ dùng biến của `DESIGN.md` mục 3.
- [ ] **Step 5:** Kiểm hành vi cũ bằng `npm run dev` với tài khoản thật **không bắt buộc**; T20 kiểm thật. Đọc lại các luồng sau trên mã:
  - lưu nháp (`save`, `saveDraft`, `refreshRows` không đổi);
  - «Bỏ các thay đổi chưa lưu?» và «Xuất bản thủ tục cho người dân?» vẫn mở đúng chỗ;
  - mở và đóng khung đọc trả tiêu điểm về đúng nút;
  - áp dụng xong thì tiêu điểm vào hộp `Applied`.
- [ ] **Step 6:** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS. CHANGELOG: «Xưởng chia ba cột Nguyên liệu / Thủ tục / Người dân sẽ thấy từ 1024px; khung đọc tài liệu trải hết chiều rộng khi mở».
- [ ] **Step 7: Commit** `feat: lay the designer out in three columns`.

---

### Task 4: Chân trang cố định và ba tab dưới 1024px

Mức: most capable (tiêu điểm, chân trang dính và trợ năng). Docker: không.

Phụ thuộc: T3.

**Files:**
- Modify: `app/web/app/(main)/thiet-ke/Workshop.js`, `WorkshopFooter.js`, `page.js`, `app/web/app/globals.css`

**Interfaces:**
- Produces:
  - `useWide()` trong `Workshop.js`: `matchMedia('(min-width: 1024px)')` có hàm gỡ listener;
  - trạng thái `tab` (`'nguyen-lieu'|'thu-tuc'|'xem-truoc'`) trong `Workshop`; mở thủ tục mới thì bắt đầu ở `nguyen-lieu`, thủ tục đã có thì ở `thu-tuc`;
  - `errorBox` ref ở `page.js`.

- [ ] **Step 1:** Chân trang: `.workshop-foot` dính đáy theo T1. `:root:has(.workshop-foot)` đặt `scroll-padding-bottom`. `.workshop[data-reading]` đặt `--reader-offset` cộng chiều cao chân trang. Không có cuộn ngang ở 390px; khung xác nhận xuống dòng bên trong chân trang.
- [ ] **Step 2:** Dưới 1024px (`!useWide()`):
  - vẽ `.workshop-tabs` với `role="tablist"`; mỗi `role="tab"` có `aria-selected`, `aria-controls`, `tabIndex` 0 cho tab đang chọn và -1 cho tab khác;
  - ←/→ chuyển tab và tiêu điểm (cùng cách xử lý phím với tab của `.reader-split` trong `DocReader.js`);
  - mỗi cột là `role="tabpanel"` có `aria-labelledby` trỏ vào tab của nó; cột không chọn nhận `hidden`.

  Từ 1024px không vẽ tablist, ba cột cùng hiện. Khi khung đọc mở thì ẩn tablist.
- [ ] **Step 3:** Lỗi thấy được ở mọi tab: hộp lỗi (`page.js:526-531`) nằm trên `Workshop` và có `ref={errorBox} tabIndex={-1}`. `useBusy` đã nhận `onError` (`lib/useBusy.js`); hàm `onError` của trang (`page.js:345`) vừa đặt `errors`, vừa hẹn chuyển tiêu điểm vào `errorBox` sau lần vẽ kế tiếp (`requestAnimationFrame` hoặc một `useEffect` theo `error`). Không đổi `useBusy`.
- [ ] **Step 4:** Chạy danh sách kiểm `DESIGN.md` mục 13 trên mã: một nút chính, có trạng thái tải/lỗi, bàn phím, vùng chạm 44px, `prefers-reduced-motion`.
- [ ] **Step 5:** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS. Bổ sung CHANGELOG (ba tab dưới 1024px, chân trang luôn thấy).
- [ ] **Step 6: Commit** `feat: keep the workshop footer in view and use tabs on small screens`.

---

### Task 5: Hàm thuần xem trước (`web/lib/workshop.js`, phần 1)

Mức: cheap. Docker: không.

Phụ thuộc: T2.

**Files:**
- Create: `app/web/lib/workshop.js`, `app/web/lib/workshop.test.js`
- Modify: `app/web/app/(main)/thiet-ke/page.js` (import `blank` từ thư viện)

**Interfaces:**
- Produces:
  - `blank()`: chuyển nguyên văn từ `page.js:31-36`.
  - `FLOWABLE_TYPE = { text: 'string', number: 'long', date: 'date', choice: 'enum', file: 'string' }` (cùng bảng với `designer.js:33`).
  - `fieldsAsForm(xFields) -> { form: [{ id, name, type, required, writable: true, enumValues? }], fileFields: string[] }`:
    - `id` rỗng thành `truong-${i + 1}`;
    - `label` rỗng thành `(chưa có nhãn)`;
    - kiểu lạ thành `string`;
    - `choice` cho `enumValues: options.map((o) => ({ id: o, name: o }))` (rỗng khi chưa có `options`);
    - `fileFields` là các `id` có `type === 'file'`;
    - đầu vào không phải mảng → `{ form: [], fileFields: [] }`.
  - `feeText(price) -> string`: `0` → `Miễn phí`; số dương → `8.000 đồng` (`toLocaleString('vi-VN')`); khác → `Chưa rõ lệ phí`.
  - `deadlineText(iso) -> string`: `P3D` → `Giải quyết trong 3 ngày làm việc`; `PT4H` → `Giải quyết trong 4 giờ làm việc`; khác → `Thời hạn: ${iso}`; rỗng → `Chưa có thời hạn`.

- [ ] **Step 1: Viết test hỏng** cho từng hàm. Có một ca mỗi kiểu, ca hai trường cùng `id` rỗng (ra `truong-1`, `truong-2`), ca `choice` không có `options`, ca `null`. Bảng `FLOWABLE_TYPE` kèm chú thích «cùng bảng với `app/server/designer.js` FLOWABLE_TYPE, đổi cả hai cùng lúc».
- [ ] **Step 2: Chạy** `cd app && node --test web/lib/workshop.test.js`. Kỳ vọng FAIL (chưa có tệp).
- [ ] **Step 3: Cài.** Trong `page.js`, xoá `blank` cục bộ và import từ `../../../lib/workshop.js`.
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: map draft form fields to the citizen form shape`.

---

### Task 6: Cột Người dân sẽ thấy

Mức: standard. Docker: không.

Phụ thuộc: T3, T5.

**Files:**
- Modify: `app/web/app/(main)/thiet-ke/Workshop.js` (`PreviewColumn`), `app/web/app/globals.css`, `CHANGELOG.md`

**Interfaces:**
- Consumes: `fieldsAsForm`, `feeText`, `deadlineText` (T5), `components/Fields.js`, `domainOf` (`lib/helpers.js`).
- Produces: `<PreviewColumn s />`.

- [ ] **Step 1:** Khung `.phone-frame` có `inert`. Bên trong:
  - `h4` tên (rỗng thì `Tên thủ tục`), `doc-meta` `Mã … · ${feeText(s.offers?.price)} · ${deadlineText(s.processingTime)}`;
  - danh sách giấy tờ, giấy bắt buộc kèm dấu `*`;
  - `<fieldset disabled>` bọc `<Fields fields={form} fileFields={fileFields} values={{}} setValues={() => {}} />`.

  Không có trạng thái cục bộ nào ghi ra ngoài; `Fields` không bao giờ gọi `uploadFile`, vì `inert` cộng `disabled` chặn mọi sự kiện. Câu dưới khung: «Bản xem trước tĩnh; nhập ở cột Thủ tục» (không inert).
- [ ] **Step 2:** `data-domain={domainOf(s.identifier, s.name)}` trên khung để giữ màu lĩnh vực như danh sách. Không cuộn ngang ở 390px: khung rộng `min(100%, 360px)`.
- [ ] **Step 3:** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS. CHANGELOG: «Cột "Người dân sẽ thấy" xem trước tên, lệ phí, thời hạn, giấy tờ và các ô của tờ khai».
- [ ] **Step 4: Commit** `feat: preview what citizens will see in the workshop`.

---

### Task 7: Khoá quốc gia `x:verificationTime`

Mức: standard. Docker: không.

Phụ thuộc: T2.

**Files:**
- Modify: `app/server/layers.js`, `app/server/designer.js` (`validateService`), `app/server/layers.test.js`, `app/server/designer.test.js`, `app/server/seed.test.js`, `app/data/services/1.000894.jsonld`, `docs/spec/goi-thu-tuc/thu-tuc.schema.json`, `app/web/lib/helpers.js` (`LD_LABELS`), `app/web/app/(main)/thiet-ke/FormParts.js` (`LOCKED_LABELS`), `CHANGELOG.md`

**Interfaces:**
- Produces: khoá `x:verificationTime` (Hợp đồng dùng chung), có trong `LOCKED_FIELDS`, `compose().service`, `thu-tuc.yaml` của gói, `lockedValues`, `diffServices`.

- [ ] **Step 1: Viết test hỏng.**
  - `layers.test.js`:
    - `compose` của gói quốc gia có `x:verificationTime: 'P5D'` cho dịch vụ có `'x:verificationTime': 'P5D'`; gói không có khoá thì dịch vụ không có khoá;
    - `layerErrors` (qua `compose`) từ chối `'5 ngày'` và `'P1M'` với câu ở Hợp đồng dùng chung;
    - `LOCKED_FIELDS` chứa `x:verificationTime`;
    - `provinceFiles` từ chối bản nháp đổi `x:verificationTime` khác gói quốc gia (`Thời hạn khi xác minh do lớp quốc gia quy định, tỉnh không được đổi`) và từ chối bản nháp bỏ khoá;
    - `nationalFiles` ghi khoá vào `thu-tuc.yaml`.
  - `designer.test.js`: `validateService` từ chối `x:verificationTime: 'P5'` và nhận `'P5D'`.
  - `seed.test.js`, test mới «a verification ceiling is in the note and fits the sample flow»: mỗi dịch vụ có `x:verificationTime` thì `x:processingTimeNote` chứa `0N ngày làm việc` với N = số ngày của khoá, và `1.000894` có đúng `P5D`.
- [ ] **Step 2: Chạy** `cd app && node --test server/layers.test.js server/designer.test.js server/seed.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài.**
  - `THU_TUC_KEYS` thêm `'x:verificationTime'` sau `'x:processingTimeNote'`.
  - `FIELDS` thêm `{ field: 'x:verificationTime', label: 'Thời hạn khi xác minh', layer: 'national' }` sau dòng `x:processingTimeNote`.
  - `compose` chép `nat['x:verificationTime']`.
  - `layerErrors` kiểm bằng `hoursOf(...) === null`.
  - `validateService` kiểm khi khoá có mặt, bằng `hoursOf` import từ `layers.js`. `designer.js` đã import `defaultFlow` từ `layers.js`, còn `layers.js` không import `designer.js`, nên không sinh vòng import.
  - Dữ liệu: thêm `"x:verificationTime": "P5D"` vào `1.000894.jsonld` sau `x:processingTimeNote`, và không đổi thủ tục khác.
  - `thu-tuc.schema.json`: thêm thuộc tính `x:verificationTime` (`type: string`, mô tả «Thời hạn của cả hồ sơ khi có xác minh, ISO 8601; vắng thì giờ nhánh xác minh không có trần»).
  - Thêm nhãn `Thời hạn khi xác minh` vào `LD_LABELS` và `LOCKED_LABELS`.
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS, kể cả `nationalSource.test.js` và `packageStore.test.js`: khoá tùy chọn nên gói cũ vẫn hợp lệ. Test cũ nào đối chiếu nguyên `LOCKED_FIELDS` hay `THU_TUC_KEYS` bằng một danh sách viết tay thì cập nhật danh sách đó, không nới assertion.
- [ ] **Step 5:** CHANGELOG: «Khoá quốc gia tùy chọn `x:verificationTime`: thời hạn của cả hồ sơ khi có xác minh; 1.000894 nhận P5D theo Luật Hộ tịch Điều 18 khoản 2».
- [ ] **Step 6: Commit** `feat: add an optional national deadline for the verification branch`.

---

### Task 8: Rào chắn nhánh trong luật luồng

Mức: most capable (đảo một quy tắc đã ghi trong tài liệu; mọi đường lưu/xuất bản/áp dụng). Docker: không.

Phụ thuộc: T3 (`readerFor` ở `Reading.js`), T7.

**Files:**
- Modify: `app/server/layers.js` (`branchErrors`, `flowErrors`, `flowRules`, `guardErrors`), `app/server/routes/designer.js` (flow-check), `app/server/routes/readings.js` (`flowContext`, `applyFlow`), `app/web/lib/reader.js` (`RULES`, `flowCheckBody`), `app/web/app/(main)/thiet-ke/Reading.js` (`context.verificationTime`), `app/web/app/(main)/thiet-ke/DocReader.js` (chuyển `context.verificationTime` vào `flowCheckBody`), `app/server/layers.test.js`, `app/server/designer.test.js`, `app/server/routes/readings.test.js`, `app/web/lib/reader.test.js`, `docs/spec/goi-thu-tuc/luong.schema.json`, `docs/design/2026-11-07-luong-nhieu-buoc-design.md`, `CHANGELOG.md`

**Interfaces:**
- Consumes: khoá `x:verificationTime` (T7).
- Produces: chữ ký `flowErrors`/`flowRules` mới, câu lỗi, luật `branch-hours`, các trường flow-check (Hợp đồng dùng chung); `RULES['branch-hours'] = () => ['Khi xác minh vẫn trong thời hạn luật', 'Khi xác minh vượt thời hạn luật']`.

- [ ] **Step 1: Viết test hỏng** (`layers.test.js`, test mới, giữ nguyên test cũ):
  - `defaultFlow('P1D')` (7,5 giờ), nhánh `{ vai: 'cong-chuc', so_gio: 30 }`, `'P5D'` → không lỗi; `so_gio: 30.5` → đúng câu `Nhánh xác minh 30.5 giờ, tối đa 30 giờ (thời hạn khi xác minh 37.5 giờ, đường chính đã dùng 7.5 giờ)`.
  - **Ca phân biệt:** `so_gio: 31` dưới 37,5 nhưng 7,5 + 31 vượt → bị từ chối.
  - Nhánh 12 giờ trên P1D không có trần → không lỗi (ca của `:315` vẫn đúng). Nhánh `so_gio: 'x'` có trần → chỉ câu lỗi dạng giờ sẵn có, không có câu trần.
  - Đường chính vượt `processingTime` và vượt trần → câu tổng giờ cũ cộng câu trần với `tối đa 0 giờ`.
  - `flowRules` không trần → đúng sáu luật cũ (deepEqual danh sách `id`); có trần → thêm `branch-hours` cuối, `ok` false ở ca 31 giờ, true khi không có nhánh.
  - `guardErrors({ service: { …1.000894 với x:flow mặc định, x:xacMinh so_gio 31 }, … })` có câu trần.
  - `designer.test.js` flow-check: trả `branchHours: 31`, `branchLimitHours: 37.5`, `errors` có câu trần; `verificationTime` 201 ký tự → 400 `Mỗi chuỗi tối đa 200 ký tự`; không gửi `verificationTime` → `branchLimitHours: null`.
  - Publish bị từ chối: hàng `9.000003` có `x:verificationTime: 'P5D'`, nhánh 31 giờ → 400, có câu trần trong `errors`, sổ ghi `tu-choi`. Thêm `PUT` cùng bản nháp đó trả 200 (lưu không bị chặn, Review Focus 2).
  - readings apply: `context.verificationTime: 'P5D'` với nhánh 31 giờ → 422 có câu trần; không có `verificationTime` → như cũ.
  - Bảng ca dùng chung `BRANCH_STEP_CASES` (luồng, `buoc`, có hợp lệ không) ở `layers.test.js`: kiểm qua `flowErrors` rằng chỉ bước Công chức trước bước ký mới gắn nhánh được. Có ca luồng không có bước `lanh-dao` (mọi bước Công chức đều hợp lệ cho nhánh) và ca `buoc` vắng. T9 chép bảng này sang `workshop.test.js`.
  - `reader.test.js`: `ruleText({ id: 'branch-hours', ok: false })` là câu tiếng Việt; `flowCheckBody({ …, verificationTime: 'P5D' })` có `verificationTime`, còn không truyền thì không có khoá.
- [ ] **Step 2: Chạy** `node --test server/layers.test.js server/designer.test.js server/routes/readings.test.js web/lib/reader.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài.**
  - Bỏ chú thích `shortcut` ở `layers.js:277`.
  - `flowErrors` tính `main` từ `results` khi mọi bước đúng dạng giờ, rồi gọi kiểm trần sau `branchErrors` khi nhánh không lỗi dạng giờ.
  - `guardErrors` truyền `service['x:verificationTime']`.
  - flow-check đọc `verificationTime` (kiểm độ dài như `processingTime`) và trả hai trường mới.
  - `flowContext` nhận `context.verificationTime` khi là chuỗi (khác chuỗi mà có mặt → `badRequest()`), `applyFlow` truyền vào `flowErrors`.
  - `flowCheckBody` thêm `verificationTime` khi có.
  - Context của `readerFor` thêm `verificationTime: s['x:verificationTime']`.
  - `DocReader` chuyển `context.verificationTime` vào `flowCheckBody`.
- [ ] **Step 4:** Sửa tài liệu cũ nói nhánh «không tính»:
  - `luong.schema.json:4`: «… không tính vào tổng đường chính; khi gói quốc gia đặt `x:verificationTime` thì tổng đường chính cộng giờ nhánh không vượt thời hạn đó»;
  - `luong-nhieu-buoc-design.md:57`: câu tương tự, kèm «(sửa ở M05 Đợt 2)».
- [ ] **Step 5: Chạy** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS. CHANGELOG: «Rào chắn nhánh: luồng có nhánh xác minh vượt thời hạn khi xác minh của gói quốc gia bị từ chối khi xuất bản và khi áp dụng từ tài liệu; flow-check trả `branchHours`, `branchLimitHours`».
- [ ] **Step 6: Commit** `feat: refuse a verification branch over its national deadline`.

---

### Task 9: Hàm thuần cột giữa (`web/lib/workshop.js`, phần 2)

Mức: standard. Docker: không.

Phụ thuộc: T5 (cùng tệp), T8 (trường của flow-check).

**Files:**
- Modify: `app/web/lib/workshop.js`, `app/web/lib/workshop.test.js`

**Interfaces:**
- Consumes: hình dạng flow-check (T8), `vnNumber` (`lib/reader.js`).
- Produces:
  - `draftCheckBody(s) -> { flow, processingTime, xacMinh, verificationTime? }`: `flow` là `s['x:flow'] ?? []`, `xacMinh` là `s['x:xacMinh'] ?? null`, `verificationTime` chỉ có khi `s` có khoá đó.
  - `budgetLines(check, s) -> [{ id: 'main'|'branch', text, tone: 'ok'|'bad'|'info', share: number|null }]`:
    - bản nháp chưa có `x:flow` (thủ tục mới, kể cả sau khi điền từ tra cứu) → một dòng tone `info`, `Luồng mặc định có sau khi lưu nháp`, vì `release` dùng `defaultFlow(processingTime)` cho bản nháp như vậy;
    - `check` là `null` (chưa có kết quả cho bản nháp này) → cả hai dòng tone `info`, `Đang kiểm…`;
    - main: `Đường chính: ${vn(totalHours)} / ${vn(limitHours)} giờ`, `bad` khi vượt, `share = min(100, total/limit*100)`; `limitHours === null` → `Đường chính: ${vn(total)} giờ; thời hạn chưa quy ra giờ được`, tone `info`;
    - branch: không có nhánh → `Không có nhánh xác minh`, tone `info`; có nhánh, không trần → `Khi xác minh: thêm ${vn(b)} giờ, không tính vào thời hạn đường chính`, tone `info`; có trần → `Khi xác minh: ${vn(total + b)} / ${vn(cap)} giờ`, tone `bad` khi luật `branch-hours` của `check` không đạt, còn lại `ok`.
  - `branchSteps(flow) -> [{ ma, ten }]`: các bước `vai === 'cong-chuc'` đứng trước bước `lanh-dao` cuối cùng; luồng chưa có bước `lanh-dao` thì mọi bước Công chức (cùng luật `branchErrors`: chỉ bị từ chối khi `sign >= 0 && at > sign`).
  - `gateState({ check, error, differs, hasFlow }) -> { tone: 'ok'|'bad'|'info', text }`:
    - `!hasFlow` → `info`, `Luồng mặc định có sau khi lưu nháp` (không gọi flow-check với `flow: []`);
    - `error` → `bad`, `Chưa kiểm được luồng: ${error}`;
    - `check` null → `info`, `Đang kiểm luồng…`;
    - `differs.length` → `bad`, `Khác lớp quốc gia: N mục`;
    - `check.errors.length` hoặc có `rule.ok === false` → `bad`, `Rào chắn chưa qua: N lỗi luồng`;
    - còn lại → `ok`, `Rào chắn đã qua`.

- [ ] **Step 1: Viết test hỏng.**
  - `budgetLines(null, s)` không có tone `ok`.
  - Ca 1.000894 (7,5 / 7,5; 37,5 / 37,5 → `ok`) và ca nhánh 31 giờ → `bad`.
  - `gateState` không bao giờ `ok` khi `check` null hoặc có `error` (bài học 7), và không bao giờ `bad` khi `hasFlow` false.
  - `branchSteps` dùng `BRANCH_STEP_CASES` chép nguyên từ `layers.test.js` (T8), kèm chú thích «cùng bảng với app/server/layers.test.js, đổi cả hai cùng lúc»: `buoc` hợp lệ ở máy chủ ⇔ có trong `branchSteps(flow)`. Bảng có ca luồng không có bước `lanh-dao` và ca `buoc` vắng (mặc định bước Công chức đầu tiên, luôn hợp lệ).
  - `draftCheckBody` không có khoá `verificationTime` khi bản nháp không có.
- [ ] **Step 2: Chạy** `node --test web/lib/workshop.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài.**
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: add pure helpers for the workshop flow budget and gate`.

---

### Task 10: Cột giữa: chip bước, hàng nhánh, ngân sách giờ và rào chắn ở chân trang

Mức: most capable (kiểm trực tiếp không đồng bộ, bài học 2, 5, 7). Docker: không.

Phụ thuộc: T4, T9.

**Files:**
- Modify: `app/web/app/(main)/thiet-ke/FlowList.js`, `page.js`, `WorkshopFooter.js`, `FormParts.js` (`ON_FORM`), `app/web/app/globals.css`, `CHANGELOG.md`

**Interfaces:**
- Consumes: `draftCheckBody`, `budgetLines`, `branchSteps`, `gateState` (T9); `POST /api/designer/flow-check` (T8).
- Produces: `check` ở `page.js`: `{ key, code, result } | { key, code, error }`. `key` là `JSON.stringify(draftCheckBody(s))`; một kết quả chỉ được dùng khi `key` và `code` khớp với bản nháp hiện tại.

- [ ] **Step 1:** Kiểm trực tiếp ở `page.js` (chỉ khi bản nháp có `x:flow`; chưa có thì dùng nhánh `hasFlow: false` của T9):
  - `useEffect` theo `key` khi `s` mở, chờ 300 ms rồi `api('/designer/flow-check', { method: 'POST', body, signal })`, theo đúng mẫu `DocReader.js:470-487` (`live`, `clearTimeout`, `controller.abort()` trong hàm dọn);
  - kết quả ghi kèm `key` và `s.identifier`; `AbortError` bị bỏ qua;
  - đóng thủ tục hoặc mở thủ tục khác thì xoá `check`.
- [ ] **Step 2:** `FlowList` mới:
  - `.flow-chips`: mỗi bước một `.flow-chip`, giữ nguyên `id="flow-${i}"` và nhãn của ô giờ để test tay và trình đọc màn hình không đổi;
  - `.branch-row`: hộp chọn «Có nhánh xác minh». Bật thì tạo `{ vai: 'cong-chuc', so_gio: 0 }`, hoặc lấy lại nhánh vừa bỏ, giữ trong `useRef` cho tới khi lưu hoặc đóng (bài học 1). Ô chọn «Gắn vào bước» có «Bước Công chức đầu tiên (mặc định)» (xoá `buoc`) và các `branchSteps`. Ô giờ bước 0,5;
  - `.budget` với hai dòng `budgetLines`, không có `role`;
  - giữ `errors` của `check` (bỏ các câu tổng giờ đã nói ở dòng ngân sách, như `restatedErrors`) dưới dạng danh sách chữ đỏ ngay dưới ngân sách, để luồng sai «hiện đỏ trong cột giữa» (tiêu chí 4);
  - bỏ câu «Lưu nháp để so lại…» (`deadlineChanged`) và vùng `role="status"` cũ của tổng giờ, vì kiểm trực tiếp đã thay chúng.
- [ ] **Step 3:** Ô «Thời hạn khi có xác minh (ISO 8601, nếu luật quy định)» `id="d-vtime"` trong Thông tin chung, cạnh `d-time`: khoá bằng `lockedBy('x:verificationTime', 'd-vtime')` và có `lockNote`. Để trống thì xoá khoá khỏi bản nháp (không lưu `''`). Thêm `x:verificationTime` vào `ON_FORM`.
- [ ] **Step 4:** Chân trang: dòng `gateState({ check, error, differs, hasFlow: Array.isArray(s['x:flow']) })` là `<p role="status">` duy nhất mới thêm, có biểu tượng ✓/✕/… kèm chữ. Chữ chỉ đổi khi `tone` hoặc `text` đổi: giữ chữ cũ trong lúc kiểm lại cùng một bản nháp, không chớp «Đang kiểm» mỗi lần gõ. Nút «Xuất bản» vẫn bấm được: máy chủ là nơi quyết, và lỗi hiện ở hộp lỗi.
- [ ] **Step 5:** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS. CHANGELOG: «Cột Thủ tục hiện các bước dạng chip, hàng nhánh xác minh sửa được và hai dòng ngân sách giờ (đường chính, khi xác minh) kiểm trực tiếp với máy chủ; chân trang báo rào chắn».
- [ ] **Step 6: Commit** `feat: show the flow, its branch and the deadline budget live in the workshop`.

---

### Task 11: Ảnh chụp đi kèm (`app/data/snapshots/services/`)

Mức: standard. Docker: không.

Phụ thuộc: T7 (ảnh chụp phải có P5D).

**Files:**
- Create: `app/data/snapshots/services/1.000894.jsonld`, `1.004873.jsonld`, `2.000815.jsonld`; `app/server/snapshots.js`, `app/server/snapshots.test.js`
- Modify: `app/data/README.md` (mục mới «Ảnh chụp thủ tục quốc gia»)

**Interfaces:**
- Consumes: `THU_TUC_KEYS` (export từ `layers.js` trong tác vụ này), `CODE` (`designer.js`), `readData`, `articleId` (`seed.js`).
- Produces: `SNAPSHOT_DIR`, `readSnapshots(dir = SNAPSHOT_DIR) -> Map<code, service>` (Hợp đồng dùng chung).

- [ ] **Step 1: Viết test hỏng** `snapshots.test.js`:
  - `readSnapshots()` trả đúng ba mã;
  - **test chống lệch:** với mỗi ảnh chụp có tệp cùng mã trong `app/data/services/`, mọi khoá của ảnh chụp `isDeepStrictEqual` với khoá đó ở tệp nguồn, và ảnh chụp không có khoá nào ngoài `@type`, `identifier`, `name`, `THU_TUC_KEYS`;
  - mọi căn cứ có trong `app/data/laws/` và không có `replacedBy`;
  - thư mục tạm (`mkdtempSync` trong `os.tmpdir()`, xoá ở `t.after`): tệp có `identifier` khác tên tệp → ném lỗi nêu tên tệp; `legislation` là chuỗi → ném; thư mục không có → `Map` rỗng.
- [ ] **Step 2: Chạy** `node --test server/snapshots.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài.**
  - Dựng ba tệp bằng `jq` từ tệp nguồn, không gõ tay. Ví dụ: `jq '{"@type", identifier, name, serviceType, provider, offers, processingTime, "x:processingTimeNote", "x:verificationTime", documentsRequired, legislation, "x:jurisdiction", "dcterms:source"} | with_entries(select(.value != null))' app/data/services/1.000894.jsonld > app/data/snapshots/services/1.000894.jsonld`.
  - `export` `THU_TUC_KEYS` ở `layers.js`.
  - `snapshots.js` đọc đồng bộ bằng `readdirSync`/`readFileSync`, không timer và không watcher.
  - `app/data/README.md`: thư mục này là ảnh chụp giá trị quốc gia **chưa thẩm định, không chữ ký**, dùng khi instance không có gói quốc gia đã giữ. `seed` không xuất bản nó. Thủ tục chỉ có ở cấp quốc gia (như 2.000635 của M06) đặt ở đây chứ không đặt trong `services/`, kèm Điều luật và văn bản lệ phí trong `laws/`. Test chống lệch giữ bản chép đúng với `services/`.
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`, `uvx reuse lint`. Kỳ vọng PASS (JSON-LD đã được `REUSE.toml` phủ).
- [ ] **Step 5: Commit** `feat: bundle an unsigned snapshot of national procedure values`.

---

### Task 12: Tra cứu theo mã, máy chủ (`GET /api/designer/lookup/:code`)

Mức: most capable (ràng buộc ngoại tuyến, PKI, chép nguyên văn cho tiêu chí 3). Docker: không.

Phụ thuộc: T11.

**Files:**
- Modify: `app/server/layers.js` (`nationalService`, `citationStatus`), `app/server/packageStore.js` (`lookup`), `app/server/routes/designer.js`, `app/server/index.js` (`deps.snapshots`), `app/server/layers.test.js`, `app/server/designer.test.js`, `CHANGELOG.md`

**Interfaces:**
- Consumes: `readSnapshots` (T11), `obtainNational`, `nationalBase`/`highestBy` (`packageStore.js`), `LOCKED_FIELDS`.
- Produces:
  - `nationalService(national) -> service`: `defined({ '@type': 'GovernmentService', ...nationalOf(national), legislation: list(nat.legislation).map((c) => c.id) })`, so `x:verificationTime` (T7) đi theo `nationalOf`.
  - `citationStatus(ids, articles, laws) -> [{ id, status, label, replacedBy }]`.
  - `store.lookup(code) -> { source, locked, ref, reviewed, service }`, ném `HttpError` 404/503 theo Hợp đồng dùng chung.
  - Tuyến trả JSON đầy đủ của Hợp đồng dùng chung.

- [ ] **Step 1: Viết test hỏng.**
  - `layers.test.js`:
    - `citationStatus` với một Điều có, một Điều `replaced_by` khác null (status `replaced`, `replacedBy` đúng), một mã không có (`missing`, `label: null`), một Phụ lục (`label` có `Phụ lục`);
    - `nationalService(gói quốc gia)` có `legislation` là danh sách mã;
    - **tiêu chí 3:** `provinceFiles({ ...nationalService(pkg), 'x:fields': […], 'x:flow': defaultFlow(p), 'x:issuesCertificate': false }, pkg, articles)` không ném.
  - `designer.test.js` (dùng `app()`, `heldNationalPackage()`; thêm tham số `snapshots` cho `app()` và truyền vào `buildApp`; thêm `articles` tùy chọn cho `fakePlatform` khi cần một Điều `missing`):
    - gói giữ 9.000001: 200 `source: 'national'`, `ref: '9.000001/quoc-gia@1.0.0'`, `locked: true`, `nationalFields` deepEqual `LOCKED_FIELDS`, `service.offers` deepEqual `service().offers`, `service.legislation` deepEqual `['luat-ho-tich-2014/dieu-16']`, `citations[0].status === 'ok'`, `existing: false`;
    - **chuỗi tiêu chí 3 + 5:** từ kết quả đó dựng bản nháp (`fillFromLookup` chưa có ở máy chủ, nên chép tay như T13: các khoá `nationalFields` từ `service`, xoá khoá vắng, thêm `x:fields`, `x:flow`), `PUT ?new=1` 200, rồi `publish` 200 không có lỗi khoá, và bảng `installations` có `national_ref` `9.000001/quoc-gia@1.0.0` (T15 thêm khẳng định `basedOn` vào cùng test này);
    - chỉ có ảnh chụp: `snapshots: new Map([['9.000002', …]])` → `source: 'snapshot'`, `locked: false`, `reviewed: false`;
    - **PKI chưa sẵn sàng**: `app()` hiện không trả instance Fastify, nên cho `app()` nhận thêm tùy chọn `{ pki: null }` (mặc định giữ fixture như cũ) hoặc trả thêm `instance`. Có gói giữ → 503 đúng câu; chỉ ảnh chụp → 200 `snapshot`;
    - căn cứ thiếu trong kho → `missing`, và trang vẫn nhận 200;
    - mã đã có hàng `nhap` → `existing: true`, `status: 'nhap'`, **vẫn có** `service` và `citations`;
    - mã không có ở đâu → 404 đúng câu; `ABC` (sai `CODE`) → 400;
    - không token → 401; vai `citizen` → 403;
    - 31 lần trong một phút → lần 31 là 429, người khác vẫn 200 (theo mẫu test `flow-check` 120 lần, `designer.test.js:639`);
    - bảng ca dùng chung `CODE_CASES` dạng `[raw, cleaned | null]`, có chú thích «cùng bảng với app/web/lib/workshop.test.js, đổi cả hai cùng lúc». Máy chủ chỉ dùng cột thứ hai: mỗi `cleaned` khác `null` không ra 400 (200 hoặc 404); với ca `null`, gửi nguyên `raw` (đã `encodeURIComponent`) thì ra 400.
- [ ] **Step 2: Chạy** `node --test server/layers.test.js server/designer.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài.** `store.lookup(code)`:
  1. `svc = await bffToken()`; `held = gw('/data/packages?code=eq.<code>&layer=eq.quoc-gia&select=version,reviewed')`.
  2. Có `held`: `ref = formatRef(code, NATIONAL.id, highestBy(held).version)`; `try { got = await obtainNational(svc, ref) } catch (e) { if (e.status === 503) throw new HttpError(503, câu ở Hợp đồng dùng chung); throw e }`. Lỗi khác hiện nguyên, không nuốt như `lockedValuesOf`. Trả `{ source: 'national', locked: true, ref, reviewed: got.accepted.manifest.tham_dinh === true, service: nationalService(got.accepted) }`.
  3. Không có `held`: `snapshots.get(code)` → `{ source: 'snapshot', locked: false, ref: null, reviewed: false, service: structuredClone(...) }`. Không gọi `keys()`.
  4. Còn lại: 404.

  Tuyến dùng `designerOnly` và `config: { rateLimit: { max: 30, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } }`. Tuyến kiểm `CODE` trước, đọc song song `law_articles?select=id,law_slug,number,title,replaced_by`, `laws?select=slug,number` và `services?code=eq.…&select=code,status`, rồi ghép `citations`, `existing`, `status`, `nationalFields: LOCKED_FIELDS`.
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS (kể cả trên Node 22: `app()` đóng instance ở `t.after`).
- [ ] **Step 5:** CHANGELOG: «`GET /api/designer/lookup/:code`: điền sẵn giá trị quốc gia nguyên văn (cả lệ phí và căn cứ) từ gói quốc gia đã giữ, hoặc từ ảnh chụp đi kèm chưa thẩm định khi không có gói; báo từng căn cứ có, chưa có hay đã bị thay thế trong kho điều luật; không cần mạng».
- [ ] **Step 6: Commit** `feat: look up a procedure code in held national packages or the bundled snapshot`.

---

### Task 13: Hàm thuần tra cứu (`web/lib/workshop.js`, phần 3)

Mức: standard. Docker: không.

Phụ thuộc: T9 (cùng tệp), T12 (hình dạng phản hồi).

**Files:**
- Modify: `app/web/lib/workshop.js`, `app/web/lib/workshop.test.js`

**Interfaces:**
- Consumes: hình dạng phản hồi tra cứu (T12), `blank()` (T5).
- Produces:
  - `lookupCode(text) -> string | null`: `String(text).normalize('NFC').replace(/[\u200b-\u200d\u2060\ufeff]/g, '').trim()`, rồi `null` khi không khớp `/^[a-z0-9.-]{3,40}$/` (cùng `CODE` của máy chủ).
  - `isUntouched(s) -> boolean`: `JSON.stringify(s) === JSON.stringify({ ...blank(), identifier: s.identifier })`.
  - `fillFromLookup(draft, lookup) -> service`: bản sao sâu của `draft`; với mỗi `f` của `lookup.nationalFields`, có trong `lookup.service` thì `structuredClone`, không có thì xoá; `offers` và `legislation` chép khi có; `identifier` lấy từ `lookup.service.identifier`.
  - `lookupSummary(lookup) -> { tone: 'ok'|'warn', text, missing: [{ id, label }], replaced: [{ id, label, replacedBy }] }`:
    - đầu câu: `Điền từ gói quốc gia ${ref}` hoặc `Điền từ ảnh chụp đi kèm (chưa thẩm định, không chữ ký)`;
    - tiếp theo: `, ${n} giấy tờ, lệ phí, ${m} căn cứ`, cộng `; ${k} căn cứ chưa có trong kho điều luật` và `; ${r} căn cứ đã bị thay thế` khi có;
    - tone `ok` chỉ khi `source === 'national'`, `m > 0` và mọi căn cứ `ok`; còn lại `warn`. `m === 0` thì câu ghi `không có căn cứ nào`.

- [ ] **Step 1: Viết test hỏng.**
  - `CODE_CASES` dạng `[raw, cleaned | null]`, chép nguyên từ `designer.test.js` (T12), kèm chú thích đổi cả hai cùng lúc; ở đây `lookupCode(raw) === cleaned`: `[' 1.000894 ', '1.000894']`, `['1.000894\u200b', '1.000894']`, `['\ufeff2.000815', '2.000815']`, `['ABC', null]`, `['ab', null]`, `['a'.repeat(41), null]`, `['1.000894/x', null]`.
  - **Tiêu chí 3 phía trang:** `fillFromLookup({ ...blank(), identifier: '1.000894' }, kết quả mẫu không có x:processingTimeNote)` thì không còn khoá `x:processingTimeNote`, `documentsRequired` đúng của gói, `legislation` đúng, và `x:fields`/`x:issuesCertificate` của bản nháp giữ nguyên.
  - Kết quả mẫu có `x:verificationTime` → bản nháp có khoá đó.
  - `isUntouched(blank())` true; sửa tên → false.
  - `lookupSummary` không `ok` khi `snapshot`, khi có `missing`, hoặc khi không có căn cứ (bài học 7).
- [ ] **Step 2: Chạy** `node --test web/lib/workshop.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài.**
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: add pure helpers to fill a draft from a code lookup`.

---

### Task 14: Tra cứu theo mã, giao diện, và liên kết sâu `?ma=` từ Kho

Mức: most capable (bài học 1 và 2: không ghi đè thầm lặng, câu trả lời muộn). Docker: không.

Phụ thuộc: T10 (cùng tệp `page.js`/`Workshop.js`), T13.

**Files:**
- Modify: `app/web/app/(main)/thiet-ke/Workshop.js` (ô «Mã thủ tục»), `page.js`, `app/web/app/(main)/kho/page.js` (`:277`), `app/web/app/globals.css`, `CHANGELOG.md`

**Interfaces:**
- Consumes: `lookupCode`, `isUntouched`, `fillFromLookup`, `lookupSummary` (T13), `GET /api/designer/lookup/:code` (T12).
- Produces: trạng thái `looked` ở `page.js`: `{ code, lookup, undo } | null`. `undo` là bản nháp trước khi điền; nó bị xoá khi lưu, đóng, mở thủ tục khác hay tra mã mới.

- [ ] **Step 1:** Ô «Mã thủ tục»:
  - `d-code`, cạnh đó nút phụ «Tra mã»; Enter trong `d-code` cũng tra, có `preventDefault` để không submit;
  - chỉ hiện khi `isNew` và khung đọc đóng; tắt khi `lookupCode(s.identifier)` là `null` hoặc đang bận, kèm câu `Nhập mã dạng 1.000894`;
  - tra bằng `run('Đang tra mã…', …)` với `AbortController` giữ trong `useRef`, bị huỷ ở `close()`, `edit()`, lần tra mới và khi rời trang. `run` của lần tra **chỉ** lấy kết quả và giữ nó. Việc mở hàng, điền hay hỏi (Step 2) làm sau khi `run` đó xong (`await`): `edit` cũng là một `run`, và `run` của trang xoá `notice` lúc bắt đầu (`page.js:361-364`), nên câu «Mã X đã có…» phải đặt **sau** `await edit(row)`.

  Khi câu trả lời về, chỉ dùng nó nếu `latest.current.isNew && lookupCode(latest.current.s.identifier) === code`; nếu không thì bỏ qua và không báo gì.
- [ ] **Step 2:** Có kết quả:
  - **`existing`**: bản mới còn nguyên (`isUntouched`) thì nạp lại `rows`, `edit(row)` và báo `Mã X đã có trong danh sách (Bản nháp/Đã xuất bản), đã mở thủ tục đó thay vì tạo mới.` Ngược lại hiện xác nhận trong trang `asking = 'open-existing'` («Mã X đã có. Mở thủ tục đó? Các ô đã nhập ở thủ tục mới sẽ bỏ.», Tiếp tục sửa / Mở thủ tục đó).
  - **Không `existing`**: còn nguyên thì `setS(fillFromLookup(s, lookup))` và giữ `undo = s`. Ngược lại hỏi `asking = 'fill'` («Thay các ô đã nhập bằng giá trị từ …?», Hủy / Thay).

  Dòng tóm tắt `lookupSummary` dùng `data-state` `done` (`ok`) hoặc `warn`, có nút «Hoàn tác» (`setS(undo)`) và danh sách căn cứ chưa có hoặc đã bị thay thế. Lỗi 404/503/429 hiện ở ngay ô (`data-state="error"`, `role="alert"`) với câu của máy chủ (bài học 4).
- [ ] **Step 3:** Liên kết sâu:
  - lần đầu `rows` tải xong, đọc `new URLSearchParams(window.location.search).get('ma')` (cùng thứ tự: `await edit(…)` xong mới đặt `identifier` và tra) (xuất tĩnh nên không dùng `useSearchParams` ngoài `Suspense`);
  - `lookupCode` hợp lệ: có hàng thì `edit(row)`; không thì `edit(null)`, đặt `identifier` rồi tra ngay (bản còn nguyên nên không hỏi);
  - sau đó `history.replaceState(null, '', '/thiet-ke')` để tải lại trang không làm lại.

  `kho/page.js:277`: `href={`/thiet-ke?ma=${encodeURIComponent(p.code)}`}`.
- [ ] **Step 4:** Chạy danh sách kiểm `DESIGN.md` mục 13 cho ô mới (bàn phím, 44px, chữ kèm biểu tượng, không cuộn ngang ở 390px).
- [ ] **Step 5:** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS. CHANGELOG: «Ô Mã thủ tục ở cột Nguyên liệu: bấm "Tra mã" để điền sẵn từ gói quốc gia hoặc ảnh chụp, có hoàn tác; mã đã có thì mở thủ tục đó; Kho mở Xưởng đúng mã qua `/thiet-ke?ma=`».
- [ ] **Step 6: Commit** `feat: fill a new procedure from its code in the workshop`.

---

### Task 15: Kết quả xuất bản, máy chủ

Mức: standard. Docker: không.

Phụ thuộc: T12 (chuỗi tiêu chí 3 + 5).

**Files:**
- Modify: `app/server/packageStore.js` (`signatureOf`, `install`, `release`), `app/server/designer.test.js`, `app/server/packageStore.test.js` (nếu có assertion trên giá trị trả về của `install`), `CHANGELOG.md`

**Interfaces:**
- Produces: hình dạng kết quả xuất bản (Hợp đồng dùng chung).

- [ ] **Step 1: Viết test hỏng** (`designer.test.js`):
  - publish 9.000001 không nền: `file === '9.000001-hcm-1.0.0.tar.gz'`, `sha256` khớp `/^sha256:[0-9a-f]{64}$/` và bằng `readPackage(files.get('packages/' + file)).sha256`, `basedOn === null`, `signer.status === 'chung-thu'`, `signer.cn` khác rỗng, `signer.chain` là mảng;
  - publish trên gói quốc gia (test hiện có ở `:537`) → `basedOn === '9.000001/quoc-gia@1.0.0'`;
  - chuỗi tiêu chí 3 + 5 của T12 thêm `json().basedOn === '9.000001/quoc-gia@1.0.0'`;
  - `signatureOf({ path: 'dau-van-tay', fingerprint: 'ab' })` → `{ status: 'dau-van-tay', fingerprint: 'ab' }`; có `revocation: 'unknown'` → `revocation: { state: 'unknown' }`.
- [ ] **Step 2: Chạy** `node --test server/designer.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài.**
  - `install` trả thêm `file: fileNameOf(ref)`, `sha256: pkg.sha256`, `basedOn: baseRef`, `signer: signatureOf(pkg.signer)`.
  - `release` trả `{ code, processKey, ref, file, sha256, basedOn, signer }`.
  - Dòng NDJSON cuối của `POST /api/packages/install` có thêm các trường này cũng không sao. Test nào so khớp nguyên giá trị trả về thì cập nhật cho đúng giá trị mới, không nới.
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5:** CHANGELOG: «Xuất bản trả về tên tệp gói, sha256, bản quốc gia làm nền và chữ ký».
- [ ] **Step 6: Commit** `feat: return the signed package details after publishing`.

---

### Task 16: Bảng kết quả xuất bản và số phường

Mức: standard. Docker: không.

Phụ thuộc: T14 (cùng tệp), T15.

**Files:**
- Create: `app/web/components/SignatureBlock.js` (`git mv app/web/app/(main)/kho/SignatureBlock.js app/web/components/SignatureBlock.js`)
- Modify: `app/web/app/(main)/kho/page.js` (import), `app/web/lib/workshop.js`, `app/web/lib/workshop.test.js`, `app/web/app/(main)/thiet-ke/page.js`, `WorkshopFooter.js`, `app/web/app/globals.css`, `CHANGELOG.md`

**Interfaces:**
- Consumes: kết quả xuất bản (T15), `publicApi('/areas')` (`lib/api.js:77`), `fmtDate`.
- Produces:
  - `wardsText(areas) -> string`: mảng dài N > 0 → `Xuất bản cho N phường`; mảng rỗng, `null` hoặc lỗi → `Xuất bản`.
  - `publishRows(result, areas) -> [{ label, value, href? }] | null`: `null` khi thiếu `file` hoặc `sha256`. Các dòng: Gói (`ref`), Tệp (`file`, `href: /packages/${file}`), Mã băm (`sha256`), Dựa trên (`basedOn ?? 'Không có lớp quốc gia'`), Số phường nhận (`N phường` hoặc `Chưa đọc được danh sách phường`).

- [ ] **Step 1: Viết test hỏng** cho `wardsText` (`[]` không bao giờ ra `cho 0 phường`) và `publishRows` (thiếu `sha256` → `null`; `basedOn: null` có chữ).
- [ ] **Step 2: Chạy** `node --test web/lib/workshop.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài.**
  - **Chuyển `SignatureBlock`:** đổi import thành `../lib/helpers.js`; `kho/page.js` import `Chip`, `RevocationChip`, `SignerConfirm` từ `../../../components/SignatureBlock.js`.
  - **Số phường:** `page.js` đọc `publicApi('/areas')` một lần khi mở Xưởng, lỗi thì là `null`. Nút chính của chân trang ghi `wardsText(areas)`, xác nhận xuất bản giữ nguyên chữ.
  - **Xuất bản thành công:** `publishNow` giữ `result`. `publishRows` khác `null` thì hiện `.publish-result` trên vùng tab (thấy ở mọi tab), gồm danh sách `dl` và `<SignatureBlock signature={result.signer} />`, tiêu điểm vào tiêu đề của vùng, nút «Đóng». `publishRows` là `null` thì chỉ hiện câu thông báo cũ kèm ref, không có bảng xanh (bài học 7).
  - Lỗi xuất bản giữ nguyên thông báo hiện có. Vùng kết quả bị xoá khi sửa bản nháp, đóng hoặc mở thủ tục khác.
- [ ] **Step 4:** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS. CHANGELOG: «Xuất bản hiện bảng kết quả (gói, tệp tải về, sha256, chữ ký, bản quốc gia làm nền, số phường nhận lấy từ danh sách phường của instance); nút ghi số phường thật».
- [ ] **Step 5: Commit** `feat: show the signed publish result in the workshop`.

---

### Task 17: Tài liệu

Mức: cheap. Docker: không.

Phụ thuộc: T16.

**Files:**
- Modify: `docs/guides/them-quy-trinh.md`, `docs/architecture.md`, `README.md`, `CHANGELOG.md`

- [ ] **Step 1:** `them-quy-trinh.md`: viết lại các Bước 1–7 theo ba cột:
  - Nguyên liệu: tra mã, đọc tài liệu, giấy tờ;
  - Thủ tục: thông tin, nơi nộp, biểu mẫu, luồng với chip, nhánh và ngân sách giờ, căn cứ;
  - Xem trước;
  - chân trang: rào chắn, lưu, xuất bản, bảng kết quả.

  Thêm mục «Nhập theo mã thủ tục» nêu thứ tự nguồn (gói quốc gia đã giữ, rồi ảnh chụp đi kèm), nhãn «chưa thẩm định», mã đã có thì mở hàng. Mục «Giới hạn» bỏ câu «chỉ sửa số giờ» về nhánh và thêm: chưa kéo thả bước (Đợt 3); bản xem trước tĩnh (Đợt 4); ảnh chụp chỉ có các thủ tục mẫu.
- [ ] **Step 2:** `architecture.md`:
  - `:153` và `:201`: nhánh không cộng vào tổng đường chính, nhưng khi gói quốc gia đặt `x:verificationTime` thì tổng đường chính cộng nhánh không vượt thời hạn đó;
  - đoạn mới về `GET /api/designer/lookup/:code` (nguồn, PKI, ảnh chụp ở `app/data/snapshots/services/`) và kết quả xuất bản.
- [ ] **Step 3:** README:
  - mục «Hạn chế đã biết»: máy demo một stack không có nguồn quốc gia nên tra cứu dùng ảnh chụp chưa thẩm định; 2.000635 chưa có dữ liệu và M06 đặt nó ở `app/data/snapshots/services/` kèm Điều luật;
  - mục «Kho thủ tục và gói thủ tục»: một câu về «Tạo lớp tỉnh ở Xưởng» mở đúng mã.

  Không có biến môi trường mới, nên bảng cấu hình không đổi.
- [ ] **Step 4:** Gọt CHANGELOG `[Unreleased]` thành một mục «Xưởng ba cột (M05 Đợt 2)» gộp các dòng của T3–T16, không mất ý nào.
- [ ] **Step 5:** Chạy thử mọi lệnh mới trong tài liệu, rồi `uvx reuse lint`. Kỳ vọng PASS.
- [ ] **Step 6: Commit** `docs: describe the three-column workshop, code lookup and branch deadline`.

---

### Task 18: `e2e.sh` cho tra cứu, trần nhánh và kết quả xuất bản

Mức: standard. Docker: có (stack `hcm`).

Phụ thuộc: T16 (đủ tính năng).

**Files:**
- Modify: `scripts/e2e.sh` (một khối mới ngay sau khối «reading», trước khối khách)

- [ ] **Step 1:** Khối tra cứu:
  - `call quantri /designer/lookup/1.000894`: `name` là «Đăng ký kết hôn», `source` thuộc `national|snapshot`, `existing` true, `service["x:verificationTime"]` là `P5D`, mọi `citations[].status` là `ok`;
  - `code quantri /designer/lookup/9.999999` → 404; `code quantri /designer/lookup/ABC` → 400; `code dan.an /designer/lookup/1.000894` → 403.
- [ ] **Step 2:** Khối trần nhánh qua API:
  - `post quantri /designer/flow-check` với luồng mặc định P1D, nhánh 31 giờ, `verificationTime` P5D: có lỗi khớp `^Nhánh xác minh 31 giờ, tối đa 30 giờ`, và `branchLimitHours` là 37.5;
  - nhánh 30 giờ: `errors` rỗng;
  - bản sao `e2e.nhanh` của 1.000894 (`identifier`, `name` mới, `x:xacMinh.so_gio` 31; `?new=1` nếu chưa có, không thì `PUT` thường, như mẫu `new_or_put`): `PUT` → `saved` true (lưu không bị chặn), `POST …/publish` → 400 và `errors` có câu trần.
- [ ] **Step 3:** Kết quả xuất bản: ở chỗ «reading: the copy is published», giữ nguyên `check` đó và thêm các kiểm:
  - `.file` khớp `^e2e\.doc-doc-hcm-`;
  - `.sha256` khớp `^sha256:[0-9a-f]{64}$` và bằng `sha256:` + `curl -s "$PUB/packages/$file" | sha256sum`;
  - `.signer.cn` khác rỗng;
  - `.basedOn` là `null`.
- [ ] **Step 4: Chạy** `docker compose --env-file .env.hcm up -d --build app` rồi `ENV_FILE=.env.hcm ./scripts/e2e.sh`. Kỳ vọng mọi dòng `ok`, mã thoát 0. **Chạy lại lần hai** (các bản sao thử đã tồn tại) cũng đạt. Mỗi lần chạy ghi thêm một `tu-choi` vào sổ cho `e2e.nhanh`, như vậy là chấp nhận được.
- [ ] **Step 5: Commit** `test: cover code lookup, the branch deadline and publish results end to end`.

---

### Task 19: `test-federation.sh`: tra cứu từ gói quốc gia đã giữ

Mức: standard. Docker: có (ba stack; **xoá dữ liệu** `hcm` và `dong-nai`).

Phụ thuộc: T12.

**Files:**
- Modify: `scripts/test-federation.sh` (ngay sau dòng «TP.HCM pulls the national package», `:208`)

- [ ] **Step 1:** Thêm các kiểm:
  - `get "$HCM" "$hcm" /designer/lookup/2.000815`: `source` là `national`, `ref` là `$NATIONAL_REF`, `locked` true, `existing` true;
  - `service.name` và `service.offers` bằng giá trị của `app/data/services/2.000815.jsonld` (đọc bằng `jq` từ tệp, không gõ tay);
  - mọi `citations[].status` là `ok`;
  - `service.legislation` là danh sách chuỗi.
- [ ] **Step 2:** `bash -n scripts/test-federation.sh`. Kỳ vọng không lỗi cú pháp.
- [ ] **Step 3:** **Dừng và hỏi người điều phối** trước khi chạy `./scripts/test-federation.sh` (script xoá dữ liệu `hcm` và `dong-nai`). Được đồng ý thì chạy và kỳ vọng mọi dòng `ok`. Chưa được đồng ý thì ghi «chưa chạy» vào báo cáo cuối và nói rõ lệnh nào sẽ kiểm việc này.
- [ ] **Step 4: Commit** `test: look up a code from a held national package across instances`.

---

### Task 20: Kiểm trong trình duyệt thật ở 1280 và 390 px

Mức: standard. Docker: có (stack `hcm`).

Phụ thuộc: T18 (bản sao `e2e.nhanh`).

**Files:**
- Không có tệp mới. Lỗi tìm thấy được sửa thành commit `fix:` riêng, kèm test nếu nằm ở hàm thuần.

- [ ] **Step 1:** Đăng nhập `quantri`, mở `/thiet-ke` ở 1280 px:
  - ba cột và chân trang luôn thấy;
  - Tab đi theo thứ tự cột;
  - chân trang không che ô đang có tiêu điểm khi Tab xuống cuối;
  - thanh điều hướng dính không che tiêu đề;
  - lưu nháp, «Bỏ các thay đổi chưa lưu?», đọc tài liệu (khung trải rộng, đóng thì tiêu điểm về nút) và áp dụng vẫn chạy như trước.
- [ ] **Step 2:** Thủ tục mới:
  - gõ `1.000894` rồi «Tra mã»: báo mã đã có và mở hàng đó;
  - gõ tay vài ô rồi tra `2.000815`: hỏi trước khi bỏ;
  - từ Kho bấm «Tạo lớp tỉnh ở Xưởng»: mở đúng mã.
- [ ] **Step 3:** Mở bản sao thử `e2e.nhanh` (T18 để lại, nhánh 31 giờ). Không sửa và lưu 1.000894: lưu sẽ đặt `updated_by` khác `seed`, và từ đó `seed` không bao giờ làm mới hàng này nữa.
  - dòng thứ hai đỏ (38,5 / 37,5), có câu lỗi đỏ dưới ngân sách, chân trang «Rào chắn chưa qua»;
  - Lưu nháp vẫn lưu; Xuất bản bị từ chối, tiêu điểm vào hộp lỗi;
  - hạ nhánh về 30 giờ: hai dòng 7,5 / 7,5 và 37,5 / 37,5, chân trang «Rào chắn đã qua», trình đọc màn hình chỉ nghe một lần đổi;
  - lưu nháp (lần chạy `e2e.sh` sau đặt lại 31 giờ).
- [ ] **Step 4:** Xuất bản bản sao thử `e2e.doc-doc`: thấy bảng kết quả với sha256, chữ ký và số phường bằng độ dài `/public/areas`; liên kết tệp tải được.
- [ ] **Step 5:** Ở 390 px:
  - ba tab, ←/→ chuyển tab;
  - lỗi xuất bản thấy được dù đang ở tab Xem trước;
  - không cuộn ngang;
  - chip bước xuống dòng mà không có mũi tên đứng lẻ đầu dòng;
  - vùng chạm đủ 44px;
  - khung điện thoại không nhận tiêu điểm.
- [ ] **Step 6:** Ghi kết quả từng bước vào báo cáo cuối của tác vụ (không tạo tệp báo cáo). Có sửa lỗi thì chạy lại `npm test`, `npm run lint`, `npm run build` trước mỗi commit.

---

## Bảng phủ spec

| Mục spec | Tác vụ (test) |
|---|---|
| 1 Tiêu chí 1 (ba cột từ 1024px, ba tab và chân trang dưới 1024px, chức năng cũ chạy như trước) | T1, T2, T3, T4, T20 (trình duyệt thật) |
| 1 Tiêu chí 2 (tra cứu trả tên, hồ sơ, phí, thời hạn, căn cứ, không cần mạng) | T11, T12 (`designer.test.js`), T18, T19 |
| 1 Tiêu chí 3 (bản nháp từ tra cứu qua `provinceFiles`) | T12 (`layers.test.js`, chuỗi `PUT` + publish), T13 (`fillFromLookup`), T15 |
| 1 Tiêu chí 4 (nhánh vượt trần bị chặn, hiện đỏ; không trần thì không tính) | T7, T8 (`layers.test.js`, `designer.test.js`, readings), T9, T10, T18, T20 |
| 1 Tiêu chí 5 (bảng kết quả có sha256, chữ ký, số phường từ instance) | T15, T16 (`workshop.test.js`), T18, T20 |
| 1 Tiêu chí 6 (`e2e.sh` có khối mới, chạy lại được hai lần) | T18 |
| 2 Q1 (chỉ đổi bố cục) | T1, T3 |
| 2 Q2 (khung đọc trải rộng) | T1, T3 |
| 2 Q3 (gói giữ rồi ảnh chụp, không đổi compose) | T11, T12 |
| 2 Q4 (không tạo 2.000635, ghi chỗ đặt) | T11 (`app/data/README.md`), T17 |
| 2 Q5 (`x:verificationTime`, khoá với tỉnh, 1.000894 P5D) | T7, T8 |
| 2 Q6 (JSON và bảng kết quả) | T15, T16 |
| 2 Q7 (căn cứ dưới ngân sách giờ, dòng trạng thái ở ô mã) | T3, T14 |
| 2 Q8 (ba tab, chân trang luôn thấy) | T4 |
| 2 Q9 (rào chắn từ `flow-check`, không xuất bản thử) | T9, T10 |
| 2 Q10 (sửa «gắn vào bước» và số giờ) | T10 |
| 2 Q11 (số phường từ `/public/areas`) | T16 |
| 2 Q12 (mã đã có thì mở hàng) | T12, T14 |
| 3 Khung ba cột, `page.js` tách không đổi hành vi | T1, T2, T3, T4, T6 |
| 4 Nhập theo mã (1–5, trang, liên kết sâu) | T11, T12, T13, T14 |
| 5 Rào chắn theo nhánh (khoá, `flowErrors`, `flowRules`, flow-check, mọi đường, dữ liệu, tài liệu cũ) | T7, T8, T17 |
| 6 Xuất bản thành gói có chữ ký | T15, T16 |
| 7 Phạm vi không làm | Global Constraints (không compose, không xuất bản thử, không dữ liệu 2.000635) |
| 8 Kiểm thử (đơn vị, e2e, liên bang, trình duyệt) | T5, T7, T8, T9, T11, T12, T13, T15, T16, T18, T19, T20 |
| 9 Rủi ro (diff lớn tách cơ học, gói cũ vẫn hợp lệ, ảnh chụp có nhãn) | T2 (chuyển nguyên văn), T7 (khoá tùy chọn), T11, T13 (`lookupSummary`) |
