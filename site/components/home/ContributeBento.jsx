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
import {
  ArrowRight,
  Bug,
  Check,
  FileText,
  GitBranch,
  GithubLogo,
  Lightbulb,
  RocketLaunch,
  Waveform,
} from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { gitConfig } from '@/lib/shared';
import { GitFlow } from './GitFlow';

const TEMPLATE_ICONS = { 'bug_report.yml': Bug, 'feature_request.yml': Lightbulb };
const WORKFLOW_ICONS = { 'ci.yml': GitBranch, 'deploy.yml': RocketLaunch, 'voice.yml': Waveform };

function Chips({ names, icons }) {
  return (
    <div className="chips">
      {names.map((name) => {
        const Icon = icons[name] ?? FileText;
        return (
          <span key={name}>
            <Icon size={14} aria-hidden="true" />
            {name}
          </span>
        );
      })}
    </div>
  );
}

// The footer sits inside this section, as in the design, so the section's corner marks close the page.
export function ContributeBento({ adrs, adrCount, issueTemplates, workflows, children }) {
  return (
    <section id="dong-gop">
      <div className="bento">
        <div className="big">
          <GitFlow />
          <div>
            <h2>Đọc một ADR, mở một issue.</h2>
            <p>Nhánh mới, pull request, CI xanh rồi mới gộp vào main. Tài liệu viết bằng tiếng Việt.</p>
            <div className="acts">
              <Link className="btn w" href="/docs/dong-gop/">
                Đọc CONTRIBUTING
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <a className="btn o" href={`https://github.com/${gitConfig.user}/${gitConfig.repo}/issues/new/choose`}>
                <GithubLogo size={16} aria-hidden="true" />
                Mở issue
              </a>
            </div>
          </div>
        </div>
        <div className="fanwrap">
          <div className="num2">{adrCount}</div>
          <h3>quyết định kiến trúc</h3>
          <ul className="fan">
            {adrs.map(({ num, title }) => (
              <li key={num} title={title}>
                <small>ADR {num}</small>
                <span>{title}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="lic">
          <div className="big2">Apache-2.0</div>
          <h3>giấy phép OSI</h3>
          <p className="s">Mọi tệp mã có header giấy phép, kiểm bằng reuse lint trong CI.</p>
          <div className="chips">
            <span>
              <Check size={14} aria-hidden="true" />
              pipx run reuse lint
            </span>
            <span>REUSE.toml</span>
          </div>
        </div>
        <div className="dots">
          <h3>Mẫu issue</h3>
          <p className="s">Báo lỗi và đề xuất tính năng theo mẫu có sẵn.</p>
          <Chips names={issueTemplates} icons={TEMPLATE_ICONS} />
        </div>
        <div className="ci-card">
          <h3>CI trên GitHub Actions</h3>
          <p className="s">Test, lint ranh giới import và kiểm giấy phép chạy cho mỗi pull request.</p>
          <Chips names={workflows} icons={WORKFLOW_ICONS} />
        </div>
      </div>
      {children}
    </section>
  );
}
