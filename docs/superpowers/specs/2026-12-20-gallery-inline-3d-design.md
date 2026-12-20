# แกลเลอรีแสดง 3D ในการ์ด (Inline 3D Preview) — Design

วันที่: 2026-12-20
สถานะ: รออนุมัติ

## ความตั้งใจและเหตุผล

เจ้าของเว็บอยากเห็นโมเดล 3D ในหน้ารายการ (แกลเลอรี `index.html`) ทันทีโดยไม่ต้องกด "ดู 3D" เปิดหน้าต่างก่อน ปัจจุบันการ์ดแสดงเพียงรูปปก/ตัวอักษรย่อ ต้องคลิกถึงจะเห็นโมเดลจริง

## เป้าหมาย

- การ์ดทุกใบในแกลเลอรีแสดงโมเดล 3D จริงในช่องสื่อ (4:3 เดิม) โหลดอัตโนมัติเมื่อเลื่อนเข้ามาใกล้จอ และหมุนโชว์ช้า ๆ
- ลากในกา์ดเพื่อหมุนดูได้ (เมาส์ และปัดแนวนอนบนจอสัมผัส) โดยปัดขึ้น–ลงยังเลื่อนหน้าเว็บได้ตามปกติ
- แสดงจำนวนสามเหลี่ยมและขนาดใต้เวท: `N สามเหลี่ยม · ก × ส × ล หน่วย (ตามไฟล์)` (ไม่ระบุ mm)
- ปุ่มหลักของการ์ดเปลี่ยนจาก "ดู 3D" เป็น **"ขยาย"** เปิดตัวดูเต็ม (modal เดิม: ซูม/แพน, โครงลวด, รีเซ็ต, หมุนอัตโนมัติ, เต็มจอ, progress, ดาวน์โหลด, โฟกัส/ Esc / `?model=`) — คลิกที่เวท (โดยไม่ลาก) ก็เปิด modal เช่นกัน
- ใช้ WebGL context เดียวสำหรับ preview ทุกใบในหน้า (modal มี context ของตัวเองเฉพาะตอนเปิด) รองรับโมเดลเยอะบนมือถือ
- โหลดแบบ lazy + หยุด render เมื่อพ้นจอ / แท็บซ่อน / เปิด modal / ไม่มีอะไรขยับ — render เฉพาะเมื่อจำเป็น
- แสดงสถานะกำลังโหลดพร้อม progress bar บนการ์ด
- ถ้าโหลด/parse ไม่ได้ หรือ WebGL ใช้ไม่ได้ → ถอยไปแสดงปก/placeholder เดิมพร้อมข้อความไทยสั้น ๆ "แสดง 3D ไม่ได้" และยังดาวน์โหลด/เปิด modal ดูรายละเอียดได้
- `prefers-reduced-motion: reduce` → ค่าเริ่มต้นไม่หมุนอัตโนมัติ ทั้ง preview และ modal (ผู้ใช้กดเปิดเองได้ใน modal)

## สิ่งที่ไม่ใช่เป้าหมาย

- ไม่เปลี่ยนหน้า Downloads (ยังเป็นรายการไฟล์แบบย่อพร้อมปกเหมือนเดิม)
- ไม่ทำรูปปก/thumbnail อัตโนมัติ ไม่เพิ่ม dependency หรือขั้นตอน build
- ไม่เปลี่ยน schema หรือกติกาการตรวจ `data/models.json`

## ข้อจำกัด

- ทุก path เป็น relative และทำงานใต้ subpath ของ GitHub Pages; ใช้ Three.js 0.170.0 จาก jsDelivr + Google Fonts เท่านั้น; vanilla ES modules ไม่มี build
- ห้ามสร้าง WebGLRenderer ต่อการ์ด
- มือถือ: ปัดขึ้น–ลงบนเวทต้องเลื่อนหน้าได้ (`touch-action: pan-y`); ล้อเมาส์บนการ์ดต้องไม่ถูกดัก (inline ปิด zoom → OrbitControls ไม่ preventDefault wheel)
- ข้อมูล manifest ทั้งหมดยังแสดงผ่าน `textContent`
- แก้ประเด็นจากผลรีวิวอิสระรวมในงานนี้:Important 3 ข้อ (mesh ไม่มีรูปทรง→จอเปล่า, โมเดลสเกลเล็กมากถูก near plane ตัด, reduced-motion ยังหมุน) และ minor ที่ราคาถูก (viewer error เป็น `role="alert"`, อักขระ URL-reserved ใน path, `formatBytes` ไม่แสดง 1024 KB/1024 B, ข้อความ cache ~10 นาทีใน README, `aria-label` บน `div` ใน downloads, `role="toolbar"` → `group`)

