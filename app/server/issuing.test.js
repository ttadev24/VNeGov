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
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { issueHandler, issue, certificateExpiry, CERTIFICATES, GENERIC_TITLE, genericCertificate, certificateFor } from './issuing.js'
import { formatDate } from './documents.js'

const fontPath = process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf'
// These two render the PDF, as in documents.test.js.
const skip = existsSync(fontPath) ? false : `no Vietnamese font: set FONT_PATH and FONT_BOLD_PATH (tried ${fontPath})`
const skipPdf = skip || (spawnSync('pdftotext', ['-v']).error === undefined ? false : 'pdftotext is not installed')
const log = { info() {}, error() {} }
const job = { id: 'j1', processInstanceId: 'pi1' }

test('a failing issue answers issued=false with a message and takes the approval back', async () => {
  const handler = issueHandler(log, { findIssued: async () => null, issue: async () => { throw new Error('S3 put: HTTP 500') } })
  assert.deepEqual(await handler(job, {}), [
    { name: 'issued', type: 'boolean', value: false },
    { name: 'issueError', type: 'string', value: 'Lỗi hệ thống khi cấp giấy, vui lòng duyệt lại' },
    // The case goes back to ky, so the citizen must not read it as approved.
    { name: 'result', type: 'string', value: '' },
  ])
})

test('a retry after a committed issue returns the existing document without issuing again', async () => {
  const handler = issueHandler(log, { findIssued: async () => 'doc-1', issue: async () => assert.fail('must not issue again') })
  assert.deepEqual(await handler(job, {}), [
    { name: 'issued', type: 'boolean', value: true },
    { name: 'documentId', type: 'string', value: 'doc-1' },
  ])
})

const SERVICE = { name: 'Cấp Giấy xác nhận tình trạng hôn nhân', jsonld: { identifier: '1.004873', 'x:issuesCertificate': true, 'x:certificateValidityMonths': 6 } }
const vars = { serviceCode: '1.004873', wardCode: '26740', holderName: 'Nguyễn Thị Ánh Tuyết', holderBirthDate: '1990-05-01T00:00:00Z', signed_by: 'lanhdao.saigon', initiator: 'dan.an' }

test('expiry uses certificateValidityMonths', () => {
  const at = (iso, months) => formatDate(certificateExpiry(new Date(iso), months))
  assert.equal(at('2026-05-04T03:00:00Z', 6), '04/11/2026')
  assert.equal(at('2026-01-31T03:00:00Z', 1), '28/02/2026') // month-end clamps, never 03/03
  assert.equal(at('2028-01-31T03:00:00Z', 1), '29/02/2028')
  assert.equal(at('2026-08-31T03:00:00Z', 6), '28/02/2027')
  assert.equal(at('2026-12-31T20:00:00Z', 1), '01/02/2027') // 03:00 on 1 Jan in Vietnam
  // Valid through the end of the last day.
  assert.equal(certificateExpiry(new Date('2026-05-04T03:00:00Z'), 6).toISOString(), '2026-11-04T16:59:59.999Z')
})

function fakeIo({ service = SERVICE, ward = { name: 'Phường Sài Gòn' } } = {}) {
  const calls = { rpc: null, files: [] }
  return {
    calls,
    bffToken: async () => 'svc',
    gw: async (_t, path, opts) => {
      if (path.startsWith('/data/services?')) return service && (service.status !== 'nhap' || !path.includes('status=eq.xuat-ban')) ? [service] : []
      if (path.startsWith('/data/areas?')) return ward ? [ward] : []
      if (path === '/data/rpc/issue_document') { calls.rpc = opts.body.p; return opts.body.p.id }
      throw new Error(`unexpected ${path}`)
    },
    putFile: async (key, bytes, type) => { calls.files.push({ key, size: bytes.length, type }) },
    sign: async ({ pdf, ...rest }) => { calls.signed = rest; return Buffer.concat([pdf, Buffer.from('%signed')]) },
  }
}

test('issue resolves service and ward from the database and seals the holder facts', { skip }, async () => {
  const io = fakeIo()
  const [ok, id] = await issue(job, vars, io)
  assert.deepEqual([ok.value, id.name], [true, 'documentId'])
  const p = io.calls.rpc
  assert.deepEqual(
    [p.service_code, p.ward_code, p.holder_name, p.holder_birth_date, p.approved_by, p.owner],
    ['1.004873', '26740', 'Nguyễn Thị Ánh Tuyết', '1990-05-01', 'lanhdao.saigon', 'dan.an'])
  assert.equal(io.calls.files[0].key, `documents/${p.id}.pdf`)
  assert.equal(io.calls.files[0].type, 'application/pdf')
  assert.ok(new Date(p.expires_at) > new Date(Date.now() + 170 * 86400e3), 'about six months out')
})

test('issue signs the rendered file and seals the hash of the signed bytes', { skip }, async () => {
  const io = fakeIo()
  await issue(job, { ...vars, signed_by_name: 'Phạm Hoa', signed_by_title: 'Chủ tịch' }, io)
  assert.deepEqual(io.calls.signed.approver, { username: 'lanhdao.saigon', name: 'Phạm Hoa', title: 'Chủ tịch' })
  assert.deepEqual(io.calls.signed.ward, { code: '26740', name: 'Phường Sài Gòn' })
  assert.equal(io.calls.rpc.pdf_sha256.length, 64)
})

