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
'use client'
import { CheckCircle, Lock } from '@phosphor-icons/react'

/** The first thing asked: is this the kind of paper the model says it is? Nothing is added to the sheet before the answer is "Đúng". */
export function TypeQuestion({ name, answer, onAnswer }) {
  return (
    <div className="type-question" role="group" aria-labelledby="type-q">
      <p id="type-q">Đây là <b>{name}</b>, đúng không?</p>
      <div className="type-choices">
        <button type="button" className="btn" aria-pressed={answer === 'yes'} onClick={() => onAnswer('yes')}>Đúng</button>
        <button type="button" className="btn" aria-pressed={answer === 'no'} onClick={() => onAnswer('no')}>Không phải</button>
      </div>
    </div>
  )
}

/** The privacy line and the one primary action of the screen. */
export default function ConfirmBar({ ready, onConfirm, extra }) {
  return (
    <div className="confirm-bar">
      <p className="paper-note"><Lock aria-hidden="true" />Ảnh chỉ dùng trong phiên này, tự xoá khi bạn rời trang, không lưu vào hệ thống.</p>
      <div className="confirm-actions">
        <button type="button" className="btn btn-primary" disabled={!ready} onClick={onConfirm}><CheckCircle aria-hidden="true" />Xác nhận, thêm vào phiếu</button>
        {extra}
      </div>
    </div>
  )
}
