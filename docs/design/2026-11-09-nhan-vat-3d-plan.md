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
# Kế hoạch M08 lát 5: Nhân vật 3D

> **Cho agent thực hiện:** dùng superpowers:subagent-driven-development (khuyến nghị) hoặc superpowers:executing-plans, làm từng việc. Các bước dùng ô `- [ ]`.

**Mục tiêu:** một nhân vật đầu và vai dựng bằng `three` trong trang Hỏi đáp, bốn trạng thái, miệng theo giọng đọc, tải trễ, có nút tạm dừng và tắt, tự tắt theo điều kiện.

**Kiến trúc:** logic thuần (quy trạng thái, quyết định hiển thị, khẩu hình, màu, lựa chọn nhớ trên máy) ở `web/lib/character.js`, kiểm bằng `node --test`. Cảnh `three` ở một tệp duy nhất `web/lib/characterScene.js`, chỉ được nạp bằng `import()` từ `web/components/Character.js`. Trang Hỏi đáp nối trạng thái micro, `busy` và trình phát chung vào card nhân vật; `AnalyserNode` gắn vào `player.output` có sẵn, `player.js` không đổi.

**Công nghệ:** `three` 0.187.0 (MIT, đã kiểm `npm view`), React 19, Next.js 16 xuất tĩnh, Web Audio, `node --test`.

**Spec:** [2026-11-09-nhan-vat-3d-design.md](2026-11-09-nhan-vat-3d-design.md). Đọc cả hai.

## Ràng buộc chung

- Nhánh `feat/nhan-vat-3d` từ `main`; PR, CI, merge commit. Commit dạng `<loại>: <mô tả>`, tác giả `toilact`, không dòng `Co-authored-by`, không dấu vết AI.
- Mọi tệp mới có header Apache đầy đủ (CLAUDE.md mục 2), code ngay sau header, không chú thích mô tả tệp.
- `web/` không import `server/` (ESLint).
- Chữ hiện ra: tiếng Việt, không gạch dài, không thuật ngữ kỹ thuật. Chip đúng nguyên văn: "Sẵn sàng", "Đang nghe", "Đang tìm căn cứ", "Đang đọc", "Tạm dừng", "Bấm Đọc to để nghe", "Chạm micro để trò chuyện". Nút: "Tạm dừng nhân vật", "Tiếp tục", "Tắt nhân vật", "Hiện nhân vật".
- Màu nhân vật chỉ từ token: `--character-skin`, `--ink-800`, `--cream-100`, `--brand-500`, `--ink-900`; nền card `--gradient-hero`. Không hex trong mã nhân vật.
- `three` chỉ xuất hiện trong `web/lib/characterScene.js`; tệp đó chỉ được nạp bằng `import()`.
- 30 khung hình/giây tối đa; `setPixelRatio(Math.min(devicePixelRatio, 2))`; nhắm phần tải thêm dưới khoảng 160 KB sau nén (đo, ghi trong PR, không chặn).
- `localStorage` luôn bọc `try/catch`; khoá: `vnegov.character` (`'on'` | `'off'`), `vnegov.voiceUsed` (`'1'`), `vnegov.elderly` (`'1'`, lát người cao tuổi sẽ ghi).
- Mỗi việc chạy `cd app && npm test` và `npm run lint` trước commit.

## Trọng tâm review

1. Trình duyệt chặn âm thanh hoặc ngữ cảnh âm thanh bị treo (iPhone, cuộc gọi đến): miệng phải khép, chip "Bấm Đọc to để nghe", không lỗi console.
2. Tạo ngữ cảnh WebGL thất bại sau khi đã tải `three` (máy cũ, GPU bị chặn): card biến mất hẳn, không có nút, các chức năng khác chạy tiếp.
3. Rời trang hoặc bấm Tắt khi cảnh đang vẽ: dừng vòng lặp, `renderer.dispose()`, ngắt analyser; vào lại trang không rò bộ nhớ, không có hai cảnh.
4. `localStorage` bị chặn (chế độ riêng tư Safari): mọi lựa chọn rơi về mặc định, không ném lỗi.
5. Đổi cỡ màn hình qua mốc 1024px khi nhân vật đang nói: khung vẽ đổi kích thước theo card, không méo, không dựng lại cảnh.

Mục 1, 4 có test ở Việc 1; mục 2, 3, 5 kiểm bằng tay ở Việc 5 (WebGL không chạy trong `node --test`).

---

### Việc 1: Logic thuần của nhân vật

