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
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowSquareOut, CaretLeft, Copy, ListChecks, MagnifyingGlass } from '@phosphor-icons/react'
import { publicApi } from '../../../lib/api.js'
import { actionHref, curlCommand, lawLinks, serviceFacts } from '../../../lib/blocks.js'
import { serviceTail } from '../../../lib/serviceRow.js'
import { notesOf, papersOf } from '../../../lib/paperProcedures.js'
import FactsBlock from '../../../components/answer/blocks/FactsBlock.js'
import DocsBlock from '../../../components/answer/blocks/DocsBlock.js'
import StepsBlock from '../../../components/answer/blocks/StepsBlock.js'
import ApprovedRules from './ApprovedRules.js'
import CiteLink from '../../../components/ui/CiteLink.js'
import { useLawLabels } from '../../../lib/useLawLabels.js'

// The published record of one procedure, as the open-data address serves it.
async function readRecord(code) {
  const res = await fetch(`/id/service/${encodeURIComponent(code)}`, { headers: { Accept: 'application/ld+json' } })
  if (!res.ok) throw new Error(res.status === 404 ? 'Không tìm thấy thủ tục này.' : 'Chưa đọc được thủ tục này.')
  return res.json()
}

function OpenData({ code }) {
  const [copied, setCopied] = useState('')
  const command = curlCommand(location.origin, code)
  async function copy() {
    try {
      await navigator.clipboard.writeText(command)
      setCopied('Đã sao chép lệnh.')
    } catch {
      setCopied('Trình duyệt không cho sao chép; hãy chọn và chép lệnh bằng tay.')
    }
  }
  return (
    <section className="proc-open" aria-labelledby="h-open">
      <h3 id="h-open" className="blk-title">Dữ liệu mở</h3>
      <p className="proc-hint">Máy đọc được bản ghi này ở địa chỉ riêng của thủ tục.</p>
      <pre className="code" tabIndex={0}><code>{command}</code></pre>
      <button type="button" className="btn btn-sm" onClick={copy}><Copy aria-hidden="true" />Sao chép lệnh</button>
      <p className="proc-hint" role="status">{copied}</p>
    </section>
  )
}

function Detail({ summary, record, onRetry }) {
  const { status, ld, message } = record
  const labels = useLawLabels()
  if (status === 'loading') {
    return (
      <div aria-busy="true" aria-label="Đang đọc thủ tục">
        <div className="skeleton" style={{ '--sk-w': '60%' }} />
        <div className="skeleton" style={{ '--sk-w': '100%', '--sk-h': '96px' }} />
        <div className="skeleton" style={{ '--sk-w': '100%', '--sk-h': '160px' }} />
      </div>
    )
  }
  if (status === 'error') {
    return (
      <div className="notice-card" data-tone="error" role="alert">
        <p className="notice-title">Chưa đọc được thủ tục</p>
        <p>{message} Danh sách thủ tục vẫn dùng được.</p>
        <div className="blk-actions"><button type="button" className="btn btn-primary" onClick={onRetry}>Thử lại</button></div>
      </div>
    )
  }
  const facts = serviceFacts(ld)
  const docs = papersOf(ld.documentsRequired).map((d) => ({ name: d.name, required: d.required !== false, ...(d.condition && { condition: d.condition }) }))
  const notes = notesOf(ld.documentsRequired)
  const laws = lawLinks(ld)
  const portal = actionHref({ kind: 'portal', href: ld['dcterms:source'] })
  return (
    <article className="proc-detail-body">
      <header className="proc-head">
        <div>
          <p className="proc-code">{summary.code}</p>
          <h2>{summary.name}</h2>
        </div>
        <Link className="btn btn-primary" href={actionHref({ kind: 'checklist' }, { serviceCode: summary.code })}><ListChecks aria-hidden="true" />Lập phiếu chuẩn bị</Link>
      </header>
      {facts.length > 0 && <FactsBlock items={facts} uid="proc" />}
      {(facts.some((f) => f.note) || notes.length > 0) && (
        <ul className="proc-notes">
          {facts.filter((f) => f.note).map((f) => <li key={f.key}><b>{f.label}:</b> {f.note}</li>)}
          {notes.map((n) => <li key={n.key ?? n.name}><b>Lưu ý:</b> {n.name}</li>)}
        </ul>
      )}
      <div className="proc-cols">
        {docs.length > 0 && <DocsBlock items={docs} />}
        <OpenData code={summary.code} />
      </div>
      <ApprovedRules code={summary.code} />
      {ld['x:steps']?.length > 0 && <StepsBlock items={ld['x:steps']} />}
      {laws.length > 0 && (
        <section className="blk" aria-labelledby="h-laws">
          <h3 id="h-laws" className="blk-title">Căn cứ pháp lý</h3>
          <ul className="law-links">{laws.map((l) => <li key={l.href}><CiteLink slug={l.href.replace('/id/law/', '')} labels={labels} /></li>)}</ul>
        </section>
      )}
      {portal && <p><a className="btn" href={portal} target="_blank" rel="noopener noreferrer"><ArrowSquareOut aria-hidden="true" />Mở trên Cổng Dịch vụ công</a></p>}
    </article>
  )
}

