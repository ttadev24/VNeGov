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
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { createSigner } from '../speechToken.js'

const NOW = new Date('2026-11-06T09:00:00Z')
const SERVICE = { code: '1.001193', name: 'Đăng ký khai sinh', jurisdiction: 'noi-cu-tru', process_key: 'svc-1-001193',
  jsonld: { documentsRequired: [{ name: 'Tờ khai', required: true }], offers: { price: 0 }, processingTime: 'P1D' } }
const chuyenVien = { username: 'chuyenvien.an', name: 'Phạm Quốc An', roles: ['chuyen-vien-so'], token: 'user' }

async function fixture(t, options = {}) {
  const state = { areaPaths: [], user: { username: 'lanhdao.so', name: 'Đặng Hồng Nhung', roles: ['lanh-dao-so'], token: 'user' }, ...options }
  const app = await buildApp({ logger: options.logger ?? false, now: () => NOW,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return state.user },
    bffToken: async () => 'service',
    signer: options.signer,
    status: options.status,
    gw: async (_token, path) => {
      if (path.startsWith('/data/services?')) return [SERVICE]
      if (path.startsWith('/data/areas?select=code,name')) { state.areaPaths.push(path); return state.areas ?? [] }
      throw new Error(`Unexpected gateway request: ${path}`)
    },
  })
  t.after(() => app.close())
  const call = (url, payload, method = 'POST') => app.inject({ method, url, headers: { authorization: 'Bearer test' }, ...(payload === undefined ? {} : { payload }) })
  return { app, state, call }
}

test('/api/me returns the name and the roles of the staff member, and needs a login', async (t) => {
  const { app, state, call } = await fixture(t)
  assert.equal((await app.inject({ method: 'GET', url: '/api/me' })).statusCode, 401)
  state.user = chuyenVien
  assert.deepEqual((await call('/api/me', undefined, 'GET')).json(), { username: 'chuyenvien.an', name: 'Phạm Quốc An', roles: ['chuyen-vien-so'] })
})

const filing = { serviceCode: SERVICE.code, wardCode: '26740', values: { kind: 'a', title: 'Hồ sơ thử' } }

test('the public service list carries the summary and no form', async (t) => {
  const { app } = await fixture(t)
  const [pub] = (await app.inject({ method: 'GET', url: '/public/services' })).json()
  assert.equal(pub.code, '1.001193')
  assert.equal('form' in pub, false)
})

test('public instance names the province and its short code, and needs no login', async (t) => {
  const { app } = await fixture(t)
  const res = await app.inject({ method: 'GET', url: '/public/instance' })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { id: 'hcm', code: 'HCM', place: 'TP. Hồ Chí Minh' })
})

test('an old QR at / is sent to /hoi-dap with its parameters', async (t) => {
  const { app } = await fixture(t)
  const res = await app.inject({ method: 'GET', url: '/?cao-tuoi=1' })
  assert.equal(res.statusCode, 302)
  assert.equal(res.headers.location, '/hoi-dap?cao-tuoi=1')
})

test('/?chu-lon is sent to /hoi-dap with its parameters too', async (t) => {
  const { app } = await fixture(t)
  const res = await app.inject({ method: 'GET', url: '/?chu-lon=1&x=2' })
  assert.equal(res.statusCode, 302)
  assert.equal(res.headers.location, '/hoi-dap?chu-lon=1&x=2')
})

test('the short code comes from INSTANCE_SHORT_CODE when set', async (t) => {
  t.after(() => { delete process.env.INSTANCE_SHORT_CODE; delete process.env.INSTANCE_ID })
  process.env.INSTANCE_ID = 'dong-nai'
  process.env.INSTANCE_SHORT_CODE = 'ĐN'
  const { app } = await fixture(t)
  assert.equal((await app.inject({ method: 'GET', url: '/public/instance' })).json().code, 'ĐN')
})

test('public status answers without login and passes the checked states through', async (t) => {
  const body = { checkedAt: '2026-11-10T13:00:00.000Z', services: [{ id: 'database', name: 'Cơ sở dữ liệu', state: 'up' }], sources: [] }
  const { app } = await fixture(t, { status: { read: async () => body } })
  const res = await app.inject({ method: 'GET', url: '/public/status' })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.deepEqual(res.json(), body)
})

test('public assistant names the provider and model the assistant answers with, without login', async (t) => {
  const keys = ['LLM_PROVIDER', 'ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL', 'PAPER_PROVIDER', 'PAPER_MAX_FILES', 'SMTP_HOST', 'SMTP_USER', 'MAIL_FROM']
  const was = Object.fromEntries(keys.map((k) => [k, process.env[k]]))
  t.after(() => { for (const [k, v] of Object.entries(was)) { if (v === undefined) delete process.env[k]; else process.env[k] = v } })
  for (const k of keys) delete process.env[k]
  const { app } = await fixture(t)
  const read = () => app.inject({ method: 'GET', url: '/public/assistant' })
  const res = await read()
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.deepEqual(res.json(), { provider: 'ollama', model: process.env.LLM_MODEL ?? 'qwen3:4b-instruct', paperCloud: false, paperMaxFiles: 4, mailOn: false })
  process.env.LLM_PROVIDER = 'anthropic'
  assert.equal((await read()).json().provider, 'ollama', 'no key: Ollama')
  process.env.PAPER_PROVIDER = 'local'
  process.env.ANTHROPIC_API_KEY = 'test-key'
  assert.deepEqual((await read()).json(), { provider: 'anthropic', model: 'claude-haiku-5-5', paperCloud: false, paperMaxFiles: 4, mailOn: false })
  delete process.env.PAPER_PROVIDER
  process.env.PAPER_MAX_FILES = '6'
  const paper = (await read()).json()
  assert.equal(paper.paperCloud, true)
  assert.equal(paper.paperMaxFiles, 6)
})

test('public areas are sorted by name, carry their centre, need no login, and are cached once non-empty', async (t) => {
  const { app, state } = await fixture(t, { areas: [{ code: '2', name: 'Phường 10', lat: 10.5, lon: 106.7, extra: 1 }, { code: '1', name: 'Phường 2', lat: null, lon: '106' },
    { code: '3', name: 'Phường Bến Nghé', lat: 10.77, lon: 106.70 }] })
  const res = await app.inject({ method: 'GET', url: '/public/areas' })
  assert.deepEqual(res.json(), [{ code: '1', name: 'Phường 2', lat: null, lon: null }, { code: '2', name: 'Phường 10', lat: 10.5, lon: 106.7 },
    { code: '3', name: 'Phường Bến Nghé', lat: 10.77, lon: 106.70 }])
  assert.deepEqual(state.areaPaths, ['/data/areas?select=code,name,lat,lon'])
  state.areas = []
  assert.equal((await app.inject({ method: 'GET', url: '/public/areas' })).json().length, 3)
})

test('there is still no way to have text of one\'s own spoken', async (t) => {
  const { app } = await fixture(t, { signer: createSigner() })
  for (const url of ['/public/speech/Xin%20chao', '/public/speech/abc.def']) assert.equal((await app.inject({ method: 'GET', url })).statusCode, 404, url)
})
