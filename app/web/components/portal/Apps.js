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
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowSquareOut, Books, ChatCircleText, FilePlus, Graph, PenNib, ShieldCheck, UserCircle } from '@phosphor-icons/react'
import { kc, publicApi } from '../../lib/api.js'
import { appFigures } from '../../lib/portal.js'

const REPO = 'https://github.com/ttadev24/VNeGov'
const onIdle = (fn) => (globalThis.requestIdleCallback ? { idle: requestIdleCallback(fn) } : { timer: setTimeout(fn, 1) })
const cancelIdle = (h) => (h.idle ? cancelIdleCallback(h.idle) : clearTimeout(h.timer))

// One application inside a door: its name, what it is for, and a figure when its source was read (D39).
function Entry({ href, icon: Icon, name, sub, n, unit }) {
  return (
    <li>
      <Link href={href}>
        <Icon aria-hidden="true" />
        <span><b>{name}</b><small>{sub}</small></span>
        {n !== undefined && <span className="door-fig">{n} <small>{unit}</small></span>}
      </Link>
    </li>
  )
}

function Door({ id, icon: Icon, title, action, className = '', children }) {
  return (
    <article className={`card door ${className}`} aria-labelledby={id}>
      <div className="door-head">
        <span className="door-ico" aria-hidden="true"><Icon /></span>
        <h3 id={id}>{title}</h3>
        {action}
      </div>
      {children}
    </article>
  )
}

/** Every application of VNeGov, one door per role (S11), for everyone (D32). Figures come from public reads; one that failed is left out. */
export default function Apps({ services }) {
  const [evidence, setEvidence] = useState(null)

  useEffect(() => {
    // The 272 KB evidence file is read once the first screen is drawn (D39).
    const handle = onIdle(() => publicApi('/evidence').then(setEvidence, () => {}))
    return () => cancelIdle(handle)
  }, [])

  const fig = appFigures({ services, evidence })
  return (
    <section className="doors" aria-labelledby="h-doors">
      <h2 id="h-doors" className="section-title">Mỗi vai một cửa</h2>
      <div className="door-grid">
        <Door id="h-door-citizen" icon={UserCircle} title="Người dân" className="door-citizen"
          action={<Link className="btn btn-primary" href="/hoi-dap">Đặt câu hỏi</Link>}>
          <ul className="door-links">
            <Entry href="/hoi-dap" icon={ChatCircleText} name="Hỏi đáp thủ tục" sub="Hỏi bằng lời thường, câu trả lời dẫn tới điều luật." />
            <Entry href="/thu-tuc" icon={FilePlus} name="Thủ tục" sub="Giấy tờ, lệ phí và thời hạn của từng thủ tục." n={fig.procedures} unit="thủ tục" />
            <Entry href="/v" icon={ShieldCheck} name="Kiểm giấy ký số" sub="Kiểm chữ ký trên giấy do xã, phường cấp." />
          </ul>
        </Door>

        <Door id="h-door-so" icon={PenNib} title="Sở và Bộ"
          action={<Link className="btn" href="/thiet-ke">Mở Xưởng</Link>}>
          <p className="door-text">Soạn, thử chạy và xuất bản thủ tục trong Xưởng.</p>
        </Door>
      </div>

      <div className="door-open">
        <h3>Minh bạch và kỹ thuật</h3>
        <ul>
          <li><Link href="/nguon"><Books aria-hidden="true" />Nguồn dữ liệu{fig.sources !== undefined && <small>{fig.sources} văn bản đã kiểm sha256</small>}</Link></li>
          <li><Link href="/do-thi"><Graph aria-hidden="true" />Đồ thị liên kết</Link></li>
          <li><a href={REPO}>Mã nguồn<ArrowSquareOut aria-label="mở trang ngoài" /></a></li>
          <li><a href={`${REPO}/blob/main/docs/architecture.md`}>Kiến trúc và ADR<ArrowSquareOut aria-label="mở trang ngoài" /></a></li>
          <li><a href={kc.createAccountUrl()}>Tài khoản đăng nhập<ArrowSquareOut aria-label="mở trang ngoài" /></a></li>
        </ul>
      </div>
    </section>
  )
}
