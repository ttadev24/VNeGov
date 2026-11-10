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
import { isDeepStrictEqual } from 'node:util'
import { stringify } from 'yaml'
import { STEP_CODE, RESERVED_STEPS, RESERVED_PREFIX, xmlChars } from './flow.js'
import { refuse } from './forms.js'
import { lawStatus, todayVN } from './lawTime.js'
import { loadWorkCalendar } from './workHours.js'

export const FLOW_ROLES = ['mot-cua', 'cong-chuc', 'lanh-dao']

const EXCERPT_LENGTH = 300
// Tạo thành tệp thu-tuc.yaml, theo thứ tự này
export const THU_TUC_KEYS = ['serviceType', 'provider', 'offers', 'processingTime', 'x:processingTimeNote', 'x:verificationTime', 'documentsRequired', 'legislation', 'x:jurisdiction', 'dcterms:source']
// Thứ tự bảng này là thứ tự các thay đổi trong màn hình so sánh
const FIELDS = [
  { field: 'identifier', label: 'Mã thủ tục', layer: 'national' },
  { field: 'name', label: 'Tên thủ tục', layer: 'national' },
  { field: 'serviceType', label: 'Loại thủ tục', layer: 'national' },
  { field: 'provider', label: 'Cơ quan thực hiện', layer: 'national' },
  { field: 'documentsRequired', label: 'Giấy tờ', layer: 'national' },
  { field: 'processingTime', label: 'Thời hạn', layer: 'national' },
  { field: 'x:processingTimeNote', label: 'Ghi chú thời hạn', layer: 'national' },
  { field: 'x:verificationTime', label: 'Thời hạn khi xác minh', layer: 'national' },
  { field: 'offers', label: 'Lệ phí', layer: 'province' },
  { field: 'legislation', label: 'Căn cứ', layer: 'national' },
  { field: 'x:jurisdiction', label: 'Nơi nộp', layer: 'national' },
  { field: 'dcterms:source', label: 'Nguồn', layer: 'national' },
  { field: 'x:fields', label: 'Tờ khai', layer: 'province' },
  { field: 'x:flow', label: 'Luồng', layer: 'province' },
  { field: 'x:xacMinh', label: 'Nhánh xác minh', layer: 'province' },
  { field: 'x:issuesCertificate', label: 'Giấy kết quả', layer: 'province' },
  { field: 'x:certificateValidityMonths', label: 'Giấy kết quả', layer: 'province' },
]
const LABEL = Object.fromEntries(FIELDS.map((f) => [f.field, f.label]))
// A province building on a national layer may not change these; it may add citations, so legislation is checked apart.
export const LOCKED_FIELDS = FIELDS.filter((f) => f.layer === 'national' && f.field !== 'legislation').map((f) => f.field)

const list = (v) => (Array.isArray(v) ? v : [])
const defined = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
const yamlOf = (o) => Buffer.from(stringify(defined(o), { lineWidth: 0 }))

export const excerptOf = (text) => text.slice(0, EXCERPT_LENGTH)

const DURATION = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(\d+)H)?$/
// Tuần là 5 ngày làm việc; tháng không có số ngày cố định nên không quy ra giờ.
export function hoursOf(iso, cal = loadWorkCalendar()) {
  const m = typeof iso === 'string' ? DURATION.exec(iso) : null
  if (!m || m.slice(1).every((x) => x === undefined)) return null
  const [weeks, days, hours] = m.slice(1).map((x) => Number(x ?? 0))
  return (weeks * 5 + days) * cal.dayHours + hours
}

// Luồng mặc định của thủ tục chưa có luồng riêng.
const DEFAULT_STEPS = [
  { ma: 'tiep-nhan', ten: 'Tiếp nhận', vai: 'mot-cua' },
  { ma: 'tham-dinh', ten: 'Thẩm định', vai: 'cong-chuc' },
  { ma: 'ky', ten: 'Ký duyệt', vai: 'lanh-dao' },
]
// Số giờ vô lý (kể cả khi thời hạn không quy ra giờ được) bị từ chối để không có số vô hạn đi tiếp vào đồng hồ hạn.
const MAX_HOURS = 10000

