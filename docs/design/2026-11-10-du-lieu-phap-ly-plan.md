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
# M06 dữ liệu pháp lý và Nguồn quốc gia: kế hoạch thực hiện

> **Cho người thực hiện:** dùng superpowers:subagent-driven-development, từng tác vụ một. Bước dùng ô `- [ ]`.

**Mục tiêu:** nạp dữ liệu pháp lý thật (Luật Hộ tịch 2026, thủ tục 2.000635, quy trình nội bộ TP.HCM) kèm sổ bằng chứng và trang `/nguon`, với chốt chặn để luật chưa có hiệu lực không bị trích.

**Kiến trúc:** dữ liệu mới là tệp JSON/JSON-LD trong `app/data/` được kiểm bằng test; một mô-đun máy chủ nạp và kiểm sổ bằng chứng lúc khởi động và phát qua `GET /public/evidence`; trang Next.js `/nguon` đọc tuyến đó. Chốt chặn hiệu lực là hàm thuần dùng ở truy hồi của trợ lý, bộ chọn căn cứ, `citationStatus` và JSON-LD.

**Công nghệ:** Node 22 và 24, `node:test`, Fastify, Next.js export, Python 3 chuẩn cho script trích Word, không thêm thư viện.

**Thiết kế:** [2026-11-10-du-lieu-phap-ly-design.md](2026-11-10-du-lieu-phap-ly-design.md). Người thực hiện đọc cả hai. Mã `D<n>` trong kế hoạch là quyết định trong thiết kế.

## Ràng buộc chung

- Mọi tệp nguồn mới (js, mjs, py, sh, md, css) có tiêu đề giấy phép đầy đủ theo `CLAUDE.md` mục 2, gồm dòng đóng `// ====…`; tệp JSON/JSON-LD/CSV khai trong `REUSE.toml` (đã phủ bằng glob). Mã trong tệp đi ngay sau tiêu đề, không có chú thích mô tả.
- Dữ liệu pháp lý chép nguyên văn từ tệp trong `.superpowers/m06/research/` (đã tải từ nguồn chính thức, có sha256 trong `REPORT.md` mỗi thư mục); không viết từ trí nhớ, không sửa chính tả, bỏ số chú thích chân trang như quy ước cũ của `app/data/README.md`.
- Thư mục `.superpowers/` bị gitignore và không vào commit; test không được đọc nó.
- Tài liệu bằng tiếng Việt, định danh trong mã bằng tiếng Anh. Commit `<type>: <description>`, tác giả `ttadev24`, không `Co-authored-by`, không dấu vết công cụ AI.
- Không thêm thư viện, không sửa Dockerfile, compose, CI, hook; không đụng container hay volume `vnegov-*`, `edu_ecosystem_*`.
- Trước mỗi commit: `cd app && npm test`, `npm run lint`, `uvx reuse lint` xanh. Test bị bỏ qua (skip) không được tăng.
- Ngày hôm nay theo giờ Việt Nam (`Asia/Ho_Chi_Minh`, UTC+7). Dữ liệu mới ghi `checkedAt` / `retrievedAt` đúng ngày đã đọc nguồn trong `REPORT.md`.
- Giao diện (T9, T10) theo `DESIGN.md`; sửa nó trước khi sửa mã; kiểm bằng trình duyệt thật ở 1280px và 390px.

## Review Focus

Các đầu vào mà thiết kế ngụ ý nhưng ít test nào chạm, kèm tác vụ giữ test:

1. Ranh giới ngày hiệu lực: đúng nửa đêm giờ Việt Nam rạng 01/3/2027 (`2027-02-28T17:00:00Z`) phải coi là đã hiệu lực, một giây trước thì chưa. (T1)
2. Luật có `effective_from` rỗng hay thiếu trong bản cache cũ của máy chủ: coi như đang hiệu lực (giữ hành vi cũ), không làm mọi câu hỏi biến mất. (T1)
3. Đoạn trích trong sổ bằng chứng và bảng đối chiếu khác nhau về dạng chuẩn Unicode (NFC/NFD) hay khoảng trắng so với điều luật vẫn phải khớp; đổi một chữ thì lỗi. (T5, T8)
4. Thời gian của bước trong quy trình nội bộ có dạng «0,5 giờ», «04 giờ», «01 giờ làm việc», «Theo Giấy hẹn», «0,25 ngày»: tách số đúng, không đoán số cho dạng không phải số. (T6)
5. Trang `/nguon` khi tuyến lỗi hoặc dữ liệu rỗng không được hiện chip «Khớp văn bản gốc» (không có xanh trên kết quả rỗng, hỏng hay cũ). (T9)
6. Số tiền `8.000` trong dữ liệu thủ tục và `offers.price` `8000` phải nhất quán qua định dạng `de-DE` mà `seed.test.js` dùng. (T4)

---

### Tác vụ 1: chốt chặn hiệu lực theo ngày

