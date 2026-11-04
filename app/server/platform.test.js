// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getFile, putFile } from './platform.js'

test('storage refuses keys with dot, empty or encoded-separator segments before any request', async () => {
  for (const key of ['x/..', './documents%2Fa.pdf', '%2E/documents%2Fa.pdf', 'x/..%2Fdocuments%2Fa.pdf', 'a//b', '', 'a/%E0']) {
    await assert.rejects(getFile(key), (e) => e.status === 404, key)
    await assert.rejects(putFile(key, Buffer.from('x'), 'text/plain'), (e) => e.status === 404, key)
  }
})
