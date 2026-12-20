# STL Showcase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Thai-language personal STL gallery on GitHub Pages: browse models, orbit them in 3D, and download files, with all content managed by editing `data/models.json` on GitHub.

**Architecture:** Two static HTML pages (gallery + downloads) sharing ES modules. `js/data.js` validates/normalizes the manifest; `js/site.js` loads data and applies site chrome; `js/viewer.js` owns a reusable Three.js scene loaded only when a model is opened. No build step, no server code, no tokens.

**Tech Stack:** HTML, CSS, vanilla JS ES modules, Three.js 0.170.0 via jsDelivr import map, Google Fonts (IBM Plex Sans Thai), Node `node:test` for unit tests.

**Spec:** `docs/superpowers/specs/2026-12-20-stl-showcase-design.md`

## Global Constraints

- UI copy in Thai; dark slate theme: bg `#0b0f14`, panel `#111821`, text `#e6edf3`, muted `#94a3b8`, accent `#2dd4bf`, border `rgba(148,163,184,.16)`, radius `16px`, max width `1200px`.
- All asset URLs are relative; the site must work at `https://<user>.github.io/<repo>/`.
- No dependencies except CDN Three.js + Google Fonts; no build step; no Git LFS.
- STL only; GitHub web upload limit 25 MiB per file, recommend ≤ 20 MB.
- Build DOM from data with `textContent` (never `innerHTML` for model data).
- Respect `prefers-reduced-motion`.
- `models.json` entry shape: `{ id, name, description, file, cover, tags, date }`; normalized defaults `description: ""`, `cover: null`, `tags: []`, `date: null`.
- Invalid required field (`id`/`name`/`file`) or duplicate `id` → skip the model. Invalid optional field (`cover`/`tags`/`date`) → drop that field, keep the model, add a warning.
- Viewer dimensions are shown as file units ("หน่วย (ตามไฟล์)"), never claimed as mm.

## Review Focus

- Broken or invalid `data/models.json` must produce a friendly Thai error panel with a README link, never a blank page. Covered by `parseModelsJson` tests + manual check.
- Filenames with spaces, Thai characters, or uppercase must still view and download. Covered by path-validation tests + manual check.
- A ~20 MB STL must show determinate progress, not freeze or crash; a failed fetch must show the viewer error state. Manual check with a generated large STL.
- Mobile/touch orbit and modal keyboard behavior (Esc closes, focus is trapped and returned). Manual check at a phone viewport.
- Serving from a repo subpath (`/stl-showcase/`) must work, JSON must bypass cache, and the GitHub edit link must resolve. Covered by `github.js` tests + manual subpath check.

---

### Task 1: Project scaffold + data module

**Files:**
- Create: `package.json`, `.gitignore`, `js/data.js`, `tests/data.test.js`
- Reference: `docs/superpowers/specs/2026-12-20-stl-showcase-design.md`

**Interfaces:**
- Produces:
  - `parseModelsJson(text: string) -> object` (throws `Error` with Thai message on invalid JSON)
  - `normalizeData(raw: object) -> { site: Site, models: Model[], warnings: string[] }`
  - `sortModels(models: Model[]) -> Model[]`
  - `filterModels(models: Model[], opts?: { query?: string, tag?: string | null }) -> Model[]`
  - `collectTags(models: Model[]) -> string[]`
  - `formatBytes(bytes: number) -> string`
  - `Site = { title, subtitle, author, repo: { owner, name, branch } | null }`
  - `Model = { id, name, description, file, cover, tags, date }`

- [ ] **Step 1: Initialize git and commit the design doc**

```powershell
cd C:\Users\NaNu\stl-showcase
git init
git add docs/superpowers/specs/2026-12-20-stl-showcase-design.md
git commit -m "docs: add STL showcase design"
```

- [ ] **Step 2: Create `package.json` and `.gitignore`**

`package.json`:

```json
{
  "name": "stl-showcase",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
```

`.gitignore`: `node_modules/`, `.DS_Store`, `Thumbs.db`.

- [ ] **Step 3: Write the failing data tests**

