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
# V6 Kho tri thức: bản đồ căn cứ theo ngày

Chốt với chủ dự án ngày 30/11/2026. Chi tiết hoá mục 8 của [giao diện trực quan](2026-11-26-giao-dien-truc-quan-design.md) và phần còn thiếu của mục 6.8 (bìa gập). Làm sau [đường căn cứ](2026-11-30-duong-can-cu-design.md).

## 1. Vì sao

Câu hỏi của Sở khi luật đổi là «câu trả lời nào của mình đã cũ, và sửa theo điều nào?». Bảng hiện có trả lời được nửa đầu cho hôm nay. Bản đồ trả lời cả hai nửa, cho một ngày bất kỳ.

**Thành công là:** kéo tới 01/3/2027, thấy ngay mục nào đứt căn cứ, Điều cũ nay là Điều nào, và bấm được để soạn bản mới.

**Không làm:** mô hình đoán điều tương ứng, sửa hàng loạt, thêm thư viện, đổi `/do-thi`.

## 2. Hiện trạng phải biết

- `GET /api/knowledge` không trả `citations` và luôn tính theo hôm nay. Mục 8 cũ ghi «không thêm dữ liệu mới» là chưa đúng.
- `flagItems` gắn cờ trước 120 ngày. `luat-ho-tich-2014.json` ghi `effectiveTo: 2027-02-28`, nên mục dựa vào luật này **đã có cờ từ hôm nay**; kéo ngày sẽ không thấy gì đổi nếu chỉ dùng cờ.
- `lawChangeImpact` chỉ xét luật bắt đầu sau `today`; truyền ngày mô phỏng sau 01/3/2027 thì ra rỗng. V6 đọc thẳng bảng đối chiếu bằng `readCrosswalk`.
- Bảng đối chiếu có 26 dòng, chỉ cho Điều 5, 11, 13, 16, 17, 18 của Luật 2014; ba dòng «bỏ», hai dòng «cần xác minh». Các Điều 32–38 chưa có.
- Ô «Xem như ngày» đã có ở thanh khu Sở (`useViewDay`).
- Lưu bản cập nhật được kể cả khi trích Điều chưa hiệu lực, nhưng trình thì phép kiểm hiệu lực chặn. Người làm xác nhận lại bằng test trước khi viết câu chữ mục 5.

## 3. Các cách đã cân nhắc

| Kéo qua ngày luật đổi thì | |
|---|---|
| Chỉ đổi màu | biết hỏng, không biết làm gì |
| Đổi màu và chỉ sang luật mới | biết sửa theo điều nào |
| **Thêm việc phải làm** (đã chọn) | bấm là soạn được ngay |

Dựng: mô-đun thuần ở máy chủ, bộ vẽ mới, tách `curve` và `related` của `graphLayout.js` ra `app/web/lib/graphLines.js` để dùng chung, giữ nguyên test của `/do-thi`.

## 4. Trạng thái theo ngày xem D

| Trạng thái của Điều và mục KT | Điều kiện | Hình và chữ |
|---|---|---|
| `dang-dung` | không có ngày hết, hoặc hết sau D + 120 ngày | nét liền |
| `sap-het` | D ≤ ngày hết ≤ D + 120 | nét liền, chip «Còn N ngày» |
| `het-hieu-luc` | ngày hết < D | nét đứt `--warn`, «Cần rà lại» |
| `chua-hieu-luc` | Điều có ngày bắt đầu > D | viền mảnh, «Từ 01/3/2027» |
| `da-thay` | KT có `replaced_by` | mờ, mũi tên «thay bằng KT-…» |

Ngày cuối còn hiệu lực là chính ngày hết. Mục KT lấy trạng thái **xấu nhất** trong các Điều nó trích. Trạng thái API cũ (`dang-dung`, `gan-co`, `da-thay`) của bảng giữ nguyên: `gan-co` gồm `sap-het` và `het-hieu-luc`. Chỉ bảng và thẻ thống kê tiếp tục dùng cờ theo ngày thật.

Ngày xem **chỉ để xem**. Soạn, trình, duyệt, hạn trả lời luôn theo ngày thật; khi D khác hôm nay, thanh công cụ ghi «Đang xem như ngày …, việc soạn vẫn theo hôm nay».

## 5. Máy chủ

`GET /api/knowledge/graph?asOf=YYYY-MM-DD` (`staffAny`, đọc bằng `parseAsOf`), dựng bởi `basisGraph()` thuần trong `app/server/basisGraph.js`:

```
{ asOf, today,
  services:  [{ code, name }],
  items:     [{ id, title, serviceCode, status, until, replacedBy }],
  articles:  [{ id, label, law, status, until, from, uses }],
  links:     [[itemId, articleId] …],
  crosswalk: [{ from: articleId, to: [articleId…], changes, confidence }],
  crosswalkFailed, counts: { review, soon } }
```

