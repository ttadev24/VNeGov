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
# Thiết kế M08: Người dân và giọng nói

Trạng thái: đã duyệt. Ngày 08/11/2026. Người làm: toilact. Triển khai theo 10 lát cắt (mục 12). ADR: [0016 giọng nói tại chỗ](../adr/0016-giong-noi-tai-cho.md), [0017 nhân vật 3D](../adr/0017-nhan-vat-3d.md).

Quy ước: mục nào ghi *(người viết)* là quyết định của người viết thiết kế, người dùng chưa trực tiếp chọn; còn lại do người dùng chốt trong buổi thiết kế 08/11.

## 1. Ý định

Khán giả quét QR trên điện thoại, **nói** câu hỏi, nhân vật 3D **đọc** câu trả lời có trích dẫn, rồi **tạo hồ sơ không cần đăng ký**. Người cao tuổi dùng được mà không cần ai cầm tay.

Tiêu chí xong (từ bảng việc): quét QR, nói câu hỏi, nhân vật 3D đọc câu trả lời có trích dẫn, tạo hồ sơ mà không cần đăng ký.

## 2. Mục tiêu, ngoài phạm vi, điều không được xảy ra

Mục tiêu:

- Giọng nói hai chiều chạy **hoàn toàn trên máy của đội**: không gửi giọng của dân ra dịch vụ nước ngoài.
- Tài khoản khách tự hết hạn; hồ sơ khách đi đúng luồng thật.
- Chế độ người cao tuổi là luồng riêng, không chỉ là chữ to.
- Nút "Gọi cán bộ hỗ trợ", tiến độ hồ sơ theo bước, chỉ mục trợ lý phủ toàn kho.

Ngoài phạm vi M08:

- **HTTPS, tên miền, VPS, WireGuard**: thuộc việc hạ tầng riêng (cửa ngõ Caddy, đường hầm WireGuard). M08 phát triển và kiểm trên `localhost`. Đây là ràng buộc của trình duyệt (micro chỉ chạy trong *secure context*), không phải cắt phạm vi: điện thoại khán giả chỉ dùng được micro khi việc hạ tầng xong.
- Đo giọng nói trong điều kiện thật với nhiều giọng: M13.

Điều không được xảy ra:

- Hệ thống **nói ra** một câu do mô hình viết chưa qua kiểm tra trích dẫn và con số. Lời đã nói không rút lại được.
- Có endpoint đọc chữ tùy ý (biến hệ thống thành máy đọc bất cứ thứ gì).
- Một chức năng nào đó chỉ chạy được khi bật nhân vật 3D.
- Lệnh cài README trên máy sạch hỏng vì giọng nói.

## 3. Hiện trạng (đã kiểm trên `main`, 08/11)

- `POST /public/ask` đã có RAG, `validateCitations`, `grounded` (kiểm số), chuyển cán bộ bằng câu `REFERRAL`, hàng đợi `llmQueue`. Trả lời không stream, mỗi câu 12–16 giây ([đánh giá](../danh-gia-tro-ly.md)).
- Không có mã mic hay âm thanh, không ASR, TTS, nhân vật, tài khoản khách, nút gọi cán bộ, chế độ cao tuổi, tiến độ theo bước.
- `main` còn một vai `officer`, một bước `review`; ba vai và luồng nhiều bước nằm ở PR #20 (M04), đang xung đột với `main`.
- `globals.css` chưa theo token của `DESIGN.md` (việc M11). M08 dùng tên token của `DESIGN.md`; token nào chưa có thì thêm đúng tên đó.

## 4. Luồng giọng nói

```text
chạm micro ─► AudioWorklet ─► WebSocket /public/transcribe/live ─► chữ hiện dần (sửa được)
   (âm thanh 16 kHz liên tục)     │ mỗi 0,5 giây: asr (hàng đợi riêng)   │ gửi
                                  ▼                                       ▼
                          Gipformer / sherpa-onnx           POST /public/ask (không đổi lõi)
                                                                    │ kiểm trích dẫn + số
                                                                    ▼
                                            { kind, text, citations, speechId }
                                                                    │
                                     GET /public/speech/:speechId ◄─┘
                                                │ tts (hàng đợi riêng)
                                                ▼
                                    âm thanh ─► đọc to + chữ sáng theo lời + khẩu hình
```

