# แกลเลอรีแสดง 3D ในการ์ด (Inline 3D Preview) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ให้การ์ดทุกใบในแกลเลอรี `index.html` แสดงโมเดล 3D สด ๆ ในตัว โหลดอัตโนมัติ หมุนโชว์ และลากหมุนได้ โดยไม่ต้องกดเปิดตัวดูเต็มก่อน

**Architecture:** ใช้ WebGLRenderer ตัวเดียว (canvas ปิดนอกจอ) เรนเดอร์ทีละ preview แล้ว `drawImage` ลง `<canvas>` 2D ของการ์ดแต่ละใบ แต่ละ preview มี PerspectiveCamera + OrbitControls ของตัวเอง (ปิด zoom/pan, `touch-action: pan-y`) และใช้ `IntersectionObserver` + rAF ลูปเดียวที่ข้ามการเรนเดอร์เมื่อไม่มีอะไรเปลี่ยน/พ้นจอ/เปิด modal ส่วนคำนวณกล้อง/ตรวจ mesh/จัดรูปแบบตัวเลขแยกเป็น `js/stl-utils.js` ที่ไม่ import Three เพื่อทดสอบด้วย `node --test` และใช้ร่วมกับ `js/viewer.js` ผ่าน `js/stl-scene.js`

**Tech Stack:** Vanilla HTML/CSS/JS ES modules, Three.js 0.170.0 (jsDelivr import map) + STLLoader + OrbitControls, `node --test`

**Spec:** `docs/superpowers/specs/2026-12-20-gallery-inline-3d-design.md`

## Global Constraints

- Thai UI, dark slate theme; ทุกข้อความใหม่เป็นภาษาไทย
- ห้ามระบุหน่วยเป็น mm — ใช้ `หน่วย (ตามไฟล์)` เท่านั้น
- Relative paths ทั้งหมด ต้องทำงานใต้ `/model/` (GitHub Pages subpath)
- ไม่มี build step, ไม่เพิ่ม dependency นอกจาก Three.js 0.170.0 (import map เดิม) + Google Fonts เดิม
- `downloads.html` ต้องไม่ import Three.js / preview
- ข้อมูล manifest ทั้งหมดแสดงผ่าน `textContent` (ห้าม `innerHTML`)
- `node --test` ต้องผ่านทุกเทสต์ก่อน commit/push
- `prefers-reduced-motion: reduce` → auto-rotate ปิดเป็นค่าเริ่มต้นทั้ง preview และ modal

## Review Focus

- ไฟล์ ASCII STL เสีย/ถูกตัดจนไม่มี facet (0 vertex) → ต้องแสดงข้อความ error ไทย ไม่ใช่จอเปล่า/`0 × 0 × 0`
- โมเดลสเกลเล็กมาก (radius < 0.005 หน่วย, เช่น export หน่วยเมตร) → near plane ต้องไม่ตัดโมเดล และขนาดต้องไม่แสดง `0 × 0 × 0`
- การ์ดที่ยังไม่ถึงจอ/เลื่อนผ่านไปไกล/ถูกค้นหาซ่อน/เปิด modal อยู่ → ต้องไม่เรนเดอร์หรือยิงโหลด STL ซ้ำโดยไม่จำเป็น
- ปัดขึ้น–ลงบนเวท 3D บนมือถือ → ต้องเลื่อนหน้าเว็บได้ ไม่ถูก OrbitControls ล็อก
- ไฟล์ที่มีอักขระ `# ? %` ใน path → ต้องถูกปฏิเสธตอน validate ไม่ใช่ผ่านแล้ว 404 เงียบ ๆ

---

### Task 1: Pure helpers `js/stl-utils.js`

**Files:**
- Create: `js/stl-utils.js`
- Test: `tests/stl-utils.test.js`

