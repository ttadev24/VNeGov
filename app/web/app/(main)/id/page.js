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
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { CaretLeft } from '@phosphor-icons/react'
import { linkedGraph } from '../../../lib/api.js'
import { entityRows } from '../../../lib/helpers.js'
import { withAsOf } from '../../../lib/asOf.js'
import { bannerDay, crosswalkLinks, crosswalkView, legalChip, replacementLead, statusDay } from '../../../lib/lawStatus.js'
import { useViewDay } from '../../../lib/useViewDay.js'
import { Chip } from '../../../components/ui/Chip.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'

const TYPES = { AdministrativeArea: 'Đơn vị hành chính', GovernmentService: 'Thủ tục hành chính', Legislation: 'Văn bản pháp luật', Question: 'Câu hỏi Sở đã trả lời' }

// Only the crosswalk is wanted from the evidence answer. A failed or unreadable answer is an error the page says in words.
async function fetchCrosswalk(signal) {
  const res = await fetch('/public/evidence', { signal, headers: { Accept: 'application/json' } })
  if (!res.ok) return { status: 'error', reason: `HTTP ${res.status}` }
  let body
  try {
    body = await res.json()
  } catch (e) {
    if (signal.aborted) throw e
    return { status: 'error', reason: `the answer is not valid JSON: ${e.message}` }
  }
  return crosswalkView(body)
}

// The article of the new law that matches this one (its law has a last day). Nothing here looks like a good result when the table could not be read.
function Corresponding({ lead, view, links, retry }) {
  if (view.status === 'error') {
    return (
      <ErrorBlock message="Không tải được bảng đối chiếu nên chưa hiện được điều tương ứng." kept={null} onRetry={retry} />
    )
  }
  if (view.status !== 'ready') return <p className="status">Đang tìm điều tương ứng…</p>
  if (!links.length) return <p className="status">Bảng đối chiếu chưa có điều tương ứng.</p>
  return (
    <p className="xw-line">
      {lead}{' '}
      {links.map((l, i) => <span key={l.href}>{i > 0 && ', '}<a className="xw-link" href={l.href}>{l.text}</a></span>)}
    </p>
  )
}

