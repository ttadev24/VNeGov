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
<!-- Linked-data graph: the chain from a ward name (old or new) to the new ward, the procedures served there and their legal basis.
     Built in the browser from /id/graph.jsonld; every node links to its /id/ page. -->
<script setup>
import { ref, computed, onMounted } from 'vue'
import { linkedGraph } from '../api.js'
import { citationHref, wardChain, domainOf } from '../helpers.js'

const HEADINGS = ['Phường/xã cũ', 'Phường/xã mới', 'Thủ tục', 'Điều luật']
const COL_W = 210
const GAP = 60
const ROW_H = 46
const NODE_H = 36
const TOP = 30
const MAX_CHARS = 30

const query = ref('Phú Cường')
const chain = ref(null)
const error = ref('')
const busy = ref(false)

async function show() {
  error.value = ''
  busy.value = true
  try {
    chain.value = wardChain(await linkedGraph(), query.value)
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}

const short = (s) => (s.length > MAX_CHARS ? `${s.slice(0, MAX_CHARS - 1)}…` : s)
const layout = computed(() => {
  if (!chain.value) return null
  const rows = Math.max(1, ...chain.value.columns.map((c) => c.length))
  const height = TOP + rows * ROW_H
  const at = new Map()
  const columns = chain.value.columns.map((col, c) => {
    const top = TOP + ((rows - col.length) * ROW_H) / 2
    return col.map((n, r) => {
      const node = { ...n, x: c * (COL_W + GAP), y: top + r * ROW_H, href: citationHref(n.id) }
      at.set(n.id, node)
      return node
    })
  })
  const edges = chain.value.edges.map(([a, b]) => [at.get(a), at.get(b)]).filter(([a, b]) => a && b).map(([a, b]) => {
    const [x1, y1, x2, y2] = [a.x + COL_W, a.y + NODE_H / 2, b.x, b.y + NODE_H / 2]
    return `M${x1},${y1} C${x1 + GAP / 2},${y1} ${x2 - GAP / 2},${y2} ${x2},${y2}`
  })
  return { width: 4 * COL_W + 3 * GAP, height, columns, edges }
})
onMounted(show) // the prefilled example is shown on open
const empty = computed(() => chain.value && !chain.value.columns[1].length)
</script>

<template>
  <section aria-labelledby="h-graph">
    <h2 id="h-graph">Đồ thị: từ phường cũ đến căn cứ pháp lý</h2>
    <p class="lead">Nhập tên phường/xã cũ hoặc mới. Sơ đồ đi từ đơn vị cũ, qua phường/xã mới, đến các thủ tục áp dụng ở TP.HCM và Điều luật làm căn cứ.</p>
    <form class="ask-form" @submit.prevent="show">
      <label for="ward-name">Tên phường/xã</label>
      <div class="ask-line">
        <input id="ward-name" v-model="query" maxlength="100" required autocomplete="off" />
        <button type="submit" class="primary" :disabled="busy || !query.trim()">Xem</button>
      </div>
    </form>
    <p><a href="/id/graph.jsonld" download="graph.jsonld">Tải JSON-LD</a> (toàn bộ đồ thị, dùng lại được theo schema.org)</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="busy" class="status" role="status">Đang tải đồ thị…</p>
    <p v-if="empty" role="status">Không tìm thấy phường/xã nào tên “{{ query }}”.</p>

    <div v-else-if="layout" class="graph-scroll">
      <svg :viewBox="`0 0 ${layout.width} ${layout.height}`" class="graph" role="group" aria-label="Sơ đồ liên kết">
        <text v-for="(h, c) in HEADINGS" :key="h" class="graph-heading" :x="c * (COL_W + GAP)" y="16">{{ h }}</text>
        <path v-for="(d, i) in layout.edges" :key="i" :d="d" class="graph-edge" />
        <template v-for="(col, c) in layout.columns" :key="c">
          <a v-for="n in col" :key="n.id" :href="n.href ?? undefined" class="graph-node" :data-col="c" :data-domain="c === 2 ? domainOf(null, n.name) : undefined">
            <title>{{ n.name }}{{ n.note ? ` (${n.note})` : '' }}</title>
            <rect :x="n.x" :y="n.y" :width="COL_W" :height="NODE_H" rx="10" />
            <text :x="n.x + 8" :y="n.y + 15">{{ short(n.name) }}</text>
            <text v-if="n.note" class="graph-note" :x="n.x + 8" :y="n.y + 29">{{ short(n.note) }}</text>
          </a>
        </template>
      </svg>
    </div>
  </section>
</template>
