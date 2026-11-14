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
const HIDDEN = '[đã ẩn]'
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu
// A run of digits with single spaces, dots or hyphens between them, as people write numbers: "0901 234 567", "090.123.4567".
const DIGIT_RUN = /\+?\d(?:[ .-]?\d)*/g
const PHONE_START = /^(?:\+84|0)/

// 9 to 12 digits is an identity card or personal number, or a phone number; a dotted run that does not start like a phone
// number is an amount ("100.000.000 đồng") and stays, as do codes, article numbers and dates, which have fewer digits.
function hideNumber(run) {
  const digits = run.replace(/\D/g, '').length
  if (digits < 9 || digits > 12) return run
  return PHONE_START.test(run) || !run.includes('.') ? HIDDEN : run
}

/** Hides e-mail addresses, identity numbers and phone numbers in text bound for a model outside this machine. */
export const redact = (text) => text.replace(EMAIL, HIDDEN).replace(DIGIT_RUN, hideNumber)
