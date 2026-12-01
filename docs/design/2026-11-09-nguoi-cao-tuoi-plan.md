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
# Chế độ người cao tuổi (M08 lát 6) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (người dùng chọn làm inline) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ba luồng của người dân (Hỏi đáp, Tạo hồ sơ, Hồ sơ của tôi) có bản từng bước, chữ lớn, mỗi màn hình một việc, bật theo từng máy bằng nút "Chữ lớn, dễ dùng" hoặc `?cao-tuoi=1`; nhãn ô và ý kiến cán bộ đọc to được.

**Architecture:** Cờ `localStorage['vnegov.elderly']` do `lib/elderly.js` đọc ghi; `Shell` giữ trạng thái và phát qua một React context chỉ trên ba trang người dân. Mỗi trang giữ nguyên logic và gọi API như cũ, chỉ vẽ giao diện khác khi chế độ bật: một khung `Step` dùng chung và ba luồng (`AskFlow`, `FilingFlow`, `MineFlow`). Logic chọn bước nằm trong các hàm thuần (`filingSteps`, `orderRequests`) có test; nút Back của trình duyệt đi qua một mô-đun `stepHistory`. Server gắn `speech` (token ký sẵn, cùng cơ chế câu trả lời Hỏi đáp) vào nhãn ô và ý kiến cán bộ; không có route nhận chữ.

**Tech Stack:** Next.js (export tĩnh), React, `node --test`, Fastify (`speechFor`), Playwright để kiểm tay.

