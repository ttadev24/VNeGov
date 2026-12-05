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
# Kiến trúc

Hệ thống chia thành ba lớp. Mọi nghiệp vụ nằm ở Tầng 2 (`app/`); Tầng 1 giữ tổng quát và không biết "phường", "thủ tục" hay "giấy xác nhận tình trạng hôn nhân" là gì. Ở Tầng 2 có **ba mặt** cho ba nhóm người dùng, cùng một BFF:

| Mặt | Ai | Đăng nhập | Việc chính |
|---|---|---|---|
| Người dân | Người dân và cán bộ xã | Không | Hỏi đáp trả lời bằng khối, đọc giấy tờ, phiếu chuẩn bị, hỏi cán bộ và theo dõi bằng mã, danh mục thủ tục, dữ liệu liên kết |
| Sở | Chuyên viên Sở (`chuyen-vien-so`), Lãnh đạo Sở (`lanh-dao-so`) | Có (Keycloak) | Hàng việc, soạn và duyệt câu trả lời, kho tri thức, Xưởng thủ tục và quy tắc, điều hành, truy cập AI |
| Đơn vị ngoài | Trợ lý AI của cán bộ hoặc đơn vị (Claude, ChatGPT) | Có (OAuth, vai `mcp-khach`, thêm `mcp-sua-thu-tuc` ở mức sửa) | Chín công cụ MCP đọc, hai công cụ lưu bản nháp thủ tục (tuỳ chọn) |

VNeGov đứng **trước** Cổng Dịch vụ công và không nhận hồ sơ: phiếu chuẩn bị là thứ người dân mang sang Cổng hoặc tới quầy ([ADR 0025](adr/0025-luong-moi.md)).

```mermaid
flowchart TB
  subgraph Client["Lớp người dùng"]
    ND["Người dân (trình duyệt, điện thoại)"]
    SO["Sở: Chuyên viên, Lãnh đạo"]
    AI["AI của đơn vị ngoài (Claude, ChatGPT)"]
  end
  subgraph T2["Tầng 2: trợ lý chuẩn bị hồ sơ (app/)"]
    WEB["Web Next.js (trang tĩnh) + keycloak-js"]
    BFF["BFF Fastify :8000<br/>/public/*, /api/*, /id/*"]
    LLM["Ollama: qwen3:4b-instruct, bge-m3"]
    ASR["asr: Gipformer + sherpa-onnx (CPU)"]
    TTS["tts: VieNeu-TTS v3 Turbo + onnxruntime (CPU)"]
    OCR["ocr: Tesseract + dữ liệu tiếng Việt (CPU)"]
    DATA["app/data: địa giới, điều luật, thủ tục, quy tắc,<br/>loại giấy, mẫu tờ khai"]
    SQL["app/sql: areas, laws, services, chunks (pgvector),<br/>questions, drafts, knowledge_items, approval_events,<br/>service_rules, service_versions, checklists, usage_events,<br/>workflow_sources, service_workflows"]
    PROC["app/processes: vong-tra-loi, duyet-ban-thao"]
    MCP["mcp: FastMCP :3100, mười một công cụ, hai mức quyền<br/>(tuỳ chọn, compose.mcp.yml)"]
  end
  subgraph T1["Tầng 1: nền tảng lõi (headless)"]
    KC["Keycloak: định danh, SSO"]
    GW["APISIX :9080: cổng API, kiểm tra token"]
    PG[("PostgreSQL 17 + pgvector + PostgREST<br/>schema api, row-level security")]
    FL["Flowable REST: động cơ BPMN"]
    S3[("SeaweedFS: S3")]
    OB[("OpenBao: kv/app")]
  end
  ND --> WEB
  SO --> WEB
  WEB --> BFF
  WEB -->|"đăng nhập (Sở)"| KC
  BFF -->|"/data (token người dùng hoặc vnegov-bff)"| GW
  BFF -->|"/workflow (token vnegov-bff)"| GW
  BFF --> S3
  BFF -->|"bí mật ứng dụng"| OB
  BFF --> LLM
  BFF --> ASR
  BFF --> TTS
  BFF --> OCR
  GW --> PG
  GW --> FL
  KC -. "JWKS" .-> GW
  KC -. "JWKS" .-> PG
  DATA -->|"nạp lúc khởi động"| BFF
  PROC -->|"triển khai lúc khởi động"| FL
  SQL --> PG
  AI -->|"/mcp + Bearer (OAuth, PKCE)"| GW
  AI -->|"đăng nhập"| KC
  GW -->|"/mcp, /.well-known/…"| MCP
  MCP -->|"introspection (token vnegov-mcp)"| KC
  MCP -->|"/public/*, /id/*, /internal/mcp/* (token vnegov-mcp)"| BFF
```

## Flowable, SeaweedFS và OpenBao làm gì

Khi nộp hồ sơ và gói thủ tục bị bỏ, ba dịch vụ Tầng 1 nhận việc mới ([ADR 0025](adr/0025-luong-moi.md)):

| Dịch vụ | Việc | Dữ liệu |
|---|---|---|
| Flowable | Hai quy trình cố định, triển khai lúc khởi động (thử lại mỗi 30 giây tới khi Flowable lên): `vong-tra-loi` (Phân loại, Làm rõ với người dân, Người dân trả lời kèm hai đồng hồ nhắc và hết hạn chờ, Soạn, Lãnh đạo duyệt) và `duyet-ban-thao` (Lãnh đạo duyệt, Chuyên viên sửa). Giữ trạng thái và việc của từng người; BFF khởi động và hoàn thành việc qua REST ([ADR 0027](adr/0027-vong-tra-loi-flowable.md), [ADR 0033](adr/0033-chang-lam-ro-trong-flowable.md)) | Việc của Sở. Thêm quy trình `thu-<mã>` sinh lúc Chạy thử của Xưởng ([ADR 0038](adr/0038-chay-thu-tren-flowable.md)). Người dân không bao giờ chạm Flowable |
| SeaweedFS (bucket `attachments`, khoá S3 riêng của ứng dụng) | Dữ liệu phi cấu trúc của Sở: tệp văn bản gốc trợ lý đọc ở việc "Đọc mẫu tờ khai" (`nguon/<sha256>.<pdf\|docx>`) và mẫu tờ khai trống của từng thủ tục (`mau/<mã>.pdf`, dựng lúc khởi động và mỗi lần thủ tục được duyệt) | **Không bao giờ** có ảnh hay giá trị đọc từ giấy tờ của người dân |
| OpenBao (`kv/app`) | Bí mật của ứng dụng: bí mật client BFF, khoá S3, bí mật client quản lý tài khoản MCP. Tự mở khoá bằng `OPENBAO_SEAL_KEY`, ứng dụng đăng nhập bằng AppRole ([ADR 0014](adr/0014-openbao.md)). Mã phiếu và mã theo dõi sinh bằng `crypto.randomBytes`, không cần khoá | Không còn PKI, transit, gốc tin cậy hay thu hồi |

## Luồng token

Danh tính cầm token: người dùng của Sở, dịch vụ nền tảng `vnegov-bff`, và khi MCP bật (`compose.mcp.yml`, [ADR 0021](adr/0021-mcp-cam-rut.md)) thêm dịch vụ `vnegov-mcp` và tài khoản MCP của đơn vị ngoài. Người dân không có token.

| Danh tính | Lấy token thế nào | Gọi được gì | Ai chặn |
|---|---|---|---|
| Người dùng của Sở (`chuyen-vien-so`, `lanh-dao-so`) | Đăng nhập Keycloak, client `vnegov-web` (PKCE). Token có claim `role = app_user` | Tuyến `/api/*` của BFF theo ba cổng ở `app/server/roles.js`: `staffAny` (một trong hai vai; mọi tuyến đọc), `cvOnly` (soạn, lưu, phân loại, hỏi thêm, gửi duyệt, gợi ý quy tắc, đọc từ tài liệu) và `ldOnly` (duyệt, trả về, đối soát sổ, quản trị MCP). Không gọi được `/workflow*` | BFF: 403 «Tài khoản không có quyền này» khi thiếu vai (test `routes/roles.test.js` kiểm bảng tuyến của Xưởng và của MCP với cổng của chúng); APISIX: `/workflow*` từ chối token có `azp` khác `vnegov-bff` (403) |
| `vnegov-bff` | Client credentials, client `vnegov-bff`. Token có claim `role = app_service` | `/workflow/*`, `/workflow-jobs/*`, và `/data/*` với vai trò `app_service` (nạp dữ liệu, embedding, ghi sổ, mọi bảng của luồng mới) | Chỉ BFF và các script `scripts/*.sh` giữ `BFF_CLIENT_SECRET` |
| `vnegov-mcp` (chỉ khi MCP bật) | Client credentials, client `vnegov-mcp` (chỉ service account, không vai nào, `fullScopeAllowed=false`) | Introspection token MCP ở Keycloak; `POST /internal/mcp/events` (ghi một dòng nhật ký), `POST /internal/mcp/ask` (trả lời như `/public/ask`, qua cổng LLM riêng của MCP) và các tuyến của công cụ cán bộ (`app/server/routes/mcpStaff.js`): `GET /internal/mcp/{dashboard,queue,approvals}`, `GET` và `PUT /internal/mcp/services/:code`, `POST /internal/mcp/services/:code/submit`. Hai tuyến ghi đọc lại mức của tài khoản ở Keycloak ở mỗi lệnh | BFF: `/internal/mcp/*` kiểm chữ ký bằng JWKS, issuer và `azp = vnegov-mcp` (401 nếu token sai, 403 nếu `azp` khác). Chỉ dịch vụ `mcp` giữ `MCP_CLIENT_SECRET` |
| Tài khoản MCP (vai `mcp-khach`; mức sửa thêm vai `mcp-sua-thu-tuc`; chỉ khi MCP bật) | Đăng nhập Keycloak qua client MCP của đơn vị: `mcp-claude` (mã uỷ quyền + PKCE S256, bí mật `MCP_CONNECTOR_SECRET`) hoặc client tự đăng ký (mặc định, `MCP_ALLOW_DCR=true`); scope `mcp` đặt `aud` = `MCP_PUBLIC_URL`. Vai đi theo nhóm `mcp-khach` (Chỉ đọc) và `mcp-sua-thu-tuc` (thêm quyền sửa thủ tục), do Lãnh đạo Sở cấp và đổi mức ở `/truy-cap-mcp` | Chỉ `/mcp`: chín công cụ đọc (dữ liệu công khai, số liệu điều hành, hàng việc, chờ duyệt, thủ tục đầy đủ; không có liên hệ của người dân) và, ở mức sửa, hai công cụ lưu bản nháp thủ tục đã có rồi gửi vào Chờ duyệt (không duyệt, không công bố). Token không mang claim `role` của PostgREST (client MCP không có mapper `postgrest-role`) | Dịch vụ `mcp`: kiểm JWT (JWKS, `iss`, `aud`, `exp`), rồi introspection (nhớ 5 giây) và vai `mcp-khach`, scope `mcp` trong kết quả introspection; thiếu vai 403, token hết hiệu lực 401; công cụ ghi từ chối khi thiếu vai `mcp-sua-thu-tuc`. Thu hồi = rời cả hai nhóm, xoá chấp thuận, đăng xuất |
| Không đăng nhập (người dân) | Không có token | `POST /public/ask` (10 câu/phút/IP), `POST /public/papers/read` (đọc giấy tờ), `POST /public/checklists` (20/phút), `GET` và `PATCH /public/checklists/:mã` (mỗi tuyến 30/phút), `POST /public/checklists/:mã/email` (3/phút, chỉ khi có SMTP), `POST /public/forms/:code/prefill` (10/phút) và `GET /public/forms/:code/blank`, `POST /public/questions/draft` (10 lần/phút/IP, `bodyLimit` 16 KB; tóm tắt các câu vừa hỏi thành câu hỏi gửi Sở), `POST /public/questions` (5/phút; câu kèm email khi có SMTP thêm 5/giờ), `GET /public/questions/:mã` (120/phút) và `POST …/reply` (10/phút, tối đa 30 tin của người dân cho một câu hỏi, trừ câu trả lời ở `cho-dan`), `PUT` và `DELETE /public/questions/:mã/email` (mỗi tuyến 5/giờ; `PUT` chỉ khi có SMTP), `GET /public/transcribe/live` (WebSocket, nhận giọng nói trực tiếp, 10 kết nối/phút/IP), `GET /public/voice`, `GET /public/services`, `/public/areas`, `/public/evidence`, `/public/status`, `/public/assistant` (nhà cung cấp và mô hình của trợ lý, [ADR 0030](adr/0030-claude-tuy-chon.md)), `/public/laws` (tên đọc được của từng luật cho chip căn cứ), `/id/*`, `/id/graph.jsonld`. BFF tự gọi Tầng 1 bằng token `vnegov-bff` | BFF: giới hạn tần suất theo IP, chỉ trả dữ liệu công khai; mã phiếu và mã theo dõi khó đoán |

PostgREST đăng nhập bằng role `authenticator` rồi chuyển sang role ghi trong claim `role` của token (`anon`, `app_user`, `app_service`). Claim này do mapper `postgrest-role` của từng client Keycloak đặt. Bảng của luồng mới (`api.questions`, `api.drafts`, `api.knowledge_items`, `api.approval_events`, `api.service_rules`, `api.checklists`, `api.usage_events`, `api.service_versions`) bị thu hết quyền của `app_user`: chỉ BFF (`app_service`) đọc và ghi, nên người dùng của Sở và người dân không chạm chúng trực tiếp mà đi qua các tuyến của BFF.

Flowable chỉ biết một tài khoản quản trị, nên BFF kiểm tra quyền trên từng việc: việc của bước nào chỉ cho người đúng vai (nhóm ứng viên `candidateGroups` là `chuyen-vien-so` hoặc `lanh-dao-so`).

Giới hạn tần suất của người dân tính theo IP: sau reverse proxy phải đặt `TRUST_PROXY`, nếu không mọi người dùng chung một ô đếm.

**MCP cắm-rút** ([ADR 0021](adr/0021-mcp-cam-rut.md), [ADR 0045](adr/0045-mcp-can-bo-hai-muc-quyen.md), [hướng dẫn](guides/mcp-ket-noi.md)). APISIX chỉ là cổng biên cho `/mcp`, `/.well-known/oauth-protected-resource/mcp`, `/.well-known/oauth-authorization-server/*` và `/.well-known/openid-configuration/*` (giới hạn theo địa chỉ, thân tối đa 64 KB, chuyển nguyên `Authorization` và `Host`); không dùng `openid-connect` cho tuyến này, dịch vụ `mcp` là nơi duy nhất quyết định token hợp lệ. `mcp` gọi các tuyến công khai của BFF không kèm token và không kèm `X-Forwarded-For`, còn `hoi_tro_ly` đi `POST /internal/mcp/ask` và sáu công cụ cán bộ đi `/internal/mcp/{dashboard,queue,approvals,services/:code,services/:code/submit}` bằng token `vnegov-mcp`. Công cụ ghi chỉ lưu bản nháp (`api.services.draft`, người lưu ở `draft_by`, migration `042`) và gọi lại đúng hàm lưu và gửi duyệt của Xưởng; không có đường nào duyệt hay công bố. BFF quản lý tài khoản MCP bằng client `vnegov-guest` (`/api/mcp/*`, chỉ Lãnh đạo Sở) và ghi nhật ký vào `api.mcp_events` (không có cột nội dung). Tắt MCP thì APISIX trả 503 cho `/mcp` (504 trong tối đa khoảng 12 giây ngay sau khi container dừng), mọi tuyến khác không đổi.

Khi reverse proxy đặt trước (ngoài kho mã) có một router bắt-hết đưa mọi đường của tên miền vào BFF, `/internal/mcp/*` cũng ra được Internet: chốt duy nhất của hai tuyến này là BFF kiểm `azp = vnegov-mcp`. `/mcp` cần một router riêng tới APISIX (đoạn mẫu trong hướng dẫn); không đường nào khác của APISIX được mở ra.

## Luồng 1: người dân chuẩn bị hồ sơ