**Interfaces:**
- Produces:
  - `formatDimension(value) -> string` — `—` ถ้าไม่ finite; `0` → `'0'`; |v| ≥ 100 → ทศนิยม ≤ 1; 1 ≤ |v| < 100 → ทศนิยม ≤ 2; |v| < 1 → 3 significant digits
  - `formatStats(triangles, size: {x,y,z}) -> string` — `` `${N} สามเหลี่ยม · ${x} × ${y} × ${z} หน่วย (ตามไฟล์)` `` (عددสามเหลี่ยมมี comma)
  - `computeCameraFit(radius, fovDeg) -> { distance, near, far, minDistance, maxDistance }` — radius ที่ไม่ finite หรือ ≤ 0 ใช้ 1e-6; `distance = radius / sin(fov/2) * 1.12`; `near = max(distance/100, 1e-6)`; `far = max(distance*20, near*100)`; `minDistance = max(radius*0.45, near*2)`; `maxDistance = radius*9`
  - `isUsableMesh({ vertexCount, boxSize, radius }) -> boolean` — vertexCount ≥ 3, radius finite > 0, boxSize (array 3 หรือ `{x,y,z}`) finite ≥ 0 และมีอย่างน้อย 1 ค่า > 0

- [ ] **Step 1: Write failing tests** in `tests/stl-utils.test.js` covering: `formatDimension(247.24) === '247.2'`, `formatDimension(20) === '20'`, `formatDimension(8.6) === '8.6'`, `formatDimension(12.34) === '12.34'`, `formatDimension(0.005) === '0.005'`, `formatDimension(-0.005) === '-0.005'`, `formatDimension(Number.NaN) === '—'`; `formatStats(3508, {x:247.2,y:8.6,z:145.4}) === '3,508 สามเหลี่ยม · 247.2 × 8.6 × 145.4 หน่วย (ตามไฟล์)'`; normal fit math (distance, near = distance/100, far = distance*20, minDistance 4.5, maxDistance 90 for radius 10 / fov 42); tiny radius 0.001 → `near > 0 && near < 0.01`, `minDistance > near`, `minDistance >= near*2`; radius 0 → finite positive; `isUsableMesh` valid true, zero-vertex/zero-radius false, NaN false, object boxSize true.
- [ ] **Step 2: Run `node --test tests/stl-utils.test.js`** — expect FAIL (module not found).
- [ ] **Step 3: Implement `js/stl-utils.js`** with `Intl.NumberFormat('en-US', ...)` formatters and the formulas above (no Three.js import).
- [ ] **Step 4: Run `node --test`** — all pass.
- [ ] **Step 5: Commit** `feat: add testable STL formatting and camera helpers`.

---

### Task 2: `js/data.js` review fixes

**Files:**
- Modify: `js/data.js` (`isSafeRelativePath`, `formatBytes`)
- Test: `tests/data.test.js`

**Interfaces:**
- `isSafeRelativePath` additionally rejects paths containing `#`, `?`, or `%` (file/cover entry gets skipped/dropped with existing warnings)
- `formatBytes` promotes units when rounding reaches 1024 (no `1,024 KB` / `1024 B`)

- [ ] **Step 1: Add failing tests** in `tests/data.test.js`: URL-reserved chars test (models `models/a#b.stl`, `models/a?b.stl`, `models/a%20b.stl` skipped; `models/a b.stl` + `covers/a b.jpg` kept); leap-day test (`date: '2026-02-29'` dropped, `'2024-02-29'` kept, 1 warning); combined `filterModels(models, { query: 'gear', tag: 'บ้าน' })` returns `[]`; formatBytes: `formatBytes(1023.6) === '1 KB'`, `formatBytes(1023.4) === '1023 B'`, `formatBytes(1024 * 1024 - 1) === '1 MB'`, `formatBytes(1024 ** 3 - 1) === '1 GB'`.
- [ ] **Step 2: Run `node --test tests/data.test.js`** — expect FAIL.
- [ ] **Step 3: Implement** `URL_RESERVED_PATTERN = /[#?%]/` check in `isSafeRelativePath`; rewrite `formatBytes` rounding to compute numeric rounded value (`B`: `Math.round`, อื่น ๆ: 1 ทศนิยม), promote then format.
- [ ] **Step 4: Run `node --test`** — all pass.
- [ ] **Step 5: Commit** `fix: reject URL-reserved paths and carry rounded byte units`.