**Tệp:**
- Tạo: `app/web/lib/character.js`
- Test: `app/web/lib/character.test.js`

**Giao diện:**
- Tạo ra:
  - `characterState({ micPhase, busy, playerState })` → `'idle' | 'listening' | 'thinking' | 'speaking'`. `micPhase`: `'idle' | 'starting' | 'listening' | 'sending'`; `playerState`: `null | 'preparing' | 'playing' | 'paused' | 'idle' | 'blocked'`.
  - `chipText({ state, playerState, live })` → chuỗi chip. `live` false nghĩa là đang ở hình tĩnh.
  - `characterView({ speak, webgl, elderly, reducedMotion, choice, voiceUsed })` → `'hidden' | 'button' | 'placeholder' | 'live'`. `webgl`: `true | false | null` (chưa thử); `choice`: `null | 'on' | 'off'`.
  - `rms(samples: Float32Array)` → số không âm.
  - `mouthOpen(level, prev)` → số trong `[0, 1]`, đã làm mượt.
  - `characterColors(style)` → `{ skin, hair, shirt, accent, eyes }`; `style` có `getPropertyValue(name)`.
  - `loadCharacterPrefs()` → `{ choice, voiceUsed, elderly }`; `saveCharacterChoice(choice)`; `markVoiceUsed()`.

- [ ] **Bước 1: Viết test thất bại** trong `character.test.js` (kiểu `autoRead.test.js`, `globalThis.localStorage` giả):

```js
test('mic wins over everything, then speaking, then thinking', () => {
  assert.equal(characterState({ micPhase: 'listening', busy: true, playerState: 'playing' }), 'listening')
  assert.equal(characterState({ micPhase: 'starting', busy: false, playerState: null }), 'listening')
  assert.equal(characterState({ micPhase: 'sending', busy: false, playerState: null }), 'listening')
  assert.equal(characterState({ micPhase: 'idle', busy: true, playerState: 'playing' }), 'speaking')
  assert.equal(characterState({ micPhase: 'idle', busy: true, playerState: null }), 'thinking')
  assert.equal(characterState({ micPhase: 'idle', busy: false, playerState: 'preparing' }), 'thinking')
  for (const s of [null, 'idle', 'paused', 'blocked']) assert.equal(characterState({ micPhase: 'idle', busy: false, playerState: s }), 'idle')
})
test('chip text follows the table of the design', () => {
  assert.equal(chipText({ state: 'idle', playerState: null, live: false }), 'Chạm micro để trò chuyện')
  assert.equal(chipText({ state: 'idle', playerState: 'idle', live: true }), 'Sẵn sàng')
  assert.equal(chipText({ state: 'idle', playerState: 'paused', live: true }), 'Tạm dừng')
  assert.equal(chipText({ state: 'idle', playerState: 'blocked', live: true }), 'Bấm Đọc to để nghe')
  assert.equal(chipText({ state: 'listening', playerState: null, live: true }), 'Đang nghe')
  assert.equal(chipText({ state: 'thinking', playerState: null, live: true }), 'Đang tìm căn cứ')
  assert.equal(chipText({ state: 'speaking', playerState: 'playing', live: true }), 'Đang đọc')
})
test('view: hidden without speech, WebGL or in older-user mode', () => {
  const base = { speak: true, webgl: null, elderly: false, reducedMotion: false, choice: null, voiceUsed: false }
  assert.equal(characterView(base), 'placeholder')
  assert.equal(characterView({ ...base, voiceUsed: true }), 'live')
  assert.equal(characterView({ ...base, speak: false }), 'hidden')
  assert.equal(characterView({ ...base, voiceUsed: true, webgl: false }), 'hidden')
  assert.equal(characterView({ ...base, elderly: true, choice: 'on' }), 'hidden')
  assert.equal(characterView({ ...base, choice: 'off', voiceUsed: true }), 'button')
  assert.equal(characterView({ ...base, reducedMotion: true, voiceUsed: true }), 'button')
  assert.equal(characterView({ ...base, reducedMotion: true, choice: 'on', voiceUsed: true }), 'live')
})
test('the mouth closes in silence and opens with sound', () => {
  assert.equal(rms(new Float32Array(128)), 0)
  let m = 0.8
  for (let i = 0; i < 10; i++) m = mouthOpen(0, m)
  assert.ok(m < 0.02)
  assert.ok(mouthOpen(0.2, 0) > 0)
  assert.ok(mouthOpen(5, 1) <= 1)
})
test('colours come from tokens', () => {
  const style = { getPropertyValue: (n) => ({ '--character-skin': ' #eec3a1', '--ink-800': '#1f2937', '--cream-100': '#f5f5f4', '--brand-500': '#c81e1e', '--ink-900': '#111827' })[n] ?? '' }
  assert.deepEqual(characterColors(style), { skin: '#eec3a1', hair: '#1f2937', shirt: '#f5f5f4', accent: '#c81e1e', eyes: '#111827' })
})
test('prefs survive blocked storage', () => {
  globalThis.localStorage = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.deepEqual(loadCharacterPrefs(), { choice: null, voiceUsed: false, elderly: false })
  assert.doesNotThrow(() => { saveCharacterChoice('off'); markVoiceUsed() })
})
test('prefs are remembered', () => {
  globalThis.localStorage = storage()
  saveCharacterChoice('off'); markVoiceUsed()
  assert.deepEqual(loadCharacterPrefs(), { choice: 'off', voiceUsed: true, elderly: false })
})
```

