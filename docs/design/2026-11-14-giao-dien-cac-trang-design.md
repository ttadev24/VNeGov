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

# Giao diện các trang theo DESIGN.md

Ngày 14/11/2026. Người duyệt: nhóm HUTECH-FOSS 2026.

## 1. Mục đích

Ban giám khảo xem VNeGov ngày 7–9/12/2026. Khi mở ra, họ phải thấy đây là một dịch vụ công **tin được** (gọn, rõ, mọi con số có căn cứ) và **hiện đại, ấn tượng**. Bản audit ngày 14/11 cho thấy các trang chưa theo `DESIGN.md` (bản nhóm vừa cập nhật):

- Thanh trên ở 360px xuống hai dòng, cao 117px (157px khi bật Chữ lớn). Vì thế nút chính bị đẩy xuống dưới mép màn hình ở Chữ lớn, ở `/phieu` và ở ô gửi của Hỏi đáp.
- Có hai hệ nút: `.btn` cao 40px và nút viên thuốc cũ `.primary/.secondary`, cùng bốn kiểu bo góc.
- Chip căn cứ hiện mã thô và mỗi trang một kiểu ("ND-123-2015, Điều 21").
- Một hành động mang bốn tên: "Lập phiếu chuẩn bị", "Tính hồ sơ của tôi", "Tính hồ sơ", "Xem giấy cần mang".
- Nhiều trang không có `h1`, trạng thái tải/trống/lỗi mỗi nơi một kiểu, màu đỏ dùng làm trang trí và cho biểu đồ.

Bản audit đầy đủ (từng trang, file:dòng, ảnh chụp ba khổ × sáng/tối): `.superpowers/design-audit/audit.md` (không đưa vào git).

## 2. Mục tiêu, không làm, không được

**Mục tiêu**
- Mọi trang theo đúng `DESIGN.md`: thang chữ, token màu, một hệ nút, một hệ bo góc, lưới 4px, hai breakpoint 640/1024, mỗi trang một `h1`, đủ trạng thái tải/trống/lỗi.
- Ở 360×740, nút chính của mỗi màn người dân nhìn thấy mà không cần cuộn; Chữ lớn cũng vậy.
- Cảm giác hiện đại đến từ chữ, nhịp khoảng cách và chuyển động có lý do, không từ trang trí.
- Làm cả trang người dân và trang của Sở.

**Không làm**
- Không đổi đường dẫn, không đổi nhãn điều hướng chính (trừ chữ ngắn ở thanh dưới, mục 5.15), không đổi API hay dữ liệu (trừ trường thêm ở mục 5.13 và tuyến đọc ở mục 5.18).
- Không đổi cấu trúc thông tin của trang (giữ bố cục; chỉ sắp lại trong trang khi audit chỉ ra nút chính bị khuất).
- Không thêm thư viện mới (Tailwind, Motion…): giữ CSS thuần và token sẵn có; icon chỉ từ `@phosphor-icons/react`.
- Không cắt chữ câu trả lời trên giao diện (độ dài do prompt máy chủ lo).

**Không được (thất bại dù chạy được)**
- Gradient, emoji, nhiều hơn một màu nhấn, gạch ngang dài (— hoặc –) trong chữ hiển thị.
- Thông tin chỉ nằm trong chuyển động; chuyển động còn chạy khi `prefers-reduced-motion: reduce`.
- Giảm khả năng tiếp cận đã có: vòng focus, nhãn, đích chạm (44px thường, 64px Chữ lớn), tương phản AA.
- Làm hỏng e2e mà không cập nhật đúng chỗ (không xoá kiểm tra).

## 3. Ràng buộc

- `DESIGN.md` là luật. Đổi thiết kế thì sửa `DESIGN.md` trước, code sau (CLAUDE.md, mục User interface); chạy checklist mục 8 trước khi xong.
- Header giấy phép đầy đủ cho mọi tệp mới; `npm test`, `npm run lint`, `npm run build`, `uvx reuse lint`, `smoke.sh`, `e2e.sh`, `e2e-browser.sh` đạt trước mỗi PR.
- Tác giả commit `ttadev24`; nhánh → PR `main` → PR `prod` (đã được phép tự làm, xem memory).
- Giao diện không ghi tên mô hình đang trả lời (quyết định 14/11).

## 4. Các cách đã cân nhắc

1. **Một nhánh, ba đợt, mỗi đợt một PR (đã chọn).** Đợt 1 thành phần dùng chung, đợt 2 trang người dân, đợt 3 trang của Sở; mỗi đợt kiểm e2e và lên prod riêng. Sửa một lần, nhiều trang đẹp lên; prod luôn ổn giữa chừng. Đổi lại phải chạy e2e ba lần.
2. **Làm hết rồi merge một lần.** Ít vòng kiểm, nhưng PR quá lớn, khó rà, càng sát demo càng rủi ro.
3. **Từng trang tự sửa.** Nhanh thấy kết quả, nhưng thành phần chung bị sửa nhiều lần và lệch nhau, đúng lỗi audit đã thấy.

