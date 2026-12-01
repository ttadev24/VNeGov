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
# Tài khoản khách (M08 lát 4)

Thiết kế mẹ: [2026-11-08-nguoi-dan-giong-noi-design.md](2026-11-08-nguoi-dan-giong-noi-design.md) mục 7. Tài liệu này chốt chi tiết và **thay** mục 7 ở những chỗ khác nhau. Thuật ngữ: [CONTEXT.md](../../CONTEXT.md) (**Tài khoản thử**, **Khách**, **Dữ liệu thử**).

## 1. Vì sao

Ở buổi chung kết, khán giả quét QR trên slide và muốn nộp thử một hồ sơ. Trang đăng nhập đã liệt kê **Tài khoản thử** (`dan.an`, `dan.binh`…, PR #30), nhưng nếu cả phòng dùng chung `dan.an` thì:

- ai cũng thấy hồ sơ của người khác (RLS theo `owner`);
- hồ sơ rác dồn vào tài khoản đội dùng cho kịch bản 15 phút;
- không giới hạn được từng người;
- thông tin lỡ gõ thật không bao giờ bị xóa.

**Khách** giải quyết cả bốn: mỗi khán giả một tài khoản người dân riêng, tạo bằng một lần bấm, sống 24 giờ rồi tự dọn.

**Thành công là:** một khán giả cầm điện thoại, từ `/thu-tuc` bấm một nút là tạo được hồ sơ, không gõ email hay mật khẩu; đội trên sân khấu xử lý hồ sơ đó như hồ sơ thường; giấy cấp ra mang nhãn "DỮ LIỆU THỬ"; 24 giờ sau mọi thứ của khách biến mất, trừ dòng sổ giấy đã thu hồi.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**
- Nút "Dùng thử với tư cách khách", phiên khách, giới hạn, nhãn, worker dọn, nâng cấp máy đang chạy không mất dữ liệu.

**Không làm**
- Tài khoản thử giữ nguyên, hồ sơ của chúng **không** là Dữ liệu thử.
- Không chuyển khách thành tài khoản thật.
- Không có nút khách ở trang đăng nhập Keycloak hay `/ho-so`.
- Không giao diện người cao tuổi riêng cho khách (lát 6).

**Phản mục tiêu** (chạy được mà vẫn là thất bại)
- Người thứ 6 trong hội trường bị chặn vì cả phòng chung một IP.
- Giấy của khách bị chụp lại trông như giấy thật.
- Sửa hay xóa sổ giấy chỉ thêm để dọn khách.
- Nâng cấp máy demo đòi xóa cơ sở dữ liệu Keycloak.

## 3. Giao diện (đã chốt)

- **`/thu-tuc`, chưa đăng nhập:** thay dòng "Bạn có thể xem thủ tục không cần đăng nhập…" bằng một khung ngắn: nút chính **"Dùng thử với tư cách khách"**, đường dẫn phụ **"Đăng nhập"**, một dòng "Không nhập thông tin thật; hồ sơ tự xóa sau 24 giờ". Bấm xong trang không rời đi, nút mỗi dòng đổi thành "Tạo hồ sơ".
- **Mỗi dòng thủ tục:** bấm "Đăng nhập để tạo hồ sơ" khi chưa đăng nhập thì hiện ngay hai lựa chọn đó tại dòng; chọn khách thì tạo phiên rồi **mở luôn biểu mẫu** thủ tục vừa chọn.
- **`/ho-so`:** chưa đăng nhập vẫn như cũ, thêm đường dẫn tới `/thu-tuc`. Khi là khách: dòng đầu "Phiên khách, hồ sơ tự xóa sau 24 giờ", chip "DỮ LIỆU THỬ" trên từng hồ sơ.
- **Thanh trên (`Shell.js`), khi là khách:** "Khách · còn 23 giờ" và nút "Kết thúc phiên khách" thay chỗ tên người dùng. Kết thúc phiên: xóa token trên máy, về trạng thái chưa đăng nhập; dữ liệu để worker dọn.
- **Biểu mẫu của khách:** điền sẵn tên giả "Khách XXXX" (4 ký tự cuối của tên khách, viết hoa) vào ô họ tên người nộp/người được cấp và ngày sinh mẫu 01/01/1990; khách sửa được. Dòng "Không nhập thông tin thật" ngay trên biểu mẫu.
- **`/can-bo`:** chip "DỮ LIỆU THỬ" trên việc của khách; bộ lọc "Ẩn dữ liệu thử", mặc định tắt.
- **`/v`:** chip "DỮ LIỆU THỬ" cạnh trạng thái sẵn có ("Hợp lệ", "Đã thu hồi"…). *(người viết)* Không hiện lý do thu hồi: `verify_document` không trả lý do, và giấy khách bị lãnh đạo thu hồi vì lý do khác không được ghi sai thành "hết hạn".
- Mọi chip và khung theo `DESIGN.md` (chip trạng thái có chữ và biểu tượng; kiểm 390px và 1280px).

## 4. Phiên khách (đã chốt)

1. Trình duyệt gọi `POST /public/guest` (không cần đăng nhập).
2. BFF kiểm giới hạn (mục 6), rồi tạo user Keycloak qua Admin API bằng token của client riêng **`vnegov-guest`**:
   - `username` = `khach-` + 8 ký tự ngẫu nhiên chữ thường và số;
   - vai realm `citizen`;
   - thuộc tính `expires_at` = lúc tạo + 24 giờ (ISO 8601). Keycloak 26 bật hồ sơ người dùng khai báo và mặc định **bỏ thuộc tính chưa khai báo**, nên cả hai realm (và `upgrade-guest.sh` cho máy đang chạy) phải khai báo `expires_at` trong user profile, chỉ admin xem và sửa. Test e2e kiểm thuộc tính đọc lại được;
   - mật khẩu ngẫu nhiên, không bao giờ rời BFF, không ghi log.
3. BFF đăng nhập thay khách bằng password grant trên **`vnegov-web`** (client này đã bật `directAccessGrantsEnabled`), nên token khách giống hệt token người dân: cùng `role: app_user`, cùng mapper; gateway và RLS không đổi. *(người viết)* Grant xin thêm scope **`offline_access`**: realm không đặt thời hạn phiên nên Keycloak 26 dùng mặc định 30 phút rảnh và 10 giờ tối đa; khách cất điện thoại 30 phút là mất phiên. Refresh token offline không theo hai giới hạn đó, nên phiên sống đủ 24 giờ mà **không đổi thời hạn của cán bộ hay người dân**; worker xóa user thì token offline chết theo. Cần kiểm `default-roles-vnegov` có `offline_access` và `vnegov-web` có scope tùy chọn `offline_access` (mặc định của realm mới).
4. BFF trả `{ token, refreshToken, idToken, expiresAt }`. Trình duyệt lưu vào `localStorage` rồi **tải lại trang**: `Shell.js` đã gọi `kc.init` lúc vào trang, và `keycloak-js` không cho gọi lần hai. Lần khởi tạo sau thấy token khách trên máy thì gọi `kc.init({ token, refreshToken, idToken, … })` thay cho `check-sso`; `kc.updateToken` làm mới như người thường. *(người viết)* Thủ tục khách vừa chọn ở một dòng được giữ qua lần tải lại bằng cơ chế ý định sẵn có của `/thu-tuc` (`readIntent`), để biểu mẫu mở ngay sau khi tải.
5. Trình duyệt đã có phiên khách còn hạn thì dùng lại, không gọi `/public/guest` nữa.
6. Refresh thất bại (khách đã bị dọn) thì xóa token trên máy, coi như chưa đăng nhập, báo "Phiên khách đã hết".

**Client `vnegov-guest`:** confidential, chỉ `serviceAccountsEnabled`, service account chỉ có role `manage-users` của `realm-management`. `vnegov-bff` không được thêm quyền. Bí mật `GUEST_CLIENT_SECRET` do `init-env.sh` sinh, Keycloak nhận qua biến môi trường như `BFF_CLIENT_SECRET`, BFF đọc từ OpenBao `kv/app` khóa `guest_client_secret`.

Rủi ro chấp nhận: XSS lấy được token khách trong `localStorage`; khách chỉ có quyền `citizen` của chính mình, sống 24 giờ.

## 5. Dọn khách hết hạn (đã chốt)

Worker trong BFF, chạy theo mẫu ticker gói, **5 phút một lần**. Mỗi lần: liệt kê user có `username` bắt đầu `khach-` (tối đa 500, lọc lại phía BFF theo tiền tố, vì search của Keycloak là khớp một phần), so `expires_at` với giờ hiện tại. Với mỗi khách hết hạn, theo thứ tự:

| Dữ liệu | Việc |
|---|---|
| Giấy đã cấp (`api.documents`, `owner` = khách) | **thu hồi** qua `api.revoke_document`, lý do "dữ liệu thử hết hạn", actor `he-thong`. Hàm này báo lỗi khi giấy đã thu hồi, nên kiểm trạng thái trước (hoặc bỏ qua lỗi "đã bị thu hồi" như `documents.js`) |
| Tệp đính kèm, PDF trong SeaweedFS | xóa. Khóa tệp là ngẫu nhiên, chỉ tìm được qua biến của tiến trình, nên bước này đi **trước** khi xóa tiến trình |
| Tiến trình Flowable của hồ sơ, **cả lịch sử** | xóa bản đang chạy (việc biến khỏi hàng cán bộ) rồi xóa `historic-process-instances` (lịch sử giữ `holderName`, ngày sinh, khóa tệp) |
| `api.requests` của khách | xóa qua hàm mới `api.purge_guest_requests(owner)` (SECURITY DEFINER, từ chối mọi `owner` không bắt đầu `khach-`, chỉ cấp cho `app_service`) *(người viết)*: `app_service` hiện không có quyền trên bảng này và RLS chỉ khớp chủ hồ sơ |
| User Keycloak | xóa **sau cùng** |

Danh sách hồ sơ của khách lấy từ `api.requests` (cột `process_instance_id`), qua cùng hàm SECURITY DEFINER hoặc một hàm đọc cùng điều kiện. *(người viết, sau review)* Khách đã tạo hơn một giờ mà chưa nộp hồ sơ nào cũng bị dọn ngay, để vài địa chỉ IP không giữ hết 500 chỗ suốt 24 giờ. Worker chỉ xóa tiến trình mà biến `initiator` đúng là khách; `app_user` không còn quyền sửa hay xóa dòng `api.requests`.

Xóa user sau cùng để một lần chạy lỗi giữa chừng thì lần sau vẫn tìm thấy khách và làm tiếp. Mọi bước an toàn khi chạy lặp (không tìm thấy coi là xong).

*(người viết)* Tệp khách đã tải lên nhưng chưa nộp hồ sơ không gắn với ai nên không dọn được; chấp nhận, vì không có hồ sơ thì không ai mở được tệp đó.

Sổ giấy chỉ thêm **không sửa**: `holder_name` và ngày sinh trên giấy khách nằm lại. Biện pháp: tên giả điền sẵn và dòng "Không nhập thông tin thật" (mục 3); `/v` không bao giờ hiện họ tên.

## 6. Giới hạn (đã chốt)

Đổi qua `.env`, có mặc định:

| Biến | Mặc định | Nghĩa |
|---|---|---|
| `GUEST_PER_IP_HOUR` | 60 | số khách tạo mỗi giờ từ một IP (cả hội trường chung một IP Wi-Fi) |
| `GUEST_MAX_ACTIVE` | 500 | số khách còn hạn cùng lúc |
| `GUEST_MAX_CASES` | 3 | số hồ sơ mỗi khách |

- Giới hạn IP dùng `@fastify/rate-limit` sẵn có trên route `/public/guest`; IP thật sau proxy nhờ `TRUST_PROXY` sẵn có.
- Chạm trần cùng lúc: 503, "Hệ thống đang đông, vui lòng thử lại sau ít phút", gợi ý dùng Tài khoản thử.
- Giới hạn hồ sơ: BFF đếm `api.requests` của khách trước khi tạo hồ sơ mới; tới giới hạn trả 409 "Phiên khách nộp tối đa 3 hồ sơ".

## 7. Nhận biết khách và nhãn

- Khách = `username`/`owner` bắt đầu bằng `khach-`. Realm tắt tự đăng ký (`registrationAllowed: false`), chỉ BFF tạo được tên này. Không thêm cột hay cờ.
- **PDF giấy:** `issuing.js` thấy `initiator` bắt đầu `khach-` thì in dòng **"DỮ LIỆU THỬ – KHÔNG CÓ GIÁ TRỊ PHÁP LÝ"** ở đầu trang, trước khi ký PAdES.
- **`/v`:** migration SQL mới (số kế tiếp chưa dùng; `008` dành cho lát Gọi cán bộ) thay `api.verify_document` để trả thêm `trial` (boolean, từ `owner`). Không trả `owner` hay họ tên.

## 8. Nâng cấp máy đang chạy (đã chốt)

Realm Keycloak (CSDL `keycloak` trên Postgres chung) và `kv/app` của OpenBao chỉ được nạp ở lần chạy đầu.

- Thêm `vnegov-guest` vào `realm-vnegov.json` **và** `realm-dong-nai.json` cho máy cài mới; `init.hcl` thêm `guest_client_secret`.
- Script mới `scripts/upgrade-guest.sh`, chạy lặp an toàn: tạo client `vnegov-guest` bằng `kcadm.sh` trong container Keycloak (admin từ `.env`) và gán `manage-users` nếu chưa có; ghi `guest_client_secret` vào `kv/app` nếu chưa có (patch, không ghi đè khóa khác).
- `deploy-prod.sh` gọi script này sau `docker compose up -d --build`, trước `smoke.sh`.
- README (mục cài đặt, nâng cấp: "chạy lại `./scripts/init-env.sh`") và CHANGELOG `[Unreleased]` cập nhật cùng lát.
- `upgrade-guest.sh` cũng khai báo `expires_at` trong user profile của realm đang chạy (mục 4).
- *(người viết)* `guest_client_secret` **không** vào danh sách khóa bắt buộc của `loadSecrets` (`secrets.js` báo lỗi khi thiếu một khóa bắt buộc). BFF thiếu khóa này thì vẫn chạy: `/public/guest` trả 503 và `GET /public/guest` (hoặc trường trong cấu hình công khai sẵn có) báo không có khách, nút khách ẩn — cùng cách ẩn micro khi vắng dịch vụ giọng nói.

## 9. Kiểm thử

- `node --test`, stub qua `buildApp(deps)`: `/public/guest` tạo user với đúng tên, vai, `expires_at`; không trả mật khẩu; 429 khi quá giới hạn IP; 503 khi đủ `GUEST_MAX_ACTIVE` và khi thiếu bí mật; tạo hồ sơ thứ 4 trả 409; worker bỏ qua khách còn hạn, làm đúng thứ tự, chạy lại sau lỗi giữa chừng không hỏng; PDF của khách có dòng nhãn, PDF người thường không có.
- Test SQL cho migration mới: `trial` đúng cho `khach-…` và người thường, không lộ họ tên; `api.purge_guest_requests` từ chối `owner` không phải khách và `app_user` không gọi được.
- `e2e.sh` thêm: phiên khách còn refresh được sau 30 phút rảnh (hoặc kiểm refresh token là loại offline); lịch sử Flowable của khách không còn sau khi dọn.
- `e2e.sh`: khách tạo hồ sơ; cán bộ thấy chip; dọn khách hết hạn (đặt `expires_at` về quá khứ) thì hồ sơ biến mất và `/v` hiện đã thu hồi.
- `smoke.sh`: `kv/app` có thêm `guest_client_secret` (sửa dòng kiểm ba khóa hiện có).
- Giao diện: 390px và 1280px theo checklist `DESIGN.md`.

## 10. Để người làm quyết

- Tên hàm, tệp, route nội bộ; cách worker được khởi động (cạnh `startPackageTicker`).
- Cách lưu token trên máy (khóa `localStorage`, bọc try/catch như `character.js`).
- Chỗ đặt biến điền sẵn tên giả theo từng gói thủ tục (biến `holderName` hiện có của giấy xác nhận).

## 11. Lát cắt

Một PR **`feat/tai-khoan-khach`**. Commit gợi ý: client và nâng cấp; `/public/guest` và giới hạn; phiên ở trình duyệt và giao diện; nhãn (PDF, SQL, `/can-bo`, `/v`); worker dọn; tài liệu.
