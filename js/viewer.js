import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { formatBytes } from './data.js';
import { computeCameraFit, formatStats } from './stl-utils.js';
import {
  prepareStlGeometry, addStudioLights, createModelMaterial, createGroundGrid,
} from './stl-scene.js';

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function createViewer({
  canvas, stage, status, statusText, progressBar, errorBox, errorText, stats,
}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับ WebGL จึงแสดงโมเดล 3D ไม่ได้');
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1000);
  camera.position.set(4, 3, 5);

  addStudioLights(scene);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = !prefersReducedMotion();
  controls.autoRotateSpeed = 1.2;
  controls.screenSpacePanning = true;

  const material = createModelMaterial();

  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.visible = false;
  scene.add(mesh);

  const resizeObserver = new ResizeObserver(() => resize());

  let grid = null;
  let loadController = null;
  let loadToken = 0;
  let loaded = false;
  let disposed = false;

  function resize() {
    if (disposed) return;
    const width = Math.max(stage.clientWidth, 1);
    const height = Math.max(stage.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function removeGrid() {
    if (!grid) return;
    scene.remove(grid);
    grid.geometry.dispose();
    grid.material.dispose();
    grid = null;
  }

  function clearModel() {
    loaded = false;
    mesh.visible = false;
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BufferGeometry();
    removeGrid();
  }

  function fitCamera(radius) {
    const fit = computeCameraFit(radius, camera.fov);
    const direction = new THREE.Vector3(0.85, 0.58, 1.1).normalize();

    camera.near = fit.near;
    camera.far = fit.far;
    camera.position.copy(direction.multiplyScalar(fit.distance));
    camera.updateProjectionMatrix();

    controls.target.set(0, 0, 0);
    controls.minDistance = fit.minDistance;
    controls.maxDistance = fit.maxDistance;
    controls.maxPolarAngle = Math.PI * 0.96;
    controls.update();
    controls.saveState();
  }

  function resetView() {
    if (!loaded) return;
    controls.reset();
  }

  function setWireframe(enabled) {
    material.wireframe = Boolean(enabled);
    return material.wireframe;
  }

  function getWireframe() {
    return material.wireframe;
  }

  function setAutoRotate(enabled) {
    controls.autoRotate = Boolean(enabled);
    return controls.autoRotate;
  }

  function getAutoRotate() {
    return controls.autoRotate;
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === stage) {
        await document.exitFullscreen();
      } else if (stage.requestFullscreen) {
        await stage.requestFullscreen();
      }
    } catch (error) {
      console.warn('ไม่สามารถสลับโหมดเต็มจอได้', error);
    }
  }

  function renderFrame() {
    if (disposed || !loaded) return;
    controls.update();
    renderer.render(scene, camera);
  }

  function startLoop() {
    renderer.setAnimationLoop(renderFrame);
  }

  function stopLoop() {
    renderer.setAnimationLoop(null);
  }

  function showError(message) {
    status.hidden = true;
    errorBox.hidden = false;
    errorText.textContent = message;
    stats.textContent = '';
  }

  async function loadModel(model) {
    if (disposed) return;

    loadController?.abort();
    const controller = new AbortController();
    loadController = controller;
    const token = ++loadToken;

    clearModel();
    stopLoop();
    errorBox.hidden = true;
    errorText.textContent = '';
    status.hidden = false;
    status.classList.remove('is-indeterminate');
    progressBar.style.width = '0%';
    statusText.textContent = 'กำลังโหลดโมเดล…';
    stats.textContent = '';
    setWireframe(false);
    setAutoRotate(!prefersReducedMotion());

    try {
      const response = await fetch(model.file, { signal: controller.signal });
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
          if (token !== loadToken) return;

          chunks.push(value);
          received += value.length;

          if (total > 0) {
            const percent = Math.min(100, Math.round((received / total) * 100));
            progressBar.style.width = `${percent}%`;
            statusText.textContent = `กำลังโหลดโมเดล… ${percent}%`;
          } else {
            status.classList.add('is-indeterminate');
            statusText.textContent = `กำลังโหลดโมเดล… ${formatBytes(received)}`;
          }
        }

        buffer = await new Blob(chunks).arrayBuffer();
      } else {
        buffer = await response.arrayBuffer();
      }

      if (token !== loadToken) return;

      statusText.textContent = 'กำลังเตรียมโมเดล 3D…';
      const prepared = prepareStlGeometry(buffer);
      if (token !== loadToken) {
        prepared.geometry.dispose();
        return;
      }

      mesh.geometry.dispose();
      mesh.geometry = prepared.geometry;
      mesh.visible = true;

      removeGrid();
      grid = createGroundGrid(prepared.radius, prepared.geometry.boundingBox.min.y);
      scene.add(grid);
      fitCamera(prepared.radius);
      resize();

      stats.textContent = formatStats(prepared.triangles, prepared.size);

      loaded = true;
      status.hidden = true;
      startLoop();
    } catch (error) {
      if (error?.name === 'AbortError' || token !== loadToken) return;
      console.error(error);
      showError(`โหลดโมเดลนี้ไม่สำเร็จ (${error?.message || 'ไม่ทราบสาเหตุ'}) — ลองดาวน์โหลดไฟล์ไปเปิดในโปรแกรมดู STL แทน`);
    } finally {
      if (loadController === controller) loadController = null;
    }
  }

  function unload() {
    loadToken += 1;
    loadController?.abort();
    loadController = null;
    stopLoop();
    clearModel();
    status.hidden = true;
    errorBox.hidden = true;
    errorText.textContent = '';
    stats.textContent = '';
    progressBar.style.width = '0%';
  }

  function dispose() {
    if (disposed) return;
    unload();
    disposed = true;
    resizeObserver.disconnect();
    controls.dispose();
    material.dispose();
    renderer.dispose();
  }

  resizeObserver.observe(stage);
  resize();

  return {
    loadModel,
    resetView,
    setWireframe,
    getWireframe,
    setAutoRotate,
    getAutoRotate,
    toggleFullscreen,
    unload,
    dispose,
  };
}
