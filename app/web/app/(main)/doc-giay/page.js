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
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

const SERVICE_CODE = /^\d\.\d{6}$/

/**
 * Papers are read in Hỏi đáp now (DESIGN.md section 5, Papers in the chat). An old link or a printed QR code to /doc-giay opens
 * the chat with attaching on, for the same procedure and, after "Chụp", with the camera.
 */
export default function ReadPaperRedirect() {
  const router = useRouter()
  useEffect(() => {
    const from = new URLSearchParams(location.search)
    const to = new URLSearchParams({ 'dinh-kem': '1' })
    const code = from.get('thu-tuc')
    if (code && SERVICE_CODE.test(code)) to.set('thu-tuc', code)
    if (from.get('chup') === '1') to.set('chup', '1')
    router.replace(`/hoi-dap?${to}`)
  }, [router])
  return <p className="paper-status" role="status">Đang mở Hỏi đáp…</p>
}
