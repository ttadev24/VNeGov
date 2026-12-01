<!--
============================================================================
VNeGov — Trợ Lý Thủ Tục Số
Copyright (C) 2026  HUTECH-FOSS 2026

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

SPDX-License-Identifier: Apache-2.0
For more information, visit: https://github.com/ttadev24/VNeGov
============================================================================
-->
# Kế hoạch M08 lát 2: Nhận giọng nói (`feat/nhan-giong-noi`)

> **Cho agent thực hiện:** dùng superpowers:subagent-driven-development (khuyến nghị) hoặc superpowers:executing-plans, làm từng việc. Các bước dùng ô `- [ ]`.

**Mục tiêu:** người dân chạm micro, nói câu hỏi, chữ đã nghe hiện trong ô hỏi để sửa rồi gửi; nhận giọng chạy tại chỗ bằng PhoWhisper.

**Kiến trúc:** dịch vụ `asr` mới (whisper.cpp + PhoWhisper chuyển sang ggml khi build) chỉ nghe trong mạng Docker. Trình duyệt thu âm, tự chuyển sang WAV 16 kHz mono 16-bit rồi gửi `POST /public/transcribe`; BFF kiểm WAV, xếp hàng riêng (`createQueue`), gọi `asr`, trả `{ text }`. `/public/ask` không đổi.

**Công nghệ:** whisper.cpp (MIT), PhoWhisper (BSD-3-Clause), Fastify 5, Next.js xuất tĩnh, Web Audio API, `node --test`.

**Spec:** [2026-11-08-nguoi-dan-giong-noi-design.md](2026-11-08-nguoi-dan-giong-noi-design.md) mục 4, 5, 12; [ADR 0016](../adr/0016-giong-noi-tai-cho.md).

## Ràng buộc chung

- Nhánh `feat/nhan-giong-noi` từ `main`; PR; merge commit. Tác giả `toilact <dochithanh268@gmail.com>`, không dấu vết AI, không `Co-authored-by`. Commit `<type>: <mô tả>`, một thay đổi mỗi commit.
- Mọi tệp mới có khối header giấy phép đầy đủ (CLAUDE.md mục 2); tệp nhị phân (`.wav`) khai trong `REUSE.toml`.
- JS: ESM Node 22, thụt 2, không chấm phẩy, nháy đơn. Định danh tiếng Anh, chữ cho người dùng tiếng Việt.
- Cấu hình chỉ qua biến môi trường có mặc định, ghi trong `.env.example` và bảng cấu hình README.
- Mọi thứ tải lúc build được ghim và kiểm `sha256sum`. Ảnh nền ghim tag. Không sửa mã bên thứ ba.
- Giọng nói **bật sẵn** trong lệnh cài README, chạy CPU trên amd64 và arm64. `compose.no-voice.yml` tắt nó. `app` **không** phụ thuộc `asr` (vắng `asr` thì app vẫn chạy, giao diện ẩn micro).
- `asr` không mở cổng ra máy chủ, chạy người dùng không phải root, không bật `--convert` (không có ffmpeg): chỉ nhận WAV.
- Giới hạn từ spec: chạm để nói; tự dừng khi im lặng **2 giây** sau khi đã nghe tiếng nói, hoặc sau **30 giây**; bản chữ tối đa **500 ký tự**; không secure context hoặc vắng dịch vụ thì ẩn micro, hiện một dòng giải thích, gõ phím vẫn chạy; hết chỗ trong hàng → 503 "Hệ thống đang bận".
- Mặc định thận trọng (GX10 chưa có): `ASR_MODEL=small`, `ASR_CONCURRENCY=1`, `ASR_THREADS=4`, `ASR_MEM_LIMIT=3g`.
- GPU cho `asr` **không** thuộc lát này: ảnh CUDA của NVIDIA cần kiểm điều khoản riêng; làm ở lát 8 (đo GX10).
- Trước mỗi commit: `cd app && npm test`, `cd app && npm run lint`, `uvx --from reuse==5.1.1 reuse lint`.

## Trọng tâm soát (lỗi dễ gặp mà test thường không chạm)

