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
import Verification from './Verification.js'

export const metadata = { title: 'Kiểm tra giấy xác nhận · VNeGov', robots: { index: false } }

export default function VerifyPage() {
  return (
    <main id="app" className="verify">
      <div className="verify-card">
        <div className="seal">
          <span className="seal-mark" aria-hidden="true">★</span>
          <div>
            <p className="kicker">Kiểm tra tính xác thực</p>
            <h1>Giấy xác nhận của Ủy ban nhân dân phường/xã</h1>
          </div>
        </div>
        <Verification />
        <noscript><p className="error">Trang này cần bật JavaScript để kiểm tra giấy.</p></noscript>
      </div>
      <p className="verify-foot">Trang tra cứu công khai, không cần đăng nhập. Thông tin đối chiếu với sổ ghi giấy tờ của phường/xã và chữ ký số theo gốc tin cậy mô phỏng của hệ thống.</p>
    </main>
  )
}
