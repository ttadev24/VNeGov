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
// Fake sample papers for the OCR evaluation: HTML rendered by Playwright (declared in e2e/package.json, run `npm ci` there first).
// Every paper carries a big diagonal "MẪU", invented names and numbers, no security pattern and no emblem.
// Usage: node scripts/build-sample-papers.mjs   (writes app/data/sample-papers/)
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'app/data/sample-papers')
const { chromium } = createRequire(path.join(ROOT, 'e2e/package.json'))('@playwright/test')

// Field ids and type codes follow app/data/doc-types.json.
const PAPERS = [
  {
    docType: 'can-cuoc',
    title: 'THẺ CĂN CƯỚC MẪU',
    issuer: 'Cơ quan quản lý mẫu',
    fields: { holderName: 'TRẦN THỊ BÍCH PHƯỢNG', id_number: '099900123456', holderBirthDate: '14/03/1985', issuedAt: '02/08/2022' },
    labels: { holderName: 'Họ và tên', id_number: 'Số định danh', holderBirthDate: 'Ngày sinh', issuedAt: 'Ngày cấp' },
    extra: ['Giới tính: Nữ', 'Quốc tịch: Việt Nam', 'Quê quán: Xã Thử Nghiệm, Huyện Mẫu', 'Có giá trị đến: 14/03/2030'],
  },
  {
    docType: 'quyet-dinh-ly-hon',
    title: 'QUYẾT ĐỊNH CÔNG NHẬN THUẬN TÌNH LY HÔN (MẪU)',
    issuer: 'Tòa án Nhân dân Mẫu',
    fields: { issuer: 'Tòa án Nhân dân Quận Thử Nghiệm', number: '47/2024/QĐST-HNGĐ', issuedAt: '19/06/2024', partyName: 'LÊ HOÀNG NGUYÊN' },
    labels: { issuer: 'Cơ quan ban hành', number: 'Số', issuedAt: 'Ngày ban hành', partyName: 'Người yêu cầu' },
    extra: ['Căn cứ vào các tài liệu mẫu có trong hồ sơ vụ việc.', 'Quyết định này có hiệu lực pháp luật ngay.'],
  },
  {
    docType: 'giay-chung-tu',
    title: 'TRÍCH LỤC KHAI TỬ (MẪU)',
    issuer: 'Ủy ban nhân dân mẫu',
    fields: { issuer: 'Ủy ban nhân dân Phường Thử Nghiệm', number: '218/TLKT-2023', issuedAt: '05/11/2023', deceasedName: 'PHẠM VĂN QUỐC TUẤN' },
    labels: { issuer: 'Cơ quan đăng ký', number: 'Số', issuedAt: 'Ngày cấp', deceasedName: 'Người đã mất' },
    extra: ['Ngày mất: 28/10/2023', 'Nơi mất: Bệnh viện Mẫu', 'Nguyên nhân: Bệnh lý'],
  },
  {
    docType: 'giay-khai-sinh',
    title: 'GIẤY KHAI SINH (MẪU)',
    issuer: 'Ủy ban nhân dân mẫu',
    fields: { holderName: 'NGUYỄN KHÁNH LINH', holderBirthDate: '23/09/2019', number: '0065/2019', issuer: 'Ủy ban nhân dân Xã Thử Nghiệm' },
    labels: { holderName: 'Họ và tên', holderBirthDate: 'Ngày sinh', number: 'Số', issuer: 'Cơ quan đăng ký' },
    extra: ['Giới tính: Nữ', 'Dân tộc: Kinh', 'Họ tên mẹ: Đặng Thị Thu Hương', 'Họ tên cha: Nguyễn Văn Hiếu'],
  },
  {
    docType: 'giay-chung-nhan-ket-hon',
    title: 'GIẤY CHỨNG NHẬN KẾT HÔN (MẪU)',
    issuer: 'Ủy ban nhân dân mẫu',
    fields: { husbandName: 'VŨ ĐÌNH TRƯỜNG GIANG', wifeName: 'HOÀNG THỊ NGỌC ÁNH', number: '112/KH-2021', issuedAt: '07/04/2021' },
    labels: { husbandName: 'Họ và tên chồng', wifeName: 'Họ và tên vợ', number: 'Số', issuedAt: 'Ngày cấp' },
    extra: ['Nơi đăng ký: Ủy ban nhân dân Phường Thử Nghiệm', 'Hai bên cam kết thực hiện đúng quy định về hôn nhân và gia đình.'],
  },
  {
    docType: 'xac-nhan-cu-tru',
    title: 'GIẤY XÁC NHẬN THÔNG TIN VỀ CƯ TRÚ (MẪU)',
    issuer: 'Công an phường mẫu',
    fields: { holderName: 'ĐỖ MINH KHƯƠNG', address: 'Số 12 đường Thử Nghiệm, Phường Mẫu, Thành phố Giả Định', issuedAt: '30/05/2025' },
    labels: { holderName: 'Họ và tên', address: 'Nơi cư trú', issuedAt: 'Ngày cấp' },
    extra: ['Hình thức cư trú: Thường trú', 'Giấy này có giá trị 30 ngày kể từ ngày cấp.'],
  },
  {
    docType: 'xac-nhan-hon-nhan-cu',
    title: 'GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN (MẪU)',
    issuer: 'Ủy ban nhân dân mẫu',
    fields: { holderName: 'BÙI THỊ THANH HẰNG', issuedAt: '16/01/2025' },
    labels: { holderName: 'Họ và tên', issuedAt: 'Ngày cấp' },
    extra: ['Tình trạng hôn nhân: Đã kết hôn, hiện chưa ly hôn', 'Mục đích sử dụng: Làm thủ tục mẫu', 'Có giá trị 6 tháng kể từ ngày cấp.'],
  },
  {
    docType: 'van-ban-uy-quyen',
    title: 'VĂN BẢN ỦY QUYỀN (MẪU)',
    issuer: 'Hai bên lập văn bản mẫu',
    fields: { principal: 'LÂM QUANG DŨNG', agent: 'TRƯƠNG THỊ MỸ DUYÊN', issuedAt: '09/12/2024' },
    labels: { principal: 'Người ủy quyền', agent: 'Người được ủy quyền', issuedAt: 'Ngày lập' },
    extra: ['Nội dung ủy quyền: nộp hồ sơ và nhận kết quả thủ tục mẫu.', 'Thời hạn ủy quyền: 03 tháng.'],
  },
]
// Papers for the four demo scenarios of the chat (design 2026-11-16-chat-anh-giay-to, section 6.7), and a diploma. `file` is the
// name without the extension; they are shot flat only: the tilted twins of the scenario types already exist.
const SCENARIO_PAPERS = [
  {
    // The same person as can-cuoc, one year apart in the birth date: the server reports the difference.
    file: 'giay-khai-sinh-lech',
    docType: 'giay-khai-sinh',
    title: 'GIẤY KHAI SINH (MẪU)',
    issuer: 'Ủy ban nhân dân mẫu',
    fields: { holderName: 'TRẦN THỊ BÍCH PHƯỢNG', holderBirthDate: '14/03/1986', number: '0071/1986', issuer: 'Ủy ban nhân dân Xã Thử Nghiệm' },
    labels: { holderName: 'Họ và tên', holderBirthDate: 'Ngày sinh', number: 'Số', issuer: 'Cơ quan đăng ký' },
    extra: ['Giới tính: Nữ', 'Dân tộc: Kinh', 'Họ tên mẹ: Lê Thị Hoa', 'Họ tên cha: Trần Văn Bình'],
  },
  {
    // A ward that no longer exists: the reply tells which ward it became. Short, so the address stays on one line for the OCR.
    file: 'xac-nhan-cu-tru-dia-danh-cu',
    docType: 'xac-nhan-cu-tru',
    title: 'GIẤY XÁC NHẬN THÔNG TIN VỀ CƯ TRÚ (MẪU)',
    issuer: 'Công an phường mẫu',
    fields: { holderName: 'ĐỖ MINH KHƯƠNG', address: 'Phường Bến Nghé, Quận 1', issuedAt: '30/05/2025' },
    labels: { holderName: 'Họ và tên', address: 'Nơi cư trú', issuedAt: 'Ngày cấp' },
    extra: ['Hình thức cư trú: Thường trú', 'Giấy này có giá trị 30 ngày kể từ ngày cấp.'],
  },
  {
    // The demo's divorce decision: the same person as can-cuoc, so the declaration filled from both papers names one person.
    // A short issuer keeps it on one line for the OCR.
    file: 'quyet-dinh-ly-hon-cung-nguoi',
    docType: 'quyet-dinh-ly-hon',
    title: 'QUYẾT ĐỊNH CÔNG NHẬN THUẬN TÌNH LY HÔN (MẪU)',
    issuer: 'Tòa án Nhân dân Mẫu',
    fields: { issuer: 'Tòa án Nhân dân Quận Mẫu', number: '52/2024/QĐST-HNGĐ', issuedAt: '12/08/2024', partyName: 'TRẦN THỊ BÍCH PHƯỢNG' },
    labels: { issuer: 'Cơ quan ban hành', number: 'Số', issuedAt: 'Ngày ban hành', partyName: 'Người yêu cầu' },
    extra: ['Căn cứ vào các tài liệu mẫu có trong hồ sơ vụ việc.', 'Quyết định này có hiệu lực pháp luật ngay.'],
  },
  {
    // A school-leaving diploma, one of the types added to the catalogue after a real one was taken for no paper.
    file: 'van-bang',
    docType: 'van-bang',
    title: 'BẰNG TỐT NGHIỆP TRUNG HỌC PHỔ THÔNG (MẪU)',
    issuer: 'Sở Giáo dục và Đào tạo mẫu',
    fields: { holderName: 'PHAN GIA BẢO', holderBirthDate: '11/02/2007', birthPlace: 'Thành phố Giả Định', school: 'Trường THPT Thử Nghiệm', graduationYear: '2025', grade: 'Khá', number: 'MẪU0012345', registryNumber: '1024/TNTHPT' },
    labels: { holderName: 'Họ và tên', holderBirthDate: 'Ngày sinh', birthPlace: 'Nơi sinh', school: 'Học sinh trường', graduationYear: 'Năm tốt nghiệp', grade: 'Xếp loại tốt nghiệp', number: 'Số hiệu', registryNumber: 'Số vào sổ cấp bằng' },
    extra: ['Giới tính: Nam', 'Hình thức đào tạo: Chính quy'],
  },
]
// A paper of no catalogue type: the vision path reads it as giay-to-khac, with its title and the labels as printed, so the
// expected fields are keyed by label. The local path, which knows only the catalogue, leaves it out.
const GENERIC = {
  file: 'giay-to-khac-bien-lai',
  title: 'BIÊN LAI THU PHÍ, LỆ PHÍ (MẪU)',
  issuer: 'Ủy ban nhân dân phường mẫu',
  fields: { 'Họ tên người nộp': 'NGÔ THANH TÙNG', 'Nội dung thu': 'Lệ phí cấp bản sao trích lục mẫu', 'Ngày thu': '12/10/2025', 'Số biên lai': '0000123' },
  extra: ['Hình thức thanh toán: Tiền mặt', 'Biên lai mẫu, không có giá trị thanh toán.'],
}
// The printed declaration of 1.004873 (layout in app/data/forms/), as a citizen filled it in: one required cell left empty
// (id_number) and a birth date that has the shape of a date and does not exist.
const FORM = {
  file: 'to-khai-1.004873-thieu',
  docType: 'to-khai-1.004873',
  layout: '1.004873',
  filled: { holderName: 'NGUYỄN THỊ MINH THƯ', holderBirthDate: '30/02/1990', purpose: 'Đăng ký kết hôn' },
}
// A landscape drawn in CSS: no text and no paper, to check that the reader says "not a paper".
const NOT_PAPER = { file: 'khong-phai-giay' }
// The handwritten declaration is photographed by the team (the design forbids adding a handwriting font): its place is kept
// in expected.json so that the evaluation reminds the team.
const PENDING = { file: 'to-khai-1.004873-viet-tay.jpg', docType: 'to-khai-1.004873', kind: 'paper', pending: true, fields: {} }

