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
import Link from 'next/link'
import { kc, api, publicApi, login } from '../../../lib/api.js'
import { fmtDate, dateInputValue, domainOf } from '../../../lib/helpers.js'
import { useBusy } from '../../../lib/useBusy.js'
import Fields from '../../../components/Fields.js'
import Documents from '../../../components/Documents.js'
import { isGuest } from '../../../lib/guest.js'
import { STATUS_LABEL as STATUS } from '../../../lib/mineSteps.js'
import { useElderlyMode } from '../../../components/ElderlyContext.js'
import MineFlow from '../../../components/elderly/MineFlow.js'
import StepPath from '../../../components/StepPath.js'

const CLOSED = ['da-duyet', 'tu-choi']
const ASKED_BACK = ['can-bo-sung', 'tu-choi']

export default function MyRequestsPage() {
  const elderly = useElderlyMode()
  const [requests, setRequests] = useState([])
  const [supplements, setSupplements] = useState(new Map()) // processInstanceId -> task id
  const [wardNames, setWardNames] = useState(new Map())
  const [task, setTask] = useState(null)
  const [fileFields, setFileFields] = useState([])
  const [values, setValues] = useState({})
  const [shown, setShown] = useState(new Set()) // the cases whose progress path is open
  const { busy, error, run } = useBusy()

  const load = () => run('Đang tải…', async () => {
    const [list, tasks, areas] = await Promise.all([api('/requests'), api('/tasks'), publicApi('/areas')])
    setRequests(list)
    setSupplements(new Map(tasks.filter((t) => t.taskDefinitionKey === 'supplement').map((t) => [t.processInstanceId, t.id])))
    setWardNames(new Map(areas.map((a) => [a.code, a.name])))
  })

  const openSupplement = (taskId) => run('Đang mở…', async () => {
    const [opened, services] = await Promise.all([api(`/tasks/${taskId}`), api('/services')])
    // shortcut: the file fields come from the whole service list; ask for one service when the catalogue grows.
    setFileFields(services.find((s) => s.code === opened.serviceCode)?.fileFields ?? [])
    setValues(Object.fromEntries(opened.form.filter((f) => f.writable).map((f) => [f.id, f.type === 'date' ? dateInputValue(f.value) : f.value ?? ''])))
    setTask(opened)
  })

  const sendSupplement = (e) => {
    e?.preventDefault()
    return run('Đang gửi…', async () => {
      await api(`/tasks/${task.id}`, { method: 'POST', body: { values } })
      setTask(null)
      await load()
    })
  }

  const guest = kc.authenticated && isGuest(kc.tokenParsed?.preferred_username)
  useEffect(() => { if (kc.authenticated) load() }, [])

  if (elderly) {
    return (
      <MineFlow m={{ authenticated: kc.authenticated, signIn: () => login(), requests, supplements, wardNames, task, setTask, fileFields, values, setValues, busy, error,
        openSupplement, sendSupplement, guest }} />
    )
  }

  return (
    <section aria-labelledby="h-mine">
      <h2 id="h-mine">Hồ sơ của tôi</h2>

      {!kc.authenticated ? (
        <p>Đăng nhập để xem hồ sơ và giấy tờ của bạn. <button type="button" className="link" onClick={() => login()}>Đăng nhập</button> hoặc <Link href="/thu-tuc">dùng thử ở trang Thủ tục</Link>.</p>
      ) : (
        <>
          {guest && <p className="lead">Phiên khách, hồ sơ tự xóa sau 24 giờ.</p>}
          {error && <p className="error" role="alert">{error}</p>}
          {busy && <p className="status" role="status">{busy}</p>}

          {task ? (
            <form className="sheet" onSubmit={sendSupplement}>
              <h3>Bổ sung: {task.process}</h3>
              {task.lastComment && <p className="ai-card" data-verdict="can-luu-y"><span className="kicker">Cán bộ yêu cầu</span><br />{task.lastComment}</p>}
              <div className="grid"><Fields values={values} setValues={setValues} fields={task.form} fileFields={fileFields} /></div>
              <div className="actions">
                <button type="button" className="link" onClick={() => setTask(null)}>Quay lại</button>
                <button type="submit" className="primary" disabled={!!busy}>Gửi bổ sung</button>
              </div>
            </form>
          ) : (
            <>
              {!requests.length && !busy && <p>Bạn chưa nộp hồ sơ nào. <Link href="/thu-tuc">Xem các thủ tục</Link></p>}
              {requests.map((r) => (
                <article key={r.id} className={`row${CLOSED.includes(r.status) ? ' done' : ''}`} data-domain={domainOf(r.service_code, r.title)}>
                  <div>
                    <p className="doc-meta">Nộp ngày {fmtDate(r.created_at)} · {wardNames.get(r.ward_code) ?? r.ward_code}</p>
                    <h3>{r.title}</h3>
                    {r.comment && ASKED_BACK.includes(r.status) && <p className={`comment${r.status === 'tu-choi' ? ' warn' : ''}`}>Ý kiến của cán bộ: {r.comment}</p>}
                    {r.progress && (
                      <>
                        <button type="button" className="link" aria-expanded={shown.has(r.id)} aria-controls={`tien-do-${r.id}`}
                          onClick={() => setShown((cur) => { const next = new Set(cur); next.has(r.id) ? next.delete(r.id) : next.add(r.id); return next })}>
                          {shown.has(r.id) ? 'Ẩn tiến độ' : 'Xem tiến độ'}
                        </button>
                        <div id={`tien-do-${r.id}`} hidden={!shown.has(r.id)}><StepPath progress={r.progress} /></div>
                      </>
                    )}
                    {r.status === 'can-bo-sung' && supplements.get(r.process_instance_id) && (
                      <button type="button" className="link" disabled={!!busy} onClick={() => openSupplement(supplements.get(r.process_instance_id))}>Bổ sung hồ sơ</button>
                    )}
                  </div>
                  {guest && <span className="stamp" data-status="Dữ liệu thử">DỮ LIỆU THỬ</span>}
                  <span className="stamp" data-status={STATUS[r.status]}>{STATUS[r.status] ?? r.status}</span>
                </article>
              ))}

              <h2 className="after">Giấy tờ đã cấp</h2>
              <Documents trial={guest} />
            </>
          )}
        </>
      )}
    </section>
  )
}
