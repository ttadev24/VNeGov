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
import { Fragment } from 'react'
import { SignatureBlock } from '../../../components/SignatureBlock.js'
import { signatureShown } from '../../../lib/workshop.js'
import { WardMap } from './WardMap.js'

/**
 * What a publish produced: the package, its file, the hash, the wards that receive it and who signed it. Only drawn
 * from a result that has a file and a sha256 (the page checks with publishRows). It is no live region: the page's
 * notice already says «Đã xuất bản» once, and focus lands on the heading.
 */
export function PublishResult({ rows, signer, heading, onClose, areas }) {
  // Keyed by the package's hash: each new package lights its wards up once, from the start.
  const sha256 = rows.find((r) => r.label === 'Mã băm')?.value
  return (
    <section className="publish-result" aria-labelledby="h-publish-result">
      <h3 id="h-publish-result" ref={heading} tabIndex={-1}><span aria-hidden="true">✓ </span>Đã xuất bản</h3>
      <dl className="details">
        {rows.map((r) => (
          <Fragment key={r.label}>
            <dt>{r.label}</dt>
            <dd className={r.label === 'Mã băm' ? 'mono' : undefined}>
              {r.href ? <a href={r.href} download>{r.value}</a> : r.value}
            </dd>
          </Fragment>
        ))}
      </dl>
      <WardMap areas={areas} phase="da-nhan" animate key={sha256} />
      {signatureShown(signer) ? <SignatureBlock signature={signer} /> : <p className="comment">Máy chủ chưa trả chữ ký của gói này.</p>}
      <button id="d-publish-result-close" type="button" className="secondary" onClick={onClose}>Đóng</button>
    </section>
  )
}
