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
# Thiết kế: chuyển VNeGov sang luồng mới (trợ lý chuẩn bị hồ sơ và vòng trả lời của Sở)

Ngày: 13/11/2026. Trạng thái: chờ duyệt.

Tài liệu nền: `docs/bao-cao-nghiep-vu-va-phan-bien.md` (hiện trạng và phản biện), bộ màn hình đã chốt `.superpowers/brainstorm/104678-1794540622/content/screens-v1.html` (13 màn), video ý tưởng `VNeGov-thiet-ke-luong-moi.mp4`.

## 1. Vì sao đổi

Bản hiện tại làm lại việc mà Cổng Dịch vụ công và VNeID đã làm: nộp hồ sơ, ba vai xử lý ở phường, ký và cấp giấy. Phần đó không thể vận hành thật (người dân không có tài khoản, giấy ký bằng CA mô phỏng) và làm loãng phần có giá trị nhất: trợ lý trả lời có căn cứ, dữ liệu thủ tục JSON-LD, và kho điều luật theo thời gian.

Luồng mới đặt VNeGov **trước** Cổng Dịch vụ công, không thay nó:

- Người dân và cán bộ xã hỏi, được trả lời kèm điều luật, chụp giấy tờ của mình để biết còn thiếu gì, mang về một **phiếu chuẩn bị** rồi sang Cổng Dịch vụ công hoặc tới quầy.
- Câu nào trợ lý không có căn cứ thì đi vào **vòng trả lời của Sở**: Chuyên viên Sở soạn, Lãnh đạo Sở duyệt. Câu trả lời đã duyệt trả về người hỏi và thành một mục tri thức JSON-LD, nên người sau hỏi được trả lời ngay.
- Lãnh đạo Sở có **bảng điều hành**: người dân hỏi gì nhiều, thủ tục nào thiếu quy tắc, luật sắp đổi ảnh hưởng tới đâu.

Thước đo thành công: giám khảo thấy được một vòng khép kín người dân hỏi, Sở trả lời, tri thức tăng lên, người sau được trả lời tự động. Repo vẫn giữ đủ 50 điểm PoF và đề bài vẫn đạt đủ Tầng 1 (định danh, cổng API, dữ liệu có cấu trúc và phi cấu trúc, workflow) cùng ứng dụng có LLM, RAG và JSON-LD.

## 2. Mục tiêu, không làm, và phản mục tiêu

**Mục tiêu**

1. Hỏi đáp trả lời bằng **khối giao diện** (dải số liệu, danh sách giấy tờ, các bước, bảng, căn cứ, hàng nút hành động), tự hỏi lại khi thiếu thông tin. Không chỉ trả chữ.
2. Đọc giấy tờ từ ảnh hoặc PDF: nhận loại giấy, lấy các trường, **khoanh vùng trên ảnh** chỗ lấy từng giá trị, người dân xác nhận hoặc sửa từng ô.
3. Phiếu chuẩn bị tự tích theo giấy đã xác nhận, ghi rõ giấy "có thể cần" khi nào cần, có tờ khai điền sẵn, có mã và QR để mở lại.
4. Hỏi cán bộ không cần tài khoản: mã theo dõi, tiến độ, chuyên viên hỏi thêm được, câu trả lời mang dấu đã được Lãnh đạo Sở duyệt.
5. Vòng trả lời của Sở chạy trên Flowable với hai vai, có kiểm bốn mắt (người duyệt khác người soạn).
6. Kho tri thức: mỗi câu trả lời đã duyệt có URI `/id/hoi-dap/<mã>`, có JSON-LD, ghi sổ chỉ thêm, đi vào RAG, tự gắn cờ khi điều luật nó trích sắp hết hiệu lực.
7. RAG đi theo liên kết JSON-LD một bước (thủ tục, điều luật, mục tri thức) và lọc theo hiệu lực.
8. Xưởng thủ tục và quy tắc: hai tab, quy tắc "nếu, thì" có đoạn trích nguyên văn, thử hoàn cảnh ngay tại chỗ.
9. Bảng điều hành có bảng tác động khi luật đổi và nút đối soát sổ.
10. Giao diện theo các màn đã chốt, có `DESIGN.md` viết trước.

**Không làm**

- Nộp hồ sơ, xử lý hồ sơ ở phường, ký số, cấp giấy, thu hồi, trang kiểm chứng `/v`.
- Tài khoản người dân, tài khoản khách.
- Kho gói, nguồn quốc gia mô phỏng, phát hành bản cập nhật luật ra ngoài.
- Nhân vật 3D.
- Lưu ảnh giấy tờ của người dân dưới bất kỳ hình thức nào.
- Gửi SMS hoặc email báo có câu trả lời (người hỏi tự mở bằng mã).
  *Sửa đổi 2026-11-16:* dòng này vẫn đúng cho việc báo có câu trả lời của Hỏi cán bộ. Riêng phiếu chuẩn bị thì được gửi vào email khi chính người dân yêu cầu, theo [spec phiếu việc cần làm](2026-11-16-phieu-viec-can-lam-design.md) mục 6.6; địa chỉ không được lưu ở VNeGov.
  *Sửa đổi 2026-11-16:* theo yêu cầu của người dân, Hỏi cán bộ nay có thể báo qua email về câu hỏi đó (đã nhận, Sở hỏi thêm, nhắc, đã có câu trả lời, Sở đã đóng câu hỏi), khi người dân tự để lại địa chỉ và máy chủ có SMTP. Địa chỉ nằm một cột ở câu hỏi, bị xoá khi câu hỏi đóng, và cán bộ không bao giờ thấy nó. Chi tiết trong [spec làm rõ với người dân](2026-11-16-lam-ro-voi-nguoi-dan-design.md) mục 6.6.

**Phản mục tiêu** (làm xong mà dính một điều dưới đây là hỏng)

