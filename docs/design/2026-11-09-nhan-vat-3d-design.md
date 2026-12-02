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
# Thiết kế M08 lát 5: Nhân vật 3D trong trang Hỏi đáp

Trạng thái: chờ duyệt (đã qua đọc kiểm tra). Ngày 09/11/2026. Người làm: toilact. Thiết kế mẹ: [M08 Người dân và giọng nói](2026-11-08-nguoi-dan-giong-noi-design.md) (mục 6, 12). ADR: [0017 nhân vật 3D](../adr/0017-nhan-vat-3d.md). Đọc to: [thiết kế lát 3](2026-11-08-doc-to-design.md).

Quy ước: mục ghi *(người viết)* là quyết định của người viết thiết kế; còn lại do người dùng chốt trong buổi phỏng vấn 09/11.

## 1. Ý định

Khán giả quét QR, hỏi bằng giọng, và thấy một nhân vật trên chính điện thoại của mình đọc câu trả lời có căn cứ. Nhân vật làm cho trợ lý có cảm giác như một người hướng dẫn ở quầy, nhưng chỉ là lớp trình diễn: tắt nó đi thì hỏi, nghe, đọc to và chữ sáng theo câu vẫn chạy đủ như hiện nay.

## 2. Mục tiêu, ngoài phạm vi, điều không được xảy ra

Mục tiêu (việc 13 đến 16 của M08):

- Nhân vật dựng bằng code, bốn trạng thái, khẩu hình theo giọng đọc.
- Hiển thị trong trang Hỏi đáp trên mọi cỡ màn hình, tải trễ, có nút tạm dừng và tắt, tự tắt theo điều kiện.
- Chạy mượt trên điện thoại tầm trung qua `https://olp.hutech.online:8443/`.

Ngoài phạm vi:

- Tài khoản khách, chế độ người cao tuổi (lát sau; nhân vật chỉ đọc cờ của chế độ này, xem mục 6).
- Khẩu hình theo âm vị tiếng Việt, cử chỉ tay, toàn thân.
- Nhân vật ở trang khác ngoài Hỏi đáp.

Điều không được xảy ra:

- Một chức năng chỉ chạy được khi bật nhân vật.
- Nhân vật mở miệng khi không có tiếng phát ra, hoặc "nói" trước khi câu trả lời qua kiểm tra.
- Lần mở trang đầu tải `three`.
- Hình người thật, quốc huy, quân hàm, trang phục ngành, biểu trưng cơ quan nhà nước.

## 3. Hình dáng và chất liệu

- Người cách điệu, **chỉ đầu và vai**, bo tròn kiểu đồ chơi, mắt to. Vai trò: người hướng dẫn ở quầy, không mặc đồng phục.
- Dựng từ hình khối của `three` 0.187.0 (MIT) ngay trong mã của dự án, không có tệp mô hình.
- Chất liệu mịn như đất sét, **đổ bóng phẳng 2 đến 3 bậc** (toon shading), không bóng loáng, không giả da người.
- Màu đọc từ token CSS lúc chạy (`getComputedStyle`), không ghi hex trong mã nhân vật. Ứng dụng chưa có chế độ tối (DESIGN.md mục 8 ghi là tùy chọn), nên lát này không làm chế độ tối; nhờ đọc token, sau này có chế độ tối thì nhân vật theo được *(người viết)*:
  - da: một tông ấm trung tính *(người viết: thêm token `--character-skin` vào `globals.css` và DESIGN.md mục 3)*;
  - tóc `--ink-800`; áo `--cream-100`;
  - **một điểm nhấn duy nhất** `--brand-500` ở khăn hoặc cổ áo, không phủ cả thân áo;
  - nền card `--gradient-hero` (CSS của card, khung vẽ trong suốt).
- Mặt: mắt chấm tròn `--ink-900`, có chớp mắt; miệng là khối bo tròn, độ mở theo âm lượng.

## 4. Vị trí