- `crosswalk` chỉ gồm Điều đang có trong `articles` và đã `het-hieu-luc` ở D. Điều chỉ có dòng `bo` thì `to: []`.
- Điều có trong bảng thì Điều đích được thêm vào `articles`. Điều hết hiệu lực không có trong bảng thì màn ghi «Chưa có đối chiếu», không suy ra điều nào.
- `confidence: can-xac-minh` hiện chip «Cần xác minh».
- Một truy vấn mỗi bảng. Bảng đối chiếu đọc lỗi thì trả `crosswalk: []` kèm `crosswalkFailed: true`, bản đồ vẫn vẽ.
- `POST /api/knowledge/:id/revise` không đổi. Nút «Soạn bản cập nhật» mở bản nháp với `&dieu=<slug/dieu-n>…`; trang soạn hiện khối «Điều đối chiếu» với từng Điều, nút «Thêm vào căn cứ» và ngày hiệu lực. Không tự thêm. Điều chưa hiệu lực thì ghi «Chưa trình được trước 01/3/2027».

## 6. Màn hình

```
 Thủ tục          Mục tri thức            Điều luật           Nay là
 [1.004873] ────── [KT-0042]┄┄┄┄┄┄┄┄┄┄┄┄ [Đ.18 L.2014]┄┄──▶ [Đ.… L.2026]
            └───── [KT-0017]──────────── [Đ.22 NĐ 123]
 3 mục cần rà lại · 2 mục sắp hết      Đang xem như ngày 01/03/2027
```

- **Bốn cột cố định theo nghĩa.** Vị trí ổn định: xếp theo mã, mục mới thêm cuối nhóm, đổi ngày **không đổi chỗ nút**. Cột «Nay là» chỉ hiện khi có đối chiếu.
- Cao nút theo `uses`: 64, 80 hoặc 96 px (1, 2–4, từ 5 mục). Không dùng màu cho số.
- Trên 60 mục: nhóm theo thủ tục và gấp, nhóm có mục cần rà mở sẵn.
- Kéo ngày: thanh trượt theo tháng từ tháng này tới 12/2027, kèm các vạch ngày luật đổi và hai nút «Về hôm nay», «Tới 01/03/2027»; thanh này gọi `chooseDay` của ô sẵn có nên hai nơi luôn khớp. Chờ 300 ms mới hỏi máy chủ, hủy lượt cũ, giữ hình cũ trong lúc chờ.
- Chạm nút: sáng đường đi như `/do-thi`, mở ngăn chi tiết hiện có. Mục cần rà có «Soạn bản cập nhật» (chuyên viên) hoặc không có nút (Lãnh đạo).
- Phím: ↑↓ trong cột, ←→ theo liên kết, Enter mở, Escape bỏ. Mỗi nút có tên đủ: mã, tiêu đề, trạng thái, số căn cứ.
- Công tắc «Bản đồ» (mặc định) và «Danh sách» (bảng cũ, bản chữ tương đương). Dưới 900 px mặc định «Danh sách».
- Kho trống, lỗi, đang tải: như bảng hiện có; khung chờ cao bằng bản đồ.
- Liên kết sẵn có `?status=`, `?ma=`, `?soan=` giữ nguyên ý nghĩa.

## 7. Bìa gập vào khay (mục 6.8)

Bấm «Trình duyệt» và máy chủ **nhận** thì bìa thu nhỏ, bay về mục «Chờ duyệt» ở thanh bên, 400 ms, chỉ `transform` và `opacity`, rồi bìa về trạng thái khoá. Lỗi 409 hay 422 thì không có chuyển động. Thanh bên của chuyên viên không có mục «Chờ duyệt» nên đích dự phòng là «Quay lại danh sách»; không thấy cả hai thì mờ đi tại chỗ. Tắt chuyển động thì hiện ngay trạng thái cuối. Tiêu điểm về thông báo «Đã trình». Không chờ chuyển động mới cho thao tác tiếp.

## 8. Kiểm thử phải có

- `basisGraph.test.js`: ngày 28/02 và 01/03/2027; trạng thái xấu nhất; mục nhiều căn cứ; KT thay chuỗi; Điều ngoài bảng; dòng `bo`; bảng đối chiếu hỏng.
- Test bố cục: cùng dữ liệu, hai ngày khác nhau, toạ độ nút giống hệt.
- Test `/do-thi` cũ không sửa và vẫn xanh.
- Route: `asOf` sai trả 400; người dân trả 401 hoặc 403.
- e2e: kéo qua 01/03/2027 thấy «Cần rà lại», bấm «Soạn bản cập nhật», Điều đối chiếu **không** tự vào căn cứ; đi bằng bàn phím; công tắc Danh sách; trình gói lỗi thì không có chuyển động.

## 9. Để lại cho người làm

Cỡ cột, cách gấp nhóm, câu chữ phụ. Sửa mục «Basis map» của `DESIGN.md` trước khi viết code.
