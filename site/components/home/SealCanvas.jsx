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
import { useEffect, useRef } from 'react';
import { BLOOM_PIVOT, BLOOM_TOTAL_S, DOT_STEPS, bloomOpen, logoDots, toUnitPoint } from './logoDots';

const LIGHT = [-0.45, -0.55, 0.7];
const POINTER_REACH = 90;
// Under reduced motion the orbit stops with the front cards low on either side, clear of the stage edge.
const STILL_TIME = (50 * Math.PI) / 180 / 0.32;
const TILT = -0.2;
const STAGE_MARGIN = 12;
const TAU = Math.PI * 2;

// The dots are drawn in batches, one per colour and step of opacity, so a frame costs a few fills, not thousands.
const ALPHA_STEPS = 10;
const TONES = ['petal', 'petalLit', 'bud', 'budLit'];
// The gold heart, in unit coordinates: the glow and the pollen rise from here.
const HEART = toUnitPoint(40, 31);
// The light that crosses the open flower: one pass every SHEEN_S seconds, after the bloom.
const SHEEN_S = 4.2;
// The water: the flower's reflection is squashed to this share of its height and fades out this far below.
const REFLECT_SQUASH = 0.42;
const REFLECT_FADE = 0.5;
const RIPPLE_S = 4.8;
const POLLEN = Array.from({ length: 18 }, (_, i) => ({
  phase: i / 18,
  x: ((i * 7) % 18) / 18 - 0.5,
  sway: 0.5 + ((i * 5) % 7) / 7,
  size: 0.9 + ((i * 3) % 5) / 5,
}));

function drawGlow(ctx, view, colors, strength) {
  if (strength <= 0) return;
  const { cx, cy, r } = view;
  const x = cx + HEART[0] * r;
  const y = cy + HEART[1] * r;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 0.34);
  glow.addColorStop(0, colors.budGlow);
  glow.addColorStop(1, 'rgb(217 165 33 / 0)');
  ctx.globalAlpha = strength;
  ctx.fillStyle = glow;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