// The BFF serves this page for every /id/... address a browser opens, so the address itself says what to show.
export default function EntityPage() {
  const [path] = useState(() => location.pathname)
  const [node, setNode] = useState(null)
  const [names, setNames] = useState(new Map())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  // A law article is stated for this day (today when null): ?asOf= in the address, else the day of «Xem như ngày». The
  // banner names the same day (bannerDay), so the two never disagree.
  const [search] = useState(() => location.search)
  const viewing = bannerDay(path, search, useViewDay()).day
  const [crosswalk, setCrosswalk] = useState({ status: 'idle' })
  const [attempt, setAttempt] = useState(0)
  // The server states the status for the day it was asked; the node is only drawn once that answer is the latest (busy covers the wait).
  const chip = legalChip(node, viewing)
  const isLaw = path.startsWith('/id/law/')
  const lead = replacementLead(node, chip) // set when the law has a last day, whatever day is viewed
  const needsCrosswalk = isLaw && lead !== null && !busy && !error
  const crosswalkReady = useRef(false) // the table does not depend on the day: read it once

  useEffect(() => {
    // A change of day starts a new read and drops the one on its way, so the card never shows the old day's answer.
    const gone = new AbortController()
    async function load() {
      setBusy(true)
      setError('')
      try {
        const res = await fetch(withAsOf(path, viewing), { headers: { Accept: 'application/ld+json' }, signal: gone.signal })
        if (res.status === 404) setError('Không tìm thấy')
        else if (!res.ok) setError(`Lỗi ${res.status}`)
        else setNode(await res.json())
      } catch {
        if (gone.signal.aborted) return
        setError('Không đọc được dữ liệu liên kết, vui lòng thử lại')
      }
      setBusy(false)
      // Names of the linked resources arrive later; until then (or if the graph fails) the card shows their paths.
      const graph = await linkedGraph().catch(() => null)
      if (gone.signal.aborted) return
      setNames(new Map((graph?.['@graph'] ?? []).filter((n) => n.name)
        .map((n) => [n['@id'], n.isPartOf?.legislationIdentifier ? `${n.isPartOf.legislationIdentifier}, ${n.name}` : n.name])))
    }
    load()
    return () => gone.abort()
  }, [path, viewing])

  useEffect(() => {
    if (!needsCrosswalk || crosswalkReady.current) return undefined
    const gone = new AbortController()
    setCrosswalk({ status: 'loading' })
    fetchCrosswalk(gone.signal).then(
      (view) => {
        if (gone.signal.aborted) return
        if (view.status === 'error') console.error('id:', view.reason)
        crosswalkReady.current = view.status === 'ready'
        setCrosswalk(view)
      },
      (e) => {
        if (gone.signal.aborted) return
        console.error('id:', e)
        setCrosswalk({ status: 'error', reason: e.message })
      },
    )
    return () => gone.abort()
  }, [needsCrosswalk, attempt])

  const articleId = path.replace(/^\/id\/law\//, '').replace(/\/+$/, '')
  const type = [node?.['@type']].flat().map((t) => TYPES[t] ?? t).join(', ')

  // A citation chip opens this page from a sheet or an answer; going back returns there with its state.
  const [canGoBack, setCanGoBack] = useState(false)
  useEffect(() => setCanGoBack(history.length > 1), [])
  const back = canGoBack
    ? <button type="button" className="btn btn-ghost entity-back" onClick={() => history.back()}><CaretLeft aria-hidden="true" />Quay lại trang trước</button>
    : <Link className="btn btn-ghost entity-back" href="/hoi-dap"><CaretLeft aria-hidden="true" />Về Hỏi đáp</Link>

  return (
    <section className="entity-page" aria-labelledby="h-entity">
      {back}
      {busy ? (
        <div aria-busy="true" aria-label="Đang tải dữ liệu liên kết"><Skeleton lines={4} /></div>
      ) : error ? (
        <>
          <h1 id="h-entity">{error}</h1>
          <p>Không có dữ liệu liên kết tại {path}. <Link href="/do-thi">Xem đồ thị</Link></p>
        </>
      ) : (
        <article className="sheet">
          <h1 id="h-entity">{node.name ?? path}</h1>
          {type && <p className="entity-type">{type}</p>}
          {isLaw && (
            <>
              <ul className="chips kho-chips">
                {chip && <Chip tone={chip.tone} mark={chip.mark}>{chip.label}</Chip>}
                <Chip tone="warn" mark="!">Chưa có người rà</Chip>
              </ul>
              {chip && <p className="note">Tình trạng tính theo ngày {statusDay(viewing)}.</p>}
              {lead && (
                <Corresponding lead={lead} view={crosswalk} links={crosswalkLinks(crosswalk.rows, articleId)} retry={() => setAttempt((n) => n + 1)} />
              )}
            </>
          )}
          <dl className="details entity">
            {entityRows(node, names).flatMap((r, i) => [
              <dt key={`t-${i}`}>{r.label}</dt>,
              <dd key={`d-${i}`}>
                <ul className="values">
                  {r.values.map((v, j) => <li key={j}>{v.external ? <a href={v.href} target="_blank" rel="noopener noreferrer">{v.text}<span className="sr-only"> (mở trang mới)</span></a> : v.href ? <a href={v.href}>{v.text}</a> : v.text}</li>)}
                </ul>
              </dd>,
            ])}
          </dl>
          <p><a href={withAsOf(`${path}?format=jsonld`, viewing)}>Xem dữ liệu máy đọc được (JSON-LD)</a></p>
        </article>
      )}
    </section>
  )
}
