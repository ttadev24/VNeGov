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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUUpLeft, ChatCircleText, CheckCircle, FlowArrow, Info, ListChecks, PuzzlePiece, SealCheck, Stack } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { approvalItems, canApprove, GROUPS, KIND_LABEL, RETURN_PARTS, ruleRows } from '../../../../lib/approvals.js'
import { citeHref, citeLabel } from '../../../../lib/checklistView.js'
import { waitLabel } from '../../../../lib/queue.js'
import { refreshSoCounts } from '../../../../lib/soCounts.js'
import { staffMe } from '../../../../lib/staffMe.js'
import { useBusy } from '../../../../lib/useBusy.js'
import { useLawLabels } from '../../../../lib/useLawLabels.js'
import { todayVN } from '../../../../lib/asOf.js'
import { fmtDate } from '../../../../lib/helpers.js'
import { useNow } from '../../../../lib/useNow.js'
import ApproveEffects from '../../../../components/so/ApproveEffects.js'
import AiDraftDiff from '../../../../components/so/AiDraftDiff.js'
import CheckChips from '../../../../components/so/CheckChips.js'
import Exchange from '../../../../components/so/Exchange.js'
import Disclosure from '../../../../components/answer/Disclosure.js'
import CiteExcerpts from '../../../../components/so/CiteExcerpts.js'
import DueChip from '../../../../components/so/DueChip.js'
import { Bar } from '../../../../components/so/DraftSkeleton.js'
import ReturnDialog from '../../../../components/so/ReturnDialog.js'
import { isStacked, scrollToPane } from '../../../../components/so/reveal.js'
import ApprovalCover, { WorkflowBody } from '../../../../components/so/ApprovalCover.js'
import RuleCard from '../../../../components/so/RuleCard.js'
import ActionBar from '../../../../components/ui/ActionBar.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import SoPageHead from '../../../../components/so/SoPageHead.js'
import StatCards from '../../../../components/so/StatCards.js'
import EmptyBlock from '../../../../components/ui/EmptyBlock.js'

const draftOf = (item) => (item.kind === 'answer' ? item.draft : item.body)

// The read-only body of what is waiting: an answer's text and sources, a rule set's rules, a procedure's fields.
function Body({ item, sealedOn }) {
  const labels = useLawLabels()
  if (item.kind === 'bundle' || item.kind === 'procedure') return <ApprovalCover item={item} sealedOn={sealedOn} />
  if (item.kind === 'answer' || item.kind === 'revision') {
    const d = draftOf(item)
    return (
      <>
        <p className="so-answer-text">{d?.text}</p>
        <CiteExcerpts citations={d?.citations ?? []} text={d?.text ?? ''} />
        {item.kind === 'answer' && <AiDraftDiff aiDraft={item.aiDraft} text={d?.text} />}
        {item.kind === 'answer'
          ? <CheckChips checks={item.checks} />
          : <p className="so-note"><Info aria-hidden="true" />Máy kiểm chạy lại khi bấm Duyệt; nếu không qua, mục này không được phát hành.</p>}
      </>
    )
  }
  if (item.kind === 'workflow') return <WorkflowBody body={item.body} />
  if (item.kind === 'rule') return <RuleDraft item={item} labels={labels} />
  return null
}

// The rules of a draft, one card each. The route of the procedure's rules names the answer each option came from.
function RuleDraft({ item, labels }) {
  const [origins, setOrigins] = useState({})
  useEffect(() => {
    let live = true
    // A failure leaves the cards without the chip; the rules to approve come from the item itself.
    api(`/rules/${encodeURIComponent(item.ref)}`).then((a) => live && setOrigins(a.origins), () => {})
    return () => { live = false }
  }, [item.ref])
  return (
    <ul className="so-rules" aria-label="Quy tắc trong bản thảo">
      {ruleRows(item.body, origins).map((r) => (
        <li key={r.id}>
          <RuleCard when={r.when || 'Luôn áp dụng'} then={r.results.length ? r.results.join('; ') : 'Không đổi giấy tờ nào'} from={r.from}>
            <span className="rule-card-row">
              <span className="rule-card-k">Căn cứ</span>{' '}
              {r.article ? <a className="cite-link" href={citeHref(r.article)}>{citeLabel(r.article, labels)}</a> : 'Chưa ghi căn cứ'}
            </span>
            {r.quote && <q className="so-note">{r.quote}</q>}
          </RuleCard>
        </li>
      ))}
    </ul>
  )
}

