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
# Tiến độ thành dòng thời gian trao đổi: kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang `/theo-doi` có khối hồ sơ, thẻ người giữ không vạch màu (dải vai trò), và một dòng thời gian "Tiến độ" chứa luôn các tin trao đổi giữa người dân và Sở; cả ở Chữ lớn.

**Architecture:** Server chỉ thêm cột `question_messages.choice` và cờ `picked` trong `publicView`. Mọi việc xếp tin vào bước, đếm lượt, câu chữ từng bước, hạn trả lời là hàm thuần trong `app/web/lib/trackView.js` (có test `node --test`). Component đọc kết quả các hàm đó; `TrackTimeline` thay `TrackSteps` + `TrackThread`, `TrackDossier` thay dòng mã + câu hỏi.

**Tech Stack:** Next.js (React, `'use client'`), CSS thuần trong `app/web/app/screens/citizen.css`, Node `node:test`, PostgreSQL (PostgREST qua `gw`), Playwright e2e.

**Spec:** `docs/design/2026-11-19-tien-do-dong-thoi-gian-design.md` (đọc trước mọi task). Mockup đã duyệt: phương án A của `tien-do-v4.html` (scratchpad phiên, chỉ để tham khảo hình).

## Global Constraints

- Mọi file mới có header Apache-2.0 đầy đủ của CLAUDE.md mục 2, đúng cú pháp chú thích; không viết chuỗi SPDX ngoài header.
- `web/` và `server/` không import nhau.
- Chỉ dùng token của DESIGN.md mục 3; thang chữ 12, 13, 14, 15, 17, 20, 24, 34, 52; icon chỉ từ `@phosphor-icons/react`. Không vạch màu trái, không nền theo trạng thái trên thẻ người giữ.
- Đỏ `--accent` chỉ cho hành động; một nút chính mỗi lúc.
- Không tên cán bộ nào ra trang người dân. Không hiện qua lại nội bộ Sở.
- Lời trên trang tiếng Việt, đúng nguyên văn trong spec và trong các bảng dưới; Chữ lớn đổi "bạn" thành "bác".
- Commit: `<type>: <description>` tiếng Anh, một thay đổi mỗi commit, tác giả `ttadev24 <tta24.dev@gmail.com>`, không `Co-authored-by`, không dấu vết công cụ AI.
- Trong mỗi task chỉ chạy test tập trung (`node --test <file>`). Toàn bộ `npm test`, `npm run lint`, `uvx reuse lint`, `test-sql.sh`, `e2e-browser.sh` chạy một lần ở Task 7.

## Review Focus

1. **Trao đổi đã xoá** (câu đã kết thúc, có bước Làm rõ, `messages` rỗng): không được nói "Chưa có trao đổi nào", không có dòng "Sở hỏi thêm", bước Làm rõ hiện khung "đã xoá". Test ở Task 3.
2. **Làm rõ đang mở mà chưa có tin, hoặc tin cuối của Sở mà Sở không chờ** (`so-doc`): câu người giữ là "Chuyên viên Sở đang xem câu hỏi", không phải "đang đọc câu trả lời của bạn". Test ở Task 3.
3. **Sở gửi hai tin liền trong một lần chờ**: vẫn là một lượt ("lượt 1" cho cả hai, "1 lượt Sở hỏi"). Test ở Task 3.
4. **Gõ tay trùng nhãn lựa chọn**: không có chip "Bạn chọn" (chỉ tin có `choice` mới `picked`). Test ở Task 2.
5. **Hộp "Viết thêm cho Sở" đang mở khi Sở bắt đầu chờ hoặc câu hỏi thôi nhận tin**: chữ chuyển sang ô của thẻ người giữ, hoặc ô thành chỉ đọc, đúng như `TrackThread` hiện nay. Giữ ở Task 4, kiểm bằng e2e có sẵn ở Task 6.

---

### Task 1: Sửa DESIGN.md trước code

**Files:**
- Modify: `DESIGN.md` (mục 5: Holder card ~dòng 305, Progress ~306, Exchange ~307, Department answer on `/theo-doi` ~359, Tracking in Chữ lớn ~451; Journey 2 bảng dòng 87)
- Add: `docs/design/2026-11-19-tien-do-dong-thoi-gian-design.md`, `docs/design/2026-11-19-tien-do-dong-thoi-gian-plan.md` (chép từ checkout chính nếu đang ở worktree)