- Một con số (lệ phí, thời hạn, số ngày) hiện ra mà không truy về được dữ liệu thủ tục hoặc đoạn luật.
- Khung khoanh vùng chỉ vào chỗ không chứa giá trị nó nói.
- Ảnh hoặc giá trị đọc từ ảnh (họ tên, số giấy tờ) nằm lại trong cơ sở dữ liệu, kho tệp, nhật ký hay chỉ mục RAG.
- Phiếu chuẩn bị bị hiểu là hồ sơ đã nộp.
- Một người tự soạn rồi tự duyệt câu trả lời hoặc quy tắc.
- Repo còn code chết của luồng cũ để giám khảo đọc thấy.

## 3. Ràng buộc

- Mọi quy tắc trong `CLAUDE.md` và `CONTRIBUTING.md`: header Apache-2.0, `reuse lint`, ranh giới `web/` và `server/`, mỗi thay đổi code đi nhánh, PR rồi merge commit, `CHANGELOG.md` ghi dưới `[Unreleased]`, thêm hoặc bỏ phụ thuộc thì sửa `COPYRIGHT.md` và mục "Giấy phép" của README trong cùng thay đổi, công nghệ mới có ADR.
- Cấu hình chỉ qua `.env` hoặc biến môi trường, có mặc định hợp lý; `./scripts/init-env.sh && docker compose up -d` vẫn chạy trên máy sạch, `./scripts/smoke.sh` vẫn kiểm được.
- Chạy được trên ARM64 (GX10, ADR 0011) và trên máy không có GPU (`compose.no-llm.yml`, `compose.no-voice.yml` vẫn dùng được).
- Thư viện mới phải có giấy phép OSI tương thích Apache-2.0.
- Thêm, bỏ hoặc nâng phụ thuộc (gói npm, image Docker, mô hình) là điểm dừng phải hỏi người dùng: kế hoạch nêu tên và phiên bản cụ thể, hỏi một lần trước khi cài.
- Dữ liệu minh hoạ dùng giấy tờ mẫu do đội tự in, không dùng giấy tờ thật của ai.
- Bản đang chạy ở `olp.hutech.online` giữ nguyên tới khi xong đợt 1.

## 4. Cách làm đã chọn

Ba hướng đã cân nhắc:

| Hướng | Được | Mất |
|---|---|---|
| **A. Xoá trước, xây theo đợt trong repo hiện tại** (đã chọn) | Repo sạch sớm, mỗi đợt một PR, app chạy được sau mỗi đợt, tận dụng toàn bộ hạ tầng và trợ lý đang có | Trên nhánh, tính năng cũ mất trước khi tính năng mới xong |
| B. Xây song song sau cờ môi trường, xoá cũ sau cùng | Bản demo ít rủi ro | Code gấp đôi lâu dài, test và lint rối, dễ sót code chết |
| C. Viết lại toàn bộ web, giữ server và DB | Giao diện sạch nhất | Làm lại `/id`, Đồ thị, Nguồn vốn đang ổn; rủi ro lớn nhất |

Người dùng chọn A.

Không cắt phạm vi vì thời gian (người dùng: "làm hết", không đặt hạn). Vì chỉ có một PR ở cuối, `main` không bao giờ ở trạng thái đã xoá luồng cũ mà chưa có luồng mới. Cả năm đợt nằm trên một nhánh, mỗi đợt là một hoặc vài commit. Theo yêu cầu của người dùng, bộ test chỉ chạy một lần khi xong hết (không chạy giữa chừng), rồi chạy `/gate`, push, mở một PR vào `main`, merge, sau đó mở PR `main` sang `prod` để triển khai (merge vào `prod` tự chạy `.github/workflows/deploy.yml`; không chạy `deploy-prod.sh` bằng tay). Thứ tự đợt:

- **Đợt 0, dọn và nền móng.** Xoá luồng cũ (mục 5), đổi vai trong Keycloak, viết `DESIGN.md`, dựng khung giao diện mới.
- **Đợt 1, người dân.** Khối trả lời và hỏi lại, đọc giấy tờ có khoanh vùng, phiếu chuẩn bị, chế độ chữ lớn, trang thủ tục mới, hỏi cán bộ và theo dõi bằng mã.
- **Đợt 2, vòng trả lời của Sở.** Hai BPMN trên Flowable, hàng việc, soạn trả lời, duyệt, kho tri thức, sổ ghi, đưa mục tri thức vào RAG.
- **Đợt 3, quy tắc và điều hành.** Tab quy tắc của Xưởng có duyệt, bảng điều hành, bảng tác động khi luật đổi, đối soát sổ, RAG theo liên kết, đánh giá mô hình 4B so với 8B.
- **Đợt 4, tài liệu.** README, `docs/architecture.md`, ADR, CHANGELOG, COPYRIGHT, kịch bản demo, e2e.

## 5. Bỏ gì, giữ gì

### 5.1 Bỏ hẳn (code, test, route, bảng, script, compose, tài liệu hướng dẫn liên quan)

