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
# M06: dữ liệu pháp lý và Nguồn quốc gia

Ngày 2026-11-10. Thuộc M06 «Dữ liệu pháp lý và Nguồn quốc gia» của kế hoạch (`idea/ke-hoach/`, 12 việc). Nối tiếp M05 ([Xưởng dịch vụ](2026-11-10-xuong-ban-do-design.md)); M07 (luật theo thời gian, AI soạn cập nhật) sẽ dùng lại dữ liệu và bảng đối chiếu của M06.

## 1. Mục tiêu

Mọi con số và đoạn trích trên sân khấu có nguồn chính thức mà ai cũng bấm ra kiểm được, và chỗ nào chưa chắc thì hệ thống nói thẳng. «Hoàn hảo» ở đây không phải là dữ liệu nhiều nhất mà là dữ liệu **truy được nguồn**: ban giám khảo hỏi «con số này lấy ở đâu» thì màn hình trả lời được trong một lần bấm.

Chưa có người có chuyên môn pháp lý rà dữ liệu (việc C8 còn mở). Đội đã chấp nhận để nhãn **«chưa có người rà»** hiện trên màn hình trình diễn cho tới khi có người rà thật. M06 không giả vờ đã được thẩm định.

### Nguyên tắc dữ liệu

1. Chỉ chép nguyên văn từ văn bản chính thức. Không viết từ trí nhớ, không dùng trang tổng hợp làm căn cứ.
2. Mỗi giá trị gắn nguồn: văn bản, điều khoản, đường dẫn, ngày đọc, sha256 của tệp đã tải (khi có).
3. Khi các nguồn lệch nhau, ghi cả hai, không chọn bừa.
4. Chỗ không tìm thấy thì ghi «không tìm thấy», không điền số.

## 2. Những điều tra nguồn đã làm (10/11/2026) và hệ quả

Báo cáo gốc nằm trong `.superpowers/m06/research/` (không commit; tệp tải về có sha256 trong từng `REPORT.md`). Điều tra thay đổi một số giả định của ý tưởng ban đầu:

