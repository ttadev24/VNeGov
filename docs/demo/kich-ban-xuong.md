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
# Luồng test và kịch bản demo: Xưởng thủ tục với trợ lý

Dùng để kiểm tay màn trợ lý của Xưởng (G3, PR #142) trên stack thật trước buổi chấm 7–9/12/2026, rồi diễn lại thành demo khoảng 6 phút. Khác e2e (`e2e/xuong.spec.mjs` giả lập mô hình và sự kiện), ở đây mô hình là `qwen3:4b-instruct` chạy thật và tài liệu là văn bản thật của cơ quan nhà nước.

Mỗi bước có cột **Mong đợi**. Chạy xong ghi kết quả vào bảng ở mục 5; bước nào khác mong đợi thì mở Issue kèm ảnh màn hình và mã lượt chạy (thấy trong tab «Dấu vết»).

## 1. Dữ liệu demo

Ba loại tệp trợ lý nhận (nhãn trong ô «Loại tài liệu»): **Mẫu tờ khai** (`to-khai`), **Quy trình nội bộ** (`quy-trinh`), **Quyết định công bố** (`quyet-dinh`). Tất cả đều là văn bản hành chính công khai, không có dữ liệu cá nhân. Tệp tải về **không đưa vào kho mã** (không cần dòng trong `REUSE.toml` hay `COPYRIGHT.md`); khi demo, nói nguồn như bảng dưới.

| Tệp | Nhãn | Nguồn |
|---|---|---|
| `qt-1.000656-dang-ky-khai-tu.docx` | Quy trình nội bộ | QĐ 3424/QĐ-UBND TP.HCM (25/12/2025), tệp `B. 3. HỘ TỊCH/B. QT 32.docx` trong gói đính kèm |
| `qt-1.001193-dang-ky-khai-sinh.docx` | Quy trình nội bộ | như trên, `B. QT 18.docx` |
| `qt-2.000635-cap-ban-sao-trich-luc.docx` | Quy trình nội bộ | như trên, `C. HỘ TỊCH/C. QT 01.docx` |
| `to-khai-1.000656-dang-ky-khai-tu.docx` | Mẫu tờ khai | Thông tư 04/2024/TT-BTP, Phụ lục 5, `3. TK đăng ký khai tử.doc` (chuyển sang .docx) |
| `to-khai-1.001193-dang-ky-khai-sinh.docx` | Mẫu tờ khai | như trên, `1. TK đăng ký khai sinh.doc` |
| `to-khai-1.004873-xac-nhan-tthn.docx` | Mẫu tờ khai | như trên, `19. TK cấp Giấy XNTTHN.doc` |
| `to-khai-2.000635-ban-sao-trich-luc.docx` | Mẫu tờ khai | như trên, `18. TK yeu cau ban sao trich luc ho tich.doc` |
| `quyet-dinh-1833-QD-BTP.pdf` | Quyết định công bố | QĐ 1833/QĐ-BTP (23/6/2025), trang quyết định (không kèm Phụ lục), bản đăng trên cổng xã Hiệp Lực, Thái Nguyên |

Tải và dựng lại các tệp (chạy từ gốc kho mã; cần `curl`, `bsdtar`, `sha256sum`; trên macOS `textutil` có sẵn, trên Linux thay dòng `textutil` bằng `soffice --headless --convert-to docx --outdir "$DEMO/files" "$TK/<tệp>.doc"`):

```sh
DEMO=idea/demo-xuong; mkdir -p "$DEMO/raw" "$DEMO/files"
UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36'
curl -fL -A "$UA" -o "$DEMO/raw/3424.rar" https://vpub.hochiminhcity.gov.vn/portal/DinhKemTinBai/2026-01/QmPvnDkEFU2ii8u-3424.rar
curl -fL -A "$UA" -o "$DEMO/raw/tt04.rar" https://datafiles.chinhphu.vn/cpp/files/vbpq/2024/6/04-btp-kem.rar
curl -fL -A "$UA" -o "$DEMO/files/quyet-dinh-1833-QD-BTP.pdf" "https://storage-vnportal.vnpt.vn/gov-tnn/10056/FileVanBanChiDao/QUY%E1%BA%BET%20%C4%90%E1%BB%8ANH%20C%C3%94NG%20B%E1%BB%90%20tthc-354970.pdf"
sha256sum -c - <<EOF
b145e4a96817c78f6583ce9d0bdeea625d224be078b3eb426219d69349790fdc  $DEMO/raw/3424.rar
903de77e2898bed8935645d75c3a5c9cd1470d27207b9a2ea73bb8ff7b32f323  $DEMO/raw/tt04.rar
025f2a2cb33f060a6d09e3267a65412c72f223e2001de67734b0d6f8a4af6fee  $DEMO/files/quyet-dinh-1833-QD-BTP.pdf
EOF
bsdtar -xf "$DEMO/raw/3424.rar" -C "$DEMO/raw" && bsdtar -xf "$DEMO/raw/tt04.rar" -C "$DEMO/raw"
QT="$DEMO/raw/3424/QTNB STP"
cp "$QT/B. 3. HỘ TỊCH/B. QT 32.docx" "$DEMO/files/qt-1.000656-dang-ky-khai-tu.docx"
cp "$QT/B. 3. HỘ TỊCH/B. QT 18.docx" "$DEMO/files/qt-1.001193-dang-ky-khai-sinh.docx"
cp "$QT/C. HỘ TỊCH/C. QT 01.docx" "$DEMO/files/qt-2.000635-cap-ban-sao-trich-luc.docx"
TK="$DEMO/raw/Biểu mẫu kèm theo Thông tư số 04.2024 ngày 06.6.2024/3. Phụ lục 5. Tờ khai đăng ký hộ tịch"
textutil -convert docx "$TK/3. TK đăng ký khai tử.doc" -output "$DEMO/files/to-khai-1.000656-dang-ky-khai-tu.docx"
textutil -convert docx "$TK/1. TK đăng ký khai sinh.doc" -output "$DEMO/files/to-khai-1.001193-dang-ky-khai-sinh.docx"
textutil -convert docx "$TK/19. TK cấp Giấy XNTTHN.doc" -output "$DEMO/files/to-khai-1.004873-xac-nhan-tthn.docx"
textutil -convert docx "$TK/18. TK yeu cau ban sao trich luc ho tich.doc" -output "$DEMO/files/to-khai-2.000635-ban-sao-trich-luc.docx"
python3 -I - "$DEMO"/files/to-khai-*.docx <<'EOF'
import os, re, sys, zipfile
for f in sys.argv[1:]:
    src = zipfile.ZipFile(f)
    with zipfile.ZipFile(f + '.tmp', 'w', zipfile.ZIP_DEFLATED) as out:
        for i in src.infolist():
            b = src.read(i.filename)
            if i.filename == 'word/document.xml':
                b = re.sub(rb'\s*SHAPE\s*\\\*\s*MERGEFORMAT\s*', ' ☐ '.encode(), b)
            out.writestr(i, b)
    os.replace(f + '.tmp', f)
EOF
```

Bước `python3` cuối thay chữ mã trường Word «SHAPE \* MERGEFORMAT» mà `textutil` để lọt vào chữ (ở ô «Đề nghị cấp bản sao: Có …, Không …» của tờ khai khai tử và khai sinh) bằng ô chọn ☐ như mẫu gốc. Không làm bước này thì trợ lý chép nguyên chữ đó vào nhãn ô.

`idea/` đã nằm trong `.gitignore`, nên tệp tải về không lọt vào commit. Cổng TP.HCM không trả lời `curl` khi thiếu `User-Agent` của trình duyệt.

Điều cần biết trước về dữ liệu, để không bất ngờ khi demo:

- Kho điều luật (`app/data/laws/`) chỉ có một số Điều: Luật Hộ tịch 2014 có Điều 5, 11, 13, 16, 17, 18; NĐ 123/2015 có Điều 2, 3, 9, 21, 22, 23. Trang quyết định 1833 chỉ nêu «Nghị định số 39/2025/NĐ-CP», «Nghị định số 63/2010/NĐ-CP»… không có «Điều <số>» của luật hộ tịch, nên việc «Trích căn cứ» **sẽ không tìm thấy căn cứ nào** và nói cán bộ tự chọn. Đó là hành vi đúng (không đoán), và là một điểm nên nói khi demo.
- Mã 1.000656 (Đăng ký khai tử) không có ảnh chụp quốc gia (`app/data/snapshots/services/`) và không có hàng trong `api.services`, nên với hệ thống nó là **mã ngoài danh mục**: trợ lý hỏi tên và nơi nộp.
- Tờ khai chuyển từ `.doc` bằng `textutil` mất một số dòng chấm «……» nhưng giữ nguyên nhãn ô; nếu trợ lý đọc thiếu ô, thử bản chuyển bằng LibreOffice.

## 2. Chuẩn bị stack (trước mỗi lần chạy)

1. `./scripts/init-env.sh && docker compose up -d`, rồi `./scripts/smoke.sh` phải qua.
2. Mô hình chạy trên máy: `open -a Ollama` (macOS), kiểm `curl -s http://localhost:11434/api/tags` có `qwen3:4b-instruct`. `.env` có `LLM_URL` trỏ tới Ollama của máy (`host.docker.internal:11434`).
3. Mật khẩu các tài khoản là `DEMO_USER_PASSWORD` trong `.env`. Mở ba cửa sổ trình duyệt riêng (hoặc hồ sơ trình duyệt riêng): `chuyenvien.an`, `chuyenvien.binh`, `lanhdao.so`. Cửa sổ rộng từ 1100px trở lên để sân khấu có hai cột.
4. Dọn bản nháp cũ: đăng nhập `chuyenvien.an`, vào **Xưởng**, mở 2.000635 và 1.004873; thủ tục nào đang có bản nháp thì bấm **Làm lại từ đầu**. Thủ tục 1.000656 nếu đã có từ lần chạy trước thì cũng làm lại từ đầu. Bản nháp sót lại của lần chạy dở làm lượt sau trả 409.

## 3. Luồng test

### T1. Thủ tục mẫu, một chạm (`chuyenvien.an`)

| # | Thao tác | Mong đợi |
|---|---|---|
| 1 | **Xưởng** → **Thử với tài liệu mẫu** | Mở bàn trống của thủ tục 2.000635: ô «Mã thủ tục» đã có mã, khay «Mẫu tờ khai» và «Quy trình nội bộ» mỗi khay một tệp (hình trang đầu nhỏ), khay «Quyết định công bố» còn trống |
| 2 | Bấm **Dựng** | Bàn trống nhường chỗ cho sân khấu: ba tờ giấy của ba tệp, cột «Quy trình đang mọc» bên phải, dải việc nằm dưới chân cửa sổ |
| 3 | Nhìn sân khấu trong lúc chạy | Tờ giấy mà công cụ đang đọc được phóng to, tờ kia thu nhỏ; «Đọc mẫu tờ khai» có thanh quét, xong thì các ô hiện lần lượt kèm «Đã thấy N ô»; mỗi bước của sơ đồ bay từ dòng của nó trên tờ quy trình về cột «Quy trình đang mọc». Dải việc: mỗi việc một mắt xích đổi từ «Đang chạy…» sang «Xong» kèm thời gian |
| 4 | Chờ lượt xong | Sân khấu gấp thành bìa hồ sơ với bốn tab giấy («Tờ khai», «Giấy tờ», «Quy trình», «Quy tắc»), mỗi tab có vòng tiến độ và chữ trạng thái; dải việc thu thành một dòng «✓ N việc · t»; số «Còn N việc» dưới «Trình duyệt» khớp với các tab còn dấu chấm |
| 5 | Bấm **Xem dấu vết** | Ngăn kéo bên phải mở; chọn dòng «Phác quy trình»: khung chi tiết có kỹ năng `phac-quy-trinh-qd3424`, thời gian chạy, đầu vào và kết quả |
| 6 | Trong «Dấu vết», bấm một dòng rồi dùng phím ↑ ↓ | Dòng chọn đổi theo phím, khung chi tiết đổi theo; `Esc` đóng ngăn kéo, focus về nút «Xem dấu vết» |
| 7 | Tải lại trang (F5) giữa lượt (làm lại T1 từ bước 2 để thử) | Sân khấu và dải việc hiện lại đúng các việc đã xong và việc đang chạy |

### T2. Mã ngoài danh mục, tài liệu thật (`chuyenvien.an`)

| # | Thao tác | Mong đợi |
|---|---|---|
| 1 | **Xưởng** → **Thêm thủ tục** | Bàn trống: ô «Mã thủ tục», ba khay, nút **Dựng** còn tắt kèm một dòng nói còn thiếu gì |
| 2 | Gõ `1.000656` | Dòng dưới ô mã: «Mã này chưa có trong danh mục quốc gia. Bạn vẫn dựng được: nhập tên và nơi nộp.»; hiện ô «Tên thủ tục» và hai nút «Nơi cư trú», «Bất kỳ đâu» |
| 3 | Thả `qt-1.000656-dang-ky-khai-tu.docx`, `to-khai-1.000656-dang-ky-khai-tu.docx`, `quyet-dinh-1833-QD-BTP.pdf` vào khu ngoài các khay | Mỗi tệp vào khay máy đoán: Quy trình nội bộ, Mẫu tờ khai, Quyết định công bố; kéo hoặc chọn «Chuyển sang khay…» nếu đoán sai |
| 4 | Gõ `Đăng ký khai tử`, bấm **Nơi cư trú**, rồi **Dựng** | Sân khấu mở; địa chỉ trang có `?ma=1.000656` |
| 5 | Chờ «Đọc mẫu tờ khai» xong | Tờ «Mẫu tờ khai» ghi số ô; các ô đọc được là nhãn chép nguyên văn từ tờ khai (ví dụ «Họ, chữ đệm, tên», «Nơi cư trú cuối cùng», «Nguyên nhân chết»), không có ô bịa |
| 6 | Chờ «Trích căn cứ» xong | Tờ «Quyết định công bố» ghi số Điều tìm thấy trong kho: kho có Điều 32, 33, 34 của Luật Hộ tịch 2014 cho thủ tục khai tử, nên quyết định dẫn các Điều đó thì được tìm thấy; chỉ khi quyết định không dẫn Điều nào có trong kho mới ghi «Không thấy Điều nào trong kho» và mắt xích «Đề xuất quy tắc» ghi «Bỏ qua». Không có Điều nào được đoán (chưa chạy lại với mô hình sau khi thêm Điều 32–34) |
| 7 | Chờ «Phác quy trình» + «Kiểm cấu trúc» xong | Cột «Quy trình đang mọc» có các bước theo QTNB 32 (Bộ phận một cửa → công chức hộ tịch → lãnh đạo ký → trả kết quả); nếu kiểm cấu trúc thấy lỗi thì dải việc có «Tự sửa cấu trúc quy trình» và «Kiểm lại cấu trúc quy trình», bước được sửa sáng viền một lần |
| 8 | Lượt xong | Bìa hồ sơ với «Còn N việc»; ghi N vào bảng kết quả |

### T3. Nhờ sửa quy trình, mỗi lần một yêu cầu (`chuyenvien.an`, trên 1.000656)

| # | Thao tác | Mong đợi |
|---|---|---|
| 1 | Trên bìa bấm **Nhắn trợ lý**, nhắn: `Thêm bước Lãnh đạo UBND xã ký duyệt trước bước trả kết quả` | Ngăn kéo chat mở; lượt sửa chạy trên sân khấu, xong thì bìa trở lại. Mở lại **Nhắn trợ lý**: thẻ «Sửa quy trình theo yêu cầu» liệt kê đúng: «Thêm: …», «Không đổi: N bước»; câu «Thấy chưa đúng ý? Nhắn lại, mỗi lần một yêu cầu.» |
| 2 | Đọc thẻ «Kiểm lại cấu trúc quy trình» ngay sau, rồi nhìn sơ đồ | Nếu bước mới không nối vào luồng, thẻ nói rõ «Bước … không tới được từ bước bắt đầu.» (lỗi đã thấy với `qwen3:4b` ngày 25/11); không được im lặng. Trên sơ đồ, bước mới phải nằm **giữa** hai bước cũ (một mũi tên vào, một mũi tên ra), không phải một nhánh rẽ thêm từ bước trước nó |
| 3 | Bấm **Rà Quy trình** trên thẻ | Tab «Quy trình» mở; bước vừa thêm được tô sáng trên sơ đồ |
| 4 | Bấm bước tô sáng → **Giữ** | Bước hết tô sáng |
| 5 | Bấm **Nhắn trợ lý**, rồi `Esc` | Ngăn kéo chat mở; `Esc` đóng và focus về nút «Nhắn trợ lý» |
| 6 | Thử câu hai yêu cầu: `Gộp bước 1 và bước 2, và thêm bước thu lệ phí` | Ghi lại thẻ nói gì. Mong đợi tối thiểu: thẻ liệt kê đúng cái đã đổi, không chỉ nói «đã sửa theo yêu cầu». Đây là điểm yếu đã biết của mô hình nhỏ: khi demo chỉ dùng câu một yêu cầu |

### T4. Rà và trình (`chuyenvien.an`, trên 1.000656)

| # | Thao tác | Mong đợi |
|---|---|---|
| 1 | Trên bìa: mở lần lượt các tab «Tờ khai», «Giấy tờ», «Quy trình», «Quy tắc» (và **Sửa thông tin**) | Mỗi đề xuất AI phải được Giữ hoặc Bỏ từng cái; **không** có nút «Giữ cả» |
| 2 | Quy tắc: bấm **Nhắn trợ lý** rồi **Lượt mới** nếu muốn trợ lý đề xuất quy tắc | Đề xuất quy tắc hiện trong tab «Quy tắc», chưa áp dụng cho tới khi rà |
| 3 | Bấm «Còn N việc» để nhảy tới việc đầu tiên, làm hết cho tới «Không còn việc nào trước khi trình» | Nút **Trình duyệt** bấm được |
| 4 | **Trình duyệt** | Câu hỏi xác nhận mở ngay tại chỗ; xác nhận thì thủ tục sang «chờ duyệt», dòng dưới nút ghi «Đang chờ Lãnh đạo Sở duyệt.» và các ô sửa khoá |

### T5. Hai người, hai vai (`chuyenvien.binh`, `lanhdao.so`)

| # | Thao tác | Mong đợi |
|---|---|---|
| 1 | `chuyenvien.binh` mở 2.000635 (lượt của `chuyenvien.an` ở T1) | Bìa hồ sơ; dải việc một dòng, việc lỗi (nếu có) chỉ ghi chữ, không có Thử lại; mở **Nhắn trợ lý** thấy «Đây là lượt của chuyenvien.an…», không có ô nhắn, có nút **Lượt mới** |
| 2 | `lanhdao.so` mở **Xưởng** → 1.000656 | Bìa chỉ đọc: không có «Trình duyệt», «Còn N việc», «Nhắn trợ lý», Thử lại; bốn tab đọc được |
| 3 | `lanhdao.so` → **Chờ duyệt** | Gói 1.000656 là một thẻ; duyệt được (người duyệt khác người soạn). `chuyenvien.an` tự duyệt gói của mình thì bị chặn |

### T6. Lỗi và giới hạn

| # | Thao tác | Mong đợi |
|---|---|---|
| 1 | Tắt Ollama (`osascript -e 'quit app "Ollama"'`) giữa lượt | Mắt xích việc dùng mô hình báo «Lỗi» bằng tiếng Việt và có **Thử lại**; bật lại Ollama, bấm Thử lại thì dải việc chạy tiếp |
| 2 | Bấm **Dừng** khi lượt đang chạy | Lượt dừng, các mắt xích đang chạy ghi «Đã dừng» |
| 3 | Thả tệp `.doc` hoặc tệp trên 10 MB vào khay | Dòng báo lỗi hiện ở danh sách dưới cả ba khay, **Dựng** chưa gửi |
| 4 | Thả 6 tệp | Báo quá 5 tệp |
| 5 | Hai tệp cùng nhãn «Mẫu tờ khai» | Báo chỉ được một Mẫu tờ khai, tệp cũ chuyển sang khay khác |
| 6 | Bấm **Dựng** khi một lượt khác của mình đang chạy cho mã đó | Dòng báo «Đang có một lượt chạy cho thủ tục này. Bạn mở lượt đó từ danh sách thủ tục.» |
| 7 | Gõ một mã hoặc thả một tệp lên bàn trống, rồi bấm «← Danh sách thủ tục» | Câu hỏi hiện ngay dưới nút: «Tiếp tục sửa» giữ nguyên mã và tệp, «Bỏ thay đổi» về danh sách |

### T7. Bề rộng và trợ năng

| # | Thao tác | Mong đợi |
|---|---|---|
| 1 | Thu cửa sổ dưới 1100px (hoặc bật «Chữ lớn») | Sân khấu một cột (tờ đang đọc ở trên, quy trình đang mọc ở dưới); bốn tab của bìa thành một hàng cuộn ngang có nút |
| 2 | Chỉ dùng bàn phím đi hết T1 | Mọi nút tới được bằng Tab (tới được «Dựng»); ← → đổi giữa các tab của bìa; `Esc` đóng ngăn kéo |
| 3 | Bật «Giảm chuyển động» của hệ điều hành | Không có chuyển động bay hay nháy; các ô tờ khai hiện cùng lúc, sân khấu hiện trạng thái cuối |

## 4. Kịch bản demo (khoảng 6 phút)

Chạy trước T1 và T2 một lần trên máy demo trong ngày, để Ollama đã nạp mô hình (lần đầu chậm).

1. **(30 giây) Vấn đề.** «Mỗi tỉnh tự soạn quy trình nội bộ cho hàng trăm thủ tục. TP.HCM ban hành 201 quy trình trong một quyết định. Cán bộ Sở phải chép tay từ Word vào hệ thống.» Mở nhanh `qt-1.000656-dang-ky-khai-tu.docx` để khán giả thấy văn bản thật.
2. **(2 phút) T2 rút gọn.** Gõ mã 1.000656, thả ba tệp thật vào ba khay, điền tên và nơi nộp, bấm **Dựng**. Trong lúc chạy, chỉ vào dải việc và các tờ giấy: «Trợ lý làm gì, bằng công cụ nào, mất bao lâu, đều hiện ở đây.»
3. **(1 phút) Dấu vết.** Bấm **Xem dấu vết**, chọn dòng «Phác quy trình»: kỹ năng, thời gian, kết quả. Bấm «Trích căn cứ»: «Văn bản này không nêu Điều nào có trong kho, nên trợ lý không đoán mà nói cán bộ tự chọn.»
4. **(1 phút) Sửa một câu.** T3 bước 1–4: nhắn thêm bước Lãnh đạo ký duyệt ở ngăn kéo «Nhắn trợ lý», thẻ liệt kê đúng cái đã thêm, sơ đồ tô sáng, cán bộ bấm Giữ. «AI đề xuất, người duyệt từng cái.»
5. **(1 phút) Duyệt.** Chuyển sang cửa sổ `lanhdao.so`, mở **Chờ duyệt**, cho thấy gói một thẻ. (Nếu chưa kịp rà hết ở bước 4 thì dùng một thủ tục đã trình sẵn trước buổi demo.)
6. **(30 giây) Mở.** Mô hình `qwen3:4b` chạy trên máy, không gửi dữ liệu ra ngoài; mã nguồn Apache-2.0.

Phương án dự phòng: nếu mô hình chậm hay lỗi, dùng T1 (thủ tục mẫu, hai tệp nhỏ) thay cho bước 2, rồi mở một lượt đã chạy xong trước đó (bìa hồ sơ) để nói về dấu vết.

## 5. Bảng kết quả

Chép bảng này vào Issue hoặc ghi chú của lần chạy.

| Bước | Ngày | Người chạy | Kết quả (Qua / Lỗi) | Ghi chú (N việc, thời gian lượt, mã lượt) |
|---|---|---|---|---|
| T1 | 26/11/2026 | chuyenvien.an (script Playwright) | Qua | Lượt 39 s, 10 thẻ; còn 3 việc (5 ô tờ khai chưa rà, thiếu bước giải quyết ở Thông tin, 7 bước chưa giữ). Bấm thẻ «Phác quy trình» mở «Dấu vết» đúng việc (kỹ năng `phac-quy-trinh-qd3424`, 17,0 s). Tải lại giữ 10 thẻ. «Đề xuất quy tắc» ra 0 quy tắc từ 3 Điều luật |
| T2 | 26/11/2026 | chuyenvien.an (script Playwright) | Qua | Nhãn tệp đoán đúng cả ba. Hỏi tên rồi nơi nộp đúng câu. Lượt 30 s; tờ khai đọc 19 ô, quy trình 7 bước khớp QTNB 32 (một cửa → lãnh đạo phòng → công chức hộ tịch → lãnh đạo phòng → lãnh đạo UBND xã → văn thư → trả kết quả), tự sửa thiếu bước kết thúc; còn 6 việc. Nhãn ô giữ dấu chú thích «(2)» và dòng chấm của mẫu; hai ô «Ngày, tháng, năm sinh» (người yêu cầu và người chết) chưa ghi rõ người |
| T3 | 26/11/2026 | chuyenvien.an (script Playwright) | Lỗi (bước 2) | Câu một yêu cầu: 5,8 s; thẻ liệt kê «Thêm: Ký duyệt kết quả trước khi trả kết quả», «Sửa: Phê duyệt kết quả (bước kế)», «Sửa: Trả kết quả sau khi được ký duyệt (tên)», «Không đổi: 5 bước»; kiểm lại cấu trúc không thấy lỗi. Nhưng sơ đồ sai ý: b5 «Phê duyệt kết quả» rẽ hai nhánh không nhãn sang b6 «Phát hành» **và** b8 mới, cả hai cùng về b7; mô hình còn đổi tên b7. Kiểm cấu trúc không bắt lỗi nhánh rẽ không có điều kiện. Bước 3–5 qua: «Rà Quy trình» tô sáng 3 bước (b5, b7, b8), dải trợ lý mở/đóng bằng `Esc` và trả focus, «Giữ» bỏ tô sáng. Câu hai yêu cầu (bước 6): lần này làm cả hai (gộp b1+b2, thêm «Thu lệ phí»), thẻ liệt kê đúng, nhưng «Thu lệ phí» cũng thành nhánh rẽ từ b1 song song với b3 |
| T4 | | | | |
| T5 | | | | |
| T6 | | | | |
| T7 | | | | |
