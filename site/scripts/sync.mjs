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
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitConfig } from '../lib/shared.js';
import { adrStatus, rewriteLinks, splitTitle, stripLicenseHeader, toPage } from './lib/convert.mjs';
import { buildHomeData } from './lib/home-data.mjs';

const siteRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(siteRoot, '..');
const docsRoot = join(siteRoot, 'content', 'docs');
const blobBase = `https://github.com/${gitConfig.user}/${gitConfig.repo}/blob/${gitConfig.branch}`;

const STATUS_LABEL = {
  accepted: 'Đã chấp nhận',
  superseded: 'Đã bị thay',
  partial: 'Thay một phần',
};

const listMd = (dir, pattern = /\.md$/) =>
  readdirSync(join(repoRoot, dir))
    .filter((name) => pattern.test(name))
    .sort()
    .map((name) => `${dir}/${name}`);

const slugOf = (src) => basename(src, '.md');

// Each group is a folder under content/docs that holds only generated files.
const groups = [
  { dir: 'adr', title: 'ADR', pages: listMd('docs/adr', /^\d{4}-.+\.md$/).map((src) => ({ src, slug: slugOf(src) })), adr: true },
  { dir: 'huong-dan', title: 'Hướng dẫn', pages: listMd('docs/guides').map((src) => ({ src, slug: slugOf(src) })) },
  { dir: 'demo', title: 'Demo', pages: listMd('docs/demo').map((src) => ({ src, slug: slugOf(src) })) },
  {
    dir: 'danh-gia',
    title: 'Đánh giá',
    pages: ['docs/danh-gia/danh-gia-tro-ly.md', 'docs/danh-gia/danh-gia-tien-kiem.md', 'docs/danh-gia/qa-jsonld-va-rag.md'].map((src) => ({
      src,
      slug: slugOf(src),
    })),
  },
  {
    dir: 'tham-khao',
    title: 'Tham khảo',
    pages: [
      { src: 'docs/architecture.md', slug: 'kien-truc-day-du', title: 'Kiến trúc đầy đủ' },
      { src: 'docs/tinh-nang.md', slug: 'tinh-nang', title: 'Tính năng chi tiết' },
      { src: 'docs/han-che.md', slug: 'han-che', title: 'Hạn chế đã biết' },
      { src: 'docs/thuat-ngu.md', slug: 'thuat-ngu', title: 'Bảng thuật ngữ' },
      { src: 'app/data/README.md', slug: 'du-lieu-nguon', title: 'Nguồn dữ liệu' },
      { src: 'docs/du-lieu-can-xac-minh.md', slug: 'can-xac-minh', title: 'Dữ liệu cần xác minh' },
      { src: 'CONTRIBUTING.md', slug: 'dong-gop-chi-tiet', title: 'Hướng dẫn đóng góp chi tiết' },
    ],
  },
];

const published = new Map(
  groups.flatMap((group) => group.pages.map((page) => [page.src, `/docs/${group.dir}/${page.slug}`])),
);

function convertPage(group, page) {
  const source = readFileSync(join(repoRoot, page.src), 'utf8');
  // A page may carry its own title where the source heading repeats its group name or is not Vietnamese.
  const { title: heading, body } = splitTitle(stripLicenseHeader(source));
  const title = page.title ?? heading;
  const description = group.adr ? STATUS_LABEL[adrStatus(source)] : undefined;
  const linked = rewriteLinks(body, { from: page.src, published, blobBase });
  return toPage({ title, description, body: linked });
}

function writeGroup(group) {
  const out = join(docsRoot, group.dir);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const page of group.pages) {
    writeFileSync(join(out, `${page.slug}.md`), convertPage(group, page));
  }
  const slugs = group.pages.map((page) => page.slug).sort();
  writeFileSync(join(out, 'meta.json'), JSON.stringify({ title: group.title, pages: slugs }, null, 2) + '\n');
}

for (const group of groups) writeGroup(group);

const generatedRoot = join(siteRoot, '.generated');
mkdirSync(generatedRoot, { recursive: true });
writeFileSync(join(generatedRoot, 'home.json'), JSON.stringify(buildHomeData(repoRoot)) + '\n');
