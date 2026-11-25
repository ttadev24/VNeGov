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
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CaretDown, CaretRight, Plus, Robot, Stop } from '@phosphor-icons/react'
import { canAnswer, canRetry, canShowEarlier, endLine, fixSentences, runLine } from '../../../../lib/agentRun.js'
import { PLACES, errorText, intakeReducer, intakeStart, isBusyRun, request, transcript, unsent } from '../../../../lib/agentIntake.js'
import { LABELS, addFiles, mergeFiles, movedSentence, relabel } from '../../../../lib/docLabels.js'
import { FAULT_LINE } from '../../../../lib/agentEvents.js'
import { api } from '../../../../lib/api.js'
import { urlFor } from '../../../../lib/board.js'
import { fmtDateTime } from '../../../../lib/helpers.js'
import { revisionBase, revisionLines } from '../../../../lib/stepDiff.js'
import AgentInfo, { useAgentInfo } from './AgentInfo.js'
import Composer from './Composer.js'
import ToolCard from './ToolCard.js'
import { useEarlierRun } from './useAgentRun.js'

const NO_DRAFT = { text: '', files: [] }

const labelText = (id) => LABELS.find((label) => label.id === id)?.text ?? id

// The words come in one after the other; the whole sentence is in the page from the start.
const Words = ({ text }) => text.split(' ').map((word, i) => <span key={`${i}-${word}`} className="ag-word" style={{ '--i': Math.min(i, 40) }}>{word} </span>)

const FileChips = ({ files, uploading }) => files.length > 0 && (
  <ul className="ag-chips" aria-label="Tệp đính kèm">
    {files.map((f, i) => <li key={`${i}-${f.name}`} className="chip">{f.name} · {labelText(f.label)}{uploading && ' · Đang tải lên…'}</li>)}
  </ul>
)

const Said = ({ children }) => (
  <div className="ag-msg">
    <Robot aria-hidden="true" />
    <p><span className="sr-only">Trợ lý: </span>{children}</p>
  </div>
)

const Mine = ({ who, text, files = [], uploading }) => (
  <div className="ag-msg" data-me="">
    <span className="sr-only">{who}: </span>
    {text && <p>{text}</p>}
    <FileChips files={files} uploading={uploading} />
  </div>
)

// The events of an earlier run, drawn by `entry` of the chat; `error` has the words of the server, a loss has none.
function EarlierEvents({ row, entry }) {
  const { view, trouble, reconnect } = useEarlierRun(row.id)
  return (
    <div className="ag-earlier-body" aria-busy={(!trouble && !view.items.length) || undefined}>
      {view.items.map((item) => <div key={`${row.id}-${item.kind}-${item.seq}`} className="ag-item">{entry(item, view)}</div>)}
      {!trouble && !view.items.length && <span className="skeleton" aria-hidden="true" />}
      {trouble && (
        <div className="error-block" role="alert">
          <p>{trouble.error ?? (trouble.fault ? FAULT_LINE : 'Mất kết nối với trợ lý.')}</p>
          <button type="button" className="btn" onClick={reconnect}>{trouble.lost ? 'Thử kết nối lại' : 'Thử lại'}</button>
        </div>
      )}
    </div>
  )
}

// One earlier run: a fold line. Its events are read from the first time it is opened, and kept when it is shut. `onShow`, for
// a run of the reader that still goes or waits, puts it on show with its controls.
function EarlierRun({ row, entry, onOpen, onShow, busy }) {
  const [opened, setOpened] = useState(false)
  return (
    <>
      <details
        className="ag-earlier"
        onToggle={(e) => {
          if (!e.currentTarget.open) return
          setOpened(true)
          onOpen()
        }}
      >
        <summary><CaretRight aria-hidden="true" weight="bold" /><span>{runLine(row)}</span></summary>
        {opened && <EarlierEvents row={row} entry={entry} />}
      </details>
      {onShow && (
        <p className="ag-earlier-go">
          <button type="button" className="btn" aria-label={`Mở lượt này, ${runLine(row)}`} aria-disabled={busy || undefined} onClick={onShow}>Mở lượt này</button>
        </p>
      )}
    </>
  )
}

const lookUp = (code) => api(`/designer/lookup/${encodeURIComponent(code)}`).then(() => true, (err) => {
  if (err.status === 404) return false
  throw err
})

