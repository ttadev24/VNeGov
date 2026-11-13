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
import ReadAloud from '../ReadAloud.js'
import PlacePill from './blocks/PlacePill.js'
import FactsBlock from './blocks/FactsBlock.js'
import DocsBlock from './blocks/DocsBlock.js'
import StepsBlock from './blocks/StepsBlock.js'
import TableBlock from './blocks/TableBlock.js'
import BasisBlock from './blocks/BasisBlock.js'
import ActionsBlock from './blocks/ActionsBlock.js'

const BODY = {
  place: (b) => <PlacePill key="place" old={b.old} now={b.now} />,
  facts: (b, { uid }) => <FactsBlock key="facts" items={b.items} uid={uid} />,
  docs: (b) => <DocsBlock key="docs" items={b.items} />,
  steps: (b) => <StepsBlock key="steps" items={b.items} />,
  table: (b) => <TableBlock key="table" columns={b.columns} rows={b.rows} />,
}

/**
 * The reply to a question as one card (DESIGN.md section 5): the short answer with its reading controls, then the blocks the server
 * built, in its order. On a wide screen the basis stands in a column on the right (CSS); on a phone it follows the blocks.
 * `read` is { speech, reading, onRead, onPause, onResume, onStop } when the server can read aloud, else null.
 */
export default function AnswerCard({ uid, result, question, facts, read, asOfNote }) {
  const blocks = Array.isArray(result.blocks) ? result.blocks : []
  const basis = blocks.find((b) => b.type === 'basis')
  const actions = blocks.find((b) => b.type === 'actions')
  const place = blocks.filter((b) => b.type === 'place')
  const body = blocks.filter((b) => BODY[b.type] && b.type !== 'place')
  return (
    <article className="answer-card" data-wide={basis ? '' : undefined}>
      <div className="answer-main">
        {place.map((b) => BODY.place(b))}
        {read
          ? <ReadAloud text={result.text} speech={read.speech} reading={read.reading} className="answer-text" onRead={read.onRead} onPause={read.onPause} onResume={read.onResume} onStop={read.onStop} />
          : <p className="answer-text">{result.text}</p>}
        {body.map((b) => BODY[b.type](b, { uid }))}
        {asOfNote && <p className="asof-note">{asOfNote}</p>}
        {actions && <ActionsBlock items={actions.items} question={question} serviceCode={result.serviceCode} wardCode={result.ward?.code} facts={facts} />}
      </div>
      {basis && <BasisBlock items={basis.items} uid={uid} />}
    </article>
  )
}
