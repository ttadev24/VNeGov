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
# Xưởng thành màn agent, đợt G3: giao diện trợ lý, kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Màn thủ tục của Xưởng thành màn agent kiểu Mastra: chat với «Trợ lý dựng thủ tục» (bắt đầu bằng hội thoại, thẻ công cụ), cột phải hai tab «Thủ tục» (bảng rà) và «Dấu vết» (thác thời gian và chi tiết việc); luồng phác cũ bị gỡ.

**Architecture:** Logic thuần trong `app/web/lib/` (đọc SSE và nối lại, gom sự kiện thành trạng thái hiển thị, hội thoại mở đầu, so bước, bảng việc của bảng rà), mỗi module có test `node:test`. Thành phần giao diện mới trong `app/web/app/(so)/thiet-ke/agent/`. `page.js` ghép chúng vào, nạp lại phần nào khi việc của phần đó xong, và mất màn Bắt đầu cùng bốn dòng tiến độ. Máy chủ giữ nguyên hợp đồng của G2, trừ G3.5 gỡ route cũ.

**Tech Stack:** Next.js (React, client component), CSS thuần theo token `DESIGN.md`, `@phosphor-icons/react`, `node:test`, Playwright (e2e, route giả lập). Không thêm thư viện.

**Spec:** [2026-11-25-xuong-agent-g3-design.md](2026-11-25-xuong-agent-g3-design.md) (gọi tắt «thiết kế G3»), dựa trên [2026-11-24-xuong-agent-design.md](2026-11-24-xuong-agent-design.md); hợp đồng sự kiện trong `docs/architecture.md` mục «Hợp đồng cho trang theo dõi» và `app/server/routes/agentRuns.js`; giao diện theo `DESIGN.md` các mục «Xưởng agent screen», «Agent chat», «Trace tab», «Chat strip», «Xưởng board».

## Global Constraints

- **Header license:** mọi tệp mới bắt đầu bằng header Apache-2.0 đầy đủ của `CLAUDE.md` mục 2 (`//` cho js/mjs, `/* */` cho css). Code theo ngay sau header, không có chú thích mô tả tệp. Không viết chuỗi SPDX nguyên văn ở chỗ khác.
- **Nhánh và PR:** mỗi đợt một nhánh từ `main` mới nhất (sau khi đợt trước merge): `feat/xuong-agent-loi-web` (G3.1), `feat/xuong-agent-chat` (G3.2), `feat/xuong-agent-dau-vet` (G3.3), `feat/xuong-agent-sua` (G3.4), `chore/xuong-go-luong-cu` (G3.5). Mở PR bằng `gh pr create`, merge bằng `gh pr merge --merge`, rồi `git checkout main && git pull --ff-only`. Commit `<type>: <mô tả tiếng Anh>`, tác giả `ttadev24` hoặc `toilact`, không `Co-authored-by`, không dấu vết công cụ AI.
- **Trước mỗi PR**, chạy trên máy: `cd app && npm test`, `cd app && npm run lint`, `docker run --rm -v "$PWD":/data fsfe/reuse:latest lint` (trên macOS `uvx reuse lint` báo nhầm vì thiếu libmagic), `./scripts/smoke.sh`. PR có giao diện (G3.2, G3.3, G3.4) chạy thêm `docker compose up -d --build app` rồi `./scripts/e2e-browser.sh xuong.spec.mjs` và `./scripts/e2e-browser.sh chu-lon.spec.mjs`.
- **`npm test` đã chạy** `web/lib/*.test.js`: test mới đặt cạnh module trong `app/web/lib/`.
- **Ranh giới:** `web/` không import `server/` (ESLint). Bảng tên công cụ, ánh xạ phần nằm ở `web/lib/`, không đọc từ code máy chủ.
- **Chữ giao diện:** tiếng Việt, xưng «bạn», không gạch dài, **không emoji** (biểu tượng chỉ từ `@phosphor-icons/react`: `Robot`, `Wrench`, `Paperclip`, `ArrowUp`, `CircleNotch`, `CheckCircle`, `MinusCircle`, `XCircle`, `StopCircle`). Trạng thái luôn có chữ, không chỉ màu hay biểu tượng.
- **Dấu vết thật:** chỉ hiện thứ sự kiện có. Không số token, không «suy nghĩ», không thời gian chờ mô hình (không có trong sự kiện).
- **Không có nút rà hàng loạt** («Giữ cả», «Dùng cả») ở chat hay dấu vết.
- **Đọc SSE bằng `fetch` kèm `Authorization: Bearer`**, không `EventSource`.
- **Bề rộng:** màn một thủ tục (`/thiet-ke?ma=`) rộng tối đa 1640px; hai cột từ vùng nội dung 1100px (container query), «Chữ lớn» luôn một cột.
- **CHANGELOG:** mỗi commit có thay đổi người dùng thấy ghi `CHANGELOG.md` mục `[Unreleased]` trong cùng commit (G3.1 không có).
- **Không commit** `.env`, dữ liệu công dân thật, `presentation/`.

## Review Focus

- **Phần đang mở bị nạp lại khi việc của nó xong:** chuyên viên đang gõ dở ở «Thông tin» lúc `tra_ma_thu_tuc` xong. Kỳ vọng: phần đó đang khoá («Đang phác…») suốt lúc việc chạy nên không có gì gõ dở; chỉ phần có việc vừa `step.done` mới nạp lại; phần khác giữ nguyên. Test ở Task 9 (e2e «a part reloads only when its own step ends»).
- **Mở trang khi lượt đã `xong` từ lâu, dòng trả về rồi đóng ngay:** không mở lại vô hạn. Kỳ vọng: `followRun` dừng khi sự kiện cuối là `run.done`/`run.error`/`run.cancel`/`ask` và trang không vừa gửi lệnh nào. Test ở Task 1.
- **Hai tab cùng người, tab kia đã gửi tin nhắn:** tab này đang hiện lượt `xong` cũ. Kỳ vọng: khi người bấm gửi ở tab này và nhận 409, chat nói câu lỗi và nút «Xem lượt đang chạy» mở dòng của lượt đó. Test ở Task 9 (e2e «a 409 on send offers the run that is going»).
- **Thả 6 tệp, hai «Mẫu tờ khai», tệp .txt:** kỳ vọng như quy tắc tệp hiện nay: tệp thứ 6 bị từ chối kèm câu, tệp thứ hai đổi về nhãn đoán, .txt bị từ chối; chưa tải lên gì cho tới khi gửi. Test ở Task 3 (`addFiles`).
- **Câu chỉ có mã, câu có hai mã, mã viết hoa:** «1.004873» → câu yêu cầu mặc định; «1.004873 và 2.000635» → lấy mã đầu, câu yêu cầu giữ nguyên phần còn lại; «Mã 9.000001» → mã `9.000001`. Test ở Task 3.

---

## G3.0. Tài liệu (đã xong, đẩy thẳng `main`)

Thiết kế G3, kế hoạch này và phần sửa `DESIGN.md` (các mục «Xưởng start», «Xưởng agent screen», «Agent chat», «Trace tab», «Chat strip», «Xưởng board», «Xưởng part screen», «Xưởng steps», «Motion», «Breakpoints», «Shell», mục kiểm 14) đã lên `main` cùng một commit `docs:`. Người làm đọc chúng trước Task 1.

## G3.1. Lõi logic phía trình duyệt (`feat/xuong-agent-loi-web`)

Không đổi giao diện; không có dòng CHANGELOG.

Dữ liệu dùng chung trong test của G3.1 (tạo một lần trong `app/web/lib/agentFixtures.js`, chỉ test import): hàm `ev(seq, type, data, at)` dựng một sự kiện `{ seq, at, type, data }` (`at` mặc định `2026-11-25T13:54:27.000Z` cộng `seq` mili giây), và `RUN_25_11`: chuỗi 46 sự kiện của lượt chạy thật ngày 25/11 cho `1.004873`, rút gọn dữ liệu, theo đúng thứ tự sau (`step.progress` giữ một cái cho mỗi việc gọi mô hình):

