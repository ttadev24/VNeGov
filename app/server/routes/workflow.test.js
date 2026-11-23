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
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { readerConfig } from '../readerLlm.js'
import { ReadError } from '../readErrors.js'
import { contentHash } from '../knowledge.js'

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const QT5 = readFileSync(new URL('../../eval/docs/qt5-khai-sinh-o-gop.docx', import.meta.url))
const ndjson = (body) => body.trim().split('\n').map((l) => JSON.parse(l))
const CODE = '2.000528'
const TOO_LONG = 'Tài liệu quá dài. Hãy chọn tệp của đúng quy trình cần phác.'

// PostgREST in miniature: `col=eq.v` and `col=neq.v` filters, limit, select ignored. A second open quy-trinh draft is a 23505.
function fakeGateway(tables) {
  return async (_token, path, opts = {}) => {
    const method = opts.method ?? 'GET'
    const [, table, query] = /^\/data\/(\w+)\??(.*)$/.exec(path)
    tables[table] ??= []
    if (method === 'POST') {
      const row = structuredClone(opts.body)
      if (table === 'workflow_sources' && tables[table].some((r) => r.sha256 === row.sha256)) return null
      if (table === 'drafts') {
        if (tables[table].some((r) => r.kind === 'quy-trinh' && r.ref === row.ref && r.status !== 'da-duyet')) {
          throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST /data/drafts -> 409 {"code":"23505"}' })
        }
        Object.assign(row, { id: randomUUID(), status: 'nhap', created_at: 'now', updated_at: 'now' })
      }
      tables[table].push(row)
      return [row]
    }
    const filters = query.split('&').map((q) => /^(\w+)=(eq|neq|in)\.(.*)$/.exec(q)).filter(Boolean).map(([, k, op, v]) => [k, op, decodeURIComponent(v)])
    const hits = tables[table].filter((row) => filters.every(([k, op, v]) => (op === 'in' ? v.slice(1, -1).split(',').includes(String(row[k])) : (String(row[k]) === v) === (op === 'eq'))))
    const limit = /(?:^|&)limit=(\d+)/.exec(query)
    return limit ? hits.slice(0, Number(limit[1])) : hits
  }
}

// A sketchChat that streams `answer`, or throws it when it is an Error; `answer` may be a function of the calls so far.
function fakeChat(answer) {
  const calls = []
  const chat = async (messages, opts) => {
    calls.push({ messages, ...opts })
    const text = typeof answer === 'function' ? answer(calls) : answer
    if (text instanceof Error) throw text
    for (let i = 0; i < text.length; i += 9) opts.onContent(text.slice(i, i + 9))
    return { content: text, model: 'fake', provider: 'anthropic', seconds: 2 }
  }
  return { chat, calls }
}

async function setup(t, { chat = fakeChat('{"steps":[]}').chat, env = {} } = {}) {
  const tables = {}
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => {
      const username = header.replace('Bearer ', '')
      return { username, roles: username === 'dan' ? [] : username === 'lanhdao' ? ['lanh-dao-so'] : ['chuyen-vien-so'], token: 'user' }
    },
    bffToken: async () => 'service',
    gw: fakeGateway(tables),
    putFile: async () => {},
    sketchChat: chat,
    env,
    readerConfig: readerConfig({}),
  })
  t.after(() => app.close())
  const call = (method, url, { user = 'quantri', body, type = 'application/json', headers = {} } = {}) => app.inject({
    method, url, headers: { authorization: `Bearer ${user}`, ...(body === undefined ? {} : { 'content-type': type }), ...headers },
    payload: body === undefined || type !== 'application/json' ? body : JSON.stringify(body),
  })
  const upload = (body = QT5, type = DOCX, user = 'quantri') => call('POST', `/api/designer/services/${CODE}/workflow/sources`, { body, type, user, headers: { 'x-file-name': encodeURIComponent('QT5.docx') } })
  return { call, upload, tables }
}

const sketchUrl = `/api/designer/services/${CODE}/workflow/sketch`
const reviseUrl = `/api/designer/services/${CODE}/workflow/revise`