**Tệp:**
- Tạo: `app/server/lawTime.js`, `app/server/lawTime.test.js`
- Sửa: `app/server/rag.js` (`retrieve`), `app/server/assistant.js` hoặc nơi gọi `retrieve` và `app/server/index.js` (`loadKnowledge` lấy thêm `effective_from`), `app/server/layers.js` (`citationStatus`), `app/server/routes/designer.js` (bộ chọn `GET /api/designer/articles`, tuyến tra mã), `app/server/ld.js` (`articleLd`), `app/server/routes/id.js` (đồ thị), test kèm theo của từng tệp, `app/web/lib/workshop.js` và `app/web/lib/kho.js` nếu có chỗ ánh xạ trạng thái
- Phần web của cảnh báo ở T10, không làm ở đây.

**Giao diện:**
- Sinh ra:
  - `todayVN(now?: Date): string` trả `YYYY-MM-DD` theo `Asia/Ho_Chi_Minh`.
  - `inForce(effectiveFrom: string | null | undefined, today: string): boolean`: rỗng hoặc thiếu thì `true`; ngược lại `effectiveFrom <= today`.
  - `citationStatus(ids, articles, laws, today?)` thêm trạng thái `'pending'` kèm `effectiveFrom` (laws có thêm `effective_from`); thứ tự ưu tiên: thiếu > đã thay thế > chưa hiệu lực > ok.
  - `retrieve(svc, query, k, gw, laws?)` với `laws?: Map<slug, {effective_from}>`: bỏ đoạn kiểu `article` có `source_id` bắt đầu bằng `<slug>/` mà luật đó chưa hiệu lực, **sau** khi lấy `3*k` và **trước** khi cắt `k`.
  - `articleLd(article, law)` thêm `validFrom: law.effective_from` (ngày) và bản đồ JSON-LD hiểu `validFrom` (xem `app/server/ld.js` phần CONTEXT).

- [ ] **Bước 1: viết test hỏng** trong `lawTime.test.js`:
  - `todayVN(new Date('2027-02-28T17:00:00Z')) === '2027-03-01'` và `todayVN(new Date('2027-02-28T16:59:59Z')) === '2027-02-28'`.
  - `inForce('2027-03-01', '2027-03-01') === true`, `inForce('2027-03-01', '2027-02-28') === false`, `inForce(null, '2020-01-01') === true`, `inForce(undefined, …) === true`.
  - Thêm vào `layers.test.js`: `citationStatus` trả `status: 'pending'` cho điều của luật `effective_from` ở tương lai và `'ok'` khi `today` bằng đúng ngày hiệu lực; điều vừa bị thay thế vừa chưa hiệu lực trả `'replaced'`.
  - Thêm vào `rag.test.js` (hoặc tệp test hiện có của `retrieve`): với `gw` giả trả sáu đoạn, hai đoạn thuộc `luat-moi/dieu-1` (luật 2027), `retrieve` không trả hai đoạn đó hôm nay, và vẫn đủ `k` đoạn khi còn đủ đoạn khác.
  - Thêm vào test của `ld`: `articleLd` có `validFrom`.
  - Thêm test của tuyến bộ chọn: điều của luật chưa hiệu lực không có trong kết quả; ngày giả sau hiệu lực thì có.
- [ ] **Bước 2: chạy, thấy hỏng** (`cd app && node --test server/lawTime.test.js server/layers.test.js server/rag.test.js`).
- [ ] **Bước 3: cài đặt** `lawTime.js`, nối vào các chỗ trên. `today` đi qua tham số (mặc định `todayVN()`), để test dùng ngày giả; `index.js` truyền `todayVN()` mỗi lần gọi, không chốt lúc khởi động.
- [ ] **Bước 4: chạy lại**, xanh; chạy `npm test`, `npm run lint`.
- [ ] **Bước 5: commit** `feat: keep laws out of the assistant, the picker and citations before they take effect`.

---

### Tác vụ 2: Luật Hộ tịch 03/2026/QH16

**Tệp:**
- Tạo: `app/data/laws/luat-ho-tich-2026.json`
- Sửa: `app/server/seed.test.js` (đếm luật nếu cứng), `app/server/lawTime.test.js` hoặc test mới `app/server/lawsInForce.test.js`

**Giao diện:** theo dạng tệp luật hiện có: `{ slug: "luat-ho-tich-2026", number: "03/2026/QH16", title, issuer: "Quốc hội", effectiveFrom: "2027-03-01", checkedAt, sourceUrl, articles: [{ number, title, text }] }` đủ 30 điều.

- [ ] **Bước 1: viết test hỏng** (`app/server/lawsInForce.test.js`):
  - `luat-ho-tich-2026` có đúng 30 điều, `number` liên tục 1 đến 30, mỗi điều có `title` và `text` không rỗng, `effectiveFrom === '2027-03-01'`, `sourceUrl` bắt đầu `https://`.
  - Điều 3 khoản 3 chứa chuỗi `trong 24 giờ kể từ thời điểm nhận đủ hồ sơ hợp lệ`; Điều 8 chứa `không phụ thuộc vào nơi cư trú của cá nhân`; Điều 29 chứa `Luật Hộ tịch số 60/2014/QH13`.
  - Không thủ tục nào trong `readData().services`, thư mục `snapshots/services/` và `national/services/` cite điều của luật có `effectiveFrom` sau ngày hôm nay (D17).
