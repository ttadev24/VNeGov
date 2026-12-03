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
import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, ArrowSquareOut, DownloadSimple, Graph } from '@phosphor-icons/react'
import { TYPE_LABEL, byName, kindOf } from '../../lib/graphEntities.js'
import { durationText } from '../../lib/helpers.js'
import { TYPE_TONE, groupByType, iconOf } from './look.js'

/** The facts of one entity, only those the data holds. A fact may be a list of entities to move to. */
function factsOf(n, eg) {
  const near = (type, sub) => [...(eg.adj.get(n.id) ?? [])].map((id) => eg.nodes.get(id)).filter((x) => x?.type === type && (!sub || x.sub === sub))
  const count = (type) => near(type).length
  const rows = [['Loại thực thể', kindOf(n)]]
  if (n.type === 'area' && n.sub === 'old') {
    if (n.district) rows.push(['Thuộc (trước sắp xếp)', n.district])
    rows.push([n.split ? `Nay thuộc ${n.split} đơn vị` : 'Nay thuộc', near('area', 'new')])
  }
  if (n.type === 'area' && n.sub === 'new') {
    if (n.code) rows.push(['Mã đơn vị', n.code])
    rows.push(['Thay cho', `${count('area')} phường/xã cũ`], ['Thủ tục áp dụng', `${count('service')} thủ tục`])
  }
  if (n.type === 'service') {
    if (n.code) rows.push(['Mã thủ tục', n.code])
    if (n.field) rows.push(['Lĩnh vực', n.field])
    if (n.provider) rows.push(['Cơ quan giải quyết', n.provider])
    if (n.days) rows.push(['Thời hạn', durationText(n.days)])
    rows.push(['Căn cứ pháp lý', `${count('doc')} văn bản`], ['Giấy tờ cần', `${count('paper')} loại`])
  }
  if (n.type === 'agency') rows.push(['Giải quyết', `${count('service')} thủ tục`])
  if (n.type === 'doc') {
    if (n.code) rows.push(['Số hiệu', n.code])
    if (n.title) rows.push(['Tên văn bản', n.title])
    rows.push(['Điều được trích', `${n.articles} điều`], ['Thủ tục trích dẫn', near('service')])
  }
  if (n.type === 'paper') rows.push(['Tên đầy đủ', n.full], ['Thủ tục cần', near('service')])
  if (n.type === 'article') rows.push(['Thuộc văn bản', near('doc')])
  return rows
}

function Pick({ n, onPick, extra }) {
  const Icon = iconOf(n)
  return (
    <button type="button" className="ge-pick" onClick={() => onPick(n.id)}>
      <span className="tile" data-tone={TYPE_TONE[n.type]} aria-hidden="true"><Icon weight="fill" /></span>
      <span className="ge-pick-name">{n.name}</span>
      {extra && <span className="ge-pick-meta">{extra}</span>}
      <ArrowRight aria-hidden="true" />
    </button>
  )
}

function Links({ ids, eg, onPick }) {
  return groupByType(ids, eg).map(([t, list]) => (
    <section key={t} className="ge-group" aria-label={`${TYPE_LABEL[t]} (${list.length})`}>
      <h4>{TYPE_LABEL[t]} <span>{list.length}</span></h4>
      <ul>{list.map((n) => <li key={n.id}><Pick n={n} onPick={onPick} /></li>)}</ul>
    </section>
  ))
}

/**
 * "Chi tiết thực thể" and "Thực thể liên quan nổi bật" (DESIGN.md section 5, Graph page) for `target`: an entity (`{ id }`) or a
 * held kind (`{ cluster, name }`). Moving to another entity goes through `onPick(id)`.
 */
