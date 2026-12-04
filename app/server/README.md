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
# app/server — BFF Fastify của Tầng 2: mọi nghiệp vụ phía máy chủ
BFF (backend for frontend) là một ứng dụng Fastify nghe cổng 8000. Nó phát các trang tĩnh do Next.js xuất ra (`web/out`), các tuyến `/public/*` cho người dân không đăng nhập, `/api/*` cho cán bộ Sở (token Keycloak), `/id/*` cho dữ liệu liên kết và `/internal/mcp/*` cho máy chủ MCP. Thư mục `agent/` chứa agent «Trợ lý dựng thủ tục» của Xưởng.

## Vị trí trong hệ thống

- Tầng 2 (`app/`). Chạy trong dịch vụ `app` của `app/compose.yml`, ảnh dựng từ `app/Dockerfile` (`CMD ["node", "server/index.js"]`). Dịch vụ `app-migrate` chạy các tệp `app/sql/*.sql` trước khi `app` khởi động.
- Gọi PostgREST và Flowable qua cổng APISIX, lưu tệp trên SeaweedFS (S3), đọc bí mật từ OpenBao, gọi LLM và các dịch vụ `asr`, `tts`, `ocr`. Sơ đồ và luồng token: [docs/architecture.md](../../docs/architecture.md).
- `server/` không được import `web/` và ngược lại; `npm run lint` chặn việc này (`app/eslint.config.js`).
- ADR chính: [0012 Next.js, BFF giữ Fastify](../../docs/adr/0012-nextjs.md), [0009 RAG bắt buộc trích dẫn](../../docs/adr/0009-rag-trich-dan.md), [0029 RAG theo liên kết](../../docs/adr/0029-rag-theo-lien-ket.md), [0041 Tiền kiểm hồ sơ](../../docs/adr/0041-tien-kiem-ho-so.md), [0027 Vòng trả lời trên Flowable](../../docs/adr/0027-vong-tra-loi-flowable.md), [0033 Chặng Làm rõ](../../docs/adr/0033-chang-lam-ro-trong-flowable.md), [0040 Agent theo kịch bản](../../docs/adr/0040-agent-theo-kich-ban.md), [0021 MCP cắm-rút](../../docs/adr/0021-mcp-cam-rut.md), [0014 OpenBao](../../docs/adr/0014-openbao.md), [0044 Mặc định chạy trên máy](../../docs/adr/0044-mac-dinh-chay-tren-may.md).

## Cấu trúc

Mỗi nhóm thường có một tệp tuyến trong `routes/` và các mô-đun nghiệp vụ ở gốc `server/`. Gần như mọi tệp có `*.test.js` đi kèm.

