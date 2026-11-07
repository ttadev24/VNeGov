<!--
============================================================================
VNeGov — Chính Quyền Số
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
# Thiết kế M02: Gói thủ tục và Kho

Trạng thái: đã duyệt và đã làm trên nhánh `feat/goi-thu-tuc` (chờ merge). Những chỗ bản làm ra khác bản thiết kế ban đầu ở mục 16. Ngày 06/11/2026, hạn module 10/11/2026.

Ghi chú sau M03 (07/11/2026): phần ký và tin cậy mô tả ở đây (khoá Ed25519 sinh từ `PACKAGE_SIGNING_SEED`, ghim khoá theo dấu vân tay, `NATIONAL_PUBLIC_KEY`, gói định dạng 1) đã được thay bằng chuỗi chứng thư mô phỏng trong OpenBao và gói định dạng 2. Tài liệu này giữ nguyên như lúc duyệt; thiết kế hiện hành của phần đó: [2026-11-07-chu-ky-so-design.md](2026-11-07-chu-ky-so-design.md).

## 1. Ý định

Một thủ tục làm xong ở một tỉnh phải cài được ở tỉnh khác như cài một gói phần mềm: tìm, cài, tùy biến, cập nhật, gỡ, tải về. Đây là cốt của câu chuyện "Một tỉnh làm, cả nước cài", và là nền của Hồi 5 (lan tỏa) và Hồi 6 (luật đổi).

Niềm tin nằm ở chữ ký, không ở đường đi: gói đến qua mạng, qua tỉnh bạn hay qua USB đều bị kiểm như nhau. Vì vậy khi Nguồn quốc gia tắt, các tỉnh vẫn cài được của nhau.

**Tiêu chí xong:** Đồng Nai cài gói TP.HCM trong 30 giây, tắt Nguồn quốc gia vẫn cài được. Kịch bản kiểm thử đầy đủ ở mục 11.

## 2. Mục tiêu, ngoài phạm vi, điều không được xảy ra

**Mục tiêu:** đủ 17 việc của M02 (danh sách ở phụ lục; việc 18, tách route, đã xong trên `main`), xếp thành các lát chạy được theo thứ tự ở mục 12.

**Ngoài phạm vi:**

- Lớp quốc gia cho `1.000894`, `1.001193`, `1.004873`: ba thủ tục này trích Nghị quyết 18/2026/NQ-HĐND của TP.HCM nên chưa tách được phần trung ương. Chúng là gói tỉnh tự soạn của TP.HCM. Chỉ `2.000815`, hoàn toàn dựa trên văn bản trung ương, có lớp quốc gia thật.
- Gói chở văn bản luật: kho luật vẫn nạp qua `seed()` từ `app/data/laws/` ở mọi instance. M07 thêm luật mới vào đó, nên căn cứ mới có mặt ở mọi instance dùng cùng bản mã. `shortcut: gói có thể mang văn bản luật sau này, khi có nguồn luật ký được`.

- OpenBao, cây chứng thư, thu hồi khoá: M03. M02 chỉ ký Ed25519 tối thiểu.
- Ba vai, BPMN nhiều bước, giờ làm việc thật: M04. Số giờ trong `luong.yaml` chưa làm luồng chạy thay đổi.
- Nạp hàng loạt thủ tục từ Cổng DVC quốc gia: chưa có điều khoản dữ liệu, không thuộc 17 việc.
- Bộ chọn "Xem như ngày", AI soạn cập nhật, bảng tác động luật: M07. M02 chỉ để lộ hàm `applyDue(asOf)`.
- Đặc tả v1.0 hoàn chỉnh và công cụ kiểm gói độc lập: M12. M02 chỉ có bản nháp JSON Schema.

**Không được xảy ra:**

- Gói bị sửa dù một byte mà vẫn cài được.
- Nguồn quốc gia tắt làm hỏng thao tác cài từ tỉnh bạn.
- Lỗi một nguồn làm cả thẻ Tìm gói trắng.
- Nâng cấp làm hồ sơ đang chạy đổi phiên bản hoặc gãy.
- Lệnh cài từ sạch trong README đổi hoặc gãy: `./scripts/init-env.sh && docker compose up -d` vẫn chạy một instance, không cần nguồn nào.
- Nói quá trên sân khấu: gốc tin cậy, khoá của Bộ và dữ liệu mẫu đều là mô phỏng, phải có nhãn "Mô phỏng".

## 3. Ràng buộc

- Quy tắc PoF của dự án: phần phụ thuộc mới ghi `COPYRIGHT.md` và mục "Giấy phép" của README; mọi cấu hình đi qua `.env`; tệp mới có header; `uvx reuse lint` xanh.
- Giao diện theo `DESIGN.md`.
- Mã nhánh `feat/...`, qua PR. Migration mỗi module một tệp; M02 lấy số trống tiếp theo, dự kiến `app/sql/006_packages.sql`.
- Thời gian: 30.5 người-ngày ước tính, chỉ còn 4 ngày. Thứ tự ưu tiên cắt ở mục 12.

## 4. Định dạng gói

Một gói là một tệp `.tar.gz`, tên `<ma>-<nha_phat_hanh>-<phien_ban>.tar.gz`, ví dụ `2.000815-hcm-1.0.0.tar.gz`. Danh tính gói là bộ ba `ma/nha_phat_hanh@phien_ban`, ví dụ `2.000815/hcm@1.0.0`.

