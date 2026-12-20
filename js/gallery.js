import { filterModels, collectTags } from './data.js';
import { loadSite, applySiteChrome, showPageError } from './site.js';

const state = {
  models: [],
  query: '',
  tag: null,
  currentModel: null,
  lastTrigger: null,
};

const elements = {
  gallery: document.getElementById('gallery'),
  count: document.getElementById('result-count'),
  search: document.getElementById('search'),
  tags: document.getElementById('tag-filter'),
  empty: document.getElementById('empty-state'),
  emptyText: document.getElementById('empty-text'),
  emptyDesc: document.getElementById('empty-desc'),
  clear: document.getElementById('clear-filters'),
  template: document.getElementById('card-template'),
};

const viewerEls = {
  overlay: document.getElementById('viewer'),
  panel: document.querySelector('#viewer .viewer-panel'),
  title: document.getElementById('viewer-title'),
  tags: document.getElementById('viewer-tags'),
  close: document.getElementById('viewer-close'),
  stage: document.getElementById('viewer-stage'),
  canvas: document.getElementById('viewer-canvas'),
  status: document.getElementById('viewer-status'),
  statusText: document.getElementById('viewer-status-text'),
  progressBar: document.getElementById('viewer-progress'),
  errorBox: document.getElementById('viewer-error'),
  errorText: document.getElementById('viewer-error-text'),
  stats: document.getElementById('viewer-stats'),
  toolbar: document.querySelector('#viewer .viewer-toolbar'),
  download: document.getElementById('viewer-download'),
  fullscreenLabel: document.getElementById('fullscreen-label'),
};

let viewer = null;
let viewerImport = null;
let previewManager = null;
let previewImport = null;
let previewFailed = false;
const cardCache = new Map();

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function fileName(path) {
  return path.split('/').pop();
}

function formatDate(isoDate) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return date.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function renderTags() {
  elements.tags.replaceChildren();

  for (const tag of [null, ...collectTags(state.models)]) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.dataset.tag = tag ?? '';
    chip.textContent = tag ?? 'ทั้งหมด';
    chip.setAttribute('aria-pressed', String(state.tag === tag));
    elements.tags.append(chip);
  }
}

function syncTags() {
  for (const chip of elements.tags.querySelectorAll('.chip')) {
    const tag = chip.dataset.tag || null;
    chip.setAttribute('aria-pressed', String(state.tag === tag));
  }
}

function setCardFallback(card) {
  const canvas = card.querySelector('.card-canvas');
  const status = card.querySelector('.preview-status');
  const stats = card.querySelector('.card-stats');
  const fallback = card.querySelector('.preview-fallback');
  if (canvas) canvas.hidden = true;
  if (status) status.hidden = true;
  if (stats) stats.hidden = true;
  if (fallback) fallback.hidden = false;
  card.classList.remove('has-3d');
}

function applyPreviewFailure() {
  for (const card of elements.gallery.querySelectorAll('.card')) setCardFallback(card);
}

function ensurePreview() {
  if (previewManager || previewImport || previewFailed || state.models.length === 0) return;

  previewImport = import('./preview.js')
    .then(({ createPreviewManager }) => {
      previewManager = createPreviewManager({ gallery: elements.gallery });
      previewManager.sync();
    })
    .catch((error) => {
      console.warn('แสดงตัวอย่าง 3D ในการ์ดไม่ได้', error);
      previewFailed = true;
      previewManager = null;
      applyPreviewFailure();
    })
    .finally(() => {
      previewImport = null;
    });
}