- [ ] **Bước 2: chạy, thấy hỏng.**
- [ ] **Bước 3: trích dữ liệu** từ `.superpowers/m06/research/law2026/luat-ho-tich-2026.reflow.txt` (đối chiếu `luat-ho-tich-2026.txt`) bằng một lệnh một lần (Python hoặc Node), không commit lệnh. Cắt theo «Điều N.» làm `number`, phần sau dấu chấm là `title`, phần thân là `text` (xuống dòng giữa khoản/điểm, bỏ số chú thích chân trang). `sourceUrl` là URL Công báo ghi trong `law2026/REPORT.md` (PDF `cb285-luat03`), `checkedAt` là ngày đọc ghi trong báo cáo. Kiểm tay năm điều bất kỳ so với PDF bằng `pdftotext`.
- [ ] **Bước 4: chạy lại**; chạy `seed.test.js` toàn bộ (nếu có số luật cứng, sửa đúng chỗ đó); `npm test`.
- [ ] **Bước 5: commit** `feat: add Luật Hộ tịch 03/2026/QH16, in force from 01/3/2027`.

---

### Tác vụ 3: TT 281/2016/TT-BTC và TT 85/2019/TT-BTC

**Tệp:**
- Tạo: `app/data/laws/tt-281-2016-btc.json`, `app/data/laws/tt-85-2019-btc.json`
- Sửa: `app/server/seed.test.js` nếu có đếm cứng

**Giao diện:** cùng dạng tệp luật. TT 281: các điều liên quan phí khai thác thông tin cơ sở dữ liệu hộ tịch (Điều 4 mục 4, kèm Điều 5 nếu quy định miễn hay không miễn). TT 85/2019: Điều 5 khoản 2 điểm c (loại việc cấp bản sao trích lục khỏi lệ phí hộ tịch). Nguồn: Công báo, thư mục `tthc-2000635/tt281-congbao` và `tt85-congbao` của research; `tt281-pdf-insecure` và `tt85-pdf-insecure` chỉ để đối chiếu vì chữ ký số không xác thực được.

- [ ] **Bước 1: viết test hỏng** (thêm vào `lawsInForce.test.js`): `tt-281-2016-btc` có điều 4 chứa `8.000 đồng/bản sao trích lục/ sự kiện hộ tịch đã đăng ký` (đúng khoảng trắng của nguồn) và `tt-85-2019-btc` có điều 5 chứa `cấp bản sao trích lục hộ tịch`; cả hai `effectiveFrom` ≤ hôm nay.
- [ ] **Bước 2: chạy, hỏng.** **Bước 3:** trích và dựng hai tệp, ghi `number`, `title`, `issuer: "Bộ Tài chính"`, `sourceUrl` của Công báo, `checkedAt`, `effectiveFrom` theo ngày hiệu lực trong văn bản. **Bước 4:** chạy lại, `npm test`.
- [ ] **Bước 5: commit** `feat: add TT 281/2016 and TT 85/2019, the fee rules for certified copies of civil registry extracts`.

---

### Tác vụ 4: thủ tục 2.000635 (chỉ-quốc-gia, ảnh chụp, bản phát hành)

**Tệp:**
- Tạo: `app/data/national/services/2.000635.jsonld`, `app/data/snapshots/services/2.000635.jsonld`
- Sửa: `app/server/nationalSource.js` (đọc `services/` rồi `national/services/`), `app/server/seed.js` nếu `readData` cần trả thêm danh sách chỉ-quốc-gia (không được xuất bản chúng), `app/data/national/releases.json`, `app/server/snapshots.test.js`, `app/server/nationalSource.test.js`, `app/data/README.md` (lệnh `jq` chép bản gốc mới)

**Giao diện:**
- Sinh ra: `readData()` trả thêm `nationalOnly: Service[]` (đọc `app/data/national/services/*.jsonld`); `buildNationalSource` tìm `base` trong `services` rồi `nationalOnly`. `seed()` không đụng `nationalOnly`.
- Giá trị 2.000635 (D6, D7; chép từ `tthc-2000635/REPORT.md` và `portal-page-1943`): `@type GovernmentService`, `identifier "2.000635"`, `name "Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh"`, `offers.price 8000` (đơn vị VND) với `description` nói đây là phí khai thác thông tin cơ sở dữ liệu hộ tịch và nêu căn cứ TT 281 Điều 4, `processingTime "P0D"` theo cách các thủ tục «trong ngày» đã làm (xem `1.001193.jsonld`; nếu mô hình chưa biểu diễn được thì dùng cách của chúng), `x:processingTimeNote` chứa quy tắc 15 giờ có căn cứ Luật 2014 Điều 5, `documentsRequired` theo Cổng cũ (bỏ Chứng minh nhân dân), `legislation` chỉ gồm các điều thật sự đỡ một sự kiện nêu trong tệp (Luật 2014 Điều 5 và 11, NĐ 123/2015 Điều 3, TT 281 Điều 4, NĐ 104/2022 Điều 14, và điều khác nếu cần), `x:jurisdiction "noi-cu-tru"`, `dcterms:source` trỏ trang thủ tục 1943 trên Cổng cũ, ngày đọc 10/11/2026. Không có câu miễn phí.
- Bản phát hành: `{ code: "2.000635", version: "1.0.0", effectiveFrom: "2026-11-01", overrides: {} }` (D21).