---

### Task 3: Shared Three helpers `js/stl-scene.js` + viewer fixes

**Files:**
- Create: `js/stl-scene.js`
- Modify: `js/viewer.js`, `index.html` (viewer ARIA only)

**Interfaces:**
- `prepareStlGeometry(buffer) -> { geometry, triangles, size: {x,y,z}, radius }` — parse ด้วย `STLLoader`, `rotateX(-Math.PI/2)`, จัดกึ่งกลาง, compute boundingBox/boundingSphere, ตรวจด้วย `isUsableMesh`; ถ้าไม่ผ่าน `geometry.dispose()` แล้ว throw `new Error('ไฟล์ STL นี้ไม่มีรูปทรงที่อ่านได้ (อาจเสียหายหรือไม่สมบูรณ์)')`
- `addStudioLights(scene)` — HemisphereLight + 3 DirectionalLight ชุดเดิมเป๊ะ (`0xdbeafe/0x0b0f14 1.0`, `0xffffff 2.2 @(5,8,6)`, `0x2dd4bf 0.85 @(-6,-2,-4)`, `0x93c5fd 0.9 @(-4,5,-6)`)
- `createModelMaterial() -> THREE.MeshStandardMaterial` (`color 0xd7e0ea, metalness 0.15, roughness 0.55`)
- `createGroundGrid(radius, minY)` — GridHelper ชุดเดิม (`size = max(radius*3.2, 1)`, 20 divisions, `0x2dd4bf/0x3b4a5e`, transparent opacity 0.32, depthWrite false, `position.y = minY - radius*0.02`)
- Viewer ใช้ `prepareStlGeometry`, `addStudioLights`, `createModelMaterial`, `createGroundGrid`, `computeCameraFit`, `formatStats`; `controls.autoRotate` เริ่มต้น = `!prefersReducedMotion()` และ `loadModel` ตั้ง `setAutoRotate(!prefersReducedMotion())`

- [ ] **Step 1:** Create `js/stl-scene.js` with the four exports.
- [ ] **Step 2:** Update `js/viewer.js`: remove local `formatDimension`/`buildGrid`/light/material blocks; `loadModel` ใช้ `prepareStlGeometry(buffer)` (throw ใน try เดิม → `showError` แสดง error ไทยพร้อมปุ่มดาวน์โหลด), `fitCamera(radius)` ใช้ `computeCameraFit(radius, camera.fov)` ตั้ง `near/far/position/minDistance/maxDistance/maxPolarAngle` เหมือนเดิม, stats ใช้ `formatStats(triangles, size)`; เพิ่ม `prefersReducedMotion()` helper และใช้เป็นค่าเริ่มต้น autoRotate ทั้งตอนสร้าง controls และต้น `loadModel`. ลบตัวแปร/ฟังก์ชันที่ไม่ได้ใช้.
- [ ] **Step 3:** In `index.html`: `#viewer-error` เพิ่ม `role="alert"`; `.viewer-toolbar` เปลี่ยน `role="toolbar"` เป็น `role="group"`.
- [ ] **Step 4:** Run `node --test` — pass. เปิด `http://localhost:4173/` เช็ก modal ยังทำงาน (เปิด ARMOR 01, stats `3,508 สามเหลี่ยม · 247.2 × 8.6 × 145.4 หน่วย (ตามไฟล์)`, ปุ่มหมุนอัตโนมัติตรงกับ reduced-motion, console ไม่มี error ใหม่).
- [ ] **Step 5: Commit** `refactor: share STL scene helpers and validate viewer meshes`.

---

### Task 4: Inline 3D preview (core)

**Files:**
- Create: `js/preview.js`
- Modify: `index.html` (card template + imports? ไม่มี import ใหม่ — gallery dynamic import), `js/gallery.js`, `css/style.css`