- [ ] **Step 1:** Viết lại các mục trên theo spec, mục "Thiết kế": Holder card (dải vai trò, bỏ vạch trái và `data-tone`, dòng phụ "Bước k/n"); Progress thành dòng thời gian có tin, cột vai trò từ 1024px, bộ lọc "Tất cả / Chỉ trao đổi", quy tắc lượt và xếp tin, các trường hợp biên; xoá mục Exchange như khối riêng (nội dung chuyển vào Progress, giữ hành vi "Viết thêm cho Sở"); thêm mục Dossier (`.track-dossier`); thứ tự khối mới ở dòng 359; Chữ lớn gộp màn Tiến độ và Trao đổi.
- [ ] **Step 2:** `grep -n "track-thread\|Trao đổi với Sở" DESIGN.md`: không còn chỗ nào mô tả khối riêng.
- [ ] **Step 3: Commit** `docs: describe the tracking timeline with the exchange inside its steps`

### Task 2: Server ghi lựa chọn và trả `picked`

**Files:**
- Create: `app/sql/029_question_message_choice.sql`, `app/sql/tests/029_question_message_choice_test.sql`
- Modify: `app/server/clarify.js` (`citizenMessage`, POST dòng ~233), `app/server/questions.js` (`publicView`, select messages dòng ~217 và map dòng ~228)
- Test: `app/server/clarify.test.js`

**Interfaces:**
- Produces: `publicView(...).messages[i]` = `{ from, text, at, options? , picked? }`; `picked: true` chỉ khi tin dân có `choice` khác NULL. Giá trị `choice` không bao giờ ra trang.

- [ ] **Step 1: Test hỏng** trong `clarify.test.js`, mục "choices and facts":
  - `test('a chosen option is stored with its value, a typed answer with none')`: sau `citizenMessage({... choice: 'ly-hon'})` thì `state.messages.at(-1).choice === 'ly-hon'`; sau `text: 'Đã ly hôn'` (trùng nhãn) thì `choice` là `undefined` hoặc `null`.
  - Mục "what the citizen sees": `test('only an answer given by a choice is marked as picked')`: `view([waiting()], [ruleAsk, { ...danMsg, body: 'Đã ly hôn', choice: 'ly-hon' }, { ...danMsg, body: 'Đã ly hôn', choice: null }])` thì `messages[1].picked === true`, `'picked' in messages[2] === false`, và không tin nào có khoá `choice`.
- [ ] **Step 2:** `cd app && node --test server/clarify.test.js`: hai test mới FAIL.
- [ ] **Step 3:** Migration `ALTER TABLE api.question_messages ADD COLUMN IF NOT EXISTS choice text;` cùng `COMMENT ON COLUMN` tiếng Việt ("Giá trị lựa chọn người dân bấm; NULL khi gõ tay hoặc tin của Sở"). Test SQL theo mẫu `027_question_clarify_test.sql` (`BEGIN; SET LOCAL ROLE app_service; ... ROLLBACK;`): chèn một tin có `choice`, một tin không, ASSERT đọc lại đúng.
- [ ] **Step 4:** `citizenMessage` thêm `choice: fact ? fact.value : null` vào body POST (chỉ khi `picked`). `publicView` thêm `choice` vào `select=` và `...(m.sender === 'dan' && m.choice != null ? { picked: true } : {})` trong map.
- [ ] **Step 5:** `node --test server/clarify.test.js server/questions.test.js`: PASS.
- [ ] **Step 6: Commit** `feat: record which citizen answers were a choice and mark them on the tracking view`

### Task 3: Logic dòng thời gian trong `trackView.js`

**Files:**
- Modify: `app/web/lib/trackView.js`
- Test: `app/web/lib/trackView.test.js`

