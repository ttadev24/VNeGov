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
<!-- The home page: a citizen asks about a procedure, with or without logging in. The server resolves the ward and
     cites its sources; this view only shows what came back and sends the choices the citizen makes. -->
<script setup>
import { ref, watch, nextTick } from 'vue'
import { kc, publicApi, login } from '../api.js'
import { saveIntent, readChat, saveChat } from '../intent.js'
import { askHistory, citationHref } from '../helpers.js'

const EXAMPLES = ['Đăng ký khai sinh ở phường Bến Nghé cần giấy tờ gì?', 'Xin giấy xác nhận tình trạng hôn nhân ở phường Phú Cường mất bao lâu?']
const MAX_QUESTION = 500
// Example questions and shortcuts as bento tiles; data-domain picks the colour family (style.css).
const EXAMPLE_TILES = [{ domain: 'khai-sinh', icon: '👶', title: 'Khai sinh' }, { domain: 'hon-nhan', icon: '💍', title: 'Hôn nhân' }]
const SHORTCUTS = [
  { href: '#/do-thi', domain: 'phuong', icon: '🏠', title: 'Phường tôi', text: 'Tra phường mới sau sáp nhập' },
  { href: '#/ho-so', domain: 'ho-so', icon: '📂', title: 'Hồ sơ', text: 'Theo dõi hồ sơ đã nộp' },
  { href: '#/thu-tuc', domain: 'khac', icon: '📋', title: 'Thủ tục', text: 'Giấy tờ, lệ phí, thời hạn' },
]
// Vietnamese is addressed by the last word of the given name ("Văn An" -> "An").
const firstName = kc.tokenParsed?.given_name?.trim().split(/\s+/).pop() || 'bạn'

const messages = ref(readChat()) // { id, role: 'user', text } | { id, role: 'bot', question, history, result?, error? }
const input = ref('')
const busy = ref(false)
let nextId = Math.max(-1, ...messages.value.map((m) => m.id)) + 1
watch(messages, saveChat, { deep: true })

const userQuestions = () => messages.value.filter((m) => m.role === 'user').map((m) => m.text)

async function send(question, history, wardCode) {
  busy.value = true
  const bot = { id: nextId++, role: 'bot', question, history }
  try {
    bot.result = await publicApi('/ask', { method: 'POST', body: { question, history, ...(wardCode && { wardCode }) } })
  } catch (e) {
    bot.error = e.message
  } finally {
    busy.value = false
    messages.value = [...messages.value, bot]
    await nextTick()
    document.getElementById(`m-${bot.id}`)?.scrollIntoView({ block: 'nearest' })
  }
}

function ask(text, history = askHistory(userQuestions())) {
  const question = text.trim()
  if (!question || busy.value) return
  messages.value = [...messages.value, { id: nextId++, role: 'user', text: question }]
  input.value = ''
  return send(question, history)
}

// The server re-reads the place from the question, so a ward choice resends the same text with the chosen code.
const chooseWard = (m, code) => !busy.value && send(m.question, m.history, code)
const chooseDistrict = (m, district) => ask(`${m.question} ${district}`, m.history)

function startFiling(m) {
  saveIntent({ serviceCode: m.result.serviceCode, wardCode: m.result.ward?.code ?? null, conversation: userQuestions().join('\n').slice(-2000) })
  if (kc.authenticated) location.hash = '#/thu-tuc'
  else login('#/thu-tuc')
}

const isLatest = (m) => m.id === messages.value.at(-1)?.id && !busy.value
</script>