- [ ] **Bước 1: viết test hỏng**
  - `snapshots.test.js`: `CODES` thêm `'2.000635'`; test chống lệch mới: bản chụp 2.000635 bằng sâu với bản gốc ở `national/services/` (cùng danh sách khoá `THU_TUC_KEYS`), test cũ cho `services/` giữ nguyên.
  - Test mới (thêm vào `lawsInForce.test.js` hoặc `seed.test.js`): với `national/services/2.000635.jsonld`, mọi số tiền và thời hạn trong `offers.description` và `x:processingTimeNote` có trong văn bản điều luật được trích (cùng regex như `seed.test.js:64-73`), `offers.price` đúng `8000` và `(8000).toLocaleString('de-DE')` có trong một điều được trích, mọi `legislation` tồn tại trong `laws/`, không bị thay thế, đang hiệu lực.
  - `nationalSource.test.js`: với `releases.json` thật, `buildNationalSource` dựng được gói 2.000635 và `readPackage` đọc lại; `tham_dinh` false.
  - `seed.test.js`: `seed` (gateway giả) vẫn xuất bản đúng ba hoặc bốn mã cũ, **không** có 2.000635.
- [ ] **Bước 2: chạy, hỏng.**
- [ ] **Bước 3: cài đặt** như phần Giao diện; dựng bản chụp bằng lệnh `jq` của `app/data/README.md` (cập nhật lệnh để đọc từ thư mục nguồn đúng cho từng mã).
- [ ] **Bước 4: chạy lại**; chạy thêm `bash scripts/test-federation.sh` **chỉ khi** nó không xóa dữ liệu hcm/dong-nai (đọc script trước; bỏ qua nếu có xóa dữ liệu và ghi vào báo cáo); `npm test`, `npm run lint`.
- [ ] **Bước 5: commit** `feat: add procedure 2.000635 as a national-only procedure with a lookup snapshot`.

---

### Tác vụ 5: bảng đối chiếu Luật Hộ tịch 2014 → 2026

**Tệp:**
- Tạo: `app/data/crosswalk/luat-ho-tich-2014-2026.json`, `app/server/crosswalk.js`, `app/server/crosswalk.test.js`
- Sửa: `app/data/laws/luat-ho-tich-2014.json` chỉ khi hàng đối chiếu cần điều 2014 chưa có (nguyên văn, từ cùng nguồn Công báo cũ của tệp)

**Giao diện:**
- Sinh ra: `readCrosswalk(dir?, laws?): Crosswalk` kiểm và trả `{ from: 'luat-ho-tich-2014', to: 'luat-ho-tich-2026', rows }`, mỗi hàng `{ id, from: { article: number, quote: string }, to: [{ article: number, quote: string }], change: 'giu-nguyen'|'doi-thoi-han'|'doi-noi-dung'|'bo'|'gop'|'cho-nghi-dinh', confidence: 'cao'|'trung-binh'|'can-xac-minh', note: string }`; `to` rỗng khi `bo`/`cho-nghi-dinh`. Ném lỗi nêu `id` hàng sai.
- `normalizeQuote(s: string): string`: NFC, gộp khoảng trắng, bỏ khoảng trắng đầu cuối. Dùng chung cho T8 (xuất từ `crosswalk.js` hoặc `quotes.js` nhỏ do bạn đặt).
- Dữ liệu: bảng ở mục 4 của `law2026/REPORT.md` (14 hàng), cộng một hàng `cho-nghi-dinh`, `can-xac-minh` cho «cấp bản sao trích lục» (Luật 2014 Điều 11 khoản 2 và NĐ 123/2015 Điều 3 khoản 3 → Luật 2026 Điều 12 và Điều 29 khoản 4 điểm c).

- [ ] **Bước 1: viết test hỏng** (`crosswalk.test.js`): dữ liệu thật qua `readCrosswalk` không ném; có đủ các điều 2014 là 5, 11, 13, 16, 17, 18; hàng Điều 5 khoản 3 có `change: 'doi-thoi-han'` và `to` chứa Điều 3; mọi `quote` (cả hai phía) là đoạn con của điều luật sau `normalizeQuote`; một đoạn trích đổi một chữ thì `readCrosswalk` ném và nêu `id`; một đoạn trích dạng NFD của cùng chữ vẫn khớp; hàng `can-xac-minh` bắt buộc có `note` không rỗng.
- [ ] **Bước 2: chạy, hỏng.** **Bước 3: dựng JSON** từ báo cáo; dùng `change`/`confidence` như báo cáo, ghi `note` bằng tiếng Việt, không nâng độ tin cậy lên khi báo cáo ghi «trung bình» hay «cần xác minh». Đoạn trích lấy từ chính `app/data/laws/*.json` (cắt bằng lệnh, không gõ tay). **Bước 4:** chạy lại, `npm test`.
- [ ] **Bước 5: commit** `feat: add the Luật Hộ tịch 2014 to 2026 crosswalk with verbatim quotes`.

