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
import { Link as LinkIcon, ArrowsMerge, ChatCircleText, Sparkle } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { useBusy } from '../../../../lib/useBusy.js'
import { refreshSoCounts } from '../../../../lib/soCounts.js'
import { SOURCE_LABEL, reasonText } from '../../../../lib/queue.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import Skeleton from '../../../../components/ui/Skeleton.js'
import AskedBefore from '../../../../components/so/AskedBefore.js'
import { Situation } from '../../../../components/so/Exchange.js'
import SourceChip from '../../../../components/so/SourceChip.js'

/**
 * The right pane of a new question (screen 8): why it came, the nearest approved answers and similar open questions, and the four
 * ways to deal with it. `onDone(action)` runs after the server moved the question. Only a specialist classifies; the leader reads.
 * `embedded`: the answer slip of the desk, under the cluster pane's own title, so the question is a heading one level down.
 */
export default function ClassifyPane({ row, canAct, onDone, embedded = false }) {
  const Heading = embedded ? 'h3' : 'h2'
  const [detail, setDetail] = useState(null)
  const [loadError, setLoadError] = useState('')
  const { busy, error, run } = useBusy()

  const load = useCallback(async () => {
    setLoadError('')
    setDetail(null)
    try {
      setDetail(await api(`/questions/${row.id}`))
    } catch (e) {
      if (!e.superseded) setLoadError(e.message)
    }
  }, [row.id])
  useEffect(() => { load() }, [load])

  const [last, setLast] = useState(null)
  const act = (label, body) => {
    setLast({ label, body })
    return run(label, async () => {
      await api(`/questions/${row.id}/classify`, { method: 'POST', body })
      refreshSoCounts()
      onDone(body.action)
    })
  }

  return (
    <section className="card so-pane" aria-labelledby="h-pane" aria-busy={!detail && !loadError}>
      <p className="so-code">{row.code}</p>
      <Heading id="h-pane" className="so-question">{row.question}</Heading>
      {row.source === 'tien-kiem' ? <p className="so-sub"><SourceChip source={row.source} /></p> : <p className="so-note">{SOURCE_LABEL[row.source]}.</p>}
      {loadError && <ErrorBlock message="Không tải được gợi ý cho câu hỏi này." kept="Câu hỏi vẫn ở hàng việc." onRetry={load} />}
      {!detail && !loadError && <Skeleton lines={1} height={96} />}
      {detail && (
        <>
          {reasonText(detail.context.reason) && row.source !== 'tro-ly' && <p className="so-note">Lý do chuyển lên: {reasonText(detail.context.reason)}</p>}
          <AskedBefore askedBefore={detail.askedBefore} />
          {/* A new question has no exchange yet: only the situation of a pre-check file is drawn. */}
          {detail.precheck && <Situation precheck={detail.precheck} facts={detail.facts} />}
          {detail.context.wardCode && <p className="so-note">Phường, xã mã {detail.context.wardCode}</p>}
          <h3>Mục tri thức gần nhất</h3>
          {detail.suggestions.knowledge.length === 0
            ? <p className="so-empty">Chưa có mục nào còn hiệu lực gần câu hỏi này.</p>
            : (
              <ul className="so-suggest">
                {detail.suggestions.knowledge.map((k) => (
                  <li key={k.id} className="so-suggest-item">
                    <span><b className="so-code">{k.id}</b> {k.title}</span>
                    {canAct && <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => act('Đang gắn…', { action: 'attach', knowledgeId: k.id })}><LinkIcon aria-hidden="true" />Gắn mục này</button>}
                  </li>
                ))}
              </ul>
            )}
          {detail.suggestions.similar.length > 0 && (
            <>
              <h3>Câu đang chờ giống câu này</h3>
              <ul className="so-suggest">
                {detail.suggestions.similar.map((s) => (
                  <li key={s.id} className="so-suggest-item">
                    <span><b className="so-code">{s.code}</b> {s.question}</span>
                    {canAct && <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => act('Đang gộp…', { action: 'merge', into: s.id })}><ArrowsMerge aria-hidden="true" />Gộp vào câu này</button>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {error && <ErrorBlock message={error} kept="Câu hỏi chưa đổi gì." onRetry={() => last && act(last.label, last.body)} />}
      <div role="status" className="so-note">{busy}</div>
      {canAct
        ? (
          <div className="so-actions-row">
            <button type="button" className="btn btn-primary" disabled={Boolean(busy)} onClick={() => act('Đang mở bản soạn…', { action: 'draft' })}><Sparkle aria-hidden="true" />Soạn trả lời mới</button>
            <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => act('Đang chuyển sang làm rõ…', { action: 'clarify' })}><ChatCircleText aria-hidden="true" />Cần làm rõ với người dân</button>
          </div>
        )
        : <p className="so-note">Chuyên viên Sở phân loại câu hỏi này; Lãnh đạo Sở chỉ xem.</p>}
    </section>
  )
}
