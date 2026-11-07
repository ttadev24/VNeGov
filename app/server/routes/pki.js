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
import { designerOnly } from '../designer.js'
import { HttpError } from '../forms.js'
import { listSigners, revokeSigner } from '../signer.js'

const PUBLIC_LIMIT = { rateLimit: { max: 60, timeWindow: '1 minute' } }

export default async function pkiRoutes(app, { pki, bao, crl }) {
  app.get('/api/pki/signers', designerOnly, () => listSigners(bao))

  app.post('/api/pki/revoke', designerOnly, async (req) => {
    const revoked = await revokeSigner(bao, req.body?.serial, { log: req.log })
    try {
      // Without this the cache keeps answering from the old list until its next refresh.
      await crl.refresh()
    } catch (err) {
      req.log.warn({ err }, 'CRL refresh after a revoke failed')
    }
    return revoked
  })

  app.get('/pki/:ca/:file', { config: PUBLIC_LIMIT }, async (req, reply) => {
    let found
    try {
      found = await pki(`${req.params.ca}/${req.params.file}`)
    } catch (err) {
      // A public route: a 4xx from OpenBao would otherwise reach the caller with its own text.
      req.log.error({ err }, 'reading the public PKI files failed')
      throw new HttpError(502, 'Chưa đọc được dữ liệu chứng thư')
    }
    if (!found) throw new HttpError(404, 'Không tìm thấy')
    return reply.type(found.type).send(found.body)
  })
}
