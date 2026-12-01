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
# ADR 0038: Chạy thử trên Flowable

Trạng thái: chấp nhận. Cập nhật [ADR 0025](0025-luong-moi.md) (Flowable không chỉ chạy hai quy trình cố định) và hoàn thành lời hẹn «Chạy thử» của [ADR 0035](0035-phac-quy-trinh.md) và [ADR 0037](0037-buoc-ai-va-cong-nguoi-chot.md). Thiết kế: [docs/design/2026-11-20-xuong-thu-tuc-design.md](../design/2026-11-20-xuong-thu-tuc-design.md), mục 4, 8 và 10.

## Bối cảnh

Quy trình chuyên viên phác ở Xưởng mới là tài liệu và sơ đồ. Trước khi trình Lãnh đạo Sở, chuyên viên cần thấy hồ sơ thật sự đi qua từng bước: máy đọc giấy, đối chiếu, soạn kết quả, người chốt nhánh. Thiết kế (mục 4 «Nối AI với Flowable») có hai hướng: (i) viết lại mọi bước thành mã trong BFF, hoặc (ii) để Flowable giữ trạng thái và đường đi, BFF chỉ làm việc AI. Đã chọn (ii): cùng cách vòng trả lời của Sở ([ADR 0027](0027-vong-tra-loi-flowable.md)), và chạy thử kiểm cả việc quy trình có sinh ra BPMN hợp lệ hay không.

## Quyết định

- **Sinh BPMN.** Hàm thuần `toBpmn(luong, { key })` (`app/server/toBpmn.js`) biến một `luong` thành XML. Mọi bước trừ `start` và `end` là user task có `id` = `t-<id bước>`; bước có hơn một lối ra đi qua cổng rẽ nhánh (exclusive gateway) theo biến `branch`. Vòng «trả bổ sung» là dòng chảy ngược, XML vẫn hợp lệ. `luong` có hai dòng chảy trùng `id` bị `toBpmn` từ chối.
- **Khoá và triển khai.** Khoá quy trình là `thu-<mã thủ tục>` (ví dụ `thu-1.004873`). Tên deployment do `deployProcesses` đặt theo `<khoá>-<16 ký tự đầu của sha256 XML>`, trùng thì bỏ qua; sửa quy trình thì XML đổi, tên đổi và Flowable thêm một phiên bản mới. Lượt chạy bắt đầu instance bằng `processDefinitionId` của định nghĩa nằm trong đúng deployment mang tên đó (`deployDefinition`, tra `/repository/process-definitions?deploymentId=…`), không bằng khoá: chạy lại một bản cũ sau khi đã chạy bản khác thì Flowable vẫn chạy XML của bản cũ chứ không chạy phiên bản mới nhất. Hai quy trình cố định `vong-tra-loi`, `duyet-ban-thao` không đổi.
- **BFF điều phối.** `app/server/trialRun.js` đọc task đang mở của Flowable, chạy việc AI (`trialJobs.js`) khi gặp bước `ai`, cho bước người thường đi qua ngay và dừng ở `gate` hoặc `decision` để cán bộ chọn nhánh. Không bước AI nào tự kết thúc lượt: việc AI lỗi hoặc quá thời gian thì ghi dòng nhật ký lỗi và lượt vẫn dừng ở cổng ngay sau. Mỗi việc AI có giới hạn 5 phút.
- **Nguồn dữ liệu.** Lượt chạy dùng đúng thứ Lãnh đạo sẽ thấy nếu trình lúc này: thủ tục `draft ?? jsonld`, quy tắc là bản thảo mở (`nhap`, `tra-ve`), nếu không có thì bản đang chờ duyệt (`cho-duyet`, để Lãnh đạo Sở chạy thử đúng gói đang chờ mình), rồi mới tới bản đã duyệt; quy trình cũng vậy (sửa ngày 24/11/2026, [thiết kế bảng rà](../design/2026-11-24-xuong-bang-ra-design.md)). Tuyến `GET /api/designer/services/:code/trials/source` trả `{ luong, luongHash, facts }` từ cùng hàm `trialSources`, nên biểu đồ ở bước ⑥ luôn bằng đúng bản quy trình sẽ chạy và bước ⑦ so băm với lượt xong gần nhất (`contentHash` của `body`, cùng hàm `bundles.js` dùng).
- **Hỏi định kỳ, không stream.** Trình duyệt hỏi `GET /api/designer/trials/:id` mỗi 1 giây và phát lại nhật ký theo đồng hồ trình bày. Cách này giống `/theo-doi` và không giữ kết nối dài qua gateway. Máy chủ đi qua bước người thường tức thì; đồng hồ «giờ làm việc», tạm dừng và ×1/×5 chỉ là cách trình bày ở trình duyệt.
- **Lưu.** Mỗi lượt là một dòng `api.trial_runs` (migration `031_trial_runs.sql`): trạng thái `dang-chay`, `xong` hoặc `bo`; nhật ký và kết quả ở `state` và `result`. Bảng không chứa nội dung tệp. Lượt lạc (đóng tab, BFF khởi động lại) được dọn: instance Flowable bị xoá và dòng về `bo`; việc quét chạy mỗi 10 phút và bỏ lượt già hơn `TRIAL_MAX_AGE_MINUTES` (mặc định 120).
- **Tệp cán bộ thả.** Tối đa 5 tệp, chỉ giữ trong bộ nhớ BFF (`trialFiles`), xoá khi lượt kết thúc, bị bỏ hoặc quá `TRIAL_MAX_AGE_MINUTES`. Không ghi SeaweedFS, cơ sở dữ liệu, log hay biến Flowable. Tên tệp thả được lưu thành «Tệp 1», «Tệp 2»… trong `state` và `result`; tên tệp của bộ mẫu được giữ. Với tệp thả, nhật ký «Đọc giấy tờ» chỉ ghi loại giấy («Tệp 1: Căn cước/Căn cước công dân»), không bao giờ ghi giá trị trường đọc được; bộ mẫu là dữ liệu bịa nên vẫn ghi hai trường đầu. Lần bắt đầu lượt nhận tệp trước mọi kiểm tra, nên lần bắt đầu bị từ chối cũng giải phóng tệp, và trang tải lại tệp ở lần bấm sau. Chuỗi kết quả AI qua `redact()` trước khi ghi.
- **Nhà cung cấp AI theo nguồn tệp.** Bộ hồ sơ mẫu dùng cách hiện có: `readWithVision` khi `PAPER_PROVIDER=anthropic`, không thì `readPaper` với mô hình cục bộ; bước `soan` dùng `chat`. Lượt có tệp cán bộ thả chỉ dùng `readPages` + `readPaper` và `soan` với mô hình cục bộ, không bao giờ gửi tệp ra ngoài đơn vị. Bộ mẫu được đặt tên theo giấy tờ trong bộ («Bộ mẫu: Căn cước, Giấy khai sinh»), vì bộ thiếu gì còn tuỳ quy tắc của từng thủ tục.
- **Quyền.** Cả `chuyen-vien-so` và `lanh-dao-so` chạy thử được; chỉ người bắt đầu lượt được chọn nhánh hoặc bỏ lượt.

