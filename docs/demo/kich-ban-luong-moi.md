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
# Kịch bản demo: luồng mới

Khoảng 15 phút, hai kịch bản và một phút bảng điều hành. Kịch bản 1 cho thấy người dân chuẩn bị hồ sơ; kịch bản 2 cho thấy vòng khép kín *hỏi → Sở trả lời → tri thức → hỏi lại được trả lời ngay*. Bản trước của kịch bản (nộp hồ sơ, ba vai ở phường, mã QR kiểm chứng) đã bị thay cùng luồng cũ: [ADR 0025](../adr/0025-luong-moi.md).

Mọi con số pháp lý nêu dưới đây (lệ phí 4.000 đồng, thời hạn 3 ngày làm việc, giá trị 6 tháng) lấy từ `app/data/services/1.004873.jsonld`; nếu dữ liệu đổi thì con số trên màn hình đổi theo và kịch bản này phải đọc lại. Các bước dưới đây được viết theo mã và dữ liệu hiện có; chưa có lần chạy thật nào ghi lại ở đây, nên hãy diễn tập một lần trước buổi demo.

## Chuẩn bị (trước giờ demo)

1. Dựng stack và kiểm: `./scripts/init-env.sh && docker compose up -d`, rồi `./scripts/smoke.sh`. Cần mô hình AI đã tải (`qwen3:4b-instruct`, `bge-m3`) và dịch vụ `ocr` đang chạy. Kiểm nhanh bằng `curl -s http://localhost:8000/public/status`: các dịch vụ `assistant`, `ocr` (và `asr`, `tts` nếu muốn nghe đọc to) phải có `"state":"up"`.
2. Nạp dữ liệu minh hoạ cho bảng điều hành và kho tri thức: `./scripts/seed-demo.py` (mất vài phút vì cổng công khai giới hạn 5 câu mỗi phút). Chạy trước 28/02/2027. **Đó là dữ liệu minh hoạ**: hãy nói rõ với khán giả. Nếu script đã chạy dở, đọc mục «Dữ liệu minh hoạ» của README trước khi chạy lại.
3. Mật khẩu các tài khoản thử là `DEMO_USER_PASSWORD` trong `.env`. Mở sẵn hai cửa sổ trình duyệt riêng biệt (hoặc một cửa sổ ẩn danh): một cho người dân (không đăng nhập), một đăng nhập `chuyenvien.an`; sẽ cần thêm `lanhdao.so` ở kịch bản 2.
4. Lấy các giấy mẫu trong `app/data/sample-papers/`: `quyet-dinh-ly-hon.png` (ảnh phẳng) và `quyet-dinh-ly-hon-nghieng.png` (ảnh "chụp" nghiêng và nhoè). Đó là giấy giả do nhóm tự dựng, chữ "MẪU" chéo, tên và số bịa.
5. Chọn trước câu hỏi cho kịch bản 2 (xem bước 2.1) và thử nó một lần: nó phải ra «Tôi chưa có căn cứ…» trên stack của bạn.

## Mở đầu (1 phút)

Mở `http://localhost:8000`. Nói một câu: *VNeGov đứng trước Cổng Dịch vụ công, không thay nó; không nộp hồ sơ, không ký giấy.* Chỉ ra ô hỏi lớn (gõ, nói, tải hoặc chụp giấy tờ), phiếu xem trước và dải thủ tục có sẵn.

## Kịch bản 1: người dân chuẩn bị hồ sơ (6 phút)

Nhân vật: một người ở phường Bến Nghé cũ (Quận 1), đã từng ly hôn, cần giấy xác nhận tình trạng hôn nhân để đăng ký kết hôn.

