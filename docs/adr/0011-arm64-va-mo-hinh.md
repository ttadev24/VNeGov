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
# ADR 0011: Chạy trên ARM64, chọn mô hình và số lượt gọi LLM đồng thời

Trạng thái: chấp nhận. Thay phần chọn mô hình của ADR 0006. Phần chạy trên máy chủ ARM64 **chưa được kiểm chứng**: xem mục "Danh sách kiểm tra trên ARM64". Hàng `nginx` của `compose.ngoai.yml` ở mục 1 không còn: compose đó bị bỏ ở [ADR 0025](0025-luong-moi.md).

## Bối cảnh

Máy trình diễn là một máy chủ ARM64 có GPU NVIDIA và bộ nhớ hợp nhất CPU/GPU lớn. Lệnh cài từ sạch `./scripts/init-env.sh && docker compose up -d` phải chạy được trên cả `linux/amd64` và `linux/arm64`. Khán giả dùng thử cùng lúc (cỡ vài chục người), nên trợ lý không được trả lỗi 5xx ngoài ý muốn khi bị gọi đồng loạt. Mọi đo đạc dưới đây làm ngày 04/11/2026 trên máy phát triển amd64 có GPU RTX 3050 Ti Laptop 4 GB; chưa có lần chạy nào trên máy chủ ARM64.

## 1. Image Docker cho arm64

Lệnh: `docker buildx imagetools inspect <image> | grep -c 'linux/arm64'` (số dòng chứa `linux/arm64` trong manifest list).

| Image | Dùng ở | arm64 |
|---|---|---|
| `pgvector/pgvector:0.8.7-pg17` | `docker-compose.yml`, `app/compose.yml` | có (1) |
| `quay.io/keycloak/keycloak:26.0.8` | `docker-compose.yml` | có (1) |
| `curlimages/curl:8.11.1` | `docker-compose.yml`, `scripts/load-ask.sh` | có (1) |
| `postgrest/postgrest:v12.2.3` | `docker-compose.yml` | có (1) |
| `flowable/flowable-rest:7.1.0` | `docker-compose.yml` | có (1) |
| `chrislusf/seaweedfs:3.80` | `docker-compose.yml` | có (1) |
| `apache/apisix:3.11.0-debian` | `docker-compose.yml` | có (1) |
| `openbao/openbao:2.7.2` | `docker-compose.yml` | có (1) |
| `nginx:1.30.6-alpine` | `compose.ngoai.yml` (chỉ `scripts/test-federation.sh`) | có (1) |
| `ollama/ollama:0.12.6` | `app/compose.yml` | có (1) |
| `alpine:3.22.8` | `app/Dockerfile` (tầng font) | có (1) |
| `node:22.23.4-alpine` | `app/Dockerfile` | có (1) |

**Quyết định:** mọi image đều có bản `linux/arm64`, nên không thay image nào và không thêm bước `build:`. Image `app` được build tại chỗ từ `node:22.23.4-alpine`, nên trên máy ARM64 nó tự build cho arm64.

Giới hạn của lần kiểm tra này: manifest chỉ cho biết có bản arm64, không chứng minh bản đó chạy đúng. Máy phát triển không có qemu/binfmt (`docker run --platform linux/arm64 ... ollama --version` báo `exec format error`), và không image nào phải thay, nên không chạy thử image arm64 nào. Việc chạy thật do danh sách kiểm tra trên ARM64 đảm nhận.

## 2. Chọn mô hình

Bộ đánh giá là `scripts/eval-assistant.sh` (40 ca, `docs/danh-gia/danh-gia-tro-ly.md`), embedding `bge-m3` giữ nguyên (ADR 0009). Mỗi ứng viên chạy bằng `LLM_MODEL=<mô hình> scripts/eval-assistant.sh <nhãn>` trên mã nguồn commit `c0f0a42`, cùng một máy, lần lượt từng mô hình. Chỉ thử các mô hình có giấy phép OSI, gọi được công cụ trong Ollama và vừa GPU 4 GB.

