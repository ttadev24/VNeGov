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
'use client'
import { useEffect, useState } from 'react'
import { publicApi } from '../../../lib/api.js'
import { lawLinks } from '../../../lib/blocks.js'

function Basis({ basis }) {
  const link = lawLinks({ legislation: [basis.article] })[0]
  return (
    <p className="rule-public-basis">
      {link ? <a className="cite-link" href={link.href}>{link.label}</a> : <span className="cite-link">{basis.article}</span>}
      <q>{basis.quote}</q>
    </p>
  )
}

/**
 * The rules the Sở approved for this procedure, in plain words, each with the article it rests on and the quote. The
 * server sends no rule ids, so what shows here is what the citizen can check against the law.
 */
export default function ApprovedRules({ code }) {
  const [state, setState] = useState({ status: 'loading' }) // loading | ready { rules } | error { message }
  const [again, setAgain] = useState(0)
  useEffect(() => {
    let live = true
    setState({ status: 'loading' })
    publicApi(`/services/${encodeURIComponent(code)}/facts`).then(
      (answer) => { if (live) setState({ status: 'ready', rules: answer.rules }) },
      (e) => { if (live && !e.superseded) setState({ status: 'error', message: e.message }) },
    )
    return () => { live = false }
  }, [code, again])
  return (
    <section className="proc-rules" aria-labelledby="h-rules" aria-busy={state.status === 'loading'}>
      <h3 id="h-rules" className="blk-title">Quy tắc đã duyệt</h3>
      {state.status === 'loading' && <div className="skeleton" style={{ '--sk-w': '100%', '--sk-h': '72px' }} />}
      {state.status === 'error' && (
        <div className="notice-card" data-tone="error" role="alert">
          <p>Chưa đọc được các quy tắc đã duyệt: {state.message} Phần còn lại của trang vẫn dùng được.</p>
          <div className="blk-actions"><button type="button" className="btn" onClick={() => setAgain((n) => n + 1)}>Thử lại</button></div>
        </div>
      )}
      {state.status === 'ready' && state.rules.length === 0 && (
        <p className="proc-hint">Thủ tục này chưa có quy tắc riêng. Phiếu chuẩn bị dùng danh sách giấy tờ chung ở trên.</p>
      )}
      {state.status === 'ready' && state.rules.length > 0 && (
        <ul className="rule-public-list">
          {state.rules.map((rule, i) => (
            <li key={i} className="rule-public">
              <p className="rule-public-when"><b>{rule.when}</b></p>
              <ul className="rule-public-then">{rule.then.map((t, j) => <li key={j}>{t}</li>)}</ul>
              <Basis basis={rule.basis} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
