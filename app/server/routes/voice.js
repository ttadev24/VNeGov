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
import { HttpError } from '../forms.js'
import { createLiveSession } from '../liveSession.js'

const MAX_AUDIO = 1_000_000
const TICK_MS = 500 // how often the text heard so far is sent while the person speaks
const IDLE_MS = 10_000 // a socket that sends nothing for this long is closed

export default async function voiceRoutes(app, { asr, tts, signer }) {
  // Fastify also parses JSON and text bodies, so a body that is not the raw audio buffer is refused here.
  app.post('/public/transcribe', { bodyLimit: MAX_AUDIO, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    if (!Buffer.isBuffer(req.body)) throw new HttpError(415, 'Chỉ nhận âm thanh WAV')
    return { text: await asr.transcribe(req.body) }
  })

  // The page asks once whether to show the microphone button.
  // Reading aloud needs both: tts says the sentence and asr checks it, so without either the page shows no button.
  app.get('/public/voice', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async () => {
    const [hears, speaks] = await Promise.all([asr.available(), tts.available()])
    return { asr: hears, tts: speaks, speak: hears && speaks }
  })

  // One checked sentence as 16-bit mono PCM at 48 kHz. The token holds the words and is signed by this server (speechToken.js);
  // there is deliberately no route that takes text. The sentence waits in the line only as long as the listener does.
  app.get('/public/speech/:token', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    const spoken = signer.verify(req.params.token)
    if (spoken === null) throw new HttpError(404, 'Câu này đã hết hạn nghe lại, bạn hỏi lại nhé')
    if (!(await tts.available()) || !(await asr.available())) throw new HttpError(503, 'Máy đọc đang bận, mời bạn đọc trên màn hình')
    const gone = new AbortController()
    reply.raw.on('close', () => { if (!reply.raw.writableFinished) gone.abort() }) // req 'close' fires once the request is read, so the reply is watched
    try {
      const pcm = await tts.say(spoken, { signal: gone.signal })
      return reply.header('Content-Type', 'audio/L16;rate=48000;channels=1').header('Cache-Control', 'no-store').send(pcm)
    } catch (err) {
      if (err.name === 'AbortError') return reply.code(499).send() // nobody is listening any more
      throw err
    }
  })

  // Live speech: binary frames of 16 kHz mono 16-bit PCM in, JSON { type, text | message } out. The client ends with the text frame "end".
  app.get('/public/transcribe/live', { websocket: true, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, (socket) => {
    const session = createLiveSession({ asr, send: (m) => socket.readyState === socket.OPEN && socket.send(JSON.stringify(m)) })
    let ended = false
    let idle
    const stop = () => { ended = true; clearInterval(ticker); clearTimeout(idle) }
    const finish = async () => {
      if (ended) return
      stop()
      await session.finish()
      socket.close(1000)
    }
    const ticker = setInterval(() => session.tick(), TICK_MS)
    const touch = () => { clearTimeout(idle); idle = setTimeout(finish, IDLE_MS) }
    touch()
    socket.on('message', (data, isBinary) => {
      if (ended) return
      touch()
      if (!isBinary) return data.toString() === 'end' ? finish() : undefined
      if (!session.push(data)) finish() // full (30 s) or not whole samples: answer with what was heard
    })
    socket.on('close', stop)
    socket.on('error', stop)
  })
}
