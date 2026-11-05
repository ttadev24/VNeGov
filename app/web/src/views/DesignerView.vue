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
<!-- Procedure designer: edits a service (JSON-LD GovernmentService) as a draft and publishes it. The server validates;
     its messages are shown as they come. Lists reorder by drag (handle) or by the up/down buttons (keyboard). -->
<script setup>
import { ref, computed, onMounted } from 'vue'
import Sortable from 'sortablejs'
import { kc, api, login } from '../api.js'
import { fmtDate, moved, withCertificate, domainOf } from '../helpers.js'

const STATUS = { 'xuat-ban': 'Đã xuất bản', nhap: 'Bản nháp' }
const TYPES = { text: 'Văn bản', number: 'Số', date: 'Ngày', choice: 'Lựa chọn', file: 'Tệp đính kèm' }
const JURISDICTIONS = { 'noi-cu-tru': 'Phường/xã nơi cư trú', 'bat-ky': 'Bất kỳ phường/xã nào' }
const blank = () => ({
  '@type': 'GovernmentService', identifier: '', name: '', serviceType: '', provider: 'UBND cấp xã',
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: '' },
  processingTime: 'P1D', 'x:processingTimeNote': '', documentsRequired: [{ name: '', required: true }], legislation: [],
  'x:jurisdiction': 'noi-cu-tru', 'x:fields': [], 'x:issuesCertificate': false,
})

const rows = ref([])
const s = ref(null) // the service being edited
const isNew = ref(false)
const errors = ref([])
const error = ref('')
const notice = ref('')
const asking = ref(null) // 'publish' | 'discard': the in-page confirmation being shown
const saved = ref('') // the service as last opened or saved, to tell unsaved edits
const dirty = computed(() => !!s.value && JSON.stringify(s.value) !== saved.value)
const busy = ref('')
const query = ref('')
const found = ref([])
const articleLabels = ref(new Map())

// Stable keys for list items that have no id of their own (documents), so moving one keeps its DOM and focus.
const keys = new WeakMap()
let nextKey = 0
const keyOf = (o) => keys.get(o) ?? (keys.set(o, ++nextKey), nextKey)

async function run(label, fn) {
  error.value = ''
  notice.value = ''
  busy.value = label
  try {
    await fn()
  } catch (e) {
    error.value = e.message
    errors.value = e.errors ?? []
  } finally {
    busy.value = ''
  }
}

const load = () => run('Đang tải…', async () => { rows.value = await api('/designer/services') })

const rememberArticles = (list) => { articleLabels.value = new Map([...articleLabels.value, ...list.map((a) => [a.id, `${a.law} – ${a.article}. ${a.title}`])]) }

const edit = (row) => run('Đang mở…', async () => {
  s.value = row ? JSON.parse(JSON.stringify(row.draft ?? row.jsonld)) : blank() // a deep copy: the list rows stay as loaded
  isNew.value = !row
  saved.value = JSON.stringify(s.value)
  asking.value = null
  errors.value = []
  query.value = ''
  found.value = []
  if (!articleLabels.value.size) rememberArticles(await api('/designer/articles'))
})

const search = () => run('Đang tìm…', async () => {
  found.value = await api(`/designer/articles?q=${encodeURIComponent(query.value.trim())}`)
  rememberArticles(found.value)
})

// The two reorderable lists, by their key in the service.
const setList = (name, list) => { s.value = { ...s.value, [name]: list } }
const move = (name, from, to) => setList(name, moved(s.value[name], from, to))
const remove = (name, i) => setList(name, s.value[name].filter((_, j) => j !== i))
const addDocument = () => setList('documentsRequired', [...s.value.documentsRequired, { name: '', required: true }])
const addField = () => setList('x:fields', [...s.value['x:fields'], { id: '', label: '', type: 'text', required: true }])
const addArticle = (id) => !s.value.legislation.includes(id) && setList('legislation', [...s.value.legislation, id])

function setType(f, type) {
  f.type = type
  if (type === 'choice') f.options ??= []
  else delete f.options
}
// Applied on change, not on every key, so a space typed inside an option is not trimmed away.
const setOptions = (f, text) => { f.options = text.split('\n').map((o) => o.trim()).filter(Boolean) }