**1.1 Hỏi.** Ở ô hỏi gõ (hoặc bấm micro và nói): *Tôi ở phường Bến Nghé cũ, xin giấy xác nhận tình trạng hôn nhân để kết hôn*.
- Hệ thống nhận ra địa danh trước khi gọi AI. Khối nơi chốn cho biết Phường Bến Nghé nay thuộc Phường Sài Gòn (trong dữ liệu địa giới, phường này không bị chia nên không phải chọn).
- Trợ lý **hỏi lại** bằng thẻ lựa chọn: «Trước đây bạn đã từng kết hôn chưa?» với «Chưa từng», «Đã ly hôn», «Vợ/chồng đã mất». AI chỉ giúp xác định thủ tục (1.004873) từ câu hỏi; câu hỏi lại và các lựa chọn lấy từ quy tắc đã duyệt của thủ tục, không do AI viết. Nói: *đó là quy tắc do Sở soạn và Lãnh đạo duyệt, không phải AI đoán*.

**1.2 Trả lời dạng khối.** Chọn «Đã ly hôn».
- Câu trả lời hiện thành khối: số liệu chính (lệ phí 4.000 đồng, thời hạn giải quyết, giá trị sử dụng 6 tháng kể từ ngày cấp, nơi nộp), danh sách giấy tờ, trong đó có **Thông tin Bản án/Quyết định ly hôn** (do quy tắc thêm vào vì người dùng đã ly hôn), các bước giải quyết, căn cứ và hàng nút hành động.
- Chỉ vào một con số và chỉ số trích dẫn cạnh nó, rồi xuống khối **Căn cứ**: đoạn luật nguyên văn mà con số lấy từ đó (lệ phí: Nghị quyết 18/2026/NQ-HĐND, Điều 1 và Phụ lục). Nói: *AI chọn loại khối, còn số liệu do máy chủ lấy từ dữ liệu thủ tục; AI không viết số*.
- Chỉ ra hàng nút: **Chuẩn bị hồ sơ**, **Tải giấy tờ**, **Cổng Dịch vụ công**, Đọc to, **Hỏi cán bộ**. Bấm **Đọc to** (nếu `tts` và `asr` đang chạy) để nghe câu trả lời.

**1.3 Đọc giấy tờ.** Bấm **Tải giấy tờ** ngay ở ô hỏi (mở bộ chọn tệp tại chỗ, không rời Hỏi đáp), chọn `quyet-dinh-ly-hon.png` rồi bấm **Hỏi**.
- Ảnh thu nhỏ hiện trong ô hỏi trước khi gửi, mỗi ảnh có nút bỏ. Sau khi gửi, bong bóng của bạn hiện ảnh, còn câu trả lời là một **thẻ giấy**: tên loại giấy («Bản án/Quyết định ly hôn»), ảnh kèm khung đỏ đánh số, và danh sách từng trường có số trùng khung: cơ quan, số (47/2024/QĐST-HNGĐ), ngày ban hành (19/06/2024), tên một bên. Không có bước hỏi «đúng không» hay «giấy này dùng cho thủ tục nào»: câu trả lời bên dưới thẻ tự nêu thủ tục.
- Nói: *AI chỉ chọn dòng chữ; máy chủ kiểm giá trị có thật nằm trong dòng đó, và khung vẽ từ toạ độ của dòng nên không thể chỉ sai chỗ*. Tesseract đọc đúng khoảng 85% trường trên giấy mẫu, nên thường có một ô sai: bấm **Sửa** ở ô đó để minh hoạ rằng người dân luôn là người xác nhận. Thử `quyet-dinh-ly-hon-nghieng.png` để cho thấy giấy chụp nghiêng đọc kém hơn.
- Ô hỏi ghi rõ: ảnh chỉ dùng trong phiên này, không lưu vào hệ thống (khi bật `PAPER_PROVIDER=anthropic` dòng này nói ảnh được gửi tới dịch vụ AI để đọc).
- Bấm **Xác nhận, thêm vào phiếu** trên thẻ; thẻ đổi thành «Đã thêm vào phiếu». Dưới thẻ, trợ lý trả lời ngắn kèm các câu hỏi gợi ý và nút **Chuẩn bị hồ sơ**.

