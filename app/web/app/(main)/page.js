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
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowRight, ArrowSquareOut, Baby, Bank, BookOpen, ChatCircleText, ClipboardText, FileText, Heart, IdentificationCard, Info,
  CheckCircle, MagnifyingGlass, MapPin, Scales, ShieldCheck, SquaresFour, Sparkle, Stack, UsersThree, WarningCircle,
} from '@phosphor-icons/react'
import { publicApi } from '../../lib/api.js'
import { MAX_QUESTION, NO_ID_NUMBERS, askHref } from '../../lib/askParam.js'
import { serviceTail } from '../../lib/serviceRow.js'
import { papersOf } from '../../lib/paperProcedures.js'
import ProcedureIcon from '../../components/ui/ProcedureIcon.js'
import Skeleton from '../../components/ui/Skeleton.js'
import MicButton from '../../components/MicButton.js'
import ErrorBlock from '../../components/ui/ErrorBlock.js'
import EmptyBlock from '../../components/ui/EmptyBlock.js'

// The procedure whose prepared sheet the home page previews: its data is the real record, nothing is created.
const PREVIEW_CODE = '1.000894'
// The quick suggestions of the premium mockup: a short label on the pill, the full question it asks.
const EXAMPLES = [
  { Icon: Baby, label: 'Đăng ký khai sinh', ask: 'Đăng ký khai sinh cần giấy gì?' },
  { Icon: Heart, label: 'Đăng ký kết hôn', ask: 'Đăng ký kết hôn cần giấy gì?' },
  { Icon: MapPin, label: 'Tra cứu phường cũ', ask: 'Phường cũ nay là phường nào?' },
]
const STEPS = [
  { Icon: ChatCircleText, title: 'Hỏi thủ tục', text: 'Hỏi bằng lời của bạn, gõ hoặc nói. Chỗ nào còn thiếu, trợ lý hỏi lại, không đoán.' },
  { Icon: BookOpen, title: 'Xem căn cứ', text: 'Xem giấy tờ cần mang, lệ phí và điều luật làm căn cứ, kèm nguyên văn.' },
  { Icon: ClipboardText, title: 'Chuẩn bị hồ sơ', text: 'Phiếu liệt kê giấy tờ cần chuẩn bị trước khi nộp trên Cổng Dịch vụ công.' },
]
const TRUST = [
  { Icon: Scales, tone: 'warn', title: 'Căn cứ pháp luật', text: 'Mỗi con số được đối chiếu với văn bản luật trước khi hiện ra cho bạn.' },
  { Icon: UsersThree, tone: 'accent', title: 'Hỏi cán bộ khi cần', text: 'Câu chưa có căn cứ được chuyển cho chuyên viên Sở Tư pháp trả lời.' },
  { Icon: ShieldCheck, tone: 'ok', title: 'Không lưu ảnh giấy tờ', text: 'Ảnh bạn chụp chỉ được đọc trong phiên này. Không cần tài khoản.' },
]
const settle = (promise) => promise.then((v) => v, () => null)

// The three states a sheet marks a paper with, shown on a sample sheet of a real procedure (labelled "mẫu": the states are an example).
const SAMPLE_STATE = {
  ok: { Icon: CheckCircle, label: 'Đã có' },
  need: { Icon: WarningCircle, label: 'Cần chuẩn bị' },
  maybe: { Icon: Info, label: 'Tuỳ trường hợp' },
}

function sampleRows(service) {
  const papers = papersOf(service.documentsRequired)
  const id = papers.find((d) => d.docType === 'can-cuoc')
  const form = papers.find((d) => d.docType === 'to-khai')
  const rest = papers.filter((d) => d !== id && d !== form)
  return [
    id && { key: 'id', Icon: IdentificationCard, name: 'Căn cước', state: 'ok' },
    form && { key: 'form', Icon: FileText, name: form['x:shortName'] ?? form.name, state: 'need' },
    rest.length > 0 && { key: 'rest', Icon: Stack, name: 'Giấy tờ khác', state: 'maybe' },
  ].filter(Boolean)
}

