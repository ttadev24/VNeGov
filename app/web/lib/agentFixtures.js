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
const T0 = Date.parse('2026-11-25T13:54:27.000Z')

export const ev = (seq, type, data, at = new Date(T0 + seq).toISOString()) => ({ seq, at, type, data })

const say = (seq, key, text) => ev(seq, 'say', { key, text })
const start = (seq, step, skills = [], tool = step) => ev(seq, 'step.start', { step, tool, skills: skills.map((name) => ({ name, sha256: null })) })
const done = (seq, step, summary, data = {}, more = {}) => ev(seq, 'step.done', { step, summary, data, sources: [], ms: 1, ...more })
const progress = (step, text, ...seqs) => seqs.map((seq) => ev(seq, 'step.progress', { step, text }))
const bySeq = (events) => events.sort((a, b) => a.seq - b.seq)

const TITLES = [
  'Kiểm tra, tiếp nhận và chuyển hồ sơ cho cơ quan chuyên môn xử lý',
  'Phân công giải quyết hồ sơ',
  'Thẩm định, xử lý hồ sơ',
  'Xem xét, trình duyệt hồ sơ',
  'Phê duyệt kết quả',
  'Phát hành',
  'Trả kết quả',
]

export const S7 = TITLES.map((title, i) => ({
  id: `b${i + 1}`, kind: i ? 'task' : 'start', title, next: i < TITLES.length - 1 ? [{ to: `b${i + 2}` }] : [],
}))

export const S7end = S7.map((s) => (s.id === 'b7' ? { ...s, kind: 'end' } : s))

export const S8 = [...S7end, { id: 'b8', kind: 'task', title: 'Lãnh đạo ký duyệt', next: [{ to: 'b5', label: 'Đạt' }, { to: 'b6', label: 'Chưa đạt' }] }]

const ARTICLES = [
  { id: 'nd-23-2015/dieu-17', title: 'Thẩm quyền và trách nhiệm cấp bản sao từ sổ gốc' },
  { id: 'nd-23-2015/dieu-19', title: 'Thủ tục cấp bản sao từ sổ gốc' },
]
const ARTICLE_SOURCES = ARTICLES.map(({ id }) => ({ article: id }))
const FILE_SHA = '9f2c…'
const FIELDS = ['Họ, chữ đệm, tên', 'Số căn cước', 'Nơi cư trú', 'Loại bản sao đề nghị cấp', 'Số lượng bản sao'].map((label, i) => ({
  key: `f${i + 1}`, kind: 'field', value: { id: `truong_${i + 1}`, label, type: 'text', required: true }, quote: label, span: null, quoteStatus: 'found', flags: [],
}))
const rulesOf = (article) => [1, 2].map((n) => ({
  when: { any: [{ fact: 'nguoi-nop', in: ['uy-quyen'] }] },
  then: [{ op: 'note', text: `Lưu ý ${n}` }],
  basis: { article, quote: 'người được ủy quyền hợp pháp' },
}))

const NO_END = 'Cần ít nhất một bước kết thúc.'
const UNREACHED = 'Bước «Lãnh đạo ký duyệt» không tới được từ bước bắt đầu.'
const END_FIX = { rule: 'thieu-ket-thuc-mot', stepId: 'b7', before: S7[6], after: S7end[6] }

const READING = { kind: 'thu-tuc', part: 'to-khai', message: '«Tờ khai»: Còn 5 trường AI đọc từ «to-khai-mau.docx» chưa rà. Hãy rà xong hoặc bỏ lần đọc đó.', pending: true }
const RULES = { kind: 'quy-tac', part: 'quy-tac', message: '«Quy tắc»: Còn 4 đề xuất của AI chưa dùng hoặc bỏ.', pending: true }
const TODO = [READING, RULES, { kind: 'quy-trinh', part: 'quy-trinh', message: '«Quy trình»: Còn 7 bước chưa giữ', pending: true }]
const REVISED_TODO = [
  READING,
  RULES,
  { kind: 'quy-trinh', part: 'quy-trinh', message: '«Quy trình»: Còn 8 bước chưa giữ', pending: true },
  { kind: 'quy-trinh', part: 'quy-trinh', message: `«Quy trình»: ${UNREACHED}` },
]

