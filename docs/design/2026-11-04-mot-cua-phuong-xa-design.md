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
# Thiết kế: Trợ lý thủ tục một cửa phường, xã sau sáp nhập (TP.HCM)

Thay thế toàn bộ ứng dụng Tầng 2 "Giấy xác nhận sinh viên" (spec 2026-10-26). Tầng 1 giữ nguyên.

## 1. Ý định và lý do

Quick-guide VNeGov của BTC (mục 2.1) yêu cầu đội thi lắp ráp công nghệ của ba kỳ OLP trước: **LLM + RAG (2023)** cho không gian [I], **Low-code (2024)** cho [P], **Dữ liệu mở liên kết (2025)** cho [D]. Tầng 2 cũ chỉ chạm được một phần (LLM, form sinh từ BPMN), không có LOD, không có RAG. Đội quyết bỏ bài toán cũ và chọn một bài toán mà cả ba công nghệ xuất hiện tự nhiên.

**Nỗi đau:** từ 1/7/2025 cả nước còn 34 tỉnh, 3.321 đơn vị cấp xã, bỏ cấp huyện (QĐ 19/2025/QĐ-TTg). Người dân không biết phường cũ của mình nay là phường nào, thủ tục nộp ở đâu, cần giấy tờ gì, căn cứ văn bản nào; cán bộ một cửa trả lời lặp lại. TP.HCM mới gộp TP.HCM, Bình Dương, Bà Rịa – Vũng Tàu: 168 đơn vị cấp xã mới, ~98 phường cũ bị chia cho nhiều phường mới.

**Chuỗi giá trị (điểm nguyên gốc):** đã có báo đưa tin trợ lý AI tra cứu địa danh mới, nên tra cứu địa danh thôi là không đủ. Điểm khác biệt là một chuỗi liên kết liền mạch: *địa danh cũ → phường mới → thủ tục → giấy tờ + căn cứ pháp lý → hồ sơ điền sẵn → cán bộ duyệt → kết quả có QR kiểm chứng*, và cán bộ tự thêm thủ tục mới mà không cần lập trình viên.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**
1. Người dân hỏi bằng tiếng Việt tự nhiên, được trả lời: phường mới, nơi nộp, giấy tờ cần mang, lệ phí, thời hạn, **kèm trích dẫn điều luật**; rồi tạo hồ sơ trực tuyến điền sẵn.
2. Cán bộ một cửa nhận hồ sơ, thấy gợi ý và cảnh báo của AI cùng căn cứ, tự quyết duyệt hoặc trả lại.
3. Quản trị nghiệp vụ tạo/sửa thủ tục bằng trình thiết kế kéo thả; thủ tục mới lập tức xuất hiện trong danh mục, biểu mẫu và câu trả lời của trợ lý.
4. Dữ liệu địa giới, thủ tục, văn bản được công bố dạng dữ liệu liên kết (JSON-LD, URI ổn định) cho hệ thống khác dùng lại.
5. Demo 15 phút thể hiện đủ ba chủ đề OLP 2023/2024/2025 thành một chuỗi; có số liệu đánh giá trợ lý ("thực chứng").

**Không làm**
- Phủ toàn quốc: chỉ TP.HCM (dữ liệu địa giới nạp cả nước được thì tốt, nhưng thủ tục và demo chỉ TP.HCM).
- Quá 4 thủ tục mẫu; thủ tục do công an xã giải quyết (thường trú, tạm trú).
- Tích hợp VNeID, Cổng DVC quốc gia, thanh toán lệ phí thật.
- Máy chủ SPARQL riêng (Fuseki…): chưa cần cho demo.

**Phản mục tiêu (thất bại dù chạy được)**
- Trợ lý nêu điều luật, giấy tờ, lệ phí không có trong nguồn đã nạp (bịa).
- AI tự duyệt hoặc tự từ chối hồ sơ.
- Đoán bừa phường mới khi phường cũ bị chia cho nhiều phường.
- Đưa nghiệp vụ phường/xã vào Tầng 1.
- Dùng thành phần không có giấy phép OSI.

## 3. Ràng buộc

- Hạn PoF 17:00 06/12/2026; release có tag `v1.0.0` trước hạn. Chung kết 10/12/2026.
- Giữ nguyên ràng buộc chung của repo: giấy phép OSI, header SPDX ở mọi tệp mới (dữ liệu JSON/CSV khai báo trong `REUSE.toml`), cài từ sạch `./scripts/init-env.sh && docker compose up -d`, `npm test` + `scripts/smoke.sh` + `scripts/e2e.sh` xanh.
- Tầng 1 (`docker-compose.yml`, `platform/`) không chứa logic phường/xã. Tầng 2 có BFF riêng (BGK cho phép).
- Tên định danh trong code/SQL bằng tiếng Anh; nội dung hiển thị tiếng Việt.
- Mọi dữ liệu bên ngoài ghi rõ nguồn và giấy phép.

