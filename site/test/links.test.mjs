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
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const siteRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(siteRoot, 'out');
const repoRoot = join(siteRoot, '..');
// The build and this test must run with the same BASE_PATH.
const basePath = process.env.BASE_PATH ?? '';
const BLOB = /^https:\/\/github\.com\/ttadev24\/VNeGov\/(?:blob|tree)\/main\/(.+)$/;
const SCHEME = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

const htmlFiles = (dir) =>
  readdirSync(dir, { recursive: true })
    .filter((name) => name.endsWith('.html'))
    .sort();

const decodeEntities = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'");

// Page URL path of an exported file: docs/a/index.html is /docs/a/, docs/a.html is /docs/a.
const urlOf = (file) => '/' + (file.endsWith('index.html') ? file.slice(0, -'index.html'.length) : file.slice(0, -'.html'.length));

function resolveHref(href, pageUrl) {
  const path = href.replace(/[?#].*$/, '');
  if (path.startsWith('/')) return path;
  const dir = pageUrl.endsWith('/') ? pageUrl : posix.dirname(pageUrl) + '/';
  return posix.join(dir, path);
}

const isFile = (p) => existsSync(join(out, p)) && statSync(join(out, p)).isFile();
const exported = (urlPath) => {
  const rel = decodeURIComponent(urlPath.slice(1));
  return [rel, join(rel, 'index.html'), `${rel}.html`].some((p) => p !== '' && isFile(p));
};

test('every internal link of the built site reaches an exported file, every repo link a file in the repo', (t) => {
  if (!existsSync(out)) return t.skip('no out/ yet: run npm run build first');
  const broken = [];
  let internal = 0;
  let repo = 0;
  for (const file of htmlFiles(out)) {
    const html = readFileSync(join(out, file), 'utf8');
    for (const [, tag] of html.matchAll(/<((?:a|link)\b[^>]*)>/g)) {
      // A preconnect hint names an origin to warm up, not a page to open.
      if (/\srel="(?:preconnect|dns-prefetch)"/.test(tag)) continue;
      const raw = /\shref="([^"]*)"/.exec(tag)?.[1];
      if (raw === undefined) continue;
      const href = decodeEntities(raw);
      const blob = BLOB.exec(href);
      if (blob) {
        repo++;
        const target = decodeURIComponent(blob[1].replace(/[?#].*$/, ''));
        if (!existsSync(join(repoRoot, target))) broken.push(`${file}: ${href} is not in the repo`);
        continue;
      }
      if (SCHEME.test(href) || href.startsWith('#') || href === '') continue;
      internal++;
      const target = resolveHref(href, urlOf(file));
      if (basePath && !(target === basePath || target.startsWith(`${basePath}/`))) {
        broken.push(`${file}: ${href} is outside the base path ${basePath}`);
        continue;
      }
      if (!exported(target.slice(basePath.length) || '/')) broken.push(`${file}: ${href} has no exported file`);
    }
  }
  assert.deepEqual(broken, []);
  assert.ok(internal > 100, `only ${internal} internal links found`);
  assert.ok(repo > 0, 'no link to a repository file found');
});
