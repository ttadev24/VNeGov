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
# Kế hoạch M08 lát 3: Đọc to câu trả lời

> **Cho agent thực hiện:** dùng superpowers:subagent-driven-development (khuyến nghị) hoặc superpowers:executing-plans, làm từng việc. Các bước dùng ô `- [ ]`.

**Mục tiêu:** câu trả lời đã qua kiểm trích dẫn và con số được đọc to bằng VieNeu-TTS v3 Turbo; mỗi câu được Gipformer nghe lại trước khi phát; chữ sáng theo câu; tự đọc khi hỏi bằng giọng.

**Kiến trúc:** dịch vụ `tts` mới (`voice/tts/server.py`, `vieneu` trên ONNX CPU) chỉ nghe trong mạng Docker. BFF chuyển câu trả lời thành lời đọc (`server/speech.js`), tách câu, ký từng câu bằng HMAC rồi trả `speech` trong `/public/ask`. `GET /public/speech/:token` kiểm chữ ký, xếp hàng theo câu, gọi `tts`, cho `asr` nghe lại, trả PCM 48 kHz của câu đã kiểm. Trình duyệt phát từng câu bằng Web Audio và tải trước câu kế.

**Công nghệ:** VieNeu-TTS v3 Turbo fp32 / Nano (Apache-2.0), `vieneu` 3.8.3, `sea-g2p` 0.10.0, onnxruntime (MIT), Fastify 5, Next.js xuất tĩnh, Web Audio API, `node --test`.

**Spec:** [2026-11-08-doc-to-design.md](2026-11-08-doc-to-design.md) (đọc trước), thiết kế mẹ [2026-11-08-nguoi-dan-giong-noi-design.md](2026-11-08-nguoi-dan-giong-noi-design.md), [ADR 0016](../adr/0016-giong-noi-tai-cho.md).

## Ràng buộc chung

- Ba PR nối tiếp, mỗi PR một nhánh từ `main` mới nhất: `feat/dich-vu-doc` (Việc 1–3), `feat/loi-doc` (Việc 4–8), `feat/nut-doc-to` (Việc 9–11). Merge commit, người dùng merge.
- Tác giả `toilact <dochithanh268@gmail.com>`; không `Co-authored-by`, không dấu vết AI trong commit, PR hay mã. Commit `<type>: <mô tả>`, một thay đổi mỗi commit.
- Mọi tệp mới có khối header giấy phép đầy đủ (CLAUDE.md mục 2); tệp JSON khai trong `REUSE.toml`. Không viết thẻ SPDX ngoài header.
- JS: ESM Node 22, thụt 2, không chấm phẩy, nháy đơn. Định danh tiếng Anh; mọi chữ cho người dùng bằng tiếng Việt.
- Cấu hình chỉ qua biến môi trường có mặc định, ghi trong `.env.example` và bảng cấu hình README: `TTS_URL=http://tts:8080`, `TTS_MODEL=turbo`, `TTS_VOICE=Adam bựa`, `TTS_CONCURRENCY=1`, `TTS_THREADS=4`, `TTS_MEM_LIMIT=3g`, `TTS_VERIFY_MAX_WER=0.15`, `TTS_RETRIES=2`, `VOICE_MAX_WAIT_SECONDS=30` (đã có).
- Mọi thứ tải lúc build ghim và kiểm `sha256sum`; gói pip cài `--no-deps --require-hashes`; ảnh nền `python:3.12.14-slim-bookworm`. Không sửa mã bên thứ ba; không cài `gradio`, `resemble-perth`.
- Không có endpoint nhận chữ từ trình duyệt để đọc; `tts` không có đường nhân bản giọng; `tts` không mở cổng ra máy chủ, chạy người dùng không phải root.
- Không kiểm được thì không nói: vắng `asr` hoặc `tts` → `speak: false`, giao diện ẩn đọc to, chữ vẫn đủ.
- Trước mỗi commit: `cd app && npm test`, `cd app && npm run lint`, `uvx --from reuse==5.1.1 reuse lint`. Đổi BFF: `./scripts/e2e.sh` (chỉ chạy trên Linux). Đổi Tầng 1 hoặc compose: `./scripts/smoke.sh`.
- Chạy trợ lý trong Docker trên máy dev: ghi đè `LLM_URL=http://ollama:11434/v1` bằng biến shell, không sửa `.env`.

## Trọng tâm soát (lỗi dễ gặp mà test thường không chạm)

