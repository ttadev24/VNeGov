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

import { createSigner, ensureLeaf } from './pki.js'
import { signPdf } from './pades.js'

// Keys and certificates for signing a certificate PDF, created on first use: 168 wards and every approving officer
// are not provisioned in advance (design mục 4, "chứng thư lá cấp lười"). The keys stay in OpenBao transit.
const part = (text) => String(text).replace(/[^a-zA-Z0-9_-]/g, '_')

export function createDocumentSigner({ vault, instanceId, pki, deps = { ensureLeaf, createSigner, signPdf } }) {
  const signerFor = async ({ key, cn, uri, ttl }) => {
    const leaf = await deps.ensureLeaf(vault, { key, mount: 'pki-tinh', cn, uri, ttl })
    return deps.createSigner(vault, { key, leaf, rootPems: pki().rootPems })
  }
  // The person with authority signs first, then the agency (Nghị định 30/2020/NĐ-CP, Điều 5).
  return async ({ pdf, approver, ward, signedAt }) => {
    const person = await signerFor({
      key: `nguoi-ky-${instanceId}-${part(approver.username)}`, cn: approver.name, ttl: '8760h',
      uri: `urn:vnegov:nguoi-ky:${instanceId}:${approver.username}`,
    })
    const agency = await signerFor({
      key: `co-quan-${instanceId}-${part(ward.code)}`, cn: `UBND ${ward.name}`, ttl: '17520h',
      uri: `urn:vnegov:co-quan:${instanceId}:${ward.code}`,
    })
    return deps.signPdf(pdf, { person, agency, agencyName: `UBND ${ward.name}`, signedAt })
  }
}
