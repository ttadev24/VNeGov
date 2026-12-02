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
import '../../../screens/dashboard.css'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { Check, ShieldCheck, X } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import BarList from '../../../../components/so/BarList.js'
import Kpi from '../../../../components/so/Kpi.js'
import LawChangeCard from '../../../../components/so/LawChangeCard.js'
import LineChart from '../../../../components/so/LineChart.js'
import { staffMe } from '../../../../lib/staffMe.js'
import Skeleton from '../../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import EmptyBlock from '../../../../components/ui/EmptyBlock.js'

const WINDOWS = [7, 30]
const num = (n) => (n ?? 0).toLocaleString('vi-VN')
const pct = (rate) => (rate === null || rate === undefined ? null : `${Math.round(rate * 100)}%`)
// The Xưởng opens a procedure by its code: it is where the Department edits the procedure and its rules.
const workshopHref = (code) => `/thiet-ke?ma=${encodeURIComponent(code)}`

/** The placeholder in the shape of the page: four KPI cards, the law-change row, then the half-width cards. */
function DashSkeleton() {
  return (
    <div className="so-grid" aria-busy="true" aria-label="Đang tải số liệu">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="card so-kpi"><Skeleton lines={1} height={16} /><Skeleton lines={1} height={40} /><Skeleton lines={1} height={16} /></div>
      ))}
      <div className="card so-full"><Skeleton lines={1} height={24} /><Skeleton lines={1} height={64} /></div>
      {[0, 1].map((i) => <div key={i} className="card so-wide"><Skeleton lines={1} height={24} /><Skeleton lines={1} height={200} /></div>)}
    </div>
  )
}

