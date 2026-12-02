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
import { useEffect } from 'react';

// The blocks whose light follows the pointer (--mx, --my) and the ones that also lean towards it.
const SPOT = '.arch .tile, .bento > div, .reqs li, .kpis div, .pipe li, .beat, .term, .phone, .giant, .hero .btn.p';
const TILT = '.term, .phone';
// The divs are named: the git diagram has an SVG circle with the class "merge".
const REVEAL = '.sh, div.ask, div.merge, div.archband, div.inst, .bento > div, .site-foot .fcols';
const TILT_DEG = 7;
const COUNT_MS = 1600;

function followPointer(root, tilt) {
  const onMove = (e) => {
    const spot = e.target.closest(SPOT);
    if (!spot) return;
    const box = spot.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    spot.style.setProperty('--mx', `${x}px`);
    spot.style.setProperty('--my', `${y}px`);
    if (tilt && spot.matches(TILT)) {
      spot.style.setProperty('--rx', `${(0.5 - y / box.height) * TILT_DEG}deg`);
      spot.style.setProperty('--ry', `${(x / box.width - 0.5) * TILT_DEG}deg`);
    }
  };
  const onOut = (e) => {
    const card = e.target.closest(TILT);
    if (card && !card.contains(e.relatedTarget)) {
      card.style.removeProperty('--rx');
      card.style.removeProperty('--ry');
    }
  };
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerout', onOut);
  return () => {
    root.removeEventListener('pointermove', onMove);
    root.removeEventListener('pointerout', onOut);
  };
}

// Only blocks below the first screen are hidden, and only once the script runs: the HTML stays complete.
function revealOnScroll(root) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('fx-in');
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.08 },
  );
  const armed = [...root.querySelectorAll(REVEAL)].filter((el) => el.getBoundingClientRect().top > innerHeight);
  for (const el of armed) {
    el.classList.add('fx-armed');
    observer.observe(el);
  }
  return () => {
    observer.disconnect();
    armed.forEach((el) => el.classList.remove('fx-armed', 'fx-in'));
  };
}

function countWhenSeen(el) {
  const target = Number(el.textContent);
  let frame = 0;
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / COUNT_MS);
      el.textContent = String(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  });
  observer.observe(el);
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    el.textContent = String(target);
  };
}

export function Effects({ reveal = true, tilt = true, count = true }) {
  useEffect(() => {
    const root = document.querySelector('.vg-home');
    if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const cleanups = [];
    if (matchMedia('(pointer: fine)').matches) cleanups.push(followPointer(root, tilt));
    if (reveal) cleanups.push(revealOnScroll(root));
    const number = root.querySelector('.bento .num2');
    if (count && number) cleanups.push(countWhenSeen(number));
    return () => cleanups.forEach((cleanup) => cleanup());
  }, [reveal, tilt, count]);

  return <div className="fx-progress" aria-hidden="true" />;
}