| Nhóm | Tệp chính | Việc của nó |
|---|---|---|
| Khởi động | `index.js` | Dựng ứng dụng (`buildApp`), đăng ký tuyến, chờ nền tảng, nạp dữ liệu (`seed.js`), triển khai quy trình Flowable, các việc định kỳ (dọn phiếu, quét câu hỏi, nâng phiên bản đến hạn, dọn lượt agent) |
| Hỏi đáp, RAG | `routes/public.js`, `assistant.js`, `rag.js`, `blocks.js`, `conversation.js`, `quoteCheck.js`, `suggestions.js`, `areas.js` | `POST /public/ask`: truy xuất trong pgvector, trả lời có trích dẫn, câu trả lời dạng khối ([ADR 0026](../../docs/adr/0026-tra-loi-dang-khoi.md)) |
| Mô hình AI | `agent.js`, `llmAnthropic.js`, `llmQueue.js`, `redact.js` | Chọn Claude hoặc Ollama, hàng đợi lượt gọi LLM, che email, số định danh và số điện thoại trước khi gửi tới mô hình ngoài máy |
| Tiền kiểm, phiếu chuẩn bị | `routes/precheck.js`, `routes/checklists.js`, `routes/forms.js`, `precheck.js`, `precheckAi.js`, `precheckPdf.js`, `checklists.js`, `sheetState.js`, `recheck.js`, `rules.js`, `publicRules.js`, `toKhai.js`, `codes.js`, `mail.js` | Xét quy tắc «nếu, thì», phiếu `PCB-…` có QR và PDF, điền sẵn tờ khai, gửi phiếu qua email |
| Tri thức, căn cứ | `routes/knowledge.js`, `routes/id.js`, `knowledge.js`, `ld.js`, `catalog.js`, `basisPath.js`, `basisSources.js`, `basisGraph.js`, `crosswalk.js`, `evidence.js` | Mục tri thức JSON-LD ([ADR 0028](../../docs/adr/0028-tri-thuc-json-ld.md)), đồ thị `/id/graph.jsonld`, đường căn cứ ([ADR 0043](../../docs/adr/0043-duong-can-cu.md)), sổ bằng chứng của `/nguon` |
| Luật theo thời gian | `lawTime.js`, `asOf.js`, `versions.js`, `lawImpact.js`, `snapshots.js`, `routes/dashboard.js` | Phiên bản thủ tục và luật có hiệu lực theo ngày, nâng phiên bản đến hạn, ảnh hưởng khi luật đổi |
| Hỏi cán bộ, vòng trả lời | `routes/questions.js`, `questions.js`, `questionSweep.js`, `questionMail.js`, `questionMigrate.js`, `questionClusters.js`, `officerDraft.js`, `officerHistory.js` | Câu hỏi `HD-…`, soạn và duyệt bốn mắt, quét định kỳ, thư nhắc |
| Làm rõ | `routes/clarify.js`, `clarify.js`, `clarifySuggest.js`, `answerSuggest.js` | Sở hỏi lại người dân, lựa chọn thành dữ kiện, AI gợi câu hỏi |
| Xưởng thủ tục | `routes/designer.js`, `routes/drafts.js`, `routes/rules.js`, `routes/readings.js`, `designer.js`, `drafts.js`, `bundles.js`, `serviceList.js`, `ruleSuggest.js`, `pending-suggestions.js` | Sửa bản nháp thủ tục, quy tắc, gói duyệt ([ADR 0036](../../docs/adr/0036-goi-duyet-thu-tuc.md)), đề xuất AI chưa rà |
| Đọc tài liệu | `docReader.js`, `docText.js`, `docTextWorker.js`, `readerLlm.js`, `readerChecks.js`, `readErrors.js` | Rút chữ PDF/DOCX rồi cho mô hình đọc ([ADR 0018](../../docs/adr/0018-doc-tai-lieu.md)) |
| Quy trình Flowable | `routes/workflow.js`, `routes/trial.js`, `workflow.js`, `luong.js`, `toBpmn.js`, `workflowSketch.js`, `qtnb.js`, `trialRun.js`, `trialJobs.js` | Triển khai BPMN của `app/processes/`, phác quy trình ([ADR 0035](../../docs/adr/0035-phac-quy-trinh.md)), chạy thử ([ADR 0038](../../docs/adr/0038-chay-thu-tren-flowable.md)) |
| Agent của Xưởng | `routes/agentRuns.js`, `agent/registry.js`, `agent/agents/dung-thu-tuc.js`, `agent/script.js`, `agent/runStore.js`, `agent/files.js`, `agent/say.js` | Khai báo agent, chạy kịch bản bước cố định, lưu dấu vết lượt chạy, giữ tệp thả trong bộ nhớ |
| Công cụ và kỹ năng agent | `agent/tools/*.js`, `agent/skills/<tên>/SKILL.md` | Công cụ như `tra_ma_thu_tuc`, `phac_quy_trinh`, `kiem_goi`; mỗi kỹ năng khai `name`, `description`, `tools` ở đầu tệp, `registry.js` kiểm khi khởi động |
| MCP | `routes/mcp.js`, `mcpAccess.js`, `mcpEvents.js` | Cấp, rút tài khoản MCP, nhật ký gọi, `/internal/mcp/ask` |
| Giọng nói | `routes/voice.js`, `voice.js`, `liveSession.js`, `tts.js`, `speech.js`, `speechToken.js` | Nhận giọng (`asr`, có WebSocket), đọc to (`tts`) có ký token ([ADR 0016](../../docs/adr/0016-giong-noi-tai-cho.md)) |
| Đọc giấy tờ | `routes/papers.js`, `paperVision.js`, `paperReader.js`, `paperCatalog.js`, `paperChecks.js`, `paperValidity.js`, `paperQuestions.js`, `paperReply.js`, `ocr.js` | Đọc ảnh giấy tờ trong khung hỏi đáp, không lưu ([ADR 0031](../../docs/adr/0031-doc-giay-bang-mo-hinh-thi-giac.md), [ADR 0023](../../docs/adr/0023-ocr-khoanh-vung.md)) |
| Nền tảng, bí mật, vai trò | `platform.js`, `secrets.js`, `vault.js`, `sigv4.js`, `roles.js`, `status.js`, `instance.js`, `forms.js` | Xác thực token, gọi cổng và S3, đăng nhập OpenBao bằng AppRole, guard vai `chuyen-vien-so`/`lanh-dao-so`, `GET /public/status`, thông tin tỉnh, lỗi HTTP |