Nhóm chọn cách 1.

## 5. Các quyết định đã chốt

Hướng: dịch vụ công tin được, nét hiện đại trong khuôn `DESIGN.md`. Giữ bố cục (không làm lại cấu trúc trang).

Các câu `DESIGN.md` còn bỏ ngỏ, nhóm đồng ý như sau (phải ghi vào `DESIGN.md` ở đầu đợt 1):

1. **Một nút chính trong khung chat.** Chỉ câu trả lời mới nhất giữ "Lập phiếu chuẩn bị" là nút chính; câu trả lời cũ hơn chuyển nút đó thành nút phụ. Nút gửi của ô nhập có chữ "Hỏi" (không chỉ mũi tên); nút gửi của ô "Hoặc gõ câu trả lời" có chữ "Gửi".
2. **Thanh trên một dòng 64px ở 360px.** Còn logo, "Chữ lớn" (chữ "Aa" kèm nhãn "Chữ lớn" ở mọi khổ) và "Cán bộ Sở". Ô "Xem như ngày" chuyển vào trang Hỏi đáp (cạnh danh sách tin), không còn trên thanh trên.
3. **Một tên cho một hành động.** "Lập phiếu chuẩn bị" ở mọi nơi.
4. **Màu.** Màu đỏ `--accent` chỉ cho hành động và lỗi. Trạng thái "đang xử lý" ở `/theo-doi` dùng `--info`. Biểu đồ ở Điều hành dùng màu trung tính (`--ink-2`, `--ink-3`), không dùng `--accent`.
5. **Hàng chờ của Sở trên điện thoại.** Ba làn gom thành một cột, có bộ lọc theo trạng thái.
6. **Breakpoint.** Chỉ 640px và 1024px; bỏ 768, 960, 560.
7. **Câu trả lời dài.** Không cắt trên giao diện.
8. **Chữ lớn** áp dụng thêm cho `/nguon`, `/do-thi`, `/id/*` (chip căn cứ dẫn tới đó).
9. **Chuyển động** chỉ dùng token sẵn có (`--fast` 100ms, `--base` 150ms, `--reveal` 450ms, `--ease`, `--ease-spring`), chỉ `transform`/`opacity`, có lý do: tin trả lời mới hiện ra nhẹ; nhóm thu gọn mở mượt; nút có phản hồi khi bấm; khung chờ tải đúng kích thước nội dung. Tắt hết khi `prefers-reduced-motion: reduce`.
10. **Trang chủ** được chăm phần đầu kỹ hơn nhưng giữ cấu trúc: nút chính ghi "Hỏi"; bỏ vé xoay, chữ đỏ trong `h1` và thẻ dẫn màu đỏ (audit).

### Quyết định của người viết (sau lượt đọc của người làm)

Nhóm chưa chốt các điểm dưới đây; người viết chọn, nhóm xem lại khi duyệt.

11. **Nút chính ở Hỏi đáp.** Nút "Hỏi" của ô nhập là nút phụ (`.btn`, không phải `.btn-primary`); nút chính của màn là "Lập phiếu chuẩn bị" của câu trả lời mới nhất. Chế độ thường không có thanh dính đáy cho câu trả lời: khung chat cuộn, người dân thấy nút khi đọc tới. Mục tiêu "nút chính không cần cuộn ở 360×740" áp dụng cho màn đầu của mỗi trang (trước khi hỏi) và cho Chữ lớn. Rút ngắn câu trả lời ở prompt máy chủ không nằm trong việc này.
12. **"Xem như ngày" là trạng thái chung.** Ô chọn ngày nằm trong trang Hỏi đáp. Khi ngày đang xem khác hôm nay, mọi trang người dân (cả `/id/*`, `/thu-tuc`, `/phieu`) hiện một dải báo ngay dưới thanh trên: "Đang xem như ngày dd/mm/yyyy" kèm nút "Về hôm nay". Dải này phải ghi vào `DESIGN.md`. Khu Sở giữ hàng `so-bar` hiện có.
13. **Thẻ hàng chờ của Sở.** Cho phép thêm trường vào danh sách `GET /api/questions` (`draftedBy`, `createdAt`), chỉ thêm, không đổi trường cũ, có test, để thẻ hiện người soạn và thời gian chờ như `DESIGN.md` mục 5. Vạch 3px đánh dấu việc của chính mình; thẻ đang chọn dùng nền `--surface-2` và viền `--ink-3`.
14. **Màn của Sở ở máy tính.** Màn soạn và màn soạn lại tri thức có thanh nút chính dính đáy ở mọi khổ (không đổi sang hai cột).
15. **Thanh dưới một dòng.** Mục "Theo dõi câu hỏi" hiện chữ ngắn "Theo dõi" ở thanh dưới, tên đầy đủ trong `aria-label`; thanh trên và các nơi khác giữ tên đầy đủ.
16. **Chữ lớn ở `/nguon`, `/do-thi`, `/id/*`.** Chỉ có nút bật và cỡ chữ, cỡ nút của Chữ lớn (chữ 20px, nút 64px); không chia thành từng màn một việc.
17. **Câu trả lời của Sở ở `/theo-doi`.** Dùng lại các thành phần chung (chip căn cứ, nhóm thu gọn) để trình bày, không dùng `AnswerCard`.

