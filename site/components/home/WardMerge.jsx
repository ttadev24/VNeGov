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
import { MagnifyingGlass } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { normalizeVi } from './normalizeVi';

// Grid geometry in viewBox units. Before: one block of small cells per old province, columns per province index.
const CELL = 14;
const CELL_GAP = 3;
const PROVINCE_COLS = [19, 7, 6];
const BLOCK_GAP = 34;
const CELLS_TOP = 34;
// After: one tile per new unit, 21 to a row.
const TILE = 30;
const TILE_GAP = 5;
const TILE_COLS = 21;
const COUNT_MS = 1400;
const MERGE_DELAY_MS = 900;
const SUGGESTIONS = 6;
const SPLIT_NOTE = 'Trợ lý không đoán. Nó hỏi lại để bạn tự chọn phường mới đúng với địa chỉ nhà.';

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function layout(olds, news, provinces) {
  if (provinces.length !== PROVINCE_COLS.length) {
    throw new Error(`home.json: expected ${PROVINCE_COLS.length} old provinces, got ${provinces.length}`);
  }
  const byProvince = provinces.map(() => []);
  olds.forEach((old, i) => byProvince[old[2]].push(i));
  const cellPos = [];
  const labels = [];
  let x0 = 0;
  byProvince.forEach((members, p) => {
    const cols = PROVINCE_COLS[p];
    members.forEach((oi, k) => {
      cellPos[oi] = [x0 + (k % cols) * (CELL + CELL_GAP), CELLS_TOP + Math.floor(k / cols) * (CELL + CELL_GAP)];
    });
    labels.push({ x: x0, text: `${provinces[p]}  ${members.length}` });
    x0 += cols * (CELL + CELL_GAP) + BLOCK_GAP;
  });

  // New units are ordered by the province of their first old ward, the largest mergers first.
  const members = news.map(() => []);
  const firstProvince = news.map(() => Infinity);
  olds.forEach((old, i) =>
    old[3].forEach((t) => {
      members[t].push(i);
      firstProvince[t] = Math.min(firstProvince[t], old[2]);
    }),
  );
  const order = news.map((_, i) => i).sort((a, b) => firstProvince[a] - firstProvince[b] || members[b].length - members[a].length);
  const tilePos = [];
  order.forEach((ni, k) => {
    tilePos[ni] = [(k % TILE_COLS) * (TILE + TILE_GAP), 10 + Math.floor(k / TILE_COLS) * (TILE + TILE_GAP)];
  });

  const cells = olds.map((old, i) => {
    const [x, y] = cellPos[i];
    const [tx, ty] = tilePos[old[3][0]];
    // A fixed spread instead of Math.random, so the server and the browser render the same delays.
    return { x, y, dx: tx + TILE / 2 - CELL / 2 - x, dy: ty + TILE / 2 - CELL / 2 - y, delay: ((i * 37) % 50) / 100 };
  });
  const tiles = news.map((_, ni) => {
    const n = members[ni].length;
    return { x: tilePos[ni][0], y: tilePos[ni][1], members: members[ni], alpha: (0.06 + (Math.min(n, 7) / 7) * 0.62).toFixed(2) };
  });
  return { cells, tiles, labels };
}

const place = (old) => [old[0], old[1]].filter(Boolean).join(', ');