```
manifest.yaml       mã, phiên bản, lớp, nhà phát hành, hiệu lực, dựa trên, băm từng tệp
manifest.sig        chữ ký Ed25519 tách rời trên đúng các byte của manifest.yaml, mã base64
thu-tuc.yaml        lớp quốc gia: giấy tờ, thời hạn, lệ phí, căn cứ kèm đoạn trích
luong.yaml          lớp tỉnh: các bước, vai, số giờ
to-khai.yaml        lớp tỉnh: trường biểu mẫu
giay-ket-qua.yaml   lớp tỉnh: có cấp giấy không, thời hạn của giấy
ghi-de.yaml         lớp tỉnh, không bắt buộc: lệ phí do tỉnh quyết, kèm căn cứ của tỉnh
thu-tuc.jsonld      bản ghi GovernmentService đã ghép, để hệ thống khác đọc
nguon/              không bắt buộc: văn bản gốc (PDF)
```

`manifest.yaml`:

```yaml
dinh_dang: 1
ma: "2.000815"
ten: Chứng thực bản sao từ bản chính giấy tờ, văn bản
phien_ban: 1.0.0            # SemVer
lop: tinh                   # quoc-gia | tinh
nha_phat_hanh: hcm
hieu_luc_tu: 2026-11-06     # ngày bắt đầu áp dụng
tham_dinh: false            # người đã duyệt nội dung chưa
dua_tren:
  quoc_gia: 2.000815/quoc-gia@1.0.0   # null nếu là thủ tục tỉnh tự soạn
  tinh: null                          # gói tỉnh đã làm gốc, chỉ để ghi nhận nguồn gốc
tep:
  thu-tuc.jsonld: sha256:...
  luong.yaml: sha256:...
```

Quy tắc:

- Gói `quoc-gia` chỉ chứa `thu-tuc.yaml`.
- Gói `tinh` luôn mang **đủ** các tệp lớp tỉnh của nó. Vì vậy ghép lớp luôn chỉ là một lớp quốc gia cộng một lớp tỉnh; chuỗi `quoc-gia → hcm → dong-nai` không phải ghép ba tầng, `dua_tren.tinh` chỉ ghi lịch sử.
- Gói `tinh` chỉ được chứa `thu-tuc.yaml` khi `dua_tren.quoc_gia` là `null`: đó là thủ tục tỉnh tự soạn, không có lớp quốc gia.
- BPMN không nằm trong gói; máy sinh lúc cài bằng `toBpmn`.
- `thu-tuc.jsonld` chỉ dành cho người đọc ngoài. Lúc cài, máy tự ghép lại và không tin tệp này, nhưng băm của nó vẫn được kiểm.

Ánh xạ sang JSON-LD đang dùng trong `api.services`:

| Tệp | Trường JSON-LD |
|---|---|
| `manifest.yaml` | `identifier`, `name` |
| `thu-tuc.yaml` | `documentsRequired`, `processingTime`, `x:processingTimeNote`, `offers`, `legislation`, `x:jurisdiction`, `serviceType`, `provider`, `dcterms:source` |
| `to-khai.yaml` | `x:fields` |
| `giay-ket-qua.yaml` | `x:issuesCertificate`, `x:certificateValidityMonths` |
| `ghi-de.yaml` | `offers` thay cho `offers` của lớp quốc gia; `can_cu_them` nối vào `legislation`. Có `offers` thì phải có ít nhất một `can_cu_them`, đúng quy tắc mọi con số đều có căn cứ. |
| `luong.yaml` | `x:flow`: Xưởng đọc lại số giờ từ đây, rào chắn dùng; BPMN chưa dùng cho tới M04 |

Trong gói, mỗi căn cứ gồm `id` (mã Điều dạng `<slug>/dieu-<n>`) và `trich` (đoạn trích nguyên văn). `compose` chỉ đưa `id` vào `legislation`, nên JSON-LD trong `api.services` vẫn là danh sách mã như hiện nay; `validateService`, `serviceLd` và `notes.js` không đổi. `trich` chỉ sống trong gói, dùng cho rào chắn và màn hình so sánh. Máy tự lấy `trich` từ kho luật khi đóng gói (đầu Điều, tối đa 300 ký tự); người không gõ tay.

`luong.yaml`, đủ để M04 đọc tiếp:

```yaml
buoc:
  - { ma: tiep-nhan, ten: Tiếp nhận, vai: mot-cua, so_gio: 4 }
  - { ma: tham-dinh, ten: Thẩm định, vai: cong-chuc, so_gio: 16 }
  - { ma: ky, ten: Ký duyệt, vai: lanh-dao, so_gio: 4 }
```

Bản nháp JSON Schema cho từng tệp nằm ở `docs/spec/goi-thu-tuc/`, khai báo trong `REUSE.toml`. Lúc chạy, máy kiểm bằng mã viết tay cộng `validateService`; không thêm thư viện kiểm schema.

## 5. Chữ ký và niềm tin