// Đầu và cuối mỗi bước 1/4 tổng làm tròn 0,5 giờ (hoà làm tròn lên), bước giữa lấy phần dư. Thời hạn không quy ra giờ được thì mỗi bước 0 giờ để người soạn tự điền.
export function defaultFlow(iso) {
  const total = hoursOf(iso) ?? 0
  const edge = Math.round(total / 2) / 2
  const hours = [edge, total - 2 * edge, edge]
  return DEFAULT_STEPS.map((step, i) => ({ ...step, so_gio: hours[i] }))
}

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isCitation = (c) => isRecord(c) && typeof c.id === 'string' && typeof c.trich === 'string'

// Gói đã ký vẫn có thể sai dạng, nên mọi khoá có mặt đều được kiểm dạng trước khi ghép.
function layerErrors(nat, data) {
  const errors = []
  const files = { 'thu-tuc.yaml': nat, ...Object.fromEntries(['luong.yaml', 'to-khai.yaml', 'giay-ket-qua.yaml', 'ghi-de.yaml'].map((n) => [n, data[n]])) }
  for (const [name, file] of Object.entries(files)) {
    if (file !== undefined && !isRecord(file)) errors.push(`${name}: không phải một bản ghi`)
  }
  for (const name of ['luong.yaml', 'to-khai.yaml', 'giay-ket-qua.yaml']) {
    if (data[name] === undefined) errors.push(`Gói tỉnh thiếu ${name}`)
  }
  const citations = (at, v) => {
    if (v === undefined) return
    if (!Array.isArray(v)) errors.push(`${at}: phải là danh sách`)
    else if (!v.every(isCitation)) errors.push(`${at}: mỗi căn cứ cần id và trich dạng chuỗi`)
  }
  citations('thu-tuc.yaml legislation', nat?.legislation)
  if (nat?.offers !== undefined && !isRecord(nat.offers)) errors.push('thu-tuc.yaml offers: không phải một bản ghi')
  // A malformed ceiling must never read as "no ceiling": a province would then slip a branch past the national deadline.
  if (nat?.['x:verificationTime'] !== undefined && hoursOf(nat['x:verificationTime']) === null) errors.push('thu-tuc.yaml x:verificationTime: phải là thời hạn ISO 8601 quy ra giờ được, ví dụ P5D')
  if (nat?.documentsRequired !== undefined && !Array.isArray(nat.documentsRequired)) errors.push('thu-tuc.yaml documentsRequired: phải là danh sách')
  if (data['to-khai.yaml'] && !Array.isArray(data['to-khai.yaml']['x:fields'])) errors.push('to-khai.yaml: x:fields phải là danh sách')
  const result = data['giay-ket-qua.yaml']
  if (isRecord(result)) {
    if (typeof result['x:issuesCertificate'] !== 'boolean') errors.push('giay-ket-qua.yaml: x:issuesCertificate phải là true hoặc false')
    const months = result['x:certificateValidityMonths']
    if (months !== undefined && !(Number.isInteger(months) && months >= 1)) errors.push('giay-ket-qua.yaml: x:certificateValidityMonths phải là số nguyên từ 1')
  }
  const ghiDe = data['ghi-de.yaml']
  if (isRecord(ghiDe)) {
    citations('ghi-de.yaml can_cu_them', ghiDe.can_cu_them)
    if (Object.hasOwn(ghiDe, 'offers')) {
      if (!isRecord(ghiDe.offers)) errors.push('ghi-de.yaml offers: không phải một bản ghi')
      if (!Array.isArray(ghiDe.can_cu_them) || !ghiDe.can_cu_them.length) errors.push('ghi-de.yaml: lệ phí do tỉnh quyết phải kèm ít nhất một căn cứ trong can_cu_them')
    }
  }
  return errors
}

export function compose(national, province) {
  const nat = (national ?? province).data['thu-tuc.yaml']
  if (nat === undefined) throw refuse(['Gói không có thu-tuc.yaml để làm lớp quốc gia'])
  const { data, manifest } = province
  const errors = layerErrors(nat, data)
  if (errors.length) throw refuse(errors)
  const seen = new Set()
  const cites = [...list(nat.legislation), ...list(data['ghi-de.yaml']?.can_cu_them)].filter((c) => !seen.has(c.id) && seen.add(c.id))
  const service = defined({
    '@type': 'GovernmentService',
    identifier: manifest.ma,
    name: manifest.ten,
    serviceType: nat.serviceType,
    provider: nat.provider,
    offers: data['ghi-de.yaml']?.offers ?? nat.offers,
    processingTime: nat.processingTime,
    'x:processingTimeNote': nat['x:processingTimeNote'],
    'x:verificationTime': nat['x:verificationTime'],
    documentsRequired: nat.documentsRequired,
    legislation: cites.map((c) => c.id),
    'x:jurisdiction': nat['x:jurisdiction'],
    'x:fields': data['to-khai.yaml']?.['x:fields'],
    'x:issuesCertificate': data['giay-ket-qua.yaml']?.['x:issuesCertificate'],
    'x:certificateValidityMonths': data['giay-ket-qua.yaml']?.['x:certificateValidityMonths'],
    'dcterms:source': nat['dcterms:source'],
    'x:flow': data['luong.yaml']?.buoc,
    'x:xacMinh': data['luong.yaml']?.xac_minh,
  })
  return { service, excerpts: cites.map((c) => ({ id: c.id, trich: c.trich })) }
}

