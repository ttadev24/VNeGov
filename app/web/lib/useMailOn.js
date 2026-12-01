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
import { useEffect, useState } from 'react'
import { publicApi } from './api.js'

let asking = null

// One request per page session. A failure reads as mail off, which hides every word about e-mail, and a later box asks again.
function loadMailOn() {
  asking ??= publicApi('/assistant').then((a) => a?.mailOn === true, (err) => {
    console.error('Whether the server sends e-mail could not be read; the e-mail boxes stay hidden', err)
    asking = null
    return false
  })
  return asking
}

/**
 * Whether the server can send e-mail, before a question exists (GET /public/assistant mailOn); false until known or on failure.
 * asked false skips the request, for a box that never sends a question to the Sở.
 */
export function useMailOn(asked = true) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!asked) return undefined
    let live = true
    loadMailOn().then((value) => { if (live) setOn(value) })
    return () => { live = false }
  }, [asked])
  return on
}
