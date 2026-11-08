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
import { X509Certificate } from 'node:crypto'
import { createCrlChecker, crlUrls, pemChain } from './crl.js'
import { CA_CRL_URL, ROOT_CRL_URL, testTree } from './testPki.js'

const tree = await testTree()
const signer = await tree.person()
const [leaf] = pemChain(signer.chainPem)
const chain = { leaf: leaf.toString(), ca: tree.caPem, root: tree.rootPem }
const none = { 'content-type': 'application/pkix-crl' }

// A server that answers from a table and can be switched off; every call is recorded.
function server(table) {
  const calls = []
  const doFetch = async (url, options) => {
    calls.push({ url, options })
    const body = table[url]
    if (body === undefined) throw new Error('connection refused')
    return new Response(body, { status: 200, headers: none })
  }
  return { doFetch, calls, table }
}

async function lists({ caRevoked = [], rootRevoked = [] } = {}) {
  return { [CA_CRL_URL]: await tree.caCrl(caRevoked), [ROOT_CRL_URL]: await tree.rootCrl(rootRevoked) }
}

test('a certificate that is on no list is ok', async () => {
  const s = server(await lists())
  assert.deepEqual(await createCrlChecker({ fetch: s.doFetch }).check(chain), { state: 'ok' })
})

test('a revoked signer is refused with its name and the date', async () => {
  const s = server(await lists({ caRevoked: [chain.leaf] }))
  const result = await createCrlChecker({ fetch: s.doFetch }).check(chain)
  assert.equal(result.state, 'revoked')
  assert.equal(result.name, signer.cn)
  assert.ok(result.revokedAt instanceof Date)
})

test('a revoked province CA revokes everything under it', async () => {
  const s = server(await lists({ rootRevoked: [chain.ca] }))
  const result = await createCrlChecker({ fetch: s.doFetch }).check(chain)
  assert.deepEqual([result.state, result.name], ['revoked', 'CA hcm (mô phỏng)'])
})

test('lists come from the certificate, with no redirect and a time limit', async () => {
  const s = server(await lists())
  assert.deepEqual(crlUrls(leaf), [CA_CRL_URL])
  await createCrlChecker({ fetch: s.doFetch }).check(chain)
  assert.deepEqual(s.calls.map((c) => c.url).sort(), [CA_CRL_URL, ROOT_CRL_URL].sort())
  for (const { options } of s.calls) assert.equal(options.redirect, 'error')
  assert.ok(s.calls.every(({ options }) => options.signal instanceof AbortSignal))
})

test('when no list can be read the answer is unknown, not a refusal', async () => {
  const s = server({})
  assert.deepEqual(await createCrlChecker({ fetch: s.doFetch }).check(chain), { state: 'unknown' })
})

test('a list we already hold is used while it has not run out, so an outage of its server changes nothing', async () => {
  const s = server(await lists({ caRevoked: [chain.leaf] }))
  let at = new Date()
  const checker = createCrlChecker({ fetch: s.doFetch, now: () => at })
  assert.equal((await checker.check(chain)).state, 'revoked')
  for (const url of Object.keys(s.table)) delete s.table[url]
  at = new Date(at.getTime() + 60_000)
  assert.equal((await checker.check(chain)).state, 'revoked')
  at = new Date(at.getTime() + 4 * 24 * 3600e3) // past nextUpdate: the copy is no longer good
  assert.equal((await checker.check(chain)).state, 'unknown')
})

test('lists are asked for again after 30 seconds, so a new revocation shows up', async () => {
  const s = server(await lists())
  let at = new Date()
  const checker = createCrlChecker({ fetch: s.doFetch, now: () => at })
  assert.equal((await checker.check(chain)).state, 'ok')
  await checker.check(chain)
  assert.equal(s.calls.length, 2) // one per list, the second check came from the cache
  s.table[CA_CRL_URL] = await tree.caCrl([chain.leaf], { thisUpdate: new Date(Date.now() - 1000) })
  at = new Date(at.getTime() + 31_000)
  assert.equal((await checker.check(chain)).state, 'revoked')
})

test('a list signed by another key is ignored', async () => {
  const other = await testTree()
  const s = server({ ...(await lists()), [CA_CRL_URL]: await other.caCrl([chain.leaf]) })
  assert.deepEqual(await createCrlChecker({ fetch: s.doFetch }).check(chain), { state: 'unknown' })
})

test('an older list than the one we hold is a replay and is ignored', async () => {
  const fresh = await tree.caCrl([chain.leaf])
  const stale = await tree.caCrl([], { thisUpdate: new Date(Date.now() - 24 * 3600e3) })
  const s = server({ ...(await lists()), [CA_CRL_URL]: fresh })
  let at = new Date()
  const checker = createCrlChecker({ fetch: s.doFetch, now: () => at })
  assert.equal((await checker.check(chain)).state, 'revoked')
  s.table[CA_CRL_URL] = stale
  at = new Date(at.getTime() + 31_000)
  assert.equal((await checker.check(chain)).state, 'revoked')
})

test('a list that is past its nextUpdate is not used', async () => {
  const expired = await tree.caCrl([], { thisUpdate: new Date(Date.now() - 5 * 24 * 3600e3), nextUpdate: new Date(Date.now() - 24 * 3600e3) })
  const s = server({ ...(await lists()), [CA_CRL_URL]: expired })
  assert.equal((await createCrlChecker({ fetch: s.doFetch }).check(chain)).state, 'unknown')
})

test('an oversized list is refused', async () => {
  const doFetch = async () => new Response('x', { status: 200, headers: { 'content-length': String(2_000_000) } })
  assert.equal((await createCrlChecker({ fetch: doFetch }).check(chain)).state, 'unknown')
})

test('a certificate without a distribution point cannot be checked', async () => {
  const root = new X509Certificate(tree.rootPem)
  assert.deepEqual(crlUrls(root), []) // the root publishes no list of its own
  const s = server(await lists())
  // The CA has one (the root's), the root itself has none, so the chain as a whole is unknown.
  assert.equal((await createCrlChecker({ fetch: s.doFetch }).check({ leaf: tree.caPem, ca: tree.rootPem, root: tree.rootPem })).state, 'unknown')
})
