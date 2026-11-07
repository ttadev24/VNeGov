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
# ADR 0013: Gói thủ tục mở, ký số và liên thông kiểu apt

Trạng thái: chấp nhận; phần ký số được thay một phần bởi [ADR 0014](0014-openbao.md) và [ADR 0015](0015-ky-pades.md). Từ M03, gói theo định dạng 2: chữ ký RSA với SHA-256 kèm chuỗi chứng thư `manifest.chain.pem`, tin cậy neo vào gốc tin cậy mô phỏng thay cho khoá Ed25519 ghim theo nhà phát hành; gói định dạng 1 bị từ chối. `PACKAGE_SIGNING_SEED`, `NATIONAL_PUBLIC_KEY` và việc đối chiếu dấu vân tay khi thêm nguồn đã bỏ. Các mục đánh dấu "(M02)" dưới đây ghi lại quyết định lúc đó, không còn đúng với mã hiện tại; thiết kế thay thế: [docs/design/2026-11-07-chu-ky-so-design.md](../design/2026-11-07-chu-ky-so-design.md).

## Bối cảnh

Một thủ tục làm xong ở một tỉnh phải cài được ở tỉnh khác như cài một gói phần mềm: tìm, cài, tùy biến, cập nhật, gỡ, tải về. Bốn việc phải giữ được cùng lúc:

- Niềm tin nằm ở chữ ký, không ở đường đi: gói đến qua mạng, qua tỉnh bạn hay qua USB đều bị kiểm như nhau.
- Khi nguồn quốc gia tắt, các tỉnh vẫn cài được của nhau.
- Luật quốc gia đổi thì tỉnh thấy rõ chỗ đổi mà không mất phần mình đã tùy biến.
- Định dạng đọc được bằng công cụ mở, không khóa vào phần mềm của dự án (ADR 0008 đã chọn JSON-LD cho dữ liệu liên kết, gói là tầng vận chuyển cho cùng dữ liệu đó).

Thiết kế đầy đủ: [docs/design/2026-11-06-goi-thu-tuc-va-kho-design.md](../design/2026-11-06-goi-thu-tuc-va-kho-design.md).

## Quyết định

