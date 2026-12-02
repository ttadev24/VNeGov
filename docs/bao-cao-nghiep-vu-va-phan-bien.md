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
# VNeGov: hệ thống làm gì, ai dùng, nối với nhau ra sao, và có đáng làm không

Báo cáo viết ngày 13/11/2026 để chủ dự án đọc lại toàn bộ hệ thống. Các mục 1 đến 9 và 11 lấy từ việc **đọc mã nguồn và tài liệu** trong kho (nhánh `main`, commit `ddf71e2`); **không chạy stack, không bấm thử trên trình duyệt**. Chỗ nào là suy luận từ mã mà chưa kiểm bằng chạy thật thì ghi "theo đọc mã, chưa kiểm". Mục 10.1 dựa trên kết quả tìm kiếm web. Chỗ nào là ý kiến của người viết thì ghi "nhận định". Đường dẫn tệp tính từ gốc kho.

Mục lục:

1. Tóm tắt một trang
2. Hệ thống gồm những gì (kèm từ điển thuật ngữ)
3. Các vai trò
4. Quy trình của người dân
5. Quy trình ở phường: Một cửa, Công chức, Lãnh đạo
6. Quản trị nghiệp vụ: Sở, Bộ, Nguồn quốc gia, tài khoản AI
7. Một hồ sơ đi từ đầu đến cuối (làm thử bằng tài khoản thử)
8. Từng bộ phận gắn vào giúp gì
9. Chức năng và dữ liệu có nối với nhau không
10. Phản biện: dự án này để làm gì khi đã có Cổng Dịch vụ công và VNeID
11. Chỗ tài liệu lệch mã (gợi ý sửa, chưa sửa)
12. Nguồn bên ngoài đã dùng

---

## 1. Tóm tắt một trang

**VNeGov là gì.** Một hệ thống "một cửa" cho UBND phường, xã ở TP.HCM sau sáp nhập (và một bản Đồng Nai để thử liên thông). Người dân hỏi thủ tục bằng tiếng Việt, được trả lời kèm điều luật làm căn cứ, rồi nộp hồ sơ trực tuyến. Hồ sơ đi qua ba vai ở phường (Một cửa, Công chức, Lãnh đạo), Lãnh đạo ký duyệt, hệ thống cấp giấy PDF có mã QR để bên thứ ba kiểm chứng. Cán bộ cấp Sở tự soạn thủ tục mới mà không cần lập trình; thủ tục được đóng thành "gói" ký số để chia sẻ giữa các tỉnh.

**Vì sao nó tồn tại.** Đây là bài dự thi OLP Phần mềm Nguồn mở 2026. Đề bài là "Hệ điều hành chuyển đổi số bằng công nghệ lõi nguồn mở", và dự án cố ý gom ba chủ đề của ba kỳ OLP trước vào một chuỗi: LLM + RAG (2023), low-code (2024), dữ liệu mở liên kết (2025). Nhiều bộ phận có mặt vì lý do chấm điểm đó hơn là vì nhu cầu nghiệp vụ.

**Nỗi đau nó nhắm tới là có thật.** Từ 01/7/2025 không còn cấp huyện; TP.HCM gộp với Bình Dương và Bà Rịa - Vũng Tàu. Theo dữ liệu trong kho, 441 phường, xã cũ thành 168 đơn vị mới, 47 phường cũ bị chia cho hai đơn vị trở lên. Người dân không biết phường cũ của mình nay là phường nào, nộp ở đâu, cần giấy gì. Phần "tra phường cũ ra phường mới, rồi ra thủ tục và căn cứ" là phần có giá trị rõ nhất.

**Các chức năng có nối với nhau không.** Có. Chuỗi chính "hỏi → tạo hồ sơ → xử lý ba vai → ký → cấp giấy → quét QR kiểm chứng" liền mạch. Trợ lý, danh mục, công cụ cho AI ngoài (MCP) và trích dẫn cùng đọc một nguồn dữ liệu thủ tục và điều luật. Nhưng gần như mọi liên kết do **mã ứng dụng** giữ, chỉ có 5 khoá ngoại thật trong cơ sở dữ liệu. Có vài "đảo" không nối đi đâu: câu hỏi chuyển cán bộ (không có đường trả lời về cho dân), quy trình nội bộ QĐ 3424 (chỉ để hiển thị), sổ bằng chứng (chỉ để hiển thị), hàm kiểm chuỗi băm của sổ ghi (không có nút nào gọi).

**Phản biện ngắn gọn.** VNeGov **không thay được** Cổng Dịch vụ công quốc gia hay VNeID, và không nên tự giới thiệu như vậy. Nó thiếu đúng những thứ làm nên dịch vụ công thật: định danh công dân thật (không có VNeID, không cho đăng ký tài khoản), dữ liệu dân cư (nên không kiểm được "nộp tại nơi cư trú"), thanh toán lệ phí, liên thông với hệ thống giải quyết thủ tục hành chính của tỉnh, chữ ký số có giá trị pháp lý (gốc tin cậy là mô phỏng). Chỉ có 4 thủ tục mẫu và chưa có người có chuyên môn pháp lý rà dữ liệu. Giá trị thực tế của nó là một **nguyên mẫu ý tưởng chạy được bằng nguồn mở**: trợ lý trả lời có căn cứ và biết từ chối, ánh xạ địa giới mới, gói thủ tục ký số, luật theo ngày hiệu lực. Những ý đó có thể đề xuất ghép vào hệ thống thật, chứ bản thân hệ thống không đi vào vận hành được.

---

## 2. Hệ thống gồm những gì

### 2.1 Từ điển thuật ngữ (đọc trước)

| Thuật ngữ | Nghĩa bằng lời thường |
|---|---|
| **LLM** | Mô hình ngôn ngữ lớn, loại AI viết ra câu trả lời. Ở đây là `qwen3:4b-instruct`, chạy tại chỗ bằng Ollama, không gửi dữ liệu ra ngoài. "4b" là 4 tỉ tham số, một mô hình nhỏ. |
| **Embedding** | Biến một đoạn chữ thành một dãy số sao cho hai đoạn cùng nghĩa có dãy số gần nhau. Ở đây dùng mô hình `bge-m3`. |
| **RAG** | "Truy xuất rồi mới sinh": trước khi bảo LLM trả lời, hệ thống tìm vài đoạn văn bản liên quan (điều luật, mô tả thủ tục) và chỉ cho LLM dùng những đoạn đó. Mục đích là để AI không bịa. |
| **pgvector** | Phần mở rộng của PostgreSQL để lưu embedding và tìm đoạn gần nghĩa nhất. |
| **JSON-LD** | Cách viết dữ liệu dạng JSON nhưng mỗi trường có nghĩa chuẩn quốc tế (từ vựng schema.org, Dublin Core), và mỗi đối tượng có một địa chỉ web cố định (URI). Máy khác đọc được mà không cần hỏi "trường này nghĩa là gì". |
| **URI ổn định** | Địa chỉ cố định cho một thứ, ví dụ `/id/law/<số hiệu>/dieu-23` là Điều 23 của một văn bản. Trình duyệt mở ra trang HTML, máy xin `application/ld+json` thì nhận JSON-LD. |
| **BPMN / Flowable** | BPMN là ngôn ngữ vẽ quy trình (bước, người làm, nhánh rẽ). Flowable là phần mềm chạy quy trình đó: giữ hồ sơ đang ở bước nào, giao việc cho ai. |
| **Keycloak** | Phần mềm đăng nhập, cấp "vé" (token) ghi người này là ai, vai gì, thuộc phường nào. |
| **APISIX** | Cổng API: đứng trước cơ sở dữ liệu và Flowable, kiểm vé trước khi cho đi qua. |
| **PostgREST** | Biến bảng PostgreSQL thành API web. Đi kèm **RLS** (row-level security): cơ sở dữ liệu tự lọc, người dân chỉ thấy dòng của mình. |
| **BFF** | "Backend for frontend": máy chủ Fastify (Node.js) ở cổng 8000, là nơi chứa gần như toàn bộ nghiệp vụ. Web gọi BFF, BFF gọi các dịch vụ nền. |
| **SeaweedFS** | Kho tệp kiểu S3, giữ tệp đính kèm và PDF đã cấp. |
| **OpenBao** | Két giữ khoá ký số và bí mật (bản nguồn mở tách từ HashiCorp Vault). |
| **PAdES** | Chuẩn chữ ký số nhúng trong tệp PDF. |
| **Sổ chỉ thêm, chuỗi băm** | Bảng chỉ được thêm dòng, không sửa, không xoá; mỗi dòng chứa mã băm SHA-256 của dòng trước, nên sửa lén một dòng thì chuỗi gãy. |
| **MCP** | Giao thức để một trợ lý AI bên ngoài (Claude, ChatGPT) gọi công cụ của hệ thống. |
| **Gói thủ tục** | Một thủ tục đóng thành tệp `.tar.gz` có chữ ký, cài sang tỉnh khác như cài phần mềm. |
| **Instance** | Một bản cài đặt của cả hệ thống, ví dụ instance TP.HCM, instance Đồng Nai. |

