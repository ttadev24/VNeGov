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
import Link from 'next/link'
import { login } from '../../lib/api.js'

// Every page of the department says who it is for instead of hiding (D36). The sentence of the second case is checked by
// e2e/mcp.spec.mjs word for word.
export default function Gate({ gate, path }) {
  return (
    <section className="gate" aria-labelledby="h-gate">
      <h1 id="h-gate">{gate.kind === 'login' ? 'Cần đăng nhập' : 'Chưa có quyền mở trang này'}</h1>
      {gate.kind === 'login' ? (
        <>
          <p>Trang này dành cho {gate.who}. Đăng nhập để mở.</p>
          <button type="button" className="btn btn-primary" onClick={() => login(path)}>Đăng nhập</button>
        </>
      ) : (
        <>
          <p>Tài khoản của bạn không có vai {gate.who} nên không mở được trang này.</p>
          <p><Link href="/">Về trang chủ</Link></p>
        </>
      )}
    </section>
  )
}
