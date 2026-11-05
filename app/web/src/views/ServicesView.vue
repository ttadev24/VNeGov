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
<!-- Procedures anyone can browse; filing one needs a login. A citizen sent here from the chat arrives with the
     service, the ward and their own words, and the AI draft fills the form from those words. -->
<script setup>
import { ref, computed, onMounted } from 'vue'
import { kc, api, publicApi, login } from '../api.js'
import { readIntent, saveIntent, clearIntent } from '../intent.js'
import { mergeDraft, domainOf } from '../helpers.js'
import Fields from '../Fields.vue'

const services = ref([])
const areas = ref([])
const selected = ref(null)
const values = ref({})
const wardCode = ref('')
const story = ref('')
const error = ref('')
const note = ref('')
const busy = ref('')

const wardName = computed(() => areas.value.find((a) => a.code === wardCode.value)?.name ?? '')

async function run(label, fn) {
  error.value = ''
  note.value = ''
  busy.value = label
  try {
    await fn()
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = ''
  }
}

async function draft() {
  const { values: filled } = await api('/requests/draft', { method: 'POST', body: { serviceCode: selected.value.code, conversation: story.value } })
  const merged = mergeDraft(selected.value.form, values.value, filled, selected.value.fileFields)
  note.value = Object.keys(merged).length > Object.keys(values.value).length ? 'Trợ lý đã điền sẵn một số ô. Hãy kiểm tra lại trước khi gửi.' : 'Trợ lý chưa tìm được thông tin để điền sẵn.'
  values.value = merged
}

async function open(service, intent = {}) {
  selected.value = service
  values.value = {}
  wardCode.value = intent.wardCode ?? ''
  story.value = intent.conversation ?? ''
  if (!areas.value.length) areas.value = await publicApi('/areas')
  // A failed draft is not a failed filing: the citizen can still type the form.
  if (story.value.trim()) await draft().catch((e) => { note.value = `Không điền sẵn được (${e.message}). Bạn có thể tự nhập.` })
}

function choose(service) {
  if (kc.authenticated) return run('Đang mở biểu mẫu…', () => open(service))
  saveIntent({ serviceCode: service.code, wardCode: null, conversation: '' })
  return login('#/thu-tuc')
}

const submit = () => run('Đang gửi hồ sơ…', async () => {
  await api('/requests', { method: 'POST', body: { serviceCode: selected.value.code, wardCode: wardCode.value, values: values.value } })
  clearIntent()
  location.hash = '#/ho-so'
})

onMounted(() => run('Đang tải…', async () => {
  // The intent is only meant for the visit that follows a login; a visitor who got here without one starts fresh.
  const intent = kc.authenticated ? readIntent() : null
  services.value = kc.authenticated ? await api('/services') : await publicApi('/services')
  const wanted = intent && services.value.find((s) => s.code === intent.serviceCode)
  clearIntent()
  if (wanted) await open(wanted, intent)
}))

const fee = (s) => (s.price === null ? 'Chưa rõ lệ phí' : s.price === 0 ? 'Miễn phí' : `${s.price.toLocaleString('vi-VN')} đồng`)
const days = (iso) => /^P(\d+)D$/.exec(iso ?? '')?.[1]
</script>

<template>
  <section aria-labelledby="h-services">
    <h2 id="h-services">Thủ tục</h2>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="busy" class="status" role="status">{{ busy }}</p>

    <template v-if="!selected">
      <p v-if="!services.length && !busy">Chưa có thủ tục nào được công bố.</p>
      <p v-if="services.length && !kc.authenticated" class="lead">Bạn có thể xem thủ tục không cần đăng nhập; nộp hồ sơ cần đăng nhập.</p>
      <article v-for="s in services" :key="s.code" class="row" :data-domain="domainOf(s.code, s.name)">
        <div>
          <p class="doc-meta">Mã {{ s.code }} · {{ fee(s) }}<template v-if="days(s.processingTime)"> · giải quyết trong {{ days(s.processingTime) }} ngày</template></p>
          <h3>{{ s.name }}</h3>
          <p v-if="s.documentsRequired.length" class="ai">Giấy tờ: {{ s.documentsRequired.map((d) => d.name).join('; ') }}</p>
        </div>
        <button type="button" class="primary" :disabled="!!busy" @click="choose(s)">{{ kc.authenticated ? 'Tạo hồ sơ' : 'Đăng nhập để tạo hồ sơ' }}</button>
      </article>
    </template>

    <form v-else class="sheet" :data-domain="domainOf(selected.code, selected.name)" @submit.prevent="submit">
      <h3>{{ selected.name }}</h3>
      <p v-if="note" class="status" role="status">{{ note }}</p>

      <div class="assist">
        <label for="story">Kể ngắn gọn việc cần làm, trợ lý sẽ điền sẵn giúp bạn</label>
        <div class="assist-row">
          <textarea id="story" v-model="story" rows="2" maxlength="2000" />
          <button type="button" :disabled="!!busy || !story.trim()" @click="run('Trợ lý đang điền…', draft)">Điền sẵn</button>
        </div>
      </div>

      <div class="grid">
        <div class="field wide">
          <label for="ward">Phường/xã nộp hồ sơ<span class="req" aria-label="bắt buộc">*</span></label>
          <select id="ward" v-model="wardCode" required>
            <option value="" disabled>Chọn phường/xã…</option>
            <option v-for="a in areas" :key="a.code" :value="a.code">{{ a.name }}</option>
          </select>
          <small v-if="wardName" class="hint">Hồ sơ sẽ gửi đến cán bộ của {{ wardName }}.</small>
        </div>
        <Fields v-model="values" :fields="selected.form" :file-fields="selected.fileFields" />
      </div>

      <div class="actions">
        <button type="button" class="link" @click="selected = null">Quay lại danh sách</button>
        <button type="submit" class="primary" :disabled="!!busy">Gửi hồ sơ</button>
      </div>
    </form>
  </section>
</template>
