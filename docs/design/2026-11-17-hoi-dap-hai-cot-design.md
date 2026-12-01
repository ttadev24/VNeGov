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

# Trang Hỏi đáp: thanh phiên, hai cột phụ và các nút trợ lý

Ngày: 17/11/2026. Trạng thái: đã duyệt 17/11/2026. Chỉ sửa web (`app/web`) và `DESIGN.md`; không đổi máy chủ, CSDL hay API.

## 1. Vì sao

Ảnh chụp `/hoi-dap` lúc 13:37 ngày 17/11/2026 cho thấy:

1. Không có nút phiên nào. Muốn bắt đầu lại hay xoá cuộc hỏi trên máy dùng chung (cán bộ một cửa hỏi giùm, con cháu hỏi giùm Bác Tư) thì phải đóng tab.
2. Trên máy tính, chữ chạy hết 1180px, còn hai bên trống. Thông tin người dân cần cho bước sau (thủ tục, mã, chuyện gì xảy ra khi hỏi cán bộ) lại nằm rải rác hoặc ở trang khác.
3. Thẻ "Chưa có câu trả lời chắc chắn" lồng một khung xám trong thẻ trắng, đọc như hai thẻ chồng nhau.
4. "Hỏi cán bộ" hiện hai lần trên một màn hình: link của thẻ hỏi lại cũ ("Bà muốn dùng giấy tờ này để làm việc gì?") và nút chính trong thẻ chưa có căn cứ mới.
5. "Tự đọc" đứng lẻ dưới ô hỏi, còn ô hỏi không dính đáy.
6. Câu trả lời không có các nút quen thuộc của một trợ lý: sao chép, hỏi lại, dừng, sửa câu hỏi.

## 2. Mục tiêu, không làm, không được làm

Mục tiêu:

- Thêm thanh phiên với "Cuộc hỏi mới", "Kết thúc phiên" và "Tuỳ chọn".
- Từ khi phần nội dung đủ rộng, chia trang làm ba cột: trái là "Trong phiên này", giữa là cuộc hỏi (đọc tối đa 720px), phải là "việc tiếp theo".
- Câu trả lời mới nhất có hàng nút: Đọc to, Sao chép, Hỏi lại, Hữu ích, Chưa đúng. Câu hỏi mới nhất của người dân có "Sửa câu hỏi". Khi đang chờ trả lời, nút "Hỏi" đổi thành "Dừng".
- Ô hỏi dính đáy. Có nút "Về câu mới nhất" khi người dùng cuộn lên xa.
- Làm phẳng thẻ chưa có căn cứ. "Hỏi cán bộ" chỉ còn một chỗ trên mỗi lượt.

Không làm trong đợt này:

- Lưu "Hữu ích / Chưa đúng" lên máy chủ (người dùng chốt ngày 17/11/2026: chỉ giao diện, có hiệu ứng, không lưu backend).
- Lịch sử nhiều cuộc hỏi trên máy, chia sẻ link cuộc hỏi.
- Đổi trang `/phieu`, `/theo-doi` hay khu Sở.

Không được làm (làm thì hỏng dù chạy được):

- Viết lời khiến người dân tin rằng phản hồi đã được gửi hay ghi nhận ("Đã gửi", "Sở đã nhận", "Cảm ơn, chúng tôi đã ghi nhận"). Nút chỉ đổi trạng thái trên máy.
- "Cuộc hỏi mới" xoá giấy tờ đã xác nhận mà không hỏi. Xoá sạch chỉ qua "Kết thúc phiên", có hộp xác nhận.
- Ghi nội dung câu hỏi, ảnh hay giá trị đọc từ giấy vào `localStorage` hay biên nhận. Biên nhận chỉ có mã.
- Có hai nút chính trên một màn hình. Bất kỳ nút mới nào dùng màu nền `--accent`.
- Gợi ý thủ tục ở cột phải bằng đoán. Chỉ hiện thủ tục máy chủ đã trả (`serviceCode`).

## 3. Hiện trạng liên quan

