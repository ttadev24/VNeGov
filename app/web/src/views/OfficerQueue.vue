<!--
============================================================================
VNeGov — Chính Quyền Số
Copyright (C) 2026  HUTECH-FOSS 2026

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

SPDX-License-Identifier: Apache-2.0
For more information, visit: https://github.com/ttadev24/VNeGov
============================================================================
-->
<!-- The officer's desk: the own ward's filings awaiting review, the questions the assistant referred, the ward's issued documents.
     The AI notes only warn with citations; the decision is the officer's. -->
<script setup>
import { ref, onMounted } from 'vue'
import { kc, api, login } from '../api.js'
import { fmtDate, citationHref, domainOf } from '../helpers.js'
import Documents from '../Documents.vue'

const TABS = { queue: 'Hồ sơ chờ duyệt', questions: 'Câu hỏi chuyển đến', documents: 'Giấy đã cấp' }
const DECISIONS = [
  { id: 'duyet', label: 'Duyệt', css: 'primary' },
  { id: 'tra-lai', label: 'Trả lại bổ sung', css: 'secondary' },
  { id: 'tu-choi', label: 'Từ chối', css: 'secondary danger' },
]
const NEEDS_REASON = ['tra-lai', 'tu-choi']

const tab = ref('queue')
const tasks = ref([])
const questions = ref([])
const task = ref(null)
const fileFields = ref([])
const comment = ref('')
const error = ref('')
const busy = ref('')

async function run(label, fn) {
  error.value = ''
  busy.value = label
  try {
    await fn()
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = ''
  }
}

const services = ref([])
const reviewTasks = async () => (await api('/tasks')).filter((t) => t.taskDefinitionKey === 'review')
const loadTasks = () => run('Đang tải…', async () => { [tasks.value, services.value] = await Promise.all([reviewTasks(), api('/services')]) })
const serviceName = (code) => services.value.find((x) => x.code === code)?.name ?? code
const loadQuestions = () => run('Đang tải…', async () => { questions.value = await api('/referred-questions') })

function show(name) {
  tab.value = name
  task.value = null
  if (name === 'queue') loadTasks()
  if (name === 'questions') loadQuestions()
}

const open = (id) => run('Đang mở hồ sơ…', async () => {
  const opened = await api(`/tasks/${encodeURIComponent(id)}`)
  // shortcut: the file fields come from the whole service list; ask for one service when the catalogue grows.
  fileFields.value = services.value.find((x) => x.code === opened.serviceCode)?.fileFields ?? []
  comment.value = ''
  task.value = opened
})

const openFile = (key) => run('Đang tải tệp…', async () => {
  const blob = await api(`/files/${key.split('/').map(encodeURIComponent).join('/')}`)
  window.open(URL.createObjectURL(blob), '_blank', 'noopener')
})

const decide = (decision) => run('Đang ghi quyết định…', async () => {
  if (NEEDS_REASON.includes(decision) && !comment.value.trim()) throw new Error('Cần ghi lý do')
  await api(`/tasks/${encodeURIComponent(task.value.id)}`, { method: 'POST', body: { decision, comment: comment.value.trim() } })
  task.value = null
  tasks.value = await reviewTasks()
})

const markAnswered = (q) => run('Đang cập nhật…', async () => {
  await api(`/referred-questions/${q.id}/answered`, { method: 'POST' })
  questions.value = await api('/referred-questions')
})

const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

onMounted(() => kc.authenticated && loadTasks())
</script>

