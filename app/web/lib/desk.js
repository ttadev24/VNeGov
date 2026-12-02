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
import { cardState } from './board.js'
import { fmtMs, stepTitle } from './agentRun.js'
import { durationText } from './helpers.js'
import { lookupCode } from './workshop.js'

export const DESK_TABS = [
  { id: 'to-khai', label: 'Tờ khai' },
  { id: 'giay-to', label: 'Giấy tờ' },
  { id: 'quy-trinh', label: 'Quy trình' },
  { id: 'quy-tac', label: 'Quy tắc' },
]

/**
 * What the desk shows: 'stage' while a run goes, or waits for its own officer, 'empty' for a new procedure without a run, else
 * the 'cover'. Another officer's waiting run (`mine` false) holds nothing, so they and the Lãnh đạo keep the cover.
 */
export const deskMode = ({ isNew, hasRun, status, mine = false, prefilled = false }) => (status === 'chay' || (status === 'cho' && mine) ? 'stage' : isNew && (!hasRun || prefilled) ? 'empty' : 'cover')

const WORDS = { done: 'xong', now: 'đang làm', todo: 'chưa tới', error: 'lỗi', skip: 'bỏ qua', stopped: 'đã dừng' }
const STATES = { xong: 'done', chay: 'now', loi: 'error', 'bo-qua': 'skip', dung: 'stopped' }

const count = (n, unit) => `${n} ${unit}`
// What a finished step tells in a few words, from the `data` of its result; null for a step that has nothing to count.
const SUMMARIES = {
  doc_to_khai: (d) => count(d?.count ?? d?.items?.length ?? 0, 'ô'),
  phac_quy_trinh: (d) => count(d?.steps?.length ?? 0, 'bước'),
  trich_giay_to: (d) => count(d?.count ?? 0, 'giấy'),
  phac_buoc_nguoi_dan: (d) => count(d?.count ?? 0, 'bước'),
  trich_can_cu: (d) => articles(d),
  tra_dieu_luat: (d) => articles(d),
}
const articles = (d) => ((d?.articles?.length ?? 0) === 0 ? 'Không thấy Điều nào trong kho' : count(d.articles.length, 'Điều'))

/** One link of the chain for each step of the run, in the order they came; a step run again shows its latest try. */
export function jobChain(view, tools) {
  const seen = new Set()
  const chain = []
  for (const item of view?.items ?? []) {
    if (item.kind !== 'step' || seen.has(item.step)) continue
    seen.add(item.step)
    const run = view.steps?.[item.step] ?? item.run
    const state = STATES[run.state] ?? 'todo'
    chain.push({
      id: run.id,
      title: stepTitle(run, tools),
      state,
      words: WORDS[state],
      because: state === 'skip' ? run.because ?? null : null,
      ms: state === 'done' ? run.ms ?? null : null,
      summary: state === 'done' ? SUMMARIES[run.id]?.(run.data) ?? null : null,
    })
  }
  return chain
}

const SHEET_OF = { doc_to_khai: 'to-khai', phac_quy_trinh: 'quy-trinh', sua_quy_trinh: 'quy-trinh', trich_giay_to: 'quy-trinh', trich_can_cu: 'quyet-dinh', tra_dieu_luat: 'quyet-dinh' }

/** The label of the sheet the stage shows large: the one a running tool reads, else the one of the last tool that read one. */
export function sheetInFocus(view) {
  const runs = (view?.items ?? []).filter((item) => item.kind === 'step' && SHEET_OF[item.step]).map((item) => view.steps?.[item.step] ?? item.run)
  return SHEET_OF[(runs.find((run) => run.state === 'chay') ?? runs.at(-1))?.id] ?? 'to-khai'
}

/** Where on the height of its sheet the line a chart step came from lies, 0 to 1, or null when it names no line. */
export function sourceRatio(step, sources) {
  const lines = sources?.find((s) => s.id === step?.src?.source)?.lines
  const lineCount = Array.isArray(lines) ? lines.length : lines
  const from = step?.src?.from
  return Number.isFinite(from) && lineCount > 0 ? Math.min(1, Math.max(0, from / lineCount)) : null
}