### 2.2 Ba lớp

```mermaid
flowchart TB
  subgraph U["Người dùng"]
    ND["Người dân, Khách, người ẩn danh"]
    CB["Cán bộ phường: Một cửa, Công chức, Lãnh đạo"]
    QT["Quản trị: Sở (designer), Bộ (designer-bo)"]
    TP["Bên nhận giấy: quét QR"]
    AI["AI ngoài qua MCP"]
  end
  subgraph T2["Tầng 2: ứng dụng (app/)"]
    WEB["Web Next.js"]
    BFF["BFF Fastify: toàn bộ nghiệp vụ"]
    LLM["Ollama: qwen3 4B, bge-m3"]
    VOICE["asr (nghe), tts (đọc)"]
    MCP["mcp (tuỳ chọn)"]
  end
  subgraph T1["Tầng 1: nền tảng chung"]
    KC["Keycloak"]
    GW["APISIX"]
    PG[("PostgreSQL + pgvector + PostgREST")]
    FL["Flowable"]
    S3[("SeaweedFS")]
    BAO["OpenBao"]
  end
  ND & CB & QT --> WEB --> BFF
  TP --> BFF
  AI --> GW --> MCP --> BFF
  BFF --> GW --> PG
  GW --> FL
  BFF --> S3 & BAO & LLM & VOICE
  WEB --> KC
```

Tầng 1 không biết gì về "phường" hay "thủ tục"; nó chỉ là các dịch vụ nền tảng chung. Mọi nghiệp vụ nằm trong BFF (`app/server/`). Hệ quả cần nhớ: muốn hiểu một chức năng, gần như luôn phải đọc `app/server/routes/*.js` và module tương ứng.

---

## 3. Các vai trò

Vai khai báo trong `platform/keycloak/realm-vnegov.json`. Mật khẩu mọi tài khoản thử là `DEMO_USER_PASSWORD` trong `.env`.

| Vai (realm role) | Tài khoản thử | Ở đâu | Làm được gì |
|---|---|---|---|
| Ẩn danh (không đăng nhập) | — | `/`, `/hoi-dap`, `/thu-tuc` (chỉ xem), `/nguon`, `/do-thi`, `/v/<mã>`, `/id/...` | Hỏi trợ lý, xem danh mục, xem dữ liệu liên kết, kiểm chứng giấy, gọi cán bộ hỗ trợ |
| Khách (nhóm `khach`, mang vai `citizen`) | tự tạo `khach-xxxxxxxx` | nút "Dùng thử với tư cách khách" ở `/thu-tuc` | Như người dân, sống 24 giờ, tối đa 3 hồ sơ, dữ liệu gắn nhãn DỮ LIỆU THỬ |
| `citizen` | `dan.an`, `dan.binh` | `/thu-tuc`, `/ho-so` | Nộp hồ sơ, theo dõi tiến độ, bổ sung, tải giấy |
| `mot-cua` | `motcua.saigon`, `motcua.phucuong` | `/can-bo` | Tiếp nhận, trả kết quả, xử lý câu hỏi chuyển đến và yêu cầu hỗ trợ |
| `cong-chuc` | `congchuc.saigon`, ... | `/can-bo` | Thẩm định (xem "AI lưu ý"), yêu cầu bổ sung, từ chối, chuyển xác minh |
| `lanh-dao` | `lanhdao.saigon`, ... | `/can-bo` | Ký duyệt hoặc trả về, thu hồi giấy |
| `designer` (Sở) | `quantri` | `/thiet-ke`, `/kho`, `/truy-cap-mcp` | Soạn và xuất bản thủ tục, cài và nâng cấp gói, quản nguồn, cấp quyền AI ngoài |
| `designer-bo` (Bộ) | `quantri.bo` | `/thiet-ke`, `/kho` (chỉ xem), `/cap-nhat-luat` (ghi) | Xem, chạy thử; soạn, duyệt và phát hành bản cập nhật luật |
| `mcp-khach` | do Sở tạo | qua Claude/ChatGPT | Sáu công cụ chỉ đọc trên dữ liệu công khai |
| Bên nhận giấy | — | `/v/<mã>` | Quét QR, thấy Hợp lệ / Hết hạn / Đã thu hồi, họ tên viết tắt |

Ba vai ở phường có thêm thuộc tính `ward_code` (mã phường). Mỗi cán bộ chỉ thuộc **một** phường. Vai `mcp-khach` không có trong tệp realm; `scripts/upgrade-mcp.sh` tạo nó khi bật MCP.

Điểm quan trọng: realm đặt `registrationAllowed: false`. **Người dân thật không tự tạo được tài khoản.** Người dân trong hệ thống chỉ có tài khoản thử dựng sẵn và Khách.

---

## 4. Quy trình của người dân

### 4.1 Hỏi đáp (không cần đăng nhập)

Trang `/hoi-dap`. Ô hỏi ở trang chủ `/` chỉ chuyển sang đây. Mỗi câu hỏi gửi `POST /public/ask` (giới hạn 10 câu mỗi phút mỗi địa chỉ IP) và đi qua năm bước:

1. **Tìm địa danh trước, chưa gọi AI** (`app/server/areas.js`). Hệ thống dò tên phường, xã, quận cũ hoặc mới trong câu hỏi bằng bảng `api.areas` và `api.legacy_areas`.
   - Phường cũ bị chia: trả danh sách phường mới (đánh dấu phường mặc định) để người dân chọn.
   - Tên trùng ở nhiều nơi: hỏi lại quận, huyện.
   - Địa danh ngoài tỉnh: nói rõ ngoài phạm vi.
   - Câu về "phường mới là phường nào" do máy chủ tự viết từ dữ liệu, không để AI nói.
2. **Truy xuất** (`app/server/rag.js`). Bỏ tên địa danh khỏi câu, biến câu thành embedding, tìm trong bảng `api.chunks` 6 đoạn gần nghĩa nhất. Kho đoạn gồm từng khoản điều luật, từng thủ tục đang xuất bản, mô tả địa giới. Đoạn của luật chưa có hoặc đã hết hiệu lực bị bỏ trước khi chọn.
3. **AI trả lời** (`app/server/assistant.js`). LLM bắt buộc trả lời qua một "công cụ" tên `answer`, gồm văn bản và danh sách mã trích dẫn.
4. **Máy kiểm câu trả lời.**
   - Mọi trích dẫn phải thuộc các đoạn vừa truy xuất.
   - Mọi con số kèm đơn vị (đồng, ngày, giờ, tháng) phải có trong một đoạn được trích.
   - Không đạt thì người dân nhận đúng câu "Tôi chưa có căn cứ để trả lời, đã chuyển câu hỏi cho cán bộ.", và câu hỏi được ghi vào `api.referred_questions`.
5. **Nút "Tạo hồ sơ".** Máy chủ suy mã thủ tục từ trích dẫn (không lấy từ AI). Không trích thủ tục nào thì không có nút.

Trích dẫn hiện thành liên kết tới URI `/id/...` của điều luật hoặc thủ tục. Người dùng có thể chọn "Xem như ngày" để hỏi theo luật có hiệu lực ở một ngày khác.

Đi kèm Hỏi đáp:

- **Micro**: âm thanh đi qua WebSocket `/public/transcribe/live` tới dịch vụ `asr`, chữ hiện dần trong ô hỏi; người dân sửa rồi mới gửi.
- **Đọc to**: câu trả lời được tách câu, máy chủ ký từng câu; trình duyệt xin âm thanh qua `/public/speech/<mã đã ký>`. Trước khi phát, `asr` nghe lại câu vừa sinh; câu nghe lại sai thì không phát.
- **Nhân vật 3D** (mô hình Rocketbox, `app/web/lib/characterScene.js`): chỉ hiện ở `/hoi-dap`, khi cả `asr` và `tts` chạy, máy có WebGL và không ở chế độ người cao tuổi. Miệng theo âm lượng, nét mặt theo câu trả lời. Không mang dữ liệu gì.

