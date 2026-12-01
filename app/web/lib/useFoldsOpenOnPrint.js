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
import { useEffect } from 'react'

/**
 * A folded group (details.fold) is closed on screen but a printed sheet shows every rule (DESIGN.md section 5, Checklist print).
 * A closed details hides its content in print whatever the CSS says, so the groups are opened for the print and put back after;
 * beforeprint also covers Ctrl+P, not only the "In phiếu" button.
 */
export function useFoldsOpenOnPrint() {
  useEffect(() => {
    let opened = []
    const open = () => {
      opened = [...document.querySelectorAll('details.fold:not([open])')]
      for (const group of opened) group.open = true
    }
    const restore = () => {
      for (const group of opened) group.open = false
      opened = []
    }
    window.addEventListener('beforeprint', open)
    window.addEventListener('afterprint', restore)
    return () => {
      window.removeEventListener('beforeprint', open)
      window.removeEventListener('afterprint', restore)
    }
  }, [])
}