- Trang: `app/web/app/(main)/hoi-dap/page.js`. Tiêu đề và `AsOfControl` nằm trong `.ask-head` (`:564`). Chat là `.ask-chat` `role="log"`. `Composer` có `officer`. "Tự đọc" là `<label className="read-mode">` dưới ô hỏi (`:599`).
- "Hỏi cán bộ" hiện ở: thẻ hỏi lại do AI viết (`page.js:507`, `choices.officer`), `NoBasisCard.js:44` (nút chính), `AnswerActions.js:45` (link), `ErrorCard.js:36`, ô hỏi (`Composer.js`). Trong ảnh chụp, link dưới thẻ "Bà muốn dùng giấy tờ này để làm việc gì?" là của thẻ hỏi lại; nó vẫn hiện sau khi người dân đã hỏi sang câu khác.
- Đọc giấy gọi `/papers/read` và `/papers/reply` (`page.js:306`, `:330`), cả hai chưa nhận `signal`. Chữ lớn đi nhánh `LargeAsk` (`components/large/LargeAsk.js`).
- CSS: `app/web/app/screens/ask.css` (`.composer`, `.ask-page`, `.ask-chat`, `.msg`, `.notice-card`). `.composer` còn ở `portal.css` và `large.css`.
- Thành phần: `components/ask/Composer.js`, `components/answer/{AnswerCard,AnswerActions,NoBasisCard,PaperReplyCard,ErrorCard,OfficerAsk}.js`.
- Gọi hỏi: `publicApi('/ask', …)` (`page.js:160`). `request` trong `lib/api.js:64-66` đã nhận `signal`, nhưng trang chưa truyền. Lỗi lưu vào `bot.error`, còn `ErrorCard` có nút thử lại.
- Phản hồi `/public/ask` có `kind` (`answer`, `no-basis`, `clarify`, `greeting`), `text`, `citations`, `blocks`, `serviceCode?`, `turn`. Không có id câu trả lời.
- Lượt giấy có `reply.serviceCode?`. Gợi ý theo giấy do máy chủ dựng (`server/paperReply.js`). Thủ tục `2.000815` (Chứng thực bản sao) có `docType: null`, nên không bao giờ được gợi ý từ một tấm bằng.
- Lưu trên máy:
  - `sessionStorage`: `chat` và `officer-marks` (`lib/intent.js:22-23`, đã có `clearChat()`), `vnegov.giay`, `vnegov.phieu` (mã phiếu theo thủ tục) và `vnegov.hoi` (`lib/paperSession.js:20-22`, đã có `clear()`).
  - `sessionStorage` còn có `vnegov.asOf`, ngày đang xem (`lib/asOf.js:23`, `lib/viewDay.js`).
  - `localStorage`: `vnegov.hoi-ma`, tối đa 5 mã câu hỏi gửi Sở `{code, at}` (`lib/recentCodes.js`), và `vnegov.readMode`.
  - Tiền lệ: `components/Shell.js:49` gọi `clearChat()` khi đổi người dùng.
- Thanh trên cùng 64px, vùng nội dung tối đa 1180px. Cửa sổ chỉ có hai mốc 640 và 1024; màn riêng được dùng container query (DESIGN.md mục 4).

## 4. Các cách đã cân nhắc

| Cách | Ưu | Nhược | Kết luận |
|------|----|-------|----------|
| A. Thanh phiên trên đầu cuộc hỏi | Ít đổi nhất, nút luôn thấy | Tốn khoảng 56px chiều cao trên điện thoại | **Chọn** |
| B. Cột phiên bên trái (điện thoại: tấm trượt) | Thấy phiên đang giữ gì | Nhiều việc, nút bị giấu trên điện thoại | Bỏ, lấy ý "mục lục phiên" vào A1 |
| C. Nút phiên trong ô hỏi | Không tốn chiều cao | Ô hỏi cao thêm, dễ bấm nhầm "Kết thúc" | Bỏ |
| A1. A + hai cột phụ (trái là phiên, phải là việc tiếp theo) | Hai bên có việc, nhìn cân | Nhiều khối hơn | **Chọn** (người dùng duyệt 17/11/2026) |
| A2. A + một cột ngữ cảnh bên phải | Một chủ đề, chat rộng hơn | Lặp nội dung thẻ trả lời | Bỏ |

Mockup đã duyệt (không nằm trong repo): `hoi-dap-mockup.html` (A, B, C, Kết thúc phiên, Chữ lớn, bảng nút) và `hoi-dap-mockup-a.html` (A1, A2), trong thư mục scratchpad của phiên ngày 17/11/2026.