- Mỗi nhà phát hành có một cặp khoá Ed25519, ký bằng `node:crypto`. Hạt khoá 32 byte nằm trong `.env` (`PACKAGE_SIGNING_SEED`), do `scripts/init-env.sh` sinh, nên máy sạch không cần `openssl`.
- `api.trusted_publishers` là kho khoá tin cậy. **Tắt hoặc xoá một nguồn không xoá khoá của nhà phát hành.**
- Kiểm gói dùng khoá của `nha_phat_hanh` ghi trong manifest, không dùng khoá của nguồn đã trả gói về. Nhờ vậy TP.HCM phát lại được gói của Bộ mà Đồng Nai vẫn kiểm bằng khoá Bộ.
- Thêm nguồn: BFF đọc khoá công khai trong danh mục, giao diện hiện dấu vân tay, cán bộ đối chiếu rồi xác nhận, giống `signed-by` của apt. Nguồn mặc định được ghim sẵn qua `.env`, không qua bước này.
- Gói của nhà phát hành chưa tin cậy bị từ chối, kèm hướng dẫn thêm nguồn. Kể cả khi tải lên từ USB.
- M03 sau này chỉ thay nơi giữ khoá và thêm chuỗi chứng thư. `verifyPackage` không đổi giao diện.

**Giới hạn đã biết:** danh mục không được ký, nên kẻ chen giữa có thể giấu bản mới. Máy từ chối cài bản thấp hơn bản đang chạy, trừ thao tác Quay lại. `shortcut: thay bằng danh mục ký ở M03 nếu còn thời gian`.

## 6. Mô hình dữ liệu

Migration `app/sql/006_packages.sql`, viết theo mẫu RLS của `003_ledger.sql`.

| Bảng | Nội dung |
|---|---|
| `api.trusted_publishers` | `id`, `name`, `public_key`, `fingerprint`, `added_by`, `added_at` |
| `api.package_sources` | `id`, `name`, `url`, `publisher_id`, `enabled`, `catalog` (bản đệm), `last_ok_at`, `last_error` |
| `api.packages` | `code`, `publisher_id`, `version`, `layer`, `effective_from`, `reviewed`, `based_on`, `manifest`, `signature`, `sha256`, `storage_key`, `origin_url`, `fetched_at`. Khoá chính là bộ ba danh tính. Tệp gói nằm trong SeaweedFS. |
| `api.installations` | `service_code`, gói đang chạy, gói quốc gia đang ghép, `previous` (gói trước đó), `scheduled` (gói hẹn), `scheduled_from`, `installed_at`, `installed_by` |
| `api.package_events` | chỉ thêm, nối chuỗi băm như `document_events`; `kind` là `cai`, `hen`, `nang-cap`, `go`, `quay-lai`, `tu-choi`. Có hàm `api.verify_package_ledger()`. |

`api.services` giữ nguyên vai trò: dòng này là phiên bản đang chạy của thủ tục, nên danh mục, biểu mẫu và trợ lý không phải sửa. Thủ tục không có dòng `api.installations` là thủ tục chưa đóng gói.

## 7. Luồng lõi: một đường cài duy nhất

`install(ref)` trong `app/server/packageStore.js` là đường duy nhất đưa một gói vào chạy. Cài mới, nâng cấp, quay lại, USB và xuất bản ở Xưởng đều đi qua đây.

1. **Lấy gói:** từ `api.packages` nếu đã có; nếu không, duyệt các nguồn đang bật; hoặc nhận từ tệp tải lên.
2. **Kiểm:** giải nén trong bộ nhớ, kiểm băm từng tệp, kiểm chữ ký, kiểm mã và phiên bản khớp ref yêu cầu.
3. **Lấy lớp nền:** nếu `dua_tren.quoc_gia` có giá trị, lặp lại bước 1, 2 cho gói đó. Tìm trên **mọi** nguồn đang bật, không chỉ nguồn của gói tỉnh.
4. **Ghép:** `compose(national, province)` trả về JSON-LD, theo ánh xạ ở mục 4.
5. **Rào chắn:** `validateService` và kiểm thêm: mọi `trich` có nguyên văn trong kho luật của instance; tổng `so_gio` không vượt `processingTime` (mục 8).
6. **Triển khai:** lưu tệp gói và dòng `api.packages` trước, rồi gọi `publish()` với `sync` rỗng như `seed()` đang làm. Lưu trước để lỗi lưu trữ không để lại một thủ tục đang chạy mà không có gói.
7. **Ghi sổ:** ghi `api.installations`, `api.package_events`.
8. **Sau khi báo xong:** chạy `syncChunks` nền. Lỗi ở bước này chỉ ghi log. Người dân nộp hồ sơ chỉ cần dòng `services` và bản triển khai Flowable, nên 30 giây không phụ thuộc mô hình embedding.

Lỗi ở bước 2 đến 5 không ghi gì vào `services` và Flowable, và ghi một sự kiện `tu-choi` kèm lý do.

Ba rào chặn thao tác nhầm:

- Cài đè một thủ tục đang có mà chưa đóng gói, của nhà phát hành khác, hoặc đang có bản nháp ở Xưởng: trả 409 kèm lý do, giao diện hỏi lại, gửi lại với `overwrite: true`.
- Cùng một mã đang cài dở: trả 409.
- Cài mới gói có `hieu_luc_tu` ở tương lai: từ chối, vì chưa có bản đang chạy để giữ tới ngày đó. Hẹn ngày chỉ dành cho nâng cấp.