**Interfaces (Produces, dùng ở Task 4 và 5):**
- `holderText(view, you = 'bạn')`: thêm khoá `'so-xem'` → `'Chuyên viên Sở đang xem câu hỏi'`; `holderOf` trả `'so-xem'` khi `view.holder === 'so-doc'` và `view.messages?.at(-1)?.from !== 'dan'`.
- Bỏ `holderTone` (thẻ không còn tông màu) cùng test của nó.
- `holderRole(view) -> 'ban' | 'chuyen-vien' | 'lanh-dao' | null`: `cho-ban`→`ban`; `so-doc`, `so-soan`, `gop-lam-ro`→`chuyen-vien`; `so-duyet`→`lanh-dao`; còn lại `null`.
- `export const ROLE_LABEL = { ban: 'Bạn', 'chuyen-vien': 'Chuyên viên Sở', 'lanh-dao': 'Lãnh đạo Sở' }` (Chữ lớn đổi `Bạn` thành `Bác` ở component).
- `exchangeOf(view) -> { byStep: { [stepKey]: Entry[] }, rounds: number, count: number }`; `Entry = { from: 'so' | 'dan', text, at, kind: 'ask' | 'answer' | 'more', round?: number, after?: string, picked?: boolean }`.
- `fmtSpan(ms) -> string`: `'dưới 1 phút'`, `'35 phút'`, `'2 giờ'`, `'1 giờ 18 phút'`, `'1 ngày'`, `'1 ngày 4 giờ'` (ngày thì bỏ phút).
- `dueLine(view, now = new Date(), you = 'bạn') -> { label, value, note }`.
- `stepLines(step, view, you = 'bạn') -> { notes: string[], box: string }`: `box` là câu cho khung nét đứt (`''` khi không có).
- `progressSummary(view) -> string`.
- `holderSub(view) -> string`.

- [ ] **Step 1: Test hỏng**, mỗi dòng một assert với đúng chữ dưới đây:
  - `exchangeOf`: tin `[so a, so b, dan c, dan d, so e]` cho `rounds 2`; `a` và `b` đều `round 1, kind 'ask'`; `c` có `kind 'answer'` và `after = fmtSpan(c.at - b.at)`; `d` có `kind 'more'`, không `after`; `e` có `round 2`; tất cả nằm ở `byStep['lam-ro']`. Tin dân trước tin Sở đầu tiên nằm ở `byStep['da-gui']` với `kind 'more'`. Câu không có bước `lam-ro` và chỉ có tin dân: tất cả ở `da-gui`. `picked` được giữ.
  - `fmtSpan`: `30_000`→`'dưới 1 phút'`, `35*60e3`→`'35 phút'`, `78*60e3`→`'1 giờ 18 phút'`, `120*60e3`→`'2 giờ'`, `28*3600e3`→`'1 ngày 4 giờ'`.
  - `dueLine`: `so-soan`, `dueAt` sau `now` 7 ngày 2 giờ → `{ label: 'Hạn trả lời', value: fmtDateTime(dueAt), note: 'còn 7 ngày' }`; còn 5 giờ → `'còn 5 giờ'`; còn 20 phút → `'còn dưới 1 giờ'`; đã qua → `'quá hạn'`; `cho-ban` → note `'tạm dừng trong lúc chờ bạn'` (`you='bác'` → `'tạm dừng trong lúc chờ bác'`); `da-tra-loi` → `{ label: 'Trả lời lúc', value: <giờ bước da-tra-loi>, note: '' }`; `da-dong` → `{ label: 'Đóng lúc', value: <giờ bước da-dong>, note: '' }`.
  - `holderText`: `{ holder: 'so-doc', messages: [] }` và `{ holder: 'so-doc', messages: [so] }` → `'Chuyên viên Sở đang xem câu hỏi'`; `{ holder: 'so-doc', messages: [so, dan] }` → câu cũ.
  - `holderRole` cho cả tám holder.
  - `stepLines` (bảng chữ trong spec, mục "Tiến độ" và "Các trường hợp biên"):
    - `da-gui` → `['Bạn gửi câu hỏi.']`; với `gop-lam-ro` thêm `'Sở gộp câu của bạn với một câu giống.'`.
    - `lam-ro` `done` có tin → `['2 lượt hỏi, trao đổi từ 19/11/2026 08:12 đến 19/11/2026 10:40']` (từ giờ tin Sở đầu tới giờ tin cuối).
    - `lam-ro` của câu đã kết thúc không còn tin → `box: 'Nội dung trao đổi đã được xoá sau khi câu hỏi có kết quả.'`.
    - `lam-ro` `now`, `so-doc`, tin cuối của dân → `['Chuyên viên đang đọc câu trả lời mới nhất của bạn. Có thể Sở hỏi thêm.']`; không tin → `['Chuyên viên đang xem câu hỏi và sẽ hỏi thêm bạn nếu cần.']`; tin cuối của Sở → `['Sở chưa nhận được trả lời của bạn trong thời hạn chờ. Bạn vẫn có thể viết thêm cho Sở.']`; `cho-ban` → `[]`; `gop-lam-ro` → `box: 'Sở đang hỏi thêm người gửi câu kia. Trao đổi đó là của người khác nên không hiện ở đây. Câu trả lời cho câu kia cũng sẽ là câu trả lời cho bạn.'`.
    - `soan` `now` → `['Dự kiến trả lời trước <dueAt>.']`; `todo` với `so-nhan` → `['Một chuyên viên sẽ nhận câu hỏi, hỏi thêm bạn nếu cần, rồi soạn trả lời.']`, `todo` khác → `['Sau khi đủ thông tin, chuyên viên soạn trả lời.']`.
    - `duyet` `todo` → `['Lãnh đạo Sở duyệt trước khi gửi bạn.']`.
    - `da-tra-loi` `todo` → `['Bạn nhận câu trả lời ở trang này.']`, `done` → `['Câu trả lời ở phía trên.']`.
    - `da-dong` → `['Lý do: <closedReason>']` (bỏ khi lý do rỗng).
    - Câu `da-dong`: `soan` và `duyet` → `{ notes: [], box: '' }`.
    - Với `you='bác'`, mọi "bạn" trong câu thành "bác".
  - `progressSummary`: có tin → `'2 lượt Sở hỏi, 5 tin trao đổi.'`; không lượt mà có tin → `'3 tin trao đổi.'`; không tin, chưa kết thúc → `'Chưa có trao đổi nào.'`; đã kết thúc, có bước `lam-ro`, không tin → `''`.
  - `holderSub`: bước hiện tại thứ 4/5 → `'Bước 4/5'`; `so-nhan` (không bước `now`) → `'Đang chờ một chuyên viên nhận câu hỏi.'`; `da-tra-loi` → `'Trả lời lúc <giờ>'`; `da-dong` → `'Đóng lúc <giờ>'`.