- **Định dạng gói:** một tệp `.tar.gz` mở, tên `<mã>-<nhà phát hành>-<phiên bản>.tar.gz`, danh tính gói là `mã/nhà_phát_hành@phiên_bản`. Hai lớp: gói `quoc-gia` chỉ mang `thu-tuc.yaml` (giấy tờ, thời hạn, lệ phí, căn cứ kèm đoạn trích) và tùy chọn `nguon/*.pdf`; gói `tinh` luôn mang **đủ** các tệp lớp tỉnh (`luong.yaml`, `to-khai.yaml`, `giay-ket-qua.yaml`, `ghi-de.yaml` nếu có, `thu-tuc.jsonld` đã ghép cho người đọc ngoài), nên việc ghép luôn chỉ là một lớp quốc gia cộng một lớp tỉnh. `manifest.yaml` ghi mã, phiên bản SemVer, lớp, nhà phát hành, ngày hiệu lực, gói nền (`dua_tren`) và băm sha256 của từng tệp. `manifest.sig` là chữ ký tách rời trên đúng các byte của `manifest.yaml` (M02: Ed25519; từ M03: RSA với SHA-256, kèm `manifest.chain.pem`). Sửa một byte của bất kỳ tệp nào làm băm sai; sửa manifest làm chữ ký sai. BPMN không nằm trong gói: máy sinh lúc cài bằng `toBpmn` (ADR 0010), nên gói không phụ thuộc phiên bản Flowable.
- **(M02) Ký tối thiểu, chưa có OpenBao:** mỗi nhà phát hành có một cặp khoá Ed25519, ký bằng `node:crypto`. Hạt khoá 32 byte nằm trong `.env` (`PACKAGE_SIGNING_SEED`), do `scripts/init-env.sh` sinh. Việc giữ khoá trong OpenBao, cây chứng thư và thu hồi khoá thuộc M03; M03 chỉ thay nơi giữ khoá, `readPackage` và kiểm chữ ký không đổi giao diện. Đổi `PACKAGE_SIGNING_SEED` sau khi đã ký gói thì chính các gói instance này đã ký trước đó cũng không kiểm được nữa, cả khi Quay lại lẫn khi phát lại cho tỉnh khác (nơi đã ghim khoá cũ); vì vậy đổi hạt trước khi phát hành gói nào, hoặc dựng lại dữ liệu demo từ đầu.
- **Nguồn kiểu apt:** nguồn là một địa chỉ HTTP gốc có `/packages/catalog.jsonld` và các tệp `.tar.gz` bên cạnh. Danh mục dùng từ vựng DCAT trên JSON-LD (`dcat:Catalog`, mỗi gói là `dcat:Dataset` kèm `dcat:distribution` với `downloadURL` tương đối và băm). **Instance nào cũng là một nguồn: mỗi instance liệt kê và phát lại mọi gói nó đang giữ**, gồm cả gói quốc gia đã lấy về làm lớp nền, như một apt mirror. Nhờ vậy Đồng Nai cài `2.000815/hcm@1.0.0` được khi Nguồn quốc gia đã tắt: gói nền `2.000815/quoc-gia@1.0.0` lấy từ TP.HCM, vẫn kiểm được chữ ký của Bộ. Địa chỉ nội bộ và mạng LAN được cố ý nhận làm nguồn (các stack demo gọi nhau qua mạng Docker); thứ kiểm soát việc thêm nguồn là vai `designer`, không phải danh sách địa chỉ.
- **(M02) Ghim khoá theo dấu vân tay, tin theo nhà phát hành:** khi thêm nguồn, BFF đọc khoá công khai trong danh mục, giao diện hiện dấu vân tay, cán bộ đối chiếu rồi gửi lại đúng dấu vân tay đó để xác nhận (giống `signed-by` của apt). Khoá ghi vào `api.trusted_publishers`; nhà phát hành đã có khoá thì không nhận khoá thứ hai. Nguồn quốc gia mặc định được ghim sẵn qua `NATIONAL_SOURCE_URL` và `NATIONAL_PUBLIC_KEY` trong `.env`; khoá của `quoc-gia` chỉ được ghim theo cách đó, và nguồn tự nhận là chính instance mà mang khoá khác bị từ chối, vì dấu vân tay cán bộ đối chiếu lấy từ chính danh mục đó. Kiểm gói dùng khoá của `nha_phat_hanh` ghi trong manifest, không dùng khoá của nguồn đã trả gói về; tắt hay xoá một nguồn không xoá khoá. Gói của nhà phát hành chưa tin cậy bị từ chối, kể cả khi tải lên từ USB.
- **Một đường cài duy nhất:** `install` trong `app/server/packageStore.js` là đường duy nhất đưa một gói vào chạy; cài mới, nâng cấp, quay lại, tải lên và xuất bản ở Xưởng đều đi qua đây. Bảy bước: tải gói (`fetch`), kiểm băm và chữ ký (`verify`), kiểm cấu trúc, tên gói và điều kiện cài đè hay hạ phiên bản (`schema`), ghép lớp quốc gia với lớp tỉnh (`compose`), rào chắn (`guards`: `validateService`, mọi đoạn trích có nguyên văn trong kho luật của instance, tổng số giờ các bước không vượt thời hạn), triển khai (`deploy`: lưu gói rồi `publish()`), ghi sổ (`ledger`). Lỗi từ bước tải gói tới rào chắn (năm bước đầu) không ghi gì vào `api.services` hay Flowable, chỉ ghi một sự kiện `tu-choi` vào sổ cài. Tiến độ trả về dạng NDJSON trên chính phản hồi của lệnh cài.
- **Tự viết bộ đọc tar và dùng thư viện `yaml`:** gói đến từ nguồn ngoài nên là dữ liệu không tin cậy. Bộ đọc ustar (`app/server/tar.js`) chỉ vài chục dòng, chỉ làm việc trong bộ nhớ, chỉ nhận tệp thường có tên nằm trong danh sách cho phép, từ chối tên trùng, `..`, đường dẫn tuyệt đối và liên kết, giới hạn 10 MB nén và 30 MB sau giải nén. Đọc `.yaml` thì dùng npm `yaml` thay vì tự viết, vì cú pháp YAML đủ rộng để tự viết sai.
- **Sổ cài gói chỉ thêm:** `api.package_events` nối chuỗi băm SHA-256 và có trigger chặn sửa, xóa như sổ giấy tờ (ADR 0007); `api.verify_package_ledger()` duyệt cả chuỗi.

## Phương án đã cân nhắc

