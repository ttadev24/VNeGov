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
<div align="center">
  <a href="https://ttadev24.github.io/VNeGov/">
    <img src="site/app/icon.svg" alt="Biểu tượng VNeGov: búp sen số" width="96" />
  </a>

  <h1>VNeGov – Trợ Lý Thủ Tục Số</h1>
  <p><strong>Hỏi thủ tục. Chuẩn bị đủ giấy tờ trước khi nộp.</strong></p>
  <p>Trợ lý nguồn mở giúp người dân TP.HCM hỏi thủ tục hành chính, đọc giấy tờ mình đang có<br />và mang về một phiếu chuẩn bị có điều luật làm căn cứ, trước khi nộp trên Cổng Dịch vụ công.</p>

  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/Gi%E1%BA%A5y%20ph%C3%A9p-Apache--2.0-c81e1e?style=flat-square" alt="Giấy phép: Apache-2.0" /></a>
    <a href="REUSE.toml"><img src="https://img.shields.io/badge/REUSE-tu%C3%A2n%20th%E1%BB%A7-d9a521?style=flat-square" alt="Tuân thủ REUSE" /></a>
    <a href="https://github.com/ttadev24/VNeGov/actions/workflows/ci.yml"><img src="https://github.com/ttadev24/VNeGov/actions/workflows/ci.yml/badge.svg" alt="Trạng thái CI" /></a>
    <a href="https://github.com/ttadev24/VNeGov/releases"><img src="https://img.shields.io/github/v/release/ttadev24/VNeGov?style=flat-square&color=1c1917&label=b%E1%BA%A3n%20ph%C3%A1t%20h%C3%A0nh" alt="Bản phát hành mới nhất" /></a>
    <img src="https://img.shields.io/badge/Docker%20Compose-v2.24%2B-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Compose v2.24 trở lên" />
    <img src="https://img.shields.io/badge/Next.js-%2B%20Fastify-171717?style=flat-square&logo=nextdotjs" alt="Next.js và Fastify" />
    <img src="https://img.shields.io/badge/PostgreSQL-17%20%2B%20pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 17 với pgvector" />
    <a href="https://github.com/ttadev24/VNeGov/stargazers"><img src="https://img.shields.io/github/stars/ttadev24/VNeGov?style=flat-square&color=d9a521" alt="Số sao GitHub" /></a>
  </p>

  <p>
    <a href="https://olp.hutech.online:8443"><strong>Dùng thử</strong></a> &nbsp;·&nbsp;
    <a href="#cài-đặt-và-chạy">Cài đặt</a> &nbsp;·&nbsp;
    <a href="#tính-năng">Tính năng</a> &nbsp;·&nbsp;
    <a href="#kiến-trúc">Kiến trúc</a> &nbsp;·&nbsp;
    <a href="https://ttadev24.github.io/VNeGov/">Trang tài liệu</a> &nbsp;·&nbsp;
    <a href="CONTRIBUTING.md">Đóng góp</a>
  </p>

  <br />
  <img src="docs/assets/vnegov-banner.gif" alt="Một câu hỏi được gõ ra: Ở Bến Nghé cũ, xin giấy xác nhận độc thân cần gì? Một đường căn cứ nối phường cũ, phường mới, thủ tục 1.004873 và Điều 22 NĐ 123/2015 tới phiếu chuẩn bị: 4.000 đồng lệ phí, 3 ngày làm việc, 2 giấy bắt buộc" width="100%" />
</div>

## Vì sao có VNeGov

Từ 01/7/2025 cả nước còn 34 tỉnh, thành phố và 3.321 đơn vị hành chính cấp xã, không còn cấp huyện. TP.HCM mới gộp TP.HCM, Bình Dương và Bà Rịa - Vũng Tàu: theo dữ liệu dùng ở đây, 441 phường, xã cũ nay thuộc 168 đơn vị cấp xã mới. Người dân không biết phường cũ nay là phường nào, thủ tục nộp ở đâu, cần giấy gì và lệ phí bao nhiêu; cán bộ một cửa phải trả lời lặp lại những câu đó. Nộp hồ sơ thì đã có Cổng Dịch vụ công và VNeID, còn **bước chuẩn bị** trước khi nộp thì chưa ai lo.