test('a signer without a name signs as the username, and a step key never names the signer', { skip }, async () => {
  const io = fakeIo()
  await issue(job, { ...vars, signed_by_title: '', ky_by_name: 'Người khác', ky_by_title: 'Chủ tịch' }, io)
  assert.deepEqual(io.calls.signed.approver, { username: 'lanhdao.saigon', name: 'lanhdao.saigon', title: null })
})

test('issue refuses to produce an unsigned certificate', { skip }, async () => {
  const { sign, ...io } = fakeIo()
  await assert.rejects(issue(job, vars, io), /signer/)
})

test('a request filed before the procedure was removed still gets its certificate', { skip }, async () => {
  const io = fakeIo({ service: { ...SERVICE, status: 'nhap' } })
  const [ok] = await issue(job, vars, io)
  assert.equal(ok.value, true)
})

test('issue refuses a service without a certificate, a missing ward or a missing approver', async () => {
  await assert.rejects(issue(job, vars, fakeIo({ service: null })), /service/)
  await assert.rejects(issue(job, vars, fakeIo({ service: { name: 'x', jsonld: { identifier: '9.9', 'x:certificateValidityMonths': 6 } } })), /certificate/)
  await assert.rejects(issue(job, vars, fakeIo({ ward: null })), /ward/)
  // The signing step can have any code, so a step's own <code>_by never stands in for the signer.
  await assert.rejects(issue(job, { ...vars, signed_by: undefined, ky_by: 'lanhdao.saigon' }, fakeIo()), /approver \(signed_by\) is missing/)
  await assert.rejects(issue(job, { ...vars, initiator: undefined }, fakeIo()), /initiator/)
  await assert.rejects(issue(job, { ...vars, holderBirthDate: '' }, fakeIo()), /birth/)
})

test('the marital status wording confirms the holder at the ward', () => {
  assert.equal(
    CERTIFICATES['1.004873'].body({ holderName: 'Nguyễn Thị Ánh Tuyết', birth: '01/05/1990', wardName: 'Phường Sài Gòn' }),
    'Xác nhận Nguyễn Thị Ánh Tuyết, sinh ngày 01/05/1990, hiện chưa đăng ký kết hôn với ai tại Phường Sài Gòn, TP. Hồ Chí Minh.')
})

const GENERIC = { code: '2.000815', name: 'Chứng thực bản sao từ bản chính' }
const GENERIC_SERVICE = { name: GENERIC.name, jsonld: { identifier: GENERIC.code, 'x:issuesCertificate': true, 'x:certificateValidityMonths': 6 } }

test('the generic certificate states only what the system knows', () => {
  const cert = genericCertificate(GENERIC)
  assert.equal(cert.title, GENERIC_TITLE)
  assert.equal(GENERIC_TITLE, 'GIẤY KẾT QUẢ GIẢI QUYẾT THỦ TỤC HÀNH CHÍNH')
  assert.equal(
    cert.body({ holderName: 'Nguyễn Văn A', birth: '01/01/1990', wardName: 'Phường Sài Gòn' }),
    'Ủy ban nhân dân Phường Sài Gòn xác nhận đã giải quyết thủ tục “Chứng thực bản sao từ bản chính” (mã 2.000815) cho Nguyễn Văn A, sinh ngày 01/01/1990, theo quyết định của người có thẩm quyền.')
})

test('a control character or line break in the name becomes a space and never splits the generic wording', () => {
  const body = (name) => genericCertificate({ code: GENERIC.code, name }).body({ holderName: 'Nguyễn Văn A', birth: '01/01/1990', wardName: 'Phường Sài Gòn' })
  const clean = body('Chứng thực bản sao')
  for (const name of ['Chứng thực\nbản sao', 'Chứng thực\r\nbản sao', 'Chứng thực\u0000bản sao', 'Chứng thực\u2028bản sao', 'Chứng thực\u2029\tbản sao']) {
    const text = body(name)
    assert.equal(text, clean, JSON.stringify(name))
    assert.doesNotMatch(text, /[\p{Cc}\u2028\u2029]/u, JSON.stringify(name))
  }
})

test('a service with its own wording keeps it, any other gets the generic one', () => {
  assert.equal(certificateFor('1.004873', 'x'), CERTIFICATES['1.004873'])
  assert.equal(certificateFor('2.000815', 'Tên').title, GENERIC_TITLE)
})

test('a service without its own wording is issued with the generic certificate', { skip }, async () => {
  const io = fakeIo({ service: GENERIC_SERVICE })
  const [ok] = await issue(job, { ...vars, serviceCode: GENERIC.code }, io)
  assert.equal(ok.value, true)
  assert.equal(io.calls.rpc.service_code, GENERIC.code)
})

test('a 200 character procedure name does not push the decision line off the certificate', { skip: skipPdf }, async () => {
  const io = fakeIo({ service: { ...GENERIC_SERVICE, name: 'Chứng thực '.repeat(19).slice(0, 200) } })
  let rendered
  const sign = io.sign
  io.sign = async (args) => { rendered = args.pdf; return sign(args) }
  await issue(job, { ...vars, serviceCode: GENERIC.code }, io)
  const dir = mkdtempSync(join(tmpdir(), 'pdf-'))
  try {
    writeFileSync(join(dir, 'a.pdf'), rendered)
    const text = spawnSync('pdftotext', [join(dir, 'a.pdf'), '-'], { encoding: 'utf8' }).stdout.replace(/\s+/g, ' ')
    const decision = text.indexOf('theo quyết định của người có thẩm quyền')
    assert.ok(decision >= 0, text)
    assert.ok(decision < text.indexOf('Ngày cấp:'), 'the decision line comes before the dates')
  } finally { rmSync(dir, { recursive: true }) }
})
