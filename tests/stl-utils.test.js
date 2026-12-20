import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDimension, formatStats, computeCameraFit, isUsableMesh,
} from '../js/stl-utils.js';

test('formatDimension keeps readable precision for normal and tiny values', () => {
  assert.equal(formatDimension(247.24), '247.2');
  assert.equal(formatDimension(20), '20');
  assert.equal(formatDimension(8.6), '8.6');
  assert.equal(formatDimension(12.34), '12.34');
  assert.equal(formatDimension(0.005), '0.005');
  assert.equal(formatDimension(-0.005), '-0.005');
  assert.equal(formatDimension(0), '0');
  assert.equal(formatDimension(Number.NaN), '—');
});

test('formatStats renders triangles and file-unit dimensions', () => {
  assert.equal(
    formatStats(3508, { x: 247.2, y: 8.6, z: 145.4 }),
    '3,508 สามเหลี่ยม · 247.2 × 8.6 × 145.4 หน่วย (ตามไฟล์)',
  );
});

test('computeCameraFit frames normal, tiny, and invalid radii', () => {
  const normal = computeCameraFit(10, 42);
  const expectedDistance = (10 / Math.sin((42 * Math.PI) / 360)) * 1.12;
  assert.ok(Math.abs(normal.distance - expectedDistance) < 1e-9);
  assert.ok(Math.abs(normal.near - expectedDistance / 100) < 1e-12);
  assert.ok(Math.abs(normal.far - expectedDistance * 20) < 1e-9);
  assert.equal(normal.minDistance, 4.5);
  assert.equal(normal.maxDistance, 90);

  const tiny = computeCameraFit(0.001, 42);
  assert.ok(tiny.near > 0 && tiny.near < 0.01);
  assert.ok(tiny.minDistance > tiny.near);
  assert.ok(tiny.minDistance >= tiny.near * 2);
  assert.ok(tiny.far >= tiny.distance * 20);

  const fallback = computeCameraFit(0, 42);
  for (const value of Object.values(fallback)) {
    assert.ok(Number.isFinite(value) && value > 0);
  }
});

test('isUsableMesh rejects empty, non-finite, and zero-size meshes', () => {
  assert.equal(isUsableMesh({ vertexCount: 3, boxSize: [10, 2, 3], radius: 5 }), true);
  assert.equal(isUsableMesh({ vertexCount: 3, boxSize: { x: 10, y: 2, z: 3 }, radius: 5 }), true);
  assert.equal(isUsableMesh({ vertexCount: 0, boxSize: [10, 2, 3], radius: 5 }), false);
  assert.equal(isUsableMesh({ vertexCount: 3, boxSize: [0, 0, 0], radius: 0 }), false);
  assert.equal(isUsableMesh({ vertexCount: 3, boxSize: [10, 2, 3], radius: 0 }), false);
  assert.equal(isUsableMesh({ vertexCount: 3, boxSize: [Number.NaN, 2, 3], radius: 5 }), false);
  assert.equal(isUsableMesh({ vertexCount: 3, boxSize: [10, -1, 3], radius: 5 }), false);
});
