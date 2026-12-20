import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { formatBytes } from './data.js';
import { computeCameraFit, formatStats } from './stl-utils.js';
import {
  prepareStlGeometry, addStudioLights, createModelMaterial, createGroundGrid,
} from './stl-scene.js';

export function createPreviewManager({ gallery }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับ WebGL จึงแสดงตัวอย่าง 3D ไม่ได้');
  }

  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const offscreen = renderer.domElement;
  offscreen.className = 'preview-renderer';
  offscreen.setAttribute('aria-hidden', 'true');
  Object.assign(offscreen.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0',
    width: '1px',
    height: '1px',
    opacity: '0',
    pointerEvents: 'none',
  });
  document.body.append(offscreen);

  const scene = new THREE.Scene();
  addStudioLights(scene);
  const material = createModelMaterial();

  const entries = new Map();
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let rafId = 0;
  let rendererWidth = 0;
  let rendererHeight = 0;
  let visibleEntry = null;
  let paused = document.body.classList.contains('viewer-open');

  function hasActiveLoaded() {
    for (const entry of entries.values()) {
      if (entry.active && entry.loaded) return true;
    }
    return false;
  }

  function schedule() {
    if (paused || rafId || !hasActiveLoaded()) return;
    rafId = requestAnimationFrame(tick);
  }

  function setCoverVisible(entry, visible) {
    if (!entry.cover) {
      entry.placeholder.hidden = false;
      return;
    }
    const usable = Boolean(entry.cover.getAttribute('src')) && entry.cover.dataset.failed !== 'true';
    entry.cover.hidden = !(visible && usable);
    entry.placeholder.hidden = visible && usable;
  }

  function showLoading(entry) {
    entry.canvas.hidden = true;
    entry.statsEl.hidden = true;
    entry.fallback.hidden = true;
    entry.status.hidden = false;
    entry.status.classList.remove('is-indeterminate');
    entry.progressBar.style.width = '0%';
    entry.statusText.textContent = 'กำลังโหลด 3D…';
    entry.card.classList.remove('has-3d');
  }

  function releaseSceneObjects(entry) {
    if (visibleEntry === entry) visibleEntry = null;
    if (entry.mesh) {
      scene.remove(entry.mesh);
      entry.mesh = null;
    }
    if (entry.grid) {
      scene.remove(entry.grid);
      entry.grid.geometry.dispose();
      entry.grid.material.dispose();
      entry.grid = null;
    }
    if (entry.geometry) {
      entry.geometry.dispose();
      entry.geometry = null;
    }
  }

  function showFailure(entry, error) {
    console.error('โหลดตัวอย่าง 3D ไม่สำเร็จ', entry.file, error);
    entry.failed = true;
    releaseSceneObjects(entry);
    entry.canvas.hidden = true;
    entry.status.hidden = true;
    entry.statsEl.hidden = true;
    entry.fallback.hidden = false;
    entry.card.classList.remove('has-3d');
    setCoverVisible(entry, true);
  }

  function deactivate(entry) {
    entry.active = false;
    entry.loadToken += 1;
    entry.controller?.abort();
    entry.controller = null;
    entry.loading = false;
    entry.failed = false;
    entry.needsRender = false;
    if (!entry.loaded) {
      entry.status.hidden = true;
      entry.fallback.hidden = true;
    }
  }

  function abortPendingLoad(entry) {
    if (!entry.loading && !entry.controller) return;
    entry.loadToken += 1;
    entry.controller?.abort();
    entry.controller = null;
    entry.loading = false;
    entry.needsRender = false;
    if (!entry.loaded) entry.status.hidden = true;
  }

  function pause() {
    if (paused) return;
    paused = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    for (const entry of entries.values()) abortPendingLoad(entry);
  }

  function resume() {
    if (!paused) return;
    paused = false;

    for (const entry of entries.values()) {
      if (!entry.active || !entry.stage.isConnected) continue;
      if (entry.loaded) {
        entry.needsRender = true;
      } else if (!entry.loading && !entry.failed) {
        startLoad(entry);
      }
    }
    schedule();
  }

  async function startLoad(entry) {
    if (paused || entry.loaded || entry.loading || entry.failed) return;

    entry.loading = true;
    const controller = new AbortController();
    entry.controller = controller;
    const token = ++entry.loadToken;

    showLoading(entry);

    try {
      const response = await fetch(entry.file, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const total = Number(response.headers.get('content-length')) || 0;
      let buffer;

      if (response.body && typeof response.body.getReader === 'function') {
        const reader = response.body.getReader();
        const chunks = [];
        let received = 0;

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (token !== entry.loadToken || !entry.active) {
            controller.abort();
            return;
          }

          chunks.push(value);
          received += value.length;

          if (total > 0) {
            const percent = Math.min(100, Math.round((received / total) * 100));
            entry.progressBar.style.width = `${percent}%`;
            entry.statusText.textContent = `กำลังโหลด 3D… ${percent}%`;
          } else {
            entry.status.classList.add('is-indeterminate');
            entry.statusText.textContent = `กำลังโหลด 3D… ${formatBytes(received)}`;
          }
        }

        buffer = await new Blob(chunks).arrayBuffer();
      } else {
        buffer = await response.arrayBuffer();
      }

      if (token !== entry.loadToken || !entry.active) return;

      entry.statusText.textContent = 'กำลังเตรียมโมเดล 3D…';
      const prepared = prepareStlGeometry(buffer);
      if (token !== entry.loadToken || !entry.active) {
        prepared.geometry.dispose();
        return;
      }

      entry.geometry = prepared.geometry;
      entry.mesh = new THREE.Mesh(prepared.geometry, material);
      entry.mesh.visible = false;
      scene.add(entry.mesh);

      entry.grid = createGroundGrid(prepared.radius, prepared.geometry.boundingBox.min.y);
      entry.grid.visible = false;
      scene.add(entry.grid);

      const fit = computeCameraFit(prepared.radius, entry.camera.fov);
      const direction = new THREE.Vector3(0.85, 0.58, 1.1).normalize();
      entry.camera.near = fit.near;
      entry.camera.far = fit.far;
      entry.camera.position.copy(direction.multiplyScalar(fit.distance));
      entry.camera.updateProjectionMatrix();

      entry.controls.target.set(0, 0, 0);
      entry.controls.minDistance = fit.minDistance;
      entry.controls.maxDistance = fit.maxDistance;
      entry.controls.maxPolarAngle = Math.PI * 0.96;
      entry.controls.update();

      entry.statsEl.textContent = formatStats(prepared.triangles, prepared.size);
      entry.statsEl.hidden = false;
      entry.canvas.hidden = false;
      entry.status.hidden = true;
      entry.fallback.hidden = true;
      entry.cover.hidden = true;
      entry.placeholder.hidden = true;
      entry.card.classList.add('has-3d');
      entry.loaded = true;
      entry.needsRender = true;
      schedule();
    } catch (error) {
      if (error?.name === 'AbortError' || token !== entry.loadToken || !entry.active) return;
      showFailure(entry, error);
    } finally {
      if (token === entry.loadToken) {
        entry.loading = false;
        if (entry.controller === controller) entry.controller = null;
      }
    }
  }

  function createEntry(stage, card) {
    const canvas = stage.querySelector('.card-canvas');
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return null;

    const entry = {
      stage,
      card,
      file: card.dataset.file,
      canvas,
      ctx,
      cover: stage.querySelector('.card-cover'),
      placeholder: stage.querySelector('.card-placeholder'),
      status: stage.querySelector('.preview-status'),
      statusText: stage.querySelector('.preview-status-text'),
      progressBar: stage.querySelector('.preview-progress-bar'),
      fallback: stage.querySelector('.preview-fallback'),
      statsEl: card.querySelector('.card-stats'),
      active: false,
      loaded: false,
      loading: false,
      failed: false,
      detached: false,
      needsRender: false,
      controller: null,
      loadToken: 0,
      geometry: null,
      mesh: null,
      grid: null,
      camera: new THREE.PerspectiveCamera(42, 1, 0.1, 1000),
      controls: null,
    };

    entry.controls = new OrbitControls(entry.camera, canvas);
    entry.controls.enableZoom = false;
    entry.controls.enablePan = false;
    entry.controls.enableDamping = true;
    entry.controls.dampingFactor = 0.08;
    entry.controls.rotateSpeed = 0.9;
    entry.controls.autoRotate = !reducedMotionQuery.matches;
    entry.controls.autoRotateSpeed = 1.2;
    canvas.style.touchAction = 'pan-y';
    entry.controls.addEventListener('change', () => {
      entry.needsRender = true;
      schedule();
    });

    return entry;
  }

  const observer = new IntersectionObserver((records) => {
    for (const record of records) {
      const entry = entries.get(record.target);
      if (!entry) continue;

      if (record.isIntersecting) {
        if (entry.active) continue;
        entry.active = true;
        entry.needsRender = true;
        if (paused) continue;
        if (entry.loaded) {
          schedule();
        } else if (!entry.loading && !entry.failed) {
          startLoad(entry);
        }
      } else {
        deactivate(entry);
      }
    }
  }, { rootMargin: '200px 0px' });

  const resizeObserver = new ResizeObserver((records) => {
    for (const record of records) {
      const entry = entries.get(record.target);
      if (!entry) continue;
      entry.needsRender = true;
      if (entry.active) schedule();
    }
  });

  function tick() {
    rafId = 0;
    if (paused) return;
    if (document.body.classList.contains('viewer-open')) {
      pause();
      return;
    }
    if (!hasActiveLoaded()) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let keepAnimating = false;

    for (const entry of entries.values()) {
      if (!entry.active || !entry.loaded || !entry.stage.isConnected) continue;

      const moved = entry.controls.update();
      if (moved) entry.needsRender = true;
      if (moved || entry.controls.autoRotate) keepAnimating = true;
      if (!entry.needsRender) continue;

      const cssWidth = entry.stage.clientWidth;
      const cssHeight = entry.stage.clientHeight;
      if (cssWidth <= 0 || cssHeight <= 0) continue;

      const pxWidth = Math.max(1, Math.round(cssWidth * dpr));
      const pxHeight = Math.max(1, Math.round(cssHeight * dpr));

      if (entry.canvas.width !== pxWidth || entry.canvas.height !== pxHeight) {
        entry.canvas.width = pxWidth;
        entry.canvas.height = pxHeight;
      }

      entry.camera.aspect = pxWidth / pxHeight;
      entry.camera.updateProjectionMatrix();

      if (rendererWidth !== pxWidth || rendererHeight !== pxHeight) {
        renderer.setSize(pxWidth, pxHeight, false);
        rendererWidth = pxWidth;
        rendererHeight = pxHeight;
      }

      if (visibleEntry !== entry) {
        if (visibleEntry?.mesh) visibleEntry.mesh.visible = false;
        if (visibleEntry?.grid) visibleEntry.grid.visible = false;
        entry.mesh.visible = true;
        entry.grid.visible = true;
        visibleEntry = entry;
      }

      renderer.render(scene, entry.camera);
      entry.ctx.clearRect(0, 0, pxWidth, pxHeight);
      entry.ctx.drawImage(offscreen, 0, 0, pxWidth, pxHeight);
      entry.needsRender = false;
    }

    if (keepAnimating) schedule();
  }

  function sync() {
    const currentStages = new Set();

    for (const stage of gallery.querySelectorAll('.card .card-media')) {
      const card = stage.closest('.card');
      if (!card?.dataset.modelId || !card.dataset.file) continue;
      currentStages.add(stage);

      const existing = entries.get(stage);
      if (existing) {
        if (existing.detached) {
          existing.detached = false;
          observer.unobserve(stage);
          observer.observe(stage);
        }
        continue;
      }

      const entry = createEntry(stage, card);
      if (!entry) continue;
      entries.set(stage, entry);
      observer.observe(stage);
      resizeObserver.observe(stage);
    }

    for (const [stage, entry] of entries) {
      if (!currentStages.has(stage)) {
        if (entry.active) deactivate(entry);
        entry.detached = true;
      }
    }
  }

  return { sync, pause, resume };
}
