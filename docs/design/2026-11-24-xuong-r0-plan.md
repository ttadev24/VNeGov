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
# Xưởng làm lại, đợt R0: sửa các chỗ gãy luồng, kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sửa ba lỗi máy chủ làm gãy luồng Xưởng mà buổi test ngày 24/11 tìm ra, để `main` phác được quy trình, trình đủ gói cho thủ tục mới và chạy thử được bản đang chờ duyệt.

**Architecture:** Ba sửa nhỏ, độc lập, mỗi sửa một test:
- `buildApp` dùng `agent.sketchChat` khi không được tiêm.
- `bundleParts` coi thủ tục chưa từng xuất bản là đã đổi.
- `trialSources` đọc bản quy trình hay quy tắc đang chờ duyệt khi không có bản đang soạn.

Không đổi giao diện, không thêm migration.

**Tech Stack:** Node (Fastify), `node:test`, PostgREST qua `gw`.

**Spec:** [2026-11-24-xuong-bang-ra-design.md](2026-11-24-xuong-bang-ra-design.md), mục 3 (A1–A3, B9) và mục 7 (R0).

## Đính chính mục 3 của thiết kế (đọc trước khi làm)

Đối chiếu log app với bảng `api.drafts` sau buổi test cho kết quả sau:

- **A3, vế đầu, không phải lỗi.** Lúc Chạy thử (03:41) quy trình thật sự chưa có bước kết thúc. Lượt «Gửi yêu cầu thêm» lúc 03:42 đã đặt `b1:start` và `b8:end` mà không báo gì, sau đó Trình duyệt (03:44) mới qua `structureErrors`. Trình duyệt vốn đã dùng `structureErrors` (`app/server/drafts.js`, hàm `workflowErrors`). Chỗ sai thật là B5, «Gửi yêu cầu thêm» đổi mà không báo; việc này thuộc R3.
- **A3, vế sau, vẫn là lỗi.** Sau khi trình, Chạy thử báo «Chưa có quy trình để chạy thử» vì `trialSources` chỉ đọc bản nháp `nhap,tra-ve`. Task 3 sửa.
- **B9 không còn việc riêng.** Đường phác đã đổi `ReadError('ai-unavailable')` thành câu «Máy AI đang không chạy…» (`app/server/routes/workflow.js`, hàm `stream`). Câu «lỗi của hệ thống» chỉ vì A1 ném TypeError trước khi gọi tới AI. Task 1 khoá điều này bằng test.

Task 4 sửa lại mục 3 của thiết kế cho khớp.

## Global Constraints

- **Header license:** mọi tệp mới bắt đầu bằng header Apache-2.0 đầy đủ của `CLAUDE.md`, mục 2. Không viết chuỗi SPDX nguyên văn ở chỗ khác.
- **Nhánh và PR:**
  - Nhánh `fix/xuong-luong-gay` tạo từ `main`, đi PR, chờ CI, merge commit (`gh pr merge --merge`).
  - Commit theo dạng `fix: …` hoặc `docs: …`, tác giả `toilact`, không có dòng `Co-authored-by` hay dấu vết công cụ AI.
- **CHANGELOG:** thay đổi người dùng thấy được vào `CHANGELOG.md` mục `[Unreleased]` → `### Đã sửa`, trong cùng commit với code.
- **Trước khi commit:** `cd app && npm test` và `cd app && npm run lint` phải qua.

## Review Focus

1. **Thủ tục đã xuất bản rồi sửa:** `bundleParts` vẫn so `draft` với `jsonld` như cũ. Không được coi mọi thủ tục là đã đổi, nếu không «Chưa có thay đổi nào để trình.» sẽ không bao giờ hiện. Task 2, test 2.
2. **Có cả bản đang soạn lẫn bản chờ duyệt cho cùng một loại:** Chạy thử chọn bản đang soạn. Đây là điều test hiện có `trialSources reads the open drafts before the ones in force` đã khoá; Task 3 phải giữ test này xanh.
3. **Có khoá Anthropic trong môi trường test:** test của Task 1 phải xoá `ANTHROPIC_API_KEY` trước khi import, để chắc chắn đi đường Ollama.
4. **Thủ tục chờ duyệt bị trả về:** bản về trạng thái `tra-ve` và Chạy thử đọc nó như bản đang soạn. Hành vi cũ, không cần test mới.
5. **Lãnh đạo Sở chạy thử một gói đang chờ mình duyệt:** sau Task 3 đọc được bản chờ duyệt; đây là mục đích của Task 3, đã có test.

