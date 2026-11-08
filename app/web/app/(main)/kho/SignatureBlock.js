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
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { fmtDate } from '../../../lib/helpers.js'

// Every status is a word and a symbol: colour alone is not enough.
export function Chip({ tone, mark, children }) {
  return <li className="chip kho-chip" data-tone={tone}><span aria-hidden="true">{mark}</span>{children}</li>
}

// What the revocation list says about the signer's certificate; nothing is shown when no list applies.
export function RevocationChip({ signature }) {
  const state = signature.revocation?.state
  if (state === 'revoked') return <Chip tone="bad" mark="✕">Chứng thư đã thu hồi ngày {fmtDate(signature.revocation.revokedAt)}</Chip>
  if (state === 'unknown') return <Chip tone="warn" mark="!">Chưa kiểm được danh sách thu hồi</Chip>
  return state === 'ok' ? <Chip tone="ok" mark="✓">Chứng thư chưa bị thu hồi</Chip> : null
}

// The signature block of an install: who signed, the chain up to the root, how long the certificate lasts.
// `signature` is the package's signature from GET /api/packages.
export function SignatureBlock({ signature }) {
  if (signature.status === 'dau-van-tay') {
    return (
      <div className="kho-sig">
        <p className="kho-label">Chữ ký</p>
        <p>Nhà phát hành ngoài gốc, tin bằng dấu vân tay <span className="kho-fp">{signature.fingerprint}</span></p>
      </div>
    )
  }
  return (
    <div className="kho-sig">
      <p className="kho-label">Chữ ký</p>
      <dl className="details">
        <dt>Ký bởi</dt><dd>{signature.cn}</dd>
        <dt>Chuỗi chứng thư</dt><dd>{signature.chain.join(' ← ')}</dd>
        <dt>Hiệu lực</dt><dd>Chứng thư còn hạn đến {fmtDate(signature.notAfter)}</dd>
      </dl>
      {/* The root of this instance is a simulation, so the chip is always shown on this path. */}
      <ul className="chips"><Chip tone="info" mark="◷">Gốc mô phỏng</Chip><RevocationChip signature={signature} /></ul>
    </div>
  )
}

// Asked before an install or a pull, so the designer sees who signed before anything runs.
// Same focus pattern as ConfirmDialog: focus in, Tab kept inside, Escape closes, focus back to the opener.
export function SignerConfirm({ p, verb, onConfirm, onClose }) {
  const box = useRef(null)
  useEffect(() => {
    const opener = document.activeElement
    box.current.focus()
    return () => opener?.focus?.()
  }, [])

  function onKeyDown(e) {
    if (e.key === 'Escape') return onClose()
    if (e.key !== 'Tab') return
    const items = [...box.current.querySelectorAll('button:not(:disabled)')]
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  return createPortal(
    <div className="kho-overlay">
      <div ref={box} className="kho-dialog" role="dialog" aria-modal="true" aria-labelledby="h-signer" tabIndex={-1} onKeyDown={onKeyDown}>
        <h3 id="h-signer">{verb} {p.name}</h3>
        <p className="doc-meta">{p.ref}</p>
        <SignatureBlock signature={p.signature} />
        <div className="actions">
          <button type="button" className="secondary" onClick={onClose}>Hủy</button>
          <button type="button" className="primary" onClick={onConfirm}>{verb}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
