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
# DESIGN.md

The VNeGov interface standard. All UI code follows this file. To change the standard, update this file first, then the code.

## 1. Scope

This file covers every screen in `app/web`. The Keycloak sign-in theme follows section 10 but lives outside `app/web`.

Read sections 3 and 6 before writing a component, section 10 before building a screen, and run section 13 before finishing. All UI code and assets are the team's own or open-licensed; never copy CSS, logos, mascots, illustrations or content from other products.

## 2. Principles

- **Tactile.** Cards and buttons look like objects you can press: thick borders, a heavier bottom edge, a real press-down.
- **Bright and warm.** White pages, charcoal text, a confident red, tinted panels that group content.
- **One red action per area.** Red marks the most important thing to do next. Everything else stays quiet.
- **Progress is always visible.** A person always sees where a case stands, what is missing and when it is due.
- **The seal is the signature.** A round stamped seal is the one memorable element: it marks groups, and it lands when a document is signed (sections 6 and 7).
- **Legibility beats decoration.** Users include older people, audiences on phones and bright projection rooms.

## 3. Tokens

Declare tokens in `app/web/app/globals.css`. UI code uses only these variables, never literal colors or radii.

```css
:root {
  /* Brand */
  --brand-50: #fdf2f2;  --brand-100: #fde8e8; --brand-200: #fcd2d2;
  --brand-300: #fba3a3; --brand-400: #f76e6e; --brand-500: #c81e1e;
  --brand-600: #b81414; --brand-700: #9b1111; --brand-800: #7f1010;
  --brand-900: #630e0e;

  /* Text and borders */
  --ink-50: #f9fafb;  --ink-100: #f3f4f6; --ink-200: #e5e7eb; --ink-300: #d1d5db;
  --ink-400: #9ca3af; /* borders and icons only, never text */
  --ink-500: #6b7280; --ink-600: #4b5563; --ink-700: #374151;
  --ink-800: #1f2937; --ink-900: #111827;

  /* Secondary backgrounds */
  --cream-50: #fafaf9; --cream-100: #f5f5f4; --cream-200: #e7e5e4; --cream-300: #d6d3d1;

  /* Status */
  --success-50: #ecfdf5;  --success-100: #d1fae5; --success-200: #a7f3d0;
  --success-300: #6ee7b7; --success-400: #34d399; --success-500: #10b981;
  --success-600: #059669; --success-700: #047857; --success-800: #065f46;
  --warning-50: #fffaf0;  --warning-100: #fff2db; --warning-200: #fde68a;
  --warning-300: #fcd34d; --warning-400: #fbbf24; --warning-500: #f59e0b;
  --warning-600: #d97706; --warning-700: #b45309; --warning-800: #92400e;
  --info-50: #f5f6ff;     --info-100: #eaebff;    --info-700: #4f46e5;

  /* Gradients */
  --gradient-hero: linear-gradient(135deg, var(--brand-50), var(--cream-50));
  --gradient-panel: linear-gradient(135deg, var(--cream-50), #fff 50%);
  --gradient-brand: linear-gradient(135deg, var(--brand-400), var(--brand-600));
  --gradient-success: linear-gradient(180deg, var(--success-400), var(--success-500));
  --gradient-warning: linear-gradient(135deg, var(--warning-300), var(--warning-500));
  --gradient-top: linear-gradient(180deg, var(--warning-100), #fff);

  /* 3D character */
  --character-skin: #eec3a1; /* warm neutral skin of the 3D character only */

  /* Roles */
  --background: #fff;
  --foreground: var(--ink-800);
  --card: #fff;
  --muted: var(--cream-50);
  --muted-foreground: var(--ink-600);
  --border: var(--ink-200);
  --primary: var(--brand-500);
  --primary-foreground: #fff;
  --ring: var(--brand-500);

  /* Shape */
  --radius-sm: 0.75rem;    /* 12px: small tiles, thumbnails */
  --radius-card: 1.25rem;  /* 20px: cards, inputs, medium buttons, nav items */
  --radius-hero: 1.5rem;   /* 24px: heroes, panels, large buttons */
  --radius-pill: 9999px;   /* search, chips, tabs on phones */
  --space: 0.25rem;        /* all spacing is a multiple of 4px */

  /* Elevation */
  --press-brand: 0 4px 0 0 var(--brand-700);
  --press-success: 0 4px 0 0 var(--success-800);
  --press-ink: 0 3px 0 0 var(--ink-300);
  --press-down: 0 1px 0 0;
  --lift: 0 12px 28px -12px rgb(0 0 0 / 18%);
  --blur: blur(8px);

  /* Motion */
  --ease: cubic-bezier(.4, 0, .2, 1);
  --ease-spring: cubic-bezier(.34, 1.56, .64, 1);
  --fast: 100ms;
  --base: 150ms;
  --reveal: 450ms;

  /* Fonts */
  --font-body: "Be Vietnam Pro", ui-sans-serif, system-ui, sans-serif;
  --font-heading: "Plus Jakarta Sans", "Be Vietnam Pro", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
}
```

## 4. Typography

| Role | Font | Size | Weight | Notes |
|---|---|---|---|---|
| Hero title | Heading | 30–36px | 800 | Line height 1.2, spacing -0.004em |
| Section title | Heading | 24–30px | 700 | |
| Card title | Heading | 16–18px | 700 | |
| Body | Body | 16px | 400 | Line height 1.5, at most 70 characters per line |
| Secondary | Body | 14px | 400 | `--muted-foreground` |
| Caption | Body | 12px | 500 | At least `--ink-500` |
| Navigation item | Body | 12–13px | 700 | |
| Group label | Body | 10–11px | 800 | Uppercase, spacing 0.05em, at most 2 words |
| Chip | Body | 12px | 800 | Uppercase, spacing 0.025em |
| Button | Body | 13–16px | 800 | Uppercase, spacing 0.025em |
| Figure | Heading | `clamp(1.25rem, 8.5cqi, 1.875rem)` | 800 | `tabular-nums`, sized by its container |
| Codes | Mono | 14px | 400 | Procedure codes, case numbers |

A hero title may run over two lines and color the second line `--brand-500`. Only heroes do this.

Tabular data uses `font-variant-numeric: tabular-nums` so figures line up.

## 5. Layout

- **Notice strip:** top of the page, 33px, `--cream-100`, 13px at weight 600, `--ink-700`, 1px `--ink-200` bottom border. It carries the test data notice and the "Xem như ngày" date control (see View-as-of-date); the as-of banner sits directly under it and is in the normal flow, not sticky.
- **Header:** sticky, 64px high (80px from 640px), white at 90% opacity with `--blur`, 2px `--brand-100` bottom border. Logo and instance on the left; search pill, account and one red button on the right.
- **Sidebar:** 256px wide from 1024px, `--ink-100` right border, 16px 12px padding. Items sit under group labels and expand into a tree. Below 1024px it becomes a slide-in menu opened from the header.
- **Dashboard grid:** a fluid main column and a 340px right rail of widgets, 24px apart. Below 1024px the rail drops under the main column.
- **Reading width:** long text and FAQs stay within 768px. Detail pages add a 240px contents rail from 1280px.
- **Spacing:** 24px between cards, 16–20px inside a card, 40–64px between page sections.
- **Container queries:** cards size their own content with `container-type: inline-size`, so a card behaves the same in the main column and the rail.

Phones (390px): the header keeps the menu button, logo and two actions. Heroes stack and lose their image. Tile rows scroll sideways with snap points. Tables become cards. No horizontal page overflow.

## 6. Components

Components live in `app/web/components/` and are reused, not restyled per screen.

### Cards

| Name | Border | Radius | Hover | Use |
|---|---|---|---|---|
| `.card` | `--ink-200`, 2px sides and top, 5px bottom | `--radius-card` | Links: rise 3px with `--lift` | Main content blocks |
| `.card-soft` | 2px `--ink-100` | `--radius-hero` | Rise 2px, border `--brand-200` | List rows, cases, lessons, queue items |
| `.card-choice` | 2px `--ink-200`; selected 2px `--brand-500` on `--brand-50` | `--radius-card` | Border `--brand-300` | Radio-style option with a radio dot |
| `.card-top` | 2px `--warning-300` on `--gradient-top` | `--radius-hero` | None | Top three in a ranking |

Press on a linked card returns it to rest. Card transitions run 120ms on `transform`, `box-shadow` and `border-color`.

### Stat block

A `--cream-50` panel with a 1px `--cream-200` ring and `--radius-hero`, split into a two-column grid by 1px `--cream-200` rules. Each cell has a Figure and a caption. Use it for counts on dashboards and catalogues.

### Buttons

| Type | Background | Edge | Text |
|---|---|---|---|
| Primary | `--brand-500`, hover `--brand-600` | `--press-brand` | White |
| Secondary | White, hover `--cream-100` | 2px `--ink-200` border, `--press-ink` | `--ink-700` |
| Success | `--success-700`, hover `--success-800` | `--press-success` | White |
| Danger | White | 2px `--brand-200` border | `--brand-600` |
| Ghost | None, hover `--cream-100` | None | `--ink-700` |

Heights are 36, 40, 44 and 48px. Radius is `--radius-card`, or `--radius-hero` from 44px. Padding is 0 28px on 48px buttons. On press: `translateY(3px)`, shadow becomes `--press-down` in the edge color, in `--fast`. Disabled: opacity 0.5. Icons sit before the label at 16–20px.

### Inputs

44px high, 2px `--ink-200` border, `--radius-card`, white on forms. The search box is a `--cream-100` pill. Focus turns the border `--brand-500` and adds a 3px `--brand-100` ring. Labels are 14px at weight 700 in `--ink-700`. Errors sit directly below the field and say how to fix the problem.

### Navigation

- **Nav item:** 32px high, 8px 12px padding, `--radius-card`, 12px at weight 700, `--ink-600`. Hover `--cream-100`. Active: `--brand-50` background, `--brand-600` text, a small dot on child items.
- **Group label:** see section 4, in `--ink-500`.
- **Tabs:** full-width row on a 1px `--border` line, weight 800. Active text is `--brand-600` with a 2px `--brand-500` bar that slides between tabs.
- **Pill tabs:** a scrolling row of `.card-choice` pills for groups and levels. The selected one carries a small check badge at its top right.
- **Breadcrumb:** 12px, `--muted-foreground`, current page in `--ink-800`.

### Chips and tiles

- **Chip:** pill, 4px 12px padding, tinted background, 2px ring one step darker, matching text. Brand: `--brand-50`, `--brand-200`, `--brand-600`. Success: `--success-50`, `--success-300`, `--success-700`.
- **Kho package chips:** a `.kho-chip` row under each package, each chip with a glyph and words: the signature, the revocation state, the review state and the state of the references. The references show "✓ Căn cứ còn hiệu lực" only when no reference is replaced and none belongs to a law whose last day has passed (Vietnam time). Otherwise they show "✕ Có căn cứ đã thay thế" when a reference is replaced and, beside it, "✕ Có căn cứ hết hiệu lực" (brand tone, like the first) when a reference belongs to a law whose last day has passed; the green chip never sits beside either. In addition, "! Có căn cứ chưa có hiệu lực" (warning tone) shows when a reference belongs to a law that takes effect after today. "Today" in these chips is the day chosen with "Xem như ngày" when one is set. Those chips are warnings only: the package stays installable, and the pending chip does not change the others. A chip is not a control, so it has no touch target; it wraps inside the row at 390px.
- **Icon tile:** round, 36–40px, tinted background (`--brand-50`, `--success-50`, `--warning-50`, `--info-50`), icon in the same hue.
- **Icons:** one set only, thin stroke, 16–20px. No emoji.

### Seal

The signature element: a 56px disc with a raised face, an inner ring and a heavy bottom edge, holding one letter, figure or icon. Fill it with `--gradient-brand`, `--gradient-success` or `--gradient-warning`, or `--ink-800`.

- White text on brand, success and ink fills. `--ink-900` text on the warning fill.
- Use it for procedure groups, process steps and the verified result on the verification page.
- It is never a copy of a real agency seal. No emblems, no agency names, no wording that passes for an official stamp.

### Progress

- **Ring:** 76px, 6px stroke, `--brand-100` track, `--brand-500` value, percentage in the center, a caption below. Pair it with a list of counts and one red button.
- **Bar:** 6px, pill, `--ink-100` track, `--brand-500` or status color value.
- **Checklist:** icon, label and `0/2` count on each row. Use it for missing documents and steps.
- **Path:** numbered seals joined by a curved line, for the steps of a procedure. On phones it becomes a vertical list.
  - **Case path** (`.step-path`, an ordered list inside "My cases"): one item per step, `.step-path__item[data-state]` with a 36px numbered seal (`.step-path__seal`) and a state in words (`.step-path__state`) next to an icon, so colour is never the only signal. `done`: "Đã xong", ✓, `--ink-500`. `now`: "Đang ở đây", ●, seal filled `--brand-500` with white number, `aria-current="step"`. `todo`: "Chưa tới", ○, `--ink-500`. `stop`: "Không được duyệt", ✕, `--warning-800` on `--warning-50`. A vertical list on phones and in older-user mode (rows at least 56px high, 20px text there); a row joined by the curved line from 768px in the normal layout.
  - **Deadline line** (`.deadline-line[data-state]`): one sentence above the path, such as "Dự kiến xong trước 15:00 ngày 12/11. Còn 5 giờ làm việc". `sap-het` uses `--warning-800` and adds "Sắp tới hạn"; `qua-han` uses `--brand-500` and says "Đã quá hạn, cán bộ đang xử lý"; each has its words. A case that waits for the citizen shows no deadline, only that the waiting time does not count.