1. **Mã bị sửa**: đổi một ký tự trong phần chữ, hoặc ghép phần chữ của mã này với chữ ký của mã khác → 404, không gọi `tts` (Việc 6).
2. **Vị trí tô sáng lệch** với chữ có dấu tiếng Việt ở dạng tổ hợp (NFD), chữ có câu mở đầu "Bạn đang hỏi về …" do server thêm, hoặc câu bị tách ở dấu phẩy: `text.slice(start, end)` phải đúng đoạn đang đọc (Việc 5).
3. **Rời trang hoặc hỏi câu mới giữa lúc đọc**: tiếng tắt ngay, không còn request `/public/speech` nào chạy, câu đang chờ trong hàng bị bỏ (Việc 7 test huỷ; Việc 11 kiểm trình duyệt).
4. **`tts` sập giữa buổi**: `/public/speech` trả 503 bằng tiếng Việt, không phải 500; `/public/voice` trả `speak: false` sau tối đa 30 giây; chữ trả lời vẫn đủ (Việc 7, Việc 8).
5. **iOS chặn phát vì context chưa mở khoá** (bất kỳ đường gửi nào lọt khỏi `unlock()`, ví dụ phím Enter của bàn phím ảo, hay tự đọc khi tab vừa quay lại từ nền): player không im lặng mà chuyển sang trạng thái "Bấm Đọc to để nghe" (Việc 9, Việc 11).

---

## PR 1: `feat/dich-vu-doc`

### Việc 1: Ảnh `tts`

**Tệp:**
- Tạo: `voice/tts/Dockerfile`, `voice/tts/server.py`, `voice/tts/requirements.txt`, `voice/tts/pins/models.sha256`

**Giao diện:**
- Tạo ra: dịch vụ nghe `http://tts:8080`.
  - `POST /speak` thân JSON `{ "text": "..." }` (≤ 300 ký tự) → `200 audio/L16;rate=48000;channels=1`, PCM 16-bit của cả câu. Nano (24 kHz) được nâng lên 48 kHz bằng `soxr` để BFF chỉ gặp một định dạng.
  - `POST /normalize` thân `{ "text": "..." }` → `{ "text": "<chữ sea-g2p đọc ra>" }`.
  - `GET /` → 200 `{ "ok": true, "model": "...", "voice": "..." }` khi đã nạp mô hình.
  - Mọi đường khác hoặc thân sai → 400. Không có đường nào nhận âm thanh vào.

- [ ] **Bước 1: Ghim mô hình.** Commit đã dùng ở spike: Turbo `pnnbao-ump/VieNeu-TTS-v3-Turbo@61b85e3d937fbbacb387714180e8182823512523` (thư mục `onnx_update/` và tệp giọng có sẵn mà `V3TurboVieNeuTTS` đọc), Nano `pnnbao-ump/VieNeu-TTS-v3-Nano@aba295eb96a6fa6003ebe417cc1f2802a7adc1dc`, codec `OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX@ceff0d0749bfb3fa2d61149794ec6feef0d1e1ae` (chỉ các tệp giải mã: `moss_audio_tokenizer_decode_full.onnx`, `moss_audio_tokenizer_decode_step.onnx`, `moss_audio_tokenizer_decode_shared.data`, `codec_browser_onnx_meta.json`; không lấy `encode`). Kiểm lại commit mới nhất bằng `https://huggingface.co/api/models/<repo>` (trường `sha`); nếu đổi thì ghi commit mới. Liệt kê đúng tệp cần bằng cách chạy `vieneu` với `HF_HUB_OFFLINE=1` trên thư mục đã tải. Ghi `sha256` vào `pins/models.sha256`. **Kiểm giấy phép từng kho** (thẻ mô hình, tệp LICENSE), nhất là kho codec ONNX; không phải Apache-2.0/MIT thì dừng, báo người dùng.
- [ ] **Bước 2: Ghim gói pip** trong `requirements.txt` với `--hash` cho bánh xe linux amd64 và arm64, cp312: `vieneu==3.8.3`, `sea-g2p==0.10.0`, `onnxruntime` (bản cụ thể, kiểm nạp được mô hình), `numpy`, `soxr`, `kaldi-native-fbank`, `tokenizers`, `PyYAML`, và chỉ những gói `import vieneu` cùng đường `v3turbo`/`v3nano` thật sự cần (thử: cài `--no-deps`, chạy, thêm gói thiếu). Không `gradio`, `librosa` nếu chạy được không cần.
- [ ] **Bước 3: Viết `Dockerfile` hai tầng** theo mẫu `voice/asr/Dockerfile`: tầng `model` tải tệp theo commit vào `/models/{turbo,nano,codec}` (thư mục thường, không symlink), `sha256sum -c`; tầng chạy cài pip, chép `/models`, `USER` uid 10001, `ENV HF_HUB_OFFLINE=1`, `HEALTHCHECK` như `asr` với `--start-period=60s`.
- [ ] **Bước 4: Viết `server.py`** theo mẫu `voice/asr/server.py` (`ThreadingHTTPServer`, một khoá sinh). Nạp mô hình theo `TTS_MODEL` (`turbo` → `Vieneu(mode="v3turbo", onnx_dir="/models/turbo", codec_dir="/models/codec", threads=TTS_THREADS)`; `nano` → `Vieneu(mode="v3nano", …)` trỏ `/models/nano`). `TTS_VOICE` không có trong `list_preset_voices()` thì in lỗi và thoát mã 1. Gọi `infer(text, voice=…)` với các tham số mặc định của `vieneu`.
- [ ] **Bước 5: Kiểm thủ công**

  ```bash
  docker build -t vnegov-tts voice/tts
  docker run -d --name tts-try vnegov-tts && sleep 40
  docker exec tts-try python -c "import urllib.request as u,json; r=u.urlopen(u.Request('http://localhost:8080/speak',json.dumps({'text':'Lệ phí là năm mươi nghìn đồng.'}).encode(),{'Content-Type':'application/json'})); print(r.headers['Content-Type'], len(r.read()))"
  docker exec tts-try python -c "import urllib.request as u,json; print(u.urlopen(u.Request('http://localhost:8080/normalize',json.dumps({'text':'04/2020/TT-BTP'}).encode(),{'Content-Type':'application/json'})).read().decode())"
  docker rm -f tts-try
  ```
  Mong đợi: `audio/L16;rate=48000;channels=1` và hơn 200000 byte; dòng thứ hai là JSON có chữ. Thêm một lần chạy với `-e TTS_MODEL=nano`, và một lần với `-e TTS_VOICE=Không có` (container thoát mã 1).
