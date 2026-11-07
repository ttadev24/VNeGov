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
import { HttpError } from '../forms.js'

const PUBLIC_LIMIT = { rateLimit: { max: 60, timeWindow: '1 minute' } }

export default async function pkiRoutes(app, { pki }) {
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
