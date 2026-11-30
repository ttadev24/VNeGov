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
import { ArrowClockwise, Plus, Trash } from '@phosphor-icons/react'
import { api } from '../../../lib/api.js'
import { papersOf } from '../../../lib/paperProcedures.js'
import { readerHttpMessage } from '../../../lib/reader.js'
import { addFact, addOption, emptyRule, factInUse, linesOf, localProblems, nextRuleId, optionsFromBox, removeFact, ruleOrigin, setFact, usesOption } from '../../../lib/ruleEdit.js'
import { MarkAi } from '../../../components/paper/Marks.js'
import RuleCard, { AnswerChip } from '../../../components/so/RuleCard.js'
import RuleEditor, { ArticleCite, articleLabel, ruleWords } from '../../../components/so/RuleEditor.js'
import TrySituation from '../../../components/so/TrySituation.js'
import { useAutosave } from '../../../lib/useAutosave.js'

const CHECK_MS = 700
const STATUS = { nhap: 'Nháp', 'cho-duyet': 'Chờ duyệt', 'tra-ve': 'Trả về', 'da-duyet': 'Đang dùng' }
const NONE = { status: 'none' }
const NO_CHECK = { errors: [], quotes: {}, sigs: {}, failed: '' }
const QUOTE_SHOWN = 90

const blankSet = (code) => ({ service: code, facts: [], rules: [] })
// The rule set as the server stores it: the same shape whether it came from a draft or the table.
const normal = (set, code) => ({ service: code, facts: set?.facts ?? [], rules: set?.rules ?? [] })

// Applied when the box is left, so a line being typed is not cut into options on every key. While nothing is typed in it the
// box follows the options, so one kept from a proposal shows up; typed text is never replaced under the officer.
function OptionsBox({ id, options, disabled, onApply }) {
  const box = useRef(null)
  const shown = useRef(options) // the options whose labels filled the box
  const [first] = useState(() => linesOf(options))
  const show = (list) => {
    box.current.value = linesOf(list)
    shown.current = list
  }
  useEffect(() => { if (box.current.value === linesOf(shown.current)) show(options) }, [options])
  const leave = () => {
    const next = optionsFromBox(box.current.value, shown.current, options)
    if (next !== options) onApply(next)
    show(next)
  }
  return <textarea ref={box} id={id} rows={3} defaultValue={first} disabled={disabled} onBlur={leave} />
}

function FactList({ ruleSet, disabled, onChange }) {
  return (
    <fieldset className="rule-facts">
      <legend>Sự kiện hoàn cảnh</legend>
      <p className="rule-note">Mỗi sự kiện là một câu hỏi người dân trả lời bằng nút chọn. Quy tắc dùng câu trả lời để thêm hoặc bỏ giấy tờ.</p>
      {ruleSet.facts.length === 0 && <p className="rule-note">Chưa có sự kiện nào. Thêm sự kiện đầu tiên để soạn quy tắc.</p>}
      <ul className="rule-list">
        {ruleSet.facts.map((fact, i) => {
          const used = factInUse(ruleSet, fact.id)
          return (
            <li key={fact.id} className="rule-fact">
              <div className="field">
                <label htmlFor={`fq-${fact.id}`}>Câu hỏi hiển thị cho người dân</label>
                <input id={`fq-${fact.id}`} value={fact.question} maxLength={200} disabled={disabled} onChange={(e) => onChange(setFact(ruleSet, i, { question: e.target.value }))} />
              </div>
              <div className="field">
                <label htmlFor={`fo-${fact.id}`}>Các lựa chọn (mỗi dòng một lựa chọn, ít nhất hai)</label>
                <OptionsBox id={`fo-${fact.id}`} options={fact.options} disabled={disabled} onApply={(options) => onChange(setFact(ruleSet, i, { options }))} />
              </div>
              {!disabled && <button type="button" className="btn btn-sm" disabled={used} aria-describedby={used ? `fu-${fact.id}` : undefined} onClick={() => onChange(removeFact(ruleSet, i))}><Trash aria-hidden="true" />Bỏ sự kiện</button>}
              {used && !disabled && <small id={`fu-${fact.id}`} className="rule-note">Có quy tắc đang hỏi sự kiện này, nên chưa bỏ được.</small>}
            </li>
          )
        })}
      </ul>
      {!disabled && <button type="button" className="btn btn-sm" onClick={() => onChange(addFact(ruleSet))}><Plus aria-hidden="true" />Thêm sự kiện</button>}
    </fieldset>
  )
}

