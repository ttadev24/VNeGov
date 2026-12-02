// ============================================================================
// VNeGov — Trợ Lý Thủ Tục Số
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
import { layoutFor, renderToKhai } from '../toKhai.js'

const CODE = /^[\w.-]{1,40}$/
const KEY = /^[\w.@-]{1,60}$/
const MAX_KEYS = 30
const MAX_VALUE = 200

const checkCode = (raw) => {
  if (typeof raw !== 'string' || !CODE.test(raw)) throw new HttpError(404, 'Không tìm thấy thủ tục')
  return raw
}

function checkValues(values) {
  if (values === null || typeof values !== 'object' || Array.isArray(values)) throw new HttpError(400, 'Thiếu các giá trị cần điền')
  const keys = Object.keys(values)
  if (keys.length > MAX_KEYS) throw new HttpError(400, `Tối đa ${MAX_KEYS} trường`)
  for (const key of keys) {
    if (!KEY.test(key)) throw new HttpError(400, 'Tên trường không hợp lệ')
    if (typeof values[key] !== 'string' || values[key].length > MAX_VALUE) throw new HttpError(400, `Mỗi giá trị tối đa ${MAX_VALUE} ký tự`)
  }
  return values
}

export default async function formRoutes(app, { gw, bffToken, getFile }) {
  // The values are personal data: they are rendered into the response and then dropped, never written or logged.
  app.post('/public/forms/:code/prefill', { bodyLimit: 32768, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = checkCode(req.params.code)
    const values = checkValues(req.body?.values)
    const [row] = await gw(await bffToken(), `/data/services?code=eq.${encodeURIComponent(code)}&status=eq.xuat-ban&select=jsonld`)
    if (!row) throw new HttpError(404, 'Không tìm thấy thủ tục')
    const bytes = await renderToKhai({ service: row.jsonld, layout: await layoutFor(row.jsonld), values })
    reply.header('Content-Type', 'application/pdf').header('Cache-Control', 'no-store')
      .header('Content-Disposition', `inline; filename="to-khai-${code}.pdf"`)
    return Buffer.from(bytes)
  })

  app.get('/public/forms/:code/blank', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = checkCode(req.params.code)
    const file = await getFile(`mau/${code}.pdf`)
    reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `inline; filename="mau-${code}.pdf"`)
    return Buffer.from(await file.arrayBuffer())
  })
}