**1.4 Phiếu chuẩn bị.** Bấm **Chuẩn bị hồ sơ** dưới câu trả lời; trang `/phieu` hiện phiếu.
- Vòng tiến độ đếm giấy bắt buộc. Dòng «Bản án/Quyết định ly hôn» đã có, ghi «ảnh 1». Dòng **tờ khai** ghi «Chưa có» (tờ khai không đọc được từ ảnh). Khối **Việc tiếp theo** ở đầu phiếu nói việc kế tiếp bằng một câu và một nút chính; bấm **Tôi có sẵn** ở một dòng để tự đánh dấu giấy đã có, **Bỏ đánh dấu** để lấy lại. Các giấy «có thể cần» kèm điều kiện (văn bản uỷ quyền chỉ khi nhờ người khác nộp).
- Dòng tờ khai ghi «Tờ khai tải về để trống…» và nút là **Tải tờ khai**: quyết định ly hôn không có trường nào của tờ khai này (họ tên, ngày sinh, số định danh của người xin giấy). Chụp thêm căn cước thì nút thành **Tải tờ khai điền sẵn**. PDF là bản nháp, ghi «Bản nháp, chép sang mẫu chính thức khi nộp». Nói thẳng: *nhóm chưa tìm được bản đăng của mẫu chính thức để đối chiếu từng nhãn, nên đây là bản nháp, người dân chép sang mẫu chính thức khi nộp*.
- Phiếu có mã `PCB-XXXX-XX` và mã QR. Quét QR (hoặc mở `/phieu?ma=PCB-…`) để mở lại ở máy khác. Phiếu ghi «giữ đến» ngày nào và, khi máy chủ có SMTP, có nút **Gửi vào email**. **Nộp trên Cổng Dịch vụ công** là nút phụ cho tới khi đủ giấy, lúc đó thành nút chính; phiếu ghi rõ «chỉ để chuẩn bị, không thay hồ sơ nộp».

**1.5 Chứng minh ảnh không được lưu (1 phút, nên có).** Trong một terminal:

```bash
docker compose exec -T postgres psql -U postgres -c "select code, service_code, facts, confirmed from api.checklists order by created_at desc limit 1"
```

Dòng mới nhất chỉ có mã thủ tục, sự kiện hoàn cảnh và `confirmed` gồm loại giấy với nhãn nguồn («anh-1»): không có tên «LÊ HOÀNG NGUYÊN», không có số quyết định, không có ảnh. Nói: *phiếu tự xoá sau `CHECKLIST_TTL_DAYS` ngày kể từ lần cập nhật cuối*.

**1.6 Chế độ chữ lớn (30 giây, tuỳ chọn).** Bấm **Chữ lớn** để cho thấy giao diện từng bước cho người lớn tuổi: nút cao 64px, micro ở giữa, câu trả lời tự đọc to.

## Kịch bản 2: vòng trả lời của Sở và tri thức (7 phút)

**2.1 Câu không có căn cứ.** Ở cửa sổ người dân, hỏi một câu nằm ngoài bốn thủ tục và kho điều luật, ví dụ về đăng ký nhận cha, mẹ, con ở nước ngoài, hoặc một việc không có trong dữ liệu. Trợ lý trả đúng câu «Tôi chưa có căn cứ để trả lời câu này. Bạn có thể gửi câu hỏi cho cán bộ Sở để được trả lời.» thay vì đoán.
- Nếu stack của bạn vẫn trả lời được một câu bạn chọn, đổi sang câu khác. Mẹo dự phòng: mọi câu trả lời đều có nút **Hỏi cán bộ**, nên có thể bấm nó để đi tiếp.
- Tránh ba câu mà dữ liệu minh hoạ đã trả lời sẵn (`seed-demo.py` tạo mục tri thức cho: con sinh ở nước ngoài và đăng ký khai sinh; đăng ký kết hôn cho người đã ly hôn ở nước ngoài; chứng thực bản sao giấy tờ tiếng nước ngoài): chúng sẽ trả lời ngay từ kho tri thức.

