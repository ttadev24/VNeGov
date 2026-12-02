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

const NONE = new Map()
let loading = null

// One request per page session; a failure is logged and leaves the short names of citeLabel, and a later chip asks again.
function loadLabels() {
  loading ??= fetch('/public/laws')
    .then((res) => {
      if (!res.ok) throw new Error(`GET /public/laws answered ${res.status}`)
      return res.json()
    })
    .then((rows) => new Map(rows.map((r) => [r.slug, r.label])))
    .catch((err) => {
      console.error('Law names could not be loaded; citation chips use the short names', err)
      loading = null
      return NONE
    })
  return loading
}

/** The reader's name of each loaded law by slug ("luat-ho-tich-2014" -> "Luật Hộ tịch 2014"); empty until loaded or on failure. */
export function useLawLabels() {
  const [labels, setLabels] = useState(NONE)
  useEffect(() => {
    let live = true
    loadLabels().then((map) => { if (live) setLabels(map) })
    return () => { live = false }
  }, [])
  return labels
}
