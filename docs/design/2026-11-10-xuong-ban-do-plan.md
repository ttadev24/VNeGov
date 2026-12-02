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
# M05 Đợt 4 Bản đồ phường, xem trước điện thoại, tách vai Bộ/Sở, hướng dẫn: kế hoạch thực hiện

> **Cho người thực hiện:** dùng superpowers:subagent-driven-development (khuyến nghị) hoặc superpowers:executing-plans, làm từng tác vụ. Các bước có ô `- [ ]` để đánh dấu.

**Goal:** Sau khi xuất bản, Xưởng hiện bản đồ chấm các phường nhận gói. Cột xem trước cho thấy đúng hai màn người dân sẽ thấy («Danh sách», «Nộp hồ sơ»). Vai Bộ (`designer-bo`) chỉ xem và chạy thử ở Xưởng và Kho, vai Sở (`designer`) giữ nguyên quyền. Hướng dẫn thêm thủ tục được viết lại cho Xưởng hoàn chỉnh.

**Architecture:** Logic mới nằm trong các hàm thuần có test ở `app/web/lib/`:
- `wardMap.js`: hình chiếu, ô phụ, độ trễ, câu chữ;
- `serviceRow.js`: dòng chữ thẻ thủ tục của người dân;
- `phonePreview.js`: bản nháp thành thẻ và dòng thời gian;
- `roles.js`: Sở hay Bộ.

Thành phần React chỉ vẽ từ kết quả các hàm đó. Kho không có test dựng JSX (spec D9).

Phía BFF:
- `/public/areas` trả thêm `lat` và `lon`;
- `designerOnly` (chỉ Sở) và `designerAny` (Sở hoặc Bộ) chia các tuyến theo bảng ở spec mục 5, có test liệt kê đủ tuyến.

Realm và theme thêm vai và tài khoản Bộ. `scripts/upgrade-roles.sh` đưa chúng lên máy đang chạy, chạy tay.

**Tech Stack:** Node 22 ESM + Fastify (`app/server`), Next.js xuất tĩnh (`app/web`), React 19, Keycloak 26 (`kcadm.sh`), `jq`, `node:test`. Không thêm thư viện.

**Spec:** `docs/design/2026-11-10-xuong-ban-do-design.md` (ràng buộc; D1–D19 ở mục 2 đã chốt). Khảo sát mã: `.superpowers/survey-d4.md` (không nằm trong kho). Số dòng dưới đây đã đối chiếu với mã ở `5d33b04`.

**Thứ tự và quyền sở hữu tệp.** Mỗi tác vụ có dòng «Phụ thuộc». Không chạy song song hai tác vụ cùng sửa một tệp.
- **Song song ngay từ đầu** (không chung tệp nào, không chung tệp với chuỗi web):
  - T1: `DESIGN.md`;
  - T2: `server/routes/public.js`, `server/workflow.test.js`;
  - T3: `web/lib/wardMap.js`;
  - T5: realm, theme, `loginTheme.test.js`, `realm.test.js`, `scripts/upgrade-roles.sh`, README phần tài khoản và nâng cấp;
  - T6: `server/designer.js`, `routes/designer.js`, `packages.js`, `readings.js`, `routes/roles.test.js`;
  - T9: `web/lib/serviceRow.js`, `web/lib/phonePreview.js`, `thu-tuc/page.js`, `server/catalog.test.js`.
- **Chuỗi web, tuần tự:** T4 → T8 → T10. Ba tác vụ cùng sửa `thiet-ke/page.js`, `WorkshopFooter.js`, `globals.css` và `CHANGELOG.md`; Preview, Workshop và page.js chồng nhau nên không được chạy song song.
  - T4 cần T1, T2, T3.
  - T8 cần T4, T7.
  - T10 cần T8, T9.
- **T7** (`web/lib/roles.js`, `Shell.js`, `kho/*.js`) cần T1, chạy song song với T4. T7 không sửa `thiet-ke/*`.
- **Sau cùng:**
  - T11 tài liệu, sau T5 và T10;
  - T12 e2e, sau T2, T5, T6, cần Docker;
  - T13 QA trình duyệt, sau T11 và T12.

**CHANGELOG** (ngoại lệ có chủ ý để tránh đụng tệp khi song song): chỉ T4, T8, T10 và T11 sửa `CHANGELOG.md`.
- T4 ghi luôn mục của T2 và T3 (bản đồ, `/public/areas`).
- T8 ghi mục của T5, T6, T7 (vai Bộ, kèm dòng «Nâng cấp:»).
- T10 ghi mục của T9.

**README:** T5 sửa bảng tài khoản (`README.md:194-201`) và đoạn nâng cấp (`:157`); T11 sửa phần còn lại.

**Gợi ý chia PR** (người điều phối quyết): bản đồ (T1–T4), vai Bộ/Sở (T5–T8), xem trước (T9–T10), tài liệu và kiểm (T11–T13).

## Global Constraints

- **Header giấy phép.** Mỗi tệp nguồn mới mở đầu bằng khối header đầy đủ của dự án (như đầu tệp này), đúng cú pháp chú thích của tệp (`#` cho `.sh`, sau dòng shebang), không có chú thích mô tả tệp sau header. Không viết thẻ giấy phép ở chỗ nào khác ngoài header (CLAUDE.md mục 2).
- **Trước mỗi commit** phải đạt `uvx reuse lint`, `cd app && npm test`, `cd app && npm run lint`, cộng `cd app && npm run build` khi tác vụ đụng `app/web`. Worktree chưa có `app/node_modules` thì chạy `cd app && npm ci` trước (cài theo `package-lock.json`, không đổi phụ thuộc). Test phải đạt trên Node 22 và không giữ handle.
- **Commit.** Thông điệp `<type>: <description>` tiếng Anh, một thay đổi mỗi commit, lệnh git đơn giản từng lệnh, `git add` đúng tệp của tác vụ. Không `Co-authored-by`, không dấu vết công cụ AI. Các tác vụ không push, không mở PR.
- **Ngôn ngữ và kiểu mã.** Tài liệu tiếng Việt; định danh và chú thích mã tiếng Anh; chữ trên giao diện tiếng Việt. ESM, 2 dấu cách, không chấm phẩy, nháy đơn. Chú thích nói vì sao.
- **Giao diện** theo `DESIGN.md`. T1 cập nhật trước; các tác vụ web dùng đúng tên lớp ở đó và chỉ dùng token mục 3. Không thêm vùng live nào: danh sách sáu vùng của Xưởng (`DESIGN.md`, Live regions) giữ nguyên.
- **Không thêm phụ thuộc.** Bản đồ là SVG tự vẽ. Toạ độ lấy từ `app/data/areas-*.csv`, đã khai MIT ở `REUSE.toml:34-38`, nên `COPYRIGHT.md` không đổi.
- **Không đổi tên vai `designer`.** Người dùng `designer` hiện có giữ đúng mọi quyền. Hằng vai ở web (`web/lib/roles.js`) mang chú thích «same as app/server/designer.js SO_ROLE/BO_ROLE: change both together» và có bảng ca chung `ACCESS_CASES` ở hai test.
- **Hard stops: dừng và hỏi trước khi làm.**
  - Thêm, gỡ hay nâng phụ thuộc.
  - Sửa `compose*.yml`, `docker-compose.yml`, `Dockerfile`, CI, hook, cấu hình Claude, `scripts/deploy-prod.sh`.
  - Đọc, in hay ghi `.env*`. Script tự nạp `.env` qua `set -a; . "./$ENV_FILE"` thì được, như `e2e.sh` vẫn làm.
  - Đụng máy `gx10`, kể cả chạy `upgrade-roles.sh` ở đó.
- **Docker** chỉ chạy stack thử `hcm` (`ENV_FILE=.env.hcm`). Không đụng stack `vnegov`, không `down -v`. Không sửa và lưu thủ tục mẫu `1.004873`, `1.000894`; dùng bản sao `e2e.doc-doc` do `e2e.sh` tạo.
- **Test.** `node:test` + `node:assert/strict`. Không làm yếu hay xoá assertion có sẵn. Ngoại lệ duy nhất là `workflow.test.js:131-135`: hợp đồng đổi có chủ ý (spec D5). Test đó được viết lại để mong đợi **thêm** `lat` và `lon`, và vẫn kiểm trường lạ (`extra`) bị bỏ.

## Review Focus

Những điều spec ngụ ý mà test của tác vụ dễ bỏ sót nhất, theo thứ tự dễ làm người dùng vấp. Mỗi dòng có test ở tác vụ sở hữu.

1. **Dữ liệu phường lạ.**
   - Phường có `lat` hay `lon` rỗng: vẫn được đếm và vẫn có trong bảng tên, chỉ không có chấm.
   - Danh sách chỉ một phường, hay mọi phường trùng toạ độ: không có `NaN` trong SVG.
   - Danh sách rỗng hay không đọc được (`null`): chữ «Chưa đọc được danh sách phường.», không vẽ bản đồ trống.
   - Test ở T3; T2 kiểm `null` từ tuyến.
2. **Người giữ hai vai, và tuyến mới quên cổng.**
   - `['designer', 'designer-bo']` là Sở ở cả máy chủ lẫn web (`ACCESS_CASES`, T6 và T7).
   - Một tuyến mới dưới `/api/designer`, `/api/packages`, `/api/sources`, `/api/publishers` mà không dùng một trong hai cổng làm test liệt kê tuyến đỏ (T6).
   - Bộ gọi tuyến ghi bằng tay (DevTools, curl) nhận 403 với câu D15 (T6, T12).