---

### Tác vụ 6: quy trình nội bộ TP.HCM (QĐ 3424)

**Tệp:**
- Tạo: `scripts/build-qtnb.py`, `app/data/qtnb/hcm-3424.json`, `app/server/qtnb.js`, `app/server/qtnb.test.js`
- Sửa: `app/data/README.md` (mục nguồn, sha256 và lệnh tái tạo)

**Giao diện:**
- `scripts/build-qtnb.py <thư mục tệp docx đã giải nén> --out app/data/qtnb/hcm-3424.json`: Python 3 chuẩn (`zipfile`, `xml.etree`), đọc từng `.docx` của quy trình cấp xã và dùng chung, trích bảng bước; in `N quy trình -> đường dẫn`. Thiếu một trong năm mã demo thì thoát lỗi.
- Dạng dữ liệu (D9): `{ source: { number: '3424/QĐ-UBND', date: '2025-12-25', issuer, url, file: 'QmPvnDkEFU2ii8u-3424.rar', sha256, retrievedAt }, processes: [{ stt, code|null, name, form, deadline, fee, file, branches: [{ name|null, steps: [{ no, content, role, time, hours: number|null, days: number|null }], totalHours: number|null, totalDays: number|null, computed: boolean, note: string }] }] }`.
- `readQtnb(path?): Qtnb` kiểm hình dạng và quy tắc tổng; `parseTime(s: string): { hours: number|null, days: number|null }` xử lý «0,5 giờ làm việc» → 0.5 giờ, «04 giờ làm việc» → 4, «01 giờ» → 1, «0,25 ngày» → 0.25 ngày, «Theo Giấy hẹn» và rỗng → cả hai `null`.
- Nguồn: `.superpowers/m06/research/qtnb/hcm-3424/` (gói đã giải nén và `txt/`; đọc `qtnb/REPORT.md` mục 2, 3 để biết đường dẫn và số liệu mong đợi).

- [ ] **Bước 1: viết test hỏng** (`qtnb.test.js`):
  - `parseTime` bốn dạng trên cộng «Theo Giấy hẹn».
  - Dữ liệu thật: có tất cả mã `2.000635`, `1.001193`, `1.000894`, `1.004873`, `2.000815`; nhánh cấp xã của 2.000635 có đúng 7 bước, `totalHours === 8`, `computed === true`; có nhánh «Sở Tư pháp» của nó; 2.000815 có đúng 3 nhánh; 1.004873 có `totalHours === null` và `totalDays === 3` hoặc theo dữ liệu thật tính được; số quy trình bằng 53 cộng quy trình dùng chung (ghi số thật mà script in ra, không đoán).
  - Với mọi nhánh có mọi bước `hours` là số: `totalHours` bằng tổng; nhánh có bước `hours === null` phải có `note` nêu bước đó.
  - `readQtnb` ném khi thiếu `source.sha256` hợp lệ (64 hex) hoặc `retrievedAt` không phải ngày.
- [ ] **Bước 2: chạy, hỏng.** **Bước 3: viết script và chạy trên thư mục giải nén** (đường dẫn ghi trong báo cáo; gói .rar cần `libarchive`, lệnh ghi trong `qtnb/REPORT.md`; trong README chỉ ghi lệnh giải nén chuẩn như `unrar x` hay `bsdtar -xf`). Kiểm tay 2.000635 và 2.000815 so với `hcm-3424/txt/`. **Bước 4:** chạy lại, `npm test`, `npm run lint`, `uvx reuse lint`.
- [ ] **Bước 5: commit** `feat: add the TP.HCM internal processes of QĐ 3424/QĐ-UBND for ward-level procedures`.

---

### Tác vụ 7: so sánh quy trình nội bộ 2.000635 giữa các tỉnh

**Tệp:**
- Tạo: `app/data/qtnb/2.000635-cac-tinh.json`
- Sửa: `app/server/qtnb.js`, `app/server/qtnb.test.js`

**Giao diện:** `readProvinces(path?)` trả `{ code: '2.000635', provinces: [{ id, name, document: { number, date, issuer, url, retrievedAt, sha256|null }, afterRestructure: boolean|null, status: 'co-van-ban'|'khong-tim-thay', steps: [...] (dạng như T6, một nhánh), totalHours: number|null, computed: boolean, note }] }`. Hàng `khong-tim-thay` không có `steps`.