- Nộp và xử lý hồ sơ: `routes/requests.js`, `routes/tasks.js`, `flow.js`, `instance.js`, `progress.js`, `deadlines.js`, `workHours.js`, `notes.js` (AI ghi chú cho công chức), `forms.js` phần nộp, `guards.js` phần luồng, trang `/ho-so`, `/can-bo`, các thành phần `StepPath`, `DeadlineClock`, `SignatureBlock`, `Documents`.
- Ký, cấp và thu hồi giấy: `documents.js`, `issuing.js`, `pades.js`, `padesVerify.js`, `pki.js`, `crl.js`, `trust.js`, `docSigning.js`, `testPki.js`, `legalPdf.js`, `routes/documents.js`, `routes/pki.js`, trang `/v`, `scripts/thu-hoi.sh`.
- Yêu cầu hỗ trợ cũ (`support.js`, `routes/support.js`, `SupportBar`, `api.support_requests`, gọi lại qua số điện thoại): gộp vào Hỏi cán bộ (mục 6.4), không giữ kênh thứ hai và không lưu số điện thoại. Bảng `api.referred_questions` được thay bằng bảng câu hỏi của vòng trả lời. Nút "Gọi cán bộ hỗ trợ" ở chế độ chữ lớn mở Hỏi cán bộ bằng giọng nói.
- Khách: `guests.js`, `routes/guest.js`, `scripts/upgrade-guest.sh`, nhóm `khach`.
- Kho gói và nguồn quốc gia: `package.js`, `packageStore.js`, `layers.js`, `tar.js`, `kyGoiNgoai.js`, `nationalSource.js`, `releaseRequest.js`, `routes/packages.js`, trang `/kho`, `compose.source.yml`, `compose.instance.yml`, `compose.ngoai.yml`, `scripts/init-instance.sh`, `goc-ngoai.sh`, `ky-goi-ngoai.sh`, `test-federation.sh`, `app/data/national/`.
- Trang Cập nhật luật và phần phát hành: `lawUpdates.js`, `lawUpdateJobs.js`, `routes/lawUpdates.js`, trang `/cap-nhat-luat`. Phần còn dùng được (bảng tác động trong `lawImpact.js`, ghép điều cũ sang điều mới trong `lawMapping.js`, kiểm trích nguyên văn) giữ lại và dùng cho mục tri thức và quy tắc.
- Nhân vật 3D: `components/Character.js`, `lib/characterScene.js`, mô hình Rocketbox và phụ thuộc chỉ phục vụ nó.
- Trong Xưởng: trình sửa luồng, Chạy thử (`flowSim.js` bên web), giấy mẫu, bản đồ phường, sinh BPMN theo từng thủ tục.
- Các trường `x:flow`, `x:xacMinh` (luồng nội bộ, chỉ BPMN đọc) bỏ khỏi dữ liệu và schema, cùng kiểu đọc tài liệu `flow` của Xưởng. Các bước người dân thấy (khối "Các bước giải quyết") lấy từ trường mới `x:steps`: danh sách `{title, note?}` chỉ để hiển thị, Sở sửa như một danh sách thường ở tab Thông tin thủ tục, giá trị ban đầu viết tay trong tệp dữ liệu của bốn thủ tục.

Danh sách trên lấy từ đọc tên tệp và báo cáo hiện trạng. Kế hoạch triển khai phải kiểm từng tệp bằng tìm lời gọi (import, route, script, compose) trước khi xoá, và giữ lại tệp nào còn được phần giữ lại dùng. Bảng và migration SQL của phần bị bỏ thì xoá khỏi `app/sql` (và `app/sql/tests`); vì đây là bản dự thi, không cần migration chuyển dữ liệu cũ (cơ sở dữ liệu dựng lại từ đầu bằng `init`).

Các ADR bị thay (0013 gói thủ tục mở, 0015 ký PAdES, 0017 và 0022 nhân vật 3D, 0019 yêu cầu phát hành có chữ ký, phần liên quan của 0010) giữ tệp, đổi trạng thái thành "Đã thay bởi ADR mới" kèm một dòng lý do, theo thông lệ ADR.

### 5.2 Giữ và dùng lại

- Tìm địa danh trước khi gọi AI (`areas.js`, `crosswalk.js`), bảng phường cũ và mới.
- Trợ lý (`assistant.js`, `rag.js`, `llmQueue.js`), kiểm trích dẫn và kiểm con số.
- Kho điều luật theo thời gian (`lawTime.js`, `asOf.js`), `/id`, Đồ thị, Nguồn, JSON-LD (`ld.js`, `jsonItems.js`).
- Nói và đọc to (`speech.js`, `speechToken.js`, `tts.js`, `voice.js`, `routes/voice.js`, `MicButton`, `ReadAloud`), kể cả bước nghe lại trước khi phát.
- Đọc tài liệu cho Xưởng (`docReader.js`, `docText.js`, `readerChecks.js`, `readerLlm.js`), Tra mã (`catalog.js`, `snapshots.js`).
- Truy cập AI qua MCP (`mcpAccess.js`, `mcpEvents.js`, `routes/mcp.js`, `mcp/`), chuyển cho Lãnh đạo Sở.
- Hạ tầng Tầng 1 giữ nguyên: Keycloak, APISIX, PostgreSQL với pgvector và PostgREST, Flowable, SeaweedFS, OpenBao.

### 5.3 Hạ tầng sau khi bỏ: việc mới cho từng dịch vụ

Khi bỏ hồ sơ và gói, ba dịch vụ mất việc cũ. Quyết định (của người thiết kế, chưa hỏi người dùng):

- **Flowable** chạy hai quy trình cố định, triển khai lúc khởi động: `vong-tra-loi` và `duyet-ban-thao` (mục 7).
- **SeaweedFS** giữ dữ liệu phi cấu trúc của Sở: tệp văn bản gốc Sở tải lên ở "Đọc từ tài liệu" (hiện đọc xong là bỏ) và mẫu tờ khai trống. Repo chưa có PDF văn bản luật nên không đưa vào phạm vi. Mỗi tệp ghi băm SHA-256 và được trích từ bản ghi tương ứng. Ảnh của người dân **không bao giờ** vào đây.
- **OpenBao** giữ các bí mật của ứng dụng ở `kv/app` (bí mật client BFF, khoá S3 của SeaweedFS, bí mật client dùng cho tài khoản MCP). Bỏ phần PKI, transit, gốc tin cậy, liên bang và thu hồi trong `platform/openbao`. Mã phiếu và mã theo dõi sinh ngẫu nhiên bằng `crypto.randomBytes`, không cần khoá.

## 6. Phía người dân (không đăng nhập)

### 6.1 Hỏi đáp trả lời bằng khối

Trình tự xử lý một câu hỏi giữ năm bước hiện có (tìm địa danh, truy xuất, AI trả lời qua công cụ, máy kiểm, chuyển cán bộ nếu không đạt), đổi phần AI trả về và phần hiển thị:

- **AI chọn khối, máy chủ đổ nội dung.** Công cụ `answer` trả về văn bản ngắn có trích dẫn như hiện nay, cộng với `serviceCode` (máy chủ vẫn tự suy từ trích dẫn, không tin AI) và danh sách khối muốn hiện. Mọi số liệu trong khối (lệ phí, thời hạn, giá trị sử dụng, nơi nộp, danh sách giấy tờ, các bước) do máy chủ lấy từ JSON-LD của thủ tục và từ quy tắc đã duyệt, kèm trích dẫn của chính trường dữ liệu đó. AI không viết số vào khối.
- **Các loại khối:** dải số liệu chính, danh sách giấy tờ (đánh dấu bắt buộc, có điều kiện), các bước giải quyết, bảng (ví dụ phường cũ sang phường mới, so sánh hai thủ tục), căn cứ (đoạn trích, phần được dùng tô sáng), chọn lựa để hỏi lại, hàng nút hành động, nhãn địa danh ("Bến Nghé nay thuộc Phường Sài Gòn").
- **Hàng nút hành động** do máy chủ quyết định theo ngữ cảnh: Tính hồ sơ của tôi (khi có thủ tục), Tải giấy tờ, Mở trên Cổng Dịch vụ công (liên kết lấy từ dữ liệu thủ tục), Đọc to, Hỏi cán bộ.
- **Hỏi lại có hai nguồn.** (1) Từ quy tắc: khi đã xác định thủ tục mà quy tắc của nó cần một sự kiện chưa biết (ví dụ "đã từng kết hôn chưa"), máy chủ tự hỏi với các lựa chọn lấy từ quy tắc, không gọi AI. (2) Từ AI: công cụ `hoi_lai` với 2 đến 4 lựa chọn khi câu hỏi mơ hồ. Tối đa 2 vòng hỏi lại cho một câu; quá thì trả lời với giả định đã nêu rõ hoặc chuyển cán bộ.
  *Sửa đổi 2026-11-13 (Task 30, đánh giá trợ lý):* AI được gọi trước chỉ với `answer`; chỉ khi câu trả lời đó không qua máy kiểm thì gọi lần hai với `answer` và `hoi_lai`, và lần hai chỉ được hỏi lại (một câu trả lời ở lần hai thành không có căn cứ). Đưa `hoi_lai` ngay lần đầu làm mô hình 4B hỏi lại cả câu đã rõ và bỏ mã thủ tục khỏi trích dẫn.
- **Máy kiểm** giữ nguyên: trích dẫn phải thuộc đoạn đã truy xuất, con số trong văn bản phải có trong đoạn được trích. Không đạt thì không hiện câu trả lời và mời "Hỏi cán bộ" (mục 6.4), không còn ghi lặng vào một bảng không ai đọc.
- Trang web hiện khối theo hai bố cục đã chốt (màn 2): xếp dọc trên điện thoại, chia cột với căn cứ bên phải trên màn rộng.

### 6.2 Đọc giấy tờ có khoanh vùng

- Người dân tải ảnh (JPEG, PNG, HEIC nếu trình duyệt chuyển được) hoặc PDF, tối đa 2 trang một lần đọc và vài tệp một phiên; giới hạn cụ thể đặt bằng biến môi trường có mặc định.
- **OCR** trả về từng dòng chữ kèm khung toạ độ. PDF có lớp chữ thì lấy chữ và toạ độ trực tiếp; PDF quét thì đổi trang thành ảnh rồi OCR.
- **Danh mục loại giấy:** `documentsRequired` hiện là chữ tự do, nên thêm một danh mục loại giấy trong `app/data/` (mã loại, tên, các trường cần đọc) và cho mỗi dòng `documentsRequired` một mã loại. Phạm vi demo: căn cước, quyết định hoặc bản án ly hôn, giấy chứng tử, giấy khai sinh, giấy chứng nhận kết hôn, giấy xác nhận cư trú.
- **Giấy mẫu:** bộ đánh giá OCR, test riêng tư và e2e dùng ảnh mẫu do repo tự sinh (dựng từ HTML, in chữ "MẪU", tên và số giả, không mô phỏng chi tiết bảo an của giấy thật). Giấy in thật của đội chỉ dùng khi demo trực tiếp.
- **AI chỉ chọn dòng.** LLM nhận danh sách dòng đã đánh số và danh sách loại giấy có trong quy tắc của thủ tục đang xét (hoặc mọi loại giấy trong danh mục nếu chưa có thủ tục). LLM trả về loại giấy và với mỗi trường thì số thứ tự dòng chứa giá trị cùng giá trị. Máy chủ kiểm giá trị có thật trong dòng đó; không khớp thì bỏ trường. Khung đỏ vẽ từ toạ độ của dòng, nên khung không thể chỉ sai chỗ giá trị.
- Màn đọc (màn 3) hỏi xác nhận loại giấy trước, rồi liệt kê từng trường có số trùng với khung trên ảnh, mỗi trường có Sửa. Bấm "Xác nhận, thêm vào phiếu" thì giấy đó được tính là đã có.
- **Riêng tư:** ảnh và chữ OCR chỉ nằm trong bộ nhớ của lần gọi, không ghi đĩa, không vào SeaweedFS, không vào nhật ký (nhật ký chỉ ghi loại giấy, số trường, thời gian xử lý), không vào chỉ mục RAG. Giá trị đọc được trả về trình duyệt và chỉ nằm trong `sessionStorage` của phiên đó. Màn đọc ghi rõ điều này.
- Ứng viên OCR: RapidOCR (chạy mô hình PP-OCR của PaddleOCR trên onnxruntime, Apache-2.0; chọn thay PaddleOCR gốc vì `paddlepaddle` 3.3.1 không có bản ARM64 trên PyPI, còn onnxruntime đã chạy được trên GX10) và Tesseract (Apache-2.0, gói `vie`). Dịch vụ OCR nhận cả ảnh lẫn PDF, đổi trang PDF thành ảnh bằng `pypdfium2`. Chạy như một dịch vụ riêng trong compose, giống `asr` và `tts`, có cờ tắt (`compose.no-ocr.yml` hoặc tương đương) để máy yếu vẫn chạy được phần còn lại. Chọn bằng một bộ đánh giá nhỏ trên giấy mẫu tự in (độ đúng của trường, thời gian trên ARM64); kết quả và lựa chọn ghi trong ADR mới. **Đã chọn Tesseract, xem [ADR 0023](../adr/0023-ocr-khoanh-vung.md):** RapidOCR bị bỏ vì làm rơi dấu chồng tiếng Việt và không còn biến `OCR_ENGINE`.