## 4. Thiết kế (phần đã quyết)

### 4.1 Vai trò (Keycloak, realm hiện có)
- `citizen` (người dân): hỏi trợ lý không cần đăng nhập; đăng nhập để nộp và theo dõi hồ sơ. Tài khoản demo.
- `officer` (cán bộ một cửa, gắn với một phường mới): xử lý hồ sơ của phường mình.
- `designer` (quản trị nghiệp vụ): dùng trình thiết kế thủ tục.

### 4.2 Nguồn dữ liệu (đã kiểm tra 04/11/2026)
| Dữ liệu | Nguồn | Giấy phép |
|---|---|---|
| Ánh xạ xã cũ → mới (10.602 dòng; TP.HCM: 493 dòng → 168 đơn vị mới, cờ `isDividedWard`, `isDefaultNewWard`, tọa độ) | `tranngocminhhieu/vietnamadminunits`, `data/processed/convert_legacy_2025_with_location_and_default_ward.csv` | MIT |
| Văn bản luật (Luật Hộ tịch 2014, Luật Hôn nhân và gia đình…) | `undertheseanlp/UTS_VLC` (Hugging Face) | MIT |
| Nghị định, thông tư (NĐ 123/2015, NĐ 104/2022, NĐ 23/2015…) | `th1nhng0/vietnamese-legal-documents` (Hugging Face) hoặc nhập tay từ vbpl.vn | CC BY 4.0 (nội dung văn bản QPPL không thuộc đối tượng bảo hộ quyền tác giả) |
| 4 thủ tục (mã, giấy tờ, lệ phí, thời hạn, căn cứ) | Nhập tay từ trang thủ tục trên dichvucong.gov.vn, lưu kèm URL nguồn | Thông tin công khai |

Dữ liệu được tải và chuyển đổi bằng script trong repo (`app/data/`), không chép mã nguồn dự án khác. Không dùng `quangtam/vietnam-address-database` (không có giấy phép).

### 4.3 Bốn thủ tục mẫu (UBND cấp xã)
1. Đăng ký khai sinh (1.001193)
2. Chứng thực bản sao từ bản chính
3. Cấp giấy xác nhận tình trạng hôn nhân
4. Đăng ký kết hôn

Mã 2–4 lấy từ dichvucong.gov.vn khi nhập.

### 4.4 Dữ liệu liên kết [D] — OLP 2025
- Lưu trong PostgreSQL Tầng 1 (bảng Tầng 2 trong `app/sql/`); mỗi thực thể có JSON-LD.
- Từ vựng: schema.org (`AdministrativeArea`, `GovernmentService`, `Legislation`, `DigitalDocument`) + Dublin Core (`dcterms:isReplacedBy`, `dcterms:replaces`, `dcterms:source`).
- URI ổn định, mở bằng trình duyệt ra trang HTML, gửi `Accept: application/ld+json` ra JSON-LD: `/id/area/<mã>`, `/id/service/<mã>`, `/id/law/<số hiệu>#dieu-<n>`.
- Liên kết chính: xã cũ `isReplacedBy` xã mới (nhiều đích nếu bị chia); thủ tục `areaServed`, `provider` (UBND xã mới), `legislation` → từng Điều; giấy tờ yêu cầu.
- Tải về toàn bộ đồ thị TP.HCM thành một file `.jsonld` (dữ liệu mở, ghi nguồn).
- Trang "đồ thị" trực quan cho một địa danh: phường cũ → phường mới → thủ tục → Điều luật (dùng trong demo).