**Interfaces:**
- `createPreviewManager({ gallery }) -> { sync(), pause(), resume() }` — throw ถ้าสร้าง WebGLRenderer ไม่ได้
- การ์ด DOM contract (จาก template): `article.card[data-model-id] > div.card-media` ภายในมี `canvas.card-canvas[hidden]`, `img.card-cover[hidden?]`, `span.card-placeholder`, `div.preview-status` (`span.spinner.preview-spinner`, `span.preview-status-text`, `div.preview-progress > div.preview-progress-bar`), `p.css.preview-fallback[hidden]`; ใน `.card-body` มี `p.card-stats[hidden]`, ปุ่ม `button.card-view` ("ขยาย", aria-label `ดู {name} แบบเต็ม`)
- Preview manager ทำงานกับทุก `.card[data-model-id]` ที่ `sync()` เห็น (อ่าน `data-model-id`, `data-file` จาก card dataset หรือจาก element ที่ gallery เก็บได้ — ใช้ `card.dataset.file` และ `card.dataset.modelName` เป็นตัวรับข้อมูล ไม่ต้องอ่าน manifest ซ้ำ)

**Preview manager requirements:**
- สร้างครั้งเดียว: `new THREE.WebGLRenderer({ antialias: true, alpha: true })`, `setPixelRatio(1)`, tone mapping ACESFilmic exposure 1, `scene` เดียว + `addStudioLights(scene)` + `createModelMaterial()`; append `renderer.domElement` ลง `document.body` แบบ offscreen (`class="preview-renderer"`, `aria-hidden="true"`, `position:fixed;left:-10000px;top:0;width:1px;height:1px;opacity:0;pointer-events:none`; ห้าม `hidden`/`display:none`)
- ต่อการ์ด (สร้างเมื่อ `sync()` เจอการ์ดใหม่, เก็บใน `Map` keyed by stage): canvas 2D ctx, `PerspectiveCamera(42, 1, 0.1, 1000)`, `OrbitControls(camera, canvas)` โดย `enableZoom = false`, `enablePan = false`, `enableDamping = true`, `dampingFactor = 0.08`, `rotateSpeed = 0.9`, `autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches`, `autoRotateSpeed = 1.2`; หลังสร้าง controls ตั้ง `canvas.style.touchAction = 'pan-y'`; `controls.addEventListener('change', () => { entry.needsRender = true; })`
- `IntersectionObserver` (`rootMargin: '200px 0px'`): เข้าใกล้จอ → `active = true`, เริ่ม `startLoad(entry)` ถ้ายังไม่เคยโหลด/ไม่ได้กำลังโหลด, `needsRender = true`, เรียก `schedule()`; ออกนอกจอ → `active = false`, `entry.failed = false` (ให้ลองใหม่ได้เมื่อกลับมา), abort fetch ที่ค้าง (`entry.controller?.abort()`)
- `startLoad(entry)`: streaming fetch `entry.file` พร้อม progress (`กำลังโหลด 3D… ${percent}%` หรือ `… ${formatBytes(received)}` แบบ `is-indeterminate`) → `prepareStlGeometry(buffer)` → สร้าง `mesh = new THREE.Mesh(geometry, material)` (visible=false) + `grid = createGroundGrid(radius, geometry.boundingBox.min.y)` (visible=false) ใส่ scene; ตั้งกล้อง/controls ด้วย `computeCameraFit(radius, camera.fov)` (ทิศทาง `(0.85, 0.58, 1.1)` normalize, `maxPolarAngle = Math.PI * 0.96`, `controls.update()`); `entry.statsEl.textContent = formatStats(triangles, size)`; แสดง canvas (`canvas.hidden = false`), ซ่อน cover/placeholder/status/fallback, `statsEl.hidden = false`, `card.classList.add('has-3d')`, `needsRender = true`, `schedule()`
- ล้มเหลว (ไม่ใช่ AbortError): `console.error(error)`; ซ่อน canvas/status/stats; แสดง cover ถ้ามี `cover` (หรือ placeholder ถ้าไม่มี) + `fallback.hidden = false`; `failed = true`; `card.classList.remove('has-3d')`
- rAF ลูปเดียว (`tick`): ถ้า paused/`document.body.classList.contains('viewer-open')` → หยุดลูป (ไม่ schedule ต่อ) จนกว่า `resume()`; ต่อ entry ที่ `active && loaded`: `if (entry.controls.update()) entry.needsRender = true;` แล้วถ้า `needsRender` → คำนวณ `pxW/pxH = round(clientWidth/clientHeight * min(devicePixelRatio, 2))`; ถ้า canvas.width/height ไม่ตรงให้ตั้งใหม่ (จะล้างภาพ → `needsRender = true`); aspect กล้อง = pxW/pxH; `renderer.setSize(pxW, pxH, false)` เฉพาะเมื่อขนาด renderer ไม่ตรง; สลับ `visible` ของ mesh/grid ให้เหลือเฉพาะ entry ปัจจุบัน; `renderer.render(scene, entry.camera)`; `ctx.clearRect` + `ctx.drawImage(renderer.domElement, 0, 0, pxW, pxH)` ทันทีในเฟรมเดียวกัน; `needsRender = false`. `schedule()` หยุดเมื่อ paused, ไม่มี entry ที่ active+loaded หรือมี rAF ค้างอยู่; `tick()` ไม่ schedule ต่อเมื่อไม่มี entry ที่กล้องขยับ (`controls.update()` คืน false และไม่ได้ autoRotate) แล้วเริ่มใหม่จาก event (`change`, IO active, resize, โหลดเสร็จ, `resume()`)
- `sync()` สแกน `gallery.querySelectorAll('.card-media')` ที่ยังไม่เคยลงทะเบียน → สร้าง entry + observe; ถ้า entry ไม่มี `data-model-id`/`data-file` ให้ข้าม; การ์ดที่เคยถูกถอดออกแล้วใส่กลับให้ `unobserve`/`observe` ใหม่
- เปิด modal (`body.viewer-open`): `openViewer` เรียก `pause()` → ยกเลิก rAF (`cancelAnimationFrame`) และ abort fetch ที่ยังโหลดไม่เสร็จ (เก็บ geometry ที่โหลดเสร็จแล้วไว้), ไม่เริ่มโหลด/วาดใหม่ระหว่างเปิด; ปิด modal: `closeViewer` เรียก `resume()` → เริ่มโหลด/วาดต่อเฉพาะการ์ด active; ถ้า manager ถูกสร้างขณะ `body.viewer-open` (deep link `?model=`) ให้เริ่มแบบ paused; rAF หยุดเองเมื่อไม่มีอะไรขยับ (ไม่หมุน/ไม่ลาก/ไม่ resize) แล้วเริ่มใหม่จาก event

