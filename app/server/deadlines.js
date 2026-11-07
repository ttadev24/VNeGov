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
import { addWorkingHours, workingHoursBetween, remainingWorkingHours } from './workHours.js'
import { defaultFlow } from './layers.js'

/** The steps and the optional verification branch of a service's JSON-LD; a service without its own flow gets the default spine. */
export const flowOf = (jsonld) => ({
  buoc: jsonld['x:flow'] ?? defaultFlow(jsonld.processingTime),
  xacMinh: jsonld['x:xacMinh'] ?? null,
})

/** The legal deadline of a case: the working hours of all its steps from the moment it is filed. */
export const initialDeadline = (flow, submittedAt, cal) =>
  addWorkingHours(submittedAt, flow.reduce((sum, step) => sum + step.so_gio, 0), cal)

/** A step is due `hours` after it opens but never later than the case; a 0-hour step (hand-over) is due with the case. */
export const stepDue = ({ createdAt, hours, deadlineAt }, cal) =>
  hours === 0 ? deadlineAt : new Date(Math.min(addWorkingHours(createdAt, hours, cal), deadlineAt))

/** What a clock shows: 'sap-het' within the last working hour, 'qua-han' once overdue. */
export function clockOf({ now, due }, cal) {
  const remainingHours = remainingWorkingHours(now, due, cal)
  return { due: due.toISOString(), remainingHours, state: remainingHours < 0 ? 'qua-han' : remainingHours <= 1 ? 'sap-het' : 'ok' }
}

/** Time the citizen spent supplementing does not count against the office, so the deadline moves by the working hours waited. */
export const shiftedDeadline = (deadlineAt, waitedFrom, now, cal) =>
  addWorkingHours(deadlineAt, workingHoursBetween(waitedFrom, now, cal), cal)

/** The verification branch adds its own hours on top of the deadline. */
export const addBranchHours = (deadlineAt, hours, cal) => addWorkingHours(deadlineAt, hours, cal)
