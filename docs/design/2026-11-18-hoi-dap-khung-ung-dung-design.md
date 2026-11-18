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

# Trang Hỏi đáp: khung ứng dụng, chat cuộn riêng

Ngày: 18/11/2026. Trạng thái: đã duyệt 18/11/2026. Người đọc độc lập đã soát; các điểm người viết tự quyết ghi "quyết định của người viết". Mockup đã duyệt: [`mockup/hoi-dap-khung-ung-dung.html`](mockup/hoi-dap-khung-ung-dung.html) (hướng A). Chỉ sửa web (`app/web`), `DESIGN.md` và e2e; không đổi máy chủ, CSDL hay API. Nối tiếp [thiết kế hai cột](2026-11-17-hoi-dap-hai-cot-design.md) (PR #118) và bản sửa PR #120.

## 1. Vì sao

Ảnh chụp prod lúc 14:20 ngày 18/11/2026 (màn 2560px, zoom 120%, cửa sổ khoảng 2130×780 px CSS), người dùng nói: "khung chat quá nhỏ, scroll vẫn bị khó chịu". Đo lại:

1. Cả trang bị giới hạn 1180px; trừ hai cột phụ, cột chat còn 588px (28% bề ngang), hai bên trống gần 950px.
2. Thanh trên cùng, thanh phiên và ô hỏi đều dính, cộng lại khoảng 340px; phần đọc chỉ còn khoảng 55% chiều cao.
3. Cả trang cuộn như một khối: chat, cột phụ và thanh phiên trôi rồi dính lại ở những lúc khác nhau; ảnh giấy bị cắt dưới thanh phiên; nút "Về câu mới nhất" đè lên chữ.

## 2. Mục tiêu, không làm, không được làm

Mục tiêu:
- Trang Hỏi đáp (chế độ thường) là một khung ứng dụng cao bằng cửa sổ: trang không cuộn, chỉ vùng hội thoại cuộn; ô hỏi luôn ở đáy khung chat và không bao giờ che chữ.
- Khung chat rộng hơn: trang này được rộng tới 1640px, chữ hội thoại tối đa 880px.
- Cột trái và cột phải đứng yên, mỗi cột tự cuộn khi dài; cột trái thu gọn được.
- Khi người dân gửi câu hỏi, câu hỏi lên đầu vùng hội thoại và câu trả lời chảy xuống dưới nó; khi câu trả lời đến, trang không nhảy.

Không làm:
- Chữ lớn (`LargeAsk`) giữ nguyên bố cục và cách cuộn hiện tại.
- Không đổi nội dung các thẻ (câu trả lời, giấy tờ, chưa có căn cứ, hỏi cán bộ), các nút trợ lý, hộp "Kết thúc phiên", biên nhận, lưu trữ sessionStorage/localStorage hiện có.
- Không đổi các trang khác: giới hạn 1180px của khung chung giữ nguyên ngoài `/hoi-dap`.

Không được làm (thất bại dù chạy được):
- Hai thanh cuộn lồng nhau theo cùng một chiều trong vùng hội thoại (trang cuộn và vùng chat cuộn cùng lúc) ở cửa sổ đủ cao.
- Trang tự cuộn khi người dân đang đọc một câu cũ, hoặc kéo người đang đọc giữa một lượt.
- Mất một chức năng đang có (nhảy tới câu đã hỏi, "Về câu mới nhất", đọc to, dừng, sửa câu hỏi, gửi ảnh) hay dòng nhắc "Không ghi số căn cước…".

## 3. Cách làm đã chọn

Các hướng đã cân nhắc:
- **A. Khung ứng dụng** (đã chọn): khung cao bằng cửa sổ, ba cột cố định, chỉ vùng hội thoại cuộn. Giống các ứng dụng trò chuyện người dân đã quen; giải quyết tận gốc chuyện "cả trang trôi". Cái giá: viết lại bố cục trang và phần cuộn, sửa e2e.
- **B. Giữ cuộn cả trang, nới rộng**: bỏ giới hạn 1180px, thanh phiên mỏng lại. Ít việc hơn nhưng cảm giác "cả trang trôi" và các thanh dính vẫn còn. Không chọn.

## 4. Thiết kế

### 4.1 Khung

```
┌ thanh trên 64px (giữ nguyên) ──────────────────────────────────────────────┐
│ [dải "Xem như ngày" nếu đang chọn ngày khác (giữ nguyên)]                     │
├──────────────┬──────────────────────────────────────────┬──────────────────┤
│ Trong phiên  │ Hỏi về thủ tục   [Cuộc hỏi mới][Kết thúc] │ Việc tiếp theo   │
│ này  [⇤]     │ 2 câu hỏi, 1 giấy tờ đã đọc  [Tuỳ chọn]   │ (tự cuộn)        │
│ (tự cuộn)    ├──────────────────────────────────────────┤                  │
│              │ vùng hội thoại: cuộn riêng, chữ ≤ 880px   │                  │
│              │ ...                     [Về câu mới nhất] │                  │
│              ├──────────────────────────────────────────┤                  │
│              │ ô hỏi (đáy khung) + dòng nhắc             │                  │
└──────────────┴──────────────────────────────────────────┴──────────────────┘
```

- Khi trang `/hoi-dap` ở chế độ thường, khung chung (`PublicShell`) cao đúng cửa sổ (`100dvh`): thanh trên, dải "Xem như ngày" (nếu có), rồi vùng nội dung lấp phần còn lại; trên điện thoại chừa chỗ cho thanh dưới cố định. Trang (`document`) không cuộn. Các trang khác không đổi.
- Vùng nội dung của trang này rộng tối đa 1640px, căn giữa, lề hai bên 24px (0 trên điện thoại). Trên `/hoi-dap` (chế độ thường), nội dung thanh trên và dải "Xem như ngày" cũng căn theo 1640px để logo thẳng hàng với cột trái (quyết định của người viết; trang khác giữ 1180px).
- Ba cột theo bề rộng khung trang (container query, như hiện nay):
  - dưới 1100px: một cột, chỉ có khung chat;
  - từ 1100px: cột trái 264px (56px khi thu gọn) + khung chat;
  - từ 1440px: thêm cột phải 300px.
  - Khoảng cách giữa các cột 24px.
- Cột trái và cột phải: cao bằng khung, tự cuộn (`overflow-y: auto`), nội dung giữ như `SessionPanel`, `NextStepPanel` hiện tại.
- Cột trái có nút thu gọn/mở (biểu tượng, `aria-label` "Thu gọn cột phiên"/"Mở cột phiên", `aria-expanded`). Thu gọn thì cột chỉ còn nút đó. Lựa chọn được nhớ trên máy trong `localStorage` (tên khoá do người làm chọn, tiền tố `vnegov.`).

### 4.2 Khung chat

- Một cột lưới ba hàng, nền `--surface`, viền trái phải `--line` (bỏ viền khi chỉ có một cột):
  1. **Đầu khung**: thay cho thanh phiên dính (`.ask-session`). Tiêu đề h1 "Hỏi về thủ tục" (17px/700) và dòng đếm (13px `--ink-3`), bên phải ba nút "Cuộc hỏi mới", "Kết thúc phiên", "Tuỳ chọn" (cỡ nhỏ, 36px trên máy tính, 44px trên điện thoại). Hành vi, nhãn ngắn trên điện thoại ("Hỏi mới", "Kết thúc"), popover "Tuỳ chọn", h1 chỉ cho trình đọc màn hình dưới 640px: giữ như thiết kế hai cột.
  2. **Vùng hội thoại**: phần duy nhất cuộn (`overflow-y: auto`, `overscroll-behavior: contain`). Nội dung (`.ask-chat`) tối đa 880px, căn giữa, đệm 24px (16/12px trên điện thoại). Là một vùng có tên ("Cuộc hỏi") nhận được focus bàn phím để cuộn bằng phím.
  3. **Ô hỏi**: `Composer` như hiện nay, đặt ở hàng dưới cùng của khung (không còn `position: sticky`), viền trên `--line`, tối đa 880px căn giữa; dòng nhắc giữ nguyên (trên điện thoại vẫn theo quy tắc gọn của PR #118).
- "Về câu mới nhất" / "Có câu trả lời mới": nút nổi ở đáy vùng hội thoại, ngay trên ô hỏi. Hiện khi đầu lượt mới nhất (bong bóng câu hỏi mới nhất, hoặc thẻ mới nhất nếu không có câu hỏi) nằm dưới đáy vùng nhìn hơn một chiều cao vùng hội thoại: quy tắc `farBelow` hiện nay, đo theo vùng hội thoại (quyết định của người viết). Bấm thì đưa câu hỏi mới nhất lên đầu vùng, đúng vị trí ngay sau khi gửi (không cuộn tới phần đệm trống cuối).

### 4.3 Cuộn

Mọi thứ đang đo theo cửa sổ chuyển sang đo theo vùng hội thoại:
- **Gửi một câu hỏi** (gõ, nói, chọn gợi ý, "Hỏi lại", "Sửa câu hỏi", gửi ảnh): bong bóng câu hỏi của người dân lên sát đầu vùng hội thoại. Để làm được cả khi hội thoại còn ngắn, phần dưới câu hỏi mới nhất luôn đủ chỗ (ví dụ lượt mới nhất có chiều cao tối thiểu bằng vùng hội thoại, hoặc một khoảng đệm cuối; người làm chọn cách).
- **Câu trả lời, thẻ giấy, lời đáp giấy tờ đến**: không cuộn. Chúng chảy xuống dưới câu hỏi đang ở đầu vùng. Bỏ `revealDelta`/`reveal` của PR #120 (không còn cần) cùng test của nó, hoặc thay bằng logic mới; không để mã chết.
- **Người dân đã cuộn đi** (đang đọc câu cũ): gửi câu mới vẫn đưa câu mới lên đầu (đó là hành động của họ); câu trả lời đến thì không cuộn và nút "Có câu trả lời mới" hiện như hiện nay.
- **Mở trang, tải lại trang có hội thoại cũ, `?hoi=`**: vùng hội thoại mở ở vị trí như ngay sau khi gửi câu cuối (câu hỏi mới nhất ở đầu vùng); `?hoi=` là một lần gửi. Hội thoại trống (mới mở, sau "Cuộc hỏi mới"): ở đầu (quyết định của người viết).
- **Câu đang đọc** (đánh dấu ở cột trái), nhảy tới câu đã hỏi từ cột trái, "Về câu mới nhất": đo và cuộn trong vùng hội thoại.
- Cuộn mượt chỉ khi người dân không chọn giảm chuyển động.

### 4.4 Thẻ giấy

Giữ quy tắc theo bề rộng thẻ của PR #120 (ảnh và các trường cạnh nhau khi nội dung thẻ từ 520px, trạng thái và "Sửa" xuống dòng khi danh sách trường hẹp dưới 520px). Với khung chat rộng, thẻ thường đủ rộng để đặt cạnh nhau.

### 4.5 Điện thoại và cửa sổ thấp

- Điện thoại (dưới 640px): khung như trên, một cột; đầu khung là một hàng ba nút nhãn ngắn; vùng hội thoại; ô hỏi; thanh dưới của khung chung. Ô hỏi một dòng khi chưa có chữ và không có focus (như PR #118).
- **Cửa sổ thấp** (cao dưới 600px: điện thoại xoay ngang, máy tính phóng to 200%): khung ứng dụng không còn chỗ, nên trang quay về cuộn cả trang: khung không cao cố định, vùng hội thoại không cuộn riêng, ô hỏi nằm sau hội thoại, cột phụ không dính. Các phép đo của 4.3 phải chạy đúng ở cả hai chế độ (vùng cuộn là vùng hội thoại hoặc trang).

### 4.6 Biên nhận khi kết thúc phiên

Khi `SessionReceipt` hiện (sau "Kết thúc và xoá"), trang không dùng khung cao bằng cửa sổ: biên nhận thay cả bố cục như hiện nay và trang cuộn bình thường. "Bắt đầu phiên mới" đưa trang về khung ứng dụng (quyết định của người viết).

### 4.7 Bàn phím điện thoại

Khung giữ thanh dưới của khung chung. Khi bàn phím mở, để trình duyệt tự đẩy ô hỏi vào vùng nhìn (không đổi thẻ viewport của toàn ứng dụng). Kiểm bằng giả lập điện thoại; chưa kiểm trên máy thật (iOS) thì ghi rõ là chưa kiểm (quyết định của người viết).

### 4.8 Chữ lớn

Không đổi. Khung cao bằng cửa sổ chỉ áp dụng khi trang đang ở chế độ thường; chuyển qua lại Chữ lớn trong cùng tab phải trả trang về đúng chế độ cuộn của nó.

## 5. DESIGN.md

Sửa trước khi sửa mã: mục Shell (ngoại lệ chiều rộng 1640px và khung cao bằng cửa sổ của `/hoi-dap`), Breakpoints (1100/1440px của Hỏi đáp, cột trái thu gọn), Session bar (thành đầu khung chat, không dính), mục Hỏi đáp (vùng hội thoại cuộn riêng, ô hỏi ở đáy khung, cách cuộn ở 4.3, cửa sổ thấp ở 4.5). Thêm dòng `CHANGELOG.md` mục `[Unreleased]`.

## 6. Kiểm thử

- Unit (`node --test`): logic thuần mới, nếu có (ví dụ chọn câu đang đọc, điều kiện "ở xa câu mới nhất" theo vùng cuộn).
- e2e (`hoi-dap.spec.mjs`, `chu-lon.spec.mjs`, `khung.spec.mjs`, desktop và phone):
  - ở 1280×800 và 2130×780: trang không cuộn (`document.scrollingElement.scrollHeight` bằng chiều cao cửa sổ), vùng hội thoại cuộn; khung chat rộng hơn 588px;
  - sau khi gửi câu hỏi (hội thoại đã dài), đỉnh bong bóng câu hỏi nằm sát đầu vùng hội thoại; khi câu trả lời đến, vị trí cuộn không đổi;
  - người dân cuộn lên rồi câu trả lời đến: vị trí cuộn không đổi, nút "Có câu trả lời mới" hiện, bấm thì về cuối;
  - cột trái: thu gọn rồi tải lại trang vẫn thu gọn; bấm câu đã hỏi thì vùng hội thoại cuộn tới câu đó;
  - 1100px: không có cột phải; 1440px: có;
  - 740×360: trang cuộn được, ô hỏi dùng được;
  - Chữ lớn: các test hiện có vẫn đạt;
  - sửa các test đang đo theo cửa sổ (`a new turn comes up above the ask box` và các test vị trí khác) cho đúng hành vi mới, không nới điều kiện.
- Chụp màn hình 2130×780, 1440×900, 1280×800, 1024×768, 390×780, 740×360 và Chữ lớn 1280 để so với mockup trước khi mở PR.

## 7. Để lại cho người làm

- Cách chừa chỗ để câu hỏi mới lên được đầu vùng hội thoại (4.3).
- Tên khoá `localStorage` của cột trái, biểu tượng nút thu gọn (Phosphor, như phần còn lại của trang).
- Cách khung chung biết trang đang cần khung cao bằng cửa sổ (lớp trên phần tử trang, `:has()`, hay prop), miễn các trang khác không đổi và Chữ lớn không bị ảnh hưởng.
- Tách component hay giữ trong `page.js`: theo cách trang đang làm.