Create `tests/data.test.js` with these cases (exact assertions):

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseModelsJson, normalizeData, sortModels, filterModels, collectTags, formatBytes,
} from '../js/data.js';

const valid = {
  site: { title: 'My STL', subtitle: 'Sub', author: 'Me' },
  models: [{
    id: 'gear', name: 'Gear', file: 'models/gear.stl',
    tags: ['กลไก', 'กลไก', ' หุ่นยนต์ '], date: '2026-01-02',
    cover: 'covers/gear.jpg', description: 'A gear',
  }],
};

test('normalizeData keeps valid models and defaults', () => {
  const { site, models, warnings } = normalizeData(valid);
  assert.equal(site.title, 'My STL');
  assert.equal(models.length, 1);
  assert.deepEqual(models[0].tags, ['กลไก', 'หุ่นยนต์']);
  assert.equal(models[0].date, '2026-01-02');
  assert.equal(warnings.length, 0);
});

test('normalizeData skips entries missing id, name, or file', () => {
  const { models } = normalizeData({ models: [
    { name: 'No id', file: 'models/a.stl' },
    { id: 'no-name', file: 'models/b.stl' },
    { id: 'no-file', name: 'No file' },
    { id: 'ok', name: 'OK', file: 'models/ok.stl' },
  ]});
  assert.deepEqual(models.map((m) => m.id), ['ok']);
});

test('normalizeData rejects duplicate ids, unsafe paths, and non-STL files', () => {
  const { models } = normalizeData({ models: [
    { id: 'dup', name: 'One', file: 'models/one.stl' },
    { id: 'dup', name: 'Two', file: 'models/two.stl' },
    { id: 'up', name: 'Up', file: '../secret.stl' },
    { id: 'abs', name: 'Abs', file: '/models/abs.stl' },
    { id: 'txt', name: 'Txt', file: 'models/a.txt' },
    { id: 'thai', name: 'ไทย', file: 'models/โมเดล 1.stl' },
  ]});
  assert.deepEqual(models.map((m) => m.id), ['dup', 'thai']);
});

test('normalizeData drops invalid optional fields but keeps the model', () => {
  const { models, warnings } = normalizeData({ models: [
    { id: 'x', name: 'X', file: 'models/x.stl', cover: '../x.jpg', tags: 'nope', date: '2026-13-40' },
  ]});
  assert.equal(models.length, 1);
  assert.equal(models[0].cover, null);
  assert.deepEqual(models[0].tags, []);
  assert.equal(models[0].date, null);
  assert.ok(warnings.length >= 3);
});

test('normalizeData handles a missing models array', () => {
  const { models, warnings } = normalizeData({});
  assert.deepEqual(models, []);
  assert.ok(warnings.length >= 1);
});

test('sortModels puts newest first and undated last', () => {
  const sorted = sortModels([
    { id: 'old', date: '2025-01-01' },
    { id: 'none', date: null },
    { id: 'new', date: '2026-05-05' },
    { id: 'mid', date: '2026-01-01' },
  ]);
  assert.deepEqual(sorted.map((m) => m.id), ['new', 'mid', 'old', 'none']);
});

test('filterModels matches name, description, and tags, case-insensitively', () => {
  const models = [
    { id: 'a', name: 'Planetary Gear', description: 'robot part', tags: ['กลไก'] },
    { id: 'b', name: 'Vase', description: 'decor', tags: ['บ้าน'] },
  ];
  assert.deepEqual(filterModels(models, { query: 'GEAR', tag: null }).map((m) => m.id), ['a']);
  assert.deepEqual(filterModels(models, { query: 'กลไก', tag: null }).map((m) => m.id), ['a']);
  assert.deepEqual(filterModels(models, { query: '', tag: 'บ้าน' }).map((m) => m.id), ['b']);
  assert.deepEqual(filterModels(models, { query: 'zzz', tag: null }), []);
});

test('collectTags returns unique tags sorted', () => {
  assert.deepEqual(collectTags([{ tags: ['b', 'a'] }, { tags: ['a', 'c'] }]), ['a', 'b', 'c']);
});

test('formatBytes formats sizes and rejects invalid values', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1024), '1 KB');
  assert.equal(formatBytes(4.2 * 1024 * 1024), '4.2 MB');
  assert.equal(formatBytes(Number.NaN), '—');
  assert.equal(formatBytes(-1), '—');
});

