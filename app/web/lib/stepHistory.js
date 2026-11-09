// ============================================================================
// VNeGov — Chính Quyền Số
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
 * Lets the browser's Back button (and the screen's own "Quay lại") step back through a flow. A flow calls push() when it moves
 * forward to a new screen and back() from its own button; the one place that changes the screen is onBack, run on every popstate.
 * A jump over several screens ("Sửa") sets the state directly and leaves the history alone, so Back may need pressing more than once.
 */
export function bindStepHistory(win, onBack) {
  const onPop = () => onBack()
  win.addEventListener('popstate', onPop)
  return {
    push: () => win.history.pushState({ vnegovStep: true }, ''),
    back: () => win.history.back(),
    unbind: () => win.removeEventListener('popstate', onPop),
  }
}
