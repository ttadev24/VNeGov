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
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PDFDocument } from 'pdf-lib'
import { SIMULATED_LABEL, verifyPdf } from './padesVerify.js'
import { SAMPLE_AGENCY, signedSample, testTree } from './testPki.js'

const tree = await testTree()
const signed = (person, agency) => signedSample(tree, person, agency)
const check = (pdf, extra = {}) => verifyPdf(pdf, { rootPems: [tree.rootPem], ...extra })

test('a PDF signed by the person and then the agency is valid and names both signers', async () => {
  const result = await check(await signed())
  assert.equal(result.verdict, 'hop-le')
  assert.equal(result.label, SIMULATED_LABEL)
  assert.deepEqual(result.signatures.map((s) => [s.role, s.name, s.instanceId, s.caName]), [
    ['nguoi-ky', 'Nguyễn Văn A', 'hcm', 'CA hcm (mô phỏng)'],
    ['co-quan', SAMPLE_AGENCY, 'hcm', 'CA hcm (mô phỏng)'],
  ])
})

test('changing one byte of the content makes the signatures invalid', async () => {
  const pdf = Buffer.from(await signed())
  pdf[100] ^= 1 // inside the first range, before the signature gap
  assert.equal((await check(pdf)).verdict, 'khong-hop-le')
})

test('content added after the last signature is reported as a change after signing', async () => {
  const result = await check(Buffer.concat([await signed(), Buffer.from('\n%%junk\n')]))
  assert.equal(result.verdict, 'khong-hop-le')
  assert.deepEqual(result.messages, ['Tệp đã bị thay đổi sau khi ký'])
})

test('a file without a signature is not valid', async () => {
  const plain = await PDFDocument.create()
  plain.addPage()
  const result = await check(await plain.save())
  assert.deepEqual([result.verdict, result.messages], ['khong-hop-le', ['Tệp không có chữ ký số']])
})

test('only the first signature present: the agency signature is named as missing', async () => {
  const both = Buffer.from(await signed())
  const firstEnd = both.toString('latin1').indexOf('%%EOF') + '%%EOF'.length // the file as it was after the first signature
  const result = await check(both.subarray(0, firstEnd))
  assert.equal(result.verdict, 'khong-hop-le')
  assert.match(result.messages[0], /Thiếu chữ ký của cơ quan/)
})

test('a signature from a certificate that does not chain to our root is refused', async () => {
  const other = await testTree()
  const result = await check(await signed(await other.person(), await other.agency()))
  assert.equal(result.verdict, 'khong-hop-le')
  assert.match(result.messages[0], /không do gốc tin cậy nào của instance này cấp/)
})

test('the two signatures must come from the same province CA', async () => {
  const dongNai = await tree.province('dong-nai')
  const result = await check(await signed(await tree.person(), await dongNai.agency('1', 'UBND phường Biên Hòa')))
  assert.equal(result.verdict, 'khong-hop-le')
  assert.deepEqual(result.messages, ['Hai chữ ký không do cùng một CA tỉnh cấp'])
})

test('the agency signing before the person is refused as a wrong order', async () => {
  const result = await check(await signed(await tree.agency(), await tree.person()))
  assert.equal(result.verdict, 'khong-hop-le')
  assert.deepEqual(result.messages, ['Chữ ký cơ quan phải đứng sau chữ ký người ký'])
})

test('another province signing for itself is valid and keeps its own instance id', async () => {
  const dongNai = await tree.province('dong-nai')
  const result = await check(await signed(await dongNai.person('x', 'Ông B'), await dongNai.agency('1', 'UBND phường Biên Hòa')))
  assert.equal(result.verdict, 'hop-le')
  assert.deepEqual(result.signatures.map((s) => s.instanceId), ['dong-nai', 'dong-nai'])
})

test('revocation: a revoked certificate makes the file invalid, an unanswered one a warning', async () => {
  const pdf = await signed()
  const gone = new Date('2026-11-01T03:00:00Z')
  const revoked = await check(pdf, { revocationOf: async () => ({ state: 'revoked', name: 'CA hcm (mô phỏng)', revokedAt: gone }) })
  assert.equal(revoked.verdict, 'khong-hop-le')
  assert.equal(revoked.messages[0], 'Chứng thư của CA hcm (mô phỏng) đã bị thu hồi ngày 01/11/2026')
  assert.equal((await check(pdf, { revocationOf: async () => ({ state: 'unknown' }) })).verdict, 'canh-bao')
  // The checker gets the whole chain.
  let seen
  await check(pdf, { revocationOf: async (chain) => { seen = Object.keys(chain); return { state: 'ok' } } })
  assert.deepEqual(seen, ['leaf', 'ca', 'root'])
})

test('a certificate past its date gives a warning, not a failure', async () => {
  const result = await check(await signed(), { now: new Date(Date.now() + 5 * 365 * 86400e3) })
  assert.equal(result.verdict, 'canh-bao')
  assert.match(result.messages[0], /đã hết hạn ngày/)
})

test('pdfsig reads both signatures as valid and the second as covering the whole file', { skip: spawnSync('pdfsig', ['-v']).error ? 'pdfsig is not installed' : false }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pades-'))
  const file = join(dir, 'giay.pdf')
  writeFileSync(file, await signed())
  // NSS prints a database warning on stderr; the report is on stdout.
  const out = execFileSync('pdfsig', [file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  assert.equal((out.match(/Signature Validation: Signature is Valid\./g) ?? []).length, 2)
  assert.match(out, /Signature #2:[\s\S]*Total document signed/)
})
