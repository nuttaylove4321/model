import test from 'node:test';
import assert from 'node:assert/strict';
import { detectRepo, resolveRepo, editModelsUrl } from '../js/github.js';

test('detectRepo reads owner and repo from a project pages URL', () => {
  assert.deepEqual(
    detectRepo({ hostname: 'nano.github.io', pathname: '/stl-showcase/' }),
    { owner: 'nano', name: 'stl-showcase', branch: 'main' },
  );
});

test('detectRepo handles a user pages URL', () => {
  assert.deepEqual(
    detectRepo({ hostname: 'nano.github.io', pathname: '/' }),
    { owner: 'nano', name: 'nano.github.io', branch: 'main' },
  );
});

test('detectRepo returns null on custom domains', () => {
  assert.equal(detectRepo({ hostname: 'models.example.com', pathname: '/stl-showcase/' }), null);
});

test('resolveRepo prefers a complete configured repo', () => {
  const configured = { owner: 'me', name: 'my-models', branch: 'gh-pages' };
  assert.deepEqual(
    resolveRepo(configured, { hostname: 'nano.github.io', pathname: '/stl-showcase/' }),
    configured,
  );
});

test('resolveRepo falls back to detection when config is incomplete', () => {
  assert.deepEqual(
    resolveRepo({ owner: '', name: '' }, { hostname: 'nano.github.io', pathname: '/stl-showcase/' }),
    { owner: 'nano', name: 'stl-showcase', branch: 'main' },
  );
});

test('editModelsUrl builds the GitHub web editor URL', () => {
  assert.equal(
    editModelsUrl({ owner: 'nano', name: 'stl-showcase', branch: 'main' }),
    'https://github.com/nano/stl-showcase/edit/main/data/models.json',
  );
});
