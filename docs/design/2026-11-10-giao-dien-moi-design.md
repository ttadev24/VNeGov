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
# M11: lột xác giao diện VNeGov

Ngày 2026-11-10. Thuộc M11 Giao diện theo DESIGN.md. Chuẩn giao diện mới nằm ở [DESIGN.md](../../DESIGN.md) (viết lại cùng ngày). Lý do chọn thư viện nằm ở [ADR 0020](../adr/0020-giao-dien-moi.md). Mockup đã duyệt (ba màn: Tổng quan, Xưởng lúc xuất bản, Kiểm giấy ký số) là Artifact riêng tư https://claude.ai/artifact/5ZS92iC183fGU2vbxxag8k; PR 1 chép tệp HTML của nó vào `docs/design/mockup/giao-dien-moi.html` để người không mở được link vẫn xem được. Mockup v3 (cổng ở trang `/` và các điểm nhấn của D24–D34, có chuyển động) được duyệt cùng ngày: https://claude.ai/artifact/C2NNdfduhdbGLiPxoSoL8U, bản chép ở `docs/design/mockup/diem-nhan.html`.

## 1. Vì sao làm lại

Giao diện hiện tại trông rẻ, giống template, rối, nhiều chữ, mỗi trang một kiểu và không có khoảnh khắc nào để giám khảo nhớ. Đọc mã thì thấy nguyên nhân gốc là app **không chạy theo DESIGN.md**:

- `app/web/app/globals.css` (1.133 dòng) có hai bộ token song song: bộ cũ "giấy kem" với `--brand: #c2410c` (cam), nền `#fbf7f0`, bóng nâu, và bộ của DESIGN.md (đỏ `#c81e1e`).
- Tiêu đề dùng serif Fraunces (`app/web/app/layout.js`).
- Các thư viện DESIGN.md cũ liệt kê (font tiêu đề, bộ icon, Radix) chưa được cài.
- Cả app chỉ có khoảng 10 component dùng chung; mỗi màn tự viết kiểu, có nhiều màu ghi thẳng (con dấu `#b91c1c` trên `#fde047`).

Giám khảo xem repo và link demo ngày 7–9/12, rồi xem trên máy chiếu ngày 10/12. Giao diện phải kể được trục "thủ tục là gói ứng dụng có chữ ký số" ngay trong 10 giây đầu.

## 2. Mục tiêu, không làm, và điều coi là thất bại

**Mục tiêu**

1. Một ngôn ngữ thiết kế duy nhất cho mọi màn của `app/web` và theme đăng nhập Keycloak, viết trong DESIGN.md và chỉ dùng token của nó.
2. Trang `/` thành trang Tổng quan: người lần đầu mở hiểu VNeGov làm gì và đi tiếp theo vai của mình.
3. Bốn khoảnh khắc đáng nhớ (mục 5), mỗi cái gắn với một chức năng thật.
4. Đạt WCAG 2.2 AA, dùng tốt ở 390px, có chế độ người cao tuổi như hiện nay.

**Không làm**

- Không đổi API, dữ liệu hay luồng nghiệp vụ, trừ hai tuyến đọc mới `/public/instance` (D18) và `/public/status` (D34), và dấu trích dẫn của trợ lý (D30); D30 và D34 làm ở lát riêng. Logic ở `app/web/lib/*` và test của nó giữ nguyên; chỉ thay lớp trình bày.
- Không làm chế độ tối trong M11. Token đã sẵn để bật sau (DESIGN.md mục 8).
- Không làm Bảng điều hành (M10) hay trang MCP (M09); DESIGN.md chỉ để sẵn mẫu trang cho chúng.

**Coi là thất bại dù chạy được**

- Đỏ xuất hiện khắp nơi, hoặc một vùng có hơn một nút đỏ.
- Số liệu trên trang Tổng quan là số gõ tay thay vì đọc từ dữ liệu thật.
- Một màn còn mang kiểu cũ (kem, cam, Fraunces, nút lún), nên giám khảo thấy hai giao diện.
- Hiệu ứng làm chậm hoặc che việc chính, hoặc chạy khi người dùng đã bật giảm chuyển động.
- Hồi quy chức năng: e2e, smoke hay test đơn vị đang xanh mà chuyển đỏ.

