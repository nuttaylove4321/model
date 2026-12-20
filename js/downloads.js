import { formatBytes } from './data.js';
import { loadSite, applySiteChrome, showPageError } from './site.js';

const elements = {
  list: document.getElementById('downloads'),
  count: document.getElementById('download-count'),
  empty: document.getElementById('downloads-empty'),
  template: document.getElementById('download-row-template'),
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

function createRow(model) {
  const row = elements.template.content.firstElementChild.cloneNode(true);
  const downloadName = fileName(model.file);

  row.querySelector('.download-name').textContent = model.name;

  const description = row.querySelector('.download-desc');
  description.textContent = model.description || '';
  description.hidden = !model.description;

  const tags = row.querySelector('.download-tags');
  for (const tag of model.tags) {
    const span = document.createElement('span');
    span.className = 'tag';
    span.textContent = `#${tag}`;
    tags.append(span);
  }
  tags.hidden = model.tags.length === 0;

  const date = row.querySelector('.download-date');
  if (model.date) {
    date.textContent = formatDate(model.date);
    date.dateTime = model.date;
  } else {
    date.hidden = true;
  }
  row.querySelector('.download-meta').hidden = model.tags.length === 0 && !model.date;

  const cover = row.querySelector('.thumb-cover');
  const placeholder = row.querySelector('.thumb-placeholder');
  const monogram = row.querySelector('.monogram');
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

  const view = row.querySelector('.download-view');
  view.href = `index.html?model=${encodeURIComponent(model.id)}`;
  view.setAttribute('aria-label', `ดู ${model.name} แบบ 3D`);

  const file = row.querySelector('.download-file');
  file.href = model.file;
  file.download = downloadName;
  file.setAttribute('aria-label', `ดาวน์โหลด ${model.name} (${downloadName})`);

  return row;
}

async function updateSize(model, sizeElement) {
  try {
    const response = await fetch(model.file, { method: 'HEAD' });
    const header = response.headers.get('content-length');
    const bytes = header === null ? Number.NaN : Number(header);
    if (!response.ok || !Number.isFinite(bytes) || bytes < 0) throw new Error('อ่านขนาดไฟล์ไม่ได้');
    sizeElement.textContent = formatBytes(bytes);
  } catch {
    sizeElement.textContent = '—';
    sizeElement.classList.add('is-missing');
    sizeElement.title = 'ไม่สามารถอ่านขนาดไฟล์ได้';
  }
}

function render(models) {
  elements.count.textContent = `${models.length} โมเดล`;

  if (models.length === 0) {
    elements.list.replaceChildren();
    elements.list.hidden = true;
    elements.empty.hidden = false;
    return;
  }

  elements.empty.hidden = true;
  elements.list.hidden = false;

  const rows = models.map((model) => ({ model, row: createRow(model) }));
  const fragment = document.createDocumentFragment();
  for (const { row } of rows) fragment.append(row);
  elements.list.replaceChildren(fragment);

  for (const { model, row } of rows) {
    updateSize(model, row.querySelector('[data-size]'));
  }
}

async function init() {
  if (!elements.list || !elements.template) return;

  try {
    const { site, models } = await loadSite();
    applySiteChrome(site);
    document.title = `ดาวน์โหลดทั้งหมด · ${site.title}`;
    render(models);
  } catch (error) {
    showPageError(error);
  }
}

init();