| Mô hình (Ollama) | Giấy phép | Đạt | Đúng phường | Đúng thủ tục | Trích đủ căn cứ | Từ chối đúng | Chuyển cán bộ khi trả lời được | p95 mỗi lần gọi LLM | Tệp kết quả |
|---|---|---|---|---|---|---|---|---|---|
| `qwen3:4b-instruct` | Apache-2.0 | **35/40** | 26/26 | 20/24 | 4/8 | 6/6 | 0/24 | 17,4 s | `assistant-2026-11-04-qwen3-4b-control.json` |
| `granite4:micro` (IBM Granite 4.0 Micro, 3B) | Apache-2.0 | 23/40 | 19/26 | 11/24 | 1/8 | 4/6 | 10/24 | 37,8 s | `assistant-2026-11-04-granite4-micro.json` |
| `phi4-mini` (3,8B) | MIT | 16/40 | 10/26 | 0/24 | 0/8 | 6/6 | 24/24 | 62,4 s | `assistant-2026-11-04-phi4-mini.json` |

Ghi chú:
- `phi4-mini` trong Ollama 0.12.6 trả lời bằng văn bản thường, không gọi công cụ `answer` (đã thử trực tiếp với `/v1/chat/completions`), nên mọi câu cần LLM đều bị chuyển cán bộ. 16 ca đạt là các ca máy chủ tự xử lý không cần LLM (chọn phường bị chia, hỏi lại quận) và các ca mà chuyển cán bộ là đáp án đúng.
- `granite4:micro` gọi công cụ được và mọi trích dẫn đều hợp lệ (23/23), nhưng hay chuyển cán bộ khi đáng lẽ trả lời được (10/24) và trả lời 2/3 câu ngoài phạm vi thay vì chuyển cán bộ.
- **Thiên lệch:** prompt và các quy tắc kiểm tra đã được chỉnh trên chính 40 ca này với `qwen3:4b-instruct` (`docs/danh-gia/danh-gia-tro-ly.md`, mục 3), nên kết quả nghiêng về mô hình đó. Một lần chạy lại `qwen3:4b-instruct` trên cùng commit và cùng điều kiện cho đúng lại 35/40 (lần `run4` trước đó cũng 35/40), nên khoảng cách 12 ca trở lên với hai ứng viên kia lớn hơn nhiều so với độ dao động giữa các lần chạy.
- Thời gian là trên GPU 4 GB, và trong lúc đó các agent khác cũng có thể dùng GPU; chỉ nên so sánh thô.

**Quyết định:** giữ `LLM_MODEL=qwen3:4b-instruct` và `EMBED_MODEL=bge-m3` làm mặc định (`scripts/init-env.sh`, `app/compose.yml`). Bộ nhớ lớn của máy chủ ARM64 có thể cho phép một mô hình lớn hơn tốt hơn; điều đó chưa đo nên chưa đổi, và nằm trong danh sách kiểm tra.

## 3. Số lượt gọi LLM đồng thời

Có hai tham số:
- `OLLAMA_NUM_PARALLEL` (dịch vụ `ollama`): số yêu cầu một mô hình đã nạp xử lý cùng lúc. Mỗi yêu cầu cần một ngữ cảnh riêng trong bộ nhớ GPU. Ollama 0.12.6 tự đặt là 1 trên máy 4 GB (nhật ký: `OLLAMA_NUM_PARALLEL:1`).
- `LLM_CONCURRENCY` (dịch vụ `app`, `app/server/llmQueue.js`): số lượt gọi LLM mà BFF gửi cùng lúc; tối đa 50 lượt chờ thêm, mỗi lượt chờ tối đa `LLM_MAX_WAIT_SECONDS` (mặc định 30 s); quá một trong hai thì trả 503 "Hệ thống đang bận". Với bước `ai-notes`, 30 s chờ cộng 60 s gọi LLM thường vẫn dưới hẹn giờ 2 phút; nhưng bước truy xuất embedding trước đó không xếp hàng và có hạn 60 s riêng, worker hỏi việc mỗi 3 s và chạy tuần tự, nên trong trường hợp xấu nhất vẫn có thể chạm hẹn giờ. Khi đó chỉ mất ghi chú LLM, còn ghi chú theo luật vẫn đến cán bộ. Trước ADR này biến không được truyền vào container nên luôn là 4 (mặc định cũ trong mã); nay mặc định trong mã cũng là 1, bằng giá trị của compose và init-env.

