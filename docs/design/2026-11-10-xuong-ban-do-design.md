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
# M05 Đợt 4: bản đồ phường, xem trước điện thoại đúng như người dân, tách vai Bộ/Sở, hướng dẫn

Ngày 2026-11-10. Thuộc M05 Xưởng dịch vụ, việc 13, 14, 15, 16. Đợt cuối của M05, nối tiếp Đợt 3 ([trình sửa luồng, giấy tổng quát, chạy thử](2026-11-10-xuong-sua-luong-design.md)). Khảo sát mã nằm ở `.superpowers/survey-d4.md` (không nằm trong kho). Mọi câu «đã có / chưa có» dưới đây lấy từ khảo sát đó và đã đối chiếu lại với mã ở `5d33b04`; chỗ khảo sát sai được ghi ở mục 8.

## 1. Mục tiêu và tiêu chí xong

Khi xuất bản xong, cán bộ Sở thấy gói vừa ra đến những phường nào. Cột xem trước cho thấy đúng chữ người dân sẽ đọc ở danh sách thủ tục và ở màn nộp hồ sơ. Xưởng phân biệt hai vai: vai Sở làm được mọi việc như hôm nay, vai Bộ chỉ xem và chạy thử. Hướng dẫn thêm thủ tục được viết lại cho Xưởng hoàn chỉnh.

Tiêu chí kiểm được:

1. Sau một lần xuất bản thành công, ô «Đã xuất bản» hiện bản đồ chấm. Mỗi phường của instance là một chấm ở tâm phường, các chấm sáng lần lượt một lần. Dưới bản đồ luôn có dòng chữ «N phường nhận gói» và một bảng tên phường thu gọn. Khi người dùng bật giảm chuyển động, bản đồ hiện ngay trạng thái cuối.
2. Hộp xác nhận xuất bản có nút «Xem bản đồ phường». Nút này mở cùng bản đồ ở trạng thái tĩnh, nên bản đồ xem được cả trên stack thử `hcm`, nơi xuất bản không thành công vì chứng thư đã bị thu hồi.
3. `GET /public/areas` trả `code`, `name`, `lat`, `lon` cho mỗi phường. `code` và `name` giữ nguyên như cũ. Mọi trang đang dùng tuyến này vẫn chạy như trước.
4. Cột «Người dân sẽ thấy» có hai nút «Danh sách» và «Nộp hồ sơ», nằm ở đầu khung điện thoại.
   - «Danh sách» hiện thẻ thủ tục bằng đúng dòng chữ của trang `/thu-tuc`.
   - «Nộp hồ sơ» hiện tờ khai thật, danh sách giấy tờ và dòng thời gian các bước bằng `StepPath` thật. Giờ ở dòng thời gian ghi «dự kiến».
5. Realm có vai `designer-bo` và tài khoản Bộ: `quantri.bo` ở instance TP.HCM, `quantri.bo.dongnai` ở instance Đồng Nai. Người dùng vai `designer` (Sở) không đổi gì.
6. Với vai Bộ:
   - mọi tuyến ghi của Xưởng và Kho trả 403 kèm câu riêng;
   - các tuyến đọc và thử vẫn trả kết quả;
   - giao diện hiện dải chữ vai Bộ và không hiện nút lưu, xuất bản, đọc tài liệu, áp dụng, hay nút ghi nào của Kho.

   Một test liệt kê đủ mọi tuyến Xưởng/Kho, nên một tuyến mới không thể rơi vào trạng thái mở cho Bộ.
7. Máy đang chạy (như `gx10`) nhận vai và tài khoản Bộ bằng `scripts/upgrade-roles.sh`. Script chạy lại an toàn, mật khẩu không bao giờ nằm trên dòng lệnh, và không có script triển khai nào tự gọi nó.
8. `docs/guides/them-quy-trinh.md` mô tả Xưởng của Đợt 2 đến Đợt 4, mọi lệnh chạy được đúng như viết, và README trỏ tới đúng các mục của nó.

## 2. Quyết định thiết kế

D1–D4 do người điều phối chốt và ràng buộc thiết kế. D5–D19 là quyết định con rút ra khi đối chiếu mã.