```
1 run.start {agent:'dung-thu-tuc', model:'qwen3:4b-instruct', provider:'local', files:[{name:'to-khai-mau.docx',label:'to-khai'},{name:'qt-cap-ban-sao.docx',label:'quy-trinh'}]}
2 say bat-dau · 3 step.start tra_ma_thu_tuc · 4 step.done tra_ma_thu_tuc {ms:7, summary:'…'} · 5 say thu-tuc-da-co
6 step.skip trich_can_cu {because:'khong-co-tep'}
7 step.start doc_to_khai {skills:[{name:'doc-mau-to-khai',sha256:'2a3a…'}]} · 8 step.start tra_dieu_luat
10 step.done tra_dieu_luat {ms:2} · 11 say can-cu-xong · 16 step.progress doc_to_khai · 17 step.done doc_to_khai {ms:5751, data:{count:5}}
18 say to-khai-xong · 19 step.start phac_quy_trinh · 27 step.progress phac_quy_trinh · 28 step.done phac_quy_trinh {ms:16521, data:{steps: S7}}
29 say phac-xong · 30 step.start de_xuat_quy_tac · 31 step.start kiem_cau_truc
32 step.done kiem_cau_truc {data:{errors:['Cần ít nhất một bước kết thúc.']}}
34 step.start tu_sua_cau_truc · 35 step.done tu_sua_cau_truc {fix:{rule:'thieu-ket-thuc-mot', …}, data:{steps: S7end}} · 36 say tu-sua
37 step.start kiem_lai_cau_truc · 38 step.done kiem_lai_cau_truc {data:{errors:[]}}
41 step.done de_xuat_quy_tac {ms:15600} · 42 say quy-tac-xong · 43 step.start kiem_goi · 44 step.done kiem_goi · 45 say con-viec
46 run.done {todo:[{kind:'thu-tuc',part:'giay-to',message:'«Tờ khai»: Còn 5 trường…',pending:true},{kind:'quy-tac',part:'quy-tac',message:'«Quy tắc»: Còn 4 đề xuất…',pending:true},{kind:'quy-trinh',part:'quy-trinh',message:'«Quy trình»: Còn 7 bước chưa giữ',pending:true}]}
```

`S7` là 7 bước `b1`…`b7` (`b1` kind `start`, còn lại `task`, mỗi bước `next: [{to:'b(n+1)'}]`, `b7` `next: []`), tên: «Kiểm tra, tiếp nhận và chuyển hồ sơ cho cơ quan chuyên môn xử lý», «Phân công giải quyết hồ sơ», «Thẩm định, xử lý hồ sơ», «Xem xét, trình duyệt hồ sơ», «Phê duyệt kết quả», «Phát hành», «Trả kết quả». `S7end` như `S7` nhưng `b7` kind `end`. `REVISE_25_11` là phần nối tiếp:

```
47 answer {id:'message', prompt:'Gộp bước 1 và bước 2 thành một bước tiếp nhận, và thêm bước Lãnh đạo ký duyệt trước bước trả kết quả'}
48 step.start sua_quy_trinh · 50 step.done sua_quy_trinh {ms:7868, data:{steps: S8, changed:true, refused:[]}} · 51 say sua-xong
52 step.start kiem_cau_truc · 53 step.done kiem_cau_truc {data:{errors:['Bước «Lãnh đạo ký duyệt» không tới được từ bước bắt đầu.']}}
54 step.start tu_sua_cau_truc · 55 step.done tu_sua_cau_truc {data:{fixes:[]}} · 56 step.start kiem_lai_cau_truc · 57 step.done kiem_lai_cau_truc {data:{errors:['Bước «Lãnh đạo ký duyệt» …']}}
58 say cau-truc-con-loi · 59 step.start kiem_goi · 60 step.done kiem_goi · 61 say con-viec · 62 run.done {todo:[…4 mục…]}
```

`S8` = `S7end` cộng `b8` «Lãnh đạo ký duyệt» kind `task`, `next: [{to:'b5',label:'Đạt'},{to:'b6',label:'Chưa đạt'}]`. Chữ của `say` lấy đúng câu trong `events` lượt thật (ví dụ seq 51: «Tôi đã sửa quy trình theo yêu cầu, giờ quy trình có 8 bước. Bạn xem lại các bước vừa đổi nhé.»).

### Task 1: Đọc dòng sự kiện và nối lại

**Files:**
- Modify: `app/web/lib/api.js` (thêm `apiEvents`)
- Create: `app/web/lib/agentEvents.js`, `app/web/lib/agentEvents.test.js`, `app/web/lib/agentFixtures.js`
- Test: `app/web/lib/api.test.js`

**Interfaces:**
- Produces: `splitFrames(text: string) -> { frames: Array<{ id: string|null, event: string|null, data: string }>, rest: string }` (khung SSE cách nhau bởi dòng trống; dòng bắt đầu bằng `:` là ping, bỏ qua; nhiều dòng `data:` nối bằng `\n`).
- Produces: `apiEvents(path: string, { after?: number, signal?: AbortSignal }, onFrame: (frame) => void) -> Promise<void>` trong `api.js`: GET có Bearer, header `Last-Event-ID: <after>` khi `after > 0`, đọc thân bằng `splitFrames`; non-2xx ném như `api()`.
- Produces: `followRun({ open, after = 0, onEvent, signal, wake, delays = [500, 1000, 2000, 4000, 8000] }) -> Promise<{ last: number, end: string|null }>`. `open(after, onFrame)` là `apiEvents` đã gắn đường; mỗi `frame` được `JSON.parse(frame.data)` thành sự kiện; sự kiện có `seq <= last` bị bỏ. Dòng đóng: nếu sự kiện cuối thuộc `QUIET_TYPES = ['run.done','run.error','run.cancel','ask']` và không có `wake` đang chờ thì trả `{ last, end: type }`; nếu không thì mở lại với `after = last`. Lỗi mạng: chờ theo `delays` rồi mở lại; hết `delays` thì ném `Error` có `code: 'lost'`. `wake()` (một hàm trang gọi ngay sau 202 của `answer`/`retry`/`messages`) đánh dấu «vừa gửi lệnh»: lần đóng kế tiếp mà sự kiện cuối vẫn là sự kiện `QUIET` cũ (cùng `seq` với lúc gọi `wake`) thì mở lại, tối đa 5 lần, giãn cách theo `delays`.

- [ ] **Step 1: Test thất bại.** `agentEvents.test.js`:
  - `splitFrames parses id, event and data and keeps an unfinished frame`: `'id: 1\nevent: say\ndata: {"seq":1}\n\n: ping\n\nid: 2\ndata: {"se'` → `frames` có đúng 1 khung `{ id:'1', event:'say', data:'{"seq":1}' }`, `rest` bắt đầu bằng `'id: 2'`.
  - `followRun replays then stops on run.done`: `open` giả gửi `RUN_25_11` rồi kết thúc → `onEvent` được gọi 46 lần theo thứ tự `seq`, kết quả `{ last: 46, end: 'run.done' }`, `open` gọi 1 lần với `after = 0`.
  - `a stream that drops reopens after the last seq without duplicates`: lần mở đầu gửi seq 1–10 rồi ném `TypeError('network')`; lần hai (kỳ vọng `after === 10`) gửi lại seq 9–46 → `onEvent` nhận đúng 46 sự kiện, không trùng.
  - `ask closes the stream until wake`: chuỗi kết thúc bằng `ask` → trả `end: 'ask'`; gọi lại `followRun` với `after = last` sau `wake()` thì mở lại.
  - `wake reopens when the stream ends on the old run.done`: `wake()` gọi lúc `last = 46`; lần mở đầu chỉ gửi lại không gì và đóng (sự kiện cuối vẫn là seq 46) → mở lại; lần hai gửi `REVISE_25_11` → kết quả `{ last: 62, end: 'run.done' }`.
  - `lost after the last delay`: `open` luôn ném với `delays = [1, 1]` → ném lỗi `code === 'lost'`.
  - `api.test.js`: `apiEvents sends Last-Event-ID and the Bearer token` theo khuôn các test `apiStream` có sẵn.
- [ ] **Step 2:** `cd app && node --test web/lib/agentEvents.test.js web/lib/api.test.js`. Kỳ vọng: FAIL (module chưa có).
- [ ] **Step 3:** Viết `splitFrames`, `followRun` trong `agentEvents.js`, `apiEvents` trong `api.js` (dùng lại `signedIn`, `failure` như `apiStream`), `ev`, `RUN_25_11`, `REVISE_25_11`, `S7`, `S7end`, `S8` trong `agentFixtures.js`.
- [ ] **Step 4:** Chạy lại lệnh Step 2. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: read and resume an agent run's event stream in the browser`.

