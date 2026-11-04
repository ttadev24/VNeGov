<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- Shell: who is signed in and with which roles. The citizen and officer views arrive with their own components. -->
<script setup>
import { kc } from './api.js'

const me = kc.tokenParsed
const roles = me.realm_access?.roles ?? []
const ROLE_LABEL = { citizen: 'Người dân', officer: 'Cán bộ', designer: 'Quản trị quy trình' }
</script>

<template>
  <header class="masthead">
    <div>
      <p class="kicker">DX-OS Open-Core · Một cửa phường/xã</p>
      <h1>Trợ lý thủ tục</h1>
    </div>
    <div class="who">
      <span>{{ me.name }} <small>({{ me.preferred_username }})</small></span>
      <button class="link" @click="kc.logout()">Đăng xuất</button>
    </div>
  </header>

  <main>
    <h2 class="sr-only">Tài khoản</h2>
    <p>Vai trò: {{ roles.filter((r) => ROLE_LABEL[r]).map((r) => ROLE_LABEL[r]).join(', ') || 'chưa được gán' }}</p>
    <p v-if="me.ward_code">Phường/xã phụ trách: {{ me.ward_code }}</p>
  </main>
</template>
