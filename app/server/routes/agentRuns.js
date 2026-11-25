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
import { HttpError } from '../forms.js'
import { staffAny } from '../roles.js'
import { getSkill, listAgents } from '../agent/registry.js'

export default async function agentRunRoutes(app) {
  app.get('/api/agents', { preHandler: staffAny }, async () => listAgents())

  app.get('/api/agents/skills/:name', { preHandler: staffAny }, async (req) => {
    const skill = getSkill(req.params.name)
    if (!skill) throw new HttpError(404, 'Không tìm thấy kỹ năng')
    return { name: skill.name, body: skill.body, sha256: skill.sha256 }
  })
}
