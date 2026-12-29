import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeSavedPlayerPosition } from './saveProfile';

test('saved world positions round-trip finite coordinates without changing them', () => {
  assert.deepEqual(sanitizeSavedPlayerPosition({ x: 125.5, z: -420 }), { x: 125.5, z: -420 });
});

test('saved world positions are clamped to playable world bounds', () => {
  assert.deepEqual(sanitizeSavedPlayerPosition({ x: 1200, z: -1200 }), { x: 860, z: -860 });
});

test('malformed or non-finite saved positions are rejected safely', () => {
  assert.equal(sanitizeSavedPlayerPosition(null), null);
  assert.equal(sanitizeSavedPlayerPosition([]), null);
  assert.equal(sanitizeSavedPlayerPosition({ x: '10', z: 4 }), null);
  assert.equal(sanitizeSavedPlayerPosition({ x: Number.NaN, z: 4 }), null);
  assert.equal(sanitizeSavedPlayerPosition({ x: 4, z: Number.POSITIVE_INFINITY }), null);
});

test('invalid world bounds are rejected rather than corrupting coordinates', () => {
  assert.equal(sanitizeSavedPlayerPosition({ x: 1, z: 2 }, Number.NaN), null);
  assert.equal(sanitizeSavedPlayerPosition({ x: 1, z: 2 }, 0), null);
});
