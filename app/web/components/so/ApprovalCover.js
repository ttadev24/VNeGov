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
import { useEffect, useMemo, useState } from 'react'
import { Check } from '@phosphor-icons/react'
import { api } from '../../lib/api.js'
import { coverOf, coverRings, ruleRows } from '../../lib/approvals.js'
import { citeHref, citeLabel } from '../../lib/checklistView.js'
import { coverFacts, DESK_TABS } from '../../lib/desk.js'
import { isNote } from '../../lib/paperProcedures.js'
import { useLawLabels } from '../../lib/useLawLabels.js'
import CoverTabs from '../../app/(so)/thiet-ke/desk/CoverTabs.js'
import { cellsOf } from '../../app/(so)/thiet-ke/CitizenEditor.js'
import { JURISDICTIONS } from '../../app/(so)/thiet-ke/FormParts.js'
import WorkflowChart from '../../app/(so)/thiet-ke/WorkflowChart.js'
import WorkflowPanel from '../../app/(so)/thiet-ke/WorkflowPanel.js'
import Sheet from '../paper/Sheet.js'
import { Seal } from '../paper/Marks.js'
import RuleCard from './RuleCard.js'

const FAILED = 'Chưa tải được bản đang dùng.'
const enc = encodeURIComponent

// A sketched workflow, read-only: the chart and the side panel with the source sentence of the step picked.
export function WorkflowBody({ body }) {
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

const Same = () => <p className="so-note">Không đổi trong gói này.</p>

/** The rules of a set, one card each, with the basis as a link and the quote. */
function Rules({ ruleSet, labels, origins }) {
  const rows = ruleRows(ruleSet, origins)
  if (!rows.length) return <p className="so-note">Chưa có quy tắc nào.</p>
  return (
    <ul className="so-rules" aria-label="Quy tắc">
      {rows.map((r) => (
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

/**
 * What the Lãnh đạo reads of a procedure or a bundle: the head and four tabs of a cover, nothing in it can be typed into. The parts
 * the item does not hold are read from what is in use; one that cannot be read says so on its own tab. `sealedOn` (dd/mm/yyyy)
 * puts the seal of an approval on the head, null leaves it off.
 */
export default function ApprovalCover({ item, sealedOn = null }) {
  const labels = useLawLabels()
  const base = useMemo(() => coverOf(item), [item])
  const code = item.ref
  // What the item lacks, read once: undefined while loading, null when nothing is in use, false when its call failed.
  const [now, setNow] = useState({})
  const [origins, setOrigins] = useState({})
  useEffect(() => {
    let live = true
    const get = (key, call, pick) => call.then((a) => pick(a) ?? null, () => false).then((v) => live && setNow((n) => ({ ...n, [key]: v })))
    setNow({})
    if (!base.service) get('service', api('/designer/services'), (list) => { const row = list.find((r) => r.code === code); return row && (row.draft ?? row.jsonld) })
    // Read even when the item holds a rule set: it also names the answer each option came from. A failure leaves those cards without the chip.
    const rules = api(`/rules/${enc(code)}`)
    rules.then((a) => live && setOrigins(a.origins), () => {})
    if (!base.ruleSet) get('ruleSet', rules, (a) => a.ruleSet)
    if (!base.workflow) get('workflow', api(`/designer/services/${enc(code)}/workflow`), (a) => a.approved)
    return () => { live = false }
  }, [base, code])
  const [docTypes, setDocTypes] = useState([])
  useEffect(() => { api('/doc-types').then(setDocTypes, () => {}) }, [])
  const cover = coverOf(item, now)
  const first = DESK_TABS.find((t) => cover.changed[t.id])?.id ?? 'to-khai'
  const [tab, setTab] = useState(first)
  const { service, ruleSet, workflow, changed } = cover
  const failed = (v) => v === false
  const loading = (key) => !base[key] && now[key] === undefined
  const facts = coverFacts(service, JURISDICTIONS)
  const papers = service?.documentsRequired ?? []
  const steps = service?.['x:steps'] ?? []
  const needs = { 'quy-tac': ['ruleSet'], 'quy-trinh': ['workflow', 'service'], 'giay-to': ['service'], 'to-khai': ['service'] }[tab]
  const waiting = needs.some(loading)
  const note = () => (changed[tab] || waiting ? null : <Same />)
  const panel = (() => {
    if (waiting) return <p className="so-note" role="status">Đang tải bản đang dùng…</p>
    if (tab === 'quy-tac') return failed(now.ruleSet) ? <p className="so-note">{FAILED}</p> : <Rules ruleSet={ruleSet} labels={labels} origins={origins} />
    if (tab === 'quy-trinh') {
      if (failed(now.workflow)) return <p className="so-note">{FAILED}</p>
      return (
        <>
          {workflow ? <WorkflowBody body={workflow} /> : <p className="so-note">Chưa có quy trình.</p>}
          {failed(now.service) ? <p className="so-note">{FAILED}</p> : (
            <>
              <h3>Các bước người dân thấy</h3>
              {steps.length ? <ol className="so-steps">{steps.map((s, i) => <li key={i}>{s.title}{s.note && <small> {s.note}</small>}</li>)}</ol> : <p className="so-note">Chưa có bước nào.</p>}
            </>
          )}
        </>
      )
    }
    if (failed(now.service)) return <p className="so-note">{FAILED}</p>
    if (tab === 'giay-to') {
      if (!papers.length) return <p className="so-note">Chưa có giấy tờ nào.</p>
      return (
        <ol role="list" aria-label="Giấy tờ phải nộp" className="reorder pile">
          {papers.map((d, i) => (
            <li key={d.key ?? i} className={isNote(d) ? 'pile-card pile-note' : 'pile-card'}>
              <b className="pile-name">{d.name || 'Giấy tờ chưa đặt tên'}</b>
              {!isNote(d) && <span className="pile-chip" data-required={d.required ? 'yes' : 'no'}>{d.required && <Check aria-hidden="true" />}{d.required ? 'Bắt buộc' : 'Tuỳ trường hợp'}</span>}
              {!isNote(d) && d.docType && <span className="chip">{docTypes.find((t) => t.code === d.docType)?.name ?? d.docType}</span>}
            </li>
          ))}
        </ol>
      )
    }
    return service?.['x:fields']?.length ? <Sheet mode="citizen" title={service.name} cells={cellsOf(service['x:fields'])} /> : <p className="so-note">Chưa có trường nào.</p>
  })()
  return (
    <div className="approval-cover">
      <div className="approval-head">
        <div className="approval-id">
          <h3>{service?.name || item.title}</h3>
          <p className="xb-meta">{code}</p>
          {facts && <p className="cover-facts">{facts}</p>}
          {service?.legislation?.length > 0 && (
            <div className="cover-basis">
              <span>Căn cứ:</span>
              <ul className="chips" aria-label="Căn cứ pháp lý">{service.legislation.map((id) => <li key={id} className="chip">{citeLabel(id, labels)}</li>)}</ul>
            </div>
          )}
        </div>
        {sealedOn && <Seal date={sealedOn} stamp />}
      </div>
      <CoverTabs tab={tab} onTab={setTab} rings={coverRings(changed)} />
      <div id={`xs-panel-${tab}`} role="tabpanel" aria-labelledby={`cv-tab-${tab}`} className="xs-panel approval-panel" aria-busy={waiting}>
        {note(tab)}
        {panel}
      </div>
    </div>
  )
}