---

### Task 1: Đường phác dùng `agent.sketchChat` khi không được tiêm

**Files:**
- Modify: `app/server/index.js:138` (trong `ctx`, `sketchChat: deps.sketchChat` thành `sketchChat: deps.sketchChat ?? agent.sketchChat`; `agent` đã import ở dòng 29).
- Create: `app/server/routes/workflow.default-chat.test.js`

**Interfaces:**
- Consumes: `buildApp(deps)` từ `app/server/index.js`; `readMessage(code)` từ `app/server/readErrors.js`.
- Produces: không có gì cho task sau.

- [ ] **Step 1: Viết test lỗi trước**

Tệp test riêng, vì `readerChat` đọc biến môi trường lúc import. Trước mọi import động:
- Đặt `process.env.OLLAMA_URL = 'http://127.0.0.1:9'`, một cổng đóng nên kết nối bị từ chối ngay.
- `delete process.env.ANTHROPIC_API_KEY`.

Sau đó `const { buildApp } = await import('../index.js')`.

Dựng app với cùng bộ `deps` như hàm `setup` trong `workflow.test.js` (`logger: false`, `verifyUser`, `bffToken`, `putFile`, `env: {}`, `readerConfig: readerConfig({})`), với hai khác biệt:
- **Không** truyền `sketchChat`.
- `gw` là hàm giả: với đường bắt đầu bằng `/data/workflow_sources?sha256=eq.` thì trả `[{ sha256: H, name: 'qt.docx', lines: [{ n: 1, p: 1, text: 'Bước 1 | Tiếp nhận hồ sơ | | Bộ phận một cửa | 1 giờ' }] }]`; mọi đường khác trả `[]`.

```js
test('without an injected sketchChat the sketch reaches the model and says the AI is down', async (t) => {
  const res = await call('POST', '/api/designer/services/1.000894/workflow/sketch', { body: { prompt: 'Phác quy trình', sources: [H] } })
  assert.equal(res.statusCode, 200)
  const events = ndjson(res.body)
  assert.equal(events[0].t, 'start')
  assert.equal(events[0].provider, 'ollama')
  assert.deepEqual(events.at(-1), { t: 'error', code: 'ai-unavailable', message: readMessage('ai-unavailable') })
})
```

Ghi chú cho test:
- `H` là `'a'.repeat(64)`.
- `call` và `ndjson` viết giống trong `workflow.test.js`: `app.inject` kèm `authorization: Bearer quantri`; mỗi dòng không rỗng của body đem `JSON.parse`.
- `quantri` có vai `chuyen-vien-so` theo `verifyUser`.

- [ ] **Step 2: Chạy test, xác nhận nó đỏ**

Run: `cd app && node --test server/routes/workflow.default-chat.test.js`
Expected: FAIL. Dòng cuối là `{ t: 'error', code: 'reading-failed', … }`, vì `chat` là `undefined` và ném TypeError.

- [ ] **Step 3: Sửa `app/server/index.js:138`** như ghi ở mục Files.

- [ ] **Step 4: Chạy lại test và cả bộ test của workflow**

Run: `cd app && node --test server/routes/workflow.default-chat.test.js server/routes/workflow.test.js`
Expected: PASS hết.

- [ ] **Step 5: Commit**

Thêm vào `CHANGELOG.md`, mục `[Unreleased]`, `### Đã sửa`:

> «Phác quy trình» và việc «Quy trình» của «Phác thủ tục» không còn luôn báo «lỗi của hệ thống»: máy chủ chạy thật đã không truyền hàm gọi mô hình vào đường phác. Khi máy AI tắt, bước Quy trình giờ báo «Máy AI đang không chạy…» như bước Tờ khai.

