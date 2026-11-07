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
    CB["Cán bộ một cửa"]
    QT["Quản trị nghiệp vụ"]
    TP["Bên nhận giấy (quét QR, không đăng nhập)"]
  end
  subgraph T2["Tầng 2: trợ lý thủ tục một cửa (app/)"]
    WEB["Web Next.js (trang tĩnh) + keycloak-js"]
    BFF["BFF Fastify :8000<br/>/public/ask, /api/*, /id/*, /v/:id"]
    WK["Worker ai-notes + issue-document<br/>(Flowable external worker, chạy trong BFF)"]
    LLM["Ollama: qwen3:4b-instruct, bge-m3"]
    DATA["app/data: địa giới, điều luật, thủ tục"]
    SQL["app/sql: areas, laws, services, chunks (pgvector),<br/>requests, documents, document_events"]
    TPL["Khuôn BPMN ward-service"]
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
  WK --> LLM
  GW --> PG
  GW --> FL
  KC -. "JWKS" .-> GW
  KC -. "JWKS" .-> PG
  DATA -->|"seed lúc khởi động"| BFF
  TPL -->|"xuất bản thủ tục = triển khai svc-mã"| FL
  SQL --> PG
```

## Luồng token

Chỉ có hai loại danh tính cầm token: người dùng và dịch vụ nền tảng `vnegov-bff`.

| Danh tính | Lấy token thế nào | Gọi được gì | Ai chặn |
|---|---|---|---|
| Người dùng (`citizen`, `officer`, `designer`) | Đăng nhập Keycloak, client `vnegov-web` (PKCE). Token có claim `role = app_user`; cán bộ có thêm claim `ward_code` | `/data/*` (PostgREST) với row-level security: người dân chỉ thấy hồ sơ của mình (`api.requests.owner`), chỉ đọc được thủ tục `xuat-ban`. Không gọi được `/workflow*` | APISIX: `/workflow*` từ chối token có `azp` khác `vnegov-bff` (403) |
| `vnegov-bff` | Client credentials, client `vnegov-bff`. Token có claim `role = app_service` | `/workflow/*`, `/workflow-jobs/*`, và `/data/*` với vai trò `app_service` (seed dữ liệu, embedding, ghi sổ, trình thiết kế) | Chỉ BFF và các script `scripts/*.sh` giữ `BFF_CLIENT_SECRET` |
| Không đăng nhập | Không có token | `POST /public/ask` (10 câu/phút/IP), `GET /public/services`, `/public/areas`, `/id/*`, `/id/graph.jsonld`, `GET /v/{mã}` và `/public/verify/{mã}` (30 lần/phút). BFF tự gọi Tầng 1 bằng token `vnegov-bff` | BFF: chỉ trả dữ liệu công khai; trang kiểm chứng chỉ lộ họ tên viết tắt |

PostgREST đăng nhập bằng role `authenticator` rồi chuyển sang role ghi trong claim `role` của token (`anon`, `app_user`, `app_service`). Claim này do mapper `postgrest-role` của từng client Keycloak đặt.
Flowable chỉ biết một tài khoản quản trị, nên BFF kiểm tra quyền trên từng task (`allowedTask` trong `app/server/routes/tasks.js`): task `review` chỉ cho cán bộ có `ward_code` bằng biến quy trình `wardCode` (do BFF đặt lúc nộp, không lấy từ cột `api.requests.ward_code` mà người dân ghi được); task `supplement` chỉ cho người nộp.

## Luồng một câu hỏi

1. **Địa danh trước, LLM sau** (`app/server/areas.js`): nhận diện tên phường, xã, quận cũ hoặc mới trong câu hỏi bằng dữ liệu `api.areas` / `api.legacy_areas`. Phường cũ bị chia ⇒ trả danh sách phường mới (`isDefaultNewWard` được đánh dấu) để người dân chọn, không gọi LLM. Tên trùng ⇒ hỏi lại quận, huyện. Địa danh ngoài TP.HCM ⇒ nói rõ ngoài phạm vi.
2. **Truy xuất** (`rag.js`): embedding `bge-m3` của câu hỏi (đã bỏ tên địa danh) so với `api.chunks` (pgvector): mỗi khoản điều luật, mỗi thủ tục đang xuất bản và đoạn mô tả địa giới là một đoạn; giữ tối đa một đoạn địa giới.
3. **Trả lời** (`assistant.js`, `agent.js`): LLM phải gọi công cụ `answer` với văn bản và mã trích dẫn. Câu về phường mới do máy chủ tự viết từ dữ liệu địa giới, không để LLM nêu.
4. **Kiểm tra**: mọi trích dẫn phải nằm trong tập vừa truy xuất; mọi con số kèm đơn vị (đồng, ngày, giờ, tháng...) phải có trong một đoạn được trích; số viết bằng chữ không được nhận. Không đạt ⇒ câu trả lời là đúng chuỗi "Tôi chưa có căn cứ để trả lời, đã chuyển câu hỏi cho cán bộ." và câu hỏi vào `api.referred_questions`.
5. **Mã thủ tục** cho nút "Tạo hồ sơ" do máy chủ suy ra từ thủ tục được trích, không lấy từ LLM.

Mỗi lượt gọi LLM xếp hàng trong BFF (`llmQueue.js`, `LLM_CONCURRENCY`, tối đa 50 lượt chờ, mỗi lượt chờ tối đa `LLM_MAX_WAIT_SECONDS` = 30 s, quá một trong hai thì 503 "Hệ thống đang bận"). Xem [ADR 0009](adr/0009-rag-trich-dan.md), [ADR 0011](adr/0011-arm64-va-mo-hinh.md).

## Luồng một hồ sơ, từ câu hỏi đến quét QR

```mermaid
sequenceDiagram
  autonumber
  actor ND as Người dân
  participant BFF
  participant FL as Flowable
  participant DB as PostgreSQL (api)
  participant AI as Ollama
  actor CB as Cán bộ một cửa
  actor TP as Bên nhận
  ND->>BFF: Hỏi "Phú Cường, Thủ Dầu Một, xin xác nhận tình trạng hôn nhân?"
  BFF->>DB: Tra địa giới, truy xuất đoạn (pgvector)
  BFF->>AI: Câu hỏi + đoạn truy xuất
  AI-->>BFF: answer(text, citations)
  BFF-->>ND: Phường mới + giấy tờ, lệ phí, thời hạn kèm trích dẫn, nút "Tạo hồ sơ"
  ND->>BFF: Lời kể → POST /api/requests/draft
  BFF->>AI: Điền sẵn các trường của tờ khai
  ND->>BFF: Sửa, gửi hồ sơ (phường nộp, tệp đính kèm)
  BFF->>FL: Khởi tạo svc-<mã> (initiator, wardCode)
  FL-->>BFF: Việc ai-notes (external worker)
  BFF->>AI: So hồ sơ với giấy tờ yêu cầu và điều luật
  AI-->>BFF: Ghi chú kèm trích dẫn (không có quyết định)
  BFF->>FL: Hoàn thành ai-notes (aiNotes)
  CB->>BFF: Hàng việc của phường mình, xem "AI lưu ý"
  CB->>BFF: Duyệt / Trả lại bổ sung / Từ chối (có lý do)
  BFF->>FL: Hoàn thành review (decision)
  FL-->>BFF: Việc issue-document (chỉ thủ tục cấp giấy)
  BFF->>BFF: Sinh PDF A4 có QR, tính SHA-256, lưu SeaweedFS
  BFF->>DB: issue_document → dòng documents + sự kiện cap (chuỗi băm)
  ND->>BFF: Tải PDF ở "Hồ sơ của tôi"
  TP->>BFF: Quét QR → /v/{mã}
  BFF->>DB: verify_document
  BFF-->>TP: HỢP LỆ / HẾT HẠN / ĐÃ THU HỒI (họ tên viết tắt)
```

Các điểm cần nhớ:

- **AI không quyết định.** Bước `ai-notes` chỉ ghi chú và cảnh báo kèm căn cứ; quyết định là biến `decision` của task `review`, chỉ cán bộ đúng phường hoàn thành được. Nếu worker không chạy, hẹn giờ 2 phút trong BPMN đẩy hồ sơ sang cán bộ không kèm ghi chú.
- **Trả lại bổ sung** đưa hồ sơ về task `supplement` của người nộp; nộp lại thì AI ghi chú lại rồi về cán bộ.
- **Sổ ghi chỉ thêm.** `api.documents` và `api.document_events` có trigger chặn `UPDATE`, `DELETE`, `TRUNCATE`. Mỗi sự kiện chứa SHA-256 của sự kiện trước; sự kiện `cap` còn niêm phong dòng giấy. `api.verify_ledger()` duyệt cả chuỗi. Xem [ADR 0007](adr/0007-so-ghi-postgresql.md).
- **Trạng thái giấy suy ra, không lưu.** `hop-le`, `het-han`, `da-thu-hoi` tính từ sự kiện mới nhất và hạn dùng (6 tháng, NĐ 123/2015 Điều 23).

## Thủ tục và dữ liệu liên kết

- **Một thủ tục là một bản ghi JSON-LD** `GovernmentService` trong `api.services` (bốn thủ tục gốc nạp từ `app/data/services/`). Luồng Flowable `svc-<mã>` sinh từ khuôn `app/processes/template/ward-service.bpmn20.xml.tpl`; chỉ các trường tờ khai thay đổi. Xuất bản từ trình thiết kế: kiểm tra rào chắn → triển khai BPMN qua `/workflow` → ghi `xuat-ban` → cập nhật đoạn RAG. Xem [ADR 0010](adr/0010-thiet-ke-thu-tuc.md) và [hướng dẫn](guides/them-quy-trinh.md).
- **URI ổn định** dưới `${PUBLIC_URL}/id/`: `legacy-area/<mã>` (phường cũ, `dcterms:isReplacedBy` các phường mới), `area/<mã>`, `service/<mã>` (`legislation` trỏ tới từng Điều, `areaServed`), `law/<số hiệu>/dieu-<n>`. Trình duyệt nhận trang HTML, `Accept: application/ld+json` nhận JSON-LD; `/id/graph.jsonld` là cả đồ thị. Xem [ADR 0008](adr/0008-json-ld.md).

## Địa chỉ công khai

URL trong mã QR và gốc URI dữ liệu liên kết lấy từ `PUBLIC_URL` (mặc định `http://localhost:8000`). QR được ghi lúc cấp giấy: đổi `PUBLIC_URL` không đổi QR của các giấy đã cấp. Đưa lên Internet (HTTPS, tên miền, Keycloak production, bật xác thực S3) chưa nằm trong phạm vi hiện tại.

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

ADR 0001, 0003, 0005 và 0006 viết cho ứng dụng "giấy xác nhận sinh viên" trước đây; quyết định công nghệ vẫn giữ, ví dụ trong đó là của bài toán cũ.
