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
import { HttpError } from './forms.js'

// Two drafts at once already queue for the one model; a third would only wait in the LLM queue and time out there.
export const MAX_JOBS = 2
export const BUSY = 'Đang có 2 bản cập nhật được AI soạn; hãy thử lại khi một bản soạn xong'
export const RUNNING = 'Bản cập nhật này đang được AI soạn'
const FAILED = 'Không ghép được điều này'

/**
 * The background drafts of law updates, at most one per update and MAX_JOBS in all. A slot is claimed before the update
 * row is written, so a refusal (503) never leaves a draft that no job fills.
 * shortcut: jobs live in this process only; a restart stops them and leaves the draft with fewer lines than
 * expected_items, which POST /api/law-updates/:id/resume continues. Move to a database-backed queue if the BFF is scaled out.
 * @param {{ max?: number, log?: { error: Function } }} [options]
 */
export function createJobs({ max = MAX_JOBS, log } = {}) {
  const jobs = new Map()
  const claim = (id) => {
    if (jobs.has(id)) throw new HttpError(409, RUNNING)
    if (jobs.size >= max) throw new HttpError(503, BUSY)
    jobs.set(id, null)
    let used = false
    const take = () => {
      if (used) throw new TypeError('a job slot is used once')
      used = true
    }
    return {
      run(work) {
        take()
        const done = Promise.resolve()
          .then(work)
          // The draft stays short of expected_items, which the page shows and resume continues: the cause is the operator's.
          .catch((err) => log?.error({ update: id, err: err?.message, detail: err?.detail }, 'law update draft stopped'))
          .finally(() => jobs.delete(id))
        jobs.set(id, done)
        return done
      },
      release() {
        take()
        jobs.delete(id)
      },
    }
  }
  return {
    claim,
    running: (id) => jobs.has(id),
    /** Settles when every job running now has ended; for tests and shutdown. */
    idle: () => Promise.all([...jobs.values()].filter(Boolean)),
  }
}

/**
 * Maps the old articles one after another and stores each line as soon as its mapping ends. The next call waits for the
 * previous one to end, never only for its wait to be dropped: an abandoned call keeps its LLM queue slot (agent.js, up to
 * 60 s), so firing the next one early would stack calls in the shared queue. A mapping that throws still stores its line,
 * with `error`, so a line is never missing; a line that cannot be stored stops the draft (the rest would fail the same way).
 * @param {{ articles: {id: string}[], map: (article: object) => Promise<object>, insert: (line: object) => Promise<void>, model: string,
 *   log?: { error: Function } }} input
 */
export async function aiDraft({ articles, map, insert, model, log }) {
  for (const article of articles) {
    let proposal
    try {
      proposal = await map(article)
    } catch (err) {
      // mapArticle answers model failures itself; what reaches here is a fault, and its message may quote model output,
      // so only the kind of fault is logged.
      log?.error({ article: article.id, cause: err?.name ?? typeof err }, 'law mapping failed')
      proposal = { source: 'ai', to: [], quote_old: '', note: '', checks: { old: false, new: [] }, error: FAILED, model }
    }
    await insert({ old_article: article.id, proposal })
  }
}
