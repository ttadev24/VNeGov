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
const BFF_PATH = 'app/bff'

let secrets = null

export async function loadAppSecrets(bao) {
  const entry = await bao.kvGet(BFF_PATH)
  if (!entry?.data?.client_secret) throw new Error(`OpenBao chưa có bí mật ở kv/${BFF_PATH}, app dừng`)
  secrets = { bffClientSecret: entry.data.client_secret }
}

// Never reads process.env: the app container must work without holding this secret.
export function appSecret(name) {
  if (!secrets) throw new Error('Bí mật của app chưa được nạp từ OpenBao')
  return secrets[name]
}
