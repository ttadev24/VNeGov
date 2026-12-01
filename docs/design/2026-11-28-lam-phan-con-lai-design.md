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
# Cách làm phần còn lại trước hạn 06/12

Ngày 28/11/2026, chốt với chủ dự án. Nội dung cần làm đã có thiết kế duyệt: [giao diện trực quan](2026-11-26-giao-dien-truc-quan-design.md) (V0–V6, G4) và [tiền kiểm](2026-11-26-tien-kiem-design.md) với [kế hoạch](2026-11-26-tien-kiem-plan.md). Tài liệu này chỉ chốt cách làm.

## Vì sao

Ban giám khảo xem repo 07–09/12, hạn gửi bài 17:00 06/12. Main ngày 28/11 (`a6f607a`) đã có phần máy chủ của Tiền kiểm nhưng chưa có đợt V nào; các task giao diện của Tiền kiểm chờ V1, V3, V4, V5. Toàn bộ phần còn lại giao cho một người làm (chốt 28/11), không chia với đồng đội.

## Phạm vi

- V0 → V6 của thiết kế giao diện trực quan, gồm 4 vướng mắc demo 26/11 (V1/V2 nhánh rẽ ở V4, V3 mất ô tờ khai ở V3, V4 dữ liệu thử ở V0).
- Tiền kiểm: Task 2, 8, 10, 14, phần giao diện của 16 và 19, 18, 20.
- G4: tài liệu Xưởng.
- Backlog «đồ thị tri thức trong Hỏi đáp»: động não riêng khi tới lượt. «Lập phiếu chuẩn bị» đã thành Tiền kiểm.

## Các cách đã cân nhắc

- **Làm tuần tự từng đợt, mỗi đợt một plan và một PR từ `main`** (đã chọn): đợt sau dựng trên `Sheet` và bộ ký hiệu của V1; plan viết khi đợt trước đã merge nên bám code thật.
- Viết plan cho mọi đợt ngay hôm nay: plan sau lệch code khi đợt trước đổi tệp. Loại.
- Chạy song song nhiều đợt: cùng đụng màn Xưởng, `DESIGN.md`, CSS chung, sinh xung đột. Loại.

## Cách làm

- **Thứ tự:** V0 → V1 → V2 → V3 → Tiền kiểm 8, 10, 16-web, 19-web → V4 + Task 18 → V5 + Task 14 → V6 → G4 → Task 2 và 20 → backlog.
- **Plan:** mỗi đợt một tệp `docs/design/2026-11-28-<đợt>-plan.md` (ngày của hôm viết), đẩy `main`.
- **Thực thi:** subagent Sonnet viết code và rà từng task; Opus rà cả nhánh cuối đợt. Code không có dấu vết công cụ AI, không thẻ `ponytail:`. Một hook, quyền hay chốt chặn từ chối thì subagent dừng và báo, không lách.
- **Kiểm trước khi merge** (CI tắt từ 22/11): `npm test`, `npm run lint`, `uvx reuse lint`, `scripts/smoke.sh`, `scripts/test-sql.sh` khi có migration, `scripts/e2e.sh` và e2e trình duyệt khi đợt đụng giao diện.
- **Merge:** người làm tự merge mỗi PR (`gh pr merge --merge`) khi các kiểm tra trên máy xanh (chủ dự án cho phép 28/11), rồi `git pull --ff-only`.
- **Báo:** cuối mỗi đợt một dòng: PR, số test, phần còn lại.

## Để lại cho người làm

Chia task và PR trong từng đợt, các chi tiết thiết kế mục 14 của bản giao diện trực quan.
