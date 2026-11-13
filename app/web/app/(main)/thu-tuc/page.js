// ============================================================================
// VNeGov — Chính Quyền Số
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
'use client'
import { useEffect, useState } from 'react'
import { publicApi } from '../../../lib/api.js'
import { domainOf } from '../../../lib/helpers.js'
import { useBusy } from '../../../lib/useBusy.js'
import { serviceLine, documentsLine } from '../../../lib/serviceRow.js'

// The list of published procedures; the page is redone with the new flow.
export default function ServicesPage() {
  const [services, setServices] = useState([])
  const { busy, error, run } = useBusy()

  useEffect(() => {
    run('Đang tải…', async () => setServices(await publicApi('/services')))
  }, [])

  return (
    <section aria-labelledby="h-services">
      <h2 id="h-services">Thủ tục</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {busy && <p className="status" role="status">{busy}</p>}
      {!services.length && !busy && !error && <p>Chưa có thủ tục nào được công bố.</p>}
      {services.map((s) => (
        <article key={s.code} className="row" data-domain={domainOf(s.code, s.name)}>
          <div>
            <p className="doc-meta">{serviceLine(s)}</p>
            <h3>{s.name}</h3>
            {documentsLine(s) && <p className="ai">{documentsLine(s)}</p>}
          </div>
        </article>
      ))}
    </section>
  )
}