// The 2-page scan: the certificate of one type plus a second page that carries the rest of the form.
const PDF_TYPE = 'giay-chung-nhan-ket-hon'

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function paperHtml(p) {
  const rows = Object.keys(p.fields)
    .map((id) => `<p class="row"><span class="k">${esc(p.labels[id])}:</span> <b>${esc(p.fields[id])}</b></p>`)
    .join('')
  const extra = p.extra.map((t) => `<p class="ex">${esc(t)}</p>`).join('')
  return `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;width:900px;height:1270px;background:#f6f1e3;font-family:'DejaVu Serif',serif;color:#1d1d1d;position:relative;overflow:hidden}
    .page{padding:90px 80px}
    .top{text-align:center;font-size:21px;letter-spacing:1px;margin:0 0 50px}
    h1{text-align:center;font-size:31px;line-height:1.35;margin:0 0 70px}
    .row{font-size:25px;margin:0 0 34px}.k{color:#333}
    .ex{font-size:21px;margin:0 0 20px;color:#333}
    .rule{border-top:2px solid #888;margin:50px 0}
    .sign{margin-top:90px;text-align:right;font-size:21px;font-style:italic}
    .mau{position:absolute;left:0;right:0;top:470px;text-align:center;font:bold 330px 'DejaVu Sans',sans-serif;color:rgba(200,30,30,.17);transform:rotate(-30deg);pointer-events:none}
  </style><div class="page"><p class="top">${esc(p.issuer.toUpperCase())}</p><h1>${esc(p.title)}</h1>${rows}<div class="rule"></div>${extra}<p class="sign">Người ký mẫu (không có giá trị)</p></div><div class="mau">MẪU</div>`
}