// Rings spreading on the water from where the stem meets it; a still frame shows them at three fixed sizes.
function drawRipples(ctx, view, colors, t, still) {
  const { cx, r, water } = view;
  ctx.strokeStyle = colors.petal;
  ctx.lineWidth = 1.1;
  for (let k = 0; k < 3; k += 1) {
    const p = still ? 0.2 + k * 0.3 : (t / RIPPLE_S + k / 3) % 1;
    const rx = r * (0.3 + p * 1.15);
    ctx.globalAlpha = 0.42 * (1 - p) ** 1.4;
    ctx.beginPath();
    ctx.ellipse(cx, water, rx, rx * 0.14, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawPollen(ctx, view, colors, t, strength) {
  if (strength <= 0) return;
  const { cx, cy, r } = view;
  ctx.fillStyle = colors.bud;
  for (const grain of POLLEN) {
    const life = (t / 3.6 + grain.phase) % 1;
    const x = cx + (HEART[0] + grain.x * 0.32 + Math.sin(life * 5 + grain.phase * TAU) * 0.05 * grain.sway) * r;
    const y = cy + (HEART[1] - 0.12 - life * 0.95) * r;
    ctx.globalAlpha = Math.sin(Math.PI * life) * 0.75 * strength;
    ctx.beginPath();
    ctx.arc(x, y, grain.size * (r / 210) * (1.4 - life * 0.6), 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

const TIERS = 6;
const MIRROR = TONES.length * ALPHA_STEPS;

function drawSeal(ctx, dots, view, turnY, turnX, pointer, colors, t, still, buckets, open) {
  const { w, h, cx, cy, r, water } = view;
  const cosY = Math.cos(turnY);
  const sinY = Math.sin(turnY);
  const cosX = Math.cos(turnX);
  const sinX = Math.sin(turnX);
  for (let tier = 0; tier < TIERS; tier += 1) open[tier] = still ? 1 : bloomOpen(tier, t);
  const bloomed = still || t > BLOOM_TOTAL_S;
  // After the bloom the flower breathes: it opens and closes by a hair, once every 3.6 seconds.
  const breath = bloomed && !still ? 1 + Math.sin(((t - BLOOM_TOTAL_S) * TAU) / 3.6) * 0.012 : 1;
  const sheen = bloomed && !still ? (((t - BLOOM_TOTAL_S) % SHEEN_S) / SHEEN_S) * 3.4 - 1.7 : -9;
  const fadeIn = still ? 1 : Math.min(1, t / 0.35);
  const spacing = r / DOT_STEPS;
  for (const bucket of buckets) bucket.length = 0;

  ctx.clearRect(0, 0, w, h);
  drawRipples(ctx, view, colors, t, still);
  drawGlow(ctx, view, colors, open[4] * (still ? 0.6 : 0.5 + Math.sin((t * TAU) / 3.2) * 0.2));

  for (const [x, y, z, part, tier] of dots) {
    const o = Math.max(0, open[tier]) * breath;
    // Closed, a petal is folded up against the stem; it opens about the point where the petals meet.
    const bx = BLOOM_PIVOT[0] + (x - BLOOM_PIVOT[0]) * (0.06 + 0.94 * o);
    const by = BLOOM_PIVOT[1] + (y - BLOOM_PIVOT[1]) * (0.4 + 0.6 * o);
    const bz = z + (1 - Math.min(1, o)) * 0.25;
    const X = bx * cosY + bz * sinY;
    let Z = -bx * sinY + bz * cosY;
    const Y = by * cosX - Z * sinX;
    Z = by * sinX + Z * cosX;
    const scale = 1 / (1 + Z * 0.35);
    let sx = cx + X * r * scale;
    let sy = cy + Y * r * scale;

    const nx = bx * 0.6;
    const ny = by * 0.6;
    const NX = nx * cosY + sinY;
    let NZ = -nx * sinY + cosY;
    const NY = ny * cosX - NZ * sinX;
    NZ = ny * sinX + NZ * cosX;
    const lum = Math.max(0, (NX * LIGHT[0] + NY * LIGHT[1] + NZ * LIGHT[2]) / Math.hypot(NX, NY, NZ));

    const dx = sx - pointer.x;
    const dy = sy - pointer.y;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < POINTER_REACH) {
      const push = (1 - d / POINTER_REACH) ** 2 * 22;
      sx += (dx / d) * push;
      sy += (dy / d) * push;
    }

    const lit = Math.exp(-((bx * 0.8 - by * 0.6 - sheen) ** 2) / 0.018);
    const tone = (part === 'bud' ? 2 : 0) + (lit > 0.35 ? 1 : 0);
    // The shading stays gentle: the two colours of the logo must read on every side while the flower turns.
    const alpha = (0.8 + lum * 0.2) * Math.min(1, 0.18 + Math.min(1, o) * 1.6) * fadeIn;
    const size = Math.max(0.55, spacing * scale * (0.3 + lum * 0.12) * (1 + lit * 0.45));
    buckets[tone * ALPHA_STEPS + Math.min(ALPHA_STEPS - 1, Math.floor(alpha * ALPHA_STEPS))].push(sx, sy, size);

    // Every other row is mirrored in the water under the flower, so the reflection reads as lines on the surface.
    if (Math.round(y * DOT_STEPS) % 2 === 0 && sy < water) {
      const depth = (water - sy) * REFLECT_SQUASH;
      const fade = 1 - depth / (r * REFLECT_FADE);
      if (fade > 0) {
        const ry = water + depth + 2;
        const wave = still ? 0 : Math.sin(ry * 0.11 + t * 2.4) * 3 * (depth / (r * 0.3));
        const level = Math.min(ALPHA_STEPS - 1, Math.floor(alpha * fade * 0.2 * ALPHA_STEPS * 4));
        buckets[MIRROR + (part === 'bud' ? 2 : 0) * ALPHA_STEPS + level].push(sx + wave, ry, size * 0.85);
      }
    }
  }

  buckets.forEach((bucket, index) => {
    if (!bucket.length) return;
    const tone = Math.floor(index / ALPHA_STEPS);
    const level = index % ALPHA_STEPS;
    const mirror = tone >= TONES.length;
    ctx.fillStyle = colors[TONES[mirror ? tone - TONES.length : tone]];
    ctx.globalAlpha = mirror ? (level + 0.5) / (ALPHA_STEPS * 4) : (level + 0.5) / ALPHA_STEPS;
    ctx.beginPath();
    for (let i = 0; i < bucket.length; i += 3) {
      ctx.moveTo(bucket[i] + bucket[i + 2], bucket[i + 1]);
      ctx.arc(bucket[i], bucket[i + 1], bucket[i + 2], 0, TAU);
    }
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  if (!still) drawPollen(ctx, view, colors, t, Math.min(1, Math.max(0, open[4] - 0.4) * 1.6));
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
    const dots = logoDots();
    const buckets = Array.from({ length: MIRROR * 2 }, () => []);
    const open = new Array(TIERS).fill(0);
    const water = Math.max(...dots.map(([, y]) => y)) + 0.03;
    const view = {};
    const pointer = { x: -999, y: -999 };
    let sizes = [];
    let target = { x: 0, y: 0 };
    let eased = { x: 0, y: 0 };
    let frame = 0;
    // The clock runs only while the flower is on screen, so the bloom waits for a reader who scrolled past it.
    let clock = 0;
    let last = 0;

    // The site has one theme, so the seal colours are read once instead of on every frame.
    const style = getComputedStyle(stage);
    const read = (name) => style.getPropertyValue(name).trim();
    const colors = {
      petal: read('--seal-petal'),
      petalLit: read('--seal-petal-lit'),
      bud: read('--seal-bud'),
      budLit: read('--seal-bud-lit'),
      budGlow: read('--seal-bud-glow'),
    };

    const render = (t, turnY, turnX) => {
      drawSeal(ctx, dots, view, turnY, turnX, pointer, colors, t, still, buckets, open);
      if (!view.stacked) placeTags(tags, sizes, view, t);
    };
    // The still frame (reduced motion) shows the flower open, facing front.
    const renderStill = () => render(STILL_TIME, 0, 0);

    const measure = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizes = tags.map((tag) => [tag.offsetWidth, tag.offsetHeight]);
      // In one column the screen is too narrow for the orbit: the cards sit in a row under a smaller flower.
      const stacked = oneColumn.matches;
      const r = Math.min(w, h) * (stacked ? 0.31 : 0.36);
      const ey = r * 0.42;
      // The hero clips at its edge, so the orbit narrows until the widest card stays inside the stage:
      // the tilted ellipse reaches sqrt((ex cos)^2 + (ey sin)^2) to each side of its centre.
      const room = Math.max(0, w / 2 - Math.max(...sizes.map(([width]) => width)) / 2 - STAGE_MARGIN);
      const fit = Math.sqrt(Math.max(0, room ** 2 - (ey * Math.sin(TILT)) ** 2)) / Math.cos(TILT);
      const ex = Math.min(r * 1.55, fit);
      const cx = w * 0.5;
      const cy = h * (stacked ? 0.34 : 0.44);
      Object.assign(view, { w, h, cx, cy, r, ex, ey, stacked, water: cy + water * r });
      ellipse.setAttribute('cx', cx);
      ellipse.setAttribute('cy', cy);
      ellipse.setAttribute('rx', ex);
      ellipse.setAttribute('ry', ey);
      ellipse.setAttribute('transform', `rotate(${(TILT * 180) / Math.PI} ${cx} ${cy})`);
      if (still) renderStill();
    };

    const tick = (now) => {
      frame = requestAnimationFrame(tick);
      // A stage of no size is never measured: nothing to draw until it has one.
      if (!view.w) return;
      // A frame after a pause (off screen, a hidden tab) moves the clock on by one frame at most.
      clock += last ? Math.min(now - last, 50) / 1000 : 0;
      last = now;
      const t = clock;
      eased = { x: eased.x + (target.x - eased.x) * 0.06, y: eased.y + (target.y - eased.y) * 0.06 };
      render(t, Math.sin(t * 0.45) * 0.5 + eased.x * 0.9, -0.2 + eased.y * 0.6);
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
    const visible = new IntersectionObserver((entries) => {
      cancelAnimationFrame(frame);
      last = 0;
      frame = entries.at(-1).isIntersecting ? requestAnimationFrame(tick) : 0;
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
