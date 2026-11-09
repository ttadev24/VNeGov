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
import { randomUUID } from 'node:crypto'
import { gw, bffToken, putFile } from './platform.js'
import { renderConfirmation, sha256Hex, formatDate } from './documents.js'
import { instance } from './instance.js'
import { isGuest } from './guests.js'

const SYSTEM_ERROR = 'Lỗi hệ thống khi cấp giấy, vui lòng duyệt lại'

const issued = (id) => [{ name: 'issued', type: 'boolean', value: true }, { name: 'documentId', type: 'string', value: id }]
const notIssued = (message) => [
  { name: 'issued', type: 'boolean', value: false },
  { name: 'issueError', type: 'string', value: message },
  // BPMN notIssued returns the case to the signing step, so the leader's approval no longer stands for the citizen.
  { name: 'result', type: 'string', value: '' },
]

// shortcut: only 1.004873 has its own wording; every other service uses the generic one, which states only what the
// system knows for certain. Wording per procedure comes in a later round.
export const CERTIFICATES = {
  '1.004873': {
    title: 'GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN',
    body: ({ holderName, birth, wardName }) =>
      `Xác nhận ${holderName}, sinh ngày ${birth}, hiện chưa đăng ký kết hôn với ai tại ${wardName}, ${instance().place}.`,
  },
}

export const GENERIC_TITLE = 'GIẤY KẾT QUẢ GIẢI QUYẾT THỦ TỤC HÀNH CHÍNH'

// A designer can publish any name; a line break in it would split the sentence inside the quotes on the page.
const oneLine = (text) => String(text).replace(/[\p{Cc}\u2028\u2029]+/gu, ' ')

export const genericCertificate = ({ code, name }) => ({
  title: GENERIC_TITLE,
  body: ({ holderName, birth, wardName }) =>
    `Ủy ban nhân dân ${wardName} xác nhận đã giải quyết thủ tục “${oneLine(name)}” (mã ${code}) cho ${holderName}, sinh ngày ${birth}, theo quyết định của người có thẩm quyền.`,
})

export const certificateFor = (code, name) => CERTIFICATES[code] ?? genericCertificate({ code, name })

export const PREVIEW_ID = '00000000-0000-0000-0000-000000000000'

// The designer's sample: the same renderer and wording selector as issue(), with a made-up holder and ward and no
// signature, ledger row, stored file or OpenBao call. The instance has no ward, so the ward is a placeholder.
export function previewCertificate({ name, identifier, months }, now = new Date()) {
  const wardName = 'Phường mẫu'
  const holderName = 'Nguyễn Văn A'
  const birthDate = '1990-01-01'
  const template = certificateFor(identifier, name)
  return renderConfirmation({
    id: PREVIEW_ID, wardName: wardName.toUpperCase(), holder: { fullName: holderName, birthDate },
    title: template.title, body: template.body({ holderName, birth: formatDate(birthDate), wardName }),
    issuedAt: now, expiresAt: certificateExpiry(now, months), approvedBy: 'Người có thẩm quyền (mẫu)', preview: true,
  })
}

const VN_OFFSET_MS = 7 * 3600e3 // Vietnam has no daylight saving time

// issuedAt + N calendar months, clamped to the month's last day (31 Jan + 1 month = 28/29 Feb), valid through the end of that day in Vietnam.
export function certificateExpiry(issuedAt, months) {
  const local = new Date(issuedAt.getTime() + VN_OFFSET_MS)
  const month = local.getUTCMonth() + months
  const lastDay = new Date(Date.UTC(local.getUTCFullYear(), month + 1, 0)).getUTCDate()
  const day = Math.min(local.getUTCDate(), lastDay)
  return new Date(Date.UTC(local.getUTCFullYear(), month, day, 23, 59, 59, 999) - VN_OFFSET_MS)
}

async function one(io, token, path, what) {
  const [row] = await io.gw(token, path)
  if (!row) throw new Error(`${what} not found`)
  return row
}

const defaultIo = { gw, bffToken, putFile }

export async function issue(job, vars, io = defaultIo) {
  const svc = await io.bffToken()
  // Not filtered by status: a request filed before the procedure was removed still gets its certificate from the last published definition.
  const service = await one(io, svc, `/data/services?code=eq.${encodeURIComponent(vars.serviceCode)}&select=name,jsonld`, 'service')
  const ward = await one(io, svc, `/data/areas?code=eq.${encodeURIComponent(vars.wardCode)}&select=name`, 'ward')
  const months = service.jsonld['x:certificateValidityMonths']
  if (service.jsonld['x:issuesCertificate'] !== true || !Number.isInteger(months) || months < 1) {
    throw new Error(`service ${vars.serviceCode} has no certificate definition`)
  }
  const template = certificateFor(vars.serviceCode, service.name)
  // Flowable returns dates as '1990-05-01T00:00:00Z'.
  const birthDate = String(vars.holderBirthDate ?? '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) throw new Error('holder birth date is missing or invalid')
  const holderName = String(vars.holderName ?? '').trim()
  if (!holderName) throw new Error('holder name is missing')
  if (!vars.signed_by) throw new Error('approver (signed_by) is missing')
  if (!vars.initiator) throw new Error('initiator is missing') // the filer could not see the document

  const issuedAt = new Date()
  const expiresAt = certificateExpiry(issuedAt, months)
  const generated = randomUUID()
  // The name and position come from the officer's token when the sign step was approved; the username is the fallback.
  const approver = { username: String(vars.signed_by), name: String(vars.signed_by_name || vars.signed_by), title: vars.signed_by_title ? String(vars.signed_by_title) : null }
  const rendered = await renderConfirmation({
    id: generated, wardName: ward.name.toUpperCase(), holder: { fullName: holderName, birthDate },
    title: template.title, body: template.body({ holderName, birth: formatDate(birthDate), wardName: ward.name }),
    issuedAt, expiresAt, approvedBy: approver.name, signing: { approver, signedAt: issuedAt }, trial: isGuest(vars.initiator),
  })
  // A certificate is never issued unsigned. The ledger hash below is that of the file after both signatures.
  if (!io.sign) throw new Error('no document signer is configured')
  const pdf = await io.sign({ pdf: rendered, approver, ward: { code: String(vars.wardCode), name: ward.name }, signedAt: issuedAt })
  // Stored before the ledger row so a listed document always has its file. On a retry the ledger returns the
  // first id and that PDF stays; this one is left unused under its own key.
  await io.putFile(`documents/${generated}.pdf`, pdf, 'application/pdf')
  const id = await io.gw(await io.bffToken(), '/data/rpc/issue_document', {
    method: 'POST',
    body: {
      p: {
        id: generated, process_instance_id: job.processInstanceId, service_code: vars.serviceCode,
        holder_name: holderName, holder_birth_date: birthDate, ward_code: vars.wardCode,
        expires_at: expiresAt.toISOString(), pdf_sha256: sha256Hex(pdf), approved_by: vars.signed_by, owner: vars.initiator,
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

// `sign` is the document signer (docSigning.js); it exists only once the certificate tree is ready.
export const issueSteps = (sign) => ({ findIssued, issue: (job, vars) => issue(job, vars, { ...defaultIo, sign }) })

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