**Gallery/card changes:**
- `createCard(model)` สร้างครั้งเดียวและเก็บใน `cardCache = new Map()` (`card.dataset.modelId = model.id`, `card.dataset.file = model.file`, `card.dataset.modelName = model.name`); `render()` ใช้การ์ดเดิมจาก cache เรียงตามผล filter ผ่าน `elements.gallery.replaceChildren(fragment)` แล้วเรียก `previewManager?.sync()`; ลบ logic สร้างการ์ดใหม่ทุกครั้ง
- `.card-media` เป็น `div` (ไม่ใช่ `<a>`): คลิก/แตะที่ไม่ใช่การลาก (pointermove ระยะ > 6px นับเป็นลาก, reset บน pointerdown/pointercancel) → `openViewer(model, viewButton)`; ปุ่ม `.card-view` ข้อความ "ขยาย" + ไอคอนขยาย เปิด modal; `.card-download` เหมือนเดิม
- cover error handler แสดง placeholder เฉพาะเมื่อการ์ดยังไม่มี `.has-3d` (กัน placeholder ทับ preview ที่โหลดเสร็จก่อนรูปปก error จะมา); เมื่อ `previewFailed` การ์ด cached ที่แสดงอยู่ต้องแสดง fallback ด้วย
- preview โหลดแบบ lazy: `ensurePreview()` เรียกหลัง `render()` ครั้งแรกเมื่อ `state.models.length > 0`; `import('./preview.js')` แล้วสร้าง manager + `sync()`; ถ้า import/สร้างพัง → `previewFailed = true`, `console.warn`, ทุกการ์ดที่แสดงอยู่ การ์ด cached ที่แสดงภายหลัง และการ์ดที่จะสร้างใหม่แสดง fallback (canvas/status hidden, fallback แสดง, ไม่มี `has-3d`)
- `openViewer` เรียก `previewManager?.pause()` ก่อนแสดง modal และ `closeViewer` เรียก `previewManager?.resume()` หลังซ่อน; focus trap/`?model=` เดิมคงอยู่

