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
# Chế độ người cao tuổi và Gọi cán bộ (M08 lát 6 và 7)

Thiết kế mẹ: [2026-11-08-nguoi-dan-giong-noi-design.md](2026-11-08-nguoi-dan-giong-noi-design.md) mục 8 và 9. Tài liệu này chốt chi tiết và **thay** hai mục đó ở những chỗ khác nhau, kể cả thứ tự lát ở mục 12 của thiết kế mẹ (xem mục 9 dưới đây). Thuật ngữ: [CONTEXT.md](../../CONTEXT.md).

## 1. Vì sao

Người cao tuổi là nhóm cần dịch vụ công nhất và dùng giao diện web kém nhất: chữ nhỏ, nhiều lựa chọn trên một màn hình, đăng nhập khó. Chế độ người cao tuổi làm cho ba việc của người dân (hỏi, nộp hồ sơ, xem hồ sơ) đi được từng bước, bằng giọng nói, chữ lớn. Khi vẫn kẹt, người dân phải có đường gọi người thật, nếu không giao diện đơn giản chỉ đưa họ đến ngõ cụt đẹp hơn. Hai việc đi cùng nhau: lát **Gọi cán bộ** làm trước, vì chế độ người cao tuổi không được có một nút "Gọi cán bộ" không làm gì.

**Thành công là:**
- Một người cao tuổi mở điện thoại từ mã QR, nói một câu hỏi, nghe câu trả lời đọc to, rồi nộp được một hồ sơ mà không phải đọc một dòng chữ nhỏ nào.
- Ở bất kỳ màn hình nào của người dân, bấm một nút là có cán bộ Một cửa của phường nhìn thấy yêu cầu, và người dân biết cán bộ đã nhận hay chưa.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**
- Lát `feat/goi-can-bo`: bảng và API yêu cầu hỗ trợ, nút ở mọi màn hình người dân, hàng đợi ở `/can-bo`, màn theo dõi trạng thái.
- Lát `feat/nguoi-cao-tuoi`: chế độ, luồng từng bước cho Hỏi đáp, Tạo hồ sơ, Hồ sơ của tôi; tự đọc "Luôn luôn" mặc định; nhãn ô và ý kiến cán bộ đọc được to.

**Không làm**
- Mẫu Path (bước đánh số, hạn bằng lời) của mục 10 thiết kế mẹ: lát `feat/tien-do-ho-so`. Lát này chỉ chừa một chỗ trong màn chi tiết hồ sơ.
- Giao diện đăng nhập Keycloak chữ lớn: chưa làm, ghi vào README là giới hạn đã biết.
- Không thay hàng đợi "câu hỏi chuyển đến" (`api.referred_questions`); đây là loại khác.
- Không đưa nút "Dùng thử với tư cách khách" vào luồng người cao tuổi.
- Không đổi logic form, kiểm tra hợp lệ, `POST /requests`, `POST /tasks/:id`.

**Phản mục tiêu** (chạy được mà vẫn là thất bại)
- Nút Gọi cán bộ bấm được nhưng yêu cầu nằm ở một hàng đợi không ai xem, hoặc cán bộ phường khác thấy đoạn hội thoại và số điện thoại của yêu cầu đã gắn phường. (Yêu cầu **không** gắn phường hiện cho mọi Một cửa của instance: đã chốt, vì không biết gửi cho ai; người dân được hỏi phường trước để giảm trường hợp này.)
- Người dân không biết đoạn trò chuyện của mình sẽ được gửi đi.
- Mã theo dõi đoán được, nên ai cũng đọc được yêu cầu của người khác.
- Số điện thoại nằm lại trong cơ sở dữ liệu sau khi việc đã xong.
- Chế độ người cao tuổi nhốt người dùng: không có đường về giao diện thường.
- Mở trang chế độ này thấy giao diện thường nháy một nhịp rồi mới đổi.
- Thêm một đường đọc chữ tùy ý để đọc to nhãn ô (mục 6).
- Chế độ này làm hồ sơ gửi đi khác với luồng thường.

## 3. Thuật ngữ mới (thêm vào `CONTEXT.md`)

