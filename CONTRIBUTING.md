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
# Đóng góp

Cảm ơn bạn đã quan tâm. Dự án là bài dự thi OLP Phần mềm Nguồn mở 2026, giấy phép Apache-2.0; mọi đóng góp được nhận theo cùng giấy phép đó.

## Bắt đầu

```bash
./scripts/init-env.sh && docker compose up -d     # dựng toàn bộ hệ thống
cd app && npm install && npm test                 # unit test của Tầng 2
```

Đọc [docs/architecture.md](docs/architecture.md) trước để biết việc nào thuộc Tầng 1 (`docker-compose.yml`, `platform/`) và việc nào thuộc Tầng 2 (`app/`). **Nghiệp vụ phường, xã không được đưa vào Tầng 1.** Muốn thêm hoặc sửa một thủ tục hay quy tắc, dùng Xưởng ([hướng dẫn](docs/guides/chuyen-vien-so.md)) và để Lãnh đạo Sở duyệt, không cần sửa mã. Thêm điều luật vào kho là thêm tệp trong `app/data/laws/`, chép nguyên văn từ nguồn chính thức (xem [app/data/README.md](app/data/README.md)).

Việc phù hợp cho người mới có nhãn `good first issue` ở mục Issues: bổ sung ca vào bộ đánh giá `app/eval/assistant-cases.json`, đối chiếu điều luật trong mục "Cần xác minh" của `app/data/README.md`, sửa tài liệu, thêm kiểm thử.

## Quy ước