**CSS:**
- `.card-media` เป็น positioned stage พื้นหลัง `radial-gradient(circle at 50% 38%, #172433 0%, #0a1018 74%)`, `touch-action: pan-y`; `.card-cover` เป็น absolute inset 0 เต็มพื้นที่; `.card-canvas` absolute inset 0 width/height 100% display block
- `.card.has-3d .card-media { cursor: grab }`, `:active { cursor: grabbing }`; `@media (hover: none)` ไม่ต้องเปลี่ยน
- `.preview-status` overlay กึ่งกลาง (spinner 24px, ข้อความ 0.8rem, progress bar 3px reuse animation `viewer-indeterminate`), `pointer-events: none`; `.preview-progress-bar` + `.is-indeterminate`
- `.preview-fallback` pill ล่างกลาง โทนแดง (`#fecaca`, border `rgba(248,113,113,.35)`), `pointer-events: none`
- `.card-stats` ตัวเล็กสี `var(--faint)` tabular-nums 0.74rem
- `@media (prefers-reduced-motion: reduce)` ไม่ต้องเพิ่ม (กลไก JS ปิด autoRotate อยู่แล้ว)

- [ ] **Step 1:** เขียน `js/preview.js` ตามข้อกำหนดข้างบน
- [ ] **Step 2:** แก้ `index.html` (card template: stage/canvas/status/fallback/stats + ปุ่ม "ขยาย") และ `js/gallery.js` (persistent cards, preview import, click/drag, fallback)
- [ ] **Step 3:** เพิ่ม CSS ที่เกี่ยวข้องใน `css/style.css`
- [ ] **Step 4:** `node --test` — ผ่านทั้งหมด
- [ ] **Step 5:** ตรวจบนเบราว์เซอร์ที่ `http://localhost:4173/` (เดสก์ท็อป): การ์ด 4 ใบแสดง 3D หมุนเองโดยไม่ต้องคลิก (เทียบ screenshot สองเวลาต่างกัน), stats ถูกต้อง, ลากบนการ์ดแล้วหมุน (ไม่เปิด modal), คลิกไม่ลากเปิด modal + focus กลับ, ปุ่ม "ขยาย" เปิด modal, ค้นหา/แท็ก/ล้างตัวกรองทำงานและไม่ยิงโหลด STL ซ้ำ (เช็ก network), `.preview-renderer` มี 1 ตัว, console ไม่มี error ใหม่; ตรวจ 390px ผ่าน iframe harness: การ์ดคอลัมน์เดียว เวท 4:3 พอดี, `touch-action` เป็น `pan-y`, ปัดแนวนอนหมุนได้
- [ ] **Step 6: Commit** `feat: show live interactive 3D previews on gallery cards`.

---

### Task 5: Remaining review fixes + README

**Files:**
- Modify: `downloads.html` (`#downloads` div → `<section aria-label="รายการไฟล์ STL">`), `README.md`

