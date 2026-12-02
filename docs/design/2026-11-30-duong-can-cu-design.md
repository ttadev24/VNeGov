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
# Đường căn cứ: người dân thấy vì sao máy biết

Chốt với chủ dự án ngày 30/11/2026. Thay mục backlog «đồ thị tri thức trong Hỏi đáp» của [cách làm phần còn lại](2026-11-28-lam-phan-con-lai-design.md). Cần [V5](2026-11-30-v5-hang-viec-design.md) xong trước; chia sẻ bộ vẽ với [bản đồ căn cứ](2026-11-30-v6-ban-do-can-cu-design.md).

## 1. Vì sao

Vòng «dạy một lần» kết thúc ở kết quả Tiền kiểm của người thứ hai. Hôm nay màn đó chỉ ghi «Còn thiếu: Trích lục ghi chú ly hôn» và một chip điều luật, không cho thấy kết luận này đến từ một câu trả lời cán bộ vừa duyệt. Đường căn cứ làm mắt xích đó nhìn thấy được, trong Tiền kiểm và trong Hỏi đáp.

**Thành công là:** người xem chỉ ba giây cũng nói được «à, vì Sở vừa trả lời một ca giống thế này».

**Không làm:** bản đồ toàn kho cho người dân, đồ thị lực đẩy, để mô hình viết hay đoán mắt xích, lưu thêm dữ liệu cá nhân.

**Phản mục tiêu:** đường đi đẹp mà sai. Thiếu dữ liệu chứng minh thì bỏ mắt xích, không vẽ cho đủ.

## 2. Các cách đã cân nhắc

| Cách | Vì sao |
|---|---|
| **Mô-đun thuần ở máy chủ dựng mắt xích, một bộ vẽ SVG mới** (đã chọn) | một chỗ lọc riêng tư, thử được, `/do-thi` không đổi |
| Mở rộng `graphLayout.js` | hàm gắn với bốn cột phường → luật, dễ hỏng `/do-thi` |
| Bố cục lực đẩy | mỗi lần một hình, khó dùng bàn phím |

Nơi hiện và mức công khai: **cả hai nơi, chỉ lộ mã `KT-…`** (đã chọn); chỉ ở Hỏi đáp thì trượt cao trào, không nối về KT thì mất ý «đã được dạy».

## 3. Lỗi chặn phải sửa trước (thuộc V4b, PR #162)

`option.from` đang có hai nghĩa. Máy chủ ghi **id câu hỏi** (`answerSuggest.js:153`) và kiểm lại so với id (`recheck.js:36`), nhưng `RulesTab.js:288` ghi đè bằng **mã HD** khi chuyên viên giữ lựa chọn. Hệ quả: hồ sơ người thứ nhất không bao giờ chuyển khỏi «Chưa đủ căn cứ».

Chốt: **`from` luôn là id câu hỏi.**
- `RulesTab` giữ nguyên `option.from` máy chủ đưa, không thay bằng `source`.
- `GET /api/rules/:code` (khu Sở) trả thêm `origins: { <id câu hỏi>: 'HD-…' }` để chip sau khi tải lại vẫn ghi «Từ câu trả lời HD-…».
- Lựa chọn cũ lỡ mang `HD-…`: `linkedIds` nhận thêm mã của các câu liên quan, để dữ liệu thử đã lưu vẫn chạy.
- Mã HD và id câu hỏi không bao giờ ra route công khai; `publicRules` và `questionsOf` đã lọc, thêm test giữ điều đó.
- Test nối hai đầu: giữ lựa chọn qua đúng hàm mà `RulesTab` dùng, lưu, rồi `adoptOptions` phải nhận ra. Hiện mỗi đầu có test riêng nên lỗi lọt.

## 4. Mắt xích

`basisPath(...)` trong `app/server/basisPath.js`, hàm thuần. Thứ tự cố định, thiếu thì bỏ:

| Mắt xích | Nội dung | Nguồn chứng minh |
|---|---|---|
| `answer` | «Bạn chọn «Đã ly hôn ở nước ngoài»» | `facts` của lượt này và nhãn lựa chọn |
| `service` | tên, mã thủ tục | bản đã xuất bản |
| `rule` | câu «Khi … thì …», lời của `publicRules` | quy tắc **thật sự kích hoạt** |
| `article` | Điều, đoạn trích nguyên văn | `rule.basis` hoặc căn cứ của câu trả lời |
| `knowledge` | mã KT, tiêu đề, ngày duyệt, «Lãnh đạo Sở» | xem dưới |

