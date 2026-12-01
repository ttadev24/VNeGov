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
import Link from 'next/link'
import { ListMagnifyingGlass } from '@phosphor-icons/react'
import OfficerAsk from './OfficerAsk.js'

/**
 * The question did not get an answer (the assistant is busy or off, or the line dropped). The page stays usable: the question is
 * kept, the person can try again, ask an officer, or read the procedures without the assistant.
 */
export default function ErrorCard({ message, question, onRetry, canRetry, officer = true }) {
  return (
    <article className="notice-card" data-tone="error" role="alert">
      <p className="notice-title">Chưa trả lời được lúc này</p>
      <p>{message}</p>
      <p className="notice-keep">Câu hỏi của bạn vẫn được giữ.</p>
      <div className="blk-actions">
        <button type="button" className="btn btn-primary" disabled={!canRetry} onClick={onRetry}>Thử lại</button>
        <OfficerAsk offer={officer} question={question} reason="Trợ lý không trả lời được" />
        <Link className="btn btn-ghost" href="/thu-tuc"><ListMagnifyingGlass aria-hidden="true" />Xem thủ tục</Link>
      </div>
    </article>
  )
}
