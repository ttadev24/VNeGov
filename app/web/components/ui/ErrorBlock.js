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
import { ArrowClockwise } from '@phosphor-icons/react'

/**
 * The error state of DESIGN.md section 6: what broke (the caller's words, never a raw code), that the data is still there, "Thử lại".
 * `children` holds detail that belongs to the same alert, such as the list of checks that failed.
 */
export default function ErrorBlock({ message, kept = 'Dữ liệu của bạn vẫn còn.', onRetry, children }) {
  return (
    <div className="error-block" role="alert">
      <p>{message}</p>
      {children}
      {kept && <p>{kept}</p>}
      <button type="button" className="btn" onClick={onRetry}><ArrowClockwise aria-hidden="true" />Thử lại</button>
    </div>
  )
}
