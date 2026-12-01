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
# Thiết kế M08 lát 3: Đọc to câu trả lời

Trạng thái: đã duyệt. Ngày 08/11/2026. Người làm: toilact. Thiết kế mẹ: [M08 Người dân và giọng nói](2026-11-08-nguoi-dan-giong-noi-design.md) (mục 4, 5, 12). ADR: [0016 giọng nói tại chỗ](../adr/0016-giong-noi-tai-cho.md).

Quy ước: mục ghi *(người viết)* là quyết định của người viết thiết kế; còn lại do người dùng chốt trong buổi phỏng vấn 08/11.

## 1. Ý định

Người dân hỏi bằng giọng thì nghe câu trả lời bằng giọng. Hệ thống chỉ nói điều đã kiểm: câu trả lời đã qua kiểm trích dẫn và con số, và lời đọc ra đã được máy nghe lại để chắc là đọc đúng. Đọc sai một con số trong giấy tờ hành chính là lỗi nặng, và lời đã nói không rút lại được.

## 2. Mục tiêu, ngoài phạm vi, điều không được xảy ra

Mục tiêu:

- Đọc to mọi câu bong bóng trả lời đang nói (mục 5), tiếng đầu tiên ra sau khoảng 1–1,5 giây kể từ lúc có câu trả lời.
- Số hiệu văn bản, tiền, ngày, mã được đọc đúng cách cán bộ đọc.
- Chữ sáng theo câu đang đọc; có Đọc to, Tạm dừng, Tiếp tục, Dừng.
- Chạy CPU trên amd64 và arm64 bằng lệnh cài README; CI chứng minh bản amd64.
- Để sẵn đường âm thanh cho khẩu hình của nhân vật 3D (lát 4), không làm nhân vật ở lát này.

Ngoài phạm vi lát này: nhân vật 3D (lát 4), chế độ người cao tuổi (lát 6), từ khoá ưu tiên cho ASR (lát 3b), GPU và đo GX10 (lát 8), nén Opus.

Điều không được xảy ra:

- Hệ thống nói một câu chưa qua `validateCitations` và `grounded`, hoặc nói một lời mà ASR nghe lại không khớp.
- Có đường đọc chữ tùy ý, hoặc đường nhân bản giọng.
- Âm thanh tự phát khi người dùng không chờ (câu hỏi gõ phím ở chế độ mặc định).
- Đọc to hỏng làm hỏng phần chữ: chữ và trích dẫn luôn hiện đủ.

## 3. Số đo spike (Mac arm64, CPU, Docker, `vieneu` 3.8.3, 08/11)

| Bản | RTF | Âm thanh đầu khi stream | RAM đỉnh | Tải về |
|---|---|---|---|---|
| **Turbo fp32**, 48 kHz | 0,38 | 0,23 s (từng khung) | 1,9 GiB | 453 MB |
| Turbo int8 | 0,32 | 0,28 s | 1,3 GiB | 158 MB |
| Nano, 24 kHz | 0,17 | 0,88 s (cả đoạn) | 0,65 GiB | 282 MB |

RTF là thời gian sinh chia độ dài âm thanh. Gipformer nghe lại âm thanh của Turbo fp32 khớp từng chữ ở cả 10 câu thử, kể cả mọi con số (20–40 ms mỗi câu); với Nano, nó bắt được các chỗ đọc sai ("bến nhớ", "từ từ từng ngày"). onnxruntime từ chối nạp mô hình qua symlink của cache Hugging Face: ảnh phải tải mô hình vào thư mục thường.

## 4. Quyết định

