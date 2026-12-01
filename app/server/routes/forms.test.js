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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import Fastify from 'fastify'
import { HttpError } from '../forms.js'
import formRoutes from './forms.js'

const service = JSON.parse(readFileSync(new URL('../../data/services/1.004873.jsonld', import.meta.url), 'utf8'))
const skipFont = existsSync(process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf') ? false : 'no Vietnamese font'

async function build({ getFile } = {}) {
  const calls = { gw: [], putFile: [], getFile: [] }
  const gw = async (_svc, path, opts = {}) => {
    calls.gw.push({ path, ...opts })
    return path.includes('code=eq.1.004873') ? [{ jsonld: service }] : []
  }
  const guardedPut = async (...args) => calls.putFile.push(args)
  const app = Fastify()
  app.setErrorHandler((err, _req, reply) => reply.code(err.status ?? err.statusCode ?? 500).send({ message: err instanceof HttpError ? err.message : 'loi' }))
  await app.register(formRoutes, { gw, bffToken: async () => 't', putFile: guardedPut, getFile: getFile ?? (async (key) => { calls.getFile.push(key); return new Response('%PDF-blank') }) })
  return { app, calls }
}
const post = (app, code, body) => app.inject({ method: 'POST', url: `/public/forms/${code}/prefill`, payload: body })

test('prefill rejects 31 keys', async () => {
  const { app } = await build()
  const values = Object.fromEntries(Array.from({ length: 31 }, (_, i) => [`k${i}`, 'x']))
  const res = await post(app, '1.004873', { values })
  assert.equal(res.statusCode, 400)
})

test('prefill accepts 30 keys and rejects a 201-character value, a non-string value and a bad key', async () => {
  const { app } = await build()
  const thirty = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${i}`, 'x']))
  assert.notEqual((await post(app, '1.004873', { values: thirty })).statusCode, 400)
  assert.equal((await post(app, '1.004873', { values: { holderName: 'a'.repeat(201) } })).statusCode, 400)
  assert.equal((await post(app, '1.004873', { values: { holderName: 5 } })).statusCode, 400)
  assert.equal((await post(app, '1.004873', { values: { 'a b': 'x' } })).statusCode, 400)
  assert.equal((await post(app, '1.004873', {})).statusCode, 400)
})

test('prefill answers 404 for an unknown procedure', async () => {
  const { app } = await build()
  assert.equal((await post(app, '9.999999', { values: {} })).statusCode, 404)
})

test('prefill returns a PDF and writes nothing', { skip: skipFont }, async () => {
  const { app, calls } = await build()
  const res = await post(app, '1.004873', { values: { holderName: 'Nguyễn Văn Á' } })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['content-type'], 'application/pdf')
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.equal(res.rawPayload.subarray(0, 4).toString(), '%PDF')
  assert.equal(calls.putFile.length, 0)
  assert.equal(calls.getFile.length, 0)
  // The gateway is read once, for the procedure; no write and no value in any call.
  assert.deepEqual(calls.gw.map((c) => c.method ?? 'GET'), ['GET'])
  assert.ok(!JSON.stringify(calls.gw).includes('Nguyễn'))
})

test('prefill with no values returns the blank form as a PDF, which the sheet offers as "Tải tờ khai"', { skip: skipFont }, async () => {
  const { app } = await build()
  const res = await post(app, '1.004873', { values: {} })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['content-type'], 'application/pdf')
  assert.equal(res.rawPayload.subarray(0, 4).toString(), '%PDF')
})

test('blank reads mau/<code>.pdf from object storage', async () => {
  const { app, calls } = await build()
  const res = await app.inject({ method: 'GET', url: '/public/forms/1.004873/blank' })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['content-type'], 'application/pdf')
  assert.equal(res.body, '%PDF-blank')
  assert.deepEqual(calls.getFile, ['mau/1.004873.pdf'])
})

test('blank passes a missing template on as 404 and refuses a path-like code', async () => {
  const { app } = await build({ getFile: async () => { throw new HttpError(404, 'Không tìm thấy tệp') } })
  assert.equal((await app.inject({ method: 'GET', url: '/public/forms/1.004873/blank' })).statusCode, 404)
  assert.equal((await app.inject({ method: 'GET', url: '/public/forms/..%2Fx/blank' })).statusCode, 404)
})
