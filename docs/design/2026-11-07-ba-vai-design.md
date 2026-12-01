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
# M04: Ba vai ở phường và đồng hồ hạn (thiết kế)

Trạng thái: đã duyệt và đã thực hiện (2026-11-07). Ngày: 2026-11-07. Nhánh: `feat/ba-vai` (từ `main` tại `cb44cf9`).
Nguồn ý tưởng: `idea/v1/06-ba-vai-o-phuong.md`, `idea/slides` (slide 16), danh sách 11 việc M04 trong `idea/ke-hoach`.

## 1. Mục tiêu

Luồng vẽ ở Xưởng chính là luồng chạy ở phường. Hồ sơ đi qua ba người có việc thật, mỗi việc có đồng hồ hạn tính theo giờ làm việc:

```text
Một cửa tiếp nhận -> Công chức thẩm định -> Lãnh đạo ký -> Trả kết quả (Một cửa)
                        |  tick "cần xác minh"                ^
                        +--> Xác minh (Công chức) -------------+ (đi tiếp tới Lãnh đạo ký)
Lãnh đạo trả về (bắt buộc ghi lý do) -> quay lại Công chức thẩm định
```

**Tiêu chí xong:** một hồ sơ đi đủ ba vai trên Flowable thật, kể cả nhánh xác minh và vòng trả về; `e2e.sh` xanh; bốn thủ tục mẫu chạy trên luồng này; màn hình cán bộ hiện đồng hồ đúng.

## 2. Không làm (non-goals)

- **Tua nhanh đồng hồ** (bạn chọn: không tua). Đồng hồ chạy theo giờ thật; demo cần hồ sơ lập sẵn từ trước để thấy "Quá hạn".
- Ngày lễ. Giờ làm việc là thứ Hai đến thứ Sáu, chưa trừ ngày nghỉ lễ.
- Nhiều nhánh, nhánh song song, hay giao diện chỉnh nhánh ở Xưởng (M05). M04 chỉ có đúng một nhánh "xác minh".
- Chữ ký số PAdES (M03). Nút "Ký duyệt" ở M04 chỉ là duyệt; chữ ký gắn vào đúng điểm đó khi M03 vào `main`.
- Bảng điều hành đo đúng hạn (M06). Đồng hồ cho người dân (trang "Hồ sơ của tôi" chỉ cần không vỡ).
- Cho AI quyền quyết định. AI chỉ đưa "lưu ý".

## 3. Ba vai

Vai thay `officer` (xoá hẳn), là realm role của Keycloak:

| Vai | Tên role | Việc |
|---|---|---|
| Một cửa | `mot-cua` | Tiếp nhận (hoặc trả lại bổ sung); trả kết quả; nhận câu hỏi trợ lý chuyển đến |
| Công chức | `cong-chuc` | Thẩm định (xem "AI lưu ý"); tick cần xác minh; xác minh; yêu cầu bổ sung; từ chối |
| Lãnh đạo | `lanh-dao` | Ký duyệt hoặc trả về (ghi lý do); thu hồi giấy đã cấp |

- Mỗi người gắn một phường qua claim `ward_code` như hiện nay; người dân không sửa được. Hàng việc, danh sách giấy và thu hồi đều theo phường.
- Cả ba vai đọc được danh sách giấy của phường mình (view SQL `document_list`); chỉ `lanh-dao` thu hồi.
- Kiểm quyền ở BFF (`routes/tasks.js`, `routes/documents.js`) và ở SQL (`document_list`), như hiện nay. Bộ test SQL và test route phải có ca "vai khác không làm được".
- Tài khoản thử, mỗi phường ba người: Phường Sài Gòn (26740) và Phường Phú Cường (25747) trong `realm-vnegov.json`, một phường trong `realm-dong-nai.json`. Tên đặt theo mẫu hiện có (`motcua.saigon`, `congchuc.saigon`, `lanhdao.saigon`...); thay cho `canbo.*`. Mật khẩu vẫn là `DEMO_USER_PASSWORD`.

## 4. Luồng khai báo trong `luong.yaml`

`app/server/layers.js` đã có `FLOW_ROLES = ['mot-cua','cong-chuc','lanh-dao']` và mỗi bước đã có `ma`, `ten`, `vai`, `so_gio`. M04 làm cho nó chạy thật, thêm hai thứ:

1. **Nhánh xác minh** (tuỳ chọn): khoá `xac_minh: { vai: cong-chuc, so_gio: N }` ở mức đầu của `luong.yaml`. Có khoá này thì bước Thẩm định có ô "cần xác minh"; không có thì không có ô và không có nhánh. `shortcut:` đúng một nhánh, ở bước có mã `tham-dinh`; thêm nhánh khác khi M05 cần.
2. **Bước `tra-ket-qua`** (Một cửa): nếu `luong.yaml` không có thì BPMN tự thêm một bước cuối cho `mot-cua`, 0 giờ, hạn là hạn cả hồ sơ.

BPMN được **sinh từ luong** thay cho mẫu một bước `ward-service.bpmn20.xml.tpl`: mỗi bước là một user task có `candidateGroups` là role của bước, nối theo thứ tự, thêm cổng rẽ "cần xác minh" và cổng "trả về". `designer.js` (`toBpmn`) vẫn là nơi sinh; mọi thủ tục mới và bốn thủ tục mẫu dùng chung đường này. Giữ nguyên: tác vụ `ai-notes` (chạy trước Thẩm định), tác vụ `supplement` cho người dân, tác vụ `issue` (cấp giấy, chỉ khi thủ tục có giấy) chạy ngay sau khi Lãnh đạo ký, rồi mới tới `tra-ket-qua`.

Quyết định của từng bước (biến `decision` của tác vụ):

| Bước | Hành động |
|---|---|
| Tiếp nhận (Một cửa) | Tiếp nhận; Trả lại bổ sung (đường `supplement` hiện có) |
| Thẩm định (Công chức) | Chuyển lãnh đạo ký; Cần xác minh (nếu luong có `xac_minh`); Yêu cầu bổ sung; Từ chối |
| Xác minh (Công chức) | Hoàn tất, bắt buộc ghi kết quả xác minh |
| Ký (Lãnh đạo) | Ký duyệt; Trả về, bắt buộc ghi lý do (1 đến 500 ký tự) |
| Trả kết quả (Một cửa) | Đã trả |

**Xương sống cố định.** `flowErrors` siết thêm: luong phải có đúng ba bước mã `tiep-nhan` (vai `mot-cua`), `tham-dinh` (vai `cong-chuc`), `ky` (vai `lanh-dao`) theo thứ tự đó, và tuỳ chọn `tra-ket-qua` (vai `mot-cua`) ở cuối; bước khác hoặc sai vai bị từ chối. Mã bước chính là khoá tác vụ Flowable (`taskDefinitionKey`), và nút hành động gắn theo mã bước. `defaultFlow` luôn trả ba bước này (bỏ bước một `xu-ly`; thời hạn không quy ra giờ được thì mỗi bước 0 giờ cho người soạn tự điền). Cho phép bước tuỳ ý là việc của M05.

**Dòng chảy phụ:**
- *Bổ sung*: tác vụ `supplement` quay về bước đã yêu cầu (từ `tiep-nhan` thì về `tiep-nhan`, từ `tham-dinh` thì về `tham-dinh`), rồi `ai-notes` chạy lại trước `tham-dinh` như hiện nay. Thời gian người dân chờ **không tính** vào hạn: khi người dân nộp bổ sung, BFF dời `deadlineAt` đúng bằng số giờ làm việc đã chờ.
- *Cấp giấy lỗi* (`issue` không cấp được): quay về tác vụ `ky` (Lãnh đạo ký lại để thử cấp).
- *Người ký*: BFF ghi `<khoá tác vụ>_by` như hiện nay; `issuing.js` đọc `ky_by` thay cho `review_by`. Lãnh đạo không ký hồ sơ do chính mình thẩm định (`ky_by` khác `tham-dinh_by`; 403 nếu trùng).
- *Cộng giờ nhánh*: khi hoàn tất `tham-dinh` với "cần xác minh", BFF cộng `so_gio` của nhánh vào `deadlineAt` một lần (đặt cờ `xac_minh_da_cong`); không trừ lại nếu về sau không xác minh nữa.
- *Hàng việc* lọc theo `candidateGroups` là các vai của người dùng và đúng phường, không còn lọc cứng khoá `review`. Trạng thái người dân suy từ khoá tác vụ đang mở và `decision`: "Đã duyệt" chỉ sau khi `ky` hoàn tất với Ký duyệt.

Lý do trả về và kết quả xác minh lưu thành biến quy trình và hiện ở việc kế tiếp (công chức thấy lý do trả về). Trạng thái người dân thấy không đổi ý nghĩa; "Đã duyệt" chỉ hiện sau khi Lãnh đạo ký.

**Hồ sơ đang chạy giữ định nghĩa cũ** (như M02). Khi bắt đầu hồ sơ, BFF ghi biến `flow` (các bước, vai, số giờ, nhánh) và `deadlineAt` (xem mục 5), nên nâng cấp gói không đổi hạn của hồ sơ đã nộp.

