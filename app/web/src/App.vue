<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- Shell: hash router and the account bar. #/hoi is home and works without login. A view that is not built yet
     has a route with no component; its task adds the component here and sets nav to true. -->
<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { kc, login } from './api.js'
import AskView from './views/AskView.vue'
import ServicesView from './views/ServicesView.vue'
import MyRequests from './views/MyRequests.vue'

const me = kc.tokenParsed
const roles = me?.realm_access?.roles ?? []
const ROLE_LABEL = { citizen: 'Người dân', officer: 'Cán bộ', designer: 'Quản trị quy trình' }

const ROUTES = [
  { path: '/hoi', label: 'Hỏi đáp', component: AskView, nav: true },
  { path: '/thu-tuc', label: 'Thủ tục', component: ServicesView, nav: true },
  { path: '/ho-so', label: 'Hồ sơ của tôi', component: MyRequests, nav: true },
  { path: '/can-bo', label: 'Cán bộ', role: 'officer' },
  { path: '/thiet-ke', label: 'Thiết kế thủ tục', role: 'designer' },
  { path: '/do-thi', label: 'Đô thị' },
]

const hash = ref(location.hash)
const onHashChange = () => { hash.value = location.hash }
onMounted(() => addEventListener('hashchange', onHashChange))
onBeforeUnmount(() => removeEventListener('hashchange', onHashChange))

const path = computed(() => hash.value.slice(1).split('?')[0] || '/hoi')
const route = computed(() => ROUTES.find((r) => r.path === path.value))
const links = computed(() => ROUTES.filter((r) => r.nav && (!r.role || roles.includes(r.role))))
// /id/... pages are the linked-data resources the citations point at; the server serves them as JSON-LD.
const idPage = computed(() => (path.value.startsWith('/id/') ? path.value : null))
</script>

<template>
  <header class="masthead">
    <div>
      <p class="kicker">DX-OS Open-Core · Một cửa phường/xã</p>
      <h1>Trợ lý thủ tục</h1>
    </div>
    <div class="who">
      <template v-if="kc.authenticated">
        <span>{{ me.name }} <small>({{ roles.filter((r) => ROLE_LABEL[r]).map((r) => ROLE_LABEL[r]).join(', ') || 'chưa gán vai trò' }})</small></span>
        <button class="link" @click="kc.logout({ redirectUri: `${location.origin}/` })">Đăng xuất</button>
      </template>
      <button v-else class="link" @click="login()">Đăng nhập</button>
    </div>
  </header>

  <nav class="tabs" aria-label="Chức năng">
    <a v-for="l in links" :key="l.path" :href="`#${l.path}`" :aria-current="path === l.path ? 'page' : undefined">{{ l.label }}</a>
  </nav>

  <main>
    <component :is="route.component" v-if="route?.component" :key="path" />
    <section v-else-if="idPage" aria-labelledby="h-id">
      <h2 id="h-id">Dữ liệu liên kết</h2>
      <p><a :href="`${idPage}?format=jsonld`">Xem dữ liệu máy đọc được (JSON-LD) của {{ idPage }}</a></p>
    </section>
    <section v-else-if="route" aria-labelledby="h-soon">
      <h2 id="h-soon">{{ route.label }}</h2>
      <p>Chức năng này đang được xây dựng.</p>
    </section>
    <section v-else aria-labelledby="h-missing">
      <h2 id="h-missing">Không tìm thấy trang</h2>
      <p><a href="#/hoi">Về trang hỏi đáp</a></p>
    </section>
  </main>
</template>
