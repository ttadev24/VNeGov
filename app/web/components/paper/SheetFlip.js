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
export function SheetFlip({ flipped, front, back }) {
  return (
    <div className="sheet-flip" data-flipped={flipped ? '' : undefined}>
      <div className="sheet-face-front" inert={flipped} aria-hidden={flipped ? 'true' : undefined}>{front}</div>
      <div className="sheet-face-back" inert={!flipped} aria-hidden={flipped ? undefined : 'true'}>{back}</div>
    </div>
  )
}

export default SheetFlip
