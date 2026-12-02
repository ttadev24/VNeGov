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
import { GithubLogo, MagnifyingGlass } from '@phosphor-icons/react';
import { useSearchContext } from 'fumadocs-ui/contexts/search';
import Link from 'next/link';
import { VnegovMark } from '@/components/VnegovMark';
import { gitConfig } from '@/lib/shared';

const LINKS = [
  ['/docs/', 'Tài liệu'],
  ['/docs/kien-truc/', 'Kiến trúc'],
  ['/docs/du-lieu/', 'Dữ liệu'],
  ['/docs/adr/0001-keycloak/', 'ADR'],
  ['/docs/dong-gop/', 'Đóng góp'],
];

export function HomeNav() {
  const { setOpenSearch } = useSearchContext();

  return (
    <nav className="topnav" aria-label="Chính">
      <a className="brand" href="#top">
        <VnegovMark />
        <span className="word">VNeGov</span>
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
