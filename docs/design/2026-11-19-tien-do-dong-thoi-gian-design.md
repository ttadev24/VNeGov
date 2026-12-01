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
# Tiến độ thành dòng thời gian trao đổi: thiết kế

Ngày 19/11/2026. Trang `/theo-doi` (thường và Chữ lớn).

## Vì sao

Trang theo dõi hiện có khối "Tiến độ" chỉ là năm dòng tên bước với giờ, và khối "Trao đổi với Sở" tách riêng ở dưới. Người dân phải tự ghép: Sở hỏi gì ở bước nào, mình đã trả lời gì, câu hỏi đang nằm ở ai, còn bao lâu. Người dùng (nhóm) thấy trang "sơ sài": nó không cho thấy cuộc qua lại giữa người dân và cán bộ Sở.

## Mục tiêu

- Một dòng thời gian duy nhất: mỗi bước kèm các tin trao đổi thuộc bước đó, ai đang giữ câu hỏi, giờ.
- Thẻ đầu trang nói ai đang giữ câu hỏi mà không dùng vạch màu.
- Khối hồ sơ: mã, câu hỏi, ngày gửi, hạn trả lời, số lượt Sở hỏi.
- Áp dụng cho mọi trạng thái (`so-nhan`, `cho-ban`, `so-doc`, `so-soan`, `so-duyet`, `da-tra-loi`, `da-dong`, `gop-lam-ro`), câu không qua Làm rõ (4 bước), trao đổi đã xoá; khổ điện thoại, máy tính và Chữ lớn.

## Không làm

- **Không hiện qua lại nội bộ của Sở** (Lãnh đạo trả lại chuyên viên, giờ bắt đầu soạn hay duyệt). Người dùng đã chốt: chỉ người dân và cán bộ Sở.
- Không thêm bảng lịch sử trạng thái. Không tên cán bộ nào ra trang người dân (giữ nguyên quy tắc hiện tại).
- Không đổi luồng gửi tin, hỏi lại 5 giây một lần, email, đọc to.

## Phải tránh (thất bại dù chạy đúng)

- Vạch màu bên trái thẻ, nền màu theo trạng thái: người dùng thấy "giống AI làm".
- Hiện một thông tin mà dữ liệu không chứng minh được (ví dụ "Bạn chọn" cho câu gõ tay trùng chữ, hay thời lượng bước không có giờ kết thúc).

## Ràng buộc

- DESIGN.md là chuẩn: sửa DESIGN.md trước rồi mới sửa code. Token, thang chữ 12–52, `--info` cho Sở đang làm, đỏ chỉ cho hành động, một nút chính mỗi lúc.
- `web/` và `server/` không import nhau. Mọi file có header Apache-2.0.
- Mockup đã duyệt: `tien-do-v4.html`, phương án thẻ A (scratchpad của phiên, không vào repo).

## Phương án đã xét

1. **Ghép phía trang (đã chọn).** Server trả như cũ cộng một cờ lựa chọn; trang tự xếp tin vào bước. Ít đổi server, không thêm bảng.
2. Server trả sẵn dòng thời gian (sự kiện theo bước). Chính xác hơn về giờ từng bước nhưng cần bảng lịch sử trạng thái, đúng phần người dùng đã loại.
3. Giữ hai khối, chỉ làm đẹp. Không giải quyết việc phải tự ghép, người dùng chê sơ sài.

## Thiết kế

### Thứ tự khối (thay DESIGN.md dòng 359)

Điện thoại: tiêu đề, khối hồ sơ, thẻ người giữ, câu trả lời (khi có), Tiến độ, hộp email. Máy tính (từ 1024px): cột trái thẻ người giữ, câu trả lời, Tiến độ; cột phải 340px dính khi cuộn gồm khối hồ sơ và hộp email. Mỗi khối vẫn vẽ một lần.

### Khối hồ sơ (`.track-dossier`, thay `.track-code-line` + `.track-question`)

