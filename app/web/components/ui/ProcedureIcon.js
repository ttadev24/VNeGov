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
import { Baby, Copy, FileText, Heart, Stamp, UsersThree } from '@phosphor-icons/react'
import { procedureLook } from '../../lib/procedureLook.js'

const ICONS = { Baby, Copy, FileText, Heart, Stamp, UsersThree }

/** The tinted icon of a procedure (lib/procedureLook.js), as `<span data-tone>` around the Phosphor icon. */
export default function ProcedureIcon({ name, className }) {
  const { icon, tone } = procedureLook(name)
  const Icon = ICONS[icon]
  return <span className={className} data-tone={tone} aria-hidden="true"><Icon /></span>
}
