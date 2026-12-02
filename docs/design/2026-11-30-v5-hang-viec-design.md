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
# V5 Hàng việc: bàn thư theo hạn và phiếu phân phát

Chốt với chủ dự án ngày 30/11/2026. Chi tiết hoá mục 7 của [giao diện trực quan](2026-11-26-giao-dien-truc-quan-design.md). Task 14 của [kế hoạch Tiền kiểm](2026-11-26-tien-kiem-plan.md) giữ nguyên, làm trong cùng đợt. Hai spec liền kề: [đường căn cứ](2026-11-30-duong-can-cu-design.md), [bản đồ căn cứ](2026-11-30-v6-ban-do-can-cu-design.md).

## 1. Vì sao

Thông điệp của buổi chung kết: «Người thứ nhất làm hệ thống bí. Cán bộ dạy nó một lần, có luật và có chữ duyệt. Người thứ hai hỏi thì nó tự biết.» Hàng việc là chỗ cán bộ dạy. Hôm nay tám người hỏi cùng một ý là tám dòng và tám lần bấm, nên không thấy được «một lần».

**Thành công là:** chuyên viên mở màn, trong vài giây biết việc nào gấp và câu nào nhiều người hỏi; sau khi một câu được duyệt, gắn nó cho những người cùng hoàn cảnh bằng một lần rà và một lần xác nhận.

**Phản mục tiêu:** gửi câu trả lời đúng cho sai người. «Đã ly hôn» và «đã ly hôn ở nước ngoài» giống chữ, khác căn cứ. Thà để lại trong hàng còn hơn gắn nhầm.

**Không làm:** đổi vòng trả lời Flowable, tự gắn không qua người, thêm thư viện, thêm lời gọi mô hình sinh chữ, kéo thả.

## 2. Hiện trạng phải biết

- `GET /api/questions` trả `similarCount` (số câu giống) chứ **không trả cụm**. Mục 7 cũ ghi «dữ liệu `similar` đã có» là chưa đúng.
- Độ giống là cosine của `bge-m3`, ngưỡng `SIMILAR_MIN = 0,8`, tối đa 100 câu, giữ trong bộ nhớ.
- Câu hỏi Tiền kiểm có chữ «`<tên thủ tục>: …`» ở đầu. Nhúng cả chuỗi làm hai ca khác nhau của cùng thủ tục trông giống nhau.
- `POST /api/questions/:id/classify` với `action: 'attach'` chỉ nhận câu ở trạng thái `moi` và **không gọi kiểm lại hồ sơ**.
- `linkedIds` (`recheck.js`) chỉ biết câu hỏi của hồ sơ và câu nó gộp vào. Câu được **gắn** cùng một mục KT không được tính, nên hồ sơ của người đó vẫn «Chưa đủ căn cứ» sau khi quy tắc mới có hiệu lực.

## 3. Các cách đã cân nhắc

| Cách gắn cho cả cụm | Được | Mất |
|---|---|---|
| Từng câu một nút | an toàn | tám câu vẫn là tám lần bấm |
| Một nút cho cả cụm | nhanh | gom sai thì trả lời sai nhiều người |
| **Phiếu phân phát** (đã chọn) | một lần rà, một lần xác nhận, câu lệch không tích | phải dựng phép so hoàn cảnh |

Gom cụm ở máy chủ (đã chọn) thay vì ở trình duyệt, vì vectơ nhúng không rời máy chủ.

## 4. Luật gom cụm

Hàm thuần `clusterQuestions(rows, vectors, { min })` trong `app/server/questionClusters.js`:

