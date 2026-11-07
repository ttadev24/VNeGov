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
    BFF["BFF Fastify :8000<br/>/public/ask, /api/*, /id/*, /v/:id,<br/>/public/verify-pdf, /pki/*"]
    WK["Worker ai-notes + issue-document (ký PDF)<br/>(Flowable external worker, chạy trong BFF)"]
    LLM["Ollama: qwen3:4b-instruct, bge-m3"]
    DATA["app/data: địa giới, điều luật, thủ tục"]
    SQL["app/sql: areas, laws, services, chunks (pgvector),<br/>requests, documents, document_events,<br/>packages, installations, package_events, crl_cache"]
    TPL["Khuôn BPMN ward-service"]
    PKG["Kho gói: packageStore, sources<br/>/kho, /packages/catalog.jsonld"]
  end
  subgraph T1["Tầng 1: nền tảng lõi (headless)"]
    KC["Keycloak: định danh, SSO"]
    GW["APISIX :9080: cổng API, kiểm tra token"]
    PG[("PostgreSQL 17 + pgvector + PostgREST<br/>schema api, row-level security")]
    FL["Flowable REST: động cơ BPMN"]
    S3[("SeaweedFS: S3")]
    OB["OpenBao: bí mật, cây chứng thư mô phỏng,<br/>khoá người ký (không mở cổng ra máy)"]
  end
  ND --> WEB
  CB --> WEB
  QT --> WEB
  TP -->|"GET /v/{mã}, POST /public/verify-pdf"| BFF
  WEB --> BFF
  WEB -->|"đăng nhập"| KC
  BFF -->|"/data (token người dùng hoặc vnegov-bff)"| GW
  BFF -->|"/workflow (token vnegov-bff)"| GW
  WK -->|"/workflow-jobs (token vnegov-bff)"| GW
  BFF --> S3
  BFF --> LLM
  WK --> LLM
  BFF -->|"token app: chứng thư, khoá, KV"| OB
  WK -->|"người ký của phường"| OB
  GW --> PG
  GW --> FL
  KC -. "JWKS" .-> GW
  KC -. "JWKS" .-> PG
  DATA -->|"seed lúc khởi động"| BFF
  TPL -->|"xuất bản thủ tục = triển khai svc-mã"| FL
  PKG -->|"cài gói = xuất bản thủ tục"| BFF
  PKG -->|"tệp gói"| S3
  PKG -. "danh mục và gói của nguồn khác" .-> OTHER["Instance khác, Nguồn quốc gia"]
  BFF -. "CRL của CA khác" .-> OTHER
  SQL --> PG
