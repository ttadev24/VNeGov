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
import { Check, Warning, X } from '@phosphor-icons/react'
import { useEffect, useId, useRef, useState } from 'react'
import { FIELD_TYPES } from '../../../lib/helpers.js'
import { QUOTE, cardKey, confirmBlock, fieldProblem, flagBlocks, toSave, suggestedValue } from '../../../lib/reader.js'

// DESIGN: a card is selected after the pointer rests on it this long, so passing over cards does not flicker the text.
const HOVER_MS = 100
const PENDING = 'Còn thay đổi chưa lưu. Bấm Sửa để tiếp tục.'
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1)

function stateOf(decision, editing) {
  if (editing) return 'editing'
  if (!decision) return 'rest'
  return decision.action === 'reject' ? 'dropped' : 'confirmed'
}

// The shared chip (DESIGN.md section 5): a dropped card's chip is the quiet one.
function Chip({ tone, glyph, children }) {
  return <span className="chip" data-tone={tone === 'off' ? 'muted' : tone}><span aria-hidden="true">{glyph}</span> {children}</span>
}

/**
 * The editing draft, plus where focus goes once a pressed button has been replaced: the replacement is only in the
 * page after the next render, so the target is remembered and focused then. A draft is dropped only by Lưu or Hủy:
 * when another card starts editing it is kept, so a correction never silently gives way to the AI value.
 */
function useCard({ item, decision, editing, stop, onEditing, onPending, onSelect, onStop, prepare = (v) => v }) {
  const [draft, setDraft] = useState(null)
  // Counts editing sessions, so an uncontrolled box starts again from the draft each time editing begins.
  const [round, setRound] = useState(0)
  const refs = { first: useRef(null), edit: useRef(null), reject: useRef(null), undo: useRef(null) }
  const later = useRef(null)
  const timer = useRef(null)
  useEffect(() => {
    if (!later.current) return
    refs[later.current].current?.focus()
    later.current = null
  })
  useEffect(() => () => clearTimeout(timer.current), [])

  // A dropped card shows what it was dropped with, so "Hoàn tác" visibly gives back a correction.
  const current = decision?.value ?? decision?.was?.value ?? item.value
  const shown = editing && draft ? draft : current
  // A draft left without a change is no correction to keep; the values are plain JSON, so their text compares them.
  const pending = !editing && draft !== null && JSON.stringify(draft) !== JSON.stringify(prepare(current))
  // The screen's bulk confirm must leave a kept correction alone, and only the card knows it has one.
  useEffect(() => { onPending(pending) }, [pending])
  useEffect(() => () => onPending(false), [])
  const begin = (start, focus = 'first') => {
    const value = prepare(start)
    setDraft(value)
    setRound((n) => n + 1)
    onEditing(true)
    later.current = focus
  }
  const end = () => {
    setDraft(null)
    onEditing(false)
    later.current = 'edit'
  }
  return {
    refs, current, shown, state: stateOf(decision, editing), pending, round,
    // The card list is one Tab stop: controls of the other cards leave the Tab order and are reached with the arrows.
    tab: stop ? undefined : -1,
    focusLater: (name) => { later.current = name },
    begin,
    resume: () => begin(draft ?? current),
    end,
    // A suggestion lands in the draft beside any earlier edit, and only "Lưu" decides it.
    suggest: (flag) => begin(suggestedValue({ ...item, value: draft ?? current }, flag)),
    setField: (key, value) => setDraft((d) => ({ ...d, [key]: value })),
    change: (fn) => setDraft(fn),
    frame: {
      onFocus: () => { onSelect(); onStop() },
      onClick: onSelect,
      onMouseEnter: () => { clearTimeout(timer.current); timer.current = setTimeout(onSelect, HOVER_MS) },
      onMouseLeave: () => clearTimeout(timer.current),
    },
  }
}

/**
 * The card's keys call what its buttons call. Enter and Delete leave focus on the card, which stays in the page, so the
 * polite line says what they did; the buttons need no sentence because focus lands on the button that replaced them.
 */
function keysOf({ card, item, who, ready, blocked, onConfirm, onReject, onMove, onSay }) {
  return (e) => {
    const action = cardKey({
      key: e.key, onCard: e.target === e.currentTarget, modified: e.ctrlKey || e.altKey || e.metaKey,
      // 229 is what some browsers send instead of the key while an IME composes.
      composing: e.nativeEvent.isComposing || e.keyCode === 229,
      ready, state: card.state, pending: card.pending, blocked: Boolean(blocked), flagged: item.flags.length > 0,
    })
    if (!action) return
    e.preventDefault()
    if (action === 'up' || action === 'down') onMove(action)
    else if (action === 'cancel') card.end()
    else if (action === 'say-flag') onSay(`${capital(who)} có cờ, chưa xác nhận: ${item.flags[0].message}`)
    else if (action === 'say-block') onSay(blocked)
    else if (action === 'edit' || action === 'resume') card.resume()
    else if (action === 'confirm') onConfirm(`Đã xác nhận ${who}`)
    else if (action === 'drop') onReject(`Đã bỏ ${who}`)
  }
}