### Task 2: Gom sự kiện thành trạng thái hiển thị

**Files:**
- Create: `app/web/lib/agentRun.js`, `app/web/lib/agentRun.test.js`

**Interfaces:**
- Consumes: sự kiện `{ seq, at, type, data }`.
- Produces: `RUN_IDLE` và `runReducer(state, event) -> state`, trạng thái:
  ```
  { status: 'idle'|'chay'|'cho'|'xong'|'loi'|'huy', model, provider, files, lastSeq, startedAt,
    items: Array<{ kind:'start'|'say'|'step'|'ask'|'answer'|'pass'|'end', seq, ...}>,  // thứ tự hiện trong chat
    steps: { [stepId]: { id, tool, skills, state:'chay'|'xong'|'loi'|'bo-qua'|'dung', startAt, endAt, ms, summary, data, sources, fix, error, because, progress } },
    passes: Array<{ seq, label:'message'|'answer'|'retry', text }>,
    todo: Array<{ kind, part, message, pending? }>|null }
  ```
  Mỗi `step.start` thêm một `items` `{ kind:'step', seq, step, run }`, trong đó `run` là bản ghi riêng của lần chạy đó (cùng dạng như một phần tử của `steps`, được cập nhật bởi `step.progress`/`done`/`error` sau nó); `steps[step]` luôn trỏ tới `run` của lần mới nhất, nên lần chạy lại cùng `step` ở pass sau không làm mất kết quả của lần trước trong `items`. `answer` thêm `{ kind:'answer', choice|prompt }` và một `pass` (`id:'message'` → `label:'message'`, khác → `'answer'`). Một `step.start` tới khi trạng thái đang là `xong`/`loi` mà sự kiện trước đó không phải `answer` → thêm `pass` `label:'retry'`. `run.cancel` đổi mọi bước `chay` thành `dung`.
- Produces: `PART_OF_STEP = { tra_ma_thu_tuc:['thong-tin','giay-to'], trich_can_cu:['thong-tin'], tra_dieu_luat:['thong-tin'], doc_to_khai:['giay-to'], phac_quy_trinh:['quy-trinh'], sua_quy_trinh:['quy-trinh'], kiem_cau_truc:['quy-trinh'], tu_sua_cau_truc:['quy-trinh'], kiem_lai_cau_truc:['quy-trinh'], de_xuat_quy_tac:['quy-tac'], kiem_goi:[] }` (thiết kế G3 mục 9).
- Produces: `busyParts(state) -> Set<string>` (phần của các bước `chay`), `reviewPart(stepId) -> 'giay-to'|'quy-trinh'|'quy-tac'|null` (`doc_to_khai`, `phac_quy_trinh`/`sua_quy_trinh`/`tu_sua_cau_truc`, `de_xuat_quy_tac`), `skipText(step, because, titleOf) -> string`. Mã lý do của `app/server/agent/script.js` ngày 25/11: `khong-co-tep` (theo việc: `trich_can_cu` → «Không có tệp quyết định công bố», `doc_to_khai` → «Không có tệp mẫu tờ khai», `phac_quy_trinh` → «Không có tệp quy trình nội bộ»), `da-co` → «Phần này đã có, bạn chọn làm phần còn thiếu», `khong-co-can-cu` → «Chưa tìm thấy căn cứ pháp lý», `khong-co-quy-trinh` → «Chưa có quy trình để kiểm»; `because` là tên một việc → `Vì việc «${titleOf(because)}» không xong`; lạ → `''`, `fmtMs(ms) -> string` (`7` → «7 ms», `5751` → «5,8 s», `16521` → «16,5 s»), `STEP_TITLES` (tên hiển thị dự phòng của 11 việc, chép từ `GET /api/agents` ngày 25/11; `kiem_lai_cau_truc` → «Kiểm lại cấu trúc quy trình»).

- [ ] **Step 1: Test thất bại** (`agentRun.test.js`, dùng `agentFixtures.js`):
  - `the run of 25/11 ends xong with 3 todo lines`: gom `RUN_25_11` → `status === 'xong'`, `todo.length === 3`, `todo.map(t => t.part)` = `['giay-to','quy-tac','quy-trinh']`, `steps.trich_can_cu.state === 'bo-qua'`, `steps.tu_sua_cau_truc.fix.rule === 'thieu-ket-thuc-mot'`, `model === 'qwen3:4b-instruct'`.
  - `items keep the order the events came in`: các `items` kiểu `step` theo thứ tự `tra_ma_thu_tuc, doc_to_khai, tra_dieu_luat, phac_quy_trinh, de_xuat_quy_tac, kiem_cau_truc, tu_sua_cau_truc, kiem_lai_cau_truc, kiem_goi` (đúng thứ tự `step.start`).
  - `busy parts while doc_to_khai runs`: gom seq 1–8 → `busyParts` = `{'giay-to','thong-tin'}` khi `tra_dieu_luat` còn chạy; sau seq 10 → `{'giay-to'}`.
  - `a message starts a pass`: gom `RUN_25_11` rồi `REVISE_25_11` → `passes` = `[{ seq:47, label:'message', text:'Gộp bước 1…' }]`, `status === 'xong'`, có 2 item `kiem_cau_truc`, `steps.kiem_lai_cau_truc.data.errors.length === 1`.
  - `a retry pass has no marker`: sau `RUN_25_11`, thêm `step.start doc_to_khai` seq 47 → `passes.at(-1).label === 'retry'`, `status === 'chay'`.
  - `cancel stops running steps`: seq 1–8 rồi `run.cancel` seq 9 → `status === 'huy'`, `steps.doc_to_khai.state === 'dung'`.
  - `skip reasons`: `skipText('trich_can_cu', 'khong-co-tep')` = «Không có tệp quyết định công bố»; `skipText('doc_to_khai', 'khong-co-tep')` = «Không có tệp mẫu tờ khai»; `skipText('de_xuat_quy_tac', 'doc_to_khai', (s) => STEP_TITLES[s])` = «Vì việc «Đọc mẫu tờ khai» không xong»; `skipText('x', 'xyz')` = `''`.
  - `fmtMs`: 7 → «7 ms», 5751 → «5,8 s», 16521 → «16,5 s».
- [ ] **Step 2:** `cd app && node --test web/lib/agentRun.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết `agentRun.js` theo Interfaces.
- [ ] **Step 4:** Chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: turn an agent run's events into what the chat and trace show`.

### Task 3: Hội thoại mở đầu và tệp

**Files:**
- Create: `app/web/lib/agentIntake.js`, `app/web/lib/agentIntake.test.js`, `app/web/lib/docLabels.js`, `app/web/lib/docLabels.test.js`
- Modify: `app/web/lib/sketchStart.js` (bỏ `LABELS`, `guessLabel`, `relabel`; import lại từ `docLabels.js` cho tới khi G3.2 xoá tệp), `app/web/lib/sketchStart.test.js` (chuyển các test nhãn sang `docLabels.test.js`)

**Interfaces:**
- Produces (`docLabels.js`): `LABELS`, `guessLabel(name)`, `relabel(files, i, label)` chuyển nguyên từ `sketchStart.js`, và `addFiles(files, picked: File[]) -> { files, refused: string[] }` theo quy tắc tệp hiện nay (tối đa 5, 10 MB, PDF hoặc .docx theo đuôi và `type`, tối đa một `to-khai`); mỗi tệp `{ file, name, label }`.
- Produces (`agentIntake.js`): `extractCode(text) -> { code: string|null, rest: string }` (cụm đầu tiên khớp `/\b\d{1,2}\.\d{6}\b/`, chữ thường; `rest` là câu đã bỏ mã và các từ «mã», «thủ tục» đứng ngay trước nó, rút khoảng trắng); `DEFAULT_PROMPT = 'Dựng thủ tục từ các tệp này'`; `intakeStart({ code, name })` và `intakeReducer(state, action) -> state` với action `{ type:'send', text, files }`, `{ type:'looked', found: boolean }`, `{ type:'place', jurisdiction:'noi-cu-tru'|'bat-ky' }`, `{ type:'failed', message }`. Trạng thái: `{ phase:'code'|'lookup'|'name'|'place'|'ready', code, name, jurisdiction, prompt, files, says: string[] }`; `phase === 'lookup'` nghĩa là trang phải gọi `GET /api/designer/lookup/:code` rồi gửi `looked`; `phase === 'ready'` thì `request(state) -> { code, body: { prompt, name?, jurisdiction? }, files }` để trang tải tệp và tạo lượt. Câu của trợ lý (chép đúng):
  - chào khi chưa có mã: «Chào bạn. Bạn muốn dựng thủ tục nào? Gõ mã thủ tục (ví dụ 1.004873), rồi thả các tài liệu bạn có vào đây.»
  - chào khi đã có mã: «Mình dựng tiếp thủ tục ${code} ${name}. Bạn thả tài liệu vào đây, rồi nói mình cần làm gì.»
  - thiếu mã: «Bạn cho mình mã thủ tục nhé (ví dụ 1.004873).»
  - mã ngoài danh mục: «Mã ${code} chưa có trong danh mục quốc gia. Bạn vẫn dựng được. Thủ tục tên là gì?»
  - hỏi nơi nộp: «Hồ sơ nộp ở đâu?»

