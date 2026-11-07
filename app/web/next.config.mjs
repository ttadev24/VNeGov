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
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js'

const here = dirname(fileURLToPath(import.meta.url))

export default function config(phase) {
  const dev = phase === PHASE_DEVELOPMENT_SERVER
  return {
    // The BFF serves the exported pages, so production runs no Next.js server.
    output: dev ? undefined : 'export',
    images: { unoptimized: true },
    devIndicators: false,
    turbopack: { root: resolve(here, '..') },
    ...(dev && {
      rewrites: async () => ['api', 'public', 'id', 'packages'].map((p) => ({ source: `/${p}/:path*`, destination: `${process.env.BFF_URL ?? 'http://localhost:8000'}/${p}/:path*` })),
    }),
  }
}
