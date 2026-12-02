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
import { CheckCircle, GitPullRequest } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';

// Step n shows everything up to it: 1 to 3 the branch commits, 4 the pull request, 5 CI passing, 6 the merge.
const LAST = 6;
const STEP_AT = [600, 1300, 2000, 2700, 3500, 4900];
const LOOP_MS = 8200;

export function GitFlow() {
  const [step, setStep] = useState(LAST);
  const ref = useRef(null);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let timers = [];
    const stop = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };
    const loop = () => {
      stop();
      setStep(0);
      STEP_AT.forEach((ms, i) => timers.push(setTimeout(() => setStep(i + 1), ms)));
      timers.push(setTimeout(loop, LOOP_MS));
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) loop();
        else stop();
      },
      { threshold: 0.3 },
    );
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      stop();
    };
  }, []);

  const on = Array.from({ length: step }, (_, i) => `s${i + 1}`).join(' ');
  return (
    <div className={`gitg ${on}`} ref={ref}>
      <ol className="sr-only">
        <li>Tạo nhánh mới từ main và commit trên nhánh đó.</li>
        <li>Mở pull request.</li>
        <li>CI chạy npm test, npm run lint và reuse lint.</li>
        <li>CI xanh thì gộp vào main.</li>
      </ol>
      <div className="graph">
        <svg viewBox="0 0 440 210" aria-hidden="true">
        <path className="trunk" d="M10 40 H430" />
        <path className="br" d="M60 40 C 100 40, 100 120, 140 120 H330 C 370 120, 370 40, 410 40" />
        <circle className="cm main" cx="30" cy="40" r="6" />
        <circle className="cm main" cx="60" cy="40" r="6" />
        <g className="g1">
          <circle className="cm" cx="160" cy="120" r="6" />
          <text x="160" y="146" textAnchor="middle">
            feat
          </text>
        </g>
        <g className="g2">
          <circle className="cm" cx="215" cy="120" r="6" />
          <text x="215" y="146" textAnchor="middle">
            test
          </text>
        </g>
        <g className="g3">
          <circle className="cm" cx="270" cy="120" r="6" />
          <text x="270" y="146" textAnchor="middle">
            docs
          </text>
        </g>
        <g className="g6">
          <circle className="cm merge" cx="410" cy="40" r="8" />
        </g>
        <text className="lb" x="10" y="22">
          main
        </text>
        <text className="lb" x="140" y="176">
          nhánh feat/tra-phuong-cu
        </text>
        </svg>
        <div className="pr g4" aria-hidden="true">
          <GitPullRequest size={16} />
          <span>Pull request</span>
          <em>CI chạy</em>
        </div>
      </div>
      <div className="ci" aria-hidden="true">
        {['npm test', 'npm run lint', 'reuse lint'].map((name, i) => (
          <span key={name} className={`c${i + 1}`}>
            <CheckCircle size={14} />
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}
