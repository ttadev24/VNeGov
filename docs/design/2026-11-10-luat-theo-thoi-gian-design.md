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
# M07: luật theo thời gian và AI soạn bản cập nhật

Ngày 2026-11-10. Thuộc M07 của kế hoạch (11 việc). Nối tiếp M06 ([dữ liệu pháp lý](2026-11-10-du-lieu-phap-ly-design.md)): bảng đối chiếu Luật Hộ tịch 2014→2026 và chốt chặn hiệu lực theo ngày của M06 là nền của M07. Hồi ⑥ của kịch bản: *«Luật Hộ tịch 2026 ảnh hưởng N thủ tục trong kho. AI soạn bản cập nhật, hai đoạn trích cũ/mới cạnh nhau, máy kiểm nguyên văn, Bộ duyệt, ký, phát hành. TP.HCM và Đồng Nai nhận thông báo, xem so sánh phiên bản, nâng cấp «từ 01/3/2027». Chọn «xem như ngày 01/3/2027»: trợ lý trích luật mới.»*

## 1. Mục tiêu và tiêu chí xong

Luật đổi một lần, cả nước cập nhật. Hệ thống chỉ ra thủ tục nào bị ảnh hưởng, AI soạn bản nháp thay căn cứ, người ở Bộ duyệt từng dòng, bản cập nhật được ký và phát hành ở lớp quốc gia, các tỉnh thấy và nâng cấp đúng ngày luật có hiệu lực. Trợ lý trả lời theo ngày đang xét: trước 01/3/2027 không trích luật chưa hiệu lực, từ ngày đó trích luật mới và không còn trích luật cũ.

Tiêu chí kiểm được:

1. Mỗi luật có khoảng hiệu lực `[effective_from, effective_to]`. Luật Hộ tịch 2014 có `effective_to` 2027-02-28 (Luật 2026 Điều 29 khoản 2: luật cũ hết hiệu lực từ ngày luật mới có hiệu lực). `inForce` dùng cả hai đầu; `citationStatus` có thêm trạng thái `expired`.
2. Bộ chọn «Xem như ngày» ở đầu mọi trang. Chọn ngày khác hôm nay thì có dải chữ «Đang xem như ngày dd/mm/yyyy» và mọi nơi dùng ngày (trợ lý, bộ chọn căn cứ, trạng thái căn cứ, bảng tác động, phiên bản thủ tục) dùng ngày đó. Không chọn thì hành vi y như trước.
3. `POST /public/ask` nhận `asOf` (ngày hợp lệ). Với `asOf` 2027-03-01 trợ lý không trích điều nào của `luat-ho-tich-2014` và có thể trích `luat-ho-tich-2026`; với hôm nay thì ngược lại (test với kho giả và e2e).
4. Mỗi lần gói quốc gia được giữ, bản dữ liệu thủ tục đã soạn (`service`) được lưu cùng gói. `versionAt(code, asOf)` trả phiên bản đang có hiệu lực vào ngày đó từ các gói đã giữ; trợ lý dùng nội dung phiên bản đó khi nhắc thủ tục.
5. Bảng tác động: «Luật X ảnh hưởng N thủ tục», liệt kê từng thủ tục (đang chạy, trong gói đã giữ, trong danh mục các nguồn), điều cũ nào đang được trích, điều mới tương ứng theo bảng đối chiếu và trạng thái bản cập nhật.
6. Trang `/id/law/<luật>/<điều>` hiện tình trạng hiệu lực theo ngày xét (Còn hiệu lực / Chưa có hiệu lực, từ … / Hết hiệu lực từ …) và `validFrom`, `validThrough` trong JSON-LD.
7. «Soạn bản cập nhật»: Bộ chọn luật cũ, luật mới; hệ thống tìm các thủ tục bị ảnh hưởng và mỗi điều cũ đang được trích là một dòng. Hai nguồn bản nháp: **AI** (mô hình đọc điều cũ và danh sách điều của luật mới, chọn điều tương ứng, trích hai đoạn nguyên văn, ghi chú thay đổi) và **bảng đối chiếu làm tay** (không cần mô hình, là đường lui khi mô hình chậm hay sai). Bản nháp AI luôn mang nhãn «do AI soạn».
8. Máy kiểm nguyên văn: mỗi đoạn trích của đề xuất phải là đoạn con nguyên văn của điều luật tương ứng (`normalizeQuote`). Đoạn bịa bị loại và dòng đó ghi «không ghép được»; không bao giờ lưu một đoạn trích chưa qua kiểm.
9. Số đo: độ đúng của AI ghép luật so với bảng đối chiếu làm tay (đáp án), hiện trên màn hình duyệt và in được bằng `scripts/eval-law-mapping.mjs`.
10. Màn hình `/cap-nhat-luat` cho vai Bộ: hai đoạn trích cạnh nhau, chấp nhận / sửa / bác từng dòng, sửa lời ghi chú thủ tục (có kiểm số), duyệt và phát hành. Sở chỉ xem.
11. Lưu vết: đề xuất của AI không đổi được; mọi quyết định và sửa của người ghi `{action, before, after, by, at}`; có người duyệt và lúc duyệt.
12. Phát hành lớp quốc gia: bản đã duyệt được gửi, có ký của instance, tới Nguồn quốc gia; Nguồn quốc gia kiểm, dựng gói mới (`phien_ban` lớn hơn, `hieu_luc_tu` = ngày luật mới có hiệu lực), ký và đưa vào danh mục. Tỉnh thấy bản mới ở tab «Cập nhật» của Kho và nâng cấp «từ 01/3/2027» bằng cơ chế hiện có.
13. Khối e2e M07 trên `hcm`; test đơn vị cho từng mô-đun; `npm test`, lint, `reuse lint`, CI xanh.