Thời hạn 60 giây của mỗi lượt gọi LLM (`app/server/agent.js`) được tính từ lúc BFF gửi đi. Nếu `LLM_CONCURRENCY` lớn hơn `OLLAMA_NUM_PARALLEL`, các lượt thừa phải xếp hàng bên trong Ollama và thời gian xếp hàng đó cũng bị tính vào 60 giây; khi mỗi lượt chậm (13–17 s như lúc chạy bộ đánh giá) thì lượt thứ tư có thể chạm hạn 60 giây và thành 503 "Trợ lý AI đang không khả dụng". Đây là rủi ro suy ra từ thời gian mỗi lượt, không phải điều đã thấy: lần đo 4 / 1 bên dưới không có 503 nào. Thời gian xếp hàng trong BFF không tính vào 60 giây này, nhưng bị giới hạn riêng bởi `LLM_MAX_WAIT_SECONDS`.

Các số đo dưới đây được lấy **trước khi có giới hạn chờ 30 s** và chưa đo lại. Với giới hạn này, cùng mức tải đó thì những người hỏi sau sẽ nhận 503 "Hệ thống đang bận" thay vì chờ. Đo bằng `scripts/load-ask.sh` (30 câu hỏi cùng lúc tới `POST /public/ask`, mỗi câu từ một container riêng nên có IP riêng, như 30 người dân):

| `LLM_CONCURRENCY` / `OLLAMA_NUM_PARALLEL` | Trạng thái | p50 | p95 | Tổng thời gian |
|---|---|---|---|---|
| 4 / 1 (cấu hình cũ, máy đã nạp mô hình) | 30 × 200 | 94,4 s | 174,7 s | 185 s |
| 1 / 1 (ngay sau khi khởi động lại, gồm thời gian nạp mô hình) | 30 × 200, cả 30 là câu trả lời | 150,6 s | 232,1 s | 242 s |
| 1 / 1 (máy đã nạp mô hình) | 30 × 200, cả 30 là câu trả lời | 103,9 s | 183,7 s | 192 s |

**Quyết định:** mặc định `LLM_CONCURRENCY=1` và `OLLAMA_NUM_PARALLEL=1`, luôn đặt hai giá trị bằng nhau. Ở lần đo (trước giới hạn chờ) không có lỗi 5xx nào, cũng không có 503. Trên GPU 4 GB, 1 và 4 cho cùng thông lượng (khoảng 6,3 s cho mỗi câu trả lời, giới hạn bởi GPU), nhưng 1 không để lượt nào chờ trong Ollama khi đồng hồ 60 giây đang chạy.

**Chưa đạt mục tiêu p95 < 20 s trên máy này:** p95 là 184 s. Khi 30 câu đến cùng lúc mà GPU trả lời từng câu một, câu cuối phải chờ khoảng 30 × 6 s, nên không giá trị `LLM_CONCURRENCY` nào trên GPU 4 GB đạt được 20 s. Mục tiêu trên máy chủ ARM64: p95 < 20 s với 30 câu cùng lúc, tức cần chạy song song khoảng 10 lượt hoặc hơn ở cùng tốc độ mỗi lượt. Ví dụ `OLLAMA_NUM_PARALLEL=16` và `LLM_CONCURRENCY=16`, rồi đo lại (danh sách kiểm tra, bước 7).

## Danh sách kiểm tra trên ARM64

Người chạy ghi kết quả từng bước (đạt/không, con số) vào cuối ADR này.

