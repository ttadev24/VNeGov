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
import '../../../screens/so.css'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowUUpLeft, Info, SealCheck } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { approvalItems, canApprove, GROUPS, KIND_LABEL, ruleRows } from '../../../../lib/approvals.js'
import { refreshSoCounts } from '../../../../lib/soCounts.js'
import { staffMe } from '../../../../lib/staffMe.js'
import { useBusy } from '../../../../lib/useBusy.js'
import { todayVN } from '../../../../lib/asOf.js'
import { useNow } from '../../../../lib/useNow.js'
import ApproveEffects from '../../../../components/so/ApproveEffects.js'
import AiDraftDiff from '../../../../components/so/AiDraftDiff.js'
import CheckChips from '../../../../components/so/CheckChips.js'
import DueChip from '../../../../components/so/DueChip.js'
import ReturnDialog from '../../../../components/so/ReturnDialog.js'
import Skeleton from '../../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'

const draftOf = (item) => (item.kind === 'answer' ? item.draft : item.body)

// The read-only body of what is waiting: an answer's text and sources, a rule set's rules, a procedure's fields.
function Body({ item }) {
  if (item.kind === 'answer' || item.kind === 'revision') {
    const d = draftOf(item)
    return (
      <>
        <p className="so-answer-text">{d?.text}</p>
        <ul className="chips" aria-label="Căn cứ đã trích">
          {(d?.citations ?? []).map((c, i) => <li key={c.id} className="chip"><b className="cite" aria-hidden="true">{i + 1}</b>{c.label || c.id}</li>)}
        </ul>
        {item.kind === 'answer' && <AiDraftDiff aiDraft={item.aiDraft} text={d?.text} />}
        {item.kind === 'answer'
          ? <CheckChips checks={item.checks} />
          : <p className="so-note"><Info aria-hidden="true" />Máy kiểm chạy lại khi bấm Duyệt; nếu không qua, mục này không được phát hành.</p>}
      </>
    )
  }
  if (item.kind === 'rule') {
    const rows = ruleRows(item.body)
    return (
      <ul className="so-rules" aria-label="Quy tắc trong bản thảo">
        {rows.map((r) => (
          <li key={r.id} className="rule-block">
            <b>Quy tắc {r.id}</b>
            <ul>{r.results.map((t, i) => <li key={i}>{t}</li>)}</ul>
            {r.article && <p className="so-note"><span className="chip">{r.article}</span> {r.quote && <q>{r.quote}</q>}</p>}
          </li>
        ))}
      </ul>
    )
  }
  return (
    <>
      <p className="so-note">Hiệu lực từ {item.effectiveFrom ?? 'ngày duyệt'}.</p>
      <details className="so-details">
        <summary>Nội dung thủ tục (JSON-LD)</summary>
        <pre className="so-pre" tabIndex={0}>{JSON.stringify(item.body, null, 2)}</pre>
      </details>
    </>
  )
}

