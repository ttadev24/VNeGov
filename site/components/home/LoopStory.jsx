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
'use client';
import {
  BracketsCurly,
  CheckCircle,
  FileCode,
  NotePencil,
  PaperPlaneTilt,
  PenNib,
  SealCheck,
  Stamp,
  Ticket,
} from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';

const RING = 1131;
const NODES = [
  { x: 165, y: 50, w: 190, title: 'Người dân hỏi', sub: 'HD-XXXX-XXXX' },
  { x: 345, y: 227, w: 170, title: 'Chuyên viên soạn', sub: '3 phép kiểm' },
  { x: 165, y: 404, w: 190, title: 'Lãnh đạo duyệt', sub: 'người duyệt khác người soạn' },
  { x: 5, y: 227, w: 170, title: 'Tri thức mở', sub: '/id/hoi-dap/KT-XXXX' },
];

function Art({ Icon, title, note, className, children }) {
  return (
    <div className={className ? `art ${className}` : 'art'}>
      <div className="hd">
        <Icon size={15} aria-hidden="true" />
        {title}
        <small>{note}</small>
      </div>
      {children}
    </div>
  );
}

function Beat({ index, current, Icon, kicker, title, children, art }) {
  return (
    <li className={current === index ? 'beat on' : 'beat'} data-b={index}>
      <span className="kk">
        <Icon size={13} aria-hidden="true" />
        {kicker}
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
      {art}
    </li>
  );
}