- [ ] **Bước 6: Commit** `feat: add the local text-to-speech service with VieNeu-TTS v3 Turbo on CPU`.

### Việc 2: Nối `tts` vào hệ thống và tài liệu

**Tệp:**
- Sửa: `app/compose.yml` (dịch vụ `tts` cạnh `asr`, biến `TTS_*` cho `app`), `compose.no-voice.yml` (thêm `tts: profiles: [voice]`, sửa chú thích), `.env.example`, `scripts/smoke.sh`, `README.md` (bảng cấu hình, "Giấy phép", giới hạn đã biết: 1,9 GiB RAM, sinh tuần tự), `COPYRIGHT.md` (VieNeu-TTS v3 Turbo và Nano, MOSS codec, `vieneu`, `sea-g2p`, onnxruntime, `soxr` LGPL-2.1-or-later, và mọi gói pip đã ghim), `docs/architecture.md` (dịch vụ `tts`), `CHANGELOG.md` `[Unreleased]`.

- [ ] **Bước 1:** dịch vụ `tts`: `build: ./voice/tts`, `environment` `TTS_MODEL`, `TTS_VOICE`, `TTS_THREADS`, `mem_limit: ${TTS_MEM_LIMIT:-3g}`. `app` **không** `depends_on` `tts`.
- [ ] **Bước 2:** `smoke.sh` kiểm `tts` healthy giống khối `asr` (dòng `voice: text-to-speech is healthy`, bỏ qua khi `tts` không chạy).
- [ ] **Bước 3: Kiểm**: `./scripts/init-env.sh && docker compose up -d && ./scripts/smoke.sh` có dòng `ok   voice: text-to-speech is healthy`; thêm `compose.no-voice.yml` vào `COMPOSE_FILE` rồi `docker compose up -d` thì `tts` và `asr` không chạy và smoke in dòng bỏ qua.
- [ ] **Bước 4: Commit** từng phần: `feat: run the text-to-speech service in compose and turn it off with compose.no-voice.yml`, `test: check text-to-speech in smoke.sh`, `docs: describe text-to-speech, its licenses and settings`.

### Việc 3: Job CI `voice` trên amd64

**Tệp:**
- Tạo: `.github/workflows/voice.yml`, `scripts/voice-roundtrip.sh`

**Giao diện:**
- Tạo ra: `scripts/voice-roundtrip.sh <tts-container> <asr-container>`: gọi `/speak` với "Đăng ký khai sinh cần giấy tờ gì", hạ 48→16 kHz (lấy trung bình 3 mẫu), bọc WAV, gửi `/transcribe` của `asr`, thoát 0 khi chữ nghe được chứa "khai sinh". Việc 8 dùng lại script này trong `e2e.sh`.

- [ ] **Bước 1:** `voice.yml`: `on: pull_request` và `push` lên `main` với `paths: [voice/**, app/server/voice*.js, app/server/speech*.js, app/server/tts*.js, scripts/voice-roundtrip.sh, .github/workflows/voice.yml]`; `runs-on: ubuntu-latest`; build `voice/asr` và `voice/tts`, chạy cả hai trên một mạng Docker, đợi healthy, chạy `scripts/voice-roundtrip.sh`. Action dùng đúng bản đã ghim như `ci.yml`.
- [ ] **Bước 2: Kiểm** trên máy: `./scripts/voice-roundtrip.sh` với hai container đang chạy in `ok` và thoát 0; trên PR, job `voice` xanh. Ghi thời gian chạy vào mô tả PR.
- [ ] **Bước 3: Commit** `ci: build the speech images on amd64 and check that speech read aloud is heard back`.