3. **Trang người dân đổi chữ khi tách `fee`/`days`.** Test đặc tả ghim nguyên chữ của `/thu-tuc` hiện nay *trước* khi chuyển hàm, gồm giá `null`, `0`, `1500000`, hạn `P5D`, `PT8H`, không có hạn, và giấy tờ rỗng (T9). Kiểm lại bằng mắt ở T13.
4. **Dòng thời gian trên luồng không dựng được.**
   - Bản nháp chưa có `x:flow`, luồng rỗng, mã trùng, hay không có bước `lanh-dao`: `previewProgress` trả `null` kèm đúng câu của `flowSim.start`, không bao giờ vẽ một dòng thời gian sai.
   - Khoá hàng không trùng, kể cả khi mã trùng.
   - Test ở T9.
5. **Bản đồ trước khi xuất bản và chuyển động lặp.**
   - Đóng hộp xác nhận (Hủy, Esc, Xuất bản) thì bản đồ tĩnh đóng theo.
   - Mở thủ tục khác thì không còn bản đồ của thủ tục cũ.
   - Bản đồ có chuyển động chạy một lần cho mỗi kết quả xuất bản, không chạy lại khi trang vẽ lại (khoá theo `result.sha256`).
   - Giảm chuyển động thì hiện ngay trạng thái cuối.
   - Logic ở T4 (`mapOpen` trong `page.js`); kiểm ở T13.

Bài học Đợt 1–3 vẫn áp dụng cho mọi tác vụ giao diện: không mất sửa đổi âm thầm, câu trả lời muộn không rơi vào thủ tục khác, lỗi thấy được ở mọi tab, không hiện xanh cho kết quả rỗng.

## Hợp đồng dùng chung

**`GET /public/areas`** (T2): mảng `{ code: string, name: string, lat: number|null, lon: number|null }`, sắp theo tên (`localeCompare` `vi`, `numeric`) như cũ.

**`web/lib/wardMap.js`** (T3).
- `OUTLIER_DEG = 0.5`, `LIGHT_MS = 1200` (tổng thời gian), `DOT_MS = 400` (thời gian sáng của một chấm). Độ trễ lớn nhất là `LIGHT_MS - DOT_MS`, tức 800.
- `wardDots(areas, { width = 320, pad = 8 } = {}) -> { width, height, dots, inset, missing }`:
  - `dots`: `[{ code, name, x, y, delayMs, inset }]`;
  - `inset`: `{ x, y, w, h, label }` hoặc `null`;
  - `missing`: `[{ code, name }]`.
- `wardMapLines(areas, phase) -> { count, scope, missing, table }`, với `phase` là `'sap-nhan'` hoặc `'da-nhan'`. Mỗi giá trị là chuỗi hoặc `null`.

**`web/lib/serviceRow.js`** (T9). Chuyển từ `thu-tuc/page.js:33-34`.
- `serviceLine(summary) -> string`: `Mã ${code} · ${lệ phí}` rồi ` · giải quyết trong ${n} ngày` khi `processingTime` khớp `^P(\d+)D$`. Lệ phí là `Chưa rõ lệ phí` khi `price === null`, `Miễn phí` khi `0`, còn lại `${price.toLocaleString('vi-VN')} đồng`.
- `documentsLine(summary) -> string|null`: `Giấy tờ: ${tên nối bằng '; '}`, hoặc `null` khi `documentsRequired` rỗng.

**`web/lib/phonePreview.js`** (T9).
- `draftSummary(s) -> { code, name, documentsRequired, price, processingTime }`: «same as app/server/catalog.js serviceSummary: change both together». `code` lấy từ `identifier` và `name` từ `name`, cả hai cắt khoảng trắng. Giấy tờ không có tên (rỗng sau khi cắt) bị bỏ, như `Preview.js:37`.
- `listCard(s) -> { meta, name, documents }`: `meta` là `serviceLine(draftSummary(s))`; khi chưa có mã thì phần `Mã …` được thay bằng `Chưa có mã`. `name` là tên, hoặc `null` khi rỗng (Preview vẽ «Tên thủ tục» mờ). `documents` là `documentsLine(...)`.
- `zeroFeeWarning(s) -> string|null`.
- `previewProgress(s) -> { progress, problem }`: đúng một trong hai là `null`.
  - `progress = { steps: [{ ma, ten, state: 'todo' }], note: null, clock: null, text }`;
  - `ma` lấy từ `stepKeys` (`web/lib/flowOps.js:69`) cho các bước của `start(s).shape.steps`.

**`web/lib/roles.js`** (T7).
- `SO_ROLE = 'designer'`, `BO_ROLE = 'designer-bo'`.
- `workshopAccess(roles) -> 'so' | 'bo' | null`.
- `BO_WORKSHOP_BANNER = 'Bạn xem Xưởng với vai Bộ: chỉ xem và chạy thử, không lưu hay xuất bản.'`.
- `BO_STORE_BANNER = 'Bạn xem Kho với vai Bộ: chỉ xem và so sánh gói, không cài, lấy về, nâng cấp hay sửa nguồn.'`.
- `ACCESS_CASES` (trong test, chép ở `server/routes/roles.test.js`): `[[['designer'], 'so'], [['designer-bo'], 'bo'], [['designer', 'designer-bo'], 'so'], [['citizen'], null], [[], null]]`.

**`server/designer.js`** (T6).
- `SO_ROLE`, `BO_ROLE`.
- `BO_READ_ONLY = 'Vai Bộ chỉ xem và chạy thử; lưu, xuất bản, cài gói và sửa nguồn là việc của Sở'`.
- `designerOnly`, `designerAny`: cùng dạng `{ preHandler }` như `designerOnly` hiện nay (`server/designer.js:28`).

**Câu chữ cố định** (spec D7, D11, D13, D16):
- Bản đồ:
  - `${n} phường nhận gói`;
  - `${n} phường sẽ nhận gói khi xuất bản`;
  - `Gói áp dụng cho mọi phường, xã của đơn vị; Xưởng chưa chọn riêng từng phường.`;
  - `${m} phường chưa có toạ độ nên không có chấm trên bản đồ.`;
  - `Danh sách ${n} phường`;
  - `Chưa đọc được danh sách phường.`;
  - nút `Xem bản đồ phường` / `Ẩn bản đồ phường`.
- Xem trước:
  - nhóm nút `Màn hình xem trước`, hai nút `Danh sách`, `Nộp hồ sơ`;
  - `Lệ phí đang là 0 và chưa có mô tả, nên người dân sẽ thấy “Miễn phí”.`;
  - `Sau khi nộp, hồ sơ đi qua các bước`;
  - `Dự kiến giải quyết trong ${X} giờ làm việc kể từ khi tiếp nhận.`;
  - `Nếu cần xác minh, hồ sơ có thêm bước Xác minh (dự kiến ${B} giờ).`;
  - tên bước `${ten} (dự kiến ${h} giờ)` khi `so_gio > 0`.
  - Số viết bằng `vnNumber` (`web/lib/reader.js:197`).
- Nhãn vai Shell: `designer` là `Quản trị quy trình (Sở)`, `designer-bo` là `Quản trị quy trình (Bộ)`.

---

### Task 1: `DESIGN.md` cho bản đồ phường, xem trước hai màn và vai Bộ

Mức: cheap. Docker: không. Phụ thuộc: không.

**Files:**
- Modify: `DESIGN.md`:
  - bảng lớp `:383-399`;
  - mục Xem trước `:430`;
  - `.workshop-foot` `:460-470`;
  - `.publish-result` `:478`;
  - Motion `:483-499`;
  - Screens `:585-592`.

- [ ] **Step 1: Bảng lớp.**
  - Thêm `.ward-map` (bản đồ chấm và chữ thay thế), `.phone-screens` (hai nút chọn màn của khung điện thoại) và `.role-banner` (dải chữ vai Bộ ở Xưởng và Kho).
  - Dòng `.phone-frame` thành «The preview "Người dân sẽ thấy", two screens».
- [ ] **Step 2: Mục con `.ward-map`** (spec D1, D6, D7, D8). Nội dung theo thứ tự:
  1. `<svg>` `aria-hidden`, rộng tối đa 360px. Chấm tròn bán kính 3px, màu `--success-600`, viền 1px `--card`. Ô phụ là khung 1px nét đứt `--ink-200`, tên phường trong đó chữ 0.75rem `--ink-600`.
  2. Dòng đếm có glyph «✓» `aria-hidden` (sau xuất bản) hoặc «●» (trước xuất bản), chữ `--ink-800`.
  3. Câu áp cho cả instance (`.doc-meta`).
  4. Câu về phường thiếu toạ độ, khi có.
  5. `<details>` «Danh sách N phường»: bảng hai cột «Mã», «Tên».

  Thông tin không chỉ nằm ở màu: mọi chấm đều là phường nhận, và chữ nói số lượng.

  Chỗ đặt:
  - sau xuất bản: trong `.publish-result`, dưới `dl`;
  - trước xuất bản: một vùng `#ws-ward-map` ở đúng chỗ của `.publish-result` (trên vùng tab), tiêu đề «Các phường sẽ nhận gói».

  Không có vùng live nào.