| # | Câu hỏi | Quyết định | Vì sao / chi phí nếu sai |
|---|---|---|---|
| D1 | Bản đồ (việc 13) | Bản đồ chấm SVG thuần, không thêm thư viện, không vẽ đa giác. Mỗi phường một chấm ở tâm (lat/lon có sẵn trong `app/data/areas-*.csv`, giấy phép MIT đã khai ở `REUSE.toml`), khung vẽ vừa với các phường của instance. «Phường nhận gói» là **mọi phường của instance**, vì xuất bản áp cho cả instance; giao diện và tài liệu nói rõ điều này | Không phụ thuộc mới, không dữ liệu mới. Chi phí: không thấy ranh giới phường. Muốn có ranh giới thì cần nguồn đa giác có giấy phép OSI tương thích (OSM là ODbL, không dùng được), tức một quyết định mới |
| D2 | Xem trước điện thoại (việc 14) | Giữ khung tĩnh `inert` nhưng làm cho đúng với người dân: hai màn «Danh sách» và «Nộp hồ sơ», chọn bằng hai nút ở đầu khung, nằm ngoài phần `inert`. Dòng thời gian dùng `StepPath` thật, nhận dữ liệu từ một hàm thuần ở web | Người thiết kế đọc đúng chữ người dân sẽ đọc. Chi phí: khung vẫn không nhận thao tác; muốn thử điền thì dùng Chạy thử |
| D3 | Vai (việc 15) | Thêm vai realm `designer-bo` (Bộ), đứng cạnh `designer` (vai Sở, giữ nguyên). Tuyến ghi dùng `designerOnly` (chỉ Sở); tuyến đọc và thử dùng `designerAny` (Sở hoặc Bộ). Thêm tài khoản Bộ cho mỗi realm, mật khẩu `${DEMO_USER_PASSWORD}`. Bộ xuất bản lớp quốc gia thì **ngoài phạm vi** | Không đổi tên `designer`, nên e2e, theme, README và người dùng cũ không gãy. Chi phí: vai Bộ trong đợt này chỉ để xem; xuất bản lớp quốc gia cần khoá ký quốc gia mà instance không giữ (`trust.js:116-121`) |
| D4 | Hướng dẫn (việc 16) | Viết lại `docs/guides/them-quy-trinh.md` cho Xưởng hoàn chỉnh (Đợt 2–4), bằng tiếng Việt, mọi lệnh chạy được; README trỏ đúng mục | PoF mục tài liệu. Chi phí nếu đổi tiêu đề mục mà quên sửa neo: liên kết từ README hỏng |
| D5 | Hình dạng `/public/areas` | Thêm `lat` và `lon`: số, hoặc `null` khi cột rỗng (cột `float8` cho phép null, `002_areas.sql:25-26`). Vẫn chỉ chọn bốn cột, trường lạ vẫn bị bỏ. Test `workflow.test.js:131` được sửa để mong đợi hình dạng mới: đây là đổi hợp đồng có chủ ý, không phải nới assertion | Sáu chỗ dùng tuyến này (`thu-tuc/page.js`, `SupportBar.js`, `can-bo/page.js`, `ho-so/page.js`, `elderly/FilingFlow.js`, `thiet-ke/page.js`) chỉ đọc `code`, `name` hoặc `length`, nên thêm trường không phá chỗ nào. Toạ độ vốn đã công khai ở `/id/area/<mã>` và `/id/graph`. Chi phí: thêm khoảng 4 KB cho 168 phường |
| D6 | Hình chiếu | Equirectangular: `x = lon · cos(vĩ độ giữa)`, `y = −lat`, khung vừa với các chấm. Phường có láng giềng gần nhất cách hơn `0,5°` thì được vẽ trong một ô phụ ở góc dưới trái, có ghi tên, và không tính vào khung chính | Số liệu thật: Đặc khu Côn Đảo cách láng giềng gần nhất 1,72°, còn mọi phường khác cách dưới 0,16°, kể cả ở Đồng Nai. Không có ô phụ thì đất liền TP.HCM chỉ chiếm khoảng 40% chiều cao. Chi phí: ô phụ không đúng tỉ lệ khoảng cách, nên phải ghi tên |
| D7 | Chuyển động và chữ thay thế | Mỗi chấm sáng một lần, chỉ đổi độ mờ và tỉ lệ. Chấm gần tâm sáng trước, toàn bộ xong trong tối đa 1,2 s. `prefers-reduced-motion` thì hiện ngay trạng thái cuối. SVG mang `aria-hidden`; phần đọc được là dòng chữ đếm và bảng tên trong `<details>`. Không thêm vùng live nào | `DESIGN.md` mục 7 (không lặp, tôn trọng giảm chuyển động) và mục 9 (bản đồ luôn có chữ hoặc bảng thay thế). Giới hạn sáu vùng live (`DESIGN.md`, Live regions) giữ nguyên. Chi phí: không có 168 nhãn `<title>`, vì bảng đã thay việc đó |
| D8 | Chỗ đặt bản đồ | Sau khi xuất bản: bản đồ có chuyển động nằm trong `.publish-result`. Trước khi xuất bản: nút «Xem bản đồ phường» / «Ẩn bản đồ phường» (`aria-expanded`) nằm trong hộp xác nhận; bản đồ tĩnh hiện ở cùng chỗ với `.publish-result`, phía trên vùng tab, không nằm trong chân trang. Đóng hộp xác nhận thì bản đồ tĩnh cũng đóng | Chân trang ở 390px phải ở mức 170px trở xuống, và `--foot-h` được đo; bản đồ trong chân trang sẽ che màn hình. Chi phí: vai Bộ không mở được hộp xác nhận nên không thấy bản đồ; chấp nhận vì Bộ không xuất bản |
| D9 | Kiểm thử thành phần | Kho chưa có test dựng JSX, và thêm công cụ cho việc đó là thêm phụ thuộc. Vì vậy mọi logic nằm trong hàm thuần ở `web/lib` có test `node:test`: `wardMap.js`, `phonePreview.js`, `serviceRow.js`, `roles.js`. Thành phần chỉ vẽ từ kết quả của các hàm đó và được kiểm trong trình duyệt thật | «Thành phần thuần, kiểm được» theo nghĩa làm được trong kho này. Chi phí: lỗi chỉ ở phần vẽ chỉ lộ ra ở bước kiểm trình duyệt |
| D10 | Màn «Danh sách» và trang người dân | Không tách JSX khỏi `thu-tuc/page.js`, vì không có test nào giữ được nó. Chỉ chuyển hai hàm cục bộ `fee` và `days` (`thu-tuc/page.js:33-34`) sang `web/lib/serviceRow.js` thành `serviceLine(summary)` và `documentsLine(summary)`. Test đặc tả ghim nguyên chữ hiện nay *trước* khi chuyển. Ba dòng JSX của thẻ được chép sang Preview, kèm chú thích «same markup as thu-tuc/page.js: change both together» | Đây là phần tách «nhỏ, có test giữ» duy nhất làm được; trang người dân giữ nguyên chữ, có test ghim. Chi phí: ba dòng JSX nhân đôi |
| D11 | Lệ phí 0 trong màn «Danh sách» | Màn này hiện đúng như người dân sẽ thấy, nên giá 0 là «Miễn phí» (cách `fee` hiện nay). Khi giá là 0 mà chưa có mô tả, một dòng cảnh báo **ngoài khung** nói: «Lệ phí đang là 0 và chưa có mô tả, nên người dân sẽ thấy “Miễn phí”.» Màn «Nộp hồ sơ» không hiện lệ phí, giống trang người dân. Luật «0 chưa mô tả là chưa nhập» của `DESIGN.md` được sửa trước (T1) | Xem trước mà khác chữ người dân thì mất ý nghĩa; cảnh báo giữ được mục đích của luật cũ. Chi phí: người thiết kế đọc «Miễn phí» trong khung, nhưng cảnh báo nằm ngay dưới |
| D12 | Nút chọn màn | Hai nút `aria-pressed` trong nhóm `role="group"` có nhãn «Màn hình xem trước». Nhóm là phần đầu của điện thoại về hình thức, nhưng nằm **ngoài** phần `aria-hidden`, vì nút nhận tiêu điểm không được nằm trong cây `aria-hidden`. Mặc định là «Nộp hồ sơ», gần nhất với khung hiện nay. Đổi màn chỉ đổi hình; nội dung đã có ở cột Thủ tục | Một cặp nút bật/tắt đơn giản hơn tablist hai tab. Chi phí: người dùng trình đọc màn hình nghe được nút nhưng không nghe nội dung khung, như hiện nay |
| D13 | Dòng thời gian trong «Nộp hồ sơ» | `previewProgress(s)` dựng `progress` cho `StepPath` từ `flowSim.start(s)`. Luồng mà chạy thử từ chối thì trả `null` kèm đúng câu lý do của `start`. Mọi bước ở trạng thái `todo` («Chưa tới»); số giờ được ghép vào tên bước dạng «Thẩm định (dự kiến 8 giờ)»; tổng giờ đặt ở `progress.text`; khoá dùng `stepKeys` | `StepPath` không có chỗ cho giờ từng bước và dùng `ma` làm khoá; bản nháp có thể có mã trùng. Không sửa `StepPath` vì trang «Hồ sơ của tôi» dùng nó. Chi phí: chữ giờ nằm trong tên bước |
| D14 | Bảng cổng | Bảng tuyến ở mục 5 được dựng từ mã, từng tuyến một. `POST …/readings` ghi một hàng `service_readings` và tốn lượt gọi mô hình, nên chỉ Sở dùng được (Bộ không thử được «Đọc từ tài liệu»). `POST /api/sources/preview` gọi ra mạng ngoài và chỉ dùng để thêm nguồn, nên cũng chỉ Sở. Người giữ cả hai vai được tính là Sở | «Mọi tuyến ghi là của Sở» là luật một chiều, dễ kiểm. Chi phí: Bộ không thử được đọc tài liệu |
| D15 | Câu 403 cho Bộ | Bộ gọi tuyến ghi thì nhận «Vai Bộ chỉ xem và chạy thử; lưu, xuất bản, cài gói và sửa nguồn là việc của Sở». Người không có vai nào vẫn nhận câu cũ «Chỉ người thiết kế thủ tục được dùng chức năng này» | Bộ biết vì sao bị từ chối. Câu cũ giữ nguyên nên không test nào gãy |
| D16 | Giao diện với vai Bộ | Ở Xưởng và Kho, nút ghi **không hiện**. Một dải chữ đầu trang nói lý do một lần: «Bạn xem Xưởng với vai Bộ: chỉ xem và chạy thử, không lưu hay xuất bản.» ở Xưởng, «Bạn xem Kho với vai Bộ: chỉ xem và so sánh gói, không cài, lấy về, nâng cấp hay sửa nguồn.» ở Kho. Shell mở `/thiet-ke` và `/kho` cho cả hai vai. Nhãn vai: `designer` là «Quản trị quy trình (Sở)», `designer-bo` là «Quản trị quy trình (Bộ)» | Nút tắt ở từng hàng Kho sẽ làm rối giao diện; một dải chữ là đủ. Nếu nút còn hiện thì Bộ bấm vào và nhận 403. Chi phí: Bộ không thấy nút nào để bấm thử; dải chữ nói vì sao |
| D17 | Tài khoản Bộ | `quantri.bo` (realm TP.HCM) và `quantri.bo.dongnai` (realm Đồng Nai), theo cách đặt tên `*.dongnai` đang dùng. Cả hai tên Ngô Lan, `realmRoles: ["default-roles-vnegov", "designer-bo"]`, không có `ward_code`, mật khẩu `${DEMO_USER_PASSWORD}`. Theme đăng nhập nhóm họ dưới nhãn «Quản trị nghiệp vụ (Bộ)» | `loginTheme.test.js` buộc danh sách theme bằng đúng người dùng của realm. `tai-khoan.js` có danh sách vai riêng; quên thêm vai ở đó thì test vẫn xanh mà tài khoản không hiện, nên test được mở rộng để kiểm cả danh sách đó |
| D18 | Máy đang chạy | `scripts/upgrade-roles.sh` theo mẫu `upgrade-guest.sh`:<br>• đọc người dùng Bộ từ `$REALM_FILE` bằng `jq`;<br>• tạo vai rồi người dùng nếu chưa có, bằng `kcadm` qua stdin; mật khẩu đi qua biến môi trường `-e`, không lên dòng lệnh;<br>• chạy lại an toàn.<br>Script **không** được gọi từ `deploy-prod.sh`; README ghi lệnh chạy tay | Người điều phối cấm viết script triển khai sửa Keycloak đang chạy trên `gx10`. Chi phí: `gx10` không có tài khoản Bộ cho tới khi có người chạy script bằng tay (mục 8) |
| D19 | ADR | Không có ADR mới: không có công nghệ mới; bản đồ là SVG tự vẽ như `/do-thi` | CLAUDE.md §6 chỉ đòi ADR cho công nghệ mới |