test('parseModelsJson throws a Thai error on invalid JSON', () => {
  assert.throws(() => parseModelsJson('{bad'), /models\.json/);
});
```

- [ ] **Step 4: Run the tests to verify they fail**

Run: `npm test`
Expected: FAIL with `Cannot find module .../js/data.js`.

- [ ] **Step 5: Implement `js/data.js`**

Implementation rules:
- `parseModelsJson`: `JSON.parse` inside try/catch; rethrow `new Error('models.json ไม่ใช่ JSON ที่ถูกต้อง: ' + err.message)`.
- `normalizeData`: coerce `raw` to an object; `site` defaults title `'STL ของฉัน'`, subtitle `''`, author `''`, repo `null`. Normalize repo only when `owner` and `name` are non-empty strings; branch defaults `'main'`. Warn and use `[]` when `raw.models` is not an array.
- Required model fields: `id` matches `/^[a-z0-9-]+$/`, `name` non-empty after trim, `file` non-empty relative path ending in `.stl` (case-insensitive) with no leading `/` and no `..` path segment. Skip + warn otherwise; track seen ids and skip duplicates.
- Optional: `description` string (else `''`), `cover` valid relative image path (`jpg/jpeg/png/webp/avif`) or `null`, `tags` array of non-empty trimmed strings deduped preserving first occurrence (else `[]`), `date` real calendar date `YYYY-MM-DD` via regex + `toISOString().slice(0,10)` round-trip (else `null`). Each invalid optional field adds one warning.
- `sortModels`: copy array, stable sort; both undated keep order; dated descending; undated last.
- `filterModels`: trim + lowercase query; match name, description, or any tag; `tag` exact match when non-null.
- `collectTags`: unique, `localeCompare(..., 'th')` sort.
- `formatBytes`: non-finite/negative → `'—'`; base 1024; `B` as integer, larger units max 1 decimal via `Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })`; units `B KB MB GB TB`.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `npm test`
Expected: all tests pass.

- [ ] **Step 7: Commit**

```powershell
git add package.json .gitignore js/data.js tests/data.test.js
git commit -m "feat: add model data validation and helpers"
```

---

### Task 2: GitHub link helpers

**Files:**
- Create: `js/github.js`, `tests/github.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `detectRepo(location: { hostname, pathname }) -> { owner, name, branch } | null`
  - `resolveRepo(configured: object | null, location: { hostname, pathname }) -> Repo | null`
  - `editModelsUrl(repo: Repo) -> string`

- [ ] **Step 1: Write the failing tests**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectRepo, resolveRepo, editModelsUrl } from '../js/github.js';

test('detectRepo reads owner and repo from a project pages URL', () => {
  assert.deepEqual(
    detectRepo({ hostname: 'nano.github.io', pathname: '/stl-showcase/' }),
    { owner: 'nano', name: 'stl-showcase', branch: 'main' },
  );
});

test('detectRepo handles a user pages URL', () => {
  assert.deepEqual(
    detectRepo({ hostname: 'nano.github.io', pathname: '/' }),
    { owner: 'nano', name: 'nano.github.io', branch: 'main' },
  );
});

test('detectRepo returns null on custom domains', () => {
  assert.equal(detectRepo({ hostname: 'models.example.com', pathname: '/stl-showcase/' }), null);
});

test('resolveRepo prefers a complete configured repo', () => {
  const configured = { owner: 'me', name: 'my-models', branch: 'gh-pages' };
  assert.deepEqual(
    resolveRepo(configured, { hostname: 'nano.github.io', pathname: '/stl-showcase/' }),
    configured,
  );
});

test('resolveRepo falls back to detection when config is incomplete', () => {
  assert.deepEqual(
    resolveRepo({ owner: '', name: '' }, { hostname: 'nano.github.io', pathname: '/stl-showcase/' }),
    { owner: 'nano', name: 'stl-showcase', branch: 'main' },
  );
});