- [ ] **Step 3: Hộp xác nhận xuất bản** (mục `.workshop-foot`).
  - Dưới dòng người ký có nút «Xem bản đồ phường» / «Ẩn bản đồ phường» (Secondary, 44px, `aria-expanded`, `aria-controls="ws-ward-map"`).
  - Bấm mở thì vùng `#ws-ward-map` hiện và được cuộn vào tầm nhìn (`block: 'nearest'`, `behavior` là `auto` khi giảm chuyển động); tiêu điểm ở lại trên nút.
  - Hộp xác nhận đóng vì bất cứ lý do gì thì vùng đó đóng.
  - Ghi rõ: bản đồ không bao giờ nằm trong chân trang, vì chân trang ở 390px giữ khoảng 170px.
- [ ] **Step 4: Motion.** Thêm hàng «Wards receiving a package»:
  - mỗi chấm sáng một lần: `opacity` 0.15 → 1 và `scale` 0.4 → 1 trong 400ms `--ease`, `transform-box: fill-box`;
  - trễ theo khoảng cách tới tâm;
  - tất cả xong trong 1.2s;
  - giảm chuyển động thì hiện ngay trạng thái cuối;
  - không lặp.
- [ ] **Step 5: Viết lại đoạn Xem trước** (spec D10–D13).
  - `.phone-screens` là nhóm `role="group"` «Màn hình xem trước», nằm sát trên `.phone-frame`, cùng bề rộng, hình như thanh đầu điện thoại (nền `--ink-800`, chữ `--card`). Hai nút có `aria-pressed`, cao 44px; nút đang chọn có gạch dưới 3px `--card`. Mặc định là «Nộp hồ sơ». Nhóm nằm ngoài phần `aria-hidden`.
  - Màn «Danh sách»: một `article.row` như ở trang Thủ tục, gồm dòng mã, lệ phí và hạn đúng chữ người dân, tên, «Giấy tờ: …» và nút «Tạo hồ sơ».
  - Màn «Nộp hồ sơ», theo thứ tự `form.sheet` của trang người dân: tên, hộp «Kể ngắn gọn…» với «Điền sẵn», ô chọn phường lấy danh sách phường thật, tờ khai, rồi «Giấy tờ phải nộp», «Sau khi nộp, hồ sơ đi qua các bước» (`StepPath`, mọi bước «Chưa tới», giờ ghi «dự kiến»), rồi «Quay lại danh sách» và «Gửi hồ sơ».
  - Các placeholder cũ giữ nguyên, trừ lệ phí. Câu «a price of 0 with no fee description counts as not entered, never as "Miễn phí"» được thay bằng luật D11: khung hiện đúng «Miễn phí», và dòng cảnh báo `--warning-700` nằm dưới khung, cạnh dòng chú.
  - Luồng không dựng được thì khung hiện câu lý do thay cho dòng thời gian.
  - Id trong khung có tiền tố `xem-truoc-`.
- [ ] **Step 6: Vai Bộ** (spec D16). Thêm mục con `.role-banner`:
  - một dải `--info-700` trên `--info-50` với glyph «i» `aria-hidden` và một câu, đặt ngay dưới tiêu đề trang Xưởng hay Kho;
  - không phải vùng live.

  Với vai Bộ, các nút ghi không được vẽ:
  - Xưởng: «Lưu nháp», «Xuất bản…», «Đọc từ tài liệu»;
  - Kho: «Lấy về», «Cài gói», «Cài từ tệp», «Tin cậy nhà phát hành», «Huỷ hẹn», «Quay lại», «Gỡ», nâng cấp trong So sánh, «Làm mới», thêm nguồn.

  Công tắc nguồn thành chữ trạng thái («Đang bật» / «Đã tắt»). Chân trang vai Bộ có «Quay lại danh sách», dòng rào chắn và «Chạy thử».
- [ ] **Step 7: Screens.**
  - Hàng Service workshop thêm «a ward dot map with a table after publishing, a two-screen phone preview, a read-only view for the Bộ role».
  - Hàng Procedure store thêm «read-only for the Bộ role».
- [ ] **Step 8:** `uvx reuse lint`. Kỳ vọng PASS.
- [ ] **Step 9: Commit** `docs: design the ward map, the two-screen phone preview and the Bộ view`.

---

### Task 2: `/public/areas` trả thêm toạ độ

Mức: cheap. Docker: không. Phụ thuộc: không (song song).

**Files:**
- Modify: `app/server/routes/public.js:44-50`
- Test: `app/server/workflow.test.js:130-136`

**Interfaces:**
- Produces: hình dạng ở Hợp đồng dùng chung.

- [ ] **Step 1: Sửa test** `public areas are sorted by name, need no login, and are cached once non-empty`.
  - Fixture `areas`:
    - `{ code: '2', name: 'Phường 10', lat: 10.5, lon: 106.7, extra: 1 }`;
    - `{ code: '1', name: 'Phường 2', lat: null, lon: '106' }`;
    - `{ code: '3', name: 'Phường Bến Nghé', lat: 10.77, lon: 106.70 }`.
  - Mong đợi `deepEqual`:
    - `[{ code: '1', name: 'Phường 2', lat: null, lon: null }, { code: '2', name: 'Phường 10', lat: 10.5, lon: 106.7 }, { code: '3', name: 'Phường Bến Nghé', lat: 10.77, lon: 106.70 }]`;
    - chuỗi `'106'` thành `null`, `extra` bị bỏ.
  - Thêm assertion: đường gọi gateway chứa `select=code,name,lat,lon`. Đọc từ `calls` của fixture nếu có; không có thì thêm ghi lại đường gọi vào `gw` của fixture.
  - Phần bộ nhớ đệm giữ nguyên.
- [ ] **Step 2:** `cd app && node --test server/workflow.test.js`. Kỳ vọng FAIL ở test trên.
- [ ] **Step 3: Cài.**
  - `select=code,name,lat,lon`;
  - ánh xạ `({ code, name, lat, lon }) => ({ code, name, lat: finite(lat), lon: finite(lon) })`, với `finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)`;
  - chú thích một dòng: toạ độ cho bản đồ phường của Xưởng; đã công khai ở `/id/area`.
- [ ] **Step 4:** `cd app && npm test && npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: give each public area its centre coordinates`.

---

### Task 3: Hàm thuần bản đồ chấm (`web/lib/wardMap.js`)

Mức: standard. Docker: không. Phụ thuộc: không (song song).

**Files:**
- Create: `app/web/lib/wardMap.js`, `app/web/lib/wardMap.test.js`

**Interfaces:**
- Produces: `wardDots`, `wardMapLines`, `OUTLIER_DEG`, `LIGHT_MS`, `DOT_MS` (Hợp đồng dùng chung).

- [ ] **Step 1: Test hỏng trên dữ liệu thật.**
  - Hàm `areasOf(file)` đọc `new URL('../../data/<file>', import.meta.url)`, bỏ dòng tiêu đề, gộp theo `new_code` (cột 5), lấy `{ code, name: new_name, lat: +new_lat, lon: +new_lon }`.
  - Ca TP.HCM (`areas-hcm.csv`):
    - `dots.length === 168`;
    - đúng một chấm có `inset === true`, đó là `Đặc khu Côn Đảo`;
    - `inset.label === 'Đặc khu Côn Đảo'`.
  - Ca Đồng Nai (`areas-dong-nai.csv`): `dots.length === 95`, `inset === null`.
  - Cả hai ca:
    - mọi `x` thuộc `[0, width]` và mọi `y` thuộc `[0, height]`;
    - không có `NaN`;
    - `delayMs` là số nguyên trong `[0, LIGHT_MS - DOT_MS]`;
    - `height <= Math.round(width * 1.25) + 48`, tức khung chính cộng dải ô phụ.
- [ ] **Step 2: Test hỏng ca biên.**
  - Một phường: một chấm ở giữa bề ngang, `height > 0`, không `NaN`.
  - Ba phường trùng toạ độ: ba chấm cùng chỗ, không `NaN`, không có ô phụ. Ô phụ chỉ xét khi có từ 3 phường dùng được, và cần láng giềng cách hơn `OUTLIER_DEG`.
  - Một phường có `lat: null`: nằm trong `missing`, không nằm trong `dots`.
  - `wardDots(null)` trả `{ width: 320, height: 0, dots: [], inset: null, missing: [] }`.
  - Đầu vào bị `Object.freeze` sâu vẫn chạy, tức hàm không sửa đầu vào.
  - Hai lần gọi cùng đầu vào trả JSON bằng nhau.
- [ ] **Step 3: Test hỏng `wardMapLines`.**
  - Ba phường, một phường thiếu toạ độ, `phase` là `'da-nhan'`:
    - `count`: `3 phường nhận gói`;
    - `scope`: câu áp cho cả instance;
    - `missing`: `1 phường chưa có toạ độ nên không có chấm trên bản đồ.`;
    - `table`: `Danh sách 3 phường`.
  - `phase` là `'sap-nhan'`: `count` là `3 phường sẽ nhận gói khi xuất bản`.
  - Không thiếu toạ độ: `missing` là `null`.
  - `null`, `[]`, hay không phải mảng: `{ count: 'Chưa đọc được danh sách phường.', scope: null, missing: null, table: null }`.
