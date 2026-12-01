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
# Gửi ảnh giấy tờ thẳng vào Hỏi đáp

Ngày: 16/11/2026. Trạng thái: chờ duyệt. Làm trên nhánh mới từ `main`.

## 1. Vì sao

Theo design luồng mới (`2026-11-13-luong-moi-design.md`, mục 6.2), đọc giấy tờ là một trang riêng `/doc-giay`: chụp một giấy, máy khoanh các trường, người dân xác nhận, giấy được tính vào phiếu chuẩn bị. Làm vậy đúng nhưng chưa có giá trị riêng: người dân phải biết trước mình cần thủ tục nào, và máy chỉ chép lại những gì đã có trên giấy.

Mục tiêu mới: người dân gửi ảnh thẳng vào khung Hỏi đáp như ChatGPT hay Claude, kèm lời nhắn nếu muốn. Trợ lý hiểu giấy đó là gì, người dân muốn làm gì với nó, rồi làm được những việc mà một cán bộ một cửa giỏi sẽ làm. Đây là phần trình diễn chính trước ban giám khảo (7–9/12/2026), nên phải tạo được ấn tượng mà vẫn đúng tinh thần cũ: **AI hiểu, máy chủ kiểm chứng**.

## 2. Mục tiêu

1. Khung Hỏi đáp nhận ảnh (JPEG, PNG, WebP) và PDF, nhiều tệp trong một lượt, kèm lời nhắn hoặc không. Có nút chụp ảnh trên điện thoại.
2. Mỗi ảnh được đọc: có phải giấy tờ không, loại giấy gì, các trường và giá trị. Trường nào khớp được một dòng OCR thì có khung đỏ trên ảnh và nhãn "đã kiểm". Trường chỉ mô hình đọc được (chữ viết tay, ảnh mờ) thì có nhãn "AI đọc, hãy kiểm tra lại".
3. Ảnh không phải giấy tờ (ảnh người, phong cảnh, màn hình trống...) thì trợ lý trả lời rõ là không phải giấy tờ, không đọc thông tin gì. Ảnh là giấy tờ nhưng không đọc được thì trợ lý nói vậy và gợi ý chụp lại (đủ sáng, thẳng, không loá).
4. Bốn kịch bản trình diễn, chạy trong cùng một khung chat:
   - **Kiểm tra tờ khai đã điền:** chụp tờ khai (kể cả viết tay), trợ lý so với các trường của tờ khai thủ tục đó, chỉ ra ô bắt buộc còn trống và ô có giá trị sai dạng (ngày không hợp lệ, số căn cước không đủ 12 chữ số) bằng khung trên ảnh hoặc nhãn trên trường.
   - **Đối chiếu nhiều giấy:** gửi hai giấy trở lên trong một phiên (ví dụ căn cước và giấy khai sinh), trợ lý chỉ ra chỗ họ tên, ngày sinh lệch nhau giữa các giấy.
   - **Giấy ghi địa danh cũ:** giấy ghi phường hoặc xã đã sáp nhập (ví dụ "Phường Bến Nghé, Quận 1"), trợ lý gắn nhãn địa danh "nay thuộc Phường Sài Gòn", giống nhãn địa danh đang có trong câu trả lời.
   - **Dùng lại để làm giấy mới:** sau khi đọc, trợ lý đề nghị thủ tục hợp với giấy đó và lời nhắn, rồi mở phiếu chuẩn bị đã tích sẵn giấy này và tờ khai đã điền sẵn (dùng lại `toKhai.js` và `/phieu`).
5. Sau mỗi lượt đọc, trợ lý đưa ra 2–4 **gợi ý câu hỏi** dạng nút, hợp với loại giấy, lời nhắn và kết quả kiểm (ví dụ "Căn cước này dùng làm được thủ tục gì?", "Sửa lại ngày sinh trên tờ khai thế nào?", "Phường mới của tôi nộp ở đâu?"). Bấm nút là gửi câu đó như một lượt hỏi thường.
6. Lời nhắn đi kèm ảnh quyết định trợ lý làm gì trước. Không có lời nhắn thì trợ lý tóm tắt giấy và hỏi lại người dân muốn làm gì, bằng các nút gợi ý.

