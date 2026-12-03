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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alarm, ArrowDown, ArrowRight, ArrowsClockwise, ArrowUp, BellRinging, CalendarBlank, ChartLineUp, ChartPieSlice, ChatCircleDots, ChatCircleText, Check, CheckCircle, Clock, Eye, FileText, HourglassMedium, Lightning, ListNumbers, MapTrifold, PencilSimpleLine, PuzzlePiece, Scales, ShieldCheck, Star, Tray, TrendUp, WarningCircle, X } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { change, lastTwoDays, pointChange } from '../../../../lib/dashboard.js'
import { dueGroups } from '../../../../lib/deadlineDesk.js'
import { startPolling } from '../../../../lib/polling.js'
import { lanesOf, rowNote, STATUS_FILTER } from '../../../../lib/queue.js'
import { attention, receivedAt } from '../../../../lib/queueList.js'
import { useNow } from '../../../../lib/useNow.js'
import BarList from '../../../../components/so/BarList.js'
import Donut from '../../../../components/so/Donut.js'
import DueChip from '../../../../components/so/DueChip.js'
import Kpi from '../../../../components/so/Kpi.js'
import LawChangeCard from '../../../../components/so/LawChangeCard.js'
import LineChart from '../../../../components/so/LineChart.js'
import SoPageHead from '../../../../components/so/SoPageHead.js'
import { staffMe } from '../../../../lib/staffMe.js'
import Skeleton from '../../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import EmptyBlock from '../../../../components/ui/EmptyBlock.js'

const WINDOWS = [7, 30]
const RECENT = 6
// The board reads its numbers again every minute while it is open, so a wall screen stays current.
const REFRESH_MS = 60_000
const num = (n) => (n ?? 0).toLocaleString('vi-VN')
const pct = (rate) => (rate === null || rate === undefined ? null : `${Math.round(rate * 100)}%`)
const pct1 = (rate) => `${(Math.round(rate * 1000) / 10).toLocaleString('vi-VN')}%`
const day = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')
const CLOCK = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
// The Xưởng opens a procedure by its code: it is where the Department edits the procedure and its rules.
const workshopHref = (code) => `/thiet-ke?ma=${encodeURIComponent(code)}`
const ATTENTION_ICON = { 'qua-han': WarningCircle, 'hom-nay': Alarm, 'da-tra-loi': ChatCircleDots, 'het-han-cho': HourglassMedium, 'cua-ban': PencilSimpleLine }
const DIR_ICON = { up: ArrowUp, down: ArrowDown }

/** The placeholder in the shape of the page: the five figures, then the three cards of the first row. */
function DashSkeleton() {
  return (
    <div className="so-dash-body" aria-busy="true" aria-label="Đang tải số liệu">
      <div className="so-kpis so-kpis-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} lines={1} height={96} />)}</div>
      <div className="so-dash-row">{[0, 1, 2].map((i) => <div key={i} className="so-panel so-card"><Skeleton lines={1} height={24} /><Skeleton lines={1} height={220} /></div>)}</div>
    </div>
  )
}

// One card of the board: a panel with its icon, its title (h2) and, at its right, a link to the page that holds it all.
function Card({ id, Icon, title, sub, more, className = '', children }) {
  return (
    <section className={`so-panel so-card ${className}`} aria-labelledby={id}>
      <header className="so-card-head">
        <h2 id={id}><Icon aria-hidden="true" />{title}</h2>
        {more && <Link className="so-card-link" href={more.href}>{more.label}<ArrowRight aria-hidden="true" /></Link>}
      </header>
      {sub && <p className="so-card-sub">{sub}</p>}
      {children}
    </section>
  )
}