Mở PR 1, chờ CI (cả `voice`), để người dùng merge.

---

## PR 2: `feat/loi-doc`

### Việc 4: Lời đọc (`spokenText`)

**Tệp:**
- Tạo: `app/server/speech.js`, `app/server/speech.test.js`, `app/eval/speech-cases.json`; sửa `REUSE.toml`

**Giao diện:**
- Tạo ra: `spokenText(text: string): string` (spec mục 7, quy tắc 1–5). `speech-cases.json` là mảng `[{ "text": "...", "spoken": "..." }]`, đầu ra của `spokenText`, chưa qua `sea-g2p`.

- [ ] **Bước 1: Viết ca vàng và test hỏng trước.** Khoảng 40 ca, lấy từ `app/data/laws` và mã thủ tục; tối thiểu:
  - `Căn cứ Nghị định 123/2015/NĐ-CP.` → `Căn cứ Nghị định số 123 năm 2015 của Chính phủ.`
  - `theo Thông tư 04/2020/TT-BTP` → `theo Thông tư số 04 năm 2020 của Bộ Tư pháp`
  - `Luật Hộ tịch 60/2014/QH13` → `Luật Hộ tịch số 60 năm 2014 của Quốc hội khoá 13`
  - `Nghị quyết 18/2026/NQ-HĐND` → `Nghị quyết số 18 năm 2026 của Hội đồng nhân dân`
  - `căn cứ 123/2015/NĐ-CP` → `căn cứ Nghị định số 123 năm 2015 của Chính phủ`
  - `văn bản 401/VBHN-BTP` → `văn bản hợp nhất số 401 của Bộ Tư pháp`
  - `03 ngày làm việc` → `3 ngày làm việc`; `02 bản sao` → `2 bản sao`
  - `ngày 01/7/2025` không đổi; `0283 829 6052` không đổi; `mã 1.001193` không đổi
  - `TP. Hồ Chí Minh` → `Thành phố Hồ Chí Minh`; `trước 20/11` → `trước ngày 20 tháng 11`
  - `theo mẫu TP/HT-2020-KS.1` → `theo mẫu (xem trên màn hình)`; `tại https://dichvucong.gov.vn` → `tại (xem trên màn hình)`
  - `cấp [1].` → `cấp.`; `[cười] Xin chào` → `Xin chào`
  - `Mã lạ 12/2024/ABC-XYZ` → `Mã lạ số 12 năm 2024 ABC-XYZ`

  Test `spokenText matches every golden case` duyệt cả tệp; `spokenText is idempotent` (`spokenText(spokenText(x)) === spokenText(x)` với mọi ca).
- [ ] **Bước 2:** `cd app && node --test server/speech.test.js` → hỏng vì chưa có hàm.
- [ ] **Bước 3: Viết `spokenText`.** Bảng loại: NĐ Nghị định, TT Thông tư, NQ Nghị quyết, QĐ Quyết định, VBHN văn bản hợp nhất; bảng cơ quan: CP Chính phủ, TTg Thủ tướng Chính phủ, BTP Bộ Tư pháp, BTC Bộ Tài chính, BCA Bộ Công an, BNV Bộ Nội vụ, HĐND Hội đồng nhân dân, `QH(\d+)` Quốc hội khoá $1. Có tên loại đứng ngay trước số hiệu thì không lặp tên loại.
- [ ] **Bước 4:** test qua; `npm run lint` sạch.
- [ ] **Bước 5: Commit** `feat: turn checked answers into words fit to be read aloud`.

### Việc 5: Câu đọc kèm vị trí

**Tệp:** sửa `app/server/speech.js`, `app/server/speech.test.js`

**Giao diện:**
- Tạo ra: `splitSentences(text: string): Array<{ start: number, end: number }>`, vị trí theo chỉ số chuỗi JS trong `text` gốc (đang hiện). Câu ≤ 256 ký tự (tách tiếp ở dấu phẩy), câu đầu ≤ khoảng 80 ký tự nếu có dấu phẩy, tối đa 10 câu (câu thứ 10 gộp phần còn lại, vẫn ≤ 256 bằng cách cắt ở dấu phẩy cuối; không đọc phần vượt), bỏ câu chỉ có khoảng trắng hoặc dấu câu.