| # | Phát hiện | Hệ quả |
|---|---|---|
| F1 | Luật Hộ tịch **03/2026/QH16** có 30 điều, 4 chương, thông qua 23/4/2026, hiệu lực **01/3/2027**, toàn văn lấy từ Công báo số 285 (PDF có lớp chữ). Bản trên `vanban.chinhphu.vn` là ảnh quét | Nạp từ bản Công báo. Ghi rõ nguồn là Công báo |
| F2 | Luật mới **không có điều riêng về trích lục** (cụm «trích lục» xuất hiện 0 lần). Điều 29.4.c giao Chính phủ quy định cấp bản sao giấy tờ hộ tịch; nghị định hướng dẫn **chưa ban hành** (Bộ Tư pháp phải trình trước 30/11/2026, theo nguồn thứ cấp) | Cảnh «Luật đổi, thủ tục trích lục đổi theo» không đứng được bằng luật. Điều luật mới ảnh hưởng tới các thủ tục khác: Điều 3.3 thay quy tắc «sau 15 giờ» của Điều 5.3 Luật 2014 bằng «trong 24 giờ», Điều 8.1 bỏ ràng buộc nơi cư trú. Bảng đối chiếu ghi trích lục là «cần xác minh, chờ nghị định» |
| F3 | Hệ thống **không lọc luật theo ngày hiệu lực** (`api.laws.effective_from` chỉ để in ra). Nạp luật có hiệu lực 2027 như hiện nay thì trợ lý trích nó ngay hôm nay | Phải thêm chốt chặn theo ngày trước khi nạp (D2) |
| F4 | Thủ tục **2.000635** có tên chính thức «Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh». **8.000 đồng là phí khai thác thông tin cơ sở dữ liệu hộ tịch** (TT 281/2016/TT-BTC Điều 4), không phải lệ phí của HĐND; NQ 18/2026 của HĐND TP.HCM không có dòng trích lục | Căn cứ phí là TT 281, không phải NQ 18. Phải nạp TT 281 |
| F5 | Câu «miễn cho gia đình có công, hộ nghèo, người khuyết tật» chỉ có trên Cổng dịch vụ công cũ. Bản công bố của Bộ (QĐ 85/QĐ-BTP) và Cổng mới không có. Căn cứ pháp lý của việc miễn phí bản sao chưa tìm thấy | Không đưa câu miễn vào dữ liệu thủ tục. Ghi trong «Cần xác minh» và trên bảng bằng chứng là «các nguồn lệch nhau» |
| F6 | Cổng dịch vụ công cũ và mới **không khớp nhau** (thời hạn, phí, cơ quan thực hiện, giấy tờ). Cả hai không có API hay bản tải xuống có tài liệu; điều khoản cấm «sao chép trái phép... toàn bộ thông điệp dữ liệu». Văn bản pháp luật và hành chính không thuộc đối tượng bảo hộ quyền tác giả (Luật SHTT Điều 15 khoản 2). Đây là suy luận rủi ro, không phải tư vấn pháp lý | Không viết script quét Cổng để nạp hàng loạt. Giá trị thủ tục chỉ lấy từ văn bản công bố; Cổng chỉ để đối chiếu |
| F7 | **TP.HCM** có quy trình nội bộ chính thức: **QĐ 3424/QĐ-UBND ngày 25/12/2025**, 201 quy trình (53 cấp xã, trong đó 33 hộ tịch), đủ năm mã demo. 2.000635 là 7 bước, **8 giờ làm việc** (Một cửa 1 giờ, Lãnh đạo phòng 0,5 giờ, Công chức tư pháp-hộ tịch 4 giờ, Lãnh đạo phòng 0,5 giờ, Lãnh đạo UBND xã 1 giờ, Văn thư 1 giờ, trả kết quả). Có thêm nhánh Sở Tư pháp | Dữ liệu thật cho hồi ① và hồi mở đầu. Tệp gốc là 201 tệp Word trong gói .rar, không có bản ký số cho từng quy trình |
| F8 | **Đồng Nai không có quy trình nội bộ hộ tịch cấp xã** đã tìm thấy: QĐ 2151 (24/6/2025) và QĐ 390 (29/01/2026) chỉ công bố danh mục; QĐ 1232 và 1292 chỉ có công chứng, đấu giá... không có hộ tịch. Đồng Nai không có nghị quyết lệ phí riêng cho trích lục (NQ 11/2023 không có dòng này) | Không có «Đồng Nai cho Thẩm định 6 giờ». Hồi ⑤ để cán bộ Đồng Nai tự sửa số giờ ngay trên màn hình (đúng ý «cài gói TP.HCM, sửa số giờ»). Bảng so sánh các tỉnh ghi «không tìm thấy văn bản» ở hàng Đồng Nai |

## 3. Phạm vi

### Làm

| # | Hạng mục | Việc kế hoạch |
|---|---|---|
| A | Chốt chặn hiệu lực theo ngày cho luật | (nền cho 6, 7) |
| B | Nạp Luật Hộ tịch 03/2026/QH16 (đủ 30 điều), TT 281/2016/TT-BTC, TT 85/2019/TT-BTC (phần liên quan phí trích lục) | 6 |
| C | Dữ liệu thủ tục 2.000635: thủ tục chỉ-quốc-gia, ảnh chụp tra mã, gói quốc gia ký được từ Nguồn quốc gia | 2, 3 |
| D | Bảng đối chiếu Luật Hộ tịch 2014 → 2026 làm tay, kiểm bằng test | 7, 8 |
| E | Dữ liệu quy trình nội bộ TP.HCM (QĐ 3424, 53 quy trình cấp xã) và bảng so sánh các tỉnh cho 2.000635 | 1, 4, 10 |
| F | Sổ bằng chứng (`evidence.json`) và trang **`/nguon`** hiện bằng chứng, đối chiếu, so sánh và danh sách «cần xác minh» | 11 |
| G | Danh sách câu hỏi cho người có chuyên môn (`docs/du-lieu-can-xac-minh.md`) | 9 |
| H | Khai báo nguồn và giấy phép; README, CHANGELOG, `app/data/README.md`, `COPYRIGHT.md`, hướng dẫn | 12 |
| I | Khối e2e M06 trong `scripts/e2e.sh`, chạy trên stack `hcm` | tiêu chí xong |

