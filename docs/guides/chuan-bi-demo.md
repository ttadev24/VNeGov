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
# Chuẩn bị máy demo

Các bước đưa bản mới lên máy demo (máy ARM64 128 GB chạy nhánh `prod`), đổi sang mô hình lớn hơn có số đo, diễn tập kịch bản [chung kết](../demo/kich-ban-chung-ket.md) và dọn dữ liệu trước giờ trình bày. Người chạy phải vào được máy demo và đứng ở gốc kho mã của stack đang chạy (thư mục có `.env`). Mỗi khối lệnh có dòng **Phải thấy**: không thấy đúng như vậy thì dừng, đừng chạy khối sau.

Máy demo không tự triển khai khi có commit mới trên `prod`: người chạy làm khối 1 bằng tay.

## 1. Lấy bản mới

```bash
git fetch origin
git switch prod
git pull --ff-only
./scripts/deploy-prod.sh
```

**Phải thấy:** dòng cuối của `smoke.sh` không có `FAIL`. `deploy-prod.sh` đã chạy `init-env.sh` (thêm biến mới, giữ giá trị cũ), `docker compose up -d --build`, tạo lại `gateway` và `smoke.sh`.

## 2. Tải mô hình lớn

Xem trợ lý đang gọi mô hình ở đâu:

```bash
grep -E '^(LLM_PROVIDER|LLM_URL|LLM_MODEL|READER_MODEL|OLLAMA_NUM_PARALLEL|LLM_CONCURRENCY)=' .env
```

Nếu `LLM_URL` trỏ tới `http://ollama:11434/v1` (Ollama trong compose):

```bash
docker compose exec ollama ollama pull qwen3:30b-a3b-instruct-2507-q8_0
```

Nếu `LLM_URL` trỏ tới Ollama chạy ngoài Docker (`host.docker.internal` hay một địa chỉ khác), chạy trên chính máy đó:

```bash
ollama pull qwen3:30b-a3b-instruct-2507-q8_0
```

**Phải thấy:** `success`. Mô hình khoảng 32 GB.

Kịch bản nói «AI chạy ngay trên máy demo, câu hỏi không ra khỏi máy» và «chữ do Tesseract đọc». Hai câu đó chỉ đúng khi `.env` có `LLM_PROVIDER=ollama` và `PAPER_PROVIDER=local` (hoặc không có `ANTHROPIC_API_KEY`). Kiểm:

```bash
grep -E '^(LLM_PROVIDER|PAPER_PROVIDER)=' .env
```

**Phải thấy:** `LLM_PROVIDER=ollama` và `PAPER_PROVIDER=local`. Khác thì sửa hai dòng đó trong `.env` rồi chạy `docker compose up -d`; nếu không sửa, đo ở khối 3 sẽ đo Claude chứ không đo mô hình cục bộ, và phải bỏ hai câu trên khỏi lời nói.

## 3. Đo trước khi đổi

Đo mô hình đang dùng và mô hình mới trên cùng máy, cùng dữ liệu ([ADR 0011](../adr/0011-arm64-va-mo-hinh.md), mục danh sách kiểm tra, bước 6). Thay `qwen3:4b-instruct` bằng giá trị `LLM_MODEL` đang có ở khối 2 nếu khác.

```bash
LLM_MODEL=qwen3:4b-instruct ./scripts/eval-assistant.sh gx10-4b
LLM_MODEL=qwen3:30b-a3b-instruct-2507-q8_0 ./scripts/eval-assistant.sh gx10-30b
LLM_MODEL=qwen3:4b-instruct ./scripts/eval-precheck.sh gx10-4b
LLM_MODEL=qwen3:30b-a3b-instruct-2507-q8_0 ./scripts/eval-precheck.sh gx10-30b
READER_MODEL=qwen3:4b-instruct ./scripts/eval-reader.sh gx10-4b
READER_MODEL=qwen3:30b-a3b-instruct-2507-q8_0 ./scripts/eval-reader.sh gx10-30b
```

**Phải thấy:** mỗi lệnh in `Result saved to app/eval/results/…`. Gửi sáu tệp `app/eval/results/*gx10*` về cho người giữ kho mã để ghi vào ADR 0011 (không commit trên máy demo).

Quy tắc đổi: chỉ đổi `LLM_MODEL` khi `gx10-30b` đúng hơn `gx10-4b` từ 2 ca trở lên trong `eval-assistant` và ca `o04` (câu nhận cha khi người cha ở nước ngoài) ra `no-basis`. Chỉ đổi `READER_MODEL` khi `eval-reader` của mô hình mới không thấp hơn.

## 4. Đổi mô hình và đo tải

Sửa `.env` (bằng trình soạn thảo, hoặc lệnh dưới), rồi dựng lại:

