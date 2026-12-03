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
import { LOTUS_COLORS, LOTUS_SEAM, LOTUS_SHAPES, LOTUS_VIEW } from './lotus';

// The lotus mark: red petals with white seams round a gold heart. `size` is its height; the width follows the
// 80x64 view box.
export function VnegovMark({ size = 28, className }) {
  const { width, height } = LOTUS_VIEW;
  return (
    <svg
      className={className}
      width={Math.round((size * width) / height)}
      height={size}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      focusable="false"
    >
      <g fill={LOTUS_COLORS.petal} stroke={LOTUS_COLORS.seam} strokeWidth={LOTUS_SEAM} strokeLinejoin="round">
        {LOTUS_SHAPES.map(({ d, part }) => (
          <path key={d} d={d} fill={part === 'bud' ? LOTUS_COLORS.bud : undefined} />
        ))}
      </g>
    </svg>
  );
}
