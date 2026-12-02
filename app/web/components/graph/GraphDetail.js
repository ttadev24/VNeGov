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
import { ArrowSquareOut, Info, X } from '@phosphor-icons/react'

const KIND = { old: 'Phường/xã cũ', area: 'Phường/xã mới', service: 'Thủ tục', doc: 'Văn bản' }

/** A ward, service or document named in the panel: pressing it chooses that box in the graph. */
function Ref({ r, onPick, children }) {
  return <button type="button" className="graph-ref" onClick={() => onPick(r.key)}>{children ?? r.name}</button>
}

function Refs({ items, onPick }) {
  return <ul className="graph-refs">{items.map((r) => <li key={r.key}><Ref r={r} onPick={onPick} /></li>)}</ul>
}

function Articles({ items }) {
  return (
    <ul className="graph-articles">
      {items.map((a) => <li key={a.key}>{a.href ? <a href={a.href}>{a.name}</a> : <span>{a.name}</span>}</li>)}
    </ul>
  )
}

function Part({ title, children }) {
  return (
    <section className="graph-detail-part">
      <h3>{title}</h3>
      {children}
    </section>
  )
}

function Open({ href, children }) {
  if (!href) return null
  return <a className="btn graph-detail-open" href={href}><ArrowSquareOut aria-hidden="true" weight="bold" />{children}</a>
}

function Body({ detail, onPick }) {
  if (detail.kind === 'old') {
    return <Part title="Nay thuộc"><Refs items={detail.areas} onPick={onPick} /></Part>
  }
  if (detail.kind === 'area') {
    return (
      <>
        <Part title={`Gồm ${detail.olds.length} phường/xã cũ`}><Refs items={detail.olds} onPick={onPick} /></Part>
        <Part title="Thủ tục áp dụng"><Refs items={detail.services} onPick={onPick} /></Part>
      </>
    )
  }
  if (detail.kind === 'service') {
    return (
      <>
        <Part title="Áp dụng tại">
          <Refs items={detail.areas} onPick={onPick} />
          <p className="graph-detail-note">Gồm {detail.oldCount} phường/xã cũ.</p>
        </Part>
        <Part title={`Căn cứ pháp lý: ${detail.docs.length} văn bản, ${detail.articleCount} điều`}>
          <ul className="graph-docs">
            {detail.docs.map((d) => (
              <li key={d.key}>
                <Ref r={d} onPick={onPick}><span className="graph-ref-code">{d.code}</span>{d.title && <span className="graph-ref-title">{d.title}</span>}</Ref>
                <Articles items={d.articles} />
              </li>
            ))}
          </ul>
        </Part>
      </>
    )
  }
  return (
    <>
      <Part title={`Dùng cho ${detail.services.length} thủ tục`}><Refs items={detail.services} onPick={onPick} /></Part>
      <Part title="Điều luật"><Articles items={detail.articles} /></Part>
    </>
  )
}

/**
 * The detail panel of /do-thi (DESIGN.md section 5, Graph page): what `graphDetail` gives for the pinned box, or, with `detail`
 * null, how to use the graph and its totals from `graphSummary`. The heading stays in one live region in both states, so a screen
 * reader announces each box chosen.
 */
export default function GraphDetail({ detail, summary, headingId, onPick, onClear }) {
  const title = !detail ? 'Chi tiết ô đang chọn' : detail.kind === 'doc' ? detail.title || detail.code : detail.name
  const code = detail?.kind === 'doc' ? (detail.title ? detail.code : '') : detail?.code ? `Mã ${detail.code}` : ''
  return (
    <aside className="graph-detail" aria-label="Chi tiết ô đang chọn" data-empty={detail ? undefined : ''}>
      <div className="graph-detail-head">
        {detail && (
          <p className="graph-detail-kind">
            {KIND[detail.kind]}
            <button type="button" className="icon-btn graph-detail-clear" aria-label="Bỏ chọn" title="Bỏ chọn" onClick={onClear}><X aria-hidden="true" weight="bold" /></button>
          </p>
        )}
        <div aria-live="polite">
          <h2 id={headingId}>{title}</h2>
        </div>
        {code && <p className="graph-detail-code">{code}</p>}
        {detail?.kind === 'old' && (detail.district || detail.split > 0) && (
          <p className="graph-detail-meta">
            {detail.district}
            {detail.split > 0 && <span className="graph-split">Tách {detail.split}</span>}
          </p>
        )}
        {detail && detail.kind !== 'doc' && <Open href={detail.href}>{detail.kind === 'service' ? 'Mở trang thủ tục' : 'Mở trang'}</Open>}
      </div>
      {detail
        ? <Body detail={detail} onPick={onPick} />
        : (
          <div className="graph-detail-empty">
            <Info aria-hidden="true" weight="bold" />
            <p>Chọn một ô trong đồ thị để xem chi tiết: tên đầy đủ, trang của nó và các điều luật liên quan.</p>
            <p className="graph-detail-note">Đồ thị đang có {summary.olds} phường/xã cũ, {summary.areas} phường/xã mới, {summary.services} thủ tục và {summary.docs} văn bản.</p>
          </div>
        )}
    </aside>
  )
}
