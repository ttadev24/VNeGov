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
<!-- Issued documents: the filer sees and downloads their own; an officer sees the ward's and may revoke. -->
<script setup>
import { ref, onMounted } from 'vue'
import { api } from './api.js'
import { fmtDate, domainOf } from './helpers.js'

const props = defineProps({ staff: { type: Boolean, default: false } })

const STATUS = { 'hop-le': 'Hợp lệ', 'het-han': 'Hết hạn', 'da-thu-hoi': 'Đã thu hồi' }
const docs = ref([])
const error = ref('')
const busy = ref('')
const revoking = ref(null)
const reason = ref('')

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

const load = () => run('Đang tải…', async () => { docs.value = await api('/documents') })

const download = (d) => run('Đang tải PDF…', async () => {
  const blob = await api(`/documents/${d.id}/pdf`)
  window.open(URL.createObjectURL(blob), '_blank', 'noopener')
})

function startRevoke(d) {
  revoking.value = d.id
  reason.value = ''
}

const revoke = () => run('Đang thu hồi…', async () => {
  await api(`/documents/${revoking.value}/revoke`, { method: 'POST', body: { reason: reason.value } })
  revoking.value = null
  docs.value = await api('/documents')
})

onMounted(load)
</script>

<template>
  <section aria-labelledby="h-docs">
    <h2 id="h-docs" class="sr-only">Giấy tờ</h2>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="busy" class="status" role="status">{{ busy }}</p>
    <p v-if="!docs.length && !busy">{{ props.staff ? 'Chưa cấp giấy nào.' : 'Bạn chưa có giấy xác nhận nào.' }}</p>

    <article v-for="d in docs" :key="d.id" class="row" :class="{ done: d.status !== 'hop-le' }" :data-domain="domainOf(d.service_code)">
      <div>
        <p class="doc-meta">
          Cấp ngày {{ fmtDate(d.issued_at) }} · có giá trị đến hết {{ fmtDate(d.expires_at) }}
          <template v-if="props.staff"> · {{ d.holder_name }}</template>
        </p>
        <h3>{{ d.service_code }}</h3>
        <div class="doc-actions">
          <button type="button" class="link" :disabled="!!busy" @click="download(d)">Tải PDF</button>
          <button v-if="props.staff && d.status !== 'da-thu-hoi' && revoking !== d.id" type="button" class="link danger"
            :disabled="!!busy" @click="startRevoke(d)">Thu hồi</button>
        </div>
        <form v-if="revoking === d.id" class="revoke" @submit.prevent="revoke">
          <label :for="`reason-${d.id}`">Lý do thu hồi<span class="req" aria-label="bắt buộc">*</span></label>
          <input :id="`reason-${d.id}`" v-model="reason" required maxlength="500" />
          <div class="assist-row">
            <button type="button" class="link" @click="revoking = null">Hủy</button>
            <button type="submit" class="primary" :disabled="!reason.trim() || !!busy">Xác nhận thu hồi</button>
          </div>
        </form>
      </div>
      <span class="stamp" :data-status="STATUS[d.status]">{{ STATUS[d.status] ?? d.status }}</span>
    </article>
  </section>
</template>