## 2. Phạm vi

### Làm
Mọi mục ở §1, gồm: khoảng hiệu lực, «Xem như ngày», phiên bản thủ tục theo ngày, bảng tác động, trang URI, AI ghép điều luật + máy kiểm, màn hình duyệt, lưu vết, phát hành lớp quốc gia.

### Không làm
- Ngày hết hiệu lực của luật khác: chỉ Luật 2014 có `effective_to` (đã có nguồn). NĐ 123/2015 và NĐ 120/2025 chưa rõ số phận sau 01/3/2027 (đã ở danh sách «cần xác minh» của M06): để trống, không đoán.
- Triển khai Flowable theo ngày: hồ sơ đang chạy giữ định nghĩa của nó, hồ sơ mới theo bản đang chạy sau khi tỉnh nâng cấp.
- Sửa mọi trường thủ tục trong bản cập nhật. Chỉ thay căn cứ (`legislation` và trích dẫn) và sửa chữ của hai trường mô tả có số: `x:processingTimeNote` và `offers.description`. Giá trị lệ phí, thời hạn máy đọc, giấy tờ không đổi trong M07.
- Gửi thông báo đẩy. «Nhận thông báo» là tab «Cập nhật» của Kho, tỉnh lấy danh mục mỗi 15 phút (cơ chế M02) và có nút làm mới.
- Dựng Nguồn quốc gia riêng cho gx10. Trên máy một stack không có Nguồn quốc gia, màn hình duyệt vẫn soạn, duyệt và lưu được; nút «Phát hành» báo rõ chưa nối Nguồn quốc gia.
- Người rà pháp lý. Mọi bản cập nhật vẫn mang nhãn «chưa có người rà» ở đâu dữ liệu pháp lý hiện ra; Bộ duyệt trong màn hình là duyệt nội dung bản nháp, không phải thẩm định pháp lý.
- Thay đổi Dockerfile, compose, CI, `.env`, Keycloak. Mọi cấu hình mới có mặc định giữ nguyên hành vi cũ.

## 3. Quyết định thiết kế