// Steps quoting the rows of the uploaded file word for word, so the checks on the quote pass.
const stepsFrom = (lines) => {
  const rows = lines.filter((l) => l.text.includes(' | ')).slice(0, 2)
  return rows.map((l, i) => ({
    id: `b${i + 1}`, title: `Bước ${i + 1}`, lane: l.text.split(' | ')[2] ?? 'Cán bộ', kind: i === 0 ? 'start' : 'end',
    next: i === 0 ? [{ to: 'b2' }] : [], source: 's1', quote: l.text,
  }))
}

test('a file with a renamed extension is 415, an empty one 400, a good one is stored once', async (t) => {
  const { upload, tables } = await setup(t)
  assert.equal((await upload(Buffer.from('not a pdf at all'), 'application/pdf')).statusCode, 415)
  assert.equal((await upload(Buffer.from('plain text'), 'text/plain')).statusCode, 415)
  assert.equal((await upload(Buffer.alloc(0))).statusCode, 400)
  const res = await upload()
  assert.equal(res.statusCode, 200)
  const info = res.json()
  assert.match(info.sha256, /^[0-9a-f]{64}$/)
  assert.deepEqual([info.name, info.pages], ['QT5.docx', 1])
  assert.equal(info.lines, tables.workflow_sources[0].lines.length)
  await upload()
  assert.equal(tables.workflow_sources.length, 1)
  assert.equal((await upload(QT5, DOCX, 'dan')).statusCode, 403)
})

test('any staff reads the lines of a source; an unknown hash is 404', async (t) => {
  const { call, upload } = await setup(t)
  const { sha256 } = (await upload()).json()
  const ok = await call('GET', `/api/designer/workflow/sources/${sha256}`, { user: 'lanhdao' })
  assert.equal(ok.statusCode, 200)
  assert.ok(ok.json().lines.length > 0)
  assert.equal((await call('GET', `/api/designer/workflow/sources/${'0'.repeat(64)}`)).statusCode, 404)
  assert.equal((await call('GET', `/api/designer/workflow/sources/${sha256}`, { user: 'dan' })).statusCode, 403)
})

test('sketch refuses 0 or 6 files, an empty prompt and a hash that was never uploaded', async (t) => {
  const { call, upload } = await setup(t)
  const { sha256 } = (await upload()).json()
  const hashes = Array.from({ length: 6 }, (_, i) => String(i).repeat(64))
  assert.equal((await call('POST', sketchUrl, { body: { prompt: 'p', sources: hashes } })).statusCode, 400)
  assert.equal((await call('POST', sketchUrl, { body: { prompt: 'p', sources: [] } })).statusCode, 400)
  assert.equal((await call('POST', sketchUrl, { body: { prompt: '  ', sources: [sha256] } })).statusCode, 400)
  assert.equal((await call('POST', sketchUrl, { body: { prompt: 'x'.repeat(501), sources: [sha256] } })).statusCode, 400)
  assert.equal((await call('POST', sketchUrl, { body: { prompt: 'p', sources: ['1'.repeat(64)] } })).statusCode, 400)
})

test('sketch over the character limit answers one too-long line with the fixed sentence and calls no model', async (t) => {
  const { chat, calls } = fakeChat('{"steps":[]}')
  const { call, upload } = await setup(t, { chat, env: { READER_MAX_CHARS: '50' } })
  const { sha256 } = (await upload()).json()
  const res = await call('POST', sketchUrl, { body: { prompt: 'phác', sources: [sha256] } })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(ndjson(res.body), [{ t: 'error', code: 'too-long', message: TOO_LONG }])
  assert.equal(calls.length, 0)
  assert.notEqual(new ReadError('too-long').message, TOO_LONG)
})

