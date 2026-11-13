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
# Kiến trúc

Hệ thống chia thành ba lớp. Mọi nghiệp vụ phường, xã nằm ở Tầng 2 (`app/`); Tầng 1 giữ tổng quát và không biết "phường", "thủ tục" hay "giấy xác nhận tình trạng hôn nhân" là gì.

```mermaid
flowchart TB
  subgraph Client["Lớp người dùng"]
    ND["Người dân (trình duyệt, điện thoại)"]
    CB["Cán bộ phường (Một cửa, Công chức, Lãnh đạo)"]
    QT["Quản trị nghiệp vụ"]
    TP["Bên nhận giấy (quét QR, không đăng nhập)"]
    AI["AI của đơn vị ngoài (Claude, ChatGPT)"]
  end
  subgraph T2["Tầng 2: trợ lý thủ tục một cửa (app/)"]
    WEB["Web Next.js (trang tĩnh) + keycloak-js"]
    BFF["BFF Fastify :8000<br/>/public/ask, /public/transcribe, /api/*, /id/*, /v/:id"]
    WK["Worker ai-notes + issue-document<br/>(Flowable external worker, chạy trong BFF)"]
    LLM["Ollama: qwen3:4b-instruct, bge-m3"]
    ASR["asr: Gipformer + sherpa-onnx (CPU)"]
    TTS["tts: VieNeu-TTS v3 Turbo + onnxruntime (CPU)"]
    DATA["app/data: địa giới, điều luật, thủ tục"]
    SQL["app/sql: areas, laws, services, chunks (pgvector),<br/>requests, documents, document_events,<br/>packages, installations, package_events"]
    TPL["toBpmn: sinh BPMN từ luồng thủ tục"]
    MCP["mcp: FastMCP :3100, sáu công cụ chỉ đọc<br/>(tuỳ chọn, compose.mcp.yml)"]
  end
  subgraph T1["Tầng 1: nền tảng lõi (headless)"]
    KC["Keycloak: định danh, SSO"]
    GW["APISIX :9080: cổng API, kiểm tra token"]
    PG[("PostgreSQL 17 + pgvector + PostgREST<br/>schema api, row-level security")]
    FL["Flowable REST: động cơ BPMN"]
    S3[("SeaweedFS: S3")]
  end
  ND --> WEB
  CB --> WEB
  QT --> WEB
  TP -->|"GET /v/{mã}"| BFF
  WEB --> BFF
  WEB -->|"đăng nhập"| KC
  BFF -->|"/data (token người dùng hoặc vnegov-bff)"| GW
  BFF -->|"/workflow (token vnegov-bff)"| GW
  WK -->|"/workflow-jobs (token vnegov-bff)"| GW
  BFF --> S3
  BFF --> LLM
  BFF --> ASR
  BFF --> TTS
  WK --> LLM
  GW --> PG
  GW --> FL
  KC -. "JWKS" .-> GW
  KC -. "JWKS" .-> PG
  DATA -->|"seed lúc khởi động"| BFF
  TPL -->|"xuất bản thủ tục = triển khai svc-mã"| FL
  SQL --> PG
  AI -->|"/mcp + Bearer (OAuth, PKCE)"| GW
  AI -->|"đăng nhập"| KC
  GW -->|"/mcp, /.well-known/…"| MCP
  MCP -->|"introspection (token vnegov-mcp)"| KC
  MCP -->|"/public/*, /id/*, /internal/mcp/* (token vnegov-mcp)"| BFF
```

## Luồng token

Danh tính cầm token: người dùng, dịch vụ nền tảng `vnegov-bff`, và khi MCP bật (`compose.mcp.yml`, [ADR 0021](adr/0021-mcp-cam-rut.md)) thêm dịch vụ `vnegov-mcp` và tài khoản MCP của đơn vị ngoài.

| Danh tính | Lấy token thế nào | Gọi được gì | Ai chặn |
|---|---|---|---|
| Người dùng (`citizen`, `mot-cua`, `cong-chuc`, `lanh-dao`, `designer`, `designer-bo`) | Đăng nhập Keycloak, client `vnegov-web` (PKCE). Token có claim `role = app_user`; ba vai của phường có thêm claim `ward_code` | `/data/*` (PostgREST) với row-level security: người dân chỉ thấy hồ sơ của mình (`api.requests.owner`), chỉ đọc được thủ tục `xuat-ban`. Không gọi được `/workflow*` | APISIX: `/workflow*` từ chối token có `azp` khác `vnegov-bff` (403) |
| `vnegov-bff` | Client credentials, client `vnegov-bff`. Token có claim `role = app_service` | `/workflow/*`, `/workflow-jobs/*`, và `/data/*` với vai trò `app_service` (seed dữ liệu, embedding, ghi sổ, trình thiết kế) | Chỉ BFF và các script `scripts/*.sh` giữ `BFF_CLIENT_SECRET` |
| `vnegov-mcp` (chỉ khi MCP bật) | Client credentials, client `vnegov-mcp` (chỉ service account, không vai nào, `fullScopeAllowed=false`) | Introspection token MCP ở Keycloak; `POST /internal/mcp/events` (ghi một dòng nhật ký) và `POST /internal/mcp/ask` (trả lời như `/public/ask`, qua cổng LLM riêng của MCP) | BFF: `/internal/mcp/*` kiểm chữ ký bằng JWKS, issuer và `azp = vnegov-mcp` (401 nếu token sai, 403 nếu `azp` khác). Chỉ dịch vụ `mcp` giữ `MCP_CLIENT_SECRET` |
| Tài khoản MCP (vai `mcp-khach`, chỉ khi MCP bật) | Đăng nhập Keycloak qua client MCP của đơn vị: `mcp-claude` (mã uỷ quyền + PKCE S256, bí mật `MCP_CONNECTOR_SECRET`) hoặc client tự đăng ký khi `MCP_ALLOW_DCR=true`; scope `mcp` đặt `aud` = `MCP_PUBLIC_URL`. Vai đi theo nhóm `mcp-khach`, do cán bộ Sở cấp ở `/truy-cap-mcp` | Chỉ `/mcp`: sáu công cụ chỉ đọc trên dữ liệu công khai. Token không mang claim `role` của PostgREST (client MCP không có mapper `postgrest-role`) | Dịch vụ `mcp`: kiểm JWT (JWKS, `iss`, `aud`, `exp`), rồi introspection (nhớ 5 giây) và vai `mcp-khach`, scope `mcp` trong kết quả introspection; thiếu vai 403, token hết hiệu lực 401. Thu hồi = rời nhóm, xoá chấp thuận, đăng xuất |
| Không đăng nhập | Không có token | `POST /public/ask` (10 câu/phút/IP), `GET /public/transcribe/live` (WebSocket, nhận giọng nói trực tiếp, 10 kết nối/phút/IP), `POST /public/transcribe` (nhận một tệp WAV, 10 lần/phút/IP), `GET /public/voice`, `GET /public/services`, `/public/areas`, `/id/*`, `/id/graph.jsonld`, `GET /v/{mã}` và `/public/verify/{mã}` (30 lần/phút). BFF tự gọi Tầng 1 bằng token `vnegov-bff` | BFF: chỉ trả dữ liệu công khai; trang kiểm chứng chỉ lộ họ tên viết tắt |