## 3. Quyết định

D1–D9 do người dùng chốt trong buổi động não ngày 2026-11-10. D10–D23 là quyết định của người viết thiết kế; người dùng có thể bác. D24–D34 do người dùng chốt trong buổi thứ hai cùng ngày, sau khi xem PR 1; phần ghi "người viết" trong đó là quyết định của người viết. D35–D42 do người dùng chốt trong buổi rà thiết kế PR 2 cùng ngày, sau khi đối chiếu với mã và API thật; phần ghi "người viết" trong đó là quyết định của người viết. D43–D49 do người dùng chốt trong buổi rà thiết kế PR 3 cùng ngày; phần ghi "người viết" trong đó là quyết định của người viết.

| # | Câu hỏi | Quyết định | Vì sao / chi phí nếu sai |
|---|---|---|---|
| D1 | Mức thay đổi | Thay hẳn ngôn ngữ thiết kế, mọi màn | Người dùng chọn cả bốn vấn đề: rẻ, rối, không đồng bộ, thiếu điểm nhớ. Sửa từng chỗ không giải được vấn đề "không đồng bộ" |
| D2 | Hướng thẩm mỹ | "Công nghệ công sản cao cấp": đáng tin như cổng nhà nước tốt, tinh xảo như một sản phẩm phần mềm tốt. Nền sáng xám lạnh, chữ sắc, lưới chặt, viền mảnh | Hợp giám khảo kỹ thuật, máy chiếu phòng sáng và người cao tuổi |
| D3 | Màu nhận diện | Giữ đỏ `#c81e1e`, chỉ cho nút hành động chính, con dấu chữ ký và trạng thái quá hạn hoặc không hợp lệ. Bỏ kem, cam, gradient | Đỏ hiếm nên có trọng lượng; vẫn giữ bản sắc |
| D4 | Trang `/` | Trang Tổng quan mới; Hỏi đáp chuyển sang `/hoi-dap` | 10 giây đầu phải kể được câu chuyện gói thủ tục; Hỏi đáp làm trang chủ thì không kể được |
| D5 | Điều hướng | Sidebar chia bốn nhóm (Người dân, Xã phường, Sở và Bộ, Minh bạch) cộng thanh đỉnh có nhãn instance; trên điện thoại người dân có thanh dưới tối đa 4 mục | Khi demo liên thông, giám khảo luôn biết đang ở tỉnh nào |
| D6 | Khoảnh khắc đáng nhớ | Cả bốn: chuỗi tin cậy ký số, xuất bản thì cả nước nhận, sơ đồ đường đi của gói ở Tổng quan, Hỏi đáp toàn cảnh với nhân vật 3D | Mỗi cái gắn với một điểm khác biệt có thật của dự án |
| D7 | Công nghệ | CSS thuần với `@layer`, bộ component riêng ở `app/web/components/ui/`, Radix (MIT) cho hộp thoại, menu, tab, tooltip, accordion; Phosphor Icons (MIT) | Ít phụ thuộc, không thêm công cụ dựng, đúng quy tắc PoF. Chi tiết ở ADR 0020 |
| D8 | Chế độ tối | Làm giao diện sáng; mọi màu đi qua biến vai trò để bật tối sau | Máy chiếu và người cao tuổi hợp nền sáng |
| D9 | Cách duyệt | Duyệt mockup HTML ba màn trước, rồi mới sửa DESIGN.md và mã | Đã duyệt ngày 2026-11-10 |
| D10 | Font | Một họ Be Vietnam Pro (OFL, đã cài) cho cả tiêu đề và thân, JetBrains Mono (OFL) cho mã thủ tục, số hồ sơ, sha256. Bỏ Fraunces | Font được thiết kế cho dấu tiếng Việt; mono làm các chuỗi cần so từng ký tự dễ đọc. Chi phí: thêm khoảng 40 KB font mono |
| D11 | Bo góc | 8px cho nút, ô nhập, hàng bước; 12px cho thẻ; 16px cho hộp thoại và khung lớn; pill chỉ cho chip | Một hệ có quy tắc rõ, theo DESIGN.md mục 3 |
| D12 | Tên thang màu | Giữ tên `--brand-*`, `--ink-*`, `--success-*`, `--warning-*`, `--info-*`; đổi giá trị `--ink-*` sang xám lạnh; bỏ `--cream-*`, `--gradient-*`, `--press-*` | Khoảng 300 dòng đặc tả nghiệp vụ trong DESIGN.md (Đọc từ tài liệu, Xưởng, trang Nguồn) tham chiếu tên thang, nên vẫn đúng mà không phải viết lại |
| D13 | Con dấu | SVG của nhóm: vòng ngoài dày, vòng trong mảnh, chữ "CHỮ KÝ SỐ HỢP LỆ" và "VNeGov" trên vòng, dấu tích ở giữa. Chỉ dùng cho chữ ký hợp lệ; không dùng cho nhóm thủ tục hay bước | Giữ con dấu hiếm để nó có ý nghĩa. Không giống con dấu cơ quan thật (DESIGN.md mục 11) |
| D14 | Số liệu Tổng quan | Chỉ đọc từ tuyến công khai: `/public/instance` (D18), `/public/services`, `/public/areas`, `/packages/catalog.jsonld`, `/public/evidence`. Chỉ hiện số xã, phường của instance đang mở; tỉnh khác chỉ nhắc bằng chữ ("cài được qua liên thông"), không có số. Mục cuối là "Gói trong Kho": mỗi gói một hàng với mã, bản, người ký và ngày hiệu lực, lấy từ danh mục; không có cột giờ vì danh mục không ghi giờ ký từng gói. Không hiện số hồ sơ hay sự kiện của người dân | Không bịa số, không lộ dữ liệu cá nhân. Mockup có số 95 của Đồng Nai và dòng "cấp giấy cho hồ sơ"; cả hai bị bỏ |
| D15 | Đổi đường dẫn | `/hoi-dap` là trang Hỏi đáp; `/?cao-tuoi=1` chuyển sang `/hoi-dap?cao-tuoi=1` để mã QR đã in vẫn chạy | Không làm gãy QR người cao tuổi. Mọi liên kết, README và `docs/` trỏ `/` với nghĩa hỏi đáp phải sửa trong cùng PR |
| D16 | Bản đồ phường | Dùng lại `.ward-map` và `/public/areas` của M05 Đợt 4, chỉ đổi kiểu; chấm sáng lan từ tâm thành phố; Côn Đảo ở ô phụ như thiết kế Đợt 4 | Không viết lại logic đã có test |
| D18 | Instance trên web | Tuyến công khai chỉ đọc `GET /public/instance` trả `id`, `code` (mã ngắn hiện trên nhãn: biến môi trường mới `INSTANCE_SHORT_CODE`, mặc định lấy từ `id` viết hoa), `place` và `wardCount`, đọc từ `app/server/instance.js` và bảng phường; giới hạn tần suất như các tuyến `/public` khác | Web hiện không biết mình chạy ở instance nào, nên nhãn tỉnh (D5) cần tuyến này. Chi phí: một tuyến và một test |
| D19 | Bước cuối khi xuất bản | Là một câu nói thẳng, không phải kiểm tra: "Các instance liên thông thấy bản mới ở lần đọc danh mục kế tiếp." Không giả lập việc tỉnh kia đã nhận | Máy xuất bản không nhận tín hiệu nào từ tỉnh kia; nói khác đi là bịa |
| D20 | Ô tìm kiếm | Lọc ngay trong trình duyệt trên `/public/services` (mã, tên thủ tục) và danh sách trang của sidebar; kết quả hiện trong một danh sách thả xuống (Radix Popover), Enter mở kết quả đầu; không có trang kết quả, không tuyến mới | Đủ cho demo và người dân; tìm điều luật đã có ở Hỏi đáp |
| D21 | "Dữ liệu mở" | Không có mục riêng: trang Đồ thị liên kết (`/do-thi`) đã có nút tải toàn bộ dữ liệu mở JSON-LD. (Bản đầu ghi "mở `/id`", nhưng `/id` không có trang gốc, chỉ có trang thực thể `/id/<loại>/<mã>`; sửa khi làm PR 1) | Không thêm trang, không có liên kết hỏng |
| D22 | CSS cũ trong lúc chuyển | Đặt CSS cũ vào lớp `legacy` đứng trước `base`: `@layer reset, tokens, legacy, base, components, screens;`. Màn đã làm lại dùng lớp mới nên thắng các luật phần tử cũ (`button`, `input`, `h1`–`h3`, `main > *`) | Để ở lớp cuối thì CSS cũ đè lên component mới ngay từ Shell của PR 1 |
| D23 | Máy demo trong lúc chuyển | Các PR M11 merge vào `main` lần lượt, nhưng `prod` (máy demo) giữ giao diện cũ; chỉ promote một lần sau PR 7. Module khác cần lên `prod` sớm thì nhóm chọn đợi, hoặc chấp nhận nửa cũ nửa mới | Người dùng chốt ngày 2026-11-10: không để ai thấy giao diện nửa vời |
| D24 | Đẩy mạnh đến đâu | Giữ hướng D2 và D3; không đổi thẩm mỹ chung, dồn sức vào trang Tổng quan và các khoảnh khắc ký số | Nền tiết chế giữ được lòng tin và người cao tuổi; điểm nhớ nằm ở chỗ có chức năng thật |
| D25 | Hero Tổng quan | Tiêu đề, lede và hai nút ở trên; bên dưới là dải hành trình ngang rộng hết khung: Nguồn quốc gia → Xưởng của Sở → Ký số (con dấu đóng xuống) → Kho → bản đồ chấm xã, phường của instance sáng lan. Chạy một lần, có "Xem lại". Thay cho thẻ `.flow` dọc. Dưới 1024px thành danh sách dọc (người viết) | Cả trục "thủ tục là gói có chữ ký" nằm trong một hình |
| D26 | Dải theo gói nào | Một gói thật: gói trong `/packages/catalog.jsonld` có `x:effectiveFrom` muộn nhất mà không sau ngày đang xem, vì danh mục không ghi giờ ký (người viết). Mỗi trạm ghi dữ liệu thật của gói. Kho trống thì dải kể chuyện chung, không có con dấu (người viết) | Con dấu chỉ có nghĩa khi có chữ ký thật (DESIGN.md mục 2) |
| D27 | Khoảnh khắc xuất bản | Khung sân khấu: hộp thoại gần toàn màn trên bề mặt tối, chạy bốn bước, con dấu, bản đồ chấm lớn và bộ đếm, rồi câu D19 và nút "Mở trong Kho". Bước 1 đến 3 chờ máy chủ trả lời; lỗi thì hiện bước lỗi và lý do, không có con dấu (người viết) | Trên máy chiếu bản đồ trong cột Xưởng quá nhỏ |
| D28 | Bề mặt tối | `--stage-*` là ngôn ngữ của chữ ký số: khung xuất bản, thẻ kết quả `/v`, panel đăng nhập Keycloak. Dải Tổng quan vẫn sáng. Không phải chế độ tối | Người xem học được "tối là đã ký"; trang đầu không nặng |
| D29 | Trích dẫn ở Hỏi đáp | Số `[n]` sau câu; rê chuột hoặc focus thì thẻ nguồn và câu được trích cùng sáng; bấm thì tới thẻ. Câu trả lời không có dấu vẫn có thẻ đánh số | Giám khảo thấy câu nào dựa vào điều nào |
| D30 | Dấu trích dẫn của trợ lý | Đổi API trợ lý ở một lát backend riêng ngoài bảy PR: LLM chèn `[n]` theo thứ tự `citations`, máy chủ bỏ mọi dấu không khớp nguồn đã lấy; chạy lại `eval-assistant.sh`. Giao diện D29 chạy được trước khi lát này xong | Không trộn thay đổi hành vi AI vào PR giao diện |
| D31 | Trang `/` là cổng | Trang `/` vừa là Tổng quan vừa là cổng vào mọi ứng dụng: hero, dải hành trình (D25), bento ứng dụng (D33), trạng thái hệ thống (D34). Khối số liệu riêng bị bỏ, số liệu nằm trong các ô. Ý tưởng "một cổng vào" học từ một đội dự thi khác; không chép giao diện hay nội dung của họ | Một trang vừa kể chuyện vừa dẫn tới mọi thứ |
| D32 | Ai thấy gì | Mọi ô hiện cho mọi người, kể cả chưa đăng nhập, mỗi ô có chip vai; ô cần vai thì đi qua đăng nhập. Nhóm kỹ thuật chỉ có liên kết công khai (danh mục đã ký, GitHub, tài liệu, Keycloak); không có OpenBao, Flowable, cơ sở dữ liệu, kho tệp | Giám khảo thấy đủ hệ thống mà không phải có tài khoản; không mở thêm cổng hạ tầng |
| D33 | Bố cục ứng dụng | Bento ba hàng theo vai (Người dân; Cán bộ xã, Sở và Bộ; Minh bạch và kỹ thuật); ô chính của hàng to hơn; mỗi ô mang một số liệu thật hoặc nội dung sống (ô Hỏi đáp gõ được, ô Xưởng liệt kê ba gói mới nhất) | Khác hẳn lưới thẻ bằng nhau; mỗi ô chứng minh chức năng có thật |
| D34 | Trạng thái hệ thống | Tuyến công khai mới `GET /public/status`: máy chủ app hỏi từng dịch vụ nội bộ (hạn 2 giây, giữ kết quả 30 giây, giới hạn tần suất như các tuyến `/public`) và đọc trạng thái các nguồn liên thông đã bật từ `sources.js`; chỉ trả tên, `up`/`off`/`down`, giờ đọc danh mục và chữ ký hợp lệ, không trả địa chỉ, phiên bản hay lỗi. Dịch vụ tùy chọn đã tắt là `off` ("Không bật"), không tô đỏ. Làm ở lát backend riêng `feat/trang-thai-he-thong`; cách đọc nguồn liên thông là quyết định của người viết | Hệ thống thật đang chạy là bằng chứng mạnh; không lộ thông tin hạ tầng |
| D35 | Người cao tuổi ở trang `/` | Khi chế độ người cao tuổi đang bật, `/` chuyển sang `/hoi-dap`; `ELDERLY_PATHS` thành `/hoi-dap`, `/thu-tuc`, `/ho-so`. `/?cao-tuoi=…` được máy chủ trả 302 sang `/hoi-dap?cao-tuoi=…` trước khi JS chạy (người viết) | Cổng quá dày cho người cao tuổi; màn hỏi từng bước vẫn là trang đầu của họ. Mã QR đã in vẫn chạy |
| D36 | Trang cần vai | `Shell` không còn trả "Không tìm thấy trang" cho trang cần vai. Chưa đăng nhập: "Trang này dành cho <vai>. Đăng nhập để mở." và nút Đăng nhập, xong quay lại đúng trang. Đã đăng nhập mà thiếu vai: một câu nói tài khoản không có vai đó và liên kết về trang chủ. `nav.js` ghi vai cần có cho từng trang | Bento cho mọi người thấy mọi ứng dụng (D32), nên giấu trang không còn ý nghĩa; một chỗ sửa đúng cho cả ô bento, sidebar và liên kết sâu |
| D37 | Ô hỏi trên cổng | Gửi câu hỏi bằng `/hoi-dap?hoi=<câu>`; trang Hỏi đáp hỏi một lần rồi xoá tham số bằng `replaceState`, cắt ở 500 ký tự như hiện nay. Ở chế độ người cao tuổi chỉ điền sẵn câu hỏi vào màn đầu, không tự hỏi (người viết) | Chia sẻ được, test được; tuyến hỏi đã giới hạn tần suất |
| D38 | Dữ liệu dải hành trình | Không đổi API danh mục. Trạm Xưởng: tên đơn vị phát hành và thời hạn giải quyết từ `/public/services` (bỏ khi instance chưa cài gói); không có số bước. Trạm Ký số: "Ký bởi <đơn vị phát hành>" và sha256 ngắn | `catalog.jsonld` không có số bước, giờ làm việc hay tên người ký ngoài chuỗi PEM; thêm vào là đổi định dạng liên thông |
| D39 | Số liệu nặng | Ô Đồ thị liên kết không có số (đồ thị 397 KB, không thuộc D14). Ô Nguồn dữ liệu hiện số văn bản nguồn đã kiểm sha256 của `/public/evidence` (272 KB), tải khi trình duyệt rảnh sau khi phần đầu trang đã vẽ. Nén phản hồi của máy chủ là việc riêng, ghi thành issue | Máy chủ chưa nén; tải gần 670 KB để đếm hai số là quá nặng cho trang đầu trên điện thoại |
| D40 | Ghi chú ô Cập nhật luật | Chỉ hiện cho người có vai Sở hoặc Bộ, đọc `/api/law-updates` sau khi phần đầu trang đã vẽ; lỗi hay không có quyền thì ẩn. Người khác thấy một dòng mô tả cố định | Ngày hiệu lực của luật không có ở tuyến công khai nào |
| D41 | Nút phụ của hero | "Xem các thủ tục", mở `/thu-tuc` (công khai), thay cho "Xem Kho thủ tục" của mockup. "Kiểm chữ ký gói" ở chân dải vẫn mở Kho qua đăng nhập (D36) | Nút thứ hai ở trang đầu không được dẫn giám khảo chưa đăng nhập vào màn đăng nhập |
| D42 | Dải chạy mấy lần | Một lần mỗi phiên trình duyệt (`sessionStorage`); những lần sau hiện ngay trạng thái cuối; "Xem lại" luôn chạy | Cán bộ dùng `/` làm cổng nhiều lần mỗi ngày |
| D43 | Thẻ nguồn ở Hỏi đáp | Căn cứ là điều luật: thẻ tự đọc `/id/law/<luật>/<điều>?asOf=<ngày của câu trả lời>` (không phải ngày đang xem, để thẻ khớp câu trả lời; người viết), hiện khoảng 240 ký tự đầu của `text` với "Xem toàn văn" và chip hiệu lực theo bảng Law article validity của DESIGN.md. Đang tải hay đọc lỗi thì vẫn có nhãn và liên kết nhưng không có chip xanh. Căn cứ là thủ tục hoặc xã, phường: nhãn, chip loại ("Thủ tục", "Xã, phường") và liên kết. Không đổi API trợ lý | Trợ lý chỉ trả `id`, `uri`, `label`; tuyến `/id/law` công khai đã có tên, toàn văn và tình trạng theo ngày |
| D44 | Hỏi đáp khi chưa hỏi | Giữa khung hội thoại: tiêu đề "Hỏi về thủ tục", một câu dẫn, lời chào theo tên (không nghiêng), 3–4 câu hỏi mẫu là nút Secondary có icon Phosphor, bấm là hỏi. Bỏ "Lối tắt" và mọi emoji. Có câu hỏi rồi thì phần này nhường chỗ cho hội thoại | Sidebar và cổng đã có các lối tắt; DESIGN.md cấm emoji |
| D45 | Trang Thủ tục | Không có tab lọc (ô tìm ở thanh đỉnh D20 đã lọc theo mã, tên). Lưới 2 cột từ 1024px, 1 cột dưới đó; mỗi thẻ: mã mono, tên, chip lệ phí, thời hạn, nơi nộp, "Giấy tờ cần có (N)" trong `<details>`, nút Primary "Tạo hồ sơ" (chưa đăng nhập: "Dùng thử với tư cách khách" và liên kết Đăng nhập). Hộp khách trên lưới; form nộp mở trong trang như hiện nay. Tab lọc chỉ có khi danh mục từ 8 thủ tục | Danh mục hiện có 4 thủ tục; lọc 4 mục là thừa |
| D46 | Hồ sơ của tôi | Mỗi hồ sơ một hàng `.card-soft`: vòng tiến độ "x/y bước" (SVG, lấp một lần 600ms, đứng yên khi giảm chuyển động), tên, "Nộp ngày … · <phường>", ý kiến cán bộ; chip trạng thái và chip hạn theo `progress.clock.state` (thay `.stamp`), chip "Dữ liệu thử" cho khách; "Xem tiến độ" mở đường đi tại chỗ. Hồ sơ cần bổ sung xếp đầu, viền 2px `--warning-600`, "Bổ sung hồ sơ" là Primary. "Giấy tờ đã cấp" vẽ thành thẻ | `/requests` đã trả các bước và đồng hồ hạn; không đổi API |
| D47 | Chế độ người cao tuổi | Giữ nguyên luồng, bước và logic của `components/elderly/`; vẽ lại hết theo mục Older-user mode của DESIGN.md, kiểu đặt ở lớp `screens`, không còn dựa vào `legacy.css` | Chỉ thay lớp trình bày; PR 7 xoá được `legacy.css` |
| D48 | Hộp thoại thanh hỗ trợ | Radix Dialog (như `MobileSheet` của Shell), icon điện thoại Phosphor; nội dung, ba bước tiến độ và mã theo dõi giữ nguyên | Một kiểu hộp thoại cho cả ứng dụng, theo mẫu Dialog của DESIGN.md |
| D49 | Duyệt giao diện PR 3 | Không làm mockup riêng; trước khi mở PR gửi ảnh chụp ở 1440px và 390px, giao diện thường và người cao tuổi; sửa trong cùng PR | Token và component đã có từ PR 1, PR 2; xem trên dữ liệu thật nhanh hơn |
| D17 | Thứ tự làm | Bảy PR theo mục 6; PR nền làm trước, các màn sau đó; mỗi PR qua CI | Mỗi PR nhỏ đủ để duyệt; demo chạy được giữa chừng |