1. Duyệt câu theo `created_at` tăng dần, rồi `id`. Câu đầu tiên của một cụm là **câu đại diện**; câu cũ nhất còn mở nên thẻ không nhảy chỗ khi có câu mới.
2. Một câu vào cụm có đại diện giống nó nhất, khi **cùng `serviceCode`** và cosine ≥ `min` **với đại diện**. Không nối chuỗi A~B~C. Bằng điểm thì vào cụm cũ hơn.
3. Câu không có `serviceCode` chỉ gom với câu cũng không có.
4. Chữ đem nhúng: câu Tiền kiểm dùng các dòng `context.precheck.others` và tên giấy nối bằng «; »; câu khác dùng `question`.
5. Quá `MAX_SIMILAR_ROWS` thì gom 100 câu có hạn sớm nhất, còn lại là thẻ đơn; màn ghi «Chỉ gom 100 câu có hạn sớm nhất».
6. Mô hình nhúng chết: mỗi câu một thẻ đơn, màn vẫn dùng được và có dòng «Chưa gom được câu giống nhau».

**Phép so hoàn cảnh** `sameCase(a, b, ruleSet)` trả `{ same, differs: [{ question, a, b }], unknown: [question] }`, tính trên `facts` theo các câu hỏi của bộ quy tắc và trên **tập mã câu hỏi** của `others` (chữ tự do trong `others` không so được). `same` đúng khi không có chỗ khác và không có chỗ thiếu. Câu không có `serviceCode` luôn `same: false`.

## 5. Máy chủ

- `GET /api/questions/clusters` (`staffAny`): `{ clusters, grouped, capped }`, mỗi cụm `{ id, representative: {id, code, question}, serviceCode, people, dueAt, rows: [id…], knowledge: {id, title} | null }`, `id` là id câu đại diện. `people` là số câu trong cụm kể cả câu đã gộp vào chúng. `knowledge` là mục đầu của `suggestedKnowledge` cho câu đại diện, nhớ theo (chữ, ngày duyệt KT mới nhất) để màn tự tải lại không hỏi lại cơ sở dữ liệu.
- `GET /api/questions/clusters/:id/attach?knowledge=KT-…` (`cvOnly`): dữ liệu phiếu phân phát. Mỗi dòng `{ id, code, question, same, differs, unknown, attachable, reason }`; `attachable` là `status === 'moi'`, sai thì `reason` ghi «Đang soạn» hay «Đang làm rõ».
- Hoàn cảnh chuẩn để so: câu hỏi đã sinh ra mục KT (`knowledge_id` bằng KT và `draft` khác rỗng, duyệt sớm nhất). Không có câu nào thì mọi dòng `same: false`.
- `POST /api/questions/attach` (`cvOnly`, `bodyLimit` 8192): `{ knowledgeId, ids }`, 1 đến 20 id khác nhau. Dùng lại đúng đoạn `attach` hiện có, tách thành `attachOne`. Xử lý lần lượt, trả `{ results: [{ id, ok, error? }] }`; câu hỏng không chặn câu sau, câu đã xong không lùi lại.
- `attachOne` thành công trên câu Tiền kiểm thì gọi `recheck(serviceCode, code)` như lúc duyệt.
- `linkedIds` thêm id của các câu **có cùng `knowledge_id`** với câu của hồ sơ. Người gắn đã xác nhận cùng hoàn cảnh, nên lựa chọn mới sinh từ câu gốc áp dụng được cho hồ sơ này.

Không cột mới, không migration.

## 6. Màn hình

```
 Quá hạn 7 ●●●●●●●  Hôm nay 3 ●●●  Mai 2 ●●  Sau 4 ●●●●  Chờ dân 2 ○○
 ┌ Ly hôn ở nước ngoài, xin xác nhận ───┐ ┌ Khai sinh cho cháu ┐
 │ 5 người hỏi · quá hạn 2 ngày          │ │ 1 người · còn 1 ngày│
 │ ✦ KT-0042 có thể trả lời cụm này      │ └─────────────────────┘
 │ [Xem cụm]            [Phân phát KT-0042]
 └───────────────────────────────────────┘
```