### Không làm

- Script quét Cổng dịch vụ công để nạp mọi thủ tục cấp xã (F6). Việc 4 của kế hoạch được thay bằng E: nạp **toàn bộ quy trình nội bộ hộ tịch cấp xã của TP.HCM** từ một quyết định chính thức, đúng lĩnh vực mà Luật Hộ tịch 2026 tác động.
- Dữ liệu quy trình nội bộ Đồng Nai (F8): không bịa. Nếu sau này có văn bản thì thêm một hàng dữ liệu.
- Nhận dạng chữ trên bản quét (máy không có OCR): các bản quét chỉ ghi vào sổ bằng chứng là «bản quét, không có lớp chữ».
- Máy du hành thời gian, «Xem như ngày», AI soạn bản cập nhật, màn hình duyệt (M07). M06 chỉ thêm chốt chặn theo **ngày hôm nay**, đủ để không trích luật chưa có hiệu lực.
- Đổi quy trình Flowable, đổi cấu hình triển khai của Nguồn quốc gia trên `gx10`, thêm thư viện, đổi Dockerfile, compose hay CI.
- Người rà pháp lý. M06 không ghi «đã thẩm định» ở bất kỳ đâu.

## 4. Quyết định thiết kế

| # | Câu hỏi | Quyết định | Vì sao / chi phí nếu sai |
|---|---|---|---|
| D1 | Luật chưa hiệu lực nằm ở đâu | Nạp vào `app/data/laws/` như mọi luật, với `effectiveFrom: 2027-03-01`, kèm chốt chặn D2 | M07 cần luật nằm trong kho với khoảng hiệu lực. Một thư mục riêng sẽ buộc M07 chuyển lại |
| D2 | Chốt chặn hiệu lực | Hàm thuần `inForce(law, today)`, `today` là ngày theo giờ Việt Nam. Dùng ở ba chỗ: (1) `rag.retrieve` bỏ đoạn của điều luật có luật chưa hiệu lực; (2) `GET /api/designer/articles` không liệt kê điều của luật chưa hiệu lực; (3) `citationStatus` thêm trạng thái `pending` («chưa có hiệu lực») và Kho coi nó là căn cứ chưa dùng được. Không thêm migration, vì lọc ở mã (`match_chunks` đã lấy dư gấp ba lần) và vì M07 sẽ đổi `today` thành tham số «xem như ngày». Trang `/id/law/...` vẫn mở được điều luật chưa hiệu lực và ghi `validFrom` | Test: nạp luật tương lai thì trợ lý, bộ chọn và `citationStatus` đều không dùng nó. Nếu sai, trợ lý trích luật 2027 vào hôm nay |
| D3 | Luật 2026 nạp đủ hay chỉ vài điều | Đủ 30 điều, nguyên văn Công báo | M07 quét toàn luật để tìm tác động. Quy ước cũ «chỉ điều được trích» dành cho luật chưa có nhu cầu khác |
| D4 | Nguồn chính thức cho từng văn bản | Luật 2026: Công báo số 285. TT 281 và TT 85/2019: Công báo. Quy trình nội bộ HCM: tệp đính kèm trên `vpub.hochiminhcity.gov.vn`, nơi Điều 1 của QĐ ghi sẽ đăng. Tệp tải về có sha256 ghi trong sổ bằng chứng | Chân trang của VPUB yêu cầu «ghi rõ nguồn» khi phát hành lại; ghi nguồn đúng yêu cầu đó |
| D5 | 2.000635 nằm ở đâu | `app/data/national/services/2.000635.jsonld` là bản gốc chỉ-quốc-gia (không nằm trong `services/`, nên `seed` không xuất bản đại trà và hồi ① vẫn tạo ra nó trên sân khấu). `app/data/snapshots/services/2.000635.jsonld` là bản chép bằng `jq` cho tra mã khi stack không có Nguồn quốc gia. `nationalSource` đọc `services/` trước, rồi `national/services/`, và `releases.json` thêm một bản phát hành 2.000635. Test chống lệch mở rộng sang thư mục mới | Khớp hồi ① «cài lớp quốc gia từ Nguồn quốc gia». Nếu đặt vào `services/` thì máy chủ tự xuất bản và hồi ① mất ý nghĩa |
| D6 | Nội dung 2.000635 | Tên và mã theo Cổng cũ. Thời hạn: «ngay trong ngày; nhận sau 15 giờ mà chưa giải quyết được ngay thì trả trong ngày làm việc tiếp theo», với căn cứ Điều 5 Luật 2014 (như các thủ tục khai sinh, kết hôn đang làm). Phí 8.000 đồng ghi là **phí khai thác thông tin cơ sở dữ liệu hộ tịch**, căn cứ TT 281 Điều 4. Giấy tờ theo danh sách của Cổng cũ, bỏ «Chứng minh nhân dân» như các thủ tục khác. Không có câu miễn phí (F5). Mọi con số trong mô tả phải có trong điều luật được trích, theo quy tắc của `seed.test.js`, và M06 chạy đúng quy tắc đó cho cả hai thư mục mới | Số nào không có trong điều luật thì không vào dữ liệu |
| D7 | Cơ quan thực hiện và phạm vi | Dữ liệu chỉ ghi điều có trong quyết định công bố hoặc điều luật được trích. «Cơ quan quản lý CSDL hộ tịch điện tử» và nhãn «cấp xã» không nhất quán giữa các nguồn (F4 báo cáo): để sổ bằng chứng ghi «các nguồn lệch nhau» chứ không chọn. `x:jurisdiction` đặt **`noi-cu-tru`** (hồ sơ đi tới phường nơi cư trú, nơi chắc chắn tiếp nhận được) và ghi «cần xác minh» trong sổ bằng chứng, vì điều luật cho phép nộp ở nơi khác (Luật 2014 Điều 7, 63, 64) chưa có trong `laws/` và bản gốc là ảnh quét. Khi có người rà và có văn bản, đổi sang `bat-ky` | Đặt `bat-ky` sai thì hồ sơ đi nhầm phường; `noi-cu-tru` chỉ làm người dân phải nộp ở phường mình, an toàn hơn |
| D8 | Bảng đối chiếu 2014→2026 | `app/data/crosswalk/luat-ho-tich-2014-2026.json`, làm tay từ báo cáo điều tra: mỗi hàng có điều 2014, điều 2026 (hoặc rỗng), tính chất thay đổi (`giu-nguyen`, `doi-thoi-han`, `doi-noi-dung`, `bo`, `gop`, `cho-nghi-dinh`), độ tin cậy, đoạn trích hai phía. Test: mọi điều được nhắc tồn tại trong `laws/`, mọi đoạn trích là một đoạn con nguyên văn của điều luật đó. Hàng trích lục ghi `cho-nghi-dinh` và «cần xác minh». Bảng này sau đó là đáp án để M07 đo AI ghép luật | Đoạn trích lệch từng chữ là lỗi kiểm được |
| D9 | Dữ liệu quy trình nội bộ | `app/data/qtnb/hcm-3424.json` sinh bằng `scripts/build-qtnb.py` (Python chuẩn, không phụ thuộc mới) từ thư mục tệp Word đã giải nén. **Phạm vi:** toàn bộ 53 quy trình cấp xã của QĐ 3424 (hộ tịch 33, chứng thực 12, phổ biến giáo dục pháp luật 5, nuôi con nuôi 3) cộng 2 quy trình dùng chung cấp tỉnh/xã, trong đó có 2.000635; thiếu mã nào trong năm mã demo thì script báo lỗi. **Hình dạng:** mỗi quy trình có số thứ tự trong QĐ, tên, mã nếu có, hình thức, thời hạn nguyên văn, phí nguyên văn, tên tệp gốc và `branches`: danh sách nhánh `{ten, steps}` (quy trình một nhánh có đúng một phần tử, `ten: null`; 2.000635 có nhánh «cấp xã» và nhánh «Sở Tư pháp»; 2.000815 có ba nhánh theo ủy quyền). Mỗi bước có nội dung, trách nhiệm, thời gian nguyên văn và `hours` (số, hoặc `null` khi là «theo Giấy hẹn» hay tính bằng ngày). `totalHours` của một nhánh là tổng các `hours` là số, có cờ `computed: true` vì ta tự cộng và `note` nêu bước không có giờ; quy trình tính bằng ngày thì `totalHours: null` và có `totalDays` tương tự. Lệnh tải gói, sha256 và giải nén ghi trong `app/data/README.md`. Test kiểm hình dạng, không kiểm tệp gốc (tệp gốc không vào kho) | Tệp gốc 21 MB không đưa vào repo |
| D10 | So sánh các tỉnh | `app/data/qtnb/2.000635-cac-tinh.json`: mỗi tỉnh một mục gồm số hiệu, ngày, đường dẫn, ngày đọc, sha256, ban hành trước hay sau 01/7/2025, các bước nguyên văn, tổng giờ (ghi rõ nếu do ta cộng). TP.HCM lấy từ D9 (nhánh cấp xã làm nhánh chuẩn để so; nhánh Sở Tư pháp ghi riêng); Huế (QĐ 1367, trước 01/7/2025, chỉ để so hình dạng); thêm tỉnh nào điều tra bổ sung tìm được. Đồng Nai là một hàng «không tìm thấy văn bản» | Nói thật số tỉnh có dữ liệu |
| D11 | Sổ bằng chứng | `app/data/evidence/evidence.json`: danh sách tài liệu (số hiệu, cơ quan, đường dẫn, ngày đọc, sha256 hoặc null, có lớp chữ hay không) và danh sách **khẳng định** (mã thủ tục hoặc điều luật, trường, giá trị, nguồn kèm đoạn trích, các giá trị lệch nếu có, **mức kiểm** thuộc `khop-van-ban-goc`, `cac-nguon-lech-nhau`, `chua-doi-chieu-duoc`, ghi chú). Test: tài liệu được nhắc tồn tại, sha256 hợp lệ, đoạn trích nguồn kiểu điều luật là đoạn con của điều luật đó, khẳng định có giá trị lệch thì mức kiểm không được là `khop-van-ban-goc` | Không có mức nào tên «đã thẩm định» |
| D12 | Trang `/nguon` | Công khai, không cần đăng nhập, dữ liệu qua `GET /public/evidence` (máy chủ nạp và kiểm các tệp D8–D11 một lần lúc khởi động, sai hình dạng thì không khởi động). Bốn phần: Bằng chứng, Đối chiếu Luật 2014→2026, Quy trình nội bộ các tỉnh, Cần xác minh. Dải chữ ở đầu: «Chưa có người có chuyên môn pháp lý rà dữ liệu này.» Mỗi mục có chip mức kiểm. Làm theo `DESIGN.md` (cập nhật nó trước), bảng có tiêu đề, bốn trạng thái, 44px dưới 1024px, kiểm bằng trình duyệt thật ở 1280 và 390px | Bảng bằng chứng mở đầu của kịch bản nằm ở đây |
| D13 | Nhãn trên màn hình khác | Giữ nhãn «chưa thẩm định, không chữ ký» ở dòng tra mã của Xưởng (đã có). Thêm chip «Chưa có hiệu lực» cho căn cứ ở Kho và Xưởng khi `citationStatus` trả `pending`. Không thêm nhãn nào vào câu trả lời của trợ lý (đã có Căn cứ) | Tránh làm rối màn trình diễn |
| D14 | Cập nhật tài liệu cũ | `app/data/README.md` (bảng luật, mục ảnh chụp, «Cần xác minh»), README (dòng 2.000635 chưa có dữ liệu), `docs/guides/them-quy-trinh.md` (ví dụ mã 2.000635), CHANGELOG, `COPYRIGHT.md` (hàng dữ liệu mới, nguồn, ngày đọc), `REUSE.toml` nếu cần | Mục PoF 6 và 2 |
| D15 | Danh sách «cần xác minh» | `docs/du-lieu-can-xac-minh.md` gom các điểm mà chỉ người có chuyên môn trả lời được (phí hay lệ phí và câu miễn; cơ quan thực hiện; nghị định hướng dẫn; số phận NĐ 123/2015 và NĐ 120/2025 sau 01/3/2027; QĐ 163/QĐ-BTP; quy trình Đồng Nai; hiệu lực của QĐ 3424; ...), mỗi điểm một câu hỏi ngắn kèm nguồn, để đội mang đi hỏi Sở Tư pháp hay cán bộ hộ tịch phường | Việc 9 của kế hoạch |
| D16 | e2e | Khối «M06» trong `scripts/e2e.sh` (xem mục 6). Chạy hai lần trên stack `hcm` ở nhánh làm việc, nhận các lỗi môi trường đã biết của hcm | Người yêu cầu chạy e2e M06 |
| D17 | `pending` ở Kho và Xưởng | `pending` chỉ **cảnh báo**, không chặn. Kho hiện thêm chip «Có căn cứ chưa có hiệu lực» riêng, không gộp vào `legalOk` (vốn nghĩa là «không có điều bị thay thế»), và gói vẫn cài được vì M07 cho tỉnh chuẩn bị gói có hiệu lực từ ngày sau. Xưởng hiện dòng cảnh báo «Căn cứ chưa có hiệu lực» ở ô căn cứ và ở bước kiểm trước xuất bản, nhưng không khoá nút xuất bản. Riêng dữ liệu `services/` và các ảnh chụp: test cấm cite điều luật chưa hiệu lực | Chặn ở đây sẽ phải gỡ lại ở M07 |
| D18 | Nguồn của mục «Cần xác minh» | Danh sách nằm trong `evidence.json` (mảng `verify`: `id`, câu hỏi, lý do, nguồn). `docs/du-lieu-can-xac-minh.md` là bản người đọc, và test báo lỗi nếu một `id` trong `verify` không có mặt trong tài liệu, để hai bản không lệch | Một nguồn duy nhất, một bản chép được kiểm |
| D19 | Dữ liệu quy trình nội bộ chỉ để hiển thị | `qtnb/*.json` **không** điều khiển Xưởng, luồng Flowable hay `defaultFlow`: nó chỉ hiện ở `/nguon` làm bằng chứng và bảng so sánh. Việc dựng luồng từ quy trình nội bộ thật (hồi ①) vẫn đi qua trình đọc tài liệu của M05; M06 không đổi mã Xưởng ngoài cảnh báo `pending` ở D17 | Phạm vi M06 là dữ liệu và bằng chứng |
| D20 | JSON-LD và đồ thị | Điều luật trong `/id/law/...` thêm `validFrom` (ngày hiệu lực của luật; dùng khoá `validFrom` của schema.org vào ngữ cảnh JSON-LD hiện có). `/id/graph.jsonld` là bản xuất dữ liệu nên vẫn liệt kê mọi điều, kể cả điều chưa hiệu lực, và mỗi điều mang `validFrom` | Người xem dữ liệu máy đọc thấy ngày hiệu lực |
| D21 | Phát hành 2.000635 | Thêm một bản phát hành vào `releases.json`: `version 1.0.0`, `effectiveFrom 2026-11-01` (như 2.000815). `releases-2.json` giữ nguyên trừ khi `scripts/test-federation.sh` buộc phải đổi | Giữ demo nâng cấp hiện có |