// Mỗi căn cứ thành { id, trich }: mã trần lấy trích từ kho luật; { id, trich } do người duyệt chọn (M07 D12) giữ trích đó
// khi nó là nguyên văn của Điều. Mã không có trong kho hay trích không nguyên văn vào errors.
function citationsOf(entries, articles, errors) {
  const text = new Map(articles.map((a) => [a.id, a.text]))
  const cites = []
  for (const entry of entries) {
    const id = typeof entry === 'string' ? entry : entry?.id
    if (!text.has(id)) errors.push(`Căn cứ ${id} không có trong kho luật`)
    else if (typeof entry === 'string') cites.push({ id, trich: excerptOf(text.get(id)) })
    else if (typeof entry.trich === 'string' && entry.trich && text.get(id).includes(entry.trich)) cites.push({ id, trich: entry.trich })
    else errors.push(`Căn cứ ${id}: đoạn trích không phải nguyên văn của Điều trong kho luật`)
  }
  return cites
}

function thuTucYaml(service, articles, errors) {
  const body = Object.fromEntries(THU_TUC_KEYS.map((k) => [k, service[k]]))
  body.legislation = citationsOf(list(service.legislation), articles, errors)
  return yamlOf(body)
}

export function nationalFiles(service, articles) {
  const errors = []
  const file = thuTucYaml(service, articles, errors)
  if (errors.length) throw refuse(errors)
  return new Map([['thu-tuc.yaml', file]])
}

const nationalOf = (national) => ({ identifier: national.manifest.ma, name: national.manifest.ten, ...national.data['thu-tuc.yaml'] })

// The national values as a draft holds them, unchanged, so a draft copied from them passes provinceFiles.
export function nationalService(national) {
  const nat = nationalOf(national)
  return defined({ '@type': 'GovernmentService', ...nat, legislation: list(nat.legislation).map((c) => c?.id) })
}

// An article whose law is not in the store cannot be named, so it counts as missing like an absent one.
// Order of precedence: missing, replaced, expired (its law ended before `today`), pending (its law takes effect after `today`), ok.
export function citationStatus(ids, articles, laws, today = todayVN()) {
  const lawBySlug = new Map(laws.map((l) => [l.slug, l]))
  const byId = new Map(articles.filter((a) => lawBySlug.has(a.law_slug)).map((a) => [a.id, a]))
  return ids.map((id) => {
    const a = byId.get(id)
    if (!a) return { id, status: 'missing', label: null, replacedBy: null }
    const law = lawBySlug.get(a.law_slug)
    const label = `${law.number} – ${a.number == null ? 'Phụ lục' : `Điều ${a.number}`}. ${a.title}`
    if (a.replaced_by) return { id, status: 'replaced', label, replacedBy: a.replaced_by }
    const status = lawStatus(law, today)
    if (status === 'expired') return { id, status, label, replacedBy: null, effectiveTo: law.effective_to }
    if (status === 'pending') return { id, status, label, replacedBy: null, effectiveFrom: law.effective_from }
    return { id, status: 'ok', label, replacedBy: null }
  })
}

// What each locked field holds in a national package, so the Studio can offer it back to a draft that differs.
export function lockedValues(national) {
  const nat = nationalOf(national)
  return Object.fromEntries(LOCKED_FIELDS.map((f) => [f, nat[f]]))
}