test('sketch streams start, step, done with the structure errors', async (t) => {
  const answer = { steps: [] }
  const { chat, calls } = fakeChat(() => JSON.stringify(answer))
  const { call, upload, tables } = await setup(t, { chat })
  const { sha256 } = (await upload()).json()
  const steps = stepsFrom(tables.workflow_sources[0].lines)
  answer.steps = steps
  const res = await call('POST', sketchUrl, { body: { prompt: 'Phác quy trình', sources: [sha256] } })
  assert.equal(res.statusCode, 200)
  assert.match(res.headers['content-type'], /^application\/x-ndjson/)
  const events = ndjson(res.body)
  assert.equal(events[0].t, 'start')
  assert.ok(['anthropic', 'ollama'].includes(events[0].provider))
  const done = events.at(-1)
  assert.equal(done.t, 'done')
  assert.deepEqual(events.slice(1, -1).map((e) => e.t), steps.map(() => 'step'))
  assert.equal(done.luong.sources[0].id, 's1')
  assert.equal(done.luong.sources[0].sha256, sha256)
  assert.deepEqual(done.errors, [])
  assert.equal(done.provider, 'anthropic')
  assert.ok(!('droppedEdges' in done))
  assert.match(calls[0].messages[1].content, /Phác quy trình/)
})

test('a model error ends the stream with the fixed too-long line, and a second sketch can start after', async (t) => {
  const { chat } = fakeChat(() => new ReadError('too-long'))
  const { call, upload } = await setup(t, { chat })
  const { sha256 } = (await upload()).json()
  const events = ndjson((await call('POST', sketchUrl, { body: { prompt: 'p', sources: [sha256] } })).body)
  assert.deepEqual(events.at(-1), { t: 'error', code: 'too-long', message: TOO_LONG })
  assert.equal((await call('POST', sketchUrl, { body: { prompt: 'p', sources: [sha256] } })).statusCode, 200)
})

test('a fallback mid-stream sends a reset line between the two runs of steps, with no step twice after it', async (t) => {
  let steps = []
  const chat = async (_messages, { onContent, onFallback }) => {
    const text = JSON.stringify({ steps })
    const half = text.indexOf('},{') + 1
    onContent(text.slice(0, half))
    onFallback()
    onContent(text)
    return { content: text, model: 'fake', provider: 'ollama', seconds: 2 }
  }
  const { call, upload, tables } = await setup(t, { chat })
  const { sha256 } = (await upload()).json()
  steps = stepsFrom(tables.workflow_sources[0].lines)
  const events = ndjson((await call('POST', sketchUrl, { body: { prompt: 'p', sources: [sha256] } })).body)
  assert.deepEqual(events.map((e) => e.t), ['start', 'step', 'reset', 'step', 'step', 'done'])
  assert.equal(events.find((e) => e.t === 'reset').provider, 'ollama')
  assert.deepEqual(events.filter((e) => e.t === 'step').slice(1).map((e) => e.step.id), ['b1', 'b2'])
  assert.equal(events.at(-1).provider, 'ollama')
  assert.equal(events.at(-1).luong.steps.length, 2)
})

test('revise loads the sources of the workflow, refuses an unknown hash and sends no step or reset line', async (t) => {
  const { chat, calls } = fakeChat('{"ops":[]}')
  const { call, upload } = await setup(t, { chat })
  const { sha256 } = (await upload()).json()
  const luong = { prompt: 'p', sources: [{ id: 's1', name: 'QT5.docx', sha256, lines: 9 }], lanes: [], steps: [] }
  const res = await call('POST', reviseUrl, { body: { luong, prompt: 'thêm bước', sources: [] } })
  const events = ndjson(res.body)
  assert.deepEqual(events.map((e) => e.t), ['start', 'done'])
  assert.deepEqual(events[1].refused, [])
  assert.match(calls[0].messages[1].content, /TÀI LIỆU s1 «QT5.docx»/)
  const unknown = await call('POST', reviseUrl, { body: { luong, prompt: 'thêm', sources: ['2'.repeat(64)] } })
  assert.equal(unknown.statusCode, 400)
  assert.equal((await call('POST', reviseUrl, { body: { luong: { steps: [] }, prompt: 'x' } })).statusCode, 400)
})

test('revise refuses more than five sources in all, known and new together', async (t) => {
  const { call, tables } = await setup(t)
  const hash = (i) => String(i).repeat(64)
  tables.workflow_sources = [1, 2, 3, 4, 5, 6].map((i) => ({ sha256: hash(i), name: `f${i}`, lines: [{ n: 1, text: 'x' }] }))
  const luong = { prompt: 'p', lanes: [], steps: [], sources: [1, 2, 3, 4, 5].map((i) => ({ id: `s${i}`, name: `f${i}`, sha256: hash(i), lines: 1 })) }
  const res = await call('POST', reviseUrl, { body: { luong, prompt: 'thêm', sources: [hash(6)] } })
  assert.equal(res.statusCode, 400)
})

