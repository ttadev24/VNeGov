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
import { useState } from 'react'
import { BookOpen, FileText, Path, Scales, SealCheck, Stack } from '@phosphor-icons/react'
import ReadAloud from '../ReadAloud.js'
import PlacePill from './blocks/PlacePill.js'
import DocsBlock from './blocks/DocsBlock.js'
import StepsBlock from './blocks/StepsBlock.js'
import TableBlock from './blocks/TableBlock.js'
import BasisBlock from './blocks/BasisBlock.js'
import Disclosure from './Disclosure.js'
import FactsLine from './FactsLine.js'
import AnswerActions from './AnswerActions.js'
import { CiteChip, CiteQuote } from './CiteChip.js'
import BasisPath from '../basis/BasisPath.js'
import { answerView } from '../../lib/blocks.js'
import { useLawLabels } from '../../lib/useLawLabels.js'

/**
 * The reply to a question as one compact card (DESIGN.md section 5, Answer card): the short answer and its citation chips, one line
 * of figures, the papers, steps and basis folded, then the actions. A chip opens its excerpt right under the row it sits in.
 * answerView decides which chips stand under the answer and when the basis is folded, so that every basis line can be reached.
 * `read` is { speech, reading, onRead, onPause, onResume, onStop } when the server can read aloud, else null; `readPath` is
 * the same for the words of the basis path, which have their own sentences.
 */
export default function AnswerCard({ uid, result, question, facts, read, readPath, asOfNote, latest = true, officer = true }) {
  const [open, setOpen] = useState(null) // { n, row } of the excerpt being shown; row is 'text' or 'facts'
  const blocks = Array.isArray(result.blocks) ? result.blocks : []
  const { basis, chips, docs, steps, line, basisFold, path, viaOffice } = answerView(result)
  const labels = useLawLabels()
  const quoteId = (row) => `cite-${uid}-${row}`
  const toggle = (row) => (n) => setOpen((o) => (o?.n === n && o.row === row ? null : { n, row }))
  const quote = (row) => {
    const item = open?.row === row && basis.find((c) => c.n === open.n)
    return item ? <CiteQuote id={quoteId(row)} item={item} /> : null
  }
  return (
    <article className="answer-card">
      {blocks.filter((b) => b.type === 'place').map((b) => <PlacePill key="place" old={b.old} now={b.now} />)}
      {!viaOffice && basis.length > 0 && <p className="basis-via"><span className="chip answer-grounded"><BookOpen aria-hidden="true" />Trả lời có căn cứ</span></p>}
      {viaOffice && <p className="basis-via"><span className="chip" data-tone="ok"><SealCheck aria-hidden="true" />Theo câu trả lời Sở đã duyệt</span></p>}
      {read
        ? <ReadAloud text={result.text} speech={read.speech} reading={read.reading} className="answer-text" bar={false} />
        : <p className="answer-text">{result.text}</p>}
      {chips.length > 0 && (
        <div className="answer-cites">
          {chips.map((c) => <CiteChip key={c.id} n={c.n} open={open?.row === 'text' && open.n === c.n} controls={quoteId('text')} onToggle={toggle('text')} />)}
        </div>
      )}
      {quote('text')}
      {blocks.filter((b) => b.type === 'table').map((b) => <TableBlock key="table" columns={b.columns} rows={b.rows} />)}
      {line.length > 0 && <FactsLine items={line} openCite={open?.row === 'facts' ? open.n : null} quoteId={quoteId('facts')} onToggle={toggle('facts')} />}
      {quote('facts')}
      {(docs.length > 0 || steps.length > 0 || basisFold || path.length > 0) && (
        <div className="answer-folds">
          {docs.length > 0 && <Disclosure title="Giấy tờ cần chuẩn bị" count={docs.length} icon={FileText}><DocsBlock items={docs} bare /></Disclosure>}
          {steps.length > 0 && <Disclosure title="Các bước thực hiện" count={steps.length} icon={Stack}><StepsBlock items={steps} bare /></Disclosure>}
          {basisFold && <Disclosure title="Căn cứ pháp lý" count={basis.length} icon={Scales}><BasisBlock items={basis} uid={uid} bare /></Disclosure>}
          {path.length > 0 && <Disclosure title="Đường căn cứ" icon={Path}><BasisPath steps={path} labels={labels} read={readPath} /></Disclosure>}
        </div>
      )}
      {asOfNote && <p className="asof-note">{asOfNote}</p>}
      <AnswerActions latest={latest} officer={officer} items={blocks.find((b) => b.type === 'actions')?.items ?? []} read={read} speechTotal={read?.speech?.length ?? 0} question={question} serviceCode={result.serviceCode} wardCode={result.ward?.code} facts={facts} />
    </article>
  )
}