- **Yêu cầu hỗ trợ**: yêu cầu người dân gửi để cán bộ Một cửa hỗ trợ trực tiếp; kèm đoạn hội thoại, phường, số gọi lại (tùy chọn). Không phải **Câu hỏi chuyển đến** (câu trợ lý chưa có căn cứ, do hệ thống tự chuyển, không có người gửi).
- **Mã theo dõi**: chuỗi ngẫu nhiên không đoán được do server cấp khi gửi **Yêu cầu hỗ trợ**; người chưa đăng nhập dùng nó để xem trạng thái.
- **Chế độ người cao tuổi**: cách hiển thị riêng cho ba luồng của người dân, bật theo từng máy.

## 4. Gọi cán bộ (lát `feat/goi-can-bo`)

### 4.1 Dữ liệu

Migration mới `app/sql/008_support.sql` (số `008` đã dành từ đầu). Bảng `api.support_requests`:

| Cột | Ghi chú |
|---|---|
| `id` bigserial | khóa |
| `track_code` text, duy nhất | mã theo dõi, mục 4.2 |
| `owner` text, có thể rỗng | `username` của người đã đăng nhập; rỗng khi gửi ẩn danh |
| `ward_code` text, có thể rỗng | rỗng khi người dân bỏ qua câu hỏi phường |
| `conversation` text | đoạn hội thoại, tối đa 2.000 ký tự, giữ phần cuối |
| `phone` text, có thể rỗng | số gọi lại |
| `request_id` bigint, có thể rỗng | `api.requests.id` của hồ sơ liên quan, khi gửi từ màn chi tiết hồ sơ của chế độ người cao tuổi. Không có khóa ngoại: BFF kiểm hồ sơ thuộc người gửi bằng cách đọc `api.requests` bằng **token của người đó** (RLS theo `preferred_username`), không có hoặc không thuộc thì 400 |
| `status` | `moi` / `da-nhan` / `xong` |
| `created_at`, `accepted_at`, `accepted_by`, `done_at` | dấu thời gian và người nhận |

- Chỉ `app_service` (BFF) đọc và ghi bảng; `app_user` bị thu hồi quyền, như `api.referred_questions`. Quyền truy cập đi qua BFF, nên "cùng phường" và "đúng người" kiểm ở BFF.
- *(người viết)* **Số điện thoại** bị xóa (đặt rỗng) khi `status` thành `xong` hoặc sau 24 giờ kể từ `created_at`, cái nào tới trước. Cả dòng bị xóa 30 ngày sau `done_at`. Việc dọn do một bộ đếm giờ trong BFF làm, mẫu `startPackageTicker`, 5 phút một lần, chạy lặp an toàn.
- *(người viết)* Yêu cầu của **Khách** (`owner` bắt đầu `khach-`) bị dọn cùng khách: worker dọn khách xóa luôn các dòng này, vì chúng chứa đoạn hội thoại. Không cần cột cờ riêng; nhận biết khách theo `owner`, như lát 4.
- *(người viết)* Khách đã gửi một yêu cầu hỗ trợ **không** bị coi là rảnh: `filedNothing` (`app/server/guests.js`, hiện chỉ đếm hồ sơ) đếm cả yêu cầu hỗ trợ, để cán bộ không mất yêu cầu khi khách bị dọn sớm sau một giờ.
- Test SQL: `app_user` không đọc được bảng; `status` ngoài ba giá trị bị từ chối.

### 4.2 API (BFF)

