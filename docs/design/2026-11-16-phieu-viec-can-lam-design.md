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
# Phiếu chuẩn bị thành phiếu việc cần làm, có gửi qua email

Ngày: 16/11/2026. Trạng thái: đã duyệt (16/11/2026). Làm trên nhánh mới từ `main` (sau PR #94).

## 1. Vì sao

Nguyên tắc của người dùng: trang nào tạo ra cũng phải có mục đích và giá trị riêng cho người dân.

Trang `/phieu` hiện chưa đạt. Cùng một danh sách giấy đang hiện ở ba nơi: thẻ trả lời trong Hỏi đáp, `/thu-tuc/<mã>` và `/phieu`. Từ PR #94, việc đọc giấy và các phép kiểm (lệch họ tên, tờ khai còn ô trống) nằm hết trong chat. Khi người dân chưa chụp giấy nào, phiếu chỉ là bản chép danh sách cộng một nút sang Cổng Dịch vụ công. Cụ thể trên màn hiện tại:

- Phiếu đang 0/2 mà nút chính là "Nộp trên Cổng Dịch vụ công".
- Nhãn "Còn thiếu" nghĩa là chưa chụp, nhưng người dân đọc thành mình thiếu giấy thật. Không có cách tự đánh dấu giấy đã có.
- Tên giấy là nguyên văn luật, dài ba dòng. Dòng "có thể cần" lặp điều kiện hai lần.
- Dòng "hai bên cùng có mặt, không được uỷ quyền" nằm cuối trang, chữ nhỏ.
- Chat báo họ tên lệch giữa hai giấy, phiếu vẫn ghi "Đủ".
- Mỗi lần phiếu đổi, máy chủ tạo mã mới, nên mã đã lưu trỏ về bản cũ.

**Mục đích mới của phiếu:** phiếu là thứ còn lại sau khi đóng chat. Chat mất khi đóng tab; phiếu có mã và được giữ 30 ngày. Ngày đi làm thủ tục, người dân mở phiếu ra là biết mang gì, ai phải đi, đi đâu, tốn bao nhiêu và còn việc gì chưa xong. Email là một cách giữ phiếu để tìm lại.

## 2. Mục tiêu

1. Đầu trang có khối **Việc tiếp theo**: một câu, một nút chính, đổi theo trạng thái phiếu.
2. Mỗi dòng giấy có tên ngắn dễ hiểu, một việc để làm, và nguyên văn quy định gập lại bên dưới.
3. Người dân tự đánh dấu "Tôi có sẵn" cho một giấy mà không cần chụp.
4. Cảnh báo của các giấy đã xác nhận trong chat hiện trên phiếu, không mang giá trị cá nhân.
5. Lưu ý quan trọng của thủ tục (ví dụ hai bên cùng có mặt) nằm ngay dưới tiêu đề.
6. Một phiếu giữ một mã suốt đời nó. Mã, QR và link luôn mở bản mới nhất.
7. Người dân nhập email để nhận phiếu vào hộp thư. Địa chỉ không được lưu.
8. Bản Chữ lớn, bản in và thư email cho cùng nội dung với trang thường.

## 3. Không làm

- Chọn phường ngay trên phiếu. Phường vẫn lấy từ Hỏi đáp; chưa có thì ghi chung như hiện nay.
- Đếm số bản của một giấy (ví dụ đủ hai căn cước cho hai người). Một dấu tích cho cả dòng.
- Thêm quy tắc hoàn cảnh cho thủ tục chưa có quy tắc.
- Gộp phiếu vào chat (hướng B, mục 5).
- Lưu địa chỉ email, gửi thư nhắc lại, gửi thư khi phiếu sắp hết hạn hay khi luật đổi.
- Đính kèm tệp vào thư (PDF phiếu, tờ khai).
- Thêm container nhận thư thử (Mailpit, MailHog) vào compose.
- Sửa Xưởng thủ tục để soạn tên ngắn của giấy (xem 6.2).

**Điều sẽ làm hỏng tính năng dù nó vẫn chạy:**

- Địa chỉ email nằm lại trong cơ sở dữ liệu, nhật ký hay `usage_events`.
- Họ tên, số giấy tờ, ngày sinh hay bất kỳ giá trị đọc từ giấy nằm lại ở máy chủ hoặc xuất hiện trong thư.
- Thư mang được nội dung do người gửi tự gõ, hoặc máy chủ bị dùng để gửi thư hàng loạt.
- Phiếu báo đã sẵn sàng nộp trong khi còn cảnh báo chưa được xem.
- Mở phiếu bằng mã trên máy khác làm mất dấu tích đã có.
- Phiếu bị hiểu là hồ sơ đã nộp (giữ từ design luồng mới).
- Bản cài sạch không chạy được vì thiếu SMTP.

## 4. Ràng buộc

- Sửa `DESIGN.md` trước, rồi mới sửa code (bảng hành trình, nút, thành phần phiếu, Chữ lớn).
- Thư viện mới duy nhất: `nodemailer` 10.6.0, giấy phép MIT-0, không có thư viện con (kiểm bằng `npm view nodemailer` ngày 16/11/2026). Người dùng đã duyệt. Thêm dòng vào `COPYRIGHT.md` và mục "Giấy phép" của README trong cùng thay đổi. Cần thêm thư viện nào khác thì dừng lại và hỏi.
- Mọi cấu hình mới đọc từ biến môi trường, có mặc định, thêm vào `.env.example` và `scripts/init-env.sh`.
- Bản cài sạch (`./scripts/init-env.sh && docker compose up -d`) không có SMTP: phiếu chạy đủ, chỉ ẩn phần email.
- Máy chủ tính, trang chỉ hiển thị: việc tiếp theo, cảnh báo và tiến độ do máy chủ tính, như phiếu hiện nay.
- Dữ liệu prod giữ nguyên: migration không sửa hay xoá dữ liệu, chỉ thêm cột có mặc định và nới ràng buộc (ví dụ thêm một kiểu vào `CHECK` của `usage_events` ở `app/sql/016_usage_events.sql`). Phiếu cũ vẫn mở được. Mọi tệp SQL chạy lại mỗi lần khởi động (`app/compose.yml`), nên migration phải chạy lại được nhiều lần.
- Một màn chỉ có một nút chính (`DESIGN.md`).

## 5. Các cách đã cân nhắc

- **A. Phiếu việc cần làm (đã chọn).** Giữ `/phieu`, sắp lại quanh việc tiếp theo. Phiếu có giá trị riêng mà chat không có: bền, mở lại được, in được, gửi được. Người dùng chọn hướng này.
- **B. Gộp phiếu vào chat.** Phiếu thành một thẻ trong Hỏi đáp, `/phieu` chỉ còn là bản lưu để in. Hết lặp nội dung, nhưng phải viết lại lớn, đụng cả Chữ lớn, và người vào từ `/thu-tuc` hoặc mở bằng mã không có chat để xem. Bỏ.
- **C. Chỉ sửa chữ và thứ tự nút.** Rẻ nhất, nhưng phiếu vẫn là bản chép danh sách. Bỏ.

Cho email:

- **Gửi thật qua SMTP (đã chọn).** Người dùng yêu cầu ô nhập email và thư tới hộp thư.
- **Liên kết `mailto:` hoặc nút chia sẻ của trình duyệt.** Không cần máy chủ thư và không chạm dữ liệu cá nhân, nhưng phụ thuộc ứng dụng thư trên máy người dân và không đúng yêu cầu. Bỏ.

## 6. Thiết kế

### 6.1 Một phiếu, một mã

- Hiện `POST /public/checklists` tạo dòng mới với mã mới mỗi lần giấy hay câu trả lời đổi (`phieu/page.js` gọi `make()` lại sau khi tải tờ khai). Đổi thành: phiếu được tạo một lần, các lần sau **cập nhật tại chỗ** cùng mã. Bảng `api.checklists` đã cấp quyền `UPDATE` cho `app_service`.
- Ai có mã thì cập nhật được phiếu, như ai có mã thì xem được. Mã sinh ngẫu nhiên như hiện nay và tuyến cập nhật có giới hạn tần suất.
- **Gộp, không ghi đè.** Một lần cập nhật chỉ thêm giấy đã xác nhận, thêm hoặc bỏ dấu tích tay, và đổi câu trả lời hoàn cảnh. Trình duyệt không có giấy nào trong `sessionStorage` (mở bằng mã trên máy khác) thì không làm mất gì. Một giấy đọc từ ảnh thay cho dấu tích tay của cùng dòng.
- Tab đã lập phiếu cho một thủ tục thì mở lại đúng phiếu đó và cập nhật nó (thay cho `rememberedSheet` chỉ dùng lại khi mọi thứ giống hệt).
- **Thời hạn** tính từ lần cập nhật cuối, vẫn theo `CHECKLIST_TTL_DAYS` (mặc định 30). Việc dọn phiếu hiện đọc `created_at` (`purgeChecklists`), nên cần một cột thời điểm cập nhật. Máy chủ trả ngày hết hạn; trang, bản in và thư ghi ngày đó. Thông báo "không tìm thấy phiếu" không còn ghi cứng "30 ngày".
- `usage_events` kiểu `lap-phieu` chỉ ghi khi phiếu được tạo, không ghi mỗi lần cập nhật, để số "phiếu đã lập" trên bảng điều hành không phồng lên.

### 6.2 Dòng giấy

Mỗi dòng có:

- **Trạng thái:** "Đã có" (kèm "Đọc từ ảnh 1", "Tải từ phiếu này" hoặc "Bạn tự đánh dấu"), "Chưa có" (thay "Còn thiếu"), "Có thể cần" (kèm điều kiện, ghi một lần).
- **Tên ngắn.** Lấy theo thứ tự: trường mới `x:shortName` của mục `documentsRequired` trong dữ liệu thủ tục; không có thì tên loại giấy trong `app/data/doc-types.json`; không có nữa thì tên đầy đủ như hiện nay. Viết `x:shortName` cho bốn thủ tục trong `app/data/services/`, ví dụ "Căn cước của hai bên nam, nữ (bản chính)", "Tờ khai đăng ký kết hôn". Tên ngắn phải giữ ý ai là người có giấy.
- **Nguyên văn quy định** (tên đầy đủ hiện nay) và căn cứ điều luật gập lại dưới tên ngắn, mở bằng một lần bấm. Bản in mở sẵn.
- **Một việc để làm:** giấy có loại trong danh mục thì "Chụp" (mở `/hoi-dap?dinh-kem=1&thu-tuc=<mã>`); tờ khai thì "Tải tờ khai" như hiện nay; mọi dòng chưa có thì thêm "Tôi có sẵn". Dòng tự đánh dấu có "Bỏ đánh dấu".

Dấu tích tay tính theo dòng (`key` của mục), không theo loại giấy, vì có giấy không có loại. Dấu tích tay được tính vào vòng tiến độ như giấy đọc từ ảnh.

Xưởng thủ tục không soạn `x:shortName` trong đợt này. Hai quy tắc cho Xưởng, đều có test:

- Lưu thủ tục mà không đổi tên một giấy thì giữ nguyên `x:shortName` của giấy đó.
- Đổi tên một giấy thì bỏ `x:shortName` của giấy đó (hiện `thiet-ke/page.js` giữ lại), để tên ngắn không nói khác nguyên văn mới. Dòng đó lùi về tên loại giấy.

`app/server/seed.js` bỏ qua thủ tục mà cán bộ đã sửa trong Xưởng. Thủ tục như vậy trên prod không nhận `x:shortName` từ tệp dữ liệu và dùng mức lùi (tên loại giấy). Chấp nhận điều này, không viết bản vá dữ liệu.

### 6.3 Cảnh báo từ giấy đã xác nhận

- Khi cập nhật phiếu, trình duyệt gửi kèm các giấy đã xác nhận cùng giá trị của chúng (như `earlierPapers` gửi cho `/public/papers/reply`). Máy chủ chạy lại `crossCheck` và `fieldIssues` của `paperChecks.js` trong bộ nhớ của lần gọi, rồi **chỉ lưu phần không có giá trị**: loại cảnh báo, trường nào, giấy nào. Giá trị không được ghi vào cơ sở dữ liệu hay nhật ký.
- Lời cảnh báo trên phiếu do máy chủ dựng từ phần đã lưu, không có giá trị: "Họ tên ghi khác nhau giữa Căn cước và Giấy khai sinh", "Ngày sinh ghi khác nhau giữa …", "Tờ khai còn trống ô: Ngày sinh bên nữ", "Tờ khai sai dạng ở ô: Số định danh cá nhân bên nam".
- Cảnh báo được lưu kèm các giấy nó nói tới. Một lần cập nhật chỉ tính lại những cảnh báo mà **mọi** giấy liên quan đều có trong lần gọi đó; cảnh báo nhắc tới một giấy không có trong lần gọi thì giữ nguyên. Nhờ vậy máy khác thêm một ảnh không xoá được cảnh báo giữa hai giấy mà nó không giữ.
- **Cách hết cảnh báo.** Ảnh và thẻ giấy không được lưu lại sau khi rời Hỏi đáp (`paperTurn.js`, `DESIGN.md` mục Papers in the chat), nên phiếu không có màn nào để sửa giá trị. Hai đường: còn ở trong chat thì sửa giá trị ngay trên thẻ giấy như hiện nay rồi mở phiếu; đã rời chat thì chụp lại giấy đó (giấy mới thay giấy cũ cùng loại) rồi mở phiếu. Không làm màn xem và sửa lại giấy đã xác nhận.
- Giấy thật có thể lệch nhau thật. Người dân bấm "Tôi đã xem lại" để ghi nhận; cảnh báo vẫn hiện trên phiếu ở dạng lưu ý, nhưng không còn chặn bước tiếp theo. Cảnh báo mới xuất hiện sau đó thì cần xem lại lần nữa.
- Nhãn địa danh cũ không phải cảnh báo, không đưa sang phiếu.

### 6.4 Việc tiếp theo

Máy chủ trả một mục `next` cùng phiếu, chọn theo thứ tự:

| Thứ tự | Khi | Câu hiện | Nút chính |
|---|---|---|---|
| 1 | Còn cảnh báo chưa xem | "Giấy tờ của bạn có chỗ cần xem lại" kèm cảnh báo đầu tiên và câu "Hãy so lại trên giấy thật. Máy đọc sai thì chụp lại; giấy ghi khác nhau thật thì hỏi cán bộ." | "Chụp lại giấy tờ" (mở `/hoi-dap?dinh-kem=1&thu-tuc=<mã>`); nút phụ "Tôi đã xem lại" |
| 2 | Còn giấy bắt buộc (không tính tờ khai) chưa có | "Chuẩn bị: <tên ngắn của giấy được chọn>" | "Chụp giấy tờ", hoặc "Tôi có sẵn" (xem dưới bảng) |
| 3 | Tờ khai chưa tải | "Tải tờ khai" (ghi rõ điền sẵn hay để trống, như hiện nay) | "Tải tờ khai" hoặc "Tải tờ khai điền sẵn" |
| 4 | Đủ hết | "Bạn đã đủ giấy. Nộp trên Cổng Dịch vụ công hoặc mang giấy tới <nơi nộp>" | "Nộp trên Cổng Dịch vụ công" |

- **Giấy được chọn ở bước 2.** Giấy không có loại trong danh mục thì không chụp được (ví dụ `ban-chinh` của `2.000815`, `giay-chung-sinh` của `1.001193`). Bước 2 chọn giấy bắt buộc chưa có đầu tiên **chụp được**, nút chính là "Chụp giấy tờ". Khi mọi giấy còn thiếu đều không chụp được thì chọn giấy đầu tiên trong số đó, nút chính là "Tôi có sẵn" và bấm là đánh dấu giấy ấy.
- Nút "Nộp trên Cổng Dịch vụ công" luôn có mặt: là nút phụ ở bước 1 đến 3, là nút chính ở bước 4. Thủ tục không có liên kết Cổng thì bước 4 không có nút chính, chỉ có câu và dòng "Hãy tra cứu thủ tục này trên Cổng Dịch vụ công" như hiện nay.
- Thủ tục không có giấy bắt buộc đi thẳng tới bước 4.
- Câu đọc to của Chữ lớn (`checklistSummary`) dựng từ cùng mục `next`.
- Trên điện thoại, nút chính nằm ở thanh dưới (`ActionBar`) như nút Cổng hiện nay.

### 6.5 Bố cục trang

```
Phiếu chuẩn bị · Đăng ký kết hôn                      0/2 giấy
Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp.

Lưu ý: Hai bên cùng có mặt khi đăng ký. Không được uỷ quyền.

Việc tiếp theo
Chuẩn bị: Căn cước của hai bên nam, nữ
[Chụp giấy tờ]   Nộp trên Cổng Dịch vụ công

Giấy cần có
( ) Chưa có   Căn cước của hai bên nam, nữ (bản chính)   [Chụp] [Tôi có sẵn]
              Xem quy định >
( ) Chưa có   Tờ khai đăng ký kết hôn                    [Tải tờ khai]
 ?  Có thể cần  Giấy xác nhận thông tin về cư trú
              Chỉ khi cán bộ không tra được cư trú của bạn

Lệ phí: Miễn phí · Thời hạn: 1 ngày làm việc
Nơi nộp: UBND phường Sài Gòn
Ghi chú và căn cứ >

Giữ phiếu
[QR]  PCB-YMSH-JQ · giữ đến 16/12/2026
      Quét mã hoặc nhập mã ở trang Phiếu để mở lại trên máy khác.
      [Gửi vào email]  [In phiếu]
```

- **Lưu ý** là các mục `x:kind: note` của thủ tục và ghi chú từ quy tắc, đã có trong `notes` của phiếu. Chuyển từ cuối danh sách lên ngay dưới tiêu đề.
- Thứ tự trên điện thoại: tiêu đề, lưu ý, việc tiếp theo, giấy, lệ phí và nơi nộp, giữ phiếu.
- "Giấy bạn đã thêm" và dòng "Phiếu có thể cần thêm giấy tuỳ hoàn cảnh" giữ như hiện nay.
- Bản in: bỏ nút, mở sẵn nguyên văn quy định, giữ lưu ý, cảnh báo, QR, mã và ngày hết hạn.
- **Chữ lớn** (`LargeChecklist`): màn đầu là việc tiếp theo và lưu ý; mỗi giấy vẫn một màn, có "Tôi có sẵn"; màn cuối có "Gửi phiếu vào email". Cùng dữ liệu với trang thường.
- Bố cục chi tiết, kích thước và màu theo `DESIGN.md`; hình trên chỉ cho thứ tự và nội dung.

### 6.6 Gửi phiếu qua email

- Bấm "Gửi vào email" mở một ô nhập địa chỉ tại chỗ, kèm dòng: "Địa chỉ chỉ dùng để gửi thư này, VNeGov không lưu lại." Gửi xong hiện "Đã gửi tới <địa chỉ>. Chưa thấy thư thì xem hộp thư rác." Lỗi thì nói rõ và mời thử lại hoặc in phiếu.
- Máy chủ nhận mã phiếu và địa chỉ, kiểm dạng địa chỉ và độ dài, dựng thư từ phiếu đang lưu, gửi qua SMTP bằng `nodemailer`, rồi bỏ địa chỉ. Địa chỉ không vào cơ sở dữ liệu, không vào nhật ký, không vào `usage_events`. Nhật ký chỉ ghi gửi được hay lỗi và lớp lỗi; `usage_events` ghi một kiểu mới với mã thủ tục.
- **Thư là chữ thuần, mẫu cố định**, tiêu đề "Phiếu chuẩn bị <mã>: <tên thủ tục>". Nội dung: tên thủ tục, tiến độ, việc tiếp theo, từng giấy kèm trạng thái, lưu ý, cảnh báo, lệ phí, thời hạn, nơi nộp, link `${PUBLIC_URL}/phieu?ma=<mã>`, ngày hết hạn, câu "Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp", và câu "Ai đó đã nhập địa chỉ này trên VNeGov. Nếu không phải bạn, hãy bỏ qua thư; chúng tôi không lưu địa chỉ của bạn và không gửi thêm thư nào." Không có nội dung nào do người gửi gõ.
- **Chống lạm dụng:** giới hạn theo IP, theo mã phiếu, và một trần số thư mỗi ngày cho cả hệ thống (biến môi trường, có mặc định). Quá trần thì báo "Hôm nay chưa gửi thư được, hãy in phiếu hoặc lưu mã".
- **Cấu hình:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` và trần mỗi ngày. `SMTP_HOST` trống là tắt: máy chủ báo cho trang qua một cờ, trang ẩn nút và mọi chữ về email; tuyến gửi trả lỗi rõ ràng. `SMTP_PASS` là bí mật, xử lý như `ANTHROPIC_API_KEY` (không in, không log, không vào image).
- **ADR 0032** ghi: chọn `nodemailer`, địa chỉ không lưu ở VNeGov nhưng máy chủ SMTP của bên thứ ba có giữ thư, đơn vị triển khai tự chọn và chịu trách nhiệm về máy chủ SMTP, và lý do bỏ `mailto:`.

### 6.7 Tài liệu sửa cùng đợt

- `DESIGN.md`: dòng "Take the checklist" của hành trình 1, quy tắc nút chính trên phiếu, thành phần phiếu, phần Chữ lớn.
- `docs/design/2026-11-13-luong-moi-design.md`: thêm ghi chú "Sửa đổi 2026-11-16" ở mục 2 (dòng "không gửi SMS hoặc email" vẫn đúng cho việc báo có câu trả lời; phiếu được gửi email theo yêu cầu của người dân) và ở mục 6.3 (một mã, dấu tích tay, việc tiếp theo, cảnh báo).
- README (cấu hình SMTP, giới hạn đã biết, "Giấy phép"), `COPYRIGHT.md`, `CHANGELOG.md` dưới `[Unreleased]`, `docs/architecture.md` nếu có mô tả phiếu, ADR 0032.

### 6.8 Kiểm thử

Theo bảng trong `CONTRIBUTING.md`:

- Test đơn vị: chọn việc tiếp theo cho từng trạng thái; gộp khi cập nhật (không mất dấu tích, ảnh thay dấu tích tay); cảnh báo lưu không có giá trị; "Tôi đã xem lại"; tên ngắn và các mức lùi; dựng thư (không có giá trị cá nhân, không có địa chỉ trong nhật ký); tắt khi thiếu `SMTP_HOST`; các giới hạn gửi. Gửi thư trong test dùng transport giả có sẵn của `nodemailer`, không cần máy chủ thư.
- `./scripts/test-sql.sh` cho migration mới.
- `./scripts/e2e.sh` và `./scripts/e2e-browser.sh`: sửa các bước phiếu hiện có theo hành vi mới (một mã qua các lần cập nhật, "Tôi có sẵn", việc tiếp theo). Email không kiểm trong e2e vì stack thử không có SMTP; e2e chỉ kiểm nút email ẩn.
- Một lần gửi thật bằng tay trên máy demo sau khi có tài khoản SMTP, ghi lại kết quả.

## 7. Để bên làm tự quyết

- Tên và hình dạng tuyến cập nhật phiếu, tuyến gửi email, và cờ báo email đang bật.
- Tên cột mới và hình dạng JSON của dấu tích tay, cảnh báo, "đã xem lại", miễn không chứa giá trị đọc từ giấy.
- Con số cụ thể của các giới hạn gửi thư và trần mỗi ngày.
- Lời văn chi tiết của thư và của các câu việc tiếp theo, theo giọng của `DESIGN.md`.
- Bố cục chi tiết của khối Việc tiếp theo, khối Giữ phiếu và ô nhập email, theo `DESIGN.md`.
- Cách hiện nhiều lưu ý khi một thủ tục có hơn hai mục.

## 8. Cần người dùng cấp

- Một tài khoản SMTP cho prod và máy demo (máy chủ, cổng, tên, mật khẩu, địa chỉ gửi). Không có thì tính năng email vẫn làm xong và test được, nhưng tắt trên prod.

## 9. Quyết định của người thiết kế, người dùng đã xem

Người dùng đã đọc và đồng ý các mục này trong buổi trao đổi ngày 16/11/2026: một phiếu một mã; "Tôi có sẵn" tính vào tiến độ; cảnh báo sang phiếu không mang giá trị; việc tiếp theo do máy chủ tính; lưu ý lên đầu trang; `nodemailer`, thư chữ thuần; ba việc chưa làm ở đầu mục 3.

Người thiết kế tự đặt thêm khi viết, người dùng chưa xác nhận:

1. Thời hạn 30 ngày tính từ lần cập nhật cuối, không phải từ lúc tạo.
2. Trường dữ liệu mới `x:shortName` cho tên ngắn của giấy, viết tay cho bốn thủ tục.
3. Nút "Tôi đã xem lại" để cảnh báo không chặn mãi bước nộp.
4. Trần số thư mỗi ngày cho cả hệ thống.
5. Không thêm container nhận thư thử; e2e không gửi thư.
6. Bước 1 dẫn tới chụp lại giấy, không làm màn sửa lại giấy đã xác nhận (reviewer chỉ ra chat không lưu thẻ giấy).
7. Bước 2 ưu tiên giấy chụp được; không còn giấy nào chụp được thì nút chính là "Tôi có sẵn".
8. Cảnh báo nhắc tới giấy không có trong lần cập nhật thì giữ nguyên.
9. Đổi tên giấy trong Xưởng thì bỏ tên ngắn của giấy đó; thủ tục đã bị sửa trên prod dùng tên loại giấy, không vá dữ liệu.
