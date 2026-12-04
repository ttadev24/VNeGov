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
/** The mark (DESIGN.md section 1): the design team's lotus, red petals with white seams around a gold heart. */
export default function Mark() {
  return (
    <svg className="head-mark" viewBox="0 0 80 64" aria-hidden="true" focusable="false">
      <g className="mark-lotus">
        <path d="M40 53C19 47 11 35 12 18c13 3 23 13 28 35Z" />
        <path d="M40 53c21-6 29-18 28-35-13 3-23 13-28 35Z" />
        <path d="M40 53C16 55 7 46 2 35c14-2 25 3 38 18Z" />
        <path d="M40 53c24 2 33-7 38-18-14-2-25 3-38 18Z" />
        <path d="M40 52C23 40 22 24 29 8c7 6 11 13 11 22 0-9 4-16 11-22 7 16 6 32-11 44Z" />
        <path d="M40 52C25 37 29 15 40 2c11 13 15 35 0 50Z" />
        <path className="mark-bud" d="M40 43c-8-9-6-20 0-27 6 7 8 18 0 27Z" />
        <path d="M40 53C24 62 14 61 5 53c13-1 22-1 35 0Zm0 0c16 9 26 8 35 0-13-1-22-1-35 0Z" />
      </g>
    </svg>
  )
}