| Route | Ai | Việc |
|---|---|---|
| `POST /public/support` | mọi người; nhận token đăng nhập **tùy chọn** | Tạo yêu cầu. Có token hợp lệ thì `owner` = người đó; token sai hoặc hết hạn bị coi như ẩn danh, không báo lỗi. *(người viết)* `verifyUser` chỉ chạy với đường dẫn `/api/` và ném 401 khi thiếu token, nên route này gọi lại cùng hàm đó trong một `try/catch` để có cùng cách kiểm (kể cả token của khách). Trả `{ trackCode }`. |
| `GET /public/support/:trackCode` | ai có mã | Trả `{ status, wardName, createdAt, acceptedAt, doneAt }`, **không bao giờ** trả hội thoại hay số điện thoại. |
| `GET /api/support-requests` | `mot-cua` | Yêu cầu của phường người xem (`user.wardCode`) cùng các yêu cầu không có phường (cán bộ `mot-cua` không có `wardCode` chỉ thấy loại sau); phường khác trả 404 khi `accept`/`done`; mới nhất trước, `moi` và `da-nhan` trước `xong`. |
| `POST /api/support-requests/:id/accept` | `mot-cua` cùng phường | `moi` → `da-nhan`, ghi người nhận. Chỉ một người nhận được: cập nhật có điều kiện `status = moi`, người thua nhận 409 "Đã có người nhận". |
| `POST /api/support-requests/:id/done` | `mot-cua` cùng phường | `da-nhan` → `xong`, xóa số điện thoại. |

- **Mã theo dõi:** 16 ký tự ngẫu nhiên từ bộ nhớ mật mã (96 bit), chữ thường và số. Đoán không được; tra cứu cũng có giới hạn tốc độ.
- **Giới hạn gửi:** `@fastify/rate-limit` theo IP trên `POST /public/support`, biến `SUPPORT_PER_IP_HOUR`, mặc định 60 (cả hội trường chung một IP Wi-Fi, như khách). Cấu hình trong `.env`, có mặc định, README ghi.
- **Kiểm đầu vào:** `wardCode` đúng 5 chữ số và có trong bảng phường của instance; `phone` khớp số điện thoại Việt Nam (10 chữ số, 0 đầu) sau khi bỏ khoảng trắng và dấu chấm; `conversation` là chuỗi, cắt còn 2.000 ký tự cuối.
- Hàng đợi `/api/referred-questions` giữ nguyên.

### 4.3 Giao diện người dân

- **Nút "Gọi cán bộ hỗ trợ"** cố định ở đáy màn hình, trên các trang người dân (`/`, `/thu-tuc`, `/ho-so`; *(người viết)* người làm kiểm thêm các trang người dân khác). Không hiện ở `/can-bo`, `/thiet-ke`, `/kho`, `/do-thi`. Chế độ thường: nút phụ (secondary) có biểu tượng điện thoại, để không tranh vị trí nút đỏ của trang (`DESIGN.md`: mỗi vùng một nút đỏ). Chế độ người cao tuổi: thanh ngang, cao 56px, nổi bật (mục 5.5).
- **Bấm nút** mở hộp thoại (nhốt tiêu điểm, trả tiêu điểm khi đóng, theo `DESIGN.md` mục 9):
  1. Một dòng: "Cán bộ sẽ xem đoạn trò chuyện gần đây của bạn."
  2. Ô số điện thoại, không bắt buộc, `inputMode="tel"`, chú thích "Để cán bộ gọi lại cho bạn".
  3. Phường/xã: điền sẵn từ phường người dân đã chọn (Hỏi đáp hoặc ý định hồ sơ); nếu chưa có thì danh sách phường, có lựa chọn bỏ qua.
  4. Nút "Gửi".
- **Sau khi gửi:** màn trạng thái ba mốc "Đã gửi", "Cán bộ đã nhận", "Đã xong" (chữ và biểu tượng, không chỉ màu), tự hỏi lại mỗi 30 giây khi đang mở, và hiện mã theo dõi. Mã lưu trong `localStorage` (khóa `vnegov.support`, bọc try/catch như `character.js`): còn yêu cầu chưa `xong` thì nút ở đáy đổi thành "Xem yêu cầu hỗ trợ của bạn" và mở lại màn này. Yêu cầu `xong` thì xóa mã khỏi máy khi người dân đóng màn.
- *(người viết)* Đoạn hội thoại và phường lấy từ một mô-đun nhỏ trong `app/web/lib` mà từng trang đặt vào khi có nội dung (Hỏi đáp: lời người dân đã hỏi; chi tiết hồ sơ: mã hồ sơ). Người làm đặt tên và cách nối.
- Trạng thái "đang gửi", lỗi (503/429 có lời nói rõ) và trống đều có, theo checklist `DESIGN.md`.