## 4. Ngôn ngữ thiết kế

Toàn bộ chuẩn nằm ở DESIGN.md: token (mục 3), chữ (mục 4), khung ứng dụng (mục 5), component (mục 6), chuyển động (mục 7), a11y (mục 9), mẫu trang (mục 10), điều cấm (mục 11), thư viện (mục 12) và checklist (mục 13). Tài liệu này không chép lại.

Các component chung cần có ở `app/web/components/ui/`: Button, IconButton, Card, StatBlock, Table (thu thành thẻ ở 720px), Tabs, Dialog, Menu, Tooltip, Accordion (bốn cái sau trên Radix), Chip, Status (luôn có icon và chữ), Field, EmptyState, Skeleton, PageHeader, Seal, TrustChain, Timeline. Các component VNeGov đang có (`StepPath`, `DeadlineClock`, `SignatureBlock`, `SupportBar`, `Character`, `MicButton`, `ReadAloud`, `components/elderly/*`) giữ nguyên API, chỉ đổi kiểu.

## 5. Bốn khoảnh khắc đáng nhớ

Chuyển động cụ thể ở DESIGN.md mục 7. Mỗi khoảnh khắc chạy một lần khi có thao tác, có nút "Xem lại" nếu cần, và có phần chữ thay thế đọc được.