**Gói quốc gia không chạy một mình.** Nó không có tờ khai nên không qua được `validateService`. Với gói `quoc-gia`, thao tác trên Kho là **Lấy về**: chạy bước 1, 2 rồi lưu vào `api.packages`, không có `api.installations`, không đụng `services` và Flowable. Sở tạo lớp tỉnh từ gói đó trong Xưởng. Thẻ Đã cài hiện gói này với nhãn "Chưa có lớp tỉnh".

Giải nén tar đọc gói từ nguồn ngoài nên phải chặt: tự viết bộ đọc và ghi ustar khoảng vài chục dòng, chỉ làm việc trong bộ nhớ, chỉ nhận tệp thường có tên trong danh sách ở mục 4 và `nguon/*.pdf`, từ chối tên trùng, `..`, đường dẫn tuyệt đối và liên kết. Tệp nén tối đa 10 MB, sau giải nén tối đa 30 MB (`maxOutputLength` của `zlib`).

Tiến độ cài trả về dạng NDJSON trên chính phản hồi của `POST /api/packages/install`, mỗi bước một dòng, nên không cần trạng thái công việc phía máy chủ.

### Xuất bản từ Xưởng (việc 15)

Xuất bản ở Xưởng đổi thành: dựng tệp gói → ký → `install()`.

- **Gắn lớp quốc gia:** nếu thủ tục đang có lớp quốc gia thì giữ nguyên. Nếu chưa có mà `api.packages` đang giữ gói `quoc-gia` cùng mã, bản mới nhất được gắn tự động. Không có thì đây là thủ tục tỉnh tự soạn: gói có `thu-tuc.yaml`, `dua_tren.quoc_gia` là `null`.
- **Có lớp quốc gia:** chỉ được đổi `to-khai`, `luong`, `giay-ket-qua`, lệ phí và căn cứ thêm của tỉnh. BFF so bản nháp với lớp quốc gia, đổi trường bị khoá thì trả 400 kèm danh sách lỗi; giao diện khoá sẵn các ô đó.
- **Số giờ:** Xưởng có thêm ô số giờ cho từng bước. Thủ tục chưa có `luong.yaml` nhận ba bước mẫu ở mục 4, số giờ chia theo thời hạn sao cho tổng không vượt.
- **Phiên bản:** gói mới do chính instance ký, `dua_tren.tinh` trỏ tới gói vừa dùng làm gốc. Bản đầu của nhà phát hành là `1.0.0`, các lần sau tăng số giữa.

`seed()` giữ nguyên cách làm: 4 thủ tục gốc vẫn `publish()` trực tiếp, hiện ở thẻ Đã cài với nhãn "Chưa đóng gói", và lần xuất bản đầu ở Xưởng biến chúng thành gói. Chỉ thêm biến `SEED_SERVICES` (mặc định `true`); stack Đồng Nai đặt `false`, vẫn nạp kho luật nhưng không có sẵn thủ tục, nếu không việc cài sẽ không chứng minh được gì.

## 8. Phiên bản, nâng cấp, gỡ

**Hai loại bản mới** hiện ở thẻ Cập nhật:

- Bản quốc gia mới của lớp nền đang ghép.
- Bản mới của nhà phát hành tỉnh đang dùng trực tiếp.

**Nâng cấp lớp quốc gia** (rebase): máy lấy lớp tỉnh đang chạy, đổi `dua_tren.quoc_gia` sang bản mới, ký thành gói mới của chính instance rồi `install()`. Luồng riêng của tỉnh giữ nguyên. Rào chắn chạy lại trên tổ hợp mới, và nếu fail thì màn hình so sánh báo đỏ và khoá nút Nâng cấp. Lớp quốc gia mới bỏ giấy tờ hay đổi thời hạn đều được xử lý bằng cách này, không cần logic xung đột riêng.

**Ngày hiệu lực:** ô "Nâng cấp từ ngày" mặc định là `hieu_luc_tu` và không nhận ngày sớm hơn. Ngày không muộn hơn hôm nay thì chạy ngay; ngày tương lai thì lưu `scheduled`. `applyDue(asOf)` chạy mỗi phút theo bộ đếm trong BFF, cùng chỗ với `startWorker`. M07 gọi lại hàm này với ngày "Xem như".

**Rào chắn số giờ:** `shortcut: 1 ngày = 8 giờ, thay bằng giờ làm việc thật ở M04-T08`.

**Hồ sơ đang chạy:** giữ nguyên phiên bản định nghĩa quy trình cũ trên Flowable. Đây là hành vi sẵn có của `publish()`.

**Quay lại:** `install()` gói ở `previous`. Logic băm A, B, A trong `publish()` đã làm A thành bản hiện hành.

**Gỡ:** đặt `services.status = 'nhap'`, chạy `syncChunks`, ghi sự kiện `go`. Danh mục và trợ lý đã lọc theo `xuat-ban`, nên thủ tục biến mất; hồ sơ đang chạy đi tiếp. Tệp gói giữ lại trong kho.

## 9. Liên thông

**Nguồn** là một địa chỉ HTTP gốc có `/packages/catalog.jsonld` và các tệp `.tar.gz` bên cạnh. Instance nào cũng là một nguồn.

