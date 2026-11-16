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
import Link from 'next/link'
import { ArrowSquareOut } from '@phosphor-icons/react'
import { nextAction } from '../../lib/checklistView.js'
import ActionBar from '../ui/ActionBar.js'

/**
 * The one thing the citizen does next (DESIGN.md section 5, Next step). The server chooses the step and its words; this card
 * draws them, with the step's own button as the one primary (in the action bar on a phone), "Tôi đã xem lại" while a warning
 * waits, and the portal as a secondary button until the last step, where it is the primary.
 */
export default function NextStep({ next, serviceCode, portalUrl, onPrefill, onTick, onSeen, prefilling = false, prefilled = false, busy = false }) {
  const action = nextAction(next, { serviceCode, portalUrl, prefilled, prefilling })
  const atPortal = next.action === 'portal'
  return (
    <section className="check-next" aria-labelledby="check-next-label">
      <p className="check-label" id="check-next-label">Việc tiếp theo</p>
      <p className="check-next-text">{next.text}</p>
      {next.detail && <p className="check-next-detail">{next.detail}</p>}
      {next.hint && <p className="help-line">{next.hint}</p>}
      {next.step === 'submit' && !portalUrl && <p className="help-line">Hãy tra cứu thủ tục này trên Cổng Dịch vụ công.</p>}
      <div className="check-next-actions">
        {action && (
          <ActionBar>
            {action.kind === 'button' && (
              <button type="button" className="btn btn-primary" disabled={busy || prefilling} onClick={next.action === 'tick' ? () => onTick(next.key) : onPrefill}>{action.label}</button>
            )}
            {action.kind === 'link' && atPortal && <PortalLink href={action.href} primary />}
            {action.kind === 'link' && !atPortal && <Link className="btn btn-primary" href={action.href}>{action.label}</Link>}
          </ActionBar>
        )}
        {next.step === 'review' && <button type="button" className="btn" disabled={busy} onClick={onSeen}>Tôi đã xem lại</button>}
        {portalUrl && !atPortal && <PortalLink href={portalUrl} />}
      </div>
    </section>
  )
}

function PortalLink({ href, primary }) {
  return (
    <a className={primary ? 'btn btn-primary' : 'btn'} href={href} target="_blank" rel="noopener noreferrer">
      <ArrowSquareOut aria-hidden="true" />Nộp trên Cổng Dịch vụ công<span className="sr-only"> (mở trang mới)</span>
    </a>
  )
}