| # | Quyết định |
|---|---|
| Q1 | Mô hình mặc định **VieNeu-TTS v3 Turbo fp32** (ONNX, CPU). **Nano** là dự phòng cho máy yếu qua `TTS_MODEL=nano`. Bỏ int8: trên arm64 chỉ nhanh hơn 15%, mà upstream cảnh báo méo tiếng trên CPU không có VNNI. |
| Q2 | Giọng mặc định **Adam bựa** (nam, miền Bắc, tự nhiên), đổi theo instance qua `TTS_VOICE`, chỉ nhận tên trong danh sách giọng có sẵn. Người dân không chọn giọng. Không có đường đưa giọng mẫu vào. |
| Q3 | Âm thanh đi **theo từng câu qua HTTP**: trình duyệt gọi `GET /public/speech/:token` lần lượt, tải trước câu kế, phát bằng Web Audio. |
| Q4 | **Mã lời đọc ký HMAC, không lưu gì ở server** (mục 6). |
| Q5 | Đọc to mọi loại trả lời, kể cả câu server dựng (mục 5). |
| Q6 | **Tự đọc khi câu hỏi đến từ micro**; câu gõ phím thì chỉ hiện nút Đọc to. Công tắc ba lựa chọn, nhớ trên máy. |
| Q7 | **Lớp chuyển chữ đọc của dự án ở BFF**, chạy trên bản sao sau kiểm tra; `sea-g2p` trong `tts` làm phần còn lại (mục 7). |
| Q8 | **ASR nghe lại từng câu trước khi phát**; sai thì sinh lại, vẫn sai thì không phát câu đó (mục 8). |
| Q9 | **Vắng `asr` thì tắt đọc to.** Không kiểm được thì không nói. |
| Q10 | Hàng đợi theo câu, ngân sách ở mục 9. |
| Q11 | Giao diện ở mục 10. |
| Q12 | Job CI `voice` trên amd64; `e2e.sh` dùng giọng tổng hợp khi chưa có tệp thu thật (mục 11). |
| Q13 | Nâng chất lượng ASR là lát riêng 3b (mục 12). |

## 5. Những gì được đọc

| Loại trả lời | Lời đọc | Nguồn |
|---|---|---|
| `answer` | `text` đầy đủ (kể cả câu mở đầu "Bạn đang hỏi về …" do server thêm). Không đọc nhãn trích dẫn | Mô hình, đã qua `validateCitations` và `grounded` |
| `referred` | `REFERRAL` | Cố định |
| ngoài tỉnh (`answer` có `outside`) | Câu ngoài tỉnh | Server dựng từ dữ liệu |
| `choose-ward` | Câu hỏi lại kèm danh sách phường, ví dụ "Phường Bến Nghé, Quận 1, nay thuộc nhiều phường mới: Phường Sài Gòn, Phường Tân Định. Bạn hỏi về nơi nào?" | Server dựng từ dữ liệu phường |
| `ask-district` | Câu hỏi lại kèm danh sách quận/huyện và phường mới cùng tên | Server dựng từ dữ liệu phường |
| 503 "Hệ thống đang bận" của `/public/ask` | Câu bận | Cố định, mã đi trong thân lỗi |
| Lỗi mạng, BFF sập | Không đọc | Không có server để ký |

Với `choose-ward` và `ask-district`, server trả thêm trường `text` là câu đó; `page.js` hiện đúng câu này thay vì tự ghép như hiện nay, để chữ hiện và lời đọc là một.

## 6. Mã lời đọc và API

- `/public/ask` (và thân lỗi 503 của nó) thêm `speech: [{ start, end, token }]`, mỗi phần tử ứng với một **câu đọc**; `start`, `end` là vị trí ký tự trong `text` đang hiện, để trình duyệt tô sáng đúng đoạn. Chữ hiện giữ nguyên số gốc; lời đọc là bản đã chuyển.
- `token` = `base64url(JSON { t: lời đọc đã chuyển, e: hạn }) + "." + base64url(HMAC-SHA256)`. Khoá 32 byte sinh ngẫu nhiên mỗi lần BFF khởi động *(người viết)*; hạn 24 giờ. BFF khởi động lại thì mã cũ hết hiệu lực.
- `GET /public/speech/:token`: kiểm chữ ký và hạn (sai hoặc hết hạn → 404 "Câu này đã hết hạn nghe lại, bạn hỏi lại nhé"), rồi trả **một câu đã kiểm**: `audio/L16;rate=48000;channels=1` (PCM 16-bit). Câu không qua kiểm → 422; hàng đầy hoặc chờ quá hạn → 503.
- `GET /public/voice` trả `{ asr, tts, speak }` với `speak = asr && tts`.
- Không có endpoint nào nhận chữ từ trình duyệt để đọc.

## 7. Lớp chuyển chữ đọc (`app/server/speech.js`)

Hàm thuần, chạy sau `grounded`, trên bản sao. Chỉ sửa những chỗ `sea-g2p` 0.10.0 đọc sai (đã thử); phần còn lại (tiền, ngày đủ năm, giờ, UBND, HĐND, CCCD, Q.1, phần trăm, "Điều 16, khoản 1, điểm a") để `sea-g2p` làm.

