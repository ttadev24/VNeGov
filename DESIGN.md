<!--
============================================================================
VNeGov — Chính Quyền Số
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


# DESIGN.md: VNeGov interface

This document is the single source of truth for the interface. Every interface change edits this document first, then the code. Never copy code, logos, mascots, illustrations or content from other products. The document is written in English; UI strings stay in Vietnamese (in quotes) because they are the product's actual text.

The document has two parts. **Part I (sections A to E)** covers who the interface serves, what situation they are in, which steps they go through, and which cycle the team designs in. **Part II (sections 1 to 8)** is the interface system: type, tokens, layout, components, states, accessibility and the checklist. Every rule in Part II must trace back to a need in Part I; a rule that cannot be traced should be reviewed.

# Part I: Design thinking

## A. Personas

The four personas below are **design hypotheses**, built from the OLP 2026 brief, the real 2025 merger of wards and communes in Ho Chi Minh City, and sections 1, 2 and 7 of `docs/design/2026-11-13-luong-moi-design.md`. The team has not interviewed real users; section D lists the validation still to do. The names are only handles for convenience, not real people.

| Persona | Who they are | What they need | What they fear | Device and context |
|---|---|---|---|---|
| **Bác Tư**, an elderly citizen | Retired, needs civil-status papers for children and grandchildren, knows the old ward name from before the merger | To know what to bring, where to submit, how much the fee is, and to speak instead of type | Making many trips because a paper is missing; small text; tapping the wrong thing; being asked words they do not understand | Old phone, small screen, unstable network; often a family member sits next to them |
| **Chị Lan**, a working citizen | Needs to do a procedure during the lunch break, comfortable with a phone | A fast answer with a legal basis, photographing papers to see what is missing, taking the checklist to the Cổng Dịch vụ công (National Public Service Portal) | Wasting time; a submission returned because one paper is missing; leaking an ID card photo | Recent phone, one hand, multitasking |
| **Anh An**, Department specialist (Chuyên viên Sở) | Officer at the Department of Justice, receives the questions the assistant has no basis for | To see at once which question is about to be overdue, to get an AI draft with sources to edit, to know what the automatic checks still flag before submitting | Giving a wrong legal answer and being held responsible; rewriting from scratch answers that were already asked | Desktop with two monitors, office hours, handles many questions at once |
| **Chị Nhung**, Department leader (Lãnh đạo Sở) | Final approver, accountable for the published answer | To approve quickly but with confidence: see the basis, see what happens on approval, return with a reason, see what citizens ask most | A wrong answer published under the Department's name; not knowing which answers a coming law change affects | Computer, sometimes approves on a phone between meetings |

One-stop-shop officers at the ward level use the public portal like citizens: they ask on behalf of the person standing at the counter, so everything that holds for Chị Lan must also hold when they read an answer aloud to someone else.

## B. Empathy

A condensed empathy map for both sides. The last line of each side is what the interface must do, and it points to the Part II rule that does it.

**Citizens (Bác Tư, Chị Lan)**

- *Say:* "I am in the old ward, which ward is it now?", "Do I need to bring the divorce paper?", "How much is the fee?"
- *Think:* Afraid that information online is out of date; not sure the answer is legally correct.
- *Do:* Ask one long, conversational question; photograph papers with a phone, often tilted and dark; come back after a few days to see whether an officer has replied.
- *Feel:* Worried about having the file returned; reluctant to ask the officer again; tired of reading legal text.
- *So the interface:* answers in short blocks, each number with a citation chip (section 5); asks follow-ups at most twice, using choice buttons instead of typing; states plainly that photos are not stored; offers Chữ lớn (Large text), voice input and read-aloud (section 7); never shows a blank page when a service is off (section 6).

**Department officers (Anh An, Chị Nhung)**

- *Say:* "Which law is this?", "Has anyone asked this already?", "If I approve this, what will the citizen see?"
- *Think:* Legal liability sits with my signature; the AI can make things up.
- *Do:* Open the work queue at the start of the day and work by deadline; compare excerpts against the source text; return an item when the basis is missing.
- *Feel:* Pressure from answer deadlines; reluctant to adopt a tool that slows the work.
- *So the interface:* queue cards carry a deadline clock and a marker bar for the user's own items (section 5); the AI draft always comes with check chips (basis, numbers, validity) and highlighted sources; the drafter does not see the approve button; before approval it shows "three things will happen"; returning requires a reason.

## C. Journeys

Each journey passes through the screens fixed in `screens-v1` (screens 1 to 13). The "Pain point" column is where people are most likely to give up; the "Interface supports with" column is the design commitment at that point.

**Journey 1: Chị Lan prepares a file for a marital status certificate**

| Step | Screen | Chị Lan does | Pain point | Interface supports with |
|---|---|---|---|---|
| Ask | Home, Q&A | Types or speaks one sentence with the old ward name | Does not know the new ward name | Accepts the old ward name and shows a "phường cũ, nay là" ("old ward, now") pill |
| Gets a follow-up | Q&A | Chooses "Đã ly hôn" ("Divorced") | Legal question is hard to understand | Everyday wording, 2 to 4 choice buttons, at most twice; a follow-up the AI writes itself also offers "Hỏi cán bộ", since its choices may all miss |
| Read the answer | Q&A | Reads the fee, papers to bring, steps | Does not trust the numbers; a long card hides the answer | Two or three plain sentences and one short line of figures, each number with a citation chip that opens the original legal passage in place; papers, steps and basis stay folded until asked for |
| Photograph a paper | Q&A | Taps "Chụp" in the ask box, photographs the divorce decision and sends it, with "kiểm giúp tôi" or no message | Fears leaking the photo; blurry image; does not know which procedure the paper belongs to | The line "Ảnh được gửi tới dịch vụ AI để đọc và không được lưu lại." (or "Ảnh chỉ dùng trong phiên này…" when the photos stay on the server) under the box; the paper card puts numbered red frames at the exact spot each checked value was taken from and lights the values only the AI read; every field editable; the reply names the procedure, so no question is asked about it |
| Confirm the paper | Q&A | Taps "Xác nhận, thêm vào phiếu" on the card, then "Lập phiếu chuẩn bị" in the reply | Thinks the paper is kept by the State; corrects a value after confirming | The card says "Đã thêm vào phiếu" and stays in the chat; a value corrected after confirming is kept for the checklist at once; the one primary button is "Lập phiếu chuẩn bị" |
| Take the checklist | Preparation checklist (phiếu chuẩn bị) | Does the next job the checklist names, marks the papers already in hand, keeps the code or sends the checklist to an email address; downloads the pre-filled declaration form, saves the QR code | Thinks the checklist means the file is already submitted | The line "Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp" ("The checklist is only for preparation, it does not replace the submitted file"); the primary button is the button of the current step ("Việc tiếp theo"), and "Nộp trên Cổng Dịch vụ công" is a secondary button until the last step, where it becomes the primary |

**Journey 2: Bác Tư asks a question the assistant has no basis for**

| Step | Screen | Bác Tư does | Pain point | Interface supports with |
|---|---|---|---|---|
| Ask by voice | Q&A, Chữ lớn (Large text) | Taps the 132px microphone, speaks | Typing is hard; small text | One task per screen, 64px buttons, reads aloud automatically |
| No basis | Q&A | Hears "chưa có căn cứ" ("no basis yet") | Feels abandoned | The answer does not guess; it offers "Hỏi cán bộ" ("Ask an officer") with the question pre-filled |
| Send to an officer | Ask an officer | Receives a tracking code; may leave an e-mail address in "Email (không bắt buộc)" | Forgets the code; does not know why an address is wanted | A short code appears at once, with a `/theo-doi?ma=` link that opens the question directly, and the code is remembered in the list "Câu hỏi gần đây trên máy này"; the address box carries the sentence "Sở chỉ dùng địa chỉ này để báo cho bạn về câu hỏi này và xoá nó khi câu hỏi đóng." and does not exist at all when the server has no mail set up |
| Come back | Tracking | Reopens after two days, or follows the e-mail link | Does not know where things stand, or who is holding the question | The holder card (`.track-holder`) at the top says in one sentence who holds the question; a five-step progress list with text and times; the whole exchange with the Department; the answer carries the mark "Đã được Lãnh đạo Sở duyệt" ("Approved by the Department leader"); read-aloud |
| Answer the Department | Tracking | Taps one choice button, or types, when the holder card says "Sở đang chờ bạn trả lời" | Typing is hard; not knowing the Department is waiting; fear that a typed sentence is needed | The question, the choice buttons (64px in Chữ lớn) and the typed box are in the holder card, and "Gửi" is the one primary button of the page; the page asks the server again every 5 seconds while open, so the next question appears without a reload |

