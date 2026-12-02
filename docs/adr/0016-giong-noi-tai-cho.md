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
# ADR 0016: Nhận và đọc giọng nói tiếng Việt chạy tại chỗ

Trạng thái: chấp nhận

## Bối cảnh

M08 cho người dân nói câu hỏi và nghe câu trả lời. Giọng nói của dân không được gửi ra dịch vụ nước ngoài, nên nhận giọng nói (ASR) và đọc chữ (TTS) phải chạy trên máy của đội. Mô hình, mã chạy **và dữ liệu huấn luyện** phải được kiểm giấy phép từ nguồn gốc. Lệnh cài README (`./scripts/init-env.sh && docker compose up -d`) phải vẫn chạy trên máy sạch amd64 không GPU, và trên máy chủ arm64.

Thiết kế đầy đủ: [docs/design/2026-11-08-nguoi-dan-giong-noi-design.md](../design/2026-11-08-nguoi-dan-giong-noi-design.md).

## Quyết định

- **ASR: Gipformer 1.5** (g-group-ai-lab, MIT), một mô hình Zipformer transducer 68 triệu tham số cho tiếng Việt, bản int8 (73 MB). Chạy bằng **sherpa-onnx** (Apache-2.0) trong một dịch vụ Python nhỏ (`voice/asr/server.py`, `POST /transcribe` nhận WAV 16 kHz mono). Mô hình đứng đầu bảng so sánh của chính tác giả trên bộ thử hành chính công (lỗi từ 14,8% so với 41,5% của PhoWhisper-small và 34,8% của PhoWhisper-medium) và trên ba bộ thử tổng đài. Giải mã 2,4 giây âm thanh mất 19 ms trên CPU Mac arm64 (PhoWhisper-small qua whisper.cpp mất 2.800 ms cho cùng tệp), nên BFF giải mã lại toàn bộ âm thanh đã nghe mỗi nửa giây và người dùng thấy chữ hiện dần lúc nói.
- **Nhận trực tiếp qua WebSocket** (`GET /public/transcribe/live`, thư viện `@fastify/websocket`, MIT): trình duyệt gửi khung PCM 16 kHz; BFF gom lại và cứ 0,5 giây gửi về chữ của toàn bộ phần đã nghe (`partial`), rồi chữ cuối (`final`) khi người dùng dừng. Không dùng mô hình streaming thật vì mô hình streaming tiếng Việt tốt nhất (Zipformer-30M-RNNT-Streaming-6000h của hynt) mang giấy phép CC-BY-NC-ND, không thuộc OSI.
- **TTS: VieNeu-TTS v3 Turbo fp32** (Apache-2.0 cho cả mã và trọng số), chạy ONNX Runtime trên **CPU** trong dịch vụ `voice/tts/server.py` của dự án. Bản **Nano** là dự phòng cho máy yếu, chọn qua `TTS_MODEL`. Giọng có sẵn "Adam bựa" mặc định, đổi qua `TTS_VOICE`. Không dùng server có sẵn của `vieneu` (có `POST /v1/voices` để nhân bản giọng); không mở tính năng nhân bản giọng ra người dùng. *Sửa 08/11 sau spike: bản đầu của ADR này chọn Nano mặc định và cho rằng Turbo cần GPU, nhưng upstream nay chạy Turbo trên CPU và số đo bên dưới xác nhận.*
- **Mỗi câu đọc được Gipformer nghe lại trước khi phát**: dãy từ chỉ số phải khớp đúng và tỉ lệ lỗi từ ≤ 15%, nếu không thì sinh lại; vẫn sai thì không phát câu đó. Vắng `asr` thì tắt đọc to. Chi tiết: [thiết kế lát 3](../design/2026-11-08-doc-to-design.md).
- Hai dịch vụ `asr`, `tts` **bật sẵn**, chỉ nghe trong mạng Docker, không mở cổng ra máy chủ. GPU là overlay; `compose.no-voice.yml` tắt cả hai. Ảnh build từ Dockerfile trong repo, phiên bản ghim.
- BFF gọi hai dịch vụ qua hai hàng đợi riêng (`createQueue` của `app/server/llmQueue.js`), tách khỏi hàng LLM. TTS chỉ đọc văn bản server đã giữ sau kiểm tra trích dẫn và con số (spec mục 4); không có endpoint đọc chữ tùy ý.

