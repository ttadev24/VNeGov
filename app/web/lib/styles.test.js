// ============================================================================
// VNeGov — Trợ Lý Thủ Tục Số
// Copyright (C) 2026  HUTECH-FOSS 2026
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0
// For more information, visit: https://github.com/ttadev24/VNeGov
// ============================================================================
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync } from 'node:fs'

const read = (path) => {
  const url = new URL(path, import.meta.url)
  return existsSync(url) ? readFileSync(url, 'utf8') : ''
}
const globals = read('../app/globals.css')
const tokens = read('../app/tokens.css')
const layout = read('../app/layout.js')
const components = read('../app/components.css')
const shell = read('../app/shell.css')
const SCREENS = readdirSync(new URL('../app/screens/', import.meta.url)).filter((f) => f.endsWith('.css')).map((f) => `screens/${f}`)
const pkg = read('../../package.json')
const design = read('../../../DESIGN.md')

const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const defined = (css) => new Set([...strip(css).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))
const used = (css) => new Set([...strip(css).matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]))
// Every name declared in the first css block under "## 3. Tokens" of DESIGN.md.
const designTokens = () => {
  const section = design.split('## 3. Tokens')[1] ?? ''
  const block = section.split('```css')[1]?.split('```')[0] ?? ''
  return [...defined(block)]
}

test('globals.css declares the layer order first, without the retired legacy layer', () => {
  assert.match(strip(globals).trim(), /^@layer reset, tokens, base, components, screens;/)
})

// DESIGN.md sits at the repository root, outside the Docker build context of app/: the image build skips this check, CI runs it.
test('tokens.css declares every token of DESIGN.md section 3', { skip: !design && 'DESIGN.md is not in this checkout' }, () => {
  const names = designTokens()
  assert.ok(names.length > 50, 'DESIGN.md token block was not found')
  const have = defined(tokens)
  assert.deepEqual(names.filter((n) => !have.has(n)), [])
})

// The block of DESIGN.md is the copy people read; the stylesheet must hold it word for word.
test('tokens.css holds the :root block of DESIGN.md section 3 word for word', { skip: !design && 'DESIGN.md is not in this checkout' }, () => {
  const block = (design.split('## 3. Tokens')[1] ?? '').split('```css')[1]?.split('```')[0]?.trim() ?? ''
  assert.ok(block.startsWith(':root {'), 'DESIGN.md token block was not found')
  assert.ok(tokens.includes(block))
})

// DESIGN.md section 3: one light theme, whatever the device asks for.
test('no stylesheet defines a dark theme', () => {
  const sheets = readdirSync(new URL('../app/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.css'))
  assert.ok(sheets.length > 0)
  assert.deepEqual(sheets.filter((f) => read(`../app/${f}`).includes('prefers-color-scheme')), [])
})