- [ ] **Bước 1: Test hỏng trước:**
  - `splits at full stops and keeps offsets`: `'Bạn đang hỏi về Phường Sài Gòn. Lệ phí là 50.000 đồng.'` → hai đoạn; `text.slice(start, end).trim()` lần lượt là hai câu (dấu chấm trong `50.000` không tách).
  - `keeps offsets for decomposed Vietnamese`: cùng câu ở dạng `normalize('NFD')`, `slice` vẫn ra đúng câu.
  - `splits a long first sentence at a comma`: câu đầu 120 ký tự có dấu phẩy ở ký tự 60 → đoạn đầu kết thúc ở dấu phẩy đó.
  - `caps a sentence at 256 characters` và `caps at 10 sentences`.
  - `ignores bracketed markers when splitting`: `'Cần tờ khai [1]. Nộp tại phường [2].'` → hai đoạn.
- [ ] **Bước 2:** chạy, hỏng. **Bước 3:** viết. **Bước 4:** qua.
- [ ] **Bước 5: Commit** `feat: split answers into sentences to read, with their place in the text`.

### Việc 6: Mã lời đọc

**Tệp:** tạo `app/server/speechToken.js`, `app/server/speechToken.test.js`

**Giao diện:**
- Tạo ra: `createSigner({ key?: Buffer, now?: () => number, ttlMs = 86_400_000 }) → { sign(spoken: string): string, verify(token: string): string | null }`. Mã = `base64url(JSON { t, e })` + `.` + `base64url(HMAC-SHA256(key, phần đầu))`; `key` mặc định `crypto.randomBytes(32)`; so chữ ký bằng `crypto.timingSafeEqual`. Tạo ra thêm `speechFor(text: string, signer) → Array<{ start, end, token }>` (tách bằng `splitSentences`, ký `spokenText` của từng đoạn, bỏ đoạn có lời đọc rỗng), đặt trong `speech.js`.

- [ ] **Bước 1: Test hỏng trước:** `verify(sign(x)) === x`; mã có phần chữ bị sửa một ký tự → `null`; phần chữ của mã A ghép chữ ký của mã B → `null`; mã của signer khác khoá → `null`; `now` vượt `e` → `null`; chuỗi rác, rỗng, quá 2000 ký tự → `null` (không ném lỗi); `speechFor('Lệ phí 50.000 đồng [1].', s)` trả một phần tử, `verify(token)` là `spokenText` tương ứng (không còn `[1]`).
- [ ] **Bước 2–4:** chạy hỏng, viết, chạy qua.
- [ ] **Bước 5: Commit** `feat: sign each sentence to read so only checked text can be spoken`.

### Việc 7: Đọc một câu đã kiểm (`tts.js`)

**Tệp:**
- Tạo: `app/server/tts.js`, `app/server/tts.test.js`
- Sửa: `app/server/llmQueue.js` và test của nó (tuỳ chọn mỗi việc), `app/server/voice.js` (`transcribe` nhận tuỳ chọn)

**Giao diện:**
- Sửa: `createQueue(limit, maxWaiting, maxWaitMs)` trả `enqueue(fn, { first?: boolean, signal?: AbortSignal } = {})`: `first` đưa việc lên đầu hàng; `signal` bị huỷ khi đang chờ thì bỏ khỏi hàng và reject `AbortError`; việc đã chạy không bị cắt. Gọi cũ `enqueue(fn)` không đổi.
- Sửa: `asr.transcribe(wav, { first } = {})` chuyển `first` cho hàng `asr`.
- Tạo ra: `matchesSpeech(heard: string, expected: string, maxWer: number): boolean` (hàm thuần): viết thường, bỏ dấu câu, tách từ; qua khi dãy từ chỉ số (spec mục 8: không, một, hai, ba, bốn, năm, sáu, bảy, tám, chín, mười, mươi, mốt, lăm, tư, trăm, nghìn, ngàn, triệu, tỷ, linh, lẻ, phẩy) bằng nhau **và** tỉ lệ lỗi từ (khoảng cách sửa theo từ chia số từ của `expected`) ≤ `maxWer`. Lưu ý "năm" vừa là số vừa là "năm" (year): cả hai phía cùng tính, nên vẫn so được.
- Tạo ra: `pcm48to16(pcm: Buffer): Buffer` (trung bình mỗi 3 mẫu).
- Tạo ra: `createTts({ url, fetch, enqueue, asr, maxWer, retries, cacheBytes = 20_000_000 }) → { available(): Promise<boolean>, say(spoken: string, { signal }): Promise<Buffer>, warm(fixed: string[]): Promise<void> }`.
  - `say`: tra LRU theo `sha256(spoken)`; không có thì trong hàng `tts` (đơn vị là một câu, `signal` chuyển vào hàng): `POST /normalize` lấy `expected`, `POST /speak` lấy PCM; ngoài hàng: `asr.transcribe(wavFromPcm(pcm48to16(pcm)), { first: true })`; `matchesSpeech` không qua thì thử lại tối đa `retries` lần; vẫn không qua → `HttpError(422, 'Câu này mời bạn đọc trên màn hình')`. `tts` lỗi hoặc hết giờ → `HttpError(503, 'Máy đọc đang bận, mời bạn đọc trên màn hình')`. `asr` trả 422 (im lặng) tính là trượt kiểm.
  - `available()`: như `asr.available()` (cache 30 giây).
  - `warm(fixed)`: `say` từng câu và đánh dấu giữ cố định trong LRU (không bị đẩy ra). Gọi lúc khởi động khi cả `asr` và `tts` sẵn sàng, thử lại mỗi 30 giây cho tới khi xong.
  - Xuất `tts = createTts({ url: process.env.TTS_URL ?? 'http://tts:8080', enqueue: createQueue(env('TTS_CONCURRENCY', 1), 50, env('VOICE_MAX_WAIT_SECONDS', 30) * 1000), asr, maxWer: Number(process.env.TTS_VERIFY_MAX_WER ?? 0.15), retries: Number(process.env.TTS_RETRIES ?? 2) })`.
  - Ghi log mỗi câu trượt kiểm: `{ kind: 'speech-rejected', words, wer }`, không ghi lời đọc.

