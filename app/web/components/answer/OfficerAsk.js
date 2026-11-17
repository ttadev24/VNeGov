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
'use client'
import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { ChatCircleDots, Check } from '@phosphor-icons/react'
import OfficerDialog from './OfficerDialog.js'
import { useOfficerScope } from './officerScope.js'
import { NO_ID_NUMBERS, officerAskProblem } from '../../lib/askParam.js'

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
 * accepts, and the dialog adds the citizen's earlier words to it. reminder false leaves out the line about ID numbers, for a
 * screen that already shows it at its input.
 */
export default function OfficerAsk({ question, serviceCode, wardCode, facts, reason, primary = false, reminder = true }) {
  const helpId = useId()
  const { at } = useOfficerScope()
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState(null)
  const context = { ...(serviceCode && { serviceCode }), ...(wardCode && { wardCode }), ...(facts && { facts }), reason }
  // A question the server would refuse is explained here: the dialog could never send it as it is.
  const problem = officerAskProblem(question)
  if (problem) return <p className="help-line">{problem}</p>
  if (code) return <OfficerSent code={code} />
  return (
    <>
      <button type="button" className={primary ? 'btn btn-primary' : 'btn btn-ghost'} aria-haspopup="dialog" aria-describedby={reminder ? helpId : undefined} onClick={() => setOpen(true)}>
        <ChatCircleDots aria-hidden="true" />Hỏi cán bộ
      </button>
      {reminder && <p id={helpId} className="help-line">{NO_ID_NUMBERS}</p>}
      <OfficerDialog open={open} lastQuestion={question} context={context} at={at} onClose={() => setOpen(false)} onSent={setCode} />
    </>
  )
}
