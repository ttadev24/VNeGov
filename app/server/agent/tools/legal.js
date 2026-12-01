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
import { extractText } from '../../docText.js'
import { readerConfig } from '../../readerLlm.js'
import { normText } from '../../readerChecks.js'
import { lawInForce, todayVN } from '../../lawTime.js'
import { safeIds } from '../../drafts.js'
import { storeSource } from '../../routes/workflow.js'
import { ToolError } from './errors.js'

const KEYWORD = 'Luật|Nghị định|Thông tư'
const ARTICLES = /(?<!\p{L})[Đđ]iều\s+(\d+[a-zđ]?(?:(?:\s*,\s*|\s+và\s+)\d+[a-zđ]?)*)(?![\p{L}\d])/gu
const INSTRUMENT = new RegExp(`(?<!\\p{L})(?:${KEYWORD})(?!\\p{L})`, 'u')
// Only these may stand between «Điều N» and its law: any other word may name another instrument, so nothing is paired.
const GAP = /^(?:\s|,|(?:và|của|tại|theo)(?!\p{L})|[Đđ]iều\s+\d+[a-zđ]?|khoản\s+\d+|điểm\s+[a-zđ](?!\p{L}))*$/u
const SELF = new RegExp(`^(?:${KEYWORD})(?:\\s+liên tịch)?\\s+này(?!\\p{L})`, 'u')
const BY_NUMBER = new RegExp(`^(${KEYWORD})(?:(?!${KEYWORD}|Quyết định|Nghị quyết)[^,;.:()|\\d])*?\\s*(?:số\\s*:?\\s*)?(\\d+/\\d{4}/[A-ZĐ0-9]+(?:-[A-ZĐ0-9]+)*)`, 'u')
const BY_NAME = new RegExp(`^(${KEYWORD})\\s+((?:(?!\\s(?:ngày|năm|số)(?!\\p{L}))[^,;.:()|\\d])+)`, 'u')
const YEAR = /^\s*(?:ngày\s+\d{1,2}(?:\s+tháng\s+\d{1,2}\s+|[/-]\d{1,2}[/-]))?(?:năm\s+)?((?:19|20)\d\d)(?!\d)/u

/** The law at the start of `text`: «Nghị định 123/2015/NĐ-CP», «Luật Hộ tịch» or «Luật Hộ tịch năm 2014»; else null. */
function readLaw(text) {
  // «Thông tư này» is the document itself; a number later in its sentence belongs to another instrument.
  if (SELF.test(text)) return null
  const numbered = BY_NUMBER.exec(text)
  if (numbered) return `${numbered[1]} ${numbered[2]}`
  const named = BY_NAME.exec(text)
  const name = named?.[2].trim()
  if (!name) return null
  const year = YEAR.exec(text.slice(named[0].length))?.[1]
  return `${named[1]} ${name}${year ? ` năm ${year}` : ''}`
}

/**
 * Finds «Điều N» followed by «Luật», «Nghị định» or «Thông tư» on the same line or the next one.
 * @param {{ n?: number, text: string }[]} lines
 * @returns {{ law: string, article: string, line: number }[]} `line` is the line of the article
 */
export function findCitations(lines) {
  const texts = lines.map((l) => normText(l.text))
  return texts.flatMap((text, i) => {
    const joined = `${text} ${texts[i + 1] ?? ''}`
    return [...joined.matchAll(ARTICLES)].filter((m) => m.index < text.length).flatMap((m) => {
      const rest = joined.slice(m.index + m[0].length)
      const at = rest.search(INSTRUMENT)
      const law = at >= 0 && GAP.test(rest.slice(0, at)) ? readLaw(rest.slice(at)) : null
      return law ? m[1].match(/\d+[a-zđ]?/gu).map((article) => ({ law, article, line: lines[i].n ?? i + 1 })) : []
    })
  })
}

const key = (s) => normText(s).toLowerCase()

/**
 * The one law of the catalogue a citation means, or null: by number; else by title, where the year picks the version and
 * without a year only the version in force today counts.
 */
