const PAGES_SUFFIX = '.github.io';

export function detectRepo(location) {
  if (!location || typeof location.hostname !== 'string') return null;

  const hostname = location.hostname.toLowerCase();
  if (!hostname.endsWith(PAGES_SUFFIX) || hostname.length <= PAGES_SUFFIX.length) return null;

  const owner = hostname.slice(0, -PAGES_SUFFIX.length);
  if (!owner || owner.includes('.')) return null;

  const segments = String(location.pathname || '/').split('/').filter(Boolean);
  const name = segments.length > 0 ? decodeURIComponent(segments[0]) : `${owner}.github.io`;

  return { owner, name, branch: 'main' };
}

export function resolveRepo(configured, location) {
  if (
    configured
    && typeof configured === 'object'
    && typeof configured.owner === 'string'
    && configured.owner.trim()
    && typeof configured.name === 'string'
    && configured.name.trim()
  ) {
    return {
      owner: configured.owner.trim(),
      name: configured.name.trim(),
      branch: typeof configured.branch === 'string' && configured.branch.trim()
        ? configured.branch.trim()
        : 'main',
    };
  }

  return detectRepo(location);
}

export function editModelsUrl(repo) {
  const owner = encodeURIComponent(repo.owner);
  const name = encodeURIComponent(repo.name);
  const branch = encodeURIComponent(repo.branch || 'main');
  return `https://github.com/${owner}/${name}/edit/${branch}/data/models.json`;
}
