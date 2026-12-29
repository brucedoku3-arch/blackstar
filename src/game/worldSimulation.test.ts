import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRegionalRoadLoops, choosePoliceSpawnPosition } from './worldSimulation';

test('regional road loops follow each hub perimeter in stable hub order', () => {
  const loops = buildRegionalRoadLoops([
    { name: 'Kumasi', x: -520, z: -250 },
    { name: 'Tema', x: 255, z: 76 },
  ]);
  assert.equal(loops.length, 2);
  assert.deepEqual(loops[0], [
    [-650, -380],
    [-390, -380],
    [-390, -120],
    [-650, -120],
  ]);
  assert.deepEqual(loops[1][0], [125, -54]);
});

test('police dispatch selects a nearby road point and faces the incident', () => {
  const loops = buildRegionalRoadLoops([{ x: 0, z: 0 }], 60);
  const spawn = choosePoliceSpawnPosition({ x: 0, z: 0 }, loops, () => 0);
  assert.equal(spawn.usedRoadNetwork, true);
  assert.ok(Math.hypot(spawn.x, spawn.z) >= 30);
  assert.ok(Math.hypot(spawn.x, spawn.z) <= 210);
  const facingX = Math.sin(spawn.yaw);
  const facingZ = Math.cos(spawn.yaw);
  const toPlayerX = -spawn.x;
  const toPlayerZ = -spawn.z;
  assert.ok(facingX * toPlayerX + facingZ * toPlayerZ > 0);
});

test('remote highway pursuits use a bounded radial fallback', () => {
  const spawn = choosePoliceSpawnPosition({ x: 410, z: 380 }, [], () => 0.25);
  assert.equal(spawn.usedRoadNetwork, false);
  assert.ok(Math.hypot(spawn.x - 410, spawn.z - 380) >= 54);
  assert.ok(spawn.x >= -880 && spawn.x <= 880);
  assert.ok(spawn.z >= -880 && spawn.z <= 880);
});

test('invalid random values cannot produce non-finite pursuit positions', () => {
  const spawn = choosePoliceSpawnPosition({ x: 0, z: 0 }, [], () => Number.NaN);
  assert.ok(Number.isFinite(spawn.x));
  assert.ok(Number.isFinite(spawn.z));
  assert.ok(Number.isFinite(spawn.yaw));
});

import { getAmbientTimeBand } from './worldSimulation';

test('Ghana ambient time bands follow the full 24-hour game clock', () => {
  assert.equal(getAmbientTimeBand(0), 'night');
  assert.equal(getAmbientTimeBand(5.99), 'night');
  assert.equal(getAmbientTimeBand(6), 'afternoon');
  assert.equal(getAmbientTimeBand(15.99), 'afternoon');
  assert.equal(getAmbientTimeBand(16), 'sunset');
  assert.equal(getAmbientTimeBand(19.99), 'sunset');
  assert.equal(getAmbientTimeBand(20), 'night');
  assert.equal(getAmbientTimeBand(24), 'night');
  assert.equal(getAmbientTimeBand(30), 'night');
  assert.equal(getAmbientTimeBand(Number.NaN), 'sunset');
});
