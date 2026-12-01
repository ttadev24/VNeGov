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
# ADR 0040: Agent của Xưởng chạy theo kịch bản cố định

Trạng thái: chấp nhận. Thiết kế: [docs/design/2026-11-24-xuong-agent-design.md](../design/2026-11-24-xuong-agent-design.md), mục 1 đến 6; kế hoạch [G0 đến G2](../design/2026-11-24-xuong-agent-g0-g2-plan.md).

## Bối cảnh

Thử tay Xưởng ngày 24/11/2026 cho thấy người làm lúng túng ở gần như mọi bước: không biết dòng đỏ là lỗi hay bình thường, không hiểu vì sao «đủ 7 bước» mà vẫn thiếu bước kết thúc. Người dùng đích là công chức Sở, phần lớn trung niên và lớn tuổi; người xem demo không chuyên. Cả hai cần thấy AI đang làm gì và vì sao, không chỉ thấy kết quả. Hệ thống phải chạy được không cần mạng ngoài với `qwen3:4b-instruct`, các lần chạy ra cùng một chuỗi việc, và đề xuất chưa được người rà không được lọt vào gói trình.

## Quyết định

- **Agent theo kịch bản cố định.** «Trợ lý dựng thủ tục» (`dung-thu-tuc`) là một chuỗi bước khai báo sẵn, mỗi bước gọi đúng một công cụ; mô hình không chọn bước kế. Bộ điều phối là mã của nhóm (`app/server/agent/script.js`), bọc các hàm Xưởng đã có.
- **Registry trong repo.** Agent, công cụ (kèm quyền `read`, `suggest`, `draft`) và kỹ năng (`SKILL.md` kèm mã băm) nằm trong `app/server/agent/`; thêm hay đổi chỉ qua PR. `GET /api/agents` chỉ đọc.
- **Chữ agent nói không do mô hình viết.** Máy chủ ghép từ mẫu câu trong kỹ năng với dữ liệu kết quả công cụ.
- **Sự kiện ghi cơ sở dữ liệu trước, phát sau.** Mỗi sự kiện có `seq` tăng dần trong lượt, lưu ở `api.agent_events` rồi mới gửi tới người đang nghe. Chạy lại một bước, trả lời câu hỏi và câu chat sau lượt dựng lại trạng thái từ các sự kiện, không từ bộ nhớ.
- **SSE để theo dõi.** Một đường `text/event-stream` gửi lại sự kiện đã có rồi sự kiện mới, nối lại bằng `Last-Event-ID`.
- **Giữ 90 ngày, trừ lượt gắn gói.** Lượt cũ hơn `AGENT_RUN_RETENTION_DAYS` ngày (mặc định `90`) bị xoá cùng sự kiện. Trình gói thành công thì lượt mới nhất của người trình cho thủ tục đó, nếu chưa gắn gói nào, được gắn mã gói và không bị xoá theo thời hạn.
- **Agent không duyệt.** Công cụ không gọi đường trình hay duyệt, không ghi quy tắc hay quy trình đang dùng; chỉ ghi bản nháp, đề xuất, lần đọc tờ khai, dòng chữ nguồn, và dòng thủ tục nháp mới khi mã chưa có.

Các chỗ khác thiết kế:

- Tệp được tải lên bằng một đường riêng (`POST /api/designer/agent/files`), không gửi multipart cùng lệnh tạo lượt.
- Các đường tạo và điều khiển lượt trả 202.
- `tra_ma_thu_tuc` có quyền `draft` và tự ghi `services.draft` (tạo dòng `services` cho mã mới) trong lúc lượt chạy: thiết kế mục 5 ghi công cụ này chỉ đọc, mục 6.10 cho route tạo lượt ghi trước khi bắt đầu.
- Thiết kế mục 3 chỉ cho lưu tên tệp và mã băm, nhưng đọc tờ khai lưu tệp gốc vào SeaweedFS và dòng chữ của tệp vào `api.service_readings`, phác quy trình và trích căn cứ lưu dòng chữ tệp vào `api.workflow_sources`, và `step.done` giữ câu trích của từng bước quy trình (xem Hệ quả).

Trang theo dõi lượt chạy chưa có (làm ở đợt sau). Khi làm, trang phải đọc dòng sự kiện bằng `fetch` kèm header `Authorization: Bearer`, không bằng `EventSource`, vì `EventSource` không gửi được header đó.

## Các cách đã cân nhắc

- **Agent tự quyết bước kế tiếp (không chọn).** Cần Claude, dễ đi lạc với mô hình 4 tỉ tham số, mỗi lần demo một khác.
- **Dùng Mastra làm framework (không chọn).** Phần AI đang chạy được giữ nguyên và bọc thành công cụ bằng mã của nhóm; chỉ lấy cảm hứng giao diện từ Mastra Studio.
- **Quản trị công cụ và kỹ năng trên web (không chọn).** Cấp quyền không qua rà mã, lại thêm vai và migration.
- **Lưu lượt chạy chỉ trong phiên, hoặc chỉ lưu tóm tắt (không chọn).** Tải lại trang là mất, và Lãnh đạo không xem được lý do.

## Hệ quả

- Tập việc và thứ tự phụ thuộc cố định, nhưng các bước song song xong theo thứ tự thật, nên chuỗi sự kiện giữa hai lần chạy có thể khác nhau; giao diện và kiểm thử không so cả chuỗi.
- Một tiến trình BFF: khoá «một lượt đang chạy cho mỗi người và thủ tục», việc huỷ lượt và tệp của lượt đều ở trong bộ nhớ. Khởi động lại thì tệp mất, lượt đang chạy hay đang chờ thành `loi` với sự kiện `run.error` mã `bff-restart`. Chạy nhiều bản BFF thì phải đưa các thứ này vào cơ sở dữ liệu.
- Dấu vết chỉ thêm: `app_service` không xoá được lượt hay sự kiện (chỉ hàm dọn theo thời hạn xoá), và không sửa được sự kiện. «Làm lại từ đầu» không xoá lượt chạy.
- `step.done` giữ đủ giá trị AI đề xuất, gồm câu trích nguồn của từng bước quy trình, nên câu trong tài liệu nằm trong `api.agent_events` tới hết thời hạn giữ (lâu hơn nếu lượt gắn gói). Đổi lại, màn duyệt sau này so được đề xuất với bản đã trình.
- Mã băm kỹ năng trong dấu vết là mã băm tệp `SKILL.md`. Câu lệnh gửi mô hình vẫn là hằng trong mã; kiểm thử buộc ba kỹ năng gọi mô hình chứa đúng các chuỗi đó.
- `model` và `provider` của lượt là của trợ lý lúc tạo lượt; đọc tờ khai và đề xuất quy tắc luôn chạy mô hình cục bộ, và phác quy trình có thể lùi về Ollama mà dấu vết không đổi hai trường này.
- Thêm migration `034_agent_runs.sql` và hai biến `AGENT_RUN_RETENTION_DAYS`, `AGENT_FILE_TTL_MINUTES`. Không thêm thư viện hay dịch vụ Docker.