- **Deadline clock:** a Figure with a status chip, readable from a distance.

### Other patterns

- **Hero:** `--radius-hero`, `--gradient-hero`, 36px padding, a title, one sentence, one primary button. The right side holds an illustration, map or live preview that fades into the background.
- **Page banner:** a compact hero with a chip, title and sentence on `--gradient-panel`, next to a progress widget and its red button.
- **Widget:** a `.card` in the right rail with an icon tile, a title, content and an optional text link in `--brand-600`.
- **Accordion:** `.card` rows, weight 700 question, a chevron that rotates 180°, one open at a time.
- **Table:** in a `.card`, 1px `--border` rows, sticky header, right-aligned figures.
- **Dialog:** centered, `--radius-hero`, on a dark overlay with `--blur`, entering with the reveal in section 7.
- **Toast:** bottom right, `.card`, icon and one sentence.
- **Marquee:** a notice longer than the strip may scroll at 40px per second, pausing on hover and focus.

### Support bar

The way to a person. Citizen pages (asking, procedures, my cases) carry it; staff and designer pages do not.

- **Bar:** fixed to the bottom edge, white, 2px `--ink-200` top border, 12px 16px padding. It holds one **Secondary** button, 44px high, a phone icon before the label "Gọi cán bộ hỗ trợ". It is never red: the page's own action keeps the one red button. The page reserves the bar's height at its bottom so nothing hides behind it.
- **Open request:** while a request is unfinished the label becomes "Xem yêu cầu hỗ trợ của bạn".
- **Dialog:** the pattern in Other patterns, focus trapped and returned on close. One sentence saying what is sent ("Cán bộ sẽ xem đoạn trò chuyện gần đây của bạn."), a phone field marked optional, a ward select, one **Primary** "Gửi" that stays disabled while sending.
- **Progress:** three steps in a row, "Đã gửi", "Cán bộ đã nhận", "Đã xong". Each has text and an icon (a check when reached, a ring for the current one), never color alone. Reached steps use `--success-700` on `--success-50`; the rest `--ink-600`. The tracking code sits under it in the Codes style.

### View-as-of-date

The control "Xem như ngày" lets a person see the laws, the pickers, the Kho and the law pages as of another day, for example the day a new law takes effect. It is on every page, citizen and staff, in the normal and the older-user layout.

- **Control:** in the notice strip, a Ghost button "Xem như ngày" with `aria-expanded` (and `aria-controls` only while the row is open), 32px high (44px below 1024px), text `--ink-700`; its hover is `--cream-200` because the strip itself is `--cream-100`. It opens a row in the strip: a label "Ngày xem", a date input (Inputs; `min` 2020-01-01, `max` 2040-12-31) and a Secondary button "Hôm nay". Choosing a real day inside the range applies it after a 0.7 second pause in typing, so the days a date passes through while it is typed are not taken, and at once on Enter or when the box is left. Escape closes the row without taking a typed day and returns focus to the button. A typed value the server would refuse (not a real day, or outside the range) changes nothing and shows an error directly below the field once the box is left: "Ngày không hợp lệ. Chọn ngày từ 01/01/2020 đến 31/12/2040." in `--brand-600` at weight 600 (`role="alert"`, the input is `aria-invalid`). A half-typed date is left alone. The strip wraps at 390px and never scrolls sideways.
- **Banner:** while the chosen day is not today (Vietnam time), a band under the strip says "Đang xem như ngày dd/mm/yyyy. Dữ liệu và câu trả lời theo ngày này." with a calendar icon and a Secondary button "Về hôm nay". `--info-700` on `--info-50` with a 1px `--info-100` bottom border; the icon and the words carry the meaning, not the colour. In older-user mode the text is 20px and the button 56px. The feature has one polite region: a visually hidden `role="status"` line that is always in the page and repeats the banner (or "Đã về xem theo ngày hôm nay.") when the person changes the day; the banner itself is not live. It is never green: a viewed day is a simulation, not a success.
- **Behaviour:** the chosen day is kept for the browser tab (session storage). If storage is blocked the day lasts for the visit and everything still works. Choosing today, or "Về hôm nay", removes the banner. Changing the day cancels the requests that depend on it; an answer or a list for the old day is never drawn after the change. The Kho catalogue (its chips go at once) and the law pages are read again for the new day. The legislation picker in the workshop clears its old list and the person searches again; a search the change cancelled shows no list and no error. The last «Tra mã» result of the workshop, if it was made for another day than the one viewed, says «Kết quả tra mã theo ngày khác; bấm «Tra mã» lại» as a warning line (never a tick) and gives no citation warnings until «Tra mã» is pressed again; its Hoàn tác stays. An answer of the assistant given for another day than the one viewed says "Câu trả lời này theo ngày dd/mm/yyyy." under its text. A cancelled question says so in the chat as an error and asks to ask again.

### Law article validity

The page of one law article (`/id/law/<luật>/<điều>`) states whether the article is in force on the day viewed (today, or the day chosen with "Xem như ngày"). It sits under the title, before the details list, as a `ul.chips` of `.kho-chip` chips, each with a glyph and words (the Chips pattern, no new tokens):

