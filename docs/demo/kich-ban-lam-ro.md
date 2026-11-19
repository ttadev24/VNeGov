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
# Kịch bản demo: làm rõ với người dân trên hai màn hình

Khoảng 8 phút, hai màn hình đặt cạnh nhau: bên trái là người dân (trình duyệt không đăng nhập, hoặc điện thoại), bên phải là Sở. Kịch bản cho thấy câu hỏi thiếu thông tin không bị trả lời đoán: Chuyên viên hỏi lại đúng câu mà quy tắc của thủ tục cần, người dân bấm một nút ngay trên trang theo dõi, và câu trả lời của Sở dựa trên điều người dân vừa nói. Thiết kế: [docs/design/2026-11-16-lam-ro-voi-nguoi-dan-design.md](../design/2026-11-16-lam-ro-voi-nguoi-dan-design.md); quy trình: [ADR 0033](../adr/0033-chang-lam-ro-trong-flowable.md).

Từ lúc gửi câu hỏi tới lúc bấm «Đã rõ, soạn trả lời», kịch bản không cần mô hình AI (gợi ý câu hỏi lấy từ quy tắc). Bản nháp AI ở bước 5 thì cần. Các bước dưới đây viết theo mã hiện có; hãy diễn tập một lần trước buổi demo.

## Chuẩn bị

1. Dựng stack và kiểm: `./scripts/init-env.sh && docker compose up -d`, rồi `./scripts/smoke.sh` (dòng `workflow: the latest vong-tra-loi has the lam-ro and cho-nguoi-dan steps` phải là `ok`).
2. Muốn người dân nhận thư: đặt `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` trong `.env` theo máy chủ SMTP của đơn vị (xem bảng cấu hình của README), chạy `docker compose up -d`, và chuẩn bị một hộp thư để mở trên màn hình người dân. Không có SMTP thì bỏ qua mọi bước về email: trang không có chữ nào về email.
3. Màn hình Sở: đăng nhập `chuyenvien.an` (mật khẩu là `DEMO_USER_PASSWORD` trong `.env`), mở **Hàng việc** (`/so/hang-viec`). Chuẩn bị thêm một cửa sổ ẩn danh đăng nhập `lanhdao.so` cho bước 6.
4. (Tuỳ chọn) `./scripts/seed-demo.py` để hàng việc có sẵn câu hỏi minh hoạ, trong đó một câu đang chờ người dân trả lời có hai lựa chọn.

## Kịch bản chính

**1. Người dân gửi câu hỏi (màn trái).** Ở `/hoi-dap`, hỏi một câu về giấy xác nhận tình trạng hôn nhân mà người dân muốn cán bộ trả lời, rồi bấm **Hỏi cán bộ** (dưới câu trả lời, hoặc trong thẻ «chưa có căn cứ»). Câu hỏi mang theo thủ tục và các hoàn cảnh người dân đã trả lời trợ lý, nếu có. Khi máy chủ có SMTP, ô **Email (không bắt buộc)** hiện kèm câu «Sở chỉ dùng địa chỉ này để báo cho bạn về câu hỏi này và xoá nó khi câu hỏi đóng»; nhập hộp thư đã chuẩn bị. Bấm gửi, ghi lại mã `HD-XXXX-XXXX`, rồi mở **Theo dõi** với mã đó. Đầu trang ghi **Sở đã nhận câu hỏi**; hộp thư nhận thư «Đã nhận câu hỏi».

**2. Chuyên viên cần làm rõ (màn phải).** Câu mới hiện ở hàng việc với trạng thái **Mới** (trang tự đọc lại mỗi 15 giây). Bấm câu đó, rồi bấm **Cần làm rõ với người dân**. Màn **Làm rõ với người dân** mở ra.
- Câu hỏi chưa gắn thủ tục thì chọn **Thủ tục liên quan**: *1.004873: Cấp Giấy xác nhận tình trạng hôn nhân*.
- Ở **Gợi ý câu hỏi**, gợi ý mang nhãn **Từ quy tắc** là câu hỏi kế tiếp mà quy tắc còn thiếu: «Trước đây bạn đã từng kết hôn chưa?» với ba lựa chọn nếu người dân chưa trả lời câu này với trợ lý, còn không thì câu kế tiếp (ví dụ «Bạn xin cấp lại giấy đã được cấp trước đó?»). Các bước dưới lấy câu về hôn nhân làm ví dụ. Nói: *câu hỏi và các lựa chọn lấy từ quy tắc Sở đã duyệt, không phải AI viết; lựa chọn người dân bấm sẽ thành dữ kiện của câu hỏi*.
- Bấm **Dùng**, rồi **Gửi cho người dân**. Màn ghi «Đang chờ người dân trả lời», ngày sẽ nhắc và ngày hết hạn chờ; hạn trả lời của Sở ghi «tạm dừng».