1. **Im lặng hoặc tiếng ồn được gửi đi** → Whisper bịa câu (kiểu "Hãy đăng ký kênh…"). Trình duyệt không gửi khi chưa nghe thấy tiếng nói; server bỏ chuỗi trong ngoặc vuông và từ chối bản rỗng (Việc 2, Việc 4).
2. **Ai đó gửi thẳng WAV stereo 44,1 kHz, WAV rỗng hoặc tệp không phải WAV** → 400, không chạm `asr` (Việc 2, Việc 3).
3. **`asr` sập giữa buổi** → 503 với câu tiếng Việt, không phải 500; `/public/voice` trả `asr:false` (Việc 2, Việc 3).
4. **Người dùng từ chối quyền micro hoặc trình duyệt không có `MediaRecorder`** → hiện lý do, ô gõ vẫn dùng (Việc 5).
5. **Safari iOS ghi `audio/mp4`, Chrome ghi `audio/webm`** → cả hai đi qua `decodeAudioData` rồi thành WAV; kiểm tay trên hai trình duyệt (Việc 5, Việc 6).

---

### Việc 1: Ảnh `asr` và dịch vụ trong compose

**Tệp:**
- Tạo: `voice/asr/Dockerfile`
- Sửa: `app/compose.yml` (thêm dịch vụ `asr`), `.env.example`
- Tạo: `compose.no-voice.yml`
- Tạo: `app/eval/audio/khai-sinh.wav`, `app/eval/audio/README.md`; sửa `REUSE.toml`

**Giao diện:**
- Tạo ra: dịch vụ `asr` nghe `http://asr:8080`, `POST /inference` (multipart, trường `file` WAV, `response_format=json`) trả `{"text": "..."}`; `GET /` trả 200 khi sẵn sàng.

- [ ] **Bước 1: Tra và ghi các giá trị ghim**
  - whisper.cpp: tag release mới nhất `gh release view -R ggml-org/whisper.cpp --json tagName -q .tagName`.
  - openai/whisper: commit để lấy `whisper/assets/mel_filters.npz`: `git ls-remote https://github.com/openai/whisper HEAD`.
  - PhoWhisper: commit của `vinai/PhoWhisper-small` (`https://huggingface.co/api/models/vinai/PhoWhisper-small` trường `sha`) và `sha256` của từng tệp tải về (`config.json`, `vocab.json`, `added_tokens.json`, tệp trọng số).
  - Ghim ảnh nền: `debian:bookworm-<ngày>-slim` (hoặc tag có ngày tương đương), `python:3.12.<x>-slim-bookworm`; ghim `torch` (CPU), `transformers`, `numpy` đúng phiên bản.

- [ ] **Bước 2: Viết `voice/asr/Dockerfile` ba tầng**
  - Tầng `convert` (python): tải PhoWhisper theo commit đã ghim, `sha256sum -c`, tải `mel_filters.npz` theo commit, chạy `models/convert-h5-to-ggml.py <dir_model> <whisper_repo> /out` của whisper.cpp đúng tag. Kích cỡ qua `ARG ASR_MODEL=small` (`small` | `medium` | `large`), mỗi kích cỡ một bộ `sha256` trong Dockerfile.
  - Tầng `build` (debian): build `whisper-server` từ tag đã ghim bằng cmake, CPU.
  - Tầng chạy (debian slim): chỉ `whisper-server`, mô hình `/models/ggml-model.bin`, `curl` cho healthcheck, `USER` không phải root. `CMD whisper-server --host 0.0.0.0 --port 8080 -m /models/ggml-model.bin -l vi -t ${ASR_THREADS} -nt -sns`.

- [ ] **Bước 3: Thêm dịch vụ `asr` vào `app/compose.yml`**
  `build: { context: ./voice/asr, args: { ASR_MODEL: ${ASR_MODEL:-small} } }`, `environment: ASR_THREADS: ${ASR_THREADS:-4}`, `mem_limit: ${ASR_MEM_LIMIT:-3g}`, không có `ports`, `healthcheck` gọi `curl -fs http://localhost:8080/`. Đường dẫn context tương đối, không phụ thuộc chỗ clone.

- [ ] **Bước 4: Tạo `compose.no-voice.yml`** đặt `asr` vào `profiles: [voice]`, theo mẫu `compose.no-llm.yml`.

