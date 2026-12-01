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

# Trang Hỏi đáp: thanh phiên, hai cột phụ, các nút trợ lý: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang `/hoi-dap` có thanh phiên ("Cuộc hỏi mới", "Kết thúc phiên", "Tuỳ chọn"), hai cột phụ trên màn rộng, hàng nút dưới câu trả lời mới nhất (Sao chép, Hỏi lại, Hữu ích, Chưa đúng), "Sửa câu hỏi", "Dừng", "Về câu mới nhất", biên nhận khi kết thúc phiên, và thẻ chưa có căn cứ phẳng.

**Architecture:** Mọi logic thuần (khoá cần xoá, đếm, tách mã, chữ để chép, chữ biên nhận, thủ tục cho cột phải) nằm trong `web/lib/askSession.js`, có test `node --test`. Các thành phần mới trong `web/components/ask/` và `web/components/answer/AnswerTools.js` chỉ vẽ; `hoi-dap/page.js` nối chúng. Không đổi máy chủ, CSDL hay API.

**Tech Stack:** Next.js (client component), `@phosphor-icons/react`, CSS thuần (`app/web/app/screens/ask.css`), `node --test`, Playwright.

**Spec:** `docs/design/2026-11-17-hoi-dap-hai-cot-design.md`

Nhánh: `feat/hoi-dap-hai-cot` tách từ `main` trong worktree riêng: `git worktree add ../VNeGov-hdhc -b feat/hoi-dap-hai-cot main`, rồi `cd ../VNeGov-hdhc/app && npm ci`. Chép hai tệp `docs/design/2026-11-17-hoi-dap-hai-cot-{design,plan}.md` từ worktree cũ sang (chúng chưa được commit). Theo bộ nhớ dự án, mỗi task chỉ chạy `node --test <tệp test của task>`; bộ test đầy đủ, lint, `reuse`, e2e chạy một lần ở Task 10.

## Global Constraints

- Mọi tệp mới mang header Apache đầy đủ (CLAUDE.md §2). Sửa `DESIGN.md` trước mọi code giao diện (Task 1).
- Chỉ dùng token của DESIGN.md mục 3; cỡ chữ trong thang 12, 13, 14, 15, 17, 20, 24; chạm tối thiểu 44px (64px trong Chữ lớn); icon chỉ từ `@phosphor-icons/react`, luôn kèm chữ trừ nút đóng; không gradient, không emoji.
- Một nút chính (`.btn-primary`) mỗi màn. Mọi nút mới không phải nút chính; nút nguy hiểm: viền `--accent`, chữ `--accent-ink`, nền `--surface`.
- "Hữu ích / Chưa đúng" không gọi mạng; không chữ nào trên trang nói phản hồi đã "gửi" hay "ghi nhận".
- Biên nhận và tệp `bien-nhan-phien.txt` chỉ có ngày giờ và mã; không câu hỏi, không ảnh, không giá trị đọc từ giấy.
- Khoá lưu trữ: `NEW_CONVERSATION_KEYS = ['chat', 'officer-marks']`; `END_SESSION_KEYS = ['chat', 'officer-marks', 'vnegov.giay', 'vnegov.phieu', 'vnegov.hoi', 'vnegov.phien']` cộng `chooseDay(null)` (ngày đang xem về hôm nay); `vnegov.hoi-ma` và `vnegov.readMode` không bao giờ bị xoá ở đây.
- Mốc ba cột: container query trên `.ask-page`, `@container (min-width: 1100px)`, lưới `248px minmax(0, 1fr) 296px`, gap 24px; cột đọc tối đa 720px.
- Chữ giao diện (nguyên văn): "Cuộc hỏi mới" (dưới 640px hiển thị "Hỏi mới", `aria-label` đầy đủ), "Kết thúc phiên" ("Kết thúc"), "Tuỳ chọn", "Tự đọc câu trả lời", "Xem như ngày", "Trong phiên này", "Giấy tờ đã đọc", "Đã hỏi", "Mã của bạn", "Khi bạn lập phiếu chuẩn bị hoặc gửi câu hỏi cho Sở, mã sẽ hiện ở đây.", "Hỏi cán bộ thì sao?", "Ảnh giấy tờ không gửi cho Sở.", "Câu hỏi gần đây trên máy này", "Chưa có. Câu hỏi bạn gửi Sở sẽ hiện ở đây.", "Xem thủ tục", "Sao chép" / "Đã chép" / "Chưa chép được", "Hỏi lại", "Hữu ích", "Chưa đúng", "Nếu câu trả lời chưa đúng, hãy hỏi cán bộ để được trả lời chắc chắn.", "Sửa câu hỏi", "Dừng", "Đã dừng. Bạn có thể hỏi lại.", "Về câu mới nhất", "Có câu trả lời mới", "Kết thúc phiên hỏi?", "Trang sẽ xoá khỏi máy này:", "Mã phiếu chuẩn bị và mã câu hỏi đã gửi Sở vẫn dùng được. Trang sẽ hiện lại các mã này sau khi xoá.", "Thôi", "Kết thúc và xoá", "Đã kết thúc phiên hỏi", "Đã xoá khỏi máy này", "Vẫn dùng được", "Phiếu chuẩn bị", "Câu hỏi gửi Sở", "Mở", "Theo dõi", "Lưu biên nhận", "Biên nhận chỉ có mã, không có ảnh hay số giấy tờ.", Chữ lớn: "Xong, xoá khỏi máy".