### 4.4 Giao diện cán bộ Một cửa

`/can-bo` thêm mục **"Yêu cầu hỗ trợ"**. Mỗi thẻ: giờ gửi, trạng thái (chữ và biểu tượng), phường, đoạn hội thoại, số điện thoại dạng liên kết `tel:` (chạm để gọi), hai nút "Đã nhận" rồi "Xong". Yêu cầu của **Khách** mang chip "DỮ LIỆU THỬ" như việc của khách hiện có. Mục "Câu hỏi chuyển đến" hiện có giữ nguyên.

## 5. Chế độ người cao tuổi (lát `feat/nguoi-cao-tuoi`)

### 5.1 Bật, tắt, phạm vi

- **Bật:** nút **"Chữ lớn, dễ dùng"** ở đầu mọi trang người dân, hoặc tham số `?cao-tuoi=1` trên địa chỉ (dùng cho mã QR riêng). Cả hai ghi `localStorage['vnegov.elderly'] = '1'`, nên lần mở sau trên máy vẫn là chế độ này. **Hợp đồng đã chốt với nhân vật 3D:** `loadCharacterPrefs()` (`app/web/lib/character.js`) đọc đúng khóa này và ẩn nhân vật khi cờ bật.
- **Tắt:** nút **"Về giao diện thường"** luôn hiện trên mọi màn hình của chế độ; xóa khóa. *(người viết)* `?cao-tuoi=0` cũng tắt, để mã QR dùng chung không nhốt ai. Tham số bị gỡ khỏi địa chỉ (`history.replaceState`) sau khi đọc, để chia sẻ địa chỉ không mang cờ ngoài ý muốn.
- **Phạm vi:** chỉ ba trang người dân `/`, `/thu-tuc`, `/ho-so`. Các trang cán bộ và nhà thiết kế (`/can-bo`, `/thiet-ke`, `/kho`, `/do-thi`) luôn hiển thị thường, kể cả trên máy đã bật cờ; nút "Chữ lớn" không hiện ở đó.
- **Không nháy:** web được xuất tĩnh (`output: 'export'`), nên HTML luôn dựng sẵn ở dạng thường. Một đoạn script nhỏ chạy ngay trong `<head>` của bố cục gốc, đọc `?cao-tuoi` và `localStorage` rồi đặt thuộc tính `data-elderly` lên `<html>` **trước lần vẽ đầu**; CSS ẩn phần thân thường của ba trang chỉ khi thuộc tính này có và giao diện người cao tuổi chưa mount. Người không bật cờ không thấy khung trống hay độ trễ nào.
- **Điều hướng:** thay thanh điều hướng thường bằng ba nút lớn (Hỏi đáp, Tạo hồ sơ, Hồ sơ của tôi) cộng nút Gọi cán bộ. Không có thanh bên.
- **Tự đọc** mặc định "Luôn luôn" khi chế độ bật và người dùng chưa từng chọn. `readMode(fallback = 'voice')` (`app/web/lib/autoRead.js`) trả `fallback` khi chưa có giá trị lưu (chữ ký tương thích với nơi gọi và test hiện có); chế độ này gọi `readMode('always')`. **Không ghi đè** lựa chọn đã lưu, kể cả "Không". Ô Tự đọc hiện có (`(main)/page.js`) vẫn đổi được và nhớ theo máy.

### 5.2 Khung từng bước (dùng chung ba luồng)

Mỗi màn hình một việc. Khung gồm: tiêu đề lớn, thân, hàng nút Quay lại / Tiếp (Quay lại ở trái, nút chính ở phải), nút Gọi cán bộ ở đáy. Tạo hồ sơ có dòng "Bước 2 trên 5". *(người viết)* Khi đổi bước, tiêu đề nhận tiêu điểm và được báo qua `aria-live`; các bước là trạng thái nội bộ của **cùng một route** (không có URL riêng), mỗi bước là một mục lịch sử của trình duyệt (`pushState` kèm `popstate`), nên nút Back của điện thoại lùi một bước thay vì rời trang. Chuyển bước chỉ mờ dần, tắt khi bật giảm chuyển động.

### 5.3 Hỏi đáp: năm màn hình

