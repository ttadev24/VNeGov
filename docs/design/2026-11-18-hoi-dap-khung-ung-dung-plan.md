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

# Hỏi đáp app frame Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `/hoi-dap` (normal mode) into a full-height app frame where only the conversation scrolls, the chat is wide, the side columns stand still, and a sent question goes to the top of the conversation.

**Architecture:** CSS makes the public shell `100dvh` only when it holds `.ask-app` (the normal-mode page, not the receipt, not Chữ lớn, not a window under 600px high). `page.js` gets a chat column (head = `SessionBar`, scroller, composer) and measures everything against one "scroll box" that is the conversation scroller in the frame and the window otherwise. Pure geometry goes in `lib/askScroll.js` with unit tests; layout is proven by Playwright.

**Tech Stack:** Next.js app router (plain JS client components), CSS in `app/web/app/screens/ask.css` and `app/web/app/shell.css`, `node --test`, Playwright (`e2e/`).

**Spec:** `docs/design/2026-11-18-hoi-dap-khung-ung-dung-design.md` (approved mockup `docs/design/mockup/hoi-dap-khung-ung-dung.html`).

## Global Constraints

- Only `app/web`, `DESIGN.md`, `CHANGELOG.md`, `e2e/` change. No server, DB or API change.
- Chữ lớn (`LargeAsk`) keeps its layout and window scrolling; other pages keep the 1180px shell.
- Frame: page content at most 1640px, 24px side padding (0 below 640px); columns by the page container: < 1100px chat only; ≥ 1100px left 264px (56px folded) + chat; ≥ 1440px + right 300px; gap 24px.
- Conversation text column at most 880px, centred; padding 24px (16px/12px below 640px).
- Window under 600px high: no frame, the page scrolls as a whole (as today).
- Copy (exact): fold button `aria-label` "Thu gọn cột phiên" / "Mở cột phiên"; conversation scroller `aria-label` "Cuộc hỏi"; jump button "Về câu mới nhất" / "Có câu trả lời mới" (unchanged).
- Left column fold remembered in `localStorage` key `vnegov.cotPhien`, value `gon` when folded (absent = open); every read/write in try/catch.
- Every file keeps the full Apache header; DESIGN.md is updated before the code it describes; one `CHANGELOG.md` line under `[Unreleased]`.
- Per task run only the focused `node --test` of that task and `npx eslint <touched files>`; full `npm test`, lint, `reuse lint`, the app rebuild and e2e run once in Task 5.
- Smooth scrolling only when `prefers-reduced-motion` is not `reduce`.

## Review Focus

1. A window under 600px high (phone sideways, 200% zoom): the page must scroll as a whole and send/jump/current-question must still work against the window. Test in Task 3 (unit, scroll box chosen) and Task 5 (e2e 740×360).
2. Switching Chữ lớn on and off in the same tab: the shell must leave `100dvh`/`overflow: hidden` when `.ask-app` is gone. Test in Task 5.
3. The end-session receipt: page scrolls normally, "Bắt đầu phiên mới" returns to the frame. Test in Task 5.
4. "Xem như ngày" banner shown: the frame shrinks by its height; the composer stays fully visible. Test in Task 5.
5. A question bubble taller than the conversation box: after sending, its top is at the top of the box (not its end). Test in Task 3 (unit) and Task 5 (e2e).

---

### Task 1: Shell and page frame (CSS + DESIGN.md)

**Files:**
- Modify: `DESIGN.md` (Shell, Breakpoints, Session bar, Hỏi đáp sections, per spec §5)
- Modify: `app/web/app/shell.css` (frame rules scoped by `:has(.ask-app)`)
- Modify: `app/web/app/screens/ask.css` (replace sticky session bar/dock, side columns, breakpoints)
- Modify: `app/web/app/(main)/hoi-dap/page.js:907-963` (markup only)
- Modify: `app/web/components/ask/SessionBar.js` (class names only if needed; keep props)

**Interfaces:**
- Produces: DOM contract used by Tasks 2-5:
  - `<section className="ask-page ask-app">` in normal mode with no receipt (receipt mode: `ask-page` only);
  - `.ask-layout` grid > `aside.ask-side-left`, `.ask-chatcol`, `aside.ask-side-right`;
  - `.ask-chatcol` = `SessionBar` (`.ask-session`) + `.ask-scroll` (ref `scrollRef`, `tabIndex={0}`, `aria-label="Cuộc hỏi"`, holds `.ask-chat` and the jump button) + `.ask-dock` (Composer, not sticky);
  - in receipt mode `SessionBar` stays above `SessionReceipt` as today.

