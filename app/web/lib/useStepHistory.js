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
import { useEffect, useRef } from 'react'
import { bindStepHistory } from './stepHistory.js'

/**
 * The browser's Back button for a flow: `depth` is how many screens deep the flow is (0 at its first), onBack steps it back one
 * screen. Returns { back } for the screen's own "Quay lại", and { keep } to put back the entry a Back press took when onBack chose
 * to stay on the screen. onBack may change on every render; the latest one always runs.
 */
export function useStepHistory(onBack, depth) {
  const latest = useRef(onBack)
  latest.current = onBack
  const deep = useRef(depth)
  deep.current = depth
  const bound = useRef(null)
  useEffect(() => {
    bound.current = bindStepHistory(window, () => latest.current())
    return () => bound.current.unbind()
  }, [])
  useEffect(() => { bound.current?.sync(depth) }, [depth]) // runs after the binding above, in the same commit
  return { back: () => bound.current?.back(), keep: () => bound.current?.sync(deep.current) }
}