| State | Chip | Tone |
|---|---|---|
| In force | "✓ Còn hiệu lực" | success (`ok`: `--ok` on `--ok-bg`) |
| Not yet in force | "! Chưa có hiệu lực, từ dd/mm/yyyy" (the first day of the law) | warning (`warn`) |
| Ended | "✕ Hết hiệu lực từ dd/mm/yyyy" (the day after the law's last day, so the last day itself is still "Còn hiệu lực") | brand (`bad`, the Kho chip tone: `--danger` on `--danger-bg`) |
| Not known (a date the page cannot read) | "! Chưa rõ hiệu lực" | warning (`warn`) |

- The words come from the status the server computed for the day (`x:status`); only when the answer has none are they worked out from `validFrom` and `validThrough`, and the two never disagree at the edges. The green chip is drawn only for a status that was read: while loading, on a read error, or with a date the page cannot read there is no green chip, and an unknown status is never "Còn hiệu lực".
- A second chip, "! Chưa có người rà" (warning), always sits beside it, since nobody with legal training has read this data. No word "đã thẩm định" appears here.
- Under the chips, one line in the Secondary size: "Tình trạng tính theo ngày dd/mm/yyyy." (the viewed day, or today), so a reader who chose another day sees which day the chip speaks for. It is not live: the page is read again when the day changes and shows "Đang tải…" meanwhile, never the old day's chip.
- A valid `?asOf=yyyy-mm-dd` in the page's address (a real day from 2020-01-01 to 2040-12-31) is the viewed day of that page alone: it wins over the day chosen with "Xem như ngày", is not stored, and the line above names it; an invalid value is ignored. When that day is not the stored one (or none is stored), the banner on that page names it as "Đang xem như ngày dd/mm/yyyy (theo đường dẫn). Dữ liệu và câu trả lời theo ngày này.", and its "Về hôm nay" removes `asOf` from the address and clears the stored day; an `asOf` of today shows no banner on that page.
- The details list shows "Có hiệu lực từ" and "Còn hiệu lực đến hết ngày" as dd/mm/yyyy; the raw status word is not listed (the chip says it).
- **Corresponding article.** Whenever the article's law has a last day (`validThrough`) and the crosswalk (the rows `GET /public/evidence` already serves) has a row for the article, a line under the chips links to the new law's articles (`/id/law/...`, each at least 44px high below 1024px, wrapping at 390px), whatever day is viewed, because the new law is already known to replace it. The lead depends on the chip: when the chip says "Hết hiệu lực" the line says "Điều tương ứng trong Luật Hộ tịch 2026:"; when the article is still in force (or waiting) it says "Từ dd/mm/yyyy được thay bằng Luật Hộ tịch 2026:" (the day after the last day), so it never reads as already replaced. A law with no last day has no such line and the crosswalk is not read. If the crosswalk has no row for the article the line says "Bảng đối chiếu chưa có điều tương ứng." While the crosswalk loads the line says "Đang tìm điều tương ứng…". If the crosswalk could not be read, an error block (`.error`, `role="alert"`) says "Không tải được bảng đối chiếu nên chưa hiện được điều tương ứng." with a Secondary button "Thử lại" under it, never an empty line that looks like a good result. The crosswalk is read once per page, not again when the day changes. The links are plain navigation and are not a live region.

### Older-user mode

A per-device layout for the three citizen pages (asking, procedures, my cases), switched on by the "Chữ lớn, dễ dùng" button or `?cao-tuoi=1` and off by "Về giao diện thường". Staff and designer pages never use it. It adds no tokens and no contrast pairs: only those of section 9.

- **Type and targets:** body 20px, step title 30px at weight 700, buttons 56px high with 16px between them, every touch target at least 44px. Nothing scrolls sideways at 390px; long ward names wrap.
- **One task per screen:** a step has a large title, the task, and one row of buttons: "Quay lại" on the left (Secondary), the forward action on the right (Primary, the screen's one red button). A filing shows "Bước x trên y".
- **Microphone:** the large microphone is a 96px round button centred on the asking and story steps; the typing box sits below it, smaller.
- **Support bar:** full width, 56px high, the Secondary style with a heavier 2px `--brand-500` border so it stands out without taking the red button.
- **Case card:** a `.card-soft` with the procedure name, the status as a sentence with its icon, and the date. A case that needs the citizen's action sits first with a 2px `--warning-300` border.
- **Reading aloud:** a field label or an officer's comment carries a Secondary "Đọc to" button; it is absent when the voice service is.
- **Navigation:** the tab strip becomes three large buttons (Hỏi đáp, Tạo hồ sơ, Hồ sơ của tôi). Motion is off under `prefers-reduced-motion`; otherwise a step change is a 120ms fade.

### Status

Every status has **text and an icon**, never color alone, because red is also the brand color. Interface text stays in Vietnamese.

| Status | Color |
|---|---|
| Đúng hạn (on time), Hợp lệ (valid), Đã thẩm định (reviewed) | `--success-700` on `--success-50` |
| Sắp hết hạn (due soon), Chưa thẩm định (not reviewed), Có căn cứ chưa có hiệu lực (cites a law not yet in force), Do AI đọc (read by AI) | `--warning-700` on `--warning-50` |
| Quá hạn (overdue), Không hợp lệ (invalid), Có căn cứ hết hiệu lực (cites a law that has ended) | `--brand-600` on `--brand-50` |
| Dữ liệu thử (test data), Mô phỏng (simulated), Đang xem như ngày khác (viewing another day) | `--info-700` on `--info-50` |

Every screen has loading (skeletons in the final layout), empty (one sentence and one action) and error (what happened and how to fix it) states.

### Source comparison

The "Đọc từ tài liệu" screen: a designer drops a PDF or Word file, an AI reads it into steps or form fields, and the designer checks each item against the original text before applying it. Nothing the AI read counts until a person confirms it, so the screen exists to make mistakes visible. It has three phases (drop, reading, comparing) and uses only the tokens in section 3.

**Class names.** Web code uses these names; do not invent variants.

| Class | Role |
|---|---|
| `.reader-drop` | File drop area (phase 1) |
| `.reader-split` | Two-pane frame: source left, results right (phases 2 and 3) |
| `.reader-source` | Original text, line by line, grouped by page |
| `.reader-card` | One item read by the AI (a step or a form field) |
| `.reader-rules` | Live rule list and total-hours bar under the cards |

**`.reader-drop`.** A `--radius-hero` area with a 2px dashed `--ink-200` border on white, 40px padding, centered content: a sentence, one secondary file button ("Chọn tệp") and the limit line "PDF có lớp chữ hoặc Word .docx, tối đa 10 MB, 50 trang" in the Secondary size. While a file is dragged over it the border becomes `--brand-500` and the background `--brand-50`, and the sentence changes to "Thả tệp để đọc". A "Quy trình / Tờ khai" choice (two `.card-choice` options, guessed from the file name) sits above it. The area is focusable (`role="group"` named by its sentence, not a button, because it holds the file button), and Enter or Space opens the file picker, so it works without a mouse. Errors appear below it in the error style of Inputs, in Vietnamese, with the fix ("PDF này là ảnh chụp, hãy dùng bản có thể chọn chữ"). The area keeps the one secondary button; the phase has no red button until a file is chosen.

**`.reader-split`.**

| Width | Layout |
|---|---|
| 1024px and up | Two equal columns, 24px apart. Selecting a card centres its lit lines, first to last, in the part of the text pane that is on screen; the window itself moves only when too little of the split is on screen to show them, never while the split is in view. Each column scrolls on its own, with height `calc(100dvh - var(--reader-offset))`, where `--reader-offset` is the space taken by the sticky header and navigation (set once on `.workshop`, which holds the frame; see Service workshop). The frame sits inside the designer form, so the page keeps scrolling: only the two panes have their own scroll, and a pane scrolled to its end hands the scroll back to the page (no `overscroll-behavior: contain`) |
| Below 1024px (including 390px) | One column with two tabs, "Văn bản" and "Kết quả", using the Tabs pattern with `role="tablist"`, `role="tab"` and `aria-selected`; Left and Right arrows move between the tabs. The screen switches to "Kết quả" by itself once, when the first card or an empty result arrives, and always on an error, because an error left in the hidden "Văn bản" view would be neither seen nor heard (if focus was in the text, it moves to the screen heading); otherwise it never switches by itself, so focus does not jump. A ghost button "Xem trong văn bản" under each card's excerpt switches to "Văn bản" with the card's lines highlighted and scrolled to the middle of the screen; a sticky ghost button "Về thẻ" at the top of the text returns to "Kết quả" and focuses that card. Both buttons exist below 1024px only. Every control, tab and highlighted line is at least 44px high |

No horizontal overflow at 390px: source lines wrap, never scroll sideways. Each pane is a labelled region (`role="region"`, `aria-label` "Văn bản gốc" and "Kết quả AI đọc").

**`.reader-source`.** Each line is a row: a line number, then the text. The line number is mono (`--font-mono`) 14px in `--ink-500`, right-aligned in a fixed 40px column, and is decoration: `aria-hidden="true"` and `user-select: none`. Text is Body size. Pages are separated by a sticky label "Trang N" (Caption size, `--ink-600`, on `--cream-100`). A highlighted line carries `data-tone`:

| `data-tone` | Background | Left border (3px) | Meaning |
|---|---|---|---|
| `ok` | `--success-50` | `--success-700` | Excerpt found word for word |
| `warn` | `--warning-50` | `--warning-700` | Excerpt rebuilt from several lines |
| `bad` | `--brand-50` | `--brand-600` | Excerpt not found in the text |

`bad` has no lines to light up, so it shows on the card only. Inside highlighted rows the line number uses `--ink-600`. A highlighted row is also a button (`.reader-line`, `aria-label` "Chọn thẻ N") that selects its card; it is reachable with Tab, and the highlight never relies on color alone because the card beside it shows the matching text label (see below). Lines are plain text only, never HTML from the file.

**`.reader-card`.** A `.card` with this content, top to bottom:

1. A round order number (Icon tile size, 32px below 1024px so the body keeps its width, `--ink-100`, `--ink-800`) and the item title as an editable field (Inputs).
2. A chip row: the origin chip, then the excerpt chip, then flag count if any.
   - Origin: "Do AI đọc" (warning pair from Status, with the glyph !) until the person confirms; then "Đã xác nhận" (`--success-700` on `--success-50`, glyph ✓). Confirming swaps the chip in place and does not move the layout.
   - Excerpt level, always glyph plus words: "✓ Khớp nguyên văn" (success pair), "≈ Ghép từ nhiều dòng" (warning pair), "✕ Không thấy trong văn bản" (`--brand-600` on `--brand-50`).
3. The editable values: for a step a role select and an hours number field; for a form field a type, a required switch and its options. Labels follow Inputs.
4. Flags, one per row: "!" (or "✕" for a blocking flag) then one sentence, for example "Văn bản ghi 3,75 giờ" or "Vai cần xem: bước ký phải là Lãnh đạo". Flag text is `--warning-700`, or `--brand-600` for a blocking flag. When a rounded or suggested value exists, a secondary small button "Dùng giá trị đề xuất" sits in the flag row.
5. The excerpt, quoted in Secondary size with a line reference ("Dòng 12–14, trang 2").
6. Actions: **Xác nhận** and "Sửa" are secondary buttons and "Bỏ" is ghost. Until the app's shared buttons adopt this section's Buttons table, the reader uses the app's `.secondary` (no `--press-ink` edge yet) and its own `.ghost`. A card never shows a red button except "Lưu" while it is being edited, so the screen keeps one red button per area. 36px buttons on desktop, 44px below 1024px.

Card states:

| State | Look |
|---|---|
| Rest | `.card` |
| Selected (hovered for at least 100ms, focused or clicked, and the matching source lines are lit; the delay stops the highlight flickering while the pointer passes over cards) | 2px `--brand-500` border on all sides |
| Confirmed | Origin chip becomes "Đã xác nhận"; "Xác nhận" becomes a disabled secondary label "Đã xác nhận ✓" in `--success-700` at full opacity (it is a status, not an unavailable control) |
| Editing | Fields are enabled, "Xác nhận" and "Sửa" are replaced by "Lưu" (the only primary on the card) and "Hủy" (ghost, spelled as in the designer's publish dialog); Esc cancels |
| Dropped | Only the title and the fields are dimmed (`--ink-600`, title struck through); the chip "Đã bỏ" (`--ink-700` on `--ink-100`, glyph ✕) and the ghost button "Hoàn tác" stay at full contrast, so no active text drops below AA. It no longer counts in the rules |

A card with flags cannot be confirmed in bulk; it must be confirmed by its own button. The form-field kind uses the same card with type, required and options in place of role and hours, and a "Trường này là…" select.

**`.reader-rules`.** Sits under the cards, in a `.card`. A list of rules, each row a glyph and a sentence: "✓ Bước đầu là Một cửa" in `--success-700`, "✕ Thiếu bước Công chức trước bước ký" in `--brand-600`. Under it a bar (Progress bar, 6px) of the total hours against the legal limit, with the sentence "Tổng 21 giờ trên 22,5 giờ cho phép" and a status chip ("Đúng hạn" success, "Quá hạn" brand; there is no "Sắp hết hạn" here, since no "due soon" threshold is defined). The bar's color is the same as the chip, and the figures are always in the sentence beside it: the bar has no value of its own for assistive technology (`aria-hidden="true"`), the sentence carries them. The hours rule is said by the bar, its sentence and chip only, not as a row as well, and a server error that restates a row or the bar (total hours, number of steps) is not listed again. Figures use the Vietnamese decimal comma ("7,5 giờ"), server sentences included. The block is `role="status"` with `aria-live="polite"`, so a changed rule is announced once.

Under the rules, two buttons. **"Xác nhận các mục khớp và không có cờ"** is secondary. **"Áp dụng N bước vào bản nháp"** is the single red button of the screen. It is disabled (opacity 0.5, `aria-disabled`, and a sentence beside it saying what is missing, for example "Còn 2 mục chưa xác nhận") until every kept item is confirmed, no card is being edited or holds an unsaved draft ("Còn N thẻ đang sửa hoặc có thay đổi chưa lưu": /apply would get the saved value and lose the correction unseen), and every rule passes. When the draft already has a flow, the line "Thay luồng hiện có (N bước)" shows above the button.

**Phase states.**

| Phase | Left | Right |
|---|---|---|
| Drop | The whole phase is the single `.reader-drop`, without a split | |
| Reading | Source appears at once, page by page | A strip "AI đang đọc…" with a progress pulse (static text under reduced motion), then cards arriving one by one; the hours bar grows with each new step |
| Comparing | Source with highlights | Cards, rules, buttons |
| Empty result | Source | No reading strip; one sentence "AI không tìm thấy bước nào trong tài liệu này" (or, when only the verification branch was read, "AI chỉ tìm thấy nhánh xác minh, không tìm thấy bước nào trong tài liệu này") and one action "Thử tệp khác" |
| Error | Source if it was read | What happened and the fix, with "Thử lại" |

Skeleton cards (`.reader-card[data-state="loading"]`, same height as a real card) show before the first card arrives.

**More classes and states.** Added so the build tasks do not guess:

| Name | Spec |
|---|---|
| `.reader-strip` | The reading strip at the top of the right pane: `--info-50` panel, `--radius-card`, text `--ink-800`, "AI đang đọc…" with a pulsing dot in `--info-700` (static dot under reduced motion) and the count "Đã đọc N bước". Not live itself: the screen's one polite line, outside the panes so it is heard while a pane is hidden, says the start, each card and the end. Replaced by a success line "Đã đọc xong N bước" when done |
| `.reader-card[data-state]` | Values `loading`, `rest`, `confirmed`, `editing`, `dropped`; the table above maps to them. `aria-current="true"` marks the selected card |
| `.reader-flag` | One flag row: a glyph and a sentence. `data-level="warn"` uses "!" in `--warning-700`, `data-level="block"` uses "✕" in `--brand-600`, so the level is not told by color alone; the card's "N cờ cần xem" chip takes the same glyph. A flag is blocking only while what it points at stops "Xác nhận" on the card's current value (hours not a multiple of 0,5, a choice without 2 to 20 distinct options, an expression in a name, label or option); every other flag, a missing excerpt included, is a warning. A duplicate-label flag is worked out again from the kept fields as they are now, so renaming or dropping one clears it on both |
| `.reader-over` | Shown on each card from the 13th kept step: chip "Vượt quá 12 bước" (`--brand-600` on `--brand-50`, glyph !). Above the list the sentence "! Còn N bước vượt quá 12; hãy bỏ bớt trước khi áp dụng"; it is not live itself: the polite line says it when the reading ends, and the step-count rule in `.reader-rules` says later changes. All cards stay visible and nothing is dropped automatically. "Áp dụng" is enabled only when at most 12 steps are kept |
| `.reader-branch` | A step card of a decision (branch): the same card plus one extra row with hours and a "Công chức" step select for the alternative path, labelled "Nhánh" |
| `.reader-excerpt` | The quoted excerpt plus its reference "Dòng 12–14, trang 2", built from the line numbers and page labels of the source lines it matched |
| `.reader-line` | A highlighted source row that selects its card (see `.reader-source`) |
| `.reader-keys` | The key hint directly above the card list while it holds more than one card: "Phím tắt: mũi tên lên, xuống để chuyển thẻ; Tab để vào các nút của thẻ; Enter xác nhận, E sửa, Esc huỷ sửa, Delete bỏ." Secondary size, `--ink-600` on white, no glyph, not live. Hidden below 1024px and on touch screens (coarse pointer), but still the last part of each card's `aria-describedby` (after the chips and the excerpt), so it is heard at every width |
| `.reader-samples` | Under `.reader-drop`: two text links to the sample files in `/mau/` ("Tải tài liệu mẫu: quy trình", "Tải tài liệu mẫu: tờ khai"), `--brand-600`, underlined |
| `.reader-kind` | For a certificate form, the question "Ai nhận giấy chứng nhận?" above the cards: a fieldset with a `.card-choice` pair. The per-card "Trường này là…" select is a plain labelled field (Inputs, `.field`), not this class |
| `.reader-kinds` | The "Quy trình / Tờ khai" choice above `.reader-drop`: a fieldset with a `.card-choice` pair. Inside the designer form it keeps its own spacing, no divider and the body font, not the form's section legend |

**Sub-element classes.** The parts of the blocks above, one line per group; web code uses these names too:

| Group | Classes |
|---|---|
| Frame and phases | `.reader-head` (title and "Đóng"), `.reader-start` (drop phase), `.reader-say` and `.reader-limit` (drop sentence and limit line), `.reader-error` (error under the drop), `.reader-pane` (one column of the split), `.reader-wait` (before the text arrives) |
| Phones | `.reader-back` (sticky "Về thẻ"), `.reader-seek` ("Xem trong văn bản"), both below 1024px only |
| Source | `.reader-page` (sticky "Trang N"), `.reader-row` (one line), `.reader-n` (its number) |
| Strip and list | `.reader-dot` (pulsing dot), `.reader-count` ("Đã đọc N bước"), `.reader-list` (the cards), `.reader-empty` (empty result), `.reader-over-say` (over-limit sentence) |
| Card | `.reader-num` (order tile), `.reader-card-body`, `.reader-name` (editable title), `.reader-title` (fixed title of the branch), `.reader-chips` and `.reader-chip` (chip row and chip, `data-tone`), `.reader-fields` (values), `.reader-field-error` (error under a field), `.reader-flags` (flag rows), `.reader-ref` ("Dòng 12–14, trang 2"), `.reader-actions` (buttons), `.reader-confirmed` (the "Đã xác nhận ✓" status), `.reader-pending` (unsaved draft line), `.reader-why` (reason beside a disabled control) |
| Rules and apply | `.reader-bar` and `.reader-total` (hours bar and its sentence), `.reader-rule-list`, `.reader-rule-errors`, `.reader-apply` (buttons under the rules), `.reader-replace` (what applying replaces or merges) |
| Designer page | `.read-from` ("Đọc từ tài liệu" button row), `.reader-applied` (result of an apply, focused), `.reader-provenance` (provenance line and history) |

**Keyboard and screen reader.**

- The card list is one tab stop: Up and Down arrows move between cards (roving focus), Enter confirms the focused card unless it has flags (then Enter does nothing and the first flag is announced), "E" or F2 starts editing, Esc cancels editing, Delete drops the card. Only the card focused last (the first card before that) and its controls are in the Tab order; the other cards and their controls are reached with the arrows. Enter does what the card's "Xác nhận" does: on a card holding an unsaved draft it reopens the draft, before any flag or block is considered, and where "Xác nhận" is blocked it says the reason. Card keys are ignored during an IME composition, so its Esc closes the composition and not the edit. A one-line key hint sits above the card list from 1024px and is each card's description at every width. Enter and Delete leave focus on the card, so the polite line says what they did ("Đã xác nhận bước 3", "Đã bỏ bước 3"). Controls inside a card are reached with Tab from the card. Single-letter keys, Delete and the arrows act only when the card itself has focus; inside an input, select or textarea they keep their native behaviour.
- Moving focus to a card selects it and lights the source lines; the lit lines are not announced, but the card's excerpt text and level are.
- New cards and errors are announced through a polite live region (one short sentence per card, "Đã đọc bước 3: tên bước"); the list itself is not live, to avoid repeating every card.
- Every glyph (✓ ≈ ✕ !) is paired with words and is `aria-hidden`; the words carry the meaning.
- Focus ring, touch targets and contrast follow section 9. Glyphs are plain text characters, not emoji and not an icon library.

### Service workshop

The "Xưởng thiết kế" screen: a designer builds a procedure from raw material (a code, an internal process, a form), sees at once what a citizen will see, then publishes it as a signed package. It uses only the tokens in section 3 and changes layout only: fonts and colors stay as they are.

**Class names.** Web code uses these names; do not invent variants.

| Class | Role |
|---|---|
| `.workshop` | The frame holding the three columns (from 1024px) or the tab panels (below it), and the trial run area while it is open |
| `.workshop-col` | One column or one tab panel: Nguyên liệu, Thủ tục, Xem trước |
| `.workshop-tabs` | The tab row below 1024px |
| `.workshop-reader` | The reading area: while a document is being read it fills the full width of `.workshop` (`grid-column: 1 / -1`) in place of the three columns; it holds the Source comparison frame |
| `.workshop-slot[data-state]` | One card of the Nguyên liệu column; `data-state` is `empty`, `done`, `warn` or `error` |
| `.flow-steps` / `.flow-step` | The steps of the flow as a vertical list, one row per step |
| `.flow-said` | The flow editor's status line: what the last structural action did |
| `.branch-row` | The verification branch: toggle, step select and hours |
| `.budget` | The two hours lines with a thin bar each |
| `.phone-frame` | The preview "Người dân sẽ thấy", two screens |
| `.phone-screens` | The two buttons that pick the preview screen, shaped like the phone's top bar |
| `.workshop-foot` | The sticky footer: back link, barrier line, Lưu nháp and Xuất bản |
| `.workshop-try` | The trial run area: while it is open it fills the full width of `.workshop` in place of the three columns |
| `.try-log` | The ordered list of steps the trial run has taken |
| `.publish-result` | The "Đã xuất bản" result above the tab area |
| `.ward-map` | The dot map of the wards that receive a package, with a text count and a table in place of the picture |
| `.role-banner` | The one line of text that tells the Bộ role why the writing buttons are missing, under the Xưởng or Kho title |

**Layout.**

| Width | Layout |
|---|---|
| 1024px and up | `.workshop` is a grid, `grid-template-columns: minmax(16rem, 1fr) minmax(24rem, 1.6fr) minmax(16rem, 1fr)`, `gap: 24px`, inside `#app` as the designer page is today. The three minimums take 944px, more than the designer sheet's content box at 1024px (its 3vw side padding beside a classic scrollbar leaves about 914px), so from 1024px to 1099px the sheet's side padding is 12px; above that the usual padding fits. While the reading frame is open the grid is one `minmax(0, 1fr)` track, because hidden columns would still hold their minimum widths |
| Below 1024px (including 390px) | One column. `.workshop-tabs` "Nguyên liệu / Thủ tục / Xem trước", plus a fourth tab "Chạy thử" while the trial run is open, use the Tabs pattern (with four tabs the labels are 0.875rem with less side padding, so they fit at 390px; a narrower screen may wrap a label): `role="tablist"`, `role="tab"`, `aria-selected`, Left and Right arrows move between tabs, the hidden panels use `hidden`. Every tab is at least 44px high, and so is every other control in the workshop: the "×" on a reference chip, "Xóa", "↑"/"↓", and the labels of checkboxes and radios ("Bắt buộc", "Nơi nộp hồ sơ", "Có nhánh xác minh") get `min-height: 44px` (buttons also `min-width: 44px`), while from 1024px they keep their compact look |

The tabs follow the Tabs pattern in full: each `role="tab"` has `aria-controls` naming its panel, each panel (`.workshop-col`) has `role="tabpanel"` and `aria-labelledby` naming its tab, and focus is roving: only the selected tab has `tabIndex=0`, the others `-1`. Above 1024px the columns are plain sections (no tab roles).

Tab order follows the column order, then the footer.

**Nguyên liệu column.** Three `.workshop-slot` cards in this order, then the document list below them. A slot is a `.card` with a title, one secondary action and one result line. `data-state` shows as a glyph and always with words: `empty` has no glyph, `done` is "✓" in `--success-700`, `warn` is "!" in `--warning-700`, `error` is "✕" in `--brand-600`. Glyphs are `aria-hidden`.

1. "Mã thủ tục": the code field, the button "Tra mã", a summary line, the list of legal references not yet in the store, the list of references that have been replaced (each with what replaced it), the list of references to a law not yet in force, and a secondary button "Hoàn tác" while the draft is still exactly as the lookup filled it. While a lookup runs, the slot shows the line "Đang tra mã…" (in `--info-700`; it is not a live region, the page's busy line already announces it). The lookup error shows here, next to the code, and is announced once (`role="alert"`) without taking focus. It moves focus to "Tra mã", beside the error (showing the Nguyên liệu tab below 1024px), only when focus is nowhere in use: on the page itself, on the procedure heading, or in a hidden or inert part. When the person has moved on and is typing or on a control elsewhere, neither focus nor the tab changes; below 1024px the "Nguyên liệu" tab then carries "✕" (`aria-hidden`) and the words "có lỗi" until the error goes; a lookup that gets no answer within 20 seconds is stopped and says so here. Changing the code stops a lookup still running and closes its question. Only a new fill or an opened procedure replaces the last fill's summary, lists and "Hoàn tác": a lookup that fails, times out or is cancelled at its question leaves them in place, with its error line above them; each line has its own glyph and color. A lookup with no references is not `done`, nor is one from a package that has not been reviewed.
2. "Quy trình nội bộ": the button "Đọc từ tài liệu" (flow kind) and a provenance line.
3. "Mẫu tờ khai": the same button (form kind).

**Thủ tục column.** In this order: the warning when the procedure differs from the national layer; general information; place of submission; forms; flow; legal references. References sit below the hours budget; the lookup's reference status line stays in the "Mã thủ tục" slot.

**Flow.**

- **`.flow-steps` / `.flow-step`.** A vertical list in the style of `.reorder`; each step is one row, in this order: a drag handle `.drag` ("⠿", `aria-hidden`, `title="Kéo để sắp xếp"`), "Bước i", the name field (at most 80 characters), the role select (Một cửa / Công chức / Lãnh đạo), the step hours field in steps of 0,5, then the buttons ↑, ↓ and "Xóa" (the `Order` pattern, 44px touch targets). The Tab order inside a row is: the handle takes no focus, then name, role, hours, ↑, ↓, Xóa. A drag leaves focus on nothing (the pressed handle takes none), so after a drag focus goes to the moved row's name field, never to the page. Below 1024px the row wraps: the name takes the whole line and the buttons sit to the right. Nothing scrolls sideways at 390px.
  - A step error (the "Bước i: …" sentence from `flow-check`) sits directly under the row in `--brand-600`; the row gets a 3px `--brand-600` left border and `aria-describedby` pointing at the error.
  - A name containing `${` or `#{` shows a warning in place, before the server has answered; the name field gets `aria-invalid="true"` and `aria-describedby` pointing at the warning.
  - Under the list: "Thêm bước" (Secondary). At 12 steps the button is `aria-disabled` with the reason beside it. "Hoàn tác" (a link) shows only while there is a structural action to undo.
  - A wrong flow can still be edited: no action is blocked and nothing is corrected by itself.
- **`.flow-said`.** One `role="status"` (polite) line under the list. It says what the structural action just done did, and the sentence about a branch falling back to its default when that happened. It changes only on a new action, never per keystroke.
- **`.branch-row`.** A 1px dashed `--ink-200` border. It holds the checkbox "Có nhánh xác minh", the select "Gắn vào bước" (the Công chức steps before the signing step) and the hours field for the branch step, in steps of 0,5.
- **`.budget`.** Two text lines, each with a thin bar in its status color and always with words. "Đường chính: X / Y giờ". Then "Khi xác minh: X / Z giờ", or "Khi xác minh: thêm B giờ, không tính vào thời hạn đường chính" when the national layer sets no limit, or "Không có nhánh xác minh". The bar color is `--success-600` for `ok`, `--warning-600` for `warn`, `--brand-600` for `error` and `--info-700` for `info` (never the -400 steps), on an `--ink-100` track; the words beside it are in `--success-700`, `--warning-700`, `--brand-600` or `--info-700`. The color is `ok` only when a check result exists for this exact draft. While the check runs the lines are `info` with "Đang kiểm…". The branch line is `error` whenever the step it hangs off is no longer a Công chức step before signing, or no longer in the flow, and says so after its hours. When the check fails, the two lines give way to the failure sentence and a "Kiểm lại" button (Secondary); focus stays on the box that held them, and the footer's barrier line names the button and where it is: "ở mục Luồng xử lý, phần Thủ tục", words that fit the column from 1024px and the tab below it. The two lines are not a live region.

**Xem trước column.** `.phone-frame` has the heading "Người dân sẽ thấy". It is at most 360px wide, with `--radius-hero`, an 8px `--ink-800` border, a `--card` background, a height of at most `calc(100dvh - var(--reader-offset) - 6rem)` and its own scroll. Below 1024px the sticky footer sits over the same screen, so the height there is at most `calc(100dvh - var(--reader-offset) - var(--foot-h) - 4rem)`: the whole frame fits between the navigation and the footer and none of it is hidden for good. `--reader-offset` (the space taken by the sticky header and navigation, default `4.5rem`) is set once on `.workshop`, so `.phone-frame` and the reading frame inherit it; without it on `.workshop` the calc would be invalid and the frame would stop scrolling on its own. The frame is `.phone-frame` (the scroller, `aria-hidden="true"`, `tabindex="-1"`) around a wrapper that is `inert`: the content takes no focus and is not read aloud, so everything in it also exists in the middle column. The scroller stays outside `inert` because a pointer does not hit an inert node, so an inert scroller would not scroll with the wheel; `tabindex="-1"` is needed because Chrome otherwise makes a scroller with no focusable content a Tab stop, and an `aria-hidden` element must not be one. The frame cannot be filled in; to try the form, use Chạy thử. Every id inside the frame is unique on the page: the story box and the ward select use the prefix `xem-truoc-`, and the form fields `f-xem-truoc-<id>` (`Fields` adds its own `f-`), so none repeats an id of the page.

**`.phone-screens`.** A `role="group"` labelled "Màn hình xem trước", directly above `.phone-frame` and as wide as it, looking like the phone's top bar (`--ink-800` background, `--card` text, the frame's top radius). It holds two buttons, "Danh sách" and "Nộp hồ sơ", each at least 44px high with `aria-pressed`; the pressed one has its label underlined, 3px in `--card` and 0.3em below the words, inside the dark bar: an underline at the bar's bottom edge would merge with the white screen under it, and no status-free token has 3:1 against both `--ink-800` and white. In forced-colors mode the pressed button also gets a 3px `ButtonText` bottom border, so the state never rests on a box-shadow, which that mode removes. The default is "Nộp hồ sơ". The group sits outside the `aria-hidden` part, since a button that takes focus must not be inside an `aria-hidden` tree. Changing the screen changes only the picture: no live region speaks it, and the content is already in the Thủ tục column.

The frame shows what the citizen page shows, in the citizen's words. A part with nothing yet shows a placeholder ("Tên thủ tục", "Chưa có mã", "Chưa có giấy tờ nào", "Tờ khai chưa có ô nào"). The fee is the exception: it reads exactly as the citizen page reads it ("Miễn phí" for a price of 0, "Chưa rõ lệ phí" when there is no price, otherwise the amount in đồng), so the old placeholder "Chưa nhập phí" is gone from the frame and a price of 0 with no fee description shows "Miễn phí", not a placeholder. That would let the designer miss a promise the citizen reads, so the screen warns instead: directly under the frame, beside the line about the sample certificate, a line in `--warning-700` with a "!" glyph (`aria-hidden`): "Lệ phí đang là 0 và chưa có mô tả, nên người dân sẽ thấy “Miễn phí”." It shows only while the price is 0 and the description is empty, and it is outside the frame, so it is read.

- **Screen "Danh sách".** One `article.row` as on the Thủ tục page: the line with the code, the fee and the deadline in the citizen's words ("Mã … · lệ phí · giải quyết trong N ngày"), the name, "Giấy tờ: …" when there are documents, and the button "Tạo hồ sơ". The card's markup is the page's; change both together.
- **Screen "Nộp hồ sơ".** In the order of the citizen's `form.sheet`: the name; the box "Kể ngắn gọn…" with "Điền sẵn"; the ward select, whose options are the instance's real wards; the form fields; "Giấy tờ phải nộp"; "Sau khi nộp, hồ sơ đi qua các bước" with `StepPath`, every step "Chưa tới", each step's hours written into its name and marked as planned ("Thẩm định (dự kiến 8 giờ)"), the total hours in the path's text line; then "Quay lại danh sách" and "Gửi hồ sơ". This screen does not show the fee, as the citizen page does not.
- **A flow that cannot be built.** When Chạy thử would refuse the flow, the frame shows the sentence that gives the reason in place of the timeline.

**`.workshop-foot`.**

- `position: sticky; bottom: 0`, `--card` background, a 1px `--ink-200` top border, at least 56px high. Below 1024px it is kept short so it does not eat the phone screen: the link and the barrier line (0.875rem) share the first row, then the buttons share the width. At 390px "Lưu nháp" and "Chạy thử" share the second row and "Xuất bản…" takes the third, full width, since the three do not fit one row; closed it stays within about 170px at 390px (about 120px while the reading frame hides "Chạy thử"), and a wider phone keeps the buttons on one row. The confirm box, when open, takes its own row above the barrier line. The height is still not fixed, since a long barrier line wraps.
- Left: "Quay lại danh sách" (a link). Middle: one line for the barrier state, with "✓", "✕" or "!" and words; it changes only when the state changes. Its words are spoken through one visually hidden copy, one of the workshop's polite live regions (see Live regions below; the visible line is `aria-hidden`): a verdict is spoken at once, but "Đang kiểm luồng…" only when the check is still out 500ms after it was sent: the check goes out 300ms after the last key, so the wait is 800ms and starts again on each key. An edit that crosses the limit is then announced once, with its result. Right: "Lưu nháp" (Secondary) and "Xuất bản cho N phường" (Primary, red), the only primary button anyone can press on the screen. The phone frame also draws the citizen's "Tạo hồ sơ" and "Gửi hồ sơ" as primary buttons, but they are a picture inside `inert` and take no press or focus. The Bộ role, which has no "Xuất bản", sees no primary button it can press. The publish confirmation sits inside the footer.
- `--foot-h` is the footer's real height. The footer sets it on `:root` from its own measured height (`ResizeObserver` on the footer element, so it follows the wrapping at 390px and the confirm box opening or closing) and removes it when the screen unmounts. `:root:has(.workshop-foot) { --foot-h: 5rem; scroll-padding-bottom: calc(var(--foot-h) + 1rem) }` is the fallback before the first measurement, with `--foot-h: 10.5rem` below 1024px (the three-row footer at 390px); the measured value replaces it. This keeps the footer from covering the focused element (WCAG 2.4.11) at every width.
- Never show a green barrier state for a result that does not exist yet: while the check runs, fails, or belongs to an older draft, the line says so and does not read "Rào chắn đã qua". Nor for a draft publishing would refuse on its deadlines: when "Thời hạn giải quyết" is empty or not an ISO 8601 duration (the server's pattern), or "Thời hạn khi có xác minh" is filled in but cannot be converted to hours, the line is "✕" and names that field. A valid "Thời hạn giải quyết" that cannot be converted to working hours (months, years, minutes such as P1M, P1Y, PT30M) is accepted by the server, so the line is "!" (info) and says the hours budget cannot be checked: never "✕", never green. When the ward count is 0 or unknown the button reads "Xuất bản".
- The confirmation takes the place of the buttons, so the button that opened it disappears. Focus moves to its safe choice ("Hủy" or "Tiếp tục sửa"); Esc closes it unless an action is running; closing it returns focus to the button that opened it. While an action runs, the footer buttons are `aria-disabled` rather than `disabled`, so focus can stay on "Xuất bản" during a publish and is never dropped to the page. Leaving the workshop moves focus to the procedure's row in the list (or the list heading for a procedure never saved). Opening a procedure (a row of the list, "Thêm thủ tục mới", or a `/thiet-ke?ma=` link) moves focus to its heading ("Thủ tục mới" or the procedure's name, `tabIndex=-1`), never leaving it on the page; when "Tra mã" opens an existing procedure, focus goes on to the code field beside the sentence that says so.
- **Citation warnings (`.citation-warning`).** A reference to a law that is not yet in force is a warning, never a block (the publish button keeps working, and the gate and the barrier line do not change). One sentence per reference, in this wording and nowhere else: "Căn cứ chưa có hiệu lực: <label> (từ dd/mm/yyyy)". A reference to a law that has ended is the same kind of warning: "Căn cứ đã hết hiệu lực từ dd/mm/yyyy: <label>", where the day is the day after the law's last day. The same function writes the sentences about references missing from the store ("Căn cứ chưa có trong kho điều luật: <label>") and replaced ("Căn cứ đã bị thay thế: <label>, thay bằng <label>"). They show in three places: the "Mã thủ tục" slot (all kinds, from the last lookup), under the chips of "Căn cứ pháp lý" (only the not-yet-in-force and the ended ones whose article is still in the draft) and inside the publish confirmation, above its buttons, as `<small>` text (not a live region; the confirmation is already an `alertdialog` that is read when it opens). Each line starts with a "!" glyph (`aria-hidden`) in `--warning-700`, on the card or confirmation background, so the colour is never the only signal. The lines wrap (`overflow-wrap: anywhere`) and nothing scrolls sideways at 390px.
- **Ward map button.** In the confirmation, under the signer line, a Secondary button (44px) "Xem bản đồ phường" / "Ẩn bản đồ phường" with `aria-expanded` and `aria-controls="ws-ward-map"`. Pressing it opens the region `#ws-ward-map` (see `.ward-map`) and scrolls it into view with `block: 'start'`, so its heading is seen even when the region is taller than the space the open footer leaves (`behavior: 'auto'` under reduced motion, otherwise smooth); focus stays on the button. The page's `scroll-padding-top: 4.5rem` (section 9) stops the region below the sticky navigation, so it needs no `scroll-margin-top` of its own, which would add to that padding. When the confirmation closes for any reason (Hủy, Esc, a finished publish, leaving the screen), the region closes with it. Esc works the same with focus inside the region (on "Danh sách N phường", say) as in the footer: unless an action is running it closes the confirmation and the region, and focus returns to "Xuất bản cho N phường". The map is never inside the footer: at 390px the closed footer holds about 170px, and a map there would cover the screen and break the measured `--foot-h`.
- "Quay lại danh sách" asks first when there is anything to lose: unsaved edits, an open reading (its confirmed and corrected cards are not in the draft until applied), or both. The question names what would be lost.

**Xem giấy mẫu (`.certificate-sample`).** Shown only while "Cấp giấy" is ticked, in two places: in the Thủ tục column right under "Giấy có giá trị (tháng)", and in the Xem trước column under the line below `.phone-frame` (outside the frame, centred). The trial run shows a third one at its issuing step. Each is a `.doc-meta` sentence saying what the sample is, then "Xem giấy mẫu" (Secondary), which `aria-describedby` points at that sentence, so two buttons on one screen are told apart.

- Pressed, it sends the procedure's name, code and certificate months to the server, which builds an unsigned PDF marked "BẢN XEM TRƯỚC" with the same code as the real certificate. While it is built the button reads "Đang dựng giấy mẫu…" and is `aria-disabled` (a second press does nothing, no hover lift); focus stays on it.
- Built, the PDF opens in a new tab and a link "Mở giấy mẫu" (44px high below 1024px) stays beside the button, as the way in when the browser blocks the tab. The link goes as soon as the name, the code or the months change, in every place it is shown, since it would open a sample of another draft; building a new sample also drops the old one.
- A refusal shows "Chưa dựng được giấy mẫu: …" under the button in `--brand-600`, announced once (`role="alert"`), without moving focus.
- "Đang dựng giấy mẫu…" and "Đã dựng giấy mẫu" are spoken only by the button pressed last (see Live regions); inside the trial run they go to the run's status line.

**Live regions.** The workshop has these polite live regions and no others, at most six at a time (the reading frame's two are counted separately below):

1. the hidden copy of the footer's barrier line;
2. `.flow-said`, under the flow steps;
3. the trial run's status line, while the run is open;
4. the warning at the top of the Thủ tục column that the procedure differs from the national layer (`role="status"`), while it does;
5. the signer line in the publish confirmation, while that is open;
6. the hidden status line of the sample certificate pressed last. Only that one instance carries `role="status"`; the others keep their words as plain hidden text. The sample in the trial run has none of its own.

The page's notice and busy lines above the workshop are outside it and not counted here. The reading frame is not outside: it sits inside `.workshop[data-reading]` and has two polite regions of its own, the visually hidden line that says each card as it is read and the notice after it (`aria-live="polite"`), and the rules block over the result (`role="status"`), which is live only once the reading is done. While the frame is open the three columns are `hidden`, so their regions say nothing, and the trial run cannot be open: the cap of six holds, but the list above is not the whole set. Errors use `role="alert"` and are not part of this list.

**Reading frame open.** `.workshop[data-reading]` hides the three columns with `hidden` (they stay in the DOM) and the reading frame of the Source comparison section spans the full width, so each half has room. `--reader-offset` then also adds `--foot-h`, so neither pane sits under the footer. Closing the frame returns focus to the button that opened it in the left column.

**Chạy thử (`.workshop-try`).** Opened by "Chạy thử" (Secondary) in the footer, right after "Lưu nháp". The button is not shown while the reading frame is open; the two areas never open together.

- From 1024px `.workshop[data-trying]` hides the three columns (`hidden`, they stay in the DOM) and `.workshop-try` spans the full width, like `.workshop-reader`. Below 1024px a fourth tab "Chạy thử" is added only while the area is open and is selected when it opens.
- "Đóng chạy thử" closes it and focus returns to "Chạy thử" in the footer.
- Content, in this order:
  1. a fixed line "Chạy thử trong trình duyệt. Không tạo hồ sơ thật và không lưu gì; chỉ nút Xem giấy mẫu gửi tên, mã thủ tục và số tháng tới máy chủ để dựng PDF.";
  2. a `.flow-errors` strip "Luồng này chưa qua rào chắn" with the footer's barrier words and the errors when the barrier has not passed, or "Chưa có kết quả kiểm luồng" when there is no result yet. When the only thing short of green is a valid deadline that cannot be converted to working hours (the footer's "!" line), which publishes, the strip is instead "Thời hạn giải quyết không quy ra giờ làm việc được" / "Vẫn xuất bản được; chạy thử chưa so được số giờ với thời hạn." in `--info-700`, never "chưa qua rào chắn";
  3. the sample form (real fields, pre-filled);
  4. the current step: its name, its role in words (no BPMN term shown), the field "Giờ đã dùng" in steps of 0,5 with the button "Dùng hết giờ", and the decision buttons. Hours the run refuses (not a multiple of 0,5, empty) put "Giờ đã dùng phải là số không âm, bội của 0,5" under the field, which gets `aria-invalid="true"` and `aria-describedby` pointing at it until the next accepted decision. All of them are Secondary: the screen's only Primary button stays "Xuất bản" in the footer;
  5. `.try-log`, an ordered list: step, decision, hours, and "quá giờ bước" when the step went over. The citizen's supplement ("Người dân đã bổ sung") and the issuing ("Tiếp tục") are listed too, without hours;
  6. the hours, counted as `.budget` counts them: "Đường chính: đã dùng X / Y giờ" against the deadline (with ", quá hạn D giờ" when over) and the hours the steps declare; then, for a draft with a branch, "Khi xác minh: đã dùng X / Z giờ" against the national cap, "Khi xác minh: thêm B giờ, không tính vào thời hạn đường chính" when there is none, or "Khi xác minh: hồ sơ này chưa đi nhánh xác minh". Hours spent on the branch never count against the main deadline. While the check is out, or when it has failed, the lines say so ("đang kiểm luồng nên chưa so được với thời hạn", "chưa kiểm được luồng nên chưa so được với thời hạn"), never that the deadline has no hours;
  7. the outcome.
- A flow the run cannot walk (no flow yet, no Lãnh đạo step, two steps with one code, a step that is not valid) shows only the fixed line, then a `.flow-errors` box with the reason and, under it, the errors `flow-check` gives for the draft.
- The area has one `role="status"` line, its own polite region. It says each accepted decision once (the new step and who acts, or the outcome), a refused one (hours that are not a multiple of 0,5), and "Luồng đã đổi; chạy thử bắt đầu lại từ bước đầu." when an edit to the flow restarts the run.
- After a decision, focus stays on the pressed button when the next step offers it too; otherwise it goes to the new step's heading, or to the outcome once the run has stopped. "Chạy lại từ đầu" (Secondary) under the outcome starts the run again. Who acts is in words: the role, "Người dân" while a supplement is awaited, "Hệ thống cấp giấy" while the certificate is issued (that step shows "Xem giấy mẫu" and "Tiếp tục", and neither it nor the supplement has an hours field).
- The outcome is `--success-700` only when the barrier has passed. For the valid deadline without hours it is `--info-700` with "xuất bản được; thời hạn chưa quy ra giờ nên chưa so được số giờ"; otherwise it is `--warning-700` with "chỉ để xem, luồng chưa xuất bản được".

**`.publish-result`.** A region headed "Đã xuất bản", above the tab area so every tab shows it. A `dl` lists the package (ref), the file with its download link, the sha256 (mono, wrapping), the national version it is based on and the number of wards that receive it; there is no effective-date row, because the server returns none. Under it, `SignatureBlock` with the signer. Under the `dl`, the `.ward-map` after publishing (it animates once). A "Đóng" button. It is shown only when the response carries both the file name and the sha256.

**`.ward-map`.** The wards that receive a package, drawn as dots, with the same facts in words. "The wards that receive it" means every ward of the instance, because a publish applies to the whole instance, and the screen says so. In this order:

1. An `<svg>` with `aria-hidden`, at most 360px wide. Each ward is a dot of radius 3px in `--success-600` with a 1px `--card` outline. A ward far from all the others (more than 0.5° from its nearest neighbour, such as an island) is drawn in an inset at the bottom left: a 1px dashed `--ink-200` frame holding the dot, with the ward's name beside it, to the right and vertically centred, at 0.75rem in `--ink-600` (beside, not in it, because a name such as "Đặc khu Côn Đảo" is wider than the frame). The inset is not to scale, which is why it is named.
2. A count line in `--ink-800`: "✓" (`aria-hidden`) after publishing, "●" (`aria-hidden`) before, then the words ("N phường nhận gói", "N phường sẽ nhận gói khi xuất bản").
3. One `.doc-meta` sentence saying the package applies to every ward of the instance: "Gói áp cho mọi phường của hệ thống này, không chọn riêng từng phường." The screen says "hệ thống này", never the developer word "instance".
4. When some wards have no coordinates, a sentence saying how many are missing from the picture and that they are in the table.
5. A `<details>` "Danh sách N phường" holding a table with two columns, "Mã" and "Tên".

Nothing rests on color: every dot is a receiving ward, and the words give the number. The table stands in for 168 labels on the dots. When the ward list could not be read, only the sentence "Chưa đọc được danh sách phường." is shown; while it is still being read, only "Đang đọc danh sách phường…", so a list on its way is never reported as failed. The "number of wards" row of `.publish-result` follows the same two cases. The map is not a live region and adds none to the workshop's list.

Where it sits: after publishing, inside `.publish-result`, under the `dl`. Before publishing, in a region `#ws-ward-map` placed where `.publish-result` goes (above the tab area, shown on every tab), headed "Các phường sẽ nhận gói"; the button in the publish confirmation opens it (see `.workshop-foot`). The static map before publishing has no animation.

**Errors.** An `.error[role=alert]` box sits above the tab area. When any action fails (opening, saving, publishing, applying a reading, searching a legal reference), focus moves into it (`tabIndex=-1`), so the error is seen and heard on every width and tab, even when the action was started from a tab or a part of the page that does not show the box.

**`.role-banner`.** The Bộ role views the Xưởng and the Kho and cannot write in either (the server refuses it too). The one page where the Bộ role writes is `/cap-nhat-luat` (see Law update review): there it drafts, decides, approves and publishes a law update, and it is the Sở role that only reads. One band directly under the page title: `--info-700` text on `--info-50`, a glyph "i" (`aria-hidden`) and one sentence, which says once why the buttons are missing. In the Xưởng: "Bạn xem Xưởng với vai Bộ: chỉ xem và chạy thử, không lưu hay xuất bản." In the Kho: "Bạn xem Kho với vai Bộ: chỉ xem và so sánh gói, không cài, lấy về, nâng cấp hay sửa nguồn." It is not a live region. The two designer roles are named with a dash, never in nested parentheses: the header reads "Lan Ngô (Quản trị quy trình – Bộ)" (or "– Sở"), and the login page's account groups read "Quản trị nghiệp vụ – Bộ (1)".

Buttons that write are not drawn for the Bộ role, not disabled, so there is nothing to press and be refused:

- Xưởng: "Lưu nháp", "Xuất bản…", "Đọc từ tài liệu", and the Nguyên liệu cards "Quy trình nội bộ" and "Mẫu tờ khai" as a whole, since they hold only reading from a document and its history, which belong to each person and are empty for Bộ. The footer keeps "Quay lại danh sách", the barrier line and "Chạy thử". "Tra mã", the flow editor and "Xem giấy mẫu" still work, on the machine only: nothing is saved.
- Kho: "Lấy về", "Cài gói", "Cài từ tệp", "Tin cậy nhà phát hành", "Huỷ hẹn", "Quay lại", "Gỡ", "Tạo lớp tỉnh ở Xưởng", the upgrade button in the comparison, "Làm mới" and adding a source. Searching, viewing and comparing stay. A source's on/off switch becomes words, "Đang bật" or "Đã tắt".

No sentence tells the Bộ role to do what it cannot. A procedure with no flow yet (a new one, never saved) gets its default flow from its first save, so where the Sở role reads that saving gives the default flow (the footer's barrier line, the flow section and its hours line in the Thủ tục column, the refused trial run and the timeline of the "Nộp hồ sơ" screen), the Bộ role reads "Thủ tục này chưa có luồng; người của Sở cần lưu nháp trước". In the Kho, the lead of "Chưa có lớp tỉnh" reads "Gói quốc gia đã lấy về nhưng chưa chạy. Người của Sở cần tạo lớp tỉnh trong Xưởng rồi xuất bản để người dân nộp được.", and the comparison's "Không thể nâng cấp" block ends with "Người của Sở cần chỉnh lớp tỉnh cho hợp với bản mới rồi xuất bản thì mới nâng cấp được." in place of "Cách sửa: …" and its link. The Kho's count line reads "N gói trong các nguồn; việc cài do người của Sở làm" instead of "N gói có thể cài". When "Tra mã" finds a code nowhere, the Bộ role reads "Mã … không có trong gói quốc gia đã giữ hay ảnh chụp đi kèm. Hãy nhập tay để xem thử; người của Sở có thể lấy gói quốc gia về ở Kho." instead of being told to fetch the package itself.

### Sources page

The public page `/nguon` ("Nguồn dữ liệu", no sign-in) shows where the data of M06 comes from and how far each figure was checked: the evidence behind every claim about the procedure 2.000635, the table Luật Hộ tịch 2014 to 2026, the internal process of 2.000635 compared across provinces with the TP.HCM processes of QĐ 3424, and the points still to verify. It follows the Article template (section 10), with one change: the contents rail becomes a row of in-page links at every width. It adds no tokens and no contrast pairs beyond the rows of section 9 marked "Sources page".

**Class names.** Web code uses these names; do not invent variants.

| Class | Role |
|---|---|
| `.nguon-banner` | The unreviewed-data strip at the top of the page |
| `.nguon-nav` | The row of four in-page links |
| `.nguon-section` | One section: a heading, one lead sentence and its content |
| `.nguon-claim` | One claim of the Bằng chứng section |
| `.nguon-quote` | A verbatim quote, in a `blockquote` |
| `.nguon-xw` | One row of the crosswalk, as a card |
| `.nguon-scroll` | The labelled box a wide table scrolls in |
| `.nguon-province` | One province of the process comparison, a `details` |
| `.nguon-search` | The search box above the TP.HCM process list |
| `.nguon-list` | A vertical list of cards or `details`, one column, 12px apart |
| `.nguon-card` | A white card: 1px `--border`, `--radius-card`, 16px 20px padding. Claims, crosswalk rows and verify items are `.nguon-card`s; this page has no `.card` or `.card-soft` |
| `.nguon-chips` | The `ul.chips` of a card (check, change, confidence, restructure) |
| `.nguon-label` | A group label inside a card ("Nguồn", "Các nguồn nói khác") |
| `.nguon-text` | Text that holds a source's words: `white-space: pre-line`, long words wrap |
| `.nguon-sources` | The list of a claim's or verify item's document links |
| `.nguon-sides` | Two columns from 768px, one below: 2014 and 2026, or "Giá trị của ta" and the other sources |
| `.nguon-side-title` | The title of one side of `.nguon-sides` |
| `.nguon-other` | The list of conflicting values, each on `--warning-50` |
| `.nguon-table` | A comparison or steps table (`caption`, `th scope`); `.nguon-no` keeps a step number on one line |
| `.nguon-hint` | The "Kéo ngang để xem hết bảng" line above `.nguon-scroll`, below 1024px only |
| `.nguon-clip` | The `details` that folds a step's long text; `.nguon-closed` and `.nguon-opened` are the two states of its summary |
| `.nguon-gap` | The words "không tìm thấy văn bản", in `--warning-700` |
| `.nguon-dl` | The form, deadline and fee of a TP.HCM process |

These `.nguon-*` classes belong to this page only: another screen does not reuse them.

**`.nguon-banner`.** The first thing under the page title, in every state (loading, error, empty, ready). One sentence, exactly "Chưa có người có chuyên môn pháp lý rà dữ liệu này.", `--warning-700` on `--warning-50` with a 2px `--warning-300` border, `--radius-card`, a glyph "!" (`aria-hidden`) before it. It is plain text, never a toast or a live region, and nothing dismisses it. No status on the page says "Đã thẩm định", because nobody has reviewed the data.

**Layout.** Title, banner, a lead sentence, `.nguon-nav`, then the four sections in this order, each with an `h3` and an `id` the links point to: Bằng chứng (`bang-chung`), Đối chiếu Luật 2014 → 2026 (`doi-chieu`), Quy trình nội bộ (`quy-trinh`), Cần xác minh (`can-xac-minh`). All four are always in the page, so a failed load shows its message in every section. Reading width (768px) for the text; the cards stack in one column below 768px and the crosswalk card shows its two sides side by side from 768px.

**`.nguon-nav`.** Plain anchor links, not a tablist: nothing is hidden, so nothing needs tab semantics. `.card-choice`-style pills that wrap onto a second line at 390px. Not sticky (the navigation bar is the page's one sticky element); the focused target is not hidden because `scroll-padding-top` (section 9) already clears the bar. Each link is at least 44px high below 1024px.

**Check chip (Bằng chứng).** One chip per claim, from the Chips pattern, text and glyph, never color alone:

| Check | Words | Glyph | Pair |
|---|---|---|---|
| `khop-van-ban-goc` | Khớp văn bản gốc | ✓ | `--success-700` on `--success-50` |
| `cac-nguon-lech-nhau` | Các nguồn lệch nhau | ! | `--warning-700` on `--warning-50` |
| `chua-doi-chieu-duoc` or any value the page does not know | Chưa đối chiếu được | – | `--ink-600` on white, `--ink-300` ring |

"Khớp văn bản gốc" says the quote is part of the original text, not that a person with legal training has read it; the banner says that. The chip is drawn only when the answer was read and has the expected shape. While loading, when the request failed, when the answer is empty or malformed, no chip exists anywhere on the page, so a green chip never stands for data that is missing.

**`.nguon-claim`.** Claims sit under a heading of their subject ("Thủ tục 2.000635"; a law or circular by its type and number, such as "TT 281/2016/TT-BTC", with the full title in the heading's `title` attribute). Each is a `.nguon-card` whose Card title is the field ("Thời hạn"), then the chip, the claim's value in body text, then the sources, then (when there are any) the conflicts, then the note. A source is a link to the document (`target="_blank"`, `rel="noopener noreferrer"`, `https:` only) with the document's title, number and the locator, and the words "mở tab mới" in a visually hidden span; under it the quote in `.nguon-quote` word for word (`--ink-800` on `--cream-50`, a 3px `--ink-300` left border, `white-space: pre-line`), or the line "Không trích nguyên văn: khẳng định về cả văn bản" when the source quotes nothing. Conflicts sit under the heading "Các nguồn nói khác" as two columns from 768px: "Giá trị của ta" and the other value with the document it comes from, `--ink-800` on `--warning-50` for the other side, so both values are read side by side. Long notes and quotes wrap; nothing is cut.

**`.nguon-xw`.** One crosswalk row as a `.nguon-card`: left "Luật 2014, Điều N" with its quote, right "Luật 2026, Điều M" with each quote (a row may have several, or none when the rule was removed: "Luật 2026 không còn quy định này"), above them the change label as a chip (Giữ nguyên, Đổi thời hạn, Đổi nội dung, Bỏ, Gộp, Chuyển cho nghị định) and the confidence as words (Độ tin cậy cao, trung bình, Cần xác minh). The confidence chip is never green: "cao" and "trung bình" use the muted pair, "Cần xác minh" the warning pair. Under them the row's note in the Secondary size. Quotes are verbatim and wrap.

**Tables and the exception to section 5.** The comparison tables keep their columns on phones: a row is read against its neighbours, and a card per row would hide the comparison. Each sits in `.nguon-scroll`, a `div` with `role="region"`, `tabindex="0"` and an `aria-label` naming the table (keyboard users scroll it with the arrow keys, and it takes the focus ring), above which, below 1024px, the line "Kéo ngang để xem hết bảng" tells the reader it scrolls. The table has a visible `caption` that names it at every width. The page itself never scrolls sideways at 390px; only these boxes do. Cells that hold the source's words keep their line breaks (`white-space: pre-line`) and are never truncated by script.

**Quy trình nội bộ.**
- *Comparison.* A summary table, one row per province: Tỉnh, Văn bản (the number, a link), Thời điểm (a chip "Sau sáp nhập" or "Trước sáp nhập", empty when the answer does not say, never a chip or a sentence guessed), Số bước, Tổng giờ. The total is written with the Vietnamese decimal comma ("8 giờ", "0,5 giờ"); "do ta cộng" follows it only when the team added the steps because the document states no total, and the words "văn bản ghi" follow it when the document states the total itself; a province with no total says "Không có tổng giờ". The province with no document found (Đồng Nai) shows "không tìm thấy văn bản", the words "Chưa có số liệu" in each number cell and no figure at all, never 0. Under the table, each province is a `.nguon-province` `details` (its summary "Tỉnh: có văn bản" or "Tỉnh: không tìm thấy văn bản"; the one with no document is open): its steps table (Bước, Việc, Người làm, Thời gian) with the time cell as the document words it, and its note.
- *Long text.* A step's text over 200 characters shows its first line and a `details` "Xem đủ"; the `summary` is a 44px target below 1024px and works with Enter and Space.
- *TP.HCM list.* Under the heading "Quy trình của TP.HCM (QĐ 3424)", a `.nguon-search` field (label "Tìm quy trình", matches the name, code or number without caring for accents or case) and a list of `details`, one per process (code, name). A process with several branches shows each branch under its name with the same steps table and its total; a branch without a total says so. Steps are drawn when the process is opened, so the page does not build five hundred rows at once. The sentence under the field, "Tìm thấy N quy trình", is the page's one polite live region (`role="status"`).

**`Cần xác minh`.** A list of `.nguon-card` rows: the question as a title, "Vì sao" and the reason, then the documents as external links. No chip, no status.

**Focus.** "Thử lại" moves focus to the heading of the first section (`tabindex="-1"`) before the request starts, because the button is replaced by the loading line and focus would otherwise fall to the page.

**States.** Loading: every section shows "Đang tải…" in place of its content and the banner stays. Error (the request failed, the answer is not JSON, or its shape is wrong): every section shows "Không tải được dữ liệu của phần này. Hãy thử lại sau ít phút." with a Secondary "Thử lại" (44px) in the first section only; one `.error[role="alert"]` sentence at the top says the same once, so the failure is heard once and seen four times. Empty (the answer holds nothing to show): every section says "Chưa có dữ liệu để hiển thị." A late answer to a request the page has left is ignored.

**Live regions.** Two, and no others: the `role="alert"` error line, present only on error, and the search count `role="status"`. The banner, the loading lines and the section messages are not live.

**Dark mode.** Not implemented (section 8 makes it optional); the page uses the same tokens as every other screen.

### Law update review

The page `/cap-nhat-luat` ("Cập nhật luật", nav entry for the Sở and Bộ roles only) moves the procedures that cite a replaced law onto the new one: the Bộ role drafts an update, decides each cited old article, edits each procedure's note, approves, and publishes the national layer. It follows the Detail template (section 10) and adds no tokens. Its text sits on white panels (`--card`), except quotes (`--ink-800` on `--cream-50`) and the impact table head (`--ink-800` on `--cream-50`); the two pairs it adds are the rows of section 9 marked "Law update review".

**Class names.** Web code uses these names; do not invent variants.

| Class | Role |
|---|---|
| `.lu-list` | The list of updates, newest first, each a `.card-soft` button row with the pair of laws, the source chip, the status in words and the date |
| `.lu-section` | One of the three sections: a `<section>` with a section title and 2.5rem below it, with no panel of its own (the lines, notes and tables inside carry their own boxes) |
| `.lu-impact` | The impact table of «Tác động»: its own 1px `--border` border and `--radius-sm` corners on `--card`, not a `.card`; one bordered row per procedure below 1024px |
| `.lu-line` | One line of the update: one old article |
| `.lu-quotes` | The two quotes side by side: old law left, new law right; one above the other below 1024px |
| `.lu-quote` | One quote: the article as a heading, the verbatim text in a `blockquote`, its check chip |
| `.lu-trail` | The decision trail of a line or of a note: who, when, from what to what |
| `.lu-note` | One procedure in «Thủ tục và phát hành»: old and new text, editor, live check, publish result |

**Role.** The Bộ role writes here and nowhere else. The Sở role sees every section, every quote, chip, trail and result, but none of the buttons or fields that write (they are not drawn, as in the Xưởng and the Kho), and a `.role-banner` under the title: "Bạn xem bản cập nhật với vai Sở: Bộ là người duyệt và phát hành." A person holding both roles writes, as the server lets them.

**Top of the page.** Title "Cập nhật luật", then the line "Dữ liệu pháp lý ở trang này chưa có người rà." with the chip "! Chưa có người rà" (warning). No word "đã thẩm định" appears on this page. Under it, the `.lu-list` and, for Bộ, one Secondary "Tạo bản cập nhật" that opens a choice: two `.card-choice` options «Bảng đối chiếu» (selected by default: "Dựng từ bảng đối chiếu làm tay, không cần mô hình") and «AI soạn» ("Mô hình ghép từng điều; người duyệt vẫn quyết định từng dòng"), and one Primary "Soạn bản cập nhật". Choosing an update opens it below; a change of update or of the viewed day cancels every request of the old one, and an answer for it is never drawn.

**Sections.** Three `.lu-section`, in this order, each always present once an update is open:

1. **«Tác động».** The impact table of the pair of laws: one row per procedure (code in the Codes style, name, where it was found in words: "đang chạy", "bản nháp", "gói đã giữ", "danh mục nguồn"; the cited old articles; the status of its latest update in words). It is a `table.lu-impact` with its own 1px `--border` border and `--radius-sm` corners (not a `.card`) from 1024px, and below it a list of rows, each with the same border. Law names in this page (the list of updates, the line of the pair of laws, the heading of each line) are the law's title and number from the evidence answer ("Luật Hộ tịch 60/2014/QH13"); a law the answer does not name shows its slug. A sentence under it says that a source switched on whose catalogue was never read adds nothing to the table. Empty: "Không có thủ tục nào trích luật cũ." Error: what failed and a Secondary "Thử lại". A wrong shape is an error, never an empty table.
2. **«Duyệt».** The accuracy line first, for an AI draft only: "AI ghép đúng X/Y điều (Z%) so với bảng đối chiếu làm tay; mô hình M." While the draft is still being written it adds "(tính trên các dòng đã soạn)". Then, while drafting, a Bar (section 6) with "Đã soạn X/Y dòng" in words; the page reads the update again every 2 seconds until the last line is in, and stops on leaving the page or the update. A draft that stopped (not all lines, nothing running) says "Bản nháp dừng giữa chừng." with a Secondary "Soạn tiếp"; if the server answers that it cannot continue, the page says its message and offers "Tạo bản mới" (same source). Then one `.lu-line` per old article: the article ("Điều 5 Luật cũ" in the Card title size), the source chip, the two quotes, the proposal's note, the decision state, the trail and, for Bộ while the update is a draft, the buttons.
3. **«Thủ tục và phát hành».** One `.lu-note` per procedure, then the approval and publish area.

**Chips** (the Chips pattern, glyph and words, `.kho-chip` tones):

| Chip | When | Tone |
|---|---|---|
| "! Do AI soạn" | the proposal came from the model | warning |
| "i Từ bảng đối chiếu" | the proposal came from the crosswalk | info |
| "✓ Đã kiểm nguyên văn" | that quote was found verbatim in the article it cites | success |
| "! Chưa kiểm" | that quote was not found, the check was not run, or the field is missing | warning |
| "! Chưa có người rà" | always, at the top | warning |

A quote counts as checked only when the server's check says so for that very quote (`checks.old === true` for the old side, `checks.new[i] === true` for the i-th target); anything else is "Chưa kiểm", never a tick. A line whose proposal ended in an error shows only the error in an `.error` block ("Không ghép được: …") and no quote; it has no "Chấp nhận".

**Two quotes.** `.lu-quotes` is a two-column grid from 1024px: left "Luật cũ, Điều N" and the old quote(s); right "Luật mới, Điều N" and its quote, one `.lu-quote` per target. A side with nothing says so ("Không có điều mới tương ứng"). Below 1024px the columns stack, old first. Quotes keep their line breaks and wrap (`overflow-wrap: anywhere`); nothing scrolls sideways at 390px.

**Decision states**, in words with a glyph: "○ Chưa quyết định", "✓ Đã chấp nhận", "✎ Đã sửa", "✕ Đã bác: <lý do>". Only the server's answer changes the state: a button press shows "Đang lưu…" and the line keeps its old state until the answer, then the update is read again; nothing turns green before the server says so. A refused write shows the server's message in the page error block.

**Line buttons** (Bộ, draft only), each a Secondary 44px below 1024px:

- "Chấp nhận" (not drawn for an error line or a line without a checked target).
- "Sửa" opens an editor in place: a select of the new law's articles ("Điều N. Tiêu đề"), the chosen article's text to copy from, a quote textarea, a note textarea, up to 3 targets, "Lưu" (Secondary) and "Huỷ". The server checks the quote against the article; a quote it refuses shows its message under the editor, and the editor keeps what was typed.
- "Bác" opens a reason textarea (at least 10 characters after trimming, at most 2000, the server's rule), "Lưu lý do bác" and "Huỷ". A shorter reason is refused in the field before sending, with the same wording as the server.
- For an AI line that is wrong (an error, or not matching the crosswalk in the accuracy count): "Dùng gợi ý từ bảng đối chiếu" saves the crosswalk's targets and quotes as an edit, after the server checks them. When the crosswalk gives no new article for it, the line says to refuse it with a reason instead; when it gives more than 3, more than one edit takes, the line says so and offers "Tạo bản mới từ bảng đối chiếu".

**Trail** (`.lu-trail`, a `details` "Lịch sử (N)", the summary 44px below 1024px): one row per step, newest first: the decision in words, who, and when as dd/mm/yyyy hh:mm. A note's trail is the same.

**Procedure note** (`.lu-note`): code and name, the chip "Thủ tục do tỉnh quản lý" (info) for a procedure with no national package, the old and new text of the processing time note and of the fee description side by side (stacked below 1024px), for Bộ a textarea for each (at most 2000 characters) and "Lưu ghi chú", and the live check the server returns: "✓ Qua kiểm số liệu" (success) only when the server's check is ok, otherwise "✕ Chưa qua kiểm" (brand) and the list of what is missing, one item per problem, in words.

**Approve.** "Duyệt bản cập nhật" (Primary, the section's one red button, Bộ only). While it cannot be approved it is disabled and a list under it says why: "Còn N dòng đang soạn", "Dòng Điều N chưa có quyết định", "Thủ tục X chưa qua kiểm". A refusal of the server lists its reasons as it sent them.

**Publish states** (one line with a glyph each, never green unless released):

| State | Words |
|---|---|
| Draft | "○ Chưa duyệt: duyệt xong mới phát hành được." |
| Approved, no national source | "! Instance này chưa nối Nguồn quốc gia nên chưa phát hành được." (warning); no publish button |
| Approved, ready | "● Đã duyệt, sẵn sàng phát hành." and the Primary "Phát hành" (it replaces "Duyệt" as the section's one red button) |
| Some codes need another try | "! Còn N thủ tục chưa phát hành xong: bấm «Phát hành» lại." with the codes |
| Released | "✓ Đã phát hành" with, per procedure, its version and the package ref |

Procedures the province runs alone are listed apart under "Thủ tục do tỉnh quản lý: tỉnh tự cập nhật trong Xưởng", each with the new citations the update approved; they have no publish button. "Phát hành" opens a Dialog (section 6, focus trapped and returned) naming every national procedure that will be released and the day it applies from ("Áp dụng từ dd/mm/yyyy"), with "Huỷ" and "Phát hành"; the result of each procedure is listed after.

**Errors.** One `.error[role=alert]` block under the title: every failed request of the page (list, impact, update, decision, note, approve, publish) puts its message there. Focus moves into it (`tabIndex=-1`) only when the person's own action failed (create, decide, note, approve, publish, resume), so it is seen on every width; a failed background read (the 2-second poll, a list or table load) adds its line without taking focus from the field being typed in. Each section that could not load says so in its own place too, never an empty list that looks like a good result. When the open update cannot be read again (after a write, or a failed poll), its last answer stays on screen so an open editor keeps what was typed, but each section says it may be old, with a Secondary "Thử lại": no "✓ Qua kiểm số liệu" is drawn from it ("! Chưa tải lại được kết quả kiểm" instead), the publish line says "! Chưa tải lại được trạng thái phát hành", and "Duyệt" and "Phát hành" stay disabled until a read succeeds.

**Live region.** One, and no others: a visually hidden `role="status"` line that says what the last action did ("Đã lưu quyết định cho Điều 5.", "Đã duyệt bản cập nhật.", "Bản nháp đã soạn xong."). The error block is the alert; chips, trail, check lists and the polling bar are not live.

**Touch and layout.** Every button, select, textarea and `summary` is at least 44px high below 1024px. At 390px the sections stack, quotes stack, tables become cards and nothing scrolls sideways.

## 7. Motion

Motion answers an action or shows a change. Use CSS and platform features first; reach for a library only where section 12 says so.

| Moment | Spec |
|---|---|
| Color and border changes | `--base`, `--ease` |
| Button press | `translateY(3px)` in `--fast` |
| Card hover | `translateY(-3px)` in 120ms |
| Page reveal | `reveal` once per view, staggered 40ms, at most 6 items |
| Moving between views | `document.startViewTransition()` with a 200ms crossfade; shared elements get a `view-transition-name` |
| Lists that change | Items slide to their new place in 200ms |
| Tabs | The active bar slides in `--base` |
| Figures | Count up once in 600ms when first shown |
| Progress | Ring and bars fill once in 600ms, `--ease` |
| Signing | The seal lands with `stamp` once, the only moment allowed to be loud |
| AI text | Draws in with `settle` as it arrives |
| Cards read by AI | Each new `.reader-card` enters with `settle` as it arrives; with reduced motion it appears at once |
| Wards receiving a package | After publishing, each dot of `.ward-map` lights once: `opacity` .15 to 1 and `scale` .4 to 1 in 400ms `--ease`, with `transform-box: fill-box`. The delay grows with the dot's distance from the centre, so all of them finish within 1.2s. Reduced motion shows the final state at once. It does not repeat; the map before publishing is static |
| 3D character and flow building | May loop while active, with a pause control |

```css
@keyframes reveal { from { opacity: 0; transform: translateY(10px) scale(.96); } }
@keyframes settle { from { opacity: 0; filter: blur(8px); } }
@keyframes stamp {
  0%  { opacity: 0; transform: scale(1.6) rotate(-10deg); }
  60% { opacity: 1; transform: scale(.94) rotate(-4deg); }
  to  { transform: scale(1) rotate(-4deg); }
}
```

`reveal` runs for `--reveal` on `--ease-spring`, `settle` for 600ms and `stamp` for 400ms on `--ease-spring`.

Modern CSS to prefer: `@starting-style` for entering elements, container queries, `:has()` for state, and `animation-timeline: view()` as an enhancement that must look complete without it.

Nothing decorative loops. Always honor `prefers-reduced-motion`: replace movement with a plain fade or no animation, and show the final value at once.

## 8. Dark mode

Optional for the contest build. If implemented, change only the role variables and keep every contrast rule in section 9:

```css
.dark {
  --background: #111825; --foreground: #ebe8e1; --card: #182130;
  --muted: #202b3b; --muted-foreground: #aab2b2; --border: #354357;
  --primary-foreground: #fff8ee; --ring: #d96762;
}
```

## 9. Accessibility

Target WCAG 2.2 AA. Ratios computed for these pairs:

| Text | On | Ratio | Used for |
|---|---|---|---|
| `--ink-800` | White | 14.68 | Main text |
| `--ink-600` | White | 7.56 | Secondary text |
| `--ink-500` | White | 4.83 | Captions, minimum for text |
| `--ink-500` | `--cream-50` | 4.63 | Captions on panels |
| `--brand-600` | White | 6.67 | Red text |
| `--brand-600` | `--brand-50` | 6.09 | Chips, overdue status |
| `--brand-600` | `--cream-100` | 6.11 | Notice strip: date error |
| `--ink-700` | `--cream-100` | 9.45 | Notice strip text and «Xem như ngày» |
| `--ink-700` | `--cream-200` | 8.21 | «Xem như ngày» on hover |
| White | `--brand-500` | 5.74 | Primary button |
| White | `--success-700` | 5.48 | Success button |
| `--success-700` | `--success-50` | 5.21 | Status |
| `--warning-700` | `--warning-50` | 4.83 | Status |
| `--info-700` | `--info-50` | 5.84 | Status |
| `--success-700` | White | 5.48 | Workshop slot and barrier text |
| `--warning-700` | White | 5.02 | Workshop slot and barrier text |
| `--ink-800` | `--cream-50` | 14.05 | Sources page: quote block |
| `--ink-800` | `--warning-50` | 14.11 | Sources page: the other side of a conflict |
| `--ink-700` | White | 10.31 | Law update review: decision state, publish line, labels |
| `--info-700` | White | 6.29 | Law update review: info state and results |
| `--ink-900` | `--warning-400` | 10.63 | Warning seal |

These fail AA, so never use them for text:

- `--ink-400` on white: 2.54.
- White on `--brand-400`: 2.83. Button hover uses `--brand-600`.
- White on `--success-600`: 3.77. Success buttons use `--success-700`.
- `--warning-600` on white: 3.19. Warning text uses `--warning-700`.

Also:

- Focus ring: 2px `--ring`, 2px offset, on every interactive element.
- Focus not obscured (2.4.11): the page scrolls with `scroll-padding-top: 4.5rem` (on `html`), the height of the sticky navigation plus a gap, so a focused element or an anchor never lands under it, on every page.
- Touch targets: at least 44px on phones. The 32px nav item grows to 44px below 1024px.
- Keyboard: every action works without a mouse; dialogs trap focus and return it on close.
- Older-user mode: 20px body text, 56px buttons, one task per screen, no sideways scrolling.
- Charts and maps always have a text or table alternative.

## 10. Applying this to VNeGov

### Page templates

| Template | Structure | VNeGov screens |
|---|---|---|
| Home dashboard | Hero, widget grid, 340px right rail, step path, FAQ | Citizen home, officer home |
| Catalogue | Page banner, progress widget, pill tabs, seal tiles, card list | Procedures, Procedure store |
| Lesson list | Page banner, side list of topics, `.card-soft` rows | My cases, Work queue |
| Detail | Breadcrumb, title, action buttons, content, contents rail | Procedure detail, case detail, legal article |
| Tool | Title, large search box, results, FAQ | Q&A assistant, legal search |
| Ranking | Tabs, three `.card-top` cards, ranked rows | Ward comparison on the Operations dashboard |
| Choice | Banner, `.card-choice` list, summary card | Choosing a procedure variant, access plans for MCP clients |
| Sign-in | Form card on the left, full-height `--gradient-brand` panel on the right with a large faint word | Keycloak theme |
| Article | Banner, card grid, reading-width body, contents rail | Help, specification, changelog |
| Info | Large statement, stat block, cards, contact cards | About, contact |

### Screens

| Screen | How it applies |
|---|---|
| Q&A assistant | Tool template; the answer sits in a `.card`, citations are clickable chips, AI text uses `settle` |
| 3D character | One `.card` for the whole Q&A page: a sticky right column from 1024px, a strip above the question box below it; state as a chip ([design](docs/design/2026-11-09-nhan-vat-3d-design.md)) |
| Procedures | Catalogue template; seals for groups, chip above each name. Signed out: a guest box above the list (one primary button "Dùng thử với tư cách khách", a sign-in link, one test-data sentence) ([design](docs/design/2026-11-09-tai-khoan-khach-design.md)) |
| My cases | `.card-soft` rows, progress ring, path of steps, deadline chip; a guest's rows carry the "Dữ liệu thử" status. A "Xem tiến độ" button (`aria-expanded`) opens the case path in place; several cases can be open together ([design](docs/design/2026-11-09-tien-do-ho-so-design.md)) |
| Work queue | Table in a `.card`, deadline clocks readable from a distance, one red action per row |
| Service workshop | Three columns Nguyên liệu / Thủ tục / Xem trước in one frame, three tabs below 1024px (four while the trial run is open), a sticky footer with the barrier line and the publish button, step rows with drag, ↑ ↓ and undo, hours budget bars in status colors, a sample certificate and a browser-only trial run, a ward dot map with a table after publishing, a two-screen phone preview, a read-only view for the Bộ role |
| Procedure store | Card grid of packages, chips for signer and review; read-only for the Bộ role |
| Law update review | `/cap-nhat-luat` ([above](#law-update-review)): three sections Tác động / Duyệt / Thủ tục và phát hành, two quotes side by side per line, source and check chips; the only page where the Bộ role writes, read-only for the Sở role |
| Sources page | Article template ([above](#sources-page)): the unreviewed-data banner, four in-page sections (evidence with a check chip, the 2014 to 2026 crosswalk, the internal process compared across provinces, points to verify), tables that scroll inside labelled boxes |
| Operations dashboard | Stat blocks, ranking, dot map with an alternative table |
| Verification page | One centered card, a large seal with `stamp`, status with icon and text |
| Đọc từ tài liệu | Source comparison in section 6: `.reader-drop`, then `.reader-split` with the original text left and `.reader-card` items right, `.reader-rules` below, one red apply button |
| MCP access | Table of clients, `.card-choice` for scopes, status chips |

### Translating engagement patterns

Keep the visible pattern and give it a public-service meaning:

| Pattern | Means in VNeGov |
|---|---|
| Level tiles | Procedure groups |
| Progress ring | Case or deadline progress |
| Daily checklist | Documents and steps still missing |
| Streak card | Deadline clock |
| Top three | Ward and department service results |
| Step path | Steps of a procedure |

Visible text uses no technical terms (BPMN, task, workflow) and no em dashes. Buttons say what happens; the action keeps its name through the whole flow.

## 11. Do not

- Do not use national emblems, military insignia, sector uniforms or logos of state agencies.
- Do not reward citizens with points, coins, badges, streaks or rankings: this is a public service. Rankings compare units, never people.
- Do not use stock mascots. Illustrations are the team's own or open-licensed, and the 3D character is the only character.
- Do not use literal colors, radius values outside the tokens, or fonts outside section 3.
- Do not give any screen more than one primary red button per area.
- Do not add a UI library without updating `COPYRIGHT.md` and the License section of the README.

## 12. Libraries

`app/web` is Next.js and React, exported as static pages, so packages must work in the browser without a Next.js server. Platform features come first. Versions and licenses are from npm metadata on 2026-11-06; none of the "to add" packages are installed yet.

| Need | Use | Version | License | Status |
|---|---|---|---|---|
| Body font | `@fontsource/be-vietnam-pro` | 5.3.0 | OFL-1.1 | Installed |
| Heading font | `@fontsource/plus-jakarta-sans` | 5.3.0 | OFL-1.1 | To add |
| Code font | `@fontsource/jetbrains-mono` | 5.3.0 | OFL-1.1 | To add |
| Icons | `lucide-react` | 1.70.0 | ISC | To add |
| Accessible dialogs, menus, tabs, accordions | `radix-ui` | 1.8.1 | MIT | To add |
| Exit and layout animation, staggered lists | `motion` | 14.9.1 | MIT | To add only if CSS is not enough |
| 3D character | `three`, used directly | 0.187.0 | MIT | [ADR 0017](docs/adr/0017-nhan-vat-3d.md) |
| View changes | View Transitions API | Platform | | No package |

Excluded: GSAP, because its license is not OSI-approved. Smooth-scroll libraries, because they interfere with keyboard and assistive scrolling.

Before adding one, check the upstream LICENSE file, pin the version, update `COPYRIGHT.md` and the README, and write an ADR for a new technology.

## 13. Pre-finish checklist

- [ ] Only the variables from section 3 are used.
- [ ] The screen matches a template in section 10.
- [ ] Each area has at most one primary button.
- [ ] Loading, empty and error states exist.
- [ ] No horizontal overflow at 390px, and the screen works with a keyboard.
- [ ] Text pairs appear in section 9 and none is on the failing list.
- [ ] `prefers-reduced-motion` is respected.
- [ ] Status uses text and an icon, not color alone.
- [ ] No citizen-facing points, streaks or emoji.