18. **Nhãn chip căn cứ cần tên luật có dấu**, mà nhiều trang chỉ có slug. Thêm tuyến đọc `GET /public/laws` trả `[{ slug, label }]` (nhãn tạo bởi cùng hàm `lawLabel` của trợ lý), chỉ thêm, không đổi tuyến cũ. Web tải một lần mỗi phiên; không tải được thì dùng dạng ngắn từ slug cho nghị định, thông tư, nghị quyết.

## 6. Ba đợt

**Đợt 1. Thành phần dùng chung** (theo audit, mục 4.A)
1. `DESIGN.md`: ghi các quyết định ở mục 5.
2. Thanh trên (`PublicShell.js`, `shell.css`): một dòng 64px ở 360px; thanh dưới một dòng; vòng focus của mục thanh trên.
3. Nút (`components.css`): `.btn` theo `DESIGN.md` mục 5 (tối thiểu 44px, 15px/600, `--r-sm`); `.btn-danger` viền `--accent`; bỏ `.btn-success`; bỏ `.primary/.secondary/.link/.ghost` cũ và chuyển mọi chỗ dùng sang `.btn`.
4. Thẻ, chip, bo góc: `.card` dùng `--r`, không bóng; `.chip` 13px/600; gộp bốn bản tông chip làm một; bỏ `--radius-card`, `--radius-sm`, `--radius-hero`.
5. Chip căn cứ: một component và một hàm nhãn ("NĐ 123/2015, Điều 22") cho `/phieu`, quy tắc ở `/thu-tuc`, `/so/tri-thuc`, thẻ luật ở Điều hành; đích chạm 44px; liên kết `/id/law/…` với `prefetch={false}`.
6. Bộ trạng thái: một `.skeleton`, một khối lỗi (`role=alert`, dòng "dữ liệu của bạn vẫn còn", "Thử lại"), một khối trống (một câu + một nút); thay mọi "Đang tải…".
7. Tiêu đề: `base.css` cho h1/h2/h3 cỡ 24/20/17; mọi trang một `h1` (cả Gate, `Step` của Chữ lớn, trang cũ).
8. Thanh nút chính dính đáy trên điện thoại cho phiếu, câu trả lời ở Chữ lớn, màn soạn và màn soạn lại tri thức.
9. Sửa trùng class `.so-main`; nạp CSS khu Sở thống nhất.
10. Lớp chuyển động (mục 5.9).

**Đợt 2. Trang người dân** (audit, mục 4.B 1–8): Hỏi đáp và Chữ lớn → `/phieu` → `/theo-doi` → `/doc-giay` (dòng "Ảnh chỉ dùng trong phiên này" hiện ngay màn chọn ảnh) → trang chủ → `/thu-tuc` (đưa "Dữ liệu mở" và lệnh curl vào nhóm thu gọn; các bước như thẻ trả lời) → `/id/*` → `/nguon`, `/do-thi`.

**Đợt 3. Trang của Sở** (audit, mục 4.B 9): `/thiet-ke` → `/so/dieu-hanh` → `/truy-cap-mcp` → màn soạn → thẻ hàng chờ → `/so/duyet` → `/so/tri-thuc`.

Mỗi đợt: chụp lại ba khổ × sáng/tối, chạy checklist `DESIGN.md` mục 8 và kiểm trước khi xong của skill design-taste-frontend phần áp dụng được (không gạch ngang dài, một màu nhấn, một hệ bo góc, không chấm trang trí, nút chính trong màn đầu, đủ trạng thái); rồi PR `main`, PR `prod`.

## 7. Để người làm tự quyết

- Tên class và cách tách component, miễn theo mẫu hiện có.
- Cách làm thanh nút dính đáy (sticky hay fixed) miễn không che nội dung và chừa `env(safe-area-inset-bottom)`.
- Thứ tự commit trong mỗi đợt; cập nhật selector e2e khi cần (không xoá kiểm tra).
- Dòng CHANGELOG cho mỗi thay đổi người dùng thấy.