| # | Câu hỏi | Quyết định | Vì sao / chi phí nếu sai |
|---|---|---|---|
| D1 | Khoảng hiệu lực | Migration `010_law_validity.sql`: `api.laws.effective_to date` (null = chưa có ngày hết). `seed` ghi `effectiveTo` từ tệp luật; `luat-ho-tich-2014.json` có `effectiveTo: "2027-02-28"` (nguồn Luật 2026 Điều 29 khoản 2, đã có nguyên văn trong kho). `lawTime.js` thêm `lawInForce(law, today)` với `law = {effective_from, effective_to}`; `inForce(from, today)` giữ cho chỗ cũ. Mọi nơi M06 dùng `effective_from` nay gọi `lawInForce`: `rag.retrieve`, bộ chọn Xưởng, `citationStatus` (thêm `expired` với `effectiveTo`), `packageStore.available` (thêm `legalExpired`), `notes.js`, `app/eval/assistant.js` | Migration chạy lại được; thiếu cột (cache cũ) coi như null. Thứ tự ưu tiên trạng thái: thiếu > bị thay thế > hết hiệu lực > chưa hiệu lực > ok |
| D2 | «Xem như ngày» | Một giá trị `asOf` dạng `YYYY-MM-DD`. Mô-đun `app/server/asOf.js`: `parseAsOf(value, now)` trả ngày hợp lệ trong [2020-01-01, 2040-12-31] hoặc `todayVN(now)` khi trống; giá trị sai trả lỗi 400 nêu rõ. Nhận qua trường `asOf` của `POST /public/ask` và tham số `?asOf=` của các tuyến nhân viên chịu ảnh hưởng (bộ chọn căn cứ, tra mã, Kho `GET /api/packages`, bảng tác động, phiên bản). Giao diện: ô «Xem như ngày» ở đầu trang (`Shell`), giá trị giữ trong `sessionStorage`; khác hôm nay thì có dải chữ cố định ở đầu và mọi lần gọi API kèm `asOf`. Đây là tính năng trình diễn công khai: mọi người xem được, chỉ đọc | Chỉ đổi cách đọc dữ liệu, không ghi gì. Nếu lọt vào dữ liệu thật: dải chữ luôn hiện nên không ai nhầm |
| D3 | Phiên bản thủ tục theo ngày | Migration `011_package_service.sql`: `api.packages.service jsonb` (null cho hàng cũ). `keep()` lưu thủ tục đã soạn của gói. Mô-đun thuần `procedureVersions.js`: `versionAt(rows, code, asOf)` chọn trong các gói đã giữ của chuỗi gói (cùng mã, quốc gia rồi tỉnh) gói có `effective_from` lớn nhất ≤ `asOf`, bỏ qua hàng không có `service`; không có thì dùng hàng đang chạy trong `api.services`. Trợ lý: sau khi truy hồi, đoạn thủ tục của mã nào có phiên bản khác bản đang chạy thì thay bằng `serviceText` của phiên bản đó. Tuyến `GET /api/packages/versions?code=&asOf=` cho Kho/Xưởng | Hàng cũ chưa có `service` thì phiên bản sớm bị bỏ qua và dùng bản đang chạy; tối đa là trợ lý nhắc bản mới hơn một chút cho ngày quá khứ |
| D4 | Bảng tác động | Hàm thuần `lawImpact({fromLaw, toLaw, crosswalk, services, packages, catalogs, today})` và tuyến `GET /api/law-impact?from=&to=&asOf=` (`designerAny`). Một thủ tục = một mã, gộp từ: dịch vụ đang chạy (kể cả bản nháp), gói đã giữ (mọi phiên bản), danh mục đã lưu của các nguồn. Bị ảnh hưởng khi `legislation` của nó có điều của `fromLaw`. Kết quả: `{from, to, count, procedures: [{code, name, where: [...], cites: [{article, rows}], status}]}`, trong đó `rows` là các hàng đối chiếu và `status` là `chua-soan`, `ban-nhap`, `da-duyet`, `da-phat-hanh` theo bản cập nhật mới nhất | «Vài trăm gói» chỉ đúng khi có danh mục lớn; hôm nay chỉ vài thủ tục |
| D5 | Bản cập nhật | Migration `012_law_updates.sql`: `api.law_updates` (id, from_law, to_law, effective_from, status `nhap|da-duyet|da-phat-hanh`, source `ai|bang-doi-chieu`, model, created_by/at, approved_by/at, published jsonb) và `api.law_update_items` (id, update_id, old_article, `proposal jsonb` bất biến bằng trigger, `decision` `chua|chap-nhan|sua|bac`, `final jsonb`, `review jsonb` là mảng vết `{action, before, after, by, at}` theo cùng mô hình `service_readings`) và `api.law_update_notes` (id, update_id, code, `note_old`, `note_final`, `check`) cho lời ghi chú từng thủ tục. Chỉ BFF truy cập, không xoá hàng. Một dòng = một điều cũ đang được trích, dùng chung cho mọi thủ tục trích nó | Ghép ở mức điều luật nên không lặp việc cho từng thủ tục |
| D6 | Đề xuất một dòng | `proposal = {source, to: [{article, quote_new}], quote_old, note, checks: {old: bool, new: bool}, model?, seconds?, error?}`. Với nguồn `bang-doi-chieu`: dựng từ các hàng đối chiếu của điều cũ (trích đã được `readCrosswalk` kiểm). Điều không có hàng nào hoặc hàng `cho-nghi-dinh`/`bo` cho `to` rỗng và ghi `note` giải thích | Đường lui không phụ thuộc mô hình |
| D7 | AI ghép luật | `lawMapping.js`: với mỗi điều cũ, gửi mô hình (qua `chat` và hàng đợi hiện có) điều cũ nguyên văn và danh sách `số điều + tiêu đề` của luật mới, bắt buộc trả bằng một lần gọi công cụ `ghep` `{dieu_moi: number[], trich_cu, trich_moi: string[], ghi_chu}` (mỗi `dieu_moi` kèm một `trich_moi` cùng chỉ số). Văn bản luật là dữ liệu, không phải lời lệnh (như `docReader`). Kết quả qua máy kiểm D8. Chạy nền: `POST /api/law-updates` trả ngay `id`, giao diện hỏi lại mỗi 2 giây; lỗi mô hình (503, 422, hết hạn) ghi vào `proposal.error` của dòng đó, không làm hỏng cả bản cập nhật. Mô hình dùng `LLM_MODEL`, ghi vào `model`; biến tuỳ chọn `LAW_MAPPING_MODEL` (mặc định rỗng = `LLM_MODEL`) | Mô hình 4B có thể ghép kém: số đo D10 nói thật; người duyệt luôn có nút «Dùng gợi ý từ bảng đối chiếu» cho dòng sai |
| D8 | Máy kiểm nguyên văn | `checkQuotes(proposal, lawStore)` thuần: mỗi `trich_cu` phải là đoạn con (`normalizeQuote`) của điều cũ; mỗi `trich_moi[i]` đoạn con của điều `dieu_moi[i]` của luật mới; `dieu_moi` phải tồn tại. Đoạn rỗng, quá ngắn (dưới 20 ký tự) hay trùng toàn điều không tính là đã kiểm. Mục không qua bị loại khỏi `to`; không còn mục nào thì `to` rỗng và `note` ghi «Không ghép được: đoạn trích không có trong điều luật». Chạy lại khi lưu `final` sau khi người sửa | Đoạn bịa không bao giờ vào bản duyệt |
| D9 | Duyệt, sửa, bác | Vai Bộ (`designer-bo`) quyết định từng dòng: `chap-nhan` (lấy đề xuất), `sua` (chọn điều mới và trích trong luật mới từ danh sách có sẵn, máy kiểm D8, sửa ghi chú), `bac` (giữ điều cũ trong căn cứ và gắn «chờ nghị định/chưa ghép»). Sau đó vào bước «Thủ tục»: mỗi thủ tục bị ảnh hưởng hiện lời `x:processingTimeNote` và `offers.description` hiện tại và ô sửa; kiểm theo quy tắc của `seed.test.js`: mọi số tiền và thời hạn trong chữ phải có trong một điều được trích sau khi thay căn cứ; không qua thì thủ tục đó không phát hành được. Bộ bấm «Duyệt» khi mọi dòng đã quyết định và mọi thủ tục qua kiểm; ghi `approved_by/at`. Sau khi duyệt không sửa nữa | Số không có trong căn cứ là lỗi pháp lý thật |
| D10 | Số đo độ đúng | `scoreMapping(items, crosswalk)` thuần: với điều cũ A, đáp án là hợp các điều mới của mọi hàng đối chiếu có `from.article = A` (rỗng nếu mọi hàng đều không có điều mới). Một dòng AI **đúng** khi đáp án không rỗng và điều đầu tiên của AI thuộc đáp án, hoặc đáp án rỗng và AI không chọn điều nào. Trả `{correct, total, rate, rows}`. Hiện ở màn hình duyệt (chỉ cho bản nháp AI) và in ra bằng `scripts/eval-law-mapping.mjs` (chạy trên stack có mô hình, ghi mô hình, thời gian, thời điểm) | Là «con số thực chứng thứ tư» của kịch bản; đo trước khi nói |
| D11 | Phát hành lớp quốc gia | Nguồn quốc gia thêm `POST /releases` (chỉ khi `NATIONAL_SOURCE_PUBLISH` ≠ `off`, mặc định bật nhưng cần chữ ký hợp lệ nên không mở cho người lạ). Yêu cầu ký bằng khoá của instance gửi: thân JSON `{code, version, effectiveFrom, overrides, request: {nonce, at, approvedBy}}`, tiêu đề `X-Signature` (chữ ký transit của instance, base64) và `X-Chain` (chuỗi chứng thư PEM, base64). Nguồn quốc gia kiểm: chuỗi dẫn tới gốc của chính nó, chưa bị thu hồi, CN thuộc danh sách `app/data/national/publishers.json` (tệp dữ liệu trong ảnh), `at` trong ±5 phút, `nonce` chưa dùng, `version` lớn hơn bản mới nhất của mã, `effectiveFrom` không sớm hơn ngày hiệu lực của luật mới, `overrides` chỉ gồm `legislation`, `x:processingTimeNote`, `offers.description`, trích dẫn nguyên văn trong kho luật của nó, số trong chữ có trong căn cứ. Hợp lệ thì dựng gói, ký bằng khoá quốc gia, đưa vào `archives`/`rows`, làm mới bản danh mục đã ký của ngày. Bản phát hành thêm lúc chạy nằm trong bộ nhớ (`shortcut: mất khi khởi động lại, bản đã duyệt vẫn còn trong CSDL của instance và phát hành lại được; khi cần bền thì ghi ra ổ đĩa`). Instance gọi qua `NATIONAL_SOURCE_URL` sẵn có; chưa đặt thì nút «Phát hành» báo «Instance này chưa nối Nguồn quốc gia» (409) | Không thêm biến môi trường hay dịch vụ mới, nên không phải sửa compose; chữ ký dùng hạ tầng PKI sẵn có. Giả định mô phỏng: instance nào nằm trong danh sách và có chứng thư do gốc quốc gia cấp thì được phát hành lớp quốc gia — ghi rõ ở tài liệu |
| D12 | Phiên bản và ngày của bản phát hành | Với mỗi thủ tục: `version` = số lớn tiếp theo (`x.0.0` → `(x+1).0.0`) của bản mới nhất trong danh mục nguồn quốc gia hay `releases.json`; `effectiveFrom` = `effective_from` của luật mới (đây là ngày bản có hiệu lực, tỉnh nâng cấp từ ngày đó). Thủ tục chưa có bản quốc gia nào (1.000894...) vẫn được phát hành từ `services/` ở Nguồn quốc gia làm gốc | Dùng đúng cơ chế M02 «nâng cấp từ ngày» |
| D13 | Guard vai Bộ | Thêm `boOnly` (chỉ `designer-bo`) cho các tuyến ghi của bản cập nhật; tuyến đọc dùng `designerAny`. `routes/roles.test.js` được mở rộng: danh sách tuyến Bộ-ghi, và test «Sở nhận 403 trên tuyến `boOnly`». DESIGN.md sửa trước: dải chữ vai Bộ ở Xưởng/Kho vẫn «chỉ xem»; trang `/cap-nhat-luat` là nơi duy nhất Bộ ghi, có dải chữ riêng | Bộ không được ghi vào Xưởng/Kho; chỉ ghi bản cập nhật luật |
| D14 | Màn hình `/cap-nhat-luat` | Trang mới, nav chỉ cho Sở và Bộ. Ba phần: «Tác động» (bảng D4, nút «Soạn bản cập nhật» chọn nguồn AI hoặc bảng đối chiếu), «Duyệt» (danh sách dòng, hai đoạn trích cạnh nhau, chip «do AI soạn» / «bảng đối chiếu», chip kiểm nguyên văn, nút chấp nhận / sửa / bác, vết quyết định) và «Thủ tục và phát hành» (D9, nút «Duyệt», «Phát hành», kết quả từng thủ tục). Con số D10 ở đầu phần Duyệt. Theo `DESIGN.md` (cập nhật trước), 44px dưới 1024px, kiểm bằng trình duyệt thật ở 1280 và 390px, không có màu xanh trên kết quả rỗng/lỗi/cũ | Bài học M05 về giao diện |
| D15 | Trang URI Điều luật | `/id/law/...` (trang Next và JSON-LD): hiện chip trạng thái theo ngày xét (đọc `?asOf=` hay dải «Xem như ngày»), `validFrom`, `validThrough`; điều bị thay thế (`isReplacedBy`) có liên kết sang điều mới khi bảng đối chiếu có hàng | P1 của kế hoạch |
| D16 | Lưu vết sổ phát hành | Mỗi lần phát hành ghi vào `api.law_updates.published` `{code, ref, version, at, by}` và `law_update_items.review`. Không thêm loại sự kiện vào sổ băm `package_events` (CHECK cố định) | Tránh đổi ràng buộc sổ băm của M02 |
| D17 | e2e | Khối «M07» trong `scripts/e2e.sh` đặt trước khối khách (như M06): tuyến tác động, soạn bản nháp từ bảng đối chiếu (không cần mô hình), quyết định, duyệt, phát hành báo 409 trên hcm (không có Nguồn quốc gia), `asOf` của `/public/ask` và của `/id/law`, vai Sở bị chặn ở tuyến Bộ. Phát hành thật và ký được kiểm bằng test tích hợp của `nationalSource` (khoá ký giả) và, nếu máy đủ RAM, một lần chạy thật trên stack `quoc-gia` + `hcm` ghi trong báo cáo | Không chạy `test-federation.sh` (xoá dữ liệu) |

