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
  AppWindow,
  ArrowsSplit,
  BracketsCurly,
  Browsers,
  Cpu,
  Database,
  FlowArrow,
  Graph,
  HardDrives,
  Key,
  Lightning,
  PlugsConnected,
  Scan,
  Stack,
  Vault,
  Waveform,
} from '@phosphor-icons/react';
import { siFastify, siKeycloak, siModelcontextprotocol, siNextdotjs, siOllama, siOpenbao, siPostgresql } from 'simple-icons';
import { useEffect, useRef, useState } from 'react';
import { BrandMark } from './BrandMark';

// adr: the ADR that chose the part, checked against home.json; tag: shown instead of the ADR number.
// ref: the tiles the token wires run between; logo: the simple-icons logo, drawn instead of the Phosphor icon.
const TIER2 = [
  { ref: 'web', icon: AppWindow, adr: '0012', name: 'Web', note: 'Người dân và Sở, xuất trang tĩnh', logo: siNextdotjs },
  { ref: 'bff', icon: Lightning, tag: 'Fastify', name: 'BFF :8000', note: 'Trợ lý, Xưởng, kiểm trích dẫn', hot: true, logo: siFastify },
  { icon: Cpu, adr: '0006', name: 'Ollama', note: 'qwen3:4b-instruct, bge-m3', logo: siOllama },
  { icon: Scan, adr: '0023', name: 'OCR', note: 'Tesseract, khung toạ độ' },
  { icon: Waveform, adr: '0016', name: 'Giọng nói', note: 'ASR, TTS chạy tại chỗ' },
  { icon: PlugsConnected, adr: '0021', name: 'MCP', note: 'Cắm rút, theo mức', logo: siModelcontextprotocol },
];
const GATEWAY = {
  ref: 'gw',
  icon: ArrowsSplit,
  adr: '0002',
  name: 'Apache APISIX :9080',
  note: 'Cổng zero-trust: kiểm access token Keycloak cho /data và /workflow',
};
const TIER1 = [
  { ref: 'kc', icon: Key, adr: '0001', name: 'Keycloak', note: 'SSO, vai Sở', logo: siKeycloak },
  { ref: 'pr', icon: BracketsCurly, adr: '0003', name: 'PostgREST', note: 'API tự sinh, RLS' },
  { ref: 'pg', icon: Database, adr: '0007', name: 'PostgreSQL', note: 'pgvector, sổ chỉ thêm', hot: true, logo: siPostgresql },
  { ref: 'fl', icon: FlowArrow, adr: '0005', name: 'Flowable', note: 'BPMN vòng trả lời' },
  { icon: HardDrives, adr: '0004', name: 'SeaweedFS', note: 'S3, văn bản gốc' },
  { icon: Vault, adr: '0014', name: 'OpenBao', note: 'Két bí mật', logo: siOpenbao },
  { icon: Graph, adr: '0008', name: 'JSON-LD', note: 'URI /id/...' },
];
const TOKEN_PATH =
  'Đường đi của token: Web gọi BFF; BFF mang token người dùng qua cổng APISIX tới PostgREST rồi PostgreSQL; ' +
  'BFF mang token dịch vụ vnegov-bff qua cổng tới Flowable; cổng kiểm token bằng khoá công khai của Keycloak.';

// The one place a tile's mark is drawn: the project's logo when simple-icons has one, else a Phosphor icon on a dark chip.
function TileIcon({ icon: Icon, logo, name }) {
  return (
    <span className="lg" aria-hidden="true">
      {logo ? (
        <BrandMark icon={logo} label={name} size={22} />
      ) : (
        <span className="g">
          <Icon size={15} />
        </span>
      )}
    </span>
  );
}

function adrTitle(adrs, num) {
  const adr = adrs.find((a) => a.num === num);
  if (!adr) throw new Error(`home.json: ADR ${num} on the architecture diagram is missing from adrs`);
  return adr.title;
}

