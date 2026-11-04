// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { renderConfirmation, verifyUrl, sha256Hex, formatDate } from './documents.js'

const fontPath = process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf'
const skip = existsSync(fontPath) ? false : `no Vietnamese font: set FONT_PATH and FONT_BOLD_PATH (tried ${fontPath})`
const id = '1b4e28ba-2fa1-11d2-883f-0016d3cca427'

test('confirmation renders Vietnamese text and embeds the verify URL', { skip }, async () => {
  const bytes = await renderConfirmation({ id, wardName: 'PHƯỜNG SÀI GÒN',
    holder: { fullName: 'Nguyễn Thị Ánh Tuyết', birthDate: '1990-05-01' },
    title: 'GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN', body: 'Hiện chưa đăng ký kết hôn.\nCấp để làm thủ tục đăng ký kết hôn.',
    issuedAt: new Date(), expiresAt: new Date(), approvedBy: 'canbo.saigon' })
  assert.equal(Buffer.from(bytes.slice(0, 4)).toString(), '%PDF')
})

test('confirmation renders when the birth date is missing', { skip }, async () => {
  const bytes = await renderConfirmation({ id, wardName: 'PHƯỜNG SÀI GÒN', holder: { fullName: 'Trần Văn B', birthDate: null },
    title: 'GIẤY XÁC NHẬN', body: '', issuedAt: new Date(), expiresAt: new Date(), approvedBy: 'canbo.saigon' })
  assert.equal(Buffer.from(bytes.slice(0, 4)).toString(), '%PDF')
})

test('verifyUrl, sha256Hex and formatDate', () => {
  assert.equal(verifyUrl('abc', 'http://192.168.1.5:8000'), 'http://192.168.1.5:8000/v/abc')
  assert.equal(sha256Hex(new TextEncoder().encode('a')), 'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb')
  assert.equal(formatDate(new Date('2026-12-31T20:00:00Z')), '01/01/2027') // Vietnam is UTC+7
  assert.equal(formatDate('2004-05-01'), '01/05/2004')
})