## 3. Không làm

- Không lưu ảnh hay giá trị đọc được ở máy chủ, dưới bất kỳ hình thức nào (giữ nguyên quy tắc riêng tư của luồng mới, mục 6.2).
- Không nhận dạng khuôn mặt, không kiểm giấy thật hay giả, không đối chiếu với cơ sở dữ liệu dân cư.
- Không để mô hình tự vẽ toạ độ khung: khung đỏ chỉ lấy từ toạ độ dòng của Tesseract.
- Không thêm loại giấy mới ngoài `app/data/doc-types.json`, trừ tờ khai của thủ tục đã có tệp trong `app/data/forms/`.
- Không ghi tên mô hình trên website.

**Điều sẽ làm hỏng tính năng dù nó vẫn chạy:** một giá trị mô hình bịa (số căn cước, ngày sinh) hiện ra như thể đã kiểm; một khung đỏ chỉ sai chỗ; một lời "đã điền đúng" cho tờ khai có ô bắt buộc trống.

## 4. Ràng buộc

- Mọi phép kiểm cần đúng tuyệt đối do máy chủ làm từ dữ liệu, không giao cho mô hình: lệch giá trị giữa các giấy, đổi địa danh cũ sang mới (dữ liệu phường hiện có), ô bắt buộc của tờ khai (`app/data/forms/`), dạng ngày và dạng số giấy tờ. Mô hình chỉ đọc, phân loại, hiểu ý định và viết lời.
- Không thêm thư viện. Ảnh gửi bằng JSON base64 hoặc từng tệp một như `/public/papers/read` hiện nay, không cần `@fastify/multipart`. Nếu bên làm thấy bắt buộc phải thêm thư viện thì dừng lại và hỏi.
- Mọi cấu hình mới đọc từ biến môi trường, có mặc định, thêm vào `.env.example` và `scripts/init-env.sh`.
- Bản cài sạch (`./scripts/init-env.sh && docker compose up -d`) chạy được tính năng mà không cần khoá Anthropic, chỉ dùng Tesseract và Ollama, với giấy in. Chữ viết tay và nhận ra ảnh không phải giấy tờ chỉ đạt chất lượng trình diễn trên đường `anthropic` (6.1, 6.7). README ghi rõ giới hạn này.
- Tuân theo `DESIGN.md` cho mọi phần giao diện.

## 5. Các cách đã cân nhắc

- **A. Mô hình đọc trọn ảnh.** Gửi ảnh và danh mục loại giấy cho Claude Haiku 5.5, nhận về toàn bộ kết quả. Đơn giản, đọc được chữ viết tay, nhưng mất khung chính xác, và máy chủ không kiểm được giá trị: mô hình có thể bịa số. Bỏ.
- **B. Kết hợp (đã chọn).** Tesseract vẫn lấy dòng chữ kèm toạ độ như hiện nay. Claude Haiku 5.5 nhận ảnh cùng các dòng đã đánh số, quyết định có phải giấy tờ không, loại giấy, giá trị từng trường kèm số hiệu dòng nếu có, và ý định của người dân. Máy chủ giữ cách kiểm của `paperReader.js`: giá trị khớp dòng thì có khung và nhãn "đã kiểm", không khớp dòng nào thì vẫn hiện nhưng mang nhãn "AI đọc". Người dùng chọn cách này.
- **C. Mô hình tự trả toạ độ khung.** Bỏ: toạ độ lệch, khung sẽ chỉ sai chỗ ngay trước giám khảo.

## 6. Thiết kế

### 6.1 Nhà cung cấp đọc ảnh