function backHtml(p) {
  return `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;width:900px;height:1270px;background:#f6f1e3;font-family:'DejaVu Serif',serif;color:#1d1d1d;position:relative;overflow:hidden}
    .page{padding:90px 80px}h2{font-size:27px;margin:0 0 50px}p{font-size:22px;margin:0 0 28px;line-height:1.5}
    .mau{position:absolute;left:0;right:0;top:470px;text-align:center;font:bold 330px 'DejaVu Sans',sans-serif;color:rgba(200,30,30,.17);transform:rotate(-30deg)}
  </style><div class="page"><h2>Trang 2 - Ghi chú và thay đổi (MẪU)</h2>
  <p>Mục thay đổi, cải chính: không có.</p><p>Số trang: 2 / 2. Số sổ mẫu: 0042.</p><p>Cán bộ lập bản mẫu: Ngô Thị Cẩm Tú.</p>
  <p>Ghi chú: giấy này chỉ dùng để thử phần mềm, không phải giấy tờ thật của ${esc(p.issuer)}.</p></div><div class="mau">MẪU</div>`
}

function formHtml(form, layout) {
  const rows = layout.rows
    .map((r) => {
      const value = r.field === '@provider' ? 'UBND cấp xã' : form.filled[r.field] ?? ''
      return `<div class="row"><span class="k">${esc(r.label)}</span><span class="v">${esc(value)}</span></div>`
    })
    .join('')
  return `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;width:900px;height:1270px;background:#f6f1e3;font-family:'DejaVu Serif',serif;color:#1d1d1d;position:relative;overflow:hidden}
    .page{padding:90px 80px}
    .nat{text-align:center;font-weight:bold;font-size:21px;margin:0 0 8px}
    h1{text-align:center;font-size:29px;line-height:1.35;margin:50px 0 60px}
    .row{display:flex;align-items:flex-end;margin:0 0 38px;font-size:23px}
    .k{width:300px;color:#333}.v{flex:1;border-bottom:1px solid #888;font-weight:bold;min-height:32px;padding-bottom:3px}
    .note{margin-top:60px;font-size:20px;color:#333}
    .mau{position:absolute;left:0;right:0;top:470px;text-align:center;font:bold 330px 'DejaVu Sans',sans-serif;color:rgba(200,30,30,.17);transform:rotate(-30deg);pointer-events:none}
  </style><div class="page"><p class="nat">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p><p class="nat">Độc lập - Tự do - Hạnh phúc</p>
  <h1>${esc(layout.title.toUpperCase())} (MẪU)</h1>${rows}<p class="note">Tờ khai mẫu do máy in, điền tên và số giả, không có giá trị.</p></div><div class="mau">MẪU</div>`
}