- [ ] **Step 1:** แก้ `downloads.html` เป็น section; `node --test`; ตรวจ `downloads.html` ยังแสดงรายการได้ (browser reload).
- [ ] **Step 2:** อัปเดต README: เพิ่ม `js/preview.js`, `js/stl-scene.js`, `js/stl-utils.js` ในโครงสร้าง; อธิบาย inline 3D preview (โหลดอัตโนมัติเมื่อเลื่อนถึง, ลากหมุน/ปัดแนวนอน, ปุ่ม "ขยาย" เปิดตัวดูเต็ม, ใช้ WebGL ตัวเดียว, fallback "แสดง 3D ไม่ได้", reduced-motion, หน้า Downloads ไม่เปลี่ยน); แก้แถว cache เป็น ~10 นาที (deploy + CDN); เพิ่มแถวแก้ปัญหา "การ์ดขึ้น แสดง 3D ไม่ได้"; แก้หัวข้อเปลี่ยนสีเน้นให้ตรงความจริง (ตัวแปร `--accent`/`--accent-strong` + tint rgba และสีใน `js/stl-scene.js`); ตรวจไม่มีข้อความ "ดู 3D" ของการ์ดแกลเลอรีที่คลาดเคลื่อน (หน้า Downloads ยังใช้ "ดู 3D" ได้)
- [ ] **Step 3: Commit** `docs: update README for inline 3D gallery previews and review fixes`.

---

### Task 6: End-to-end failure/perf checks, push, live verify

**Files:** ไม่มีไฟล์ถาวรใหม่ (ไฟล์ทดสอบชั่วคราวใน temp เท่านั้น)

- [ ] **Step 1:** ตรวจ failure states โดยสร้างไฟล์ชั่วคราว/แก้ manifest ชั่วคราว (backup ก่อนทุกครั้ง, คืนค่าหลังทดสอบ): (a) model ชี้ไป STL ที่หาย → การ์ดแสดง placeholder + "แสดง 3D ไม่ได้", ปุ่มขยายเปิด modal แสดง error + ดาวน์โหลด; (b) ASCII STL เสีย (header `solid` แต่ไม่มี facet, ≥84 bytes) → ทั้งการ์ดและ modal แสดง error ไทย (ไม่จอเปล่า/ไม่ `0 × 0 × 0`); (c) binary STL สเกลจิ๋ว (ลูกบาศก์ขนาด 0.004 หน่วย) → การ์ด/modal เรนเดอร์ได้ ขนาดไม่เป็น `0 × 0 × 0`; (d) reduced motion (emulate media) → autoRotate ปิดทั้งการ์ดและ modal (`aria-pressed="false"`)
- [ ] **Step 2:** ตรวจ performance เบา ๆ: การ์ดที่อยู่นอกจอไม่เริ่มโหลดจนเลื่อนถึง; เปิด modal แล้ว `.preview-renderer` ไม่ถูกวาดซ้ำ (ตรวจจาก `needsRender`/pixel หรือข้ามถ้าพิสูจน์จากโค้ด+network) — อย่างน้อยเช็ก network ว่าไม่มีการโหลด STL ซ้ำระหว่างกรอง/ค้นหา
- [ ] **Step 3:** `node --test` ผ่านทั้งหมด; `git status` สะอาด (ไม่มีไฟล์ทดสอบค้าง)
- [ ] **Step 4:** `git push origin main`; รอ Pages build ของ commit HEAD; ตรวจเว็บจริง `https://nuttaylove4321.github.io/model/` (การ์ด 4 ใบเป็น 3D, ปุ่ม "ขยาย", stats, downloads 4 แถว, ไม่มี request error) ด้วยเบราว์เซอร์ + screenshot; รายงานผู้ใช้เป็นภาษาไทย

---

## Self-Review

- Spec coverage: inline 3D + drag + click-expand + stats + progress + lazy/pause + single context + fallback + reduced-motion (Tasks 3–4); reviewer Important 3 ข้อ (Tasks 1/3/4); reviewer minor ที่เลือก (Tasks 2, 3, 5); README (Task 5); verification/live (Task 6). ครบ.
- Interfaces: `createPreviewManager({ gallery }) -> { sync() }`, DOM classes และ `data-*` ตรงกันระหว่าง Task 4 กับ `js/preview.js`; `stl-utils`/`stl-scene` signature ตรงกับ Task 3–4.
- ไม่มี step ที่กำกวมเรื่องชื่อ/ค่าคงที่; งานทดสอบเบราว์เซอร์ระบุ URL และเกณฑ์ผ่านชัดเจน