## 5. Tiêu chí xong

1. `inForce` và ba chỗ dùng nó có test: luật 2027 nạp vào kho mà trợ lý, bộ chọn Xưởng và `citationStatus` không dùng nó hôm nay; dùng lại được khi `today` ≥ 2027-03-01 (test với ngày giả).
2. `laws/` có Luật Hộ tịch 2026 (30 điều, đúng số điều và đúng nguyên văn Công báo theo kiểm cấu trúc), TT 281 và TT 85/2019, mỗi tệp có `sourceUrl`, `checkedAt`, `effectiveFrom`.
3. Tra mã 2.000635 ở Xưởng trên stack không có Nguồn quốc gia trả ảnh chụp: tên, phí 8.000, thời hạn, giấy tờ, căn cứ đều `ok`. Nguồn quốc gia dựng được gói ký 2.000635 và Kho cài được.
4. Bảng đối chiếu đủ sáu điều Luật 2014 đang được trích (5, 11, 13, 16, 17, 18) và các hàng của Điều 3.3, 8.1, 12 của Luật 2026, qua test nguyên văn.
5. `qtnb/hcm-3424.json` đủ 53 quy trình cấp xã và 2 quy trình dùng chung của QĐ 3424, có cả năm mã demo; nhánh cấp xã của 2.000635 có đúng 7 bước và `totalHours` 8 (bước 7 «theo Giấy hẹn» không có giờ).
6. `/public/evidence` và trang `/nguon` chạy; trang qua checklist `DESIGN.md` và kiểm tra trình duyệt thật.
7. `npm test`, `npm run lint`, `uvx reuse lint` xanh; CI xanh; `e2e.sh` khối M06 `ok` hai lần trên hcm.
8. Danh sách «cần xác minh» và mọi tài liệu cập nhật ở D14 đã viết.

