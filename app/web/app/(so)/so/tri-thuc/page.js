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
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { parseArticles } from '../../../../lib/mappedArticles.js'
import Knowledge from './Knowledge.js'
import Revision from './Revision.js'

// ?soan= opens the editor of a revision draft, ?dieu= naming the articles to set beside it; without ?soan= the list, filtered by ?status= and opened on ?ma= when given (the
// dashboard links to the flagged items). A new link starts the list afresh.
function TriThuc() {
  const params = useSearchParams()
  const draftId = params.get('soan')
  if (draftId) return <Revision key={draftId} id={draftId} articles={parseArticles(params.get('dieu'))} />
  const status = params.get('status')
  const ma = params.get('ma')
  return <Knowledge key={`${status}|${ma}`} status={status} itemId={ma} />
}

export default function TriThucPage() {
  return (
    <Suspense fallback={null}>
      <TriThuc />
    </Suspense>
  )
}