**Danh mục** dùng từ vựng DCAT trên JSON-LD, sinh bằng `catalogLd` trong `ld.js`: `dcat:Catalog` có nhà phát hành và khoá công khai; mỗi gói là `dcat:Dataset` kèm `dcat:version`, nhà phát hành, `hieu_luc_tu`, `tham_dinh`, `dua_tren` và `dcat:distribution` có `downloadURL` tương đối, băm sha256.

**Mỗi instance liệt kê và phát lại mọi gói nó đang giữ**, gồm cả gói quốc gia đã cài làm lớp nền, kiểu apt mirror. Đây là chỗ làm được tiêu chí chính: Đồng Nai cài `2.000815/hcm@1.0.0`, cần `2.000815/quoc-gia@1.0.0`, Nguồn quốc gia đã tắt, thì lấy gói đó từ TP.HCM và kiểm bằng khoá Bộ đã ghim.

**Đọc nguồn** (`app/server/sources.js`): mọi nguồn đọc song song, mỗi nguồn giới hạn 5 giây, kết quả tốt lưu vào `catalog` để làm bản đệm. Nguồn lỗi chỉ ghi `last_error`, các nguồn khác không bị ảnh hưởng. Chỉ nhận `http` và `https`, `redirect: 'error'`, giới hạn 10 MB. Nguồn chỉ do vai `designer` thêm; không chặn địa chỉ nội bộ vì các instance nằm trong LAN.

**Nguồn quốc gia** là một dịch vụ nhỏ dùng lại image `app`, chạy `app/server/nationalSource.js`: lúc khởi động dựng các gói theo `app/data/national/releases.json`, ký bằng khoá mô phỏng, rồi phục vụ danh mục và tệp gói. Mặc định chỉ có `2.000815@1.0.0`. Dừng dịch vụ là nguồn tắt thật. Kiểm thử nâng cấp trỏ `NATIONAL_RELEASES` sang tệp có thêm bản `2.0.0` đổi `processingTime`.

**Đếm tỉnh đang dùng** (việc 10): đếm các danh mục đã biết có giữ gói này, cộng chính instance. Giao diện ghi "Có ít nhất N tỉnh trong các nguồn bạn biết". Không có đo đếm tập trung.

## 10. Nhiều instance trên một máy

Hướng dẫn riêng ở `docs/guides/nhieu-instance.md`; README vẫn chỉ nói một instance.

- `scripts/init-instance.sh <id>` sinh `.env.<id>`: cổng riêng, bí mật riêng, `INSTANCE_ID`, `INSTANCE_NAME`, `INSTANCE_PROVINCE_CODE`, `INSTANCE_AREAS_FILE`. Tệp này không được commit.
- Chạy: `docker compose --env-file .env.dong-nai -p dong-nai up -d`, với override `compose.instance.yml`.
- **Keycloak riêng từng instance**, để mô hình hai tỉnh là thật. Phải đưa `TOKEN_ISSUER`, `KC_HOSTNAME`, cổng và redirect URI ra biến môi trường. `NEXT_PUBLIC_KEYCLOAK_URL` được đóng lúc export, nên thêm `ARG` trong `app/Dockerfile` và `build.args` trong compose; mỗi instance một image.
- **Ollama dùng chung:** GPU 4 GB không chứa nổi hai bản. Stack thứ hai không chạy `ollama` và `ollama-pull`, `LLM_URL` trỏ sang stack đầu (`profiles` và `depends_on: !override`).
- **Đường lui nếu Keycloak riêng không chạy được trong lát 1:** dùng chung một realm với tài khoản Đồng Nai thêm vào, phần còn lại của mỗi stack vẫn riêng. Báo lại trước khi đổi.
- **Dữ liệu phường Đồng Nai:** tham số hoá `PROVINCE` và tệp ra trong `scripts/build-areas.mjs`, sinh `app/data/areas-dong-nai.csv` từ cùng nguồn MIT, khai báo trong `REUSE.toml`. `\copy` của `psql` không nhận biến, nên `app/compose.yml` gắn tệp theo `AREAS_FILE` vào một đường dẫn cố định và `app/sql/002_areas.sql` đọc đường dẫn đó. Mã tỉnh lấy từ dữ liệu gốc, không gõ tay.
- **Tài khoản Đồng Nai:** thêm một realm riêng trong `platform/keycloak/` gồm người dân, cán bộ, `designer`; mã phường lấy từ dữ liệu vừa sinh.
- **Bỏ gắn cứng TP.HCM:** `areas`, `provinceLd`, `areaServed` là P0 vì Hồi 5 đi qua. `assistant.js` và `issuing.js` đổi sang `INSTANCE_NAME` là P1. Mọi biến có mặc định là TP.HCM, nên cài một instance không đổi.
- Các stack gọi nhau qua một mạng Docker dùng chung `vnegov-federation`, không qua cổng host; `app` có bí danh riêng từng instance (`app-hcm`, `app-dong-nai`), Nguồn quốc gia là `quoc-gia`, Ollama là `ollama-shared`.

## 11. Giao diện và tiêu chí nghiệm thu

Trang `/kho` cho vai `designer`, theo `DESIGN.md`; thêm `kho` vào danh sách trang xuất tĩnh trong `app/server/index.js`.