1. Bỏ mọi `[...]`: ký hiệu trích dẫn, và vì Turbo hiểu `[cười]`, `[thở dài]` là lệnh.
2. Số hiệu văn bản `N/YYYY/LOẠI-CƠQUAN` đọc kiểu cán bộ: "Nghị định 123/2015/NĐ-CP" → "Nghị định số 123 năm 2015 của Chính phủ"; thiếu tên loại phía trước thì thêm tên loại. Bảng mã: NĐ, TT, NQ, QĐ, VBHN (văn bản hợp nhất); CP (Chính phủ), TTg (Thủ tướng Chính phủ), BTP, BTC, BCA, BNV (các bộ), QH*n* (Quốc hội khoá *n*), HĐND (Hội đồng nhân dân). Mã lạ: "số N năm YYYY" rồi để `sea-g2p` đánh vần. `sea-g2p` hiện đọc "04/2020/TT-BTP" thành "tháng tư năm 2020…", nên quy tắc này là bắt buộc.
3. Số 0 đứng đầu trước danh từ đếm: "03 ngày" → "3 ngày". Không động tới mã, ngày, số điện thoại.
4. "TP." → "Thành phố"; ngày/tháng thiếu năm "20/11" → "ngày 20 tháng 11".
5. Mã mẫu tờ khai (kiểu "TP/HT-2020-KS.1") và URL → "(xem trên màn hình)".
6. Tách câu ở `.`, `?`, `!`, xuống dòng, giữ vị trí ký tự; câu dài hơn 256 ký tự tách tiếp ở dấu phẩy; tối đa 10 câu. *(người viết)* **Câu đầu ngắn:** nếu câu đầu dài hơn khoảng 80 ký tự thì tách ở dấu phẩy đầu tiên sau đó, để tiếng đầu tiên ra trong khoảng 1–1,5 giây (câu 15 giây âm thanh cần khoảng 6 giây sinh). Mục tiêu 1–1,5 giây là chỉ tiêu đo và ghi lại trong `e2e.sh`, không phải điều kiện làm test hỏng. Không sinh trước khi trình duyệt hỏi: khi tự đọc, trình duyệt gọi câu 1 ngay khi có câu trả lời.
7. **Bộ ca vàng** `app/eval/speech-cases.json` (khoảng 40 cụm lấy từ `app/data/laws`, mã thủ tục, tên phường, `INSTANCE_PLACE`): test đơn vị kiểm lớp của dự án; `e2e.sh` chạy thêm qua `POST /normalize` của `tts` để bắt thay đổi khi nâng `sea-g2p`.

## 8. Kiểm lời đọc bằng ASR

Với mỗi câu: `tts` sinh trọn câu (48 kHz) → BFF hạ xuống 16 kHz → `asr` nghe lại (hàng `asr` sẵn có) → so với lời đọc mong muốn đã qua `sea-g2p` (`/normalize`), cả hai viết thường, bỏ dấu câu.

- Qua khi: (1) dãy **từ chỉ số** (không, một…chín, mười, mươi, mốt, lăm, tư, trăm, nghìn, ngàn, triệu, tỷ, linh, lẻ, phẩy) khớp đúng thứ tự; và (2) tỉ lệ lỗi từ ≤ 15% (`TTS_VERIFY_MAX_WER`).
- Không qua: sinh lại, tối đa 2 lần (`TTS_RETRIES`). Vẫn không qua: 422, giao diện ghi "Câu này mời bạn đọc trên màn hình" và đọc sang câu kế. Ghi log số câu trượt để theo dõi.
- Mất phần stream từng khung trong một câu; đổi lại không câu sai nào được phát.
- *(người viết)* **Mọi câu đọc đều qua bước kiểm**, kể cả câu cố định và câu server dựng: một quy tắc duy nhất, và Q9 áp cho tất cả. Câu cố định (`REFERRAL`, câu bận) được sinh và kiểm **một lần khi `tts` và `asr` đã sẵn sàng**, rồi giữ cố định trong bộ nhớ đệm (không bị LRU đẩy ra), nên lúc hàng đầy câu bận không tốn thêm máy. Câu danh sách phường có nhiều tên riêng, dễ trượt ngưỡng 15% hơn; khi trượt thì chữ vẫn hiện và các nút chọn vẫn đủ. Log số câu trượt theo loại để chỉnh ngưỡng.
- *(người viết)* **Lượt kiểm được ưu tiên trong hàng `asr`**: `createQueue` nhận thêm tuỳ chọn đưa việc lên đầu hàng. Lượt kiểm chen trước các lượt cập nhật chữ lúc đang nói. Lượt cập nhật vốn tự bỏ qua khi bận, nên chữ hiện dần chỉ chậm thêm khoảng 30 ms mỗi câu đang kiểm, còn bản chữ cuối khi người nói dừng không bị bỏ.

## 9. Hàng đợi và ngân sách

Đổi được qua `.env`; lát 8 chỉnh theo số đo GX10.