- [ ] **Step 2:** `cd app && node --test web/lib/trackView.test.js`: các test mới FAIL.
- [ ] **Step 3:** Viết các hàm trên. "Đã kết thúc" dùng `isEnded`. Giờ format bằng `fmtDateTime`. `stepNote` cũ chỉ giữ nếu còn nơi dùng, không thì bỏ cùng test.
- [ ] **Step 4:** `node --test web/lib/trackView.test.js`: PASS.
- [ ] **Step 5: Commit** `feat: place the exchange in the tracking steps and word each step`

### Task 4: Trang thường: hồ sơ, thẻ người giữ, dòng thời gian

**Files:**
- Create: `app/web/components/track/TrackDossier.js`, `app/web/components/track/TrackTimeline.js`
- Modify: `app/web/components/track/HolderCard.js`, `app/web/app/(main)/theo-doi/page.js`, `app/web/app/screens/citizen.css`
- Delete: `app/web/components/track/TrackSteps.js`, `app/web/components/track/TrackThread.js` (sau khi Task 5 cũng hết dùng; nếu Task 5 chưa làm, xoá ở Task 5)

**Interfaces:**
- Consumes: mọi hàm Produces của Task 3; `view.messages[i].picked` của Task 2.
- Produces: `<TrackDossier view onLeave />`; `<TrackTimeline view send sending onHandOver large />` (`send(text) -> Promise<null | { message, retry }>`, giống `TrackThread`); `<HolderCard view reply large? />`.

