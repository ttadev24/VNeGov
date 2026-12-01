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
'use client';
import { useEffect, useRef } from 'react';

const CHECK_MARK = [
  [-0.34, 0.0],
  [-0.1, 0.25],
  [0.36, -0.26],
];
const LIGHT = [-0.45, -0.55, 0.7];
const POINTER_REACH = 90;
// Under reduced motion the orbit stops with the front cards low on either side, clear of the stage edge.
const STILL_TIME = (50 * Math.PI) / 180 / 0.32;
const TILT = -0.2;
const STAGE_MARGIN = 12;

function distanceToSegment(px, py, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(a[0] + t * dx - px, a[1] + t * dy - py);
}

// Halftone dots of the seal on the unit square, as [x, y, depth, dim].
function sealDots() {
  const dots = [];
  const step = 0.03;
  for (let y = -1; y <= 1; y += step) {
    for (let x = -1; x <= 1; x += step) {
      const r = Math.hypot(x, y);
      const ring = r > 0.84 && r < 1.0;
      const disc = r < 0.68;
      // Canvas y grows downward, as in CHECK_MARK, so the corner of the check sits below its two ends.
      const cut =
        Math.min(
          distanceToSegment(x, y, CHECK_MARK[0], CHECK_MARK[1]),
          distanceToSegment(x, y, CHECK_MARK[1], CHECK_MARK[2]),
        ) < 0.085;
      if (ring || (disc && !cut)) {
        dots.push([x, y, ring ? 0.06 : 0.18 * Math.sqrt(Math.max(0, 1 - (r / 0.68) ** 2)), false]);
      } else if (!cut && r > 0.72 && r < 0.8) {
        dots.push([x, y, -0.02, true]);
      }
    }
  }
  return dots;
}