- [ ] **Step 1: Test thất bại.**
  - `docLabels.test.js`: chuyển nguyên các test `guessLabel`/`relabel` cũ; thêm `addFiles refuses a sixth file, a .txt and an 11 MB file with one sentence each`, `a second to-khai falls back to its guess` (dùng `{ name, size, type }` giả lập `File`).
  - `agentIntake.test.js`: `extractCode('1.004873')` → `{ code:'1.004873', rest:'' }`; `extractCode('Mã 9.000001, dựng từ 2 tệp này')` → `{ code:'9.000001', rest:'dựng từ 2 tệp này' }`; `extractCode('1.004873 và 2.000635')` → `code:'1.004873'`, `rest:'và 2.000635'`; `extractCode('dựng giúp tôi')` → `code: null`.
  - `a new procedure asks the code, looks it up, asks name and place, then is ready`: `intakeStart({})` → `says.at(-1)` = câu chào chưa có mã; `send` «dựng giúp tôi» → `phase:'code'`, `says.at(-1)` = câu thiếu mã; `send` «9.000001 dựng từ 2 tệp» với 2 tệp → `phase:'lookup'`; `looked {found:false}` → `phase:'name'`; `send` «Cấp bản sao trích lục hộ tịch» → `phase:'place'`; `place 'bat-ky'` → `phase:'ready'`, `request(state)` = `{ code:'9.000001', body:{ prompt:'dựng từ 2 tệp', name:'Cấp bản sao trích lục hộ tịch', jurisdiction:'bat-ky' }, files: [2 tệp] }`.
  - `a catalogue code is ready after the lookup`: `send` «1.004873» → `looked {found:true}` → `phase:'ready'`, `body.prompt === DEFAULT_PROMPT`, không có `name`.
  - `an opened procedure skips the code`: `intakeStart({ code:'1.004873', name:'Cấp giấy xác nhận…' })` → câu chào đã có mã; `send` «Phác quy trình» → `phase:'ready'` ngay (không tra mã), `body.prompt === 'Phác quy trình'`.
  - `a name over 300 characters is asked again`: ở `phase:'name'`, `send` 301 ký tự → vẫn `phase:'name'`, `says.at(-1)` = «Tên thủ tục cần dưới 300 ký tự.»
- [ ] **Step 2:** `cd app && node --test web/lib/agentIntake.test.js web/lib/docLabels.test.js web/lib/sketchStart.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết `docLabels.js`, `agentIntake.js`; sửa `sketchStart.js` để re-export từ `docLabels.js`.
- [ ] **Step 4:** Chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: the assistant's opening talk asks the code, name and place by fixed rules`.

### Task 4: So bước quy trình

**Files:**
- Create: `app/web/lib/stepDiff.js`, `app/web/lib/stepDiff.test.js`

**Interfaces:**
- Produces: `diffSteps(before: Step[], after: Step[]) -> { added: Step[], removed: Step[], changed: Array<{ step: Step, fields: string[] }>, same: number }`. So theo `id`. Trường so: `title`, `kind`, `lane`, `time` (so `time.text` nếu có), `next` (so danh sách `to` và `label` theo thứ tự). Tên trường trong `fields` bằng chữ: `tên`, `loại bước`, `vai`, `thời gian`, `bước kế`.
- Produces: `diffLines(diff, refused: string[] = []) -> string[]`: «Thêm: A, B», «Sửa: C (loại bước, bước kế)» (mỗi bước sửa một dòng), «Bỏ: D», «Không đổi: N bước» (bỏ dòng có danh sách rỗng; `same === 0` thì bỏ), rồi mỗi câu `refused` một dòng «Không làm được: …».
- Produces: `baselineFor(state, item) -> Step[]|null`: `data.steps` của `step.done` gần nhất trước `item.seq` trong cùng lượt thuộc `phac_quy_trinh`, `sua_quy_trinh` hay `tu_sua_cau_truc` (dùng `item.run.data.steps` của các item `step` có `seq` nhỏ hơn), hoặc `null`.

- [ ] **Step 1: Test thất bại.**
  - `the revise of 25/11 added one step`: `diffLines(diffSteps(S7end, S8))` = `['Thêm: Lãnh đạo ký duyệt', 'Không đổi: 7 bước']`.
  - `the auto-fix changed the kind of the last step`: `diffSteps(S7, S7end).changed` = `[{ step: b7, fields: ['loại bước'] }]`, `same === 6`.
  - `a removed and a renamed step`: bỏ `b2`, đổi tên `b3` → `diffLines` = `['Sửa: <tên mới> (tên)', 'Bỏ: Phân công giải quyết hồ sơ', 'Không đổi: 5 bước']` (thứ tự dòng: Thêm, Sửa, Bỏ, Không đổi, Không làm được).
  - `refused lines come last`: `diffLines(diffSteps(S7end, S7end), ['Bước «Trả kết quả» đã được giữ, không sửa hoặc bỏ được.'])` = `['Không đổi: 7 bước', 'Không làm được: Bước «Trả kết quả» đã được giữ, không sửa hoặc bỏ được.']`.
  - `baselineFor the revise of 25/11 is the auto-fixed steps`: sau gom `RUN_25_11` + `REVISE_25_11`, item của `sua_quy_trinh` → `baselineFor` trả `S7end`.
- [ ] **Step 2:** `cd app && node --test web/lib/stepDiff.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết `stepDiff.js`.
- [ ] **Step 4:** Chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: say which workflow steps an assistant edit added, changed or dropped`.

### Task 5: Việc còn lại của bảng rà theo `part`

**Files:**
- Modify: `app/web/lib/board.js`, `app/web/lib/board.test.js`

**Interfaces:**
- Consumes: `blockers: Array<{ kind, part?, message, pending? }>` từ `GET /api/designer/services/:code/check`; `busyParts` (Task 2).
- Produces: `cardState(id, ctx)` với `ctx.busy: Set<string>` thay `ctx.jobs` (phần trong `busy` → `{ tone:'busy', text:'Đang phác…' }`; `ctx.failed: Set<string>` → `{ tone:'error', text:'Trợ lý chưa làm xong phần này' }`); mỗi quy tắc phần đọc `blockers.filter(b => b.part === id)` thay vì đoán từ `kind`; trạng thái `warn` có `lines: string[]` (mọi dòng của phần, không chỉ dòng đầu).
- Produces: `todoItems(ctx) -> Array<{ part: string|null, text: string }>`: mỗi dòng chặn là một mục (`part` của nó; dòng không có `part` thì `part: null`, đứng đầu); mỗi phần `review` không có dòng chặn `pending` nào của chính nó thêm một mục `«<phần>: <trạng thái>»`. `todoCount(ctx) = todoItems(ctx).length`. Bỏ `todoLines`.
- Produces: `emptyProcedure(ctx) -> boolean` (chưa tên, chưa giấy tờ, chưa quy tắc, chưa quy trình): khi đúng, đầu bảng không ghi «Không còn việc nào trước khi trình».