- **Chạm để nói**: chạm bắt đầu, chạm lần nữa để dừng; tự dừng khi im lặng khoảng 2 giây hoặc sau 30 giây. Nút dùng được bằng bàn phím (Enter/Space), có nhãn trạng thái bằng chữ.
- **Chữ hiện dần lúc đang nói**: cứ 0,5 giây BFF gửi về chữ của toàn bộ phần đã nghe (chữ cũ có thể được sửa khi có thêm ngữ cảnh), và khi người dùng dừng thì chữ cuối thay vào. Chữ hiện trong ô nhập để người hỏi **sửa trước khi gửi**; ô gõ phím luôn có. Bản chữ chịu giới hạn 500 ký tự như `/public/ask`.
- **Không phải secure context** (HTTP qua IP, không phải `localhost`) hoặc dịch vụ giọng nói vắng: ẩn micro và nút đọc to, hiện một dòng giải thích; gõ phím vẫn chạy.
- *(người viết)* `/public/transcribe` nhận `audio/*`, giới hạn kích thước và độ dài, rate limit theo IP (sau proxy dùng `TRUST_PROXY`).
- **TTS chỉ đọc văn bản server đã kiểm**: chi tiết ở [thiết kế lát 3](2026-11-08-doc-to-design.md). Tóm tắt: `/public/ask` trả `speech: [{ start, end, token }]`, mỗi mã là một câu đọc ký HMAC (không lưu ở server, hạn 24 giờ); `GET /public/speech/:token` trả một câu đã kiểm. Được đọc: câu trả lời đã qua `validateCitations` và `grounded`, câu server dựng từ dữ liệu phường (`choose-ward`, `ask-district`, ngoài tỉnh) và câu cố định (chuyển cán bộ, hệ thống bận).
- Chữ đọc bỏ ngoặc vuông; số hiệu văn bản, số 0 đứng đầu, "TP.", mã mẫu và URL được lớp chuyển chữ của BFF xử lý **sau** kiểm tra, phần còn lại để `sea-g2p`. Trích dẫn chỉ hiện trên màn hình.
- **Mỗi câu được ASR nghe lại trước khi phát**: dãy từ chỉ số phải khớp đúng, sai thì sinh lại, vẫn sai thì không phát câu đó. Vắng `asr` thì tắt đọc to.
- *(người viết)* Hai hàng đợi riêng, tách khỏi hàng LLM, dùng lại `createQueue` của `app/server/llmQueue.js`: `ASR_CONCURRENCY`, `TTS_CONCURRENCY` (mặc định 1, xếp hàng theo từng câu), `VOICE_MAX_WAIT_SECONDS`. Hết chỗ: 503 "Hệ thống đang bận", giao diện mời gõ phím hoặc đọc chữ.

## 5. Dịch vụ giọng nói

Chi tiết và giấy phép: [ADR 0016](../adr/0016-giong-noi-tai-cho.md).

- **ASR: Gipformer 1.5** (g-group-ai-lab, MIT) chạy bằng **sherpa-onnx** (Apache-2.0) trong dịch vụ `voice/asr/server.py` *(người viết; thay PhoWhisper sau lần thử đầu, xem ADR 0016)*.
- **TTS: VieNeu-TTS v3 Turbo fp32** (Apache-2.0) chạy ONNX trên CPU, trong dịch vụ `voice/tts/server.py` của dự án; **Nano** là dự phòng cho máy yếu qua `TTS_MODEL` *(đổi sau spike 08/11: Turbo chạy CPU arm64 với RTF 0,38, xem ADR 0016)*. Giọng mặc định "Adam bựa", đổi qua `TTS_VOICE`. Chỉ dùng giọng có sẵn; không mở tính năng nhân bản giọng.
- **Bật sẵn** trong lệnh cài README: hai dịch vụ `asr`, `tts` chạy CPU trên amd64 và arm64; GPU là overlay như `app/compose.gpu.yml`; `compose.no-voice.yml` (theo mẫu `compose.no-llm.yml`) để tắt. `smoke.sh` kiểm cả hai.
- Chỉ nghe trong mạng Docker, không mở cổng ra máy chủ. Ảnh build từ Dockerfile trong repo, phiên bản ghim. Mô hình chọn qua `ASR_MODEL`, `TTS_MODEL`; `mem_limit` qua `.env` *(người viết)*.
- **GX10 chưa biết khi nào có máy**: mặc định cỡ CPU, thận trọng (Nano, concurrency 1). Lát đo (mục 12, lát 8) cập nhật cấu hình và ADR 0011 khi có số.