1. **Chuỗi tin cậy ký số.** Trang `/v` và mọi nơi ký gói hoặc ký giấy, trên bề mặt tối (D28): con dấu đóng xuống, rồi chuỗi Gốc VNeGov (mô phỏng) → CA tỉnh (mô phỏng) → người ký xanh lần lượt; hai chữ ký PAdES, sha256 bằng mono, ghi chú rằng gốc là mô phỏng. Giấy không hợp lệ thì không có con dấu: dấu chéo và lý do bằng chữ.
2. **Xuất bản thì cả tỉnh nhận** (D6 gọi là "cả nước nhận"; trên màn hình chỉ có xã, phường của instance đang xuất bản). Ở Xưởng, trong khung sân khấu (D27): bốn bước đóng gói, ký số, đăng danh mục, xã phường nhận sáng lần lượt; bản đồ chấm của mọi xã, phường sáng lan từ tâm; bộ đếm chạy theo; sau cùng là câu nói thẳng của D19 về các instance liên thông.
3. **Đường đi của gói ở cổng `/`.** Dải hành trình ngang của gói mới nhất (D25, D26): Nguồn quốc gia → Xưởng của Sở → Ký số (con dấu) → Kho → bản đồ chấm và số xã, phường của instance đang mở, cùng dòng "tỉnh khác cài được qua liên thông", sáng lần lượt khi mở trang.
4. **Hỏi đáp toàn cảnh.** Hội thoại chiếm cả màn, nhân vật 3D ở cột dính bên phải từ 1024px, ô hỏi ghim dưới cùng, mỗi trích dẫn là một thẻ nguồn đánh số có điều luật và đoạn trích, nối sáng với số `[n]` trong câu (D29), bấm mở điều luật.