## 3. Bản đồ phường (việc 13)

`DESIGN.md` được sửa **trước**: lớp `.ward-map`, một dòng mới trong bảng Motion, chỗ đặt nút trong hộp xác nhận, và hàng Screens.

- **`/public/areas`** (D5): `select=code,name,lat,lon`, rồi ánh xạ mỗi hàng thành `{ code, name, lat, lon }`. `lat` và `lon` giữ nguyên khi là số hữu hạn, khác thì `null`. Bộ nhớ đệm và thứ tự theo tên giữ nguyên.
- **Hàm thuần** `web/lib/wardMap.js` (+ test chạy trên cả hai CSV thật):
  - `wardDots(areas, { width })` trả `{ width, height, dots, inset, missing }`.
    - Mỗi chấm có `code`, `name`, `x`, `y`, `delayMs` và `inset` (true khi chấm vẽ trong ô phụ).
    - `inset` của kết quả là ô phụ (`{ x, y, w, h }`), hoặc `null` khi không có.
    - `missing` là các phường không có toạ độ.
    - Hàm không bao giờ ra `NaN`, kể cả khi chỉ có một phường hoặc các chấm không trải ra chút nào.
  - `wardMapLines(areas, phase)` trả các câu chữ của bản đồ, `phase` là `sap-nhan` hoặc `da-nhan`.
