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
import {
  AppWindow,
  ArrowsSplit,
  BracketsCurly,
  Cpu,
  Database,
  FlowArrow,
  HardDrives,
  Key,
  Lightning,
  Scan,
  Stack,
  Vault,
  VectorThree,
} from '@phosphor-icons/react/ssr';
import {
  siDocker,
  siFastify,
  siKeycloak,
  siNextdotjs,
  siOllama,
  siOpenbao,
  siPostgresql,
} from 'simple-icons';
import { BrandMark } from './BrandMark';

const STACK = [
  ['Keycloak', Key, siKeycloak],
  ['PostgreSQL', Database, siPostgresql],
  ['Apache APISIX', ArrowsSplit],
  ['PostgREST', BracketsCurly],
  ['Flowable', FlowArrow],
  ['SeaweedFS', HardDrives],
  ['OpenBao', Vault, siOpenbao],
  ['Next.js', AppWindow, siNextdotjs],
  ['Fastify', Lightning, siFastify],
  ['Ollama', Cpu, siOllama],
  ['Tesseract', Scan],
  ['pgvector', VectorThree],
  ['Docker Compose', Stack, siDocker],
];

// A third entry is the simple-icons logo; a technology without one keeps its Phosphor icon (simple-icons has no icon for Apache APISIX).
// The marquee scrolls two copies of the list; the second only closes the loop, so readers skip it.
function Names({ copy = false }) {
  return (
    <ul className="set" aria-hidden={copy || undefined}>
      {STACK.map(([name, Icon, logo]) => (
        <li key={name} className="wm">
          <span className="mk" aria-hidden="true">
            <BrandMark icon={logo} fallback={Icon} label={name} />
          </span>
          {name}
        </li>
      ))}
    </ul>
  );
}

export function TechStrip() {
  return (
    <section className="stack" aria-label="Công nghệ nguồn mở">
      <div className="lbl">Dựng hoàn toàn trên công nghệ nguồn mở</div>
      <div className="fx-rows">
        <div className="mq">
          <div className="track">
            <Names />
            <Names copy />
          </div>
        </div>
        {/* The second row repeats the same names the other way, so readers skip it. */}
        <div className="mq fx-rev" aria-hidden="true">
          <div className="track">
            <Names copy />
            <Names copy />
          </div>
        </div>
      </div>
    </section>
  );
}