- **Bố cục:** banner có nhãn instance, rồi **bốn thẻ: Tìm gói, Đã cài, Cập nhật, Nguồn**. Dưới 640px thẻ thành pill cuộn ngang. Danh sách gói dùng `.card-soft`.
- **Mỗi gói hiện:** tên, mã, nhà phát hành, lớp, phiên bản, số tỉnh, và trạng thái có chữ kèm biểu tượng: chữ ký, Đã thẩm định hoặc Chưa thẩm định, căn cứ còn hiệu lực.
- **Thẻ Nguồn:** công tắc bật tắt, thời điểm đọc gần nhất, lỗi "Không kết nối được", thêm nguồn với bước xác nhận dấu vân tay.
- **Hộp thoại cài:** đồng hồ đếm giây thật từ lúc bấm, bảy dòng trạng thái theo các bước ở mục 7, tổng thời gian khi xong. Lỗi hiện đúng bước hỏng và cách xử lý. Có chỗ tải tệp từ máy (USB).
- **Màn hình so sánh** (mặc định khi bấm So sánh): so theo nghiệp vụ, chia hai phần "Lớp quốc gia thay đổi" và "Lớp tỉnh của bạn, giữ nguyên"; chỉ hiện mục đổi, có chữ cũ và mới; căn cứ đổi có hai đoạn trích cạnh nhau; phần tỉnh ghi đè có nhãn; rào chắn báo đỏ thì khoá nút Nâng cấp. Dùng được cho hai bản bất kỳ của một thủ tục, nguồn dữ liệu là `diff(a, b)` trên kết quả `compose`.

### Kịch bản nghiệm thu, cũng là kịch bản Hồi 5

Gói mẫu là `2.000815` (Chứng thực bản sao từ bản chính giấy tờ, văn bản): căn cứ và lệ phí đều trung ương nên đúng ở mọi tỉnh. Thủ tục này không cấp giấy QR, nên Hồi 5 dừng ở bước nộp hồ sơ. Khi M05 xong, chỉ đổi sang `2.000635` sau khi đã kiểm căn cứ và lệ phí của thủ tục đó.

Chuẩn bị: ba stack đang chạy (Nguồn quốc gia, TP.HCM, Đồng Nai). TP.HCM đã **Lấy về** `2.000815/quoc-gia@1.0.0` rồi xuất bản ở Xưởng thành `2.000815/hcm@1.0.0`. Đồng Nai có Nguồn quốc gia và Sở TP.HCM trong danh sách nguồn, chưa có thủ tục `2.000815`. Script `scripts/test-federation.sh` tự làm phần chuẩn bị này.

1. Cửa sổ Sở Đồng Nai, thẻ **Nguồn**: cả hai nguồn đều xanh.
2. Dừng dịch vụ Nguồn quốc gia. Bấm làm mới: dòng Nguồn quốc gia báo "Không kết nối được", dòng TP.HCM vẫn xanh.
3. Thẻ **Tìm gói**: gói TP.HCM vẫn hiện, chữ ký hợp lệ. Bấm **Cài gói**.
4. Hộp thoại chạy đủ bảy bước, đồng hồ dừng **dưới 30 giây**. Gói nền quốc gia được lấy từ TP.HCM và kiểm bằng khoá Bộ.
5. Sang Xưởng, sửa số giờ một bước, xuất bản. Thẻ Đã cài hiện `2.000815/dong-nai@1.0.0`, dựa trên `hcm@1.0.0`.
6. Cửa sổ người dân Đồng Nai: thủ tục có trong danh mục, nộp được một hồ sơ ở một phường Đồng Nai.
7. Sửa một byte trong `.tar.gz`, tải lên từ máy: bị từ chối ở bước kiểm chữ ký, báo rõ tệp nào sai; không có gì thay đổi trong `services`; sổ có sự kiện `tu-choi`.

Kiểm thêm: `verify_package_ledger` trả ok; TP.HCM đọc được danh mục của Đồng Nai và thấy gói phái sinh; cài từ sạch một instance không có nguồn nào vẫn chạy `smoke.sh` và `e2e.sh` xanh.

## 12. Kiểm thử và thứ tự làm

| Lớp | Nội dung |
|---|---|
| `app/server/package.test.js` | tar, đóng và mở gói, sửa một byte, tệp lạ, `..`, gói bom nén, `compose`, `diff`, rào chắn |
| `app/server/packageStore.test.js`, `sources.test.js` | `install` với cổng giả, lớp nền qua nguồn khác, một nguồn lỗi, hẹn ngày, quay lại, gỡ |
| `app/sql/tests/` | chỉ-thêm và chuỗi băm của `package_events` |
| `scripts/test-federation.sh` | chạy đúng kịch bản mục 11 trên ba stack; không vào CI vì nặng; thêm vào bảng trong `CONTRIBUTING.md` |

Các lát, mỗi lát chạy được và merge được:

1. **Hai stack:** stack thứ hai khởi động, đăng nhập được, có phường Đồng Nai (phần việc của hạ tầng, không có số trong 17 việc). Làm **đầu tiên**, vì hỏng ở đây thì cả cách demo phải đổi.
2. **Lõi gói:** việc 1, 2, 3, 4, 5; ký Ed25519.
3. **Liên thông:** việc 6, 7, 8, và thẻ Tìm gói, Nguồn của việc 9. Xong lát này là đạt tiêu chí xong.
4. **Xưởng và cập nhật:** việc 15, 12, 13, hoàn tất việc 9.
5. **Bổ sung, cắt được khi trễ:** việc 14, 11, 10, theo thứ tự cắt 10 → 11 → 14.
6. **Khép lại:** việc 16 và 17. Không cắt: gồm ADR mới `0013` về định dạng gói và liên thông, `docs/architecture.md`, `CHANGELOG.md`, README.

