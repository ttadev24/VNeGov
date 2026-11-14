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
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Flag, MagnifyingGlass, PencilSimpleLine } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { fmtDate } from '../../../../lib/helpers.js'
import { staffMe } from '../../../../lib/staffMe.js'
import { useBusy } from '../../../../lib/useBusy.js'
import { citeLabel } from '../../../../lib/checklistView.js'
import { useLawLabels } from '../../../../lib/useLawLabels.js'
import CiteLink from '../../../../components/ui/CiteLink.js'
import Skeleton from '../../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import EmptyBlock from '../../../../components/ui/EmptyBlock.js'
import ActionBar from '../../../../components/ui/ActionBar.js'

const FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'dang-dung', label: 'Đang dùng' },
  { key: 'gan-co', label: 'Gắn cờ' },
  { key: 'da-thay', label: 'Đã thay' },
]

function StatusChip({ item }) {
  if (item.status === 'gan-co') return <span className="chip" data-tone="warn"><Flag aria-hidden="true" />Luật hết hiệu lực {fmtDate(item.flag?.effectiveTo)}</span>
  if (item.status === 'da-thay') return <span className="chip">Đã thay bằng {item.replacedBy}</span>
  return <span className="chip" data-tone="ok">Đang dùng</span>
}

// A knowledge item keeps law citations (kind "law", an article slug) and procedure citations (kind "service", a code).
function Citation({ c, labels }) {
  if (c.kind === 'law' || c.kind === 'article') return <CiteLink slug={c.id} labels={labels} />
  if (c.kind === 'service') return <Link className="cite-link" href={`/thu-tuc?ma=${encodeURIComponent(c.id)}`} prefetch={false}>Thủ tục {c.id}</Link>
  return <span className="chip">{c.id}</span>
}

function Detail({ id, canRevise }) {
  const router = useRouter()
  const labels = useLawLabels()
  const { busy, error, run } = useBusy()
  const [item, setItem] = useState(null)
  const [loadError, setLoadError] = useState('')

  const load = useCallback(async () => {
    setLoadError('')
    setItem(null)
    try {
      setItem(await api(`/knowledge/${id}`))
    } catch (e) {
      if (!e.superseded) setLoadError(e.message)
    }
  }, [id])
  useEffect(() => { load() }, [load])

  const revise = () => run('Đang tạo bản cập nhật…', async () => {
    const draft = await api(`/knowledge/${id}/revise`, { method: 'POST' })
    router.push(`/so/tri-thuc?soan=${draft.id}`)
  })

  if (loadError) return <ErrorBlock message="Không tải được mục này." kept="Mục tri thức vẫn còn nguyên." onRetry={load} />
  if (!item) return <section className="card so-pane" aria-busy="true" aria-label="Đang tải mục tri thức"><Skeleton lines={4} /></section>
  return (
    <section className="card so-pane" aria-labelledby="h-item">
      <p className="so-code">{item.id}</p>
      <h2 id="h-item" className="so-question">{item.title}</h2>
      <p><StatusChip item={item} /></p>
      {item.status === 'gan-co' && (
        <p className="so-banner">Mục này trích {citeLabel(item.flag.lawSlug, labels)}, hết hiệu lực {fmtDate(item.flag.effectiveTo)}. Từ ngày đó trợ lý không trích mục này cho tới khi có bản cập nhật.</p>
      )}
      <p className="so-answer-text">{item.answer}</p>
      <ul className="chips" aria-label="Căn cứ">
        {(item.citations ?? []).map((c) => <li key={`${c.kind}:${c.id}`}><Citation c={c} labels={labels} /></li>)}
      </ul>
      <p className="so-note">Soạn: {item.draftedBy ?? 'chưa rõ'}. Duyệt: {item.approvedBy ?? 'chưa rõ'}, {fmtDate(item.approvedAt)}.</p>
      <p className="so-note">Địa chỉ cố định: <a className="so-link" href={`/id/hoi-dap/${item.id}`}>/id/hoi-dap/{item.id}</a></p>
      <details className="so-details">
        <summary>JSON-LD của mục này</summary>
        <pre className="so-pre" tabIndex={0}>{JSON.stringify(item.jsonld, null, 2)}</pre>
      </details>
      {error && <ErrorBlock message={`Chưa tạo được bản cập nhật: ${error}`} kept="Mục tri thức vẫn như cũ." onRetry={revise} />}
      <div role="status" className="so-note">{busy}</div>
      {item.status === 'da-thay' && <p className="so-note">Mục đã được thay bằng {item.replacedBy}; hãy soạn bản cập nhật từ mục mới.</p>}
      {canRevise && (
        <ActionBar always>
          <button type="button" className="btn btn-primary" disabled={Boolean(busy) || item.status === 'da-thay'} onClick={revise}><PencilSimpleLine aria-hidden="true" />Soạn bản cập nhật</button>
        </ActionBar>
      )}
    </section>
  )
}