// quoteId: the article the example answer cites, as in home.json ask.quoteId.
export function LoopStory({ quoteId }) {
  // Without JavaScript, and under reduced motion, every beat shows its end state; "live" turns the scroll story on.
  const [live, setLive] = useState(false);
  const [current, setCurrent] = useState(null);
  const beatsRef = useRef(null);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setLive(true);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setCurrent(Number(entry.target.dataset.b));
      },
      { rootMargin: '-40% 0px -40% 0px' },
    );
    for (const beat of beatsRef.current.children) observer.observe(beat);
    return () => observer.disconnect();
  }, []);

  const offset = current === null ? (live ? RING : 0) : RING - (RING * (current + 1)) / NODES.length;

  return (
    <section id="vong">
      <div className="sh">
        <h2>
          Câu chưa có căn cứ thành <em>tri thức mở</em>.
        </h2>
      </div>
      <div className={live ? 'story live' : 'story'}>
        <div className="sticky">
          <svg viewBox="0 0 520 520" aria-hidden="true">
            <circle cx="260" cy="260" r="180" fill="none" stroke="#cdd3db" strokeWidth="2" strokeDasharray="3 7" />
            <circle
              className="prog"
              cx="260"
              cy="260"
              r="180"
              transform="rotate(-90 260 260)"
              strokeDasharray={RING}
              style={{ strokeDashoffset: offset }}
            />
            <circle className="dot" r="5" fill="#c81e1e">
              <animateMotion dur="7s" repeatCount="indefinite" path="M260 80 A180 180 0 1 1 259.9 80" />
            </circle>
            {NODES.map((node, index) => (
              <g key={node.title}>
                <rect
                  className={current === index ? 'ln on' : 'ln'}
                  x={node.x}
                  y={node.y}
                  width={node.w}
                  height="66"
                  rx="16"
                />
                <text className="lt" x={node.x + node.w / 2} y={node.y + 29} textAnchor="middle">
                  {node.title}
                </text>
                <text className="lt2" x={node.x + node.w / 2} y={node.y + 49} textAnchor="middle">
                  {node.sub}
                </text>
              </g>
            ))}
            <text className="lt ctr" x="260" y="256" textAnchor="middle">
              {current === null ? 'Vòng khép kín' : NODES[current].title}
            </text>
            <text className="lt2" x="260" y="278" textAnchor="middle">
              Flowable: vong-tra-loi
            </text>
          </svg>
        </div>
        <ol className="beats" ref={beatsRef}>
          <Beat
            index={0}
            current={current}
            Icon={PaperPlaneTilt}
            kicker="POST /public/questions"
            title="Trợ lý nhận là chưa có căn cứ."
            art={
              <Art Icon={Ticket} title="Theo dõi câu hỏi" note="/theo-doi">
                <div className="bd">
                  <div className="ticket">
                    <div className="qr" aria-hidden="true" />
                    <div>
                      <small>Mã theo dõi (ví dụ)</small>
                      <div className="code">HD-7K2D-QM4X</div>
                    </div>
                  </div>
                  <div className="state">
                    <span className="cur">Sở đã nhận câu hỏi</span>
                    <span>Chuyên viên đang soạn</span>
                    <span>Lãnh đạo đang duyệt</span>
                    <span>Đã có câu trả lời</span>
                  </div>
                </div>
              </Art>
            }
          >
            Người dân bấm «Hỏi cán bộ» và nhận mã theo dõi. Không cần tài khoản, không để lại số điện
            thoại.
          </Beat>
          <Beat
            index={1}
            current={current}
            Icon={PenNib}
            kicker="/so/hang-viec"
            title="Chuyên viên Sở soạn có nháp AI."
            art={
              <Art Icon={NotePencil} title="Bản thảo trả lời" note="nháp AI, chuyên viên sửa" className="draft">
                <div className="bd">
                  <div className="l w9" />
                  <div className="l w8" />
                  <div className="l w6" />
                  <div className="checks">
                    <span>
                      <CheckCircle size={14} aria-hidden="true" />
                      Căn cứ
                    </span>
                    <span>
                      <CheckCircle size={14} aria-hidden="true" />
                      Con số
                    </span>
                    <span>
                      <CheckCircle size={14} aria-hidden="true" />
                      Luật còn hiệu lực
                    </span>
                  </div>
                </div>
              </Art>
            }
          >
            Ba phép kiểm phải đạt trước khi trình. Cần thì hỏi lại người dân ngay trên trang theo dõi.
          </Beat>
          <Beat
            index={2}
            current={current}
            Icon={Stamp}
            kicker="/so/duyet"
            title="Bốn mắt, máy chủ và cơ sở dữ liệu cùng chặn."
            art={
              <Art Icon={SealCheck} title="Duyệt câu trả lời" note="api.ledger">
                <div className="bd stampwrap">
                  <svg className="stamp" viewBox="0 0 140 140" aria-hidden="true">
                    <circle cx="70" cy="70" r="62" fill="none" stroke="#c81e1e" strokeWidth="5" />
                    <circle cx="70" cy="70" r="52" fill="none" stroke="#c81e1e" strokeWidth="1.5" />
                    <text x="70" y="66" textAnchor="middle" className="stamp-word">
                      ĐÃ DUYỆT
                    </text>
                    <text x="70" y="88" textAnchor="middle" className="stamp-id">
                      KT-XXXX
                    </text>
                  </svg>
                  <div className="ledger">
                    <div>
                      soạn: <b>chuyen-vien-so</b>
                    </div>
                    <div>
                      duyệt: <b>lanh-dao-so</b>
                    </div>
                    <div>
                      người duyệt khác người soạn: <b>đạt</b>
                    </div>
                    <div className="new">+ 1 dòng sổ chỉ thêm</div>
                  </div>
                </div>
              </Art>
            }
          >
            Không ai tự soạn rồi tự duyệt. Mỗi lần duyệt ghi một dòng vào sổ chỉ thêm, Lãnh đạo Sở có
            nút Đối soát.
          </Beat>
          <Beat
            index={3}
            current={current}
            Icon={BracketsCurly}
            kicker="Accept: application/ld+json"
            title="Người sau hỏi được trả lời ngay."
            art={
              <Art Icon={FileCode} title="/id/hoi-dap/KT-XXXX" note="app/server/ld.js, ví dụ rút gọn">
                <pre className="jsonld">
                  {'{\n  '}
                  <span className="k">"@type"</span>: <span className="s">"Question"</span>
                  {',\n  '}
                  <span className="k">"@id"</span>: <span className="s">".../id/hoi-dap/KT-XXXX"</span>
                  {',\n  '}
                  <span className="k">"acceptedAnswer"</span>
                  {': {\n    '}
                  <span className="k">"@type"</span>: <span className="s">"Answer"</span>
                  {',\n    '}
                  <span className="k">"citation"</span>: [<span className="s">".../id/law/{quoteId}"</span>]
                  {'\n  },\n  '}
                  <span className="k">"x:approvedBy"</span>: <span className="s">"Lãnh đạo Sở Tư pháp"</span>
                  {'\n}'}
                </pre>
              </Art>
            }
          >
            Câu trả lời đã duyệt thành mục tri thức có URI riêng, đọc bằng HTML hoặc JSON-LD, và vào chỉ
            mục RAG.
          </Beat>
        </ol>
      </div>
    </section>
  );
}
