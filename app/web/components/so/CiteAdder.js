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
import { useEffect, useId, useState } from 'react'
import { Plus } from '@phosphor-icons/react'
import { publicApi } from '../../lib/api.js'
import { articleCitation, serviceCitation } from '../../lib/draftCitations.js'
import { ArticlePicker } from './RuleEditor.js'

/**
 * "Thêm căn cứ": the specialist cites an article of the law store or a published procedure that the AI draft did not find. The
 * question the assistant had no basis for usually reaches the Sở with no source at all, and the checks refuse a draft without one.
 * `onAdd({ id, label })` gets the source; the server checks the id on save and answers 400 for one it does not know.
 */
export default function CiteAdder({ onAdd }) {
  const uid = useId()
  const [labels, setLabels] = useState(() => new Map())
  const [services, setServices] = useState(null) // null while loading, then the published procedures
  const [servicesError, setServicesError] = useState('')
  const [code, setCode] = useState('')
  const remember = (list) => setLabels((cur) => new Map([...cur, ...list.map((a) => [a.id, `${a.law}, ${a.article}. ${a.title}`])]))

  useEffect(() => {
    publicApi('/services').then(setServices, (e) => { if (!e.superseded) setServicesError(e.message) })
  }, [])

  const addService = () => {
    const service = services.find((s) => s.code === code)
    if (!service) return
    onAdd(serviceCitation(service))
    setCode('')
  }

  return (
    <div className="so-cite-add" role="group" aria-labelledby={`${uid}-h`}>
      <p className="so-label" id={`${uid}-h`}>Thêm căn cứ</p>
      <ArticlePicker idPrefix={`${uid}-a`} picked={null} labels={labels} remember={remember} onPick={(id) => onAdd(articleCitation(id, labels.get(id) ?? id))} />
      <div className="so-field">
        <label htmlFor={`${uid}-s`}>Hoặc trích một thủ tục đang công bố</label>
        <div className="rule-search">
          <select id={`${uid}-s`} value={code} disabled={!services} onChange={(e) => setCode(e.target.value)}>
            <option value="">{services ? 'Chọn thủ tục' : 'Đang tải danh sách thủ tục…'}</option>
            {(services ?? []).map((s) => <option key={s.code} value={s.code}>{s.code}: {s.name}</option>)}
          </select>
          <button type="button" className="btn" disabled={!code} onClick={addService}><Plus aria-hidden="true" />Thêm thủ tục</button>
        </div>
        {servicesError && <p className="error" role="alert">Chưa tải được danh sách thủ tục: {servicesError}. Vẫn tìm điều luật được ở trên.</p>}
      </div>
    </div>
  )
}