Mã (mono 17px), "Sao chép mã", "Xem mã khác"; câu hỏi gọn 3 dòng với nút "Xem cả câu hỏi" / "Thu gọn" (chỉ khi câu dài hơn 3 dòng); danh sách `dl`:
- "Gửi lúc": giờ bước `da-gui`.
- "Hạn trả lời": `dueAt`, dòng phụ "còn N ngày" (hoặc "còn N giờ" dưới 1 ngày, "quá hạn" khi đã qua). Khi `holder === 'cho-ban'`: dòng phụ "tạm dừng trong lúc chờ bạn" (đúng với server: `shiftedDue` cộng thời gian chờ vào hạn). Câu đã xong: "Trả lời lúc" hoặc "Đóng lúc" thay cho hạn.
- "Sở hỏi thêm": số tin của Sở, "Không" khi 0; không có dòng này khi trao đổi đã xoá.

### Thẻ người giữ (`.track-holder`, phương án A)

Bỏ vạch trái 4px và `data-tone`. Card trơn: viền `--line`, `--r`, padding 16px.
- Dòng đầu: dải vai trò `Bạn — Chuyên viên Sở — Lãnh đạo Sở` (13px, `--ink-3`, nối bằng gạch 8px `--line-2`); vai trò đang giữ là pill nền `--ink`, chữ `--surface`, 600, `aria-current="true"`. Không có màu trạng thái.
- Ánh xạ: `cho-ban` ra Bạn; `so-doc`, `so-soan`, `gop-lam-ro` ra Chuyên viên Sở; `so-duyet` ra Lãnh đạo Sở; `so-nhan` không pill nào. `da-tra-loi` và `da-dong` không vẽ dải.
- Câu người giữ (giữ nguyên bảy câu `HOLDER_TEXT`), 20px/700.
- Dòng phụ 14px `--ink-2`: "Bước k/n" theo bước `now`; `so-nhan`: "Đang chờ một chuyên viên nhận câu hỏi."; đã xong: "Trả lời lúc …" / "Đóng lúc …". Khi Sở đang hỏi (`cho-ban`) bỏ dòng phụ, thay bằng "Lượt hỏi thứ k. Sở hỏi lúc …" trên câu hỏi; phần lựa chọn, ô gõ, mic, "Gửi" giữ nguyên.
- Đọc màn hình: dải vai trò có `aria-label="Ai đang giữ câu hỏi"`; câu người giữ vẫn là `h2` nhận focus sau khi gửi.

### Tiến độ (`.track-progress`, gộp `.track-thread` vào)

Tiêu đề "Tiến độ", dòng tóm tắt ("2 lượt Sở hỏi, 5 tin trao đổi." / "Chưa có trao đổi nào."), bộ lọc hai nút "Tất cả" / "Chỉ trao đổi" (`aria-pressed`, chỉ khi có tin; "Chỉ trao đổi" chỉ giữ các bước có tin, và luôn giữ bước đang chứa nút hay ô "Viết thêm cho Sở" khi ô còn mở được). Tin người dân gửi từ ô "Viết thêm cho Sở" mở bước đang gập chứa nó, nên tin vừa gửi luôn thấy được.

Danh sách bước `ol` như hiện tại (server vẫn quyết bước nào có). Mỗi bước: dấu tròn (đã xong: nền `--ink-3`; hiện tại: viền và nền `--info`/`--info-soft`, khi chờ bạn dùng `--warn`/`--warn-soft`; chưa tới: rỗng; bỏ qua khi đóng: viền đứt); tên bước 17px; giờ 13px `--ink-3`; đường nối dọc, đứt ở đoạn đang làm. Máy tính có cột trái 132px ghi vai trò giữ bước (đang giữ: "Đang ở: …", màu `--info` hoặc `--warn`); điện thoại chỉ ghi "Đang ở: …" dưới bước hiện tại.

