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
import { posix } from 'node:path';

const FENCE = /^ {0,3}(`{3,}|~{3,})/;

// Calls fn on every line outside a fenced code block, so '# comment' or a link
// shown as an example inside a fence is never mistaken for Markdown.
function mapOutsideFences(md, fn) {
  let fence = null;
  return md
    .split('\n')
    .map((line) => {
      const m = FENCE.exec(line);
      if (fence) {
        if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
        return line;
      }
      if (m) {
        fence = m[1];
        return line;
      }
      return fn(line);
    })
    .join('\n');
}

export function stripLicenseHeader(md) {
  if (!md.startsWith('<!--')) return md;
  const end = md.indexOf('-->');
  if (end === -1 || !md.slice(0, end).includes('Apache License')) return md;
  return md.slice(end + 3).replace(/^\s*\n/, '');
}

export function splitTitle(md) {
  const lines = md.split('\n');
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const m = FENCE.exec(lines[i]);
    if (fence) {
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
      continue;
    }
    if (m) {
      fence = m[1];
      continue;
    }
    if (lines[i].startsWith('# ')) {
      const title = lines[i].slice(2).trim();
      const body = [...lines.slice(0, i), ...lines.slice(i + 1)].join('\n').replace(/^\s*\n/, '');
      return { title, body };
    }
  }
  throw new Error('splitTitle: no "# " title line found');
}

// Passive forms ("được ... thay", "bị ... sửa") mean another ADR changed this one; active
// forms ("Thay phần ... của ADR 0006") mean this ADR changed another, so it stays accepted.
// Link targets are dropped first so the dot in "0025-luong-moi.md" does not end a sentence.
const PARTLY_REPLACED = /đã thu hẹp|đã thay bởi|đã đổi|(?<!\p{L})được[^.;]*?(?<!\p{L})thay(?!\p{L})|(?<!\p{L})bị[^.;]*?(?<!\p{L})sửa(?!\p{L})/iu;

function isPartlyReplaced(status) {
  return PARTLY_REPLACED.test(status.replace(/\]\([^)]*\)/g, ']'));
}

export function adrStatus(md) {
  const line = md.split('\n').find((l) => l.startsWith('Trạng thái:'));
  if (!line) throw new Error('adrStatus: no "Trạng thái:" line found');
  const status = line.slice('Trạng thái:'.length).trim();
  if (/^chấp nhận/i.test(status)) return isPartlyReplaced(status) ? 'partial' : 'accepted';
  if (/^đã thay bởi/i.test(status)) return 'superseded';
  throw new Error(`adrStatus: unknown status "${status.slice(0, 40)}"`);
}

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;
// A destination is bare (no spaces or parentheses) or wrapped in <>, which may hold parentheses.
const LINK = /\]\((<[^<>\n]+>|[^()\s<]+)((?:\s+"[^"]*")?)\)/g;

function rewriteTarget(target, { from, published, blobBase }) {
  if (EXTERNAL.test(target) || target.startsWith('/')) return target;
  const cut = target.search(/[?#]/);
  const path = cut === -1 ? target : target.slice(0, cut);
  const tail = cut === -1 ? '' : target.slice(cut);
  if (!path) return target;
  const resolved = posix.normalize(posix.join(posix.dirname(from), path));
  if (resolved.startsWith('..')) return target;
  const docsUrl = published.get(resolved);
  if (docsUrl) return docsUrl + tail;
  return `${blobBase.replace(/\/$/, '')}/${resolved}${tail}`;
}

function rewriteDestination(target, opts) {
  if (!target.startsWith('<')) return rewriteTarget(target, opts);
  return `<${rewriteTarget(target.slice(1, -1), opts)}>`;
}

export function rewriteLinks(md, opts) {
  return mapOutsideFences(md, (line) =>
    // Odd parts of the split are inline code spans.
    line
      .split(/(`+[^`]*`+)/)
      .map((part, i) =>
        i % 2 === 1 ? part : part.replace(LINK, (_, target, title) => `](${rewriteDestination(target, opts)}${title})`),
      )
      .join(''),
  );
}

const quote = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\s*\n\s*/g, ' ')}"`;

export function toPage({ title, description, body }) {
  const head = [`title: ${quote(title)}`];
  if (description) head.push(`description: ${quote(description)}`);
  return `---\n${head.join('\n')}\n---\n\n${body}`;
}