## Review Focus

- Đang chờ `/ask` thì bấm "Cuộc hỏi mới" hoặc "Kết thúc và xoá": câu trả lời về muộn không được hiện lại trong chat trống. Test của Task 3 `a stopped call adds a stopped turn, never an error` và kiểm tay ở Task 7 (gọi `abort` trước khi xoá; `send` bỏ kết quả khi tín hiệu đã huỷ và chat đã bị xoá).
- Tải lại trang sau "Kết thúc phiên": không còn chat, giấy, ngày xem cũ, và cột trái không hiện mã của người trước. Test của Task 2 `END_SESSION_KEYS clears the person and keeps the device` và `splitCodes keeps codes sent since the session started`; e2e ở Task 10.
- Người dân bấm "Sửa câu hỏi" rồi gửi một câu rỗng hoặc bỏ dở: cặp lượt cũ chỉ bị bỏ khi câu mới thật sự được gửi. Test của Task 5 `editing drops the old pair only when the new question goes`.
- Clipboard bị chặn (trang không bảo mật, quyền bị từ chối): nhãn "Chưa chép được", không ném lỗi. Test của Task 2 `copyText strips markers and lists basis`; kiểm tay ở Task 5.
- Hai thẻ chưa có căn cứ trên một màn: chỉ thẻ mới nhất có nút chính "Hỏi cán bộ". Test e2e ở Task 10 `only the newest turn offers Hỏi cán bộ`.

---

### Task 1: DESIGN.md trước, cùng tài liệu thiết kế

**Files:**
- Modify: `DESIGN.md` mục C (bảng Hành trình 1 dòng "Take the checklist", Hành trình 2 dòng "Send to an officer"), mục 4 (dòng **Breakpoints**), mục 5 (sửa **Answer actions**, **Ask input**, **No-basis card**; thêm mục mới), mục 7 (Chữ lớn)
- Add: `docs/design/2026-11-17-hoi-dap-hai-cot-design.md`, `docs/design/2026-11-17-hoi-dap-hai-cot-plan.md`

- [ ] **Step 1:** Viết vào DESIGN.md đúng các điểm ở mục 6 của spec, bằng tiếng Anh như phần còn lại của tệp, chữ giao diện trong ngoặc kép tiếng Việt. Mục 5 thêm, mỗi mục một gạch đầu dòng theo khuôn sẵn có: **Session bar** (`.ask-session`), **Options popover** (`.ask-options`), **Session panel** (`.ask-side-left`), **Next-step panel** (`.ask-side-right`), **Answer tools** (`.answer-tools`, nói rõ "Hữu ích"/"Chưa đúng" chỉ đổi trạng thái trên máy, không gửi đi đâu), **Stop** (trong Ask input), **Jump to latest** (`.ask-jump`), **End-session dialog** (`.end-session-dialog`), **Session receipt** (`.session-receipt`). No-basis card: thay "sits in a `--surface-2` panel" bằng "is set off from the sentence by a `--line` rule"; icon tiêu đề màu `--warn`. Answer actions: "Hỏi cán bộ" chỉ ở lượt mới nhất. Breakpoints: thêm "1100px (the three columns of Hỏi đáp)".
- [ ] **Step 2:** Chạy `cd app && node --test web/lib/styles.test.js` (DESIGN.md mục 3 không đổi). Mong đợi: PASS. Chạy `uvx reuse lint`. Mong đợi: compliant.
- [ ] **Step 3: Commit** `git add DESIGN.md docs/design/2026-11-17-hoi-dap-hai-cot-design.md docs/design/2026-11-17-hoi-dap-hai-cot-plan.md && git commit -m "docs: design the session bar, side panels and answer tools of Hỏi đáp"`

### Task 2: Logic phiên thuần (`askSession.js`)

**Files:**
- Create: `app/web/lib/askSession.js`, `app/web/lib/askSession.test.js`
- Modify: `app/web/lib/paperSession.js` (thêm một export)

