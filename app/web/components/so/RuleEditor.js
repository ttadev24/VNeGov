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
import { useId, useState } from 'react'
import { ArrowClockwise, Check, MagnifyingGlass, Plus, Trash, Warning } from '@phosphor-icons/react'
import { api } from '../../lib/api.js'
import { readerHttpMessage } from '../../lib/reader.js'
import { OPS, addCondition, addThen, conditionsOf, otherGroup, keyFromName, newOp, removeCondition, removeThen, setBasis, setConditionFact, setMode, setThen, toggleConditionValue, whenMode } from '../../lib/ruleEdit.js'

const labelOf = (fact, value) => fact?.options.find((o) => o.value === value)?.label ?? value

// `labels` maps an article id to { cite, title }; CiteAdder still keeps the whole line as one string, which is read as it is.
const labelParts = (labels, id) => {
  const a = labels.get(id)
  return typeof a === 'string' ? { cite: a, title: '' } : a
}

/** An article as a line of text: "law, Điều N. title", or its id when the labels do not hold it. */
export function articleLabel(labels, id) {
  const a = labelParts(labels, id)
  return a ? [a.cite, a.title].filter(Boolean).join('. ') : id
}

/** The citation chip of an article (DESIGN.md section 5, Citation chip), its title beside it in plain text. */
export function ArticleCite({ labels, id }) {
  const a = labelParts(labels, id)
  return (
    <>
      <span className="rule-cite">{a?.cite ?? id}</span>
      {a?.title && <span className="rule-cite-title"> {a.title}</span>}
    </>
  )
}

/** A rule as two short sentences, NẾU and THÌ, so a proposal can be read before it is used. */
export function ruleWords(rule, facts, docs) {
  const joint = whenMode(rule) === 'all' ? ' và ' : ' hoặc '
  const when = conditionsOf(rule).map((c) => {
    const fact = facts.find((f) => f.id === c.fact)
    return `${fact?.question || c.fact}: ${c.in.map((v) => labelOf(fact, v)).join(', ')}`
  }).join(joint)
  const docName = (key) => docs.find((d) => d.key === key)?.name || key
  const then = rule.then.map((op) => {
    if (op.op === 'add-doc') return `${OPS[op.op]} ${op.doc?.name ?? ''}`.trim()
    if (op.op === 'note') return `${OPS[op.op]}: ${op.text ?? ''}`
    return `${OPS[op.op] ?? op.op} ${docName(op.key)}`
  }).join('; ')
  return { when: when || 'Luôn áp dụng', then: then || 'Chưa có việc nào' }
}