- [ ] **Step 1: Test thất bại.** Sửa `board.test.js`: `ctx()` mặc định có `busy: new Set()`, `failed: new Set()`, bỏ `jobs`. Thêm:
  - `a paper blocker goes to Giấy tờ, not Thông tin`: `blockers: [{ kind:'thu-tuc', part:'giay-to', message:'«Giấy tờ»: thiếu giấy tờ bắt buộc' }]` → `cardState('giay-to').tone === 'warn'`, `cardState('thong-tin').tone === 'done'` (T7).
  - `every line of a part is shown`: hai dòng `part:'thong-tin'` → `cardState('thong-tin').lines.length === 2` (T8).
  - `three todo items for the run of 25/11`: `blockers` = `todo` của seq 46 → `todoCount === 3`, `todoItems().map(i => i.part)` = `['giay-to','quy-tac','quy-trinh']` (T6).
  - `a line without part comes first`: `[{ kind:'thu-tuc', message:'x' }, …]` → `todoItems()[0].part === null`.
  - `a busy part says Đang phác`: `busy: new Set(['quy-trinh'])` → `cardState('quy-trinh').text === 'Đang phác…'`.
  - `an empty procedure`: `service: {}`, rules/workflow rỗng → `emptyProcedure === true`.
- [ ] **Step 2:** `cd app && node --test web/lib/board.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Sửa `board.js`. `page.js` và `Board.js` còn gọi `todoLines`, `jobs`: tạm truyền `busy`/`failed` rỗng và đổi sang `todoItems` để `npm run lint` và build qua (giao diện cũ vẫn chạy tới G3.2).
- [ ] **Step 4:** `cd app && npm test && npm run lint`. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `fix: place each blocker under the part the server names and count every line`. Ghi CHANGELOG: «Xưởng: mỗi lỗi chặn hiện đúng ở phần máy chủ chỉ ra, mỗi phần hiện đủ các dòng, và «Còn N việc» đếm đúng số dòng.» Đẩy nhánh, mở PR G3.1.

## G3.2. Màn chat (`feat/xuong-agent-chat`)

Bố cục tệp mới:

```
app/web/app/(so)/thiet-ke/agent/
  useAgentRun.js     hook: danh sách lượt, theo dõi, các lệnh (bắt đầu, trả lời, thử lại, nhắn, dừng)
  AgentScreen.js     hai cột hoặc một cột, tab cột phải, dải 56px
  AgentChat.js       đầu khung, tin, thẻ, ô nhắn
  ToolCard.js        thẻ công cụ, thẻ hỏi, dòng cuối lượt
  Composer.js        ô nhắn, chip tệp, hội thoại mở đầu