- [ ] **Step 4:** `cd app && node --test web/lib/wardMap.test.js`. Kỳ vọng FAIL (chưa có tệp).
- [ ] **Step 5: Cài.**
  - Hình chiếu theo spec D6: `cos` của vĩ độ giữa khung chính.
  - `scale = min((width - 2·pad) / spanX, (maxH - 2·pad) / spanY)` với `maxH = Math.round(width * 1.25)`. Trục có span 0 thì bỏ khỏi `min`; cả hai bằng 0 thì chấm ở giữa và chiều cao khung chính là `2·pad + 24`.
  - Khung chính được căn giữa theo chiều ngang.
  - Ô phụ là dải `{ x: pad, y: mainHeight, w: 96, h: 40 }` dưới khung chính, nên `height = mainHeight + 40 + pad`. Chấm trong ô phụ được chiếu riêng vào ô, hoặc đặt ở giữa ô khi chỉ có một chấm.
  - `delayMs`: khoảng cách tới trọng tâm các chấm chính, chuẩn hoá về `[0, LIGHT_MS - DOT_MS]`, làm tròn; chấm ô phụ nhận độ trễ lớn nhất.
  - Tọa độ đầu ra làm tròn 0,1.
- [ ] **Step 6:** `cd app && npm test && npm run lint`. Kỳ vọng PASS.
- [ ] **Step 7: Commit** `feat: lay out the instance's wards as a dot map`.

---

### Task 4: Bản đồ trong kết quả xuất bản và trong hộp xác nhận

Mức: most capable (tiêu điểm, chuyển động, chân trang đo chiều cao). Docker: không. Phụ thuộc: T1, T2, T3.

**Files:**
- Create: `app/web/app/(main)/thiet-ke/WardMap.js`
- Modify:
  - `app/web/app/(main)/thiet-ke/PublishResult.js`;
  - `app/web/app/(main)/thiet-ke/WorkshopFooter.js` (hộp xác nhận, `:117-133`);
  - `app/web/app/(main)/thiet-ke/page.js` (state `mapOpen`, chỗ đặt `:550`);
  - `app/web/app/globals.css` (cạnh `.publish-result`, `:489`);
  - `CHANGELOG.md`.

**Interfaces:**
- Consumes: `wardDots`, `wardMapLines`, `DOT_MS` (T3); `areas` có `lat`/`lon` (T2; `page.js:65`, `:520`).
- Produces: `WardMap({ areas, phase, animate })`; `PublishResult({ rows, signer, heading, onClose, areas })`; `WorkshopFooter` nhận thêm `mapOpen`, `setMapOpen`.

- [ ] **Step 1: `WardMap.js`.**
  - Vẽ theo `DESIGN.md` `.ward-map` (T1), từ `wardDots(areas)` và `wardMapLines(areas, phase)`. Khi `count` là câu «Chưa đọc được…» thì chỉ vẽ câu đó.
  - Mỗi `<circle>` có `style={{ '--d': `${delayMs}ms` }}`, lớp `.ward-map[data-animate]` khi `animate`.
  - Bảng tên dùng `areas` theo thứ tự máy chủ trả. `key` là `code`.
  - Không `role="status"`.
- [ ] **Step 2: CSS.**
  - `.ward-map` và `@keyframes ward-light` (opacity, scale) chỉ trong `@media (prefers-reduced-motion: no-preference)`, với `animation-delay: var(--d)` và `animation-fill-mode: both`. Ngoài media đó chấm ở trạng thái cuối.
  - Token mục 3, có chế độ tối như phần còn lại của tệp.
  - Không cuộn ngang ở 390px: SVG `width: 100%; height: auto` với `viewBox`.
- [ ] **Step 3: `PublishResult`** nhận `areas` và vẽ `<WardMap areas={areas} phase="da-nhan" animate key={sha256} />` dưới `dl`. Khoá theo `sha256` để chuyển động chạy một lần cho mỗi kết quả. `page.js:550` truyền `areas`.
- [ ] **Step 4: Hộp xác nhận.**
  - `page.js` thêm `const [mapOpen, setMapOpen] = useState(false)`. Đặt về `false` khi `asking` khác `'publish'` (effect theo `asking`) và khi mở thủ tục khác (cùng chỗ đặt lại `result`).
  - `WorkshopFooter`: khi `asking === 'publish'`, dưới dòng người ký có nút `Xem bản đồ phường` / `Ẩn bản đồ phường` (`aria-expanded={mapOpen}`, `aria-controls="ws-ward-map"`, `className="secondary"`). Nút không hiện khi `areas` không phải mảng có phần tử.
  - `page.js`: khi `mapOpen`, ngay dưới chỗ của `PublishResult` có `<section id="ws-ward-map" className="ward-map-panel" aria-labelledby="h-ward-map"><h4 id="h-ward-map">Các phường sẽ nhận gói</h4><WardMap areas={areas} phase="sap-nhan" animate={false} /></section>`.
  - Effect khi `mapOpen` chuyển thành `true`: `scrollIntoView({ block: 'nearest', behavior })`, với `behavior` là `'auto'` khi `matchMedia('(prefers-reduced-motion: reduce)').matches`, còn lại `'smooth'`. Không chuyển tiêu điểm.
- [ ] **Step 5:** `cd app && npm test && npm run lint && npm run build`. Kỳ vọng PASS.
- [ ] **Step 6: CHANGELOG** `[Unreleased]` / Added: «Xưởng: bản đồ chấm các phường nhận gói sau khi xuất bản, có bảng tên; xem trước được từ hộp xác nhận xuất bản. `/public/areas` trả thêm `lat`, `lon`.»
- [ ] **Step 7: Commit** `feat: show the receiving wards on a dot map when publishing`.

---

### Task 5: Vai và tài khoản Bộ trong realm, theme đăng nhập và script nâng cấp

Mức: standard. Docker: không (chạy thật ở T12). Phụ thuộc: không (song song).

**Files:**
- Modify:
  - `platform/keycloak/realm-vnegov.json` (`roles.realm` `:7-13`, `users` sau `quantri` `:198-207`);
  - `platform/keycloak/realm-dong-nai.json` (`:7-13`, sau `quantri.dongnai` `:155-164`);
  - `platform/keycloak/theme/vnegov/login/resources/js/tai-khoan-du-lieu.js`;
  - `platform/keycloak/theme/vnegov-dong-nai/login/resources/js/tai-khoan-du-lieu.js`;
  - `platform/keycloak/theme/vnegov/login/resources/js/tai-khoan.js` (`ROLES` `:23-29`);
  - `README.md` (bảng tài khoản `:194-201`, đoạn nâng cấp `:157`).
- Create: `scripts/upgrade-roles.sh` (chế độ thực thi)
- Test: `app/server/loginTheme.test.js` (`ROLES` `:29`), `app/server/realm.test.js`

**Interfaces:**
- Produces: vai realm `designer-bo`; người dùng `quantri.bo` và `quantri.bo.dongnai` (spec D17); `scripts/upgrade-roles.sh` không tham số, đọc `ENV_FILE` (mặc định `.env`) và `REALM_FILE` (mặc định `./platform/keycloak/realm-vnegov.json`, như `docker-compose.yml:59`).

- [ ] **Step 1: Test hỏng.**
  - `loginTheme.test.js`: `ROLES` thêm `'designer-bo'`.
  - Test mới `the sign-in script groups every role the account lists use`: chạy `tai-khoan.js` trong `vm` với `document` giả tối thiểu, hoặc đọc mảng `ROLES` bằng regex trên mã nguồn nếu không chạy được. Kiểm rằng mỗi `role` trong `VNEGOV_ACCOUNTS` của cả hai theme có trong `ROLES` của `tai-khoan.js`.
  - `realm.test.js`, cho mỗi tệp realm:
    - vai `designer-bo` có trong `roles.realm`;
    - có đúng một người dùng mang nó, và người đó không mang `designer`, không có `attributes.ward_code`, mật khẩu `${DEMO_USER_PASSWORD}`;
    - tên người dùng là `quantri.bo` (realm-vnegov) hoặc `quantri.bo.dongnai` (realm-dong-nai).