### 6.3 Phiếu chuẩn bị

- Máy chủ tính phiếu từ: thủ tục, phường (suy từ địa danh), các sự kiện hoàn cảnh đã trả lời, và các giấy đã xác nhận. Danh sách giấy lấy từ `documentsRequired` của thủ tục cộng các quy tắc đã duyệt (mục 8).
- Mỗi dòng có trạng thái: đã có (ghi "đọc từ ảnh N"), chưa có, có thể cần (kèm điều kiện, ví dụ "chỉ cần khi cán bộ không khai thác được cơ sở dữ liệu dân cư"). Vòng tròn tiến độ đếm giấy bắt buộc.
- Bên cạnh: lệ phí (kèm miễn giảm), thời hạn, nơi nộp, giá trị sử dụng, mỗi số có trích dẫn.
- **Tờ khai điền sẵn:** trình duyệt gửi giá trị đã xác nhận lên một route sinh PDF tờ khai từ mẫu (dùng `pdf-lib` đã có), trả tệp về ngay, không lưu. Thủ tục 1.004873 dùng bố cục đúng mẫu tờ khai chính thức của nó; thủ tục chưa có mẫu thì sinh tờ khai chung từ `x:fields`, tiêu đề ghi rõ "Bản nháp, chép sang mẫu chính thức khi nộp".
- **Mã phiếu và QR:** phiếu được lưu ở máy chủ để mở lại bằng mã (dạng `PCB-XXXX-XX`, sinh ngẫu nhiên, khó đoán). Bản lưu chỉ chứa thủ tục, phường, sự kiện hoàn cảnh, trạng thái từng dòng và nhãn nguồn ("ảnh 1"), **không** chứa họ tên, số giấy tờ hay giá trị đọc từ ảnh. Phiếu tự xoá sau một thời hạn đặt bằng biến môi trường (mặc định 30 ngày).
- Phiếu ghi rõ "chỉ để chuẩn bị, không thay hồ sơ nộp". Nút chính là "Nộp trên Cổng Dịch vụ công".
  *Sửa đổi 2026-11-16:* phiếu có một mã và được cập nhật tại chỗ thay vì lập lại mã mỗi lần giấy đổi; người dân tự đánh dấu "Tôi có sẵn" cho giấy chưa chụp; phiếu nêu một "Việc tiếp theo" với nút chính của bước đó (nút "Nộp trên Cổng Dịch vụ công" là nút chính chỉ khi đã đủ giấy); cảnh báo từ các giấy đã xác nhận (không lưu giá trị) hiện trên phiếu. Chi tiết trong [spec phiếu việc cần làm](2026-11-16-phieu-viec-can-lam-design.md) mục 6.1 đến 6.5.

### 6.4 Hỏi cán bộ và theo dõi bằng mã

- Bấm Hỏi cán bộ thì câu hỏi (kèm ngữ cảnh: thủ tục, phường, sự kiện hoàn cảnh, lý do trợ lý không trả lời) tạo một yêu cầu mới, khởi động một tiến trình `vong-tra-loi` trên Flowable, trả về mã theo dõi dạng `HD-XXXX-XX`. Người hỏi không cần tài khoản, không phải để lại số điện thoại.
- Trang theo dõi (màn 5) hiện các bước: đã gửi, Chuyên viên Sở đang soạn (kèm hạn dự kiến), Lãnh đạo Sở duyệt, đã trả lời. Khi chuyên viên hỏi thêm, câu hỏi hiện ở đây và người hỏi trả lời ngay trong trang.
- Câu trả lời mang dấu "Đã được Lãnh đạo Sở duyệt", có căn cứ, đọc to được, và có nút Tính hồ sơ nếu gắn thủ tục.
- *Sửa đổi 2026-11-16:* trang theo dõi nay hiện khung "ai đang giữ việc", năm bước tiến độ (có "Làm rõ" khi câu hỏi đã vào chặng đó), cả cuộc trao đổi với Sở, người dân trả lời bằng nút chọn hoặc gõ, ô nhận email và danh sách mã gần đây. Chi tiết trong [spec làm rõ với người dân](2026-11-16-lam-ro-voi-nguoi-dan-design.md) mục 6.4 và 6.5; giao diện ở `DESIGN.md`.
- Người gửi được giới hạn tần suất như `/public/ask`. Nội dung câu hỏi có thể chứa thông tin cá nhân người dân tự gõ; trang hỏi nhắc không ghi số giấy tờ, và khi thành mục tri thức thì chỉ giữ câu hỏi đã được chuyên viên viết lại ở dạng chung.

### 6.5 Chế độ chữ lớn

Thay chế độ người cao tuổi hiện có. Mỗi màn một việc, nút cao tối thiểu 64px, micro ở giữa, tự đọc to, các khối trả lời xếp từng khối một (màn 6). Dùng lại `ElderlyContext` nếu phù hợp, đổi tên theo nghĩa mới.

### 6.6 Trang thủ tục

`/thu-tuc/<mã>` (màn 7) dựng từ JSON-LD: số liệu chính, giấy tờ (có nhánh điều kiện từ quy tắc), các bước giải quyết dạng chữ, căn cứ, khung "Dữ liệu mở" chỉ cách lấy JSON-LD. Nút chính "Tính hồ sơ của tôi". Bỏ mọi nút nộp.

