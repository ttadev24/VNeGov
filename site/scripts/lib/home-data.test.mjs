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
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildHomeData, firstSentence } from './home-data.mjs';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const home = buildHomeData(repoRoot);
const { wards } = home;

const find = (name, district) => wards.olds.find((o) => o[0] === name && o[1] === district);

test('wards counts match the CSV', () => {
  assert.deepEqual(wards.counts, { old: 441, oldUnits: 442, new: 168, split: 47 });
  assert.equal(wards.olds.length, 442);
  assert.equal(wards.news.length, 168);
  assert.deepEqual(wards.provinces, ['TP.HCM', 'Bình Dương', 'Bà Rịa - Vũng Tàu']);
});

test('the unit with an empty name in the CSV is shown as Huyện Côn Đảo', () => {
  const unit = wards.olds.find((o) => o[0] === 'Huyện Côn Đảo');
  assert.ok(unit);
  assert.equal(wards.provinces[unit[2]], 'Bà Rịa - Vũng Tàu');
  assert.deepEqual(unit[3].map((i) => wards.news[i]), ['Đặc khu Côn Đảo']);
});

test('a split ward lists its default new ward first', () => {
  const unit = find('Phường Hiệp Thành', 'Thành phố Thủ Dầu Một');
  assert.equal(wards.provinces[unit[2]], 'Bình Dương');
  assert.deepEqual(unit[3].map((i) => wards.news[i]), ['Phường Phú Lợi', 'Phường Thủ Dầu Một']);
  assert.equal(unit[4], '25741');
});

test('two old wards with the same name stay separate entries', () => {
  const other = find('Phường Hiệp Thành', 'Quận 12');
  assert.equal(wards.provinces[other[2]], 'TP.HCM');
  assert.deepEqual(other[3].map((i) => wards.news[i]), ['Phường Tân Thới Hiệp']);
});

test('ask comes from the service file and Điều 22 khoản 3', () => {
  const { ask } = home;
  assert.equal(ask.serviceCode, '1.004873');
  assert.equal(ask.fee, 4000);
  assert.equal(ask.processingDays, 3);
  assert.match(ask.feeNote, /^4\.000 đồng\/bản.*Nghị quyết 18\/2026\/NQ-HĐND.*I\.7\)\.$/);
  assert.ok(ask.quoteDeadline.startsWith('3. Trong thời hạn 03 ngày làm việc'));
  assert.ok(ask.quoteDeadline.endsWith('kiểm tra, xác minh tình trạng hôn nhân của người có yêu cầu.'));
  assert.equal(ask.quoteId, 'nd-123-2015/dieu-22');
  assert.deepEqual(ask.docs, [
    'Tờ khai cấp Giấy xác nhận tình trạng hôn nhân',
    'Căn cước của người yêu cầu (bản chính)',
  ]);
});

test('ask carries the docs citation and the fee law from the service file', () => {
  const { ask } = home;
  assert.equal(ask.docsQuoteId, 'nd-123-2015/dieu-2');
  assert.ok(
    ask.quoteDocs.startsWith(
      '1. Người yêu cầu đăng ký hộ tịch, cấp bản sao trích lục hộ tịch có trách nhiệm xuất trình bản chính của một trong các giấy tờ sau đây: Hộ chiếu,',
    ),
  );
  assert.ok(ask.quoteDocs.endsWith('để đối chiếu, khai thác dữ liệu.'));
  assert.equal(ask.feeLawId, 'nq-18-2026-hdnd-hcm/phu-luc');
});

test('adrs list every ADR file with its number, title and status', () => {
  const files = readdirSync(join(repoRoot, 'docs', 'adr')).filter((n) => /^\d{4}-.+\.md$/.test(n));
  assert.equal(home.adrs.length, files.length);
  assert.deepEqual(home.adrs[0], { num: '0001', title: 'Keycloak cho định danh và SSO', status: 'accepted' });
  assert.ok(home.adrs.every((a) => /^\d{4}$/.test(a.num) && a.title && a.status));
  assert.ok(home.adrs.some((a) => a.status === 'partial'));
});

test('issue templates and workflows list the files under .github', () => {
  assert.deepEqual(home.issueTemplates, ['bug_report.yml', 'feature_request.yml']);
  assert.ok(home.workflows.includes('ci.yml'));
});

test('firstSentence ends at the first dot before a space or the end, not inside a number', () => {
  assert.equal(firstSentence('4.000 đồng/bản. Miễn cho trẻ em.', 'fee'), '4.000 đồng/bản.');
  assert.equal(firstSentence('Một câu.', 'x'), 'Một câu.');
});

test('firstSentence throws when the text has no sentence end', () => {
  assert.throws(() => firstSentence('4.000 đồng/bản', 'fee'), /fee: no sentence end/);
});