- [ ] **Step 2:** `cd app && node --test server/loginTheme.test.js server/realm.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Sửa realm và theme.**
  - Vai `{ "name": "designer-bo", "description": "Quản trị quy trình cấp Bộ: chỉ xem và chạy thử trong Xưởng" }`.
  - Người dùng như `quantri`, với:
    - `username`: `quantri.bo` hoặc `quantri.bo.dongnai`;
    - `email`: `<username>@vnegov.local`;
    - `firstName` `Lan`, `lastName` `Ngô`;
    - `realmRoles: ["default-roles-vnegov", "designer-bo"]`.
  - Theme dữ liệu: `{ username, name: 'Ngô Lan', role: 'designer-bo', place: null }`.
  - `tai-khoan.js`: thêm `['designer-bo', 'Quản trị nghiệp vụ (Bộ)']` sau dòng `designer`.
- [ ] **Step 4: `scripts/upgrade-roles.sh`.**
  - Header `#` sau shebang. Phần đầu theo cùng mẫu `upgrade-guest.sh:21-34` (`set -euo pipefail`, `cd` về gốc, nạp `ENV_FILE`, `dc`, `kc`, `config credentials`), nhưng **không** có dòng kiểm `GUEST_CLIENT_SECRET`: script phải chạy được trên stack chưa có khoá đó. `kc()` chỉ truyền `KC_PW`: `kc() { KC_PW=$KEYCLOAK_ADMIN_PASSWORD dc exec -T -e KC_PW keycloak sh -c "$1"; }`. Kèm `: "${DEMO_USER_PASSWORD:?run ./scripts/init-env.sh first}"`.
  - Chú thích vì sao: Keycloak chỉ nhập realm ở lần chạy đầu; script không được `deploy-prod.sh` gọi, phải chạy tay (spec D18).
  - Các lệnh quyết định an toàn (không lộ mật khẩu, chạy lại được):

  ```bash
  REALM_FILE=${REALM_FILE:-./platform/keycloak/realm-vnegov.json}
  if ! kc "$KCADM get roles/designer-bo -r vnegov >/dev/null 2>&1"; then
    kc "$KCADM create roles -r vnegov -s name=designer-bo -s 'description=Quản trị quy trình cấp Bộ: chỉ xem và chạy thử trong Xưởng'"
    echo "keycloak: added role designer-bo"; changed=1
  fi
  for u in $(jq -r '.users[] | select((.realmRoles // []) | index("designer-bo")) | .username' "$REALM_FILE"); do
    if [ -z "$(kc "$KCADM get users -r vnegov -q username=$u -q exact=true --fields id --format csv --noquotes")" ]; then
      # The password is read by jq from the environment and goes to kcadm on stdin: never on a command line.
      jq --arg u "$u" '.users[] | select(.username == $u) | del(.realmRoles) | .credentials = [{type: "password", value: $ENV.DEMO_USER_PASSWORD, temporary: false}]' "$REALM_FILE" |
        dc exec -T keycloak sh -c "$KCADM create users -r vnegov -f - >/dev/null"
      echo "keycloak: added user $u"; changed=1
    fi
    kc "$KCADM add-roles -r vnegov --uusername $u --rolename designer-bo"
  done
  [ "$changed" = 1 ] || echo "Bộ/Sở roles already set up"
  ```
  
  `$u` đến từ tệp realm trong kho và chỉ gồm chữ thường và dấu chấm. Script kiểm `[[ $u =~ ^[a-z.]+$ ]]` trước khi dùng, sai thì dừng với lỗi.
- [ ] **Step 5: README.**
  - Bảng tài khoản thêm hàng `quantri.bo` (`quantri.bo.dongnai` ở instance Đồng Nai): «Quản trị nghiệp vụ cấp Bộ, chỉ xem và chạy thử ở Xưởng và Kho (`designer-bo`)».
  - Hàng `quantri` thành «… cấp Sở (`designer`)».
  - Sau đoạn `:157` thêm: máy cài trước khi có vai Bộ chạy `./scripts/upgrade-roles.sh` sau `docker compose up -d` (stack khác: `ENV_FILE=.env.hcm ./scripts/upgrade-roles.sh`). Script chạy lại được, giữ nguyên người dùng và hồ sơ; `deploy-prod.sh` không tự chạy nó.
- [ ] **Step 6:** `bash -n scripts/upgrade-roles.sh && cd app && npm test && npm run lint && cd .. && uvx reuse lint`. Kỳ vọng PASS. Có `shellcheck` thì chạy thêm `shellcheck scripts/upgrade-roles.sh`, kỳ vọng không lỗi; nếu không có, ghi lại trong báo cáo.
- [ ] **Step 7: Commit** `feat: add the Bộ designer role and accounts, with an upgrade script for running machines`.

---

### Task 6: Cổng `designerOnly` và `designerAny` trên máy chủ

Mức: standard. Docker: không. Phụ thuộc: không (song song).

**Files:**
- Modify:
  - `app/server/designer.js:27-28`;
  - `app/server/routes/designer.js` (`:35`, `:47`, `:59-60`, `:113-114`, `:139-140`);
  - `app/server/routes/packages.js` (`:98`, `:103`, `:110`, `:146`, `:148`, `:150`, `:172`);
  - `app/server/routes/readings.js` (`:298-299`).
- Create: `app/server/routes/roles.test.js`

**Interfaces:**
- Produces: `SO_ROLE`, `BO_ROLE`, `BO_READ_ONLY`, `designerOnly`, `designerAny` (Hợp đồng dùng chung).

- [ ] **Step 1: Test hỏng `roles.test.js`.**
  - Dựng app như `designer.test.js:438-446`: `buildApp({ logger: false, verifyUser, bffToken: async () => 's', gw: async () => [] })`, với `verifyUser` trả `roles` theo người gọi. Ngay sau `buildApp` và trước `inject` đầu tiên, thêm `app.addHook('onRoute', (r) => routes.push(r))`.
  - Test `every workshop and store route uses one of the two guards`:
    - `routes` không rỗng;
    - mọi tuyến có `url` bắt đầu bằng `/api/designer`, `/api/packages`, `/api/sources`, `/api/publishers` có `preHandler` bằng (`===`, hoặc mảng chứa) `designerOnly.preHandler` hoặc `designerAny.preHandler`.
  - Test `the read and try routes are exactly the designerAny ones`: tập `${method} ${url}` của tuyến dùng `designerAny` bằng đúng `READ_ROUTES`, chép nguyên hàng đầu của bảng spec mục 5 với `url` dạng Fastify (`/api/designer/lookup/:code`). Fastify 5 tự sinh tuyến `HEAD` cho mỗi `GET` (`exposeHeadRoutes`), và hook có thể thấy chúng. Phép so tập này bỏ `HEAD`; phép kiểm «mọi tuyến dùng một cổng» ở trên vẫn tính cả `HEAD`. Không nới phép so theo cách nào khác.
  - Test `a Bộ designer is refused every write route with its own sentence`: với `roles: ['designer-bo']`, mỗi tuyến `designerOnly` (thay `:code` bằng `9.000001`, `:id` bằng `00000000-0000-0000-0000-000000000000`, thân `{}` JSON) trả 403 và `message === BO_READ_ONLY`.
  - Test `a Bộ designer reaches every read route`: mỗi tuyến `READ_ROUTES` trả mã khác 403 và khác 401. Mã khác thì được, vì `gw` giả trả rỗng.
  - Test `ACCESS_CASES`: với mỗi ca, `designerAny` qua khi kết quả khác `null`; `designerOnly` qua chỉ khi kết quả là `'so'`. Người không vai nhận câu cũ «Chỉ người thiết kế thủ tục được dùng chức năng này».
- [ ] **Step 2:** `cd app && node --test server/routes/roles.test.js`. Kỳ vọng FAIL (chưa có `designerAny`).
- [ ] **Step 3: Cài.**
  - `designer.js`:
    - `const isSo = (roles) => roles.includes(SO_ROLE)`;
    - `designerOnly` ném `HttpError(403, BO_READ_ONLY)` khi chỉ có `BO_ROLE`, và câu cũ khi không có vai nào;
    - `designerAny` ném câu cũ khi không có vai nào;
    - chú thích một dòng: mọi tuyến ghi là của Sở (spec D14).
  - Ba tệp tuyến: đổi đúng 13 tuyến của hàng đầu bảng sang `designerAny`, kể cả các tuyến dạng `{ ...designerOnly, config }`. Không đổi gì khác.
- [ ] **Step 4:** `cd app && npm test && npm run lint`. Kỳ vọng PASS, kể cả mọi test 403 cũ ở `designer.test.js`, `packages.test.js`, `readings.test.js`.
- [ ] **Step 5: Commit** `feat: let the Bộ role read and try in the workshop while only Sở writes`.

---

### Task 7: Vai ở web, Shell và Kho chỉ đọc cho vai Bộ

Mức: standard. Docker: không. Phụ thuộc: T1. Song song với T4: không chung tệp nào.

**Files:**
- Create: `app/web/lib/roles.js`, `app/web/lib/roles.test.js`
- Modify:
  - `app/web/components/Shell.js` (`:31`, `:39-40`);
  - `app/web/app/(main)/kho/page.js`;
  - `app/web/app/(main)/kho/Compare.js`.

**Interfaces:**
- Consumes: `.role-banner` (T1).
- Produces: `workshopAccess`, `SO_ROLE`, `BO_ROLE`, `BO_WORKSHOP_BANNER`, `BO_STORE_BANNER` (Hợp đồng dùng chung). `Compare` nhận thêm `readOnly`.

- [ ] **Step 1: Test hỏng `roles.test.js`.**
  - `ACCESS_CASES`, chú thích «same cases as app/server/routes/roles.test.js: change both together».
  - `workshopAccess(undefined)`, `workshopAccess('designer')` (không phải mảng): `null`.
  - Hai câu dải chữ đúng nguyên văn.
- [ ] **Step 2:** `cd app && node --test web/lib/roles.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài `roles.js`.**
- [ ] **Step 4: Shell.**
  - `/thiet-ke` và `/kho` nhận `role: [SO_ROLE, BO_ROLE]`.
  - `ROLE_LABEL` có `designer: 'Quản trị quy trình (Sở)'` và `'designer-bo': 'Quản trị quy trình (Bộ)'`.
- [ ] **Step 5: Kho.**
  - `kho/page.js` tính `readOnly = workshopAccess(kc.tokenParsed?.realm_access?.roles) === 'bo'`.
  - Khi `readOnly`:
    - `<p className="role-banner"><span aria-hidden="true">i </span>{BO_STORE_BANNER}</p>` đặt ngay dưới `h2#h-kho` (`:498`);
    - không vẽ các nút ghi:
      - hành động của thẻ gói `:52-55` (Tin cậy, Lấy về, Cài gói);
      - «Cài từ tệp» `:109`;
      - «Huỷ hẹn», «Quay lại», «Gỡ» `:231-242`;
      - «Làm mới» `:334`;
      - biểu mẫu thêm nguồn `:360-394`;
    - công tắc `:352` thay bằng chữ `s.enabled ? 'Đang bật' : 'Đã tắt'`;
    - nút «So sánh» `:299` giữ nguyên, vì so sánh là đọc;
    - `Compare` nhận `readOnly` và không vẽ biểu mẫu nâng cấp (`Compare.js:184`, `:197-198`).
  - `TrustDialog` và `InstallDialog` chỉ mở từ các nút đã ẩn, nên không sửa.