const certificate = computed({
  get: () => s.value?.['x:issuesCertificate'] === true,
  set: (on) => { s.value = withCertificate(s.value, on) },
})

// SortableJS moves the DOM node itself; put it back and let Vue render the reordered array instead.
const vSortable = {
  mounted(el, binding) {
    el.sortable = Sortable.create(el, {
      handle: '.drag',
      animation: 150,
      onEnd: ({ oldIndex, newIndex, item, from }) => {
        if (oldIndex === newIndex) return
        item.remove()
        const after = from.children[oldIndex]
        if (after) from.insertBefore(item, after)
        else from.children[oldIndex - 1].after(item)
        move(binding.value, oldIndex, newIndex)
      },
    })
  },
  unmounted: (el) => el.sortable?.destroy(),
}

async function save() {
  const code = s.value.identifier.trim()
  s.value = { ...s.value, identifier: code }
  await api(`/designer/services/${encodeURIComponent(code)}${isNew.value ? '?new=1' : ''}`, { method: 'PUT', body: s.value })
  isNew.value = false
  errors.value = []
  saved.value = JSON.stringify(s.value)
}

const saveDraft = () => run('Đang lưu…', async () => {
  await save()
  notice.value = 'Đã lưu bản nháp. Bản đã xuất bản (nếu có) vẫn đang được dùng.'
  rows.value = await api('/designer/services')
})

const publishNow = () => run('Đang xuất bản…', async () => {
  asking.value = null
  await save()
  await api(`/designer/services/${encodeURIComponent(s.value.identifier)}/publish`, { method: 'POST' })
  notice.value = `Đã xuất bản thủ tục ${s.value.identifier}. Người dân có thể hỏi và nộp hồ sơ ngay.`
  rows.value = await api('/designer/services')
})

function close() {
  s.value = null
  errors.value = []
  asking.value = null
}
const back = () => (dirty.value ? (asking.value = 'discard') : close())

onMounted(() => kc.authenticated && load())
</script>