- [ ] **Bước 1: Test hỏng trước** (stub `fetch` và `asr`):
  - `createQueue`: `first` chạy trước việc đến trước; huỷ `signal` lúc chờ → reject, việc không chạy; huỷ lúc đã chạy → việc chạy xong.
  - `matchesSpeech`: `('lệ phí là năm trăm nghìn đồng', 'lệ phí là năm mươi nghìn đồng')` → `false`; câu khác một từ thường trong 10 từ → `true`; khác 2 từ trong 10 → `false` với `0.15`; `('', 'một')` → `false`.
  - `say` trả PCM khi ASR nghe khớp; nghe sai hai lần rồi khớp → gọi `/speak` 3 lần, trả PCM; sai 3 lần → 422 sau đúng 3 lần `/speak`; `tts` 500 → 503; câu đã nói lần hai → không gọi `/speak` (LRU); câu `warm` vẫn còn sau khi LRU đầy câu khác.
- [ ] **Bước 2–4:** chạy hỏng, viết, chạy qua.
- [ ] **Bước 5: Commit** riêng: `feat: let a queued job go first or be cancelled while it waits`, `feat: read a sentence aloud only after speech recognition hears it back the same`.

### Việc 8: Route và câu server dựng

**Tệp:**
- Sửa: `app/server/assistant.js` (thêm `text` cho `choose-ward`, `ask-district`), `app/server/routes/public.js`, `app/server/routes/voice.js`, `app/server/index.js` (`tts` trong `deps`, `warm` lúc khởi động, cho phép trường `speech` đi trong thân lỗi), `app/web/app/(main)/page.js` (chỉ phần hiện câu của `choose-ward`/`ask-district`), `scripts/e2e.sh`, test của các route
- Tạo: không

**Giao diện:**
- `ask()` trả thêm `text` cho `choose-ward` (ví dụ `Phường Bến Nghé (Quận 1) nay thuộc nhiều phường/xã mới: Phường Sài Gòn, Phường Tân Định. Bạn hỏi về nơi nào?`; không có `old` thì `Tên này trùng nhiều phường/xã: … Bạn hỏi về nơi nào?`) và `ask-district` (`Có nhiều “X”. Bạn hỏi về quận/huyện nào: Quận 1, Quận 3?` cộng `Phường mới cùng tên: …` nếu có).
- `POST /public/ask` thêm `speech: speechFor(result.text, signer)` cho mọi kết quả có `text`. 503 của hàng LLM: thân `{ message, speech }` với `speech` của câu bận.
- `GET /public/speech/:token` (rate limit 60/phút): `verify` → `null` thì 404 `Câu này đã hết hạn nghe lại, bạn hỏi lại nhé`; không `speak` thì 503; còn lại `tts.say(spoken, { signal })`, `signal` huỷ khi client đóng kết nối; trả `audio/L16;rate=48000;channels=1`, `Cache-Control: no-store`.
- `GET /public/voice` → `{ asr, tts, speak: asr && tts }`.
- Câu cố định đưa vào `warm`: `REFERRAL` và câu bận `Hệ thống đang bận, vui lòng thử lại sau ít phút` (đã ở `llmQueue.js`).