PostgREST đăng nhập bằng role `authenticator` rồi chuyển sang role ghi trong claim `role` của token (`anon`, `app_user`, `app_service`). Claim này do mapper `postgrest-role` của từng client Keycloak đặt.
Flowable chỉ biết một tài khoản quản trị, nên BFF kiểm tra quyền trên từng task (`allowedTask` trong `app/server/routes/tasks.js`): một task của bước nào trong luồng của hồ sơ (mã bước là khoá task), kể cả `xac-minh`, chỉ cho người có đúng vai của bước (nhóm ứng viên `candidateGroups` của task) và có `ward_code` bằng biến quy trình `wardCode` (do BFF đặt lúc nộp, không lấy từ cột `api.requests.ward_code` mà người dân ghi được); task `supplement` chỉ cho người nộp.

**MCP cắm-rút** ([ADR 0021](adr/0021-mcp-cam-rut.md), [hướng dẫn](guides/mcp-ket-noi.md)). APISIX chỉ là cổng biên cho `/mcp`, `/.well-known/oauth-protected-resource/mcp`, `/.well-known/oauth-authorization-server/*` và `/.well-known/openid-configuration/*` (giới hạn theo địa chỉ, thân tối đa 64 KB, chuyển nguyên `Authorization` và `Host`); không dùng `openid-connect` cho tuyến này, dịch vụ `mcp` là nơi duy nhất quyết định token hợp lệ. `mcp` gọi năm tuyến công khai của BFF không kèm token và không kèm `X-Forwarded-For`, còn `hoi_tro_ly` đi `POST /internal/mcp/ask` bằng token `vnegov-mcp`. BFF quản lý tài khoản MCP bằng client `vnegov-guest` (`/api/mcp/*`: Sở ghi, Bộ đọc) và ghi nhật ký vào `api.mcp_events` (không có cột nội dung). Tắt MCP thì APISIX trả 503 cho `/mcp` (504 trong tối đa khoảng 12 giây ngay sau khi container dừng), mọi tuyến khác không đổi.

Trên GX10, Traefik (ngoài kho mã) có một router bắt-hết đưa mọi đường của tên miền vào BFF, nên `/internal/mcp/*` cũng ra được Internet: chốt duy nhất của hai tuyến này là BFF kiểm `azp = vnegov-mcp`. `/mcp` cần một router Traefik riêng tới APISIX (đoạn mẫu trong hướng dẫn); không đường nào khác của APISIX được mở ra.

## Luồng một câu hỏi

Trang Hỏi đáp ở `/hoi-dap`; trang `/` là cổng tổng quan. Ô hỏi ở cổng mở `/hoi-dap?hoi=<câu>`, trang Hỏi đáp hỏi một lần rồi bỏ tham số khỏi địa chỉ. Máy chủ trả 302 cho `/?cao-tuoi=…` sang `/hoi-dap?cao-tuoi=…` để mã QR đã in vẫn mở đúng chế độ người cao tuổi.

1. **Địa danh trước, LLM sau** (`app/server/areas.js`): nhận diện tên phường, xã, quận cũ hoặc mới trong câu hỏi bằng dữ liệu `api.areas` / `api.legacy_areas`. Phường cũ bị chia ⇒ trả danh sách phường mới (`isDefaultNewWard` được đánh dấu) để người dân chọn, không gọi LLM. Tên trùng ⇒ hỏi lại quận, huyện. Địa danh ngoài TP.HCM ⇒ nói rõ ngoài phạm vi.
2. **Truy xuất** (`rag.js`): embedding `bge-m3` của câu hỏi (đã bỏ tên địa danh) so với `api.chunks` (pgvector): mỗi khoản điều luật, mỗi thủ tục đang xuất bản và đoạn mô tả địa giới là một đoạn; giữ tối đa một đoạn địa giới.
3. **Trả lời** (`assistant.js`, `agent.js`): LLM phải gọi công cụ `answer` với văn bản và mã trích dẫn. Câu về phường mới do máy chủ tự viết từ dữ liệu địa giới, không để LLM nêu.
4. **Kiểm tra**: mọi trích dẫn phải nằm trong tập vừa truy xuất; mọi con số kèm đơn vị (đồng, ngày, giờ, tháng...) phải có trong một đoạn được trích; số viết bằng chữ không được nhận. Không đạt ⇒ câu trả lời là đúng chuỗi "Tôi chưa có căn cứ để trả lời, đã chuyển câu hỏi cho cán bộ." và câu hỏi vào `api.referred_questions`.
5. **Mã thủ tục** cho nút "Tạo hồ sơ" do máy chủ suy ra từ thủ tục được trích, không lấy từ LLM.

Mỗi lượt gọi LLM xếp hàng trong BFF (`llmQueue.js`, `LLM_CONCURRENCY`, tối đa 50 lượt chờ, mỗi lượt chờ tối đa `LLM_MAX_WAIT_SECONDS` = 30 s, quá một trong hai thì 503 "Hệ thống đang bận"). Xem [ADR 0009](adr/0009-rag-trich-dan.md), [ADR 0011](adr/0011-arm64-va-mo-hinh.md).

**Nhận giọng nói** ([ADR 0016](adr/0016-giong-noi-tai-cho.md)): trình duyệt mở WebSocket `/public/transcribe/live` và gửi âm thanh 16 kHz mono (khung khoảng 85 ms, `web/components/MicButton.js`, `web/public/pcm-worklet.js`, `web/lib/pcm.js`). Cứ 0,5 giây BFF (`liveSession.js`) cho dịch vụ `asr` nhận lại toàn bộ âm thanh đã nghe và gửi chữ tạm về, nên chữ hiện dần lúc người dùng nói; khi người dùng dừng, chữ cuối cùng thay chữ tạm. `asr` (`voice/asr/server.py`: Gipformer chạy bằng sherpa-onnx, chỉ nghe trong mạng Docker) giải mã 2 giây âm thanh trong chưa đầy 0,1 giây, nên giải mã lại từ đầu mỗi nửa giây vẫn nhẹ. Hàng đợi riêng (`ASR_CONCURRENCY`, `VOICE_MAX_WAIT_SECONDS`), tối đa 30 giây mỗi lượt nói. Chữ trả về hiện trong ô hỏi để người dùng sửa, rồi mới đi qua `/public/ask` như câu gõ. `app` không phụ thuộc `asr`: vắng `asr` thì `GET /public/voice` trả `{"asr":false}` và trang ẩn nút micro.