- [ ] **Step 1: Update DESIGN.md** with the spec's §4.1, §4.2, §4.5, §4.6 rules (exact px values from Global Constraints). Remove the sticky session bar/dock text and the `--ask-session-h`/`--ask-dock-h` mention.
- [ ] **Step 2: Shell CSS.** In `shell.css`, outside `@media (max-height: 599px)` only: `.shell-main:has(.ask-app)` becomes `height: 100dvh; min-height: 0; overflow: hidden`; its `.shell-content` becomes `flex: 1; min-height: 0; max-width: calc(1640px + 48px); padding: 0 24px` (below 1024px: `0 0 var(--bottom-bar-h)`); its `.top-bar` and `> .asof-banner` padding use `1640px` in place of `1180px`. No rule may match without `.ask-app`.
- [ ] **Step 3: Page markup.** Move `SessionBar` into `.ask-chatcol` (normal mode), wrap `.ask-chat` in `.ask-scroll`, keep the status `<p role="status">` and the jump button inside `.ask-scroll` at its foot, keep `.ask-dock` after `.ask-scroll`. Add `ask-app` to the section when `!receipt`.
- [ ] **Step 4: ask.css.** In the frame (`.ask-app`, not under the short-window media): `.ask-page`, `.ask-layout`, `.ask-chatcol` fill the height (`min-height: 0`), `.ask-chatcol` grid rows `auto minmax(0,1fr) auto`, `--surface`, side borders `--line` from 1100px; `.ask-scroll { overflow-y: auto; overscroll-behavior: contain }`; `.ask-chat` max 880px centred with the padding from Global Constraints; side columns `overflow-y: auto` and full height; column template per Global Constraints (container queries on `.ask-page`); `.ask-session` loses `position: sticky`, sits inside the chat column with 10px 20px padding and a `--line` bottom border, its three buttons 36px high from 640px (44px below); `.ask-dock` loses `position: sticky`; the jump button is `position: sticky; bottom: 12px` inside `.ask-scroll`. Delete the `.ask-chat > * { scroll-margin… }` rule, the `--ask-top` var and the ResizeObserver that set `--ask-session-h`/`--ask-dock-h` in `page.js:258-273`. Keep the phone rules of PR #118 for the bar and the composer. Under `@media (max-height: 599px)` everything is static and the page scrolls (as today).
- [ ] **Step 5: Lint.** Run `cd app && npx eslint "web/app/(main)/hoi-dap/page.js" web/components/ask/SessionBar.js` → no errors.
- [ ] **Step 6: Commit** `feat: lay out Hỏi đáp as a full-height frame with a scrolling conversation` (DESIGN.md in a separate `docs:` commit first).

### Task 2: Scroll geometry module

**Files:**
- Create: `app/web/lib/askScroll.js`
- Create: `app/web/lib/askScroll.test.js`
- Modify: `app/web/lib/askSession.js`, `app/web/lib/askSession.test.js` (delete `revealDelta` and its test)