### 4.5 Trình thiết kế thủ tục [P] — OLP 2024
- Màn hình cho `designer`: tên, mã, lĩnh vực, lệ phí, thời hạn, danh sách giấy tờ, các trường của tờ khai (kéo thả, kiểu: chữ, ngày, số, chọn, tệp), căn cứ pháp lý (chọn Điều từ kho văn bản), luồng duyệt (tiếp nhận → cán bộ duyệt; tuỳ chọn thêm bước lãnh đạo ký).
- Lưu thủ tục thành bản ghi JSON-LD; luồng Flowable sinh từ một mẫu BPMN chung có tham số (không cần vẽ BPMN), triển khai qua API Flowable của Tầng 1. Cơ chế "một file BPMN là một dịch vụ" hiện có (`catalog.js`, `forms.js`) được tái dụng/điều chỉnh.
- Xuất bản thủ tục ⇒ ngay lập tức: xuất hiện trong danh mục, có biểu mẫu nộp, có URI JSON-LD, được đánh chỉ mục cho RAG.
- Rào chắn (poka-yoke): không xuất bản thủ tục thiếu căn cứ pháp lý hoặc thiếu giấy tờ; trường bắt buộc kiểm tra ở cả giao diện lẫn BFF.
- Thư viện kéo thả: tự viết trên Vue + SortableJS (MIT). Không dùng bpmn-js/form-js (giấy phép bpmn.io không thuộc OSI).

### 4.6 Trợ lý RAG [I] — OLP 2023
- Kho tri thức: các Điều luật (chia theo Điều/Khoản), mô tả thủ tục, ánh xạ địa giới. Embedding lưu bằng pgvector.
- Mô hình chạy cục bộ qua Ollama: LLM giữ như ADR 0006; embedding đa ngôn ngữ giấy phép mở (`bge-m3`, MIT) — người xây kiểm chứng chất lượng tiếng Việt, đổi được nếu kém.
- Bước địa danh chạy trước LLM, bằng tra cứu có cấu trúc (không để LLM đoán): nhận diện tên phường/xã/quận cũ trong câu hỏi → tra đồ thị. Nếu phường cũ bị chia: liệt kê các phường mới ứng viên (đánh dấu phường mặc định theo dữ liệu) và **hỏi lại người dân**, không chọn thay.
- Trả lời bắt buộc có trích dẫn: mỗi khẳng định về giấy tờ, lệ phí, thời hạn, điều kiện gắn với một nguồn trong tập đã truy xuất. BFF kiểm tra mọi trích dẫn có thật trong tập truy xuất; câu trả lời có trích dẫn không hợp lệ bị loại và thay bằng "Tôi chưa có căn cứ để trả lời, đã chuyển câu hỏi cho cán bộ".
- Trích dẫn hiển thị dạng liên kết tới URI JSON-LD của Điều luật/thủ tục.
- Từ câu trả lời, nút "Tạo hồ sơ" mở biểu mẫu thủ tục đã điền sẵn những gì trích được từ hội thoại; người dân sửa và nộp.
- Với cán bộ: AI tóm tắt hồ sơ, đối chiếu giấy tờ đã nộp với danh sách yêu cầu, chỉ được **nêu cảnh báo kèm căn cứ**, không duyệt/từ chối.

### 4.7 Kết quả và kiểm chứng
- Tái dụng sổ ghi băm chuỗi (`api.document_events`, trigger chặn sửa/xóa) và PDF có QR hiện có.
- Thủ tục "Cấp giấy xác nhận tình trạng hôn nhân" xuất PDF có QR; trang công khai `/v/<mã>` báo Hợp lệ/Hết hạn/Đã thu hồi, chỉ lộ họ tên viết tắt. Hạn dùng theo quy định hiện hành (người xây tra NĐ 123/2015 và văn bản sửa đổi).
- Ba thủ tục còn lại: kết quả là trạng thái hồ sơ (đã duyệt, hẹn trả kết quả tại UBND phường mới); không sinh giấy giả lập bản chính hộ tịch.

### 4.8 Giao diện
- Người dân: ô hỏi đáp là trang chủ; danh mục thủ tục; hồ sơ của tôi.
- Cán bộ: hàng đợi hồ sơ của phường, chi tiết hồ sơ với cột "AI lưu ý + căn cứ", nút duyệt/trả lại có lý do.
- Quản trị: trình thiết kế thủ tục; trang đồ thị dữ liệu liên kết.
- Responsive, dùng được trên điện thoại (khán giả quét QR vào dùng thử).

### 4.9 Đánh giá ("thực chứng")
- Bộ ~40 câu hỏi có đáp án chuẩn (địa danh thường, phường bị chia, Bình Dương/BR-VT cũ, câu ngoài phạm vi, câu cố dụ bịa). Đo: đúng phường mới, đúng giấy tờ, tỉ lệ trích dẫn hợp lệ, tỉ lệ từ chối đúng khi ngoài phạm vi. Kết quả công bố trong `docs/` và trình bày ở chung kết. Tái dụng khung `app/eval/` hiện có.