**Đọc to** ([ADR 0016](adr/0016-giong-noi-tai-cho.md)): dịch vụ `tts` (`voice/tts/server.py`, chỉ nghe trong mạng Docker, chạy người dùng không phải root) nhận `POST /speak` một câu (tối đa 400 ký tự) và trả PCM 16-bit mono 48 kHz (`audio/L16;rate=48000;channels=1`, byte little-endian), `POST /normalize` trả chữ mà `sea-g2p` đọc ra, `GET /` báo mô hình đã nạp. Mô hình và codec nằm sẵn trong ảnh, ghim theo commit và kiểm `sha256`; `HF_HUB_OFFLINE=1` nên không tải gì lúc chạy. Một khoá sinh, mỗi lần một câu. Đường đi trong BFF: `POST /public/ask` chuyển chữ trả lời thành lời đọc (`speech.js`: số hiệu văn bản, số 0 đứng đầu, "TP.", ngày thiếu năm, mã mẫu và đường dẫn được viết lại; phần còn lại để `sea-g2p`), tách câu (≤ 256 ký tự, câu đầu ngắn, tối đa 10) rồi ký lời đọc của từng câu bằng HMAC (`speechToken.js`, khoá ngẫu nhiên mỗi lần khởi động, hạn 24 giờ) và trả `speech: [{ start, end, token }]` cùng vị trí trong chữ hiện trên màn hình. `GET /public/speech/:token` chỉ nhận mã do máy chủ ký (không có đường nào nhận chữ từ trình duyệt), xếp câu vào hàng `tts` riêng (`TTS_CONCURRENCY`), cho `asr` nghe lại câu đã sinh và chỉ trả PCM khi cùng các từ chỉ số và sai không quá `TTS_VERIFY_MAX_WER` số từ (thử lại `TTS_RETRIES` lần); câu không qua kiểm trả 422, `tts` hoặc `asr` vắng thì 503 và `GET /public/voice` báo `speak: false` để trang ẩn nút đọc to. Câu đã đọc được giữ trong bộ nhớ (LRU 20 MB); hai câu cố định ("chưa có căn cứ", "hệ thống đang bận") được đọc sẵn lúc khởi động. Trình phát trên trang (`web/lib/player.js`): một `AudioContext` riêng (tách khỏi micro vì trên iPhone context đã ghi âm có thể phát nhỏ qua loa thoại), mở khoá trong cú chạm Gửi, micro, Đọc to hoặc chọn phường; tải câu kế tiếp trong lúc câu hiện tại đang phát, phát nối từng câu, và báo `sentence(i)` để `ReadAloud` tô sáng đúng đoạn `text.slice(start, end)`. Câu trả lời 422 hoặc 503 bị bỏ qua kèm ghi chú, mã hết hạn (404) dừng lượt đọc, context bị chặn thì báo `blocked`. Chạm micro, gửi câu mới, Esc hoặc rời trang gọi `stop()`: tắt tiếng và huỷ mọi request. Đầu ra đi qua một `GainNode` (`player.output`) để lát 4 cắm bộ phân tích cho nhân vật 3D.

## Luồng một hồ sơ, từ câu hỏi đến quét QR

```mermaid
sequenceDiagram
  autonumber
  actor ND as Người dân
  participant BFF
  participant FL as Flowable
  participant DB as PostgreSQL (api)
  participant AI as Ollama
  actor CB as Một cửa, Công chức, Lãnh đạo
  actor TP as Bên nhận
  ND->>BFF: Hỏi "Phú Cường, Thủ Dầu Một, xin xác nhận tình trạng hôn nhân?"
  BFF->>DB: Tra địa giới, truy xuất đoạn (pgvector)
  BFF->>AI: Câu hỏi + đoạn truy xuất
  AI-->>BFF: answer(text, citations)
  BFF-->>ND: Phường mới + giấy tờ, lệ phí, thời hạn kèm trích dẫn, nút "Tạo hồ sơ"
  ND->>BFF: Lời kể → POST /api/requests/draft
  BFF->>AI: Điền sẵn các trường của tờ khai
  ND->>BFF: Sửa, gửi hồ sơ (phường nộp, tệp đính kèm)
  BFF->>FL: Khởi tạo svc-<mã> (initiator, wardCode, flow, deadlineAt)
  CB->>BFF: Hàng việc của phường mình theo vai, kèm đồng hồ hạn
  CB->>BFF: Một cửa tiếp nhận
  BFF->>FL: Hoàn thành bước đầu (decision)
  FL-->>BFF: Việc ai-notes (external worker)
  BFF->>AI: So hồ sơ với giấy tờ yêu cầu và điều luật
  AI-->>BFF: Ghi chú kèm trích dẫn (không có quyết định)
  BFF->>FL: Hoàn thành ai-notes (aiNotes)
  CB->>BFF: Công chức xử lý các bước của mình (bước đầu tiên xem "AI lưu ý"), có thể chuyển xác minh
  CB->>BFF: Lãnh đạo ký duyệt hoặc trả về (có lý do)
  BFF->>FL: Hoàn thành từng bước tới bước ký (decision)
  FL-->>BFF: Việc issue-document (chỉ thủ tục cấp giấy), sau khi Lãnh đạo ký
  BFF->>BFF: Sinh PDF A4 có QR, tính SHA-256, lưu SeaweedFS
  BFF->>DB: issue_document → dòng documents + sự kiện cap (chuỗi băm)
  CB->>BFF: Một cửa trả kết quả (bước sau ký)
  ND->>BFF: Tải PDF ở "Hồ sơ của tôi"
  TP->>BFF: Quét QR → /v/{mã}
  BFF->>DB: verify_document
  BFF-->>TP: HỢP LỆ / HẾT HẠN / ĐÃ THU HỒI (họ tên viết tắt)
```

Các điểm cần nhớ:

- **AI không quyết định.** Bước `ai-notes` (chạy trên đường đi tới bước Công chức đầu tiên) chỉ ghi chú và cảnh báo kèm căn cứ; quyết định là biến `decision` của từng task, chỉ người đúng vai và đúng phường hoàn thành được. Nếu worker không chạy, hẹn giờ 2 phút trong BPMN đẩy hồ sơ sang công chức không kèm ghi chú.
- **Luồng sinh từ `luong.yaml`.** `toBpmn` dựng mỗi bước (3 đến 12 bước) thành một user task có khoá là mã bước và `candidateGroups` là vai của bước, nối theo thứ tự khai báo; `defaultFlow` giữ ba bước `tiep-nhan`, `tham-dinh`, `ky`. Bước Lãnh đạo cuối cùng là bước ký duyệt; nếu sau nó không có bước Một cửa thì `toBpmn` tự thêm `tra-ket-qua` với 0 giờ. Quyết định theo loại bước (`decisionsOf` trong `app/server/flow.js`; `decisionTargets` trong cùng tệp nói mỗi quyết định dẫn tới bước nào, và `toBpmn` dựng đường nối từ chính bảng đó): bước đầu `chuyen-tiep`; Một cửa trước bước ký `chuyen-tiep`, `tra-ve`; Công chức trước bước ký `chuyen-tiep`, `tra-ve`, `tra-lai`, `tu-choi`, thêm `xac-minh` ở bước gắn nhánh (`xac_minh.buoc`, vắng thì bước Công chức đầu tiên); Lãnh đạo thường `chuyen-tiep`, `tra-ve`; bước ký `duyet`, `tra-ve`; `xac-minh` chỉ có `xong` và đi tiếp tới bước ngay sau bước gắn nhánh; sau bước ký `da-tra`. Lý do bắt buộc với `tra-lai`, `tu-choi`, `tra-ve`, `xong`. Task `issue` (chỉ thủ tục cấp giấy) chạy ngay sau `duyet`. `flowErrors` (`app/server/layers.js`) kiểm luật luồng lúc xuất bản, cài gói và nâng cấp; mã bước theo `STEP_CODE`, không dùng mã dành riêng của quy trình.
- **Bổ sung.** Chỉ bước Công chức trước bước ký mới trả lại bổ sung (bắt buộc ghi lý do); Một cửa chỉ tiếp nhận và chuyển tiếp (`docs/idea/v1/06`), nên gửi `tra-lai` ở bước Một cửa bị 400. Hồ sơ về task `supplement` của người nộp; nộp lại thì quay về đúng bước đã yêu cầu (`supplementFrom`, cổng `gwResubmit`), và nếu là bước Công chức đầu tiên thì AI ghi chú lại trước. Thời gian người dân chờ không tính vào hạn: khi nộp bổ sung, BFF dời `deadlineAt` đúng bằng số giờ làm việc đã chờ.
- **Trả về.** `tra-ve` (bắt buộc ghi lý do, 1 đến 500 ký tự) đưa hồ sơ về bước đường chính ngay trước, không phải bước xác minh; người xử lý thấy lý do ở việc kế tiếp và hạn hồ sơ không được đặt lại. `duyet` ghi `result`, `signed_by` và họ tên, chức vụ in lên giấy (`signed_by_name` lấy claim `name`, thiếu thì tên đăng nhập; `signed_by_title` lấy claim `chuc_vu`, thiếu thì rỗng; luôn ghi đè giá trị cũ); người ký không được là người hoàn tất gần nhất của bước ngay trước (`<mã bước trước>_by`, nếu trùng là 403), nên phường một tài khoản Lãnh đạo không dùng hai bước Lãnh đạo liền nhau. Cấp giấy lỗi quay về bước ký và xoá `result`.
- **Đồng hồ hạn.** Hạn không lưu vào `dueDate` của Flowable. Lúc nộp BFF ghi hai biến quy trình: `flow` (các bước, vai, số giờ, nhánh) và `deadlineAt` (lúc nộp cộng tổng giờ các bước trên đường chính, tính theo lịch `WORK_HOURS`, `WORK_DAYS`, `WORK_TZ`). `/api/tasks` tính hạn bước (lúc tạo task cộng số giờ của bước, không quá `deadlineAt`) và số giờ còn lại tại thời điểm đọc, rồi trả thêm `due`, `remainingHours` và trạng thái đồng hồ; hồ sơ đang chạy vì thế giữ hạn cũ khi gói được nâng cấp. Khi công chức chọn xác minh, BFF cộng số giờ của nhánh vào `deadlineAt` đúng một lần (`xac_minh_da_cong`). Nhánh không nằm trong tổng đường chính; chỉ khi gói quốc gia đặt `x:verificationTime` thì giờ đường chính cộng giờ nhánh bị chặn bởi trần đó lúc xuất bản và cài gói (không ảnh hưởng hồ sơ đã nộp). Các hàm tính giờ (`app/server/workHours.js`, `deadlines.js`) là hàm thuần nhận giờ hiện tại làm tham số.
- **Sổ ghi chỉ thêm.** `api.documents` và `api.document_events` có trigger chặn `UPDATE`, `DELETE`, `TRUNCATE`. Mỗi sự kiện chứa SHA-256 của sự kiện trước; sự kiện `cap` còn niêm phong dòng giấy. `api.verify_ledger()` duyệt cả chuỗi. Xem [ADR 0007](adr/0007-so-ghi-postgresql.md).
- **Trạng thái giấy suy ra, không lưu.** `hop-le`, `het-han`, `da-thu-hoi` tính từ sự kiện mới nhất và hạn dùng (6 tháng, NĐ 123/2015 Điều 23).

