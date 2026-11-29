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
import { useRef } from 'react'
import { Camera, CheckCircle, Warning, X } from '@phosphor-icons/react'
import { publicApi } from '../../lib/api.js'
import { itemDetail } from '../../lib/checklistView.js'
import { addPaper, confirmed, earlierPapers } from '../../lib/paperSession.js'
import { confirmedPaper, pickFiles, readFailure, settled, takeSource } from '../../lib/paperTurn.js'
import { fromPapers } from '../../lib/precheck.js'
import { useLawLabels } from '../../lib/useLawLabels.js'
import CiteLink from '../ui/CiteLink.js'
import PaperCard from '../paper/PaperCard.js'
import { STATUS } from '../checklist/ChecklistItems.js'

const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'
const GENERIC = 'giay-to-khac'
const MAX_NAME = 80
const enc = encodeURIComponent

// A warning of the server names the papers by their catalogue names, which are not always the title of a row: the row takes the
// warning whose words start with the same two words as its title ("Căn cước"). A warning no row takes is shown above the rows.
const head = (text) => text.toLowerCase().split(/[\s/]+/).slice(0, 2).join(' ')
const mentions = (text, item) => text.toLowerCase().includes(head(item.title ?? item.name))

function UnknownPaper({ card, counted, onName, onCount, onAgain }) {
  const id = `name-${card.key}`
  return (
    <div className="precheck-unknown">
      <p><Warning aria-hidden="true" />Máy chưa biết loại giấy này</p>
      {counted ? (
        <span className="chip" data-tone="info" role="status"><CheckCircle aria-hidden="true" />Đã tính vào hồ sơ</span>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); onCount() }}>
          <label htmlFor={id}>Tên giấy</label>
          <input id={id} maxLength={MAX_NAME} autoComplete="off" value={card.draft ?? ''} onChange={(e) => onName(e.target.value)} />
          <p className="help-line">Hãy gõ tên giấy này, không ghi số giấy tờ. Máy chưa biết loại giấy nên hồ sơ sẽ ở mức «Chưa đủ căn cứ» cho tới khi cán bộ xem.</p>
          <button type="submit" className="btn" disabled={!card.draft?.trim()}>Tính giấy này vào hồ sơ</button>
        </form>
      )}
      <button type="button" className="btn btn-ghost" onClick={onAgain}>Chụp lại</button>
    </div>
  )
}

/**
 * Step 2: one card for each paper of the list (DESIGN.md section 5, Paper tile). A photo is read for the card it was taken for;
 * what the reader says decides what the card shows: the paper to confirm, a paper of another type, or a paper of no known type.
 * Nothing of the photo is kept: `cards` lives in the page, and what is confirmed goes to the tab's session as everywhere else.
 */