**Interfaces:**
- Produces (all pure, numbers in px, rects as `{ top, bottom }` in the same coordinates as `view`):
  - `pinTopDelta(target, view, pad = 16) -> number`: scroll amount that puts `target.top` at `view.top + pad` (positive = down, may be negative).
  - `isFarBelow(target, view) -> boolean`: `target.top - view.bottom > view.bottom - view.top` (today's `farBelow`, measured in the box).
  - `tailSpace(boxHeight, fromQuestionToEnd, pad = 24) -> number`: `max(0, boxHeight - fromQuestionToEnd - pad)`: the room kept under the newest question so it can reach the top.
  - `readingIndex(tops, view) -> number`: index of the last turn whose top is at or above the middle of `view` (`view.top + (view.bottom - view.top) / 2`), `-1` if none.

- [ ] **Step 1: Write the failing tests** in `askScroll.test.js`:

```js
test('a sent question goes to the top of the box, also when it is taller than the box', () => {
  const view = { top: 120, bottom: 720 }
  assert.equal(pinTopDelta({ top: 600, bottom: 660 }, view), 464)
  assert.equal(pinTopDelta({ top: 500, bottom: 1600 }, view), 364)
  assert.equal(pinTopDelta({ top: 136, bottom: 200 }, view), 0)
  assert.equal(pinTopDelta({ top: 40, bottom: 90 }, view), -96)
})
test('the jump button shows only when the newest turn is more than a box away', () => {
  const view = { top: 0, bottom: 600 }
  assert.equal(isFarBelow({ top: 1100 }, view), false)
  assert.equal(isFarBelow({ top: 1201 }, view), true)
})
test('the tail keeps room for the newest question to reach the top', () => {
  assert.equal(tailSpace(600, 200), 376)
  assert.equal(tailSpace(600, 900), 0)
})
test('the question being read is the last one past the middle', () => {
  const view = { top: 100, bottom: 700 }
  assert.equal(readingIndex([50, 300, 401, 800], view), 1)
  assert.equal(readingIndex([500], view), -1)
})
```

- [ ] **Step 2: Run** `cd app && node --test web/lib/askScroll.test.js` → FAIL (module not found).
- [ ] **Step 3: Implement** the four functions; delete `revealDelta` from `askSession.js` and its test from `askSession.test.js`.
- [ ] **Step 4: Run** `cd app && node --test web/lib/askScroll.test.js web/lib/askSession.test.js` → all pass.
- [ ] **Step 5: Commit** `feat: add the scroll geometry of the Hỏi đáp conversation`.

### Task 3: Scrolling in the page

**Files:**
- Modify: `app/web/app/(main)/hoi-dap/page.js` (scroll effects, `reveal`, `followTurn`, `jumpToLatest`, current-question effect, away effect)

**Interfaces:**
- Consumes: Task 1 DOM contract (`scrollRef` on `.ask-scroll`); Task 2 functions.
- Produces: `scrollBox()` inside the page: `{ el, target, view }` where `el` is `scrollRef.current` when its computed `overflow-y` is `auto`, else `document.scrollingElement`; `target` is `el` or `window` for listeners; `view` its client rect (window: `{ top: 0, bottom: innerHeight }`).

- [ ] **Step 1: Sending pins the question.** Replace `scrollTo`/`reveal`/`followTurn`: every send path that creates a user bubble (`ask`, photo turn in `sendPapers`, edit, retry, `?hoi=`) marks that bubble's id; the `[messages]` effect scrolls the box by `pinTopDelta(bubbleRect, view)` (instant). Bot answers, paper cards and replies never scroll. Remove `revealDelta` import, `reveal`, `followTurn`.
- [ ] **Step 2: Tail space.** After every render that changes the messages (and on box resize via ResizeObserver), set the height of an `aria-hidden` spacer at the end of `.ask-chat` to `tailSpace(view height, newestQuestionTop → chat content end)`; 0 when there is no question, in Chữ lớn and outside the frame.
- [ ] **Step 3: Open and restore.** On mount with stored messages, pin the newest question (instant) once the tail is set; empty chat stays at the top; "Cuộc hỏi mới" scrolls the box to 0.
- [ ] **Step 4: Away / jump / current question.** The away effect and the current-question effect listen on `scrollBox().target` (not `window`), use `isFarBelow` and `readingIndex` with the box view; the `IntersectionObserver` gets `root: el` when `el` is not the document; `jumpToLatest` pins the newest question (smooth unless reduced motion). Delete the window-only `farBelow`.
- [ ] **Step 5: Left-column links.** Clicking a question in `SessionPanel` scrolls the box with `pinTopDelta` (keep the `#m-…` href for no-JS).
- [ ] **Step 6: Lint + focused test.** `cd app && npx eslint "web/app/(main)/hoi-dap/page.js" && node --test web/lib/askScroll.test.js` → clean, pass.
- [ ] **Step 7: Commit** `feat: pin a sent question to the top of the Hỏi đáp conversation`.

### Task 4: Fold the left column

**Files:**
- Modify: `app/web/components/ask/SessionPanel.js` (props `folded`, `onFold`; header row with the fold button)
- Modify: `app/web/app/(main)/hoi-dap/page.js` (state, `localStorage` `vnegov.cotPhien`)
- Modify: `app/web/app/screens/ask.css` (56px column when `.ask-layout[data-fold]`)
- Modify: `DESIGN.md` (fold button)

**Interfaces:**
- Consumes: Task 1 grid.
- Produces: `SessionPanel({ …existing, folded: boolean, onFold: () => void })`; `.ask-layout` gets `data-fold` when folded.

- [ ] **Step 1: DESIGN.md** line for the fold button (Phosphor `SidebarSimple`, 36px, `aria-expanded`, labels from Global Constraints, folded column shows only the button).
- [ ] **Step 2: Implement** the prop, the button, the state read once on mount (try/catch, default open) and written on toggle, the CSS.
- [ ] **Step 3: Lint** touched files → clean.
- [ ] **Step 4: Commit** `feat: let the session column of Hỏi đáp fold away`.

### Task 5: E2E, screenshots, CHANGELOG, full checks

**Files:**
- Modify: `e2e/hoi-dap.spec.mjs` (rewrite `a new turn comes up above the ask box`; add the tests below), `e2e/chu-lon.spec.mjs` and `e2e/khung.spec.mjs` only if a test measured window scrolling on `/hoi-dap`
- Modify: `CHANGELOG.md` (`[Unreleased]` › `Đã sửa` or `Đã thay đổi`)

- [ ] **Step 1: Write the e2e tests** (helpers `box`, `ask`, `askReturns`, `sendPhotosWith` exist in the spec):
  - `the page does not scroll and the conversation does`: at the project viewport (skip below 600px high), after 3 long answers `document.scrollingElement.scrollHeight <= innerHeight + 1` and `.ask-scroll` `scrollHeight > clientHeight`.
  - `a sent question goes to the top and the answer does not move it`: after 2 long answers, ask a third; the newest `.msg.me` top is within 24px of `.ask-scroll` top; record `scrollTop`; after the answer arrives `scrollTop` is unchanged.
  - `an answer that comes while reading above leaves the place alone`: delay the stubbed `/public/ask` 1.5s, send, scroll `.ask-scroll` to 0, wait for the answer: `scrollTop` is 0 and the button "Có câu trả lời mới" shows; click it: the newest question is within 24px of the top.
  - `a long question goes to the top by its first line` (Review Focus 5): send a 1200-character question; its top is within 24px of the box top.
  - `the chat is wide and the columns follow the width` (desktop only): at 2130×780 `.ask-chatcol` width > 900; at 1280×800 > 588 and no right column; at 1440×900 the right column shows.
  - `the session column folds and stays folded`: fold, reload, the column is 56px wide and the button reads "Mở cột phiên".
  - `a short window scrolls the page` (Review Focus 1): 740×360, after 2 answers `document.scrollingElement.scrollHeight > innerHeight`, the composer can be reached and used.
  - `the frame leaves with Chữ lớn and the receipt` (Review Focus 2, 3): turn Chữ lớn on → `getComputedStyle(.shell-main).overflow` is not `hidden`; off → frame back; end the session → page scrolls (`.ask-app` absent); "Bắt đầu phiên mới" → `.ask-app` back.
  - `the composer stays whole under the Xem như ngày banner` (Review Focus 4): pick an earlier day; the bottom of `.ask-dock` ≤ `innerHeight` (minus the bottom bar on the phone).
- [ ] **Step 2: Rebuild the app from the worktree** (`docker compose -p vnegov --env-file ../VNeGov/.env -f docker-compose.yml -f app/compose.yml -f app/compose.gpu.yml -f ../VNeGov/compose.local.yml up -d --build --no-deps app`) and run `APP_PORT=8002 ENV_FILE=../VNeGov/.env ./scripts/e2e-browser.sh hoi-dap.spec.mjs chu-lon.spec.mjs khung.spec.mjs` → 0 failed. Fix in the owning code, never by loosening a test.
- [ ] **Step 3: Full checks:** `cd app && npm test` (0 fail), `npm run lint` (clean), `uvx reuse lint` (compliant).
- [ ] **Step 4: Screenshots** at 2130×780, 1440×900, 1280×800, 1024×768, 390×780, 740×360 and Chữ lớn 1280, with a long conversation and a paper turn; compare with the mockup.
- [ ] **Step 5: CHANGELOG line** (Vietnamese, no em dash): Hỏi đáp là một khung cao bằng cửa sổ, chỉ cuộc hỏi cuộn, khung chat rộng hơn, cột phiên thu gọn được, câu vừa gửi lên đầu khung và câu trả lời đến không làm trang nhảy.
- [ ] **Step 6: Commit** `test: cover the Hỏi đáp frame and its scrolling` and `docs: note the Hỏi đáp frame in the changelog`.