### 4.2 Khách

Ở `/thu-tuc`, người chưa đăng nhập bấm "Dùng thử với tư cách khách" (`app/server/routes/guest.js`):

1. BFF tạo người dùng Keycloak `khach-xxxxxxxx` trong nhóm `khach`, hạn 24 giờ, mật khẩu ngẫu nhiên do BFF giữ.
2. BFF đăng nhập thay và trả token cho trình duyệt (lưu trong `localStorage`).
3. Khách nộp tối đa 3 hồ sơ (mặc định); biểu mẫu điền sẵn tên giả "Khách XXXX". Hồ sơ và giấy mang nhãn DỮ LIỆU THỬ.
4. Mỗi 5 phút có việc dọn: khách hết hạn, hoặc tạo được 1 giờ mà chưa nộp gì, bị xoá cùng hồ sơ, tiến trình Flowable, tệp, yêu cầu hỗ trợ; giấy đã cấp bị thu hồi.

Lưu ý: chỉ trang `/thu-tuc` thường có nút Khách. Nút "Tạo hồ sơ" ở Hỏi đáp và luồng người cao tuổi đưa thẳng tới trang đăng nhập.

### 4.3 Nộp hồ sơ (người dân đã đăng nhập)

```mermaid
flowchart LR
  A["Hỏi đáp: nút Tạo hồ sơ<br/>(hoặc chọn ở /thu-tuc)"] --> B["Kể hoàn cảnh<br/>AI điền sẵn tờ khai"]
  B --> C["Sửa, chọn phường,<br/>đính kèm tệp"]
  C --> D["Gửi: tạo tiến trình Flowable<br/>và dòng api.requests"]
  D --> E["Hồ sơ của tôi:<br/>tiến độ, bổ sung, tải giấy"]
```

1. **Chọn thủ tục.** Từ nút "Tạo hồ sơ", ý định (mã thủ tục, phường, đoạn hội thoại) lưu tạm trong `sessionStorage` rồi mở `/thu-tuc`. Hoặc chọn thẳng trong danh mục.
2. **Điền sẵn.** `POST /api/requests/draft`: AI đọc lời kể và điền các trường của tờ khai (công cụ `fill_form`); trường đính kèm không được điền; giá trị sai kiểu bị bỏ. Phần đã gõ không bị ghi đè.
3. **Đính kèm.** `POST /api/files`: PDF, PNG, JPEG, TXT, tối đa 10 MB, lưu vào SeaweedFS.
4. **Gửi.** `POST /api/requests` (`app/server/routes/requests.js`):
   - Kiểm mã phường có trong `api.areas`. **Đây là kiểm phường duy nhất.**
   - Khởi tạo tiến trình Flowable `svc-<mã>` với các biến: phường, mã thủ tục, người nộp, toàn bộ luồng các bước (chụp lại lúc nộp), hạn chót `deadlineAt` tính theo giờ làm việc.
   - Ghi dòng `api.requests`. Ghi lỗi thì xoá tiến trình vừa tạo.
5. **Theo dõi** ở `/ho-so`. Trạng thái: đang xử lý, cần bổ sung, đã duyệt, từ chối. Nút "Xem tiến độ" hiện các bước đã qua, đang ở, sắp tới, kèm một câu về hạn. Bước nội bộ của cán bộ không hiện.
6. **Bổ sung.** Khi Công chức trả lại, người dân có một việc `supplement`; điền lại rồi gửi. Thời gian người dân chờ không tính vào hạn.
7. **Nhận giấy.** Chỉ thủ tục 1.004873 (xác nhận tình trạng hôn nhân) sinh giấy. Người dân tải PDF ở mục giấy đã cấp. Ba thủ tục còn lại chỉ kết thúc bằng trạng thái hồ sơ.

**Điểm lệch quan trọng.** Thủ tục khai `x:jurisdiction` là `noi-cu-tru` (nộp nơi cư trú) hoặc `bat-ky` (nộp bất kỳ đâu). README nói hồ sơ `noi-cu-tru` vào hàng việc của phường nơi cư trú. **Mã không làm vậy:** người dân luôn tự chọn phường bất kỳ trong danh sách, máy chỉ kiểm phường đó tồn tại (`routes/requests.js:62`). Hệ thống cũng không có dữ liệu cư trú để kiểm. Trường này chỉ xuất hiện trong chữ trợ lý đọc ra.

### 4.4 Gọi cán bộ hỗ trợ

Thanh nút ở đáy `/hoi-dap`, `/thu-tuc`, `/ho-so`. Người dân (không cần đăng nhập) để lại số điện thoại (tuỳ chọn) và phường; đoạn trò chuyện gần đây gửi kèm. Máy chủ cấp một mã theo dõi 16 ký tự (lưu trong `localStorage`); trang tự cập nhật ba mốc "Đã gửi", "Cán bộ đã nhận", "Đã xong" mỗi 30 giây. Cán bộ Một cửa thấy yêu cầu của phường mình và các yêu cầu chưa chọn phường. Số điện thoại bị xoá khi xong hoặc sau 24 giờ.

### 4.5 Chế độ người cao tuổi

Nút "Chữ lớn" hoặc địa chỉ có `?cao-tuoi=1`. Ba luồng Hỏi đáp, Tạo hồ sơ, Hồ sơ của tôi chuyển sang giao diện từng bước: chữ 20px, nút 56px, mỗi màn hình một việc, micro lớn, tự đọc to câu trả lời, nút Gọi cán bộ luôn ở đáy. Cùng gọi các API như giao diện thường (`app/web/components/elderly/`).

### 4.6 Trang công khai khác

- `/v/<mã>`: kiểm chứng giấy (gọi hàm `verify_document` trong cơ sở dữ liệu), kèm ô "Kiểm tệp PDF" để kiểm chữ ký PAdES của một tệp tải lên.
- `/id/...`: trang dữ liệu liên kết của phường, thủ tục, điều luật.
- `/do-thi`: đồ thị phường cũ → phường mới, dựng từ `/id/graph.jsonld`.
- `/nguon`: sổ bằng chứng (tài liệu đã đọc, đoạn trích, mức kiểm, danh sách cần xác minh).

Theo đọc mã, chưa kiểm: mở thẳng `/v` hoặc `/id` (không kèm mã) có thể trả 404, vì máy chủ chỉ ánh xạ tay 10 trang khác (`app/server/index.js:162`), trong khi trang chủ có liên kết tới `/v`.

---

## 5. Quy trình ở phường: Một cửa, Công chức, Lãnh đạo

### 5.1 Hàng việc

Trang `/can-bo`. BFF hỏi Flowable các việc có nhóm ứng viên là vai của cán bộ, rồi lọc lại theo phường: biến `wardCode` của tiến trình phải bằng `ward_code` trên vé đăng nhập (`app/server/routes/tasks.js`). Mỗi việc có đồng hồ hạn: "Còn 5 giờ", vàng khi còn không quá 1 giờ làm việc, đỏ "Quá hạn 1 giờ".

Không có bước "nhận việc": **bất kỳ cán bộ nào đúng vai và đúng phường cũng hoàn thành được việc đó.** Không có phân công, chuyển người, nhắc hay leo thang khi quá hạn. "Quá hạn" chỉ là nhãn màu.

Giờ làm việc lấy từ biến môi trường: `WORK_HOURS` (mặc định 07:30-11:30, 13:30-17:00), `WORK_DAYS` (thứ Hai tới thứ Sáu). **Không có lịch ngày lễ.**

### 5.2 Luồng các bước

Mỗi thủ tục khai một luồng 3 đến 12 bước (`x:flow`). Mỗi bước có mã, tên, vai, số giờ. Luật của luồng (`app/server/layers.js`, `flowErrors`):

- Bước đầu là Một cửa.
- Phải có ít nhất một bước Lãnh đạo; bước Lãnh đạo **cuối cùng** là bước ký.
- Trước bước ký có ít nhất một bước Công chức.
- Sau bước ký chỉ có Một cửa; thiếu thì hệ thống tự thêm bước "trả kết quả" 0 giờ.
- Tổng giờ đường chính không vượt thời hạn luật.

Thủ tục mặc định có ba bước: tiếp nhận, thẩm định, ký. Thủ tục 1.004873 có năm bước và nhánh xác minh.