Nội dung từng bước:
- **Đã gửi**: "Bạn gửi câu hỏi." Với `gop-lam-ro`: thêm câu "Sở gộp câu của bạn với một câu giống." (không giờ).
- **Làm rõ**: các tin trao đổi (xem quy tắc xếp tin). Đã xong: "k lượt hỏi, trao đổi từ <giờ tin Sở đầu> đến <giờ tin cuối>"; các tin gấp lại sau nút "Xem n tin trao đổi" / "Thu gọn". Đang chờ bạn: tin Sở cuối có dòng `--warn` "Đang chờ bạn. Trả lời ở khung trên cùng" (link tới thẻ người giữ, không lặp lựa chọn). `so-doc`: dòng "Chuyên viên đang đọc câu trả lời mới nhất của bạn. Có thể Sở hỏi thêm." `gop-lam-ro`: khung đứt "Sở đang hỏi thêm người gửi câu kia. Trao đổi đó là của người khác nên không hiện ở đây. Câu trả lời cho câu kia cũng sẽ là câu trả lời cho bạn." Trao đổi đã xoá (bước Làm rõ có mà không còn tin): khung đứt "Nội dung trao đổi đã được xoá sau khi câu hỏi có kết quả."
- **Chuyên viên Sở soạn**: hiện tại: "Dự kiến trả lời trước …". Chưa tới: "Sau khi đủ thông tin, chuyên viên soạn trả lời." (hoặc câu tương đương cho câu 4 bước).
- **Lãnh đạo Sở duyệt**: chưa tới: "Lãnh đạo Sở duyệt trước khi gửi bạn."
- **Đã trả lời**: giờ trả lời; "Câu trả lời ở phía trên." **Sở đã đóng câu hỏi**: giờ đóng và lý do; các bước không tới để trống (xem Các trường hợp biên).
- "Viết thêm cho Sở" (nút phụ) nằm ở bước hiện tại khi `canWrite` và không `cho-ban`; hộp mở tại chỗ, giữ nguyên hành vi của `TrackThread` (chuyển chữ sang thẻ người giữ khi Sở bắt đầu chờ, chỉ đọc khi câu hỏi thôi nhận tin, lỗi gửi, focus).

Tin trao đổi: Sở trên nền `--surface-2`, viền `--line`; người dân nền `--surface`, viền `--line-2`. Máy tính lệch nhẹ (tin Sở chừa phải 48px, tin dân chừa trái 48px). Dòng đầu 13px: "Sở hỏi" + "lượt k", hoặc "Bạn trả lời" (tin dân đầu tiên sau một tin Sở) / "Bạn viết thêm" (tin dân khác); giờ; với câu trả lời đầu tiên: "sau <khoảng>" tính từ tin Sở trước nó ("chưa tới 1 phút sau" khi dưới một phút). Câu trả lời bằng nút lựa chọn có chip `--info` "Bạn chọn".

### Quy tắc xếp tin (không có giờ từng bước)

- Mỗi tin Sở mở một lượt; các tin dân sau nó, tới tin Sở kế tiếp, thuộc lượt đó. Tất cả các lượt nằm trong bước Làm rõ.
- Tin dân trước tin Sở đầu tiên, hoặc khi câu không có bước Làm rõ, nằm dưới bước Đã gửi với nhãn "Bạn viết thêm" và giờ của tin.
- Không đoán bước theo giờ: giờ luôn hiện kèm tin nên người đọc thấy đúng thứ tự.
- **Một lượt hỏi** là một nhóm tin Sở liền nhau, không có tin dân xen giữa (Sở gửi thêm tin trong cùng lúc chờ thì vẫn một lượt, khớp với cách đếm `wait_no` và thư "hỏi thêm"). "lượt k", "Lượt hỏi thứ k", "k lượt hỏi", "Sở hỏi thêm" đều đếm theo nhóm này, tính ở trang, không đổi server. (Quyết định của người viết.)

### Các trường hợp biên (quyết định của người viết)

