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
# ADR 0022: Nhân vật 3D là mô hình Rocketbox (MIT)

Trạng thái: chấp nhận. Thay phần "nhân vật dựng bằng code" của [ADR 0017](0017-nhan-vat-3d.md); các phần còn lại của ADR 0017 (three.js dùng trực tiếp, bốn trạng thái, nạp trễ, tự tắt) giữ nguyên.

## Bối cảnh

Nhân vật dựng từ hình khối của ADR 0017 trông như đồ chơi, không hợp với trang dịch vụ công và không có nét mặt để thể hiện cảm xúc. Đội muốn một người đàn ông mặc vest lịch sự, có nét mặt (vui, chú ý, suy nghĩ, áy náy), chớp mắt, liếc mắt, thở và mấp máy môi khi đọc. Đội vẫn không có người dựng mô hình, và mọi tài sản phải theo giấy phép OSI tương thích Apache-2.0.

## Quyết định

- **Mô hình `Business_Male_02` của [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox)** (MIT, "Copyright (c) 2020 Microsoft", commit `0943055`; kho đã lưu trữ, chỉ đọc). Đây là nhân vật do hoạ sĩ dựng cho nghiên cứu, không phải hình người thật; mặc vest xanh than và cà vạt thường, không có quốc huy, quân hàm, trang phục ngành hay biểu trưng cơ quan nào.
- Mô hình có khung xương Biped và 72 blend shape (15 khẩu hình viseme, các shape theo tên ARKit). Trang chỉ điều khiển: nét mặt theo trạng thái và theo câu trả lời cuối (`faceWeights`, `moodOf`), hướng mắt (`gazeWeights`), chớp mắt, miệng theo âm lượng đọc (`mouthWeights`); đầu, cổ, ngực và vai bằng xương. Mọi trọng số nằm ở `app/web/lib/character.js` (hàm thuần, có test), cảnh ở `app/web/lib/characterScene.js`.
- **Chuyển đổi một lần, kết quả nằm trong kho:** `Business_Male_02_facial.fbx` sang glTF bằng FBX2glTF 0.13.1 (godotengine, BSD-3-Clause; zip sha256 `52243ec1bf25c4501bdd4977057b6782702fe3ae1b79e2ac13039d2207870bec`), rồi bằng `@gltf-transform/core` 4.5.1 và `meshoptimizer` 1.3.0 (đều MIT): giữ 58 blend shape mặt cần dùng, bỏ hoạt ảnh, gắn ảnh màu và ảnh pháp tuyến JPEG 1024 px, nén hình học bằng `EXT_meshopt_compression`. Kết quả là `app/web/public/nhan-vat/nhan-vat.glb` (2,0 MB). Công cụ chuyển đổi chỉ chạy trên máy người làm, không vào ảnh và không vào `package.json`.
- `app/web/public/nhan-vat/chan-dung.webp` (10 KB) là ảnh chân dung render từ chính mô hình, hiện khi chưa nạp 3D.
- Trình duyệt giải nén bằng `MeshoptDecoder` có sẵn trong `three` (thư mục addons), không thêm gói npm nào.

## Phương án đã cân nhắc

- **Giữ nhân vật dựng bằng code, thêm chi tiết:** vẫn không có nét mặt thật; càng thêm hình khối càng giống đồ chơi.
- **Ready Player Me, VRoid, Mixamo, Character Creator:** điều khoản riêng, không phải giấy phép OSI, hoặc dịch vụ đã đóng.
- **MakeHuman (CC0 cho mô hình xuất ra):** phải tự dựng mặt và tóc, không có sẵn blend shape cảm xúc, tốn thời gian dựng.
- **Các mô hình Rocketbox khác:** `Business_Male_02` là người Á Đông mặc vest, hợp với người dùng ở Việt Nam nhất trong bộ.

## Giấy phép

Rocketbox: MIT, văn bản ở `LICENSES/MIT.txt`, khai báo trong `REUSE.toml` cho `app/web/public/nhan-vat/*`, có dòng ở `COPYRIGHT.md` và mục "Giấy phép" của README. Mã điều khiển nhân vật là mã của dự án, Apache-2.0.

## Hệ quả

- Lần đầu dùng giọng nói phải tải thêm 2,0 MB (trước là vài KB mã). Người chưa dùng giọng nói không tải gì ngoài ảnh chân dung 10 KB.
- Blend shape của mô hình chỉ dịch vài milimét ở trọng số 1, nên trọng số cảm xúc đặt cao (0,3 đến 0,9); test `every morph the face drives is in the model file` giữ tên shape khớp với tệp.
- Kho Rocketbox đã lưu trữ: không có bản cập nhật, nhưng giấy phép MIT không đổi; tệp đã chuyển đổi nằm trong kho này.
- Tắt WebGL, tải mô hình lỗi, hay ở chế độ người cao tuổi: thẻ nhân vật biến mất, trợ lý và giọng nói vẫn chạy đủ.