| Biến | Mặc định | Ghi chú |
|---|---|---|
| `TTS_MODEL` | `turbo` | `turbo` hoặc `nano` |
| `TTS_VOICE` | `Adam bựa` | Tên trong danh sách giọng của mô hình; tên lạ thì `tts` không khởi động |
| `TTS_CONCURRENCY` | 1 | Đơn vị xếp hàng là **một câu**, nên câu đầu của mọi người được sinh sớm |
| `TTS_THREADS` | 4 | |
| `TTS_MEM_LIMIT` | `3g` | |
| `VOICE_MAX_WAIT_SECONDS` | 30 | Dùng chung với ASR |
| `TTS_VERIFY_MAX_WER` | 0.15 | |
| `TTS_RETRIES` | 2 | |

- Rate limit `/public/speech`: 60 lượt mỗi phút mỗi IP.
- LRU khoảng 20 MB các câu đã kiểm, khoá bằng băm của lời đọc: nghe lại ra ngay, câu cố định chỉ sinh một lần *(người viết)*.
- Trình duyệt huỷ request (Dừng, câu mới, rời trang) → BFF bỏ câu còn chờ trong hàng; câu đang sinh dở để chạy xong.

## 10. Giao diện

- Dưới mỗi bong bóng trả lời: nút phụ 44px, biểu tượng nét mảnh trước chữ. Nghỉ: **Đọc to**. Đang đọc: **Tạm dừng**, **Dừng** và trạng thái "Đang đọc câu 2/5". Tạm dừng: **Tiếp tục**, **Dừng**. Chờ câu đầu: "Đang chuẩn bị giọng đọc…". Câu trượt kiểm: ghi chú "Câu này mời bạn đọc trên màn hình".
- Câu đang đọc có nền `--info-50`, không chuyển tiếp; `prefers-reduced-motion` đổi nền ngay. Chỗ sáng không đặt `aria-live`.
- Chip cạnh ô hỏi: "Tự đọc: Khi hỏi bằng giọng / Luôn luôn / Không", mặc định "Khi hỏi bằng giọng", nhớ trong `localStorage` (bọc `try/catch`).
- Một lúc chỉ đọc một câu trả lời. Chạm micro, gửi câu mới, bấm Đọc to ở câu khác hoặc rời trang thì dừng và huỷ request. Esc dừng đọc.
- `speak: false` thì ẩn toàn bộ phần đọc to; chữ vẫn đủ.
- *(người viết)* **"Hỏi bằng giọng"** nghĩa là ô hỏi đã nhận chữ cuối từ micro trước khi bấm Gửi, kể cả khi người hỏi sửa chữ sau đó. Các lượt tiếp nối của chính câu hỏi đó (bấm chọn phường hoặc quận) giữ nguyên cách hỏi. Gõ một câu mới thì tính là gõ.
- *(người viết)* `web/lib/player.js` giữ **`AudioContext` phát riêng**, tách khỏi context của micro. Lý do: trên iPhone, một context đã dùng micro có thể giữ chế độ ghi-và-phát (phát nhỏ, có khi ra loa thoại). Context phát được tạo hoặc `resume()` ngay trong cú chạm Gửi, micro, Đọc to hoặc nút chọn phường, vì iOS Safari chỉ cho phát sau cử chỉ người dùng. `MicButton.js` không phải sửa. Đầu ra đi qua một `GainNode` đặt tên rõ để lát 4 cắm `AnalyserNode`. Player phát sự kiện `sentence(i)` và `state`.
- Theo checklist `DESIGN.md`; kiểm ở 390px và 1280px, và trên iPhone qua IP LAN (phát âm thanh không cần HTTPS; micro trên điện thoại vẫn cần).

## 11. Dịch vụ `tts` và kiểm thử

