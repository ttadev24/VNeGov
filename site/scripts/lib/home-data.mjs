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
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { adrStatus, splitTitle } from './convert.mjs';

const PROVINCES = [
  ['Thành phố Hồ Chí Minh', 'TP.HCM'],
  ['Tỉnh Bình Dương', 'Bình Dương'],
  ['Tỉnh Bà Rịa - Vũng Tàu', 'Bà Rịa - Vũng Tàu'],
];
const WARD_PREFIX = /^(Phường|Xã|Thị trấn) /;
const LAW_SLUG = 'nd-123-2015';
const LAW_ARTICLE = 22;
const LAW_CLAUSE = 3;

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

// "03 ngày làm việc" in the law, "P3D" in the service file: keep both sources and read the number from the service file.
function buildAsk(repoRoot) {
  const service = JSON.parse(read(repoRoot, 'app/data/services/1.004873.jsonld'));
  const law = JSON.parse(read(repoRoot, `app/data/laws/${LAW_SLUG}.json`));
  const days = /^P(\d+)D$/.exec(service.processingTime);
  if (!days) throw new Error(`1.004873.jsonld: processingTime "${service.processingTime}" is not a whole number of days`);
  const article = law.articles.find((a) => a.number === LAW_ARTICLE);
  const clause = article?.text.split('\n').find((l) => l.startsWith(`${LAW_CLAUSE}. `));
  if (!clause) throw new Error(`${LAW_SLUG}.json: no khoản ${LAW_CLAUSE} in Điều ${LAW_ARTICLE}`);
  // The first sentence ends at the first dot followed by a space; the leading "3." is skipped.
  const end = clause.slice(3).search(/\.(?=\s|$)/);
  const quoteId = `${LAW_SLUG}/dieu-${LAW_ARTICLE}`;
  if (!service.legislation.includes(quoteId)) throw new Error(`1.004873.jsonld: legislation does not cite ${quoteId}`);
  const feeEnd = service.offers.description.search(/\.(?=\s|$)/);
  return {
    serviceCode: service.identifier,
    fee: service.offers.price,
    feeNote: service.offers.description.slice(0, feeEnd + 1),
    processingDays: Number(days[1]),
    quoteDeadline: clause.slice(0, end + 4),
    quoteId,
    docs: service.documentsRequired.filter((d) => d.required).map((d) => d['x:shortName'] ?? d.name),
  };
}

function buildAdrs(repoRoot) {
  return listFiles(repoRoot, 'docs/adr', /^\d{4}-.+\.md$/).map((name) => {
    const source = read(repoRoot, `docs/adr/${name}`);
    const { title } = splitTitle(source.slice(source.indexOf('-->') + 3));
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