### 5.3 Nút bấm theo loại bước

Bảng lấy từ `decisionsOf` trong `app/server/flow.js`:

| Loại bước | Các quyết định | Ghi chú |
|---|---|---|
| Bước đầu (Một cửa) | chuyển tiếp | Một cửa không được trả lại bổ sung |
| Một cửa khác, trước bước ký | chuyển tiếp, trả về | |
| Công chức, trước bước ký | chuyển tiếp, trả về, trả lại bổ sung, từ chối; thêm "cần xác minh" ở bước gắn nhánh | Bước Công chức đầu tiên thấy cột "AI lưu ý" |
| Lãnh đạo thường | chuyển tiếp, trả về | |
| Bước ký (Lãnh đạo cuối) | duyệt, trả về | Người ký không được là người vừa xử lý bước ngay trước |
| Xác minh (nhánh) | xong | Đi tiếp tới bước ngay sau bước gắn nhánh |
| Sau bước ký (Một cửa) | đã trả | |

Lý do bắt buộc (1 đến 500 ký tự) với trả lại, từ chối, trả về, xong.

- **Trả về** đưa hồ sơ về bước đường chính ngay trước; hạn không đặt lại.
- **Trả lại bổ sung** đưa hồ sơ sang việc của người dân; nộp lại thì quay về đúng bước đã yêu cầu. Hạn được dời đúng bằng số giờ làm việc người dân đã chờ.
- **Cần xác minh** cộng số giờ của nhánh vào hạn chót, đúng một lần.
- **Luật người ký** chỉ so với người xử lý bước *ngay trước* bước ký (`tasks.js:149`). Theo đọc mã: người đã làm một bước sớm hơn vẫn ký được.

### 5.4 AI ghi chú cho Công chức

Sau bước đầu, Flowable tạo việc `ai-notes` cho một worker chạy trong BFF (`app/server/notes.js`):

- Liệt kê giấy tờ bắt buộc còn thiếu, dẫn căn cứ pháp lý **đầu tiên** của thủ tục mà không kiểm ngày hiệu lực.
- Thêm tối đa 3 ghi chú do LLM viết từ RAG; trích dẫn được kiểm như ở Hỏi đáp.
- AI không có quyền quyết định. Worker không chạy thì sau 2 phút BPMN đẩy hồ sơ sang Công chức không kèm ghi chú.

### 5.5 Ký duyệt và cấp giấy

Khi Lãnh đạo bấm duyệt ở thủ tục có cấp giấy, Flowable tạo việc `issue-document` (`app/server/issuing.js`):

1. Đọc thủ tục, phường, họ tên và ngày sinh người được cấp.
2. Dựng PDF A4 có mã QR trỏ tới `/v/<mã>`.
3. Ký PAdES hai chữ ký (`app/server/docSigning.js`): người có thẩm quyền ký trước, rồi đến cơ quan. Khoá nằm trong OpenBao, chứng thư cấp lần đầu khi dùng. **Không có chữ ký thì không cấp giấy.**
4. Lưu PDF vào SeaweedFS, ghi sự kiện `cap` vào sổ chỉ thêm `api.document_events`.
5. Cấp lỗi thì hồ sơ quay về bước ký.

Hai điểm cần biết:

- Giấy hạn 6 tháng (NĐ 123/2015 Điều 23). Trạng thái hợp lệ, hết hạn, đã thu hồi được **tính** từ sự kiện mới nhất và hạn dùng, không lưu cứng.
- Việc cấp giấy đọc **phiên bản thủ tục hiện tại** chứ không phải phiên bản lúc người dân nộp. Chú thích trong mã nói đây là cố ý, nhưng nghĩa là nếu Sở xuất bản lại thủ tục giữa chừng thì số tháng hiệu lực của giấy có thể khác lúc nộp.

### 5.6 Thu hồi giấy

Chỉ vai `lanh-dao` (`app/server/routes/documents.js`), bắt buộc lý do, ghi sự kiện thu hồi vào sổ. Đây là thu hồi **trong sổ**: chữ ký trên PDF vẫn hợp lệ về mặt mật mã. Thu hồi chứng thư số chỉ làm bằng script tay `scripts/thu-hoi.sh`.

### 5.7 Câu hỏi chuyển đến và yêu cầu hỗ trợ (chỉ Một cửa)

- **Câu hỏi chuyển đến**: các câu trợ lý không có căn cứ trả lời. Bảng `api.referred_questions` chỉ có nội dung câu hỏi, không có người hỏi, phường hay cách liên lạc. Cán bộ chỉ đánh dấu "đã trả lời"; **người dân không bao giờ nhận được câu trả lời**. Câu "đã chuyển câu hỏi cho cán bộ" là một lời hứa không có đường về.
- **Yêu cầu hỗ trợ**: cán bộ bấm Đã nhận rồi Xong. Bảng có lưu mã hồ sơ liên quan, nhưng trang `/can-bo` không hiện nó; và chỉ luồng người cao tuổi gắn mã hồ sơ.

---

## 6. Quản trị nghiệp vụ: Sở, Bộ, Nguồn quốc gia, tài khoản AI

### 6.1 Xưởng thủ tục `/thiet-ke` (Sở ghi, Bộ chỉ xem và chạy thử)

Đây là phần "low-code": cán bộ Sở soạn một thủ tục mà không viết mã.

Ba cột: **Nguyên liệu** (mã thủ tục, nút "Tra mã", "Đọc từ tài liệu", danh sách giấy tờ), **Thủ tục** (thông tin chung, nơi nộp, trường tờ khai, luồng xử lý, căn cứ pháp lý chọn từ kho điều luật), **Người dân sẽ thấy** (khung điện thoại xem trước). Chân trang: Lưu nháp, Chạy thử, Xuất bản.

- **Tra mã**: lấy giá trị quốc gia của một mã thủ tục từ gói quốc gia đã giữ (có chữ ký, khoá các trường quốc gia), nếu không có thì từ ảnh chụp đi kèm kho (chưa thẩm định, không khoá).
- **Đọc từ tài liệu**: tải PDF hoặc Word; AI đề xuất các bước, các trường tờ khai, nhánh xác minh. Máy kiểm từng đề xuất (đoạn trích có thật trong văn bản không, số giờ và vai có khớp không). Cán bộ xác nhận từng thẻ. Không có OCR, bản quét bị từ chối.
- **Trình sửa luồng**: thêm, xoá, kéo thả, đổi vai, sửa giờ từng bước.
- **Chạy thử**: mô phỏng một hồ sơ đi qua luồng **ngay trong trình duyệt**, không tạo hồ sơ, không gọi Flowable.
- **Lưu nháp** ghi vào cột `draft`, không ảnh hưởng bản đang chạy.

**Xuất bản thật sự làm gì** (chuỗi đọc từ mã, dài hơn tài liệu tóm tắt):

```mermaid
flowchart LR
  A["Bấm Xuất bản"] --> B["store.release:<br/>đóng gói tỉnh, ký"]
  B --> C["install: 7 bước<br/>fetch, verify, schema,<br/>compose, guards, deploy, ledger"]
  C --> D["publish: kiểm thủ tục,<br/>sinh BPMN, triển khai Flowable,<br/>services = xuat-ban"]
  D --> E["syncChunks chạy nền:<br/>cập nhật chỉ mục trợ lý"]
  D --> F["Có ngay trong danh mục,<br/>biểu mẫu, /id, MCP"]
```

Nghĩa là mỗi lần xuất bản ở Xưởng cũng tạo ra một gói thủ tục ký số và một dòng trong sổ cài gói. Rào chắn chặn xuất bản khi thiếu giấy tờ bắt buộc, thiếu căn cứ có trong kho điều luật, luồng sai luật hoặc vượt thời hạn.

### 6.2 Kho gói `/kho` (Sở ghi, Bộ chỉ xem)

- **Nguồn**: một địa chỉ có `/packages/catalog.jsonld` (danh mục DCAT viết bằng JSON-LD) và các tệp gói. Mỗi instance tự là một nguồn và phát lại mọi gói nó giữ.
- **Cài gói**: một đường duy nhất, 7 bước (lấy gói → kiểm băm và chữ ký → kiểm cấu trúc → ghép lớp quốc gia với lớp tỉnh → rào chắn → lưu và xuất bản → ghi sổ). Sai ở bước nào thì không ghi gì vào thủ tục hay Flowable, chỉ ghi sự kiện từ chối.
- **Hai lớp**: lớp quốc gia (giá trị chung do "Bộ" ký) và lớp tỉnh (phần tỉnh tự điều chỉnh, như luồng nội bộ).
- **Nâng cấp theo ngày hiệu lực**: chạy ngay hoặc hẹn ngày; một bộ đếm 60 giây trong BFF tự cài khi tới ngày. Có quay lại bản trước và gỡ.
- **Sổ cài gói** `api.package_events` cũng là chuỗi băm. Theo đọc mã: không có trang hay API nào đọc nó.