function followPointer(e) {
  const box = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - box.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - box.top}px`);
}

function Tile({ tile, adrs, label, refs, className }) {
  const classes = ['tile', tile.ref && `t-${tile.ref}`, tile.hot && 'hot', className].filter(Boolean).join(' ');
  const mark = tile.tag ?? label(tile.adr);
  return (
    <li
      className={classes}
      ref={
        tile.ref
          ? (el) => {
              refs.current[tile.ref] = el;
            }
          : undefined
      }
      title={tile.adr ? `ADR ${tile.adr}: ${adrTitle(adrs, tile.adr)}` : undefined}
      onPointerMove={followPointer}
    >
      <TileIcon icon={tile.icon} logo={tile.logo} name={tile.logo?.title} />
      <div>
        <b>{tile.name}</b>
        <span>{tile.note}</span>
      </div>
      <em>{mark}</em>
    </li>
  );
}

const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

// Wires in the arch box's own coordinates. When a tier wraps, the wires down from Tầng 2 leave from the
// bottom of the tier, and a wire whose tiles no longer sit side by side is left out.
function route(arch, refs) {
  const base = arch.getBoundingClientRect();
  const box = (id) => {
    const r = refs[id].getBoundingClientRect();
    const l = r.left - base.left;
    const t = r.top - base.top;
    return { l, t, r: l + r.width, b: t + r.height, cx: l + r.width / 2, cy: t + r.height / 2 };
  };
  const [T2, W, B, G, K, P, Q, F] = ['tier2', 'web', 'bff', 'gw', 'kc', 'pr', 'pg', 'fl'].map(box);
  const line = (kind, from, to, dur) => ({ kind, d: `M${from[0]} ${from[1]} L ${to[0]} ${to[1]}`, dot: mid(from, to), dur });
  const sameRow = (a, b) => Math.abs(a.t - b.t) < 1;
  const c1 = [W.cx, W.b + 34];
  const c2 = [B.cx - 30, B.b + 34];
  const routes = [
    {
      kind: 'u',
      d: `M${W.cx} ${W.b} C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${B.cx - 30} ${B.b}`,
      // The point at t = 0.5 of the cubic curve.
      dot: [(W.cx + 3 * c1[0] + 3 * c2[0] + B.cx - 30) / 8, (W.b + 3 * c1[1] + 3 * c2[1] + B.b) / 8],
      dur: 2.2,
      show: sameRow(W, B) && Math.abs(W.b - T2.b) < 1,
    },
    { ...line('u', [B.cx, T2.b], [B.cx, G.t], 1.2), show: true },
    { ...line('u', [P.cx, G.b], [P.cx, P.t], 1.2), show: true },
    { ...line('u', [P.r, P.cy], [Q.l, Q.cy], 1), show: sameRow(P, Q) },
    { ...line('s', [B.cx + 24, T2.b], [B.cx + 24, G.t], 1.2), show: true },
    { ...line('s', [F.cx, G.b], [F.cx, F.t], 1.2), show: sameRow(K, F) },
    { ...line('s', [K.cx, G.b], [K.cx, K.t], 1.2), show: true },
  ];
  return routes.filter((r) => r.show);
}

// adrs: home.json adrs, to check each tile's ADR number and give its title.
export function ArchDiagram({ adrs }) {
  const archRef = useRef(null);
  const refs = useRef({});
  const [wires, setWires] = useState({ routes: [], still: false });

  useEffect(() => {
    const draw = () => setWires({ routes: route(archRef.current, refs.current), still: matchMedia('(prefers-reduced-motion: reduce)').matches });
    const observer = new ResizeObserver(draw);
    observer.observe(archRef.current);
    return () => observer.disconnect();
  }, []);

  const tier2Label = (num) => `ADR ${num}`;
  const tier1Label = (num) => num;

  return (
    <section id="kien-truc">
      <div className="sh">
        <h2>
          Hai tầng, toàn công nghệ <em>nguồn mở</em>.
        </h2>
        <p>
          Tầng 1 không biết gì về phường hay thủ tục. Mọi nghiệp vụ nằm trong ứng dụng Tầng 2.{' '}
          <span className="hover-hint">Rê chuột lên từng khối.</span>
        </p>
      </div>
      <div className="archband">
        <div className="arch" ref={archRef}>
          <svg className="wires" aria-hidden="true">
            {wires.routes.map((wire, i) => (
              <g key={wire.d}>
                <path d={wire.d} className={wire.kind === 'u' ? 'u' : undefined} />
                {wires.still ? (
                  <circle r="4" className={wire.kind} cx={wire.dot[0]} cy={wire.dot[1]} />
                ) : (
                  <circle r="4" className={wire.kind}>
                    <animateMotion dur={`${wire.dur * 1.6}s`} repeatCount="indefinite" begin={`${i * 0.35}s`} path={wire.d} />
                  </circle>
                )}
              </g>
            ))}
          </svg>
          <div className="tier">
            <p className="lbl" id="tier-2">
              <Browsers size={14} aria-hidden="true" />
              Tầng 2: Trợ lý chuẩn bị hồ sơ
            </p>
            <ul
              className="row6"
              aria-labelledby="tier-2"
              ref={(el) => {
                refs.current.tier2 = el;
              }}
            >
              {TIER2.map((tile) => (
                <Tile key={tile.name} tile={tile} adrs={adrs} label={tier2Label} refs={refs} />
              ))}
            </ul>
          </div>
          <div className="gap" />
          <div className="tier">
            <ul className="row7" aria-label="Cổng API">
              <Tile tile={GATEWAY} adrs={adrs} label={tier2Label} refs={refs} className="gw" />
            </ul>
          </div>
          <div className="gap" />
          <div className="tier t1">
            <p className="lbl" id="tier-1">
              <Stack size={14} aria-hidden="true" />
              Tầng 1: Nền tảng dịch vụ lõi, headless
            </p>
            <ul className="row7" aria-labelledby="tier-1">
              {TIER1.map((tile) => (
                <Tile key={tile.name} tile={tile} adrs={adrs} label={tier1Label} refs={refs} />
              ))}
            </ul>
          </div>
          <div className="flows" aria-hidden="true">
            <span>
              <i className="u" />
              Token người dùng tới /data
            </span>
            <span>
              <i className="s" />
              Token dịch vụ vnegov-bff tới /workflow
            </span>
          </div>
          <p className="sr-only">{TOKEN_PATH}</p>
        </div>
      </div>
    </section>
  );
}