- **Dải hạn:** năm nhóm theo ngày Việt Nam; «Chờ dân» là `cho-dan`. Bấm nhóm thì lọc, bấm lại thì bỏ. Dưới dải là năm con số có nhãn, cũng là bản chữ. Trên 24 câu một nhóm thì vẽ 24 chấm và «+N».
- **Thẻ cụm:** câu đại diện (cắt hai dòng), số người, hạn gần nhất, gợi ý KT có `.mark-ai`. Cụm từ 4 người trở lên rộng hai cột; không tô màu theo độ đông. Xếp theo hạn gần nhất.
- **Ngăn phải:** bong bóng từng câu (không địa chỉ), rồi phiếu trả lời của **câu đang chọn** dạng tờ giấy nhỏ: nháp, con số mang bút dạ cho tới khi sửa, chip điều luật, «Gửi duyệt». Phiếu dùng lại `DraftFields`, `SourcePanel` và luồng của `Compose`; không viết bộ soạn thứ hai.
- **Phiếu phân phát:** hộp thoại «Gắn KT-0042 cho N câu»; câu trả lời đã duyệt ở trên, danh sách ở dưới.

```
 ☑ «Tôi ly hôn bên Đức…»    Cùng thủ tục, cùng hoàn cảnh
 ☐ «Tôi ly hôn rồi…»        Khác: Trước đây đã kết hôn? Đã ly hôn / Trường hợp khác
 ☐ «Xin giấy độc thân…»     Chưa rõ hoàn cảnh
 –  «Bản án ở Mỹ…»          Đang soạn, không gắn được
            1 câu để lại hàng việc          [Gắn cho 1 câu]
```

  Chỉ dòng `same` được tích sẵn. Dòng khác hay thiếu tích được bằng tay, kèm chữ nêu chỗ khác. Câu lỗi nằm lại với lý do và «Thử lại». Xong thì tiêu điểm về thẻ cụm, hoặc về tiêu đề màn khi thẻ không còn.
- **Danh sách:** công tắc có ba kiểu «Bàn thư» (mặc định), «Bảng», «Cột». Lựa chọn đã lưu trong trình duyệt được giữ.
- **Trống, đang tải, lỗi:** khung chờ đúng hình dải và thẻ; lỗi tải cụm thì rơi về «Bảng» kèm một dòng báo, không chặn màn.
- **Lãnh đạo và cán bộ khác:** xem được dải và cụm, không có phân phát.

## 7. Giao diện và trợ năng

`DESIGN.md` thắng. Bổ sung mục «Deadline desk» trước khi viết code: công tắc ba kiểu, phiếu phân phát, ngưỡng 24 chấm và 4 người. Chuyển động chỉ dùng Reveal cho thẻ cụm. Chấm không mang nghĩa một mình: số và nhãn luôn có. Nút 44 px (64 px ở Chữ lớn). Dưới 1100 px ngăn phải thành trang xếp dưới như `reveal.js` đang làm. Mọi việc làm được bằng bàn phím.

## 8. Kiểm thử phải có

- `questionClusters.test.js`: không nối chuỗi; khác `serviceCode` không gom; đại diện ổn định khi thêm câu mới; câu Tiền kiểm bỏ tiền tố tên thủ tục; `sameCase` phân biệt khác và thiếu.
- `staffQuestions.test.js`: nhúng chết vẫn 200; `attach` nhiều câu có một câu hỏng; 21 id trả 400; Lãnh đạo gọi trả 403; gắn câu Tiền kiểm gọi `recheck`.
- `recheck.test.js`: hồ sơ của câu được **gắn** cùng KT nhận lựa chọn mới; câu khác KT thì không.
- e2e `so-vong-tra-loi.spec.mjs`: hai câu cùng hoàn cảnh và một câu khác, duyệt một câu, phân phát, câu khác ở lại.

## 9. Để lại cho người làm

Vị trí chấm trong dải, câu chữ phụ, chia commit. Chia hai PR nếu cần: máy chủ kèm bàn thư, rồi phân phát kèm Task 14.