1. **Hỏi.** Micro to ở giữa (dùng lại `MicButton`, thêm kích cỡ lớn), ô gõ phím nhỏ phía dưới. Nói xong, chữ nghe được hiện ra để sửa. "Tiếp" gửi câu hỏi; "Quay lại" xóa câu đang nhập.
2. **Chọn phường**, chỉ khi `kind: 'choose-ward'`: mỗi phường một nút to.
3. **Đang tìm:** một dòng trạng thái lớn.
4. **Trả lời:** một đoạn chữ lớn, tự đọc theo mục 5.1, có nút "Đọc lại". Căn cứ nằm trong mục thu gọn "Căn cứ", mặc định đóng. Phía dưới: "Hỏi tiếp", "Tạo hồ sơ" (chỉ khi câu trả lời gắn một thủ tục) và "Gọi cán bộ hỗ trợ".
5. **Chưa có câu trả lời chắc chắn.** Giữ quy tắc hiện có: không nói điều chưa kiểm chứng. Màn nói rõ điều đó; nút chính là "Gọi cán bộ hỗ trợ".

Hội thoại nhiều lượt vẫn giữ trong bộ nhớ như hiện tại; màn hình chỉ cho thấy lượt gần nhất. Logic gọi `/public/ask` giữ nguyên.

### 5.4 Tạo hồ sơ và Hồ sơ của tôi

**Chưa đăng nhập** (cả hai luồng): màn đầu chỉ một việc: nút to "Đăng nhập để nộp hồ sơ" (hoặc "…để xem hồ sơ"), nút Gọi cán bộ ngay dưới. Không có nút khách.

**Tạo hồ sơ** (sáu bước):
1. Chọn thủ tục: mỗi thủ tục một nút to có tên, lệ phí, thời hạn. Bỏ qua khi đến từ câu trả lời Hỏi đáp.
2. Kể việc cần làm bằng micro to, có ô gõ phụ; "Tiếp" cho trợ lý điền sẵn (`POST /requests/draft`), "Bỏ qua" cho người tự điền. Trợ lý hỏng không chặn: người dân vẫn tự điền, như luồng thường.
3. Chọn phường/xã bằng nút to. Bỏ qua khi đã có từ Hỏi đáp.
4. **Mỗi ô của form một màn hình.** Tên ô là câu hỏi lớn, có nút đọc to. Ô trợ lý đã điền hiện giá trị kèm "Trợ lý điền sẵn, bạn xem đúng chưa?". Ô bắt buộc trống thì "Tiếp" bị khóa; ô không bắt buộc có "Bỏ qua". Ô tệp dùng nút to "Chụp hoặc chọn ảnh giấy tờ" (`<input type="file" capture>`, cùng `accept` như `Fields.js`). Kiểu ô (chữ, số, ngày, danh sách, tệp) lấy từ `selected.form` như luồng thường.
5. Xem lại và gửi: danh sách chữ lớn "Tên ô: giá trị", mỗi dòng nút "Sửa" quay về đúng bước; cuối cùng "Gửi hồ sơ" (`POST /requests` giữ nguyên).
6. Đã gửi: lời xác nhận và nút "Xem hồ sơ của tôi".

**Hồ sơ của tôi:**
1. Danh sách thẻ lớn: tên thủ tục, trạng thái bằng chữ và biểu tượng, ngày nộp. "Cần bổ sung" lên đầu, viền nổi.
2. Chi tiết một hồ sơ (*màn mới, chỉ có ở chế độ này*: trang `/ho-so` thường hiện nay là một danh sách duy nhất và giữ nguyên, nên nút Gọi cán bộ ở đó không kèm mã hồ sơ). Dữ liệu lấy từ `GET /requests` (`status`, `comment`, `title`, `created_at`) và `<Documents>` hiện có; trạng thái viết thành một câu ("Cán bộ đang xử lý hồ sơ của bạn"); ý kiến cán bộ chữ lớn kèm nút đọc to; "Gọi cán bộ hỗ trợ" gửi kèm mã hồ sơ; hồ sơ cần bổ sung có nút chính "Bổ sung hồ sơ". **Chừa đúng một chỗ** (một vùng có nhãn, rỗng ở lát này) cho mẫu Path của `feat/tien-do-ho-so`.
3. Bổ sung: dùng lại khung "mỗi ô một màn hình" và màn xem lại của Tạo hồ sơ (`POST /tasks/:id` giữ nguyên).
4. Giấy tờ đã cấp: một mục riêng ở màn đầu; mỗi giấy một thẻ lớn có nút "Tải về" (PDF).