## 5. Giờ làm việc và đồng hồ

**Cấu hình** trong `.env`, có mặc định giữ bản cài sạch chạy được: `WORK_HOURS=07:30-11:30,13:30-17:00`, `WORK_DAYS=1-5` (thứ Hai là 1), `WORK_TZ=Asia/Ho_Chi_Minh`. Một ngày làm việc là tổng các khoảng (7,5 giờ). Thêm vào `.env.example` và README.

**Mô-đun thuần** (không gọi mạng, nhận giờ hiện tại làm tham số, để test mọi ca): `addWorkingHours(start, hours)` trả thời điểm hạn; `remainingWorkingHours(now, due)` trả số giờ còn lại (âm là quá hạn). Ca phải test: nộp ngoài giờ, qua trưa, qua cuối tuần, đúng ranh giới, số giờ lẻ 0,5.

**Rào chắn M02** (`hoursOf`, `defaultFlow` trong `layers.js`) đổi từ "1 ngày = 8 giờ" sang độ dài ngày làm việc lấy từ cấu hình trên (một nguồn duy nhất). Hệ quả: `P1D` là 7,5 giờ; `so_gio` là bội của 0,5; `defaultFlow` chia 1/4 - 1/2 - 1/4 làm tròn 0,5 giờ, bước cuối lấy phần dư. Thủ tục mẫu và gói đã dựng với 8 giờ phải dựng lại (xem rủi ro).

**Ba đồng hồ** (lựa chọn của tôi, mục 9):
- *Hạn bước*: tác vụ tạo lúc `t` có hạn `t + so_gio` (giờ làm việc), nhưng không quá `deadlineAt`.
- *Hạn hồ sơ* `deadlineAt`: lúc nộp cộng tổng `so_gio` các bước trên đường chính (không tính `xac_minh`); nếu công chức chọn xác minh thì cộng thêm `so_gio` của nhánh. Lãnh đạo trả về **không đặt lại** hạn; vòng quay lại Thẩm định có hạn bước bị chặn bởi `deadlineAt`.
- Bước tự thêm `tra-ket-qua` có hạn bằng `deadlineAt`.

Hạn **không** lưu vào Flowable (`dueDate`): `/api/tasks` tính từ `createTime`, biến `flow` và `deadlineAt` lúc đọc, trả thêm `due` và `remainingHours`. Giờ hiện tại là giờ máy chủ; hàm nhận đồng hồ tiêm vào để test.

`shortcut:` tổng giờ có nhánh xác minh không được kiểm với thời hạn luật (chưa có dữ liệu luật riêng cho nhánh); thêm khi nhập dữ liệu thật.

## 6. Màn hình cán bộ (`/can-bo`)

Giữ ba thẻ hiện có (Hàng việc, Câu hỏi, Giấy), đổi theo vai:
- **Hàng việc** liệt kê tác vụ có `candidateGroups` thuộc vai của người dùng và đúng phường; mỗi dòng có tên bước, người nộp, và **đồng hồ hạn** (thành phần *Deadline clock* trong `DESIGN.md`). Nhãn: "Còn 5 giờ"; từ ≤ 1 giờ làm việc thì sắp hết (màu cảnh báo); quá hạn thì "Quá hạn 1 giờ" (màu đỏ). Hạn chữ lẫn màu, không chỉ màu (theo mục trợ năng của `DESIGN.md`).
- Chi tiết tác vụ có đúng các nút của bước mục 4, một nút đỏ chính; "AI lưu ý" kèm căn cứ chỉ ở bước Thẩm định; trả về bắt buộc lý do.
- **Câu hỏi chuyển đến**: chỉ `mot-cua`. **Thu hồi giấy**: chỉ `lanh-dao`. Thẻ không thuộc vai thì ẩn.
- Thanh điều hướng (`Shell.js`) và nhãn vai (`ROLE_LABEL`) có ba vai thay `officer`.
- Mọi thay đổi giao diện theo `DESIGN.md`, kể cả 390px; chạy checklist của nó trước khi xong.

## 7. Thay đổi dữ liệu và môi trường