## 5. Thiết kế

### 5.1 Bố cục

- `.ask-page` là một container (`container-type: inline-size`). Từ **1100px chiều rộng container** (cửa sổ khoảng 1150px trở lên, vùng 1180px đầy đủ): lưới `248px minmax(0,1fr) 296px`, khoảng cách 24px. Hẹp hơn: một cột như hiện nay, không có cột phụ. Ở 1180px, cột giữa còn khoảng 588px; cột đọc giữ tối đa 720px.
- Thanh phiên trải hết chiều ngang vùng nội dung, nằm trên ba cột, dính ngay dưới thanh trên cùng (`top: 64px`).
- Hai cột phụ dính (`position: sticky`) và cuộn riêng khi dài hơn màn hình. Ô hỏi dính đáy cột giữa. Trên điện thoại, ô hỏi nằm trên thanh dưới cùng và `env(safe-area-inset-bottom)`.
- Trang vẫn chỉ có một `h1` ("Hỏi về thủ tục", trong thanh phiên). Đoạn `.ask-lead` dời vào trạng thái trống (chưa có câu hỏi).

### 5.2 Thanh phiên (`.ask-session`)

- **Trái:** `h1` 20px/700 "Hỏi về thủ tục", dưới là dòng đếm 13px `--ink-3`, ví dụ "2 câu hỏi, 1 giấy tờ đã đọc". Đếm lượt `user` và giấy đã xác nhận trong `vnegov.giay`. Chưa có gì thì không vẽ dòng này.
- **Phải:** "Cuộc hỏi mới" (`.btn` phụ, icon `Plus`), "Kết thúc phiên" (nguy hiểm: viền `--accent`, chữ `--accent-ink`, icon `Power`), "Tuỳ chọn" (`.btn-ghost`, icon `SlidersHorizontal`, `aria-expanded`).
- **Lúc nào bấm được:**
  - "Cuộc hỏi mới": khi chat có ít nhất một lượt.
  - "Kết thúc phiên": khi tab còn giữ bất cứ thứ gì của người dân: lượt chat, giấy trong `vnegov.giay`, hoặc mã trong `vnegov.phieu`. Nhờ vậy, sau "Cuộc hỏi mới" vẫn xoá được giấy trên máy dùng chung.
  - "Tuỳ chọn": luôn bấm được, vì "Xem như ngày" phải chọn được trước câu hỏi đầu tiên.
- **Dưới 640px:** bỏ dòng đếm. Nhãn hiển thị là "Hỏi mới" và "Kết thúc", còn `aria-label` giữ tên đầy đủ (cùng cách thanh dưới cùng làm với "Theo dõi").
- **Menu "Tuỳ chọn":** một popover (`.ask-options`, `role="dialog"`, Esc đóng, trả focus về nút) gồm:
  - "Tự đọc câu trả lời": nhóm ba nút `aria-pressed` "Khi hỏi bằng giọng", "Luôn luôn", "Không", thay `<select>` cũ. Lưu `vnegov.readMode` như cũ. Chỉ có khi máy chủ đọc được (`speak`).
  - "Xem như ngày": `AsOfControl` dời từ `.ask-head` vào đây.

### 5.3 Cột trái: "Trong phiên này" (`.ask-side-left`, `aria-label="Trong phiên này"`)

Hai khối `--surface`, viền `--line`, bo `--r`:

1. **"Trong phiên này".**
   - "Giấy tờ đã đọc": mỗi giấy một dòng, gồm icon, tên loại giấy và chip "Đã xác nhận".
   - "Đã hỏi": mỗi lượt `user` một dòng, gồm số thứ tự mono và câu hỏi cắt một dòng. Lượt ảnh ghi "Ảnh: " cùng lời nhắn, hoặc tên tệp. Mỗi dòng là `<a href="#m-{id}">` cao ít nhất 44px. Dòng của câu đang ở giữa màn hình được tô `--surface-2` và có `aria-current="true"` (IntersectionObserver).
   - Khối rỗng không vẽ.