function createCard(model) {
  const card = elements.template.content.firstElementChild.cloneNode(true);
  const downloadName = fileName(model.file);

  card.dataset.modelId = model.id;
  card.dataset.file = model.file;
  card.dataset.modelName = model.name;

  const viewButton = card.querySelector('.card-view');
  viewButton.addEventListener('click', () => openViewer(model, viewButton));
  viewButton.setAttribute('aria-label', `ดู ${model.name} แบบเต็ม`);

  const media = card.querySelector('.card-media');
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let dragged = false;

  media.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    dragged = false;
  });
  media.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointerId) return;
    if (Math.hypot(event.clientX - startX, event.clientY - startY) > 6) dragged = true;
  });
  const finishPointer = (event, cancelled) => {
    if (event.pointerId !== pointerId) return;
    const isClick = !cancelled && !dragged;
    pointerId = null;
    dragged = false;
    if (isClick) openViewer(model, viewButton);
  };
  media.addEventListener('pointerup', (event) => finishPointer(event, false));
  media.addEventListener('pointercancel', (event) => finishPointer(event, true));

  const cover = card.querySelector('.card-cover');
  const placeholder = card.querySelector('.card-placeholder');
  const monogram = card.querySelector('.monogram');
  monogram.textContent = [...model.name.trim()][0]?.toUpperCase() ?? '?';

  if (model.cover) {
    cover.hidden = false;
    placeholder.hidden = true;
    cover.alt = `รูปปก ${model.name}`;
    cover.addEventListener('error', () => {
      cover.hidden = true;
      cover.dataset.failed = 'true';
      cover.removeAttribute('src');
      if (!card.classList.contains('has-3d')) placeholder.hidden = false;
    }, { once: true });
    cover.src = model.cover;
  }

  card.querySelector('.card-title').textContent = model.name;

  const description = card.querySelector('.card-desc');
  description.textContent = model.description || '';
  description.hidden = !model.description;

  const tags = card.querySelector('.card-tags');
  for (const tag of model.tags) {
    const span = document.createElement('span');
    span.className = 'tag';
    span.textContent = `#${tag}`;
    tags.append(span);
  }
  tags.hidden = model.tags.length === 0;

  const date = card.querySelector('.card-date');
  if (model.date) {
    date.textContent = formatDate(model.date);
    date.dateTime = model.date;
  } else {
    date.hidden = true;
  }

  const download = card.querySelector('.card-download');
  download.href = model.file;
  download.download = downloadName;
  download.setAttribute('aria-label', `ดาวน์โหลด ${model.name} (${downloadName})`);

  if (previewFailed) setCardFallback(card);

  return card;
}

function render() {
  const visible = filterModels(state.models, { query: state.query, tag: state.tag });
  elements.count.textContent = `${visible.length} โมเดล`;

  const fragment = document.createDocumentFragment();
  for (const model of visible) {
    let card = cardCache.get(model.id);
    if (!card) {
      card = createCard(model);
      cardCache.set(model.id, card);
    } else if (previewFailed) {
      setCardFallback(card);
    }
    fragment.append(card);
  }
  elements.gallery.replaceChildren(fragment);

  const isEmpty = visible.length === 0;
  const hasNoModels = state.models.length === 0;
  elements.gallery.hidden = isEmpty;
  elements.empty.hidden = !isEmpty;
  if (isEmpty) {
    elements.emptyText.textContent = hasNoModels
      ? 'ยังไม่มีโมเดลในคลัง'
      : 'ไม่พบโมเดลที่ตรงกับคำค้น';
    elements.emptyDesc.textContent = hasNoModels
      ? 'เพิ่มโมเดลแรกได้โดยอัปโหลดไฟล์ STL และแก้ data/models.json ตามวิธีใน README'
      : 'ลองเปลี่ยนคำค้นหรือเลือกแท็กอื่นดูอีกครั้ง';
    elements.clear.hidden = hasNoModels;
  }

  if (previewManager) previewManager.sync();
  else ensurePreview();
}

function clearFilters() {
  state.query = '';
  state.tag = null;
  elements.search.value = '';
  syncTags();
  render();
  elements.search.focus();
}

/* 3D viewer overlay */

function ensureViewer() {
  if (viewer) return Promise.resolve(viewer);

  if (!viewerImport) {
    viewerImport = import('./viewer.js')
      .then(({ createViewer }) => {
        viewer = createViewer({
          canvas: viewerEls.canvas,
          stage: viewerEls.stage,
          status: viewerEls.status,
          statusText: viewerEls.statusText,
          progressBar: viewerEls.progressBar,
          errorBox: viewerEls.errorBox,
          errorText: viewerEls.errorText,
          stats: viewerEls.stats,
        });
        return viewer;
      })
      .finally(() => {
        viewerImport = null;
      });
  }

  return viewerImport;
}

function setPressed(action, pressed) {
  const button = viewerEls.toolbar?.querySelector(`[data-action="${action}"]`);
  if (button) button.setAttribute('aria-pressed', String(pressed));
}

function syncViewerButtons() {
  const isFullscreen = document.fullscreenElement === viewerEls.stage;
  setPressed('wireframe', viewer?.getWireframe() ?? false);
  setPressed('rotate', viewer?.getAutoRotate() ?? !prefersReducedMotion());
  setPressed('fullscreen', isFullscreen);
  if (viewerEls.fullscreenLabel) {
    viewerEls.fullscreenLabel.textContent = isFullscreen ? 'ออกจากเต็มจอ' : 'เต็มจอ';
  }
}

function resetViewerChrome() {
  viewerEls.errorBox.hidden = true;
  viewerEls.errorText.textContent = '';
  viewerEls.status.hidden = false;
  viewerEls.status.classList.remove('is-indeterminate');
  viewerEls.progressBar.style.width = '0%';
  viewerEls.statusText.textContent = 'กำลังโหลดโมเดล…';
  viewerEls.stats.textContent = '';
}

function showViewerFailure(message) {
  viewerEls.status.hidden = true;
  viewerEls.errorBox.hidden = false;
  viewerEls.errorText.textContent = message;
}

