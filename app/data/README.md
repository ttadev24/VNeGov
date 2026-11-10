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

Curated legal knowledge for the four ward procedures. The assistant may only state what is here, so every article text is copied from an official source, never written from memory. Loaded into `api.laws`, `api.law_articles` and `api.services` by `app/server/seed.js` when the app starts (upsert; a service whose `updated_by` is not `seed` was edited by a designer and is left alone).

Law file: `{ slug, number, title, issuer, effectiveFrom, checkedAt, sourceUrl, articles: [{ number, title, text, replacedBy? }] }`. An annex is stored as a citable unit with `number: null` and `part: "phu-luc"` (id `<slug>/phu-luc`, URI `/id/law/<slug>/phu-luc`); its table is flattened to one row per line, wording and amounts unchanged. Only the articles a procedure cites or the assistant needs. `checkedAt` is the day the text was confirmed to be in force (04/11/2026 for all files). Article text keeps the official wording; line breaks separate khoản/điểm; footnote numbers of the consolidated texts are removed.

| File | Document | Text taken from |
|---|---|---|
| `luat-ho-tich-2014.json` | Luật Hộ tịch 60/2014/QH13 (Điều 5, 11, 13, 16, 17, 18) | Công báo số 1165+1166/2014, PDF linked from vanban.chinhphu.vn |
| `nd-123-2015.json` | NĐ 123/2015/NĐ-CP (Điều 2, 3, 9, 21, 22, 23) | Văn bản hợp nhất 401/VBHN-BTP ngày 22/01/2026 (includes NĐ 87/2020, 104/2022, 07/2025, 18/2026), PDF on chinhphu.vn |
| `nd-23-2015.json` | NĐ 23/2015/NĐ-CP (Điều 5, 7, 15, 18, 20, 21, 22) | Văn bản hợp nhất 753/VBHN-BTP (includes NĐ 07/2025, 280/2025, 18/2026), PDF on chinhphu.vn |
| `luat-hon-nhan-gia-dinh-2014.json` | Luật Hôn nhân và gia đình 52/2014/QH13 (Điều 8) | Công báo số 681+682/2014 |
| `nd-120-2025.json` | NĐ 120/2025/NĐ-CP, phân định thẩm quyền chính quyền 2 cấp (Điều 4, 5) | Công báo số 777+778/2025 |
| `nq-18-2026-hdnd-hcm.json` | Nghị quyết 18/2026/NQ-HĐND TP.HCM, lệ phí hộ tịch (Điều 1, 3, Phụ lục) | PDF on hdnd.hochiminhcity.gov.vn |
| `nd-104-2022.json` | NĐ 104/2022/NĐ-CP (Điều 14: khai thác thông tin cư trú, giấy tờ chứng minh cư trú) | Công báo số 965+966/2022 |
| `tt-04-2020-btp.json` | TT 04/2020/TT-BTP (Điều 2: ủy quyền đăng ký hộ tịch; TT 04/2024/TT-BTP không sửa Điều này) | Công báo số 679+680/2020 |
| `tt-226-2016-btc.json` | Thông tư 226/2016/TT-BTC, phí chứng thực (Điều 4) | The chinhphu.vn PDF is a scan; text from Lawgical.vn (secondary), table flattened to one row per line |

Service file (`<DVC code>.jsonld`, schema.org `GovernmentService`): code, documents, deadline and fee from the procedure page on the national portal (`dcterms:source`, vpcp.dichvucong.gov.vn, read 04/11/2026). `legislation` holds article ids (`<slug>/dieu-<n>`); the JSON-LD view turns them into `/id/law/...` URIs and adds `areaServed` (TP.HCM). `processingTime` is an ISO 8601 duration in working days; `x:processingTimeNote` and `offers.description` state only what a cited article says and name it; `seed.test.js` checks that every amount and deadline in them appears in a cited article. Where the portal states more than the stored articles (for example "không quá 23 ngày" for TTHN), it is left out. Fees: hộ tịch from NQ 18/2026/NQ-HĐND (Phụ lục; it applies to direct and postal submission), chứng thực from TT 226/2016/TT-BTC.

| Code | Procedure | Jurisdiction |
|---|---|---|
| 1.001193 | Đăng ký khai sinh | `noi-cu-tru` |
| 1.004873 | Cấp Giấy xác nhận tình trạng hôn nhân (issues a certificate, valid 6 months: NĐ 123 Điều 23) | `noi-cu-tru` |
| 1.000894 | Đăng ký kết hôn | `noi-cu-tru` |
| 2.000815 | Chứng thực bản sao từ bản chính | `bat-ky` (NĐ 23 Điều 5 khoản 5) |

### Cần xác minh