- [ ] **Bước 5: Tệp âm thanh mẫu**
  Người dùng (toilact) tự thu câu "Đăng ký khai sinh cần giấy tờ gì", 3–5 giây, rồi chuyển sang WAV 16 kHz mono 16-bit thành `app/eval/audio/khai-sinh.wav`. Đây là tác phẩm của đội. Khai báo `app/eval/audio/*.wav` trong `REUSE.toml` (Apache-2.0, HUTECH-FOSS 2026). `README.md` ngắn bên cạnh ghi nguồn và định dạng. **Dừng chờ người dùng** nếu tệp chưa có.

- [ ] **Bước 6: Kiểm**
  Chạy: `docker compose build asr && docker compose up -d asr && docker compose exec -T asr curl -fs -F file=@- -F response_format=json http://localhost:8080/inference < app/eval/audio/khai-sinh.wav`
  Mong đợi: JSON có `text` chứa "khai sinh". Chạy `docker compose ps asr` → `healthy`. Build trên Mac arm64 và (CI hoặc máy khác) amd64.

- [ ] **Bước 7: Thêm biến vào `.env.example`** (`ASR_MODEL`, `ASR_THREADS`, `ASR_MEM_LIMIT`, `ASR_URL`, `ASR_CONCURRENCY`, `VOICE_MAX_WAIT_SECONDS`, mỗi biến một dòng chú thích tiếng Anh như các khối hiện có).

- [ ] **Bước 8: Commit** `feat: add the local speech recognition service with PhoWhisper on whisper.cpp`

### Việc 2: `app/server/voice.js` — kiểm WAV và gọi `asr`

**Tệp:**
- Tạo: `app/server/voice.js`, `app/server/voice.test.js`

**Giao diện:**
- Dùng: `createQueue(limit, maxWaiting, maxWaitMs)` từ `app/server/llmQueue.js`; `HttpError(status, message)` từ `app/server/forms.js`.
- Tạo ra:
  - `parseWav(buf: Buffer) → { seconds: number }`: chỉ nhận RIFF/WAVE, PCM (`audioFormat` 1), 16000 Hz, 1 kênh, 16 bit, khối `data` ≥ 0,3 giây và ≤ 30 giây; sai → `HttpError(400, 'Âm thanh không hợp lệ')`.
  - `cleanTranscript(text: string) → string`: bỏ đoạn trong `[...]` và `(...)`, gộp khoảng trắng, trim, cắt 500 ký tự.
  - `createAsr({ url, fetch, enqueue }) → { available(): Promise<boolean>, transcribe(buf: Buffer): Promise<string> }`.
    - `transcribe`: `parseWav` trước, rồi `enqueue(() => fetch(url + '/inference', multipart file + response_format=json, signal AbortSignal.timeout(60_000)))`; kết quả qua `cleanTranscript`. Chuỗi rỗng → `HttpError(422, 'Chưa nghe rõ, bạn nói lại hoặc gõ câu hỏi nhé')`. Lỗi mạng, hết giờ hoặc trạng thái khác 2xx → `HttpError(503, 'Chưa nhận được giọng nói, bạn hãy gõ câu hỏi')`. 503 do hàng đợi đầy giữ nguyên.
    - `available`: `GET url + '/'` với timeout 2 giây; 2xx → `true`, mọi lỗi → `false`; giữ kết quả 30 giây.
  - `asr` mặc định: `createAsr({ url: process.env.ASR_URL ?? 'http://asr:8080', fetch, enqueue: createQueue(env ASR_CONCURRENCY mặc định 1, 50, env VOICE_MAX_WAIT_SECONDS mặc định 30 × 1000) })`.