// A sample of the sheet a procedure gets: its papers, each with a state as the citizen would mark it.
function Ticket({ service }) {
  return (
    <aside className="hero-panel ticket" aria-labelledby="h-ticket">
      <div className="ticket-head">
        <span className="tile" data-tone="pink" aria-hidden="true"><FileText /></span>
        <div>
          <p className="ticket-kicker">Phiếu chuẩn bị mẫu</p>
          <h2 id="h-ticket">{service.name}</h2>
        </div>
      </div>
      <ul className="ticket-docs">
        {sampleRows(service).map(({ key, Icon, name, state }, i) => {
          const s = SAMPLE_STATE[state]
          return (
            <li key={key} style={{ '--i': i }}>
              <Icon aria-hidden="true" />
              <span>{name}</span>
              <span className="ticket-state" data-need={state}><s.Icon aria-hidden="true" weight="bold" />{s.label}</span>
            </li>
          )
        })}
      </ul>
      <p className="ticket-note"><Info aria-hidden="true" />Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp.</p>
    </aside>
  )
}

// The question box of the home page, after the design team's mockup: one row (search icon, the box, the microphone, "Hỏi").
function HomeAsk({ value, onChange, onSubmit }) {
  const [note, setNote] = useState('')
  return (
    <div className="home-ask-wrap">
      <form className="home-ask" onSubmit={(e) => { e.preventDefault(); if (value.trim()) onSubmit(value); else e.currentTarget.elements['home-q'].focus() }}>
        <label htmlFor="home-q" className="visually-hidden">Câu hỏi về thủ tục</label>
        <MagnifyingGlass className="home-ask-icon" aria-hidden="true" />
        <input id="home-q" value={value} maxLength={MAX_QUESTION} autoComplete="off" placeholder="Bạn muốn hỏi thủ tục gì?" aria-describedby="home-q-help"
          onChange={(e) => onChange(e.target.value)} />
        <MicButton onStatus={setNote} onText={(heard) => onChange(heard.slice(0, MAX_QUESTION))} />
        <button type="submit" className="btn btn-primary">Hỏi ngay<Sparkle className="home-ask-spark" aria-hidden="true" weight="fill" /></button>
      </form>
      <p id="home-q-help" className="home-ask-help" role={note ? 'status' : undefined}>{note || NO_ID_NUMBERS}</p>
    </div>
  )
}

function ProcCard({ service }) {
  return (
    <Link className="proc-card" href={`/thu-tuc?ma=${encodeURIComponent(service.code)}`}>
      <ProcedureIcon name={service.name} className="tile" />
      <span className="proc-card-text"><b>{service.name}</b><small>{serviceTail(service)}</small></span>
      <ArrowRight className="proc-arrow" aria-hidden="true" weight="bold" />
    </Link>
  )
}

