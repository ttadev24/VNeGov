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
# Giấy phép các gói Python của dịch vụ `mcp`

Bảng dưới quét từ metadata đã cài trong ảnh `mcp` (trường `License-Expression`, nếu không có thì `License` hoặc phân loại `License ::`), ngày 2026-11-11, `python:3.12.14-slim-bookworm`. Đủ 62 gói của `requirements.txt` (gói chạy, kể cả gói bắc cầu); `pip` của ảnh gốc không tính. Không có gói GPL, AGPL hay giấy phép ngoài danh sách OSI.

Hai gói cần lưu ý:

- **certifi** (MPL-2.0): copyleft yếu theo từng tệp, tương thích Apache-2.0 khi dùng nguyên gói không sửa; VNeGov không sửa gói này.
- **email-validator** (Unlicense): đưa vào miền công cộng, OSI đã duyệt, không ràng buộc gì thêm.

Gói chỉ dùng khi dựng ảnh để chạy test (`requirements-test.txt`, không có trong ảnh chạy): pytest 9.2.0 (MIT), pluggy 1.7.0 (MIT), iniconfig 2.3.1 (MIT); packaging và pygments đã có ở bảng dưới.

| Gói | Phiên bản | Giấy phép |
|---|---|---|
| aiofile | 3.12.3 | Apache-2.0 |
| annotated-types | 0.8.0 | MIT |
| anyio | 4.16.0 | MIT |
| attrs | 26.1.0 | MIT |
| authlib | 1.9.5 | BSD-3-Clause |
| beartype | 0.23.1 | MIT |
| cachetools | 8.0.0 | MIT |
| caio | 0.12.10 | Apache-2.0 |
| certifi | 2026.10.23 | **MPL-2.0** |
| cffi | 2.1.1 | MIT-0 |
| click | 8.5.1 | BSD-3-Clause |
| cryptography | 50.0.2 | Apache-2.0 OR BSD-3-Clause |
| cyclopts | 5.4.0 | Apache-2.0 |
| dnspython | 2.9.2 | ISC |
| docstring-parser | 0.18.0 | MIT |
| email-validator | 2.3.0 | **Unlicense** |
| exceptiongroup | 1.3.1 | MIT |
| fastmcp | 4.1.8 | Apache-2.0 |
| fastmcp-slim | 4.1.8 | Apache-2.0 |
| griffelib | 2.4.1 | ISC |
| h11 | 0.16.0 | MIT |
| httpcore2 | 2.16.0 | BSD-3-Clause |
| httpx2 | 2.16.0 | BSD-3-Clause |
| idna | 3.20 | BSD-3-Clause |
| joserfc | 1.8.0 | BSD-3-Clause |
| jsonref | 1.1.0 | MIT |
| jsonschema | 4.26.0 | MIT |
| jsonschema-path | 0.5.0 | Apache-2.0 |
| jsonschema-specifications | 2025.9.1 | MIT |
| markdown-it-py | 4.3.0 | MIT |
| mcp | 2.3.0 | MIT |
| mcp-types | 2.3.0 | MIT |
| mdurl | 0.1.2 | MIT |
| openapi-pydantic | 0.6.0 | MIT |
| opentelemetry-api | 1.45.2 | Apache-2.0 |
| packaging | 26.3 | Apache-2.0 OR BSD-2-Clause |
| pathable | 0.6.0 | Apache-2.0 |
| platformdirs | 4.14.5 | MIT |
| py-key-value-aio | 0.4.6 | Apache-2.0 |
| pycparser | 3.12 | BSD-3-Clause |
| pydantic | 2.14.3 | MIT |
| pydantic-core | 2.50.4 | MIT |
| pydantic-settings | 2.16.2 | MIT |
| pygments | 2.21.0 | BSD-2-Clause |
| pyjwt | 2.15.1 | MIT |
| pyperclip | 1.11.0 | BSD-3-Clause (metadata chỉ ghi «BSD»; đọc từ `LICENSE.txt` của gói) |
| python-dotenv | 1.2.4 | BSD-3-Clause |
| python-multipart | 0.0.33 | Apache-2.0 |
| pyyaml | 6.0.3 | MIT |
| referencing | 0.37.0 | MIT |
| rich | 15.0.0 | MIT |
| rich-rst | 2.2.0 | MIT |
| rpds-py | 2026.9.1 | MIT |
| sse-starlette | 3.7.0 | BSD-3-Clause |
| starlette | 1.10.0 | BSD-3-Clause |
| truststore | 0.10.5 | MIT |
| typing-extensions | 4.16.0 | PSF-2.0 |
| typing-inspection | 0.4.5 | MIT |
| uncalled-for | 0.6.1 | MIT |
| uvicorn | 0.54.0 | BSD-3-Clause |
| watchfiles | 1.3.0 | MIT |
| websockets | 17.4 | BSD-3-Clause |

## Cập nhật phụ thuộc

Sửa `requirements.in` hoặc `requirements-test.in`, rồi sinh lại hai tệp khoá trong container cùng phiên bản Python của ảnh (`pip-tools` chỉ cài trong container tạm, không vào ảnh):

```sh
docker run --rm -v "$PWD/mcp:/src" -w /src python:3.12.14-slim-bookworm sh -c 'pip install -q pip-tools && pip-compile --generate-hashes --allow-unsafe --strip-extras --no-header -o requirements.txt requirements.in && pip-compile --generate-hashes --allow-unsafe --strip-extras --no-header -o requirements-test.txt requirements-test.in'
```

Sau đó chép lại header giấy phép lên đầu hai tệp `.txt`, quét lại giấy phép và cập nhật bảng trên, `COPYRIGHT.md` và mục «Giấy phép» của README.