- [ ] **Step 1: `TrackDossier`**: chuyển `CodeLine` từ `page.js` vào (giữ "Sao chép mã", "Xem mã khác", dòng trạng thái sao chép). Câu hỏi: class `track-dossier__q`, gọn 3 dòng bằng `line-clamp`; nút "Xem cả câu hỏi" / "Thu gọn" chỉ khi phần tử thật sự bị cắt (`scrollHeight > clientHeight`, đo sau khi vẽ). `dl`: "Gửi lúc"; `dueLine`; "Sở hỏi thêm" (`'N lượt'` hoặc `'Không'`, ẩn khi trao đổi đã xoá). `section aria-label="Hồ sơ câu hỏi"`.
- [ ] **Step 2: `HolderCard`**: bỏ `data-tone`. Đầu thẻ `<ol className="track-roles" aria-label="Ai đang giữ câu hỏi">` ba `li`, `li` của `holderRole(view)` có `aria-current="true"`; không vẽ khi `isEnded(view)`. Sau `h2`: `<p className="track-holder__sub">{holderSub(view)}</p>`, trừ khi `holder === 'cho-ban'`, lúc đó trên câu hỏi là `Lượt hỏi thứ ${rounds}. Sở hỏi lúc ${giờ tin Sở cuối}.`. Phần lựa chọn, ô gõ, mic, "Gửi", đóng câu hỏi giữ nguyên.
- [ ] **Step 3: `TrackTimeline`**: `section.track-progress aria-labelledby` "Tiến độ"; dòng `progressSummary`; bộ lọc hai nút `aria-pressed` ("Tất cả", "Chỉ trao đổi") chỉ khi `count > 0` và không `large`. `<ol className="track-steps" aria-label="Các bước">`, mỗi `li.track-step` có `data-state` (`done | now | todo`), `data-wait="you"` khi `now` và `cho-ban`, `aria-current="step"` khi `now`, `data-closed` cho bước bỏ dở của câu `da-dong`. Trong bước: cột vai trò (`.track-step__role`, tên vai trò; "Đang ở: …" khi `now`); dấu tròn (icon như `STEP_ICON` cũ); tên `STEP_LABEL`; giờ (`fmtDateTime(step.at)`, với `lam-ro` là giờ tin Sở đầu); `stepLines`; tin `byStep[key]` trong `<ul aria-label={`Trao đổi ở bước ${STEP_LABEL[key]}`}>`. Mỗi tin: "Sở hỏi" + "lượt k" / "Bạn trả lời" + "sau …" / "Bạn viết thêm"; `<time>`; chữ; khi `picked` thêm chip `data-tone="info"` với icon `Check` và chữ "Bạn chọn". Tin Sở cuối khi `cho-ban`: dòng `.track-msg__pending` "Đang chờ bạn." + link `href="#h-holder"` "Trả lời ở khung trên cùng". Bước `lam-ro` `done` có tin: gấp lại sau nút "Xem N tin trao đổi" / "Thu gọn" (`aria-expanded`). "Chỉ trao đổi" chỉ giữ bước có tin hoặc có `box`. "Viết thêm cho Sở" ở bước `now` (hoặc cuối danh sách khi không có bước `now`) khi `canWrite && holder !== 'cho-ban'`: chuyển nguyên hộp, `onHandOver`, chỉ đọc khi đóng, `SendError`, focus từ `TrackThread`.
- [ ] **Step 4: `page.js`**: thứ tự trong `view &&`: `<div className="track-layout"><div className="track-aside"><TrackDossier/><TrackMail/></div><div className="track-main"><HolderCard/>{answerPanel}<TrackTimeline/></div></div>`. Hộp email vẽ một lần. Dưới 1024px `.track-aside` là `display: contents` để hồ sơ và email thành ô của `.track-layout`; `order`: hồ sơ 0, `.track-main` 1, email 2. Từ 1024px `.track-aside` là grid dính bên phải. Bỏ import `TrackSteps`, `TrackThread`.
- [ ] **Step 5: CSS** (`citizen.css`, thay các luật `.step-path*` và `.track-thread*` không còn dùng, giữ luật mà Chữ lớn hay nơi khác còn dùng). Giá trị theo spec và mockup v4: `.track-layout` một cột `minmax(0, 1fr)`; `@media (min-width: 1024px)` hai cột `minmax(0, 1fr) 340px`, `.track-aside` `position: sticky; top: 16px`; `.track-page` bỏ `max-width: 760px` ở desktop (1180px theo shell). Dấu tròn 28px (36px Chữ lớn); đường nối 2px `--line-2`, `--ink-3` khi xong, đứt khi `now`; `now` dùng `--info`/`--info-soft`, `data-wait="you"` dùng `--warn`/`--warn-soft`. Cột vai trò 132px chỉ từ 1024px. Tin Sở `--surface-2` viền `--line`; tin dân `--surface` viền `--line-2`; desktop lệch 48px. Dải vai trò: 13px `--ink-3`, gạch nối 8px `--line-2`, pill hiện tại nền `--ink` chữ `--surface` 600. Mọi grid con có `grid-template-columns: minmax(0, 1fr)` (bài học mockup: không có thì tràn ở 360px).
- [ ] **Step 6:** `cd app && npm run lint`: không lỗi ở các file đã chạm (import boundary).
- [ ] **Step 7: Commit** `feat: show the tracking page as a dossier, a holder strip and one timeline with the exchange`