- [ ] **Bước 1: Viết test thất bại** trong `voice.test.js` (dựng WAV bằng một hàm `wav({ rate = 16000, channels = 1, bits = 16, seconds = 1 })` trong tệp test):
  - `parseWav` nhận WAV đúng, trả `seconds` ≈ 1.
  - `parseWav` ném 400 với: 44100 Hz, stereo, 8 bit, 0,2 giây, 31 giây, `Buffer.from('hello')`, buffer rỗng.
  - `cleanTranscript('  [âm nhạc]  Đăng ký   khai sinh (tiếng ồn) ')` → `'Đăng ký khai sinh'`; chuỗi 600 ký tự → độ dài 500.
  - `transcribe` với `fetch` giả trả `{ text: ' Đăng ký khai sinh ' }` → `'Đăng ký khai sinh'`; `fetch` nhận đúng `url + '/inference'`.
  - `transcribe` WAV hỏng → 400 và `fetch` **không** được gọi.
  - `fetch` giả trả `{ text: '[âm nhạc]' }` → 422.
  - `fetch` giả ném lỗi, hoặc trả 500 → 503.
  - `available()` → `true` với 200, `false` khi `fetch` ném lỗi; gọi lần hai trong 30 giây không gọi lại `fetch`.

- [ ] **Bước 2: Chạy** `cd app && node --test server/voice.test.js` → FAIL (không có module).
- [ ] **Bước 3: Viết `voice.js`** theo giao diện trên. Đọc WAV bằng `Buffer` (`readUInt16LE`/`readUInt32LE`), duyệt các khối tới `fmt ` và `data`. Multipart bằng `FormData` + `Blob` của Node 22.
- [ ] **Bước 4: Chạy** lại → PASS; `npm test` toàn bộ → PASS.
- [ ] **Bước 5: Commit** `feat: check WAV uploads and call the speech recognition service through its own queue`

### Việc 3: Route `/public/transcribe` và `/public/voice`

**Tệp:**
- Tạo: `app/server/routes/voice.js`, `app/server/routes/voice.test.js`
- Sửa: `app/server/index.js` (parser `audio/wav`, đăng ký route, `deps.asr`)

**Giao diện:**
- Dùng: `asr` từ Việc 2 (`available`, `transcribe`).
- Tạo ra: `POST /public/transcribe` (body `audio/wav`, tối đa 1 000 000 byte, 10 lần/phút mỗi IP) → `{ text }`; `GET /public/voice` (60 lần/phút) → `{ asr: boolean }`. `buildApp({ asr })` nhận bản giả để test; mặc định dùng `asr` của `voice.js`. `ctx.asr` cho route.

- [ ] **Bước 1: Viết test thất bại** bằng `buildApp({ asr: fake, ...stub như assistant.test.js })` và `app.inject`:
  - `POST /public/transcribe` `content-type: audio/wav` → 200 `{ text: 'Đăng ký khai sinh' }` khi `fake.transcribe` trả chuỗi đó.
  - `content-type: application/json` → 415.
  - body 1 000 001 byte → 413.
  - `fake.transcribe` ném `HttpError(422, ...)` → 422 với đúng câu đó.
  - lần thứ 11 trong một phút → 429.
  - `GET /public/voice` → `{ asr: true }` / `{ asr: false }` theo `fake.available`.
- [ ] **Bước 2: Chạy** `cd app && node --test server/routes/voice.test.js` → FAIL.
- [ ] **Bước 3: Viết route** và sửa `index.js`: `app.addContentTypeParser('audio/wav', { parseAs: 'buffer', bodyLimit: 1_000_000 }, …)` cạnh các parser hiện có; `app.register(voiceRoutes, ctx)`.
- [ ] **Bước 4: Chạy** lại → PASS; `npm test` và `npm run lint` → PASS.
- [ ] **Bước 5: Commit** `feat: add the public transcription route`

### Việc 4: `app/web/lib/wav.js` — mã hoá WAV và phát hiện im lặng

**Tệp:**
- Tạo: `app/web/lib/wav.js`, `app/web/lib/wav.test.js`

**Giao diện:**
- Tạo ra:
  - `encodeWav(samples: Float32Array, sampleRate: number) → ArrayBuffer`: PCM 16 bit mono, kẹp mẫu về [-1, 1].
  - `rms(samples: Float32Array) → number`.
  - `createSilenceTracker({ threshold = 0.02, silenceMs = 2000, maxMs = 30000 }) → { update(level: number, nowMs: number): 'continue' | 'stop', heardSpeech(): boolean }`: thời gian tính từ lần `update` đầu; `stop` khi đã nghe tiếng nói (`level ≥ threshold`) và im liên tục `silenceMs`, hoặc khi tới `maxMs`.

