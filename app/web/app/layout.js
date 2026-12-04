// ============================================================================
// VNeGov — Trợ Lý Thủ Tục Số
// Copyright (C) 2026  HUTECH-FOSS 2026
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0
// For more information, visit: https://github.com/ttadev24/VNeGov
// ============================================================================
import '@fontsource/be-vietnam-pro/400.css'
import '@fontsource/be-vietnam-pro/500.css'
import '@fontsource/be-vietnam-pro/600.css'
import '@fontsource/be-vietnam-pro/700.css'
import '@fontsource/be-vietnam-pro/800.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import './globals.css'
import './tokens.css'
import './base.css'
import './components.css'
import './shell.css'
import './screens/id.css'
import './screens/nguon.css'
import './screens/xuong.css'
import './screens/agent.css'
import './screens/citizen.css'
import './screens/ask.css'
import './screens/portal.css'
import './screens/paper.css'
import './screens/checklist.css'
import './screens/precheck.css'
import './screens/basis.css'
import './screens/large.css'
import { Suspense } from 'react'
import RouteBar from '../components/shell/RouteBar.js'

// The favicon is app/icon.svg, the mark of components/shell/Mark.js.
export const metadata = { title: 'Trợ lý thủ tục số · VNeGov' }

export default function RootLayout({ children }) {
  return (
    <html lang="vi">
      <body>
        {/* useSearchParams needs a Suspense boundary in the static export. */}
        <Suspense fallback={null}><RouteBar /></Suspense>
        {children}
      </body>
    </html>
  )
}
