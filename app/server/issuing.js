// SPDX-License-Identifier: Apache-2.0
// "issue-document" step: renders the PDF, stores it and writes the ledger. It always answers with `issued`,
// so the BPMN gateway can hand a failed issue back to the officer. Holder fields come from process variables.
import { randomUUID } from 'node:crypto'
import { gw, bffToken, putFile } from './platform.js'
import { renderConfirmation, sha256Hex } from './documents.js'

const SYSTEM_ERROR = 'Lỗi hệ thống khi cấp giấy, vui lòng duyệt lại'

const issued = (id) => [{ name: 'issued', type: 'boolean', value: true }, { name: 'documentId', type: 'string', value: id }]
const notIssued = (message) => [
  { name: 'issued', type: 'boolean', value: false },
  { name: 'issueError', type: 'string', value: message },
]

// shortcut: title, body and the ward name come straight from process variables, and the expiry from `expiresAt`;
// Task 10 resolves them from the service definition and api.areas.
async function issue(job, vars) {
  const expiresAt = new Date(vars.expiresAt)
  if (Number.isNaN(expiresAt.getTime())) throw new Error('expiresAt is missing or invalid')
  const issuedAt = new Date()
  const generated = randomUUID()
  const pdf = await renderConfirmation({
    id: generated, wardName: String(vars.wardName ?? vars.wardCode ?? '').toUpperCase(),
    holder: { fullName: String(vars.holderName ?? ''), birthDate: vars.holderBirthDate || null },
    title: String(vars.title ?? ''), body: String(vars.body ?? ''),
    issuedAt, expiresAt, approvedBy: String(vars.review_by ?? ''),
  })
  // Stored before the ledger row so a listed document always has its file. On a retry the ledger returns the
  // first id and that PDF stays; this one is left unused under its own key.
  await putFile(`documents/${generated}.pdf`, pdf, 'application/pdf')
  const id = await gw(await bffToken(), '/data/rpc/issue_document', {
    method: 'POST',
    body: {
      p: {
        id: generated, process_instance_id: job.processInstanceId, service_code: vars.serviceCode,
        holder_name: vars.holderName, holder_birth_date: vars.holderBirthDate || null, ward_code: vars.wardCode,
        expires_at: expiresAt.toISOString(), pdf_sha256: sha256Hex(pdf), approved_by: vars.review_by,
      },
    },
  })
  return issued(id)
}

// A retry after a committed issue must return the existing document instead of issuing again.
async function findIssued(job) {
  const [doc] = await gw(await bffToken(), `/data/documents?process_instance_id=eq.${encodeURIComponent(job.processInstanceId)}&select=id`)
  return doc?.id ?? null
}

export function issueHandler(log, steps = { findIssued, issue }) {
  return async (job, vars) => {
    try {
      const existing = await steps.findIssued(job)
      const result = existing ? issued(existing) : await steps.issue(job, vars)
      log.info({ job: job.id, issued: result[0].value }, 'issue done')
      return result
    } catch (e) {
      log.error({ err: e, detail: e.detail, job: job.id }, 'issue failed')
      return notIssued(SYSTEM_ERROR)
    }
  }
}