test('editModelsUrl builds the GitHub web editor URL', () => {
  assert.equal(
    editModelsUrl({ owner: 'nano', name: 'stl-showcase', branch: 'main' }),
    'https://github.com/nano/stl-showcase/edit/main/data/models.json',
  );
});
```

- [ ] **Step 2: Run to verify failure**

Run: `node --test tests/github.test.js`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `js/github.js`**

- `detectRepo`: return `null` unless `hostname` ends with `.github.io` and has a non-empty owner prefix. Owner is the prefix; repo is the first path segment or `` `${owner}.github.io` `` when the path is empty. Branch `'main'`.
- `resolveRepo`: if configured has non-empty string `owner` and `name`, return `{ owner, name, branch: configured.branch || 'main' }`; else `detectRepo(location)`.
- `editModelsUrl`: `https://github.com/${owner}/${name}/edit/${branch}/data/models.json` with `encodeURIComponent` on each segment.

- [ ] **Step 4: Run to verify pass**

Run: `node --test tests/github.test.js`
Expected: all tests pass.

- [ ] **Step 5: Commit**

```powershell
git add js/github.js tests/github.test.js
git commit -m "feat: add GitHub repo detection and edit link"
```

---

### Task 3: Site content and sample model

**Files:**
- Create: `data/models.json`, `models/sample-cube.stl`, `covers/.gitkeep`
- Modify: `tests/data.test.js`

**Interfaces:**
- Produces: the bundled manifest consumed by every page; one valid sample model with `id: "sample-cube"`.

- [ ] **Step 1: Create `data/models.json`**

```json
{
  "site": {
    "title": "STL ของฉัน",
    "subtitle": "รวมโมเดล 3D ที่ผมสร้างและพิมพ์เอง",
    "author": "NaNu",
    "repo": { "owner": "", "name": "", "branch": "main" }
  },
  "models": [
    {
      "id": "sample-cube",
      "name": "Sample Cube",
      "description": "โมเดลตัวอย่างสำหรับเริ่มต้น — ลบออกได้เมื่อพร้อม",
      "file": "models/sample-cube.stl",
      "cover": null,
      "tags": ["ตัวอย่าง"],
      "date": "2026-12-20"
    }
  ]
}
```

- [ ] **Step 2: Generate `models/sample-cube.stl`**

Generate a 20 × 20 × 20 ASCII STL cube (12 facets) with the header `solid sample-cube`. A throwaway Node script is fine; do not commit the generator. Verify: file starts with `solid sample-cube` and contains exactly 12 `facet normal` lines.

- [ ] **Step 3: Add `covers/.gitkeep`** (empty file).

- [ ] **Step 4: Add the bundled-manifest test to `tests/data.test.js`**

```js
import { readFile } from 'node:fs/promises';

test('bundled data/models.json is valid', async () => {
  const raw = parseModelsJson(await readFile(new URL('../data/models.json', import.meta.url), 'utf8'));
  const { models, warnings } = normalizeData(raw);
  assert.equal(warnings.length, 0);
  assert.ok(models.some((m) => m.id === 'sample-cube'));
});
```

- [ ] **Step 5: Run tests**

Run: `npm test`
Expected: all tests pass.

- [ ] **Step 6: Commit**

```powershell
git add data/models.json models/sample-cube.stl covers/.gitkeep tests/data.test.js
git commit -m "feat: add sample manifest and STL model"
```

---

### Task 4: Page shell, styles, gallery rendering

**Files:**
- Create: `index.html`, `css/style.css`, `js/site.js`, `js/gallery.js`, `scripts/serve.mjs`

**Interfaces:**
- Consumes: `parseModelsJson`, `normalizeData`, `sortModels`, `filterModels`, `collectTags` from `./data.js`; `resolveRepo`, `editModelsUrl` from `./github.js`.
- Produces:
  - `loadSite() -> Promise<{ site, models }>` (sorted)
  - `applySiteChrome(site) -> void`
  - `showPageError(error) -> void`

- [ ] **Step 1: Create `index.html`**