### 4.10 Gỡ phần cũ
- Gỡ toàn bộ nghiệp vụ sinh viên/CTSV: BPMN `xac-nhan-sinh-vien`, `002_students.sql`, sàng lọc mục đích, bộ eval cũ, tài khoản demo sinh viên, tài liệu và README liên quan. Lịch sử git giữ nguyên. Cập nhật CHANGELOG.
- README viết lại phần "Vấn đề giải quyết" cho bài toán mới, có nguồn trích dẫn; ADR mới cho JSON-LD, RAG/embedding, trình thiết kế thủ tục.

## 5. Quyết định sau vòng kiểm tra của người xây

### 5.1 Nguồn pháp lý là văn bản đang có hiệu lực
Kho RAG phản ánh pháp luật **hiện hành** cho 4 thủ tục, không chỉ các văn bản nêu ở 4.2. Sau 1/7/2025 thẩm quyền chuyển theo các nghị định về chính quyền hai cấp, NĐ 123/2015 đã được sửa đổi, lệ phí do Nghị quyết HĐND TP.HCM quy định. Người xây lập danh sách văn bản đang có hiệu lực cho từng thủ tục (đối chiếu trang thủ tục trên dichvucong.gov.vn), nhập tay nếu dataset không có, ghi ngày kiểm tra hiệu lực. Điều khoản đã bị thay thế không đưa vào kho, hoặc gắn `dcterms:isReplacedBy` và bị loại khỏi truy xuất.

### 5.2 Nơi nộp hồ sơ
Mỗi thủ tục có trường "thẩm quyền nơi nộp" trong trình thiết kế: `noi-cu-tru` (UBND xã mới nơi người nộp cư trú; với khai sinh là nơi cư trú của cha hoặc mẹ, với kết hôn là nơi cư trú của một bên) hoặc `bat-ky` (chứng thực bản sao: phường nào cũng được). Hồ sơ vào hàng đợi của phường tương ứng; với `bat-ky`, người dân chọn phường.

### 5.3 Bỏ bước "lãnh đạo ký"
Luồng duyệt chỉ có tiếp nhận → cán bộ duyệt/trả lại. Không thêm vai trò thứ tư.

### 5.4 Vai trò và tài khoản demo trong realm Keycloak
Được sửa `platform/keycloak/realm-vnegov.json` để thay vai trò/tài khoản sinh viên bằng `citizen`, `officer`, `designer` và tài khoản demo, như cách repo đang làm. Đây là cấu hình, không phải logic nghiệp vụ; ràng buộc "Tầng 1 không chứa logic phường/xã" vẫn giữ.

### 5.5 Máy demo: ASUS Ascent GX10 (GX10-GG0012BN) **[đội quyết]**
NVIDIA GB10 Grace Blackwell, CPU **ARM64 (aarch64)**, 128 GB bộ nhớ hợp nhất CPU/GPU. Hệ quả:
- Mọi image Docker (Tầng 1 lẫn Tầng 2) phải chạy được trên `linux/arm64`. Người xây kiểm tra từng image (đặc biệt `flowable/flowable-rest`, `apache/apisix`, `chrislusf/seaweedfs`, `postgrest/postgrest`); image nào không có bản arm64 thì build từ mã nguồn hoặc thay thế, ghi vào ADR. Lệnh cài từ sạch phải chạy được trên cả amd64 và arm64.
- Đủ bộ nhớ để chạy LLM lớn hơn ADR 0006 và embedding trên GPU; người xây chọn mô hình (giấy phép mở) theo chất lượng tiếng Việt trên bộ đánh giá 4.9, cập nhật ADR.
- Khán giả dùng thử cùng lúc (cỡ vài chục người): giới hạn tốc độ theo IP và hàng đợi gọi LLM ở BFF vẫn cần để không treo demo, nhưng không cần cache câu trả lời kịch bản.

### 5.6 Phường cũ bị chia: liệt kê ứng viên, người dân tự chọn **[đội quyết]**
Trợ lý liệt kê các phường mới nhận phần của phường cũ, đánh dấu phường mặc định theo dữ liệu (`isDefaultNewWard`), người dân chọn. Không làm bản đồ/định vị.

## 6. Để lại cho người xây
- Cấu trúc bảng, chia module BFF, thiết kế API nội bộ.
- Chiến lược chia đoạn văn bản và số đoạn truy xuất; prompt.
- Bố cục và giao diện chi tiết.
- Cách sinh BPMN từ mẫu và cách đặt mã thủ tục do người dùng tạo.
- Thứ tự thực hiện, miễn có bản chạy được end-to-end sớm và release trước 06/12.