2. **"Mã của bạn".**
   - Mã phiếu chuẩn bị trong `vnegov.phieu` (mono 15px, kèm tên thủ tục), mỗi mã một link tới `/phieu`.
   - Mã câu hỏi đã gửi Sở **trong phiên này**: mục `vnegov.hoi-ma` có `at` ≥ lúc tab bắt đầu phiên. Lúc bắt đầu được lưu vào `sessionStorage` khi trang mở lần đầu trong tab. Mỗi mã link tới `/theo-doi?ma=`.
   - Chưa có mã thì hiện câu "Khi bạn lập phiếu chuẩn bị hoặc gửi câu hỏi cho Sở, mã sẽ hiện ở đây."

### 5.4 Cột phải: việc tiếp theo (`.ask-side-right`, `aria-label="Việc tiếp theo"`)

Ba khối, từ trên xuống:

1. **Thủ tục đang nói tới.**
   - Lấy `serviceCode` của lượt trả lời mới nhất có mã (`result.serviceCode` hoặc `reply.serviceCode` của lượt giấy).
   - Hiện tên thủ tục, mã mono và đúng bộ số liệu của Facts line (Lệ phí, Thời hạn, "Hồ sơ N giấy bắt buộc"; `blocks.js:99-108`), cùng cách viết.
   - Nút phụ "Xem thủ tục" mở `/thu-tuc?ma={code}` (trang thủ tục hiện có).
   - Lấy dữ liệu từ chính câu trả lời nếu có đủ; nếu không, từ `publicApi('/services')` mà trang `/thu-tuc` đang dùng.
   - Không có `serviceCode` thì khối không vẽ. Không bao giờ gợi ý theo đoán.
2. **"Hỏi cán bộ thì sao?"** Danh sách mốc tĩnh, không có nút (nút "Hỏi cán bộ" ở thẻ trả lời và ô hỏi):
   - "Bạn gửi câu hỏi, nhận mã ngay"
   - "Chuyên viên Sở soạn trả lời; nếu cần, Sở hỏi lại bạn"
   - "Lãnh đạo Sở duyệt"
   - "Bạn xem trả lời bằng mã ở Theo dõi câu hỏi"
   - Dưới cùng một dòng "Ảnh giấy tờ không gửi cho Sở."
3. **"Câu hỏi gần đây trên máy này".** Các mã trong `vnegov.hoi-ma` chưa hiện ở cột trái, mỗi mã có ngày gửi và link `/theo-doi?ma=`. Rỗng thì ghi "Chưa có. Câu hỏi bạn gửi Sở sẽ hiện ở đây."

### 5.5 Nút trên các lượt

- **Hàng nút của câu trả lời** (`.answer-tools`) chỉ có ở **lượt trả lời mới nhất** (`answer`, `no-basis`, lượt giấy có `reply`). Nút nhẹ 14px, cao 44px, icon 16px kèm chữ. Thứ tự:
  - **"Đọc to"** (đã có, khi `speak`).
  - **"Sao chép"**:
    - chép chữ câu trả lời và các dòng căn cứ dạng "Căn cứ 1: Luật Hộ tịch 2014, Điều 18" vào clipboard;
    - nhãn đổi thành "Đã chép" trong 2 giây, kèm `role="status"`;
    - clipboard lỗi thì đổi thành "Chưa chép được".
  - **"Hỏi lại"**: chỉ ở lượt trả lời từ `/ask` (`answer`, `no-basis`) của một câu người dân đã gõ hoặc nói. Gửi lại đúng câu đó, với cùng lịch sử. Lượt trả lời cũ được thay bằng lượt mới. Lượt giấy không có nút này: đã có `retryReply` khi lời đáp giấy lỗi, còn ảnh mất sau khi tải lại trang.
  - Một vạch ngăn, rồi **"Hữu ích"** và **"Chưa đúng"**, chỉ giao diện:
    - Hai nút `aria-pressed`, chọn một trong hai, bấm lại thì bỏ chọn. Nút đã chọn có nền `--surface-2`, chữ `--ink` và icon tô đậm.
    - Bấm "Chưa đúng" hiện thêm một dòng 14px dưới hàng nút: "Nếu câu trả lời chưa đúng, hãy hỏi cán bộ để được trả lời chắc chắn." Dòng này chỉ kèm link "Hỏi cán bộ" (mở hộp thoại sẵn có) khi lượt đó chưa có "Hỏi cán bộ" nào. Thẻ chưa có căn cứ và câu trả lời có `AnswerActions` đã có sẵn, nên ở đó dòng này không có link.
    - Lựa chọn lưu trong tin nhắn (`feedback: 'good' | 'bad'`), đi cùng `chat` trong `sessionStorage`, nên tải lại trang vẫn còn.
    - Không gọi mạng. Không có chữ "gửi", "ghi nhận".
  - Lượt cũ hơn chỉ giữ nút sẵn có ("Lập phiếu chuẩn bị" phụ, "Đọc to").