app/web/app/screens/agent.css
```

### Task 6: Hook lượt chạy

**Files:**
- Create: `app/web/app/(so)/thiet-ke/agent/useAgentRun.js`

**Interfaces:**
- Consumes: `apiEvents`, `followRun` (Task 1), `runReducer`, `RUN_IDLE` (Task 2), `api` của `lib/api.js`.
- Produces: `useAgentRun(code: string|null, { viewer: string, onStepDone: (stepId, event) => void }) -> { run: { id, created_by, status, started_at }|null, view: state của runReducer, runs: Array<row>, mine: boolean, lost: boolean, start(request), answer(choice), retry(step), message(prompt), cancel(), reconnect(), openRun(id) }`.
  - Mở thủ tục: `GET /api/designer/services/:code/agent/runs?limit=10`; lượt đầu danh sách là lượt hiện; `followRun` từ `after = 0`. Đổi `code` hay unmount: huỷ `AbortController`.
  - `start(request)`: tải từng tệp `POST /api/designer/agent/files` (header `Content-Type` theo đuôi, `x-file-label`, `x-file-name` mã hoá `encodeURIComponent`) rồi `POST /api/designer/services/:code/agent/runs` với `{ ...request.body, files: [{ id }] }`; 202 → đặt lượt mới làm lượt hiện, theo dõi từ 0. Lỗi ném nguyên `Error` của `api()` (có `status`, `message` tiếng Việt từ máy chủ) để chat nói.
  - `answer`, `retry`, `message`: POST tương ứng; 202 → `wake()` rồi theo dõi tiếp từ `view.lastSeq`.
  - `onStepDone` được gọi cho mỗi `step.done` tới **trực tiếp** (không gọi khi đọc lại lượt cũ lúc mở trang).
  - `lost`: `followRun` ném `code:'lost'`; `reconnect()` theo dõi lại từ `lastSeq`.

- [ ] **Step 1:** Viết hook. Logic thuần đã có test ở G3.1; hook được kiểm qua e2e Task 9.
- [ ] **Step 2:** `cd app && npm run lint`. Kỳ vọng: sạch.
- [ ] **Step 3:** Commit `feat: a hook that lists, follows and steers the agent runs of a procedure`.

### Task 7: Khung chat, thẻ công cụ, ô nhắn

**Files:**
- Create: `app/web/app/(so)/thiet-ke/agent/AgentChat.js`, `ToolCard.js`, `Composer.js`, `app/web/app/screens/agent.css`
- Modify: `app/web/app/layout.js` hoặc nơi `xuong.css` đang được import (import `agent.css` cạnh nó)

**Interfaces:**
- Consumes: `useAgentRun` (Task 6), `intakeStart`, `intakeReducer`, `request` (Task 3), `addFiles`, `relabel`, `LABELS` (Task 3), `skipText`, `fmtMs`, `STEP_TITLES`, `reviewPart` (Task 2).
- Produces: `<AgentChat code name agent={useAgentRun()} role={'cv'|'ld'} viewer onOpenPart={(part) => void} onSelectStep={(stepId) => void} prefill={{ text, files }|null} inline={boolean} />`. `inline` (một cột) cho thẻ mở chi tiết tại chỗ; ở G3.2 chi tiết tại chỗ chỉ là `summary` và nguồn (đủ chi tiết ở Task 10).

Hành vi (đúng `DESIGN.md` «Agent chat» và thiết kế G3 mục 6.1–6.4):
- Đầu khung «Trợ lý dựng thủ tục · <model>» (chưa có khối «N công cụ», làm ở Task 10), nút «Lượt mới» (chỉ `cv`), nút «Dừng» khi `view.status === 'chay'` và `mine`.
- Không có lượt nào, hoặc bấm «Lượt mới»: hội thoại mở đầu từ `intakeStart({ code, name })` (thủ tục mới thì `code` null). `phase:'lookup'` → `api('/designer/lookup/' + code)`; 200 → `looked {found:true}`; 404 → `found:false`; lỗi khác → `failed` và trợ lý nói câu lỗi. `phase:'ready'` → `agent.start(request(state))`; lỗi → trợ lý nói `err.message`; 409 có chữ «Đang có một lượt chạy» → kèm nút «Xem lượt đang chạy» (gọi lại danh sách lượt, mở lượt `chay`/`cho` của người này).
- Thủ tục mới: sau 202, trang đổi địa chỉ sang `?ma=<mã>` (dùng `urlFor` của `board.js`) mà không tải lại.
- Mỗi `items` của `view` thành một tin hay thẻ theo bảng thiết kế G3 mục 6.3. Thẻ: `<button>` (bấm gọi `onSelectStep`; `inline` thì mở gấp tại chỗ), biểu tượng và chữ trạng thái, tên hiển thị (`STEP_TITLES[step]`), tên kỹ thuật lớp `.mono`, kỹ năng, `fmtMs(ms)`. Thẻ `loi` có «Thử lại» (`agent.retry(step)`, chỉ `mine`); thẻ có `reviewPart` và trạng thái `xong` có «Rà <tên phần> →» (`onOpenPart`). Thẻ `ask`: một nút mỗi `choices[i]` (nhãn `choices[i].label`, gọi `agent.answer(choices[i].id)`); không `mine` thì nút không có.
- Dòng cuối `run.done`: «Lúc lượt chạy xong, còn N việc» khi lượt không phải của người xem, «Còn N việc trước khi trình» khi của người xem, rồi N dòng, mỗi dòng nút liên kết mở `part`.
- Khung tin `role="log"` `aria-live="polite"` tắt (tránh đọc từng dòng); một vùng `role="status"` riêng nhận «Xong: <tên việc>» mỗi lần `step.done` tới trực tiếp.
- Ô nhắn (`Composer`): `textarea` tự cao (tối thiểu 44px), `Enter` gửi, `Shift+Enter` xuống dòng; nút `Paperclip` «Đính kèm tài liệu» mở `<input type="file" multiple accept=".pdf,.docx">`; kéo thả và dán vào khung chat; chip tệp theo `DESIGN.md`; câu từ chối của `addFiles` vào `role="status"`. Sau lượt của chính người xem (`xong`/`loi`): chữ mờ «Nhờ trợ lý sửa quy trình, mỗi lần một yêu cầu», gửi gọi `agent.message(text)`, không nhận tệp. Lượt người khác: thay ô nhắn bằng «Đây là lượt của <created_by>. Muốn nhờ trợ lý làm hay sửa, bạn bắt đầu lượt của bạn.» và «Lượt mới». `ld`: một dòng «Lãnh đạo Sở chỉ xem lượt chạy của trợ lý.», không ô nhắn. Thủ tục có phần chờ duyệt (`check.parts` có `cho-duyet`, trang truyền vào): ô nhắn khoá kèm «Thủ tục có phần đang chờ duyệt.»
- `prefill`: điền chữ và tệp vào ô nhắn (không tự gửi).
- `lost`: dòng «Mất kết nối với trợ lý.» và nút «Thử kết nối lại».
- `prefers-reduced-motion`: không chữ hiện dần, không dải sáng.

- [ ] **Step 1:** Viết ba thành phần và `agent.css` (token, `.ag-chat`, `.ag-tool`, `.ag-ask`, `.ag-composer`, `.mono` nếu chưa có).
- [ ] **Step 2:** `cd app && npm run lint`. Kỳ vọng: sạch.
- [ ] **Step 3:** Commit `feat: the assistant chat with tool cards and a composer that asks what is missing`.

### Task 8: Ghép màn agent vào Xưởng, gỡ luồng phác cũ

**Files:**
- Create: `app/web/app/(so)/thiet-ke/agent/AgentScreen.js`
- Modify: `app/web/app/(so)/thiet-ke/page.js`, `Board.js`, `BoardHeader.js`, `PartScreen.js`, `ServiceList.js`, `WorkflowTab.js`, `DocReader.js` (hoặc `Reading.js`), `FormParts.js`, `app/web/app/screens/xuong.css`, `app/web/app/shell.css`
- Delete: `StartScreen.js`, `StartStep.js`, `WorkflowStrip.js` (nếu chỉ dùng cho ô phác), `app/web/lib/sketchStart.js`, `app/web/lib/sketchStart.test.js`

**Interfaces:**
- Consumes: `AgentChat` (Task 7), `useAgentRun` (Task 6), `busyParts` (Task 2), `todoItems`, `cardState`, `emptyProcedure` (Task 5).
- Produces: `<AgentScreen chat={<AgentChat …/>} right={{ thuTuc: ReactNode, dauVet: ReactNode|null }} part={string|null} running={boolean} waiting={boolean} />`. Không có phần mở: hai cột (`container-type: inline-size`, `@container (min-width: 1100px)`), tab «Thủ tục | Dấu vết» (`dauVet` null ở G3.2 thì chỉ có «Thủ tục», không tablist). Có phần mở (`part`): phần chiếm cả màn, chat thành `.ag-strip` 56px (nút `Robot` «Mở khung trợ lý», `aria-expanded`, chấm «Trợ lý đang chạy»/«Trợ lý đang chờ bạn»), bấm mở ngăn kéo chat (nút đóng, `Esc`, focus trả về dải). Dưới 1100px hay «Chữ lớn»: chỉ chat (`inline`), đầu trang có «Xem toàn bộ thủ tục» mở bảng rà ở màn riêng (`?ma=…&phan=bang-ra`; thêm `bang-ra` vào `screenFromUrl`/`urlFor`).

- [ ] **Step 1:** `shell.css`: lớp `.so-content-wide { max-width: 1704px }` (1640px nội dung + 2×32px đệm); `page.js` đặt lớp này cho màn một thủ tục (có `?ma=`), không cho trang danh sách.
- [ ] **Step 2:** `page.js`: bỏ `StartScreen`, `jobs`, `commands`, `sketchStart`; `useAgentRun(code, { viewer, onStepDone })`; `busy = busyParts(view)`, `failed` = phần của các bước `loi` của lượt hiện. `onStepDone(stepId)`: với mỗi phần trong `PART_OF_STEP[stepId]`, nạp lại dữ liệu của phần đó và chỉ phần đó (`thong-tin`/`giay-to`: đọc lại `services.draft` như lúc mở thủ tục; `giay-to` thêm đọc lại lần đọc tờ khai chưa rà (đường «Rà tiếp» của R1); `quy-trinh`: tăng khoá nạp của `WorkflowTab`; `quy-tac`: tăng khoá nạp của `RulesTab`), rồi `loadCheck()`. Phần trong `busy` bị khoá bằng `Locked` sẵn có.
- [ ] **Step 3:** Gỡ cách chạy AI thứ hai trong các phần: `WorkflowTab` bỏ ô câu yêu cầu, tệp nguồn, «Phác quy trình», «Gửi yêu cầu thêm», «Phác lại từ đầu» và thay bằng một dòng «Nhờ trợ lý phác hay sửa quy trình ở khung trợ lý.» (giữ sơ đồ, khung bên, Giữ/Sửa/Bỏ, sửa tay); `DocReader`/`Reading` bỏ nút đọc tệp mới «Đọc tờ khai», giữ «Rà tiếp» một lần đọc đã có và áp dụng; `Board.js` bỏ «Thử lại» và «Thêm tài liệu và phác tiếp», dùng `lines` của Task 5; `BoardHeader.js`/`PartScreen.js` dùng `todoItems`, `emptyProcedure`, «…rồi trình lại» chỉ khi `returnReason`; `FormParts.js` đổi «Các bước giải quyết» thành «Các bước người dân thấy» kèm `comment` «Các bước người dân đọc trên trang thủ tục; sơ đồ ở phần Quy trình là việc của cán bộ.»
- [ ] **Step 4:** `ServiceList.js` «Thử với tài liệu mẫu»: giữ câu hỏi «Mở bản đang làm» / «Làm lại từ đầu»; «Mở bản đang làm» chỉ mở; mẫu mới hay «Làm lại từ đầu» (reset như hiện nay) thì mở `?ma=2.000635` với `prefill = { text: 'Dựng thủ tục từ hai tệp mẫu này', files: SAMPLES đã gắn nhãn }`.
- [ ] **Step 5:** `cd app && npm test && npm run lint && npm run build`. Kỳ vọng: qua. `grep -rn "sketchStart\|StartScreen\|StartStep\|workflow/sketch\|workflow/revise\|readings?kind=form" app/web` không còn kết quả.
- [ ] **Step 6:** Commit `feat: the Xưởng procedure screen becomes the assistant screen and the old sketch flow goes`. CHANGELOG `[Unreleased]` «Đã thay đổi»: «Xưởng: màn một thủ tục thành màn trợ lý: bạn gõ mã hoặc thả tài liệu vào khung chat, «Trợ lý dựng thủ tục» hỏi phần còn thiếu rồi làm từng việc ngay trên màn, mỗi việc là một thẻ ghi công cụ, kỹ năng, kết quả và thời gian. Màn Bắt đầu, bốn dòng tiến độ và các nút phác riêng trong từng phần không còn; mọi việc AI làm đi qua trợ lý. Màn rộng tới 1640px và chia hai cột từ cửa sổ khoảng 1410px.»

### Task 9: e2e của màn chat

**Files:**
- Modify: `e2e/xuong.spec.mjs`

**Interfaces:**
- Produces (trong spec): `mockAgent(page, { code, runs = [], events, lookup = 'snapshot'|'missing', onStart })`: giả lập `GET **/designer/services/<code>/agent/runs*` (trả `runs`, sau khi tạo lượt thì có lượt mới `{ id:'run-1', created_by:'chuyenvien.an', status:'chay' }`), `POST **/designer/agent/files` (trả `{ id, name, label }`, đếm số lần), `POST **/designer/services/<code>/agent/runs` (gọi `onStart(body)`, trả 202 `{ runId:'run-1' }`), `GET **/designer/agent/runs/run-1/events*` (trả `text/event-stream` dựng từ `events`, mỗi khung `id/event/data`), `GET **/designer/lookup/<code>` (200 gói quốc gia hay 404). Sự kiện dùng lại dạng `RUN_25_11` (chép rút gọn vào spec; spec không import `app/web/lib`).

- [ ] **Step 1:** Xoá các test của luồng phác cũ: «one press sketches a new procedure…», «a failed rule suggestion leaves the other jobs done…», «a second form file moves the first one back…», «a finished sketch is never run again…», «Thử lại on a failed form job…», «changing the code after a sketch…», «the sketch keeps running while the officer opens a part», «an existing code keeps the dropped files…», «a code outside the catalog asks its name on the start screen…», cùng `mockAi`, `startNew`, `toStart` nếu không còn ai dùng. Sửa các test còn lại dùng `toBoard`/`openPart` để mở bảng rà qua tab «Thủ tục» (hai cột ở viewport 1600×900 đặt trong `test.use` của tệp) hoặc «Xem toàn bộ thủ tục».
- [ ] **Step 2:** Thêm test (mỗi test dùng `mockAgent`):
  - `a new procedure starts from the chat with a code and two files`: «Thêm thủ tục» → thấy câu chào; đính kèm hai tệp mẫu `app/test-fixtures/to-khai-mau.docx`, `qt-cap-ban-sao.docx`; gõ «1.004873 dựng từ hai tệp này», Enter → `onStart` nhận `{ prompt:'dựng từ hai tệp này', files:[{id},{id}] }`, files upload 2 lần; thấy thẻ «Tra mã thủ tục» «Xong», thẻ «Tự sửa cấu trúc quy trình» ghi câu tự sửa, dòng cuối «Còn 3 việc trước khi trình» với 3 dòng; vùng `role="status"` từng có «Xong: Phác quy trình».
  - `a code outside the catalogue asks the name and the place`: `lookup:'missing'`; gõ «9.000001» → «Mã 9.000001 chưa có trong danh mục quốc gia…»; gõ tên → «Hồ sơ nộp ở đâu?» → bấm «Bất kỳ đâu» → `onStart` có `name`, `jurisdiction:'bat-ky'`.
  - `a failed step offers Thử lại and the retry reopens the stream`: `events` có `step.error` cho `de_xuat_quy_tac` rồi `run.error`; bấm «Thử lại» trên thẻ → POST `retry` với `{ step:'de_xuat_quy_tac' }`; dòng mở lại với `Last-Event-ID` bằng `seq` cuối.
  - `an ask card waits for the officer`: `events` kết thúc bằng `ask` có hai lựa chọn → hai nút; dải (khi mở phần Quy trình) có chữ «Trợ lý đang chờ bạn»; bấm «Làm phần còn thiếu» → POST `answer`.
  - `a reload in the middle of a run shows the same cards`: `runs` có lượt `chay`; tải lại → các thẻ cũ hiện lại, thẻ đang chạy ghi «Đang chạy…».
  - `opening a part folds the chat into the strip and the strip opens it again`: bấm «Rà Quy trình →» → không thấy ô nhắn, thấy nút «Mở khung trợ lý»; bấm → ô nhắn thấy lại; `Esc` → focus về nút dải.
  - `a 409 on send offers the run that is going` (Review Focus 3): POST tạo lượt trả 409 «Đang có một lượt chạy cho thủ tục này» → chat nói câu đó và có nút «Xem lượt đang chạy»; bấm → danh sách lượt được đọc lại và dòng của lượt `chay` được mở.
  - `a part reloads only when its own step ends` (Review Focus 1): đếm GET `…/workflow` trước và sau `step.done phac_quy_trinh`; GET rules không đổi cho tới `step.done de_xuat_quy_tac`.
  - `Thử với tài liệu mẫu fills the composer`: bấm trên danh sách → ô nhắn có «Dựng thủ tục từ hai tệp mẫu này» và hai chip với nhãn «Mẫu tờ khai», «Quy trình nội bộ»; chưa có POST tạo lượt.
  - `Chữ lớn shows one column with Xem toàn bộ thủ tục` (trong `chu-lon.spec.mjs` nếu tệp đó là nơi các test Chữ lớn ở).
- [ ] **Step 3:** `docker compose up -d --build app && ./scripts/e2e-browser.sh xuong.spec.mjs`. Kỳ vọng: qua hết. Đỏ vì giới hạn tốc độ của cổng thì chạy lại riêng test đó sau ~70 giây.
- [ ] **Step 4:** Chạy thật một lần (không giả lập): Ollama chạy, «Thử với tài liệu mẫu» → gửi → lượt chạy hết, «Còn N việc» khớp số dòng. Ghi kết quả vào mô tả PR.
- [ ] **Step 5:** Commit `test: walk the assistant chat of the Xưởng end to end`. Đẩy nhánh, mở PR G3.2 (mô tả: ảnh chụp hai cột và một cột, kết quả kiểm).

## G3.3. Dấu vết (`feat/xuong-agent-dau-vet`)

### Task 10: Tab «Dấu vết» và khối công cụ của agent

**Files:**
- Create: `app/web/app/(so)/thiet-ke/agent/TraceTab.js`, `StepDetail.js`, `AgentInfo.js`, `app/web/lib/waterfall.js`, `app/web/lib/waterfall.test.js`
- Modify: `AgentScreen.js` (bật tab), `AgentChat.js` (đầu khung «N công cụ ▾», chi tiết tại chỗ khi `inline` dùng `StepDetail`), `ToolCard.js`, `agent.css`

**Interfaces:**
- Consumes: `view` (Task 2), `fmtMs`.
- Produces: `waterfall(view) -> { start: number, end: number, rows: Array<{ itemSeq, step, tool, state, from: number, to: number|null, ms, label }>, rules: Array<{ at: number, label: string }> }`. `from`/`to` là mili giây kể từ `run.start.at`; việc `bo-qua` có `to === from`; việc đang chạy `to === null` (vẽ tới «bây giờ»); mỗi `pass` là một `rule` (nhãn «Bạn nhắn: <30 ký tự đầu>…», «Bạn chọn: <nhãn>», «Thử lại»).
- Produces: `<TraceTab view selected onSelect />`, `<StepDetail step agent />`, `<AgentInfo agent />` (đọc `GET /api/agents` một lần cho mỗi lần mở trang, `GET /api/agents/skills/:name` khi bấm kỹ năng; thân `SKILL.md` hiện trong `<pre>` chữ thường).

- [ ] **Step 1: Test thất bại** (`waterfall.test.js`): với `RUN_25_11` (giờ `at` theo `ev`), `rows.length === 10` (9 việc chạy + `trich_can_cu` bỏ qua), hàng `trich_can_cu` có `from === to`; `doc_to_khai.from < tra_dieu_luat.to` (song song); thêm `REVISE_25_11` → `rules` = `[{ label: 'Bạn nhắn: Gộp bước 1 và bước 2 thành mộ…' }]` và các hàng sau đó có `from` lớn hơn `rules[0].at`.
- [ ] **Step 2:** `cd app && node --test web/lib/waterfall.test.js`. Kỳ vọng: FAIL. Viết `waterfall.js`. Chạy lại. Kỳ vọng: PASS.
- [ ] **Step 3:** Viết `TraceTab` (hàng là `<button>`, mũi tên lên xuống đổi hàng, thanh là `div` có bề rộng phần trăm, chữ trạng thái cuối hàng), `StepDetail` theo thiết kế G3 mục 7.2 (cách hiện `data` cho `phac_quy_trinh`/`sua_quy_trinh`/`tu_sua_cau_truc` (bước và câu trích `src.quote`), `doc_to_khai` (`items`: nhãn, kiểu, bắt buộc, `quote`), `de_xuat_quy_tac` (`byArticle`: NẾU/THÌ, Điều), `tra_dieu_luat` (`articles`), `kiem_goi` (`blockers` với phần), còn lại JSON gấp trong `<pre class="mono">`), `AgentInfo`. Bấm thẻ trong chat → `onSelectStep` chọn hàng và đổi sang tab «Dấu vết».
- [ ] **Step 4:** e2e trong `xuong.spec.mjs`: `the trace shows the waterfall and the details of a step` (bấm thẻ «Phác quy trình» → tab «Dấu vết» được chọn, chi tiết có «phac-quy-trinh-qd3424» và «16,5 s»; mũi tên xuống chọn hàng kế); `the tools fold lists the ten tools` (mở «10 công cụ» → 10 dòng, có «Ghi bản nháp»; bấm một kỹ năng → thấy thân). Chạy `./scripts/e2e-browser.sh xuong.spec.mjs`. Kỳ vọng: qua.
- [ ] **Step 5:** `cd app && npm test && npm run lint`. Commit `feat: a trace tab with the run's waterfall and the details of each step`. CHANGELOG: «Xưởng: tab «Dấu vết» cạnh bảng rà cho thấy mỗi việc của trợ lý chạy lúc nào, bao lâu, bằng công cụ và kỹ năng nào, ra kết quả gì; đầu khung chat liệt kê công cụ và kỹ năng của trợ lý.» Đẩy nhánh, mở PR G3.3.

