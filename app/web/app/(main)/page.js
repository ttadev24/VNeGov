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
import Link from 'next/link'
import { ChatCircleText, FilePlus } from '@phosphor-icons/react'
import Apps from '../../components/portal/Apps.js'
import Journey from '../../components/portal/Journey.js'
import SystemStatus from '../../components/portal/SystemStatus.js'
import { publicApi } from '../../lib/api.js'
import { todayVN } from '../../lib/asOf.js'
import { useViewDay } from '../../lib/useViewDay.js'
import { catalogPackages, journeyStations, newestPackages } from '../../lib/portal.js'

// Each read settles to its value or null: one failed source hides its own lines and figures, never the page.
const settle = (promise) => promise.then((v) => v, () => null)
const readCatalog = () => fetch('/packages/catalog.jsonld').then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))

export default function PortalPage() {
  const day = useViewDay() ?? todayVN()
  const [data, setData] = useState(null) // { instance, services, areas, catalog } once every read settled
  useEffect(() => {
    Promise.all([settle(publicApi('/instance')), settle(publicApi('/services')), settle(publicApi('/areas')), settle(readCatalog())])
      .then(([instance, services, areas, catalog]) => setData({ instance, services, areas, catalog }))
  }, [])

  const packages = data?.catalog ? catalogPackages(data.catalog) : null
  const pkg = packages ? newestPackages(packages, day)[0] ?? null : null
  return (
    <div className="portal">
      <section className="portal-hero" aria-labelledby="h-portal">
        <div>
          <p className="portal-tag">Phần mềm nguồn mở cho chính quyền hai cấp</p>
          <h1 id="h-portal">Mỗi thủ tục là một <em>gói ứng dụng</em> có chữ ký số</h1>
          <p className="portal-lede">Sở soạn một lần, ký số, đăng lên Kho. Mọi xã, phường cài cùng một gói và kiểm được chữ ký.</p>
        </div>
        <div className="portal-cta">
          <Link className="btn btn-primary btn-lg" href="/hoi-dap"><ChatCircleText aria-hidden="true" />Hỏi về thủ tục</Link>
          <Link className="btn btn-lg" href="/thu-tuc"><FilePlus aria-hidden="true" />Xem các thủ tục</Link>
        </div>
      </section>
      {data ? (
        <Journey
          pkg={pkg}
          areas={data.areas}
          stations={journeyStations(pkg, {
            publisher: pkg?.publisherName ?? null,
            services: data.services,
            wardCount: Array.isArray(data.areas) ? data.areas.length : null,
          })}
        />
      ) : <div className="card journey-skeleton" aria-busy="true" aria-label="Đang đọc hành trình của gói mới nhất" />}
      {data && <Apps services={data.services} packages={packages} day={day} />}
      <SystemStatus place={data?.instance?.place ?? null} />
    </div>
  )
}
