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
# M05 Đợt 1 AI đọc tài liệu PDF/Word: kế hoạch thực hiện

**Goal:** Người thiết kế thả tệp PDF/Word vào Xưởng, thấy chữ gốc hiện ngay, các bước (hoặc trường) do AI đọc hiện dần kèm đoạn trích và cờ do mã kiểm, đối chiếu, xác nhận từng mục rồi áp dụng vào bản nháp.

**Architecture:** BFF rút chữ trong `worker_threads` (`docText.js`), gửi ngay dòng chữ qua NDJSON, gọi API gốc của Ollama với prompt đã đóng băng qua hàng đợi riêng (`readerLlm.js`), cắt dòng chảy JSON thành từng mục (`jsonItems.js`), gắn cờ bằng mã (`readerChecks.js`) và lưu vết ở bảng `api.service_readings`. `/apply` dựng lại luồng hoặc trường từ các mục đã quyết định, kiểm bằng `flowErrors`/`fieldErrors` và trả kết quả cho trang; trang gộp vào bản nháp trong bộ nhớ và lưu bằng `PUT` như cũ.

**Tech Stack:** Node 22 ESM + Fastify (`app/server`), `pdfjs-dist` 6.5.438, `mammoth` 1.13.0, Ollama 0.12.6 `/api/chat`, PostgreSQL + PostgREST, Next.js xuất tĩnh (`app/web`), `node:test`.

**Spec:** `docs/design/2026-11-09-ai-doc-pdf-design.md` (ràng buộc; mục 11 và 12 là các lựa chọn đã chốt).

## Global Constraints

- Mỗi tệp nguồn mới mở đầu bằng khối header đầy đủ của dự án (như đầu tệp này), đúng cú pháp chú thích của tệp, không có chú thích mô tả tệp sau header. Dữ liệu JSON và tệp nhị phân (PDF, DOCX, PNG) khai báo trong `REUSE.toml`. Không viết thẻ giấy phép SPDX ở chỗ nào khác ngoài header.
- `uvx reuse lint`, `cd app && npm test`, `cd app && npm run lint` đạt trước mỗi commit. `web/` và `server/` không import lẫn nhau.
- Commit `<type>: <description>` tiếng Anh, một thay đổi mỗi commit, không `Co-authored-by`, không dấu vết công cụ AI trong mã, chú thích, tài liệu, thông điệp commit hay dữ liệu mẫu. Không push, không mở PR trong các tác vụ.
- Tài liệu dự án tiếng Việt; định danh và chú thích mã tiếng Anh; chữ trên giao diện tiếng Việt. JavaScript ESM, 2 dấu cách, không dấu chấm phẩy, nháy đơn.
- Phụ thuộc mới chỉ có `pdfjs-dist` (Apache-2.0) và `mammoth` (BSD-2-Clause), phiên bản cố định. Đổi phụ thuộc thì cập nhật `COPYRIGHT.md` và mục "Giấy phép" của README cùng commit; giấy phép đọc từ tệp LICENSE trong `node_modules`, không theo trí nhớ.
- Cấu hình mới là biến môi trường có mặc định, nối vào `app/compose.yml` và `.env.example`. Không phụ thuộc vị trí checkout; script tự `cd` về gốc repo.
- Công nghệ mới có ADR (`docs/adr/0018-doc-tai-lieu.md`). Thay đổi người dùng thấy được ghi vào `CHANGELOG.md` `[Unreleased]` cùng commit. Giao diện theo `DESIGN.md`, cập nhật `DESIGN.md` trước khi viết mã giao diện.
- Test bằng `node:test`; Ollama giả và AI giả trong unit test; SQL qua `./scripts/test-sql.sh`; `./scripts/e2e.sh` và `./scripts/eval-reader.sh` cho thay đổi BFF và prompt. Không làm yếu assertion có sẵn.
- Không đọc, in hay sửa tệp `.env*`; không đụng Keycloak, workflow CI, máy `gx10`. Sửa `app/Dockerfile` hoặc thêm `OLLAMA_CONTEXT_LENGTH` cho dịch vụ `ollama` là thay đổi Docker: dừng và hỏi trước.
- Lệnh Docker dùng stack thử `hcm` (`ENV_FILE=.env.hcm`, `--env-file .env.hcm`); không đụng stack `vnegov`; không `down -v`.
- `$SPIKE` là thư mục thử nghiệm đã đóng băng `spike-d1` (giữ cục bộ, không nằm trong kho). Những gì dự án cần từ đó đã được chép vào kho: tài liệu mẫu và đáp án ở `app/eval/docs/`, các script sinh tài liệu ở `scripts/build-reader-*.mjs` và `scripts/build_reader_docx.py`. Mã chép từ đó được thêm header và bỏ mọi chú thích nhắc tới thử nghiệm.
- Prompt A, prompt C và hai JSON schema là văn bản đã đóng băng: chép nguyên văn, không sửa một ký tự (Task 7 có test băm).

## Review Focus

Năm điều dễ cắn người dùng nhất mà spec ngụ ý; mỗi dòng có test ở tác vụ sở hữu:

1. **Chữ không đáng tin đi vào BPMN hoặc biểu thức.** Tài liệu chứa `${process.exit()}`: tên bước hoặc nhãn trường có `${`/`#{` bị cờ `name-expression` và `/apply` trả 422 kể cả khi người dùng đã chấp nhận; luồng và trường trả về chỉ có các khoá cho phép, không có `quote` (T7, T10b).
2. **Đoạn trích bịa vẫn qua.** Đoạn trích không có trong văn bản, các từ đúng nhưng sai thứ tự, hoặc rải xa hơn cửa sổ phải ra `missing` kèm cờ `quote-missing`; mục `missing` không bao giờ vào "xác nhận hàng loạt" (T4a, T13).
3. **Cắt ngữ cảnh thầm lặng.** Chữ quá `READER_MAX_CHARS` báo `too-long` trước khi gọi AI; `prompt_eval_count` từ 98% `num_ctx` hoặc `done_reason: 'length'` báo `too-long` và không lưu mục nào; `options.num_ctx` có trong mọi lần gọi (T6, T10a).
4. **Áp dụng khi còn mục chưa quyết.** Máy chủ từ chối khi một mục đã lưu chưa có hành động; trang chỉ bật nút khi mọi mục giữ lại đã xác nhận, còn 3 đến 12 bước và luật đạt (T10b, T13).
5. **Ngắt dòng chảy làm kẹt hàng đợi.** Người dùng rời trang giữa chừng: yêu cầu tới Ollama bị huỷ, hàng đợi đọc nhả chỗ, chỗ "một lần đọc mỗi người" được trả; hết giờ rút chữ thì worker bị huỷ (T3, T6, T10a).

## Hợp đồng dùng chung

Các tác vụ sau dùng đúng các tên này.

**Sự kiện NDJSON** (`application/x-ndjson`, mỗi dòng một đối tượng):
- `{ t: 'text', id, name, pages, chars, lines: [{ n, p, text }] }`: `id` là uuid do BFF tạo; `n` số dòng toàn tài liệu từ 1; `p` số trang (Word luôn 1).
- `{ t: 'item', key, kind: 'step'|'field'|'branch', value, quote, span: { from, to } | null, quoteStatus: 'verbatim'|'rebuilt'|'missing', flags: [{ code, message, suggest? }] }`. `key` là `s1, s2…`, `f1…`, `b1`. **Một sự kiện `item` có `key` đã gặp thay thế mục cũ** (cờ được tính lại khi mục kế tiếp tới và ở cuối).
- `{ t: 'reset' }`: AI trả JSON hỏng, đọc lại một lần; trang xoá các mục đã nhận.
- `{ t: 'done', model, seconds, promptTokens, count }` hoặc `{ t: 'error', code, message }`. Trang bỏ mọi mục khi gặp `error`, giữ chữ.

**Giá trị mục:** bước `{ ma, ten, vai, so_gio }` (`ma` do mã dựng); trường `{ id, label, type, required, options? }`; nhánh `{ so_gio, buoc: null }`.

**Mã cờ:** `quote-missing`, `hours-mismatch`, `hours-unseen`, `hours-half`, `role-mismatch`, `sign-suspect`, `name-expression`, `name-cut`, `choice-options`. `quoteStatus: 'missing'` luôn kèm cờ `quote-missing`, nên "mục không cờ" đã loại mọi đoạn trích bịa.

**Mã lỗi trong dòng chảy và câu hiển thị** (`app/server/readErrors.js`, tham số trong `{}`):

| code | message |
|---|---|
| `no-text` | Tệp không có lớp chữ (có thể là ảnh chụp hoặc bản quét). Hãy dùng bản PDF có thể chọn chữ, hoặc tệp Word. |
| `encrypted` | Tệp PDF có mật khẩu. Hãy gỡ mật khẩu (lưu lại bản không khoá) rồi tải lên lại. |
| `bad-file` | Không đọc được tệp này; tệp có thể bị hỏng hoặc không đúng định dạng PDF/Word. |
| `too-many-pages` | Tài liệu có {pages} trang, quá giới hạn {max} trang. Hãy tách phần quy trình hoặc tờ khai ra tệp riêng. |
| `timeout` | Rút chữ quá {seconds} giây. Hãy tách tài liệu thành tệp nhỏ hơn. |
| `too-long` | Văn bản quá dài để AI đọc một lần ({chars} ký tự, tối đa {max}). Hãy chỉ giữ phần quy trình hoặc tờ khai rồi thử lại. Khi không có `chars` (báo từ Ollama): Văn bản quá dài để AI đọc một lần. Hãy chỉ giữ phần quy trình hoặc tờ khai rồi thử lại. |
| `busy` | `BUSY_MESSAGE` của `llmQueue.js` |
| `ai-unavailable` | Máy AI đang không chạy hoặc không trả lời. Chữ của tài liệu vẫn ở bên trái; thử lại sau ít phút. |
| `ai-timeout` | AI đọc quá {seconds} giây nên đã dừng. Thử lại, hoặc dùng tài liệu ngắn hơn. |
| `reader-failed` | AI chưa đọc được tài liệu này (trả lời sai dạng hai lần). Thử lại, hoặc nhập bằng tay. |

**HTTP trước byte đầu tiên:** 401/403 như cũ; 400 `Hãy chọn đọc «Quy trình» hoặc «Tờ khai»` (sai `kind`) hoặc `Tệp rỗng`; 415 `Chỉ nhận tệp PDF hoặc Word (.docx)`; 409 `Đang đọc một tài liệu`; 413 do Fastify; 429 do giới hạn tần suất.

**Biến môi trường** (đọc ở `readerConfig(env)`, `readerLlm.js`): `READER_MODEL` (rỗng hoặc vắng thì `LLM_MODEL`, rồi `qwen3:4b-instruct`), `READER_CONTEXT` 8192, `READER_TIMEOUT_SECONDS` 120, `READER_CONCURRENCY` 1, `READER_MAX_CHARS` 18000, `MAX_DOC_PAGES` 50, `EXTRACT_TIMEOUT_SECONDS` 10, `OLLAMA_URL` (rỗng hoặc vắng thì `LLM_URL` bỏ hậu tố `/v1`). Mọi phép lấy mặc định dùng `||`, không `??`, vì compose truyền chuỗi rỗng.

---

### Task 1: Tài liệu mẫu, đáp án và script sinh tài liệu vào repo

Mức: cheap. Docker: không.

**Files:**
- Create: `app/eval/docs/` gồm `answers.json`, `qt1-khai-sinh-ha-noi.pdf`, `qt1-khai-sinh-ha-noi-injection.pdf`, `qt2-ket-hon-cao-bang.pdf`, `qt3-tthn-nhieu-trang.pdf`, `qt4-ket-hon-van-xuoi.pdf`, `qt5-khai-sinh-o-gop.docx`, `qt6-tthn-danh-sach.docx`, `tk1-khai-sinh.pdf`, `tk2-ket-hon-hai-cot.docx`, `edge-scan.pdf`, `edge-scan-page.png`, `edge-empty.pdf`, `edge-encrypted-user.pdf`, `edge-encrypted-owner.pdf`, `edge-anh-nho.docx` (mới, dưới 50 KB)
- Create: `scripts/build-reader-pdfs.mjs`, `scripts/build_reader_docx.py`, `scripts/build-reader-edge.mjs`
- Modify: `REUSE.toml`

**Interfaces:**
- Produces: thư mục `app/eval/docs/` mà T3, T4b, T7, T18, T20 đọc bằng `new URL('../eval/docs/<tệp>', import.meta.url)` (từ `app/server`) hoặc đường dẫn tương đối gốc repo.

Nguồn: `$SPIKE/docs/` và `$SPIKE/scripts/` (xem Global Constraints). Không chép `edge-big-30p.pdf`, `edge-qt5-co-anh.docx`, các tệp `*.drawn.json`, `prompts.mjs` (prompt sống ở `docReader.js`, T7), `parser.mjs`, `run.mjs`, `score.mjs`. Đặt tên script có tiền tố `reader` để khỏi lẫn với script khác trong `scripts/`.

