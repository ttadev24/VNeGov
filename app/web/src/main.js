// SPDX-License-Identifier: Apache-2.0
import { createApp } from 'vue'
import App from './App.vue'
import { kc } from './api.js'
import './style.css'

// check-sso: visitors can ask questions without logging in; a session that already exists is picked up silently.
await kc.init({ onLoad: 'check-sso', silentCheckSsoRedirectUri: `${location.origin}/silent-check-sso.html`, pkceMethod: 'S256', checkLoginIframe: false })
createApp(App).mount('#app')
