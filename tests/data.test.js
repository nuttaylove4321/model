import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  parseModelsJson, normalizeData, sortModels, filterModels, collectTags, formatBytes,
} from '../js/data.js';

const valid = {
  site: { title: 'My STL', subtitle: 'Sub', author: 'Me' },
  models: [{
    id: 'gear', name: 'Gear', file: 'models/gear.stl',
    tags: ['กลไก', 'กลไก', ' หุ่นยนต์ '], date: '2026-01-02',
    cover: 'covers/gear.jpg', description: 'A gear',
  }],
};

test('normalizeData keeps valid models and defaults', () => {
  const { site, models, warnings } = normalizeData(valid);
  assert.equal(site.title, 'My STL');
  assert.equal(models.length, 1);
  assert.deepEqual(models[0].tags, ['กลไก', 'หุ่นยนต์']);
  assert.equal(models[0].date, '2026-01-02');
  assert.equal(warnings.length, 0);
});

test('normalizeData skips entries missing id, name, or file', () => {
  const { models } = normalizeData({ models: [
    { name: 'No id', file: 'models/a.stl' },
    { id: 'no-name', file: 'models/b.stl' },
    { id: 'no-file', name: 'No file' },
    { id: 'ok', name: 'OK', file: 'models/ok.stl' },
  ]});
  assert.deepEqual(models.map((m) => m.id), ['ok']);
});

test('normalizeData rejects duplicate ids, unsafe paths, and non-STL files', () => {
  const { models } = normalizeData({ models: [
    { id: 'dup', name: 'One', file: 'models/one.stl' },
    { id: 'dup', name: 'Two', file: 'models/two.stl' },
    { id: 'up', name: 'Up', file: '../secret.stl' },
    { id: 'abs', name: 'Abs', file: '/models/abs.stl' },
    { id: 'txt', name: 'Txt', file: 'models/a.txt' },
    { id: 'thai', name: 'ไทย', file: 'models/โมเดล 1.stl' },
  ]});
  assert.deepEqual(models.map((m) => m.id), ['dup', 'thai']);
});

test('normalizeData drops invalid optional fields but keeps the model', () => {
  const { models, warnings } = normalizeData({ models: [
    { id: 'x', name: 'X', file: 'models/x.stl', cover: '../x.jpg', tags: 'nope', date: '2026-13-40' },
  ]});
  assert.equal(models.length, 1);
  assert.equal(models[0].cover, null);
  assert.deepEqual(models[0].tags, []);
  assert.equal(models[0].date, null);
  assert.ok(warnings.length >= 3);
});

test('normalizeData rejects URL-reserved characters in file and cover paths', () => {
  const { models, warnings } = normalizeData({ models: [
    { id: 'hash', name: 'Hash', file: 'models/a#b.stl' },
    { id: 'query', name: 'Query', file: 'models/a?b.stl' },
    { id: 'percent', name: 'Percent', file: 'models/a%20b.stl' },
    { id: 'space', name: 'Space', file: 'models/a b.stl', cover: 'covers/a b.jpg' },
  ] });
  assert.deepEqual(models.map((m) => m.id), ['space']);
  assert.equal(models[0].file, 'models/a b.stl');
  assert.equal(models[0].cover, 'covers/a b.jpg');
  assert.ok(warnings.length >= 3);
});

test('normalizeData validates real calendar leap days only', () => {
  const { models, warnings } = normalizeData({ models: [
    { id: 'bad-leap', name: 'Bad leap', file: 'models/a.stl', date: '2026-02-29' },
    { id: 'good-leap', name: 'Good leap', file: 'models/b.stl', date: '2024-02-29' },
  ] });
  assert.deepEqual(models.map((m) => m.id), ['bad-leap', 'good-leap']);
  assert.equal(models[0].date, null);
  assert.equal(models[1].date, '2024-02-29');
  assert.equal(warnings.length, 1);
});

test('normalizeData handles a missing models array', () => {
  const { models, warnings } = normalizeData({});
  assert.deepEqual(models, []);
  assert.ok(warnings.length >= 1);
});

test('sortModels puts newest first and undated last', () => {
  const sorted = sortModels([
    { id: 'old', date: '2025-01-01' },
    { id: 'none', date: null },
    { id: 'new', date: '2026-05-05' },
    { id: 'mid', date: '2026-01-01' },
  ]);
  assert.deepEqual(sorted.map((m) => m.id), ['new', 'mid', 'old', 'none']);
});

test('filterModels matches name, description, and tags, case-insensitively', () => {
  const models = [
    { id: 'a', name: 'Planetary Gear', description: 'robot part', tags: ['กลไก'] },
    { id: 'b', name: 'Vase', description: 'decor', tags: ['บ้าน'] },
  ];
  assert.deepEqual(filterModels(models, { query: 'GEAR', tag: null }).map((m) => m.id), ['a']);
  assert.deepEqual(filterModels(models, { query: 'กลไก', tag: null }).map((m) => m.id), ['a']);
  assert.deepEqual(filterModels(models, { query: '', tag: 'บ้าน' }).map((m) => m.id), ['b']);
  assert.deepEqual(filterModels(models, { query: 'zzz', tag: null }), []);
  assert.deepEqual(filterModels(models, { query: 'gear', tag: 'บ้าน' }), []);
});

test('collectTags returns unique tags sorted', () => {
  assert.deepEqual(collectTags([{ tags: ['b', 'a'] }, { tags: ['a', 'c'] }]), ['a', 'b', 'c']);
});

test('formatBytes formats sizes and rejects invalid values', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1024), '1 KB');
  assert.equal(formatBytes(4.2 * 1024 * 1024), '4.2 MB');
  assert.equal(formatBytes(Number.NaN), '—');
  assert.equal(formatBytes(-1), '—');
  assert.equal(formatBytes(1023.6), '1 KB');
  assert.equal(formatBytes(1023.4), '1023 B');
  assert.equal(formatBytes(1024 * 1024 - 1), '1 MB');
  assert.equal(formatBytes(1024 ** 3 - 1), '1 GB');
});

test('parseModelsJson throws a Thai error on invalid JSON', () => {
  assert.throws(() => parseModelsJson('{bad'), /models\.json/);
});

test('bundled data/models.json is valid', async () => {
  const raw = parseModelsJson(await readFile(new URL('../data/models.json', import.meta.url), 'utf8'));
  const { models, warnings } = normalizeData(raw);
  assert.equal(warnings.length, 0);
  assert.ok(models.length > 0);
});
