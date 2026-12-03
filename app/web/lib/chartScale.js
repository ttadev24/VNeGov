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
const TICKS = 4

/**
 * A round top for a chart's axis, so each of its four steps reads as a plain whole number: 1, 2, 5 or 10 times a power of ten,
 * and 2.5 from tens, 1.25 and 1.5 from hundreds up, which keep the axis close to the highest value without a fraction.
 */
export function niceMax(value, ticks = TICKS) {
  if (!(value > ticks)) return ticks
  const step = value / ticks
  // Under ten a step, the next whole number is the roundest a count can be.
  if (step <= 10) return Math.ceil(step) * ticks
  const power = 10 ** Math.floor(Math.log10(step))
  const steps = [1, ...(power >= 100 ? [1.25, 1.5] : []), 2, ...(power >= 10 ? [2.5] : []), 5, 10]
  return steps.find((m) => m * power >= step) * power * ticks
}

/** The indexes of the days an axis names: all of them up to `most`, else at most `most` at an even step, the first and last always shown. */
export function axisDays(count, most = 8) {
  if (count <= most) return Array.from({ length: count }, (_, i) => i)
  // An even step from the first day, so the reader counts days along the axis; the last day, today, always gets its label, and a
  // label closer to it than half a step gives way.
  const step = Math.ceil((count - 1) / (Math.max(2, most) - 1))
  const days = []
  for (let i = 0; i < count - 1; i += step) if (count - 1 - i >= step / 2) days.push(i)
  return [...days, count - 1]
}

/** Each part's share of the whole, in whole percents that add up to 100 (largest remainder); none when the whole is 0. */
export function shares(values) {
  const total = values.reduce((a, b) => a + b, 0)
  if (!total) return values.map(() => 0)
  const raw = values.map((v) => (v * 100) / total)
  const floor = raw.map(Math.floor)
  let left = 100 - floor.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => [r - floor[i], i]).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) if (left-- > 0) floor[i] += 1
  return floor
}
