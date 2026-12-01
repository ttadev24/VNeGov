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

// Read per call so tests and deployments can change the environment.
export function instance() {
  const name = process.env.INSTANCE_NAME ?? 'TP.HCM'
  const id = process.env.INSTANCE_ID ?? 'hcm'
  return {
    id,
    shortCode: process.env.INSTANCE_SHORT_CODE ?? id.toUpperCase(),
    name,
    publisherName: `Sở ${name}`,
    provinceCode: process.env.INSTANCE_PROVINCE_CODE ?? '79',
    provinceName: process.env.INSTANCE_PROVINCE_NAME ?? 'Thành phố Hồ Chí Minh',
    place: process.env.INSTANCE_PLACE ?? 'TP. Hồ Chí Minh',
  }
}
