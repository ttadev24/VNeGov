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
import { api } from '../../../lib/api.js'
import { fmtDate } from '../../../lib/helpers.js'

const STATUS = {
  'hieu-luc': ['ok', '✓', 'Còn hiệu lực'],
  'sap-het-han': ['warn', '!', 'Sắp hết hạn'],
  'het-han': ['bad', '✕', 'Đã hết hạn'],
  'da-thu-hoi': ['bad', '✕', 'Đã thu hồi'],
}
const PACKAGE_ONLY = 'Chứng thư ký gói chỉ thu hồi được bằng scripts/pki-revoke.sh'

// What the designer reads before a ward's certificate is revoked; a revoke cannot tell a paper signed before it from one signed after.
export const revokeSpec = (s) => ({
  title: `Thu hồi chứng thư của ${s.name}`,
  meta: `Số sê-ri ${s.serial}`,
  lines: [
    `Mọi giấy mà ${s.name} đã ký sẽ hiện "chứng thư đã bị thu hồi", không phân biệt giấy ký trước hay sau lúc thu hồi.`,
    'Giấy mới của phường này sẽ được ký bằng một chứng thư mới. Việc thu hồi không hoàn tác được.',
  ],
  label: 'Thu hồi',
  danger: true,
  request: () => api('/pki/revoke', { method: 'POST', body: { serial: s.serial } }),
  // The revoke stands when the CRL could not be rebuilt, but the public list is stale until it is. The script needs a
  // .env.<id>, so it is named only for the multi-instance case; OpenBao accepts the repeated revoke it starts with.
  done: ({ crlRotated }) => (crlRotated
    ? `Đã thu hồi chứng thư của ${s.name}.`
    : 'Đã thu hồi, nhưng CRL chưa được phát lại nên nơi khác chưa thấy việc thu hồi. OpenBao tự phát lại CRL trước khi bản cũ hết hạn, hãy thử lại sau. Khi chạy nhiều instance, chạy scripts/pki-revoke.sh <id> với số sê-ri này để phát lại ngay.'),
})

export default function Signers({ signers, failed, error, retry, busy, onRevoke }) {
  if (!signers) {
    if (!failed) return <div aria-busy="true" aria-label="Đang tải">{[0, 1, 2].map((i) => <div key={i} className="row kho-skeleton" />)}</div>
    return (
      <>
        {error && <div className="error" role="alert"><p>{error}</p></div>}
        <p><button type="button" className="secondary" onClick={retry}>Thử lại</button></p>
      </>
    )
  }
  return (
    <>
      <ul className="chips kho-chips">
        <li className="chip kho-chip" data-tone="info"><span aria-hidden="true">◇</span>Gốc tin cậy mô phỏng</li>
      </ul>
      <p className="lead">Người ký đang giữ trong OpenBao của instance này. Người ký phường được cấp lại khi hết hạn hoặc bị thu hồi.</p>
      {signers.length === 0 && <p className="status kho-empty">Chưa có người ký nào: chứng thư được cấp lần đầu khi cần.</p>}
      <ul className="kho-list">
        {signers.map((s) => {
          const [tone, mark, text] = STATUS[s.status]
          return (
            <li key={s.serial} className="row">
              <div>
                <h3>{s.name}</h3>
                <p className="doc-meta">{s.kind === 'goi' ? 'Ký gói thủ tục' : `Ký giấy · phường ${s.ward}`}</p>
                {/* In full: scripts/pki-revoke.sh takes the serial from here. */}
                <p className="doc-meta kho-url">Số sê-ri {s.serial}</p>
                <p className="doc-meta">Hết hạn ngày {fmtDate(s.notAfter)}{s.revokedAt ? ` · Thu hồi ngày ${fmtDate(s.revokedAt)}` : ''}</p>
                <ul className="chips kho-chips">
                  <li className="chip kho-chip" data-tone={tone}><span aria-hidden="true">{mark}</span>{text}</li>
                </ul>
                {s.kind === 'goi' && <p className="doc-meta">{PACKAGE_ONLY}</p>}
              </div>
              {s.kind === 'giay' && s.status !== 'da-thu-hoi' && (
                <div className="kho-row-actions">
                  <button type="button" className="secondary danger" disabled={busy} aria-label={`Thu hồi chứng thư của ${s.name}`} onClick={() => onRevoke(s)}>Thu hồi</button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