- **Một nhân vật cho cả trang.** Câu trả lời đang được đọc thì sáng như hiện nay; nhân vật luôn gắn với trình phát chung của trang (`createPlayer` trong `app/web/app/(main)/page.js`).
- **Từ 1024px:** trang Hỏi đáp chia hai cột, cuộc trò chuyện bên trái, `.card` nhân vật bên phải, đứng yên khi cuộn (`position: sticky`).
- **Dưới 1024px:** dải `.card` thấp khoảng 132px dính ngay trên ô hỏi: nhân vật bên trái, chip trạng thái và nút tạm dừng/tắt bên phải.
- **Chừa chỗ từ lúc mở trang** khi `/voice` báo `speak`: card hiện ngay với một hình tĩnh chỉ bằng CSS (hình tròn màu `--character-skin`) và chip "Chạm micro để trò chuyện". Bố cục không xê dịch lần nào. Lần đầu dùng giọng nói, nhân vật 3D hiện mờ dần thay hình tĩnh, cùng kích thước khung.
- **Khi người dùng tự tắt:** trên màn rộng, cột phải biến mất, cuộc trò chuyện rộng hết trang, góc cuộc trò chuyện có nút nhỏ **"Hiện nhân vật"**; trên điện thoại, dải thu lại thành nút **"Hiện nhân vật"**.

## 5. Trạng thái

Một hàm thuần quy trạng thái của ứng dụng về bốn trạng thái của nhân vật, kiểm bằng `node --test`:

| Ứng dụng đang | Nhân vật | Chip | Cử động |
|---|---|---|---|
| Không làm gì, hoặc câu hỏi đã chuyển cán bộ | Chờ | "Sẵn sàng" | Thở nhẹ, chớp mắt |
| Micro `listening` hoặc `sending` (*người viết*: `MicButton` được thêm một prop báo pha, ví dụ `onPhase`) | Đang nghe | "Đang nghe" | Nghiêng đầu, hơi nhoài tới, miệng khép |
| Chờ `/ask`, hoặc trình phát `preparing` | Đang tìm căn cứ | "Đang tìm căn cứ" | Mắt liếc lên, đầu lắc chậm, miệng khép |
| Trình phát `playing` | Đang nói | "Đang đọc" | Miệng theo âm lượng, gật nhẹ đầu câu |
| Trình phát `paused` | Chờ | "Tạm dừng" | Đứng yên, vẫn chớp mắt |
| Trình phát `blocked` | Chờ | "Bấm Đọc to để nghe" | Như Chờ |

Khi nhiều nguồn cùng hoạt động, thứ tự ưu tiên *(người viết)*: Đang nghe, rồi Đang nói, rồi Đang tìm căn cứ, rồi Chờ.

Chip theo DESIGN.md (trạng thái luôn có chữ). Khung vẽ có `aria-hidden="true"`; chip không đặt trong vùng `aria-live` vì cuộc trò chuyện và nút đọc to đã báo trạng thái *(người viết)*.

## 6. Bật, tắt, tải

- **Mặc định bật trên mọi màn hình.**
- **Tải trễ** bằng `import()` ở lần đầu người dùng **dùng giọng nói theo bất kỳ cách nào**: chạm micro, bấm Đọc to, hoặc một câu trả lời bắt đầu tự đọc (`startReading`, kể cả khi "Tự đọc: Luôn luôn" sau khi gõ Gửi hay chạm ô ví dụ) *(người viết, theo ý "lần đầu dùng giọng nói")*.
- **Chỉ hiện khi `/voice` báo `speak`** (cùng điều kiện với nút Đọc to: cả `tts` và `asr` chạy).
- Máy nhớ đã từng dùng giọng nói; các lần mở trang sau, nhân vật tải lúc trình duyệt rảnh (`requestIdleCallback`, có dự phòng `setTimeout`), không chờ chạm. Lần mở đầu tiên trên một máy vẫn không tải `three`.
- **Tự tắt**, theo hai mức:
  - `prefers-reduced-motion: reduce`: không vẽ nhân vật, hiện nút **"Hiện nhân vật"**; người dùng bấm thì bật, lựa chọn nhớ trên máy và thắng điều kiện này.
  - Không tạo được ngữ cảnh WebGL, hoặc đang ở chế độ người cao tuổi: **ẩn hẳn**, không có card, không có nút. Chế độ người cao tuổi chưa có ở lát này: đọc một cờ trên máy mà lát người cao tuổi sẽ ghi *(người viết chọn tên khoá cùng chỗ với lựa chọn tắt nhân vật)*.
- Nút **tạm dừng** (đứng hình, giữ nguyên chỗ) và **tắt** (gỡ khung vẽ, giải phóng WebGL). Lựa chọn tắt nhớ trên máy (`localStorage`, bọc `try/catch`).
- Rời trang thì gỡ cảnh và giải phóng tài nguyên, như trình phát đang làm.

## 7. Khẩu hình

