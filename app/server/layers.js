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
import { refuse } from './forms.js'
import { loadWorkCalendar } from './workHours.js'

export const FLOW_ROLES = ['mot-cua', 'cong-chuc', 'lanh-dao']

const EXCERPT_LENGTH = 300
// Tạo thành tệp thu-tuc.yaml, theo thứ tự này
const THU_TUC_KEYS = ['serviceType', 'provider', 'offers', 'processingTime', 'x:processingTimeNote', 'documentsRequired', 'legislation', 'x:jurisdiction', 'dcterms:source']
// Thứ tự bảng này là thứ tự các thay đổi trong màn hình so sánh
const FIELDS = [
  { field: 'identifier', label: 'Mã thủ tục', layer: 'national' },
  { field: 'name', label: 'Tên thủ tục', layer: 'national' },
  { field: 'serviceType', label: 'Loại thủ tục', layer: 'national' },
  { field: 'provider', label: 'Cơ quan thực hiện', layer: 'national' },
  { field: 'documentsRequired', label: 'Giấy tờ', layer: 'national' },
  { field: 'processingTime', label: 'Thời hạn', layer: 'national' },
  { field: 'x:processingTimeNote', label: 'Ghi chú thời hạn', layer: 'national' },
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

// Ba bước cố định theo vai; tra-ket-qua (mot-cua) là bước cuối tuỳ chọn.
const SPINE = [
  { ma: 'tiep-nhan', ten: 'Tiếp nhận', vai: 'mot-cua' },
  { ma: 'tham-dinh', ten: 'Thẩm định', vai: 'cong-chuc' },
  { ma: 'ky', ten: 'Ký duyệt', vai: 'lanh-dao' },
]
const RESULT_STEP = { ma: 'tra-ket-qua', vai: 'mot-cua' }
// Số giờ vô lý (kể cả khi thời hạn không quy ra giờ được) bị từ chối để không có số vô hạn đi tiếp vào đồng hồ hạn.
const MAX_HOURS = 10000

// Đầu và cuối mỗi bước 1/4 tổng làm tròn 0,5 giờ (hoà làm tròn lên), bước giữa lấy phần dư. Thời hạn không quy ra giờ được thì mỗi bước 0 giờ để người soạn tự điền.
export function defaultFlow(iso) {
  const total = hoursOf(iso) ?? 0
  const edge = Math.round(total / 2) / 2
  const hours = [edge, total - 2 * edge, edge]
  return SPINE.map((step, i) => ({ ...step, so_gio: hours[i] }))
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

// Mỗi mã căn cứ thành { id, trich } với trích lấy từ kho luật; mã không có trong kho vào errors.
function citationsOf(ids, articles, errors) {
  const text = new Map(articles.map((a) => [a.id, a.text]))
  const cites = []
  for (const id of ids) {
    if (text.has(id)) cites.push({ id, trich: excerptOf(text.get(id)) })
    else errors.push(`Căn cứ ${id} không có trong kho luật`)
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

function flowErrors(flow, processingTime, xacMinh) {
  if (!Array.isArray(flow) || !flow.length) return ['Luồng xử lý cần ít nhất một bước']
  const limit = hoursOf(processingTime)
  const errors = []
  let total = 0
  let hoursOk = true
  flow.forEach((step, i) => {
    const at = `Bước ${i + 1}`
    if (!isRecord(step)) {
      errors.push(`${at}: không phải một bản ghi`)
      return
    }
    const expected = SPINE[i] ?? (i === SPINE.length ? RESULT_STEP : null)
    if (!expected) {
      errors.push(`${at}: luồng chỉ có ba bước ${SPINE.map((x) => x.ma).join(', ')} và tuỳ chọn ${RESULT_STEP.ma} ở cuối`)
      return
    }
    if (step.ma !== expected.ma) errors.push(`${at}: phải là bước "${expected.ma}", không phải "${step.ma}"`)
    else if (step.vai !== expected.vai) errors.push(`${at}: bước "${expected.ma}" thuộc vai ${expected.vai}`)
    if (typeof step.ten !== 'string' || !step.ten.trim()) errors.push(`${at}: thiếu tên bước`)
    const bad = hoursError(at, step.so_gio, limit)
    if (bad) {
      errors.push(bad)
      hoursOk = false
    } else total += step.so_gio
  })
  for (const step of SPINE.slice(flow.length)) errors.push(`Luồng thiếu bước "${step.ma}"`)
  if (hoursOk && limit !== null && total > limit) errors.push(`Tổng số giờ của luồng (${total}) vượt thời hạn giải quyết (${limit} giờ)`)
  if (xacMinh !== undefined && xacMinh !== null) {
    // shortcut: giờ nhánh chỉ bị chặn bởi thời hạn từng thủ tục chứ không cộng vào tổng đường chính vì chưa có dữ liệu luật riêng cho nhánh, thêm khi nhập dữ liệu thật
    if (!isRecord(xacMinh)) errors.push('Nhánh xác minh: không phải một bản ghi')
    else {
      if (xacMinh.vai !== 'cong-chuc') errors.push('Nhánh xác minh: vai phải là cong-chuc')
      const bad = hoursError('Nhánh xác minh', xacMinh.so_gio, limit)
      if (bad) errors.push(bad)
    }
  }
  return errors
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
  return [...excerptErrors(excerpts, articles), ...flowErrors(service['x:flow'], service.processingTime, service['x:xacMinh'])]
}

export function diffServices(before, after) {
  const diff = { national: [], province: [] }
  for (const { field, label, layer } of FIELDS) {
    const [was, now] = [before?.[field], after?.[field]]
    if (!isDeepStrictEqual(was, now)) diff[layer].push({ field, label, before: was, after: now })
  }
  return diff
}
