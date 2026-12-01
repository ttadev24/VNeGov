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
import { errorHint, skipText, fmtMs } from '../../../../lib/agentRun.js'
import { ruleRows } from '../../../../lib/approvals.js'
import { CARDS } from '../../../../lib/board.js'
import { citeLabel } from '../../../../lib/checklistView.js'
import { FIELD_TYPES, fmtDateTime } from '../../../../lib/helpers.js'
import { DRAWS_STEPS } from '../../../../lib/stepDiff.js'
import { useLawLabels } from '../../../../lib/useLawLabels.js'
import { ACCESS, Skill } from './AgentInfo.js'

const STEP_KINDS = { start: 'Bắt đầu', task: 'Bước', decision: 'Rẽ nhánh', end: 'Kết thúc', ai: 'Bước AI', gate: 'Cổng người chốt' }

const sourceText = (source, lawLabels) => (
  source.article ? citeLabel(source.article, lawLabels) : `Tệp ${String(source.sha256).slice(0, 8)}${source.line === undefined ? '' : `, dòng ${source.line}`}`
)

const Quote = ({ text }) => text && <span className="ag-quote">«{text}»</span>

// What a step found or wrote, as its tool shapes it; a tool without a view of its own shows the data folded.
function Result({ tool, data, lawLabels }) {
  if (!data) return null
  if (DRAWS_STEPS.has(tool) && data.steps) {
    return (
      <ol className="ag-result" aria-label="Các bước quy trình">
        {data.steps.map((step) => <li key={step.id}>{step.title}<Quote text={step.src?.quote} /></li>)}
      </ol>
    )
  }
  if (tool === 'doc_to_khai' && data.items) {
    return (
      <ul className="ag-result" aria-label="Các ô của tờ khai">
        {data.items.map(({ key, value, quote }) => (
          <li key={key}>{[value.label, FIELD_TYPES[value.type] ?? value.type, value.required ? 'Bắt buộc' : 'Không bắt buộc'].join(' · ')}<Quote text={quote} /></li>
        ))}
      </ul>
    )
  }
  if (tool === 'de_xuat_quy_tac' && data.byArticle) {
    return Object.entries(data.byArticle).map(([article, rules]) => (
      <div key={article} className="ag-result">
        <h4>{citeLabel(article, lawLabels)}</h4>
        {rules.length === 0 && <p>Không có đề xuất.</p>}
        {ruleRows({ rules }).map((rule, i) => (
          <div key={i} className="ag-rule-block">
            <p><span className="ag-pill">NẾU</span> {rule.when}</p>
            <p><span className="ag-pill">THÌ</span> {rule.results.join('; ')}</p>
          </div>
        ))}
      </div>
    ))
  }
  if (tool === 'tra_dieu_luat' && data.articles) {
    return (
      <ul className="ag-result" aria-label="Điều luật">
        {data.articles.map(({ id, title }) => <li key={id}><span className="mono">{id}</span> {title}</li>)}
      </ul>
    )
  }
  if (tool === 'kiem_goi' && data.blockers) {
    return (
      <ul className="ag-result" aria-label="Việc còn chặn">
        {data.blockers.map(({ part, message }, i) => {
          // A reason of the whole procedure names no part.
          const label = CARDS.find((card) => card.id === part)?.label
          return <li key={`${i}-${message}`}>{label && <><span className="chip">{label}</span> </>}{message}</li>
        })}
      </ul>
    )
  }
  return (
    <details>
      <summary>Dữ liệu</summary>
      <pre className="ag-json mono">{JSON.stringify(data, null, 2)}</pre>
    </details>
  )
}

function Fix({ fix, sentence, titles }) {
  const told = (step) => {
    if (!step) return 'Chưa có bước này'
    const next = (step.next ?? []).map((edge) => `${titles.get(edge.to) ?? edge.to}${edge.label ? ` (${edge.label})` : ''}`)
    return [`«${step.title}»`, STEP_KINDS[step.kind] ?? step.kind, next.length ? `đi tới ${next.join(', ')}` : 'không đi tiếp'].join(' · ')
  }
  return (
    <div className="ag-fix">
      <p>Luật đã áp: <span className="mono">{fix.rule}</span></p>
      {sentence && <p>{sentence}</p>}
      <p>Trước: {told(fix.before)}</p>
      <p>Sau: {told(fix.after)}</p>
    </div>
  )
}

/**
 * Everything the events of a run hold about one step (`step`, a run of runReducer). `agent` is the declaration of the
 * assistant, null until read; `said` are the sentences about an auto-fix, which the event of the step does not hold.
 * `retry` says «Thử lại» stands beside it, so a hint that sends the officer there is shown.
 */
export default function StepDetail({ step: run, agent, said = [], retry = false }) {
  const lawLabels = useLawLabels()
  const name = run.tool ?? run.id
  const tool = agent?.tools.find((t) => t.name === name)
  const skipped = run.state === 'bo-qua'
  const fixes = run.data?.fixes ?? (run.fix ? [run.fix] : [])
  const titles = new Map((run.data?.steps ?? []).map((step) => [step.id, step.title]))
  const sources = [...new Set(run.sources.map((source) => sourceText(source, lawLabels)))]
  const why = skipped && skipText(run.id, run.because)
  return (
    <div className="ag-detail-body">
      <dl>
        <dt>Công cụ</dt>
        <dd>
          {tool && `${tool.title} · `}<span className="mono">{name}</span>
          {tool && ` · ${ACCESS[tool.access] ?? tool.access} · ${tool.usesModel ? 'Dùng mô hình' : 'Không dùng mô hình'}`}
        </dd>
        {run.skills.length > 0 && (
          <>
            <dt>Kỹ năng</dt>
            <dd>{run.skills.map((skill) => <Skill key={skill.name} name={skill.name} sha256={skill.sha256} />)}</dd>
          </>
        )}
        {/* A skipped step never started. */}
        {!skipped && <><dt>Bắt đầu</dt><dd>{fmtDateTime(run.startAt)}</dd></>}
        {Number.isFinite(run.ms) && <><dt>Thời gian chạy</dt><dd>{fmtMs(run.ms)}</dd></>}
      </dl>
      {run.state === 'chay' && run.progress && <p>{run.progress}</p>}
      {why && <p>{why}</p>}
      {run.summary && <p>{run.summary}</p>}
      <Result tool={name} data={run.data} lawLabels={lawLabels} />
      {sources.length > 0 && <ul className="ag-chips" aria-label="Nguồn">{sources.map((source) => <li key={source} className="chip">{source}</li>)}</ul>}
      {sources.length === 0 && run.state === 'xong' && <p>Việc này không ghi nguồn.</p>}
      {fixes.map((fix, i) => <Fix key={`${fix.rule}-${fix.stepId}`} fix={fix} sentence={said[i]} titles={titles} />)}
      {run.state === 'loi' && run.error && (
        <>
          <p>Mã lỗi: <span className="mono">{run.error.code}</span></p>
          <p className="ag-tool-error">{run.error.message}</p>
          {errorHint(run.error, retry) && <p>{errorHint(run.error, retry)}</p>}
        </>
      )}
    </div>
  )
}
