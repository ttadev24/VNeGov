<!--
============================================================================
VNeGov — Chính Quyền Số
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

M08 cho người dân nói câu hỏi và nghe câu trả lời. Giọng nói của dân không được gửi ra dịch vụ nước ngoài, nên nhận giọng nói (ASR) và đọc chữ (TTS) phải chạy trên máy của đội. Mô hình, mã chạy **và dữ liệu huấn luyện** phải được kiểm giấy phép từ nguồn gốc. Lệnh cài README (`./scripts/init-env.sh && docker compose up -d`) phải vẫn chạy trên máy sạch amd64 không GPU, và trên GX10 (arm64).

Thiết kế đầy đủ: [docs/design/2026-11-08-nguoi-dan-giong-noi-design.md](../design/2026-11-08-nguoi-dan-giong-noi-design.md).

## Quyết định

- **ASR: PhoWhisper** của VinAI (BSD-3-Clause), tinh chỉnh từ Whisper cho tiếng Việt (WER trên VIVOS: 4,97% bản medium, 6,33% bản small, theo trang dự án). Chạy bằng **whisper.cpp** (MIT), build từ tag ghim; PhoWhisper được chuyển sang ggml khi build ảnh, tệp kiểm `sha256sum`. Kích cỡ mô hình chọn qua `ASR_MODEL`.
- **TTS: VieNeu-TTS v3** (Apache-2.0 cho cả mã và trọng số). Mặc định bản **Nano** (ONNX, chạy CPU); bản **Turbo** bật qua overlay GPU. Chọn qua `TTS_MODEL`. Chỉ dùng giọng có sẵn; không mở tính năng nhân bản giọng ra người dùng.
- Hai dịch vụ `asr`, `tts` **bật sẵn**, chỉ nghe trong mạng Docker, không mở cổng ra máy chủ. GPU là overlay; `compose.no-voice.yml` tắt cả hai. Ảnh build từ Dockerfile trong repo, phiên bản ghim.
- BFF gọi hai dịch vụ qua hai hàng đợi riêng (`createQueue` của `app/server/llmQueue.js`), tách khỏi hàng LLM. TTS chỉ đọc văn bản server đã giữ sau kiểm tra trích dẫn và con số (spec mục 4); không có endpoint đọc chữ tùy ý.

## Phương án đã cân nhắc

| Ứng viên | Giấy phép (kiểm upstream 08/11/2026) | Kết luận |
|---|---|---|
| Whisper large-v3 / large-v3-turbo (OpenAI) | MIT | Dùng được; tiếng Việt kém PhoWhisper, nhất là giọng địa phương. Giữ làm phương án đổi qua `ASR_MODEL` |
| faster-whisper / CTranslate2 | MIT | Không có bánh xe CUDA cho aarch64; whisper.cpp chạy CPU cả hai kiến trúc |
| Piper `vi_VN-vais1000-medium` | Kho giọng MIT; dữ liệu VAIS-1000 CC-BY-4.0 | **Loại**: thẻ mô hình ghi tinh chỉnh từ giọng `lessac`, mà dữ liệu Blizzard 2013 của `lessac` chỉ cho mục đích nghiên cứu (rhasspy/piper discussion #271) |
| Piper `vi_VN-vivos-x_low` | Dữ liệu VIVOS CC BY-NC-SA | **Loại**: không cho thương mại |
| Piper bản mới (`OHF-Voice/piper1-gpl`) | GPL-3.0 (do espeak-ng) | Không cần, vì giọng tiếng Việt đã loại ở trên |
| MMS-TTS (Meta), F5-TTS tiếng Việt | CC-BY-NC | **Loại**: không phải OSI, không cho thương mại |
| XTTS (Coqui) | Coqui Public Model License | **Loại**: không phải OSI |
| Tự huấn luyện từ VAIS-1000 | CC-BY-4.0 | Nguồn sạch nhất nhưng chỉ khoảng 1000 câu; huấn luyện từ đầu tốn nhiều ngày, chất lượng không chắc |
| Web Speech API của trình duyệt | Không phải mã mở; nhận giọng trên Chrome gửi âm thanh ra máy chủ Google | **Loại**: trái yêu cầu chạy tại chỗ |

## Giấy phép

- PhoWhisper: BSD-3-Clause (kho `VinAIResearch/PhoWhisper` và trang mô hình `vinai/PhoWhisper-*`). Whisper gốc: MIT. whisper.cpp: MIT.
- VieNeu-TTS: Apache-2.0 (kho `pnnbao97/VieNeu-TTS` và trang mô hình `pnnbao-ump/VieNeu-TTS-v3-*`). Bộ chuyển chữ sang âm vị `sea-g2p`: Apache-2.0. Bộ mã hoá âm thanh MOSS-Audio-Tokenizer-Nano: Apache-2.0. VieNeu không dùng espeak-ng nên không kéo theo GPL.
- **Nguồn gốc dữ liệu, ghi rõ:**
  - PhoWhisper được tinh chỉnh trên 844 giờ từ bốn nguồn: phần tiếng Việt của Common Voice 14 (CC0), VIVOS (CC BY-NC-SA), VLSP 2020 và dữ liệu riêng của VinAI (bài báo arXiv 2406.02555). Trọng số được phát hành dưới BSD-3-Clause; dự án dùng trọng số, không phân phối dữ liệu.
  - VieNeu-TTS v3 được huấn luyện từ đầu trên khoảng 10.000 giờ tiếng Việt và tiếng Anh. Quy trình thu thập không công khai, bộ dữ liệu `VieNeu-TTS-10k-ENVI` bị khoá truy cập. Tác giả phát hành trọng số dưới Apache-2.0.
- Đã ghim ở lát nhận giọng nói (`voice/asr/Dockerfile`, `voice/asr/pins/small.*`): whisper.cpp v1.9.5 (commit `d1be6fd`, Dockerfile kiểm `git rev-parse`), PhoWhisper-small commit `a86b604` cùng `sha256` của bốn tệp tải về, bảng bộ lọc mel của openai/whisper commit `8609812` kèm `sha256`. Bước chuyển sang ggml dùng PyTorch 2.9.1 (CPU), Transformers 4.57.6, NumPy 2.3.5 chỉ ở tầng build, không nằm trong ảnh chạy. Gói Python ghim theo phiên bản, chưa ghim `sha256` từng bánh xe. Ghi ở `COPYRIGHT.md` và mục "Giấy phép" của README. VieNeu-TTS được ghim ở lát đọc to.

## Hệ quả

- Nhận và đọc đều chạy CPU khi không có GPU: chậm hơn nhưng lệnh cài README vẫn chạy. Độ trễ và RAM trên GX10 chưa đo; mặc định thận trọng (Nano, concurrency 1). Khi đo xong thì cập nhật ADR này và [ADR 0011](0011-arm64-va-mo-hinh.md).
- Ảnh `asr` và `tts` làm lần tải và build đầu dài hơn. Máy yếu tắt được bằng `compose.no-voice.yml`; giao diện tự ẩn micro và nút đọc to khi vắng dịch vụ.
- Micro trên điện thoại chỉ chạy qua HTTPS. Không có HTTPS thì người dân vẫn gõ phím và vẫn nghe đọc to.
- Đổi mô hình là đổi biến môi trường và tệp ghim, không sửa mã. Mô hình mới phải qua lại bảng giấy phép ở trên.