1. **Cài từ sạch:** `git clone`, rồi `./scripts/init-env.sh && docker compose up -d`. Kiểm tra `docker compose ps` thấy mọi dịch vụ chạy, và `docker image inspect vnegov-app --format '{{.Architecture}}'` ra `arm64`.
2. **GPU cho Ollama:** `grep COMPOSE_FILE .env` phải có `app/compose.gpu.yml` (init-env chỉ thêm khi `docker info` có `nvidia`; nếu thiếu thì cài NVIDIA Container Toolkit rồi xóa dòng `COMPOSE_FILE` và chạy lại `init-env.sh`). Hỏi trợ lý một câu, rồi chạy `docker compose exec ollama ollama ps`: cột PROCESSOR phải là `100% GPU`. Nếu ra `CPU`, Ollama 0.12.6 có thể chưa nhận GPU của máy: thử image `ollama/ollama` mới hơn, rồi kiểm tra lại lỗi vector của `bge-m3` với đầu vào dài (`MAX_EMBED_CHARS` trong `app/server/rag.js`).
3. **Kiểm thử:** `scripts/smoke.sh` và `scripts/e2e.sh` xanh; `cd app && npm test` và `scripts/test-sql.sh` xanh (test-sql cần cơ sở dữ liệu trống: chạy ngay sau bước 1).
4. **Embedding:** `docker compose exec postgres psql -U postgres -c "SELECT count(*) FROM api.chunks WHERE embedding IS NULL"` ra 0.
5. **Bộ đánh giá với mô hình mặc định:** `scripts/eval-assistant.sh arm64`, ghi số ca đạt và thời gian mỗi lần gọi LLM; số ca đạt phải bằng 35/40 hoặc chỉ lệch 1–2 ca.
6. **Mô hình lớn hơn (khi bộ nhớ cho phép):** thử một hoặc hai mô hình giấy phép Apache-2.0 trong họ Qwen3, ví dụ `qwen3:8b` hoặc bản instruct của `qwen3:30b-a3b` (xem tên tag chính xác trên thư viện Ollama). Với mỗi mô hình: `docker compose exec ollama ollama pull <tag>`, rồi `LLM_MODEL=<tag> scripts/eval-assistant.sh arm64-<nhãn>`. Chỉ đổi `LLM_MODEL` trong `.env` nếu số ca đạt cao hơn rõ rệt (từ 2 ca trở lên) và thời gian mỗi lượt vẫn đủ cho bước 7. Nhớ thiên lệch đã nêu ở mục 2.
7. **Tải:** đặt `OLLAMA_NUM_PARALLEL=16` và `LLM_CONCURRENCY=16` trong `.env`, chạy `docker compose up -d`, rồi `scripts/load-ask.sh 30`. Đạt khi không có 5xx (ngoài 503) và p95 < 20 s. Nếu không đạt, thử 8 hoặc 32 (hai giá trị luôn bằng nhau) và ghi lại cả p95 lẫn trạng thái. `nvidia-smi` cho biết bộ nhớ đang dùng.

## Giấy phép

Qwen3-4B-Instruct-2507: Apache-2.0. bge-m3: MIT. Các ứng viên không chọn: IBM Granite 4.0 Micro (Apache-2.0), Phi-4-mini (MIT). Ollama: MIT.

## Hệ quả

- `LLM_MODEL`, `OLLAMA_NUM_PARALLEL` và `LLM_CONCURRENCY` được `scripts/init-env.sh` ghi vào `.env`; như mọi giá trị khác, init-env không đổi giá trị đã có, nên máy cũ phải tự sửa `.env`.
- Trên máy 4 GB, 30 người hỏi cùng lúc thì chỉ khoảng 5 người đầu được trả lời trong 30 s; những người sau nhận 503 "Hệ thống đang bận" (ước tính từ khoảng 6,3 s mỗi câu, chưa đo lại). Đây là lý do buổi demo phải chạy trên máy chủ có GPU lớn hơn.
