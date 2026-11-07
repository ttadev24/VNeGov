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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { PDFDocument } from 'pdf-lib'
import { buildApp } from '../index.js'
import { addSignaturePlaceholder, signPdf } from '../pades.js'
import { makeTree, signerOf } from '../testPki.js'
import { noRevocationData } from '../trust.js'

const NOW = new Date()
const tree = await makeTree({ now: NOW })
const sha = (pdf) => createHash('sha256').update(pdf).digest('hex')

async function signedBy(ca, ward, name) {
  const doc = await PDFDocument.create()
  doc.addPage([595, 842])
  addSignaturePlaceholder(doc, { signerName: `UBND ${name}`, location: name, signedAt: NOW, rect: [40, 40, 240, 100] })
  return signPdf(Buffer.from(await doc.save()), signerOf(ward, ca), { signedAt: NOW })
}

const dongNaiPdf = await signedBy(tree.dongNai.ca, tree.ward('dong-nai', '75000', 'Phường Trấn Biên'), 'Phường Trấn Biên')
const hcmPdf = await signedBy(tree.hcm.ca, tree.ward('hcm', '26740', 'Phường Sài Gòn'), 'Phường Sài Gòn')
const LEDGER = { status: 'hop-le', holder: 'Nguyễn T. Á. T.', ward_name: 'Phường Sài Gòn', service_name: 'Giấy xác nhận' }
const ID = '0b1c2d3e-0000-4000-8000-000000000001'
const asFile = (pdf) => ({ arrayBuffer: async () => pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.length) })

async function setup(t, { revocationOf = noRevocationData, getFile } = {}) {
  const calls = []
  const stored = []
  const app = await buildApp({
    logger: false,
    verifyUser: async () => { throw new Error('the public routes never ask who you are') },
    bffToken: async () => 'service',
    gw: async (_token, path, opts = {}) => {
      calls.push(path)
      if (path.startsWith('/data/documents?')) return path.includes(sha(hcmPdf)) ? [{ id: ID }] : []
      if (path === '/data/rpc/verify_document') return opts.body.p.id === ID ? LEDGER : { status: 'khong-ton-tai' }
      throw new Error(`unexpected ${path}`)
    },
    putFile: async (...args) => { stored.push(args) },
    getFile,
    trust: { root: tree.root.cert, revocationOf },
  })
  t.after(() => app.close())
  const post = (payload) => app.inject({ method: 'POST', url: '/public/verify-pdf', headers: { 'content-type': 'application/pdf' }, payload })
  return { app, post, calls, stored }
}

test('a PDF signed in another province under the same root verifies and is not in this ledger', async (t) => {
  const { post } = await setup(t)
  const { signature, inLedger, ledger } = (await post(dongNaiPdf)).json()
  assert.deepEqual([signature.integrity, signature.trusted, inLedger, ledger, signature.label], ['nguyen-ven', true, false, null, 'Gốc tin cậy mô phỏng'])
  assert.deepEqual([signature.signer.name, signature.signer.ward, signature.signer.province], ['UBND Phường Trấn Biên', '75000', 'Tỉnh Đồng Nai (mô phỏng)'])
})

test('one byte changed answers bi-sua with the message', async (t) => {
  const { post } = await setup(t)
  const changed = Buffer.from(hcmPdf)
  changed[10] ^= 1
  const { signature, inLedger } = (await post(changed)).json()
  assert.deepEqual([signature.integrity, signature.messages, signature.verdict, inLedger], ['bi-sua', ['Tài liệu đã bị sửa sau khi ký'], 'khong-hop-le', false])
})

test('a PDF of this ledger brings its status and only the abbreviated holder', async (t) => {
  const { post, calls } = await setup(t)
  const res = (await post(hcmPdf)).json()
  assert.deepEqual([res.inLedger, res.ledger], [true, LEDGER])
  assert.deepEqual(calls, [`/data/documents?pdf_sha256=eq.${sha(hcmPdf)}&select=id`, '/data/rpc/verify_document'])
})

test('the upload is never stored', async (t) => {
  const { post, stored } = await setup(t)
  await post(hcmPdf)
  await post(dongNaiPdf)
  assert.deepEqual(stored, [])
})

test('over 10 MB answers 413 and the eleventh call in a minute answers 429', async (t) => {
  const { post } = await setup(t)
  assert.equal((await post(Buffer.alloc(10 * 1024 * 1024 + 1))).statusCode, 413)
  const small = Buffer.from('%PDF-1.7\n')
  const codes = []
  for (let i = 0; i < 9; i++) codes.push((await post(small)).statusCode)
  assert.deepEqual(codes, Array(9).fill(200))
  assert.equal((await post(small)).statusCode, 429)
})

test('with no revocation data the answer is a warning, never hop-le', async (t) => {
  const { post } = await setup(t)
  const { signature } = (await post(hcmPdf)).json()
  assert.deepEqual([signature.verdict, signature.revocation.status, signature.messages], ['canh-bao', 'chua-kiem', ['Chưa kiểm được thu hồi']])
})

test('a revocation source that fails answers the same warning, not an error', async (t) => {
  const { post } = await setup(t, { revocationOf: async () => { throw new Error('connect ECONNREFUSED 10.0.0.9:8200') } })
  const res = await post(hcmPdf)
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().signature.verdict, 'canh-bao')
  assert.doesNotMatch(res.body, /ECONNREFUSED/)
})

test('a revoked certificate without a date still answers khong-hop-le and names no false date', async (t) => {
  const { post } = await setup(t, { revocationOf: async () => ({ status: 'thu-hoi' }) })
  const { signature } = (await post(hcmPdf)).json()
  assert.deepEqual([signature.verdict, signature.messages], ['khong-hop-le', ['Chứng thư đã bị thu hồi']])
})

test('verify/:id carries the signature of the stored PDF', async (t) => {
  const asked = []
  const { app } = await setup(t, { getFile: async (key) => (asked.push(key), asFile(hcmPdf)) })
  const res = (await app.inject({ method: 'GET', url: `/public/verify/${ID}` })).json()
  assert.deepEqual([res.status, res.signature.integrity, res.signature.trusted, asked], ['hop-le', 'nguyen-ven', true, [`documents/${ID}.pdf`]])
})

test('verify/:id answers a missing stored PDF with no signature, and an unknown id without reading one', async (t) => {
  const asked = []
  const { app } = await setup(t, { getFile: async (key) => { asked.push(key); throw new Error('NoSuchKey') } })
  const missing = await app.inject({ method: 'GET', url: `/public/verify/${ID}` })
  assert.deepEqual([missing.statusCode, missing.json().status, missing.json().signature], [200, 'hop-le', null])
  const unknown = (await app.inject({ method: 'GET', url: '/public/verify/ffffffff-0000-4000-8000-000000000001' })).json()
  assert.deepEqual([unknown, asked.length], [{ status: 'khong-ton-tai' }, 1])
})

test('GET /v answers the page without login', { skip: !existsSync(new URL('../../web/out/v.html', import.meta.url)) && 'app/web/out not built' }, async (t) => {
  const { app } = await setup(t)
  for (const url of ['/v', '/v/']) assert.equal((await app.inject({ method: 'GET', url })).statusCode, 200)
})