- [ ] **Bước 1: viết test hỏng:** có TP.HCM (lấy từ `readQtnb`, nhánh cấp xã, trùng từng bước và `totalHours`), có Huế với `afterRestructure === false`, có Đồng Nai với `status === 'khong-tim-thay'` và `note` không rỗng, mọi tỉnh `co-van-ban` có `document.sha256` hợp lệ (hoặc `null` kèm `note` nói lý do), tổng giờ khớp quy tắc T6.
- [ ] **Bước 2: chạy, hỏng.** **Bước 3: dựng JSON** từ `qtnb/REPORT.md` (HCM, Huế, Đồng Nai) và `qtnb2/REPORT.md` nếu tác vụ điều tra bổ sung đã xong (mỗi tỉnh có văn bản sau 01/7/2025 và bảng bước nguyên văn được thêm; tỉnh không đủ bằng chứng thì bỏ, không điền). Các tỉnh điều tra bổ sung gồm Hà Nội (QĐ 387/QĐ-TTPVHCC, 30/3/2026), Cao Bằng (QĐ 40/QĐ-UBND, 15/01/2026), Lạng Sơn (QĐ 1452/QĐ-UBND, 29/6/2025, `afterRestructure: false`) và An Giang (bản thứ cấp: Thông báo 21/TB-TTHCC của xã Thạnh Đông theo QĐ 3727; ghi rõ trong `note` là bản thứ cấp). Huế `afterRestructure: false`. **Bước 4:** chạy lại.
- [ ] **Bước 5: commit** `feat: compare the internal process of 2.000635 across provinces`.

---

### Tác vụ 8: sổ bằng chứng, tuyến `/public/evidence`, danh sách cần xác minh

**Tệp:**
- Tạo: `app/data/evidence/evidence.json`, `app/server/evidence.js`, `app/server/evidence.test.js`, `docs/du-lieu-can-xac-minh.md`
- Sửa: `app/server/routes/public.js` (tuyến), `app/server/index.js` (nạp một lần, sai thì không khởi động), `app/server/routes/roles.test.js` nếu tuyến công khai cần khai báo

**Giao diện:**
- `readEvidence({ dir?, laws, crosswalk, qtnb, provinces }): Evidence` kiểm D11 và D18 rồi trả `{ documents, claims, verify }`:
  - `documents[]`: `{ id, title, number|null, issuer, url, retrievedAt, sha256|null, textLayer: boolean, note }`.
  - `claims[]`: `{ id, subject: string (mã thủ tục hay slug luật), field: string, value: string, sources: [{ doc: string, locator: string, quote: string|null }], conflicts: [{ doc: string, value: string }], check: 'khop-van-ban-goc'|'cac-nguon-lech-nhau'|'chua-doi-chieu-duoc', note: string }`.
  - `verify[]`: `{ id, question, why, sources: string[] }`.
- Quy tắc kiểm: `sources[].doc` tồn tại trong `documents`; `quote` khác `null` và `locator` dạng `<slug>/dieu-<n>` thì `normalizeQuote(quote)` là đoạn con của điều luật đó; `sha256` là 64 hex hoặc `null`; `retrievedAt` là ngày; khẳng định có `conflicts` thì `check !== 'khop-van-ban-goc'`; mọi mã thủ tục chính (2.000635) có ít nhất các khẳng định `name`, `deadline`, `fee`, `documents`, `legalBasis`; không được có mức kiểm nào khác ba mức trên.
- `GET /public/evidence` (không cần đăng nhập, giới hạn tốc độ như các tuyến công khai khác) trả `{ evidence, crosswalk, qtnb: { source, processes: [{ stt, code, name, branches... }] }, provinces, generatedAt }`.
- `docs/du-lieu-can-xac-minh.md`: có tiêu đề giấy phép, giải thích ngắn «cách dùng», rồi mỗi điểm `verify` một mục có mã `id` nguyên văn; các điểm ở D15.

- [ ] **Bước 1: viết test hỏng** (`evidence.test.js`): dữ liệu thật qua `readEvidence` không ném; khẳng định phí 2.000635 có `check: 'cac-nguon-lech-nhau'` (Cổng cũ có câu miễn, bản công bố cũ hơn không) và `conflicts` không rỗng; một `quote` kiểu điều luật bị đổi chữ làm `readEvidence` ném nêu `id` khẳng định; một `quote` NFD vẫn khớp; `doc` không tồn tại thì ném; mỗi `verify.id` có mặt trong `docs/du-lieu-can-xac-minh.md` (test đọc tệp này); tuyến `GET /public/evidence` (dựng `app` thử như các test tuyến khác) trả 200 và đúng khoá, và `qtnb.processes` không chứa `steps` thô quá lớn nếu bạn tách (tuỳ bạn), nhưng phải có các bước của 2.000635.
- [ ] **Bước 2: chạy, hỏng.** **Bước 3: dựng `evidence.json`** từ ba báo cáo (`law2026/`, `tthc-2000635/`, `qtnb/`): tài liệu lấy từ bảng sha256 của từng `REPORT.md`; khẳng định cho 2.000635 (tên, cơ quan, thời hạn, phí, miễn, giấy tờ, căn cứ, quy trình nội bộ HCM), cho Luật 2026 (hiệu lực, 30 điều, không có «trích lục», điều 3.3 thay quy tắc 15 giờ) và cho TT 281; điểm lệch giữa Cổng cũ, Cổng mới và QĐ 85 ghi vào `conflicts`. Ghi **mọi** khẳng định mức `khop-van-ban-goc` chỉ khi đã đối chiếu được văn bản gốc; còn lại `cac-nguon-lech-nhau` hay `chua-doi-chieu-duoc`. **Bước 4:** viết `docs/du-lieu-can-xac-minh.md`. **Bước 5:** nối tuyến và nạp ở `index.js`; chạy lại, `npm test`, `npm run lint`, `uvx reuse lint`.
- [ ] **Bước 6: commit** `feat: add the evidence register, the public evidence route and the list of points to verify`.

