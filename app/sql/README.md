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
# app/sql — Bảng, hàm và quyền của Tầng 2 trong PostgreSQL
Các migration SQL dựng schema `api` cho ứng dụng: bảng, hàm và quyền theo role. PostgREST mở schema này ra qua cổng `/data`. Cơ sở dữ liệu, các role và schema `api` rỗng do `platform/postgres/init.sh` tạo trước.

## Vị trí trong hệ thống

- Tầng 2, phần dữ liệu. Dịch vụ `app-migrate` trong `app/compose.yml` (ảnh `pgvector/pgvector:0.8.7-pg17`) chạy lần lượt mọi `/sql/*.sql` theo thứ tự tên bằng `psql -v ON_ERROR_STOP=1`, mỗi lần `docker compose up`. Một tệp lỗi thì dừng.
- Dịch vụ `app` chỉ khởi động khi `app-migrate` kết thúc thành công.
- `app-migrate` gắn `app/data` và tệp địa giới `AREAS_FILE` (vào `/areas/areas.csv`, `002_areas.sql` nạp tệp này).
- Quyết định liên quan: [ADR 0003: PostgreSQL + PostgREST](../../docs/adr/0003-postgrest.md), [ADR 0009: RAG trích dẫn, embedding trong pgvector](../../docs/adr/0009-rag-trich-dan.md).

## Cấu trúc

| Tệp | Việc của nó |
|---|---|
| `002_areas.sql` | `api.areas`, `api.legacy_areas`: phường, xã mới và đơn vị cũ, nạp từ `/areas/areas.csv` |
| `004_knowledge.sql`, `005_match.sql`, `010_law_validity.sql` | Luật, điều luật, thủ tục, đoạn RAG `api.chunks` và hàm `api.match_chunks`; ngày hết hiệu lực của luật |
| `018_questions.sql`, `019_knowledge.sql`, `020_approval_ledger.sql`, `021_drafts.sql` | Câu hỏi, mục tri thức, sổ duyệt chỉ-thêm `api.approval_events`, bản thảo và `api.approve_draft` |
| `014_rules.sql`, `017_service_versions.sql`, `028_service_workflows.sql`, `030_bundles.sql` | Quy tắc, phiên bản thủ tục, quy trình và gói duyệt |
| `022_dashboard.sql` và các tệp sửa `api.dashboard_stats` (tới `040_dashboard_answered.sql`: câu Sở đã trả lời, tỷ lệ đúng hạn, số của khoảng liền trước) | Số liệu bảng điều hành |
| `031_trial_runs.sql`, `034_agent_runs.sql` | Lượt chạy thử quy trình, lượt chạy agent của Xưởng |
| `013_mcp.sql`, `041_mcp_levels.sql`, `042_service_draft_by.sql` | Nhật ký MCP `api.mcp_events`; loại sự kiện đổi mức và lưu bản nháp (cột `ref`); cột `services.draft_by` ghi tài khoản lưu bản nháp |
| `tests/NNN_tên_test.sql` | Kiểm thử SQL, thường cùng số với migration nó kiểm |

### Quy ước migration

- Tên tệp `NNN_tên.sql`, ba chữ số, tăng dần. Thứ tự chạy là thứ tự tên.
- Mỗi tệp chạy lại được nhiều lần (`CREATE TABLE IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`…), vì nó chạy ở mọi lần `up`.
- Mỗi tệp kết thúc bằng `NOTIFY pgrst, 'reload schema';` để PostgREST đọc lại schema.
- Migration sau có thể định nghĩa lại hàm của migration trước (ví dụ `api.approve_draft`, `api.dashboard_stats`); bản ở tệp số lớn hơn là bản có hiệu lực.

## Chạy và kiểm thử

Migration tự chạy khi stack lên. Lệnh dưới chạy riêng migration, rồi kiểm thử SQL trong container `postgres`; cả hai cần stack đang chạy:

```bash
docker compose -f docker-compose.yml -f app/compose.yml run --rm app-migrate
./scripts/test-sql.sh                      # mọi tệp app/sql/tests/*.sql
ENV_FILE=.env.hcm ./scripts/test-sql.sh    # stack dựng từ tệp môi trường khác
```

- Mỗi tệp kiểm thử mở `BEGIN`, kiểm bằng `ASSERT` trong khối `DO`, rồi `ROLLBACK`. Phần lớn thử quyền bằng `SET LOCAL ROLE`.
- Ngoại lệ là `tests/037_clean_test.sql`: không rollback. `test-sql.sh` chạy phần trên dòng `-- CLEAN`, rồi `e2e/lib/clean.sql`, rồi phần dưới. Vì vậy chạy `test-sql.sh` sẽ xoá mọi dữ liệu thử đang có trên stack đó.
- Job `platform` của CI chạy `app-migrate` rồi `./scripts/test-sql.sh` trên Tầng 1.

## Cấu hình

- `POSTGRES_PASSWORD`: mật khẩu `app-migrate` dùng để vào `postgres`; `./scripts/init-env.sh` sinh.
- `AREAS_FILE`: tệp địa giới trong `app/data/` được nạp, mặc định `areas-hcm.csv`.
- `ENV_FILE`: tệp môi trường mà `test-sql.sh` đọc, mặc định `.env`.

Các biến khác: mục [Cấu hình](../../README.md#cấu-hình) của README.

## Xem thêm

- [README](../../README.md)
- [docs/architecture.md](../../docs/architecture.md)
- [CONTRIBUTING.md](../../CONTRIBUTING.md): quy ước SQL và bảng kiểm thử trước khi gửi