**3. Người dân trả lời bằng một nút (màn trái).** Trong vòng 5 giây, không cần tải lại, đầu trang theo dõi đổi thành **Sở đang chờ bạn trả lời** kèm câu hỏi và các nút chọn của nó (với câu về hôn nhân: **Chưa từng**, **Đã ly hôn**, **Vợ/chồng đã mất**), dưới là ô «Hoặc gõ câu trả lời»; dải «Ai đang giữ câu hỏi» trên thẻ đánh dấu **Bạn**. Trong «Tiến độ», bước **Làm rõ** thành bước hiện tại và câu hỏi của Sở nằm ngay trong bước đó. Hộp thư nhận thư «Sở hỏi thêm» có nguyên văn câu hỏi và các lựa chọn. Bấm **Đã ly hôn**: đầu trang thành **Chuyên viên Sở đang đọc câu trả lời của bạn**, dải vai chuyển sang **Chuyên viên Sở**, và bước **Làm rõ** của «Tiến độ» có đủ hai tin: câu hỏi của Sở và câu trả lời «Đã ly hôn» kèm chip «Bạn chọn».

**4. Hàng việc đổi nhãn (màn phải).** Màn Làm rõ đang mở tự hiện «Người dân đã trả lời.», tin «Đã ly hôn» và mục **Dữ kiện đã ghi từ lựa chọn của người dân**. Quay về **Hàng việc**: câu đó mang nhãn **Người dân đã trả lời**.

**5. Đã rõ, AI soạn nháp có dùng dữ kiện (màn phải).** Mở lại câu, bấm **Đã rõ, soạn trả lời**. Màn **Soạn trả lời** hiện cuộc trao đổi và dữ kiện (chỉ đọc) phía trên bản nháp; bản nháp AI được soạn với dữ kiện «đã ly hôn» và tin của người dân trong lời nhắc; đọc lại từng câu như mọi bản nháp AI. Sửa nếu cần, viết câu hỏi dạng chung, **Lưu và kiểm**, rồi **Trình Lãnh đạo Sở**. AI tắt thì màn báo «Không có nháp AI» và Chuyên viên tự soạn từ nguồn.

**6. Lãnh đạo Sở thấy cuộc trao đổi và duyệt (cửa sổ `lanhdao.so`).** Mở **Chờ duyệt** (`/so/duyet`), chọn câu vừa trình. Mở khung gập **Trao đổi với người dân**: hai tin kèm giờ, các lựa chọn Sở đưa ra và dữ kiện đã ghi. Nói: *Lãnh đạo biết câu trả lời dựa trên hoàn cảnh nào*. Bấm **Duyệt và phát hành**.

**7. Người dân nhận câu trả lời (màn trái).** Trang theo dõi tự đổi thành **Đã có câu trả lời** với câu trả lời mang dấu «đã được Lãnh đạo Sở duyệt». Trong một chu kỳ đối soát (`QUESTION_SWEEP_SECONDS`, mặc định 60 giây), hộp thư nhận thư «Đã có câu trả lời» (thư không chứa nội dung câu trả lời, chỉ mời mở đường dẫn), và địa chỉ bị xoá khỏi câu hỏi. Bấm **Lập phiếu chuẩn bị**: phiếu mở với đúng thủ tục 1.004873. Dữ kiện đã làm rõ chưa đi theo sang phiếu (trang theo dõi công khai không trả dữ kiện của câu hỏi), nên người dân trả lời lại hoàn cảnh ở phiếu nếu phiếu cần.

