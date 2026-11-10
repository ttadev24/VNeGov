// ============================================================================
// VNeGov — Chính Quyền Số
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
const legacy = read('../app/legacy.css')
const layout = read('../app/layout.js')
const components = read('../app/components.css')
const portal = read('../app/portal.css')
const shell = read('../app/shell.css')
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

test('globals.css declares the layer order first', () => {
  assert.match(strip(globals).trim(), /^@layer reset, tokens, legacy, base, components, screens;/)
})

// DESIGN.md sits at the repository root, outside the Docker build context of app/: the image build skips this check, CI runs it.
test('tokens.css declares every token of DESIGN.md section 3', { skip: !design && 'DESIGN.md is not in this checkout' }, () => {
  const names = designTokens()
  assert.ok(names.length > 50, 'DESIGN.md token block was not found')
  const have = defined(tokens)
  assert.deepEqual(names.filter((n) => !have.has(n)), [])
})

test('legacy.css redefines no token of tokens.css', () => {
  const have = defined(tokens)
  assert.deepEqual([...defined(legacy)].filter((n) => have.has(n)), [])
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

test('every var() used in legacy.css is defined in legacy.css, tokens.css or a component style', () => {
  const known = new Set([...defined(legacy), ...defined(tokens), ...setByScripts()])
  assert.deepEqual([...used(legacy)].filter((n) => !known.has(n)), [])
})

test('legacy.css is one @layer legacy block and Fraunces is gone', () => {
  assert.match(legacy, /^@layer legacy \{/m)
  assert.doesNotMatch(layout + pkg, /fraunces/i)
})

test('components.css is one @layer components block with no literal color, radius or shadow', () => {
  assert.match(components, /^@layer components \{/m)
  const body = strip(components)
  assert.doesNotMatch(body, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  assert.doesNotMatch(body, /border-radius:\s*\d/)
  assert.doesNotMatch(body, /box-shadow:\s*\d/)
})

test('portal.css is one @layer screens block with no literal color, radius or shadow', () => {
  assert.match(portal, /^@layer screens \{/m)
  const body = strip(portal)
  assert.doesNotMatch(body, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  assert.doesNotMatch(body, /border-radius:\s*\d/)
  assert.doesNotMatch(body, /box-shadow:\s*\d/)
})

// A stylesheet with an unclosed comment or brace breaks the Next.js build; a cheap check keeps it out of a commit.
const balanced = (css) => {
  const opens = (css.match(/\/\*/g) ?? []).length
  const closes = (css.match(/\*\//g) ?? []).length
  const body = strip(css).replace(/(['"])(?:\\.|(?!\1).)*\1/g, '')
  return opens === closes && (body.match(/\{/g) ?? []).length === (body.match(/\}/g) ?? []).length
}

test('every stylesheet of web/app closes its comments and braces', () => {
  for (const file of readdirSync(new URL('../app/', import.meta.url)).filter((f) => f.endsWith('.css'))) {
    assert.ok(balanced(read(`../app/${file}`)), file)
  }
})

// components and screens come after legacy, so a new rule on a class an old screen still uses wins over it whatever its
// specificity. Until a screen is redone, new styles use their own names; the shell only re-places three old bars on purpose.
const SHELL_OVERRIDES = new Set(['.elderly', '.elderly-switch', '.support-bar'])
const selectors = (css) => new Set([...strip(css).matchAll(/[.#][a-zA-Z][\w-]*/g)].map((m) => m[0]))

test('new stylesheets style no class or id that legacy.css styles, except the shell overrides', () => {
  const old = selectors(legacy)
  for (const file of ['components.css', 'shell.css', 'portal.css']) {
    const css = strip(read(`../app/${file}`)).replace(/#app:has\(> \.shell\)/g, '')
    const clash = [...selectors(css)].filter((s) => old.has(s) && !SHELL_OVERRIDES.has(s) && !/^\.(css|md|com|org|apache)$/.test(s))
    assert.deepEqual(clash, [], file)
  }
})

// The web client is built into static files; its libraries are build-time only, so `npm prune --omit=dev` keeps them out of the image.
test('the web-only libraries are devDependencies', () => {
  const { dependencies = {}, devDependencies = {} } = JSON.parse(pkg)
  for (const name of ['radix-ui', '@phosphor-icons/react', '@fontsource/jetbrains-mono', '@fontsource/be-vietnam-pro', 'next', 'react']) {
    assert.ok(name in devDependencies && !(name in dependencies), name)
  }
})

// The phone bar lays out one column per citizen tab; a fixed count let a fourth tab wrap to a second row.
test('the bottom bar has a column for every citizen tab', async () => {
  const { CITIZEN_TABS } = await import('./nav.js')
  const rule = strip(shell).match(/\.bottom-bar \{[^}]*\}/g).join(' ')
  const fixed = rule.match(/grid-template-columns:\s*repeat\((\d+)/)
  if (fixed) assert.equal(Number(fixed[1]), CITIZEN_TABS.length)
  else assert.match(rule, /grid-auto-flow:\s*column/)
})
