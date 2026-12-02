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
# Kịch bản chung kết: 15 phút, một người trình bày

Bốn slide (3 phút), demo bảy phần (11 phút 15 giây), một slide kết (45 giây). Demo chạy trên máy demo (https://olp.hutech.online:8443), mô hình AI chạy ngay trên máy đó. Mỗi phần ghi: **Lời** (nói gần nguyên văn), **Làm** (tab nào, bấm gì), **Phải thấy**, **Nếu lỗi**. Đoạn video dự phòng của phần N là `N-….mov` trên máy trình chiếu ([chuẩn bị máy demo](../guides/chuan-bi-demo.md), khối 8).

Một nhân vật đi suốt buổi: **chị Phượng**, ở phường Bến Nghé cũ (Quận 1), đã ly hôn, cần giấy xác nhận tình trạng hôn nhân để đăng ký kết hôn lần nữa. Giấy tờ của chị là giấy mẫu do nhóm tự dựng (`app/data/sample-papers/`, chữ «MẪU» chéo, tên và số bịa).

Mọi câu nói về hệ thống ở đây đúng với mã và ADR ghi trong ngoặc; không thêm khẳng định nào khác lúc trình bày.

## Trước giờ G (30 phút trước)

Làm theo [chuẩn bị máy demo](../guides/chuan-bi-demo.md) khối 6 và 7, rồi mở sẵn các tab theo thứ tự này (cửa sổ 1440 × 900 trở lên, «Xem như ngày» về hôm nay, không có dải vàng ở đầu trang):

1. **Người dân:** `/hoi-dap`, đã bấm «Kết thúc phiên» (cột trái trống).
2. **Chuyên viên** (`chuyenvien.an`, cửa sổ ẩn danh riêng): `/so/hang-viec`.
3. **Lãnh đạo** (`lanhdao.so`, hồ sơ trình duyệt riêng): `/so/duyet`.
4. **Xưởng** (cửa sổ của chuyên viên, tab thứ hai): thủ tục mẫu 2.000635 đã chạy xong «Thử với tài liệu mẫu».
5. **Claude** đã nối connector VNeGov (đã thử một câu).
6. **Terminal** chữ to, có sẵn hai lệnh (thay mã ở phần 2 và phần 4):

```bash
curl -s https://olp.hutech.online:8443/public/checklists/PCB-XXXX-XX | head -c 600
curl -s -H 'Accept: application/ld+json' https://olp.hutech.online:8443/id/hoi-dap/KT-0001 | head -c 900
```

Trên màn hình nền: hai tệp `can-cuoc.png` và `quyet-dinh-ly-hon-cung-nguoi.png`, và thư mục bảy đoạn video dự phòng.

## Slide 1–4 (0:00–3:00)

**Slide 1, bìa (0:00–0:30).** *Lời:* «Chị Phượng ở phường Bến Nghé, Quận 1. Từ 01/7/2025 không còn Quận 1, không còn phường Bến Nghé. Chị cần một tờ giấy để đi đăng ký kết hôn. Chị hỏi ai, và ai trả lời chị cho đúng luật?»

**Slide 2, nỗi đau (0:30–1:15).** *Lời:* «Cả nước còn 3.321 đơn vị cấp xã. Ở TP.HCM mới, 441 phường, xã cũ gộp thành 168, trong đó 47 phường cũ bị chia cho hai phường mới trở lên. Nộp hồ sơ đã có Cổng Dịch vụ công và VNeID. Chỗ còn trống là **bước chuẩn bị**: phường mới là phường nào, cần giấy gì trong đúng hoàn cảnh của mình, lệ phí bao nhiêu, căn cứ điều nào. Cán bộ một cửa trả lời đi trả lời lại những câu đó.»

**Slide 3, VNeGov đứng ở đâu (1:15–2:00).** *Lời:* «VNeGov đứng trước Cổng Dịch vụ công, không thay nó: không nhận hồ sơ, không ký giấy. Nó làm hai vòng. Vòng của người dân: hỏi, được hỏi lại đúng hoàn cảnh, chụp giấy mình có, mang về một phiếu chuẩn bị có căn cứ. Vòng của Sở: câu nào máy chưa có căn cứ thì chuyển cho chuyên viên Sở, lãnh đạo Sở duyệt, câu trả lời thành tri thức có địa chỉ riêng, người sau hỏi được trả lời ngay.»

**Slide 4, kiến trúc và bốn thứ sắp thấy (2:00–3:00).** *Lời:* «Hai tầng, toàn bộ nguồn mở. Tầng 1 là hạ tầng chung: Keycloak, APISIX, PostgreSQL với pgvector, PostgREST, Flowable, SeaweedFS, OpenBao. Tầng 2 là ứng dụng. Mô hình AI chạy ngay trên máy demo này, câu hỏi của người dân không ra khỏi máy. Trong mười phút tới, các bạn sẽ thấy bốn thứ: RAG có căn cứ, dữ liệu mở liên kết JSON-LD, Xưởng low-code cho cán bộ, và cổng MCP cho AI của đơn vị khác. Tôi vào thẳng sản phẩm.»

## Phần 1. Chatbot có căn cứ (3:00–5:30) · RAG

**Lời mở (khi chuyển tab):** «Đây là chị Phượng. Chị không cần tài khoản.»

**Làm:** tab Người dân. Bấm micro, nói *«Tôi ở phường Bến Nghé cũ, xin giấy xác nhận tình trạng hôn nhân để kết hôn»* (giọng nói nhận dạng ngay trên máy, [ADR 0016](../adr/0016-giong-noi-tai-cho.md)); nếu phòng ồn thì gõ câu đó. Bấm **Hỏi**.

**Phải thấy:** thẻ hỏi lại «Trước đây bạn đã từng kết hôn chưa?». **Lời:** «Máy không đoán. Câu hỏi lại và các lựa chọn này lấy từ quy tắc của thủ tục do Sở soạn và lãnh đạo Sở duyệt, AI không viết chúng.» Chọn **Đã ly hôn**, rồi **Không, xin lần đầu cho mục đích này**.

**Phải thấy:** câu trả lời dạng khối: chip «Phường Bến Nghé nay thuộc Phường Sài Gòn», dòng «Lệ phí 4.000 đồng · Thời hạn 3 ngày làm việc [n] · Hồ sơ N giấy bắt buộc», các nhóm Giấy tờ, Các bước, Căn cứ pháp lý, **Đường căn cứ**.

**Lời (mở nắp RAG):** «Ba điều đáng nói. Một: tên phường mới lấy từ dữ liệu địa giới, tra trước khi gọi AI. Hai: AI chỉ chọn loại khối và viết lời dẫn; con số lệ phí, thời hạn do máy chủ đổ từ dữ liệu thủ tục ([ADR 0026](../adr/0026-tra-loi-dang-khoi.md)). Ba: mỗi khẳng định phải trích một nguồn vừa truy xuất bằng pgvector, máy chủ kiểm trích dẫn và mọi con số; không đạt thì không hiện ([ADR 0009](../adr/0009-rag-trich-dan.md)).» Bấm chỉ số cạnh **Thời hạn**: nguyên văn Nghị định 123/2015 Điều 22 hiện ra. Mở **Giấy tờ cần chuẩn bị**: chỉ vào dòng «Thông tin Bản án/Quyết định ly hôn». «Dòng này có vì chị chọn "Đã ly hôn".» Mở **Đường căn cứ**: «Và đây là đường đi của kết luận: thủ tục, rồi đến điều luật ([ADR 0043](../adr/0043-duong-can-cu.md)). Truy xuất không chỉ tìm đoạn gần nghĩa, nó còn đi theo các liên kết trong dữ liệu JSON-LD ([ADR 0029](../adr/0029-rag-theo-lien-ket.md)).»

**Nếu lỗi:** mô hình chậm quá 20 giây hoặc báo bận: nói «máy đang trả lời nhiều người cùng lúc», mở đoạn `1-chatbot.mov`.

## Phần 2. Đọc giấy và phiếu chuẩn bị (5:30–7:00)

**Làm:** bấm **Tải giấy tờ** ở ô hỏi, chọn cả hai tệp `can-cuoc.png` và `quyet-dinh-ly-hon-cung-nguoi.png`, bấm **Hỏi**.

**Phải thấy:** hai thẻ giấy, mỗi thẻ có ảnh với khung đỏ đánh số và từng trường đọc được (họ tên TRẦN THỊ BÍCH PHƯỢNG, số định danh, số quyết định 52/2024/QĐST-HNGĐ…). **Lời:** «Chữ do Tesseract đọc. AI chỉ được chọn dòng nào chứa trường nào; máy chủ kiểm giá trị đó có thật nằm trong dòng, và khung đỏ vẽ từ toạ độ của chính dòng chữ, nên không thể chỉ sai chỗ ([ADR 0023](../adr/0023-ocr-khoanh-vung.md)). Người dân luôn là người xác nhận.» Bấm **Xác nhận, thêm vào phiếu** ở cả hai thẻ, rồi **Chuẩn bị hồ sơ**.

**Làm:** trang phiếu bốn bước (Hoàn cảnh, Giấy tờ, Tờ khai, Kết quả). Hai câu đầu đã giữ sẵn; câu «Bạn tự đi nộp hay nhờ người khác?» chọn **Tự nộp**, **Tiếp tục**. Bước Giấy tờ: căn cước và quyết định ly hôn đã «Đã có». Bước Tờ khai: các ô đã điền từ giấy, bấm **Giữ tất cả ô đã điền**. **Tiếp tục**, bấm **Lưu hồ sơ, lấy mã**.

**Phải thấy:** con dấu kết quả, mã `PCB-…` và mã QR. **Lời:** «Ảnh không được lưu ở đâu cả. Tôi chứng minh.» Chuyển sang Terminal, dán mã vào lệnh thứ nhất, chạy. «Máy chủ giữ thủ tục, hoàn cảnh, loại giấy đã có với nhãn "ảnh 1", "ảnh 2", và các ô tờ khai chị đã bấm giữ để in tờ khai, tới ngày hết hạn ghi trên phiếu. Không có ảnh, không có số của quyết định ly hôn: ảnh và giá trị nào không phải ô của tờ khai chỉ nằm trong bộ nhớ một lượt đọc rồi bỏ, không được lưu.»

**Nếu lỗi:** đọc giấy quá 30 giây: mở đoạn `2-doc-giay.mov`.

## Phần 3. Vòng khép kín với Sở (7:00–9:30) · AI đề xuất, người duyệt

**Làm:** tab Người dân, bấm **Cuộc hỏi mới**, hỏi: *«Tôi muốn đăng ký nhận cha cho con, người cha đang ở nước ngoài thì làm thế nào?»*

**Phải thấy:** «Tôi chưa có căn cứ để trả lời câu này. Bạn có thể gửi câu hỏi cho cán bộ Sở để được trả lời.» **Lời:** «Thủ tục này không có trong dữ liệu. Máy nói thẳng là chưa có căn cứ, không đoán. Một câu trả lời chỉ dựa trên điều luật còn được kiểm thêm xem điều luật có nói đúng việc được hỏi không.» Bấm **Hỏi cán bộ**, **Gửi cho Sở**. Chỉ vào mã `HD-…`: «Không đăng nhập, không để lại số điện thoại; chị giữ mã này để theo dõi.»

**Làm:** tab Chuyên viên. Câu mới ở «Bàn thư», nhóm theo hạn. **Xem cụm**, **Soạn trả lời mới**.

**Phải thấy:** «Bản nháp AI» kèm ba chip kiểm (trích dẫn, con số, căn cứ còn hiệu lực) và các nguồn đã truy xuất. **Lời:** «AI soạn nháp, chuyên viên sửa. Tiêu đề viết thành câu hỏi chung, không có thông tin của người hỏi, vì nó sẽ thành tri thức công khai.» Sửa tiêu đề nếu cần, **Lưu và kiểm**, **Trình Lãnh đạo Sở**. «Chuyên viên không có mục duyệt: người duyệt phải khác người soạn, máy chủ và cơ sở dữ liệu cùng chặn ([ADR 0027](../adr/0027-vong-tra-loi-flowable.md)). Vòng này chạy trên Flowable, quy trình BPMN thật.»

**Làm:** tab Lãnh đạo, mở câu vừa trình. **Lời:** chỉ vào «Ba việc sẽ xảy ra khi bấm Duyệt và phát hành». Bấm **Duyệt và phát hành**.

**Phải thấy:** «… mã tri thức KT-NNNN». **Làm:** tab Người dân, mở «Theo dõi câu hỏi» với mã `HD-…`: «Đã có câu trả lời», dấu «Đã được Lãnh đạo Sở duyệt». Về Hỏi đáp, **Cuộc hỏi mới**, hỏi lại đúng câu đó. **Phải thấy:** chip «Theo câu trả lời Sở đã duyệt». **Lời:** «Sở trả lời một lần. Từ giờ, người thứ hai, thứ một nghìn hỏi câu này được trả lời ngay.»

**Nếu lỗi:** nháp AI không hiện sau 20 giây: chuyên viên tự gõ hai câu trả lời có trích một nguồn; hoặc mở đoạn `3-vong-kin.mov`.

## Phần 4. Dữ liệu mở liên kết (9:30–10:45) · JSON-LD

**Làm:** ở câu trả lời vừa rồi, mở **Đường căn cứ**, bấm vào mục `KT-NNNN`.

**Phải thấy:** trang của mục tri thức, địa chỉ `/id/hoi-dap/KT-NNNN`. **Lời:** «Mỗi phường, thủ tục, điều luật, mục tri thức có một địa chỉ cố định. Trình duyệt nhận trang đọc được; máy khác nhận JSON-LD với từ vựng schema.org và Dublin Core ([ADR 0008](../adr/0008-json-ld.md), [ADR 0028](../adr/0028-tri-thuc-json-ld.md)).» Chuyển Terminal, dán mã vào lệnh thứ hai, chạy: chỉ vào `"@type":"Question"` và `acceptedAnswer`. Chuyển tab Người dân, mở **Dữ liệu mở → Đồ thị**: «Đi từ phường cũ, sang phường mới, tới thủ tục và văn bản làm căn cứ. Cả đồ thị tải được ở `/id/graph.jsonld`.»

**Nếu lỗi:** mở đoạn `4-du-lieu-mo.mov`.

## Phần 5. Luật theo thời gian (10:45–11:45)

**Làm:** tab Lãnh đạo, **Kho tri thức** (kiểu «Bản đồ»). Bấm **Tới 01/03/2027**.

**Phải thấy:** dải «Đang xem như ngày 01/03/2027», các mục trích Luật Hộ tịch 2014 chuyển sang viền đứt «Cần rà lại». **Lời:** «Luật Hộ tịch 2026 có hiệu lực từ 01/3/2027 và thay luật 2014. Hệ thống biết ngày hiệu lực của từng luật: tới ngày đó, trợ lý ngừng trích các mục dựa trên luật cũ cho tới khi Sở duyệt bản cập nhật.» Bấm **Về hôm nay**. (Nếu còn giờ: **Điều hành**, ô «Luật Hộ tịch 2026 có hiệu lực 01/03/2027» đếm ngược và liệt kê thủ tục, quy tắc, mục bị ảnh hưởng.)

**Nếu lỗi:** mở đoạn `5-thoi-gian.mov`.

## Phần 6. Xưởng thủ tục, low-code (11:45–13:15)

**Làm:** tab Xưởng (đã chạy sẵn). **Lời:** «Tôi đã bấm trước để tiết kiệm thời gian của các bạn: "Thử với tài liệu mẫu", với hai tệp Word, một mẫu tờ khai và một quy trình nội bộ. Trợ lý dựng thủ tục đọc chúng, tra mã thủ tục, phác tờ khai, giấy tờ và quy trình, mỗi việc một thẻ.» Bấm **Xem dấu vết**: từng việc, thời gian từng việc.

**Phải thấy:** bìa thủ tục 2.000635 với các tab Tờ khai, Giấy tờ, Quy trình, Quy tắc; trạng thái «AI đã điền, cần rà». **Lời:** «AI đề xuất, không tự áp dụng gì. Cán bộ rà từng trường đối chiếu với chữ gốc rồi mới áp dụng ([ADR 0035](../adr/0035-phac-quy-trinh.md), [ADR 0037](../adr/0037-buoc-ai-va-cong-nguoi-chot.md)). Không dòng mã nào phải viết: thủ tục, giấy tờ, quy tắc "nếu, thì" kèm đoạn trích nguyên văn điều luật. Gói thủ tục trình lãnh đạo duyệt một lần, có ngày hiệu lực ([ADR 0036](../adr/0036-goi-duyet-thu-tuc.md)).» Mở tab **Quy trình** cho thấy sơ đồ (nếu có thời gian, phần «Chạy thử» chạy quy trình này trên Flowable thật, [ADR 0038](../adr/0038-chay-thu-tren-flowable.md)).

**Nếu lỗi:** mở đoạn `6-xuong.mov`.

## Phần 7. MCP cho AI của đơn vị khác (13:15–14:15)

**Làm:** tab Claude. Hỏi: *«Dùng VNeGov: phường Bến Nghé cũ nay là phường nào, và xin giấy xác nhận tình trạng hôn nhân ở đó cần gì?»*

**Phải thấy:** Claude gọi công cụ `tra_phuong` và `hoi_tro_ly` của VNeGov, trả lời kèm địa chỉ `/id/…` để trích. **Lời:** «Một đơn vị khác dùng trợ lý AI của họ, nhưng lấy dữ liệu và câu trả lời có căn cứ của Sở qua chuẩn MCP: năm công cụ chỉ đọc ([ADR 0021](../adr/0021-mcp-cam-rut.md)).» Chuyển tab Lãnh đạo, **Truy cập AI**: chỉ vào tài khoản đã cấp, số lệnh gọi 24 giờ, nhật ký. Bấm **Thu hồi**, xác nhận. Quay lại Claude hỏi lại: «Thu hồi xong, vài giây sau token cũ bị từ chối.»

**Nếu lỗi:** connector không gọi được: mở đoạn `7-mcp.mov`.

## Slide 5, kết (14:15–15:00)

*Lời:* «Tóm lại: một câu hỏi của chị Phượng đi qua RAG có căn cứ, đọc giấy không lưu ảnh, vòng duyệt bốn mắt, dữ liệu mở JSON-LD, luật theo thời gian, Xưởng low-code và MCP. Số đo thật nằm trong repo: [điền sau khi đo trên máy demo, ADR 0011]. Giới hạn chúng tôi nói thẳng: dữ liệu pháp lý chưa được người có chuyên môn rà; đọc giấy chụp nghiêng, tối còn kém. Toàn bộ là phần mềm nguồn mở Apache-2.0, cài bằng một lệnh, AI chạy ngay trên máy của đơn vị. Cảm ơn ban giám khảo.» Màn hình cuối: **Đối soát** sổ duyệt ở Điều hành: «Chuỗi nguyên vẹn, N bản ghi».

## Câu giám khảo hay hỏi

- **Cổng Dịch vụ công đã có, cần gì VNeGov?** Cổng nhận hồ sơ. VNeGov là bước chuẩn bị trước đó và là vòng trả lời của Sở thành tri thức dùng lại. Nó không nhận hồ sơ, không ký giấy ([ADR 0025](../adr/0025-luong-moi.md)).
- **Ảnh giấy tờ có bị lưu không?** Không: ảnh và giá trị đọc từ ảnh chỉ nằm trong bộ nhớ một lượt gọi và trong trình duyệt. Phiếu tiền kiểm đã lưu giữ các ô tờ khai người dân đã xác nhận cho tới khi hết hạn ([SECURITY.md](../../SECURITY.md)).
- **AI có tự duyệt không?** Không. AI soạn nháp và đề xuất; mọi thứ công bố qua Lãnh đạo Sở, người khác người soạn, ghi vào sổ chỉ thêm, đối soát được.
- **Nếu AI trả lời sai?** Câu trả lời chỉ hiện khi trích dẫn có thật và mọi con số khớp nguồn; câu trả lời chỉ dựa trên điều luật được kiểm thêm xem điều luật có đúng việc được hỏi. Không đạt thì máy nói chưa có căn cứ và chuyển Sở. Độ đúng đo bằng bộ câu hỏi có đáp án (`scripts/eval-assistant.sh`), kết quả nằm trong `app/eval/results/`.
- **Dữ liệu có thật không?** Điều luật, lệ phí, thời hạn chép nguyên văn từ nguồn có địa chỉ (trang **Nguồn**, `/nguon`); chưa có người có chuyên môn pháp lý rà. Câu hỏi «[Minh hoạ]» và số liệu trên bảng điều hành là dữ liệu minh hoạ.
- **Triển khai cho tỉnh khác thế nào?** Một lệnh cài từ mã nguồn (`./scripts/init-env.sh && docker compose up -d`), cấu hình chỉ qua `.env`; thủ tục và quy tắc soạn ở Xưởng, không sửa mã.