- Biến mới `PAPER_PROVIDER`: `local` (mặc định) hoặc `anthropic`. Khi là `anthropic` và có `ANTHROPIC_API_KEY`, bước hiểu giấy gọi Claude (`ANTHROPIC_MODEL`, mặc định `claude-haiku-5-5`) với ảnh đính kèm. Khi là `local`, hoặc thiếu khoá, hoặc hết `ANTHROPIC_DAILY_CALLS`, hoặc Claude lỗi hay quá thời hạn, thì dùng đường hiện có: Tesseract + `localChat()` chỉ trên chữ (`paperReader.js`). Người dân không bao giờ thấy lỗi của Anthropic.
- Bản demo đặt `PAPER_PROVIDER=anthropic` trong `.env` của máy demo. Repo ghi công khai việc này trong README, ADR và `COPYRIGHT.md` không đổi (SDK đã có).
- Đường `local` không đọc được chữ viết tay và không nhận ra ảnh không phải giấy tờ tốt bằng. Quy tắc cho đường này: không có dòng OCR nào thì trả lời "không đọc được chữ trên ảnh"; mô hình chữ không chọn được loại giấy thì trả lời "chưa nhận ra đây là giấy tờ nào".
- **ADR 0031** ghi quyết định này và sửa phạm vi của ADR 0030 (trước đây: đọc giấy tờ luôn chạy nội bộ). ADR nói rõ: khi bật `anthropic`, ảnh giấy tờ, kể cả số giấy tờ, được gửi tới Anthropic ở nước ngoài; `redact()` không áp được lên ảnh; đơn vị bật tự chịu trách nhiệm. Trên website chỉ có một dòng chung, không nêu tên mô hình: "Ảnh được gửi tới dịch vụ AI để đọc và không được lưu lại". Dòng này chỉ hiện khi `PAPER_PROVIDER=anthropic` (máy chủ báo qua một cờ, không qua tên mô hình); ở đường `local` giữ câu hiện nay "không lưu vào hệ thống".

### 6.2 Kết quả đọc một ảnh

Mỗi ảnh cho ra một bản đọc, máy chủ trả về trình duyệt và không giữ lại:

- `kind`: `paper` (đọc được), `not-paper` (không phải giấy tờ), `unreadable` (là giấy tờ nhưng không đọc được).
- Với `paper`: `docType` và `name` (một mã trong `doc-types.json`, hoặc mã tờ khai của một thủ tục có trong `app/data/forms/`), `fields` mỗi trường có `id`, `label`, `value`, `checked` (đúng khi khớp một dòng OCR), `page` và `box` khi `checked`, và `pages` (kích thước, ảnh xem trước của PDF) như hiện nay.
- `summary`: một câu ngắn mô hình viết về giấy, không chứa số giấy tờ.

Mô hình không được tạo `docType` ngoài danh mục. Một giá trị dài quá giới hạn hoặc sai dạng của trường (ví dụ ngày) vẫn được trả về để kiểm ở 6.3, không bị bỏ âm thầm.

### 6.3 Phép kiểm của máy chủ

Chạy trên các bản đọc của phiên mà trình duyệt gửi lên (lấy từ `sessionStorage`), không cần mô hình:

- **Dạng trường:** ngày hợp lệ, số căn cước 12 chữ số, ô bắt buộc của tờ khai có giá trị. Quy tắc dạng gắn với `id` trường trong danh mục.
- **Lệch giữa các giấy:** so các trường chỉ người được cấp giấy (`holderName`, `holderBirthDate`; trên giấy kết hôn là `husbandName` hoặc `wifeName`). Hai giấy được coi là của cùng một người khi họ tên sau `norm()` giống hệt, hoặc chỉ khác nhau ở dấu hay tối đa hai ký tự. Khi đó:
  - họ tên giống hệt nhưng ngày sinh khác thì báo "ngày sinh ghi khác nhau";
  - họ tên gần giống thì báo "họ tên ghi khác nhau", kèm ngày sinh nếu cũng lệch.
  Họ tên khác hẳn (ví dụ căn cước của cha và giấy khai sinh của con) thì coi là hai người, không báo gì. Mỗi cảnh báo nêu hai giấy và hai giá trị. Phép kiểm chạy ngay trên bản đọc, kể cả trường "AI đọc"; cảnh báo trên trường "AI đọc" ghi thêm "cần kiểm lại ảnh".