---

### Tác vụ 9: trang `/nguon`

**Tệp:**
- Sửa trước: `DESIGN.md` (mô tả trang, chip mức kiểm, dải «chưa có người rà», bảng so sánh)
- Tạo: `app/web/app/(main)/nguon/page.js`, `app/web/lib/evidence.js`, `app/web/lib/evidence.test.js`
- Sửa: `app/web/components/Shell.js` (mục điều hướng), `app/server/index.js` (đăng ký tuyến trang, cùng chỗ `['thu-tuc','ho-so',…]`), `scripts/e2e.sh` vòng kiểm trang (chỉ thêm tên trang)

**Giao diện:** hàm thuần trong `web/lib/evidence.js`: `checkChip(check: string): { label: string, tone: 'ok'|'warn'|'muted' }` («Khớp văn bản gốc» ok, «Các nguồn lệch nhau» warn, «Chưa đối chiếu được» muted, giá trị lạ → muted «Chưa đối chiếu được»); `evidenceView(payload: unknown): { status: 'ready'|'empty'|'error', sections: … }` (rỗng hoặc sai hình dạng → không bao giờ `ready`); `compareRows(provinces)` dựng hàng bảng so sánh từng bước giữa các tỉnh; `crosswalkRows(crosswalk)`.

- [ ] **Bước 1: sửa `DESIGN.md` trước:** một đoạn mô tả trang `/nguon`, bố cục bốn phần (Bằng chứng, Đối chiếu, Quy trình nội bộ, Cần xác minh), dải chữ đầu trang «Chưa có người có chuyên môn pháp lý rà dữ liệu này.», chip mức kiểm có chữ và màu (không chỉ màu), bảng có tiêu đề, trạng thái tải / rỗng / lỗi.
- [ ] **Bước 2: viết test hỏng** (`evidence.test.js`): `checkChip` ba mức và giá trị lạ; `evidenceView(null)`, `evidenceView({})`, `evidenceView({ evidence: { claims: [] } })` trả `'empty'` hoặc `'error'`, **không** `'ready'`; dữ liệu mẫu đầy đủ trả `'ready'`; `compareRows` giữ nguyên chữ thời gian của từng bước và hàng Đồng Nai «không tìm thấy văn bản» có ô trống chứ không có số.
- [ ] **Bước 3: chạy, hỏng.** **Bước 4: cài đặt** hàm thuần rồi trang: `fetch('/public/evidence')`, lỗi hiện thông báo trên **mọi** phần (không chip xanh), mỗi khẳng định có chip, giá trị lệch hiện cả hai giá trị và nguồn, liên kết tới nguồn mở tab mới `rel="noopener noreferrer"`, đoạn trích hiện nguyên văn; mục tiêu cảm ứng 44px dưới 1024px; vùng đọc thông báo `aria-live` được đếm đúng như quy tắc DESIGN.
- [ ] **Bước 5: chạy** `npm test`, `npm run lint`, `npm run build` (xuất trang tĩnh phải có `nguon.html` hay tương đương). **Bước 6: kiểm trình duyệt thật** ở 1280px và 390px (khởi stack `hcm` theo `implementer-common.md`): ảnh chụp, không cuộn ngang, lỗi tuyến (chặn bằng devtools) hiện thông báo không chip xanh. **Bước 7: commit** `feat: add the /nguon page with evidence, crosswalk and internal process comparison`.

---

### Tác vụ 10: cảnh báo «chưa có hiệu lực» ở Kho và Xưởng

**Tệp:**
- Sửa trước: `DESIGN.md` (chip và dòng cảnh báo)
- Sửa: `app/server/packageStore.js` (`available` trả thêm `legalPending`), `app/web/app/(main)/kho/page.js`, `app/web/lib/workshop.js` (+ test) và trang Xưởng (`thiet-ke`) nơi hiện danh sách căn cứ, tuyến tra mã đã trả `citations` có `status: 'pending'` từ T1

**Giao diện:** `available()` thêm `legalPending: boolean` (bất kỳ điều trong `legislation` của gói thuộc luật chưa hiệu lực hôm nay; `legalOk` giữ nghĩa «không có điều bị thay thế»). `workshop.js` thêm hàm thuần `citationWarnings(citations): string[]` trả câu «Căn cứ chưa có hiệu lực: …» cho trạng thái `pending` (và giữ câu cũ cho `missing`/`replaced`), dùng ở ô căn cứ và ở bước kiểm trước xuất bản; không khoá nút xuất bản (D17).