// olds, news, provinces, counts: home.json wards. presets: [{ index, label }] into olds. note: the Côn Đảo sentence.
export function WardMerge({ olds, news, provinces, counts, presets, note }) {
  const { cells, tiles, labels } = useMemo(() => layout(olds, news, provinces), [olds, news, provinces]);
  const index = useMemo(() => olds.map((old) => [normalizeVi(old[0]), normalizeVi(`${old[0]} ${old[1]}`)]), [olds]);

  // The HTML ships the merged state; after mount the grid steps back and merges when it comes into view.
  const [after, setAfter] = useState(true);
  // Transitions stay off until the first merge, so stepping back on mount is not animated.
  const [live, setLive] = useState(false);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState(null);
  const vizRef = useRef(null);
  const numRef = useRef(null);
  const inputRef = useRef(null);
  const tipRef = useRef(null);
  const countUp = useRef(false);

  function merge(nextAfter) {
    countUp.current = !reducedMotion();
    setLive(true);
    setAfter(nextAfter);
  }

  useEffect(() => {
    if (reducedMotion()) return;
    setAfter(false);
    let timer;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        timer = setTimeout(() => merge(true), MERGE_DELAY_MS);
      },
      { threshold: 0.55 },
    );
    observer.observe(vizRef.current);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const el = numRef.current;
    const target = after ? counts.new : counts.old;
    const from = Number(el.textContent);
    if (!countUp.current || from === target) {
      el.textContent = target;
      return;
    }
    const start = performance.now();
    let frame;
    const step = (now) => {
      const p = Math.min(1, (now - start) / COUNT_MS);
      el.textContent = Math.round(from + (target - from) * (1 - (1 - p) ** 3));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [after, counts]);

  // "/" jumps to the lookup while it is on screen and the reader is not typing elsewhere.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      const box = inputRef.current.getBoundingClientRect();
      if (box.top > 0 && box.bottom < innerHeight) {
        e.preventDefault();
        inputRef.current.focus();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  const matches = useMemo(() => {
    const q = normalizeVi(query.trim());
    if (!q) return [];
    // Names first, so "hiep thanh" does not open on a "... Hiệp" ward of a "Thành phố" district.
    const byName = [];
    const byPlace = [];
    index.forEach(([name, full], i) => {
      if (name.includes(q)) byName.push(i);
      else if (full.includes(q)) byPlace.push(i);
    });
    return [...byName, ...byPlace].slice(0, SUGGESTIONS);
  }, [query, index]);
  const listOpen = open && matches.length > 0;

  function pick(i) {
    setQuery(olds[i][0]);
    setOpen(false);
    setPicked(i);
    if (!after) merge(true);
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, matches.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && listOpen) {
      e.preventDefault();
      pick(matches[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  // One listener on the grid instead of one per cell: data-cell and data-tile say what the pointer is over.
  function showTip(e) {
    const tip = tipRef.current;
    const { cell, tile } = e.target.dataset;
    let title;
    let sub;
    if (cell !== undefined) {
      const old = olds[cell];
      title = place(old);
      sub = `nay: ${old[3].map((t) => news[t]).join(' hoặc ')}`;
    } else if (tile !== undefined) {
      const { members } = tiles[tile];
      title = news[tile];
      sub = members.slice(0, 6).map((i) => olds[i][0]).join(', ') + (members.length > 6 ? '...' : '');
    } else {
      tip.style.opacity = 0;
      return;
    }
    tip.firstChild.textContent = title;
    tip.lastChild.textContent = sub;
    tip.style.opacity = 1;
    moveTip(e);
  }

  function moveTip(e) {
    const box = vizRef.current.getBoundingClientRect();
    tipRef.current.style.left = `${e.clientX - box.left + 14}px`;
    tipRef.current.style.top = `${e.clientY - box.top + 10}px`;
  }

  function onGridClick(e) {
    const { cell } = e.target.dataset;
    if (cell !== undefined) pick(Number(cell));
  }

  const pickedOld = picked === null ? null : olds[picked];
  const split = pickedOld && pickedOld[3].length > 1;

  return (
    <section id="sap-nhap">
      <div className="sh">
        <h2>
          {counts.old} phường cũ thành <em>{counts.new}</em>.
        </h2>
        <p>
          Gõ tên phường, xã cũ của bạn. Đây là bảng trợ lý tra trước khi gọi AI, lấy từ{' '}
          <span className="mono">app/data/areas-hcm.csv</span>.
        </p>
      </div>
      <div className="merge">
        <div className="look">
          <label htmlFor="ward-q">Phường, xã cũ của bạn</label>
          <div className="qfield">
            <div className="qbox">
              <MagnifyingGlass size={18} aria-hidden="true" />
              <input
                id="ward-q"
                ref={inputRef}
                autoComplete="off"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={listOpen}
                aria-controls="ward-sug"
                aria-activedescendant={listOpen ? `ward-opt-${matches[active]}` : undefined}
                placeholder={presets
                  .slice(0, 3)
                  .map((p) => p.label)
                  .join(', ')}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                  setOpen(true);
                }}
                onKeyDown={onKeyDown}
                onBlur={() => setOpen(false)}
              />
              <span className="kbd" aria-hidden="true">
                /
              </span>
            </div>
            <ul id="ward-sug" className="sug" role="listbox" hidden={!listOpen}>
              {matches.map((i, k) => (
                <li
                  key={i}
                  id={`ward-opt-${i}`}
                  role="option"
                  aria-selected={k === active}
                  className={k === active ? 'act' : undefined}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(i);
                  }}
                >
                  {olds[i][0]}
                  {olds[i][3].length > 1 && <span className="sp">bị chia</span>}
                  {olds[i][1] && <small>{olds[i][1]}</small>}
                </li>
              ))}
            </ul>
          </div>
          <div className="res" aria-live="polite">
            {pickedOld ? (
              <div className="card" key={picked}>
                <div className="from">
                  <small>{[pickedOld[1], provinces[pickedOld[2]]].filter(Boolean).join(', ')}</small>
                  <b>{pickedOld[0]}</b>
                </div>
                <div className="to">
                  <small>{split ? `Nay thuộc ${pickedOld[3].length} phường mới` : 'Nay là'}</small>
                  {split ? (
                    pickedOld[3].map((t, k) => (
                      <div className="opt" key={t}>
                        {news[t]}
                        {k === 0 && <em>mặc định</em>}
                      </div>
                    ))
                  ) : (
                    <b>{news[pickedOld[3][0]]}</b>
                  )}
                </div>
                {split && <div className="warn">{SPLIT_NOTE}</div>}
                {pickedOld[4] && <div className="uri">/id/legacy-area/{pickedOld[4]}</div>}
              </div>
            ) : (
              <div className="empty">
                <b>Thử một phường cũ</b>
                <div className="pres">
                  {presets.map((p) => (
                    <button key={p.index} type="button" onClick={() => pick(p.index)}>
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="kpis">
            <div className="r">
              <b>{counts.split}</b>
              <span>phường cũ bị chia, trợ lý hỏi lại</span>
            </div>
            <div>
              <b>{provinces.length}</b>
              <span>tỉnh, thành cũ gộp lại</span>
            </div>
          </div>
        </div>
        <div className="viz" ref={vizRef}>
          <div className="seg">
            <button type="button" className={after ? undefined : 'on'} aria-pressed={!after} onClick={() => merge(false)}>
              Trước 01/7/2025
            </button>
            <button type="button" className={after ? 'on' : undefined} aria-pressed={after} onClick={() => merge(true)}>
              Sau sáp nhập
            </button>
            <span className="ctr">
              <b ref={numRef}>{counts.new}</b> <span>{after ? 'phường, xã, đặc khu mới' : 'phường, xã cũ'}</span>
            </span>
          </div>
          <svg
            className={['tiles', after && 'after', live && 'live'].filter(Boolean).join(' ')}
            viewBox="0 0 740 310"
            aria-hidden="true"
            onPointerOver={showTip}
            onPointerMove={moveTip}
            onPointerLeave={() => {
              tipRef.current.style.opacity = 0;
            }}
            onClick={onGridClick}
          >
            {labels.map((label) => (
              <text key={label.x} className="blbl" x={label.x} y={20}>
                {label.text}
              </text>
            ))}
            {tiles.map((tile, ni) => {
              const hit = pickedOld?.[3].includes(ni);
              return (
                <g key={ni}>
                  <rect
                    data-tile={ni}
                    className={hit ? (split ? 'nt hl2' : 'nt hl') : 'nt'}
                    x={tile.x}
                    y={tile.y}
                    width={TILE}
                    height={TILE}
                    rx={6}
                    style={{ fill: `rgb(18 24 38 / ${tile.alpha})` }}
                  />
                  <text
                    className={['ntx', tile.members.length >= 4 && 'dk', hit && 'hl'].filter(Boolean).join(' ')}
                    x={tile.x + TILE / 2}
                    y={tile.y + TILE / 2 + 4}
                    textAnchor="middle"
                  >
                    {tile.members.length}
                  </text>
                </g>
              );
            })}
            {cells.map((cell, i) => (
              <rect
                key={i}
                data-cell={i}
                className={['cell', olds[i][3].length > 1 && 'sp', i === picked && 'hl'].filter(Boolean).join(' ')}
                x={cell.x}
                y={cell.y}
                width={CELL}
                height={CELL}
                rx={3}
                style={{
                  transform: after ? `translate(${cell.dx}px, ${cell.dy}px) scale(0.4)` : 'none',
                  transitionDelay: `${cell.delay}s`,
                }}
              />
            ))}
          </svg>
          <div className="tip" ref={tipRef} aria-hidden="true">
            <span />
            <span />
          </div>
          <div className="vfoot">
            <span>
              <i className="k-old" />
              Một phường, xã cũ
            </span>
            <span>
              <i className="k-count" />
              Số phường cũ gộp vào
            </span>
            <span>
              <i className="k-split" />
              Bị chia cho từ 2 phường mới
            </span>
            <span className="mono">{note} Nguồn: vietnamadminunits (MIT)</span>
          </div>
        </div>
      </div>
    </section>
  );
}