**2.2 Hỏi cán bộ.** Bấm **Hỏi cán bộ**. Không đăng nhập, không để lại số điện thoại. Hệ thống trả mã theo dõi `HD-XXXX-XXXX`. Mở trang `/theo-doi` với mã đó: đầu trang ghi **Sở đã nhận câu hỏi**, dưới là tiến độ (đã gửi, Chuyên viên Sở soạn, Lãnh đạo Sở duyệt, đã trả lời). Ghi lại mã.

**2.3 Chuyên viên soạn.** Ở cửa sổ đã đăng nhập `chuyenvien.an`, mở **Hàng việc** (`/so/hang-viec`): câu mới có trạng thái **Mới** và đồng hồ hạn (mặc định 2 ngày lịch). Bấm câu đó:
- Ngăn phân loại cho thấy mục tri thức gần nhất và các câu gần giống. Với câu này không có mục phù hợp: bấm **Soạn trả lời mới**.
- Màn **Soạn trả lời** có sẵn **bản nháp AI** (chip «Bản nháp AI») kèm các đoạn nguồn có tô sáng. Sửa câu trả lời, viết lại **câu hỏi dạng chung** không có thông tin cá nhân (nó thành tiêu đề của mục tri thức), bấm **Lưu và kiểm**. Ba chip kiểm (trích dẫn, con số, luật còn hiệu lực) phải đạt thì nút **Trình Lãnh đạo Sở** mới bật. Thử thêm một con số không có trong nguồn để cho thấy máy kiểm chặn.
- (Tuỳ chọn) Câu thiếu thông tin thì bấm **Cần làm rõ** để hỏi lại người dân ngay trên trang theo dõi; kịch bản riêng cho chặng này ở [kich-ban-lam-ro.md](kich-ban-lam-ro.md).
- Bấm **Trình Lãnh đạo Sở**. Câu sang trạng thái **Chờ duyệt**.

**2.4 Bốn mắt.** Chỉ ra rằng tài khoản Chuyên viên không có mục **Chờ duyệt** ở thanh bên. Nói: *người duyệt phải khác người soạn; máy chủ trả 409 và cơ sở dữ liệu cũng chặn, không chỉ giao diện*. Đăng xuất, đăng nhập `lanhdao.so`.

**2.5 Lãnh đạo duyệt.** Mở **Chờ duyệt** (`/so/duyet`). Chọn câu vừa trình:
- Thấy câu trả lời, trạng thái ba phép kiểm, căn cứ, người soạn, và **ba việc sẽ xảy ra khi bấm Duyệt**: thành mục tri thức có địa chỉ cố định, người hỏi nhận ngay câu trả lời, một dòng sổ được ghi.
- (Tuỳ chọn) Cho thấy **Trả về kèm lý do** (5 đến 500 ký tự) rồi trình lại.
- Bấm **Duyệt và phát hành**. Mục tri thức `KT-NNNN` được tạo.

**2.6 Người dân nhận câu trả lời.** Ở cửa sổ người dân mở lại `/theo-doi` với mã đã ghi (trang tự đọc lại mỗi 5 giây): đầu trang ghi **Đã có câu trả lời**, mọi bước hoàn tất, câu trả lời mang dấu **«đã được Lãnh đạo Sở duyệt»** kèm căn cứ.

**2.7 Hỏi lại được trả lời ngay.** Hỏi lại đúng câu ở bước 2.1 ở trang Hỏi đáp. Lần này trợ lý trả lời ngay, trích mục tri thức vừa tạo (chip `KT-NNNN`, ghi «theo trả lời của Sở Tư pháp»). Đó là vòng khép kín. Mở địa chỉ của mục để cho thấy dữ liệu mở:

```bash
curl -H 'Accept: application/ld+json' http://localhost:8000/id/hoi-dap/KT-0001
```

