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
// The sources of /nguon (DESIGN.md section 5, Sources page): the four kinds of data VNeGov is built on. Licences and providers come
// from COPYRIGHT.md; nothing here is a figure the project does not hold (no trust level, size or update history).
export const SOURCES = [
  {
    id: 'dia-gioi', tone: 'pink', title: 'Dữ liệu địa giới hành chính', text: 'Phường, xã cũ và đơn vị cấp xã mới sau sắp xếp, để hiểu địa chỉ cũ.',
    scope: 'TP.HCM, Đồng Nai', chip: { tone: 'info', label: 'MIT' }, note: 'Từ dự án nguồn mở vietnamadminunits.',
    kind: 'Dữ liệu mở', format: 'CSV', licence: 'MIT',
    about: 'Bảng đối chiếu phường, xã cũ sang đơn vị cấp xã mới của TP.HCM và Đồng Nai. Trợ lý dùng bảng này khi người dân ghi địa chỉ cũ trong câu hỏi hay trên giấy tờ.',
    provider: { name: 'Dự án nguồn mở vietnamadminunits', url: 'https://github.com/tranngocminhhieu/vietnamadminunits' },
    site: { href: '/do-thi', label: 'Xem trên đồ thị' },
  },
  {
    id: 'van-ban', tone: 'amber', title: 'Văn bản pháp luật', text: 'Điều luật chép nguyên văn từ nguồn chính thức, kèm đường dẫn gốc.',
    scope: 'Luật, nghị định, thông tư', chip: { tone: 'ok', label: 'Công khai' }, note: 'Văn bản quy phạm pháp luật không thuộc đối tượng bảo hộ quyền tác giả.',
    kind: 'Văn bản quy phạm pháp luật', format: 'JSON-LD, trích nguyên văn', licence: 'Không thuộc đối tượng bảo hộ quyền tác giả',
    about: 'Các điều luật mà câu trả lời và quy tắc trích dẫn, chép nguyên văn từ Công báo và cổng thông tin của cơ quan ban hành. Mỗi văn bản ghi đường dẫn gốc và ngày đọc.',
    provider: { name: 'Cơ quan ban hành từng văn bản', url: null },
    site: { href: sourceHref('van-ban', 'bang-chung'), label: 'Xem bằng chứng' },
  },
  {
    id: 'thu-tuc', tone: 'blue', title: 'Thủ tục hành chính', text: 'Thủ tục mẫu đọc từ Cổng Dịch vụ công quốc gia: hồ sơ, lệ phí, thời hạn.',
    scope: 'Thủ tục mẫu', chip: { tone: 'ok', label: 'Công khai' }, note: 'Thông tin công khai, có ghi nguồn trong từng thủ tục.',
    kind: 'Thông tin công khai', format: 'JSON-LD', licence: 'Thông tin công khai',
    about: 'Thành phần hồ sơ, lệ phí, thời hạn và nơi nộp của các thủ tục mẫu, đọc từ Cổng Dịch vụ công quốc gia. Mỗi thủ tục ghi nguồn của nó.',
    provider: { name: 'Cổng Dịch vụ công quốc gia', url: 'https://dichvucong.gov.vn' },
    site: { href: '/thu-tuc', label: 'Xem thủ tục' },
  },
  {
    id: 'quy-trinh', tone: 'purple', title: 'Quy trình nội bộ', text: 'Quy trình giải quyết thủ tục của TP.HCM, so sánh với các tỉnh.',
    scope: 'TP.HCM và các tỉnh', chip: { tone: 'info', label: 'Ghi rõ nguồn' }, note: 'Trích dẫn quyết định gốc, có mã kiểm tra tệp.',
    kind: 'Quyết định công bố quy trình', format: 'JSON, trích từ văn bản gốc', licence: 'Không ghi giấy phép, ghi rõ nguồn khi đăng lại',
    about: 'Các bước, thời gian và người làm của quy trình nội bộ giải quyết thủ tục, trích từ quyết định của TP.HCM và các tỉnh. Mỗi văn bản ghi địa chỉ và mã kiểm tra sha256.',
    provider: { name: 'Ủy ban nhân dân TP.HCM và các tỉnh', url: null },
    site: { href: sourceHref('quy-trinh', 'quy-trinh'), label: 'Xem quy trình' },
  },
]