### 6.3 Cập nhật luật `/cap-nhat-luat` (vai Bộ)

Bài toán: Luật Hộ tịch 2026 (03/2026/QH16) thay luật 2014 từ 01/3/2027, mọi thủ tục trích luật cũ phải đổi căn cứ.

1. Bảng tác động: thủ tục nào trích điều nào của luật cũ.
2. Soạn bản nháp ghép điều cũ sang điều mới, bằng bảng đối chiếu làm tay hoặc bằng AI.
3. Máy kiểm mỗi đoạn trích là nguyên văn.
4. Bộ duyệt từng dòng (chấp nhận, sửa, bác), viết ghi chú từng thủ tục, rồi duyệt cả bản.
5. Phát hành: instance ký yêu cầu gửi Nguồn quốc gia; Nguồn quốc gia kiểm, dựng và ký gói mới.
6. Tỉnh thấy bản mới ở Kho và **tự bấm nâng cấp**; không có cài tự động.

Số đo của chính đội: AI ghép đúng 1/6 và 3/6 điều ở hai lần chạy. Theo đọc mã: cùng một tài khoản Bộ có thể tạo, duyệt và phát hành (không có kiểm "bốn mắt", tức không bắt hai người khác nhau).

### 6.4 Nguồn quốc gia (mô phỏng)

Một dịch vụ riêng dùng lại image `app` (`app/server/nationalSource.js`, `compose.source.yml`), đóng vai "Bộ Tư pháp (mô phỏng)". Danh sách instance được phép phát hành là tệp `app/data/national/publishers.json`. Bản phát hành thêm lúc chạy nằm trong bộ nhớ, mất khi khởi động lại. Gốc tin cậy, CA tỉnh, chứng thư Bộ đều là mô phỏng.

### 6.5 Truy cập AI `/truy-cap-mcp` (Sở)

Sở tạo tài khoản cho một đơn vị ngoài, cấp hoặc thu hồi quyền (thu hồi có hiệu lực trong vài giây). AI của đơn vị đó dùng sáu công cụ chỉ đọc:

| Công cụ | Gọi tới |
|---|---|
| `tra_phuong` | `/public/areas` |
| `tim_thu_tuc` | `/public/services` |
| `xem_thu_tuc` | `/id/service/<mã>` (JSON-LD) |
| `tra_dieu_luat` | `/id/law/...` (JSON-LD) |
| `kiem_chung_giay` | `/public/verify/<mã>` |
| `hoi_tro_ly` | cùng bộ trả lời với Hỏi đáp |

MCP tắt theo mặc định. Chưa thử với Claude hay ChatGPT thật.

### 6.6 Những việc quản trị **không có**

Theo đọc mã, đây là các chức năng một hệ thống vận hành thật cần mà VNeGov không có:

- Quản lý cán bộ: thêm người, gán vai, gán phường, chức vụ đều phải làm trong tệp realm hoặc bảng điều khiển Keycloak. Một cán bộ chỉ thuộc một phường.
- Phân công, chuyển người, uỷ quyền, leo thang hồ sơ quá hạn.
- Báo cáo, thống kê: số hồ sơ, tỉ lệ đúng hạn, theo phường, theo thủ tục.
- Lịch ngày lễ, ngày làm bù.
- Nhập văn bản luật mới qua giao diện: luật chỉ vào hệ thống bằng tệp trong kho mã và khởi động lại.
- Cấp tỉnh giám sát hàng việc các phường.
- Màn hình kiểm chuỗi băm của sổ ghi (hàm `verify_ledger` có, nhưng không có lời gọi nào ngoài test).

---

## 7. Một hồ sơ đi từ đầu đến cuối (làm thử bằng tài khoản thử)

```mermaid
sequenceDiagram
  autonumber
  actor ND as dan.an
  participant H as BFF
  participant F as Flowable
  participant AI as Ollama
  actor MC as motcua.saigon
  actor CC as congchuc.saigon
  actor LD as lanhdao.saigon
  actor B as Bên nhận giấy
  ND->>H: Hỏi "phường Bến Nghé cũ, xin xác nhận tình trạng hôn nhân"
  H-->>ND: Phường mới, giấy tờ, lệ phí, thời hạn + trích dẫn + nút Tạo hồ sơ
  ND->>H: Kể hoàn cảnh, AI điền sẵn, sửa, chọn phường, gửi
  H->>F: Khởi tạo svc-1.004873 (phường, người nộp, luồng, hạn)
  MC->>H: Tiếp nhận, chuyển tiếp
  F-->>H: Việc ai-notes
  H->>AI: So hồ sơ với giấy tờ và điều luật
  CC->>H: Xem "AI lưu ý", thẩm định (có thể xác minh, trả lại bổ sung)
  LD->>H: Ký duyệt
  F-->>H: Việc issue-document: PDF + QR + ký PAdES + ghi sổ
  MC->>H: Trả kết quả
  ND->>H: Tải PDF ở Hồ sơ của tôi
  B->>H: Quét QR, mở /v/{mã}
  H-->>B: HỢP LỆ, họ tên viết tắt
```

Làm thử với thủ tục 1.004873 (luồng khai trong `app/data/services/1.004873.jsonld`):

| Thứ tự | Bước | Ai bấm | Số giờ | Ghi chú |
|---|---|---|---|---|
| 0 | Nộp hồ sơ | `dan.an` | — | Chọn Phường Sài Gòn (mã 26740) để hồ sơ vào hàng việc của các tài khoản `.saigon` |
| 1 | Nhận hồ sơ | `motcua.saigon` | 2 | Chỉ có nút chuyển tiếp |
| 2 | Kiểm tra | `congchuc.saigon` | 6 | Bước Công chức đầu tiên, nên đây là nơi thấy "AI lưu ý" |
| 3 | Thẩm định | `congchuc.saigon` | 8 | Bước gắn nhánh xác minh (22,5 giờ): có thêm nút "Cần xác minh" |
| 4 | Trình ký | `congchuc.saigon` | 3 | |
| 5 | Ký | `lanhdao.saigon` | 3,5 | Duyệt thì hệ thống cấp giấy PDF có QR và ký số |
| 6 | Trả kết quả | `motcua.saigon` | 0 | Bước hệ thống tự thêm sau bước ký |

Sau đó `dan.an` tải PDF ở Hồ sơ của tôi, và ai cũng quét được QR. Muốn có sẵn một tháng dữ liệu mô phỏng: `./scripts/seed-demo.py`.

---

## 8. Từng bộ phận gắn vào giúp gì

Cột "Mức" chia ba loại: **lõi** (bỏ đi thì chuỗi chính gãy), **phụ trợ** (có ích thật nhưng chuỗi chính vẫn chạy khi thiếu), **trình diễn** (chủ yếu để chấm điểm hoặc gây ấn tượng).

