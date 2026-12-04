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
import { LOTUS_SHAPES } from '../lotus.js';
import { DOT_HALF, DOT_CENTRE, bloomOpen, flattenPath, logoDots, toView } from './logoDots.js';

const siteRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (path) => readFileSync(join(siteRoot, path), 'utf8');
// The test points are in the mark's own 80x64 view box.
const toUnit = (vx, vy) => [(vx - DOT_CENTRE[0]) / DOT_HALF, (vy - DOT_CENTRE[1]) / DOT_HALF];
const near = (dots, vx, vy, reach = 0.02) => {
  const [x, y] = toUnit(vx, vy);
  return dots.filter((dot) => Math.hypot(dot[0] - x, dot[1] - y) < reach).map((dot) => dot[3]);
};
const dots = logoDots();

test('the path reader follows absolute, relative and repeated curves back to the start', () => {
  const [ring] = flattenPath('M40 53C19 47 11 35 12 18c13 3 23 13 28 35Z');
  assert.deepEqual(ring[0], [40, 53]);
  assert.deepEqual(ring.at(-1), [40, 53]);
  assert.ok(ring.some(([x, y]) => x === 12 && y === 18));
  const lobes = flattenPath(LOTUS_SHAPES[4].d)[0];
  assert.ok(lobes.some(([x, y]) => x === 40 && y === 30), 'the dip between the two inner petals');
  assert.ok(lobes.some(([x, y]) => x === 51 && y === 8), 'a repeated c without its letter');
  const leaves = flattenPath(LOTUS_SHAPES[7].d);
  assert.equal(leaves.length, 2, 'the m after Z starts a second ring');
  assert.ok(leaves[1].some(([x, y]) => x === 75 && y === 53));
});

test('the path reader refuses a number after Z instead of looping, and reads an empty path as no ring', () => {
  assert.throws(() => flattenPath('M0 0 L1 1Z 5 5'), /no command/);
  assert.deepEqual(flattenPath(''), []);
});

test('the dots are worked out once and shared', () => {
  assert.equal(logoDots(), dots);
});

test('the dots fill the gold heart, the petals and the leaves of the lotus', () => {
  assert.deepEqual([...new Set(near(dots, 40, 30))], ['bud']);
  assert.deepEqual([...new Set(near(dots, 40, 8))], ['petal']);
  assert.deepEqual([...new Set(near(dots, 14, 24))], ['petal']);
  assert.deepEqual([...new Set(near(dots, 8, 40))], ['petal']);
  assert.deepEqual([...new Set(near(dots, 20, 56.5))], ['petal']);
});

test('white seams part the shapes, as the strokes of the mark do', () => {
  // The seam round the gold heart: no dot lies on its outline.
  const [outline] = flattenPath(LOTUS_SHAPES[6].d);
  for (const [vx, vy] of outline) assert.deepEqual(near(dots, vx, vy, 0.012), [], `a dot on the seam at ${vx},${vy}`);
  assert.deepEqual(near(dots, 40, 43, 0.012), []);
});

test('the corners and the space between the petal tips stay empty', () => {
  for (const [vx, vy] of [[2, 2], [78, 2], [40, 63], [2, 62], [24, 4]]) assert.deepEqual(near(dots, vx, vy, 0.04), [], `${vx},${vy}`);
});

test('the dots are mirrored left to right, stay on the unit square and carry a tier', () => {
  const key = (x, y) => `${x.toFixed(4)},${y.toFixed(4)}`;
  const all = new Set(dots.map(([x, y]) => key(x, y)));
  assert.ok(dots.length > 1500, `only ${dots.length} dots`);
  for (const [x, y, , , tier] of dots) {
    assert.ok(Math.abs(x) <= 1 && Math.abs(y) <= 1);
    assert.ok(Number.isInteger(tier) && tier >= 0 && tier <= 5);
    assert.ok(all.has(key(x === 0 ? 0 : -x, y)), `no mirror of ${x},${y}`);
  }
  const [vx, vy] = toView(...toUnit(12, 18));
  assert.ok(Math.abs(vx - 12) < 1e-9 && Math.abs(vy - 18) < 1e-9);
});

test('the lotus blooms from the heart outward and ends fully open', () => {
  for (let tier = 0; tier <= 5; tier += 1) {
    assert.equal(bloomOpen(tier, 0), 0, `tier ${tier} is closed at the start`);
    assert.equal(bloomOpen(tier, 10), 1, `tier ${tier} is open at the end`);
  }
  // The heart (tier 4) is ahead of the outer petals (tier 0) part way through.
  assert.ok(bloomOpen(4, 0.6) > bloomOpen(0, 0.6));
});

// The shapes live in one file; the mark draws them and the favicon copies them, so a change to the logo fails here.
test('the navigation mark and the favicon use the paths of the lotus', () => {
  const mark = read('components/VnegovMark.jsx');
  const icon = read('app/icon.svg');
  assert.match(mark, /LOTUS_SHAPES/);
  for (const { d } of LOTUS_SHAPES) assert.ok(icon.includes(`d="${d}"`), d);
});

test('the favicon has no dark tile behind the mark', () => {
  const icon = read('app/icon.svg');
  assert.doesNotMatch(icon, /<rect/);
  assert.doesNotMatch(icon, /#121826/);
});