**Spec:** [2026-11-09-nguoi-cao-tuoi-goi-can-bo-design.md](2026-11-09-nguoi-cao-tuoi-goi-can-bo-design.md), mục 5, 6 và các phần liên quan của mục 8, 9. Lát `feat/goi-can-bo` (PR #41) đã vào `main`: thanh `SupportBar`, `lib/support.js` (`setSupportContext`) có sẵn.

## Global Constraints

- Header Apache đầy đủ ở **mọi tệp mới**, kể cả dòng `====` đóng, code theo ngay sau header (CLAUDE.md mục 2); kiểm bằng mắt dòng đóng của từng tệp mới. Không ghi chuỗi SPDX ở chỗ nào ngoài header.
- Commit: tác giả `toilact <dochithanh268@gmail.com>`, dạng `<type>: <description>`, **không** `Co-Authored-By`, không dấu vết công cụ AI. Nhánh `feat/nguoi-cao-tuoi` từ `main`; người dùng tự merge PR.
- Hợp đồng đã chốt: khóa `localStorage['vnegov.elderly'] = '1'` khi bật, xóa khi tắt; `loadCharacterPrefs()` (`app/web/lib/character.js`) đọc khóa này và ẩn nhân vật.
- `DESIGN.md` sửa **trước** code; chỉ dùng biến và cặp tương phản đã duyệt (mục 9); chữ thân 20px, nút 56px, vùng chạm ≥ 44px, không cuộn ngang ở 390px; trạng thái luôn có chữ và biểu tượng; tôn trọng `prefers-reduced-motion`. `globals.css` vẫn dùng bộ biến cũ (`--brand`, `--surface`, `--ink-*`…); lớp `.card` chung không tồn tại, định dạng thẻ theo mẫu `.guest-box`.
- Chỉ ba trang `/`, `/thu-tuc`, `/ho-so` đổi giao diện; `/can-bo`, `/thiet-ke`, `/kho`, `/do-thi` luôn thường.
- Không đổi logic gọi API: `/public/ask`, `POST /requests`, `POST /requests/draft`, `POST /tasks/:id` giữ nguyên. Không đưa nút "Dùng thử với tư cách khách" vào luồng này.
- Không thêm thư viện, ảnh hay mô hình, nên `COPYRIGHT.md` không đổi. `web/` và `server/` không import lẫn nhau (ESLint).
- Trước mỗi commit: `cd app && npm test` (4 lỗi `packageStore` sẵn có ở macOS không tính), `cd app && npm run lint`, `uvx --from 'reuse[charset-normalizer]' reuse lint` (3 tài liệu cũ báo nhầm). Test SQL không đổi lát này.
- Kiểm tay bằng Playwright ở 390px và 1280px, ảnh lưu `.superpowers/` (đã gitignore). Dựng stack sạch bằng `COMPOSE_PROJECT_NAME=vnegovtest COMPOSE_FILE=docker-compose.yml:app/compose.yml:compose.no-voice.yml:compose.no-llm.yml docker compose up -d --build`, xong thì `down -v`. Đăng nhập tài khoản demo trong trình duyệt chỉ khi người dùng cho phép, và không in mật khẩu ra màn hình.

## Rulings đã định (người viết kế hoạch; người làm ghi vào sổ khi áp dụng)

- **Không có script chống nháy trong `<head>`** (thiết kế mục 5.1 đề xuất). Web xuất tĩnh nhưng `Shell` đã trả `null` cho tới khi Keycloak khởi tạo xong, nên HTML dựng sẵn không có phần thân; cờ được đọc trong cùng `useEffect` ngay trước `startAuth`. Kết quả cho người dùng giống nhau (không nháy), ít mã hơn. Nếu kiểm tay thấy nháy thì thêm script.
- **`speech` luôn được gắn** vào nhãn ô và ý kiến cán bộ (thiết kế mục 6 nói chỉ khi dịch vụ giọng nói sẵn sàng): ký token chỉ là HMAC, rẻ; trang đã gọi `/public/voice` và ẩn nút "Đọc to" khi `speak` sai, nên người dùng không thấy khác biệt, còn các route `/api/services`, `/api/requests` khỏi phải đợi kiểm tra sức khỏe của `asr` và `tts`.
- **Nút Back:** "Quay lại" trên màn hình gọi `history.back()`; một bộ lắng nghe `popstate` làm việc lùi bước. Bước nhảy xa ("Sửa" từ màn xem lại, "Hỏi tiếp") đặt lại trạng thái mà không rút lịch sử, nên nút Back của trình duyệt có thể cần bấm thêm vài lần; giới hạn đã biết, ghi vào README.

## Review Focus

Các đầu vào mà thiết kế ngầm đòi nhưng không task nào tự nhiên thử; mỗi dòng có test ở task sở hữu mã:

1. `localStorage` bị chặn: `?cao-tuoi=1` vẫn bật chế độ cho lần xem này, không ném lỗi (Task 1).
2. `?cao-tuoi=yes`, `?cao-tuoi=` hoặc giá trị lạ bị bỏ qua; tham số được gỡ khỏi địa chỉ mà giữ nguyên tham số khác và phần `#hash` (Task 1).
3. Máy đã bật cờ mà người dùng mở `/can-bo`: giao diện thường, nút "Chữ lớn" không hiện (Task 2).
4. Ô bắt buộc trống không cho "Tiếp"; ô tệp bắt buộc chưa tải lên cũng không; ô kiểu số gửi số như `Fields` (Task 7).
5. Mọi kiểu trả lời của Hỏi đáp (`choose-ward`, `ask-district`, `answer`, `referred`, lỗi mạng) có đường về màn Hỏi và có nút Gọi cán bộ, không nhốt người dùng (Task 6).
6. Nút Back ở màn đầu không lặp hay kẹt; nhấn Back sau khi "Sửa" không văng khỏi trang sớm một cách khó hiểu (Task 3).
7. Mất `speak` (chưa có dịch vụ giọng nói) hoặc token hết hạn (404): nút "Đọc to" ẩn hoặc báo nhẹ, không làm hỏng màn hình (Task 5, 7).
8. Hồ sơ không có ý kiến cán bộ, hoặc `comment` rỗng: không vẽ khối ý kiến và không nút đọc (Task 8).

---

### Task 1: Cờ người cao tuổi `lib/elderly.js`, mặc định tự đọc, DESIGN.md

**Files:**
- Modify: `DESIGN.md` — **trước tiên**, thêm mục con "Older-user mode" (chữ thân 20px, tiêu đề bước 30px, nút 56px, vùng chạm ≥ 44px, khoảng cách giữa nút 16px, khung bước, thanh Gọi cán bộ 56px nổi bật, thẻ hồ sơ lớn, nút đọc to; không biến và cặp tương phản mới).
- Create: `app/web/lib/elderly.js`, `app/web/lib/elderly.test.js`
- Modify: `app/web/lib/autoRead.js` — `readMode(fallback = 'voice')`; `app/web/lib/autoRead.test.js`.

**Interfaces:**
- Produces trong `lib/elderly.js`:
  - `ELDERLY_KEY = 'vnegov.elderly'`; `ELDERLY_PATHS = ['/', '/thu-tuc', '/ho-so']`; `isElderlyPath(path: string): boolean`.
  - `isElderly(storage = globalThis.localStorage): boolean` — đúng khi khóa là `'1'`; storage chặn thì `false`.
  - `setElderly(on: boolean, storage = globalThis.localStorage): void` — ghi `'1'` hoặc xóa khóa, bọc try/catch.
  - `readElderlyParam(search: string): true | false | null` — `?cao-tuoi=1` → `true`, `=0` → `false`, vắng hoặc giá trị khác → `null`.
  - `withoutElderlyParam(href: string): string` — gỡ đúng tham số `cao-tuoi`, giữ tham số khác và `#hash`; không còn `?` thừa.
- Produces: `readMode(fallback)` trả `fallback` khi chưa có giá trị lưu; chữ ký cũ `readMode()` vẫn trả `'voice'`.

- [ ] **Step 1: Sửa `DESIGN.md`** như trên.
- [ ] **Step 2: Viết test** `elderly.test.js` (mẫu `lib/guest.test.js`, storage giả): `setElderly(true)` ghi `'1'`, `setElderly(false)` xóa; `isElderly` đúng/sai theo khóa; storage chặn: `isElderly` `false`, `setElderly` không ném; `readElderlyParam('?cao-tuoi=1')` `true`, `'?x=1&cao-tuoi=0'` `false`, `'?cao-tuoi=yes'`, `'?cao-tuoi='`, `''` đều `null`; `withoutElderlyParam('/?a=1&cao-tuoi=1#top')` = `'/?a=1#top'`, `'/?cao-tuoi=1'` = `'/'`; `isElderlyPath` đúng cho ba trang, sai cho `/can-bo`, `/thiet-ke`, `/kho`, `/do-thi`, `/v`. Thêm vào `autoRead.test.js`: `readMode('always')` trả `'always'` khi chưa lưu; trả `'off'` khi đã lưu `'off'` dù `fallback` là `'always'`; `readMode()` vẫn `'voice'`.
- [ ] **Step 3: Chạy, thấy lỗi.** `cd app && node --test web/lib/elderly.test.js web/lib/autoRead.test.js`.
- [ ] **Step 4: Implement** theo chữ ký trên.
- [ ] **Step 5: Chạy, thấy đạt**, rồi `npm run lint`.
- [ ] **Step 6: Commit.** `feat: add the older-user flag and a default for reading aloud`

### Task 2: `Shell` — bật, tắt, phạm vi, điều hướng lớn

**Files:**
- Create: `app/web/components/ElderlyContext.js` — `ElderlyContext` (giá trị mặc định `false`) và `useElderlyMode(): boolean`.
- Modify: `app/web/components/Shell.js`, `app/web/app/globals.css`.
- Modify: `app/web/lib/character.test.js` — một test mới khẳng định `loadCharacterPrefs` đọc `elderly: true` khi khóa là `'1'` và `characterView` trả `'hidden'` (hợp đồng đã chốt, chưa có test chéo).

**Interfaces:**
- Consumes: Task 1 (`isElderly`, `setElderly`, `readElderlyParam`, `withoutElderlyParam`, `isElderlyPath`); `SupportBar` có sẵn.
- Produces: `useElderlyMode()` — đúng chỉ trong cây con của `Shell` khi đường dẫn là một trang người dân **và** cờ bật.

- [ ] **Step 1: Viết test** `character.test.js` như trên; chạy, thấy đạt hoặc hỏng đúng nghĩa (nếu đạt ngay vì mã đã có thì ghi vào sổ: đây là test khóa hợp đồng, không phải RED).
- [ ] **Step 2: Implement `ElderlyContext.js` và sửa `Shell.js`:** state `elderly` đọc trong `useEffect` **trước** `startAuth()`: gọi `readElderlyParam(location.search)`; không `null` thì `setElderly(...)`, giữ giá trị trong state (cả khi storage chặn) và `history.replaceState(null, '', withoutElderlyParam(location.href))`; ngược lại `isElderly()`. `Shell` bọc `children` trong `<ElderlyContext.Provider value={elderly && isElderlyPath(path)}>`. Trên ba trang người dân: nút "Chữ lớn, dễ dùng" ở đầu trang khi chế độ tắt; khi bật, thay thanh `nav.tabs` bằng ba nút lớn (Hỏi đáp, Tạo hồ sơ → `/thu-tuc`, Hồ sơ của tôi → `/ho-so`), ẩn tên thanh trên, và nút "Về giao diện thường" luôn hiện (gọi `setElderly(false)` rồi cập nhật state). Trên bốn trang cán bộ/thiết kế: không nút, giao diện thường.
- [ ] **Step 3: CSS** `.elderly` (phạm vi trong `#app`): chữ 20px, nút `min-height: 56px`, thanh `SupportBar` thành thanh ngang đầy chiều rộng 56px nổi bật, điều hướng ba nút lớn; mọi chuyển động tắt khi `prefers-reduced-motion: reduce`.
- [ ] **Step 4: Chạy** `cd app && npm run lint && cd web && npm run build`.
- [ ] **Step 5: Commit.** `feat: switch the shell to the older-user layout on the three citizen pages`

### Task 3: Nút Back của trình duyệt qua `stepHistory`

**Files:**
- Create: `app/web/lib/stepHistory.js`, `app/web/lib/stepHistory.test.js`, `app/web/lib/useStepHistory.js`

**Interfaces:**
- Produces:
  - `bindStepHistory(win, onBack: () => void): { push(): void, back(): void, unbind(): void }` — `push()` gọi `win.history.pushState({ vnegovStep: true }, '')`; `back()` gọi `win.history.back()`; một bộ lắng nghe `popstate` gọi `onBack()`; `unbind()` gỡ bộ lắng nghe.
  - `useStepHistory(onBack): { push, back }` — hook mỏng: `useEffect` gọi `bindStepHistory(window, () => ref.current())`, `onBack` đọc qua `ref` để luôn là bản mới nhất.

- [ ] **Step 1: Viết test** với `win` giả (`history` ghi lại lời gọi, `addEventListener`/`removeEventListener` giữ bộ lắng nghe, test tự bắn `popstate`): `push()` gọi `pushState` một lần; `back()` gọi `history.back()`; bắn `popstate` gọi `onBack` đúng một lần; sau `unbind()` bắn `popstate` không gọi nữa; `push()` hai lần rồi hai `popstate` gọi `onBack` hai lần.
- [ ] **Step 2: Chạy, thấy lỗi.** `cd app && node --test web/lib/stepHistory.test.js`.
- [ ] **Step 3: Implement** theo chữ ký trên.
- [ ] **Step 4: Chạy, thấy đạt**, rồi `npm run lint`.
- [ ] **Step 5: Commit.** `feat: let the browser's Back button step back through a flow`

### Task 4: Khung bước `Step` và nút micro lớn

**Files:**
- Create: `app/web/components/elderly/Step.js`
- Modify: `app/web/components/MicButton.js` — prop `large` (thêm lớp `mic-large`, nút tròn 96px, giữ nguyên mọi hành vi); `app/web/app/globals.css`.

**Interfaces:**
- Produces: default `Step({ title, position, total, onBack, onNext, nextLabel = 'Tiếp', nextDisabled = false, children })` — `<section>` có `<h2 tabIndex={-1}>` nhận tiêu điểm mỗi khi `title` đổi, vùng `aria-live="polite"` cho thông báo, dòng "Bước {position} trên {total}" khi có `total`, hàng nút: "Quay lại" (secondary, chỉ khi có `onBack`) ở trái, nút chính `nextLabel` (primary, một nút đỏ mỗi màn) ở phải; không có `onNext` thì không có nút chính (màn tự dựng nút của nó).

- [ ] **Step 1: Implement** `Step.js`, thêm prop `large` cho `MicButton` và CSS (`.step`, `.step h2` 30px, `.step-actions` hai nút 56px cách nhau 16px, `.mic-large`).
- [ ] **Step 2: Chạy** `cd app && npm run lint && cd web && npm run build`; kiểm tay chưa cần (các luồng dùng nó ở Task 6–8).
- [ ] **Step 3: Commit.** `feat: add the one-task-per-screen frame and a large microphone`

### Task 5: Server gắn `speech` vào nhãn ô và ý kiến cán bộ

**Files:**
- Modify: `app/server/routes/requests.js` — `GET /api/services` gắn `speech: speechFor(field.name, signer)` vào từng ô của `form`; `GET /api/requests` gắn `commentSpeech: r.comment ? speechFor(comment, signer) : []`.
- Modify: `app/server/routes/tasks.js` — `GET /api/tasks/:id` gắn `speech` vào từng ô của `form` và `lastCommentSpeech` cho `lastComment`.
- Test: `app/server/routes/requests.test.js`, `app/server/workflow.test.js` (hoặc tệp test hiện có của `tasks.js`; theo mẫu đang có).

**Interfaces:**
- Consumes: `speechFor(text, signer)` (`app/server/speech.js`), `signer` trong `ctx` (`index.js`).
- Produces: mỗi ô `form[i].speech: [{ start, end, token }]`; `requests[i].commentSpeech: [...]`; `task.lastCommentSpeech: [...]`; mảng rỗng khi không có chữ.

- [ ] **Step 1: Viết test** (stub như các test route hiện có; `signer` thật từ `createSigner()` hoặc stub có `sign`): `/api/services` mỗi ô có `speech` là mảng, mỗi phần tử có `token` mà `signer.verify(token)` trả đúng chữ của câu (nhãn ô, đã qua `spokenText`); `/api/requests` với `comment: 'Thiếu bản sao CMND'` có `commentSpeech.length > 0` và verify được; không `comment` thì `commentSpeech` là `[]`; `/api/tasks/:id` có `lastCommentSpeech` và `speech` của các ô; **không route nào nhận chữ**: `GET /public/speech/<chữ thường>` vẫn 404.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Implement** theo các chữ ký trên, dùng lại `speechFor`.
- [ ] **Step 4: Chạy `cd app && npm test`**, đạt (kể cả `workflow.test.js`).
- [ ] **Step 5: Commit.** `feat: sign the words of field labels and officer comments for reading aloud`

### Task 6: Luồng Hỏi đáp năm màn hình

**Files:**
- Create: `app/web/components/elderly/AskFlow.js`, `app/web/lib/askScreen.js`, `app/web/lib/askScreen.test.js`
- Modify: `app/web/app/(main)/page.js` — `useElderlyMode()`; khi bật, vẽ `<AskFlow assistant={…}>` thay phần JSX thường; **toàn bộ hook và logic giữ nguyên** (một đối tượng `assistant` gom các giá trị và hàm đã có: `messages`, `busy`, `speak`, `readMode`, `setReadMode`, `reading`, `input`, `setInput`, `ask`, `chooseWard`, `chooseDistrict`, `startFiling`, `startReading`, `getPlayer`, `heard`, `inputRef`, tay micro `onStatus`/`onPhase`/`onText`, `micNote`, `noteVoiceUse`).

**Interfaces:**
- Produces trong `lib/askScreen.js`: `askScreen({ messages, busy, composing }): 'ask' | 'ward' | 'searching' | 'answer' | 'refer'` — `composing` đúng thì luôn `'ask'`; `busy` thì `'searching'`; lượt bot cuối: `choose-ward` hoặc `ask-district` → `'ward'`, `answer` → `'answer'`, `referred` hoặc có `error` → `'refer'`; chưa có lượt nào → `'ask'`.

- [ ] **Step 1: Viết test** `askScreen.test.js`: đủ các nhánh trên, cộng: lượt cuối là câu của người dùng (chưa có bot) và không bận → `'ask'`; `composing` đúng thì luôn `'ask'`, kể cả khi đang bận hay lượt cuối là `answer`.
- [ ] **Step 2: Chạy, thấy lỗi**, rồi implement `askScreen.js`, thấy đạt.
- [ ] **Step 3: Implement `AskFlow.js`** theo thiết kế mục 5.3 với `Step`: (1) Hỏi: `MicButton large`, ô gõ phụ, chữ nghe được sửa được, "Tiếp" gửi (`assistant.ask`), "Quay lại" xóa ô; (2) Chọn phường: mỗi ứng viên/quận một nút to (`chooseWard`/`chooseDistrict`); (3) Đang tìm: một dòng trạng thái lớn; (4) Trả lời: đoạn chữ lớn dùng `ReadAloud` hiện có, nút "Đọc lại", căn cứ trong `<details>` đóng, ba nút "Hỏi tiếp" (đặt `composing`), "Tạo hồ sơ" (chỉ khi có `serviceCode`; `startFiling`), nút Gọi cán bộ có sẵn ở đáy; (5) Chưa có câu trả lời chắc chắn (kể cả lỗi mạng): nói rõ, nút chính "Gọi cán bộ hỗ trợ" (mở hộp thoại của `SupportBar`; cho phép bằng cách thêm vào `SupportBar` một hàm mở qua sự kiện DOM `vnegov:support`), và "Hỏi lại". Tự đọc: câu trả lời mới đọc theo `readMode` có sẵn; khi chế độ bật mà chưa lưu lựa chọn, `loadReadMode('always')`. Nút Back: `useStepHistory` — rời màn `ask` thì `push()`, `popstate` đặt `composing` đúng.
- [ ] **Step 4: Chạy `cd app && npm test && npm run lint`**, `cd web && npm run build`.
- [ ] **Step 5: Commit.** `feat: add the step-by-step asking flow for the older-user mode`

### Task 7: Luồng Tạo hồ sơ sáu bước

**Files:**
- Create: `app/web/components/elderly/FilingFlow.js`, `app/web/components/elderly/FieldStep.js`, `app/web/lib/filingSteps.js`, `app/web/lib/filingSteps.test.js`
- Modify: `app/web/app/(main)/thu-tuc/page.js` — như Task 6: khi chế độ bật vẽ `<FilingFlow filing={…}>`, giữ nguyên `open`, `draft`, `submit`, `choose`, `signIn` và state.

**Interfaces:**
- Produces trong `lib/filingSteps.js`:
  - `filingSteps({ serviceChosen: boolean, wardKnown: boolean, fields: Field[] }): Step[]` với `Step = { kind: 'service' | 'story' | 'ward' | 'field' | 'review' | 'done', field?: Field }`; `service` vắng khi `serviceChosen`; `ward` vắng khi `wardKnown`; một bước `field` cho mỗi ô `writable`, theo thứ tự `fields`; luôn kết thúc `review`, `done`.
  - `stepReady(step: Step, { values, wardCode, fileFields }): boolean` — `field` bắt buộc (`required`) cần giá trị không rỗng (ô tệp: đã có khóa tải lên); `ward` cần `wardCode`; các bước khác luôn `true`; ô không bắt buộc luôn `true`.
- Consumes: `Fields.js` (cách gửi số: `typed` trong `Fields`; `FieldStep` gửi số như vậy, ô tệp qua `uploadFile`).

- [ ] **Step 1: Viết test** `filingSteps.test.js`: từ ba bộ `fields` mẫu (chữ bắt buộc, số, ngày, danh sách, tệp, một ô `writable: false`): ô không ghi được không có bước; số bước = (service?) + story + (ward?) + số ô ghi được + review + done; `serviceChosen` bỏ bước `service`; `wardKnown` bỏ bước `ward`; `stepReady` khóa ô bắt buộc trống (chuỗi rỗng, chỉ khoảng trắng, `undefined`), mở khi có giá trị; ô tệp bắt buộc chưa có khóa → `false`, có → `true`; ô không bắt buộc luôn `true`; `0` của ô số bắt buộc là giá trị hợp lệ (`true`).
- [ ] **Step 2: Chạy, thấy lỗi**, rồi implement `filingSteps.js`, thấy đạt.
- [ ] **Step 3: Implement `FieldStep.js`** (một ô một màn: nhãn là câu hỏi lớn, nút đọc to dùng `speech` của ô qua một `Listen` nhỏ dựng trên `createPlayer`, ẩn khi `speak` sai hoặc không có `speech`; ô điền sẵn kèm "Trợ lý điền sẵn, bạn xem đúng chưa?"; ô tệp là nút to "Chụp hoặc chọn ảnh giấy tờ" với `capture` và `accept` như `Fields.js`; "Bỏ qua" cho ô không bắt buộc) và **`FilingFlow.js`** theo thiết kế mục 5.4: chọn thủ tục bằng nút to; kể việc bằng `MicButton large` và "Điền sẵn" (`draft`) hoặc "Bỏ qua"; chọn phường; từng ô; màn xem lại "Tên ô: giá trị" mỗi dòng có "Sửa" (nhảy về đúng bước) và "Gửi hồ sơ" (`submit`); màn đã gửi với nút "Xem hồ sơ của tôi". Chưa đăng nhập: màn đầu chỉ một nút "Đăng nhập để nộp hồ sơ" (`signIn`) và nút Gọi cán bộ. Tiến độ "Bước x trên y" qua `Step`. Nút Back qua `useStepHistory`.
- [ ] **Step 4: Chạy `cd app && npm test && npm run lint`**, `cd web && npm run build`.
- [ ] **Step 5: Commit.** `feat: add the step-by-step filing flow for the older-user mode`

### Task 8: Luồng Hồ sơ của tôi

**Files:**
- Create: `app/web/components/elderly/MineFlow.js`, `app/web/lib/mineSteps.js`, `app/web/lib/mineSteps.test.js`
- Modify: `app/web/app/(main)/ho-so/page.js` — như Task 6/7.

**Interfaces:**
- Produces trong `lib/mineSteps.js`:
  - `STATUS_SENTENCE = { 'dang-xu-ly': 'Cán bộ đang xử lý hồ sơ của bạn.', 'can-bo-sung': 'Hồ sơ cần bạn bổ sung thêm.', 'da-duyet': 'Hồ sơ của bạn đã được duyệt.', 'tu-choi': 'Hồ sơ của bạn chưa được duyệt.' }`.
  - `orderRequests(requests: { status, created_at }[]): typeof requests` — `can-bo-sung` lên đầu, rồi mới nhất trước; không đổi mảng gốc.
- Consumes: Task 7 (`FieldStep`, `filingSteps`, `stepReady` cho bước bổ sung), `setSupportContext` (`lib/support.js`), `Documents` có sẵn.

- [ ] **Step 1: Viết test** `mineSteps.test.js`: `orderRequests` đưa `can-bo-sung` lên đầu, giữ thứ tự mới → cũ trong từng nhóm, không đổi mảng gốc; mảng rỗng → rỗng; `STATUS_SENTENCE` có đủ bốn trạng thái của `ho-so/page.js`.
- [ ] **Step 2: Chạy, thấy lỗi**, rồi implement, thấy đạt.
- [ ] **Step 3: Implement `MineFlow.js`** theo thiết kế mục 5.4: chưa đăng nhập → một nút "Đăng nhập để xem hồ sơ" và Gọi cán bộ; danh sách thẻ lớn (tên thủ tục, trạng thái bằng chữ và biểu tượng, ngày nộp; `can-bo-sung` viền nổi) và mục "Giấy tờ đã cấp" (`Documents` trong khung lớn); chạm thẻ → màn chi tiết: một câu trạng thái (`STATUS_SENTENCE`), ý kiến cán bộ chữ lớn với nút đọc to khi có `commentSpeech` (không vẽ khối khi `comment` rỗng), nút chính "Bổ sung hồ sơ" khi cần, **một vùng có nhãn "Tiến độ" để trống** cho `feat/tien-do-ho-so`, và `setSupportContext({ requestId: r.id })` khi mở, `setSupportContext({ requestId: null })` khi rời; bổ sung bằng `FieldStep` từng ô rồi màn xem lại và gửi (`sendSupplement`). Nút Back qua `useStepHistory`.
- [ ] **Step 4: Chạy `cd app && npm test && npm run lint`**, `cd web && npm run build`.
- [ ] **Step 5: Commit.** `feat: add the step-by-step flow for my cases in the older-user mode`

### Task 9: Tài liệu, e2e

**Files:**
- Modify: `README.md` (mục "Chế độ người cao tuổi": cách bật bằng nút và `?cao-tuoi=1`, cách tắt, phạm vi ba trang, tự đọc mặc định; giới hạn đã biết: trang đăng nhập Keycloak chưa chữ lớn, nút Back có thể cần bấm thêm sau "Sửa"; không đổi mục Giấy phép), `CHANGELOG.md` (`[Unreleased]`), `scripts/e2e.sh`.

- [ ] **Step 1: Viết tài liệu**; mọi lệnh chạy đúng như viết.
- [ ] **Step 2: Thêm vào `e2e.sh`** (cạnh các kiểm tra ô và hồ sơ; Bash 3.2: không `mapfile`, `${var,,}`, mảng kết hợp): `/api/services` mỗi ô ghi được có `speech` là mảng và token đầu tiên của một ô khác rỗng; `/api/requests` của hồ sơ có ý kiến cán bộ có `commentSpeech` không rỗng (dùng hồ sơ bị trả lại sẵn trong e2e hiện có); `GET /public/speech/xxxx` vẫn 404; trang `/` mở được với `?cao-tuoi=1` (200).
- [ ] **Step 3: Chạy** `bash -n scripts/e2e.sh`; dựng stack sạch theo Global Constraints, chạy `./scripts/test-sql.sh` rồi `./scripts/e2e.sh`; mong đợi các mục mới `ok` (phần trợ lý và đọc to có thể hỏng vì Ollama tắt: đã biết). Giữ stack lại cho Task 10.
- [ ] **Step 4: Commit.** `docs: describe the older-user mode and check its signed speech in e2e`

### Task 10: Kiểm tay, review toàn nhánh, PR

**Files:** không đổi code, trừ sửa lỗi review.

- [ ] **Step 1: Tự kiểm.** `cd app && npm test` (chỉ 4 lỗi `packageStore` cũ), `npm run lint`, `uvx --from 'reuse[charset-normalizer]' reuse lint` (chỉ 3 tài liệu cũ); kiểm bằng mắt dòng `====` đóng header của từng tệp mới.
- [ ] **Step 2: Kiểm tay bằng Playwright** trên stack của Task 9, ở 390px và 1280px: bật bằng nút và bằng `?cao-tuoi=1`; tắt bằng "Về giao diện thường"; ba luồng đi hết (Hỏi đáp: hỏi bằng gõ → trả lời/chưa chắc chắn; Tạo hồ sơ từ đầu đến "Đã gửi" bằng tài khoản người dân; Hồ sơ của tôi: danh sách, chi tiết, Gọi cán bộ kèm mã hồ sơ); không cuộn ngang; nút ≥ 56px, chữ thân 20px, vùng chạm ≥ 44px; Back của trình duyệt; `/can-bo` trên máy đã bật cờ vẫn thường; nhân vật 3D ẩn khi cờ bật. Ảnh vào `.superpowers/`. Đăng nhập tài khoản demo trong trình duyệt chỉ khi người dùng cho phép.
- [ ] **Step 3: Review toàn nhánh** bằng một reviewer mạnh nhất (opus), so với thiết kế mục 5, 6 và Review Focus ở trên. Chỉ sửa Critical và Important; mỗi lỗi có test hỏng trước (lỗi nối giao diện không có khung test DOM thì đo bằng Playwright trước và sau, ghi vào sổ).
- [ ] **Step 4: Mở PR** bằng `superpowers:finishing-a-development-branch`: push `feat/nguoi-cao-tuoi`, `gh pr create` (mô tả không có dòng tự sinh), chờ CI xanh, `down -v` stack test. **Không merge**; người dùng tự merge.