- [ ] **Bước 1: Test hỏng trước** qua `buildApp(deps)` với `tts`, `asr` stub:
  - câu trả lời qua kiểm có `speech` không rỗng, `text.slice(start,end)` đúng câu; kết quả `referred` có `speech` đọc `REFERRAL`; `choose-ward` có `text` và `speech`.
  - câu trượt `grounded` (đã thành `referred`) không có `speech` của câu mô hình.
  - `GET /public/speech/<mã hợp lệ>` → 200, `content-type` L16; mã sửa → 404, `tts.say` không được gọi; không có route nào nhận chữ (`POST /public/speech` → 404).
  - `tts.say` ném 422 → 422 kèm thông điệp tiếng Việt; ném 503 → 503.
  - `/public/voice` với `asr` sập → `speak: false`.
  - 503 của `/public/ask` khi hàng LLM đầy có `speech`.
- [ ] **Bước 2–4:** chạy hỏng, viết, chạy qua. `page.js`: `choose-ward`/`ask-district` hiện `r.text` thay cho câu đang tự ghép, giữ nguyên các nút.
- [ ] **Bước 5:** `e2e.sh`: khi `speak` là true: lấy một câu trả lời thật, gọi `/public/speech` câu đầu → 200, đo và in thời gian (`speech: first sentence in X s`, chỉ ghi, không làm hỏng); mã sửa → 404; `POST /public/speech` → 404; chạy `scripts/voice-roundtrip.sh`; phần nhận dạng câu mẫu dùng `app/eval/audio/khai-sinh.wav` nếu có, không thì dùng round-trip và in `ok   voice: sample recognised (synthetic voice, not a real recording)`. Thêm bước kiểm ca vàng qua `/normalize` của `tts`: mỗi `spoken` của `speech-cases.json` qua `sea-g2p` không còn ký tự `/` và không chứa "tháng" khi ca gốc là số hiệu văn bản.
- [ ] **Bước 6: Kiểm** `npm test`, `npm run lint`, `reuse lint`, `./scripts/e2e.sh` (Linux) hoặc ghi rõ trong PR là chưa chạy được trên macOS và đã chạy tay các lệnh `curl` tương ứng.
- [ ] **Bước 7: Commit** riêng: `feat: build the ward choice sentences on the server so they can be read`, `feat: return signed sentences to read with every answer`, `feat: add the route that reads one checked sentence`, `test: check reading aloud in e2e.sh`. CHANGELOG `[Unreleased]`.

Mở PR 2, chờ CI (`ci` và `voice`), để người dùng merge.

---

## PR 3: `feat/nut-doc-to`

### Việc 9: Trình phát (`player.js`)

**Tệp:** tạo `app/web/lib/player.js`, `app/web/lib/player.test.js`

**Giao diện:**
- Tạo ra: `pcmToFloat(buf: ArrayBuffer): Float32Array` (Int16 LE → [-1, 1]).
- Tạo ra: `createPlayer({ fetch = globalThis.fetch, AudioContext = globalThis.AudioContext }) → { unlock(): void, play(items: Array<{ token }>, on: { sentence(i), skip(i, message), state(s) }): void, pause(), resume(), stop(), output: GainNode | null }`.
  - Một `AudioContext` phát riêng (không dùng chung với micro), tạo lười trong `unlock()`; `unlock()` gọi trong mọi cú chạm Gửi, micro, Đọc to, chọn phường.
  - `play`: dừng lượt cũ; lần lượt `fetch('/public/speech/' + token, { signal })`, đọc `arrayBuffer`, tạo `AudioBuffer` 48 kHz, nối `BufferSource → output (GainNode) → destination`, xếp lịch nối tiếp câu trước; tải trước câu kế khi câu hiện tại bắt đầu phát. 422 hoặc 503 → `skip(i, message từ thân)` rồi sang câu kế; 404 → `skip` với thông điệp hết hạn và dừng lượt.
  - `state` một trong `preparing | playing | paused | idle | blocked`. `blocked` khi context vẫn `suspended` lúc định phát (iOS chặn).
  - `pause`/`resume` dùng `ctx.suspend()`/`ctx.resume()`; `stop` huỷ mọi `fetch`, dừng mọi source, về `idle`.
  - `output` là chỗ lát 4 cắm `AnalyserNode`.

- [ ] **Bước 1: Test hỏng trước** (`node --test`, `fetch` và `AudioContext` giả): `pcmToFloat` của `[0, 32767, -32768]` → `[0, ~1, -1]`; `play` gọi `fetch` câu 1 rồi câu 2 trước khi câu 1 phát xong; 422 ở câu 2 → `skip(1, 'Câu này mời bạn đọc trên màn hình')` và vẫn tải câu 3; `stop()` huỷ `fetch` đang chạy (signal aborted) và không gọi `sentence` nữa; context `suspended` → `state('blocked')`.
- [ ] **Bước 2–4:** chạy hỏng, viết, chạy qua.
- [ ] **Bước 5: Commit** `feat: play checked sentences one after another in the browser`.

### Việc 10: Điều khiển đọc to trong Hỏi đáp

