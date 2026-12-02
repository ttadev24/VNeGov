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
# Tiến độ hồ sơ theo bước (M08 lát 9, `feat/tien-do-ho-so`)

Thiết kế mẹ: [2026-11-08-nguoi-dan-giong-noi-design.md](2026-11-08-nguoi-dan-giong-noi-design.md) mục 10. Tài liệu này chốt chi tiết và **thay** mục đó ở những chỗ khác nhau. Trạng thái: đã duyệt. Ngày 09/11/2026. Người làm: toilact.

## 1. Vì sao

Sau khi nộp, người dân chỉ thấy một nhãn ("Đang xử lý") và không biết hồ sơ đi tới đâu, bao giờ có kết quả. Họ quay lại hỏi hoặc gọi cán bộ. Mẫu Path cho biết hồ sơ đã qua những bước nào, đang ở đâu, và bao giờ xong.

**Thành công là:** người dân mở hồ sơ của mình và trả lời được hai câu bằng một cái nhìn: "đang ở bước nào" và "bao giờ có kết quả". Người cao tuổi nghe được cùng nội dung đó đọc to.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**
- Mỗi hồ sơ của người dân có `progress`: danh sách bước kèm trạng thái, và một dòng hạn bằng lời.
- Mẫu Path ở cả hai giao diện: giao diện thường (bấm hồ sơ để mở rộng tại chỗ) và chế độ người cao tuổi (điền vào chỗ chừa `data-slot="tien-do"` của màn chi tiết).
- Chế độ người cao tuổi đọc to được câu tiến độ (token đọc ký sẵn từ server, như nhãn ô và ý kiến cán bộ).

**Không làm**
- Hạn của từng bước (việc nội bộ của cán bộ).
- Tên hoặc vai cán bộ đang xử lý, lịch sử ai làm gì.
- Thông báo đẩy, email, tự làm mới liên tục. Dữ liệu tải khi mở trang và khi mở hồ sơ.
- Migration, bảng mới, đổi luồng Flowable hay `POST /requests`.

**Phản mục tiêu:** người dân thấy một bước nội bộ (`ai-notes`) hoặc bước xác minh mà hồ sơ của họ không qua; hạn hiện sai trong lúc hồ sơ chờ họ bổ sung.

## 3. Dữ liệu

Mỗi hồ sơ đã lưu biến `flow` (JSON `{ buoc, xacMinh }`) và `deadlineAt` trong Flowable. `GET /api/requests` thêm cho mỗi dòng:

```
progress: {
  steps: [{ ma, ten, state }],   // state: 'done' | 'now' | 'todo' | 'stop'
  note: 'cho-bo-sung' | 'tu-choi' | null,
  clock: { due, remainingHours, state } | null,   // clockOf của deadlines.js
  text: 'Còn 5 giờ làm việc',                      // câu hạn bằng lời, null khi không có hạn
}
progressSpeech: [{ start, end, token }]            // speechFor(câu tiến độ)
```

Hồ sơ không có `flow` dùng được (trước khi biến này có, hoặc hỏng) thì `progress` là `null` và giao diện không hiện Path, không báo lỗi; một hồ sơ hỏng không được làm hỏng cả danh sách.

## 4. Ánh xạ bước (quyết định của người duyệt)

- **Path gồm các bước chính của luồng** (`flowShape(...).steps`, đã gồm bước "Trả kết quả" khi luồng kết thúc ở bước ký), đúng tên trong thủ tục.
- **Bước xác minh** chỉ hiện khi hồ sơ đang ở đó hoặc đã đi qua nó.
- **`ai-notes` không bao giờ hiện**; hồ sơ đang ở đó tính là đang ở bước đầu của công chức.
- **Trả về bước trước:** Path lùi theo, chỉ bước hiện tại sáng, không thêm chữ giải thích.
- **Cần bổ sung:** bước hiện tại là bước mà hồ sơ đang đứng; `note: 'cho-bo-sung'` hiện dòng "Chờ bạn bổ sung" ngay trên Path, kèm nút "Bổ sung hồ sơ" sẵn có.
- **Bị từ chối:** bước nơi bị từ chối đánh dấu `stop` ("Không được duyệt"); các bước sau là `todo`; ý kiến cán bộ hiện như hiện nay.
- **Đã duyệt:** mọi bước `done`.

## 5. Hạn bằng lời

Chỉ hạn của cả hồ sơ (`deadlineAt`):
- Đang xử lý: "Dự kiến xong trước 15:00 ngày 12/11" và "Còn N giờ làm việc" (từ 8 giờ làm việc trở lên đổi sang "Còn N ngày làm việc", lấy độ dài ngày từ lịch làm việc của `workHours.js`). Giờ ghi theo múi giờ Việt Nam.
- Sắp hết (`sap-het`): thêm "Sắp tới hạn". Quá hạn: "Đã quá hạn, cán bộ đang xử lý".
- Chờ bổ sung: không hiện hạn; "Đang chờ bạn bổ sung, thời gian chờ không tính vào hạn".
- Đã xong (duyệt hoặc từ chối): không hiện hạn.

## 6. Giao diện

`DESIGN.md` được cập nhật trước (mục Progress/Path và bảng "My cases"). Một thành phần `StepPath` dùng chung cho hai giao diện:
- Số trong con dấu, tên bước, trạng thái bằng chữ và biểu tượng (không chỉ bằng màu): đã xong, đang ở đây, chưa tới, dừng.
- Điện thoại: danh sách dọc. Giao diện thường từ 768px: ngang, nối bằng đường cong như mẫu Path. Chế độ người cao tuổi: luôn dọc, chữ 20px, hàng cao tối thiểu 56px.
- Giao diện thường: mỗi dòng hồ sơ có nút "Xem tiến độ" mở rộng tại chỗ (`aria-expanded`). Nhiều hồ sơ có thể mở cùng lúc.
- Chế độ người cao tuổi: Path và câu hạn nằm trong `data-slot="tien-do"`; nút Nghe (`Listen`) đọc `progressSpeech`.
- Giảm chuyển động: không có hiệu ứng nào ngoài chuyển màu.

## 7. Để người làm quyết định

- Cách biết bước đang đứng khi hồ sơ ở `supplement` hoặc `issue` (suy ra từ lịch sử tác vụ Flowable); nếu không suy ra được thì `progress` là `null`.
- Có gộp các cuộc gọi Flowable cho nhiều hồ sơ hay không (hiện đã 2 đến 3 cuộc gọi mỗi dòng, danh sách tối đa 50).
- Tên thành phần, cấu trúc tệp thuần để test.

## 8. Kiểm chứng

- Test thuần (`node --test`): ánh xạ trạng thái theo từng trường hợp mục 4, câu hạn mục 5, hồ sơ hỏng trả `null`.
- Test tuyến `/api/requests` với Flowable giả: đủ các trạng thái, không lộ `ai-notes`, hồ sơ hỏng không làm hỏng danh sách.
- `e2e.sh`: một hồ sơ thật đi qua Tiếp nhận và Thẩm định, kiểm `progress` đổi theo.
- Trình duyệt ở 390px và 1280px, giao diện thường và chế độ người cao tuổi, theo checklist `DESIGN.md`.