const shortQuote = (quote) => (quote.length > QUOTE_SHOWN ? `${quote.slice(0, QUOTE_SHOWN)}…` : quote)

// A group is one article, or one article asked about one approved answer (`source`).
const keyOf = (g) => `${g.article}|${g.source}`
const upsert = (groups, group) => (groups.some((g) => keyOf(g) === keyOf(group)) ? groups.map((g) => (keyOf(g) === keyOf(group) ? group : g)) : [...groups, group])
const toGroup = (g) => ({ article: g.article, source: g.source ?? '', option: g.option ?? null, status: 'ready', rules: g.rules, message: '' })

// The suggestions the assistant stored, one group per article: { article, status: 'ready', rules, message, saving }.
function Suggest({ ruleSet, docs, labels, groups, savedError, onUse, onDrop, onKeepOption, onDropOption }) {
  const uid = useId()
  return (
    <section className="rule-suggest" aria-labelledby={`${uid}-h`}>
      <h3 id={`${uid}-h`}>AI đề xuất từ điều luật</h3>
      <p className="rule-note">Muốn trợ lý đề xuất quy tắc từ căn cứ pháp lý, bạn bấm «Lượt mới» trong khung trợ lý rồi gửi một tin nhắn: lượt mới chạy lại các việc, trong đó có đề xuất quy tắc. Nếu trợ lý hỏi, chọn «Phác lại từ đầu» khi thủ tục đã có quy tắc. Bạn đọc và sửa từng đề xuất trước khi dùng.</p>
      {savedError && <p className="rule-error" role="alert">Chưa tải được đề xuất AI đã lưu. {savedError}</p>}
      <div aria-live="polite">
        {groups.map((group) => {
          // A proposal may rest on the option still waiting: it is read with that option's label.
          const facts = group.option ? addOption(ruleSet, group.option).facts : ruleSet.facts
          return (
            <div key={keyOf(group)} className="rule-group">
              <p className="rule-cited"><ArticleCite labels={labels} id={group.article} />{group.source && <AnswerChip from={group.source} />}</p>
              {group.option && (
                <div className="rule-option" role="group" aria-label="Lựa chọn mới">
                  <p><MarkAi>Lựa chọn mới cho câu "{ruleSet.facts.find((f) => f.id === group.option.fact)?.question ?? group.option.fact}": {group.option.label}</MarkAi></p>
                  <button type="button" className="btn btn-sm" disabled={group.saving} onClick={() => onKeepOption(group)}>Giữ lựa chọn</button>
                  <button type="button" className="btn btn-sm" disabled={group.saving} onClick={() => onDropOption(group)}>Bỏ lựa chọn</button>
                </div>
              )}
              {group.status === 'ready' && group.message && <p className="rule-error" role="alert">Chưa lưu được thay đổi của đề xuất. {group.message}</p>}
              {group.status === 'ready' && group.rules.length === 0 && !group.option && <p className="rule-note" role="status">Mô hình không đề xuất được quy tắc nào có đoạn trích khớp nguyên văn. Hãy thử điều luật khác.</p>}
              {group.status === 'ready' && group.rules.length > 0 && (
                <ul className="rule-found" aria-label="Các đề xuất">
                  {group.rules.map((rule, i) => {
                    // Read before it is used: what the rule asks, what it does and the words of the law it rests on.
                    const words = ruleWords(rule, facts, docs)
                    // A rule on an option not kept yet cannot be used: the question has no such answer to ask.
                    const wait = group.option && usesOption(rule, group.option)
                    const waitId = `${uid}-w${keyOf(group)}-${i}`
                    return (
                      <li key={i} className="rule-proposal">
                        <RuleCard when={words.when} then={words.then} ai />
                        <p className="rule-note">Trích «{shortQuote(rule.basis.quote)}»</p>
                        <span className="rule-use">
                          <button type="button" className="btn btn-sm" disabled={group.saving} aria-disabled={wait ? 'true' : undefined} aria-describedby={wait ? waitId : undefined} onClick={() => !wait && onUse(group, rule)}>Dùng đề xuất</button>
                          {wait && <small id={waitId} className="rule-note">Giữ lựa chọn mới trước</small>}
                        </span>
                        <button type="button" className="btn btn-sm" disabled={group.saving} onClick={() => onDrop(group, rule)}>Bỏ</button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** The loading placeholder in the shape of the tab: the status line, the questions, then the rules and the trial box. */
function RulesSkeleton() {
  return (
    <div className="rules-tab" aria-busy="true" aria-label="Đang tải quy tắc">
      <div className="skeleton" style={{ '--sk-w': '12rem', '--sk-h': '28px' }} />
      <div className="skeleton" style={{ '--sk-h': '160px' }} />
      <div className="rules-grid">
        <div className="skeleton" style={{ '--sk-h': '160px' }} />
        <div className="skeleton" style={{ '--sk-h': '320px' }} />
        <div className="skeleton" style={{ '--sk-h': '240px' }} />
      </div>
    </div>
  )
}

/**
 * The step "Quy tắc": the rule set of one procedure as NẾU and THÌ blocks, with a trial box. It saves itself into a draft
 * of kind quy-tac (the submit is «Trình duyệt» on the board); nothing here writes the table the citizens read.
 * `service` is the procedure on screen, so a document just added is already offered to the rules. `onStatus` tells the
 * page how the autosave stands: { status, savedAt, retry, flush, blocked, has, count, pending } (null when this unmounts).
 * The suggestions the assistant stored wait in the box for «Dùng đề xuất»; they are read again each time `suggestions` (a count
 * of the assistant's steps that wrote them) changes, and the rule set on screen is kept as it is.
 */
export default function RulesTab({ code, service, readOnly, onStatus, suggestions = 0 }) {
  const [loaded, setLoaded] = useState({ status: 'loading' }) // loading | ready { ruleSet, draft } | error { message }
  const [work, setWork] = useState(null)
  const [saved, setSaved] = useState('')
  const [draft, setDraft] = useState(null)
  const [pick, setPick] = useState(null) // the id of the rule on screen
  const [aiFrom, setAiFrom] = useState(new Map()) // rule id → the answer it came from ('' when from an article)
  const [origins, setOrigins] = useState({}) // an option's `from` (a question id) → the code of that question
  const [check, setCheck] = useState(NO_CHECK)
  const [docTypes, setDocTypes] = useState([])
  const [labels, setLabels] = useState(new Map())
  const [problems, setProblems] = useState([])
  const [again, setAgain] = useState(0)
  const [groups, setGroups] = useState([])
  const [savedError, setSavedError] = useState('') // why the suggestions kept on the server did not load
  // The suggestions still waiting for «Dùng đề xuất», told to the review step as a warning.
  const pending = groups.reduce((n, g) => n + (g.status === 'ready' ? g.rules.length + (g.option ? 1 : 0) : 0), 0)
  const draftRef = useRef(null) // the draft as the last save left it: a save that follows another must not create a second one
  const checkNo = useRef(0)
  const problemBox = useRef(null)

  const remember = (list) => setLabels((cur) => new Map([...cur, ...list.map((a) => [a.id, { cite: `${a.law}, ${a.article}`, title: a.title }])]))
  const locked = readOnly || draft?.status === 'cho-duyet'
  const dirty = work !== null && JSON.stringify(work) !== saved
  // A rule set with gaps waits for the officer to fill them (the same check the server makes); nothing half-made is saved.
  const gaps = work ? localProblems(work) : []
  const auto = useAutosave({ value: work, ready: loaded.status === 'ready' && !locked && gaps.length === 0, dirty, save: (v) => persist(v) })
  const blocked = dirty && !locked && gaps.length > 0
  useEffect(() => {
    onStatus?.({ status: auto.status, savedAt: auto.savedAt, retry: auto.retry, flush: auto.flush, blocked, has: (work?.rules.length ?? 0) > 0, count: work?.rules.length ?? 0, pending })
  }, [auto.status, auto.savedAt, blocked, work?.rules.length, pending])
  useEffect(() => () => onStatus?.(null), [])

  useEffect(() => {
    let live = true
    setLoaded({ status: 'loading' })
    Promise.all([api(`/rules/${encodeURIComponent(code)}`), api('/doc-types'), api('/designer/articles', { undated: true }),
      // A failure here leaves the suggestion box empty with its own message; the rest of the tab still opens.
      api(`/rules/${encodeURIComponent(code)}/suggestions`).then((list) => ({ list, message: '' }), (e) => ({ list: [], message: readerHttpMessage(e) })),
    ]).then(([answer, types, articles, kept]) => {
      if (!live) return
      const start = normal(answer.draft?.body ?? answer.ruleSet ?? blankSet(code), code)
      setWork(start)
      setSaved(JSON.stringify(start))
      draftRef.current = answer.draft
      setDraft(answer.draft)
      setPick(start.rules[0]?.id ?? null)
      setOrigins(answer.origins ?? {})
      setDocTypes(types)
      setGroups(kept.list.map(toGroup))
      setSavedError(kept.message)
      remember(articles)
      setLoaded({ status: 'ready' })
    }, (e) => { if (live) setLoaded({ status: 'error', message: readerHttpMessage(e) }) })
    return () => { live = false }
  }, [code, again])

  // A step of the assistant stored new suggestions: only they are read again, so rules not saved yet stay on screen.
  const shownSuggestions = useRef(suggestions)
  useEffect(() => {
    if (shownSuggestions.current === suggestions) return undefined
    shownSuggestions.current = suggestions
    let live = true
    api(`/rules/${encodeURIComponent(code)}/suggestions`).then(
      (list) => {
        if (!live) return
        setGroups(list.map(toGroup))
        setSavedError('')
      },
      (e) => { if (live) setSavedError(readerHttpMessage(e)) },
    )
    return () => { live = false }
  }, [suggestions])

  // The server's word on the quotes, a moment after the last edit to a quote or an article; a slow answer for an older edit is dropped.
  const basisKey = JSON.stringify(work?.rules.map((r) => [r.id, r.basis, r.then, r.when]))
  useEffect(() => {
    if (!work || loaded.status !== 'ready') return undefined
    const ask = ++checkNo.current
    if (work.rules.length === 0) {
      setCheck(NO_CHECK)
      return undefined
    }
    // A chip counts only for the quote it was checked for: editing the quote or the article drops it at once.
    const sigs = Object.fromEntries(work.rules.map((r) => [r.id, JSON.stringify(r.basis)]))
    const timer = setTimeout(() => {
      api(`/rules/${encodeURIComponent(code)}/check`, { method: 'POST', body: { ruleSet: work } }).then(
        (answer) => { if (ask === checkNo.current) setCheck({ ...answer, sigs, failed: '' }) },
        (e) => { if (ask === checkNo.current) setCheck({ ...NO_CHECK, failed: readerHttpMessage(e) }) },
      )
    }, CHECK_MS)
    return () => clearTimeout(timer)
  }, [basisKey, loaded.status, code])

  useEffect(() => { if (problems.length) problemBox.current?.focus() }, [problems])

  const change = (next) => { setProblems([]); setWork(next) }
  // A rule can only require or remove a paper; a note of the procedure is not one (server/rules.js validateRuleSet).
  const docs = papersOf(service.documentsRequired)
  const selectedAt = work?.rules.findIndex((r) => r.id === pick) ?? -1
  const selected = selectedAt === -1 ? null : work.rules[selectedAt]

  const addRule = (base) => {
    const rule = base ?? emptyRule(nextRuleId(work.rules))
    change({ ...work, rules: [...work.rules, rule] })
    setPick(rule.id)
  }
  // The proposal leaves its article's group; a group with nothing left disappears. What is left is kept on the server,
  // so a reload shows the same box; if that fails the group comes back as it was, with the reason. `shown` is the option on
  // screen until the server has answered.
  const saveGroup = async (before, rules, option, shown = option) => {
    if (!before || before.saving) return
    const key = keyOf(before)
    const next = { ...before, rules, option: shown, message: '', saving: true }
    // `saving` disables the group's buttons until the server has answered, so saves of one group never overlap.
    setGroups((gs) => gs.map((g) => (keyOf(g) === key ? next : g)).filter((g) => keyOf(g) !== key || g.status !== 'ready' || g.rules.length > 0 || g.option))
    const nguon = before.source ? `?nguon=${encodeURIComponent(before.source)}` : ''
    try {
      await api(`/rules/${encodeURIComponent(code)}/suggestions/${encodeURIComponent(before.article)}${nguon}`, { method: 'PUT', body: { rules, option } })
      // Only the group being saved changes: a newer answer for it is left as it came.
      setGroups((gs) => gs.flatMap((g) => {
        if (keyOf(g) !== key || !g.saving) return [g]
        // With no proposal left the server has deleted the row, so an option still waiting is decided on this page alone.
        const done = { ...g, option, saving: false, rowless: rules.length === 0 }
        return done.rules.length > 0 || done.option ? [done] : []
      }))
    } catch (e) {
      // A newer answer for this group (a new ask) is not overwritten by the group as it was.
      setGroups((gs) => (gs.some((g) => keyOf(g) === key && !g.saving) ? gs : upsert(gs, { ...before, message: readerHttpMessage(e), saving: false })))
      return false
    }
    return true
  }
  const removeGroup = (group) => setGroups((gs) => gs.filter((g) => keyOf(g) !== keyOf(group)))
  const leaveGroup = (group, proposal) => saveGroup(groups.find((g) => keyOf(g) === keyOf(group)), group.rules.filter((r) => r !== proposal), group.option)
  const useProposal = (group, proposal) => {
    leaveGroup(group, proposal)
    const rule = { ...proposal, id: nextRuleId(work.rules) }
    setAiFrom((m) => new Map(m).set(rule.id, group.source))
    addRule(rule)
  }
  const dropProposal = (group, proposal) => { leaveGroup(group, proposal) }
  // The option enters the draft only once the server has recorded it as taken, so a save that fails leaves nothing behind.
  // The draft is read at that moment: what was edited while the server answered stays.
  const keepOption = async (group) => {
    const before = groups.find((g) => keyOf(g) === keyOf(group))
    if (!before || before.saving) return
    if (before.rowless) removeGroup(before)
    else if (!(await saveGroup(before, before.rules, null, before.option))) return
    // The option keeps the question id the server gave it, which the re-check of saved files reads. The server names that
    // id only once the draft is saved, so until a reload the group it came from does.
    setOrigins((cur) => ({ ...cur, [before.option.from]: before.source }))
    change((w) => addOption(w, before.option))
  }
  const dropOption = (group) => {
    const before = groups.find((g) => keyOf(g) === keyOf(group))
    if (!before) return
    if (before.rowless) removeGroup(before)
    else saveGroup(before, before.rules.filter((r) => !usesOption(r, before.option)), null)
  }
  const replaceRule = (rule) => change({ ...work, rules: work.rules.map((r) => (r.id === rule.id ? rule : r)) })
  const removeRule = () => {
    const rules = work.rules.filter((r) => r.id !== pick)
    change({ ...work, rules })
    setPick(rules[0]?.id ?? null)
  }

  // Creates the draft, or updates the one there; a draft being reviewed cannot be saved over. Says why in the box when it fails.
  async function persist(value) {
    const body = { ...value, service: code }
    const cur = draftRef.current
    try {
      const next = cur ? await api(`/drafts/${cur.id}`, { method: 'PUT', body: { body } }) : await api('/drafts', { method: 'POST', body: { kind: 'quy-tac', ref: code, body } })
      draftRef.current = next
      setDraft(next)
      setSaved(JSON.stringify(value))
      setProblems([])
    } catch (e) {
      // The server's list of problems is in its own words; anything else is said the way the rest of the Xưởng says it.
      setProblems(e.errors?.length ? e.errors : [readerHttpMessage(e)])
      throw e
    }
  }

  if (loaded.status === 'loading') return <RulesSkeleton />
  if (loaded.status === 'error') {
    return (
      <div className="rule-error" role="alert">
        <p>Chưa đọc được quy tắc của thủ tục này. {loaded.message} Thông tin thủ tục vẫn còn nguyên.</p>
        <button type="button" className="btn btn-sm" onClick={() => setAgain((n) => n + 1)}><ArrowClockwise aria-hidden="true" />Thử lại</button>
      </div>
    )
  }

  const status = draft ? STATUS[draft.status] : work.rules.length ? 'Đang dùng' : 'Chưa có quy tắc'
  return (
    <div className="rules-tab">
      <div className="rules-bar">
        <span className="chip" data-tone={draft?.status === 'tra-ve' ? 'warn' : draft ? 'info' : undefined}>{status}</span>
        {dirty && <span className="chip" data-tone="warn">Có thay đổi chưa lưu</span>}
        {blocked && <span className="rule-note" role="status">Chưa tự lưu được: {gaps[0]}</span>}
      </div>
      {draft?.status === 'cho-duyet' && <p className="rule-note" role="status">Bộ quy tắc đang chờ Lãnh đạo Sở duyệt, nên chưa sửa được. Bạn vẫn thử hoàn cảnh được.</p>}
      {problems.length > 0 && (
        <div ref={problemBox} className="rule-error" role="alert" tabIndex={-1}>
          <p>Chưa lưu được bản nháp. Bản đang soạn vẫn còn trên màn hình.</p>
          <ul>{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
          <button type="button" className="btn btn-sm" onClick={auto.retry}><ArrowClockwise aria-hidden="true" />Thử lại</button>
        </div>
      )}
      {check.failed && <p className="rule-note" role="status">Chưa kiểm được đoạn trích lúc này. {check.failed} Chip «Chưa kiểm» sẽ cập nhật khi kiểm lại được.</p>}
      {check.errors.length > 0 && !problems.length && (
        <div className="rule-error" role="status">
          <p>Máy kiểm báo, những điều này sẽ chặn khi trình duyệt:</p>
          <ul>{check.errors.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </div>
      )}

      <FactList ruleSet={work} disabled={locked} onChange={change} />

      <div className="rules-grid">
        <nav className="rules-nav" aria-label="Các quy tắc">
          {work.rules.length === 0 && <p className="rule-note">Chưa có quy tắc nào. Thêm quy tắc đầu tiên, hoặc bấm «Lượt mới» trong khung trợ lý để trợ lý đề xuất từ căn cứ pháp lý.</p>}
          {work.rules.map((r, i) => (
            <button key={r.id} type="button" className="rules-nav-item" aria-current={r.id === pick ? 'true' : undefined} onClick={() => setPick(r.id)}>
              <span className="rules-nav-name">Quy tắc {i + 1}{r.then[0]?.op === 'add-doc' && r.then[0].doc.name ? `: ${r.then[0].doc.name}` : ''}</span>
              <RuleCard {...ruleWords(r, work.facts, docs)} ai={aiFrom.has(r.id)} from={aiFrom.get(r.id) || ruleOrigin(r, work.facts, origins)} />
            </button>
          ))}
          {!locked && <button type="button" className="btn btn-sm" onClick={() => addRule()}><Plus aria-hidden="true" />Thêm quy tắc</button>}
        </nav>
        <div className="rules-main">
          {selected ? (
            <RuleEditor rule={selected} number={selectedAt + 1} facts={work.facts} docs={docs} docTypes={docTypes} disabled={locked} labels={labels} remember={remember}
              matches={check.sigs[selected.id] === JSON.stringify(selected.basis) ? check.quotes[selected.id] : undefined} ai={aiFrom.has(selected.id)} onChange={replaceRule} onRemove={removeRule} />
          ) : (
            <p className="rule-note">Chọn một quy tắc trong danh sách để sửa.</p>
          )}
          {!locked && <Suggest ruleSet={work} docs={docs} labels={labels} groups={groups} savedError={savedError} onUse={useProposal} onDrop={dropProposal} onKeepOption={keepOption} onDropOption={dropOption} />}
        </div>
        <TrySituation code={code} ruleSet={work} service={service} />
      </div>
    </div>
  )
}
