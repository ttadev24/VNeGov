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
import { useRouter } from 'next/navigation'
import { ArrowSquareOut, Books, ChatCircleText, Code, FilePlus, FolderOpen, Graph, Package, PenNib, Scales, ShieldCheck, Tray, Warning } from '@phosphor-icons/react'
import { api, kc, publicApi } from '../../lib/api.js'
import { MAX_QUESTION } from '../../lib/askParam.js'
import { appFigures, lawNote, newestPackages } from '../../lib/portal.js'
import { BO_ROLE, SO_ROLE } from '../../lib/roles.js'

const REPO = 'https://github.com/ttadev24/VNeGov'
const onIdle = (fn) => (globalThis.requestIdleCallback ? { idle: requestIdleCallback(fn) } : { timer: setTimeout(fn, 1) })
const cancelIdle = (h) => (h.idle ? cancelIdleCallback(h.idle) : clearTimeout(h.timer))

// One tile (DESIGN.md "App bento"): the whole tile is the link through its title; controls inside sit above that link.
function Tile({ href, icon: Icon, role, name, sub, className = '', children }) {
  return (
    <div className={`card app-tile ${className}`}>
      <div className="app-tile-top">
        <span className="app-tile-ico" aria-hidden="true"><Icon /></span>
        <span className="role-chip">{role}</span>
      </div>
      <h3><Link className="app-tile-name" href={href}>{name}</Link></h3>
      {sub && <p className="app-tile-sub">{sub}</p>}
      {children}
    </div>
  )
}

const Figure = ({ n, unit }) => (n === undefined ? null : <p className="app-tile-fig"><b>{n}</b>{unit}</p>)

function AskBox() {
  const router = useRouter()
  const [question, setQuestion] = useState('')
  const send = (e) => {
    e.preventDefault()
    const text = question.trim()
    if (text) router.push(`/hoi-dap?hoi=${encodeURIComponent(text)}`)
  }
  return (
    <form className="app-ask" onSubmit={send}>
      <label htmlFor="portal-ask">Câu hỏi của bạn</label>
      <div className="app-ask-row">
        <input id="portal-ask" value={question} maxLength={MAX_QUESTION} autoComplete="off" onChange={(e) => setQuestion(e.target.value)} />
        <button type="submit" className="btn btn-primary">Hỏi</button>
      </div>
    </form>
  )
}

/** Every application of VNeGov, for everyone (D32, D33). Figures come from public reads; one that failed is left out. */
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
  const recent = packages ? newestPackages(packages, day, 3) : null
  return (
    <section className="apps" aria-labelledby="h-apps">
      <h2 id="h-apps" className="section-title">Ứng dụng của VNeGov</h2>

      <div className="app-row">
        <h3 className="app-row-label">Người dân</h3>
        <div className="app-grid">
          <Tile className="span-2 app-tile-ask" href="/hoi-dap" icon={ChatCircleText} role="Công khai" name="Hỏi đáp thủ tục" sub="Hỏi bằng lời thường, câu trả lời dẫn tới điều luật.">
            <AskBox />
          </Tile>
          <Tile href="/thu-tuc" icon={FilePlus} role="Công khai" name="Thủ tục" sub="Giấy tờ, lệ phí, thời hạn và nộp hồ sơ.">
            <Figure n={fig.procedures} unit="thủ tục" />
          </Tile>
          <Tile href="/ho-so" icon={FolderOpen} role="Đăng nhập" name="Hồ sơ của tôi" sub="Theo dõi hồ sơ đã nộp. Dùng thử được với tài khoản khách." />
        </div>
      </div>

      <div className="app-row">
        <h3 className="app-row-label">Cán bộ xã, Sở và Bộ</h3>
        <div className="app-grid">
          <Tile className="span-2 rows-2" href="/thiet-ke" icon={PenNib} role="Sở" name="Xưởng thủ tục" sub="Soạn thủ tục, ký số và xuất bản thành gói.">
            {recent && recent.length > 0 && (
              <ul className="app-recent">
                {recent.map((p) => <li key={p.code}><span className="mono">{p.code}</span><span>{p.name}</span>{p.version && <span className="ver-chip">bản {p.version}</span>}</li>)}
              </ul>
            )}
            {recent && recent.length === 0 && <p className="app-tile-sub">Chưa có gói nào trong danh mục. Mở Xưởng để xuất bản gói đầu tiên.</p>}
          </Tile>
          <Tile href="/can-bo" icon={Tray} role="Cán bộ xã" name="Hàng đợi hồ sơ" sub="Xử lý hồ sơ của xã, phường theo hạn." />
          <Tile href="/kho" icon={Package} role="Sở, Bộ" name="Kho thủ tục" sub="Gói đã ký, cài cho xã, phường.">
            <Figure n={fig.packages} unit="gói đã ký" />
          </Tile>
          <Tile className="span-2" href="/cap-nhat-luat" icon={Scales} role="Sở, Bộ" name="Cập nhật luật" sub="Đối chiếu thủ tục khi luật thay đổi, ký lại gói.">
            {note && <p className="app-tile-note"><Warning aria-hidden="true" />{note}</p>}
          </Tile>
        </div>
      </div>

      <div className="app-row">
        <h3 className="app-row-label">Minh bạch và kỹ thuật</h3>
        <div className="app-grid">
          <Tile href="/v" icon={ShieldCheck} role="Công khai" name="Kiểm giấy ký số" sub="Kiểm chữ ký trên giấy do xã, phường cấp." />
          <Tile href="/nguon" icon={Books} role="Công khai" name="Nguồn dữ liệu" sub="Văn bản gốc của mọi số liệu.">
            <Figure n={fig.sources} unit="văn bản nguồn đã kiểm sha256" />
          </Tile>
          <Tile href="/do-thi" icon={Graph} role="Công khai" name="Đồ thị liên kết" sub="Phường, thủ tục và điều luật nối với nhau, tải được dạng JSON-LD." />
          <div className="card app-tile app-links">
            <div className="app-tile-top">
              <span className="app-tile-ico" aria-hidden="true"><Code /></span>
              <span className="role-chip">Kỹ thuật</span>
            </div>
            <h3>Cho nhà phát triển</h3>
            <ul>
              <li><a href="/packages/catalog.jsonld">Danh mục gói đã ký</a></li>
              <li><a href={REPO}>Mã nguồn <ArrowSquareOut aria-label="mở trang ngoài" /></a></li>
              <li><a href={`${REPO}/blob/main/docs/architecture.md`}>Kiến trúc và ADR <ArrowSquareOut aria-label="mở trang ngoài" /></a></li>
              <li><a href={kc.createAccountUrl()}>Tài khoản đăng nhập <ArrowSquareOut aria-label="mở trang ngoài" /></a></li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
