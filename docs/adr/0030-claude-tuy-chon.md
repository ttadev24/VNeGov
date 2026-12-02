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
# ADR 0030: Claude Haiku là nhà cung cấp mô hình tuỳ chọn của trợ lý

Trạng thái: chấp nhận. Bổ sung [ADR 0006](0006-ollama-qwen3.md) và [ADR 0011](0011-arm64-va-mo-hinh.md). Phần «tuỳ chọn, mặc định tắt» được thay bởi [ADR 0034](0034-claude-mac-dinh.md).

## Bối cảnh

Trợ lý hỏi đáp chạy `qwen3:4b-instruct` qua Ollama trên máy của đơn vị. Mô hình nhỏ này đôi khi gọi công cụ sai dạng, hỏi lại vụng và trả lời "không có căn cứ" cho câu hỏi đáng ra trả lời được. Một đơn vị có ngân sách có thể muốn một mô hình mạnh hơn mà không phải mua GPU lớn. Thiết kế: [docs/design/2026-11-14-tro-ly-thong-minh-design.md](../design/2026-11-14-tro-ly-thong-minh-design.md), mục 5.1.

## Quyết định

**Tuỳ chọn, mặc định tắt.** `LLM_PROVIDER` mặc định là `ollama`. Chỉ khi `LLM_PROVIDER=anthropic` và có `ANTHROPIC_API_KEY` thì `chat()` của `app/server/agent.js` gọi Claude (`ANTHROPIC_MODEL`, mặc định `claude-haiku-5-5`) qua `@anthropic-ai/sdk` (Apache-2.0). Đặt `anthropic` mà thiếu khoá thì máy chủ cảnh báo một lần lúc khởi động và chạy như `ollama`.

**Phạm vi hẹp.** Chỉ trả lời hỏi đáp (kể cả `hoi_tro_ly` qua MCP) và nháp AI của chuyên viên dùng nhà cung cấp đã chọn. Đối chiếu luật và gợi ý quy tắc gọi `localChat()`, luôn là Ollama: dữ liệu đã lưu giữ một nguồn gốc biết rõ. Đọc giấy tờ ban đầu cũng luôn là Ollama, nhưng [ADR 0031](0031-doc-giay-bang-mo-hinh-thi-giac.md) cho đơn vị chọn gửi ảnh tới Claude bằng `PAPER_PROVIDER=anthropic`; mặc định vẫn là nội bộ.

**Ẩn dữ liệu cá nhân trước khi gửi.** Câu hỏi và lịch sử đi qua `redact()` (`app/server/redact.js`): mọi dãy có từ 9 chữ số trở lên, kể cả số điện thoại và nhiều số viết liền nhau (giữa hai chữ số có thể có tới 3 dấu cách, chấm, gạch ngang, gạch dưới hoặc ngoặc, ví dụ `271.234.567`, `0901 234 567`, `(028) 3829 1234`), và email thành `[đã ẩn]`. Chỉ giữ số tiền viết dấu chấm theo nhóm ba chữ số và có chữ `đồng`, `đ`, `VNĐ` hoặc `VND` ngay sau, như `100.000.000 đồng`. Lời nhắc hệ thống chỉ chứa đoạn căn cứ công khai nên gửi nguyên văn. Không log nội dung gửi đi; lỗi chỉ log lớp lỗi và mã trạng thái.

**Không bao giờ để người dân thấy lỗi.** Lỗi phía Anthropic (mạng, 429, 5xx, quá 20 giây) thì lượt đó được trả lời lại bằng Ollama. Client Anthropic không tự thử lại (`maxRetries: 0`) để lượt dự phòng bắt đầu ngay. Mọi máy kiểm chạy y hệt trên kết quả, bất kể mô hình nào trả lời. Kết quả mang `model`, tên mô hình thực sự đã trả lời.

**Trần chi phí.** Ngoài giới hạn mỗi IP của `/public/ask`, `ANTHROPIC_DAILY_CALLS` (mặc định 2000) giới hạn số lượt gọi Claude mỗi ngày, đếm trong bộ nhớ và đặt lại lúc 0 giờ giờ Việt Nam. Vượt trần thì lượt đó dùng Ollama. Lời gọi Claude không xếp hàng trong `llmQueue`, vì hàng đợi đó chỉ để chia GPU.

**Minh bạch.** `GET /public/assistant` trả `{ provider, model }` để giao diện ghi rõ khi câu hỏi được gửi tới Claude.

## Hệ quả

- Cài từ mã nguồn không đổi: `./scripts/init-env.sh && docker compose up -d` chạy đủ mọi chức năng mà không cần khoá hay tài khoản Anthropic. `init-env.sh` chỉ thêm các biến với giá trị mặc định và khoá rỗng.
- Khi bật, câu hỏi (đã ẩn số) ra khỏi máy và tới máy chủ của Anthropic ở nước ngoài. Bộ lọc không bắt được tên người, địa chỉ hay số viết bằng chữ. Đơn vị bật tuỳ chọn này tự chịu trách nhiệm về khoá API, chi phí và việc chuyển dữ liệu ra nước ngoài.
- Claude không phải mô hình mã nguồn mở và không được đóng gói kèm. Mọi mô hình trong bản cài mặc định vẫn có giấy phép OSI.
- Haiku 5.5 từ chối `temperature`, `top_p` khác mặc định, nên lượt gọi Claude không có `temperature` hay `seed`. Hai lượt hỏi giống nhau có thể nhận hai câu trả lời khác nhau, còn máy kiểm thì vẫn như cũ.
- Bộ đếm lượt trong bộ nhớ nên khởi động lại thì đếm lại từ đầu, và mỗi tiến trình đếm riêng.