**Interfaces:**
- Produces (`askSession.js`):
  - `SESSION_START_KEY = 'vnegov.phien'`, `NEW_CONVERSATION_KEYS`, `END_SESSION_KEYS` (giá trị ở Global Constraints).
  - `clearKeys(keys: string[], storage = globalThis.sessionStorage): void`: xoá từng khoá trong try/catch riêng.
  - `sessionStart(storage = globalThis.sessionStorage, now = () => new Date().toISOString()): string`: trả mốc đã lưu, chưa có thì lưu `now()` rồi trả; storage hỏng thì trả `now()`.
  - `askedTurns(messages): { id: number, n: number, label: string }[]`: lượt `role === 'user'` không có `choice`; `n` từ 1; lượt có `files`: `label = 'Ảnh: ' + (text || files[0].name)`; còn lại `label = text`.
  - `paperCount(messages, kept: { source: string }[]): number`: số `source` khác nhau của các mục `state === 'paper'` trong lượt `kind === 'papers'`, hợp với `kept`.
  - `sessionCountText(questions: number, papers: number): string`: "2 câu hỏi, 1 giấy tờ đã đọc"; vế bằng 0 bị bỏ; cả hai 0 thì `''`.
  - `splitCodes(codes: { code, at }[], since: string): { session: {code, at}[], earlier: {code, at}[] }`: `Date.parse(at) >= Date.parse(since)` vào `session`, giữ thứ tự.
  - `copyText({ text, blocks }): string`: chữ đã bỏ dấu `[n]` (cùng mẫu `MARKER` của `blocks.js`, một hoặc hai chữ số), rồi nếu có khối `basis` thì một dòng trống và mỗi mục một dòng `Căn cứ ${n}: ${label}`.
  - `receiptText({ at: Date, sheets: { serviceCode, code }[], sent: { code }[] }): string`: dòng 1 "Biên nhận phiên hỏi VNeGov"; dòng 2 "Kết thúc lúc HH:mm, dd/mm/yyyy" theo `Asia/Ho_Chi_Minh`; rồi mỗi phiếu "Phiếu chuẩn bị: CODE", mỗi câu "Câu hỏi gửi Sở: CODE".
  - `nextStepService(messages, services): { code, name, line: { key, label, value }[] } | null`: `serviceCode` của lượt bot mới nhất có `result.serviceCode` hoặc `reply.serviceCode`; `name` và số liệu lấy từ phần tử `services` (dạng `serviceSummary`: `code, name, price, processingTime, documentsRequired`) cùng mã; không tìm thấy thì `null`. `line`: "Lệ phí" (`price === 0` → "Miễn phí", số → `${dots(price)} đồng`), "Thời hạn" (`deadlineText({ iso: processingTime }).figure` của `checklistView.js`), "Hồ sơ" (`${n} giấy bắt buộc`, `n` = số `documentsRequired` có `required`); mục trống bị bỏ.
  - `canEdit(m): boolean`: `role === 'user'`, có `text` khác rỗng, không `files`, không `choice`, không `suggested`.
- Produces (`paperSession.js`): `rememberedSheets(storage = globalThis.sessionStorage): { serviceCode, code }[]` (đọc qua `loadSheets` sẵn có).

- [ ] **Step 1: Viết test hỏng** (`askSession.test.js`, dùng một `Map` làm storage giả như các test `paperSession`):
  - `END_SESSION_KEYS clears the person and keeps the device`: đặt mọi khoá trong `END_SESSION_KEYS` cùng `vnegov.hoi-ma` và `vnegov.readMode`; sau `clearKeys(END_SESSION_KEYS, s)` chỉ còn hai khoá sau.
  - `NEW_CONVERSATION_KEYS keeps the papers`: sau `clearKeys(NEW_CONVERSATION_KEYS, s)` còn `vnegov.giay`, `vnegov.phieu`, `vnegov.hoi`.
  - `sessionStart keeps the first mark`: gọi hai lần với `now` khác nhau → cùng giá trị đầu.
  - `askedTurns numbers typed questions and photos, not choices`: `[{id:1,role:'user',text:'A'},{id:2,role:'bot'},{id:3,role:'user',text:'Có',choice:true},{id:4,role:'user',text:'',files:[{name:'bang.jpg'}]}]` → `[{id:1,n:1,label:'A'},{id:4,n:2,label:'Ảnh: bang.jpg'}]`.
  - `paperCount counts each paper once`: lượt giấy có mục `{source:'anh-1',state:'paper'}`, `{source:'anh-2',state:'error'}`, `kept = [{source:'anh-1'},{source:'anh-3'}]` → `2`.
  - `sessionCountText drops a zero part`: `(2,1)` → `'2 câu hỏi, 1 giấy tờ đã đọc'`; `(0,1)` → `'1 giấy tờ đã đọc'`; `(0,0)` → `''`.
  - `splitCodes keeps codes sent since the session started`: since `2026-11-17T06:00:00Z`; mã `at` 07:00 vào `session`, 05:00 vào `earlier`.
  - `copyText strips markers and lists basis`: `{ text: 'Mang bản chính [1]. Trong ngày [2].', blocks: [{type:'basis',items:[{n:1,label:'NĐ 23/2015, Điều 5'},{n:2,label:'NĐ 23/2015, Điều 21'}]}] }` → `'Mang bản chính. Trong ngày.\n\nCăn cứ 1: NĐ 23/2015, Điều 5\nCăn cứ 2: NĐ 23/2015, Điều 21'`; "[5000000]" giữ nguyên.
  - `receiptText holds codes only`: `at = new Date('2026-11-17T06:52:00Z')`, một phiếu `PCB-YMSH-JQ`, một câu `HD-AB12-CD34` → đúng bốn dòng, dòng 2 `'Kết thúc lúc 13:52, 17/11/2026'`.
  - `nextStepService reads the newest procedure`: lượt `result.serviceCode:'1.000894'` rồi lượt giấy `reply.serviceCode:'2.000815'`; `services` có `2.000815` với `price: 2000`, `processingTime: 'P1D'`, hai giấy một bắt buộc → `{ code:'2.000815', name, line:[{key:'fee',label:'Lệ phí',value:'2.000 đồng'},{key:'time',label:'Thời hạn',value:<figure của P1D>},{key:'papers',label:'Hồ sơ',value:'1 giấy bắt buộc'}] }`; không lượt nào có mã → `null`.
  - `canEdit only for typed questions`: đúng với `{role:'user',text:'A'}`; sai với `choice`, `suggested`, `files`.
  Thêm vào `paperSession.test.js`: `rememberedSheets lists the sheets of this tab`: sau hai `rememberSheet` → hai cặp theo thứ tự.