- [ ] **Step 6:** `cd app && npm test && npm run lint && npm run build`. Kỳ vọng PASS.
- [ ] **Step 7: Commit** `feat: open the workshop and the store to the Bộ role, the store read-only`.

---

### Task 8: Xưởng chỉ xem và chạy thử cho vai Bộ

Mức: standard. Docker: không. Phụ thuộc: T4 (cùng `page.js`, `WorkshopFooter.js`, `globals.css`, `CHANGELOG.md`), T7 (`roles.js`, `.role-banner`).

**Files:**
- Modify:
  - `app/web/app/(main)/thiet-ke/page.js` (dưới `h2#h-designer` `:531`, chỗ dùng `ReadButton` `:599`, `:606`, truyền `readOnly` cho footer `:731`);
  - `app/web/app/(main)/thiet-ke/WorkshopFooter.js` (`:139-147`);
  - `app/web/app/globals.css` (`.role-banner`);
  - `CHANGELOG.md`.

**Interfaces:**
- Consumes: `workshopAccess`, `BO_WORKSHOP_BANNER` (T7).
- Produces: `WorkshopFooter` nhận thêm `readOnly`.

- [ ] **Step 1: `page.js`.**
  - `const readOnly = workshopAccess(kc.tokenParsed?.realm_access?.roles) === 'bo'`.
  - Khi `readOnly`, `<p className="role-banner">…{BO_WORKSHOP_BANNER}</p>` đặt ngay dưới `h2`, cả ở màn danh sách lẫn khi đang sửa.
  - Hai `ReadButton` không vẽ. `Provenance`/`MadeFrom` giữ nguyên, vì đó là chữ.
  - `readerFor` không bao giờ mở, vì không còn nút mở.
- [ ] **Step 2: `WorkshopFooter`.** Khi `readOnly`, không vẽ «Lưu nháp» và nút xuất bản (`d-publish`). «Chạy thử» giữ nguyên điều kiện cũ. `useEffect` trả tiêu điểm về `publishButton` vẫn an toàn khi ref rỗng (`?.`).
- [ ] **Step 3: CSS** `.role-banner` theo T1 (`--info-700` trên `--info-50`, `--radius-card`, khoảng đệm như `.status`). Dùng chung cho Kho (T7 chỉ thêm lớp vào JSX).
- [ ] **Step 4:** `cd app && npm test && npm run lint && npm run build`. Kỳ vọng PASS.
- [ ] **Step 5: CHANGELOG** `[Unreleased]` / Added: «Vai `designer-bo` (Bộ) xem và chạy thử ở Xưởng và Kho, không lưu, xuất bản hay cài gói; tài khoản thử `quantri.bo` (`quantri.bo.dongnai` ở Đồng Nai). Vai `designer` (Sở) không đổi.» Kèm dòng **Nâng cấp:** «máy đã cài chạy `./scripts/upgrade-roles.sh` một lần; `deploy-prod.sh` không tự chạy.» theo mẫu mục khách (`CHANGELOG.md:47`).
- [ ] **Step 6: Commit** `feat: make the workshop read-and-try for the Bộ role`.

---

### Task 9: Hàm thuần cho xem trước và chữ thẻ thủ tục của người dân

Mức: standard. Docker: không. Phụ thuộc: không (song song).

**Files:**
- Create:
  - `app/web/lib/serviceRow.js`, `app/web/lib/serviceRow.test.js`;
  - `app/web/lib/phonePreview.js`, `app/web/lib/phonePreview.test.js`.
- Modify: `app/web/app/(main)/thu-tuc/page.js` (`:33-34`, `:156-158`)
- Test (chỉ thêm): `app/server/catalog.test.js` (`SUMMARY_CASES`)

**Interfaces:**
- Consumes: `start` (`web/lib/flowSim.js:152`), `stepKeys` (`web/lib/flowOps.js:69`), `vnNumber` (`web/lib/reader.js:197`).
- Produces: `serviceLine`, `documentsLine`, `draftSummary`, `listCard`, `zeroFeeWarning`, `previewProgress` (Hợp đồng dùng chung).

- [ ] **Step 1: Test đặc tả hỏng `serviceRow.test.js`**, ghim chữ của `/thu-tuc` hiện nay:
  - `{ code: '1.001193', price: 0, processingTime: 'P5D' }` → `Mã 1.001193 · Miễn phí · giải quyết trong 5 ngày`;
  - `price: null`, `processingTime: 'PT8H'` → `Mã 1.001193 · Chưa rõ lệ phí` (không có phần hạn);
  - `price: 1500000`, `processingTime: null` → `Mã 1.001193 · 1.500.000 đồng`;
  - `documentsLine({ documentsRequired: [{ name: 'Tờ khai' }, { name: 'CCCD' }] })` → `Giấy tờ: Tờ khai; CCCD`;
  - `documentsLine({ documentsRequired: [] })` → `null`.
- [ ] **Step 2:** `cd app && node --test web/lib/serviceRow.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài `serviceRow.js`** bằng đúng hai biểu thức của `thu-tuc/page.js:33-34`.
  - Thay `:156` bằng `<p className="doc-meta">{serviceLine(s)}</p>`.
  - Thay `:158` bằng `{documentsLine(s) && <p className="ai">{documentsLine(s)}</p>}`.
  - Xoá `fee`, `days` cục bộ.
  - Chữ hiện ra không đổi: `{days && <> · giải quyết trong {days} ngày</>}` cho ra đúng chuỗi đó.
- [ ] **Step 4: Test hỏng `phonePreview.test.js`.**
  - `SUMMARY_CASES` (chú thích «same cases as app/server/catalog.test.js: change both together»), mỗi ca là `[bản nháp, mong đợi]`:
    - bản nháp có `offers.price: 0`, `processingTime: 'P1D'`, `documentsRequired` có một tên `'Tờ khai'` → `price: 0`, `processingTime: 'P1D'`, `documentsRequired: [{ name: 'Tờ khai' }]` (theo hình dạng gốc);
    - không có `offers` → `price: null`;
    - không có `processingTime` → `null`.
  
    Ở `catalog.test.js`, cùng bảng, so `serviceSummary({ code: s.identifier, name: s.name, jsonld: s })` trên các khoá `code`, `name`, `documentsRequired`, `price`, `processingTime`.
  - `draftSummary` bỏ giấy tờ tên rỗng; `catalog.test.js` không có ca giấy tờ rỗng.
  - `listCard` của bản nháp chưa có mã: `meta` bắt đầu bằng `Chưa có mã · `; tên rỗng thì `name === null`.
  - `zeroFeeWarning`:
    - `price: 0` và mô tả rỗng → câu D11;
    - `price: 0` và mô tả `'Miễn lệ phí'` → `null`;
    - `price: 50000` → `null`.
  - `previewProgress`, bản nháp ba bước mặc định (`tiep-nhan` 0 giờ, `tham-dinh` 8 giờ, `ky` 4 giờ):
    - `problem === null`;
    - `steps` là bốn bước (thêm `Trả kết quả` của `flowShape`), mọi `state` là `'todo'`;
    - `steps[1].ten === 'Thẩm định (dự kiến 8 giờ)'`, `steps[0].ten` không có ngoặc;
    - `text === 'Dự kiến giải quyết trong 12 giờ làm việc kể từ khi tiếp nhận.'`.
  - Có `x:xacMinh: { so_gio: 2.5 }`: `text` có thêm câu `Nếu cần xác minh, hồ sơ có thêm bước Xác minh (dự kiến 2,5 giờ).`
  - Không có `x:flow`: `{ progress: null, problem: 'Bản nháp chưa có luồng xử lý; lưu nháp để có luồng mặc định' }`. Hai mã trùng hay không có `lanh-dao`: `problem` là đúng câu của `start`.
  - Khoá các bước luôn không trùng (`stepKeys`).
- [ ] **Step 5:** `cd app && node --test web/lib/phonePreview.test.js server/catalog.test.js`. Kỳ vọng FAIL ở `phonePreview`; `catalog` PASS, vì bảng mô tả hành vi hiện có.
- [ ] **Step 6: Cài `phonePreview.js`.** Tổng giờ là tổng `so_gio` các bước khai báo (`initialDeadline`, `deadlines.js:29-30`).
- [ ] **Step 7:** `cd app && npm test && npm run lint && npm run build`. Kỳ vọng PASS.
- [ ] **Step 8: Commit** hai commit:
  - `refactor: share the citizen procedure row text through a tested helper` (`serviceRow` cùng `thu-tuc/page.js`);
  - `feat: add pure helpers for the faithful phone preview` (`phonePreview` cùng `catalog.test.js`).

---

### Task 10: Xem trước hai màn trong khung điện thoại

Mức: most capable (inert, aria-hidden, id trùng, chiều cao khung). Docker: không. Phụ thuộc: T8 (cùng `page.js`, `globals.css`, `CHANGELOG.md`), T9.

**Files:**
- Modify:
  - `app/web/app/(main)/thiet-ke/Preview.js`;
  - `app/web/app/(main)/thiet-ke/page.js:730` (`<PreviewColumn s={s} areas={areas} />`);
  - `app/web/app/globals.css` (`:439-447`);
  - `CHANGELOG.md`.

**Interfaces:**
- Consumes: `listCard`, `zeroFeeWarning`, `previewProgress` (T9); `StepPath` (`web/components/StepPath.js`); `Fields`; `fieldsAsForm`.
- Produces: `PreviewColumn({ s, areas })`.

- [ ] **Step 1: Nhóm nút** (spec D12):
  - `const [screen, setScreen] = useState('nop-ho-so')`;
  - `<div className="phone-screens" role="group" aria-label="Màn hình xem trước">` với hai nút `type="button"` `aria-pressed`, đặt trước `.phone-frame`, ngoài phần `aria-hidden`.
- [ ] **Step 2: Màn «Danh sách».** Trong phần `inert`: `<article className="row" data-domain=…>` với `meta`, `h3` (hoặc «Tên thủ tục» lớp `is-empty`), `documents` và `<button type="button" className="primary">Tạo hồ sơ</button>`. Đặt chú thích «same markup as thu-tuc/page.js service row: change both together».
- [ ] **Step 3: Màn «Nộp hồ sơ»**, theo `thu-tuc/page.js:172-203`: `<div className="sheet">` (không dùng `form`, để Enter không gửi gì), gồm:
  - `h3`;
  - hộp `assist` với `textarea id="xem-truoc-story"` và nút «Điền sẵn»;
  - ô chọn phường `id="xem-truoc-ward"` với `areas ?? []`;
  - `Fields` trong `fieldset disabled` như hiện nay (`values={{}}`);
  - «Giấy tờ phải nộp» như hiện nay;
  - `p.phone-label` «Sau khi nộp, hồ sơ đi qua các bước», rồi `<StepPath progress={progress} />` hoặc `<p className="is-empty">{problem}</p>`;
  - hai nút «Quay lại danh sách» và «Gửi hồ sơ».
- [ ] **Step 4: Dưới khung.** Giữ dòng chú (sửa thành «Bản xem trước tĩnh, đúng chữ người dân sẽ thấy; nhập ở phần Thủ tục.») và `CertificateSample`. Thêm `<p className="doc-meta" data-tone="warn">{zeroFeeWarning(s)}</p>` khi khác `null`.
- [ ] **Step 5: CSS.**
  - `.phone-screens`: cùng bề rộng `min(100%, 360px)` với khung, bo góc trên.
  - `.phone-frame` mất bo góc trên khi đi sau nó.
  - `.phone-frame .row`, `.phone-frame .sheet` bỏ viền và lề ngoài của bản trang để vừa 360px.
  - Chiều cao tối đa của khung trừ thêm chiều cao nhóm nút (giữ luật «cả khung nằm giữa thanh điều hướng và chân trang» của `DESIGN.md:430`).
  - Không cuộn ngang ở 390px.
- [ ] **Step 6:** `cd app && npm test && npm run lint && npm run build`. Kỳ vọng PASS.
- [ ] **Step 7: CHANGELOG** `[Unreleased]` / Changed: «Xưởng: cột Người dân sẽ thấy có hai màn Danh sách và Nộp hồ sơ, đúng chữ trang người dân, kèm dòng thời gian các bước với giờ dự kiến.»
- [ ] **Step 8: Commit** `feat: preview the citizen's list card and filing screen in the phone frame`.

