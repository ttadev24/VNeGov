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
# voice — Nhận giọng nói và đọc to tiếng Việt, chạy tại chỗ

Hai dịch vụ HTTP nhỏ viết bằng Python, chạy bằng CPU. `asr` (`services/voice/asr/`) đổi giọng nói thành chữ bằng Gipformer 1.5 trên sherpa-onnx. `tts` (`services/voice/tts/`) đọc to câu trả lời bằng VieNeu-TTS v3 Turbo, bản Nano là dự phòng, trên onnxruntime. Mô hình nằm sẵn trong ảnh, nên giọng nói của người dân không rời máy.

## Vị trí trong hệ thống

- Tầng 2. Dịch vụ `asr` và `tts` khai trong [`app/compose.yml`](../../app/compose.yml), bật sẵn, chỉ nghe trong mạng Docker ở cổng 8080. [`compose.no-voice.yml`](../../compose.no-voice.yml) tắt cả hai.
- Chỉ BFF gọi hai dịch vụ: `app/server/voice.js` gọi `asr`, `app/server/tts.js` gọi `tts`. Mỗi bên có hàng đợi riêng, tách khỏi hàng LLM.
- `app` không chờ hai dịch vụ này. Thiếu `asr` thì ô hỏi không có micro. Thiếu `tts` hoặc `asr` thì không đọc to, vì BFF cho `asr` nghe lại mỗi câu trước khi phát.
- API của `asr`: `POST /transcribe`, thân là WAV 16 kHz mono 16-bit (tối đa 2 000 000 byte), trả `{"text": "..."}`; `GET /` trả 200.
- API của `tts`: `POST /speak` với `{"text": "..."}` (tối đa 400 ký tự), trả PCM 16-bit mono 48 kHz (`audio/L16;rate=48000;channels=1`); `POST /normalize` trả chữ mà `sea-g2p` đọc ra; `GET /` trả mô hình và giọng khi mô hình đã nạp.
- Quyết định: [ADR 0016: Nhận và đọc giọng nói tiếng Việt chạy tại chỗ](../../docs/adr/0016-giong-noi-tai-cho.md).

## Cấu trúc

| Tệp | Việc của nó |
|---|---|
| `asr/server.py` | Máy chủ HTTP, giải mã mỗi lần một đoạn âm thanh |
| `asr/Dockerfile`, `asr/pins/gipformer.sha256` | Tải bốn tệp mô hình Gipformer theo commit và kiểm `sha256` |
| `tts/server.py` | Máy chủ HTTP, nạp mô hình theo `TTS_MODEL`, sinh mỗi lần một câu |
| `tts/Dockerfile`, `tts/pins/models.sha256` | Tải mô hình Turbo, Nano và codec theo commit, kiểm `sha256`, chạy với `HF_HUB_OFFLINE=1` |
| `asr/requirements.txt`, `tts/requirements.txt` | Gói Python, ghim phiên bản và `sha256` |

## Chạy và kiểm thử

Các lệnh chạy từ thư mục gốc của repo. Hai dịch vụ không có test đơn vị.

Trên stack đang chạy, `./scripts/smoke.sh` kiểm `asr` và `tts` báo `healthy` (bỏ qua nếu chúng không chạy).

`./scripts/voice-roundtrip.sh <tts-container> <asr-container>` cho `tts` đọc câu «Đăng ký khai sinh cần giấy tờ gì» rồi cho `asr` nghe lại; đạt khi chữ nghe được có «khai sinh». Hai container phải cùng một mạng Docker. Chạy riêng, không cần stack:

```bash
docker network create voice
docker build -t voice-asr services/voice/asr
docker build -t voice-tts services/voice/tts
docker run -d --network voice --name voice-asr voice-asr
docker run -d --network voice --name voice-tts voice-tts
```

Chờ cả hai báo `healthy` (`docker inspect -f '{{.State.Health.Status}}' voice-asr voice-tts`), rồi chạy `./scripts/voice-roundtrip.sh voice-tts voice-asr`.

## Cấu hình

Dịch vụ đọc:

- `asr`: `ASR_THREADS` (số luồng CPU, `4`).
- `tts`: `TTS_MODEL` (`turbo` hoặc `nano`), `TTS_VOICE` (trống thì dùng giọng mặc định của mô hình), `TTS_THREADS` (`4`). Giá trị không hợp lệ thì dịch vụ không khởi động.

`ASR_MEM_LIMIT` (`1g`) và `TTS_MEM_LIMIT` (`3g`) là giới hạn bộ nhớ của container trong compose. Phía BFF: `ASR_URL`, `ASR_CONCURRENCY`, `VOICE_MAX_WAIT_SECONDS`, `TTS_URL`, `TTS_CONCURRENCY`, `TTS_VERIFY_MAX_WER`, `TTS_RETRIES`, `VOICE_ENABLED`. Ý nghĩa và giá trị mặc định: mục [Cấu hình](../../README.md#cấu-hình) của README.

## Xem thêm

- [Cài đặt và cấu hình: Mô hình AI](../../docs/guides/cai-dat-va-cau-hinh.md#mô-hình-ai)
- [Kiến trúc: Luồng một câu hỏi](../../docs/architecture.md#luồng-một-câu-hỏi), đoạn Nhận giọng nói và Đọc to
- [CONTRIBUTING.md](../../CONTRIBUTING.md)