export default function PaperStep({ checklist, precheck, state, dispatch, cards, setCards, sourceRef, onChanged }) {
  const labels = useLawLabels()
  const inputs = useRef({})
  const items = checklist.items.filter((i) => i.docType !== 'to-khai')
  const typeNames = new Map(checklist.items.filter((i) => i.docType).map((i) => [i.docType, i.title ?? i.name]))
  const issues = checklist.issues ?? []
  const homeless = issues.filter((issue) => !items.some((item) => mentions(issue.text, item)))

  const patch = (key, change) => setCards((all) => ({ ...all, [key]: { ...all[key], ...(typeof change === 'function' ? change(all[key]) : change) } }))
  const again = (key) => inputs.current[key]?.click()

  async function read(item, file) {
    const old = cards[item.key]?.url
    if (old) URL.revokeObjectURL(old)
    const { files, refused } = pickFiles([file], { max: 1 })
    if (!files.length) return setCards((all) => ({ ...all, [item.key]: { key: item.key, name: file.name, state: 'error', error: refused[0].reason, retry: false } }))
    const { last, source } = takeSource(sourceRef.current, confirmed())
    sourceRef.current = last
    const url = file.type === 'application/pdf' ? null : URL.createObjectURL(file)
    setCards((all) => ({ ...all, [item.key]: { key: item.key, source, name: file.name, url, file, state: 'reading' } }))
    const query = new URLSearchParams({ thuTuc: state.serviceCode, ...(last <= 99 && { anh: String(last) }), loai: item.docType })
    try {
      const reading = await publicApi(`/papers/read?${query}`, { method: 'POST', body: file, headers: { 'Content-Type': file.type } })
      const card = settled(reading)
      patch(item.key, { ...card, draft: (reading.name ?? '').slice(0, MAX_NAME) })
    } catch (e) {
      patch(item.key, { state: 'error', ...readFailure(e) })
    }
  }

  function confirm(item, card) {
    addPaper(confirmedPaper(card))
    patch(item.key, { confirmed: true })
    dispatch({ type: 'fill', from: 'giay', values: fromPapers(precheck.fields, earlierPapers(), typeNames) })
    onChanged()
  }

  function body(item, card) {
    const { reading } = card
    const unknown = card.state === 'none' ? reading.unknown === true : reading?.docType === GENERIC
    if (card.state === 'none' && !unknown) {
      return <PaperCard item={card} onRetake={() => again(item.key)} />
    }
    if (card.state === 'error') {
      return <PaperCard item={card} onRetry={card.retry !== false && card.file ? () => read(item, card.file) : undefined} onOther={() => again(item.key)} />
    }
    if (card.state === 'reading') return <PaperCard item={card} />
    if (unknown) {
      const counted = state.unknownPapers.some((p) => p.source === card.source)
      return <UnknownPaper card={card} counted={counted} onName={(draft) => patch(item.key, { draft })} onCount={() => dispatch({ type: 'unknownPaper', source: card.source, name: card.draft })} onAgain={() => again(item.key)} />
    }
    if (reading.docType !== item.docType) {
      return (
        <div className="precheck-unknown">
          <p><Warning aria-hidden="true" />{`Đây là ${reading.name}, không phải ${item.title ?? item.name}`}</p>
          <button type="button" className="btn" onClick={() => again(item.key)}><Camera aria-hidden="true" />Chọn ảnh khác</button>
        </div>
      )
    }
    return (
      <PaperCard
        item={card}
        onChange={(id, value) => patch(item.key, (c) => ({ values: { ...c.values, [id]: value } }))}
        onConfirm={() => confirm(item, card)}
      />
    )
  }

  return (
    <div className="precheck-paper-step">
      <p className="help-line">Mỗi giấy một thẻ. Ảnh chỉ được đọc để lấy chữ, máy không lưu ảnh. Bạn không cần xong hết mới đi tiếp.</p>
      {homeless.length > 0 && (
        <section className="check-issues" aria-labelledby="precheck-issues">
          <h3 id="precheck-issues"><Warning aria-hidden="true" weight="fill" />Cần xem lại</h3>
          <ul>{homeless.map((issue) => <li key={issue.text}>{issue.text}</li>)}</ul>
        </section>
      )}
      <ul className="precheck-papers">
        {items.map((item) => {
          const { label, tone, Icon } = STATUS[item.status] ?? STATUS.missing
          const mine = issues.filter((issue) => mentions(issue.text, item))
          const card = cards[item.key]
          const detail = itemDetail(item)
          const title = item.title ?? item.name
          const have = item.status === 'have'
          return (
            <li key={item.key} className="paper-tile" data-status={item.status} data-warned={mine.length ? '' : undefined}>
              <div className="precheck-paper-head">
                <span className="chip" data-tone={mine.length ? 'warn' : tone}>{mine.length ? <Warning aria-hidden="true" /> : <Icon aria-hidden="true" />}{mine.length ? 'Cần xem lại' : label}</span>
                <b>{title}</b>
                <span className="precheck-need">{item.required === 'yes' ? 'Bắt buộc' : 'Tuỳ trường hợp'}</span>
              </div>
              {detail && <p className="precheck-note">{detail}</p>}
              {mine.map((issue) => (
                <p key={issue.text} className="precheck-issue" role="note">
                  <Warning aria-hidden="true" />{issue.text}
                  {item.basis?.article && <> <CiteLink slug={item.basis.article} labels={labels} /></>}
                </p>
              ))}
              <div className="precheck-paper-actions">
                {item.canPhoto && (
                  <>
                    <button type="button" className="btn" onClick={() => again(item.key)}><Camera aria-hidden="true" />Chụp hoặc chọn ảnh<span className="sr-only"> {title}</span></button>
                    <input ref={(el) => { inputs.current[item.key] = el }} type="file" accept={ACCEPT} hidden tabIndex={-1} onChange={(e) => { const [file] = e.target.files; e.target.value = ''; if (file) read(item, file) }} />
                  </>
                )}
                {!have && <button type="button" className="btn" onClick={() => dispatch({ type: 'tick', key: item.key })}>Tôi có sẵn<span className="sr-only"> {title}</span></button>}
                {item.source === 'tu-danh-dau' && <button type="button" className="btn" onClick={() => dispatch({ type: 'untick', key: item.key })}>Bỏ đánh dấu<span className="sr-only"> {title}</span></button>}
              </div>
              {card && body(item, card)}
            </li>
          )
        })}
      </ul>
      {state.unknownPapers.length > 0 && (
        <section className="precheck-unknown-list" aria-labelledby="precheck-unknown">
          <h3 id="precheck-unknown">Giấy máy chưa biết loại</h3>
          <ul>
            {state.unknownPapers.map((p) => (
              <li key={p.source}>
                <span>{p.name}</span>
                <button type="button" className="btn btn-ghost" onClick={() => dispatch({ type: 'dropUnknown', source: p.source })}><X aria-hidden="true" />Bỏ<span className="sr-only"> giấy {p.name}</span></button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
