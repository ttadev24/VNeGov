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
import { openBaoCrl } from '../crl.js'
import { ownsRoot } from '../pki.js'

const NOT_READY = { error: 'Hạ tầng chữ ký chưa sẵn sàng' }

// app.pki is filled once the certificate tree is built at start-up, so it is read per request.
export default async function pkiRoutes(app, { fetch: doFetch } = {}) {
  const limit = { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }
  const serve = (pick, filename) => async (_req, reply) => {
    if (!app.pki) return reply.code(503).send(NOT_READY)
    return reply.type('application/x-pem-file').header('Content-Disposition', `attachment; filename="${filename}"`).send(pick(app.pki))
  }
  app.get('/pki/goc.crt', limit, serve((pki) => pki.rootPems[0], 'goc-vnegov-mo-phong.crt'))
  app.get('/pki/tinh.crt', limit, serve((pki) => pki.provinceCa.certPem, 'tinh-vnegov.crt'))

  // The lists other instances read to see what was revoked here (the addresses are in the certificates this instance issues).
  const serveCrl = (mount, owner) => async (_req, reply) => {
    if (!owner()) return reply.code(404).send({ error: 'Instance này không giữ danh sách này' })
    try {
      const der = await openBaoCrl(mount, { fetch: doFetch })
      return reply.type('application/pkix-crl').send(der)
    } catch (e) {
      app.log.error({ err: e.message }, 'could not read a CRL from OpenBao')
      return reply.code(503).send(NOT_READY)
    }
  }
  app.get('/pki/crl/tinh.crl', limit, serveCrl('pki-tinh', () => true))
  app.get('/pki/crl/goc.crl', limit, serveCrl('pki-root', () => ownsRoot(process.env)))
}