---

### Task 11: Tài liệu

Mức: standard. Docker: không. Phụ thuộc: T5 (README tài khoản), T10.

**Files:**
- Modify:
  - `docs/guides/them-quy-trinh.md` (viết lại);
  - `README.md` (`:111`, `:117`, `:123`, `:131`, `:259`, `:279`, «Hạn chế đã biết» `:303-346`);
  - `docs/architecture.md` (`:85`, `:166`, `:213`, `:221`, `:231`, `:241`, `:265`);
  - `CHANGELOG.md`.

- [ ] **Step 1: Viết lại hướng dẫn** (spec mục 6), giữ nguyên chữ hai tiêu đề `## Nhập theo mã thủ tục` và `## Đọc từ tài liệu`.
  - Đầu tệp: hai vai. Sở đăng nhập `quantri` và làm mọi bước; Bộ đăng nhập `quantri.bo`, chỉ xem và chạy thử, thấy dải chữ D16.
  - Các bước, theo thứ tự:
    1. mở Xưởng;
    2. Nguyên liệu;
    3. thông tin chung và nơi nộp;
    4. tờ khai;
    5. luồng (trình sửa, kéo, ↑ ↓, hoàn tác, nhánh, ngân sách giờ);
    6. căn cứ;
    7. xem trước hai màn (Danh sách, Nộp hồ sơ, cảnh báo lệ phí 0, dòng thời gian dự kiến), giấy mẫu, chạy thử;
    8. lưu nháp và xuất bản (hộp xác nhận, «Xem bản đồ phường», bản đồ sau xuất bản, «mọi phường của đơn vị»);
    9. kiểm hồ sơ thật.
  - Mục Giới hạn:
    - bỏ câu «thuộc Đợt 4»;
    - thêm: khung xem trước không nhận thao tác, bản đồ chỉ có tâm phường, Bộ không xuất bản lớp quốc gia, Bộ không chạy thử thủ tục chưa lưu lần nào;
    - giữ câu 2.000635 là M06.
  - Lệnh nào cũng chạy được đúng như viết. Liên kết `docs/` tương đối.
- [ ] **Step 2: README.**
  - `:111`: Sở là `quantri`.
  - `:123`: Kho vai `designer`, Bộ chỉ xem.
  - `:259`: vai realm thêm `designer-bo`.
  - `:279`: mô tả hướng dẫn thêm bản đồ, xem trước hai màn, vai Bộ/Sở.
  - «Hạn chế đã biết» thêm:
    - bản đồ chỉ có tâm phường;
    - «phường nhận» là cả instance;
    - Bộ chỉ xem và chạy thử, không xuất bản lớp quốc gia;
    - máy cũ cần `upgrade-roles.sh` chạy tay.
  - Kiểm hai neo `#nhập-theo-mã-thủ-tục`, `#đọc-từ-tài-liệu` (`:117`, `:131`) còn trúng tiêu đề.
- [ ] **Step 3: `docs/architecture.md`.**
  - `:85` thêm `designer-bo`.
  - `:213` thêm `WardMap.js` và các hàm `wardMap.js`, `phonePreview.js`, `serviceRow.js`, `roles.js`.
  - `:221`, `:241`, `:265`: tuyến đọc và thử là «vai `designer` hoặc `designer-bo`».
  - Một đoạn «Vai Bộ và Sở» tóm bảng cổng (trỏ spec), kể cả test liệt kê tuyến.
  - `:231` thêm bản đồ và `lat`/`lon` của `/public/areas`.
- [ ] **Step 4: CHANGELOG** `[Unreleased]` / Changed: «Hướng dẫn thêm thủ tục viết lại cho Xưởng hoàn chỉnh.»
- [ ] **Step 5:** `uvx reuse lint`. Đối chiếu mỗi lệnh mới trong tài liệu với script và tuyến có thật (`ls scripts/`, `grep` tên tuyến). Kỳ vọng PASS.
- [ ] **Step 6: Commit** `docs: rewrite the procedure guide for the finished workshop`.

---

### Task 12: `e2e.sh` cho toạ độ phường và cổng vai Bộ

**Điều kiện trước** (cho T12 và T13): `.env.hcm` không có trong worktree này (đã kiểm bằng `test -e`, không đọc tệp). Chạy tác vụ từ checkout đang giữ stack `hcm` và tệp `.env.hcm` của nó, hoặc người điều phối chỉ ra nơi đó. Không chép hay tạo tệp `.env*`: đó là hard stop.

Mức: standard. Docker: có (stack `hcm`). Phụ thuộc: T2, T5, T6.

**Files:**
- Modify: `scripts/e2e.sh` (`:55-57`, `:456`, cuối khối M05 sau `:471`)