## 7. Vòng trả lời của Sở (đăng nhập)

### 7.1 Vai trò

- Realm Keycloak chỉ còn hai vai nghiệp vụ: `chuyen-vien-so` và `lanh-dao-so`, cộng `mcp-khach` khi bật MCP. Bỏ `citizen`, `mot-cua`, `cong-chuc`, `lanh-dao`, `designer`, `designer-bo`, nhóm `khach`.
- Tài khoản thử: ít nhất hai Chuyên viên Sở và một Lãnh đạo Sở (để demo bốn mắt và phân việc), mật khẩu vẫn là `DEMO_USER_PASSWORD`.
- Quyền: Chuyên viên Sở dùng Hàng việc, Kho tri thức (đọc, soạn bản cập nhật), Xưởng (soạn), Điều hành (xem). Lãnh đạo Sở dùng Chờ duyệt, Kho tri thức, Xưởng (xem), Điều hành, Truy cập AI.
- Không viết script nâng cấp vai cho bản đang chạy. Prod được dựng lại từ đầu (người dùng chọn): khi deploy, xoá volume cơ sở dữ liệu và realm trên GX10 rồi init lại theo luồng mới. Mất quyền MCP, tài khoản và chỉnh sửa Xưởng hiện có trên prod; quyền MCP cấp lại bằng tay sau deploy. `scripts/upgrade-roles.sh` và các script nâng cấp của luồng cũ bị xoá.

### 7.2 Quy trình `vong-tra-loi`

```text
Mới ──phân loại──► (a) Gắn mục có sẵn ──────────────┐
                   (b) Gộp vào câu đang chờ ─────────┤ (theo câu chính)
                   (c) Soạn trả lời mới ──► Đang soạn ──► Chờ duyệt ──► Duyệt ──► Đã trả lời
                                             ▲   │                  │
                                 người dân   │   └─ Hỏi thêm người dân (chờ, đồng hồ dừng)
                                 trả lời ────┘                      └─ Trả về kèm lý do ──► Đang soạn
```

- **Phân loại** (màn 8): khi mở một câu mới, máy chủ tìm sẵn mục tri thức gần nhất (cùng truy xuất vector) và các câu đang chờ gần giống. (a) Gắn mục có sẵn: người hỏi nhận ngay câu trả lời của mục đó, không cần duyệt lại vì mục đã được duyệt. (b) Gộp: câu này nhận câu trả lời của câu chính khi câu chính được duyệt. (c) Soạn mới.
- **Soạn** (màn 9): AI soạn nháp bằng cùng bộ RAG và cùng máy kiểm của trợ lý, hiện trạng thái kiểm (trích dẫn hợp lệ, con số khớp nguồn) và các đoạn nguồn có tô phần được dùng. Chuyên viên sửa tự do; máy kiểm chạy lại mỗi lần lưu. Chuyên viên viết lại câu hỏi ở dạng chung (không có thông tin cá nhân) để làm tiêu đề mục tri thức. Không trình được khi máy kiểm báo lỗi.
- **Duyệt** (màn 10): Lãnh đạo Sở thấy câu trả lời, trạng thái kiểm, căn cứ còn hiệu lực không, phần chuyên viên đã sửa so với nháp AI, và ba việc sẽ xảy ra khi duyệt. Người duyệt phải khác người soạn; máy chủ chặn, không chỉ giao diện. Trả về bắt buộc ghi lý do.
- **Khi duyệt**, trong một giao dịch: lưu câu trả lời cho mọi câu hỏi gắn với nó, tạo mục tri thức, ghi một dòng sổ, rồi (ngoài giao dịch, chạy nền) cập nhật chỉ mục RAG.
- **Hạn xử lý:** mặc định đặt bằng biến môi trường (ví dụ 2 ngày làm việc), dùng lại phần tính giờ làm việc nếu còn gọn, nếu không thì tính theo ngày lịch cho đơn giản và ghi rõ.
- *Sửa đổi 2026-11-16:* thêm chặng Làm rõ (`lam-ro`, `cho-nguoi-dan`) vào quy trình, vào từ bước phân loại hoặc bước soạn và ra về bước soạn hoặc kết thúc "đóng vì không đủ thông tin"; sơ đồ ở trên không vẽ chặng này. Chi tiết trong [spec làm rõ với người dân](2026-11-16-lam-ro-voi-nguoi-dan-design.md) mục 6.1 và 6.2.
- Tầng nghiệp vụ vẫn nằm trong BFF; Flowable giữ trạng thái và việc của từng người, BFF đọc và hoàn thành việc qua REST như hiện nay.

### 7.3 Quy trình `duyet-ban-thao`

Một quy trình chung cho bản thảo quy tắc, bản thảo thông tin thủ tục và bản cập nhật mục tri thức: Nháp, Chờ duyệt, Duyệt hoặc Trả về kèm lý do. Cùng luật bốn mắt. Duyệt thì bản thảo thành bản đang dùng và ghi sổ.

### 7.4 Kho tri thức

- Mỗi mục: mã `KT-NNNN`, câu hỏi dạng chung, câu trả lời, trích dẫn (URI `/id/law/...` và `/id/service/...`), thủ tục liên quan, người soạn, người duyệt, ngày, trạng thái (đang dùng, gắn cờ, đã thay).
- JSON-LD tại `/id/hoi-dap/KT-NNNN`, kiểu schema.org `Question` với `acceptedAnswer` là `Answer`, cộng các trường riêng theo tiền tố `x:` đang dùng. Có trong Đồ thị.
- **Gắn cờ tự động:** khi một điều luật mục đó trích có ngày hết hiệu lực trong tương lai gần hoặc đã bị thay (dùng `lawTime` và `lawImpact`), mục chuyển sang gắn cờ. Kể từ ngày hiệu lực của luật mới, trợ lý không trích mục đó nữa cho tới khi có bản cập nhật được duyệt.
- **Sổ ghi chỉ thêm:** mọi lần duyệt (câu trả lời, quy tắc, thủ tục, bản cập nhật) ghi một dòng vào sổ chuỗi băm hiện có (ADR 0007), gồm băm của nội dung JSON-LD đã duyệt. Hàm `verify_ledger` có nút gọi ở Bảng điều hành.

