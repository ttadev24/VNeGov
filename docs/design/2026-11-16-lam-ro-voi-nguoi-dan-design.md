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
# Chặng Làm rõ với người dân và trang Theo dõi câu hỏi mới

Ngày: 16/11/2026. Trạng thái: chờ duyệt. Làm trên nhánh mới từ `main` (sau PR #98).

## 1. Vì sao

Khi trợ lý không có căn cứ, câu hỏi của người dân đi vào vòng trả lời của Sở. Nhiều câu thiếu thông tin để trả lời đúng, nên chuyên viên phải hỏi lại người dân. Phần "hỏi thêm người dân" hiện có nhưng quá mỏng:

- Một hỏi, một đáp: chuyên viên gửi một câu, người dân trả lời đúng một lần. Người dân không tự viết thêm được.
- Chỉ hỏi được ở bước "Đang soạn"; ô hỏi nằm cuối màn soạn, dưới bản nháp.
- `cho-dan` chỉ là một trạng thái trong bảng, không phải một bước của quy trình Flowable `vong-tra-loi` (ADR 0027).
- Người dân không trả lời thì câu hỏi nằm ở `cho-dan` mãi; chuyên viên không đi tiếp được.
- Không ai báo cho người dân. Họ phải tự mở lại trang bằng mã mới biết Sở hỏi thêm.
- Trang Theo dõi vẫn ghi "Chuyên viên Sở đang soạn" khi Sở đang chờ người dân, ẩn lịch sử trao đổi khi đang bị hỏi, và trang trống khi chưa nhập mã.
- Bản nháp AI của chuyên viên chỉ đọc câu hỏi gốc, không đọc phần người dân đã trả lời thêm.
- Lãnh đạo Sở không thấy cuộc trao đổi khi duyệt. Nhãn người gửi ở màn chuyên viên hiện chữ thô `dan` (bảng `SENDER` trong `Compose.js` ghi sai khoá).

**Người dùng muốn:** khi cán bộ chưa rõ thì trao đổi qua lại với người dân; rõ hết rồi mới soạn và trình Lãnh đạo Sở. Quy trình phải gây ấn tượng với ban giám khảo, và không dùng từ "ticket" ở giao diện hay tài liệu.

**Điều tạo ấn tượng:** ban giám khảo thấy trong một vòng khép kín cả động cơ quy trình (một chặng có đồng hồ thật), AI (gợi ý câu hỏi, soạn nháp từ phần đã làm rõ) và dữ liệu có cấu trúc (câu trả lời bấm chọn thành dữ kiện của quy tắc), trên hai màn hình cạnh nhau.

## 2. Mục tiêu

1. **Làm rõ** là một chặng riêng của quy trình `vong-tra-loi` trong Flowable, vào được từ bước phân loại và từ bước soạn.
2. Trao đổi nhiều lượt, hai chiều, có giờ gửi. Người dân viết thêm được khi câu hỏi còn mở.
3. Flowable giữ đồng hồ của chặng: nhắc người dân, rồi trả câu hỏi về chuyên viên khi hết hạn chờ. Không câu hỏi nào bị kẹt.
4. Máy gợi ý câu hỏi làm rõ: từ dữ kiện còn thiếu của quy tắc (kèm nút chọn), và từ AI. Chuyên viên luôn là người bấm gửi.
5. Câu trả lời bấm chọn của người dân thành dữ kiện (`context.facts`) của câu hỏi. Bản nháp AI và phiếu chuẩn bị dùng lại dữ kiện đó.
6. Người dân có thể để lại email để được báo khi Sở hỏi thêm, nhắc, trả lời hoặc đóng câu hỏi. Địa chỉ bị xoá khi câu hỏi đóng.
7. Trang Theo dõi câu hỏi mới: nói rõ ai đang giữ việc, cho trả lời ngay tại chỗ, hiện cả cuộc trao đổi, cập nhật gần như tức thì, và không trống khi chưa nhập mã.
8. Lãnh đạo Sở thấy cuộc trao đổi và các dữ kiện khi duyệt.
9. Chế độ Chữ lớn làm được cùng các việc của người dân.

## 3. Không làm

- Trò chuyện trực tiếp (websocket), trạng thái "đang online", "đang gõ".
- SMS, Zalo, trả lời bằng cách hồi âm thư.
- Gửi ảnh hay tệp trong cuộc trao đổi.
- Tài khoản người dân.
- Mở lại câu hỏi đã trả lời hoặc đã đóng. Người dân gửi câu hỏi mới.
- Chỉ số mới trên bảng điều hành, ngoài việc các con số đang có không được sai vì trạng thái mới.
- Thay đổi kho tri thức: mục tri thức vẫn chỉ giữ câu hỏi đã viết lại ở dạng chung.
- Tính hạn theo ngày làm việc cho hai đồng hồ mới: dùng ngày lịch.

**Điều sẽ làm hỏng tính năng dù nó vẫn chạy:**

- Địa chỉ email còn lại sau khi câu hỏi đóng, hoặc xuất hiện trong nhật ký, `usage_events`, mục tri thức hay màn hình của cán bộ.
- Một câu hỏi gợi ý của máy tới người dân mà không có chuyên viên bấm gửi.
- Một dữ kiện được ghi từ lựa chọn không thuộc các lựa chọn của câu hỏi đó, hoặc từ chữ người dân tự gõ.
- Một câu hỏi không có ai giữ: không ở hàng việc của chuyên viên, không chờ người dân có đồng hồ, không chờ duyệt.
- Người dân nhận hai thư cho cùng một việc (cùng một lần hỏi, cùng một lần nhắc).
- Câu hỏi đang mở trước khi triển khai bị kẹt hoặc không dùng được chặng mới.
- Bản cài sạch không có SMTP bị lỗi, hoặc còn hiện chữ về email.
- Chuyên viên đóng được câu hỏi khi người dân vẫn còn trong hạn chờ.
- Chữ "ticket" xuất hiện trên giao diện, trong thư hay trong tài liệu.

## 4. Ràng buộc

- Sửa `DESIGN.md` trước khi sửa giao diện (hành trình 2 và 3, thành phần của trang Theo dõi, hàng việc, màn làm rõ, Chữ lớn). Một màn một nút chính.
- Không thêm thư viện, không thêm image Docker. Thư dùng `nodemailer` và `mail.js` đã có. Cần thêm thì dừng lại và hỏi.
- Tầng nghiệp vụ vẫn nằm trong BFF; Flowable giữ trạng thái, việc của từng người và đồng hồ (như ADR 0027). Giữ nguyên mã các bước `phan-loai`, `soan`, `duyet` để tiến trình cũ vẫn hoàn thành được.
- Mọi cấu hình mới đọc từ biến môi trường, có mặc định, thêm vào `.env.example`, `scripts/init-env.sh`, `app/compose.yml` và bảng cấu hình của README.
- Migration không sửa hay xoá dữ liệu, chạy lại được nhiều lần.
- Bản cài sạch không có SMTP chạy đủ; chỉ ẩn phần email.
- AI hiểu, máy chủ kiểm: dữ kiện chỉ đi qua `cleanFacts`; bản nháp AI vẫn qua `checkDraft`; nội dung gửi mô hình đi qua `redact()` như câu hỏi hiện nay.
- Luật bốn mắt không đổi: người duyệt khác người soạn.
- Từ dùng trên giao diện và tài liệu: "Làm rõ", "Trao đổi với Sở", "Trao đổi với người dân". Không dùng "ticket".

## 5. Các cách đã cân nhắc

- **A. Chặng Làm rõ thật trong quy trình (đã chọn).** Một bước riêng trong Flowable, trao đổi nhiều lượt, có đồng hồ, gợi ý của máy và email. Người dùng chọn hướng này.
- **B. Chỉ sửa giao diện.** Giữ một hỏi một đáp, cho hiện lịch sử và sửa nhãn. Rẻ, nhưng câu hỏi vẫn kẹt được và không có gì để trình diễn. Bỏ.
- **C. Trò chuyện trực tiếp.** Ấn tượng lúc demo, nhưng cán bộ không trực sẵn và phải dựng cả lớp hiện diện. Sai với cách cơ quan làm việc. Bỏ.

Báo cho người dân:

- **Chỉ dùng mã (như hiện nay).** Không lưu gì thêm, nhưng phần lớn người dân không quay lại. Bỏ.
- **Email tuỳ chọn (đã chọn).** Người dùng giao cho người thiết kế chọn.
- **Email bắt buộc.** Trái nguyên tắc không để lại thông tin. Bỏ.

Đưa đồng hồ vào đâu:

- **Timer của Flowable, BFF đối soát định kỳ (đã chọn).** Đồng hồ nằm trong sơ đồ quy trình, nhìn thấy được; BFF chỉ phản ứng.
- **Đồng hồ trong BFF.** Dễ hơn, nhưng động cơ quy trình không làm gì thêm. Chỉ dùng làm đường lùi (mục 6.2).

## 6. Thiết kế

### 6.1 Trạng thái và ai giữ việc

```text
Mới ──phân loại──► Gắn mục có sẵn / Gộp ────────────────────────────► (kết thúc như hiện nay)
        │
        ├──► Soạn trả lời mới ──► Đang soạn ──► Chờ duyệt ──► Đã trả lời
        │                            │  ▲            └─ Trả về ──► Đang soạn
        │                 Cần làm rõ │  │ Đã rõ
        └──► Cần làm rõ ──► ┌────────▼──┴───────────────────────────┐
                            │ LÀM RÕ                                │
                            │  cho-dan: chờ người dân (đồng hồ)     │
                            │     ⇅  người dân trả lời / Sở hỏi tiếp │
                            │  lam-ro: chuyên viên đọc và quyết định │
                            └──────────────┬────────────────────────┘
                                           └─ hết hạn chờ, chuyên viên đóng ──► Đã đóng
```

- Hai trạng thái của chặng: `cho-dan` (đã có, nghĩa không đổi: Sở đã hỏi, đang chờ người dân) và `lam-ro` (mới: việc đang ở chuyên viên). Thêm `da-dong` (mới: đóng vì không đủ thông tin).
- **Vào chặng:** ở bước phân loại có lựa chọn thứ tư "Cần làm rõ"; ở bước soạn, nút "Cần làm rõ" thay cho "Hỏi thêm người dân" (bản nháp đang có được lưu lại). Cả hai đưa câu hỏi sang `lam-ro`; chuyên viên gửi câu hỏi đầu tiên thì sang `cho-dan`.
- **Trong chặng:** Sở gửi một tin thì `cho-dan`. Người dân trả lời thì `lam-ro`. Chuyên viên hỏi tiếp, hoặc bấm "Đã rõ, soạn trả lời" để sang `dang-soan`.
- **Người dân viết thêm** được khi câu hỏi ở `moi`, `lam-ro`, `cho-dan`, `dang-soan`. Ở `cho-dan` thì tin đó là câu trả lời (sang `lam-ro`); ở các trạng thái khác tin được lưu, trạng thái không đổi, hàng việc đánh dấu "Người dân vừa viết". Ở `cho-duyet`, `da-tra-loi`, `da-gop`, `da-dong` thì không nhận tin.
- **Hạn trả lời của Sở** (`due_at`) dừng khi `cho-dan`. Mỗi lần câu hỏi rời `cho-dan`, dù vì người dân trả lời, vì hết hạn chờ hay vì chuyên viên bấm "Đã rõ", hạn lùi đúng bằng thời gian từ lúc câu hỏi vào `cho-dan`. (Hiện chỉ lùi khi người dân trả lời, và tính từ tin cuối của Sở; cả hai đều phải sửa.) Ở `lam-ro` hạn chạy bình thường và câu hỏi có thể quá hạn. Bảng điều hành tính `lam-ro` là đang mở, không tính `da-dong`.
- **Hết hạn chờ:** người dân không trả lời trong hạn chờ thì câu hỏi về `lam-ro` kèm dấu "Hết hạn chờ". Chuyên viên chọn: hỏi lại, soạn với thông tin đang có, hoặc đóng câu hỏi. Chỉ đóng được khi dấu "Hết hạn chờ" đang có, và phải ghi lý do; lý do hiện cho người dân. Dấu mất khi người dân gửi bất kỳ tin nào (trả lời muộn) hoặc khi chuyên viên hỏi lại; khi đó không đóng được nữa.
- **Đồng hồ của một lần chờ** chạy từ lúc câu hỏi vào `cho-dan`. Chuyên viên gửi thêm tin trong lúc đang chờ không làm đồng hồ chạy lại.
- **Người giữ câu hỏi:** chọn "Cần làm rõ" ở bước phân loại ghi chuyên viên đó là người soạn (`drafted_by`), như chọn "Soạn trả lời mới" hiện nay. Ai được làm tiếp ở `lam-ro` theo đúng luật đang áp cho `dang-soan`. Luật bốn mắt vẫn so người duyệt với người soạn.
- **Câu hỏi gộp** (`da-gop`) vẫn đi theo câu chính như hiện nay. Người hỏi của câu gộp không bao giờ thấy cuộc trao đổi của câu chính (đó là lời của người khác) và không viết thêm được. Khi câu chính ở chặng Làm rõ, trang của họ ghi "Sở đang làm rõ một câu hỏi giống câu của bạn", không có ô trả lời.

### 6.2 Quy trình Flowable

Thêm vào `vong-tra-loi.bpmn20.xml`, giữ nguyên `phan-loai`, `soan`, `duyet`:

- Bước người dùng `lam-ro` "Làm rõ với người dân" (nhóm `chuyen-vien-so`). Vào từ cổng phân loại (`action == 'clarify'`) và từ `soan` (hoàn thành với biến báo cần làm rõ). Ra theo biến kết quả: hỏi người dân, đã rõ (sang `soan`), hoặc đóng (sang sự kiện kết thúc mới "đóng vì không đủ thông tin").
- Bước chờ `cho-nguoi-dan` "Người dân trả lời": BFF hoàn thành nó khi người dân trả lời, rồi quay về `lam-ro`. Gắn hai sự kiện đồng hồ biên:
  - không ngắt, sau `CLARIFY_REMIND_AFTER`: ghi dấu "đã tới lúc nhắc" vào tiến trình;
  - có ngắt, sau `CLARIFY_WAIT_LIMIT`: ghi dấu "hết hạn chờ" và quay về `lam-ro`.
- Hai thời lượng là biến của tiến trình, BFF truyền vào khi vào chặng, lấy từ biến môi trường (thời lượng ISO 8601, mặc định `P2D` và `P7D`). Máy demo đặt vài phút để trình diễn trực tiếp.
- **BFF đối soát:** một việc chạy định kỳ (`QUESTION_SWEEP_SECONDS`, mặc định 60) đọc Flowable cho các câu hỏi đang `cho-dan`: thấy dấu nhắc mà chưa gửi thì gửi thư nhắc một lần; thấy tiến trình đã về `lam-ro` thì chuyển trạng thái và đặt dấu "Hết hạn chờ". Mỗi việc chỉ làm một lần dù đối soát chạy lại hay BFF khởi động lại.
- **Việc đầu tiên của kế hoạch là thử:** trên stack thật, xác nhận image `flowable/flowable-rest:7.1.0` đang chạy bộ thực thi việc nền nên timer nổ đúng giờ (repo không cấu hình gì về nó). Nếu timer không chạy được với image hiện có và cấu hình qua biến môi trường, dùng đường lùi: hai bước `lam-ro` và `cho-nguoi-dan` vẫn nằm trong sơ đồ, còn hai đồng hồ do việc đối soát của BFF tính từ giờ gửi câu hỏi. Ghi rõ đường đã dùng trong ADR.
- **Câu hỏi đang mở trước khi triển khai** chạy trên định nghĩa cũ, không có chặng mới. Lúc khởi động, BFF đưa chúng sang định nghĩa mới ở đúng bước tương ứng với trạng thái của chúng. Cách làm do bên làm chọn (mục 7), có test, và không làm mất bản nháp hay cuộc trao đổi.
- ADR 0033 thay phần "trạng thái chờ nằm trong bảng" của ADR 0027.

### 6.3 Tin trao đổi và gợi ý của máy

- Mỗi tin có người gửi (`so` hoặc `dan`), nội dung (tối đa 1000 ký tự), giờ gửi. Tin của Sở có thể kèm 2 đến 4 **lựa chọn**, và có thể gắn với một **dữ kiện** của quy tắc.
- Người dân trả lời bằng cách bấm một lựa chọn của tin mới nhất của Sở, hoặc gõ chữ. Bấm chọn thì nội dung tin là nhãn của lựa chọn. Nếu tin của Sở gắn dữ kiện, giá trị của lựa chọn được ghi vào `context.facts` qua `cleanFacts`. Chữ tự gõ không bao giờ thành dữ kiện.
- **Gợi ý từ quy tắc:** khi câu hỏi có thủ tục và thủ tục có quy tắc, máy chủ dùng `nextQuestion(ruleSet, context.facts)` để đề xuất câu hỏi kèm các lựa chọn của dữ kiện còn thiếu. Không gọi AI. Gửi đi thì tin gắn với dữ kiện đó.
- **Chọn thủ tục:** câu hỏi chưa có thủ tục thì chuyên viên chọn thủ tục liên quan ngay trong màn làm rõ (ghi vào `context.serviceCode`), để có gợi ý từ quy tắc và để phiếu chuẩn bị về sau dùng được dữ kiện. Đổi sang thủ tục khác thì các dữ kiện đang có đi qua `cleanFacts` của thủ tục mới; dữ kiện nào thủ tục mới không khai báo thì bị bỏ.
- Câu trả lời bấm chọn ghi đè dữ kiện cùng mã đã có (người dân vừa nói lại).
- **Gợi ý từ AI:** một nút "AI gợi ý câu hỏi" đề xuất tối đa hai câu hỏi làm rõ từ câu hỏi gốc, cuộc trao đổi và các đoạn đã truy xuất, mỗi câu có thể kèm 2 đến 4 lựa chọn. Gợi ý mang nhãn "AI gợi ý", đổ vào ô soạn để chuyên viên sửa; không gắn dữ kiện. AI tắt hoặc lỗi thì nút báo rõ và chuyên viên tự viết.
- Chuyên viên luôn sửa được câu chữ và các lựa chọn trước khi gửi. Với gợi ý từ quy tắc, sửa câu chữ được nhưng không sửa được giá trị của lựa chọn.
- **Bản nháp AI của chuyên viên** (`draftWithAi`) nay nhận thêm các dữ kiện (viết thành câu) và các tin của người dân, cho cả truy xuất lẫn lời nhắc. Máy kiểm không đổi.
- Ô trả lời của người dân nhắc như ô hỏi: "Không ghi số căn cước, số giấy tờ hay số điện thoại."

### 6.4 Màn của chuyên viên và Lãnh đạo Sở

- **Phân loại:** thêm "Cần làm rõ với người dân" cạnh ba lựa chọn hiện có. "Soạn trả lời mới" vẫn là nút chính.
- **Màn Làm rõ** (cho `lam-ro` và `cho-dan`), thay khung hỏi thêm ở cuối màn soạn:

```
Câu hỏi của người dân  ·  HD-MT10-4250  ·  hạn trả lời: tạm dừng
"Phường cũ của tôi nay là phường nào? ..."
Thủ tục liên quan: [Cấp Giấy xác nhận tình trạng hôn nhân ▾]

Trao đổi với người dân
  Sở · 22:05         Trước đây bạn đã từng kết hôn chưa?   (Chưa từng / Đã ly hôn / Vợ/chồng đã mất)
  Người dân · 22:10  Đã ly hôn            → ghi dữ kiện: tình trạng trước đây = đã ly hôn

Gợi ý câu hỏi
  Từ quy tắc:  "Bạn xin cấp lại hay cấp lần đầu?"   [Dùng]
  [AI gợi ý câu hỏi]

Ô soạn: ....................................   Lựa chọn (không bắt buộc): [..] [..] [+]
[Gửi cho người dân]        [Đã rõ, soạn trả lời]        Đóng câu hỏi (chỉ khi hết hạn chờ)
```

  - Nút chính là "Đã rõ, soạn trả lời" khi tin mới nhất là của người dân; là "Gửi cho người dân" khi ô soạn có chữ. Mỗi lúc một nút chính.
  - Ở `cho-dan`, màn ghi "Đang chờ người dân trả lời", ngày sẽ nhắc và ngày hết hạn chờ. Chuyên viên vẫn gửi thêm tin được.
  - "Đã rõ" từ `cho-dan` cũng được: chuyên viên thôi chờ và soạn với thông tin đang có.
- **Màn soạn:** hiện cuộc trao đổi và các dữ kiện (chỉ đọc) phía trên bản nháp; nút "Cần làm rõ" đưa câu hỏi về chặng Làm rõ.
- **Hàng việc:** thêm làn "Làm rõ" (`lam-ro` trước, `cho-dan` sau). Nhãn: "Người dân đã trả lời", "Hết hạn chờ", "Chờ người dân trả lời" (như hiện nay, hạn ghi "Tạm dừng"). Câu `lam-ro` được tính vào số việc của chuyên viên ở thanh bên. Hàng việc tự làm mới định kỳ, không đè lên bản nháp đang gõ.
- **Màn duyệt của Lãnh đạo Sở:** hiện cuộc trao đổi và các dữ kiện, chỉ đọc, gập sẵn.
- Sửa nhãn người gửi: tin của người dân ghi "Người dân".
- Cán bộ không bao giờ thấy địa chỉ email; chỉ thấy dấu "Người dân nhận thông báo qua email" hoặc không.

### 6.5 Trang Theo dõi câu hỏi

```
Theo dõi câu hỏi · HD-MT10-4250                         [Sao chép mã]
"Phường cũ của tôi nay là phường nào? ..."

┌ Sở đang chờ bạn trả lời ──────────────────────────────────┐
│ Trước đây bạn đã từng kết hôn chưa?                       │
│ [Chưa từng]  [Đã ly hôn]  [Vợ/chồng đã mất]               │
│ Hoặc gõ câu trả lời .............................  [Gửi]  │
└───────────────────────────────────────────────────────────┘

Tiến độ
● Đã gửi                 16/11 21:29
● Làm rõ                 Sở hỏi 16/11 22:05 · đang chờ bạn
○ Chuyên viên Sở soạn
○ Lãnh đạo Sở duyệt
○ Đã trả lời

Trao đổi với Sở (2)
Sở · 16/11 22:05     Trước đây bạn đã từng kết hôn chưa?
Bạn · 16/11 22:10    Đã ly hôn
[Viết thêm cho Sở]

Nhận email khi Sở trả lời: [.....................] [Lưu]      (ẩn khi không có SMTP)
```

- **Khung "ai đang giữ việc"** ở đầu, một câu theo trạng thái: "Sở đã nhận câu hỏi", "Sở đang chờ bạn trả lời" (kèm câu hỏi, các nút chọn và ô gõ; đây là nút chính của trang), "Chuyên viên Sở đang đọc câu trả lời của bạn", "Chuyên viên Sở đang soạn, dự kiến trả lời trước …", "Lãnh đạo Sở đang duyệt", "Đã có câu trả lời", "Sở đã đóng câu hỏi" (kèm lý do và nút "Gửi câu hỏi mới").
- **Tiến độ** do máy chủ trả: năm bước; bước "Làm rõ" chỉ có khi câu hỏi đã từng vào chặng đó. Mỗi bước đã qua có giờ.
- **Trao đổi với Sở** luôn hiện đủ, kể cả khi đang bị hỏi, mỗi tin có người gửi và giờ. "Viết thêm cho Sở" mở ô gõ khi câu hỏi còn nhận tin (mục 6.1).
- **Cập nhật:** khi tab đang mở và câu hỏi chưa đóng, trang hỏi lại máy chủ mỗi 5 giây; câu hỏi đã đóng hoặc tab ẩn thì thôi. Tin mới đến được đọc ra cho trình đọc màn hình (`role="status"`).
- **Khi chưa nhập mã:** ô nhập mã như hiện nay, cộng danh sách "Câu hỏi gần đây trên máy này": tối đa 5 mã kèm ngày gửi, lưu trong `localStorage` khi người dân gửi câu hỏi hoặc mở một mã. Chỉ lưu mã và ngày, không lưu nội dung. Có nút "Xoá khỏi máy này".
- **Câu trả lời của Sở**, nút "Lập phiếu chuẩn bị" và đọc to giữ như hiện nay. Phiếu lập từ đây mang theo thủ tục và các dữ kiện của câu hỏi.
- **Chữ lớn** (`LargeTrack`): cùng nội dung, mỗi màn một việc: khung giữ việc kèm nút chọn và ô trả lời; tiến độ; cuộc trao đổi. Tin của Sở đọc to được (hiện README ghi là chưa).

### 6.6 Email báo cho người dân

- **Nơi nhập:** ô "Email (không bắt buộc)" khi gửi câu hỏi cho Sở (`OfficerAsk`, `Composer`), kèm câu "Sở chỉ dùng địa chỉ này để báo cho bạn về câu hỏi này và xoá nó khi câu hỏi đóng." Thêm, đổi hoặc bỏ được trên trang Theo dõi khi câu hỏi còn mở.
- **Lưu:** một cột trên `api.questions`. Bị xoá khi câu hỏi sang `da-tra-loi` hoặc `da-dong` (sau thư cuối, xem dưới), và khi người dân bấm bỏ. Câu hỏi gộp giữ địa chỉ tới khi câu chính được trả lời hoặc đóng, rồi nhận thư cuối và bị xoá địa chỉ như câu chính. Không vào nhật ký, `usage_events`, kết quả trả cho cán bộ, hay mục tri thức. Kết quả công khai của `/public/questions/:code` chỉ trả có hay không có email, không trả địa chỉ.
- **Năm loại thư**, chữ thuần, mẫu cố định, mỗi thư có mã và link `${PUBLIC_URL}/theo-doi?ma=<mã>`:
  1. Đã nhận câu hỏi (kèm mã để tìm lại).
  2. Sở hỏi thêm: kèm nguyên văn câu hỏi của chuyên viên và các lựa chọn.
  3. Nhắc: Sở vẫn đang chờ, kèm ngày hết hạn chờ.
  4. Đã có câu trả lời: không kèm nội dung câu trả lời, chỉ mời mở link.
  5. Sở đã đóng câu hỏi: kèm lý do.
- Mọi thư có câu "Nếu không phải bạn gửi câu hỏi này, hãy bỏ qua thư; mở link và bấm 'Ngừng nhận email' để không nhận thêm." Thư không chứa câu hỏi gốc hay các tin của người dân.
- Gửi thư không được làm hỏng nghiệp vụ: thư lỗi thì ghi nhật ký (không có địa chỉ) và việc chính vẫn xong.
- **Mỗi việc một thư, kể cả khi BFF khởi động lại:** việc đã gửi thư nào được ghi trong cơ sở dữ liệu cùng câu hỏi (loại thư và lần chờ), không ghi trong bộ nhớ. Mỗi lần chờ có nhiều nhất một thư "Sở hỏi thêm" (cho tin đầu tiên của lần chờ) và một thư nhắc; tin Sở gửi thêm trong cùng lần chờ không sinh thư.
- **Trần:** nhiều nhất 10 thư cho một câu hỏi, không tính thư cuối. Hết trần thì thôi gửi các thư giữa chừng.
- **Hạn mức ngày** (`MAIL_DAILY_MAX`) dùng chung với thư phiếu chuẩn bị, đếm ở một chỗ. Hết hạn mức thì thư giữa chừng (1, 2, 3) bị bỏ và ghi nhật ký.
- **Thư cuối** (4, 5) do việc đối soát gửi cho mọi câu hỏi đã đóng mà còn địa chỉ, gồm cả câu gộp; gửi được thì xoá địa chỉ. Gửi lỗi hoặc hết hạn mức thì thử lại ở các lần đối soát sau, tối đa 24 giờ kể từ lúc đóng; quá 24 giờ thì xoá địa chỉ dù chưa gửi được.
- **Đặt hoặc đổi địa chỉ trên trang Theo dõi:** ai có mã thì làm được, như ai có mã thì đọc được. Tuyến này giới hạn 5 lần mỗi giờ mỗi IP và 3 lần đổi cho một câu hỏi; địa chỉ mới nhận một thư loại 1.
- `SMTP_HOST` trống: không có ô email nào, không có chữ nào về email; mọi thứ khác chạy như thường.
- ADR 0033 và `SECURITY.md` ghi: đây là chỗ duy nhất hệ thống giữ một địa chỉ email, giữ tới khi câu hỏi đóng; máy chủ SMTP của đơn vị triển khai có giữ thư.

### 6.7 Giữ và xoá tin trao đổi

- Tin trao đổi có thể chứa thông tin người dân tự gõ. Hiện không có hạn xoá nào.
- Thêm: sau khi câu hỏi đóng `QUESTION_MESSAGES_TTL_DAYS` ngày (mặc định 30), các tin của câu hỏi đó bị xoá bởi việc dọn chạy mỗi giờ (cùng chỗ với việc dọn phiếu). Dòng câu hỏi, câu trả lời và mục tri thức giữ nguyên.
- `SECURITY.md` ghi rõ điều này và việc tin trao đổi không vào mục tri thức.

### 6.8 Trình diễn và tài liệu

- Kịch bản demo mới trong `docs/demo/`, hai màn hình cạnh nhau: người dân gửi câu hỏi kèm email; chuyên viên bấm "Cần làm rõ", dùng gợi ý từ quy tắc, gửi; màn người dân hiện khung chờ trong vài giây, bấm một nút; hàng việc của chuyên viên đổi nhãn; chuyên viên bấm "Đã rõ", AI soạn nháp có dùng dữ kiện; Lãnh đạo Sở thấy cuộc trao đổi và duyệt; người dân nhận thư và lập phiếu chuẩn bị đã có dữ kiện. Kịch bản phụ: đặt đồng hồ vài phút để thấy thư nhắc và dấu "Hết hạn chờ".
- `scripts/seed-demo.py` có một câu hỏi đang ở chặng Làm rõ.
- Sửa cùng đợt: `DESIGN.md`, `docs/architecture.md` (sơ đồ luồng 2, mục vòng trả lời), ADR 0033 (và trạng thái của ADR 0027), hai hướng dẫn trong `docs/guides/`, `SECURITY.md`, README (cấu hình, mô tả trang Theo dõi, giới hạn đã biết), `CHANGELOG.md`, design luồng mới (ghi chú sửa đổi ở mục 2, 6.4 và 7.2).

### 6.9 Kiểm thử

Theo bảng trong `CONTRIBUTING.md`:

- Test đơn vị: máy trạng thái (mọi chuyển tiếp ở 6.1, kể cả các chuyển tiếp bị từ chối); tin của người dân ở từng trạng thái; lựa chọn thành dữ kiện và các trường hợp bị từ chối; hạn trả lời lùi đúng thời gian chờ qua nhiều lượt; đối soát (nhắc một lần, hết hạn chờ, chạy lại không gửi lại); đóng chỉ khi hết hạn chờ; gợi ý từ quy tắc; bản nháp AI nhận dữ kiện và tin; năm mẫu thư; email bị xoá khi đóng và không có trong nhật ký; ẩn khi không có SMTP; dọn tin sau hạn.
- `./scripts/test-sql.sh` cho migration (trạng thái mới, cột mới, các hàm bảng điều hành vẫn đúng).
- `./scripts/smoke.sh`: quy trình mới đã được triển khai.
- `./scripts/e2e.sh` kịch bản 2 và `e2e/so-vong-tra-loi.spec.mjs`: thêm đường đi qua chặng Làm rõ. Đoạn từ gửi câu hỏi tới "Đã rõ" không cần mô hình AI khi dùng gợi ý từ quy tắc, nên chạy được trên stack không có AI.
- `e2e/theo-doi.spec.mjs`: khung giữ việc, trả lời bằng nút chọn, cuộc trao đổi, danh sách mã gần đây, Chữ lớn.
- Một lần chạy tay trên máy demo với đồng hồ vài phút và SMTP thật, ghi lại kết quả.

## 7. Để bên làm tự quyết

- Tên cột, hình dạng JSON của tin (lựa chọn, dữ kiện gắn kèm), tên tuyến và hình dạng kết quả, miễn giữ các luật ở mục 6.
- Tên phần tử, biến và sự kiện trong BPMN; cách BFF đọc dấu nhắc và dấu hết hạn chờ từ Flowable.
- Cách đưa câu hỏi đang mở sang định nghĩa quy trình mới.
- Cách biết "người dân vừa viết" cho hàng việc (cột trên câu hỏi hay tính từ tin cuối).
- Chu kỳ làm mới của hàng việc, và cách không đè lên bản nháp đang gõ.
- Lời văn chi tiết của năm thư và các câu trên trang, theo giọng của `DESIGN.md`.
- Bố cục chi tiết các màn, theo `DESIGN.md`; hình ở mục 6 chỉ cho thứ tự và nội dung.
- Lời nhắc và công cụ cho "AI gợi ý câu hỏi".

## 8. Cần người dùng cấp

- Không cần gì mới. SMTP trên prod đã có từ đợt phiếu chuẩn bị. Máy demo cần đặt hai đồng hồ ngắn khi trình diễn.

## 9. Quyết định của người thiết kế

Người dùng đã đồng ý trong buổi trao đổi ngày 16/11/2026: hướng A; chặng Làm rõ nằm trong Flowable có đồng hồ; trao đổi nhiều lượt; AI gợi ý câu hỏi kèm nút chọn; câu trả lời thành dữ kiện; email tuỳ chọn, xoá khi câu hỏi đóng; trang Theo dõi như hình ở 6.5; Lãnh đạo Sở thấy cuộc trao đổi; không dùng từ "ticket".

Người thiết kế tự đặt thêm khi viết, người dùng chưa xác nhận:

1. Hết hạn chờ thì câu hỏi quay về chuyên viên quyết định, không tự đóng. (Lúc trao đổi tôi nói "tự đóng sau 7 ngày"; để một người đóng thì đúng trách nhiệm hơn, và người dân trả lời muộn vẫn được nhận.)
2. Chuyên viên chỉ đóng được câu hỏi khi đã hết hạn chờ, phải ghi lý do, không qua Lãnh đạo Sở duyệt.
3. Câu hỏi đã đóng hoặc đã trả lời không mở lại; người dân gửi câu hỏi mới.
4. Chỉ câu trả lời bấm chọn của câu hỏi lấy từ quy tắc mới thành dữ kiện; gợi ý của AI và chữ tự gõ thì không.
5. Chuyên viên chọn được thủ tục liên quan cho câu hỏi trong màn làm rõ.
6. Hai đồng hồ tính theo ngày lịch, mặc định nhắc sau 2 ngày và hết hạn chờ sau 7 ngày.
7. Năm loại thư, trong đó có thư "đã nhận câu hỏi"; thư không kèm nội dung câu trả lời.
8. Tin trao đổi bị xoá 30 ngày sau khi câu hỏi đóng.
9. Danh sách mã gần đây lưu trên máy người dân (chỉ mã và ngày).
10. Trang Theo dõi hỏi lại máy chủ mỗi 5 giây khi tab đang mở.
11. Người dân viết thêm được ở `moi`, `lam-ro`, `cho-dan`, `dang-soan`; không viết được khi đang chờ duyệt.
12. Người hỏi của câu gộp không thấy cuộc trao đổi của câu chính và không viết thêm được; địa chỉ email của họ giữ tới khi câu chính xong.
13. Hạn trả lời của Sở lùi đủ thời gian chờ ở mọi lần rời `cho-dan`, kể cả hết hạn chờ; `lam-ro` có thể quá hạn.
14. Dấu "Hết hạn chờ" mất khi người dân trả lời muộn hoặc chuyên viên hỏi lại; chỉ đóng được khi dấu đang có.
15. Thư: một thư hỏi và một thư nhắc cho mỗi lần chờ, trần 10 thư một câu hỏi, thư cuối thử lại tối đa 24 giờ rồi xoá địa chỉ.
16. Đổi thủ tục thì bỏ các dữ kiện thủ tục mới không khai báo; câu trả lời bấm chọn ghi đè dữ kiện cũ cùng mã.
17. Nếu timer của Flowable không chạy được với image hiện có thì đồng hồ do BFF tính, hai bước mới vẫn nằm trong sơ đồ.