**Tệp:**
- Tạo: `app/web/components/ReadAloud.js`, `app/web/lib/autoRead.js`, `app/web/lib/autoRead.test.js`
- Sửa: `app/web/app/(main)/page.js`, `app/web/components/MicButton.js` (chỉ báo cho trang biết có chữ cuối, đã có `onText(text, true)`, không đổi context), `app/web/app/globals.css`

**Giao diện:**
- `autoRead.js`: `readMode(): 'voice' | 'always' | 'off'` và `saveReadMode(mode)`, khoá `vnegov.readMode`, mặc định `'voice'`, bọc `try/catch`; `shouldAutoRead(mode, askedByVoice): boolean`.
- `ReadAloud({ text, speech, player, active, onActivate })`: hàng điều khiển và chữ sáng (spec mục 10). Chữ: Nghỉ `Đọc to`; đang đọc `Tạm dừng`, `Dừng`, trạng thái `Đang đọc câu {i}/{n}`; tạm dừng `Tiếp tục`, `Dừng`; chuẩn bị `Đang chuẩn bị giọng đọc…`; bị chặn `Bấm Đọc to để nghe`; câu bị bỏ: ghi chú `Câu này mời bạn đọc trên màn hình` cạnh câu đó. Câu đang đọc bọc `<mark className="reading">`, nền `var(--info-50)`, không `transition`, không `aria-live`.
- `page.js`: trạng thái `askedByVoice` bật khi `MicButton` gửi chữ cuối, tắt khi ô hỏi về rỗng (đã gửi hoặc xoá hết); tin nhắn bot lưu `askedByVoice` của câu hỏi; lượt chọn phường/quận mang theo giá trị của câu gốc. Khi có câu trả lời mới và `shouldAutoRead(...)` thì phát. Chạm micro, gửi câu mới, rời trang (`useEffect` cleanup) hoặc Esc → `player.stop()`. Một lúc chỉ một `ReadAloud` đang phát. Chip `Tự đọc: Khi hỏi bằng giọng ▾` (`<select>` có nhãn, ba lựa chọn `Khi hỏi bằng giọng`, `Luôn luôn`, `Không`) cạnh ô hỏi, chỉ hiện khi `speak`.
- Thiếu token CSS `--info-50` trong `globals.css` thì thêm đúng tên và giá trị trong `DESIGN.md`.

- [ ] **Bước 1: Test hỏng trước** `autoRead.test.js`: mặc định `'voice'`; `localStorage` ném lỗi → vẫn `'voice'`, `saveReadMode` không ném; `shouldAutoRead('voice', true) === true`, `('voice', false) === false`, `('always', false) === true`, `('off', true) === false`.
- [ ] **Bước 2–4:** chạy hỏng, viết, chạy qua; `npm run lint` (không import `server/`).
- [ ] **Bước 5: Commit** riêng: `feat: add read aloud controls that light up the sentence being read`, `feat: read answers aloud on their own when the question was spoken`.

### Việc 11: Kiểm trình duyệt thật và hoàn tất

- [ ] **Bước 1:** dựng stack (`LLM_URL=http://ollama:11434/v1` nếu cần trợ lý trong Docker). Chromium ở 390px và 1280px: hỏi bằng micro → câu trả lời tự đọc, câu đang đọc sáng, trạng thái đúng số câu; hỏi gõ → chỉ hiện `Đọc to`; Tạm dừng/Tiếp tục/Dừng; Esc dừng; bấm micro giữa lúc đọc → tiếng tắt ngay; chuyển sang trang khác giữa lúc đọc → tiếng tắt, tab Network không còn request `/public/speech` đang chạy; `docker compose stop tts` → sau tối đa 30 giây tải lại trang thì không còn nút đọc to, chữ vẫn đủ; `prefers-reduced-motion` (DevTools) → không có chuyển tiếp.
- [ ] **Bước 2:** iPhone (Safari) qua `http://<IP LAN>:8000`: hỏi gõ rồi bấm `Đọc to` → nghe được; bật `Luôn luôn`, bấm Gửi → tự đọc hoặc hiện `Bấm Đọc to để nghe`, không im lặng. Micro trên điện thoại cần HTTPS nên không kiểm ở đây.
- [ ] **Bước 3:** checklist `DESIGN.md` (vùng chạm ≥ 44px, focus ring, trạng thái có chữ và biểu tượng, không cuộn ngang). Ghi kết quả vào mô tả PR, kèm thiết bị và trình duyệt đã thử, những gì chưa thử được.
- [ ] **Bước 4:** CHANGELOG `[Unreleased]`, `docs/architecture.md` (đường đọc to), README (cách dùng đọc to, giới hạn đã biết). Commit `docs: describe reading answers aloud`.

Mở PR 3, chờ CI, để người dùng merge. Sau đó cập nhật memory và chuyển sang lát 3b (`feat/tu-khoa-giong-noi`).