- **"Sửa câu hỏi"** (nút nhẹ, icon `PencilSimple`), dưới câu hỏi mới nhất của người dân khi không bận:
  - Bấm thì đưa chữ câu đó vào ô hỏi, đặt focus và chọn hết chữ.
  - Gửi thì bỏ cặp lượt cũ (câu hỏi và câu trả lời của nó) rồi hỏi lại.
  - Chỉ có ở câu người dân gõ hoặc nói. Lượt ảnh, lượt chọn một nút trả lời (`choice`) và lượt bấm câu gợi ý không có nút này, vì sửa chúng sẽ làm mất ngữ cảnh hỏi lại (`replyTo`, `facts`).
- **"Hỏi cán bộ" chỉ ở lượt mới nhất.**
  - Lượt cũ hơn ẩn mọi "Hỏi cán bộ" của nó: link ở thẻ hỏi lại do AI viết (`page.js:507`), nút chính ở `NoBasisCard`, link ở `AnswerActions`, thẻ lỗi. Ô hỏi vẫn giữ nút của nó.
  - Cách này gỡ đúng chỗ trùng trong ảnh chụp, và giữ "một nút chính trên màn" khi có hai thẻ chưa có căn cứ.
  - Dùng cùng mốc "lượt mới nhất" mà trang đang dùng cho nút chính "Lập phiếu chuẩn bị" (`latestAnswerId`).

### 5.6 Ô hỏi

- **Đang chờ trả lời một câu hỏi chữ hoặc giọng** (lời gọi `/ask`): nút "Hỏi" đổi thành **"Dừng"** (`.btn` nguy hiểm, icon `Stop`). Đang đọc giấy (`/papers/read`, `/papers/reply`) thì không có "Dừng": nút "Hỏi" vô hiệu như hiện nay, vì mỗi thẻ giấy đã có tiến trình riêng. Bấm "Dừng" thì:
  - huỷ `AbortController` truyền vào `publicApi('/ask', { signal })`;
  - bỏ khung chờ;
  - thêm một lượt nhỏ `--ink-3` "Đã dừng. Bạn có thể hỏi lại." kèm nút "Hỏi lại".
  - Lỗi do huỷ không hiện `ErrorCard`.
- **Nút "Về câu mới nhất"** (`.btn` bo `--pill`, icon `ArrowDown`) nổi giữa đáy vùng chat:
  - Hiện khi lượt cuối ra khỏi màn hình hơn 1 màn. Bấm thì cuộn mượt xuống; tắt mượt khi `prefers-reduced-motion`.
  - Có câu trả lời mới trong lúc đang cuộn lên thì nhãn thành "Có câu trả lời mới", đồng thời vùng `role="status"` duy nhất của trang thông báo.

### 5.7 "Cuộc hỏi mới" và "Kết thúc phiên"

- **"Cuộc hỏi mới":**
  - Không hỏi xác nhận. Xoá `chat` và `officer-marks` (`clearChat()` và xoá đánh dấu), huỷ lời gọi đang chạy, xoá ô hỏi và tệp đính kèm.
  - **Giữ** `vnegov.giay`, `vnegov.phieu`, `vnegov.hoi`, vì cùng một người hỏi sang chuyện khác vẫn cần giấy đó cho phiếu.
  - Focus về ô hỏi. Trạng thái trống hiện lại câu ví dụ.