test('the workflow route shows the approved body and the newest open draft', async (t) => {
  const { call, tables } = await setup(t)
  const empty = (await call('GET', `/api/designer/services/${CODE}/workflow`)).json()
  assert.deepEqual(empty, { approved: null, approvedAt: null, draft: null, approvedHash: null, draftHash: null })
  const approvedBody = { steps: [], lanes: [], prompt: 'đã duyệt' }
  tables.service_workflows = [{ service_code: CODE, body: approvedBody, approved_at: '2026-11-18T00:00:00Z' }]
  const body = { steps: [], lanes: [] }
  const created = await call('POST', '/api/drafts', { body: { kind: 'quy-trinh', ref: CODE, body } })
  assert.equal(created.statusCode, 200)
  const got = (await call('GET', `/api/designer/services/${CODE}/workflow`, { user: 'lanhdao' })).json()
  assert.deepEqual(got.approved, approvedBody)
  assert.equal(got.approvedAt, '2026-11-18T00:00:00Z')
  assert.equal(got.draft.id, created.json().id)
  // The hashes are those a trial run records, so the workshop can ask for the newest run of the workflow on screen.
  assert.equal(got.approvedHash, contentHash(approvedBody))
  assert.equal(got.draftHash, contentHash(got.draft.body))
  assert.notEqual(got.draftHash, got.approvedHash)
})

test('a second open quy-trinh draft is 409, and a draft with an unkept step is 422 on submit', async (t) => {
  const { call } = await setup(t)
  const step = { id: 'b1', kind: 'start', title: 'a', lane: 'x', next: [], status: 'ai' }
  const body = { steps: [step], lanes: [{ id: 'x', name: 'X', color: 0 }] }
  assert.equal((await call('POST', '/api/drafts', { body: { kind: 'quy-trinh', ref: CODE, body: { steps: [] } } })).statusCode, 400)
  const first = await call('POST', '/api/drafts', { body: { kind: 'quy-trinh', ref: CODE, body } })
  assert.equal(first.statusCode, 200)
  const dup = await call('POST', '/api/drafts', { body: { kind: 'quy-trinh', ref: CODE, body } })
  assert.equal(dup.statusCode, 409)
  assert.equal(dup.json().message, 'Thủ tục đã có một bản phác đang mở')
  const submit = await call('POST', `/api/drafts/${first.json().id}/submit`)
  assert.equal(submit.statusCode, 422)
  assert.ok(submit.json().errors.includes('Còn 1 bước chưa giữ'))
})