/** Screen 11: every approved answer with its address and JSON-LD; an item that cites a law about to end is flagged by the server. */
export default function Knowledge() {
  const me = staffMe()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(null)

  const load = useCallback(async () => {
    setError('')
    try {
      setItems(await api('/knowledge'))
    } catch (e) {
      if (!e.superseded) setError(e.message)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const count = (key) => (items ?? []).filter((i) => key === 'all' || i.status === key).length
  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('vi')
    return (items ?? []).filter((i) => (filter === 'all' || i.status === filter) && (!q || `${i.id} ${i.title}`.toLocaleLowerCase('vi').includes(q)))
  }, [items, filter, query])
  const selected = shown.find((i) => i.id === selectedId) ?? shown[0]

  return (
    <div className="so-page">
      <header className="so-head">
        <div>
          <h1>Kho tri thức</h1>
          <p className="so-sub">Mọi câu trả lời đã duyệt, mỗi mục có địa chỉ cố định và JSON-LD.{items ? ` ${items.length} mục.` : ''}</p>
        </div>
        <div className="so-search">
          <MagnifyingGlass aria-hidden="true" />
          <input type="search" aria-label="Tìm mục tri thức" placeholder="Tìm tiêu đề hoặc mã KT" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </header>
      {error && (
        <ErrorBlock message="Không tải được kho tri thức." kept="Các mục đã duyệt vẫn còn nguyên." onRetry={load} />
      )}
      {!items && !error && <div aria-busy="true" aria-label="Đang tải kho tri thức"><Skeleton lines={3} height={80} /></div>}
      {items && items.length === 0 && <EmptyBlock text="Kho chưa có mục nào. Mục đầu tiên xuất hiện khi Lãnh đạo Sở duyệt một câu trả lời." action={{ href: '/so/hang-viec', label: 'Mở hàng việc' }} />}
      {items && items.length > 0 && (
        <div className="so-cq">
          <div className="so-kb">
            <div className="so-approve-list">
              <div className="so-filters" role="group" aria-label="Trạng thái mục tri thức">
                {FILTERS.map((f) => <button key={f.key} type="button" className="so-filter" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label} {count(f.key)}</button>)}
              </div>
              {shown.length === 0 && <p className="so-empty">Không có mục nào khớp.</p>}
              {shown.map((i) => (
                <button key={i.id} type="button" className="queue-card" aria-current={i.id === selected?.id ? 'true' : undefined} onClick={() => setSelectedId(i.id)}>
                  <span className="queue-card-title">{i.title}</span>
                  <span className="queue-card-meta"><span className="so-code">{i.id}</span><StatusChip item={i} /></span>
                </button>
              ))}
            </div>
            {selected && <Detail key={selected.id} id={selected.id} canRevise={me.isCv} />}
          </div>
        </div>
      )}
    </div>
  )
}