## Chạy và kiểm thử

Unit test không cần stack Docker:

```sh
cd app && npm test                                 # toàn bộ unit test của Tầng 2, kể cả server/
cd app && node --test server/agent/registry.test.js   # một tệp
cd app && npm run lint                             # ESLint, chặn import chéo web/ và server/
```

Chạy BFF thật cần các dịch vụ của stack (OpenBao, cổng, Keycloak, S3). Cách thường dùng là dựng lại dịch vụ `app` từ gốc repo:

```sh
docker compose up -d --build app
```

`npm start` (`node server/index.js`) chỉ chạy được khi các địa chỉ đó với tới được; nó thử lại kết nối nền tảng 60 lần, mỗi lần cách 5 giây.

Các bộ kiểm cần stack đang chạy, chạy từ gốc repo khi bảng trong [CONTRIBUTING.md](../../CONTRIBUTING.md) yêu cầu: `./scripts/e2e.sh` (đổi BFF), `./scripts/eval-assistant.sh` (đổi prompt, truy xuất), `./scripts/eval-precheck.sh` (đổi `precheckAi.js`), `./scripts/e2e-mcp.sh` (đổi `/api/mcp/*`).

## Cấu hình

BFF đọc cấu hình từ biến môi trường; `app/compose.yml` truyền chúng từ `.env`. Các biến chính:

- `PORT` (mặc định `8000`), `TOKEN_ISSUER`, `PUBLIC_URL`, `TRUST_PROXY`.
- Mô hình: `LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `LLM_URL`, `LLM_MODEL`, `EMBED_MODEL`, `LLM_CONCURRENCY`, `PAPER_PROVIDER`.
- Dịch vụ phụ: `ASR_URL`, `TTS_URL`, `OCR_URL`, `OLLAMA_URL`; trong mạng Docker, `GATEWAY_URL`, `KEYCLOAK_URL`, `S3_URL` có mặc định trong `platform.js`.
- Bí mật: `OPENBAO_URL`, `BAO_APP_ROLE_ID`, `BAO_APP_SECRET_ID`. Bí mật client BFF và khoá S3 không lấy từ biến môi trường mà từ OpenBao (`kv/app`).
- Thời hạn: `CHECKLIST_TTL_DAYS`, `QUESTION_SWEEP_SECONDS`, `AGENT_RUN_RETENTION_DAYS`, `AGENT_FILE_TTL_MINUTES`, `TRIAL_MAX_AGE_MINUTES`.

Ý nghĩa và giá trị mặc định của từng biến: mục «Cấu hình» trong [README.md](../../README.md#cấu-hình) và `.env.example`.

## Xem thêm

- [README.md](../../README.md): cài đặt, cấu hình, hạn chế đã biết.
- [docs/architecture.md](../../docs/architecture.md): luồng token, luồng người dân, vòng trả lời, Xưởng, agent.
- [CONTRIBUTING.md](../../CONTRIBUTING.md): quy ước mã và bảng kiểm thử.
- Hướng dẫn: [chuyên viên Sở](../../docs/guides/chuyen-vien-so.md), [lãnh đạo Sở](../../docs/guides/lanh-dao-so.md), [kết nối MCP](../../docs/guides/mcp-ket-noi.md).