## 6. Nhân vật 3D

Chi tiết: [ADR 0017](../adr/0017-nhan-vat-3d.md).

- **Dựng bằng code** từ hình khối `three` (MIT), không có tệp mô hình. Cách điệu, thân thiện; không dùng hình người thật, quốc huy, quân hàm, trang phục ngành, biểu trưng cơ quan.
- Bốn trạng thái: **chờ, đang nghe, đang tìm căn cứ, đang nói**. Trạng thái hiện thêm bằng chip chữ (DESIGN.md: trạng thái luôn có chữ và biểu tượng).
- Khẩu hình theo biên độ âm thanh đọc (Web Audio `AnalyserNode`), không cần bộ âm vị tiếng Việt. Chữ trả lời sáng theo tiến độ phát.
- **Chỉ nói sau khi câu trả lời qua kiểm tra**: khi đang tìm căn cứ, nhân vật ở trạng thái chờ đợi, không nói gì.
- **Mặc định bật trên mọi màn hình**, tải trễ (`import()`) sau lần chạm micro đầu. **Tự tắt** khi `prefers-reduced-motion`, thiếu WebGL, hoặc ở chế độ người cao tuổi. Luôn có nút tắt và tạm dừng; lựa chọn nhớ trên máy.
- Vị trí: trong một `.card` cạnh câu trả lời, chip trạng thái (DESIGN.md mục màn hình Hỏi đáp). Tắt nhân vật thì nói và đọc vẫn chạy đủ.

## 7. Tài khoản khách

- Nút **"Dùng thử với tư cách khách"** ở màn Tạo hồ sơ khi chưa đăng nhập. Hỏi, xem thủ tục, kiểm chứng giấy không cần đăng nhập như hiện nay.
- Khách là **user Keycloak thật**, vai `citizen`, tên `khach-<ngẫu nhiên>`, thuộc tính `expires_at`; nhờ vậy RLS theo `owner`, biến `initiator` và việc bổ sung không đổi *(người viết)*.
- *(người viết)* Client Keycloak riêng `vnegov-guest`, service account chỉ có quyền `manage-users` của realm; bí mật nằm trong OpenBao `kv/app`. `POST /public/guest` tạo user với mật khẩu ngẫu nhiên không bao giờ hiện, lấy token rồi trao cho `keycloak-js` khởi tạo. Token và refresh token lưu trên máy để khách tải lại trang vẫn còn phiên; phiên của khách tối đa 24 giờ. Rủi ro: một lỗi XSS lấy được token khách; khách chỉ có quyền `citizen` của chính mình.
- **Sống 24 giờ**. Hết hạn, worker dọn trong BFF (theo mẫu ticker gói) xóa user Keycloak, hồ sơ, tiến trình Flowable, tệp đính kèm, tệp PDF. **Giấy đã cấp** nằm trong sổ ghi append-only nên giữ dòng, tự **thu hồi** với lý do "dữ liệu thử hết hạn"; `/v` hiện "Đã thu hồi – dữ liệu thử hết hạn" *(người viết)*.
- Giới hạn mặc định, đều đổi qua `.env`: **3 hồ sơ mỗi khách**, **tạo khách 5 lần mỗi giờ mỗi IP**, **tối đa 500 khách cùng lúc**.
- Nhãn **"DỮ LIỆU THỬ"** trên hồ sơ khách, trên giấy của khách và trang `/v`. Hàng việc cán bộ hiện chip đó và có bộ lọc; hồ sơ khách được cán bộ (đội trên sân khấu) xử lý như hồ sơ thường *(người viết)*.
- Dữ liệu cá nhân: form của khách có dòng **"Không nhập thông tin thật"**; đó là biện pháp chính, cùng với xóa sau 24 giờ. Không mâu thuẫn quy tắc "không commit dữ liệu công dân thật": dữ liệu khách chỉ nằm trong CSDL đang chạy, không vào repo.
- Realm chỉ nạp lần đầu: instance đang chạy phải dựng lại volume Keycloak (ghi README và CHANGELOG như M04).

## 8. Gọi cán bộ hỗ trợ

