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
/** One bar of a loading placeholder; `h` (px) and `w` (any width) size it like the content it stands for. */
export const Bar = ({ h, w }) => <span className="skeleton" style={{ '--sk-h': `${h}px`, ...(w ? { '--sk-w': w } : {}) }} />

/**
 * The loading state of a drafting screen (DESIGN.md section 6): the shape of the real one, the card with the question and the
 * fields beside the column of sources, so nothing jumps when the draft arrives.
 */
export default function DraftSkeleton() {
  return (
    <div className="so-cq">
      <div className="so-compose so-sk">
        <div className="card so-main">
          <Bar h={13} w="20%" />
          <Bar h={24} w="85%" />
          <Bar h={24} w="45%" />
          <Bar h={44} />
          <Bar h={240} />
          <Bar h={24} w="50%" />
        </div>
        <div className="so-sources">
          <Bar h={20} w="60%" />
          <Bar h={112} />
          <Bar h={112} />
        </div>
      </div>
    </div>
  )
}