## 8. Xưởng thủ tục và quy tắc

- **Tab Thông tin thủ tục:** giữ phần soạn thông tin chung, nơi nộp, giấy tờ, trường tờ khai, căn cứ; giữ Tra mã và Đọc từ tài liệu kiểu `form` (đọc trường tờ khai; tệp gốc lưu vào SeaweedFS, mục 5.3); thêm danh sách `x:steps`. Bỏ cột xem trước khung điện thoại nếu tab quy tắc đã có ô thử; quyết định cuối khi làm `DESIGN.md`.
- **Tab Quy tắc tính hồ sơ** (màn 12): mỗi quy tắc là "NẾU sự kiện là giá trị (và/hoặc ...) THÌ thêm hoặc bỏ giấy tờ, hoặc đổi lệ phí, hoặc thêm ghi chú". Sự kiện là một danh sách khai báo theo thủ tục (tên, câu hỏi hiển thị cho người dân, các lựa chọn), chính là nguồn của hỏi lại ở mục 6.1.
- Mỗi quy tắc bắt buộc có căn cứ: URI điều khoản và đoạn trích; máy kiểm đoạn trích có nguyên văn trong điều khoản (dùng lại phần kiểm của Đọc tài liệu và Cập nhật luật). "AI đề xuất từ điều luật" là tuỳ chọn, mỗi đề xuất vẫn qua máy kiểm và chuyên viên xác nhận.
- Ô "Thử hoàn cảnh" gọi đúng hàm tính phiếu của máy chủ (không chép logic sang web), để kết quả thử và phiếu thật không thể lệch nhau.
- **Phiên bản theo ngày hiệu lực:** bản thảo thủ tục có ngày hiệu lực (mặc định ngày duyệt). Duyệt thì bản JSON-LD được lưu vào `api.service_versions`, nên "Xem như ngày" vẫn trả lời theo đúng phiên bản thủ tục của ngày đó như hiện nay (trước đây phần này dựa vào Kho gói). Bản có ngày hiệu lực trong tương lai được đưa thành bản đang dùng khi tới ngày.
- **Xuất bản tách khỏi gói:** duyệt bản thảo thì máy chủ kiểm (giấy bắt buộc, căn cứ có trong kho điều luật, quy tắc không mâu thuẫn), ghi thẳng vào `api.services` và bảng quy tắc, ghi sổ, rồi cập nhật chỉ mục RAG chạy nền. Không còn đóng gói, ký gói hay sinh BPMN theo thủ tục.
- Quy tắc và sự kiện hoàn cảnh ban đầu nằm trong tệp `app/data/` và được nạp như thủ tục (bỏ qua thủ tục đã sửa ở Xưởng), nên dựng lại cơ sở dữ liệu không mất chúng. Mục tri thức chỉ nằm trong cơ sở dữ liệu; vài mục demo được nạp từ `scripts/seed-demo.py`.
- Ít nhất thủ tục 1.004873 có bộ quy tắc đầy đủ để demo; các thủ tục còn lại có quy tắc trong phạm vi đội kiểm được căn cứ.

## 9. Bảng điều hành

Màn 13. Mọi con số bấm vào ra danh sách nguồn. Gồm: số câu hỏi theo ngày, tỉ lệ trả lời ngay so với chuyển cán bộ, số câu đang chờ và quá hạn, số phiếu chuẩn bị đã lập và tỉ lệ có dùng ảnh, thủ tục được hỏi nhiều nhất, phường hỏi nhiều nhất, thủ tục chưa có quy tắc, ô "Luật thay đổi" (đếm ngược tới ngày hiệu lực, số thủ tục, quy tắc, mục tri thức bị ảnh hưởng, mở ra bảng tác động), và nút đối soát sổ.

Số liệu thống kê lấy từ bảng sự kiện mới, mỗi dòng chỉ có loại sự kiện, thủ tục, phường, thời điểm, kết quả; không lưu nội dung câu hỏi của người dân ở bảng này. Dữ liệu demo sinh bằng `scripts/seed-demo.py` và gắn nhãn minh hoạ.

## 10. RAG theo liên kết

- Kho đoạn gồm: khoản điều luật, thủ tục đang dùng (gồm quy tắc đã duyệt dạng chữ), mô tả địa giới, mục tri thức đang dùng.
- Sau khi truy xuất vector, đi theo liên kết JSON-LD **một bước** từ các đoạn đã chọn: thủ tục sang các điều luật nó trích, điều luật sang các thủ tục và mục tri thức trích nó, mục tri thức sang điều luật và thủ tục của nó. Lọc theo hiệu lực tại ngày đang hỏi ("Xem như ngày"), bỏ trùng, giới hạn tổng số đoạn đưa vào AI.
- Mục tri thức được ưu tiên khi câu hỏi gần giống, vì nó đã được Sở duyệt; khi trích mục tri thức, giao diện ghi "theo trả lời của Sở Tư pháp".
- `scripts/eval-assistant.sh` thêm các câu kiểm có lợi ích của bước đi theo liên kết và của mục tri thức, đo trước và sau.

## 11. Mô hình

Giữ `qwen3:4b-instruct` làm mặc định cho tới khi có số đo. Đánh giá `qwen3:8b` (GX10 đã chạy được) trên cùng bộ câu của `eval-assistant.sh` và bộ đánh giá đọc giấy tờ: độ đúng, tỉ lệ qua máy kiểm, độ trễ. Đổi mặc định chỉ khi 8B tốt hơn rõ và độ trễ vẫn dùng được; tên mô hình là biến môi trường. Kết quả ghi trong ADR (cập nhật 0006 hoặc ADR mới). Mô hình mới là phụ thuộc mới, nên hỏi người dùng trước khi kéo về. Đánh giá mô hình và OCR chạy trên GX10 (người dùng cho phép), vào lúc không có demo, để có số đo ARM64 thật.