- [ ] **Step 2: Chạy** `cd app && node --test web/lib/askSession.test.js web/lib/paperSession.test.js`. Mong đợi: FAIL (không thấy module).
- [ ] **Step 3: Cài đặt** các hàm trên. `dots` dùng cùng cách định dạng số như `serviceFacts` trong `blocks.js` (xuất nó ra nếu đang là hàm riêng, không chép lại).
- [ ] **Step 4: Chạy** lại lệnh trên. Mong đợi: PASS.
- [ ] **Step 5: Commit** `git add app/web/lib/askSession.js app/web/lib/askSession.test.js app/web/lib/paperSession.js app/web/lib/paperSession.test.js app/web/lib/blocks.js && git commit -m "feat: add the pure session logic of Hỏi đáp"`

### Task 3: "Dừng" trong ô hỏi

**Files:**
- Modify: `app/web/components/ask/Composer.js`, `app/web/app/(main)/hoi-dap/page.js` (`send`, `card`), `app/web/app/screens/ask.css`
- Test: `app/web/lib/askSession.test.js`

**Interfaces:**
- Composer nhận thêm `onStop?: () => void`. Khi `busy && onStop`, nút gửi được thay bằng `<button type="button" className="btn btn-danger composer-send">` icon `Stop`, chữ "Dừng"; không `onStop` thì như cũ.
- Page: `const asker = useRef(null)` (một `AbortController` cho lời gọi `/ask` đang chạy); state `asking: boolean`. `send` truyền `signal` vào `publicApi('/ask', { method: 'POST', body, signal })`. Khi `catch` mà `asker.current.signal.aborted`: `bot.result = { kind: 'stopped' }`, không đặt `bot.error`.
- Produces: `stopAsking(): void` trong page (huỷ nếu có), dùng lại ở Task 6, 7.
- Produces (`askSession.js`): `requestOf(m): object`, lấy đúng các trường mà nút thử lại của `ErrorCard` đang gửi (`question, history, wardCode, serviceCode, prevServiceCode, facts, clarifyRounds, replyTo, wardReply, withPhotos`), bỏ trường `undefined`.

- [ ] **Step 1: Viết test hỏng** `requestOf keeps what a retry sends`: một lượt bot đủ trường cộng `id`, `result`, `askedByVoice` → chỉ còn mười trường trên (trường thiếu thì không có khoá).
- [ ] **Step 2: Chạy** `cd app && node --test web/lib/askSession.test.js`. Mong đợi: FAIL.
- [ ] **Step 3: Cài đặt** `requestOf`; thay đối số `onRetry` của `ErrorCard` bằng `send(requestOf(m), m.askedByVoice)`. Thêm `onStop`, `asking`, `asker` như trên; `Composer` ở page nhận `onStop={asking ? stopAsking : undefined}`. `card(m)`: `r.kind === 'stopped'` vẽ `<p className="msg-stopped">Đã dừng. Bạn có thể hỏi lại.</p>` và, nếu là lượt mới nhất, nút "Hỏi lại" (`ArrowClockwise`) gọi lại `send(requestOf(m), m.askedByVoice)` sau khi bỏ lượt dừng. `.msg-stopped`: 14px `--ink-3`. `validMessage` đã nhận `result.kind` là chuỗi, nên lượt dừng sống qua tải lại; `askHistory` bỏ qua nó (không có `turn`).
- [ ] **Step 4: Chạy** lại. Mong đợi: PASS.
- [ ] **Step 5: Commit** `git commit -am "feat: stop a question that is still being answered"` (kèm `askSession.*`).

### Task 4: "Hỏi cán bộ" chỉ ở lượt mới nhất, thẻ chưa có căn cứ phẳng