// Custom properties that components set in a style object, such as style={{ '--dot-ms': '400ms' }}.
const setByScripts = () => {
  const names = new Set()
  for (const dir of ['../app/', '../components/']) {
    for (const file of readdirSync(new URL(dir, import.meta.url), { recursive: true })) {
      if (!file.endsWith('.js')) continue
      for (const m of read(dir + file).matchAll(/['"](--[\w-]+)['"]/g)) names.add(m[1])
    }
  }
  return names
}

test('every var() used by a stylesheet is defined in tokens.css, in the stylesheet or by a component style', () => {
  const sheets = ['base.css', 'components.css', 'shell.css', ...SCREENS.map((f) => f)]
  const known = new Set([...defined(tokens), ...setByScripts(), ...sheets.flatMap((f) => [...defined(read(`../app/${f}`))])])
  // Radix sets this one on the popover it positions.
  known.add('--radix-popover-trigger-width')
  // pdf.js sets these on the text layer of the A4 sheet.
  for (const n of ['--min-font-size', '--font-height', '--rotate', '--scale-x']) known.add(n)
  for (const f of sheets) assert.deepEqual([...used(read(`../app/${f}`))].filter((n) => !known.has(n)), [], f)
})

test('legacy.css is gone and Fraunces with it', () => {
  assert.equal(existsSync(new URL('../app/legacy.css', import.meta.url)), false)
  assert.doesNotMatch(layout + pkg, /fraunces|legacy\.css/i)
})

test('components.css is one @layer components block with no literal color, radius or shadow', () => {
  assert.match(components, /^@layer components \{/m)
  const body = strip(components)
  assert.doesNotMatch(body, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  assert.doesNotMatch(body, /border-radius:\s*\d/)
  assert.doesNotMatch(body, /box-shadow:\s*\d/)
})

const noLiterals = (css) => {
  const body = strip(css)
  assert.doesNotMatch(body, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  assert.doesNotMatch(body, /border-radius:\s*\d/)
  assert.doesNotMatch(body, /box-shadow:\s*\d/)
}

test('every screens/*.css is one @layer screens block with no literal color, radius or shadow', () => {
  assert.ok(SCREENS.length >= 4, SCREENS.join())
  for (const f of SCREENS) {
    const css = read(`../app/${f}`)
    assert.equal((strip(css).match(/^@layer /gm) ?? []).length, 1, f)
    assert.match(css, /^@layer screens \{/m, f)
    noLiterals(css)
  }
})

// A stylesheet with an unclosed comment or brace breaks the Next.js build; a cheap check keeps it out of a commit.
const balanced = (css) => {
  const opens = (css.match(/\/\*/g) ?? []).length
  const closes = (css.match(/\*\//g) ?? []).length
  const body = strip(css).replace(/(['"])(?:\\.|(?!\1).)*\1/g, '')
  return opens === closes && (body.match(/\{/g) ?? []).length === (body.match(/\}/g) ?? []).length
}

test('every stylesheet of web/app closes its comments and braces', () => {
  const top = readdirSync(new URL('../app/', import.meta.url)).filter((f) => f.endsWith('.css'))
  for (const file of [...top, ...SCREENS]) assert.ok(balanced(read(`../app/${file}`)), file)
})

// The web client is built into static files; its libraries are build-time only, so `npm prune --omit=dev` keeps them out of the image.
test('the web-only libraries are devDependencies', () => {
  const { dependencies = {}, devDependencies = {} } = JSON.parse(pkg)
  for (const name of ['radix-ui', '@phosphor-icons/react', '@fontsource/jetbrains-mono', '@fontsource/be-vietnam-pro', 'next', 'react']) {
    assert.ok(name in devDependencies && !(name in dependencies), name)
  }
})

// The phone bar lays out one column per public entry; a fixed count let a fourth tab wrap to a second row.
test('the bottom bar has a column for every public entry', async () => {
  const { PUBLIC_NAV } = await import('./nav.js')
  const rule = strip(shell).match(/\.bottom-bar \{[^}]*\}/g).join(' ')
  const fixed = rule.match(/grid-template-columns:\s*repeat\((\d+)/)
  if (fixed) assert.equal(Number(fixed[1]), PUBLIC_NAV.length)
  else assert.match(rule, /grid-auto-flow:\s*column/)
})

// DESIGN.md sections 2, 4 and 7: the public bar is one row, its type is on the scale, and "Chữ lớn" keeps its words on a phone.
const SCALE = [12, 13, 14, 15, 17, 20, 24, 34, 52]
const rules = (css, selector) => [...strip(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].split(',').some((s) => s.trim() === selector)).map((m) => m[2])

test('the public top bar never wraps to a second row', () => {
  const bar = rules(shell, '.top-bar')
  assert.ok(bar.length > 0, '.top-bar rule not found')
  for (const body of bar) assert.doesNotMatch(body, /flex-wrap:\s*wrap/)
})

test('the menu items of the top bar keep the shared focus ring', () => {
  for (const body of rules(shell, '.head-item')) assert.doesNotMatch(body, /outline:\s*none/)
})

test('the "Chữ lớn" label is never hidden', () => {
  for (const m of strip(shell).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/display:\s*none/.test(m[2])) assert.doesNotMatch(m[1], /head-big/, m[1].trim())
  }
})

test('every font size of shell.css is on the type scale', () => {
  const sizes = [...strip(shell).matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]))
  assert.ok(sizes.length > 10, 'no font sizes found')
  assert.deepEqual(sizes.filter((n) => !SCALE.includes(n)), [])
})

// DESIGN.md section 5, Button: one button system, drawn by components.css only.
const TOP_SHEETS = readdirSync(new URL('../app/', import.meta.url)).filter((f) => f.endsWith('.css'))
const ALL_SHEETS = [...TOP_SHEETS, ...SCREENS]
const selectors = (css) => [...strip(css).matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim()).filter((s) => !s.startsWith('@'))
const webScripts = () => ['../app/', '../components/'].flatMap((dir) => readdirSync(new URL(dir, import.meta.url), { recursive: true })
  .filter((f) => f.endsWith('.js') && !f.endsWith('.test.js')).map((f) => [dir + f, read(dir + f)]))
// The class words a component writes: every string literal inside a className attribute, split on spaces.
const classWords = (src) => {
  const words = []
  for (const m of src.matchAll(/className=/g)) {
    let i = m.index + 'className='.length
    let expr
    if (src[i] === '"' || src[i] === "'") expr = src.slice(i, src.indexOf(src[i], i + 1) + 1)
    else if (src[i] === '{') {
      let depth = 0
      const start = i
      for (; i < src.length; i++) {
        if (src[i] === '{') depth++
        else if (src[i] === '}' && --depth === 0) break
      }
      expr = src.slice(start, i + 1)
    } else continue
    for (const s of expr.matchAll(/'([^']*)'|"([^"]*)"|`([^`]*)`/g)) {
      words.push(...(s[1] ?? s[2] ?? s[3]).replace(/\$\{[^}]*\}/g, ' ').split(/\s+/).filter(Boolean))
    }
  }
  return words
}
const OLD_BUTTONS = ['primary', 'secondary', 'link', 'ghost']

test('.btn is 44px high with the small radius and 15px/600 text', () => {
  const body = rules(components, '.btn').join(' ')
  assert.match(body, /min-height:\s*44px/)
  assert.match(body, /border-radius:\s*var\(--r-sm\)/)
  assert.match(body, /font:\s*600 15px/)
})

test('the danger button is an accent outline and there is no success button', () => {
  const body = rules(components, '.btn-danger').join(' ')
  assert.match(body, /border-color:\s*var\(--accent\)/)
  assert.doesNotMatch(body, /background:\s*var\(--accent\)/)
  for (const f of ALL_SHEETS) assert.doesNotMatch(strip(read(`../app/${f}`)), /\.btn-success/, f)
})

test('no stylesheet draws a button with the old classes', () => {
  const old = new RegExp(`\\.(${OLD_BUTTONS.join('|')})(?![\\w-])`)
  for (const f of ALL_SHEETS) for (const s of selectors(read(`../app/${f}`))) assert.doesNotMatch(s, old, `${f}: ${s}`)
})

test('no component writes the old button classes', () => {
  for (const [file, src] of webScripts()) {
    assert.deepEqual(classWords(src).filter((w) => OLD_BUTTONS.includes(w)), [], file)
  }
})

test('a button in Chữ lớn is 64px high and keeps the small radius', () => {
  const body = rules(read('../app/screens/large.css'), '.large-text .btn').join(' ')
  assert.match(body, /min-height:\s*64px/)
  assert.match(body, /border-radius:\s*var\(--r-sm\)/)
})

// The dialog sits in the page body, outside `.large-text`, so Chữ lớn reaches it through its own data-size flag.
test('the officer dialog is full screen in Chữ lớn with 64px controls', () => {
  const css = read('../app/screens/large.css')
  const box = rules(css, '.officer-dialog[data-size="lg"]').join(' ')
  assert.match(box, /width:\s*100%/)
  // A viewport length is divided by the page zoom (DESIGN.md section 4, Scale), which is 1 in Chữ lớn.
  assert.match(box, /height:\s*(100dvh|calc\(100dvh \/ var\(--zoom\)\))/)
  assert.match(box, /max-width:\s*none/)
  assert.match(box, /font-size:\s*20px/)
  // `rules` splits a selector at its commas, so the :is() lists are read straight from the text.
  assert.match(css, /\.officer-dialog\[data-size="lg"\] :is\(\.btn, \.icon-btn\) \{[^}]*min-height:\s*64px/)
  assert.match(css, /\.officer-dialog\[data-size="lg"\] :is\(textarea, input\) \{[^}]*min-height:\s*64px/)
  assert.doesNotMatch(css, /\.large-text \.officer-mail/)
})

// DESIGN.md sections 3 and 5: one radius scale; cards and chips are drawn once, in components.css.
test('a card has the card radius and no shadow', () => {
  const body = rules(components, '.card').join(' ')
  assert.match(body, /border-radius:\s*var\(--r\)/)
  assert.doesNotMatch(body, /box-shadow/)
})

test('a chip is a 13px/600 pill', () => {
  const body = rules(components, '.chip').join(' ')
  assert.match(body, /font:\s*600 13px/)
  assert.match(body, /border-radius:\s*var\(--pill\)/)
})

test('the retired radius aliases are gone', () => {
  for (const f of ALL_SHEETS) assert.doesNotMatch(strip(read(`../app/${f}`)), /--radius-(sm|card|hero)\b/, f)
})

test('the chip tones are defined in components.css only', () => {
  const tone = /(^|[\s,(>+~])\.(kho-)?chip\[data-tone/
  for (const f of ALL_SHEETS.filter((f) => f !== 'components.css')) {
    for (const s of selectors(read(`../app/${f}`))) assert.doesNotMatch(s, tone, `${f}: ${s}`)
  }
  assert.ok(selectors(components).some((s) => /\.chip\[data-tone='ok'\]/.test(s)))
})

test('a citation link is drawn once, in components.css, with a 44px tap target', () => {
  assert.match(rules(components, '.cite-link').join(' '), /min-height:\s*44px/)
  for (const f of ALL_SHEETS.filter((f) => f !== 'components.css')) {
    for (const s of selectors(read(`../app/${f}`))) assert.doesNotMatch(s, /^\.cite-link|\.check-page \.cite\b/, `${f}: ${s}`)
  }
})

// DESIGN.md section 6: one loading placeholder, one error block, one empty block.
// The css without the blocks of one @media query, so a test can read what applies outside it.
const withoutMedia = (css, query) => {
  let out = strip(css)
  for (let at = out.indexOf(query); at !== -1; at = out.indexOf(query)) {
    const start = out.lastIndexOf('@media', at)
    let i = out.indexOf('{', at)
    for (let depth = 0; i < out.length; i++) {
      if (out[i] === '{') depth++
      else if (out[i] === '}' && --depth === 0) break
    }
    out = out.slice(0, start) + out.slice(i + 1)
  }
  return out
}
const keyframes = (css) => [...strip(css).matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1])

test('one keyframes animates every loading placeholder, and none is a gradient', () => {
  const all = ALL_SHEETS.map((f) => read(`../app/${f}`)).join('\n')
  assert.deepEqual(keyframes(all).filter((k) => /skeleton|shimmer|sk-|paper-pulse/.test(k)), ['skeleton-pulse'])
  for (const m of strip(all).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/skeleton|\[data-state='loading'\]/.test(m[1])) {
      assert.doesNotMatch(m[2], /gradient/, m[1].trim())
      for (const a of m[2].matchAll(/animation:\s*([\w-]+)/g)) assert.equal(a[1], 'skeleton-pulse', m[1].trim())
    }
  }
})

test('the placeholder is a block and pulses only when motion is welcome', () => {
  assert.match(rules(components, '.skeleton').join(' '), /display:\s*block/)
  const still = withoutMedia(components, 'prefers-reduced-motion: no-preference')
  for (const body of rules(still, '.skeleton')) assert.doesNotMatch(body, /animation/)
  assert.match(strip(components), /prefers-reduced-motion: no-preference\)\s*\{[^@]*\.skeleton\s*\{[^}]*animation:\s*skeleton-pulse/)
})

test('the error block reads as an alert in the accent pair', () => {
  const body = rules(components, '.error-block').join(' ')
  assert.match(body, /background:\s*var\(--accent-soft\)/)
  assert.match(body, /color:\s*var\(--accent-ink\)/)
})

test('no page writes "Đang tải…" in place of a placeholder', () => {
  for (const [file, src] of webScripts()) assert.doesNotMatch(src, /['"]Đang tải…['"]|>\s*Đang tải…\s*</, file)
})

// DESIGN.md section 2: page titles 24px, block titles 20px, sub-titles 17px, at the 1.2 heading line height, balanced.
test('base.css sets the three heading sizes of the type scale', () => {
  const base = read('../app/base.css')
  const size = (tag) => rules(base, tag).join(' ').match(/font-size:\s*([\d.]+)px/)?.[1]
  assert.deepEqual(['h1', 'h2', 'h3'].map(size), ['24', '20', '17'])
  const shared = rules(base, 'h1').join(' ')
  assert.match(shared, /line-height:\s*1\.2/)
  assert.match(shared, /text-wrap:\s*balance/)
})

// The Department's column of SoShell and its stylesheet: the shell's class is its own, and so.css loads once for the whole area,
// so the margins do not depend on which page was opened first.
test('the column of SoShell has a class no screen stylesheet redefines', () => {
  assert.match(read('../components/shell/SoShell.js'), /className="so-shell-main"/)
  assert.ok(rules(shell, '.so-shell-main').length > 0)
  for (const f of SCREENS) for (const s of selectors(read(`../app/${f}`))) assert.doesNotMatch(s, /\.so-shell-main\b/, `${f}: ${s}`)
})

test('so.css is imported once, by the layout of the Department area', () => {
  assert.match(read('../app/(so)/layout.js'), /import '\.\.\/screens\/so\.css'/)
  for (const [file, src] of webScripts().filter(([f]) => f.includes('(so)/') && !f.endsWith('(so)/layout.js'))) {
    assert.doesNotMatch(src, /screens\/so\.css/, file)
  }
})

// DESIGN.md section 5, Motion: four places only, transform and opacity only, and all of it off under prefers-reduced-motion.
const ask = read('../app/screens/ask.css')
const motionBlock = (css) => [...strip(css).matchAll(/@media \(prefers-reduced-motion: no-preference\)\s*\{([\s\S]*?\})\s*\}/g)].map((m) => m[1]).join('\n')
const frames = (css, name) => strip(css).match(new RegExp(`@keyframes ${name}\\s*\\{([\\s\\S]*?\\})\\s*\\}`))?.[1] ?? ''
const LAYOUT_PROPS = /(^|[\s;{])(top|left|right|bottom|width|height|margin[\w-]*|padding[\w-]*)\s*:/

test('a new answer fades and rises in with the reveal timing', () => {
  const body = rules(motionBlock(ask), '.msg.ai').join(' ')
  const m = body.match(/animation:\s*([\w-]+)\s+var\(--reveal\)\s+var\(--ease\)/)
  assert.ok(m, `.msg.ai animation: ${body}`)
  const kf = frames(ask, m[1])
  assert.match(kf, /opacity/)
  assert.match(kf, /transform/)
  assert.doesNotMatch(kf, LAYOUT_PROPS)
})

test('an opened folded group comes in with the base timing, by opacity and transform only', () => {
  const body = rules(motionBlock(ask), '.fold[open] .fold-body').join(' ')
  const m = body.match(/animation:\s*([\w-]+)\s+var\(--base\)\s+var\(--ease\)/)
  assert.ok(m, `.fold[open] .fold-body animation: ${body}`)
  assert.doesNotMatch(frames(ask, m[1]), LAYOUT_PROPS)
})

test('a pressed button moves a little', () => {
  assert.match(strip(components), /\.btn:active(:not\(:disabled\))?\s*\{[^}]*transform:/)
})

test('every animation and transition of components.css and ask.css waits for prefers-reduced-motion: no-preference', () => {
  for (const [name, css] of [['components.css', components], ['screens/ask.css', ask]]) {
    const still = withoutMedia(css, 'prefers-reduced-motion: no-preference')
    assert.doesNotMatch(still, /(^|[\s;{])(animation|transition)\s*:/, name)
  }
})

// DESIGN.md section 5, Button: one action has one name, "Chuẩn bị hồ sơ". The newest old name is banned in any letter case and
// split so a search for it finds only real uses.
test('no page names the checklist action by an old name', () => {
  const newest = new RegExp(['lập phiếu', 'chuẩn bị'].join(' '), 'i')
  for (const [file, src] of webScripts()) {
    assert.doesNotMatch(src, /Tính hồ sơ|Xem giấy cần mang/, file)
    assert.doesNotMatch(src, newest, file)
  }
})

// DESIGN.md sections 4 and 7: signed in and in Chữ lớn the public bar still fits one row, and the sticky bar never covers a target.
test('in Chữ lớn the public bar drops sign-out and keeps the menu words on one line', () => {
  assert.match(rules(shell, '.large-text .head-logout').join(' '), /display:\s*none/)
  assert.match(rules(shell, '.large-text .head-link').join(' '), /white-space:\s*nowrap/)
})

test('in Chữ lớn scroll-padding-top is the 65px bar plus 8px', () => {
  assert.match(rules(shell, 'html:has(.large-text)').join(' '), /scroll-padding-top:\s*73px/)
})

// A visually hidden span is placed against its nearest positioned box. Inside a box that scrolls and is not positioned it
// falls out of the scroll and stretches the page, so each box that scrolls such words is positioned itself.
test('the boxes that scroll visually hidden words are positioned', () => {
  for (const [css, selector] of [[read('../app/screens/agent.css'), '.ag-log'], [components, '.wf-chart']]) {
    const found = rules(css, selector)
    assert.ok(found.length > 0, `${selector} rule not found`)
    assert.ok(found.some((body) => /position:\s*relative/.test(body)), selector)
  }
})