- **Nhét lớp quốc gia vào gói tỉnh:** gói tự đủ, không cần mirror. Nhưng chữ ký của Bộ không còn bảo vệ phần quốc gia (tỉnh ký cả khối), và khi luật quốc gia đổi thì không tách được phần đổi để so sánh. Giữ hai lớp, mỗi lớp một chữ ký, và mirror gói nền.
- **Thư viện tar:** thêm phụ thuộc và một bề mặt tấn công lớn hơn cho đúng thứ nhỏ ta cần. Bộ đọc riêng không biết liên kết, thiết bị hay đường dẫn tuyệt đối nên không thể bị lừa bằng chúng, và được kiểm thử bằng gói bom nén, tên `..`, tên trùng.
- **Kiểm schema JSON lúc chạy bằng thư viện:** thêm phụ thuộc cho một việc mã viết tay cộng `validateService` làm đủ. Bản nháp JSON Schema cho từng tệp có ở `docs/spec/goi-thu-tuc/` làm đặc tả cho người ngoài, chưa dùng lúc chạy; đặc tả v1.0 và công cụ kiểm gói độc lập thuộc M12.
- **Một vai riêng cho Kho (vai "Sở"):** thêm vai phải sửa Keycloak, realm và kiểm quyền ở mọi route. Vai `designer` đã có quyền Xưởng nên dùng chung.
- **Ký danh mục:** danh mục ký được chặn kẻ chen giữa giấu bản mới, nhưng cần gốc tin cậy. Để M03; M03 có gốc tin cậy nhưng chưa ký danh mục.
- **Chỉ có Nguồn quốc gia, không mirror:** đơn giản hơn, nhưng Nguồn quốc gia tắt là tỉnh không cài được gì, và tiêu chí "tắt Nguồn quốc gia vẫn cài được" không đạt.

## Giấy phép

npm `yaml` 2.9.1: ISC (từ tệp `LICENSE` của gói), đã ghi ở `COPYRIGHT.md` và mục "Giấy phép" của README. Định dạng gói (tar, gzip, YAML, JSON-LD, DCAT) là chuẩn mở. Ed25519 do `node:crypto` cung cấp, không thêm thư viện mật mã (M02; thư viện ký của M03 ghi ở ADR 0015).

## Hệ quả

Những phần **mô phỏng** nói rõ trên giao diện và trong tài liệu, không nói quá:

- Gốc tin cậy và khoá của Bộ là **mô phỏng**: Nguồn quốc gia (`app/server/nationalSource.js`) là một dịch vụ Node dùng lại image `app`, tự dựng các gói từ `app/data/national/releases.json` và ký bằng hạt khoá trong `.env.quoc-gia` (M02; từ M03 ký bằng chứng thư người ký `Bộ Tư pháp (mô phỏng)` do OpenBao của stack quốc gia cấp, ADR 0014). Nội dung gói quốc gia mẫu lấy từ thủ tục `2.000815` đã có trong kho, không phải bản do cơ quan thật phát hành.

Giới hạn đã biết:

- **Danh mục không được ký**, nên kẻ chen giữa có thể giấu bản mới. Máy từ chối cài bản thấp hơn bản đang chạy của cùng nhà phát hành, trừ thao tác Quay lại. M03 chưa ký danh mục, nên giới hạn này vẫn còn.
- **Số giờ chưa làm luồng chạy thay đổi:** rào chắn quy 1 ngày = 8 giờ (`shortcut` trong `layers.js`), thay bằng giờ làm việc thật ở M04. `luong.yaml` chỉ mang số giờ cho M04 đọc tiếp.
- **Văn bản luật không đi theo gói** mà đi theo `seed()` từ `app/data/laws/`. Căn cứ mới có mặt ở mọi instance dùng cùng bản mã; gói chở luật là việc sau, khi có nguồn luật ký được.
- **Khóa và hẹn giờ nằm trong một tiến trình BFF:** khóa cài theo mã thủ tục, thời điểm thử lại của lịch nâng cấp bị lỗi đều ở bộ nhớ. Chạy nhiều bản BFF phải đưa chúng sang cơ sở dữ liệu (đã ghi `shortcut` trong mã).
- **Nâng cấp theo ngày hiệu lực do bộ đếm 60 giây kiểm tra** (`startPackageTicker`); lịch lỗi thử lại tối đa mỗi giờ, và cùng bộ đếm làm mới danh mục các nguồn mỗi 15 phút. Máy tắt qua ngày hẹn thì nâng cấp ngay khi bật lại.
- **Gói quốc gia không chạy một mình:** nó không có tờ khai nên không qua rào chắn. Với gói quốc gia, thao tác trên Kho là Lấy về; Sở tạo lớp tỉnh từ gói đó ở Xưởng.
- **Cài đè cần xác nhận:** thủ tục đang chạy mà chưa đóng gói, đang chạy gói của nhà phát hành khác, hoặc đang có bản nháp ở Xưởng thì cài trả 409 và hỏi lại. Nâng cấp sang gói của nhà phát hành khác cũng phải xác nhận, nên không hẹn ngày được. Gói có `hieu_luc_tu` ở tương lai chỉ nhận như một nâng cấp (cần bản đang chạy để giữ tới ngày đó).
- **Gỡ không xóa gì khỏi kho:** thủ tục chuyển về nháp (biến khỏi danh mục và trợ lý), tệp gói và bản nháp ở Xưởng được giữ, hồ sơ đã nộp đi tiếp trên quy trình đã khởi chạy.
- **Mỗi lần cài đổi nội dung tạo một phiên bản định nghĩa quy trình mới** trong Flowable; hồ sơ đang chạy giữ phiên bản cũ (như ADR 0010).
