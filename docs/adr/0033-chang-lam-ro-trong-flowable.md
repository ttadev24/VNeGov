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
# ADR 0033: Chặng Làm rõ với người dân nằm trong quy trình Flowable, đồng hồ chờ do Flowable chạy

Trạng thái: chấp nhận. Thay phần "trạng thái chờ người dân nằm ở bảng" của [ADR 0027](0027-vong-tra-loi-flowable.md). Thiết kế: [docs/design/2026-11-16-lam-ro-voi-nguoi-dan-design.md](../design/2026-11-16-lam-ro-voi-nguoi-dan-design.md), mục 6.2.

Đường đồng hồ: flowable

## Bối cảnh

Theo ADR 0027, khi chuyên viên hỏi thêm người dân, câu hỏi sang `cho-dan` trong bảng `api.questions` còn tiến trình Flowable vẫn đứng ở bước Soạn. Quy trình không biết câu hỏi đang chờ ai, nên không có gì nhắc người dân, không có hạn chờ, và một lần hỏi chỉ được một câu. Chặng Làm rõ cần nhiều lượt trao đổi, một lần nhắc khi người dân chưa trả lời và một hạn chờ để chuyên viên quyết định đóng câu hỏi hay soạn với thông tin đang có.

Repo không cấu hình gì về bộ chạy việc nền của Flowable, nên trước khi đặt đồng hồ vào sơ đồ cần đo xem image `flowable/flowable-rest:7.1.0` có chạy việc đồng hồ không.

## Quyết định

**Hai bước mới trong `vong-tra-loi`**, giữ nguyên mã `phan-loai`, `soan`, `duyet`:

- `lam-ro` "Làm rõ với người dân" (nhóm `chuyen-vien-so`). Vào từ cổng phân loại khi `action == 'clarify'` và từ cổng mới `gw-soan` sau Soạn khi `next == 'clarify'`. Ra theo biến `outcome`: `'ask'` sang `cho-nguoi-dan`, `'clear'` về `soan`, `'close'` sang sự kiện kết thúc `da-dong` "Đóng vì không đủ thông tin".
- `cho-nguoi-dan` "Người dân trả lời" (không có nhóm: không cán bộ nào nhận việc này; BFF hoàn thành nó khi người dân trả lời). Hoàn thành thì về `lam-ro`.
- Cổng `gw-soan` mặc định sang `duyet` (luồng `f-trinh`). Mọi lần hoàn thành `soan` phải gửi biến `next` (`'submit'` hoặc `'clarify'`), và mọi lần hoàn thành `lam-ro` phải gửi `outcome`. Lần đầu thiếu biến thì Flowable báo lỗi `Unknown property used in expression` và bước vẫn mở. Nhưng biến của tiến trình còn nguyên sau khi bước xong, nên từ lần thứ hai, thiếu biến thì Flowable lặng lẽ đi theo giá trị cũ (ví dụ `soan` lại về `lam-ro`), không báo lỗi.

**Đồng hồ là hai sự kiện biên trên `cho-nguoi-dan`**, thời lượng ISO 8601 lấy từ biến tiến trình:

- `nhac`, không ngắt, sau `${remindAfter}`: chạy bước dịch vụ `dat-nhac` (biểu thức `execution.setVariable('remindDue', true)`) rồi kết thúc nhánh; người dân vẫn trả lời được.
- `het-han-cho`, có ngắt, sau `${waitLimit}`: chạy `dat-het-han` (`waitExpired = true`) rồi về `lam-ro`.

Hai bước ghi dấu chỉ dùng biểu thức JUEL, không cần bộ chạy script trong image. BFF đọc dấu bằng `readVariables` và bước đang mở bằng `activeTaskKey` (`app/server/workflow.js`); việc gửi thư nhắc và đặt dấu "Hết hạn chờ" trong bảng là của việc đối soát ở BFF.

**Ai gửi biến.** Lần hoàn thành `lam-ro` với `outcome = 'ask'` gửi kèm `remindAfter` (từ `CLARIFY_REMIND_AFTER`, mặc định `P2D`), `waitLimit` (từ `CLARIFY_WAIT_LIMIT`, mặc định `P7D`), và `remindDue = false`, `waitExpired = false`. Hai dấu nằm ở phạm vi tiến trình nên không tự mất khi sang lượt chờ sau; không đặt lại thì lượt chờ thứ hai bắt đầu với dấu của lượt trước.

**Bộ chạy việc nền** đã bật sẵn trong image: tệp `/app/WEB-INF/classes/flowable-default.properties` của image có `flowable.async-executor-activate=true`. Không cần đổi `docker-compose.yml`.

## Kết quả đo

Stack riêng chỉ gồm `postgres`, `keycloak`, `jwks`, `postgrest`, `flowable`, `gateway` (không AI, không giọng nói, không OCR), ngày 16/11/2026. Gọi qua cổng API `/workflow` bằng token dịch vụ `vnegov-bff`. Triển khai tệp BPMN, rồi `phan-loai` với `action=clarify`, `lam-ro` với `outcome=ask`, `remindAfter=PT20S`, `waitLimit=PT60S`. Đọc lại mỗi 5 giây.

