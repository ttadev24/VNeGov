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
// The badges on the department rail: the officer's open work, and for the leader the answers and drafts waiting for approval.
export const REFRESH_EVENT = 'so:refresh'

const OWN_STATUSES = ['moi', 'lam-ro', 'dang-soan']

/** questions: GET /api/questions; approvals: GET /api/approvals, or null for someone who may not see it. -> { [href]: number } */
export function countsFrom(questions, approvals) {
  return {
    '/so/hang-viec': questions.filter((q) => OWN_STATUSES.includes(q.status)).length,
    ...(approvals ? { '/so/duyet': approvals.answers.length + approvals.drafts.length } : {}),
  }
}

/** A page that changed the queue calls this so the rail reads the numbers again without waiting for a focus. */
export const refreshSoCounts = () => window.dispatchEvent(new Event(REFRESH_EVENT))