```bash
git add app/server/index.js app/server/routes/workflow.default-chat.test.js CHANGELOG.md
git commit -m "fix: give the workflow sketch routes the model call when none is injected"
```

### Task 2: Thủ tục chưa từng xuất bản đi vào gói

**Files:**
- Modify: `app/server/bundles.js`, hàm `bundleParts`:
  - Chọn thêm cột `status` từ `services`.
  - Đặt `live['thu-tuc']` là `null` khi `service?.status === 'nhap'`, ngược lại là `service?.jsonld`.
  - Sửa câu chú thích phía trên cho khớp: một thủ tục chưa từng xuất bản thì không có gì đang có hiệu lực.
- Modify: `app/server/bundles.test.js`:
  - Hàm `start` nhận thêm `status` (mặc định `undefined`, giữ nguyên các test cũ) và đặt `state.service.status = status`.

**Interfaces:**
- Consumes: không có.
- Produces: `bundleParts({ gw, token, code })` giữ nguyên chữ ký; phần tử `thu-tuc` có `changed: true` cho thủ tục `status = 'nhap'`.

- [ ] **Step 1: Viết hai test lỗi trước**

```js
test('submitBundle sends the procedure of a code never published, even when its draft equals the row it was created with', async () => {
  const { args, state } = start({ draft: SERVICE, status: 'nhap' })
  await submitBundle({ ...args, user: CV })
  assert.deepEqual(state.drafts.filter((d) => d.status === 'cho-duyet').map((d) => d.kind), ['thu-tuc'])
})

test('checkBundle of a published procedure whose draft equals it still reports nothing changed', async () => {
  const { args } = start({ draft: SERVICE, status: 'xuat-ban' })
  const { parts } = await checkBundle(args)
  assert.deepEqual(parts, [{ kind: 'thu-tuc', changed: false }])
})
```

Nếu `submitBundle` ghi phần `thu-tuc` theo cách khác, sửa câu `assert` thứ nhất theo đường ghi thật trong `submitBundle`. Ý cần giữ: có đúng một phần `thu-tuc` được trình, và không bị lỗi 422 «Chưa có thay đổi nào để trình.».

- [ ] **Step 2: Chạy test, xác nhận test đầu đỏ**

Run: `cd app && node --test server/bundles.test.js`
Expected: test thứ nhất FAIL với `HttpError` 422 «Chưa có thay đổi nào để trình.»; test thứ hai PASS.

- [ ] **Step 3: Sửa `bundleParts`** như ghi ở mục Files.

- [ ] **Step 4: Chạy lại**

Run: `cd app && node --test server/bundles.test.js server/routes/drafts.test.js`
Expected: PASS hết.

- [ ] **Step 5: Commit**

Thêm vào CHANGELOG, `### Đã sửa`:

> Trình gói một thủ tục mới (chưa từng xuất bản) nay gửi cả phần thông tin thủ tục; trước đây hộp xác nhận chỉ ghi «Gồm: quy trình» và Lãnh đạo Sở không thấy tên, lệ phí đã nhập.

```bash
git add app/server/bundles.js app/server/bundles.test.js CHANGELOG.md
git commit -m "fix: count the procedure of a never published code as changed in its bundle"
```

### Task 3: Chạy thử đọc bản đang chờ duyệt khi không có bản đang soạn

**Files:**
- Modify: `app/server/trialRun.js`, hàm `trialSources`:
  - Đọc `drafts` với `status=in.(nhap,tra-ve,cho-duyet)` và `select=kind,status,body`.
  - Với mỗi loại, `draftOf(kind)` lấy bản `nhap` hay `tra-ve` trước, rồi mới tới `cho-duyet`.
  - Sửa chú thích JSDoc cho khớp.
- Test: `app/server/trialRun.test.js`

**Interfaces:**
- Consumes: không có.
- Produces: `trialSources({ gw, token, code })` giữ nguyên chữ ký và hình dạng `{ service, ruleSet, luong, articles }`.

