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
import Link from 'next/link';
import { gitConfig } from '@/lib/shared';

const REPO = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;
const repoFile = (name) => `${REPO}/blob/${gitConfig.branch}/${name}`;

const COLUMNS = [
  [
    'Tài liệu',
    [
      ['Bắt đầu', '/docs/'],
      ['Cài đặt', '/docs/bat-dau/cai-dat/'],
      ['Kiến trúc', '/docs/kien-truc/'],
      ['Dữ liệu', '/docs/du-lieu/'],
    ],
  ],
  [
    'Dự án',
    [
      ['ADR', '/docs/adr/0001-keycloak/'],
      ['CHANGELOG', repoFile('CHANGELOG.md')],
      ['Bảo mật', repoFile('SECURITY.md')],
      ['Giấy phép', repoFile('LICENSE')],
    ],
  ],
  [
    'Cộng đồng',
    [
      ['GitHub', REPO],
      ['Issues', `${REPO}/issues`],
      ['CONTRIBUTING', '/docs/dong-gop/'],
      ['Quy tắc ứng xử', repoFile('CODE_OF_CONDUCT.md')],
    ],
  ],
];

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="fcols">
        <div>
          {/* The brand row is a flex row, so the project mark goes in front of the wordmark. */}
          <a className="brand" href="#top">
            <span>VNeGov</span>
          </a>
          <p>Chính quyền số. Bài dự thi OLP Phần mềm Nguồn mở 2026 của HUTECH-FOSS.</p>
        </div>
        {COLUMNS.map(([heading, links]) => (
          <nav key={heading} aria-label={heading}>
            <h2>{heading}</h2>
            {links.map(([label, href]) =>
              href.startsWith('/') ? (
                <Link key={label} href={href}>
                  {label}
                </Link>
              ) : (
                <a key={label} href={href}>
                  {label}
                </a>
              ),
            )}
          </nav>
        ))}
      </div>
      <div className="giant" aria-hidden="true">
        VNeGov
      </div>
    </footer>
  );
}