- Nút có ở **mọi màn hình người dân**, nổi bật ở chế độ người cao tuổi.
- Bấm: tạo yêu cầu hỗ trợ kèm đoạn hội thoại hiện tại (có giới hạn), phường, số điện thoại gọi lại (tùy chọn). **Một cửa** thấy ở `/can-bo`, bấm "Đã nhận" rồi "Xong"; người dân thấy trạng thái.
- *(người viết)* Mở rộng `api.referred_questions` bằng migration `008_*`: người gửi, phường, đoạn hội thoại, số gọi lại, trạng thái `moi` / `da-nhan` / `xong`. Số điện thoại bị xóa khi `xong` hoặc sau 24 giờ.
- Phụ thuộc M04 (vai `mot-cua`): M04 đã vào `main` (PR #37). Chi tiết chốt ở [2026-11-09-nguoi-cao-tuoi-goi-can-bo-design.md](2026-11-09-nguoi-cao-tuoi-goi-can-bo-design.md), thay mục này ở những chỗ khác nhau (bảng riêng `api.support_requests`, mã theo dõi, ai cũng gửi được).

## 9. Chế độ người cao tuổi

- **Luồng riêng từng bước** cho Hỏi đáp, Tạo hồ sơ, Hồ sơ của tôi: mỗi màn hình một việc (một ô mỗi bước), nút Tiếp/Quay lại, micro to ở giữa, luôn có "Gọi cán bộ hỗ trợ".
- Theo `DESIGN.md`: chữ thân 20px, nút 56px, không cuộn ngang, tương phản theo cặp đã duyệt, vùng chạm ≥ 44px.
- Bật bằng nút **"Chữ lớn, dễ dùng"** ở đầu trang hoặc QR riêng (tham số trên địa chỉ); nhớ trên máy. Ở chế độ này nhân vật 3D tự tắt.

## 10. Tiến độ hồ sơ theo bước

- "Hồ sơ của tôi" hiện mẫu **Path** của `DESIGN.md` (bước đánh số, chữ và biểu tượng) theo các bước của `luong.yaml` M04: `tiep-nhan`, `tham-dinh`, nhánh `xac_minh` nếu có, `ky`, `tra-ket-qua`; kèm hạn bằng lời người dân hiểu ("Còn 5 giờ làm việc").
- *(người viết)* Ánh xạ từ lịch sử hoạt động Flowable sang bước. Phụ thuộc M04.

## 11. Chỉ mục toàn kho

- Mọi gói trong Kho, cả gói lớp quốc gia chưa cài, vào `api.chunks` với một `source_kind` mới.
- *(người viết)* Thủ tục chưa xuất bản ở instance: vẫn trả lời, nói rõ "phường này chưa cung cấp trực tuyến", ẩn nút "Tạo hồ sơ". Cùng mã thủ tục thì ưu tiên bản đã cài tại instance.
- Thêm ca vào `app/eval/assistant-cases.json`, chạy `eval-assistant.sh`, ghi kết quả ở `docs/danh-gia-tro-ly.md`.

## 12. Lát cắt PR (thứ tự làm)

Độc lập M04, làm ngay:

1. **Spec và ADR** (tài liệu này, ADR 0016, 0017): docs-only, thẳng `main`. `COPYRIGHT.md` và README "Giấy phép" được cập nhật ở lát thêm phụ thuộc tương ứng, khi phiên bản đã ghim.
2. **`feat/nhan-giong-noi`**: dịch vụ `asr`, `/public/transcribe`, hàng đợi giọng nói, nút chạm để nói, chữ đã nghe sửa được, ẩn khi không secure context hoặc vắng dịch vụ, `compose.no-voice.yml`.
3. **Đọc to** ([thiết kế lát 3](2026-11-08-doc-to-design.md)), ba PR: `feat/dich-vu-doc` (dịch vụ `tts`, job CI `voice` trên amd64), `feat/loi-doc` (chuyển chữ đọc, mã lời đọc, `/public/speech/:token`, ASR nghe lại), `feat/nut-doc-to` (giao diện, chữ sáng theo câu, tự đọc khi hỏi bằng giọng).
3b. **`feat/tu-khoa-giong-noi`**: bộ thử ASR (giọng tổng hợp và giọng thu thật), `scripts/eval-asr.sh`, từ khoá ưu tiên từ tên phường và thủ tục nếu số đo tốt hơn.
4. **`feat/tai-khoan-khach`**: client `vnegov-guest`, `/public/guest`, nhãn DỮ LIỆU THỬ, giới hạn, worker dọn và thu hồi giấy. *(Đưa lên trước nhân vật 3D ngày 08/11: thuộc tiêu chí xong và rủi ro cao hơn.)*
5. **`feat/nhan-vat-3d`**: nhân vật dựng bằng code, bốn trạng thái, khẩu hình từ `GainNode` của trình phát lát 3, tải trễ, nút tắt, tự tắt theo điều kiện.
6. **`feat/nguoi-cao-tuoi`**: chế độ và luồng từng bước cho Hỏi đáp, Tạo hồ sơ, Hồ sơ của tôi; tự đọc "Luôn luôn". *(Đổi 09/11: làm **sau** lát 10 `feat/goi-can-bo`, vì chế độ này cần nút Gọi cán bộ có thật; xem [thiết kế](2026-11-09-nguoi-cao-tuoi-goi-can-bo-design.md).)*
7. **`feat/chi-muc-toan-kho`**: chỉ mục toàn kho và eval.
8. **Đo trên GX10**: độ trễ ASR và TTS, RAM toàn cụm, tải giọng nói; chốt GPU, `mem_limit`, concurrency.

Song song: giải xung đột PR #20 trên nhánh `feat/ba-vai` bằng merge `main` (không force-push), để người dùng merge.

Sau khi M04 vào `main`:

9. **`feat/tien-do-ho-so`**: Path theo bước và hạn cho người dân, cả bản người cao tuổi. *(Xong 09/11: [thiết kế](2026-11-09-tien-do-ho-so-design.md).)*
10. **`feat/goi-can-bo`**: migration `008`, nút ở mọi màn hình người dân, hàng Một cửa ở `/can-bo`. *(Đổi 09/11: M04 đã merge, nên lát này làm **trước** lát 6.)*

Mỗi lát đi nhánh, PR, CI, merge commit. Mỗi lát chạy `npm test`, `npm run lint`, `uvx reuse lint` và các script theo bảng `CONTRIBUTING.md`; lát có giao diện kiểm ở 390px và 1280px theo checklist `DESIGN.md`.

## 13. Kiểm thử

- Test đơn vị `node --test` cho route mới, stub `asr` và `tts` qua `buildApp(deps)`: chỉ đọc được `speechId` hợp lệ; câu chưa qua kiểm tra không có `speechId`; 503 khi hàng đầy; giới hạn kích thước âm thanh; giới hạn khách.
- Test SQL cho `008`.
- `e2e.sh`: khách tạo hồ sơ; dọn khách hết hạn và thu hồi giấy; không có đường đọc chữ tùy ý; trang mới mở được (thêm vào danh sách trang tĩnh ở `app/server/index.js`).
- `smoke.sh`: `asr` và `tts` sống.

## 14. Rủi ro

| Rủi ro | Mức | Xử lý |
|---|---|---|
| HTTPS không có người nhận: điện thoại khán giả không bật được micro | Cao | Việc hạ tầng riêng; M08 chạy đúng sau bất kỳ proxy HTTPS nào; không HTTPS thì vẫn gõ phím |
| Repo phải Public trước 07/12, chưa có người chịu trách nhiệm | Cao | Đội chốt người và ngày (C2, M14-T08) |
| GX10 chưa chạy lần nào; ASR + TTS + LLM + ba instance có thể quá tải | Vừa | Hàng đợi riêng, `mem_limit`, mặc định CPU; lát 8 đo |
| Nguồn gốc dữ liệu huấn luyện của TTS và ASR | Vừa | Ghi rõ ở ADR 0016 |
| TTS đọc sai một con số | Cao | ASR nghe lại từng câu trước khi phát; không qua thì không phát ([thiết kế lát 3](2026-11-08-doc-to-design.md) mục 8) |
| Turbo cần 1,9 GiB RAM trên CPU | Vừa | `TTS_MEM_LIMIT`, Nano dự phòng, lát 8 đo |
| Token khách lưu trên máy bị lấy qua XSS | Thấp | Khách chỉ có quyền `citizen`, sống 24 giờ |
| Lịch: khoảng 25 người-ngày, hạn bảng việc 06–10/11 đã qua | Cao | Xếp lại theo mục 12, không cắt phạm vi; hạn thật là 17:00 06/12 |

