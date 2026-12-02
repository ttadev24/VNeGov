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
const FIGURE = /\d[\d.,]*(?:\s?(?:đồng|ngày|giờ|tháng|năm|%))?/gu
const CLOSING_PUNCTUATION = /[.,]+$/

/** The figures of an answer (a number, with its unit when one follows), each once, in the order they stand. */
export function figuresOf(text) {
  if (typeof text !== 'string') return []
  // One form for the units however their accent marks were typed: composed or apart.
  const found = text.normalize('NFC').match(FIGURE) ?? []
  return [...new Set(found.map((figure) => figure.replace(CLOSING_PUNCTUATION, '')))]
}

/**
 * The figures of a draft for the answer slip, each with `ai` true when the AI draft holds it as it stands: a figure the officer
 * typed or changed is the officer's own (DESIGN.md section 5, Cluster pane).
 */
export function draftFigures(text, aiText) {
  const fromAi = new Set(figuresOf(aiText))
  return figuresOf(text).map((figure) => ({ figure, ai: fromAi.has(figure) }))
}