- Văn bản ban hành sau các bản hợp nhất trên (sau 01/2026) chưa được rà soát hết: kiểm tra lại NĐ 123/2015 và NĐ 23/2015 trên vbpl.vn trước khi trình diễn.
- Luật Hộ tịch 03/2026/QH16 thay Luật 60/2014/QH13 từ **01/3/2027**; NĐ 120/2025 cũng hết hiệu lực từ 01/3/2027 (Điều 23). Khi đó phải thay toàn bộ căn cứ hộ tịch.
- Luật Hôn nhân và gia đình có văn bản hợp nhất 121/VBHN-VPQH (2025); theo phần trích đã xem, lần sửa đổi chỉ thay cụm từ "Tòa án nhân dân cấp huyện", Điều 8 lấy từ Công báo 2014. Đối chiếu Điều 8 với bản hợp nhất.
- TT 226/2016/TT-BTC: còn hiệu lực theo Lawgical.vn; chưa đối chiếu được với bản chính thức dạng văn bản (PDF chinhphu.vn là bản quét).
- Lệ phí trên chỉ áp dụng khi nộp trực tiếp hoặc qua bưu chính (NQ 18/2026 Điều 1). Mức thu khi nộp trực tuyến chưa xác minh.
- Trang thủ tục ghi thời hạn TTHN "trường hợp phải xác minh thì không quá 23 ngày"; không tìm thấy căn cứ trong NĐ 123/2015 (bản hợp nhất) hay Phụ lục NĐ 120/2025, nên không đưa vào.
- Mục "Văn bản liên quan" trên congbao.chinhphu.vn không đầy đủ (trang TT 04/2020 ghi 0 văn bản sửa đổi dù TT 04/2024 đã sửa Điều 3), nên không dùng nó làm bằng chứng "chưa bị sửa đổi". Cần đối chiếu Luật Hộ tịch 2014, NĐ 104/2022 và TT 04/2020 (kể cả TT 03/2023/TT-BTP) với vbpl.vn.
- NĐ 104/2022 Điều 14 khoản 4 còn liệt kê "Chứng minh nhân dân"; giấy này đã hết giá trị sử dụng theo pháp luật về căn cước, nên thủ tục không nêu nó.
- Luật Hộ tịch Điều 5 khoản 3 (quy tắc "sau 15 giờ") áp dụng cho việc hộ tịch mà Luật không quy định thời hạn; Điều 16 khoản 2 và Điều 18 khoản 2 chỉ nói "ngay sau khi nhận đủ giấy tờ". Thủ tục khai sinh và kết hôn áp dụng quy tắc 15 giờ như trang Cổng DVC quốc gia; cần xác nhận đây là cách hiểu đúng.
- NĐ 123/2015 Điều 9 khoản 1 vẫn nhắc "Ủy ban nhân dân cấp huyện" (nguyên văn bản hợp nhất); thẩm quyền sau 01/7/2025 theo NĐ 120/2025 Điều 4.

## Ảnh chụp thủ tục quốc gia (`snapshots/services/*.jsonld`)

Bản chép giá trị quốc gia của ba thủ tục (1.000894, 1.004873, 2.000815), **chưa thẩm định và không có chữ ký**. Máy chủ đọc chúng một lần lúc khởi động (`server/snapshots.js`) và chỉ dùng khi instance không có gói quốc gia đã giữ: tra mã trả `source: 'snapshot'`, `locked: false`, và trang gắn nhãn «chưa thẩm định». `seed` không xuất bản chúng.

Mỗi tệp chỉ giữ `@type`, `identifier`, `name` và các khoá quốc gia của thủ tục (loại, cơ quan, lệ phí, thời hạn, thời hạn khi xác minh, giấy tờ, căn cứ, nơi nộp, nguồn); tên tệp phải là mã thủ tục. Mọi căn cứ phải có trong `laws/` và chưa bị thay thế. Một thủ tục chỉ có ở cấp quốc gia (như 2.000635 của M06) được đặt ở đây chứ không đặt trong `services/`, kèm Điều luật và văn bản lệ phí trong `laws/`.

Các tệp này được chép bằng `jq` (cài `jq` trên máy chạy lệnh), không gõ tay: từ `services/` cho ba thủ tục của TP.HCM, từ `national/services/` cho thủ tục chỉ có ở cấp quốc gia (2.000635; máy chủ nguồn quốc gia đọc cùng tệp đó để phát hành, còn `seed` không đọc thư mục này nên không xuất bản nó). Khi nguồn đổi một khoá quốc gia, test chống lệch trong `server/snapshots.test.js` báo lỗi cho đến khi chép lại:

```sh
cd app/data
for c in 1.000894 1.004873 2.000815 2.000635; do
  src=services; [ -f national/services/$c.jsonld ] && src=national/services
  jq '{"@type", identifier, name, serviceType, provider, offers, processingTime, "x:processingTimeNote", "x:verificationTime", documentsRequired, legislation, "x:jurisdiction", "dcterms:source"} | with_entries(select(.value != null))' $src/$c.jsonld > snapshots/services/$c.jsonld
done
```

