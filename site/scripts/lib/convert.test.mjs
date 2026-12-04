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
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { adrStatus, rewriteLinks, splitTitle, stripLicenseHeader, toPage } from './convert.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

test('stripLicenseHeader removes the license block of the real docs/thuat-ngu.md', () => {
  const md = readFileSync(join(root, 'docs/thuat-ngu.md'), 'utf8');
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

test('adrStatus: an ADR that others replaced or amended in part is partial', () => {
  const lines = [
    'Trạng thái: chấp nhận; phần chọn mô hình được ADR 0011 đo lại và thay thế (vẫn `qwen3:4b-instruct`).',
    'Trạng thái: chấp nhận. Bổ sung [ADR 0006](0006-ollama-qwen3.md) và [ADR 0011](0011-arm64-va-mo-hinh.md). Phần «tuỳ chọn, mặc định tắt» được thay bởi [ADR 0034](0034-claude-mac-dinh.md).',
    'Trạng thái: chấp nhận. Giữ nguyên lựa chọn Flowable của [ADR 0005](0005-flowable.md); thay việc sinh BPMN theo từng thủ tục của [ADR 0010](0010-thiet-ke-thu-tuc.md). Phần "trạng thái chờ người dân nằm ở bảng" đã được [ADR 0033](0033-chang-lam-ro-trong-flowable.md) thay: chặng Làm rõ có bước riêng trong quy trình.',
    'Trạng thái: chấp nhận; một phần bị [ADR 0041](0041-tien-kiem-ho-so.md) sửa: phiếu chuẩn bị thành hồ sơ tiền kiểm có tờ khai.',
  ];
  for (const line of lines) assert.equal(adrStatus(line + '\n'), 'partial', line);
});

test('adrStatus: an ADR that replaces part of another stays accepted', () => {
  const lines = [
    'Trạng thái: chấp nhận. Thay phần "trạng thái chờ người dân nằm ở bảng" của [ADR 0027](0027-vong-tra-loi-flowable.md). Thiết kế: [x](../design/a.md), mục 6.2.',
    'Trạng thái: chấp nhận. Thay phần "tuỳ chọn, mặc định tắt" của [ADR 0030](0030-claude-tuy-chon.md) và [ADR 0031](0031-doc-giay-bang-mo-hinh-thi-giac.md); các phần khác của hai ADR giữ nguyên.',
    'Trạng thái: chấp nhận. Sửa một phần [ADR 0025](0025-luong-moi.md) và [ADR 0032](0032-gui-phieu-qua-email.md).',
  ];
  for (const line of lines) assert.equal(adrStatus(line + '\n'), 'accepted', line);
});

test('adrStatus labels the real ADRs of the repo', () => {
  const dir = join(root, 'docs', 'adr');
  const label = (name) => adrStatus(readFileSync(join(dir, name), 'utf8'));
  const partial = ['0006-ollama-qwen3', '0010-thiet-ke-thu-tuc', '0014-openbao', '0025-luong-moi', '0027-vong-tra-loi-flowable', '0032-gui-phieu-qua-email', '0035-phac-quy-trinh'];
  const accepted = ['0011-arm64-va-mo-hinh', '0030-claude-tuy-chon', '0031-doc-giay-bang-mo-hinh-thi-giac', '0033-chang-lam-ro-trong-flowable', '0038-chay-thu-tren-flowable', '0041-tien-kiem-ho-so', '0044-mac-dinh-chay-tren-may'];
  for (const name of partial) assert.equal(label(name + '.md'), 'partial', name);
  for (const name of accepted) assert.equal(label(name + '.md'), 'accepted', name);
  assert.equal(label('0013-goi-thu-tuc-mo.md'), 'superseded');
  assert.equal(label('0034-claude-mac-dinh.md'), 'superseded');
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

test('rewriteLinks rewrites a target in angle brackets, which may hold parentheses', () => {
  assert.equal(
    rewriteLinks('[x](<../../app/web/app/(main)/id/page.js>)', links),
    '[x](<https://github.com/ttadev24/VNeGov/blob/main/app/web/app/(main)/id/page.js>)',
  );
  assert.equal(rewriteLinks('[x](<0025-luong-moi.md#phan-2>)', links), '[x](</docs/adr/0025-luong-moi#phan-2>)');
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