```

## Luồng token

Chỉ có hai loại danh tính cầm token Keycloak: người dùng và dịch vụ nền tảng `vnegov-bff`. Riêng OpenBao có token của chính nó, xem cuối mục.

| Danh tính | Lấy token thế nào | Gọi được gì | Ai chặn |
|---|---|---|---|
| Người dùng (`citizen`, `officer`, `designer`) | Đăng nhập Keycloak, client `vnegov-web` (PKCE). Token có claim `role = app_user`; cán bộ có thêm claim `ward_code` | `/data/*` (PostgREST) với row-level security: người dân chỉ thấy hồ sơ của mình (`api.requests.owner`), chỉ đọc được thủ tục `xuat-ban`. Không gọi được `/workflow*` | APISIX: `/workflow*` từ chối token có `azp` khác `vnegov-bff` (403) |
| `vnegov-bff` | Client credentials, client `vnegov-bff`. Token có claim `role = app_service` | `/workflow/*`, `/workflow-jobs/*`, và `/data/*` với vai trò `app_service` (seed dữ liệu, embedding, ghi sổ, trình thiết kế) | BFF đọc `BFF_CLIENT_SECRET` từ KV `app/bff` của OpenBao lúc khởi động, không nhận qua môi trường; các script `scripts/*.sh` đọc từ `.env` |
| Không đăng nhập | Không có token | `POST /public/ask` (10 câu/phút/IP), `GET /public/services`, `/public/areas`, `/id/*`, `/id/graph.jsonld`, `GET /v/{mã}` và `/public/verify/{mã}` (30 lần/phút), `POST /public/verify-pdf` (10 lần/phút), `GET /pki/{ca}/crl` và `/pki/{ca}/ca.pem` (60 lần/phút). BFF tự gọi Tầng 1 bằng token `vnegov-bff` | BFF: chỉ trả dữ liệu công khai; trang kiểm chứng chỉ lộ họ tên viết tắt |

PostgREST đăng nhập bằng role `authenticator` rồi chuyển sang role ghi trong claim `role` của token (`anon`, `app_user`, `app_service`). Claim này do mapper `postgrest-role` của từng client Keycloak đặt.
OpenBao không mở cổng ra máy và không nằm trong mạng `vnegov-federation`. `app` (BFF và Nguồn quốc gia) gọi nó bằng một token orphan chính sách `app` (`platform/openbao/app-policy.hcl`): cấp chứng thư theo role `goi`, `giay`, thu hồi, dựng lại CRL, đọc chứng thư, đọc KV `app/*`, đọc và ghi KV `signers/*`, `packages/*`; không có quyền nào trên `sys/*`, `pki-root/*` hay `auth/token/create*`. `openbao-init` cấp token mới mỗi lần `up`, thu hồi token cũ và ghi vào `/pki/app-token`; token gốc chỉ nằm trong volume `openbao-init`.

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
  participant OB as OpenBao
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
  BFF->>OB: Người ký của phường (KV signers/giay/<mã>, cấp ở lần ký đầu)
  BFF->>BFF: Sinh PDF A4 có QR, ký CAdES bằng chứng thư UBND phường, tính SHA-256, lưu SeaweedFS
  BFF->>DB: issue_document → dòng documents + sự kiện cap (chuỗi băm)
  ND->>BFF: Tải PDF ở "Hồ sơ của tôi"
  TP->>BFF: Quét QR → /v/{mã}
  BFF->>DB: verify_document
  BFF->>BFF: So băm tệp đã lưu với sổ, kiểm chữ ký, chuỗi tới gốc, CRL
  BFF-->>TP: Tình trạng trong sổ (HỢP LỆ / HẾT HẠN / ĐÃ THU HỒI, họ tên viết tắt) và chữ ký số
```

Các điểm cần nhớ:

- **AI không quyết định.** Bước `ai-notes` chỉ ghi chú và cảnh báo kèm căn cứ; quyết định là biến `decision` của task `review`, chỉ cán bộ đúng phường hoàn thành được. Nếu worker không chạy, hẹn giờ 2 phút trong BPMN đẩy hồ sơ sang cán bộ không kèm ghi chú.
- **Trả lại bổ sung** đưa hồ sơ về task `supplement` của người nộp; nộp lại thì AI ghi chú lại rồi về cán bộ.
- **Sổ ghi chỉ thêm.** `api.documents` và `api.document_events` có trigger chặn `UPDATE`, `DELETE`, `TRUNCATE`. Mỗi sự kiện chứa SHA-256 của sự kiện trước; sự kiện `cap` còn niêm phong dòng giấy. `api.verify_ledger()` duyệt cả chuỗi. Xem [ADR 0007](adr/0007-so-ghi-postgresql.md).
- **Trạng thái giấy suy ra, không lưu.** `hop-le`, `het-han`, `da-thu-hoi` tính từ sự kiện mới nhất và hạn dùng (6 tháng, NĐ 123/2015 Điều 23).

## Thủ tục và dữ liệu liên kết

- **Một thủ tục là một bản ghi JSON-LD** `GovernmentService` trong `api.services` (bốn thủ tục gốc nạp từ `app/data/services/`). Luồng Flowable `svc-<mã>` sinh từ khuôn `app/processes/template/ward-service.bpmn20.xml.tpl`; chỉ các trường tờ khai thay đổi. Xuất bản từ trình thiết kế: kiểm tra rào chắn → triển khai BPMN qua `/workflow` → ghi `xuat-ban` → cập nhật đoạn RAG. Xem [ADR 0010](adr/0010-thiet-ke-thu-tuc.md) và [hướng dẫn](guides/them-quy-trinh.md).
- **URI ổn định** dưới `${PUBLIC_URL}/id/`: `legacy-area/<mã>` (phường cũ, `dcterms:isReplacedBy` các phường mới), `area/<mã>`, `service/<mã>` (`legislation` trỏ tới từng Điều, `areaServed`), `law/<số hiệu>/dieu-<n>`. Trình duyệt nhận trang HTML, `Accept: application/ld+json` nhận JSON-LD; `/id/graph.jsonld` là cả đồ thị. Xem [ADR 0008](adr/0008-json-ld.md).

## Gói thủ tục và Kho

Một thủ tục đóng được thành gói `.tar.gz` ký số (định dạng 2, xem mục "Chữ ký số và OpenBao"), cài sang instance khác như cài một gói phần mềm. Quyết định và các phương án đã loại: [ADR 0013](adr/0013-goi-thu-tuc-mo.md); thiết kế đầy đủ: [docs/design/2026-11-06-goi-thu-tuc-va-kho-design.md](design/2026-11-06-goi-thu-tuc-va-kho-design.md).

**Vị trí trong các tầng.** Toàn bộ nằm ở Tầng 2, trong BFF: `package.js` (đóng, đọc, ký, kiểm gói), `tar.js` (bộ đọc ustar tự viết), `layers.js` (`compose`, `diff`, rào chắn), `packageStore.js` (`install`, nâng cấp, gỡ), `sources.js` (nguồn), `routes/packages.js` (API và `/packages/*`), giao diện `/kho` cho vai `designer`. Tầng 1 không đổi: gói chỉ đi qua `/data` (PostgREST), `/workflow` (Flowable) và SeaweedFS như một thủ tục xuất bản thường. Khuôn BPMN không nằm trong gói; `install` gọi `publish()` của trình thiết kế (ADR 0010) nên luồng Flowable sinh lúc cài.

**Bảng dữ liệu** (`app/sql/006_packages.sql`, cột thêm ở `007_signatures.sql`; chỉ vai `app_service` truy cập được, người dùng không thấy qua PostgREST):

| Bảng | Nội dung |
|---|---|
| `api.trusted_publishers` | Từ M03 chỉ là sổ nhà phát hành đã từng thấy, để hiển thị (tên, dấu vân tay chứng thư người ký, `last_seen_at`), **không dùng để quyết định tin**: `public_key` để trống và các khoá ngoại trỏ tới bảng này đã bỏ. Mỗi gói được nhận ghi lại nhà phát hành của nó |
| `api.package_sources` | Nguồn: địa chỉ gốc, bật hoặc tắt, bản đệm danh mục của lần đọc tốt gần nhất, lỗi gần nhất |
| `api.packages` | Gói đang giữ, khoá chính `(code, publisher_id, version)`; manifest, chữ ký, sha256, tên tệp và khoá trong SeaweedFS (`packages/<tên tệp>`). `signer` (tên, nhà phát hành, số sê-ri, dấu vân tay, hạn, chuỗi PEM) và `revocation` (`ok` hoặc `chua-kiem` lúc nhận; gói bị thu hồi thì không được nhận) |
| `api.installations` | Gói đang chạy của từng thủ tục (`package_ref`), lớp quốc gia đang ghép (`national_ref`), gói trước đó (`previous`), gói hẹn và ngày hẹn (`scheduled`, `scheduled_from`). Thủ tục không có dòng ở đây là thủ tục chưa đóng gói |
| `api.package_events` | Sổ cài gói chỉ thêm, nối chuỗi băm SHA-256 như `document_events`: `cai`, `hen`, `nang-cap`, `go`, `quay-lai`, `tu-choi`, `lay-ve` (lấy về gói quốc gia chưa kiểm được thu hồi, thêm ở migration `007`). `api.verify_package_ledger()` duyệt cả chuỗi |

`api.services` giữ nguyên vai trò: dòng ở đó là phiên bản đang chạy, nên danh mục, biểu mẫu và trợ lý không phải sửa.

**Cài một gói.** `install` trong `packageStore.js` là đường duy nhất đưa gói vào chạy (cài mới, nâng cấp, quay lại, tải lên từ máy, xuất bản ở Xưởng). Bảy bước, mỗi bước một dòng NDJSON trên phản hồi của `POST /api/packages/install`:

```mermaid
flowchart LR
  A["fetch<br/>lấy gói từ kho hoặc nguồn"] --> B["verify<br/>băm từng tệp, chữ ký"]
  B --> C["schema<br/>cấu trúc, đúng ref, cài đè, hạ phiên bản"]
  C --> D["compose<br/>lớp quốc gia + lớp tỉnh"]
  D --> E["guards<br/>validateService, đoạn trích, tổng giờ"]
  E --> F["deploy<br/>lưu gói rồi publish"]
  F --> G["ledger<br/>installations, package_events"]
  A -. "sai: tu-choi" .-> X(["Không ghi gì vào services và Flowable"])
  B -.-> X
  C -.-> X
  D -.-> X
  E -.-> X
```

1. **fetch:** lấy từ `api.packages` nếu đã giữ; nếu không thì thử lần lượt các nguồn đang bật, hoặc nhận tệp tải lên.
2. **verify:** giải nén trong bộ nhớ (tối đa 10 MB nén, 30 MB sau giải nén; chỉ tệp thường có tên nằm trong danh sách cho phép), kiểm chuỗi chứng thư và chữ ký (mục "Chữ ký số và OpenBao"), dựng lại tệp và so từng byte, rồi mới đọc manifest và kiểm băm từng tệp. Chuỗi không về tới gốc tin cậy, người ký hết hạn hoặc đã bị thu hồi lúc nhận thì từ chối.
3. **schema:** manifest hợp lệ, mã và phiên bản khớp ref yêu cầu, gói `quoc-gia` không cài trực tiếp, không hạ phiên bản của cùng nhà phát hành, kiểm điều kiện cài đè (thủ tục chưa đóng gói, của nhà phát hành khác hoặc đang có bản nháp ở Xưởng thì trả 409 để người dùng xác nhận), gói có ngày hiệu lực tương lai chỉ nhận khi là nâng cấp.
4. **compose:** nếu `dua_tren.quoc_gia` có giá trị thì lấy và kiểm gói quốc gia đó theo bước 1 và 2, trên mọi nguồn đang bật; ghép thành bản ghi JSON-LD `GovernmentService`.
5. **guards:** `validateService`, mọi đoạn trích có nguyên văn trong kho luật của instance, tổng số giờ các bước không vượt thời hạn (1 ngày = 8 giờ, M04 sẽ thay).
6. **deploy:** lưu tệp gói và dòng `api.packages` trước, rồi `publish()` (triển khai Flowable, ghi `services`). Lưu trước để lỗi lưu trữ không để lại thủ tục chạy mà không có gói.
7. **ledger:** ghi `api.installations` và sự kiện `cai`, `nang-cap` hoặc `quay-lai`. Sau khi báo xong, `syncChunks` chạy nền để cập nhật chỉ mục của trợ lý; lỗi ở đó chỉ ghi log.

Lỗi từ bước 1 đến 5 ghi một sự kiện `tu-choi` kèm lý do. Mỗi mã thủ tục chỉ cài một lần tại một thời điểm (khóa trong bộ nhớ của một tiến trình BFF).

**Nguồn và danh mục.** Nguồn là một địa chỉ HTTP gốc có `/packages/catalog.jsonld` (DCAT trên JSON-LD, `catalogLd` trong `ld.js`) và các tệp `.tar.gz` bên cạnh. Instance nào cũng là một nguồn và phát lại **mọi** gói nó giữ, kể cả gói quốc gia đã lấy về, nên khi Nguồn quốc gia tắt, tỉnh vẫn lấy được lớp nền từ tỉnh bạn và kiểm chuỗi chứng thư của Bộ tới cùng gốc tin cậy. `sources.js` đọc các nguồn song song, mỗi nguồn tối đa 5 giây, chỉ `http` hoặc `https`, không theo chuyển hướng; kết quả tốt lưu vào bản đệm, nguồn lỗi chỉ ghi `last_error` nên một nguồn hỏng không làm trắng thẻ Tìm gói. Nguồn chỉ là đường vận chuyển: thêm nguồn chỉ cần địa chỉ, không ghim khoá, vì mỗi gói được kiểm chuỗi tới gốc khi cài; nguồn quốc gia mặc định đặt bằng `NATIONAL_SOURCE_URL`. Nguồn quốc gia mô phỏng là dịch vụ riêng dùng lại image `app` (`nationalSource.js`, `compose.source.yml`), các stack nói chuyện với nhau qua mạng Docker `vnegov-federation` ([hướng dẫn](guides/nhieu-instance.md)).

**Nâng cấp theo ngày hiệu lực.** Thẻ Cập nhật liệt kê hai loại bản mới: lớp quốc gia mới của lớp nền đang ghép, và bản mới của nhà phát hành tỉnh đang dùng. Nâng cấp lớp quốc gia là *rebase*: giữ nguyên các tệp lớp tỉnh đang chạy, đổi gói nền sang bản mới và ký thành gói mới của chính instance; rào chắn chạy lại trên tổ hợp mới, fail thì màn hình so sánh báo đỏ và khoá nút Nâng cấp. Ngày nâng cấp không sớm hơn `hieu_luc_tu` của gói; ngày không muộn hơn hôm nay thì chạy ngay, ngày tương lai thì lưu `scheduled`. `applyDue(asOf)` do bộ đếm 60 giây trong BFF gọi (`startPackageTicker`, cùng chỗ với `startWorker`), cùng bộ đếm làm mới danh mục các nguồn mỗi 15 phút; lịch lỗi thử lại tối đa mỗi giờ. Lịch hẹn lớp quốc gia thấp hơn lớp đang ghép (đã nâng cấp thẳng lên bản cao hơn) không bao giờ cài được, nên lần kiểm tra kế tiếp bỏ lịch đó và ghi một sự kiện `tu-choi` nêu lý do thay vì thử lại mãi. Người thiết kế huỷ lịch hẹn bằng nút Huỷ hẹn ở thẻ Đã cài (`POST /api/packages/unschedule`); sổ không có loại sự kiện riêng cho việc huỷ, nên việc huỷ cũng là một `tu-choi` có lý do "Huỷ hẹn nâng cấp từ ngày …". Nâng cấp và quay lại giữ bản nháp ở Xưởng. Hồ sơ đang chạy giữ phiên bản quy trình cũ trên Flowable. Quay lại cài lại gói ở `previous`; gỡ đặt `services.status = 'nhap'`, ghi sự kiện `go`, giữ tệp gói và hồ sơ đã nộp.

## Chữ ký số và OpenBao

Gói thủ tục và giấy kết quả dùng chung một chuỗi tin cậy **mô phỏng**: gốc → CA của từng instance → người ký. Quyết định: [ADR 0014](adr/0014-openbao.md) (OpenBao), [ADR 0015](adr/0015-ky-pades.md) (ký và kiểm PDF); thiết kế: [docs/design/2026-11-07-chu-ky-so-design.md](design/2026-11-07-chu-ky-so-design.md). Kết quả kiểm giấy (`/v`, `/public/verify-pdf`) và thông tin người ký ở thẻ Đã cài, Chữ ký của Kho mang nhãn `Gốc tin cậy mô phỏng`.

**OpenBao trong Tầng 1.** Dịch vụ `openbao` (2.7.2, seal `static` đọc `OPENBAO_SEAL_KEY`, lưu trữ `pebbledb`), mỗi instance một bản, chỉ các dịch vụ trong mạng của stack gọi được. Container `openbao-init` (`platform/openbao/init.sh`) chạy mỗi lần `up` và mỗi bước kiểm trạng thái trước khi làm: khởi tạo nếu chưa, chờ tự mở khoá, bật các mount `pki-root` (trừ chế độ `tinh`), `pki`, `kv`, đặt địa chỉ CRL và CA từ `PKI_BASE_URL`, cấp gốc và CA theo `PKI_MODE`, ghi role `goi`, `giay` và chính sách `app`, ghi `BFF_CLIENT_SECRET` vào KV `app/bff`, rồi cấp token mới cho `app`. Volume `pki` (gắn chỉ đọc vào `app`) giữ `root.pem`, `ca-chain.pem`, `ca.csr` và `app-token`. `app` chỉ khởi động khi `openbao-init` đã thoát 0, rồi theo thứ tự: đọc gốc tin cậy (`loadRoot`, gốc sai thì dừng ngay), chờ OpenBao (tối đa `OPENBAO_WAIT_SECONDS`), nạp bí mật (`loadAppSecrets`), nạp người ký gói (`ensureSigner`), dựng ứng dụng.

**Cây chứng thư.** Ba chế độ `PKI_MODE`: `don` (mặc định, cài sạch) tự cấp gốc `VNeGov Gốc tự cấp <tên instance> (mô phỏng)` và CA trong cùng OpenBao; `goc` (stack `quoc-gia`) giữ gốc `VNeGov Gốc Quốc gia (mô phỏng)` và CA `Bộ Tư pháp (mô phỏng)`; `tinh` sinh khoá CA và CSR rồi chờ `scripts/pki-ceremony.sh <id>` ký CSR bằng gốc của stack `quoc-gia`. Ví dụ ba stack của [hướng dẫn nhiều instance](guides/nhieu-instance.md):

```
VNeGov Gốc Quốc gia (mô phỏng)     gốc, RSA-4096, 10 năm (mount pki-root của quoc-gia)
├─ Bộ Tư pháp (mô phỏng)           CA, OU nha-phat-hanh:quoc-gia, RSA-4096, 5 năm, max_path_length=0
│  └─ Bộ Tư pháp (mô phỏng)        người ký gói quốc gia (role goi)
├─ Tỉnh TP.HCM (mô phỏng)          CA, OU nha-phat-hanh:hcm (lễ cấp)
│  ├─ Sở TP.HCM                    người ký gói (role goi), RSA-2048, 1 năm
│  └─ UBND Phường Sài Gòn          người ký giấy (role giay), serialNumber=phuong:26740
└─ Tỉnh Đồng Nai (mô phỏng)        CA, OU nha-phat-hanh:dong-nai (lễ cấp)
   └─ Sở Đồng Nai, UBND <phường>    như trên
```

Người ký mang hai `OU`: `vai-tro:goi` hoặc `vai-tro:giay`, và `nha-phat-hanh:<id>`. Danh tính nhà phát hành đọc từ CA, vì chủ thể của CA cố định từ lúc cấp, và phải trùng `nha-phat-hanh` của người ký. `app` xin chứng thư qua `pki/issue/<role>`, OpenBao sinh khoá và trả về, `app` giữ khoá trong bộ nhớ và lưu chứng thư cùng khoá ở KV (`signers/goi`, `signers/giay/<mã phường>`, ghi kiểu check-and-set, nên khi hai tiến trình cùng cấp thì chỉ một chứng thư được giữ). Chứng thư còn dưới 30 ngày hoặc đã bị thu hồi thì lần nạp sau cấp mới: người ký gói nạp lúc khởi động, người ký phường nạp mỗi lần ký giấy. `verifyChain` (`app/server/trust.js`) chỉ nhận đúng một CA giữa người ký và gốc.

**Ký và kiểm gói.** `buildPackage` (`package.js`) ghi băm sha256 của từng tệp vào `manifest.yaml` (`dinh_dang: 2`), ký các byte của manifest bằng RSA với SHA-256, rồi đóng `manifest.yaml`, `manifest.sig` (base64), `manifest.chain.pem` (người ký và CA, đúng một cách viết) và các tệp theo thứ tự cố định. Người ký gói của instance ký mọi gói nó phát hành (xuất bản ở Xưởng, nâng cấp lớp quốc gia); Nguồn quốc gia ký bằng người ký của nó và giữ các gói đã dựng trong KV `packages/*`, nên khởi động lại vẫn phát đúng các byte cũ. `readPackage` kiểm theo thứ tự này, và không đọc gì trong manifest trước khi chữ ký đứng vững:

1. Thiếu `manifest.chain.pem`: `Gói theo định dạng cũ, hãy ký lại bằng chứng thư mới`.
2. Chuỗi tới gốc của instance, vai `goi`, nhà phát hành của CA trùng của người ký: sai thì `Chứng thư của <tên> không thuộc gốc tin cậy (mô phỏng) của instance này`, `… không dùng để ký gói` hoặc `… không do nhà phát hành của nó cấp`.
3. Chữ ký trên `manifest.yaml`: sai thì `Chữ ký không hợp lệ: gói đã bị thay đổi sau khi <tên> ký`.
4. Hạn của người ký, CA và gốc tại lúc nhận. Chỉ hai lần đọc lại không xét hạn, và cũng không hỏi thu hồi: Quay lại, và một bản đã giữ đọc lại để ghép lớp nền, so sánh hay xem trước. Cài lại một gói đã giữ (ví dụ sau khi gỡ) là một lần nhận mới, xét hạn và thu hồi như gói tải về.
5. Dựng lại tar từ các phần đã đọc và so từng byte với tệp nhận được (chữ ký base64 chuẩn, chuỗi đúng cách viết, phần đầu gzip cố định, không có byte thừa); khác thì cùng câu chữ ký không hợp lệ. Luồng nén deflate không được so (`shortcut` trong `tar.js`).
6. Manifest, danh sách tệp, băm từng tệp, và `nha_phat_hanh` phải trùng nhà phát hành của chuỗi: sai thì `Gói tự nhận là <a> nhưng được ký bởi <b>`.

Sau đó `install` hỏi thu hồi trong bản đệm CRL, không gọi mạng: `thu-hoi` thì từ chối (`Chứng thư của <tên> đã bị thu hồi`), `chua-kiem` thì vẫn nhận, ghi `revocation = 'chua-kiem'` và lý do `Chưa kiểm được thu hồi` vào sổ cài, cả khi chỉ lớp quốc gia vừa nhận chưa kiểm được; lấy về một gói quốc gia chưa kiểm được thu hồi ghi sự kiện `lay-ve` với cùng lý do. Bản đệm CRL cũ hơn `CRL_CACHE_HOURS` mà không tải lại được chỉ còn chứng minh được việc đã thu hồi: số sê-ri có trong đó thì `thu-hoi`, không có thì `chua-kiem`. Hạn và thu hồi xét lúc nhận; thẻ Đã cài ghi chú khi người ký của gói đang chạy hết hạn hoặc bị thu hồi sau đó, và hiện `Chưa kiểm được thu hồi` của gói, của lớp quốc gia bên dưới và của gói quốc gia đã lấy về.

**Ký và kiểm giấy.** Worker `issue-document` nạp người ký của phường trước khi dựng PDF, nên OpenBao tắt thì việc thất bại mà chưa lưu gì. `renderConfirmation` vẽ khối chữ ký nhìn thấy được ("Ký số bởi: UBND …", `Gốc tin cậy mô phỏng`, thời điểm ký) và chỗ giữ chữ ký `SubFilter ETSI.CAdES.detached`; `signPdf` (`pades.js`) ký bằng `@signpdf` qua một PKCS#12 dựng trong bộ nhớ, nhúng chứng thư người ký và CA (không nhúng gốc). Băm SHA-256 ghi vào sổ là băm của tệp đã ký. `verifyPdf` không gọi mạng trừ khi tra thu hồi:

1. Không có `/ByteRange`: `khong-co-chu-ky`. Nhiều hơn một, hay vùng ký không phủ cả tệp trừ ô chữ ký (kể cả phần cập nhật thêm sau): `bi-sua`.
2. Ô chữ ký: hex viết thường, phần đệm toàn số 0, một `SignerInfo`, tối đa 8 chứng thư; băm `messageDigest` khớp SHA-256 vùng ký và chữ ký RSA trên các thuộc tính đã ký đúng. Không thì `bi-sua` (`Tài liệu đã bị sửa sau khi ký`).
3. Chuỗi tới gốc, vai `giay`. Chuỗi không về gốc: chữ ký nguyên vẹn nhưng `khong-hop-le` kèm câu `không thuộc gốc tin cậy`.
4. Dựng lại CMS như `signPdf` viết và so từng byte; khác thì `bi-sua`.
5. Thu hồi (`revocationOf`, được phép tải CRL), hạn chứng thư tại lúc kiểm. Kết quả: `hop-le`, `canh-bao` (hết hạn, chưa có hiệu lực, `Chưa kiểm được thu hồi`) hoặc `khong-hop-le` (đã thu hồi).

`GET /public/verify/:id` so băm tệp đã lưu với sổ trước (khác thì `bi-sua`), giấy không có chữ ký mà đúng băm thì `Giấy cấp trước khi có chữ ký số`, đọc tệp hay kiểm lỗi thì `Chưa kiểm được chữ ký số`; cả hai là cảnh báo, không bao giờ xanh. `POST /public/verify-pdf` nhận một tệp tới 10 MB, kiểm, tra sổ theo băm (`inLedger`), không lưu tệp. Trang `/v` và `/v/<mã>` gộp tình trạng trong sổ với kết quả chữ ký thành HỢP LỆ, CẦN LƯU Ý hoặc KHÔNG HỢP LỆ (`app/web/lib/verdict.js`).

**CRL.** Mỗi mount PKI có `config/crl expiry=168h auto_rebuild=true`; vì `auto_rebuild` làm `pki/revoke` không dựng lại CRL, `revokeSigner` (thẻ Chữ ký) và `scripts/pki-revoke.sh` gọi `pki/crl/rotate` ngay sau khi thu hồi. Chứng thư mang địa chỉ CRL `${PKI_BASE_URL}/pki/<id>/crl` (CA mang `/pki/root/crl` của stack giữ gốc); `GET /pki/:ca/:file` của BFF và của Nguồn quốc gia phục vụ CRL và chứng thư CA từ OpenBao, giữ bản công khai 30 giây. `crl.js` tải CRL (`http` hoặc `https`, không theo chuyển hướng, 5 giây, tối đa 1 MB; địa chỉ của chính instance thì đọc thẳng từ OpenBao), kiểm tên và chữ ký RSA với SHA-256 của CA phát, từ chối CRL quá `nextUpdate` hoặc cũ hơn bản đã đệm, rồi lưu vào `api.crl_cache` (khoá theo địa chỉ, kèm băm của CA phát; đọc ra thì kiểm lại chữ ký). Thu hồi xét cả người ký (theo CRL của CA) lẫn CA (theo CRL của gốc); trạng thái xấu nhất thắng. Làm mới nhắm vào CRL của người ký gói của instance, của các gói đang giữ và mọi địa chỉ đã có trong bản đệm, chạy mỗi 15 phút cùng bộ đếm của Kho, khi bấm Làm mới ở thẻ Nguồn và sau mỗi lần thu hồi ở thẻ Chữ ký. Kiểm giấy tải CRL khi bản đệm chưa được làm mới trong tiến trình hoặc cũ hơn `CRL_CACHE_HOURS`; một địa chỉ tải lỗi thì 5 phút sau mới thử lại.

| Bảng | Nội dung |
|---|---|
| `api.crl_cache` (`007_signatures.sql`) | CRL đã tải: địa chỉ, băm SHA-256 của CA phát, DER (base64), `this_update`, `next_update`, `fetched_at`. Chỉ `app_service`; `app_user` bị thu hồi mọi quyền |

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
| [0012](adr/0012-nextjs.md) | Giao diện Next.js xuất trang tĩnh, BFF giữ Fastify |
| [0013](adr/0013-goi-thu-tuc-mo.md) | Gói thủ tục mở `.tar.gz`, nguồn liên thông kiểu apt, một đường cài (phần ký Ed25519 đã được ADR 0014, 0015 thay) |
| [0014](adr/0014-openbao.md) | OpenBao giữ bí mật và cây chứng thư mô phỏng |
| [0015](adr/0015-ky-pades.md) | Ký và kiểm chữ ký trong PDF |

ADR 0001, 0003, 0005 và 0006 viết cho ứng dụng "giấy xác nhận sinh viên" trước đây; quyết định công nghệ vẫn giữ, ví dụ trong đó là của bài toán cũ.