Include: `lang="th"`, viewport meta, title/description, Google Fonts preconnect + IBM Plex Sans Thai (400/500/600/700), `css/style.css`, skip link, header with `#site-title` and nav (แกลเลอรี active / ดาวน์โหลด), hero with `#site-heading`, `#site-subtitle`, toolbar with `#search` and `#tag-filter`, `#result-count` (`aria-live="polite"`), `#gallery`, `#empty-state` (hidden), `#error-state` with `#error-detail` and README link (hidden), footer with `#year`, `#footer-author`, `#edit-link` (hidden), card `<template id="card-template">`, and `<script type="module" src="js/gallery.js">`.

Card template structure: `article.card` > `a.card-media` (with `img.card-cover` hidden + `span.card-placeholder` containing `.monogram`) > `div.card-body` (`h3.card-title`, `p.card-desc`, `div.card-tags`, `p.card-date`, `div.card-actions` with download `<a class="btn btn-ghost" download>`). Do not include a 3D button yet.

- [ ] **Step 2: Create `js/site.js`**

- `loadSite`: `fetch('data/models.json', { cache: 'no-store' })`; non-OK → throw `Error('โหลด data/models.json ไม่สำเร็จ (HTTP ' + status + ')')`; `parseModelsJson` → `normalizeData` → `sortModels`; log warnings via `console.warn`. Return `{ site, models }`.
- `applySiteChrome`: set `document.title`; fill `#site-title`, `#site-heading`, `#site-subtitle`, `#footer-author`; set `#year` to current year; resolve repo via `resolveRepo(site.repo, location)`; if repo, set `#edit-link` href to `editModelsUrl(repo)` and unhide, else keep hidden.
- `showPageError`: log the error, unhide `#error-state`, set `#error-detail` text, hide `#gallery`/`#result-count`.

- [ ] **Step 3: Create `js/gallery.js`**

- State `{ models, query, tag }`; `init` loads site, applies chrome, renders tag chips and cards, catches errors with `showPageError`.
- `renderTags`: "ทั้งหมด" chip plus one per `collectTags`; buttons with `aria-pressed`; clicking active tag clears it; re-render.
- `render`: `filterModels`; update `#result-count` to `` `${n} โมเดล` ``; clear gallery; append cards; toggle `#empty-state`.
- `createCard`: clone template; set title/description/date/tags with `textContent`; cover `src`/`alt`, on error swap to placeholder; monogram = first character of name; download link `href = model.file`, `download = filename`.
- Search input `input` event updates query and re-renders.

- [ ] **Step 4: Create `css/style.css`**

Tokens + components per Global Constraints: reset, base typography, wrap (max 1200px), sticky blurred header, nav active state, hero, search field, chips, responsive grid `repeat(auto-fill, minmax(260px, 1fr))`, cards (4:3 media, cover, gradient placeholder, hover lift, focus ring), buttons, footer, empty/error panels, visually-hidden utility, `prefers-reduced-motion` overrides, breakpoints at 720px and 480px.

- [ ] **Step 5: Create `scripts/serve.mjs`**

Dependency-free static server: `node scripts/serve.mjs [root]`, port from `PORT` or 4173, serves index.html for `/`, decodes paths, blocks traversal outside root, MIME map for html/css/js/mjs/json/stl/png/jpg/jpeg/webp/avif/svg, `Cache-Control: no-store`, 404 fallback, supports HEAD.

- [ ] **Step 6: Verify in the browser**

Run in background: `node scripts/serve.mjs` then open `http://localhost:4173/`.
Expected: site title/subtitle render, one "Sample Cube" card with placeholder, search narrows it, "ตัวอย่าง" chip filters, empty state appears for no match, download link points to `models/sample-cube.stl`, console has no errors.

- [ ] **Step 7: Commit**

```powershell
git add index.html css/style.css js/site.js js/gallery.js scripts/serve.mjs
git commit -m "feat: add gallery page with search and tag filter"
```

---

### Task 5: 3D viewer

**Files:**
- Create: `js/viewer.js`
- Modify: `index.html`, `js/gallery.js`, `css/style.css`

**Interfaces:**
- Consumes: `Model` objects; Three.js `three` + `three/addons/` via import map.
- Produces: `createViewer({ canvas, stage, status, statusText, progressBar, errorBox, stats }) -> Viewer` where `Viewer` has `loadModel(model) -> Promise<void>`, `resetView()`, `setWireframe(on) -> boolean`, `setAutoRotate(on) -> boolean`, `getWireframe() -> boolean`, `getAutoRotate() -> boolean`, `toggleFullscreen() -> Promise<void>`, `unload()`, `dispose()`.