## Thủ tục và dữ liệu liên kết

- **Một thủ tục là một bản ghi JSON-LD** `GovernmentService` trong `api.services` (bốn thủ tục gốc nạp từ `app/data/services/`). Luồng Flowable `svc-<mã>` do `toBpmn` (`app/server/designer.js`) sinh từ luồng của thủ tục (`x:flow`, nhánh `x:xacMinh`) và các trường tờ khai. Xuất bản từ trình thiết kế: kiểm tra rào chắn → triển khai BPMN qua `/workflow` → ghi `xuat-ban` → cập nhật đoạn RAG. Xem [ADR 0010](adr/0010-thiet-ke-thu-tuc.md) và [hướng dẫn](guides/them-quy-trinh.md).
- **URI ổn định** dưới `${PUBLIC_URL}/id/`: `legacy-area/<mã>` (phường cũ, `dcterms:isReplacedBy` các phường mới), `area/<mã>`, `service/<mã>` (`legislation` trỏ tới từng Điều, `areaServed`), `law/<số hiệu>/dieu-<n>`. Trình duyệt nhận trang HTML, `Accept: application/ld+json` nhận JSON-LD; `/id/graph.jsonld` là cả đồ thị. Xem [ADR 0008](adr/0008-json-ld.md).

## Chốt chặn hiệu lực, sổ bằng chứng và trang `/nguon`

Luật có thể nằm trong kho trước ngày hiệu lực (Luật Hộ tịch 03/2026/QH16, từ 01/3/2027) hoặc có ngày cuối còn hiệu lực. `app/server/lawTime.js` có ba hàm thuần, đều nhận ngày dạng `YYYY-MM-DD` làm tham số: `inForce(effectiveFrom, today)` chỉ xét ngày bắt đầu (thiếu ngày thì coi là đang hiệu lực); `lawInForce(law, today)` đúng khi `effective_from <= today <= effective_to`, thiếu đầu nào thì đầu đó mở (`api.laws.effective_to`, migration `010_law_validity.sql`, thiếu cột ở bản đệm cũ đọc như không có ngày cuối); `lawStatus(law, today)` trả `expired`, `pending` hoặc `ok`, và `expired` được xét trước `pending`. `todayVN` là ngày hôm nay theo giờ Việt Nam từ đồng hồ máy chủ; khi người dùng chọn «Xem như ngày» thì ngày đó (`asOf`, mục «Luật theo thời gian») thay `todayVN` ở mọi nơi dưới đây. Nơi dùng: `rag.retrieve` dùng `lawInForce` để bỏ đoạn của điều luật không còn hay chưa hiệu lực trước khi cắt lấy k đoạn (nên trợ lý không trích nó; lọc ở mã vì `match_chunks` đã lấy dư gấp ba lần, không có migration); `GET /api/designer/articles` cũng dùng `lawInForce` để không liệt kê điều của luật đó; `citationStatus` (`layers.js`) dùng `lawStatus` và trả theo thứ tự ưu tiên `missing`, `replaced`, `expired` (kèm `effectiveTo`), `pending` (kèm `effectiveFrom`), `ok`. `pending` và `expired` chỉ cảnh báo: `legalPending` của Kho cho chip «Có căn cứ chưa có hiệu lực», `legalExpired` cho chip «Có căn cứ hết hiệu lực» (và `legalOk` chỉ đúng khi không có căn cứ bị thay thế hay hết hiệu lực), Xưởng hiện `citationWarnings` ở ô Mã thủ tục, ô căn cứ và hộp xác nhận xuất bản, và không có nơi nào chặn cài hay xuất bản. Điều luật ở `/id/law/...` mang `validFrom` và `validThrough` (`ld.js`, `lawStatus`), và `/id/graph.jsonld` vẫn liệt kê mọi điều.

Dữ liệu để chứng minh nguồn nằm trong `app/data/` và chỉ đọc: `evidence/evidence.json` (tài liệu đã đọc, khẳng định kèm đoạn trích và mức kiểm, danh sách cần xác minh), `crosswalk/luat-ho-tich-2014-2026.json` (đối chiếu hai luật) và `qtnb/` (quy trình nội bộ TP.HCM theo QĐ 3424 và bảng so sánh 2.000635 giữa các tỉnh). `loadEvidence` (`app/server/evidence.js`) nạp và kiểm chúng một lần ở `buildApp`, trước khi lắng nghe: tệp sai hình dạng hoặc đoạn trích không phải đoạn con nguyên văn của điều luật trong kho thì máy chủ không khởi động. Mỗi `id` cần xác minh phải có tiêu đề trong `docs/du-lieu-can-xac-minh.md`; điều này do test `evidence.test.js` giữ, không phải máy chủ, vì ảnh Docker của ứng dụng không chứa `docs/`. Kết quả phục vụ ở `GET /public/evidence` (công khai, 60 lần mỗi phút); bước ghi chú của quy trình (`remark`) không nằm trong câu trả lời. Trang `/nguon` (`app/web/app/(main)/nguon/page.js`, logic hiển thị ở `app/web/lib/evidence.js`) là trang công khai đọc từ đó, với bốn phần Bằng chứng, Đối chiếu, Quy trình nội bộ và Cần xác minh. Ba mức kiểm là `khop-van-ban-goc`, `cac-nguon-lech-nhau` và `chua-doi-chieu-duoc`; không có mức nào gọi là «đã thẩm định». Dữ liệu `qtnb/` chỉ để hiển thị: Xưởng, Flowable và `defaultFlow` không đọc nó.

