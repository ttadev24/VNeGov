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
# Kịch bản demo 15 phút

Một chuỗi liền mạch qua ba chủ đề OLP: dữ liệu mở liên kết (2025) → hỏi đáp RAG có trích dẫn và hồ sơ có QR (2023) → thiết kế thủ tục không cần lập trình (2024) → số liệu đánh giá.

Tài khoản: `dan.an` (người dân), `motcua.saigon`, `congchuc.saigon`, `lanhdao.saigon` (ba vai Phường Sài Gòn), `quantri` (quản trị nghiệp vụ). Mật khẩu là `DEMO_USER_PASSWORD` trong `.env`; không chiếu tệp `.env` lên màn hình.

## Chuẩn bị (trước giờ demo, không tính vào 15 phút)

1. **Nội dung pháp lý đã được rà.** Người có chuyên môn pháp lý xem mục "Cần xác minh" của [app/data/README.md](../../app/data/README.md) (văn bản sửa đổi sau 01/2026, thời hạn 23 ngày của xác nhận tình trạng hôn nhân, cách hiểu "sau 15 giờ", lệ phí nộp trực tuyến). Chưa rà xong thì nói rõ trong demo rằng dữ liệu là bản thử, chưa được thẩm định.
2. **Máy demo đã qua danh sách kiểm tra GX10** ([ADR 0011](../adr/0011-arm64-va-mo-hinh.md)). Nếu demo trên máy 4 GB: mỗi câu trả lời mất khoảng 13 s, và không mời cả hội trường hỏi cùng lúc (30 câu đồng thời thì ai chờ quá 30 s nhận "Hệ thống đang bận").
3. **Mạng LAN cho điện thoại khán giả:**
   ```bash
   hostname -I | awk '{print $1}'                        # IP LAN, ví dụ 192.168.1.20
   echo 'PUBLIC_URL=http://192.168.1.20:8000' >> .env   # bỏ dòng PUBLIC_URL cũ nếu có
   ```
   Mở cổng 8000 trên tường lửa (ví dụ `sudo ufw allow 8000/tcp`). `PUBLIC_URL` được ghi vào QR lúc cấp giấy và là gốc của URI `/id/...`.
4. **Dữ liệu sạch** (giữ volume mô hình): `docker compose down && docker volume rm vnegov_pgdata vnegov_jwks vnegov_s3data && docker compose up -d`. Chờ `docker compose logs app | grep 'knowledge base seeded'`. Các lần chạy `scripts/e2e.sh` để lại hồ sơ và giấy trong hàng việc: chạy e2e trước bước này, không chạy sau.
5. **Thử mạng:** trên điện thoại mở `http://192.168.1.20:8000/v/x`, thấy trang "không tồn tại" là thông.
6. **Khởi động mô hình:** hỏi một câu bất kỳ ở trang Hỏi đáp (lần gọi đầu nạp mô hình vào GPU), rồi đóng cửa sổ đó; demo dùng cửa sổ ẩn danh mới để không còn hội thoại cũ.
7. **Nháp thủ tục cho phút 10:30** (để không phải gõ trước khán giả): đăng nhập `quantri`, **Thiết kế thủ tục** → **Thêm thủ tục mới**, nhập theo bảng ở bước 4 rồi **Lưu nháp** (không xuất bản). Thủ tục nháp không có trong danh mục và trợ lý không thấy nó.
8. **Giấy dự phòng:** làm trọn bước 3 một lần với `dan.an` (sau bước 4 của phần chuẩn bị) và giữ mã giấy. Dùng khi điện thoại khán giả không quét được hoặc mô hình chậm.
9. Mở sẵn ba cửa sổ trình duyệt (hoặc ba hồ sơ trình duyệt): người dân, cán bộ (đổi tài khoản theo vai), quản trị; và một terminal ở thư mục kho mã.

## Diễn tiến

