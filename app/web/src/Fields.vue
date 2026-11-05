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
<!-- Renders any Flowable form definition: the app has no hard-coded forms. Flowable has no file type, so the caller lists the upload fields. -->
<script setup>
import { reactive } from 'vue'
import { uploadFile } from './api.js'

const props = defineProps({ fields: { type: Array, required: true }, fileFields: { type: Array, default: () => [] } })
const values = defineModel({ type: Object, required: true })
const problems = reactive({})

async function upload(event, id) {
  const file = event.target.files[0]
  if (!file) return
  problems[id] = ''
  try {
    values.value = { ...values.value, [id]: await uploadFile(file) }
  } catch (e) {
    problems[id] = e.message
  }
}

const inputType = (f) => ({ long: 'number', date: 'date' })[f.type] ?? 'text'
const isWide = (f) => f.type === 'string' && !props.fileFields.includes(f.id)
</script>

<template>
  <div v-for="f in fields.filter((x) => x.writable)" :key="f.id" class="field" :class="{ wide: isWide(f) }">
    <label :for="`f-${f.id}`">{{ f.name }}<span v-if="f.required" class="req" aria-label="bắt buộc">*</span></label>
    <select v-if="f.type === 'enum'" :id="`f-${f.id}`" v-model="values[f.id]" :required="f.required">
      <option value="" disabled>Chọn…</option>
      <option v-for="o in f.enumValues" :key="o.id" :value="o.id">{{ o.name }}</option>
    </select>
    <template v-else-if="fileFields.includes(f.id)">
      <input :id="`f-${f.id}`" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" :required="f.required && !values[f.id]" @change="upload($event, f.id)" />
      <small v-if="values[f.id]" class="hint">Đã tải lên: {{ values[f.id].split('/').pop() }}</small>
      <small v-if="problems[f.id]" class="error" role="alert">{{ problems[f.id] }}</small>
    </template>
    <input
      v-else
      :id="`f-${f.id}`"
      v-model="values[f.id]"
      :type="inputType(f)"
      :inputmode="f.type === 'long' ? 'numeric' : undefined"
      :required="f.required"
    />
  </div>
</template>