## 13. Phụ thuộc mới

- **npm `yaml`:** cần đọc `.yaml` theo định dạng đã chốt. Kiểm giấy phép từ package gốc lúc thêm (dự kiến ISC), ghi `COPYRIGHT.md` và README.
- Không thêm thư viện tar, kiểm schema, semver. Không thêm image Docker mới.

## 14. Các quyết định của người viết, cần xem khi duyệt

- Gói tỉnh luôn mang đủ lớp tỉnh, nên ghép lớp chỉ có hai tầng.
- Mỗi instance phát lại mọi gói nó giữ, kiểu mirror, thay vì nhét lớp quốc gia vào gói tỉnh.
- `seed()` giữ nguyên, 4 thủ tục gốc nằm ngoài gói cho tới lần xuất bản đầu.
- Keycloak riêng từng instance, Ollama dùng chung.
- Nâng cấp lớp quốc gia tạo gói mới do tỉnh tự ký.
- Sổ cài gói là bảng chuỗi băm riêng.
- Tự viết bộ đọc ustar thay vì dùng thư viện.
- Tiến độ cài trả NDJSON.
- Vai dùng Kho là `designer`, chưa có vai riêng cho Sở.
- Không cho nâng cấp sớm hơn `hieu_luc_tu`.
- Đường dẫn công khai `/packages/...`, trang giao diện `/kho`.
- Gói quốc gia chỉ **Lấy về**, không tự sinh lớp tỉnh mặc định; Xưởng tự gắn gói quốc gia cùng mã nếu có.
- `trich` do máy lấy từ kho luật khi đóng gói, không nằm trong JSON-LD của `api.services`.
- Kho luật vẫn đi theo `seed()`, gói không chở văn bản luật. Giới hạn này ảnh hưởng tới M07.
- Lớp tỉnh được thêm căn cứ riêng trong `ghi-de.yaml`, không được bỏ căn cứ quốc gia.
- `SEED_SERVICES=false` cho stack Đồng Nai.
- Đường lui chung một realm nếu Keycloak riêng hỏng ở lát 1.
- Kế hoạch viết cho một người làm tuần tự theo lát; song song hoá thì xếp lại khi giao việc.

## 15. Để người xây quyết

Tên hàm và tệp ngoài những tên đã nêu; cách tách cột cụ thể; ánh xạ `compose.instance.yml`; cách làm mới nguồn định kỳ; tỉ lệ cổng từng stack; chữ hiển thị chi tiết trong giao diện.

## 16. Khác với bản thiết kế ban đầu

Các mục trên là bản thiết kế đã duyệt. Khi làm, những điểm sau được chốt khác hoặc cụ thể hơn; mã và [ADR 0013](../adr/0013-goi-thu-tuc-mo.md) là nguồn đúng.

**Luồng cài**

- Bảy bước của máy là `fetch`, `verify`, `schema`, `compose`, `guards`, `deploy`, `ledger`, không đúng từng dòng ở mục 7: "Kiểm" tách làm `verify` (băm và chữ ký) và `schema` (đúng ref, lớp, cài đè, hạ phiên bản); "Lấy lớp nền" gộp vào `compose`. Sự kiện `tu-choi` ghi cho lỗi từ `fetch` tới `guards` (mục 7 ghi bước 2 đến 5).
- Tệp gói đã giữ nhưng hỏng chỉ được ghi lại bằng đúng byte có sha256 đã lưu ở `api.packages` (sửa chữa); nếu không, tệp hỏng sẽ bị phát lại cho các tỉnh khác. Tra gói theo tên tệp từ chối (409) cùng ref khác sha256 và khác ref cùng tên tệp, vì tên `<mã>-<nhà phát hành>-<phiên bản>` có thể trùng khi mã hoặc nhà phát hành chứa dấu `-`.
- `hieu_luc_tu` phải là ngày có thật (`2026-13-45` bị từ chối ngay ở manifest), vì lúc cài và nâng cấp ngày này được so sánh.
- `compose` ghi `@type: GovernmentService` vào bản ghi, vì `publish` và JSON-LD cần.
- Khoá ở mức trên cùng của các tệp `.yaml` đặt đúng tên khoá JSON-LD (`x:fields`, `x:issuesCertificate`, `x:certificateValidityMonths`, `offers`, `legislation` là danh sách `{id, trich}`); `luong.yaml` dùng `buoc`. Giữ nguyên cho tới khi M12 đóng băng định dạng.
- Gói `quoc-gia` chỉ có `thu-tuc.yaml` và tùy chọn `nguon/*.pdf`, không có `thu-tuc.jsonld`; gói `tinh` mang bản đã ghép.
- Cài mới và tải lên không nhận `kind` từ client: nâng cấp, quay lại, gỡ mỗi việc một route riêng.

**Nâng cấp, quay lại, gỡ**