// The level follows the flag's effect on the value shown (DESIGN 6): the X icon while it stops Xác nhận, the warning icon otherwise.
function Flags({ item, value, card, ready, dropped }) {
  if (!item.flags.length) return null
  return (
    <ul className="reader-flags">
      {item.flags.map((flag, i) => (
        <li key={`${flag.code}-${i}`} className="reader-flag" data-level={flagBlocks(flag, item, value) ? 'block' : 'warn'}>
          <span aria-hidden="true">{flagBlocks(flag, item, value) ? <X /> : <Warning />}</span>
          <span id={`${card.id}-flag-${i}`}>{flag.message}</span>
          {ready && !dropped && flag.suggest && (
            <button type="button" className="btn" tabIndex={card.tab} aria-describedby={`${card.id}-flag-${i}`} onClick={() => card.suggest(flag)}>
              Dùng giá trị đề xuất
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

function Chips({ id, item, value, state }) {
  const level = QUOTE[item.quoteStatus]
  const blocking = item.flags.some((f) => flagBlocks(f, item, value))
  return (
    <p id={id} className="reader-chips">
      {state === 'dropped' && <Chip tone="off" glyph={<X />}>Đã bỏ</Chip>}
      {state === 'confirmed' && <Chip tone="ok" glyph={<Check />}>Đã xác nhận</Chip>}
      {(state === 'rest' || state === 'editing') && <Chip tone="warn" glyph={<Warning />}>Do AI đọc</Chip>}
      {level && <Chip tone={level.tone} glyph={level.icon}>{level.label}</Chip>}
      {item.flags.length > 0 && <Chip tone={blocking ? 'bad' : 'warn'} glyph={blocking ? <X /> : <Warning />}>{item.flags.length} cờ cần xem</Chip>}
    </p>
  )
}

// Below 1024px the source is behind its tab: this button opens it at the lit lines (shown by CSS on narrow screens only).
function Excerpt({ id, item, where, card, who, onSeek }) {
  return (
    <>
      <p id={id} className="reader-excerpt">
        {item.quote ? <q>{item.quote}</q> : 'AI không trích đoạn nào.'}
        {where && <span className="reader-ref"> {where}</span>}
      </p>
      {item.span && (
        <p className="reader-seek">
          <button type="button" className="btn btn-ghost" tabIndex={card.tab} onClick={onSeek}>Xem trong văn bản<span className="sr-only"> {who}</span></button>
        </p>
      )}
    </>
  )
}

function ConfirmButton({ card, who, blocked, onConfirm }) {
  const label = <>Xác nhận<span className="sr-only"> {who}</span></>
  // An unsaved draft is never replaced by the value it was correcting: Xác nhận reopens it instead.
  if (card.pending) {
    return <button type="button" className="btn" tabIndex={card.tab} aria-describedby={`${card.id}-pending`} onClick={card.resume}>{label}</button>
  }
  // aria-disabled, not disabled: the button stays in the Tab order so its reason is heard.
  if (blocked) return <button type="button" className="btn" tabIndex={card.tab} aria-disabled="true" aria-describedby={`${card.id}-why`}>{label}</button>
  return <button type="button" className="btn" tabIndex={card.tab} onClick={() => { card.focusLater('edit'); onConfirm() }}>{label}</button>
}

/** Xác nhận, Sửa and Bỏ at rest; Lưu (the card's only primary) and Hủy while editing; Hoàn tác once dropped. */
function Actions({ card, who, canSave, confirmBlocked, onConfirm, onSave, onReject, onUndo }) {
  const { refs, state } = card
  const of = <span className="sr-only"> {who}</span>
  if (state === 'dropped') {
    return <p className="reader-actions"><button ref={refs.undo} type="button" className="btn btn-ghost" tabIndex={card.tab} onClick={() => { card.focusLater('reject'); onUndo() }}>Hoàn tác{of}</button></p>
  }
  if (state === 'editing') {
    return (
      <p className="reader-actions">
        <button type="button" className="btn" tabIndex={card.tab} disabled={!canSave} onClick={() => { onSave(); card.end() }}>Lưu{of}</button>
        <button type="button" className="btn btn-ghost" tabIndex={card.tab} onClick={card.end}>Hủy{of}</button>
      </p>
    )
  }
  return (
    <>
      {card.pending && <p id={`${card.id}-pending`} className="reader-pending"><Warning aria-hidden="true" /> {PENDING}</p>}
      <p className="reader-actions">
        {state === 'confirmed'
          // A status, not an unavailable control: it keeps full opacity and is not a button.
          ? <span className="reader-confirmed">Đã xác nhận <Check aria-hidden="true" /></span>
          : <ConfirmButton card={card} who={who} blocked={confirmBlocked} onConfirm={onConfirm} />}
        <button ref={refs.edit} type="button" className="btn" tabIndex={card.tab} onClick={card.resume}>Sửa{of}</button>
        <button ref={refs.reject} type="button" className="btn btn-ghost" tabIndex={card.tab} onClick={() => { card.focusLater('undo'); onReject() }}>Bỏ{of}</button>
        {confirmBlocked && state === 'rest' && !card.pending && <span id={`${card.id}-why`} className="reader-why">{confirmBlocked}</span>}
      </p>
    </>
  )
}

function Frame({ card, item, label, number, selected, hint, onKeyDown, children }) {
  return (
    <article
      id={`reader-card-${item.key}`} className="reader-card" data-state={card.state}
      tabIndex={card.tab ?? 0} aria-label={label} aria-describedby={[`${card.id}-chips`, `${card.id}-excerpt`, hint].filter(Boolean).join(' ')} aria-current={selected || undefined}
      {...card.frame} onKeyDown={onKeyDown}
    >
      <span className="reader-num" aria-hidden="true">{number ?? '+'}</span>
      <div className="reader-card-body">{children}</div>
    </article>
  )
}

const optionsOf = (text) => text.split('\n').map((o) => o.trim()).filter(Boolean)

/**
 * One form field the AI read: label, type, required and options, checked against its excerpt and flags before anything counts.
 */
export function FieldCard({
  item, decision, selected, number, where, ready, editing, stop, hint,
  onEditing, onPending, onConfirm, onReject, onEdit, onUndo, onSelect, onStop, onMove, onSay, onSeek,
}) {
  const card = useCard({ item, decision, editing, stop, onEditing, onPending, onSelect, onStop })
  card.id = useId()
  const { shown, refs } = card
  const locked = card.state !== 'editing'
  const problem = locked ? null : fieldProblem(toSave(shown))
  const { type } = shown
  // /apply refuses an expression in the options of any type, so the box comes back while one holds it, to be fixed.
  const showOptions = type === 'choice' || problem?.on === 'options'
  const setType = (next) => card.change((d) => ({ ...d, type: next, ...(next === 'choice' ? { options: d.options ?? [] } : {}) }))
  const errorOn = (on) => (problem?.on === on ? `${card.id}-${on}-error` : undefined)
  const who = `trường ${number}`
  const blocked = confirmBlock(item, card.current)
  const keys = keysOf({ card, item, who, ready, blocked, onConfirm: (said) => onConfirm(undefined, said), onReject, onMove, onSay })
  return (
    <Frame card={card} item={item} label={`Trường ${number}: ${card.current.label}`} number={number} selected={selected} hint={hint} onKeyDown={keys}>
      <label htmlFor={`${card.id}-label`} className="sr-only">Nhãn trường {number}</label>
      <input ref={refs.first} id={`${card.id}-label`} className="reader-name" type="text" maxLength={200} disabled={locked} tabIndex={card.tab} value={shown.label}
        aria-invalid={Boolean(errorOn('label')) || undefined} aria-describedby={errorOn('label')}
        onChange={(e) => card.setField('label', e.target.value)} />
      {errorOn('label') && <p id={errorOn('label')} className="reader-field-error">{problem.message}</p>}
      <Chips id={`${card.id}-chips`} item={item} value={card.current} state={card.state} />
      <div className="reader-fields">
        <div className="field">
          <label htmlFor={`${card.id}-type`}>Kiểu</label>
          <select id={`${card.id}-type`} disabled={locked} tabIndex={card.tab} value={type} onChange={(e) => setType(e.target.value)}>
            {Object.entries(FIELD_TYPES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <label className="check">
          <input type="checkbox" disabled={locked} tabIndex={card.tab} checked={shown.required === true}
            onChange={(e) => card.setField('required', e.target.checked)} /> Bắt buộc
        </label>
        {showOptions && (
          <div className="field wide">
            <label htmlFor={`${card.id}-options`}>Các lựa chọn (mỗi dòng một lựa chọn, 2 đến 20)</label>
            {/* The draft follows each key, so Lưu is never disabled by text not yet applied; the box itself is tidied when
                left, like the form's own list, so a space typed inside an option is not trimmed away. */}
            <textarea key={locked ? `rest-${(shown.options ?? []).join('\n')}` : `edit-${card.round}`} id={`${card.id}-options`} rows={3}
              disabled={locked} tabIndex={card.tab} defaultValue={(shown.options ?? []).join('\n')}
              aria-invalid={Boolean(errorOn('options')) || undefined} aria-describedby={errorOn('options')}
              onChange={(e) => card.setField('options', optionsOf(e.target.value))}
              onBlur={(e) => { e.target.value = optionsOf(e.target.value).join('\n') }} />
            {errorOn('options') && <p id={errorOn('options')} className="reader-field-error">{problem.message}</p>}
          </div>
        )}
      </div>
      <Flags item={item} value={card.current} card={card} ready={ready} dropped={card.state === 'dropped'} />
      <Excerpt id={`${card.id}-excerpt`} item={item} where={where} card={card} who={who} onSeek={onSeek} />
      {ready && (
        <Actions card={card} who={who} canSave={!problem} confirmBlocked={blocked}
          onConfirm={() => onConfirm()} onSave={() => onEdit(toSave(shown))} onReject={onReject} onUndo={onUndo} />
      )}
    </Frame>
  )
}