- **Địa danh cũ:** trường địa chỉ hoặc nơi cấp nhắc tên phường hoặc xã cũ thì dùng bộ tra địa danh mà Hỏi đáp đang dùng để gắn nhãn "nay thuộc ...".
- **Gợi ý thủ tục:** từ loại giấy và lời nhắn, các thủ tục có `documentsRequired` chứa loại giấy đó là ứng viên; mô hình chọn trong danh sách ứng viên, không tự đặt mã.

**Tờ khai được kiểm** là tờ khai do chính hệ thống in ra (`toKhai.js`, bố cục trong `app/data/forms/`), người dân điền tay rồi chụp lại. Ô bắt buộc lấy từ `x:fields` của thủ tục trong `app/data/services/`. Phạm vi trình diễn là thủ tục `1.004873`, thủ tục duy nhất đã có bố cục tờ khai; không thêm bố cục cho thủ tục khác trong đợt này.

Kết quả các phép kiểm hiện thành khối trong câu trả lời (dùng hệ khối của `blocks.js`): danh sách trường kèm nhãn "đã kiểm" hoặc "AI đọc", khối cảnh báo cho mỗi lỗi hoặc lệch, nhãn địa danh, hàng nút (Làm thủ tục này, Mở phiếu chuẩn bị, Chụp lại).

### 6.4 Luồng trong khung chat

1. Người dân bấm nút đính kèm (hoặc chụp) trong ô nhập của `/hoi-dap`, chọn một hay nhiều tệp, có thể gõ thêm lời nhắn, rồi gửi. Ô nhập hiện ảnh thu nhỏ của tệp đã chọn, mỗi ảnh có nút bỏ.
2. Bong bóng của người dân hiện ảnh thu nhỏ và lời nhắn. Bong bóng trợ lý hiện trạng thái đang đọc cho từng ảnh.
3. Mỗi ảnh được đọc (6.2). Ảnh `paper` hiện thành thẻ có ảnh và khung đỏ (dùng lại `PaperViewer`, `FieldList`); mỗi trường sửa được như hiện nay.
4. Máy chủ chạy phép kiểm (6.3) trên mọi bản đọc của phiên cùng lời nhắn, rồi trợ lý trả lời: làm theo lời nhắn nếu có, không thì tóm tắt và hỏi lại. Cuối câu trả lời là các nút gợi ý câu hỏi (mục 2.5).
5. Mỗi thẻ giấy có nút "Xác nhận, thêm vào phiếu", như màn đọc hiện nay. Chỉ bản đọc đã xác nhận mới được lưu vào khoá giấy tờ của `paperSession.js`, được tích vào phiếu chuẩn bị và được dùng để điền sẵn tờ khai. Bản chưa xác nhận vẫn được dùng cho phép kiểm của lượt đó và đi kèm mọi câu hỏi sau trên trang (bước 6). Trên thẻ, trường "AI đọc" được tô nổi, để người dân nhìn kỹ trước khi xác nhận.

