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
import { bindStepHistory } from './stepHistory.js'

/** { push, back } for a flow; onBack may change on every render, the latest one always runs. */
export function useStepHistory(onBack) {
  const latest = useRef(onBack)
  latest.current = onBack
  const [bound, setBound] = useState(null)
  useEffect(() => {
    const h = bindStepHistory(window, () => latest.current())
    setBound(h)
    return h.unbind
  }, [])
  return { push: () => bound?.push(), back: () => bound?.back() }
}