/** Finds an article of the law data in force and hands its id back; `labels` remembers how each id reads. */
export function ArticlePicker({ idPrefix, onPick, picked, labels, remember, disabled }) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState(null)
  const [error, setError] = useState('')
  const search = async () => {
    setError('')
    try {
      const list = await api(`/designer/articles?q=${encodeURIComponent(query.trim())}`)
      remember(list)
      setFound(list)
    } catch (e) {
      setFound(null)
      setError(readerHttpMessage(e))
    }
  }
  return (
    <div className="rule-picker">
      <label htmlFor={`${idPrefix}-q`}>Tìm điều luật (số văn bản, số Điều hoặc tiêu đề)</label>
      <div className="rule-search">
        <input id={`${idPrefix}-q`} value={query} maxLength={100} disabled={disabled} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search() } }} />
        <button type="button" className="btn" disabled={disabled} onClick={search}><MagnifyingGlass aria-hidden="true" />Tìm</button>
      </div>
      {error && (
        <div className="rule-error" role="alert">
          <p>Chưa tìm được điều luật. {error} Điều luật đã chọn vẫn giữ nguyên.</p>
          <button type="button" className="btn btn-sm" disabled={disabled} onClick={search}><ArrowClockwise aria-hidden="true" />Thử lại</button>
        </div>
      )}
      {found && found.length === 0 && <p className="rule-note" role="status">Không thấy điều luật nào khớp. Thử số Điều hoặc một từ trong tiêu đề.</p>}
      {found && found.length > 0 && (
        <ul className="rule-found" aria-label="Kết quả tìm điều luật">
          {found.map((a) => (
            <li key={a.id}>
              <span>{articleLabel(labels, a.id)}</span>
              <button type="button" className="btn btn-sm" disabled={disabled || picked === a.id} onClick={() => { onPick(a.id); setFound(null) }}>{picked === a.id ? 'Đã chọn' : 'Chọn'}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Conditions({ rule, facts, disabled, onChange, uid }) {
  const mode = whenMode(rule)
  const list = conditionsOf(rule)
  const word = mode === 'all' ? 'và' : 'hoặc'
  const other = otherGroup(rule)
  return (
    <div className="rule-row">
      <span className="rule-kw">Nếu</span>
      {list.length === 0 && <span className="rule-always">Không có điều kiện: quy tắc luôn áp dụng.</span>}
      <ul className="rule-list">
        {list.map((cond, i) => {
          const fact = facts.find((f) => f.id === cond.fact)
          return (
            <li key={`${cond.fact}-${i}`} className="rule-cond">
              {i > 0 && (
                <button type="button" className="rule-join" disabled={disabled || other !== null} aria-label={`Các điều kiện đang nối bằng "${word}". Bấm để đổi sang "${mode === 'all' ? 'hoặc' : 'và'}"`}
                  onClick={() => onChange(setMode(rule, mode === 'all' ? 'any' : 'all'))}>{word}</button>
              )}
              <label className="sr-only" htmlFor={`${uid}-f${i}`}>Sự kiện của điều kiện {i + 1}</label>
              <select id={`${uid}-f${i}`} className="rule-token" value={cond.fact} disabled={disabled}
                onChange={(e) => onChange(setConditionFact(rule, i, facts.find((f) => f.id === e.target.value)))}>
                {!fact && <option value={cond.fact}>{cond.fact} (chưa khai báo)</option>}
                {facts.map((f) => <option key={f.id} value={f.id}>{f.question || f.id}</option>)}
              </select>
              <span className="rule-muted">là</span>
              <span className="rule-values" role="group" aria-label={`Giá trị của điều kiện ${i + 1}`}>
                {(fact?.options ?? []).map((o) => (
                  <button key={o.value} type="button" className="rule-choice" aria-pressed={cond.in.includes(o.value)} disabled={disabled}
                    onClick={() => onChange(toggleConditionValue(rule, i, o.value))}>
                    {cond.in.includes(o.value) && <Check aria-hidden="true" weight="bold" />}{o.label}
                  </button>
                ))}
                {cond.in.filter((v) => !fact?.options.some((o) => o.value === v)).map((v) => <span key={v} className="chip">{v} (không còn)</span>)}
              </span>
              <button type="button" className="btn btn-sm" disabled={disabled} aria-label={`Bỏ điều kiện ${i + 1}`} onClick={() => onChange(removeCondition(rule, i))}><Trash aria-hidden="true" />Bỏ</button>
            </li>
          )
        })}
      </ul>
      <button type="button" className="btn btn-sm" disabled={disabled || facts.length === 0} aria-describedby={facts.length === 0 ? `${uid}-nofact` : undefined}
        onClick={() => onChange(addCondition(rule, facts[0]))}><Plus aria-hidden="true" />Thêm điều kiện</button>
      {other && (
        <div className="rule-other">
          <p className="rule-note">Quy tắc này còn một nhóm điều kiện nối bằng "{other.mode === 'all' ? 'và' : 'hoặc'}", cả nhóm phải đúng cùng lúc với nhóm trên. Nhóm này chỉ xem được ở đây, được giữ nguyên khi lưu.</p>
          <ul className="rule-list">
            {other.list.map((c, i) => {
              const fact = facts.find((f) => f.id === c.fact)
              return <li key={i} className="rule-cond"><span className="chip">{fact?.question ?? c.fact}: {c.in.map((v) => labelOf(fact, v)).join(', ')}</span></li>
            })}
          </ul>
        </div>
      )}
      {facts.length === 0 && <small id={`${uid}-nofact`} className="rule-note">Khai báo ít nhất một sự kiện ở mục Sự kiện hoàn cảnh trước.</small>}
    </div>
  )
}

function Doc({ op, docTypes, disabled, onChange, uid, i, taken }) {
  const setDoc = (change) => onChange({ ...op, doc: { ...op.doc, ...change } })
  // A key made from the name follows the name; one the officer's data file gave stays.
  const rename = (name) => {
    const others = taken.filter((k) => k !== op.doc.key)
    const auto = !op.doc.key || op.doc.key === keyFromName(op.doc.name, others)
    setDoc({ name, key: auto ? keyFromName(name, others) : op.doc.key })
  }
  return (
    <div className="rule-op-fields">
      <div className="field">
        <label htmlFor={`${uid}-n${i}`}>Tên giấy tờ</label>
        <input id={`${uid}-n${i}`} value={op.doc.name} maxLength={1000} disabled={disabled} onChange={(e) => rename(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor={`${uid}-t${i}`}>Loại giấy để nhận ảnh</label>
        <select id={`${uid}-t${i}`} value={op.doc.docType ?? ''} disabled={disabled} onChange={(e) => setDoc({ docType: e.target.value || null })}>
          <option value="">Không gắn loại giấy</option>
          {docTypes.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
      </div>
    </div>
  )
}

function Actions({ rule, docs, docTypes, disabled, onChange, uid }) {
  const taken = [...docs.map((d) => d.key), ...rule.then.filter((o) => o.op === 'add-doc').map((o) => o.doc.key)].filter(Boolean)
  return (
    <div className="rule-row">
      <span className="rule-kw">Thì</span>
      {rule.then.length === 0 && <span className="rule-always">Chưa có việc nào.</span>}
      <ul className="rule-list">
        {rule.then.map((op, i) => (
          <li key={i} className="rule-act">
            <label className="sr-only" htmlFor={`${uid}-o${i}`}>Việc {i + 1}</label>
            <select id={`${uid}-o${i}`} className="rule-token" value={op.op} disabled={disabled} onChange={(e) => onChange(setThen(rule, i, newOp(e.target.value, docs)))}>
              {Object.entries(OPS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            {op.op === 'add-doc' && <Doc op={op} docTypes={docTypes} disabled={disabled} uid={uid} i={i} taken={taken} onChange={(next) => onChange(setThen(rule, i, next))} />}
            {(op.op === 'require-doc' || op.op === 'remove-doc') && (
              <>
                <label className="sr-only" htmlFor={`${uid}-k${i}`}>Giấy tờ của việc {i + 1}</label>
                <select id={`${uid}-k${i}`} className="rule-token" value={op.key} disabled={disabled} onChange={(e) => onChange(setThen(rule, i, { ...op, key: e.target.value }))}>
                  {!docs.some((d) => d.key === op.key) && <option value={op.key}>{op.key || 'Chọn giấy tờ'}</option>}
                  {docs.filter((d) => d.key).map((d) => <option key={d.key} value={d.key}>{d.name || d.key}</option>)}
                </select>
              </>
            )}
            {op.op === 'note' && (
              <div className="field">
                <label htmlFor={`${uid}-x${i}`}>Nội dung ghi chú</label>
                <input id={`${uid}-x${i}`} value={op.text} maxLength={1000} disabled={disabled} onChange={(e) => onChange(setThen(rule, i, { ...op, text: e.target.value }))} />
              </div>
            )}
            <button type="button" className="btn btn-sm" disabled={disabled} aria-label={`Bỏ việc ${i + 1}`} onClick={() => onChange(removeThen(rule, i))}><Trash aria-hidden="true" />Bỏ</button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-sm" disabled={disabled} onClick={() => onChange(addThen(rule, newOp('add-doc')))}><Plus aria-hidden="true" />Thêm việc</button>
    </div>
  )
}

/**
 * One rule as an NẾU and THÌ block. `matches` is the server's word on the quote: true (word for word), false (not found)
 * or undefined (not checked yet). The chip says it in words; the colour only repeats it.
 */
export default function RuleEditor({ rule, number, facts, docs, docTypes, disabled, onChange, onRemove, matches, labels, remember, ai }) {
  const uid = useId()
  const chip = matches === true ? { tone: 'ok', Icon: Check, text: 'Khớp nguyên văn' } : matches === false ? { tone: 'warn', Icon: Warning, text: 'Chưa khớp nguyên văn' } : { tone: 'info', Icon: null, text: 'Chưa kiểm đoạn trích' }
  const cited = rule.basis.article
  return (
    // Named as the list beside it names the rule, by its place, not by its id.
    <article className="rule-block" aria-label={`Quy tắc ${number}`}>
      <Conditions rule={rule} facts={facts} disabled={disabled} onChange={onChange} uid={uid} />
      <Actions rule={rule} docs={docs} docTypes={docTypes} disabled={disabled} onChange={onChange} uid={uid} />
      <section className="rule-basis" aria-label="Căn cứ của quy tắc">
        <h3>Căn cứ, trích nguyên văn</h3>
        <p className="rule-cited">{cited ? <ArticleCite labels={labels} id={cited} /> : 'Chưa chọn điều luật.'}</p>
        <ArticlePicker idPrefix={`${uid}-a`} picked={cited} labels={labels} remember={remember} disabled={disabled} onPick={(id) => onChange(setBasis(rule, { article: id }))} />
        <div className="field">
          <label htmlFor={`${uid}-quote`}>Đoạn trích nguyên văn từ điều luật (ít nhất 20 ký tự)</label>
          <textarea id={`${uid}-quote`} className="rule-quote" rows={4} value={rule.basis.quote} maxLength={2000} disabled={disabled} onChange={(e) => onChange(setBasis(rule, { quote: e.target.value }))} />
        </div>
        <p className="rule-chips">
          <span className="chip" data-tone={chip.tone}>{chip.Icon && <chip.Icon aria-hidden="true" weight="bold" />}{chip.text}</span>
          {ai && <span className="chip" data-tone="info">AI đề xuất, chuyên viên sửa</span>}
        </p>
      </section>
      {/* It acts at once, so it wears the danger outline. */}
      {!disabled && <p><button type="button" className="btn btn-sm btn-danger" onClick={onRemove}><Trash aria-hidden="true" />Xoá quy tắc này</button></p>}
    </article>
  )
}