// The newest open questions, newest first: the code and when it came, the question and its procedure, where it stands and its
// clock, and a way to open it. Four columns, so the table fits the card beside the daily chart.
function Recent({ rows, now }) {
  if (!rows.length) return <p className="so-empty">Hàng việc đang trống.</p>
  // A server that does not yet name the procedure of a row sends no `service` at all: the column then stays out.
  const named = rows.some((row) => 'service' in row)
  return (
    <div className="so-recent-wrap">
      <table className="so-recent" aria-label="Câu hỏi mới nhất">
        <thead><tr><th scope="col">Mã</th><th scope="col">Câu hỏi</th><th scope="col">Trạng thái và hạn</th><th scope="col"><span className="visually-hidden">Mở</span></th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="so-recent-code">{row.code}<small>{receivedAt(row.createdAt)}</small></td>
              <td className="so-recent-q">
                <span>{row.question}</span>
                {named && (row.service
                  ? <small className="so-recent-svc" title={row.service.name ?? row.service.code}>{row.service.name ?? row.service.code}</small>
                  : <small className="so-recent-none">Chưa rõ thủ tục</small>)}
              </td>
              <td className="so-recent-state">
                <span className="chip" data-tone={row.status === 'moi' ? 'info' : row.status === 'cho-duyet' ? 'ok' : undefined}>{rowNote(row) || STATUS_FILTER[row.status]}</span>
                {row.status === 'cho-dan' ? <span className="chip" data-tone="muted">Tạm dừng</span> : <DueChip dueAt={row.dueAt} now={now} />}
              </td>
              <td><Link className="so-recent-open" href={`/so/hang-viec?id=${encodeURIComponent(row.id)}`} aria-label={`Mở câu ${row.code}`}><Eye aria-hidden="true" /></Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Today against yesterday, as the head of the daily card: the count, then how it moved, its arrow beside the words.
function Today({ byDay }) {
  const t = lastTwoDays(byDay, 'asked')
  const Arrow = t.change && DIR_ICON[t.change.dir]
  return (
    <div className="so-today">
      <p><b>{num(t.today)}</b><span>Câu hỏi hôm nay</span></p>
      {t.change && <p className="so-today-delta" data-dir={t.change.dir}>{Arrow && <Arrow aria-hidden="true" weight="bold" />}<b>{t.change.text}</b><small>so với hôm qua</small></p>}
    </div>
  )
}

/**
 * Screen 12, Bảng điều hành, after the design team's mockup (DESIGN.md section 5, Dashboard): the hero with the window, five
 * figures with how each moved against the window before, the Department's intake and answers by day, the open queue by lane and
 * the procedures asked most, then the newest open questions, the questions of each day and what needs attention, then the watch
 * of the Department (law changes, wards, procedures without rules, the approval ledger). Every number comes from the server: the
 * window's counts from /dashboard, the open queue from /questions, so each equals the list it opens. The board reads them again
 * every minute.
 */
export default function DieuHanhPage() {
  const [days, setDays] = useState(7)
  const [stats, setStats] = useState(null)
  const [changes, setChanges] = useState(null)
  // The open queue: null until read, false when it could not be read (the board then counts from /dashboard alone).
  const [queue, setQueue] = useState(null)
  const [error, setError] = useState(false)
  const [updated, setUpdated] = useState(null)
  const [busy, setBusy] = useState(false)
  // A read in the background failed: the board keeps the numbers it has and says from when they are.
  const [failed, setFailed] = useState(false)
  const [ledger, setLedger] = useState({ state: 'idle' })
  const shown = useRef(days)
  const now = useNow()
  const me = staffMe()

  // quiet: a read in the background, which keeps what is shown when it fails, rather than replacing the board with an error.
  const load = useCallback(async (window, quiet = false) => {
    if (!quiet) setError(false)
    const [s, c, q] = await Promise.allSettled([api(`/dashboard?days=${window}`), api('/dashboard/law-changes'), api('/questions')])
    // The window was changed while this read was out: its answer is for a window no longer shown.
    if (shown.current !== window) return
    if (s.status === 'rejected' || c.status === 'rejected') {
      if (quiet) setFailed(true)
      else setError(true)
      return
    }
    setError(false)
    setFailed(false)
    setStats(s.value)
    setChanges(c.value)
    setQueue((before) => (q.status === 'fulfilled' ? q.value : quiet && before ? before : false))
    setUpdated(new Date())
  }, [])
  useEffect(() => {
    shown.current = days
    load(days)
    // A hidden tab is not read: the next read comes within a minute of showing it again.
    return startPolling(() => (document.visibilityState === 'visible' ? load(days, true) : undefined), REFRESH_MS, { immediate: false })
  }, [days, load])

  async function reload() {
    setBusy(true)
    await load(days, true)
    setBusy(false)
  }

  async function verify() {
    setLedger({ state: 'busy' })
    try {
      setLedger({ state: 'done', result: await api('/ledger/verify', { method: 'POST' }) })
    } catch {
      setLedger({ state: 'error' })
    }
  }

  const rows = queue || []
  const lanes = useMemo(() => lanesOf(rows), [queue])
  const overdue = useMemo(() => dueGroups(rows, now).find((g) => g.key === 'qua-han').rows.length, [queue, now])
  const notes = useMemo(() => attention(rows, now, me.username), [queue, now, me.username])
  const recent = useMemo(() => [...rows].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, RECENT), [queue])

  const hero = (
    <SoPageHead id="h-dash" title="Bảng điều hành" lede="Theo dõi câu hỏi của người dân, tiến độ trả lời và luật sắp thay đổi.">
      <div role="group" aria-label="Khoảng thời gian" className="so-window">
        {WINDOWS.map((w) => <button key={w} type="button" aria-pressed={days === w} onClick={() => setDays(w)}>{days === w && <Check aria-hidden="true" />}{w} ngày</button>)}
      </div>
      {/* The first day of the window as the chart names it (a Vietnam day), not the instant the server counts from. */}
      {stats && <span className="so-live"><CalendarBlank aria-hidden="true" />Từ {day(stats.by_day[0]?.day)} · không chứa nội dung câu hỏi</span>}
      {updated && (
        <span className="so-live so-live-auto" data-tone={failed ? 'warn' : undefined}>
          <i className="so-pulse" aria-hidden="true" />{failed ? `Chưa tải lại được · số lúc ${CLOCK.format(updated)}` : `Tự cập nhật mỗi phút · lúc ${CLOCK.format(updated)}`}
          <button type="button" className="so-reload" onClick={reload} disabled={busy} aria-label="Tải lại số liệu"><ArrowsClockwise aria-hidden="true" /></button>
        </span>
      )}
    </SoPageHead>
  )

  if (error) {
    return (
      <div className="so-page so-dash so-page-wide">{hero}
        <ErrorBlock message="Không tải được số liệu của bảng điều hành." kept="Số liệu vẫn được ghi đủ, chỉ chưa hiện được." onRetry={() => load(days)} />
      </div>
    )
  }
  if (!stats || !changes) return <div className="so-page so-dash so-page-wide">{hero}<DashSkeleton /></div>

  // The window the numbers shown were read for: right after a switch, until the new read comes, the labels keep to the numbers.
  const shownDays = stats.days ?? days
  const out = stats.outcomes
  const byDay = stats.by_day
  // A server before migration 040 sends neither the answers nor the window before: those figures then give way to the older ones.
  const prev = stats.previous
  const answered = stats.answered
  const since = `${shownDays} ngày trước`
  // The open queue is read from /questions, which holds every open question; without it the server's count stands in.
  const open = queue ? rows.length : stats.pending.count
  const late = queue ? overdue : stats.pending.overdue
  const atLeader = lanes.find((l) => l.key === 'duyet')?.rows.length ?? 0
  const askedDelta = change(stats.asked, prev?.asked)
  const answeredDelta = answered && change(answered.count, prev?.answered)
  const onTimeDelta = answered && pointChange(answered.rate, prev?.on_time_rate)
  const flowSeries = [
    { name: 'Chuyển cán bộ', values: byDay.map((d) => d.forwarded) },
    ...(byDay[0] && 'answered' in byDay[0] ? [{ name: 'Sở đã trả lời', values: byDay.map((d) => d.answered), dashed: true }] : []),
  ]
  const flowTotal = flowSeries.reduce((n, s) => n + s.values.reduce((a, b) => a + b, 0), 0)
  const alerts = [
    ...notes.map((n) => ({ key: n.key, Icon: ATTENTION_ICON[n.key], count: n.count, text: n.text, href: `/so/hang-viec?xem=${n.key}`, tone: n.key === 'qua-han' ? 'late' : n.key === 'hom-nay' ? 'warn' : undefined })),
    ...(changes.length ? [{ key: 'luat', Icon: Scales, count: changes.length, text: 'luật sắp thay luật đang dùng', href: '#h-watch' }] : []),
    ...(stats.coverage.missing.length ? [{ key: 'quy-tac', Icon: PuzzlePiece, count: stats.coverage.missing.length, text: 'thủ tục chưa có quy tắc', href: '#h-cov' }] : []),
  ]
  return (
    <div className="so-page so-dash so-page-wide">
      {hero}
      <div className="so-dash-body">
        {/* Each figure links only to a list that holds what it counts: the open questions are the whole of Hàng việc, the late ones
            its "Quá hạn" filter. The window's counts have no Department list, so they are plain numbers. */}
        <div className="so-kpis so-kpis-5">
          <Kpi tone="pink" Icon={FileText} label={`Câu hỏi ${shownDays} ngày`} value={num(stats.asked)} delta={askedDelta} since={since}
            note={askedDelta ? undefined : stats.asked ? `${num(Math.round(stats.asked / shownDays))} câu mỗi ngày` : 'Chưa có câu hỏi'} />
          <Kpi tone="amber" Icon={Lightning} label="Đang chờ Sở" value={num(open)} href="/so/hang-viec"
            note={atLeader ? `${num(atLeader)} câu chờ duyệt` : `Nhận ${num(out['gui-can-bo'].count)} câu trong kỳ`} />
          {answered ? (
            <Kpi tone="green" Icon={CheckCircle} label="Sở đã trả lời" value={num(answered.count)} delta={answeredDelta} since={since}
              note={answeredDelta ? undefined : answered.count ? `${num(answered.on_time)} câu đúng hạn` : 'Chưa có câu nào trong kỳ'} />
          ) : (
            <Kpi tone="green" Icon={CheckCircle} label="Trả lời ngay" value={num(out['tra-loi-ngay'].count)} note={pct(out['tra-loi-ngay'].rate) ? `${pct(out['tra-loi-ngay'].rate)} câu hỏi` : 'Chưa có câu hỏi'} noteTone="ok" />
          )}
          <Kpi tone="red" Icon={Clock} label="Quá hạn" value={num(late)} href={late ? '/so/hang-viec?xem=qua-han' : undefined}
            note={late ? 'Cần xử lý trước' : 'Không câu nào quá hạn'} noteTone={late ? 'late' : 'ok'} />
          {answered ? (
            <Kpi tone="blue" Icon={Star} label="Tỷ lệ đúng hạn" value={answered.rate === null ? '—' : pct1(answered.rate)} delta={onTimeDelta} since={since}
              note={onTimeDelta ? undefined : answered.count ? `${num(answered.on_time)} / ${num(answered.count)} câu trả lời` : 'Chưa có câu trả lời'} />
          ) : (
            <Kpi tone="blue" Icon={ChatCircleText} label="Phiếu chuẩn bị đã lập" value={num(stats.checklists.count)} note={pct(stats.checklists.rate) ? `có dùng ảnh: ${pct(stats.checklists.rate)} (ước lượng)` : undefined} />
          )}
        </div>

        <div className="so-dash-row">
          <Card id="h-flow" Icon={ChartLineUp} title="Tiếp nhận và trả lời" sub="Câu trợ lý chuyển cán bộ và câu Sở đã trả lời, theo ngày." className="so-card-trend">
            {flowTotal > 0
              ? <LineChart title="Tiếp nhận và trả lời theo ngày" days={byDay.map((d) => d.day)} series={flowSeries} />
              : <p className="so-empty">Chưa có câu nào chuyển cán bộ trong {shownDays} ngày qua.</p>}
          </Card>
          <Card id="h-state" Icon={ChartPieSlice} title="Tình trạng hàng việc" sub="Câu đang mở theo bước xử lý, lúc này." more={{ href: '/so/hang-viec', label: 'Hàng việc' }}>
            {queue === false
              ? <p className="so-empty">Chưa đọc được hàng việc.</p>
              : <Donut title="Câu đang mở theo bước" total={rows.length} totalLabel="câu đang mở" empty="Không có câu nào đang mở."
                parts={lanes.map((l) => ({ key: l.key, label: l.title, value: l.rows.length, href: `/so/hang-viec?lan=${l.key}` }))} />}
          </Card>
          <Card id="h-top" Icon={ListNumbers} title="Hỏi nhiều nhất theo thủ tục" sub={`Trong ${shownDays} ngày qua; bấm tên để mở thủ tục ở Xưởng.`}>
            <BarList empty="Chưa có câu hỏi gắn với thủ tục nào." rows={stats.top_services.map((s) => ({ key: s.code, label: s.name ?? s.code, value: s.count, href: workshopHref(s.code) }))} />
          </Card>
        </div>

        <div className="so-dash-row so-dash-row-2">
          <Card id="h-recent" Icon={Tray} title="Câu hỏi mới nhất" sub="Câu đang mở người dân gửi gần đây nhất." more={{ href: '/so/hang-viec', label: 'Xem tất cả' }} className="so-card-wide">
            {queue === false ? <p className="so-empty">Chưa đọc được hàng việc.</p> : <Recent rows={recent} now={now} />}
          </Card>
          <Card id="h-day" Icon={TrendUp} title="Câu hỏi mỗi ngày" className="so-card-day">
            <Today byDay={byDay} />
            {stats.asked > 0 ? (
              <LineChart title="Câu hỏi mỗi ngày" days={byDay.map((d) => d.day)} series={[{ name: 'Câu hỏi', values: byDay.map((d) => d.asked) }]} />
            ) : shownDays === 7 ? (
              <EmptyBlock text="Chưa có câu hỏi nào trong 7 ngày qua. Xem khoảng dài hơn." action={{ label: 'Xem 30 ngày', onClick: () => setDays(30) }} />
            ) : (
              <EmptyBlock text="Chưa có câu hỏi nào trong 30 ngày qua. Số liệu hiện ở đây khi người dân hỏi trợ lý." action={{ label: 'Tải lại', onClick: () => load(days) }} />
            )}
            {/* What became of the window's questions: answered at once, handed to an officer, without a basis; and the sheets made. */}
            <dl className="so-mini">
              <div><dt>Trả lời ngay</dt><dd>{num(out['tra-loi-ngay'].count)}{pct(out['tra-loi-ngay'].rate) && <small>{pct(out['tra-loi-ngay'].rate)}</small>}</dd></div>
              <div><dt>Chuyển cán bộ</dt><dd>{num(out['gui-can-bo'].count)}</dd></div>
              <div><dt>Không có căn cứ</dt><dd>{num(out['khong-can-cu'].count)}</dd></div>
              <div><dt>Phiếu chuẩn bị đã lập</dt><dd>{num(stats.checklists.count)}{pct(stats.checklists.rate) && <small title="Ước lượng: phiếu có đọc ảnh giấy tờ trong vòng một giờ">{pct(stats.checklists.rate)} có ảnh</small>}</dd></div>
            </dl>
          </Card>
          <Card id="h-alert" Icon={BellRinging} title="Cảnh báo và việc cần xử lý">
            {alerts.length === 0
              ? <p className="so-calm"><CheckCircle weight="fill" aria-hidden="true" />Không có việc nào cần chú ý lúc này.</p>
              : (
                <ul className="so-alerts">
                  {alerts.map((a) => (
                    <li key={a.key}><Link className="so-alert" href={a.href} data-tone={a.tone}><a.Icon aria-hidden="true" /><span><b>{num(a.count)}</b> {a.text}</span><ArrowRight className="so-alert-go" aria-hidden="true" /></Link></li>
                  ))}
                </ul>
              )}
          </Card>
        </div>

        <h2 id="h-watch" className="sec-title so-dash-sec" tabIndex={-1}>Giám sát nghiệp vụ</h2>
        {/* What the leader acts on first: each law change and what it touches. */}
        {changes.map((c) => <LawChangeCard key={`${c.fromLaw}-${c.toLaw}`} change={c} />)}
        <div className="so-dash-row so-dash-row-3">
          {/* Hàng việc has no filter by ward, so the names are not links. */}
          <Card id="h-ward" Icon={MapTrifold} title="Hỏi nhiều nhất theo phường, xã" sub={`Trong ${shownDays} ngày qua.`}>
            <BarList empty="Chưa có câu hỏi gắn với phường, xã nào." rows={stats.top_wards.map((w) => ({ key: w.code, label: w.name ?? w.code, value: w.count }))} />
          </Card>
          {changes.length === 0 && (
            <Card id="h-law" Icon={Scales} title="Luật thay đổi"><p className="so-empty">Chưa có luật nào sắp thay luật đang dùng.</p></Card>
          )}
          <Card id="h-cov" Icon={PuzzlePiece} title="Thủ tục thiếu quy tắc">
            <p className="so-big" data-tone={stats.coverage.missing.length ? 'warn' : 'ok'}>{stats.coverage.missing.length} / {stats.coverage.services}</p>
            {stats.coverage.missing.length > 0 && (
              <ul className="so-missing">{stats.coverage.missing.map((s) => <li key={s.code}><Link href={workshopHref(s.code)}>{s.name}</Link></li>)}</ul>
            )}
          </Card>
          <Card id="h-led" Icon={ShieldCheck} title="Sổ duyệt">
            {/* The server lets only the leader verify the ledger (routes/dashboard.js), so nobody else gets a button that always fails. */}
            {me.isLd
              ? <button type="button" className="btn" onClick={verify} disabled={ledger.state === 'busy'}><ShieldCheck aria-hidden="true" /> {ledger.state === 'busy' ? 'Đang đối soát…' : 'Đối soát'}</button>
              : <p className="doc-meta">Lãnh đạo Sở đối soát sổ.</p>}
            <div role="status" aria-live="polite">
              {ledger.state === 'done' && (ledger.result.ok
                ? <p className="chip" data-tone="ok"><Check aria-hidden="true" />Chuỗi nguyên vẹn, {num(ledger.result.events)} bản ghi</p>
                : <p className="chip" data-tone="bad"><X aria-hidden="true" />Chuỗi bị đứt tại bản ghi số {ledger.result.first_broken_seq}</p>)}
            </div>
            {ledger.state === 'error' && <ErrorBlock message="Không đối soát được sổ duyệt." kept="Sổ duyệt không bị thay đổi." onRetry={verify} />}
          </Card>
        </div>
      </div>
    </div>
  )
}