/**
 * The chat of «Trợ lý dựng thủ tục» for the procedure `code` (null for a new one): the opening talk, the run on show and
 * the message box. `agent` is useAgentRun(); `locked` says a part of the procedure waits for approval. `prefill`
 * ({ text, files: [{ file, name, label }] }, one object for each time it is to be applied) fills the box of a new run.
 * Once a run is on show for a procedure that had no code, the address takes it and onCode(code) hears it.
 */
export default function AgentChat({ code, name, agent, role, locked, onOpenPart, onSelectStep, prefill, inline, onCode }) {
  const [talk, setTalk] = useState(null) // the opening talk; null while the officer has said nothing
  const [fresh, setFresh] = useState(false) // «Lượt mới»: the opening talk stands under the run on show
  const [draft, setDraft] = useState(NO_DRAFT)
  const [said, setSaid] = useState([]) // why a picked file was left out or changed its label
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('') // why a command was refused
  const [going, setGoing] = useState(null) // the code whose going run refused a start
  const [over, setOver] = useState(false)
  const held = useRef(NO_DRAFT) // the draft as it is now: two drops in a row must each add to what the other left
  const turn = useRef(0) // renewed when the talk is left, so a late answer for it is dropped
  const working = useRef(false) // a lookup, a start or a command is in flight, known sooner than `busy`
  const moved = useRef(null) // the code the chat itself moved the page to
  const shownCode = useRef(code)
  const box = useRef(null)
  const log = useRef(null)
  const atEnd = useRef(true)
  const wantBox = useRef(false) // the pressed button is gone, so focus goes to the message box
  const info = useAgentInfo()
  const [unfolded, setUnfolded] = useState(false) // the fold of the head with the tools and skills

  const { run, view } = agent
  const officer = role === 'cv'
  const mine = officer && agent.mine
  const loaded = code === null || agent.listed
  const trouble = agent.lost || agent.error || agent.fault
  const talking = officer && (fresh || (!run && loaded && !trouble))
  const opening = talk ?? intakeStart({ code, name })
  const uploading = busy && opening.phase === 'ready'

  const edit = (change) => {
    held.current = change(held.current)
    setDraft(held.current)
  }
  const free = () => {
    working.current = false
    setBusy(false)
  }
  const leaveTalk = () => {
    turn.current += 1
    free()
    setTalk(null)
    setProblem('')
    setGoing(null)
  }

  // Another procedure on the same chat: nothing said or picked for the one before goes with it.
  useLayoutEffect(() => {
    if (shownCode.current === code) return
    shownCode.current = code
    const ours = code !== null && code === moved.current
    moved.current = null
    if (ours) return
    leaveTalk()
    setFresh(false)
    setSaid([])
    edit(() => NO_DRAFT)
  }, [code])

  useEffect(() => () => { turn.current += 1 }, [])

  useEffect(() => {
    if (!prefill) return
    leaveTalk()
    setFresh(true)
    setSaid([])
    edit(() => ({ text: prefill.text ?? '', files: prefill.files ?? [] }))
  }, [prefill])

  useEffect(() => { atEnd.current = true }, [run?.id])
  // Newest at the bottom: the log follows what arrives unless the officer has scrolled up to read.
  useLayoutEffect(() => {
    if (atEnd.current) log.current.scrollTop = log.current.scrollHeight
  }, [view, talk, fresh, going])

  useEffect(() => {
    if (!wantBox.current) return
    wantBox.current = false
    box.current?.focus()
  })

  // The address takes the code of a new procedure without a reload.
  const goTo = (target) => {
    if (code === target) return
    moved.current = target
    history.replaceState(null, '', urlFor({ code: target }))
    onCode?.(target)
  }

  function takeBack(state, err) {
    setTalk(intakeReducer(state, { type: 'failed', message: errorText(err) }))
    const back = unsent(state)
    const files = back.files.map((f) => (err.upload && f.file === err.upload ? { ...f, error: errorText(err) } : f))
    // Files picked while the message was on its way come after its own, under the same rules.
    const merged = mergeFiles(files, held.current.files)
    edit((now) => ({ text: [back.text, now.text].filter(Boolean).join('\n'), files: merged.files }))
    setSaid([...merged.refused, ...merged.moved.map(movedSentence)])
    if (isBusyRun(err)) setGoing(state.code)
  }

  // Called from the handlers and never from an effect, which would send a start twice in strict mode.
  async function advance(next) {
    setTalk(next)
    if (next.phase !== 'lookup' && next.phase !== 'ready') return
    const here = turn.current
    working.current = true
    setBusy(true)
    let state = next
    try {
      if (state.phase === 'lookup') {
        const found = await lookUp(state.code)
        if (turn.current !== here) return
        state = intakeReducer(state, { type: 'looked', found })
        setTalk(state)
      }
      if (state.phase !== 'ready') return
      const id = await agent.start(request(state))
      if (turn.current !== here || id === null) return
      setTalk(null)
      setFresh(false)
      goTo(state.code)
    } catch (err) {
      if (turn.current === here) takeBack(state, err)
    } finally {
      if (turn.current === here) free()
    }
  }

  /** Runs one command on the run on show; resolves true when the server took it. */
  async function command(work) {
    if (working.current) return false
    const here = turn.current
    working.current = true
    setBusy(true)
    setProblem('')
    try {
      await work()
      return true
    } catch (err) {
      if (turn.current === here) setProblem(errorText(err))
      return false
    } finally {
      if (turn.current === here) free()
    }
  }

  function sendTalk() {
    if (working.current) return
    const { text, files } = held.current
    if (!text.trim() && !files.length) return
    const next = intakeReducer(opening, { type: 'send', text, files: files.map(({ error, ...file }) => file) })
    if (next === opening) return
    atEnd.current = true
    setGoing(null)
    setSaid([])
    edit(() => NO_DRAFT)
    advance(next)
  }

  function choosePlace(jurisdiction) {
    if (working.current) return
    const { files } = held.current
    atEnd.current = true
    wantBox.current = true
    setSaid([])
    edit((now) => ({ ...now, files: [] }))
    advance(intakeReducer(opening, { type: 'place', jurisdiction, files }))
  }

  async function sendMessage() {
    const { text } = held.current
    if (!text.trim()) return
    atEnd.current = true
    setSaid([])
    // Words typed while the message was on its way are not part of it.
    if (await command(() => agent.message(text.trim()))) edit((now) => (now.text === text ? { ...now, text: '' } : now))
  }

  // The button pressed is often gone with the next event, so focus stays in the conversation.
  const press = async (work) => {
    if (await command(work)) log.current?.focus({ preventScroll: true })
  }

  const watch = () => press(async () => {
    const target = going
    if (!await agent.openActive(target)) throw new Error('Không còn thấy lượt đang chạy. Bạn gửi lại tin nhắn nhé.')
    setGoing(null)
    setTalk(null)
    setFresh(false)
    goTo(target)
  })

  async function showRun(id) {
    if (!await agent.openRun(id)) throw new Error('Không còn thấy lượt này. Bạn tải lại trang nhé.')
  }

  function newRun() {
    // Leaving the talk now would open the box for a second send beside the one in flight.
    if (working.current) return
    leaveTalk()
    setSaid([])
    setFresh(true)
    atEnd.current = true
    wantBox.current = true
  }

  function addPicked(list) {
    const added = addFiles(held.current.files, list)
    edit((now) => ({ ...now, files: added.files }))
    setSaid([...added.refused, ...added.moved.map(movedSentence)])
  }

  // Files dropped or pasted anywhere on the chat; the browser must not open them in place of the page.
  function takeFiles(e, list) {
    e.preventDefault()
    if (!officer || locked) return
    if (talking) addPicked([...list])
    else setSaid(['Lúc này ô nhắn không nhận tệp. Bấm «Lượt mới» để gửi tài liệu.'])
  }

  const composer = {
    boxRef: box, draft, busy,
    onText: (text) => edit((now) => ({ ...now, text })),
    onFiles: addPicked,
    onLabel: (i, label) => {
      const changed = relabel(held.current.files, i, label)
      edit((now) => ({ ...now, files: changed.files }))
      setSaid(changed.moved ? [movedSentence(changed.moved)] : [])
    },
    onRemove: (i) => {
      edit((now) => ({ ...now, files: now.files.filter((_, j) => j !== i) }))
      setSaid([])
    },
  }

  const newRunButton = <button type="button" className="btn" aria-disabled={busy || undefined} onClick={newRun}><Plus aria-hidden="true" />Lượt mới</button>

  function foot() {
    if (!officer) return <p className="ag-note">Lãnh đạo Sở chỉ xem lượt chạy của trợ lý.</p>
    if (!talking) {
      if (!run) return null
      if (!mine) {
        return (
          <div className="ag-closed">
            <p className="ag-note">Đây là lượt của {run.created_by}. Muốn nhờ trợ lý làm hay sửa, bạn bắt đầu lượt của bạn.</p>
            {newRunButton}
          </div>
        )
      }
      if (view.status === 'huy') {
        return (
          <div className="ag-closed">
            <p className="ag-note">Lượt này đã dừng. Muốn làm tiếp, bạn bắt đầu lượt mới.</p>
            {newRunButton}
          </div>
        )
      }
    }
    if (locked) return <Composer {...composer} disabled note="Thủ tục có phần đang chờ duyệt." placeholder="" onSend={() => {}} />
    if (talking) return <Composer {...composer} attach placeholder="Nhắn cho trợ lý…" onSend={sendTalk} />
    if (view.status === 'xong' || view.status === 'loi') {
      return <Composer {...composer} placeholder="Nhờ trợ lý sửa quy trình, mỗi lần một yêu cầu" onSend={sendMessage} />
    }
    const waits = { chay: 'Trợ lý đang làm, bạn đợi lượt chạy xong.', cho: 'Bạn trả lời câu hỏi của trợ lý ở trên.' }
    return <Composer {...composer} disabled note={waits[view.status]} placeholder="" onSend={sendMessage} />
  }

  const current = { row: run, view, live: agent.live, mine, sent: agent.sent, past: false }
  // An earlier run is only read, so it counts its changes against what it drew itself.
  const past = (row, read) => ({ row, view: read, live: row.status === 'chay', mine: officer && row.mine, sent: [], past: true })

  // `of` is the run the item belongs to: the one on show, or an earlier one, which gets no button that acts or leads away.
  function entry(item, of) {
    const controls = of.mine && !of.past
    switch (item.kind) {
      case 'start':
        return (
          <div className="ag-start">
            <p>Lượt của {of.row.created_by}, {fmtDateTime(item.at)} · <span className="mono">{item.model}</span></p>
            <FileChips files={item.files} />
          </div>
        )
      case 'say':
        return <Said><Words text={item.text} /></Said>
      case 'step':
        return (
          <ToolCard
            run={item.run} live={of.live} inline={inline} agent={info.agent} busy={busy}
            said={item.step === 'tu_sua_cau_truc' ? fixSentences(of.view.items, item) : []}
            changes={item.step === 'sua_quy_trinh' ? revisionLines(of.view, item, of.sent) : null}
            compared={item.step === 'sua_quy_trinh' && revisionBase(of.view, item, of.sent) !== null}
            // The trace shows the run on show, so a card of another run opens its details in place.
            onSelect={!of.past && onSelectStep ? () => onSelectStep(item.seq) : undefined} onOpenPart={of.past ? undefined : onOpenPart}
            onRetry={canRetry(of.view, item, controls) ? (step) => press(() => agent.retry(step)) : null}
          />
        )
      case 'ask':
        return (
          <div className="ag-ask">
            <p>{item.question}</p>
            {canAnswer(of.view, item, controls) && (
              <div className="ag-choices">
                {(item.choices ?? []).map((choice) => (
                  <button key={choice.id} type="button" className="btn" aria-disabled={busy || undefined} onClick={() => press(() => agent.answer(choice.id))}>{choice.label}</button>
                ))}
              </div>
            )}
          </div>
        )
      // The answer or the message of a pass, in the words it was given; the event of the answer itself holds only an id.
      case 'pass':
        return item.label === 'retry'
          ? <p className="ag-pass">Thử lại</p>
          : <Mine who={of.mine ? 'Bạn' : of.row.created_by} text={item.text} />
      case 'end': {
        // Whoever ran it, the list of an earlier run is the one left when it ended.
        const { text, todo } = endLine(item, controls)
        return (
          <div className="ag-end" data-status={item.status}>
            <p>{text}</p>
            {todo.length > 0 && (
              <ul>
                {todo.map((line, i) => (
                  <li key={`${i}-${line.message}`}>
                    {of.past ? line.message : <button type="button" className="btn btn-ghost ag-todo" onClick={() => onOpenPart(line.part)}>{line.message}</button>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      }
      default:
        return null
    }
  }

  const reading = !trouble && (!loaded || (run && !view.items.length))
  const turns = talking ? transcript(opening) : []

  return (
    <section
      className="ag-chat" aria-label="Trợ lý dựng thủ tục" data-inline={inline || undefined} data-over={over || undefined}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setOver(officer && !locked && talking)
      }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false) }}
      onDrop={(e) => {
        setOver(false)
        if (e.dataTransfer.files.length) takeFiles(e, e.dataTransfer.files)
      }}
      onPaste={(e) => { if (e.clipboardData.files.length) takeFiles(e, e.clipboardData.files) }}
    >
      <header className="ag-head">
        <h2>Trợ lý dựng thủ tục{view.model && <> · <span className="mono">{view.model}</span></>}</h2>
        <button type="button" className="btn btn-ghost ag-fold" aria-expanded={unfolded} aria-controls="ag-info" onClick={() => setUnfolded(!unfolded)}>
          {info.agent ? `${info.agent.tools.length} công cụ` : 'Công cụ'}<CaretDown aria-hidden="true" />
        </button>
        {officer && newRunButton}
        {mine && agent.live && view.status === 'chay' && (
          <button type="button" className="btn btn-danger" aria-disabled={busy || undefined} onClick={() => press(agent.cancel)}><Stop aria-hidden="true" />Dừng</button>
        )}
      </header>
      {/* Focusable, since it scrolls by itself and the text of a skill holds nothing to tab to. */}
      <div id="ag-info" className="ag-info" role="group" aria-label="Công cụ và kỹ năng của trợ lý" tabIndex={0} hidden={!unfolded}>
        {unfolded && (info.agent
          ? <AgentInfo agent={info.agent} />
          : info.failed
            ? (
              <div className="error-block" role="alert">
                <p>Chưa đọc được danh sách công cụ của trợ lý.</p>
                <button type="button" className="btn" onClick={info.retry}>Thử lại</button>
              </div>
            )
            : <span className="skeleton" aria-hidden="true" />)}
      </div>
      {/* Not read aloud line by line: the status region of the screen (AgentScreen) tells what needs telling. */}
      <div
        ref={log} className="ag-log" role="log" aria-live="off" aria-label="Hội thoại với trợ lý" aria-busy={reading || undefined} tabIndex={0}
        onScroll={(e) => { atEnd.current = e.currentTarget.scrollHeight - e.currentTarget.scrollTop - e.currentTarget.clientHeight < 80 }}
      >
        {agent.earlier.map((row) => (
          // Opening one is reading up the log, which must then stay put while the run on show goes on.
          <EarlierRun
            key={row.id} row={row} entry={(item, read) => entry(item, past(row, read))} onOpen={() => { atEnd.current = false }} busy={busy}
            onShow={canShowEarlier(row, officer) ? () => press(() => showRun(row.id)) : null}
          />
        ))}
        {run && view.items.map((item) => <div key={`${run.id}-${item.kind}-${item.seq}`} className="ag-item">{entry(item, current)}</div>)}
        {reading && <span className="skeleton" aria-hidden="true" />}
        {!officer && loaded && !run && !trouble && <p className="ag-note">Chưa có lượt chạy nào của trợ lý.</p>}
        {turns.map((t, i) => (
          <div key={`talk-${i}`} className="ag-item">
            {t.me ? <Mine who="Bạn" text={t.text} files={t.files} uploading={uploading} /> : <Said><Words text={t.text} /></Said>}
          </div>
        ))}
        {talking && !locked && opening.phase === 'place' && (
          <div className="ag-choices">
            {PLACES.map((place) => <button key={place.id} type="button" className="btn" onClick={() => choosePlace(place.id)}>{place.text}</button>)}
          </div>
        )}
        {talking && going && (
          <div className="ag-choices">
            <button type="button" className="btn" aria-disabled={busy || undefined} onClick={watch}>Xem lượt đang chạy</button>
          </div>
        )}
      </div>
      {agent.lost && (
        <div className="error-block" role="alert">
          <p>Mất kết nối với trợ lý.</p>
          <button type="button" className="btn" onClick={agent.reconnect}>Thử kết nối lại</button>
        </div>
      )}
      {(agent.error || agent.fault) && (
        <div className="error-block" role="alert">
          <p>{agent.error || FAULT_LINE}</p>
          <button type="button" className="btn" onClick={agent.reconnect}>Thử lại</button>
        </div>
      )}
      {problem && <div className="error-block" role="alert"><p>{problem}</p></div>}
      {/* Outside the box: a file dropped on a chat without one still gets its answer. */}
      <div className="ag-said" role="status">{said.length > 0 && <ul>{said.map((sentence, i) => <li key={`${i}-${sentence}`}>{sentence}</li>)}</ul>}</div>
      {foot()}
    </section>
  )
}
