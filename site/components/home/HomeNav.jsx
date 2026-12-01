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
import { GithubLogo, MagnifyingGlass, Moon, Sun } from '@phosphor-icons/react';
import { useSearchContext } from 'fumadocs-ui/contexts/search';
import { useTheme } from 'fumadocs-ui/provider/base';
import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { gitConfig } from '@/lib/shared';

const LINKS = [
  ['/docs/', 'Tài liệu'],
  ['/docs/kien-truc/', 'Kiến trúc'],
  ['/docs/du-lieu/', 'Dữ liệu'],
  ['/docs/adr/0001-keycloak/', 'ADR'],
  ['/docs/dong-gop/', 'Đóng góp'],
];

const subscribeNothing = () => () => {};

export function HomeNav() {
  const { setOpenSearch } = useSearchContext();
  const { resolvedTheme, setTheme } = useTheme();
  // The theme is only known in the browser; the server render and hydration show the light state.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const dark = mounted && resolvedTheme === 'dark';

  return (
    <nav className="topnav" aria-label="Chính">
      <a className="brand" href="#top">
        <svg width="28" height="28" viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="17" fill="none" stroke="#c81e1e" strokeWidth="3" />
          <circle cx="20" cy="20" r="12" fill="#c81e1e" />
          <path
            d="M14 20.5l4 4 8-9"
            stroke="#fff"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        VNeGov
      </a>
      <div className="links">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href}>
            {label}
          </Link>
        ))}
      </div>
      <button type="button" className="search" onClick={() => setOpenSearch(true)}>
        <MagnifyingGlass size={16} aria-hidden="true" />
        <span className="hint">Tìm trong tài liệu</span>
        <span className="kbd">Ctrl K</span>
      </button>
      <button
        type="button"
        className="iconbtn"
        aria-label={dark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'}
        onClick={() => setTheme(dark ? 'light' : 'dark')}
      >
        {dark ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
      </button>
      <a
        className="iconbtn"
        href={`https://github.com/${gitConfig.user}/${gitConfig.repo}`}
        aria-label="Mã nguồn trên GitHub"
      >
        <GithubLogo size={17} aria-hidden="true" />
      </a>
    </nav>
  );
}