**Files:**
- Modify: `app/web/components/answer/NoBasisCard.js`, `app/web/components/answer/AnswerActions.js`, `app/web/components/answer/ErrorCard.js`, `app/web/app/(main)/hoi-dap/page.js` (`card`), `app/web/app/screens/ask.css:87-89`

**Interfaces:**
- `NoBasisCard` thêm prop `officer = true`; `false` thì không vẽ `blk-actions`.
- `ErrorCard` thêm prop `officer = true`; `false` thì không vẽ `OfficerAsk`.
- `AnswerActions`: `OfficerAsk` chỉ vẽ khi `has('ask-officer') && latest`.
- Page: `const lastId = messages.at(-1)?.id`; mọi chỗ dựng `OfficerAsk` cho một lượt (dòng `choices.officer`, `NoBasisCard`, `ErrorCard`) chỉ bật khi `m.id === lastId`. `AnswerCard` giữ `latest={m.id === primaryId}` như cũ. Chữ lớn (`LargeAsk`) luôn ở lượt mới nhất nên không đổi.

- [ ] **Step 1:** Sửa như trên. CSS: `.nobasis-note` bỏ `padding`, `border-radius`, `background`; thêm `padding-top: 12px; border-top: 1px solid var(--line)`. Thêm `.notice-card:not([data-tone]) .notice-title svg { color: var(--warn); }`.
- [ ] **Step 2:** Chạy `cd app && node --test web/lib/blocks.test.js` (không có test thuần mới; kiểm hành vi ở e2e Task 10). Mong đợi: PASS. Mở `/hoi-dap` trên stack local, hỏi hai câu ngoài phạm vi: chỉ thẻ sau có nút đỏ.
- [ ] **Step 3: Commit** `git commit -am "fix: offer Hỏi cán bộ on the newest turn only and flatten the no-basis note"`

### Task 5: Hàng nút câu trả lời và "Sửa câu hỏi"

**Files:**
- Create: `app/web/components/answer/AnswerTools.js`
- Modify: `app/web/app/(main)/hoi-dap/page.js` (`card`, `paperTurn`, `submit`, phần vẽ lượt `user`), `app/web/app/screens/ask.css`
- Test: `app/web/lib/askSession.test.js`

**Interfaces:**
- Consumes: `copyText`, `canEdit`, `requestOf` (Task 2, 3).
- `AnswerTools({ copy: string, onRetry?: () => void, feedback?: 'good' | 'bad', onFeedback: (v?: 'good' | 'bad') => void, officer?: ReactNode })`: `<div className="answer-tools">`, gồm "Sao chép" (icon `Copy`; `navigator.clipboard.writeText(copy)`; nhãn "Đã chép" hoặc "Chưa chép được" 2 giây, trong một `<span role="status">`), "Hỏi lại" khi có `onRetry`, vạch ngăn `.answer-tools-sep`, "Hữu ích" (`ThumbsUp`) và "Chưa đúng" (`ThumbsDown`), mỗi nút `aria-pressed`; bấm nút đang chọn thì gọi `onFeedback(undefined)`. `feedback === 'bad'` vẽ `<p className="answer-tools-note">` với câu cố định, cộng `officer` nếu có.
- Page vẽ `AnswerTools` chỉ khi `!large && m.id === lastId && !busy`, dưới: `AnswerCard` (`copy = copyText(r)`, `onRetry`, `officer` không có, vì `AnswerActions` đã có link), `NoBasisCard` (`onRetry`, `officer` không có), lượt giấy có `reply` (`copy = copyText(m.reply)`, không `onRetry`, `officer = <OfficerAsk question={m.message} reason="Người dân thấy câu trả lời về giấy chưa đúng" />` khi `m.message` có ít nhất 5 ký tự). `onFeedback = (v) => patchTurn(m.id, { feedback: v })`. `onRetry = () => { setMessages(list => list.filter(x => x.id !== m.id)); send(requestOf(m), m.askedByVoice) }`.
- Sửa câu hỏi: dưới lượt `user` cuối cùng khi `canEdit(m) && !busy` và không còn lượt `user` nào sau nó: nút nhẹ `.msg-edit` icon `PencilSimple`, chữ "Sửa câu hỏi". Bấm: `setInput(m.text)`, `editing.current = m.id`, focus và `select()` ô hỏi. `submit(text)`: nếu `editing.current !== null` và chữ sau `trim` khác rỗng thì lọc bỏ mọi lượt có `id >= editing.current` rồi `ask(text)`, sau đó đặt `editing.current = null`. "Cuộc hỏi mới" cũng đặt về `null`.
- Produces (`askSession.js`): `dropFrom(messages, id): messages` (bỏ lượt có `id >= id`).