| Việc | Đến hạn (giờ Việt Nam) | Thấy lần đầu | Trễ tối đa |
|---|---|---|---|
| Hoàn thành `lam-ro`, sinh hai việc đồng hồ `nhac` và `het-han-cho` | | 22:32:15 | |
| `nhac`: `remindDue = true`, việc `nhac` mất, bước mở vẫn là `cho-nguoi-dan` | 22:32:35,7 | 22:32:46 (lần đọc trước 22:32:41 chưa thấy) | khoảng 10 giây |
| `het-han-cho`: bước mở là `lam-ro`, `waitExpired = true`, không còn việc đồng hồ | 22:33:15,7 | 22:33:21 (lần đọc trước 22:33:16 chưa thấy) | khoảng 5 giây |

Không có việc nào vào hàng việc lỗi (`deadletter-jobs` bằng 0 suốt lần đo). Độ trễ khoảng 10 giây trở xuống, có lẽ do chu kỳ lấy việc của bộ chạy nền (suy đoán, chưa đo riêng), không đáng kể so với thời lượng thật (`P2D`, `P7D`) hay vài phút trên máy demo.

Các đường khác, cùng stack:

- Người dân trả lời trước giờ (hoàn thành `cho-nguoi-dan` ngay sau khi hỏi): bước mở về `lam-ro`, không còn việc đồng hồ nào, không có dấu nào được đặt.
- Hỏi lại sau khi hết hạn (`outcome=ask` lần hai, không đặt lại dấu): hai việc đồng hồ mới được tạo nhưng `remindDue` và `waitExpired` vẫn `true` từ lượt trước. Hỏi lại có gửi `remindDue=false`, `waitExpired=false` và `remindAfter=PT5S`: ngay sau đó hai dấu là `false`; `nhac` đến hạn 22:34:35, `remindDue = true` thấy lần đầu lúc 22:34:43, `waitExpired` vẫn `false`.
- `soan` với `next=clarify` sang `lam-ro`; `lam-ro` với `outcome=clear` về `soan`; `soan` với `next=submit` sang `duyet`; `duyet` trả về thì về `soan`.
- `lam-ro` với `outcome=close`: tiến trình kết thúc, lịch sử ghi `endActivityId = da-dong`.
- `soan` hoàn thành không có `next`, và `lam-ro` không có `outcome`, trên tiến trình chưa từng có biến đó: Flowable trả 500 `Unknown property used in expression`, bước vẫn mở. Biến `action` và `outcome` vẫn còn khi tiến trình đã về `lam-ro`, nên lần thiếu biến sau đó sẽ dùng giá trị cũ (suy từ lần đo, chưa thử trực tiếp).
- Xoá một tiến trình đang chờ: các việc đồng hồ của nó bị xoá theo.

## Hệ quả

- Mọi chỗ hoàn thành `soan` phải gửi `next`; chỗ hoàn thành `lam-ro` phải gửi `outcome`, và với `'ask'` thì gửi thêm hai thời lượng và hai dấu `false`. Lỗi của Flowable chỉ bắt được lần thiếu biến đầu tiên, nên test của BFF phải kiểm biến được gửi ở mọi lần hoàn thành.
- Hạn chờ chạy trong Flowable: BFF khởi động lại hay dừng một lúc không làm mất đồng hồ. Việc đồng hồ nằm trong cơ sở dữ liệu của Flowable, nên khi Flowable dừng, việc đến hạn trong lúc dừng sẽ chạy khi Flowable lên lại (suy từ cách Flowable lưu việc, chưa đo).
- Thời lượng được tính khi câu hỏi vào `cho-nguoi-dan`. Chuyên viên gửi thêm tin trong lúc chờ không đi qua quy trình nên không làm đồng hồ chạy lại, đúng thiết kế. Đổi `CLARIFY_WAIT_LIMIT` chỉ áp cho các lần chờ bắt đầu sau đó.
- Câu hỏi đang mở trên định nghĩa cũ không có hai bước này; BFF đưa chúng sang định nghĩa mới lúc khởi động (`latestDefinitionId`, `definitionIdOf`).
- Thư cuối (đã có câu trả lời, đã đóng) được ghi dấu trước khi gửi. BFF khởi động lại giữa lúc ghi dấu và lúc gửi thì thư đó mất, việc đối soát không gửi lại: đã chọn mất một thư hơn là gửi hai thư.
- Một bước người dùng không có nhóm (`cho-nguoi-dan`) không hiện trong hàng việc nào của cán bộ; chỉ BFF hoàn thành nó.

## Phương án đã bỏ

- **Đồng hồ ở BFF** (đường `bff`: hai bước vẫn có trong sơ đồ, việc đối soát tính giờ từ lúc câu hỏi vào `cho-dan`): đơn giản hơn nhưng quy trình không biết gì về hạn chờ. Chỉ dùng nếu bộ chạy việc nền không chạy được; lần đo cho thấy nó chạy.
- **Giữ trạng thái chờ ở bảng như ADR 0027**: không có chỗ cho nhiều lượt trao đổi, nhắc hay hạn chờ.
- **Bước script để ghi dấu**: cần bộ chạy script trong image; biểu thức JUEL làm được việc này mà không cần thêm gì.