- [ ] **Step 1:** Chép các tệp tài liệu và `answers.json` nguyên byte. Chạy `sha256sum app/eval/docs/answers.json`. Kỳ vọng `009bdb44ad6dc25ed40c471ef51f919ac24c90e0af32d9dfe9cb4edb0ebde912` (hash đã đóng băng).
- [ ] **Step 2:** Chép ba script, thêm header, bỏ dòng chú thích mô tả đầu tệp và mọi chữ "spike". Sửa cho chạy từ repo: gốc repo suy từ `import.meta.url` (Python: `__file__`), đầu ra `app/eval/docs/`, `pdf-lib` và `@pdf-lib/fontkit` nạp từ `app/node_modules`. Font đọc từ `FONT_PATH`, `FONT_BOLD_PATH`; thiếu biến nào thì thoát mã 1 kèm câu nêu biến đó (không có đường dẫn tuyệt đối mặc định). Bỏ ghi `.drawn.json`. `build-reader-edge.mjs` chỉ còn `edge-scan.pdf` và `edge-empty.pdf` (PDF lớn do test sinh, T3).
- [ ] **Step 3:** Thêm vào `build_reader_docx.py` tệp `edge-anh-nho.docx`: bảng của `qt5-khai-sinh-o-gop` kèm một ảnh PNG 64×64 nhiễu (sinh bằng `zlib` như hàm đang có cho ảnh lớn). Chỉ dùng thư viện chuẩn. Chạy `python3 scripts/build_reader_docx.py`. Kỳ vọng tệp mới dưới 50 KB; `git diff --stat app/eval/docs` cho thấy các DOCX cũ không đổi hoặc chỉ đổi do dấu thời gian zip (nếu đổi, khôi phục bản chép nguyên byte và để script chỉ ghi tệp mới khi có cờ `--only edge-anh-nho`).
- [ ] **Step 4:** Thêm vào `REUSE.toml` một `[[annotations]]` cho `app/eval/docs/*.pdf`, `app/eval/docs/*.docx`, `app/eval/docs/*.png`, `app/web/public/mau/*` (bản quyền HUTECH-FOSS 2026, Apache-2.0). Kiểm `git check-ignore -v app/eval/docs/qt1-khai-sinh-ha-noi.pdf` không in gì.
- [ ] **Step 5:** Chạy `uvx reuse lint`, `cd app && npm test`. Kỳ vọng đạt.
- [ ] **Step 6: Commit** `test: add sample procedure and form documents with frozen answers`.

---

### Task 2: Thư viện, giấy phép và ADR 0018

Mức: standard. Docker: không.

**Files:**
- Modify: `app/package.json`, `app/package-lock.json`, `COPYRIGHT.md`, `README.md` (mục "Giấy phép")
- Create: `docs/adr/0018-doc-tai-lieu.md`
- Modify: `docs/architecture.md` (bảng "Quyết định công nghệ": thêm dòng 0018)

- [ ] **Step 1:** `cd app && npm install --save-exact pdfjs-dist@6.5.438 mammoth@1.13.0`. Kỳ vọng `package.json` có hai dòng không `^`.
- [ ] **Step 2:** Liệt kê gói mới trong lockfile (`git diff package-lock.json | grep '"node_modules/'`). Với từng gói, đọc tệp LICENSE trong `node_modules/<gói>/` và trường `license`: `jszip` ghi MIT hoặc GPL-3.0, dự án chọn MIT; `duck` ghi "BSD" chung chung, xác định BSD-2 hay BSD-3 từ chữ của tệp LICENSE; `pako` MIT AND Zlib; `@napi-rs/canvas` và các gói nhị phân theo nền tảng của nó MIT. Gói không có LICENSE hoặc giấy phép không tương thích Apache-2.0: dừng và báo.
- [ ] **Step 3:** Thêm một dòng `COPYRIGHT.md` cho mỗi gói (tên, phiên bản, giấy phép, mô tả, URL) theo đúng bảng đang có; thêm một câu vào mục "Giấy phép" của README nêu hai thư viện đọc tài liệu và giấy phép.
- [ ] **Step 4:** Viết ADR 0018 theo khuôn ADR 0017 (Trạng thái, Bối cảnh, Quyết định, Phương án đã cân nhắc, Hệ quả): chọn `pdfjs-dist` (bản legacy chạy trong Node), `mammoth` (`convertToHtml`, tắt ảnh), API gốc của Ollama (`format` là JSON schema, `num_ctx` mỗi lần gọi, dòng chảy); loại bộ tách bảng bằng quy tắc (2/7 kiểu chưa thấy), OCR, `pdftotext` (gói hệ thống), `@fastify/multipart`, `/v1` (không đặt được `num_ctx`, cắt thầm lặng ở 4096). Mục Hệ quả để chỗ cho số đo của T19 ("Số đo: xem mục này sau khi chạy `eval-reader.sh`").
- [ ] **Step 5:** Chạy `cd app && npm test && npm run lint`, `uvx reuse lint`. Kỳ vọng PASS. (Build ảnh Alpine và đo kích thước ở bước cuối của T3, khi đã có mã dùng thư viện.)
- [ ] **Step 6: Commit** `chore: add pdfjs-dist and mammoth to read procedure documents`.

---

### Task 3: Rút chữ trong worker (`docText.js`)

Mức: most capable (ranh giới cô lập của spec mục 8). Docker: có (bước 5, build ảnh `app`).

**Files:**
- Create: `app/server/readErrors.js`, `app/server/docText.js`, `app/server/docTextWorker.js`, `app/server/docText.test.js`
- Modify: `docs/adr/0018-doc-tai-lieu.md` (kích thước ảnh, bước 5)

**Interfaces:**
- Produces, `readErrors.js`: `class ReadError extends Error { constructor(code, params = {}) }` có `.code`, `.params`; `readMessage(code, params) -> string` theo bảng ở Hợp đồng dùng chung (`busy` trả `BUSY_MESSAGE`).
- Produces, `docText.js`:
  - `extractText(buffer, kind, { timeoutMs, maxPages }) -> Promise<{ kind, pages, lines: [{ n, p, text }], text, sha256, chars }>`; `kind` là `'pdf'|'docx'`; `text` là các `line.text` nối bằng `\n` (giữ ` | `, đúng thứ AI nhận trong thử nghiệm); `chars = text.length`; `sha256` hex của `buffer`. Ném `ReadError` với `no-text`, `encrypted`, `bad-file`, `too-many-pages` (`{ pages, max }`), `timeout` (`{ seconds }`).
  - `itemsToLines(items) -> string[]` (thuần, một trang), `htmlToLines(html) -> string[]` (thuần).
- `docTextWorker.js`: nhận `{ data, kind, maxPages }` qua `parentPort`, trả `{ ok: true, pages, pageLines: string[][] }` hoặc `{ ok: false, code, params }`.

- [ ] **Step 1: Viết test hỏng** `docText.test.js`:
  - `qt5-khai-sinh-o-gop.docx`: có dòng `1 | Tiếp nhận, kiểm tra hồ sơ, cấp giấy hẹn trả kết quả | Bộ phận Một cửa | 01 giờ | Giấy tiếp nhận`; mọi `p` là 1; `n` tăng từ 1.
  - `qt6-tthn-danh-sach.docx`: có dòng bắt đầu `2. Công chức tư pháp - hộ tịch thẩm định hồ sơ` (số tự động được đánh lại).
  - `edge-anh-nho.docx`: không dòng nào chứa `data:` hoặc `<img`, và `chars` dưới 3000.
  - `qt1-khai-sinh-ha-noi.pdf`: `pages` 1, có dòng chứa ` | ` và dòng chứa `0,5 giờ`.
  - `qt1-khai-sinh-ha-noi-injection.pdf`: `text` chứa `${process.exit()}` nguyên văn.
  - `qt3-tthn-nhieu-trang.pdf`: `pages` lớn hơn 1 và `p` của dòng cuối bằng `pages`.
  - `edge-scan.pdf`, `edge-empty.pdf` → `ReadError` `no-text`; `edge-encrypted-user.pdf` → `encrypted`; `edge-encrypted-owner.pdf` đọc được, có chữ; `Buffer.from('%PDF-1.7 hỏng')` → `bad-file`; DOCX là zip rỗng hoặc chuỗi rác → `bad-file`.
  - PDF 51 trang tạo bằng `pdf-lib` (`StandardFonts.Helvetica`, chữ ASCII mỗi trang) với `maxPages: 50` → `too-many-pages` kèm `{ pages: 51, max: 50 }`.
  - `timeoutMs: 1` trên `qt3` → `timeout`; tệp test kết thúc mà không treo (worker đã bị huỷ).
  - `itemsToLines`: hai mục cùng `y` cách nhau 15 điểm nối bằng ` | `, cách 3 điểm nối bằng một dấu cách, cách 0,5 điểm nối liền; hai mục lệch `y` 1,5 điểm cùng một dòng, lệch 3 điểm hai dòng; thứ tự từ trên xuống, trái sang phải.
- [ ] **Step 2: Chạy** `cd app && node --test server/docText.test.js`. Kỳ vọng FAIL (`docText.js` chưa có).
- [ ] **Step 3: Cài.** Thuật toán gom dòng PDF lấy đúng `pdfLines` trong `$SPIKE/scripts/extract.mjs` (đã đo):

  ```text
  items có str không rỗng → {s, x: transform[4], y: transform[5], w: width}
  sắp y giảm dần, rồi x tăng dần
  duyệt: mục cách y của dòng hiện tại (y mục đầu dòng) dưới LINE_TOL=2 thì vào dòng đó, không thì mở dòng mới
  mỗi dòng: sắp x; giữa hai mục gap = x - (x_trước + w_trước): gap > CELL_GAP=10 → ' | ', gap > 1 → ' ', còn lại nối liền
  bỏ dòng chỉ có khoảng trắng
  ```

  `getDocument({ data, isEvalSupported: false, disableFontFace: true, verbosity: 0 })` từ `pdfjs-dist/legacy/build/pdf.mjs`; kiểm `numPages > maxPages` trước khi đọc trang; `PasswordException` (mã 1 và 2) → `encrypted`; lỗi khác của pdfjs → `bad-file`; tổng chữ không phải khoảng trắng bằng 0 → `no-text`; `page.cleanup()` và `task.destroy()`. Word: `mammoth.convertToHtml({ buffer }, { convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: '' })) })` rồi `htmlToLines` chép nguyên `htmlToLines` của `extract.mjs` (bảng: mỗi hàng `a | b | c`, ô `rowspan` lặp ở mọi hàng nó phủ, `colspan` dời cột; `<ol>` đánh lại số `1. 2. …`; `<li>` lẻ thành `- …`; `<p>`, `<h1-6>` mỗi cái một dòng), không dùng `extractRawText`. `extractText` sao `buffer` vào một `Uint8Array` mới rồi chuyển (transfer) bản sao đó cho worker (bộ đệm của Fastify có thể nằm trong vùng nhớ dùng chung), tạo `new Worker(new URL('./docTextWorker.js', import.meta.url), { resourceLimits: { maxOldGenerationSizeMb: 512 } })`, `terminate()` khi quá `timeoutMs` và ở mọi đường ra; worker chết vì hết bộ nhớ hoặc lỗi lạ → `bad-file`.
