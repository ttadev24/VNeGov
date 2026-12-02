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
import { LOGO_SHAPES, logoDots } from './logoDots.js';

const siteRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (path) => readFileSync(join(siteRoot, path), 'utf8');
const toPath = (points) => `M${points.map(([x, y]) => `${x} ${y}`).join(' L')} Z`;
// The test points are given in the logo's own 64x64 coordinates; CENTRE and HALF are those of logoDots.js.
const CENTRE = [32, 31.75];
const HALF = 30;
const toUnit = (vx, vy) => [(vx - CENTRE[0]) / HALF, (vy - CENTRE[1]) / HALF];
const near = (dots, vx, vy) => {
  const [x, y] = toUnit(vx, vy);
  return dots.filter((dot) => Math.hypot(dot[0] - x, dot[1] - y) < 0.03).map((dot) => dot[3]);
};

test('the dots fill the gold bud and the red petals', () => {
  const dots = logoDots();
  assert.deepEqual([...new Set(near(dots, 32, 22))], ['bud']);
  assert.deepEqual([...new Set(near(dots, 32, 52))], ['petal']);
  assert.deepEqual([...new Set(near(dots, 10, 23))], ['petal']);
});

test('the gap between the bud and the petals, and the corners, stay empty', () => {
  const dots = logoDots();
  assert.deepEqual(near(dots, 32, 43.5), []);
  assert.deepEqual(near(dots, 32, 12 - 10), []);
  assert.deepEqual(near(dots, 8, 55), []);
  assert.deepEqual(near(dots, 56, 8), []);
});

test('the dots are mirrored left to right and stay on the unit square', () => {
  const dots = logoDots();
  const key = (x, y) => `${x.toFixed(4)},${y.toFixed(4)}`;
  const all = new Set(dots.map(([x, y]) => key(x, y)));
  assert.ok(dots.length > 600, `only ${dots.length} dots`);
  for (const [x, y] of dots) {
    assert.ok(Math.abs(x) <= 1 && Math.abs(y) <= 1);
    assert.ok(all.has(key(x === 0 ? 0 : -x, y)), `no mirror of ${x},${y}`);
  }
});

// The shapes are copied from the mark, so a change to the logo fails here.
test('the hero dots and the favicon use the paths of the navigation mark', () => {
  const mark = read('components/VnegovMark.jsx');
  const icon = read('app/icon.svg');
  for (const { points } of LOGO_SHAPES) {
    assert.ok(mark.includes(toPath(points)), toPath(points));
    assert.ok(icon.includes(toPath(points)), toPath(points));
  }
});

test('the favicon has no dark tile behind the mark', () => {
  const icon = read('app/icon.svg');
  assert.doesNotMatch(icon, /<rect/);
  assert.doesNotMatch(icon, /#121826/);
});
