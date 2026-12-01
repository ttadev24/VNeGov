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
import { sealText } from '../../lib/precheck.js'

const PREFIX = 'Kết quả kiểm trước: '

/**
 * The Check stamp (DESIGN.md section 5, Check stamp): a rectangle that says "KIỂM TRƯỚC" and the result, in the colour of the result.
 * It is no approval and never says so; the picture has the whole sentence for a screen reader and the colour only backs it.
 */
export default function CheckSeal({ result }) {
  const text = sealText(result)
  return (
    <div className="check-stamp" role="img" aria-label={text} data-outcome={result.outcome} data-stamp="">
      <span className="check-stamp-top" aria-hidden="true">KIỂM TRƯỚC</span>
      <span className="check-stamp-result" aria-hidden="true">{text.slice(PREFIX.length)}</span>
    </div>
  )
}