| Phút | Việc làm | Người xem thấy |
|---|---|---|
| 0:00–1:30 | Nêu vấn đề: từ 01/7/2025 còn 3.321 đơn vị cấp xã, không còn cấp huyện; TP.HCM gộp với Bình Dương và Bà Rịa - Vũng Tàu, 441 phường, xã cũ thành 168 đơn vị mới. Người dân không biết phường cũ nay là phường nào, nộp ở đâu, cần giấy gì, căn cứ nào. | Chuỗi giá trị: địa danh cũ → phường mới → thủ tục → căn cứ → hồ sơ → cán bộ → QR. |
| 1:30–4:00 | **(1) 2025 – Dữ liệu liên kết.** Mở http://localhost:8000/hoi-dap (không đăng nhập; trang `/` là cổng tổng quan), hỏi: "Tôi ở phường Phú Cường, Thủ Dầu Một, xin giấy xác nhận tình trạng hôn nhân cần giấy tờ gì?". Bấm một trích dẫn (Phường Thủ Dầu Một, thủ tục, NĐ 123/2015 Điều 22). Mở tab **Đồ thị**, gõ "Phú Cường", **Xem**. Trong terminal: `curl -s -H 'Accept: application/ld+json' http://localhost:8000/id/legacy-area/25747 \| jq .` | Câu đầu do máy chủ viết từ dữ liệu: "Phường Phú Cường (Thành phố Thủ Dầu Một) nay thuộc Phường Thủ Dầu Một." Giấy tờ kèm trích dẫn tới URI Điều luật. Đồ thị: phường cũ → phường mới → thủ tục → Điều luật. JSON-LD có `isReplacedBy` (Dublin Core `dcterms:isReplacedBy`) trỏ tới phường mới. Toàn bộ đồ thị tải được ở `/id/graph.jsonld`, nguồn dữ liệu MIT. |
| 4:00–5:30 | **(2) Phường bị chia.** Hỏi: "Tôi ở phường Đa Kao quận 1, xin giấy xác nhận tình trạng hôn nhân cần gì?". Chỉ ra hai nút, bấm **Phường Sài Gòn**. | Trợ lý không đoán: liệt kê Phường Sài Gòn (mặc định theo dữ liệu) và Phường Tân Định, người dân chọn; sau khi chọn mới trả lời, có nút **Tạo hồ sơ**. |
| 5:30–10:30 | **(3) 2023 – RAG + hồ sơ + QR.** Bấm **Tạo hồ sơ**, đăng nhập `dan.an`. Ở ô "Kể ngắn gọn việc cần làm" gõ: "Tôi là Nguyễn Văn An, sinh ngày 15/03/1995, số định danh 079095000123, cần giấy xác nhận tình trạng hôn nhân để đăng ký kết hôn", bấm **Điền sẵn**, kiểm tra các ô, phường nộp là Phường Sài Gòn, **Gửi hồ sơ**. Chuyển sang cửa sổ `motcua.saigon`, tab **Cán bộ** → **Hồ sơ chờ xử lý**, mở hồ sơ, chọn **Tiếp nhận**. Đăng nhập `congchuc.saigon` (chờ vài giây cho ghi chú AI), mở hồ sơ, đọc cột "AI lưu ý", chọn **Chuyển lãnh đạo ký**. Đăng nhập `lanhdao.saigon`, mở hồ sơ, chọn **Duyệt**. Mỗi việc có đồng hồ hạn ("Còn … giờ"). Ở cửa sổ người dân: **Hồ sơ của tôi** → **Tải PDF**. Mời khán giả quét QR bằng điện thoại. Trong terminal: `docker compose exec postgres psql -U postgres -c "UPDATE api.documents SET service_code='x'"` rồi `docker compose exec postgres psql -U postgres -c "SELECT api.verify_ledger()"`. | AI điền sẵn nhưng người dân kiểm tra rồi mới gửi. Cán bộ thấy ghi chú kèm căn cứ, **AI không có nút duyệt**: chỉ người đúng vai và đúng phường quyết định (cán bộ phường khác, hoặc vai khác ở bước đó, không xử lý được hồ sơ). PDF có QR; điện thoại mở `/v/<mã>`: **HỢP LỆ**, họ tên viết tắt "Nguyễn V. A.", hạn 6 tháng (NĐ 123/2015 Điều 23). Lệnh UPDATE báo lỗi `append-only`; `verify_ledger` trả `{"ok": true, ...}`. |
| 10:30–13:30 | **(4) 2024 – Low-code.** Cửa sổ `quantri`, **Thiết kế thủ tục**, mở nháp "Chứng thực chữ ký trong giấy tờ, văn bản". Bỏ hết căn cứ pháp lý (nút ×), bấm **Xuất bản** → **Xuất bản**: chỉ ra danh sách lỗi. Thêm lại căn cứ (ô **Tìm Điều luật**: `23/2015`, `226/2016`), **Xuất bản** → **Xuất bản**. Sang cửa sổ người dân, tab **Thủ tục**: có thủ tục mới. **Hỏi đáp**: "Chứng thực chữ ký mất phí bao nhiêu?". Mở `http://localhost:8000/id/service/2.000884`. | Rào chắn: không xuất bản được thủ tục thiếu căn cứ. Vài giây sau khi xuất bản: thủ tục có trong danh mục, có biểu mẫu, có URI JSON-LD, và trợ lý trả lời "10.000 đồng/trường hợp" kèm trích dẫn thủ tục vừa tạo (hoặc TT 226/2016 Điều 4), có nút **Tạo hồ sơ**. Không vẽ BPMN, không sửa mã. |
| 13:30–15:00 | **(5) Thực chứng.** Chiếu bảng ở mục "Đánh giá trợ lý" của README / [docs/danh-gia-tro-ly.md](../danh-gia-tro-ly.md). | 40 câu có đáp án chuẩn: 35/40 đạt (lần đầu 29/40), đúng phường mới 26/26, trích dẫn hợp lệ 100 %, từ chối đúng 6/6, không chuyển cán bộ câu nào trả lời được. Nói rõ: đã chỉnh trên chính 40 câu này, nên con số lạc quan; năm ca sai đều đúng nội dung nhưng thiếu nguồn bắt buộc (bốn ca không trích thủ tục, một ca trích sai Điều luật). Thời gian: p95 mỗi lần gọi LLM 16 s trên GPU 4 GB; 30 câu đồng thời thì p95 184 s trên máy đó (đo trước khi có giới hạn chờ 30 s; nay những người hỏi sau nhận "Hệ thống đang bận"), chưa đạt mục tiêu 20 s; số đo trên GX10 (nếu đã chạy danh sách kiểm tra). |

