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

// The VNeGov mark "Búp Sen Số" (DESIGN.md section 1): a red lotus holding a gold bud, the same two paths as the docs site's
// site/components/VnegovMark.jsx. The view box is cropped to the drawing, so the mark fills its square.
export default function Mark() {
  return (
    <svg className="head-mark" viewBox="4 3.75 56 56" aria-hidden="true" focusable="false">
      <path className="mark-lotus" d="M5 18.5 L20.9 26.5 L32 46.5 L43.1 26.5 L59 18.5 L48.5 46 L32 58 L15.5 46 Z" />
      <path className="mark-bud" d="M32 5.5 L42.5 21.5 L32 40.5 L21.5 21.5 Z" />
    </svg>
  )
}