- [ ] **Step 1: Viết test hỏng** `editing drops the old pair only when the new question goes`: `dropFrom([{id:1},{id:2},{id:3}], 2)` → `[{id:1}]`; và kiểm rằng `submit` không gọi `dropFrom` khi chữ rỗng, bằng một hàm thuần `editSend(messages, editingId, text): { messages, ask: boolean }` (chữ rỗng → giữ nguyên, `ask: false`).
- [ ] **Step 2: Chạy** `cd app && node --test web/lib/askSession.test.js`. Mong đợi: FAIL.
- [ ] **Step 3: Cài đặt** `dropFrom`, `editSend`, `AnswerTools`, phần nối ở page. CSS: `.answer-tools` flex wrap gap 2px; nút `.act` nhẹ 14px/500 `--ink-2`, cao 44px, icon 16px; `[aria-pressed='true']` nền `--surface-2`, chữ `--ink`, icon `weight="fill"`; `.answer-tools-note` 14px `--ink-2`; `.msg-edit` canh phải dưới bong bóng.
- [ ] **Step 4: Chạy** lại. Mong đợi: PASS. Kiểm tay trên `http://` không bảo mật (clipboard bị chặn): nhãn "Chưa chép được".
- [ ] **Step 5: Commit** `git add -A app/web && git commit -m "feat: add copy, retry, feedback and edit to the newest turn"`

### Task 6: Thanh phiên, "Tuỳ chọn", "Cuộc hỏi mới"

**Files:**
- Create: `app/web/components/ask/SessionBar.js`, `app/web/components/ask/AskOptions.js`
- Modify: `app/web/app/(main)/hoi-dap/page.js` (đầu trang, `read-mode`), `app/web/app/screens/ask.css` (bỏ `.ask-head`; thêm `.ask-session`, `.ask-options`)

**Interfaces:**
- Consumes: `NEW_CONVERSATION_KEYS`, `clearKeys`, `askedTurns`, `paperCount`, `sessionCountText`, `stopAsking`.
- `SessionBar({ count: string, canNew: boolean, canEnd: boolean, onNew, onEnd, options: ReactNode })`: `<div className="ask-session">` dính `top: 64px`; trái `<h1 id="h-ask">Hỏi về thủ tục</h1>` và dòng đếm (không vẽ khi `''`); phải ba nút (Global Constraints). Nhãn ngắn dưới 640px bằng hai `<span>` ẩn hiện qua CSS, `aria-label` giữ tên đầy đủ.
- `AskOptions({ speak: boolean, readMode, onReadMode })`: nút "Tuỳ chọn" (`SlidersHorizontal`, `aria-expanded`, `aria-controls`) mở `<div className="ask-options" role="dialog" aria-label="Tuỳ chọn">`: nhóm `role="group"` "Tự đọc câu trả lời" ba nút `aria-pressed` (giá trị `voice`, `always`, `off`, nhãn như `<select>` cũ) khi `speak`; rồi `<AsOfControl />`. Esc hoặc bấm ra ngoài thì đóng và trả focus về nút.
- Page: bỏ `.ask-head` và `<label className="read-mode">`; `.ask-lead` chỉ vẽ trong `.ask-empty`. `newConversation()`: `stopAsking()`, `getPlayer().stop()`, `setReading(null)`, `clearKeys(NEW_CONVERSATION_KEYS)`, `setMessages([])`, `setMarks([])`, `setInput('')`, bỏ tệp đính kèm như `removeFile` (thu hồi URL), `editing.current = null`, focus ô hỏi. `canNew = messages.length > 0`; `canEnd = messages.length > 0 || confirmed().length > 0 || rememberedSheets().length > 0`.

- [ ] **Step 1:** Cài đặt như trên. Không có hàm thuần mới; các hàm dùng lại đã có test ở Task 2.
- [ ] **Step 2:** Chạy `cd app && node --test web/lib/askSession.test.js web/lib/autoRead.test.js`. Mong đợi: PASS. Kiểm tay: 360px một dòng, Tab tới "Tuỳ chọn", Esc đóng, "Xem như ngày" chọn được trước câu hỏi đầu.
- [ ] **Step 3: Commit** `git add -A app/web && git commit -m "feat: add the session bar with a new conversation and options"`

### Task 7: "Kết thúc phiên" và biên nhận

**Files:**
- Create: `app/web/components/ask/EndSessionDialog.js`, `app/web/components/ask/SessionReceipt.js`
- Modify: `app/web/app/(main)/hoi-dap/page.js`, `app/web/app/screens/ask.css`