- Quy tắc kích hoạt được tính lại bằng cùng hàm `whenTruth` (`firedRules`), không thêm khoá nội bộ nào vào kết quả `evaluateChecklist`.
- **Nối KT trong Tiền kiểm:** quy tắc kích hoạt dùng lựa chọn có `from` → câu hỏi → `merged_into` nếu có → `knowledge_id` → mục KT. Mục đã bị thay thì đi theo `replaced_by` tới bản hiện hành. Đứt ở đâu thì không có mắt xích KT.
- **Nối KT trong Hỏi đáp:** chỉ mục `hoi-dap:KT-…` nằm trong trích dẫn đã qua kiểm; Điều nối với KT khi `citations` của KT có Điều đó.
- **«Sở vừa duyệt hôm nay»:** `todayVN(approved_at) === todayVN(now)`. Ngày khác thì «Sở duyệt 10/12/2026». Không dùng ngày «Xem như ngày».
- Ghi vai «Lãnh đạo Sở», không ghi tên tài khoản. Ngày duyệt bộ quy tắc chỉ hiện khi sổ duyệt có lần duyệt `quy-tac` của thủ tục; bộ quy tắc gieo sẵn không có.
- **Không bao giờ có trong đường:** `HD-…`, id câu hỏi, `PCB-…`, lời của người thứ nhất, giá trị tờ khai.

## 5. Máy chủ

- `POST /public/precheck/:code/check`, `POST` và `GET /public/checklists…`: `precheck.paths` là `[{ key, steps: [...] }]`, `key` trùng `missing[].key` (kind `paper`) hoặc mục trong «Giấy mang theo». Không thêm lời gọi mô hình, chỉ đọc khi có quy tắc kích hoạt; `questions` theo `merged_into` một lần, `knowledge_items` theo `replaced_by` tối đa ba lần, sổ duyệt một lần.
- Câu trả lời Hỏi đáp: thêm `path` (một đường) khi có thủ tục hoặc KT. Câu chỉ tra phường thì không có.
- Lỗi khi dựng đường: ghi log, trả kết quả **không có đường**. Đường không bao giờ làm hỏng câu trả lời.
- PDF và thư không đổi.

## 6. Màn hình

```
 Còn thiếu
 • Trích lục ghi chú ly hôn                      [Về bước 2]
   Vì sao? ▾
   ○ Bạn chọn «Đã ly hôn ở nước ngoài»
   │
   ○ Quy tắc: Khi đã ly hôn ở nước ngoài thì thêm giấy Trích lục…
   │
   ○ Điều 37 Luật Hộ tịch 2014  «…nguyên văn…»
   │
   ◉ KT-0042 Ly hôn ở nước ngoài     Sở vừa duyệt hôm nay
```

- Component `BasisPath` (`app/web/components/basis/`): **một danh sách có thứ tự thật** (`<ol>`), đường nối là SVG trang trí `aria-hidden`. Không có SVG vẫn đọc trọn. Đây cũng là bản chữ tương đương.
- Tiền kiểm: mỗi mục thiếu có «Vì sao?» đóng sẵn, **trừ mục có KT duyệt hôm nay thì mở sẵn**. Tối đa một mục mở sẵn.
- Hỏi đáp: nhóm gấp «Đường căn cứ» cạnh «Căn cứ pháp lý», không thay nhóm đó. Có KT thì câu trả lời mang chip «Theo câu trả lời Sở đã duyệt».
- Bấm mắt xích: Điều mở đoạn trích tại chỗ (dùng `CiteQuote`), KT mở `/id/hoi-dap/KT-…`, thủ tục mở `/thu-tuc`.
- Chuyển động: Reveal, các mắt xích hiện lần lượt cách nhau 60 ms, một lần mỗi kết quả mới. Không chạy lại khi mở gấp. Tắt chuyển động thì hiện ngay.
- Ở 360 px và Chữ lớn: một cột, nút 64 px ở Chữ lớn, nút «Nghe» đọc lời nối của đường theo `speech` đã ký như các câu khác.
- `DESIGN.md` thêm mục «Basis path» trước khi viết code. Dấu «Sở vừa duyệt» dùng chip `data-tone="ok"`, không dùng con dấu đỏ: con dấu là của bìa gói.

## 7. Kiểm thử phải có

- `basisPath.test.js`: đủ đường; `from` không khớp thì bỏ KT; câu gộp; KT bị thay; quy tắc không kích hoạt không vào đường; ngày Việt Nam quanh nửa đêm.
- Test riêng tư: chuỗi JSON trả ra của cả ba route không chứa `HD-`, uuid, tên tài khoản, chữ trong `others` của người khác.
- `recheck.test.js` và `ruleEdit.test.js`: test nối hai đầu của mục 3.
- e2e `tien-kiem.spec.mjs`: người thứ hai cùng hoàn cảnh thấy đường mở sẵn kèm mã KT; đi hết bằng bàn phím; tắt chuyển động.

## 8. Để lại cho người làm

Câu chữ nối trong «Vì sao?», hình nút, chia commit.