- `app/sql/003_ledger.sql` (view `document_list`): vai `mot-cua`, `cong-chuc`, `lanh-dao` thấy giấy cùng phường thay cho `officer`. Một định nghĩa duy nhất của view; tệp chạy lại mỗi lần khởi động nên phải idempotent. Cập nhật `app/sql/tests/003_ledger_test.sql`.
- **Keycloak chỉ nạp realm lần đầu.** Instance đang chạy không tự có vai mới. Cách xử lý (lựa chọn của tôi): README ghi rõ phải xoá volume và dựng lại (README:151 đã có cách làm); không viết script cập nhật vai. Hồ sơ đang chạy với `candidateGroups="officer"` không được hỗ trợ.
- Không thêm phụ thuộc npm hay ảnh Docker; không đổi `COPYRIGHT.md`.
- Cập nhật `scripts/e2e.sh`, `smoke.sh`, `test-federation.sh` (đổi tài khoản `canbo.*`), `app/server/*.test.js` dùng `officer`, README, CHANGELOG (`[Unreleased]`), `docs/architecture.md`, `docs/design/2026-11-06-...` chỗ ghi "M04", thêm ADR nếu có lựa chọn công nghệ mới (hiện không có).

## 8. Kiểm thử và bằng chứng

- Test đơn vị: mô-đun giờ làm việc; sinh BPMN từ luong (có/không nhánh, có/không `tra-ket-qua`); kiểm quyền từng vai; hạn bước/hồ sơ gồm ca trả về không đặt lại; rào chắn giờ với ngày 7,5 giờ.
- Test SQL cho `document_list` theo ba vai và theo phường.
- `e2e.sh` (Flowable thật): một hồ sơ qua ba vai; một hồ sơ đi nhánh xác minh; một hồ sơ Lãnh đạo trả về rồi duyệt; vai sai nhận 403; phường khác không thấy.
- `smoke.sh`, `test-sql.sh`, `test-federation.sh` vẫn đạt; bản cài sạch theo README chạy được (ghi rõ phải dựng volume mới).
- Giao diện: kiểm trên trình duyệt ở 390px và 1280px, ba tài khoản.

## 9. Lựa chọn của tôi (bạn rà lại)

1. Nhãn "sắp hết" là ≤ 1 giờ làm việc.
2. Hạn bước bị chặn bởi hạn hồ sơ; ba đồng hồ như mục 5, tính lúc đọc chứ không dùng `dueDate` của Flowable.
3. Một ngày là 7,5 giờ lấy từ cấu hình; `so_gio` bội của 0,5; mặc định mẫu chia lại.
4. Nhánh khai báo bằng khoá `xac_minh` ở đầu `luong.yaml`; bước `tra-ket-qua` tự thêm 0 giờ.
5. Xác minh xong đi tiếp tới Lãnh đạo ký (không quay lại Công chức).
6. Chỉ `lanh-dao` thu hồi giấy; chỉ `mot-cua` nhận câu hỏi chuyển đến; ba vai đều đọc giấy của phường.
7. Tên tài khoản `motcua.*`, `congchuc.*`, `lanhdao.*`; instance cũ phải dựng volume mới, không có script nâng vai.
8. Hồ sơ đang chạy với vai `officer` không được hỗ trợ sau khi nâng cấp.
9. Xương sống luồng cố định (`tiep-nhan`, `tham-dinh`, `ky`, tuỳ chọn `tra-ket-qua`); khoá tác vụ là mã bước; các test dùng khoá `review` đổi theo.
10. Thời gian chờ người dân bổ sung không tính vào hạn (dời `deadlineAt`); cấp giấy lỗi quay về `ky`; Lãnh đạo không ký hồ sơ do chính mình thẩm định.
11. Giờ nhánh xác minh cộng một lần khi chọn nhánh, không trừ lại.
12. Giấy chỉ cấp cho thủ tục đã có lời giấy (`CERTIFICATES` trong `issuing.js`, hiện là 1.004873); M04 không thêm lời giấy cho thủ tục khác.

## 10. Rủi ro

- **Chạm nhiều nơi** (kế hoạch ghi rõ): vai nằm ở BPMN, BFF, SQL, Keycloak, web, test, script. Chạy `e2e.sh` sau mỗi thay đổi lớn.
- **Xung đột với PR #11 (M03)**: cùng sửa `issuing.js`, `documents.js`, `routes/documents.js`, `index.js`, `e2e.sh`, README, CHANGELOG. M04 không phụ thuộc chữ ký số nên vào trước được; bên vào sau gỡ xung đột. Migration của M03 là `007`; M04 chỉ sửa view trong `003` nên không đụng số.
- **Đổi 8 giờ thành 7,5 giờ** làm gói đã dựng với tổng 8 giờ ở thủ tục `P1D` vượt rào chắn khi cài lại hoặc nâng cấp; dựng lại gói mẫu (chưa có dữ liệu thật).
- **Quên đổi một chỗ dùng `officer`**: bảng ở khảo sát (BPMN, tasks, documents, SQL, realm, web, script, test) là danh sách phải xoá hết; kết thúc bằng `grep -rn officer` không còn kết quả ngoài tài liệu lịch sử.