**Journey 3: Anh An and Chị Nhung answer that question**

| Step | Screen | Who | Pain point | Interface supports with |
|---|---|---|---|---|
| Triage | Hàng việc (work queue) | Anh An attaches an existing entry, merges, drafts a new one, or chooses "Cần làm rõ với người dân" | Duplicating a question already answered; not knowing whether a question can be answered at all | Knowledge-base entry suggestions and similar questions right in the triage drawer; "Soạn trả lời mới" stays the primary button, "Cần làm rõ với người dân" is a secondary choice beside the other two |
| Clarify | Làm rõ (clarify pane) | Anh An picks the related procedure, sends a question with 2 to 4 choices, reads the citizen's reply, asks again or taps "Đã rõ, soạn trả lời" | Asking the citizen something the rules already settle; not seeing at once that the citizen has replied | A suggestion from the procedure's rules ("Từ quy tắc") or from the AI ("AI gợi ý") fills the box, and Anh An edits it before sending; the work queue marks the question "Người dân đã trả lời"; one primary button at a time ("Đã rõ, soạn trả lời" while the newest message is the citizen's, "Gửi cho người dân" once the box has text) |
| Draft | Draft an answer | Anh An edits the AI draft, adds a basis the AI could not find | The AI has no source | "Thêm căn cứ" ("Add basis") picks an article of law or a procedure; check chips react at once |
| Submit | Draft an answer | Anh An taps "Trình Lãnh đạo Sở" ("Submit to the Department leader") | Submitting while the automatic checks still report errors | The button is blocked, with a sentence saying which check has not passed |
| Approve or return | Awaiting approval | Chị Nhung reads the basis, sees "three things will happen", compares the answer with the AI draft, and opens the exchange and the facts when she wants to know what the answer rests on | Approving under their own name an answer someone else has not checked; not knowing how much of it a person wrote | Four eyes: the drafter cannot approve; returning requires a reason of 5 to 500 characters; "Nháp AI" shows the words the specialist added and removed, or a line saying the answer was written by hand; the exchange with the citizen and the facts are read-only and folded |
| Knowledge grows | Kho tri thức (knowledge base), Điều hành (dashboard) | The next person asks the same question | An approved answer made wrong by a new law | A knowledge entry is flagged automatically when a law it cites is about to expire; the dashboard shows the impact |

## D. Double Diamond process

The team designs the interface in two diamonds, each one opening up and then narrowing down. The table records what was really done in the "new flow" (luồng mới) round (11/2026) and what remains; work not yet done is not recorded as done.

| Phase | Open or narrow | Done | Evidence in the repo |
|---|---|---|---|
| **Discover** | Open | Read the OLP 2026 brief; surveyed the existing code; realised the old version redid the work of the Cổng Dịch vụ công and VNeID | Section 1 of the new-flow spec |
| **Define** | Narrow | Fixed the problem: prepare the file before the Portal, not replace the Portal; wrote the goals, non-goals and anti-goals | Section 2 of the new-flow spec |
| **Develop** | Open | Drew 13 screens, compared approach A (delete first, rebuild in rounds) with the others; the user chose approach A and approved the screens | `screens-v1`, section 4 of the spec |
| **Deliver** | Narrow | Worked through 32 tasks, each with a reviewer; ran browser tests on every flow, fixed the defects found, then ran them again | The new-flow plan, `e2e/*.spec.mjs` |

**The loop.** Every experience defect found in the Deliver phase goes back to its own phase and is not patched in place. Examples already met: a question with an old ward name got "chưa có căn cứ" ("no basis yet") (back to Define: asking back must come before answering); the specialist could not add a basis when the AI found none (back to Develop: add "Thêm căn cứ" ("Add basis") to the drafting screen). After the fix, update Part II first, then the code.

**Still to validate** (the next diamond):

1. Test with at least three elderly citizens and three one-stop-shop officers, giving them exactly journeys 1 and 2, and record where they stop or ask.
2. Test with one specialist and one leader of a Department of Justice on journey 3, and measure the time from opening the work queue to approving.
3. Check real photographed papers in bad conditions (dark, tilted, blurred) against the sample papers the team printed.
4. Record the results in this document: if a persona is wrong, fix the persona; if a rule does not ease a pain point, fix the rule.

## E. Experience principles

Five principles drawn from A to D. When two rules in Part II conflict, the earlier principle wins.

1. **Correct first, fast second.** With no basis, say there is no basis and point the way to ask an officer; never guess. Every legal number traces back to its source.
2. **Ask little, ask at the right time.** Ask back with choice buttons, at most twice, and only when the answer depends on it. Choices from a procedure's rules are complete; choices the AI writes are not, so that follow-up also offers "Hỏi cán bộ".
3. **Visible privacy.** Citizens are told that their photo is not stored, right where they upload it.
4. **One screen, one main task.** Each screen has exactly one primary button; in Chữ lớn (Large text) each screen has exactly one task.
5. **Clear accountability.** Officers always see who drafted, who approved, and what happens on approval; the system blocks one person from drafting and approving the same item.

# Part II: Interface system

## 1. Direction

- **Trust first.** Citizens ask about papers, fees and deadlines. The interface must look solid and clear, not showy. Every number and legal excerpt comes with its source.
- **Modern, little text.** A single action colour (red `--accent`), neutral backgrounds, moderate corner radius, light shadows. No gradients, no emoji; icons come only from `@phosphor-icons/react`.
- **Phone first for citizens.** The public portal is designed at 360px: one column, large buttons, a bottom bar with 4 items. Desktop only adds space, not functions.
- **Desktop first for the Department.** The officer area uses a left sidebar, tables, two columns. A phone can still read and approve, but is not the place to draft.
- **Colour carries meaning.** Red `--accent` is for actions and errors only. Chart data in the Department dashboard uses the neutral `--ink-2` and `--ink-3`, never `--accent`. The state "đang xử lý" ("in progress") on `/theo-doi` uses `--info`.
- Two interface shells: `PublicShell` (citizens) and `SoShell` (Department officers). The path decides the shell; there is no way into the Department area from the public bar except the "Cán bộ Sở" ("Department officer") button.

## 2. Typography

- Regular text: **Be Vietnam Pro** 400, 500, 600, 700 (800 for large numbers and page titles). Fixed-width text: **JetBrains Mono** 400, 500 (procedure codes, article numbers, file codes).
- Type scale (px): **12, 13, 14, 15, 17, 20, 24, 34, 52**. No other sizes.
  - 12: secondary labels, captions. 13: chips, metadata. 14: text in tables and cards. 15: regular text (the base size of `body`). 17: lead text, answers. 20: block titles. 24: page titles. 34 and 52: large numbers (KPI) and the home page title.
- Line height 1.55 for running text, 1.2 for headings. Headings use `text-wrap: balance`. Numbers in tables and KPIs use `font-variant-numeric: tabular-nums`.
- **Chữ lớn** (Large text) mode: running text 20px, headings 34px, buttons 64px high; see section 7.

## 3. Tokens

One `:root` block, matching `app/web/app/tokens.css` character for character (`app/web/lib/styles.test.js` compares the token names of this block). Components use only tokens; they never write colours, corner radii or shadows directly. The scales `--ink-N`, `--brand-N`, `--success-N`, `--warning-N`, `--info-N` and the old role group (`--card`, `--border`, `--primary`...) still exist for components not yet redone; they point to the new tokens and will be removed when the last screen is redone. New screens use only the first group: `--bg` to `--r-lg`, `--pill`, `--on-accent`, `--shadow`. The legacy aliases `--radius-sm`, `--radius-card` and `--radius-hero` are retired: components use `--r-sm`, `--r`, `--r-lg` and `--pill`.

```css
:root {
  /* Design tokens of the approved screens (DESIGN.md section 3): light is the default */
  --bg: #f4f5f7;          /* page canvas */
  --surface: #ffffff;     /* cards, panels, inputs */
  --surface-2: #f7f8fa;   /* quiet panels, rail, hover fills */
  --line: #e3e6eb;        /* hairlines */
  --line-2: #d3d8df;      /* input and control borders */
  --ink: #121826;         /* body text */
  --ink-2: #364152;       /* secondary text */
  --ink-3: #5f6b7c;       /* hints; 4.5:1 on --surface */
  --accent: #c81e1e;      /* the one action colour and the seal */
  --accent-ink: #9b1111;  /* accent as text and hover */
  --accent-soft: #fdecec;
  --ok: #0f7a55;     --ok-soft: #dff5ec;
  --warn: #a65d05;   --warn-soft: #fff3dc;
  --info: #3c46c9;   --info-soft: #ecedff;
  --on-accent: #ffffff;   /* text on --accent, --ok and the ink buttons */
  --shadow: 0 1px 2px rgb(18 24 38 / 6%), 0 12px 32px -14px rgb(18 24 38 / 22%);
  --r-xs: 4px;  --r-sm: 10px;  --r: 14px;  --r-lg: 20px;  --pill: 999px;

  /* Neutral and status scales: older components still read these (DESIGN.md section 3) */
  --brand-50: #fdf2f2;  --brand-100: #fde8e8; --brand-200: #fcd2d2;
  --brand-300: #fba3a3; --brand-400: #f76e6e; --brand-500: #c81e1e;
  --brand-600: #b81414; --brand-700: #9b1111; --brand-800: #7f1010;
  --brand-900: #630e0e;
  --ink-50: #f6f7f9;  --ink-100: #eef0f3; --ink-200: #e1e4e9; --ink-300: #cbd1d9;
  --ink-400: #98a1ae; /* borders and icons only, never text */
  --ink-500: #5f6b7c; --ink-600: #485366; --ink-700: #364152;
  --ink-800: #1f2836; --ink-900: #0f1623;
  --success-50: #ecfdf5;  --success-100: #d1fae5; --success-200: #a7f3d0;
  --success-300: #6ee7b7; --success-400: #34d399; --success-500: #10b981;
  --success-600: #059669; --success-700: #047857; --success-800: #065f46;
  --warning-50: #fffaf0;  --warning-100: #fff2db; --warning-200: #fde68a;
  --warning-300: #fcd34d; --warning-400: #fbbf24; --warning-500: #f59e0b;
  --warning-600: #d97706; --warning-700: #b45309; --warning-800: #92400e;
  --gold-500: #d9a521;
  --info-50: #f5f6ff;     --info-100: #eaebff;    --info-700: #4f46e5;

  /* Roles of the older components, now pointing at the tokens above */
  --background: var(--bg);
  --foreground: var(--ink);
  --card: var(--surface);
  --muted: var(--surface-2);
  --muted-foreground: var(--ink-3);
  --border: var(--line);
  --border-strong: var(--line-2);
  --primary: var(--accent);
  --primary-hover: var(--accent-ink);
  --primary-foreground: var(--on-accent);
  --ring: var(--accent);
  --radius-pill: var(--pill);
  --space: 0.25rem;
  --shadow-1: 0 1px 2px rgb(15 22 35 / 6%);
  --shadow-2: var(--shadow);
  --blur: blur(10px);

  /* Stage: the dark surface of signing moments only */
  --stage: var(--ink-900);
  --stage-raised: #18202d;
  --stage-border: #2a3444;
  --stage-foreground: var(--ink-100);
  --stage-muted: #a9b2c0;
  --stage-seal: var(--brand-400);
  --stage-ok: var(--success-400);

  /* Portal and shell */
  --strip: var(--brand-800);
  --strip-line: var(--gold-500);
  --strip-foreground: var(--brand-100);

  /* Motion */
  --ease: cubic-bezier(.2, .7, .2, 1);
  --ease-spring: cubic-bezier(.34, 1.56, .64, 1);
  --fast: 100ms;
  --base: 150ms;
  --reveal: 450ms;

  /* Fonts */
  --font-body: "Be Vietnam Pro", ui-sans-serif, system-ui, sans-serif;
  --font-heading: var(--font-body);
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
}
```

The interface has one light theme, at every width and whatever the device's `prefers-color-scheme`: no stylesheet defines a dark set and there is no toggle.

Colour pairs that have been checked: `--ink` on `--bg` and `--surface`; `--ink-2` and `--ink-3` on `--surface`; `--accent-ink` on `--accent-soft`; `--ok`, `--warn`, `--info` on `--surface` and on their own `-soft`.

## 4. Layout

- **Shell.** Public portal: a sticky top bar (64px) and centred content, at most 1180px wide; below 1024px a bottom bar with 4 items is added. The top bar is one line of 64px at every width, down to 320px: the logo, the "Chữ lớn" button (the "Aa" icon always with the text label "Chữ lớn") and "Cán bộ Sở". The "Xem như ngày" picker is not in the public top bar; it sits in the Hỏi đáp page next to the news list, and the as-of banner (section 5) shows the chosen day on every citizen page. Below 640px the signed-in row shows the logo mark only, and sign-out is in the Department menu; in Chữ lớn the public bar never shows sign-out, at any width. The bottom bar is also one line; its item "Theo dõi câu hỏi" reads "Theo dõi" there, with the full name in `aria-label`. Department area: a 248px left sidebar (background `--surface-2`, right border `--line`) and content filling the rest, at most 1280px; below 1024px the sidebar becomes a drawer opened by a menu button, next to the name of the current page (15px/600). A sidebar item's count of waiting work is a neutral pill (`--surface`, border `--line-2`, text `--ink-2`, 13px/600 tabular), not red. A "Bỏ qua đến nội dung" skip link is the first stop of the keyboard. The two-column screens of the Department (drafting, approval, knowledge base) split as soon as their content is at least 700px wide, which a 1024px window with the sidebar gives; narrower, the second column goes under the first, and opening an item there scrolls it into view. On the approval screen the first item opens by itself only from a 1024px window; narrower, the leader picks an item first, so the fixed approve bar never acts on an item that has not been read. The column that holds the sources stays in view (sticky) while the draft scrolls.
- **Grid.** Multiples of 4px (4, 8, 12, 16, 24, 32). Space between blocks is 16px (24px on desktop), between components inside a block 8 or 12px.
- **Phone edges.** 16px horizontal margin; the top edge of the content is 16px below the top bar; the bottom edge leaves room for the bottom bar plus `env(safe-area-inset-bottom)`.
- **Breakpoints.** 640px (small two-column), 1024px (shell change). No other window breakpoints. Separately, some Department screens follow their own width (container queries), so the sidebar and an open pane count: 700px (two-column screens), 800px (a table becomes labelled blocks), 960px (the work queue beside its classify pane), 1100px (the three columns of the Xưởng rules tab).
- Each page has exactly one `h1`. Citizen pages put the question or the task to do at the top; Department pages put the work queue or the table at the top.

## 5. Components

Components use English `kebab-case` class names. Every component has hover, focus and disabled states.

- **Button** (`.btn`): minimum height 44px, radius `--r-sm`, text 15px/600. Primary (`.btn-primary`): background `--accent`, text `--on-accent`; only one primary button per screen. Secondary: border `--line-2`, background `--surface`. Light (`.btn-ghost`): no border. Danger uses an `--accent` border, not a solid fill. A 18px icon sits left of the text and always comes with text, except for the close button. One action has one name: "Lập phiếu chuẩn bị" everywhere. In the ask box the send button reads "Hỏi" and is a secondary button; the send button of "Hoặc gõ câu trả lời" reads "Gửi". In the chat only the newest answer has "Lập phiếu chuẩn bị" as the primary button; on an older answer it is a secondary button. On the checklist the primary button is the one of the current step (see Next step); "Nộp trên Cổng Dịch vụ công" is not the primary until step 4 of the Next step, where nothing is left to do.
- **Chip** (`.chip`): radius `--pill`, 13px/600, background `--surface-2`, border `--line`. Status chips use the pairs `--ok`/`--ok-soft`, `--warn`/`--warn-soft`, `--info`/`--info-soft`, `--accent-ink`/`--accent-soft`; they always carry text, colour only reinforces it.
- **Citation chip** (`.cite`): a 13px mono chip naming an article of law ("NĐ 123/2015, Điều 22", meaning Decree 123/2015, Article 22); tapping opens the verbatim excerpt. Every legal number in an answer has this chip right after it. In the answer card the chip shows the number of its line in the basis ("1", "2"); it is a button with `aria-expanded`, and tapping it opens that line's number and law ("Căn cứ 3: Luật Hộ tịch 2014, Điều 18", the law a link to the source) and verbatim excerpt in a `--surface-2` panel right under the sentence, with no jump. One excerpt is open at a time; tapping the open chip again closes it. Its tap area reaches 44px around the 24px chip. The label is always the reader's name of the law, with accents ("NĐ 123/2015, Điều 22", "Luật Hộ tịch 2014, Điều 18"), never a slug code. Labels come from `GET /public/laws`, loaded once per session; when it cannot be loaded, the chip falls back to the short form built from the slug for decrees, circulars and resolutions.
- **Answer card** (`.answer-card`): a `--surface` card, border `--line`, radius `--r`, 16px padding (24px from 640px), one column at every width. It shows the answer first and folds the detail, so a citizen reads it on a phone without scrolling:

  ```text
  ┌───────────────────────────────────────────────────────────────┐
  │ Đăng ký kết hôn tại UBND phường/xã nơi cư trú của một trong   │
  │ hai bên. Hai bên cùng có mặt, mang tờ khai và giấy tờ tùy thân │
  │ [1] [2]                                                       │
  │ Lệ phí Miễn phí · Thời hạn 1 ngày làm việc · Hồ sơ 3 giấy bắt buộc │
  │ ▸ Giấy tờ cần chuẩn bị                                     3  │
  │ ▸ Các bước                                                 4  │
  │ ▸ Căn cứ pháp lý                                           5  │
  │ [Lập phiếu chuẩn bị]  (Đọc to)   Hỏi cán bộ                    │
  └───────────────────────────────────────────────────────────────┘
  ```

  Top to bottom: the place pill when an old ward name was asked; the answer in two or three plain sentences, 17px, followed by its citation chips: one chip for each basis line the sentence cites with "[n]", or, when it cites none, the first two lines (the first line for an answer without a procedure); a basis line without a chip is always in the "Căn cứ pháp lý" group, so every line can be reached; the facts line; the folded groups; the line "Cập nhật theo luật ngày ..." ("Updated per the law of ...") when the day is not today; the actions row. There is no basis column, no tile of figures and no ID-number reminder in the card: the reminder stays at the input (see Ask input). An answer without a procedure (which ward an old ward is now) is the sentence and its chip, with the ward table when an old ward split; it has no facts line, and no groups unless a basis line has no chip. The interface never cuts a long answer. In normal mode the answer has no sticky bar, because the chat scrolls and the citizen meets the button while reading. An answer approved by an officer carries the label "Đã duyệt" ("Approved") next to the approver's name.
- **Facts line** (`.facts-line`): one line of at most three figures of the procedure, 14px, label `--ink-3` and value 600 `--ink` tabular, separated by a middle dot from 640px and by 16px of space on a phone, where the line wraps and a dot would start a row: "Lệ phí" ("Miễn phí" for a zero fee, never "0 đồng"), "Thời hạn" as a short figure by the sheet's rule (the duration in words such as "1 ngày làm việc", or the procedure's own text when it is at most 40 characters) and "Hồ sơ N giấy bắt buộc" (the papers always needed; the "Giấy tờ cần chuẩn bị" group counts every paper, those that depend on the case included, so the line names its smaller set). A long legal note never goes on this line; it stays in the steps and the basis. A figure the procedure lacks is left out, and a figure tied to a citation carries its chip. It is a description list, so a screen reader reads each label with its value.
- **Folded group** (`.fold`): a native `<details>` with a `<summary>` row at least 44px high: a caret icon that turns when open, the title (15px/600: "Giấy tờ cần chuẩn bị", "Các bước", "Căn cứ pháp lý") and the count on the right (13px tabular `--ink-3`, read as "3 mục"). Groups start closed; an empty group is not drawn. Open, the papers list keeps its tick and branch marks with words ("Bắt buộc", "Tuỳ trường hợp"), the steps are a numbered list in one column, and the basis lists each law (a link to the source) with its excerpt and the line "Mọi con số đã được máy đối chiếu với căn cứ". Rows are separated by a 1px `--line` rule; the focus ring goes on the summary. Under `prefers-reduced-motion` the caret does not animate.
- **Answer actions** (`.answer-actions`): one primary button "Lập phiếu chuẩn bị" when the answer has a procedure (it opens the preparation checklist), the secondary "Đọc to" when the server can read aloud (with "Tạm dừng", "Tiếp tục", "Dừng" and the reading state while it reads; the sentence being read is lit in the answer above), and "Hỏi cán bộ" as a small 14px underlined link-style button at least 44px high. "Tải giấy tờ" and "Cổng Dịch vụ công" are not in the card: the input has the upload, and the checklist has the portal.
- **Ask input** (`.composer`): the text box "Câu hỏi của bạn", the buttons "Tải giấy tờ" and "Chụp" (on `/hoi-dap` they attach files in place, elsewhere they open the chat, see Papers in the chat), the microphone and the send button, with one help line under it: "Không ghi số căn cước, số giấy tờ hay số điện thoại vào câu hỏi.". "Hỏi cán bộ" with that reminder lives here and in the no-basis card, not under every reply: the answer card has only its small link, and a question of fewer than 5 characters shows no "Hỏi cán bộ". The page never names the model that answers.
- **Greeting** (`.greeting-card`): the reply to a hello or an empty question: one sentence saying what the assistant helps with, then suggestion chips. It has no "Hỏi cán bộ" and no basis. The same card answers "không nhớ" ("I don't remember") to a ward question: its sentence, then the link button "Xem bản đồ phường mới" to `/do-thi`, and no question asked again.
- **Suggestion chips** (`.suggest-chips`): two to four questions as `.chip` buttons, at least 44px high, 14px text that wraps; tapping one asks that question at once. They come from the procedures the assistant knows, never from a guess.
- **No-basis card** (`.notice-card`): the short sentence that there is no certain answer yet ("Chưa có câu trả lời chắc chắn"); when the assistant has a general note, it sits in a `--surface-2` panel labelled "Tham khảo, chưa có căn cứ pháp lý. Hãy hỏi cán bộ để chắc chắn." (13px/600 `--warn` chip with that text above the note), never styled like an answer; then suggestion chips; then "Hỏi cán bộ" as the one primary button, with the ID-number help line under it.
- **Asking back** (`.blk-choice`): the assistant's question (17px), then 2 to 4 choice buttons (at least 44px, text wraps) and, under them, a text box "Hoặc gõ câu trả lời" with its send button, so a citizen whose case no button covers can type it. Only the latest question can be answered. The same holds for the rule question, the AI question, the district and ward choices and the question asking for the old ward's name; the AI question also offers "Hỏi cán bộ", the rule question never does.
- **Field confirmation row** (`.field-confirm`): one row for each field read from a photo: number, label, editable value, state ("Đã kiểm", "AI đọc, hãy kiểm tra lại" or "Đã sửa", see Field states under Papers in the chat). A three-column grid `26px 1fr auto`; below 640px the value drops to a second line. Values read from a photo stay in browser memory only and are written nowhere; a confirmed paper is kept in this tab's sessionStorage for the checklist.
- **Crop frame** (`.crop-frame`): the paper image with a four-corner draggable frame; the drag handles are 44px high, border `--accent` 2px, the area outside the frame covered by `--ink` at 50%. It has the buttons "Chụp lại" ("Retake") and "Dùng vùng này" ("Use this area").
- **Progress ring** (`.ring`): a 56px ring, 6px stroke, `--accent` over `--line`; a percentage or "k/n" in the centre; always accompanied by a description for screen readers (`role="img"` and `aria-label`).
- **Queue card** (`.queue-card`): one item needing an officer: type (chip), title, drafter, waiting time, open button. The user's own queue items have a 3px `--accent` bar on the left. The selected card has background `--surface-2` and border `--ink-3`. The work queue has four lanes ("Mới", "Làm rõ", "Đang soạn", "Chờ duyệt"). Below 640px they become one column with a filter by status; from 640px they stand in a 2 by 2 grid; from 1100px (a container width, as the Xưởng columns) all four stand side by side; from 640px the filter is not drawn. The drafter cannot approve their own item: the approve button disappears and an explanatory line replaces it. The lane "Làm rõ" holds the questions in the clarification stage, those the citizen has answered ("lam-ro") first and those waiting for the citizen ("cho-dan") after; on a phone it is one more value of the filter. The queue refreshes itself from time to time and never overwrites a draft being typed.
- **Queue table** (`.queue-table`): the default view of "Hàng việc"; the lanes of queue cards are the other view. A view switch (`.so-view`, a `role="group"` "Cách hiển thị" of two `aria-pressed` buttons, "Bảng" and "Cột", each with its icon and at least 44px high) sits on the row of the status filter; the choice is remembered on the device. Above the table, status filter chips (`.so-filter`) read "Tất cả", "Mới", "Làm rõ", "Đang soạn", "Chờ duyệt", each with its count; "Làm rõ" holds every question in the clarification stage, so "Đang soạn" no longer includes the questions waiting for the citizen. One table holds every open question, sorted by deadline: the most overdue first, then the nearest deadline; a question waiting for the citizen has its clock stopped, reads "Tạm dừng" in the deadline column, and comes last; a question in "Làm rõ" that the citizen has answered has its clock running like any other. Columns: "Câu hỏi" (the title 14px/600 as the row's one button, at least 44px high, opening the question as a queue card does; under it the file code 12px mono and the source, 13px `--ink-3`), "Trạng thái" (a status chip with words: "Mới" `--info`, "Đang soạn" neutral, "Chờ duyệt" `--ok`, and the three labels of the clarification stage: "Người dân đã trả lời" `--info`, "Hết hạn chờ" `--warn`, "Chờ người dân trả lời" `--warn` as before; a citizen's note on a question that is not waiting shows "Người dân vừa viết" as a neutral chip), "Hạn trả lời" (the deadline clock chip), "Người soạn" ("Bạn" for the user's own items) and "Đã chờ", tabular. Headers are 13px/600 `--ink-2` on `--surface-2`; rows are separated by a 1px `--line` rule only. As on a queue card, the user's own rows carry a 3px `--accent` bar on the left, the row whose pane is open has background `--surface-2`, and a similar-questions chip sits under the title. The table sits in a `--surface` card, border `--line`, radius `--r`; when the table itself is narrower than 800px (a phone, a tablet, or a desktop with the classify pane open) each row becomes a block with its header as a label, so no column is cut and nothing scrolls sideways. When a filter leaves no row, one sentence says so in the table. The knowledge-base list and the tables of "Truy cập AI" and of the dashboard use the same table, with their own columns.
- **Clarify pane** (`.clarify-pane`): the screen of a question in the clarification stage, replacing the ask-more box at the foot of the drafting screen. A `--surface` card, border `--line`, radius `--r`, 16px padding, one column, top to bottom: the citizen's question with its file code and the deadline ("hạn trả lời: tạm dừng" while waiting); the picker "Thủ tục liên quan" (it fills `context.serviceCode`); the exchange "Trao đổi với người dân", one message per row with the sender ("Sở", "Người dân"), the time and, under a citizen's choice, the fact it recorded ("ghi dữ kiện: tình trạng trước đây = đã ly hôn"); the suggestions; the compose box with its optional choices (2 to 4, "Lựa chọn (không bắt buộc)"); the buttons. While the question waits the pane says "Đang chờ người dân trả lời" with the day the reminder goes out and the day the wait ends, and the officer can still send more; the open pane reads the question again every 5 seconds while the tab is in view, so the citizen's reply appears in it, and what the officer is typing stays. Back with the officer (`lam-ro`), the state line reads "Người dân chưa trả lời trong hạn chờ." when the wait ran out, "Người dân đã trả lời." when the newest message is the citizen's, and is absent otherwise. After "Gửi cho người dân" the focus returns to the compose box. When an action finds that the question has moved on elsewhere (the server answers 409), the pane reads the question again and says so in one line, instead of offering "Thử lại". The buttons are "Gửi cho người dân", "Đã rõ, soạn trả lời" and the link-style "Đóng câu hỏi", drawn only while the mark "Hết hạn chờ" is on and asking for a reason that the citizen then reads. **One primary button at a time, by one rule:** "Gửi cho người dân" is the primary when the compose box has text; otherwise "Đã rõ, soạn trả lời" is the primary. This holds in every state of the pane: a question just sent to the clarification stage with no message yet, one waiting for the citizen, and one the citizen has answered. The other button is secondary. "Đã rõ, soạn trả lời" is also allowed while the question still waits (the officer stops waiting and drafts with what is known). The officer never sees the citizen's e-mail address, only the line "Người dân nhận thông báo qua email" when there is one. The drafting screen shows the exchange and the facts read-only and open, above the draft; the approval screen shows them read-only and folded (a `.fold` titled "Trao đổi với người dân"), with no button in it.
- **Suggestion** (`.clarify-suggest`): a `--surface-2` panel in the Clarify pane, radius `--r-sm`, 12px padding, holding one proposed question with its choices and the button "Dùng" (secondary, at least 44px), which pours it into the compose box for the officer to edit. The label says where it came from: "Từ quy tắc" (the next missing fact of the procedure's rules; the wording can be edited, the values of the choices cannot) or "AI gợi ý" (up to two questions, written from the question, the exchange and the retrieved passages, never tied to a fact). A neutral chip carries the label, so the source never rests on colour. The button "AI gợi ý câu hỏi" asks for the AI ones; when the AI is off or fails it says so in one line (`--warn` chip) and the officer writes the question. Nothing in a suggestion reaches the citizen unless the officer taps "Gửi cho người dân".
- **Holder card** (`.track-holder`): the first block of the tracking page, answering "who holds my question?" in one sentence (20px/700, 24px in Chữ lớn), a `--surface` card, border `--line`, radius `--r`, 16px padding, a 4px left bar whose colour follows the state with the label always in words. Seven sentences, one for each state: "Sở đã nhận câu hỏi" (neutral); "Sở đang chờ bạn trả lời" (`--warn` bar); "Chuyên viên Sở đang đọc câu trả lời của bạn" (`--info` bar); "Chuyên viên Sở đang soạn, dự kiến trả lời trước dd/mm" (`--info` bar); "Lãnh đạo Sở đang duyệt" (`--info` bar); "Đã có câu trả lời" (`--ok` bar); "Sở đã đóng câu hỏi" (neutral, with the officer's reason and the button "Gửi câu hỏi mới"). **While the Department waits** the card also holds the question (17px), the choice buttons (at least 44px, 64px in Chữ lớn, one per row on a phone, text wraps) and the box "Hoặc gõ câu trả lời" with its button "Gửi", which is the one primary button of the page; a typed answer never becomes a fact, only a tapped choice can. The help line "Không ghi số căn cước, số giấy tờ hay số điện thoại." sits under the box. A question merged into another shows "Sở đang làm rõ một câu hỏi giống câu của bạn" and no box. The card itself is not a live region: the page has one polite `role="status"` region that says, once each, the Department's new messages and a change of holder. After the citizen answers, the focus moves to the card's sentence, as the box and the choices are gone.
- **Progress** (`.track-progress`): the steps of the question as an ordered list, each with a mark, its name and, once passed, its time: "Đã gửi", "Làm rõ", "Chuyên viên Sở soạn", "Lãnh đạo Sở duyệt", "Đã trả lời". The server returns it. "Làm rõ" exists only when the question has been in that stage (so a question that never was has four steps, as before); the current step is bold and carries the words "đang chờ bạn" or "Sở hỏi dd/mm hh:mm". A mark is a filled or an empty circle with the state also in words (`aria-current="step"` on the current one).
- **Exchange** (`.track-thread`): the whole exchange with the Department, always shown in full, even while the card above asks a question, titled "Trao đổi với Sở (n)". One row per message: the sender ("Sở" or "Bạn"), the time (13px `--ink-3`) and the text (15px; the Department's choices are not repeated here). A new message of the Department is announced by the page's one status region (see Holder card). "Viết thêm cho Sở" (a secondary button) opens a box in place, with "Gửi" and the light button "Thôi" that closes it, while the question still takes messages (not once it is awaiting approval, answered, merged or closed); it is a secondary button because the holder card keeps the one primary of the page while the Department waits, and when it does not, the box's own "Gửi" is the primary of the page. A citizen's note while the question is not waiting does not change its state. A refresh never takes an open box away: when the Department starts waiting, what was written moves to the holder card's box and the focus goes there; when the question stops taking messages, the text stays read-only with the line "Câu hỏi này không còn nhận tin nữa. Điều bạn viết vẫn còn trong ô để bạn chép lại."
- **Notify by e-mail** (`.track-mail`): the box "Nhận email khi Sở trả lời" at the foot of the tracking page, with the field "Email (không bắt buộc)", a secondary button "Lưu", the same sentence as at the ask box ("Sở chỉ dùng địa chỉ này để báo cho bạn về câu hỏi này và xoá nó khi câu hỏi đóng."), and, once an address is saved, a line saying so (never the address itself) with the button "Ngừng nhận email". The page never prints the address. It is drawn only while the question is open. **When the server has no mail set up the box is not drawn, nor any word about e-mail**, here, at the ask box and in Chữ lớn.
- **Recent codes** (`.track-recent`): on `/theo-doi` without a code, under the code box: the title "Câu hỏi gần đây trên máy này" and up to 5 codes (mono, 17px) each with the day it was sent, each a link that opens the question, and the secondary button "Xoá khỏi máy này". Only the code and the day are kept (in `localStorage`, when a question is sent or a code opened), never the text of the question. Empty: the list is not drawn.
- **Ask-officer e-mail box**: in `OfficerAsk` and in the ask box when the question goes to the Department, a field "Email (không bắt buộc)" under the question, with the help line "Sở chỉ dùng địa chỉ này để báo cho bạn về câu hỏi này và xoá nó khi câu hỏi đóng." It never changes the button, which stays "Hỏi cán bộ" (primary in the no-basis card, as before), and an empty box sends nothing extra. Not drawn when the server has no mail set up.
- **As-of banner** (`.asof-banner`): a strip right under the top bar on every citizen page, drawn only when the day being viewed is not today. Text "Đang xem như ngày dd/mm/yyyy", a `.btn-ghost` button "Về hôm nay" that clears the day, background `--info-soft`, text `--info`. The Department area keeps its own `so-bar` row.
- **Action bar** (`.action-bar`): a sticky bar at the bottom holding the main buttons of a screen. Background `--surface`, top border `--line`, 12px padding; it sits above the bottom bar and `env(safe-area-inset-bottom)`, so the primary button is never covered. On a phone it is used for the preparation checklist (it holds the primary button of the Next step) and for the answer in Chữ lớn; at every width it is used for the Department's drafting screen (on a phone it keeps "Lưu và kiểm" and "Trình Lãnh đạo Sở", the other two buttons move into the card, and a short sentence names what still blocks the submission), the approval screen, both tabs of a Xưởng procedure (with the save result as a status line) and the knowledge redrafting screen.
- **Motion** (`.reveal`, `.skeleton`, `.fold`, `.btn`): motion is used in five places only, each with a reason, and only `transform` and `opacity` change. A new answer in the chat appears with a short fade and rise (`--reveal`, `--ease`). A folded group opens smoothly (`--base`, `--ease`). A button gives feedback when pressed (`--fast`, `--ease`; `--ease-spring` for the small press). A loading placeholder has the size of the content it stands for (section 6). The preview ticket of the home page plays its entrance once (see Home page). `prefers-reduced-motion: reduce` turns all of it off.
- **Home page** (`/`): four parts, top to bottom. The hero (the ask box and the preview ticket). The procedures, as cards of one height whatever their name length: name on top, figures and code pinned to the bottom, so a row never looks ragged. "Cách dùng", the three real steps as a timeline of numbered rings on a dashed line (ask, see the basis, make the checklist). "Vì sao tin được", three plain facts as icon rows (every figure is checked against the law, what the assistant is unsure of goes to a Sở officer, a photographed paper is not kept). Section titles are 20px/700. The primary button reads "Hỏi". There is no rotated ticket, no red word in the `h1` and no red lead card. The preview ticket (`.ticket`) plays one entrance when it appears, and the whole ticket is the home page's one strong moment: the card rises (`--reveal`, `--ease-spring`); its rows come in one after another (60ms apart), each ring popping before its tick is drawn from left to right; the rows that still need a check (`--warn`) pulse once; the fee and the deadline sit on a torn-off stub under a dashed line with two notches, in 20px/800 tabular figures, and come in last. Only `transform`, `opacity` and `clip-path` change, the sequence runs once and never loops, and under `prefers-reduced-motion: reduce` the ticket simply appears finished.
- **Department answer on `/theo-doi`**: shown with the shared citation chip and folded groups, not with `.answer-card`. It sits under the holder card and the progress list, above the exchange. The page, top to bottom: the code line (the code, "Sao chép mã" and the light button "Xem mã khác", which goes back to the code box) with the question, the holder card, the progress, the answer when there is one, the exchange, the e-mail box; each block is drawn once and in that order. Chữ lớn puts the same blocks on screens of their own (see Tracking in Chữ lớn).
- **Word diff** (`.word-diff`): the submitted answer against the AI draft, word by word, in the 15px text of a card. An added word is `<ins>` on `--ok-soft` with `--ok` text and an underline; a removed word is `<del>` on `--accent-soft` with `--accent-ink` text and a line through; unchanged words have no mark. The marks never rely on colour alone (underline, line through, and the screen reader reads "thêm" and "bỏ" before each change). A line above names the two sides, "Nháp AI" and "bản trình".
- **Help line** (`.help-line`): one short sentence of guidance next to an input, 13px `--ink-3` (17px in Chữ lớn), tied to the input with `aria-describedby`; no icon, no box.
- **Sheet fact** (`.check-facts`): one fact of the preparation checklist (fee, deadline, place, validity). Label 13px `--ink-3`; the fee and the deadline show a short figure in 20px/700 tabular ("1 ngày làm việc", at most 40 characters). A longer legal note, such as the deadline note or the fee exemption, goes under the figure in 13px `--ink-3`, never in the large figure. In Chữ lớn the note uses the help-line size (17px).
- **Papers added but not asked for** (`.check-extra`): on the preparation checklist, a paper the citizen confirmed that no row of the procedure takes (no rule asks for it yet) is never dropped. It sits under the paper rows in a `--surface-2` panel, radius `--r-sm`, titled "Giấy bạn đã thêm" (17px/700), one line explaining that the checklist does not count it yet, then each paper's name (15px/600) and source ("Đọc từ ảnh 1", 13px `--ink-3`). A paper of no listed type is named by the title this tab kept when it was confirmed; the server stores only its type, so the same sheet opened on another device reads "Giấy tờ khác". In Chữ lớn it is on the summary screen, text 20px.
- **Sheet note** (`.check-notes`): the procedure's notes (for example "Hai bên cùng có mặt khi đăng ký. Không được uỷ quyền."), placed right under the title of the checklist, before the Next step. Label "Lưu ý" (13px/600 `--ink-3`), then one note per line in 15px `--ink`, on `--surface-2`, radius `--r-sm`, 12px padding. No icon, no colour tone: a note is context, not a warning. Not drawn when the procedure has no note.
- **Next step** (`.check-next`): the one thing the citizen does next, a `--surface` card, border `--line`, radius `--r`, 16px padding, right under the notes. Label "Việc tiếp theo" (13px/600 `--ink-3`), one sentence (17px/700, for example "Chuẩn bị: Căn cước của hai bên nam, nữ"), one primary button, at most one other secondary button, and "Nộp trên Cổng Dịch vụ công". The button follows the first step that applies:

  | Step | When | Primary button | Other secondary |
  |---|---|---|---|
  | 1 | A warning is not yet seen | "Chụp lại giấy tờ" | "Tôi đã xem lại" |
  | 2 | A required paper is missing | "Chụp giấy tờ", or "Tôi có sẵn" when that paper cannot be photographed | none |
  | 3 | The declaration form is not downloaded | "Tải tờ khai" or "Tải tờ khai điền sẵn" | none |
  | 4 | Everything is in hand | "Nộp trên Cổng Dịch vụ công" | none |

  Under step 1 the card also shows the first warning and the sentence "Hãy so lại trên giấy thật. Máy đọc sai thì chụp lại; giấy ghi khác nhau thật thì hỏi cán bộ." "Nộp trên Cổng Dịch vụ công" is always on the card: a secondary button (a link styled as `.btn`) beside the primary button at steps 1 to 3, and the primary button at step 4 (at step 1 the other secondary button is "Tôi đã xem lại"); a procedure with no portal link has, at step 4, the sentence and the line "Hãy tra cứu thủ tục này trên Cổng Dịch vụ công" and no primary. On a phone the primary button sits in the action bar. A procedure with no required paper starts at step 4.
- **Sheet warning** (`.check-issues`): the warnings the server found in the confirmed papers ("Họ tên ghi khác nhau giữa Căn cước và Giấy khai sinh", "Tờ khai còn trống ô: Ngày sinh bên nữ"), under the Next step. Title "Cần xem lại" (15px/600) with a warning icon, one row per warning in 14px `--ink` on `--warn-soft`, radius `--r-sm`, a 3px `--warn` left border; text and icon always, never colour alone. A warning the citizen has marked "Tôi đã xem lại" turns neutral (`--surface-2`, border `--line`, left border `--line-2`), keeps its text and no longer blocks the Next step. A new warning needs a new look. No warning, no block; the block never says the papers are complete.
- **Paper row** (`.check-item`): one paper of the checklist. A status mark and chip: "Đã có" (`--ok`, with its source: "Đọc từ ảnh 1", "Tải từ phiếu này" or "Bạn tự đánh dấu"), "Chưa có" (neutral) or "Có thể cần" (`--info`, with its condition once). The short name (15px/600) comes first; the verbatim rule and its legal basis are in a folded group "Xem quy định" (a `.fold`, closed on screen, open in print). At most two secondary buttons on a row: "Chụp" (or "Tải tờ khai" for the declaration form) and "Tôi có sẵn" (or "Bỏ đánh dấu" on a paper the citizen ticked by hand). A row that is "Đã có" from a photo has neither "Tôi có sẵn" nor "Bỏ đánh dấu". Buttons are at least 44px high.
- **Keep the sheet** (`.check-keep`): the last block of the checklist, under the fee and place. The QR code, the code (mono, 17px/700, for example "PCB-YMSH-JQ"), the line "Giữ đến dd/mm/yyyy" (the expiry date the server returns) and the sentence "Quét mã hoặc nhập mã ở trang Phiếu để mở lại trên máy khác." Two secondary buttons: "Gửi vào email" and "In phiếu". "Gửi vào email" opens an address box in place (label "Địa chỉ email", help line "Địa chỉ chỉ dùng để gửi thư này, VNeGov không lưu lại.", a "Gửi" button); the result is a status line ("Đã gửi tới <địa chỉ>. Chưa thấy thư thì xem hộp thư rác.") or, on failure, an error with the server's own sentence, which says what happened and what to do (reopening the box clears it). When the server has no mail set up, the button, the box and every word about email are hidden, and "In phiếu" and the code remain.
- **Checklist print**: "In phiếu" prints the page as it is, without the buttons, the action bar and the address box. Every "Xem quy định" group is open; the notes, the warnings, the QR code, the code and the expiry date stay. The sheet still carries the line "Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp".
- **Rule block** (`.rule-block`): one business rule made of a condition, a result, a basis (citation chip) and a status (draft, awaiting approval, in use). Background `--surface-2`, radius `--r`, no shadow.
- **Rule block content.** On the approval screen a rule reads "Khi" (the condition in words), "Thì" (the result), "Căn cứ" (the citation chip and its quote) and "Trạng thái". In the Xưởng rules tab the "NẾU" and "THÌ" pills are neutral, not red.
- **Notice banner** (`.so-banner`): a one-line notice with a 3px left bar; `--warn` by default, `--ok` with a tick icon (`data-tone="ok"`) for a success such as "Đã duyệt và phát hành".
- **Xưởng (`/thiet-ke`)**: a deadline is typed as a number and a unit ("ngày làm việc", "giờ làm việc", "tuần làm việc"), stored as the same ISO value; a field's code is built from its label and kept under "Nâng cao". For the Lãnh đạo Sở the form is a disabled fieldset that stays readable, with one line saying the role reads only, and no add, delete or submit control.
- **KPI** (`.kpi`): label 13px `--ink-3`, number 34px/800 tabular, a change-versus-previous-period line 13px with an arrow and text (up, down). A KPI card can be a link; then the focus ring surrounds the whole card.
- **Card** (`.card`): `--surface`, border `--line`, radius `--r`, 16px padding; the `--shadow` shadow is only for floating layers (menus, dialogs, drawers).

### Papers in the chat

A citizen sends photos of papers straight into Hỏi đáp, with or without a message (`docs/design/2026-11-16-chat-anh-giay-to-design.md`, sections 6.4 to 6.6). `/doc-giay` is no longer a screen: it redirects to `/hoi-dap?dinh-kem=1` and keeps `thu-tuc` and `chup`. Every "Tải giấy tờ" and "Chụp" leads to the chat: `?dinh-kem=1`, plus `&chup=1` for the camera and `&thu-tuc=` when a procedure is known. There is no separate reading screen and no procedure picker: the reply names the procedure, so nothing asks "Giấy này dùng cho thủ tục nào?".

- **Ask input with attachments** (`.composer-files`): on `/hoi-dap` "Tải giấy tờ" opens the file picker (several files) and "Chụp" opens the camera, both in place; on the home page they stay links to the chat. The chosen files sit above the text box as 64px thumbnails (radius `--r-sm`, border `--line`; a PDF shows a file icon and its name in 12px), each with a remove button labelled "Bỏ <tên tệp>": a 24px round mark at the corner with a 44px tap area. A turn takes at most `paperMaxFiles` files (`GET /public/assistant`); a file turned away for its type, its size or the limit gets one line under the thumbnails with its name and the reason (13px `--accent-ink`, `role="alert"`). "Hỏi" sends with files and no text. While files are attached the privacy line sits under the help line (`.paper-note`): "Ảnh chỉ dùng trong phiên này, tự xoá khi bạn rời trang, không lưu vào hệ thống." only when `GET /public/assistant` says `paperCloud: false`; when it says `true`, or cannot be read, "Ảnh được gửi tới dịch vụ AI để đọc và không được lưu lại.", so the line never promises more than is sure. It shows once the server has answered (or failed), and never names the model. `?dinh-kem=1` focuses "Tải giấy tờ"; `?chup=1` opens the camera at once and, when the browser refuses a picker without a tap, focuses "Chụp". Both are dropped from the address once used.
- **Photo bubble**: the citizen's bubble (`.msg.me`) shows the thumbnails in a row above the message; a turn without a message is the thumbnails alone. The thumbnails are object URLs, freed when the person leaves the page. A photo turn is never written to the saved chat, so the values read stay in the page's memory and a reload drops them.
- **Paper card** (`.paper-card`): one card per file in the assistant's reply, `--surface`, border `--line`, radius `--r`, 16px padding. While its file is read: the source ("Ảnh 1", 13px `--ink-3`), "Đang đọc ảnh…" and a skeleton the height of a card, with `aria-busy`. A paper: its name (17px/700) and source, the photo with its numbered red frames (`.paper-view`), the field list, then "Xác nhận, thêm vào phiếu" as a **secondary** button; from 1024px the photo and the fields sit side by side. A paper of no listed type (`giay-to-khac`, on the `anthropic` path only) takes the title printed on it as its name and the labels printed on it as field labels, never "Giấy tờ khác" when a title was read. Confirming stores the paper for the checklist, the declaration form, the follow-up questions and the checks of later photo turns (a paper of a later turn is checked against it), and the button gives way to an `--ok` chip "Đã thêm vào phiếu"; the card stays in the chat and the page does not move. A value corrected after confirming is stored again at once and the chip stays. Not a paper, or a paper that cannot be read: the server's sentence and "Chụp lại", which opens the camera; no field is shown. A file that failed (too large, wrong type, the line dropped): its Vietnamese reason in the error style (`--accent-soft`, `--accent-ink`, `role="alert"`) with the line that the file is still on the device, the `--warn` chip "Dịch vụ đọc ảnh đang tắt" when the reader is off, "Thử lại" when trying again can help (the reader was off or the line dropped; it sends that file again as a new turn), and "Chọn tệp khác"; the other files are read anyway. When the reader is off the card also offers the way that still works (section 6, Service off): the line "Bạn vẫn hỏi được bằng chữ: gõ tên giấy và điều cần biết vào ô hỏi, không ghi số giấy tờ." and "Gõ câu hỏi", which moves the focus to the question box. "Thử lại" is used once: the card it was on gives it up, and it is shut while a turn runs.
- **Field states** (`.field-state`): a field matched to a line of the photo has the `--ok` chip "Đã kiểm" and its frame on the photo. A field only the AI read has the `--warn` chip "AI đọc, hãy kiểm tra lại", no frame, and a lit row (`--warn-soft` background, `--warn` border), so the citizen looks at it before confirming. A corrected field shows the `--info` chip "Đã sửa" instead. The chips always carry their text.
- **Paper reply card** (`.paper-reply`): after the paper cards, built like the answer card: the place pills ("Phường Bến Nghé (Quận 1) nay thuộc **Phường Sài Gòn**"), the lead in 17px, the warnings, the actions row, then the suggestion chips. The lead names no fee, deadline or article of law (the server removes one that does), so the card has no citation chips and no basis. A tapped suggestion, like any later question, is asked as a new question that carries the **confirmed** papers only (types and fields, never the photo); a paper not confirmed counts only for the reply of its own turn.
- **Paper warnings** (`.paper-issues`): the title "Cần xem lại" (15px/600, a warning icon in `--warn`) and one row per warning the server found, 14px `--ink` text on `--warn-soft`, radius `--r-sm`, a 3px `--warn` left border. A warning on a field the AI read ends with the server's "cần kiểm lại ảnh". No warning, no block; the card never says the papers are complete.
- **Paper reply actions**: "Lập phiếu chuẩn bị" when the reply names a procedure, and "Tải giấy tờ", a secondary button that opens the file picker again. As for the answer card, only the newest reply of the chat (answer or paper reply) has "Lập phiếu chuẩn bị" as its primary button; a paper turn has no other primary. When no photo of the turn was a paper there is no reply card, only the paper cards. When the reply fails, an error notice "Chưa trả lời được lúc này" with the reason, the line "Các giấy đã đọc vẫn còn ở trên." and "Thử lại", which asks again without reading the photos again.
- **In Chữ lớn**: arriving with `?dinh-kem=1` or `?chup=1` opens the asking screen "Bác cần làm giấy tờ gì?", even after an earlier answer. "Chụp giấy tờ" on that screen opens the camera at once, with the privacy line under the links, and the photo is sent as soon as it is taken, with the text of the box as its message. The screen "Giấy bác vừa gửi" shows the paper cards, each reading in turn, and the reply card in one column at 20px with 64px controls; "Hỏi tiếp" goes back to asking, and it is the primary button when the reply has no "Lập phiếu chuẩn bị". While a turn runs, "Chụp lại" and "Chọn tệp khác" are shut, since a new photo would be sent at once.

## 6. States

- **Loading**: a placeholder the same size as the real content (`.skeleton`, background `--line`, slow pulse; off under `prefers-reduced-motion`). Never a lone spinner for a page. A loading region has `aria-busy="true"`.
- **Empty**: one sentence saying why it is empty and what to do next ("Chưa có câu hỏi nào. Hỏi câu đầu tiên." meaning "There are no questions yet. Ask the first one."), with one button. No illustration.
- **Error**: `role="alert"`, background `--accent-soft`, text `--accent-ink`; says what broke, whether the user's data is still there, and a "Thử lại" ("Try again") button. Never show a raw error code.
- **Service off** (model, OCR or voice off): the feature itself gives way to an alternative that works immediately (manual entry, reading the source); the explanation line uses a `--warn` chip. The whole page is never blank because of a secondary service being off. Mail off (no SMTP set up) is the one exception that says nothing: every box and word about e-mail is hidden (ask box, tracking page, checklist), because the citizen has nothing to do about it. AI off in the Clarify pane: "AI gợi ý câu hỏi" says so in one line and the officer writes the question.
- **Not signed in or missing a role** in the Department area: one block in the middle of the page with a title ("Cần đăng nhập", meaning "Sign-in required", or "Chưa có quyền mở trang này", meaning "No permission to open this page"), one sentence saying whom the page is for, and a button or link back to the home page.

## 7. Accessibility

- Minimum text contrast **AA 4.5:1** (large text 3:1; borders and control icons 3:1). `--ink-400` is for borders only, never text.
- Minimum tap target **44px** in both directions; in **Chữ lớn** (Large text) mode it is **64px** high.
- **Focus ring**: `outline: 2px solid var(--ring); outline-offset: 2px` on every tappable element; never `outline: none` without a replacement. The sticky bar covers the top of the page, so `scroll-padding-top` equals the bar height plus 8px.
- **Read-aloud**: answers and steps have a read-aloud button; the sentence being read is highlighted with `--info-soft`. Read-aloud never starts by itself, unless Chữ lớn mode turns on the auto-read option.
- Status always comes with text or an icon next to the colour. Dynamic announcements use `role="status"` (polite) or `role="alert"` (errors).
- `prefers-reduced-motion: reduce` turns off decorative motion and pulsing; information never depends on motion.
- Keyboard navigation reaches every function; Tab order follows reading order. Dialogs keep focus inside and return focus to the opening button when closed.
- The "Chữ lớn" (Large text) button is in the public top bar; the choice is remembered on the device, `?chu-lon=1` turns it on, `?chu-lon=0` turns it off (the old name `?cao-tuoi=` is still accepted). In this mode the top bar, bottom bar, the Chữ lớn button and the "Cán bộ Sở" ("Department officer") button are also 64px high; one task per screen, a 132px microphone in the centre. `/nguon`, `/do-thi` and `/id/*` also follow the mode, but only in size: running text 20px and buttons 64px, with the toggle available; they are not split into one screen per task.
- **The checklist in Chữ lớn** (`/phieu`): one task per screen, running text 20px, labels and notes 17px, controls 64px high, one primary button at most. The first screen is the Next step: its sentence as the title, the first warning and the sentence "Hãy so lại trên giấy thật…" under it when a warning waits (no separate list of warnings), the notes ("Lưu ý"), and the step's own button as the primary (in the action bar on a phone), with "Tôi đã xem lại" at the warning step and "Nộp trên Cổng Dịch vụ công" as a secondary button until the last step; "Tiếp" takes the primary place only when the step has no button. Each paper then has its own screen with its short name, the verbatim rule in small text under it, its state and source, and "Tôi có sẵn" (or "Bỏ đánh dấu" on a paper the citizen ticked by hand), plus "Tải tờ khai" on the declaration form; there is no "Chụp" button on a paper screen; the camera is reached from the Next step (when it is "Chụp giấy tờ" or "Chụp lại giấy tờ") and from "Chụp thêm giấy tờ" on the last screen. The last screen holds the summary (it reads itself aloud), the fee, the deadline, the place, the code with "giữ đến dd/mm/yyyy", the notes, the papers added but not asked for, the portal as the primary button, "Chụp thêm giấy tờ", and "Gửi phiếu vào email" (an address box in place; hidden with every word about email when the server has no mail set up). There is no "In phiếu" in Chữ lớn: the screens hold one task each and are not made for paper, so printing is left to the normal sheet. The summary sentence the server signs carries the Next step, so what is read aloud and what is shown agree.
- **Asking in Chữ lớn** (`/hoi-dap`): the same cards as the normal mode, each on its own screen under a 34px title, with one row of buttons under it and one primary button at most: a question asked back has none, its answer buttons are the task. Running text is 20px, the question asked back 24px, and labels, counts, figures' labels, excerpts and the note label 17px. Every control is at least 64px high: answer and suggestion buttons (one per row, full width), citation chips, the summary rows of the folded groups, the links in an excerpt or the basis, the typed box and its send button.
  - "Bác cần làm giấy tờ gì?": the microphone, the box "Hoặc gõ câu hỏi của bác" and the links "Chụp giấy tờ", "Lập phiếu chuẩn bị", "Gọi cán bộ hỗ trợ"; "Hỏi" is the primary.
  - "Bác chọn giúp" (the rule, AI, district and ward questions; "Bác trả lời giúp" for the old ward's name, which has no buttons): the question with its read-aloud buttons, one button per answer, then the box "Hoặc gõ câu trả lời" and its send button; the AI question also offers "Hỏi cán bộ". "Hỏi lại" goes back.
  - "Câu trả lời": the answer card on one screen, not split into one screen per block: the answer and its chips, the facts line with one figure per row and no middle dot, the folded groups (closed), then "Lập phiếu chuẩn bị" as the primary, the read-aloud buttons and "Hỏi cán bộ"; "Hỏi tiếp" is the secondary under the card. An answer without a procedure has no "Lập phiếu chuẩn bị", so "Hỏi tiếp" is its primary.
  - "Chào bác" (a hello) and "Tìm phường mới" (the "không nhớ" reply): the greeting card with its suggestion chips and the link "Xem bản đồ phường mới"; "Hỏi câu khác" is the primary. A tapped suggestion is asked at once.
  - "Hỏi cán bộ giúp bác" (no basis): the no-basis card with its labelled note, its suggestion chips and "Hỏi cán bộ" as the primary; "Hỏi lại" goes back.

- **Tracking in Chữ lớn** (`/theo-doi`, `LargeTrack`): the same content, one task per screen, running text 20px, labels 17px, controls 64px high, one primary button at most. Every sentence names the citizen "bác". Screens, in this order: the code box (with "Câu hỏi gần đây trên máy này", each code a 64px button); the holder card alone, with its sentence as the 34px title, and while the Department waits its question (24px, with read-aloud buttons; a new question of the Department is read aloud once by itself, as the answer is), one 64px button per choice, the box "Hoặc gõ câu trả lời" and "Gửi" as the primary, and the way on to the progress as a secondary button; the progress, with the e-mail box under it (hidden when the server has no mail set up); the exchange, with "Viết thêm cho Sở" as a secondary button; and last, once the question is answered or closed, the end screen with the answer, or the reason it was closed and "Gửi câu hỏi mới" (an answered or closed question has no holder screen). "Quay lại" steps back one screen, and on the first screen "Xem mã khác" goes back to the code box. The Clarify pane of the Department has no Chữ lớn form, as the rest of that area.

## 8. Checklist before done

Every interface change runs this checklist before it is reported done:

1. Uses only the tokens of section 3; no colour, radius or shadow written directly; the page stays in the light theme when the device is set to dark.
2. Uses only the type sizes of the section 2 scale; Vietnamese text does not lose diacritics at the 1.2 line height.
3. Check at 360px, 768px and 1280px: no horizontal scroll, no clipped text, the primary button is visible without scrolling.
4. Every tappable element is at least 44px high (64px in Chữ lớn) and has a clearly visible focus ring.
5. Text and background pairs meet AA; states do not differ by colour alone.
6. All four states of section 6 exist: loading, empty, error, service off.
7. The page can be traversed by keyboard; the screen reader reads the right labels in the right order.
8. Legal numbers have citation chips; photos uploaded by citizens are written nowhere.
9. Interface strings are in Vietnamese, with no em-dash and no emoji; icons come only from `@phosphor-icons/react`.
10. `prefers-reduced-motion` turns motion off; no information lives only in animation.
11. Walk the journey of section C that this screen belongs to, as the matching persona of section A: the pain point of that step is still eased, and no new step or question was added.
12. The change does not contradict any principle in section E; if it does, fix Part I or Part II before fixing the code.
13. On a screen where someone waits for someone else (the tracking page, the Clarify pane), one sentence says who holds the question now, and at most one primary button exists at any moment; a screen where the Department holds the question has none until the citizen opens a box. Nothing about e-mail is drawn when the server has no mail set up, and no screen of the Department shows an address.