<template>
  <section aria-labelledby="h-designer">
    <h2 id="h-designer">Thiết kế thủ tục</h2>
    <p v-if="!kc.authenticated">Đăng nhập bằng tài khoản quản trị quy trình. <button type="button" class="link" @click="login()">Đăng nhập</button></p>
    <template v-else>
      <div v-if="error || errors.length" class="error" role="alert">
        <p>{{ error }}</p>
        <ul v-if="errors.length"><li v-for="(e, i) in errors" :key="i">{{ e }}</li></ul>
      </div>
      <p v-if="notice" class="status" role="status">{{ notice }}</p>
      <p v-if="busy" class="status" role="status">{{ busy }}</p>

      <form v-if="s" class="sheet designer" @submit.prevent>
        <!-- Enter in a field must never publish: submit does nothing; publishing is a button plus a confirmation. -->
        <h3>{{ isNew ? 'Thủ tục mới' : s.name }}</h3>

        <fieldset>
          <legend>Thông tin chung</legend>
          <div class="grid">
            <div class="field">
              <label for="d-code">Mã thủ tục<span class="req" aria-label="bắt buộc">*</span></label>
              <input id="d-code" v-model="s.identifier" :readonly="!isNew" required maxlength="40" pattern="[a-z0-9.\-]{3,40}" placeholder="ví dụ 2.000635" />
            </div>
            <div class="field">
              <label for="d-type">Lĩnh vực</label>
              <input id="d-type" v-model="s.serviceType" maxlength="100" placeholder="ví dụ Hộ tịch" />
            </div>
            <div class="field wide">
              <label for="d-name">Tên thủ tục<span class="req" aria-label="bắt buộc">*</span></label>
              <input id="d-name" v-model="s.name" required minlength="5" maxlength="200" />
            </div>
            <div class="field">
              <label for="d-time">Thời hạn giải quyết (ISO 8601)<span class="req" aria-label="bắt buộc">*</span></label>
              <input id="d-time" v-model="s.processingTime" required placeholder="P3D = 3 ngày" />
            </div>
            <div class="field">
              <label for="d-price">Lệ phí (đồng)<span class="req" aria-label="bắt buộc">*</span></label>
              <input id="d-price" v-model.number="s.offers.price" type="number" min="0" step="1" inputmode="numeric" required />
            </div>
            <div class="field wide">
              <label for="d-fee">Mô tả lệ phí, kèm căn cứ<span class="req" aria-label="bắt buộc">*</span></label>
              <textarea id="d-fee" v-model="s.offers.description" rows="2" maxlength="2000" required />
            </div>
            <div class="field wide">
              <label for="d-note">Ghi chú thời hạn</label>
              <textarea id="d-note" v-model="s['x:processingTimeNote']" rows="2" maxlength="2000" />
            </div>
          </div>
        </fieldset>

        <fieldset>
          <legend>Nơi nộp hồ sơ</legend>
          <label v-for="(label, id) in JURISDICTIONS" :key="id" class="radio">
            <input v-model="s['x:jurisdiction']" type="radio" name="jurisdiction" :value="id" /> {{ label }}
          </label>
        </fieldset>

        <fieldset>
          <legend>Giấy tờ phải nộp</legend>
          <ol v-sortable="'documentsRequired'" class="reorder">
            <li v-for="(d, i) in s.documentsRequired" :key="keyOf(d)">
              <span class="drag" aria-hidden="true" title="Kéo để sắp xếp">⠿</span>
              <div class="field grow">
                <label :for="`doc-${keyOf(d)}`">Giấy tờ {{ i + 1 }}</label>
                <input :id="`doc-${keyOf(d)}`" v-model="d.name" maxlength="1000" />
              </div>
              <label class="check"><input v-model="d.required" type="checkbox" /> Bắt buộc</label>
              <span class="order">
                <button type="button" class="secondary" :disabled="i === 0" :aria-label="`Đưa giấy tờ ${i + 1} lên`" @click="move('documentsRequired', i, i - 1)">↑</button>
                <button type="button" class="secondary" :disabled="i === s.documentsRequired.length - 1" :aria-label="`Đưa giấy tờ ${i + 1} xuống`" @click="move('documentsRequired', i, i + 1)">↓</button>
                <button type="button" class="link danger" :aria-label="`Xóa giấy tờ ${i + 1}`" @click="remove('documentsRequired', i)">Xóa</button>
              </span>
            </li>
          </ol>
          <button type="button" class="secondary" @click="addDocument">Thêm giấy tờ</button>
        </fieldset>

        <fieldset>
          <legend>Thông tin người dân khai</legend>
          <label class="check"><input v-model="certificate" type="checkbox" /> Cấp giấy có mã QR (thêm trường họ tên và ngày sinh người được cấp)</label>
          <div v-if="certificate" class="field narrow">
            <label for="d-months">Giấy có giá trị (tháng)<span class="req" aria-label="bắt buộc">*</span></label>
            <input id="d-months" v-model.number="s['x:certificateValidityMonths']" type="number" min="1" max="120" step="1" required />
          </div>
          <ol v-sortable="'x:fields'" class="reorder">
            <li v-for="(f, i) in s['x:fields']" :key="keyOf(f)">
              <span class="drag" aria-hidden="true" title="Kéo để sắp xếp">⠿</span>
              <div class="grid grow">
                <div class="field">
                  <label :for="`fl-${keyOf(f)}`">Nhãn trường {{ i + 1 }}</label>
                  <input :id="`fl-${keyOf(f)}`" v-model="f.label" maxlength="200" />
                </div>
                <div class="field">
                  <label :for="`fi-${keyOf(f)}`">Mã trường</label>
                  <input :id="`fi-${keyOf(f)}`" v-model="f.id" maxlength="31" placeholder="vi_du_ma" autocapitalize="off" />
                </div>
                <div class="field">
                  <label :for="`ft-${keyOf(f)}`">Kiểu</label>
                  <select :id="`ft-${keyOf(f)}`" :value="f.type" @change="setType(f, $event.target.value)">
                    <option v-for="(label, id) in TYPES" :key="id" :value="id">{{ label }}</option>
                  </select>
                </div>
                <label class="check"><input v-model="f.required" type="checkbox" /> Bắt buộc</label>
                <div v-if="f.type === 'choice'" class="field wide">
                  <label :for="`fo-${keyOf(f)}`">Các lựa chọn (mỗi dòng một lựa chọn, 2–20)</label>
                  <textarea :id="`fo-${keyOf(f)}`" :value="(f.options ?? []).join('\n')" rows="3" @change="setOptions(f, $event.target.value)" />
                </div>
              </div>
              <span class="order">
                <button type="button" class="secondary" :disabled="i === 0" :aria-label="`Đưa trường ${i + 1} lên`" @click="move('x:fields', i, i - 1)">↑</button>
                <button type="button" class="secondary" :disabled="i === s['x:fields'].length - 1" :aria-label="`Đưa trường ${i + 1} xuống`" @click="move('x:fields', i, i + 1)">↓</button>
                <button type="button" class="link danger" :aria-label="`Xóa trường ${i + 1}`" @click="remove('x:fields', i)">Xóa</button>
              </span>
            </li>
          </ol>
          <button type="button" class="secondary" @click="addField">Thêm trường</button>
        </fieldset>

        <fieldset>
          <legend>Căn cứ pháp lý</legend>
          <ul class="chips">
            <li v-for="id in s.legislation" :key="id" class="chip">
              {{ articleLabels.get(id) ?? id }}
              <button type="button" class="link danger" :aria-label="`Bỏ căn cứ ${articleLabels.get(id) ?? id}`" @click="setList('legislation', s.legislation.filter((x) => x !== id))">×</button>
            </li>
          </ul>
          <div class="field">
            <label for="d-law">Tìm Điều luật (số văn bản, số Điều hoặc tiêu đề)</label>
            <div class="ask-line">
              <input id="d-law" v-model="query" maxlength="100" @keydown.enter.prevent="search" />
              <button type="button" class="secondary" :disabled="!!busy" @click="search">Tìm</button>
            </div>
          </div>
          <ul v-if="found.length" class="picker" aria-label="Kết quả tìm Điều luật">
            <li v-for="a in found" :key="a.id">
              <span>{{ a.law }} – {{ a.article }}. {{ a.title }}</span>
              <button type="button" class="secondary" :disabled="s.legislation.includes(a.id)" @click="addArticle(a.id)">
                {{ s.legislation.includes(a.id) ? 'Đã chọn' : 'Thêm' }}
              </button>
            </li>
          </ul>
        </fieldset>

        <div v-if="asking" class="confirm" role="alertdialog" aria-labelledby="h-confirm">
          <p id="h-confirm">{{ asking === 'publish' ? 'Xuất bản thủ tục cho người dân?' : 'Bỏ các thay đổi chưa lưu?' }}</p>
          <small v-if="asking === 'publish'">Bản này thay bản đang dùng; người dân hỏi và nộp hồ sơ theo bản mới ngay.</small>
          <div class="choices">
            <button type="button" class="secondary" @click="asking = null">{{ asking === 'publish' ? 'Hủy' : 'Tiếp tục sửa' }}</button>
            <button v-if="asking === 'publish'" type="button" class="primary" :disabled="!!busy" @click="publishNow">Xuất bản</button>
            <button v-else type="button" class="primary" @click="close">Bỏ thay đổi</button>
          </div>
        </div>
        <div v-else class="actions">
          <button type="button" class="link" @click="back">Quay lại danh sách</button>
          <div class="choices">
            <button type="button" class="secondary" :disabled="!!busy" @click="saveDraft">Lưu nháp</button>
            <button type="button" class="primary" :disabled="!!busy" @click="asking = 'publish'">Xuất bản</button>
          </div>
        </div>
      </form>

      <template v-else>
        <p><button type="button" class="primary" @click="edit(null)">Thêm thủ tục mới</button></p>
        <button v-for="r in rows" :key="r.code" type="button" class="row as-button" :data-domain="domainOf(r.code, (r.draft ?? r.jsonld)?.name ?? r.name)" :disabled="!!busy" @click="edit(r)">
          <div>
            <p class="doc-meta">{{ r.code }} · sửa ngày {{ fmtDate(r.updated_at) }} bởi {{ r.updated_by ?? '—' }}</p>
            <h3>{{ (r.draft ?? r.jsonld)?.name ?? r.name }}</h3>
            <p v-if="r.draft && r.status === 'xuat-ban'" class="comment warn">Có bản nháp chưa xuất bản</p>
          </div>
          <span class="stamp" :data-status="r.status === 'xuat-ban' ? 'Đã duyệt' : undefined">{{ STATUS[r.status] ?? r.status }}</span>
        </button>
      </template>
    </template>
  </section>
</template>
