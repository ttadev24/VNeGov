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

// The motion rules of DESIGN.md section 9, checked on the style sheet of the home page effects.
const path = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', '(home)', 'effects.css');
const css = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

const KEYFRAMES = /@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g;
const MOVABLE = ['transform', 'translate', 'opacity', 'filter', 'background-position', '--fx-turn'];

// The body of the first at-rule that starts with the given prelude, braces matched.
function block(prelude) {
  const start = css.indexOf(prelude);
  assert.ok(start >= 0, `no ${prelude}`);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}' && (depth -= 1) === 0) return css.slice(start, i);
  }
  throw new Error(`unclosed ${prelude}`);
}

const selectors = (list) => list.split(',').map((s) => s.trim()).filter(Boolean);

test('the effect keyframes animate no layout property', () => {
  const frames = [...css.matchAll(KEYFRAMES)];
  assert.ok(frames.length >= 10, `only ${frames.length} keyframes found`);
  for (const [, name, body] of frames) {
    for (const [, property] of body.matchAll(/(?:^|[;{])\s*([-\w]+)\s*:/g)) {
      assert.ok(MOVABLE.includes(property), `@keyframes ${name} animates ${property}`);
    }
  }
});

test('every looping effect rests under reduced motion', () => {
  const reduced = block('@media (prefers-reduced-motion: reduce)');
  const resting = new Set(
    [...reduced.slice(reduced.indexOf('{') + 1).matchAll(/([^{}]+)\{/g)].flatMap(([, list]) => selectors(list)),
  );
  const looping = [...css.replace(KEYFRAMES, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /animation:[^;]*\binfinite\b/.test(body))
    .flatMap(([, list]) => selectors(list));
  assert.ok(looping.length >= 8, `only ${looping.length} looping selectors found`);
  for (const selector of looping) assert.ok(resting.has(selector), `${selector} keeps moving`);
});

// The declarations of the first rule whose selector list is exactly the one given.
function declarations(selector) {
  const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, list]) => selectors(list).join(', ') === selector);
  assert.ok(rule, `no rule for ${selector}`);
  return rule[2];
}

// The architecture diagram measures its tiles while a block may still be waiting to arrive. A move keeps
// the distances between them, a scale does not.
test('a block waiting to arrive is moved, never scaled', () => {
  assert.doesNotMatch(declarations('.vg-home .fx-armed'), /scale/);
});

// The diagram is static on a phone and under reduced motion; the halo still needs it as its frame.
test('the loop halo stays on its diagram when the diagram is not sticky', () => {
  const frame = block('@media (max-width: 767px), (prefers-reduced-motion: reduce)');
  assert.match(frame, /\.vg-home \.sticky\s*\{[^}]*position:\s*relative;[^}]*top:\s*auto/);
});

// The tooltip of a ward lives inside the merger panel and may reach past its edge.
test('the merger panel does not clip its tooltip', () => {
  assert.doesNotMatch(declarations('.vg-home .merge .viz'), /overflow/);
});

test('blocks still waiting to arrive are printed', () => {
  assert.match(block('@media (forced-colors: active), print'), /\.vg-home \.fx-armed\s*\{[^}]*opacity:\s*1/);
});

test('text painted by a gradient keeps a plain colour in forced colours and in print', () => {
  const plain = block('@media (forced-colors: active), print');
  for (const selector of ['.fx-shine', '.sh h2 em', '.bento .num2', '.giant']) {
    assert.ok(plain.includes(`.vg-home ${selector}`), selector);
  }
  assert.match(plain, /color:\s*CanvasText/);
});

// Text painted by background-clip is cut at its box; the tight tracking of the headings put the horn of "ư" in
// "căn cứ" outside it. The painted box is widened on every side and the line gets the same room back.
test('the shine paints past the box of its text, without moving the line', () => {
  const rule = css.match(/\.vg-home \.fx-shine,\s*\.vg-home \.sh h2 em\s*\{([^}]*)\}/);
  assert.ok(rule, 'no shine rule');
  const padding = rule[1].match(/padding:\s*([^;]+);/);
  const margin = rule[1].match(/margin:\s*([^;]+);/);
  assert.ok(padding && margin, 'the shine has no padding and margin');
  const values = padding[1].trim().split(/\s+/);
  assert.ok(values.every((v) => parseFloat(v) > 0), padding[1]);
  assert.deepEqual(margin[1].trim().split(/\s+/), values.map((v) => `-${v}`));
});
