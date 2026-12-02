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
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { adrStatus, splitTitle, stripLicenseHeader } from './convert.mjs';

const PROVINCES = [
  ['Thành phố Hồ Chí Minh', 'TP.HCM'],
  ['Tỉnh Bình Dương', 'Bình Dương'],
  ['Tỉnh Bà Rịa - Vũng Tàu', 'Bà Rịa - Vũng Tàu'],
];
const WARD_PREFIX = /^(Phường|Xã|Thị trấn) /;
const LAW_SLUG = 'nd-123-2015';
const LAW_ARTICLE = 22;
const LAW_CLAUSE = 3;
// The documents block cites the clause that asks for an identity paper.
const DOCS_ARTICLE = 2;
const DOCS_CLAUSE = 1;

const read = (repoRoot, path) => readFileSync(join(repoRoot, path), 'utf8');
const listFiles = (repoRoot, dir, pattern) => readdirSync(join(repoRoot, dir)).filter((n) => pattern.test(n)).sort();

// The CSV has no quoted fields, so a plain split is exact; a row of another width means the file changed shape.
function parseCsv(text) {
  const [head, ...lines] = text.trim().split('\n');
  const columns = head.split(',');
  return lines.map((line) => {
    const cells = line.split(',');
    if (cells.length !== columns.length) throw new Error(`areas-hcm.csv: row has ${cells.length} cells, expected ${columns.length}: ${line}`);
    return Object.fromEntries(columns.map((c, i) => [c, cells[i]]));
  });
}

function buildWards(repoRoot) {
  const rows = parseCsv(read(repoRoot, 'app/data/areas-hcm.csv'));
  const provinceNames = PROVINCES.map(([, short]) => short);
  const news = [];
  const newIdx = new Map();
  const olds = new Map();
  for (const row of rows) {
    const provinceIdx = PROVINCES.findIndex(([full]) => full === row.old_province);
    if (provinceIdx === -1) throw new Error(`areas-hcm.csv: unknown old province "${row.old_province}"`);
    if (!newIdx.has(row.new_code)) {
      newIdx.set(row.new_code, news.length);
      news.push(row.new_name);
    }
    // A district-level unit (Côn Đảo) has no ward name: show the district as its name.
    const named = row.old_name !== '';
    const key = [row.old_code, row.old_name, row.old_district, provinceIdx].join('|');
    if (!olds.has(key)) {
      olds.set(key, { name: named ? row.old_name : row.old_district, district: named ? row.old_district : '', provinceIdx, code: row.old_code, targets: [] });
    }
    olds.get(key).targets.push({ idx: newIdx.get(row.new_code), isDefault: row.is_default === 'true' });
  }
  const list = [...olds.values()].map((o) => [
    o.name,
    o.district,
    o.provinceIdx,
    [...o.targets.filter((t) => t.isDefault), ...o.targets.filter((t) => !t.isDefault)].map((t) => t.idx),
    o.code,
  ]);
  return {
    olds: list,
    news,
    provinces: provinceNames,
    counts: {
      old: list.filter((o) => WARD_PREFIX.test(o[0])).length,
      oldUnits: list.length,
      new: news.length,
      split: list.filter((o) => o[3].length > 1).length,
    },
  };
}

const readLaw = (repoRoot, slug) => JSON.parse(read(repoRoot, `app/data/laws/${slug}.json`));

// A sentence ends at the first dot followed by a space or the end of the text, so "4.000" does not end one.
// A text with no such dot changed shape, and quoting it whole would put a wrong citation on the page.
export function firstSentence(text, source) {
  const end = text.search(/\.(?=\s|$)/);
  if (end === -1) throw new Error(`${source}: no sentence end in "${text.slice(0, 40)}"`);
  return text.slice(0, end + 1);
}

// The first sentence of a clause, verbatim, after the leading "N. ".
function clauseSentence(law, articleNumber, clauseNumber) {
  const prefix = `${clauseNumber}. `;
  const article = law.articles.find((a) => a.number === articleNumber);
  const clause = article?.text.split('\n').find((l) => l.startsWith(prefix));
  if (!clause) throw new Error(`${law.slug}.json: no khoản ${clauseNumber} in Điều ${articleNumber}`);
  return prefix + firstSentence(clause.slice(prefix.length), `${law.slug}.json: khoản ${clauseNumber} Điều ${articleNumber}`);
}

function citedArticle(service, slug, articleNumber) {
  const id = `${slug}/dieu-${articleNumber}`;
  if (!service.legislation.includes(id)) throw new Error(`1.004873.jsonld: legislation does not cite ${id}`);
  return id;
}

// The fee sentence names a resolution and its appendix; the matching legislation entry is the appendix of the law file with that number.
function feeLawId(repoRoot, service, feeNote) {
  if (!feeNote.includes('Phụ lục')) throw new Error('1.004873.jsonld: the fee sentence does not cite an appendix');
  const ids = service.legislation.filter(
    (id) => id.endsWith('/phu-luc') && feeNote.includes(readLaw(repoRoot, id.split('/')[0]).number),
  );
  if (ids.length !== 1) throw new Error(`1.004873.jsonld: expected one appendix cited by the fee sentence, found ${ids.length}`);
  return ids[0];
}

// "03 ngày làm việc" in the law, "P3D" in the service file: keep both sources and read the number from the service file.
function buildAsk(repoRoot) {
  const service = JSON.parse(read(repoRoot, 'app/data/services/1.004873.jsonld'));
  const law = readLaw(repoRoot, LAW_SLUG);
  const days = /^P(\d+)D$/.exec(service.processingTime);
  if (!days) throw new Error(`1.004873.jsonld: processingTime "${service.processingTime}" is not a whole number of days`);
  const feeNote = firstSentence(service.offers.description, '1.004873.jsonld: offers.description');
  return {
    serviceCode: service.identifier,
    fee: service.offers.price,
    feeNote,
    feeLawId: feeLawId(repoRoot, service, feeNote),
    processingDays: Number(days[1]),
    quoteDeadline: clauseSentence(law, LAW_ARTICLE, LAW_CLAUSE),
    quoteId: citedArticle(service, LAW_SLUG, LAW_ARTICLE),
    docs: service.documentsRequired.filter((d) => d.required).map((d) => d['x:shortName'] ?? d.name),
    quoteDocs: clauseSentence(law, DOCS_ARTICLE, DOCS_CLAUSE),
    docsQuoteId: citedArticle(service, LAW_SLUG, DOCS_ARTICLE),
  };
}

function buildAdrs(repoRoot) {
  return listFiles(repoRoot, 'docs/adr', /^\d{4}-.+\.md$/).map((name) => {
    const source = read(repoRoot, `docs/adr/${name}`);
    const { title } = splitTitle(stripLicenseHeader(source));
    const heading = /^ADR (\d{4}): (.+)$/.exec(title);
    if (!heading) throw new Error(`${name}: title "${title}" is not "ADR NNNN: ..."`);
    return { num: heading[1], title: heading[2], status: adrStatus(source) };
  });
}

export function buildHomeData(repoRoot) {
  return {
    wards: buildWards(repoRoot),
    ask: buildAsk(repoRoot),
    adrs: buildAdrs(repoRoot),
    issueTemplates: listFiles(repoRoot, '.github/ISSUE_TEMPLATE', /\.yml$/).filter((n) => n !== 'config.yml'),
    workflows: listFiles(repoRoot, '.github/workflows', /\.yml$/),
  };
}
