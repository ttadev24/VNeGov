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
import { mergeFiles } from './docLabels.js'

export const DEFAULT_PROMPT = 'Dựng thủ tục từ các tệp này'

const CATALOGUE_CODE = /\b\d{1,2}\.\d{6}\b/
const WORDS_BEFORE_CODE = /(?<![\p{L}\p{N}])(?:(?:mã|thủ\s+tục)[\s:]*)+$/iu
const NAME_MAX = 300

const ASK_CODE = 'Bạn cho mình mã thủ tục nhé (ví dụ 1.004873).'
const ASK_PLACE = 'Hồ sơ nộp ở đâu?'
const notForm = (name) => `«${name}» không còn là «Mẫu tờ khai»: bạn chỉ gửi được một mẫu tờ khai.`
const askName = (code) => `Mã ${code} chưa có trong danh mục quốc gia. Bạn vẫn dựng được. Thủ tục tên là gì?`

/** The first catalogue code in a sentence, and the sentence without it and without «mã», «thủ tục» right before it. */
export function extractCode(text) {
  // Text typed or pasted in decomposed form would not match the Vietnamese words.
  const said = String(text).normalize('NFC')
  const found = CATALOGUE_CODE.exec(said)
  const tidy = (s) => s.replace(/\s+/g, ' ').trim()
  if (!found) return { code: null, rest: tidy(said) }
  const before = said.slice(0, found.index).trimEnd().replace(WORDS_BEFORE_CODE, '').trimEnd()
  const after = said.slice(found.index + found[0].length)
  // Punctuation that separated the code from its neighbours has nothing left to separate at either end.
  const rest = !before ? after.replace(/^[\s,.;:-]+/, '')
    : /^[\s,.;:-]*$/.test(after) ? before.replace(/[,;:-]+$/, '')
      : before + (/^[,.;:]/.test(after) ? after : ` ${after}`)
  return { code: found[0], rest: tidy(rest) }
}

/** The talk before a run; `code` and `name` come with a procedure opened from the list. */
export function intakeStart({ code = null, name = null } = {}) {
  const hello = code
    ? `Mình dựng tiếp thủ tục ${code} ${name}. Bạn thả tài liệu vào đây, rồi nói mình cần làm gì.`
    : 'Chào bạn. Bạn muốn dựng thủ tục nào? Gõ mã thủ tục (ví dụ 1.004873), rồi thả các tài liệu bạn có vào đây.'
  return { phase: 'code', opened: code, code, name, jurisdiction: null, prompt: '', files: [], says: [hello] }
}

const say = (state, sentence, changes) => ({ ...state, ...changes, says: [...state.says, sentence] })

function onSend(state, { text, files }) {
  if (!['code', 'name', 'place'].includes(state.phase)) return state
  const merged = mergeFiles(state.files, files)
  // What happened to the files comes first, so the question to answer stays the last thing said.
  const sent = { ...state, files: merged.files, says: [...state.says, ...merged.refused, ...merged.moved.map(notForm)] }
  if (state.phase === 'name') {
    const name = text.trim()
    if (!name) return say(sent, askName(state.code))
    if (name.length > NAME_MAX) return say(sent, `Tên thủ tục cần dưới ${NAME_MAX} ký tự.`)
    return say(sent, ASK_PLACE, { phase: 'place', name })
  }
  if (state.phase === 'place') return say(sent, ASK_PLACE)
  const { code, rest } = extractCode(text)
  if (state.opened) {
    // Another code in the sentence is part of what is asked: the page stays on the procedure it opened.
    const asked = code === state.opened ? rest : text.trim()
    return { ...sent, phase: 'ready', prompt: asked || DEFAULT_PROMPT }
  }
  if (!code) return say(sent, ASK_CODE)
  return { ...sent, phase: 'lookup', code, prompt: rest || DEFAULT_PROMPT }
}

/**
 * The next state of the talk. In phase 'lookup' the page looks the code up and answers with 'looked'; in 'ready' it
 * sends request(state). 'failed' takes either one back as unsent: the page returns request(state).files to the message
 * box before it dispatches, and the officer sends again.
 */
export function intakeReducer(state, action) {
  switch (action.type) {
    case 'send':
      return onSend(state, action)
    case 'looked':
      if (state.phase !== 'lookup') return state
      return action.found ? { ...state, phase: 'ready' } : say(state, askName(state.code), { phase: 'name' })
    case 'place':
      if (state.phase !== 'place') return state
      return { ...state, phase: 'ready', jurisdiction: action.jurisdiction }
    case 'failed':
      return say(state, action.message, { phase: 'code', code: state.opened, jurisdiction: null, prompt: '', files: [] })
    default:
      return state
  }
}

/** What the page uploads and starts. Name and place go only for a code outside the catalogue, where both were asked. */
export function request({ code, name, jurisdiction, prompt, files }) {
  return { code, body: { prompt, ...(jurisdiction && { name, jurisdiction }) }, files }
}
