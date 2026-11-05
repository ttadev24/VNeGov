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
<!-- The citizen's own filings with their status, the supplement they owe when an officer returned one, and issued documents. -->
<script setup>
import { ref, onMounted } from 'vue'
import { kc, api, publicApi, login } from '../api.js'
import { fmtDate, dateInputValue, domainOf } from '../helpers.js'
import Fields from '../Fields.vue'
import Documents from '../Documents.vue'

const STATUS = { 'dang-xu-ly': 'Đang xử lý', 'can-bo-sung': 'Cần bổ sung', 'da-duyet': 'Đã duyệt', 'tu-choi': 'Từ chối' }
const requests = ref([])
const supplements = ref(new Map()) // processInstanceId -> task id
const wardNames = ref(new Map())
const task = ref(null)
const fileFields = ref([])
const values = ref({})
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

const load = () => run('Đang tải…', async () => {
  const [list, tasks, areas] = await Promise.all([api('/requests'), api('/tasks'), publicApi('/areas')])
  requests.value = list
  supplements.value = new Map(tasks.filter((t) => t.taskDefinitionKey === 'supplement').map((t) => [t.processInstanceId, t.id]))
  wardNames.value = new Map(areas.map((a) => [a.code, a.name]))
})

const openSupplement = (taskId) => run('Đang mở…', async () => {
  const [opened, services] = await Promise.all([api(`/tasks/${taskId}`), api('/services')])
  // shortcut: the file fields come from the whole service list; ask for one service when the catalogue grows.
  fileFields.value = services.find((s) => s.code === opened.serviceCode)?.fileFields ?? []
  values.value = Object.fromEntries(opened.form.filter((f) => f.writable).map((f) => [f.id, f.type === 'date' ? dateInputValue(f.value) : f.value ?? '']))
  task.value = opened
})

const sendSupplement = () => run('Đang gửi…', async () => {
  await api(`/tasks/${task.value.id}`, { method: 'POST', body: { values: values.value } })
  task.value = null
  await load()
})

onMounted(() => kc.authenticated && load())
</script>

<template>
  <section aria-labelledby="h-mine">
    <h2 id="h-mine">Hồ sơ của tôi</h2>

    <p v-if="!kc.authenticated">Đăng nhập để xem hồ sơ và giấy tờ của bạn. <button type="button" class="link" @click="login()">Đăng nhập</button></p>
    <template v-else>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="busy" class="status" role="status">{{ busy }}</p>

      <form v-if="task" class="sheet" @submit.prevent="sendSupplement">
        <h3>Bổ sung: {{ task.process }}</h3>
        <p v-if="task.lastComment" class="ai-card" data-verdict="can-luu-y"><span class="kicker">Cán bộ yêu cầu</span><br />{{ task.lastComment }}</p>
        <div class="grid"><Fields v-model="values" :fields="task.form" :file-fields="fileFields" /></div>
        <div class="actions">
          <button type="button" class="link" @click="task = null">Quay lại</button>
          <button type="submit" class="primary" :disabled="!!busy">Gửi bổ sung</button>
        </div>
      </form>

      <template v-else>
        <p v-if="!requests.length && !busy">Bạn chưa nộp hồ sơ nào. <a href="#/thu-tuc">Xem các thủ tục</a></p>
        <article v-for="r in requests" :key="r.id" class="row" :class="{ done: ['da-duyet', 'tu-choi'].includes(r.status) }" :data-domain="domainOf(r.service_code, r.title)">
          <div>
            <p class="doc-meta">Nộp ngày {{ fmtDate(r.created_at) }} · {{ wardNames.get(r.ward_code) ?? r.ward_code }}</p>
            <h3>{{ r.title }}</h3>
            <p v-if="r.comment && ['can-bo-sung', 'tu-choi'].includes(r.status)" class="comment" :class="{ warn: r.status === 'tu-choi' }">Ý kiến của cán bộ: {{ r.comment }}</p>
            <button v-if="r.status === 'can-bo-sung' && supplements.get(r.process_instance_id)" type="button" class="link" :disabled="!!busy"
              @click="openSupplement(supplements.get(r.process_instance_id))">Bổ sung hồ sơ</button>
          </div>
          <span class="stamp" :data-status="STATUS[r.status]">{{ STATUS[r.status] ?? r.status }}</span>
        </article>

        <h2 class="after">Giấy tờ đã cấp</h2>
        <Documents />
      </template>
    </template>
  </section>
</template>
