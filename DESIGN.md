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

- **Notice strip:** top of the page, 33px, `--cream-100`, 13px at weight 600, `--ink-700`, 1px `--ink-200` bottom border. It carries the test data notice and the "Xem như ngày" date control.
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
| Sắp hết hạn (due soon), Chưa thẩm định (not reviewed), Do AI đọc (read by AI) | `--warning-700` on `--warning-50` |
| Quá hạn (overdue), Không hợp lệ (invalid) | `--brand-600` on `--brand-50` |
| Dữ liệu thử (test data), Mô phỏng (simulated) | `--info-700` on `--info-50` |

Every screen has loading (skeletons in the final layout), empty (one sentence and one action) and error (what happened and how to fix it) states.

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
| White | `--brand-500` | 5.74 | Primary button |
| White | `--success-700` | 5.48 | Success button |
| `--success-700` | `--success-50` | 5.21 | Status |
| `--warning-700` | `--warning-50` | 4.83 | Status |
| `--info-700` | `--info-50` | 5.84 | Status |
| `--ink-900` | `--warning-400` | 10.63 | Warning seal |

These fail AA, so never use them for text:

- `--ink-400` on white: 2.54.
- White on `--brand-400`: 2.83. Button hover uses `--brand-600`.
- White on `--success-600`: 3.77. Success buttons use `--success-700`.
- `--warning-600` on white: 3.19. Warning text uses `--warning-700`.

Also:

- Focus ring: 2px `--ring`, 2px offset, on every interactive element.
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
| My cases | `.card-soft` rows, progress ring, path of steps, deadline chip; a guest's rows carry the "Dữ liệu thử" status |
| Work queue | Table in a `.card`, deadline clocks readable from a distance, one red action per row |
| Service workshop | Three columns in an app frame, seals as flow steps, time budget bar in status colors |
| Procedure store | Card grid of packages, chips for signer and review |
| Operations dashboard | Stat blocks, ranking, dot map with an alternative table |
| Verification page | One centered card, a large seal with `stamp`, status with icon and text |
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
