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
import { ArrowSquareOut, Books, ChatCircleText, Code, FilePlus, FolderOpen, Graph, Package, PenNib, Scales, ShieldCheck, Tray, UserCircle, Warning } from '@phosphor-icons/react'
import Seal from '../ui/Seal.js'
import { api, kc, publicApi } from '../../lib/api.js'
import { appFigures, lawNote, workshopList } from '../../lib/portal.js'
import { BO_ROLE, SO_ROLE } from '../../lib/roles.js'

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
export default function Apps({ services, packages, day }) {
  const [evidence, setEvidence] = useState(null)
  const [note, setNote] = useState(null)
  const roles = kc.tokenParsed?.realm_access?.roles ?? []
  const designer = roles.includes(SO_ROLE) || roles.includes(BO_ROLE)

  useEffect(() => {
    // The 272 KB evidence file and the law updates are read once the first screen is drawn (D39, D40).
    const handle = onIdle(() => {
      publicApi('/evidence').then(setEvidence, () => {})
      if (designer) api('/law-updates').then((rows) => setNote(lawNote(rows, day)), () => {})
    })
    return () => cancelIdle(handle)
  }, [designer, day])

  const fig = appFigures({ services, packages, evidence })
  const recent = workshopList(packages, day)
  return (
    <section className="doors" aria-labelledby="h-doors">
      <h2 id="h-doors" className="section-title">Mỗi vai một cửa</h2>
      <div className="door-grid">
        <Door id="h-door-citizen" icon={UserCircle} title="Người dân" className="door-citizen"
          action={<Link className="btn btn-primary" href="/thu-tuc">Nộp hồ sơ</Link>}>
          <ul className="door-links">
            <Entry href="/hoi-dap" icon={ChatCircleText} name="Hỏi đáp thủ tục" sub="Hỏi bằng lời thường, câu trả lời dẫn tới điều luật." />
            <Entry href="/thu-tuc" icon={FilePlus} name="Thủ tục" sub="Giấy tờ, lệ phí, thời hạn và nộp hồ sơ." n={fig.procedures} unit="thủ tục" />
            <Entry href="/ho-so" icon={FolderOpen} name="Hồ sơ của tôi" sub="Theo dõi hồ sơ đã nộp. Dùng thử được với tài khoản khách." />
            <Entry href="/v" icon={ShieldCheck} name="Kiểm giấy ký số" sub="Kiểm chữ ký trên giấy do xã, phường cấp." />
          </ul>
        </Door>

        <Door id="h-door-ward" icon={Tray} title="Cán bộ xã, phường"
          action={<Link className="btn" href="/can-bo">Mở hàng đợi</Link>}>
          <p className="door-text">Xử lý hồ sơ của xã, phường theo hạn: một cửa tiếp nhận, công chức thẩm định, lãnh đạo ký.</p>
        </Door>

        <Door id="h-door-so" icon={PenNib} title="Sở và Bộ"
          action={<Link className="btn" href="/thiet-ke">Mở Xưởng</Link>}>
          {recent && recent.rows.length > 0 && (
            <ul className="door-recent" aria-label="Gói mới nhất">
              {recent.rows.map((p) => (
                <li key={p.code}>
                  <Seal size={36} />
                  <span><b>{p.name}</b><span className="door-code">{p.code}</span></span>
                  {p.version && <span className="ver-chip">bản {p.version}</span>}
                </li>
              ))}
            </ul>
          )}
          {recent?.empty && <p className="door-text">{recent.empty}</p>}
          <ul className="door-links">
            <Entry href="/kho" icon={Package} name="Kho thủ tục" sub="Gói đã ký, cài cho xã, phường." n={fig.packages} unit="gói đã ký" />
            <Entry href="/cap-nhat-luat" icon={Scales} name="Cập nhật luật" sub="Đối chiếu thủ tục khi luật thay đổi, ký lại gói." />
          </ul>
          {note && <p className="door-note"><Warning aria-hidden="true" />{note}</p>}
        </Door>
      </div>

      <div className="door-open">
        <h3>Minh bạch và kỹ thuật</h3>
        <ul>
          <li><Link href="/nguon"><Books aria-hidden="true" />Nguồn dữ liệu{fig.sources !== undefined && <small>{fig.sources} văn bản đã kiểm sha256</small>}</Link></li>
          <li><Link href="/do-thi"><Graph aria-hidden="true" />Đồ thị liên kết</Link></li>
          <li><a href="/packages/catalog.jsonld"><Code aria-hidden="true" />Danh mục gói đã ký</a></li>
          <li><a href={REPO}>Mã nguồn<ArrowSquareOut aria-label="mở trang ngoài" /></a></li>
          <li><a href={`${REPO}/blob/main/docs/architecture.md`}>Kiến trúc và ADR<ArrowSquareOut aria-label="mở trang ngoài" /></a></li>
          <li><a href={kc.createAccountUrl()}>Tài khoản đăng nhập<ArrowSquareOut aria-label="mở trang ngoài" /></a></li>
        </ul>
      </div>
    </section>
  )
}