### 5.5 Giao diện theo `DESIGN.md`

`DESIGN.md` được sửa **trước** (quy tắc dự án): thêm mục con "Chế độ người cao tuổi" nêu cụ thể kích cỡ chữ (thân 20px, tiêu đề bước, nút), nút 56px, vùng chạm tối thiểu 44px, khoảng cách giữa nút, khung bước, thanh Gọi cán bộ, thẻ hồ sơ, mẫu nút đọc to. Chỉ dùng các biến và cặp tương phản đã duyệt ở mục 9; không có cặp mới. Trạng thái luôn có chữ và biểu tượng; không điểm thưởng, không biểu tượng cảm xúc. `globals.css` còn dùng bộ biến cũ (`--brand`, `--surface`…); lớp `.card` chung không tồn tại, nên các thẻ mới định dạng theo mẫu `.guest-box`, `.character-card`. Theo yêu cầu của người dùng, hướng thẩm mỹ lấy từ hai skill `taste-skill` và `ui-ux-pro-max:design-system`, đọc theo hướng công quyền, đặt niềm tin lên trước, dễ tiếp cận; hai skill này **không** được làm trái `DESIGN.md`.

## 6. Đọc to nhãn ô và ý kiến cán bộ (người viết, cần người dùng duyệt)

Server cố ý không có đường đọc chữ tùy ý (`/public/speech/:token` chỉ nhận token do server ký; lát đọc to). Nhãn ô của form và ý kiến cán bộ là chữ **server đã biết**, nên cách giữ nguyên quy tắc:

- Server gắn `speech` (cùng dạng `speechFor(text, signer)` mà `/public/ask` đang trả) vào: nhãn của từng ô trong form của thủ tục và của việc bổ sung (`/services`, `GET /tasks/:id`), và ý kiến cán bộ (`comment` của `GET /requests`, `lastComment` của `GET /tasks/:id`). Chỉ khi dịch vụ giọng nói sẵn sàng (cùng điều kiện `/public/voice` `speak`); vắng thì không gắn, nút đọc ẩn.
- **Không** thêm route nhận chữ. Trình duyệt chỉ phát token nhận được.
- Chữ giao diện cố định (câu mời ở mỗi bước, tên nút) **không đọc to** ở lát này: người dùng đọc trên màn hình. Chỉ nhãn ô, ý kiến cán bộ và câu trả lời Hỏi đáp đọc được.
- Ý kiến cán bộ do người viết tự do: chỉ đọc khi qua cùng bước làm sạch văn bản đọc (`spokenText`) và kiểm ASR nghe lại như câu trả lời; sai thì không đọc.

## 7. Nâng cấp máy đang chạy

README ghi `app/sql/*.sql` chạy **mỗi lần** `up` (an toàn khi chạy lại), và `deploy-prod.sh` gọi `up`, nên máy đang chạy tự nhận `008`; không cần script nâng cấp riêng. `008` sắp trước `009` theo tên tệp; `008` không phụ thuộc `009` và ngược lại. Migration phải chạy lặp được (`IF NOT EXISTS`, `DROP POLICY IF EXISTS`…) như các tệp hiện có, và test SQL chạy trên Postgres sạch.

## 8. Kiểm thử

