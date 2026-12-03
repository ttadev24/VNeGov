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
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'out');
// The build and this test must run with the same BASE_PATH.
const basePath = process.env.BASE_PATH ?? '';

const read = (path) => readFileSync(join(out, path), 'utf8');

test('the home page loads its assets under the base path', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  assert.ok(read('index.html').includes(`${basePath}/_next/`));
});

// React splits text nodes with comments and the headline wraps a word in markup, so match on visible text.
const visibleText = (html) =>
  html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

test('the home page shows the headline and the setup command', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const text = visibleText(read('index.html'));
  assert.ok(text.includes('Hỏi một câu.'));
  assert.ok(text.includes('Có căn cứ từng con số'));
  assert.ok(text.includes('./scripts/init-env.sh'));
});

// The page must read before JavaScript runs, so the scripted chat ships in its end state.
test('the home page holds the ask demo answer and the closed loop in its HTML', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const homeJson = join(out, '..', '.generated', 'home.json');
  if (!existsSync(homeJson)) return t.skip('no .generated/home.json yet: run npm run sync first');
  const home = JSON.parse(readFileSync(homeJson, 'utf8'));
  const text = visibleText(read('index.html'));
  assert.ok(text.includes('Kịch bản minh hoạ'));
  assert.ok(text.includes('4.000 đ/bản'));
  assert.ok(text.includes('03 ngày làm việc'));
  assert.ok(text.includes(home.ask.quoteDeadline));
  for (const doc of home.ask.docs) assert.ok(text.includes(doc), doc);
  assert.ok(text.includes('Điều 2 khoản 1 NĐ 123/2015'));
  assert.ok(text.includes(home.ask.quoteDocs.slice(0, 120)));
  assert.ok(text.includes(`/id/law/${home.ask.feeLawId}`));
  assert.ok(text.includes('Bốn mắt'));
});

// Ward data also travels in the page's script payload, so script bodies are dropped before matching.
test('the home page shows the ward merge and the architecture diagram in its HTML', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const text = visibleText(read('index.html').replace(/<script\b[\s\S]*?<\/script>/g, ''));
  assert.ok(text.includes('441 phường cũ thành 168'));
  assert.ok(text.includes('168 phường, xã, đặc khu mới'));
  assert.ok(text.includes('Kể cả huyện Côn Đảo, nay là đặc khu Côn Đảo.'));
  assert.ok(text.includes('Apache APISIX :9080'));
});

// The strip is in the HTML twice (the second copy is aria-hidden), so the logos are matched, not counted.
test('the home page shows the open-source logos in their brand colours', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const html = read('index.html');
  assert.ok(html.includes('aria-label="Keycloak"'));
  assert.ok(html.includes('fill="#4169E1"'));
  // Logos whose brand colour is black take the ink.
  assert.ok(html.includes('fill="currentColor"'));
  assert.ok(!html.includes('fill="#000000"'));
});

// Every command and variable the install block shows is the README's own, so a README change that drops one fails here.
const README_STRINGS = [
  './scripts/init-env.sh',
  'docker compose up -d',
  './scripts/smoke.sh',
  'ANTHROPIC_API_KEY',
  'PAPER_PROVIDER=anthropic',
  'LLM_PROVIDER=ollama',
  'PAPER_PROVIDER=local',
  'Khoảng 12 GB RAM',
  'pipx run reuse lint',
];

test('the home page shows the install block, the contribute cards and the footer in its HTML', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const homeJson = join(out, '..', '.generated', 'home.json');
  if (!existsSync(homeJson)) return t.skip('no .generated/home.json yet: run npm run sync first');
  const home = JSON.parse(readFileSync(homeJson, 'utf8'));
  const readme = readFileSync(join(out, '..', '..', 'README.md'), 'utf8');
  const html = read('index.html').replace(/<script\b[\s\S]*?<\/script>/g, '');
  const text = visibleText(html);
  // A variable's name is coloured apart from its value, so these are matched with the tags simply dropped.
  const flat = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '');
  for (const s of README_STRINGS) {
    assert.ok(readme.includes(s), `README no longer has "${s}"`);
    assert.ok(flat.includes(s), s);
  }
  assert.ok(text.includes('bug_report.yml'));
  assert.ok(text.includes('reuse lint'));
  for (const name of [...home.issueTemplates, ...home.workflows]) assert.ok(text.includes(name), name);
  assert.ok(text.includes(`${home.adrs.length} quyết định kiến trúc`));
  for (const num of ['0041', '0029', '0027', '0001']) {
    const adr = home.adrs.find((a) => a.num === num);
    assert.ok(text.includes(`ADR ${num} ${adr.title}`), num);
  }
});

// The sections are the page's main content; the footer is a landmark of its own after them.
test('the home page holds its sections in a main landmark and its footer after it', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const html = read('index.html').replace(/<script\b[\s\S]*?<\/script>/g, '');
  const main = html.indexOf('<main');
  const mainEnd = html.indexOf('</main>');
  assert.ok(main > 0 && main < html.indexOf('id="top"'), 'the hero is not inside <main>');
  assert.ok(html.indexOf('id="dong-gop"') < mainEnd, 'the contribute section is not inside <main>');
  assert.ok(html.indexOf('<footer') > mainEnd, 'the footer is not after </main>');
});

