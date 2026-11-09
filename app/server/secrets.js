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

// The system secrets live in OpenBao KV (kv/app), written by its self-init from .env on the first start.
// The app logs in with its AppRole and keeps them in memory: they are not in its container environment.
const NAMES = { bff_client_secret: 'bffClientSecret', s3_access_key: 's3AccessKey', s3_secret_key: 's3SecretKey' }

export async function loadSecrets(vault) {
  const data = (await vault.read('kv/data/app'))?.data?.data
  const secrets = {}
  for (const [field, name] of Object.entries(NAMES)) {
    if (typeof data?.[field] !== 'string' || !data[field]) throw new Error(`OpenBao chưa có bí mật "${field}" ở kv/app`)
    secrets[name] = data[field]
  }
  // Optional: without it the BFF runs and guest sessions are off (machines set up before guest accounts).
  secrets.guestClientSecret = typeof data.guest_client_secret === 'string' && data.guest_client_secret ? data.guest_client_secret : null
  return secrets
}
