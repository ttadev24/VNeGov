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
import { useState } from 'react'

/** A label while an action runs and the message of the error it ended with; onError also sees the error itself. */
export function useBusy(onError) {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  async function run(label, fn) {
    setError('')
    setBusy(label)
    try {
      await fn()
    } catch (e) {
      setError(e.message)
      onError?.(e)
    } finally {
      setBusy('')
    }
  }
  return { busy, error, run }
}