## แนวทางที่พิจารณา

- **A. WebGLRenderer ต่อการ์ด** (สร้าง/ทำลายตามการมองเห็น) — ตรงไปตรงมา แต่เสี่ยงชนขีดจำกัด WebGL context เมื่อมีหลายการ์ด และกระตุกตอนเลื่อนขึ้นลง
- **B. WebGLRenderer ตัวเดียว render แล้ว blit ลง `<canvas>` 2D ของแต่ละการ์ด (เลือก)** — context เดียวทั้งหน้า, การ์ดเป็น canvas 2D เบา ๆ, คุม pause/ขนาดง่าย, ขยายจำนวนโมเดลได้
- **C. การ์ดไม่โต้ตอบ แค่หมุนโชว์** — เบาที่สุด แต่ผู้ใช้เลือกโหมดลากหมุนในกา์ดได้ → ไม่เลือก

## การออกแบบ

### การ์ดและ DOM

- `template#card-template`: `.card-media` เปลี่ยนจาก `<a>` เป็น `<div class="card-media">` ประกอบด้วย `<canvas class="card-canvas" aria-hidden="true">` + ปก/placeholder เดิม (ซ่อนเมื่อ 3D โหลดเสร็จ) + `.preview-status` (spinner/ข้อความ/แถบ progress) + `.preview-fallback` (ข้อความสั้น, hidden)
- stage ไม่ใช่ลิงก์/ปุ่ม (ปุ่ม "ขยาย" เป็นทางเข้าหลักสำหรับคีย์บอร์ดและ screen reader); การคลิก stage เป็นทางลัดสำหรับเมาส์/สัมผัส
- เพิ่มบรรทัดสถิติ `.card-stats` ในการ์ด แสดงหลังโหลดสำเร็จ
- การ์ดสร้างครั้งเดียวต่อโมเดล เก็บใน `Map` (`id → element`); `render()` แค่จัดลำดับ/แสดงการ์ดที่ผ่านตัวกรองแล้วแจ้ง preview manager → พิมพ์ค้นหา/สลับแท็กไม่โหลด STL ซ้ำและไม่ยิงรูปที่หาไม่เจอซ้ำ
- ปุ่ม `.card-view` เปลี่ยนข้อความเป็น "ขยาย" + ไอคอนขยาย และ `aria-label` "ดู {name} แบบเต็ม"

### Rendering (`js/preview.js`, dynamic import เฉพาะหน้ากลักเลอรี)

- 1 WebGLRenderer (canvas ซ่อนนอกจอ, pixelRatio 1, antialias, alpha), 1 Scene กลาง (lights/material เดิม + mesh + grid ที่สลับต่อ preview) และต่อ preview: PerspectiveCamera, OrbitControls ผูกกับ canvas 2D ของการ์ด (`enableZoom=false`, `enablePan=false`, `enableDamping=true`, `autoRotate=!reducedMotion`, `autoRotateSpeed=1.2`) แล้วตั้ง `canvas.style.touchAction = 'pan-y'`
- ลูป rAF เดียว: วนเฉพาะ preview ที่ active; `controls.update()` บอกว่ากล้องขยับหรือไม่; ถ้าโหลดเสร็จ/ขนาดเปลี่ยน/กล้องขยับ → resize renderer (เฉพาะเมื่อขนาดไม่ตรง) → `renderer.render(scene, camera)` → `ctx.drawImage(renderer.domElement, ...)` ทันทีในเฟรมเดียวกัน; ถ้าไม่มีอะไรเปลี่ยนข้ามการ render
- โหลด STL แบบ streaming พร้อม progress ต่อการ์ด (AbortController แยกกัน): พัก/ยกเลิกเมื่อออกนอกจอหรือเปิด modal แล้วโหลดใหม่เมื่อกลับมา; เก็บ geometry ที่ parse แล้วไว้ต่อการ์ดเพื่อไม่โหลดซ้ำ
- `IntersectionObserver` (`rootMargin` ~200px) เปิด/ปิด active; หยุดทั้งลูปเมื่อไม่มี preview active, แท็บซ่อน (rAF หยุดเอง), หรือ modal เปิด (`body.viewer-open`)
- ลาก/คลิก: จำตำแหน่ง pointerdown บน stage; ถ้า pointerup ขยับ ≤ 6px ถือเป็นคลิก → เปิด modal (โฟกัสกลับที่ปุ่ม "ขยาย" ของการ์ดนั้น); ไม่งั้นเป็นการลากให้ OrbitControls หมุน
- WebGL ใช้ไม่ได้ → ทุกการ์ดแสดง fallback; preview ใบใดโหลดพลาด → การ์ดนั้นแสดงปก/placeholder + "แสดง 3D ไม่ได้"

