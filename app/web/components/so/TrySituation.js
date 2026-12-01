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
'use client'
import { useEffect, useId, useState } from 'react'
import { ArrowClockwise, Check, Info, Plus } from '@phosphor-icons/react'
import { api } from '../../lib/api.js'
import { readerHttpMessage } from '../../lib/reader.js'

const DELAY_MS = 350

/**
 * The trial box: the officer picks an answer for each question and sees the checklist the server would give a citizen.
 * It asks POST /api/rules/:code/try, the same evaluateChecklist the citizen's checklist runs, so nothing is computed here.
 * `ruleSet` is the rule set on screen (draft included) and `service` the procedure on screen.
 */
export default function TrySituation({ code, ruleSet, service }) {
  const uid = useId()
  const [facts, setFacts] = useState({})
  const [result, setResult] = useState({ status: 'loading' }) // loading | ready { checklist, next } | error { message }
  const [again, setAgain] = useState(0)
  const asked = ruleSet.facts.filter((f) => f.question && f.options.length > 0)
  const rulesKey = JSON.stringify([ruleSet, service?.documentsRequired])

  useEffect(() => {
    const call = new AbortController()
    setResult((r) => (r.status === 'ready' ? r : { status: 'loading' }))
    const timer = setTimeout(async () => {
      try {
        const answer = await api(`/rules/${encodeURIComponent(code)}/try`, { method: 'POST', body: { facts, ruleSet, service }, signal: call.signal })
        setResult({ status: 'ready', ...answer })
      } catch (e) {
        if (call.signal.aborted || e.superseded) return
        setResult({ status: 'error', message: readerHttpMessage(e) })
      }
    }, DELAY_MS)
    return () => {
      clearTimeout(timer)
      call.abort()
    }
  }, [code, facts, rulesKey, again])

  const pick = (id, value) => setFacts((cur) => {
    const { [id]: was, ...rest } = cur
    return was === value ? rest : { ...cur, [id]: value }
  })

  return (
    <section className="try-panel" aria-labelledby={`${uid}-h`}>
      <h3 id={`${uid}-h`}>Thử hoàn cảnh</h3>
      {asked.length === 0 && <p className="rule-note">Chưa có sự kiện nào để thử. Khai báo sự kiện ở mục Sự kiện hoàn cảnh.</p>}
      {asked.map((fact) => (
        <div key={fact.id} className="try-fact" role="group" aria-label={fact.question}>
          <p className="try-q">{fact.question}</p>
          <div className="try-choices">
            {fact.options.map((o) => (
              <button key={o.value} type="button" className="rule-choice" aria-pressed={facts[fact.id] === o.value} onClick={() => pick(fact.id, o.value)}>
                {facts[fact.id] === o.value && <Check aria-hidden="true" weight="bold" />}{o.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div aria-live="polite" aria-busy={result.status === 'loading'}>
        {result.status === 'loading' && (
          <div aria-label="Đang tính phiếu thử">
            <div className="skeleton" style={{ '--sk-w': '100%', '--sk-h': '24px' }} />
            <div className="skeleton" style={{ '--sk-w': '80%', '--sk-h': '24px' }} />
          </div>
        )}
        {result.status === 'error' && (
          <div className="rule-error" role="alert">
            <p>Chưa tính được phiếu thử. {result.message} Bộ quy tắc đang soạn vẫn còn nguyên.</p>
            <button type="button" className="btn btn-sm" onClick={() => setAgain((n) => n + 1)}><ArrowClockwise aria-hidden="true" />Thử lại</button>
          </div>
        )}
        {result.status === 'ready' && (
          <>
            {result.checklist.items.length === 0 ? (
              <p className="rule-note">Thủ tục này chưa có giấy tờ nào. Thêm giấy tờ ở tab Thông tin thủ tục.</p>
            ) : (
              <ul className="try-items">
                {result.checklist.items.map((item) => (
                  <li key={item.key ?? item.name} data-added={item.basis ? 'yes' : undefined}>
                    <span className="try-dot" aria-hidden="true">{item.basis ? <Plus weight="bold" /> : <Check weight="bold" />}</span>
                    <span>
                      <b>{item.name}</b>
                      <small>{item.basis ? 'Thêm bởi quy tắc' : item.required === 'yes' ? 'Bắt buộc' : `Tuỳ trường hợp${item.condition ? `: ${item.condition}` : ''}`}</small>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {result.checklist.notes.length > 0 && <ul className="try-notes">{result.checklist.notes.map((n, i) => <li key={i}>{n.text}</li>)}</ul>}
            {result.next && <p className="rule-note">Còn chờ câu trả lời: {result.next.question}</p>}
          </>
        )}
      </div>
      <p className="rule-note"><Info aria-hidden="true" />Phiếu chuẩn bị của người dân dùng đúng kết quả này.</p>
    </section>
  )
}