async function openViewer(model, trigger) {
  if (!viewerEls.overlay) return;

  state.currentModel = model;
  state.lastTrigger = trigger && trigger !== document.body ? trigger : null;

  viewerEls.title.textContent = model.name;
  viewerEls.tags.replaceChildren();
  for (const tag of model.tags) {
    const span = document.createElement('span');
    span.className = 'tag';
    span.textContent = `#${tag}`;
    viewerEls.tags.append(span);
  }
  viewerEls.tags.hidden = model.tags.length === 0;

  const downloadName = fileName(model.file);
  viewerEls.download.href = model.file;
  viewerEls.download.download = downloadName;
  viewerEls.download.setAttribute('aria-label', `ดาวน์โหลด ${model.name} (${downloadName})`);

  resetViewerChrome();
  syncViewerButtons();
  previewManager?.pause();
  viewerEls.overlay.hidden = false;
  document.documentElement.classList.add('viewer-open');
  document.body.classList.add('viewer-open');
  history.replaceState(null, '', `${location.pathname}?model=${encodeURIComponent(model.id)}`);
  viewerEls.close.focus();

  try {
    const activeViewer = await ensureViewer();
    if (state.currentModel !== model) return;
    syncViewerButtons();
    await activeViewer.loadModel(model);
    if (state.currentModel === model) syncViewerButtons();
  } catch (error) {
    console.error(error);
    if (state.currentModel === model) {
      showViewerFailure(`แสดงโมเดล 3D ไม่ได้: ${error?.message || 'เบราว์เซอร์อาจไม่รองรับ WebGL'}`);
    }
  }
}

function closeViewer() {
  if (!viewerEls.overlay || viewerEls.overlay.hidden) return;

  viewer?.unload();
  viewerEls.overlay.hidden = true;
  document.documentElement.classList.remove('viewer-open');
  document.body.classList.remove('viewer-open');
  previewManager?.resume();
  if (document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {});
  }

  state.currentModel = null;
  if (location.search) history.replaceState(null, '', location.pathname);

  const trigger = state.lastTrigger;
  state.lastTrigger = null;
  if (trigger && document.contains(trigger)) trigger.focus();
  else elements.search?.focus();
}

function handleToolbarClick(event) {
  const button = event.target.closest('[data-action]');
  if (!button || !viewer) return;

  const { action } = button.dataset;
  if (action === 'reset') {
    viewer.resetView();
  } else if (action === 'wireframe') {
    setPressed('wireframe', viewer.setWireframe(!viewer.getWireframe()));
  } else if (action === 'rotate') {
    setPressed('rotate', viewer.setAutoRotate(!viewer.getAutoRotate()));
  } else if (action === 'fullscreen') {
    viewer.toggleFullscreen().then(syncViewerButtons);
  }
}

function handleKeydown(event) {
  if (!viewerEls.overlay || viewerEls.overlay.hidden) return;

  if (event.key === 'Escape') {
    if (document.fullscreenElement) return;
    event.preventDefault();
    closeViewer();
    return;
  }

  if (event.key !== 'Tab') return;

  const scope = document.fullscreenElement === viewerEls.stage ? viewerEls.stage : viewerEls.panel;
  const focusable = [...scope.querySelectorAll('button:not([disabled]), a[href]')]
    .filter((element) => !element.hidden && element.offsetParent !== null);
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;

  if (!scope.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  } else if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

function setupViewer() {
  if (!viewerEls.overlay) return;

  viewerEls.close.addEventListener('click', closeViewer);
  viewerEls.overlay.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) closeViewer();
  });
  viewerEls.toolbar.addEventListener('click', handleToolbarClick);
  document.addEventListener('keydown', handleKeydown);
  document.addEventListener('fullscreenchange', () => {
    if (!viewerEls.overlay.hidden) syncViewerButtons();
  });
}

function openRequestedModel() {
  const requested = new URLSearchParams(location.search).get('model');
  if (!requested) return;

  const model = state.models.find((item) => item.id === requested);
  if (model) openViewer(model, null);
  else history.replaceState(null, '', location.pathname);
}

async function init() {
  if (!elements.gallery || !elements.template) return;

  setupViewer();

  elements.tags.addEventListener('click', (event) => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    const tag = chip.dataset.tag || null;
    state.tag = state.tag === tag ? null : tag;
    syncTags();
    render();
  });

  elements.search.addEventListener('input', () => {
    state.query = elements.search.value;
    render();
  });

  elements.clear.addEventListener('click', clearFilters);

  try {
    const { site, models } = await loadSite();
    applySiteChrome(site);
    state.models = models;
    renderTags();
    render();
    openRequestedModel();
  } catch (error) {
    showPageError(error);
  }
}

init();
