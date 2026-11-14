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
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, MapPin } from '@phosphor-icons/react'
import { publicApi } from '../../lib/api.js'
import { NO_ID_NUMBERS, askHref } from '../../lib/askParam.js'
import { listOf } from '../../lib/portal.js'
import { fee, days, serviceTail } from '../../lib/serviceRow.js'
import { papersOf } from '../../lib/paperProcedures.js'
import Composer from '../../components/ask/Composer.js'

// The procedure whose prepared sheet the home page previews: its data is the real record, nothing is created.
const PREVIEW_CODE = '1.004873'
const EXAMPLES = ['Phường cũ của tôi nay là phường nào?', 'Khai sinh cho con cần gì?', 'Chứng thực bản sao ở đâu?']
const settle = (promise) => promise.then((v) => v, () => null)

// What the sheet of a procedure will list, from the public summary of that procedure.
function Ticket({ service }) {
  const papers = papersOf(service.documentsRequired)
  const required = papers.filter((d) => d.required !== false)
  const time = days(service.processingTime)
  return (
    <aside className="ticket" aria-label="Phiếu chuẩn bị xem trước">
      <p className="ticket-kicker">Phiếu chuẩn bị xem trước</p>
      <h2>{service.name}</h2>
      <p className="ticket-count"><span className="chip" data-tone="ok">{required.length} giấy tờ bắt buộc</span></p>
      <ul className="ticket-docs">
        {papers.slice(0, 4).map((d) => (
          <li key={d.key ?? d.name}>
            <span className="blk-dot" aria-hidden="true" data-need={d.required !== false ? 'yes' : 'maybe'}>{d.required !== false && <Check weight="bold" />}</span>
            <span>{d.name}</span>
          </li>
        ))}
      </ul>
      <dl className="ticket-facts">
        <div><dt>Lệ phí</dt><dd>{fee(service)}</dd></div>
        {time && <div><dt>Thời hạn</dt><dd>{time} ngày làm việc</dd></div>}
      </dl>
      <p className="ticket-note">Phiếu của bạn được lập ở bước Lập phiếu chuẩn bị, theo hoàn cảnh bạn chọn.</p>
    </aside>
  )
}

export default function HomePage() {
  const router = useRouter()
  const [question, setQuestion] = useState('')
  const [data, setData] = useState({ status: 'loading' }) // loading | ready { services, place, wards } | error
  const load = useCallback(() => {
    setData({ status: 'loading' })
    Promise.all([publicApi('/services'), settle(publicApi('/instance')), settle(publicApi('/areas'))]).then(
      ([services, instance, areas]) => setData({ status: 'ready', services, place: instance?.place ?? null, wards: listOf(areas).length }),
      () => setData({ status: 'error' }),
    )
  }, [])
  useEffect(load, [load])

  const go = (text) => { const t = text.trim(); if (t) router.push(askHref(t)) }
  const services = data.status === 'ready' ? data.services : []
  const preview = services.find((s) => s.code === PREVIEW_CODE)

  return (
    <div className="home">
      <section className="home-hero" aria-labelledby="h-home">
        <div className="home-copy">
          {data.place && <p className="chip home-place"><MapPin aria-hidden="true" />{data.place}{data.wards > 0 ? `: ${data.wards} xã, phường` : ''}</p>}
          <h1 id="h-home">Hỏi thủ tục. Chuẩn bị đủ giấy tờ <em>trước khi nộp.</em></h1>
          <p className="home-lede">Trả lời kèm điều luật, đọc giấy tờ bạn chụp và lập phiếu chuẩn bị. Không cần tài khoản.</p>
          <Composer id="home-q" label="Câu hỏi về thủ tục" large value={question} onChange={setQuestion} onSubmit={go} placeholder="Tôi ở phường Bến Nghé cũ, cần giấy xác nhận độc thân để kết hôn…" help={NO_ID_NUMBERS} />
          <ul className="home-examples" aria-label="Câu hỏi gợi ý">
            {EXAMPLES.map((e) => <li key={e}><button type="button" className="chip ask-example" onClick={() => go(e)}>{e}</button></li>)}
          </ul>
        </div>
        {data.status === 'loading' && <div className="ticket" aria-busy="true" aria-label="Đang đọc phiếu xem trước"><div className="skeleton" style={{ '--sk-w': '40%' }} /><div className="skeleton" style={{ '--sk-w': '80%' }} /><div className="skeleton" style={{ '--sk-h': '120px' }} /></div>}
        {preview && <Ticket service={preview} />}
      </section>

      <section className="home-procs" aria-labelledby="h-procs">
        <h2 id="h-procs">Thủ tục hỗ trợ</h2>
        {data.status === 'loading' && <div className="proc-strip" aria-busy="true" aria-label="Đang đọc danh sách thủ tục">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ '--sk-h': '88px' }} />)}</div>}
        {data.status === 'error' && (
          <div className="notice-card" data-tone="error" role="alert">
            <p className="notice-title">Chưa đọc được danh sách thủ tục</p>
            <p>Bạn vẫn hỏi được ở ô phía trên.</p>
            <div className="blk-actions"><button type="button" className="btn btn-primary" onClick={load}>Thử lại</button></div>
          </div>
        )}
        {data.status === 'ready' && services.length === 0 && (
          <div className="ask-empty">
            <p>Chưa có thủ tục nào được công bố. Bạn vẫn có thể hỏi đáp.</p>
            <Link className="btn btn-primary" href="/hoi-dap">Hỏi đáp</Link>
          </div>
        )}
        {services.length > 0 && (
          <ul className="proc-strip">
            {services.slice(0, 4).map((s) => (
              <li key={s.code}>
                <Link className="card proc-card" href={`/thu-tuc?ma=${encodeURIComponent(s.code)}`} data-lead={s.code === PREVIEW_CODE ? '' : undefined}>
                  <b>{s.name}</b>
                  <small>{serviceTail(s)}</small>
                  <span className="proc-code">{s.code}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {services.length > 4 && <p><Link href="/thu-tuc">Xem cả {services.length} thủ tục</Link></p>}
      </section>
    </div>
  )
}
