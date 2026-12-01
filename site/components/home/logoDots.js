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

// The two paths of the "Búp Sen Số" mark, in its 64x64 view box (see components/VnegovMark.jsx).
export const LOGO_SHAPES = [
  {
    part: 'bud',
    points: [[32, 5.5], [42.5, 21.5], [32, 40.5], [21.5, 21.5]],
  },
  {
    part: 'petal',
    points: [[5, 18.5], [20.9, 26.5], [32, 46.5], [43.1, 26.5], [59, 18.5], [48.5, 46], [32, 58], [15.5, 46]],
  },
];
const CENTRE = [32, 31.75];
// View box units from the centre to the edge of the unit square.
const HALF = 30;
const STEPS = 40;
const DOME_RADIUS = 1.1;

export const toUnit = (vx, vy) => [(vx - CENTRE[0]) / HALF, (vy - CENTRE[1]) / HALF];

// Ray casting: a point is inside when a ray to its right crosses the outline an odd number of times.
function isInside(px, py, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[j];
    if (ay > py !== by > py && px < ax + ((py - ay) / (by - ay)) * (bx - ax)) inside = !inside;
  }
  return inside;
}

// Halftone dots of the mark on the unit square, as [x, y, depth, part]. Canvas y grows downward, as in the view box.
export function logoDots() {
  const dots = [];
  for (let j = -STEPS; j <= STEPS; j += 1) {
    for (let i = -STEPS; i <= STEPS; i += 1) {
      const x = i / STEPS;
      const y = j / STEPS;
      // The mark is symmetric, so testing one half keeps both halves identical.
      const vx = CENTRE[0] - Math.abs(x) * HALF;
      const vy = CENTRE[1] + y * HALF;
      const shape = LOGO_SHAPES.find(({ points }) => isInside(vx, vy, points));
      if (!shape) continue;
      const depth = 0.18 * Math.sqrt(Math.max(0, 1 - (Math.hypot(x, y) / DOME_RADIUS) ** 2));
      dots.push([x, y, depth, shape.part]);
    }
  }
  return dots;
}
