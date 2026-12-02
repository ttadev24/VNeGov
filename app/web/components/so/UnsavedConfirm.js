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
import { useEffect, useRef } from 'react'

/**
 * Asks before a click takes away text that is not saved, as the drafting screen asks before "Soạn lại". The safe answer holds the
 * focus, so a keyboard user lands on the question. onDiscard lets the text go and goes on; onKeep stays where the text is.
 */
export default function UnsavedConfirm({ onDiscard, onKeep }) {
  const keep = useRef(null)
  useEffect(() => { keep.current?.focus() }, [])
  return (
    <p className="so-actbar-confirm so-unsaved" role="status">
      Phần bạn đang gõ chưa được lưu và sẽ mất.
      <button type="button" className="btn btn-sm" onClick={onDiscard}>Bỏ phần đang gõ</button>
      <button ref={keep} type="button" className="btn btn-sm btn-ghost" onClick={onKeep}>Giữ để soạn tiếp</button>
    </p>
  )
}
