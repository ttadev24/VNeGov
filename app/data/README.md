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
# Data files

## areas-hcm.csv

HCMC rows of the legacy-to-2025 ward mapping, one row per (old unit, new unit) pair: 493 rows, 168 distinct new wards.
Loaded into `api.areas` and `api.legacy_areas` by `app/sql/002_areas.sql`.

- Source: [tranngocminhhieu/vietnamadminunits](https://github.com/tranngocminhhieu/vietnamadminunits), file `data/processed/convert_legacy_2025_with_location_and_default_ward.csv`, pinned to commit `7fac8c45805aad9916b17237c54baf4502303b93`.
- Licence: MIT, copyright Tran Ngoc Minh Hieu and contributors (`LICENSES/MIT.txt`, declared in `REUSE.toml`).
- Filter: `newProvince = 'Thành phố Hồ Chí Minh'`. Old units come from HCMC, Bình Dương and Bà Rịa - Vũng Tàu.
- Columns: `old_code,old_name,old_district,old_province,new_code,new_name,new_type,is_default,new_lat,new_lon`. Codes have the upstream `.0` stripped; `new_type` is `phuong`, `xa` or `dac-khu`. `is_default` is true for the upstream default new ward, and for an old unit with a single candidate.

One row (Huyện Côn Đảo, which became Đặc khu Côn Đảo as a whole) has no old ward; it supplies the new area only and is skipped for `api.legacy_areas` (492 rows).

Regenerate (needs network, Node 22):

```sh
node scripts/build-areas.mjs
```

To move to a newer upstream, change `SHA` in `scripts/build-areas.mjs` and re-run. Existing databases pick up the data on the next `docker compose up` (the load is an upsert).

## areas-dong-nai.csv

Cùng định dạng, nguồn, giấy phép và tập lệnh với `areas-hcm.csv`, cho instance Đồng Nai (`newProvince = 'Tỉnh Đồng Nai'`, mã tỉnh 75): 271 hàng, 95 phường, xã mới. Đơn vị cũ gồm cả Bình Phước. `app/compose.yml` gắn tệp theo biến `AREAS_FILE`.

```sh
node scripts/build-areas.mjs --province "Tỉnh Đồng Nai" --out app/data/areas-dong-nai.csv
```

## areas-vn-names.csv

Every old and new ward name outside HCMC (rows with `newProvince` other than HCMC), one row per distinct (normalised name, 2025 province): 10,501 rows. The assistant reads it at start-up to flag a place outside HCMC instead of routing it. Same source, commit, licence and script as `areas-hcm.csv`.

- Columns: `name,province`. `name` is the first spelling seen ("Phường Phúc Xá"); `province` is the upstream `newProvinceShort` ("Hà Nội").

## laws/*.json, services/*.jsonld

Curated legal knowledge for the four ward procedures and for the national-only procedure 2.000635 (below). The assistant may only state what is here, so every article text is copied from an official source, never written from memory. Loaded into `api.laws`, `api.law_articles` and `api.services` by `app/server/seed.js` when the app starts (upsert; a service whose `updated_by` is not `seed` was edited by a designer and is left alone).

Law file: `{ slug, number, title, issuer, effectiveFrom, effectiveTo?, checkedAt, sourceUrl, articles: [{ number, title, text, replacedBy? }] }`. An annex is stored as a citable unit with `number: null` and `part: "phu-luc"` (id `<slug>/phu-luc`, URI `/id/law/<slug>/phu-luc`); its table is flattened to one row per line, wording and amounts unchanged. Only the articles a procedure cites or the assistant needs, except `luat-ho-tich-2026.json`, which holds all 30 articles because M07 reads the whole law for its effects. `checkedAt` is the day the text was confirmed (04/11/2026 for the first nine files, 10/11/2026 for the three added by M06). `effectiveFrom` is the day the law takes effect; a law whose day has not come is stored but not used (see "Chốt chặn hiệu lực" below). Article text keeps the official wording; line breaks separate khoản/điểm; footnote numbers of the consolidated texts are removed.

| File | Document | Text taken from |
|---|---|---|
| `luat-ho-tich-2014.json` | Luật Hộ tịch 60/2014/QH13 (Điều 5, 11, 13, 16, 17, 18; Điều 32, 33, 34 on khai tử added 28/11/2026; Điều 48, 50 on ghi chú ly hôn added 26/11/2026; Điều 26, 27, 28 on thay đổi, cải chính hộ tịch added 02/12/2026, read from the text layer of the same Công báo PDF at congbaocdn.chinhphu.vn/CongBaoCP/VanBan/2014/11/5264/10513-1-201411651166-602014qh13pdf, sha256 not checked again) | Công báo số 1165+1166/2014 (PDF on congbao.chinhphu.vn, sha256 `0fcaae3feaa15b873847ed7d5c25879e453cb95d4ccd8e077bc4aad0f478a359`; the vanban.chinhphu.vn PDF is a scan; Điều 32, 33, 34 chép từ thuvienphapluat.vn/van-ban/Quyen-dan-su/Luat-Ho-tich-2014-259727.aspx, đối chiếu bản PDF OCR trên pbgdpl.haiphong.gov.vn, chưa đối chiếu Công báo) |
| `nd-123-2015.json` | NĐ 123/2015/NĐ-CP (Điều 2, 3, 9, 21, 22, 23; Điều 37, 38, 39 on ghi chú ly hôn added 26/11/2026; Điều 24, 25, 26, 27 on đăng ký lại khai sinh, kết hôn added 02/12/2026, read from the same PDF, sha256 checked again, footnote numbers left out) | Văn bản hợp nhất 401/VBHN-BTP ngày 22/01/2026 (includes NĐ 87/2020, 104/2022, 07/2025, 18/2026), PDF on chinhphu.vn (sha256 `58bb8e86d56860d23366139980ed33ca1cfe540169d1c9af997c9f239711cd42`) |
| `nd-23-2015.json` | NĐ 23/2015/NĐ-CP (Điều 5, 7, 15, 18, 20, 21, 22; Điều 24, 25 on chứng thực chữ ký added 02/12/2026, footnote numbers left out) | Văn bản hợp nhất 753/VBHN-BTP (includes NĐ 07/2025, 280/2025, 18/2026), PDF on chinhphu.vn (https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/01/753-vbhn-btp.pdf, sha256 `f90527020016496908f56ac8d763757adcdc16aae0c7f352be1f21fca012c26d`, read 02/12/2026) |
| `luat-hon-nhan-gia-dinh-2014.json` | Luật Hôn nhân và gia đình 52/2014/QH13 (Điều 8) | Công báo số 681+682/2014 |
| `nd-120-2025.json` | NĐ 120/2025/NĐ-CP, phân định thẩm quyền chính quyền 2 cấp (Điều 4, 5) | Công báo số 777+778/2025 |
| `nq-18-2026-hdnd-hcm.json` | Nghị quyết 18/2026/NQ-HĐND TP.HCM, lệ phí hộ tịch (Điều 1, 3, Phụ lục) | PDF on hdnd.hochiminhcity.gov.vn |
| `nd-104-2022.json` | NĐ 104/2022/NĐ-CP (Điều 14: khai thác thông tin cư trú, giấy tờ chứng minh cư trú) | Công báo số 965+966/2022 |
| `tt-04-2020-btp.json` | TT 04/2020/TT-BTP (Điều 2: ủy quyền đăng ký hộ tịch; TT 04/2024/TT-BTP không sửa Điều này) | Công báo số 679+680/2020 |
| `tt-226-2016-btc.json` | Thông tư 226/2016/TT-BTC, phí chứng thực (Điều 4) | The chinhphu.vn PDF is a scan; text from Lawgical.vn (secondary), table flattened to one row per line |
| `luat-ho-tich-2026.json` | Luật Hộ tịch 03/2026/QH16, đủ 30 điều, thông qua 23/4/2026, **có hiệu lực 01/3/2027** (`effectiveFrom: 2027-03-01`) | Công báo số 285 ngày 27/5/2026, PDF có lớp chữ ký số, sha256 `1028dfe0dfb2fac451f9e6ea38c846d954fcbc278a43e5385605163f80e44855`, đọc 10/11/2026. Bản quét trên vanban.chinhphu.vn không dùng làm nguồn chữ |
| `tt-281-2016-btc.json` | Thông tư 281/2016/TT-BTC (Điều 4: mức phí khai thác, sử dụng thông tin trong cơ sở dữ liệu hộ tịch; Điều 5: trường hợp miễn). Bản gốc 2016, chưa đối chiếu văn bản sửa đổi | Công báo số 1285+1286 ngày 31/12/2016, đọc 10/11/2026 |
| `tt-85-2019-btc.json` | Thông tư 85/2019/TT-BTC (Điều 5). Lưu **bản gốc 2019**; TT 106/2021/TT-BTC đã sửa khoản 2 và chưa được nạp (xem `thong-tu-106-2021` trong `docs/du-lieu-can-xac-minh.md`) | Công báo số 01+02 ngày 01/01/2020, đọc 10/11/2026 |

Service file (`<DVC code>.jsonld`, schema.org `GovernmentService`): code, documents, deadline and fee from the procedure page on the national portal (`dcterms:source`, vpcp.dichvucong.gov.vn, read 04/11/2026). `x:portalUrl` is the procedure's page on the new portal, `https://dichvucong.gov.vn/thu-tuc-hanh-chinh/<id>`, where the citizen picks the ward and presses «Nộp hồ sơ»; the button «Nộp trên Cổng Dịch vụ công» of the checklist opens it. The id is the portal's own, read on 05/12/2026 from the public search of the portal page (the search box answers with it for the procedure code), not built from the code: the old portal address opens the new portal's home page. `legislation` holds article ids (`<slug>/dieu-<n>`); the JSON-LD view turns them into `/id/law/...` URIs and adds `areaServed` (TP.HCM). `processingTime` is an ISO 8601 duration in working days; `x:processingTimeNote` and `offers.description` state only what a cited article says and name it; `seed.test.js` checks that every amount and deadline in them appears in a cited article. Where the portal states more than the stored articles (for example "không quá 23 ngày" for TTHN), it is left out. Fees: hộ tịch from NQ 18/2026/NQ-HĐND (Phụ lục; it applies to direct and postal submission), chứng thực from TT 226/2016/TT-BTC.

| Code | Procedure | Jurisdiction |
|---|---|---|
| 1.001193 | Đăng ký khai sinh | `noi-cu-tru` |
| 1.004873 | Cấp Giấy xác nhận tình trạng hôn nhân (giấy có giá trị 6 tháng: NĐ 123 Điều 23) | `noi-cu-tru` |
| 1.000894 | Đăng ký kết hôn | `noi-cu-tru` |
| 2.000815 | Chứng thực bản sao từ bản chính | `bat-ky` (NĐ 23 Điều 5 khoản 5) |
| 1.004884 | Đăng ký lại khai sinh (page read 02/12/2026; the page still gives the 25-day ceiling for verification that NĐ 18/2026 removed, the file follows the decree) | `noi-cu-tru` |
| 1.004746 | Đăng ký lại kết hôn (page read 02/12/2026, the H44 province version of the national procedure; same note on the 25-day ceiling) | `noi-cu-tru` |
| 2.000884 | Chứng thực chữ ký trong các giấy tờ, văn bản (page read 02/12/2026) | `bat-ky` |

### Chốt chặn hiệu lực

Một luật nạp vào `laws/` với `effectiveFrom` ở tương lai (Luật Hộ tịch 2026: 01/3/2027) nằm trong kho nhưng **chưa được dùng**. Hàm thuần `inForce(effectiveFrom, today)` (`server/lawTime.js`) so ngày hiệu lực với ngày hôm nay theo giờ Việt Nam, lấy từ đồng hồ máy chủ; luật không có ngày được coi là đang hiệu lực. Ba nơi dùng nó:

- Trợ lý (`rag.retrieve`) bỏ đoạn của điều luật thuộc luật chưa hiệu lực trước khi cắt lấy k đoạn, nên trợ lý không trích nó.
- Bộ chọn căn cứ của Xưởng (`GET /api/designer/articles`) không liệt kê điều của luật chưa hiệu lực.
- `citationStatus` trả thêm trạng thái `pending` («chưa có hiệu lực», kèm `effectiveFrom`) sau `missing` và `replaced`. `pending` chỉ **cảnh báo**: Kho hiện chip «Có căn cứ chưa có hiệu lực», Xưởng, sau khi bấm «Tra mã», hiện dòng «Căn cứ chưa có hiệu lực: …» ở ô Mã thủ tục, ô căn cứ và hộp xác nhận xuất bản, gói vẫn cài và thủ tục vẫn xuất bản được.

Dữ liệu `services/` và các ảnh chụp thì bị cấm dẫn điều luật chưa hiệu lực (`server/lawsInForce.test.js`). Trang `/id/law/<luật>/<điều>` vẫn mở được điều chưa hiệu lực và ghi `validFrom`; `/id/graph.jsonld` vẫn liệt kê mọi điều, mỗi điều mang `validFrom`. Danh sách luật (kèm `effective_from`) được trợ lý nạp một lần cho cả tiến trình, nên đổi `effectiveFrom` của một tệp luật cần khởi động lại ứng dụng; riêng ngày hôm nay được đọc lại ở mỗi câu hỏi, và một luật mới thêm lúc khởi động được nạp lại ở một câu hỏi sau đó, sau khi một câu hỏi đã gặp điều của nó (tối đa 30 giây một lần). Ghi chú AI cho cán bộ (`missingDocuments` trong `server/notes.js`) dẫn căn cứ đầu tiên của thủ tục mà không kiểm ngày hiệu lực; chỉ `services/` và ảnh chụp được test bảo đảm không dẫn điều chưa hiệu lực.

### Ngày cuối còn hiệu lực (`effectiveTo`)

`effectiveTo` (tuỳ chọn, `YYYY-MM-DD`) là ngày cuối cùng luật còn hiệu lực, tính cả ngày đó; vắng thì luật chưa có ngày hết. `seed` ghi nó vào `api.laws.effective_to` (migration `010_law_validity.sql`). Hàm thuần `lawInForce(law, today)` và `lawStatus(law, today)` (`server/lawTime.js`) dùng cả hai đầu; sau `effectiveTo` luật bị xử lý như luật chưa hiệu lực ở trợ lý và bộ chọn căn cứ, và căn cứ mang trạng thái `expired` («hết hiệu lực», kèm `effectiveTo`). Hiện chỉ `luat-ho-tich-2014.json` có `effectiveTo: "2027-02-28"`, đọc từ Luật 03/2026/QH16 Điều 29 khoản 2. `nd-123-2015.json` và `nd-120-2025.json` **để trống có chủ ý**: chưa có văn bản nói chúng hết hiệu lực khi nào (`docs/du-lieu-can-xac-minh.md`, `ngay-het-hieu-luc-nd-123-nd-120`). Không thêm `effectiveTo` cho luật khác khi chưa có nguồn.

### Thủ tục chỉ có ảnh chụp (2.000635)

2.000635 (Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh) không nằm trong `services/`: bản gốc của nó là `snapshots/services/2.000635.jsonld`. `seed` chỉ đọc `services/`, nên 2.000635 không tự xuất bản; người soạn điền nó vào Xưởng bằng Tra mã (xem mục dưới).

Giá trị của 2.000635 lấy từ văn bản đã đọc được, không quét Cổng dịch vụ công (xem README gốc, «Hạn chế đã biết»):

- Phí **8.000 đồng là phí khai thác, sử dụng thông tin trong cơ sở dữ liệu hộ tịch** (TT 281/2016/TT-BTC Điều 4), không phải lệ phí của HĐND; NQ 18/2026 không có dòng trích lục. Câu «miễn cho gia đình có công, hộ nghèo, người khuyết tật» chỉ có trên Cổng cũ, không có trong QĐ 85/QĐ-BTP hay Cổng mới, và chưa tìm thấy căn cứ, nên **cố ý không đưa vào**.
- Thời hạn `P1D` (ngày làm việc) kèm `x:processingTimeNote` theo Luật Hộ tịch 2014 Điều 5 khoản 3, như các thủ tục khai sinh, kết hôn. Cổng cũ và Cổng mới ghi khác nhau về thời hạn, cơ quan thực hiện và giấy tờ; sổ bằng chứng ghi mức «các nguồn lệch nhau».
- `x:jurisdiction: noi-cu-tru` là lựa chọn an toàn, **chưa xác minh**: điều luật cho phép nộp ở nơi khác chưa có trong `laws/`.
- Mọi con số và thời hạn trong mô tả phải có trong điều luật được dẫn (`server/seed.test.js` chạy quy tắc này cho cả thư mục này).

### Cần xác minh

- Văn bản ban hành sau các bản hợp nhất trên (sau 01/2026) chưa được rà soát hết: kiểm tra lại NĐ 123/2015 và NĐ 23/2015 trên vbpl.vn trước khi trình diễn.
- Luật Hộ tịch 03/2026/QH16 thay Luật 60/2014/QH13 từ **01/3/2027**. Khi đó phải thay toàn bộ căn cứ hộ tịch. Ghi chú cũ của tệp này nói NĐ 120/2025 cũng hết hiệu lực từ 01/3/2027 theo Điều 23 của nghị định, nhưng Điều 23 chưa có trong kho nên dòng đó chưa kiểm được; Luật 2026 Điều 29 khoản 2 chỉ nêu Luật 60/2014/QH13 hết hiệu lực.
- Luật Hôn nhân và gia đình có văn bản hợp nhất 121/VBHN-VPQH (2025); theo phần trích đã xem, lần sửa đổi chỉ thay cụm từ "Tòa án nhân dân cấp huyện", Điều 8 lấy từ Công báo 2014. Đối chiếu Điều 8 với bản hợp nhất.
- TT 226/2016/TT-BTC: còn hiệu lực theo Lawgical.vn; chưa đối chiếu được với bản chính thức dạng văn bản (PDF chinhphu.vn là bản quét).
- Lệ phí trên chỉ áp dụng khi nộp trực tiếp hoặc qua bưu chính (NQ 18/2026 Điều 1). Mức thu khi nộp trực tuyến chưa xác minh.
- Trang thủ tục ghi thời hạn TTHN "trường hợp phải xác minh thì không quá 23 ngày"; không tìm thấy căn cứ trong NĐ 123/2015 (bản hợp nhất) hay Phụ lục NĐ 120/2025, nên không đưa vào.
- Mục "Văn bản liên quan" trên congbao.chinhphu.vn không đầy đủ (trang TT 04/2020 ghi 0 văn bản sửa đổi dù TT 04/2024 đã sửa Điều 3), nên không dùng nó làm bằng chứng "chưa bị sửa đổi". Cần đối chiếu Luật Hộ tịch 2014, NĐ 104/2022 và TT 04/2020 (kể cả TT 03/2023/TT-BTP) với vbpl.vn.
- NĐ 104/2022 Điều 14 khoản 4 còn liệt kê "Chứng minh nhân dân"; giấy này đã hết giá trị sử dụng theo pháp luật về căn cước, nên thủ tục không nêu nó.
- Luật Hộ tịch Điều 5 khoản 3 (quy tắc "sau 15 giờ") áp dụng cho việc hộ tịch mà Luật không quy định thời hạn; Điều 16 khoản 2 và Điều 18 khoản 2 chỉ nói "ngay sau khi nhận đủ giấy tờ". Thủ tục khai sinh và kết hôn áp dụng quy tắc 15 giờ như trang Cổng DVC quốc gia; cần xác nhận đây là cách hiểu đúng.
- NĐ 123/2015 Điều 9 khoản 1 vẫn nhắc "Ủy ban nhân dân cấp huyện" (nguyên văn bản hợp nhất); thẩm quyền sau 01/7/2025 theo NĐ 120/2025 Điều 4.

Các điểm do M06 thêm (nguồn, lý do và chỗ phải sửa của từng điểm nằm ở [`docs/du-lieu-can-xac-minh.md`](../../docs/du-lieu-can-xac-minh.md); danh sách gốc là mảng `verify` của `evidence/evidence.json`, trang `/nguon` hiện cùng danh sách):

- Chưa có người có chuyên môn pháp lý rà dữ liệu nào trong thư mục này; dải chữ «Chưa có người có chuyên môn pháp lý rà dữ liệu này.» hiện ở đầu trang `/nguon` cho tới khi có.
- 2.000635: 8.000 đồng là «phí» (TT 281, QĐ 85/QĐ-BTP) hay «lệ phí» (Luật Hộ tịch 2014 Điều 11, Cổng cũ), và có diện miễn hay không; cơ quan thực hiện sau 01/7/2025; nơi nộp hồ sơ (`noi-cu-tru` đang là lựa chọn an toàn).
- Cổng dịch vụ công cũ (vpcp.dichvucong.gov.vn) và Cổng mới (dichvucong.gov.vn) ghi khác nhau về thời hạn, phí, cơ quan thực hiện và giấy tờ; chưa biết bên nào là chính thức hiện hành.
- Luật Hộ tịch 2026 không có điều riêng về «trích lục»; Điều 29 khoản 4 điểm c giao Chính phủ quy định cấp bản sao giấy tờ hộ tịch và nghị định hướng dẫn chưa ban hành. Từ 01/3/2027, NĐ 123/2015 và NĐ 120/2025 còn được áp dụng hay bị thay bằng nghị định mới thì chưa kiểm được: Luật 2026 không nhắc tên hai nghị định này.
- QĐ 163/QĐ-BTP (16/01/2026) chưa lấy được toàn văn; giá trị 2.000635 lấy từ QĐ 85/QĐ-BTP, Cổng cũ và TT 281.
- TT 85/2019 được lưu bản gốc, TT 106/2021 đã sửa khoản 2 và chưa nạp; TT 281/2016 chưa đối chiếu văn bản sửa đổi. Hai tệp PDF Công báo của các Thông tư này (tải từ `g7.cdnchinhphu.vn`) có chữ ký số mà `pdfsig` không xác thực được.
- QĐ 3424/QĐ-UBND: 201 tệp Word không có số, ngày hay chữ ký riêng; chỉ PDF quyết định có ký số, và Cổng Văn phòng UBND Thành phố là nơi đăng chứ không phải Công báo nên chưa loại trừ được quyết định mới hơn. Mã `1.004884` xuất hiện hai lần trong nguồn (B.20 đăng ký lại khai sinh và B.30 đăng ký lại kết hôn).
- Đồng Nai: không tìm thấy văn bản quy trình nội bộ hộ tịch cấp xã (QĐ 2151/2025 và QĐ 390/2026 chỉ công bố danh mục); hàng Đồng Nai của bảng so sánh ghi «không tìm thấy văn bản».

## forms/*.json

Bố cục tờ khai của năm thủ tục hộ tịch (đăng ký khai sinh, kết hôn, đăng ký lại khai sinh, đăng ký lại kết hôn, cấp Giấy xác nhận tình trạng hôn nhân), để `server/toKhai.js` vẽ tờ khai điền sẵn và mẫu trống. Mỗi tệp chép nguyên văn một mẫu ở Phụ lục 5 «Tờ khai đăng ký hộ tịch được đăng tải trên Cổng thông tin điện tử của Bộ Tư pháp, cơ quan đăng ký hộ tịch, người dân tự in, sử dụng» của văn bản hợp nhất 3884/VBHN-BTP ngày 12/7/2024 (Thông tư 04/2020/TT-BTP, sửa đổi bởi Thông tư 04/2024/TT-BTP): <https://datafiles.chinhphu.vn/cpp/files/vbpq/2024/8/3884-vbhn-btp.pdf>, 72 trang, sha256 `835213164fbc8ae545d19fe76ef6d23aacdd287dfc3ad244ccf6e6d27b3fe945`, đọc 05/12/2026.

| Tệp | Mẫu | Trang (mẫu, chú thích) |
|---|---|---|
| `1.001193.json` | Tờ khai đăng ký khai sinh | 33, 34 |
| `1.000894.json` | Tờ khai đăng ký kết hôn | 35, 36 |
| `1.004884.json` | Tờ khai đăng ký lại khai sinh | 59, 60 |
| `1.004746.json` | Tờ khai đăng ký lại kết hôn | 61, 62 |
| `1.004873.json` | Tờ khai cấp Giấy xác nhận tình trạng hôn nhân | 69, 70 |

- PDF là bản quét, không có lớp chữ: chữ được chép từ ảnh trang và đối chiếu bằng mắt, giữ cả lỗi của bản gốc (ví dụ «và và» ở chú thích (4) của tờ khai khai sinh). Số chú thích của văn bản hợp nhất ở chân mỗi trang quét không chép.
- Dạng tệp: `source` (`title` in trên tờ khai, văn bản, `url`, `sha256`, `pages`, `checked`, `note`, `amendedBy`), `nationalHeader`, `photos` (hai ô dán ảnh của tờ khai kết hôn), `title`, `blocks` và `notes`. Một khối là `line` (nhãn và dòng chấm; `note` là số chú thích in nhỏ sau nhãn, `fields` là trường điền vào dòng, `more` là số dòng chấm thêm), `row` (nhiều `line` trên một dòng), `heading`, `text` (`align: "right"` cho dòng nơi làm và ngày), `table` (`head` và `rows`, mỗi hàng có `fields` theo cột), `sign` (người ký) hoặc `copies` (ô «Đề nghị cấp bản sao»). `notes` in thành trang «Chú thích:».
- Mọi trường trong `fields` phải là trường `x:fields` của thủ tục (`server/toKhai.test.js` kiểm). Giá trị dài hơn dòng chấm xuống các dòng tiếp theo.
- Không lấy được bản Word của văn bản: vbpl.vn trả 403, vbpl.moj.gov.vn không phân giải được, và Cổng Dịch vụ công không đính tệp mẫu cho năm mã này.
- Điều chỉnh sau đó: Thông tư 08/2025/TT-BTP ngày 12/6/2025 (<https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/6/tt-08-ban-cuoi.pdf>, trang chi tiết <https://chinhphu.vn/?classid=2629&docid=214029&pageid=27160>, 144 trang quét, sha256 `b42a7be081a4c827fdbc34692223d7730d54f3063a91ec56681814abe449143f`, đọc 05/12/2026 bằng Tesseract `vie` rồi đối chiếu trang 6–7 bằng mắt). Khoản 2 Điều 12 đổi cụm «chứng minh nhân dân» hoặc «CMND» trong biểu mẫu kèm Thông tư 04/2020/TT-BTP thành «Thẻ Căn cước công dân/Thẻ căn cước/Căn cước điện tử/Giấy chứng nhận căn cước»: cụm đó đã được thay nguyên văn trong `notes`. Khoản 3 Điều 12 quy định ghi địa giới hành chính theo 02 cấp hành chính hiện hành: chú thích gốc (ví dụ «03 cấp hành chính (xã, huyện, tỉnh)») giữ nguyên, và khoản 3 được in kèm. Phụ lục của Thông tư 08/2025 không có mẫu tờ khai hộ tịch nào. Ghi ở `source.amendedBy`; chưa kiểm văn bản sau 12/6/2025.
- Nguồn in trên tờ khai: cuối trang chú thích có khối «Nguồn mẫu: …, trang …: <địa chỉ>» và «Điều chỉnh theo …» kèm các điểm của `source.amendedBy.points`, dựng từ khoá `source` của tệp, để người cầm tờ khai đối chiếu được với bản gốc.

## Ảnh chụp thủ tục quốc gia (`snapshots/services/*.jsonld`)

Bản chép giá trị quốc gia của bốn thủ tục (1.000894, 1.004873, 2.000815 và 2.000635), **chưa thẩm định và không có chữ ký**. Máy chủ đọc chúng một lần lúc khởi động (`server/snapshots.js`) và chỉ dùng khi instance không có gói quốc gia đã giữ: tra mã trả `source: 'snapshot'`, `locked: false`, và trang gắn nhãn «chưa thẩm định». `seed` không xuất bản chúng.

Mỗi tệp chỉ giữ `@type`, `identifier`, `name` và các khoá quốc gia của thủ tục (loại, cơ quan, lệ phí, thời hạn, thời hạn khi xác minh, giấy tờ, căn cứ, nơi nộp, nguồn); tên tệp phải là mã thủ tục. Mọi căn cứ phải có trong `laws/` và chưa bị thay thế. Thủ tục chỉ có ảnh chụp (2.000635) không có bản ở `services/`; mọi Điều luật nó dẫn (kể cả TT 281/2016 và TT 85/2019) đã có trong `laws/`.

Các tệp này được chép bằng `jq` (cài `jq` trên máy chạy lệnh), không gõ tay: từ `services/` cho ba thủ tục của TP.HCM, còn 2.000635 không có bản ở `services/` nên tệp ảnh chụp của nó là bản gốc. Khi nguồn đổi một khoá quốc gia, test chống lệch trong `server/snapshots.test.js` báo lỗi cho đến khi chép lại:

```sh
cd app/data
for c in 1.000894 1.004873 2.000815; do
  [ -f services/$c.jsonld ] || continue
  jq '{"@type", identifier, name, serviceType, provider, offers, processingTime, "x:processingTimeNote", "x:verificationTime", documentsRequired, legislation, "x:jurisdiction", "dcterms:source"} | with_entries(select(.value != null))' $src/$c.jsonld > snapshots/services/$c.jsonld
done
```

## crosswalk/luat-ho-tich-2014-2026.json

Bảng đối chiếu Luật Hộ tịch 60/2014/QH13 → 03/2026/QH16, **làm tay** từ báo cáo điều tra nguồn, 26 hàng. Mỗi hàng: `id`, `from` (`article` và `quote` của Luật 2014), `to` (mảng cùng dạng của Luật 2026, rỗng khi điều bị bỏ), `change` (`giu-nguyen`, `doi-thoi-han`, `doi-noi-dung`, `bo`, `gop`, `cho-nghi-dinh`), `confidence` (`cao`, `trung-binh`, `can-xac-minh`) và `note`. Hàng trích lục (Luật 2026 không có điều riêng, Điều 29 khoản 4 điểm c giao Chính phủ) ghi `cho-nghi-dinh` và `can-xac-minh`.

Mọi điều được nhắc phải có trong `laws/` và mọi `quote` phải là đoạn con nguyên văn của điều luật đó (so sau khi chuẩn hoá Unicode NFC và khoảng trắng): `server/crosswalk.js` kiểm khi máy chủ khởi động, `server/crosswalk.test.js` kiểm lúc chạy test. Bảng chưa có người có chuyên môn rà; trang `/nguon` hiện nó kèm độ tin cậy từng hàng.

Việc AI ghép điều luật cũ sang điều luật mới được chấm với đáp án là hợp các điều `to` của các hàng có `from.article` là điều đó (`scripts/eval-law-mapping.mjs`). Vì thế sửa bảng này đổi đáp án chấm điểm. Hàng `ht-5-3` (thời hạn bản sao trích lục): xem `can-cu-thoi-han-trich-luc` trong `docs/du-lieu-can-xac-minh.md`.

## qtnb/hcm-3424.json

Quy trình nội bộ (QTNB) của các thủ tục cấp xã ở TP.HCM, để hiện bảng bước trên `/nguon`. Chỉ để hiển thị: Xưởng và luồng Flowable không đọc nó.

- Nguồn: Quyết định 3424/QĐ-UBND của Ủy ban nhân dân TP.HCM ngày 25/12/2025, phê duyệt 201 quy trình nội bộ của Sở Tư pháp. Trang đăng: <https://vpub.hochiminhcity.gov.vn/portal/pages/2026-1-7/Quyet-dinh-so-3424-QD-UBND-ngay-25-12-2025-cua-UBNq8s6cee5qfza.aspx>; gói đính kèm: <https://vpub.hochiminhcity.gov.vn/portal/DinhKemTinBai/2026-01/QmPvnDkEFU2ii8u-3424.rar> (tệp `QmPvnDkEFU2ii8u-3424.rar`, sha256 `b145e4a96817c78f6583ce9d0bdeea625d224be078b3eb426219d69349790fdc`, tải đêm 09/11/2026 UTC, tức sáng 10/11/2026 giờ Việt Nam). Cổng không trả lời `curl` mặc định: đặt `User-Agent` của trình duyệt khi tải. Cổng yêu cầu ghi rõ nguồn khi phát hành lại thông tin (chân trang vpub.hochiminhcity.gov.vn); nguồn được ghi ở đây, ở `COPYRIGHT.md` và ở trang `/nguon`.
- Giữ lại: 53 quy trình cấp xã (thư mục `B.`: chứng thực 12, phổ biến giáo dục pháp luật 5, hộ tịch 33, nuôi con nuôi 3) và 2 quy trình dùng chung cấp tỉnh và xã (thư mục `C.`: 2.000635, 2.002516), tổng 55. `stt` là `B.<n>` hoặc `C.<n>`, số thứ tự trong quyết định và trong tên tệp (`B. QT 18.docx`). 146 quy trình cấp tỉnh bị bỏ.
- Mỗi quy trình: `code` (từ «Mã thủ tục» trong tệp Word, `null` khi không có), `name`, `form`, `deadline` và `fee` (mục 3, 4, 5 của phần đầu), `file` (thư mục và tên tệp trong gói) và `branches`. Một nhánh là một bảng bước. Quy trình có nhiều nhánh khi tệp có một bảng cho mỗi trường hợp (chứng thực: «Trường hợp 1, 2, 3») hoặc khi một bước có ô gộp hai hàng (2.000635 và 2.002516, bước 4: «Cấp xã» và «Sở Tư pháp»; hàng Sở Tư pháp ghi «Thực hiện tiếp bước 6» nên nhánh của nó không có bước 5).
- Mỗi bước: `no`, `content`, `role`, `time` và `remark` (cột «Ghi chú») là chữ trong ô như đã gõ, các đoạn trong một ô nối bằng xuống dòng, đoạn rỗng bỏ; `hours` và `days` là số `parseTime` (`app/server/qtnb.js`) đọc được từ `time`.
- `parseTime` chỉ đọc ô có đúng một số và một đơn vị (`giờ` hoặc `ngày`, dấu phẩy hay dấu chấm thập phân), có thể theo sau là «làm việc» và một mệnh đề trong ngoặc, hoặc cùng dạng đó trong «Giờ hành chính (...)». «Theo Giấy hẹn», ô rỗng, khoảng ("1-2 giờ", "từ 01 đến 02 giờ"), lựa chọn ("hoặc"), thời gian ghép ("1 giờ 30 phút"), cận ("không quá", "tối đa", "khoảng"), phân số ("1/8 ngày") và ô liệt kê nhiều lựa chọn theo dòng đều cho `null` ở cả hai trường. Hạn thứ hai trong ngoặc (ví dụ trường hợp phải xác minh) không được cộng; `note` của nhánh nói rõ.
- `totalHours` / `totalDays` là tổng các bước có giờ của một nhánh khi mọi bước dùng cùng một đơn vị (`computed: true`). Bước «Theo Giấy hẹn» không tính vào thời gian giải quyết và được nêu trong `note`. Nhánh trộn giờ với ngày, hoặc có ô `parseTime` không đọc được, không có tổng (`computed: false`) và `note` gọi tên các bước: 15 trên 79 nhánh (chứng thực B.6 đến B.9, giám hộ B.37, thay đổi hộ tịch B.42 và B.43). Tổng do ta cộng từ các ô, quyết định không nêu tổng nào. Nhánh cấp xã của 2.000635 có 7 bước và `totalHours` 8.
- Điểm lạ của nguồn, giữ nguyên: mã `1.004884` ghi ở cả B.20 (đăng ký lại khai sinh) và B.30 (đăng ký lại kết hôn); B.51 có hai bước liền nhau đều ghi «Bước 4»; bước «25 ngày» của B.51 không có «làm việc». Các tệp Word không có số, ngày hay chữ ký riêng; chỉ PDF quyết định (`QD_QTNB_STP_signed.pdf` trong gói) được ký số.

Tái tạo (thư viện chuẩn Python 3; gói là tệp .rar nên giải nén bằng `bsdtar` hoặc `unrar`; chạy từ gốc kho mã; tệp tải về nằm trong thư mục tạm, không đặt trong kho mã để `reuse lint` và `git status` không thấy nó):

```sh
QTNB=$(mktemp -d)
curl -fL -A 'Mozilla/5.0' -o "$QTNB.rar" https://vpub.hochiminhcity.gov.vn/portal/DinhKemTinBai/2026-01/QmPvnDkEFU2ii8u-3424.rar
echo "b145e4a96817c78f6583ce9d0bdeea625d224be078b3eb426219d69349790fdc  $QTNB.rar" | sha256sum -c -
bsdtar -xf "$QTNB.rar" -C "$QTNB"   # hoặc: unrar x "$QTNB.rar" "$QTNB"/
python3 -I scripts/build-qtnb.py "$QTNB" --rar "$QTNB.rar" --out app/data/qtnb/hcm-3424.json
```

Tập lệnh kiểm sha256 của `.rar` (`--rar` không bắt buộc), các số đếm trên và năm mã demo (2.000635, 1.001193, 1.000894, 1.004873, 2.000815), và thoát với lỗi nếu có số sai. Nó in số đếm thật và `55 quy trình -> app/data/qtnb/hcm-3424.json`. `python3 -I scripts/build-qtnb.py --help` liệt kê tham số.

## qtnb/2.000635-cac-tinh.json

Bảng so sánh quy trình nội bộ của thủ tục 2.000635 giữa các tỉnh, hiện ở mục «Quy trình nội bộ» của `/nguon`. Mỗi tỉnh một mục: `id`, `name`, `status` (`co-van-ban` hoặc `khong-tim-thay`), `afterRestructure` (ban hành sau 01/7/2025 hay trước), `document` (số hiệu, ngày, cơ quan, `url`, `retrievedAt` 2026-11-10 và `sha256` của tệp đã tải), các bước nguyên văn, `totalHours` và `computed` (có phải ta cộng từ các ô hay không) và `note`. 7 mục:

| Tỉnh | Văn bản | Ghi chú |
|---|---|---|
| TP.HCM | QĐ 3424/QĐ-UBND (25/12/2025) | 7 bước, 8 giờ; lấy từ `hcm-3424.json`, nhánh cấp xã làm nhánh chuẩn để so |
| Hà Nội | QĐ 387/QĐ-TTPVHCC (30/3/2026) | phụ lục 05 |
| Cao Bằng | QĐ 40/QĐ-UBND (15/01/2026) | |
| Lạng Sơn | QĐ 1452/QĐ-UBND (29/6/2025) | ban hành trước 01/7/2025, chỉ để so hình dạng |
| An Giang | Thông báo 21/TB-TTHCC của xã Thạnh Đông (17/8/2026) theo QĐ 3727/QĐ-UBND | nguồn thứ cấp |
| Huế | QĐ 1367/QĐ-UBND (13/5/2025) | ban hành trước 01/7/2025, chỉ để so hình dạng |
| Đồng Nai | không tìm thấy văn bản | QĐ 2151/2025 và QĐ 390/2026 chỉ công bố danh mục; QĐ 1232 và 1292 không có hộ tịch |

`server/qtnb.js` đọc và kiểm hình dạng tệp khi máy chủ khởi động; `server/qtnb.test.js` kiểm số bước, tổng giờ và sha256.

## evidence/evidence.json

Sổ bằng chứng: nguồn của mọi con số trên `/nguon`. Ba mảng:

- `documents`: tài liệu đã đọc (`id`, `title`, `number`, `issuer`, `url`, `retrievedAt`, `sha256` hoặc `null` khi không có tệp để băm, `textLayer` là `true`, `false` hoặc `null` và `note`). 18 tài liệu; trong đó các bản quét (không có lớp chữ, máy không có OCR) chỉ được ghi chú chứ không dùng làm nguồn chữ.
- `claims`: các khẳng định (mã thủ tục hoặc điều luật `subject`, `field`, `value`, `sources` kèm `locator` và `quote`, `conflicts` là các giá trị lệch, `check`, `note`). 18 khẳng định, mỗi khẳng định ở một trong ba mức kiểm: **`khop-van-ban-goc`** (đoạn trích trùng từng chữ với văn bản chính thức đã đọc; với điều luật trong kho thì máy so), **`cac-nguon-lech-nhau`** (các nguồn ghi khác nhau, dữ liệu chọn một cách và ghi cả giá trị lệch) và **`chua-doi-chieu-duoc`** (chưa có văn bản gốc để so, hoặc giá trị là lựa chọn của đội). Không có mức nào gọi là «đã thẩm định», vì chưa có người có chuyên môn rà.
- `verify`: danh sách «cần xác minh» (`id`, `question`, `why`, nguồn). 15 mục. `docs/du-lieu-can-xac-minh.md` là bản người đọc; test `server/evidence.test.js` báo lỗi khi một `id` không có tiêu đề trong tài liệu đó.

`server/evidence.js` (`loadEvidence`) nạp và kiểm các tệp `evidence/`, `crosswalk/` và `qtnb/` một lần lúc khởi động; tệp sai hình dạng thì máy chủ không khởi động. Tài liệu được nhắc phải có trong `documents`, `sha256` phải hợp lệ, đoạn trích có vị trí là điều luật trong kho phải là đoạn con nguyên văn của điều đó, và khẳng định có giá trị lệch thì không được ở mức `khop-van-ban-goc`. Kết quả phục vụ ở `GET /public/evidence` (công khai, 60 lần mỗi phút mỗi IP), và trang `/nguon` đọc từ đó. Lệnh kiểm các tệp này:

```sh
cd app && node --test server/evidence.test.js server/crosswalk.test.js server/qtnb.test.js
```