- **Thành phần** `thiet-ke/WardMap.js` nhận `{ areas, phase, animate }`. Nó vẽ `<svg aria-hidden>`, dòng đếm, câu áp cho cả instance, câu về phường thiếu toạ độ và `<details>` «Danh sách N phường» chứa một bảng tên. `areas` là `null` thì chỉ vẽ «Chưa đọc được danh sách phường.»
- **Nối vào trang:**
  - `PublishResult` vẽ `WardMap` với `phase="da-nhan"` và `animate`.
  - Hộp xác nhận xuất bản có nút bật/tắt bản đồ tĩnh (D8).
  - Hàng «Số phường nhận» của `publishRows` giữ nguyên.

## 4. Xem trước điện thoại (việc 14)

`DESIGN.md` được sửa **trước**: thêm `.phone-screens`, viết lại nội dung của `.phone-frame` cho hai màn, và sửa luật lệ phí (D11).

- **`web/lib/serviceRow.js`** (D10): `serviceLine(summary)` cho «Mã … · lệ phí[ · giải quyết trong N ngày]», `documentsLine(summary)` cho «Giấy tờ: a; b» hoặc `null`. `thu-tuc/page.js` dùng hai hàm này thay cho `fee` và `days` cục bộ, và chữ hiện ra không đổi.
- **`web/lib/phonePreview.js`:**
  - `draftSummary(s)`: bản sao web của `serviceSummary` (`server/catalog.js:32-35`), áp vào bản nháp. Có bảng ca chung `SUMMARY_CASES` ở `catalog.test.js` và ở `phonePreview.test.js`.
  - `zeroFeeWarning(s)`: câu cảnh báo của D11, hoặc `null`.
  - `previewProgress(s)`: theo D13.