export default function DieuHanhPage() {
  const [days, setDays] = useState(7)
  const [stats, setStats] = useState(null)
  const [changes, setChanges] = useState(null)
  const [error, setError] = useState(false)
  const [ledger, setLedger] = useState({ state: 'idle' })

  const load = useCallback(async (window) => {
    setError(false)
    try {
      const [s, c] = await Promise.all([api(`/dashboard?days=${window}`), api('/dashboard/law-changes')])
      setStats(s)
      setChanges(c)
    } catch {
      setError(true)
    }
  }, [])
  useEffect(() => { load(days) }, [days, load])

  async function verify() {
    setLedger({ state: 'busy' })
    try {
      setLedger({ state: 'done', result: await api('/ledger/verify', { method: 'POST' }) })
    } catch {
      setLedger({ state: 'error' })
    }
  }

  const head = (
    <header className="so-dash-head">
      <div>
        <h1>Bảng điều hành</h1>
        <p className="doc-meta">Số lượt dùng không chứa nội dung câu hỏi hay giấy tờ.</p>
      </div>
      <div role="group" aria-label="Khoảng thời gian" className="so-window">
        {WINDOWS.map((w) => <button key={w} type="button" aria-pressed={days === w} onClick={() => setDays(w)}>{days === w && <Check aria-hidden="true" />}{w} ngày</button>)}
      </div>
    </header>
  )

  if (error) {
    return (
      <div className="so-dash">{head}
        <ErrorBlock message="Không tải được số liệu của bảng điều hành." kept="Số liệu vẫn được ghi đủ, chỉ chưa hiện được." onRetry={() => load(days)} />
      </div>
    )
  }
  if (!stats || !changes) return <div className="so-dash">{head}<DashSkeleton /></div>

  const out = stats.outcomes
  const byDay = stats.by_day
  // Each KPI links only to a list that holds what it counts: the open questions are the whole of Hàng việc. The asked,
  // forwarded and checklist counts have no Department list, so they are plain numbers.
  return (
    <div className="so-dash">
      {head}

      <div className="so-grid">
        <Kpi label={`Câu hỏi ${days} ngày`} value={num(stats.asked)} note={pct(out['tra-loi-ngay'].rate) ? `trả lời ngay ${pct(out['tra-loi-ngay'].rate)}` : 'chưa có câu hỏi'} tone="ok" />
        {/* A forwarded question may already have had an answer the citizen still took to the Sở: a count, no share of the questions. */}
        <Kpi label="Chuyển cán bộ" value={num(out['gui-can-bo'].count)} note="gồm cả câu đã có trả lời mà người dân vẫn hỏi Sở" />
        <Kpi label="Đang chờ Sở" value={num(stats.pending.count)} href="/so/hang-viec" note={`${num(stats.pending.overdue)} quá hạn`} tone={stats.pending.overdue ? 'bad' : undefined} />
        <Kpi label="Phiếu chuẩn bị đã lập" value={num(stats.checklists.count)} note={pct(stats.checklists.rate) ? `có dùng ảnh: ${pct(stats.checklists.rate)} (ước lượng, ghép theo thủ tục trong vòng 1 giờ)` : undefined} />

        {/* What the leader acts on first: the nearest law change and what it touches, right under the figures. */}
        {changes.map((c) => <div className="so-full" key={`${c.fromLaw}-${c.toLaw}`}><LawChangeCard change={c} /></div>)}

        <section className="card so-wide" aria-labelledby="h-day">
          <h2 id="h-day">Câu hỏi mỗi ngày</h2>
          {stats.asked > 0 ? (
            <LineChart
              title="Câu hỏi mỗi ngày"
              days={byDay.map((d) => d.day)}
              series={[{ name: 'Tổng câu hỏi', values: byDay.map((d) => d.asked) }, { name: 'Chuyển cán bộ', values: byDay.map((d) => d.forwarded), dashed: true }]}
            />
          ) : days === 7 ? (
            <EmptyBlock text="Chưa có câu hỏi nào trong 7 ngày qua. Xem khoảng dài hơn." action={{ label: 'Xem 30 ngày', onClick: () => setDays(30) }} />
          ) : (
            <EmptyBlock text="Chưa có câu hỏi nào trong 30 ngày qua. Số liệu hiện ở đây khi người dân hỏi trợ lý." action={{ label: 'Tải lại', onClick: () => load(days) }} />
          )}
        </section>

        <section className="card so-wide" aria-labelledby="h-top">
          <h2 id="h-top">Hỏi nhiều nhất theo thủ tục</h2>
          <BarList empty="Chưa có câu hỏi gắn với thủ tục nào." rows={stats.top_services.map((s) => ({ key: s.code, label: s.name ?? s.code, value: s.count, href: workshopHref(s.code) }))} />
        </section>

        {/* Hàng việc has no filter by ward, so the names are not links. */}
        <section className="card so-wide" aria-labelledby="h-ward">
          <h2 id="h-ward">Hỏi nhiều nhất theo phường, xã</h2>
          <BarList empty="Chưa có câu hỏi gắn với phường, xã nào." rows={stats.top_wards.map((w) => ({ key: w.code, label: w.name ?? w.code, value: w.count }))} />
        </section>

        {changes.length === 0 && <section className="card so-wide" aria-labelledby="h-law"><h2 id="h-law">Luật thay đổi</h2><p className="so-empty">Chưa có luật nào sắp thay luật đang dùng.</p></section>}

        <section className="card" aria-labelledby="h-cov">
          <h2 id="h-cov">Thủ tục thiếu quy tắc</h2>
          <p className="so-big" data-tone={stats.coverage.missing.length ? 'warn' : 'ok'}>{stats.coverage.missing.length} / {stats.coverage.services}</p>
          {stats.coverage.missing.length > 0 && (
            <ul className="so-missing">{stats.coverage.missing.map((s) => <li key={s.code}><Link href={workshopHref(s.code)}>{s.name}</Link></li>)}</ul>
          )}
        </section>

        <section className="card" aria-labelledby="h-led">
          <h2 id="h-led">Sổ duyệt</h2>
          {/* The server lets only the leader verify the ledger (routes/dashboard.js), so nobody else gets a button that always fails. */}
          {staffMe().isLd
            ? <button type="button" className="btn" onClick={verify} disabled={ledger.state === 'busy'}><ShieldCheck aria-hidden="true" /> {ledger.state === 'busy' ? 'Đang đối soát…' : 'Đối soát'}</button>
            : <p className="doc-meta">Lãnh đạo Sở đối soát sổ.</p>}
          <div role="status" aria-live="polite">
            {ledger.state === 'done' && (ledger.result.ok
              ? <p className="chip" data-tone="ok"><Check aria-hidden="true" />Chuỗi nguyên vẹn, {num(ledger.result.events)} bản ghi</p>
              : <p className="chip" data-tone="bad"><X aria-hidden="true" />Chuỗi bị đứt tại bản ghi số {ledger.result.first_broken_seq}</p>)}
          </div>
          {ledger.state === 'error' && <ErrorBlock message="Không đối soát được sổ duyệt." kept="Sổ duyệt không bị thay đổi." onRetry={verify} />}
        </section>
      </div>
    </div>
  )
}