## 6. Thứ tự làm (mỗi dòng một PR)

| PR | Nhánh | Nội dung |
|---|---|---|
| 1 | `feat/giao-dien-nen` | `/public/instance` (D18); `tokens.css` và thứ tự `@layer`; cài JetBrains Mono, Phosphor, Radix; gỡ Fraunces; `components/ui/*`; Shell mới (sidebar, thanh đỉnh, nhãn instance, thanh dưới, ngăn trượt); COPYRIGHT.md, phần Giấy phép trong README, CHANGELOG |
| 2 | `feat/trang-tong-quan` | Trang `/` thành cổng (D31–D33) với dải hành trình (D25, D26) và phần trạng thái (D34); chuyển Hỏi đáp sang `/hoi-dap`; chuyển hướng `/?cao-tuoi=1`; sửa mọi liên kết, README, `docs/` |
| 3 | `feat/giao-dien-nguoi-dan` | Hỏi đáp toàn cảnh với trích dẫn nối sáng (D29), Thủ tục, Hồ sơ của tôi, chế độ người cao tuổi, thanh hỗ trợ |
| 4 | `feat/giao-dien-can-bo` | Hàng đợi `/can-bo` |
| 5 | `feat/giao-dien-xuong-kho` | Xưởng `/thiet-ke` (gồm Đọc từ tài liệu, khung sân khấu xuất bản D27) và Kho `/kho` |
| 6 | `feat/giao-dien-minh-bach` | `/nguon`, `/do-thi`, `/id`, `/v` (chuỗi tin cậy trên bề mặt tối D28) và theme Keycloak (panel bề mặt tối) |
| 7 | `chore/giao-dien-ra-soat` | Rà a11y, 390px, giảm chuyển động; xoá CSS chết khỏi `globals.css`; ảnh chụp màn hình mới trong README |