Chứng minh địa chỉ đã bị xoá (terminal):

```bash
docker compose exec -T postgres psql -U postgres -c "select code, status, notify_email is null as no_address, mails from api.questions order by created_at desc limit 1"
```

## Kịch bản phụ: thư nhắc và «Hết hạn chờ» (5 phút)

Đặt đồng hồ chờ vài phút trong `.env`, rồi khởi động lại `app`:

```bash
sed -i 's/^CLARIFY_REMIND_AFTER=.*/CLARIFY_REMIND_AFTER=PT1M/; s/^CLARIFY_WAIT_LIMIT=.*/CLARIFY_WAIT_LIMIT=PT3M/; s/^QUESTION_SWEEP_SECONDS=.*/QUESTION_SWEEP_SECONDS=15/' .env
docker compose up -d app
```

Đồng hồ chỉ áp cho các lần chờ bắt đầu sau khi đổi. Gửi một câu hỏi mới kèm email, Chuyên viên **Cần làm rõ với người dân** rồi **Gửi cho người dân**, và người dân **không** trả lời:

- Sau khoảng 1 phút (cộng tới một chu kỳ đối soát), hộp thư nhận **một** thư nhắc, kèm ngày hết hạn chờ. Không có thư nhắc thứ hai cho lần chờ này.
- Sau khoảng 3 phút, câu về cột **Làm rõ** của Chuyên viên với nhãn **Hết hạn chờ**; màn Làm rõ ghi «Người dân chưa trả lời trong hạn chờ.» và có thêm nút **Đóng câu hỏi**. Trang theo dõi ghi **Chuyên viên Sở đang xem câu hỏi**, và bước **Làm rõ** ghi «Sở chưa nhận được trả lời của bạn trong thời hạn chờ. Bạn vẫn có thể viết thêm cho Sở.»
- Bấm **Đóng câu hỏi**, ghi lý do (ít nhất 10 ký tự). Trang theo dõi thành **Sở đã đóng câu hỏi** kèm lý do và nút **Gửi câu hỏi mới**; hộp thư nhận thư «Sở đã đóng câu hỏi» kèm lý do, rồi địa chỉ bị xoá.

Trả đồng hồ về mặc định sau buổi demo:

```bash
sed -i 's/^CLARIFY_REMIND_AFTER=.*/CLARIFY_REMIND_AFTER=P2D/; s/^CLARIFY_WAIT_LIMIT=.*/CLARIFY_WAIT_LIMIT=P7D/; s/^QUESTION_SWEEP_SECONDS=.*/QUESTION_SWEEP_SECONDS=60/' .env
docker compose up -d app
```

## Câu giám khảo thường hỏi

- **AI có tự hỏi người dân không?** Không. Gợi ý từ quy tắc hay từ AI chỉ đổ vào ô soạn của Chuyên viên; không gì tới người dân nếu Chuyên viên không bấm **Gửi cho người dân**. Chỉ lựa chọn của một câu hỏi từ quy tắc mới thành dữ kiện; chữ người dân tự gõ và gợi ý của AI không bao giờ thành dữ kiện.
- **Hệ thống giữ email của người dân bao lâu?** Chỉ ở một cột của câu hỏi, tới khi câu hỏi được trả lời hoặc đóng (muộn nhất 24 giờ sau khi đóng nếu thư cuối không gửi được); cán bộ không bao giờ thấy địa chỉ. Máy chủ SMTP của đơn vị triển khai có giữ thư. Xem [SECURITY.md](../../SECURITY.md).
- **Tin trao đổi có vào kho tri thức không?** Không. Mục tri thức chỉ giữ câu hỏi dạng chung và câu trả lời đã duyệt; tin trao đổi bị xoá `QUESTION_MESSAGES_TTL_DAYS` ngày (mặc định 30) sau khi câu hỏi đóng.
- **Người dân không trả lời thì sao?** Sau `CLARIFY_REMIND_AFTER` họ nhận một thư nhắc; sau `CLARIFY_WAIT_LIMIT` câu về lại Chuyên viên kèm dấu «Hết hạn chờ», và chỉ lúc đó Chuyên viên mới đóng được câu hỏi.