Cổng ở trang `/` (`app/web/app/(main)/page.js`, `components/portal/`) chỉ đọc tuyến công khai: `/public/instance`, `/public/services`, `/public/areas`, `/packages/catalog.jsonld`, `/public/evidence` (đọc khi trình duyệt rảnh) và `/public/status`; riêng ghi chú của ô Cập nhật luật đọc `/api/law-updates` khi tài khoản có vai Sở hoặc Bộ. Mọi lựa chọn dữ liệu (gói mới nhất theo ngày đang xem, câu chữ của hero, số liệu ẩn khi không đọc được) là hàm thuần trong `app/web/lib/portal.js`. Trang cần vai (Hàng đợi, Xưởng, Kho, Cập nhật luật) mời đăng nhập hoặc báo thiếu vai thay vì báo không tìm thấy (`pathGate` trong `app/web/lib/nav.js`).

Trạng thái hệ thống cho cổng ở trang `/` phục vụ ở `GET /public/status` (công khai, 60 lần mỗi phút; `app/server/status.js`). Máy chủ hỏi tám dịch vụ song song, mỗi dịch vụ hạn 2 giây: cơ sở dữ liệu (một lần đọc qua gateway), Keycloak, OpenBao (`/v1/sys/health`, chỉ 200 khi đã mở khoá), Flowable (qua gateway), kho tệp (HEAD bucket đã ký), mô hình AI (`LLM_URL/models`), ASR và TTS. Kết quả giữ 30 giây và các lượt gọi đến cùng lúc dùng chung một lần kiểm, nên lưu lượng không nhân số lần hỏi. Dịch vụ tắt có chủ ý (`LLM_ENABLED=false`, `VOICE_ENABLED=false`) là `off` và không bị hỏi. Phần liên thông đọc các nguồn đã bật trong `api.package_sources`: tên, mã nhà phát hành, lần đọc danh mục thành công gần nhất và danh mục có ký hay không. Câu trả lời chỉ có tên và trạng thái, không có địa chỉ, phiên bản hay nội dung lỗi.

## Luật theo thời gian

Phần này nằm ở Tầng 2, trong BFF. Thiết kế và các quyết định D1 đến D19: [docs/design/2026-11-10-luat-theo-thoi-gian-design.md](design/2026-11-10-luat-theo-thoi-gian-design.md). Tầng 1 không đổi.

**Migration** `010_law_validity.sql`: `api.laws.effective_to date`, ngày cuối còn hiệu lực, null là chưa có ngày hết.

**Các mô-đun.**

| Mô-đun | Việc |
|---|---|
| `asOf.js` (và `web/lib/asOf.js`, kiểm tương đương bằng test) | `parseAsOf(value, now)`: ngày hợp lệ trong [2020-01-01, 2040-12-31], trống thì `todayVN`, sai thì 400 |
| `quoteCheck.js` | Máy kiểm nguyên văn: `checkQuotes` giữ các đích có đoạn trích nguyên văn trong điều luật, `quoteIn(quote, text, {minChars})` trả `{ok, span}` (đoạn dưới 20 ký tự không tính) |
| `lawMapping.js` | `mapArticle`: AI ghép một điều cũ sang điều của luật mới; mọi đoạn trích đi qua `checkQuotes` |
| `lawImpact.js` | Bảng tác động: thủ tục trích điều của luật cũ (sẽ viết lại) |

## Xưởng ba cột

Trang `/thiet-ke` (vai `designer` làm mọi việc; vai `designer-bo` chỉ xem và chạy thử, xem mục "Vai Bộ và Sở" dưới đây) chia chỗ làm việc thành ba vùng và một chân trang; thiết kế đầy đủ: [docs/design/2026-11-09-xuong-ba-cot-design.md](design/2026-11-09-xuong-ba-cot-design.md), quy tắc trình bày ở mục "Service workshop" của `DESIGN.md`. Toàn bộ trạng thái bản nháp vẫn ở cấp trang (`page.js`); các cột chỉ là thành phần trình bày (`Workshop.js`, `FlowList.js`, `FormParts.js`, `Preview.js`, `WorkshopFooter.js`, `PublishResult.js`, `WardMap.js`) và hàm thuần có test trong `app/web/lib/`: `workshop.js`, `workshopFlow.js`, `wardMap.js` (bố cục và chữ của bản đồ phường), `phonePreview.js` (chữ và dòng thời gian của khung xem trước), `serviceRow.js` (dòng chữ của thẻ thủ tục, dùng chung với trang `/thu-tuc`), `roles.js` (`workshopAccess` và các câu của vai Bộ). Thành phần chỉ vẽ kết quả của các hàm đó: kho chưa có test dựng JSX, nên logic nằm ở hàm thuần.

- **Nguyên liệu:** ô Mã thủ tục với nút «Tra mã», hai nút «Đọc từ tài liệu» (quy trình, tờ khai), danh sách giấy tờ phải nộp.
- **Thủ tục:** thông tin chung, nơi nộp, thông tin người dân khai, luồng xử lý (chip bước, hàng nhánh, hai dòng ngân sách giờ), căn cứ pháp lý.
- **Người dân sẽ thấy:** khung điện thoại tĩnh (`inert`) với hai màn chọn bằng hai nút nằm ngoài phần `inert`: «Danh sách» (thẻ thủ tục bằng `serviceLine` và `documentsLine` của `serviceRow.js`, cùng chữ với `/thu-tuc`) và «Nộp hồ sơ» (tờ khai thật, `Fields`, giấy tờ và dòng thời gian bằng `StepPath` thật). Dựng chỉ từ bản nháp đang sửa, không gọi mạng; danh sách phường lấy từ `/public/areas` mà trang đã đọc. `phonePreview.js` có `draftSummary` (bản sao web của `serviceSummary` ở `server/catalog.js`, hai bên giữ bằng bảng ca chung `SUMMARY_CASES`), `zeroFeeWarning` (lệ phí 0 chưa có mô tả) và `previewProgress` (dựng `progress` cho `StepPath` từ `flowSim.start`; giờ dự kiến ghi trong tên bước vì `StepPath` không có chỗ cho giờ). Khung vẫn không nhận thao tác.
- **Chân trang:** Quay lại danh sách, dòng rào chắn (vùng đọc của chân trang), Lưu nháp, Chạy thử, Xuất bản cho N phường. Ở 390px ba nút không vừa một hàng nên chân trang cao khoảng 170px; chiều cao thật được đo và đặt vào `--foot-h`.
- Từ 1024px là ba cột; dưới 1024px là ba tab, thêm tab «Chạy thử» khi đang chạy thử. Khi khung đọc tài liệu hay vùng chạy thử mở, nó trải hết chiều rộng và ba cột chỉ bị ẩn, không gỡ khỏi trang; hai vùng này không mở cùng lúc.