<template>
  <section aria-labelledby="h-officer">
    <h2 id="h-officer">Cán bộ một cửa</h2>
    <p v-if="!kc.authenticated">Đăng nhập bằng tài khoản cán bộ. <button type="button" class="link" @click="login()">Đăng nhập</button></p>
    <template v-else>
      <div class="tabs" role="group" aria-label="Mục">
        <button v-for="(label, name) in TABS" :key="name" type="button" :aria-current="tab === name ? 'true' : undefined" @click="show(name)">{{ label }}</button>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="busy" class="status" role="status">{{ busy }}</p>

      <template v-if="tab === 'queue'">
        <form v-if="task" class="sheet" :data-domain="domainOf(task.serviceCode, task.process)" @submit.prevent>
          <p class="doc-meta">{{ task.serviceCode }} · người nộp {{ task.initiator }}</p>
          <h3>{{ task.process }}</h3>
          <p v-if="task.lastComment" class="comment">Ý kiến trước: {{ task.lastComment }}</p>

          <dl class="details">
            <template v-for="d in task.details" :key="d.id">
              <dt>{{ d.name }}</dt>
              <dd>
                <button v-if="fileFields.includes(d.id) && d.value" type="button" class="link" :disabled="!!busy" @click="openFile(d.value)">
                  Mở tệp {{ String(d.value).split('/').pop() }}
                </button>
                <template v-else>{{ isDate(d.value) ? fmtDate(d.value) : d.value }}</template>
              </dd>
            </template>
          </dl>

          <div class="ai-card" data-verdict="can-luu-y">
            <span class="kicker">AI lưu ý</span>
            <p v-if="!task.aiNotes.length"><small>Không có lưu ý nào (hoặc AI chưa xem xong). Cán bộ tự kiểm tra hồ sơ.</small></p>
            <ul v-else class="notes">
              <li v-for="(n, i) in task.aiNotes" :key="i">
                {{ n.message }}
                <a v-if="citationHref(n.citation?.uri)" class="chip" :href="citationHref(n.citation.uri)">{{ n.citation.label }}</a>
                <span v-else-if="n.citation?.label" class="chip">{{ n.citation.label }}</span>
              </li>
            </ul>
            <small>AI chỉ nêu lưu ý kèm căn cứ; quyết định thuộc về cán bộ.</small>
          </div>

          <div class="field">
            <label for="decision-comment">Ý kiến của cán bộ <small>(bắt buộc khi trả lại hoặc từ chối)</small></label>
            <textarea id="decision-comment" v-model="comment" rows="3" maxlength="2000" />
          </div>
          <div class="actions">
            <button type="button" class="link" @click="task = null">Quay lại danh sách</button>
            <div class="choices">
              <button v-for="d in DECISIONS" :key="d.id" type="button" :class="d.css" :disabled="!!busy || (NEEDS_REASON.includes(d.id) && !comment.trim())"
                @click="decide(d.id)">{{ d.label }}</button>
            </div>
          </div>
        </form>

        <template v-else>
          <p v-if="!tasks.length && !busy">Không có hồ sơ nào chờ duyệt.</p>
          <button v-for="t in tasks" :key="t.id" type="button" class="row as-button" :data-domain="domainOf(t.serviceCode, t.title)" :disabled="!!busy" @click="open(t.id)">
            <div>
              <p class="doc-meta">Nhận ngày {{ fmtDate(t.createTime) }} · {{ t.serviceCode }} · {{ t.initiator }}</p>
              <h3>{{ t.title || serviceName(t.serviceCode) }}</h3>
            </div>
            <span class="pending">Mở hồ sơ</span>
          </button>
        </template>
      </template>

      <template v-else-if="tab === 'questions'">
        <p v-if="!questions.length && !busy">Không có câu hỏi nào được chuyển đến.</p>
        <article v-for="q in questions" :key="q.id" class="row" :class="{ done: q.answered }">
          <div>
            <p class="doc-meta">Hỏi ngày {{ fmtDate(q.asked_at) }}</p>
            <p class="answer">{{ q.question }}</p>
          </div>
          <span v-if="q.answered" class="stamp" data-status="Đã duyệt">Đã trả lời</span>
          <button v-else type="button" class="secondary" :disabled="!!busy" @click="markAnswered(q)">Đánh dấu đã trả lời</button>
        </article>
      </template>

      <Documents v-else staff />
    </template>
  </section>
</template>