// Links in the contribute cards and the footer go to exported pages, under the base path.
test('the contribute and footer links resolve to exported pages', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const html = read('index.html');
  const start = html.indexOf('id="dong-gop"');
  assert.ok(start > 0, 'section #dong-gop is missing');
  const hrefs = [...html.slice(start).matchAll(/href="([^"#]+)"/g)].map((m) => m[1]);
  const internal = hrefs.filter((href) => href.startsWith('/') && !href.startsWith('/_next/'));
  assert.ok(internal.length >= 5, 'expected the CONTRIBUTING link and the footer doc links');
  for (const href of internal) {
    assert.ok(href.startsWith(`${basePath}/`), href);
    const path = href.slice(basePath.length);
    assert.ok(existsSync(join(out, path, 'index.html')), `${href} has no exported page`);
  }
});

// The site is Vietnamese only, so the Fumadocs chrome is translated too.
const ADR_PAGE = 'docs/adr/0001-keycloak/index.html';
const withoutScripts = (html) => html.replace(/<script\b[\s\S]*?<\/script>/g, '');

test('the docs pages show the Fumadocs chrome in Vietnamese', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const html = withoutScripts(read(ADR_PAGE));
  assert.ok(visibleText(html).includes('Trên trang này'));
  for (const english of ['On this page', 'aria-label="Open Search"', 'aria-label="Collapse Sidebar"']) {
    assert.ok(!html.includes(english), english);
  }
});

// The site has one light theme: no page offers a switch to another.
test('no page has a theme switch', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  for (const page of ['index.html', ADR_PAGE]) {
    const html = withoutScripts(read(page));
    for (const label of ['Toggle Theme', 'Chuyển sang nền tối', 'data-theme-toggle']) {
      assert.ok(!html.includes(label), `${page}: ${label}`);
    }
  }
});

test('the docs theme uses the brand red as its primary colour', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const dir = join(out, '_next', 'static');
  const css = readdirSync(dir, { recursive: true })
    .filter((name) => name.endsWith('.css'))
    .map((name) => readFileSync(join(dir, name), 'utf8'))
    .join('');
  assert.match(css, /--color-fd-primary:\s*#c81e1e/i);
});

// GitHub Pages serves out/404.html for any unknown path, so it must be Vietnamese and link back under the base path.
test('the 404 page is Vietnamese and links back to the home page and the docs', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const html = withoutScripts(read('404.html'));
  assert.ok(visibleText(html).includes('Không tìm thấy trang này'));
  assert.ok(!html.includes('This page could not be found'));
  assert.ok(html.includes(`href="${basePath}/"`));
  assert.ok(html.includes(`href="${basePath}/docs/"`));
});

// The description is README's one-line summary, so a README change that rewords it fails here.
const SITE_DESCRIPTION =
  'Bài dự thi OLP Phần mềm Nguồn mở 2026: Xây dựng Hệ điều hành Chuyển đổi số bằng Công nghệ Lõi nguồn mở.';

test('the home page has a title and a description, and docs pages keep their own titles', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const readme = readFileSync(join(out, '..', '..', 'README.md'), 'utf8');
  assert.ok(readme.replaceAll('*', '').includes(SITE_DESCRIPTION), 'README no longer has the summary line');
  const home = read('index.html');
  assert.ok(home.includes('<title>VNeGov: tài liệu</title>'));
  assert.ok(home.includes(`<meta name="description" content="${SITE_DESCRIPTION}"/>`));
  assert.ok(read(ADR_PAGE).includes('<title>ADR 0001: Keycloak cho định danh và SSO | VNeGov</title>'));
});

test('the docs index is exported', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  assert.ok(existsSync(join(out, 'docs', 'index.html')));
});

test('the static search index is exported as JSON', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const file = ['api/search/index.html', 'api/search'].find((p) => existsSync(join(out, p)));
  assert.ok(file, 'out/api/search is missing');
  assert.doesNotThrow(() => JSON.parse(read(file)));
});

// The lotus is copied into the site (it imports nothing from app/), so a change to its shape fails here.
const MARK_CORE = 'M40 52C25 37 29 15 40 2c11 13 15 35 0 50Z';

test('the VNeGov lotus mark is in the home and docs navigation', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  assert.ok(read('index.html').includes(MARK_CORE));
  assert.ok(read('docs/index.html').includes(MARK_CORE));
});

test('the favicon is exported and linked under the base path', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  assert.ok(existsSync(join(out, 'icon.svg')));
  for (const page of ['index.html', 'docs/index.html']) {
    const icon = read(page).match(/<link rel="icon" href="([^"]+)"/);
    assert.ok(icon, `${page} has no icon link`);
    assert.ok(icon[1].startsWith(`${basePath}/icon.svg`), icon[1]);
  }
});
