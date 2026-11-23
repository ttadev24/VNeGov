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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUUpLeft, CheckCircle, Info, SealCheck } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { approvalItems, canApprove, GROUPS, KIND_LABEL, partKind, procedureRows, ruleRows } from '../../../../lib/approvals.js'
import { citeHref, citeLabel } from '../../../../lib/checklistView.js'
import { waitLabel } from '../../../../lib/queue.js'
import { refreshSoCounts } from '../../../../lib/soCounts.js'
import { staffMe } from '../../../../lib/staffMe.js'
import { useBusy } from '../../../../lib/useBusy.js'
import { useLawLabels } from '../../../../lib/useLawLabels.js'
import { todayVN } from '../../../../lib/asOf.js'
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
import WorkflowChart from '../../thiet-ke/WorkflowChart.js'
import WorkflowPanel from '../../thiet-ke/WorkflowPanel.js'
import ActionBar from '../../../../components/ui/ActionBar.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import EmptyBlock from '../../../../components/ui/EmptyBlock.js'

const draftOf = (item) => (item.kind === 'answer' ? item.draft : item.body)

// One rule as DESIGN.md section 5 "Rule block" draws it: condition, result, basis as a citation chip, status.
function RuleBlock({ rule, labels }) {
  return (
    <li className="rule-block">
      <b>Quy tắc {rule.id}</b>
      <dl className="so-dl">
        <div><dt>Khi</dt><dd>{rule.when || 'Luôn áp dụng'}</dd></div>
        <div>
          <dt>Thì</dt>
          <dd>{rule.results.length ? <ul>{rule.results.map((t, i) => <li key={i}>{t}</li>)}</ul> : 'Không đổi giấy tờ nào'}</dd>
        </div>
        <div>
          <dt>Căn cứ</dt>
          <dd>
            {rule.article ? <a className="cite-link" href={citeHref(rule.article)}>{citeLabel(rule.article, labels)}</a> : 'Chưa ghi căn cứ'}
            {rule.quote && <q>{rule.quote}</q>}
          </dd>
        </div>
        <div><dt>Trạng thái</dt><dd><span className="chip" data-tone="ok">Chờ duyệt</span></dd></div>
      </dl>
    </li>
  )
}

// A sketched workflow, read-only: the chart and the side panel with the source sentence of the step picked.
function WorkflowBody({ body }) {
  const [selected, setSelected] = useState(null)
  const luong = { lanes: body?.lanes ?? [], steps: body?.steps ?? [], sources: body?.sources ?? [] }
  const step = luong.steps.find((s) => s.id === selected) ?? null
  return (
    <div className="wf-layout">
      <div className="wf-chart" role="region" aria-label="Biểu đồ quy trình" tabIndex={0}>
        <WorkflowChart luong={luong} selected={selected} onSelect={setSelected} readOnly />
      </div>
      <WorkflowPanel luong={luong} step={step} readOnly />
    </div>
  )
}