## G3.4. Sửa, lịch sử, vai, một cột (`feat/xuong-agent-sua`)

### Task 11: Thẻ sửa quy trình và tô sáng

**Files:**
- Modify: `useAgentRun.js` (giữ `baseline`), `ToolCard.js`, `page.js`, `WorkflowTab.js`, `WorkflowChart.js`, `agent.css`, `xuong.css`

**Interfaces:**
- Consumes: `diffSteps`, `diffLines`, `baselineFor` (Task 4).
- Produces: `agent.message(prompt)` đọc lại `GET /api/designer/services/:code/workflow` ngay trước POST và giữ `baseline = draft.body.steps` trong hook, gắn với `seq` của `answer` sắp tới. Thẻ `sua_quy_trinh`: mốc = `baseline` nếu thẻ thuộc pass trang vừa gửi, khác thì `baselineFor(view, item)`; mốc `null` thì chỉ hiện `summary`. Dòng: `diffLines(diff, data.refused)`, `data.changed === false` → «Quy trình không đổi», rồi «Thấy chưa đúng ý? Nhắn lại, mỗi lần một yêu cầu.»
- Produces: `WorkflowChart` nhận `highlight: Set<stepId>` (bước thêm và sửa của lần sửa gần nhất); ô trong `highlight` có lớp `.wf-glow` (sáng một lần, `prefers-reduced-motion` thì viền tĩnh); mất khỏi `highlight` khi người Giữ, Sửa, Bỏ bước đó hoặc tải lại.