### Nháp thủ tục cho bước 4

| Ô | Giá trị |
|---|---|
| Mã thủ tục | `2.000884` (đối chiếu mã "Chứng thực chữ ký trong các giấy tờ, văn bản" cấp xã trên Cổng DVC quốc gia trước demo và sửa nếu khác) |
| Tên thủ tục | Chứng thực chữ ký trong giấy tờ, văn bản |
| Lĩnh vực | Chứng thực |
| Lệ phí (đồng) | `10000` |
| Mô tả lệ phí, kèm căn cứ | 10.000 đồng/trường hợp (Thông tư 226/2016/TT-BTC Điều 4 khoản 2). |
| Thời hạn giải quyết | `P1D` |
| Ghi chú thời hạn | Trong ngày tiếp nhận; tiếp nhận sau 15 giờ thì trả trong ngày làm việc tiếp theo (Nghị định 23/2015/NĐ-CP Điều 7). |
| Nơi nộp hồ sơ | Bất kỳ phường/xã nào (NĐ 23/2015 Điều 5 khoản 5) |
| Giấy tờ phải nộp (cả hai bắt buộc) | Giấy tờ tùy thân còn giá trị sử dụng (bản chính hoặc bản sao có chứng thực); Giấy tờ, văn bản mà mình sẽ ký |
| Trường tờ khai | `document_name`, "Tên giấy tờ, văn bản cần chứng thực chữ ký", Văn bản, bắt buộc |
| Căn cứ pháp lý | NĐ 23/2015 Điều 5, Điều 7; TT 226/2016 Điều 4 |
| Cấp giấy có mã QR | Không |

Chỉ chọn Điều đã có trong kho `app/data/laws/`: mọi lệ phí và thời hạn ghi trong thủ tục phải có nguyên văn trong một Điều được chọn, nếu không trợ lý sẽ chuyển câu hỏi cho cán bộ. Danh sách giấy tờ lấy từ trang thủ tục trên Cổng DVC; điều luật quy định giấy tờ chứng thực chữ ký (NĐ 23/2015 Điều 24) chưa có trong kho, nên khi nói về giấy tờ trợ lý trích chính thủ tục.

Đã thử bằng API trên bản cài sạch ngày 04/11/2026 (`qwen3:4b-instruct`): sau khi xuất bản, "Chứng thực chữ ký mất phí bao nhiêu?" được trả lời "Chứng thực chữ ký mất phí 10.000 đồng/trường hợp." kèm trích dẫn `service:2.000884`. LLM có thể diễn đạt khác giữa các lần chạy.

## Đường lui

- **Điện thoại không vào được LAN:** mở `http://localhost:8000/v/<mã giấy>` trên laptop (mã là phần cuối địa chỉ in dưới QR trong PDF) và chiếu màn hình.
- **Mô hình chậm hoặc tắt:** trợ lý trả "Tôi chưa có căn cứ để trả lời, đã chuyển câu hỏi cho cán bộ." hoặc "Hệ thống đang bận"; câu hỏi chuyển đến tab **Câu hỏi chuyển đến** của cán bộ. Bước ghi chú AI hết hạn sau 2 phút thì hồ sơ vẫn đến cán bộ, không kèm ghi chú: cán bộ vẫn duyệt được. Dùng giấy dự phòng cho phần quét QR.
- **Qua tunnel hoặc reverse proxy:** `/public/ask` giới hạn 10 câu hỏi/phút theo IP, và BFF không bật `trustProxy`, nên cả phòng chung một IP (của proxy) và chung 10 câu/phút. Cho khán giả vào thẳng `PUBLIC_URL` trong LAN, hoặc chỉ người trình bày hỏi qua proxy.
- **Xuất bản lỗi:** đọc danh sách lỗi trên màn hình (chính là rào chắn); nếu Flowable không phản hồi, xem `docker compose logs app flowable`.
- **Trợ lý không trích thủ tục mới:** hỏi lại cụ thể hơn ("Phí chứng thực chữ ký trên giấy ủy quyền là bao nhiêu?"), hoặc mở `/id/service/2.000884` và tab **Thủ tục** để chứng minh thủ tục đã xuất bản.