export default function HomePage() {
  const router = useRouter()
  const [question, setQuestion] = useState('')
  const [data, setData] = useState({ status: 'loading' }) // loading | ready { services, place } | error
  const load = useCallback(() => {
    setData({ status: 'loading' })
    Promise.all([publicApi('/services'), settle(publicApi('/instance'))]).then(
      ([services, instance]) => setData({ status: 'ready', services, place: instance?.place ?? null }),
      () => setData({ status: 'error' }),
    )
  }, [])
  useEffect(load, [load])

  const go = (text) => { const t = text.trim(); if (t) router.push(askHref(t)) }
  const services = data.status === 'ready' ? data.services : []
  const preview = services.find((s) => s.code === PREVIEW_CODE)

  return (
    <div className="home wide-page">
      <section className="hero-band" aria-labelledby="h-home">
        <span className="hero-flag" aria-hidden="true" />
        <div className="page-in hero-in home-hero-in">
          <div className="hero-copy home-copy">
            {data.place && <p className="hero-pill"><MapPin aria-hidden="true" weight="bold" />Dành cho người dân {data.place}</p>}
            <h1 id="h-home"><span>Hỏi thủ tục.</span> <span>Chuẩn bị <em>đủ giấy tờ.</em></span></h1>
            <p className="hero-lede">Trợ lý giúp bạn tìm hiểu thủ tục hành chính, kiểm tra giấy tờ và chuẩn bị hồ sơ trước khi nộp.</p>
            <HomeAsk value={question} onChange={setQuestion} onSubmit={go} />
            <div className="home-examples">
              <span id="h-examples">Gợi ý nhanh:</span>
              <ul aria-labelledby="h-examples">
                {EXAMPLES.map(({ Icon, label, ask }) => <li key={label}><button type="button" title={ask} onClick={() => go(ask)}><Icon aria-hidden="true" />{label}</button></li>)}
              </ul>
            </div>
          </div>
          {data.status === 'loading' && <div className="hero-panel" aria-busy="true" aria-label="Đang đọc phiếu xem trước"><div className="skeleton" style={{ '--sk-w': '60%' }} /><div className="skeleton" style={{ '--sk-h': '160px' }} /><div className="skeleton" style={{ '--sk-w': '80%' }} /></div>}
          {preview && <Ticket key={preview.code} service={preview} />}
        </div>
      </section>

      <div className="page-in page-body">
        <section className="page-sec home-procs" aria-labelledby="h-procs">
          <div className="sec-head">
            <h2 id="h-procs" className="sec-title">Thủ tục hành chính</h2>
            <Link className="sec-more" href="/thu-tuc"><SquaresFour aria-hidden="true" />Xem tất cả thủ tục<ArrowRight aria-hidden="true" weight="bold" /></Link>
          </div>
          {data.status === 'loading' && <div className="proc-grid" aria-busy="true" aria-label="Đang đọc danh sách thủ tục"><Skeleton lines={4} height={112} /></div>}
          {data.status === 'error' && (
            <ErrorBlock message="Chưa đọc được danh sách thủ tục." kept="Bạn vẫn hỏi được ở ô phía trên." onRetry={load} />
          )}
          {data.status === 'ready' && services.length === 0 && (
            <EmptyBlock text="Chưa có thủ tục nào được công bố. Bạn vẫn có thể hỏi đáp." action={{ href: '/hoi-dap', label: 'Hỏi đáp' }} />
          )}
          {services.length > 0 && (
            <ul className="proc-grid">
              {services.slice(0, 3).map((s) => <li key={s.code}><ProcCard service={s} /></li>)}
              <li>
                <Link className="proc-card" href="/thu-tuc">
                  <span className="tile" data-tone="green" aria-hidden="true"><MagnifyingGlass /></span>
                  <span className="proc-card-text"><b>Tra cứu thủ tục</b><small>Xem cả {services.length} thủ tục đang hỗ trợ.</small></span>
                  <ArrowRight className="proc-arrow" aria-hidden="true" weight="bold" />
                </Link>
              </li>
            </ul>
          )}
        </section>

        <section className="page-sec" aria-labelledby="h-steps">
          <h2 id="h-steps" className="sec-title">Cách dùng</h2>
          <ol className="how-steps">
            {STEPS.map(({ Icon, title, text }, i) => (
              <li key={title}>
                <span className="step-num" aria-hidden="true">{i + 1}</span>
                <Icon className="step-icon" aria-hidden="true" />
                <div><h3>{title}</h3><p>{text}</p></div>
              </li>
            ))}
          </ol>
        </section>

        <div className="home-bottom">
          <section className="home-trust" aria-labelledby="h-trust">
            <h2 id="h-trust" className="sec-title">Vì sao tin được</h2>
            <ul className="trust-cols">
              {TRUST.map(({ Icon, tone, title, text }) => (
                <li key={title}>
                  <Icon data-tone={tone} aria-hidden="true" />
                  <div><h3>{title}</h3><p>{text}</p></div>
                </li>
              ))}
            </ul>
          </section>
          <section className="home-staff" aria-labelledby="h-staff">
            <span className="tile" data-tone="pink" aria-hidden="true"><Bank /></span>
            <div>
              <h2 id="h-staff">Dành cho cán bộ Sở Tư pháp</h2>
              <p>Hàng việc · Soạn và duyệt · Xưởng thủ tục</p>
              <Link className="btn btn-line" href="/so/hang-viec"><ArrowSquareOut aria-hidden="true" />Vào khu vực cán bộ<ArrowRight aria-hidden="true" /></Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
