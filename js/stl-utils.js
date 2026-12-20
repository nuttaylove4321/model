const triangleFormat = new Intl.NumberFormat('en-US');
const oneDecimalFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const twoDecimalFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const significantFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });

export function formatDimension(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 100) return oneDecimalFormat.format(value);
  if (abs >= 1) return twoDecimalFormat.format(value);
  return significantFormat.format(value);
}

export function formatStats(triangles, size) {
  const dims = [size?.x, size?.y, size?.z].map(formatDimension).join(' × ');
  return `${triangleFormat.format(triangles)} สามเหลี่ยม · ${dims} หน่วย (ตามไฟล์)`;
}

export function computeCameraFit(radius, fovDeg) {
  const safeRadius = Number.isFinite(radius) && radius > 0 ? radius : 1e-6;
  const safeFov = Number.isFinite(fovDeg) && fovDeg > 0 && fovDeg < 180 ? fovDeg : 42;
  const halfFov = (safeFov * Math.PI) / 360;
  const distance = (safeRadius / Math.sin(halfFov)) * 1.12;
  const near = Math.max(distance / 100, 1e-6);
  const far = Math.max(distance * 20, near * 100);
  const minDistance = Math.max(safeRadius * 0.45, near * 2);
  const maxDistance = safeRadius * 9;
  return { distance, near, far, minDistance, maxDistance };
}

export function isUsableMesh({ vertexCount, boxSize, radius } = {}) {
  if (!Number.isFinite(vertexCount) || vertexCount < 3) return false;
  if (!Number.isFinite(radius) || radius <= 0) return false;
  if (!boxSize || typeof boxSize !== 'object') return false;

  const values = Array.isArray(boxSize)
    ? [boxSize[0], boxSize[1], boxSize[2]]
    : [boxSize.x, boxSize.y, boxSize.z];
  if (values.some((value) => typeof value !== 'number' || !Number.isFinite(value) || value < 0)) {
    return false;
  }
  return values.some((value) => value > 0);
}