- **"Kết thúc phiên":** mở `<dialog>` `showModal()` "Kết thúc phiên hỏi?", cùng khung với hộp "Gửi câu hỏi cho cán bộ Sở".
  - Thân hộp liệt kê đúng những gì sẽ xoá, có đếm: "N câu hỏi và câu trả lời", "Ảnh và thông tin đọc từ M giấy tờ". Dòng nào bằng 0 thì bỏ.
  - N là số lượt `user` trong chat. M là số giấy khác nhau tab này đã đọc: mọi thẻ giấy trong chat (đã xác nhận hay chưa, vì giá trị của chúng cũng nằm trong `chat`), cộng giấy trong `vnegov.giay` không còn thẻ trong chat.
  - Một ô `--ok-soft`: "Mã phiếu chuẩn bị và mã câu hỏi đã gửi Sở vẫn dùng được. Trang sẽ hiện lại các mã này sau khi xoá." Chỉ có khi có mã.
  - Nút: "Thôi" (nhẹ) và "Kết thúc và xoá" (nguy hiểm, icon `Trash`). Không có nút chính.
  - Đồng ý thì xoá `chat`, `officer-marks` và `paperSession.clear()` (`vnegov.giay`, `vnegov.phieu`, `vnegov.hoi`), huỷ lời gọi đang chạy, rồi thay vùng chat bằng **biên nhận** (5.8).
  - Cũng xoá `vnegov.asOf` (ngày đang xem, để người sau không xem nhầm ngày cũ) và mốc bắt đầu phiên (để cột trái của người sau không hiện mã của người trước). Mốc mới được đặt khi bấm "Cuộc hỏi mới" trên biên nhận.
  - Giữ `vnegov.hoi-ma` (danh sách mã của máy, đã có nút "Xoá khỏi máy này" ở `/theo-doi`) và `vnegov.readMode` (tuỳ chọn của máy).

### 5.8 Biên nhận phiên (`.session-receipt`)

- Một thẻ `--surface` thay cho chat. Hai cột phụ ẩn.
- Từ trên xuống:
  - Giờ và ngày (13px `--ink-3`).
  - "Đã kết thúc phiên hỏi" (20px/700).
  - Khối "Đã xoá khỏi máy này" với các dòng đếm ở 5.7.
  - Khối "Vẫn dùng được": mỗi mã một dòng, gồm mã mono 17px, nhãn ("Phiếu chuẩn bị" hoặc "Câu hỏi gửi Sở") và nút phụ "Mở" (`/phieu`) hoặc "Theo dõi" (`/theo-doi?ma=`). Mã phiếu được đọc **trước** khi xoá và chỉ giữ trong bộ nhớ trang.
  - "Lưu biên nhận" (phụ, icon `DownloadSimple`): tải tệp `bien-nhan-phien.txt` chỉ có ngày giờ và các mã.
  - "Cuộc hỏi mới" là **nút chính duy nhất** của màn này.
  - Dòng cuối 12px: "Biên nhận chỉ có mã, không có ảnh hay số giấy tờ."
- Rời trang hay tải lại thì biên nhận mất. Đó là ý định: không lưu.

### 5.9 Thẻ chưa có căn cứ (`.notice-card`)

- Bỏ khung `--surface-2` lồng trong. Ghi chú tham khảo được tách khỏi câu chính bằng một đường `--line` (padding-top 12px).
- Vẫn có chip `--warn` "Tham khảo, chưa có căn cứ pháp lý. Hãy hỏi cán bộ để chắc chắn." nằm trên ghi chú, sau đó là gợi ý, rồi "Hỏi cán bộ" là nút chính.
- Icon `Question` đã có ở tiêu đề (`NoBasisCard.js:37`), chỉ đổi màu thành `--warn`.

### 5.10 Điện thoại (dưới 640px) và máy tính bảng

- Một cột. Thanh phiên một dòng gồm "Hỏi mới", "Kết thúc" và "Tuỳ chọn", dính dưới thanh trên cùng.
- Hàng nút câu trả lời xuống dòng khi chật.
- Không có cột phụ. "Trong phiên này" và các mã không có trên điện thoại trong đợt này, vì DESIGN.md: "Desktop only adds space, not functions". Mã phiếu đã có ở `/phieu`, mã câu hỏi có ở `/theo-doi`.

### 5.11 Chữ lớn (`LargeAsk`)