function Detail({ item, me, reveal, listRef, onChanged, onApproved, onClosed, sealedOn = null }) {
  // A 422 carries the list of what the checker found wrong, one sentence each.
  const [problems, setProblems] = useState([])
  const { busy, error, run } = useBusy((e) => setProblems(e.errors ?? []))
  const [returning, setReturning] = useState(false)
  const paneRef = useRef(null)
  const sent = useRef(false) // the item was returned: the focus goes to the notice once the dialog has closed
  const headingRef = useRef(null)
  const mine = !canApprove(item, me.username)

  // Opened from the list while the detail sits under it: bring it into view and start reading at its title.
  useEffect(() => {
    if (!reveal || !isStacked(listRef.current, paneRef.current)) return
    headingRef.current?.focus({ preventScroll: true })
    scrollToPane(paneRef.current)
  }, [reveal, listRef])

  // The approve button is gone once sealed: read on from the title, where the seal is.
  useEffect(() => { if (sealedOn) headingRef.current?.focus() }, [sealedOn])

  const approve = () => run('Đang duyệt…', async () => {
    setProblems([])
    const res = await api(`${item.path}/approve`, { method: 'POST' })
    // Only a procedure or a bundle has a cover to stamp; anything else leaves with the list.
    if (item.kind === 'bundle' || item.kind === 'procedure') onApproved(item, fmtDate(todayVN()))
    onChanged(res.knowledgeId ? `Đã duyệt và phát hành "${item.title}", mã tri thức ${res.knowledgeId}.` : `Đã duyệt và phát hành "${item.title}".`)
  })
  const sendBack = async (reason, part) => {
    await api(`${item.path}/return`, { method: 'POST', body: item.kind === 'bundle' ? { reason, part } : { reason } })
    sent.current = true
    onChanged(`Đã trả "${item.title}" về chuyên viên kèm lý do.`)
  }
  const returnButton = <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => setReturning(true)}><ArrowUUpLeft aria-hidden="true" />Trả về kèm lý do</button>

  return (
    <section ref={paneRef} className="card so-pane so-detail" aria-labelledby="h-detail" aria-busy={Boolean(busy)}>
      <ul className="chips"><li className="chip">{KIND_LABEL[item.kind]}</li><li className="chip">Soạn bởi {item.draftedBy ?? 'chưa rõ'}</li></ul>
      <h2 id="h-detail" ref={headingRef} tabIndex={-1} className="so-question">{item.title}</h2>
      {item.question && item.question !== item.title && <p className="so-note">Câu hỏi: {item.question}</p>}
      <Body item={item} sealedOn={sealedOn} />
      {/* What the answer rests on, read-only and folded: the leader opens it when they want to know (DESIGN.md section C). */}
      {item.kind === 'answer' && (item.messages.length > 0 || item.facts.length > 0) && (
        <Disclosure title="Trao đổi với người dân" count={item.messages.length}>
          <Exchange messages={item.messages} facts={item.facts} />
        </Disclosure>
      )}
      {sealedOn && <p className="so-banner" data-tone="ok" role="status"><CheckCircle aria-hidden="true" />Đã duyệt và phát hành</p>}
      {!sealedOn && <ApproveEffects item={item} today={todayVN()} />}
      {!sealedOn && error && (
        <ErrorBlock message={`Chưa duyệt được: ${error}`} kept={item.kind === 'bundle' ? 'Một phần của gói có thể đã được duyệt. Bấm Thử lại để hoàn tất.' : 'Bản trình vẫn chờ duyệt, chưa có gì được phát hành.'} onRetry={approve}>
          {problems.length > 0 && <ul>{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        </ErrorBlock>
      )}
      <div role="status" className="so-note">{busy}</div>
      {!sealedOn && mine && <p className="so-banner"><Info aria-hidden="true" />Bạn là người soạn mục này nên không tự duyệt được. Người khác của Sở duyệt thay.</p>}
      {!sealedOn && (
        <ActionBar always>
          <div className="so-actions-row">
            {!mine && <button type="button" className="btn btn-primary" disabled={Boolean(busy)} onClick={approve}><SealCheck aria-hidden="true" />Duyệt và phát hành</button>}
            {returnButton}
          </div>
        </ActionBar>
      )}
      {!sealedOn && <ReturnDialog open={returning} onOpenChange={setReturning} subject={item.title} onSubmit={sendBack} parts={item.kind === 'bundle' ? RETURN_PARTS : undefined} onClosed={() => { if (!sent.current) return false; onClosed(); return true }} />}
    </section>
  )
}

// The figure cards over the list (DESIGN.md section 5, Figure filters): everything waiting, then each kind.
const CARD_LOOK = {
  all: { Icon: Stack, tone: 'pink', note: 'mục chờ Lãnh đạo' },
  answer: { Icon: ChatCircleText, tone: 'blue', note: 'trả lời người dân' },
  rule: { Icon: PuzzlePiece, tone: 'amber', note: 'quy tắc tính hồ sơ' },
  procedure: { Icon: ListChecks, tone: 'green', note: 'thủ tục và gói' },
  workflow: { Icon: FlowArrow, tone: 'blue', note: 'quy trình xử lý' },
}

// The filter row, the list and the detail, in the shape the loaded screen has (DESIGN.md section 6).
function Loading() {
  return (
    <div className="so-cq" aria-busy="true" aria-label="Đang tải danh sách chờ duyệt">
      <div className="so-toolbar so-filters">{[64, 112, 84, 84].map((w, i) => <Bar key={i} h={44} w={`${w}px`} />)}</div>
      <div className="so-approve so-sk">
        <div className="so-sk-list">
          {[0, 1, 2].map((i) => <Bar key={i} h={96} />)}
        </div>
        <div className="card so-pane">
          <Bar h={24} w="40%" />
          <Bar h={24} w="80%" />
          <Bar h={120} />
          <Bar h={88} />
        </div>
      </div>
    </div>
  )
}

export default function DuyetPage() {
  const now = useNow()
  const me = staffMe()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [group, setGroup] = useState('all')
  const [selectedKey, setSelectedKey] = useState(null)
  // Only an item picked from the list scrolls into view; the first one shown on arrival does not.
  const [picked, setPicked] = useState(false)
  const [notice, setNotice] = useState('')
  // The procedure just approved stays on screen with its seal until another item is picked; it has left the list by then.
  const [sealed, setSealed] = useState(null)
  const listRef = useRef(null)
  const noticeRef = useRef(null)

  const load = useCallback(async () => {
    setError('')
    try {
      setData(await api('/approvals'))
    } catch (e) {
      if (!e.superseded) setError(e.message)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const items = useMemo(() => (data ? approvalItems(data) : []), [data])
  const shown = items.filter((i) => group === 'all' || i.group === group)
  // The first item opens by itself only on a wide window, where it stands beside the list. Narrower, the pane sits under the list
  // and its fixed approve bar would act on an item the leader has not read, so the leader picks one first.
  const [wide, setWide] = useState(false)
  useEffect(() => { setWide(window.matchMedia('(min-width: 1024px)').matches) }, [])
  const selected = shown.find((i) => i.key === selectedKey) ?? (wide ? shown[0] : undefined)
  const pick = (key) => {
    setSealed(null)
    setSelectedKey(key)
    setPicked(true)
  }
  const approved = (item, on) => {
    setSealed({ key: item.key, item, on })
    setSelectedKey(item.key)
  }
  const sealedShown = sealed && selectedKey === sealed.key
  // A returned item leaves with the dialog and its button: the result notice takes the focus (an approved one keeps it on its title).
  const focusNotice = useCallback(() => { if (!sealed) noticeRef.current?.focus() }, [sealed])
  // Not while the return dialog is open (it holds the focus; its onClosed does this once it has closed).
  useEffect(() => { if (notice && !document.querySelector('[role="dialog"]')) focusNotice() }, [notice, data])
  const changed = (message) => {
    setNotice(message)
    setPicked(false)
    refreshSoCounts()
    load()
  }

  return (
    <div className="so-page so-page-wide">
      <SoPageHead id="h-approve" title="Chờ duyệt" lede="Câu trả lời, quy tắc và thủ tục đang chờ Lãnh đạo Sở. Người duyệt phải khác người soạn.">
        {data && <span className="so-live"><span className="so-live-dot" aria-hidden="true" />{items.length} mục chờ duyệt</span>}
      </SoPageHead>
      {data && (
        <StatCards
          label="Số mục chờ duyệt theo loại"
          cards={[{ key: 'all', label: 'Tất cả', count: items.length, ...CARD_LOOK.all }, ...GROUPS.map((g) => ({ key: g.key, label: g.label, count: items.filter((i) => i.group === g.key).length, ...CARD_LOOK[g.key] }))]}
          shown={group}
          onShow={setGroup}
        />
      )}
      <p ref={noticeRef} tabIndex={-1} className="so-banner" data-tone="ok" role="status" hidden={!notice}><CheckCircle aria-hidden="true" />{notice}</p>
      {error && (
        <ErrorBlock message="Không tải được danh sách chờ duyệt." kept="Các bản thảo vẫn còn nguyên." onRetry={load} />
      )}
      {!data && !error && <Loading />}
      {data && items.length === 0 && !sealedShown && (
        <section className="so-list so-panel" aria-labelledby="h-approve-empty">
          <h2 id="h-approve-empty" className="sec-title">Danh sách chờ duyệt</h2>
          <EmptyBlock text="Không có gì chờ duyệt. Khi chuyên viên trình, mục đó hiện ở đây." action={{ href: '/so/hang-viec', label: 'Mở hàng việc' }} />
        </section>
      )}
      {data && (items.length > 0 || sealedShown) && (
        <section className="so-list so-panel so-cq" aria-labelledby="h-approve-list">
          <div className="so-list-head">
            <h2 id="h-approve-list" className="sec-title">Danh sách chờ duyệt</h2>
          </div>
          <div className="so-toolbar">
            <div className="so-filters" role="group" aria-label="Loại mục chờ duyệt">
              <button type="button" className="so-filter" aria-pressed={group === 'all'} onClick={() => setGroup('all')}>Tất cả {items.length}</button>
              {GROUPS.map((g) => (
                <button key={g.key} type="button" className="so-filter" aria-pressed={group === g.key} onClick={() => setGroup(g.key)}>{g.label} {items.filter((i) => i.group === g.key).length}</button>
              ))}
            </div>
          </div>
          <div className="so-approve">
            <div className="so-approve-list" ref={listRef}>
              {shown.length === 0 && <p className="so-empty">Không có mục nào thuộc loại này.</p>}
              {shown.map((item) => {
                const waited = waitLabel(item.updatedAt, now)
                return (
                  <button key={item.key} type="button" className="queue-card" data-mine={me.username && item.draftedBy === me.username ? '' : undefined} aria-current={item.key === selected?.key ? 'true' : undefined} onClick={() => pick(item.key)}>
                    <span className="queue-card-title">{item.title}</span>
                    <span className="queue-card-line">
                      <span className="queue-card-code">{item.code ?? item.ref}</span>
                      {waited && <span>{waited}</span>}
                    </span>
                    <span className="queue-card-meta">
                      <span className="chip">{KIND_LABEL[item.kind]}</span>
                      <span className="chip">{item.draftedBy ?? 'chưa rõ người soạn'}</span>
                      {item.dueAt && <DueChip dueAt={item.dueAt} now={now} />}
                    </span>
                  </button>
                )
              })}
            </div>
            {sealedShown
              ? <Detail key={sealed.key} item={sealed.item} me={me} reveal={false} listRef={listRef} onChanged={changed} onApproved={approved} sealedOn={sealed.on} />
              : selected
              ? <Detail key={selected.key} item={selected} me={me} reveal={picked} listRef={listRef} onChanged={changed} onApproved={approved} onClosed={focusNotice} />
              : shown.length > 0 && <p className="card so-blank">Chọn một mục để đọc và duyệt.</p>}
          </div>
        </section>
      )}
    </div>
  )
}
