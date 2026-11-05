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
<!-- One linked-data resource (/id/...) as a readable card. The same URL answers JSON-LD to machines; links stay inside /id/. -->
<script setup>
import { ref, computed, onMounted } from 'vue'
import { linkedGraph } from '../api.js'
import { entityRows } from '../helpers.js'

const props = defineProps({ path: { type: String, required: true } })
const TYPES = { AdministrativeArea: 'Đơn vị hành chính', GovernmentService: 'Thủ tục hành chính', Legislation: 'Văn bản pháp luật' }

const node = ref(null)
const names = ref(new Map())
const error = ref('')
const busy = ref(true)

onMounted(async () => {
  try {
    const res = await fetch(props.path, { headers: { Accept: 'application/ld+json' } })
    if (res.status === 404) error.value = 'Không tìm thấy'
    else if (!res.ok) error.value = `Lỗi ${res.status}`
    else node.value = await res.json()
  } catch {
    error.value = 'Không đọc được dữ liệu liên kết, vui lòng thử lại'
  } finally {
    busy.value = false
  }
  // Names of the linked resources arrive later; until then (or if the graph fails) the card shows their paths.
  const graph = await linkedGraph().catch(() => null)
  names.value = new Map((graph?.['@graph'] ?? []).filter((n) => n.name)
    .map((n) => [n['@id'], n.isPartOf?.legislationIdentifier ? `${n.isPartOf.legislationIdentifier} – ${n.name}` : n.name]))
})

const rows = computed(() => entityRows(node.value, names.value))
const type = computed(() => [node.value?.['@type']].flat().map((t) => TYPES[t] ?? t).join(', '))
</script>

<template>
  <section aria-labelledby="h-entity">
    <p v-if="busy" class="status" role="status">Đang tải…</p>
    <template v-else-if="error">
      <h2 id="h-entity">{{ error }}</h2>
      <p>Không có dữ liệu liên kết tại {{ props.path }}. <a href="#/do-thi">Xem đồ thị</a></p>
    </template>
    <article v-else class="sheet">
      <p class="kicker">{{ type }}</p>
      <h2 id="h-entity">{{ node.name ?? props.path }}</h2>
      <dl class="details entity">
        <template v-for="(r, i) in rows" :key="i">
          <dt>{{ r.label }}</dt>
          <dd>
            <ul class="values">
              <li v-for="(v, j) in r.values" :key="j">
                <a v-if="v.href" :href="v.href">{{ v.text }}</a>
                <template v-else>{{ v.text }}</template>
              </li>
            </ul>
          </dd>
        </template>
      </dl>
      <p><a :href="`${props.path}?format=jsonld`">Xem dữ liệu máy đọc được (JSON-LD)</a></p>
    </article>
  </section>
</template>