```bash
sed -i 's/^LLM_MODEL=.*/LLM_MODEL=qwen3:30b-a3b-instruct-2507-q8_0/' .env
sed -i 's/^OLLAMA_NUM_PARALLEL=.*/OLLAMA_NUM_PARALLEL=8/; s/^LLM_CONCURRENCY=.*/LLM_CONCURRENCY=8/' .env
docker compose up -d
./scripts/smoke.sh
./scripts/load-ask.sh 30
```

**Phải thấy:** `load-ask.sh` không có mã 5xx nào ngoài 503, và p95 dưới 20 giây. Không đạt thì thử `16` cho cả hai biến (luôn bằng nhau), chạy lại ba lệnh cuối, ghi p95 của từng lần. Nếu Ollama chạy ngoài Docker, `OLLAMA_NUM_PARALLEL` trong `.env` không tới được nó: đặt biến này cho dịch vụ Ollama trên máy đó rồi khởi động lại Ollama.

## 5. Diễn tập tự động

Lần đầu trên máy demo, cài trình duyệt cho Playwright:

```bash
(cd e2e && npm ci && npx playwright install --with-deps chromium)
```

Rồi chạy kịch bản, có quay video từng phần:

```bash
E2E_DEMO=1 PW_VIDEO=1 PW_OUTPUT_DIR="$HOME/vnegov-dien-tap" ./scripts/e2e-browser.sh demo.spec.mjs --project=desktop
```

**Phải thấy:** sáu dòng `✓ … demo-1-chatbot` tới `demo-6-xuong`. Video của từng phần nằm trong `~/vnegov-dien-tap/`, là lớp dự phòng thứ hai của buổi trình bày (lớp thứ nhất là bản quay tay ở khối 8). Một phần đỏ thì đọc lỗi của phần đó trước khi sửa dữ liệu hay kịch bản.

## 6. Dọn dữ liệu thử và nạp dữ liệu minh hoạ

```bash
./scripts/clean-test-data.sh
SEED_FORCE=1 ./scripts/seed-demo.py
```

**Phải thấy:** `seed-demo.py` kết thúc không lỗi (mất vài phút vì cổng công khai nhận 5 câu mỗi phút). Đăng nhập `lanhdao.so`, mở **Kho tri thức**: có các mục «[Minh hoạ]», hai mục trích Luật Hộ tịch 2014 mang «Còn N ngày»; không còn mục nào có «(kiểm thử». Chạy seed trước 28/02/2027.

## 7. Nấu sẵn trước giờ trình bày

Làm trong 30 phút trước khi lên sân khấu, trên máy trình chiếu, theo mục «Trước giờ G» của [kịch bản chung kết](../demo/kich-ban-chung-ket.md):

1. **Xưởng:** đăng nhập `chuyenvien.an`, mở **Xưởng**, bấm **Thử với tài liệu mẫu**, gửi. Đợi tới khi nút «Dừng» biến mất (khoảng một phút). Để nguyên tab này.
2. **MCP:** đăng nhập `lanhdao.so`, mở **Truy cập AI**, cấp một tài khoản cho chính nhóm; trong ứng dụng Claude của máy trình chiếu, thêm connector theo [Kết nối AI qua MCP](mcp-ket-noi.md) mục 4 và hỏi thử «Phường Bến Nghé cũ nay là phường nào?». Phải thấy Claude gọi `tra_phuong` và trả kèm địa chỉ `/id/…`.
3. **Câu ngoài dữ liệu:** ở Hỏi đáp, hỏi đúng câu của phần 3 trong kịch bản một lần, **không** bấm «Hỏi cán bộ». Phải ra «Tôi chưa có căn cứ để trả lời câu này». Bấm «Kết thúc phiên» sau khi thử. Nếu câu này lại được trả lời (thường vì một lần tập tay trước đó đã đưa nó qua vòng duyệt và tạo mục tri thức), đổi sang một câu ngoài dữ liệu khác cho phần 3, thử như trên cho tới khi ra «chưa có căn cứ», và sửa câu đó trong kịch bản trên máy trình chiếu.

**Mọi lần tập tay hay quay video có chạy phần 3** thì thêm « (kiểm thử)» vào cuối câu hỏi gửi Sở, để khối 6 xoá được câu đó và mục tri thức duyệt từ nó. Không có dấu này, mục tri thức ở lại và lần trình bày thật sẽ được trả lời ngay thay vì «chưa có căn cứ».

## 8. Quay video dự phòng

Sau lần diễn tập tay cuối, quay màn hình cả buổi có tiếng (trên macOS: QuickTime Player, **Tệp → Bản ghi màn hình mới**), cắt thành 7 đoạn theo bảy phần của kịch bản, đặt tên `1-chatbot.mov` … `7-mcp.mov` trên máy trình chiếu. Lần quay này cũng gửi câu phần 3 có « (kiểm thử)» (khối 7, mục 3). Xoá dữ liệu do lần quay tạo ra bằng khối 6, rồi làm lại khối 7.
