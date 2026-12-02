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
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ChatCircleDots, Check } from '@phosphor-icons/react'
import OfficerDialog from './OfficerDialog.js'
import { useOfficerScope } from './officerScope.js'
import { officerAskProblem } from '../../lib/askParam.js'
import { useMailOn } from '../../lib/useMailOn.js'

/**
 * The line after a question reached the Sở: its tracking code and where to follow it. It takes the focus when a code arrives, as
 * the dialog that sent it has closed and its button is gone.
 */
export function OfficerSent({ code }) {
  const line = useRef(null)
  useEffect(() => { line.current?.focus() }, [code])
  return (
    <p ref={line} className="officer-sent" tabIndex={-1}>
      <span className="chip" data-tone="ok"><Check aria-hidden="true" weight="bold" />Đã gửi cho Sở</span>
      Mã theo dõi <code>{code}</code>
      <Link href={`/theo-doi?ma=${encodeURIComponent(code)}`}>Theo dõi câu hỏi</Link>
    </p>
  )
}

/**
 * "Hỏi cán bộ": opens the dialog that sends the question to the department (no account, no phone number), then shows the
 * tracking code. serviceCode, wardCode and facts are left out of the context when empty; the context is what /public/questions
 * accepts, and the dialog adds the citizen's earlier words to it. The ID-number reminder is in the dialog, not under the button.
 * With offer false (an older turn) nothing is offered, but a code already sent stays shown: the component must stay mounted to keep it.
 */
export default function OfficerAsk({ question, serviceCode, wardCode, facts, reason, primary = false, offer = true }) {
  const { at } = useOfficerScope()
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState(null)
  useMailOn() // asked now, so the dialog's e-mail block is known before it opens (one shared request)
  const context = { ...(serviceCode && { serviceCode }), ...(wardCode && { wardCode }), ...(facts && { facts }), reason }
  if (!offer) return code ? <OfficerSent code={code} /> : null
  // A question the server would refuse is explained here: the dialog could never send it as it is.
  const problem = officerAskProblem(question)
  if (problem) return <p className="help-line">{problem}</p>
  if (code) return <OfficerSent code={code} />
  return (
    <>
      <button type="button" className={primary ? 'btn btn-primary' : 'btn btn-ghost'} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <ChatCircleDots aria-hidden="true" />Hỏi cán bộ
      </button>
      <OfficerDialog open={open} lastQuestion={question} context={context} at={at} onClose={() => setOpen(false)} onSent={setCode} />
    </>
  )
}