- [ ] **Step 1: Add the import map and viewer overlay to `index.html`**

Import map pinned to `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js` and `.../examples/jsm/` under `three/addons/`.

Overlay markup: `#viewer` (hidden) with backdrop `[data-close]`, panel `role="dialog" aria-modal="true" aria-labelledby="viewer-title"`, header (`#viewer-title`, `#viewer-tags`, `#viewer-close`), stage containing `<canvas id="viewer-canvas">`, `#viewer-status` (`#viewer-status-text`, `#viewer-progress` bar), `#viewer-error` (hidden), toolbar buttons `data-action="reset|wireframe|rotate|fullscreen"` with `aria-pressed` on toggles, and footer with `#viewer-stats` + `#viewer-download` (`download`).

- [ ] **Step 2: Create `js/viewer.js`**

Implementation notes:
- Lazily create one `WebGLRenderer` on the provided canvas (`antialias`, `alpha`, pixel ratio ≤ 2, ACES tone mapping); scene with hemisphere + key + accent fill lights, transparent background, and a grid sized from the model radius (grid at `box.min.y - radius * 0.02`).
- `loadModel`: abort previous load; show status; fetch file and stream chunks to update `#viewer-progress` (determinate with `content-length`, indeterminate otherwise); `new STLLoader().parse(buffer)`; rotate geometry `-Math.PI / 2` on X (Z-up STL), center it, compute box/sphere; build `MeshStandardMaterial` (light steel, metalness .15, roughness .55); fit `PerspectiveCamera` from the bounding sphere; set `controls.minDistance = radius * 0.5`, `maxDistance = radius * 8`; `resetView` stores/restores the fitted position; start the render loop; write stats `` `${triangles} สามเหลี่ยม · ${dims} หน่วย (ตามไฟล์)` ``; hide status. On error show `#viewer-error` with a Thai message and hide status; never throw.
- `OrbitControls`: damping, auto-rotate on by default (speed 1.2), touch supported.
- `resetView`, `setWireframe` (material.wireframe + return state), `setAutoRotate`, `toggleFullscreen` on the stage (catch errors), `unload` (abort fetch, stop loop, dispose geometry/material/mesh, clear stats), `dispose` (unload + controls/renderer cleanup).
- Reuse renderer across opens; ResizeObserver on stage updates size/camera.

- [ ] **Step 3: Wire the overlay in `js/gallery.js`**

- Card media link `href = '?model=' + encodeURIComponent(id)` and a "ดู 3D" button; both call `openViewer(model, trigger)`.
- `openViewer`: populate title/tags/download, unhide overlay, lock body scroll, focus close button, `history.replaceState` to `?model=<id>`, dynamic `import('./viewer.js')`, create viewer once, `loadModel`. Catch viewer creation failure (no WebGL) into the overlay error box.
- Close (button, backdrop, Esc): `viewer.unload()`, hide overlay, restore scroll/focus, `history.replaceState` to `location.pathname`.
- Focus trap: Tab/Shift+Tab cycles focusables inside the panel.
- Toolbar wiring: reset; wireframe/rotate toggle `aria-pressed` from returned state; fullscreen + `fullscreenchange` updates button label.
- On init, read `?model=` after render and auto-open that model.

- [ ] **Step 4: Add viewer styles to `css/style.css`**

Fixed full-screen overlay with blurred backdrop, centered panel (max-width 1100px), 16:10 stage on desktop / taller on mobile, canvas fills stage, status/progress overlay, toolbar chips over the canvas bottom, footer stats + download, fullscreen adjustments, reduced-motion overrides.

- [ ] **Step 5: Verify in the browser**

Expected: card opens overlay; cube renders with grid; drag orbits, wheel zooms; wireframe/rotate/reset/fullscreen work; Esc closes and focus returns; `?model=sample-cube` opens directly; console clean.

- [ ] **Step 6: Commit**

