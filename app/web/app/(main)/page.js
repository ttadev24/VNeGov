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
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { MapPin } from '@phosphor-icons/react'
import Apps from '../../components/portal/Apps.js'
import SystemStatus from '../../components/portal/SystemStatus.js'
import { publicApi } from '../../lib/api.js'
import { MAX_QUESTION, askHref } from '../../lib/askParam.js'
import { todayVN } from '../../lib/asOf.js'
import { useViewDay } from '../../lib/useViewDay.js'
import { catalogPackages, heroProcedures, heroWardLine } from '../../lib/portal.js'

// Each read settles to its value or null: one failed source hides its own lines and figures, never the page.
const settle = (promise) => promise.then((v) => v, () => null)
const readCatalog = () => fetch('/packages/catalog.jsonld').then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))

// The hero's ask box (S5, D37): the question goes to Hỏi đáp, which asks it once.
function HeroAsk() {
  const router = useRouter()
  const [question, setQuestion] = useState('')
  const send = (e) => {
    e.preventDefault()
    const text = question.trim()
    if (text) router.push(askHref(text))
  }
  return (
    <form className="portal-ask" role="search" onSubmit={send}>
      <label htmlFor="portal-q" className="visually-hidden">Câu hỏi về thủ tục</label>
      <input id="portal-q" value={question} maxLength={MAX_QUESTION} autoComplete="off" placeholder="Bạn cần làm thủ tục gì?" onChange={(e) => setQuestion(e.target.value)} />
      <button type="submit" className="btn btn-primary btn-lg">Hỏi</button>
    </form>
  )
}

// The right of the hero (S6): the procedures a resident can file here, read from /public/services.
function HeroProcedures({ services, place }) {
  const list = heroProcedures(services)
  return (
    <section className="portal-procs" aria-labelledby="h-procs">
      <h2 id="h-procs">Thủ tục nộp được {place ? `ở ${place}` : 'ở đây'}</h2>
      {list === null ? <p className="portal-procs-note">Chưa đọc được danh sách thủ tục.</p>
        : list.total === 0 ? <p className="portal-procs-note">Chưa có thủ tục nào được cài.</p>
        : (
          <>
            <ul>
              {list.rows.map((r) => (
                <li key={r.code ?? r.name}>
                  <div className="portal-proc-text"><b>{r.name}</b><span>{r.facts}</span></div>
                  <div className="portal-proc-act">
                    <Link href={askHref(r.question)}>Hỏi giấy tờ</Link>
                    <Link className="btn btn-sm" href="/thu-tuc">Nộp hồ sơ</Link>
                  </div>
                </li>
              ))}
            </ul>
            <Link className="portal-procs-all" href="/thu-tuc">Xem {list.total} thủ tục</Link>
          </>
        )}
    </section>
  )
}

export default function PortalPage() {
  const day = useViewDay() ?? todayVN()
  const [data, setData] = useState(null) // { instance, services, areas, catalog } once every read settled
  useEffect(() => {
    Promise.all([settle(publicApi('/instance')), settle(publicApi('/services')), settle(publicApi('/areas')), settle(readCatalog())])
      .then(([instance, services, areas, catalog]) => setData({ instance, services, areas, catalog }))
  }, [])

  const packages = useMemo(() => (data?.catalog ? catalogPackages(data.catalog) : null), [data])
  const place = data?.instance?.place
  return (
    <div className="portal">
      <section className="portal-hero" aria-labelledby="h-portal">
        <div className="portal-copy">
          {place && <p className="portal-place"><MapPin aria-hidden="true" />{place}</p>}
          <h1 id="h-portal">
            <span>Sở ký một lần.</span>
            <span>{heroWardLine(data?.areas)}</span>
            <span>cùng áp dụng.</span>
          </h1>
          <p className="portal-lede">Mỗi thủ tục là một gói có chữ ký số. Xã, phường cài về là người dân nộp được ngay.</p>
          <HeroAsk />
        </div>
        {data ? <HeroProcedures services={data.services} place={place} /> : <div className="portal-procs" aria-busy="true" aria-label="Đang đọc danh sách thủ tục" />}
      </section>
      {data && <Apps services={data.services} packages={packages} day={day} />}
      <SystemStatus place={place ?? null} />
    </div>
  )
}