- **Làm rõ là bước hiện tại, chưa có tin nào** (cán bộ chuyển sang Làm rõ trước khi hỏi): bước ghi "Chuyên viên đang xem câu hỏi và sẽ hỏi thêm bạn nếu cần." Không dùng câu "đã xoá": trao đổi chỉ bị xoá sau khi câu hỏi kết thúc (`purgeQuestionMessages` chỉ chọn câu đã đóng), nên "đã xoá" chỉ hiện khi câu đã xong mà bước Làm rõ không còn tin.
- **Làm rõ là bước hiện tại, tin cuối là của Sở và Sở không còn chờ** (hết hạn chờ, `holder === 'so-doc'`): bước ghi "Sở chưa nhận được trả lời của bạn trong thời hạn chờ. Bạn vẫn có thể viết thêm cho Sở." Biết được từ danh sách tin, không cần trả `wait_expired`.
- Trong hai trường hợp trên, và khi người dân mới chỉ viết thêm mà Sở chưa hỏi gì, câu người giữ `so-doc` ("đang đọc câu trả lời của bạn") sai sự thật. Trang đổi câu thành "Chuyên viên Sở đang xem câu hỏi" khi `holder === 'so-doc'`, trừ khi tin cuối là của người dân **và** có ít nhất một tin Sở đứng trước nó (thêm một khoá câu trong `trackView.js`, server giữ nguyên). Dòng của bước Làm rõ theo cùng quy tắc: "Chuyên viên đang đọc câu trả lời mới nhất của bạn…" chỉ khi người dân đã trả lời một tin Sở, còn không thì "Chuyên viên đang xem câu hỏi và sẽ hỏi thêm bạn nếu cần."
- **Câu hỏi bị đóng**: server đánh dấu mọi bước sau Làm rõ là `todo`, nên không biết câu đã qua bước soạn hay chưa (có thể đã soạn rồi quay lại Làm rõ). Các bước đó vẽ dấu tròn viền đứt, chữ `--ink-3`, **không** ghi "Không thực hiện" hay bất kỳ câu nào.

### Server: cờ lựa chọn

- Migration mới `app/sql/029_question_message_choice.sql`: `question_messages.choice text` (giá trị lựa chọn, NULL khi gõ tay), có COMMENT.
- `citizenMessage` ghi `choice: option.value` khi người dân bấm lựa chọn.
- `publicView`: tin dân có `choice` thì thêm `picked: true` (không trả giá trị). Trang nhân viên (`messageView`) không đổi trong việc này.

### Chữ lớn (`LargeTrack`)

Màn "Tiến độ" và màn "Trao đổi với Sở" gộp làm một màn "Tiến độ": dòng người giữ, dòng thời gian (chữ 20px, nhãn 17px, dấu tròn 36px, không cột vai trò, không bộ lọc), "Viết thêm cho Sở", hộp email. Khi Sở đang chờ, dưới tin Sở cuối là "Đang chờ bác." và nút phụ 64px "Trả lời câu hỏi của Sở" mở màn thẻ người giữ (Chữ lớn không có link "Trả lời ở khung trên cùng" vì thẻ ở màn khác); bước "Đã trả lời" đã xong ghi "Câu trả lời ở màn kế tiếp.". Màn thẻ người giữ thêm dải vai trò (gọi "Bác"). Các màn khác và thứ tự giữ nguyên.

### Lời trên trang

Mọi câu mới ở trên. Chữ lớn đổi "bạn" thành "bác" như hiện tại.

## Kiểm tra

- `node --test` cho phần ghép tin vào bước, khối hồ sơ (hạn, còn bao lâu, tạm dừng), dải vai trò và `publicView` (`picked`), `citizenMessage` (ghi `choice`).
- `test-sql.sh` cho migration. `e2e/theo-doi.spec.mjs`: sửa các truy vấn `region "Trao đổi với Sở"` và `listitem` của Tiến độ (tin nay là `li` lồng trong bước).
- Chụp màn hình 360 và 1280, và Chữ lớn, ở các trạng thái chính.

## Để người làm tự quyết

- Tên component (tách `TrackDossier`, gộp `TrackThread` vào `TrackSteps` hay tạo `TrackTimeline`), cách viết hàm ghép tin trong `lib/trackView.js`.
- Cách định dạng khoảng thời gian ("1 giờ 18 phút", "35 phút", "2 ngày").