## 12. Giao diện

- Viết `DESIGN.md` trước mọi code giao diện, từ bộ 13 màn đã chốt: token (đỏ son `#c81e1e` trên nền trung tính lạnh, chế độ tối), chữ Be Vietnam Pro (đã có, OFL-1.1), bán kính 10, 14, 20px và nút dạng viên thuốc cho chip, các thành phần (khối trả lời, chip trích dẫn, ô xác nhận trường, vòng tiến độ, thẻ hàng việc, khối quy tắc), quy tắc truy cập (tương phản AA, vùng bấm, đọc to, chế độ chữ lớn), và bảng kiểm trước khi xong.
- Biểu tượng: chỉ dùng `@phosphor-icons/react` (MIT), đã có trong `app/package.json`.
- Màn người dân ưu tiên điện thoại. Màn Sở ưu tiên máy tính, vẫn dùng được ở 1024px.
- Mọi trạng thái phải có: đang tải (khung giữ chỗ đúng hình), rỗng, lỗi, OCR không đọc được, mô hình hoặc giọng nói đang tắt.

## 13. Kiểm thử và xác minh

- Theo TDD của dự án: test đơn vị cho tính phiếu từ quy tắc, kiểm trường OCR theo dòng, chọn khối và đổ nội dung, luật bốn mắt, gắn cờ mục tri thức, đi theo liên kết một bước, sinh và kiểm mã theo dõi.
- Test bảo đảm riêng tư: gửi một ảnh mẫu, rồi kiểm không có gì mới trong cơ sở dữ liệu (trừ bảng sự kiện không nội dung), SeaweedFS và nhật ký chứa giá trị đã đọc.
- `scripts/e2e.sh` viết lại theo hai kịch bản: (1) người dân hỏi, hỏi lại, tải giấy mẫu, nhận phiếu đủ; (2) người dân hỏi câu không có căn cứ, Chuyên viên Sở soạn, Lãnh đạo Sở duyệt, người dân mở mã thấy câu trả lời, câu hỏi lại lần hai được trả lời ngay từ mục tri thức.
- `test-sql.sh`, `smoke.sh`, `eval-assistant.sh` cập nhật theo bảng mới.
- Test được viết cùng code nhưng chỉ chạy một lần ở cuối, trước khi push: `cd app && npm test`, `cd app && npm run lint`, `uvx reuse lint`, và các script theo bảng trong `CONTRIBUTING.md`, rồi `/gate`. Test hỏng thì sửa tới khi qua hết rồi mới push.

## 14. Tài liệu

Cập nhật trong cùng đợt với thay đổi: README (bài toán mới, cài đặt, cấu hình mới như OCR và thời hạn phiếu, giới hạn đã biết, mục "Giấy phép"), `docs/architecture.md`, `CONTRIBUTING.md` (bảng script), `COPYRIGHT.md`, `CHANGELOG.md` dưới `[Unreleased]`, `docs/guides/` cho hai vai Sở, kịch bản demo trong `docs/demo/`. ADR mới: luồng mới và lý do bỏ nộp hồ sơ, OCR có khoanh vùng, câu trả lời dạng khối, vòng trả lời trên Flowable, mục tri thức JSON-LD, RAG theo liên kết. Sửa luôn các chỗ tài liệu lệch mã ghi ở mục 11 của báo cáo hiện trạng nếu phần đó còn tồn tại.

## 15. Để lại cho người lập kế hoạch và người làm

- Danh sách tệp chính xác cần xoá (kiểm bằng tìm lời gọi), thứ tự xoá để mỗi commit vẫn qua test.
- Tên bảng, cột, và hình dạng JSON của khối trả lời, quy tắc, phiếu, mục tri thức, theo phong cách bảng hiện có.
- Chọn PaddleOCR hay Tesseract sau đánh giá, cách đổi trang PDF thành ảnh.
- Cách sinh PDF tờ khai (dùng lại phần sinh PDF hiện có nếu còn thư viện, không thêm phụ thuộc nếu tránh được).
- Định dạng mã theo dõi và mã phiếu, miễn khó đoán và đọc được qua điện thoại.
- Chi tiết BPMN của hai quy trình.
- Chia mỗi đợt thành bao nhiêu commit.

## 16. Quyết định của người thiết kế, người dùng chưa xác nhận

1. Việc mới cho SeaweedFS (tệp gốc của Sở, PDF luật, mẫu tờ khai) và OpenBao (khoá ứng dụng); giữ nguyên cả hai dịch vụ.
2. Phiếu lưu ở máy chủ không chứa giá trị cá nhân, tự xoá sau 30 ngày; tờ khai điền sẵn sinh tại chỗ, không lưu.
3. Gắn mục có sẵn trả lời người hỏi ngay, không qua Lãnh đạo Sở duyệt lại.
4. Không gửi SMS hay email; người hỏi tự mở bằng mã.
5. Hai quy trình Flowable cố định thay cho BPMN sinh theo từng thủ tục.
6. ADR cũ giữ tệp, đổi trạng thái "Đã thay".
7. (Người dùng đã xác nhận) Không viết migration dữ liệu cũ; prod dựng lại từ đầu.
8. Yêu cầu hỗ trợ cũ gộp vào Hỏi cán bộ, bỏ gọi lại qua số điện thoại.
9. Danh mục loại giấy mới trong `app/data/`, ảnh mẫu tự sinh có chữ "MẪU" cho test và đánh giá.
10. Tờ khai đúng mẫu chính thức cho 1.004873, tờ khai chung có nhãn "Bản nháp" cho thủ tục khác.
11. Quy tắc ban đầu nằm trong tệp dữ liệu; mục tri thức chỉ nằm trong cơ sở dữ liệu.