function landscapeHtml() {
  return `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;width:1100px;height:800px;position:relative;overflow:hidden;background:linear-gradient(#8ec5ee 0%,#d8ecf8 62%)}
    .sun{position:absolute;left:760px;top:90px;width:130px;height:130px;border-radius:50%;background:#ffd45c;box-shadow:0 0 60px 20px rgba(255,212,92,.5)}
    .m1,.m2{position:absolute;bottom:230px;background:#6d7f93}
    .m1{left:80px;width:560px;height:340px;clip-path:polygon(0 100%,50% 0,100% 100%)}
    .m2{left:420px;width:620px;height:260px;background:#8b9cae;clip-path:polygon(0 100%,45% 0,100% 100%)}
    .hill{position:absolute;left:-100px;right:-100px;bottom:-120px;height:420px;border-radius:50%;background:#5fa15a}
    .lake{position:absolute;left:0;right:0;bottom:0;height:130px;background:linear-gradient(#4f93c4,#2f6f9f)}
  </style><div class="sun"></div><div class="m1"></div><div class="m2"></div><div class="hill"></div><div class="lake"></div>`
}

// A phone photo of the paper lying on a desk: tilt, blur, uneven light, a shadow.
function photoHtml(dataUrl) {
  return `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;width:1100px;height:1500px;background:#5b4a3a;position:relative;overflow:hidden}
    .p{position:absolute;left:100px;top:110px;width:900px;height:1270px;transform:rotate(-3.2deg);filter:blur(0.9px) contrast(.93) brightness(.97);box-shadow:12px 18px 34px rgba(0,0,0,.55)}
    .p img{display:block;width:900px;height:1270px}
    .l{position:absolute;inset:0;background:linear-gradient(115deg,rgba(255,255,255,.28) 0%,rgba(255,255,255,0) 45%,rgba(0,0,0,.34) 100%)}
  </style><div class="p"><img src="${dataUrl}"></div><div class="l"></div>`
}

