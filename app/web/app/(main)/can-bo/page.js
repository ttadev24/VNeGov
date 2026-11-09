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
import { useEffect, useState } from 'react'
import { kc, api, publicApi, login } from '../../../lib/api.js'
import { fmtDate, fmtDateTime, citationHref, domainOf } from '../../../lib/helpers.js'
import { useBusy } from '../../../lib/useBusy.js'
import { startPolling } from '../../../lib/polling.js'
import Documents from '../../../components/Documents.js'
import DeadlineClock from '../../../components/DeadlineClock.js'
import { isGuest } from '../../../lib/guest.js'

// Questions go to the one-stop desk only; the queue and the documents to all three roles.
const TABS = [
  { name: 'queue', label: 'Hồ sơ chờ xử lý' },
  { name: 'questions', label: 'Câu hỏi chuyển đến', role: 'mot-cua' },
  { name: 'support', label: 'Yêu cầu hỗ trợ', role: 'mot-cua' },
  { name: 'documents', label: 'Giấy đã cấp' },
]
// The step's own forward action is its one red button; `xac-minh` replaces `chuyen-tiep` when the civil servant ticks the box.
const PRIMARY = ['chuyen-tiep', 'xac-minh', 'xong', 'duyet', 'da-tra']
const NEEDS_REASON = ['tra-lai', 'tu-choi', 'tra-ve', 'xong']
const MAX_REASON = 500
// A support request's status, shown with text and the colour of the nearest existing stamp (the stamp is keyed by its data-status).
const SUPPORT_STAMP = { moi: ['Cần bổ sung', 'Mới'], 'da-nhan': ['Đang xử lý', 'Đã nhận'], xong: ['Đã duyệt', 'Xong'] }
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
// The citizen's own supplement task is answered on "Hồ sơ của tôi"; the most urgent step comes first.
const staffTasks = async () => (await api('/tasks')).filter((t) => t.taskDefinitionKey !== 'supplement')
  .sort((a, b) => (a.remainingHours ?? Infinity) - (b.remainingHours ?? Infinity))
// The step's decisions come from its form, which carries `xac-minh` only when the flow has the verification branch.
const decisionsOf = (task) => task.form.find((p) => p.id === 'decision')?.enumValues ?? []
const cssOf = (id) => (PRIMARY.includes(id) ? 'primary' : id === 'tu-choi' ? 'secondary danger' : 'secondary')