- [ ] **Bước 1: Viết test thất bại:**
  - `encodeWav(new Float32Array([0, 1, -1, 2]), 16000)`: dài 44 + 8 byte; bắt đầu `RIFF`…`WAVE`; sample rate 16000, 1 kênh, 16 bit; các mẫu là 0, 32767, -32768, 32767.
  - Kết quả đi qua `parseWav` phía server được không: **không** import chéo (ESLint cấm `web/` ↔ `server/`); thay bằng kiểm từng trường header như trên.
  - Tracker: chỉ im lặng 5000 ms → vẫn `continue` tới 30000 ms thì `stop`, `heardSpeech()` là `false`.
  - Tracker: có tiếng ở 0–1000 ms, im từ 1000 ms → `continue` ở 2900 ms, `stop` ở 3000 ms, `heardSpeech()` là `true`.
  - Tracker: tiếng nói liên tục → `stop` ở 30000 ms.
- [ ] **Bước 2: Chạy** `cd app && node --test web/lib/wav.test.js` → FAIL.
- [ ] **Bước 3: Viết `wav.js`.**
- [ ] **Bước 4: Chạy** → PASS.
- [ ] **Bước 5: Commit** `feat: encode recorded speech as WAV and stop after silence in the browser`

### Việc 5: Nút micro trong trang Hỏi đáp

**Tệp:**
- Tạo: `app/web/components/MicButton.js`
- Sửa: `app/web/app/(main)/page.js` (ô hỏi ở dòng ~161), `app/web/app/globals.css`

**Giao diện:**
- Dùng: `publicApi(path, { method, body, headers })` của `app/web/lib/api.js` (Blob gửi nguyên, có `headers`); `encodeWav`, `rms`, `createSilenceTracker` của Việc 4; `GET /public/voice`, `POST /public/transcribe` của Việc 3.
- Tạo ra: `<MicButton onText={(text) => void} disabled={boolean} />`. Gọi `onText` với bản chữ; trang **đặt vào ô hỏi, không tự gửi**, rồi đưa focus vào ô.

- [ ] **Bước 1: Viết `MicButton`**:
  - Lúc gắn: không có `window.isSecureContext`, `navigator.mediaDevices?.getUserMedia` hoặc `MediaRecorder` → không hiện nút, hiện dòng "Micro cần kết nối an toàn (HTTPS). Bạn vẫn gõ câu hỏi được." Có đủ thì gọi `/public/voice`; `asr:false` → không hiện nút, không hiện gì thêm.
  - Chạm lần 1: `getUserMedia({ audio: true })`; bị từ chối → "Bạn chưa cho phép dùng micro." Ghi bằng `MediaRecorder`; `AnalyserNode` đo `rms` mỗi khung hình đưa vào tracker. Chạm lần 2 hoặc tracker `stop` → dừng.
  - Sau khi dừng: `heardSpeech()` là `false` → "Chưa nghe thấy tiếng, bạn thử lại nhé", không gửi. Ngược lại `decodeAudioData` → `OfflineAudioContext(1, …, 16000)` để về 16 kHz mono → `encodeWav` → `publicApi('/transcribe', { method: 'POST', body: new Blob([wav], { type: 'audio/wav' }), headers: { 'Content-Type': 'audio/wav' } })` → `onText(text)`. Lỗi hiện `error.message`.
  - Luôn tắt track micro khi dừng hoặc khi unmount.
  - Trạng thái bằng chữ cạnh nút, `aria-live="polite"`: "Bấm để nói" / "Đang nghe… bấm để dừng" / "Đang nhận giọng…". Nút là `<button type="button" aria-pressed>`, dùng được bằng Enter và Space, nhãn `aria-label` theo trạng thái, biểu tượng SVG nội tuyến (không emoji, không thêm thư viện).