- [ ] **Step 1:** Viết theo Interfaces.
- [ ] **Step 2:** e2e: `a revise card lists what changed`: lượt `xong` của `chuyenvien.an`; gửi «Gộp bước 1 và bước 2…»; giả lập GET workflow trả `S7end` và events nối tiếp `REVISE_25_11` → thẻ có «Thêm: Lãnh đạo ký duyệt» và «Không đổi: 7 bước» và «Thấy chưa đúng ý?»; mở phần Quy trình → ô «Lãnh đạo ký duyệt» có lớp `wf-glow`. Thêm biến thể `data.refused` một câu → dòng «Không làm được: …».
- [ ] **Step 3:** `npm test`, `npm run lint`, e2e `xuong.spec.mjs`. Kỳ vọng: qua. Commit `feat: an assistant edit of the workflow says what changed and lights the steps`.

### Task 12: Lịch sử lượt, lượt người khác, Lãnh đạo, một cột

**Files:**
- Modify: `useAgentRun.js`, `AgentChat.js`, `ToolCard.js`, `AgentScreen.js`, `agent.css`

**Interfaces:**
- Consumes: `runs` của `useAgentRun`.
- Produces: lượt cũ (từ phần tử thứ hai của `runs`) mỗi lượt một `<details>` «<ngày giờ> · <created_by> · <trạng thái bằng chữ: Đang chạy, Chờ bạn, Xong, Lỗi, Đã dừng>»; mở lần đầu thì `followRun` riêng (chỉ đọc, không `onStepDone`). `mine = run.created_by === viewer`. Vai `ld` và lượt không `mine` như Task 7 (đã có) cộng: không «Thử lại», không nút `ask`, không «Dừng». Một cột: `inline` dùng `StepDetail` (Task 10) khi G3.3 đã merge, nếu chưa thì `summary` và nguồn.

- [ ] **Step 1:** Viết theo Interfaces.
- [ ] **Step 2:** e2e: `older runs stand above as fold lines` (`runs` hai lượt → một dòng gấp, mở ra thấy thẻ của lượt cũ); `another officer's run has no controls` (đăng nhập người khác hoặc `created_by` khác `chuyenvien.an` → không «Thử lại», có «Đây là lượt của …» và «Lượt mới»); `the Lãnh đạo reads the chat without a composer` (đăng nhập `lanhdao.so` → không ô nhắn, có câu chỉ xem); `one column under 1100px` (viewport 1280×900 → không tablist, thẻ mở chi tiết tại chỗ, có «Xem toàn bộ thủ tục»).
- [ ] **Step 3:** `npm test`, `npm run lint`, e2e `xuong.spec.mjs` và `chu-lon.spec.mjs`. Kỳ vọng: qua.
- [ ] **Step 4:** Commit `feat: earlier runs, another officer's run and the leader's view of the assistant chat`. CHANGELOG: «Xưởng: sau khi nhờ trợ lý sửa quy trình, thẻ ghi đúng bước nào được thêm, sửa, bỏ hay không đổi và cả điều trợ lý không làm được, các bước vừa đổi sáng lên trên sơ đồ; các lượt chạy trước xem lại được; lượt của người khác và màn của Lãnh đạo chỉ đọc.» Đẩy nhánh, mở PR G3.4.
- [ ] **Step 5:** Sau khi merge: test tay lại luồng 24/11 (mã `9.000001`, hai tệp mẫu) trên màn mới, đánh dấu từng dòng T1–T12 của thiết kế agent mục 9 trong mô tả PR; chạy thật ba lượt liên tiếp với `qwen3:4b-instruct` và hai tệp `app/web/public/mau/`, ghi chuỗi thẻ của ba lượt.

## G3.5. Gỡ route cũ (`chore/xuong-go-luong-cu`)

### Task 13: Gỡ route phác và đọc tờ khai dạng dòng

**Files:**
- Modify: `app/server/routes/workflow.js`, `app/server/routes/readings.js`, các tệp test tương ứng, `scripts/e2e.sh` (khối quanh dòng 376–390 gọi `/workflow/sketch`), `app/eval/workflow-sketch.mjs` nếu nó gọi route, `docs/architecture.md`, `CHANGELOG.md`

- [ ] **Step 1:** `grep -rn "workflow/sketch\|workflow/revise\|readings?kind=form\|/readings'" app/web app/server e2e scripts app/eval app/mcp 2>/dev/null`. Ghi lại mọi nơi gọi. Công cụ agent gọi hàm (`workflowSketch.sketch`, `revise`, hàm đọc tờ khai), không gọi route: xác nhận bằng `grep -n "workflow/sketch" app/server/agent -r` (kỳ vọng rỗng).
- [ ] **Step 2:** Gỡ route `POST …/workflow/sketch`, `POST …/workflow/revise`, `POST …/readings?kind=form` (đọc mới dạng dòng) cùng test của chúng; giữ `GET …/readings/:id`, `POST …/readings/:id/apply`, `…/dismiss` (đường «Rà tiếp»), `POST …/workflow/sources` nếu còn nơi gọi. Sửa `scripts/e2e.sh`: thay khối gọi `/workflow/sketch` bằng một lượt agent (`POST …/agent/runs` với tệp mẫu đã tải qua `…/agent/files`, rồi đọc `…/events` tới `run.done`) hoặc bỏ khối nếu nó chỉ kiểm route cũ (ghi lý do trong commit).
- [ ] **Step 3:** `cd app && npm test && npm run lint`, `./scripts/smoke.sh`, `./scripts/e2e.sh`. Kỳ vọng: qua.
- [ ] **Step 4:** `docs/architecture.md` bỏ các route đã gỡ khỏi bảng route. CHANGELOG «Đã gỡ»: «Các đường phác quy trình và đọc tờ khai dạng dòng của giao diện cũ (`/workflow/sketch`, `/workflow/revise`, `/readings?kind=form`); trợ lý dùng thẳng các hàm đó.» Commit `chore: remove the sketch routes only the old Xưởng flow used`. Đẩy nhánh, mở PR G3.5.

## Sau G3

G4 (tài liệu, đẩy thẳng `main`, xong trước 6/12): README (giới thiệu trợ lý và màn agent, biến `AGENT_RUN_RETENTION_DAYS`, `AGENT_FILE_TTL_MINUTES`, giới hạn đã biết: mô hình 4b làm sót khi một tin nhắn có nhiều yêu cầu), `docs/architecture.md`, `docs/guides/chuyen-vien-so.md` (luồng chat mới, ảnh chụp), CHANGELOG. Thứ tự khi thiếu thời gian: G3.1 → G3.2 → G4 → G3.4 → G3.3 → G3.5.
