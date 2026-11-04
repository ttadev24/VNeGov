// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { issueHandler } from './issuing.js'

const log = { info() {}, error() {} }
const job = { id: 'j1', processInstanceId: 'pi1' }

test('a failing issue still answers issued=false with a message', async () => {
  const handler = issueHandler(log, { findIssued: async () => null, issue: async () => { throw new Error('S3 put: HTTP 500') } })
  assert.deepEqual(await handler(job, {}), [
    { name: 'issued', type: 'boolean', value: false },
    { name: 'issueError', type: 'string', value: 'Lỗi hệ thống khi cấp giấy, vui lòng duyệt lại' },
  ])
})

test('a retry after a committed issue returns the existing document without issuing again', async () => {
  const handler = issueHandler(log, { findIssued: async () => 'doc-1', issue: async () => assert.fail('must not issue again') })
  assert.deepEqual(await handler(job, {}), [
    { name: 'issued', type: 'boolean', value: true },
    { name: 'documentId', type: 'string', value: 'doc-1' },
  ])
})