test('submit refuses a quote that is not in its source document, and an unknown source, but takes a genuine one', async (t) => {
  const { call, upload } = await setup(t)
  const { sha256 } = (await upload()).json()
  const line = (await call('GET', `/api/designer/workflow/sources/${sha256}`)).json().lines.find((l) => l.text.includes(' | '))
  const draft = async (ref, step, sources) => {
    const body = { steps: [{ id: 'b1', kind: 'start', title: 'a', lane: 'x', next: [{ to: 'b2' }], status: 'kept', ...step }, { id: 'b2', kind: 'end', title: 'z', lane: 'x', next: [], status: 'kept' }], lanes: [{ id: 'x', name: 'X', color: 0 }], sources }
    const made = await call('POST', '/api/drafts', { body: { kind: 'quy-trinh', ref, body } })
    assert.equal(made.statusCode, 200)
    return call('POST', `/api/drafts/${made.json().id}/submit`)
  }
  const sources = [{ id: 's1', name: 'QT5.docx', sha256, lines: 9 }]
  const forged = await draft('2.000001', { src: { source: 's1', from: 1, to: 1, quote: 'Câu này không hề có trong tài liệu gốc của quy trình' } }, sources)
  assert.equal(forged.statusCode, 422)
  assert.ok(forged.json().errors.some((e) => e.includes('«a»') && e.includes('câu gốc')))
  const unknown = await draft('2.000002', { src: { source: 's9', from: 1, to: 1, quote: line.text } }, sources)
  assert.equal(unknown.statusCode, 422)
  const lost = await draft('2.000004', { src: { source: 's1', from: 1, to: 1, quote: line.text } }, [{ id: 's1', name: 'x', sha256: 'f'.repeat(64), lines: 1 }])
  assert.equal(lost.statusCode, 422)
  const other = (await call('GET', `/api/designer/workflow/sources/${sha256}`)).json().lines.find((l) => l.n !== line.n)
  const moved = await draft('2.000006', { src: { source: 's1', from: other.n, to: other.n, quote: line.text } }, sources)
  assert.equal(moved.statusCode, 422)
  assert.ok(moved.json().errors.some((e) => e.includes('«a»')))
  const half = await draft('2.000008', { src: { source: 's1', from: line.n, to: null, quote: 'x' } }, sources)
  assert.equal(half.statusCode, 422)
  const unsourced = await draft('2.000007', { src: { source: null, from: null, to: null, quote: 'some AI text' } }, sources)
  assert.notEqual(unsourced.statusCode, 422, JSON.stringify(unsourced.json()))
  const good = await draft('2.000003', { src: { source: 's1', from: line.n, to: line.n, quote: line.text } }, sources)
  assert.notEqual(good.statusCode, 422, JSON.stringify(good.json())) // past the checks; the fake gateway has no Flowable, so the start of the process is where it stops
  assert.notEqual((await draft('2.000005', { src: { source: null, from: null, to: null, quote: '' } }, sources)).statusCode, 422)
})

test('submit refuses a kept step whose time was not read from its source line', async (t) => {
  const { call, upload } = await setup(t)
  const { sha256 } = (await upload()).json()
  const line = (await call('GET', `/api/designer/workflow/sources/${sha256}`)).json().lines.find((l) => l.text.includes(' | ') && /\d/.test(l.text))
  const role = line.text.split(' | ')[2] ?? line.text.split(' | ')[0]
  const draft = async (ref, time) => {
    const step = { id: 'b1', kind: 'start', title: 'a', lane: 'x', next: [{ to: 'b2' }], status: 'kept', time, src: { source: 's1', from: line.n, to: line.n, quote: line.text } }
    const body = { steps: [step, { id: 'b2', kind: 'end', title: 'z', lane: 'x', next: [], status: 'kept' }], lanes: [{ id: 'x', name: role, color: 0 }], sources: [{ id: 's1', name: 'QT5.docx', sha256, lines: 9 }] }
    const made = await call('POST', '/api/drafts', { body: { kind: 'quy-trinh', ref, body } })
    return call('POST', `/api/drafts/${made.json().id}/submit`)
  }
  const forged = await draft('2.000011', { text: '1 giờ', hours: 1000, days: null })
  assert.equal(forged.statusCode, 422)
  assert.ok(forged.json().errors.some((e) => e.includes('«a»') && e.includes('thời gian')), JSON.stringify(forged.json()))
  const { stepTime } = await import('../luong.js')
  const honest = await draft('2.000012', stepTime(line.text))
  assert.notEqual(honest.statusCode, 422, JSON.stringify(honest.json()))
})

test('an ai step keeps its estimate on submit', async (t) => {
  const { call, upload } = await setup(t)
  const { sha256 } = (await upload()).json()
  const line = (await call('GET', `/api/designer/workflow/sources/${sha256}`)).json().lines.find((l) => l.text.includes(' | '))
  const ai = { id: 'b2', kind: 'ai', does: 'doc-giay', title: 'Đọc', lane: 'tro-ly-ai', next: [{ to: 'b3' }], status: 'kept', time: { text: 'khoảng 2 phút', hours: null, days: null }, src: { source: 's1', from: line.n, to: line.n, quote: line.text } }
  const body = {
    steps: [{ id: 'b1', kind: 'start', title: 'a', lane: 'x', next: [{ to: 'b2' }], status: 'kept' }, ai,
      { id: 'b3', kind: 'gate', title: 'Chốt', lane: 'x', next: [{ to: 'b4' }], status: 'kept' }, { id: 'b4', kind: 'end', title: 'z', lane: 'x', next: [], status: 'kept' }],
    lanes: [{ id: 'x', name: 'X', color: 0 }, { id: 'tro-ly-ai', name: 'Trợ lý AI', color: 6 }], sources: [{ id: 's1', name: 'QT5.docx', sha256, lines: 9 }],
  }
  const made = await call('POST', '/api/drafts', { body: { kind: 'quy-trinh', ref: '2.000021', body } })
  const res = await call('POST', `/api/drafts/${made.json().id}/submit`)
  assert.notEqual(res.statusCode, 422, JSON.stringify(res.json()))
})

