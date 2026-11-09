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
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { api } from '../../../lib/api.js'
import { certificatePreviewBody } from '../../../lib/workshop.js'
import { checkMessage } from '../../../lib/workshopFlow.js'

/**
 * The button that opens the server-built sample of the certificate this draft would issue (unsigned, marked as a
 * preview). It is keyed by what the server reads (name, code, months): opening another procedure or editing any of the
 * three drops the answer in flight and the link built for the old draft, in every place a sample is shown, so a late or
 * old PDF never sits beside a different draft. The blob URL is
 * revoked when the next sample is built and when the component leaves. `onStatus`, when given, takes the words the
 * button would speak, for an area that already has its one polite line (the trial run).
 */
export function CertificateSample({ s, hint, onStatus }) {
  return <Sample key={JSON.stringify(certificatePreviewBody(s))} s={s} hint={hint} onStatus={onStatus} />
}

// The sample pressed last is the only one that speaks, so two buttons on one screen never hold two polite regions.
let speaker = null
const listeners = new Set()
function watchSpeaker(change) {
  listeners.add(change)
  return () => listeners.delete(change)
}
function speak(id) {
  speaker = id
  listeners.forEach((change) => change())
}

function Sample({ s, hint, onStatus }) {
  const hintId = useId()
  const speaking = useSyncExternalStore(watchSpeaker, () => speaker === hintId, () => false)
  const [state, setState] = useState({ status: 'idle' }) // idle | busy | done { url } | failed { message }
  const call = useRef(null) // the AbortController of the request in flight
  const url = useRef(null) // the blob URL on screen, to revoke
  useEffect(() => () => {
    call.current?.abort()
    if (url.current) URL.revokeObjectURL(url.current)
  }, [])

  async function build() {
    if (state.status === 'busy') return
    const controller = new AbortController()
    call.current = controller
    speak(hintId)
    if (url.current) URL.revokeObjectURL(url.current)
    url.current = null
    setState({ status: 'busy' })
    try {
      const blob = await api('/designer/certificate-preview', { method: 'POST', body: certificatePreviewBody(s), signal: controller.signal })
      if (controller.signal.aborted) return
      url.current = URL.createObjectURL(blob)
      // The tab may be blocked once the answer has taken a while, so the link below stays as the way in.
      window.open(url.current, '_blank', 'noopener')
      setState({ status: 'done', url: url.current })
    } catch (e) {
      if (controller.signal.aborted) return
      setState({ status: 'failed', message: checkMessage(e) })
    }
  }

  const busy = state.status === 'busy'
  const words = busy ? 'Đang dựng giấy mẫu…' : state.status === 'done' ? 'Đã dựng giấy mẫu' : ''
  // Only on a change of words: the caller passes a new function each render.
  useEffect(() => { if (onStatus && words) onStatus(words) }, [words])
  return (
    <div className="certificate-sample">
      <p className="doc-meta" id={hintId}>{hint}</p>
      <button type="button" className="secondary" aria-disabled={busy || undefined} aria-describedby={hintId} onClick={build}>
        {busy ? 'Đang dựng giấy mẫu…' : 'Xem giấy mẫu'}
      </button>
      {!onStatus && <span className="sr-only" role={speaking ? 'status' : undefined}>{words}</span>}
      {state.status === 'done' && <a href={state.url} target="_blank" rel="noopener">Mở giấy mẫu</a>}
      {state.status === 'failed' && <p className="flow-errors" role="alert">Chưa dựng được giấy mẫu: {state.message}</p>}
    </div>
  )
}
