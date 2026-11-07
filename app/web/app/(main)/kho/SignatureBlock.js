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
import { fmtDate } from '../../../lib/helpers.js'

// The signature block of an install: who signed, the chain up to the root, how long the certificate lasts.
// `signature` is the package's signature from GET /api/packages.
export function SignatureBlock({ signature }) {
  if (signature.status === 'dau-van-tay') {
    return (
      <div className="kho-sig">
        <p className="kho-label">Chữ ký</p>
        <p>Nhà phát hành ngoài gốc, tin bằng dấu vân tay <span className="kho-fp">{signature.fingerprint}</span></p>
      </div>
    )
  }
  return (
    <div className="kho-sig">
      <p className="kho-label">Chữ ký</p>
      <dl className="details">
        <dt>Ký bởi</dt><dd>{signature.cn}</dd>
        <dt>Chuỗi chứng thư</dt><dd>{signature.chain.join(' ← ')}</dd>
        <dt>Hiệu lực</dt><dd>Chứng thư còn hạn đến {fmtDate(signature.notAfter)}</dd>
      </dl>
      {/* The root of this instance is a simulation, so the chip is always shown on this path. */}
      <ul className="chips"><li className="chip kho-chip" data-tone="info"><span aria-hidden="true">◷</span>Gốc mô phỏng</li></ul>
    </div>
  )
}
