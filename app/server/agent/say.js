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
import { getSkill } from './registry.js'

const PLACE = /\{([a-z_]+)\}/g

function fill(skill, key, vars) {
  const templates = getSkill(skill).templates
  if (!Object.hasOwn(templates, key)) throw new Error(`Kỹ năng «${skill}» không có câu mẫu «${key}»`)
  // A gap left open would show the officer a raw «{so_o}», so a missing value is a bug to catch in the tests.
  return templates[key].replace(PLACE, (_, name) => {
    if (!Object.hasOwn(vars, name)) throw new Error(`Câu mẫu «${key}» thiếu giá trị «${name}»`)
    return String(vars[name])
  })
}

/** The sentence the assistant says in the chat: a template of «noi-cho-nguoi-lon-tuoi» with its gaps filled. */
export const say = (key, vars = {}) => fill('noi-cho-nguoi-lon-tuoi', key, vars)

/** The sentence that explains one auto-fix, from the templates of «tu-sua-cau-truc» by rule. */
export const sayFix = (rule, vars = {}) => fill('tu-sua-cau-truc', rule, vars)
