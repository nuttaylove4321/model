import { filterModels, collectTags } from './data.js';
import { loadSite, applySiteChrome, showPageError } from './site.js';

const state = { models: [], query: '', tag: null };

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

function createCard(model) {
  const card = elements.template.content.firstElementChild.cloneNode(true);
  const downloadName = fileName(model.file);

  const media = card.querySelector('.card-media');
  media.href = `?model=${encodeURIComponent(model.id)}`;
  media.setAttribute('aria-label', `ดู ${model.name} แบบ 3D`);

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
      cover.removeAttribute('src');
      placeholder.hidden = false;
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

  return card;
}

function render() {
  const visible = filterModels(state.models, { query: state.query, tag: state.tag });
  elements.count.textContent = `${visible.length} โมเดล`;

  const fragment = document.createDocumentFragment();
  for (const model of visible) fragment.append(createCard(model));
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
}

function clearFilters() {
  state.query = '';
  state.tag = null;
  elements.search.value = '';
  syncTags();
  render();
  elements.search.focus();
}

async function init() {
  if (!elements.gallery || !elements.template) return;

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
  } catch (error) {
    showPageError(error);
  }
}

init();