## Phương án đã cân nhắc

| Ứng viên | Giấy phép (kiểm upstream 08/11/2026) | Kết luận |
|---|---|---|
| PhoWhisper small / medium / large (VinAI) | BSD-3-Clause | **Bỏ sau khi thử**: bản đầu của lát này dùng PhoWhisper-small qua whisper.cpp, người dùng thấy chưa chính xác và chậm (đợi hết câu mới ra chữ). Bảng so sánh của Gipformer cho thấy cả bản medium và large cũng kém xa trên hành chính công |
| Whisper large-v3 / large-v3-turbo (OpenAI), faster-whisper | MIT | Không dùng: tiếng Việt kém PhoWhisper, và Whisper không hợp để giải mã lặp lại mỗi nửa giây |
| hynt Zipformer-30M-RNNT (streaming và không streaming) | CC-BY-NC-ND-4.0 | **Loại**: không thuộc OSI |
| zzasdf `viet_iter3_pseudo_label` (Zipformer) | Apache-2.0 | Chưa so sánh được: không có số đo trong cùng bảng; giữ làm phương án dự phòng |
| NVIDIA parakeet-ctc-0.6b-Vietnamese, Qwen3-ASR | Giấy phép NVIDIA / Apache-2.0 | Nặng hơn nhiều (600 triệu đến 1,7 tỷ tham số) mà kém Gipformer trên hành chính công |
| Piper `vi_VN-vais1000-medium` | Kho giọng MIT; dữ liệu VAIS-1000 CC-BY-4.0 | **Loại**: thẻ mô hình ghi tinh chỉnh từ giọng `lessac`, mà dữ liệu Blizzard 2013 của `lessac` chỉ cho mục đích nghiên cứu (rhasspy/piper discussion #271) |
| Piper `vi_VN-vivos-x_low` | Dữ liệu VIVOS CC BY-NC-SA | **Loại**: không cho thương mại |
| Piper bản mới (`OHF-Voice/piper1-gpl`) | GPL-3.0 (do espeak-ng) | Không cần, vì giọng tiếng Việt đã loại ở trên |
| MMS-TTS (Meta), F5-TTS tiếng Việt | CC-BY-NC | **Loại**: không phải OSI, không cho thương mại |
| XTTS (Coqui) | Coqui Public Model License | **Loại**: không phải OSI |
| Tự huấn luyện từ VAIS-1000 | CC-BY-4.0 | Nguồn sạch nhất nhưng chỉ khoảng 1000 câu; huấn luyện từ đầu tốn nhiều ngày, chất lượng không chắc |
| Web Speech API của trình duyệt | Không phải mã mở; nhận giọng trên Chrome gửi âm thanh ra máy chủ Google | **Loại**: trái yêu cầu chạy tại chỗ |

## Giấy phép

- Gipformer 1.5: MIT (thẻ mô hình `g-group-ai-lab/gipformer1.5-68M-rnnt` và kho `ggroup-ai-lab/gipformer`). sherpa-onnx và sherpa-onnx-core 2.0.1: Apache-2.0 (siêu dữ liệu PyPI và tệp LICENSE của dự án). NumPy 2.3.5: BSD-3-Clause.
- VieNeu-TTS: Apache-2.0 (kho `pnnbao97/VieNeu-TTS` và trang mô hình `pnnbao-ump/VieNeu-TTS-v3-*`; gói `vieneu` 3.8.3 trên PyPI). Bộ chuyển chữ sang âm vị `sea-g2p` 0.10.0: Apache-2.0 (tệp LICENSE trong gói). `vieneu` kéo theo `soxr` (LGPL-2.1-or-later, thuộc OSI, chỉ liên kết động, không sửa mã) và `gradio` (không cần, nên cài `--no-deps` để bỏ); không cài `resemble-perth` (watermark). Bộ mã hoá âm thanh MOSS-Audio-Tokenizer-Nano: Apache-2.0. VieNeu không dùng espeak-ng nên không kéo theo GPL.
- **Nguồn gốc dữ liệu, ghi rõ:**
  - Gipformer: tác giả phát hành trọng số dưới MIT nhưng **không công bố bộ dữ liệu huấn luyện** (thẻ mô hình và README không nêu). Đây là điểm chưa kiểm được từ nguồn gốc; ghi lại để đội biết, và tác giả mô hình chịu trách nhiệm về giấy phép dữ liệu của mình. Nếu sau này phát hiện dữ liệu huấn luyện vi phạm thì đổi sang mô hình dự phòng qua `voice/asr/pins/`.
  - VieNeu-TTS v3 được huấn luyện từ đầu trên khoảng 10.000 giờ tiếng Việt và tiếng Anh. Quy trình thu thập không công khai, bộ dữ liệu `VieNeu-TTS-10k-ENVI` bị khoá truy cập. Tác giả phát hành trọng số dưới Apache-2.0.
- Đã ghim (`voice/asr/`): commit mô hình `dd9227d` cùng `sha256` của bốn tệp tải về (`pins/gipformer.sha256`); mọi gói Python (sherpa-onnx, sherpa-onnx-core, numpy) cài bằng `pip --require-hashes` với hash của từng bánh xe linux amd64 và arm64 (`requirements.txt`); ảnh nền `python:3.12.14-slim-bookworm`. Ghi ở `COPYRIGHT.md` và mục "Giấy phép" của README. VieNeu-TTS được ghim ở lát đọc to.

## Số đo (Mac arm64, CPU, Docker, 08/11/2026)

| Bản | RTF | Âm thanh đầu khi stream | RAM đỉnh |
|---|---|---|---|
| Turbo fp32, 48 kHz | 0,38 | 0,23 s | 1,9 GiB |
| Turbo int8 | 0,32 | 0,28 s | 1,3 GiB |
| Nano, 24 kHz | 0,17 | 0,88 s | 0,65 GiB |

Int8 bị bỏ: trên arm64 chỉ nhanh hơn 15%, và upstream cảnh báo méo tiếng trên CPU không có VNNI. Gipformer nghe lại âm thanh Turbo fp32 khớp từng chữ ở 10/10 câu thử, kể cả các con số; với Nano, nó bắt được những chỗ đọc sai. Chưa đo trên amd64 (job CI `voice` sẽ chứng minh) và máy chủ arm64 (lát 8).

## Hệ quả

- Đọc to cần khoảng 1,9 GiB RAM và sinh câu tuần tự trên CPU (`TTS_CONCURRENCY` 1, xếp hàng theo từng câu); nhiều người cùng nghe thì phải chờ. GPU ở lát 8.
- Nhận giọng nói chạy CPU, nhẹ (khoảng 200 MB RAM, giải mã vài giây âm thanh trong chưa đầy 0,1 giây trên Mac arm64), nên lệnh cài README chạy được cả khi không có GPU. Chưa đo trên máy chủ arm64 và chưa đo khi nhiều người nói cùng lúc; mỗi người nói tạo một lượt giải mã mỗi 0,5 giây qua hàng đợi `ASR_CONCURRENCY` (mặc định 1). Khi đo xong thì cập nhật ADR này và [ADR 0011](0011-arm64-va-mo-hinh.md).
- Mô hình ra chữ HOA không dấu câu; BFF đổi thành chữ thường, viết hoa chữ đầu. Tên riêng và từ chuyên môn có thể sai, nên người dùng luôn được sửa chữ trước khi gửi.
- Dịch vụ `asr` là mã Python của dự án (`voice/asr/server.py`, khoảng 70 dòng), không phải image có sẵn của bên thứ ba.
- Ảnh `asr` và `tts` làm lần tải và build đầu dài hơn. Máy yếu tắt được bằng `compose.no-voice.yml`; giao diện tự ẩn micro và nút đọc to khi vắng dịch vụ.
- Micro trên điện thoại chỉ chạy qua HTTPS. Không có HTTPS thì người dân vẫn gõ phím và vẫn nghe đọc to.
- Đổi mô hình là đổi biến môi trường và tệp ghim, không sửa mã. Mô hình mới phải qua lại bảng giấy phép ở trên.