**Câu trả lời của lượt có ảnh không đi qua đường trả lời có căn cứ** (`ask()`, `grounded()`, `NO_BASIS`), vì tóm tắt giấy hay lỗi tờ khai không có điều luật nào để trích. Lượt này có đường riêng:
- Khối dữ liệu (trường, cảnh báo, nhãn địa danh, ứng viên thủ tục) do máy chủ dựng từ kết quả 6.3.
- Mô hình chỉ viết lời dẫn ngắn và các câu gợi ý. Lời nhắc cấm nêu lệ phí, thời hạn hay điều luật.
- Một máy kiểm bỏ lời dẫn nếu nó chứa số tiền hoặc số điều luật, rồi thay bằng câu mặc định dựng từ khối.
- Khi người dân bấm một câu gợi ý hoặc hỏi tiếp, câu đó đi qua `/public/ask` bình thường, mang theo các giấy đã đọc (bước 6). Mọi quy tắc căn cứ và bộ `eval-assistant.sh` vẫn áp dụng cho các lượt đó.
- Lời nhắn có câu hỏi (dấu hỏi, từ hỏi như "gì", "nào", hoặc "không", "ko", "k", "hông" ở cuối câu, có dấu hay không dấu): lời dẫn chỉ tóm tắt các giấy, không trả lời; khi lượt xong, trang hỏi chính lời nhắn đó qua `/public/ask` kèm các giấy và cờ `withPhotos` (lời nhắn nói về chính các ảnh đó), không thêm bong bóng thứ hai, nên một thẻ trả lời nối ngay sau thẻ kết quả. Ở Chữ lớn, màn hình giữ các thẻ giấy để xác nhận, và nút "Hỏi tiếp" hỏi lời nhắn đó một lần; câu trả lời là màn kế tiếp.
- Hai câu hỏi về chính tờ giấy do máy chủ tự trả lời, không qua mô hình, vì kho tri thức chỉ có các thủ tục, không có gì về từng loại giấy: **giấy còn hạn không** (so ngày in ở dòng "Có giá trị đến" hay nhãn tương tự, như "Hạn sử dụng", "Thời hạn", "Hiệu lực đến", với hôm nay theo giờ Việt Nam; chỉ giấy không bao giờ hết hạn (văn bằng, giấy khai sinh, giấy chứng nhận kết hôn, giấy chứng nhận quyền sử dụng đất) mới được nói là không in thời hạn; giấy khác không có dòng hạn, như giấy xác nhận tình trạng hôn nhân, đi đường có căn cứ; luôn kết bằng câu: việc giấy có được chấp nhận do cơ quan tiếp nhận hồ sơ quyết định) và **giấy dùng làm thủ tục gì** (các thủ tục đang xuất bản có yêu cầu loại giấy đó; không có thì nói chưa thủ tục nào yêu cầu và hỏi nơi đang cần giấy). Chỉ câu hỏi chỉ vào một giấy trên trang mới đi đường này: "giấy này", "giấy tờ của tôi", "nó", tên một loại giấy có trên trang (khi đó chỉ trả lời cho giấy đó), hoặc lời nhắn gửi kèm ảnh. Câu hỏi về một loại giấy không có trên trang, về chuyện khác ("Luật này có hiệu lực…") hay về cách làm lại, gia hạn giấy vẫn tìm căn cứ như thường; khi đó tên các giấy được chỉ tới (không kèm giá trị) được thêm vào câu tìm. Giấy in hạn đã qua có thêm cảnh báo "<Giấy> chỉ có giá trị đến dd/mm/yyyy, nay đã hết hạn." trong thẻ kết quả.
6. Các lượt hỏi sau trên trang mang theo **mọi giấy đã đọc trên trang**, theo giá trị đã sửa trên thẻ, đã xác nhận hay chưa, cùng các giấy đã xác nhận mà ảnh không còn trên trang (loại giấy và các trường, không gửi lại ảnh, tối đa 10 giấy và thân câu hỏi không quá 30 KB kể cả lịch sử, bỏ giấy cũ nhất trước), để người dân hỏi tiếp "vậy tôi cần thêm giấy gì?" hay "giấy này để làm gì?" mà không phải xác nhận trước. Xác nhận chỉ quyết định giấy nào vào phiếu chuẩn bị và tờ khai điền sẵn.
7. Tải lại trang giữ lượt có ảnh: lời nhắn, tên từng tệp (ảnh thì không còn), các thẻ giấy với giá trị đọc được và giá trị đã sửa (trường đã sửa vẫn là "Đã sửa") cùng trạng thái xác nhận, thẻ kết quả, câu trả lời sau đó và câu hỏi chưa kịp hỏi. Thẻ đang đọc hoặc đã lỗi trở thành thẻ lỗi không có "Thử lại", vì tệp đã mất.

### 6.5 Trang `/doc-giay`

Không còn là lối vào. Các nút "Tải giấy tờ" và "Chụp" ở phiếu chuẩn bị và trong câu trả lời mở `/hoi-dap` với ô đính kèm đã bật (và mở máy ảnh khi là "Chụp"), mang theo thủ tục đang xét. Địa chỉ `/doc-giay` cũ chuyển hướng sang đó để liên kết cũ không chết.

