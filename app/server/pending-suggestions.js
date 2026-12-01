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
const enc = encodeURIComponent
const fromFile = (file) => `AI đọc từ «${file ?? 'văn bản đã nhập'}»`
const READ_PART = {
  form: { part: 'to-khai', label: 'Tờ khai', what: 'trường', from: fromFile },
  papers: { part: 'giay-to', label: 'Giấy tờ', what: 'giấy tờ', from: fromFile },
  // A steps reading has no file unless one was read: otherwise the AI sketched it from the workflow.
  steps: { part: 'quy-trinh', label: 'Quy trình', what: 'bước', from: (file) => (file ? fromFile(file) : 'AI phác từ quy trình') },
}

// The labels are written out, not read from PART_LABEL, so this module does not import bundles.js (which imports it).
/**
 * What the submitter still has open from the AI: form readings neither applied nor dismissed, and rule suggestions not used.
 * Each entry is a blocker flagged `pending`, so a caller can tell it from a failed check. Without a user there is nothing to ask.
 */
export async function pendingSuggestions({ gw, token, code, user }) {
  if (!user) return []
  const owner = enc(user.username)
  const [readings, suggestions] = await Promise.all([
    gw(token, `/data/service_readings?service_code=eq.${enc(code)}&kind=in.(form,papers,steps)&applied_at=is.null&dismissed_at=is.null&created_by=eq.${owner}&select=kind,file_name,items`),
    gw(token, `/data/rule_suggestions?service_code=eq.${enc(code)}&created_by=eq.${owner}&select=rules`),
  ])
  const blockers = readings.map(({ kind, file_name, items }) => {
    const { part, label, what, from } = READ_PART[kind] ?? READ_PART.form
    return { kind: 'thu-tuc', part, message: `«${label}»: Còn ${items.length} ${what} ${from(file_name)} chưa rà. Hãy rà xong hoặc bỏ lần đọc đó.`, pending: true }
  })
  const rules = suggestions.reduce((sum, row) => sum + row.rules.length, 0)
  if (rules > 0) blockers.push({ kind: 'quy-tac', part: 'quy-tac', message: `«Quy tắc»: Còn ${rules} đề xuất của AI chưa dùng hoặc bỏ.`, pending: true })
  return blockers
}