```mermaid
sequenceDiagram
  autonumber
  actor ND as Người dân
  participant BFF
  participant DB as PostgreSQL (api)
  participant AI as Ollama
  participant OCR as ocr (Tesseract)
  ND->>BFF: POST /public/ask "Tôi ở phường Bến Nghé cũ, xin giấy xác nhận tình trạng hôn nhân để kết hôn"
  BFF->>DB: Tra địa giới (Bến Nghé cũ), truy xuất đoạn (pgvector), đi theo liên kết một bước
  BFF->>AI: Câu hỏi và đoạn truy xuất
  AI-->>BFF: answer, trích dẫn thủ tục 1.004873
  BFF->>BFF: Quy tắc của 1.004873 cần sự kiện tinh-trang-truoc mà chưa biết
  BFF-->>ND: clarify: "Trước đây bạn đã từng kết hôn chưa?" (câu hỏi và lựa chọn lấy từ quy tắc)
  ND->>BFF: POST /public/ask kèm serviceCode và facts {tinh-trang-truoc: ly-hon}
  BFF->>AI: Câu hỏi và đoạn truy xuất, AI chọn loại khối
  AI-->>BFF: answer(text, citations, blocks)
  BFF->>BFF: Đổ số liệu từ JSON-LD và quy tắc đã duyệt, kiểm trích dẫn và con số
  BFF-->>ND: Khối place, facts (lệ phí, thời hạn), docs, steps, basis, actions
  ND->>BFF: POST /public/papers/read (ảnh quyết định ly hôn)
  BFF->>OCR: ảnh hoặc PDF (trong bộ nhớ)
  OCR-->>BFF: các dòng chữ kèm khung [x, y, w, h]
  BFF->>AI: dòng đã đánh số + loại giấy của quy tắc
  AI-->>BFF: loại giấy, số thứ tự dòng và giá trị từng trường
  BFF->>BFF: Giữ trường nào có giá trị nằm thật trong dòng đó
  BFF-->>ND: loại giấy, trường, khung khoanh vùng (không lưu gì)
  ND->>ND: Xác nhận hoặc sửa từng ô (giá trị ở sessionStorage của phiên)
  ND->>BFF: POST /public/checklists {thủ tục, phường, facts, confirmed: [{docType, source: "anh-1"}]}
  BFF->>DB: Lưu phiếu: thủ tục, phường, sự kiện, giấy đã xác nhận (loại và nhãn nguồn), dấu tích tay, cảnh báo không có giá trị
  BFF-->>ND: Phiếu PCB-XXXX-XX + QR, mỗi dòng đã có / chưa có / có thể cần, việc tiếp theo, ngày hết hạn
  ND->>BFF: POST /public/forms/1.004873/prefill (giá trị đã xác nhận)
  BFF-->>ND: PDF tờ khai điền sẵn (không lưu)
```

Ảnh và giá trị đọc từ ảnh không đi vào cơ sở dữ liệu, SeaweedFS, nhật ký hay chỉ mục RAG ở bước nào; phiếu chỉ giữ nhãn nguồn («ảnh 1»). Mọi thay đổi sau đó của phiếu (thêm giấy, tích tay, tải tờ khai) là `PATCH` cùng mã, không lập phiếu khác. Chi tiết từng bước ở các mục dưới.

## Luồng 2: từ câu không có căn cứ tới tri thức

```mermaid
sequenceDiagram
  autonumber
  actor ND as Người dân
  participant BFF
  participant FL as Flowable
  participant DB as PostgreSQL (api)
  actor CV as Chuyên viên Sở
  actor LD as Lãnh đạo Sở
  ND->>BFF: POST /public/ask (câu không có căn cứ)
  BFF-->>ND: no-basis: "Tôi chưa có căn cứ để trả lời câu này…"
  ND->>BFF: POST /public/questions (câu hỏi + ngữ cảnh)
  BFF->>DB: api.questions (moi, due_at = +ANSWER_DUE_DAYS ngày)
  BFF->>FL: Khởi động vong-tra-loi
  BFF-->>ND: Mã HD-XXXX-XXXX
  CV->>BFF: GET /api/questions, mở câu mới (gợi ý mục tri thức, câu gần giống)
  CV->>BFF: classify: clarify (hoặc draft, attach, merge)
  BFF->>FL: Hoàn thành Phân loại → việc Làm rõ (lam-ro)
  CV->>BFF: ask-citizen (gợi ý từ quy tắc, factId) → cho-dan
  BFF->>FL: Hoàn thành Làm rõ (outcome=ask, hai thời lượng) → Người dân trả lời, hai đồng hồ
  BFF-->>ND: Thư "Sở hỏi thêm" (khi có địa chỉ và SMTP)
  ND->>BFF: GET /public/questions/:mã mỗi 5 giây: "Sở đang chờ bạn trả lời"
  ND->>BFF: POST /public/questions/:mã/reply { choice }
  BFF->>DB: tin của người dân, lựa chọn thành context.facts, lam-ro, due_at lùi đúng thời gian chờ
  BFF->>FL: Hoàn thành Người dân trả lời → Làm rõ
  CV->>BFF: clear ("Đã rõ, soạn trả lời")
  BFF->>FL: Hoàn thành Làm rõ (outcome=clear) → Soạn
  CV->>BFF: draft-ai (dùng dữ kiện và tin của người dân), PUT draft (ba phép kiểm), submit
  BFF->>FL: Hoàn thành Soạn (next=submit) → việc Lãnh đạo duyệt
  LD->>BFF: GET /api/approvals (kèm cuộc trao đổi và dữ kiện), POST /api/questions/:id/approve (khác người soạn)
  BFF->>DB: api.approve_answer: lưu câu trả lời, tạo KT-NNNN, ghi dòng sổ (một giao dịch)
  BFF->>FL: Hoàn thành việc duyệt (quy trình kết thúc)
  BFF-->>BFF: Cập nhật chỉ mục RAG (chạy nền)
  ND->>BFF: GET /public/questions/:mã
  BFF-->>ND: da-tra-loi, câu trả lời mang dấu "đã được Lãnh đạo Sở duyệt"
  BFF-->>ND: Đối soát gửi thư "Đã có câu trả lời", rồi xoá địa chỉ
  ND->>BFF: POST /public/ask (cùng câu)
  BFF-->>ND: answer trích hoi-dap:KT-NNNN, "theo trả lời của Sở Tư pháp"
```