- [ ] **Bước 2: CSS** trong `globals.css` bằng token của `DESIGN.md`; token thiếu thì thêm đúng tên `DESIGN.md`. Nút tròn 48px (≥44px trên điện thoại), vòng focus `--ring` 2px, trạng thái ghi có viền đỏ thương hiệu; hiệu ứng nhấp nháy tắt dưới `prefers-reduced-motion`.
- [ ] **Bước 3: Gắn vào ô hỏi** của `page.js`, cạnh nút gửi; `disabled` khi trang đang `busy`.
- [ ] **Bước 4: Kiểm trên trình duyệt** (`docker compose up -d`, `http://localhost:8000`, Chrome và Safari, 390px và 1280px):
  - Nói câu mẫu → chữ hiện trong ô, sửa được, bấm gửi ra câu trả lời có trích dẫn.
  - Từ chối quyền micro → có câu báo, gõ vẫn được.
  - Mở bằng `http://<IP LAN>:8000` (không phải secure context) → không có nút, có dòng HTTPS.
  - `docker compose stop asr`, tải lại → không có nút.
  - Không cuộn ngang; checklist `DESIGN.md` mục cuối.
- [ ] **Bước 5:** `npm test`, `npm run lint`, `reuse lint` → PASS.
- [ ] **Bước 6: Commit** `feat: let citizens speak their question with a tap-to-talk button`

### Việc 6: Kiểm cả hệ thống và tài liệu

**Tệp:**
- Sửa: `scripts/smoke.sh`, `scripts/e2e.sh`, `README.md`, `COPYRIGHT.md`, `CHANGELOG.md`, `docs/architecture.md`, `docs/adr/0016-giong-noi-tai-cho.md`
- Thêm vào git: `docs/design/2026-11-08-nhan-giong-noi-plan.md` (tệp này)

- [ ] **Bước 1: `smoke.sh`**: nếu `docker compose ps --services --status running` có `asr` → `check "voice: speech recognition is healthy" healthy "$(docker compose ps asr --format '{{.Health}}')"`; nếu không → `echo "ok   voice: skipped, asr is not running"` (giống cách bỏ qua CA gốc). CI chỉ chạy Tầng 1 nên nhánh bỏ qua chạy ở CI.
- [ ] **Bước 2: `e2e.sh`**: `POST /public/transcribe` với `app/eval/audio/khai-sinh.wav` → 200 và `.text` chứa "khai sinh" (không phân biệt hoa thường); WAV 1 giây toàn số 0 dựng trong script → 422; `content-type: text/plain` → 415; `GET /public/voice` → `{"asr":true}`.
- [ ] **Bước 3: Chạy** trên stack dựng mới: `./scripts/init-env.sh && docker compose up -d`, `./scripts/smoke.sh`, `./scripts/e2e.sh` → tất cả `ok`. Thêm một lần với `COMPOSE_FILE=…:compose.no-voice.yml`: app chạy, `smoke.sh` ghi bỏ qua, `/public/voice` → `{"asr":false}`.
- [ ] **Bước 4: Tài liệu**
  - `COPYRIGHT.md` mục mô hình AI: whisper.cpp (tag, MIT), PhoWhisper-small (commit, BSD-3-Clause), openai/whisper `mel_filters.npz` (commit, MIT); mục công cụ build: torch, transformers, numpy (phiên bản, giấy phép lấy từ metadata gói).
  - README: mục "Giấy phép" thêm dòng giọng nói; bảng cấu hình thêm các biến `ASR_*`, `VOICE_MAX_WAIT_SECONDS`; mục cài đặt ghi lần build đầu lâu hơn vì chuyển mô hình, và cách tắt bằng `compose.no-voice.yml`; "Hạn chế đã biết": micro trên điện thoại cần HTTPS.
  - `CHANGELOG.md` `[Unreleased]` → `### Added`: nhận giọng nói tại chỗ, nút chạm để nói.
  - `docs/architecture.md`: dịch vụ `asr` ở Tầng 2, đường `POST /public/transcribe`.
  - ADR 0016: điền phiên bản và tổng `sha256` đã ghim.
- [ ] **Bước 5:** `uvx --from reuse==5.1.1 reuse lint` → PASS.
- [ ] **Bước 6: Commit** `docs: describe local speech recognition, its licenses and settings`; push nhánh, `gh pr create` (mô tả tiếng Việt theo mẫu các PR trước: thay đổi gì, vì sao, đã kiểm thử, trước khi merge, mức độ nguy hiểm), chờ CI xanh, người dùng merge.
