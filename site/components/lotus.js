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

// The design team's lotus (DESIGN.md section 1), the same paths as app/web/components/shell/Mark.js and
// app/web/app/icon.svg, in their 80x64 view box. The site imports nothing from app/, so they are copied here once;
// the navigation mark, the favicon and the dots of the hero all read them from this file (icon.svg by a test).
// The order is the painting order: a later shape lies over the earlier ones, with a white seam round its edge.
// `tier` counts from the back; a left and a right petal share one, so the mark turns as one mirrored body.
export const LOTUS_VIEW = { width: 80, height: 64 };
export const LOTUS_SEAM = 1.3;
export const LOTUS_SHAPES = [
  { part: 'petal', tier: 0, d: 'M40 53C19 47 11 35 12 18c13 3 23 13 28 35Z' },
  { part: 'petal', tier: 0, d: 'M40 53c21-6 29-18 28-35-13 3-23 13-28 35Z' },
  { part: 'petal', tier: 1, d: 'M40 53C16 55 7 46 2 35c14-2 25 3 38 18Z' },
  { part: 'petal', tier: 1, d: 'M40 53c24 2 33-7 38-18-14-2-25 3-38 18Z' },
  { part: 'petal', tier: 2, d: 'M40 52C23 40 22 24 29 8c7 6 11 13 11 22 0-9 4-16 11-22 7 16 6 32-11 44Z' },
  { part: 'petal', tier: 3, d: 'M40 52C25 37 29 15 40 2c11 13 15 35 0 50Z' },
  { part: 'bud', tier: 4, d: 'M40 43c-8-9-6-20 0-27 6 7 8 18 0 27Z' },
  { part: 'petal', tier: 5, d: 'M40 53C24 62 14 61 5 53c13-1 22-1 35 0Zm0 0c16 9 26 8 35 0-13-1-22-1-35 0Z' },
];
export const LOTUS_COLORS = { petal: '#c81e1e', bud: '#d9a521', seam: '#ffffff' };
