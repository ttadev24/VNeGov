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
import { HttpError } from '../forms.js'

const MAX_AUDIO = 1_000_000

export default async function voiceRoutes(app, { asr }) {
  // Fastify also parses JSON and text bodies, so a body that is not the raw audio buffer is refused here.
  app.post('/public/transcribe', { bodyLimit: MAX_AUDIO, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    if (!Buffer.isBuffer(req.body)) throw new HttpError(415, 'Chỉ nhận âm thanh WAV')
    return { text: await asr.transcribe(req.body) }
  })

  // The page asks once whether to show the microphone button.
  app.get('/public/voice', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async () => ({ asr: await asr.available() }))
}
