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
import { useEffect, useId, useRef, useState } from 'react'
import { FIELD_TYPES, ROLES } from '../../../lib/helpers.js'
import { HOLDER_NAMES, HOLDER_TYPES, QUOTE, asHolder, cardKey, confirmBlock, fieldProblem, flagBlocks, isHalfHours, nameProblem, suggestedValue } from '../../../lib/reader.js'

// DESIGN: a card is selected after the pointer rests on it this long, so passing over cards does not flicker the text.
const HOVER_MS = 100
const HALF = 'Số giờ là bội của 0,5, ví dụ 1 hoặc 1,5'
const PENDING = 'Còn thay đổi chưa lưu. Bấm Sửa để tiếp tục.'
const hoursOf = (raw) => (raw === '' ? Number.NaN : Number(raw))
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1)

function stateOf(decision, editing) {
  if (editing) return 'editing'
  if (!decision) return 'rest'
  return decision.action === 'reject' ? 'dropped' : 'confirmed'
}

function Chip({ tone, glyph, children }) {
  return <span className="reader-chip" data-tone={tone}><span aria-hidden="true">{glyph}</span> {children}</span>
}

/**
 * The editing draft, plus where focus goes once a pressed button has been replaced: the replacement is only in the
 * page after the next render, so the target is remembered and focused then. A draft is dropped only by Lưu or Huỷ:
 * when another card starts editing it is kept, so a correction never silently gives way to the AI value.
 */
