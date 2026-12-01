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
 * The loading placeholder of DESIGN.md section 6: `lines` bars the size of the content they stand for; the caller puts them in
 * the region it marks aria-busy="true". `height` (px) sizes every bar, for a card or a table; without it the last of several
 * lines is shorter, like the end of a paragraph.
 */
export default function Skeleton({ lines = 3, height }) {
  return Array.from({ length: lines }, (_, i) => {
    const style = height ? { '--sk-h': `${height}px` } : lines > 1 && i === lines - 1 ? { '--sk-w': '60%' } : undefined
    return <div key={i} className="skeleton" style={style} />
  })
}
