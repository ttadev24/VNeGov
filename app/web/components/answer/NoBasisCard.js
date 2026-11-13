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
import { Question } from '@phosphor-icons/react'
import OfficerAsk from './OfficerAsk.js'

const REASON = 'Trợ lý chưa có căn cứ để trả lời'

/** The assistant has no sure answer: say so and offer the officer, with the question already filled in. */
export default function NoBasisCard({ text, question, serviceCode, wardCode, facts }) {
  return (
    <article className="notice-card">
      <p className="notice-title"><Question aria-hidden="true" weight="bold" />Chưa có câu trả lời chắc chắn</p>
      <p>{text}</p>
      <div className="blk-actions"><OfficerAsk primary question={question} context={{ ...(serviceCode && { serviceCode }), ...(wardCode && { wardCode }), ...(facts && { facts }), reason: REASON }} /></div>
    </article>
  )
}