- Nâng cấp và quay lại giữ bản nháp ở Xưởng (đặt lại sau khi `publish` xoá cột `draft`); chỉ cài mới từ danh mục hoặc từ tệp tải lên mới hỏi trước khi xoá nháp (mục 7).
- Nâng cấp sang gói của nhà phát hành khác cũng cần xác nhận (409 kèm `overwrite: true`). Xác nhận cần người nên **không hẹn ngày được** (400); nếu đến hẹn mới phát hiện cần xác nhận thì từ chối và ghi lý do.
- Lịch hẹn nằm đến khi chạy xong, nên ngày bị lỡ lúc máy tắt được áp dụng ở lần kiểm tra kế tiếp. Lịch lỗi thử lại tối đa mỗi giờ, để sổ không đầy sự kiện `tu-choi`. Bộ đếm 60 giây còn làm mới danh mục các nguồn mỗi 15 phút (mục 15 để người xây quyết).
- Quay lại không xoá lịch hẹn của một đích khác; lịch chỉ hết khi đích của nó là bản vừa chạy.
- Gỡ xoá luôn dòng `api.installations` và lịch hẹn; tệp gói và bản nháp ở Xưởng được giữ, cài lại cùng phiên bản được.

**Giao diện và API**

- API so sánh trả `excerpts` là một danh sách `[{id, before, after}]` cho các căn cứ đổi chữ (`null` ở phía không trích), cùng `override: {before, after}` ở mức trên cùng báo lệ phí có phải của tỉnh không; lỗi API mang thêm cờ `overwrite` để giao diện hiện hộp xác nhận.
- So sánh nhận hai gói tỉnh của một thủ tục, hoặc một gói tỉnh với một bản của lớp quốc gia (kết quả là bản nâng cấp lớp quốc gia sẽ chạy). Gói quốc gia ở vị trí thứ nhất bị từ chối (400): so sánh bắt đầu từ gói tỉnh đang chạy.

**Hạ tầng và kiểm thử**

- Nguồn quốc gia chạy bằng `compose.source.yml` với `.env.quoc-gia`, các stack nối qua mạng `vnegov-federation`; `app` của stack Đồng Nai mượn Ollama qua bí danh `ollama-shared`, và `hcm` dùng lại volume mô hình `vnegov_ollama` của stack mặc định để không tải lại 3,7 GB.
- `smoke.sh`, `test-sql.sh`, `e2e.sh` nhận `ENV_FILE`; cổng đọc từ biến môi trường (mặc định không đổi).
- `scripts/test-federation.sh` chạy cả kịch bản luật quốc gia đổi (nâng cấp, hẹn nâng cấp, quay lại, gỡ, hồ sơ đã nộp vẫn được duyệt) và bắt đầu từ trạng thái sạch nên xoá dữ liệu của `hcm` và `dong-nai`. Bản phát hành thử `2.0.0` nằm ở `app/data/national/releases-2.json`.
- `npm test` chạy cả `server/routes/*.test.js`, nên kiểm thử route chạy trong CI và trong bước build image.
- `PACKAGE_SIGNING_SEED` là biến bắt buộc của `app`: `.env` cũ phải chạy lại `./scripts/init-env.sh` một lần.

## Phụ lục: 17 việc của M02

| Số | Việc | Ưu tiên | Hạn | Lát |
|---|---|---|---|---|
| 1 | Chốt cấu trúc gói và nháp JSON Schema | P0 | 06/11 | 2 |
| 2 | Mô hình dữ liệu gói và phiên bản | P0 | 06/11 | 2 |
| 3 | Đóng và mở gói `.tar.gz` | P0 | 06/11 | 2 |
| 4 | Ghép lớp quốc gia và lớp tỉnh | P0 | 06/11 | 2 |
| 5 | Luồng cài gói từ đầu tới cuối | P0 | 07/11 | 2 |
| 6 | API Kho: tìm, cài, gỡ, tải về | P0 | 07/11 | 3 |
| 7 | Công bố danh mục gói JSON-LD | P0 | 07/11 | 3 |
| 8 | Danh sách nguồn liên thông kiểu apt | P0 | 08/11 | 3 |
| 9 | Màn hình Kho thủ tục | P0 | 08/11 | 3, 4 |
| 10 | Đếm số tỉnh đang dùng gói | P2 | 08/11 | 5 |
| 11 | Cài gói từ tệp ngoài (USB) | P1 | 08/11 | 5 |
| 12 | Màn hình so sánh hai phiên bản gói | P0 | 09/11 | 4 |
| 13 | Thông báo và nâng cấp theo ngày hiệu lực | P0 | 09/11 | 4 |
| 14 | Gỡ và quay lại phiên bản cũ | P1 | 09/11 | 5 |
| 15 | Tùy biến gói trong Xưởng ghi `dua_tren` | P0 | 10/11 | 4 |
| 16 | Kiểm thử liên thông nhiều instance | P0 | 10/11 | 6 |
| 17 | Cập nhật tài liệu kiến trúc phần gói | P1 | 10/11 | 6 |

Bước 7 của kịch bản nghiệm thu (sửa một byte, tải lên từ máy) dùng đường tải lên của việc 11, nên phần API tải lên làm ở lát 2 kể cả khi việc 11 bị cắt; chỉ phần giao diện USB cắt được. Việc 6 gồm cả "Gỡ" và "Tải về": bản tải về làm ở lát 3, còn gỡ làm cùng việc 14.