- [ ] **Step 1: Đưa vai Bộ lên stack thử** (stack đã nhập realm trước khi có vai): `ENV_FILE=.env.hcm ./scripts/upgrade-roles.sh` hai lần. Kỳ vọng: lần đầu in `keycloak: added role designer-bo` và `keycloak: added user quantri.bo`; lần hai in `Bộ/Sở roles already set up`. Dựng lại ảnh `app` của stack `hcm` cho các thay đổi T2, T6 (`docker compose --env-file .env.hcm up -d --build app`).
- [ ] **Step 2: Thêm kiểm vào `e2e.sh`.**
  - Sau `:56`: `check "Bộ role" designer-bo "$(call quantri.bo /me | jq -r '.roles[] | select(. == "designer-bo")')"` và `check "Bộ holds no Sở role" 0 "$(call quantri.bo /me | jq '[.roles[] | select(. == "designer")] | length')"`.
  - `:57`: câu «citizen holds no staff role» đếm cả `designer-bo`.
  - Thay `echo` ở `:456` bằng `check "reading: another designer sees none of these readings" 0 "$(call quantri.bo "/designer/services/$doc_code/readings" | jq length)"`.
  - Khối mới sau `:471`:
    - `/public/areas`:
      - khoá của hàng đầu là `["code","lat","lon","name"]`;
      - mọi hàng có `lat` và `lon` là số;
      - số hàng bằng `tail -n +2 "app/data/${AREAS_FILE:-areas-hcm.csv}" | cut -d, -f5 | sort -u | wc -l | tr -d ' '` (`tr` vì `wc` của BSD đệm dấu cách).
    - Bộ được đọc và thử, mỗi tuyến 200:
      - `GET /designer/services`;
      - `GET /designer/lookup/1.000894`;
      - `POST /designer/flow-check` với thân `{"flow":[],"processingTime":"P1D"}` (mẫu ở `DocReader.js:59`);
      - `GET /packages/installed`.
    - Bộ bị chặn ghi, mỗi tuyến 403, kèm `message` đúng câu D15 ở tuyến đầu:
      - `PUT /designer/services/$doc_code` với `$published`;
      - `POST /designer/services/$doc_code/publish`;
      - `POST /packages/pull` với `{}`.
    - Sau đó bản sao vẫn do `quantri` sửa sau cùng: `updated_by` của `$doc_code` là `quantri`.
- [ ] **Step 3:** `ENV_FILE=.env.hcm ./scripts/e2e.sh`. Kỳ vọng mọi dòng mới `ok`. Dòng cũ hỏng vì lý do đã biết của stack `hcm` (chứng thư đã thu hồi làm «reading: the copy is published» đỏ) thì ghi vào báo cáo, không sửa ở đây.
- [ ] **Step 4: Commit** `test: cover the area coordinates and the Bộ role guards end to end`.

---

### Task 13: Kiểm trong trình duyệt thật ở 1280 và 390 px (chỉ báo cáo)

**Điều kiện trước** (cho T12 và T13): `.env.hcm` không có trong worktree này (đã kiểm bằng `test -e`, không đọc tệp). Chạy tác vụ từ checkout đang giữ stack `hcm` và tệp `.env.hcm` của nó, hoặc người điều phối chỉ ra nơi đó. Không chép hay tạo tệp `.env*`: đó là hard stop.

Mức: standard. Docker: có (stack `hcm`). Phụ thuộc: T11, T12 (vai Bộ trên stack, bản sao `e2e.doc-doc`).

**Files:** không có. Tác vụ này **không sửa mã**: ghi lỗi tìm thấy (bước, khung nhìn, cách tái hiện) vào báo cáo cuối để người điều phối giao tác vụ `fix:` riêng.

- [ ] **Step 1: Bản đồ, `quantri`, mở `e2e.doc-doc`, 1280 px.**
  - «Xuất bản cho 168 phường…» → hộp xác nhận → «Xem bản đồ phường». Vùng bản đồ hiện trên vùng tab, có Côn Đảo trong ô phụ có tên, dòng «168 phường sẽ nhận gói khi xuất bản», bảng 168 tên mở được.
  - Tiêu điểm ở lại trên nút; Esc đóng hộp và bản đồ.
  - Chân trang không cao thêm.
  - Xuất bản trên `hcm` có thể bị từ chối (chứng thư thu hồi): ghi lại kết quả. Nếu thành công, bản đồ trong «Đã xuất bản» sáng dần một lần.
  - Bật giảm chuyển động (DevTools Rendering) thì bản đồ hiện ngay trạng thái cuối.
- [ ] **Step 2: Xem trước.**
  - Hai nút đổi màn, `aria-pressed` đúng.
  - «Danh sách» khớp chữ thẻ ở `/thu-tuc` của cùng thủ tục đã xuất bản (so bằng mắt hai tab).
  - Lệ phí 0 chưa mô tả thì cảnh báo hiện dưới khung.
  - «Nộp hồ sơ» có ô chọn phường đủ phường, tờ khai, giấy tờ, dòng thời gian «dự kiến».
  - Xoá bước Lãnh đạo thì dòng thời gian thay bằng câu lý do.
  - Không cuộn ngang ở 390 px.
  - Cây trợ năng không có nội dung khung, chỉ có hai nút.
- [ ] **Step 3: `quantri.bo`.**
  - Menu có «Thiết kế thủ tục» và «Kho thủ tục»; nhãn vai «Quản trị quy trình (Bộ)».
  - Xưởng: dải chữ; không có «Lưu nháp», «Xuất bản…», «Đọc từ tài liệu»; «Chạy thử», «Xem giấy mẫu», «Tra mã» chạy được.
  - Kho: dải chữ; không có nút ghi nào; «So sánh» mở được và không có nút nâng cấp.
  - DevTools Network: không có yêu cầu nào trả 403 trong lúc dùng bình thường.
- [ ] **Step 4: Trang đăng nhập.** Nhóm «Quản trị nghiệp vụ (Bộ) (1)» có `quantri.bo`.
- [ ] **Step 5: `/thu-tuc`** (người dân, không đăng nhập): thẻ thủ tục giữ đúng chữ như trước Đợt 4 (so với ảnh chụp ở `main`).
- [ ] **Step 6:** Ghi kết quả từng bước vào báo cáo cuối (đạt / không đạt kèm cách tái hiện). Không tạo tệp báo cáo.

---

## Bảng phủ spec

| Mục spec | Tác vụ (test) |
|---|---|
| 1 Tiêu chí 1 (bản đồ sau xuất bản, chữ, bảng, giảm chuyển động) | T1, T3 (`wardMap.test.js`), T4, T13 |
| 1 Tiêu chí 2 (bản đồ tĩnh từ hộp xác nhận) | T1, T4, T13 |
| 1 Tiêu chí 3 (`/public/areas` có `lat`, `lon`) | T2 (`workflow.test.js`), T12 |
| 1 Tiêu chí 4 (hai màn, `StepPath` thật, «dự kiến») | T1, T9 (`phonePreview.test.js`), T10, T13 |
| 1 Tiêu chí 5 (vai và tài khoản Bộ, Sở không đổi) | T5 (`loginTheme.test.js`, `realm.test.js`), T12 |
| 1 Tiêu chí 6 (403 cho ghi, đọc được, giao diện, test đủ tuyến) | T6 (`roles.test.js`), T7, T8, T12, T13 |
| 1 Tiêu chí 7 (`upgrade-roles.sh`) | T5, T12 (chạy hai lần) |
| 1 Tiêu chí 8 (hướng dẫn, README) | T11 |
| 2 D1, D6, D7 (SVG chấm, hình chiếu, ô phụ, chuyển động) | T1, T3, T4 |
| 2 D2, D10–D13 (xem trước, tách `fee`/`days`, lệ phí 0, nút, dòng thời gian) | T1, T9, T10 |
| 2 D3, D14–D17 (vai, bảng cổng, câu 403, giao diện Bộ, tài khoản) | T5, T6, T7, T8 |
| 2 D4 (hướng dẫn) | T11 |
| 2 D5 (hình dạng tuyến) | T2 |
| 2 D8 (chỗ đặt bản đồ) | T1, T4 |
| 2 D9 (hàm thuần, không test JSX) | T3, T7, T9; kiểm vẽ ở T13 |
| 2 D18 (script nâng cấp chạy tay) | T5, T8 (CHANGELOG), T11 (README) |
| 2 D19 (không ADR) | Không có tác vụ |
| 7 Ngoài phạm vi | Global Constraints (hard stops, không đổi tên `designer`) |
| 8 Rủi ro | T5, T8, T11 (README, CHANGELOG «Nâng cấp:»), T11 (giới hạn) |

## Vấn đề spec (ghi lại, không sửa spec)

1. Tiêu chí 2 nói bản đồ xem được trên `hcm` «vì xuất bản không thành công». Việc xuất bản có thành công trên `hcm` hay không không do Đợt 4 quyết; T13 ghi kết quả thực tế.
2. D13 ghép giờ vào tên bước. `StepPath` đọc tên bước làm nhãn, nên trình đọc màn hình đọc cả «(dự kiến 8 giờ)»; như vậy là đúng ý, nhưng khác với trang «Hồ sơ của tôi».
3. D10 nói chép ba dòng JSX. Thẻ người dân còn có nhánh «Dùng thử với tư cách khách» / «Đăng nhập» (`thu-tuc/page.js:161-167`). Preview chỉ vẽ nút «Tạo hồ sơ» của người đã đăng nhập.
4. `catalog.test.js` dùng `serviceSummary` trên một hàng có `jsonld`. `draftSummary` bỏ giấy tờ tên rỗng còn `serviceSummary` thì không, vì máy chủ nhận hàng đã xuất bản. Vì vậy `SUMMARY_CASES` không có ca giấy tờ rỗng; ca đó chỉ có ở test web.
5. Spec mục 5 nói `onRoute` gom «mọi tuyến». Fastify chỉ gọi hook cho tuyến đăng ký sau khi hook được thêm. Các tuyến Xưởng/Kho nằm trong plugin được nạp lúc `ready()` (`server/index.js:131-136`), nên hook thêm ngay sau `buildApp` vẫn thấy chúng. Test đòi `routes` không rỗng để không bao giờ xanh oan.
6. «Phường» trong mọi câu chữ gồm cả xã và đặc khu, như nút «Xuất bản cho N phường» hiện nay (`workshop.js:347`). `/public/areas` không trả cột `type` nên chưa tách được.
