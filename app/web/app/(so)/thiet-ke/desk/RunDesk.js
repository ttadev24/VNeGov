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
import { useRef, useState } from 'react'
import { canRetry, fixSentences, stepTitle } from '../../../../lib/agentRun.js'
import { errorText } from '../../../../lib/agentIntake.js'
import { jobChain } from '../../../../lib/desk.js'
import AgentChat from '../agent/AgentChat.js'
import StepDetail from '../agent/StepDetail.js'
import { useAgentInfo } from '../agent/AgentInfo.js'
import Drawer from './Drawer.js'
import JobStrip from './JobStrip.js'
import Stage from './Stage.js'

/**
 * The stage of a run with the job strip under it and the two drawers on the right: the trace of one job and the chat. `agent`
 * is useAgentRun(); `files` the files dropped on the empty desk; `chat` the props of AgentChat besides `agent`.
 */
export default function RunDesk({ agent, files, code, role, chat }) {
  const info = useAgentInfo()
  const [drawer, setDrawer] = useState(null) // { kind: 'trace', id } | { kind: 'chat' } | null
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const root = useRef(null)
  const working = useRef(false)
  const { view } = agent
  const chain = jobChain(view, info.agent?.tools)
  const mine = role === 'cv' && agent.mine
  const run = drawer?.kind === 'trace' ? view.steps[drawer.id] : null
  const card = run && view.items.findLast((item) => item.kind === 'step' && item.step === run.id)
  const item = (id) => view.items.findLast((it) => it.kind === 'step' && it.step === id)

  async function press(work) {
    if (working.current) return
    working.current = true
    setBusy(true)
    setProblem('')
    try {
      await work()
      root.current?.focus({ preventScroll: true })
    } catch (err) {
      setProblem(errorText(err))
    } finally {
      working.current = false
      setBusy(false)
    }
  }

  const waiting = view.status === 'cho' ? (agent.mine ? 'Trợ lý đang chờ bạn' : `Trợ lý đang chờ ${agent.run?.created_by ?? 'người chạy'} trả lời`) : null
  const close = () => setDrawer(null)

  return (
    <div ref={root} className="run-desk" tabIndex={-1}>
      <Stage view={view} files={files} code={code} tools={info.agent?.tools} mine={mine} busy={busy} highlight={agent.highlight} news={agent.news} onAnswer={(choice) => press(() => agent.answer(choice))} />
      {problem && <p className="error-block" role="alert">{problem}</p>}
      <JobStrip
        chain={chain} running={view.status === 'chay'} waiting={waiting} busy={busy}
        say={view.items.findLast((it) => it.kind === 'say')?.text}
        retry={(id) => Boolean(item(id)) && canRetry(view, item(id), mine)}
        onOpen={(id) => setDrawer({ kind: 'trace', id })} onRetry={(id) => press(() => agent.retry(id))}
        onStop={mine && agent.live ? () => press(agent.cancel) : undefined}
        chat={role === 'cv'} onChat={() => setDrawer({ kind: 'chat' })}
      />
      <Drawer side="right" title={run ? `Dấu vết: ${stepTitle(run, info.agent?.tools)}` : 'Dấu vết'} open={Boolean(run)} onClose={close}>
        {run && <StepDetail step={run} agent={info.agent} said={run.id === 'tu_sua_cau_truc' ? fixSentences(view.items, card) : []} retry={canRetry(view, card, mine)} />}
      </Drawer>
      <Drawer side="right" title="Nhắn trợ lý" open={drawer?.kind === 'chat'} onClose={close}>
        <AgentChat {...chat} agent={agent} role={role} inline />
      </Drawer>
    </div>
  )
}