export function provinceFiles(service, national, articles) {
  const errors = []
  const files = new Map()
  const ids = list(service.legislation)
  if (!national) {
    files.set('thu-tuc.yaml', thuTucYaml(service, articles, errors))
  } else {
    const nat = nationalOf(national)
    for (const field of LOCKED_FIELDS) {
      if (!isDeepStrictEqual(service[field], nat[field])) errors.push(`${LABEL[field]} do lớp quốc gia quy định, tỉnh không được đổi`)
    }
    const natIds = list(nat.legislation).map((c) => c?.id)
    const dropped = natIds.filter((id) => !ids.includes(id))
    if (dropped.length) errors.push(`${LABEL.legislation} của lớp quốc gia không được bỏ: ${dropped.join(', ')}`)
    const extra = citationsOf(ids.filter((id) => !natIds.includes(id)), articles, errors)
    const feeChanged = !isDeepStrictEqual(service.offers, nat.offers)
    if (feeChanged && !extra.length) errors.push(`${LABEL.offers} khác lớp quốc gia thì phải kèm ít nhất một căn cứ của tỉnh`)
    if (feeChanged || extra.length) {
      files.set('ghi-de.yaml', yamlOf({ offers: feeChanged ? service.offers : undefined, can_cu_them: extra.length ? extra : undefined }))
    }
  }
  if (errors.length) throw refuse(errors)
  files.set('luong.yaml', yamlOf({ buoc: service['x:flow'], xac_minh: service['x:xacMinh'] ?? undefined }))
  files.set('to-khai.yaml', yamlOf({ 'x:fields': service['x:fields'] }))
  files.set('giay-ket-qua.yaml', yamlOf({ 'x:issuesCertificate': service['x:issuesCertificate'], 'x:certificateValidityMonths': service['x:certificateValidityMonths'] }))
  files.set('thu-tuc.jsonld', Buffer.from(JSON.stringify(service, null, 2)))
  return files
}

const isHalfHours = (n) => Number.isFinite(n) && n >= 0 && Number.isInteger(n * 2)

// Trả lời lỗi số giờ của một bước hoặc nhánh, hoặc null khi đạt.
function hoursError(at, hours, limit) {
  if (!isHalfHours(hours)) return `${at}: số giờ phải là số không âm, bội của 0,5`
  if (hours > (limit ?? MAX_HOURS)) return `${at}: số giờ (${hours}) vượt ${limit === null ? 'mức tối đa' : `thời hạn giải quyết (${limit} giờ)`}`
  return null
}

const MIN_STEPS = 3
const MAX_STEPS = 12
const MAX_NAME = 80