- Màn câu trả lời và màn chưa có căn cứ thêm hai nút 64px dưới nội dung, ngoài các nút sẵn có:
  - "Cuộc hỏi mới" (phụ), cùng tên với máy tính. Không dùng "Hỏi câu khác", vì màn chào của Chữ lớn đã dùng tên đó cho việc khác: chỉ mở màn hỏi, không xoá gì (`LargeAsk.js:171`);
  - "Xong, xoá khỏi máy" (nguy hiểm), chính là "Kết thúc phiên".
- "Xong, xoá khỏi máy" mở cùng hộp xác nhận ở dạng toàn màn hình, như hộp hỏi cán bộ trong Chữ lớn. Sau đó hiện biên nhận ở cỡ chữ lớn, mỗi màn một việc.
- Không có Hữu ích, Chưa đúng, Sao chép hay Sửa câu hỏi trong Chữ lớn, để giữ "mỗi màn hình một việc".

## 6. DESIGN.md cần sửa trước code

- Mục 5:
  - Thêm **Session bar** (`.ask-session`), **Options popover** (`.ask-options`), **Session panel** (`.ask-side-left`), **Next-step panel** (`.ask-side-right`), **Answer tools** (`.answer-tools`, ghi rõ Hữu ích/Chưa đúng chỉ đổi trạng thái trên máy, không gửi), **Stop**, **Jump to latest**, **End-session dialog** và **Session receipt**.
  - Sửa **No-basis card**: đường kẻ thay khung `--surface-2`.
  - Sửa **Ask input**: nút "Hỏi" đổi thành "Dừng" khi bận, và "Tự đọc" chuyển vào "Tuỳ chọn".
- Mục 4: thêm mốc container 1100px cho ba cột của Hỏi đáp.
- Mục C, Hành trình 1 và 2: thêm "Kết thúc phiên" cho máy dùng chung, ở bước "Hỏi cán bộ" hoặc "Lấy phiếu".
- Mục 7 (Chữ lớn): thêm hai nút "Cuộc hỏi mới" và "Xong, xoá khỏi máy".

## 7. Kiểm thử

- **Unit** (`node --test`, `web/lib/*.test.js`):
  - Hàm tách dữ liệu cho cột trái: đếm câu, giấy, mã trong phiên từ `vnegov.hoi-ma` theo mốc bắt đầu phiên.
  - Hàm dựng chữ để sao chép (có căn cứ).
  - Hàm xoá của "Cuộc hỏi mới" và "Kết thúc phiên": khoá nào bị xoá, khoá nào giữ.
  - Dựng nội dung `bien-nhan-phien.txt`: chỉ mã.
  - Giữ `feedback` khi lưu và đọc `chat` (`validMessage`).
- **E2E** (`e2e/hoi-dap.spec.mjs`, máy tính 1280 và điện thoại 360):
  - Hỏi rồi bấm "Cuộc hỏi mới": chat trống, giấy vẫn còn trong cột trái.
  - "Kết thúc phiên", rồi "Kết thúc và xoá": biên nhận hiện, `sessionStorage` không còn `chat` và `vnegov.giay`.
  - "Dừng" khi đang chờ: không có thẻ lỗi.
  - "Sao chép" đổi nhãn.
  - "Hữu ích" có `aria-pressed="true"` và không có request mạng mới.
  - Ở 1280 thấy ba cột, ở 1024 thấy một cột.
  - `e2e/chu-lon.spec.mjs`: hai nút mới 64px.
- Chạy theo bảng của `CONTRIBUTING.md`: `npm test`, `npm run lint`, `uvx reuse lint`, `e2e.sh`.
- Duyệt DESIGN.md mục 8 (danh sách kiểm): 44px, focus, một nút chính, tương phản.

## 8. Phần để người làm tự quyết

- Tên tệp thành phần mới (gợi ý: `components/ask/SessionBar.js`, `SessionPanel.js`, `NextStepPanel.js`, `EndSessionDialog.js`, `SessionReceipt.js`, `components/answer/AnswerTools.js`) và vị trí logic thuần trong `lib/` (gợi ý `lib/askSession.js`).
- Cách lấy số liệu thủ tục cho cột phải: từ câu trả lời nếu có đủ, nếu không thì API thủ tục công khai đang có. Không thêm endpoint.
- Icon cụ thể trong `@phosphor-icons/react`, miễn là có sẵn trong gói.
