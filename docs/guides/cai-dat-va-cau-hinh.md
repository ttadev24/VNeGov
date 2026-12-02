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
# Cài đặt và cấu hình

Hướng dẫn đầy đủ để cài VNeGov từ mã nguồn, các tài khoản thử, dữ liệu minh hoạ, MCP và toàn bộ biến cấu hình. Các bước cài nhanh ở [README](../../README.md#cài-đặt-và-chạy).

## Yêu cầu

- Docker 24+ và Docker Compose v2.24.4+, `linux/amd64` (đã kiểm); `linux/arm64` chưa chạy thử, xem ADR 0011
- Khoảng 12 GB RAM trống (dịch vụ nhận giọng nói `asr` dùng khoảng 200 MB, giới hạn 1 GB, đổi bằng `ASR_MEM_LIMIT`; dịch vụ đọc to `tts` dùng khoảng 1,9 GiB, giới hạn 3 GB, đổi bằng `TTS_MEM_LIMIT`; dịch vụ đọc giấy tờ `ocr` giới hạn 2 GB, đổi bằng `OCR_MEM_LIMIT`)
- GPU NVIDIA (khuyến nghị, từ 4 GB VRAM) và NVIDIA Container Toolkit. Không có GPU thì mô hình chạy bằng CPU, chậm hơn nhiều.
- `curl`, `jq` (chỉ cần cho các script kiểm tra và để chép lại ảnh chụp thủ tục quốc gia ở `app/data/snapshots/`, lệnh trong [app/data/README.md](../../app/data/README.md#ảnh-chụp-thủ-tục-quốc-gia-snapshotsservicesjsonld))

## Cài đặt và chạy

```bash
./scripts/init-env.sh      # sinh/bổ sung .env (mật khẩu ngẫu nhiên, tự bật GPU nếu Docker dùng được)
docker compose up -d       # dựng Tầng 1 + Tầng 2
./scripts/smoke.sh         # kiểm tra các dịch vụ lõi, hai quy trình Flowable và các quy tắc chặn của cổng
./scripts/test-sql.sh      # chạy app/sql/tests/*.sql trong container postgres
./scripts/e2e.sh           # chạy trọn hai kịch bản qua API của ứng dụng (cần mô hình AI và ocr); chạy xong tự xoá câu hỏi, mục tri thức và quy trình do nó tạo (E2E_KEEP=1 để giữ lại)
./scripts/clean-test-data.sh  # dọn dữ liệu thử còn sót trên máy demo trước buổi chấm
cd app && npm ci && npm test
```

Lần chạy đầu cần tải image và hai mô hình (`qwen3:4b-instruct`, `bge-m3`, tổng khoảng 4 GB); build ảnh `asr` tải thêm mô hình Gipformer (khoảng 73 MB), build ảnh `tts` tải ba bộ mô hình VieNeu-TTS và codec (khoảng 0,8 GB), build ảnh `ocr` tải thêm Tesseract và dữ liệu tiếng Việt từ kho Debian; các gói Python của ba ảnh đều kiểm hash; Flowable khởi động khoảng 1 phút và ứng dụng triển khai hai quy trình vào đó khi nó sẵn sàng; lần đầu ứng dụng còn tính embedding cho toàn bộ điều luật, địa giới và thủ tục.
Chỉ chạy Tầng 1: `docker compose -f docker-compose.yml up -d`.
Tắt nhận giọng nói và đọc to (máy yếu, hoặc không cần micro và loa): thêm `:compose.no-voice.yml` vào cuối `COMPOSE_FILE` trong `.env`. Ứng dụng vẫn chạy, ô hỏi chỉ không có nút micro, câu trả lời không được đọc to.

Tắt dịch vụ đọc giấy tờ `ocr` (máy yếu): thêm `:compose.no-ocr.yml` vào cuối `COMPOSE_FILE` trong `.env`. Ứng dụng vẫn chạy, `GET /public/status` báo `ocr` là `off` (không bật) thay vì `down` (ngừng). Bật lại: `docker compose --profile ocr up -d ocr`.
Máy đã có `.env` từ trước: chạy lại `./scripts/init-env.sh` một lần trước `docker compose up -d`. Lệnh chỉ thêm biến còn thiếu (như `OPENBAO_SEAL_KEY`, `BAO_APP_ROLE_ID`) và giữ nguyên mọi giá trị bạn đã có.
Máy cài trước khi có MCP: khi bật `compose.mcp.yml`, sau `docker compose up -d` chạy `./scripts/upgrade-mcp.sh` (thêm client `vnegov-guest` vào Keycloak, `guest_client_secret` vào OpenBao và các đối tượng MCP, giữ nguyên người dùng; chạy lại bao nhiêu lần cũng được). `scripts/deploy-prod.sh` tự chạy `init-env.sh`, rồi chạy script này khi MCP bật.
Máy đã cài bản trước luồng mới (nộp hồ sơ, ba vai ở phường): không có migration. Realm Keycloak và dữ liệu khởi tạo chỉ được nạp khi volume còn trống, nên hai vai `chuyen-vien-so`, `lanh-dao-so` và ba tài khoản thử mới không tự xuất hiện; xoá volume như dưới đây rồi chạy lại `docker compose up -d`. Hồ sơ, giấy đã cấp và gói thủ tục của bản cũ không được hỗ trợ và mất theo volume.

**OpenBao dừng ngay ở lần cài đầu** (dịch vụ `openbao` thoát, ứng dụng không dùng được): mã nguồn cũ đôi khi ghi bí mật khi kho `kv` mới chưa sẵn sàng. Cập nhật mã nguồn, rồi kiểm tra:

```bash
docker compose logs openbao | grep -E 'initialize\.\[|refusing to unseal'
```

Chỉ khi lệnh trên in ra dòng khớp, tức két chưa khởi tạo thành công lần nào, mới xoá volume của riêng OpenBao và dựng lại (bí mật được ghi lại từ `.env`, các volume khác giữ nguyên). **Không xoá volume này trên máy đã chạy được:** mọi bí mật trong két sẽ mất.

```bash
vol=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/openbao/file"}}{{.Name}}{{end}}{{end}}' "$(docker compose ps -aq openbao)")
docker compose rm -sf openbao
docker volume rm "$vol"
docker compose up -d
```

| Địa chỉ | Dùng để |
|---|---|
| http://localhost:8000 | Ứng dụng: trang chủ (ô hỏi, phiếu xem trước, thủ tục có sẵn), hỏi đáp (`/hoi-dap`), thủ tục (`/thu-tuc`), phiếu (`/phieu`), theo dõi câu hỏi (`/theo-doi`), khu Sở (`/so/...`, `/thiet-ke`, `/truy-cap-mcp`), đồ thị (`/do-thi`) |
| http://localhost:8000/id/graph.jsonld | Toàn bộ đồ thị dữ liệu liên kết TP.HCM, gồm cả mục tri thức |
| http://localhost:9080 | Cổng API |
| http://localhost:8080 | Keycloak: trang đăng nhập; trang quản trị dùng user `admin`, mật khẩu `KEYCLOAK_ADMIN_PASSWORD` trong `.env` |

Các script đọc `APP_PORT`, `KEYCLOAK_PORT`, `GATEWAY_PORT` từ `.env` và mặc định là 8000, 8080, 9080. Khi ứng dụng được công bố ở cổng khác, đặt các biến đó trong `.env` hoặc dùng tệp khác: `ENV_FILE=.env.hcm ./scripts/e2e.sh` (cùng cách với `smoke.sh` và `test-sql.sh`). Chạy `e2e.sh` hai lần trong một phút sẽ chạm giới hạn 10 câu mỗi phút của `/public/ask`.

Phát triển giao diện: `cd app && npm install && npm run dev` (http://localhost:5173, gọi API qua BFF đang chạy ở :8000; đổi địa chỉ BFF bằng biến `BFF_URL`).

Dừng: `docker compose down`. Xóa dữ liệu nhưng giữ mô hình AI: `docker compose down && docker volume rm vnegov_pgdata vnegov_jwks vnegov_s3data`. Xóa sạch cả mô hình: `docker compose down -v`.

### Tài khoản thử

Mật khẩu của mọi tài khoản thử là giá trị `DEMO_USER_PASSWORD` trong `.env` (do `scripts/init-env.sh` sinh ngẫu nhiên); tài khoản khai báo trong `platform/keycloak/realm-vnegov.json`. Trang đăng nhập của Keycloak liệt kê các tài khoản đó theo vai (theme ở `platform/keycloak/theme/`): bấm vào một tài khoản để điền sẵn tên đăng nhập, mật khẩu tự nhập. Trang không in mật khẩu.

| User | Vai trò |
|---|---|
| `chuyenvien.an` (Phạm Quốc An), `chuyenvien.binh` (Lê Thu Bình) | Chuyên viên Sở (`chuyen-vien-so`): phân loại và soạn trả lời, soạn quy tắc và thủ tục trong Xưởng, soạn bản cập nhật tri thức |
| `lanhdao.so` (Đặng Hồng Nhung) | Lãnh đạo Sở (`lanh-dao-so`): duyệt hoặc trả về, đối soát sổ, điều hành, truy cập AI; xem Xưởng, không ghi |

Hỏi đáp, đọc giấy, phiếu, theo dõi câu hỏi, danh mục và trang dữ liệu liên kết không cần đăng nhập. Có hai Chuyên viên và một Lãnh đạo để demo bốn mắt: người duyệt phải khác người soạn.

### Chế độ chữ lớn

Bấm **Chữ lớn** trên thanh đầu trang (có ở trang `/`, Hỏi đáp, Thủ tục, Phiếu chuẩn bị và Theo dõi câu hỏi), hoặc mở địa chỉ có `?chu-lon=1` (ví dụ cho mã QR riêng). Mã QR cũ trỏ `/?cao-tuoi=1` vẫn dùng được: `/?chu-lon=…` và `/?cao-tuoi=…` đều được chuyển sang `/hoi-dap` giữ nguyên tham số, và khi chế độ đang bật thì trang `/` tự mở Hỏi đáp. Giao diện chuyển sang từng bước: chữ 20px, tiêu đề 34px, nút và thanh điều hướng cao 64px, mỗi màn hình một việc, micro lớn ở giữa. Hỏi đáp có các màn hình hỏi, đang tìm, chọn (khi trợ lý hỏi lại, kèm ô «Hoặc gõ câu trả lời»), trả lời (cả câu trả lời trên một màn: câu trả lời và chip căn cứ, dòng số liệu, các nhóm thu gọn, nút chính «Chuẩn bị hồ sơ»), lời chào kèm câu hỏi gợi ý, hỏi cán bộ khi chưa có căn cứ (kèm đoạn tham khảo có nhãn và câu hỏi gợi ý) và "Gọi cán bộ hỗ trợ" (nói câu hỏi rồi gửi cho Sở). Phiếu chuẩn bị mở bằng màn «Việc tiếp theo», rồi cho từng giấy một màn (có «Tôi có sẵn») và một màn cuối có mã, ngày giữ đến, «Gửi phiếu vào email» (khi có SMTP); chế độ này không có «In phiếu», muốn in thì dùng trang phiếu thường. Theo dõi câu hỏi cho từng việc một màn. Câu trả lời tự đọc to theo mặc định "Luôn luôn" (đổi được). Lựa chọn nhớ theo máy; bấm lại **Chữ lớn** (hoặc mở `?chu-lon=0`) để tắt. Chế độ này không đổi các trang của Sở.

### Dữ liệu minh hoạ

Để bảng điều hành, hàng việc và kho tri thức có gì để xem, chạy `./scripts/seed-demo.py` sau khi stack đã lên (cần `python3`; `ENV_FILE=.env.hcm` cho stack khác). Script dùng đúng API mà trình duyệt dùng, qua hai tài khoản `chuyenvien.an` và `lanhdao.so`: tạo 12 câu hỏi "[Minh hoạ]" rồi đưa chúng tới mọi trạng thái (có câu quá hạn, câu chờ người dân, câu bị trả về), 6 mục tri thức đã qua nháp và duyệt bốn mắt, một bản thảo quy tắc đang chờ duyệt, và 30 ngày số liệu sử dụng (chỉ đếm, không có nội dung). **Đây là dữ liệu minh hoạ**, không phải câu hỏi hay số liệu thật. Lưu ý:

- Cổng công khai giới hạn 5 câu hỏi mỗi phút mỗi địa chỉ, nên script chờ `SEED_ASK_GAP` giây (mặc định 13) giữa hai câu và chờ thử lại khi nhận HTTP 429; cả lần chạy mất vài phút.
- Stack đã có câu hỏi hoặc mục tri thức thì script không làm gì; đặt `SEED_FORCE=1` để thêm vào. **Nếu một lần chạy dừng giữa chừng** (lỗi mạng, Keycloak chưa sẵn sàng), chạy lại với `SEED_FORCE=1` sẽ thêm mới toàn bộ mà không bỏ qua phần đã làm, nên câu hỏi minh hoạ bị trùng; muốn sạch thì dựng lại cơ sở dữ liệu rồi chạy một lần.
- Duyệt cần điều luật được trích còn hiệu lực, và hai mục trích Luật Hộ tịch 2014 chỉ được «Gắn cờ» ở Kho tri thức khi luật đó còn dưới 120 ngày: chạy script trước 28/02/2027.

## Tích hợp AI qua MCP

Một đơn vị bên ngoài cắm trợ lý AI của họ (Claude, ChatGPT) vào VNeGov qua giao thức MCP: năm công cụ chỉ đọc (tra phường, tìm thủ tục, xem thủ tục, đọc điều luật, hỏi trợ lý), mỗi kết quả kèm địa chỉ nguồn `/id/…`. Không có công cụ ghi, không trả hồ sơ hay dữ liệu cá nhân. Lãnh đạo Sở cấp và thu hồi quyền theo từng tài khoản ở trang **Truy cập AI** (`/truy-cap-mcp`); thu hồi có hiệu lực trong vài giây. MCP **tắt theo mặc định**: bật bằng cách thêm `:compose.mcp.yml` vào `COMPOSE_FILE` trong `.env`, rồi chạy `./scripts/init-env.sh`, `docker compose up -d` và `./scripts/upgrade-mcp.sh`; tắt bằng cách bỏ tệp đó khỏi `COMPOSE_FILE` rồi chạy `docker compose up -d --remove-orphans`. Các bước đầy đủ, biến cấu hình, cách thêm connector trong Claude và những gì chưa kiểm: [docs/guides/mcp-ket-noi.md](mcp-ket-noi.md); quyết định: [ADR 0021](../adr/0021-mcp-cam-rut.md). Kiểm trọn luồng (stack riêng, không cần mô hình AI): `./scripts/e2e-mcp.sh`.

## Cấu hình

| Tệp | Nội dung |
|---|---|
| `.env` | Mật khẩu và bí mật, sinh bởi `scripts/init-env.sh`, không đưa lên git; danh sách đầy đủ các biến và giá trị mặc định ở `.env.example`. `LLM_MODEL`, `EMBED_MODEL`, `LLM_URL` đổi mô hình hoặc dùng máy chủ tương thích OpenAI khác; `OLLAMA_NUM_PARALLEL` và `LLM_CONCURRENCY` (mặc định 1, luôn đặt bằng nhau); `LLM_MAX_WAIT_SECONDS` (mặc định 30) là số giây một câu hỏi được chờ LLM; `ASSIST_TOPIC_CHECK` (mặc định `true`) cho mô hình kiểm thêm một lượt khi câu trả lời chỉ dựa trên điều luật, điều luật lạc đề thì trợ lý nhận là chưa có căn cứ; `ASSIST_MIN_SCORE` (mặc định trống, không có ngưỡng) là điểm truy xuất tối thiểu của nguồn được trích tốt nhất |
| `.env`: `LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_DAILY_CALLS` | Mặc định `anthropic` ([ADR 0034](../adr/0034-claude-mac-dinh.md)); cần `ANTHROPIC_API_KEY`, thiếu khoá thì chạy Ollama / `local`. Đặt `LLM_PROVIDER=ollama` / `PAPER_PROVIDER=local` để giữ mọi thứ trên máy của đơn vị ([ADR 0030](../adr/0030-claude-tuy-chon.md)). Có khoá thì trợ lý hỏi đáp (kể cả `hoi_tro_ly` qua MCP) và nháp AI của chuyên viên dùng Claude (mô hình đặt trong `ANTHROPIC_MODEL`). Câu hỏi và lịch sử được ẩn số định danh, số điện thoại, email trước khi gửi; đoạn căn cứ công khai gửi nguyên văn. Lỗi phía Anthropic hoặc quá `ANTHROPIC_DAILY_CALLS` lượt/ngày (mặc định `2000`, đặt lại lúc 0 giờ giờ Việt Nam) thì lượt đó dùng Ollama. Đối chiếu luật và gợi ý quy tắc luôn chạy trên Ollama; đọc giấy tờ theo `PAPER_PROVIDER` ở dòng dưới. Khoá để trống thì chạy như `ollama` và máy chủ cảnh báo một lần lúc khởi động. Khoá đặt trong shell (`export ANTHROPIC_API_KEY=…`) cũng được tính, vì Docker Compose lấy biến của shell trước `.env`. `GET /public/assistant` cho biết nhà cung cấp và mô hình đang dùng |
| `.env`: `PAPER_PROVIDER`, `PAPER_MAX_FILES` | Ai đọc ảnh giấy tờ người dân gửi vào khung hỏi đáp ([ADR 0031](../adr/0031-doc-giay-bang-mo-hinh-thi-giac.md)). Mặc định `anthropic` ([ADR 0034](../adr/0034-claude-mac-dinh.md)); cần `ANTHROPIC_API_KEY`, thiếu khoá thì chạy `local`. `anthropic` cùng khoá: ảnh được gửi nguyên vẹn tới Claude (`ANTHROPIC_MODEL`) ở nước ngoài để đọc, không lưu lại; bộ lọc `redact()` không áp được lên ảnh nên đơn vị đặt khoá tự chịu trách nhiệm. `PAPER_PROVIDER=local`: Tesseract và Ollama trên máy của đơn vị, ảnh không rời máy. Lỗi phía Anthropic hoặc quá `ANTHROPIC_DAILY_CALLS` (đếm chung với trợ lý) thì ảnh được đọc nội bộ. `PAPER_MAX_FILES` (mặc định `4`) là số tệp tối đa trong một lượt hỏi. `GET /public/assistant` trả thêm `paperCloud` và `paperMaxFiles` |
| `.env`: `ASR_THREADS`, `ASR_MEM_LIMIT` | Nhận giọng nói (Gipformer chạy bằng sherpa-onnx, [ADR 0016](../adr/0016-giong-noi-tai-cho.md)): số luồng CPU (`4`) và giới hạn bộ nhớ của container (`1g`) |
| `.env`: `ASR_URL`, `ASR_CONCURRENCY`, `VOICE_MAX_WAIT_SECONDS` | Địa chỉ dịch vụ nhận giọng nói (mặc định `http://asr:8080`, cùng API với `services/voice/asr/server.py`), số lượt nhận giọng chạy cùng lúc (`1`), và số giây một lượt được chờ tới lượt trước khi người dùng nhận "Hệ thống đang bận" (`30`). Hàng đợi này tách khỏi hàng LLM |
| `.env`: `TTS_MODEL`, `TTS_VOICE`, `TTS_THREADS`, `TTS_MEM_LIMIT` | Đọc to (VieNeu-TTS v3 chạy bằng onnxruntime, [ADR 0016](../adr/0016-giong-noi-tai-cho.md)): mô hình `turbo` (mặc định, 48 kHz) hoặc `nano` (nhẹ hơn, kém hơn), tên giọng (để trống thì dùng giọng mặc định của mô hình: "Adam bựa" cho `turbo`, "Adam" cho `nano`; tên không có trong mô hình thì dịch vụ không khởi động), số luồng CPU (`4`) và giới hạn bộ nhớ của container (`3g`) |
| `.env`: `TTS_URL`, `TTS_CONCURRENCY`, `TTS_VERIFY_MAX_WER`, `TTS_RETRIES` | Địa chỉ dịch vụ đọc to (mặc định `http://tts:8080`, cùng API với `services/voice/tts/server.py`), số câu đọc cùng lúc (`1`), tỉ lệ từ sai tối đa khi `asr` nghe lại câu vừa đọc (`0.15`) và số lần đọc lại một câu nghe không khớp (`2`). Hàng đợi này tách khỏi hàng LLM và hàng `asr` |
| `.env`: `OCR_THREADS`, `OCR_MEM_LIMIT`, `OCR_MAX_BYTES` | Đọc giấy tờ (dịch vụ `ocr`, chỉ nghe trong mạng Docker, Tesseract với dữ liệu tiếng Việt, [ADR 0023](../adr/0023-ocr-khoanh-vung.md)): số luồng CPU (`4`), giới hạn bộ nhớ của container (`2g`) và cỡ tệp lớn nhất được đọc (`10485760` byte, quá thì trả 413). Không có biến chọn bộ máy: chỉ còn Tesseract |
| `.env`: `OCR_URL`, `OCR_ENABLED` | Địa chỉ dịch vụ đọc giấy tờ (mặc định `http://ocr:8000`, cùng API với `services/ocr/server.py`); `compose.no-ocr.yml` đặt `OCR_ENABLED=false` để `GET /public/status` báo `off` (không bật) thay vì `down` (ngừng) |
| `.env`: `PAPER_MAX_BYTES`, `PAPER_MAX_PAGES` | Đọc giấy tờ của người dân (`POST /public/papers/read`, không lưu gì): cỡ tệp lớn nhất nhận vào (`10485760` byte, quá thì trả 413; giữ không lớn hơn `OCR_MAX_BYTES`) và số trang đọc tối đa từ một tệp (`2`, nhiều hơn thì trả 413) |
| `.env`: `CHECKLIST_TTL_DAYS` | Số ngày giữ phiếu chuẩn bị đã lưu (mã `PCB-xxxx-xx`) kể từ lần cập nhật cuối; mỗi lần phiếu được cập nhật thì hạn tính lại, quá hạn thì bị xoá mỗi giờ. Mặc định `30`. Đổi xong chạy `docker compose up -d` |
| `.env`: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_DAILY_MAX` | Tuỳ chọn ([ADR 0032](../adr/0032-gui-phieu-qua-email.md)): gửi phiếu chuẩn bị vào email của người dân. `SMTP_HOST` để trống (mặc định) là tắt, trang ẩn mọi chữ về email và tuyến gửi trả 503; đặt `SMTP_HOST` cùng `SMTP_USER`, `SMTP_PASS` của máy chủ SMTP đơn vị chọn thì bật. `SMTP_PORT` mặc định `587` (cổng `465` dùng TLS ngay từ đầu; mọi cổng khác `25` bắt buộc STARTTLS); `MAIL_FROM` là địa chỉ người gửi, bỏ trống thì dùng `SMTP_USER`, không có cả hai thì email vẫn tắt; `MAIL_DAILY_MAX` (mặc định `200`) là số thư tối đa mỗi ngày cho cả hệ thống, đếm trong bộ nhớ và đặt lại lúc 0 giờ giờ Việt Nam, mỗi phiếu tối đa 3 thư một ngày, mỗi IP tối đa 5 lần gửi một giờ. `SMTP_PASS` là bí mật, không in và không ghi nhật ký. Địa chỉ người nhận của phiếu thường chỉ dùng cho một thư, không lưu; của hồ sơ tiền kiểm được giữ cùng hồ sơ đến khi hồ sơ hết hạn ([ADR 0041](../adr/0041-tien-kiem-ho-so.md)). Đổi xong chạy `docker compose up -d` |
| `.env`: `ANSWER_DUE_DAYS` | Số ngày lịch Sở có để trả lời câu hỏi người dân gửi qua «Hỏi cán bộ» (mã `HD-xxxx-xxxx`, theo dõi ở `/theo-doi`); không tính giờ làm việc hay ngày lễ. Mặc định `2`. Đổi xong chạy `docker compose up -d` |
| `.env`: `CLARIFY_REMIND_AFTER`, `CLARIFY_WAIT_LIMIT` | Chặng Làm rõ với người dân ([ADR 0033](../adr/0033-chang-lam-ro-trong-flowable.md)): hai thời lượng ISO 8601 (`P2D`, `PT5M`) mà Flowable tính từ lúc Sở hỏi người dân. Sau `CLARIFY_REMIND_AFTER` (mặc định `P2D`) người dân nhận một thư nhắc nếu có để lại email; sau `CLARIFY_WAIT_LIMIT` (mặc định `P7D`) câu hỏi về lại chuyên viên kèm dấu «Hết hạn chờ». Giá trị không đọc được thì dùng mặc định. Chỉ áp cho các lần chờ bắt đầu sau khi đổi; máy demo có thể đặt vài phút. Đổi xong chạy `docker compose up -d` |
| `.env`: `QUESTION_SWEEP_SECONDS`, `QUESTION_MESSAGES_TTL_DAYS` | Việc đối soát câu hỏi chạy mỗi `QUESTION_SWEEP_SECONDS` giây (mặc định `60`): gửi thư nhắc, chuyển các lần chờ đã hết hạn về chuyên viên, gửi thư cuối (đã có câu trả lời, đã đóng) rồi xoá email của người dân. Việc dọn chạy mỗi giờ (cùng lúc dọn phiếu chuẩn bị) xoá tin trao đổi của câu hỏi đã đóng quá `QUESTION_MESSAGES_TTL_DAYS` ngày (mặc định `30`). Dòng câu hỏi, câu trả lời và mục tri thức giữ nguyên. Đổi xong chạy `docker compose up -d` |
| `.env`: `READER_MODEL`, `READER_CONTEXT`, `READER_TIMEOUT_SECONDS`, `READER_CONCURRENCY` | Đọc từ tài liệu ([ADR 0018](../adr/0018-doc-tai-lieu.md)): mô hình (để trống thì dùng `LLM_MODEL`, tức `qwen3:4b-instruct`; `qwen3:8b` dùng được nhưng chậm hơn và bỏ một trường của tờ khai khai sinh mẫu, xem mục "Đọc từ tài liệu"), cửa sổ ngữ cảnh (`8192`), số giây tối đa mỗi lần đọc (`120`) và số lần đọc cùng lúc (`1`). Hàng đợi này tách khỏi hàng LLM của trợ lý, nhưng hai bên dùng chung một Ollama |
| `.env`: `READER_MAX_CHARS`, `MAX_DOC_PAGES`, `EXTRACT_TIMEOUT_SECONDS`, `READER_MAX_MEMORY_MB` | Giới hạn khi rút chữ: số ký tự gửi cho mô hình (`18000`, tương ứng cửa sổ 8192; quá thì báo "quá dài", không cắt thầm lặng), số trang tối đa (`50`), số giây rút chữ (`10`) và mức bộ nhớ tiến trình được tăng khi rút chữ, tính bằng MB (`768`). Đổi `READER_CONTEXT` thì đổi `READER_MAX_CHARS` theo |
| `.env`: `TRIAL_MAX_AGE_MINUTES` | Chạy thử quy trình ([ADR 0038](../adr/0038-chay-thu-tren-flowable.md)): số phút tối đa một lượt chạy thử và tệp thả vào được giữ (mặc định `120`); quá thì việc quét mỗi 10 phút bỏ lượt và xoá tệp. Không cần đặt, `init-env.sh` không ghi |
| `.env`: `AGENT_RUN_RETENTION_DAYS`, `AGENT_FILE_TTL_MINUTES` | «Trợ lý dựng thủ tục» ([ADR 0040](../adr/0040-agent-theo-kich-ban.md)). `AGENT_RUN_RETENTION_DAYS`: số ngày giữ dấu vết một lượt chạy, tính từ lúc bắt đầu (số nguyên từ 1, mặc định `90`; giá trị khác thì dùng 90 và máy chủ cảnh báo); lượt quá hạn bị xoá lúc khởi động và mỗi 24 giờ, trừ lượt đã gắn gói đã trình. `AGENT_FILE_TTL_MINUTES`: số phút tệp thả cho trợ lý được giữ trong bộ nhớ, tính từ lúc tải lên (mặc định `120`). Không cần đặt, `init-env.sh` không ghi. Đổi xong chạy `docker compose up -d` |
| `.env`: `SKETCH_MAX_CHARS` | Phác quy trình ([ADR 0035](../adr/0035-phac-quy-trinh.md)): tổng số ký tự các tệp được gửi cho Claude (mặc định `120000`). Quá thì báo «Tài liệu quá dài. Hãy chọn tệp của đúng quy trình cần phác.», không cắt thầm lặng. Khi chạy Ollama (đặt `LLM_PROVIDER=ollama`, hoặc không có khoá, hoặc Claude lỗi) giới hạn là `READER_MAX_CHARS`. Không cần đặt, `init-env.sh` không ghi |
| `.env`: `SKETCH_TIMEOUT_SECONDS` | Phác quy trình: giới hạn thời gian của một lần phác hoặc sửa, tính bằng giây (mặc định `180`). Quá hạn thì lần phác dừng và báo lỗi, để lượt phác của chuyên viên không bị giữ mãi. Không cần đặt, `init-env.sh` không ghi |
| `.env`: `OLLAMA_URL` | Địa chỉ API gốc của Ollama cho chức năng đọc (dùng `/api/chat`). Để trống thì suy ra từ `LLM_URL` bỏ hậu tố `/v1`. Nếu `LLM_URL` trỏ tới máy chủ không phải Ollama thì phải đặt `OLLAMA_URL` tới một Ollama, nếu không mọi lần đọc báo máy AI không chạy |
| `.env`: `LLM_ENABLED`, `VOICE_ENABLED` | `compose.no-llm.yml` đặt `LLM_ENABLED=false`, `compose.no-voice.yml` đặt `VOICE_ENABLED=false`, để `GET /public/status` báo các dịch vụ đó là `off` (không bật) thay vì `down` (ngừng). Mặc định bật. Dùng `compose.no-llm.yml` với `LLM_URL` trỏ ra mô hình ngoài thì đặt `LLM_ENABLED=true` |
| `.env`: `PUBLIC_URL` | Địa chỉ in vào mã QR của phiếu chuẩn bị (`${PUBLIC_URL}/phieu?ma=…`) và gốc của URI dữ liệu liên kết (`${PUBLIC_URL}/id/...`), mặc định `http://localhost:8000`. Đổi xong chạy `docker compose up -d` |
| `.env`: `TRUST_PROXY` | Dải địa chỉ của reverse proxy đặt trước ứng dụng (mặc định trống). Đặt khi chạy sau proxy, nếu không mọi người dân dùng chung địa chỉ của proxy trong giới hạn tần suất |
| `.env`: `GUEST_CLIENT_SECRET` | Bí mật của client Keycloak `vnegov-guest` (chỉ có `manage-users`, `view-users`), dùng để quản lý tài khoản MCP; `scripts/init-env.sh` sinh; OpenBao chép vào `kv/app`. Máy cài trước đó thêm bằng `scripts/upgrade-mcp.sh`. Thiếu trong `kv/app` thì ứng dụng vẫn chạy, trang truy cập MCP ẩn |
| `.env`: `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Danh tính của ứng dụng trên S3 (SeaweedFS), chỉ chạm được bucket `attachments` (tệp văn bản gốc `nguon/…` và mẫu tờ khai `mau/…`). `scripts/init-env.sh` sinh; bắt buộc. OpenBao chép chúng cùng `BFF_CLIENT_SECRET` vào `kv/app` ở lần khởi tạo đầu, và ứng dụng đọc từ đó. **Nâng cấp từ bản trước:** KV chỉ được ghi ở lần khởi tạo đầu, nên cần tạo lại stack (`docker compose down -v`; mất dữ liệu) |
| `.env`: `OPENBAO_SEAL_KEY` | Khoá mở két OpenBao (base64, 32 byte). `scripts/init-env.sh` sinh; bắt buộc. Mất khoá thì két không mở lại được ([ADR 0014](../adr/0014-openbao.md)) |
| `.env`: `BAO_APP_ROLE_ID`, `BAO_APP_SECRET_ID` | AppRole để ứng dụng đăng nhập OpenBao. `scripts/init-env.sh` sinh; bắt buộc |
| `.env`: `OPENBAO_URL` | Địa chỉ OpenBao, mặc định `http://openbao:8200` |
| `.env`: `INSTANCE_ID`, `INSTANCE_NAME`, `INSTANCE_PROVINCE_CODE`, `INSTANCE_PROVINCE_NAME`, `INSTANCE_PLACE`, `INSTANCE_SHORT_CODE` | Tỉnh mà instance phục vụ: tên hiển thị (phải trùng cột tỉnh của `app/data/areas-vn-names.csv`, hoặc là `TP.HCM`), mã và tên tỉnh trong dữ liệu liên kết, địa danh và mã ngắn trên nhãn tỉnh của giao diện. Mặc định `hcm`, `TP.HCM`, `79`, `Thành phố Hồ Chí Minh`, `TP. Hồ Chí Minh`, `INSTANCE_ID` viết hoa (`HCM`) |
| `.env`: `SEED_SERVICES` | `true` (mặc định) nạp 4 thủ tục mẫu lúc khởi động; `false` vẫn nạp kho điều luật nhưng không có sẵn thủ tục |
| `.env`: `APP_PORT`, `KEYCLOAK_PORT`, `GATEWAY_PORT`, `S3_PORT`, `APP_PUBLIC_URL`, `KEYCLOAK_PUBLIC_URL`, `REALM_FILE`, `AREAS_FILE`, `COMPOSE_PROJECT_NAME` | Cổng, địa chỉ công khai, tệp realm và tệp địa giới. Mặc định `8000`, `8080`, `9080`, `8333`, `http://localhost:8000`, `http://localhost:8080`, `./platform/keycloak/realm-vnegov.json`, `areas-hcm.csv`, `vnegov` |
| `.env`: `MCP_PUBLIC_URL`, `MCP_CLIENT_SECRET`, `MCP_CONNECTOR_SECRET`, `MCP_ALLOW_DCR`, `MCP_INTROSPECT_TTL_SECONDS`, `MCP_RATE_PER_MIN`, `MCP_ASK_PER_MIN`, `MCP_BFF_PER_MIN`, `MCP_LLM_CONCURRENCY`, `MCP_LLM_MAX_WAITING` | Máy chủ MCP (chỉ khi `compose.mcp.yml` nằm trong `COMPOSE_FILE`): địa chỉ công khai của `/mcp` (audience của token), hai bí mật client (`init-env.sh` sinh), đăng ký client động cho ChatGPT (`false`), số giây nhớ introspection (`5`), hạn mức theo tài khoản (`30`, `hoi_tro_ly` `6`), tổng tới BFF (`50`) và khe LLM của MCP (`1`, chờ `5`). Xem [hướng dẫn](mcp-ket-noi.md#2-biến-trong-env) |
| `platform/keycloak/realm-vnegov.json` | Realm `vnegov`, client, hai vai `chuyen-vien-so`/`lanh-dao-so`, ba user thử |
| `app/data/` | Địa giới, điều luật, thủ tục, quy tắc, danh mục loại giấy, mẫu tờ khai (nạp mỗi lần ứng dụng khởi động, upsert; thủ tục và quy tắc đã sửa qua Xưởng được giữ nguyên) |
| `app/processes/` | Hai quy trình Flowable cố định `vong-tra-loi` và `duyet-ban-thao`, triển khai lúc khởi động |
| `app/sql/*.sql` | Bảng của Tầng 2, chạy mỗi lần `up` (an toàn khi chạy lại) |
| `platform/apisix/apisix.yaml` | Tuyến đường và plugin của cổng. Tệp gắn vào container theo inode, nên sau `git pull` cổng vẫn đọc bản cũ tới khi tạo lại: `docker compose up -d --force-recreate --no-deps gateway` (cổng ngừng vài giây). `scripts/deploy-prod.sh` luôn chạy lệnh này trước `smoke.sh` |
| `platform/postgres/init.sh` | Cơ sở dữ liệu và role, chạy một lần khi volume còn trống |

## Mô hình AI

`qwen3:4b-instruct` (Apache-2.0) và embedding `bge-m3` (MIT) chạy qua Ollama (MIT) trong Docker. Nhận giọng nói tiếng Việt: Gipformer 1.5 (MIT) chạy bằng sherpa-onnx (Apache-2.0) ngay trên máy, giọng của người dân không rời hệ thống. Đọc to tiếng Việt: VieNeu-TTS v3 Turbo và Nano (Apache-2.0) cùng codec MOSS-Audio-Tokenizer-Nano (Apache-2.0), chạy bằng onnxruntime (MIT) ngay trên máy; thư viện `soxr` (LGPL-2.1-or-later) nâng mẫu cho Nano. Đọc chữ trên giấy tờ: Tesseract với dữ liệu tiếng Việt (Apache-2.0), không phải mô hình thần kinh; AI chỉ chọn dòng chứ không "nhìn" ảnh. Chức năng "Đọc từ tài liệu" dùng cùng `qwen3:4b-instruct` qua API gốc của Ollama. Bản cài mặc định chỉ dùng mô hình có giấy phép OSI chạy trên máy; lý do chọn và so sánh: [ADR 0006](../adr/0006-ollama-qwen3.md), [ADR 0011](../adr/0011-arm64-va-mo-hinh.md). Tuỳ chọn, người vận hành có thể cho trợ lý hỏi đáp dùng Claude của Anthropic, một dịch vụ bên ngoài không phải mã nguồn mở, bằng khoá API của mình ([ADR 0030](../adr/0030-claude-tuy-chon.md)); không đặt khoá thì không có gì gửi tới Anthropic.

## Trang tài liệu

Tài liệu của dự án (hướng dẫn, ADR, đánh giá, tham khảo) có thêm một trang tra cứu có ô tìm kiếm tại <https://ttadev24.github.io/VNeGov/>, dựng từ `docs/` bằng Fumadocs trong thư mục `site/` ([ADR 0042](../adr/0042-trang-tai-lieu-fumadocs.md)). Chạy trên máy:

```bash
cd site && npm install && npm run dev
```

Rồi mở <http://localhost:3000>. Tài liệu gốc vẫn nằm trong `docs/`; sửa ở đó thì trang đổi theo.