function drawSeal(ctx, dots, view, turnY, turnX, pointer, colors) {
  const { w, h, cx, cy, r } = view;
  const cosY = Math.cos(turnY);
  const sinY = Math.sin(turnY);
  const cosX = Math.cos(turnX);
  const sinX = Math.sin(turnX);
  ctx.clearRect(0, 0, w, h);
  for (const [x, y, z, dim] of dots) {
    const X = x * cosY + z * sinY;
    let Z = -x * sinY + z * cosY;
    const Y = y * cosX - Z * sinX;
    Z = y * sinX + Z * cosX;
    const scale = 1 / (1 + Z * 0.35);
    const sx = cx + X * r * scale;
    const sy = cy + Y * r * scale;

    const radius = Math.hypot(x, y);
    const nx = dim ? 0 : radius < 0.7 ? x * 0.9 : x * 0.3;
    const ny = dim ? 0 : radius < 0.7 ? y * 0.9 : y * 0.3;
    const NX = nx * cosY + sinY;
    let NZ = -nx * sinY + cosY;
    const NY = ny * cosX - NZ * sinX;
    NZ = ny * sinX + NZ * cosX;
    const lum = Math.max(0, (NX * LIGHT[0] + NY * LIGHT[1] + NZ * LIGHT[2]) / Math.hypot(NX, NY, NZ));

    let ox = 0;
    let oy = 0;
    const dx = sx - pointer.x;
    const dy = sy - pointer.y;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < POINTER_REACH) {
      const push = (1 - d / POINTER_REACH) ** 2 * 22;
      ox = (dx / d) * push;
      oy = (dy / d) * push;
    }

    ctx.fillStyle = dim ? colors.dim : radius > 0.84 ? colors.ring : colors.disc;
    ctx.globalAlpha = dim ? 1 : 0.55 + lum * 0.45;
    ctx.beginPath();
    ctx.arc(sx + ox, sy + oy, Math.max(0.4, (dim ? 0.9 : 0.5 + lum * 2) * scale * (r / 260)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function placeTags(tags, sizes, view, t) {
  const cosT = Math.cos(TILT);
  const sinT = Math.sin(TILT);
  tags.forEach((tag, i) => {
    const angle = t * 0.32 + (i * Math.PI) / 2;
    const x = Math.cos(angle) * view.ex;
    const y = Math.sin(angle) * view.ey;
    const front = Math.sin(angle) > 0;
    const left = view.cx + x * cosT - y * sinT - sizes[i][0] / 2;
    const top = view.cy + x * sinT + y * cosT - sizes[i][1] / 2;
    tag.style.transform = `translate(${left}px,${top}px) scale(${front ? 1 : 0.86})`;
    tag.style.opacity = front ? '1' : '0.4';
    tag.style.zIndex = front ? '3' : '0';
  });
}

export function SealCanvas({ children }) {
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const orbitRef = useRef(null);
  const ellipseRef = useRef(null);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const orbit = orbitRef.current;
    const ellipse = ellipseRef.current;
    const ctx = canvas.getContext('2d');
    const tags = [...orbit.querySelectorAll('.tag')];
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Same breakpoint as the one-column rules in home.css; change both together.
    const oneColumn = matchMedia('(max-width: 767px)');
    const dots = sealDots();
    const view = {};
    const pointer = { x: -999, y: -999 };
    let sizes = [];
    let target = { x: 0, y: 0 };
    let eased = { x: 0, y: 0 };
    let frame = 0;
    const start = performance.now();

    // The site has one theme, so the seal colours are read once instead of on every frame.
    const style = getComputedStyle(stage);
    const colors = {
      disc: style.getPropertyValue('--seal-disc').trim(),
      ring: style.getPropertyValue('--seal-ring').trim(),
      dim: style.getPropertyValue('--seal-dim').trim(),
    };

    const render = (t, turnY, turnX) => {
      drawSeal(ctx, dots, view, turnY, turnX, pointer, colors);
      if (!view.stacked) placeTags(tags, sizes, view, t);
    };
    const renderStill = () => render(STILL_TIME, 0, 0);

    const measure = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizes = tags.map((tag) => [tag.offsetWidth, tag.offsetHeight]);
      // In one column the screen is too narrow for the orbit: the cards sit in a row under a smaller seal.
      const stacked = oneColumn.matches;
      const r = Math.min(w, h) * (stacked ? 0.3 : 0.34);
      const ey = r * 0.42;
      // The hero clips at its edge, so the orbit narrows until the widest card stays inside the stage:
      // the tilted ellipse reaches sqrt((ex cos)^2 + (ey sin)^2) to each side of its centre.
      const room = w / 2 - Math.max(...sizes.map(([width]) => width)) / 2 - STAGE_MARGIN;
      const fit = Math.sqrt(Math.max(0, room ** 2 - (ey * Math.sin(TILT)) ** 2)) / Math.cos(TILT);
      const ex = Math.min(r * 1.55, fit);
      Object.assign(view, { w, h, cx: w * 0.5, cy: h * (stacked ? 0.38 : 0.48), r, ex, ey, stacked });
      ellipse.setAttribute('cx', view.cx);
      ellipse.setAttribute('cy', view.cy);
      ellipse.setAttribute('rx', ex);
      ellipse.setAttribute('ry', view.ey);
      ellipse.setAttribute('transform', `rotate(${(TILT * 180) / Math.PI} ${view.cx} ${view.cy})`);
      if (still) renderStill();
    };

    const tick = (now) => {
      const t = (now - start) / 1000;
      eased = { x: eased.x + (target.x - eased.x) * 0.06, y: eased.y + (target.y - eased.y) * 0.06 };
      render(t, Math.sin(t * 0.45) * 0.55 + eased.x * 0.9, -0.25 + eased.y * 0.6);
      frame = requestAnimationFrame(tick);
    };

    const onPointerMove = (e) => {
      const box = stage.getBoundingClientRect();
      target = { x: (e.clientX - box.left) / box.width - 0.5, y: (e.clientY - box.top) / box.height - 0.5 };
      pointer.x = e.clientX - box.left;
      pointer.y = e.clientY - box.top;
    };
    const onPointerLeave = () => {
      target = { x: 0, y: 0 };
      pointer.x = -999;
      pointer.y = -999;
    };

    const resize = new ResizeObserver(measure);
    resize.observe(stage);
    tags.forEach((tag) => resize.observe(tag));
    const visible = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      frame = entry.isIntersecting ? requestAnimationFrame(tick) : 0;
    });
    if (!still) {
      visible.observe(stage);
      stage.addEventListener('pointermove', onPointerMove);
      stage.addEventListener('pointerleave', onPointerLeave);
    }
    orbit.classList.add('live');

    return () => {
      cancelAnimationFrame(frame);
      visible.disconnect();
      resize.disconnect();
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerleave', onPointerLeave);
      orbit.classList.remove('live');
    };
  }, []);

  return (
    <div className="stage" ref={stageRef}>
      <svg className="shock" viewBox="0 0 420 420" aria-hidden="true">
        <circle cx="210" cy="210" r="200" />
        <circle cx="210" cy="210" r="200" />
        <circle cx="210" cy="210" r="200" />
      </svg>
      <canvas className="seal" ref={canvasRef} aria-hidden="true" />
      <div className="orbit" ref={orbitRef}>
        <svg className="ell" aria-hidden="true">
          <ellipse ref={ellipseRef} />
        </svg>
        {children}
      </div>
    </div>
  );
}
