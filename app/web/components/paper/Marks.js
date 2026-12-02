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
import { Check, Sparkle } from '@phosphor-icons/react'
import { markWords } from '../../lib/marks.js'

export function MarkAi({ fresh, children }) {
  return (
    <span className="mark-ai" data-fresh={fresh ? '' : undefined}>
      {children}
      <Sparkle className="mark-ai-sign" size={14} weight="fill" aria-hidden="true" />
      <span className="sr-only">{markWords('ai')}</span>
    </span>
  )
}

export function MarkKept({ edited }) {
  return (
    <span className="mark-kept">
      <Check size={16} weight="bold" aria-hidden="true" />
      <span className="sr-only">{markWords('kept', { edited })}</span>
    </span>
  )
}

export function Seal({ date, stamp }) {
  return (
    <span className="seal" data-stamp={stamp ? '' : undefined}>
      <span aria-hidden="true">ĐÃ DUYỆT</span>
      {date ? <span aria-hidden="true">{date}</span> : null}
      <span className="sr-only">{markWords('approved', { date })}</span>
    </span>
  )
}
