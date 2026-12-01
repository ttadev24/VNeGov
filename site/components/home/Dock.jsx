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
  ArrowsClockwise,
  ChatCircleDots,
  GitPullRequest,
  House,
  MapTrifold,
  TerminalWindow,
  TreeStructure,
} from '@phosphor-icons/react';
import { useEffect, useState } from 'react';

const TABS = [
  ['top', 'Mở đầu', House],
  ['hoi-thu', 'Hỏi thử', ChatCircleDots],
  ['vong', 'Vòng khép kín', ArrowsClockwise],
  ['sap-nhap', 'Sáp nhập', MapTrifold],
  ['kien-truc', 'Kiến trúc', TreeStructure],
  ['cai-dat', 'Cài đặt', TerminalWindow],
  ['dong-gop', 'Đóng góp', GitPullRequest],
];

export function Dock() {
  const [current, setCurrent] = useState(null);

  useEffect(() => {
    // The footer follows the last section, so while it fills the screen the last tab stays lit.
    const footer = document.querySelector('.vg-home .site-foot');
    const lastTab = TABS[TABS.length - 1][0];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setCurrent(entry.target === footer ? lastTab : entry.target.id);
      },
      { rootMargin: '-40% 0px -55% 0px' },
    );
    for (const [id] of TABS) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    if (footer) observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  return (
    <nav className="dock" aria-label="Các phần của trang">
      <span>vnegov / docs</span>
      <div className="tabs">
        {TABS.map(([id, label, Icon]) => (
          <a
            key={id}
            href={`#${id}`}
            className={current === id ? 'on' : undefined}
            aria-current={current === id ? 'location' : undefined}
          >
            <Icon size={20} aria-hidden="true" />
            <span className="label">{label}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}
