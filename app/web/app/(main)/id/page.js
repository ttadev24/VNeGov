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
import Link from 'next/link'
import { linkedGraph } from '../../../lib/api.js'
import { entityRows } from '../../../lib/helpers.js'
import { withAsOf } from '../../../lib/asOf.js'
import { useViewDay } from '../../../lib/useViewDay.js'

const TYPES = { AdministrativeArea: 'Đơn vị hành chính', GovernmentService: 'Thủ tục hành chính', Legislation: 'Văn bản pháp luật' }

// The BFF serves this page for every /id/... address a browser opens, so the address itself says what to show.
export default function EntityPage() {
  const [path] = useState(() => location.pathname)
  const [node, setNode] = useState(null)
  const [names, setNames] = useState(new Map())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const viewing = useViewDay() // a law article is stated for this day (today when null)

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
        .map((n) => [n['@id'], n.isPartOf?.legislationIdentifier ? `${n.isPartOf.legislationIdentifier} – ${n.name}` : n.name])))
    }
    load()
    return () => gone.abort()
  }, [path, viewing])

  const type = [node?.['@type']].flat().map((t) => TYPES[t] ?? t).join(', ')

  return (
    <section aria-labelledby="h-entity">
      {busy ? (
        <p className="status" role="status">Đang tải…</p>
      ) : error ? (
        <>
          <h2 id="h-entity">{error}</h2>
          <p>Không có dữ liệu liên kết tại {path}. <Link href="/do-thi">Xem đồ thị</Link></p>
        </>
      ) : (
        <article className="sheet">
          <p className="kicker">{type}</p>
          <h2 id="h-entity">{node.name ?? path}</h2>
          <dl className="details entity">
            {entityRows(node, names).flatMap((r, i) => [
              <dt key={`t-${i}`}>{r.label}</dt>,
              <dd key={`d-${i}`}>
                <ul className="values">
                  {r.values.map((v, j) => <li key={j}>{v.href ? <a href={v.href}>{v.text}</a> : v.text}</li>)}
                </ul>
              </dd>,
            ])}
          </dl>
          <p><a href={`${path}?format=jsonld`}>Xem dữ liệu máy đọc được (JSON-LD)</a></p>
        </article>
      )}
    </section>
  )
}
