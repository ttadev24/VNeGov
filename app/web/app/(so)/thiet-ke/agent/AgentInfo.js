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
import { useEffect, useState, useSyncExternalStore } from 'react'
import { api } from '../../../../lib/api.js'

export const ACCESS = { read: 'Chỉ đọc', suggest: 'Ghi đề xuất', draft: 'Ghi bản nháp' }

// One read of the assistant's declaration for each opening of the page, shared by everything that shows it.
const UNREAD = { agent: null, failed: false }
let known = UNREAD
let loading = null
const listeners = new Set()

function put(next) {
  known = next
  listeners.forEach((tell) => tell())
}

function subscribe(tell) {
  listeners.add(tell)
  return () => listeners.delete(tell)
}

function load() {
  if (known.agent || loading) return
  put(UNREAD)
  loading = api('/agents')
    .then((list) => {
      const agent = list.find((a) => a.name === 'dung-thu-tuc')
      if (!agent) throw new Error('GET /api/agents lists no dung-thu-tuc')
      put({ agent, failed: false })
    })
    .catch((err) => {
      console.error('The tools of the assistant could not be read', err)
      put({ agent: null, failed: true })
    })
    .finally(() => { loading = null })
}

/** The declaration of the assistant as { agent, failed, retry }: `agent` is null until it is read. */
export function useAgentInfo() {
  const state = useSyncExternalStore(subscribe, () => known, () => UNREAD)
  useEffect(load, [])
  return { ...state, retry: load }
}

/** One skill: its name and the start of its hash; pressing it reads its SKILL.md, shown as plain text. */
export function Skill({ name, sha256, description }) {
  const [open, setOpen] = useState(false)
  const [read, setRead] = useState(null) // { body } or { failed: true }; null while it is on its way

  function fetchBody() {
    setRead(null)
    api(`/agents/skills/${encodeURIComponent(name)}`).then(
      ({ body }) => setRead({ body }),
      (err) => {
        console.error(`The skill ${name} could not be read`, err)
        setRead({ failed: true })
      },
    )
  }

  const toggle = () => {
    if (!open && read?.body === undefined) fetchBody()
    setOpen(!open)
  }

  return (
    <div className="ag-skill">
      <button type="button" className="btn btn-ghost ag-skill-name" aria-expanded={open} onClick={toggle}>
        <span className="mono">{name}</span>
        {sha256 && <span className="ag-skill-sha mono" title={sha256}>{sha256.slice(0, 8)}</span>}
      </button>
      {description && <p>{description}</p>}
      {open && (read === null
        ? <span className="skeleton" aria-hidden="true" />
        : read.failed
          ? (
            <div className="error-block" role="alert">
              <p>Chưa đọc được kỹ năng này.</p>
              <button type="button" className="btn" onClick={fetchBody}>Thử lại</button>
            </div>
          )
          : <pre className="ag-skill-body">{read.body}</pre>)}
    </div>
  )
}

/** What the assistant is for, its tools with what each may write, and its skills. */
export default function AgentInfo({ agent }) {
  return (
    <>
      <p>{agent.mission}</p>
      <h3>Công cụ</h3>
      <ul className="ag-info-tools" aria-label="Công cụ">
        {agent.tools.map((tool) => (
          <li key={tool.name}>
            <span className="ag-info-title">{tool.title}</span>
            <span className="ag-info-name mono">{tool.name}</span>
            <span className="chip">{ACCESS[tool.access] ?? tool.access}</span>
            {tool.usesModel && <span className="chip">Dùng mô hình</span>}
          </li>
        ))}
      </ul>
      <h3>Kỹ năng</h3>
      <ul aria-label="Kỹ năng">
        {agent.skills.map((skill) => <li key={skill.name}><Skill {...skill} /></li>)}
      </ul>
    </>
  )
}