// The read-only body of what is waiting: an answer's text and sources, a rule set's rules, a procedure's fields.
function Body({ item }) {
  const labels = useLawLabels()
  if (item.kind === 'bundle') {
    return item.parts.map((p) => {
      const kind = partKind(p.kind)
      return (
        <section key={p.kind} aria-labelledby={`part-${item.id}-${p.kind}`}>
          <h3 id={`part-${item.id}-${p.kind}`}>{KIND_LABEL[kind]}</h3>
          <Body item={{ kind, body: p.body, effectiveFrom: item.effectiveFrom }} />
        </section>
      )
    })
  }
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
  if (item.kind === 'rule') {
    return (
      <ul className="so-rules" aria-label="Quy tắc trong bản thảo">
        {ruleRows(item.body).map((r) => <RuleBlock key={r.id} rule={r} labels={labels} />)}
      </ul>
    )
  }
  return (
    <>
      <dl className="so-dl">
        {procedureRows(item.body, item.effectiveFrom).map((r) => <div key={r.label}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}
      </dl>
      <details className="so-details">
        <summary>Nội dung thủ tục (JSON-LD)</summary>
        <pre className="so-pre" tabIndex={0}>{JSON.stringify(item.body, null, 2)}</pre>
      </details>
    </>
  )
}

function Detail({ item, me, reveal, listRef, onChanged }) {
  // A 422 carries the list of what the checker found wrong, one sentence each.
  const [problems, setProblems] = useState([])
  const { busy, error, run } = useBusy((e) => setProblems(e.errors ?? []))
  const [returning, setReturning] = useState(false)
  const paneRef = useRef(null)
  const headingRef = useRef(null)
  const mine = !canApprove(item, me.username)

  // Opened from the list while the detail sits under it: bring it into view and start reading at its title.
  useEffect(() => {
    if (!reveal || !isStacked(listRef.current, paneRef.current)) return
    headingRef.current?.focus({ preventScroll: true })
    scrollToPane(paneRef.current)
  }, [reveal, listRef])

  const approve = () => run('Đang duyệt…', async () => {
    setProblems([])
    const res = await api(`${item.path}/approve`, { method: 'POST' })
    onChanged(res.knowledgeId ? `Đã duyệt và phát hành "${item.title}", mã tri thức ${res.knowledgeId}.` : `Đã duyệt và phát hành "${item.title}".`)
  })
  const sendBack = async (reason) => {
    await api(`${item.path}/return`, { method: 'POST', body: { reason } })
    onChanged(`Đã trả "${item.title}" về chuyên viên kèm lý do.`)
  }
  const returnButton = <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => setReturning(true)}><ArrowUUpLeft aria-hidden="true" />Trả về kèm lý do</button>

  return (
    <section ref={paneRef} className="card so-pane so-detail" aria-labelledby="h-detail" aria-busy={Boolean(busy)}>
      <ul className="chips"><li className="chip">{KIND_LABEL[item.kind]}</li><li className="chip">Soạn bởi {item.draftedBy ?? 'chưa rõ'}</li></ul>
      <h2 id="h-detail" ref={headingRef} tabIndex={-1} className="so-question">{item.title}</h2>
      {item.question && item.question !== item.title && <p className="so-note">Câu hỏi: {item.question}</p>}
      <Body item={item} />
      {/* What the answer rests on, read-only and folded: the leader opens it when they want to know (DESIGN.md section C). */}
      {item.kind === 'answer' && (item.messages.length > 0 || item.facts.length > 0) && (
        <Disclosure title="Trao đổi với người dân" count={item.messages.length}>
          <Exchange messages={item.messages} facts={item.facts} />
        </Disclosure>
      )}
      <ApproveEffects item={item} today={todayVN()} />
      {error && (
        <ErrorBlock message={`Chưa duyệt được: ${error}`} kept={item.kind === 'bundle' ? 'Một phần của gói có thể đã được duyệt. Bấm Thử lại để hoàn tất.' : 'Bản trình vẫn chờ duyệt, chưa có gì được phát hành.'} onRetry={approve}>
          {problems.length > 0 && <ul>{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        </ErrorBlock>
      )}
      <div role="status" className="so-note">{busy}</div>
      {mine && <p className="so-banner"><Info aria-hidden="true" />Bạn là người soạn mục này nên không tự duyệt được. Người khác của Sở duyệt thay.</p>}
      <ActionBar always>
        <div className="so-actions-row">
          {!mine && <button type="button" className="btn btn-primary" disabled={Boolean(busy)} onClick={approve}><SealCheck aria-hidden="true" />Duyệt và phát hành</button>}
          {returnButton}
        </div>
      </ActionBar>
      <ReturnDialog open={returning} onOpenChange={setReturning} subject={item.title} onSubmit={sendBack} />
    </section>
  )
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
  const listRef = useRef(null)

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
    setSelectedKey(key)
    setPicked(true)
  }
  const changed = (message) => {
    setNotice(message)
    setPicked(false)
    refreshSoCounts()
    load()
  }

  return (
    <div className="so-page">
      <header className="so-head">
        <div>
          <h1>Chờ duyệt</h1>
          <p className="so-sub">Câu trả lời, quy tắc và thủ tục đang chờ Lãnh đạo Sở. Người duyệt phải khác người soạn.</p>
        </div>
      </header>
      <p className="so-banner" data-tone="ok" role="status" hidden={!notice}><CheckCircle aria-hidden="true" />{notice}</p>
      {error && (
        <ErrorBlock message="Không tải được danh sách chờ duyệt." kept="Các bản thảo vẫn còn nguyên." onRetry={load} />
      )}
      {!data && !error && <Loading />}
      {data && items.length === 0 && (
        <EmptyBlock text="Không có gì chờ duyệt. Khi chuyên viên trình, mục đó hiện ở đây." action={{ href: '/so/hang-viec', label: 'Mở hàng việc' }} />
      )}
      {data && items.length > 0 && (
        <div className="so-cq">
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
            {selected
              ? <Detail key={selected.key} item={selected} me={me} reveal={picked} listRef={listRef} onChanged={changed} />
              : shown.length > 0 && <p className="card so-blank">Chọn một mục để đọc và duyệt.</p>}
          </div>
        </div>
      )}
    </div>
  )
}
