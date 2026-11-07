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
import { sha256Hex } from '../documents.js'
import { issuedBeforeSigning, notChecked, tampered, verifyPdf } from '../pades.js'

const enc = encodeURIComponent
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FILE_NAME = /^[\p{L}\p{N}_-][\p{L}\p{N}._-]{0,99}$/u

export default async function documentRoutes(app, { gw, bffToken, putFile, getFile, trust }) {
  // Whatever goes wrong while checking is "not checked", a warning that is never shown as valid.
  // A revocation source that fails gets the same treatment inside verifyPdf: no data, not a failed check.
  async function checkSignature(pdf, log) {
    try {
      return await verifyPdf(pdf, {
        root: trust.root,
        revocationOf: async (...args) => {
          try {
            return await trust.revocationOf(...args)
          } catch (err) {
            log.warn({ err }, 'revocation source failed')
            return { status: 'chua-kiem' }
          }
        },
      })
    } catch (err) {
      log.warn({ err }, 'signature could not be checked')
      return notChecked()
    }
  }

  // A file with no signature whose hash is the ledger's was issued before signing existed: a warning, not a forgery.
  const olderThanSigning = (signature) => (signature.integrity === 'khong-co-chu-ky' ? issuedBeforeSigning() : signature)

  const verifyDocument = async (id) => gw(await bffToken(), '/data/rpc/verify_document', { method: 'POST', body: { p: { id } } })

  // Issued documents. Users read the list through the document_list view (filer: own, officer: own ward);
  // writes go through the ledger RPCs.
  app.get('/api/documents', async (req) => gw(req.user.token, '/data/document_list?order=issued_at.desc'))

  // Public: no login. verify_document returns only the abbreviated holder name.
  app.get('/public/verify/:id', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    if (!UUID.test(req.params.id)) return { status: 'khong-ton-tai' }
    const id = req.params.id.toLowerCase()
    const doc = await verifyDocument(id)
    if (doc.status === 'khong-ton-tai') return doc
    // The ledger answer stands even when the stored file cannot be read.
    let pdf
    try {
      pdf = Buffer.from(await (await getFile(`documents/${id}.pdf`)).arrayBuffer())
    } catch (err) {
      req.log.warn({ err, id }, 'stored PDF could not be read')
      return { ...doc, signature: notChecked() }
    }
    // Bytes other than the ledger's are not the issued document, whoever signed them.
    if (sha256Hex(pdf) !== doc.pdf_sha256) return { ...doc, signature: tampered() }
    return { ...doc, signature: olderThanSigning(await checkSignature(pdf, req.log)) }
  })

  // The file is checked and dropped: nothing in it is stored or logged. Anyone may ask, so it is rate limited.
  app.post('/public/verify-pdf', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'Hãy gửi một tệp PDF, tối đa 10 MB')
    const signature = await checkSignature(req.body, req.log)
    // The finished check stands even when the ledger cannot be asked: the answer then says "not in the ledger".
    try {
      const [hit] = await gw(await bffToken(), `/data/documents?pdf_sha256=eq.${sha256Hex(req.body)}&select=id`)
      if (!hit) return { signature, inLedger: false, ledger: null }
      return { signature: olderThanSigning(signature), inLedger: true, ledger: await verifyDocument(hit.id) }
    } catch (err) {
      req.log.warn({ err }, 'ledger lookup failed')
      return { signature, inLedger: false, ledger: null }
    }
  })

  for (const path of ['/v', '/v/']) app.get(path, (_req, reply) => reply.sendFile('v.html'))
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