function lawNamed(cited, laws, today) {
  const number = /\d+\/\d{4}\/\S+$/.exec(cited)?.[0]
  let hits
  if (number) hits = laws.filter((l) => key(l.number) === key(number))
  else {
    const [, name, year] = /^(.*?)(?: năm (\d{4}))?$/.exec(cited)
    const wanted = `${key(name)} `
    // The words after a title run on into the sentence, so a title matches as the start of what was read.
    const titled = laws.filter((l) => wanted.startsWith(`${key(l.title)} `) && (year ? l.number.includes(`/${year}/`) : lawInForce(l, today)))
    const longest = Math.max(0, ...titled.map((l) => l.title.length))
    hits = titled.filter((l) => l.title.length === longest)
  }
  return hits.length === 1 ? hits[0] : null
}

async function catalogueArticles(ctx, token, ids) {
  const wanted = safeIds(ids)
  if (!wanted.length) return []
  const rows = await ctx.gw(token, `/data/law_articles?id=in.${encodeURIComponent(`(${wanted.join(',')})`)}&select=id,title`)
  return wanted.map((id) => rows.find((r) => r.id === id)).filter(Boolean)
}

/** `extract` is a parameter only so a test can give the lines of a document. */
export async function citeFiles({ fileIds }, ctx, extract = extractText) {
  const { extractTimeoutMs: timeoutMs, maxPages } = readerConfig()
  const cited = []
  const read = new Map()
  for (const id of fileIds) {
    ctx.signal?.throwIfAborted()
    const file = ctx.files.get(id, ctx.user.username)
    if (!file) throw new ToolError('file-expired')
    ctx.progress(`Đang đọc tệp «${file.name}»`)
    const doc = await extract(file.body, file.docKind, { timeoutMs, maxPages })
    cited.push(...findCitations(doc.lines).map((c) => ({ ...c, sha256: doc.sha256 })))
    read.set(doc.sha256, { name: file.name, doc })
  }
  let found = []
  if (cited.length) {
    const token = await ctx.bffToken()
    const laws = await ctx.gw(token, '/data/laws?select=slug,number,title,effective_from,effective_to')
    const today = todayVN(ctx.now?.())
    const candidates = cited.flatMap((c) => {
      const law = lawNamed(c.law, laws, today)
      return law ? [{ id: `${law.slug}/dieu-${c.article}`, sha256: c.sha256, line: c.line }] : []
    })
    const known = new Set((await catalogueArticles(ctx, token, candidates.map((c) => c.id))).map((a) => a.id))
    found = candidates.filter((c) => known.has(c.id))
    // A reference is a file hash and a line: the page reads the sentence there from the stored lines.
    for (const sha256 of new Set(found.map((c) => c.sha256))) {
      ctx.signal?.throwIfAborted()
      await storeSource({ gw: ctx.gw, token, ...read.get(sha256), user: ctx.user })
    }
  }
  const articles = [...new Set(found.map((c) => c.id))]
  const sources = [...new Map(found.map(({ sha256, line }) => [`${sha256}:${line}`, { sha256, line }])).values()]
  return {
    summary: articles.length ? `Tìm thấy ${articles.length} Điều làm căn cứ trong tài liệu.` : 'Chưa tìm thấy căn cứ trong tài liệu.',
    data: { articles },
    sources,
  }
}

async function lookUp({ ids }, ctx) {
  const articles = ids.length ? await catalogueArticles(ctx, await ctx.bffToken(), ids) : []
  return {
    summary: articles.length ? `Có ${articles.length} Điều trong kho điều luật.` : 'Không có Điều nào trong kho điều luật.',
    data: { articles },
    sources: articles.map((a) => ({ article: a.id })),
  }
}

// An empty list is a normal input: a run may have no announcement file and the catalogue may name no article.
const strings = { type: 'array', items: { type: 'string' } }

export const tools = [
  {
    name: 'tra_dieu_luat', title: 'Tra điều luật', access: 'read', usesModel: false,
    input: { type: 'object', properties: { ids: strings }, required: ['ids'], additionalProperties: false },
    run: lookUp,
  },
  {
    name: 'trich_can_cu', title: 'Trích căn cứ từ quyết định công bố', access: 'read', usesModel: false,
    input: { type: 'object', properties: { fileIds: strings }, required: ['fileIds'], additionalProperties: false },
    run: (input, ctx) => citeFiles(input, ctx),
  },
]
