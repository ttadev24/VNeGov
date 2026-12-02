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
import { expect } from '@playwright/test'
import { gotoLimited } from './citizen.mjs'
import { SERVICE } from './stack.mjs'

// The four steps of "Chuẩn bị hồ sơ" for 1.004873, as the specs walk them.
export const FIRST = 'Trước đây bạn đã từng kết hôn chưa?'
export const ANSWERS = ['Chưa từng', 'Không, xin lần đầu cho mục đích này', 'Tự nộp']
export const FORM = [
  ['Họ, chữ đệm và tên', 'Nguyễn Văn Mẫu'],
  ['Ngày, tháng, năm sinh', '12/03/1961'],
  ['Số định danh cá nhân', '079061000000'],
  ['Mục đích sử dụng', 'Đăng ký kết hôn'],
]

export const heading = (page, name) => page.getByRole('heading', { level: 2, name })
export const next = (page) => page.getByRole('button', { name: 'Tiếp tục', exact: true })
export const cells = (page) => page.getByRole('list', { name: 'Các ô của tờ khai' })

export async function open(page, service = SERVICE) {
  await gotoLimited(page, `/phieu?thu-tuc=${service}`)
  await expect(heading(page, 'Hoàn cảnh')).toBeVisible()
}

/** Answers the three questions of step 1 with the given option labels and goes on to step 2. */
export async function answer(page, labels = ANSWERS) {
  for (const label of labels) {
    await page.getByRole('radio', { name: label, exact: true }).check()
    await next(page).click()
  }
  await expect(heading(page, 'Giấy tờ')).toBeVisible()
}

export async function fillForm(page, pairs = FORM) {
  for (const [label, value] of pairs) {
    await cells(page).getByRole('button', { name: new RegExp(`^${label}`) }).click()
    const box = cells(page).getByLabel(label, { exact: true })
    if (await box.evaluate((el) => el.tagName) === 'SELECT') await box.selectOption(value)
    else await box.fill(value)
  }
}