### ฟังก์ชันบริสุทธิ์ที่ทดสอบได้ (`js/stl-utils.js` — ไม่ import Three)

- `formatDimension(value)` — รูปแบบเดิมสำหรับค่าปกติ (`247.2`, `20`, `8.6`) แต่ค่าที่เล็กกว่า 1 ใช้ significant digits (`0.005` ไม่กลายเป็น `0`)
- `formatStats(triangles, size)` → `3,508 สามเหลี่ยม · 247.2 × 8.6 × 145.4 หน่วย (ตามไฟล์)`
- `computeCameraFit(radius, fovDeg)` → `{ distance, near, far, minDistance, maxDistance }`; `near = max(distance / 100, 1e-6)` (ไม่ใช้พื้น 0.01 เดิม), `far = distance * 20`, `minDistance = max(radius * 0.45, near * 2)`, `maxDistance = radius * 9`
- `isUsableMesh({ vertexCount, boxSize, radius })` — ต้องมี vertex ≥ 3, ค่าทั้งหมด finite, radius > 0; ใช้ทั้ง preview และ modal เพื่อให้ไฟล์ ASCII เสีย/0 facet แสดง error ภาษาไทยแทนจอเปล่า
- Unit tests ใหม่ `tests/stl-utils.test.js` และเพิ่มเคสใน `tests/data.test.js`

### ไฟล์ที่แตะ

- แก้: `index.html`, `css/style.css`, `js/gallery.js`, `js/viewer.js`, `js/data.js`, `downloads.html`, `README.md`
- ใหม่: `js/preview.js`, `js/stl-utils.js`, `tests/stl-utils.test.js`
- ประวัติ: design doc นี้ + แผนงานใน `docs/superpowers/plans/` (ไม่ deploy ผลต่อผู้ใช้)

## การตรวจรับ

- `node --test` ผ่านทั้งหมด (17 เดิม + เทสต์ใหม่)
- เดสก์ท็อป: การ์ด 4 ใบแสดง 3D หมุนเองโดยไม่ต้องคลิก (ยืนยันด้วยภาพต่างเฟรม), ลากหมุนได้, คลิกไม่ลากเปิด modal, ปุ่ม "ขยาย" เปิด modal, Esc ปิดแล้วโฟกัสกลับการ์ด, ค้นหา/กรองแท็ก/สถานะว่างทำงานและไม่ยิงโหลด STL ซ้ำ
- มือถือ 390px: คอลัมน์เดียว, เวท 3D พอดีการ์ด, `touch-action: pan-y` (ปัดแนวตั้งเลื่อนหน้าได้, ปัดแนวนอนหมุน)
- สถานะล้มเหลว: ชี้ `file` ไปไฟล์ที่หาย → การ์ดแสดง fallback; ไฟล์ ASCII เสีย (0 facet) / โมเดลสเกลเล็กมาก → ไม่จอเปล่า; ตั้ง reduced-motion → ไม่หมุนอัตโนมัติ
- ใช้ WebGL context เดียวในแกลเลอรี (เพิ่มอีก 1 ตอนเปิด modal) และปิดการ render เมื่อพ้นจอ/เปิด modal
- หลัง push: ตรวจเว็บจริงที่ `https://nuttaylove4321.github.io/model/`