- Gắn một `AnalyserNode` vào `player.output` (nút `gain` có sẵn trong `app/web/lib/player.js`), không đổi đường âm thanh đang chạy.
- Mỗi khung hình đọc biên độ RMS, làm mượt, và đổi thành độ mở miệng. Không có tiếng, hoặc trạng thái không phải Đang nói, thì miệng khép (khi tạm dừng, ngữ cảnh âm thanh treo nên phải khép chủ động).
- Nhân vật không tạo `AudioContext` riêng.

## 8. Hiệu năng

- Tối đa **30 khung hình/giây**; tỉ lệ điểm ảnh tối đa **2**.
- Dừng vẽ khi tab ẩn (`visibilitychange`) hoặc card ra ngoài màn hình (`IntersectionObserver`).
- Phần tải thêm (`three` và mã nhân vật) **nhắm dưới khoảng 160 KB sau nén**; chỉ nhập các phần của `three` cần dùng. Đây là mục tiêu đo và ghi trong PR, không phải ngưỡng chặn; vượt thì giữ toon shading và chấp nhận, vì phần này chỉ tải sau lần dùng giọng nói đầu *(người viết)*.
- Chỉ động `transform` của khối trong cảnh; CSS của card không chạy hoạt ảnh lặp.

## 9. Tài liệu đi kèm

Sửa trước code (docs-only, thẳng `main`):

- `DESIGN.md`: dòng "3D character" ở bảng màn hình thành "một `.card` nhân vật cho cả trang: cột phải trên màn rộng, dải trên ô hỏi trên điện thoại"; mục Thư viện trỏ ADR 0017; thêm `--character-skin`.
- ADR 0017: điều kiện tải là chạm micro **hoặc** Đọc to, chỉ hiện khi có `tts`.
- `idea/07-giong-noi-nguoi-cao-tuoi.md` (chỉ ở máy): bỏ "mặc định tắt trên màn hình nhỏ".

Trong PR code: `app/package.json` thêm `three` 0.187.0; `COPYRIGHT.md` và README mục "Giấy phép"; `CHANGELOG.md` mục `[Unreleased]`.

## 10. PR và thứ tự

Một PR **`feat/nhan-vat-3d`** (việc 13 đến 16), làm **trước** tài khoản khách (đảo so với mục 12 của thiết kế mẹ: nhân vật không đụng máy chủ hay Keycloak). Commit gợi ý: khung và hình dáng; trạng thái; khẩu hình; tải trễ và bật tắt; tài liệu và giấy phép.

Sau đó: `feat/tai-khoan-khach`, rồi `feat/nguoi-cao-tuoi` (ghi cờ mà nhân vật đọc).

## 11. Kiểm thử và tiêu chí xong

Tự động (`node --test`, trong `npm test`):

- Hàm quy trạng thái theo bảng mục 5, kể cả thứ tự ưu tiên.
- Hàm quyết định hiển thị trả về một trong: ẩn hẳn, nút "Hiện nhân vật", hình tĩnh, nhân vật; theo các đầu vào giảm chuyển động, lựa chọn bật/tắt đã nhớ, thiếu WebGL, cờ người cao tuổi, `speak`, đã từng dùng giọng nói.
- Đổi biên độ thành độ mở miệng: im lặng thì khép.
- `three` chỉ được với tới qua `import()`: một test đọc mã nguồn kiểm không tệp nào ngoài module nhân vật nhập `three`, và module nhân vật chỉ được nạp bằng `import()` *(người viết: `npm test` không build, nên kiểm trên mã nguồn thay vì trên chunk)*.

Bằng tay trên `https://olp.hutech.online:8443/` (deploy qua nhánh `prod`), ở 390px và 1280px theo checklist DESIGN.md, chạy đủ bốn trạng thái, cả khi bật giảm chuyển động:

- iPhone Safari và một điện thoại Android tầm trung.
- Tắt nhân vật thì hỏi, nghe, đọc to vẫn chạy.

Trước khi commit: `cd app && npm test`, `npm run lint`, `uvx reuse lint`, và `e2e.sh` nếu bảng `CONTRIBUTING.md` yêu cầu cho thay đổi giao diện trang Hỏi đáp.

## 12. Để lại cho người làm

Kích thước và tỉ lệ từng khối, màu da cụ thể (trong giới hạn mục 3), đường cong làm mượt khẩu hình, nhịp chớp mắt và thở, tên tệp và cách chia module, ánh sáng của cảnh.
