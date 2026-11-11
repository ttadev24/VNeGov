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
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Popover } from 'radix-ui'
import { MagnifyingGlass } from '@phosphor-icons/react'
import { publicApi } from '../../lib/api.js'
import { searchItems } from '../../lib/search.js'

const typing = (el) => el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

// Top bar search (design D20): procedures and pages filtered in the browser, as a combobox with a listbox of results.
export default function NavSearch({ pages }) {
  const router = useRouter()
  const input = useRef(null)
  const [query, setQuery] = useState('')
  const [services, setServices] = useState(null)
  const [active, setActive] = useState(0)
  const [focused, setFocused] = useState(false)
  const results = searchItems(query, { services: services ?? [], pages })
  const open = focused && query.trim() !== ''

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || typing(document.activeElement)) return
      e.preventDefault()
      input.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const load = () => {
    if (services) return
    setServices([])
    publicApi('/services').then(setServices, () => setServices(null)) // a failed load is tried again on the next focus
  }
  const go = (item) => {
    setQuery('')
    input.current?.blur()
    if (item.kind === 'page') router.push(item.href)
    else location.assign(item.href) // /id/service/<code> is served by the server, outside the static pages
  }
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' && results.length) { e.preventDefault(); setActive((active + 1) % results.length) }
    else if (e.key === 'ArrowUp' && results.length) { e.preventDefault(); setActive((active - 1 + results.length) % results.length) }
    else if (e.key === 'Enter' && results[active]) { e.preventDefault(); go(results[active]) }
    else if (e.key === 'Escape') { setQuery(''); input.current?.blur() }
  }

  return (
    <Popover.Root open={open}>
      <Popover.Anchor asChild>
        <div className="nav-search" role="search">
          <MagnifyingGlass aria-hidden="true" />
          <input
            ref={input} type="search" id="nav-search" aria-label="Tìm thủ tục, trang" placeholder="Tìm thủ tục, trang"
            role="combobox" aria-expanded={open} aria-controls="nav-search-list" aria-autocomplete="list"
            aria-activedescendant={open && results[active] ? `nav-search-${active}` : undefined}
            value={query} onChange={(e) => { setQuery(e.target.value); setActive(0) }}
            onFocus={() => { setFocused(true); load() }} onBlur={() => setFocused(false)} onKeyDown={onKeyDown}
          />
          <kbd aria-hidden="true">/</kbd>
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content className="nav-search-pop" align="start" sideOffset={6} onOpenAutoFocus={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
          {results.length ? (
            <ul id="nav-search-list" role="listbox" aria-label="Kết quả tìm">
              {results.map((r, i) => (
                <li key={r.href} id={`nav-search-${i}`} role="option" aria-selected={i === active} onClick={() => go(r)} onMouseEnter={() => setActive(i)}>
                  {r.code && <span className="nav-search-code">{r.code}</span>}<span>{r.label}</span>
                </li>
              ))}
            </ul>
          ) : <p className="nav-search-empty" role="status">Không thấy thủ tục hay trang nào khớp.</p>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