- `voice/tts/server.py` do dự án viết (cùng mẫu với `voice/asr/server.py`), không dùng server có sẵn của `vieneu` vì nó có `POST /v1/voices` (nhân bản giọng). `POST /speak { text }` → PCM 48 kHz của cả câu; `POST /normalize { text }` → chữ `sea-g2p` đọc ra; `GET /` → 200 khi đã nạp mô hình. Chỉ nghe trong mạng Docker, chạy người dùng không phải root.
- Ảnh: `python:3.12.14-slim-bookworm`; mô hình Turbo (và Nano) cùng codec MOSS tải vào thư mục thường theo commit đã ghim, kiểm `sha256`; gói pip cài `--no-deps --require-hashes`, chỉ những gói thật sự cần (không `gradio`), hash cho amd64 và arm64; `onnxruntime` ghim. Không cài `resemble-perth` (watermark).
- `app` không phụ thuộc `tts`; `compose.no-voice.yml` tắt cả `asr` và `tts`. `smoke.sh` kiểm `tts` healthy khi nó chạy.
- Test đơn vị (`node --test`, stub `tts` và `asr` qua `buildApp(deps)`): mã sai hoặc hết hạn → 404; câu chưa qua kiểm không có `speech`; không có đường đọc chữ tùy ý; câu trượt kiểm → 422 sau đúng số lần thử; hàng đầy → 503; `speak` theo `asr` và `tts`; bộ ca vàng.
- `e2e.sh`: đọc một câu trả lời thật qua `/public/speech`; vòng TTS → ASR; nhận dạng câu mẫu dùng `app/eval/audio/khai-sinh.wav` nếu có, không thì dùng giọng tổng hợp (ghi rõ trong output là giọng tổng hợp).
- **Job CI `voice`** trên `ubuntu-latest` (amd64): build `voice/asr`, `voice/tts`, chạy cả hai, làm một vòng TTS → ASR. Chỉ chạy khi PR đổi `voice/**`, `app/server/voice*.js`, `app/server/speech*.js` hoặc `.github/workflows/ci.yml`.

## 12. Lát cắt PR (thứ tự làm)

1. **`feat/dich-vu-doc`**: `voice/tts/`, dịch vụ trong `app/compose.yml`, `compose.no-voice.yml`, `.env.example`, `smoke.sh`, job CI `voice`; ADR 0016, `COPYRIGHT.md`, README "Giấy phép" và bảng cấu hình, CHANGELOG.
2. **`feat/loi-doc`**: `server/speech.js` và bộ ca vàng, `speech` trong `/public/ask`, câu server dựng cho mọi loại trả lời, `GET /public/speech/:token` (kiểm bằng ASR, sinh lại, LRU, huỷ), cờ `speak`, `e2e.sh`; `page.js` chỉ đổi phần hiện câu của `choose-ward`/`ask-district`.
3. **`feat/nut-doc-to`**: `web/lib/player.js`, điều khiển, chữ sáng theo câu, chip tự đọc, mở khoá iOS, dừng đúng lúc; kiểm trình duyệt thật.

Thứ tự các lát sau (thay mục 12 của thiết kế mẹ): 3b `feat/tu-khoa-giong-noi` (bộ thử ASR từ giọng tổng hợp 20 giọng ba miền và 20–30 câu thu thật, `scripts/eval-asr.sh`, thử từ khoá ưu tiên của `sherpa-onnx` từ tên phường và tên thủ tục; chỉ bật khi số đo tốt hơn mà chữ hiện dần vẫn kịp) → 5 tài khoản khách → 4 nhân vật 3D → 6 người cao tuổi → 7 chỉ mục toàn kho → 8 đo GX10 (khi có máy) → 9, 10 sau khi M04 vào `main`.

## 13. Rủi ro

| Rủi ro | Mức | Xử lý |
|---|---|---|
| RAM: Turbo 1,9 GiB cộng Qwen, bge-m3, `asr` và ba instance trên GX10 | Vừa | `TTS_MEM_LIMIT`, Nano dự phòng, lát 8 đo |
| Nhiều người cùng nghe: một hàng sinh câu trên CPU | Vừa | Xếp hàng theo câu, 503 kèm lời mời đọc chữ, LRU; GPU ở lát 8 |
| ASR nghe lại khắt khe quá, loại câu đúng | Thấp | Ngưỡng đổi qua `.env`; log số câu trượt; spike: 10/10 câu Turbo khớp |
| Nâng `sea-g2p` đổi cách đọc | Thấp | Ghim phiên bản; bộ ca vàng chạy trong `e2e.sh` |
| `vieneu` đổi API, onnxruntime đổi kiểm đường dẫn | Thấp | Ghim mọi phiên bản; tải mô hình vào thư mục thường |
| Nguồn gốc dữ liệu huấn luyện VieNeu không công khai | Vừa | Ghi ở ADR 0016 |
| `soxr` là LGPL-2.1-or-later | Thấp | Thuộc OSI, chỉ liên kết động, không sửa mã; ghi ở `COPYRIGHT.md` |

## 14. Để người làm tự quyết

Tên hàm, tên tệp phụ, cách chia module trong `speech.js`; thuật toán tính tỉ lệ lỗi từ; bảng mã cơ quan mở rộng thêm; cấu trúc đúng của ca vàng; nhãn biểu tượng cụ thể trong bộ biểu tượng hiện có; cách hạ mẫu 48→16 kHz.