- [ ] **Bước 1: sửa `DESIGN.md`.** **Bước 2: viết test hỏng:** `citationWarnings` cho một căn cứ `pending` trả đúng câu và không trả cho `ok`; thứ tự và nội dung câu cũ giữ nguyên (không đổi test cũ); test `packageStore` cho `legalPending` đúng và `legalOk` không đổi khi chỉ có điều chưa hiệu lực. **Bước 3: chạy, hỏng; cài đặt.** **Bước 4:** chip «Có căn cứ chưa có hiệu lực» ở Kho (chữ + màu, 44px), dòng cảnh báo ở Xưởng; kiểm trình duyệt thật. **Bước 5: chạy** `npm test`, `npm run lint`. **Bước 6: commit** `feat: flag citations to laws that are not yet in force in the Kho and the Workshop`.

---

### Tác vụ 11: tài liệu, khai báo nguồn, giấy phép

**Tệp:** `app/data/README.md`, `README.md`, `CHANGELOG.md`, `COPYRIGHT.md`, `docs/guides/them-quy-trinh.md`, `docs/architecture.md`, `REUSE.toml` (chỉ khi cần)

- [ ] **Bước 1: sửa**
  - `app/data/README.md`: bảng luật thêm ba hàng (Luật 2026, TT 281, TT 85/2019) với nguồn Công báo; mục thủ tục chỉ-quốc-gia `national/services/`; mục `crosswalk/`, `qtnb/`, `evidence/` (nguồn, sha256, lệnh tái tạo `scripts/build-qtnb.py`, gói .rar); bảng «Ảnh chụp» có 2.000635 và lệnh `jq`; mục «Cần xác minh» thêm các điểm của D15 hoặc trỏ tới `docs/du-lieu-can-xac-minh.md`; câu cũ «2.000635 chưa có dữ liệu» sửa lại.
  - `README.md` (dòng 340 và nơi «Hạn chế đã biết»): bỏ «chỉ ba thủ tục»/«2.000635 chưa có dữ liệu», thêm mục trang `/nguon`, nhãn «chưa có người rà», chốt chặn hiệu lực, các giới hạn ở mục 7 của thiết kế.
  - `docs/guides/them-quy-trinh.md`: bốn thủ tục mẫu và ảnh chụp có thêm 2.000635, sửa các câu «chưa có dữ liệu» (dòng 63 và 232); mọi lệnh vẫn chạy được.
  - `CHANGELOG.md` mục `[Unreleased]`: các thay đổi nhìn thấy được.
  - `COPYRIGHT.md` bảng Data: hàng cho văn bản pháp luật mới (đọc ngày 10/11/2026, không thuộc đối tượng bảo hộ quyền tác giả theo Luật SHTT Điều 15, nguồn Công báo) và hàng dữ liệu quy trình nội bộ (nguồn Văn phòng UBND TP.HCM, yêu cầu «ghi rõ nguồn»).
  - `docs/architecture.md`: một đoạn về chốt chặn hiệu lực, sổ bằng chứng và `/nguon`.
- [ ] **Bước 2: chạy** mọi lệnh được nêu trong tài liệu mới (ví dụ `jq`, `python3 scripts/build-qtnb.py --help`) và `uvx reuse lint`, `npm test`. **Bước 3: commit** `docs: describe the M06 legal data, the evidence register and the /nguon page`.

---

### Tác vụ 12: khối e2e M06 và chạy trên hcm

**Tệp:** `scripts/e2e.sh` (một khối mới trước dòng `exit $fail`, cùng kiểu các khối cũ)

**Giao diện:** theo mục 6 của thiết kế. Dùng `check "<nhãn>" <mong đợi> "<thực tế>"`, `call`/`code` đã có, và `jq`.

- [ ] **Bước 1: thêm khối «M06»:** (a) `GET /public/evidence` 200 và `evidence.claims` có phần tử `subject == "2.000635"`; (b) `GET /id/law/luat-ho-tich-2026/dieu-3` (`Accept: application/ld+json`) có `validFrom == "2027-03-01"`; (c) `POST /public/ask` hỏi «Luật Hộ tịch mới 2026 quy định thời hạn đăng ký hộ tịch thế nào» → không `citations[].uri` nào chứa `luat-ho-tich-2026`; (d) bộ chọn `GET /api/designer/articles?q=Hộ tịch 2026` (token vai Sở) không có điều `luat-ho-tich-2026`; (e) `GET /api/designer/lookup/2.000635` có `source == "snapshot"`, `service.offers.price == 8000` và mọi `citations[].status == "ok"`; (f) trang `nguon` thêm vào vòng kiểm trang `opens 200`.
- [ ] **Bước 2: chạy trên hcm theo quy trình trong `implementer-common.md`** (tách worktree `goi-thu-tuc` tại commit hiện tại, dựng lại `app` với `--no-deps`, chạy `ENV_FILE=.env.hcm ./scripts/e2e.sh` hai lần). Chấp nhận lỗi môi trường đã biết (chứng thư OpenBao bị thu hồi, khách 503, `speech: golden phrases`, thiếu `api.support_requests`); mọi dòng M06 phải `ok`. Ghi đầu ra vào báo cáo.
- [ ] **Bước 3: commit** `test: add the M06 block to the end-to-end script`.