| Bộ phận | Làm gì | Ai dùng kết quả | Mức | Nhận xét thẳng |
|---|---|---|---|---|
| Keycloak | Đăng nhập, vai, phường | Mọi trang cần đăng nhập, APISIX, PostgREST, BFF | lõi | Chạy `start-dev` (HTTP). Không nối VNeID. |
| APISIX | Kiểm vé trước cơ sở dữ liệu và Flowable | BFF | lõi | Chặn người dùng gọi thẳng Flowable. |
| PostgreSQL + PostgREST + RLS | Lưu mọi dữ liệu, tự lọc theo người | BFF | lõi | RLS thật sự là lớp bảo vệ thứ hai. |
| Flowable (BPMN) | Giữ hồ sơ đang ở bước nào, giao việc | `/can-bo`, `/ho-so` | lõi | Hữu ích. Luồng chỉ là chuỗi nối tiếp có một nhánh xác minh; không bước song song. |
| SeaweedFS | Giữ tệp đính kèm, PDF | Cán bộ, người dân | lõi | Chưa bật xác thực S3. |
| Tra địa danh cũ → mới | Giải nỗi đau sáp nhập | Hỏi đáp, MCP, `/do-thi` | lõi | **Phần có giá trị nhất**, chạy trước AI nên không bịa. |
| RAG + LLM (trợ lý) | Trả lời có trích dẫn, từ chối khi không có căn cứ | Hỏi đáp, AI ghi chú, MCP | lõi | Xem 8.1. |
| JSON-LD + URI `/id/` | Mỗi phường, thủ tục, điều luật có địa chỉ cố định, đọc được bằng máy | Liên kết trích dẫn, MCP, `/do-thi`, danh mục gói | phụ trợ | Xem 8.2. |
| Xưởng (low-code) | Soạn thủ tục không cần lập trình | Sở | phụ trợ | Có giá trị, nhưng mới chứng minh trên 4 thủ tục. |
| Đọc từ tài liệu | AI đọc PDF/Word đề xuất luồng và tờ khai | Xưởng | phụ trợ | Có kiểm từng thẻ; chậm khi không có GPU (76,6 giây một văn bản). |
| Gói thủ tục ký số + Kho | Chia sẻ thủ tục giữa các tỉnh như cài phần mềm | Sở | trình diễn | Ý tưởng hay. Nhận định (không lấy từ mã hay từ tìm kiếm): trong thực tế thủ tục được công bố tập trung, khó có cảnh các tỉnh tự cài gói của nhau. Toàn bộ chuỗi tin cậy là mô phỏng. |
| Luật theo thời gian + Cập nhật luật | Trợ lý và Xưởng biết luật nào đang có hiệu lực; soạn bản chuyển căn cứ | Hỏi đáp, Xưởng, Bộ | phụ trợ (lọc hiệu lực) / trình diễn (phát hành) | Lọc hiệu lực là đúng và cần. Phần phát hành tới Nguồn quốc gia mô phỏng là xa thực tế. AI ghép điều đúng 1/6–3/6. |
| Sổ chỉ thêm, chuỗi băm | Phát hiện sửa lén lịch sử cấp, thu hồi giấy | `/v` | phụ trợ | Không chặn được quản trị viên cơ sở dữ liệu dựng lại cả chuỗi (ADR 0007 tự nói). Không có màn hình kiểm chuỗi. |
| PAdES + OpenBao | Ký số giấy kết quả, giữ khoá | `/v` ("Kiểm tệp PDF") | trình diễn | Kỹ thuật đúng chuẩn, nhưng gốc tin cậy mô phỏng nên chữ ký không có giá trị pháp lý. Là điều kiện bắt buộc để BFF khởi động. |
| Giọng nói (asr, tts) | Nói thay gõ, nghe thay đọc | Hỏi đáp, người cao tuổi | phụ trợ | Có ý nghĩa cho người cao tuổi. Chạy CPU, chưa đo nhiều người cùng lúc. |
| Nhân vật 3D | Hình người nói theo câu trả lời | Hỏi đáp | trình diễn | Trang trí thuần, không mang dữ liệu. Tốn công nhất so với giá trị nghiệp vụ. |
| MCP | Cho AI ngoài tra dữ liệu công khai | Đơn vị ngoài | trình diễn | Chưa thử với Claude/ChatGPT thật. Chỉ đọc lại dữ liệu đã công khai. |
| `/nguon` (sổ bằng chứng) | Cho thấy dữ liệu lấy từ đâu, mức kiểm | Người xem | phụ trợ | Minh bạch tốt; chỉ để hiển thị, không điều khiển gì. |
| Quy trình nội bộ QĐ 3424 | 55 quy trình nội bộ TP.HCM | `/nguon` | trình diễn | Chỉ hiển thị. Xưởng và Flowable không đọc. |
| Chế độ người cao tuổi | Giao diện từng bước, chữ lớn | Người cao tuổi | phụ trợ | Đúng hướng; trang đăng nhập Keycloak chưa có chữ lớn. |
| Khách | Khán giả thử ngay không cần tài khoản | Buổi demo | trình diễn | Thuần cho demo. Client `vnegov-guest` có quyền `manage-users` trên cả realm (rủi ro bảo mật, README tự ghi). |

### 8.1 RAG giúp gì, cụ thể

Không có RAG, một LLM 4B hỏi "lệ phí xác nhận tình trạng hôn nhân bao nhiêu" sẽ đoán ra một con số. Với RAG như ở đây:

- AI chỉ được dùng 6 đoạn vừa tìm được (điều luật, mô tả thủ tục).
- Máy kiểm mọi trích dẫn và mọi con số có đơn vị. Không khớp thì không trả lời mà chuyển cán bộ.
- Sau khi tìm (lấy dư gấp ba), đoạn của luật chưa hoặc hết hiệu lực bị bỏ, rồi mới cắt lấy 6 đoạn.
- Chỉ mục tự cập nhật khi xuất bản, cài, nâng cấp, gỡ thủ tục. Luật mới chỉ vào khi thêm tệp và khởi động lại.

Giới hạn thật:

- Kiểm số chỉ chặn số **sai**; không chặn câu đúng số nhưng sai nghĩa.
- Bộ đánh giá 40 câu (đạt 35/40) do chính đội viết từ dữ liệu đã tuyển chọn, rồi chỉnh hệ thống cho tới khi đạt. Đó là số đo trên bài tập của mình, chưa phải câu hỏi của người dân thật.
- Mô hình 4B thường chỉ trích một nguồn; không trích thủ tục thì không có nút Tạo hồ sơ.
- Trên GPU 4 GB, 30 người hỏi cùng lúc thì chỉ vài người đầu được trả lời.
- Câu bị chuyển cán bộ không bao giờ có câu trả lời quay về (mục 5.7).

### 8.2 JSON-LD giúp gì, cụ thể

Bên trong hệ thống, JSON-LD được dùng thật ở bốn chỗ:

1. Thủ tục được lưu dạng bản ghi `GovernmentService` (schema.org) trong `api.services.jsonld`.
2. Trích dẫn của trợ lý và của AI ghi chú là liên kết tới URI `/id/...`.
3. MCP đọc `/id/service/...` và `/id/law/...` dạng JSON-LD rồi trả URI làm nguồn.
4. Danh mục gói `/packages/catalog.jsonld` (DCAT) là thứ các instance đọc của nhau.

Nhưng cần nói thẳng:

- **Không có bộ xử lý JSON-LD nào** trong hệ thống (không có thư viện `jsonld` hay `rdflib`). Mọi nơi đọc JSON-LD như JSON thường, theo tên trường cố định.
- RAG không dùng cấu trúc liên kết; nó cắt dữ liệu thành chữ phẳng.
- Các trường riêng tiền tố `x:` trỏ tới `${PUBLIC_URL}/vocab#`, nhưng không có trang `/vocab`, nên "nghĩa chuẩn" của các trường đó không tra được.
- Không có URI cho hồ sơ, giấy, gói.

Tức là JSON-LD ở đây chủ yếu là **lớp xuất dữ liệu mở** cho người ngoài (và để khớp chủ đề OLP 2025), cộng một quy ước đặt địa chỉ cố định. Giá trị thật của nó nằm ở chỗ có URI ổn định để trích dẫn và để bên ngoài liên kết tới; phần "ngữ nghĩa" chưa được ai trong hệ thống khai thác.

---

## 9. Chức năng và dữ liệu có nối với nhau không

### 9.1 Kết luận

**Chuỗi chính nối liền.** Các nhánh quản trị (Xưởng, Kho, Cập nhật luật, MCP) đều đổ về cùng bảng `api.services` và kho điều luật, nên một thủ tục xuất bản xong là có ngay trong danh mục, biểu mẫu, trợ lý, `/id` và MCP. Nhưng liên kết chủ yếu do mã giữ, không do cơ sở dữ liệu giữ, và có vài đảo.

### 9.2 Sơ đồ quan hệ

```text
legacy_areas ─FK→ areas ◄·· requests.ward_code ·· documents.ward_code ·· support_requests.ward_code
                    │
laws ◄─FK─ law_articles ◄·· services.jsonld.legislation[]
                ▲
                └── chunks (điều luật) ──┐
                                        ▼  trợ lý (RAG), AI ghi chú, MCP
services ◄─FK─ installations ··► packages
   │  └── chunks (thủ tục), chunks (địa giới)
   │  process_key ··► định nghĩa Flowable
   ▼
requests ··process_instance_id··► tiến trình Flowable ··► documents ◄─FK─ document_events → /v, QR

Đảo: referred_questions, mcp_events (chỉ nhật ký), service_readings (chỉ vết đọc tài liệu)
```

