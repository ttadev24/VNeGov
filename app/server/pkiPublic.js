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
const filesOf = (name, mount) => [
  [`${name}/crl`, { path: `${mount}/crl`, type: 'application/pkix-crl' }],
  [`${name}/ca.pem`, { path: `${mount}/ca/pem`, type: 'application/x-pem-file' }],
]

// A load limit for public requests, not a bound on how long a revoked certificate stays green:
// a reader keeps what it gets for hours. A CRL refresh asks with fresh, and so renews this copy.
const KEEP_MS = 30000

export function pkiPublic(bao, { id, mode }) {
  const files = new Map([...filesOf(id, 'pki'), ...(mode === 'goc' || mode === 'don' ? filesOf('root', 'pki-root') : [])])
  const kept = new Map()
  return async (name, { fresh = false } = {}) => {
    const file = files.get(name)
    if (!file) return null
    const hit = kept.get(name)
    if (!fresh && hit && Date.now() - hit.at < KEEP_MS) return hit.found
    const body = await bao.raw(file.path)
    const found = body && { type: file.type, body }
    kept.set(name, { found, at: Date.now() })
    return found
  }
}
