import { parseModelsJson, normalizeData, sortModels } from './data.js';
import { resolveRepo, editModelsUrl } from './github.js';

export async function loadSite() {
  const response = await fetch('data/models.json', { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`โหลด data/models.json ไม่สำเร็จ (HTTP ${response.status})`);
  }

  const text = await response.text();
  const raw = parseModelsJson(text);
  const { site, models, warnings } = normalizeData(raw);

  for (const warning of warnings) {
    console.warn(`[models.json] ${warning}`);
  }

  return { site, models: sortModels(models) };
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

export function applySiteChrome(site) {
  document.title = site.title;
  setText('site-title', site.title);
  setText('site-heading', site.title);
  setText('site-subtitle', site.subtitle);
  setText('footer-author', site.author ? `· ${site.author}` : '');
  setText('year', String(new Date().getFullYear()));

  const editLink = document.getElementById('edit-link');
  if (!editLink) return;

  const repo = resolveRepo(site.repo, window.location);
  if (repo) {
    editLink.href = editModelsUrl(repo);
    editLink.hidden = false;
  } else {
    editLink.hidden = true;
  }
}

export function showPageError(error) {
  console.error(error);

  const detail = document.getElementById('error-detail');
  if (detail) detail.textContent = error?.message || 'เกิดข้อผิดพลาดที่ไม่รู้จัก';

  const errorState = document.getElementById('error-state');
  if (errorState) errorState.hidden = false;

  const hideIds = [
    'gallery', 'result-count', 'toolbar', 'tag-filter',
    'empty-state', 'downloads', 'download-count',
  ];
  for (const id of hideIds) {
    const element = document.getElementById(id);
    if (element) element.hidden = true;
  }

  const search = document.getElementById('search');
  if (search) search.disabled = true;
}