Hai lát backend làm song song, độc lập với bảy PR: D30 (`feat/tro-ly-danh-dau-trich-dan`) và D34 (`feat/trang-thai-he-thong`, nên xong trước PR 2; nếu chưa xong thì PR 2 hiện câu "Chưa đọc được trạng thái hệ thống.").

Trong lúc các PR 2–6 chưa xong, màn chưa làm vẫn dùng CSS cũ đặt trong `@layer legacy` (D22), nên không vỡ; PR 7 xoá lớp này.

## 7. Kiểm tra

- Mỗi PR: `cd app && npm test`, `cd app && npm run lint`, `uvx reuse lint`, và `./scripts/smoke.sh`, `./scripts/e2e.sh` theo bảng trong CONTRIBUTING.md.
- Với stack chạy bằng `docker compose up -d`, mở bằng trình duyệt ở 390px, 1024px và 1440px trên cả hai instance. Yêu cầu: không cuộn ngang, dùng hết bằng bàn phím, focus không bị che. Hai luồng demo phải chạy hết: người dân nộp hồ sơ → cán bộ xử lý → giấy ký → `/v` hợp lệ; Xưởng xuất bản → Kho Đồng Nai cài.
- Bật giảm chuyển động: không còn chuyển động, trạng thái cuối hiện ngay.
- Lighthouse Accessibility từ 95 trên các trang chính; cặp màu chỉ lấy từ bảng DESIGN.md mục 9.
- Checklist DESIGN.md mục 13 trước khi đóng mỗi PR.

## 8. Để lại cho người làm

- Câu chữ cụ thể trên trang Tổng quan (câu mở đầu, chú thích số liệu), trong khuôn của mockup và DESIGN.md mục 4.
- Cách chia `globals.css` thành tệp theo component và theo màn, miễn đúng thứ tự `@layer`.
- Có dùng `motion` hay không: chỉ khi CSS và View Transitions không làm được (DESIGN.md mục 12).
