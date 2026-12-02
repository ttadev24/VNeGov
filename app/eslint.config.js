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
const boundary = (from, to) => ({
  'no-restricted-imports': ['error', {
    patterns: [{ group: [`**/${to}/**`], message: `${from}/ must not import from ${to}/; talk to it over HTTP (docs/architecture.md).` }],
  }],
})

export default [
  { ignores: ['web/.next/**', 'web/out/**'] },
  {
    files: ['web/**/*.js'],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: boundary('web', 'server'),
  },
  { files: ['server/**/*.js'], rules: boundary('server', 'web') },
]