export default function EntityPanel({ eg, target, onPick, headingId }) {
  const [tab, setTab] = useState('info')
  if (!target) {
    return (
      <section className="ge-card" aria-labelledby={headingId}>
        <h2 id={headingId} className="ge-title">Chi tiết thực thể</h2>
        <p className="ge-empty">Chọn một ô trong đồ thị để xem chi tiết và các liên kết của nó.</p>
      </section>
    )
  }
  const n = target.id ? eg.nodes.get(target.id) : null
  const ids = n ? [...(eg.adj.get(n.id) ?? [])] : target.cluster.members
  const Icon = n ? iconOf(n) : iconOf({ type: target.cluster.type, sub: 'old' })
  const tone = TYPE_TONE[n ? n.type : target.cluster.type]
  const top = ids.map((id) => eg.nodes.get(id)).filter(Boolean).sort((a, b) => eg.adj.get(b.id).size - eg.adj.get(a.id).size || byName(a, b)).slice(0, 3)
  const tabs = n ? [['info', 'Thông tin chung'], ['links', `Liên kết (${ids.length})`], ['data', 'Dữ liệu']] : [['links', `Thành viên (${ids.length})`]]
  const shown = tabs.some(([t]) => t === tab) ? tab : tabs[0][0]
  return (
    <>
      <section className="ge-card" aria-labelledby={headingId}>
        <h2 id={headingId} className="ge-title">Chi tiết thực thể</h2>
        <div className="ge-head" data-tone={tone}>
          <span className="tile" data-tone={tone} aria-hidden="true"><Icon weight="fill" /></span>
          <div>
            <h3>{n ? n.name : target.name}</h3>
            <span className="chip" data-tone="info">{n ? kindOf(n) : `Cụm ${TYPE_LABEL[target.cluster.type].toLowerCase()}`}</span>
            {n?.hit && <span className="chip" data-tone="warn">Tên bạn tìm</span>}
          </div>
        </div>
        <div className="ge-tabs" role="tablist" aria-label="Các phần của chi tiết" onKeyDown={(e) => {
          const i = tabs.findIndex(([t]) => t === shown)
          const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]
          if (next === undefined) return
          e.preventDefault()
          const [t] = tabs[(next + tabs.length) % tabs.length]
          setTab(t)
          document.getElementById(`ge-tab-${t}`)?.focus()
        }}>
          {tabs.map(([t, label]) => (
            <button key={t} type="button" role="tab" id={`ge-tab-${t}`} aria-selected={shown === t} aria-controls="ge-panel" tabIndex={shown === t ? 0 : -1} onClick={() => setTab(t)}>{label}</button>
          ))}
        </div>
        <div id="ge-panel" role="tabpanel" aria-labelledby={`ge-tab-${shown}`} className="ge-panel">
          {shown === 'info' && (
            <dl className="ge-facts">
              {factsOf(n, eg).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{Array.isArray(value)
                    ? <span className="ge-inline">{value.map((x) => <button key={x.id} type="button" className="ge-link" onClick={() => onPick(x.id)}>{x.name}</button>)}</span>
                    : value}</dd>
                </div>
              ))}
              {n.href && <div><dt>Địa chỉ dữ liệu (URI)</dt><dd className="mono ge-uri">{n.href}</dd></div>}
            </dl>
          )}
          {shown === 'links' && <div className="ge-links"><Links ids={ids} eg={eg} onPick={onPick} /></div>}
          {shown === 'data' && (
            <div className="ge-data">
              {n.href
                ? <p>Thực thể này có địa chỉ riêng trong dữ liệu mở liên kết: <code>{n.href}</code></p>
                : <p>Thực thể này nằm trong dữ liệu của thủ tục ({n.type === 'agency' ? 'cơ quan giải quyết' : 'giấy tờ cần nộp'}), không có địa chỉ riêng.</p>}
              <p className="ge-data-acts">
                {n.href && <a className="btn btn-line" href={n.href} target="_blank" rel="noopener noreferrer"><ArrowSquareOut aria-hidden="true" />Mở dữ liệu<span className="sr-only"> (mở tab mới)</span></a>}
                {n.type === 'service' && n.code && <Link className="btn btn-line" href={`/thu-tuc?ma=${encodeURIComponent(n.code)}`}><ArrowRight aria-hidden="true" />Xem thủ tục</Link>}
                <a className="btn btn-line" href="/id/graph.jsonld" download="graph.jsonld"><DownloadSimple aria-hidden="true" />Tải JSON-LD</a>
              </p>
            </div>
          )}
        </div>
      </section>
      {n && top.length > 0 && (
        <section className="ge-card" aria-labelledby="ge-top-h">
          <h2 id="ge-top-h" className="ge-title">Thực thể liên quan nổi bật</h2>
          <ul className="ge-top">{top.map((x) => <li key={x.id}><Pick n={x} onPick={onPick} extra={`${eg.adj.get(x.id).size} liên kết`} /></li>)}</ul>
          {ids.length > 3 && (
            <button type="button" className="btn btn-primary ge-all" onClick={() => { setTab('links'); document.getElementById('ge-tab-links')?.focus() }}>
              <Graph aria-hidden="true" />Xem toàn bộ {ids.length} liên kết
            </button>
          )}
        </section>
      )}
    </>
  )
}
