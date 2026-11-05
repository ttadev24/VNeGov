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
<!-- Shell: hash router and the account bar. #/hoi is home and works without login; a role-gated view is listed only for its role
     (the server enforces the role). /id/... paths show the linked-data card. -->
<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { kc, login } from './api.js'
import AskView from './views/AskView.vue'
import ServicesView from './views/ServicesView.vue'
import MyRequests from './views/MyRequests.vue'
import OfficerQueue from './views/OfficerQueue.vue'
import DesignerView from './views/DesignerView.vue'
import GraphView from './views/GraphView.vue'
import EntityView from './views/EntityView.vue'
import { clearChat } from './intent.js'

const me = kc.tokenParsed
const roles = me?.realm_access?.roles ?? []
const ROLE_LABEL = { citizen: 'Người dân', officer: 'Cán bộ', designer: 'Quản trị quy trình' }

const ROUTES = [
  { path: '/hoi', label: 'Hỏi đáp', component: AskView, nav: true },
  { path: '/thu-tuc', label: 'Thủ tục', component: ServicesView, nav: true },
  { path: '/ho-so', label: 'Hồ sơ của tôi', component: MyRequests, nav: true },
  { path: '/can-bo', label: 'Cán bộ', component: OfficerQueue, nav: true, role: 'officer' },
  { path: '/thiet-ke', label: 'Thiết kế thủ tục', component: DesignerView, nav: true, role: 'designer' },
  { path: '/do-thi', label: 'Đồ thị', component: GraphView, nav: true },
]

const hash = ref(location.hash)
const onHashChange = () => { hash.value = location.hash }
onMounted(() => addEventListener('hashchange', onHashChange))
onBeforeUnmount(() => removeEventListener('hashchange', onHashChange))

const path = computed(() => hash.value.slice(1).split('?')[0] || '/hoi')
// A role-gated view does not exist for anyone else: the page says "not found" rather than showing the server's 403.
const route = computed(() => ROUTES.find((r) => r.path === path.value && (!r.role || roles.includes(r.role))))
const links = computed(() => ROUTES.filter((r) => r.nav && (!r.role || roles.includes(r.role))))
// /id/... pages are the linked-data resources the citations point at; the server serves them as JSON-LD.
const idPage = computed(() => (path.value.startsWith('/id/') ? path.value : null))

function logout() {
  clearChat() // the demo laptop switches users; the next one must not see this conversation
  kc.logout({ redirectUri: `${location.origin}/` })
}
</script>

<template>
  <header class="masthead">
    <div class="brand">
      <span class="mark" aria-hidden="true"></span>
      <div>
        <p class="kicker">VNeGov · Chính Quyền Số · Một cửa phường/xã</p>
        <h1>Trợ lý thủ tục</h1>
      </div>
    </div>
    <div class="who">
      <template v-if="kc.authenticated">
        <span>{{ me.name }} <small>({{ roles.filter((r) => ROLE_LABEL[r]).map((r) => ROLE_LABEL[r]).join(', ') || 'chưa gán vai trò' }})</small></span>
        <button class="link" @click="logout">Đăng xuất</button>
      </template>
      <button v-else class="link" @click="login()">Đăng nhập</button>
    </div>
  </header>

  <nav class="tabs" aria-label="Chức năng">
    <a v-for="l in links" :key="l.path" :href="`#${l.path}`" :aria-current="path === l.path ? 'page' : undefined">{{ l.label }}</a>
  </nav>

  <main>
    <component :is="route.component" v-if="route?.component" :key="path" />
    <EntityView v-else-if="idPage" :key="idPage" :path="idPage" />
    <section v-else aria-labelledby="h-missing">
      <h2 id="h-missing">Không tìm thấy trang</h2>
      <p><a href="#/hoi">Về trang hỏi đáp</a></p>
    </section>
  </main>
</template>