**Nhập theo mã.** `GET /api/designer/lookup/:code` (vai `designer` hoặc `designer-bo`, 30 lần mỗi phút mỗi người) trả giá trị của một mã để trang điền một bản nháp mới, theo thứ tự nguồn:

1. Ảnh chụp đi kèm `app/data/snapshots/services/<mã>.jsonld` (`snapshots.js`, đọc một lần lúc khởi động): `source: 'snapshot'`, `locked: false`, `reviewed: false`; không cần chữ ký. Có bốn thủ tục: ba thủ tục mẫu (1.000894, 1.004873, 2.000815) và 2.000635, thủ tục chỉ có ảnh chụp. Instance nạp thủ tục mẫu (`SEED_SERVICES=true`, mặc định) đã có hàng cho ba mã mẫu, nên ở đó câu trả lời là `existing: true` và trang mở hàng.
2. Không có ảnh chụp: 404 với câu mời nhập tay. Nếu mã đã có hàng trong `api.services` thì trả 200 với `existing: true`, `current` và `status` để trang mở hàng đó; khi không có ảnh chụp thì `source` là `row`.

Mỗi căn cứ được đối chiếu với kho điều luật (`citationStatus` trong `layers.js`): `ok`, `missing` hoặc `replaced` (kèm `replacedBy`). Giá trị được chép y nguyên (`fillFromLookup`). Đường dẫn `/thiet-ke?ma=<mã>` mở hàng của mã đó, hoặc tra mã đúng một lần cho bản nháp mới.

**Trần của nhánh xác minh.** `flowErrors(flow, processingTime, xacMinh, verificationTime)` trong `layers.js`: khi `x:verificationTime` có mặt, giờ đường chính cộng giờ nhánh không vượt `hours(x:verificationTime)`; lỗi là «Nhánh xác minh X giờ, tối đa Y giờ» với Y là trần trừ giờ đường chính; khi riêng đường chính đã vượt trần thì không còn giờ nào cho nhánh, và lỗi gọi tên đường chính: «Đường chính đã dùng X giờ, vượt thời hạn khi xác minh Z giờ». `flowRules` thêm luật `branch-hours` (chỉ khi có trần) và `POST /api/designer/flow-check` trả thêm `branchHours`, `branchLimitHours`, nên giao diện không chép luật. Xuất bản, cài và nâng cấp gói và áp dụng của khung đọc (422) từ chối luồng vượt trần; `PUT` bản nháp thì không bao giờ từ chối, nên cột giữa hiện đỏ và chân trang báo «Rào chắn chưa qua» thay cho một lỗi lưu. Khoá không có thì nhánh không tính như trước.

**Kết quả xuất bản.** `POST /api/designer/services/:code/publish` trả `{ code, processKey }`. Trang hiện bảng kết quả (`PublishResult.js`) chỉ khi có đủ hai giá trị đó; số phường lấy từ `/public/areas` của instance.

**Bản đồ phường.** `GET /public/areas` trả `{ code, name, lat, lon }` cho mỗi phường (`lat`, `lon` là số, hoặc `null` khi cột rỗng; hình dạng cũ `code`, `name` giữ nguyên nên các trang khác dùng tuyến này không đổi). `WardMap.js` vẽ một SVG chấm thuần, không thêm thư viện, từ `wardDots` (`wardMap.js`): chiếu equirectangular `x = lon · cos(vĩ độ giữa)`, `y = −lat`, khung vừa các chấm; phường có láng giềng gần nhất cách hơn 0,5° (Côn Đảo, cách 1,72°) vẽ trong một ô phụ ghi tên và không tính vào khung chính; mỗi chấm có độ trễ `delayMs` tăng từ tâm ra ngoài để sáng lần lượt một lần trong tối đa 1,2 giây (giảm chuyển động thì hiện ngay trạng thái cuối). SVG là `aria-hidden`; bản thay thế đọc được là dòng đếm, câu «áp cho mọi phường của instance» và bảng tên trong `<details>` (`wardMapLines`). Bản đồ nằm trong `PublishResult` sau khi xuất bản (`phase="da-nhan"`) và, trước đó, hiện tĩnh từ nút «Xem bản đồ phường» của hộp xác nhận xuất bản (`phase="sap-nhan"`), nên xem được cả khi xuất bản không thành công. Nó vẽ **mọi phường của instance**, vì xuất bản áp cho cả instance; chỉ có tâm phường, không có ranh giới. Quyết định thiết kế: [docs/design/2026-11-10-xuong-ban-do-design.md](design/2026-11-10-xuong-ban-do-design.md).

**Vai Bộ và Sở.** Realm có hai vai quản trị: `designer` (Sở, ghi được) và `designer-bo` (Bộ, chỉ xem và chạy thử). `app/server/designer.js` export `designerOnly` (chỉ Sở qua; Bộ nhận 403 «Vai Bộ chỉ xem và chạy thử; lưu, xuất bản, cài gói và sửa nguồn là việc của Sở»; người khác nhận câu cũ «Chỉ người thiết kế thủ tục được dùng chức năng này») và `designerAny` (Sở hoặc Bộ qua). Người giữ cả hai vai được tính là Sở. Mười ba tuyến đọc và thử dùng `designerAny`: `GET /api/designer/services`, `/articles`, `/lookup/:code`, `GET …/services/:code/readings`, `POST /api/designer/flow-check`, `POST /api/designer/certificate-preview`, và `GET /api/packages`, `/signer`, `/installed`, `/updates`, `/preview`, `/compare`, `GET /api/sources`. Mọi tuyến ghi còn lại của `/api/designer`, `/api/packages`, `/api/sources`, `/api/publishers` (lưu, xuất bản, đọc tài liệu, áp dụng, cài, tải lên, lấy về, nâng cấp, quay lại, huỷ hẹn, gỡ, thêm và làm mới nguồn, tin cậy nhà phát hành) dùng `designerOnly`; `POST …/readings` và `POST /api/sources/preview` cũng chỉ Sở vì một tuyến ghi sổ và tốn lượt gọi mô hình, một tuyến gọi ra mạng ngoài. `GET /api/packages/preview` và `/compare` có thể tải gói từ địa chỉ trong danh mục, nên giới hạn 30 lần mỗi phút mỗi người. `server/routes/roles.test.js` gom mọi tuyến bằng hook `onRoute` và kiểm hai điều: mọi tuyến dưới bốn tiền tố trên dùng đúng một trong hai cổng, và tập tuyến `designerAny` bằng đúng danh sách đọc đã viết, nên một tuyến mới không thể mở cho Bộ mà không ai hay. Giao diện (`web/lib/roles.js`, `workshopAccess` trả `'so'`, `'bo'` hoặc `null`) không vẽ nút ghi cho Bộ và đặt một dải chữ đầu trang ở Xưởng và Kho; máy chủ vẫn là nơi quyết định. Bộ **không xuất bản lớp quốc gia**: lớp đó vẫn đi qua Nguồn quốc gia, vì instance không giữ khoá ký quốc gia. Máy đã cài trước khi có vai Bộ nhận vai và tài khoản `quantri.bo` bằng `scripts/upgrade-roles.sh` (chạy tay một lần, `deploy-prod.sh` không gọi); thiết kế: mục 5 của [bản thiết kế Đợt 4](design/2026-11-10-xuong-ban-do-design.md).

**Trình sửa luồng.** `FlowList.js` vẽ mỗi bước của `x:flow` thành một hàng sửa được (tên, vai, số giờ, ↑ ↓, Xóa; kéo thả bằng SortableJS), còn mọi phép sửa là hàm thuần trong `app/web/lib/flowOps.js` có test: `addStep`, `removeStep`, `moveStep`, `setStepName`, `setStepRole`, `withFlow`, `undoFor`. Điểm cần nhớ:

