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
/**
 * Lets the browser's Back button (and the screen's own "Quay lại") step back through a flow, with one rule: the flow says how deep
 * it is (sync(depth)) and the history entries follow. Going deeper adds entries; a jump back that the flow makes by itself takes the
 * extra ones away in one go (that pop is ignored); a popstate the person causes is one step back, run through onBack, and the depth
 * the flow then reports is already one less. So entries never outnumber the screens that can be stepped back from.
 */
export function bindStepHistory(win, onBack) {
  let count = 0 // entries this flow has added and the browser has not yet taken back
  let ignore = false // the next popstate is the jump sync made, not a person's Back
  const onPop = () => {
    if (ignore) { ignore = false; return }
    if (count === 0) return // an entry that is not ours: the router's business
    count -= 1
    onBack()
  }
  win.addEventListener('popstate', onPop)
  return {
    sync(depth) {
      while (count < depth) {
        win.history.pushState({ vnegovStep: true }, '')
        count += 1
      }
      if (count > depth) {
        ignore = true
        win.history.go(depth - count)
        count = depth
      }
    },
    back: () => (count > 0 ? win.history.back() : onBack()),
    unbind: () => win.removeEventListener('popstate', onPop),
  }
}
