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
# ADR 0017: Nhân vật 3D dựng bằng code với three.js

Trạng thái: Đã thay bởi [ADR 0025](0025-luong-moi.md). Lý do: nhân vật 3D bị bỏ hẳn cùng thư viện three.js; trước đó [ADR 0022](0022-nhan-vat-rocketbox.md) đã thay phần "nhân vật dựng bằng code".

## Bối cảnh

M08 muốn một nhân vật 3D đọc câu trả lời của trợ lý để người hỏi có cảm giác đang trò chuyện. Đây là lớp trình diễn: không chức năng nào được phụ thuộc vào nó. Đội chưa có ai dựng được mô hình 3D. Trang web là bản xuất tĩnh của Next.js ([ADR 0012](0012-nextjs.md)), nên thư viện phải chạy trong trình duyệt, không cần máy chủ Next.js. Người xem chủ yếu dùng điện thoại.

Thiết kế đầy đủ: [docs/design/2026-11-08-nguoi-dan-giong-noi-design.md](../design/2026-11-08-nguoi-dan-giong-noi-design.md) mục 6.

## Quyết định

- **`three` 0.187.0 (MIT), dùng trực tiếp**, không thêm `@react-three/fiber`: một khung vẽ, một vòng lặp, ít trạng thái React, gói nhẹ hơn.
- **Nhân vật dựng bằng code** từ hình khối của three.js ngay trong mã nguồn của dự án: không có tệp mô hình nào phải xét giấy phép, không cần công cụ dựng, tải rất nhẹ. Phong cách cách điệu, thân thiện. Không dùng hình người thật, quốc huy, quân hàm, trang phục ngành hay biểu trưng cơ quan nhà nước.
- Bốn trạng thái **chờ, đang nghe, đang tìm căn cứ, đang nói**, hiện kèm chip chữ. Khẩu hình theo biên độ âm thanh đọc (Web Audio `AnalyserNode`), không cần bộ âm vị tiếng Việt.
- **Nạp trễ** bằng `import()` ở lần đầu dùng giọng nói (chạm micro, bấm Đọc to, hoặc câu trả lời tự đọc), và chỉ khi máy chủ đọc to được (`/voice` báo `speak`). Mặc định bật; **tự tắt** khi `prefers-reduced-motion`, khi thiếu WebGL, hoặc ở chế độ người cao tuổi. Luôn có nút tạm dừng và tắt; lựa chọn nhớ trên máy.

## Phương án đã cân nhắc

- **`@react-three/fiber` 9.8.2 (MIT)**, có trong danh sách của `DESIGN.md`: tiện khi cảnh lớn, nhưng nhân vật chỉ có vài hình khối, thêm một lớp phụ thuộc không đáng.
- **Mô hình dựng bằng Blender, xuất glTF:** chi tiết và đẹp hơn, nhưng cần người học dựng trong vài ngày và tệp nặng hơn trên điện thoại.
- **VRoid Studio + `three-vrm`:** `three-vrm` là MIT, nhưng VRoid Studio là công cụ đóng, điều khoản của các chi tiết có sẵn phải kiểm, và phong cách anime dễ lệch với dịch vụ công.
- **Ảnh động 2D:** nhẹ nhất nhưng không đạt ý tưởng nhân vật 3D trò chuyện đã chốt.

## Giấy phép

`three` 0.187.0: MIT (kho `mrdoob/three.js`). Mã của nhân vật là mã của dự án, Apache-2.0. Thêm vào `app/package.json`, `COPYRIGHT.md` và mục "Giấy phép" của README ở PR nhân vật. `DESIGN.md` mục Thư viện được sửa từ "chốt ở ADR M08" thành ADR này.

## Hệ quả

- Nhân vật ít chi tiết hơn mô hình dựng tay; đổi lấy việc không cần người dựng và không có tài sản bên ngoài.
- Thiết bị yếu hoặc thiếu WebGL tự bỏ nhân vật; trợ lý, giọng nói và đọc to vẫn chạy đủ.
- Lần mở trang đầu không tải three.js; chỉ người đã dùng giọng nói mới tải. Chi tiết bố cục, trạng thái và bật tắt: [thiết kế lát 5](../design/2026-11-09-nhan-vat-3d-design.md).
