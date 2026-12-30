import test from 'node:test';
import assert from 'node:assert/strict';
import { getSavedPlayerRestorePosition, sanitizeSavedPlayerPosition, sanitizeSavedVehicleProfile } from './saveProfile';

test('saved world positions round-trip finite coordinates without changing them', () => assert.deepEqual(sanitizeSavedPlayerPosition({ x: 125.5, z: -420 }), { x: 125.5, z: -420 }));
test('saved world positions are clamped to playable world bounds', () => assert.deepEqual(sanitizeSavedPlayerPosition({ x: 1200, z: -1200 }), { x: 860, z: -860 }));
test('malformed or non-finite saved positions are rejected safely', () => {
  assert.equal(sanitizeSavedPlayerPosition(null), null); assert.equal(sanitizeSavedPlayerPosition([]), null);
  assert.equal(sanitizeSavedPlayerPosition({ x: '10', z: 4 }), null); assert.equal(sanitizeSavedPlayerPosition({ x: Number.NaN, z: 4 }), null);
  assert.equal(sanitizeSavedPlayerPosition({ x: 4, z: Number.POSITIVE_INFINITY }), null);
});
test('invalid world bounds are rejected rather than corrupting coordinates', () => {
  assert.equal(sanitizeSavedPlayerPosition({ x: 1, z: 2 }, Number.NaN), null); assert.equal(sanitizeSavedPlayerPosition({ x: 1, z: 2 }, 0), null);
});
test('vehicle snapshots preserve valid state while clamping damage and upgrades', () => {
  assert.deepEqual(sanitizeSavedVehicleProfile({ kind: 'taxi', x: 12, z: -8, yaw: 1.2, hp: 340, tuningLevel: 2, poppedTires: 1 }), { kind: 'taxi', x: 12, z: -8, yaw: 1.2, hp: 340, tuningLevel: 2, poppedTires: 1 });
  assert.deepEqual(sanitizeSavedVehicleProfile({ kind: 'suv', x: 900, z: -900, yaw: 0, hp: 20000, tuningLevel: 99, poppedTires: 8 }), { kind: 'suv', x: 860, z: -860, yaw: 0, hp: 10000, tuningLevel: 3, poppedTires: 4 });
});
test('vehicle snapshots reject invalid kinds, coordinates, yaw and health', () => {
  assert.equal(sanitizeSavedVehicleProfile({ kind: 'tank', x: 1, z: 2, yaw: 0, hp: 10 }), null);
  assert.equal(sanitizeSavedVehicleProfile({ kind: 'taxi', x: Number.NaN, z: 2, yaw: 0, hp: 10 }), null);
  assert.equal(sanitizeSavedVehicleProfile({ kind: 'taxi', x: 1, z: 2, yaw: Infinity, hp: 10 }), null);
  assert.equal(sanitizeSavedVehicleProfile({ kind: 'taxi', x: 1, z: 2, yaw: 0, hp: NaN }), null);
});


test('restoring on foot preserves the actual player position beside a parked vehicle', () => {
  const vehicle = { kind: 'taxi', x: 20, z: 30, yaw: 0, hp: 100, tuningLevel: 0, poppedTires: 0 } as const;
  assert.deepEqual(getSavedPlayerRestorePosition({ x: 18.5, z: 30 }, vehicle, false), { x: 18.5, z: 30 });
});

test('restoring a save captured while driving places the player beside the saved vehicle', () => {
  const vehicle = { kind: 'taxi', x: 20, z: 30, yaw: 0, hp: 100, tuningLevel: 0, poppedTires: 0 } as const;
  assert.deepEqual(getSavedPlayerRestorePosition({ x: 20, z: 30 }, vehicle, true), { x: 22, z: 30 });
});

test('old vehicle saves without a separate player position still restore beside the car', () => {
  const vehicle = { kind: 'taxi', x: 20, z: 30, yaw: 0, hp: 100, tuningLevel: 0, poppedTires: 0 } as const;
  assert.deepEqual(getSavedPlayerRestorePosition(null, vehicle, false), { x: 22, z: 30 });
});


test('restoring beside a vehicle at the world edge keeps the player inside playable bounds', () => {
  const vehicle = { kind: 'taxi', x: 860, z: -860, yaw: 0, hp: 100, tuningLevel: 0, poppedTires: 0 } as const;
  assert.deepEqual(getSavedPlayerRestorePosition(null, vehicle, true), { x: 860, z: -860 });
  const facingSideways = { ...vehicle, yaw: Math.PI / 2 };
  assert.deepEqual(getSavedPlayerRestorePosition(null, facingSideways, true), { x: 860, z: -860 });
});

test('restore position uses the configured world limit and rejects invalid limits', () => {
  const vehicle = { kind: 'taxi', x: 10, z: 10, yaw: 0, hp: 100, tuningLevel: 0, poppedTires: 0 } as const;
  assert.deepEqual(getSavedPlayerRestorePosition(null, vehicle, true, 10), { x: 10, z: 10 });
  assert.equal(getSavedPlayerRestorePosition(null, vehicle, true, Number.NaN), null);
});
