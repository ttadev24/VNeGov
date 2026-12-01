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
# ADR 0027: Vòng trả lời của Sở chạy trên Flowable, bốn mắt chặn ở cơ sở dữ liệu

Trạng thái: chấp nhận. Giữ nguyên lựa chọn Flowable của [ADR 0005](0005-flowable.md); thay việc sinh BPMN theo từng thủ tục của [ADR 0010](0010-thiet-ke-thu-tuc.md). Phần "trạng thái chờ người dân nằm ở bảng" đã được [ADR 0033](0033-chang-lam-ro-trong-flowable.md) thay: chặng Làm rõ có bước riêng trong quy trình.

## Bối cảnh

Câu hỏi trợ lý không trả lời được phải đến tay người có thẩm quyền, được soạn, được duyệt bởi người khác, rồi trả về cho người hỏi và thành tri thức dùng lại. Bản cũ chỉ có hàng đợi "câu hỏi chuyển đến" mà một vai đọc, không ai bắt buộc trả lời. Cần: hai vai, kiểm bốn mắt (người duyệt khác người soạn) chặn ở cả máy chủ lẫn cơ sở dữ liệu, hạn trả lời, và vết để đối soát. Thiết kế: [docs/design/2026-11-13-luong-moi-design.md](../design/2026-11-13-luong-moi-design.md), mục 7.

## Quyết định

**Hai quy trình cố định**, triển khai lúc khởi động và thử lại mỗi 30 giây cho tới khi Flowable lên (`app/processes/`):

- `vong-tra-loi`: Phân loại (`chuyen-vien-so`) rồi hoặc kết thúc (gắn mục tri thức có sẵn hoặc gộp vào câu đang chờ), hoặc Soạn (`chuyen-vien-so`), Lãnh đạo duyệt (`lanh-dao-so`); duyệt thì kết thúc, trả về thì quay lại Soạn.
- `duyet-ban-thao`: một quy trình chung cho bản thảo quy tắc, thông tin thủ tục và bản sửa mục tri thức. Lãnh đạo duyệt: duyệt thì kết thúc, trả về thì sang Chuyên viên sửa rồi quay lại duyệt.

**Tầng nghiệp vụ ở BFF.** Flowable giữ trạng thái và việc của từng người; BFF khởi động quy trình, đọc và hoàn thành việc qua REST bằng token `vnegov-bff`. Người hỏi không có tài khoản nên không bao giờ chạm Flowable.

**Hai vai** `chuyen-vien-so` và `lanh-dao-so` của Keycloak, ba cổng ở `app/server/roles.js`: `staffAny`, `cvOnly` (soạn, lưu, gửi duyệt) và `ldOnly` (duyệt, trả về, đối soát sổ, quản trị MCP). Test `routes/roles.test.js` liệt kê các tuyến của Xưởng (`/api/designer`) và của MCP (`/api/mcp/`) với cổng của chúng; các tuyến câu hỏi, bản thảo, quy tắc, kho tri thức và điều hành dùng cùng ba cổng.

**Trạng thái câu hỏi** (`api.questions.status`): `moi`, `dang-soan`, `cho-dan` (chuyên viên hỏi thêm người dân; câu trả lời của người dân vào `api.question_messages`), `cho-duyet`, `da-tra-loi`, `da-gop`. Trạng thái chờ người dân nằm ở bảng, không phải ở quy trình: tiến trình Flowable đứng ở bước Soạn trong lúc chờ. (Đã thay bởi [ADR 0033](0033-chang-lam-ro-trong-flowable.md).) Chuyển trạng thái là một PATCH có điều kiện trên trạng thái cũ (`claim`), nên hai yêu cầu đến cùng lúc thì một bên nhận 409.

**Bốn mắt hai lớp.** BFF trả 409 khi người duyệt trùng người soạn; hàm SQL `approve_answer` và `approve_draft` ném lỗi `P0403` và các bảng `api.knowledge_items`, `api.drafts` và `api.approval_events` có `CHECK (drafted_by <> approved_by)` (hoặc tương đương cho bản thảo). Một lỗi ở BFF không thể bỏ qua lớp cơ sở dữ liệu.

**Người soạn là người lưu cuối cùng.** `drafted_by` được đặt mỗi lần `PUT` lưu nháp. Chỉ `chuyen-vien-so` lưu và chỉ `lanh-dao-so` duyệt, nên trong cấu hình bình thường hai người khác nhau. Một tài khoản mang cả hai vai là lỗi cấu hình và làm yếu bốn mắt (hệ quả bên dưới).

**Khi duyệt**, trong một giao dịch SQL: lưu câu trả lời cho mọi câu hỏi gắn với nó, tạo mục tri thức, ghi một dòng sổ ([ADR 0028](0028-tri-thuc-json-ld.md)). Sau giao dịch, chạy nền, BFF cập nhật chỉ mục RAG.

**Hạn trả lời** tính theo ngày lịch: `due_at = lúc gửi + ANSWER_DUE_DAYS ngày` (mặc định 2). Hệ thống không tính giờ làm việc hay ngày lễ. Khi người dân trả lời lời hỏi thêm, `due_at` được cộng thêm đúng khoảng thời gian câu đã chờ họ.

**Nháp AI.** `POST /api/questions/:id/draft-ai` soạn nháp bằng cùng bộ RAG và cùng máy kiểm của trợ lý nhưng không ghi gì. Mỗi lần lưu chạy ba phép kiểm (trích dẫn hợp lệ, con số khớp nguồn, luật còn hiệu lực); không trình được khi một phép báo lỗi.

## Hệ quả

- Hệ quả của "người lưu cuối cùng": nếu một người giữ cả hai vai, người đó có thể sửa một nháp của người khác rồi tự duyệt. Cơ sở dữ liệu không chặn được vì lúc đó `drafted_by` đã là chính họ. Đây là yêu cầu cấu hình (hai tài khoản thử riêng cho hai vai), không phải hạn chế của mã.
- Gắn mục có sẵn trả lời người hỏi ngay, không qua Lãnh đạo Sở duyệt lại, vì mục đó đã được duyệt.
- Câu gộp có trạng thái `da-gop`; quy trình của nó kết thúc ngay sau Phân loại và nó nhận câu trả lời khi câu chính được duyệt.
- Không gửi SMS hay email: người hỏi mở trang theo dõi bằng mã.
- Khi Flowable ngừng, trang công khai vẫn chạy; gửi câu hỏi lỗi cho tới khi quy trình được triển khai lại.