### Task 5: Chữ lớn

**Files:**
- Modify: `app/web/components/large/LargeTrack.js`, `app/web/app/screens/citizen.css` (khối `.large-text`)
- Delete: `TrackSteps.js`, `TrackThread.js` nếu Task 4 chưa xoá

**Interfaces:**
- Consumes: `TrackTimeline` với `large`, `holderRole`, `ROLE_LABEL`, `holderText(view, 'bác')`.

- [ ] **Step 1:** Gộp màn `progress` và `thread` thành một màn "Tiến độ": dòng người giữ, `<TrackTimeline large … />` (không bộ lọc, không cột vai trò; chữ 20px, nhãn 17px, dấu tròn 36px), "Viết thêm cho Sở", `TrackMail`. Nút sang màn kế (`NEXT_LABEL`) và thứ tự các màn còn lại sửa theo màn đã gộp; nút chính theo quy tắc cũ (`nextPrimary={!view.canWrite}`).
- [ ] **Step 2:** Màn thẻ người giữ thêm dải vai trò (nhãn "Bác" thay "Bạn").
- [ ] **Step 3:** `npm run lint`; mở `/theo-doi?ma=…` ở Chữ lớn trên dev server nếu có, không thì để Task 7.
- [ ] **Step 4: Commit** `feat: merge the progress and exchange screens of Chữ lớn tracking`

### Task 6: e2e, CHANGELOG, README

**Files:**
- Modify: `e2e/theo-doi.spec.mjs`, `CHANGELOG.md` (`[Unreleased]`), `README.md` (đoạn mô tả trang theo dõi, nếu nhắc khối "Trao đổi với Sở")

- [ ] **Step 1:** e2e: `steps` thành `page.getByRole('region', { name: 'Tiến độ' }).getByRole('list', { name: 'Các bước' }).locator(':scope > li')`; `thread(page)` thành các `list` tên bắt đầu "Trao đổi ở bước" trong region "Tiến độ" (đếm `listitem` của chúng). Giữ nguyên mọi assert hành vi; thêm: sau khi người dân bấm một lựa chọn, tin đó có chữ "Bạn chọn"; thẻ người giữ có `list` "Ai đang giữ câu hỏi" với mục `aria-current` là "Bạn" khi Sở chờ.
- [ ] **Step 2:** CHANGELOG `[Unreleased]`: một dòng tiếng Việt về trang theo dõi (dòng thời gian có trao đổi, khối hồ sơ, thẻ người giữ mới, chip "Bạn chọn").
- [ ] **Step 3: Commit** `test: follow the tracking timeline in the e2e suite` và `docs: note the tracking timeline in the changelog` (hai commit).

### Task 7: Kiểm tra toàn bộ (một lần)

- [ ] `cd app && npm test` PASS; `cd app && npm run lint` PASS; `uvx reuse lint` PASS.
- [ ] `./scripts/test-sql.sh` PASS (có `029`).
- [ ] `./scripts/e2e-browser.sh theo-doi.spec.mjs` PASS (desktop và phone).
- [ ] Chụp màn hình 360 và 1280 px, và Chữ lớn, cho: Sở đã nhận, Sở chờ bạn (2 lượt), Đang soạn, Đã trả lời, Sở đóng câu hỏi; kiểm không tràn ngang, đối chiếu mockup v4 phương án A và checklist DESIGN.md mục 8.
- [ ] Báo cáo kết quả; push, PR, merge chỉ khi người dùng cho phép.
