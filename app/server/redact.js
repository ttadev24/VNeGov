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
export const HIDDEN = '[đã ẩn]'
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu
// A run of digits with up to three spaces, dots, hyphens, underscores or brackets between them, as people write numbers:
// "0901 234 567", "090.123.4567", "(028) 3829 1234", "0901_234_567".
const DIGIT_RUN = /[+(]?\d(?:[ \t._()-]{0,3}\d)*/g
const PHONE_START = /^(?:\+84|\(?0)/
const AMOUNT = /^\d{1,3}(?:\.\d{3})+$/
const CURRENCY_NEXT = /^\s*(?:vnđ|vnd|đồng|đ)(?!\p{L})/iu

// 9 or more digits is an identity card or personal number, a phone number, or several numbers written side by side; all
// are hidden. Only a dotted amount followed by a currency word ("100.000.000 đồng") stays. Codes, article numbers and
// dates have fewer digits.
function hideNumber(run, offset, text) {
  if (run.replace(/\D/g, '').length < 9) return run
  const amount = AMOUNT.test(run) && !PHONE_START.test(run) && CURRENCY_NEXT.test(text.slice(offset + run.length))
  return amount ? run : HIDDEN
}

/** Hides e-mail addresses, identity numbers and phone numbers in text bound for a model outside this machine. */
export const redact = (text) => text.replace(EMAIL, HIDDEN).replace(DIGIT_RUN, hideNumber)
