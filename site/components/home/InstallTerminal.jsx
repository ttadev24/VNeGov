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
import { Cube, GraphicsCard, Memory, TerminalWindow } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';

// The commands are the README's (section "Cài đặt và chạy"); the output lines are what the scripts print.
const LINES = [
  { cmd: './scripts/init-env.sh', mark: '1' },
  { out: '.env ready', tone: 'c' },
  { cmd: 'docker compose up -d', mark: '2' },
  { services: true },
  { cmd: './scripts/smoke.sh', mark: '3' },
  { out: 'ok   identity: user gets a token', tone: 'g' },
  { out: 'ok   workflow: the vong-tra-loi process is deployed', tone: 'g' },
];

// The long-running services of the default COMPOSE_FILE (docker-compose.yml:app/compose.yml); one-shot jobs are left out.
const SERVICES = [
  'postgres',
  'keycloak',
  'postgrest',
  'flowable',
  'storage',
  'openbao',
  'gateway',
  'ollama',
  'asr',
  'tts',
  'ocr',
  'app',
];

const ENV = [
  {
    tab: 'Chạy cục bộ',
    note: '# .env mặc định, không gửi câu hỏi ra ngoài (ADR 0044)',
    vars: [
      ['LLM_PROVIDER', 'ollama'],
      ['PAPER_PROVIDER', 'local'],
    ],
  },
  {
    tab: 'Dùng Claude',
    note: '# .env, đơn vị chọn gửi câu hỏi và ảnh tới Claude',
    vars: [
      ['ANTHROPIC_API_KEY', '...'],
      ['LLM_PROVIDER', 'anthropic'],
      ['PAPER_PROVIDER', 'anthropic'],
    ],
  },
];

const REQUIREMENTS = [
  [Cube, 'Docker 24+', 'và Docker Compose v2.24.4+, linux/amd64 (đã kiểm)'],
  [Memory, 'Khoảng 12 GB RAM', 'trống; giới hạn của asr, tts, ocr đổi bằng biến môi trường'],
  [GraphicsCard, 'GPU NVIDIA', 'khuyến nghị, từ 4 GB VRAM, kèm NVIDIA Container Toolkit; không có GPU thì chạy bằng CPU, chậm hơn nhiều'],
  [TerminalWindow, 'curl, jq', 'chỉ cần cho các script kiểm tra'],
];

// One frame per redraw: the line being written, how much of its command is typed, how many services are up.
// A line is done once fully written; the pause after it comes before the next line appears.
function buildFrames() {
  const frames = [];
  LINES.forEach((line, i) => {
    if (line.services) {
      for (let up = 0; up < SERVICES.length; up++) frames.push({ line: i, typed: 0, up, wait: 170 });
    } else if (line.cmd) {
      for (let typed = 0; typed < line.cmd.length; typed += 2) frames.push({ line: i, typed, up: 0, wait: 22 });
    }
    frames.push({ line: i, done: true, wait: line.cmd ? 380 : 250 });
  });
  frames[frames.length - 1].last = true;
  return frames;
}

const FRAMES = buildFrames();
const END = FRAMES.length - 1;

function Services({ up }) {
  return SERVICES.map((name, k) => (
    <span key={name} className="svc">
      {k < up ? <span className="g">✓</span> : <span className="y">○</span>} {name}
    </span>
  ));
}

// Lines not yet reached keep their place, only unseen, so the block does not grow while it types.
function Line({ line, index, frame }) {
  const writing = index === frame.line && !frame.done;
  const caret = index === frame.line && !frame.last && <span className="cur" aria-hidden="true" />;
  let body;
  if (line.services) {
    body = <Services up={writing ? frame.up : SERVICES.length} />;
  } else if (line.cmd) {
    const shown = writing ? frame.typed : line.cmd.length;
    body = (
      <>
        <span className="c">$</span> {line.cmd.slice(0, shown)}
        {shown < line.cmd.length && <span className="rest">{line.cmd.slice(shown)}</span>}
        {!writing && <span className="mark">{line.mark}</span>}
      </>
    );
  } else {
    body = <span className={line.tone}>{line.out}</span>;
  }
  return (
    <span className={index <= frame.line ? 'ln' : 'ln rest'}>
      {body}
      {caret}
      {'\n'}
    </span>
  );
}

export function InstallTerminal() {
  const [index, setIndex] = useState(END);
  const [env, setEnv] = useState(0);
  const preRef = useRef(null);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let timer;
    const play = (i) => {
      setIndex(i);
      if (i < END) timer = setTimeout(() => play(i + 1), FRAMES[i].wait);
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        play(0);
      },
      { threshold: 0.4 },
    );
    observer.observe(preRef.current);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  const frame = FRAMES[index];
  return (
    <section id="cai-dat">
      <div className="sh">
        <h2>
          Một lệnh cài, <em>AI chạy cục bộ</em>.
        </h2>
      </div>
      <div className="inst">
        <div className="termwrap">
          <div className="term">
            <div className="bar" aria-hidden="true">
              <i />
              <i />
              <i />
              <span>~/VNeGov</span>
            </div>
            <pre ref={preRef}>
              {LINES.map((line, i) => (
                <Line key={i} line={line} index={i} frame={frame} />
              ))}
              {/* Always rendered, so the block keeps its end height while it types. */}
              <span className={index === END ? 'cur' : 'cur off'} aria-hidden="true" />
            </pre>
          </div>
        </div>
        <div className="notes">
          <div className="tabs2" role="tablist" aria-label="Cấu hình mô hình AI trong .env">
            {ENV.map(({ tab }, i) => (
              <button
                key={tab}
                type="button"
                role="tab"
                id={`env-tab-${i}`}
                aria-selected={env === i}
                aria-controls={`env-panel-${i}`}
                className={env === i ? 'on' : undefined}
                onClick={() => setEnv(i)}
              >
                {tab}
              </button>
            ))}
          </div>
          {ENV.map(({ tab, note, vars }, i) => (
            <div
              key={tab}
              className="envbox"
              role="tabpanel"
              id={`env-panel-${i}`}
              aria-labelledby={`env-tab-${i}`}
              hidden={env !== i}
            >
              <span className="c2">{note}</span>
              {vars.map(([key, value]) => (
                <span key={key} className="var">
                  <span className="k">{key}</span>={value}
                </span>
              ))}
            </div>
          ))}
          <ul className="reqs">
            {REQUIREMENTS.map(([Icon, title, detail]) => (
              <li key={title}>
                <Icon size={20} aria-hidden="true" />
                <div>
                  <b>{title}</b>
                  <span>{detail}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