<table>
  <tr>
    <td width="33%" valign="top"><strong>01 / Trả lời có căn cứ</strong><br /><br />Mỗi khẳng định về giấy tờ, lệ phí, thời hạn gắn với một Điều luật hoặc thủ tục. Con số do máy chủ lấy từ dữ liệu đã duyệt, AI không viết số.</td>
    <td width="33%" valign="top"><strong>02 / Chuẩn bị đủ giấy</strong><br /><br />Người dân chụp giấy tờ mình có, trợ lý cho biết còn thiếu gì, rồi lập phiếu chuẩn bị kèm tờ khai điền sẵn. Ảnh không được lưu.</td>
    <td width="33%" valign="top"><strong>03 / Sở trả lời một lần</strong><br /><br />Câu chưa có căn cứ đi vào vòng trả lời của Sở Tư pháp (bốn mắt), rồi thành mục tri thức JSON-LD để người sau hỏi được trả lời ngay.</td>
  </tr>
</table>

<details>
<summary><strong>Mục lục</strong></summary>

- [Dùng thử](#dùng-thử)
- [Tính năng](#tính-năng)
- [Cài đặt và chạy](#cài-đặt-và-chạy)
- [Cấu hình](#cấu-hình)
- [Kiến trúc](#kiến-trúc)
- [Đánh giá và hạn chế](#đánh-giá-và-hạn-chế)
- [Phát triển](#phát-triển)
- [Tài liệu](#tài-liệu)
- [Cộng đồng](#cộng-đồng)
- [Giấy phép](#giấy-phép)

</details>

## Dùng thử

**[Mở VNeGov trên máy demo](https://olp.hutech.online:8443)** · Hỏi đáp, thủ tục, phiếu chuẩn bị, theo dõi câu hỏi và dữ liệu mở dùng được ngay, không cần tài khoản. Khu của Sở cần tài khoản thử do nhóm cấp.

### Một câu hỏi, từ đầu đến cuối

[![Tour 64 giây trên máy demo: trang chủ, hỏi phường cũ ở Hỏi đáp, danh sách thủ tục, trang Đăng ký kết hôn, phiếu chuẩn bị, đồ thị dữ liệu liên kết, nguồn dữ liệu, rồi Bảng điều hành và Hàng việc của cán bộ Sở](docs/assets/vnegov-tour.gif)](docs/assets/vnegov-tour.mp4)

Người dân hỏi "Phường Bến Nghé cũ nay là phường nào?" và nhận câu trả lời lấy từ dữ liệu địa giới, rồi xem thủ tục, lập phiếu chuẩn bị và đi qua đồ thị tới nguồn dữ liệu. Cuối tour, Lãnh đạo Sở đăng nhập để xem Bảng điều hành và Hàng việc.
### Ảnh chụp màn hình

[![Trang chủ VNeGov: ô hỏi, gợi ý nhanh, phiếu chuẩn bị mẫu và các thủ tục hỗ trợ](docs/assets/screenshots/home.png)](docs/assets/screenshots/home.png)

<table>
  <tr>
    <td width="50%"><strong>Hỏi đáp có căn cứ</strong><br /><br /><a href="docs/assets/screenshots/hoi-dap-answer.png"><img src="docs/assets/screenshots/hoi-dap-answer.png" alt="Trợ lý trả lời Phường Bến Nghé nay thuộc Phường Sài Gòn, kèm nguồn" width="100%" /></a></td>
    <td width="50%"><strong>Thủ tục kèm điều luật</strong><br /><br /><a href="docs/assets/screenshots/thu-tuc.png"><img src="docs/assets/screenshots/thu-tuc.png" alt="Trang thủ tục Đăng ký kết hôn: lệ phí, thời hạn, nơi nộp và giấy tờ, mỗi dòng có căn cứ" width="100%" /></a></td>
  </tr>
  <tr>
    <td width="50%"><strong>Đồ thị dữ liệu liên kết</strong><br /><br /><a href="docs/assets/screenshots/do-thi.png"><img src="docs/assets/screenshots/do-thi.png" alt="Đồ thị quanh Phường Thủ Dầu Một: phường cũ được thay, thủ tục áp dụng và bảng chi tiết thực thể" width="100%" /></a></td>
    <td width="50%"><strong>Nguồn dữ liệu minh bạch</strong><br /><br /><a href="docs/assets/screenshots/nguon.png"><img src="docs/assets/screenshots/nguon.png" alt="Trang Nguồn dữ liệu: số khẳng định có nguồn, điều luật đối chiếu, điểm cần xác minh và danh mục nguồn" width="100%" /></a></td>
  </tr>
  <tr>
    <td width="50%"><strong>Phiếu chuẩn bị hồ sơ</strong><br /><br /><a href="docs/assets/screenshots/phieu.png"><img src="docs/assets/screenshots/phieu.png" alt="Phiếu chuẩn bị Đăng ký kết hôn: mã phiếu kèm mã QR, danh sách giấy tờ với trạng thái từng giấy và việc tiếp theo" width="100%" /></a></td>
    <td width="50%"><strong>Theo dõi câu hỏi</strong><br /><br /><a href="docs/assets/screenshots/theo-doi.png"><img src="docs/assets/screenshots/theo-doi.png" alt="Trang Theo dõi câu hỏi: ô tra cứu bằng mã HD hoặc PCB, không cần tài khoản" width="100%" /></a></td>
  </tr>
  <tr>
    <td width="50%"><strong>Bảng điều hành của Sở</strong><br /><br /><a href="docs/assets/screenshots/dieu-hanh.png"><img src="docs/assets/screenshots/dieu-hanh.png" alt="Bảng điều hành của Lãnh đạo Sở: câu hỏi 7 ngày, đang chờ Sở, quá hạn, tình trạng hàng việc, câu hỏi mỗi ngày và cảnh báo cần xử lý" width="100%" /></a></td>
    <td width="50%"><strong>Hàng việc của cán bộ</strong><br /><br /><a href="docs/assets/screenshots/hang-viec.png"><img src="docs/assets/screenshots/hang-viec.png" alt="Hàng việc của cán bộ Sở: số câu theo bước Mới, Làm rõ, Đang soạn, Chờ duyệt, bảng câu hỏi với hạn trả lời và quy trình xử lý" width="100%" /></a></td>
  </tr>
</table>

## Tính năng

| Tính năng | Làm gì |
|---|---|
| **Hỏi đáp có căn cứ** | Trả lời dạng khối (lệ phí, thời hạn, giấy tờ, các bước, căn cứ) kèm liên kết tới Điều luật. Câu nào thiếu căn cứ thì không hiện và người dân được mời "Hỏi cán bộ". |
| **Không đoán phường, không đoán hoàn cảnh** | Tra địa danh bằng dữ liệu địa giới trước khi gọi AI. Phường cũ bị chia thì liệt kê các phường mới; quy tắc cần thêm thông tin thì máy chủ hỏi lại. |
| **Đọc giấy tờ** | Chụp hoặc tải tới 4 giấy, AI chọn dòng chữ, máy chủ kiểm từng giá trị, khoanh vùng trên ảnh. Ảnh và giá trị chỉ nằm trong bộ nhớ một lượt gọi. |
| **Phiếu chuẩn bị** | Một phiếu một mã `PCB-XXXX-XX` kèm mã QR: giấy đã có, chưa có, có thể cần, tờ khai điền sẵn và việc tiếp theo. |
| **Vòng trả lời của Sở** | Chuyên viên soạn có nháp AI và ba phép kiểm, Lãnh đạo duyệt; người duyệt phải khác người soạn. Mọi lần duyệt ghi vào sổ chỉ thêm. |
| **Kho tri thức theo thời gian** | Mỗi câu trả lời đã duyệt thành mục `KT-NNNN` có URI riêng. Kéo tới ngày luật đổi để thấy mục nào cần rà lại. |
| **Xưởng thủ tục không cần lập trình** | Cán bộ soạn thủ tục, giấy tờ, quy tắc "nếu, thì", phác quy trình từ tài liệu và chạy thử trên Flowable. |
| **Dữ liệu mở liên kết** | Địa giới, thủ tục, điều luật có URI ổn định, trả HTML hoặc JSON-LD theo `Accept`; tải cả đồ thị tại `/id/graph.jsonld`. |
| **Giọng nói và chữ lớn** | Nhận giọng nói và đọc to tiếng Việt chạy ngay trên máy; chế độ chữ lớn cho người cao tuổi. |
| **Kết nối AI qua MCP** | Trợ lý AI (Claude, ChatGPT) của cán bộ hoặc đơn vị khác dùng chín công cụ đọc (tra cứu, số liệu điều hành, hàng việc, chờ duyệt, thủ tục đầy đủ) và, ở mức «Đọc + sửa thủ tục», hai công cụ lưu bản nháp thủ tục và gửi vào Chờ duyệt; Lãnh đạo Sở vẫn duyệt trên web. Lãnh đạo Sở cấp, đổi mức và thu hồi quyền. Tắt theo mặc định. |

Mô tả đầy đủ từng tính năng, nguồn dữ liệu và kịch bản demo: [docs/tinh-nang.md](docs/tinh-nang.md).

## Cài đặt và chạy

Cần Docker 24+ và Docker Compose v2.24.4+ trên `linux/amd64`, Khoảng 12 GB RAM trống, và nên có GPU NVIDIA từ 4 GB VRAM (không có GPU thì mô hình chạy bằng CPU, chậm hơn nhiều).

```bash
git clone https://github.com/ttadev24/VNeGov.git
cd VNeGov
./scripts/init-env.sh      # sinh .env với mật khẩu ngẫu nhiên
docker compose up -d       # dựng Tầng 1 và Tầng 2
./scripts/smoke.sh         # kiểm tra các dịch vụ lõi
```

Lần chạy đầu tải image và mô hình AI (khoảng 4 GB). Xong thì mở:

| Địa chỉ | Dùng để |
|---|---|
| http://localhost:8000 | Ứng dụng: hỏi đáp, thủ tục, phiếu, theo dõi câu hỏi, khu Sở, đồ thị |
| http://localhost:8000/id/graph.jsonld | Toàn bộ đồ thị dữ liệu liên kết |
| http://localhost:8080 | Keycloak: đăng nhập; quản trị bằng user `admin` |

Mật khẩu các tài khoản thử của Sở là `DEMO_USER_PASSWORD` trong `.env`. Bật dữ liệu minh hoạ cho bảng điều hành bằng `./scripts/seed-demo.py`.

Yêu cầu chi tiết, chạy trên máy yếu (tắt giọng nói hoặc đọc giấy), nâng cấp từ bản cũ, tài khoản thử, chế độ chữ lớn và MCP: [Hướng dẫn cài đặt và cấu hình](docs/guides/cai-dat-va-cau-hinh.md).

## Cấu hình

Mọi cấu hình nằm trong `.env` (do `./scripts/init-env.sh` sinh) hoặc biến môi trường; danh sách đầy đủ và giá trị mặc định ở `.env.example`. Những biến hay đổi:

| Biến | Tác dụng |
|---|---|
| `ANTHROPIC_API_KEY` | Chỉ được dùng khi đặt thêm `LLM_PROVIDER=anthropic` hoặc `PAPER_PROVIDER=anthropic` ([ADR 0044](docs/adr/0044-mac-dinh-chay-tren-may.md)); câu hỏi được ẩn số định danh, số điện thoại, email trước khi gửi. Mặc định mọi thứ chạy trên máy bằng Ollama, kể cả khi có khoá. |
| `LLM_PROVIDER=ollama`, `PAPER_PROVIDER=local` | Mặc định: giữ mọi câu hỏi và ảnh giấy tờ trên máy của đơn vị. |
| `LLM_PROVIDER=anthropic`, `PAPER_PROVIDER=anthropic` | Cần `ANTHROPIC_API_KEY`. Trợ lý trả lời bằng Claude; ảnh giấy tờ được gửi tới Claude để đọc, cần cho chữ viết tay. |
| `COMPOSE_FILE` | Thêm `:compose.no-voice.yml`, `:compose.no-ocr.yml` để tắt dịch vụ trên máy yếu, hoặc `:compose.mcp.yml` để bật MCP. |
| `PUBLIC_URL` | Địa chỉ in vào mã QR của phiếu và gốc của URI dữ liệu liên kết. |
| `SMTP_HOST` | Bật gửi phiếu chuẩn bị qua email (tắt theo mặc định). |

Bảng đầy đủ hơn 40 biến: [docs/guides/cai-dat-va-cau-hinh.md](docs/guides/cai-dat-va-cau-hinh.md#cấu-hình).

## Kiến trúc

<a href="docs/assets/kien-truc.svg"><img src="docs/assets/kien-truc.gif" alt="Sơ đồ kiến trúc VNeGov theo năm dải: người dùng (Cán bộ Sở, người dân, AI của đơn vị ngoài); Tầng 2 app/ (app với web Next.js và BFF Fastify, ollama, asr và tts, ocr, mcp tuỳ chọn); cổng vào và định danh (Keycloak, APISIX); dịch vụ nền (PostgREST, Flowable, SeaweedFS, OpenBao); dữ liệu (PostgreSQL với pgvector và row-level security); máy chủ SMTP tuỳ chọn ở ngoài. Một chấm đỏ chạy theo đường của một câu hỏi: người dân, app, APISIX, PostgREST rồi PostgreSQL" width="100%" /></a>

Hệ thống có hai tầng. **Tầng 1** là nền tảng lõi headless, không biết "phường" hay "thủ tục" là gì: Keycloak, APISIX, PostgreSQL với pgvector và PostgREST, Flowable, SeaweedFS, OpenBao. **Tầng 2** là trợ lý chuẩn bị hồ sơ: web Next.js, BFF Fastify, AI trả lời, giọng nói và đọc giấy tờ chạy tại chỗ. Luồng token, hai luồng dữ liệu từ đầu đến cuối và vai trò từng dịch vụ: [docs/architecture.md](docs/architecture.md).

Mã nguồn chia theo thư mục:

| Thư mục | Nội dung |
|---|---|
| `app/` | Tầng 2: web Next.js (`web/`), BFF Fastify (`server/`), dữ liệu (`data/`), SQL, quy trình BPMN, bộ đánh giá |
| `platform/` | Cấu hình Tầng 1: Keycloak, APISIX, PostgreSQL, OpenBao |
| `services/voice/`, `services/ocr/` | Nhận giọng nói, đọc to và đọc chữ trên giấy tờ, chạy tại chỗ |
| `services/mcp/` | Máy chủ MCP cho trợ lý AI (tuỳ chọn) |
| `e2e/`, `scripts/` | Kiểm thử trình duyệt; script cài đặt, kiểm tra và đánh giá |
| `docs/`, `site/` | Tài liệu, 44 ADR và trang tài liệu Fumadocs |

## Đánh giá và hạn chế

Nhóm ghi cả kết quả chưa đạt, không chỉ phần tốt. Đây là số đo trên bộ câu hỏi của nhóm, không phải cam kết khi dùng thật.

| Phép đo | Kết quả | Chi tiết |
|---|---|---|
| Trợ lý hỏi đáp, 55 ca (14/11/2026) | `qwen3:4b-instruct` chạy trên máy đúng **41/55** | [Đánh giá trợ lý](docs/danh-gia/danh-gia-tro-ly.md) |
| Trích dẫn và từ chối | Trích dẫn hợp lệ 36/36, từ chối đúng câu ngoài phạm vi 6/6 (lần đo 13/11/2026) | [Đánh giá trợ lý](docs/danh-gia/danh-gia-tro-ly.md) |
| Đọc giấy tờ bằng Tesseract | Đúng 85% trường trên giấy mẫu giả; chưa thử trên giấy tờ thật | [ADR 0023](docs/adr/0023-ocr-khoanh-vung.md) |
| Tiền kiểm hồ sơ (27/11/2026) | Đoán hoàn cảnh đúng 66,7%, điền tờ khai 85,8% | [Đánh giá tiền kiểm](docs/danh-gia/danh-gia-tien-kiem.md) |
| Tải đồng thời trên GPU 4 GB | 30 câu cùng lúc đều được trả lời nhưng p95 là 184 s, chưa đạt mục tiêu 20 s | [Đánh giá trợ lý](docs/danh-gia/danh-gia-tro-ly.md) |

Những hạn chế quan trọng nhất:

- **Chưa có người có chuyên môn pháp lý rà dữ liệu nào.** Chỉ có 4 thủ tục mẫu của TP.HCM và một thủ tục cấp quốc gia; danh sách cần xác minh ở [docs/du-lieu-can-xac-minh.md](docs/du-lieu-can-xac-minh.md).
- Khi đặt `ANTHROPIC_API_KEY` và chọn Claude (`LLM_PROVIDER=anthropic` cho câu hỏi, `PAPER_PROVIDER=anthropic` cho ảnh giấy tờ), câu hỏi (đã lọc số định danh) hoặc ảnh được gửi tới Anthropic ở nước ngoài. Mặc định (`ollama`, `local`) giữ cả hai trên máy.
- Tờ khai điền sẵn là bản nháp, không phải mẫu chính thức. Phiếu chuẩn bị không thay hồ sơ nộp; VNeGov không tích hợp VNeID, Cổng Dịch vụ công hay thanh toán lệ phí.
- Bản cài mặc định chạy Keycloak ở chế độ `start-dev` (HTTP); HTTPS và tên miền thuộc phần hạ tầng của đơn vị triển khai.

Danh sách đầy đủ: [docs/han-che.md](docs/han-che.md).

## Phát triển

```bash
cd app && npm ci && npm test   # kiểm thử đơn vị
cd app && npm run lint         # web/ và server/ không được import lẫn nhau
pipx run reuse lint            # mọi tệp có giấy phép
./scripts/test-sql.sh          # kiểm thử SQL trong container postgres
./scripts/e2e.sh               # hai kịch bản qua API, cần mô hình AI và ocr
```

Giao diện chạy riêng bằng `cd app && npm run dev` (http://localhost:5173, gọi BFF ở :8000). Script nào cần chạy cho loại thay đổi nào: bảng trong [CONTRIBUTING.md](CONTRIBUTING.md).

## Tài liệu

Trang tài liệu có ô tìm kiếm: **<https://ttadev24.github.io/VNeGov/>**, dựng từ `docs/` bằng Fumadocs ([ADR 0042](docs/adr/0042-trang-tai-lieu-fumadocs.md)).

| Bắt đầu từ | Nội dung |
|---|---|
| [Cài đặt và cấu hình](docs/guides/cai-dat-va-cau-hinh.md) | Yêu cầu, cài đặt, nâng cấp, tài khoản thử, MCP, toàn bộ biến `.env` |
| [Tính năng chi tiết](docs/tinh-nang.md) | Hai tầng, đọc tài liệu, luật theo thời gian, nguồn dữ liệu, kịch bản demo |
| [Kiến trúc](docs/architecture.md) | Sơ đồ ba mặt, luồng token, hai luồng dữ liệu từ đầu đến cuối |
| [Quyết định kiến trúc (ADR)](docs/adr/) | Vì sao chọn Keycloak, APISIX, Flowable, Ollama, JSON-LD và các lựa chọn khác |
| [Hướng dẫn Chuyên viên Sở](docs/guides/chuyen-vien-so.md), [Lãnh đạo Sở](docs/guides/lanh-dao-so.md) | Hàng việc, soạn và duyệt, kho tri thức, Xưởng, điều hành |
| [Kết nối MCP](docs/guides/mcp-ket-noi.md) | Bật, tắt MCP, cấp quyền, thêm connector trong Claude, ChatGPT |
| [Kịch bản demo](docs/demo/kich-ban-luong-moi.md) | Hai luồng trình diễn và bảng điều hành |
| [Hạn chế đã biết](docs/han-che.md) | Những gì chưa làm được hoặc chưa kiểm |
| [Nguồn dữ liệu](app/data/README.md) | Nguồn, giấy phép và điểm cần xác minh của dữ liệu |
| [DESIGN.md](DESIGN.md) | Quy tắc giao diện |
| [CHANGELOG.md](CHANGELOG.md) | Lịch sử thay đổi |

## Cộng đồng

- Báo lỗi và đề xuất tính năng ở [Issues](https://github.com/ttadev24/VNeGov/issues/new/choose), có sẵn mẫu.
- Đọc [CONTRIBUTING.md](CONTRIBUTING.md) trước khi gửi pull request, và theo [Quy tắc ứng xử](CODE_OF_CONDUCT.md).
- Báo lỗ hổng bảo mật theo [SECURITY.md](SECURITY.md), không đăng chi tiết khai thác trong Issues thường.

<a href="https://github.com/ttadev24/VNeGov/graphs/contributors"><img src="https://contrib.rocks/image?repo=ttadev24/VNeGov" alt="Những người đóng góp cho VNeGov" /></a>

### Lịch sử sao

<a href="https://star-history.com/#ttadev24/VNeGov&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=ttadev24/VNeGov&type=Date&theme=dark" />
    <img src="https://api.star-history.com/svg?repos=ttadev24/VNeGov&type=Date" alt="Biểu đồ lịch sử sao của VNeGov" width="640" />
  </picture>
</a>

## Giấy phép

<details>
<summary><strong>Mã nguồn theo Apache License 2.0. Bấm để xem giấy phép của dữ liệu, thư viện, mô hình và font.</strong></summary>

Mã nguồn: Apache License 2.0, xem [LICENSE](LICENSE). Danh sách đầy đủ các thành phần bên thứ ba (dịch vụ, thư viện, mô hình, font, dữ liệu) kèm phiên bản và giấy phép: [COPYRIGHT.md](COPYRIGHT.md). Kiểm tra bằng `pipx run reuse lint`. Các thành phần của Tầng 1 và Ollama được dùng qua image Docker chính thức của từng dự án, không đóng gói kèm mã nguồn.

- Dữ liệu địa giới `app/data/areas-*.csv`: MIT, bản quyền Tran Ngoc Minh Hieu và cộng sự (khai báo trong `REUSE.toml`, văn bản giấy phép `LICENSES/MIT.txt`).
- Điều luật và thủ tục: nội dung văn bản quy phạm pháp luật và thông tin thủ tục công khai; tệp tuyển chọn theo Apache-2.0. Quy tắc hoàn cảnh, danh mục loại giấy, mẫu tờ khai và giấy mẫu (`app/data/rules/`, `doc-types.json`, `forms/`, `sample-papers/`): do nhóm viết, Apache-2.0.
- Dữ liệu quy trình nội bộ của TP.HCM (`app/data/qtnb/`): trích từ QĐ 3424/QĐ-UBND, tệp đính kèm trên vpub.hochiminhcity.gov.vn; nguồn không nêu giấy phép nhưng yêu cầu ghi rõ nguồn khi phát hành lại, và nguồn được ghi ở `COPYRIGHT.md`, `app/data/README.md` và trang `/nguon`. Các quyết định của tỉnh khác trong bảng so sánh cũng chỉ được dẫn kèm đường dẫn và sha256.
- Gọi Claude, tuỳ chọn, chỉ khi đặt `ANTHROPIC_API_KEY` cùng `LLM_PROVIDER=anthropic` hoặc `PAPER_PROVIDER=anthropic` ([ADR 0030](docs/adr/0030-claude-tuy-chon.md), [ADR 0044](docs/adr/0044-mac-dinh-chay-tren-may.md)): `@anthropic-ai/sdk` 1.8.0 (Apache-2.0) cùng các gói kéo theo `@opentelemetry/api` (Apache-2.0), `json-schema-to-ts`, `ts-algebra`, `@babel/runtime`, `standardwebhooks`, `@stablelib/base64` (MIT) và `fast-sha256` (Unlicense), xem [COPYRIGHT.md](COPYRIGHT.md). Bản thân Claude là dịch vụ của Anthropic, không đóng gói kèm và không phải mã nguồn mở; bản cài mặc định không gọi tới nó.
- Thư viện JavaScript (`app/package.json`, cài qua npm): Fastify, @fastify/static, @fastify/rate-limit, @fastify/websocket, jose, pdf-lib, @pdf-lib/fontkit, qrcode, Next.js, React, SortableJS, Radix UI, Phosphor Icons, ESLint (chỉ dùng khi phát triển) (MIT); keycloak-js (Apache-2.0); nodemailer (MIT-0, gửi phiếu qua email, [ADR 0032](docs/adr/0032-gui-phieu-qua-email.md)); đọc tài liệu thủ tục: pdfjs-dist (Apache-2.0), mammoth (BSD-2-Clause), xem [ADR 0018](docs/adr/0018-doc-tai-lieu.md). Không dùng bpmn-js/form-js (giấy phép bpmn.io không thuộc OSI).
- Font giao diện: Be Vietnam Pro và JetBrains Mono (SIL OFL-1.1), cài qua npm (`@fontsource/*`), xem [ADR 0020](docs/adr/0020-giao-dien-moi.md).
- Font tờ khai PDF: Noto Serif (SIL OFL-1.1), `app/Dockerfile` tải từ [notofonts/notofonts.github.io](https://github.com/notofonts/notofonts.github.io) theo commit cố định và kiểm tra `sha256sum -c`. Chạy test ngoài Docker: đặt `FONT_PATH` và `FONT_BOLD_PATH` tới font TTF có tiếng Việt (mặc định `/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf`, không có thì test PDF bị bỏ qua).
- Tài liệu mẫu để đọc thử (`app/eval/docs/*.pdf`, `app/web/public/mau/*.docx`): nội dung giả lập của nhóm (Apache-2.0); chữ dùng font Noto Serif (SIL OFL-1.1), xem [COPYRIGHT.md](COPYRIGHT.md).
- Dịch vụ đọc giấy tờ (`services/ocr/`): Tesseract 5.3.0 và dữ liệu tiếng Việt `tesseract-ocr-vie` (Apache-2.0, gói Debian bookworm ghim phiên bản); pypdfium2 5.15.2 (BSD-3-Clause, Apache-2.0), pytesseract 0.3.13 (Apache-2.0), Pillow 13.0.0 (MIT-CMU) cùng các gói kéo theo, ghim bằng `sha256` trong `services/ocr/requirements.txt`; danh sách đầy đủ trong [COPYRIGHT.md](COPYRIGHT.md).
- Máy chủ MCP (`services/mcp/`, tuỳ chọn, [ADR 0021](docs/adr/0021-mcp-cam-rut.md)): FastMCP 4.1.8 (Apache-2.0) và httpx2 2.16.0 (BSD-3-Clause) cùng các gói kéo theo, tổng 62 gói ghim bằng `sha256` trong `services/mcp/requirements.txt`, đều MIT, BSD, Apache-2.0, ISC, MIT-0 hoặc PSF-2.0, trừ certifi (MPL-2.0, dùng nguyên gói) và email-validator (Unlicense); không có GPL hay AGPL. Danh sách từng gói: [services/mcp/LICENSES-DEPENDENCIES.md](services/mcp/LICENSES-DEPENDENCIES.md). Ảnh nền `python:3.12.14-slim-bookworm` (PSF-2.0); pytest 9.2.0 (MIT) chỉ chạy lúc build ảnh.
- Kiểm thử trình duyệt (`e2e/`, chỉ khi phát triển, không vào ảnh): @playwright/test, playwright, playwright-core 1.58.2 (Apache-2.0), fsevents 2.3.2 (MIT, chỉ trên macOS); trình duyệt Chromium headless shell bản 1208, do `npx playwright install --only-shell chromium` tải về lúc chạy kiểm thử và lúc dựng giấy mẫu (`scripts/build-sample-papers.mjs`), không nằm trong kho hay ảnh nào và không cần để dựng hay chạy hệ thống. Đây là bản nhị phân Google dựng (Google Chrome for Testing 145.0.7632.6) từ mã nguồn Chromium (BSD-3-Clause): tệp `LICENSE.headless_shell` đi kèm chỉ chứa giấy phép nguồn mở của Chromium và các thành phần của nó, còn tệp `ABOUT` ghi bản quyền Google và dẫn tới Điều khoản dịch vụ của Chrome (chrome://terms). Vì vậy nhóm coi bản nhị phân này là công cụ kiểm thử của bên thứ ba, không phải phần mềm theo giấy phép OSI, và chỉ dùng nó trên máy phát triển.
- Trang tài liệu (`site/`, [ADR 0042](docs/adr/0042-trang-tai-lieu-fumadocs.md), chỉ khi dựng trang, không vào ảnh nào của hệ thống): Fumadocs (`fumadocs-core`, `fumadocs-ui` 16.19.8; `fumadocs-mdx` 15.6.4), Next.js 16.4.5, React và React DOM 19.3.1, Tailwind CSS và `@tailwindcss/postcss` 4.3.5, PostCSS 8.5.34, Phosphor Icons 2.1.10 (MIT); Simple Icons `simple-icons` 16.39.0 (CC0-1.0, logo các dự án nguồn mở ở dải công nghệ và sơ đồ kiến trúc của trang chủ; nhãn hiệu thuộc chủ sở hữu từng dự án, logo chỉ dùng để gọi tên dự án, không hàm ý họ bảo trợ VNeGov); font Be Vietnam Pro và JetBrains Mono 5.3.0 (SIL OFL-1.1, `@fontsource/*`, phát từ chính trang, không gọi CDN). Các gói kéo theo ở `site/package-lock.json`, xem [COPYRIGHT.md](COPYRIGHT.md).
- Sơ đồ kiến trúc `docs/assets/kien-truc.svg`: logo Node.js, Next.js, Fastify, Ollama, Python, ONNX, Model Context Protocol, Keycloak, OpenBao và PostgreSQL lấy nguyên bản từ `simple-icons` 16.39.0 (CC0-1.0); logo Apache APISIX, Flowable, SeaweedFS (repo Apache-2.0) và PostgREST (repo MIT) lấy từ repo của từng dự án theo commit cố định, chỉ cắt khung, ghi nguồn ở [COPYRIGHT.md](COPYRIGHT.md). Nhãn hiệu thuộc chủ sở hữu từng dự án; logo chỉ dùng để gọi tên công nghệ, không hàm ý họ bảo trợ VNeGov.
- Két bí mật: OpenBao 2.7.2 (MPL-2.0), dùng qua image `openbao/openbao:2.7.2`, [ADR 0014](docs/adr/0014-openbao.md).
- Mô hình: Qwen3-4B-Instruct-2507 (Apache-2.0), bge-m3 (MIT), Gipformer 1.5 (MIT; trọng số MIT, bộ dữ liệu huấn luyện không được công bố, xem [ADR 0016](docs/adr/0016-giong-noi-tai-cho.md)). Chạy bằng sherpa-onnx (Apache-2.0); mô hình và từng gói Python của `asr` được ghim bằng `sha256` trong `services/voice/asr/`.

</details>

<div align="center">
  <br />
  <img src="site/app/icon.svg" alt="" width="32" />
  <p><strong>Hỏi thủ tục. Chuẩn bị đủ giấy tờ trước khi nộp.</strong></p>
  <p><a href="https://github.com/ttadev24/VNeGov/issues/new/choose">Báo lỗi</a> · <a href="CONTRIBUTING.md">Đóng góp</a> · <a href="#readme">Lên đầu trang</a></p>
</div>