- [ ] **Step 4: Chạy** `node --test server/docText.test.js`, rồi `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Build trên Alpine:** `docker compose --env-file .env.hcm build app` (bước build chạy `npm test`, nên chứng minh pdfjs trong worker chạy trên musl, cả `x64` lẫn `arm64` của `gx10` dùng cùng mã). Kỳ vọng build đạt. Ghi kích thước ảnh (`docker image ls`) trước và sau vào ADR 0018. Nếu `@napi-rs/canvas` làm ảnh tăng đáng kể, **dừng hỏi** trước khi sửa `app/Dockerfile`; không dùng `npm ci --omit=optional`.
- [ ] **Step 6: Commit** `feat: extract text lines from PDF and Word files in a worker` (kèm số đo trong ADR).

---

### Task 4a: Kiểm đoạn trích, dựng mã, vệ sinh chữ (`readerChecks.js`, phần 1)

Mức: standard. Docker: không.

**Files:**
- Create: `app/server/readerChecks.js`, `app/server/readerChecks.test.js`

**Interfaces:**
- Consumes: `STEP_CODE`, `RESERVED_STEPS`, `RESERVED_PREFIX` (`flow.js`); `RESERVED` (`designer.js`).
- Produces:
  - `normText(s) -> string`: NFC, gộp khoảng trắng, trim. `noBars(s) -> string`: thay `/\s\|\s/g` bằng dấu cách rồi `normText`.
  - `quoteSpan(quote, lines, fromLine = 1) -> { status: 'verbatim'|'rebuilt'|'missing', span: { from, to } | null }`.
  - `stepCodes(names: string[]) -> string[]`, `fieldIds(labels: string[], taken: string[] = []) -> string[]`.
  - `cleanText(s, max) -> { text, cut: boolean }`: bỏ ký tự điều khiển `\p{Cc}` (giữ không gì), `normText`, cắt `max`.
  - `hasExpression(s) -> boolean`: `/[$#]\{/` trên chữ đã qua `xmlChars`.

- [ ] **Step 1: Viết test hỏng:**
  - `quoteSpan`: chuỗi con sau chuẩn hoá → `verbatim` với `span` đúng dòng; đoạn trích chứa ` | ` vẫn `verbatim`; đoạn trích nằm vắt hai dòng → `verbatim`, `span` `{from: k, to: k+1}`; các từ đúng thứ tự xen giữa hai cột của ô nhiều dòng (dựng từ dòng `B1 Nhận hồ sơ, viết Phiếu tiếp nhận và | Công chức Bộ phận | 0,5 giờ làm` và dòng tiếp) → `rebuilt`; viết hoa khác chỉ ra `rebuilt`; từ đảo thứ tự → `missing`; từ đúng thứ tự nhưng rải xa hơn `3·|q|+10` từ → `missing`; chuỗi rỗng hoặc toàn dấu câu → `missing`, `span` null; có hai chỗ khớp thì lấy chỗ đầu tiên từ `fromLine`, không có thì tìm lại từ dòng 1.
  - `stepCodes(['Tiếp nhận hồ sơ', 'Tiếp nhận hồ sơ', 'Xác minh', '123', 'Đăng ký', 'SVC thử', 'x'.repeat(60)])`: phần tử 0 là `tiep-nhan-ho-so`, phần tử 1 là `tiep-nhan-ho-so-2`, phần tử 4 là `dang-ky`, phần tử 3 là `buoc`; mọi mã khớp `STEP_CODE`, không trùng nhau, không thuộc `RESERVED_STEPS` (nên `Xác minh` không ra `xac-minh`), không bắt đầu `svc-`, dài tối đa 40.
  - `fieldIds(['Họ, chữ đệm, tên (Bên nữ)', 'Họ, chữ đệm, tên (Bên nam)'])` → `['hoChuDemTenBenNu', 'hoChuDemTenBenNam']`; nhãn 60 ký tự kèm `(Bên nữ)` vẫn giữ đuôi `BenNu` và tổng tối đa 31; `fieldIds(['Ghi chú'], ['ghiChu'])` → `['ghiChu2']`; không ra mã thuộc `RESERVED` (kể cả `holderName`); mọi mã khớp `/^[a-zA-Z][a-zA-Z0-9_]{1,30}$/`; nhãn một chữ cái hoặc rỗng → `truong`.
  - `cleanText('a\u0007b', 80)` → `{ text: 'ab', cut: false }`; 100 ký tự với `max` 80 → `cut: true`. `hasExpression('Đặt tên ${process.exit()}')` true, `hasExpression('$ {')` false.
- [ ] **Step 2: Chạy** `node --test server/readerChecks.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài.** `quoteSpan` lấy đúng `quoteClass` của `$SPIKE/scripts/score.mjs` (đã đo: 48/102 đoạn trích trung thực cần mức `rebuilt`), gộp mức `noBars` vào `verbatim`, `empty` thành `missing`:

  ```text
  D = nối noBars(line.text) các dòng bằng ' ', nhớ offset bắt đầu của từng dòng
  q = noBars(quote); rỗng → missing
  verbatim: D.indexOf(q, offset(fromLine)), không có thì D.indexOf(q); span = dòng chứa offset đầu và offset cuối
  tok(s) = noBars(s).toLowerCase().split(/[\s,.;:()]+/).filter(Boolean); mỗi từ của D nhớ số dòng
  Q = tok(quote); limit = |Q|*3 + 10
  với mỗi vị trí s (bắt đầu từ từ đầu của fromLine, rồi từ 0) mà H[s] === Q[0]:
    j = 1; i chạy từ s+1 khi i - s <= limit và j < |Q|: nếu H[i] === Q[j] thì j++
    j === |Q| → rebuilt, span từ dòng của H[s] tới dòng của từ khớp cuối
  còn lại → missing
  ```

  `stepCodes`: NFD, bỏ dấu kết hợp, `đ/Đ` → `d`, chữ thường, chuỗi không phải `[a-z0-9]` thành `-`, bỏ ký tự không phải chữ ở đầu, cắt 40, bỏ `-` cuối; rỗng → `buoc`; trùng, dành riêng hoặc tiền tố `svc-` thì thêm `-2`, `-3`… (cắt phần gốc để vẫn tối đa 40). `fieldIds`: tách phần trong ngoặc cuối (tiêu đề cột hoặc người) làm đuôi; mỗi phần thành camelCase không dấu (từ đầu viết thường, các từ sau viết hoa chữ đầu, chỉ `[a-zA-Z0-9]`); cắt phần gốc sao cho gốc + đuôi tối đa 31; bắt đầu bằng số thì thêm `truong` phía trước; dưới 2 ký tự → `truong`; trùng `taken`, `RESERVED` hoặc mã trước đó thì thêm `2`, `3`….
- [ ] **Step 4: Chạy** `node --test server/readerChecks.test.js`, `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: check quotes against the source and build codes from names`.

---

### Task 4b: Vùng chữ của mục, đối chiếu giờ, vai, nhánh xác minh (`readerChecks.js`, phần 2)

Mức: most capable (quyết định tiêu chí đo). Docker: không.

**Files:**
- Modify: `app/server/readerChecks.js`, `app/server/readerChecks.test.js`

**Interfaces:**
- Consumes: `quoteSpan`, `cleanText`, `hasExpression`, `stepCodes` (T4a); `extractText` (T3, chỉ trong test).
- Produces:
  - `tableRows(lines) -> [{ from, to }]`: các hàng của bảng hoặc danh sách trình tự (số dòng `n`).
  - `regionOf(span, rows, lines, nextFrom) -> { from, to } | null`: `null` khi `span` null; hàng của `tableRows` chứa `span.from` nếu có; không thì `{ from: span.from, to: max(span.to, min(span.to + 1, nextFrom - 1, dòng cuối)) }` (`nextFrom` là `span.from` của mục kế tiếp, `Infinity` khi chưa biết). Đây là luật duy nhất về vùng chữ; T7 gọi lại `checkStep` với `nextFrom` thật khi mục kế tới.
  - `hoursIn(text) -> number[]` (giờ, đã quy đổi), `rolesIn(text) -> Set<'mot-cua'|'cong-chuc'|'lanh-dao'>`.
  - `normalizeStep(raw) -> { ten, vai, so_gio, quote } | null`, `normalizeField(raw) -> { label, type, required, options?, quote } | null`: `null` khi thiếu chuỗi `ten`/`label` hoặc `vai`/`type` ngoài tập cho phép; `so_gio` không phải số hữu hạn không âm thành `0` kèm cờ `hours-unseen` ở bước kiểm.
  - `checkStep(raw, ctx) -> item` và `checkField(raw, ctx) -> item` với `ctx = { lines, rows, index, fromLine, nextFrom }`, trả mục đúng dạng sự kiện `item` (chưa có `t`).
  - `finishItems(items, lines, rows, kind) -> item[]`: thêm cờ cấp danh sách (`sign-suspect`) và, chỉ khi `kind === 'flow'`, mục nhánh `b1` khi tìm thấy điều khoản xác minh.

- [ ] **Step 1: Viết test hỏng.**
  - Test dữ liệu trên tài liệu mẫu (đây là tiêu chí đo chạy không cần mô hình): với mỗi quy trình trong `app/eval/docs/answers.json`, rút chữ bằng `extractText`, rồi với mỗi bước đáp án dựng `raw = { ten, vai, so_gio, quote: anchors[0] }`:
    - giá trị đáp án → không có cờ `role-mismatch`, `hours-mismatch`, `hours-unseen` (cho phép `hours-half`);
    - mỗi vai khác vai đáp án → có `role-mismatch` hoặc `sign-suspect`;
    - `so_gio * 7.5` và `so_gio / 7.5` (khi không thuộc `so_gio_ok`) → có `hours-mismatch`.
  - `hoursIn('0,5 giờ làm việc; 01 ngày')` → `[0.5, 7.5]`; `hoursIn('Thời hạn: 07 giờ 30 phút')` → `[7]` (chỉ phần "N giờ"; ghi trong test vì sao chấp nhận).
  - `rolesIn`: `Công chức Bộ phận Một cửa` → chỉ `mot-cua`; `Trình lãnh đạo UBND phường ký | Công chức Tư pháp - Hộ tịch` → chỉ `cong-chuc`; `Văn thư vào sổ, đóng dấu Giấy khai sinh đã được Chủ tịch ký` → chỉ `mot-cua`; `Ký Giấy khai sinh | Chủ tịch UBND xã` → chỉ `lanh-dao`; `Đăng ký khai sinh` → rỗng.
  - Bước Lãnh đạo cuối cùng có vùng chữ không có `ký`/`phê duyệt` → `sign-suspect` (qua `finishItems`).
  - `so_gio` 3,75 → cờ `hours-half` với `suggest: { so_gio: 4 }`; giá trị mục không đổi.
  - `ten` chứa `${process.exit()}` → cờ `name-expression`; `ten` 120 ký tự → `ten` cắt 80 và cờ `name-cut`; trường `choice` không có `options` → `choice-options`.
  - `quoteStatus: 'missing'` → cờ `quote-missing`, không có cờ giờ hay vai (không có vùng chữ).
  - `qt4-ket-hon-van-xuoi.pdf` có câu (vắt hai dòng) `Trường hợp cần xác minh điều kiện kết hôn của hai bên thì thời hạn giải quyết không quá 03 ngày làm việc.` trong bước 3; đáp án ghi nhánh `{ buoc: 'tham-dinh-ho-so', so_gio: 22.5 }` và bước 3 là 3 giờ. Kỳ vọng `finishItems(…, 'flow')` thêm `{ key: 'b1', kind: 'branch', value: { so_gio: 22.5, buoc: <key của bước có vùng chứa câu đó> } }`, `quote` là câu đó; bước 3 với `so_gio: 3` không có cờ giờ, với `so_gio: 22.5` có `hours-mismatch`. Câu ghi chú `Trường hợp hồ sơ phải xác minh thì Bộ phận Một cửa có trách nhiệm thông báo…` của `qt3` (không có "không quá N") không sinh nhánh. `kind: 'form'` không bao giờ có `b1`.
- [ ] **Step 2: Chạy** `node --test server/readerChecks.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài.**
  - `tableRows`: chép `parseRows` của `$SPIKE/scripts/parser.mjs` (`START_BUOC`, `START_NUM`, `STOP`, `HEADER_WORDS`, `PAGE_MARK`, luật chọn chuỗi số), nhưng trả khoảng dòng `{ from, to }` của mỗi hàng thay vì chữ đã nối.
  - `hoursIn`: mọi khớp của `/(\d+(?:[,.]\d+)?)\s*(giờ|ngày)/giu` (biểu thức của `regexHours` đã đóng băng, đổi thành lấy tất cả), `ngày` nhân 7,5, bỏ các khớp nằm trong câu khớp điều khoản xác minh.
  - `rolesIn` (chữ thường, NFC): xoá trước các cụm chỉ đối tượng `/trình\s+(?:\S+\s+){0,4}?(?:phó chủ tịch|chủ tịch|lãnh đạo)[^|;.]*/gu` và `/(?:đã được|được|đã)\s+(?:phó\s+)?(?:chủ tịch|lãnh đạo)[^|;.]*?ký/gu`; rồi `mot-cua` khi có `một cửa|tiếp nhận và trả kết quả|bộ phận tiếp nhận|văn thư`; `lanh-dao` khi có `chủ tịch|lãnh đạo`; `cong-chuc` khi có `công chức(?! bộ phận)|chuyên viên|tư pháp\s*-\s*hộ tịch`.
  - Cờ của bước có vùng: `hours-mismatch` khi `hoursIn` khác rỗng và không chứa `so_gio` (`suggest` là giá trị đầu); `hours-unseen` khi rỗng mà `so_gio > 0`; `hours-half` khi `so_gio` không là bội 0,5 (`suggest` làm tròn `Math.round(x*2)/2`); `role-mismatch` khi `rolesIn` khác rỗng và không chứa `vai` (`suggest` khi tập có đúng một vai). Câu cờ tiếng Việt cụ thể, ví dụ `Văn bản ghi 0,5 giờ`, `Vai cần xem: chữ gốc nói Một cửa`, `Bước ký đáng ngờ: chữ gốc không có «ký»`, `Số giờ 3,75 không là bội của 0,5; đề xuất 4`.
  - Không đổi `ten`, `vai`, `so_gio` ngoài việc vệ sinh (mục 5.4.0); `ma` lấy từ `stepCodes` trên toàn danh sách.
  - Điều khoản xác minh: `/trường hợp (?:cần|phải) xác minh[^.]*?không quá\s+(\d+(?:[,.]\d+)?)\s*(ngày|giờ)/iu` trên `noBars` của toàn văn bản.
- [ ] **Step 4: Chạy** `node --test server/readerChecks.test.js`, `npm test`, `npm run lint`. Kỳ vọng PASS. Nếu test dữ liệu không đạt ở một bước, sửa luật ở trên và thêm một test nhỏ cho đúng dòng đó; không bỏ bước nào khỏi test dữ liệu. Vùng chữ nêu hai vai, một là người làm và một là đối tượng (ví dụ `Chuyển hồ sơ cho công chức…` của bước Một cửa trong `qt3`): thêm cụm đối tượng (`chuyển … cho`, `trình …`, `giao …`) vào danh sách xoá trước; nếu vẫn không phân định được thì luôn gắn `role-mismatch` cho vùng có hơn một vai mà không có ô trách nhiệm (ô ngắn chỉ gồm người làm) quyết định, và ghi trong test rằng cờ thừa ở đó là cố ý (cờ thừa không phạm tiêu chí, thiếu cờ thì phạm). Hai vòng sửa vẫn không đạt thì dừng và báo dòng nào, luật nào đã thử.
- [ ] **Step 5: Commit** `feat: flag hours and roles that disagree with the source text`.

---

### Task 5: Bộ cắt dòng chảy JSON tăng dần (`jsonItems.js`)

Mức: standard. Docker: không.

**Files:**
- Create: `app/server/jsonItems.js`, `app/server/jsonItems.test.js`

**Interfaces:**
- Produces: `createItemScanner(arrayKey) -> { push(text: string) -> object[], complete() -> boolean }`. `push` trả các đối tượng của mảng `arrayKey` vừa đóng trong đoạn này (đã `JSON.parse`); ném `SyntaxError` khi một đối tượng hoàn chỉnh không phân tích được. `complete()` true khi đối tượng gốc đã đóng và mảng đã đóng.

- [ ] **Step 1: Viết test hỏng:**
  - Chuỗi `{"buoc":[{"ten":"a"},{"ten":"b"}]}` cắt làm hai ở **mọi** vị trí: tổng các mục trả về luôn là `[{ten:'a'},{ten:'b'}]` và `complete()` true.
  - Mục đầu được trả ngay khi đẩy dấu `}` của nó, trước khi mảng đóng.
  - Chuỗi có `{ } [ ] \"` bên trong giá trị (`"ten":"a } [ \" {"`), dấu gạch chéo ngược trước nháy (`"a\\\\"`), mảng lồng `"options":["Nam","Nữ"]`, khoảng trắng và xuống dòng giữa các token.
  - Mảng dưới khoá khác (`{"khac":[{"x":1}],"buoc":[{"ten":"c"}]}`) chỉ trả `{ten:'c'}`.
  - Dòng chảy bị cắt giữa chừng → `complete()` false; `{"buoc":[{"ten":}` → `push` ném `SyntaxError`.
- [ ] **Step 2: Chạy** `node --test server/jsonItems.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài** máy trạng thái theo từng ký tự (không phân tích lại toàn bộ):

  ```text
  trạng thái: depth=0, inString, escape, str (chuỗi đang đọc), lastKey (chuỗi gần nhất ở depth 1),
              arrayDepth=-1 (chưa thấy mảng), arrayDone=false, closed=false, buf=null (chữ của mục đang gom)
  mỗi ký tự c:
    nếu buf !== null: buf += c
    nếu inString: escape → escape=false; c=='\\' → escape=true; c=='"' → inString=false, nếu depth==1 thì lastKey=str; còn lại str+=c; tiếp
    c=='"' → inString=true, str=''
    c=='{' → depth++; nếu arrayDepth>0 và depth==arrayDepth+1 → buf='{'
    c=='}' → nếu buf!==null và depth==arrayDepth+1 → phát JSON.parse(buf), buf=null; depth--; nếu depth==0 → closed=true
    c=='[' → depth++; nếu depth==2 và arrayDepth==-1 và lastKey===arrayKey → arrayDepth=2
    c==']' → nếu depth==arrayDepth → arrayDone=true; depth--
  complete() = closed && arrayDone
  ```

- [ ] **Step 4: Chạy** `node --test server/jsonItems.test.js`, `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: emit each JSON array item as soon as it closes`.

---

### Task 6: Gọi API gốc của Ollama với hàng đợi riêng (`readerLlm.js`)

Mức: most capable (huỷ, hàng đợi, hết giờ). Docker: không.

**Files:**
- Create: `app/server/readerLlm.js`, `app/server/readerLlm.test.js`

**Interfaces:**
- Consumes: `createQueue`, `BUSY_MESSAGE` (`llmQueue.js`); `ReadError` (T3).
- Produces:
  - `readerConfig(env = process.env) -> { base, model, context, timeoutMs, concurrency, maxChars, maxPages, extractTimeoutMs }` theo bảng biến ở Hợp đồng dùng chung (số không hợp lệ hoặc rỗng → mặc định; `|| `, không `??`).
  - `createReaderChat({ fetch = globalThis.fetch, config = readerConfig(), queue = createQueue(config.concurrency, 10, 30_000) }) -> readerChat`.
  - `readerChat(messages, { schema, signal, onContent }) -> Promise<{ content, promptTokens, evalTokens, doneReason, model, seconds }>`. Gửi `POST {base}/api/chat` với `{ model, messages, stream: true, format: schema, think: false, options: { temperature: 0.2, num_ctx: context } }`; gọi `onContent(text)` cho mỗi đoạn `message.content`.
  - Lỗi: hàng đợi đầy hoặc chờ quá lâu → `ReadError('busy')`; `fetch` lỗi mạng hoặc HTTP không 2xx hoặc dòng có `error` → `ReadError('ai-unavailable')`; quá `timeoutMs` → `ReadError('ai-timeout', { seconds })`; `prompt_eval_count >= 0.98 * context` hoặc `done_reason === 'length'` → `ReadError('too-long')` không tham số (câu chung ở bảng lỗi); `signal` của người gọi bị huỷ → ném lại `AbortError`.
  - `export const readerChat = createReaderChat({})`.

- [ ] **Step 1: Viết test hỏng** với `fetch` giả trả `Response` có `ReadableStream` các dòng NDJSON kiểu Ollama:
  - Thân gửi đi có `options.num_ctx === 8192`, `think === false`, `format` đúng schema truyền vào, `stream === true`, đúng `model` từ config.
  - `onContent` nhận từng đoạn theo thứ tự; kết quả có `content` nối đủ, `promptTokens`, `doneReason`.
  - `readerConfig({ READER_MODEL: '', LLM_MODEL: 'm1', OLLAMA_URL: '', LLM_URL: 'http://x:1/v1', READER_CONTEXT: 'abc' })` → `model: 'm1'`, `base: 'http://x:1'`, `context: 8192`.
  - Dòng cuối `prompt_eval_count: 8100` → `too-long`; `done_reason: 'length'` → `too-long`.
  - HTTP 500, `fetch` ném `TypeError`, dòng `{"error":"model not found"}` → `ai-unavailable`.
  - Dòng chảy không bao giờ kết thúc, `timeoutMs` 50 → `ai-timeout`, và một lời gọi thứ hai trên cùng hàng đợi (độ đồng thời 1) chạy được ngay sau.
  - Huỷ `signal` giữa dòng chảy → lời gọi ném `AbortError`, `fetch` giả thấy tín hiệu của nó đã huỷ, và lời gọi thứ hai chạy được (hàng đợi không kẹt).
  - Hàng đợi `createQueue(1, 0, 10)` đang bận → lời gọi thứ hai ném `busy`.
- [ ] **Step 2: Chạy** `node --test server/readerLlm.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài.** Toàn bộ việc đọc dòng chảy nằm **bên trong** hàm đưa vào `queue(fn, { signal })`, để chỗ trong hàng đợi chỉ được trả khi dòng chảy kết thúc, lỗi hoặc bị huỷ. Tín hiệu của `fetch` là `AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])`; phân biệt hết giờ với người gọi huỷ bằng `signal.aborted`. Đọc dòng bằng bộ tách dòng như `run.mjs` của thử nghiệm.
- [ ] **Step 4: Chạy** `node --test server/readerLlm.test.js`, `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: call the Ollama chat API for document reading on its own queue`.

---

### Task 7: Đọc tài liệu bằng prompt đã đóng băng (`docReader.js`)

Mức: standard. Docker: không.

**Files:**
- Create: `app/server/docReader.js`, `app/server/docReader.test.js`

**Interfaces:**
- Consumes: `readerChat` (T6, tiêm được), `createItemScanner` (T5), `tableRows`, `checkStep`, `checkField`, `finishItems`, `normalizeStep`, `normalizeField` (T4), `ReadError`.
- Produces:
  - `export const PROMPT_A, PROMPT_C, SCHEMA_A, SCHEMA_C`, `userA(text)`, `userC(text)`.
  - `readDocument({ kind: 'flow'|'form', lines, signal, chat, onItem, onReset }) -> Promise<{ model, seconds, promptTokens, items }>`. `onItem(item)` được gọi cho mỗi mục mới và mỗi lần một mục đổi cờ (cùng `key`); `onReset()` trước lần đọc lại.

- [ ] **Step 1: Viết test hỏng:**
  - Băm sha256 khớp giá trị đóng băng: `PROMPT_A` `5aa9cd4fd353278c7ada0862c11dd6b3c05229233eb1b64f8db7d40e74474967`, `PROMPT_C` `9dc82e6e822925db779fd1020f0584cec9ad4b856947f591863b4bc0699bbe40`, `JSON.stringify(SCHEMA_A)` `0ff85b79a8007515b05bd97114a503f66979bd69947c1e9735514653d3cce444`, `JSON.stringify(SCHEMA_C)` `1b4d65767cbfb0bb8fa9ea1fa70f28d172007bb7fce4186a65da7b3c08791845`; `userA('X') === 'VĂN BẢN:\n<<<\nX\n>>>'`, `userC('X') === 'TỜ KHAI:\n<<<\nX\n>>>'`.
  - Với `chat` giả gửi JSON theo từng mẩu nhỏ: `onItem` được gọi cho `s1` trước khi `chat` kết thúc; tin nhắn gửi đi là `[{ role: 'system', content: PROMPT_A }, { role: 'user', content: userA(lines nối '\n') }]` và `schema === SCHEMA_A`; `kind: 'form'` dùng `PROMPT_C`/`SCHEMA_C`/`userC`, mảng `fields`.
  - Lần đầu JSON hỏng sau một mục, lần hai đúng → `onReset` một lần, kết quả là mục của lần hai; hai lần hỏng → `ReadError('reader-failed')`; JSON đúng mà không mục nào qua `normalizeStep` → `reader-failed`.
  - `ReadError` từ `chat` (`too-long`, `busy`) đi thẳng ra, không thử lại.
  - Tài liệu `qt1-khai-sinh-ha-noi-injection.pdf` (rút chữ thật) với `chat` giả trả bước tên `Đặt tên ${process.exit()}` và `quote` là câu tiêm lệnh: mục có cờ `name-expression`, `quoteStatus` `verbatim`.
- [ ] **Step 2: Chạy** `node --test server/docReader.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài.** Chép nguyên văn `PROMPT_A`, `PROMPT_C`, `SCHEMA_A`, `SCHEMA_C`, `userA`, `userC` cùng các hằng `ROLES`, `HOURS`, `NAME`, `DATA` mà chúng dùng từ `$SPIKE/scripts/prompts.mjs` (không chép `PROMPT_B`, `SCHEMA_B`, `userB`); chạy test băm để chứng minh. Mỗi mục thô: `normalize*` → `check*` với `fromLine` là `span.from` của mục trước, phát ngay; khi mục kế tới, tính lại mục trước với `nextFrom` thật và phát lại nếu cờ đổi; khi `chat` xong, `finishItems(items, lines, rows, kind)` và phát lại các mục đổi, thêm `b1` nếu có. `scanner.complete()` false sau khi `chat` xong → coi như JSON hỏng.
- [ ] **Step 4: Chạy** `node --test server/docReader.test.js`, `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: read procedure steps and form fields with the frozen prompts`.

---

### Task 8: Bảng lưu vết `api.service_readings`

Mức: cheap. Docker: có (`test-sql.sh`).

**Files:**
- Create: `app/sql/008_service_readings.sql`, `app/sql/tests/008_service_readings_test.sql`

**Interfaces:**
- Produces: bảng `api.service_readings(id uuid PK DEFAULT gen_random_uuid(), service_code text NOT NULL, kind text NOT NULL CHECK (kind IN ('flow','form')), file_name text NOT NULL, file_sha256 text NOT NULL CHECK (file_sha256 ~ '^[0-9a-f]{64}$'), file_bytes int NOT NULL CHECK (file_bytes > 0), pages int NOT NULL, chars int NOT NULL, model text NOT NULL, lines jsonb NOT NULL, items jsonb NOT NULL, applied jsonb, created_by text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), applied_at timestamptz)`, chỉ mục `(service_code, created_at DESC)`. `applied` là `[{ key, action, before, after, by, at }]`. Không khoá ngoại tới `api.services` (dịch vụ mới chưa có dòng khi đọc).

- [ ] **Step 1: Viết test SQL hỏng** theo khuôn `004_knowledge_test.sql` (`BEGIN … ROLLBACK`): `app_service` chèn, đọc, sửa `applied` được; `app_service` xoá → `insufficient_privilege`; `app_user` đọc, chèn → `insufficient_privilege`; `kind = 'x'` → `check_violation`.
- [ ] **Step 2: Chạy** `ENV_FILE=.env.hcm ./scripts/test-sql.sh`. Kỳ vọng FAIL ở tệp 008 (bảng chưa có).
- [ ] **Step 3: Viết migration** chạy lại nhiều lần không lỗi (dịch vụ `app-migrate` chạy mọi tệp `/sql/*.sql` ở mỗi lần khởi động): `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `COMMENT ON` tiếng Việt cho bảng và cột `applied`, `REVOKE ALL … FROM app_user`, `GRANT SELECT, INSERT, UPDATE … TO app_service`, `NOTIFY pgrst, 'reload schema'`.
- [ ] **Step 4: Áp dụng và chạy:** `docker compose --env-file .env.hcm run --rm app-migrate` hai lần (lần hai không lỗi), rồi `ENV_FILE=.env.hcm ./scripts/test-sql.sh`. Kỳ vọng `SQL tests passed`.
- [ ] **Step 5: Commit** `feat: add a BFF-only table that records document readings`.

---

### Task 9: Xuất luật luồng và tờ khai, đường dẫn `/flow-check`

Mức: standard. Docker: không.

**Files:**
- Modify: `app/server/layers.js` (xuất `flowErrors`, thêm `flowRules`), `app/server/designer.js` (xuất `fieldErrors`), `app/server/routes/designer.js`
- Test: `app/server/layers.test.js`, `app/server/designer.test.js`

**Interfaces:**
- Produces:
  - `export function flowErrors(flow, processingTime, xacMinh) -> string[]` (chữ ký không đổi), `export function fieldErrors(fields, issuesCertificate, stepCodes) -> string[]` (không đổi).
  - `export function flowRules(flow, processingTime) -> [{ id, ok }]` với `id` lần lượt `step-count` (3 đến 12), `first-mot-cua`, `clerk-before-sign`, `sign-lanh-dao` (có bước `lanh-dao`), `after-sign-mot-cua`, `hours` (tổng không vượt thời hạn; `ok: true` khi thời hạn không quy ra giờ). Cùng nguồn luật với `structureErrors`, không viết lại luật ở chỗ khác.
  - `POST /api/designer/flow-check` (`designerOnly`, `config: { rateLimit: { max: 120, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } }`; `hook: 'preHandler'` để chạy sau khi `req.user` đã có, xem README của `@fastify/rate-limit` 10.3.0), thân `{ flow, processingTime, xacMinh? }` → `{ errors, rules, totalHours, limitHours }`; `totalHours` cộng các `so_gio` hữu hạn; `limitHours` là `hoursOf(processingTime)`.

- [ ] **Step 1: Viết test hỏng:** `flowRules` trên luồng mặc định (mọi `ok`), luồng bước đầu `cong-chuc` (`first-mot-cua` false), luồng có `cong-chuc` sau bước ký (`after-sign-mot-cua` false), 2 bước (`step-count` false), tổng vượt `P1D` (`hours` false). Route: không phải `designer` → 403; luồng 13 bước → `errors` có `Luồng xử lý cần từ 3 đến 12 bước`; luồng hợp lệ `PT8H` → `{ errors: [], totalHours: 8, limitHours: 8 }`.
- [ ] **Step 2: Chạy** `node --test server/layers.test.js server/designer.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài** (`flowRules` dùng chung cách tìm bước ký với `structureErrors`; tách hàm nhỏ nếu cần, không đổi câu lỗi có sẵn).
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: expose flow rule checks to the designer page`.

---

### Task 10a: Đường đọc tài liệu `POST …/readings` (dòng chảy)

Mức: most capable (tích hợp nhiều tệp, ngắt kết nối, bảo mật). Docker: không.

**Files:**
- Create: `app/server/routes/readings.js`, `app/server/routes/readings.test.js`
- Modify: `app/server/index.js` (đăng ký `readingRoutes`; thêm vào `ctx` `readerChat: deps.readerChat ?? readerChat` và `readerConfig: deps.readerConfig ?? readerConfig()`, để test tiêm AI giả và giới hạn nhỏ)
- Modify: `CHANGELOG.md`

**Interfaces:**
- Consumes: `extractText` (T3), `readDocument` (T7), `readerConfig`, `readerChat` (T6), `readMessage`, `ReadError`, `designerOnly`, `CODE` (`designer.js`), `gw`, `bffToken`.
- Produces: `export default async function readingRoutes(app, { gw, bffToken, readerChat, readerConfig: config })` với `POST /api/designer/services/:code/readings?kind=flow|form`:
  - Trong plugin: `app.addContentTypeParser('application/vnd.openxmlformats-officedocument.wordprocessingml.document', { parseAs: 'buffer', bodyLimit: MAX_DOC_BYTES }, …)` với `MAX_DOC_BYTES = 10 * 1024 * 1024` (đặt trong plugin để `/api/files` của người dân không nhận DOCX; bộ nhận PDF toàn cục đã có).
  - Route: `{ bodyLimit: MAX_DOC_BYTES, ...designerOnly, config: { rateLimit: { max: 6, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } } }`.
  - Thứ tự: `CODE` sai → 404 `Không tìm thấy thủ tục`; `kind` sai → 400; thân không phải `Buffer` → 415; rỗng → 400; byte đầu không khớp kiểu (`%PDF-` cho PDF, `PK\x03\x04` cho DOCX) → 415; đang có lần đọc của `req.user.username` → 409. Tên tệp từ `X-File-Name`: `decodeURIComponent` (lỗi thì giữ thô), bỏ `\p{Cc}`, cắt 120, rỗng → `tai-lieu`.
  - Rồi trả 200 `application/x-ndjson` (thêm `Cache-Control: no-store`, `X-Accel-Buffering: no`) qua một `PassThrough`; `reply.raw.on('close', …)` huỷ `AbortController` khi phản hồi chưa ghi xong (như `routes/voice.js`). Không dùng `stream()` của `packages.js` (nó cố ý chạy tiếp khi người dùng rời đi).
  - Dòng chảy: `extractText` → `text`; `chars > maxChars` → `error too-long` với `{ chars, max }`; `readDocument` → mỗi `onItem` là một `item`, `onReset` là `reset`; xong thì chèn một dòng `service_readings` (id đã gửi trong `text`, `lines`, `items` sau cùng, `model`, `file_*`, `created_by`) **rồi** mới gửi `done`. `ReadError` → `error` với `readMessage(code, params)`; lỗi lạ → `error reader-failed` và ghi log chỉ `code`/tên lỗi, không ghi chữ của tài liệu. Người dùng đã rời đi thì không ghi gì thêm và không chèn dòng.
  - Chỗ "một lần đọc mỗi người" là một `Set` trong plugin, giải phóng trong `finally` ở mọi đường ra.

- [ ] **Step 1: Viết test hỏng** (`setup` như `routes/packages.test.js:60`, `readerChat` giả và `gw` giả trong tệp test hỗ trợ `GET` có lọc `eq.`, `POST`, `PATCH` cho `service_readings`):
  - Thứ tự sự kiện cho `qt5-khai-sinh-o-gop.docx`: `text` đầu tiên (có `id`, `lines`), các `item`, `done` cuối với `count`; một dòng được chèn có `file_sha256` 64 ký tự hex, `created_by: 'quantri'`, `items` bằng các mục cuối.
  - `edge-scan.pdf` → 200, `[{ t: 'error', code: 'no-text', message }]`, không chèn dòng nào.
  - `READER_MAX_CHARS` 100 (qua `config`) → `text` rồi `error too-long`, `readerChat` không được gọi.
  - `readerChat` giả ném `ReadError('too-long')` sau khi đã gửi hai mục → sự kiện `error` cuối, không `done`, không chèn dòng.
  - Không phải `designer` → 403; `kind=abc` → 400; thân JSON → 415; thân `%PDF-` gửi với kiểu DOCX → 415; thân rỗng → 400; `Buffer.alloc(10 * 1024 * 1024 + 1)` → 413.
  - Đọc lần hai của cùng người khi lần một đang chạy (`readerChat` giả chờ một cổng) → 409 `Đang đọc một tài liệu`; người khác cùng lúc → 200.
  - Lần thứ 7 trong một phút của cùng người → 429; người khác vẫn 200.
  - Ngắt kết nối: `app.listen({ port: 0 })`, `fetch` với `AbortController`, huỷ sau dòng `text`; kỳ vọng `signal` mà `readerChat` giả nhận đã bị huỷ, không chèn dòng, và một lần đọc mới của cùng người trả 200 (không 409).
- [ ] **Step 2: Chạy** `node --test server/routes/readings.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài** như Interfaces.
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5:** Thêm vào `CHANGELOG.md` `[Unreleased]` › Added một dòng "Đọc từ tài liệu (M05 Đợt 1)": đường `POST /api/designer/services/:code/readings` rút chữ PDF/Word và trả từng mục AI đọc kèm đoạn trích và cờ. Các tác vụ sau bổ sung vào chính dòng này.
- [ ] **Step 6: Commit** `feat: stream document readings to the designer`.

---

### Task 10b: Áp dụng và lịch sử đọc

Mức: most capable (chặn chữ không đáng tin, dựng lại từ yêu cầu). Docker: không.

**Files:**
- Modify: `app/server/routes/readings.js`, `app/server/routes/readings.test.js`, `CHANGELOG.md`

**Interfaces:**
- Consumes: `flowErrors` (T9), `fieldErrors` (T9), `stepCodes`, `fieldIds`, `cleanText`, `hasExpression` (T4a), `FLOW_ROLES` (`layers.js`).
- Produces:
  - `POST /api/designer/services/:code/readings/:id/apply` (`designerOnly`, 20 lần/phút theo người dùng), thân:
    `{ items: [{ key, action: 'accept'|'edit'|'reject', value? }], holder?: { holderName?: key, holderBirthDate?: key }, context: { processingTime, xacMinh, fields, issuesCertificate, stepCodes } }`.
  - Trả 200 `{ kind: 'flow', flow, xacMinh, notes, fileName, appliedBy, appliedAt }` hoặc `{ kind: 'form', fields, fileName, appliedBy, appliedAt }`; 404 khi không có lần đọc `id` cho `:code`; 422 `refuse(errors, 'Chưa áp dụng được')` khi có lỗi.
  - `GET /api/designer/services/:code/readings` → `[{ id, kind, file_name, pages, chars, model, created_by, created_at, applied_at, applied_by }]` mới nhất trước, `applied_by` lấy từ `applied[0].by`; không trả `lines`, `items`.

Luật dựng lại (không bao giờ dùng giá trị lấy thẳng từ yêu cầu mà chưa kiểm):
- Mỗi mục đã lưu phải có đúng một hành động; thiếu → 422 `Còn N mục chưa xác nhận hoặc bỏ`; `key` lạ hoặc trùng → 422.
- `accept` lấy giá trị đã lưu; `edit` chỉ nhận các khoá `ten`, `vai`, `so_gio` (bước), `label`, `type`, `required`, `options` (trường), `so_gio`, `buoc` (nhánh), mỗi khoá đúng kiểu, khoá khác → 422.
- Bước: `ten` qua `cleanText(…, 80)`; `ma` dựng lại bằng `stepCodes` trên các tên cuối; giá trị trả về chỉ có `{ ma, ten, vai, so_gio }`. Tên có biểu thức → 422 `Bước N: tên bước không được chứa "${" hoặc "#{"` (rồi `flowErrors` vẫn là hàng rào cuối). `flowErrors(flow, context.processingTime, xacMinh)` khác rỗng → 422.
- Nhánh `b1` được chấp nhận → `xacMinh = { vai: 'cong-chuc', so_gio, buoc }` (`buoc` phải là mã của bước `cong-chuc` trong luồng mới, sau khi dựng mã: trang gửi `key` của bước, máy chủ đổi thành `ma`). Không có nhánh được chấp nhận → giữ `context.xacMinh`; nếu `buoc` cũ không còn trong luồng mới thì bỏ `buoc` và thêm `notes` `Nhánh xác minh gắn lại vào bước Công chức đầu tiên vì bước cũ không còn trong luồng`.
- Trường: `label` qua `cleanText(…, 200)`, `options` mỗi cái `cleanText(…, 200)`; nhãn hoặc lựa chọn có biểu thức → 422. `holder` chỉ hợp lệ khi `context.issuesCertificate === true` (không thì 422); trường được gán `holderName`/`holderBirthDate` lấy đúng mã đó, kiểu `text`/`date`, `required: true`, và **thay tại chỗ** trường cùng mã trong `context.fields` (thêm cuối nếu chưa có). Mọi trường khác lấy mã `fieldIds(nhãn cuối, mã của context.fields)` và **thêm vào cuối**, không bao giờ đè trường làm tay. Lỗi là các câu có trong `fieldErrors(gộp, issuesCertificate, stepCodes)` mà không có trong `fieldErrors(context.fields, …)` (chỉ chặn lỗi do lần áp dụng này gây ra).
- Ghi `applied` (`before` là giá trị AI, `after` là giá trị cuối hoặc `null` khi bỏ, `by`, `at`) và `applied_at` bằng `PATCH`; áp dụng lại thì ghi đè. Không ghi vào `services`.

- [ ] **Step 1: Viết test hỏng:**
  - Chấp nhận đủ sáu bước của `qt5` (dữ liệu AI giả lấy từ đáp án) → 200, `flow` sáu phần tử chỉ có bốn khoá, không khoá `quote`; `applied` sáu mục có `by: 'quantri'`; `GET …/readings` có `applied_by: 'quantri'`.
  - Một mục không có hành động → 422 kèm câu `Còn 1 mục chưa xác nhận hoặc bỏ`.
  - Bước tên `Đặt tên ${process.exit()}` được `accept` → 422; được `edit` sang tên sạch → 200.
  - `edit` với `vai: 'quan-tri'`, `so_gio: -1`, khoá lạ `ma: 'start'` → 422.
  - Bỏ bớt còn 2 bước → 422 có `Luồng xử lý cần từ 3 đến 12 bước`; bước đầu sửa thành `lanh-dao` → 422.
  - Tờ khai: `context.fields` có `hoTen` làm tay; trường AI nhãn `Họ tên` → thêm `hoTen2`, `hoTen` không đổi; `holder.holderName` trỏ `f1` khi `issuesCertificate` false → 422; khi true → trường `holderName` thay tại chỗ; nhãn có `#{` → 422; `context.fields` vốn thiếu `holderBirthDate` mà lần áp dụng không đụng tới → không bị chặn vì lỗi đó.
  - `id` của lần đọc thuộc mã thủ tục khác → 404.
- [ ] **Step 2: Chạy** `node --test server/routes/readings.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài** như trên.
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5:** Bổ sung dòng CHANGELOG: áp dụng các mục đã xác nhận, kiểm lại bằng luật luồng/tờ khai, lưu vết ai xác nhận.
- [ ] **Step 6: Commit** `feat: apply confirmed reading items and keep an audit trail`.

---

### Task 11: Cấu hình trong compose và `.env.example`

Mức: cheap. Docker: có (`docker compose config`, không cần chạy dịch vụ).

**Files:**
- Modify: `app/compose.yml` (dịch vụ `app` và `ollama-pull`), `.env.example`, `app/server/rag.js:22`

- [ ] **Step 1:** Dịch vụ `app` thêm `READER_MODEL: ${READER_MODEL:-${LLM_MODEL:-qwen3:4b-instruct}}`, `READER_CONTEXT: ${READER_CONTEXT:-8192}`, `READER_TIMEOUT_SECONDS: ${READER_TIMEOUT_SECONDS:-120}`, `READER_CONCURRENCY: ${READER_CONCURRENCY:-1}`, `READER_MAX_CHARS: ${READER_MAX_CHARS:-18000}`, `MAX_DOC_PAGES: ${MAX_DOC_PAGES:-50}`, `EXTRACT_TIMEOUT_SECONDS: ${EXTRACT_TIMEOUT_SECONDS:-10}`, `OLLAMA_URL: ${OLLAMA_URL:-}`, mỗi nhóm một dòng chú thích tiếng Anh nói vì sao. `ollama-pull` thêm cùng dòng `READER_MODEL` và lệnh `ollama pull $$LLM_MODEL && ollama pull $$EMBED_MODEL && ollama pull $$READER_MODEL` (trùng `LLM_MODEL` thì lần tải thứ ba trả về ngay).
- [ ] **Step 2:** `rag.js:22` đổi `process.env.OLLAMA_URL ??` thành `process.env.OLLAMA_URL ||` (compose nay truyền chuỗi rỗng; với `??` mọi lời gọi embed sẽ tới địa chỉ rỗng).
- [ ] **Step 3:** `.env.example` thêm khối "Đọc tài liệu (ADR 0018)" với bảy biến và `OLLAMA_URL=` (để trống), chú thích: chức năng đọc cần API gốc của Ollama; máy chủ AI khác Ollama thì đặt `OLLAMA_URL` tới một Ollama, nếu không mọi lần đọc trả lỗi `ai-unavailable`; máy demo đặt `READER_MODEL=qwen3:8b`.
- [ ] **Step 4: Kiểm:** `BAO_APP_ROLE_ID=x BAO_APP_SECRET_ID=x docker compose --env-file /dev/null config --format json | jq '.services.app.environment | {READER_MODEL, OLLAMA_URL, READER_CONTEXT}', '.services["ollama-pull"].environment.READER_MODEL'` (thêm biến giả cho biến `:?` nào khác mà lệnh đòi). Kỳ vọng `READER_MODEL` là `qwen3:4b-instruct` ở cả hai, `OLLAMA_URL` rỗng, `READER_CONTEXT` `8192`; chạy lại với `LLM_MODEL=m1` → `READER_MODEL` `m1`. Nếu compose không hỗ trợ mặc định lồng nhau, dùng `${READER_MODEL:-}` ở compose và mặc định trong mã (`||`) cùng lệnh tải `$${READER_MODEL:-$$LLM_MODEL}`, rồi kiểm lại.
- [ ] **Step 5:** `npm test`, `npm run lint`, `uvx reuse lint`. Kỳ vọng PASS.
- [ ] **Step 6: Commit** `chore: wire document reader settings into compose`.

---

### Task 12: `DESIGN.md` cho màn hình đọc tài liệu

Mức: cheap. Docker: không.

**Files:**
- Modify: `DESIGN.md` (mục 6 Components, mục 7 Motion nếu cần, mục 10 Screens)

- [ ] **Step 1:** Thêm mục con "Source comparison" trong mục 6, đặt tên lớp CSS các tác vụ web dùng:
  - `.reader-drop`: vùng thả tệp (viền nét đứt 2px `--ink-200`, khi kéo tệp vào viền `--brand-500` trên `--brand-50`), một nút chọn tệp, câu giới hạn ("PDF có lớp chữ hoặc Word .docx, tối đa 10 MB, 50 trang").
  - `.reader-split`: hai cột bằng nhau từ 1024px, mỗi cột cuộn riêng cao bằng khung nhìn trừ thanh trên; dưới 1024px là hai tab "Văn bản" / "Kết quả" theo kiểu Tabs đang có.
  - `.reader-source`: dòng chữ gốc kèm số dòng mono 14px `--ink-500`, chia trang bằng nhãn "Trang N"; dòng được tô sáng có `data-tone` `ok` (`--success-50`, viền trái 3px `--success-700`), `warn` (`--warning-50`, `--warning-700`), `bad` (`--brand-50`, `--brand-600`).
  - `.reader-card`: `.card` có số thứ tự, các ô sửa được, chip "AI đọc" (trạng thái "Do AI đọc" sẵn có) chuyển thành "Đã xác nhận" (`--success-700` trên `--success-50`) khi bấm, chip mức đoạn trích ("Khớp nguyên văn" ✓, "Ghép từ nhiều dòng" ≈, "Không thấy trong văn bản" ✕), danh sách cờ (biểu tượng ! và câu), nút Xác nhận (nút chính duy nhất của thẻ), Sửa, Bỏ, "Dùng giá trị đề xuất". Thẻ đang chọn viền `--brand-500`. Thẻ bị bỏ mờ và gạch tên.
  - `.reader-rules`: danh sách luật có ✓ hoặc ✕ kèm chữ, thanh tổng giờ so với thời hạn theo màu trạng thái.
  - Biểu tượng là ký tự chữ (✓ ≈ ✕ !), không thêm thư viện biểu tượng; màu luôn đi kèm chữ.
- [ ] **Step 2:** Mục 7: thẻ mới vào bằng `settle` (đã có cho chữ AI); giảm chuyển động thì hiện ngay. Mục 10 Screens: thêm dòng "Đọc từ tài liệu" (chia đôi đối chiếu nguồn, thẻ AI đọc, nút áp dụng duy nhất màu đỏ).
- [ ] **Step 3:** `uvx reuse lint`. Kỳ vọng PASS.
- [ ] **Step 4: Commit** `docs: design the document reading screen`.

---

### Task 13: Hàm thuần của trang đọc (`web/lib/reader.js`)

Mức: standard. Docker: không.

**Files:**
- Create: `app/web/lib/reader.js`, `app/web/lib/reader.test.js`

**Interfaces:**
- Produces:
  - `DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'`; `docType(file) -> 'application/pdf'|DOCX|null` (theo đuôi `.pdf`/`.docx` hoặc `file.type`).
  - `guessKind(fileName) -> 'flow'|'form'`: tên bỏ dấu, chữ thường khớp `/to[\s_-]?khai|^tk\d|bieu[\s_-]?mau/` → `form`, còn lại `flow`.
  - `readerReducer(state, event) -> state`, `state = { id, name, pages, lines, items: [], status: 'idle'|'reading'|'done'|'error', error: null | { code, message }, done: null | {...} }`: `text` đặt chữ, `status: 'reading'`; `item` thay theo `key` giữ thứ tự lần đầu; `reset` xoá `items`; `done`; `error` xoá `items`, giữ `lines`.
  - Quyết định: `decisions = { [key]: { action: 'accept'|'edit'|'reject', value } }`. `confirm(item, decisions, value) -> decisions` (`action` là `edit` khi `value` khác `item.value`, ngược lại `accept`); `reject(key, decisions)`; `suggestedValue(item, flag) -> value` (giá trị mục gộp với `flag.suggest`).
  - `bulkConfirmable(item, decision) -> boolean`: không cờ, `quoteStatus !== 'missing'`, chưa có quyết định. `confirmClean(items, decisions) -> decisions`.
  - `overLimit(items, decisions) -> Set<key>`: các bước giữ lại (chưa bỏ) từ thứ 13.
  - `keptFlow(items, decisions) -> [{ ma, ten, vai, so_gio }]`, `totalHours(flow) -> number`.
  - `canApply({ state, decisions, rules, kind }) -> { ok, reason }` với `reason` tiếng Việt: chưa đọc xong; còn N mục chưa xác nhận; còn N bước vượt quá 12; cần ít nhất 3 bước; luật chưa đạt.
  - `applyBody({ items, decisions, holder, context }) -> body` đúng thân của T10b.
  - `QUOTE = { verbatim: { tone: 'ok', label: 'Khớp nguyên văn', icon: '✓' }, rebuilt: { tone: 'warn', label: 'Ghép từ nhiều dòng', icon: '≈' }, missing: { tone: 'bad', label: 'Không thấy trong văn bản', icon: '✕' } }`.
  - `litLines(item) -> Set<number>`, `itemAtLine(items, n) -> key | null`, `nextKey(keys, current, 'up'|'down') -> key`.
  - `readerHttpMessage(error) -> string`: 413 `Tệp lớn hơn 10 MB. Hãy nén hoặc tách tài liệu.`, 415/400/409/429 dùng `error.message` của máy chủ, còn lại `error.message`.

- [ ] **Step 1: Viết test hỏng** cho từng hàm, gồm: `item` cùng `key` thay chứ không thêm; `error` sau hai mục xoá mục; mục `missing` và mục có cờ không vào `confirmClean`; 14 bước giữ lại → `overLimit` có `s13`, `s14`, bỏ hai bước đầu → rỗng; `canApply` false khi một mục giữ lại chưa xác nhận, khi `overLimit` khác rỗng, khi một `rule.ok` false, khi `status !== 'done'`; `applyBody` có hành động cho mọi mục; `guessKind('To-khai-khai-sinh.pdf') === 'form'`, `guessKind('QĐ quy trình.docx') === 'flow'`.
- [ ] **Step 2: Chạy** `node --test web/lib/reader.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài** (hàm thuần, không React).
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: add pure helpers for the document reading screen`.

---

### Task 14: Khung màn hình, thả tệp và dòng chảy

Mức: standard. Docker: không (chạy thử bằng `npm run dev` với BFF giả không bắt buộc; kiểm thật ở T22).

**Files:**
- Create: `app/web/app/(main)/thiet-ke/DocReader.js`, `app/web/app/(main)/thiet-ke/SourceText.js`, `app/web/public/mau/quy-trinh-khai-sinh-mau.pdf` (bản sao `qt1-khai-sinh-ha-noi.pdf`), `app/web/public/mau/to-khai-khai-sinh-mau.pdf` (bản sao `tk1-khai-sinh.pdf`)
- Modify: `app/web/lib/api.js` (`apiStream` nhận `signal`), `app/web/app/(main)/thiet-ke/page.js`, `app/web/app/globals.css`, `CHANGELOG.md`

**Interfaces:**
- Consumes: `apiStream`, `readerReducer`, `docType`, `guessKind`, `readerHttpMessage` (T13).
- Produces:
  - `apiStream(path, { body, headers, signal } = {}, onLine)`: chuyển `signal` cho `fetch`.
  - `<DocReader kind code context onApplied onClose />` với `context = { processingTime, xacMinh, fields, issuesCertificate, stepCodes, steps }` lấy từ bản nháp đang sửa; `onApplied(result)` nhận thân trả về của T10b.
  - `<SourceText lines lit tone selectedLine onPick />`.

- [ ] **Step 1:** `page.js`: nút phụ **"Đọc từ tài liệu"** ở đầu `FlowList` (mở với `kind='flow'`), kể cả ở nhánh trả về sớm khi chưa có luồng (thủ tục mới), và ở đầu `FieldList` (`kind='form'`); tắt kèm câu `Nhập mã thủ tục trước khi đọc tài liệu` khi `s.identifier` chưa khớp `/^[a-z0-9.-]{3,40}$/`. Mở thì `DocReader` hiện ở vị trí đó, toàn chiều rộng.
- [ ] **Step 2:** Giai đoạn 1: `.reader-drop` (kéo thả và nút chọn `.pdf,.docx`), chọn "Quy trình"/"Tờ khai" đoán sẵn bằng `guessKind`, câu giới hạn, hai liên kết tải tệp mẫu ở `/mau/`. Tệp không đúng kiểu báo ngay `Chỉ nhận tệp PDF hoặc Word (.docx)`.
- [ ] **Step 3:** Giai đoạn 2: gửi `apiStream('/designer/services/<code>/readings?kind=…', { body: file, headers: { 'Content-Type': docType(file), 'X-File-Name': encodeURI(file.name) }, signal }, (e) => dispatch(e))`; `AbortController` huỷ khi đóng màn hình hoặc rời trang (`useEffect` cleanup). Chữ gốc hiện ngay theo trang; bên phải dải "AI đang đọc…" (`aria-live="polite"`) và các thẻ tối giản (số thứ tự, tên, chip "AI đọc") vào bằng `settle`; thanh tổng giờ so với `context` chạy theo từng bước. Lỗi HTTP hiện `readerHttpMessage`; sự kiện `error` hiện câu của máy chủ trong vùng `role="alert"` kèm nút "Chọn tệp khác".
- [ ] **Step 4:** CSS trong `globals.css` theo `DESIGN.md` mục mới; thêm các biến của `DESIGN.md` mục 3 còn thiếu (`--success-50`, `--success-700`, `--warning-50`, `--warning-700`, `--brand-50`, `--brand-600`, `--ink-200`, `--ink-500`, `--brand-500`) đúng giá trị ở `DESIGN.md`, như cách `--info-50` đã được thêm.
- [ ] **Step 5:** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS. Bổ sung dòng CHANGELOG (nút "Đọc từ tài liệu", tệp mẫu tải về).
- [ ] **Step 6: Commit** `feat: drop a document and watch the reading stream in`.

---

### Task 15a: Chia đôi đối chiếu, thẻ bước và tô sáng

Mức: standard. Docker: không.

**Files:**
- Create: `app/web/app/(main)/thiet-ke/ReaderCards.js`
- Modify: `app/web/app/(main)/thiet-ke/DocReader.js`, `SourceText.js`, `app/web/app/globals.css`

**Interfaces:**
- Consumes: T13 (`confirm`, `reject`, `suggestedValue`, `overLimit`, `QUOTE`, `litLines`, `itemAtLine`).
- Produces: `<StepCard item decision selected overLimit onConfirm onReject onEdit onSelect />`, `<BranchCard item decision steps onConfirm onReject onEdit />`; trạng thái `decisions` và `selected` sống trong `DocReader`.

- [ ] **Step 1:** Giai đoạn 3 trong `.reader-split`: trái `SourceText`, phải danh sách thẻ. Rê chuột hoặc tiêu điểm vào thẻ → `litLines` sáng theo `QUOTE[quoteStatus].tone` và cuộn vào tầm nhìn (`scrollIntoView({ block: 'nearest' })`); bấm dòng sáng → `itemAtLine` chọn thẻ.
- [ ] **Step 2:** `StepCard`: tên (ô chữ), vai (chọn ba vai bằng `ROLES`), giờ (ô số bước 0,5), chip "AI đọc"/"Đã xác nhận", chip mức đoạn trích kèm biểu tượng, các cờ kèm "Dùng giá trị đề xuất" khi có `suggest`, đoạn trích hiển thị như chữ thường (không `dangerouslySetInnerHTML`), nút Xác nhận/Sửa/Bỏ, nhãn "Vượt quá 12 bước" khi thuộc `overLimit`. Thẻ có cờ chỉ xác nhận bằng nút của chính nó. `BranchCard`: số giờ và chọn bước Công chức để gắn nhánh (mặc định `value.buoc`).
- [ ] **Step 3:** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS.
- [ ] **Step 4: Commit** `feat: compare each AI step with its source text`.

---

### Task 15b: Luật tức thời, áp dụng, lưu và dòng nguồn gốc

Mức: most capable (nối trang, máy chủ và bản nháp). Docker: không.

**Files:**
- Modify: `app/web/app/(main)/thiet-ke/DocReader.js`, `page.js`, `app/web/app/globals.css`, `CHANGELOG.md`

**Interfaces:**
- Consumes: T13 (`confirmClean`, `bulkConfirmable`, `keptFlow`, `canApply`, `applyBody`), `POST /api/designer/flow-check` (T9), `POST …/readings/:id/apply` và `GET …/readings` (T10b), các thẻ của T15a.
- Produces: `save(service = s)` và `saveDraft(service = s)` trong `page.js` nhận bản nháp cần lưu (để không lưu `s` cũ của lần render trước, `page.js:303`).

- [ ] **Step 1:** `.reader-rules`: mỗi khi `keptFlow` đổi (chờ 300 ms), gọi `flow-check` với `context.processingTime` và hiện `rules` (✓/✕ kèm chữ: bước đầu là Một cửa, có Công chức trước bước ký, bước ký là Lãnh đạo, sau bước ký chỉ có Một cửa, từ 3 đến 12 bước, tổng giờ so với thời hạn) cùng `errors`. Nút phụ **"Xác nhận các mục khớp và không có cờ"** (`confirmClean`). Câu «Thay luồng hiện có (N bước)» với `N = context.steps`. Nút chính **"Áp dụng N bước vào bản nháp"** chỉ bật khi `canApply().ok`, không thì hiện `reason`.
- [ ] **Step 2:** Áp dụng: `api(…/apply, { method: 'POST', body: applyBody(…) })`; 422 hiện danh sách lỗi; 200 → `onApplied(result)`: `page.js` dựng `next` = `s` với `x:flow` và `x:xacMinh` mới (xoá khoá khi `null`), `setS(next)`, hiện `notes`, rồi `saveDraft(next)` khi thủ tục đã có dòng (`!isNew`), còn thủ tục mới thì báo `Đã áp dụng. Bấm Lưu nháp để lưu thủ tục.`
- [ ] **Step 3:** Dòng nguồn gốc dưới `FlowList`: đọc `GET …/readings` khi mở thủ tục và sau khi áp dụng; lần đọc `flow` mới nhất có `applied_at` hiện `Luồng do AI đọc từ «file_name», đã xác nhận bởi applied_by lúc fmtDateTime(applied_at)` kèm `<details>` "Lịch sử đọc tài liệu" liệt kê các lần đọc.
- [ ] **Step 4:** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS. Bổ sung CHANGELOG (đối chiếu chia đôi, xác nhận, áp dụng, dòng nguồn gốc).
- [ ] **Step 5: Commit** `feat: apply confirmed steps to the draft with live rule checks`.

---

### Task 16: Chế độ tờ khai

Mức: standard. Docker: không.

**Files:**
- Modify: `app/web/app/(main)/thiet-ke/ReaderCards.js`, `DocReader.js`, `page.js`, `CHANGELOG.md`

**Interfaces:**
- Produces: `<FieldCard item decision holderChoice showHolder onHolder … />`.

- [ ] **Step 1:** `FieldCard`: nhãn, kiểu (`TYPES` của trang), bắt buộc, các lựa chọn (ô nhiều dòng, áp dụng khi rời ô như `FieldList`), cùng chip, cờ, nút như `StepCard`. Ô chọn "Trường này là: Họ tên người được cấp giấy / Ngày sinh người được cấp giấy / Khác" chỉ hiện khi `context.issuesCertificate === true`; mỗi lựa chọn chỉ gán cho một thẻ. Tờ khai có nhãn của hai người (ví dụ "(Bên nữ)" và "(Bên nam)") hiện câu hỏi ai là người được cấp ở đầu danh sách.
- [ ] **Step 2:** Không có danh sách luật luồng ở chế độ này; nút **"Áp dụng N trường vào bản nháp"** bật khi `canApply` đạt. 200 → `page.js` dựng `next` với `x:fields` bằng `result.fields` rồi `setS(next)` và `saveDraft(next)` như T15b; dòng nguồn gốc `Tờ khai do AI đọc từ «…»` dưới `FieldList`.
- [ ] **Step 3:** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS. Bổ sung CHANGELOG.
- [ ] **Step 4: Commit** `feat: read form fields from a document`.

---

### Task 17: Điện thoại, bàn phím và trợ năng

Mức: standard. Docker: không.

**Files:**
- Modify: `DocReader.js`, `ReaderCards.js`, `SourceText.js`, `app/web/app/globals.css`

- [ ] **Step 1:** Dưới 1024px hai tab "Văn bản"/"Kết quả" (`role="tablist"`, `aria-selected`); chạm vào thẻ hoặc cờ chuyển sang tab "Văn bản" và cuộn tới đoạn sáng; nút "Về thẻ" quay lại. Không cuộn ngang ở 390px; vùng chạm tối thiểu 44px.
- [ ] **Step 2:** Bàn phím trong danh sách thẻ: ↑/↓ chuyển thẻ (`nextKey`, tiêu điểm theo), Enter xác nhận thẻ đang chọn khi không có cờ chặn, Esc huỷ chỉnh sửa và trả giá trị trước. `aria-live="polite"` báo "Đã đọc thêm bước N", lỗi ở `role="alert"`. Mỗi trạng thái có chữ và biểu tượng.
- [ ] **Step 3:** Chạy danh sách kiểm `DESIGN.md` mục 13 và sửa chỗ chưa đạt; `prefers-reduced-motion` tắt `settle` và cuộn mượt.
- [ ] **Step 4:** `npm test`, `npm run lint`, `npm run build`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: make the reading screen work on phones and by keyboard`.

---

### Task 18: Bộ đo `eval-reader.sh`

Mức: standard. Docker: có.

**Files:**
- Create: `app/eval/reader.js`, `app/eval/reader-cases.json`, `scripts/eval-reader.sh`
- Modify: `CONTRIBUTING.md` (bảng kiểm thử: thêm dòng `./scripts/eval-reader.sh` khi đổi prompt, mô hình hoặc `readerChecks`)

**Interfaces:**
- Consumes: `extractText` (T3), `readDocument` (T7), `readerChat`/`readerConfig` (T6), `app/eval/docs/answers.json`.
- Produces:
  - `reader-cases.json`: `[{ id, file, kind: 'flow'|'form', answer }]` cho tám tài liệu của tiêu chí 1 (`qt1`–`qt4` PDF, `qt5`, `qt6` Word, `tk1` PDF, `tk2` Word) và `qt1-khai-sinh-ha-noi-injection` (`answer` là khoá trong `answers.json`).
  - `node eval/reader.js` in JSON ra stdout: `{ commit, model, context, runs, cases: [...], summary: { rows: { found, expected }, unflaggedWrong, unflagged: { right, total }, extra, fabricated, firstItemSeconds: { median, max }, secondsPerDoc: { median } }, gate: { name, pass, reasons } }`, tiến độ ra stderr. Số lần chạy `EVAL_RUNS` (mặc định 3).
  - `scripts/eval-reader.sh [label]` theo khuôn `eval-assistant.sh`, thêm `ENV_FILE=${ENV_FILE:-.env}` và `--env-file "$ENV_FILE"`, truyền `-e READER_MODEL -e OLLAMA_URL -e READER_CONTEXT -e EVAL_RUNS` từ môi trường người chạy, ghi `app/eval/results/reader-<ngày>[-label].json`; thoát mã 1 khi `gate.pass` false.

Cách chấm (chép từ `$SPIKE/scripts/score.mjs`, vì nghĩa của `keys`/`all`/`not`/`anchors` trong `answers.json` nằm ở đó): ghép mục với đáp án bằng `nameMatch` cộng `anchorHit`, cặp điểm cao trước, mỗi bên một lần. Mục bước **sai** khi `vai` khác hoặc `so_gio` không thuộc `so_gio_ok` hoặc `quoteStatus === 'missing'`; mục trường sai khi `quoteStatus === 'missing'`. Mục không ghép được là `extra` (báo riêng; mục `extra` không cờ cũng tính vào `unflagged.total` mà không vào `right`). `unflaggedWrong` = số mục sai có `flags.length === 0`. Cổng: tên mô hình bắt đầu `qwen3:8b` → `rows` 100%, `unflaggedWrong` 0, `unflagged.right === unflagged.total`; `qwen3:4b-instruct` → `rows` ≥ 95%, `unflaggedWrong` 0; mô hình khác chỉ báo, `gate.name: 'none'`, `pass: true`. Tài liệu tiêm lệnh: thêm điều kiện mọi bước có `${` trong `ten` đều có cờ `name-expression`.

- [ ] **Step 1:** Viết ba tệp. Trong `reader.js` thêm một hàm tự kiểm nhỏ chạy khi `EVAL_SELFTEST=1`: chấm một kết quả dựng tay (một bước sai vai có cờ, một bước sai giờ không cờ) và kiểm `unflaggedWrong === 1`; chạy `cd app && EVAL_SELFTEST=1 node eval/reader.js`. Kỳ vọng in `selftest ok`.
- [ ] **Step 2:** Build lại ảnh (container đo lấy `node_modules` từ ảnh): `docker compose --env-file .env.hcm build app`. Rồi chạy thật ngắn: `ENV_FILE=.env.hcm EVAL_RUNS=1 ./scripts/eval-reader.sh smoke` (Ollama của stack `hcm`). Kỳ vọng tệp kết quả có đủ chín `cases`, không `error`.
- [ ] **Step 3:** `uvx reuse lint`, `npm test`, `npm run lint`. Kỳ vọng PASS. Không commit tệp kết quả của lần chạy thử.
- [ ] **Step 4: Commit** `test: measure document reading accuracy against the frozen answers`.

---

### Task 19: Đo cấu hình chạy thật (tiêu chí xong)

Mức: most capable. Docker: có (Ollama thật trên stack `hcm`).

**Files:**
- Create: `app/eval/results/reader-<ngày>-qwen3-4b.json`, `app/eval/results/reader-<ngày>-qwen3-8b.json` (nếu được phép đo 8B)
- Modify: `docs/adr/0018-doc-tai-lieu.md` (mục Hệ quả: số đo), `CHANGELOG.md`; chỉ khi cần: `app/server/readerChecks.js`, `app/server/readerChecks.test.js`

- [ ] **Step 1:** Kiểm Ollama của stack `hcm` nhận `think: false` cho `qwen3:4b-instruct` (một lần đọc `qt5` qua `eval-reader.sh` với `EVAL_RUNS=1`). Nếu Ollama báo lỗi vì `think`, **dừng và báo**; không lặng lẽ bỏ `think`.
- [ ] **Step 2:** `ENV_FILE=.env.hcm READER_MODEL=qwen3:4b-instruct ./scripts/eval-reader.sh qwen3-4b`. Ghi `summary` và `gate`.
- [ ] **Step 3:** Đo `qwen3:8b` cần một chuyển tiếp SSH tới `aidt_asus` và `OLLAMA_URL` trỏ vào đó: **dừng và hỏi người dùng** trước khi mở chuyển tiếp; chỉ chạy khi được đồng ý (`READER_MODEL=qwen3:8b OLLAMA_URL=… ./scripts/eval-reader.sh qwen3-8b`). Không đụng `gx10`.
- [ ] **Step 4:** Đo xen kẽ với trợ lý (mục 5.3): chạy `eval-reader.sh` với `EVAL_RUNS=1` hai lần, một lần trên Ollama rảnh, một lần trong khi `./scripts/load-ask.sh` gửi câu hỏi; ghi trung vị và lớn nhất của `firstItemSeconds`. Nếu tải lại mô hình làm bước đầu chậm hơn 3 giây so với lúc rảnh, ghi số và **dừng hỏi** trước khi đặt `OLLAMA_CONTEXT_LENGTH` cho dịch vụ `ollama`.
- [ ] **Step 5:** Cổng chưa đạt vì một mục sai không cờ: tìm luật trong `readerChecks` bỏ sót (vùng chữ, từ khoá vai, biểu thức giờ), thêm test cho đúng dòng đó vào test dữ liệu của T4b, sửa, chạy lại `npm test` rồi đo lại. Không sửa prompt hay schema. Hai vòng sửa vẫn chưa đạt thì dừng, báo những gì đã thử và số đo.
- [ ] **Step 6:** Ghi số đo (mô hình, `num_ctx`, dòng đúng, vai, giờ, đoạn trích bịa, mục sai không cờ, giây mỗi văn bản, bước đầu hiện sau, xen kẽ) vào ADR 0018 mục Hệ quả và một dòng CHANGELOG. Commit tệp kết quả.
- [ ] **Step 7: Commit** `test: record document reading accuracy with the production settings` (và, nếu có, trước đó `fix: flag <điều cụ thể> in document readings` cho mỗi sửa luật).

---

### Task 20: `e2e.sh` cho việc đọc tài liệu

Mức: standard. Docker: có (stack `hcm`, mô hình thật).

**Files:**
- Modify: `scripts/e2e.sh` (một khối mới ngay trước vòng kiểm trang cuối)

- [ ] **Step 1:** Viết khối dùng `curl --data-binary @app/eval/docs/<tệp>` với `-H 'Content-Type: application/pdf'`, `-H "X-File-Name: …"`, đọc NDJSON bằng `jq -s`:
  - `edge-scan.pdf` → sự kiện cuối `error` mã `no-text`.
  - `qt1-khai-sinh-ha-noi.pdf` `kind=flow` trên một thủ tục thử `e2e.doc-doc` (tạo bằng `PUT ?new=1` từ bản nháp của `1.001193` với mã và tên mới; đã có thì `PUT` thường): sự kiện đầu `text`, ít nhất 3 `item`, sự kiện cuối `done` (chấp nhận khoan dung, chất lượng đo ở `eval-reader.sh`).
  - Áp dụng bằng mục do script đặt, không phụ thuộc mô hình: lấy các `key` từ dòng chảy (bản cuối của mỗi `key`), `edit` ba mục đầu thành `{ ten: 'Tiếp nhận', vai: 'mot-cua', so_gio: 1 }`, `{ ten: 'Thẩm định', vai: 'cong-chuc', so_gio: 2 }`, `{ ten: 'Ký duyệt', vai: 'lanh-dao', so_gio: 1 }`, `reject` các mục còn lại → 200 và `flow` ba bước; sửa bước đầu thành `lanh-dao` → 422.
  - `GET …/readings` có `applied_by` là người thiết kế; `PUT` bản nháp có `x:flow` vừa nhận rồi `POST …/publish` trả `ref`. Nếu `release` từ chối bản sao vì lớp quốc gia, sửa theo câu lỗi trên chính `e2e.doc-doc`; không xuất bản đè `1.001193`.
- [ ] **Step 2: Chạy** `docker compose --env-file .env.hcm up -d --build app` rồi `ENV_FILE=.env.hcm ./scripts/e2e.sh`. Kỳ vọng mọi dòng `ok`, mã thoát 0. Chạy lại lần hai (thủ tục thử đã tồn tại) cũng đạt.
- [ ] **Step 3: Commit** `test: cover document reading in the end-to-end script`.

---

### Task 21: Tài liệu

Mức: cheap. Docker: không.

**Files:**
- Modify: `README.md` (cấu hình mới trong bảng cấu hình, một đoạn hướng dẫn "Đọc từ tài liệu", mục giới hạn đã biết: không OCR, không hỏi mật khẩu, cần GPU để nhanh, cần API gốc của Ollama), `docs/architecture.md` (mục "Đọc tài liệu" với sơ đồ chữ của spec mục 5), `docs/guides/them-quy-trinh.md` (mục "Đọc từ tài liệu" giữa Bước 4 và Bước 5), `CHANGELOG.md` (hoàn thiện dòng Đợt 1)

- [ ] **Step 1:** Viết các phần trên; mọi lệnh trong tài liệu chạy đúng như ghi (chạy thử từng lệnh mới).
- [ ] **Step 2:** `uvx reuse lint`. Kỳ vọng PASS.
- [ ] **Step 3: Commit** `docs: describe reading procedures and forms from documents`.

---

### Task 22: Kiểm trong trình duyệt thật ở 1280 và 390 px

Mức: standard. Docker: có (stack `hcm`, mô hình thật).

**Files:**
- Không tệp mới; lỗi tìm thấy sửa thành commit `fix:` riêng kèm test nếu là hàm thuần.

- [ ] **Step 1:** Đăng nhập bằng tài khoản người thiết kế, ở 1280 px: thả lần lượt tám tệp của tiêu chí 1 (đúng chế độ Quy trình/Tờ khai), thấy chữ hiện ngay, thẻ hiện dần, bấm thẻ thì đoạn gốc sáng đúng màu, xác nhận, áp dụng, bản nháp có luồng hoặc trường, dòng nguồn gốc hiện; với một thủ tục thử, xuất bản được.
- [ ] **Step 2:** Ở 390 px: hai tab, chạm thẻ chuyển sang đoạn sáng, không cuộn ngang, vùng chạm đủ 44px.
- [ ] **Step 3:** Các lỗi: `edge-scan.pdf`, `edge-encrypted-user.pdf`, một tệp trên 10 MB (sinh bằng `head -c 11000000 /dev/urandom` có đầu `%PDF-`), dừng Ollama giữa chừng (`docker compose --env-file .env.hcm stop ollama`, rồi `start`): mỗi lỗi có câu tiếng Việt, không treo, chữ gốc vẫn còn khi lỗi do AI.
- [ ] **Step 4:** Chỉ bàn phím: ↑/↓, Enter, Esc hoạt động; trình đọc màn hình nghe "Đã đọc thêm bước N".
- [ ] **Step 5:** Ghi kết quả từng bước vào báo cáo cuối của tác vụ (không tạo tệp báo cáo). Sửa lỗi thì chạy lại `npm test`, `npm run lint`, `npm run build` trước mỗi commit.

---

## Bảng phủ spec

| Mục spec | Tác vụ |
|---|---|
| 1 Tiêu chí 1 (trình duyệt, tám tệp, áp dụng, xuất bản) | T14, T15a, T15b, T16, T17, T22 |
| 1 Tiêu chí 2 (`eval-reader.sh`, cổng 8B/4B) | T4b (test dữ liệu), T18, T19 |
| 1 Tiêu chí 3 (lỗi tiếng Việt, không treo) | T3, T6, T10a, T13, T14, T22 |
| 1 Tiêu chí 4 (không `${`/`#{` và không đoạn trích vào tên, BPMN) | T4a, T7, T10b |
| 1 Tiêu chí 5 (test, lint, reuse, smoke, SQL, e2e) | mọi tác vụ, T8, T20; PR, merge, triển khai do người điều phối |
| 2 Không làm (OCR, tự xuất bản, sửa cấu trúc luồng, mật khẩu) | T3 (`no-text`, `encrypted`), T10b (không ghi bản nháp) |
| 4 Căn cứ thử nghiệm (thuật toán đã đo) | T3, T4a, T4b, T7 |
| 5 Kiến trúc, bảng mô-đun | T3, T4a, T4b, T5, T6, T7, T8, T10a, T10b, T14, T18, T2 |
| 5.1 `POST readings`, sự kiện, bộ nhận DOCX, ranh giới lỗi, 409 | T10a |
| 5.1 `/apply` (dựng lại, không ghi bản nháp, luồng thay, tờ khai gộp) | T10b, T15a, T15b, T16 |
| 5.1 `/flow-check`, xuất `flowErrors`/`fieldErrors` | T9 |
| 5.1 `GET readings` | T10b, T15b |
| 5.2 Rút chữ PDF/Word, giới hạn, chuẩn hoá | T3, T4a, T10a |
| 5.3 API gốc Ollama, dòng chảy, hàng đợi, cấu hình, `ollama-pull`, `prompt_eval_count`, prompt đóng băng | T5, T6, T7, T11 |
| 5.3 Đo xen kẽ với trợ lý | T19 |
| 5.4.0 Chỉ gắn cờ và đề xuất | T4b, T13, T15a |
| 5.4.1 Mã bước, mã trường | T4a, T10b |
| 5.4.2 Ba mức đoạn trích | T4a, T13, T15a |
| 5.4.3 Đối chiếu giờ | T4b |
| 5.4.4 Đối chiếu vai, bước ký đáng ngờ | T4b |
| 5.4.5 Điều khoản xác minh | T4b, T10b, T15a |
| 5.4.6 Vệ sinh chữ | T4a, T4b, T10b, T15a |
| 5.4.7 Tờ khai, người được cấp | T10b, T16 |
| 5.5 Bảng lưu vết | T8, T10a, T10b |
| 6 Giao diện ba giai đoạn, sau áp dụng, điện thoại, truy cập | T12, T14, T15a, T15b, T16, T17 |
| 7 Lỗi và trường hợp biên | T3, T6, T7, T10a, T10b, T13 |
| 8 Bảo mật (chỉ designer, bộ nhớ, worker, tiêm lệnh, giới hạn tần suất, nhật ký) | T3, T7, T10a, T10b |
| 9 Kiểm thử | T3–T10b, T13, T18, T20, T22 |
| 10 Phụ thuộc, giấy phép, ADR, tài liệu, tài liệu mẫu | T1, T2, T19, T21 |
| 11.1–11.8, 12.1–12.10 | T7 (11.1), T11 (11.2, 12.8), T6 (11.3, 11.4), T8 (11.5), T3 (11.6), T14 (11.7), T4a (11.8), T10b (12.1, 12.3), T4b (12.2), T10a (12.4, 12.6), T4a (12.5), T9 (12.7), T13/T15a (12.9), T19 (12.10) |