export default function WardStaffPage() {
  const roles = kc.tokenParsed?.realm_access?.roles ?? []
  const [tab, setTab] = useState('queue')
  const [tasks, setTasks] = useState([])
  const [hideTrial, setHideTrial] = useState(false) // guests' cases are handled like any other; the filter is off by default
  const [services, setServices] = useState([])
  const [questions, setQuestions] = useState([])
  const [supportRequests, setSupportRequests] = useState([])
  const [wardNames, setWardNames] = useState(new Map())
  const [task, setTask] = useState(null)
  const [fileFields, setFileFields] = useState([])
  const [comment, setComment] = useState('')
  const [verify, setVerify] = useState(false)
  const { busy, error, run } = useBusy()

  const loadTasks = () => run('Đang tải…', async () => {
    const [list, all] = await Promise.all([staffTasks(), api('/services')])
    setTasks(list)
    setServices(all)
  })
  const serviceName = (code) => services.find((x) => x.code === code)?.name ?? code
  const loadQuestions = () => run('Đang tải…', async () => setQuestions(await api('/referred-questions')))

  const loadSupport = () => run('Đang tải…', async () => {
    const [list, areas] = await Promise.all([api('/support-requests'), publicApi('/areas')])
    setSupportRequests(list)
    setWardNames(new Map(areas.map((a) => [a.code, a.name])))
  })
  // A desk that lost the race for a request gets the server's "Đã có người nhận"; either way the list is read again.
  const moveSupport = (r, action) => run('Đang cập nhật…', async () => {
    try {
      await api(`/support-requests/${r.id}/${action}`, { method: 'POST' })
    } finally {
      setSupportRequests(await api('/support-requests'))
    }
  })

  function show(name) {
    setTab(name)
    setTask(null)
    if (name === 'queue') loadTasks()
    if (name === 'questions') loadQuestions()
    if (name === 'support') loadSupport()
  }

  // The queue row carries the clock: the detail answer has none of its own.
  const open = (row) => run('Đang mở hồ sơ…', async () => {
    const opened = await api(`/tasks/${encodeURIComponent(row.id)}`)
    // shortcut: the file fields come from the whole service list; ask for one service when the catalogue grows.
    setFileFields(services.find((x) => x.code === opened.serviceCode)?.fileFields ?? [])
    setComment('')
    setVerify(false)
    setTask({ ...opened, row })
  })

  const openFile = (key) => run('Đang tải tệp…', async () => {
    const blob = await api(`/files/${key.split('/').map(encodeURIComponent).join('/')}`)
    window.open(URL.createObjectURL(blob), '_blank', 'noopener')
  })

  const decide = (decision) => run('Đang ghi quyết định…', async () => {
    if (NEEDS_REASON.includes(decision) && !comment.trim()) throw new Error('Cần ghi lý do')
    await api(`/tasks/${encodeURIComponent(task.id)}`, { method: 'POST', body: { decision, comment: comment.trim() } })
    setTask(null)
    setTasks(await staffTasks())
  })

  const markAnswered = (q) => run('Đang cập nhật…', async () => {
    await api(`/referred-questions/${q.id}/answered`, { method: 'POST' })
    setQuestions(await api('/referred-questions'))
  })

  useEffect(() => { if (kc.authenticated) loadTasks() }, [])
  // New requests appear without a click: while this tab is open the list is read again every 30 seconds, quietly.
  useEffect(() => {
    if (tab !== 'support' || !kc.authenticated) return undefined
    return startPolling(async () => setSupportRequests(await api('/support-requests')), 30000, { immediate: false })
  }, [tab])

  const options = task ? decisionsOf(task) : []
  const canVerify = options.some((d) => d.id === 'xac-minh')
  const choices = options.filter((d) => d.id !== (verify ? 'chuyen-tiep' : 'xac-minh'))
  const reasonFor = choices.filter((d) => NEEDS_REASON.includes(d.id)).map((d) => d.name.toLowerCase())

  return (
    <section aria-labelledby="h-staff">
      <h2 id="h-staff">Cán bộ phường/xã</h2>
      {!kc.authenticated ? (
        <p>Đăng nhập bằng tài khoản cán bộ. <button type="button" className="link" onClick={() => login()}>Đăng nhập</button></p>
      ) : (
        <>
          <div className="tabs" role="group" aria-label="Mục">
            {TABS.filter((t) => !t.role || roles.includes(t.role)).map(({ name, label }) => (
              <button key={name} type="button" aria-current={tab === name ? 'true' : undefined} onClick={() => show(name)}>{label}</button>
            ))}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {busy && <p className="status" role="status">{busy}</p>}

          {tab === 'queue' && (task ? (
            <form className="sheet" data-domain={domainOf(task.serviceCode, task.process)} onSubmit={(e) => e.preventDefault()}>
              <DeadlineClock {...task.row} />
              <p className="doc-meta">{task.name} · {task.serviceCode} · người nộp {task.initiator}</p>
              {isGuest(task.initiator) && <span className="stamp" data-status="Dữ liệu thử">DỮ LIỆU THỬ</span>}
              <h3>{task.process}</h3>
              {task.returnReason ? <p className="comment warn">Bước sau trả về: {task.returnReason}</p>
                : task.lastComment && <p className="comment">Ý kiến trước: {task.lastComment}</p>}
              {task.issueError && <p className="comment warn">Chưa cấp được giấy: {task.issueError}</p>}

              <dl className="details">
                {task.details.flatMap((d) => [
                  <dt key={`t-${d.id}`}>{d.name}</dt>,
                  <dd key={`d-${d.id}`}>
                    {fileFields.includes(d.id) && d.value ? (
                      <button type="button" className="link" disabled={!!busy} onClick={() => openFile(d.value)}>Mở tệp {String(d.value).split('/').pop()}</button>
                    ) : isDate(d.value) ? fmtDate(d.value) : d.value}
                  </dd>,
                ])}
              </dl>

              {task.notesStep && (
                <div className="ai-card" data-verdict="can-luu-y">
                  <span className="kicker">AI lưu ý</span>
                  {!task.aiNotes.length ? (
                    <p><small>Không có lưu ý nào (hoặc AI chưa xem xong). Cán bộ tự kiểm tra hồ sơ.</small></p>
                  ) : (
                    <ul className="notes">
                      {task.aiNotes.map((n, i) => (
                        <li key={i}>
                          {n.message}{' '}
                          {citationHref(n.citation?.uri) ? <a className="chip" href={citationHref(n.citation.uri)}>{n.citation.label}</a>
                            : n.citation?.label ? <span className="chip">{n.citation.label}</span> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  <small>AI chỉ nêu lưu ý kèm căn cứ; quyết định thuộc về cán bộ.</small>
                </div>
              )}

              {canVerify && (
                <label className="check"><input type="checkbox" checked={verify} onChange={(e) => setVerify(e.target.checked)} /> Cần xác minh trước khi chuyển bước tiếp theo</label>
              )}
              <div className="field">
                <label htmlFor="decision-comment">Ý kiến của cán bộ {reasonFor.length > 0 && <small>(bắt buộc khi chọn {reasonFor.join(', ')})</small>}</label>
                <textarea id="decision-comment" value={comment} rows={3} maxLength={MAX_REASON} onChange={(e) => setComment(e.target.value)} />
              </div>
              <div className="actions">
                <button type="button" className="link" onClick={() => setTask(null)}>Quay lại danh sách</button>
                <div className="choices">
                  {choices.map((d) => (
                    <button key={d.id} type="button" className={cssOf(d.id)} disabled={!!busy || (NEEDS_REASON.includes(d.id) && !comment.trim())} onClick={() => decide(d.id)}>{d.name}</button>
                  ))}
                </div>
              </div>
            </form>
          ) : (
            <>
              {!tasks.length && !busy && <p>Không có hồ sơ nào chờ xử lý. <button type="button" className="link" onClick={loadTasks}>Tải lại</button></p>}
              {tasks.some((t) => isGuest(t.initiator)) && (
                <label className="check"><input type="checkbox" checked={hideTrial} onChange={(e) => setHideTrial(e.target.checked)} /> Ẩn dữ liệu thử</label>
              )}
              {tasks.filter((t) => !(hideTrial && isGuest(t.initiator))).map((t) => (
                <button key={t.id} type="button" className="row as-button" data-domain={domainOf(t.serviceCode, t.title)} disabled={!!busy} onClick={() => open(t)}>
                  <div>
                    <p className="doc-meta">{t.name} · người nộp {t.initiator} · nhận ngày {fmtDate(t.createTime)}</p>
                    <h3>{t.title || serviceName(t.serviceCode)}</h3>
                    {isGuest(t.initiator) && <span className="stamp" data-status="Dữ liệu thử">DỮ LIỆU THỬ</span>}
                  </div>
                  <DeadlineClock {...t} />
                </button>
              ))}
            </>
          ))}

          {tab === 'questions' && (
            <>
              {!questions.length && !busy && <p>Không có câu hỏi nào được chuyển đến.</p>}
              {questions.map((q) => (
                <article key={q.id} className={`row${q.answered ? ' done' : ''}`}>
                  <div>
                    <p className="doc-meta">Hỏi ngày {fmtDate(q.asked_at)}</p>
                    <p className="answer">{q.question}</p>
                  </div>
                  {q.answered ? <span className="stamp" data-status="Đã duyệt">Đã trả lời</span>
                    : <button type="button" className="secondary" disabled={!!busy} onClick={() => markAnswered(q)}>Đánh dấu đã trả lời</button>}
                </article>
              ))}
            </>
          )}

          {tab === 'support' && (
            <>
              {!supportRequests.length && !busy && <p>Chưa có yêu cầu hỗ trợ.</p>}
              {supportRequests.map((r) => (
                <article key={r.id} className={`row${r.status === 'xong' ? ' done' : ''}`}>
                  <div>
                    <p className="doc-meta">Gửi lúc {fmtDateTime(r.createdAt)}{r.wardCode ? ` · ${wardNames.get(r.wardCode) ?? r.wardCode}` : ' · chưa chọn phường'}{r.acceptedBy ? ` · ${r.acceptedBy} nhận` : ''}</p>
                    {r.trial && <span className="stamp" data-status="Dữ liệu thử">DỮ LIỆU THỬ</span>}
                    <p className="answer">{r.conversation || 'Không có đoạn trò chuyện.'}</p>
                    {r.phone && <p>Gọi lại: <a href={`tel:${r.phone}`}>{r.phone}</a></p>}
                  </div>
                  <span className="stamp" data-status={SUPPORT_STAMP[r.status][0]}>{SUPPORT_STAMP[r.status][1]}</span>
                  {r.status === 'moi' && <button type="button" className="primary" disabled={!!busy} onClick={() => moveSupport(r, 'accept')}>Đã nhận</button>}
                  {r.status === 'da-nhan' && <button type="button" className="primary" disabled={!!busy} onClick={() => moveSupport(r, 'done')}>Xong</button>}
                </article>
              ))}
            </>
          )}

          {tab === 'documents' && <Documents staff canRevoke={roles.includes('lanh-dao')} />}
        </>
      )}
    </section>
  )
}