- **Định danh** (biến, hàm, bảng, cột, mã trường, id BPMN) viết bằng tiếng Anh; **nội dung hiển thị** cho người dùng và tài liệu viết bằng tiếng Việt, văn phong trang trọng, ngắn gọn.
- **Giấy phép:** mỗi tệp mã nguồn mở đầu bằng header dài của dự án; mẫu đầy đủ, kiểu chú thích theo từng loại tệp và vị trí sau shebang nằm ở mục [Header giấy phép](#header-giấy-phép) (một dòng SPDX ngắn không đủ). Tệp JSON, JSON-LD, CSV khai báo trong `REUSE.toml`; dữ liệu của bên thứ ba khai báo kèm giấy phép riêng và văn bản giấy phép trong `LICENSES/`. Kiểm tra bằng `pipx run reuse lint`; nếu CI báo lỗi `reuse` mà máy bạn vẫn qua, tái hiện bằng `uvx --from reuse==5.1.1 reuse lint` (bản `reuse` mới hơn có thể bỏ qua lỗi mà CI bắt). Thành phần mới phải có giấy phép được OSI phê duyệt; không đưa mã nguồn của dự án khác vào kho.
- **Kiểu mã:** JavaScript ESM (Node 22), thụt lề 2 khoảng trắng, không dấu chấm phẩy, nháy đơn. Ưu tiên tạo đối tượng mới thay vì sửa tại chỗ. Hàm ngắn, xử lý lỗi rõ ràng, kiểm tra dữ liệu ở biên hệ thống.
- **SQL:** migration trong `app/sql/NNN_*.sql` phải chạy lại được nhiều lần và kết thúc bằng `NOTIFY pgrst, 'reload schema';`. Kiểm thử SQL đặt ở `app/sql/tests/`.
- **Ràng buộc sản phẩm:** AI không bao giờ tự duyệt câu trả lời hay quy tắc, chỉ trả lời có trích dẫn hoặc nhận là chưa có căn cứ; người duyệt phải khác người soạn, chặn ở cả BFF và cơ sở dữ liệu; mọi khẳng định về giấy tờ, lệ phí, thời hạn, điều kiện phải có trích dẫn trong tập truy xuất và con số trong khối trả lời do máy chủ đổ từ dữ liệu thủ tục, AI không viết số; phường cũ bị chia thì người dân tự chọn, không chọn thay; ảnh giấy tờ của người dân và bản đọc thô không bao giờ được ghi xuống cơ sở dữ liệu, SeaweedFS, đĩa, nhật ký hay chỉ mục RAG; giá trị đọc từ ảnh duy nhất được ghi là ô tờ khai người dân đã xác nhận trong hồ sơ tiền kiểm họ chủ động lưu ([ADR 0041](docs/adr/0041-tien-kiem-ho-so.md)); hồ sơ tiền kiểm và phiếu chuẩn bị không được trình bày như hồ sơ đã nộp. Thay đổi làm trái các điều này sẽ không được nhận.
- Không commit `.env`, bí mật hay dữ liệu thật của người dân.

## Header giấy phép

Mọi tệp mã nguồn mở đầu bằng khối dưới đây, viết theo kiểu chú thích của tệp: `//` cho js/mjs, `#` cho sh/yml/yaml/toml/Dockerfile, `--` cho sql, khối `<!-- ... -->` cho html/xml/md, khối `/* ... */` cho css. Tệp có dòng shebang, `<!doctype>` hay `<?xml ?>` thì khối nằm ngay sau dòng đó. Mã nằm ngay sau khối, không thêm chú thích mô tả tệp.

```
# ============================================================================
# VNeGov — Trợ Lý Thủ Tục Số
# Copyright (C) 2026  HUTECH-FOSS 2026
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#
# SPDX-License-Identifier: Apache-2.0
# For more information, visit: https://github.com/ttadev24/VNeGov
# ============================================================================
```

- Tệp không chứa được chú thích (JSON, JSON-LD, CSV) khai báo trong `REUSE.toml`.
- `scripts/check-header.sh <tệp>` kiểm một tệp có đủ khối này; `reuse lint` là phép kiểm cuối cùng.
- Không viết nguyên văn thẻ SPDX ở chỗ khác ngoài header (ví dụ trong một chuỗi mà script tìm kiếm): `reuse` đọc nó như một biểu thức giấy phép và bỏ qua tệp. Cần chuỗi đó thì ghép từ hai phần, như `scripts/check-header.sh`.

## Kiểm thử trước khi gửi

| Lệnh | Khi nào |
|---|---|
| `cd app && npm test` | Luôn luôn |
| `cd app && npm run lint` | Luôn luôn (chặn `web/` import `server/` và ngược lại) |
| `pipx run reuse lint` | Luôn luôn |
| `cd site && npm run build && npm test` | Có đổi `site/`, `docs/`, `app/data/`, `.github/`, `CONTRIBUTING.md` hoặc `README.md` (trang tài liệu dựng từ `docs/` và `CONTRIBUTING.md`, trang chủ đọc số liệu từ `app/data/`, mẫu issue và workflow từ `.github/`, kiểm thử so lệnh cài với `README.md`; bản dựng cần có `out/` thì kiểm thử mới chạy, không thì bị bỏ qua) |
| `./scripts/test-sql.sh` | Có đổi `app/sql/`: chạy mọi tệp `app/sql/tests/*.sql` trong container `postgres` của stack đang chạy (`ENV_FILE=… ` cho tệp môi trường khác `.env`). Test 037 chạy `e2e/lib/clean.sql` ngay trên stack đó, nên xoá mọi dữ liệu thử có trên stack (kể cả phần `E2E_KEEP=1` đã giữ lại); xem «Dữ liệu thử» ngay dưới bảng |
| `./scripts/smoke.sh` | Có đổi Tầng 1, cổng APISIX, OpenBao, SeaweedFS, compose hoặc dịch vụ `asr`, `tts`, `ocr`, `mcp`: kiểm token, hai quy trình Flowable đã được triển khai (bản `vong-tra-loi` mới nhất có hai bước của chặng Làm rõ), các quy tắc chặn của cổng, két bí mật, S3 có ký, bí mật không lọt vào container `app`, và (khi các dịch vụ đó chạy) giọng nói, đọc giấy tờ, MCP. Đọc cổng từ `.env` (`GATEWAY_PORT` mặc định 9080, `APP_PORT` mặc định 8000); `ENV_FILE=… ./scripts/smoke.sh` cho stack dựng từ tệp khác |
| `./scripts/e2e.sh` | Có đổi BFF, hai quy trình trong `app/processes/`, vòng trả lời của Sở, Xưởng, trợ lý, phiếu chuẩn bị hoặc đọc giấy tờ. Chạy bằng `curl` và `jq` trên stack đang chạy (cần mô hình AI và `ocr`, mất vài phút), hai kịch bản: (1) người dân đã ly hôn hỏi, trả lời hỏi lại, đọc `quyet-dinh-ly-hon.png`, nhận phiếu, thêm tờ khai vào đúng phiếu đó (mã không đổi, có việc tiếp theo và ngày hết hạn) và tờ khai PDF; (2) câu không có căn cứ, Chuyên viên soạn, Lãnh đạo duyệt, hỏi lại được trả lời từ mục tri thức; kèm đường Làm rõ không cần mô hình (câu hỏi từ quy tắc, người dân bấm một lựa chọn thành dữ kiện, lựa chọn lạ bị từ chối, chưa hết hạn chờ thì không đóng được, «Đã rõ» sang soạn). Cuối cùng quét các trang và giới hạn 10 câu mỗi phút của `/public/ask`, nên đừng chạy lại trong vòng một phút. Dù kết thúc thế nào, script cũng tự dọn dữ liệu thử (xem «Dữ liệu thử» ngay dưới bảng); nó tự tạo thủ tục thử `e2e-quy-trinh` cho phần quy trình nên không đụng thủ tục thật. Mặc định gọi `http://localhost:${APP_PORT:-8000}` và Keycloak `${KEYCLOAK_PORT:-8080}`; khi ứng dụng công bố ở cổng khác, đặt `APP_PORT`, `KEYCLOAK_PORT` trong `.env` hoặc `ENV_FILE=… ./scripts/e2e.sh`. Cần `DEMO_USER_PASSWORD` trong tệp môi trường |
| `./scripts/e2e-mcp.sh` | Có đổi `services/mcp/`, tuyến `/api/mcp/*`, trang `/truy-cap-mcp`, `compose.mcp.yml` hoặc `upgrade-mcp.sh`. Tự tạo `.env.e2e-mcp` và dựng một stack riêng (dự án `vnegov-mcp-e2e`, không mô hình AI, không giọng nói, cổng app 8100, Keycloak 8180, cổng API 9180, đổi bằng `APP_PORT`, `KEYCLOAK_PORT`, `GATEWAY_PORT`), chạy `e2e/mcp.spec.mjs` bằng Playwright rồi gỡ stack và tệp đó; in `e2e-mcp: PASS` khi đạt. `KEEP=1` giữ stack khi gỡ lỗi; `SHOTS=<thư mục>` lưu ảnh chụp màn hình |
| `./scripts/e2e-browser.sh [tệp spec]` | Có đổi giao diện hoặc đường đi giữa các màn. Chạy các luồng trình duyệt `e2e/*.spec.mjs` (trừ `mcp.spec.mjs`) bằng Playwright trên stack đang chạy của `.env` (cần mô hình AI, `ocr`, giọng nói; vài phút): người dân ở 1280 px, Hỏi đáp và chữ lớn thêm ở 360 px, vòng trả lời của Sở với hai tài khoản thử. Đọc `APP_PORT` (mặc định 8000) và `DEMO_USER_PASSWORD` từ `.env` hoặc biến môi trường; `ENV_FILE=…` cho tệp khác; `SHOTS=<thư mục>` lưu ảnh kiểm tra giao diện sáng khi máy đặt chế độ tối. Chạy xong, `e2e/teardown.mjs` dọn dữ liệu thử (xem «Dữ liệu thử» ngay dưới bảng). Dùng chung giới hạn 10 câu mỗi phút của `/public/ask` với `e2e.sh`, nên đừng chạy hai bộ cùng lúc |
| `./scripts/eval-assistant.sh [nhãn]` | Có đổi prompt, truy xuất (kể cả bước đi theo liên kết và mục tri thức), kiểm tra trích dẫn, dữ liệu địa giới hoặc điều luật. Chạy `app/eval/assistant.js` trong container `app` của stack đang chạy (cần mô hình AI), ghi `app/eval/results/assistant-<ngày>[-nhãn].json` (nhãn chỉ gồm chữ thường, số và dấu gạch ngang); kết quả đưa vào `docs/danh-gia/danh-gia-tro-ly.md` bằng tay. Nhóm `knowledge` cần mục tri thức của `./scripts/seed-demo.py` |
| `./scripts/eval-precheck.sh [nhãn]` | Có đổi prompt hoặc công cụ đoán hoàn cảnh, điền tờ khai (`app/server/precheckAi.js`), bộ quy tắc hay ô tờ khai của 1.004873, hoặc bộ ca. Chạy `app/eval/precheck.js` trong container `app` (cần ảnh `app` đã dựng và mô hình AI đang chạy), ghi `app/eval/results/precheck-<ngày>[-nhãn].json` (nhãn chỉ gồm chữ thường, số và dấu gạch ngang); kết quả đưa vào `docs/danh-gia/danh-gia-tien-kiem.md` bằng tay |
| `./scripts/eval-ocr.sh` | Có đổi dịch vụ `ocr` hoặc giấy mẫu `app/data/sample-papers/`; in độ đúng của trường, giây mỗi trang và RAM tối đa. Gọi `OCR_URL` (mặc định `http://127.0.0.1:8000`, nên cần công bố cổng của `ocr` ra máy chạy script); `OCR_CONTAINER=<tên container>` để đo RAM, `KEEP_JSON=<tệp>` để giữ kết quả. Để đo cả bước AI chọn dòng: `node scripts/eval-ocr.mjs --read-paper` (đặt `OCR_URL`, `LLM_URL`, `LLM_MODEL`); để đo đường Claude nhìn ảnh: `node scripts/eval-ocr.mjs --vision` (cần `ANTHROPIC_API_KEY`, gửi ảnh mẫu tới Anthropic, đặt `ANTHROPIC_DAILY_CALLS` từ 100 trở lên) |
| `./scripts/eval-reader.sh` | Có đổi prompt đọc tài liệu, mô hình đọc (`READER_MODEL`) hoặc `readerChecks`; cần Ollama đang chạy, ghi kết quả vào `app/eval/results/` (`ENV_FILE=.env.hcm ./scripts/eval-reader.sh`) |

**Dữ liệu thử.** `scripts/clean-test-data.sh` (chạy `e2e/lib/clean.sql` trong cơ sở dữ liệu của stack) xoá: câu hỏi có «(đợt thử» hay «(kiểm thử» và mục tri thức duyệt từ chúng (trừ mục mà một câu hỏi thật cũng trỏ tới), thủ tục mã `e2e-` hay `9.` cùng mọi hàng của chúng, và quy trình `prompt: e2e`. Không đụng sổ duyệt chỉ-thêm. `e2e.sh`, `e2e/teardown.mjs` (sau `e2e-browser.sh`) và test 037 đều gọi nó; `E2E_KEEP=1` giữ lại dữ liệu thử (riêng test 037 vẫn xoá). Chạy tay `./scripts/clean-test-data.sh` để dọn máy demo trước buổi chấm.

CI trên GitHub chạy unit test, `npm run lint`, `reuse lint`, và smoke Tầng 1 cùng kiểm thử SQL; CI không có GPU nên không chạy e2e và bộ đánh giá.

## Gửi thay đổi

1. Mở issue trước cho thay đổi lớn để thống nhất hướng.
2. Tạo nhánh từ `main`, mỗi commit một việc, thông điệp dạng `<loại>: <mô tả>` với loại là `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`, `ci`.
3. Mở pull request nêu: thay đổi gì, vì sao, đã chạy kiểm thử nào. Thay đổi hành vi cần kèm kiểm thử; thay đổi kiến trúc cần cập nhật `docs/` và thêm ADR nếu là lựa chọn công nghệ.
4. Cập nhật mục `[Unreleased]` trong [CHANGELOG.md](CHANGELOG.md) khi thay đổi người dùng thấy được.

## Báo lỗi, đề xuất

Dùng mẫu trong mục Issues. Lỗ hổng bảo mật: không đăng công khai, hãy báo riêng tư theo [SECURITY.md](SECURITY.md).