- Mã bước sinh **một lần** từ tên lúc thêm (`stepCode`: bỏ dấu, chữ thường, nối gạch, không trùng, không dùng mã dành riêng hay tiền tố `svc-`; tên mặc định «Bước mới» cho `buoc-moi`, `buoc-moi-2`…) và **không đổi khi đổi tên**: mã là danh tính của bước đối với nhánh xác minh và đối với hồ sơ đang chạy. `stepCode` và `stepNameProblem` lặp lại luật của máy chủ (`STEP_CODE`, `readerChecks.js`, `flowErrors`) vì `web/` không được nhập `server/`; hai bên dùng chung bảng ca thử (`STEP_CODE_CASES`, `STEP_NAME_CASES`) trong hai tệp test, sửa một bên phải sửa cả bên kia.
- Bước mới chèn trước bước Lãnh đạo cuối cùng, để luồng vẫn kết thúc bằng bước ký. Luồng không quá 12 bước (`MAX_STEPS`) và không xóa được bước duy nhất.
- Nhánh xác minh gắn vào một bước mà phép sửa làm nó không còn là bước Công chức trước bước ký thì `withFlow` đặt nhánh **về mặc định** (bỏ khoá `buoc`, giữ giờ) và dòng trạng thái nói rõ lý do. Nhánh vốn đã sai từ trước thì để nguyên, vì cột Thủ tục đã cảnh báo.
- Luật của máy chủ không đổi: `flowErrors` vẫn là cổng duy nhất, trình sửa chỉ hiện lỗi `Bước N: …` ngay dưới hàng N (`errorsByStep`). Lưu nháp vẫn không bị từ chối vì luồng.
- Hoàn tác giữ một bước (luồng và nhánh trước phép sửa); `undoFor` chỉ trả nó khi bản nháp còn đúng như phép sửa để lại, nên một sửa đổi sau đó không bị xóa nhầm. Bản nháp chưa lưu lần nào chưa có `x:flow` (luồng mặc định chỉ sinh khi lưu), nên trình sửa và Chạy thử cần một lần **Lưu nháp** trước.

**Giấy tổng quát và giấy mẫu.** `certificateFor(code, name)` trong `app/server/issuing.js` chọn lời văn của giấy: thủ tục có mục trong `CERTIFICATES` (hiện chỉ 1.004873) dùng lời văn riêng, mọi thủ tục khác dùng `genericCertificate` («GIẤY KẾT QUẢ GIẢI QUYẾT THỦ TỤC HÀNH CHÍNH»; chỉ khẳng định Ủy ban nhân dân phường đã giải quyết thủ tục tên và mã đó cho người được cấp, theo quyết định của người có thẩm quyền). Nhờ vậy bước `issue` không còn kẹt ở thủ tục bật cấp giấy mà thiếu lời văn. `POST /api/designer/certificate-preview` (vai `designer` hoặc `designer-bo`, 20 lần mỗi phút mỗi người, thân tối đa 4 KB) nhận `name`, `identifier` và `x:certificateValidityMonths`, kiểm theo luật của `validateService` rồi gọi `previewCertificate`: cùng bộ dựng PDF và cùng `certificateFor` với giấy thật, người được cấp (Nguyễn Văn A, 01/01/1990) và phường («Phường mẫu») là giá trị mẫu, ghi rõ «BẢN XEM TRƯỚC». Đường này không có trạng thái: không ghi sổ cấp giấy, không lưu tệp, không gọi OpenBao, không ký. Trang gọi nó từ `CertificateSample.js` (nút «Xem giấy mẫu» ở mục Thông tin người dân khai, ở cột Xem trước và ở bước cấp giấy của Chạy thử), mở PDF bằng một URL `blob:` được thu hồi khi dựng bản kế tiếp hoặc khi rời trang.

**Chạy thử.** `app/web/lib/flowSim.js` đi một hồ sơ mẫu qua luồng của bản nháp, hoàn toàn trong trình duyệt (`TryRun.js`): không tạo hồ sơ, không gọi Flowable, không ký, không ghi sổ. Nó dùng chính các hàm thuần quyết định luồng thật: `flowShape`, `decisionsOf` và `decisionTargets` của `app/server/flow.js` được chép sang `flowSim.js` (không nhập được qua ranh giới), và **bảng `SIM_CASES` có ở cả hai tệp test** (`flow.test.js`, `flowSim.test.js`) buộc hai bản đi cùng đường qua cùng các luồng; sửa một bên phải sửa cả hai. `decisionTargets(shape, issues)` là nơi duy nhất nói quyết định nào dẫn tới bước nào; `toBpmn` dùng nó để nối các bước nên chạy thử không thể đi khác BPMN sinh ra (BPMN của các thủ tục mẫu được kiểm là giống từng byte trước và sau khi tách hàm). Chạy thử thêm hai nước mà chỉ nó có: người dân bổ sung (`bo-sung`) và người cấp giấy trả lời (`tiep-tuc`). Giờ đã dùng là số người chạy thử nhập (bội của 0,5), cộng dồn so với thời hạn luật (`check.limitHours` của `flow-check`) và so với tổng giờ các bước khai; đồng hồ là con số trừu tượng, không có lịch làm việc. Một lần chạy khởi động lại khi `runKey` (luồng, nhánh, cờ cấp giấy) đổi. Kết cục chỉ là «thành công» khi hồ sơ được duyệt và dòng rào chắn của chân trang đã xanh; còn lại nó ghi «chỉ để xem, luồng chưa xuất bản được». `start` từ chối bốn loại luồng không đi được (chưa có luồng, bước hỏng, hai bước cùng mã, thiếu bước Lãnh đạo).

## Đọc tài liệu

Trình thiết kế cho cán bộ tải lên một văn bản thủ tục (PDF hoặc Word) để AI đề xuất các bước của luồng xử lý, các trường của tờ khai và nhánh xác minh. Quyết định công nghệ và số đo: [ADR 0018](adr/0018-doc-tai-lieu.md); thiết kế đầy đủ: [docs/design/2026-11-09-ai-doc-pdf-design.md](design/2026-11-09-ai-doc-pdf-design.md).

```text
Trình duyệt                         BFF (Fastify)                          Ollama
 thả tệp  ──POST raw body────────▶ docText.js  (worker thread, 10 giây)
                                    pdfjs-dist / mammoth ──▶ dòng chữ + trang
 ◀── NDJSON: text ──────────────── (gửi ngay, trước khi AI trả lời)
                                    docReader.js ── prompt A hoặc C ───────▶ /api/chat (stream, format=schema)
 ◀── NDJSON: item … item ───────── readerChecks.js ◀── từng mục hoàn chỉnh ──┘
 ◀── NDJSON: done ──────────────── lưu api.service_readings
 xác nhận / sửa / bỏ
 ──POST /apply──────────────────▶ kiểm lại bằng flowErrors / fieldErrors, trả kết quả, ghi vết
 ◀── luồng / trường đã dựng ───────── (trang gộp vào bản nháp rồi lưu bằng PUT)
```