// Lỗi của từng bước, độc lập với các bước khác.
function stepErrors(step, at, limit, seen) {
  const errors = []
  if (!isRecord(step)) return { errors: [`${at}: không phải một bản ghi`], hours: null }
  if (typeof step.ma !== 'string' || !STEP_CODE.test(step.ma)) errors.push(`${at}: mã bước phải bắt đầu bằng chữ thường, chỉ gồm chữ thường, số hoặc "-", tối đa 40 ký tự`)
  else if (RESERVED_STEPS.includes(step.ma) || step.ma.startsWith(RESERVED_PREFIX)) errors.push(`${at}: mã "${step.ma}" do hệ thống dùng, hãy đặt mã khác`)
  else if (seen.has(step.ma)) errors.push(`${at}: mã "${step.ma}" bị trùng`)
  else seen.add(step.ma)
  if (typeof step.ten !== 'string' || !step.ten.trim() || step.ten.length > MAX_NAME) errors.push(`${at}: tên bước phải có từ 1 đến ${MAX_NAME} ký tự`)
  // Flowable evaluates a user task's name, and dropping illegal characters could join "$" and "{", so the check reads the text as the BPMN will hold it.
  else if (/[$#]\{/.test(xmlChars(step.ten))) errors.push(`${at}: tên bước không được chứa "\${" hoặc "#{"`)
  if (!FLOW_ROLES.includes(step.vai)) errors.push(`${at}: vai phải là một trong ${FLOW_ROLES.join(', ')}`)
  const bad = hoursError(at, step.so_gio, limit)
  if (bad) errors.push(bad)
  return { errors, hours: bad ? null : step.so_gio }
}

// Hình dạng luồng, một nguồn cho câu lỗi (structureErrors) và danh sách luật (flowRules).
function shapeOf(flow) {
  const roles = Array.isArray(flow) ? flow.map((s) => (isRecord(s) ? s.vai : null)) : []
  const sign = roles.lastIndexOf('lanh-dao')
  return {
    roles,
    sign,
    // Một vai sai chính tả đã có câu lỗi riêng ở bước đó, nên chỉ vai hợp lệ nhưng không phải Một cửa mới tính là sai ở đây.
    wrongFirst: FLOW_ROLES.includes(roles[0]) && roles[0] !== 'mot-cua',
    noClerk: sign >= 0 && !roles.slice(0, sign).includes('cong-chuc'),
    lateSteps: sign < 0 ? [] : roles.flatMap((vai, i) => (i > sign && vai !== 'mot-cua' ? [i] : [])),
  }
}

// Hình dạng luồng: bước đầu, bước ký (Lãnh đạo cuối), Công chức trước bước ký, chỉ Một cửa sau bước ký.
function structureErrors(flow) {
  const { sign, wrongFirst, noClerk, lateSteps } = shapeOf(flow)
  const errors = []
  if (wrongFirst) errors.push('Bước đầu tiên phải thuộc vai mot-cua (Một cửa)')
  if (sign < 0) {
    errors.push('Luồng cần ít nhất một bước vai lanh-dao (Lãnh đạo) để ký duyệt')
    return errors
  }
  if (noClerk) errors.push('Luồng cần ít nhất một bước vai cong-chuc (Công chức) trước bước ký duyệt')
  for (const i of lateSteps) errors.push(`Bước ${i + 1}: sau bước ký duyệt chỉ có bước thuộc vai mot-cua (Một cửa)`)
  // Bước trả kết quả tự thêm dùng mã này, nên một bước khác không được mang nó khi chưa có bước nào sau bước ký.
  if (sign === flow.length - 1 && flow.some((s) => s?.ma === 'tra-ket-qua')) errors.push('Mã "tra-ket-qua" dành cho bước trả kết quả sau bước ký duyệt, hãy đặt mã khác')
  return errors
}

function branchErrors(xacMinh, flow) {
  if (!isRecord(xacMinh)) return ['Nhánh xác minh: không phải một bản ghi']
  const errors = []
  if (xacMinh.vai !== 'cong-chuc') errors.push('Nhánh xác minh: vai phải là cong-chuc')
  const bad = hoursError('Nhánh xác minh', xacMinh.so_gio, null)
  if (bad) errors.push(bad)
  if (xacMinh.buoc !== undefined && xacMinh.buoc !== null) {
    const sign = flow.findLastIndex((s) => s?.vai === 'lanh-dao')
    const at = flow.findIndex((s) => s?.ma === xacMinh.buoc)
    if (at < 0) errors.push(`Nhánh xác minh: bước "${xacMinh.buoc}" không có trong luồng`)
    else if (flow[at].vai !== 'cong-chuc' || (sign >= 0 && at > sign)) errors.push(`Nhánh xác minh: bước "${xacMinh.buoc}" phải là bước cong-chuc trước bước ký duyệt`)
  }
  return errors
}

const hoursFit = (hours, limit) => isHalfHours(hours) && hours <= (limit ?? MAX_HOURS)

// Thời hạn khi xác minh là thời hạn của cả hồ sơ có xác minh, nên đường chính cộng nhánh không vượt nó. Trả các số của câu lỗi, hoặc null khi đạt hay khi chưa xét được: không có trần, hoặc giờ của nhánh hay của một bước sai dạng (chúng đã có câu lỗi riêng). Một bước vượt thời hạn giải quyết vẫn được cộng, như luật tổng giờ, để dòng của nhánh không hiện đạt khi đường chính đã vượt.
function overCap(flow, xacMinh, verificationTime) {
  const cap = hoursOf(verificationTime)
  if (cap === null || !isRecord(xacMinh) || !hoursFit(xacMinh.so_gio, null) || !Array.isArray(flow)) return null
  const hours = flow.map((s) => (isRecord(s) && hoursFit(s.so_gio, null) ? s.so_gio : null))
  if (hours.includes(null)) return null
  const main = hours.reduce((n, h) => n + h, 0)
  return main + xacMinh.so_gio > cap ? { branch: xacMinh.so_gio, cap, main } : null
}

export function flowErrors(flow, processingTime, xacMinh, verificationTime) {
  if (!Array.isArray(flow) || flow.length < MIN_STEPS || flow.length > MAX_STEPS) return [`Luồng xử lý cần từ ${MIN_STEPS} đến ${MAX_STEPS} bước`]
  const limit = hoursOf(processingTime)
  const seen = new Set()
  const results = flow.map((step, i) => stepErrors(step, `Bước ${i + 1}`, limit, seen))
  const errors = results.flatMap((r) => r.errors)
  errors.push(...structureErrors(flow))
  if (results.every((r) => r.hours !== null)) {
    const total = results.reduce((n, r) => n + r.hours, 0)
    if (limit !== null && total > limit) errors.push(`Tổng số giờ của luồng (${total}) vượt thời hạn giải quyết (${limit} giờ)`)
  }
  if (xacMinh !== undefined && xacMinh !== null) errors.push(...branchErrors(xacMinh, flow))
  const over = overCap(flow, xacMinh, verificationTime)
  // A working day of odd minutes gives hours such as 39.1666…, too long to read in a sentence.
  const shown = (h) => Math.round(h * 100) / 100
  // A main line already past the cap leaves no hours to any branch, so the sentence names the main line, not the branch.
  if (over && over.main > over.cap) errors.push(`Đường chính đã dùng ${over.main} giờ, vượt thời hạn khi xác minh ${shown(over.cap)} giờ`)
  else if (over) errors.push(`Nhánh xác minh ${over.branch} giờ, tối đa ${shown(over.cap - over.main)} giờ (thời hạn khi xác minh ${shown(over.cap)} giờ, đường chính đã dùng ${over.main} giờ)`)
  return errors
}

// Các luật hình dạng và tổng giờ của luồng dưới dạng danh sách đạt/không đạt cho trang soạn, cùng nguồn với flowErrors; khi gói quốc gia đặt thời hạn khi xác minh thì thêm luật giờ của nhánh. Không phủ lỗi từng bước (mã, tên, vai sai, dạng giờ), mã tra-ket-qua ở bước ký cuối, vai và bước gắn của nhánh xác minh: flowErrors rỗng khi mọi luật đạt chỉ đúng với luồng mà các phần đó hợp lệ.
export function flowRules(flow, processingTime, xacMinh, verificationTime) {
  const { sign, wrongFirst, noClerk, lateSteps } = shapeOf(flow)
  const steps = Array.isArray(flow) ? flow : []
  const limit = hoursOf(processingTime)
  const hours = steps.map((s) => (isRecord(s) ? s.so_gio : undefined))
  // Giờ sai dạng đã có câu lỗi riêng ở bước đó; luật tổng giờ chỉ xét khi mọi bước đúng dạng. Một bước vượt hạn đã là lỗi riêng, nhưng tổng của nó vẫn vượt hạn nên luật này cũng báo.
  const allValid = hours.every(isHalfHours)
  const total = allValid ? hours.reduce((n, h) => n + h, 0) : 0
  const rules = [
    { id: 'step-count', ok: steps.length >= MIN_STEPS && steps.length <= MAX_STEPS },
    { id: 'first-mot-cua', ok: !wrongFirst },
    { id: 'clerk-before-sign', ok: !noClerk },
    { id: 'sign-lanh-dao', ok: sign >= 0 },
    { id: 'after-sign-mot-cua', ok: lateSteps.length === 0 },
    { id: 'hours', ok: limit === null || !allValid || total <= limit },
  ]
  if (hoursOf(verificationTime) !== null) rules.push({ id: 'branch-hours', ok: overCap(flow, xacMinh, verificationTime) === null })
  return rules
}

function excerptErrors(excerpts, articles) {
  if (!Array.isArray(excerpts)) return ['Danh sách đoạn trích căn cứ không hợp lệ']
  const text = new Map(articles.map((a) => [a.id, a.text]))
  return excerpts.flatMap((e) => {
    if (typeof e?.id !== 'string' || typeof e.trich !== 'string' || !e.trich) return [`Căn cứ ${e?.id ?? '(không có mã)'}: thiếu đoạn trích`]
    if (!text.has(e.id)) return [`Căn cứ ${e.id} không có trong kho luật`]
    return text.get(e.id).includes(e.trich) ? [] : [`Căn cứ ${e.id}: đoạn trích không phải nguyên văn của Điều trong kho luật`]
  })
}

export function guardErrors({ service, excerpts, articles }) {
  return [...excerptErrors(excerpts, articles), ...flowErrors(service['x:flow'], service.processingTime, service['x:xacMinh'], service['x:verificationTime'])]
}

export function diffServices(before, after) {
  const diff = { national: [], province: [] }
  for (const { field, label, layer } of FIELDS) {
    const [was, now] = [before?.[field], after?.[field]]
    if (!isDeepStrictEqual(was, now)) diff[layer].push({ field, label, before: was, after: now })
  }
  return diff
}