function Procedures() {
  const ma = useSearchParams().get('ma')
  const [list, setList] = useState({ status: 'loading' }) // loading | ready { services } | error { message }
  const [find, setFind] = useState('')
  const [record, setRecord] = useState({ status: 'loading' })
  const [again, setAgain] = useState(0) // bumped by "Thử lại" so the same code is read once more

  const loadList = useCallback(() => {
    setList({ status: 'loading' })
    publicApi('/services').then((services) => setList({ status: 'ready', services }), (e) => setList({ status: 'error', message: e.message }))
  }, [])
  useEffect(loadList, [loadList])

  const services = list.status === 'ready' ? list.services : []
  const active = services.find((s) => s.code === ma) ?? (ma ? null : services[0] ?? null)

  useEffect(() => {
    if (!active) return undefined
    let current = true
    setRecord({ status: 'loading' })
    readRecord(active.code).then((ld) => current && setRecord({ status: 'ready', ld }), (e) => current && setRecord({ status: 'error', message: e.message }))
    return () => { current = false }
  }, [active?.code, again])

  const shown = useMemo(() => {
    const q = find.trim().toLowerCase()
    return q ? services.filter((s) => s.name.toLowerCase().includes(q) || s.code.includes(q)) : services
  }, [services, find])

  return (
    <section className="proc-page" aria-labelledby="h-proc">
      <h1 id="h-proc">Thủ tục</h1>
      <p className="ask-lead">Lệ phí, thời hạn và giấy tờ đọc từ bản ghi đã công bố của từng thủ tục.</p>

      {list.status === 'error' && (
        <div className="notice-card" data-tone="error" role="alert">
          <p className="notice-title">Chưa đọc được danh sách thủ tục</p>
          <p>{list.message} Bạn vẫn hỏi đáp được.</p>
          <div className="blk-actions">
            <button type="button" className="btn btn-primary" onClick={loadList}>Thử lại</button>
            <Link className="btn" href="/hoi-dap">Hỏi đáp</Link>
          </div>
        </div>
      )}

      {list.status === 'loading' && (
        <div className="proc-layout" aria-busy="true" aria-label="Đang đọc danh sách thủ tục">
          <div className="proc-list">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ '--sk-h': '44px' }} />)}</div>
          <div className="proc-detail"><div className="skeleton" style={{ '--sk-w': '60%' }} /><div className="skeleton" style={{ '--sk-h': '160px' }} /></div>
        </div>
      )}

      {list.status === 'ready' && services.length === 0 && (
        <div className="ask-empty">
          <p>Chưa có thủ tục nào được công bố. Bạn vẫn có thể hỏi đáp.</p>
          <Link className="btn btn-primary" href="/hoi-dap">Hỏi đáp</Link>
        </div>
      )}

      {list.status === 'ready' && services.length > 0 && (
        <div className="proc-layout" data-picked={ma ? '' : undefined}>
          <nav className="proc-list" aria-label="Danh sách thủ tục">
            <div className="proc-search">
              <MagnifyingGlass aria-hidden="true" />
              <label htmlFor="proc-find" className="visually-hidden">Tìm thủ tục</label>
              <input id="proc-find" type="search" value={find} placeholder="Tìm thủ tục" autoComplete="off" onChange={(e) => setFind(e.target.value)} />
            </div>
            {shown.length === 0 && <p className="proc-hint">Không có thủ tục nào khớp “{find.trim()}”.</p>}
            <ul>
              {shown.map((s) => (
                <li key={s.code}>
                  <Link href={`/thu-tuc?ma=${encodeURIComponent(s.code)}`} aria-current={active?.code === s.code ? 'page' : undefined}>
                    <b>{s.name}</b>
                    <small>{s.code} · {serviceTail(s)}</small>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="proc-detail">
            <Link className="btn btn-ghost proc-back" href="/thu-tuc"><CaretLeft aria-hidden="true" />Tất cả thủ tục</Link>
            {active
              ? <Detail summary={active} record={record} onRetry={() => setAgain((n) => n + 1)} />
              : (
                <div className="notice-card">
                  <p className="notice-title">Không tìm thấy thủ tục này</p>
                  <p>Mã thủ tục trong địa chỉ không có trong danh sách đã công bố.</p>
                  <div className="blk-actions"><Link className="btn btn-primary" href="/thu-tuc">Xem tất cả thủ tục</Link></div>
                </div>
              )}
          </div>
        </div>
      )}
    </section>
  )
}

export default function ProceduresPage() {
  return (
    <Suspense fallback={null}>
      <Procedures />
    </Suspense>
  )
}