fs.mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
const context = await browser.newContext({ deviceScaleFactor: 1.5 })
const page = await context.newPage()
const expected = []

async function shoot(html, size, file) {
  await page.setViewportSize(size)
  await page.setContent(html)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: path.join(OUT, file), clip: { x: 0, y: 0, ...size } })
}
const dataUrl = (file) => `data:image/png;base64,${fs.readFileSync(path.join(OUT, file)).toString('base64')}`

for (const p of PAPERS) {
  await shoot(paperHtml(p), { width: 900, height: 1270 }, `${p.docType}.png`)
  await shoot(photoHtml(dataUrl(`${p.docType}.png`)), { width: 1100, height: 1500 }, `${p.docType}-nghieng.png`)
  expected.push({ file: `${p.docType}.png`, docType: p.docType, fields: p.fields })
  expected.push({ file: `${p.docType}-nghieng.png`, docType: p.docType, fields: p.fields })
}

const pdfPaper = PAPERS.find((p) => p.docType === PDF_TYPE)
await shoot(backHtml(pdfPaper), { width: 900, height: 1270 }, 'trang-2.tmp.png')
const pages = [`${PDF_TYPE}.png`, 'trang-2.tmp.png'].map(dataUrl)
await page.setContent(`<!doctype html><style>@page{size:900px 1270px;margin:0}body{margin:0}img{display:block;width:900px;height:1270px;page-break-after:always}</style>${pages.map((u) => `<img src="${u}">`).join('')}`)
await page.pdf({ path: path.join(OUT, `${PDF_TYPE}-2-trang.pdf`), width: '900px', height: '1270px', printBackground: true })
fs.rmSync(path.join(OUT, 'trang-2.tmp.png'))
expected.push({ file: `${PDF_TYPE}-2-trang.pdf`, docType: PDF_TYPE, fields: pdfPaper.fields })

for (const p of SCENARIO_PAPERS) {
  await shoot(paperHtml(p), { width: 900, height: 1270 }, `${p.file}.png`)
  expected.push({ file: `${p.file}.png`, docType: p.docType, kind: 'paper', fields: p.fields })
}
await shoot(paperHtml({ ...GENERIC, labels: Object.fromEntries(Object.keys(GENERIC.fields).map((k) => [k, k])) }), { width: 900, height: 1270 }, `${GENERIC.file}.png`)
expected.push({ file: `${GENERIC.file}.png`, docType: 'giay-to-khac', kind: 'paper', fields: GENERIC.fields })
const layout = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data/forms', `${FORM.layout}.json`), 'utf8'))
await shoot(formHtml(FORM, layout), { width: 900, height: 1270 }, `${FORM.file}.png`)
expected.push({ file: `${FORM.file}.png`, docType: FORM.docType, kind: 'paper', fields: FORM.filled })
await shoot(landscapeHtml(), { width: 1100, height: 800 }, `${NOT_PAPER.file}.png`)
expected.push({ file: `${NOT_PAPER.file}.png`, kind: 'not-paper', fields: {} })
expected.push(PENDING)

fs.writeFileSync(path.join(OUT, 'expected.json'), JSON.stringify(expected, null, 2) + '\n')
await browser.close()
console.log(`${expected.length} samples in ${path.relative(ROOT, OUT)}`)