- [ ] **Step 1: Viết test lỗi trước**

Viết cạnh test `trialSources reads the open drafts before the ones in force`, dùng cùng `platform`, `LUONG`, `SERVICE`, `CODE`:

```js
test('trialSources reads the workflow waiting for approval when no draft is open', async () => {
  const waiting = { ...LUONG, steps: LUONG.steps.map((s) => (s.id === 'b1' ? { ...s, title: 'Đang chờ duyệt' } : s)) }
  const p = platform({
    services: [{ code: CODE, jsonld: SERVICE, draft: null }],
    drafts: [{ id: 'd3', kind: 'quy-trinh', ref: CODE, status: 'cho-duyet', body: waiting }],
  })
  const got = await trialSources({ gw: p.gw, token: 'svc', code: CODE })
  assert.deepEqual(got.luong, waiting)
})
```

Nếu `platform` giả không lọc theo `status` của đường `/data/drafts?`, thêm phần lọc đó vào `platform` trước. Không có lọc thì test cũ «open drafts before the ones in force» không chứng minh được gì.

- [ ] **Step 2: Chạy test, xác nhận nó đỏ**

Run: `cd app && node --test server/trialRun.test.js`
Expected: test mới FAIL, vì `got.luong` là `null`.

- [ ] **Step 3: Sửa `trialSources`** như ghi ở mục Files.

- [ ] **Step 4: Chạy lại**

Run: `cd app && node --test server/trialRun.test.js server/routes/trial.test.js`
Expected: PASS hết, kể cả test «open drafts before the ones in force».

- [ ] **Step 5: Commit**

Thêm vào CHANGELOG, `### Đã sửa`:

> Bước «Chạy thử» chạy được quy trình đang chờ Lãnh đạo Sở duyệt, thay vì báo «Chưa có quy trình để chạy thử».

```bash
git add app/server/trialRun.js app/server/trialRun.test.js CHANGELOG.md
git commit -m "fix: let a trial run the workflow that waits for approval"
```

### Task 4: Đính chính thiết kế, kiểm toàn bộ, mở PR

**Files:**
- Modify: `docs/design/2026-11-24-xuong-bang-ra-design.md`:
  - Mục 3, A3 và B9: viết lại theo phần «Đính chính» ở đầu kế hoạch này.
  - Mục 7, R0: chỉ còn A1, A2, A3 vế sau.

- [ ] **Step 1: Sửa thiết kế** như ghi ở mục Files, rồi commit `docs: correct the R0 findings after reading the logs`.

- [ ] **Step 2: Kiểm toàn bộ**

Run: `cd app && npm test && npm run lint`
Expected: mọi test qua, lint không lỗi.

Run: `docker run --rm -v "$PWD":/data fsfe/reuse:latest lint`
Expected: chỉ báo `presentation/` (chưa được git theo dõi), không báo tệp nào trong nhánh. Bản `uvx reuse` trên macOS không có libmagic, đọc sai mã hoá tiếng Việt và báo nhầm nhiều tệp cũ.

- [ ] **Step 3: Kiểm tay trên stack**

Dựng lại app: `docker compose up -d --build app`. Bật host Ollama.

Với vai `chuyenvien.an`, làm lần lượt:
1. «Phác quy trình» ra các bước.
2. Thủ tục mới trình gói: hộp xác nhận ghi «Gồm: thủ tục, quy trình».
3. Sau khi trình, «Chạy thử» chạy được.

Tắt host Ollama rồi phác: bước Quy trình báo «Máy AI đang không chạy…».

- [ ] **Step 4: Đẩy nhánh và mở PR**

```bash
git push -u origin fix/xuong-luong-gay
gh pr create --base main --title "fix: Xưởng sketch, new-procedure bundle and trial of a waiting workflow" --body "<tóm tắt ba lỗi, cách kiểm tay ở bước 3, link thiết kế>"
```

Chờ CI. CI đỏ vì billing GitHub thì báo người dùng, không tự merge.
