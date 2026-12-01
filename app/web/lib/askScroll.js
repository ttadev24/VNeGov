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

/** How far to scroll so a turn's top lands a little under the top edge of the view; also right for a turn taller than the view, because only its top is placed. Positive scrolls down. */
export const pinTopDelta = (target, view, pad = 16) => target.top - (view.top + pad)

/** True when the newest turn starts more than one view height below the view, which is when a jump button is worth showing. */
export const isFarBelow = (target, view) => target.top - view.bottom > view.bottom - view.top

/** Empty room kept under the newest question so it can scroll up to the top even when the answer is short. */
export const tailSpace = (boxHeight, fromQuestionToEnd, pad = 24) => Math.max(0, boxHeight - fromQuestionToEnd - pad)

/** Index of the last turn whose top is at or above the middle of the view, the one the person is reading; -1 when none is. */
export function readingIndex(tops, view) {
  const middle = view.top + (view.bottom - view.top) / 2
  let found = -1
  tops.forEach((top, i) => {
    if (top <= middle) found = i
  })
  return found
}
