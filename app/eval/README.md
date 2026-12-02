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
# app/eval — Bộ đo chất lượng AI với mô hình thật
Các script ở đây đo trợ lý hỏi đáp, tiền kiểm hồ sơ, đọc tài liệu và phác quy trình bằng mô hình thật, rồi chấm so với đáp án viết tay. Phép đo không chạy trong `npm test` hay CI. Kết quả là tệp JSON trong `results/`; số liệu được chép tay vào tài liệu đánh giá.

## Vị trí trong hệ thống

- Tầng 2, cạnh `app/server/`. Script import thẳng mô-đun của máy chủ (`agent.js`, `rag.js`, `assistant.js`, `precheckAi.js`, `docReader.js`…), nên đo mã của cây làm việc hiện tại, kể cả phần chưa commit.
- Ảnh `app` không chứa `app/eval/`. Ba script `scripts/eval-assistant.sh`, `eval-precheck.sh`, `eval-reader.sh` gắn `app/server` và `app/eval` chỉ đọc vào container `app` rồi chạy trong đó.
- Quyết định liên quan: [ADR 0006](../../docs/adr/0006-ollama-qwen3.md), [ADR 0009](../../docs/adr/0009-rag-trich-dan.md), [ADR 0011](../../docs/adr/0011-arm64-va-mo-hinh.md), [ADR 0018](../../docs/adr/0018-doc-tai-lieu.md), [ADR 0035](../../docs/adr/0035-phac-quy-trinh.md), [ADR 0041](../../docs/adr/0041-tien-kiem-ho-so.md).

## Cấu trúc

| Tệp / thư mục | Việc của nó |
|---|---|
| `assistant.js`, `assistant-cases.json` | Trợ lý hỏi đáp: mỗi ca có câu hỏi và kết quả mong đợi (phường, thủ tục, loại trả lời). Đọc bí mật từ OpenBao như máy chủ |
| `precheck.js`, `precheckScore.js`, `precheck-cases.json` | Tiền kiểm thủ tục 1.004873: ba nhóm ca `guess` (đoán hoàn cảnh), `fill` (điền tờ khai), `names` (che tên người) |
| `reader.js`, `readerScore.js`, `reader-cases.json` | Đọc tờ khai từ tài liệu; mỗi văn bản đọc `EVAL_RUNS` lần. Thoát mã 3 khi không qua ngưỡng |
| `docs/` | Văn bản mẫu PDF, DOCX (`qt*`, `tk*`, `edge-*`) và đáp án `docs/answers.json`; một số kiểm thử trong `app/server/` cũng đọc chúng |
| `workflow-sketch.mjs` | Phác quy trình bằng một câu, trên năm quy trình của `app/data/qtnb/hcm-3424.json` |
| `speech-cases.json` | Cặp câu viết và câu đọc cho bước chuyển chữ đọc; `app/server/speech.test.js` và `scripts/e2e.sh` dùng, không có script đo riêng |
| `results/` | Kết quả JSON, tên `<bộ>-<ngày>[-nhãn].json`, giữ trong git làm bằng chứng cho số trong tài liệu |

Phần chấm (`precheckScore.js`, `readerScore.js`) có kiểm thử đơn vị trong `app/server/*.test.js`, chạy cùng `cd app && npm test`.

## Chạy và kiểm thử

```bash
./scripts/eval-assistant.sh [nhãn]   # stack đang chạy, cần mô hình AI
./scripts/eval-precheck.sh [nhãn]    # cần ảnh app đã dựng và mô hình AI đang chạy
./scripts/eval-reader.sh [nhãn]      # cần Ollama đang chạy; thất bại khi không qua ngưỡng
```

- Nhãn chỉ gồm chữ thường, số và dấu gạch ngang. Tệp ra: `app/eval/results/<bộ>-<ngày>[-nhãn].json`, kèm commit đang dùng (`-dirty` khi có sửa chưa commit).
- Nhóm ca `knowledge` của bộ trợ lý cần mục tri thức do `./scripts/seed-demo.py` tạo.
- `workflow-sketch.mjs` chạy từ `app/` (đã `npm ci`), không qua container; lệnh đầy đủ ở [docs/danh-gia/danh-gia-tro-ly.md](../../docs/danh-gia/danh-gia-tro-ly.md).
- Kết quả `law-mapping-*` đến từ `scripts/eval-law-mapping.mjs`; lệnh ở mục "Số đo AI ghép luật" của [README](../../README.md).
- `EVAL_SELFTEST=1` với `reader.js` hoặc `workflow-sketch.mjs` chỉ kiểm bộ chấm.

## Cấu hình

- Mô hình và nhà cung cấp theo `.env` như máy chủ (`LLM_PROVIDER`, `LLM_MODEL`, `ANTHROPIC_API_KEY`…), xem mục [Cấu hình](../../README.md#cấu-hình) của README.
- `eval-reader.sh` chuyển `READER_MODEL`, `OLLAMA_URL`, `READER_CONTEXT`, `EVAL_RUNS` (mặc định 3 lần) từ shell vào container khi chúng được đặt; `ENV_FILE` chọn tệp môi trường khác `.env`.
- `EVAL_COMMIT` do ba script trên đặt. `EVAL_CASES` chọn một phần mã thủ tục cho `workflow-sketch.mjs`.

## Xem thêm

- [README](../../README.md), mục "Đánh giá trợ lý"
- [docs/danh-gia/danh-gia-tro-ly.md](../../docs/danh-gia/danh-gia-tro-ly.md), [docs/danh-gia/danh-gia-tien-kiem.md](../../docs/danh-gia/danh-gia-tien-kiem.md)
- [docs/architecture.md](../../docs/architecture.md)
- [CONTRIBUTING.md](../../CONTRIBUTING.md): khi nào phải chạy từng bộ đo
