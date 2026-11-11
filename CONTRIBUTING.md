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
# Đóng góp

Cảm ơn bạn đã quan tâm. Dự án là bài dự thi OLP Phần mềm Nguồn mở 2026, giấy phép Apache-2.0; mọi đóng góp được nhận theo cùng giấy phép đó.

## Bắt đầu

```bash
./scripts/init-env.sh && docker compose up -d     # dựng toàn bộ hệ thống
cd app && npm install && npm test                 # unit test của Tầng 2
```

Đọc [docs/architecture.md](docs/architecture.md) trước để biết việc nào thuộc Tầng 1 (`docker-compose.yml`, `platform/`) và việc nào thuộc Tầng 2 (`app/`). **Nghiệp vụ phường, xã không được đưa vào Tầng 1.** Muốn thêm một thủ tục mới, dùng trình thiết kế ([hướng dẫn](docs/guides/them-quy-trinh.md)), không cần sửa mã. Thêm điều luật vào kho là thêm tệp trong `app/data/laws/`, chép nguyên văn từ nguồn chính thức (xem [app/data/README.md](app/data/README.md)).

Việc phù hợp cho người mới có nhãn `good first issue` ở mục Issues: bổ sung ca vào bộ đánh giá `app/eval/assistant-cases.json`, đối chiếu điều luật trong mục "Cần xác minh" của `app/data/README.md`, sửa tài liệu, thêm kiểm thử.

## Quy ước

- **Định danh** (biến, hàm, bảng, cột, mã trường, id BPMN) viết bằng tiếng Anh; **nội dung hiển thị** cho người dùng và tài liệu viết bằng tiếng Việt, văn phong trang trọng, ngắn gọn.
- **Giấy phép:** mỗi tệp mã nguồn mở đầu bằng header dài của dự án; mẫu đầy đủ, kiểu chú thích theo từng loại tệp và vị trí sau shebang nằm ở mục 2 của `CLAUDE.md` (một dòng SPDX ngắn không đủ). Tệp JSON, JSON-LD, CSV khai báo trong `REUSE.toml`; dữ liệu của bên thứ ba khai báo kèm giấy phép riêng và văn bản giấy phép trong `LICENSES/`. Kiểm tra bằng `pipx run reuse lint`; nếu CI báo lỗi `reuse` mà máy bạn vẫn qua, tái hiện bằng `uvx --from reuse==5.1.1 reuse lint` (bản `reuse` mới hơn có thể bỏ qua lỗi mà CI bắt). Thành phần mới phải có giấy phép được OSI phê duyệt; không đưa mã nguồn của dự án khác vào kho.
- **Kiểu mã:** JavaScript ESM (Node 22), thụt lề 2 khoảng trắng, không dấu chấm phẩy, nháy đơn. Ưu tiên tạo đối tượng mới thay vì sửa tại chỗ. Hàm ngắn, xử lý lỗi rõ ràng, kiểm tra dữ liệu ở biên hệ thống.
- **SQL:** migration trong `app/sql/NNN_*.sql` phải chạy lại được nhiều lần và kết thúc bằng `NOTIFY pgrst, 'reload schema';`. Kiểm thử SQL đặt ở `app/sql/tests/`.
- **Ràng buộc sản phẩm:** AI không bao giờ tự duyệt hay từ chối hồ sơ, chỉ trả lời có trích dẫn, cảnh báo có trích dẫn hoặc chuyển cán bộ; mọi khẳng định về giấy tờ, lệ phí, thời hạn, điều kiện phải có trích dẫn trong tập truy xuất; phường cũ bị chia thì người dân tự chọn, không chọn thay; trang kiểm chứng công khai chỉ lộ họ tên viết tắt. Thay đổi làm trái các điều này sẽ không được nhận.
- Không commit `.env`, bí mật hay dữ liệu thật của người dân.

## Kiểm thử trước khi gửi

| Lệnh | Khi nào |
|---|---|
| `cd app && npm test` | Luôn luôn |
| `cd app && npm run lint` | Luôn luôn (chặn `web/` import `server/` và ngược lại) |
| `pipx run reuse lint` | Luôn luôn |
| `./scripts/test-sql.sh` | Có đổi `app/sql/` (cần hệ thống đang chạy) |
| `./scripts/smoke.sh` | Có đổi Tầng 1 |
| `./scripts/e2e.sh` | Có đổi BFF, khuôn BPMN, trình thiết kế hoặc luồng cấp giấy (cần mô hình AI, mất vài phút) |
| `./scripts/e2e-mcp.sh` | Có đổi `mcp/`, tuyến `/api/mcp/*`, trang `/truy-cap-mcp`, `compose.mcp.yml` hoặc `upgrade-mcp.sh` (tự dựng một stack riêng không có mô hình AI rồi gỡ đi, mất vài phút; `KEEP=1` để giữ stack khi gỡ lỗi) |
| `./scripts/test-federation.sh` | Có đổi gói, nguồn hoặc Kho (dựng ba stack, **xoá dữ liệu** của `hcm` và `dong-nai`, mất vài phút) |
| `./scripts/eval-assistant.sh` | Có đổi prompt, truy xuất, kiểm tra trích dẫn, dữ liệu địa giới hoặc điều luật; ghi kết quả vào `docs/danh-gia-tro-ly.md` |
| `./scripts/eval-reader.sh` | Có đổi prompt đọc tài liệu, mô hình đọc (`READER_MODEL`) hoặc `readerChecks`; cần Ollama đang chạy, ghi kết quả vào `app/eval/results/` (`ENV_FILE=.env.hcm ./scripts/eval-reader.sh`) |

CI trên GitHub chạy unit test, `npm run lint`, `reuse lint`, và smoke Tầng 1 cùng kiểm thử SQL; CI không có GPU nên không chạy e2e và bộ đánh giá.

## Gửi thay đổi

1. Mở issue trước cho thay đổi lớn để thống nhất hướng.
2. Tạo nhánh từ `main`, mỗi commit một việc, thông điệp dạng `<loại>: <mô tả>` với loại là `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`, `ci`.
3. Mở pull request nêu: thay đổi gì, vì sao, đã chạy kiểm thử nào. Thay đổi hành vi cần kèm kiểm thử; thay đổi kiến trúc cần cập nhật `docs/` và thêm ADR nếu là lựa chọn công nghệ.
4. Cập nhật mục `[Unreleased]` trong [CHANGELOG.md](CHANGELOG.md) khi thay đổi người dùng thấy được.

## Báo lỗi, đề xuất

Dùng mẫu trong mục Issues. Lỗ hổng bảo mật: không đăng công khai, hãy báo riêng tư theo [SECURITY.md](SECURITY.md).
