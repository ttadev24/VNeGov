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
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { adrStatus, rewriteLinks, splitTitle, stripLicenseHeader, toPage } from './convert.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

test('stripLicenseHeader removes the license block of the real CONTEXT.md', () => {
  const md = readFileSync(join(root, 'CONTEXT.md'), 'utf8');
  assert.ok(md.startsWith('<!--'));
  const out = stripLicenseHeader(md);
  assert.equal(out.split('\n')[0], '# VNeGov – Bảng thuật ngữ');
  assert.ok(!out.includes('Apache License'));
});

test('stripLicenseHeader keeps a leading comment that is not the license', () => {
  const md = '<!-- note -->\n# T\n';
  assert.equal(stripLicenseHeader(md), md);
});

test('stripLicenseHeader leaves a file without a leading comment alone', () => {
  assert.equal(stripLicenseHeader('# T\n\nbody\n'), '# T\n\nbody\n');
});

test('splitTitle takes the first H1 and returns the rest as body', () => {
  const { title, body } = splitTitle('# Tiêu đề\n\nĐoạn một.\n\n## Mục\n');
  assert.equal(title, 'Tiêu đề');
  assert.equal(body, 'Đoạn một.\n\n## Mục\n');
});

test('splitTitle ignores a # line inside a code fence', () => {
  const { title } = splitTitle('```sh\n# comment\n```\n\n# Real\n');
  assert.equal(title, 'Real');
});

test('splitTitle throws when there is no H1', () => {
  assert.throws(() => splitTitle('## only h2\n'), /title/i);
});

test('adrStatus: plain acceptance is accepted', () => {
  assert.equal(adrStatus('# ADR\n\nTrạng thái: chấp nhận.\n'), 'accepted');
});

test('adrStatus: replaced outright is superseded', () => {
  const md = '# ADR\n\nTrạng thái: Đã thay bởi [ADR 0025](0025-luong-moi.md). Lý do: bỏ.\n';
  assert.equal(adrStatus(md), 'superseded');
});

test('adrStatus: narrowed or partly replaced is partial', () => {
  const narrowed = 'Trạng thái: chấp nhận, đã thu hẹp bởi [ADR 0025](0025-luong-moi.md). Phần khoá bị bỏ.\n';
  const partly = 'Trạng thái: chấp nhận. Phần luồng (...) Đã thay bởi [ADR 0025](0025-luong-moi.md): bỏ.\n';
  assert.equal(adrStatus(narrowed), 'partial');
  assert.equal(adrStatus(partly), 'partial');
});

test('adrStatus: replacing part of another ADR keeps this one accepted', () => {
  assert.equal(adrStatus('Trạng thái: chấp nhận. Thay phần chọn mô hình của ADR 0006.\n'), 'accepted');
});

test('adrStatus throws on a missing or unknown status line', () => {
  assert.throws(() => adrStatus('# ADR\n\nKhông có dòng trạng thái.\n'), /status/i);
  assert.throws(() => adrStatus('Trạng thái: nháp.\n'), /status/i);
});

const links = {
  from: 'docs/adr/0028-tri-thuc-json-ld.md',
  published: new Map([['docs/adr/0025-luong-moi.md', '/docs/adr/0025-luong-moi']]),
  blobBase: 'https://github.com/ttadev24/VNeGov/blob/main',
};

test('rewriteLinks points a published sibling at its docs URL', () => {
  assert.equal(rewriteLinks('[x](0025-luong-moi.md)', links), '[x](/docs/adr/0025-luong-moi)');
});

test('rewriteLinks keeps the anchor of a published target', () => {
  assert.equal(rewriteLinks('[x](0025-luong-moi.md#phan-2)', links), '[x](/docs/adr/0025-luong-moi#phan-2)');
});

test('rewriteLinks sends an unpublished file to GitHub, keeping the anchor', () => {
  assert.equal(
    rewriteLinks('[x](../design/a.md#muc-2)', links),
    '[x](https://github.com/ttadev24/VNeGov/blob/main/docs/design/a.md#muc-2)',
  );
});

test('rewriteLinks accepts a blobBase with a trailing slash', () => {
  const out = rewriteLinks('[x](../design/a.md)', { ...links, blobBase: links.blobBase + '/' });
  assert.equal(out, '[x](https://github.com/ttadev24/VNeGov/blob/main/docs/design/a.md)');
});

test('rewriteLinks leaves absolute URLs, anchors and mailto alone', () => {
  const md = '[a](https://example.org/x) [b](#neo) [c](mailto:a@b.vn) [d](http://x.y/z.md)';
  assert.equal(rewriteLinks(md, links), md);
});

test('rewriteLinks leaves code fences and inline code alone', () => {
  const md = '```md\n[x](0025-luong-moi.md)\n```\n\nSee `[x](0025-luong-moi.md)` and [y](0025-luong-moi.md).\n';
  const out = rewriteLinks(md, links);
  assert.ok(out.includes('```md\n[x](0025-luong-moi.md)\n```'));
  assert.ok(out.includes('`[x](0025-luong-moi.md)`'));
  assert.ok(out.includes('[y](/docs/adr/0025-luong-moi)'));
});

test('rewriteLinks resolves a link written from the repo root', () => {
  const out = rewriteLinks('[x](docs/adr/0025-luong-moi.md)', { ...links, from: 'CONTRIBUTING.md' });
  assert.equal(out, '[x](/docs/adr/0025-luong-moi)');
});

test('toPage writes a frontmatter that survives quotes, colons and backslashes', () => {
  const page = toPage({ title: 'Kịch bản "demo": a\\b', description: 'Đã chấp nhận', body: 'Nội dung\n' });
  assert.equal(
    page,
    '---\ntitle: "Kịch bản \\"demo\\": a\\\\b"\ndescription: "Đã chấp nhận"\n---\n\nNội dung\n',
  );
});

test('toPage omits the description when there is none', () => {
  assert.equal(toPage({ title: 'T', body: 'B\n' }), '---\ntitle: "T"\n---\n\nB\n');
});