- **`Preview.js`:**
  - nhóm nút chọn màn (D12);
  - màn «Danh sách»: thẻ `article.row` với `serviceLine`, tên, `documentsLine` và nút «Tạo hồ sơ»;
  - màn «Nộp hồ sơ»: `form.sheet` với tên, hộp «Kể ngắn gọn… / Điền sẵn», ô chọn phường lấy danh sách phường thật của instance, `Fields`, «Giấy tờ phải nộp», «Sau khi nộp, hồ sơ đi qua các bước» với `StepPath`, rồi «Quay lại danh sách» và «Gửi hồ sơ».
  
  Mọi thứ trong khung vẫn `inert`, và id được đặt tiền tố `xem-truoc-` để không trùng với trang. `CertificateSample` và dòng chú vẫn ở dưới khung.

## 5. Vai Bộ và Sở (việc 15)

**Máy chủ.** `server/designer.js` export:
- `SO_ROLE = 'designer'` và `BO_ROLE = 'designer-bo'`;
- `designerOnly`: Sở qua. Bộ (không kèm Sở) nhận 403 với câu D15. Người khác nhận 403 với câu cũ;
- `designerAny`: Sở hoặc Bộ qua, người khác nhận câu cũ.

| Cổng | Tuyến |
|---|---|
| `designerAny` (đọc, thử) | `GET /api/designer/services`, `GET /api/designer/articles`, `GET /api/designer/lookup/:code`, `POST /api/designer/flow-check`, `POST /api/designer/certificate-preview`, `GET /api/designer/services/:code/readings`, `GET /api/packages`, `GET /api/packages/signer`, `GET /api/packages/installed`, `GET /api/packages/updates`, `GET /api/packages/preview`, `GET /api/packages/compare`, `GET /api/sources` |
| `designerOnly` (ghi, chỉ Sở) | `PUT /api/designer/services/:code`, `POST /api/designer/services/:code/publish`, `POST /api/designer/services/:code/readings`, `POST /api/designer/services/:code/readings/:id/apply`, `POST /api/packages/install`, `POST /api/packages/upload`, `POST /api/packages/pull`, `POST /api/packages/upgrade`, `POST /api/packages/rollback`, `POST /api/packages/unschedule`, `POST /api/packages/remove`, `POST /api/sources/preview`, `POST /api/sources`, `POST /api/publishers/trust`, `POST /api/sources/refresh`, `PATCH /api/sources/:id` |

