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
import { mergeFiles } from './docLabels.js'

export const DEFAULT_PROMPT = 'Dựng thủ tục từ các tệp này'

/** The two answers to «Hồ sơ nộp ở đâu?». */
export const PLACES = [{ id: 'noi-cu-tru', text: 'Nơi cư trú' }, { id: 'bat-ky', text: 'Bất kỳ đâu' }]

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
    ? `Mình dựng tiếp thủ tục ${[code, name].filter(Boolean).join(' ')}. Bạn thả tài liệu vào đây, rồi nói mình cần làm gì.`
    : 'Chào bạn. Bạn muốn dựng thủ tục nào? Gõ mã thủ tục (ví dụ 1.004873), rồi thả các tài liệu bạn có vào đây.'
  return { phase: 'code', opened: code, code, name, jurisdiction: null, prompt: '', files: [], says: [hello], turns: [] }
}

const say = (state, sentence, changes) => ({ ...state, ...changes, says: [...state.says, sentence] })

/**
 * The state with one message of the officer: its words and files join the talk. A turn keeps where its files are held, so
 * it shows the label each file has now.
 */
function heard(state, text, files) {
  const merged = mergeFiles(state.files, files)
  const turn = { at: state.says.length, text, from: state.files.length, to: merged.files.length }
  // What happened to the files comes first, so the question to answer stays the last thing said.
  const says = [...state.says, ...merged.refused, ...merged.moved.map(notForm)]
  return { ...state, files: merged.files, says, turns: [...state.turns, turn] }
}

function onSend(state, { text, files }) {
  if (!['code', 'name', 'place'].includes(state.phase)) return state
  const sent = heard(state, text.trim(), files)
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
  // The words stay as what is asked, for a code that comes alone in a later message.
  if (!code) return say(sent, ASK_CODE, { prompt: rest || state.prompt })
  return { ...sent, phase: 'lookup', code, prompt: rest || state.prompt || DEFAULT_PROMPT }
}

const filesOf = (state, turn) => turn.files ?? state.files.slice(turn.from, turn.to)

/**
 * The next state of the talk. In phase 'lookup' the page looks the code up and answers with 'looked'; in 'ready' it
 * sends request(state). 'failed' takes either one back as unsent: the page returns unsent(state) to the message box
 * before it dispatches, and the officer sends again.
 */
export function intakeReducer(state, action) {
  switch (action.type) {
    case 'send':
      return onSend(state, action)
    case 'looked':
      if (state.phase !== 'lookup') return state
      return action.found ? { ...state, phase: 'ready' } : say(state, askName(state.code), { phase: 'name' })
    case 'place': {
      if (state.phase !== 'place') return state
      const chosen = PLACES.find((place) => place.id === action.jurisdiction)
      return { ...heard(state, chosen.text, action.files ?? []), phase: 'ready', jurisdiction: chosen.id }
    }
    case 'failed': {
      if (!['lookup', 'ready'].includes(state.phase)) return state
      // The held files go back to the box, so each turn takes its own copy of what it showed.
      const turns = state.turns.map((turn) => ({ ...turn, files: filesOf(state, turn) }))
      return say(state, action.message, { phase: 'code', code: state.opened, jurisdiction: null, prompt: '', files: [], turns })
    }
    default:
      return state
  }
}

/** What goes back into the message box when a lookup or a start fails, so that sending it again asks for the same run. */
export function unsent({ opened, code, prompt, files }) {
  const words = prompt === DEFAULT_PROMPT ? '' : prompt
  // A message that was only the code of the opened procedure has nothing else to give back.
  const text = opened ? words || (files.length ? '' : opened) : [code, words].filter(Boolean).join(' ')
  return { text, files }
}

/** The talk in order, as { me, text, files }: what the assistant said and the officer's messages between its sentences. */
export function transcript(state) {
  const mine = (at) => state.turns.filter((turn) => turn.at === at)
    .map((turn) => ({ me: true, text: turn.text, files: filesOf(state, turn) }))
  return [...state.says.flatMap((text, i) => [...mine(i), { me: false, text }]), ...mine(state.says.length)]
}

/** Whether a start was refused because a run of the officer is going for the procedure, which the chat can then open. */
/** The words the chat shows for `err`: a request the browser could not send at all gets a Vietnamese sentence. */
export const errorText = (err) => (err instanceof TypeError ? 'Không kết nối được máy chủ. Bạn kiểm tra mạng rồi thử lại.' : err.message)

export const isBusyRun = (err) => err.status === 409 && err.message.startsWith('Đang có một lượt chạy')

/** What the page uploads and starts. Name and place go only for a code outside the catalogue, where both were asked. */
export function request({ code, name, jurisdiction, prompt, files }) {
  return { code, body: { prompt, ...(jurisdiction && { name, jurisdiction }) }, files }
}
