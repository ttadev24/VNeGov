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
import { randomUUID } from 'node:crypto'
import { HttpError } from '../forms.js'
import { verifyPdf } from '../padesVerify.js'

const enc = encodeURIComponent
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FILE_NAME = /^[\p{L}\p{N}_-][\p{L}\p{N}._-]{0,99}$/u

export default async function documentRoutes(app, { gw, bffToken, putFile, getFile, crl }) {
  // Issued documents. Users read the list through the document_list view (filer: own, officer: own ward);
  // writes go through the ledger RPCs.
  app.get('/api/documents', async (req) => gw(req.user.token, '/data/document_list?order=issued_at.desc'))

  // Public: no login. verify_document returns only the abbreviated holder name.
  app.get('/public/verify/:id', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    if (!UUID.test(req.params.id)) return { status: 'khong-ton-tai' }
    return gw(await bffToken(), '/data/rpc/verify_document', { method: 'POST', body: { p: { id: req.params.id } } })
  })

  // Public "Kiểm tệp PDF": the signatures alone decide, nothing is stored or looked up. The upload is untrusted data.
  app.post('/public/verify-pdf', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    const maxMb = Number(process.env.VERIFY_PDF_MAX_MB) > 0 ? Number(process.env.VERIFY_PDF_MAX_MB) : 5
    const pdf = req.body
    if (!Buffer.isBuffer(pdf) || pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new HttpError(400, `Hãy gửi một tệp PDF (tối đa ${maxMb} MB)`)
    if (pdf.length > maxMb * 1024 * 1024) throw new HttpError(413, `Tệp quá lớn, tối đa ${maxMb} MB`)
    if (!app.pki) throw new HttpError(503, 'Hạ tầng chữ ký chưa sẵn sàng')
    return verifyPdf(pdf, { rootPems: app.pki.rootPems, revocationOf: crl?.check })
  })

  app.get('/v/:id', (_req, reply) => reply.sendFile('v.html'))

  async function visibleDocument(user, id) {
    const [doc] = UUID.test(id) ? await gw(user.token, `/data/document_list?id=eq.${id}`) : []
    if (!doc) throw new HttpError(404, 'Không tìm thấy giấy')
    return doc
  }

  app.get('/api/documents/:id/pdf', async (req, reply) => {
    const doc = await visibleDocument(req.user, req.params.id)
    const res = await getFile(`documents/${doc.id}.pdf`)
    reply.header('Content-Type', 'application/pdf')
    return reply.send(Buffer.from(await res.arrayBuffer()))
  })

  app.post('/api/documents/:id/revoke', async (req) => {
    if (!req.user.roles.includes('officer')) throw new HttpError(403, 'Chỉ cán bộ được thu hồi giấy')
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : ''
    if (!reason || reason.length > 500) throw new HttpError(400, 'Hãy nhập lý do thu hồi (tối đa 500 ký tự)')
    const doc = await visibleDocument(req.user, req.params.id)
    if (doc.status === 'da-thu-hoi') throw new HttpError(409, 'Giấy này đã bị thu hồi')
    try {
      await gw(await bffToken(), '/data/rpc/revoke_document', { method: 'POST', body: { p: { id: doc.id, reason, actor: req.user.username } } })
    } catch (e) {
      // Another officer revoked it between the check above and the call.
      if (String(e.detail ?? '').includes('đã bị thu hồi')) throw new HttpError(409, 'Giấy này đã bị thu hồi')
      throw e
    }
    return { ok: true }
  })

  app.post('/api/files', async (req) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'Chỉ nhận PDF, PNG, JPEG hoặc TXT, tối đa 10 MB')
    let name = String(req.headers['x-file-name'] ?? 'tep')
    try { name = decodeURIComponent(name) } catch { /* keep the raw header; it is sanitised below */ }
    name = name.replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 100)
    if (!FILE_NAME.test(name)) name = `_${name}`.slice(0, 100) // never a leading dot, so no name is "." or ".."
    const key = `${randomUUID()}/${name}`
    await putFile(key, req.body, req.headers['content-type'])
    return { key }
  })

  // shortcut: anyone signed in who knows the random key can download; check the owning request when files get sensitive.
  app.get('/api/files/:id/:name', async (req, reply) => {
    // Only keys made by the upload above: a UUID and a name with no leading dot. That rules out ".", ".." and decoded
    // "/", so a request cannot reach the bucket listing or documents/ (issued PDFs go through /api/documents/:id/pdf).
    if (!UUID.test(req.params.id) || !FILE_NAME.test(req.params.name)) throw new HttpError(404, 'Không tìm thấy tệp')
    const res = await getFile(`${enc(req.params.id)}/${enc(req.params.name)}`)
    reply.header('Content-Type', res.headers.get('content-type') ?? 'application/octet-stream')
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('Content-Disposition', 'attachment')
    return reply.send(Buffer.from(await res.arrayBuffer()))
  })
}