function useCard({ item, decision, editing, stop, onEditing, onPending, onSelect, onStop, prepare = (v) => v }) {
  const [draft, setDraft] = useState(null)
  const [hoursRaw, setHoursRaw] = useState('')
  // Counts editing sessions, so an uncontrolled box starts again from the draft each time editing begins.
  const [round, setRound] = useState(0)
  const refs = { first: useRef(null), hours: useRef(null), role: useRef(null), edit: useRef(null), reject: useRef(null), undo: useRef(null) }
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
    setHoursRaw(Number.isFinite(value.so_gio) ? String(value.so_gio) : '')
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
    suggest: (flag) => begin(suggestedValue({ ...item, value: draft ?? current }, flag),
      'so_gio' in flag.suggest ? 'hours' : 'vai' in flag.suggest ? 'role' : 'first'),
    setField: (key, value) => setDraft((d) => ({ ...d, [key]: value })),
    change: (fn) => setDraft(fn),
    hoursRaw,
    setHours: (raw) => { setHoursRaw(raw); setDraft((d) => ({ ...d, so_gio: hoursOf(raw) })) },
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

// The level follows the flag's effect on the value shown (DESIGN 6): ✕ while it stops Xác nhận, ! otherwise.
function Flags({ item, value, card, ready, dropped }) {
  if (!item.flags.length) return null
  return (
    <ul className="reader-flags">
      {item.flags.map((flag, i) => (
        <li key={`${flag.code}-${i}`} className="reader-flag" data-level={flagBlocks(flag, item, value) ? 'block' : 'warn'}>
          <span aria-hidden="true">{flagBlocks(flag, item, value) ? '✕' : '!'}</span>
          <span id={`${card.id}-flag-${i}`}>{flag.message}</span>
          {ready && !dropped && flag.suggest && (
            <button type="button" className="secondary" tabIndex={card.tab} aria-describedby={`${card.id}-flag-${i}`} onClick={() => card.suggest(flag)}>
              Dùng giá trị đề xuất
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

function Chips({ id, item, value, state, over }) {
  const level = QUOTE[item.quoteStatus]
  const blocking = item.flags.some((f) => flagBlocks(f, item, value))
  return (
    <p id={id} className="reader-chips">
      {state === 'dropped' && <Chip tone="off" glyph="✕">Đã bỏ</Chip>}
      {state === 'confirmed' && <Chip tone="ok" glyph="✓">Đã xác nhận</Chip>}
      {(state === 'rest' || state === 'editing') && <Chip tone="warn" glyph="!">Do AI đọc</Chip>}
      {level && <Chip tone={level.tone} glyph={level.icon}>{level.label}</Chip>}
      {item.flags.length > 0 && <Chip tone={blocking ? 'bad' : 'warn'} glyph={blocking ? '✕' : '!'}>{item.flags.length} cờ cần xem</Chip>}
      {over && <span className="reader-chip reader-over" data-tone="bad"><span aria-hidden="true">!</span> Vượt quá 12 bước</span>}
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
          <button type="button" className="ghost" tabIndex={card.tab} onClick={onSeek}>Xem trong văn bản<span className="sr-only"> {who}</span></button>
        </p>
      )}
    </>
  )
}

function ConfirmButton({ card, who, blocked, onConfirm }) {
  const label = <>Xác nhận<span className="sr-only"> {who}</span></>
  // An unsaved draft is never replaced by the value it was correcting: Xác nhận reopens it instead.
  if (card.pending) {
    return <button type="button" className="secondary" tabIndex={card.tab} aria-describedby={`${card.id}-pending`} onClick={card.resume}>{label}</button>
  }
  // aria-disabled, not disabled: the button stays in the Tab order so its reason is heard.
  if (blocked) return <button type="button" className="secondary" tabIndex={card.tab} aria-disabled="true" aria-describedby={`${card.id}-why`}>{label}</button>
  return <button type="button" className="secondary" tabIndex={card.tab} onClick={() => { card.focusLater('edit'); onConfirm() }}>{label}</button>
}

/** Xác nhận, Sửa and Bỏ at rest; Lưu (the card's only primary) and Huỷ while editing; Hoàn tác once dropped. */
function Actions({ card, who, canSave, confirmBlocked, onConfirm, onSave, onReject, onUndo }) {
  const { refs, state } = card
  const of = <span className="sr-only"> {who}</span>
  if (state === 'dropped') {
    return <p className="reader-actions"><button ref={refs.undo} type="button" className="ghost" tabIndex={card.tab} onClick={() => { card.focusLater('reject'); onUndo() }}>Hoàn tác{of}</button></p>
  }
  if (state === 'editing') {
    return (
      <p className="reader-actions">
        <button type="button" className="primary" tabIndex={card.tab} disabled={!canSave} onClick={() => { onSave(); card.end() }}>Lưu{of}</button>
        <button type="button" className="ghost" tabIndex={card.tab} onClick={card.end}>Huỷ{of}</button>
      </p>
    )
  }
  return (
    <>
      {card.pending && <p id={`${card.id}-pending`} className="reader-pending"><span aria-hidden="true">!</span> {PENDING}</p>}
      <p className="reader-actions">
        {state === 'confirmed'
          // A status, not an unavailable control: it keeps full opacity and is not a button.
          ? <span className="reader-confirmed">Đã xác nhận <span aria-hidden="true">✓</span></span>
          : <ConfirmButton card={card} who={who} blocked={confirmBlocked} onConfirm={onConfirm} />}
        <button ref={refs.edit} type="button" className="secondary" tabIndex={card.tab} onClick={card.resume}>Sửa{of}</button>
        <button ref={refs.reject} type="button" className="ghost" tabIndex={card.tab} onClick={() => { card.focusLater('undo'); onReject() }}>Bỏ{of}</button>
        {confirmBlocked && state === 'rest' && !card.pending && <span id={`${card.id}-why`} className="reader-why">{confirmBlocked}</span>}
      </p>
    </>
  )
}

function Frame({ card, item, label, number, selected, hint, onKeyDown, children }) {
  return (
    <article
      id={`reader-card-${item.key}`} className={`reader-card${item.kind === 'branch' ? ' reader-branch' : ''}`} data-state={card.state}
      tabIndex={card.tab ?? 0} aria-label={label} aria-describedby={[`${card.id}-chips`, `${card.id}-excerpt`, hint].filter(Boolean).join(' ')} aria-current={selected || undefined}
      {...card.frame} onKeyDown={onKeyDown}
    >
      <span className="reader-num" aria-hidden="true">{number ?? '+'}</span>
      <div className="reader-card-body">{children}</div>
    </article>
  )
}

function HoursField({ id, card, label, disabled }) {
  const bad = card.state === 'editing' && !isHalfHours(card.shown.so_gio)
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input ref={card.refs.hours} id={id} type="number" min="0" step="0.5" inputMode="decimal" disabled={disabled} tabIndex={card.tab}
        value={card.state === 'editing' ? card.hoursRaw : card.shown.so_gio} aria-invalid={bad || undefined} aria-describedby={bad ? `${id}-error` : undefined}
        onChange={(e) => card.setHours(e.target.value)} />
      {bad && <p id={`${id}-error`} className="reader-field-error">{HALF}</p>}
    </div>
  )
}

/** One step the AI read: name, role and hours, checked against its excerpt and flags before anything counts. */
export function StepCard({
  item, decision, selected, overLimit, number, where, ready, editing, stop, hint,
  onEditing, onPending, onConfirm, onReject, onEdit, onUndo, onSelect, onStop, onMove, onSay, onSeek,
}) {
  const card = useCard({ item, decision, editing, stop, onEditing, onPending, onSelect, onStop })
  card.id = useId()
  const { shown, refs } = card
  const locked = card.state !== 'editing'
  const nameError = locked ? null : nameProblem(shown.ten)
  const who = `bước ${number}`
  const blocked = confirmBlock(item, card.current)
  const keys = keysOf({ card, item, who, ready, blocked, onConfirm: (said) => onConfirm(undefined, said), onReject, onMove, onSay })
  return (
    <Frame card={card} item={item} label={`Bước ${number}: ${card.current.ten}`} number={number} selected={selected} hint={hint} onKeyDown={keys}>
      <label htmlFor={`${card.id}-ten`} className="sr-only">Tên bước {number}</label>
      <input ref={refs.first} id={`${card.id}-ten`} className="reader-name" type="text" maxLength={80} disabled={locked} tabIndex={card.tab} value={shown.ten}
        aria-invalid={Boolean(nameError) || undefined} aria-describedby={nameError ? `${card.id}-ten-error` : undefined}
        onChange={(e) => card.setField('ten', e.target.value)} />
      {nameError && <p id={`${card.id}-ten-error`} className="reader-field-error">{nameError}</p>}
      <Chips id={`${card.id}-chips`} item={item} value={card.current} state={card.state} over={overLimit} />
      <div className="reader-fields">
        <div className="field">
          <label htmlFor={`${card.id}-vai`}>Vai</label>
          <select ref={refs.role} id={`${card.id}-vai`} disabled={locked} tabIndex={card.tab} value={shown.vai} onChange={(e) => card.setField('vai', e.target.value)}>
            {Object.entries(ROLES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <HoursField id={`${card.id}-gio`} card={card} label="Số giờ" disabled={locked} />
      </div>
      <Flags item={item} value={card.current} card={card} ready={ready} dropped={card.state === 'dropped'} />
      <Excerpt id={`${card.id}-excerpt`} item={item} where={where} card={card} who={who} onSeek={onSeek} />
      {ready && (
        <Actions card={card} who={who} canSave={!nameError && isHalfHours(shown.so_gio)} confirmBlocked={blocked}
          onConfirm={() => onConfirm()} onSave={() => onEdit(shown)} onReject={onReject} onUndo={onUndo} />
      )}
    </Frame>
  )
}

/** The verification branch: its hours and the Công chức step it hangs off, picked by item key. */
export function BranchCard({
  item, decision, steps, suggested, selected, where, ready, editing, stop, hint,
  onEditing, onPending, onConfirm, onReject, onEdit, onUndo, onSelect, onStop, onMove, onSay, onSeek,
}) {
  // Editing starts from the step the branch would be confirmed with, so the select never opens empty for no reason.
  const card = useCard({ item, decision, editing, stop, onEditing, onPending, onSelect, onStop, prepare: (v) => ({ ...v, buoc: v.buoc ?? suggested }) })
  card.id = useId()
  const locked = card.state !== 'editing'
  // A step dropped or moved off Công chức while this card is open leaves the list, so it no longer counts as picked.
  const chosen = card.shown.buoc ?? (locked ? suggested : null)
  const picked = steps.some((s) => s.key === chosen) ? chosen : null
  let why = null
  if (!steps.length) why = 'Chưa có bước Công chức nào để gắn nhánh'
  else if (!picked) why = 'Bấm Sửa để chọn bước Công chức gắn nhánh'
  else why = confirmBlock(item, card.current)
  const who = 'nhánh xác minh'
  const confirmBranch = (said) => onConfirm({ ...item.value, buoc: picked }, said)
  const keys = keysOf({ card, item, who, ready, blocked: why, onConfirm: confirmBranch, onReject, onMove, onSay })
  return (
    <Frame card={card} item={item} label="Nhánh xác minh" number={null} selected={selected} hint={hint} onKeyDown={keys}>
      <p className="reader-title">Nhánh xác minh</p>
      <Chips id={`${card.id}-chips`} item={item} value={card.current} state={card.state} over={false} />
      <fieldset className="reader-fields">
        <legend>Nhánh</legend>
        <HoursField id={`${card.id}-gio`} card={card} label="Số giờ xác minh" disabled={locked} />
        <div className="field">
          <label htmlFor={`${card.id}-buoc`}>Gắn vào bước Công chức</label>
          <select ref={card.refs.first} id={`${card.id}-buoc`} disabled={locked} tabIndex={card.tab} value={picked ?? ''} onChange={(e) => card.setField('buoc', e.target.value || null)}>
            <option value="">Chọn bước</option>
            {steps.map((s) => <option key={s.key} value={s.key}>Bước {s.number}: {s.ten}</option>)}
          </select>
        </div>
      </fieldset>
      <Flags item={item} value={card.current} card={card} ready={ready} dropped={card.state === 'dropped'} />
      <Excerpt id={`${card.id}-excerpt`} item={item} where={where} card={card} who={who} onSeek={onSeek} />
      {ready && (
        <Actions card={card} who={who} canSave={Boolean(picked) && isHalfHours(card.shown.so_gio)} confirmBlocked={why}
          onConfirm={() => confirmBranch()} onSave={() => onEdit(card.shown)} onReject={onReject} onUndo={onUndo} />
      )}
    </Frame>
  )
}

const optionsOf = (text) => text.split('\n').map((o) => o.trim()).filter(Boolean)
// Only a choice keeps its options when saved: options typed before a switch to another type stay in the draft until
// Lưu, so switching back finds them again.
function toSave(value) {
  if (value.type === 'choice') return value
  const { options: _, ...rest } = value
  return rest
}

/**
 * One form field the AI read: label, type, required and options, and for a certificate the holder slot it fills. The
 * slot is the page's to keep, beside the decision: /apply takes it apart from the items.
 */
export function FieldCard({
  item, decision, selected, number, where, ready, editing, stop, hint, holderChoice, holderTaken, showHolder,
  onHolder, onEditing, onPending, onConfirm, onReject, onEdit, onUndo, onSelect, onStop, onMove, onSay, onSeek,
}) {
  const card = useCard({ item, decision, editing, stop, onEditing, onPending, onSelect, onStop })
  card.id = useId()
  const { shown, refs } = card
  const locked = card.state !== 'editing'
  const slot = showHolder ? holderChoice : null
  // The card shows a holder field as /apply will build it.
  const effective = (v) => asHolder(v, slot)
  const problem = locked ? null : fieldProblem(effective(toSave(shown)))
  const type = effective(shown).type
  // A holder slot hides the options box (the field becomes text), but /apply still refuses an expression in the options,
  // so the box comes back while it holds one, to be fixed.
  const showOptions = type === 'choice' || problem?.on === 'options'
  const setType = (next) => card.change((d) => ({ ...d, type: next, ...(next === 'choice' ? { options: d.options ?? [] } : {}) }))
  const forced = slot ? `${card.id}-holder-say` : undefined
  const errorOn = (on) => (problem?.on === on ? `${card.id}-${on}-error` : undefined)
  const who = `trường ${number}`
  const blocked = confirmBlock(item, effective(card.current))
  const keys = keysOf({ card, item, who, ready, blocked, onConfirm: (said) => onConfirm(undefined, said), onReject, onMove, onSay })
  return (
    <Frame card={card} item={item} label={`Trường ${number}: ${card.current.label}`} number={number} selected={selected} hint={hint} onKeyDown={keys}>
      <label htmlFor={`${card.id}-label`} className="sr-only">Nhãn trường {number}</label>
      <input ref={refs.first} id={`${card.id}-label`} className="reader-name" type="text" maxLength={200} disabled={locked} tabIndex={card.tab} value={shown.label}
        aria-invalid={Boolean(errorOn('label')) || undefined} aria-describedby={errorOn('label')}
        onChange={(e) => card.setField('label', e.target.value)} />
      {errorOn('label') && <p id={errorOn('label')} className="reader-field-error">{problem.message}</p>}
      <Chips id={`${card.id}-chips`} item={item} value={effective(card.current)} state={card.state} over={false} />
      <div className="reader-fields">
        <div className="field">
          <label htmlFor={`${card.id}-type`}>Kiểu</label>
          <select id={`${card.id}-type`} disabled={locked || Boolean(slot)} tabIndex={card.tab} value={type} aria-describedby={forced} onChange={(e) => setType(e.target.value)}>
            {Object.entries(FIELD_TYPES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <label className="check">
          <input type="checkbox" disabled={locked || Boolean(slot)} tabIndex={card.tab} checked={effective(shown).required === true} aria-describedby={forced}
            onChange={(e) => card.setField('required', e.target.checked)} /> Bắt buộc
        </label>
        {showOptions && (
          <div className="field wide">
            <label htmlFor={`${card.id}-options`}>Các lựa chọn (mỗi dòng một lựa chọn, 2–20)</label>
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
        {showHolder && (
          <div className="field wide">
            <label htmlFor={`${card.id}-holder`}>Trường này là</label>
            <select id={`${card.id}-holder`} disabled={!ready || card.state === 'dropped'} tabIndex={card.tab} value={holderChoice ?? ''}
              aria-describedby={slot ? `${card.id}-holder-say` : undefined} onChange={(e) => onHolder(e.target.value || null)}>
              {Object.entries(HOLDER_NAMES).map(([id, name]) => (
                // A slot held by another field is shown but not offered, so choosing here never takes it away silently.
                <option key={id} value={id} disabled={holderTaken[id] != null}>
                  {name}{holderTaken[id] != null ? ` (đã gán cho trường ${holderTaken[id]})` : ''}
                </option>
              ))}
              <option value="">Khác</option>
            </select>
            {slot && (
              <p id={`${card.id}-holder-say`} className="reader-why">
                Khi áp dụng, trường này thành trường {slot} của bản nháp (kiểu {FIELD_TYPES[HOLDER_TYPES[slot]]}, bắt buộc), thay trường cùng mã nếu đã có.
              </p>
            )}
          </div>
        )}
      </div>
      <Flags item={item} value={effective(card.current)} card={card} ready={ready} dropped={card.state === 'dropped'} />
      <Excerpt id={`${card.id}-excerpt`} item={item} where={where} card={card} who={who} onSeek={onSeek} />
      {ready && (
        <Actions card={card} who={who} canSave={!problem} confirmBlocked={blocked}
          onConfirm={() => onConfirm()} onSave={() => onEdit(toSave(shown))} onReject={onReject} onUndo={onUndo} />
      )}
    </Frame>
  )
}