/** The real run of 25/11 for procedure 1.004873, with its data cut short. */
export const RUN_25_11 = bySeq([
  ev(1, 'run.start', {
    agent: 'dung-thu-tuc', model: 'qwen3:4b-instruct', provider: 'local',
    files: [{ name: 'to-khai-mau.docx', label: 'to-khai' }, { name: 'qt-cap-ban-sao.docx', label: 'quy-trinh' }],
  }),
  say(2, 'bat-dau', 'Tôi bắt đầu dựng thủ tục. Bạn có thể xem từng việc tôi làm.'),
  start(3, 'tra_ma_thu_tuc'),
  done(4, 'tra_ma_thu_tuc', 'Thủ tục này đã có trong hệ thống, giữ nguyên nội dung đang có.', { source: 'row', legislation: ARTICLES.map((a) => a.id), nationalFields: [] }, { ms: 7 }),
  say(5, 'thu-tuc-da-co', 'Thủ tục này đã có trong hệ thống. Tôi giữ nguyên thông tin chung và giấy tờ đang có.'),
  ev(6, 'step.skip', { step: 'trich_can_cu', because: 'khong-co-tep' }),
  ev(7, 'step.start', { step: 'doc_to_khai', tool: 'doc_to_khai', skills: [{ name: 'doc-mau-to-khai', sha256: '2a3a…' }] }),
  start(8, 'tra_dieu_luat'),
  ...progress('doc_to_khai', 'Đang đọc mẫu tờ khai', 9, 12, 13, 14, 15, 16),
  done(10, 'tra_dieu_luat', 'Có 2 Điều trong kho điều luật.', { articles: ARTICLES }, { sources: ARTICLE_SOURCES, ms: 2 }),
  say(11, 'can-cu-xong', 'Tôi tìm được 2 Điều luật làm căn cứ. Bạn kiểm tra lại nhé.'),
  done(17, 'doc_to_khai', 'Đã đọc 5 ô cần điền trong tệp «to-khai-mau.docx».', { readingId: 'r1', count: 5, items: FIELDS }, { sources: [{ sha256: FILE_SHA }], ms: 5751 }),
  say(18, 'to-khai-xong', 'Tôi đã đọc tệp «to-khai-mau.docx» và thấy 5 ô cần điền. Bạn xem lại từng ô nhé.'),
  start(19, 'phac_quy_trinh', ['phac-quy-trinh-qd3424']),
  ...progress('phac_quy_trinh', 'Đang phác quy trình', 20, 21, 22, 23, 24, 25, 26, 27),
  done(28, 'phac_quy_trinh', 'Đã phác 7 bước.', { draftId: 'd1', steps: S7 }, { ms: 16521 }),
  say(29, 'phac-xong', 'Tôi đã phác quy trình gồm 7 bước. Bạn xem rồi giữ, sửa hoặc bỏ từng bước.'),
  start(30, 'de_xuat_quy_tac', ['dat-quy-tac-neu-thi']),
  start(31, 'kiem_cau_truc'),
  done(32, 'kiem_cau_truc', 'Quy trình còn 1 lỗi cấu trúc.', { errors: [NO_END] }),
  ...progress('de_xuat_quy_tac', 'Đang đề xuất quy tắc', 33, 39, 40),
  start(34, 'tu_sua_cau_truc', ['tu-sua-cau-truc']),
  done(35, 'tu_sua_cau_truc', 'Đã sửa 1 lỗi cấu trúc.', { fixes: [END_FIX], steps: S7end }, { fix: END_FIX }),
  say(36, 'tu-sua', 'Tôi đã tự sửa một lỗi. Quy trình chưa có bước kết thúc, nên tôi đặt bước «Trả kết quả» làm bước kết thúc.'),
  start(37, 'kiem_lai_cau_truc', [], 'kiem_cau_truc'),
  done(38, 'kiem_lai_cau_truc', 'Không thấy lỗi cấu trúc.', { errors: [] }),
  done(41, 'de_xuat_quy_tac', 'Đề xuất 4 quy tắc từ 2 Điều luật.', { byArticle: Object.fromEntries(ARTICLES.map(({ id }) => [id, rulesOf(id)])) }, { sources: ARTICLE_SOURCES, ms: 15600 }),
  say(42, 'quy-tac-xong', 'Tôi đề xuất 4 quy tắc từ 2 Điều luật. Bạn xem rồi chọn dùng hoặc bỏ.'),
  start(43, 'kiem_goi'),
  done(44, 'kiem_goi', 'Còn 3 việc trước khi trình.', { blockers: TODO, changed: true }),
  say(45, 'con-viec', 'Còn 3 việc trước khi trình.'),
  ev(46, 'run.done', { todo: TODO }),
])

/** The same run going on after one chat sentence. */
export const REVISE_25_11 = bySeq([
  ev(47, 'answer', { id: 'message', prompt: 'Gộp bước 1 và bước 2 thành một bước tiếp nhận, và thêm bước Lãnh đạo ký duyệt trước bước trả kết quả' }),
  start(48, 'sua_quy_trinh', ['phac-quy-trinh-qd3424']),
  ...progress('sua_quy_trinh', 'Đang sửa quy trình', 49),
  done(50, 'sua_quy_trinh', 'Đã sửa quy trình, hiện có 8 bước.', { draftId: 'd1', steps: S8, refused: [], changed: true }, { ms: 7868 }),
  say(51, 'sua-xong', 'Tôi đã sửa quy trình theo yêu cầu, giờ quy trình có 8 bước. Bạn xem lại các bước vừa đổi nhé.'),
  start(52, 'kiem_cau_truc'),
  done(53, 'kiem_cau_truc', 'Quy trình còn 1 lỗi cấu trúc.', { errors: [UNREACHED] }),
  start(54, 'tu_sua_cau_truc', ['tu-sua-cau-truc']),
  done(55, 'tu_sua_cau_truc', 'Không có lỗi cấu trúc nào tự sửa được.', { fixes: [], steps: S8 }),
  start(56, 'kiem_lai_cau_truc', [], 'kiem_cau_truc'),
  done(57, 'kiem_lai_cau_truc', 'Quy trình còn 1 lỗi cấu trúc.', { errors: [UNREACHED] }),
  say(58, 'cau-truc-con-loi', 'Quy trình còn 1 lỗi tôi chưa sửa được. Bạn sửa ở phần Quy trình.'),
  start(59, 'kiem_goi'),
  done(60, 'kiem_goi', 'Còn 4 việc trước khi trình.', { blockers: REVISED_TODO, changed: true }),
  say(61, 'con-viec', 'Còn 4 việc trước khi trình.'),
  ev(62, 'run.done', { todo: REVISED_TODO }),
])