const TONES_WITH_DOT = ['review', 'warn', 'error']

/** The ring of a tab of the cover: how much of its part is settled, and the card state behind it. */
export function tabRing(id, ctx) {
  const { tone, text } = cardState(id, ctx)
  const left = (n, total) => Math.max(0, total - Math.min(n ?? 0, total))
  const service = ctx.service
  let done = 0
  let total = 0
  if (id === 'to-khai') {
    total = ctx.fieldsTotal ?? service?.['x:fields']?.length ?? 0
    done = left(ctx.fieldsPending, total)
  } else if (id === 'giay-to') {
    const papers = service?.documentsRequired ?? []
    total = papers.length + (ctx.papersPending ?? 0)
    done = papers.filter((d) => d?.name).length
  } else if (id === 'quy-trinh') {
    const count = ctx.workflow?.count ?? 0
    total = count + (ctx.stepsPending ?? 0)
    done = left(ctx.workflow?.review, count)
  } else if (id === 'quy-tac') {
    const pending = ctx.rules?.pending ?? 0
    done = ctx.rules?.count ?? 0
    total = done + pending
  }
  return { done, total, tone, text, dot: TONES_WITH_DOT.includes(tone) || ctx.returnPart === id }
}

/** The tab to open first: the one of the first of `items` (todoItems), or null, meaning the Thông tin part of the cover. */
export const firstTodoTab = (items) => (DESK_TABS.some((t) => t.id === items?.[0]?.part) ? items[0].part : null)

/** The part the cover shows for `?phan=`: one of its four tabs, or «Chạy thử»; any other address opens «Tờ khai». */
export const coverPart = (part) => (part === 'chay-thu' || DESK_TABS.some((t) => t.id === part) ? part : 'to-khai')

/** The tab that stands selected: «Chạy thử» belongs to «Quy trình». */
export const coverTab = (part) => (coverPart(part) === 'chay-thu' ? 'quy-trinh' : coverPart(part))

/** The line under the name of the cover, «Miễn phí · 5 ngày làm việc · Phường/xã nơi cư trú»; what is not filled in is left out. */
export function coverFacts(service, places = {}) {
  const price = service?.offers?.price
  const fee = price === 0 ? 'Miễn phí' : typeof price === 'number' && price > 0 ? `${price.toLocaleString('vi-VN')} đồng` : null
  const time = service?.processingTime ? durationText(service.processingTime) : null
  return [fee, time, places[service?.['x:jurisdiction']] ?? null].filter(Boolean).join(' · ')
}

/** The line of a strip of a finished run: «✓ 10 việc · 22 s». */
export function stripSummary(chain) {
  const done = chain.filter((link) => link.state === 'done')
  return `✓ ${done.length} việc · ${fmtMs(chain.reduce((sum, link) => sum + (link.ms ?? 0), 0)).replace(',0 s', ' s')}`
}

/** Whether «Dựng» can start; `why` says what is missing. `inCatalogue` is true or false once the lookup answered, 'error' when it failed, else null. */
export function canBuild({ code, inCatalogue, name, jurisdiction, files }) {
  const no = (why) => ({ ok: false, why })
  if (!lookupCode(code)) return no('Nhập mã thủ tục đủ dạng (ví dụ 1.004873).')
  if (inCatalogue === null) return no('Đang tra mã thủ tục…')
  if (inCatalogue === 'error') return no('Chưa tra được mã, bạn thử lại.')
  if (!files?.length) return no('Thả ít nhất một tệp vào các khay.')
  if (inCatalogue === false && !name?.trim()) return no('Mã này chưa có trong danh mục: nhập Tên thủ tục.')
  if (inCatalogue === false && !jurisdiction) return no('Mã này chưa có trong danh mục: chọn Nơi nộp.')
  return { ok: true, why: null }
}
