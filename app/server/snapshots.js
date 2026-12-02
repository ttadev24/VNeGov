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
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CODE } from './designer.js'

export const SNAPSHOT_DIR = new URL('../data/snapshots/services/', import.meta.url).pathname

const EXT = '.jsonld'

function parse(file, text) {
  try {
    return JSON.parse(text)
  } catch (e) {
    throw new Error(`${file}: not valid JSON (${e.message})`)
  }
}

function check(file, code, service) {
  if (service === null || typeof service !== 'object' || Array.isArray(service)) throw new Error(`${file}: must be a JSON object`)
  if (service.identifier !== code) throw new Error(`${file}: identifier ${JSON.stringify(service.identifier)} must equal the file name ${code}`)
  if (typeof service.name !== 'string' || !service.name) throw new Error(`${file}: name must be a non-empty string`)
  if (!Array.isArray(service.legislation) || service.legislation.some((r) => typeof r !== 'string')) {
    throw new Error(`${file}: legislation must be an array of article ids`)
  }
}

/**
 * Reads the bundled snapshot of national procedure values, once at app build.
 * Nobody has reviewed or signed these values, so each one says so and none locks a field.
 */
export function readSnapshots(dir = SNAPSHOT_DIR, log = console) {
  let files
  try {
    files = readdirSync(dir)
  } catch (e) {
    // An image built without the data still serves lookups from held packages, so a missing folder is a warning, not a failure.
    if (e.code === 'ENOENT') {
      log.warn({ dir }, 'no snapshot directory, the code lookup has no snapshot values')
      return new Map()
    }
    throw e
  }
  const snapshots = new Map()
  for (const file of files.filter((f) => f.endsWith(EXT)).sort()) {
    const code = file.slice(0, -EXT.length)
    if (!CODE.test(code)) throw new Error(`${file}: the file name must be a procedure code`)
    const service = parse(file, readFileSync(join(dir, file), 'utf8'))
    check(file, code, service)
    snapshots.set(code, { ...service, source: 'snapshot', locked: false, reviewed: false })
  }
  return snapshots
}