**Lát Gọi cán bộ**
- `node --test` (stub qua `buildApp(deps)`): tạo yêu cầu ẩn danh và có đăng nhập (đúng `owner`, `ward_code`); token sai coi như ẩn danh; `wardCode` ngoài instance, số điện thoại sai, hội thoại quá dài (cắt phần cuối); 429 quá giới hạn IP; `GET` theo mã không bao giờ trả hội thoại hay số điện thoại, mã sai trả 404; cán bộ chỉ thấy phường mình và yêu cầu không phường, không thấy phường khác; `accept` lần hai trả 409; `done` xóa số điện thoại; bộ đếm giờ xóa số sau 24 giờ và xóa dòng sau 30 ngày; worker dọn khách xóa yêu cầu của khách.
- Test SQL cho `008` (chạy trên Postgres sạch): quyền, ràng buộc `status`, `request_id` chỉ nhận hồ sơ cùng chủ.
- `e2e.sh`: người dân gửi yêu cầu; Một cửa cùng phường thấy, nhận, xong; Một cửa phường khác không thấy; số điện thoại đã xóa sau `xong`; mã theo dõi xem được trạng thái.
- Giao diện 390px và 1280px theo checklist `DESIGN.md`; ảnh lưu `.superpowers/`.

**Lát chế độ người cao tuổi**
- Test đơn vị: đọc/ghi `vnegov.elderly` (kể cả storage bị chặn); `?cao-tuoi=1` bật, `=0` tắt, tham số bị gỡ; `readMode` mặc định "always" khi cờ bật và không ghi đè lựa chọn đã lưu; chỉ ba trang người dân đổi giao diện; logic bước (Tiếp bị khóa với ô bắt buộc trống, "Sửa" về đúng bước, Back lùi một bước); server gắn `speech` cho nhãn ô và ý kiến cán bộ, không gắn khi vắng dịch vụ giọng nói.
- Trình duyệt (Playwright) ở 390px và 1280px: ba luồng đi hết, không cuộn ngang, vùng chạm ≥ 44px, nút ≥ 56px, đúng thứ tự tiêu điểm; không nháy giao diện thường khi mở bằng cờ; nhân vật 3D ẩn khi cờ bật.
- Cặp tương phản chỉ dùng các cặp đã có ở `DESIGN.md` mục 9.
- `e2e.sh` và `eval-assistant.sh` theo bảng `CONTRIBUTING.md`; ở máy hiện tại phần trợ lý và đọc to của `e2e.sh` hỏng vì Ollama trên host tắt (đã biết, không do lát này).

## 9. Lát cắt và sửa thiết kế mẹ

Hai PR nối nhau, mỗi PR đi nhánh → CI → merge commit, **người dùng tự merge**:

1. **`feat/goi-can-bo`**: migration `008`, API, bộ đếm giờ, dọn khách, nút và hộp thoại, màn trạng thái, mục ở `/can-bo`, README (biến `SUPPORT_PER_IP_HOUR`, mục Gọi cán bộ), CHANGELOG, `CONTEXT.md`.
2. **`feat/nguoi-cao-tuoi`** (nhánh từ `main` sau khi lát 1 đã merge): `DESIGN.md`, chế độ và ba luồng, `speech` cho nhãn ô và ý kiến cán bộ, tự đọc mặc định, README (mục chế độ người cao tuổi, giới hạn trang đăng nhập Keycloak), CHANGELOG.

Thiết kế mẹ (mục 8 và 12) cập nhật cùng lúc, thẳng `main` vì chỉ là tài liệu: lát Gọi cán bộ không còn "sau khi M04 vào `main`" (M04 đã merge, PR #37) và làm **trước** lát chế độ người cao tuổi.

Không thêm thư viện, ảnh hay mô hình, nên `COPYRIGHT.md` và mục "Giấy phép" ở README không đổi; không có công nghệ mới nên không cần ADR.

## 10. Để người làm quyết

- Tên hàm, tệp, route nội bộ; tên và chỗ đặt mô-đun ngữ cảnh hỗ trợ (mục 4.3), mô-đun cờ người cao tuổi và các thành phần bước (`app/web/components`).
- Cách BFF kiểm token tùy chọn ở route công khai (dùng cùng bộ kiểm token hiện có).
- Danh sách chính xác các trang "người dân" cần nút Gọi cán bộ ngoài ba trang đã nêu.
- Cách thể hiện Back của trình duyệt (mục 5.2) nếu `pushState` vướng với bộ định tuyến của Next.js: đổi cách làm, giữ kết quả (Back lùi một bước).