function Detail({ item, me, onChanged }) {
  // A 422 carries the list of what the checker found wrong, one sentence each.
  const [problems, setProblems] = useState([])
  const { busy, error, run } = useBusy((e) => setProblems(e.errors ?? []))
  const [returning, setReturning] = useState(false)
  const mine = !canApprove(item, me.username)

  const approve = () => run('Đang duyệt…', async () => {
    setProblems([])
    const res = await api(`${item.path}/approve`, { method: 'POST' })
    onChanged(res.knowledgeId ? `Đã duyệt và phát hành "${item.title}", mã tri thức ${res.knowledgeId}.` : `Đã duyệt và phát hành "${item.title}".`)
  })
  const sendBack = async (reason) => {
    await api(`${item.path}/return`, { method: 'POST', body: { reason } })
    onChanged(`Đã trả "${item.title}" về chuyên viên kèm lý do.`)
  }

  return (
    <section className="card so-pane so-detail" aria-labelledby="h-detail" aria-busy={Boolean(busy)}>
      <p><span className="chip" data-tone={item.kind === 'answer' ? 'late' : 'info'}>{KIND_LABEL[item.kind]}</span> <span className="chip">Soạn bởi {item.draftedBy ?? 'chưa rõ'}</span></p>
      <h2 id="h-detail" className="so-question">{item.title}</h2>
      {item.question && item.question !== item.title && <p className="so-note">Câu hỏi: {item.question}</p>}
      <Body item={item} />
      <ApproveEffects item={item} today={todayVN()} />
      {error && (
        <div className="error" role="alert">
          <p>Chưa duyệt được: {error}</p>
          {problems.length > 0 && <ul>{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        </div>
      )}
      <div role="status" className="so-note">{busy}</div>
      <div className="so-actions-row">
        {mine
          ? <p className="so-banner"><Info aria-hidden="true" />Bạn là người soạn mục này nên không tự duyệt được. Người khác của Sở duyệt thay.</p>
          : <button type="button" className="btn btn-primary" disabled={Boolean(busy)} onClick={approve}><SealCheck aria-hidden="true" />Duyệt và phát hành</button>}
        <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => setReturning(true)}><ArrowUUpLeft aria-hidden="true" />Trả về kèm lý do</button>
      </div>
      <ReturnDialog open={returning} onOpenChange={setReturning} subject={item.title} onSubmit={sendBack} />
    </section>
  )
}

export default function DuyetPage() {
  const now = useNow()
  const me = staffMe()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [group, setGroup] = useState('all')
  const [selectedKey, setSelectedKey] = useState(null)
  const [notice, setNotice] = useState('')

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
  const selected = shown.find((i) => i.key === selectedKey) ?? shown[0]
  const changed = (message) => {
    setNotice(message)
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
      <p className="so-banner" role="status" hidden={!notice}>{notice}</p>
      {error && (
        <ErrorBlock message="Không tải được danh sách chờ duyệt." kept="Các bản thảo vẫn còn nguyên." onRetry={load} />
      )}
      {!data && !error && <div aria-busy="true" aria-label="Đang tải danh sách chờ duyệt"><Skeleton lines={3} height={80} /></div>}
      {data && items.length === 0 && (
        <div className="card so-blank">
          <p>Không có gì chờ duyệt. Khi chuyên viên trình, mục đó hiện ở đây.</p>
          <Link className="btn" href="/so/hang-viec">Mở hàng việc</Link>
        </div>
      )}
      {data && items.length > 0 && (
        <div className="so-cq">
          <div className="so-approve">
            <div className="so-approve-list">
              <div className="so-filters" role="group" aria-label="Loại mục chờ duyệt">
                <button type="button" className="so-filter" aria-pressed={group === 'all'} onClick={() => setGroup('all')}>Tất cả {items.length}</button>
                {GROUPS.map((g) => (
                  <button key={g.key} type="button" className="so-filter" aria-pressed={group === g.key} onClick={() => setGroup(g.key)}>{g.label} {items.filter((i) => i.group === g.key).length}</button>
                ))}
              </div>
              {shown.length === 0 && <p className="so-empty">Không có mục nào thuộc loại này.</p>}
              {shown.map((item) => (
                <button key={item.key} type="button" className="queue-card" aria-current={item.key === selected?.key ? 'true' : undefined} onClick={() => setSelectedKey(item.key)}>
                  <span className="queue-card-title">{item.title}</span>
                  <span className="queue-card-meta">
                    <span className="chip" data-tone={item.kind === 'answer' ? 'late' : 'info'}>{KIND_LABEL[item.kind]}</span>
                    <span className="chip">{item.draftedBy ?? 'chưa rõ người soạn'}</span>
                    {item.dueAt && <DueChip dueAt={item.dueAt} now={now} />}
                  </span>
                </button>
              ))}
            </div>
            {selected && <Detail key={selected.key} item={selected} me={me} onChanged={changed} />}
          </div>
        </div>
      )}
    </div>
  )
}
