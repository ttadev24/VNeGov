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
import '../../../screens/so.css'
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Knowledge from './Knowledge.js'
import Revision from './Revision.js'

// ?soan= opens the editor of a revision draft; without it the list.
function TriThuc() {
  const draftId = useSearchParams().get('soan')
  return draftId ? <Revision key={draftId} id={draftId} /> : <Knowledge />
}

export default function TriThucPage() {
  return (
    <Suspense fallback={null}>
      <TriThuc />
    </Suspense>
  )
}