- [ ] **Bước 2: Chạy, thấy thất bại**

Chạy: `cd app && node --test web/lib/character.test.js`. Mong đợi: FAIL, không tìm thấy `./character.js`.

- [ ] **Bước 3: Viết `app/web/lib/character.js`** với các hàm ở Giao diện. `characterColors` gọi `.trim()` trên mỗi giá trị. `mouthOpen`: đổi `level` thành độ mở mục tiêu có ngưỡng im lặng nhỏ, kẹp về `[0, 1]`, rồi tiến từ `prev` về mục tiêu theo một hệ số cố định mỗi khung hình (người làm chọn ngưỡng và hệ số).

- [ ] **Bước 4: Chạy, thấy đạt**

Chạy: `cd app && npm test`. Mong đợi: PASS toàn bộ.

- [ ] **Bước 5: Commit** `feat: decide the state, view and mouth of the 3D character`

---

### Việc 2: Micro báo pha

**Tệp:**
- Sửa: `app/web/components/MicButton.js` (prop mới, chú thích ở dòng 33)

**Giao diện:**
- Tạo ra: `MicButton({ onText, onStatus, onPhase, disabled })`; `onPhase?(phase)` được gọi mỗi khi `phase` đổi (`'idle' | 'starting' | 'listening' | 'sending'`), kể cả lần đầu với `'idle'`.

- [ ] **Bước 1:** Thêm `useEffect(() => { onPhase?.(phase) }, [phase])` (đọc `onPhase` qua ref để không phụ thuộc danh tính hàm), ghi thêm `onPhase` vào chú thích JSDoc của component.
- [ ] **Bước 2:** `cd app && npm test && npm run lint`. Mong đợi: PASS (không có test component; hành vi kiểm ở Việc 5).
- [ ] **Bước 3: Commit** `feat: let the microphone button tell its phase`

---

### Việc 3: Token DESIGN.md và cảnh three

**Tệp:**
- Sửa: `app/web/app/globals.css` (thêm khối token)
- Sửa: `app/package.json`, `app/package-lock.json` (`three` 0.187.0, ghim đúng)
- Tạo: `app/web/lib/characterScene.js`
- Test: thêm vào `app/web/lib/character.test.js`
- Sửa: `COPYRIGHT.md` (bảng thư viện npm), `README.md` mục "Giấy phép"

**Giao diện:**
- Dùng: `characterColors` (Việc 1).
- Tạo ra: `createCharacter(canvas: HTMLCanvasElement, { colors, level: () => number })` → `{ setState(state), resize(width, height), pause(), resume(), dispose() }`. Ném lỗi nếu không tạo được ngữ cảnh WebGL. `setState` nhận bốn trạng thái của Việc 1. `level()` trả độ mở miệng đã làm mượt trong `[0, 1]`.

- [ ] **Bước 1: Viết test thất bại** (đọc mã nguồn, không cần WebGL):

```js
test('three is reached only through import() of the scene', async () => {
  const { readdir, readFile } = await import('node:fs/promises')
  const roots = ['web/lib', 'web/components', 'web/app']
  // duyệt đệ quy các tệp .js dưới app/, bỏ .next và out
  // khẳng định: chỉ web/lib/characterScene.js có `from 'three'`
  // khẳng định: không tệp nào có `import ... from '...characterScene'` tĩnh
  // khẳng định: web/components/Character.js có `import('../lib/characterScene.js')`
})
```