```powershell
git add index.html js/viewer.js js/gallery.js css/style.css
git commit -m "feat: add interactive 3D STL viewer"
```

---

### Task 6: Downloads page

**Files:**
- Create: `downloads.html`, `js/downloads.js`
- Modify: `css/style.css`

**Interfaces:**
- Consumes: `loadSite`, `applySiteChrome`, `showPageError` from `./site.js`; `formatBytes` from `./data.js`.
- Produces: no exports.

- [ ] **Step 1: Create `downloads.html`**

Same header/footer/error markup as `index.html` with nav "ดาวน์โหลด" active, hero heading "ดาวน์โหลดทั้งหมด" and `#download-count`, a `#downloads` list container, and `<script type="module" src="js/downloads.js">`. No import map, no Three.js.

- [ ] **Step 2: Create `js/downloads.js`**

- Load site, apply chrome, render one row per model: placeholder/cover thumb, name, description, tags, `span[data-size]` starting at `'…'`, "ดู 3D" link to `index.html?model=<id>`, download link.
- For each model, `fetch(file, { method: 'HEAD' })` in parallel; on success set size text to `formatBytes(Number(content-length))`; on failure set `'—'`.
- Update `#download-count` to `` `${n} โมเดล` ``; catch load errors with `showPageError`.

- [ ] **Step 3: Add download-page styles**

Responsive rows/cards, thumb 64px, size column aligned right on desktop, stacked layout under 720px, hover states.

- [ ] **Step 4: Verify in the browser**

Expected: sample row shows a size (`20 B`-scale value is fine), download triggers the STL, "ดู 3D" navigates to `index.html?model=sample-cube` and opens the viewer, no console errors.

- [ ] **Step 5: Commit**

```powershell
git add downloads.html js/downloads.js css/style.css
git commit -m "feat: add downloads page"
```

---

### Task 7: README, polish, end-to-end verification

**Files:**
- Create: `README.md`
- Modify: any file needing polish found during verification

- [ ] **Step 1: Write `README.md` (Thai)**

Sections: เว็บนี้คืออะไร; โครงสร้างไฟล์; อัปโหลดขึ้น GitHub + เปิด Pages (Settings → Pages → Deploy from a branch → `main` / root); เพิ่มโมเดล (upload STL ≤ 25 MiB to `models/`, optional cover to `covers/`, edit `models.json` with a copy-paste example); แก้/ลบโมเดล; ตั้งชื่อเว็บ/ผู้เขียน; เปลี่ยนสีเน้น (`--accent`); ดูในเครื่อง (`node scripts/serve.mjs` → `http://localhost:4173`); แก้ปัญหา (JSON ผิด, ชื่อไฟล์ตัวพิมพ์/ช่องว่าง, cache 1–5 นาที, ไฟล์ใหญ่เกิน, WebGL); หมายเหตุ repo public และลบ `sample-cube` ได้.

- [ ] **Step 2: Run the full test suite**

Run: `npm test`
Expected: all tests pass.

- [ ] **Step 3: Verify the GitHub Pages subpath**

Run: `node scripts/serve.mjs ..` from the project root, open `http://localhost:4173/stl-showcase/` and `/stl-showcase/downloads.html`.
Expected: identical behavior; all fetches, covers, downloads, and query links work under the subpath.

- [ ] **Step 4: Manual review pass**

- Desktop: gallery, search, tag filter, empty state, viewer controls, fullscreen, Esc/focus return, downloads.
- Phone viewport (~390px): 1-column grid, touch orbit, overlay layout, toolbar fits.
- Failure states: temporarily point a model's `file` at a missing path → viewer shows the error box and download link; break `models.json` → friendly error panel; revert both.
- Accessibility spot check: keyboard-only open/close, visible focus rings, buttons have names.
- Performance: generate a ~20 MB STL copy, load it → determinate progress, viewer usable; remove the copy afterward.

- [ ] **Step 5: Commit final state**

```powershell
git add -A
git commit -m "docs: add Thai setup and usage guide"
```

- [ ] **Step 6: Report to the owner**

Summarize: local path, test result, how to upload to GitHub and enable Pages, and that the sample model can be deleted.