test('an ai step without a quote must still carry the catalogue estimate', async (t) => {
  const { call } = await setup(t)
  const submit = async (ref, time) => {
    const ai = { id: 'b2', kind: 'ai', does: 'doc-giay', title: 'Đọc', lane: 'tro-ly-ai', next: [{ to: 'b3' }], status: 'kept', time }
    const body = {
      steps: [{ id: 'b1', kind: 'start', title: 'a', lane: 'x', next: [{ to: 'b2' }], status: 'kept' }, ai,
        { id: 'b3', kind: 'gate', title: 'Chốt', lane: 'x', next: [{ to: 'b4' }], status: 'kept' }, { id: 'b4', kind: 'end', title: 'z', lane: 'x', next: [], status: 'kept' }],
      lanes: [{ id: 'x', name: 'X', color: 0 }, { id: 'tro-ly-ai', name: 'Trợ lý AI', color: 6 }], sources: [],
    }
    const made = await call('POST', '/api/drafts', { body: { kind: 'quy-trinh', ref, body } })
    return call('POST', `/api/drafts/${made.json().id}/submit`)
  }
  const forged = await submit('2.000022', { text: '3 giờ', hours: 3, days: null })
  assert.equal(forged.statusCode, 422)
  assert.ok(forged.json().errors.includes('Bước «Đọc»: thời gian của bước AI phải là ước lượng của danh mục.'), JSON.stringify(forged.json()))
  const honest = await submit('2.000023', { text: 'khoảng 2 phút', hours: null, days: null })
  assert.equal(honest.statusCode, 500, JSON.stringify(honest.json())) // past the checks: the fake gateway has no Flowable, so starting the process is where it stops
})

test('revise refuses a chart over the step or lane limit before any model call', async (t) => {
  const { chat, calls } = fakeChat('{"steps":[]}')
  const { call, upload } = await setup(t, { chat })
  const { sha256 } = (await upload()).json()
  const step = (i) => ({ id: `b${i}`, kind: 'task', title: 't', lane: 'x', next: [], status: 'kept' })
  const send = (luong) => call('POST', reviseUrl, { body: { prompt: 'p', luong: { sources: [], ...luong }, sources: [sha256] } })
  const lane = { id: 'x', name: 'X', color: 0 }
  assert.equal((await send({ lanes: [lane], steps: Array.from({ length: 41 }, (_, i) => step(i)) })).statusCode, 400)
  assert.equal((await send({ lanes: Array.from({ length: 9 }, (_, i) => ({ ...lane, id: `l${i}` })), steps: [step(1)] })).statusCode, 400)
  assert.equal(calls.length, 0)
})

test('a quy-trinh draft with a bad or repeated source id, or a bad hash, is 400', async (t) => {
  const { call } = await setup(t)
  const sha = 'a'.repeat(64)
  const send = (ref, sources) => call('POST', '/api/drafts', { body: { kind: 'quy-trinh', ref, body: { steps: [], lanes: [], sources } } })
  assert.equal((await send('3.000001', [{ id: 's1', name: 'a', sha256: sha }, { id: 's1', name: 'b', sha256: sha }])).statusCode, 400)
  assert.equal((await send('3.000002', [{ id: '../x', name: 'a', sha256: sha }])).statusCode, 400)
  assert.equal((await send('3.000003', [{ id: 's1', name: 'a', sha256: 'zz' }])).statusCode, 400)
  assert.equal((await send('3.000004', [{ id: 's1', name: 'a', sha256: sha }, { id: 's2', name: 'b', sha256: 'b'.repeat(64) }])).statusCode, 200)
})