Test `server/routes/roles.test.js` gom mọi tuyến bằng hook `onRoute` và kiểm hai điều:
- mọi tuyến dưới `/api/designer`, `/api/packages`, `/api/sources`, `/api/publishers` dùng đúng một trong hai cổng;
- tập tuyến `designerAny` bằng đúng hàng đầu của bảng trên.

**Realm.**
- Cả hai tệp realm thêm vai `designer-bo` (mô tả «Quản trị quy trình cấp Bộ: chỉ xem và chạy thử trong Xưởng») và tài khoản D17.
- Hai tệp `tai-khoan-du-lieu.js` thêm tài khoản; `tai-khoan.js` thêm nhóm `['designer-bo', 'Quản trị nghiệp vụ (Bộ)']`.
- `loginTheme.test.js` thêm `designer-bo` vào `ROLES` và kiểm thêm rằng mọi vai trong dữ liệu theme đều có nhóm trong `tai-khoan.js`.
- `realm.test.js` kiểm rằng tài khoản Bộ chỉ mang `designer-bo`, không mang `designer`.

**Web.**
- `web/lib/roles.js`: `workshopAccess(roles)` trả `'so'`, `'bo'` hoặc `null`, cùng hai câu dải chữ.
- `Shell.js`: `role: ['designer', 'designer-bo']` cho `/thiet-ke` và `/kho`, và nhãn D16.
- Xưởng: dải chữ đầu trang. Chân trang không có «Lưu nháp» và «Xuất bản…» nhưng còn «Chạy thử». Không có «Đọc từ tài liệu». «Xem giấy mẫu», «Tra mã» và trình sửa luồng vẫn dùng được: sửa trên máy, không lưu.
- Kho: dải chữ đầu trang. Không có «Lấy về», «Cài gói», «Cài từ tệp», «Tin cậy nhà phát hành», «Huỷ hẹn», «Quay lại», «Gỡ», nút nâng cấp trong `Compare`, «Làm mới», công tắc nguồn, hay biểu mẫu thêm nguồn. Còn tìm, xem, so sánh.