// Which documents of the evidence (app/data/evidence/evidence.json) each source cites, by the prefix of their id.
const DOC_PREFIXES = {
  'van-ban': ['luat-', 'nd-', 'tt-', 'qd-85-btp', 'lsvn-'],
  'thu-tuc': ['cong-dvc-'],
  'quy-trinh': ['hcm-', 'ha-noi-', 'lam-dong-', 'can-tho-', 'dong-nai-', 'vpub-'],
}

export const sourceById = (id) => SOURCES.find((s) => s.id === id) ?? null

export function documentsFor(id, documents) {
  const prefixes = DOC_PREFIXES[id] ?? []
  return documents.filter((d) => prefixes.some((p) => d.id.startsWith(p)))
}

/** The link to a source's page, on one of its tabs ("tong-quan" by default). */
export function sourceHref(id, tab = 'tong-quan') {
  return `/nguon?id=${id}${tab === 'tong-quan' ? '' : `&tab=${tab}`}`
}

export const TAB_LABELS = {
  'tong-quan': 'Tổng quan', 'bang-chung': 'Bằng chứng', 'doi-chieu': 'Đối chiếu 2014 và 2026', 'quy-trinh': 'Quy trình nội bộ', 'can-xac-minh': 'Cần xác minh',
}

// Fixed per source rather than read from the evidence, so a link to a tab holds while the evidence loads or when it fails.
const TABS = {
  'dia-gioi': [],
  'van-ban': ['bang-chung', 'doi-chieu', 'can-xac-minh'],
  'thu-tuc': ['bang-chung', 'can-xac-minh'],
  'quy-trinh': ['quy-trinh', 'can-xac-minh'],
}

export const tabsOf = (id) => ['tong-quan', ...(TABS[id] ?? [])]

/** The tab asked for when the source has it, else "tong-quan". */
export const tabOf = (id, tab) => (tabsOf(id).includes(tab) ? tab : 'tong-quan')

// Claims and open points span several sources: their figure leads to the tab of Văn bản pháp luật, which links on to the rest, so
// the number clicked is the number found.
export const SUMMARY_HREF = {
  'bang-chung': sourceHref('van-ban', 'bang-chung'),
  'doi-chieu': sourceHref('van-ban', 'doi-chieu'),
  'quy-trinh': sourceHref('quy-trinh', 'quy-trinh'),
  'can-xac-minh': sourceHref('van-ban', 'can-xac-minh'),
}

const PROCEDURE_CODE = /^\d\.\d{6}$/

/** The source a claim group belongs to: Thủ tục hành chính when its subject is a procedure code, else Văn bản pháp luật. */
export const claimSourceOf = (subject) => (PROCEDURE_CODE.test(subject) ? 'thu-tuc' : 'van-ban')

/**
 * The open points of a source (those citing one of its documents, by their `docs` ids) and the others, so its tab can show every
 * point with its own first.
 */
export function verifyFor(id, items) {
  const prefixes = DOC_PREFIXES[id] ?? []
  const isMine = (v) => v.docs.some((d) => prefixes.some((p) => d.startsWith(p)))
  return { mine: items.filter(isMine), rest: items.filter((v) => !isMine(v)) }
}

/**
 * Where an anchor of /nguon from before the evidence moved to the source pages now lives (with the anchor kept when it named a
 * group inside a part), or null for any other anchor.
 */
export function movedAnchor(hash) {
  const anchor = String(hash ?? '').replace(/^#/, '')
  const part = anchor.match(/^(bang-chung|doi-chieu|quy-trinh|can-xac-minh)(?:-|$)/)?.[1]
  if (!part) return null
  const procedure = part === 'bang-chung' && /^bang-chung-\d-\d{6}$/.test(anchor) // the group of a procedure, as 2.000635
  const id = part === 'quy-trinh' ? 'quy-trinh' : procedure ? 'thu-tuc' : 'van-ban'
  return sourceHref(id, part) + (anchor === part ? '' : `#${anchor}`)
}