## 4. Rủi ro và giới hạn nói thẳng

- Mô hình 4B có thể ghép sai; số đo D10 sẽ nói. Bản nháp AI không được tự duyệt; đường lui là bảng đối chiếu. Lời hứa «AI soạn» chỉ đúng với số đo ghi kèm.
- Hạn 24 giờ của Luật 2026 Điều 3 khoản 3 thay quy tắc 15 giờ cho **việc đăng ký hộ tịch** khi luật không quy định thời hạn; thủ tục trích lục thì luật giao nghị định (chưa ban hành). Dòng của Điều 5 Luật 2014 được ghép sang Điều 3 Luật 2026 với độ tin cậy do bảng đối chiếu ghi; riêng 2.000635 phần thời hạn Bộ sửa chữ trong bước «Thủ tục» hoặc chọn «bác» (giữ căn cứ cũ, chờ nghị định).
- Phát hành quốc gia lúc chạy nằm trong bộ nhớ; khởi động lại Nguồn quốc gia thì mất cho tới khi phát hành lại. Danh sách instance được phép phát hành là tệp dữ liệu mô phỏng.
- Phiên bản thủ tục theo ngày chỉ biết những gói mà instance đã giữ; gói chưa kéo về chưa có trong `versionAt`.
- `asOf` công khai: ai cũng đặt được ngày; dữ liệu pháp lý chưa có người rà (nhãn «chưa có người rà»).
- Đồng Nai: chỉ trình diễn được bước nâng cấp khi có Nguồn quốc gia nối; trên máy một stack chỉ xem được tác động và bản nháp.

## 5. Việc để người xây tự quyết

Tên trường mới trong JSON, cách chia tệp mã, văn bản chip, thứ tự cột, cách đặt tên test và commit, cách làm hàng đợi chạy nền (hàng đợi trong bộ nhớ, như `llmQueue`), cách mã hoá chữ ký (miễn là dùng `pki.js` sẵn có), lời nhắc cho mô hình và độ dài ngưỡng trích. Mọi ngưỡng tự chọn ghi vào báo cáo.
