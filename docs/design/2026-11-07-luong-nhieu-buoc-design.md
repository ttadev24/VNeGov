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
# M05 Đợt 0: Luồng nhiều bước tuỳ ý (thiết kế)

Trạng thái: đã duyệt và đã thực hiện (2026-11-07). Ngày: 2026-11-07. Nhánh: `feat/luong-nhieu-buoc`, chồng lên `feat/ba-vai` (PR #20 chưa merge).
Thuộc M05 Xưởng dịch vụ. Các đợt sau: Đợt 1 AI đọc PDF/Word, Đợt 2 khung ba cột và nhập theo mã, Đợt 3 trình sửa luồng, giấy kết quả, chạy thử, Đợt 4 bản đồ, xem trước, tách Bộ/Sở, hướng dẫn.

## 1. Vì sao

Quy trình nội bộ thật có số dòng khác nhau theo tỉnh. M04 giả định đúng ba bước cố định `tiep-nhan`, `tham-dinh`, `ky`. Đợt 1 cần AI chép đúng các dòng của PDF thành các bước, không ép vào ba bước (bạn chọn: số bước tuỳ ý, làm trước Đợt 1).

**Tiêu chí xong:** một hồ sơ đi hết một luồng 5 bước trở lên trên Flowable thật, gồm trả về bước trước, yêu cầu bổ sung ở bước giữa, nhánh xác minh và từ chối; bốn thủ tục mẫu ba bước vẫn chạy; `e2e.sh` xanh.

## 2. Không làm

- Trình sửa cấu trúc luồng trên Xưởng (thêm, xoá, đổi thứ tự bước): Đợt 3. Đợt 0 chỉ giữ nguyên cấu trúc khi lưu và sửa số giờ.
- AI đọc PDF: Đợt 1.
- Bước song song, nhiều nhánh, người trả về tự chọn bước đích.
- Tương thích với hồ sơ đang chạy theo mã bước cũ của M04 (M04 chưa phát hành).
- Thay đổi Keycloak: ba vai giữ nguyên.

## 3. Mô hình luồng

`service['x:flow']` (trong gói là `buoc` của `luong.yaml`) là danh sách bước `{ ma, ten, vai, so_gio }`:

- `ma`: bắt đầu bằng chữ thường, sau đó chữ thường, số và `-` (nó là `id` trong BPMN nên không được bắt đầu bằng số), dài tối đa 40, không trùng trong luồng, không dùng mã dành riêng `supplement`, `ai-notes`, `issue`, `xac-minh`, `start`, `end-approved`, `end-rejected`, không bắt đầu bằng `svc-` (tiền tố của mã quy trình trong BPMN). Luồng không có bước nào sau bước ký thì không được tự đặt mã `tra-ket-qua`, vì bước tự thêm dùng mã đó.
- `ten`: 1 đến 80 ký tự, hiện trên màn hình cán bộ. Không được chứa `${` hoặc `#{`: Flowable tính tên user task như một biểu thức, nên tên có hai chuỗi này chạy được mã trong quy trình. Đây là chữ hiển thị nên bị từ chối, không thoát.
- `vai`: `mot-cua`, `cong-chuc` hoặc `lanh-dao`.
- `so_gio`: bội của 0,5, không âm.

**Luồng hợp lệ** (`flowErrors`, thông báo tiếng Việt):

1. Từ 3 đến 12 bước (Một cửa, Công chức, Lãnh đạo là tối thiểu theo luật 2, 3 và 4).
2. Bước đầu có vai `mot-cua`.
3. Có ít nhất một bước `lanh-dao`. **Bước `lanh-dao` cuối cùng là bước ký duyệt.** Các bước `lanh-dao` trước nó là bước thường.
4. Có ít nhất một bước `cong-chuc` trước bước ký duyệt, vì `ai-notes`, từ chối và nhánh xác minh gắn vào bước loại này.
5. Sau bước ký duyệt chỉ có bước `mot-cua` (trả kết quả). Nếu không có, BPMN tự thêm bước `tra-ket-qua` (Một cửa, 0 giờ) như M04.
6. Tổng giờ đường chính không vượt thời hạn luật; nhánh xác minh không tính vào thời hạn đó (như M04). Khi gói quốc gia đặt `x:verificationTime` thì tổng đường chính cộng giờ nhánh không vượt thời hạn đó (sửa ở M05 Đợt 2).

`defaultFlow` giữ ba bước `tiep-nhan`, `tham-dinh`, `ky` với cách chia giờ của M04.

**Nhánh xác minh** (`x:xacMinh`, trong gói là `xac_minh`): `{ buoc, vai: 'cong-chuc', so_gio }`. `buoc` là mã một bước `cong-chuc` trước bước ký duyệt; vắng thì lấy bước `cong-chuc` đầu tiên. Vẫn đúng một nhánh.

## 4. Hành vi lúc chạy

Khoá tác vụ Flowable là `ma` của bước. Bước xác minh có khoá `xac-minh`. `decision` dùng bộ mã chung:

| Loại bước | Quyết định |
|---|---|
| Bước đầu (`mot-cua`) | `chuyen-tiep` |
| `mot-cua` trước bước ký, không phải bước đầu | `chuyen-tiep`, `tra-ve` |
| `cong-chuc` trước bước ký | `chuyen-tiep`, `tra-ve`, `tra-lai`, `tu-choi`; thêm `xac-minh` ở bước gắn nhánh |
| `lanh-dao` thường | `chuyen-tiep`, `tra-ve` |
| Bước ký duyệt | `duyet`, `tra-ve` |
| Bước xác minh | `xong` |
| Sau bước ký (`mot-cua`) | `da-tra` |

Bộ mã này thay `tiep-nhan`, `chuyen-ky` của M04. Lý do (`comment`, 1 đến 500 ký tự) bắt buộc với `tra-lai`, `tu-choi`, `tra-ve`, `xong`.

Ghi chú 2026-11-09 (gộp `main`): bảng trên đã bỏ `tra-lai` ở mọi bước `mot-cua`. Điều này đảo lại lựa chọn 3 đã duyệt (Một cửa được trả lại để bổ sung), theo quy tắc của `main` (commit 832fc34, `docs/idea/v1/06`): Một cửa chỉ tiếp nhận và chuyển tiếp, yêu cầu bổ sung chỉ phát ra từ bước Công chức. Đợt 0 tổng quát hoá quy tắc đó cho N bước: mọi bước `cong-chuc` trước bước ký vẫn có `tra-lai`.

- **Trả về** luôn đến bước đường chính ngay trước (bạn chọn). Nếu hồ sơ vừa qua nhánh xác minh, bước trước là bước gắn nhánh, không phải bước xác minh.
- **Bổ sung:** chỉ bước `cong-chuc` trước bước ký yêu cầu được (ghi chú 2026-11-09 ở trên); hồ sơ quay về đúng bước đã yêu cầu (`supplementFrom` là mã bước; cổng `gwResubmit` chỉ có nhánh cho các bước Công chức sau bước Công chức đầu tiên, mặc định về `ai-notes`). Chờ người dân không tính vào hạn.
- **`ai-notes`** nằm trên đường đi tới bước `cong-chuc` đầu tiên: mỗi lần hồ sơ đi tiến vào bước đó (từ bước trước hoặc từ bổ sung) thì `ai-notes` chạy lại, không cần cờ. Trả về thẳng vào chính bước đó thì không chạy. "AI lưu ý" chỉ hiện ở bước đó.
- **Xác minh:** `xong` đi tiếp tới bước ngay sau bước gắn nhánh. Giờ nhánh cộng vào `deadlineAt` một lần.
- **Ký duyệt:** `duyet` đặt `result='duyet'` và biến cố định `signed_by` (mã bước ký nay tuỳ ý nên `issuing.js` không đọc `ky_by` được nữa), rồi `issue` nếu thủ tục cấp giấy, rồi các bước sau ký. `issue` lỗi quay về bước ký duyệt và xoá `result`. `tra-ve` ở bước ký duyệt cũng xoá `result`. Ghi chú 2026-11-09 (gộp `main`): `main` in họ tên và chức vụ người duyệt lên giấy ký PAdES từ `ky_by_name`, `ky_by_title`; ở đây đổi thành `signed_by_name` (claim `name`, thiếu thì tên đăng nhập) và `signed_by_title` (claim `chuc_vu`, thiếu thì rỗng), luôn ghi cùng `signed_by` khi `duyet`, nên giá trị cũ hay giá trị người dân gửi không bao giờ in thành người duyệt. Ba biến này nằm trong `RESERVED`.
- **Từ chối:** đặt `result='tu-choi'` và kết thúc.
- **Tự ký:** người ký duyệt không được là người hoàn tất gần nhất của bước đường chính ngay trước (`<mã bước trước>_by`, 403), kể cả bước đó là `lanh-dao`. Đây là cách tổng quát hoá quy tắc `tham-dinh_by` của M04. Hệ quả: phường chỉ có một tài khoản Lãnh đạo thì không ký được luồng có hai bước `lanh-dao` liền nhau. `flowErrors` không cấm vì phường thật có nhiều lãnh đạo; luồng mẫu phải tránh dạng này.

Quyền giữ như M04: vai thuộc `candidateGroups` của tác vụ và đúng phường. Bộ lọc danh sách việc không còn bảng mã bước cố định; việc hợp lệ là việc có nhóm thuộc ba vai.

**Hạn:** biến `flow` chứa toàn bộ bước. Tổng giờ, hạn bước, hạn hồ sơ tính như M04 trên danh sách bước thực tế. Giờ của bước lấy theo `ma`; bước tự thêm có 0 giờ và hạn bằng `deadlineAt`.

## 5. Giao diện

- `/can-bo` hiện tên bước từ luồng và nút theo quyết định mà form trả về. Nhãn nút theo mã quyết định, không theo mã bước. "AI lưu ý" và ô "Cần xác minh" theo đúng bước.
- Xưởng hiện đủ các bước với tên và vai, cho sửa số giờ, và khi lưu **giữ nguyên cấu trúc luồng** cùng `xac_minh`. Không có nút thêm, xoá, đổi thứ tự. Trang gửi lại nguyên luồng và `PUT /api/designer/services/:code` lưu đúng thứ nhận được, không thay bằng luồng mặc định. Máy chủ không khoá cấu trúc khi lưu nháp, vì Đợt 1 và Đợt 3 sẽ ghi cấu trúc qua đường này; kiểm hợp lệ vẫn ở lúc xuất bản.
- Theo `DESIGN.md`, kể cả 390px.

## 6. Dữ liệu và kiểm thử

- Một thủ tục mẫu mang luồng 5 bước để `e2e.sh` chạy thật; thủ tục nào do người làm chọn và ghi rõ, không đổi thời hạn luật hay căn cứ của nó. Các mẫu khác giữ ba bước.
- `docs/spec/goi-thu-tuc/luong.schema.json`, README, CHANGELOG, `docs/architecture.md` cập nhật theo. Không thêm phụ thuộc, không đổi Docker hay Keycloak, không thêm migration.
- Test đơn vị: luật hợp lệ, sinh BPMN với N bước (có/không giấy, có/không nhánh, nhánh ở bước thứ hai), quyết định theo loại bước, trả về, bổ sung, tự ký, hạn.
- `e2e.sh`: hồ sơ 5 bước đi hết; trả về từ bước ký về bước trước, `deadlineAt` không đổi; bổ sung ở bước giữa quay đúng bước; nhánh xác minh; từ chối; vai sai và phường khác 403.
- Chạy `smoke.sh`, `test-sql.sh`, `e2e.sh`, `test-federation.sh` trên volume mới.

## 7. Lựa chọn của tôi (bạn rà lại)

1. Tối đa 12 bước, tối thiểu 3. Ghi chú 2026-11-07: bản đầu ghi tối thiểu 2, nhưng lựa chọn 9 cùng luật 2 và 3 ở mục 3 khiến hai bước không thể hợp lệ, nên mức sàn đổi thành 3 trong mã và tài liệu.
2. Bước đầu bắt buộc là Một cửa; bước Lãnh đạo cuối cùng là ký duyệt; Lãnh đạo chỉ chuyển tiếp hoặc trả về, không yêu cầu bổ sung, không từ chối (như M04).
3. Yêu cầu bổ sung được ở bước Một cửa và Công chức trước bước ký; từ chối chỉ ở bước Công chức. Ghi chú 2026-11-09: đảo lại khi gộp `main`; nay chỉ bước Công chức trước bước ký yêu cầu bổ sung, Một cửa chỉ tiếp nhận (xem mục 4).
4. Sau bước ký không có trả về.
5. `xac_minh.buoc` vắng thì gắn vào bước Công chức đầu tiên.
6. Mã quyết định chung `chuyen-tiep` thay `tiep-nhan` và `chuyen-ky`; `e2e.sh` và test đổi theo.
7. Không đổi `dinh_dang` của gói: `buoc` vốn là danh sách, chỉ nới luật; gói ba bước vẫn hợp lệ. Thêm khoá `buoc` trong `xac_minh` là tuỳ chọn.
8. Đợt 0 không có giao diện sửa cấu trúc luồng; luồng dài đến từ dữ liệu hoặc API cho tới Đợt 1 và Đợt 3.
9. Luồng phải có ít nhất một bước Công chức trước bước ký.
10. `ai-notes` chạy lại mỗi lần đi tiến vào bước Công chức đầu tiên, kể cả sau khi bước trước nó bị trả về rồi chuyển tiếp; không dùng cờ.
11. Quy tắc tự ký so với người hoàn tất gần nhất của bước ngay trước; luồng mẫu tránh hai bước Lãnh đạo liền nhau.
12. Máy chủ không khoá cấu trúc luồng khi lưu nháp; `PUT` chỉ được giữ nguyên thứ nhận được.

## 8. Rủi ro

- **Chồng lên PR #20:** nhánh này chứa M04. Khi #20 merge, PR của Đợt 0 chỉ còn phần riêng; nếu team sửa #20 thì phải gộp lại.
- **Sinh BPMN N bước** với cổng bổ sung nhiều đích dễ sai; phải chạy thật trên Flowable, không chỉ kiểm chuỗi XML.
- **Xưởng ghi đè luồng:** nếu Xưởng lưu lại luồng mặc định, luồng 5 bước mất lặng lẽ. Phải có test.
- Mã quyết định đổi làm `e2e.sh` và trang cán bộ phải đổi cùng lúc.