`─FK→` là khoá ngoại thật trong cơ sở dữ liệu; `··►` là liên kết chỉ do mã ứng dụng kiểm.

### 9.3 Liên kết nào được cơ sở dữ liệu giữ

Chỉ 5 khoá ngoại thật:

1. `legacy_areas.new_code → areas`
2. `document_events.document_id → documents`
3. `law_articles.law_slug → laws`
4. `installations.service_code → services`
5. `law_update_items` và `law_update_notes` → `law_updates`

Mọi liên kết khác (hồ sơ ↔ thủ tục, hồ sơ ↔ phường, giấy ↔ hồ sơ, thủ tục ↔ điều luật, gói ↔ nhà phát hành) do mã kiểm. Nếu có người ghi thẳng vào cơ sở dữ liệu hoặc một đường mã mới quên kiểm, dữ liệu có thể trỏ vào chỗ không tồn tại.

### 9.4 Bảng kiểm từng mối nối

| Mối nối | Có không | Giữ bằng |
|---|---|---|
| Câu trả lời → nút Tạo hồ sơ → hồ sơ | có | mã (`sessionStorage`) |
| Hồ sơ → tiến trình Flowable | có | mã (xoá tiến trình nếu ghi hồ sơ lỗi) |
| AI ghi chú → điều luật (RAG) | có | mã |
| Ký → cấp giấy → sổ → `/v` | có | sổ có khoá ngoại và trigger; phần còn lại do mã |
| Cấp giấy → phiên bản thủ tục lúc nộp | **không** (đọc bản hiện tại) | — |
| Xuất bản / cài gói → chỉ mục trợ lý | có (cài gói cập nhật chạy nền) | mã |
| Luật mới → chỉ mục trợ lý | chỉ khi thêm tệp và khởi động lại | mã |
| Cập nhật luật → gói quốc gia mới → tỉnh | có, nhưng tỉnh phải tự nâng cấp | mã |
| Trích dẫn → URI `/id/` | có | mã |
| MCP → dữ liệu công khai | có | mã |
| Thẩm quyền "nơi cư trú" → phường nhận hồ sơ | **không** | — |
| Câu hỏi chuyển cán bộ → người hỏi | **không** (đảo) | — |
| Yêu cầu hỗ trợ → hồ sơ | lưu nhưng không hiện cho cán bộ | mã |
| Quy trình nội bộ QĐ 3424 → luồng | **không**, chỉ hiển thị | — |
| Sổ bằng chứng → nghiệp vụ | chỉ hiển thị (bảng đối chiếu luật thì được Cập nhật luật dùng thật) | — |
| Nhân vật 3D, giọng nói → dữ liệu | không có dữ liệu riêng | — |

### 9.5 Logic chép đôi giữa web và máy chủ

Quy tắc dự án cấm `web/` nhập mã của `server/`, nên một số luật được **chép tay** sang trình duyệt: mô phỏng luồng (`flowSim.js` chép `flow.js`), kiểm ngày "Xem như", sinh mã bước, tóm tắt thủ tục. Hai bên được giữ khớp bằng các bảng ca thử giống nhau trong hai tệp test, một số chỉ bằng lời chú thích. Sửa một bên mà quên bên kia thì Chạy thử ở Xưởng có thể đi khác luồng thật. Đây là nợ kỹ thuật cần biết khi sửa luật luồng.

---

## 10. Phản biện: dự án này để làm gì khi đã có Cổng Dịch vụ công và VNeID

### 10.1 Hệ thống chính thức hiện có gì

Phần này dựa trên kết quả tìm kiếm ngày 13/11/2026. **Tôi chỉ đọc đoạn tóm tắt của kết quả tìm kiếm, chưa đối chiếu toàn văn từng văn bản**, nên số hiệu và ngày cần kiểm lại trước khi dùng để thuyết trình (danh sách liên kết ở mục 12).

- Cổng Dịch vụ công quốc gia có quy chế vận hành mới (được nhắc là Quyết định 29/2026/QĐ-TTg); một nghị định năm 2026 được nhắc là giao Bộ Công an quản lý, vận hành Cổng.
- Nghị định 224/2026/NĐ-CP (hiệu lực 01/7/2026, theo kết quả tìm kiếm) yêu cầu dịch vụ công trực tuyến cung cấp theo mô hình thống nhất trên Cổng Dịch vụ công quốc gia và ứng dụng VNeID.
- Liên thông điện tử khai sinh, thường trú, thẻ BHYT, thẻ căn cước cho trẻ dưới 6 tuổi (được nhắc là Nghị định 301/2026/NĐ-CP), áp dụng ở TP.HCM từ 01/9/2026. Thông tin đã có trong Cơ sở dữ liệu quốc gia về dân cư và Cơ sở dữ liệu hộ tịch được **điền sẵn** vào tờ khai.
- Trợ lý ảo AI đã có ở một số nơi: Hà Nội (iHanoi), Đồng Tháp, "AI Pháp luật" của Bộ Tư pháp, chatbot của Cục Thuế.

So với đó, VNeGov đang làm lại một phần những thứ đã có (nộp hồ sơ trực tuyến, theo dõi, điền sẵn, trợ lý hỏi đáp), mà lại không có thứ quan trọng nhất của các hệ thống kia: **định danh thật và dữ liệu dân cư thật**. Điền sẵn của VNeGov là AI đoán từ lời kể; điền sẵn của hệ thống chính thức là lấy từ cơ sở dữ liệu quốc gia. Cái sau đúng hơn hẳn.

### 10.2 Những điểm yếu khiến VNeGov không thể vận hành thật

Các điểm sau là sự thật trong mã, không phải ý kiến:

1. **Không có công dân thật.** Không nối VNeID, `registrationAllowed: false`. Ngoài tài khoản thử và Khách, không ai nộp được hồ sơ.
2. **Không có dữ liệu dân cư.** Vì vậy "nộp tại nơi cư trú" không được kiểm; người dân chọn phường bất kỳ. Cán bộ chỉ có giấy tờ người dân tải lên. (Nhận định, không lấy từ mã: cán bộ hộ tịch thật sẽ cần tra cơ sở dữ liệu hộ tịch để xác nhận tình trạng hôn nhân.)
3. **Không thu lệ phí.** Không có thanh toán.
4. **Không liên thông.** Không gửi hồ sơ sang hệ thống giải quyết thủ tục hành chính của tỉnh, không nhận kết quả về, không đồng bộ với Cổng quốc gia.
5. **Chữ ký số không có giá trị pháp lý.** Gốc tin cậy, CA tỉnh, chứng thư Bộ đều mô phỏng. Giấy in ra không phải giấy tờ hành chính thật.
6. **Phạm vi nghiệp vụ rất hẹp.** 4 thủ tục mẫu (khai sinh, xác nhận tình trạng hôn nhân, kết hôn, chứng thực bản sao) và một thủ tục chỉ-quốc-gia. Chỉ 1 thủ tục cấp giấy. Các thủ tục khác dùng một lời văn giấy chung chung.
7. **Dữ liệu pháp lý chưa ai có chuyên môn rà.** README và trang `/nguon` tự ghi. Có điểm đã biết là chưa chắc (lệ phí khi nộp trực tuyến, thời hạn khi xác minh, nghị định hướng dẫn Luật Hộ tịch 2026 chưa ban hành).
8. **Thiếu chức năng quản trị vận hành** (mục 6.6): không quản lý cán bộ, không phân công, không thống kê, không lịch lễ, không leo thang quá hạn.
9. **Lời hứa "chuyển cán bộ" không có đường về** (mục 5.7).
10. **Chưa sẵn sàng chạy nhiều máy.** Khoá cài gói, việc soạn bản cập nhật luật, bản phát hành của Nguồn quốc gia đều nằm trong bộ nhớ một tiến trình.
11. **Bảo mật còn hở** (README tự ghi): Keycloak `start-dev`, SeaweedFS không xác thực, client khách có quyền quản lý người dùng toàn realm, khoá mở két OpenBao nằm trong `.env`.
12. **AI nhỏ.** Mô hình 4B: số đo trợ lý là trên bộ câu hỏi tự viết; ghép điều luật đúng 1/6–3/6; tải nhiều người cùng lúc chưa đo trên máy thật.

### 10.3 Độ phức tạp vượt nhu cầu