<template>
  <section aria-labelledby="h-ask">
    <div class="hero">
      <h2 id="h-ask">Hỏi về thủ tục</h2>
      <p class="greeting">Chào {{ firstName }}, hôm nay <em>cần giúp gì?</em></p>
      <p class="lead">Hỏi bằng lời của bạn, ví dụ nêu tên phường/xã. Trợ lý chỉ trả lời có dẫn căn cứ; câu chưa có căn cứ sẽ chuyển cho cán bộ.</p>
    </div>

    <div class="chat" role="log" aria-live="polite" aria-label="Cuộc trò chuyện">
      <template v-for="m in messages" :key="m.id">
        <p v-if="m.role === 'user'" :id="`m-${m.id}`" class="bubble me">{{ m.text }}</p>
        <div v-else :id="`m-${m.id}`" class="bubble bot">
          <p v-if="m.error" class="error" role="alert">{{ m.error }}</p>

          <template v-else-if="m.result.kind === 'choose-ward'">
            <p>{{ m.result.old ? `${m.result.old.name}${m.result.old.district ? ` (${m.result.old.district})` : ''} nay thuộc nhiều phường/xã mới.` : 'Tên này trùng nhiều phường/xã.' }} Bạn hỏi về nơi nào?</p>
            <div class="choices">
              <button v-for="c in m.result.candidates" :key="c.code" type="button" class="secondary" :disabled="!isLatest(m)" @click="chooseWard(m, c.code)">
                {{ c.name }} <span v-if="c.isDefault" class="tag">mặc định</span>
              </button>
            </div>
          </template>

          <template v-else-if="m.result.kind === 'ask-district'">
            <p>Có nhiều “{{ m.result.name }}” ở TP.HCM. Bạn hỏi về quận/huyện nào?</p>
            <div class="choices">
              <button v-for="d in m.result.districts" :key="d" type="button" class="secondary" :disabled="!isLatest(m)" @click="chooseDistrict(m, d)">{{ d }}</button>
            </div>
            <template v-if="m.result.newCandidates?.length">
              <p class="doc-meta">Phường mới cùng tên:</p>
              <div class="choices">
                <button v-for="c in m.result.newCandidates" :key="c.code" type="button" class="secondary" :disabled="!isLatest(m)" @click="chooseWard(m, c.code)">{{ c.name }}</button>
              </div>
            </template>
          </template>

          <template v-else-if="m.result.kind === 'answer'">
            <p class="answer">{{ m.result.text }}</p>
            <ul v-if="m.result.citations?.length" class="chips" aria-label="Căn cứ">
              <li v-for="c in m.result.citations" :key="c.id ?? c.uri">
                <a v-if="citationHref(c.uri)" class="chip" :href="citationHref(c.uri)">{{ c.label }}</a>
                <span v-else class="chip">{{ c.label }}</span>
              </li>
            </ul>
            <button v-if="m.result.serviceCode" type="button" class="primary" @click="startFiling(m)">Tạo hồ sơ</button>
          </template>

          <p v-else-if="m.result.kind === 'referred'" class="answer">{{ m.result.text }}</p>
        </div>
      </template>
      <p v-if="busy" class="status" role="status">Đang tìm căn cứ…</p>
    </div>

    <form class="ask-form hero-ask" @submit.prevent="ask(input)">
      <label for="question">Câu hỏi của bạn</label>
      <div class="ask-line">
        <input id="question" v-model="input" :maxlength="MAX_QUESTION" autocomplete="off" placeholder="Ví dụ: Phường Phú Cường cũ giờ thuộc đâu?" required />
        <button type="submit" class="primary" :disabled="busy || !input.trim()">Gửi</button>
      </div>
    </form>

    <div v-if="!messages.length" class="bento">
      <p class="bento-label">Thử hỏi:</p>
      <div class="examples">
        <button v-for="(e, i) in EXAMPLES" :key="e" type="button" class="tile" :data-domain="EXAMPLE_TILES[i].domain" @click="ask(e)">
          <span class="tile-icon" aria-hidden="true">{{ EXAMPLE_TILES[i].icon }}</span>
          <b>{{ EXAMPLE_TILES[i].title }}</b>
          <span class="tile-text">{{ e }}</span>
        </button>
      </div>
      <p class="bento-label">Lối tắt</p>
      <nav class="shortcuts" aria-label="Lối tắt">
        <a v-for="t in SHORTCUTS" :key="t.href" :href="t.href" class="tile" :data-domain="t.domain">
          <span class="tile-icon" aria-hidden="true">{{ t.icon }}</span>
          <b>{{ t.title }}</b>
          <span class="tile-text">{{ t.text }}</span>
        </a>
      </nav>
    </div>
  </section>
</template>