(Phần thân duyệt tệp do người làm viết; ba khẳng định trên là cố định. Test dùng đường dẫn tính từ `import.meta.url`, không phụ thuộc thư mục chạy.)

- [ ] **Bước 2:** Chạy `cd app && node --test web/lib/character.test.js`. Mong đợi: FAIL (chưa có `characterScene.js`, `Character.js`).
- [ ] **Bước 3:** `cd app && npm install three@0.187.0 --save-exact`.
- [ ] **Bước 4:** Thêm vào `:root` của `globals.css` nguyên khối token mục 3 của `DESIGN.md` (Brand, Text and borders, Secondary backgrounds, Status, Gradients, 3D character, Roles, Shape). Chỉ thêm, không đổi biến cũ (`--brand`, `--surface`…): chuyển cả trang sang token mới là việc của M11.
- [ ] **Bước 5: Viết `characterScene.js`.** Chỉ nhập từng tên cần dùng từ `three` (`WebGLRenderer`, `Scene`, `PerspectiveCamera` hoặc `OrthographicCamera`, `MeshToonMaterial`, vài `*Geometry`, `Group`, `Mesh`, đèn, `DataTexture` cho dải toon 3 bậc). `WebGLRenderer({ canvas, alpha: true, antialias: true })`, nền trong suốt, `setPixelRatio(Math.min(devicePixelRatio, 2))`. Vòng `requestAnimationFrame` bỏ khung khi chưa đủ 1000/30 ms. Hình dáng theo spec mục 3; cử động theo bảng spec mục 5 (miệng chỉ mở khi `speaking`, theo `level()`); chớp mắt và thở ở mọi trạng thái trừ khi `pause()`. `dispose()` huỷ vòng, `geometry.dispose()`, `material.dispose()`, `renderer.dispose()`.
- [ ] **Bước 6:** Thêm dòng `three` vào `COPYRIGHT.md` (tên, `0.187.0`, MIT, "Dựng nhân vật 3D trong trang Hỏi đáp, nạp trễ", `https://github.com/mrdoob/three.js`) và README mục "Giấy phép".
- [ ] **Bước 7:** Test boundary vẫn FAIL vì chưa có `Character.js` (khẳng định thứ ba). Hai khẳng định đầu đạt. Không commit test đỏ: đánh dấu khẳng định thứ ba `test.todo` tạm, bỏ ở Việc 4.
- [ ] **Bước 8:** `cd app && npm test && npm run lint && npm run build`. Mong đợi: PASS, build xong.
- [ ] **Bước 9: Commit** `feat: draw the 3D character with three`

---

### Việc 4: Card nhân vật trong trang Hỏi đáp

**Tệp:**
- Tạo: `app/web/components/Character.js`
- Sửa: `app/web/app/(main)/page.js` (trạng thái micro, đã dùng giọng nói, bố cục, render card)
- Sửa: `app/web/app/globals.css` (bố cục hai cột từ 1024px, dải 132px, card, nút)
- Sửa: `app/web/lib/character.test.js` (bỏ `test.todo` của Việc 3)
- Sửa: `CHANGELOG.md` mục `[Unreleased]` / `### Added`

**Giao diện:**
- Dùng: mọi hàm Việc 1; `onPhase` Việc 2; `createCharacter` Việc 3; `getPlayer().output` (GainNode, có sau `unlock()`).
- Tạo ra: `Character({ speak, voiceUsed, micPhase, busy, playerState, getOutput: () => GainNode | null })`.

- [ ] **Bước 1: `page.js`.**
  - `const [micPhase, setMicPhase] = useState('idle')`, truyền `onPhase={setMicPhase}` cho `MicButton`.
  - `const [voiceUsed, setVoiceUsed] = useState(false)`; khi mount đọc `loadCharacterPrefs().voiceUsed`. Một hàm `useVoice()` gọi `markVoiceUsed()` và `setVoiceUsed(true)`; gọi nó trong `onClickCapture` của micro và đầu `startReading` (bao cả Đọc to và tự đọc).
  - Bọc hero, `.chat` và form trong `<div className="ask-layout">` gồm cột chính và `<Character … />`; `playerState={reading?.state ?? null}`, `getOutput={() => player.current?.output ?? null}`.
