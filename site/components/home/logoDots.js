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
import { LOTUS_SEAM, LOTUS_SHAPES } from '../lotus.js';

// The view box point at the centre of the unit square, and the view box units from there to its edge.
export const DOT_CENTRE = [40, 31.5];
export const DOT_HALF = 39;
export const DOT_STEPS = 50;
const STEPS = DOT_STEPS;
// A dot this close to the edge of its own shape or of one painted over it stays out, so the white seams of the
// mark read: the stroke of the mark lies over the inside of every edge too.
// It is wider than half the stroke: at one dot every 0.78 units, half a stroke would leave no gap at all.
const SEAM_REACH = LOTUS_SEAM * 0.58;
const CURVE_STEPS = 16;
const DOME_RADIUS = 1.15;
// Depth of each tier: the heart stands in front, the outer petals behind, so the flower turns as a body.
const TIER_DEPTH = [-0.1, -0.05, 0, 0.04, 0.1, 0.07];
// The bloom opens from the heart outward: the place of each tier in that order.
const BLOOM_ORDER = [3, 4, 2, 1, 0, 5];
const BLOOM_STAGGER = 0.14;
const BLOOM_S = 1.1;

export const toView = (x, y) => [DOT_CENTRE[0] + x * DOT_HALF, DOT_CENTRE[1] + y * DOT_HALF];
export const toUnitPoint = (vx, vy) => [(vx - DOT_CENTRE[0]) / DOT_HALF, (vy - DOT_CENTRE[1]) / DOT_HALF];

// Where every petal meets: the bloom folds the petals about this point, in unit coordinates.
export const BLOOM_PIVOT = toUnitPoint(40, 53);

const TOKEN = /[MmCcLlZz]|-?(?:\d+\.?\d*|\.\d+)/g;

// The rings of an SVG path made of M, L, C and Z (absolute or relative, letters repeated or left out),
// each curve cut into straight steps. Enough for the lotus; arcs and smooth curves are not read.
export function flattenPath(d) {
  const tokens = d.match(TOKEN) ?? [];
  const rings = [];
  let ring = null;
  let command = '';
  let at = [0, 0];
  let start = [0, 0];
  let i = 0;
  const number = () => Number(tokens[i++]);
  const point = (relative) => {
    const x = number();
    const y = number();
    return relative ? [at[0] + x, at[1] + y] : [x, y];
  };
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) command = tokens[i++];
    else if (!command || command.toUpperCase() === 'Z') throw new Error(`a number with no command in ${d}`);
    const relative = command === command.toLowerCase();
    switch (command.toUpperCase()) {
      case 'M':
        at = point(relative);
        start = at;
        ring = [at];
        rings.push(ring);
        // Pairs after a moveto are linetos.
        command = relative ? 'l' : 'L';
        break;
      case 'L':
        at = point(relative);
        ring.push(at);
        break;
      case 'C': {
        const c1 = point(relative);
        const c2 = point(relative);
        const end = point(relative);
        const [x0, y0] = at;
        for (let s = 1; s < CURVE_STEPS; s += 1) {
          const t = s / CURVE_STEPS;
          const u = 1 - t;
          ring.push([
            u * u * u * x0 + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * end[0],
            u * u * u * y0 + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * end[1],
          ]);
        }
        ring.push(end);
        at = end;
        break;
      }
      case 'Z': {
        const [first] = ring;
        const last = ring.at(-1);
        if (first[0] !== last[0] || first[1] !== last[1]) ring.push(first);
        at = start;
        break;
      }
      default:
        throw new Error(`path command ${command} is not read`);
    }
  }
  return rings;
}

// Ray casting over every ring: a point is inside when a ray to its right crosses the outline an odd number of times.
function isInside(px, py, rings) {
  let inside = false;
  for (const ring of rings) {
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
      const [ax, ay] = ring[a];
      const [bx, by] = ring[b];
      if (ay > py !== by > py && px < ax + ((py - ay) / (by - ay)) * (bx - ax)) inside = !inside;
    }
  }
  return inside;
}

function distanceToOutline(px, py, rings) {
  let best = Infinity;
  for (const ring of rings) {
    for (let a = 1; a < ring.length; a += 1) {
      const [ax, ay] = ring[a - 1];
      const [bx, by] = ring[a];
      const dx = bx - ax;
      const dy = by - ay;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
    }
  }
  return best;
}

// The box round all the rings of a shape: a point outside it is neither inside the shape nor on its seam.
const boxOf = (rings) => {
  const points = rings.flat();
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const nearBox = ([left, top, right, bottom], x, y, reach) =>
  x >= left - reach && x <= right + reach && y >= top - reach && y <= bottom + reach;

let shapes = null;
const readShapes = () => {
  shapes ??= LOTUS_SHAPES.map((shape) => {
    const rings = flattenPath(shape.d);
    return { ...shape, rings, box: boxOf(rings) };
  });
  return shapes;
};
let cached = null;

// Halftone dots of the lotus on the unit square, as [x, y, depth, part, tier]. Canvas y grows downward, as in the view box.
// The grid is fixed, so it is worked out once and shared by every mount of the hero.
export function logoDots() {
  cached ??= rasterise();
  return cached;
}

function rasterise() {
  const all = readShapes();
  const dots = [];
  for (let j = -STEPS; j <= STEPS; j += 1) {
    for (let i = -STEPS; i <= STEPS; i += 1) {
      const x = i / STEPS;
      const y = j / STEPS;
      // The mark is symmetric, so testing the left half keeps both halves identical.
      const [vx, vy] = toView(-Math.abs(x), y);
      let top = -1;
      for (let s = all.length - 1; s >= 0; s -= 1) {
        if (nearBox(all[s].box, vx, vy, 0) && isInside(vx, vy, all[s].rings)) {
          top = s;
          break;
        }
      }
      if (top < 0) continue;
      let seam = false;
      for (let s = top; s < all.length && !seam; s += 1) {
        seam = nearBox(all[s].box, vx, vy, SEAM_REACH) && distanceToOutline(vx, vy, all[s].rings) < SEAM_REACH;
      }
      if (seam) continue;
      const { part, tier } = all[top];
      const dome = 0.16 * Math.sqrt(Math.max(0, 1 - (Math.hypot(x, y) / DOME_RADIUS) ** 2));
      dots.push([x, y, dome + TIER_DEPTH[tier], part, tier]);
    }
  }
  return dots;
}

const easeOutBack = (p) => {
  const c1 = 1.70158;
  return 1 + (c1 + 1) * (p - 1) ** 3 + c1 * (p - 1) ** 2;
};

// How far a tier has opened `seconds` after the bloom starts: 0 closed, 1 open, a little past 1 on the spring.
export function bloomOpen(tier, seconds) {
  const p = (seconds - BLOOM_ORDER[tier] * BLOOM_STAGGER) / BLOOM_S;
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  return easeOutBack(p);
}

// Seconds until the last tier has opened.
export const BLOOM_TOTAL_S = Math.max(...BLOOM_ORDER) * BLOOM_STAGGER + BLOOM_S;