## 6. Khối e2e M06 (trên stack hcm)

- `GET /public/evidence` trả 200, có khẳng định cho 2.000635 và có luật 2026.
- `GET /id/law/luat-ho-tich-2026/dieu-3` trả điều luật với `validFrom` 2027-03-01.
- `POST /public/ask` với câu hỏi về Luật Hộ tịch mới: không có trích dẫn nào trỏ tới `luat-ho-tich-2026`.
- `GET /api/designer/articles` (vai Sở) không liệt kê điều của Luật 2026.
- `GET /api/designer/lookup/2.000635` trả ảnh chụp, phí 8.000, mọi căn cứ `ok`.
- Trang `/nguon` mở được (thêm vào vòng kiểm trang).
- Lỗi môi trường hcm đã biết được chấp nhận như các đợt trước (chứng thư OpenBao bị thu hồi, khách trả 503, `speech`, thiếu `api.support_requests`).

## 7. Rủi ro và giới hạn nói thẳng

- Không có người rà: nhãn «chưa có người rà» ở khắp nơi, và `docs/du-lieu-can-xac-minh.md` là việc phải làm tiếp.
- Cổng dịch vụ công cũ và mới không khớp nhau; bản công bố QĐ 163/QĐ-BTP (16/01/2026) chưa lấy được toàn văn, nên giá trị 2.000635 lấy từ văn bản đã đọc được (QĐ 85, Cổng cũ, TT 281).
- QĐ 3424 của TP.HCM là tệp Word không số, không ngày và không có chữ ký riêng; chỉ có PDF quyết định là ký số. VPUB chỉ là nơi đăng, không phải Công báo, nên chưa loại trừ được quyết định mới hơn chưa đăng.
- Một số PDF tải từ `g7.cdnchinhphu.vn` không xác thực được chữ ký số (chuỗi chứng chỉ thiếu); dữ liệu lấy từ bản Công báo khác khi có.
- Chốt chặn hiệu lực dùng ngày hệ thống theo giờ Việt Nam; M07 đổi thành ngày «xem như».
- Đồng Nai là «thành phố Đồng Nai» từ 30/4/2026 theo kết quả tìm kiếm chưa đối chiếu văn bản gốc; M06 giữ tên instance như hiện có.

## 8. Việc để người xây tự quyết

Tên trường mới trong JSON, thứ tự cột các bảng, cách chia tệp mã, văn bản chữ của chip, cách đặt tên test, cách tách commit. Với mỗi tệp dữ liệu, người xây tự chọn công cụ trích (`pdftotext`, `python3`) miễn là kết quả giữ nguyên văn và lệnh tái tạo chạy được như viết trong `app/data/README.md`.
