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
'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { CalendarBlank } from '@phosphor-icons/react'
import { formatDay, withoutAsOf } from '../../lib/asOf.js'
import { bannerDay } from '../../lib/lawStatus.js'
import { chooseDay } from '../../lib/viewDay.js'
import { useViewDay } from '../../lib/useViewDay.js'

/**
 * The strip that says which day is viewed (DESIGN.md section 5, As-of banner); nothing while it is today. `focusRef` is the
 * page's main region, which takes the focus when "Về hôm nay" removes the strip and the button with it.
 */
export default function AsOfBanner({ focusRef }) {
  const day = useViewDay()
  const pathname = usePathname()
  // Read after mount and on each page change: the address is not known when the page is built.
  const [search, setSearch] = useState('')
  useEffect(() => setSearch(location.search), [pathname])
  const [said, setSaid] = useState('')
  // A new day clears the last notice, so the next "Về hôm nay" changes the status text and is announced again.
  useEffect(() => { if (day) setSaid('') }, [day])
  const banner = bannerDay(pathname, search, day)

  function backToToday() {
    chooseDay(null)
    setSaid('Đã về xem theo ngày hôm nay.')
    // The strip goes away with the button in it; focus moves to the page instead of falling to <body>.
    focusRef?.current?.focus()
  }

  // A day from the address is left by leaving that address: the stored day goes too, and the page is read again for today.
  function leaveLinkDay() {
    chooseDay(null)
    location.replace(withoutAsOf(`${location.pathname}${location.search}`))
  }

  return (
    <>
      {banner.day && (
        <div className="asof-banner">
          <p><CalendarBlank aria-hidden="true" /> Đang xem như ngày {formatDay(banner.day)}{banner.fromLink && ' (theo đường dẫn)'}</p>
          <button type="button" className="btn btn-ghost" onClick={banner.fromLink ? leaveLinkDay : backToToday}>Về hôm nay</button>
        </div>
      )}
      <p className="sr-only" role="status">{said}</p>
    </>
  )
}
