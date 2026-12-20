const DEFAULT_TITLE = 'STL ของฉัน';
const ID_PATTERN = /^[a-z0-9-]+$/;
const STL_PATTERN = /\.stl$/i;
const IMAGE_PATTERN = /\.(jpe?g|png|webp|avif)$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const URL_RESERVED_PATTERN = /[#?%]/;

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isSafeRelativePath(value) {
  if (!isNonEmptyString(value)) return false;
  const path = value.trim();
  if (path.startsWith('/') || path.startsWith('\\')) return false;
  if (URL_RESERVED_PATTERN.test(path)) return false;
  return !path.split(/[\\/]/).some((segment) => segment === '..');
}

function normalizeRepo(repo) {
  if (!repo || typeof repo !== 'object') return null;
  if (!isNonEmptyString(repo.owner) || !isNonEmptyString(repo.name)) return null;
  return {
    owner: repo.owner.trim(),
    name: repo.name.trim(),
    branch: isNonEmptyString(repo.branch) ? repo.branch.trim() : 'main',
  };
}

function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function normalizeTags(value, warnings, label) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    warnings.push(`${label}: tags must be an array; ignored`);
    return [];
  }

  const tags = [];
  for (const tag of value) {
    if (typeof tag !== 'string' || !tag.trim()) {
      warnings.push(`${label}: empty tag ignored`);
      continue;
    }
    const trimmed = tag.trim();
    if (!tags.includes(trimmed)) tags.push(trimmed);
  }
  return tags;
}

export function parseModelsJson(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`models.json ไม่ใช่ JSON ที่ถูกต้อง: ${error.message}`);
  }
}

export function normalizeData(raw) {
  const warnings = [];
  const source = raw && typeof raw === 'object' ? raw : {};
  const rawSite = source.site && typeof source.site === 'object' ? source.site : {};

  const site = {
    title: isNonEmptyString(rawSite.title) ? rawSite.title.trim() : DEFAULT_TITLE,
    subtitle: typeof rawSite.subtitle === 'string' ? rawSite.subtitle.trim() : '',
    author: typeof rawSite.author === 'string' ? rawSite.author.trim() : '',
    repo: normalizeRepo(rawSite.repo),
  };

  if (!Array.isArray(source.models)) {
    warnings.push('models.json: "models" must be an array');
    return { site, models: [], warnings };
  }

  const models = [];
  const seen = new Set();

  source.models.forEach((entry, index) => {
    const label = `models[${index}]`;
    if (!entry || typeof entry !== 'object') {
      warnings.push(`${label}: not an object; skipped`);
      return;
    }

    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!ID_PATTERN.test(id)) {
      warnings.push(`${label}: invalid or missing id; skipped`);
      return;
    }
    if (seen.has(id)) {
      warnings.push(`${label}: duplicate id "${id}"; skipped`);
      return;
    }

    const name = isNonEmptyString(entry.name) ? entry.name.trim() : '';
    if (!name) {
      warnings.push(`${label}: missing name; skipped`);
      return;
    }

    const file = isNonEmptyString(entry.file) ? entry.file.trim() : '';
    if (!isSafeRelativePath(file) || !STL_PATTERN.test(file)) {
      warnings.push(`${label}: invalid file path; skipped`);
      return;
    }

    let description = '';
    if (entry.description !== undefined && entry.description !== null) {
      if (typeof entry.description === 'string') description = entry.description.trim();
      else warnings.push(`${label}: description must be a string; ignored`);
    }

    let cover = null;
    if (entry.cover !== undefined && entry.cover !== null) {
      if (
        typeof entry.cover === 'string'
        && isSafeRelativePath(entry.cover)
        && IMAGE_PATTERN.test(entry.cover.trim())
      ) {
        cover = entry.cover.trim();
      } else {
        warnings.push(`${label}: invalid cover path; ignored`);
      }
    }

    const tags = normalizeTags(entry.tags, warnings, label);

    let date = null;
    if (entry.date !== undefined && entry.date !== null) {
      if (isValidDate(entry.date)) date = entry.date;
      else warnings.push(`${label}: invalid date; ignored`);
    }

    seen.add(id);
    models.push({ id, name, description, file, cover, tags, date });
  });

  return { site, models, warnings };
}

export function sortModels(models) {
  return [...models].sort((a, b) => {
    const dateA = a.date || '';
    const dateB = b.date || '';
    if (!dateA && !dateB) return 0;
    if (!dateA) return 1;
    if (!dateB) return -1;
    return dateB.localeCompare(dateA);
  });
}

export function filterModels(models, { query = '', tag = null } = {}) {
  const needle = String(query ?? '').trim().toLowerCase();

  return models.filter((model) => {
    const tags = model.tags ?? [];
    if (tag && !tags.includes(tag)) return false;
    if (!needle) return true;
    const haystack = [model.name, model.description, ...tags].join(' ').toLowerCase();
    return haystack.includes(needle);
  });
}

export function collectTags(models) {
  const tags = new Set();
  for (const model of models) {
    for (const tag of model.tags ?? []) tags.add(tag);
  }
  return [...tags].sort((a, b) => a.localeCompare(b, 'th'));
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }

  let rounded = unit === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  if (rounded >= 1024 && unit < units.length - 1) {
    unit += 1;
    rounded = Math.round((rounded / 1024) * 10) / 10;
  }

  const formatted = unit === 0
    ? String(rounded)
    : new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(rounded);

  return `${formatted} ${units[unit]}`;
}