## Phương án đã cân nhắc

- **Chạy cả quy trình trong BFF (không chọn).** Không cần Flowable nhưng không kiểm được BPMN sinh ra và lặp lại việc Flowable đã làm.
- **Stream nhật ký bằng SSE hoặc NDJSON (không chọn).** Mượt hơn nhưng mở kết nối dài qua APISIX; hỏi mỗi giây đủ cho đồng hồ trình bày và cùng cách với `/theo-doi`.
- **Một khoá chung `chay-thu` cho mọi thủ tục (không chọn).** Mọi thủ tục dùng chung một dòng phiên bản, khó thấy lượt nào chạy bản nào.
- **Lưu tệp thả vào SeaweedFS (không chọn).** Tệp giấy tờ thật không được ở lại sau một lần thử.

## Hệ quả

- Flowable có thêm một định nghĩa cho mỗi thủ tục từng chạy thử, và thêm một phiên bản mỗi lần quy trình đổi. Định nghĩa cũ không xoá vì Flowable giữ lịch sử; quy trình đã duyệt không đổi và không phụ thuộc chạy thử.
- Tệp thả chỉ giữ trong bộ nhớ của một BFF: khởi động lại BFF thì lượt có tệp thả bị bỏ ngay (về `bo` ở lần hỏi tiếp theo), cán bộ bấm «Chạy lại». Lượt dùng bộ mẫu đang chạy dở một bước khi BFF khởi động lại không tự đi tiếp: nó ở `dang-chay` cho tới khi cán bộ bấm «Bỏ lượt» hoặc việc quét bỏ nó sau `TRIAL_MAX_AGE_MINUTES` phút. BFF chạy nhiều bản sao sẽ cần chuyển `trialFiles` sang nơi dùng chung.
- Không thêm thư viện, dịch vụ Docker hay biến bắt buộc; chỉ có `TRIAL_MAX_AGE_MINUTES` (đặt trong `.env`, mặc định `120`; `app/compose.yml` truyền vào container `app`).