## qtnb/hcm-3424.json

Internal processes (quy trình nội bộ) behind the ward-level procedures of TP.HCM, for the step tables on `/nguon`. Display only: nothing in the workshop or the flow reads it.

- Source: Quyết định 3424/QĐ-UBND of the Ủy ban nhân dân TP.HCM, 25/12/2025, which approves 201 processes of the Sở Tư pháp. Page: <https://vpub.hochiminhcity.gov.vn/portal/pages/2026-1-7/Quyet-dinh-so-3424-QD-UBND-ngay-25-12-2025-cua-UBNq8s6cee5qfza.aspx>, package: <https://vpub.hochiminhcity.gov.vn/portal/DinhKemTinBai/2026-01/QmPvnDkEFU2ii8u-3424.rar> (`QmPvnDkEFU2ii8u-3424.rar`, sha256 `b145e4a96817c78f6583ce9d0bdeea625d224be078b3eb426219d69349790fdc`, read 09/11/2026 UTC). The portal asks only that the source is named when the information is republished (footer of vpub.hochiminhcity.gov.vn).
- Kept: the 53 ward-level processes (folder `B.`: chứng thực 12, phổ biến giáo dục pháp luật 5, hộ tịch 33, nuôi con nuôi 3) and the 2 shared by province and ward (folder `C.`: 2.000635, 2.002516), 55 in all. `stt` is `B.<n>` or `C.<n>`, the number in the decision's list and in the file name (`B. QT 18.docx`). The 146 province-level processes are left out.
- Each process: `code` (from "Mã thủ tục" in the Word file, `null` when there is none), `name` (title of the file), `form`, `deadline` and `fee` (items 3, 4 and 5 of the header), `file` (folder and file name in the package) and `branches`. A branch is one table of steps. A process has several branches when the file has one table per case (chứng thực: «Trường hợp 1, 2, 3») or when one step has a merged cell with two rows (2.000635 and 2.002516, step 4: «Cấp xã» and «Sở Tư pháp»; the Sở Tư pháp row says "Thực hiện tiếp bước 6", so its branch has no step 5).
- Each step: `no`, `content`, `role`, `time` and `remark` (the "Ghi chú" column) are the cell text as typed, paragraphs of one cell joined by a newline and empty paragraphs dropped; `hours` and `days` are what `parseTime` (`app/server/qtnb.js`) reads from `time`.
- `parseTime` reads a cell only when it is one number and one unit (`giờ` or `ngày`, decimal comma or point), optionally followed by «làm việc» and a clause in brackets, or the same inside «Giờ hành chính (...)». "Theo Giấy hẹn", an empty cell, a range ("1-2 giờ", "từ 01 đến 02 giờ"), an alternative ("hoặc"), a compound time ("1 giờ 30 phút"), a bound ("không quá", "tối đa", "khoảng"), a fraction ("1/8 ngày") and a cell that lists alternatives line by line give `null` for both. A second deadline in the brackets (for example the verification case) is not added; the branch `note` says so.
- `totalHours` / `totalDays` is the sum of the timed steps of a branch when all of them use one unit (`computed: true`). The step «Theo Giấy hẹn» is not part of the processing time and is named in `note`. A branch that mixes hours and days, or has a cell `parseTime` cannot read, has no total (`computed: false`) and its `note` names the steps: 15 of the 79 branches (chứng thực B.6 to B.9, giám hộ B.37, thay đổi hộ tịch B.42 and B.43). Totals are computed from the cells, the decision states none.
- Known quirks of the source, kept as they are: the code `1.004884` is written in both B.20 (đăng ký lại khai sinh) and B.30 (đăng ký lại kết hôn); B.51 has two consecutive steps both numbered "Bước 4"; B.51's step "25 ngày" has no "làm việc".

Regenerate (Python 3 standard library; the package is a .rar, unpack it first with `unrar x` or `bsdtar -xf`):

```sh
mkdir -p /tmp/qtnb && bsdtar -xf QmPvnDkEFU2ii8u-3424.rar -C /tmp/qtnb   # or: unrar x QmPvnDkEFU2ii8u-3424.rar /tmp/qtnb/
python3 -I scripts/build-qtnb.py /tmp/qtnb --rar QmPvnDkEFU2ii8u-3424.rar --out app/data/qtnb/hcm-3424.json
```

The script checks the sha256 of the `.rar` (`--rar` is optional), the counts above and the five demo codes (2.000635, 1.001193, 1.000894, 1.004873, 2.000815), and exits with an error if one is wrong. It prints the real counts and `55 quy trình -> app/data/qtnb/hcm-3424.json`.