Có 22 ADR, khoảng 817 commit trong khoảng 18 ngày, hơn chục dịch vụ Docker (Keycloak, APISIX, PostgreSQL, PostgREST, Flowable, SeaweedFS, OpenBao, Ollama, asr, tts, mcp, Nguồn quốc gia), cho 4 thủ tục. Nhiều bộ phận có mặt vì chủ đề OLP (RAG 2023, low-code 2024, dữ liệu liên kết 2025) hoặc để gây ấn tượng khi demo (nhân vật 3D, MCP, Khách, gói ký số liên tỉnh, Nguồn quốc gia mô phỏng), không vì người dân hay cán bộ phường cần.

Hệ quả thực tế, và đúng là điều đang xảy ra: chính người làm ra cũng không còn nắm được hệ thống. Tài liệu rất dày nhưng đã lệch mã ở vài chỗ (mục 11). Mỗi thay đổi về luồng phải sửa ở hai nơi (mục 9.5). Mỗi bộ phận mô phỏng (CA, Nguồn quốc gia, publishers) là một thứ phải giải thích với giám khảo.

### 10.4 Điểm mạnh thật (công bằng)

- **Trả lời có căn cứ và biết từ chối.** Máy kiểm trích dẫn và con số, không đạt thì không trả lời. Đây là cách làm đúng cho AI trong dịch vụ công.
- **Không đoán phường.** Ánh xạ địa giới chạy trước AI, giải đúng nỗi đau sau sáp nhập.
- **AI không quyết định.** Chỉ ghi chú, mọi quyết định là của người đúng vai, đúng phường; quyền được kiểm ở BFF trên từng việc, cộng RLS ở cơ sở dữ liệu.
- **Luật theo ngày hiệu lực.** Xử lý được tình huống có thật: Luật Hộ tịch 2026 có trong kho nhưng chưa có hiệu lực.
- **Chạy tại chỗ toàn bộ**, kể cả AI và giọng nói, không gửi câu hỏi của người dân ra ngoài. Toàn bộ bằng phần mềm nguồn mở, cài bằng một lệnh.
- **Minh bạch nguồn dữ liệu** (`/nguon`, nguồn và mức kiểm từng khẳng định) và tự ghi hạn chế rất thật thà trong README.
- **Có kiểm thử** cho phần lớn luật nghiệp vụ dưới dạng hàm thuần.

### 10.5 Vậy nên định vị dự án thế nào

Câu trả lời trung thực cho "sao không dùng Cổng Dịch vụ công và VNeID": **không nên thay, và VNeGov không thay được.** Định vị hợp lý là:

1. **Bài dự thi chứng minh năng lực tự chủ công nghệ**: dựng được một nền tảng một cửa đầy đủ chuỗi chỉ bằng phần mềm nguồn mở, chạy tại chỗ, không phụ thuộc nhà cung cấp. Đó đúng là đề bài OLP.
2. **Nguyên mẫu các ý tưởng có thể ghép vào hệ thống thật**: trợ lý có kiểm căn cứ và chuyển cán bộ; tra phường cũ → mới; luật theo ngày hiệu lực; bảng tác động khi luật đổi; AI đọc văn bản quy trình để dựng luồng.
3. **Nếu muốn đi xa hơn demo** (đây là gợi ý, chưa ai làm): đăng nhập qua VNeID thay cho tài khoản thử; lấy danh mục thủ tục từ Cơ sở dữ liệu quốc gia về thủ tục hành chính thay cho tự soạn; đẩy hồ sơ sang hệ thống giải quyết thủ tục của tỉnh thay cho tự chạy Flowable; dùng chứng thư số thật của cơ quan. Lúc đó phần còn lại của VNeGov là **lớp trợ lý và lớp soạn thủ tục** đặt trước hệ thống chính thức, và đó mới là phần có khả năng được dùng.

Khi giám khảo hỏi, nói rõ hai câu: "chúng tôi không thay Cổng Dịch vụ công" và "đây là những gì nguồn mở làm được, và đây là những chỗ chúng tôi biết là còn mô phỏng". Câu thứ hai mạnh hơn khi đi kèm danh sách hạn chế mà README đã có.

---

## 11. Chỗ tài liệu lệch mã (gợi ý sửa, chưa sửa)

| Ở đâu | Tài liệu nói | Mã làm |
|---|---|---|
| `README.md` dòng 424 | "Giấy chưa có chữ ký số (PAdES)" | Giấy được ký PAdES hai chữ ký (`app/server/docSigning.js`, `issuing.js`); không có chữ ký thì không cấp |
| `README.md` mục Tầng 2 (Nộp hồ sơ) | `noi-cu-tru` vào hàng việc phường nơi cư trú | Người dân tự chọn phường bất kỳ; chỉ kiểm phường tồn tại |
| `README.md` hạn chế người cao tuổi | Tiến độ theo bước của chi tiết hồ sơ do lát sau làm | `components/elderly/MineFlow.js` đã hiện `StepPath` |
| `docs/architecture.md` dòng 306 | 13 tuyến `designerAny` | 14 tuyến (thêm `GET /api/packages/versions`; `roles.test.js` có nó) |
| `docs/architecture.md` dòng 96 | `POST /public/transcribe` là tuyến của người dân | Không trang nào gọi; web chỉ dùng WebSocket |
| `docs/architecture.md` (sổ ghi) | `verify_ledger`, `verify_package_ledger` như cơ chế kiểm | Không có tuyến hay giao diện nào gọi, chỉ test và script |

Ngoài ra: tệp `SaBan.js` và `sabanScene.js` mà phiên làm việc trước tạo chưa từng được commit; trên `main`, "sa bàn" chỉ còn là tên thiết kế của trang `/`.

---

## 12. Nguồn bên ngoài đã dùng

Chỉ dùng cho mục 10.1, đọc qua kết quả tìm kiếm, chưa đọc toàn văn:

- [Bộ Công an chính thức quản lý, vận hành Cổng Dịch vụ công quốc gia (luatvietnam.vn)](https://luatvietnam.vn/tin-van-ban-moi/bo-cong-an-chinh-thuc-quan-ly-van-hanh-cong-dich-vu-cong-quoc-gia-186-111224-article.html)
- [Từ 1/7 cung cấp dịch vụ công trực tuyến toàn trình là yêu cầu bắt buộc (baophapluat.vn)](https://doanhnhan.baophapluat.vn/tu-1-7-cung-cap-dich-vu-cong-truc-tuyen-toan-trinh-la-yeu-cau-bat-buoc-8f3fd541.html)
- [Nghị định 301/2026/NĐ-CP (datafiles.chinhphu.vn)](https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/7/301_2026_nd-cp_30072026_3-signed.signed.pdf)
- [Thủ tục liên thông điện tử khai sinh, thường trú, BHYT, căn cước cho trẻ dưới 6 tuổi (lsvn.vn)](https://lsvn.vn/thu-tuc-lien-thong-dien-tu-dang-ky-khai-sinh-dang-ky-thuong-tru-cap-the-bhyt-cap-the-can-cuoc-cho-tre-em-duoi-6-tuoi-a177494.html)
- [TP.HCM thực hiện khai sinh, khai tử trên môi trường số (daibieunhandan.vn)](https://daibieunhandan.vn/tp-ho-chi-minh-thuc-hien-khai-sinh-khai-tu-va-cac-thu-tuc-lien-quan-tren-moi-truong-so-10428860.html)
- [Hà Nội triển khai trợ lý ảo trên iHanoi (vneconomy.vn)](https://vneconomy.vn/techconnect/ha-noi-trien-khai-tro-ly-ao-va-tong-dai-ai-cong-an-tren-ung-dung-ihanoi.htm)
- [Đồng Tháp đưa trợ lý ảo AI vào giải quyết thủ tục hành chính (thanhtra.com.vn)](https://thanhtra.com.vn/xay-dung-dang-818A7B3ED/dong-thap-dua-tro-ly-ao-ai-vao-giai-quyet-thu-tuc-hanh-chinh-02399310f.html)
- [Cục Thuế triển khai Chatbot AI (vov.vn)](https://vov.vn/kinh-te/cuc-thue-trien-khai-chatbot-ai-ho-tro-tra-cuu-chinh-sach-phap-luat-thue-post1341541.vov)
- [Chatbot AI sẽ đóng vai trò như một cán bộ số (vneconomy.vn)](https://vneconomy.vn/techconnect/chatbot-ai-se-dong-vai-tro-nhu-mot-can-bo-so-trong-dich-vu-cong-truc-tuyen.htm)