**Máy đang chạy** (D18). `scripts/upgrade-roles.sh` làm các việc sau, việc nào đã có thì bỏ qua:
- đăng nhập `kcadm` như `upgrade-guest.sh`;
- tạo vai `designer-bo` nếu chưa có;
- với mỗi người dùng mang `designer-bo` trong `$REALM_FILE`: tạo người dùng nếu chưa có, bằng JSON qua stdin (mật khẩu đi vào container bằng `-e DEMO_PW`), rồi gán vai.

*Sửa sau khi làm:* D18 và gạch đầu dòng trên ghi `-e DEMO_PW`, nhưng script đưa mật khẩu người dùng Bộ vào `kcadm create users -f -` qua stdin, trong JSON do `jq` dựng từ `$ENV.DEMO_USER_PASSWORD`, nên mật khẩu không vào môi trường của container; chỉ mật khẩu admin đi qua `-e KC_PW`.

Script in «Bộ/Sở roles already set up» khi không có gì để làm. README mục «Nâng cấp» ghi lệnh chạy tay, kể cả `ENV_FILE=.env.hcm` cho stack thử.

## 6. Hướng dẫn (việc 16)

Viết lại `docs/guides/them-quy-trinh.md` cho:
- vai Sở (`quantri`) và vai Bộ (`quantri.bo`);
- ba cột;
- nhập theo mã, đọc từ tài liệu;
- trình sửa luồng, nhánh, ngân sách giờ;
- giấy mẫu, chạy thử;
- xem trước hai màn;
- xuất bản và bản đồ phường;
- kiểm hồ sơ thật;
- giới hạn.

Hai tiêu đề `## Nhập theo mã thủ tục` và `## Đọc từ tài liệu` giữ nguyên chữ vì README (dòng 117, 131) trỏ tới. Ví dụ mở đầu giữ thủ tục có dữ liệu; mục giới hạn nói thật rằng 2.000635 chưa có dữ liệu (M06). README cập nhật bảng tài khoản, mục «Hạn chế đã biết» và dòng mô tả hướng dẫn; `docs/architecture.md` cập nhật các chỗ nói «vai `designer`».

## 7. Ngoài phạm vi

- Dữ liệu 2.000635 (M06).
- Đa giác ranh giới phường.
- Chọn tập phường nhận riêng cho một gói.
- Bộ xuất bản lớp quốc gia.
- Sửa `compose*.yml`, CI, `Dockerfile`, `deploy-prod.sh`.
- Chạy bất cứ thứ gì trên `gx10`.
- Cho khung xem trước nhận thao tác.
- Đổi tên vai `designer`.

## 8. Rủi ro, hạn chế và chỗ khảo sát sai

- **`gx10` chưa có tài khoản Bộ** cho tới khi có người chạy `./scripts/upgrade-roles.sh` trên máy đó (D18). README và CHANGELOG ghi bước «Nâng cấp:».
- **Vai Bộ không có lớp quốc gia thật.** Bộ chỉ xem và chạy thử. Lớp quốc gia vẫn đi qua nguồn quốc gia (`nationalSource.js`). Ghi ở README «Hạn chế đã biết».
- **Bộ không chạy thử được một thủ tục mới chưa lưu lần nào.** Bản nháp chỉ có luồng mặc định sau lần lưu đầu (kế hoạch Đợt 3, vấn đề 8), mà Bộ không lưu được. Bộ chạy thử được mọi thủ tục đã có hàng.
- **Token đã cấp** giữ vai cũ cho tới khi hết hạn hoặc đăng nhập lại.
- **Chỗ khảo sát sai:**
  - `/public/areas` có sáu chỗ dùng chứ không phải hai (thêm `SupportBar.js`, `can-bo/page.js`, `ho-so/page.js`, `elderly/FilingFlow.js`), và cả sáu đều chịu được trường thêm;
  - `fee` và `days` ở `thu-tuc/page.js:33-34` chứ không phải dòng 28-29;
  - nhãn `designer` trong theme đã là «Quản trị nghiệp vụ (Sở)».
