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
import { useId } from 'react'

/**
 * The VNeGov signature seal (D13, DESIGN.md "Seal"): a heavy outer ring, a thin inner ring, the words on the ring and a
 * check. Drawn in currentColor so the page sets --brand-500, or --stage-seal on the stage surface. It marks a valid
 * signature only, and is never a copy of an agency seal.
 */
export default function Seal({ size = 56, className = '' }) {
  const ring = useId()
  return (
    <svg className={`vn-seal ${className}`} width={size} height={size} viewBox="0 0 200 200" role="img" aria-label="Chữ ký số hợp lệ">
      <path id={ring} d="M100,100 m-72,0 a72,72 0 1,1 144,0 a72,72 0 1,1 -144,0" fill="none" />
      <circle cx="100" cy="100" r="94" fill="none" stroke="currentColor" strokeWidth="5" />
      <circle cx="100" cy="100" r="86" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="100" cy="100" r="52" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <text><textPath href={`#${ring}`}>CHỮ KÝ SỐ HỢP LỆ ✦ VNeGov ✦ CHỮ KÝ SỐ HỢP LỆ ✦</textPath></text>
      <path d="M78 101 l15 15 l30 -32" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