(thay `KT-0001` bằng mã thật; mục minh hoạ đầu tiên là `KT-0001`). Kết quả là JSON-LD schema.org `Question` với `acceptedAnswer` và các căn cứ là địa chỉ `/id/law/...`; mục cũng có trong `/id/graph.jsonld` và trang Đồ thị.

**2.8 Kho tri thức và cờ luật (1 phút).** Ở `lanhdao.so` mở **Kho tri thức**. Lọc **Gắn cờ**: các mục minh hoạ trích Luật Hộ tịch 2014, sắp hết hiệu lực (28/02/2027), mang cờ (sau khi chạy `seed-demo.py`). Nói: *từ ngày luật hết hiệu lực, trợ lý ngừng trích mục đó cho tới khi có bản cập nhật được duyệt*.

## Xưởng: phác thủ tục bằng một nút (3 phút, tuỳ chọn)

Đăng nhập `chuyenvien.an`, mở **Xưởng** (`/thiet-ke`), thêm thủ tục mới. Ở bước **Bắt đầu** nhập mã `2.000635`, thả hai tệp `app/test-fixtures/qt-cap-ban-sao.docx` (Quy trình nội bộ) và `app/test-fixtures/to-khai-mau.docx` (Mẫu tờ khai), bấm **Phác thủ tục**. Chỉ ra bốn dòng tiến độ chạy song song, rồi các bước mang «AI đã điền, cần bạn rà»; mở từng bước và nói rõ máy chưa áp dụng gì, cán bộ vẫn bấm **Áp dụng** từng phần. Cần mô hình AI đang chạy như ở phần chuẩn bị.

## Bảng điều hành và đối soát (1 phút)

Mở **Điều hành** (`/so/dieu-hanh`), chọn **7 ngày** hoặc **30 ngày**: số câu hỏi theo ngày, tỉ lệ trả lời ngay so với không có căn cứ, câu chờ và quá hạn, thủ tục và phường được hỏi nhiều nhất, thủ tục thiếu quy tắc, ô «Luật thay đổi» đếm ngược tới 01/3/2027 (ngày Luật Hộ tịch 2026 có hiệu lực). Nói: *số liệu minh hoạ do `seed-demo.py` tạo; số liệu thật chỉ đếm, không lưu nội dung câu hỏi*. Bấm **Đối soát**: «Chuỗi nguyên vẹn, N bản ghi», chứng tỏ mọi lần duyệt, kể cả lần vừa rồi, nằm trong sổ chỉ thêm.

## Câu giám khảo thường hỏi

- **Cổng Dịch vụ công đã có, cần gì VNeGov?** Cổng nhận hồ sơ; VNeGov là bước chuẩn bị trước đó, cho người dân biết cần giấy gì trong hoàn cảnh của mình, và cho Sở một vòng trả lời thành tri thức dùng lại. Nó không nhận hồ sơ.
- **Ảnh giấy tờ có bị lưu không?** Không: [SECURITY.md](../../SECURITY.md) liệt kê các ranh giới; bước 1.5 cho thấy phiếu không chứa giá trị nào.
- **AI có tự duyệt không?** Không. AI chỉ soạn nháp và đề xuất; mọi thứ công bố đều qua Lãnh đạo Sở, người khác người soạn.
- **Dữ liệu có thật không?** Điều luật, lệ phí, thời hạn chép nguyên văn từ nguồn có ghi địa chỉ ([Tính năng chi tiết](../tinh-nang.md#nguồn)); chưa có người có chuyên môn pháp lý rà. Câu hỏi và số liệu sử dụng trong demo là minh hoạ.
- **Độ chính xác?** Bộ 40 câu của trợ lý đạt 35/40 trước luồng mới (README, «Đánh giá trợ lý»); OCR đạt khoảng 85% trường trên giấy mẫu giả, ít hơn với giấy chụp tối, nghiêng. Luồng mới chưa được đo lại toàn bộ.