**Interfaces:**
- Consumes: `END_SESSION_KEYS`, `SESSION_START_KEY`, `clearKeys`, `sessionStart`, `splitCodes`, `receiptText`, `rememberedSheets`, `recentCodes` (`lib/recentCodes.js`), `chooseDay` (`lib/viewDay.js`), `stopAsking`.
- `EndSessionDialog({ open, questions: number, papers: number, hasCodes: boolean, onCancel, onConfirm })`: `<dialog className="end-session-dialog">` mở bằng `showModal()`, cùng khung với `OfficerDialog` (tiêu đề 20px/700, nút đóng 44px "Đóng"). Danh sách hai dòng đếm (dòng 0 bị bỏ), ô `--ok-soft` khi `hasCodes`, hai nút "Thôi" (`.btn-ghost`) và "Kết thúc và xoá" (`.btn btn-danger`, `Trash`). Đóng thì trả focus về "Kết thúc phiên".
- `SessionReceipt({ at: Date, sheets, sent, onNew })`: như spec 5.8. "Lưu biên nhận" tạo `Blob([receiptText(...)], { type: 'text/plain;charset=utf-8' })`, tải `bien-nhan-phien.txt`, thu hồi URL. "Cuộc hỏi mới" là `.btn-primary`. Thẻ lấy focus vào tiêu đề khi hiện.
- Page: state `receipt: { at, sheets, sent } | null`. `endSession()`: đọc `sheets = rememberedSheets()` và `sent = splitCodes(recentCodes(), sessionStart()).session` **trước**, rồi `stopAsking()`, dừng đọc, `clearKeys(END_SESSION_KEYS)`, `chooseDay(null)`, đặt các state như `newConversation`, rồi `setReceipt({ at: new Date(), sheets, sent })`. Khi có `receipt`: không vẽ chat, ô hỏi, cột phụ; thanh phiên vẫn còn với "Cuộc hỏi mới" (bấm cũng như nút của biên nhận). `onNew`: `setReceipt(null)`, `sessionStart()` (đặt mốc mới), focus ô hỏi.

- [ ] **Step 1:** Cài đặt như trên.
- [ ] **Step 2:** Chạy `cd app && node --test web/lib/askSession.test.js web/lib/recentCodes.test.js web/lib/viewDay.test.js`. Mong đợi: PASS. Kiểm tay: hỏi, xác nhận một giấy, "Kết thúc và xoá" → biên nhận; DevTools: `sessionStorage` không còn `chat`, `vnegov.giay`, `vnegov.asOf`; tải lại → trang trống, cột trái không có mã cũ.
- [ ] **Step 3: Commit** `git add -A app/web && git commit -m "feat: end a session with a receipt that keeps only the codes"`

### Task 8: Hai cột phụ, bố cục, "Về câu mới nhất"

**Files:**
- Create: `app/web/components/ask/SessionPanel.js`, `app/web/components/ask/NextStepPanel.js`
- Modify: `app/web/app/(main)/hoi-dap/page.js`, `app/web/app/screens/ask.css`

**Interfaces:**
- Consumes: `askedTurns`, `splitCodes`, `sessionStart`, `rememberedSheets`, `recentCodes`, `nextStepService`, `confirmed` (`paperSession.js`), `services` ref sẵn có trong page (`publicApi('/services')`, dùng chung với `loai`).
- `SessionPanel({ turns: {id,n,label}[], papers: { docType, name }[], sheets: {serviceCode,code}[], sent: {code}[], current: number | null })`: `<aside className="ask-side-left" aria-label="Trong phiên này">`, spec 5.3. Tên giấy lấy từ thẻ giấy trong chat (`reading.name`) theo `source` của `confirmed()`.
- `NextStepPanel({ service: ReturnType<nextStepService>, earlier: {code, at}[] })`: `<aside className="ask-side-right" aria-label="Việc tiếp theo">`, spec 5.4; "Xem thủ tục" là `<Link className="btn" href={`/thu-tuc?ma=${encodeURIComponent(code)}`}>`.
- Page: `<section className="ask-page">` thành container; bên trong `.ask-layout` gồm `SessionPanel`, `.ask-main` (chat, nút nhảy, `Composer`), `NextStepPanel`. Hai cột phụ chỉ hiện khi `@container (min-width: 1100px)` (CSS `display: none` mặc định). `current`: id lượt `user` gần giữa màn nhất qua một `IntersectionObserver` trên các `#m-{id}`. Nút `.ask-jump` (`ArrowDown`): hiện khi phần tử cuối của `.ask-chat` nằm dưới đáy màn hình quá `innerHeight`; nhãn "Có câu trả lời mới" khi có lượt bot mới trong lúc nút đang hiện, cùng `role="status"`; bấm thì `scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'end' })`.
- CSS: `.ask-layout` một cột; trong `@container (min-width: 1100px)`: `grid-template-columns: 248px minmax(0, 1fr) 296px; gap: 24px`; cột phụ `position: sticky; top: <64px + chiều cao thanh phiên>; max-height: calc(100dvh - …); overflow: auto`. `.ask-main .ask-chat, .ask-main .composer` tối đa 720px, canh giữa cột. Ô hỏi `position: sticky; bottom: 0` (trên điện thoại cộng chiều cao thanh dưới cùng và `env(safe-area-inset-bottom)`).

- [ ] **Step 1:** Cài đặt như trên.
- [ ] **Step 2:** Chạy `cd app && node --test web/lib/askSession.test.js`. Mong đợi: PASS. Kiểm tay ở 1280, 1024, 360: ba cột chỉ ở 1280; bấm một dòng "Đã hỏi" nhảy tới lượt đó; khối thủ tục chỉ hiện khi có `serviceCode`.
- [ ] **Step 3: Commit** `git add -A app/web && git commit -m "feat: add the session and next-step panels to Hỏi đáp on wide screens"`