- **Rút chữ** (`docText.js`, `docTextWorker.js`): `pdfjs-dist` (PDF) và `mammoth` (Word, bỏ ảnh) chạy trong một `worker_threads` có hạn giờ (`EXTRACT_TIMEOUT_SECONDS`, 10 giây), tối đa `MAX_DOC_PAGES` trang và trần bộ nhớ `READER_MAX_MEMORY_MB` do tiến trình chính theo dõi. Tệp không có lớp chữ, có mật khẩu, quá trang, quá giờ hoặc hỏng bị từ chối với thông báo tiếng Việt kèm cách xử lý (`readErrors.js`). Chữ rút được quá `READER_MAX_CHARS` thì báo `too-long`, không cắt thầm lặng.
- **Gọi AI** (`readerLlm.js`, `docReader.js`): API gốc của Ollama (`/api/chat`, `OLLAMA_URL` hoặc `LLM_URL` bỏ `/v1`) vì cần `format` là JSON schema, `num_ctx` theo từng lần gọi (`READER_CONTEXT`, 8192) và dòng chảy từng đoạn. Một bộ phân tích tăng dần phát từng mục ngay khi đóng, nên thẻ đầu tiên hiện sau khoảng 1 giây. `think: false`, `temperature: 0.2`. Hàng đợi riêng (`READER_CONCURRENCY`, 1), tách khỏi hàng LLM của trợ lý, nhưng hai bên dùng chung một Ollama nên khi trợ lý đang trả lời thì lần đọc chờ sau nó.
- **Kiểm từng mục** (`readerChecks.js`, hàm thuần): đoạn trích có thật trong văn bản không (nguyên văn, ghép từ nhiều dòng, không thấy), số giờ và vai khớp với văn bản không, tên hoặc nhãn có biểu thức không, nhãn tờ khai có trùng nhau không. Kết quả là các cờ đi kèm mục; mục sai không bao giờ được áp dụng im lặng.
- **Đường dẫn** (`routes/readings.js`; `POST` chỉ vai `designer`, `GET …/readings` cả `designer-bo`): `POST /api/designer/services/:code/readings?kind=flow|form` nhận thân tệp thô (`application/pdf` hoặc `.docx`, tối đa 10 MiB) và trả NDJSON gồm `text`, các `item`, rồi `done` hoặc `error`; lỗi trước byte đầu tiên trả mã HTTP thường (401, 403, 400, 409 khi người này đang đọc một tài liệu khác, 413), từ đó trở đi là sự kiện `error`. `POST …/readings/:id/apply` dựng lại luồng hoặc trường từ lần đọc đã lưu và các chỗ cán bộ sửa, chạy `flowErrors` (`layers.js`) hoặc `fieldErrors` (`designer.js`), từ chối tên có biểu thức, rồi trả kết quả và ghi vết ai xác nhận lúc nào; **bản nháp do trang ghi** bằng `PUT` như mọi thao tác khác, máy chủ không tự ghi. `POST /api/designer/flow-check` trả danh sách luật tức thời để giao diện không phải chép luật. `GET …/readings` liệt kê các lần đọc.
- **Lưu vết**: `api.service_readings` (`app/sql/008_service_readings.sql`) giữ tên và băm SHA-256 của tệp, các dòng chữ đã rút, các mục AI đề xuất và những gì cán bộ đã áp dụng. Bản thân tệp không được lưu.
- **Giao diện** (`app/web/app/(main)/thiet-ke/DocReader.js`, `ReaderCards.js`, `SourceText.js`): ba pha (thả tệp, đang đọc, đối chiếu), chữ gốc bên trái và thẻ bên phải; quy tắc trình bày ở mục "Source comparison" của `DESIGN.md`.

Chữ trong tài liệu là dữ liệu không đáng tin: prompt bảo mô hình không làm theo yêu cầu nằm trong văn bản, tên và nhãn được kiểm biểu thức trước khi vào BPMN, và mọi giá trị đi vào bản nháp đều qua luật của máy chủ, không lấy thẳng từ yêu cầu.

## Địa chỉ công khai

URL trong mã QR và gốc URI dữ liệu liên kết lấy từ `PUBLIC_URL` (mặc định `http://localhost:8000`). QR được ghi lúc cấp giấy: đổi `PUBLIC_URL` không đổi QR của các giấy đã cấp. Đưa lên Internet (HTTPS, tên miền, Keycloak production) chưa nằm trong phạm vi hiện tại.

## Quyết định công nghệ

| ADR | Chủ đề |
|---|---|
| [0001](adr/0001-keycloak.md) | Keycloak cho định danh và SSO |
| [0002](adr/0002-apisix.md) | APISIX làm cổng API |
| [0003](adr/0003-postgrest.md) | PostgreSQL + PostgREST cho dữ liệu có cấu trúc |
| [0004](adr/0004-seaweedfs.md) | SeaweedFS cho dữ liệu phi cấu trúc |
| [0005](adr/0005-flowable.md) | Flowable cho động cơ quy trình |
| [0006](adr/0006-ollama-qwen3.md) | Ollama + Qwen3-4B cho trợ lý AI |
| [0007](adr/0007-so-ghi-postgresql.md) | Sổ ghi trong PostgreSQL thay vì ImmuDB |
| [0008](adr/0008-json-ld.md) | Dữ liệu liên kết JSON-LD với schema.org và Dublin Core |
| [0009](adr/0009-rag-trich-dan.md) | RAG bắt buộc trích dẫn, embedding bge-m3 trong pgvector |
| [0010](adr/0010-thiet-ke-thu-tuc.md) | Trình thiết kế thủ tục sinh luồng Flowable từ một mẫu BPMN |
| [0011](adr/0011-arm64-va-mo-hinh.md) | Chạy trên ARM64 (GX10), chọn mô hình, số lượt gọi LLM đồng thời |
| [0012](adr/0012-nextjs.md) | Next.js xuất tĩnh cho giao diện, BFF giữ Fastify |
| [0013](adr/0013-goi-thu-tuc-mo.md) | Gói thủ tục mở `.tar.gz` ký số (nay kèm chuỗi chứng thư, M03), nguồn liên thông kiểu apt, một đường cài |
| [0014](adr/0014-openbao.md) | OpenBao giữ khoá ký, CA mô phỏng và bí mật; tự mở khoá, tự cấu hình |
| [0015](adr/0015-ky-pades.md) | Giấy kết quả ký PAdES hai chữ ký |
| [0016](adr/0016-giong-noi-tai-cho.md) | Nhận và đọc giọng nói tiếng Việt chạy tại chỗ: Gipformer, VieNeu-TTS |
| [0017](adr/0017-nhan-vat-3d.md) | Nhân vật 3D dựng bằng code với three.js |
| [0018](adr/0018-doc-tai-lieu.md) | Đọc tài liệu thủ tục (PDF, Word) bằng pdfjs-dist, mammoth và API gốc của Ollama |
| [0019](adr/0019-yeu-cau-phat-hanh-co-chu-ky.md) | Yêu cầu phát hành có chữ ký của instance tới Nguồn quốc gia |
| [0020](adr/0020-giao-dien-moi.md) | Giao diện mới bằng CSS thuần theo lớp, Radix và Phosphor; bỏ Fraunces |
| [0021](adr/0021-mcp-cam-rut.md) | Cổng MCP cắm-rút bằng FastMCP Python: máy chủ tài nguyên OAuth, quyền theo tài khoản, thu hồi trong vài giây |
| [0022](adr/0022-nhan-vat-rocketbox.md) | Nhân vật 3D là mô hình Rocketbox (MIT) |

ADR 0001, 0003, 0005 và 0006 viết cho ứng dụng "giấy xác nhận sinh viên" trước đây; quyết định công nghệ vẫn giữ, ví dụ trong đó là của bài toán cũ.