- [ ] **Bước 2: `Character.js`** (`'use client'`).
  - Tính `view = characterView({ speak, webgl, elderly, reducedMotion, choice, voiceUsed })`; `reducedMotion` từ `matchMedia('(prefers-reduced-motion: reduce)')` có lắng nghe đổi; `choice`, `elderly` từ `loadCharacterPrefs()` lúc mount.
  - `'hidden'` → `null`. `'button'` → nút "Hiện nhân vật" (bấm: `saveCharacterChoice('on')`). `'placeholder'` → `.card` với hình tĩnh CSS (`.character-still`, tròn, `--character-skin`) và chip `chipText({ …, live: false })`. `'live'` → cùng card, khung `<canvas aria-hidden="true">` cùng kích thước hình tĩnh.
  - Khi `'live'`: nếu lần này là do lựa chọn nhớ từ lần trước (voiceUsed có từ lúc mount), nạp trong `requestIdleCallback` (dự phòng `setTimeout(…, 1)`); nếu do vừa dùng giọng nói, nạp ngay. `const { createCharacter } = await import('../lib/characterScene.js')`. Lỗi tạo cảnh → `setWebgl(false)`.
  - Analyser: lần đầu `getOutput()` khác `null`, `const a = out.context.createAnalyser(); out.connect(a)`; mỗi khung `level` đọc `getFloatTimeDomainData` → `rms` → `mouthOpen`; khi trạng thái không phải `speaking` trả 0. Gỡ: `out.disconnect(a)`.
  - `IntersectionObserver` và `visibilitychange` gọi `pause()` / `resume()` của cảnh; `ResizeObserver` gọi `resize`. Nút "Tạm dừng nhân vật" / "Tiếp tục" (`aria-pressed`) và "Tắt nhân vật" (`saveCharacterChoice('off')`, `dispose()`).
  - Chip là `<span className="chip">`, không `aria-live`.
  - Unmount: `dispose()`, gỡ analyser, gỡ mọi observer.
- [ ] **Bước 3: CSS** trong `globals.css`, chỉ dùng token: `.ask-layout` một cột; `@media (min-width: 1024px)` thành hai cột, card `position: sticky; top: …`. Dưới 1024px card là dải cao 132px `position: sticky; bottom: …` ngay trên form. `.character-card` nền `--gradient-hero`, `--radius-card`; khung vẽ và `.character-still` cùng kích thước cố định; hình 3D hiện mờ dần một lần (`reveal` của DESIGN.md mục 7), tắt khi `prefers-reduced-motion`.
- [ ] **Bước 4:** Bỏ `test.todo` của khẳng định thứ ba ở Việc 3. `cd app && npm test && npm run lint && npm run build`. Mong đợi: PASS.
- [ ] **Bước 5:** CHANGELOG `[Unreleased]` / `### Added`: một dòng tiếng Việt mô tả nhân vật (M08 lát 5), nơi nó hiện, khi nào tải, cách tắt, các điều kiện tự tắt.
- [ ] **Bước 6: Commit** `feat: show the 3D character beside the answers`

---

### Việc 5: Kiểm và mở PR

- [ ] **Bước 1:** `cd app && npm test`, `npm run lint`, `uvx --from 'reuse[charset-normalizer]' reuse lint` (bản `reuse` mới ở máy đang báo nhầm 3 tệp cũ; CI là nơi quyết định).
- [ ] **Bước 2: Đo cỡ.** `cd app && npm run build`, tìm chunk chứa `characterScene` trong `web/out/_next/static/chunks/`, đo `gzip -c <tệp> | wc -c`. Ghi số vào mô tả PR.
- [ ] **Bước 3: Kiểm bằng tay ở máy** (`docker compose up -d`, trang `http://localhost:…`): 390px và 1280px; bốn trạng thái; tạm dừng đọc; chặn âm thanh; bật giảm chuyển động (DevTools); `localStorage` bị chặn; tắt rồi hiện lại; đổi cỡ qua 1024px khi đang nói; rời trang rồi vào lại (DevTools Memory không còn cảnh cũ); ép WebGL lỗi (`chrome://flags` hoặc trình duyệt tắt WebGL) thì card biến mất. Đi qua checklist DESIGN.md.
- [ ] **Bước 4:** `git push -u origin feat/nhan-vat-3d`, `gh pr create` (tiêu đề `feat: show a 3D character that reads answers aloud (M08 lát 5)`, mô tả: tóm tắt, số đo cỡ, danh sách đã kiểm tay, phần chưa kiểm). Chờ CI xanh. Người dùng merge.
- [ ] **Bước 5:** Sau khi người dùng merge và đưa lên `prod`: kiểm trên `https://olp.hutech.online:8443/` bằng iPhone Safari và một điện thoại Android tầm trung; ghi kết quả vào PR.