### Task 9: Chữ lớn

**Files:**
- Modify: `app/web/components/large/LargeAsk.js` (màn `answer` và màn chưa có căn cứ), `app/web/app/(main)/hoi-dap/page.js` (đưa `newConversation`, `endSession`, dữ liệu đếm vào `a`), `app/web/app/screens/large.css`

**Interfaces:**
- Consumes: `newConversation`, `endSession`, `EndSessionDialog`, `SessionReceipt` (Task 6, 7).
- `a` thêm `a.session = { onNew, onEnd, questions, papers, hasCodes, receipt }`. Màn `answer` và màn chưa có căn cứ truyền `after={<div className="step-links step-after">…</div>}` gồm "Cuộc hỏi mới" (`.btn`, `Plus`) và "Xong, xoá khỏi máy" (`.btn btn-danger`, `Power`), cao 64px theo `large.css`. "Xong, xoá khỏi máy" mở `EndSessionDialog` toàn màn (lớp `data-size="lg"` như hộp hỏi cán bộ trong Chữ lớn). Có `a.session.receipt` thì `LargeAsk` vẽ `<Step title="Đã kết thúc phiên hỏi">` chứa `SessionReceipt` và không còn màn nào khác.

- [ ] **Step 1:** Cài đặt như trên. Hàng nút mới không vào Chữ lớn (Task 5 đã chặn bằng `!large`).
- [ ] **Step 2:** Kiểm tay ở 360px với `?chu-lon=1`: sau một câu trả lời có hai nút mới 64px; "Xong, xoá khỏi máy" ra hộp xác nhận rồi biên nhận; mỗi màn một nút chính.
- [ ] **Step 3: Commit** `git add -A app/web && git commit -m "feat: let Chữ lớn start over or end the session"`

### Task 10: E2E, CHANGELOG, kiểm toàn bộ

**Files:**
- Modify: `e2e/hoi-dap.spec.mjs`, `e2e/chu-lon.spec.mjs`, `CHANGELOG.md` (`[Unreleased]`)

- [ ] **Step 1: Viết test e2e** (dùng `askReturns` sẵn có để cố định `/public/ask`):
  - `a new conversation empties the chat and keeps the papers`: hỏi một câu, xác nhận một giấy mẫu, "Cuộc hỏi mới" → chat không còn bong bóng; ở 1280 cột "Trong phiên này" vẫn có giấy.
  - `ending the session leaves only a receipt of codes`: "Kết thúc phiên" → hộp có "Kết thúc và xoá" → thấy "Đã kết thúc phiên hỏi"; `page.evaluate` đọc `sessionStorage`: không có `chat`, `vnegov.giay`, `vnegov.asOf`; tải lại → không còn bong bóng.
  - `stop leaves no error card`: `askReturns` trả chậm 5 giây; bấm "Dừng" → thấy "Đã dừng. Bạn có thể hỏi lại." và không có `.notice-card[data-tone='error']`.
  - `copy and feedback stay on this device`: cấp quyền clipboard; "Sao chép" → "Đã chép"; "Hữu ích" có `aria-pressed="true"`; đếm request từ lúc bấm: không có request mới nào.
  - `only the newest turn offers Hỏi cán bộ`: hai câu chưa có căn cứ (cố định) → chỉ một nút "Hỏi cán bộ" có lớp `btn-primary` trong `.ask-chat`.
  - `three columns only on wide screens`: 1280 thấy `aside[aria-label="Trong phiên này"]`; 1024 và 360 không thấy.
  - Trong `chu-lon.spec.mjs`: `Chữ lớn can start over and end the session`: hai nút cao ít nhất 64px; "Xong, xoá khỏi máy" → biên nhận.
- [ ] **Step 2:** Thêm vào `CHANGELOG.md` dưới `[Unreleased]`, mục "Thêm" và "Sửa", bằng tiếng Việt: thanh phiên, hai cột phụ, các nút trên câu trả lời, Dừng, Kết thúc phiên với biên nhận, "Hỏi cán bộ" chỉ ở lượt mới nhất, thẻ chưa có căn cứ phẳng.
- [ ] **Step 3: Chạy toàn bộ** `cd app && npm test && npm run lint`, `uvx reuse lint`, rồi `./scripts/e2e.sh`. Mong đợi: tất cả PASS. Lỗi thì sửa tận gốc (systematic-debugging), không nới test.
- [ ] **Step 4:** Duyệt DESIGN.md mục 8 (danh sách kiểm) trên 360, 1024, 1280: chạm 44px, focus thấy được, một nút chính, tương phản, giảm chuyển động.
- [ ] **Step 5: Commit** `git add e2e CHANGELOG.md && git commit -m "test: cover the session bar, receipt, stop and side panels of Hỏi đáp"`