Trả về: Lãnh đạo bấm trả về kèm lý do thì câu quay lại Soạn. Làm rõ: chuyên viên vào chặng này từ Phân loại hoặc từ Soạn (nút «Cần làm rõ»), hỏi người dân bao nhiêu lượt cũng được, và người dân trả lời ngay trên trang theo dõi; người dân không trả lời trong hạn chờ thì câu về tay chuyên viên kèm dấu «Hết hạn chờ», và chỉ lúc đó chuyên viên mới đóng được câu hỏi (`da-dong`, kèm lý do người dân đọc được). Chi tiết ở mục [Vòng trả lời của Sở](#vòng-trả-lời-của-sở).

## Luồng một câu hỏi

Trang Hỏi đáp ở `/hoi-dap`; trang `/` là cổng tổng quan. Ô hỏi ở cổng mở `/hoi-dap?hoi=<câu>`, trang Hỏi đáp hỏi một lần rồi bỏ tham số khỏi địa chỉ. Máy chủ trả 302 cho `/?chu-lon=…` và `/?cao-tuoi=…` (tên cũ, có trong mã QR đã in) sang `/hoi-dap` cùng tham số để mở đúng chế độ chữ lớn.

**Trợ lý nhớ ngữ cảnh**: câu gõ mới trên `/hoi-dap` mang theo phường (`wardCode`) và hoàn cảnh (`facts`) của lượt trước, còn thủ tục trước chỉ đi kèm như gợi ý `prevServiceCode` (đưa thủ tục đó lên đầu căn cứ nếu truy xuất tìm lại được, không bắt đầu câu hỏi theo quy tắc). `history` gồm câu người dân gõ và câu trả lời của trợ lý; câu trả lời chỉ vào được nếu kèm `token` do máy chủ ký (`createSigner` của `speechToken.js` với khoá riêng, trả trong trường `turn`, 500 ký tự đầu), mã giả hoặc hết hạn bị bỏ, nên trình duyệt không đặt được lời vào miệng trợ lý. Mô hình nhận lịch sử như phần «Hội thoại trước (chỉ là ngữ cảnh)» trong cùng tin nhắn với câu hỏi, không phải các lượt chat riêng: gửi thành lượt riêng, qwen3:4b bắt chước các câu trả lời dạng chữ trước đó và không gọi công cụ `answer`. Câu nối tiếp chỉ trích điều luật giữ thủ tục của câu trả lời trước. Câu hỏi nối tiếp ngắn (tối đa 8 từ hoặc mở đầu bằng «nhưng, còn, vậy, thế, nếu») được truy xuất cùng câu hỏi liền trước, đã bỏ tên phường. Thân yêu cầu `POST /public/ask` tối đa 24 KB.

1. **Địa danh trước, LLM sau** (`app/server/areas.js`): nhận diện tên phường, xã, quận cũ hoặc mới trong câu hỏi bằng dữ liệu `api.areas` / `api.legacy_areas`. Phường cũ bị chia ⇒ trả danh sách phường mới (`isDefaultNewWard` được đánh dấu) để người dân chọn, không gọi LLM. Tên trùng ⇒ hỏi lại quận, huyện. Địa danh ngoài TP.HCM được nhận ra nhưng trả lời là chưa có dữ liệu.
2. **Hỏi lại từ quy tắc** (`assistant.js`, `rules.js`): khi quy tắc của thủ tục cần một sự kiện chưa biết, máy chủ hỏi bằng câu hỏi và các lựa chọn của quy tắc; AI không viết chúng. Nếu thủ tục đã biết từ lượt trước (trình duyệt gửi `serviceCode`), máy chủ hỏi ngay, không gọi AI. Nếu chưa, AI trả lời trước để xác định thủ tục (từ trích dẫn, không từ lời AI), rồi máy chủ thay câu trả lời bằng câu hỏi lại. Người dân chọn đáp án và trình duyệt gửi lại câu hỏi kèm `serviceCode` và `facts`.
3. **Truy xuất** (`rag.js`): embedding `bge-m3` của câu hỏi (đã bỏ tên địa danh) so với `api.chunks` (pgvector): mỗi khoản điều luật, mỗi thủ tục đang dùng (kèm quy tắc đã duyệt dạng chữ), mục tri thức đang dùng và đoạn mô tả địa giới là một đoạn; giữ tối đa một đoạn địa giới. Sau đó đi theo liên kết JSON-LD một bước và lọc theo hiệu lực tại ngày đang hỏi ([ADR 0029](adr/0029-rag-theo-lien-ket.md)).
4. **Trả lời** (`assistant.js`, `agent.js`): LLM gọi công cụ `answer` (văn bản, mã trích dẫn, loại khối muốn hiện); chỉ khi câu trả lời đó không qua máy kiểm, LLM được gọi lần hai với thêm `hoi_lai` (2 đến 4 lựa chọn, tối đa 2 vòng) và lần này chỉ được hỏi lại. Câu về phường mới do máy chủ tự viết từ dữ liệu địa giới.
5. **Kiểm tra**: mọi trích dẫn phải nằm trong tập vừa truy xuất; mọi con số kèm đơn vị (đồng, ngày, giờ, tháng...) phải có trong một đoạn được trích; số viết bằng chữ không được nhận. Không đạt ⇒ `no-basis` với câu "Tôi chưa có căn cứ để trả lời câu này. Bạn có thể gửi câu hỏi cho cán bộ Sở để được trả lời." và người dân bấm "Hỏi cán bộ"; không có hàng đợi ngầm.
6. **Khối** (`blocks.js`): máy chủ đổ số liệu vào các khối từ JSON-LD của thủ tục và quy tắc đã duyệt, mỗi giá trị kèm chỉ số trích dẫn của chính điều khoản nêu nó ([ADR 0026](adr/0026-tra-loi-dang-khoi.md)). **Mã thủ tục** do máy chủ suy ra từ thủ tục được trích, không lấy từ LLM.
7. **Số liệu sử dụng** (`recordUsage`): mỗi câu ghi một sự kiện không có nội dung (loại, thủ tục, phường, kết quả) vào `api.usage_events`; lỗi ghi không làm mất câu trả lời.

Mỗi lượt gọi LLM xếp hàng trong BFF (`llmQueue.js`, `LLM_CONCURRENCY`, tối đa 50 lượt chờ, mỗi lượt chờ tối đa `LLM_MAX_WAIT_SECONDS` = 30 s, quá một trong hai thì 503 "Hệ thống đang bận"). Xem [ADR 0009](adr/0009-rag-trich-dan.md), [ADR 0011](adr/0011-arm64-va-mo-hinh.md).

**Nhận giọng nói** ([ADR 0016](adr/0016-giong-noi-tai-cho.md)): trình duyệt mở WebSocket `/public/transcribe/live` và gửi âm thanh 16 kHz mono (khung khoảng 85 ms, `web/components/MicButton.js`, `web/public/pcm-worklet.js`, `web/lib/pcm.js`). Cứ 0,5 giây BFF (`liveSession.js`) cho dịch vụ `asr` nhận lại toàn bộ âm thanh đã nghe và gửi chữ tạm về, nên chữ hiện dần lúc người dùng nói; khi người dùng dừng, chữ cuối cùng thay chữ tạm. `asr` (`services/voice/asr/server.py`: Gipformer chạy bằng sherpa-onnx, chỉ nghe trong mạng Docker) giải mã 2 giây âm thanh trong chưa đầy 0,1 giây, nên giải mã lại từ đầu mỗi nửa giây vẫn nhẹ. Hàng đợi riêng (`ASR_CONCURRENCY`, `VOICE_MAX_WAIT_SECONDS`), tối đa 30 giây mỗi lượt nói. Chữ trả về hiện trong ô hỏi để người dùng sửa, rồi mới đi qua `/public/ask` như câu gõ. `app` không phụ thuộc `asr`: vắng `asr` thì `GET /public/voice` trả `{"asr":false}` và trang ẩn nút micro. Tuyến `POST /public/transcribe` (nhận một tệp WAV, 10 lần/phút/IP) vẫn có nhưng không trang nào gọi; web chỉ dùng WebSocket.

**Đọc to** ([ADR 0016](adr/0016-giong-noi-tai-cho.md)): dịch vụ `tts` (`services/voice/tts/server.py`, chỉ nghe trong mạng Docker, chạy người dùng không phải root) nhận `POST /speak` một câu (tối đa 400 ký tự) và trả PCM 16-bit mono 48 kHz (`audio/L16;rate=48000;channels=1`, byte little-endian), `POST /normalize` trả chữ mà `sea-g2p` đọc ra, `GET /` báo mô hình đã nạp. Mô hình và codec nằm sẵn trong ảnh, ghim theo commit và kiểm `sha256`; `HF_HUB_OFFLINE=1` nên không tải gì lúc chạy. Một khoá sinh, mỗi lần một câu. Đường đi trong BFF: `POST /public/ask` chuyển chữ trả lời thành lời đọc (`speech.js`: số hiệu văn bản, số 0 đứng đầu, "TP.", ngày thiếu năm, mã mẫu và đường dẫn được viết lại; phần còn lại để `sea-g2p`), tách câu (≤ 256 ký tự, câu đầu ngắn, tối đa 10) rồi ký lời đọc của từng câu bằng HMAC (`speechToken.js`, khoá ngẫu nhiên mỗi lần khởi động, hạn 24 giờ) và trả `speech: [{ start, end, token }]` cùng vị trí trong chữ hiện trên màn hình. `GET /public/speech/:token` chỉ nhận mã do máy chủ ký (không có đường nào nhận chữ từ trình duyệt), xếp câu vào hàng `tts` riêng (`TTS_CONCURRENCY`), cho `asr` nghe lại câu đã sinh và chỉ trả PCM khi cùng các từ chỉ số và sai không quá `TTS_VERIFY_MAX_WER` số từ (thử lại `TTS_RETRIES` lần); câu không qua kiểm trả 422, `tts` hoặc `asr` vắng thì 503 và `GET /public/voice` báo `speak: false` để trang ẩn nút đọc to. Câu đã đọc được giữ trong bộ nhớ (LRU 20 MB); hai câu cố định ("chưa có căn cứ", "hệ thống đang bận") được đọc sẵn lúc khởi động. Trình phát trên trang (`web/lib/player.js`): một `AudioContext` riêng (tách khỏi micro vì trên iPhone context đã ghi âm có thể phát nhỏ qua loa thoại), mở khoá trong cú chạm Gửi, micro, Đọc to hoặc chọn phường; tải câu kế tiếp trong lúc câu hiện tại đang phát, phát nối từng câu, và báo `sentence(i)` để `ReadAloud` tô sáng đúng đoạn `text.slice(start, end)`. Câu trả lời 422 hoặc 503 bị bỏ qua kèm ghi chú, mã hết hạn (404) dừng lượt đọc, context bị chặn thì báo `blocked`. Chạm micro, gửi câu mới, Esc hoặc rời trang gọi `stop()`: tắt tiếng và huỷ mọi request.

## Đọc giấy tờ của người dân

Dịch vụ `ocr` (`services/ocr/server.py`, chỉ nghe trong mạng Docker, chạy bằng CPU) nhận ảnh JPEG, PNG, WebP hoặc PDF ở `POST /read` và trả các dòng chữ kèm khung `[x, y, w, h]` ([ADR 0023](adr/0023-ocr-khoanh-vung.md)). PDF có lớp chữ thì lấy chữ và toạ độ trực tiếp từ lớp đó (`pypdfium2`); PDF quét thì dựng ảnh 200 dpi rồi đọc bằng Tesseract (dữ liệu `vie`); PDF còn trả thêm `preview`, một ảnh JPEG nhỏ của từng trang để người dân thấy khung trên trang.

`POST /public/papers/read?thuTuc=<mã>` (`routes/papers.js`, `paperReader.js`, `ocr.js`) là phía BFF; `thuTuc` không bắt buộc (người dân có thể chụp giấy trước khi chọn thủ tục), thiếu thì lượt đọc được đếm với `service_code` rỗng. Nó đọc tối đa `PAPER_MAX_PAGES` trang và `PAPER_MAX_BYTES` byte, rồi:

1. Gọi `ocr` để lấy các dòng.
2. Gửi cho LLM danh sách dòng đã đánh số và danh sách loại giấy có trong quy tắc của thủ tục đang xét (`app/data/doc-types.json`; mọi loại nếu chưa có thủ tục). **AI chỉ chọn dòng:** nó trả loại giấy và, với mỗi trường, số thứ tự dòng chứa giá trị cùng giá trị.
3. Máy chủ kiểm giá trị có thật trong dòng đó; không khớp thì bỏ trường. Khung vẽ từ toạ độ của dòng, nên khung không thể chỉ sai chỗ giá trị.

Ảnh đi thẳng vào khung `/hoi-dap` ([ADR 0031](adr/0031-doc-giay-bang-mo-hinh-thi-giac.md)): «Tải giấy tờ» và «Chụp» là nút ở ô hỏi, mỗi lượt gửi tối đa `PAPER_MAX_FILES` tệp. Trình duyệt đọc từng tệp bằng `POST /public/papers/read` (tệp lỗi chỉ làm hỏng thẻ của nó), hiện mỗi giấy thành một thẻ có khung đỏ và danh sách trường có Sửa, rồi gửi loại giấy và các trường (không gửi ảnh) tới `POST /public/papers/reply`, kèm các giấy đã xác nhận ở lượt trước (`earlier`, tổng tối đa 10 giấy) để giấy mới được so lệch với chúng. Máy chủ chạy các phép kiểm của nó (`paperChecks.js`: dạng ngày và số căn cước, ô bắt buộc của tờ khai, ngày sinh hay họ tên lệch giữa các giấy, địa danh cũ) và dựng các khối trả lời; mô hình chỉ viết lời dẫn và câu gợi ý, không nêu tiền hay điều luật. Với `PAPER_PROVIDER=anthropic` (`paperVision.js`) Claude nhìn ảnh để hiểu giấy, nhưng khung vẫn chỉ lấy từ toạ độ dòng của Tesseract và giá trị không khớp dòng nào mang nhãn «AI đọc»; lỗi hoặc hết `ANTHROPIC_DAILY_CALLS` thì lượt đó đọc bằng đường `local`. "Xác nhận, thêm vào phiếu" trên một thẻ thì giấy đó được tính là đã có; câu hỏi tiếp trong phiên biết các giấy đã xác nhận qua `papers` của `POST /public/ask`. Địa chỉ `/doc-giay` chỉ còn chuyển hướng sang `/hoi-dap?dinh-kem=1`, giữ `thu-tuc` và `chup`, để liên kết và mã QR cũ không chết. **Riêng tư:** ảnh, văn bản OCR và giá trị trường chỉ tồn tại trong bộ nhớ của lượt gọi; nhật ký chỉ ghi loại giấy, số trường, số trường đã kiểm, nhà cung cấp (`anthropic` hoặc `local`) và thời gian xử lý; giá trị đọc được chỉ nằm trong `sessionStorage` của phiên. Có test gửi một giấy mẫu rồi kiểm không có gì mới trong cơ sở dữ liệu (trừ sự kiện không nội dung), SeaweedFS và nhật ký.

## Phiếu chuẩn bị

`evaluateChecklist` (`app/server/rules.js`) là một hàm thuần tính phiếu từ ba thứ: thủ tục (`documentsRequired`, lệ phí, thời hạn, nơi nộp, giá trị sử dụng), quy tắc đã duyệt của thủ tục (`api.service_rules`) và các sự kiện hoàn cảnh đã trả lời. Quy tắc dạng `NẾU sự kiện là giá trị (và/hoặc …) THÌ thêm một giấy tờ (add-doc), đòi một giấy đã có (require-doc), bỏ một giấy (remove-doc) hoặc thêm ghi chú (note)`; mỗi quy tắc bắt buộc có `basis` (URI điều khoản và đoạn trích nguyên văn). Cùng hàm này phục vụ ba nơi để kết quả không thể lệch nhau: câu hỏi lại, phiếu thật (`POST /public/checklists`) và ô "Thử hoàn cảnh" của Xưởng.

Một dòng `documentsRequired` có `"x:kind": "note"` là lưu ý, không phải giấy tờ (ví dụ «Không được ủy quyền…» của 1.000894): phiếu đưa nó vào `notes` (kèm `basis` nếu dòng có), không đếm vào giấy bắt buộc; quy tắc không đòi hay bỏ được nó, trang thủ tục ghi nó ở dòng «Lưu ý», khối giấy tờ của Hỏi đáp và đoạn RAG của thủ tục không liệt kê nó là giấy tờ. Thiếu `x:kind` thì dòng là giấy tờ, kể cả khi không có `docType`. Một dòng giấy tờ có thể có `"x:shortName"`, tên ngắn của giấy cho phiếu chuẩn bị; phiếu lấy tên hiện trên dòng theo thứ tự `x:shortName`, rồi tên loại giấy trong `doc-types.json`, rồi tên đầy đủ, và giữ tên đầy đủ (nguyên văn quy định) gập dưới tên ngắn. Xưởng thủ tục giữ `x:shortName` khi lưu mà không đổi tên giấy, và bỏ nó khi tên giấy đổi.

`checklists.js` lưu phiếu vào `api.checklists` với mã `PCB-XXXX-XX` (`codes.js`: bảng chữ không có `I`, `L`, `O`, `U`, sinh bằng `crypto.randomBytes`). Dòng lưu chỉ chứa mã thủ tục, mã phường, các sự kiện hoàn cảnh (đã được lọc theo các sự kiện và giá trị mà quy tắc khai báo), danh sách giấy đã xác nhận (loại giấy và nhãn nguồn như «ảnh 1», «tai-xuong»), các dòng người dân tự đánh dấu (`ticked`, khoá của dòng), các cảnh báo (`issues`, xem dưới) và `created_at`, `updated_at`; danh sách giấy và trạng thái từng dòng được tính lại từ thủ tục và quy tắc đang hiệu lực mỗi lần mở phiếu, nên phiếu cũ không hiện danh sách lỗi thời. Không có họ tên, số giấy tờ hay giá trị đọc từ ảnh. `GET /public/checklists/:mã/qr.svg` dựng QR trỏ `${PUBLIC_URL}/phieu?ma=<mã>`.

**Một mã, cập nhật tại chỗ.** `POST /public/checklists` lập phiếu; mọi thay đổi sau đó là `PATCH /public/checklists/:mã` với các phần tuỳ chọn `facts`, `wardCode`, `confirmed`, `papers`, `tick`, `untick`, `seen`, và mã không đổi. Giấy đã xác nhận gộp theo loại (giấy gửi sau thay giấy cùng loại), dấu tích gộp theo khoá dòng; `tick` hoặc `untick` một khoá không có trên phiếu trả 400; một dấu tích cho dòng phiếu không còn có bị bỏ ở lần ghi kế tiếp; phiếu không còn (hết hạn) trả 404 để trang lập phiếu mới. Trang nhớ trong `sessionStorage` (`vnegov.phieu`) mã phiếu của tối đa 5 thủ tục gần nhất của tab; mã lạ (liên kết trong thư, thiết bị khác) chỉ được đọc bằng `GET`, mở nó không đổi phiếu; làm việc trên phiếu đó (đánh dấu, «Tôi đã xem lại», tải tờ khai, hoặc bấm «Chụp» rời trang) thì tab nhận mã đó làm phiếu của thủ tục (`rememberSheet`), để đường quay lại `?thu-tuc=` mở lại đúng phiếu, không lập phiếu thứ hai. Việc lập phiếu là một sự kiện `lap-phieu` trong `usage_events`; cập nhật không đếm thêm.

**Dấu tích tay** là quyền của người dân với giấy họ có mà không chụp: «Tôi có sẵn» ghi khoá dòng vào `ticked`, dòng thành «Đã có» với nguồn «Bạn tự đánh dấu» (`source: "tu-danh-dau"`) và được tính vào tiến độ; «Bỏ đánh dấu» lấy lại. Giấy đã xác nhận cùng loại luôn thắng dấu tích.

**Cảnh báo không có giá trị** (`sheetState.js`). `POST` và `PATCH` nhận thêm `papers`, tối đa 10 giấy đã đọc kèm giá trị; chúng chỉ sống trong bộ nhớ của lượt gọi, để `paperChecks.js` tìm chỗ lệch họ tên, ngày sinh giữa các giấy, ô tờ khai còn trống và trường sai dạng. Chỉ phần không chứa giá trị được lưu vào `issues`: `{ kind: "mismatch" | "missing" | "format", fieldId, papers: [loại giấy], seen }`. Câu cảnh báo được dựng lúc mở phiếu từ danh mục loại giấy và nhãn trường (`issueText`); một cảnh báo nhắc tới giấy không có trong lượt gọi được giữ nguyên, các cảnh báo còn lại được tính lại, và cảnh báo tìm thấy lại giữ cờ `seen` (đặt bằng `seen: true` khi người dân bấm «Tôi đã xem lại»).

**Việc tiếp theo và hạn giữ.** Phiếu trả `next` (`nextStep` trong `sheetState.js`): `{ step, action, key?, text, detail?, hint? }`, theo thứ tự cảnh báo chưa xem (`retake`), giấy bắt buộc còn thiếu (`photo` nếu chụp được, không thì `tick`), tờ khai (`form`), nộp (`portal`, hoặc không có nút khi thủ tục không có liên kết Cổng); trang chỉ vẽ lại câu và nút mà máy chủ chọn, và câu tóm tắt `summary` (đọc to ở chế độ Chữ lớn) cũng mang việc tiếp theo. `expiresAt` là `updated_at` cộng `CHECKLIST_TTL_DAYS` ngày (mặc định 30), nên mỗi lần cập nhật kéo dài hạn; một giờ một lần BFF xoá phiếu có `updated_at` quá hạn (`purgeChecklists`). Mọi kết quả `POST`, `GET`, `PATCH` có thêm `canEmail`.

**Gửi phiếu qua email** ([ADR 0032](adr/0032-gui-phieu-qua-email.md), `mail.js`, `routes/checklists.js`). `POST /public/checklists/:mã/email` với thân `{ email }` gửi một thư chữ thuần theo mẫu cố định (`sheetMail`: tên thủ tục, tiến độ, việc tiếp theo, từng giấy và trạng thái, lưu ý, cảnh báo, lệ phí, thời hạn, nơi nộp, đường dẫn mở lại, ngày hết hạn) bằng `nodemailer`. Tuyến chỉ bật khi có `SMTP_HOST` và người gửi (`MAIL_FROM` hoặc `SMTP_USER`; không thì 503 và trang ẩn mọi chữ về email); `validAddress` chỉ nhận một địa chỉ đơn có dấu chấm trong tên miền; cổng khác `25` bắt buộc STARTTLS; mỗi IP 5 lần một giờ, mỗi phiếu 3 thư mỗi ngày và `MAIL_DAILY_MAX` thư mỗi ngày cho cả hệ thống, hai hạn mức sau đếm trong bộ nhớ (`mailBudget`, đặt lại lúc 0 giờ giờ Việt Nam và khi khởi động lại; lượt gửi thất bại được trả lại). Dòng lệ phí trong thư viết như trang thủ tục (`Miễn phí`, `4.000 đồng`), ghi chú miễn lệ phí ở dòng riêng. **Riêng tư:** địa chỉ chỉ đi qua tuyến tới bộ gửi thư; không vào cơ sở dữ liệu, nhật ký (chỉ ghi `sent`, tên lớp lỗi, mã lỗi và mã trả lời của máy chủ SMTP) hay `usage_events` (chỉ `gui-phieu-email` kèm mã thủ tục); thư không chứa giá trị đọc từ giấy.

**Tờ khai điền sẵn** (`toKhai.js`, `routes/forms.js`): phiếu trả kèm `formFields` (mã các trường của bố cục, không có giá trị), để trang phiếu chỉ ghi «điền sẵn» khi một giá trị đã xác nhận trong tab rơi vào tờ khai, còn không thì nút là «Tải tờ khai» và tờ khai tải về để trống. `POST /public/forms/:code/prefill` nhận tối đa 30 trường (mỗi giá trị tối đa 200 ký tự), sinh PDF bằng `pdf-lib` với font Noto Serif và trả ngay; không lưu, không ghi giá trị vào nhật ký. `layoutFor` chọn bố cục riêng của thủ tục nếu có `app/data/forms/<mã>.json`: năm thủ tục hộ tịch có bố cục mẫu Phụ lục 5 văn bản hợp nhất 3884/VBHN-BTP (khối `blocks`: dòng chấm, hàng nhiều ô, bảng hai bên nam nữ, lời cam đoan, chỗ ký, ô «Đề nghị cấp bản sao», và trang «Chú thích:» từ `notes`), vẽ bằng `pdf-lib`. Thủ tục không có tệp dùng danh sách các trường `x:fields`, đánh dấu `draft` và ghi «Bản nháp, chép sang mẫu chính thức khi nộp». Mẫu trống của mỗi thủ tục dựng lúc khởi động và mỗi lần thủ tục được duyệt, lưu ở SeaweedFS (`mau/<mã>.pdf`) và tải qua `GET /public/forms/:code/blank`.

## Đường căn cứ

Đường căn cứ ([ADR 0043](adr/0043-duong-can-cu.md)) nối một kết luận với căn cứ đã duyệt của nó: lựa chọn, thủ tục, quy tắc, điều luật, mục `KT-…`. `basisPath.js` là phần thuần dựng các mắt xích và câu để đọc to; `basisSources.js` đọc dữ liệu cần thêm (`questions`, `knowledge_items`, `service_rule_versions`, `approval_events`) bằng token `vnegov-bff`. Không mô hình nào tham gia.

- **Tiền kiểm:** `POST /public/precheck/:code/check` và `POST`, `GET`, `PATCH /public/checklists` trả `precheck.paths` (`[{ key, steps }]`) cho giấy còn thiếu hoặc đã có mà một quy tắc đã khớp đòi. Mục tri thức được tìm theo `from` của lựa chọn: câu hỏi mang mã định danh đó (hoặc câu chính nó gộp vào), mục của câu đó, rồi mục đang dùng nếu mục đã bị thay. Tuyến kiểm trả thêm `speech.paths` đã ký. Tệp PDF và thư gửi hồ sơ không đọc đường.
- **Hỏi đáp:** `POST /public/ask` trả `path` cho câu trả lời có thủ tục hoặc mục tri thức, thêm `viaOffice: true` khi đường có mục tri thức, và `pathSpeech` khi máy đọc to được. `/internal/mcp/ask` trả `path` nhưng công cụ MCP chưa chuyển tiếp.
- **Riêng tư:** đường không chứa mã `HD-…` hay `PCB-…`, uuid, tên tài khoản hay giá trị tờ khai; tiêu đề mục chỉ đi kèm khi không lặp lời người hỏi. Dựng đường lỗi thì ghi nhật ký, kết quả vẫn trả như khi không có đường.

## Hỏi cán bộ và theo dõi

`POST /public/questions` (`questions.js`, `routes/questions.js`) lưu một dòng `api.questions` (câu hỏi 5 đến 1000 ký tự, ngữ cảnh đã lọc: thủ tục, phường, hoàn cảnh, lý do, `history`: các câu người dân đã gõ trước câu hỏi và mã loại giấy họ đã đưa, không có ảnh hay giá trị đọc từ giấy), đặt `due_at` bằng giờ gửi cộng `ANSWER_DUE_DAYS` ngày lịch, khởi động tiến trình `vong-tra-loi` và trả mã `HD-XXXX-XXXX`. Khi máy chủ có SMTP, thân yêu cầu có thể kèm `email`: địa chỉ sai thì 400 trước khi tạo câu hỏi; câu kèm email còn tính vào giới hạn riêng 5 câu mỗi giờ mỗi IP (`createRateLimit` của `@fastify/rate-limit`), quá thì 429 trước khi lưu gì, còn câu không kèm email không bị tính; SMTP tắt thì trường này bị bỏ qua, không lưu.

**Câu hỏi từ tiền kiểm.** Với thân `{ checklist, lines }` (`checklist` là mã `PCB`), cùng tuyến này dựng câu hỏi từ hồ sơ đã lưu và bỏ qua `question`, `context`, `email` trang gửi kèm (`submitPrecheckQuestion`); địa chỉ email lấy từ hồ sơ. Chỉ hồ sơ có kết quả «Chưa đủ căn cứ» hỏi được (không thì 409), và hồ sơ đã có câu hỏi thì trả lại mã cũ. `lines` là những gì màn «Cán bộ Sở sẽ thấy» đã hiện: `others` và `papers` là chữ trong các ô (mỗi dòng cắt còn 200 ký tự, che số và email), `facts` là mã các câu trả lời đã hiện. Chỉ câu trả lời có mã trong `lines.facts` và không thuộc «Trường hợp khác» đi theo (danh sách quá 50 mã hoặc sai kiểu thì không câu trả lời nào đi); phường/xã, giá trị tờ khai, giá trị đọc từ giấy và mã hồ sơ không đi theo. Có `lines` mà không còn dòng nào thì 400; không có `lines` thì câu hỏi nêu tên các giấy máy chưa biết loại (không có giấy nào thì cũng 400).

`POST /public/questions/draft` (`officerDraft.js`) soạn câu hỏi cho hộp thoại «Hỏi cán bộ»: nhận câu hỏi cuối, các câu người dân đã gõ trước đó và mã loại giấy đã đưa, rồi trả câu hỏi tóm tắt để người dân đọc và sửa trước khi gửi. Luồng mới này gửi các câu trước của người dân (đã che số định danh, số điện thoại) và tên các loại giấy tới `chat()`: Claude khi có khoá `ANTHROPIC_API_KEY` ([ADR 0034](adr/0034-claude-mac-dinh.md)), nếu không thì Ollama. Lượt gọi Claude bị bỏ sau mốc 7 giây vẫn tính vào `ANTHROPIC_DAILY_CALLS`. Ảnh và giá trị đọc từ giấy tờ không bao giờ rời trình duyệt trong luồng này.

Trang `/theo-doi` đọc `GET /public/questions/:mã` mỗi 5 giây khi tab đang mở và câu hỏi chưa xong. Kết quả công khai gồm:

- `holder`: ai đang giữ câu hỏi, thành một câu ở khung đầu trang: «Sở đã nhận câu hỏi» (`moi`), «Sở đang chờ bạn trả lời» (`cho-dan`, kèm câu hỏi của Sở, các nút chọn và ô gõ), «Chuyên viên Sở đang đọc câu trả lời của bạn» (`lam-ro`), «Chuyên viên Sở đang soạn, dự kiến trả lời trước …», «Lãnh đạo Sở đang duyệt», «Đã có câu trả lời», «Sở đã đóng câu hỏi» (kèm lý do). Người hỏi của một câu đã gộp vào câu đang làm rõ đọc «Sở đang làm rõ một câu hỏi giống câu của bạn», không thấy cuộc trao đổi của câu chính.
- `steps`: các bước Đã gửi, Làm rõ (chỉ khi câu hỏi đã từng vào chặng này), Chuyên viên Sở soạn, Lãnh đạo Sở duyệt, Đã trả lời hoặc Sở đã đóng câu hỏi; bước Đã gửi, Làm rõ và bước cuối có giờ khi đã qua.
- `messages` (cuộc trao đổi, luôn đủ), `ask` (tin mới nhất của Sở khi đang chờ, kèm lựa chọn), `canWrite` (câu hỏi còn nhận tin: `moi`, `lam-ro`, `cho-dan`, `dang-soan`), `hasEmail` và `canEmail` (chỉ có hay không, không bao giờ là địa chỉ), `closedReason`, `answer`.

`POST /public/questions/:mã/reply` nhận `{ text }` hoặc `{ choice }`, không nhận cả hai. Một câu hỏi nhận tối đa 30 tin của người dân (`MAX_CITIZEN_MESSAGES` trong `clarify.js`); tin thứ 31 trả 409 và không được lưu. Câu trả lời khi câu ở `cho-dan` không bị chặn: mỗi lần chờ do chuyên viên mở, nên số tin vẫn có hạn, và `fitExchange` vẫn giới hạn phần gửi cho mô hình. `choice` phải là giá trị của một lựa chọn trong tin mới nhất của Sở, nếu không thì 400 và không ghi gì; khi tin đó gắn một dữ kiện của quy tắc, giá trị đi qua `cleanFacts` vào `context.facts`. Chữ tự gõ không bao giờ thành dữ kiện. Ở `cho-dan` tin là câu trả lời và câu về `lam-ro`; ở `moi`, `lam-ro`, `dang-soan` tin được lưu, trạng thái không đổi, và hàng việc ghi «Người dân vừa viết» (`moi`, `dang-soan`) hoặc «Người dân đã trả lời» (`lam-ro`). `PUT /public/questions/:mã/email` đặt hoặc đổi địa chỉ (tối đa 3 lần cho một câu hỏi, mỗi địa chỉ mới nhận thư «Đã nhận câu hỏi»), `DELETE` bỏ địa chỉ.

Danh sách «Câu hỏi gần đây trên máy này» chỉ nằm trong `localStorage` của trình duyệt (khoá `vnegov.hoi-ma`, tối đa 5 mã kèm ngày gửi, không có nội dung) và có nút «Xoá khỏi máy này». Câu trả lời mang dấu «đã được Lãnh đạo Sở duyệt», có căn cứ, đọc to được và có nút «Chuẩn bị hồ sơ» nếu gắn thủ tục. Ở Chữ lớn (`LargeTrack`) mỗi màn một việc: khung giữ việc kèm nút chọn và ô trả lời, tiến độ kèm ô email, cuộc trao đổi, rồi câu trả lời hoặc lý do đóng; câu hỏi mới của Sở được đọc to một lần. Nội dung câu hỏi và các tin có thể chứa thông tin cá nhân người dân tự gõ; hệ thống không lưu tên hay số điện thoại của người hỏi, còn địa chỉ email chỉ nằm ở cột `notify_email` tới khi câu hỏi đóng ([SECURITY.md](../SECURITY.md)).

## Vòng trả lời của Sở

Hai quy trình trong `app/processes/` ([ADR 0027](adr/0027-vong-tra-loi-flowable.md), [ADR 0033](adr/0033-chang-lam-ro-trong-flowable.md)):

```text
vong-tra-loi
  start → phan-loai (chuyen-vien-so) → cổng ─ attach / merge ─────────────────────────────────────▶ da-ket-thuc
                                        ├─ draft ─▶ soan (chuyen-vien-so) ─ next=submit ─▶ duyet (lanh-dao-so) ─ approve ─▶ da-ket-thuc
                                        │            ▲   │                                    └─ khác: trả về kèm lý do ─▶ soan
                                        │            │   └─ next=clarify ─┐
                                        └─ clarify ──┼────────────────────▼
                                                     └─ outcome=clear ── lam-ro (chuyen-vien-so) ─ outcome=close ─▶ da-dong
                                                                          │  ▲
                                                          outcome=ask ────▼  │ hoàn thành (người dân trả lời)
                                                                     cho-nguoi-dan (không nhóm, BFF hoàn thành)
                                                                       ├ đồng hồ nhac, không ngắt, ${remindAfter}: remindDue = true
                                                                       └ đồng hồ het-han-cho, có ngắt, ${waitLimit}: waitExpired = true ─▶ lam-ro

duyet-ban-thao
  start → duyet (lanh-dao-so) ─ approve ─▶ xong
              ▲                └─ khác ─▶ sua (chuyen-vien-so) ─┐
              └───────────────────────────────────────────────┘
```

Trạng thái câu hỏi nằm ở `api.questions.status`: `moi`, `lam-ro` (chuyên viên giữ việc ở chặng Làm rõ), `cho-dan` (Sở đã hỏi, đang chờ người dân), `dang-soan`, `cho-duyet`, `da-tra-loi`, `da-gop`, `da-dong` (đóng vì không đủ thông tin). Mỗi chuyển trạng thái là một PATCH có điều kiện trên trạng thái cũ (`claim`), rồi mới hoàn thành việc Flowable; nếu việc không hoàn thành được thì dòng được trả về trạng thái cũ, nên bảng và quy trình không lệch nhau. Mọi lần hoàn thành `soan` gửi `next`, mọi lần hoàn thành `lam-ro` gửi `outcome`: biến của tiến trình còn lại sau mỗi bước, nên thiếu biến thì Flowable lặng lẽ dùng giá trị cũ.

- **Phân loại** (`POST /api/questions/:id/classify`): `attach` gắn một mục tri thức đã duyệt, người hỏi nhận ngay câu trả lời của mục đó; `merge` gộp vào câu đang chờ, nhận câu trả lời khi câu chính được duyệt; `draft` mở bản soạn. Máy chủ tìm sẵn mục gần nhất và các câu gần giống bằng cùng truy xuất vector.
- **Bàn thư và phân phát** (`routes/questions.js`, `questionClusters.js`):
  - `GET /api/questions/clusters` (hai vai Sở) trả `{ clusters, grouped, capped }`; mỗi cụm là `{ id, representative: { id, code, question }, serviceCode, people, dueAt, rows, knowledge }`. Cụm tính lại từ vector nhúng ở mỗi lần gọi, không lưu: duyệt câu từ cũ tới mới, câu đầu của cụm là đại diện (`id` của cụm là id của nó), câu sau vào cụm cùng `serviceCode` có đại diện giống nó nhất với cosine từ 0,8 (`SIMILAR_MIN`). Chỉ so với đại diện nên không nối chuỗi. Câu tiền kiểm được so bằng các dòng người dân viết (`clusterText`), câu khác bằng nội dung câu hỏi. Chỉ 100 câu mở có hạn sớm nhất được gom (`MAX_SIMILAR_ROWS`), các câu còn lại đứng riêng và `capped` là `true`; không nhúng được thì `grouped` là `false` và mỗi câu một cụm. `people` đếm cả câu đã gộp vào các câu của cụm; `dueAt` là hạn sớm nhất không tính câu `cho-dan` (mọi câu đang chờ dân thì `null`). `knowledge` là mục tri thức đứng đầu truy xuất cho câu đại diện, trong số mục chưa bị thay và có mọi luật được trích còn hiệu lực hôm nay (giờ Việt Nam); `null` khi không có hoặc không tìm được, khi `grouped` là `false` và với câu ngoài giới hạn gom. Kết quả được nhớ trong bộ nhớ theo chữ của câu, lần duyệt mục mới nhất và ngày (tối đa 200 kết quả); khi mục mới nhất chưa vào chỉ mục thì chỉ nhớ 60 giây.
  - `GET /api/questions/clusters/:id/attach?knowledge=KT-NNNN` (chỉ `chuyen-vien-so`) trả `{ knowledge: { id, title, answer }, rows }`, mỗi dòng `{ id, code, question, same, differs, unknown, attachable, reason }`. Cụm được gom lại lúc gọi, nên id không còn (ví dụ câu cũ nhất đã rời hàng việc) thì 404; mục đã bị thay hoặc trích luật hết hiệu lực thì 400. Hoàn cảnh chuẩn là của câu đã sinh ra mục: câu trả lời sớm nhất bằng mục đó mà có người soạn (câu được gắn thì không có); lúc gắn, bản trả lời cũng chép từ chính câu đó (không có câu nào như vậy thì từ một câu khác đã trả lời bằng mục, hoặc dựng từ mục). `sameCase` so từng câu hỏi hoàn cảnh của quy tắc thủ tục, mọi câu hỏi mà một bên trả lời «Trường hợp khác», và tên các giấy máy chưa biết loại (không phân biệt hoa thường và thứ tự). Thiếu thì không coi là giống: không cùng một thủ tục, không có bộ quy tắc hoặc bộ quy tắc không hỏi gì thì `same: false`; thiếu câu trả lời ở một bên, hay câu tiền kiểm không có dòng nào, thì ghi vào `unknown`. Chữ tự do của «Trường hợp khác» không so được, nên hai bên cùng là «Trường hợp khác» ở một câu hỏi được coi là giống ở câu hỏi đó. `attachable` chỉ đúng với câu `moi`; `reason` ghi «Đang soạn», «Đang làm rõ» (`lam-ro`, `cho-dan`) hoặc «Chờ duyệt».
  - `POST /api/questions/attach` (chỉ `chuyen-vien-so`, thân tối đa 8 KB) nhận `{ knowledgeId, ids }` với 1 đến 20 id câu hỏi khác nhau (sai thì 400). Tuyến không đòi `same`: câu nào chuyên viên đã chọn thì gắn. Máy chủ xử lý lần lượt, mỗi câu đọc lại câu và mục rồi gắn như `attach` của Phân loại (chỉ từ `moi`, mục còn hiệu lực), và trả `{ results: [{ id, ok, error?, final? }] }`: một câu lỗi không chặn câu sau, câu đã gắn không lùi lại, và chỉ thông báo viết cho người dùng được trả về. Câu đã trả lời bằng đúng mục đó thì `ok: true` mà không ghi gì (lần gửi trước mất kết quả, hoặc cán bộ khác đã gắn). `final: true` nghĩa là gửi lại cũng không gắn được: câu không còn là `moi` hay không còn tồn tại, hoặc mục đã bị thay hay trích luật hết hiệu lực.
  - Sau mỗi lần gắn (qua Phân loại hay Phân phát), BFF kiểm lại ở nền các hồ sơ tiền kiểm «Chưa đủ căn cứ» đang chờ câu đó hoặc câu đã gộp vào nó, một lần cho mỗi thủ tục của các câu tiền kiểm ấy. Hồ sơ nhận lựa chọn mới của quy tắc (`adoptOptions`, `recheck.js`) khi `from` của lựa chọn chỉ một câu trong `linkedIds`: câu của hồ sơ, câu mà nó gộp vào, và mọi câu được trả lời bằng cùng mục tri thức (mục của câu hồ sơ, hoặc của câu chính nếu câu hồ sơ không giữ mục nào).
- **Soạn** (`draft-ai`, `PUT draft`, `submit`, `clarify`): nháp AI dùng cùng bộ RAG và nhận thêm các dữ kiện đã làm rõ (viết thành câu) cùng các tin của người dân, cùng máy kiểm của trợ lý; `draft-ai` trên câu đã có người soạn khác trả 409 mà không gọi mô hình, `ai_draft` chỉ được ghi khi người soạn vẫn là người đã đọc lúc bắt đầu, và màn soạn chỉ tự gọi nó cho câu do chính cán bộ đó soạn; phần gửi cho mô hình và cho bước tìm căn cứ gọn trong khoảng 8000 ký tự (`fitExchange` trong `questions.js`: luôn giữ câu hỏi, dữ kiện, tin đầu tiên và các tin mới nhất của người dân, bỏ nguyên tin ở giữa trước và ghi một dòng báo đã lược); chỉ chữ của nháp được giữ ở cột `ai_draft` để Lãnh đạo Sở so với câu trả lời được trình; mỗi lần lưu chạy ba phép kiểm (căn cứ, con số khớp nguồn, luật còn hiệu lực); không gửi duyệt được khi có phép báo lỗi. Chuyên viên viết lại câu hỏi ở dạng chung để làm tiêu đề mục tri thức. `POST /api/questions/:id/clarify` (nút «Cần làm rõ») đưa câu đang soạn về chặng Làm rõ; bản nháp đang gõ được lưu trước.
- **Duyệt** (`approve`, `return`; chỉ `lanh-dao-so`): màn Chờ duyệt đặt câu trả lời được trình cạnh nháp AI, đánh dấu từng chữ chuyên viên thêm và bỏ, hoặc ghi rõ câu trả lời do chuyên viên tự viết. Người duyệt phải khác người soạn, kiểm ở BFF (409) và ở cơ sở dữ liệu. Khi duyệt, hàm SQL `api.approve_answer` làm trong một giao dịch: lưu câu trả lời cho mọi câu hỏi gắn với nó, tạo mục tri thức, ghi một dòng sổ ([ADR 0028](adr/0028-tri-thuc-json-ld.md)). Ngoài giao dịch, chạy nền, BFF cập nhật chỉ mục RAG. Trả về bắt buộc ghi lý do. Màn duyệt hiện cuộc trao đổi và các dữ kiện, chỉ đọc, gập sẵn.
- **Làm rõ** (`routes/clarify.js`, `clarify.js`, `clarifySuggest.js`; chỉ `chuyen-vien-so`): vào bằng `classify` với `action: "clarify"` (người chọn thành người soạn, như với `draft`) hoặc `POST /api/questions/:id/clarify` từ Soạn. `ask-citizen` nhận `{ text, options? }` (2 đến 4 lựa chọn, mỗi lựa chọn tối đa 80 ký tự) hoặc `{ text, factId }`: khi đó các lựa chọn lấy từ dữ kiện của quy tắc thủ tục, nên giá trị người dân bấm là giá trị quy tắc biết. Từ `lam-ro`, tin đầu tiên mở một lần chờ: câu sang `cho-dan`, `waiting_since` và `wait_no` được ghi, việc `lam-ro` hoàn thành với `outcome: 'ask'`, `remindAfter` (`CLARIFY_REMIND_AFTER`), `waitLimit` (`CLARIFY_WAIT_LIMIT`) và hai dấu `false`. Tin gửi thêm trong lúc chờ chỉ thêm tin, không chạy lại đồng hồ. `GET /api/questions/:id` trả `suggestion` (câu hỏi kế tiếp của quy tắc theo `nextQuestion`, không gọi AI), `facts` đọc được, `remindAt`, `expiresAt`; `POST …/suggest-ai` đề xuất tối đa hai câu hỏi từ AI, không gắn dữ kiện (cuộc trao đổi gửi cho mô hình cũng qua `fitExchange`, giữ tin đầu tiên của người dân và các tin mới nhất); `PUT …/service` chọn thủ tục liên quan (dữ kiện đi qua `cleanFacts` của thủ tục mới). `POST …/clear` («Đã rõ, soạn trả lời», cả từ `cho-dan`) sang `dang-soan`; `POST …/close` (lý do 10 đến 500 ký tự) chỉ được khi câu ở `lam-ro` mang dấu «Hết hạn chờ» (`wait_expired`), không thì 409. Mỗi lần câu rời `cho-dan`, dù người dân trả lời, hết hạn chờ hay chuyên viên bấm «Đã rõ», `due_at` lùi đúng thời gian từ `waiting_since`. Hàng việc có làn «Làm rõ» (`lam-ro` trước, `cho-dan` sau) với nhãn «Người dân đã trả lời», «Hết hạn chờ», «Chờ người dân trả lời», và tự đọc lại mỗi 15 giây; màn Làm rõ của một câu đang chờ đọc lại mỗi 5 giây. Cán bộ chỉ thấy dấu «Người dân nhận thông báo qua email», không bao giờ thấy địa chỉ.
- **Đối soát** (`questionSweep.js`, mỗi `QUESTION_SWEEP_SECONDS` giây, mặc định 60, một lượt một lúc): với mỗi câu `cho-dan`, đọc biến và bước đang mở của tiến trình; thấy `remindDue` mà chưa gửi thì gửi thư nhắc một lần; thấy tiến trình đã về `lam-ro` vì đồng hồ `het-han-cho` thì chuyển dòng sang `lam-ro` kèm dấu «Hết hạn chờ» (`expireWait`, có điều kiện trên `wait_no`, nên câu trả lời của người dân đến cùng lúc thắng và dấu không còn). Cũng gửi thư cuối cho các câu đã trả lời hoặc đã đóng (kể cả câu gộp) mà còn địa chỉ. Một câu lỗi được ghi nhật ký kèm mã và không chặn các câu khác.
- **Thư báo** (`questionMail.js`, [ADR 0033](adr/0033-chang-lam-ro-trong-flowable.md)): năm mẫu chữ thuần cố định: đã nhận câu hỏi, Sở hỏi thêm (nguyên văn câu hỏi và lựa chọn), nhắc (kèm ngày hết hạn chờ), đã có câu trả lời (không kèm nội dung), Sở đã đóng câu hỏi (kèm lý do). Thư không bao giờ chứa câu hỏi của người dân, tin người dân viết hay giá trị đọc từ giấy tờ của người dân; thư «Sở hỏi thêm» chứa nguyên văn câu hỏi của Sở và các lựa chọn, thư đóng chứa lý do cán bộ ghi. `sendOnce` ghi dấu `{ kind, wait }` vào cột `mails` trước khi gửi, bằng PATCH chỉ khớp đúng mảng dấu vừa đọc, nên chạy lại hay BFF khởi động lại không gửi thư thứ hai cho cùng một việc. Mỗi câu hỏi tối đa 10 thư giữa chừng; hạn mức `MAIL_DAILY_MAX` dùng chung với thư phiếu. Thư giữa chừng hết hạn mức thì bỏ (vẫn ghi dấu); thư cuối lỗi hoặc hết hạn mức thì gỡ dấu để lượt đối soát sau thử lại, tối đa 24 giờ kể từ lúc đóng, rồi địa chỉ bị xoá dù chưa gửi được. Gửi thư lỗi không làm hỏng việc chính.
- **Dọn tin trao đổi** (`purgeQuestionMessages`, trong việc dọn chạy mỗi giờ cùng việc dọn phiếu, không nằm trong đối soát): xoá các tin của câu hỏi đã đóng quá `QUESTION_MESSAGES_TTL_DAYS` ngày (mặc định 30). Dòng câu hỏi, câu trả lời và mục tri thức giữ nguyên.
- **Chuyển câu hỏi đang mở sang định nghĩa mới** (`questionMigrate.js`, chạy một lần lúc khởi động, sau khi triển khai quy trình): câu hỏi mở có tiến trình theo một định nghĩa cũ hơn của `vong-tra-loi` được khởi động tiến trình mới theo định nghĩa mới nhất và đi tới đúng bước của trạng thái (`moi` ở Phân loại, `lam-ro` ở Làm rõ, `cho-dan` ở Người dân trả lời, `dang-soan` ở Soạn, `cho-duyet` ở Duyệt), rồi tiến trình cũ bị xoá. Câu `cho-dan` từ trước chặng Làm rõ nhận `waiting_since` (giờ tin cuối của Sở) và `wait_no`. Bản nháp, tin trao đổi và mọi cột khác giữ nguyên; câu lỗi được ghi nhật ký, giữ nguyên và thử lại ở lần khởi động sau; chạy lần hai không đổi gì.
- **Bản thảo** (`api.drafts`, `/api/drafts`): một đường chung cho quy tắc (`quy-tac`), thông tin thủ tục (`thu-tuc`) và bản sửa mục tri thức (`tri-thuc`), qua `duyet-ban-thao`. Gửi duyệt chạy phép kiểm theo loại (trích nguyên văn cho quy tắc, kiểm thủ tục, căn cứ và số liệu cho tri thức), lỗi trả 422 kèm danh sách. Hàm SQL `api.approve_draft` áp bản thảo và ghi sổ trong một giao dịch; bản thảo thủ tục luôn ghi một dòng `api.service_versions` theo ngày hiệu lực. **Gói duyệt** ([ADR 0036](adr/0036-goi-duyet-thu-tuc.md)): ba bản thảo của một thủ tục chia sẻ `drafts.bundle`; `POST /api/bundles/:id/approve` và `/return` duyệt hoặc trả cả gói (`app/server/bundles.js`), màn duyệt hiện một thẻ «Gói thủ tục» và đọc nó như một bìa chỉ đọc của Xưởng (bốn tab, không ô nhập; phần gói không có thì đọc từ bản đang dùng), không còn khung JSON-LD. Cột `drafts.return_part` (migration 039) ghi phần Lãnh đạo trả về (`to-khai`, `giay-to`, `quy-trinh`, `quy-tac`, hoặc rỗng là cả gói); `GET /api/designer/services/:code/check` trả `returnPart` cùng `returnReason`, và Xưởng dán tờ ghi chú vàng lên tab đó (hoặc lên bìa). Quy tắc và quy trình có phiên bản theo ngày (`api.service_rule_versions`, `api.service_workflow_versions`), tác vụ mỗi giờ nâng cùng thủ tục.

## Thủ tục, dữ liệu liên kết và kho tri thức

- **Một thủ tục là một bản ghi JSON-LD** `GovernmentService` trong `api.services` (bảy thủ tục gốc nạp từ `app/data/services/`; các bước người dân thấy là `x:steps`, 1 đến 10 bước). Không còn luồng Flowable theo từng thủ tục. Xưởng lưu bản nháp, rồi bản thảo loại `thu-tuc` đi qua Lãnh đạo Sở duyệt; mỗi lần duyệt ghi một bản vào `api.service_versions` theo ngày hiệu lực và `promoteDueVersions` (chạy mỗi giờ) đưa bản đến hạn thành bản đang dùng. Xem [ADR 0010](adr/0010-thiet-ke-thu-tuc.md) (phần thông tin thủ tục vẫn đúng) và [hướng dẫn Chuyên viên](guides/chuyen-vien-so.md).
- **URI ổn định** dưới `${PUBLIC_URL}/id/`: `legacy-area/<mã>` (phường cũ, `dcterms:isReplacedBy` các phường mới), `area/<mã>`, `service/<mã>` (`legislation` trỏ tới từng Điều, `areaServed`), `law/<số hiệu>/dieu-<n>`, `hoi-dap/KT-<số>` (mục tri thức). Trình duyệt nhận trang HTML, `Accept: application/ld+json` nhận JSON-LD; `/id/graph.jsonld` là cả đồ thị. Xem [ADR 0008](adr/0008-json-ld.md).
- **Mục tri thức** `KT-NNNN` ([ADR 0028](adr/0028-tri-thuc-json-ld.md)): schema.org `Question` với `acceptedAnswer`; `flagItems` đánh dấu mục có điều luật trích hết hiệu lực trong 120 ngày; sửa một mục là tạo mục mới và đặt `replaced_by` trên mục cũ.
- **Sổ duyệt chỉ thêm** `api.approval_events`: chuỗi băm SHA-256, trigger chặn UPDATE và DELETE, CHECK người duyệt khác người soạn; `api.verify_ledger()` đi lại chuỗi, nút «Đối soát» ở Điều hành gọi `POST /api/ledger/verify` (chỉ Lãnh đạo Sở).

### Bản đồ căn cứ

Bản đồ cho thấy một câu trả lời đã duyệt dựa vào Điều luật nào và, ở một ngày bất kỳ, mục nào đã đứt căn cứ.

- **`GET /api/knowledge/graph?asOf=YYYY-MM-DD`** (hai vai Sở; ngày sai trả 400; `Cache-Control: no-store`): `routes/knowledge.js` đọc mục tri thức, luật, thủ tục và bảng đối chiếu (`readCrosswalk`), `basisGraph.js` (phần thuần) trả `{ asOf, today, services, items, articles, links, crosswalk, crosswalkFailed, counts }`. Trạng thái tính theo ngày xem: hết hiệu lực, chưa hiệu lực, sắp hết (trong 120 ngày), đang dùng; mục tri thức lấy trạng thái xấu nhất trong các Điều nó trích, mục đã thay là `da-thay`. `crosswalk` chỉ có dòng của Điều đã hết hiệu lực ở ngày đó; bảng đọc lỗi thì `crosswalkFailed` và bản đồ vẫn vẽ.
- **Trang:** `web/lib/basisMap.js` xếp bốn cột theo mã (đổi ngày không đổi chỗ nút), `web/lib/graphLines.js` là các đường dùng chung với `/do-thi`. Ngày xem là ngày của ô «Xem như ngày» (`web/lib/asOf.js` gửi kèm tuyến này); mỗi lần đổi ngày chờ 300 ms, huỷ lượt đọc cũ và giữ hình cũ trong lúc chờ. Danh sách và các thẻ số ở Điều hành vẫn gắn cờ theo ngày thật.
- **Soạn bản cập nhật:** `POST /api/knowledge/:id/revise` (chỉ Chuyên viên) trả bản `tri-thuc` đang mở của mục (`nhap`, `tra-ve`, `cho-duyet`) nếu `drafted_by` là người gọi, trả 409 nếu bản đang mở là của người khác, và chỉ tạo bản mới khi chưa có bản nào. Từ bản đồ, trang mở `?soan=<id>&dieu=<slug/dieu-n,…>` với các Điều ở cột «Nay là»; `web/lib/mappedArticles.js` bỏ phần sai mẫu, giữ tối đa 10 Điều và đọc `/id/law/…` của từng Điều (Điều không có trong kho không được liệt kê). Khối «Điều đối chiếu» chỉ thêm căn cứ khi chuyên viên bấm; phép kiểm lúc trình vẫn theo ngày thật.

## Chốt chặn hiệu lực, sổ bằng chứng và trang `/nguon`

Luật có thể nằm trong kho trước ngày hiệu lực (Luật Hộ tịch 03/2026/QH16, từ 01/3/2027) hoặc có ngày cuối còn hiệu lực. `app/server/lawTime.js` có ba hàm thuần, đều nhận ngày dạng `YYYY-MM-DD` làm tham số: `inForce(effectiveFrom, today)` chỉ xét ngày bắt đầu (thiếu ngày thì coi là đang hiệu lực); `lawInForce(law, today)` đúng khi `effective_from <= today <= effective_to`, thiếu đầu nào thì đầu đó mở (`api.laws.effective_to`, migration `010_law_validity.sql`, thiếu cột ở bản đệm cũ đọc như không có ngày cuối); `lawStatus(law, today)` trả `expired`, `pending` hoặc `ok`, và `expired` được xét trước `pending`. `todayVN` là ngày hôm nay theo giờ Việt Nam từ đồng hồ máy chủ; khi người dùng chọn «Xem như ngày» thì ngày đó (`asOf`, mục «Luật theo thời gian») thay `todayVN` ở mọi nơi dưới đây. Nơi dùng: `rag.retrieve` dùng `lawInForce` để bỏ đoạn của điều luật không còn hay chưa hiệu lực trước khi cắt lấy k đoạn (nên trợ lý không trích nó; lọc ở mã vì `match_chunks` đã lấy dư gấp ba lần, không có migration), và cùng bộ lọc áp cho mục tri thức và đích của bước đi theo liên kết; `GET /api/designer/articles` cũng dùng `lawInForce` để không liệt kê điều của luật đó; `citationStatus` (`designer.js`) dùng `lawStatus` và trả theo thứ tự ưu tiên `missing`, `replaced`, `expired` (kèm `effectiveTo`), `pending` (kèm `effectiveFrom`), `ok`. `pending` và `expired` chỉ cảnh báo ở Xưởng, không chặn lưu. Điều luật ở `/id/law/...` mang `validFrom` và `validThrough` (`ld.js`, `lawStatus`), và `/id/graph.jsonld` vẫn liệt kê mọi điều.

Dữ liệu để chứng minh nguồn nằm trong `app/data/` và chỉ đọc: `evidence/evidence.json` (tài liệu đã đọc, khẳng định kèm đoạn trích và mức kiểm, danh sách cần xác minh), `crosswalk/luat-ho-tich-2014-2026.json` (đối chiếu hai luật) và `qtnb/` (quy trình nội bộ TP.HCM theo QĐ 3424 và bảng so sánh 2.000635 giữa các tỉnh). `loadEvidence` (`app/server/evidence.js`) nạp và kiểm chúng một lần ở `buildApp`, trước khi lắng nghe: tệp sai hình dạng hoặc đoạn trích không phải đoạn con nguyên văn của điều luật trong kho thì máy chủ không khởi động. Mỗi `id` cần xác minh phải có tiêu đề trong `docs/du-lieu-can-xac-minh.md`; điều này do test `evidence.test.js` giữ, không phải máy chủ, vì ảnh Docker của ứng dụng không chứa `docs/`. Kết quả phục vụ ở `GET /public/evidence` (công khai, 60 lần mỗi phút). Trang `/nguon` (`app/web/app/(main)/nguon/page.js`, logic hiển thị ở `app/web/lib/evidence.js`) là trang công khai đọc từ đó; bốn phần Bằng chứng, Đối chiếu, Quy trình nội bộ và Cần xác minh nằm trong các thẻ của trang từng nguồn (`/nguon?id=…&tab=…`, `app/web/lib/sources.js` quyết định nguồn nào có thẻ nào). Ba mức kiểm là `khop-van-ban-goc`, `cac-nguon-lech-nhau` và `chua-doi-chieu-duoc`; không có mức nào gọi là «đã thẩm định». Dữ liệu `qtnb/` chỉ để hiển thị: Xưởng và Flowable không đọc nó.

Cổng ở trang `/` (`app/web/app/(main)/page.js`) chỉ đọc tuyến công khai: `/public/instance`, `/public/services` và `/public/areas`. Trang cần vai (Hàng việc, Chờ duyệt, Kho tri thức, Xưởng, Điều hành, Truy cập AI) mời đăng nhập hoặc báo thiếu vai thay vì báo không tìm thấy (`pathGate` trong `app/web/lib/nav.js`).

Trạng thái hệ thống phục vụ ở `GET /public/status` (công khai, 60 lần mỗi phút; `app/server/status.js`); hiện chưa có trang web nào hiển thị nó. Máy chủ hỏi mười dịch vụ song song, mỗi dịch vụ hạn 2 giây: cơ sở dữ liệu (một lần đọc qua gateway), Keycloak (đăng nhập), OpenBao (`/v1/sys/health`, chỉ 200 khi đã mở khoá), Flowable (qua gateway), kho tệp (HEAD bucket đã ký), mô hình AI (`LLM_URL/models`), ASR, TTS, OCR và cổng MCP. Kết quả giữ 30 giây và các lượt gọi đến cùng lúc dùng chung một lần kiểm, nên lưu lượng không nhân số lần hỏi. Dịch vụ tắt có chủ ý (`LLM_ENABLED=false`, `VOICE_ENABLED=false`, `OCR_ENABLED=false`) là `off` và không bị hỏi; còn lại là `up` hoặc `down`. Câu trả lời chỉ có tên và trạng thái, không có địa chỉ, phiên bản hay nội dung lỗi.

## Luật theo thời gian

Phần này nằm ở Tầng 2, trong BFF. Tầng 1 không đổi.

**Migration** `010_law_validity.sql`: `api.laws.effective_to date`, ngày cuối còn hiệu lực, null là chưa có ngày hết. `017_service_versions.sql`: `api.service_versions`, mỗi thủ tục đã duyệt một bản theo ngày hiệu lực, để «Xem như ngày» trả lời theo bản của ngày đó.

**Các mô-đun.**

| Mô-đun | Việc |
|---|---|
| `asOf.js` (và `web/lib/asOf.js`, kiểm tương đương bằng test) | `parseAsOf(value, now)`: ngày hợp lệ trong [2020-01-01, 2040-12-31], trống thì `todayVN`, sai thì 400 |
| `quoteCheck.js` | Máy kiểm nguyên văn: `checkQuotes` giữ các đích có đoạn trích nguyên văn trong điều luật, `quoteIn(quote, text, {minChars})` trả `{ok, span}` (đoạn dưới 20 ký tự không tính); dùng cho quy tắc, bản thảo tri thức và Đọc tài liệu |
| `lawMapping.js` | `mapArticle`: AI ghép một điều cũ sang điều của luật mới; mọi đoạn trích đi qua `checkQuotes`. Hiện chỉ `scripts/eval-law-mapping.mjs` gọi nó |
| `lawImpact.js` | `lawChangeImpact`: ghép luật cũ với luật mới (ngày cuối của luật cũ cộng một ngày bằng ngày bắt đầu của luật mới, hoặc cặp trong bảng đối chiếu) rồi đếm thủ tục, quy tắc và mục tri thức trích điều của luật cũ; phục vụ ô «Luật thay đổi» của Điều hành |
| `versions.js` | `versionAt`: bản thủ tục có hiệu lực ngày `asOf`; `promoteDueVersions`: mỗi giờ đưa bản đến hạn thành bản đang dùng (chỉ khi JSON-LD khác bản hiện hành) |

## Xưởng thủ tục và quy tắc

Trang `/thiet-ke` (Chuyên viên làm mọi việc; Lãnh đạo Sở chỉ xem, các tuyến ghi dùng `cvOnly`). Trang mở bằng danh sách thủ tục (`ServiceList.js`: tìm, lọc theo trạng thái máy chủ trả cho mỗi dòng, «Thử với tài liệu mẫu»). Mở một thủ tục là vào **bảng rà một cột**: `BoardHeader.js` (tên, «mã · trạng thái», lý do trả về, «Còn N việc trước khi trình» và nút «Trình duyệt» duy nhất) và `Board.js` (năm thẻ Thông tin, Giấy tờ và tờ khai, Quy tắc, Quy trình, Chạy thử, mỗi thẻ một trạng thái bằng biểu tượng và chữ). Trạng thái thẻ là phép tính thuần của `app/web/lib/board.js` (`cardState`, `todoItems`) từ bản nháp, kết quả `GET /api/designer/services/:code/check`, những gì mỗi phần báo lên và các bước trợ lý đang chạy hoặc lỗi; việc còn lại chỉ gồm lý do máy kiểm chặn và phần AI đã điền chưa rà. Thẻ trợ lý đang làm hay làm lỗi không tự tính là việc còn lại (nút trình bị khoá riêng khi lượt trợ lý đang chạy một việc, hay đang chờ chính người xem trả lời), thẻ chỉ «Chưa có quy tắc» hay «Chưa có quy trình» không khoá nút trình. Mỗi phần mở ở màn riêng (`PartScreen.js`, nút «← Bảng rà»); các phần vẫn gắn sẵn và chỉ ẩn, nên việc phác chạy tiếp khi đổi màn. Màn đang mở nằm trên địa chỉ `?ma=<mã>&phan=<phần>` (`urlFor`, `screenFromUrl`): tải lại trang về đúng màn, phím Back về bảng rà. Bản đang chờ Lãnh đạo Sở duyệt chỉ đọc. Các phần:

- **Màn trợ lý** (`agent/AgentScreen.js`, `agent/AgentChat.js`, `agent/useAgentRun.js`; không còn màn «Bắt đầu»): thủ tục mới mở với lời chào của trợ lý; cán bộ gõ mã và thả tệp vào khung chat, trang tra mã (`GET /api/designer/lookup/:code`, 30 lần mỗi phút mỗi người), hỏi tên và nơi nộp khi mã ngoài danh mục (404), rồi tạo một lượt chạy phía máy chủ (mục «Agent của Xưởng») và theo dõi nó qua SSE. Bản mẫu `2.000635` đã có bản nháp thì hỏi «Mở bản đang làm» hay «Làm lại từ đầu» (`POST /api/designer/services/:code/reset`). Mỗi việc của lượt là một thẻ; việc nào xong thì trang đọc lại phần nó ghi (`reloadsFor` trong `lib/agentRun.js`; một loạt việc xong cùng lúc chỉ tốn một lần đọc đang chạy và một lần sau đó, `lib/coalesce.js`). Trợ lý không áp dụng gì thay cán bộ; thẻ của phần AI đã điền hiện «AI đã điền, cần rà» cho tới khi cán bộ rà xong.
- **Thông tin:** thông tin chung, nơi nộp, căn cứ chọn từ kho điều luật (`GET /api/designer/articles`, theo «Xem như ngày»).
- **Giấy tờ và tờ khai:** danh sách giấy tờ (mỗi giấy chọn một loại trong `doc-types.json`, nên quy tắc tham chiếu được) và trường tờ khai; lần trợ lý đọc mẫu tờ khai (mục «Đọc tài liệu») tự mở ở tab «Tờ khai» khi cán bộ mở thủ tục (đóng dở thì nút «Rà tiếp» mở lại), cán bộ rà từng ô rồi trường tờ khai được điền.
- **Quy tắc** (`RulesTab.js`, `components/so/RuleEditor.js`): sự kiện hoàn cảnh (câu hỏi hiển thị và các lựa chọn, chính là nguồn của hỏi lại), quy tắc NẾU/THÌ, căn cứ bắt buộc (điều khoản và đoạn trích; chip «Khớp nguyên văn» sau khi `POST /api/rules/:code/check` kiểm đoạn trích), đề xuất của trợ lý từ điều luật (việc `de_xuat_quy_tac` của lượt trợ lý; đề xuất được dựng lại từ khoá cho phép, không qua `validateRuleSet` thì bị bỏ; đường `POST /api/rules/:code/suggest` vẫn còn nhưng trang không gọi), và «Thử hoàn cảnh» (`POST /api/rules/:code/try`, gọi đúng `evaluateChecklist`).
- **Quy trình:** các bước người dân thấy (`x:steps`: thêm, xoá, sửa, kéo thả sắp xếp bằng SortableJS) và mục "Phác quy trình" bên dưới.
- **Chạy thử** (`TrialStep.js`, mục «Chạy thử» bên dưới): chạy quy trình đang soạn trên Flowable với bộ hồ sơ mẫu hoặc tệp cán bộ thả. Không bắt buộc.
- **Trình duyệt** (đầu bảng rà, `BoardHeader.js`): việc còn lại và lỗi của máy kiểm trỏ về đúng phần (theo `part` máy chủ trả); nút «Trình duyệt» mở câu xác nhận «Trình gói thủ tục cho Lãnh đạo Sở?» ngay dưới nút, kèm ô «Ngày hiệu lực của cả gói» (để trống là ngày duyệt; áp cho cả gói), rồi trình thủ tục, quy tắc và quy trình thành **một gói** ([ADR 0036](adr/0036-goi-duyet-thu-tuc.md)): Lãnh đạo Sở duyệt hoặc trả cả gói như một thẻ ở `/so/duyet`. Không còn xuất bản thẳng.
- **Bìa gập vào khay** (`desk/Cover.js`, phần tính ở `web/lib/foldTray.js`): sau khi máy chủ nhận gói, một bản sao `aria-hidden` của đầu bìa chạy bằng Web Animations trong 400 ms về mục «Chờ duyệt» ở thanh bên, nếu không thấy thì về «Quay lại danh sách», không thấy cả hai thì mờ tại chỗ; bản sao được gỡ khi xong hoặc khi rời trang, trang thật không chờ. Lỗi khi trình hoặc `prefers-reduced-motion: reduce` thì không có bản sao.

**Tự lưu.** Thay đổi tự lưu thành bản nháp sau một khoảng nghỉ (`useAutosave`, `nextSave`); thủ tục mới chỉ tự lưu khi có mã hợp lệ, tên và nơi nộp (`autosaveReady`), và không tự lưu khi một việc của trợ lý đang ghi phần đó hay khi lượt trợ lý đang tạo thủ tục (`draftHeld`). Lưu xong mới trình được: mọi lần tự lưu hoàn tất trước khi gói được kiểm và gửi. Bản thảo đang chờ duyệt không sửa được. Quy tắc của thủ tục khi được duyệt vào `api.service_rules`; trang thủ tục công khai hiện chúng thành lời («Quy tắc đã duyệt») qua `GET /public/services/:code/facts`, không lộ mã quy tắc. Quy tắc ban đầu nằm ở `app/data/rules/` và được nạp như thủ tục (bỏ qua thủ tục đã sửa ở Xưởng); hiện chỉ 1.004873 có bộ quy tắc.

**Hai vai của Sở.** Realm có hai vai nghiệp vụ: `chuyen-vien-so` (soạn trả lời, quy tắc, thủ tục) và `lanh-dao-so` (duyệt, điều hành, truy cập AI). `app/server/roles.js` export ba cổng dạng `preHandler`, dùng là `{ preHandler: staffAny }`: `staffAny`, `cvOnly` và `ldOnly`. Vai không đủ nhận 403 «Tài khoản không có quyền này». `server/routes/roles.test.js` gom mọi tuyến bằng hook `onRoute` và kiểm bảng tuyến với cổng của Xưởng (`/api/designer`) và của MCP (`/api/mcp/`); các tuyến câu hỏi, bản thảo, quy tắc, kho tri thức và điều hành dùng cùng ba cổng.

## Agent của Xưởng

«Trợ lý dựng thủ tục» chạy phía máy chủ theo một kịch bản cố định và ghi lại từng việc ([ADR 0040](adr/0040-agent-theo-kich-ban.md)). Trang `/thiet-ke` dùng nó qua màn trợ lý (mục «Xưởng thủ tục và quy tắc»).

**Thư mục `app/server/agent/`:**

| Tệp | Việc |
|---|---|
| `registry.js` | Nạp kỹ năng và khai báo công cụ, agent; khai sai (công cụ hay kỹ năng không có, bước ngoài quyền) thì lỗi ngay khi nạp |
| `agents/dung-thu-tuc.js` | Agent `dung-thu-tuc`: công cụ được cấp, kỹ năng được nạp, kịch bản |
| `skills/<tên>/SKILL.md` | Tám kỹ năng; sự kiện `step.start` ghi tên và SHA-256 của tệp |
| `tools/*.js` | Mười hai công cụ; phần lớn bọc hàm Xưởng sẵn có, riêng luật tự sửa (`autoFix` của `tu_sua_cau_truc`) và bộ tìm căn cứ (`findCitations` của `trich_can_cu`) là mã mới |
| `script.js` | Bộ điều phối: bắt đầu, trả lời câu hỏi, thử lại một bước, câu chat sau lượt |
| `say.js` | Ghép chữ `say` từ mẫu câu của kỹ năng; không gọi mô hình |
| `runStore.js` | Lượt chạy và sự kiện: ghi cơ sở dữ liệu trước, phát sau; phát lại rồi theo dõi |
| `files.js` | Tệp của lượt trong bộ nhớ BFF |

**Công cụ** (quyền `read` không ghi bản nháp hay đề xuất, `suggest` ghi đề xuất, `draft` ghi bản nháp; cột «Ghi gì» nêu đủ mọi thứ được ghi):

| Công cụ | Quyền | Ghi gì |
|---|---|---|
| `tra_ma_thu_tuc` | `draft` | Mã chưa có dòng: tạo dòng `api.services` nháp từ ảnh chụp đi kèm, hoặc từ tên và nơi nộp được nhập. Mã đã có: không ghi |
| `doc_to_khai` | `suggest` | Tệp gốc vào SeaweedFS, lần đọc vào `api.service_readings` (thay lần đọc chưa áp dụng trước của người đó) |
| `trich_giay_to` | `suggest` | Lần đọc kiểu `papers` vào `api.service_readings` (thay lần đọc `papers` chưa áp dụng trước của người đó); không có giấy nào thì không ghi gì |
| `trich_can_cu` | `read` | Dòng chữ của tệp có căn cứ khớp kho điều luật vào `api.workflow_sources`, để hiện lại câu gốc |
| `tra_dieu_luat` | `read` | Không |
| `phac_quy_trinh` | `draft` | Dòng chữ các tệp vào `api.workflow_sources`, bản nháp `quy-trinh` |
| `sua_quy_trinh` | `draft` | Bản nháp `quy-trinh`; không ghi khi không bước nào đổi |
| `kiem_cau_truc` | `read` | Không |
| `tu_sua_cau_truc` | `draft` | Bản nháp `quy-trinh`, chỉ khi có chỗ sửa được bằng luật |
| `phac_buoc_nguoi_dan` | `suggest` | Lần đọc kiểu `steps` (từ quy trình, tờ khai và giấy tờ của bản nháp, không có tệp) vào `api.service_readings`, thay lần đọc `steps` chưa áp dụng trước của người đó |
| `de_xuat_quy_tac` | `suggest` | `api.rule_suggestions`, tối đa 3 Điều |
| `kiem_goi` | `read` | Không |

Không công cụ nào trình hay duyệt gói, ghi `api.service_rules` hay `api.service_workflows`. Thủ tục có phần đang chờ duyệt thì không tạo được lượt, và các công cụ ghi bản nháp hay đề xuất kiểm lại trước khi ghi. `phac_quy_trinh` và `sua_quy_trinh` không ghi đè bản nháp đã đổi trong lúc mô hình chạy.

**Kịch bản.** `tra_ma_thu_tuc` chạy trước. Sau nó, song song: `doc_to_khai` (tệp «Mẫu tờ khai» đầu tiên), `trich_giay_to` (tệp «Quy trình nội bộ», không có thì «Quyết định công bố»), `trich_can_cu` (các tệp «Quyết định công bố») rồi `tra_dieu_luat` rồi `de_xuat_quy_tac` (3 Điều đầu), và `phac_quy_trinh` (các tệp «Quy trình nội bộ») rồi `kiem_cau_truc`, `tu_sua_cau_truc`, `kiem_lai_cau_truc` (bước kiểm thứ hai, cùng công cụ `kiem_cau_truc`) rồi `phac_buoc_nguoi_dan`. `kiem_goi` chạy cuối, cả khi bước trước lỗi. Bước thiếu đầu vào bị bỏ qua (`step.skip` với `because` là `khong-co-tep`, `khong-co-can-cu` hoặc `khong-co-quy-trinh`); ở chế độ `missing`, bước làm phần đã có cũng bị bỏ qua (`da-co`); bước lỗi thì các bước chờ nó bị bỏ qua với `because` là mã bước lỗi. Khi có tệp «Quy trình nội bộ» mà thủ tục đã có quy trình đang soạn, lượt hỏi (`ask`) và chờ: `full` («Phác lại từ đầu») hoặc `missing` («Làm phần còn thiếu»).

Trong một lượt, các bước gọi mô hình (`doc_to_khai`, `trich_giay_to`, `phac_quy_trinh`, `sua_quy_trinh`, `phac_buoc_nguoi_dan`, `de_xuat_quy_tac`) chạy lần lượt từng bước, vì mô hình cục bộ phục vụ một lời gọi mỗi lúc và lời gọi xếp hàng quá `LLM_MAX_WAIT_SECONDS` giây (mặc định 30) thì lỗi «Hệ thống đang bận». Bước đang chờ mô hình chưa ghi `step.start`; các bước chờ được mô hình theo thứ tự kịch bản; bước lỗi trả mô hình cho bước sau; huỷ lúc đang chờ thì bước đó không bắt đầu. Các bước không gọi mô hình vẫn chạy song song, và thứ tự phụ thuộc không đổi. Luật này áp cho cả lần thử lại và câu chat sau lượt, nhưng chỉ trong một lượt: lượt khác hay người khác dùng cùng mô hình vẫn có thể làm một bước lỗi vì mô hình đang bận (bấm «Thử lại»).

`tu_sua_cau_truc` áp bốn luật cố định, theo thứ tự: bỏ mũi tên trỏ tới bước không có, chọn bước bắt đầu, đổi bước cụt duy nhất thành kết thúc, hoặc thêm bước «Kết thúc» cho nhiều bước cụt (không thêm khi quy trình đã đủ 40 bước). Luật chọn bước bắt đầu chỉ xét bước đầu tiên không có mũi tên vào, và không đổi gì khi bước đó là bước AI, bước kết thúc, cổng người chốt hay bước rẽ nhánh. Hai luật về bước kết thúc chỉ áp khi quy trình chưa có bước kết thúc nào; bước cụt duy nhất không được đổi thành kết thúc khi nó là bước bắt đầu, bước AI hay cổng mà một bước AI dẫn thẳng tới. Sửa xong vẫn có thể còn hay sinh lỗi khác (bỏ mũi tên hỏng có thể để một bước rẽ nhánh chỉ còn một nhánh); `kiem_lai_cau_truc` báo các lỗi đó. Bước được sửa phải rà lại.

**Luồng sự kiện.**

```
Trình duyệt                        BFF                                      PostgreSQL
 POST …/agent/files  ──────────▶  giữ tệp trong bộ nhớ
 POST …/agent/runs   ──────────▶  tạo lượt (chay), trả 202 ─────────────▶ api.agent_runs
                                  script.js ── mỗi sự kiện ─────────────▶ api.agent_events
 GET …/events        ◀── SSE ───  phát lại từ DB, rồi sự kiện vừa ghi
```

| `type` | `data` |
|---|---|
| `run.start` | `agent`, `script`, `model`, `provider`, `files` (`id`, `name`, `label`, `sha256`), `input`, `mode?` |
| `say` | `key`, `text` |
| `ask`, `answer` | Câu hỏi và các lựa chọn; lựa chọn của người, hoặc câu chat (`id: "message"`, `prompt`) |
| `step.start`, `step.progress` | `step`, `tool`, `skills`; `step`, `text` |
| `step.done` | `step`, `summary`, `data` (đủ giá trị đề xuất), `sources` (`{ sha256, line }`, `{ sha256 }` hoặc `{ article }`), `fix` nếu có, `ms` |
| `step.error`, `step.skip` | `step`, `code`, `message`, `hint`; `step`, `because` |
| `run.done` | `todo`: việc còn lại trước khi trình, mỗi việc `{ kind, part, message, pending? }` (`pending: true` là đề xuất AI người chạy chưa rà), hoặc `null` khi `kiem_goi` không chạy được |
| `run.error`, `run.cancel` | `code` (và `message` nếu có); rỗng |

Trạng thái lượt: `chay`, `cho` (chờ trả lời), `xong`, `loi`, `huy`. Mỗi dòng SSE có `id` là `seq`, `event` là `type`, và `data` là cả sự kiện `{ seq, at, type, data }`; `: ping` mỗi 15 giây. Máy chủ đóng dòng khi sự kiện cuối là `run.done`, `run.error`, `run.cancel` hay `ask`, hoặc khi phát lại xong mà lượt ở `xong`, `loi`, `huy`, `cho`.

**Hợp đồng cho trang theo dõi** (đợt G3 dùng):

- Sau `run.cancel`, một `step.start` có thể không có `step.done`, `step.error` hay `step.skip`: coi bước đó là đã dừng.
- Dòng đóng ở `ask` và ở `run.done` của lần chạy trước, nên sau mỗi 202 của `answer`, `retry` hay `messages` trang mở lại dòng với `Last-Event-ID` là `seq` cuối đã nhận. Người mở dòng trong khoảng từ lúc lượt được nhận lại tới sự kiện đầu của lần chạy mới bị đóng sớm (sự kiện cuối khi đó vẫn là `run.done` cũ), nên trang mở lại lần nữa.
- `run.done.todo` có thể là `null`; mỗi mục có dạng `{ kind, part, message, pending? }`. Riêng 422 của `POST /api/designer/services/:code/submit` vẫn trả danh sách chuỗi, chưa có `part`.
- Tệp hết hạn giữ không thay được khi thử lại: phải tạo lượt mới với tệp thả lại.

**Bảng** (migration `034_agent_runs.sql`, chỉ `app_service`, `app_user` không có quyền): `api.agent_runs` (mã thủ tục, agent, người chạy, trạng thái, mô hình, nhà cung cấp, `files` chỉ gồm tên, mã băm, nhãn; `prompt`, `bundle`, giờ bắt đầu và kết thúc) và `api.agent_events` (`run_id`, `seq`, `at`, `type`, `data`; khoá chính `(run_id, seq)`). Hàm `api.prune_agent_runs(p_days)` xoá lượt cũ hơn `p_days` ngày không gắn gói, lúc BFF khởi động và mỗi 24 giờ. Trình gói thành công thì `bundles.js` gắn mã gói vào lượt mới nhất của người trình cho thủ tục đó nếu lượt chưa có gói. Lúc khởi động, lượt còn `chay` hay `cho` thành `loi` (`run.error` mã `bff-restart`); tới khi xong việc này, các đường tạo và điều khiển lượt (tạo lượt, `answer`, `retry`, `messages`, `cancel`) trả 503; đường tải tệp không bị chặn.

**Đường dẫn** (`routes/agentRuns.js`). Đọc: cả hai vai Sở, mọi lượt của mọi người. Ghi: `chuyen-vien-so`; `answer`, `retry`, `messages`, `cancel` chỉ người tạo lượt.

| Đường | Việc | Lần mỗi phút mỗi người |
|---|---|---|
| `GET /api/agents`, `GET /api/agents/skills/:name` | Agent, công cụ, kỹ năng; nội dung và mã băm một kỹ năng | Không đặt riêng |
| `POST /api/designer/agent/files` | Thân PDF hoặc DOCX tối đa 10 MiB, header `x-file-label` (`to-khai`, `quy-trinh`, `quyet-dinh`) và `x-file-name`; trả `{ id, name, label }` | 20 |
| `POST /api/designer/services/:code/agent/runs` | `{ prompt, name?, jurisdiction?, files?: [{ id }] }` (câu 1 đến 500 ký tự, tối đa 5 tệp); 202 `{ runId }`; 400 khi mã không có trong ảnh chụp quốc gia, chưa có dòng `api.services`, và thiếu `name` hay `jurisdiction` (không ghi gì); 409 khi người này còn lượt `chay` hay `cho` cho thủ tục, hoặc có phần chờ duyệt | 6 |
| `GET /api/designer/services/:code/agent/runs?limit=` | Lượt mới nhất trước, mặc định 5, tối đa 50 | 60 |
| `GET /api/designer/agent/runs/:id/events` | SSE; nối lại bằng `Last-Event-ID` hoặc `?after=` | 60 |
| `POST …/runs/:id/answer` | `{ choice }`, lượt đang `cho`; 202 | 20 |
| `POST …/runs/:id/retry` | `{ step }`, lượt `xong` hoặc `loi`: chạy lại bước lỗi (hay bước dở dang của lượt mất khi khởi động lại), các bước chờ nó, các bước cùng phần mà lượt chưa tới, rồi `kiem_goi`; 409 khi phác lại sẽ đè quy trình đang soạn có bước mà người chạy chưa đồng ý trong lượt này; 202 | 6 |
| `POST …/runs/:id/messages` | `{ prompt }`, lượt `xong` hoặc `loi`: sửa quy trình theo câu đó rồi kiểm lại; 202 | 6 |
| `POST …/runs/:id/cancel` | Huỷ lượt đang chạy hoặc đang chờ; 202 | 20 |

## Điều hành

`GET /api/dashboard?days=` (7 hoặc 30 ngày; hàm SQL `api.dashboard_stats(days)`, ngày tính theo giờ Việt Nam) gom từ `api.usage_events` (loại sự kiện, thủ tục, phường, thời điểm, kết quả; không có nội dung câu hỏi) và `api.questions`: câu hỏi theo ngày, tỉ lệ trả lời ngay, không có căn cứ và chuyển cán bộ, câu đang chờ và quá hạn, phiếu đã lập và tỉ lệ có dùng ảnh (đếm lượt đọc giấy trong ±1 giờ quanh lúc lập phiếu), năm thủ tục và năm phường được hỏi nhiều nhất, thủ tục chưa có quy tắc (`coverage`). `GET /api/dashboard/law-changes` trả bảng tác động. Mọi con số bấm vào ra danh sách nguồn. Nút «Đối soát» gọi `POST /api/ledger/verify`. Trang `/so/dieu-hanh` vẽ biểu đồ bằng SVG thuần (`components/so/LineChart.js`, `BarList.js`, `Kpi.js`).

## Chạy thử

Bước «Chạy thử» của Xưởng ([ADR 0038](adr/0038-chay-thu-tren-flowable.md)). Quy trình đang soạn được sinh thành BPMN, triển khai lên Flowable thật và chạy; Flowable giữ trạng thái và đường đi, BFF chạy việc AI.

- **Sinh BPMN** (`toBpmn.js`, hàm thuần): mọi bước trừ `start` và `end` là user task `t-<id bước>`; bước có nhiều lối ra đi qua cổng rẽ nhánh theo biến `branch`; vòng quay lại là dòng chảy ngược. Khoá quy trình `thu-<mã>`; tên deployment `<khoá>-<16 ký tự sha256 của XML>` nên XML trùng thì không triển khai lại. Định nghĩa cũ không bị xoá.
- **Điều phối** (`trialRun.js`, `trialJobs.js`): đọc task đang mở, chạy việc AI (`doc-giay`, `doi-chieu`, `soan`; mỗi việc tối đa 5 phút, lỗi hoặc quá hạn chỉ ghi dòng nhật ký lỗi), cho bước người thường đi qua ngay và dừng ở `gate` hoặc `decision` chờ cán bộ chọn nhánh. Hai lần chọn cùng lúc: chỉ một lần hoàn thành task, lần sau nhận 409 «Lượt chạy đang bận».
- **Nguồn:** `trialSources`: thủ tục `services.draft ?? jsonld`, quy tắc là bản thảo `quy-tac` mở (`nhap`, `tra-ve`) hoặc `service_rules.body`, quy trình cũng vậy với `quy-trinh` và `service_workflows.body`. Quy trình thiếu hoặc `structureErrors` khác rỗng thì 409 «Quy trình chưa chạy được: …».
- **Đường dẫn** (`routes/trial.js`, cả hai vai Sở): `GET /api/designer/trial-samples` (các bộ hồ sơ mẫu kèm sự kiện hoàn cảnh), `POST /api/designer/trial-files` (đưa một tệp thả vào bộ nhớ, trả `id`), `GET /api/designer/services/:code/trials/source` (`{ luong, luongHash, facts }`, đúng thứ một lượt chạy bây giờ sẽ dùng), `POST …/trials` (bắt đầu, trả 202 và `id`), `GET …/trials/latest` (lượt `xong` gần nhất), `GET /api/designer/trials/:id`, `POST /api/designer/trials/:id/choose` và `DELETE /api/designer/trials/:id` (bỏ lượt). Chỉ người bắt đầu lượt được chọn nhánh hoặc bỏ lượt.
- **Lưu:** `api.trial_runs` (migration `031_trial_runs.sql`): `ref`, `luong_hash` (`contentHash` của `body` đã chạy), `status` (`dang-chay`, `xong`, `bo`), nhật ký và kết quả ở `state` và `result`. Không có nội dung tệp. Tệp cán bộ thả chỉ ở `Map` trong bộ nhớ BFF (`trialFiles`, tối đa 5, xoá khi lượt kết thúc, bị bỏ hoặc quá `TRIAL_MAX_AGE_MINUTES`); tên tệp ghi thành «Tệp N». Lượt có tệp thả chỉ dùng mô hình cục bộ. Việc quét (`sweepTrials`, mỗi 10 phút) bỏ lượt quá tuổi, xoá instance Flowable trước khi ghi `bo`; lượt `dang-chay` mà `Map` không còn giữ tệp (BFF đã khởi động lại) được `GET …/trials/:id` trả là `bo`.
- **Trình bày** (`app/web/lib/trialView.js`, `TrialStep.js`): trình duyệt hỏi `GET …/trials/:id` mỗi 1 giây và phát lại nhật ký theo đồng hồ «giờ làm việc» (1 giờ làm việc = 1 giây; tạm dừng, ×1/×5 chỉ ở trình duyệt). Bảng rà so `luongHash` của lượt `xong` gần nhất với bản quy trình sẽ trình; khác hoặc chưa có thì hiện «Chưa chạy thử bản quy trình này».

## Phác quy trình

Bước «Quy trình» của Xưởng ([ADR 0035](adr/0035-phac-quy-trinh.md)). Cùng bộ rút chữ với «Đọc tài liệu», khác ở chỗ AI trả cả một đồ thị bước và có hai nhà cung cấp.

- **Đường dẫn** (`routes/workflow.js`, chỉ `chuyen-vien-so` ghi): `POST /api/designer/services/:code/workflow/sources` (thân tệp thô, lưu dòng chữ vào `api.workflow_sources`, trả `sha256`), `GET …/workflow` (bản đã duyệt và bản thảo đang mở) và `GET /api/designer/workflow/sources/:sha256` (các dòng chữ đã lưu, cho bảng bên; mọi vai của Sở đọc được). Phác và sửa quy trình không có đường HTTP riêng: hai công cụ `phac_quy_trinh` và `sua_quy_trinh` của agent (mục «Agent của Xưởng») gọi thẳng `sketch` và `revise` của `workflowSketch.js`.
- **Phác** (`workflowSketch.js`, `luong.js`): mỗi dòng qua `redact()` rồi tới `sketchChat` (`agent.js`): Claude qua `anthropicStream` (`llmAnthropic.js`) khi `LLM_PROVIDER=anthropic`, có khoá và còn lượt trong ngày; ngược lại, hoặc khi Claude lỗi (kể cả giữa chừng, lúc đó các bước đã nhận bị bỏ và `onReset` được gọi), chạy Ollama qua `readerChat`. Máy chủ tách từng bước bằng `createItemScanner`, kiểm câu trích (`quoteSpan`), kiểm vai có trong dòng gốc, đọc thời gian từ dòng gốc, gộp vai trùng tên, bỏ cạnh trỏ tới bước không có rồi báo lỗi cấu trúc (`structureErrors`). Giới hạn đầu vào: `sketchConfig` (`SKETCH_MAX_CHARS` hoặc `READER_MAX_CHARS`).
- **Bản thảo:** loại `quy-trinh` trong `api.drafts` (chỉ mục duy nhất một phần: một bản mở cho mỗi thủ tục), cùng vòng `duyet-ban-thao` và các route `/api/drafts/*`. `drafts.js` đọc lại số thời gian của bước đã sửa bằng `parseTime` và, lúc gửi duyệt và lúc duyệt, kiểm mỗi câu trích có trong tài liệu đã lưu ở đúng dòng ghi. Hàm SQL `api.approve_draft` ghi bản đã duyệt vào `api.service_workflows` và một dòng sổ.
- **Vẽ:** `app/web/lib/luongLayout.js` (xếp bậc thang, hàm thuần; [ADR 0037](adr/0037-buoc-ai-va-cong-nguoi-chot.md)), `luongView.js` (số liệu hiển thị) và `Workflow*.js` trong `app/web/app/(so)/thiet-ke/`, SVG thuần; bảng bên và hàng việc của Lãnh đạo (`so/duyet`) hiện câu gốc từ các dòng đã lưu. `web/` và `server/` không import nhau nên bộ giảm trạng thái của tab có bản riêng của phép bỏ-và-nối bước.
- **Dữ liệu `luong` (ADR 0037):** `kind` ∈ `start | task | decision | end | ai | gate`; bước `ai` có `does` ∈ `doc-giay | doi-chieu | soan` (danh mục `AI_TASKS`, `hours` và `days` là `null`), nằm ở làn `tro-ly-ai` («Trợ lý AI», màu 6) và dẫn thẳng tới một `gate` (1 đến 4 nhánh, nhiều nhánh thì có nhãn). `structureErrors` kiểm các luật đó. Bố cục bậc thang: tối đa 4 ô một hàng, cạnh cong quanh ô; tải SVG/PNG mang cả dòng đầu, chú giải và chú thích; giờ viết dấu phẩy thập phân.
- **Đo:** `app/eval/workflow-sketch.mjs` (không chạy trong CI); một ca của `scripts/e2e.sh` chạy phần không cần mô hình (tải tệp, bản thảo dựng tay từ các dòng thật, giữ, gửi, từ chối câu giả, duyệt).

## Đọc tài liệu

Chuyên viên đưa một văn bản thủ tục (PDF hoặc Word) cho trợ lý của Xưởng để AI đề xuất các trường của tờ khai. Quyết định công nghệ và số đo: [ADR 0018](adr/0018-doc-tai-lieu.md).

```text
Công cụ doc_to_khai                 readForm (BFF)                         Ollama
 tệp của lượt ───────────────────▶ docText.js  (worker thread, 10 giây)
                                    pdfjs-dist / mammoth ──▶ dòng chữ + trang
                                    docReader.js ── prompt tờ khai ────────▶ /api/chat (stream, format=schema)
 step.progress ◀── onItem ──────── readerChecks.js ◀── từng mục hoàn chỉnh ──┘
                                    putFile nguon/<sha256>.<pdf|docx> ──▶ SeaweedFS
 step.done ◀────────────────────── lưu api.service_readings

Trình duyệt (tab «Tờ khai»)       BFF (Fastify)
 xác nhận / sửa / bỏ
 ──POST /apply──────────────────▶ kiểm lại bằng fieldErrors, trả kết quả, ghi vết
 ◀── trường đã dựng ───────────── (trang gộp vào bản nháp rồi lưu bằng PUT)
```

- **Rút chữ** (`docText.js`, `docTextWorker.js`): `pdfjs-dist` (PDF) và `mammoth` (Word, bỏ ảnh) chạy trong một `worker_threads` có hạn giờ (`EXTRACT_TIMEOUT_SECONDS`, 10 giây), tối đa `MAX_DOC_PAGES` trang và trần bộ nhớ `READER_MAX_MEMORY_MB` do tiến trình chính theo dõi. Tệp không có lớp chữ, có mật khẩu, quá trang, quá giờ hoặc hỏng bị từ chối với thông báo tiếng Việt kèm cách xử lý (`readErrors.js`). Chữ rút được quá `READER_MAX_CHARS` thì báo `too-long`, không cắt thầm lặng.
- **Gọi AI** (`readerLlm.js`, `docReader.js`): API gốc của Ollama (`/api/chat`, `OLLAMA_URL` hoặc `LLM_URL` bỏ `/v1`) vì cần `format` là JSON schema, `num_ctx` theo từng lần gọi (`READER_CONTEXT`, 8192) và dòng chảy từng đoạn. Một bộ phân tích tăng dần phát từng mục ngay khi đóng, nên tiến độ của bước đếm theo từng ô đã đọc. `think: false`, `temperature: 0.2`. Hàng đợi riêng (`READER_CONCURRENCY`, 1), tách khỏi hàng LLM của trợ lý, nhưng hai bên dùng chung một Ollama nên khi trợ lý đang trả lời thì lần đọc chờ sau nó.
- **Kiểm từng mục** (`readerChecks.js`, hàm thuần): đoạn trích có thật trong văn bản không (nguyên văn, ghép từ nhiều dòng, không thấy), nhãn có biểu thức không, nhãn tờ khai có trùng nhau không. Kết quả là các cờ đi kèm mục; mục sai không bao giờ được áp dụng im lặng.
- **Đường dẫn** (`routes/readings.js`): không có đường HTTP tạo lần đọc mới. Tệp tải lên qua `POST /api/designer/agent/files`, công cụ `doc_to_khai` gọi `readForm`, lỗi đọc thành `step.error` của lượt. `POST …/readings/:id/apply` dựng lại trường từ lần đọc đã lưu và các chỗ chuyên viên sửa, chạy `fieldErrors` (`designer.js`), rồi trả kết quả và ghi vết ai xác nhận lúc nào; **bản nháp do trang ghi** bằng `PUT` như mọi thao tác khác, máy chủ không tự ghi. `GET …/readings` liệt kê các lần đọc, `GET …/readings/:id` mở lại lần đọc chưa áp dụng, `POST …/readings/:id/dismiss` bỏ lần đọc đó và `GET /api/readings/:id/source` (cả hai vai Sở) tải lại tệp gốc từ SeaweedFS.
- **Lưu vết**: `api.service_readings` (`app/sql/008_service_readings.sql`) giữ tên và băm SHA-256 của tệp, các dòng chữ đã rút, các mục AI đề xuất và những gì chuyên viên đã áp dụng. Tệp gốc nằm ở SeaweedFS (`nguon/<sha256>.<pdf|docx>`), ghi trước khi ghi dòng này. Cột `service_readings.dismissed_at` đánh dấu lần đọc tờ khai bị bỏ (không xoá dòng), cột `service_readings.decisions` giữ quyết định đã chọn trên từng ô của lần đọc chưa áp dụng (`PUT …/readings/:id/decisions/:key`), cột `kind` nhận bốn giá trị: `flow`, `form` (tờ khai), `papers` (giấy tờ phải nộp, đọc từ tệp) và `steps` (các bước người dân thấy, từ văn bản trợ lý viết nên không có tệp, migration 038, cột thông tin tệp được để trống). Mỗi kiểu có đường rà riêng: `papers` áp vào `documentsRequired` của bản nháp, `steps` thay `x:steps`, và cả hai dùng cùng một cách quyết định từng mục như tờ khai. Còn `api.rule_suggestions` giữ đề xuất quy tắc chưa rà của từng người làm, để tải lại trang vẫn còn ([ADR 0039](adr/0039-luu-de-xuat-ai-chua-ra.md)).
- **Giao diện** (`app/web/app/(so)/thiet-ke/FormBook.js`, `CellBar.js`): tự mở khi thủ tục có một lần đọc chưa áp dụng («Rà tiếp» mở lại nếu đã đóng dở), bản gốc bên trái và bản người dân bên phải; mỗi quyết định lưu ngay, ô cuối quyết xong thì tự áp dụng; quy tắc trình bày ở mục «Tab "Tờ khai"» của `DESIGN.md`.

Chữ trong tài liệu là dữ liệu không đáng tin: prompt bảo mô hình không làm theo yêu cầu nằm trong văn bản, nhãn được kiểm biểu thức, và mọi giá trị đi vào bản nháp đều qua luật của máy chủ, không lấy thẳng từ yêu cầu.

## Địa chỉ công khai

URL trong mã QR của phiếu và gốc URI dữ liệu liên kết lấy từ `PUBLIC_URL` (mặc định `http://localhost:8000`), đọc ở mỗi lần dựng nên đổi `PUBLIC_URL` không cần dựng lại ảnh. Phiếu đã in giữ địa chỉ cũ. Đưa lên Internet (HTTPS, tên miền, Keycloak production) chưa nằm trong phạm vi hiện tại.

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
| [0010](adr/0010-thiet-ke-thu-tuc.md) | Trình thiết kế thủ tục (phần luồng Flowable đã được thay bởi 0025) |
| [0011](adr/0011-arm64-va-mo-hinh.md) | Chạy trên ARM64, chọn mô hình, số lượt gọi LLM đồng thời |
| [0012](adr/0012-nextjs.md) | Next.js xuất tĩnh cho giao diện, BFF giữ Fastify |
| [0013](adr/0013-goi-thu-tuc-mo.md) | Gói thủ tục mở (đã thay bởi 0025) |
| [0014](adr/0014-openbao.md) | OpenBao giữ bí mật, tự mở khoá, tự cấu hình (phần khoá ký và CA đã thu hẹp bởi 0025) |
| [0015](adr/0015-ky-pades.md) | Giấy kết quả ký PAdES (đã thay bởi 0025) |
| [0016](adr/0016-giong-noi-tai-cho.md) | Nhận và đọc giọng nói tiếng Việt chạy tại chỗ: Gipformer, VieNeu-TTS |
| [0017](adr/0017-nhan-vat-3d.md) | Nhân vật 3D (đã thay bởi 0025) |
| [0018](adr/0018-doc-tai-lieu.md) | Đọc tài liệu thủ tục (PDF, Word) bằng pdfjs-dist, mammoth và API gốc của Ollama |
| [0019](adr/0019-yeu-cau-phat-hanh-co-chu-ky.md) | Yêu cầu phát hành có chữ ký tới Nguồn quốc gia (đã thay bởi 0025) |
| [0020](adr/0020-giao-dien-moi.md) | Giao diện mới bằng CSS thuần theo lớp, Radix và Phosphor |
| [0021](adr/0021-mcp-cam-rut.md) | Cổng MCP cắm-rút bằng FastMCP Python: máy chủ tài nguyên OAuth, quyền theo tài khoản, thu hồi trong vài giây (bị thay một phần bởi 0045) |
| [0022](adr/0022-nhan-vat-rocketbox.md) | Nhân vật 3D Rocketbox (đã thay bởi 0025) |
| [0023](adr/0023-ocr-khoanh-vung.md) | Đọc chữ trên giấy tờ bằng Tesseract, khoanh vùng theo dòng |
| [0025](adr/0025-luong-moi.md) | Luồng mới: VNeGov đứng trước Cổng Dịch vụ công, bỏ nộp hồ sơ |
| [0026](adr/0026-tra-loi-dang-khoi.md) | Câu trả lời dạng khối, máy chủ đổ nội dung, tự hỏi lại |
| [0027](adr/0027-vong-tra-loi-flowable.md) | Vòng trả lời của Sở trên Flowable, bốn mắt chặn ở cơ sở dữ liệu |
| [0028](adr/0028-tri-thuc-json-ld.md) | Mục tri thức JSON-LD và sổ duyệt chỉ thêm |
| [0029](adr/0029-rag-theo-lien-ket.md) | RAG đi theo liên kết JSON-LD một bước và lọc theo hiệu lực |
| [0030](adr/0030-claude-tuy-chon.md) | Claude Haiku là nhà cung cấp mô hình tuỳ chọn của trợ lý |
| [0031](adr/0031-doc-giay-bang-mo-hinh-thi-giac.md) | Đọc giấy tờ bằng mô hình thị giác là tuỳ chọn |
| [0032](adr/0032-gui-phieu-qua-email.md) | Gửi phiếu chuẩn bị qua email bằng SMTP của đơn vị triển khai |
| [0033](adr/0033-chang-lam-ro-trong-flowable.md) | Chặng Làm rõ với người dân trong quy trình Flowable, đồng hồ chờ do Flowable chạy |
| [0034](adr/0034-claude-mac-dinh.md) | Claude là nhà cung cấp mặc định, Ollama khi đơn vị chọn (bị thay bởi 0044) |
| [0035](adr/0035-phac-quy-trinh.md) | Phác quy trình bằng một câu, tự vẽ biểu đồ chia làn |
| [0036](adr/0036-goi-duyet-thu-tuc.md) | Duyệt một thủ tục cùng quy tắc và quy trình như một gói |
| [0037](adr/0037-buoc-ai-va-cong-nguoi-chot.md) | Bước AI và cổng người chốt trong quy trình |
| [0038](adr/0038-chay-thu-tren-flowable.md) | Chạy thử quy trình trên Flowable, BFF điều phối việc AI |
| [0039](adr/0039-luu-de-xuat-ai-chua-ra.md) | Lưu đề xuất AI chưa rà phía máy chủ, giữ qua lần tải lại |
| [0040](adr/0040-agent-theo-kich-ban.md) | Agent của Xưởng chạy theo kịch bản cố định, dấu vết lưu và phát qua SSE |
| [0041](adr/0041-tien-kiem-ho-so.md) | Tiền kiểm hồ sơ: phiếu chuẩn bị thành hồ sơ có tờ khai, kết quả kiểm trước và câu hỏi nối với Sở |
| [0042](adr/0042-trang-tai-lieu-fumadocs.md) | Trang tài liệu bằng Fumadocs trong `site/` |
| [0043](adr/0043-duong-can-cu.md) | Đường căn cứ: vì sao máy kết luận như vậy, công khai mã `KT`, không công khai mã `HD` |
| [0044](adr/0044-mac-dinh-chay-tren-may.md) | Mặc định chạy trên máy (Ollama, `local`), Claude khi đơn vị chọn |
| [0045](adr/0045-mcp-can-bo-hai-muc-quyen.md) | MCP cho cán bộ Sở: hai mức quyền, công cụ ghi qua bản nháp, DCR mặc định bật |

ADR 0001, 0003, 0005 và 0006 viết cho ứng dụng "giấy xác nhận sinh viên" trước đây; quyết định công nghệ vẫn giữ, ví dụ trong đó là của bài toán cũ.