### 6.6 Riêng tư và nhật ký

- Ảnh và chữ đọc được chỉ nằm trong bộ nhớ của lần gọi ở máy chủ, không ghi đĩa, không vào SeaweedFS, không vào nhật ký, không vào chỉ mục RAG. Ở trình duyệt, cuộc trò chuyện lưu trong `sessionStorage` của thẻ (tab) giữ các giá trị đọc từ ảnh, theo giá trị đã sửa, tới khi đóng thẻ; không bao giờ vào `localStorage` hay máy chủ. Ảnh, địa chỉ ảnh, khung và ảnh xem trước không được lưu. Lượt hỏi sau mang loại giấy và các trường của các giấy trên trang; trường số giấy tờ đi qua `redact()` như mọi câu hỏi gửi tới Claude.
- Câu trả lời "còn hạn không" chỉ nhắc lại ngày in trên giấy, không nhắc giá trị nào khác. Dòng nhật ký "paper reply" ghi lời dẫn là của mô hình hay câu mặc định và lý do bỏ (`empty`, `warned`, `long`, `law-or-fee`), không ghi chữ của lời dẫn.
- Nhật ký và `usage_events` chỉ ghi: có đọc ảnh, loại giấy, số trường, số trường đã kiểm, nhà cung cấp nào đã đọc (`anthropic` hoặc `local`), thời gian xử lý.
- Lỗi phía Anthropic chỉ log lớp lỗi và mã trạng thái, như ADR 0030.

### 6.7 Đánh giá và dữ liệu trình diễn

- Mở rộng bộ giấy mẫu trong `app/data/sample-papers/` (giấy do repo tự sinh, chữ "MẪU", tên và số giả) để có đủ bốn kịch bản: một tờ khai điền thiếu và sai dạng, một cặp căn cước và giấy khai sinh lệch ngày sinh, một giấy ghi địa danh cũ, và ít nhất một ảnh không phải giấy tờ (do repo tự vẽ, không dùng ảnh của ai).
- **Tờ khai viết tay:** không thêm phông chữ viết tay (là phụ thuộc mới). Đội in tờ khai từ hệ thống, điền tay bằng tên và số giả, chụp lại, rồi thêm ảnh vào `app/data/sample-papers/`. Ảnh này do đội tự làm, dùng giấy phép của repo. Bên làm để sẵn chỗ trong bộ mẫu và nhắc đội làm bước này.
- **Phạm vi e2e trên đường `local`:** đọc căn cước in (trường đã kiểm, khung), lệch ngày sinh giữa hai giấy in, nhãn địa danh cũ, ảnh không có chữ bị trả "không đọc được", xác nhận giấy rồi mở phiếu đã tích và tờ khai điền sẵn. Chữ viết tay, nhận ra ảnh không phải giấy tờ, hiểu ý định và câu gợi ý chỉ kiểm trên đường `anthropic`.
- Bộ đánh giá đọc giấy chạy trên cả hai nhà cung cấp và ghi số trường đúng, số trường "đã kiểm", độ trễ. Kết quả ghi vào ADR 0031.
- Test e2e chạy trên đường `local` (CI không có khoá Anthropic). Đường `anthropic` được kiểm bằng test đơn vị với client giả, cùng một lần chạy tay trên máy demo, ghi lại kết quả.

## 7. Để bên làm tự quyết

- Tên và hình dạng endpoint (mở rộng `/public/papers/read` và `/public/ask`, hay thêm một endpoint mới cho lượt có ảnh), miễn là không thêm thư viện và giữ giới hạn tần suất, giới hạn kích thước hiện có.
- Số tệp tối đa một lượt (biến môi trường, mặc định gợi ý 4) và thời hạn chờ Claude cho một ảnh.
- Cách tách lời nhắc của mô hình thành một lần gọi (đọc và hiểu ý định cùng lúc) hay hai lần.
- Bố cục cụ thể của thẻ ảnh và các khối mới, theo `DESIGN.md`.
- Các quy tắc dạng trường cụ thể ngoài ngày và số căn cước.
